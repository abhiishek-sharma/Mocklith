"""Routes for opt-in operational telemetry and protected admin dashboard analytics."""

from typing import Annotated, Literal

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import UUID4, BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.admin.auth import (
    admin_password_is_default,
    create_admin_token,
    require_admin_token,
    verify_admin_credentials,
)
from app.admin.service import (
    AdminAnalyticsResponse,
    TelemetryEventInput,
    compute_admin_analytics,
    record_operational_event,
)
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import enforce_rate_limit, rate_limiter

router = APIRouter(tags=["admin"])

# Slows down password guessing.
ADMIN_LOGINS_PER_MINUTE = 10


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int


@router.post(
    "/api/v1/telemetry/event",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(enforce_rate_limit)],
)
def ingest_telemetry_event(
    payload: TelemetryEventInput,
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, bool]:
    """Record anonymous operational event ONLY if candidate explicitly consented."""
    recorded = record_operational_event(db, payload)
    return {"recorded": recorded}


class PilotRating(BaseModel):
    model_config = ConfigDict(extra="forbid")
    consent: Literal[True]
    choice: Literal["helpful", "slow", "irrelevant", "unclear"]


@router.post("/api/v1/pilot/feedback", status_code=202, dependencies=[Depends(enforce_rate_limit)])
def pilot_feedback(
    payload: PilotRating,
    db: Annotated[Session, Depends(get_db)],
    idempotency_key: Annotated[UUID4 | None, Header()] = None,
) -> dict[str, bool]:
    """A single explicit choice, separate from any background telemetry preference."""
    event = TelemetryEventInput(
        consent=True, event_type="pilot_feedback", feature=f"interview_{payload.choice}"
    )
    key = str(idempotency_key) if idempotency_key else None
    if not record_operational_event(db, event, receipt=key):
        raise HTTPException(409, detail="A different rating was already recorded.")
    return {"recorded": True}


@router.post("/api/v1/admin/login", response_model=AdminLoginResponse)
def admin_login(payload: AdminLoginRequest, request: Request) -> AdminLoginResponse:
    """Authenticate an administrator using environment-configured credentials."""
    address = request.client.host if request.client else "unknown"
    rate_limiter.check(f"admin-login {address}", limit=ADMIN_LOGINS_PER_MINUTE)
    if admin_password_is_default():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Set your own ADMIN_PASSWORD on the server, then restart it to sign in.",
        )
    if not verify_admin_credentials(payload.username, payload.password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid administrator username or password.",
        )
    settings = get_settings()
    token = create_admin_token(payload.username)
    return AdminLoginResponse(
        access_token=token,
        expires_in_minutes=settings.admin_token_ttl_minutes,
    )


@router.get("/api/v1/admin/analytics", response_model=AdminAnalyticsResponse)
async def get_admin_analytics(
    _admin_user: Annotated[str, Depends(require_admin_token)],
    db: Annotated[Session, Depends(get_db)],
) -> AdminAnalyticsResponse:
    """Return operational analytics for the protected admin dashboard."""
    settings = get_settings()
    code_runner_status = "unavailable"
    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            resp = await client.get(f"{settings.code_runner_url}/health")
            code_runner_status = "ok" if resp.status_code == 200 else "degraded"
    except Exception:
        code_runner_status = "unavailable"

    return compute_admin_analytics(db, code_runner_status)
