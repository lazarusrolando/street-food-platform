from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from app.schemas.locations import LocationType
from pydantic import BaseModel, Field, field_validator, model_validator


class MenuCategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    position: int = Field(default=0, ge=0, le=10_000)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Category name cannot be blank")
        return value


class MenuItemCreate(BaseModel):
    category_id: UUID | None = None
    name: str = Field(min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    price: Decimal = Field(ge=0, max_digits=10, decimal_places=2)
    is_vegetarian: bool | None = None
    spice_level: int | None = Field(default=None, ge=0, le=5)
    prep_time_minutes: int = Field(default=10, ge=1, le=240)
    serving_size: str | None = Field(default=None, max_length=80)
    is_house_special: bool = False
    is_available: bool = True

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Menu item name cannot be blank")
        return value

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class MenuItemUpdate(BaseModel):
    category_id: UUID | None = None
    name: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = Field(default=None, max_length=2000)
    price: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    is_vegetarian: bool | None = None
    spice_level: int | None = Field(default=None, ge=0, le=5)
    prep_time_minutes: int | None = Field(default=None, ge=1, le=240)
    serving_size: str | None = Field(default=None, max_length=80)
    is_house_special: bool | None = None
    is_available: bool | None = None

    @model_validator(mode="after")
    def validate_patch(self) -> "MenuItemUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one menu item field must be supplied")
        for field in ("name", "price", "is_available"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        if self.name is not None:
            self.name = self.name.strip()
            if not self.name:
                raise ValueError("Menu item name cannot be blank")
        if self.description is not None:
            self.description = self.description.strip() or None
        return self


class MenuItemResponse(BaseModel):
    id: UUID
    vendor_id: UUID
    category_id: UUID | None
    category_name: str | None = None
    name: str
    description: str | None
    price: Decimal
    currency: str
    is_vegetarian: bool | None
    spice_level: int | None
    prep_time_minutes: int
    serving_size: str | None
    is_house_special: bool
    is_available: bool
    updated_at: datetime


class MenuCategoryResponse(BaseModel):
    id: UUID
    name: str
    position: int
    items: list[MenuItemResponse]


class ReviewCreate(BaseModel):
    food_rating: int = Field(ge=1, le=5)
    hygiene_rating: int = Field(ge=1, le=5)
    value_rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)

    @field_validator("comment")
    @classmethod
    def clean_comment(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class ReviewResponse(BaseModel):
    id: UUID
    vendor_id: UUID
    user_id: UUID
    display_name: str
    food_rating: int
    hygiene_rating: int
    value_rating: int
    overall_rating: float
    comment: str | None
    helpful_count: int
    created_at: datetime
    updated_at: datetime


class VendorRatingResponse(BaseModel):
    vendor_id: UUID
    review_count: int
    food_rating: float | None
    community_hygiene_rating: float | None
    value_rating: float | None


class SearchResult(BaseModel):
    result_type: Literal["vendor", "food"]
    vendor_id: UUID
    vendor_name: str
    vendor_type: str
    verification_level: str
    status: str
    distance_meters: float | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_type: LocationType | None = None
    location_label: str | None = None
    location_updated_at: datetime | None = None
    menu_item_id: UUID | None = None
    menu_item_name: str | None = None
    price: Decimal | None = None
    currency: str


class FavoriteResponse(BaseModel):
    vendor_id: UUID
    created_at: datetime


class TrendingDishResponse(BaseModel):
    vendor_id: UUID
    vendor_name: str
    vendor_type: str
    menu_item_id: UUID
    item_name: str
    item_price: Decimal
    item_currency: str
    item_is_vegetarian: bool | None
    item_spice_level: int | None
    item_prep_time_minutes: int
    order_count_30m: int
    order_count_2h: int
    latitude: float | None
    longitude: float | None
    location_type: LocationType | None
    location_label: str | None
    distance_meters: float | None = None
    snapshot_at: datetime

