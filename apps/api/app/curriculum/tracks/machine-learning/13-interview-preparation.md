---
title: Interview preparation
level: advanced
---

## How machine learning interviews work
A machine learning interview tests several things: do you know the ideas, can you write simple code, can you design a system, and do you think clearly about messy problems? This lesson shows the parts, a way to answer, and the questions on which many candidates stumble.

### The parts

| Part | What they look for |
|---|---|
| Concept questions | correct ideas in plain words, with limits |
| Coding | clean Python, arrays, sometimes a method from scratch |
| Statistics | probability, tests, experiments |
| Case or system design | framing, data, measure, release, monitoring |
| Your projects | your own decisions, mistakes and results |

### A form for concept answers

Answer in three steps: **what it is** in one sentence, **why it exists**, and **when it fails or what else there is**. For example:

"Regularization adds a price for large weights to the loss. It stops the model from fitting noise when there are many features or few rows. If it is too strong, the model underfits, so I choose the strength by cross-validation on scaled features."

That is about 45 words. Stop there and let them ask. If you do not know something, say so, and then say what you would check. Guessing with confidence is worse than a gap.

### Pairs that get mixed up

| Pair | The difference |
|---|---|
| Parameter, hyperparameter | learned in training, chosen before |
| Bagging, boosting | independent trees averaged, trees in sequence on errors |
| L1, L2 | exact zeros, smooth shrinking |
| Precision, recall | share of alarms that are right, share of cases found |
| Normalization, regularization | scaling numbers, restraining the model |
| Validation, test | for choosing, for the final number |
| Generative, discriminative | models how the data arise, models only the label given the data |
| Data drift, concept drift | inputs change, the relation changes |

Naive Bayes is generative, and logistic regression is discriminative.

### Tricky cases with short answers

**"Accuracy is 99.9 percent. Ship it?"** Ask for the share of the rare class and for a baseline. Then ask about leakage.

**"Your validation loss is lower than your training loss."** Possible reasons: dropout and augmentation are active only in training, the training loss is an average over the epoch while the model was still improving, or the validation set is easier or leaks.

**"You doubled the data and nothing changed."** The model has high bias. More data helps against variance.

**"Two features are identical. What happens?"** Linear regression without a penalty has no unique weights. Ridge splits the weight, lasso keeps either. A forest works, but the importance is divided.

**"Can you use the test set to choose the threshold?"** No. That is a choice, so it belongs on validation data.

**"How do you choose k in k-nearest neighbors, and what is the training error for k = 1?"** By cross-validation. The training error is zero, if no two equal rows have different labels, and it says nothing.

**"Why not always use a neural network?"** On tables with some thousand rows, boosting is usually as good or better, cheaper and easier to explain. Networks win on images, sound, text and very large data.

### Numbers you should be able to work out

Interviewers like small calculations. Practice them aloud: precision and recall from four counts, the number of weights in a layer, the output size of a convolution, the posterior with the rule of Bayes, the size of a grid search, and the standard error of a rate. All of them appear in this course.

```python
from math import sqrt


def quick(tp, fp, fn, tn):
    precision, recall = tp / (tp + fp), tp / (tp + fn)
    f1 = 2 * precision * recall / (precision + recall)
    return round(precision, 2), round(recall, 2), round(f1, 2)


print("counts:", quick(80, 20, 40, 860))
print("layer 100 to 50:", 100 * 50 + 50)
print("error of 90% on 400 rows:", round(sqrt(0.9 * 0.1 / 400), 3))
print("posterior:", round(0.02 * 0.9 / (0.02 * 0.9 + 0.98 * 0.1), 2))
```

Output:
```text
counts: (0.8, 0.67, 0.73)
layer 100 to 50: 5050
error of 90% on 400 rows: 0.015
posterior: 0.16
```

### Talking about your projects

Prepare two projects with this outline: the goal and who used it, the data and its problems, the baseline, what you tried and why, one mistake and what you learned, the result in units that matter, and what you would do next. Say "I" for your part and "we" for the team. The follow-up questions go to the weak points, so know them: how did you split, what would leak, why this measure?

