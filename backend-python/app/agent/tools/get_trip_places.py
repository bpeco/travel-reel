from __future__ import annotations

import json
import logging

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.services import supabase_service

logger = logging.getLogger(__name__)


@tool
async def get_trip_places(trip_id: str, category: str | None = None, config: RunnableConfig = {}) -> str:  # noqa: B006
    """Get saved places for a trip, optionally filtered by category. Use this when the user asks about their saved places, recommendations, or bookmarked locations.

    Args:
        trip_id: The trip ID (UUID)
        category: Optional category filter. One of: gastronomy, landmarks, culture, activities, shopping, nightlife, nature
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        return json.dumps({"error": "User not authenticated"})

    if config.get("configurable", {}).get("is_draft_mode"):
        return json.dumps({
            "error": "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools."
        })

    try:
        places = await supabase_service.get_trip_places(trip_id, user_id, category)
        if not places:
            return json.dumps({"places": [], "message": "No saved places found for this trip."})
        return json.dumps({"places": places, "count": len(places)})
    except Exception:
        logger.exception("Tool error in get_trip_places")
        return json.dumps({"error": "Failed to process request. Please try again."})
