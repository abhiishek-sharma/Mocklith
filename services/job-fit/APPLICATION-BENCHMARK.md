# Auto Apply screening trial

**Use screening as an optional review aid. Keep all submissions subject to user approval.** No independent application-suitability labels are available. We cannot estimate 99% precision from these data.

## Model selection

For each job we paired a fictional candidate in the title-derived occupation with another in a related field. For example, a machine learning role was paired with a machine learning engineer and a data analyst. The question was which profile ranked higher. The alternative may also qualify. The candidate summaries and pairings are in [application_cases.py](application_cases.py). Titles and employers are omitted from the document field, although the description can repeat a role. V6 uses extracted skills. The rerankers additionally get a bounded excerpt of duties. This compares the three pipelines, including their different inputs.

| Pipeline | Selection wins / 48 | Separate test wins / 70 | Selection time for 96 pairs |
| --- | ---: | ---: | ---: |
| V6 skills | 41 | 64 | 0.29 s |
| BGE reranker base INT8 | 35 | 59 | 9.45 s |
| Qwen3 reranker 0.6B Q4 | 42 | 67 | 72.04 s |

These are single runs on an ARM64 Mac, excluding initial loading. V6 can reuse profile embeddings. Neither the absolute timings nor ratios establish Oracle throughput. Qwen recovered four V6 errors and introduced one on the 70-employer test. With only five disagreements we have little evidence of a consistent advantage.

The inputs are derived from the Djinni portion of [djinni89’s IT Job Postings Dataset](https://huggingface.co/datasets/djinni89/it-job-dataset-2023-2025) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Text may have been AI-modified. See [collection and processing](DESCRIPTION-COLLECTION.md) and the [V6 split](V6-BENCHMARK.md). One job per employer was selected. The 48 selection employers and 70 test employers come from the V6 holdout. The 120 training employers come from its training set. Neither the 70-job test nor the 1,000-job simulation is an independent recruiter evaluation.

## Adaptation

Qwen won the selection round. We froze the transformer and fine-tuned the final yes/no decision using a 1,024-dimensional additive weight update, a logit scale, shared skill count and intercept. The training objective combines binary and pairwise losses on 120 matched and 120 closely related alternative profiles. The export computes the final vocabulary logits only for the last token and exposes its hidden state. The input budget is 208 tokens for Qwen including its instructions, and 144 for BGE. Long descriptions are truncated. Deterministic eligibility checks run separately on available text.

On the 70 test jobs, the tuned head won 65 comparisons versus 67 before tuning. At the fixed 0.90 signal threshold, original Qwen flagged 16 of 140 candidate–job pairs, all matching the proxy label. Tuning flagged 30 pairs, 29 matching and one mismatching. This trades greater coverage for a false positive. [Detailed report](application-comparison.json). These labels measure role similarity only.

## Offline simulation

The [dry run](simulation-results.json) uses 1,000 distinct rich descriptions from the employer snapshot in hash order. Job links were stripped and the tool imports no browser or application client. The fictional applicant has three years of experience, works in India without sponsorship, considers remote work and targets AI, data and engineering. No minimum pay or contract-type restriction was assumed. The applicant is not a representation of the user's résumé.

In the [initial strict pass](simulation-strict.json), 231 out of 1,000 listings matched target roles, 109 also matched geography and 45 passed the first experience filter. Among those, 19 lacked clear experience requirements, 16 needed workplace or country verification and nine prompted a seniority check. Only one reached Qwen. Its score fell below the experimental 0.90 review threshold. There were 955 skips, 45 reviews, zero candidates for batch approval and zero submissions. A zero-candidate run has undefined precision. Low coverage is a serious limitation. The 0.90 threshold is a heuristic. Scores are uncalibrated.

The revised rules distinguish a conflict from an omission. A missing number no longer turns an inferred title seniority into a numerical cutoff. The model sees the job title, skills and duties or a short fallback excerpt. Missing information can still trigger a review flag. A local city match suffices for applicants who explicitly accept both local and remote arrangements when there is no sign of a remote restriction. An explicit workplace phrase such as “On-site” is separate evidence. A phrase such as “hybrid AI” does not establish a work mode.

The [revised simulation](simulation-results.json) had 231 role matches, 109 location matches and 53 jobs that reached scoring. Of those, five crossed 0.90. Two were selectable for user confirmation, one data scientist role and one MLOps role. Three had priority review flags for missing experience or unverified education and mandatory qualifications. In all, 947 listings were skipped and 51 held for review. Zero applications were submitted. The context and qualification rules were refined on this sample. It is a development exercise, not a new holdout. The same scoring inputs were checked before reusing the 53 cached scores for deterministic rule changes.

## Private trial and reproduction

Use the [existing authenticated server setup](README.md). In Jobs → Auto Apply, select **Screen matches before applying**. Check the skills against the actual résumé and set work rights, employment and pay preferences. Only eligible candidates with a strong score receive selectable tokens. Review and skip results stay outside the batch. A missing model or failed response withholds the affected batch. The normal manual approval flow is unchanged. Verify the uploaded PDF yourself. The PDF itself stays out of the model request. The role title, skill list and excerpts are sent to the configured fit server. Do not assume that all mandatory clauses or location restrictions can be parsed.

The [pinned artifacts](models-v7.json) use [Xenova BGE](https://huggingface.co/Xenova/bge-reranker-base) and [ONNX Community Qwen](https://huggingface.co/onnx-community/Qwen3-Reranker-0.6B-ONNX) with the [Qwen prompt](https://huggingface.co/Qwen/Qwen3-Reranker-0.6B). Qwen's quantized graph occupies 995,235,866 bytes before the export. For inference only, prepare the verified graph and tokenizer with the first two commands below using q4 alone. The Docker image excludes model downloads. Mount the prepared weights/v7-q4 directory read-only at /app/weights/v7-q4 in the rebuilt service with the graph and tokenizer readable by user 10001. Only last.onnx and tokenizer.json are needed there. The source checkout also keeps the unmodified model for comparison.

For the full experiment use the original private V6 data, DB, web dependencies and Python requirements with onnx 1.24.0. Work in services/job-fit. Regenerating the experiment replaces the candidate head and reports.

```sh
python fetch_v7.py bge q4
python export_application.py
python application_cases.py
for m in v6 bge q4; do python benchmark_apply.py "$m" select test; done
python application_vectors.py
python train_application.py
python train_application.py evaluate
python simulate_applications.py "$DB"
CHECK_APPLICATION=1 python check_http.py
```

Before considering unattended use, collect independent suitability judgments on a representative sample of applications that would actually be selected. Measure both precision and the fraction of suitable jobs missed. Include hard eligibility errors, duplicate submissions and form failures as separate checks. No unattended mode has been enabled.
