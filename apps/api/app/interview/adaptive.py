"""Low-latency interview path for saturated or offline inference servers.

No session cache. Choose probes from evidence in this turn, and carry the
candidate's own scenario into the next stage without inventing an outcome.
"""

import re

from app.interview.schemas import SubmitTurnRequest

# Match specific signals before general numerical claims. Only matching answers
# get the corresponding probe. A candidate who supplied the evidence already
# can move to another angle.
_PROBES = (
    (
        r"\b(redis|cache|caching)\b",
        "How would you handle a read that races with a write?",
        "How would you detect stale results in production?",
    ),
    (
        r"\b(leakage|train.test|split the data\w*|validation set)\b",
        "How would you catch a feature that leaks future information?",
        "How would you test whether the split reflects production traffic?",
    ),
    (
        r"\b(playwright|selenium|intermittent|flaky)\b",
        "How would you distinguish a flaky test from a product defect?",
        "What evidence would you collect before rerunning the test?",
    ),
    (
        r"\b(mentor(?:s|ing)?|paired each)\b",
        "How would you isolate the impact of mentoring from prior experience?",
        "What would you measure in the first week?",
    ),
    (
        r"\b(interviewed|user research|survey\w*)\b",
        "Whose views might your sample have missed?",
        "What would you check before generalizing the result?",
    ),
    (
        r"\b(disagreed|conflict|pushback|oppos\w*|dispute)\b",
        "How did you assess the other person’s concerns?",
        "What would you do if the team still disagreed?",
    ),
    (
        r"\b(rollout|deploy(?:ed|ment|ing)?|launched|software release)\b",
        "What signal would make you pause the rollout?",
        "How would you tell whether the change was safe to keep?",
    ),
    (
        r"\b(compared|experiment|trial|baseline|a/b)\b",
        "What could make that comparison misleading?",
        "What result would have changed your decision?",
    ),
    (
        r"\b(retries|retry|idempoten\w*|duplicate (?:requests?|payments?|messages?))\b",
        "How do you distinguish a retry from a new request?",
        "What if the operation succeeds but the response is lost?",
    ),
    (
        r"\b(duplicates?|deduplicat\w*)\b",
        "How would you distinguish a duplicate from a valid second entry?",
        "How would you check whether any valid records were lost?",
    ),
    (
        r"\b(query plan|database index|sql|postgres\w*)\b",
        "What would you look for in the execution plan?",
        "How would you check the effect on writes?",
    ),
    (
        r"\b(team|we|together|collaborated)\b",
        "Which decision was yours, and what evidence shaped it?",
        "What part did you personally take responsibility for?",
    ),
    (
        r"\d+(?:[.]\d+)?%?",
        "How did you establish the baseline for that number?",
        "What could make that measurement misleading?",
    ),
)
PROBES = [(re.compile(pattern, re.I), first, second) for pattern, first, second in _PROBES]


# Require both a subject and a concrete action or detail in the same sentence.
# If several topics compete, let the live interviewer resolve the ambiguity.
_FOCUS = [
    (
        re.compile(rf"\b(?:{subject})\b", re.I),
        re.compile(rf"\b(?:{detail})\b", re.I),
        re.compile(rf"\b(?:{answered})\b", re.I),
        question,
    )
    for subject, detail, answered, question in (
        (
            r"redis|cach(?:e|ing)",
            r"ttl|expir\w+|invalidat\w+|evict\w+",
            r"stale|staleness",
            "How would you detect stale results in the cache?",
        ),
        (
            r"playwright|selenium|automated tests?|test suite|unit tests?|integration tests?",
            r"flaky|intermittent|flakiness",
            r"product defect|isolate\w*",
            "How would you distinguish a flaky test from a product defect?",
        ),
        (
            r"dataset|validation|training|data split|train[- /]test",
            r"chronologically|by date|temporally|time[- ]based",
            r"season\w*|distribution shift",
            "How would you check for seasonal bias in the split?",
        ),
        (
            r"mentor\w*|buddy",
            r"assign\w*|pair\w*|onboard\w*",
            r"prior experience|control group",
            "How would you separate the effect of mentoring from prior experience?",
        ),
        (
            r"users?|customers?|participants?",
            r"interviewed|surveyed|focus group",
            r"bias|underrepresented|sample",
            "Whose views might your sample have missed?",
        ),
        (
            r"experiment|a/b test",
            r"conversion|retention|engagement",
            r"guardrail|secondary metric",
            "Which guardrail metric would you monitor during the experiment?",
        ),
        (
            r"invoice\w*|transactions?",
            r"duplicat\w*|dedup\w*",
            r"false positive|valid repeat",
            "How would you distinguish a duplicate from a valid repeat transaction?",
        ),
        (
            r"forecast\w*",
            r"revenue|sales|demand",
            r"backtest\w*|historical",
            "How would you test the forecast against past results?",
        ),
        (
            r"canary|phased rollout|staged rollout",
            r"deploy\w*|rollout|release\w*|traffic",
            r"rollback|roll back|revert\w*",
            "What signal would make you roll back the release?",
        ),
        (
            r"database index|composite index",
            r"slow|latency|performance|optimiz\w*",
            r"writes?|insert\w*",
            "How would you check the effect of indexing on writes?",
        ),
        (
            r"renewals?|churn",
            r"accounts?|customers?|subscribers?",
            r"early warning|leading indicator",
            "What early warning would tell you a customer might leave?",
        ),
    )
]
_UNCERTAIN = re.compile(
    r"\b(no|not|never|without|instead of|rather than|avoid\w*|rejected|unrelated)\b|n['’]t\b", re.I
)


