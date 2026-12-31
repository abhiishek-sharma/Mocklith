# Free early access

For the first supervised group use the [five-person beta instructions](five-person-beta.md). The 50–100 target below is a later phase.

The launch target is 50–100 invited candidates. There is no billing, seat counter or subscription gate. Candidates can explicitly send a single interview rating. This target does not establish simultaneous inference capacity.

## Run the model

For the simplest shared installation, configure the server as described in the README, including a private database, runner token, admin credentials, client origins and the browser-facing HTTPS API URL. Only publish the application and API through your authenticated pilot gateway. Do not expose the database, code runner, job ranker or Ollama ports. The optional Compose file starts Ollama, pulls both configured models into a persistent volume and waits for installation before starting the API.

```sh
docker compose -f docker-compose.yml -f docker-compose.quill.yml up -d --build
```

For a native API install, run Ollama on the same machine and install both models with `ollama pull llama3.2:1b` and `ollama pull qwen3.5:4b-q4_K_M`. Set `MOCKLITH_INTERVIEW_MODEL` to use another installed chat model with JSON schema support. The optional `MOCKLITH_OLLAMA_URL` identifies the operator's private Ollama server with a /v1 suffix. The API uses native chat for generation and the compatible model list for availability. A desktop installation runs its own API and needs a reachable model too. Never distribute an operator secret or expose Ollama directly to desktop clients.

Each API worker admits up to five live model calls and three analysis or grading calls. `MOCKLITH_LIVE_SLOTS` and `MOCKLITH_INFERENCE_SLOTS` control these independent limits. The models still compete for physical resources. Overload triggers local prompts for interviews and a retry message for heavy requests. Multiple workers multiply the limits.

The desktop launcher and Quill Compose overlay set `MOCKLITH_PREWARM_LIVE=true`. The API asks Ollama to load the live model with the same 2,048-token context as interviews and requests that it stay resident. Startup waits up to 45 seconds. Check `dependencies.live_preload` on `/health` for loaded, failed or disabled. This is the startup outcome. Later eviction is possible. Set the variable explicitly for a native API process.

A new browser sends an empty provider list. Only the API constructs Quill's internal connection. An existing enabled provider remains an explicit alternative and may bill its own account. Choosing a custom provider never silently falls through to Quill after an error. The browser keeps saved documents, applications, mock sessions and reports locally. AI requests include the selected source materials and answers. Retain no inference payloads in proxy logs. The job ranker is separate and uses its own private service token.

## Optional compact pilot

See [screening and grading capacity](screening-capacity.md) for the private queue, separate grader, remote scoring overlay and validation procedure.

Set `MOCKLITH_COMPACT_INFERENCE=true` on the API process or in the pilot Compose overlay to test shorter structured responses. It defaults off. The browser still sends no provider credentials. Explicit provider selections, code or long-answer grading and reviews with GitHub evidence retain their existing path.

The live model extracts exact spans from the start and end of long documents. It can miss facts in the middle. A résumé review selects one source line and a coaching focus. The downloadable draft uses the original wording. Candidates apply edits themselves. The configured interview model grades each answered question on a five-band rubric, with a coaching question and a fill-in answer outline. Its bands are practice scores, not calibrated hiring probabilities. The overall report has a 145-second deadline. One compact generation runs at a time per API worker with up to 24 admitted calls, including the active call.

To reproduce the synthetic checks from `apps/api` with the API environment active and both models in local Ollama, run the following commands. The mixed script launches one 10-person and one 20-person group. The grading scripts run sequentially. All three use disposable databases and loopback Ollama.

```sh
PYTHONPATH=. MOCKLITH_COMPACT_INFERENCE=true python scripts/pilot_mixed.py
PYTHONPATH=. MOCKLITH_COMPACT_INFERENCE=true python scripts/pilot_contrasts.py
PYTHONPATH=. MOCKLITH_COMPACT_INFERENCE=true python scripts/pilot_contrasts.py --challenge
```

To see how well the installed model tells sound answers from weak ones, run `scripts/check-accuracy.sh` from the repository root with Ollama running. It grades the same invented, labelled answers and resumes with the code of an earlier commit and with the current code, and prints both side by side. `REPEATS=3` gives a steadier result and takes three times as long.

