"""Isolated Code Runner service entrypoint."""

import secrets
import shutil
from datetime import UTC, datetime

from fastapi import FastAPI, Header, HTTPException, status
from pydantic import BaseModel

from app.sandbox import ExecuteRequest, ExecuteResponse, RunnerSettings, execute_sandboxed

app = FastAPI(
    title="Mocklith Code Runner",
    version="0.1.0",
    description="Isolated sandbox execution service for coding interviews.",
)


class HealthResponse(BaseModel):
    status: str
    service: str
    timestamp: str
    available_runtimes: dict[str, bool]


def detect_runtimes() -> dict[str, bool]:
    """Detect available language runtimes/compilers in the execution environment."""
    return {
        "python": shutil.which("python3") is not None,
        "javascript": shutil.which("node") is not None,
        "typescript": shutil.which("tsc") is not None and shutil.which("node") is not None,
        "java": shutil.which("javac") is not None and shutil.which("java") is not None,
        "cpp": shutil.which("g++") is not None or shutil.which("clang++") is not None,
        "go": shutil.which("go") is not None,
    }


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Return code runner readiness and detected language toolchains."""
    return HealthResponse(
        status="ok",
        service="mocklith-code-runner",
        timestamp=datetime.now(UTC).isoformat(),
        available_runtimes=detect_runtimes(),
    )


@app.post("/execute", response_model=ExecuteResponse)
def execute_code(
    payload: ExecuteRequest,
    x_code_runner_token: str | None = Header(default=None),
) -> ExecuteResponse:
    """Execute candidate code inside an isolated ephemeral sandbox."""
    settings = RunnerSettings()
    expected = settings.code_runner_internal_token
    if not x_code_runner_token or not secrets.compare_digest(x_code_runner_token, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal code-runner token.",
        )
    return execute_sandboxed(payload, settings=settings)
