---
title: Serving predictions
level: intermediate
---

## Batch, online, streaming or on the device
A model creates value only when its prediction reaches a decision. How it gets there is a choice that shapes everything else: cost, speed, and what can break. There are four ways, and the most common mistake is to choose the hardest one without need.

### The four ways

| Way | How it works | Fits |
|---|---|---|
| **Batch** | a job scores many rows and stores the results | weekly mails, nightly lists, reports |
| **Online** | a service answers each request in milliseconds | fraud at payment, search order, prices |
| **Streaming** | reacts to events in a queue within seconds | sensors, alarms, updates of a score |
| **On the device** | the model runs in a phone or a machine | no network, private data, instant reaction |

### Batch first

Batch is simple. If the job fails, you run it again. Nobody waits. You can look at the results before they are used. A machine is needed for one hour and not for the whole day. The application reads the stored prediction like any other column, so it stays fast even with a slow model.

Batch fails in two cases: when the input is known only at the moment of the decision, such as the content of a cart, and when the result would be too old. Ask: "Does the prediction depend on something that happened in the last hours, and does it matter?"

A cost to remember: batch scores **everything**, also what nobody asks for. With 10 million users and 200,000 visits a day, 98 percent of the work is unused. It can still be cheaper than a service that runs all day.

### Online

The user waits, so you need a limit, for example 100 milliseconds for the whole answer. In it you must read features, compute and send. The service must be available all the time, handle peaks and survive the failure of a machine. The next two lessons are about this.

Always decide what happens **without** an answer in time. The application must go on.

```python
def decide(amount, score):
    """score is None when the model did not answer in time"""
    if score is None:
        return "review" if amount > 500 else "accept"
    return "review" if score > 0.8 else "accept"


for amount, score in ((900, 0.2), (40, 0.95), (900, None), (20, None)):
    print(amount, score, "->", decide(amount, score))
```

Output:
```text
900 0.2 -> accept
40 0.95 -> review
900 None -> review
20 None -> accept
```

The rule is called the **fallback**. Other fallbacks are the last known prediction, an average, or the simple baseline model. Choose one on purpose, count how often it is used, and test it by switching the model off.

### Streaming

Events such as "payment made" arrive in a queue, for example Kafka. A program reads them, updates features and writes predictions to another queue or a store. The sender does not wait. It is a good way when many systems need the result, or when the reaction may take a second. New problems are events that come late, twice or in the wrong order, so each needs an id, and processing it twice must do no harm.

### On the device

The model is part of an app. There is no delay from the network, no server cost, and the data stays with the user. But the model must be small, so it is often compressed or a small copy of a large one. You cannot replace it at once: users update late, so several versions are in use at the same time. And you see little of what happens, so plan which anonymous numbers the app may report.

### Mixed forms

Many good systems combine them:

- **Precompute, then adjust.** A nightly job finds 500 candidates per user, and a small online model orders them with the present context.
- **Batch with a cache for the rest.** Known users get stored predictions, and new ones are scored online.
- **Small first, large if needed.** The device or a small model decides the clear cases, and only the rest goes to the server.

### Exercise

Choose a way for each and give one reason: (a) forecast of tomorrow's bread sales for 300 shops, (b) correction while typing on a phone, (c) deciding whether a card payment is fraud, (d) warning when a pump will soon fail, with a value every second.

### Solution

(a) Batch, because the order is made once per day. (b) On the device, because each letter needs an instant reaction and private text should stay on the phone. (c) Online, because the payment exists only now and the shop waits for the answer. A fallback rule is essential. (d) Streaming, since values arrive all the time and a warning after some seconds is quick enough. The values can first be summed up on the machine, so that less is sent.

### Key points

- Choose batch unless the input or the decision exists only at the moment of the request.
- An online service needs a time limit and a fallback that you have tested.
- Streaming reacts to events within seconds and must cope with late and doubled events.
- On the device there is no network delay, but updates are slow and models must be small.
- Mixed forms, such as precomputed candidates with an online order, are common.

### Questions

Question: A shop wants weekly product mails chosen by a model. Batch or online service?
Answer: Batch. The mails go out once a week, and nothing depends on the last second. A job can score all customers beforehand, the results can be checked, and a failed run can simply be repeated.

Question: What are the drawbacks of batch predictions?
Answer: They can be outdated, they do not cover new users or inputs that appear only at request time, and they compute results that nobody uses. If these points matter, I combine batch with an online part for the rest.

