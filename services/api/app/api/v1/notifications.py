import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlite3 import Connection

from app.api.v1.auth import get_current_user
from app.core.database import get_db
from app.repositories import notifications as repository
from app.schemas.notifications import (
    DeviceTokenUpdate,
    NotificationPreferencesResponse,
    NotificationPreferencesUpdate,
    NotificationResponse,
)

def private_no_cache(response: Response) -> None:
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/notifications", tags=["notifications"],
                   dependencies=[Depends(private_no_cache)])


@router.get("", response_model=list[NotificationResponse])
def list_notifications(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=100_000),
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> list[NotificationResponse]:
    return [NotificationResponse.model_validate(row) for row in repository.list_notifications(db, user["id"], limit, offset)]


@router.patch("/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
def mark_notification_read(
    notification_id: uuid.UUID,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> Response:
    if not repository.mark_read(db, user["id"], notification_id):
        raise HTTPException(status_code=404, detail={"code": "NOTIFICATION_NOT_FOUND", "message": "Notification not found"})
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/device", status_code=status.HTTP_200_OK)
def register_device(
    payload: DeviceTokenUpdate,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> dict:
    with db.transaction():
        return repository.register_device(db, user["id"], payload.token, payload.platform)


@router.delete("/device", status_code=status.HTTP_204_NO_CONTENT)
def remove_device(
    token: str = Query(min_length=20, max_length=512),
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> Response:
    repository.remove_device(db, user["id"], token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/preferences", response_model=NotificationPreferencesResponse)
def get_preferences(
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> NotificationPreferencesResponse:
    row = repository.get_preferences(db, user["id"])
    return NotificationPreferencesResponse.model_validate(row)


@router.patch("/preferences", response_model=NotificationPreferencesResponse)
def update_preferences(
    payload: NotificationPreferencesUpdate,
    db: Connection = Depends(get_db),
    user: dict = Depends(get_current_user),
) -> NotificationPreferencesResponse:
    with db.transaction():
        row = repository.update_preferences(db, user["id"], payload.model_dump(exclude_unset=True))
    return NotificationPreferencesResponse.model_validate(row)

