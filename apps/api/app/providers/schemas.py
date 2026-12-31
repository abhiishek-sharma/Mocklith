"""Pydantic schemas for AI provider configs, requests, errors, and selection."""

from typing import Literal

from pydantic import BaseModel, Field

ProviderId = Literal[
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
]

ErrorCategory = Literal[
    "auth",
    "rate_limit",
    "quota",
    "timeout",
    "invalid_output",
    "network",
    "bad_request",
    "unknown",
]

TaskType = Literal[
    "jd_analysis",
    "profile_extraction",
    "interview_planning",
    "interview_turn",
    "coding_eval",
    "final_report",
]


class ProviderCapabilities(BaseModel):
    provider_id: ProviderId
    name: str
    default_base_url: str
    requires_api_key: bool
    supports_streaming: bool
    supports_json_schema: bool
    supports_system_role: bool = True
    supports_model_discovery: bool = True
    default_context_window: int = 128000
    suggested_models: list[str] = Field(default_factory=list)


class RuntimeProviderConfig(BaseModel):
    """Per-request provider configuration supplied by the client (never stored server-side)."""

    id: str = "default"
    name: str = "Primary Provider"
    provider_id: ProviderId
    base_url: str
    api_key: str = ""
    selected_model: str
    available_models: list[str] = Field(default_factory=list)
    is_default: bool = True
    enabled: bool = True
    last_test_status: Literal["ok", "error"] | None = None


class ChatMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class ConnectionTestRequest(BaseModel):
    provider_id: ProviderId
    base_url: str
    api_key: str = ""
    model: str


class ConnectionTestResponse(BaseModel):
    ok: bool
    provider_id: ProviderId
    model: str
    latency_ms: int
    message: str
    error_category: ErrorCategory | None = None
    discovered_models: list[str] = Field(default_factory=list)
    capabilities: ProviderCapabilities


class ModelSelectionRequest(BaseModel):
    task_type: TaskType
    reasoning_required: bool = False
    coding_required: bool = False
    context_tokens_estimate: int = 4000
    configs: list[RuntimeProviderConfig]


class SelectedModelDecision(BaseModel):
    config_id: str
    provider_id: ProviderId
    model: str
    score: float
    reasons: list[str]
    fallback_candidates: list[str] = Field(default_factory=list)


class ProviderInvocationMeta(BaseModel):
    config_id: str
    provider_id: ProviderId | Literal["cloudflare"]
    model: str
    operation: str
    latency_ms: int
    fallback_used: bool = False
    attempts: int = 1
