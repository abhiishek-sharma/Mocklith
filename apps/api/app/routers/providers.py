"""API endpoints for AI provider catalog, connection testing, and model selection."""

import time

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.security import enforce_rate_limit
from app.providers.adapters import ProviderError, TruncatedOutputError, get_adapter
from app.providers.capabilities import PROVIDER_CAPABILITIES, get_provider_capabilities
from app.providers.schemas import (
    ChatMessage,
    ConnectionTestRequest,
    ConnectionTestResponse,
    ModelSelectionRequest,
    ProviderCapabilities,
    RuntimeProviderConfig,
    SelectedModelDecision,
)
from app.providers.selector import select_best_model

router = APIRouter(prefix="/api/v1/providers", tags=["providers"])


@router.get("/catalog", response_model=list[ProviderCapabilities])
def list_provider_catalog() -> list[ProviderCapabilities]:
    """Return all supported AI providers and their capability metadata."""
    return list(PROVIDER_CAPABILITIES.values())


@router.post(
    "/test",
    response_model=ConnectionTestResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def test_provider_connection(payload: ConnectionTestRequest) -> ConnectionTestResponse:
    """Verify credentials, endpoint reachability, and model availability without saving keys."""
    caps = get_provider_capabilities(payload.provider_id)
    if caps.requires_api_key and not payload.api_key.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"{caps.name} requires an API key.",
        )

    runtime_cfg = RuntimeProviderConfig(
        id="connection-test",
        name=caps.name,
        provider_id=payload.provider_id,
        base_url=payload.base_url.strip(),
        api_key=payload.api_key.strip(),
        selected_model=payload.model.strip(),
    )
    adapter = get_adapter(payload.provider_id)
    started = time.perf_counter()
    discovered: list[str] = []
    probe_tokens = {"groq": 256, "openrouter": 512, "deepseek": 512, "ollama": 512}.get(
        payload.provider_id, 16
    )

    try:
        discovered = await adapter.list_models(runtime_cfg, timeout_seconds=10.0)
        try:
            reply = await adapter.complete(
                runtime_cfg,
                [ChatMessage(role="user", content="Reply with OK only.")],
                temperature=0.0,
                max_tokens=probe_tokens,
                timeout_seconds=60.0,
            )
        except TruncatedOutputError:
            # The key, endpoint and model all work; the model just spent the short limit thinking.
            reply = "(still thinking)"
        latency_ms = int((time.perf_counter() - started) * 1000)
        return ConnectionTestResponse(
            ok=True,
            provider_id=payload.provider_id,
            model=payload.model,
            latency_ms=latency_ms,
            message=f"Connected successfully ({latency_ms} ms). Model responded: {reply[:40]}",
            discovered_models=discovered,
            capabilities=caps,
        )
    except ProviderError as exc:
        latency_ms = int((time.perf_counter() - started) * 1000)
        message = str(exc)
        if "model_not_found" in message or "model_decommissioned" in message:
            message = (
                f'Model "{runtime_cfg.selected_model}" is unavailable for this API key. '
                "Edit the configuration, choose another model, and test again."
            )
        return ConnectionTestResponse(
            ok=False,
            provider_id=payload.provider_id,
            model=payload.model,
            latency_ms=latency_ms,
            message=message,
            error_category=exc.category,
            discovered_models=discovered,
            capabilities=caps,
        )


@router.post("/select-model", response_model=SelectedModelDecision)
def select_model_for_task(payload: ModelSelectionRequest) -> SelectedModelDecision:
    """Rank candidate's configured models and return the recommended model + reasons."""
    try:
        return select_best_model(payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
