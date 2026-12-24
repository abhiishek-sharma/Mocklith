---
title: Interview preparation
level: advanced
---

## System design cases in MLOps
A typical task: "Design a system that detects fraud in payments" or "Design the platform for our ten models." The interviewer wants to see that you think of the whole life of a model, and not only of the training. This lesson gives you a frame and two worked cases.

### The frame

1. **Decision and cost**: what is decided, when, by whom? What does each error cost? What is used today?
2. **Numbers**: requests per second, time limit, rows, how often labels arrive.
3. **Data and labels**: sources, delay, leakage, point in time.
4. **Features**: batch, streaming or on request.
5. **Training**: rhythm, window, gate, registry.
6. **Serving**: batch or online, fallback, scaling.
7. **Release**: shadow, canary, A/B test, rollback.
8. **Monitoring**: four layers, alarms, owner.
9. **Risks**: rights, fairness, attacks, feedback loops.

You need not go deep everywhere. Give a quick picture of all points, and ask where to go deeper.

### Case 1: fraud detection at payment

**Clarify**: 800 payments per second at the peak, the answer within 100 ms, about 2 of 1,000 are fraud, customers report fraud after two to eight weeks. A blocked good payment annoys a customer. A missed fraud costs the amount.

```python
per_second, seconds = 800, 0.025
print("requests at once:", per_second * seconds)
print("workers at 60 percent:", round(per_second * seconds / 0.6))
day = 800 / 3 * 86_400
print(f"payments per day: {day / 1e6:.0f} million, fraud: {day * 0.002:,.0f}")
reviewed = 3000
print(f"a team can review {reviewed / day:.3%} of them")
```

Output:
```text
requests at once: 20.0
workers at 60 percent: 33
payments per day: 23 million, fraud: 46,080
a team can review 0.013% of them
```

The numbers assume that the average load is a third of the peak. They show at once that people can look at only a tiny share, so the ranking at the very top must be good. The right measure is precision and recall at that share, or the money saved, and not accuracy.

**Features**: age of the account and usual amounts from a nightly job. Payments with this card in the last 1, 10 and 60 minutes from a stream. Distance between shop and home from the request. All of them are logged as they were at the moment of the decision.

**Decision in steps**: hard rules first (stolen card list), then the model. A low score passes, a very high one is blocked, and between them the customer confirms in the app. This middle step is cheaper than both errors.

**Serving**: stateless service, model in memory, features from a key-value store. If the features do not come within 30 ms, the model runs without them, if it was trained for that, or the rules decide.

**Labels and training**: weekly training on payments older than eight weeks, plus reviewed younger cases. Blocked payments have no true label, so one of 1,000 suspicious payments below a small amount may pass and is watched.

**Release and monitoring**: shadow for a week, then canary by card number. Share of blocked payments per country and shop, compared with the same weekday, since attacks show there first. Rules can be changed within minutes, because fraudsters are faster than weekly training.

### Case 2: a platform for ten models and four teams

**Clarify**: which models exist, how are they released today, and what hurts most? Often the answers are: releases take weeks, nobody knows what runs, and each team builds its own way.

**Principle**: offer one **paved road**, and do not force it. Start with what helps all teams at once:

1. A project template with tests, lock file and CI.
2. A shared tracker and registry, so that all models can be seen in one place.
3. One way to serve: a service template with input checks, records, metrics and health checks. Batch jobs on the existing scheduler.
4. Standard monitoring from the prediction records.
5. Later, if several teams need it: a feature store.

**Success** is measured by the time from an idea to production, the share of models with an owner and monitoring, and how many teams use the road by choice. Not by the number of tools.

**Typical follow-up**: "Why not buy a complete platform?" It can be right if there are few engineers. Check the cost of leaving, how it fits the present cloud and rights, and test it with one real model before you sign.

### What good answers have in common

They start with the decision and not with the model. They mention the baseline. They name how labels arrive. They have a fallback. They say who gets the alarm at night and what this person does.

### Exercise

Sketch in six sentences a system that forecasts the demand for 20,000 products in 300 shops, used for daily orders.

### Solution

The orders are sent once a day, so a nightly batch job is enough, and its results lie in a table that the order system reads. Inputs are sales, prices, promotions, stock and calendar, stored by day with the time when each was known, since planned promotions are known in advance but sales are not. Days without stock are marked, because zero sales of an empty shelf do not mean zero demand. The baseline is the sale of the same weekday last week, and the measure weighs errors by their cost, because missing milk and too much milk cost differently. Training runs weekly with a test on the following weeks, a gate per product group, and a first release in 10 shops. If the job fails, the baseline fills the table, and monitoring watches the error per group and the number of products without a forecast.

### Key points

- Begin with the decision, the cost of errors and the present solution.
- Compute load, delay and the share that people can review.
- Say how and when labels arrive and how your own decisions change them.
- Always include a fallback, a rollback and an owner.
- For platforms, offer a simple standard way and measure whether teams use it.

### Questions

Question: Design a fraud detection system. What are the most important points of your answer?
Answer: The decision within 100 ms with a cost for both errors, features from batch, stream and request that are logged as used, rules plus a model with a middle step for customers, late labels and missing labels of blocked payments, a step by step release, and monitoring of blocked shares with rules that can be changed at once.

Question: Why is accuracy useless for fraud detection?
Answer: If 2 of 1,000 payments are fraud, a model that never reports anything is 99.8 percent accurate. I use precision and recall at the number of cases that can be reviewed, or the money saved minus the cost of false alarms.

Question: You join a company with ten models and no MLOps. What do you do in the first three months?
Answer: First a list: which models run, who owns them, what do they decide, what happens if they fail. Then I add basic monitoring and a way back for the riskiest ones. Next I bring one model with a willing team onto a standard way with CI, registry and a service template, and improve it before others follow.