### Exercise

Answer in the form "what, why, when it fails": "What is early stopping?" Use at most four sentences.

### Solution

Early stopping ends the training when the loss on validation rows has not improved for a set number of rounds, and it keeps the best version. It exists because a model that trains on and on starts to fit noise, so it acts as regularization and saves time. It can stop too early when the validation loss is noisy, so I allow some patience. The rows that decide when to stop must not be the rows on which I report the final result.

### Key points

- Answer concept questions with what, why and when it fails, and then stop.
- Know the pairs that are easy to confuse, and one example for each.
- For a result that looks too good, ask about the baseline and leakage.
- Practice small calculations aloud.
- Prepare two projects with decisions, mistakes and results.

### Questions

Question: What is the difference between a generative and a discriminative model?
Answer: A discriminative model learns the label given the features directly, such as logistic regression. A generative model learns how the features look for each class and uses the rule of Bayes, such as naive Bayes. The generative one can work with less data or missing features, and the discriminative one is usually more exact with enough data.

Question: Validation loss is lower than training loss. Is something broken?
Answer: Not necessarily. Dropout and augmentation make the training loss harder, and it is averaged while the model still improves. I measure the training rows again in evaluation mode. If the gap stays, I check whether the validation set is easier, too small or leaks.

Question: How do you explain overfitting to a manager?
Answer: The model has learned the old cases by heart and not the rule behind them. On old cases it looks perfect, and on new ones it is clearly worse. That is why we test on cases that it has never seen, and why we sometimes choose a simpler model.

Question: You are asked about a method that you do not know. What do you do?
Answer: I say that I have not used it, name what I guess from its purpose and mark it as a guess. Then I explain how I would find out whether it fits: which baseline, which data and which measure I would use. That shows how I work and is better than inventing details.

## Coding tasks for machine learning interviews
The coding part often asks for a small method from scratch or for work with arrays. They do not expect a library. They look at correct shapes, edge cases and clear code. Here are the tasks that come up most, with solutions and the points to mention.

### Task 1: split data into train and test

"Write a function that splits rows in a stratified way."

```python
import numpy as np


def stratified_split(y, share, seed=0):
    rng = np.random.default_rng(seed)
    test = []
    for label in np.unique(y):
        rows = rng.permutation(np.flatnonzero(y == label))
        test.extend(rows[:max(1, round(share * len(rows)))])
    test = np.sort(np.array(test))
    train = np.setdiff1d(np.arange(len(y)), test)
    return train, test


y = np.array([0] * 90 + [1] * 10)
train, test = stratified_split(y, 0.2)
print(len(train), len(test), "positives:", y[train].sum(), y[test].sum())
```

Output:
```text
80 20 positives: 8 2
```

Mention: `max(1, ...)` puts at least one row of each class into the test part. If a class has only one row, it is then missing in training, so ask what is wanted. For groups or time you would split differently.

### Task 2: ROC AUC without a library

Comparing all pairs needs `n * m` steps. With ranks it needs only a sort. Sum the ranks of the positives and subtract the smallest possible sum. Equal scores share the mean of their ranks.

```python
import numpy as np


def auc(truth, score):
    truth, score = np.asarray(truth), np.asarray(score, dtype=float)
    values, place, counts = np.unique(
        score, return_inverse=True, return_counts=True
    )
    last = counts.cumsum()
    rank = (last - (counts - 1) / 2)[place]
    positives = int(truth.sum())
    negatives = len(truth) - positives
    if positives == 0 or negatives == 0:
        raise ValueError("AUC needs both classes")
    smallest = positives * (positives + 1) / 2
    return float((rank[truth == 1].sum() - smallest) / (positives * negatives))


print(auc([1, 1, 0, 1, 0], [0.9, 0.8, 0.7, 0.6, 0.2]))
print(auc([1, 0, 1, 0], [0.5, 0.5, 0.5, 0.5]))
```

Output:
```text
0.8333333333333334
0.5
```

The second call has only ties, so the answer must be 0.5. Interviewers check this case, and also what happens when one class is missing.

