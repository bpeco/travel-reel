from __future__ import annotations

import json

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.services import supabase_service


@tool
async def get_itinerary_details(itinerary_id: str, config: RunnableConfig) -> str:
    """Get the full itinerary with all stops, including location details and distances. Use when the user asks about a specific itinerary's contents.

    Args:
        itinerary_id: The itinerary ID to get details for (UUID)
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        return json.dumps({"error": "User not authenticated"})

    if config.get("configurable", {}).get("is_draft_mode"):
        return json.dumps({
            "error": "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools."
        })

    try:
        result = await supabase_service.get_itinerary_with_stops(itinerary_id, user_id)
        return json.dumps(result)
    except Exception as e:
        return json.dumps({"error": str(e)})