Question: What should a service do when the model does not answer in time?
Answer: Use a fallback that was chosen in advance, such as a simple rule, the last known prediction or a default. The time limit must be shorter than that of the caller. I count fallbacks and alarm when they rise, because users do not see the problem.

Question: Why is it hard to run several model versions in phone apps, and how do you handle it?
Answer: Users update at different times, so old versions stay in use for months. The server and the evaluation must accept all of them, and each report must contain the version. Loading the model file separately from the app helps, with a check of its hash.

## A prediction service step by step
An online model is a small web service: it takes features as JSON and returns a prediction. The model call itself is one line. The rest of the code decides whether the service is safe: checking the input, reporting the version, health checks, and records for later.

### The service

This example uses FastAPI. It is a Python framework that checks requests against a class of types.

```python
import math

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, Field


class Order(BaseModel):
    model_config = ConfigDict(extra="forbid")
    order_id: str
    distance_km: float = Field(ge=0, le=20_000)
    weight_kg: float | None = Field(default=None, gt=0, le=1000)


class Model:
    version = "late-orders:14"

    def predict(self, order):
        weight = 2.0 if order.weight_kg is None else order.weight_kg
        z = -3 + 0.003 * order.distance_km + 0.1 * weight
        return 1 / (1 + math.exp(-z))


app, model, records = FastAPI(), Model(), []


@app.get("/ready")
def ready():
    return {"version": model.version}


@app.post("/predict")
def predict(order: Order):
    p = round(model.predict(order), 3)
    records.append({"version": model.version, **order.model_dump(), "p": p})
    return {"p_late": p, "version": model.version}


client = TestClient(app)
print(client.post("/predict", json={"order_id": "a1", "distance_km": 900}).json())
bad = client.post("/predict", json={"order_id": "a2", "distance_km": -5})
print(bad.status_code, bad.json()["detail"][0]["msg"])
typo = client.post("/predict", json={"order_id": "a3", "distance": 5})
print(typo.status_code, len(typo.json()["detail"]), "problems")
for name, value in records[0].items():
    print("  record", name, value)
```

Output:
```text
{'p_late': 0.475, 'version': 'late-orders:14'}
422 Input should be greater than or equal to 0
422 2 problems
  record version late-orders:14
  record order_id a1
  record distance_km 900.0
  record weight_kg None
  record p 0.475
```

`Field(ge=0, le=20_000)` means greater or equal 0 and at most 20,000. `extra="forbid"` refuses unknown names, so the typing error `distance` is reported twice: a missing field and an unknown one. Without this setting the service would ignore the wrong name, which is dangerous when a field has a default. The test client calls the service without a network.

A model accepts almost any number and always answers. So the check at the door is the only place where nonsense is stopped.

### Load once, warm up, then report ready

Load the model **when the service starts**, not in each request. The first predictions are often slow, because libraries set themselves up. So send some example rows at the start, compare with the expected results, and only then let `/ready` answer with success. Kubernetes and load balancers send traffic only to instances that are ready.

Use two separate checks. **Alive** means that the process works, and a failure restarts it. **Ready** means that it may get traffic. Do not test the database in the first one, or a database fault restarts all your servers.

### What to record

Write one record per prediction: time, id of the case, model version, inputs as the model saw them, output, and how long it took. These records are the source for monitoring, for later labels, for training and for answering complaints. Send them through a queue or a log, so that a slow storage never blocks a prediction. Leave out personal data that you do not need, or replace it with a key.

### One request or many rows

Offer an endpoint for lists too. Scoring 500 rows in one call is many times faster than 500 calls, because models work on whole tables and the network cost is paid once. Set a maximum length.

### REST, gRPC or a ready server

- **REST with JSON** is easy to use and to debug. Good for small inputs.
- **gRPC** sends compact binary data with fixed types. Good between services with much traffic or large arrays.
- **Model servers**, such as KServe, BentoML, Ray Serve or Triton, bring batching, versions and metrics. They pay off for many models or for graphics cards.
- **Inside the application**: the model is a library in the same process. No network, no extra service, but the application and the model are released together.

### Do not block the server

A heavy prediction keeps the processor busy. In FastAPI, a function declared with plain `def` runs in a thread pool, so the server can accept other requests meanwhile. If you write `async def` and compute inside, nothing else runs until you are done. For real parallel work, start several processes. Each loads its own copy of the model, so watch the memory. Also limit the threads that the numeric library uses in each process, or they fight for the same cores.

