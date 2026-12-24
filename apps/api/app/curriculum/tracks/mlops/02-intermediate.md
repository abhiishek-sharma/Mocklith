---
title: Going further
level: intermediate
---

## Batch predictions or an online service
There are two main ways to use a model. Batch prediction runs on a schedule, scores many rows and stores the results, for example a nightly list of customers likely to leave. It is simple and cheap, and a failed run can start again. An online service answers one request at a time, for example a fraud check during payment. It must be fast and always available, and it needs its features at that moment. Choose online only when the answer depends on something that has just happened. For a service, plan what to do when the model is slow or down, such as a time limit and a simple rule as a fallback. Report slow requests with a high percentile, because an average hides them.

```python
def decide(amount, score):
    if score is None:  # the model timed out
        return "review" if amount > 500 else "accept"
    return "review" if score > 0.8 else "accept"


print(decide(900, 0.2))
print(decide(900, None))
print(decide(20, None))
```

Output:
```text
accept
review
accept
```

### Key points

- A batch job, because the emails go out once a week and nothing depends on the last second.

### Questions

Question: A shop wants weekly product emails chosen by a model. Would you build an online service or a batch job, and why?
Answer: A batch job, because the emails go out once a week and nothing depends on the last second. It can score all customers beforehand, and it is cheaper and easier to run again after a failure.

## Safe rollout of a new model
A better score on old data does not prove that a model is better in real use. A model registry holds each version with its scores, its data and its state, so you know what is running and can go back. Release in steps. In shadow mode, the new model gets real requests, but its answers are only stored. This finds crashes, slow replies and strange values before any user is affected. A canary then sends a small share of users to the new model, and you compare errors and results. An A/B test runs long enough to measure the effect on a business goal. Decide in advance what makes you roll back, and keep the old version ready to serve.

```python
from zlib import crc32


def version_for(user_id, canary_percent):
    bucket = crc32(user_id.encode()) % 100
    return "new" if bucket < canary_percent else "old"


users = [f"user-{n}" for n in range(1000)]
print({version_for(u, 0) for u in users}, {version_for(u, 100) for u in users})
print(version_for("user-7", 10) == version_for("user-7", 10))
```

Output:
```text
{'old'} {'new'}
True
```

### Key points

- It shows whether the new model runs reliably, how fast it is and how its answers differ on real requests.

### Questions

Question: What can shadow mode show you, and what can it not show?
Answer: It shows whether the new model runs reliably, how fast it is and how its answers differ on real requests. It cannot show how users react, because they never see those answers.
