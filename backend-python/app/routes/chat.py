"""POST /chat endpoint — full Scout AI chat flow."""

from __future__ import annotations

import json
import logging
import re

from fastapi import APIRouter, Depends, HTTPException
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage

from app.agent.actions import execute_confirmed_action
from app.agent.graph import graph
from app.agent.guardrails import log_audit, run_input_guardrails
from app.agent.rate_limiter import chat_rate_limiter
from app.agent.session import session_manager
from app.middleware.auth import get_current_user_id
from app.types.chat import ChatRequest, ChatResponse, PendingAction, PendingActionParams

logger = logging.getLogger(__name__)
router = APIRouter()


def strip_markdown(text: str) -> str:
    """Remove common markdown formatting from text."""
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"\*(.+?)\*", r"\1", text)
    text = re.sub(r"__(.+?)__", r"\1", text)
    text = re.sub(r"_(.+?)_", r"\1", text)
    text = re.sub(r"^#{1,6}\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"```[\s\S]*?```", "", text)
    text = re.sub(r"`(.+?)`", r"\1", text)
    return text


@router.post("/chat", response_model=ChatResponse)
async def chat(
    body: ChatRequest,
    user_id: str = Depends(get_current_user_id),
) -> ChatResponse:
    # Validate that either message or confirmAction is provided
    if body.message is None and body.confirm_action is None:
        raise HTTPException(
            status_code=422,
            detail="Either 'message' or 'confirmAction' must be provided",
        )

    # --- Rate limit check (skip for confirmAction since mutations have their own rate limiter) ---
    if body.confirm_action is None:
        rate_result = chat_rate_limiter.check(user_id)
        if not rate_result.allowed:
            log_audit(
                "rate_limited",
                user_id,
                session_id=body.session_id,
                detail={"retryAfterMs": rate_result.retry_after_ms},
            )
            raise HTTPException(
                status_code=429,
                detail="You're sending messages too quickly. Please wait a moment.",
            )

    try:
        # Get or create session
        session = session_manager.get_or_create_session(body.session_id, user_id)

        # Handle action confirmation flow
        if body.confirm_action is not None:
            confirmed = body.confirm_action.confirmed
            action = body.confirm_action.action

            # Clear pending action
            session_manager.set_pending_action(session.id, None)

            if confirmed:
                result_msg = await execute_confirmed_action(action, user_id)

                log_audit(
                    "action_confirmed",
                    user_id,
                    session_id=session.id,
                    detail={"actionType": action.type},
                )

                # Pass through LLM for natural, language-matched response
                final_response = result_msg
                try:
                    context_msg = SystemMessage(
                        content=(
                            f'The user confirmed the action. Result: "{result_msg}". '
                            f"Acknowledge this to the user in 1-2 sentences. "
                            f"CRITICAL: respond in the SAME language the user has been writing in this conversation."
                        )
                    )
                    llm_result = await graph.ainvoke(
                        {
                            "messages": [*session.messages, context_msg],
                            "user_id": user_id,
                            "is_draft_mode": False,
                            "active_trip_id": None,
                            "active_trip_name": None,
                        },
                        config={"configurable": {"user_id": user_id}},
                    )
                    all_msgs = llm_result["messages"]
                    last_ai = next(
                        (m for m in reversed(all_msgs) if isinstance(m, AIMessage)),
                        None,
                    )
                    if last_ai and isinstance(last_ai.content, str) and last_ai.content.strip():
                        final_response = strip_markdown(last_ai.content)
                except Exception:
                    pass  # Fallback to hardcoded English

                await session_manager.add_messages(session.id, [
                    HumanMessage(content="Yes, confirmed."),
                    AIMessage(content=final_response),
                ])

                return ChatResponse(
                    response=final_response,
                    sessionId=session.id,
                )
            else:
                log_audit(
                    "action_cancelled",
                    user_id,
                    session_id=session.id,
                    detail={"actionType": action.type},
                )

                # Pass through LLM for natural, language-matched response
                cancel_msg = "No problem! I've cancelled that action. What else can I help you with?"
                try:
                    context_msg = SystemMessage(
                        content=(
                            "The user cancelled the pending action. "
                            "Acknowledge the cancellation briefly and offer to help with something else. "
                            "CRITICAL: respond in the SAME language the user has been writing in this conversation."
                        )
                    )
                    llm_result = await graph.ainvoke(
                        {
                            "messages": [*session.messages, context_msg],
                            "user_id": user_id,
                            "is_draft_mode": False,
                            "active_trip_id": None,
                            "active_trip_name": None,
                        },
                        config={"configurable": {"user_id": user_id}},
                    )
                    all_msgs = llm_result["messages"]
                    last_ai = next(
                        (m for m in reversed(all_msgs) if isinstance(m, AIMessage)),
                        None,
                    )
                    if last_ai and isinstance(last_ai.content, str) and last_ai.content.strip():
                        cancel_msg = strip_markdown(last_ai.content)
                except Exception:
                    pass  # Fallback to hardcoded English

                await session_manager.add_messages(session.id, [
                    HumanMessage(content="No, cancel."),
                    AIMessage(content=cancel_msg),
                ])

                return ChatResponse(
                    response=cancel_msg,
                    sessionId=session.id,
                )

        # --- Input guardrails ---
        # At this point, message must be present (confirmAction returned early)
        if body.message is None:
            raise HTTPException(
                status_code=422,
                detail="Message is required when not confirming an action",
            )

        guardrail_result = await run_input_guardrails(body.message)
        if not guardrail_result.passed:
            log_audit(
                "guardrail_blocked",
                user_id,
                session_id=session.id,
                detail={"failedCheck": guardrail_result.failed_check},
            )

            if guardrail_result.failed_check == "harmful_content":
                deflection = "I can only help with travel-related topics. Would you like help planning a trip or managing your itineraries?"
            elif guardrail_result.failed_check == "topic_boundary":
                deflection = "I'm your travel assistant! I can help with trip planning, finding places, and managing your itineraries. What travel plans can I help with?"
            else:
                deflection = "I'm here to help with your travel plans! What destinations or trips would you like to explore?"

            await session_manager.add_messages(session.id, [
                HumanMessage(content=body.message),
                AIMessage(content=deflection),
            ])

            return ChatResponse(
                response=deflection,
                sessionId=session.id,
            )

        # Use sanitized message
        sanitized_message = guardrail_result.sanitized_message
        user_message = HumanMessage(content=sanitized_message)

        # Determine draft mode
        is_draft_mode = bool(
            body.trip_context and body.trip_context.is_creation_mode
        )

        # Build context hint
        context_hint = ""
        tc = body.trip_context
        if tc:
            if tc.is_creation_mode and tc.stops_context:
                context_hint = (
                    f"\n[DRAFT MODE — This itinerary does NOT exist in the database yet. "
                    f"The user is previewing stops extracted from a reel before confirming."
                    f"\nTrip ID: {tc.trip_id}"
                    f'\nItinerary name: "{tc.itinerary_name or "Untitled"}"'
                    f"\nCurrent draft stops:\n{tc.stops_context}"
                    f"\n\nIMPORTANT: Do NOT call get_itinerary_details, get_trip_details, or get_user_trips — the data above IS the current state."
                    f'\nTo add a stop: use search_nearby_places to find it, then call add_stop_to_itinerary with itineraryId="00000000-0000-0000-0000-000000000000".'
                    f'\nTo remove a stop: call remove_stop_from_itinerary with itineraryId="00000000-0000-0000-0000-000000000000" and stopId="00000000-0000-0000-0000-000000000000" plus the stop name.]'
                )
            else:
                # User is viewing a specific itinerary — be directive
                if tc.itinerary_id:
                    context_hint = (
                        f'\n[Context: User is viewing itinerary "{tc.itinerary_name}" (ID: {tc.itinerary_id})'
                        f' in trip "{tc.trip_name or "Untitled"}" (ID: {tc.trip_id}).'
                        f'\n\nIMPORTANT: The user is asking about THIS specific itinerary.'
                        f' Start by calling get_itinerary_details with itineraryId="{tc.itinerary_id}"'
                        f' to see the full stops list. Do NOT call get_trip_details unless the user explicitly'
                        f' asks about other itineraries in this trip.]'
                    )
                else:
                    # User is viewing a trip (no specific itinerary) — general context
                    context_hint = "\n[Context: User is viewing"
                    if tc.trip_name:
                        context_hint += f' trip "{tc.trip_name}" (ID: {tc.trip_id})'
                    else:
                        context_hint += f" trip (ID: {tc.trip_id})"
                    context_hint += "]"

        message_with_context = (
            HumanMessage(content=sanitized_message + context_hint)
            if context_hint
            else user_message
        )

        # Invoke the LangGraph agent
        result = await graph.ainvoke(
            {
                "messages": [*session.messages, message_with_context],
                "user_id": user_id,
                "is_draft_mode": is_draft_mode,
                "active_trip_id": None,
                "active_trip_name": None,
            },
            config={
                "configurable": {
                    "user_id": user_id,
                    "is_draft_mode": is_draft_mode,
                },
            },
        )

        # Extract all messages and check for pending actions first
        all_messages = result["messages"]

        # Check for pending actions in tool messages
        pending_action: PendingAction | None = None
        for msg in all_messages:
            if isinstance(msg, ToolMessage):
                content = str(msg.content) if msg.content else ""
                if "__pending_action__" in content:
                    try:
                        parsed = json.loads(content)
                        if parsed.get("__pending_action__"):
                            pending_action = PendingAction(
                                type=parsed["type"],
                                description=parsed["description"],
                                params=PendingActionParams(**{
                                    _to_snake(k): v
                                    for k, v in parsed["params"].items()
                                }),
                            )
                    except (json.JSONDecodeError, KeyError):
                        pass

        # Extract the final AI message (may be absent if graph short-circuited on pending action)
        last_ai_message = None
        for msg in reversed(all_messages):
            if isinstance(msg, AIMessage):
                last_ai_message = msg
                break

        if pending_action:
            # No text bubble — ActionCard shows the description
            response_text = ""
        elif last_ai_message and isinstance(last_ai_message.content, str):
            response_text = strip_markdown(last_ai_message.content)
        else:
            response_text = "I apologize, but I had trouble processing that. Could you try again?"

        # Log tool calls for audit
        for msg in all_messages:
            if isinstance(msg, ToolMessage):
                log_audit(
                    "tool_call",
                    user_id,
                    session_id=session.id,
                    detail={"toolName": msg.name},
                )

        # Store pending action in session
        if pending_action:
            session_manager.set_pending_action(session.id, pending_action)

        # Add messages to session history
        await session_manager.add_messages(
            session.id, [user_message, AIMessage(content=response_text)]
        )

        return ChatResponse(
            response=response_text,
            sessionId=session.id,
            pendingAction=pending_action,
        )

    except HTTPException:
        raise
    except Exception:
        logger.exception("Chat request failed for user %s", user_id)
        raise HTTPException(
            status_code=500,
            detail="Failed to process chat message. Please try again.",
        )


def _to_snake(name: str) -> str:
    """Convert camelCase to snake_case."""
    import re
    s1 = re.sub(r"(.)([A-Z][a-z]+)", r"\1_\2", name)
    return re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", s1).lower()
