"""Unified AI provider adapters for OpenAI-compatible, Anthropic, and Google Gemini APIs."""

import json
import math
import re
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator

import httpx

from app.core.security import redact_secrets
from app.providers.capabilities import classify_http_error, get_provider_capabilities
from app.providers.schemas import ChatMessage, ErrorCategory, RuntimeProviderConfig

GROQ_GPT_OSS_MODELS = {"openai/gpt-oss-20b", "openai/gpt-oss-120b"}
GROQ_QWEN_MODEL = "qwen/qwen3.8-27b"


class ProviderError(Exception):
    """Structured error raised by provider adapters."""

    def __init__(
        self,
        message: str,
        category: ErrorCategory,
        status_code: int | None = None,
        retryable: bool = False,
        retry_after_seconds: float | None = None,
    ) -> None:
        super().__init__(redact_secrets(message))
        self.category = category
        self.status_code = status_code
        self.retryable = retryable
        self.retry_after_seconds = retry_after_seconds


class BaseProviderAdapter(ABC):
    """Abstract adapter contract for chat completion, streaming, and model discovery."""

    @abstractmethod
    async def complete(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        json_mode: bool = False,
        output_schema: dict | None = None,
        timeout_seconds: float = 45.0,
    ) -> str:
        """Execute a non-streaming completion and return the assistant text."""

    @abstractmethod
    async def stream(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        timeout_seconds: float = 60.0,
    ) -> AsyncIterator[str]:
        """Yield incremental text chunks from the provider."""

    @abstractmethod
    async def list_models(
        self,
        config: RuntimeProviderConfig,
        *,
        timeout_seconds: float = 15.0,
    ) -> list[str]:
        """Discover available model IDs from the provider endpoint if supported."""


def _raise_for_httpx_response(resp: httpx.Response) -> None:
    if resp.status_code < 400:
        return
    try:
        payload = resp.json()
        detail = json.dumps(payload)
    except Exception:
        detail = resp.text[:400]
    category = classify_http_error(resp.status_code, detail)
    retryable = category in ("rate_limit", "timeout") or resp.status_code >= 500
    retry_after_seconds = None
    if category == "rate_limit":
        try:
            delay = float(resp.headers.get("retry-after", ""))
            if math.isfinite(delay) and delay >= 0:
                retry_after_seconds = delay
        except ValueError:
            pass
        if retry_after_seconds is None:
            match = re.search(r"try again in (\d{1,8}(?:\.\d+)?)s\b", detail, re.IGNORECASE)
            if match:
                retry_after_seconds = float(match.group(1))
    raise ProviderError(
        f"Provider error ({resp.status_code}): {detail[:300]}",
        category=category,
        status_code=resp.status_code,
        retryable=retryable,
        retry_after_seconds=retry_after_seconds,
    )


