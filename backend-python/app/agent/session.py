"""In-memory session management with TTL and LLM summarization."""

from __future__ import annotations

import uuid

from cachetools import TTLCache
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI

from app.types.chat import PendingAction

MAX_MESSAGES = 25
SESSION_TTL_S = 30 * 60  # 30 minutes


class ChatSession:
    __slots__ = ("id", "user_id", "messages", "pending_actions")

    def __init__(self, session_id: str, user_id: str) -> None:
        self.id = session_id
        self.user_id = user_id
        self.messages: list[BaseMessage] = []
        self.pending_actions: list[PendingAction] = []


class SessionManager:
    """Manages chat sessions with automatic TTL expiry via cachetools."""

    def __init__(self, maxsize: int = 1000, ttl: int = SESSION_TTL_S) -> None:
        self._sessions: TTLCache[str, ChatSession] = TTLCache(maxsize=maxsize, ttl=ttl)

    def get_session(self, session_id: str) -> ChatSession | None:
        return self._sessions.get(session_id)

    def create_session(self, user_id: str) -> ChatSession:
        session = ChatSession(session_id=str(uuid.uuid4()), user_id=user_id)
        self._sessions[session.id] = session
        return session

    def get_or_create_session(
        self, session_id: str | None, user_id: str
    ) -> ChatSession:
        if session_id:
            existing = self.get_session(session_id)
            if existing and existing.user_id == user_id:
                return existing
        return self.create_session(user_id)

    async def add_messages(
        self, session_id: str, new_messages: list[BaseMessage]
    ) -> None:
        session = self._sessions.get(session_id)
        if not session:
            return

        session.messages.extend(new_messages)

        # Trim if over limit
        if len(session.messages) > MAX_MESSAGES:
            overflow = len(session.messages) - MAX_MESSAGES
            to_summarize = session.messages[:overflow]
            to_keep = session.messages[overflow:]

            try:
                summary = await _summarize_messages(to_summarize)
                session.messages = [
                    SystemMessage(content=f"[Previous conversation summary: {summary}]"),
                    *to_keep,
                ]
            except Exception:
                # If summarization fails, just keep the most recent messages
                session.messages = list(to_keep)

    def set_pending_actions(
        self, session_id: str, actions: list[PendingAction]
    ) -> None:
        session = self._sessions.get(session_id)
        if session:
            session.pending_actions = actions

    def clear_all(self) -> None:
        self._sessions.clear()

    @property
    def session_count(self) -> int:
        return len(self._sessions)


async def _summarize_messages(messages: list[BaseMessage]) -> str:
    llm = ChatOpenAI(model="gpt-4o-mini", temperature=0, max_tokens=300)

    conversation_text = "\n".join(
        f"{'User' if isinstance(m, HumanMessage) else 'Assistant' if isinstance(m, AIMessage) else 'System'}: {m.content}"
        for m in messages
    )

    result = await llm.ainvoke([
        SystemMessage(
            content=(
                "Summarize this conversation in 2-3 concise sentences, preserving ALL identifiers and names. "
                "CRITICAL: Preserve exact UUIDs, trip IDs, itinerary IDs, stop IDs, trip names, location names, and actions taken. "
                "Example format: 'User asked about trip \"Paris Adventure\" (ID: a1b2c3d4-...). "
                "Added stops: Eiffel Tower (stop ID: e5f6g7h8-...), Louvre Museum. "
                "Removed: Arc de Triomphe from itinerary \"Day 1\" (ID: i9j0k1l2-...).'"
            )
        ),
        HumanMessage(content=conversation_text),
    ])

    return str(result.content) if isinstance(result.content, str) else str(result.content)


# Global session manager instance
session_manager = SessionManager()
