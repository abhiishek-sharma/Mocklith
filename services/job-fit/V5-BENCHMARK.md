# Lightweight job ranking experiments

**Keep roles-v4 as the default.** BGE-small is worth evaluating on more descriptions. It put a direct match first for 18 of 20 examples but returned fewer relevant top-five cards than V4. The optional second passes also missed one more relevant card each. One query changes the first-place rate by five percentage points. These differences need independent review before promotion.

## Shortlist quality

The [development set](ranking_cases.py) uses 20 fictional candidate summaries and 50 jobs from the 154-description snapshot. I assigned relevance from duties before scoring, with 52 direct, 62 adjacent and 886 unrelated pairs. No recruiter validated these labels. The inputs include extracted skills and responsibility lines without an added title. Text can still reveal the role. The live app includes titles, preferences, eligibility checks and freshness, which are outside this model comparison.

| Model | Direct first / 20 | Relevant in top five / 100 | NDCG@5 | Direct recall@10 |
| --- | ---: | ---: | ---: | ---: |
| V4 semantic pass | 14 | 88 | .8707 | .9750 |
| TinyBERT alone | 17 | 79 | .8350 | .9708 |
| MiniLM cross-encoder alone | 18 | 80 | .8707 | .9833 |
| BGE-small | 18 | 85 | .8972 | 1.0000 |
| E5-small | 18 | 79 | .8667 | .9833 |
| V4 + TinyBERT | 16 | 87 | .8679 | .9750 |
| V4 + MiniLM cross-encoder | 17 | 87 | .8851 | 1.0000 |

NDCG rewards direct matches more than adjacent ones and discounts lower ranks. Both count as relevant. [Raw aggregates](v5-results.json) include reranking all 50 and limiting it to 30, which gave the same metrics. Each cross-encoder uses 192 tokens per pair. V4 uses the existing projected MiniLM similarity for its standard pass. The separate V4 tag classifier is used in the skills evaluation.

The [training script](train_ranker.py) fits a single relative weight for each frozen reranker using a regularized pairwise logistic objective. For each of 3,857 training jobs, three high-scoring incorrect role queries supply 11,571 hard negatives in total. Training uses title-derived categories and tags. The neural network weights stay frozen. No applicant outcomes or private résumés were used.

## Five thousand jobs

For ten alternate queries, we ranked 5,000 historical title and skill records. V4 and both blends hit the expected role in 200 of 200 top-20 slots. BGE hit 198 and E5 hit 184. The [retrieval check](retrieval-results.json) uses the top 100 candidates per query for cross-encoding. These are broad role labels, so perfect retrieval here says little about suitability for individual candidates. The 50-description and historical checks may overlap.

The [skills-only check](skills-v5-results.json) kept titles hidden. With alternate profiles, V4 still identifies 3,043/5,000 (60.86%) from stored tags. Where descriptions were available, refreshing the extractor gave 132/154 correct for the alternate panel, unchanged from V4. Original, generic and app panels scored 131, 130 and 130, respectively, versus 131, 129 and 131 before. These small samples cannot establish a general gain.

With exactly the same alternate profiles and titles hidden, [the encoder comparison](encoder-skills-results.json) gave V4 60.86%, BGE-small 32.96% and E5-small 28.06%. V4 includes domain training. The challengers used their published retrieval prompts without domain adaptation. Each distinct tag string was encoded once per challenger.

Only 2,208 unique tag strings occur across 5,000 listings. Of these listings, 2,463 share their exact tag string with a different expected role. Even choosing the most frequent label for every string using the test answers would yield at most 4,090/5,000 (81.80%). This is a diagnostic upper bound for assigning one fixed role per string on this snapshot. No test answers were used to train or serve predictions.

## Resource costs and rollout

Tested locally with ONNX Runtime CPU on an ARM64 Mac, two intra-op threads. TinyBERT adds a 4.5 MB model. MiniLM adds 23.2 MB. On 1,000 short candidate pairs the extra pass took 0.39 and 4.50 seconds respectively. Longer pairs cost more. Timings are single runs under varying load. Peak process memory includes the shared MiniLM runtime. No Oracle throughput or memory guarantee follows from these measurements.

See the [private-server setup](README.md) to try a single reranker. The ranking adjustment cannot turn a missing requirement into a match. Related tools supply limited evidence in one direction. For example, FastAPI can support REST API experience. Generic API experience does not establish FastAPI expertise. English requirement parsing deliberately skips alternatives and optional language. Recheck ambiguous postings manually.

Next, validate top-five relevance on independently graded, employer-disjoint and candidate-disjoint examples with permission to use the full descriptions. Measure latency and peak memory on the target VM before enabling a model. Keep personalization separate until consented outcome labels exist.

## Reproduce

Start in services/job-fit with web dependencies installed. Use the same private DB snapshot and CACHE as the [role benchmark](ROLE-BENCHMARK.md). Install requirements.txt and ONNX for BGE quantization. Commands use temporary feature files and overwrite aggregate reports in this directory. Keep the working folder private.

```sh
set -e
work=$(mktemp -d)
python fetch.py
python masked_data.py "$DB" "$work"
../../apps/web/node_modules/.bin/vite-node extract_eval.ts "$work"
python evaluate_skills.py "$work" "$CACHE" "$work/report.json"
cp "$work/report.json" skills-v5-results.json
for m in tiny mini bge e5; do python fetch_v5.py "$m"; done
for m in v4 tiny mini bge e5; do python benchmark_v5.py "$work" "$m"; done
for m in tiny mini; do python train_ranker.py "$DB" "$CACHE" "$work" "$m"; done
python compare_v5.py "$work"
python retrieval_check.py "$DB" "$CACHE" "$work"
python skills_check.py "$work"
for m in off tiny mini; do FIT_RERANKER="$m" python check_http.py; done
```

[Model revisions and checksums](models-v5.json) pin [TinyBERT](https://huggingface.co/cross-encoder/ms-marco-TinyBERT-L2-v2), [MiniLM](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2), [BGE](https://huggingface.co/BAAI/bge-small-en-v1.5) and [E5](https://huggingface.co/intfloat/e5-small-v2). Both rerankers use published int8 ARM graphs. BGE is dynamically quantized locally. E5 uses the published AVX512 VNNI graph via the CPU execution provider on this Mac. Quantization, batch composition and hardware may change scores slightly.
