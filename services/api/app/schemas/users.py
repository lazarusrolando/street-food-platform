from typing import Literal

from pydantic import BaseModel, Field, model_validator

LanguageCode = Literal["en", "ta", "hi", "te", "ml", "kn", "bn", "mr", "gu"]


class UserUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=2, max_length=120)
    preferred_language: LanguageCode | None = None

    @model_validator(mode="after")
    def validate_update(self) -> "UserUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one profile field must be supplied")
        for field in ("display_name", "preferred_language"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        if self.display_name is not None:
            self.display_name = self.display_name.strip()
            if len(self.display_name) < 2:
                raise ValueError("Display name must contain at least two characters")
        return self

