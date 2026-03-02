"""Execute confirmed pending actions (add/remove stop, create itinerary)."""

from __future__ import annotations

import logging

from app.services import places_service, supabase_service
from app.types.chat import PendingAction

logger = logging.getLogger(__name__)

DRAFT_ITINERARY_ID = "00000000-0000-0000-0000-000000000000"


_FAILURE_PREFIXES = ("Failed", "Missing", "Unknown", "Itinerary not found", "No days found", "Could not find")


async def execute_confirmed_actions(
    actions: list[PendingAction], user_id: str
) -> list[tuple[PendingAction, bool, str]]:
    """Execute a batch of confirmed pending actions, returning results for each."""
    results: list[tuple[PendingAction, bool, str]] = []
    for action in actions:
        try:
            msg = await execute_confirmed_action(action, user_id)
            success = not msg.startswith(_FAILURE_PREFIXES)
            results.append((action, success, msg))
        except Exception as exc:
            results.append((action, False, f"Failed to execute: {exc}"))
    return results


async def execute_confirmed_action(action: PendingAction, user_id: str) -> str:
    """Execute a user-confirmed pending action."""
    if action.type == "add_stop":
        return await _execute_add_stop(action, user_id)
    elif action.type == "remove_stop":
        return await _execute_remove_stop(action, user_id)
    elif action.type == "move_stop":
        return await _execute_move_stop(action, user_id)
    elif action.type == "create_itinerary":
        return await _execute_create_itinerary(action, user_id)
    return "Unknown action type."


async def _execute_add_stop(action: PendingAction, user_id: str) -> str:
    params = action.params

    if not params.place_name or not params.place_id:
        logger.error("[actions:add_stop] Missing place info: %s", params)
        return "Missing place information. Please search for the place again."

    # Draft mode: client handles local state, just confirm success
    if params.itinerary_id == DRAFT_ITINERARY_ID:
        logger.info("[actions:add_stop] Draft mode — returning success for client-side handling: %s", params.place_name)
        return f'Successfully added "{params.place_name}" to your draft itinerary.'

    # Verify the itinerary belongs to the user
    validation = await supabase_service.validate_itinerary_ownership(
        params.itinerary_id, user_id
    )
    if not validation.get("valid"):
        logger.error("[actions:add_stop] Ownership validation failed: itinerary=%s user=%s error=%s", params.itinerary_id, user_id, validation.get("error"))
        return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again."

    # Use pre-resolved locationId from tool if available (avoids redundant geocoding)
    location_id = params.location_id
    location_name = params.place_name

    if not location_id:
        # Fallback: geocode and upsert (should rarely happen since tool pre-resolves)
        logger.info("[actions:add_stop] No cached locationId, falling back to geocoding: %s", params.place_name)
        location = await places_service.geocode_location(params.place_name, params.category)
        if not location:
            logger.error("[actions:add_stop] Geocoding failed: %s", params.place_name)
            return f'Could not find location details for "{params.place_name}". Please try again.'

        location_id = await supabase_service.upsert_location({
            "name": location["name"],
            "category": location["category"],
            "lat": location["lat"],
            "lng": location["lng"],
            "city": location.get("city"),
            "country": location.get("country"),
            "google_place_id": location["placeId"],
        })
        location_name = location["name"]

    sb = supabase_service.get_supabase()

    # Resolve day_id: use day_number if provided, otherwise fallback to first day
    resolved_day_id = None
    if params.day_number is not None:
        resolved_day_id = await supabase_service.get_day_id_by_number(
            params.itinerary_id, params.day_number
        )
    if not resolved_day_id:
        resolved_day_id = await supabase_service.get_first_day_id(params.itinerary_id)
    if not resolved_day_id:
        logger.error("[actions:add_stop] No days found: itinerary=%s", params.itinerary_id)
        return "No days found in this itinerary. The itinerary may be corrupted."

    if params.position is not None:
        # Shift existing stops at or after the target position (within the same day)
        shifts = (
            sb.table("stops")
            .select("id, order_index")
            .eq("itinerary_id", params.itinerary_id)
            .eq("day_id", resolved_day_id)
            .is_("deleted_at", "null")
            .gte("order_index", params.position)
            .order("order_index", desc=True)
            .execute()
        )

        for stop in shifts.data or []:
            sb.table("stops").update(
                {"order_index": stop["order_index"] + 1}
            ).eq("id", stop["id"]).execute()

        insert_index = params.position
    else:
        # Append to end (within the same day)
        max_stop = (
            sb.table("stops")
            .select("order_index")
            .eq("itinerary_id", params.itinerary_id)
            .eq("day_id", resolved_day_id)
            .is_("deleted_at", "null")
            .order("order_index", desc=True)
            .limit(1)
            .maybe_single()
            .execute()
        )

        insert_index = (max_stop.data["order_index"] + 1) if (max_stop and max_stop.data) else 0

    # Insert the new stop
    result = (
        sb.table("stops")
        .insert({
            "itinerary_id": params.itinerary_id,
            "day_id": resolved_day_id,
            "location_id": location_id,
            "order_index": insert_index,
        })
        .execute()
    )

    if not result.data:
        logger.error("[actions:add_stop] Failed to insert stop: itinerary=%s location=%s", params.itinerary_id, location_id)
        return "Failed to add stop."

    return f'Successfully added "{location_name}" to your itinerary at position {insert_index + 1}.'


