from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, StrictBool, model_validator


class OrderLineInput(BaseModel):
    menu_item_id: UUID
    quantity: int = Field(ge=1, le=20)


class OrderCreate(BaseModel):
    vendor_id: UUID
    items: list[OrderLineInput] = Field(min_length=1, max_length=30)
    fulfillment_type: Literal["pickup", "delivery"] = "pickup"
    payment_method: Literal["pay_at_vendor", "cash_on_delivery"] = "pay_at_vendor"
    delivery_address: str | None = Field(default=None, min_length=5, max_length=500)
    delivery_latitude: float | None = Field(default=None, ge=-90, le=90)
    delivery_longitude: float | None = Field(default=None, ge=-180, le=180)
    customer_note: str | None = Field(default=None, max_length=500)
    offer_id: UUID | None = None

    @model_validator(mode="after")
    def unique_items(self) -> "OrderCreate":
        item_ids = [item.menu_item_id for item in self.items]
        if len(set(item_ids)) != len(item_ids):
            raise ValueError("Each menu item can only appear once; set its quantity instead")
        if self.customer_note is not None:
            self.customer_note = self.customer_note.strip() or None
        if self.fulfillment_type == "delivery":
            if self.payment_method != "cash_on_delivery":
                raise ValueError("Delivery orders currently support cash on delivery")
            if not self.delivery_address or self.delivery_latitude is None or self.delivery_longitude is None:
                raise ValueError("Delivery address and delivery coordinates are required")
            self.delivery_address = self.delivery_address.strip()
            if len(self.delivery_address) < 5:
                raise ValueError("Delivery address must contain at least five characters")
        elif (self.payment_method != "pay_at_vendor" or self.delivery_address is not None
              or self.delivery_latitude is not None or self.delivery_longitude is not None):
            raise ValueError("Pickup orders must be paid at the vendor and cannot include a delivery address")
        return self


class OrderStatusUpdate(BaseModel):
    status: Literal["accepted", "preparing", "ready", "completed", "rejected"]


class OrderItemResponse(BaseModel):
    id: UUID
    menu_item_id: UUID | None
    item_name: str
    unit_price: Decimal
    quantity: int
    line_total: Decimal


class OrderResponse(BaseModel):
    id: UUID
    vendor_id: UUID
    vendor_name: str
    customer_id: UUID
    customer_name: str
    status: str
    fulfillment_type: str
    payment_method: str
    subtotal: Decimal
    delivery_fee: Decimal
    total: Decimal
    discount: Decimal = Decimal('0.00')
    offer_id: UUID | None = None
    delivery_address: str | None
    delivery_latitude: float | None
    delivery_longitude: float | None
    customer_note: str | None
    created_at: datetime
    updated_at: datetime
    items: list[OrderItemResponse]


class VendorOrderingSettingsUpdate(BaseModel):
    delivery_enabled: bool
    delivery_fee: Decimal = Field(ge=0, max_digits=8, decimal_places=2)
    delivery_radius_m: int = Field(ge=250, le=25_000)


class VendorOrderingSettingsResponse(VendorOrderingSettingsUpdate):
    pass



class OrderHistoryVisibility(BaseModel):
    hidden: StrictBool
    permanent: StrictBool = False
