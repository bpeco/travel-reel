from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class TripContext(BaseModel):
    trip_id: str = Field(alias="tripId")
    trip_name: str | None = Field(default=None, alias="tripName")
    itinerary_id: str | None = Field(default=None, alias="itineraryId")
    itinerary_name: str | None = Field(default=None, alias="itineraryName")
    stops_context: str | None = Field(default=None, alias="stopsContext")
    is_creation_mode: bool | None = Field(default=None, alias="isCreationMode")

    model_config = {"populate_by_name": True}


class PendingActionParams(BaseModel):
    itinerary_id: str | None = Field(default=None, alias="itineraryId")
    place_name: str | None = Field(default=None, alias="placeName")
    place_id: str | None = Field(default=None, alias="placeId")
    position: int | None = None
    location_id: str | None = Field(default=None, alias="locationId")
    lat: float | None = None
    lng: float | None = None
    category: str | None = None
    city: str | None = None
    country: str | None = None
    day_number: int | None = Field(default=None, alias="dayNumber")
    stop_id: str | None = Field(default=None, alias="stopId")
    stop_name: str | None = Field(default=None, alias="stopName")
    # Fields for move_stop action
    from_day_number: int | None = Field(default=None, alias="fromDayNumber")
    to_day_number: int | None = Field(default=None, alias="toDayNumber")
    # Fields for create_itinerary action
    trip_id: str | None = Field(default=None, alias="tripId")
    itinerary_name: str | None = Field(default=None, alias="itineraryName")
    num_days: int | None = Field(default=None, alias="numDays")
    days: list[dict] | None = None

    model_config = {"populate_by_name": True}


class PendingAction(BaseModel):
    type: Literal["add_stop", "remove_stop", "create_itinerary", "move_stop"]
    description: str
    params: PendingActionParams


class ConfirmActions(BaseModel):
    confirmed: bool
    actions: list[PendingAction]


class ChatRequest(BaseModel):
    message: str | None = Field(default=None, min_length=1, max_length=2000)
    session_id: str | None = Field(default=None, alias="sessionId")
    trip_context: TripContext | None = Field(default=None, alias="tripContext")
    confirm_actions: ConfirmActions | None = Field(default=None, alias="confirmActions")

    model_config = {"populate_by_name": True}


class ChatResponse(BaseModel):
    response: str
    session_id: str = Field(alias="sessionId")
    pending_actions: list[PendingAction] | None = Field(default=None, alias="pendingActions")

    model_config = {"populate_by_name": True, "by_alias": True}
