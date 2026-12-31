"""The free path stays on the operator's model, even when a request names a provider."""

import json

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.providers.errors import ProviderError
from app.providers.hosted import HostedModel, hosted_model
from app.providers.resilience import _ordered_candidates
from app.providers.schemas import RuntimeProviderConfig

JD = "A school needs a mathematics teacher for grades six through eight."


def test_empty_configs_use_private_model_and_schema(monkeypatch):
    async def respond(config, url, headers, body, timeout_seconds):
        assert isinstance(config, HostedModel)
        assert url == hosted_model().base_url.removesuffix("/v1") + "/api/chat"
        assert not headers and not config.api_key
        assert body["think"] is False
        assert "job_title" in body["format"]["properties"]
        assert body["model"] == hosted_model().selected_model
        assert JD in body["messages"][-1]["content"]
        return {
            "message": {
                "content": json.dumps(
                    {
                        "job_title": "Teacher",
                        "seniority": "unspecified",
                        "role_type": "Education",
                        "raw_summary": JD,
                    }
                )
            }
        }

    monkeypatch.setattr("app.providers.adapters._post_json", respond)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/analysis/jd",
            json={
                "jd_text": JD,
                "provider_configs": [],
                "preferred_config_id": "untrusted",
            },
        )
    assert response.status_code == 200
    assert response.json()["analysis"]["job_title"] == "Teacher"
    assert response.json()["meta"]["config_id"] == "mocklith-hosted"


def test_client_cannot_get_hosted_transport_by_copying_fields():
    supplied = RuntimeProviderConfig.model_validate(hosted_model().model_dump())
    picked = _ordered_candidates([supplied], "interview_turn", allow_fallback=True)
    assert picked == [supplied]
    assert not isinstance(picked[0], HostedModel)
    with pytest.raises(ValueError):
        _ordered_candidates([supplied.model_copy(update={"enabled": False})], "interview_turn")


def test_outage_is_retryable_without_sending_material_elsewhere(monkeypatch):
    calls = []

    async def offline(config, *args, **kwargs):
        calls.append(config.id)
        raise ProviderError("Internal address 127.0.0.1", category="network")

    monkeypatch.setattr("app.providers.adapters._post_json", offline)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/analysis/jd",
            json={
                "jd_text": JD,
                "provider_configs": [],
                "allow_fallback": True,
            },
        )
    assert response.status_code == 503
    assert "Quill" in response.text and "127.0.0.1" not in response.text
    assert calls == ["mocklith-hosted"]


def test_capacity_released_after_failure(monkeypatch):
    from threading import BoundedSemaphore

    from app.providers.hosted import inference_slot

    monkeypatch.setattr("app.providers.hosted._capacity", BoundedSemaphore(1))
    with pytest.raises(RuntimeError), inference_slot():
        with pytest.raises(ProviderError) as error, inference_slot():
            pytest.fail("Exceeded worker capacity")
        assert error.value.status_code == 503
        raise RuntimeError("interrupted")
    with inference_slot():
        pass


def test_heavy_calls_do_not_use_live_slots(monkeypatch):
    from threading import BoundedSemaphore

    from app.providers.hosted import inference_slot

    monkeypatch.setattr("app.providers.hosted._capacity", BoundedSemaphore(1))
    monkeypatch.setattr("app.providers.hosted._live_capacity", BoundedSemaphore(1))
    with (
        inference_slot(),
        inference_slot(live=True),
        pytest.raises(ProviderError),
        inference_slot(live=True),
    ):
        pytest.fail("live admission exceeded")
    with inference_slot(live=True):
        pass


@pytest.mark.parametrize("online", [True, False])
def test_preload_sends_no_user_data_and_can_degrade(monkeypatch, online):
    import httpx

    from app.core.config import get_settings

    requests = []

    async def respond(self, url, *, json):
        requests.append(json)
        if not online:
            raise httpx.ConnectError("unavailable")
        return httpx.Response(200, json={"done": True}, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx.AsyncClient, "post", respond)
    monkeypatch.setattr(get_settings(), "mocklith_prewarm_live", True)
    with TestClient(app) as client:
        assert client.get("/health").json()["dependencies"]["live_preload"] == (
            "loaded" if online else "failed"
        )
    assert requests == [
        {
            "model": get_settings().mocklith_live_model,
            "stream": False,
            "prompt": "",
            "options": {"num_ctx": 2048},
            "keep_alive": -1,
        }
    ]


