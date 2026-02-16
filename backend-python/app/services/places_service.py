"""Google Places API client — only the functions used by Scout AI tools."""

from __future__ import annotations

from typing import Any

import httpx

from app.config import get_settings

PLACES_API_URL = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = "places.id,places.displayName,places.location,places.primaryType,places.addressComponents"

# Google Place type -> app category mapping
# Must match Node.js backend (backend/src/utils/categories.ts) and DB CHECK constraints
GOOGLE_TYPE_TO_CATEGORY: dict[str, str] = {
    # Landmarks — iconic places, monuments, plazas, viewpoints
    "historical_landmark": "landmarks",
    "monument": "landmarks",
    "landmark": "landmarks",
    "tourist_attraction": "landmarks",
    "city_hall": "landmarks",
    # Culture — museums, galleries, theaters, religious buildings, libraries
    "museum": "culture",
    "art_gallery": "culture",
    "church": "culture",
    "hindu_temple": "culture",
    "mosque": "culture",
    "synagogue": "culture",
    "library": "culture",
    "cultural_center": "culture",
    "performing_arts_theater": "culture",
    # Activities — general experiences, entertainment, sports
    "amusement_park": "activities",
    "bowling_alley": "activities",
    "casino": "activities",
    "movie_theater": "activities",
    "stadium": "activities",
    "convention_center": "activities",
    "spa": "activities",
    "gym": "activities",
    "golf_course": "activities",
    # Gastronomy — food & drink (non-bar)
    "restaurant": "gastronomy",
    "cafe": "gastronomy",
    "bakery": "gastronomy",
    "coffee_shop": "gastronomy",
    "fast_food_restaurant": "gastronomy",
    "meal_delivery": "gastronomy",
    "meal_takeaway": "gastronomy",
    "ice_cream_shop": "gastronomy",
    # Nightlife — bars, clubs, pubs
    "bar": "nightlife",
    "night_club": "nightlife",
    "pub": "nightlife",
    "karaoke": "nightlife",
    "event_venue": "nightlife",
    # Nature — parks, beaches, outdoor
    "park": "nature",
    "national_park": "nature",
    "hiking_area": "nature",
    "campground": "nature",
    "beach": "nature",
    "marina": "nature",
    "zoo": "nature",
    "aquarium": "nature",
    "botanical_garden": "nature",
    # Shopping — retail, markets
    "shopping_mall": "shopping",
    "clothing_store": "shopping",
    "department_store": "shopping",
    "market": "shopping",
    "gift_shop": "shopping",
    "jewelry_store": "shopping",
    "book_store": "shopping",
}

VALID_CATEGORIES = {"gastronomy", "landmarks", "culture", "activities", "shopping", "nightlife", "nature"}


def map_google_type_to_category(
    google_type: str | None, fallback: str | None = None
) -> str:
    if google_type and google_type in GOOGLE_TYPE_TO_CATEGORY:
        return GOOGLE_TYPE_TO_CATEGORY[google_type]
    if fallback and fallback in VALID_CATEGORIES:
        return fallback
    return "activities"


def _extract_city_country(
    address_components: list[dict[str, Any]] | None,
) -> tuple[str | None, str | None]:
    city = None
    country = None
    if address_components:
        for component in address_components:
            types = component.get("types", [])
            if "locality" in types:
                city = component.get("longText")
            if "country" in types:
                country = component.get("longText")
    return city, country


async def search_places(query: str, max_results: int = 5) -> list[dict[str, Any]]:
    """Search for places using Google Places Text Search API."""
    settings = get_settings()

    async with httpx.AsyncClient() as client:
        response = await client.post(
            PLACES_API_URL,
            json={"textQuery": query, "maxResultCount": max_results},
            headers={
                "Content-Type": "application/json",
                "X-Goog-Api-Key": settings.GOOGLE_PLACES_API_KEY,
                "X-Goog-FieldMask": FIELD_MASK,
            },
            timeout=10.0,
        )

    if response.status_code != 200:
        return []

    data = response.json()
    places = data.get("places", [])
    if not places:
        return []

    results = []
    for place in places:
        city, country = _extract_city_country(place.get("addressComponents"))
        results.append({
            "name": place["displayName"]["text"],
            "lat": place["location"]["latitude"],
            "lng": place["location"]["longitude"],
            "placeId": place["id"],
            "category": map_google_type_to_category(place.get("primaryType")),
            "city": city,
            "country": country,
        })

    return results


async def geocode_location(
    name: str,
    category: str | None = None,
    country_bias: str | None = None,
) -> dict[str, Any] | None:
    """Geocode a single location using Google Places Text Search API."""
    settings = get_settings()
    query = f"{name} {category}" if category else name

    request_body: dict[str, Any] = {
        "textQuery": query,
        "maxResultCount": 1,
    }

    async with httpx.AsyncClient() as client:
        response = await client.post(
            PLACES_API_URL,
            json=request_body,
            headers={
                "Content-Type": "application/json",
                "X-Goog-Api-Key": settings.GOOGLE_PLACES_API_KEY,
                "X-Goog-FieldMask": FIELD_MASK,
            },
            timeout=10.0,
        )

    if response.status_code != 200:
        return None

    data = response.json()
    places = data.get("places", [])
    if not places:
        return None

    place = places[0]
    city, country = _extract_city_country(place.get("addressComponents"))

    return {
        "name": place["displayName"]["text"],
        "lat": place["location"]["latitude"],
        "lng": place["location"]["longitude"],
        "placeId": place["id"],
        "category": map_google_type_to_category(place.get("primaryType"), category),
        "city": city,
        "country": country,
    }