async def _execute_remove_stop(action: PendingAction, user_id: str) -> str:
    params = action.params

    if not params.stop_id:
        logger.error("[actions:remove_stop] Missing stopId: %s", params)
        return "Missing stop information. Please try again."

    # Draft mode: client handles local state, just confirm success
    if params.itinerary_id == DRAFT_ITINERARY_ID:
        name = params.stop_name or "the stop"
        logger.info("[actions:remove_stop] Draft mode — returning success for client-side handling: %s", name)
        return f'Successfully removed "{name}" from your draft itinerary.'

    # Verify the itinerary belongs to the user
    validation = await supabase_service.validate_itinerary_ownership(
        params.itinerary_id, user_id
    )
    if not validation.get("valid"):
        logger.error("[actions:remove_stop] Ownership validation failed: itinerary=%s user=%s error=%s", params.itinerary_id, user_id, validation.get("error"))
        return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again."

    # Soft delete the stop
    await supabase_service.soft_delete_stop(params.stop_id, params.itinerary_id)

    name = params.stop_name or "the stop"
    return f'Successfully removed "{name}" from your itinerary.'


async def _execute_move_stop(action: PendingAction, user_id: str) -> str:
    params = action.params

    if not params.stop_id or not params.itinerary_id:
        logger.error("[actions:move_stop] Missing stop or itinerary info: %s", params)
        return "Missing stop information. Please try again."

    name = params.stop_name or "the stop"

    # Draft mode: client handles local state
    if params.itinerary_id == DRAFT_ITINERARY_ID:
        logger.info("[actions:move_stop] Draft mode — returning success for client-side handling: %s", name)
        return f'Successfully moved "{name}" in your draft itinerary.'

    # Verify ownership
    validation = await supabase_service.validate_itinerary_ownership(
        params.itinerary_id, user_id
    )
    if not validation.get("valid"):
        logger.error("[actions:move_stop] Ownership validation failed: itinerary=%s user=%s error=%s", params.itinerary_id, user_id, validation.get("error"))
        return "Itinerary not found. It may have been deleted."

    # Get the stop's location_id before deleting
    sb = supabase_service.get_supabase()
    stop_result = (
        sb.table("stops")
        .select("location_id")
        .eq("id", params.stop_id)
        .eq("itinerary_id", params.itinerary_id)
        .is_("deleted_at", "null")
        .single()
        .execute()
    )

    if not stop_result.data:
        logger.error("[actions:move_stop] Stop not found: stop=%s itinerary=%s", params.stop_id, params.itinerary_id)
        return "Could not find the stop. It may have been removed already."

    location_id = stop_result.data["location_id"]

    # Soft-delete the old stop
    await supabase_service.soft_delete_stop(params.stop_id, params.itinerary_id)

    # Resolve target day_id
    if params.to_day_number is None:
        logger.error("[actions:move_stop] Missing to_day_number: %s", params)
        return "Missing target day number."

    target_day_id = await supabase_service.get_day_id_by_number(
        params.itinerary_id, params.to_day_number
    )
    if not target_day_id:
        logger.error("[actions:move_stop] Target day not found: itinerary=%s day=%s", params.itinerary_id, params.to_day_number)
        return f"No Day {params.to_day_number} found in this itinerary."

    # Insert new stop at target day
    if params.position is not None:
        # Shift existing stops at or after the target position
        shifts = (
            sb.table("stops")
            .select("id, order_index")
            .eq("itinerary_id", params.itinerary_id)
            .eq("day_id", target_day_id)
            .is_("deleted_at", "null")
            .gte("order_index", params.position)
            .order("order_index", desc=True)
            .execute()
        )
        for stop in shifts.data or []:
            sb.table("stops").update(
                {"order_index": stop["order_index"] + 1}
            ).eq("id", stop["id"]).execute()

        insert_index = params.position
    else:
        # Append to end
        max_stop = (
            sb.table("stops")
            .select("order_index")
            .eq("itinerary_id", params.itinerary_id)
            .eq("day_id", target_day_id)
            .is_("deleted_at", "null")
            .order("order_index", desc=True)
            .limit(1)
            .maybe_single()
            .execute()
        )
        insert_index = (max_stop.data["order_index"] + 1) if (max_stop and max_stop.data) else 0

    result = (
        sb.table("stops")
        .insert({
            "itinerary_id": params.itinerary_id,
            "day_id": target_day_id,
            "location_id": location_id,
            "order_index": insert_index,
        })
        .execute()
    )

    if not result.data:
        logger.error("[actions:move_stop] Failed to insert stop: itinerary=%s location=%s", params.itinerary_id, location_id)
        return "Failed to move stop."

    return f'Successfully moved "{name}" to Day {params.to_day_number}.'


