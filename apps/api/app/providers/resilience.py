"""Resilient AI execution with retries, exponential backoff, fallback, and Pydantic repair."""

import asyncio
import json
import time
from collections.abc import AsyncIterator
from typing import TypeVar

from pydantic import BaseModel, ValidationError

from app.providers.adapters import ProviderError, get_adapter
from app.providers.schemas import (
    ChatMessage,
    ModelSelectionRequest,
    ProviderInvocationMeta,
    RuntimeProviderConfig,
    TaskType,
)
from app.providers.selector import select_best_model

TModel = TypeVar("TModel", bound=BaseModel)
MAX_RATE_LIMIT_WAIT_SECONDS = 30


def extract_json_payload(raw_text: str) -> str:
    """Extract clean JSON object text from markdown code fences or surrounding prose."""
    stripped = raw_text.strip()
    if stripped.startswith("```"):
        lines = stripped.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        stripped = "\n".join(lines).strip()
    start = stripped.find("{")
    end = stripped.rfind("}")
    if start != -1 and end != -1 and end > start:
        return stripped[start : end + 1]
    return stripped


def _ordered_candidates(
    configs: list[RuntimeProviderConfig],
    task_type: TaskType,
    *,
    preferred_config_id: str | None = None,
    allow_fallback: bool = False,
    reasoning_required: bool = False,
    coding_required: bool = False,
) -> list[RuntimeProviderConfig]:
    decision = select_best_model(
        ModelSelectionRequest(
            task_type=task_type,
            reasoning_required=reasoning_required,
            coding_required=coding_required,
            configs=configs,
        ),
        preferred_config_id=preferred_config_id,
    )
    by_id = {c.id: c for c in configs if c.enabled}
    ordered = [by_id[decision.config_id]]
    if allow_fallback:
        for fid in decision.fallback_candidates:
            if fid in by_id:
                ordered.append(by_id[fid])
    return ordered


async def complete_with_resilience(
    configs: list[RuntimeProviderConfig],
    messages: list[ChatMessage],
    *,
    task_type: TaskType,
    operation: str,
    preferred_config_id: str | None = None,
    allow_fallback: bool = False,
    reasoning_required: bool = False,
    coding_required: bool = False,
    temperature: float = 0.2,
    max_tokens: int = 2000,
    json_mode: bool = False,
    output_schema: dict | None = None,
    max_retries: int = 2,
    base_backoff_seconds: float = 0.4,
    timeout_seconds: float = 45.0,
) -> tuple[str, ProviderInvocationMeta]:
    """Execute a completion with exponential backoff and optional fallback."""
    candidates = _ordered_candidates(
        configs,
        task_type,
        preferred_config_id=preferred_config_id,
        allow_fallback=allow_fallback,
        reasoning_required=reasoning_required,
        coding_required=coding_required,
    )

    last_error: ProviderError | None = None
    total_attempts = 0
    rate_limit_wait_remaining = MAX_RATE_LIMIT_WAIT_SECONDS

    for idx, cfg in enumerate(candidates):
        adapter = get_adapter(cfg.provider_id)
        for retry in range(max_retries + 1):
            total_attempts += 1
            started = time.perf_counter()
            try:
                text = await adapter.complete(
                    cfg,
                    messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    json_mode=json_mode,
                    output_schema=output_schema,
                    timeout_seconds=timeout_seconds,
                )
                elapsed_ms = int((time.perf_counter() - started) * 1000)
                return text, ProviderInvocationMeta(
                    config_id=cfg.id,
                    provider_id=cfg.provider_id,
                    model=cfg.selected_model,
                    operation=operation,
                    latency_ms=elapsed_ms,
                    fallback_used=idx > 0,
                    attempts=total_attempts,
                )
            except ProviderError as exc:
                last_error = exc
                if exc.category == "invalid_output" and retry > 0:
                    break
                if exc.retryable and retry < max_retries:
                    backoff = base_backoff_seconds * (2**retry)
                    if exc.retry_after_seconds is not None:
                        backoff = max(backoff, exc.retry_after_seconds)
                        if backoff > rate_limit_wait_remaining:
                            break
                        rate_limit_wait_remaining -= backoff
                    await asyncio.sleep(backoff)
                    continue
                break

    if last_error is not None:
        raise last_error
    raise ProviderError("No provider available to handle request.", category="unknown")


