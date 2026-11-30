from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

LocationType = Literal["fixed", "scheduled", "live"]
VendorAvailability = Literal["open", "closed", "temporarily_closed", "sold_out"]


class LocationUpdate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    accuracy_m: int | None = Field(default=None, ge=0, le=100_000)
    label: str | None = Field(default=None, max_length=180)


class VendorAvailabilityUpdate(BaseModel):
    status: VendorAvailability
    note: str | None = Field(default=None, max_length=240)


class LocationResponse(BaseModel):
    latitude: float
    longitude: float
    location_type: LocationType
    accuracy_m: int | None
    label: str | None
    freshness: Literal["live", "fixed", "scheduled", "stale"]
    recorded_at: datetime
    expires_at: datetime | None


class NearbyVendor(BaseModel):
    id: UUID
    name: str
    slug: str
    vendor_type: str
    verification_level: str
    status: str
    distance_meters: float
    latitude: float
    longitude: float
    location_type: LocationType
    location_freshness: Literal["live", "fixed", "scheduled"]
    location_label: str | None = None
    accuracy_m: int | None
    location_updated_at: datetime

