# Mocklith launch check, 31 December 2026

## Five-person beta

Keep external invitations on hold. The API suite passed 404 tests including five concurrent interviews recovering after a simulated grading outage. In the real local run three live reviews succeeded and two returned 503. The disk guard stopped the remaining report and lesson work. Three browser journeys timed out on navigation. A narrower browser test passed with synthetic responses. Recheck on the intended host using the [five-person beta procedure](five-person-beta.md).

## Local interview rehearsal · 30 December 2026

The [100-session simulation](interview-simulation.md) returned all 100 Qwen reports only with a longer assessment budget. At the standard limit two 20-person groups produced 18 reports and 22 HTTP 503 responses. At 420 seconds the five 20-person groups completed, with p95 report latency of 269 seconds and p95 lesson-check latency of 124 seconds. Identical primary responses in different interviews landed on opposite sides of 70 in 15 of 90 repeated groups. The 1B Llama diagnostic gave every interview response 75. Keep both batch modes experimental.

The follow-up pilot graded during the interview, with 90 seconds between submissions. All 20 reports returned at the 140-second budget. Fourteen were ready within 60 seconds and p95 was 75.7 seconds. All 15 previously inconsistent primary cases agreed on an uncached replay. A separate lesson recheck using named scores returned 20 of 20 at p95 109.5 seconds. Keep both new options off by default pending independent review and mixed-load testing.

The earlier API run passed 402 tests. The earlier run passed all 8,548 structural plan checks and all five Learn browser tests on rerun. On 24 fresh postings the local question reviewer scored 310/360 directly relevant for both planner versions. The check on these same postings after inspection and corrections reached 320/360. There is no independent human agreement measurement or verified satisfaction result yet.

## Earlier results


**Hold invitations.** The launch goal is at least 90% accuracy for each feature, with 95% as the target. Availability and response time are separate requirements. A skipped, failed or timed-out request cannot count as a correct result. A local question can be useful even when the generative model is busy. Measure its quality using the same criteria.

## Latest interview and learning checks

Default setup extracts the job description and background in the browser. Review the extracted role and skills before generating the plan. In one local Chrome run with synthetic inputs, job analysis took 171 ms, background review 131 ms, plan creation 167 ms and the first question 595 ms. Navigation into the room took a separate 2.56 seconds. These timings do not measure grading accuracy, cold starts or concurrent load.

