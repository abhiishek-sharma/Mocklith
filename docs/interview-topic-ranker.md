# Interview topic ranker · 30 December 2026

Mocklith can use a small local model to choose between interview topics for the same responsibility. Set `MOCKLITH_TOPIC_RANKER=true` in the API environment and restart the API to try it. The switch defaults to false. Missing files, invalid model data or an unsupported set of topics preserve the original order.

The planner still controls which questions are eligible, the order of duties, coverage, time budgets and the choice of coding exercise. Ranking only breaks ties between eligible topics once priority, duty rotation, topic diversity and duty order have been considered. The ranker cannot write a new question, grade an answer, or update the weights of the conversational model.

## Training data

Each record asks which of two interview topics better tests one specific responsibility. The role and a second responsibility supply context. The columns are `role, focus, other_duty, preferred, alternative`. For example, a software engineer who has to prevent stale reads after database writes should get a caching question before a question about code review, even if they also review patches.

- 97 existing topics in 10 job families. The source files contain 388 original duty phrases and 40 job titles. No applicants, company postings, transcripts or review scores enter training.
- For each topic, three training duties appear singly and in two-duty combinations. Each input also gets a title and a secondary duty from the same family. The fourth title and fourth duty in each applicable row are reserved for testing.
- The training file contains **1,000,000 unique comparisons across 48,708 distinct inputs**. Each topic wins 10,309 or 10,310 times. Of the alternatives, 392,796 come from the same family. These are synthetic preferences. Several topics can be reasonable in the same interview.
- The test file contains **9,008 within-family comparisons across 902 inputs**. Each of 97 new focal phrases is paired with different secondary duties. No training title or exact duty text appears in this file. Vocabulary, topic labels, author and job families are shared between splits, so these results cannot establish performance on unseen professions or human preferences.

A linear model learns sparse term weights for each topic. Normalized features emphasize the focal duty, with smaller contributions from the title and surrounding duties. Every comparison produces one pairwise logistic gradient update during one shuffled pass. The 447,798-byte gzip file stores 111,727 retained integer weights with scale 1,000. Inference uses Python's standard library and caches the model only. A second run regenerated identical data checksums, weights and test metrics.

## Synthetic results

The reference selects the topic whose closest individual training duty has the highest Jaccard similarity over the same word and stem tokens. Ties count as misses. These metrics test different decisions.

| Test | Lexical reference | Trained ranker |
| --- | ---: | ---: |
| Preferred topic beats one rival | 8,460 / 9,008 (93.92%) | 8,640 / 9,008 (95.91%) |
| Preferred topic ranks first in its family | 658 / 902 (72.95%) | 752 / 902 (83.37%) |
| Preferred topic ranks first across all topics | 471 / 902 (52.22%) | 666 / 902 (73.84%) |

The weakest within-family result was quality assurance at 27 of 42. Each family has only one unseen focal phrase per topic, so repeated contexts can magnify the effect of a single difficult phrase.

A separate check passed each held-out duty **alone** through the actual work-question selector. The expected topic appeared among the rule-approved choices for only 43 of 97 duties. It ranked first on 29 duties by default and 39 with the model. This is a strict match to one authored topic per duty. A different topic may also be relevant. The largest opportunity is to recover missing candidates while preserving the restrictions that prevent unsupported questions.

## Reproduction

Run from `apps/api` with the project's Python environment. The default output directory `.interview-data/` is local, ignored by Git and excluded from Docker and npm. The commands below rebuild a candidate in that directory and leave the packaged weights untouched.

```sh
export PYTHONPATH=.
export PYTHONHASHSEED=0
python -m scripts.interview_ranker.dataset
python -m scripts.interview_ranker.train --output .interview-data/candidate.gz
python -m scripts.interview_ranker.evaluate --model .interview-data/candidate.gz
cmp .interview-data/candidate.gz app/interview/topic_weights.json.gz
python -m scripts.interview_ranker.coverage
python -m pytest -q tests/test_topic_ranker.py
MOCKLITH_TOPIC_RANKER=true python -m pytest -q tests/test_role_plan.py tests/test_topic_ranker.py
```

The coverage command uses the packaged model. Training without an explicit output path replaces that artifact. Restart the API after updating weights. Exact compressed bytes may depend on the Python and gzip versions.

## Interview checks

**Keep the original planner active.** The automated review showed no reliable improvement on complete interviews. The 95.91% synthetic comparison result measures a much narrower decision than selecting 15 good questions for a real job.

| Same 24 job postings from 22 employers | Default planner | Ranker enabled |
| --- | ---: | ---: |
| Directly relevant | 316 / 360 (87.8%) | 310 / 360 (86.1%) |
| Generic or loosely related | 27 | 23 |
| Off topic | 17 | 27 |
| Interviews with at least one off-topic question | 12 | 14 |
| Correct reviewer controls | 32 / 48 | 38 / 48 |

The local Qwen reviewer scored four interviews higher, ten the same and ten lower. The change in the direct rate was −1.67 percentage points. The paired 95% employer bootstrap interval ran from −4.24 to +0.99 points. It includes zero. The reviewer also changed its rating on 28 of 273 repeated questions. These postings have been used for previous development checks. Separate human reviews on new employers are needed to measure accuracy.

The same model loaded in 41.7 ms on this Mac. Over 2,000 warm calls scoring all 97 topics for a single duty and seven background duties, median time was 1.35 ms and the 95th percentile was 1.79 ms. This excludes the rest of the planner and language model inference. See [aggregate results and checksums](interview-topic-ranker-results.json).

The full archive replay with the flag enabled produced 8,548 structurally valid plans across 2,137 jobs and four durations. All plans met the duration, count and uniqueness checks. Relevance is measured separately.

Reproduce the comparison below with the same private snapshot, web dependencies and local Ollama reviewer as the [previous evaluation](interview-relevance-context.md). Use a fresh directory. The original run verified that the previous recheck matched all current baseline prompts, reused its scores and re-scored every changed interview. Both arms must use the same reviewer digest.

```sh
export PYTHONPATH=.
PAIR=../../services/job-fit/private-descriptions/new-ranker-review
export MOCKLITH_TOPIC_RANKER=false
python -m scripts.compare_interviews freeze "$PAIR/before" --cohort 2
python -m scripts.compare_interviews score "$PAIR/before" --cohort 2
export MOCKLITH_TOPIC_RANKER=true
python -m scripts.compare_interviews freeze "$PAIR/after" --cohort 2
python -m scripts.compare_interviews score "$PAIR/after" --cohort 2 --reuse "$PAIR/before"
python -m scripts.compare_interviews summary "$PAIR" --cohort 2
python scripts/replay_plans.py
```
