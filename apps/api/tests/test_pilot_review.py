import json
from types import SimpleNamespace

import pytest

from app.evaluation import compact
from app.interview.adaptive import context_probe
from app.routers import coach
from scripts import pilot_review as kit
from scripts.pilot_grading import reviews


def record(i):
    return dict(
        candidate_id=f"c{i}",
        consent=True,
        role="QA",
        skill="testing",
        question=f"Case {i}?",
        answer="</script><script>private</script>",
        score=90,
    )


def test_enrolment_and_consent(tmp_path):
    kit.create(tmp_path)
    codes = kit.read(tmp_path / "private" / "enrolment.json")
    assert len(codes) == 5 and kit.collect(tmp_path)[0]["useful_pct"] is None
    for i, token in enumerate(codes):
        row = dict(
            token=token,
            kind="pilot",
            device="Phone",
            comment="A specific example.",
            consent=True,
            completed=True,
            useful=i < 4,
            returned=i < 3,
            learned=True,
            wait="Nowhere",
        )
        if i == 2:
            row["example"] = record(i)
        kit.save(tmp_path / "returns" / f"{i}.json", row)
    counts, samples = kit.collect(tmp_path)
    assert counts["useful_pct"] == 80 and counts["pilot_signal"]
    assert len(samples) == 1 and "score" not in samples[0]
    kit.save(tmp_path / "returns" / "repeat.json", row)
    with pytest.raises(ValueError):
        kit.collect(tmp_path)


@pytest.mark.parametrize("bad", ["repeat", "consent", "prompt"])
def test_require_independent_consented_examples(tmp_path, bad):
    a, b = record(1), record(2)
    if bad == "repeat":
        b["candidate_id"] = " C1 "
    if bad == "consent":
        b["consent"] = "yes"
    if bad == "prompt":
        b["question"] = "Case 1?"
    with pytest.raises(ValueError):
        kit.prepare(tmp_path, [a, b])


def reply(root, slot, reviewer):
    record = kit.read(root / "private" / (slot + ".json"))
    votes = [
        {
            "id": idx,
            "pass": not (i == "1" and slot == "B"),
            "direct": True,
            "reason": "Specific action",
        }
        for idx, i in record["mapping"].items()
    ]
    target = root / (slot + reviewer + ".json")
    kit.save(
        target,
        dict(
            kind="review", reviewer=reviewer, independent=True, token=record["token"], votes=votes
        ),
    )
    return target


def test_blind_review_and_tiebreak(tmp_path):
    kit.prepare(tmp_path, [record(1), record(2)])
    page = (tmp_path / "review-A.html").read_text()
    assert "</script><script>private" not in page and "candidate_id" not in page
    data = json.loads(page.split('id="data">')[1].split("</script>")[0])
    assert all(set(i) == {"id", *kit.FIELDS} for i in data["items"])
    a = reply(tmp_path, "A", "one")
    b = reply(tmp_path, "B", "two")
    with pytest.raises(ValueError):
        kit.reconcile(tmp_path, [a, reply(tmp_path, "B", "ONE")])
    with pytest.raises(ValueError):
        kit.reconcile(tmp_path, [b, a])
    assert kit.reconcile(tmp_path, [a, b]) == dict(adjudication_required=1)
    assert len(kit.read(tmp_path / "private" / "C.json")["mapping"]) == 1
    with pytest.raises(ValueError):
        kit.reconcile(tmp_path, [a, b, reply(tmp_path, "C", "two")])
    kit.reconcile(tmp_path, [a, b, reply(tmp_path, "C", "three")])
    rows = list(reviews(tmp_path / "private" / "reviews.jsonl"))
    assert len(rows) == 2 and rows[1]["dispute"] and rows[1]["expected"]


def test_rehearsal_cannot_create_grading_evidence(tmp_path):
    kit.prepare(tmp_path, [record(1)], True)
    kit.reconcile(tmp_path, [reply(tmp_path, "A", "a"), reply(tmp_path, "B", "b")])
    assert not (tmp_path / "private" / "reviews.jsonl").exists()


async def test_session_batch_and_skips(monkeypatch):
    calls = []

    async def fake(schema, operation, instructions, data, tokens):
        calls.append(data)
        return schema(ratings=["wrong", "good"]), SimpleNamespace()

    monkeypatch.setattr(compact, "generate", fake)
    pairs = [
        (SimpleNamespace(content="Question", competency="SQL"), SimpleNamespace(skipped=not a), a)
        for a in ["Wrong", "", "Correct"]
    ]
    result, meta = await compact.grade_pairs("Analyst", pairs, batch=True)
    assert len(calls) == meta.attempts == 1
    assert [r.question_id for r in result.question_evaluations] == ["Q1", "Q3"]
    assert [r.score for r in result.question_evaluations] == [20, 75]
    assert calls[0]["pairs"] == [["Question", "Wrong"], ["Question", "Correct"]]


@pytest.mark.parametrize("labels", [[], ["wrong"], ["good", "wrong", "good"], ["unknown", "wrong"]])
def test_grader_requires_one_valid_band_each(labels):
    with pytest.raises(ValueError):
        compact.batch_schema(2)(ratings=labels)


async def test_lesson_abstention_does_not_discard_real_explanation(monkeypatch):
    async def fake(*args):
        return coach.PracticeScores(understanding=3, reasoning=3, clarity=4), None

    monkeypatch.setattr(coach, "generate", fake)
    e = coach.LessonAnswer(
        subject="SQL",
        title="Join",
        lesson="Join",
        question="When?",
        expected="Keep all rows with a left join",
        answer="I don't know.",
    )
    assert (await coach.compact_assessment(e)).scores.clarity == 0
    e.answer = "I don't know the syntax but a left join keeps unmatched rows."
    result = await coach.compact_assessment(e)
    assert result.scores.understanding == 3 and result.example == e.expected


def test_neutral_followup_uses_current_task():
    probe = context_probe("Revenue is below forecast.", "A phased rollout could help.", [])
    assert "customer mix" in probe
    assert not context_probe("Revenue is below forecast.", "No comment.", [probe])
    assert not context_probe("Inventory?", "I would not use a canary.", [])


def test_roles_do_not_inherit_interview_process_or_product_users():
    import re

    from app.interview.role_evidence import Evidence
    from app.interview.situations import applicable

    sales = Evidence("Sales Director", [], [], [], False)
    assert not applicable("Hiring", "Sell to recruiters and their candidates", sales)
    assert applicable("Hiring", "Interview candidates for the field team", sales)
    pattern = re.compile("system design|backend", re.I)
    engineer = Evidence(
        "Electrical Engineer", ["Review power system design"], ["System design"], [], False
    )
    assert engineer.supports("Production systems", pattern) == ([], False)
    engineer.duties[:] = ["Implement backend services for a power monitor"]
    assert engineer.supports("Production systems", pattern)[0] == engineer.duties
    engineer.duties[:] = ["Use AI agents to speed up schematic layout"]
    assert engineer.supports("Agents and tool use", re.compile("agents")) == ([], False)
    engineer.duties[:] = ["Build AI agents for troubleshooting"]
    assert engineer.supports("Agents and tool use", re.compile("agents"))[0] == engineer.duties
