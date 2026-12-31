import asyncio
from contextlib import asynccontextmanager
from concurrent.futures import ThreadPoolExecutor
from screen_queue import Busy, ScreeningQueue, PreviewTickets
import os
import secrets
from pathlib import Path

from typing import Annotated

import numpy as np
from job_vectors import JobVectors
from reranker import Ranker


from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, StringConstraints

from skill_model import SkillModel, combine
from runtime import adapt, encode, load_projection

version = os.getenv("FIT_ADAPTER", "roles-v4")
heads = {"roles-v4": "skills-v4.safetensors", "roles-v6": "skills-v6.safetensors", "roles-v8": "skills-v8.safetensors"}
skill_model = SkillModel(Path(__file__).with_name(heads[version])) if version in heads else None
weights = load_projection("roles-v3" if skill_model else version)

rank_name = os.getenv("FIT_RERANKER", "off")
ranker = Ranker(rank_name) if rank_name != "off" else None
job_vectors = JobVectors() if ranker else None

token = os.environ["MOCKLITH_FIT_TOKEN"]
if len(token) < 32:
    raise ValueError("Use a random token of at least 32 characters")
@asynccontextmanager
async def lifespan(app):
    if os.getenv("FIT_REQUIRE_APPLICATION") == "1":
        from application_fit import get_model
        await asyncio.to_thread(get_model)
    # Keep synchronous ONNX work off the event loop serving status and health.
    # A single worker also serializes updates to the public job-vector cache.
    with ThreadPoolExecutor(max_workers=1, thread_name_prefix="job-search") as executor:
        app.state.search_executor = executor
        app.state.search_pending = 0
        try:
            yield
        finally:
            await tickets.close()


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


@app.get("/health")
async def health():
    return {"status": "ok"}

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2400)]


Skill = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
SkillList = Annotated[list[Skill], Field(max_length=50)]


class Batch(BaseModel):
    profile: Text
    jobs: list[Text] = Field(min_length=1, max_length=16)
    skill_tags: list[SkillList] | None = Field(default=None, max_length=16)
    skills_only: bool = False


def authorize(authorization):
    if not secrets.compare_digest(authorization.encode(), ("Bearer " + token).encode()):
        raise HTTPException(401)

class Candidates(BaseModel):
    profile: Text
    jobs: list[Text] = Field(min_length=1, max_length=100)


async def search_work(operation, *args):
    if app.state.search_pending >= 32:
        raise HTTPException(503, "Ranking busy", headers={"Retry-After": "2"})
    future = asyncio.get_running_loop().run_in_executor(app.state.search_executor, operation, *args)
    app.state.search_pending += 1

    def release(done):
        app.state.search_pending -= 1
        if not done.cancelled():
            done.exception()

    future.add_done_callback(release)
    return await asyncio.shield(future)


@app.post("/rerank")
async def rerank(batch: Candidates, authorization: str = Header(default="")):
    authorize(authorization)
    if ranker is None:
        raise HTTPException(404)
    adjustments = await search_work(ranker.adjustments, batch.profile, batch.jobs)
    return {"reranker": rank_name, "adjustments": adjustments.tolist()}


@app.post("/score")
async def score(batch: Batch, authorization: str = Header(default="")):
    authorize(authorization)
    tags = batch.skill_tags
    if tags is not None and len(tags) != len(batch.jobs):
        raise HTTPException(422, "Supply one skill list per job")
    jobs = batch.jobs
    if batch.skills_only:
        if not tags or not all(tags):
            raise HTTPException(422, "Skills-only scoring requires nonempty skill lists")
        jobs = [", ".join(row) for row in tags]
    return await search_work(rank_jobs, batch, jobs, tags)


def rank_jobs(batch, jobs, tags):
    if job_vectors and not batch.skills_only:
        encoded = np.vstack([encode([batch.profile]), job_vectors.get(jobs)])
    else:
        encoded = encode([batch.profile, *jobs])
    vectors = adapt(encoded, weights)
    scores = (vectors[1:] @ vectors[0]).clip(-1, 1)
    result = {"adapter": version}
    if ranker and not batch.skills_only:
        result["reranker"] = rank_name
    if skill_model and tags:
        evidence = skill_model.affinity(tags, encoded[:1] @ weights.T)
        if batch.skills_only:
            scores = combine(scores, evidence[:, 0], skill_model.blend)
        else:
            result["skill_affinity"] = evidence[:, 0].tolist()
    return {**result, "scores": scores.tolist()}


class ApplicationPair(BaseModel):
    profile: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=480)]
    document: Text
    shared: float = Field(ge=0, le=1)


class ApplicationBatch(BaseModel):
    pairs: list[ApplicationPair] = Field(min_length=1, max_length=16)


def score_pair(profile, document, shared):
    from application_fit import relevance
    return relevance([profile], [document], [shared])[0]


# A one-thread ONNX session can run two independent pairs concurrently.
# Keep a single worker when the session itself already uses multiple cores.
screening = ScreeningQueue(score_pair, workers=2 if os.getenv("FIT_THREADS") == "1" else 1)


tickets = PreviewTickets(screening)


def pending(ticket):
    return JSONResponse({"ticket": ticket}, status_code=202, headers={"Cache-Control": "no-store"})


class TicketRequest(BaseModel):
    ticket: str = Field(pattern=r"^[A-Za-z0-9_-]{32}$")
    cancel: bool = False


@app.post("/application-fit/status")
async def status(request: TicketRequest, authorization: str = Header(default="")):
    authorize(authorization)
    if request.cancel:
        tickets.discard(request.ticket)
        return {"closed": True}
    try:
        scores = await tickets.poll(request.ticket)
    except KeyError:
        raise HTTPException(410, "Preview expired") from None
    except Busy:
        raise HTTPException(503, "Screening model unavailable") from None
    if scores is None:
        return pending(request.ticket)
    return JSONResponse({"scores": scores}, headers={"Cache-Control": "no-store"})


@app.post("/application-fit")
async def application_fit(
    batch: ApplicationBatch, authorization: str = Header(default=""), prefer: str = Header(default="")
):
    authorize(authorization)
    try:
        keys = [(r.profile, r.document, r.shared) for r in batch.pairs]
        if prefer == "respond-async":
            return pending(tickets.submit(keys))
        values = await screening.run(keys)
    except Busy:
        raise HTTPException(503, "Screening model busy", headers={"Retry-After": "3"}) from None
    except (TimeoutError, OSError, ValueError, RuntimeError):
        raise HTTPException(503, "Screening model unavailable") from None
    return {"scores": values}