To compare the smaller grader, set `MOCKLITH_INTERVIEW_MODEL=llama3.2:1b` for the contrast command. From `services/job-fit`, run `python -m unittest test_screen_queue` for the queue and `python check_screen_load.py` for a loopback load test with the application weights installed. Two scoring workers share the model when `FIT_THREADS=1`. The web client sends up to two distinct pairs per request within its existing 150-second preview deadline. An unavailable or invalid score still requires review.

## Interview latency

The hosted plan reuses the job and profile analysis. Llama 3.2 1B writes the opening during planning. The browser saves it with that interview, so Begin Interview needs no inference. Older plans use a role and competency prompt. For coding stages the API selects a curriculum task with starter code and tests.

Each answered question gets one live probe before the interview moves on. The live model sees a bounded excerpt of the latest answer or code and test counts. The next topic also gets prior answer context. Skips, coding task selection and closing bypass inference. If the model is unavailable, repeats a question, misses the next topic or exceeds the time limit, the API supplies a local prompt without retrying. A missing turn metadata object indicates that no model output was used.

Set `MOCKLITH_LIVE_MODEL` to select a locally installed instruction model. Set `MOCKLITH_LIVE_TIMEOUT` to tune the inference deadline in seconds (default 10). The deadline covers model work only. Check model licensing before distributing weights. Compose can keep two models loaded if memory permits. Measure peak memory and queue delays on the intended host.

Open feedback and choose **Review this answer** to request a separate Qwen review while practicing. This review stays in the drawer until the answer changes. The final report grades the transcript. A saved custom provider retains its existing generation and assessment flow.

## Five-person rehearsal

The [pilot results](pilot-results.md) cover local testing. For a shared pilot add `docker-compose.pilot.yml` after the two original files. Run `python3 scripts/verify-pilot-compose.py` at the repository root to check the combined configuration using disposable secrets. This checks service wiring only.

1. Use an ARM64 Linux host with Docker Compose supporting `!override`. Set `MOCKLITH_ENV=production`. Generate separate secrets for `POSTGRES_PASSWORD`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `CODE_RUNNER_INTERNAL_TOKEN` and `MOCKLITH_FIT_TOKEN` using a fresh `openssl rand -hex 32` for each. Store them outside the repository. Set the HTTPS web origin in `API_CORS_ORIGINS` and the browser-facing API base in `NEXT_PUBLIC_API_URL` before building.
2. Stage the verified `last.onnx` and `tokenizer.json` from [the scorer setup](../services/job-fit/APPLICATION-BENCHMARK.md) under `services/job-fit/weights/v7-q4/`. The scorer loads them from a read-only mount and fails startup if verification fails. Its loopback port is shared with the web container. Auto Apply remains desktop-only. A hosted scorer does not give desktop installs credentials or permission to submit applications.
3. The pilot overlay publishes web and API only on the host loopback. Put both behind an authenticated HTTPS gateway. Verify that a signed-out browser cannot access either service. Configure the gateway to pass streaming responses without buffering. Use the gateway's access list to restrict the first group to five accounts. No invite emails or accounts are created by these commands.

```sh
docker compose -f docker-compose.yml -f docker-compose.quill.yml -f docker-compose.pilot.yml config --quiet
docker compose -f docker-compose.yml -f docker-compose.quill.yml -f docker-compose.pilot.yml up -d --build
```

4. Verify the database, code runner, model preload and scorer before any invitations. Use the actual host to time a full mock interview with grading and resume review. The burst test below bypasses the gateway and grading. It makes no real applications.

```sh
cd apps/api
PYTHONPATH=. MOCKLITH_PREWARM_LIVE=true python scripts/pilot_load.py 5 50 100
PYTHONPATH=. MOCKLITH_PREWARM_LIVE=true python scripts/pilot_load.py --full 5
```

The scripts use temporary databases and loopback Ollama. The short burst checks planning, opening, one answer, streaming and early completion. Full mode finishes six answers and tests five synthetic votes. Inspect model counts as well as latency. A completed session can contain local prompts.

Candidates can select an optional rating after an interview and press **Send rating**. Only the category and consent are in the request body. The admin dashboard groups these as interview_helpful, interview_slow, interview_irrelevant and interview_unclear under By Feature. Counts represent responses, not distinct people. These are separate from background telemetry. Keep rehearsal results separate from real feedback.

## Verification before invitations