The [Granite pilot](free-inference-plan.md#workers-ai-pilot) handled a synthetic 20-turn burst with a 2.74-second API p95, ten local and ten remote questions. Each turn kept its own session. This separate run did not include simultaneous report generation or screening. The mixed-load limitations below still apply.

Learn failed when the web process was up without the local API. The development launcher checks the curriculum before starting the web process. With a working API the catalog contained 158 subjects, 4,000 lessons and 220 problems. Chrome loaded previously opened lessons, course outlines, revision sheets, the catalog and a problem during an API outage. First visits, full-text search and remote grading still require a reachable API. Browser storage must be available for cached pages.

## Combined screening and interview retest

**Hold the launch.** The [queue and deployment changes](screening-capacity.md) improved screening completion under load. Both combined runs missed a report in each cohort. Timing was too variable to promise predictable service. No applicant data or application forms were used.

Each row combines two simultaneous groups on a 16 GB Mac. One client group requested two distinct application scores per profile over loopback. A separate API process ran the mixed workload (six turns, one report, one résumé review, one job extraction and one profile extraction per ten users). The bursts started as separate processes, so actual overlap varies with startup time. Every job profile had a distinct project count. Only backend, QA and unrelated pastry roles were used. The HTTP driver checked final scores against the expected sides of 0.90, not ticket acceptance. The desktop interface and real-world suitability were not measured.

| Configuration | Clients in each group | Both scores correct | Maximum preview time | Mixed API completed | Generated follow-ups | Reports returned |
|---|---:|---:|---:|---:|---:|---:|
| Queued scoring, two review threads | 10 | 10/10 | 19.28 s | 9/10 | 5/6 | 0/1 |
| Queued scoring, two review threads | 20 | 20/20 | 51.32 s | 19/20 | 0/12 | 1/2 |
| Grouped compact work, default threads | 10 | 10/10 | 36.08 s | 9/10 | 0/6 | 0/1 |
| Grouped compact work, default threads | 20 | 20/20 | 130.60 s | 19/20 | 3/12 | 1/2 |

All turns preserved the expected session. Local prompts accounted for the remaining follow-ups. We removed the explicit two-thread cap. Grouping compact work by warm model and allowing longer for grading did not improve the mixed completion count. These runs had different machine pressure, and the second run cannot establish a causal timing difference. Tickets prevent the previous short HTTP timeout from discarding otherwise successful work. They create no new compute capacity. A preview with many more than two jobs can still run out of time. Later changes to the light search executor, cancellation cleanup and dedicated host routing were regression tested separately.

The next capacity check needs the same cohorts on separate, prewarmed inference and scoring hosts with representative document lengths and six-answer reports. The optional remote screening overlay and dedicated grading origin have been checked in configuration and routing tests only. The local Auto Apply route remains desktop only. Neither remote capacity nor public application precision has been established.

## What changed after the two combined runs

The [free inference plan](free-inference-plan.md) compares production designs, replays saved matching decisions and budgets a possible hosted trial. No external provider received candidate data. The [validation procedure](screening-capacity.md) describes all optional flags and how to reproduce the grading audit.

An opt-in interviewer can choose a focused question locally before calling a live model. The six turns in an interrupted 10-client mixed run returned in 0.00–0.02 seconds at the API, rounded to hundredths. They represent just five known scenarios. One résumé review failed at 55.45 seconds. The machine ran very low on disk space under memory pressure and we stopped both load processes, then unloaded the test model. This run cannot establish completion or throughput. The rehearsal now checks free space before and during the run.

In a separate regression with 20 distinct answers and the model deliberately unavailable, all 20 API turns preserved their session and answer. Eleven used specific local prompts. Nine attempted generation and returned neutral questions about the skill. The test checks routing, isolation and fallback. It does not measure relevance on natural answers. The full API suite passed 227 tests. Nine queue and resource guard checks, 22 web screening tests, web type checking, API lint and both pilot Compose render checks also passed.

## Grading against human marks

[Public MohlerASAG classroom data](https://huggingface.co/datasets/nkazi/MohlerASAG/blob/main/README.md) provide an external diagnostic. The compact Qwen 3.5 4B path processed one answer for each of 79 distinct prompts in about 22 minutes with zero request errors. It agreed on 36/79 (45.6%), including 24/67 above the human threshold and 12/12 below it. Of the 66 cases where both graders agreed on which side of the threshold the answer fell, the model agreed on 31. The ordinary interview rubric expects detail and evidence, which can penalize a short factual answer. The run did not isolate the cause.

The following offline experiments use the instructor answer as a reference and fit a small logistic classifier with labeled data. The first four rows hold out whole questions in five folds and remove identical normalized answers from each training fold. The last row holds out normalized answers but allows other labeled answers to the same question. This is an easier task. The student identities are unavailable for separating people across folds. The reported numbers measure practice threshold agreement, not hiring accuracy.

| Method | Correct on all 2,273 | False pass | False fail | Correct on 79-question panel |
|---|---:|---:|---:|---:|
| Pass everything | 1,823 (80.2%) | 450 | 0 | 67 |
| MiniLM with reference and text features | 1,842 (81.0%) | 318 | 113 | 71 |
| Plus tiny cross-encoder | 1,838 (80.9%) | 319 | 116 | 69 |
| Plus mini cross-encoder | 1,835 (80.7%) | 321 | 117 | 70 |
| Mini with labeled examples of the same question | 1,976 (86.9%) | 212 | 85 | — |

Qwen had no instructor answers or task-specific training. The reference scorer passed six of the twelve weak responses in the 79-answer panel. Keeping only probabilities at or above 0.90 or at or below 0.10 gave 990 correct of 1,026 attempted (96.5%) but left 1,247 unanswered. Coverage was only 45.1%. None of these experimental classifiers is enabled in the product.

For launch, collect consented interview answers scored by two reviewers against question-specific criteria. Keep a separate, untouched set for the deciding measurement. Check both overrating and underrating independently and count errors in the denominator. Until that succeeds, keep scores advisory and retain manual application approval.

## Earlier pilot retest with short model responses

The [opt-in compact pilot](free-pilot.md#optional-compact-pilot) uses the existing 1B Llama model for live questions and extraction, and the local 4B Qwen model for grading. The full path stays the default. No external inference, invitations or applications were used. The original results below remain the baseline.

| One simultaneous request per user | 10 users | 20 users |
|---|---:|---:|
| Original mixed workload completed by 180 seconds | 7/10 | 13/20 |
| Compact mixed workload completed by 180 seconds | 10/10 | 20/20 |
| Interview responses with the correct session ID | 6/6 | 12/12 |
| Interview responses from the generative model | 0/6 | 5/12 |
| Longest interview wait, including fallback | 10.04 s | 8.52 s |
| Completed report, review, job and profile requests | 4/4 | 8/8 |
| Longest wait across the group | 49.85 s | 49.73 s |

The model and fallback mix varied with warmup and contention. The earlier run with only Llama was faster, topping out at 17.99 and 34.45 seconds across each group. It made grading errors. All bursts repeated short fixtures with one answered question per report. Review now returns a source-preserving draft and one suggestion. Grading produces a coaching question and fill-in outline. No six-answer report or long document throughput claim follows from this test.

### Grading diagnostic

Five role scenarios each had a detailed answer expected to pass at 70, an unrelated answer and a vague answer expected below 70. Llama got 9/15 decisions correct, passing every vague example and one unrelated example. Qwen got 15/15 correct. Qwen also put 5/5 additional detailed but misleading answers below 70. These checks use synthetic labels and repeated questions. They say little about borderline answers, score calibration or writing quality. The same mixed-test answer about customer onboarding received 95 with Llama and 50 with Qwen. Neither score has a human reference.

### Screening under load

The original five-slot limit rejected 5 of 10 and 15 of 20 requests. In separate early checks the revised queue completed 10/10 and 20/20 single-pair requests with varied profile counts in up to 6.12 and 11.81 seconds. The controls used backend and QA profiles plus a clearly unrelated pastry role. With two distinct jobs per request and overlapping Qwen work, one worker returned 8/10 and 0/20, then two workers returned 10/10 and 6/20. Timing and resource pressure differed across runs. A missing score always requires review.

A separate experiment splitting each pair into its own request returned 6/10 and 0/20 complete two-job previews under system pressure. Reproduce this variant with `SPLIT_PAIRS=1`. The web client retains two-job batches, two scoring workers with one ONNX thread each, and the original 150-second preview deadline. Recheck on separate inference hardware before inviting users. Eligibility and manual confirmation stay separate from the model score.

The updated checks passed 209 API tests, 14 web screening tests and three queue tests. API lint and the rendered pilot Compose check passed. These cover code behavior. The 90% per-feature accuracy floor remains unverified.

## Original local test conditions

One 16 GB Mac running local Llama 3.2 1B and Qwen 3.5 4B, a disposable SQLite database, and a local job scorer. All profiles, interview answers, programs and votes were synthetic. No real application or invitation was sent. The interview-only tests used local Uvicorn over HTTP. The mixed runs exercised API handlers with real model inference, without the public gateway. Local browser and other service checks ran during portions of the mixed tests. Free disk space dropped below 2 GiB under memory pressure. These measurements are specific to this machine.

## Original concurrent burst results

| Check | 10 users | 20 users | What was checked |
|---|---:|---:|---|
| Six-answer sessions | 10/10 | 20/20 | Completed, correct session ID and transcript length |
| First follow-up p95 | 4.79 s | 4.30 s | Includes fast local alternatives |
| Generated follow-ups | 24/50 | 24/100 | Remainder used local questions |
| Rating records after retries | 10/10 | 20/20 | One retry per ten users, correct category totals |
| Lessons, problems, revision, uploads | 10/10 each | 20/20 each | Lesson titles, problem IDs, revision chapters and exact TXT extraction |
| Python and JavaScript grading | 10/10 | 20/20 | Correct solutions accepted, deliberately wrong ones rejected on two inputs each |
| Longest code wait | 4.82 s | 19.65 s | One local execution slot, trusted test programs only |
| Basic role ranking | 10/10 | 20/20 | Repeated backend and QA choices with an unrelated distractor |
| Application screening | 5/10 | 5/20 | Five concurrent scoring slots. Other requests returned HTTP 503 |
| Longest returned application score | 32.84 s | 31.62 s | One short profile–job pair per request under competing load |

All ten returned application scores were on the expected side of 0.90 in the simple controls. That threshold is a ranking signal. It does not estimate the likelihood of being eligible. In the [earlier 5,000-combination audit](pilot-results.md), no listing cleared every check. There is no measured real-world application precision.

The two coding languages were checked at the runner endpoint. The runner uses an aggregate runtime-error status for wrong answers. The check examined each case’s actual output, exit code and pass flag to distinguish a wrong answer from a crash. The production container boundary, other languages and end-to-end coding capacity remain untested here. Lesson content checks did not validate generative lesson grading.

## Original mixed workload

Each group of ten submitted six interview answers, one report request for a synthetic completed interview, one targeted résumé review, one job description analysis and one profile extraction. Each client made one request. The 20-person run doubled these counts. The test enforced a 180-second deadline per request and used no retries. Report generation used a one-answer transcript.

| Result | 10 users | 20 users |
|---|---:|---:|
| Successful responses by deadline | 7/10 | 13/20 |
| Interview turns returned | 6/6 | 12/12 |
| Model-generated turns | 5/6 | 0/12 |
| Heavy AI tasks returned | 1/4 | 1/8 |
| Busy responses | 1 | 5 |
| Deadlines exceeded | 2 | 2 |

At ten users the job description analysis returned the correct role and Salesforce requirement after 122.4 seconds. The profile request was rejected. The résumé review and report timed out. At twenty users one report returned after 145 seconds and matched the supplied transcript, but the grade of 40/100 had no independent reference rating. None of the three résumé review requests across both runs returned in time. Heavy work has three admission slots. Neither demand on the shared models nor the host's memory pressure was isolated from the other local checks.

## Question quality

The original interview runs used five repeated scenarios. A retrospective check flagged eight follow-ups in each cohort for possible unsupported premises. Examples included assuming a proposed trial succeeded and asking how a rollout finished under budget. This was a diagnostic replay on cases used to develop the check. Those flags are not an accuracy estimate.

A new guard now rejects several classes of unsupported retrospective claims and lets the local interviewer ask a neutral question. Hypothetical questions remain allowed. A subsequent exercise with 20 additional roles fell entirely to local questions under load. It revealed unrelated probes about network retries for duplicate invoices and comparing groups for financial forecasts. The selection rules were narrowed and those examples were replayed. The local path still uses a similar trade-off question on many roles. Full mixed-load measurements above predate these changes. Independent human validation is still needed before claiming an improvement in accuracy.

## What counts toward the accuracy goal

Evaluate independent, previously unseen examples per feature and per load level. Report the count of correct results over all attempts, completed results over attempts, and accuracy among returned results. Keep repeated fixtures separate from independent evidence. Review the slowest 5% of responses alongside the score.

- Interviews need relevant, answer-specific questions without unsupported assumptions or repetitions. Separate openings, probes and topic changes.
- Reports need transcript-grounded feedback and agreement with a human grading rubric. Résumé edits must preserve every claimed fact. Any invented employer, qualification or metric should block that output.
- Job matching needs independently judged recommendations and a sample of rejected roles to measure misses. Preserve manual confirmation and verify authorization, experience and mandatory skills separately.
- For coding, evaluate correct, incorrect, crashing and timed-out submissions on hidden cases. For other workflows, verify per-user isolation, persistence and recovery under representative traffic.

A high average across features cannot clear a failing feature. Availability failures by themselves block the current release.

## Regression and browser checks

In the baseline, all 204 API tests and Python lint checks passed after the changes. On the Next.js development server, 19 of 21 browser checks passed on the first attempt. The job-to-practice flow and a lesson navigation and grading flow timed out while routes compiled. Both passed on a repeat after the model workload cleared, with unchanged timeouts and assertions. These browser tests used fixtures for services including AI and job portals. They exercised search, filters, saved jobs and documents, review and export, navigation, code practice, lesson progression, application consent and changed-form safeguards. They did not simulate 20 simultaneous browsers.

Before recruiting, rerun the mixed workload on a prebuilt deployment, separate heavy inference from live questions, and test the screening queue with realistic multi-job batches. Use blind review of fresh, diverse candidate examples to establish accuracy. No cloud or public deployment was used.