async def generate_structured_output(
    configs: list[RuntimeProviderConfig],
    messages: list[ChatMessage],
    schema: type[TModel],
    *,
    task_type: TaskType,
    operation: str,
    preferred_config_id: str | None = None,
    allow_fallback: bool = False,
    reasoning_required: bool = False,
    coding_required: bool = False,
    temperature: float = 0.1,
    max_tokens: int = 2500,
    timeout_seconds: float = 45.0,
) -> tuple[TModel, ProviderInvocationMeta]:
    """Generate and validate structured JSON output against a Pydantic schema with repair."""
    output_schema = schema.model_json_schema()
    schema_hint = json.dumps(output_schema, separators=(",", ":"))
    augmented_messages = [
        *messages,
        ChatMessage(
            role="system",
            content=(
                "Return ONLY valid JSON conforming strictly to this JSON Schema. "
                "Do not wrap in prose.\n"
                f"{schema_hint}"
            ),
        ),
    ]

    raw_text, meta = await complete_with_resilience(
        configs,
        augmented_messages,
        task_type=task_type,
        operation=operation,
        preferred_config_id=preferred_config_id,
        allow_fallback=allow_fallback,
        reasoning_required=reasoning_required,
        coding_required=coding_required,
        temperature=temperature,
        max_tokens=max_tokens,
        json_mode=True,
        output_schema=output_schema,
        timeout_seconds=timeout_seconds,
    )

    try:
        cleaned = extract_json_payload(raw_text)
        return schema.model_validate_json(cleaned), meta
    except (ValidationError, ValueError) as first_exc:
        repair_messages = [
            *augmented_messages,
            ChatMessage(role="assistant", content=raw_text),
            ChatMessage(
                role="user",
                content=(
                    "Your previous JSON failed schema validation with this error:\n"
                    f"{str(first_exc)[:600]}\n"
                    "Fix it and return ONLY valid JSON matching the schema."
                ),
            ),
        ]
        repaired_text, repair_meta = await complete_with_resilience(
            configs,
            repair_messages,
            task_type=task_type,
            operation=f"{operation}_repair",
            preferred_config_id=meta.config_id,
            allow_fallback=allow_fallback,
            reasoning_required=reasoning_required,
            coding_required=coding_required,
            temperature=0.0,
            max_tokens=max_tokens,
            json_mode=True,
            output_schema=output_schema,
            max_retries=1,
            timeout_seconds=timeout_seconds,
        )
        try:
            cleaned_repair = extract_json_payload(repaired_text)
            return schema.model_validate_json(cleaned_repair), repair_meta
        except (ValidationError, ValueError) as second_exc:
            raise ProviderError(
                f"Structured output validation failed after repair: {str(second_exc)[:250]}",
                category="invalid_output",
                retryable=False,
            ) from second_exc


async def stream_with_fallback(
    configs: list[RuntimeProviderConfig],
    messages: list[ChatMessage],
    *,
    task_type: TaskType = "interview_turn",
    preferred_config_id: str | None = None,
    allow_fallback: bool = False,
) -> AsyncIterator[tuple[str, RuntimeProviderConfig]]:
    """Stream tokens from the selected provider, optionally failing over before first chunk."""
    candidates = _ordered_candidates(
        configs,
        task_type,
        preferred_config_id=preferred_config_id,
        allow_fallback=allow_fallback,
    )
    last_error: ProviderError | None = None
    for cfg in candidates:
        adapter = get_adapter(cfg.provider_id)
        emitted_any = False
        try:
            async for chunk in adapter.stream(cfg, messages):
                emitted_any = True
                yield chunk, cfg
            return
        except ProviderError as exc:
            last_error = exc
            if emitted_any or not allow_fallback:
                raise
    if last_error is not None:
        raise last_error
