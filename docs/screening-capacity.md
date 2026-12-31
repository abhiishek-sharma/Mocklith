# Screening and grading capacity

## Request flow

1. The desktop preview applies eligibility rules, then groups duplicate profile and job pairs. Pairs that could reach confirmation go first. Reposts retain independent eligibility checks.
2. The server posts up to two distinct pairs to the private scorer with `Prefer: respond-async`. It accepts a direct score array from an older server. The new service returns HTTP 202 with an opaque ticket. The desktop server polls the same private origin every time, sending only the ticket in the body. A poll waits up to three seconds. The ticket never enters the candidate's browser or a URL.
3. The process admits up to 24 running or queued previews. Each gets one pair per turn. Equal in-flight computations can share work. Completed results can be consumed once, and expire after 15 seconds unclaimed. The service keeps up to 48 tickets. Abandoning a preview releases queued work when the last waiter leaves. A native call already running must finish. The service limits each ticket to 135 seconds. The desktop's total preview deadline is still 150 seconds.
4. Only fully validated scores from successful batches can produce suggestions. A timeout or capacity error leaves outstanding pairs in manual review. Malformed scores invalidate the preview's model results. A score never overrides hard rules or submits a job. The existing local desktop restriction and user confirmation remain in force.
5. The lighter ranking endpoint and reranker share one separate executor so ONNX work cannot block the HTTP event loop. A full search queue rejects additional requests. The process stores no durable queue. Restarting it invalidates outstanding tickets safely. Run **one Uvicorn process per scorer origin**. A load balancer must route subsequent ticket polls to that same process. Do not scale this in-memory mode by adding arbitrary replicas behind a round-robin address.

## Deployment choices

For a pilot, keep live questions on a warm, private inference service. Use a separate machine for grading when possible. Run the screening worker outside that machine if contention remains. Independent queues on one laptop cannot guarantee CPU or memory isolation.

- `MOCKLITH_LOCAL_FIRST=true` enables eleven narrow, answer-specific probes for hosted follow-ups. Only one clear subject and detail match in a sentence can bypass generation. Ambiguous evidence goes to the model, with a maximum live generation budget of three seconds and a neutral skill prompt on failure. Coding submissions and topic switches skip the probe shortcut. Explicit provider settings retain their own path. This feature is disabled by default.
- `MOCKLITH_LIVE_REPLICAS` sets private Ollama origins for live interviews. The API falls back to local prompts under saturation.
- Set `MOCKLITH_COMPACT_INFERENCE=true` explicitly to try the compact path. Set `MOCKLITH_GRADING_URL` to a private Ollama origin serving the configured interview model to isolate short written-answer grading. It gets its own queue. A custom provider, long answer, code submission or full review still uses its original path. Only use a trusted operator-controlled origin. This server receives the selected interview text.
- For a separate screening host, follow the [private fit setup](../services/job-fit/README.md). Use a single authenticated process behind a private HTTPS gateway. Configure the same private `MOCKLITH_FIT_TOKEN` on the scorer and the desktop backend. Set `MOCKLITH_REMOTE_FIT_URL` to the private HTTPS origin and append `-f docker-compose.remote-fit.yml` after the pilot overlay. This disables the local scoring service by default. The remote scorer must have the application weights and `FIT_REQUIRE_APPLICATION=1`. Keep credentials out of client bundles, public logs and browser storage. The remote overlay does not enable Auto Apply on the public site.
- Test on the destination hardware before sending traffic. Check idle and busy latency separately, completed scores per second, review fallback counts, grading failures and time to first question. A 202 receipt is never a completed score. Preserve the hold if any feature fails.

## Rehearsal

Run from `services/job-fit` with its model environment active and an absolute path to the API environment's Python. Install both models in local Ollama first.

```sh
PILOT_API_PYTHON=/absolute/path/to/api/python python check_screen_load.py
```

Use the supervised command above. It needs 8 GiB of free space at startup and checks for at least 4 GiB once a second on the project, temporary and home volumes. These are precautionary limits for this diagnostic. The supervisor stops its own workload on low space. Existing Ollama processes are separate and may retain model weights until their keep-alive expires. Add `MOCKLITH_LOCAL_FIRST=true` to include local routing in the mixed run.

The scorer uses a random loopback port and test token. Each cohort starts a local mixed API simulation and a screening burst. Their startup times can differ. The test uses synthetic inputs. Each of 10 or 20 clients submits two short pairs and checks that only the relevant one reaches 0.90. This is an HTTP capacity check. It does not run the desktop, submit applications, establish real eligibility, or represent twenty long reports. The mixed script prints only synthetic examples. For scoring in isolation, omit `PILOT_API_PYTHON`. Run `python -m unittest test_screen_queue` to check cancellation, isolation, capacity and expiry.

## Independent grading check

From `apps/api` run `PYTHONPATH=. python scripts/pilot_grading.py --reviews /private/reviews.jsonl`. Use only consented, de-identified answers kept outside the repository. Inference runs through the local compact report service. The script logs indices, scores, timings and error categories. Keep reviewer identities pseudonymous. Each line should contain a unique candidate ID and a distinct question.

```json
{"candidate_id":"case-001","role":"Backend engineer","skill":"Caching","question":"How would you keep prices fresh?","answer":"I would invalidate after commit and add a short TTL as a backstop.","reviewer_a":"r1","reviewer_b":"r2","pass_a":true,"pass_b":true}
```

Have reviewers work independently and blind to model scores. A pass requires a relevant and technically sound answer with concrete evidence. Do not reward confident wording alone. Resolve disagreements independently and add a boolean `adjudicated_pass`. Never use these answers for training or prompt tuning before the evaluation. Include different job families, seniorities, lengths, and borderline cases. Review feedback for factual accuracy separately.

The proposed grading gate requires at least 100 independently passing and 100 independently failing answers. Each group's lower endpoint of the two-sided 95% Wilson interval must reach 90%. At 100 per group this requires at least 96 correct in each. Errors count as misses. Inspect results by role before expanding. This gate covers binary agreement only. It cannot certify feedback quality, job eligibility or live service capacity.

For the education diagnostic, use the [nkazi version of MohlerASAG](https://huggingface.co/datasets/nkazi/MohlerASAG/blob/main/README.md) based on short-answer grading data by Michael Mohler, Razvan Bunescu and Rada Mihalcea, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use the Hugging Face datasets-server rows API with dataset `nkazi/MohlerASAG`, config `raw`, split `open_ended`, length 100 and offsets 0 through 2200 in increments of 100. Save each unmodified response as `page<offset>.json` in a temporary directory. Run `PYTHONPATH=. python scripts/pilot_grading.py --mohler /path/to/pages`. The script selects one row per normalized question by deterministic hash, without using scores, and compares the practice pass threshold of 70 to a mean human grade of at least 3.5/5. It withholds instructor answers and labels from the model. The data are classroom answers and cannot satisfy the interview launch gate.

From `services/job-fit` run `python grade_reference.py /path/to/pages` and `python grade_comparison.py /path/to/pages` with the existing local encoder and reranker weights. These diagnostics read the same 23 pages and report aggregate counts only. Run them separately from load testing. No trained grader is exported. See the [results and limitations](launch-readiness.md#grading-against-human-marks).
