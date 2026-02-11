"""Google Places API client — only the functions used by Scout AI tools."""

from __future__ import annotations

from typing import Any

import httpx

from app.config import get_settings

PLACES_API_URL = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = "places.id,places.displayName,places.location,places.primaryType,places.addressComponents"

# Google Place type -> app category mapping
GOOGLE_TYPE_TO_CATEGORY: dict[str, str] = {
    # Cultura
    "museum": "cultura",
    "art_gallery": "cultura",
    "church": "cultura",
    "hindu_temple": "cultura",
    "mosque": "cultura",
    "synagogue": "cultura",
    "library": "cultura",
    "cultural_center": "cultura",
    "performing_arts_theater": "cultura",
    "historical_landmark": "cultura",
    # Gastronomia
    "restaurant": "gastronomia",
    "cafe": "gastronomia",
    "bakery": "gastronomia",
    "bar": "gastronomia",
    "coffee_shop": "gastronomia",
    "fast_food_restaurant": "gastronomia",
    "meal_delivery": "gastronomia",
    "meal_takeaway": "gastronomia",
    "ice_cream_shop": "gastronomia",
    # Naturaleza
    "park": "naturaleza",
    "national_park": "naturaleza",
    "hiking_area": "naturaleza",
    "campground": "naturaleza",
    "beach": "naturaleza",
    "marina": "naturaleza",
    "zoo": "naturaleza",
    "aquarium": "naturaleza",
    "botanical_garden": "naturaleza",
    # Iconico
    "tourist_attraction": "iconico",
    "landmark": "iconico",
    "monument": "iconico",
    "city_hall": "iconico",
    "convention_center": "iconico",
    # Compras
    "shopping_mall": "compras",
    "clothing_store": "compras",
    "department_store": "compras",
    "market": "compras",
    "gift_shop": "compras",
    "jewelry_store": "compras",
    "book_store": "compras",
}

VALID_CATEGORIES = {"cultura", "gastronomia", "naturaleza", "iconico", "compras"}


def map_google_type_to_category(
    google_type: str | None, fallback: str | None = None
) -> str:
    if google_type and google_type in GOOGLE_TYPE_TO_CATEGORY:
        return GOOGLE_TYPE_TO_CATEGORY[google_type]
    if fallback and fallback in VALID_CATEGORIES:
        return fallback
    return "iconico"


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