def focused_probe(answer: str) -> str:
    if len(answer) > 1800 or len(answer.split()) < 5 or _UNCERTAIN.search(answer):
        return ""
    sentences = re.split(r"[.!?;\n]+", answer)
    matches = [
        question
        for subject, detail, answered, question in _FOCUS
        if not answered.search(answer)
        and any(subject.search(s) and detail.search(s) for s in sentences)
    ]
    return matches[0] if len(matches) == 1 else ""


def opening(role: str, topic: str, category: str) -> str:
    if category in {"behavioral", "hr", "managerial"}:
        return f"Which decision involving {topic} best illustrates how you would work as a {role}?"
    if category == "system_design":
        return f"For this {role} role, what constraints would shape your design for {topic}?"
    return f"As a {role}, how would you approach {topic} and check the result?"


# Probe the current task even when negation makes it unsafe to infer a claim
# from the reply. Never quote the candidate or assume a proposed action occurred.
_CONTEXT = [
    (
        r"\b(?:retry|retries|replay|duplicate|duplicating|upsert)\b",
        "What would happen if the action succeeded but the acknowledgement was lost?",
    ),
    (
        r"\b(?:schema|payload|contract|enum|older clients)\b",
        "What compatibility test would you add for the oldest supported client?",
    ),
    (
        r"\b(?:search results|requests?|stale results)\b.*\b(?:stale|out of order|interface)\b",
        "How would you check the case where the user clears the field mid-request?",
    ),
    (
        r"\b(?:invoice|ledger|settlement|bank statement|reconcil\w*)\b",
        "Which records would you compare if the totals agree but individual entries differ?",
    ),
    (
        r"\b(?:join|metric doubled|double count)\b",
        "What small example would expose a double count?",
    ),
    (
        r"\b(?:leakage|predictive|training data|prediction time)\b",
        "How would you verify that the inputs were available at decision time?",
    ),
    (
        r"\b(?:baseline|segment|subgroup)\b",
        "What if there are too few examples for a reliable comparison?",
    ),
    (
        r"\b(?:canary|rollback|deployment|incident)\b",
        "Which user-facing signal would tell you recovery is complete?",
    ),
    (
        r"\b(?:regression|coverage|defect|test first|testing)\b",
        "How would you prove the test could actually catch a failure?",
    ),
    (
        r"\b(?:cites?|citations?|passages?|retriev\w*|context window)\b",
        "What evidence would distinguish a missing source from an unsupported answer?",
    ),
    (
        r"\b(?:renewals?|cancel|adoption|escalates?)\b",
        "What would you commit to at the next customer check-in?",
    ),
    (
        r"\b(?:roadmap|feature|riskiest assumption)\b",
        "What evidence would make you stop investing in the idea?",
    ),
    (
        r"\b(?:revenue|forecast|demand)\b",
        "How would you rule out a temporary change in the customer mix?",
    ),
]


