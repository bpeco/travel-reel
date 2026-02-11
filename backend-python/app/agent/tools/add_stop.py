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
    place_name: str,
    place_id: str,
    position: Optional[int] = None,
    day_number: Optional[int] = None,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    category: Optional[str] = None,
    city: Optional[str] = None,
    country: Optional[str] = None,
    config: RunnableConfig = {},  # noqa: B006
) -> str:
    """Propose adding a new stop to an itinerary. This will require user confirmation before executing. You must have the place name and Google Place ID from a previous search_nearby_places call. Include lat, lng, category, city, and country from the search results.

    Args:
        itinerary_id: The itinerary ID to add the stop to. Use 00000000-0000-0000-0000-000000000000 for draft/unsaved itineraries.
        place_name: The name of the place to add
        place_id: The Google Place ID from search results
        position: 0-based index where to insert the stop within the day. If omitted, appends to end of the day.
        day_number: The day number to add the stop to (1, 2, 3...). Required for multi-day itineraries. If omitted, defaults to Day 1.
        lat: Latitude from search_nearby_places results
        lng: Longitude from search_nearby_places results
        category: Category from search_nearby_places results
        city: City from search_nearby_places results
        country: Country from search_nearby_places results
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        logger.error("[add_stop tool] No user_id in config")
        return json.dumps({"error": "User not authenticated"})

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
        "lat": resolved_lat,
        "lng": resolved_lng,
        "category": resolved_category,
        "city": resolved_city,
        "country": resolved_country,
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
