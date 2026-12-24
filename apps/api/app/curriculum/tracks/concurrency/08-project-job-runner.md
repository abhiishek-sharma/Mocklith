---
title: Project, a job runner
level: advanced
---

## Step 1: workers, a bounded queue and results
In this chapter you build a job runner: a component that takes tasks, runs several at the same time, limits itself, repeats failed ones and stops cleanly. Real programs use such a component for sending mails, making pictures or calling partners. You will use most tools of this course in about a hundred lines.

### Decide the behavior first

Write down the answers before the code. Interviewers ask exactly these questions.

| Question | Decision |
|---|---|
| How many jobs at once? | a fixed number of workers |
| What if too many jobs arrive? | the queue has a limit, `submit` says no |
| How does the caller get the result? | a future |
| What if a job raises an error? | it lands in the future, and the worker goes on |
| How does it end? | finish what is in the queue, then stop |

### The first version

```python
import queue
import threading
from concurrent.futures import Future


class Rejected(Exception):
    pass


class Runner:
    def __init__(self, workers=2, limit=10):
        self._jobs = queue.Queue(maxsize=limit)
        self._lock = threading.Lock()
        self._open = True
        self._threads = [
            threading.Thread(target=self._work, name=f"runner-{n}")
            for n in range(workers)
        ]
        for thread in self._threads:
            thread.start()

    def submit(self, function, *args):
        future = Future()
        with self._lock:
            if not self._open:
                raise Rejected("runner is closed")
            try:
                self._jobs.put_nowait((future, function, args))
            except queue.Full:
                raise Rejected("queue is full") from None
        return future

    def _work(self):
        while True:
            job = self._jobs.get()
            if job is None:
                return
            future, function, args = job
            if not future.set_running_or_notify_cancel():
                continue
            try:
                future.set_result(function(*args))
            except Exception as error:
                future.set_exception(error)

    def close(self):
        with self._lock:
            if not self._open:
                return
            self._open = False
        for _ in self._threads:
            self._jobs.put(None)
        for thread in self._threads:
            thread.join()


runner = Runner(workers=3)
futures = [runner.submit(pow, n, 2) for n in range(5)]
broken = runner.submit(int, "x")
print([future.result() for future in futures])
print(type(broken.exception()).__name__)
runner.close()
try:
    runner.submit(print, "late")
except Rejected as error:
    print(error)
```

Output:
```text
[0, 1, 4, 9, 16]
ValueError
runner is closed
```

### Why each part is there

**The lock in `submit`.** Without it, this order is possible: `submit` sees that the runner is open. Then `close` runs and puts the stop markers into the queue. Then `submit` adds its job **behind** the markers. No worker will ever take it, and the caller waits for the future forever. Checking and adding must be one step with respect to closing.

**`put_nowait` under the lock.** A waiting `put` would hold the lock while the queue is full, and `close` could not get it. "Never wait while holding a lock" is the rule from the second chapter.

**The markers are put outside the lock.** Here a waiting `put` is fine. The runner is already closed, workers keep taking jobs, and so room appears.

**`set_running_or_notify_cancel`.** The caller may cancel a future while the job is still in the queue. Then this method returns `False`, and the worker skips the job.

**`except Exception` around each job.** One bad job must not kill a worker. The error goes to the one who asked.

**Names for the threads.** They make a thread dump readable.

### Test it

The happy path is not enough. These cases find mistakes:

```python
import queue
import threading


def check_limit(limit):
    jobs, gate = queue.Queue(maxsize=limit), threading.Event()

    def worker():
        jobs.get()
        gate.wait()

    thread = threading.Thread(target=worker)
    thread.start()
    jobs.put("running")
    while not jobs.empty():     # until the worker has taken it
        pass
    accepted = 0
    for n in range(limit + 3):
        try:
            jobs.put_nowait(n)
            accepted += 1
        except queue.Full:
            break
    gate.set()
    thread.join()
    return accepted


print(check_limit(2), check_limit(5))
```

Output:
```text
2 5
```

The **gate** keeps the worker busy at a known point. So the test can fill the queue exactly, without any sleep. For the whole runner, write the same test with a job that waits for the gate. Further tests: closing twice, closing with waiting jobs, an error in a job followed by a good job, cancelling a waiting job.

