# Mocklith role adapter v2

The optional scoring API now defaults to roles-v2. The 8-bit ARM MiniLM weights are unchanged. A 10 × 384 projection adds about 16 KB. Set FIT_ADAPTER=pilot on the scorer and restart for the prior weights. Inspect the adapter field returned by /score.

## What changed

The 5,000-job benchmark has the same sample hash as the [original run](index-results.json). Among ten alternate profiles, the new model chose the title-derived role on 4,772 jobs (95.44%), up from 3,751 (75.02%). This is a role recognition test. It does not measure whether applicants would be hired, meet eligibility requirements or get interviews.

| Alternate profile check | Base | Pilot | v2 |
| --- | ---: | ---: | ---: |
| Expected role first out of 10, of 5,000 | 3,603 | 3,751 | 4,772 |
| Expected role in top three, of 5,000 | 4,694 | 4,808 | 4,968 |
| Only skill tags, of 5,000 | 1,872 | 2,152 | 2,190 |
| Description only, of 154 | 115 | 129 | 126 |
| Relevant hits in top 20 per profile, of 200 slots | 196 | 195 | 200 |
| Unrelated jobs reaching 0.45 for any profile, of 776 | 2 | 32 | 5 |
| New unrelated challenge reaching 0.45, of 200 | 4 | 18 | 3 |

Shortlist hits rank 5,000 jobs plus 776 unrelated postings for each profile. The threshold is a raw similarity check before the app's mandatory skills and experience rules. Descriptions use the first 2,400 characters, truncated to 256 tokens, without an added title. Descriptions can name the role. These 154 descriptions may overlap the 5,000 and come from employers outside training and positive validation.

| Alternate profile | Pilot correct | v2 correct | Jobs |
| --- | ---: | ---: | ---: |
| Frontend | 210 | 278 | 287 |
| Backend | 368 | 598 | 654 |
| Machine learning | 503 | 644 | 654 |
| Data analysis | 384 | 384 | 388 |
| DevOps | 582 | 632 | 653 |
| Product design | 413 | 433 | 446 |
| Sales | 622 | 649 | 653 |
| Security | 268 | 635 | 653 |
| QA | 187 | 286 | 379 |
| Recruiting | 214 | 233 | 233 |

## Limits and sensitivity

The original profiles gave 4,753/5,000 versus the pilot's 3,352. The ten synthetic résumés passed through Mocklith's query builder gave 4,647 versus 3,158. A generic profile set gave 4,583 versus 3,313 but lost shortlist precision (187 versus 196 hits out of 200). In that set, a generic software engineer profile with testing tools returned only eight QA roles in 20 slots. The app now preserves explicit QA job titles and recognizes Selenium, Playwright and Cypress. Older saved profiles require re-extraction to get these tags. The old ten-phrase synthetic test also declined from 10/10 to 8/10.

The role labels come from patterns in titles visible to the scorer. Skills can be shared across jobs. The alternate profiles and the 5,000 postings have been used in prior analysis. The initial v2 pass exposed excessive unrelated matches, prompting a second training pass with background occupations. Treat these numbers as development benchmarks. A future release needs blind, independently judged candidate/job pairs and calibration beyond these ten role families.

## Training and reproduction

The original 5,000 listings were reserved before selecting the new training examples. Normalized employer names, listing IDs and normalized title and skill combinations separate the main train and test pools. Employer aliases and subsidiaries can escape name matching. The 2,121 original display names collapse to 2,119 normalized names.

The training script fits a class-balanced ridge projection to 3,857 indexed listings from 1,586 normalized employers, ten synthetic skill anchors, and 1,769 background jobs targeting zero residual. It appends the projected features to the frozen embedding and normalizes the result. The model selection objective adds macro recall and mean average precision and subtracts twice the unrelated hit rate at 0.45. Selection used 833 validation jobs and 553 calibration negatives. The 200 extra challenge negatives came from separate employers. No email, application outcomes or personal résumés were used.

Run from services/job-fit in a source checkout with the runtime dependencies, fetched weights, and a local employer index. Keep intermediate embeddings private. Use a new output filename to avoid replacing the included weights.

```sh
work=$(mktemp -d)
python role_data.py "$DB" "$work/roles.npz"
python background.py "$DB" "$work/background.npz"
python description_check.py "$DB" "$work/descriptions.npz"
python train_roles.py "$work/roles.npz" "$work/background.npz" "$work/candidate.safetensors"
python evaluate_roles.py "$work/roles.npz" "$work/descriptions.npz" "$work/background.npz" "$work/candidate.safetensors" "$work/results.json"
python check_http.py
FIT_ADAPTER=pilot python check_http.py
```

Use the same static snapshot across all steps. Live indexes change. The release's aggregate counts and hashes are in [roles-results.json](roles-results.json). No raw job texts are included.
