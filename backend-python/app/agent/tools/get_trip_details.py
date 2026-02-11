from __future__ import annotations

import json

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.services import supabase_service


@tool
async def get_trip_details(trip_id: str, config: RunnableConfig) -> str:
    """Get details and itineraries for a specific trip. Use after identifying the trip ID from get_user_trips.

    Args:
        trip_id: The trip ID to get details for (UUID)
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        return json.dumps({"error": "User not authenticated"})

    if config.get("configurable", {}).get("is_draft_mode"):
        return json.dumps({
            "error": "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools."
        })

    try:
        result = await supabase_service.get_trip_with_itineraries(trip_id, user_id)
        return json.dumps(result)
    except Exception as e:
        return json.dumps({"error": str(e)})