### Exercise

A service returns `{"p": 0.31}` and nothing else, and it writes no records. A customer complains about a decision from last week. What can you not answer, and what do you add?

### Solution

You cannot say which inputs the model had, which version answered, or whether a fallback was used. The inputs may have changed since, so repeating the request proves nothing. I add the model version to the answer, and a record with id, time, version, inputs, output and source (model or fallback). Then I can load the same version and repeat the exact prediction.

### Key points

- Check types, ranges and unknown fields at the door, because the model answers to any number.
- Load and test the model at the start, and report ready only after that.
- Return the version, and record inputs, output, version and time for each prediction.
- Offer calls with many rows, and keep heavy work out of `async` functions.

### Questions

Question: Which parts does a production prediction service have besides the model call?
Answer: Input checks, loading and testing of the model at the start, checks for alive and ready, the version in the answer, records of inputs and outputs, a time limit with a fallback, metrics and access control. The model call is the smallest part.

Question: What is the difference between a liveness and a readiness check?
Answer: Liveness says that the process works, and a failure restarts it. Readiness says that it may receive traffic, for example after the model is loaded. If liveness depends on other systems, one of their faults can restart all instances.

Question: Your FastAPI service becomes slow for all users as soon as a few predictions run. The endpoint is `async def`. What is the reason?
Answer: The computation blocks the event loop, so no other request is served meanwhile. I declare the endpoint with plain def, so that it runs in a thread, or move the work to separate processes, and I start several workers.

Question: Why should a service reject unknown fields?
Answer: A misspelled or renamed field would otherwise be ignored, and the model would use a default. The answer looks normal but is wrong. A clear error shows the problem at the first call.

## Latency, throughput and scaling
Your service answers a test request in 20 milliseconds. How many requests per second can it handle? How many machines do you need on the busiest day? This lesson gives you the few formulas that answer such questions, and the usual ways to get faster.

### Two different numbers

**Latency** is the time for one request. **Throughput** is the number of requests per second. They are related but not the same: larger groups of rows raise the throughput and also the time that each one waits.

Never report only the average. Of 100 requests, 97 may take 20 ms and 3 may take 900 ms. The mean says 46 ms, which no user has seen. Use **percentiles**: p50 is the middle, and p99 is the time that 99 percent of the requests stay below.

```python
import numpy as np

times = np.array([20] * 97 + [900] * 3)
print("mean", times.mean().round(), "p50", np.percentile(times, 50),
      "p95", np.percentile(times, 95), "p99", np.percentile(times, 99))
print("a page with 20 calls meets a slow one:", f"{1 - 0.97**20:.0%}")
```

Output:
```text
mean 46.0 p50 20.0 p95 20.0 p99 900.0
a page with 20 calls meets a slow one: 46%
```

The second line shows why the slow tail matters. If one page needs 20 predictions, almost half of all pages contain a slow one.

### How many machines?

**Little's law** says: requests in the system at once = arrivals per second times seconds per request. From it follows the number of workers.

```python
from math import ceil


def workers(per_second, seconds, busy=0.6):
    at_once = per_second * seconds
    return round(at_once, 1), ceil(at_once / busy)


print(workers(per_second=50, seconds=0.02))
print(workers(per_second=400, seconds=0.02))
print(workers(per_second=400, seconds=0.12))
```

Output:
```text
(1.0, 2)
(8.0, 14)
(48.0, 80)
```

The value `busy` is the share of time that each worker is really working. Why not 100 percent? Requests do not come evenly. When all workers are nearly always busy, each small wave makes a queue, and waiting times explode. Between 50 and 70 percent is a usual goal. Add a reserve for the failure of one machine or one zone.

### Where the time goes

Measure before you repair. A trace of one request often shows: reading features 35 ms, model 8 ms, JSON and network 7 ms. Then a faster model is useless. Read features in one call instead of five, or in parallel.

If the model is the slow part, try in this order:

1. **Score rows together** instead of in a loop.
2. **A faster runtime**, such as ONNX Runtime, or a compiled form of tree models.
3. **A smaller model**: fewer trees, fewer features. Often 90 percent of the quality needs 10 percent of the time.
4. **Quantization**: neural networks with 8-bit numbers instead of 32.
5. **Distillation**: train a small model to copy a large one.
6. **A graphics card**, for large neural networks with steady traffic.