### Exercise

The caller wants to wait for all jobs that were submitted so far, without closing the runner. How do you offer this with little code?

### Solution

The caller already has the futures and can wait for them: `concurrent.futures.wait(futures, timeout=30)` returns two sets, those that are done and those that are not. Nothing new is needed in the runner. If callers do not keep their futures, the runner could count unfinished jobs and wait on a condition until the count is zero, which is what `queue.join()` with `task_done()` does. The first way is better, because each caller waits only for their own jobs.

### Key points

- Decide on limits, errors, results and the end before writing code.
- Checking "is it open?" and adding a job must be one step with respect to closing.
- Errors go into the future, and the worker continues.
- Use a gate in tests to hold a worker at a known point.

### Questions

Question: What can go wrong between submitting a job and closing a job runner?
Answer: A job may be added after the stop markers, so no worker takes it, and its caller waits forever. The check that the runner is open and the adding must be done under the same lock that closing uses.

Question: Why does submit reject work when the queue is full, and does not wait?
Answer: It makes overload visible to the caller at once, who can answer "try later" or slow down. Waiting is a possible choice too, for batch work. What must be avoided is a queue without a limit, which hides the problem until memory and waiting times explode.

Question: How do you test the behavior of a full queue without sleep?
Answer: Submit a job that waits for an event, so that the worker is busy at a known point. Then fill the queue and check that the next submit is refused. Finally set the event so that everything can finish.

## Step 2: retries, timeouts, limits and numbers
The first version works for jobs that are quick and never fail. Real jobs call other systems. Now we add repeated attempts, a rate limit and numbers for the dashboard. Each is a small piece of its own, so the runner stays simple.

### Retries

Not every error deserves another attempt. "Address does not exist" will fail again. "Connection lost" may not. So a job says which errors are temporary:

```python
import random


class Temporary(Exception):
    pass


def with_retries(function, attempts, sleep, rng):
    def run(*args):
        for attempt in range(1, attempts + 1):
            try:
                return function(*args)
            except Temporary:
                if attempt == attempts:
                    raise
                longest = 0.1 * 2 ** (attempt - 1)
                sleep(rng.uniform(longest / 2, longest))
    return run


calls, pauses = [], []


def send(name):
    calls.append(name)
    if len(calls) < 3:
        raise Temporary("connection lost")
    return f"sent to {name}"


job = with_retries(send, 4, pauses.append, random.Random(7))
print(job("ada"), len(calls))
print([0.05 <= pauses[0] <= 0.1, 0.1 <= pauses[1] <= 0.2])
```

Output:
```text
sent to ada 3
[True, True]
```

`sleep` and the random source are passed in. In production they are `stop.wait` and `random`. In the test, the pauses are only recorded, so it runs at once and always gives the same result.

There is a hidden cost: while a job waits for its next attempt, it occupies a worker. With many failing jobs, all workers sleep. A better runner puts the job into a list of delayed jobs, ordered by time, and one thread moves them back into the queue when they are due.

A repeated job may have worked the first time, and only the answer was lost. So the job must be idempotent. Give it a key, and let the receiver ignore a key that it knows.

### Rate limit

A partner allows ten calls per second. The number of workers does not control this, because quick calls give more than one per worker and second. A **token bucket** does. The bucket holds up to `size` tokens and gets `rate` new ones per second. Each call takes one.

```python
import threading


class TokenBucket:
    def __init__(self, rate, size, clock):
        self._rate, self._size, self._clock = rate, size, clock
        self._tokens, self._last = size, clock()
        self._lock = threading.Lock()

    def try_take(self):
        with self._lock:
            now = self._clock()
            gained = (now - self._last) * self._rate
            self._tokens = min(self._size, self._tokens + gained)
            self._last = now
            if self._tokens >= 1:
                self._tokens -= 1
                return True
            return False


time_now = 0.0
bucket = TokenBucket(rate=2, size=3, clock=lambda: time_now)
print([bucket.try_take() for _ in range(5)])
time_now = 1.0
print([bucket.try_take() for _ in range(3)])
```

Output:
```text
[True, True, True, False, False]
[True, True, False]
```

A short burst of three is allowed, and then two per second. No background thread is needed: the tokens are calculated from the time that has passed. The whole method is one critical section, since it is "check, then act". For the clock, use `time.monotonic`, which never jumps when somebody corrects the system time.

