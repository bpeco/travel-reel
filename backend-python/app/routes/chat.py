"""POST /chat endpoint — full Scout AI chat flow."""

from __future__ import annotations

import json
import logging
import re

from fastapi import APIRouter, Depends, HTTPException
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, ToolMessage

from app.agent.actions import execute_confirmed_action, execute_confirmed_actions
from app.agent.graph import graph
from app.agent.guardrails import generate_deflection_message, log_audit, run_input_guardrails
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


def last_reply_text(messages: list[BaseMessage]) -> str:
    """Text of the last AI message without markdown, or "" if it has none."""
    for msg in reversed(messages):
        if isinstance(msg, AIMessage):
            return strip_markdown(msg.text).strip()
    return ""


def app_note(text: str) -> HumanMessage:
    """A note from the app to the agent, sent as a user turn.

    Claude takes system messages only at the start of a conversation.
    """
    return HumanMessage(content=f"[Note from the app, not written by the user: {text}]")


# Patterns that could be used as prompt injection delimiters in user-controlled context
_CONTEXT_INJECTION_PATTERNS = re.compile(
    r"|".join([
        r"\[/?system\]",
        r"</?system>",
        r"<\|system\|>",
        r"<</?SYS>>",
        r"###\s*system",
        r"\[/?INST\]",
        r"<\|[^>]*?\|>",
    ]),
    re.IGNORECASE,
)


def sanitize_context(text: str | None) -> str:
    """Strip prompt injection delimiters from user-controlled context strings."""
    if not text:
        return text or ""
    return _CONTEXT_INJECTION_PATTERNS.sub("", text).strip()


