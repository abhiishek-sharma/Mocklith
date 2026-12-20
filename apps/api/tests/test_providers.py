"""Tests for AI provider adapters, selection, retry/backoff, fallback, and schema repair."""

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.main import app
from app.providers.adapters import (
    AnthropicAdapter,
    GeminiAdapter,
    OpenAICompatibleAdapter,
    ProviderError,
)
from app.providers.resilience import complete_with_resilience, generate_structured_output
from app.providers.schemas import ChatMessage, ModelSelectionRequest, RuntimeProviderConfig
from app.providers.selector import select_best_model


def _cfg(
    cfg_id: str,
    provider_id: str,
    model: str,
    *,
    is_default: bool = False,
    last_test_status: str | None = "ok",
    enabled: bool = True,
) -> RuntimeProviderConfig:
    return RuntimeProviderConfig(
        id=cfg_id,
        name=f"{provider_id}-{cfg_id}",
        provider_id=provider_id,  # type: ignore[arg-type]
        base_url="https://example.invalid/v1",
        api_key="sk-test-secret",
        selected_model=model,
        is_default=is_default,
        enabled=enabled,
        last_test_status=last_test_status,  # type: ignore[arg-type]
    )


def test_provider_catalog_lists_all_supported_providers() -> None:
    with TestClient(app) as client:
        resp = client.get("/api/v1/providers/catalog")
    assert resp.status_code == 200
    ids = {entry["provider_id"] for entry in resp.json()}
    assert ids == {
        "openai",
        "anthropic",
        "gemini",
        "groq",
        "openrouter",
        "together",
        "deepseek",
        "mistral",
        "ollama",
        "custom",
    }


def test_anthropic_and_gemini_message_payload_translation() -> None:
    msgs = [
        ChatMessage(role="system", content="You are an interviewer."),
        ChatMessage(role="user", content="Hello"),
    ]
    anth = AnthropicAdapter()
    system_text, convo = anth._split_messages(msgs)
    assert system_text == "You are an interviewer."
    assert convo == [{"role": "user", "content": "Hello"}]

    gem = GeminiAdapter()
    payload = gem._build_payload(msgs, temperature=0.1, max_tokens=500, json_mode=True)
    assert payload["systemInstruction"] == {"parts": [{"text": "You are an interviewer."}]}
    assert payload["generationConfig"]["responseMimeType"] == "application/json"  # type: ignore[index]


def test_automatic_model_selection_prefers_verified_coding_model() -> None:
    configs = [
        _cfg("c1", "groq", "llama-3.1-8b-instant", is_default=True, last_test_status="error"),
        _cfg("c2", "openai", "gpt-4o", is_default=False, last_test_status="ok"),
        _cfg("c3", "anthropic", "claude-3-5-haiku-latest", enabled=False),
    ]
    decision = select_best_model(
        ModelSelectionRequest(
            task_type="coding_eval",
            coding_required=True,
            reasoning_required=True,
            configs=configs,
        )
    )
    assert decision.config_id == "c2"
    assert decision.model == "gpt-4o"
    assert "c3" not in decision.fallback_candidates


@pytest.mark.asyncio
async def test_retry_and_fallback_respects_candidate_setting(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []

    async def fake_complete(self, config: RuntimeProviderConfig, messages, **kwargs):  # noqa: ANN001
        calls.append(config.id)
        if config.id == "primary":
            raise ProviderError(
                "Rate limited", category="rate_limit", status_code=429, retryable=True
            )
        return "Fallback response"

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)

    configs = [
        _cfg("primary", "openai", "gpt-4o-mini", is_default=True),
        _cfg("backup", "groq", "llama-3.3-70b-versatile", is_default=False),
    ]

    # Without fallback allowed, should fail after retries on primary only
    with pytest.raises(ProviderError) as exc_info:
        await complete_with_resilience(
            configs,
            [ChatMessage(role="user", content="Hi")],
            task_type="interview_turn",
            operation="test",
            allow_fallback=False,
            max_retries=1,
            base_backoff_seconds=0.01,
        )
    assert exc_info.value.category == "rate_limit"
    assert calls == ["primary", "primary"]

    # With fallback allowed, should succeed on backup
    calls.clear()
    text, meta = await complete_with_resilience(
        configs,
        [ChatMessage(role="user", content="Hi")],
        task_type="interview_turn",
        operation="test",
        allow_fallback=True,
        max_retries=1,
        base_backoff_seconds=0.01,
    )
    assert text == "Fallback response"
    assert meta.fallback_used is True
    assert meta.config_id == "backup"


class _SampleSchema(BaseModel):
    title: str
    score: int


@pytest.mark.asyncio
async def test_structured_output_repairs_invalid_json(monkeypatch: pytest.MonkeyPatch) -> None:
    responses = iter(["not valid json", '{"title": "Senior Engineer", "score": 88}'])

    async def fake_complete(self, config: RuntimeProviderConfig, messages, **kwargs):  # noqa: ANN001
        return next(responses)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)

    result, meta = await generate_structured_output(
        [_cfg("c1", "openai", "gpt-4o-mini", is_default=True)],
        [ChatMessage(role="user", content="Analyze")],
        _SampleSchema,
        task_type="jd_analysis",
        operation="test_repair",
    )
    assert result.title == "Senior Engineer"
    assert result.score == 88
    assert meta.operation == "test_repair_repair"


def test_connection_test_endpoint_with_mocked_adapter(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_list_models(self, config, **kwargs):  # noqa: ANN001
        return ["gpt-4o-mini", "gpt-4.1"]

    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        return "OK"

    monkeypatch.setattr(OpenAICompatibleAdapter, "list_models", fake_list_models)
    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/providers/test",
            json={
                "provider_id": "openai",
                "base_url": "https://api.openai.com/v1",
                "api_key": "sk-mock-1234",
                "model": "gpt-4o-mini",
            },
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is True
    assert "gpt-4.1" in body["discovered_models"]
