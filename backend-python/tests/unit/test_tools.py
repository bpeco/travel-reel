import json
from unittest.mock import AsyncMock, patch

import pytest

from app.agent.rate_limiter import mutation_rate_limiter, search_places_rate_limiter


class TestGetUserTrips:
    @pytest.mark.asyncio
    async def test_blocks_in_draft_mode(self):
        from app.agent.tools.get_user_trips import get_user_trips

        result = await get_user_trips.ainvoke(
            input={},
            config={"configurable": {"user_id": "u1", "is_draft_mode": True}},
        )
        parsed = json.loads(result)
        assert "Draft mode is active" in parsed["error"]

    @pytest.mark.asyncio
    async def test_requires_auth(self):
        from app.agent.tools.get_user_trips import get_user_trips

        result = await get_user_trips.ainvoke(
            input={},
            config={"configurable": {}},
        )
        parsed = json.loads(result)
        assert parsed["error"] == "User not authenticated"

    @pytest.mark.asyncio
    @patch("app.agent.tools.get_user_trips.supabase_service")
    async def test_returns_trips(self, mock_svc):
        from app.agent.tools.get_user_trips import get_user_trips

        mock_svc.get_user_trips = AsyncMock(return_value=[
            {"id": "trip1", "name": "Rome Trip", "itineraryCount": 2}
        ])

        result = await get_user_trips.ainvoke(
            input={},
            config={"configurable": {"user_id": "u1", "is_draft_mode": False}},
        )
        parsed = json.loads(result)
        assert len(parsed["trips"]) == 1
        assert parsed["trips"][0]["name"] == "Rome Trip"


class TestSearchNearbyPlaces:
    def setup_method(self):
        search_places_rate_limiter.reset_all()

    @pytest.mark.asyncio
    @patch("app.agent.tools.search_nearby_places.places_service")
    async def test_returns_places(self, mock_svc):
        from app.agent.tools.search_nearby_places import search_nearby_places

        mock_svc.search_places = AsyncMock(return_value=[
            {"name": "Trattoria Roma", "lat": 41.9, "lng": 12.5, "placeId": "p1", "category": "gastronomia"}
        ])

        result = await search_nearby_places.ainvoke(
            {"query": "restaurants in Rome", "max_results": 3},
            config={"configurable": {"user_id": "u1"}},
        )
        parsed = json.loads(result)
        assert len(parsed["places"]) == 1

    @pytest.mark.asyncio
    @patch("app.agent.tools.search_nearby_places.places_service")
    async def test_no_results(self, mock_svc):
        from app.agent.tools.search_nearby_places import search_nearby_places

        mock_svc.search_places = AsyncMock(return_value=[])

        result = await search_nearby_places.ainvoke(
            {"query": "xyznonexistent", "max_results": 3},
            config={"configurable": {"user_id": "u1"}},
        )
        parsed = json.loads(result)
        assert "No places found" in parsed["message"]


class TestAddStop:
    def setup_method(self):
        mutation_rate_limiter.reset_all()

    @pytest.mark.asyncio
    async def test_requires_auth(self):
        from app.agent.tools.add_stop import add_stop_to_itinerary

        result = await add_stop_to_itinerary.ainvoke(
            {
                "itinerary_id": "00000000-0000-0000-0000-000000000000",
                "place_name": "Test",
                "place_id": "p1",
            },
            config={"configurable": {}},
        )
        parsed = json.loads(result)
        assert parsed["error"] == "User not authenticated"

    @pytest.mark.asyncio
    @patch("app.agent.tools.add_stop.supabase_service")
    @patch("app.agent.tools.add_stop.places_service")
    async def test_returns_pending_action_draft(self, mock_places, mock_svc):
        from app.agent.tools.add_stop import add_stop_to_itinerary

        mock_svc.upsert_location = AsyncMock(return_value="loc-1")

        result = await add_stop_to_itinerary.ainvoke(
            {
                "itinerary_id": "00000000-0000-0000-0000-000000000000",
                "place_name": "Colosseum",
                "place_id": "place_123",
                "lat": 41.89,
                "lng": 12.49,
                "category": "iconico",
            },
            config={"configurable": {"user_id": "u1", "is_draft_mode": True}},
        )
        parsed = json.loads(result)
        assert parsed["__pending_action__"] is True
        assert parsed["type"] == "add_stop"
        assert "Colosseum" in parsed["description"]


class TestRemoveStop:
    def setup_method(self):
        mutation_rate_limiter.reset_all()

    @pytest.mark.asyncio
    async def test_requires_auth(self):
        from app.agent.tools.remove_stop import remove_stop_from_itinerary

        result = await remove_stop_from_itinerary.ainvoke(
            {
                "itinerary_id": "00000000-0000-0000-0000-000000000000",
                "stop_id": "00000000-0000-0000-0000-000000000000",
                "stop_name": "Test",
            },
            config={"configurable": {}},
        )
        parsed = json.loads(result)
        assert parsed["error"] == "User not authenticated"

    @pytest.mark.asyncio
    async def test_returns_pending_action_draft(self):
        from app.agent.tools.remove_stop import remove_stop_from_itinerary

        result = await remove_stop_from_itinerary.ainvoke(
            {
                "itinerary_id": "00000000-0000-0000-0000-000000000000",
                "stop_id": "00000000-0000-0000-0000-000000000000",
                "stop_name": "Colosseum",
            },
            config={"configurable": {"user_id": "u1", "is_draft_mode": True}},
        )
        parsed = json.loads(result)
        assert parsed["__pending_action__"] is True
        assert parsed["type"] == "remove_stop"
        assert "Colosseum" in parsed["description"]
