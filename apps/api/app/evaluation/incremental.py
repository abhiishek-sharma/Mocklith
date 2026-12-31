"""Score one answer at a time. Retain only short-lived, session-scoped results."""

import asyncio
import hashlib
import json
import secrets
import time
from collections import Counter, OrderedDict
from typing import Literal

from pydantic import RootModel

from app.core.config import get_settings
from app.interview.schemas import InterviewStatePayload, InterviewTurn
from app.providers.compact import generate
from app.providers.errors import ProviderError
from app.providers.schemas import ProviderInvocationMeta


class Rating(RootModel[Literal["excellent", "good", "partial", "wrong", "unrelated"]]):
    pass


RULES = (
    "Grade the answer on substance alone. Accept valid alternatives. "
    "excellent: correct with rationale or example. "
    "good: sound action, even if brief. "
    "partial: vague or missing a key requirement. "
    "wrong: factual error or would fail. "
    "unrelated: off-topic or no attempt."
)

# Evidence to consider, never required keywords. Unknown competencies use the
# general rubric. Probes assess the new question, which may target another skill.
CRITERIA = {
    "Risk-based testing": (
        "A valid test plan can sample common workflows, failure recovery or accessibility. "
        "Explain which risks justify delaying release and what can wait."
    ),
    "Test reliability": "Isolate the unstable dependency and demonstrate repeatability.",
    "Regression prevention": "Tie a reproducible defect to a test that detects it.",
    "Test automation": "Check observable behaviour under controlled conditions.",
    "Accessibility": "Demonstrate how someone using assistive technology can complete the task.",
    "Asynchronous UI": "Keep displayed state consistent with the user's most recent intent.",
    "Interfaces": "Check consumer expectations against producer behaviour before release.",
    "Interface evolution": "Keep existing clients working during a change.",
    "Service contracts": "Detect unexpected inputs and protect downstream callers.",
    "Service reliability": "Bound failures and make recovery safe for repeated operations.",
    "Availability": "Verify recovery against user impact and acceptable data loss.",
    "Cloud delivery": "Limit exposure and verify a safe rollback.",
    "Application delivery": "Check representative conditions and contain failures.",
    "Evidence and reconciliation": (
        "Match independent records by identifier and period. "
        "Investigate exceptions before posting adjustments."
    ),
    "SQL": "Respect the requested row grain, including ties and missing data where relevant.",
    "Metric definition": "Specify the population, counting rule and time window.",
    "Forecasting": "Test predictions using only information available at prediction time.",
    "Data validation": "Compare records with a trusted source and isolate discrepancies.",
    "Pipeline design": "Preserve correct results across retries and late data.",
    "Model validation": "Demonstrate generalization beyond the training examples.",
    "Model evaluation": "Choose a meaningful baseline and evaluate errors on unseen cases.",
    "Retrieval architecture": "Return relevant evidence traceable to the source.",
    "Chunking": "Keep necessary context and source references available to retrieval.",
    "Grounded evaluation": "Distinguish missing evidence from unsupported generated claims.",
    "AI integration": "Validate model output and handle unreliable results safely.",
    "Coordination": "Clarify responsibilities, dependencies and the next decision.",
    "Product priorities": "Connect a tradeoff to user impact and evidence.",
    "Customer research": "Use direct evidence to test competing explanations of user behaviour.",
    "Customer onboarding": "Locate the blocker and agree on a measurable next milestone.",
    "Customer outcomes": "Use the customer's success criteria to demonstrate a change.",
    "Retention": "Identify the reason for risk and verify an intervention with the customer.",
}

Result = tuple[Rating, ProviderInvocationMeta]
Pair = tuple[InterviewTurn, InterviewTurn, str]


def eligible(question: InterviewTurn, answer: InterviewTurn, response: str) -> bool:
    return (
        answer.code_submission is None
        and question.question_type != "coding"
        and len(question.content) <= 1100
        and len(response) <= 3300
        and len(response.encode()) + len(question.content.encode()) <= 8500
    )


def item(role: str, pair: Pair, previous: Pair | None) -> dict:
    question, _, response = pair
    data = {"role": role[:100]}
    if question.question_type == "primary":
        criterion = CRITERIA.get((question.competency or "").split(" · ", 1)[0])
        if criterion:
            data["criterion"] = criterion
    # A probe can contain references like "that change". Never feed previous
    # answers into unrelated primary questions or include any other user's data.
    if question.question_type == "follow_up" and previous and not previous[1].skipped:
        data["previous_question"] = previous[0].content[:420]
        data["previous_answer"] = previous[2][:460]
    return dict(data, question=question.content, answer=response)


