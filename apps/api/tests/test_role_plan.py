"""Hosted interview contract, including jobs outside the specialist question set."""

from datetime import UTC, datetime, timedelta

import pytest

from app.interview.engine import start_interview, submit_candidate_turn
from app.interview.outline import build_plan
from app.interview.schemas import (
    CreatePlanRequest,
    InterviewStatePayload,
    StartInterviewRequest,
    SubmitTurnRequest,
)
from app.providers.errors import ProviderError

AI = [
    "Build product features with LLMs, RAG, embeddings, prompts and tool-using agents.",
    "Evaluate model output and improve source-cited answers for insurance teams.",
    "Build backend services and data pipelines.",
    "Collaborate with product, sales and customer success.",
]
JOBS = [
    ("Software Engineer", AI),
    ("Frontend Developer", ["Build accessible React interfaces.", "Test accessibility."]),
    ("Customer Success Manager", ["Manage customer onboarding.", "Handle renewals."]),
    ("Museum Curator", ["Inspect rare manuscripts.", "Coordinate exhibitions with lenders."]),
    ("Operations Coordinator", ["Schedule deliveries for shops.", "Reconcile freight invoices."]),
    ("Data Analyst", ["Maintain sales dashboards.", "Write SQL for reporting."]),
    ("QA Engineer", ["Create regression tests.", "Develop test automation in Playwright."]),
    ("Piano Technician", ["Regulate the action of grand pianos.", "Tune instruments by ear."]),
    ("Editor", ["Review incoming fiction submissions.", "Negotiate publication rights."]),
    (
        "Product Designer",
        ["Interview first-time users.", "Build prototypes for usability studies."],
    ),
]


def request(role, duties, minutes=60, kind="mixed"):
    return CreatePlanRequest(
        jd_analysis=dict(
            job_title=role,
            role_type=role,
            seniority="unspecified",
            technical_competencies=["Python", "TypeScript", "SQL"] if duties == AI else [],
            responsibilities=duties,
            raw_summary="",
        ),
        interview_type=kind,
        candidate_profile=dict(skipped=True),
        provider_configs=[],
        duration_minutes=minutes,
        instant_opening=True,
    )


async def begin(req):
    state = InterviewStatePayload(
        id="synthetic",
        title="practice",
        status="ready",
        jd_analysis=req.jd_analysis,
        candidate_profile=req.candidate_profile,
        interview_plan=build_plan(req),
    )
    return (await start_interview(StartInterviewRequest(state=state, provider_configs=[]))).state


async def answer(state, text=""):
    return await submit_candidate_turn(
        SubmitTurnRequest(
            state=state, provider_configs=[], candidate_answer=text, skip_question=not text
        )
    )


@pytest.mark.parametrize("role,duties", JOBS)
@pytest.mark.parametrize("minutes,count", [(15, 4), (30, 8), (60, 15), (90, 21)])
async def test_each_slot_once_even_after_skips(role, duties, minutes, count):
    state = await begin(request(role, duties, minutes))
    stages = state.interview_plan.stages
    assert sum(s.estimated_minutes for s in stages) == minutes
    labels = [name for stage in stages for name in stage.competencies]
    assert len(set(labels)) == len(labels) == count
    asked = []
    for label in labels:
        assert state.current_competency == label
        asked.append(state.current_question)
        if label == "Top K by cosine similarity":
            assert len(state.active_coding_task.test_cases) == 3
        state = (await answer(state)).state
    assert state.status == "completed"
    assert len(set(asked)) == count
    assert all(item.assessed_count == 1 for item in state.competency_coverage)
    if duties != AI:
        assert all("insurance" not in question for question in asked)
    elif minutes == 60:
        assert "insurance" in asked[0]
        assert {
            "SQL",
            "Tool selection",
            "Grounded evaluation",
            "Chunking",
            "Customer isolation",
            "Top K by cosine similarity",
        }.issubset(labels)