**Caching** helps if the same inputs come again. The key must contain the inputs and the model version.

### Collect requests into batches

A graphics card computes 32 inputs in nearly the same time as one. So a server can wait a few milliseconds, collect what arrives, and compute it together. This is **dynamic batching**. Two settings control it: the largest batch and the longest wait. With little traffic, each request only waits longer, so batching pays off only under load.

### Scale out automatically

An autoscaler starts instances when load rises. For models, three points are special:

- **The signal.** Processor load is a poor signal for a graphics card or for a service that waits for features. Requests in progress or the length of the queue are better.
- **The slow start.** Pulling a large image and loading a model can take minutes. Keep a minimum number of instances, scale up early, and keep images small.
- **The upper limit.** Set one, or an error in a client can start a hundred machines.

If more requests come than you can serve, refuse some at once with a clear status (429 or 503) instead of letting all wait. The callers then use their fallback, and the service recovers.

### Test the load

Use real inputs, raise the load step by step, and draw p99 against requests per second. At some point the curve bends upward sharply. This point is your capacity, and your plan should stay well below it. Repeat the test for each new model version, since a better model is often a slower one.

### Exercise

A service gets 900 requests per second at the peak. A request keeps a worker busy for 30 ms. Each machine runs 8 workers, and the goal is 60 percent. How many machines do you need, if one may fail?

### Solution

```python
from math import ceil

at_once = 900 * 0.030
workers = ceil(at_once / 0.6)
machines = ceil(workers / 8)
print(at_once, workers, machines, "+ 1 =", machines + 1)
```

Output:
```text
27.0 45 6 + 1 = 7
```

27 requests are in progress on average, so 45 workers on 6 machines hold the goal. A seventh machine covers the failure of one. On normal days, most of them can be switched off by the autoscaler.

### Key points

- Report percentiles, because averages hide the slow requests.
- Workers = arrivals per second times seconds per request, divided by the allowed share of busy time.
- Measure where the time goes. It is often the features and not the model.
- Dynamic batching trades a short wait for much more throughput under load.
- Limit the queue and refuse early, so that callers can use a fallback.

### Questions

Question: Why do you look at p99 and not at the average latency?
Answer: A few very slow requests hardly change the average, but real users meet them. If a page makes many calls, the chance to meet a slow one is high. p99 shows this tail, and goals should be set for it.

Question: How do you estimate the number of instances for a prediction service?
Answer: Arrivals per second times seconds per request gives the requests in progress. I divide by the wanted utilization, about 60 percent, and by the workers per machine, then add reserve for a failure. A load test with real inputs confirms the estimate.

Question: A prediction takes 60 ms, and the business wants 20 ms. What do you do?
Answer: I trace the request first. If reading features dominates, I combine or cache the reads. If the model dominates, I try a faster runtime, a smaller or quantized model, or distillation, and check the quality each time. I also ask whether the result can be computed in advance.

Question: Why does utilization of 95 percent lead to long waiting times?
Answer: Requests arrive unevenly. With almost no free capacity, each wave forms a queue that cannot be worked off before the next one. Waiting time grows sharply near full load, so services are planned for about 50 to 70 percent.

## Release a new model without risk
The new model has a better score on old data. That does not prove that it is better for real users, or even that it works in the service. So a release happens in steps, and at each step the damage of an error is small and the way back is short.

### The steps

| Step | What happens | What it shows | What it cannot show |
|---|---|---|---|
| **Offline test** | score on held-back data | quality on the past | effects on users |
| **Shadow** | gets real requests, answers are only stored | crashes, speed, strange values, differences | reactions of users |
| **Canary** | 1, 10, 50 percent of the users | errors and early effects | small effects |
| **A/B test** | two equal groups for a fixed time | effect on the business goal | long-term effects |
| **Full** | everybody gets it | quality over months | what the old model would do now |

**Shadow mode** is the step that beginners leave out and professionals like most. It costs computing power and carries no risk for users. Compare the two answers for the same request: how often do the decisions differ? Look at 50 of these cases by hand. If the models differ in 2 percent of the cases and the new one is right in most of them, that is a strong sign.

### Who gets the new version?

The choice must be stable: the same user always sees the same version. Compute it from the user id with a hash. A random choice for each request would let one user jump between versions.

