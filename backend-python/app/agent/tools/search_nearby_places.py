from __future__ import annotations

import json
import logging

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.agent.rate_limiter import search_places_rate_limiter
from app.services import places_service

logger = logging.getLogger(__name__)


@tool
async def search_nearby_places(
    query: str,
    max_results: int = 5,
    config: RunnableConfig = {},  # noqa: B006
) -> str:
    """Search for places using Google Places API. Use this to find restaurants, attractions, hotels, etc. Always use this tool instead of guessing place details.

    Args:
        query: Search query, e.g. 'restaurants near the Duomo Florence' or 'best coffee shops in Tokyo'
        max_results: Maximum number of results to return (1-5)
    """
    max_results = max(1, min(5, max_results))

    user_id = config.get("configurable", {}).get("user_id")
    if user_id:
        rate_result = search_places_rate_limiter.check(user_id)
        if not rate_result.allowed:
            return json.dumps({
                "error": "Too many place searches. Please wait a moment before searching again."
            })

    try:
        results = await places_service.search_places(query, max_results)
        if not results:
            return json.dumps({
                "message": "No places found for that query. Try a different search term."
            })
        return json.dumps({"places": results})
    except Exception:
        logger.exception("Tool error in search_nearby_places")
        return json.dumps({"error": "Failed to process request. Please try again."})
