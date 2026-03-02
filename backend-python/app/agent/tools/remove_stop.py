from __future__ import annotations

import json
import logging

from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool

from app.agent.rate_limiter import mutation_rate_limiter
from app.services import supabase_service

logger = logging.getLogger(__name__)

DRAFT_ITINERARY_ID = "00000000-0000-0000-0000-000000000000"


@tool
async def remove_stop_from_itinerary(
    itinerary_id: str,
    stop_id: str,
    stop_name: str,
    config: RunnableConfig = {},  # noqa: B006
) -> str:
    """Propose permanently removing a stop from an itinerary. This will require user confirmation before executing. Use get_itinerary_details first to find the stop ID.

    IMPORTANT: Do NOT use this tool to move a stop between days. Use move_stop_between_days instead.

    Args:
        itinerary_id: The itinerary ID containing the stop. Use 00000000-0000-0000-0000-000000000000 for draft/unsaved itineraries.
        stop_id: The stop ID to remove. Use 00000000-0000-0000-0000-000000000000 for draft itineraries (client matches by name).
        stop_name: The name of the stop being removed (for display)
    """
    user_id = config.get("configurable", {}).get("user_id")
    if not user_id:
        logger.error("[remove_stop tool] No user_id in config")
        return json.dumps({"error": "User not authenticated"})

    rate_result = mutation_rate_limiter.check(user_id)
    if not rate_result.allowed:
        logger.warning("[remove_stop tool] Rate limited: user=%s", user_id)
        return json.dumps({
            "error": "Too many actions. Please wait a moment before making more changes."
        })

    # Skip DB validation for draft itineraries
    if itinerary_id != DRAFT_ITINERARY_ID:
        itin_validation = await supabase_service.validate_itinerary_ownership(
            itinerary_id, user_id
        )
        if not itin_validation.get("valid"):
            logger.error("[remove_stop tool] Ownership validation failed: itinerary=%s user=%s error=%s", itinerary_id, user_id, itin_validation.get("error"))
            return json.dumps({"error": itin_validation.get("error")})

        stop_validation = await supabase_service.validate_stop_in_itinerary(
            stop_id, itinerary_id
        )
        if not stop_validation.get("valid"):
            logger.error("[remove_stop tool] Stop validation failed: stop=%s itinerary=%s error=%s", stop_id, itinerary_id, stop_validation.get("error"))
            return json.dumps({"error": stop_validation.get("error")})

    return json.dumps({
        "__pending_action__": True,
        "status": "PENDING_USER_CONFIRMATION",
        "instruction": "The action has NOT been executed yet. The user will see Confirm/Cancel buttons. You MUST phrase your response as a PROPOSAL — use future or conditional tense. NEVER say you already removed it.",
        "type": "remove_stop",
        "description": f'Remove "{stop_name}" from the itinerary',
        "params": {
            "itineraryId": itinerary_id,
            "stopId": stop_id,
            "stopName": stop_name,
        },
    })
