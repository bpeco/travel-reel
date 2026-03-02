"""Supabase client — only the queries used by Scout AI tools."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from supabase import Client, create_client

from app.config import get_settings

_client: Client | None = None


def get_supabase() -> Client:
    global _client
    if _client is None:
        settings = get_settings()
        _client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    return _client


async def get_user_trips(user_id: str) -> list[dict[str, Any]]:
    """Get all trips for a user with itinerary counts."""
    sb = get_supabase()

    result = (
        sb.table("trips")
        .select("id, name, description, destination, created_at")
        .eq("user_id", user_id)
        .is_("deleted_at", "null")
        .order("created_at", desc=True)
        .execute()
    )

    trips = result.data or []

    trips_with_counts = []
    for trip in trips:
        count_result = (
            sb.table("itineraries")
            .select("id", count="exact")
            .eq("trip_id", trip["id"])
            .is_("deleted_at", "null")
            .execute()
        )
        trips_with_counts.append({
            "id": trip["id"],
            "name": trip["name"],
            "description": trip.get("description"),
            "destination": trip.get("destination"),
            "itineraryCount": count_result.count or 0,
            "createdAt": trip["created_at"],
        })

    return trips_with_counts


async def get_trip_with_itineraries(trip_id: str, user_id: str) -> dict[str, Any]:
    """Get trip details with itinerary summaries."""
    sb = get_supabase()

    # Validate ownership
    trip_result = (
        sb.table("trips")
        .select("id, name")
        .eq("id", trip_id)
        .eq("user_id", user_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not trip_result or not trip_result.data:
        raise ValueError("Trip not found or access denied")

    # Fetch itineraries
    itin_result = (
        sb.table("itineraries")
        .select("id, name, status, created_at, reel_id, num_days")
        .eq("trip_id", trip_id)
        .is_("deleted_at", "null")
        .order("created_at", desc=True)
        .execute()
    )

    itineraries = itin_result.data or []
    itin_ids = [i["id"] for i in itineraries]

    # Fetch stop counts and categories
    categories_map: dict[str, list[str]] = {}
    stop_count_map: dict[str, int] = {}

    if itin_ids:
        stops_result = (
            sb.table("stops")
            .select("itinerary_id, locations:location_id (category)")
            .in_("itinerary_id", itin_ids)
            .is_("deleted_at", "null")
            .execute()
        )

        for row in stops_result.data or []:
            itin_id = row["itinerary_id"]
            stop_count_map[itin_id] = stop_count_map.get(itin_id, 0) + 1
            loc = row.get("locations")
            if loc and loc.get("category"):
                cats = categories_map.setdefault(itin_id, [])
                if loc["category"] not in cats:
                    cats.append(loc["category"])

    return {
        "tripId": trip_id,
        "itineraries": [
            {
                "id": i["id"],
                "name": i["name"],
                "status": i["status"],
                "createdAt": i["created_at"],
                "reelId": i.get("reel_id"),
                "dayCount": i.get("num_days", 0),
                "categories": categories_map.get(i["id"], []),
                "stopCount": stop_count_map.get(i["id"], 0),
            }
            for i in itineraries
        ],
    }


async def get_itinerary_with_stops(itinerary_id: str, user_id: str) -> dict[str, Any]:
    """Get full itinerary with stops and location details."""
    sb = get_supabase()

    # Fetch itinerary with trip ownership check
    itin_result = (
        sb.table("itineraries")
        .select("id, name, status, reel_id, trip_id, created_at, num_days, trips!inner(user_id)")
        .eq("id", itinerary_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not itin_result or not itin_result.data:
        raise ValueError("Itinerary not found")

    trip_data = itin_result.data.get("trips", {})
    if trip_data.get("user_id") != user_id:
        raise ValueError("Access denied")

    itinerary = itin_result.data

    # Fetch itinerary days
    days_result = (
        sb.table("itinerary_days")
        .select("id, day_number, name, planned_date")
        .eq("itinerary_id", itinerary_id)
        .is_("deleted_at", "null")
        .order("day_number", desc=False)
        .execute()
    )
    days = days_result.data or []

    # Fetch stops with locations
    stops_result = (
        sb.table("stops")
        .select("id, order_index, user_notes, day_id, locations:location_id (id, name, lat, lng, google_place_id, category, city, country)")
        .eq("itinerary_id", itinerary_id)
        .is_("deleted_at", "null")
        .order("order_index", desc=False)
        .execute()
    )

    stop_rows = stops_result.data or []

    def _build_stop(s: dict) -> dict | None:
        loc = s.get("locations")
        if not loc:
            return None
        return {
            "id": s["id"],
            "orderIndex": s["order_index"],
            "userNotes": s.get("user_notes"),
            "location": {
                "id": loc["id"],
                "name": loc["name"],
                "lat": loc["lat"],
                "lng": loc["lng"],
                "placeId": loc["google_place_id"],
                "category": loc["category"],
                "city": loc.get("city"),
                "country": loc.get("country"),
            },
        }

    result: dict[str, Any] = {
        "id": itinerary["id"],
        "name": itinerary["name"],
        "status": itinerary["status"],
        "reelId": itinerary.get("reel_id"),
        "tripId": itinerary["trip_id"],
        "createdAt": itinerary["created_at"],
        "dayCount": itinerary.get("num_days", 0),
    }

    if days:
        # Multi-day: group stops by day
        stops_by_day: dict[str, list[dict]] = {}
        for s in stop_rows:
            stop_data = _build_stop(s)
            if not stop_data:
                continue
            day_id = s.get("day_id")
            stops_by_day.setdefault(day_id, []).append(stop_data)

        result["days"] = [
            {
                "dayId": d["id"],
                "dayNumber": d["day_number"],
                "name": d.get("name"),
                "plannedDate": d.get("planned_date"),
                "stops": stops_by_day.get(d["id"], []),
            }
            for d in days
        ]
    else:
        # Single-day / legacy: flat stops list
        result["stops"] = [
            built
            for s in stop_rows
            if (built := _build_stop(s)) is not None
        ]

    return {"itinerary": result}


async def get_day_id_by_number(itinerary_id: str, day_number: int) -> str | None:
    """Get the day ID for a specific day number in an itinerary."""
    sb = get_supabase()

    result = (
        sb.table("itinerary_days")
        .select("id")
        .eq("itinerary_id", itinerary_id)
        .eq("day_number", day_number)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not result or not result.data:
        return None

    return result.data["id"]


async def get_first_day_id(itinerary_id: str) -> str | None:
    """Get the first day ID for an itinerary (lowest day_number)."""
    sb = get_supabase()

    result = (
        sb.table("itinerary_days")
        .select("id")
        .eq("itinerary_id", itinerary_id)
        .is_("deleted_at", "null")
        .order("day_number", desc=False)
        .limit(1)
        .maybe_single()
        .execute()
    )

    if not result or not result.data:
        return None

    return result.data["id"]


async def validate_itinerary_ownership(
    itinerary_id: str, user_id: str
) -> dict[str, Any]:
    """Validate that an itinerary belongs to a given user."""
    sb = get_supabase()

    try:
        result = (
            sb.table("itineraries")
            .select("id, trip_id, trips!inner(user_id)")
            .eq("id", itinerary_id)
            .is_("deleted_at", "null")
            .single()
            .execute()
        )
    except Exception:
        return {
            "valid": False,
            "error": f'Itinerary not found for ID "{itinerary_id}". Use get_trip_details to find valid itinerary IDs.',
        }

    if not result.data:
        return {
            "valid": False,
            "error": f'Itinerary not found for ID "{itinerary_id}". Use get_trip_details to find valid itinerary IDs.',
        }

    trip_data = result.data.get("trips", {})
    if trip_data.get("user_id") != user_id:
        return {"valid": False, "error": "You don't have access to this itinerary."}

    return {"valid": True, "tripId": result.data["trip_id"]}


async def validate_stop_in_itinerary(stop_id: str, itinerary_id: str) -> dict[str, Any]:
    """Validate that a stop exists within a given itinerary."""
    sb = get_supabase()

    result = (
        sb.table("stops")
        .select("id")
        .eq("id", stop_id)
        .eq("itinerary_id", itinerary_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not result or not result.data:
        return {
            "valid": False,
            "error": f'Stop not found for ID "{stop_id}" in this itinerary. Use get_itinerary_details to find valid stop IDs.',
        }

    return {"valid": True}


async def upsert_location(details: dict[str, Any]) -> str:
    """Upsert a location into the cache and return its UUID."""
    sb = get_supabase()
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=60)

    sb.table("locations").upsert(
        {
            "name": details["name"],
            "category": details["category"],
            "lat": details["lat"],
            "lng": details["lng"],
            "city": details.get("city"),
            "country": details.get("country"),
            "google_place_id": details["google_place_id"],
            "cached_at": now.isoformat(),
            "expires_at": expires_at.isoformat(),
        },
        on_conflict="google_place_id",
    ).execute()

    # Fetch the ID separately (upsert doesn't support .select() in this client version)
    result = (
        sb.table("locations")
        .select("id")
        .eq("google_place_id", details["google_place_id"])
        .single()
        .execute()
    )

    if not result.data:
        raise ValueError("Failed to upsert location")

    return result.data["id"]


async def insert_stop(itinerary_id: str, location_id: str, order_index: int) -> str:
    """Insert a new stop into an itinerary."""
    sb = get_supabase()

    result = (
        sb.table("stops")
        .insert({
            "itinerary_id": itinerary_id,
            "location_id": location_id,
            "order_index": order_index,
        })
        .execute()
    )

    if not result.data:
        raise ValueError("Failed to insert stop")

    return result.data[0]["id"]


async def soft_delete_stop(stop_id: str, itinerary_id: str) -> None:
    """Soft-delete a stop using deleted_at."""
    sb = get_supabase()

    sb.table("stops").update(
        {"deleted_at": datetime.now(timezone.utc).isoformat()}
    ).eq("id", stop_id).eq("itinerary_id", itinerary_id).execute()


async def get_trip_places(trip_id: str, user_id: str, category: str | None = None) -> list[dict[str, Any]]:
    """Get saved places for a trip with optional category filter."""
    sb = get_supabase()

    # Verify trip ownership
    trip_result = (
        sb.table("trips")
        .select("id")
        .eq("id", trip_id)
        .eq("user_id", user_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )
    if not trip_result or not trip_result.data:
        raise ValueError("Trip not found or access denied")

    # Fetch places with location data
    query = (
        sb.table("trip_places")
        .select("id, category, creator_tip, source, locations:location_id (id, name, lat, lng, google_place_id, category, city, country, photo_url, rating, price_level)")
        .eq("trip_id", trip_id)
        .is_("deleted_at", "null")
    )

    if category:
        query = query.eq("category", category)

    result = query.order("created_at", desc=True).execute()

    places = []
    for row in result.data or []:
        loc = row.get("locations")
        if not loc:
            continue
        places.append({
            "id": row["id"],
            "category": row["category"],
            "creatorTip": row.get("creator_tip"),
            "source": row.get("source"),
            "location": {
                "id": loc["id"],
                "name": loc["name"],
                "lat": loc["lat"],
                "lng": loc["lng"],
                "placeId": loc["google_place_id"],
                "category": loc["category"],
                "city": loc.get("city"),
                "country": loc.get("country"),
                "rating": loc.get("rating"),
            },
        })

    return places


async def get_saved_place_location(place_id: str, user_id: str) -> dict[str, Any] | None:
    """Get location data for a saved place (trip_places), verifying user access."""
    sb = get_supabase()

    result = (
        sb.table("trip_places")
        .select("id, location_id, category, locations:location_id (id, name, lat, lng, google_place_id, category, city, country)")
        .eq("id", place_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not result or not result.data:
        return None

    loc = result.data.get("locations")
    if not loc:
        return None

    return {
        "locationId": loc["id"],
        "name": loc["name"],
        "lat": loc["lat"],
        "lng": loc["lng"],
        "placeId": loc["google_place_id"],
        "category": loc["category"],
        "city": loc.get("city"),
        "country": loc.get("country"),
    }


async def get_locations_by_ids(location_ids: list[str]) -> list[dict[str, Any]]:
    """Fetch location data for multiple location IDs."""
    sb = get_supabase()

    result = (
        sb.table("locations")
        .select("id, name, lat, lng, category, city, country, google_place_id")
        .in_("id", location_ids)
        .execute()
    )

    return result.data or []


async def validate_trip_ownership(trip_id: str, user_id: str) -> dict[str, Any]:
    """Validate that a trip belongs to a given user."""
    sb = get_supabase()

    result = (
        sb.table("trips")
        .select("id, name")
        .eq("id", trip_id)
        .eq("user_id", user_id)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )

    if not result or not result.data:
        return {
            "valid": False,
            "error": f'Trip not found for ID "{trip_id}". Use get_user_trips to find valid trip IDs.',
        }

    return {"valid": True, "tripName": result.data.get("name")}


async def create_full_itinerary(
    trip_id: str,
    itinerary_name: str,
    days: list[dict[str, Any]],
) -> str:
    """Create a full itinerary with days and stops in the database.

    Args:
        trip_id: Trip UUID
        itinerary_name: Name for the itinerary
        days: List of day objects, each with dayNumber and stops list.
              Each stop has locationId and orderIndex.

    Returns:
        The created itinerary UUID.
    """
    sb = get_supabase()

    # 1. Create itinerary row (reel_id is null for Scout-created itineraries)
    itin_result = (
        sb.table("itineraries")
        .insert({
            "trip_id": trip_id,
            "reel_id": None,
            "name": itinerary_name,
            "status": "confirmed",
        })
        .execute()
    )

    if not itin_result.data:
        raise ValueError("Failed to create itinerary")

    itinerary_id = itin_result.data[0]["id"]

    # 2. Create days and stops
    for day_data in days:
        day_number = day_data.get("dayNumber", 1)
        stops = day_data.get("stops", [])

        # Create itinerary_days row
        day_result = (
            sb.table("itinerary_days")
            .insert({
                "itinerary_id": itinerary_id,
                "day_number": day_number,
            })
            .execute()
        )

        if not day_result.data:
            raise ValueError(f"Failed to create day {day_number}")

        day_id = day_result.data[0]["id"]

        # Batch-insert stops for this day
        if stops:
            stop_inserts = [
                {
                    "itinerary_id": itinerary_id,
                    "day_id": day_id,
                    "location_id": stop["locationId"],
                    "order_index": stop.get("orderIndex", idx),
                }
                for idx, stop in enumerate(stops)
            ]

            sb.table("stops").insert(stop_inserts).execute()

    return itinerary_id


def reset_client() -> None:
    """Reset cached client (for testing)."""
    global _client
    _client = None
