"""Exercise the compact branch without requesting inference or saving candidate data."""

import json
from types import SimpleNamespace

import pytest

from app.analysis.resume_review import ResumeReviewRequest, review_resume
from app.analysis.schemas import AnalyzeJDRequest, AnalyzeProfileRequest
from app.analysis.service import analyze_job_description, build_candidate_profile
from app.core.config import get_settings
from app.evaluation.compact import grade_pairs
from app.providers import adapters, compact
from app.providers.errors import ProviderError


@pytest.fixture
def responses(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "mocklith_compact_inference", True)
    queue = []

    async def fake_post(config, url, headers, body, timeout):
        assert config.compact and not config.live
        target = (
            settings.mocklith_interview_model
            if body["format"]["title"] == "Mark"
            else settings.mocklith_live_model
        )
        assert body["model"] == target
        assert body["options"]["num_ctx"] == 2048
        assert "stop" not in body["options"]
        assert body["format"]["type"] == "object"
        assert url.endswith("/api/chat")
        return {"message": {"content": json.dumps(queue.pop(0))}}

    monkeypatch.setattr(adapters, "_post_json", fake_post)
    return queue


async def test_grounded_requirements(responses):
    responses.append(
        dict(
            title="Senior Developer",
            company="Fake",
            duties=["Hiring"],
            skills=["Java", "JavaScript", "Postgres", "Go", "Rust"],
        )
    )
    req = AnalyzeJDRequest(
        jd_text="Senior Developer. JavaScript required. Postgres preferred. Go is not required.",
        provider_configs=[],
    )
    result = (await analyze_job_description(req)).analysis
    assert result.company_context == ""
    assert result.seniority == "Senior"
    assert result.responsibilities == []
    assert [x.text for x in result.required_skills] == ["JavaScript"]
    assert [x.text for x in result.preferred_skills] == ["Postgres"]


async def test_profile_no_cross_employer_or_invented_projects(responses):
    assert (await build_candidate_profile(AnalyzeProfileRequest(skipped=True))).meta is None
    responses.append(
        dict(
            title="Data Analyst",
            employer="Other",
            skills=["Excel", "Python"],
            projects=["Built reports"],
            highlights=["Built reports"],
        )
    )
    req = AnalyzeProfileRequest(
        raw_text="Data Analyst at First. Built reports in Excel.\nIntern at Other.",
        manual_skills=["SQL"],
    )
    result = (await build_candidate_profile(req)).profile
    assert result.skills == ["SQL", "Excel"]
    assert not result.projects
    assert not result.experiences[0].company


async def test_resume_lines_are_anchored_and_export_is_original(responses):
    text = "Jane Smith\nExperience\nLed reporting for 12 teams using SQL.\nSkills\nSQL"
    req = ResumeReviewRequest(resume_text=text, job_description="Reports", provider_configs=[])
    responses.append(dict(line=1, section="Experience", focus="method"))
    result = await review_resume(req)
    assert result["edits"][0].source_excerpt in text
    assert "Led reporting for 12 teams using SQL." in result["latex"]
    assert result["edits"][0].change not in result["latex"]
    assert not result["unsupported_figures"]
    responses.append(dict(line=80, section="Experience", focus="method"))
    with pytest.raises(ProviderError):
        await review_resume(req)


async def test_score_mapping_and_skip_alignment(responses):
    q = SimpleNamespace(competency="Discovery", content="How did you learn about the issue?")
    answers = ["I interviewed the user.", "", "I tried."]
    pairs = [(q, SimpleNamespace(skipped=not text), text) for text in answers]
    responses.extend(
        [
            dict(quality="good", next_step="What changed?"),
            dict(quality="partial", next_step="What did you try?"),
        ]
    )
    output, meta = await grade_pairs("Product Manager", pairs)
    assert meta.attempts == 2
    assert [r.question_id for r in output.question_evaluations] == ["Q1", "Q3"]
    assert output.competency_scores[0].score == round((75 + 50) / 2)
    assert answers[0] in output.question_evaluations[0].ideal_answer


async def test_invalid_output_releases_lane(responses):
    import asyncio

    responses.append({"title": "Bad"})
    with pytest.raises(ProviderError):
        await analyze_job_description(
            AnalyzeJDRequest(jd_text="Developer needed at Example", provider_configs=[])
        )
    assert compact._lane(asyncio.get_running_loop()).admitted == 0


async def test_model_queue_prioritizes_warm_model_with_starvation_bound():
    import asyncio

    lane = compact._Lane()
    order = []

    async def run(model):
        async with lane.acquire(model):
            order.append(model)

    async with lane.acquire("live"):
        tasks = [asyncio.create_task(run(m)) for m in ["grade"] + ["live"] * 8]
        await asyncio.sleep(0)
    await asyncio.gather(*tasks)
    assert order == ["live"] * 5 + ["grade"] + ["live"] * 3
    assert not lane.waiting and not lane.active


async def test_cancelled_review_does_not_own_the_model():
    import asyncio

    lane = compact._Lane()
    async with lane.acquire("live"):

        async def wait_for_grade():
            async with lane.acquire("grade"):
                pytest.fail("cancelled request ran")

        waiter = asyncio.create_task(wait_for_grade())
        await asyncio.sleep(0)
        waiter.cancel()
        with pytest.raises(asyncio.CancelledError):
            await waiter
        assert not lane.waiting
    async with lane.acquire("grade"):
        assert lane.active


async def test_dedicated_grader_does_not_wait_for_extracts(monkeypatch):
    import asyncio

    from app.evaluation.compact import Mark

    settings = get_settings()
    monkeypatch.setattr(settings, "mocklith_grading_url", "http://grade.internal:11434/v1/")

    async def post(config, url, headers, body, timeout):
        assert url == "http://grade.internal:11434/api/chat"
        assert body["model"] == settings.mocklith_interview_model
        return {"message": {"content": json.dumps(dict(quality="partial", next_step="Why?"))}}

    monkeypatch.setattr(adapters, "_post_json", post)
    async with compact._lane(asyncio.get_running_loop()).acquire("live"):
        async with asyncio.timeout(1):
            mark, _ = await compact.generate(Mark, "final_evaluation_report", "Grade", {})
    assert mark.quality == "partial"
    monkeypatch.setattr(settings, "mocklith_grading_url", "http://name@grade.internal")
    with pytest.raises(ProviderError):
        await compact.generate(Mark, "final_evaluation_report", "Grade", {})
