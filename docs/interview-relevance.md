# Interview relevance review • 29 December 2026

See the [later paired review](interview-relevance-paired.md) for the revised planner and new sample.

**Hold the 90% relevance claim.** A separate local Qwen 3.5 4B reviewer rated 289 of 360 primary questions directly relevant (80.3%). Five of 24 plans cleared 90% individually, which requires at least 14 of 15 questions. The approximate 95% interval from 5,000 bootstrap resamples of whole employers was 74.7%–85.6%. This describes variation within the selected sample. It cannot account for systematic reviewer errors or establish performance on all jobs.

| Posting group | Direct | Generic or loose | Off-topic or incoherent | Direct share |
|---|---:|---:|---:|---:|
| Business | 52 | 3 | 5 | 86.7% |
| Commercial | 44 | 13 | 3 | 73.3% |
| Data and AI | 48 | 11 | 1 | 80.0% |
| Engineering | 52 | 5 | 3 | 86.7% |
| Quality and security | 43 | 13 | 4 | 71.7% |
| Software | 50 | 4 | 6 | 83.3% |
| Total | 289 | 49 | 22 | 80.3% |

## How to interpret the results

The local archive supplied six development jobs and 24 separate test jobs from 24 other employers. Selection used title patterns, a length range of 850–4,000 characters, an English text filter and distinct titles. Each group contains four test jobs. The groups are approximate. For example, the data and AI sample includes a construction data capture role. The documents may be historical. Job relevance does not require that the employer still be hiring.

Development checks exposed logistics, attendance requirements and boilerplate masquerading as duties. The parser and scenario prompts were revised before the held-out run. The [audit program](../apps/api/scripts/review_interviews.py) used the browser JD parser and actual default hosted planner with mixed focus, 60 minutes and no candidate background. It randomized the 15 primary questions and two controls per job. The judge saw the original text, title and proposed questions. It had no access to the stage weights or expected labels. All 24 outputs passed completeness and replay checks. Follow-ups, candidate scoring and answer correctness are outside this evaluation.

The reviewer classified 19 of 24 generic controls and 23 of 24 unrelated controls exactly as intended. It marked three generic controls and one unrelated control as direct. Two generic controls were labeled unrelated. These are repeated negative checks. There is no independent measurement of missed relevant questions. Treat these scores as an automated diagnostic pending human review.

## What to fix next

1. Separate the employer's product and adjacent teams from the candidate's own duties. An enterprise account executive was asked about JSON extraction. A Java engineer who would collaborate with frontend engineers received a keyboard focus question.
2. Replace generic prompts with decisions specific to the task. The commercial and quality/security groups together accounted for 26 of the 49 generic questions.
3. Have two domain reviewers independently mark the shuffled packets. Compare disagreements against the original text and resolve them before using labels for training. Keep these jobs out of the next new-employer test.

## Reproduce locally

The local research archive and Ollama model are required. Run from apps/api in the project Python environment. Use separate private output directories for different planner versions. The summary refuses incomplete results, changed prompts and mixed model versions.

```sh
export PYTHONPATH=.
BASE=../../services/job-fit/private-descriptions/interview-audit-2026-12-29
python scripts/review_interviews.py test "$BASE/scored"
python scripts/review_interviews.py summary "$BASE/scored"
```

Two shuffled JSONL files are stored in the private blind directory next to scored. Each includes the original text and the same 360 question identifiers, with empty label and reason fields. Use D for a directly supported skill or decision, G for generic or loose relevance, and X for off-topic, unsupported or incoherent prompts. Record the JD evidence for each decision. The [aggregate data](interview-relevance.json) omit job descriptions and contain only counts, model information and short record identifiers.
