from __future__ import annotations

import json
import logging
from typing import Any

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.agent.rate_limiter import mutation_rate_limiter
from app.services import supabase_service
from app.utils.routing import RoutableLocation, optimize_route

logger = logging.getLogger(__name__)


def _cluster_locations_by_proximity(
    locations: list[dict[str, Any]], num_days: int
) -> list[list[dict[str, Any]]]:
    """
    Split locations into roughly equal groups by geographic proximity.
    Uses simple latitude + longitude sorting to cluster nearby locations.

    Args:
        locations: List of location dicts with lat, lng
        num_days: Number of days to split into

    Returns:
        List of location lists, one per day
    """
    if num_days <= 1 or len(locations) <= num_days:
        return [locations]

    # Sort by lat + lng for geographic proximity
    sorted_locs = sorted(locations, key=lambda loc: (loc["lat"], loc["lng"]))

    # Split into roughly equal groups
    per_day = len(sorted_locs) / num_days
    days: list[list[dict[str, Any]]] = []

    for i in range(num_days):
        start_idx = int(i * per_day)
        end_idx = int((i + 1) * per_day) if i < num_days - 1 else len(sorted_locs)
        days.append(sorted_locs[start_idx:end_idx])

    return days


@tool
async def create_itinerary(
    trip_id: str,
    itinerary_name: str,
    location_ids: list[str],
    num_days: int = 1,
    config: RunnableConfig = {},  # noqa: B006
) -> str:
    """Propose creating a new itinerary from a list of locations. This requires user confirmation before executing. Use location IDs from get_trip_places or search_nearby_places results.

    Args:
        trip_id: The trip ID to create the itinerary in
        itinerary_name: Name for the new itinerary (e.g., "Rome Food Tour")
        location_ids: List of location UUIDs to include as stops
        num_days: Number of days for the itinerary (default: 1). For multi-day, locations will be clustered geographically.

    Returns:
        JSON string with pending action requiring user confirmation
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        logger.error("[create_itinerary tool] No user_id in config")
        return json.dumps({"error": "User not authenticated"})

    # Validate parameters
    if not location_ids:
        logger.error("[create_itinerary tool] Empty location_ids list")
        return json.dumps({"error": "At least one location is required to create an itinerary."})

    if num_days < 1:
        logger.error("[create_itinerary tool] Invalid num_days: %d", num_days)
        return json.dumps({"error": "num_days must be at least 1."})

    # Rate limit check
    rate_result = mutation_rate_limiter.check(user_id)
    if not rate_result.allowed:
        logger.warning("[create_itinerary tool] Rate limited: user=%s", user_id)
        return json.dumps({
            "error": "Too many actions. Please wait a moment before making more changes."
        })

    # Validate trip ownership
    trip_validation = await supabase_service.validate_trip_ownership(trip_id, user_id)
    if not trip_validation.get("valid"):
        logger.error(
            "[create_itinerary tool] Trip ownership validation failed: trip=%s user=%s error=%s",
            trip_id,
            user_id,
            trip_validation.get("error"),
        )
        return json.dumps({"error": trip_validation.get("error")})

    # Fetch location data for all location_ids
    try:
        locations = await supabase_service.get_locations_by_ids(location_ids)
    except Exception as e:
        logger.error("[create_itinerary tool] Failed to fetch locations: %s", e)
        return json.dumps({"error": f"Failed to fetch location data: {e}"})

    # Validate all locations were found
    if len(locations) != len(location_ids):
        found_ids = {loc["id"] for loc in locations}
        missing = [loc_id for loc_id in location_ids if loc_id not in found_ids]
        logger.error("[create_itinerary tool] Missing locations: %s", missing)
        return json.dumps({
            "error": f"Some location IDs were not found: {', '.join(missing[:3])}"
        })

    # Build days with optimized routes
    days_data: list[dict[str, Any]] = []

    if num_days == 1:
        # Single-day: optimize all locations together
        routable_locs: list[RoutableLocation] = [
            {"id": loc["id"], "lat": loc["lat"], "lng": loc["lng"]}
            for loc in locations
        ]
        optimized = optimize_route(routable_locs)

        stops = [
            {
                "locationId": loc["id"],
                "name": next(l["name"] for l in locations if l["id"] == loc["id"]),
                "lat": loc["lat"],
                "lng": loc["lng"],
                "category": next(l["category"] for l in locations if l["id"] == loc["id"]),
                "orderIndex": idx,
            }
            for idx, loc in enumerate(optimized)
        ]

        days_data.append({"dayNumber": 1, "stops": stops})

    else:
        # Multi-day: cluster by proximity, then optimize each day independently
        clustered_days = _cluster_locations_by_proximity(locations, num_days)

        for day_num, day_locations in enumerate(clustered_days, start=1):
            if not day_locations:
                continue

            routable_locs: list[RoutableLocation] = [
                {"id": loc["id"], "lat": loc["lat"], "lng": loc["lng"]}
                for loc in day_locations
            ]
            optimized = optimize_route(routable_locs)

            stops = [
                {
                    "locationId": loc["id"],
                    "name": next(l["name"] for l in day_locations if l["id"] == loc["id"]),
                    "lat": loc["lat"],
                    "lng": loc["lng"],
                    "category": next(l["category"] for l in day_locations if l["id"] == loc["id"]),
                    "orderIndex": idx,
                }
                for idx, loc in enumerate(optimized)
            ]

            days_data.append({"dayNumber": day_num, "stops": stops})

    # Build description
    total_stops = sum(len(day["stops"]) for day in days_data)
    description = (
        f'Create "{itinerary_name}" with {total_stops} stop{"s" if total_stops != 1 else ""}'
    )
    if num_days > 1:
        description += f" across {num_days} days"

    params: dict[str, Any] = {
        "tripId": trip_id,
        "itineraryName": itinerary_name,
        "numDays": num_days,
        "days": days_data,
    }

    logger.info(
        "[create_itinerary tool] Proposing itinerary: trip=%s name=%s days=%d stops=%d",
        trip_id,
        itinerary_name,
        num_days,
        total_stops,
    )

    return json.dumps({
        "__pending_action__": True,
        "status": "PENDING_USER_CONFIRMATION",
        "instruction": "The action has NOT been executed yet. The user will see Confirm/Cancel buttons. You MUST phrase your response as a PROPOSAL — use future or conditional tense. NEVER say you already created it.",
        "type": "create_itinerary",
        "description": description,
        "params": params,
    })