### Task 3: a decision by a moving threshold

"Given scores and labels, find the highest recall with a precision of at least 0.75."

```python
def best_recall(truth, score, least):
    pairs = sorted(zip(score, truth), reverse=True)
    total, tp, best = sum(truth), 0, (0.0, None)
    for i, (s, t) in enumerate(pairs, start=1):
        tp += t
        next_same = i < len(pairs) and pairs[i][0] == s
        if not next_same and tp / i >= least and tp / total > best[0]:
            best = (tp / total, s)
    return best


print(best_recall([1, 1, 0, 1, 0, 1, 0], [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.1], 0.75))
```

Output:
```text
(0.75, 0.6)
```

One sort and one pass are enough. The check for `next_same` matters: rows with the same score are either all flagged or none.

### Task 4: softmax and cross-entropy for a batch

```python
import numpy as np


def cross_entropy(scores, labels):
    shifted = scores - scores.max(axis=1, keepdims=True)
    log_p = shifted - np.log(np.exp(shifted).sum(axis=1, keepdims=True))
    return float(-log_p[np.arange(len(labels)), labels].mean())


scores = np.array([[2.0, 0.5, 0.1], [1000.0, 0.0, 0.0]])
print(round(cross_entropy(scores, np.array([0, 0])), 4))
print(round(cross_entropy(np.zeros((4, 10)), np.array([1, 2, 3, 4])), 3))
```

Output:
```text
0.1584
2.303
```

Points to say: subtract the maximum to avoid overflow, and work with the logarithm directly and not with `log(softmax)`, which can give minus infinity. The second line is a check: equal scores for ten classes must give `log(10)`.

### Task 5: sample from a stream

"Numbers arrive one by one, and you do not know how many. Keep `k` of them, so that each has the same chance." This is **reservoir sampling**: keep the first `k`; the number at position `i` replaces a random one of them with the probability `k / i`.

```python
import random


def reservoir(stream, k, rng):
    kept = []
    for i, item in enumerate(stream, start=1):
        if i <= k:
            kept.append(item)
        elif (place := rng.randrange(i)) < k:
            kept[place] = item
    return kept


rng = random.Random(0)
seen = [0] * 10
for _ in range(20_000):
    for item in reservoir(range(10), 3, rng):
        seen[item] += 1
print([round(count / 20_000, 1) for count in seen])
```

Output:
```text
[0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3]
```

Each of the ten numbers is kept in about 3 of 10 runs, as it should be.

### How to behave while coding

1. Repeat the task, and ask about sizes, ties, missing values and empty input.
2. Say the simple solution and its cost, then the better one.
3. Write the shapes next to the array lines.
4. Test with a tiny case that you can check in your head.
5. Name what you would do in a real project: use the library, add tests.

Linear regression, logistic regression, k-means, k-nearest neighbors, a tree split and a two-layer network are the other favorites. All of them are written out in this course. Close the page and write each of them again from memory.

### Exercise

Write `mean_target_encode(category, label)` that replaces each category by the mean label of the **other** rows with the same category. If there are no other rows, use the overall mean. Test it with `["a", "a", "b"]` and `[1, 0, 1]`.

### Solution

```python
import numpy as np


def mean_target_encode(category, label):
    label = np.asarray(label, dtype=float)
    _, place = np.unique(category, return_inverse=True)
    total = np.bincount(place, weights=label)[place] - label
    others = np.bincount(place)[place] - 1
    overall = np.full(len(label), label.mean())
    return np.divide(total, others, out=overall, where=others > 0)


print(mean_target_encode(["a", "a", "b"], [1, 0, 1]).round(2))
```

Output:
```text
[0.   1.   0.67]
```

Leaving out the own row avoids the plain leak of the label. For real use I would go further and take means from other folds with smoothing, because the leave-one-out value still depends on the own label in a hidden way: inside one category it is lower for positive rows.

### Key points

- Ask about ties, empty input and missing classes before you write.
- AUC can be computed from ranks with one sort.
- Work with log probabilities to avoid overflow and infinity.
- Test with a tiny case whose result you know.
- Be able to write the classic methods from memory.

