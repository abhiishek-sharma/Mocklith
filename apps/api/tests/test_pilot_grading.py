import json

import pytest

from scripts.pilot_grading import audit, reviews


def example(expected, passed):
    return dict(expected=expected, passed=passed, dispute=False)


def test_audit_counts_errors_and_rejects_easy_proxies():
    rows = [example(True, True), example(False, False)] * 100
    assert audit(rows, True)["overall"]["meets_grading_floor"]
    assert not audit(rows, False)["overall"]["meets_grading_floor"]
    assert not audit(rows[:40], True)["overall"]["meets_grading_floor"]
    # Total accuracy can mask a failure to recognize a weak answer.
    rows = [example(True, True)] * 1000 + [example(False, True)] * 100 + [example(False, None)]
    report = audit(rows, True)["overall"]
    assert report["accuracy"] > 0.90 and not report["meets_grading_floor"]
    assert report["false_pass"] == 100 and report["errors"] == 1


def test_blind_labels_require_independent_reviewers_and_dispute_resolution(tmp_path):
    row = dict(
        role="Dev",
        skill="Design",
        question="How?",
        answer="Cache",
        candidate_id="a",
        reviewer_a="one",
        reviewer_b="two",
        pass_a=True,
        pass_b=False,
    )
    path = tmp_path / "audit.jsonl"
    path.write_text(json.dumps(row))
    with pytest.raises(ValueError, match="Adjudicate"):
        list(reviews(path))
    row["adjudicated_pass"] = False
    path.write_text(json.dumps(row))
    assert not list(reviews(path))[0]["expected"]
    path.write_text((json.dumps(row) + "\n") * 2)
    with pytest.raises(ValueError, match="independent answer"):
        list(reviews(path))
    row["reviewer_b"] = "One "
    path.write_text(json.dumps(row))
    with pytest.raises(ValueError, match="independent reviewers"):
        list(reviews(path))
