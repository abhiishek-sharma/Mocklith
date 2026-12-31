"""Operator-controlled inference. No model URL or credentials come from the browser."""

import time
from contextlib import contextmanager
from functools import lru_cache
from threading import BoundedSemaphore, Lock
from urllib.parse import urlsplit

from app.core.config import get_settings
from app.providers.errors import ProviderError
from app.providers.schemas import RuntimeProviderConfig

# Running plus queued requests per API worker. Never block an event loop on capacity.
_capacity = BoundedSemaphore(get_settings().mocklith_inference_slots)


# Keep long analysis/report calls from consuming the interactive admission budget.
_live_capacity = BoundedSemaphore(get_settings().mocklith_live_slots)
LIVE_CONTEXT = 2048


def live_keep_alive() -> str | int:
    return -1 if get_settings().mocklith_prewarm_live else "20m"


@contextmanager
def inference_slot(*, live: bool = False):
    capacity = _live_capacity if live else _capacity
    if not capacity.acquire(blocking=False):
        raise ProviderError(
            "Quill is busy. Please try again shortly.", category="rate_limit", status_code=503
        )
    try:
        yield
    finally:
        capacity.release()


class HostedModel(RuntimeProviderConfig):
    """Only constructed on the server, never used as a request schema."""

    live: bool = False
    compact: bool = False


def hosted_model(*, live: bool = False) -> HostedModel:
    settings = get_settings()
    return HostedModel(
        provider_id="ollama",
        id="mocklith-hosted",
        name="Quill",
        base_url=settings.mocklith_ollama_url.rstrip("/"),
        selected_model=(
            settings.mocklith_live_model if live else settings.mocklith_interview_model
        ).strip(),
        live=live,
    )


def live_urls() -> tuple[str, ...]:
    """Operator-supplied list replaces the shared endpoint for live requests only."""
    settings = get_settings()
    urls = []
    for entry in settings.mocklith_live_replicas.split(","):
        url = entry.strip().rstrip("/").removesuffix("/v1")
        if not url:
            continue
        parts = urlsplit(url)
        if (
            parts.scheme not in ("http", "https")
            or not parts.hostname
            or parts.username is not None
            or parts.query
            or parts.fragment
            or parts.path
        ):
            raise ValueError("Live replicas must be private Ollama origins without credentials")
        urls.append(url + "/v1")
    return tuple(dict.fromkeys(urls)) or (settings.mocklith_ollama_url.rstrip("/"),)


class LivePool:
    """Per-process least-busy routing. An unhealthy replica cools down without retries."""

    def __init__(self, urls, slots):
        self.urls = urls
        self.slots = slots
        self.active = dict.fromkeys(urls, 0)
        self.retry_at = dict.fromkeys(urls, 0.0)
        self.lock = Lock()

    @contextmanager
    def acquire(self):
        with self.lock:
            now = time.monotonic()
            ready = [
                url
                for url in self.urls
                if self.active[url] < self.slots and self.retry_at[url] <= now
            ]
            if not ready:
                raise ProviderError("Live interviews busy", category="rate_limit", status_code=503)
            url = min(ready, key=self.active.__getitem__)
            self.active[url] += 1
        try:
            yield url
        except ProviderError as exc:
            if (
                exc.category in {"network", "timeout", "rate_limit"}
                or (exc.status_code or 0) >= 500
            ):
                with self.lock:
                    self.retry_at[url] = time.monotonic() + 10
            raise
        finally:
            with self.lock:
                self.active[url] -= 1


@lru_cache(maxsize=1)
def live_pool(urls: tuple[str, ...], slots: int) -> LivePool:
    return LivePool(urls, slots)


@contextmanager
def hosted_endpoint(config: HostedModel):
    settings = get_settings()
    if config.live and settings.mocklith_live_replicas.strip():
        with live_pool(live_urls(), settings.mocklith_live_slots).acquire() as url:
            yield url
    else:
        with inference_slot(live=config.live):
            yield config.base_url
