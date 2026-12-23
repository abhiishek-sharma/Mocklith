"""Backend proxy routes forwarding coding execution to the isolated code-runner service."""

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.security import enforce_rate_limit
from app.interview.schemas import CodingLanguage

router = APIRouter(prefix="/api/v1/coding", tags=["coding"])

# Longer than the runner's own worst case: a full queue, a cold compile and the test-case budget.
EXECUTE_TIMEOUT_SECONDS = 150.0


class TestCaseInput(BaseModel):
    id: str
    name: str
    stdin: str = ""
    expected_stdout: str = ""


class ExecuteCodingRequest(BaseModel):
    language: CodingLanguage
    code: str = Field(min_length=1, max_length=65536)
    stdin: str = Field(default="", max_length=16384)
    test_cases: list[TestCaseInput] = Field(default_factory=list, max_length=20)


@router.get("/runtimes")
async def get_available_runtimes() -> dict:
    """Query the isolated code runner for available compiler/interpreter toolchains."""
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(f"{settings.code_runner_url}/health")
            resp.raise_for_status()
            return resp.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Code runner service is unavailable: {exc}",
        ) from exc


@router.post("/execute", dependencies=[Depends(enforce_rate_limit)])
async def execute_coding_submission(payload: ExecuteCodingRequest) -> dict:
    """Forward candidate code to the isolated code-runner service."""
    settings = get_settings()
    try:
        async with httpx.AsyncClient(timeout=EXECUTE_TIMEOUT_SECONDS) as client:
            resp = await client.post(
                f"{settings.code_runner_url}/execute",
                headers={"X-Code-Runner-Token": settings.code_runner_internal_token},
                json=payload.model_dump(),
            )
            if resp.status_code == status.HTTP_503_SERVICE_UNAVAILABLE:
                raise HTTPException(status_code=resp.status_code, detail=resp.json()["detail"])
            if resp.status_code >= 400:
                detail = resp.text[:300]
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"The code runner could not run this ({resp.status_code}): {detail}",
                )
            return resp.json()
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="The code runner is not answering. Check that it is running. "
            "You can still send your answer.",
        ) from exc
