"""FastAPI application entrypoint for Mocklith modular monolith."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.database import init_db
from app.routers import admin, analysis, coach, coding, evaluation, health, interview, providers


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize operational database tables on startup."""
    init_db()
    yield


def create_app() -> FastAPI:
    """Construct and configure the FastAPI application."""
    settings = get_settings()
    app = FastAPI(
        title="Mocklith API",
        version="0.1.0",
        description="Backend orchestration API for Mocklith adaptive interview preparation.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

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
