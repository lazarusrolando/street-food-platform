from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator


class DeviceTokenUpdate(BaseModel):
    token: str = Field(min_length=20, max_length=512)
    platform: Literal["android", "ios"]

    @field_validator("token")
    @classmethod
    def valid_expo_token(cls, value: str) -> str:
        value = value.strip()
        if not value.startswith(("ExpoPushToken[", "ExponentPushToken[")):
            raise ValueError("Expected an Expo push token")
        return value


class NotificationPreferencesUpdate(BaseModel):
    vendor_updates: bool | None = None
    favorites: bool | None = None
    promotions: bool | None = None
    system: bool | None = None

    @model_validator(mode="after")
    def validate_patch(self) -> "NotificationPreferencesUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one preference must be supplied")
        if any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Preference values cannot be null")
        return self


class NotificationResponse(BaseModel):
    id: UUID
    category: str
    title: str
    body: str
    data: dict
    created_at: datetime
    read_at: datetime | None


class NotificationPreferencesResponse(BaseModel):
    vendor_updates: bool
    favorites: bool
    promotions: bool
    system: bool

