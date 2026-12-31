"""Exercise the planner on new wording, unrelated jobs, unavailable data and peers."""

import gzip
import json

import pytest

from app.core.config import get_settings
from app.interview import topic_search
from app.interview.outline import _work_items
from app.interview.role_evidence import Evidence, owned_text
from app.interview.situations import CASES, SCENARIOS, choices
from app.interview.work_samples import samples
from scripts.interview_ranker.dataset import catalog


@pytest.fixture(autouse=True)
def enable_search(monkeypatch):
    monkeypatch.setattr(get_settings(), "mocklith_topic_search", True)
    monkeypatch.setattr(get_settings(), "mocklith_topic_ranker", False)


def offered(role, duty):
    evidence = Evidence(role, [duty], [], [], False)
    return {t for t, *_ in [*choices(duty, evidence), *samples(duty, evidence)]}


def test_index_has_training_phrases_only():
    with gzip.open(topic_search.INDEX, "rt") as fp:
        data = json.load(fp)
    _, topics = catalog()
    assert set(data["topics"]) == {s.skill for s in (*CASES, *SCENARIOS)}
    assert list(data["topics"]) == list(topics)
    for key, (family, duties) in topics.items():
        assert data["topics"][key] == [family, duties[:-1]]
    assert data["related"]


@pytest.mark.parametrize(
    "role,task,expected",
    [
        (
            "Data scientist",
            "Quantify prediction drift on the latest live traffic",
            "Model evaluation",
        ),
        ("SRE", "Protect downstream dependencies from retry cascades", "Service reliability"),
        (
            "Account director",
            "Improve the quality of referrals from channel partners",
            "Partnership development",
        ),
        (
            "Engineering manager",
            "Mentor junior colleagues through regular reviews",
            "Team development",
        ),
        ("QA engineer", "Investigate flaky regression suites in CI", "Test automation"),
    ],
)
def test_recovers_work(role, task, expected):
    assert expected in offered(role, task)


@pytest.mark.parametrize(
    "role,task,bad",
    [
        ("Civil designer", "Prepare coordinated structural models with Revit", "Model evaluation"),
        ("Recruiter", "Hire application developers to implement API integrations", "API contracts"),
        (
            "Technical writer",
            "Create documentation on release pipelines and database schemas",
            "Data modelling",
        ),
        ("Sales executive", "Demonstrate how our customers deploy ML models", "Model deployment"),
        ("Training manager", "Teach engineers how to build AI agents", "AI integration"),
        (
            "Financial analyst",
            "Estimate profitability from current revenue trends",
            "Model validation",
        ),
        ("Electrical engineer", "Review service schematics and design changes", "Data modelling"),
        ("QA tester", "Check Kubernetes performance through load tests", "Cloud delivery"),
        ("Cyber security analyst", "Report on threat detection coverage", "Security review"),
        (
            "Backend developer",
            "Protect downstream dependencies from retry cascades",
            "Project delivery",
        ),
        ("Account director", "Improve employee retention with HR", "Retention"),
        ("Data engineer", "Coordinate with frontend developers on styling", "Software design"),
    ],
)
def test_cross_domain_guards(role, task, bad):
    assert bad not in offered(role, task)


def test_no_title_only_evidence_or_negative_ownership():
    assert not topic_search.retrieve("Enterprise sales manager", "Work closely with our team")
    assert "deploy" not in owned_text("Do not deploy services, but monitor prediction drift")
    assert "prediction drift" in owned_text("Do not deploy services, but monitor prediction drift")
    assert "build" in owned_text("Not only build but maintain services")
    assert not offered("Platform developer", "No ownership of production deployments")


def test_matching_does_not_displace_a_later_assignment():
    duties = ["Optimize service latency", "Review pull requests for code quality"]
    e = Evidence("Backend engineer", duties, [], [], False)
    result = _work_items(duties, 2, "mixed", e)
    assert all(any(duty in q for _, q in result) for duty in duties)


@pytest.mark.parametrize("payload", [b"bad", gzip.compress(b"{}"), None])
def test_bad_index_preserves_regex_selection(tmp_path, monkeypatch, payload):
    path = tmp_path / "index.gz"
    if payload is not None:
        path.write_bytes(payload)
    monkeypatch.setattr(topic_search, "INDEX", path)
    topic_search.index.cache_clear()
    try:
        assert not topic_search.retrieve("Sales", "Outbound calls to prospects")
        assert "Discovery" in offered("Account Executive", "Conduct discovery calls with buyers.")
    finally:
        topic_search.index.cache_clear()
