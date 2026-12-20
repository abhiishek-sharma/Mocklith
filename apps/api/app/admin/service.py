"""Aggregation service for privacy-safe operational analytics."""

from typing import Literal

from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.admin.models import OperationalEvent
from app.core.database import check_db_health

TelemetryEventType = Literal[
    "interview_started",
    "interview_completed",
    "interview_interrupted",
    "provider_call",
    "coding_executed",
    "report_generated",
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


def record_operational_event(db: Session, payload: TelemetryEventInput) -> bool:
    """Persist an operational event ONLY when telemetry consent is true."""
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
    db.commit()
    return True


def compute_admin_analytics(db: Session, code_runner_status: str) -> AdminAnalyticsResponse:
    """Aggregate operational metrics without accessing any candidate content."""
    rows = db.execute(select(OperationalEvent)).scalars().all()

    started = sum(1 for r in rows if r.event_type == "interview_started")
    completed = sum(1 for r in rows if r.event_type == "interview_completed")
    interrupted = sum(1 for r in rows if r.event_type == "interview_interrupted")
    completion_rate = round((completed / started) * 100, 1) if started > 0 else 0.0

    durations = [
        r.duration_seconds
        for r in rows
        if r.event_type == "interview_completed" and r.duration_seconds is not None
    ]
    avg_duration = round(sum(durations) / len(durations)) if durations else 0

    provider_usage: dict[str, int] = {}
    model_usage: dict[str, int] = {}
    feature_usage: dict[str, int] = {}
    perf_buckets: dict[tuple[str, str], list[OperationalEvent]] = {}
    api_failures = 0
    quota_failures = 0

    for r in rows:
        if r.provider_id:
            provider_usage[r.provider_id] = provider_usage.get(r.provider_id, 0) + 1
        if r.model:
            model_usage[r.model] = model_usage.get(r.model, 0) + 1
        if r.feature:
            feature_usage[r.feature] = feature_usage.get(r.feature, 0) + 1
        if r.provider_id and r.model:
            perf_buckets.setdefault((r.provider_id, r.model), []).append(r)
        if r.status == "error":
            api_failures += 1
            if r.error_category == "quota":
                quota_failures += 1

    model_performance: list[ModelPerformanceItem] = []
    for (prov, mdl), events in sorted(perf_buckets.items()):
        latencies = [e.latency_ms for e in events if e.latency_ms is not None]
        avg_lat = round(sum(latencies) / len(latencies)) if latencies else 0
        errs = sum(1 for e in events if e.status == "error")
        model_performance.append(
            ModelPerformanceItem(
                provider_id=prov,
                model=mdl,
                calls=len(events),
                avg_latency_ms=avg_lat,
                error_count=errs,
            )
        )

    db_count = db.execute(select(func.count(OperationalEvent.id))).scalar_one()
    return AdminAnalyticsResponse(
        interview_counts={
            "started": started,
            "completed": completed,
            "interrupted": interrupted,
            "total_events": int(db_count or 0),
        },
        completion_rate=completion_rate,
        average_interview_duration_seconds=avg_duration,
        provider_usage=provider_usage,
        model_usage=model_usage,
        model_performance=model_performance,
        api_failures=api_failures,
        quota_failures=quota_failures,
        feature_usage=feature_usage,
        system_health={
            "database": "ok" if check_db_health() else "error",
            "code_runner": code_runner_status,
        },
    )
