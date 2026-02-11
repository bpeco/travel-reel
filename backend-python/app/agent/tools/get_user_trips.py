from __future__ import annotations

import json

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.services import supabase_service


@tool
async def get_user_trips(config: RunnableConfig) -> str:
    """Get all trips for the current user, including itinerary counts. Use this when the user asks about their trips."""
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        return json.dumps({"error": "User not authenticated"})

    if config.get("configurable", {}).get("is_draft_mode"):
        return json.dumps({
            "error": "Draft mode is active. The current itinerary data is already in the conversation context. Do not call database lookup tools."
        })

    try:
        trips = await supabase_service.get_user_trips(user_id)
        return json.dumps({"trips": trips})
    except Exception as e:
        return json.dumps({"error": str(e)})