@pytest.mark.parametrize("minutes,count,cap", [(15, 4, 2), (30, 8, 4), (60, 15, 8), (90, 21, 11)])
async def test_followups_do_not_replace_primaries(monkeypatch, minutes, count, cap):
    async def offline(*args):
        raise ProviderError("offline", category="timeout")

    monkeypatch.setattr("app.interview.engine.live_turn", offline)
    state = await begin(request(*JOBS[0], minutes))
    for _ in range(count + cap):
        state = (
            await answer(state, "I would use 500 token chunks and store the embeddings.")
        ).state
        if state.status == "completed":
            break
    assert state.status == "completed"
    assert sum(t.question_type in ("primary", "coding") for t in state.turns) == count
    assert sum(t.question_type == "follow_up" for t in state.turns) == cap
    assert "chunk size" in state.turns[2].content


async def test_elapsed_time_and_difficulty_are_separate_from_grading():
    state = await begin(request(*JOBS[0]))
    result = await answer(state, "I would test the chunk sizes because recall matters.")
    assert result.state.current_difficulty == "advanced"
    assert result.assessment is None
    state.turns[0].created_at = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    result = await answer(state, "I am not sure how to begin.")
    assert result.state.current_difficulty == "foundational"
    assert result.transition_action != "follow_up"


def test_same_title_changes_with_work_and_bonus_tools_do_not_displace_duties():
    req = request("Operations Coordinator", ["Reconcile supplier invoices."])
    req.jd_analysis.tools_and_technologies = ["React"]
    other = request("Operations Coordinator", ["Coordinate school bus schedules."])
    assert "invoices" in build_plan(req).opening_question
    assert "school bus" in build_plan(other).opening_question


def test_false_friends_do_not_add_ai_or_web_topics():
    req = request(
        "Reservations Officer",
        [
            "Manage travel agents and maintain booking records.",
            "React to scheduling conflicts and provide prompt support.",
        ],
    )
    names = {stage.title for stage in build_plan(req).stages}
    assert not names.intersection(
        {"Agents and tool use", "Language models", "Frontend engineering"}
    )


def test_logistics_and_boilerplate_are_not_assessable_work():
    req = request(
        "Records Coordinator",
        [
            "Regular attendance and punctuality.",
            "Contract Type: Independent contractor",
            "Manage invoices and payment records.",
            "Performs other duties as assigned.",
        ],
    )
    plan = build_plan(req)
    assert "invoices" in plan.opening_question
    for stage in plan.stages:
        for question in stage.primary_questions:
            assert not any(t in question for t in ["punctuality", "contractor", "as assigned"])


def prompts(plan):
    return [q for stage in plan.stages for q in stage.primary_questions]


def test_same_product_different_work():
    seller = request(
        "Enterprise Account Executive",
        [
            "Demonstrate LLMs and AI agents to prospective buyers.",
            "Qualify leads and close deals with enterprise customers.",
            "Collaborate with the frontend team to prepare customer demos.",
            "Manage sales pipeline and revenue forecasts.",
        ],
    )
    seller.jd_analysis.technical_competencies = ["React", "LLMs and prompting", "AI agents"]
    sales = build_plan(seller)
    assert any("Commercial decisions" in s.title for s in sales.stages)
    assert not any(s.requires_coding for s in sales.stages)
    assert not any(
        s.title
        in {
            "Language models",
            "Agents and tool use",
            "Frontend engineering",
        }
        for s in sales.stages
    )
    assert not any("json" in q.lower() or "keyboard" in q.lower() for q in prompts(sales))
    builder = build_plan(
        request(
            "Software Engineer",
            [
                "Build LLMs and AI agents for enterprise customers.",
                "Implement tool calling and structured outputs.",
            ],
        )
    )
    assert {"Language models", "Agents and tool use"} <= {s.title for s in builder.stages}


def test_peer_is_not_owner_but_deliverable_survives():
    peer = request(
        "Java Developer",
        [
            "Collaborate with frontend engineers to maintain backend services.",
            "Partner with sales managers to investigate customer issues.",
        ],
    )
    peer.jd_analysis.technical_competencies = ["React", "Java"]
    titles = {s.title for s in build_plan(peer).stages}
    assert "Production systems" in titles
    assert not titles & {"Frontend engineering", "Commercial decisions"}
    peer.jd_analysis.responsibilities[0] = (
        "Collaborate with backend engineers to implement React interfaces."
    )
    assert "Frontend engineering" in {s.title for s in build_plan(peer).stages}


