"""Evaluation service computing evidence-grounded scores and recommendations."""

import uuid
from datetime import UTC, datetime

from app.evaluation.schemas import (
    GeneratedEvaluationOutput,
    GenerateReportRequest,
    GenerateReportResponse,
    HiringRecommendation,
    InterviewReport,
)
from app.providers.resilience import generate_structured_output
from app.providers.schemas import ChatMessage


def map_score_to_recommendation(overall_score: int) -> HiringRecommendation:
    """Deterministically map overall score to a hiring recommendation band."""
    if overall_score >= 85:
        return "Strong Hire"
    if overall_score >= 70:
        return "Hire"
    if overall_score >= 52:
        return "Borderline"
    return "Not Recommended"


def compute_overall_score(output: GeneratedEvaluationOutput) -> int:
    """Compute overall score from competency scores and technical evaluation."""
    if output.competency_scores:
        avg_comp = sum(c.score for c in output.competency_scores) / len(output.competency_scores)
        return max(0, min(100, round(0.6 * avg_comp + 0.4 * output.technical_score)))
    return max(0, min(100, output.technical_score))


async def generate_interview_report(req: GenerateReportRequest) -> GenerateReportResponse:
    """Generate a structured, competency-anchored post-interview evaluation report."""
    state = req.state
    qa_pairs: list[dict[str, str]] = []
    last_interviewer_turn = None
    for turn in state.turns:
        if turn.role == "interviewer" and turn.question_type != "wrap_up":
            last_interviewer_turn = turn
        elif turn.role == "candidate" and last_interviewer_turn is not None:
            code_note = ""
            if turn.code_submission:
                code_note = (
                    f"\n[Code ({turn.code_submission.language}): "
                    f"{turn.code_submission.passed_tests}/{turn.code_submission.total_tests} "
                    f"tests passed]\n{turn.code_submission.code[:2000]}"
                )
            qa_pairs.append(
                {
                    "question_id": last_interviewer_turn.id,
                    "competency": last_interviewer_turn.competency or "General",
                    "question": last_interviewer_turn.content,
                    "candidate_response": f"{turn.content}{code_note}",
                    "snapshot": (
                        turn.evaluation_snapshot.evidence_summary
                        if turn.evaluation_snapshot
                        else ""
                    ),
                }
            )
            last_interviewer_turn = None

    if not qa_pairs:
        raise ValueError("Cannot evaluate an interview with no candidate responses.")

    coverage_summary = "\n".join(
        f"- {c.competency}: assessed {c.assessed_count}x, strength={c.evidence_strength}"
        for c in state.competency_coverage
    )
    transcript_block = "\n\n".join(
        f"[{idx + 1}] id={p['question_id']} | competency={p['competency']}\n"
        f"Question: {p['question']}\n"
        f"Candidate Response: {p['candidate_response']}\n"
        f"Turn Snapshot: {p['snapshot']}"
        for idx, p in enumerate(qa_pairs)
    )

    messages = [
        ChatMessage(
            role="system",
            content=(
                "You are an objective hiring calibration committee generating a Mocklith "
                "post-interview evaluation report.\n"
                "STRICT EVALUATION RULES:\n"
                "1. Score strictly based on demonstrated technical/domain evidence, correctness, "
                "and problem-solving depth. Do NOT reward answer length, confidence, or fluff.\n"
                "2. Evaluate WRITTEN communication ONLY (clarity, structure, conciseness). "
                "NEVER claim to assess spoken communication, pronunciation, tone, or voice.\n"
                "3. Provide a question_evaluation entry for EVERY question-response pair below, "
                "including correct_elements, missing_concepts, incorrect_claims, ideal_answer, "
                "and improvement_guidance.\n"
                "4. Include competency_scores for every tracked competency."
            ),
        ),
        ChatMessage(
            role="user",
            content=(
                f"Role: {state.jd_analysis.job_title} ({state.jd_analysis.seniority})\n"
                f"Assessment Criteria: {', '.join(state.jd_analysis.assessment_criteria)}\n"
                f"Competency Coverage:\n{coverage_summary}\n\n"
                f"Evaluated Q&A Pairs:\n{transcript_block}"
            ),
        ),
    ]

    output, meta = await generate_structured_output(
        req.provider_configs,
        messages,
        GeneratedEvaluationOutput,
        task_type="final_report",
        operation="final_evaluation_report",
        preferred_config_id=req.preferred_config_id,
        allow_fallback=req.allow_fallback,
        reasoning_required=True,
        max_tokens=3500,
    )

    overall_score = compute_overall_score(output)
    recommendation = map_score_to_recommendation(overall_score)

    report = InterviewReport(
        id=str(uuid.uuid4()),
        session_id=state.id,
        schema_version="1.0.0",
        simulated_assessment_notice=(
            "Simulated Interview Assessment: generated for practice and preparation only."
        ),
        role_title=state.jd_analysis.job_title,
        overall_score=overall_score,
        technical_score=output.technical_score,
        problem_solving_evaluation=output.problem_solving_evaluation,
        written_communication_evaluation=output.written_communication_evaluation,
        competency_scores=output.competency_scores,
        strengths=output.strengths,
        weaknesses=output.weaknesses,
        knowledge_gaps=output.knowledge_gaps,
        recommendations=output.recommendations,
        hiring_recommendation=recommendation,
        job_readiness_assessment=output.job_readiness_assessment,
        question_evaluations=output.question_evaluations,
        generated_by_provider=meta.provider_id,
        generated_by_model=meta.model,
        generated_at=datetime.now(UTC).isoformat(),
    )
    return GenerateReportResponse(report=report, meta=meta)
