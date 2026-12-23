"""The error every AI provider problem is turned into."""

from app.core.security import redact_secrets
from app.providers.schemas import ErrorCategory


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
