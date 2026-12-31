# Mocklith pilot without a paid model API

Research and local replay, 29 December 2026

**Granite now works as an optional source of written follow-ups.** Real requests in this test used synthetic answers only. Keep job scoring, grading, code and personal documents out of this transport. The operator configures the service once. No participant API key is required.

## Workers AI pilot

Use the [Cloudflare REST guide](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) to configure the operator account. Put `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_AI_MODEL=@cf/ibm-granite/granite-4.0-h-micro` in the private `apps/api/.env` when running the local API from its directory. For pilot Compose inject these three environment variables through a server-side secret manager. Never ship the file or the token with an npm or desktop build. A distributed desktop copy needs a separate hosted API for managed inference. Limit access to the pilot host and enforce account-level spending limits before wider use.

**Use Granite for follow-ups** appears on Practice and in the interview room. If the API is unavailable or Granite is disabled, the control explains why and offers a retry. Consent starts off. The setup choice carries over to the new interview once and resets on room reload. Enabling Granite pauses saved custom providers for that interview. A clear, narrow cue can select a local question first. Otherwise, only for a written follow-up, the API sends the role (100 characters at most) and a maximum of 900 characters of the current answer to the fixed Workers AI endpoint. Common contact details are masked. This is not full anonymization. A shorter excerpt can lose context. Attached code, prior turns and separate profile or résumé fields are excluded. Cloud errors, timeouts, repetitions and unsuitable outputs use local prompts. The 2.7-second cloud deadline includes network time. A 20-slot limit applies per process.

Run `PYTHONPATH=. python scripts/pilot_granite.py` from `apps/api` with a local API on port 8100. This intentionally calls the configured service using fixed examples. The optional browser smoke test in `interview-recovery.spec.ts` requires `MOCKLITH_TEST_GRANITE=1`. Other tests use fixtures or a disabled token.

| Synthetic burst | Turns with correct session and answer | Granite questions | Local questions | Questions mentioning expected topic | API p95 |
|---|---:|---:|---:|---:|---:|
| Initial, 10 | 10/10 | 10 | 0 | 7 | 2.28 s |
| Initial, 20 | 20/20 | 18 | 2 | 11 | 3.14 s |
| With local probes and stricter validation, 10 | 10/10 | 6 | 4 | 10 | 1.50 s |
| With local probes and stricter validation, 20 | 20/20 | 10 | 10 | 18 | 2.74 s |

The bursts use 20 distinct examples with ten repeated across sizes. The second iteration reran the same cases. It changed both routing and the prompt. The topic check is a hand-written keyword match, so it misses nuance and can accept an incorrect premise. For example, an answer about low customer activation received a question about low onboarding calls. Both remaining topic misses in the 20-turn retest were neutral local prompts. The real Chrome smoke test received a question about optimizing summation for large datasets after a running-total answer. No conclusion about report grading, full concurrent interviews or real candidate accuracy follows from these measurements.

## What other teams do

