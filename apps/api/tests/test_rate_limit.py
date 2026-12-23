"""Many candidates behind one address, such as a classroom, must not block each other."""

import pytest
from fastapi import HTTPException, Request

from app.core import security
from app.core.config import Settings


def _request(client_id: str) -> Request:
    headers = [(b"x-mocklith-client", client_id.encode())]
    return Request({"type": "http", "client": ("203.0.113.7", 1), "headers": headers})


@pytest.fixture
def limits(monkeypatch: pytest.MonkeyPatch):
    settings = Settings(
        mocklith_env="production",
        rate_limit_requests_per_minute=5,
        rate_limit_requests_per_minute_per_address=20,
    )
    monkeypatch.setattr(security, "get_settings", lambda: settings)
    security.rate_limiter.reset()
    yield
    security.rate_limiter.reset()


def test_each_tab_has_its_own_limit(limits: None) -> None:
    for _ in range(5):
        security.enforce_rate_limit(_request("busy"))
    with pytest.raises(HTTPException) as blocked:
        security.enforce_rate_limit(_request("busy"))
    assert blocked.value.status_code == 429
    security.enforce_rate_limit(_request("classmate"))


def test_changing_the_id_does_not_get_past_the_address_limit(limits: None) -> None:
    for number in range(20):
        security.enforce_rate_limit(_request(f"tab-{number}"))
    with pytest.raises(HTTPException):
        security.enforce_rate_limit(_request("one-more"))


def test_old_clients_are_forgotten(monkeypatch: pytest.MonkeyPatch) -> None:
    clock = [0.0]
    monkeypatch.setattr(security.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(security, "MAX_TRACKED_CLIENTS", 3)
    limiter = security.SlidingWindowRateLimiter()
    for number in range(3):
        limiter.check(f"old-{number}", limit=5)
    clock[0] = 100.0
    limiter.check("new", limit=5)
    assert list(limiter._hits) == ["new"]
