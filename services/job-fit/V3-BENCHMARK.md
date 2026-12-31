# Mocklith role adapter v3

The optional scorer defaults to roles-v3 on its next build. Update the web app too so it applies the 0.48 strong-fit cutoff for this adapter. FIT_ADAPTER=roles-v2 restores the previous projection and 0.45 cutoff. Existing experience and skill checks still apply.

## Decision

All four profile sets improved on the same 5,000 indexed jobs and 1,403 additional jobs. The last 941-job audit showed modest gains or a tie. The strongest gains were for QA roles where technical tools overlap with other roles. The 8-bit MiniLM encoder, CPU runtime and 3,840-weight projection size remain the same.

| Profiles | 5,000 jobs v2 → v3 | QA subset of 379 | Additional 1,403 | Final 941 | Description only of 154 | Title, tags and description of 154 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 4753 → 4806 | 298 → 325 | 1362 → 1366 | 907 → 912 | 132 → 131 | 147 → 148 |
| Alternate | 4772 → 4845 | 286 → 327 | 1360 → 1372 | 912 → 915 | 126 → 128 | 152 → 149 |
| Generic | 4583 → 4696 | 144 → 248 | 1315 → 1343 | 902 → 902 | 123 → 127 | 144 → 147 |
| App-extracted | 4647 → 4701 | 290 → 313 | 1336 → 1346 | 888 → 892 | 129 → 130 | 152 → 149 |

Each cell counts jobs where the highest-scoring profile out of ten agreed with the title-derived category. The profiles are examples, not actual applicants. The original 5,000 jobs and additional 1,403 informed development. They use distinct IDs and normalized title and skill combinations from employers held out from training. The final 941 were scored after training and came from the remaining listings in seven roles. QA, product design and data analysis were absent. Employer names can recur between evaluation sets. The 154 description checks overlap the employer pool and use the first 2,400 characters, truncated at 256 tokens. This evaluation does not measure real applicant suitability or hiring results.

The secondary set includes 132 QA jobs. With alternate profiles v2 and v3 both got 127 correct. With app-extracted profiles the count rose from 119 to 124. With generic profiles it rose from 83 to 112.

## False matches and tradeoffs

The web app uses a 0.48 cutoff for v3, derived by rounding up the 98th percentile of maximum similarities on 553 unrelated calibration jobs using ten development queries. The following counts are before the app checks experience or skills. For alternate profiles, 16 of 976 unrelated jobs reached the old cutoff with v3, versus 8 with v2. With the revised cutoff the v3 count dropped to 5. For app-extracted profiles the change from v2 to calibrated v3 reduced unrelated hits from 19 to 13, but 39 fewer correct pairs cleared the cutoff (4,651 to 4,612). Lower-scoring matches can still appear as stretches.

Across ten 20-job shortlists with 976 unrelated jobs mixed into the main pool, hits for generic profiles rose from 187 to 199, while app-extracted results slipped from 200 to 199. The other two profile sets stayed at 200. These are retrieval checks on curated examples. There is no guarantee of the same precision in production.

## Reproduce

Use the setup and static index from [the v2 run](ROLE-BENCHMARK.md). The training data adds 50 synthetic examples of role duties, tools and titles plus 102 shared tool combinations across engineering roles. The first attempt using just 50 examples still confused QA and infrastructure work, so the second pass added tool overlap. The training process uses only training embeddings to fit weights and selects regularization and scale on validation and calibration data. Running v3 training twice produced identical projection arrays.

Run from services/job-fit with DB set to a static index path and the runtime packages installed. The older v2 commands continue to generate v2 weights. To test in isolation, run the following in a separate checkout because the comparison loads the two included adapter files by name.

```sh
work=$(mktemp -d)
python role_data.py "$DB" "$work/roles.npz"
python background.py "$DB" "$work/background.npz"
python description_check.py "$DB" "$work/descriptions.npz"
python holdout.py "$DB" "$work/additional.npz"
python train_roles.py "$work/roles.npz" "$work/background.npz" "$work/candidate.safetensors" --version v3
python compare_versions.py "$work/roles.npz" "$work/background.npz" "$work/descriptions.npz" "$work/additional.npz" "$work/comparison.json"
python check_http.py
FIT_ADAPTER=roles-v2 python check_http.py
```

Comparison checks the source snapshot against the stored hashes. Different snapshots require a new baseline. [Aggregate results](roles-comparison.json) contain per-role counts and the sample hashes.
