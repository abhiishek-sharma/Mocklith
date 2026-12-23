"""Security helpers: input sanitization, secret redaction, and in-memory rate limiting."""

import re
import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request, status

from app.core.config import get_settings

_SECRET_PATTERN = re.compile(
    r"(sk-[A-Za-z0-9_\-]{8,}|AIza[0-9A-Za-z_\-]{12,}|gsk_[A-Za-z0-9]{12,})"
)


def mask_secret(value: str | None) -> str:
    """Return a masked secret string that never reveals the full credential."""
    if not value:
        return ""
    stripped = value.strip()
    if len(stripped) <= 8:
        return "****"
    return f"{stripped[:4]}...{stripped[-4:]}"


def redact_secrets(text: str) -> str:
    """Redact common API key patterns before logging or returning error details."""
    return _SECRET_PATTERN.sub("[REDACTED_KEY]", text)


def sanitize_text(text: str, max_length: int = 50000) -> str:
    """Normalize control characters and clamp text length."""
    cleaned = text.replace("\x00", "").strip()
    if len(cleaned) > max_length:
        return cleaned[:max_length]
    return cleaned


MAX_TRACKED_CLIENTS = 10_000


class SlidingWindowRateLimiter:
    """Simple per-client sliding-window rate limiter for expensive endpoints."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int = 60) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Please wait briefly before retrying.",
                )
            bucket.append(now)
            if len(self._hits) > MAX_TRACKED_CLIENTS:
                for stale in [k for k, hits in self._hits.items() if not hits or hits[-1] < cutoff]:
                    del self._hits[stale]

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def enforce_rate_limit(request: Request) -> None:
    """Limit each browser tab, and more loosely each address, on AI and execution endpoints.

    A classroom, an office or a reverse proxy puts many candidates behind one address. The web app
    sends a random ID per tab to tell them apart. The ID can be forged, so the address has its own
    cap.
    """
    settings = get_settings()
    if settings.mocklith_env == "test":
        return
    client_host = request.client.host if request.client else "unknown"
    client_id = request.headers.get("x-mocklith-client", "")[:64]
    rate_limiter.check(
        f"{client_host} {client_id}", limit=settings.rate_limit_requests_per_minute
    )
    rate_limiter.check(client_host, limit=settings.rate_limit_requests_per_minute_per_address)