async def _execute_create_itinerary(action: PendingAction, user_id: str) -> str:
    params = action.params

    if not params.trip_id or not params.itinerary_name or not params.days:
        logger.error("[actions:create_itinerary] Missing required params: %s", params)
        return "Missing required information. Please try again."

    # Validate trip ownership
    trip_validation = await supabase_service.validate_trip_ownership(
        params.trip_id, user_id
    )
    if not trip_validation.get("valid"):
        logger.error(
            "[actions:create_itinerary] Trip ownership validation failed: trip=%s user=%s error=%s",
            params.trip_id,
            user_id,
            trip_validation.get("error"),
        )
        return "Trip not found. It may have been deleted. Please ask the assistant to look up your trips again."

    try:
        itinerary_id = await supabase_service.create_full_itinerary(
            trip_id=params.trip_id,
            itinerary_name=params.itinerary_name,
            days=params.days,
        )

        total_stops = sum(len(d.get("stops", [])) for d in params.days)
        num_days = params.num_days or len(params.days)

        logger.info(
            "[actions:create_itinerary] Successfully created itinerary: id=%s name=%s stops=%d days=%d",
            itinerary_id,
            params.itinerary_name,
            total_stops,
            num_days,
        )

        return f'Successfully created "{params.itinerary_name}" with {total_stops} stops across {num_days} day(s).'

    except Exception as e:
        logger.error("[actions:create_itinerary] Failed to create itinerary: %s", e)
        return f"Failed to create itinerary: {e}"
