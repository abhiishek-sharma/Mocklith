"""Isolated Code Runner service entrypoint."""

import asyncio
import secrets
import shutil
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI, Header, HTTPException, Request, status
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app import isolation
from app.sandbox import ExecuteRequest, ExecuteResponse, RunnerSettings, execute_sandboxed


@asynccontextmanager
async def lifespan(_app: FastAPI):
    isolation.protect_runner()
    yield


app = FastAPI(
    lifespan=lifespan,
    title="Mocklith Code Runner",
    version="0.1.0",
    description="Isolated sandbox execution service for coding interviews.",
)


@app.exception_handler(RequestValidationError)
async def explain_invalid_request(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """Name what is wrong without repeating the input, which may be text JSON cannot carry."""
    detail = [{key: error[key] for key in ("type", "loc", "msg")} for error in exc.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


# Runs that share a CPU slow each other down until correct programs hit their time limit, so extra
# submissions wait their turn instead.
_run_slots = asyncio.Semaphore(RunnerSettings().code_runner_max_parallel)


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
async def health() -> HealthResponse:
    """Return code runner readiness and detected language toolchains."""
    return HealthResponse(
        status="ok",
        service="mocklith-code-runner",
        timestamp=datetime.now(UTC).isoformat(),
        available_runtimes=detect_runtimes(),
    )


@app.post("/execute", response_model=ExecuteResponse)
async def execute_code(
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
    try:
        await asyncio.wait_for(_run_slots.acquire(), settings.code_runner_queue_seconds)
    except TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Many people are running code right now. Your code is safe, try again in a moment.",
        ) from exc
    try:
        return await run_in_threadpool(execute_sandboxed, payload, settings)
    finally:
        _run_slots.release()