```python
from hashlib import sha256


def bucket(user, test):
    return int(sha256(f"{test}:{user}".encode()).hexdigest(), 16) % 100


def version(user, percent, test="late-orders-15"):
    return "new" if bucket(user, test) < percent else "old"


users = [f"user-{n}" for n in range(10_000)]
at10 = {u for u in users if version(u, 10) == "new"}
at30 = {u for u in users if version(u, 30) == "new"}
print(len(at10), len(at30), "all early users stay:", at10 <= at30)
other = {u for u in users if version(u, 10, test="prices-3") == "new"}
print("in both tests:", len(at10 & other))
```

Output:
```text
997 2951 all early users stay: True
in both tests: 95
```

When you go from 10 to 30 percent, the first users keep the new version. The name of the test is part of the hash, so another test gets another selection. Otherwise the same users would always be the first victims, and two tests would disturb each other.

### Decide before you start

Write down the rules for stopping before the release, when nobody is in love with the new model:

```python
LIMITS = {
    "error_rate": ("at most", 0.01),
    "p99_ms": ("at most", 120),
    "share_flagged": ("change at most", 0.30),
    "missing_label_rate": ("at most", 0.05),
}


def judge(old, new):
    reasons = []
    for name, (kind, limit) in LIMITS.items():
        value = new[name]
        if kind == "change at most":
            value = abs(new[name] - old[name]) / old[name]
        if value > limit:
            reasons.append(f"{name}: {value:.2f} > {limit}")
    return ("roll back", reasons) if reasons else ("go on", [])


old = {"error_rate": 0.002, "p99_ms": 80, "share_flagged": 0.050,
       "missing_label_rate": 0.01}
good = {**old, "p99_ms": 95, "share_flagged": 0.056}
odd = {**old, "share_flagged": 0.120}
print(judge(old, good))
print(judge(old, odd))
```

Output:
```text
('go on', [])
('roll back', ['share_flagged: 1.40 > 0.3'])
```

The second version is not slower and makes no errors, but it flags more than twice as many orders. Perhaps it is right. A person should look before more users get it. Give each step enough time, at least one full day, better a week, because Monday morning is not Saturday night.

### Rollback

Going back must be **one** action, take minutes, and be practiced. For this the old version keeps running, or can be started at once, and data formats stay compatible: the new model may add a feature, but it may not remove one that the old model still needs. After a rollback, decide what happens with the decisions already made.

**Blue-green** is a simple way for this: two complete copies of the service exist, and a switch sends all traffic to one or the other. It is quick, but all users change at the same time, so it is good after a shadow phase.

### Bandits

In an A/B test, half of the users get the worse version until the end. A **multi-armed bandit** moves traffic to the better version while the test runs. This is useful for many short-lived options, such as headlines, with a result that is known at once. It makes a clean estimate of the effect harder, so for important decisions the A/B test stays the standard.

### Exercise

In shadow mode, the new model gives the same decision as the old one in 99.9 percent of 100,000 requests. The offline score was clearly better. What do you suspect, and what do you do?

### Solution

If the new model really were clearly better, more decisions should change. Perhaps the service loads the old file, or both use a stored result, or the threshold is so far from the scores that nothing crosses it. I check the version in the records, compare the raw scores and not only the decisions, and send some cases through the offline model. If all is correct, the gain does not matter for the decisions, and the release may not be worth the effort.

### Key points

- Release in steps: offline test, shadow, canary, A/B test, all users.
- Shadow mode finds technical errors and differences without a risk for users.
- Choose users by a hash of the id and the name of the test.
- Fix the rules for stopping before the start, and give each step enough time.
- A rollback is one practiced action, and data formats must allow it.

### Questions

Question: What can shadow mode show, and what not?
Answer: It shows whether the new model runs reliably, how fast it is, and how its answers differ on real requests. It cannot show how users react, because they never see those answers. For that I need a canary or an A/B test.

Question: What is the difference between a canary release and an A/B test?
Answer: A canary protects against damage: a small share gets the new version while I watch errors and speed. An A/B test measures the effect on a goal with two equal groups and a size fixed in advance. A canary usually comes first.

Question: Why do you assign users by a hash and not by chance at each request?
Answer: The same user must always see the same version, or the experience jumps and the results mix. A hash is stable without storing anything. With the test name in the hash, different tests get independent groups.

Question: Your rollback failed because the old model could not read the new data. How do you avoid this?
Answer: Changes to features and formats must work with both versions for a while: first add the new field, then release the model, and remove the old field only when no version that may return needs it. I also practice the rollback before a release.