class OpenAICompatibleAdapter(BaseProviderAdapter):
    """Adapter for OpenAI, Groq, OpenRouter, Together, DeepSeek, Mistral, Ollama, and Custom."""

    def _headers(self, config: RuntimeProviderConfig) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if config.api_key:
            headers["Authorization"] = f"Bearer {config.api_key}"
        if config.provider_id == "openrouter":
            headers["HTTP-Referer"] = "https://mocklith.local"
            headers["X-Title"] = "Mocklith"
        return headers

    def _endpoint(self, config: RuntimeProviderConfig, path: str) -> str:
        return f"{config.base_url.rstrip('/')}/{path.lstrip('/')}"

    async def complete(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        json_mode: bool = False,
        output_schema: dict | None = None,
        timeout_seconds: float = 45.0,
    ) -> str:
        caps = get_provider_capabilities(config.provider_id)
        local_qwen = config.provider_id == "ollama" and config.selected_model.startswith("qwen3.5:")
        groq_qwen = config.provider_id == "groq" and config.selected_model == GROQ_QWEN_MODEL
        groq_oss = config.provider_id == "groq" and config.selected_model in GROQ_GPT_OSS_MODELS
        body: dict[str, object] = {
            "model": config.selected_model,
            "messages": [m.model_dump() for m in messages],
            "temperature": temperature,
            ("max_completion_tokens" if config.provider_id == "groq" else "max_tokens"): max_tokens,
        }
        if json_mode and (caps.supports_json_schema or local_qwen or groq_qwen or groq_oss):
            body["response_format"] = {"type": "json_object"}
        if local_qwen and output_schema:
            body["response_format"] = {
                "type": "json_schema",
                "json_schema": {"name": "mocklith_output", "schema": output_schema},
            }
        if local_qwen and (json_mode or config.id == "connection-test"):
            body["reasoning_effort"] = "none"
        if groq_qwen:
            body["reasoning_effort"] = "none"
        elif groq_oss and (json_mode or config.id == "connection-test"):
            body["reasoning_effort"] = "low"

        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.post(
                    self._endpoint(config, "chat/completions"),
                    headers=self._headers(config),
                    json=body,
                )
        except httpx.TimeoutException as exc:
            raise ProviderError(str(exc), category="timeout", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(str(exc), category="network", retryable=True) from exc

        _raise_for_httpx_response(resp)
        data = resp.json()
        choices = data.get("choices") or []
        if not choices:
            raise ProviderError("Provider returned no choices.", category="invalid_output")
        choice = choices[0]
        message = choice.get("message") or {}
        content = message.get("content")
        if not isinstance(content, str) or not content.strip():
            finish_reason = choice.get("finish_reason")
            if message.get("refusal") or finish_reason == "content_filter":
                raise ProviderError(
                    f"{config.selected_model} declined to answer this request.",
                    category="invalid_output",
                )
            detail = (
                "ran out of output tokens before returning an answer"
                if finish_reason == "length" else "returned an empty reply"
            )
            raise ProviderError(
                f"{config.selected_model} {detail}.",
                category="invalid_output",
                retryable=finish_reason in (None, "stop", "length"),
            )
        return content

    async def stream(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        timeout_seconds: float = 60.0,
    ) -> AsyncIterator[str]:
        body = {
            "model": config.selected_model,
            "messages": [m.model_dump() for m in messages],
            "temperature": temperature,
            ("max_completion_tokens" if config.provider_id == "groq" else "max_tokens"): max_tokens,
            "stream": True,
        }
        try:
            async with (
                httpx.AsyncClient(timeout=timeout_seconds) as client,
                client.stream(
                    "POST",
                    self._endpoint(config, "chat/completions"),
                    headers=self._headers(config),
                    json=body,
                ) as resp,
            ):
                if resp.status_code >= 400:
                    await resp.aread()
                    _raise_for_httpx_response(resp)
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    data_str = line[5:].strip()
                    if data_str == "[DONE]":
                        break
                    try:
                        chunk = json.loads(data_str)
                        delta = chunk["choices"][0]["delta"].get("content")
                        if delta:
                            yield delta
                    except Exception:
                        continue
        except httpx.TimeoutException as exc:
            raise ProviderError(str(exc), category="timeout", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(str(exc), category="network", retryable=True) from exc

    async def list_models(
        self,
        config: RuntimeProviderConfig,
        *,
        timeout_seconds: float = 15.0,
    ) -> list[str]:
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.get(
                    self._endpoint(config, "models"),
                    headers=self._headers(config),
                )
            if resp.status_code >= 400:
                return []
            data = resp.json()
            items = data.get("data") or []
            return [str(item["id"]) for item in items if isinstance(item, dict) and item.get("id")][
                :50
            ]
        except Exception:
            return []


class AnthropicAdapter(BaseProviderAdapter):
    """Adapter for Anthropic Messages API."""

    def _headers(self, config: RuntimeProviderConfig) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "x-api-key": config.api_key,
            "anthropic-version": "2023-06-01",
        }

    def _split_messages(
        self, messages: list[ChatMessage]
    ) -> tuple[str | None, list[dict[str, str]]]:
        system_parts = [m.content for m in messages if m.role == "system"]
        convo = [{"role": m.role, "content": m.content} for m in messages if m.role != "system"]
        return ("\n\n".join(system_parts) if system_parts else None), convo

    async def complete(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        json_mode: bool = False,
        output_schema: dict | None = None,
        timeout_seconds: float = 45.0,
    ) -> str:
        system_text, convo = self._split_messages(messages)
        body: dict[str, object] = {
            "model": config.selected_model,
            "messages": convo,
            "max_tokens": max_tokens,
            "temperature": temperature,
        }
        if system_text:
            body["system"] = system_text
        endpoint = f"{config.base_url.rstrip('/')}/messages"
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.post(endpoint, headers=self._headers(config), json=body)
        except httpx.TimeoutException as exc:
            raise ProviderError(str(exc), category="timeout", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(str(exc), category="network", retryable=True) from exc

        _raise_for_httpx_response(resp)
        data = resp.json()
        blocks = data.get("content") or []
        text_parts = [
            b.get("text", "")
            for b in blocks
            if isinstance(b, dict) and b.get("type") == "text"
        ]
        combined = "".join(text_parts).strip()
        if not combined:
            raise ProviderError("Anthropic returned empty content.", category="invalid_output")
        return combined

    async def stream(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        timeout_seconds: float = 60.0,
    ) -> AsyncIterator[str]:
        system_text, convo = self._split_messages(messages)
        body: dict[str, object] = {
            "model": config.selected_model,
            "messages": convo,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "stream": True,
        }
        if system_text:
            body["system"] = system_text
        endpoint = f"{config.base_url.rstrip('/')}/messages"
        try:
            async with (
                httpx.AsyncClient(timeout=timeout_seconds) as client,
                client.stream("POST", endpoint, headers=self._headers(config), json=body) as resp,
            ):
                if resp.status_code >= 400:
                    await resp.aread()
                    _raise_for_httpx_response(resp)
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    try:
                        chunk = json.loads(line[5:].strip())
                        if chunk.get("type") == "content_block_delta":
                            text = chunk.get("delta", {}).get("text")
                            if text:
                                yield text
                    except Exception:
                        continue
        except httpx.TimeoutException as exc:
            raise ProviderError(str(exc), category="timeout", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(str(exc), category="network", retryable=True) from exc

    async def list_models(
        self,
        config: RuntimeProviderConfig,
        *,
        timeout_seconds: float = 15.0,
    ) -> list[str]:
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.get(
                    f"{config.base_url.rstrip('/')}/models",
                    headers=self._headers(config),
                )
            if resp.status_code >= 400:
                return []
            items = resp.json().get("data") or []
            return [str(item["id"]) for item in items if isinstance(item, dict) and item.get("id")][
                :50
            ]
        except Exception:
            return []


class GeminiAdapter(BaseProviderAdapter):
    """Adapter for Google Gemini Generative Language REST API."""

    def _headers(self, config: RuntimeProviderConfig) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "x-goog-api-key": config.api_key,
        }

    def _build_payload(
        self,
        messages: list[ChatMessage],
        temperature: float,
        max_tokens: int,
        json_mode: bool,
    ) -> dict[str, object]:
        system_parts = [m.content for m in messages if m.role == "system"]
        contents = [
            {
                "role": "model" if m.role == "assistant" else "user",
                "parts": [{"text": m.content}],
            }
            for m in messages
            if m.role != "system"
        ]
        gen_config: dict[str, object] = {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
        }
        if json_mode:
            gen_config["responseMimeType"] = "application/json"

        payload: dict[str, object] = {
            "contents": contents,
            "generationConfig": gen_config,
        }
        if system_parts:
            payload["systemInstruction"] = {"parts": [{"text": "\n\n".join(system_parts)}]}
        return payload

    async def complete(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        json_mode: bool = False,
        output_schema: dict | None = None,
        timeout_seconds: float = 45.0,
    ) -> str:
        endpoint = (
            f"{config.base_url.rstrip('/')}/models/{config.selected_model}:generateContent"
        )
        payload = self._build_payload(messages, temperature, max_tokens, json_mode)
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.post(endpoint, headers=self._headers(config), json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderError(str(exc), category="timeout", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(str(exc), category="network", retryable=True) from exc

        _raise_for_httpx_response(resp)
        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            raise ProviderError("Gemini returned no candidates.", category="invalid_output")
        parts = candidates[0].get("content", {}).get("parts") or []
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
        if not text:
            raise ProviderError("Gemini returned empty content.", category="invalid_output")
        return text

    async def stream(
        self,
        config: RuntimeProviderConfig,
        messages: list[ChatMessage],
        *,
        temperature: float = 0.2,
        max_tokens: int = 2000,
        timeout_seconds: float = 60.0,
    ) -> AsyncIterator[str]:
        endpoint = (
            f"{config.base_url.rstrip('/')}/models/{config.selected_model}:streamGenerateContent?alt=sse"
        )
        payload = self._build_payload(messages, temperature, max_tokens, False)
        try:
            async with (
                httpx.AsyncClient(timeout=timeout_seconds) as client,
                client.stream(
                    "POST", endpoint, headers=self._headers(config), json=payload
                ) as resp,
            ):
                if resp.status_code >= 400:
                    await resp.aread()
                    _raise_for_httpx_response(resp)
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    try:
                        chunk = json.loads(line[5:].strip())
                        parts = chunk["candidates"][0]["content"]["parts"]
                        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict))
                        if text:
                            yield text
                    except Exception:
                        continue
        except httpx.TimeoutException as exc:
            raise ProviderError(str(exc), category="timeout", retryable=True) from exc
        except httpx.HTTPError as exc:
            raise ProviderError(str(exc), category="network", retryable=True) from exc

    async def list_models(
        self,
        config: RuntimeProviderConfig,
        *,
        timeout_seconds: float = 15.0,
    ) -> list[str]:
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                resp = await client.get(
                    f"{config.base_url.rstrip('/')}/models",
                    headers=self._headers(config),
                )
            if resp.status_code >= 400:
                return []
            models = resp.json().get("models") or []
            return [
                str(m["name"]).replace("models/", "")
                for m in models
                if isinstance(m, dict) and m.get("name")
            ][:50]
        except Exception:
            return []


_OPENAI_COMPAT_ADAPTER = OpenAICompatibleAdapter()
_ANTHROPIC_ADAPTER = AnthropicAdapter()
_GEMINI_ADAPTER = GeminiAdapter()


def get_adapter(provider_id: str) -> BaseProviderAdapter:
    """Return the provider-specific adapter for the given provider ID."""
    if provider_id == "anthropic":
        return _ANTHROPIC_ADAPTER
    if provider_id == "gemini":
        return _GEMINI_ADAPTER
    return _OPENAI_COMPAT_ADAPTER
