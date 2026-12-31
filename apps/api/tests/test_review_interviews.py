"""Exercise the review protocol without any private descriptions or model access."""

import json

import httpx
import pytest

from scripts import review_interviews as review


def test_blind_judge_restores_order_and_detects_invalid_output():
    row = {"title": "Test role", "description": "Job description", "key": "job"}
    prompts = [f"Question {i}" for i in range(15)]
    expected = {p: "DGX"[i % 3] for i, p in enumerate(prompts)}
    expected.update({q: label for label, q in review.CONTROL})

    def respond(request):
        body = json.loads(request.content)
        batch = json.loads(body["messages"][-1]["content"])
        assert set(batch) == {"title", "posting", "questions"}
        assert batch["questions"][:15] != prompts
        return httpx.Response(
            200,
            json={
                "prompt_eval_count": 900,
                "message": {"content": json.dumps([expected[q] for q in batch["questions"]])},
            },
        )

    with httpx.Client(transport=httpx.MockTransport(respond), base_url="http://localhost") as c:
        assert review.judge(c, row, prompts) == list(expected.values())
    with (
        httpx.Client(
            transport=httpx.MockTransport(
                lambda _: httpx.Response(
                    200, json={"prompt_eval_count": 1000, "message": {"content": '["D"]'}}
                )
            ),
            base_url="http://localhost",
        ) as c,
        pytest.raises(ValueError, match="Invalid verdict"),
    ):
        review.judge(c, row, prompts)


def test_incomplete_sample_is_not_scored(tmp_path, monkeypatch):
    monkeypatch.setattr(review, "select", lambda _: [{"key": "missing", "phase": "test"}])
    with pytest.raises(ValueError, match="Require all"):
        review.checked_batch(tmp_path)


def test_blind_packets_hide_scores_and_keep_the_same_questions(tmp_path):
    data = [
        {
            "key": "k",
            "title": "role",
            "description": "duties",
            "questions": [f"Question {n}" for n in range(15)],
            "grades": ["D"] * 15,
            "controls": ["X", "X"],
            "model": "test-model",
        }
    ]
    review.export_blind(data, tmp_path)

    def read(name):
        packet = json.loads((tmp_path / name).read_text())
        assert set(packet) == {"title", "description", "items"}
        assert all(not item["label"] and not item["reason"] for item in packet["items"])
        return {q["id"]: q["question"] for q in packet["items"]}

    first, second = read("review-a.jsonl"), read("review-b.jsonl")
    assert first == second
    assert len(first) == 15
    assert list(first) != list(second)
