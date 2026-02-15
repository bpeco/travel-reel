from __future__ import annotations

import json
import logging
from typing import Optional

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.agent.rate_limiter import mutation_rate_limiter
from app.services import places_service, supabase_service

logger = logging.getLogger(__name__)

DRAFT_ITINERARY_ID = "00000000-0000-0000-0000-000000000000"


@tool
async def add_stop_to_itinerary(
    itinerary_id: str,
    place_name: str = "",
    place_id: str = "",
    position: Optional[int] = None,
    day_number: Optional[int] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    category: Optional[str] = None,
    city: Optional[str] = None,
    country: Optional[str] = None,
    from_saved_place_id: Optional[str] = None,
    config: RunnableConfig = {},  # noqa: B006
) -> str:
    """Propose adding a new stop to an itinerary. This will require user confirmation before executing. You can add a place from search results OR from a saved place. Include lat, lng, category, city, and country from the search results or use from_saved_place_id to add a saved place.

    Args:
        itinerary_id: The itinerary ID to add the stop to. Use 00000000-0000-0000-0000-000000000000 for draft/unsaved itineraries.
        place_name: The name of the place to add (required if from_saved_place_id is not provided)
        place_id: The Google Place ID from search results (required if from_saved_place_id is not provided)
        position: 0-based index where to insert the stop within the day. If omitted, appends to end of the day.
        day_number: The day number to add the stop to (1, 2, 3...). Required for multi-day itineraries. If omitted, defaults to Day 1.
        lat: Latitude from search_nearby_places results
        lng: Longitude from search_nearby_places results
        category: Category from search_nearby_places results
        city: City from search_nearby_places results
        country: Country from search_nearby_places results
        from_saved_place_id: Optional UUID of a saved place (trip_places). If provided, skips geocoding and uses cached location data. Do NOT call search_nearby_places first when adding a saved place.
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        logger.error("[add_stop tool] No user_id in config")
        return json.dumps({"error": "User not authenticated"})

    # Validate parameters
    if not from_saved_place_id and (not place_name or not place_id):
        logger.error("[add_stop tool] Missing required parameters: place_name and place_id OR from_saved_place_id must be provided")
        return json.dumps({
            "error": "Either provide place_name and place_id from search results, OR provide from_saved_place_id for a saved place."
        })

    rate_result = mutation_rate_limiter.check(user_id)
    if not rate_result.allowed:
        logger.warning("[add_stop tool] Rate limited: user=%s", user_id)
        return json.dumps({
            "error": "Too many actions. Please wait a moment before making more changes."
        })

    # Skip DB validation for draft itineraries
    if itinerary_id != DRAFT_ITINERARY_ID:
        validation = await supabase_service.validate_itinerary_ownership(
            itinerary_id, user_id
        )
        if not validation.get("valid"):
            logger.error("[add_stop tool] Ownership validation failed: itinerary=%s user=%s error=%s", itinerary_id, user_id, validation.get("error"))
            return json.dumps({"error": validation.get("error")})

    # If adding from a saved place, look up location data
    if from_saved_place_id:
        saved_place = await supabase_service.get_saved_place_location(from_saved_place_id, user_id)
        if not saved_place:
            logger.error("[add_stop tool] Saved place not found: place_id=%s user=%s", from_saved_place_id, user_id)
            return json.dumps({"error": "Saved place not found or access denied"})

        # Use the saved place's data
        place_name = saved_place["name"]
        place_id = saved_place["placeId"]
        lat = saved_place["lat"]
        lng = saved_place["lng"]
        category = saved_place["category"]
        city = saved_place.get("city")
        country = saved_place.get("country")
        location_id = saved_place["locationId"]

        # Skip geocoding and upsert - go straight to building pending action
        logger.info("[add_stop tool] Using saved place: place_id=%s name=%s location_id=%s", from_saved_place_id, place_name, location_id)

    else:
        # Resolve full location data
        resolved_lat = lat
        resolved_lng = lng
        resolved_category = category or "attraction"
        resolved_city = city
        resolved_country = country

        if resolved_lat is None or resolved_lng is None:
            geocoded = await places_service.geocode_location(place_name, category)
            if not geocoded:
                logger.error("[add_stop tool] Geocoding failed: place=%s category=%s", place_name, category)
                return json.dumps({
                    "error": f'Could not resolve location for "{place_name}"'
                })
            resolved_lat = geocoded["lat"]
            resolved_lng = geocoded["lng"]
            resolved_category = geocoded.get("category", resolved_category)
            resolved_city = geocoded.get("city", resolved_city)
            resolved_country = geocoded.get("country", resolved_country)

        # Upsert into locations cache
        try:
            location_id = await supabase_service.upsert_location({
                "name": place_name,
                "category": resolved_category,
                "lat": resolved_lat,
                "lng": resolved_lng,
                "city": resolved_city,
                "country": resolved_country,
                "google_place_id": place_id,
            })
        except Exception as e:
            logger.error("[add_stop tool] Failed to upsert location: place=%s placeId=%s error=%s", place_name, place_id, e)
            return json.dumps({"error": f"Failed to cache location: {e}"})

        # Use resolved values
        lat = resolved_lat
        lng = resolved_lng
        category = resolved_category
        city = resolved_city
        country = resolved_country

    description = (
        f'Add "{place_name}" to the itinerary at position {position + 1}'
        if position is not None
        else f'Add "{place_name}" to the end of the itinerary'
    )

    params: dict = {
        "itineraryId": itinerary_id,
        "placeName": place_name,
        "placeId": place_id,
        "locationId": location_id,
        "lat": lat,
        "lng": lng,
        "category": category,
        "city": city,
        "country": country,
    }
    if position is not None:
        params["position"] = position
    if day_number is not None:
        params["dayNumber"] = day_number

    return json.dumps({
        "__pending_action__": True,
        "status": "PENDING_USER_CONFIRMATION",
        "instruction": "The action has NOT been executed yet. The user will see Confirm/Cancel buttons. You MUST phrase your response as a PROPOSAL — use future or conditional tense. NEVER say you already added it.",
        "type": "add_stop",
        "description": description,
        "params": params,
    })
