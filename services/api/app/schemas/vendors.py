from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

VendorType = Literal["cart", "stall", "dhaba", "mess", "tiffin", "food_truck", "shop", "temporary"]
VendorUserRole = Literal["owner", "manager", "staff"]


class VendorCreate(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    vendor_type: VendorType
    description: str | None = Field(default=None, max_length=4000)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Vendor name must contain at least two characters")
        return value

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class VendorUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=180)
    vendor_type: VendorType | None = None
    description: str | None = Field(default=None, max_length=4000)

    @model_validator(mode="after")
    def validate_patch(self) -> "VendorUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one vendor field must be supplied")
        for field_name in ("name", "vendor_type"):
            if field_name in self.model_fields_set and getattr(self, field_name) is None:
                raise ValueError(f"{field_name} cannot be null")
        if self.name is not None:
            self.name = self.name.strip()
            if len(self.name) < 2:
                raise ValueError("Vendor name must contain at least two characters")
        if self.description is not None:
            self.description = self.description.strip() or None
        return self


class VendorResponse(BaseModel):
    id: UUID
    name: str
    slug: str
    vendor_type: VendorType
    description: str | None
    verification_level: str
    currency: str
    status: str
    status_updated_at: datetime | None
    membership_role: VendorUserRole | None = None
    delivery_enabled: bool = False
    delivery_fee: float = 0
    delivery_radius_m: int = 3000
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# Vendor User (Account) Management Schemas
class VendorUserCreate(BaseModel):
    user_id: UUID
    role: VendorUserRole = "staff"


class VendorUserUpdate(BaseModel):
    role: VendorUserRole


class VendorUserResponse(BaseModel):
    vendor_id: UUID
    user_id: UUID
    role: VendorUserRole
    user_display_name: str | None = None
    user_email: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VendorUserListResponse(BaseModel):
    vendor_id: UUID
    user_id: UUID
    role: VendorUserRole
    display_name: str
    email: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

