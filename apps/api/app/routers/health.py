"""Operational health check endpoints."""

from datetime import UTC, datetime

import httpx
from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.database import check_db_health

router = APIRouter(tags=["health"])


class DependencyStatus(BaseModel):
    database: str
    code_runner: str
    live_preload: str


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    timestamp: str
    dependencies: DependencyStatus


@router.get("/health", response_model=HealthResponse)
async def health_check(request: Request) -> HealthResponse:
    """Return service health and downstream dependency readiness."""
    settings = get_settings()
    db_ok = check_db_health()

    code_runner_status = "unavailable"
    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            resp = await client.get(f"{settings.code_runner_url}/health")
            code_runner_status = "ok" if resp.status_code == 200 else "degraded"
    except Exception:
        code_runner_status = "unavailable"

    overall = "ok" if db_ok else "degraded"
    return HealthResponse(
        status=overall,
        service="mocklith-api",
        version="0.1.0",
        environment=settings.mocklith_env,
        timestamp=datetime.now(UTC).isoformat(),
        dependencies=DependencyStatus(
            database="ok" if db_ok else "error",
            code_runner=code_runner_status,
            live_preload=getattr(request.app.state, "live_preload", "disabled"),
        ),
    )