### Time limits

You cannot stop a running Python thread from outside. So the limit must be inside the job: a timeout for the network call, or a stop event that is checked in loops. The runner can do two things: refuse to start a job whose deadline has already passed, and report jobs that run too long.

```python
import time


def run_before(deadline, function, *args, clock=time.monotonic):
    if clock() >= deadline:
        raise TimeoutError("too old, not started")
    return function(*args)


print(run_before(10, len, "abc", clock=lambda: 9))
try:
    run_before(10, len, "abc", clock=lambda: 12)
except TimeoutError as error:
    print(error)
```

Output:
```text
3
too old, not started
```

Skipping old jobs is very effective in an overload. The server then spends its time on requests that somebody still waits for.

### Numbers

Four numbers tell you whether the runner is healthy: jobs waiting, jobs running, the age of the oldest waiting job, and finished jobs by result. Update them under one lock, and read them as one consistent snapshot:

```python
import threading
from collections import Counter


class Stats:
    def __init__(self):
        self._lock = threading.Lock()
        self._counts = Counter()

    def move(self, source, target):
        with self._lock:
            if source:
                self._counts[source] -= 1
            self._counts[target] += 1

    def snapshot(self):
        with self._lock:
            return dict(sorted(self._counts.items()))


stats = Stats()
for _ in range(3):
    stats.move(None, "waiting")
stats.move("waiting", "running")
stats.move("running", "done")
stats.move("waiting", "running")
print(stats.snapshot())
```

Output:
```text
{'done': 1, 'running': 1, 'waiting': 1}
```

`move` changes two numbers in one step, so the total always fits.

### Put it together

The parts combine without knowing each other: `runner.submit(run_before, deadline, with_retries(send, 4, stop.wait, random), "ada")`. The runner knows nothing about retries. The retry wrapper knows nothing about queues. Each can be tested alone, and most tests need no thread at all.

### What a real system adds

- **Durability.** Jobs in memory are lost in a crash. Keep them in a table or a broker, and delete them only when they are done.
- **A dead letter place** for jobs that failed too often, with the error, so that a person can look.
- **Several machines**, with claims that expire.
- **Priorities**, with a reserved share for normal jobs, so that none starves.

For production, take a proven tool of your platform. But now you can judge its settings: concurrency, prefetch, visibility timeout, maximum attempts and backoff are exactly the decisions that you made here.

### Exercise

All jobs go to three different partners. Partner B gets slow, and suddenly nothing works any more, not even jobs for A and C. Why, and how do you change the design?

### Solution

All workers are busy waiting for B, so no one is free for A and C. Give each partner its own runner with its own workers and queue (a bulkhead). Then only the jobs for B pile up, and its limited queue rejects new ones quickly. Add a short timeout to the calls and a **circuit breaker**: after many failures in a row, do not call B at all for some seconds, fail at once, and then try with a single job whether B has recovered.

### Key points

- Repeat only temporary errors, a limited number of times, with growing random pauses.
- A token bucket limits calls per second and allows short bursts.
- Pass in the clock, the sleep and the random source, so that tests are fast and repeatable.
- Do not start jobs whose deadline has passed.
- Separate workers per dependency keep one slow partner from stopping everything.

### Questions

Question: How does a token bucket rate limiter work?
Answer: A bucket holds up to a fixed number of tokens and is refilled at a constant rate. Each call takes one token and is refused or delayed if none is there. The size allows short bursts, and the rate limits the average. The refill can be calculated from the elapsed time.

Question: Which errors should a job runner retry?
Answer: Temporary ones, such as lost connections, timeouts and "too busy" answers. Permanent ones, such as invalid data, should fail at once. Retries need a maximum, growing delays with a random part, and an idempotent job, because the first attempt may have worked.

Question: Why use a monotonic clock for timeouts and rate limits?
Answer: The normal clock can jump, for example when the system corrects its time. A timeout could then fire at once or never. A monotonic clock only moves forward, so differences between two readings are reliable.

Question: What is the bulkhead pattern?
Answer: You give each dependency or kind of work its own limited resources, such as a separate pool. If one dependency gets slow, only its part fills up, and the rest of the system keeps working.
