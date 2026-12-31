# How Mocklith chooses interview questions

**Enabled by default for newly generated built-in plans.** Existing interviews keep their saved questions. Custom providers use their own planners. To return to the previous rules, set `MOCKLITH_TOPIC_SEARCH=false`, keep `MOCKLITH_TOPIC_RANKER=false`, and restart the API. No user API key is required.

## Paired results on job descriptions

The automated reviewer rated more questions directly relevant in each sample. Both uncertainty intervals include zero. These estimates fall short of the requested 95% and cannot establish human-rated accuracy. [See the aggregate results, including occupational groups and control ratings](interview-topic-search-results.json).

| Sample | Original direct | Revised direct | Change and 95% employer bootstrap interval | Off-topic, original to revised |
| --- | ---: | ---: | --- | ---: |
| 24 development jobs | 316 / 360 (87.8%) | 322 / 360 (89.4%) | +1.67 points [−1.52, +4.44] | 17 to 15 |
| 24 additional postings | 288 / 360 (80.0%) | 303 / 360 (84.2%) | +4.17 points [−0.56, +9.44] | 29 to 26 |

The additional sample had four postings in each field. Direct ratings rose from 44 to 55 in commercial roles, 50 to 57 in business and 53 to 55 in quality and security. Data and AI held at 45. Software fell from 44 to 43 and engineering from 52 to 48. Each group has only 60 questions clustered into four interviews. Judge disagreement and the small number of jobs limit what can be inferred by field.

On the additional postings, 11 interviews improved, 9 tied and 4 regressed. The local Qwen reviewer changed its label on 31 of 220 repeated questions. It correctly labeled 33 of 48 controls in each arm. The next dataset should contain paired judgments by people who know the role, with the specific source span, alternative acceptable topics and a reason for each rejection. Separate missing evidence from unsupported decisions and reserve new employers for a blind review. Avoid further tuning on these two samples.

## Why a million examples still missed the job

The earlier dataset contained one million comparisons, generated from 48,708 role and duty combinations and 291 training phrases. All the alternatives came from a closed set of 97 topics. The task was to pick a preferred topic over one rival. A full interview asks a different question. Does the person actually own this work, which decisions would assess it, and how many different decisions can the available time accommodate?

Only 43 of 97 expected topics reached the old selector on single-duty examples. Even a perfect ordering of that list would have missed the remaining 54 targets. The old ranker could also promote a weak question because its title or surrounding duties sounded right. Its original [paired review](interview-topic-ranker.md) fell from 316 to 310 direct questions out of 360.

## Research and design decisions

