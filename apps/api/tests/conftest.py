"""Each test gets its own request window. Limits still apply within each test."""
import pytest

from app.core.security import rate_limiter


@pytest.fixture(autouse=True)
def isolate_request_counts():
    rate_limiter.reset()