From apps/api with the API dependencies installed, run the following on the inference host. It uses synthetic customer success data and a throwaway operational database.

```sh
PYTHONPATH=. DATABASE_URL=sqlite:////tmp/mocklith-quill-check.db python scripts/check_live_questions.py
PYTHONPATH=. DATABASE_URL=sqlite:////tmp/mocklith-quill-check.db python scripts/check_quill.py
```

Time the cold and warm runs, then repeat with the expected concurrent interviews. Watch queue rejections, RAM, time to the next question, report completeness and unsupported resume claims. Keep daily index and ranker batches outside active interview hours on shared hardware. A successful local test is insufficient evidence to open the full pilot. Start with a small cohort and expand only after measuring actual response times and failures.

Ask volunteers whether the suggested jobs fit, which feedback changed their next answer, and how many applications reached interviews. Keep participation optional. Do not reuse candidate documents or interview transcripts for training without permission. Job matching model evaluation and remaining limitations are in [the V8 report](../services/job-fit/V8-BENCHMARK.md).

## Earlier Qwen-only baseline

The installed Qwen 3.5 4B Q4_K_M model completed a synthetic customer success interview through the FastAPI app with no provider credentials. A run under competing test workloads took 170 seconds for job analysis, 78 for background extraction, 136 for planning, 32 for the opening question, 59 for an answer, 182 for a report and 100 for a targeted resume review. These timings are specific to the test machine.

The first question assumed an unsupported customer segment. The revised prompt includes confirmed resume highlights even when the interview starts from a job description. It asks the model to frame unfamiliar situations as hypothetical. A separate run with one synthetic competency took 35 seconds to generate an opening question and 116 seconds to evaluate an answer. The question referred to the supplied 15 accounts. The model still returned an extra competency. Report code now excludes invented and repeated competencies, and the hosted model uses defined ten-point percentage bands. API tests cover those checks. These are functional checks with synthetic inputs. The accuracy of ratings against human interviewers and capacity on Oracle are still unknown.

## Scale rehearsal

Run from `apps/api` on a local machine with a Unix socket descriptor API, Uvicorn and the live model installed in local Ollama.

```sh
PYTHONPATH=. python scripts/pilot_http.py 1000
PYTHONPATH=. python scripts/pilot_http.py 1000 --warm
```

Each run starts an isolated copy of the production API on an ephemeral loopback port with a fresh SQLite database. The second command opens HTTP connections before starting the clock. Both disable startup preload, leave the actual model's initial residency unspecified and force local inference. The driver represents 40 networks with 25 tabs each using forwarded addresses from loopback. The app's normal rate checks remain enabled. In deployment, strip untrusted forwarding headers at ingress and only trust the actual proxy. Monitor the rate limits separately for large shared networks.

Both tests launch 1,000 tasks together. Compare client p95 with the time inside the API, peak in-flight requests, model-generated question counts and committed votes. A zero exit code checks session completion and rating delivery. It does not establish a latency or quality target. Watch for repetitive rule-based prompts, long tails and reduced model coverage. No account, portal login or employer submission is involved.

### Adding inference capacity

Set `MOCKLITH_LIVE_REPLICAS` to comma-separated private Ollama origins accessible from the API. For example, use `http://quill-a:11434,http://quill-b:11434` on an isolated service network. Install the configured live model on each replica first. The list replaces the live destination. Leave it blank to use the original single endpoint. The Compose overlay only provisions one Ollama service. Additional hosts must be supplied separately. Never route candidate data to a public, untrusted origin.

Each API process admits up to `MOCKLITH_LIVE_SLOTS` calls per listed server. Divide that budget across API workers sharing servers. The least busy available server gets the call. Transport failures temporarily remove a replica from selection. When all slots are busy, local questions can continue immediately. No score is invented. Heavy analysis and grading retain their own budget and use `MOCKLITH_OLLAMA_URL`. The pilot overlay uses one inference thread for the application ranker via `FIT_THREADS`. Keep scheduled scoring off the interview machines when possible.

For capacity planning measure sustained questions per second per host at the required p95 latency. A thousand candidates answering once per minute need about 16.7 follow-ups per second on average, before openings, grading and bursts. Test synchronized answers separately. Add capacity using observed throughput and validate a mixed run over the actual gateway with PostgreSQL, job analysis and grading before broad access.