| Failure mode | Evidence and design decision |
| --- | --- |
| A phrase has no literal rule match | [SkillSpan](https://aclanthology.org/2022.naacl-main.366/) treats skill extraction as a span-level problem. Search the actual assignment, avoiding a document-wide bag of tools. For example, coordinating with an API team does not establish API ownership. |
| A ranker cannot select a missing topic | The [two-stage skill retrieval study](https://ceur-ws.org/Vol-4046/RecSysHR2025-paper_5.pdf) measures retrieval and ranking separately. Retrieve before filtering, report both candidate coverage and the first choice, and evaluate complete interviews separately. |
| Exact matching drops paraphrases, while similarity alone overreaches | [BEIR](https://arxiv.org/abs/2104.08663) compares sparse, dense and reranked retrieval on diverse tasks. [Hybrid search](https://www.elastic.co/docs/solutions/search/hybrid-search) combines complementary evidence. Here, normalized terms and inverse topic frequency anchor a candidate. A small semantic table and trained weights strengthen it. A title by itself cannot add a topic. |
| A generic reranker sounds promising but costs more | The [Sentence Transformers retrieval guide](https://sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html) describes reranking a shortlist. Two retrieval-trained cross-encoders actually made this development task worse. Keep the cheaper path. |
| A small client cannot afford per-duty transformer inference | [Model2Vec](https://huggingface.co/blog/Pringled/model2vec) shows how static lookups can replace contextual encoding for some tasks. Mocklith uses a narrower projection from vocabulary terms directly to this topic inventory. It runs without a new Python dependency or network request. |
| A topic is plausible but a specific scenario invents responsibility | [OPM's structured interview guide](https://www.opm.gov/policy-data-oversight/assessment-and-selection/structured-interviews/structured-interviews) starts with job analysis and job-relevant competencies. Require evidence of the particular decision, such as third-party access for a vendor access scenario. Offer concrete work samples before generic follow-ups. |
| A role is absent from the taxonomy | The original planner's duty, specialist and fallback paths remain available. A low score cannot create a new profession. The 97-label English inventory still limits coverage, especially for rare trades, mixed-language posts and disjoint responsibilities in a single bullet. |
| Automated ratings change on identical questions | Research on [position bias in model judges](https://arxiv.org/abs/2406.07791) motivates separating reviewer variability from planner improvement. Freeze the two question sets, reuse identical plans, check unchanged questions within edited interviews and retain the original negative controls. Independent human judgments remain necessary. |

### How small models help

[Telegram's TinyASR model card](https://huggingface.co/TelegramMessenger/TinyASR) describes speech recognition. Audio goes in and text comes out. Individual INT4 Zipformer language packs download at about 30–38 MiB and consume about 100 MiB of memory. The [training recipes](https://huggingface.co/TelegramMessenger/TinyASR/blob/main/train/README.md) distinguish full-precision training, quantization-aware training and compact runtime export. Download size does not tell us training cost or the quality of an interview.

The transferable idea is specialization. For Mocklith, the bounded task is routing an assignment to an existing competency and a realistic decision. The original trained weights occupy 447,798 bytes. The new static index adds 52,342 bytes. Together they occupy 500,140 bytes in the package, excluding Python, the rest of the app and any conversational model. This change does not train a speech model or alter answer grading or live follow-up generation.

## Experiments

We evaluated each retrieval model on the same 97 development phrases, one per topic. We searched three training sentences per topic, taking the best sentence match. The cross-encoders rescored the top five MiniLM topics. Timings are batch averages on this Mac with documents already encoded, excluding model load. Model files already existed in the separate job-fit workspace.

| Retrieval method | First of 97 | Within top three | Within top five | ms per query |
| --- | ---: | ---: | ---: | ---: |
| [MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) | 82 | 96 | 96 | 3.53 |
| MiniLM with TinyBERT reranking | 63 | 90 | 96 | 5.43 |
| MiniLM with MiniLM cross-encoder reranking | 70 | 92 | 96 | 26.81 |
| BGE-small | 70 | 90 | 95 | 5.77 |
| E5-small | 69 | 87 | 93 | 7.12 |

### What the app actually runs

The offline exporter embeds each topic name and three training phrases with the existing quantized MiniLM. It averages them into a vector for each topic, removes common components, and compares 21,483 words to those vectors. It retains 6,200 words with sparse associations and stores up to four integer weights per word. The fourth phrase and applicant data never enter this export. This compression discards word order, so the app checks ownership and context separately.

At selection time, shared terms, their specificity, the strongest matching phrase, the static associations, the trained linear model and family compatibility all contribute. These are heuristic scores, not calibrated probabilities. Only strong matches close to the best result can extend the original choices. The role alone cannot qualify a candidate. The previous experimental reranker stays off. Existing specialist and ownership checks still apply, with extra controls for ambiguous tasks.

| Development check on 97 duties | Target offered | Target first | Mean candidate topics |
| --- | ---: | ---: | ---: |
| Original workflow | 43 | 29 | 1.57 |
| Word matching plus revised rules | 80 | 74 | 2.03 |
| Add the static semantic table only | 85 | 80 | 2.09 |
| Add the million-example model only | 92 | 88 | 2.25 |
| Combine both | 95 | 91 | 2.26 |

The combined path offered the target for 97.9% of these duties and selected it first for 93.8%. The test was used during development. It credits only one authored topic even when another could be defensible. It does not measure the quality of a 15-question interview. On 970 warm candidate calls per version, the revised path took 1.70 ms at the median and 5.06 ms at the 95th percentile, compared with 0.73 ms and 2.24 ms originally. Timings include interference from concurrent local work.

## Verification protocol

The previous and revised planners received the same descriptions, browser parser, 60-minute duration, skipped profile and 15 primary questions. The original job sets, scoring rubric, shuffled controls, local Qwen model, model digest validation and employer bootstrap were retained. A third set excludes earlier titles and near-duplicate five-word sequences while preserving the six occupational groups. The 24 additional jobs represent 23 employers. All 23 employers appeared in previous samples. This is a test on new postings, with no claim of employer independence.

Two interpretations matter. If the target is missing, inspect scope extraction, retrieval and the exclusion that removed it. If the right topic appears but the question is wrong, review the actual decision being tested, whether the role owns that decision, and whether a later question repeats it. Additional random pair comparisons provide little information about either problem.

## Operational checks and reproduction

The complete API suite passed with the revised planner enabled. In the local archive, 8,548 plans across 2,137 postings met their duration and question budgets and had distinct competencies and prompts. A separate run appended interview scheduling, benefits and employer technology copy in turn to all 2,137 descriptions. None of those 6,411 edits changed a plan. These checks establish structural behavior for the specified fixtures. They do not grade relevance.

The static index and prior weights are included in both the Python wheel and npm package. Only offline model comparisons and rebuilding the static table need the job-fit ONNX environment. Its dependencies, model identities and checkpoints are in the separate job-fit project. The packaged app does not need that environment.

Run these checks from `apps/api` with the API project environment, local job archive and web dependencies. The original experimental ordering flag stays disabled in both arms. Use a new directory for each cohort. Plan freezing, validation and scoring use the existing scripts.

```sh
export PYTHONPATH=. MOCKLITH_TOPIC_RANKER=false
python -m scripts.interview_ranker.report_retrieval
export MOCKLITH_TOPIC_SEARCH=true
python -m pytest -q
python scripts/replay_plans.py
python scripts/replay_plans.py --distractors

for cohort in 2 3
do
  pair="../../services/job-fit/private-descriptions/another-run-$cohort"
  export MOCKLITH_TOPIC_SEARCH=false
  python -m scripts.compare_interviews freeze "$pair/before" --cohort "$cohort"
  python -m scripts.compare_interviews score "$pair/before" --cohort "$cohort"
  export MOCKLITH_TOPIC_SEARCH=true
  python -m scripts.compare_interviews freeze "$pair/after" --cohort "$cohort"
  python -m scripts.compare_interviews score "$pair/after" --cohort "$cohort" --reuse "$pair/before"
  python -m scripts.compare_interviews summary "$pair" --cohort "$cohort"
done
```

The local reviewer requires the original Ollama model. An interrupted score command can be resumed with the same inputs. For the offline model comparison use `scripts/interview_ranker/compare_encoders.py` with the job-fit Python environment. Running `scripts/interview_ranker/distill.py` in that environment replaces the index. Recheck the plans after any change to the model, topic bank or index.
