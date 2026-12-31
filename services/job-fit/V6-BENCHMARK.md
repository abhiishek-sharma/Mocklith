# V6 skill classifier fine-tuning

**Keep V4 enabled.** V6 corrected 32 assignments and lost 25 on the 5,000-job alternate-profile skills test. Top-three hits stayed at 4,189. The alternate profiles tied on the new employer holdout. Security improved from 227 to 240 matches out of 653. DevOps fell from 449 to 440 out of 653 and QA from 87 to 80 out of 379.

| Skills-only task | V4 | V6 |
| --- | ---: | ---: |
| Archived tags, alternate profiles | 3,043 / 5,000 | 3,050 / 5,000 |
| Archived tags, app profiles | 3,032 / 5,000 | 3,050 / 5,000 |
| Tags extracted from existing descriptions, alternate profiles | 132 / 154 | 133 / 154 |
| New employer holdout, alternate profiles | 166 / 203 | 166 / 203 |
| New employer holdout, app profiles | 167 / 203 | 169 / 203 |

The task assigns each listing to one of ten profile summaries. See [all four panels and per-role counts](v6-results.json). This measures agreement with job-title rules. It does not measure placement rates or the quality of an individual candidate's shortlist. In normal scoring the head supplies a separate skill tie-breaker. The semantic encoder, role projection and verdict thresholds are unchanged.

## Data and training

The new inputs are skills extracted from the Djinni subset of [djinni89's IT Job Postings Dataset](https://huggingface.co/datasets/djinni89/it-job-dataset-2023-2025/tree/cc13e05c1e92c1dc1b0aab8720b2a4fb730224db), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [source disclosure and transformations](DESCRIPTION-COLLECTION.md). Text may have been AI-modified. The new holdout is a development check on the same source. Neither this nor the previously inspected benchmark provides independent human labels.

The selection requires a named employer outside existing role splits, an eligible review ID, one unambiguous title rule, duties and two or more skills. It excludes matching snapshot bodies and repeated employer, role and skill combinations. Employer name normalization cannot guarantee complete entity resolution. The sample excludes multi-opening Hacker News posts, anonymous MotherDuck records and the employer snapshot. No new examples qualified for sales, recruiting or design.

An employer hash partition held out 203 listings from 118 employers. Fine-tuning used 774 new jobs from 493 employers, 1,972 prior training examples and 145 role vocabulary anchors. We initialized from the V4 classifier, extended its feature count from 157 to 221 and trained with class weighting and a penalty on deviations from V4. Random masking simulates sparse inputs and preserves duty-backed skills more often. Titles supply weak labels only. MiniLM stayed frozen.

The 493 prior validation jobs with tags determined the checkpoint, using the mean across two development profile panels with 70% macro and 30% overall accuracy. Product design was absent from validation. [Training summary](v6-training.json) records selection and hashes. A repeat run reproduced identical classifier tensors. The checkpoint is 14,192 bytes in addition to the existing encoder and projection.

## Run locally

Use the [private service instructions](README.md) with the updated web client. To test V6 add `-e FIT_ADAPTER=roles-v6` to docker run before the image name. Omit the flag to return to V4. No deployment is required for the offline checks.

For reproduction use the original DB, CACHE and work directory from [V5](V5-BENCHMARK.md) with the corresponding [private corpus and review IDs](DESCRIPTION-COLLECTION.md). The following commands replace the local experimental checkpoint and reports.

```sh
python prepare_v6.py "$DB" "$work"
python train_v6.py "$work"
python evaluate_v6.py "$work" "$CACHE"
python check_http.py
FIT_ADAPTER=roles-v6 python check_http.py
FIT_ADAPTER=roles-v6 FIT_RERANKER=tiny python check_http.py
```
