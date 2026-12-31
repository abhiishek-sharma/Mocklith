"""Synthetic split integrity, quantized inference and bounded planner changes."""

import gzip
import json

import pytest

from app.core.config import get_settings
from app.interview import outline, topic_ranker
from app.interview.role_evidence import Evidence
from app.interview.situations import CASES, SCENARIOS
from scripts.interview_ranker.dataset import catalog, examples, generate
from scripts.interview_ranker.evaluate import evaluate
from scripts.interview_ranker.train import fit, read


def test_catalog_split_and_determinism():
    roles, topics = catalog()
    train = examples(roles, topics, True, 1200)
    test = examples(roles, topics, False)
    assert train == examples(roles, topics, True, 1200)
    assert len(train) == len(set(train)) == 1200
    assert {r[3] for r in train} == set(topics)
    assert all(a != b for *_, a, b in train)
    assert all(topics[a][0] == topics[b][0] for *_, a, b in test)
    assert {s for r in train for s in r[:3]}.isdisjoint({s for r in test for s in r[:3]})


def test_round_trip_and_tamper_detection(tmp_path):
    generate(tmp_path, 2000)
    path = tmp_path / "model.gz"
    summary = fit(tmp_path, path)
    assert summary["updates"] == 2000
    report = evaluate(tmp_path, path)
    assert report["model_sha256"] == summary["sha256"]
    assert report["trained"]["pairs"] > report["trained"]["inputs"] > 0
    (tmp_path / "train.csv.gz").write_bytes(b"bad")
    with pytest.raises(ValueError, match="integrity"):
        list(read(tmp_path, "train"))


def test_shipped_model_matches_planner_topics():
    assert set(topic_ranker.load_model(topic_ranker.ARTIFACT)) == {
        s.skill for s in (*SCENARIOS, *CASES)
    }
    with gzip.open(topic_ranker.ARTIFACT, "rt") as f:
        assert json.load(f)["examples"] == 1_000_000


@pytest.mark.parametrize(
    "role, duty, answer, rivals",
    [
        (
            "QA Engineer",
            "Prevent flaky tests caused by shared state across browser runs",
            "Test automation",
            ["Load testing", "Traceability"],
        ),
        (
            "Sales Lead",
            "Offer tiered discounts while protecting gross margins",
            "Negotiation",
            ["Forecasting", "Customer adoption"],
        ),
        (
            "Data Scientist",
            "Check for leakage from target labels in training features",
            "Model validation",
            ["Model evaluation", "Data integrity"],
        ),
    ],
)
def test_ranker_only_returns_eligible_topics(role, duty, answer, rivals):
    allowed = {answer, *rivals}
    result = topic_ranker.rank_topics(role, [duty], 0, allowed)
    assert set(result) == allowed
    assert max(result, key=result.get) == answer
    assert not topic_ranker.rank_topics(role, [duty], 0, {answer})
    assert not topic_ranker.rank_topics(role, [duty], 0, {answer, "New topic"})


@pytest.mark.parametrize(
    "payload",
    [
        b"not gzip",
        gzip.compress(b"[]"),
        gzip.compress(b'{"version":1,"scale":1000,"weights":{"x":{"y":"nan"}}}'),
        None,
    ],
)
def test_unusable_model_preserves_fallback(monkeypatch, tmp_path, payload):
    path = tmp_path / "broken.gz"
    if payload is not None:
        path.write_bytes(payload)
    monkeypatch.setattr(topic_ranker, "ARTIFACT", path)
    topic_ranker.deployed_model.cache_clear()
    try:
        assert not topic_ranker.rank_topics("QA", ["test"], 0, {"Traceability", "Test design"})
    finally:
        topic_ranker.deployed_model.cache_clear()


def test_planner_switch_reorders_supported_ties_only(monkeypatch):
    duties = ["Negotiate pricing concessions for longer commitments"]
    evidence = Evidence("Account executive", duties, [], [], False)
    candidates = [
        ("Discovery", "First?", 2),
        ("Negotiation", "Second?", 2),
    ]
    monkeypatch.setattr(outline, "task_choices", lambda *_: candidates)
    settings = get_settings()
    monkeypatch.setattr(settings, "mocklith_topic_ranker", False)
    before = outline._work_items(duties, 1, "mixed", evidence)
    assert before[0][1].endswith("First?")
    monkeypatch.setattr(settings, "mocklith_topic_ranker", True)
    after = outline._work_items(duties, 1, "mixed", evidence)
    assert after[0][1].endswith("Second?")
    candidates[1] = ("Negotiation", "Second?", 1)
    assert outline._work_items(duties, 1, "mixed", evidence) == before
