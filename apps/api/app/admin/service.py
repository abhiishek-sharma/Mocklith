"""Aggregation service for privacy-safe operational analytics."""

from datetime import UTC, datetime, timedelta
from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import case, delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.admin.models import OperationalEvent, PilotReceipt
from app.core.config import get_settings
from app.core.database import check_db_health

TelemetryEventType = Literal[
    "interview_started",
    "interview_completed",
    "interview_interrupted",
    "provider_call",
    "coding_executed",
    "report_generated",
    "pilot_feedback",
]


class TelemetryEventInput(BaseModel):
    consent: bool = False
    event_type: TelemetryEventType
    provider_id: str | None = Field(default=None, max_length=32)
    model: str | None = Field(default=None, max_length=128)
    feature: str | None = Field(default=None, max_length=64)
    status: Literal["ok", "error"] = "ok"
    error_category: str | None = Field(default=None, max_length=32)
    latency_ms: int | None = Field(default=None, ge=0, le=300_000)
    duration_seconds: int | None = Field(default=None, ge=0, le=36_000)


class ModelPerformanceItem(BaseModel):
    provider_id: str
    model: str
    calls: int
    avg_latency_ms: int
    error_count: int


class AdminAnalyticsResponse(BaseModel):
    interview_counts: dict[str, int]
    completion_rate: float
    average_interview_duration_seconds: int
    provider_usage: dict[str, int]
    model_usage: dict[str, int]
    model_performance: list[ModelPerformanceItem]
    api_failures: int
    quota_failures: int
    feature_usage: dict[str, int]
    system_health: dict[str, str]


def record_operational_event(
    db: Session, payload: TelemetryEventInput, *, receipt: str | None = None
) -> bool:
    """Persist an operational event ONLY when telemetry consent is true.

    The write endpoint is open (no sign-in) so that any candidate can opt in, so the table is
    capped: once in a while the oldest rows past the limit are dropped. With the rate limit on the
    endpoint, that bounds how much disk this telemetry can ever use.
    """
    if not payload.consent:
        return False
    event = OperationalEvent(
        event_type=payload.event_type,
        provider_id=payload.provider_id,
        model=payload.model,
        feature=payload.feature,
        status=payload.status,
        error_category=payload.error_category,
        latency_ms=payload.latency_ms,
        duration_seconds=payload.duration_seconds,
    )
    db.add(event)
    if receipt:
        # Persist the event and the idempotency key atomically across workers.
        db.flush()
        db.add(PilotReceipt(key=receipt, event_id=event.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        if receipt and (prior := db.get(PilotReceipt, receipt)):
            original = db.get(OperationalEvent, prior.event_id)
            return bool(original and original.feature == payload.feature)
        raise
    _trim_old_events(db, event.id)
    return True


def _trim_old_events(db: Session, latest_id: int) -> None:
    """Keep the table bounded: drop rows older than the retention window or past the row cap."""
    if latest_id % 500 != 0:
        return
    settings = get_settings()
    cutoff = datetime.now(UTC) - timedelta(days=settings.telemetry_retention_days)
    floor_id = latest_id - settings.telemetry_max_rows
    expired = (OperationalEvent.created_at < cutoff) | (OperationalEvent.id <= floor_id)
    ids = select(OperationalEvent.id).where(expired)
    db.execute(delete(PilotReceipt).where(PilotReceipt.event_id.in_(ids)))
    db.execute(delete(OperationalEvent).where(expired))
    db.commit()


def compute_admin_analytics(db: Session, code_runner_status: str) -> AdminAnalyticsResponse:
    """Aggregate operational metrics in the database, over the retention window only.

    Everything is grouped in SQL rather than read into memory, so a large table (or a flood of
    opt-in events) cannot exhaust the dashboard's worker.
    """
    settings = get_settings()
    cutoff = datetime.now(UTC) - timedelta(days=settings.telemetry_retention_days)
    recent = OperationalEvent.created_at >= cutoff
    is_error = OperationalEvent.status == "error"

    def totals(column) -> dict[str, int]:
        rows = db.execute(
            select(column, func.count()).where(recent, column.is_not(None)).group_by(column)
        ).all()
        return {str(key): int(count) for key, count in rows}

    counts = dict(
        db.execute(
            select(OperationalEvent.event_type, func.count())
            .where(recent)
            .group_by(OperationalEvent.event_type)
        ).all()
    )
    started = int(counts.get("interview_started", 0))
    completed = int(counts.get("interview_completed", 0))
    interrupted = int(counts.get("interview_interrupted", 0))
    completion_rate = round((completed / started) * 100, 1) if started else 0.0

    avg_duration = db.execute(
        select(func.avg(OperationalEvent.duration_seconds)).where(
            recent,
            OperationalEvent.event_type == "interview_completed",
            OperationalEvent.duration_seconds.is_not(None),
        )
    ).scalar()

    failures, quota_failures = db.execute(
        select(
            func.sum(case((is_error, 1), else_=0)),
            func.sum(case((is_error & (OperationalEvent.error_category == "quota"), 1), else_=0)),
        ).where(recent)
    ).one()

    performance_rows = db.execute(
        select(
            OperationalEvent.provider_id,
            OperationalEvent.model,
            func.count(),
            func.avg(OperationalEvent.latency_ms),
            func.sum(case((is_error, 1), else_=0)),
        )
        .where(
            recent, OperationalEvent.provider_id.is_not(None), OperationalEvent.model.is_not(None)
        )
        .group_by(OperationalEvent.provider_id, OperationalEvent.model)
        .order_by(OperationalEvent.provider_id, OperationalEvent.model)
    ).all()
    model_performance = [
        ModelPerformanceItem(
            provider_id=str(provider),
            model=str(model),
            calls=int(calls),
            avg_latency_ms=round(avg_latency) if avg_latency is not None else 0,
            error_count=int(errors or 0),
        )
        for provider, model, calls, avg_latency, errors in performance_rows
    ]

    total_events = db.execute(
        select(func.count()).select_from(OperationalEvent).where(recent)
    ).scalar_one()
    return AdminAnalyticsResponse(
        interview_counts={
            "started": started,
            "completed": completed,
            "interrupted": interrupted,
            "total_events": int(total_events or 0),
        },
        completion_rate=completion_rate,
        average_interview_duration_seconds=round(avg_duration) if avg_duration is not None else 0,
        provider_usage=totals(OperationalEvent.provider_id),
        model_usage=totals(OperationalEvent.model),
        model_performance=model_performance,
        api_failures=int(failures or 0),
        quota_failures=int(quota_failures or 0),
        feature_usage=totals(OperationalEvent.feature),
        system_health={
            "database": "ok" if check_db_health() else "error",
            "code_runner": code_runner_status,
        },
    )
