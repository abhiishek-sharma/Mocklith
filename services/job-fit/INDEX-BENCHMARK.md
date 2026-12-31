# Mocklith fit check on 5,000 indexed jobs

The adapter helped one set of candidate profiles and hurt another. Keep it experimental. For the ten new profiles it picked the expected role 148 more times, yet 331 previously correct jobs switched to the wrong role. Security fell from 381 to 268 correct out of 653. Machine learning rose from 445 to 503 out of 654.

| Inputs and profile set | Base top 1 | Pilot top 1 | Base top 3 | Pilot top 3 | Base / pilot hits among 200 shortlist slots |
| --- | ---: | ---: | ---: | ---: | ---: |
| Titles and skills, original | 3358 | 3352 | 4692 | 4690 | 189 / 190 |
| Titles and skills, new | 3603 | 3751 | 4694 | 4808 | 196 / 195 |
| Skills alone, original | 2007 | 1771 | 3367 | 3258 | 102 / 116 |
| Skills alone, new | 1872 | 2152 | 3184 | 3349 | 93 / 114 |

Top 1 and top 3 measure whether a job's expected role was first or among the three highest-scoring profiles. Shortlist hits measure the reverse direction, taking the top 20 jobs per profile. All comparisons use identical embeddings before applying the projection. At the raw 0.45 threshold with new profiles and titles, 3,075 of 4,077 pilot pairs agreed with the title label versus 1,389 of 1,633 base pairs. The threshold trades precision for coverage. The app also checks skills and experience separately.

## Scope

Read-only local employer snapshot, 2,121 distinct employer names, 5,000 distinct job IDs and 5,000 unique title and skill inputs. The sample requires skill tags and a single recognizable title category. It excludes repeated employer-title combinations and repeated normalized title and tag sets. Sampling rotates through ten roles to limit dominance by common roles. There are 2,208 unique skills-only inputs. The ten new profile descriptions cover the same roles as the ten training profiles.

Labels come from title patterns. Showing those titles to the model makes the task easier. This measures role agreement, with no evidence of candidate eligibility, real hiring success or performance on full descriptions. Exact ties in skills-only ranking can affect the results. No model updates were made.

On the local Mac, the 8-bit ARM encoder processed the title and skill batch in 20.38 seconds with a process peak of 208 MiB. The timer excludes model loading and database sampling. This is offline batched inference with shared embeddings.

## Repeat

From services/job-fit with the runtime dependencies and weights installed, run

```sh
python evaluate_index.py /path/to/employer-jobs.sqlite --size 5000 --out index-results.json
```

The JSON records the sample and weight hashes, role counts and disagreements. Changing the underlying snapshot will change the sample. Only aggregate results are saved.