### Questions

Question: How do you compute the AUC faster than comparing all pairs?
Answer: I sort the scores, give each row its rank, with mean ranks for ties, and add up the ranks of the positives. Subtracting the smallest possible sum and dividing by the number of pairs gives the AUC. The cost is one sort, n log n, and not the number of positives times negatives.

Question: Why subtract the maximum before computing softmax?
Answer: The exponential of a large score overflows to infinity, and the result becomes nan. Subtracting the same number from all scores does not change the ratio, and then the largest exponent is zero.

Question: What do you test first in a function that computes a metric?
Answer: A small case that I can work out by hand, then the edges: all scores equal, only one class present, and empty input. I also compare with a trusted library on random data, because that finds errors with ties quickly.

Question: Why is leave-one-out target encoding still risky?
Answer: Within one category, the value for a row is a bit lower when its own label is positive, because that label was removed from the mean. A strong model can use this pattern in training, and it does not exist for new rows. Means from other folds with smoothing are safer.

## Machine learning system design: worked cases
"Design a system that finds fraud." The question is open on purpose. They want to see how you bring order into it. Use the same path each time.

### The path

1. **Goal and limits.** What is the business goal? How many requests, how fast, which cost of mistakes, which rules?
2. **Framing.** One row, the label, the moment of prediction.
3. **Data and labels.** Sources, delay and errors of labels, bias.
4. **Features.** Groups of features, and how to compute them for training and serving.
5. **Baseline and model.** Start simple, and say when you would go further.
6. **Evaluation.** Offline split and measure, then an online experiment.
7. **Serving.** Batch or online, stages, speed, fallback.
8. **Monitoring and retraining.** Drift, alarms, feedback loops.

Ask which part they want in detail.

### Case 1: fraud in card payments

**Goal.** Stop fraud with little trouble for honest customers. I assume 500 payments a second, an answer within 100 milliseconds, and about 1 fraud in 1000. A missed fraud costs its amount. A false alarm costs a phone call and trust.

**Framing.** One row is one payment at the moment of the request. The label is "reported as fraud within 60 days". So labels are late, and the newest weeks look too clean. I train on payments older than 60 days.

**Three answers and not two.** Accept, ask for an extra check, reject. Most doubtful cases go to the check, which is cheap and which also gives a label.

**Features.** The payment: amount, currency, shop type, hour. The customer: usual amount, usual countries, age of the card. **Velocity**: number and sum of payments in the last minute, hour and day. Links: how many cards used this device this week. The velocity counts need a stream that updates counters in a fast store. For training, the same counters are rebuilt as of the time of each payment.

**Model.** First, the existing rules as a baseline. Then boosting: strong on tables, fast enough, and it accepts gaps. The threshold follows from cost: with an amount `a`, an extra check is worth it when `p * a` is larger than the cost of the check. So the probabilities must be calibrated, also after sampling the negatives.

**Evaluation.** Split by time. Average precision, and more to the point the money saved at a fixed number of false alarms. Results for each country and customer group.

```python
def decide(p, amount, check_cost=2.0, reject_above=0.9):
    if p >= reject_above:
        return "reject"
    return "check" if p * amount > check_cost else "accept"


for p, amount in ((0.02, 40), (0.02, 900), (0.95, 40), (0.001, 900)):
    print(p, amount, decide(p, amount))
```

Output:
```text
0.02 40 accept
0.02 900 check
0.95 40 reject
0.001 900 accept
```

The same probability leads to different decisions, because the amount at risk differs.

**Running it.** Shadow mode first, then a small share. If the model does not answer within 60 milliseconds, the rules decide. Monitor the score distribution, missing features and the share of checks each hour. Let a tiny random share of suspicious but small payments pass, to learn whether the model is right. Attackers adapt, so retrain each week with a gate.

### Case 2: the start page of a video app

**Goal.** People should find something worth watching. Clicks alone reward loud titles. I would use "watched at least half" as the main label and also look at returns in the following week and at complaints.

