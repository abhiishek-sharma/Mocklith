# How well do interview questions match the job?

On 24 postings, a local reviewer classified **308 of 360 primary questions (85.6%)** as directly relevant after the planner update. The previous planner got 262 of 360 (72.8%) on the same postings. The increase was **12.8 percentage points**. An approximate 95% interval for the paired increase was 6.1 to 19.7 points, resampling whole employers 5,000 times.

This is a test of the default mixed interview with no candidate background, using 15 questions over 60 minutes. It measures alignment of questions to job postings. It does not measure answer grading, follow-up quality, job matching, hiring outcomes or competitor performance. Keep the 90–95% accuracy claim on hold.

| Result | Original | Revised |
| --- | ---: | ---: |
| Directly relevant | 262 | 308 |
| Generic or loosely relevant | 69 | 32 |
| Off topic, unsupported or incoherent | 29 | 20 |
| Interviews with at least 14 of 15 direct | 6 | 13 |
| Interviews with any off-topic question | 13 | 10 |
| Exact control classifications out of 48 | 34 | 39 |
| Negative controls labeled direct | 10 | 7 |

Of the 24 interviews, 15 gained direct questions, four tied and five lost direct questions. The largest gains were in software and business roles. Data and AI lost one direct question. The groups have only four interviews each.

| Posting group | Original direct out of 60 | Revised direct out of 60 |
| --- | ---: | ---: |
| Business | 45 | 57 |
| Commercial | 43 | 50 |
| Data and AI | 52 | 51 |
| Engineering | 36 | 45 |
| Quality and security | 47 | 52 |
| Software | 39 | 53 |

## What changed

The browser separates duties from company background, benefits, requirements and preferred tools. The planner distinguishes doing work from selling or supporting the product and working alongside specialists. It uses task-specific scenarios before broad questions. One example is a load testing assignment where the candidate investigates slow requests even though the average meets the target. Other roles can get a pipeline forecast, a disputed delivery commitment or a reconciliation with offsetting errors. These changes require no extra inference call.

## Limits of the comparison

The [earlier 80.3% review](interview-relevance.md) used different jobs. Those jobs became development examples. This comparison used 24 other titles with different descriptions from 24 employers. Ten employers were new to both the earlier development and test sets. The other 14 appeared previously. A filter excluded a description when it shared at least 60% of the smaller set of five-word sequences with a previous or already selected posting. The English filter, job title groups and length limits constrain representativeness.

Both versions used the same browser parser entry point and hosted planner path. We froze each version's questions and verified that regenerating them reproduced the saved text. The same local Qwen 3.5 4B model saw one posting at a time with 15 shuffled questions and two hidden negative controls. It received no version labels. The [rubric and inference settings](../apps/api/scripts/review_interviews.py) were unchanged. The reviewer sometimes approved unrelated questions and rejected plausible ones. It saw the same two controls repeatedly. There are no human labels or positive controls to estimate false negatives. The bootstrap describes sample variation only.

## Post-review checks

After inspecting errors, we corrected parsing of joined headings and sentences, removed benefits that had leaked into questions and separated data pipeline work from dashboard and API ownership. This changed 6 plans. We reviewed all questions in those plans again with the same model, reusing only the unchanged plans. Across the entire sample the current planner received **314/360 direct (87.2%)**, 32 generic and 14 off-topic labels. 13 interviews reached at least 14 direct questions. The reviewer classified 40 of 48 controls exactly and marked 5 negative controls direct. The sample had already informed fixes, so this is a regression result. The original paired result above is the better estimate of generalization.

The separate [structural replay](../apps/api/scripts/replay_plans.py) tested all 2,137 archived descriptions at 15, 30, 60 and 90 minutes. All 8,548 plans met their duration and question budgets and had distinct competency labels and prompts or coding task names. This check did not grade relevance.

## Running the evaluation

Use the local research snapshot, the project Python environment, the web dependencies and the same Ollama model. From apps/api, use a new private folder per experiment. Freeze the first version before changing the planner. Complete both versions before inspecting errors.

```sh
export PYTHONPATH=.
PAIR=../../services/job-fit/private-descriptions/new-comparison
python scripts/compare_interviews.py freeze "$PAIR/before"
python scripts/compare_interviews.py score "$PAIR/before"
# Switch to the revised planner.
python scripts/compare_interviews.py freeze "$PAIR/after"
python scripts/compare_interviews.py score "$PAIR/after"
python scripts/compare_interviews.py summary "$PAIR" --blind
python scripts/replay_plans.py
```

The cohort selection is deterministic. Reusing this snapshot now is a regression test. Reserve unseen jobs and employers for the next evaluation. For a separate post-review check, freeze to `$PAIR/recheck`, score that directory with `--reuse "$PAIR/after"` and add `--recheck` to the summary. Only identical postings, complete prompt lists, rubric, controls and model digest qualify for reuse. Run `--blind` once per directory to avoid overwriting a reviewer's work.

The [aggregate results](interview-relevance-paired.json) omit posting text. The two private review packets contain the same questions in independent random orders without scores or version names. Identical questions within the same posting appear once. Ask domain reviewers to mark each item directly supported (D), generic (G) or unsupported (X) and cite the relevant duty, then resolve disagreements before using those labels.