@pytest.mark.parametrize(
    "title,duty,expected",
    [
        ("QA Engineer", "Design load tests for performance testing.", "workload model"),
        (
            "Accounts Assistant",
            "Reconcile supplier invoices before payment.",
            "ledger but includes a duplicate entry",
        ),
        (
            "Product Manager",
            "Conduct user interviews before planning a feature.",
            "without suggesting an answer",
        ),
        ("Operations Analyst", "Validate records in the registration queue.", "identifier"),
        ("Account Executive", "Conduct discovery calls with buyers.", "pain point"),
    ],
)
def test_task_specific_decisions(title, duty, expected):
    questions = prompts(build_plan(request(title, [duty])))
    assert any(expected in q.lower().split("”")[-1] for q in questions)


def test_duplicate_duties_and_colliding_snippets_do_not_repeat_questions():
    prefix = "Verify the original records against the supplied documentation " * 3
    req = request(
        "Records Coordinator",
        [
            prefix + "on arrival.",
            prefix + "at close.",
            "Document exceptions.",
            "DOCUMENT exceptions!",
        ],
        90,
    )
    plan = build_plan(req)
    assert len({q.casefold() for q in prompts(plan)}) == 21
    assert len({c.casefold() for s in plan.stages for c in s.competencies}) == 21


@pytest.mark.parametrize(
    "answer_text,expected",
    [
        ("I used customer onboarding calls to diagnose issues.", "early signal"),
        ("I qualified leads according to the size of their budget.", "stop pursuing"),
        ("I ran load tests with 300 concurrent users.", "mix of requests"),
        ("I reconciled invoices against the ledger.", "cancel out"),
        ("I identified the project's critical path.", "dependency"),
        ("I would calculate the tolerance stack.", "limits of the tolerances"),
        ("I would use ROW_NUMBER to choose the latest update.", "sort key"),
        ("I would interview potential customers first.", "missing from those interviews"),
    ],
)
def test_grounded_work_probes_do_not_repeat(answer_text, expected):
    from app.interview.adaptive import work_probe

    probe = work_probe(answer_text, "intermediate", "Method · Task", [])
    assert expected in probe
    assert work_probe(answer_text, "intermediate", "Method · Task", [probe]) != probe


@pytest.mark.parametrize(
    "answer_text",
    [
        "I join a call to review the drawings.",
        "We split an upload into smaller chunks.",
        "I estimated employee retention.",
        "I did not use vector search.",
        "I rejected retries because of side effects.",
        "We compared the load test with the production traffic mix.",
        "We qualified leads but would disqualify any without confirmed budget.",
        "I would verify the critical path and calculate schedule float.",
        "I chose a secondary key for ROW_NUMBER to resolve ties.",
    ],
)
def test_do_not_probe_ambiguous_or_already_addressed_claims(answer_text):
    from app.interview.adaptive import work_probe

    assert not work_probe(answer_text, "intermediate", "Planning", [])


def test_pipeline_ownership_does_not_require_api_deployments_or_dashboard_design():
    plan = build_plan(
        request(
            "Data Engineer",
            [
                "Develop and maintain data pipelines using Azure Databricks.",
                "Manage data warehouse loads and ETL workflows.",
                "Collaborate with BI teams to support Tableau and reporting platforms.",
                "Implement transformations using SQL.",
            ],
        )
    )
    stages = {s.title for s in plan.stages}
    assert {"Data engineering", "Data and SQL"} <= stages
    assert not stages & {"Production systems", "Analytics"}
    assert "deployment" not in plan.opening_question
    assert any("partitions" in q for q in prompts(plan))


