# V4 skills-only evaluation

V4 combines the frozen ARM MiniLM encoder and v3 projection with a 9.7 KiB multinomial tag classifier. The optional API selects roles-v4 by default. For standard requests, V3 still scores listing context. The API supplies separate skill affinity values and Mocklith uses them after user preferences and the existing fit score, before freshness, within the same shortlist priority and newness group. Partial batch failures disable this tie-breaker. An earlier experiment directly adding a small skill bonus to the semantic score dropped correct assignments from 4,845 to 4,835 on the alternate profiles, so that experiment was discarded.

## How much changed

The task assigns a job to the closest of ten example profiles. Job titles provide the expected category and are withheld from skills-only inputs. A role match does not establish applicant eligibility. The figures below use the same candidate profiles across versions.

| Skill inputs | Original profiles | Alternate profiles | Generic profiles | App profiles from v3 |
| --- | ---: | ---: | ---: | ---: |
| 5,000 historical lists, V3 | 2,441 | 2,290 | 2,477 | 2,399 |
| 5,000 historical lists, V4 | 3,059 | 3,043 | 3,010 | 3,032 |
| 154 descriptions, original extractor and V3 | 89 | 85 | 88 | 83 |
| 154 descriptions, original extractor and V4 | 100 | 100 | 97 | 102 |
| 154 descriptions, expanded extractor and V3 | 127 | 127 | 122 | 125 |
| 154 descriptions, expanded extractor and V4 | 131 | 132 | 129 | 131 |

For the alternate profiles, 3,043/5,000 (60.86%) is below the 65% goal. The correct profile appeared in the top three 4,189 times versus 3,698 before. Gains varied. In the historical skills-only test, recruiting got 2/233 and QA 87/379. Sparse tags are insufficient evidence for automated decisions. The 5,000 postings have 2,208 distinct skill strings and their missing descriptions cannot be recovered by rescoring tags.

The separate description check reused the 154 descriptions from the earlier development benchmark. It extracted at least one skill for 150 jobs versus 125 before. Zero-skill rows count as misses. Descriptions can repeat a role name and the new domain terms can be very close to the expected role. These are development results on a small, nonrepresentative set, not a forecast for all jobs. Duties were detected on 145 descriptions and experience on 97. Those are extraction counts, not independently verified correctness. Neither duties nor years were supplied to skills-only scoring.

## Data and method

The training split had 1,972 postings with nonempty tags. Another 145 curated single-skill examples support new domain terms. The classifier learns 157 features across ten role categories. Class weighting, regularization and the blend were selected on 493 validation jobs with tags. This validation subset lacked product design. The original employer split and IDs were preserved. There was no training on personal data. The comparison uses cached embeddings and shared query vectors, while live quantized batch results may vary slightly.

The web extractor uses a dictionary prefix tree, curated aliases and the existing patterns. It includes 4,999 multiword examples from the [O*NET® 31.1 Software Skills file](https://www.onetcenter.org/dictionary/31.1/csv/software_skills.html). See the [data attribution and license](../../apps/web/public/onet-notice.txt). The broad vocabulary and the smaller learned classifier serve different purposes. Newly ingested listings and newly parsed résumés receive expanded tags. Refreshing only the model leaves stored tags unchanged.

## Run and reproduce

Build the web app and scoring service together. Set FIT_ADAPTER=roles-v3 to roll back the scorer. Existing clients can keep using the original profile and jobs fields. Optional skill_tags must have one array per job, at most 50 tags of 40 characters each. To compare skills alone, send skills_only=true with nonempty skill_tags. The server ignores job strings in that mode. Its ranking scores do not use the regular strong-fit cutoff. The web shortlist uses the ordinary mode and its 0.48 threshold.

Use the static employer database and role cache described in the [V2 instructions](ROLE-BENCHMARK.md), with DB and CACHE pointing to the corresponding files. Work from services/job-fit in a source checkout with web dependencies installed. The skills benchmark compares the checked-in skills-v4.safetensors. The separate training command regenerates a candidate file for verification.

```sh
work=$(mktemp -d)
python masked_data.py "$DB" "$work"
../../apps/web/node_modules/.bin/vite-node extract_eval.ts "$work"
python train_skills.py "$work/masked.npz" "$work/candidate.safetensors"
python evaluate_skills.py "$work" "$CACHE" "$work/report.json"
python check_http.py
FIT_ADAPTER=roles-v3 python check_http.py
```

Keep the temporary description and feature files private. Only aggregate counts and hashes are stored in [skills-results.json](skills-results.json). To rebuild the dictionary, run python build_vocabulary.py with the downloaded O*NET® 31.1 software_skills.csv path.
