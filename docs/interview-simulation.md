# Interview and lesson simulation

These runs use the real Mocklith API on loopback with a disposable database, a local Ollama server and no cloud credentials. They create no accounts, submit no applications, send no invitations and leave no satisfaction ratings. Use the repo's Python environment from apps/api. Keep the local model available and avoid simultaneous benchmarks on the same model server.

## Reproduce a run

Use a new output folder for each version. The command skips completed steps on restart and retains failures. A failed report does not prevent grading the lesson. The model and queue budget are checked before resuming.

```sh
export PYTHONPATH=.
python scripts/pilot_scenarios.py .interview-data/preview --prepare
MOCKLITH_ASSESSMENT_SECONDS=420 python scripts/pilot_scenarios.py .interview-data/long-queue
python scripts/pilot_results.py .interview-data/long-queue .interview-data/results
```

Open results/index.html to filter by stage, role, response style and result. The portable CSV files contain the fictional responses, returned marks and feedback. Keep this exporter separate from human data. The output folders under .interview-data are local.

The standard simulation sets MOCKLITH_LOCAL_FIRST, MOCKLITH_LOCAL_PROBES_ONLY, MOCKLITH_COMPACT_INFERENCE and MOCKLITH_BATCH_REPORTS to true for the isolated process. These options remain off by default. The app gets the JD analysis and candidate profile as structured input. The harness exercises planning, start, six answer submissions, curriculum outline, lesson retrieval, report and lesson check. The server plans a 15-minute interview, but the runner does not pause to imitate human typing. Each group of 20 reaches a barrier before submitting reports, then a second before lesson grades. The tests do not measure production network latency, simultaneous résumé and job screening, browser concurrency or a real learning outcome.

The assessment budget defaults to 140 seconds. The 420-second run tests queue completion on a single local machine. It does not change the 60-second product goal. Individual model calls remain bounded at 90 seconds and admission at 24 requests per process. Actual deployments also depend on proxy timeouts. Keep the longer budget for measurement. Increasing a deadline cannot increase throughput.

PILOT_MODEL selects an installed model for the test process. The Qwen default is qwen3.5:4b-q4_K_M. The llama3.2:1b diagnostic gave every interview response the same score. Do not use it for this scoring task.

## Try grading during an interview

Set `MOCKLITH_INCREMENTAL_GRADING=true` on the API and restart it to try this pilot. Turn it off and restart to roll back. It takes precedence over batch mode for eligible text interviews using the operator's model. Explicit provider configurations, code and large inputs still use the full report. The feature is off by default. It starts model work after each submission, including interviews that users may later abandon. Monitor total inference load along with the wait after the last turn.

Each primary is assessed independently. A follow-up can include a short excerpt of the previous exchange. A worker retains up to 2,048 completed decisions with provider metadata for reuse for two hours, indexed by a keyed digest of session, question, input and model configuration. The store does not retain raw answers. Use one worker or session affinity to get the benefit. Concurrent requests can await the same running task. After a restart, eviction or failed background task, a report can grade missing items from the transcript. Failures remain visible if the grader cannot recover.

One worker admits up to 20 answer requests to the local model queue. Up to 20 sessions may have two pending background requests each. Beyond 40 outstanding tasks only report requests can add work, up to 60 total tasks. This is a bounded waiting room. It does not make Ollama run 20 generations in parallel. A report timeout includes time spent waiting. The simulation prints the number of model tasks started, completed results reused, running tasks joined, failures, waits for capacity and background requests deferred.

The incremental rehearsal also enables `MOCKLITH_COMPACT_LESSON_SCORES=true` for local compact lesson checks. The model returns three integers from zero to four for understanding, reasoning and clarity. The normal weights, readiness gates and curriculum example still apply. Pass `--standard-lessons` to isolate the effect of interview changes. In the pilot Compose overlay the two options are independent and default to off. The short lesson format also needs `MOCKLITH_COMPACT_INFERENCE=true`.

Run from apps/api with Qwen available on loopback. The harness sets the environment for its own subprocess. Supply a completed synthetic batch run as the first replay argument.

```sh
export PYTHONPATH=.
MOCKLITH_ASSESSMENT_SECONDS=140 python scripts/pilot_scenarios.py .interview-data/isolated-20 --users 20 --interval 90 --incremental
python scripts/pilot_results.py .interview-data/isolated-20 .interview-data/isolated-results
python scripts/pilot_repeatability.py .interview-data/long-queue .interview-data/isolated-disagreements.json
python scripts/pilot_repeatability.py .interview-data/long-queue .interview-data/isolated-disagreements.json --export-review .interview-data/blind-rehearsal
```

The last command verifies the replay IDs against the source transcripts and prepares two synthetic practice forms. Keep the private mappings and scored CSV separate from the forms. A review rehearsal cannot create human launch evidence.

To recheck a change in the lesson rubric separately, run `python scripts/pilot_scenarios.py .interview-data/lesson-check --users 20 --lessons-only --incremental`. Add `--lesson-recheck .interview-data/lesson-check` to the results export for the corresponding 20 sessions. The exporter checks the prompt, submitted answer, model, session and budget before showing the recheck separately. Use fresh folders for each revision.

There are five pauses of 90 seconds each. The final answer goes straight to the report barrier. The interval lets work overlap the writing time. A faster typist or a backlog can leave more unanswered grading requests. For a burst test use a fresh folder and `--interval 0`. Time the interview and the report separately. The repeatability check takes one previously high and one previously low instance of each identical primary that crossed 70. Each is graded with a fresh store in a separate sweep. This checks previously observed discrepancies only.

## Reading the data

The 100 cases cover ten roles crossed with ten career histories, including first-year through final-year students and 2, 3, 5, 9 and 13 years of work experience. Each role gets ten answer patterns. There are no measured cognitive scores. Stage and style describe fictional inputs. Do not interpret results by group as an estimate about people.

The interviews share prompts and answer fragments. Each has four primary questions and two response-dependent probes. The fixture asserts a prompt fragment before using each primary response. A changed prompt needs a new response that fits its meaning. The initial paired run predates a correction to the product-manager interview's last question. Historical reports keep the original text. The current fixture follows the revised prompt.

The controls compare deliberately flawed, uncertain, concise and detailed responses. A detailed response can miss a requirement. A short answer may suffice. No style is an independent human label. The export uses a 70-point interview threshold for the primary-question counts and 75 points for lesson grades. A lesson also has dimension-specific readiness rules. Do not convert these counts into human agreement, satisfaction or a hiring decision.

For real feedback, use scripts/pilot_review.py init with an empty private folder. Keep participant forms separate from the rehearsal data. Use prepare after checking consent and redaction, then merge the independent reviewer files. The existing scripts/pilot_grading.py audit accepts the resulting private/reviews.jsonl. The isolated-answer audit and an in-context report review answer different questions. Both matter for the batch path.
