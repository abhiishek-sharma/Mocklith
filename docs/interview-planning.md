# How hosted interviews choose questions

Built-in plans now use [local topic retrieval](interview-topic-search.md) to match assignments to interview decisions. The same guide covers verification, limitations and how to switch back.

Start a new interview in Practice or regenerate an existing setup. Changing the duration, focus or intensity invalidates the preview. Interviews already underway retain their original plan. Saved custom providers use their own planner.

| Target minutes | Primary questions | Maximum follow-ups |
| --- | ---: | ---: |
| 15 | 4 | 2 |
| 30 | 8 | 4 |
| 60 | 15 | 8 |
| 90 | 21 | 11 |

Practice defaults to 60 minutes. API callers omitting the duration get 30 minutes. These are pacing targets. The interviewer can stop probing as time runs short, and the candidate can always finish an answer. The elapsed time includes pauses.

The browser rejoins line wraps and extracts duties, qualifications and optional tools separately, even when a feed collapses headings into the next sentence. It keeps a collaborator in the description while treating their specialty separately from the candidate’s own deliverables. The server selects questions using rules and reusable scenarios. Specialty topics earn more space when supported by duties. For each available slot the planner compares unused questions, prioritizing distinct job assignments and decisions supported by both the work and role. Hiring instructions and examples of employee perks are excluded from the interview scope. Unmatched duties get dedicated scenarios, including for roles outside the catalog. A sparse job description can produce broader questions based on available skills and the job title. Extraction is designed for English.

Each new plan stores the ordered prompts and competencies in the local session. Follow-ups do not consume a primary slot. A skipped question advances to the next planned question. Difficulty cues from tests, stated uncertainty or reasoning and validation language affect probing only. They do not produce an answer grade. A follow-up can probe a specific claim about the candidate’s approach, such as how they verified a reconciliation or why they qualified a lead. A negated approach or a term as ambiguous as ‘join’ is insufficient to select a specialist probe. The existing optional Granite path remains available for written follow-ups.

## Verification

See the [30 December paired review](interview-relevance-context.md) for relevance results and limits. Use `PYTHONPATH=. python scripts/replay_plans.py` from apps/api with the local job archive to check the separate structural contract at all four durations. The current replay covered 2,137 job descriptions and 8,548 mixed interviews. All plans passed their duration, question count, unique competency and unique prompt or coding task checks. The planner identified at least one potential duty in 2,123 descriptions. This does not establish the correctness of the extracted duties.

From apps/api run `python -m pytest tests/test_role_plan.py` in the project environment. This exercises ten roles at four durations, elapsed time, skipping, adaptive probes, and title reuse across different responsibilities. From apps/web with both local services running, run `MOCKLITH_LIVE_PLAN=1 npm run test:e2e -- e2e/role-plan.spec.ts` to exercise job analysis, duration selection, regeneration, interview start, answer submission, reload and skipping. The mobile check measures the position of the next question relative to the answer box.

An earlier local replay on 29 December 2026 used each cached listing title and decompressed description as input to the browser parser, then created a mixed 60-minute plan with background skipped. There were 416 listings and 317 unique description strings. The extractor found duty text in 406 listings. Each plan had 15 distinct labels and 15 distinct primary prompts or coding task titles. These checks measure structure. Assess relevance separately with reviewers across occupations, especially for sparse or multilingual descriptions.
