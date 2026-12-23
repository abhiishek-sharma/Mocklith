"""Provider capability matrix and error classification."""

from app.providers.schemas import ErrorCategory, ProviderCapabilities, ProviderId

PROVIDER_CAPABILITIES: dict[ProviderId, ProviderCapabilities] = {
    "openai": ProviderCapabilities(
        provider_id="openai",
        name="OpenAI",
        default_base_url="https://api.openai.com/v1",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=True,
        default_context_window=128000,
        suggested_models=["gpt-4.1", "gpt-4.1-mini", "gpt-4o", "gpt-4o-mini", "o4-mini"],
    ),
    "anthropic": ProviderCapabilities(
        provider_id="anthropic",
        name="Anthropic",
        default_base_url="https://api.anthropic.com/v1",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=False,
        default_context_window=200000,
        suggested_models=[
            "claude-sonnet-4-20250514",
            "claude-3-7-sonnet-latest",
            "claude-3-5-haiku-latest",
        ],
    ),
    "gemini": ProviderCapabilities(
        provider_id="gemini",
        name="Google Gemini",
        default_base_url="https://generativelanguage.googleapis.com/v1beta",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=True,
        default_context_window=1000000,
        suggested_models=["gemini-2.5-pro", "gemini-2.5-flash", "gemini-2.0-flash"],
    ),
    "groq": ProviderCapabilities(
        provider_id="groq",
        name="Groq",
        default_base_url="https://api.groq.com/openai/v1",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=False,
        default_context_window=131072,
        suggested_models=["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"],
    ),
    "openrouter": ProviderCapabilities(
        provider_id="openrouter",
        name="OpenRouter",
        default_base_url="https://openrouter.ai/api/v1",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=True,
        default_context_window=128000,
        suggested_models=[
            "openai/gpt-4o-mini",
            "anthropic/claude-3.5-sonnet",
            "google/gemini-2.5-flash",
            "z-ai/glm-5.3:free",
            "openrouter/free",
        ],
    ),
    "together": ProviderCapabilities(
        provider_id="together",
        name="Together AI",
        default_base_url="https://api.together.xyz/v1",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=False,
        default_context_window=128000,
        suggested_models=[
            "meta-llama/Llama-3.3-70B-Instruct-Turbo",
            "Qwen/Qwen2.5-Coder-32B-Instruct",
        ],
    ),
    "deepseek": ProviderCapabilities(
        provider_id="deepseek",
        name="DeepSeek",
        default_base_url="https://api.deepseek.com",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=False,
        default_context_window=1000000,
        suggested_models=["deepseek-flash", "deepseek-v4-pro"],
    ),
    "mistral": ProviderCapabilities(
        provider_id="mistral",
        name="Mistral",
        default_base_url="https://api.mistral.ai/v1",
        requires_api_key=True,
        supports_streaming=True,
        supports_json_schema=True,
        default_context_window=128000,
        suggested_models=["mistral-large-latest", "mistral-small-latest", "codestral-latest"],
    ),
    "ollama": ProviderCapabilities(
        provider_id="ollama",
        name="Ollama (Local)",
        default_base_url="http://localhost:11434/v1",
        requires_api_key=False,
        supports_streaming=True,
        supports_json_schema=False,
        default_context_window=32768,
        suggested_models=[
            "llama3.1:8b", "qwen3.5:4b", "deepseek-r1:8b", "qwen2.5-coder:7b", "mistral:7b",
        ],
    ),
    "custom": ProviderCapabilities(
        provider_id="custom",
        name="Custom OpenAI-Compatible",
        default_base_url="http://localhost:8080/v1",
        requires_api_key=False,
        supports_streaming=True,
        supports_json_schema=False,
        default_context_window=32768,
        suggested_models=[],
    ),
}


def get_provider_capabilities(provider_id: ProviderId) -> ProviderCapabilities:
    """Return capability metadata for the given provider."""
    return PROVIDER_CAPABILITIES[provider_id]


def classify_http_error(status_code: int | None, detail: str) -> ErrorCategory:
    """Classify provider HTTP/network error into a deterministic category."""
    lower = detail.lower()
    if status_code in (401, 403):
        return "auth"
    if status_code == 429:
        if "quota" in lower or "billing" in lower or "insufficient_quota" in lower:
            return "quota"
        return "rate_limit"
    if status_code == 402 or "insufficient_quota" in lower or "credit" in lower:
        return "quota"
    if status_code in (408, 504) or "timeout" in lower or "timed out" in lower:
        return "timeout"
    if status_code == 400 or status_code == 404 or status_code == 422:
        return "bad_request"
    if status_code is None:
        return "network"
    return "unknown"
