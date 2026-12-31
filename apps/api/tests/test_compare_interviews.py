"""Checks of the paired protocol need no private descriptions or inference."""

import json

import pytest

from scripts import compare_interviews as pair
from scripts import review_interviews as review


def make_run(folder, rows, model, direct):
    folder.mkdir()
    batch = []
    for row in rows:
        questions = [f"Prompt {direct}-{i}" for i in range(15)]
        batch.append(dict(row, questions=questions))
        doc = dict(
            batch[-1],
            model=model,
            grades=["D"] * direct + ["G"] * (15 - direct),
            controls=["G", "X"],
            cache_id=review.cache_id(row, questions, model),
        )
        (folder / (row["key"] + ".json")).write_text(json.dumps(doc))
    (folder / "batch.json").write_text(json.dumps(batch))


@pytest.fixture
def paired(tmp_path, monkeypatch):
    rows = [
        dict(
            key="job",
            employer="employer",
            group="software",
            title="Developer",
            description="Develop tools",
        )
    ]
    make_run(tmp_path / "before", rows, "fixed", 10)
    make_run(tmp_path / "after", rows, "fixed", 13)
    monkeypatch.setattr(pair, "fresh", lambda db, cohort=1: rows)
    monkeypatch.setattr(
        review, "generate", lambda rs: [(rs[0], [f"Prompt 13-{i}" for i in range(15)])]
    )
    return tmp_path


def test_delta_whole_employer_and_blinding(paired):
    report = pair.summary(paired, blind=True)
    assert report["paired"]["direct_rate_delta"] == pytest.approx(0.2)
    assert report["paired"]["employer_bootstrap_95"] == [0.2, 0.2]
    assert report["paired"]["improved"] == 1
    assert report["after"]["controls_correct"] == 2
    packet = json.loads((paired / "blind/review-a.jsonl").read_text())
    assert len(packet["items"]) == 30
    assert all(
        set(q) == {"id", "question", "label", "reason"} and not q["label"] for q in packet["items"]
    )


@pytest.mark.parametrize(
    "field,value",
    [
        ("grades", ["D"] * 14),
        ("controls", ["X", "?"]),
        ("cache_id", "obsolete"),
        ("questions", ["Other question"] * 15),
        ("description", "Wrong job"),
    ],
)
def test_reject_corrupt_results(paired, field, value):
    file = paired / "before/job.json"
    record = json.loads(file.read_text())
    record[field] = value
    file.write_text(json.dumps(record))
    with pytest.raises(ValueError):
        pair.summary(paired)


def test_reject_incomplete_or_drifted_run(paired, monkeypatch):
    monkeypatch.setattr(review, "generate", lambda rows: [(rows[0], ["Different"] * 15)])
    with pytest.raises(ValueError, match="planner changed"):
        pair.summary(paired)
    with pytest.raises(ValueError, match="all paired"):
        pair.checked(paired / "after", [{"key": "missing"}])


def test_cannot_mix_reviewers_even_if_both_cached_independently(paired):
    file = paired / "before/job.json"
    doc = json.loads(file.read_text())
    doc["model"] = "different"
    doc["cache_id"] = review.cache_id(doc, doc["questions"], doc["model"])
    file.write_text(json.dumps(doc))
    with pytest.raises(ValueError, match="identical model"):
        pair.summary(paired)


def test_new_measurement_does_not_replace_pre_review_scores(paired, monkeypatch):
    make_run(paired / "recheck", pair.fresh(None), "fixed", 12)
    monkeypatch.setattr(
        review, "generate", lambda rs: [(rs[0], [f"Prompt 12-{i}" for i in range(15)])]
    )
    report = pair.summary(paired, recheck=True)
    assert report["after"]["overall"]["D"] == 13
    assert report["post_review_recheck"]["plans_changed"] == 1
    assert report["post_review_recheck"]["results"]["overall"]["D"] == 12


def test_second_cohort_excludes_earlier_titles_and_near_duplicates(tmp_path, monkeypatch):
    import sqlite3

    # A small single-family archive isolates the sampler. The near copy has a
    # new title and employer, so a title-only check would let it through.
    monkeypatch.setattr(review, "FAMILIES", {"software": r"Developer"})
    monkeypatch.setattr(review, "select", lambda _: [])
    db = tmp_path / "archive.sqlite"

    def description(word):
        return (
            f"Practice the {word} assignment with the {word} team and check {word} results. " * 20
        )

    with sqlite3.connect(db) as conn:
        conn.execute("create table corpus(hash text, employer text, title text, description text)")
        for i, word in enumerate(
            [
                "baking",
                "weaving",
                "lending",
                "collecting",
                "copying",
                "freight",
                "shipping",
                "tracing",
                "mapping",
                "hosting",
            ]
        ):
            text = description(word)
            if i == 4:
                text = description("baking") + " Updated wording."
            title = "Developer " + ("weaving" if i == 5 else word)
            conn.execute("insert into corpus values(?,?,?,?)", (str(i), word, title, text))
    assert [row["key"] for row in pair.fresh(db)] == list("0123")
    assert [row["key"] for row in pair.fresh(db, 2)] == list("6789")


def test_reviewer_diagnostic_requires_same_job_and_unique_question():
    a = dict(key="a", questions=["Check this", "One", "One", "New"], grades=list("DGGX"))
    b = dict(key="a", questions=["One", "Check\nthis", "Old", "Other"], grades=list("XGGD"))
    assert pair.repeated_labels([a], [b]) == {"count": 1, "different": 1, "transitions": {"DG": 1}}
    with pytest.raises(ValueError, match="posting order"):
        pair.repeated_labels([a], [dict(b, key="b")])
