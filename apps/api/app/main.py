"""FastAPI application entrypoint for Mocklith modular monolith."""

import asyncio
import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.database import init_db
from app.curriculum import tracks
from app.evaluation.incremental import AnswerGrades
from app.providers.hosted import LIVE_CONTEXT, hosted_model, live_keep_alive, live_urls
from app.routers import admin, analysis, coach, coding, evaluation, health, interview, providers


async def preload_live_model(url: str) -> bool:
    """Load the configured model and its live context before accepting interviews."""
    model = hosted_model(live=True)
    try:
        async with asyncio.timeout(45), httpx.AsyncClient(trust_env=False, timeout=44) as client:
            response = await client.post(
                url.removesuffix("/v1") + "/api/generate",
                json={
                    "model": model.selected_model,
                    "stream": False,
                    "prompt": "",
                    "keep_alive": live_keep_alive(),
                    "options": {"num_ctx": LIVE_CONTEXT},
                },
            )
            response.raise_for_status()
            data = response.json()
            return isinstance(data, dict) and data.get("done") is True and not data.get("error")
    except (TimeoutError, httpx.HTTPError, ValueError):
        return False


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Create the database tables and read the lessons, so that no student waits for them."""
    init_db()
    tracks()
    _app.state.live_preload = "disabled"
    if get_settings().mocklith_prewarm_live:
        ready = all(await asyncio.gather(*(preload_live_model(url) for url in live_urls())))
        _app.state.live_preload = "loaded" if ready else "failed"
        if not ready:
            logging.getLogger(__name__).warning(
                "Live preload failed. Local prompts remain available."
            )
    _app.state.answer_grades = AnswerGrades()
    try:
        yield
    finally:
        await _app.state.answer_grades.close()


async def explain_invalid_request(_request: Request, exc: RequestValidationError) -> JSONResponse:
    """Name what is wrong without repeating the input, which may hold an API key or broken text."""
    detail = [{key: error[key] for key in ("type", "loc", "msg")} for error in exc.errors()]
    return JSONResponse({"detail": detail}, status_code=422)


async def explain_broken_character(_request: Request, _exc: UnicodeEncodeError) -> JSONResponse:
    """Half an emoji passes as text in JSON, but nothing can store or send it."""
    return JSONResponse({"detail": "The text holds a broken character."}, status_code=400)


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title="Mocklith API",
        version="0.1.0",
        description="Backend orchestration API for Mocklith adaptive interview preparation.",
        lifespan=lifespan,
    )

    app.add_middleware(GZipMiddleware, minimum_size=2000)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        # The app and admin authenticate with a Bearer header, never a cookie, so
        # credentialed CORS is unnecessary. Keeping it off makes a wildcard origin safe.
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.add_exception_handler(RequestValidationError, explain_invalid_request)
    app.add_exception_handler(UnicodeEncodeError, explain_broken_character)
    app.include_router(health.router)
    app.include_router(providers.router)
    app.include_router(analysis.router)
    app.include_router(interview.router)
    app.include_router(coding.router)
    app.include_router(coach.router)
    app.include_router(evaluation.router)
    app.include_router(admin.router)
    return app


app = create_app()
