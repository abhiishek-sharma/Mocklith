"""Unified AI provider adapters for OpenAI-compatible, Anthropic, and Google Gemini APIs."""

import contextlib
import json
import math
import re
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.providers.capabilities import classify_http_error, get_provider_capabilities
from app.providers.errors import ProviderError
from app.providers.hosted import LIVE_CONTEXT, HostedModel, hosted_endpoint, live_keep_alive
from app.providers.network import provider_client
from app.providers.schemas import ChatMessage, ErrorCategory, RuntimeProviderConfig


def _response_byte_cap() -> int:
    """How much of a provider's reply to read before giving up, so one cannot exhaust memory."""
    from app.core.config import get_settings

    return get_settings().max_provider_response_mb * 1024 * 1024


async def _read_capped(resp: httpx.Response, cap: int) -> bytes:
    """Read a streamed response body up to `cap` bytes, then stop and report it as too large."""
    chunks: list[bytes] = []
    total = 0
    async for part in resp.aiter_bytes():
        total += len(part)
        if total > cap:
            raise ProviderError(
                "The AI service sent far more data than a reply should contain.",
                category="invalid_output",
            )
        chunks.append(part)
    return b"".join(chunks)


GROQ_GPT_OSS_MODELS = {"openai/gpt-oss-20b", "openai/gpt-oss-120b"}
GROQ_QWEN_MODEL = "qwen/qwen3.8-27b"


class TruncatedOutputError(ProviderError):
    """The provider answered, but stopped at the token limit before finishing."""

    def __init__(self) -> None:
        super().__init__(
            "The model ran out of output tokens before finishing its answer.",
            category="invalid_output",
        )


# These families think before they answer, and the thinking counts toward the output limit.
_REASONING_MODEL = re.compile(r"^(o\d|gpt-([5-9]|\d{2}))")
REASONING_TOKEN_ALLOWANCE = 8000
CONNECT_TIMEOUT_SECONDS = 10.0
REQUEST_TIMEOUT_SECONDS = 180.0
# Models running on the candidate's own computer can take minutes to write a report.
LOCAL_REQUEST_TIMEOUT_SECONDS = 600.0
# Loading the certificates for every call would block all other candidates for a moment each time.
_SSL_CONTEXT = httpx.create_ssl_context()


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
        timeout_seconds: float | None = None,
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


def _client(config: RuntimeProviderConfig, timeout: httpx.Timeout | float) -> httpx.AsyncClient:
    if isinstance(config, HostedModel):
        # Never send user data or private inference requests via environment proxies.
        return httpx.AsyncClient(timeout=timeout, verify=_SSL_CONTEXT, trust_env=False)
    return provider_client(config.base_url, timeout=timeout, verify=_SSL_CONTEXT)


def _error_message(payload: object, fallback: str) -> str:
    """The sentence a provider wrote for people, without the JSON around it."""
    if isinstance(payload, list) and payload:
        payload = payload[0]
    if isinstance(payload, dict):
        error = payload.get("error", payload)
        if isinstance(error, dict):
            error = error.get("message") or error.get("detail")
        if isinstance(error, str) and error.strip():
            return error.strip()
    return fallback


def _plain_reason(category: ErrorCategory, status_code: int, raw: str) -> str:
    """What went wrong and what to do about it, before the service's own words."""
    if "model_not_found" in raw or "model_decommissioned" in raw:
        return "The AI service does not offer this model. Choose another one under AI Providers."
    if category == "auth":
        return "The AI service did not accept your API key. Check it under AI Providers."
    if category == "quota":
        return "Your account at the AI service has no credit left or reached its limit."
    if category == "rate_limit":
        return "The AI service is getting too many requests. Wait a minute and try again."
    if status_code >= 500 or category == "timeout":
        return "The AI service has a problem right now. Try again in a moment."
    return "The AI service refused the request."


async def _raise_for_httpx_stream(resp: httpx.Response) -> None:
    """Map a non-2xx streamed response to a ProviderError after reading its (capped) body."""
    if resp.status_code >= 400:
        with contextlib.suppress(httpx.HTTPError):
            await _read_capped(resp, 64 * 1024)
        _raise_for_httpx_response(resp)


def _raise_for_httpx_response(resp: httpx.Response) -> None:
    if resp.status_code < 400:
        return
    try:
        payload = resp.json()
        raw = json.dumps(payload)
        detail = _error_message(payload, raw)
    except ValueError:
        raw = detail = resp.text[:400]
    category = classify_http_error(resp.status_code, raw)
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
        f"{_plain_reason(category, resp.status_code, raw)} "
        f"It answered ({resp.status_code}): {detail[:300]}",
        category=category,
        status_code=resp.status_code,
        retryable=retryable,
        retry_after_seconds=retry_after_seconds,
    )


