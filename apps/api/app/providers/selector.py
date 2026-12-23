"""Automatic model selection engine over candidate-configured models only."""

from app.providers.capabilities import get_provider_capabilities
from app.providers.schemas import (
    ModelSelectionRequest,
    RuntimeProviderConfig,
    SelectedModelDecision,
    TaskType,
)

# Configurable ranking weights and model capability heuristics
MODEL_RANKING_CONFIG = {
    "default_bonus": 15.0,
    "verified_bonus": 20.0,
    "failed_penalty": -35.0,
    "json_schema_bonus": 10.0,
    "context_fit_bonus": 10.0,
    "reasoning_model_keywords": (
        "gpt-5", "gpt-6", "gpt-oss-120b", "o3", "sonnet", "opus", "-pro", "reasoner", "r1",
    ),
    "coding_model_keywords": (
        "coder", "codestral", "sonnet", "opus", "gpt-4.1", "gpt-4o", "gpt-5", "gpt-6",
        "gpt-oss-120b", "-pro",
    ),
    "fast_model_keywords": ("-mini", "luna", "flash", "haiku", "instant", "8b", "20b", "small"),
}


def _score_config(
    config: RuntimeProviderConfig,
    task_type: TaskType,
    reasoning_required: bool,
    coding_required: bool,
    context_tokens_estimate: int,
) -> tuple[float, list[str]]:
    score = 50.0
    reasons: list[str] = []
    caps = get_provider_capabilities(config.provider_id)
    model_lower = config.selected_model.lower()

    if config.is_default:
        score += MODEL_RANKING_CONFIG["default_bonus"]
        reasons.append("Candidate default configuration")

    if config.last_test_status == "ok":
        score += MODEL_RANKING_CONFIG["verified_bonus"]
        reasons.append("Connection recently verified")
    elif config.last_test_status == "error":
        score += MODEL_RANKING_CONFIG["failed_penalty"]
        reasons.append("Recent connection test failed")

    if (
        task_type in ("jd_analysis", "profile_extraction", "interview_planning", "final_report")
        and caps.supports_json_schema
    ):
        score += MODEL_RANKING_CONFIG["json_schema_bonus"]
        reasons.append("Native structured JSON support")

    if caps.default_context_window >= context_tokens_estimate * 2:
        score += MODEL_RANKING_CONFIG["context_fit_bonus"]
        reasons.append(f"Context window ({caps.default_context_window}) fits workload")
    elif caps.default_context_window < context_tokens_estimate:
        score -= 25.0
        reasons.append("Limited context window for requested payload")

    if (
        (reasoning_required or task_type in ("interview_planning", "final_report"))
        and any(kw in model_lower for kw in MODEL_RANKING_CONFIG["reasoning_model_keywords"])
    ):
        score += 18.0
        reasons.append("Strong reasoning model tier")

    if (
        (coding_required or task_type == "coding_eval")
        and any(kw in model_lower for kw in MODEL_RANKING_CONFIG["coding_model_keywords"])
    ):
        score += 18.0
        reasons.append("Strong code analysis model")

    if (
        task_type == "interview_turn"
        and not reasoning_required
        and not coding_required
        and any(kw in model_lower for kw in MODEL_RANKING_CONFIG["fast_model_keywords"])
    ):
        score += 8.0
        reasons.append("Low-latency conversational tier")

    if config.provider_id == "ollama":
        score += 4.0
        reasons.append("Local zero-quota inference")

    return score, reasons


def select_best_model(
    request: ModelSelectionRequest,
    preferred_config_id: str | None = None,
) -> SelectedModelDecision:
    """Rank candidate-enabled configurations and choose the best fit."""
    enabled = [c for c in request.configs if c.enabled]
    if not enabled:
        raise ValueError("No enabled AI provider configurations are available.")

    if preferred_config_id:
        for cfg in enabled:
            if cfg.id == preferred_config_id:
                others = [c.id for c in enabled if c.id != cfg.id]
                return SelectedModelDecision(
                    config_id=cfg.id,
                    provider_id=cfg.provider_id,
                    model=cfg.selected_model,
                    score=100.0,
                    reasons=["Explicitly selected by candidate"],
                    fallback_candidates=others,
                )

    scored: list[tuple[float, RuntimeProviderConfig, list[str]]] = []
    for cfg in enabled:
        s, reasons = _score_config(
            cfg,
            request.task_type,
            request.reasoning_required,
            request.coding_required,
            request.context_tokens_estimate,
        )
        scored.append((s, cfg, reasons))

    scored.sort(key=lambda item: item[0], reverse=True)
    best_score, best_cfg, best_reasons = scored[0]
    fallback_ids = [item[1].id for item in scored[1:]]

    return SelectedModelDecision(
        config_id=best_cfg.id,
        provider_id=best_cfg.provider_id,
        model=best_cfg.selected_model,
        score=best_score,
        reasons=best_reasons,
        fallback_candidates=fallback_ids,
    )