Question: How would you handle demand on days when a product was sold out?
Answer: The sales show only what could be sold, so the true demand is unknown. I mark these days and exclude them or estimate the demand from similar days and shops. Otherwise the model learns that demand is low, orders less, and the shelf is empty again.

## Incidents and tricky questions
The second part of an interview is often a story: "It is Monday, the numbers are wrong, what do you do?" There is a calm order for such situations. And there are questions with a trap, which this lesson collects.

### The order in an incident

1. **Limit the damage.** Is a wrong decision being made right now? Then use the fallback or the old version first. Understanding comes later.
2. **What changed?** Releases, thresholds, data sources, traffic. Most incidents follow a change.
3. **Where?** Which layer: service, inputs, predictions, quality? Which group? Since when, to the minute?
4. **Repair the cause**, not the sign.
5. **Clean up.** Which decisions were wrong? Must they be corrected or reported?
6. **Learn.** Write what happened without blaming a person. Add the check that would have found it earlier.

```python
events = [
    ("08:55", "source", "currency field renamed"),
    ("09:00", "release", "service r-41, new log format"),
    ("09:10", "traffic", "campaign started"),
]
missing = {"08:50": 0.01, "08:56": 0.62, "09:05": 0.64, "09:15": 0.63}

start = next(t for t, share in missing.items() if share > 0.1)
before = [e for e in events if e[0] <= start]
print("problem visible at", start)
print("changes before it:", *before[-1])
```

Output:
```text
problem visible at 08:56
changes before it: 08:55 source currency field renamed
```

The release at 09:00 looks suspicious, and a rollback would be the reflex. The time line shows that the missing values began before it, with the renamed field. Times make the difference between guessing and knowing, which is why each change needs a record.

### Statements that are nearly right

| Statement | What is missing |
|---|---|
| "We monitor the model, there are no errors" | a wrong model makes no errors in the log |
| "Drift, so we retrain" | first check the data and whether quality suffers |
| "The offline score is higher, so release" | speed, groups, behavior and real users |
| "We can reproduce it, the code is in Git" | data, settings, libraries and seeds |
| "A feature store solves skew" | late copies and different defaults still cause it |
| "Weekly retraining keeps the model fresh" | only with a gate, and if labels are fresh |
| "Accuracy is 99 percent" | what is the share of the common class? |

### Short scenarios

**"The offline AUC is 0.90, live it is 0.75."** Compare features for the same cases, offline against logged. Look for leakage from the future, for another population, and for the wrong model file. Send past cases through the live service as a test.

**"Two people get different results from the same training code."** Compare data versions, lock files, seeds and row order. On a graphics card also deterministic mode.

**"A model was fine for a year, and now p99 has doubled."** The model did not change, so what did? Larger inputs, more traffic, a slower feature store, or neighbors on the same machine. A trace of a slow request tells which.

**"The business wants to override the model for important customers."** This is legitimate. Build it as a visible rule with an owner and an end date, record it as the source of the decision, and leave these cases out of training or mark them. Hidden overrides spoil the data.

**"Nobody uses our predictions."** That is a result too. Ask the users: too late, not trusted, or no action follows? Perhaps they need reasons or fewer cases. If no decision changes, switch the model off.

### Explain simply

You may be asked to explain drift to a manager. Try: "Our model learned from last year's customers. This year others come. It still answers with the same confidence, but on questions it has not seen. So we compare each week, and we teach it again when it falls behind." No formula, one consequence, one action.

### Your own story

Prepare one story about a failure. Situation in two sentences, what you saw, what you did first, what the cause was, and what you changed so that it cannot return in silence. If you have no work experience yet, use the project of the last chapter: "The input checks were green, but quality fell, because the relation had changed. Since then I always ask how quickly labels arrive."

### Exercise

Monday, 9:00: the sales team reports that the scores for all customers are the same. Go through the first four steps.

### Solution

Limit: I switch to last week's stored scores, because equal scores are useless for the team's calls. Change: I list what was released or loaded since Friday. Where: the predictions are constant, so I look at the inputs. If all features are missing or at their defaults, each customer looks the same to the model. The age of the features shows since when. Cause: probably the nightly job that joins the features ended without rows, and the scoring step filled every gap with a default. Repair: run the job again after its source is fixed. The missing test is "the share of default values must be under 5 percent", together with an alarm when the spread of the scores is close to zero.

### Key points

- Limit the damage first, then ask what changed and since when.
- Most incidents follow a change, so record releases, data changes and settings with their time.
- Finish with a check that would have found the problem earlier.
- Answer scenarios with the first measurement and with what each result would mean.

### Questions

Question: A model suddenly rejects twice as many applications. What are your first steps?
Answer: I limit the damage by sending cases to review or using the previous version. Then I look at what changed: release, threshold, data source. I compare inputs and scores by version and hour to find the start. After the repair, I check the wrongly rejected cases and add the missing test.

Question: What is your first action when a new model version causes harm but you do not know why?
Answer: I roll back, because the old version was acceptable. The records of the new version stay, so that I can study the cause calmly. Searching for the cause while the damage goes on is the wrong order.

Question: The offline score is much better than the live quality. Name the usual reasons.
Answer: Leakage from the future or from the label, features computed differently in production, another population live, a test set used too many times for choices, or a wrong file or version. I compare offline and logged features for the same cases first.

Question: What would you ask about an ML system that you are going to take over?
Answer: Which decision it makes and what an error costs, who owns it, how to roll it back, where data and labels come from and how late, what is monitored, when it last failed, and whether a simple baseline would do. If nobody knows the way back, that is my first task.