async def _post_json(
    config: RuntimeProviderConfig,
    url: str,
    headers: dict[str, str],
    body: dict[str, object],
    timeout_seconds: float | None,
) -> dict[str, Any]:
    """POST to a provider and return its JSON object, mapping every failure to ProviderError."""
    if timeout_seconds is None:
        local = config.provider_id in ("ollama", "custom")
        timeout_seconds = LOCAL_REQUEST_TIMEOUT_SECONDS if local else REQUEST_TIMEOUT_SECONDS
    timeout = httpx.Timeout(timeout_seconds, connect=CONNECT_TIMEOUT_SECONDS)
    try:
        async with (
            _client(config, timeout) as client,
            client.stream("POST", url, headers=headers, json=body) as resp,
        ):
            await _raise_for_httpx_stream(resp)
            raw = await _read_capped(resp, _response_byte_cap())
    except (httpx.ConnectTimeout, httpx.ConnectError) as exc:
        raise ProviderError(
            f"Could not reach {config.base_url}. Check the address and that the service is "
            "running.",
            category="network",
            retryable=True,
        ) from exc
    except httpx.TimeoutException as exc:
        raise ProviderError(
            f"The model did not answer within {timeout_seconds:.0f} seconds.",
            category="timeout",
            retryable=True,
        ) from exc
    except UnicodeEncodeError as exc:
        raise ProviderError(
            "The API key contains characters that keys never use. Paste it again.",
            category="auth",
        ) from exc
    except (httpx.HTTPError, httpx.InvalidURL, OverflowError, ExceptionGroup) as exc:
        # The last two come from a port number that is out of range.
        raise ProviderError(
            f"Could not connect to {config.base_url}: {exc}",
            category="network",
            retryable=isinstance(exc, httpx.HTTPError),
        ) from exc

    try:
        data = json.loads(raw)
    except ValueError:
        data = None
    if not isinstance(data, dict):
        raise ProviderError(
            "The endpoint did not return JSON. Check that the base URL points to the API, "
            "for example one ending in /v1.",
            category="invalid_output",
        )
    return data


