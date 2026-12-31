"""Compare candidate selection on development data, without a language-model grader."""

import json
import statistics
import time
from contextlib import contextmanager
from unittest.mock import patch

from app.core.config import get_settings
from app.interview import topic_search
from app.interview.role_evidence import Evidence
from app.interview.situations import choices
from scripts.interview_ranker.coverage import coverage
from scripts.interview_ranker.dataset import DATA, catalog, digest


@contextmanager
def settings(active):
    cfg = get_settings()
    with (
        patch.object(cfg, "mocklith_topic_search", active),
        patch.object(cfg, "mocklith_topic_ranker", False),
    ):
        yield


def audit():
    roles, topics = catalog()
    table = topic_search.index()
    if not table or not topic_search.deployed_model():
        raise ValueError("Missing index or weights")
    variants = {}
    for name, active, teacher, ranker in [
        ("original", False, False, False),
        ("lexical_and_guards", True, False, False),
        ("without_semantic_table", True, False, True),
        ("without_learned_weights", True, True, False),
        ("combined", True, True, True),
    ]:
        with (
            settings(active),
            patch.object(
                topic_search, "index", return_value=table if teacher else (*table[:3], {})
            ),
            patch.object(
                topic_search,
                "deployed_model",
                return_value=topic_search.deployed_model() if ranker else {},
            ),
        ):
            result = coverage()
            stats = result["counts"]
            lengths = []
            for family, descriptions in topics.values():
                role, task = roles[family][-1], descriptions[-1]
                evidence = Evidence(role, [task], [], [], False)
                lengths.append(len({label for label, *_ in choices(task, evidence)}))
            variants[name] = {
                "duties": stats["duties"],
                "offered": stats["eligible"],
                "top_one": stats["first_default"],
                "total_offered": sum(lengths),
                "mean_topics": round(statistics.mean(lengths), 2),
            }
    # Warm candidate generation on one focal duty plus surrounding tasks. No mocking.
    examples = [
        (duties[-1], Evidence(roles[family][-1], [duties[-1]], [], [], False))
        for family, duties in topics.values()
    ]
    latency = {}
    for active in (False, True):
        with settings(active):
            durations = []
            for duty, evidence in examples * 10:
                start = time.perf_counter_ns()
                list(choices(duty, evidence))
                durations.append((time.perf_counter_ns() - start) / 1e6)
            latency["combined" if active else "original"] = {
                "calls": len(durations),
                "median_ms": round(statistics.median(durations), 3),
                "p95_ms": round(statistics.quantiles(durations, n=100)[94], 3),
            }
    return {
        "variants": variants,
        "warm_candidate_latency": latency,
        "index_bytes": topic_search.INDEX.stat().st_size,
        "index_sha256": digest(topic_search.INDEX),
    }


if __name__ == "__main__":
    report = json.dumps(audit(), indent=2)
    DATA.mkdir(exist_ok=True)
    (DATA / "retrieval.json").write_text(report + "\n")
    print(report)