async def rate(data: dict) -> Result:
    context = " Previous exchange for context only." if "previous_question" in data else ""
    return await generate(Rating, "final_evaluation_report", RULES + context, data, 12)


class AnswerGrades:
    """Owned by one API lifespan. Lost entries are safely regenerated from the report."""

    SESSIONS = 20

    def __init__(self, limit: int = 2048, ttl: float = 7200):
        self._salt = secrets.token_bytes(32)
        self._limit = limit
        self._ttl = ttl
        self._ready: OrderedDict[bytes, tuple[float, Result]] = OrderedDict()
        self._running: dict[bytes, asyncio.Task[Result]] = {}
        self._priming: Counter[bytes] = Counter()
        # Only admit 20 jobs to the provider's 24-slot lane. If the previous
        # turn is finishing, wait here rather than dropping the next answer.
        self._slots = asyncio.Semaphore(self.SESSIONS)
        self.started = self.reused = self.joined = self.failed = 0
        self.queued = self.deferred = 0

    def _digest(self, *args) -> bytes:
        raw = json.dumps(args, ensure_ascii=False, separators=(",", ":")).encode()
        return hashlib.blake2b(raw, key=self._salt, digest_size=32).digest()

    def _key(self, session: str, question_id: str, data: dict) -> bytes:
        settings = get_settings()
        while self._ready and next(iter(self._ready.values()))[0] <= time.monotonic():
            self._ready.popitem(last=False)
        return self._digest(
            session,
            question_id,
            data,
            settings.mocklith_interview_model,
            settings.mocklith_grading_url or settings.mocklith_ollama_url,
        )

    def _start(self, key: bytes, data: dict, owner: bytes | None = None) -> asyncio.Task[Result]:
        self.started += 1

        async def assess() -> Result:
            if self._slots.locked():
                self.queued += 1
            async with self._slots:
                return await rate(data)

        task = asyncio.create_task(assess())
        self._running[key] = task

        def settle(done: asyncio.Task[Result]) -> None:
            self._running.pop(key, None)
            if owner is not None:
                self._priming[owner] -= 1
                if not self._priming[owner]:
                    del self._priming[owner]
            if done.cancelled() or done.exception() is not None:
                # Never reuse failures or leak a provider error via an unobserved task.
                self.failed += 1
                return
            self._ready[key] = (time.monotonic() + self._ttl, done.result())
            while len(self._ready) > self._limit:
                self._ready.popitem(last=False)

        task.add_done_callback(settle)
        return task

    def prime(self, state: InterviewStatePayload) -> None:
        # Only the answer just accepted by the server may trigger background work.
        turns = state.turns
        if len(turns) < 3:
            return
        q, a = turns[-3:-1]
        if q.role != "interviewer" or a.role != "candidate" or a.skipped:
            return
        if not eligible(q, a, a.content):
            return
        # Mixed coding and text interviews always go through the full report.
        if any(
            (t.role == "candidate" and t.code_submission)
            or (t.role == "interviewer" and t.question_type == "coding")
            for t in turns[:-3]
        ):
            return
        owner = self._digest(state.id)
        previous = None
        if len(turns) >= 5 and turns[-5].role == "interviewer" and turns[-4].role == "candidate":
            previous = (turns[-5], turns[-4], turns[-4].content)
        data = item(state.jd_analysis.job_title, (q, a, a.content), previous)
        key = self._key(state.id, q.id, data)
        if key in self._running or key in self._ready:
            return
        if (
            self._priming[owner] >= 2
            or (owner not in self._priming and len(self._priming) >= self.SESSIONS)
            or len(self._running) >= 2 * self.SESSIONS
        ):
            self.deferred += 1
            return
        self._priming[owner] += 1
        self._start(key, data, owner)

    async def result(self, session: str, question_id: str, data: dict) -> Result:
        key = self._key(session, question_id, data)
        if key in self._ready:
            self.reused += 1
            return self._ready[key][1]
        task = self._running.get(key)
        if task:
            self.joined += 1
        else:
            # Reserve a bounded catch-up request for each finishing session.
            # The report deadline also covers time spent waiting for a slot.
            if len(self._running) >= 3 * self.SESSIONS:
                raise ProviderError(
                    "Review queue full. Try again shortly.", category="rate_limit", status_code=503
                )
            task = self._start(key, data)
        # Cancelling a report request must not cancel the work a retry can use.
        return await asyncio.shield(task)

    async def close(self) -> None:
        jobs = list(self._running.values())
        for t in jobs:
            t.cancel()
        await asyncio.gather(*jobs, return_exceptions=True)
        self._ready.clear()