def _adjust_rejected_body(body: dict[str, object], detail: str) -> bool:
    """Drop or rename an optional parameter that the model said it does not accept."""
    if "temperature" in body and "temperature" in detail:
        del body["temperature"]
        return True
    if "max_tokens" in body and "max_completion_tokens" in detail:
        body["max_completion_tokens"] = body.pop("max_tokens")
        return True
    if "response_format" in body and re.search(r"response_format|schema|grammar", detail):
        del body["response_format"]
        return True
    return False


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
        timeout_seconds: float | None = None,
    ) -> str:
        caps = get_provider_capabilities(config.provider_id)
        if isinstance(config, HostedModel):
            # Use Ollama's native schema constraint and explicitly disable thinking.
            with hosted_endpoint(config) as base:
                data = await _post_json(
                    config,
                    base.removesuffix("/v1") + "/api/chat",
                    {},
                    {
                        "model": config.selected_model,
                        "messages": [m.model_dump() for m in messages],
                        "stream": False,
                        **(
                            {"keep_alive": live_keep_alive()}
                            if config.live or config.compact
                            else {}
                        ),
                        "think": False,
                        "format": output_schema or ("json" if json_mode else ""),
                        "options": {
                            "temperature": temperature,
                            **({"stop": ["?"]} if config.live else {}),
                            "num_ctx": LIVE_CONTEXT if config.live or config.compact else 12288,
                            "num_predict": min(max_tokens, 6000),
                        },
                    },
                    timeout_seconds,
                )
            if data.get("done_reason") == "length":
                raise TruncatedOutputError
            message = data.get("message")
            answer = message.get("content") if isinstance(message, dict) else None
            if not isinstance(answer, str) or not answer.strip():
                raise ProviderError("Quill returned an empty answer.", category="invalid_output")
            return answer
        local = config.provider_id == "ollama"
        local_qwen = local and config.selected_model.startswith("qwen3.5:")
        groq_qwen = config.provider_id == "groq" and config.selected_model == GROQ_QWEN_MODEL
        groq_oss = config.provider_id == "groq" and config.selected_model in GROQ_GPT_OSS_MODELS
        reasoning = bool(_REASONING_MODEL.match(config.selected_model.rpartition("/")[2]))
        body: dict[str, object] = {
            "model": config.selected_model,
            "messages": [m.model_dump() for m in messages],
        }
        if not reasoning:
            body["temperature"] = temperature
        if config.provider_id == "openai":
            allowance = REASONING_TOKEN_ALLOWANCE if reasoning else 0
            body["max_completion_tokens"] = max_tokens + allowance
        elif config.provider_id == "groq":
            body["max_completion_tokens"] = max_tokens
        else:
            body["max_tokens"] = max_tokens
        if json_mode and (caps.supports_json_schema or local or groq_qwen or groq_oss):
            body["response_format"] = {"type": "json_object"}
        # Small models forget brackets in long replies. Ollama can hold any model to the schema.
        if local and output_schema:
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

        url = self._endpoint(config, "chat/completions")
        while True:
            try:
                data = await _post_json(config, url, self._headers(config), body, timeout_seconds)
                break
            except ProviderError as exc:
                if exc.status_code != 400 or not _adjust_rejected_body(body, str(exc)):
                    raise

        choices = data.get("choices") or []
        if not choices:
            raise ProviderError("Provider returned no choices.", category="invalid_output")
        choice = choices[0]
        message = choice.get("message") or {}
        finish_reason = choice.get("finish_reason")
        if finish_reason == "length":
            raise TruncatedOutputError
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
                if finish_reason == "length"
                else "returned an empty reply"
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
                _client(config, timeout_seconds) as client,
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
                cap = _response_byte_cap()
                streamed = 0
                async for line in resp.aiter_lines():
                    streamed += len(line) + 1
                    if streamed > cap:
                        raise ProviderError(
                            "The AI service streamed far more data than a reply should contain.",
                            category="invalid_output",
                        )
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
            async with _client(config, timeout_seconds) as client:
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
        timeout_seconds: float | None = None,
    ) -> str:
        system_text, convo = self._split_messages(messages)
        # Current models reject `temperature` and count their thinking toward `max_tokens`.
        body: dict[str, object] = {
            "model": config.selected_model,
            "messages": convo,
            "max_tokens": max_tokens + REASONING_TOKEN_ALLOWANCE,
        }
        if system_text:
            body["system"] = system_text
        endpoint = f"{config.base_url.rstrip('/')}/messages"
        data = await _post_json(config, endpoint, self._headers(config), body, timeout_seconds)
        if data.get("stop_reason") == "max_tokens":
            raise TruncatedOutputError
        blocks = data.get("content") or []
        text_parts = [
            b.get("text", "") for b in blocks if isinstance(b, dict) and b.get("type") == "text"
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
                _client(config, timeout_seconds) as client,
                client.stream("POST", endpoint, headers=self._headers(config), json=body) as resp,
            ):
                if resp.status_code >= 400:
                    await resp.aread()
                    _raise_for_httpx_response(resp)
                cap = _response_byte_cap()
                streamed = 0
                async for line in resp.aiter_lines():
                    streamed += len(line) + 1
                    if streamed > cap:
                        raise ProviderError(
                            "The AI service streamed far more data than a reply should contain.",
                            category="invalid_output",
                        )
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
            async with _client(config, timeout_seconds) as client:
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
        timeout_seconds: float | None = None,
    ) -> str:
        endpoint = f"{config.base_url.rstrip('/')}/models/{config.selected_model}:generateContent"
        # Gemini counts its thinking toward `maxOutputTokens`.
        payload = self._build_payload(
            messages, temperature, max_tokens + REASONING_TOKEN_ALLOWANCE, json_mode
        )
        data = await _post_json(config, endpoint, self._headers(config), payload, timeout_seconds)
        candidates = data.get("candidates") or []
        if not candidates:
            raise ProviderError("Gemini returned no candidates.", category="invalid_output")
        if candidates[0].get("finishReason") == "MAX_TOKENS":
            raise TruncatedOutputError
        parts = (candidates[0].get("content") or {}).get("parts") or []
        text = "".join(
            p.get("text", "") for p in parts if isinstance(p, dict) and not p.get("thought")
        ).strip()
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
        base = config.base_url.rstrip("/")
        endpoint = f"{base}/models/{config.selected_model}:streamGenerateContent?alt=sse"
        payload = self._build_payload(messages, temperature, max_tokens, False)
        try:
            async with (
                _client(config, timeout_seconds) as client,
                client.stream(
                    "POST", endpoint, headers=self._headers(config), json=payload
                ) as resp,
            ):
                if resp.status_code >= 400:
                    await resp.aread()
                    _raise_for_httpx_response(resp)
                cap = _response_byte_cap()
                streamed = 0
                async for line in resp.aiter_lines():
                    streamed += len(line) + 1
                    if streamed > cap:
                        raise ProviderError(
                            "The AI service streamed far more data than a reply should contain.",
                            category="invalid_output",
                        )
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
            async with _client(config, timeout_seconds) as client:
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
