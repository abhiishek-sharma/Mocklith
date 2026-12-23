"""Environment-configured admin authentication using signed timed tokens."""

import secrets
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.core.config import get_settings

_bearer_scheme = HTTPBearer(auto_error=False)


def _serializer() -> URLSafeTimedSerializer:
    settings = get_settings()
    return URLSafeTimedSerializer(settings.admin_session_secret, salt="mocklith-admin-auth")


def verify_admin_credentials(username: str, password: str) -> bool:
    """Compare supplied admin credentials in constant time."""
    settings = get_settings()
    # compare_digest only accepts non-ASCII text as bytes.
    user_ok = secrets.compare_digest(username.strip().encode(), settings.admin_username.encode())
    pass_ok = secrets.compare_digest(password.encode(), settings.admin_password.encode())
    return user_ok and pass_ok


def create_admin_token(username: str) -> str:
    """Issue a signed timed token for an authenticated admin session."""
    return _serializer().dumps({"sub": username, "role": "admin"})


def require_admin_token(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
) -> str:
    """FastAPI dependency validating Bearer admin token."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin authentication required.",
        )
    settings = get_settings()
    max_age = settings.admin_token_ttl_minutes * 60
    try:
        data = _serializer().loads(credentials.credentials, max_age=max_age)
    except SignatureExpired as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin session expired. Please sign in again.",
        ) from exc
    except BadSignature as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin token.",
        ) from exc
    return str(data.get("sub", "admin"))