def test_sparse_postings_do_not_use_the_job_title_as_a_skill():
    role = "Field Service Coordinator"
    plan = build_plan(request(role, []))
    assert all(q.count(role) <= 1 for q in prompts(plan))
    assert len(set(prompts(plan))) == 15


@pytest.mark.parametrize(
    "role,duty,good,bad",
    [
        (
            "Electrical Engineer",
            "Review schematics and circuit design changes.",
            "component change",
            "represent a record",
        ),
        (
            "Software Test Engineer",
            "Validate payments through automated test cases.",
            "test",
            "bank statement",
        ),
        (
            "QA Analyst",
            "Run SQL checks to validate portal data.",
            "duplicate rows",
            "extractions(id",
        ),
        (
            "Data Analyst",
            "Use SQL to report recent account events.",
            "tied timestamps",
            "extractions(id",
        ),
        (
            "Security Officer",
            "Maintain security frameworks aligned with customer requirements.",
            "documented control",
            "customer escalates",
        ),
        (
            "Project Manager",
            "Communicate scope changes to project stakeholders.",
            "agreed scope",
            "database schema",
        ),
        (
            "Backend Developer",
            "Investigate defects and production issues.",
            "defect consistently",
            "bank statement",
        ),
        (
            "Technical Sales Manager",
            "Demonstrate software features and integrations to buyers.",
            "buyer",
            "fix the race",
        ),
    ],
)
def test_specialty_cases_are_selected_in_context(role, duty, good, bad):
    text = " ".join(prompts(build_plan(request(role, [duty])))).casefold()
    assert good in text
    assert bad not in text


def test_prioritize_specific_work_over_background_and_scheduling():
    req = request(
        "Quality Assurance Engineer",
        [
            "First interviews will last thirty minutes.",
            "Work with internal teams across regions.",
            "Investigate bugs found in production releases.",
            "Perform risk-based test planning for new releases.",
            "You will be successful if you bring enthusiasm.",
        ],
        minutes=30,
    )
    plan = build_plan(req)
    text = " ".join(prompts(plan))
    assert "defect" in text
    assert "interviews" not in text
    assert "enthusiasm" not in text
    assert "twice the volume" not in text


def test_specific_decisions_do_not_repeat_with_a_different_duty_prefix():
    duties = [
        "Investigate bugs and production defects.",
        "Triage defects in critical releases.",
        "Resolve bugs in the web service.",
        "Design a test strategy to prevent regressions.",
    ]
    plan = build_plan(request("Software Test Engineer", duties))
    decisions = [q.split("”")[-1].strip() for q in prompts(plan)]
    assert len(set(decisions)) == len(decisions)
    assert sum("reproduce" in q and "test environment" in q for q in decisions) <= 1


def test_curriculum_developers_teach_technology_without_operating_it():
    req = request(
        "Curriculum Developer",
        [
            "Design and develop interactive learning experiences and videos.",
            "Partner with marketing and professional services to translate technical "
            "concepts into lessons.",
            "Review and publish course materials with subject experts.",
        ],
    )
    text = " ".join(prompts(build_plan(req))).lower()
    assert "learner" in text and "subject experts" in text
    for irrelevant in (
        "amplify the load",
        "release, but aggregate metrics",
        "fix the race",
        "clicks increase",
    ):
        assert irrelevant not in text


def test_prospect_research_is_not_statistical_analysis():
    plan = build_plan(
        request(
            "Sales Development Representative",
            [
                "Conduct research and collect insights about prospective accounts.",
                "Qualify prospects and contact leads through email.",
            ],
        )
    )
    text = " ".join(prompts(plan)).lower()
    assert "buying signal" in text
    assert "exclude incomplete records" not in text
    assert "two analysts" not in text


def test_threat_detection_is_not_automatically_vendor_access():
    plan = build_plan(
        request(
            "Cyber Security Analyst",
            [
                "Assess detection coverage across the estate.",
                "Improve visibility and tune alerts.",
                "Produce weekly incident reports for management.",
            ],
        )
    )
    text = " ".join(prompts(plan)).lower()
    assert "false alarms" in text and "necessary events" in text
    assert "supplier needs production access" not in text
