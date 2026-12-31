# Mocklith question relevance, 30 December 2026

**308 of 360 primary questions (85.6%)** received a direct relevance rating on 24 new jobs. The previous planner received 308 of 360 (85.6%) on the same jobs. Reaching 95% in this sample requires at least 342 direct ratings. A single automated review cannot establish human-rated accuracy or a comparison with competitors.

| Measure | Previous planner | Revised planner |
| --- | ---: | ---: |
| Direct questions | 308 | 308 |
| Generic or loosely relevant | 31 | 29 |
| Unrelated, unsupported or incoherent | 21 | 23 |
| Interviews with at least 14 direct questions | 11 | 9 |
| Interviews with all 15 direct | 2 | 5 |
| Interviews with any off-topic question | 15 | 14 |
| Correct negative control labels out of 48 | 40 | 34 |
| Negative controls marked direct | 8 | 10 |

The paired difference was +0.0 percentage points. Resampling all the jobs from each employer together 5,000 times gave an approximate 95% interval of -4.6 to +4.9 points. 10 interviews improved, 4 tied and 10 regressed on the direct count. The interval measures variation within this sample and cannot correct systematic reviewer errors.

| Posting group, 60 questions each | Previous direct | Revised direct | Revised generic | Revised off-topic |
| --- | ---: | ---: | ---: | ---: |
| Business | 53 | 54 | 4 | 2 |
| Commercial | 53 | 49 | 6 | 5 |
| Data and AI | 54 | 55 | 3 | 2 |
| Engineering | 49 | 52 | 6 | 2 |
| Quality and security | 50 | 51 | 4 | 5 |
| Software | 49 | 47 | 6 | 7 |

## What changed

The local parser rejoins text broken across PDF lines and separates hiring logistics from job responsibilities. The planner first looks for decisions supported by both the role and the task. It gives distinct duties priority, then chooses unused, concrete decisions before falling back to general prompts. For example, a QA analyst can get a SQL task about finding duplicate records after a UI test passes. A reporting analyst can get a task about tied timestamps and accounts with no events.

On the 54 development postings, use of the eight broad fallback prompts fell from 158 to 23 out of 810. These counts describe question selection only. No additional model call is needed to generate a primary interview plan.

## What the benchmark covers

The archived sample contains four English-filtered postings from each of six title groups. The [sampler](../apps/api/scripts/compare_interviews.py) excluded all previously reviewed titles and descriptions with at least 60% overlap of five-word sequences relative to the smaller set. These 24 jobs come from 22 employers, all represented in earlier reviews. The [previous 87.2% recheck](interview-relevance-paired.md) used different postings. Only the paired rates above use the same job inputs.

The browser parsed each title and description and the default hosted planner built a 60-minute mixed interview with no background supplied. The two frozen versions reproduced all 720 questions. The [unchanged local reviewer](../apps/api/scripts/review_interviews.py) saw the original job and a shuffled list of 15 primary questions plus two negative controls. The model, digest, rubric, order seed and settings were identical. Version names and expected labels were hidden. The controls were a generic strengths question and an unrelated harpsichord question. No positive controls or expert labels were available.

For the same job and same question text after whitespace normalization, the model changed its rating on **26 of 123** comparable items. Questions were rated in batches, so neighboring questions and position could change. The main results retain all ratings. The [aggregate report](interview-relevance-context.json) includes the transition counts. Two independently shuffled local packets contain 672 items each for future human review. No human review took place. The review covers primary questions only and does not measure answer grading, follow-ups or job matching.

## Corrections after review

The blind comparison tied. We then found that "developer" could lead to server reliability questions for someone who designs courses, while prospect research could become a statistical exercise. We tightened the conditions for those prompts and added questions about learning design, lead qualification and detection coverage. Seven plans changed. All seven were rescored, with the original ratings retained for the other 17 identical plans.

The current version received **316 of 360 direct (87.8%)**, 27 generic and 17 off-topic ratings. 11 interviews had at least 14 direct questions and 12 had at least one off-topic question. The reviewer matched 32 of 48 negative controls exactly, marking 13 direct. These results describe a recheck of jobs that informed the fixes. They cannot establish an improvement on unseen roles.

The biggest measurement problem is disagreement on identical questions. Before optimizing further against this reviewer, two people familiar with the roles should independently label questions against the job text, then reconcile disagreements and test the planner on new employers.

## Separate robustness checks

We appended each of three fixed sections separately to 2,137 job descriptions. We compared the ordered competencies and prompts or coding task names of the resulting 60-minute plans. Identical input analyses give identical plans by construction. A changed analysis was verified by generating both plans. Adding instructions for an interview and a Python screening demo changed 232 previous plans and zero revised plans. The benefits and employer technology paragraphs changed zero plans in either version. This tests these particular additions.

All 8,548 plans in the four-duration structural replay met the expected time and question budgets, with distinct competencies and prompts or coding task names. These checks do not grade relevance.

## Reproduce

Run from apps/api with the project environment, local archive, web dependencies and the same Ollama model. Use a new private output directory. The tested cohort must now be treated as development data for future changes.

```sh
export PYTHONPATH=.
PAIR=../../services/job-fit/private-descriptions/new-replay
python scripts/compare_interviews.py freeze "$PAIR/before" --cohort 2
python scripts/compare_interviews.py score "$PAIR/before" --cohort 2
# Change to the revised planner.
python scripts/compare_interviews.py freeze "$PAIR/after" --cohort 2
python scripts/compare_interviews.py score "$PAIR/after" --cohort 2
python scripts/compare_interviews.py summary "$PAIR" --cohort 2 --blind
# Switch to the post-review version for the separate recheck.
python scripts/compare_interviews.py freeze "$PAIR/recheck" --cohort 2
python scripts/compare_interviews.py score "$PAIR/recheck" --cohort 2 --reuse "$PAIR/after"
python scripts/compare_interviews.py summary "$PAIR" --cohort 2 --recheck
python scripts/replay_plans.py
python scripts/replay_plans.py --distractors
```