def test_live_replica_pool_enforces_capacity_and_recovers(monkeypatch):
    from app.core.config import get_settings
    from app.providers.hosted import hosted_endpoint, live_urls

    monkeypatch.setattr(get_settings(), "mocklith_live_slots", 1)
    monkeypatch.setattr(
        get_settings(),
        "mocklith_live_replicas",
        "http://one:11434,http://two:11434/v1/,http://one:11434/v1",
    )
    assert live_urls() == ("http://one:11434/v1", "http://two:11434/v1")
    model = hosted_model(live=True)
    with hosted_endpoint(model) as first, hosted_endpoint(model) as second:
        assert first != second
        with pytest.raises(ProviderError), hosted_endpoint(model):
            pytest.fail("Replica budget exceeded")
        with hosted_endpoint(hosted_model()) as normal:
            assert normal == hosted_model().base_url
    with pytest.raises(ProviderError), hosted_endpoint(model) as failed:
        raise ProviderError("offline", category="network")
    with hosted_endpoint(model) as available:
        assert available != failed


@pytest.mark.parametrize(
    "url", ["file:///tmp/job", "https://user:key@example.org", "http://bad/path"]
)
def test_live_replica_urls_accept_only_operator_origins(monkeypatch, url):
    from app.core.config import get_settings
    from app.providers.hosted import live_urls

    monkeypatch.setattr(get_settings(), "mocklith_live_replicas", url)
    with pytest.raises(ValueError):
        live_urls()


async def test_thousand_simultaneous_live_calls_route_to_distinct_worker_slots(monkeypatch):
    """Exercise admission and request routing. Model transport is simulated."""
    import asyncio
    from collections import Counter

    from app.core.config import get_settings
    from app.interview.live import ask_live

    origins = [f"http://replica-{n}:11434" for n in range(20)]
    settings = get_settings()
    monkeypatch.setattr(settings, "mocklith_live_replicas", ",".join(origins))
    monkeypatch.setattr(settings, "mocklith_live_slots", 50)
    release = asyncio.Event()
    filled = asyncio.Event()
    calls = Counter()

    async def simulate(config, url, headers, body, timeout_seconds):
        calls[url] += 1
        if sum(calls.values()) == 1000:
            filled.set()
        await release.wait()
        text = body["messages"][-1]["content"]
        return {"message": {"content": f"How did you verify {text}?"}}

    monkeypatch.setattr("app.providers.adapters._post_json", simulate)
    tasks = [
        asyncio.create_task(ask_live("Ask one question.", str(i), "interview_live"))
        for i in range(1000)
    ]
    try:
        await asyncio.wait_for(filled.wait(), 5)
        assert calls == {origin + "/api/chat": 50 for origin in origins}
        with pytest.raises(ProviderError) as busy:
            await ask_live("Ask one question.", "overflow", "interview_live")
        assert busy.value.category == "rate_limit"
    finally:
        release.set()
        results = await asyncio.gather(*tasks)
    assert all(question == f"How did you verify {i}?" for i, (question, _) in enumerate(results))


async def test_jd_deadline_cancels_a_stalled_provider(monkeypatch):
    import asyncio

    from app.analysis import service
    from app.analysis.schemas import AnalyzeJDRequest

    cancelled = asyncio.Event()

    async def stalled(*args, **kwargs):
        try:
            await asyncio.sleep(60)
        finally:
            cancelled.set()

    monkeypatch.setattr(service, "JD_TIMEOUT_SECONDS", 0.05)
    monkeypatch.setattr(service, "generate_structured_output", stalled)
    monkeypatch.setattr(service.get_settings(), "mocklith_compact_inference", False)
    with pytest.raises(ProviderError) as error:
        await asyncio.wait_for(
            service.analyze_job_description(AnalyzeJDRequest(jd_text=JD, provider_configs=[])),
            timeout=1,
        )
    assert cancelled.is_set()
    assert error.value.category == "timeout" and error.value.status_code == 503


async def test_jd_deadline_does_not_cut_off_a_persons_own_model(monkeypatch):
    import asyncio

    from app.analysis import service
    from app.analysis.schemas import AnalyzeJDRequest

    meta = {
        "config_id": "own",
        "provider_id": "openai",
        "model": "m",
        "operation": "jd_analysis",
        "latency_ms": 200,
    }

    async def slow(*args, **kwargs):
        await asyncio.sleep(0.2)
        job = {"job_title": "Data Engineer", "seniority": "", "role_type": "", "raw_summary": ""}
        return service.JDAnalysis(**job), meta

    monkeypatch.setattr(service, "JD_TIMEOUT_SECONDS", 0.05)
    monkeypatch.setattr(service, "generate_structured_output", slow)
    config = {
        "provider_id": "openai",
        "base_url": "https://api.openai.com/v1",
        "selected_model": "m",
    }
    result = await service.analyze_job_description(
        AnalyzeJDRequest(jd_text=JD, provider_configs=[config])
    )
    assert result.analysis.job_title == "Data Engineer"
