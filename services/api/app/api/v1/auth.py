import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import InvalidTokenError
from sqlite3 import Connection, IntegrityError

from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import enforce_rate_limit
from app.core.security import JWT_AUDIENCE, JWT_ISSUER, create_access_token, hash_password, verify_password
from app.repositories.auth import (
    create_user,
    delete_user_account,
    find_refresh_token_for_update,
    find_user_by_email,
    find_user_by_id,
    insert_refresh_token,
    revoke_refresh_by_hash,
    revoke_refresh_family,
    revoke_refresh_token,
    update_user_profile,
)
from app.schemas.auth import (
    AuthResponse,
    DeleteAccountRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    UserResponse,
)
from app.schemas.users import UserUpdate

router = APIRouter(prefix="/auth", tags=["auth"])
bearer_scheme = HTTPBearer(auto_error=False)
REFRESH_WINDOW = settings.refresh_token_days * 24 * 60 * 60


def _auth_error() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail={"code": "INVALID_CREDENTIALS", "message": "Authentication failed"},
        headers={"WWW-Authenticate": "Bearer"},
    )


def _parse_timestamp(value: object) -> datetime:
    """Parse timestamps from the database, which may arrive as text under SQLite."""
    if isinstance(value, datetime):
        return value
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed


def _issue_refresh_session(
    connection: Connection,
    user_id: uuid.UUID,
    family_id: uuid.UUID | None = None,
) -> tuple[TokenPair, uuid.UUID]:
    refresh_value = secrets.token_urlsafe(48)
    refresh_id = uuid.uuid4()
    refresh_expires_at = datetime.now(UTC) + timedelta(days=settings.refresh_token_days)
    access_value, _ = create_access_token(user_id)
    insert_refresh_token(
        connection,
        refresh_id,
        family_id or uuid.uuid4(),
        user_id,
        hashlib.sha256(refresh_value.encode("utf-8")).hexdigest(),
        refresh_expires_at,
    )
    tokens = TokenPair(
        access_token=access_value,
        expires_in=settings.access_token_minutes * 60,
        refresh_token=refresh_value,
        refresh_expires_in=REFRESH_WINDOW,
    )
    return tokens, refresh_id


def _refresh_hash(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Connection = Depends(get_db),
) -> AuthResponse:
    enforce_rate_limit(request, "register", limit=5, window_seconds=3600)
    password_hash = hash_password(payload.password)
    try:
        with db.transaction():
            user = create_user(
                db, uuid.uuid4(), str(payload.email), payload.display_name, password_hash, payload.platform_role
            )
            tokens, _ = _issue_refresh_session(db, user["id"])
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "ACCOUNT_EXISTS", "message": "An account already uses this email"},
        ) from exc
    return AuthResponse(user=UserResponse.model_validate(user), tokens=tokens)


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    request: Request,
    db: Connection = Depends(get_db),
) -> AuthResponse:
    enforce_rate_limit(request, "login", limit=settings.auth_rate_limit, window_seconds=900)
    user = find_user_by_email(db, str(payload.email), include_password=True)
    if user is None or not verify_password(payload.password, user["password_hash"]) or not user["is_active"]:
        raise _auth_error()

    with db.transaction():
        tokens, _ = _issue_refresh_session(db, user["id"])
    public_user = {key: user[key] for key in ("id", "email", "display_name", "preferred_language", "platform_role")}
    return AuthResponse(user=UserResponse.model_validate(public_user), tokens=tokens)


@router.post("/refresh", response_model=TokenPair)
def refresh(
    payload: RefreshRequest,
    request: Request,
    db: Connection = Depends(get_db),
) -> TokenPair:
    enforce_rate_limit(request, "refresh", limit=30, window_seconds=900)
    token_hash = _refresh_hash(payload.refresh_token)
    new_tokens: TokenPair | None = None
    authentication_failed = False

    with db.transaction():
        current = find_refresh_token_for_update(db, token_hash)
        if current is None:
            raise _auth_error()

        now = datetime.now(UTC)
        if current["revoked_at"] is not None:
            revoke_refresh_family(db, current["family_id"], now)
            authentication_failed = True
        elif _parse_timestamp(current["expires_at"]) <= now:
            revoke_refresh_token(db, current["id"], now)
            authentication_failed = True
        else:
            user = find_user_by_id(db, current["user_id"], include_active=True)
            if user is None or not user["is_active"]:
                revoke_refresh_family(db, current["family_id"], now)
                authentication_failed = True
            else:
                new_tokens, replacement_id = _issue_refresh_session(
                    db, user["id"], current["family_id"]
                )
                revoke_refresh_token(db, current["id"], now, replacement_id)

    if authentication_failed or new_tokens is None:
        raise _auth_error()
    return new_tokens


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(payload: LogoutRequest, db: Connection = Depends(get_db)) -> Response:
    with db.transaction():
        revoke_refresh_by_hash(db, _refresh_hash(payload.refresh_token), datetime.now(UTC))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Connection = Depends(get_db),
) -> dict:
    if credentials is None:
        raise _auth_error()
    try:
        claims = jwt.decode(
            credentials.credentials,
            settings.jwt_signing_key,
            algorithms=["HS256"],
            audience=JWT_AUDIENCE,
            issuer=JWT_ISSUER,
        )
        if claims.get("token_use") != "access":
            raise InvalidTokenError("Wrong token type")
        user_id = uuid.UUID(claims["sub"])
    except (InvalidTokenError, KeyError, ValueError) as exc:
        raise _auth_error() from exc

    user = find_user_by_id(db, user_id, include_active=True)
    if user is None or not user["is_active"]:
        raise _auth_error()
    return user


@router.get("/me", response_model=UserResponse)
def get_me(current_user: dict = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse)
def update_me(
    payload: UserUpdate,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> UserResponse:
    with db.transaction():
        user = update_user_profile(db, current_user["id"], payload.model_dump(exclude_unset=True))
    if user is None:
        raise _auth_error()
    return UserResponse.model_validate(user)


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(
    payload: DeleteAccountRequest,
    request: Request,
    db: Connection = Depends(get_db),
    current_user: dict = Depends(get_current_user),
) -> Response:
    enforce_rate_limit(request, f"account-delete:{current_user['id']}", limit=3, window_seconds=3600)
    user = find_user_by_id(db, current_user["id"], include_active=True, include_password=True)
    if user is None or not verify_password(payload.password, user.get("password_hash")):
        raise _auth_error()
    with db.transaction():
        delete_user_account(db, current_user["id"])
    return Response(status_code=status.HTTP_204_NO_CONTENT)