@router.post("/chat", response_model=ChatResponse)
async def chat(
    body: ChatRequest,
    user_id: str = Depends(get_current_user_id),
) -> ChatResponse:
    # Validate that either message or confirmActions is provided
    if body.message is None and body.confirm_actions is None:
        raise HTTPException(
            status_code=422,
            detail="Either 'message' or 'confirmActions' must be provided",
        )

    # --- Rate limit check (skip for confirmActions since mutations have their own rate limiter) ---
    if body.confirm_actions is None:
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
        if body.confirm_actions is not None:
            confirmed = body.confirm_actions.confirmed
            actions = body.confirm_actions.actions

            # Clear pending actions
            session_manager.set_pending_actions(session.id, [])

            if confirmed:
                results = await execute_confirmed_actions(actions, user_id)
                summary = "; ".join(msg for _, _, msg in results)

                log_audit(
                    "action_confirmed",
                    user_id,
                    session_id=session.id,
                    detail={"actionTypes": [a.type for a in actions]},
                )

                # Pass through LLM for natural, language-matched response
                final_response = summary
                try:
                    context_msg = app_note(
                        f"The user confirmed {len(actions)} action(s) and the app already ran them. Results: {summary}. "
                        f"Acknowledge in 1-3 sentences, without calling any tool. "
                        f"CRITICAL: respond in the SAME language the user has been writing in this conversation."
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
                    final_response = last_reply_text(llm_result["messages"]) or final_response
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
                    detail={"actionTypes": [a.type for a in actions]},
                )

                # Pass through LLM for natural, language-matched response
                cancel_msg = "No problem! I've cancelled that action. What else can I help you with?"
                try:
                    context_msg = app_note(
                        "The user cancelled the pending action(s). "
                        "Acknowledge the cancellation briefly, without calling any tool, and offer to help with something else. "
                        "CRITICAL: respond in the SAME language the user has been writing in this conversation."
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
                    cancel_msg = last_reply_text(llm_result["messages"]) or cancel_msg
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
        # At this point, message must be present (confirmActions returned early)
        if body.message is None:
            raise HTTPException(
                status_code=422,
                detail="Message is required when not confirming an action",
            )

        guardrail_result = await run_input_guardrails(body.message, session.messages)
        if not guardrail_result.passed:
            log_audit(
                "guardrail_blocked",
                user_id,
                session_id=session.id,
                detail={"failedCheck": guardrail_result.failed_check},
            )

            deflection = await generate_deflection_message(
                guardrail_result.failed_check,
                body.message,
                session.messages,
            )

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

        # Build context hint (sanitize all user-controlled fields)
        context_hint = ""
        tc = body.trip_context
        if tc:
            safe_trip_name = sanitize_context(tc.trip_name)
            safe_itin_name = sanitize_context(tc.itinerary_name)
            safe_stops = sanitize_context(tc.stops_context)

            if tc.is_creation_mode and tc.stops_context:
                context_hint = (
                    f"\n[DRAFT MODE — This itinerary does NOT exist in the database yet. "
                    f"The user is previewing stops extracted from a reel before confirming."
                    f"\nTrip ID: {tc.trip_id}"
                    f'\nItinerary name: "{safe_itin_name or "Untitled"}"'
                    f"\nCurrent draft stops:\n{safe_stops}"
                    f"\n\nIMPORTANT: Do NOT call get_itinerary_details, get_trip_details, or get_user_trips — the data above IS the current state."
                    f'\nTo add a stop: use search_nearby_places to find it, then call add_stop_to_itinerary with itineraryId="00000000-0000-0000-0000-000000000000".'
                    f'\nTo remove a stop: call remove_stop_from_itinerary with itineraryId="00000000-0000-0000-0000-000000000000" and stopId="00000000-0000-0000-0000-000000000000" plus the stop name.]'
                )
            else:
                # User is viewing a specific itinerary — be directive
                if tc.itinerary_id:
                    context_hint = (
                        f'\n[Context: User is viewing itinerary "{safe_itin_name}" (ID: {tc.itinerary_id})'
                        f' in trip "{safe_trip_name or "Untitled"}" (ID: {tc.trip_id}).'
                        f'\n\nIMPORTANT: The user is asking about THIS specific itinerary.'
                        f' Start by calling get_itinerary_details with itineraryId="{tc.itinerary_id}"'
                        f' to see the full stops list. Do NOT call get_trip_details unless the user explicitly'
                        f' asks about other itineraries in this trip.]'
                    )
                else:
                    # User is viewing a trip (no specific itinerary) — general context
                    context_hint = "\n[Context: User is viewing"
                    if safe_trip_name:
                        context_hint += f' trip "{safe_trip_name}" (ID: {tc.trip_id})'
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
        pending_actions: list[PendingAction] = []
        for msg in all_messages:
            if isinstance(msg, ToolMessage):
                content = str(msg.content) if msg.content else ""
                if "__pending_action__" in content:
                    try:
                        parsed = json.loads(content)
                        if parsed.get("__pending_action__"):
                            pending_actions.append(PendingAction(
                                type=parsed["type"],
                                description=parsed["description"],
                                params=PendingActionParams(**{
                                    _to_snake(k): v
                                    for k, v in parsed["params"].items()
                                }),
                            ))
                    except (json.JSONDecodeError, KeyError):
                        pass

        if pending_actions:
            # No text bubble — ActionCard shows the description. The history does need it:
            # otherwise the agent forgets the proposal and makes it again. It goes as an app
            # note because the agent copies its own past replies instead of calling the tool.
            response_text = ""
            proposed = "; ".join(a.description for a in pending_actions)
            history_reply = app_note(
                f"Scout called its tools and the app is showing Confirm/Cancel buttons for: {proposed}"
            )
        else:
            response_text = (
                last_reply_text(all_messages)
                or "I apologize, but I had trouble processing that. Could you try again?"
            )
            history_reply = AIMessage(content=response_text)

        # Log tool calls for audit
        for msg in all_messages:
            if isinstance(msg, ToolMessage):
                log_audit(
                    "tool_call",
                    user_id,
                    session_id=session.id,
                    detail={"toolName": msg.name},
                )

        # Store pending actions in session
        if pending_actions:
            session_manager.set_pending_actions(session.id, pending_actions)

        # Add messages to session history
        await session_manager.add_messages(
            session.id, [user_message, history_reply]
        )

        return ChatResponse(
            response=response_text,
            sessionId=session.id,
            pendingActions=pending_actions if pending_actions else None,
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
