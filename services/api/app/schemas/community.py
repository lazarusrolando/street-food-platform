from datetime import date, time
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator


class ScheduleEntry(BaseModel):
    day_of_week: int = Field(ge=0, le=6, description="Monday is 0")
    start_time: time
    end_time: time
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    label: str | None = Field(default=None, max_length=180)
    valid_from: date | None = None
    valid_until: date | None = None

    @model_validator(mode="after")
    def valid_range(self) -> "ScheduleEntry":
        if self.start_time == self.end_time:
            raise ValueError("Schedule start and end time must differ")
        if self.valid_from and self.valid_until and self.valid_until < self.valid_from:
            raise ValueError("valid_until must not be earlier than valid_from")
        return self


class ScheduleUpdate(BaseModel):
    entries: list[ScheduleEntry] = Field(max_length=40)


class ScheduleResponse(ScheduleEntry):
    id: UUID
    location_id: UUID
    timezone: str


ReportReason = Literal[
    "incorrect_location", "incorrect_menu", "incorrect_price", "fake_vendor", "spam",
    "offensive_review", "fraud", "unsafe_food", "other",
]


class ReportCreate(BaseModel):
    target_type: Literal["vendor", "review", "menu_item", "location"]
    target_id: UUID
    reason: ReportReason
    details: str | None = Field(default=None, max_length=2000)


class ReportStatusUpdate(BaseModel):
    status: Literal["under_review", "resolved", "rejected"]


class VerificationUpdate(BaseModel):
    verification_level: Literal["unverified", "community_added", "community_verified", "platform_verified"]
    note: str | None = Field(default=None, max_length=2000)


class ReviewModerationUpdate(BaseModel):
    status: Literal["visible", "pending", "hidden"]


class AccountStatusUpdate(BaseModel):
    is_active: bool

