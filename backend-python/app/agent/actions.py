"""Execute confirmed pending actions (add/remove stop)."""

from __future__ import annotations

from app.services import places_service, supabase_service
from app.types.chat import PendingAction


async def execute_confirmed_action(action: PendingAction, user_id: str) -> str:
    """Execute a user-confirmed pending action."""
    if action.type == "add_stop":
        return await _execute_add_stop(action, user_id)
    elif action.type == "remove_stop":
        return await _execute_remove_stop(action, user_id)
    return "Unknown action type."


async def _execute_add_stop(action: PendingAction, user_id: str) -> str:
    params = action.params

    if not params.place_name or not params.place_id:
        return "Missing place information. Please search for the place again."

    # Verify the itinerary belongs to the user
    validation = await supabase_service.validate_itinerary_ownership(
        params.itinerary_id, user_id
    )
    if not validation.get("valid"):
        return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again."

    # Geocode the place to get full details
    location = await places_service.geocode_location(params.place_name)
    if not location:
        return f'Could not find location details for "{params.place_name}". Please try again.'

    # Upsert into locations cache
    location_id = await supabase_service.upsert_location({
        "name": location["name"],
        "category": location["category"],
        "lat": location["lat"],
        "lng": location["lng"],
        "city": location.get("city"),
        "country": location.get("country"),
        "google_place_id": location["placeId"],
    })

    sb = supabase_service.get_supabase()

    if params.position is not None:
        # Shift existing stops at or after the target position
        shifts = (
            sb.table("stops")
            .select("id, order_index")
            .eq("itinerary_id", params.itinerary_id)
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
            .is_("deleted_at", "null")
            .order("order_index", desc=True)
            .limit(1)
            .maybe_single()
            .execute()
        )

        insert_index = (max_stop.data["order_index"] + 1) if max_stop.data else 0

    # Insert the new stop
    result = (
        sb.table("stops")
        .insert({
            "itinerary_id": params.itinerary_id,
            "location_id": location_id,
            "order_index": insert_index,
        })
        .execute()
    )

    if not result.data:
        return "Failed to add stop."

    return f'Successfully added "{location["name"]}" to your itinerary at position {insert_index + 1}.'


async def _execute_remove_stop(action: PendingAction, user_id: str) -> str:
    params = action.params

    if not params.stop_id:
        return "Missing stop information. Please try again."

    # Verify the itinerary belongs to the user
    validation = await supabase_service.validate_itinerary_ownership(
        params.itinerary_id, user_id
    )
    if not validation.get("valid"):
        return "Itinerary not found. It may have been deleted. Please ask the assistant to look up your itineraries again."

    # Soft delete the stop
    await supabase_service.soft_delete_stop(params.stop_id, params.itinerary_id)

    name = params.stop_name or "the stop"
    return f'Successfully removed "{name}" from your itinerary.'