| Team | Published approach | What Mocklith can reuse |
|---|---|---|
| [LinkedIn Engineering](https://www.linkedin.com/blog/engineering/ai/building-the-next-generation-of-job-search-at-linkedin) | Does expensive computation ahead of time and trains separate retrieval and ranking models using a stronger teacher. | Compute vectors only for new or changed jobs during daily refresh. Retrieve cheaply, then spend model time on a shortlist. |
| [Talent.com and AWS](https://aws.amazon.com/blogs/machine-learning/from-text-to-dream-job-building-an-nlp-based-job-recommender-at-talent-com-with-amazon-sagemaker/) | Combines structured features and tuned sentence embeddings. Measures ranking offline and then tests behavior in product. | Keep location, experience, work rights and required skills explicit. Track misses alongside clicks and shortlist acceptance. |
| [Pariti, a recruiting marketplace](https://qdrant.tech/blog/case-study-pariti/) | A vendor case study describes a move from computing matches on a laptop to a maintained index of 70,000 profiles. The reported 22–40 ms is retrieval time only. | A small team can start with a local vector matrix. At 100,000 jobs, 384 float32 values per job require about 154 MB before metadata and index overhead. Benchmark this before adding a separate database. |
| [Indeed and OpenAI](https://openai.com/index/indeed/) | Indeed used a smaller tuned model for personalized match explanations. OpenAI reports 60% fewer tokens. | Generate an explanation only when someone opens a result. Never use a generated explanation to clear an eligibility check. |
| [HackerRank](https://www.hackerrank.com/blog/how-chakra-scores-an-interview/) | Separates the interview plan, live conversation and evidence-based report. Unobserved criteria stay unassessed. | Write expectations once per question. Check facts and code objectively when possible. Tie feedback to the transcript. |
| [OpenInterviewer](https://github.com/saber0830/open-interviewer) | An open-source project runs interview practice through Ollama on the user's device. | Offer local practice on supported computers. An example project establishes feasibility, not reliability or scale. |

## Which matching work can we actually save?

I replayed the existing V6 skills scores and the original Qwen reranker logits from the same seven fictional profiles. Each shortlist keeps the highest-scoring fraction of jobs for each profile, rounded up. The expensive model's existing 0.90 threshold defines a signal. No inference was rerun. Run `python replay_shortlist.py` in `services/job-fit` with the original private score caches.

| Top share per profile | Test pairs sent to Qwen | Expensive calls saved | Previous strong signals retained |
|---|---:|---:|---:|
| 10% | 18/140 | 122 | 7/16 |
| 25% | 37/140 | 103 | 11/16 |
| 50% | 72/140 | 68 | 15/16 |
| 75% | 109/140 | 31 | 15/16 |
| All | 140/140 | 0 | 16/16 |

On the separate 96-pair selection panel the top half retained 13/13 signals. One profile lost a signal on the 140-pair test. This measures agreement with an old model, not applicant suitability. V6 is experimental and the application uses V4 by default. The replay did not change production rankings. Use the top half to prioritize work in a shadow test. Keep the remainder searchable and available for manual review. Include a random sample of lower-ranked pairs in the independent review.

## Free hosted capacity for the live question only

[Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/) lists 10,000 neurons per account per day. [Text generation limits](https://developers.cloudflare.com/workers-ai/platform/limits/) list a default 300 requests per minute for standard models. Neither number guarantees interactive latency. The estimates below assume 100 daily interviews with six follow-ups each, 1,500 input tokens per request and 42 generated tokens, the current live limit. The input is a planning assumption. Include prompts, extra reasoning tokens and retries in real measurements.

| Hosted model | Estimated neurons per 100 sessions | Maximum whole sessions at an 8,000-neuron planning budget |
|---|---:|---:|
| [IBM Granite 4.0 H Micro](https://developers.cloudflare.com/workers-ai/models/granite-4.0-h-micro/) | 1,644 | 486 |
| [GLM 4.7 Flash](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/) | 5,867 | 136 |
| [Llama 3.3 70B](https://developers.cloudflare.com/workers-ai/platform/pricing/) | 29,162 | 27 |

Granite uses 1,542 neurons per million input tokens and 10,158 per million output tokens. The formula is `600 × (1500 × 1542 + 42 × 10158) / 1000000`. With 256 billable output tokens per call instead, Granite rises to 2,948 neurons and GLM to 10,541. Run `python3 scripts/pilot-inference-budget.py --sessions 100 --calls 6 --input 1500 --output 42` to change assumptions. No allowance here for transcription, grading, résumé review, infrastructure, storage or related services.

## Recommended rollout

1. Continue with synthetic prompts until candidate-facing data handling has been reviewed. Verify current model availability, rights for the intended use and actual dashboard consumption. No candidate API key. Do not distribute the operator token with the npm app. Limit concurrency, reserve 20% of the daily quota and switch to local prompts on overload, provider failure or budget exhaustion. Keep a local-only option.
2. Compare Granite and local Llama blind on the same prompts, including short answers, mistakes, incomplete answers and nontechnical jobs. Rehearse bursts of 10 and 20. Count timeouts, invalid questions, unsupported assumptions and fallback usage. A successful HTTP response does not establish question quality.
3. Obtain explicit consent before transmitting any answer. Minimize the excerpt, strip contact information, and keep résumés and application credentials local. [Cloudflare's data policy](https://developers.cloudflare.com/workers-ai/platform/data-usage/) describes standard inference retention, exceptions and stateful features. Keep content logging and caching disabled.
4. Use exact tests for code. For short technical answers compare required concepts, equivalent wording and contradictions against a reviewed reference. For behavioral questions check the candidate's action and evidence against the question-specific rubric. Return practice guidance without a numeric grade if evidence is inadequate. Test independently before exposing a score.
5. Follow the [capacity and validation procedure](screening-capacity.md) for separate private hosts and human review. Keep the experimental compact grader disabled by default. The free-hosting proposal has no measured production results.
