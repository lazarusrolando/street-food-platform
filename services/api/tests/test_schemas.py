import pytest
from pydantic import ValidationError

from app.schemas.community import ScheduleEntry
from app.schemas.discovery import MenuItemUpdate, ReviewCreate
from app.schemas.users import UserUpdate


def test_review_ratings_are_bounded():
    with pytest.raises(ValidationError):
        ReviewCreate(food_rating=6, hygiene_rating=4, value_rating=4)


def test_menu_patch_rejects_empty_and_invalid_null_updates():
    with pytest.raises(ValidationError):
        MenuItemUpdate()
    with pytest.raises(ValidationError):
        MenuItemUpdate(price=None)


def test_user_language_is_allowlisted_and_cannot_be_null():
    assert UserUpdate(preferred_language="ta").preferred_language == "ta"
    with pytest.raises(ValidationError):
        UserUpdate(preferred_language="fr")
    with pytest.raises(ValidationError):
        UserUpdate(preferred_language=None)


def test_schedule_validates_bounds_and_interval():
    with pytest.raises(ValidationError):
        ScheduleEntry(day_of_week=7, start_time="07:00", end_time="10:00", latitude=13, longitude=80)
    with pytest.raises(ValidationError):
        ScheduleEntry(day_of_week=0, start_time="10:00", end_time="10:00", latitude=13, longitude=80)
