# Mocklith pilot rehearsal

See the [10- and 20-user accuracy and reliability checks](launch-readiness.md) for the current launch decision.

Local measurements on a 16 GB Mac, 29 December 2026. Keep the public launch closed. Use the [deployment and rehearsal steps](free-pilot.md#five-person-rehearsal) before inviting five volunteers.

## 1,000-user HTTP rehearsal

**Keep broad access closed.** Each row represents 1,000 concurrent client tasks completing six-answer sessions on loopback, using one real local Ollama server. The five example roles were repeated with varied case counts. The test sends eight interview requests per session, one synthetic rating and an intentional retry for every tenth user.

| Workload | Sessions finished | First follow-up median | First follow-up p95 | Later turn p95 | Model questions out of 5,000 | Total time |
|---|---:|---:|---:|---:|---:|---:|
| Alongside job scoring | 1,000 | 16.50 s | 53.98 s | 31.86 s | 50 | 153.65 s |
| Interviews alone | 1,000 | 3.16 s | 14.83 s | 19.16 s | 62 | 69.19 s |
| Connections opened in advance | 1,000 | 6.05 s | 30.10 s | 30.77 s | 87 | 140.19 s |

Every run stored 1,000 votes from 1,100 sends. The expected category counts were 400, 200, 200 and 200. A random submission ID and the event commit together. Repeating the same request returns success. A conflicting choice with the same ID returns 409. Reloading starts a fresh form, so the counts are responses rather than unique people.

In the isolated run, 940 requests were inside the API at peak. The first follow-up p95 measured inside the API was 0.515 seconds, excluding time before application dispatch and client-side overhead. Use the slower, end-to-end figure to assess experience. The driver ran on the same Mac and the results varied considerably. Opening connections earlier did not consistently help. That run overlapped the start of another scoring check near its end.

Only 1.24% of follow-ups in the isolated run used Llama. The remaining 4,938 used local questions selected from answer signals, coding evidence and stage context. There were 15 distinct first follow-ups across the five repeated scenarios. These results show continuity under overload and limited variety. They do not establish capacity for 1,000 live AI interviews, concurrent reports, resume analysis, remote browsers or real job submissions.

A separate routing test held 1,000 calls open across 20 simulated endpoints with 50 slots each. It checked that the next call was refused and that replies returned to the correct session. Those are test parameters only. No additional inference machines were provisioned. See the [rerun and deployment instructions](free-pilot.md#scale-rehearsal).

## Application screening after the audit

The same five profiles were matched against 1,000 distinct redacted jobs. More QA titles are recognized. Locally listed remote jobs with uncertain eligibility can reach review. Known exclusions remain blocked. The scorer uses one thread in the pilot configuration. The desktop preview now reuses identical model inputs within a request and keeps each listing’s eligibility decision separate.

| Synthetic profile | Skipped | Sent to review | Priority subset | Ready for confirmation |
|---|---:|---:|---:|---:|
| Machine learning | 977 | 23 | 2 | 0 |
| Backend | 939 | 61 | 4 | 0 |
| QA | 997 | 3 | 3 | 0 |
| Analytics | 992 | 8 | 3 | 0 |
| Design | 992 | 8 | 4 | 0 |
| Total | 4,897 | 103 | 16 | 0 |

After widening discovery, six matches originally cleared the checks. Reading the requirements revealed unverified evidence, including seniority in the body, combined skill requirements, cloud architecture and design tools. Revised gates sent all six to review. This is a conservative trade-off. It can hold back qualified people, especially when mandatory sections or alternative skills are hard to parse. The same data helped refine these rules and cannot validate generalization. Zero recommendations leaves application precision undefined.

The separate real-model QA control passed. A synthetic applicant meeting stated requirements reached confirmation. Changing a mandatory tool to Cypress sent the role to review. Raising minimum experience to six years excluded it. Run `FIT_THREADS=1 python pilot_positive.py` in `services/job-fit` with model files and web dependencies installed. The control uses a disposable loopback server. No job portal is contacted.

The earlier proxy test still ranked 67 of 70 pairs correctly. To measure actual precision, have reviewers independently label new unseen recommendations as eligible or ineligible, and audit a random sample of skipped jobs for misses. Include confirmed skills, work rights and role preferences. Track outcomes by role and use an authorized employer sandbox before any real submission.

## Current verification

189 API tests and 104 web unit tests passed. Type checking, targeted lint checks and Compose configuration validation passed. The browser test exercised Useful practice, Long waits, Off-topic questions, Unclear feedback, Send rating, failure, retry and acknowledgement. The one-thread scorer passed authorization, payload validation and five concurrent profile checks. The 1,000-user runs covered interviews and feedback only. No pilot invitations, production deployments or external job applications were made.

## Earlier five-person rehearsal

### Live interview capacity

The API used a temporary SQLite database, in-process HTTP requests and a real local Llama 3.2 1B model via Ollama. The five fictional roles were customer success, backend engineering, QA, data science and product management. Larger bursts repeat those roles. Each short session plans an interview, opens it, streams a follow-up and exits early. Timing is in seconds and includes backup prompts.

| Simultaneous starts | Completed | Model openings | Model first follow-ups | First follow-up p95 | Slowest first follow-up |
|---|---:|---:|---:|---:|---:|
| 5 before changes | 5 | 3 | 3 | 2.42 | 2.42 |
| 5 after preload | 5 | 5 | 5 | 5.47 | 5.47 |
| 5 repeat | 5 | 5 | 5 | 4.72 | 4.72 |
| 50 | 50 | 5 | 5 | 4.03 | 4.73 |
| 100 | 100 | 5 | 5 | 0.27 | 3.94 |

The API started in 3.94 seconds with the live model unloaded and its files already on disk. Preloading moves this cost to startup. First installation, model download and large-model analysis are excluded. A separate five-request allowance for interactive calls protects them from long grading requests at API admission. Both models still share hardware. At 100 simultaneous starts, 95 received fast local fallback questions. This explains the low p95.

### Six-answer interviews

All five sessions finished and recorded synthetic feedback in each run. Each interview includes an opening and five subsequent questions. The sixth answer ends the session. The counts below exclude openings and final grading.

| Prompt | Model questions | Backup questions | Slowest response after an answer |
|---|---:|---:|---:|
| Original transition | 16/25 | 9 | 4.30 s |
| Latest answer and new topic | 19/25 | 6 | 5.48 s |
| Explicit situational question, trial | 24/25 | 1 | 8.17 s |
| Same instruction in the final app | 20/25 | 5 | 10.03 s |

In the final run all five openings and first follow-ups came from the model. First follow-ups took a median 5.34 seconds. There was variation between runs, and several ownership questions were similar across roles. The model count measures use of generated questions, not correctness. Review prompt relevance with volunteers and track the long waits separately.

### Earlier application screening

Five synthetic profiles were each evaluated on the same 1,000 distinct URL-free listings. Of 5,000 combinations, 83 reached the local Qwen3 0.6B scorer. No external form was submitted.

| Profile | Skipped | Needs review | Eligible for confirmation |
|---|---:|---:|---:|
| Machine learning | 983 | 16 | 1 |
| Backend | 950 | 48 | 2 |
| QA | 999 | 1 | 0 |
| Analytics | 993 | 6 | 1 |
| Design | 992 | 7 | 1 |
| Total | 4,917 | 78 | 5 |

On a separate proxy-labelled panel the scorer ranked 67 of 70 pairs correctly. Sixteen of 140 examples scored at least 0.90, all positive under those labels. This cannot establish 99% application precision. The QA result warrants hand-review of rejected matches. Repeat with human labels across roles and inspect false negatives before expanding.

The scoring service handled five concurrent requests, rejected missing authorization and rejected invalid inputs. The desktop application flow was exercised against simulated forms, including changes to titles, required experience, contact fields, new questions and preselected consent. A real employer workflow still needs an authorized test listing and confirmation of receipt. Keep candidate confirmation enabled.

### Earlier release checks

- The installable package's web build passed using locally available dependencies. Compose configuration rendered with disposable secrets. No containers were built or deployed. Disk space was below the local 20 GiB staging threshold. Oracle provisioning remains unresolved.
- 182 API tests, 99 web unit tests and 14 browser tests passed. Three targeted code runner tests passed and one was skipped because Go was unavailable.
- Browser tests covered all four optional rating choices, sending, retry after failure and acknowledgement. Five simulated responses exercised storage. They measure the feedback mechanism only. No invitations were sent.
- On the target host, verify private HTTPS access, streaming, PostgreSQL, the isolated code runner and the scoring service. Repeat five simultaneous interviews with real job analysis, resume review and final grading running. Measure fallback frequency, peak memory and latency under that mixed load. Test a controlled application before enabling real submissions. Review volunteer feedback and errors before increasing cohort size.
