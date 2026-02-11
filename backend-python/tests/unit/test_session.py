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
        assert session.pending_action is None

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

    def test_set_pending_action(self):
        from app.types.chat import PendingAction, PendingActionParams

        session = self.manager.create_session("user1")
        action = PendingAction(
            type="add_stop",
            description="Add test stop",
            params=PendingActionParams(itinerary_id="itin-1"),
        )
        self.manager.set_pending_action(session.id, action)
        retrieved = self.manager.get_session(session.id)
        assert retrieved is not None
        assert retrieved.pending_action is not None
        assert retrieved.pending_action.type == "add_stop"

    def test_clear_pending_action(self):
        from app.types.chat import PendingAction, PendingActionParams

        session = self.manager.create_session("user1")
        action = PendingAction(
            type="add_stop",
            description="Add test stop",
            params=PendingActionParams(itinerary_id="itin-1"),
        )
        self.manager.set_pending_action(session.id, action)
        self.manager.set_pending_action(session.id, None)
        retrieved = self.manager.get_session(session.id)
        assert retrieved is not None
        assert retrieved.pending_action is None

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
