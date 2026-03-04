from __future__ import annotations

import json
import logging

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.services import supabase_service

logger = logging.getLogger(__name__)


@tool
async def get_itinerary_details(itinerary_id: str, config: RunnableConfig) -> str:
    """Get the full itinerary with all stops, including location details and distances. Use when the user asks about a specific itinerary's contents.

    Args:
        itinerary_id: The itinerary ID to get details for (UUID)
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        logger.error("[get_itinerary_details] No user_id in config")
        return json.dumps({"error": "User not authenticated"})

    if config.get("configurable", {}).get("is_draft_mode"):
        return json.dumps({
            "error": "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools."
        })

    try:
        result = await supabase_service.get_itinerary_with_stops(itinerary_id, user_id)
        return json.dumps(result)
    except Exception:
        logger.exception("Tool error in get_itinerary_details for itinerary=%s user=%s", itinerary_id, user_id)
        return json.dumps({"error": "Failed to process request. Please try again."})