def context_probe(prompt: str, answer: str, asked: list[str]) -> str:
    task = prompt.rsplit("”", 1)[-1]
    if re.search(r"\b(don.t know|still learning|no idea|need a hint)\b", answer, re.I):
        hint = "What is one thing you could check before asking someone for help?"
        if hint not in asked:
            return hint
    for source in (task, "" if _UNCERTAIN.search(answer) else answer[:600]):
        for pattern, followup in _CONTEXT:
            if followup not in asked and re.search(pattern, source, re.I):
                return followup
    return ""


def stock_probe(answer: str, asked: list[str]) -> str:
    """A ready question for the subject an answer names, if it wasn't asked yet."""
    # The last two match "we" and any number, which says nothing about the subject.
    if _UNCERTAIN.search(answer):
        return ""
    for pattern, first, second in PROBES[:-2]:
        if pattern.search(answer[:1800]):
            for question in (first, second):
                if not any(question in prior for prior in asked):
                    return question
    return ""


def adaptive_question(
    req: SubmitTurnRequest, topic: str, probe: bool, *, neutral: bool = False
) -> str:
    answer = " ".join(req.candidate_answer.split())
    state = req.state
    asked = [turn.content for turn in state.turns if turn.role == "interviewer"]
    previous = state.current_competency or state.jd_analysis.job_title
    # Keep quotes short, remove links, addresses, markup and control characters.
    detail = " ".join(w for w in answer[:300].split() if "@" not in w and "://" not in w)
    detail = " ".join(re.findall(r"[\w+#%'-]+", detail[:180])[:12])
    if not probe:
        if topic.casefold() == "resolving disagreements":
            return (
                f"Suppose a colleague challenged your approach to {previous}. "
                "How would you resolve the disagreement?"
            )
        if topic.casefold() == "taking ownership":
            return (
                f"If your team’s decision backfired in this {state.jd_analysis.job_title} "
                "role, what would you take ownership of first?"
            )
        return f"How would you apply {topic} to the example you gave about {previous}?"
    if code := req.code_submission:
        if code.total_tests and code.passed_tests < code.total_tests:
            return "Which input would help you isolate the first failing case?"
        if re.search(r"\b(for|while)\b", code.code):
            return "What must stay true after each iteration of your loop?"
        return "Which edge case would you test first in this solution, and why?"
    if " · " in previous:
        previous = "this task"
    if neutral or _UNCERTAIN.search(answer):
        # A more specific probe was already ruled out. A looser keyword match
        # could turn a rejected approach into a claim the candidate made.
        alternatives = (
            f"What constraint matters most for {previous} in this situation?",
            f"How would you check your reasoning about {previous}?",
            f"What alternative would you consider for {previous}?",
        )
        for question in alternatives:
            if not any(question.casefold() in prior.casefold() for prior in asked):
                return question
        return f"What evidence could change your view on {previous}?"
    for pattern, first, second in PROBES:
        if pattern.search(answer[:1800]):
            for question in (first, second):
                if not any(question in prior for prior in asked):
                    return question
    if detail:
        return f"You mentioned “{detail}”. What trade-off mattered most in that decision?"
    return f"What specific decision would you make about {topic}, and why?"


def evidence_delta(req: SubmitTurnRequest) -> int:
    """Control probe difficulty without treating surface cues as a grade."""
    if code := req.code_submission:
        if code.total_tests:
            return 1 if code.passed_tests == code.total_tests else -1
        return 0
    answer = req.candidate_answer.casefold()
    if re.search(r"\b(?:not sure|no idea|don't know|need a hint)\b", answer):
        return -1
    explains = re.search(
        r"\b(?:because|instead of|trade.off|compared (?:to|with)|whereas)\b", answer
    )
    checks = re.search(
        r"\b(?:test\w*|measur\w*|verif\w*|validat\w*|recall|precision|benchmark\w*)\b", answer
    )
    return 1 if explains and checks else 0


