import pytest
from langchain_core.messages import AIMessage, HumanMessage

from app.agent.session import SessionManager


class TestSessionManager:
    def setup_method(self):
        self.manager = SessionManager(maxsize=100, ttl=1800)

    def test_create_session(self):
        session = self.manager.create_session("user1")
        assert session.id is not None
        assert session.user_id == "user1"
        assert session.messages == []
        assert session.pending_actions == []

    def test_get_session(self):
        session = self.manager.create_session("user1")
        retrieved = self.manager.get_session(session.id)
        assert retrieved is not None
        assert retrieved.id == session.id

    def test_get_session_not_found(self):
        result = self.manager.get_session("nonexistent-id")
        assert result is None

    def test_get_or_create_existing(self):
        session = self.manager.create_session("user1")
        result = self.manager.get_or_create_session(session.id, "user1")
        assert result.id == session.id

    def test_get_or_create_wrong_user(self):
        session = self.manager.create_session("user1")
        result = self.manager.get_or_create_session(session.id, "user2")
        assert result.id != session.id  # Should create new session

    def test_get_or_create_no_session_id(self):
        result = self.manager.get_or_create_session(None, "user1")
        assert result.id is not None
        assert result.user_id == "user1"

    @pytest.mark.asyncio
    async def test_add_messages(self):
        session = self.manager.create_session("user1")
        await self.manager.add_messages(session.id, [
            HumanMessage(content="Hello"),
            AIMessage(content="Hi there!"),
        ])
        retrieved = self.manager.get_session(session.id)
        assert retrieved is not None
        assert len(retrieved.messages) == 2

    @pytest.mark.asyncio
    async def test_add_messages_nonexistent_session(self):
        # Should not raise
        await self.manager.add_messages("fake-id", [HumanMessage(content="Hello")])

    def test_set_pending_actions(self):
        from app.types.chat import PendingAction, PendingActionParams

        session = self.manager.create_session("user1")
        action = PendingAction(
            type="add_stop",
            description="Add test stop",
            params=PendingActionParams(itinerary_id="itin-1"),
        )
        self.manager.set_pending_actions(session.id, [action])
        retrieved = self.manager.get_session(session.id)
        assert retrieved is not None
        assert len(retrieved.pending_actions) == 1
        assert retrieved.pending_actions[0].type == "add_stop"

    def test_clear_pending_actions(self):
        from app.types.chat import PendingAction, PendingActionParams

        session = self.manager.create_session("user1")
        action = PendingAction(
            type="add_stop",
            description="Add test stop",
            params=PendingActionParams(itinerary_id="itin-1"),
        )
        self.manager.set_pending_actions(session.id, [action])
        self.manager.set_pending_actions(session.id, [])
        retrieved = self.manager.get_session(session.id)
        assert retrieved is not None
        assert retrieved.pending_actions == []

    def test_session_count(self):
        assert self.manager.session_count == 0
        self.manager.create_session("user1")
        assert self.manager.session_count == 1
        self.manager.create_session("user2")
        assert self.manager.session_count == 2

    def test_clear_all(self):
        self.manager.create_session("user1")
        self.manager.create_session("user2")
        self.manager.clear_all()
        assert self.manager.session_count == 0

    @pytest.mark.asyncio
    async def test_summarization_triggers_at_25_messages(self):
        """Verify that summarization triggers when exceeding 25 messages."""
        from unittest.mock import AsyncMock, patch

        session = self.manager.create_session("user1")

        # Add 26 messages (exceeds MAX_MESSAGES = 25)
        messages = []
        for i in range(26):
            msg = HumanMessage(content=f"Message {i}") if i % 2 == 0 else AIMessage(content=f"Response {i}")
            messages.append(msg)

        # Mock the summarization function
        with patch("app.agent.session._summarize_messages", new_callable=AsyncMock) as mock_summarize:
            mock_summarize.return_value = "Summary of previous conversation"

            await self.manager.add_messages(session.id, messages)

            # Verify summarization was called
            assert mock_summarize.called
            # Verify messages were trimmed (should have summary + MAX_MESSAGES)
            retrieved = self.manager.get_session(session.id)
            assert retrieved is not None
            # SystemMessage (summary) + 25 messages = 26 total
            assert len(retrieved.messages) == 26
            # First message should be the summary
            assert "Previous conversation summary" in retrieved.messages[0].content

    @pytest.mark.asyncio
    async def test_summarization_preserves_ids(self):
        """Verify that the summarization prompt asks to preserve UUIDs and names."""
        from unittest.mock import AsyncMock, patch

        session = self.manager.create_session("user1")

        # Create messages with trip/itinerary IDs and names
        messages = []
        for i in range(26):
            if i % 2 == 0:
                content = f"User asked about trip 'Paris Adventure' (ID: a1b2c3d4-{i:04d}-0000-0000-000000000000)"
            else:
                content = f"Added stop: Eiffel Tower (stop ID: e5f6g7h8-{i:04d}-0000-0000-000000000000)"
            msg = HumanMessage(content=content) if i % 2 == 0 else AIMessage(content=content)
            messages.append(msg)

        # Mock the LLM to capture the prompt
        with patch("app.agent.session.ChatOpenAI") as MockLLM:
            mock_llm_instance = AsyncMock()
            mock_llm_instance.ainvoke = AsyncMock(return_value=AsyncMock(content="Test summary"))
            MockLLM.return_value = mock_llm_instance

            await self.manager.add_messages(session.id, messages)

            # Verify LLM was called with max_tokens=300
            MockLLM.assert_called_once()
            call_kwargs = MockLLM.call_args[1]
            assert call_kwargs["max_tokens"] == 300

            # Verify prompt includes instructions to preserve IDs
            ainvoke_call = mock_llm_instance.ainvoke.call_args[0][0]
            system_message = ainvoke_call[0]
            assert "CRITICAL" in system_message.content
            assert "UUIDs" in system_message.content or "UUID" in system_message.content
            assert "trip IDs" in system_message.content or "trip ID" in system_message.content
            assert "itinerary IDs" in system_message.content or "itinerary ID" in system_message.content