**Scale.** 10 million videos, 20 places, 200 milliseconds. That forces **stages**.

1. **Candidates**: several cheap sources, some hundred videos each. A two-tower model with nearest neighbor search, new videos of followed channels, popular videos in the region.
2. **Ranking**: a strong model scores about a thousand candidates with features of the person, the video, the pair and the context. It predicts several things at once: click, watch half, hide. The final score is a weighted sum.
3. **Final rules**: no repeats, not more than two of one channel in a row, some places for new videos.

**Traps.** Position bias: people click the first place more often, whatever is there. I record the position, use it in training and set it to a fixed value when scoring. Selection: we have labels only for shown videos, so a small share of random places is needed. Cold start: use content features and give new videos a small guaranteed number of views.

**Evaluation.** Offline: recall for the candidate stage, NDCG for ranking, split by time. Online: an A/B test by user for at least two weeks, with guardrails for speed, hidden videos and variety.

### Case 3: "Quality fell after the last release. Find the reason."

I go from the outside in. When exactly did it start, and for whom: one country, one app version, all? Did the release change the model, the features or only the app? Compare the logged online features with the offline ones for the same rows. Check the share of missing values and the versions of the model and the encoder. If it started at the release and is serious, I roll back first and search afterwards. If it began slowly before the release, I think of drift.

### What strong candidates do

- They ask about cost, scale and the label before they name a model.
- They start with a baseline and give a reason for each step beyond it.
- They mention label delay, leakage and feedback without being asked.
- They give rough numbers and say what they leave out for the first version.

### Exercise

Sketch the design for "estimate the arrival time of a food delivery" along the eight steps, with one or two sentences for each.

### Solution

1. Goal: an honest time that customers can trust; being 10 minutes late is worse than being 10 minutes early. The answer must come within 200 milliseconds.
2. One row is one order at the moment it is shown. The label is the number of minutes until delivery. It is asked again after pickup.
3. Data: past orders with times for each step. Canceled orders have no label, and times typed by hand are noisy.
4. Features: distance, hour, weekday, weather, number of open orders in the kitchen, free drivers near, usual preparation time of the restaurant.
5. Baseline: median time by restaurant and hour plus distance divided by speed. Then boosting, with one model for cooking and one for driving.
6. Offline: split by time, mean absolute error and the share of orders later than promised. Since late is worse, predict a high quantile such as 70 percent. Online: test by city, because drivers are shared.
7. Serving online with counters from a stream. If it fails, show the baseline.
8. Monitor the error each hour by city, retrain daily or weekly, and alarm on missing kitchen data.

### Key points

- Follow a fixed path: goal, framing, data, features, model, evaluation, serving, monitoring.
- Numbers for scale and speed decide the architecture, such as stages for large catalogs.
- Costs lead to the decision rule, and that needs calibrated probabilities.
- Name late labels, position bias and feedback loops on your own.
- When production breaks, narrow down when and for whom, and roll back first if it is serious.

### Questions

Question: Labels for fraud arrive up to 60 days late. How does this change training and monitoring?
Answer: I train only on payments that are old enough to have a final label, or the newest frauds would count as fine. For monitoring I use early signals: score distribution, results of the extra checks and hand review of samples. When the late labels arrive, I compute the real precision and recall for past weeks.

Question: What is position bias, and how do you handle it?
Answer: Users click items at the top more often just because of their place, so clicks mix interest with position. I log the position and give it to the model as a feature in training, with a fixed value in serving, or weight clicks by the chance of being seen. A small share of random order helps to estimate that chance.

Question: Why do you start a design with a simple baseline?
Answer: It shows whether the problem can be solved with rules, it forces the whole path to exist, and it gives a number to beat and a fallback. A complex model must then earn its cost by a measured gain.

Question: How do you estimate whether an online model is fast enough?
Answer: I split the time budget: network, loading of features, the model and the rules. I measure the slowest percent of the requests and not the mean, for example the 99th percentile under real load. Feature loading is often slower than the model, so I cache or precompute there first.