def work_probe(answer: str, difficulty: str, topic: str, previous: list[str]) -> str:
    """Select an unanswered detail. All prompts are hypothetical."""
    if " · " in topic:
        # Compound coverage labels include a truncated assignment. Keep them
        # out of sentences spoken to candidates.
        topic = "this task"
    if difficulty == "foundational":
        simple = f"What is the first small step you would take to understand {topic}?"
        if simple not in previous:
            return simple
    # A rejected approach is not a claim that the candidate implemented it.
    # Fall back to a neutral probe or the configured live model on ambiguity.
    if len(answer) > 1800 or _UNCERTAIN.search(answer):
        return ""
    # Ambiguous words like "chunk" also occur in file transfer, scheduling
    # and data processing. Require some evidence of retrieval or documents.
    retrieval = re.search(
        r"\b(?:retriev\w*|embeddings?|section\w*|paragraph\w*|documents?|tokens?|rag|"
        r"chunks? size|text|vector search|passages?)\b",
        answer + " " + topic,
        re.I,
    )
    chunk_questions = (
        (
            (
                r"chunk(?:s|ed|ing)?|\d+[- ]tokens?",
                r"recall|experiment|compar\w*|benchmark\w*",
                "How would you test whether a different chunk size improves retrieval?",
            ),
            (
                r"chunk(?:s|ed|ing)?|token overlap",
                r"tables?|headings?",
                "How would you keep a table row linked to its headings across chunk boundaries?",
            ),
        )
        if retrieval
        else ()
    )
    for signal, covered, prompt in (
        *chunk_questions,
        (
            r"pinecone|pgvector|weaviate|vector (?:store|database)",
            r"alternatives?|compar\w*",
            "Which workload would make you switch to a different vector store?",
        ),
        (
            r"embeddings?|semantic search|vector (?:search|similarity|index)",
            r"keyword|hybrid|bm25",
            "What would you change if semantic search missed an exact product identifier?",
        ),
        (
            r"citations?|rag|retrieval.augmented generation",
            r"version\w*|stale",
            "How would you verify a citation after the underlying document changes?",
        ),
        (
            r"json|database schema|validation schema|output schema|structured output",
            r"missing|absent|null",
            "How would your schema distinguish a missing value from a value of zero?",
        ),
        (
            r"retry|retries|tool call\w*",
            r"idempoten\w*|duplicate",
            "What would prevent a repeated request from performing the action twice?",
        ),
        (
            r"row_number|partition by|order by|latest (?:row|record) per",
            r"ties?|secondary (?:key|sort)|tie.break|unique key",
            "How would you make the result deterministic when two rows share a sort key?",
        ),
        (
            r"(?:user|customer|client|account) (?:onboarding|renewals?|retention)|"
            r"onboard(?:ing)? (?:a |the )?(?:customers?|clients?|users?)",
            r"signals?|measur\w*|metrics?",
            "Which early signal would tell you that the customer still needs help?",
        ),
        (
            r"sales pipeline|deal stage|qualif(?:y|ying|ied) (?:a |the )?(?:prospects?|leads?)",
            r"disqualif|rule out|remove|reject",
            "What evidence would make you stop pursuing an otherwise promising opportunity?",
        ),
        (
            r"load test(?:s|ing)?|stress test(?:s|ing)?|concurrent users?|p99 latency",
            r"real(?:istic)? traffic|workload mix|production traffic|traffic mix",
            "How would you check whether the test reflects the mix of requests in production?",
        ),
        (
            r"test coverage|regression tests?|test cases?",
            r"risk|prioriti[sz]|highest impact",
            "If you could only run a tenth of those tests, how would you choose them?",
        ),
        (
            r"reconcil(?:ed|ing|e) (?:the )?(?:ledger|balances?|accounts?|invoices?|payments?)",
            r"offsetting|cancel out|compensating",
            "How would you detect two errors that cancel out in the final total?",
        ),
        (
            r"critical path|project dependencies|delivery milestones?",
            r"slack|buffer|float",
            "Which dependency could slip without moving the delivery date, and by how much?",
        ),
        (
            r"tolerance stack|manufacturing tolerances?|design margin",
            r"worst.case|extreme|limit condition",
            "How would you check that the design still works at the limits of the tolerances?",
        ),
        (
            r"interview(?:ed|ing)? (?:the |potential )?(?:customers?|users?|participants?)",
            r"bias|sample|underrepresented",
            "Which users might be missing from those interviews, and how would you reach them?",
        ),
    ):
        if (
            re.search(r"\b(?:" + signal + r")\b", answer, re.I)
            and not re.search(covered, answer, re.I)
            and prompt not in previous
        ):
            return prompt
    if difficulty in ("advanced", "staff"):
        harder = (
            f"Under what conditions would your approach to {topic} fail despite passing "
            f"your initial checks?"
        )
        if harder not in previous:
            return harder
    return ""
