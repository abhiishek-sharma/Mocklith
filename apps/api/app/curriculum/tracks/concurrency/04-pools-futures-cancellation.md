---
title: Pools, futures and cancellation
level: intermediate
---

## Thread pools and their size
Starting a thread for each task has two problems. Creating it costs time, and nothing limits the number. If ten thousand requests arrive at once, ten thousand threads fight for memory and processor time, and the machine goes down. A **thread pool** keeps a number of threads that take tasks from a queue. When a thread is done with a task, it takes the next.

```python
from concurrent.futures import ThreadPoolExecutor
import time


def load(name):
    time.sleep(0.02)  # stands for a network call
    return f"{name}: {len(name)}"


names = ["red", "green", "blue", "violet"]
start = time.perf_counter()
with ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(load, names))
print(results)
print("together:", time.perf_counter() - start < 0.06)
```

Output:
```text
['red: 3', 'green: 5', 'blue: 4', 'violet: 6']
together: True
```

`map` returns results in the order of the inputs, not in the order in which they finish. At the end of the `with` block, the pool waits for all tasks and stops its threads.

In Java, the interface is `ExecutorService`:

```java
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class Main {
    public static void main(String[] args) throws Exception {
        List<Callable<Integer>> tasks = List.of(
            () -> "red".length(), () -> "green".length(), () -> 4);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            int sum = 0;
            for (Future<Integer> f : pool.invokeAll(tasks)) sum += f.get();
            System.out.println(sum);
        }
    }
}
```

Output:
```text
12
```

Since Java 19, an executor can stand in a `try` block, which shuts it down at the end. Before that, you call `shutdown()` and `awaitTermination()`. If you forget it, the pool's threads keep the program alive.

### How many threads?

For **calculation**, use about as many threads as cores. More only add switching.

For **waiting**, more are useful. A common estimate is:

```text
threads = cores * (1 + waiting time / calculating time)
```

If a task waits 90 milliseconds and calculates 10, then on 4 cores `4 * (1 + 9) = 40` threads keep the cores busy.

```python
def threads(cores, waiting_ms, calculating_ms):
    return round(cores * (1 + waiting_ms / calculating_ms))


print(threads(4, 90, 10), threads(8, 0, 25), threads(4, 5, 20))
```

Output:
```text
40 8 5
```

This is a start for measuring, not a law. And the resource behind the pool sets its own limit. If the database allows 20 connections, 200 threads only wait in another line.

### The queue in front

A pool has a queue, and its limit matters more than the number of threads. `Executors.newFixedThreadPool` in Java and Python's `ThreadPoolExecutor` have a queue **without a limit**. When more work arrives than is handled, the queue hides the overload. Every answer gets slower, and memory grows.

In Java, build the pool yourself for production:

```java
var pool = new ThreadPoolExecutor(
    8, 8, 0, TimeUnit.SECONDS,
    new ArrayBlockingQueue<>(100),
    new ThreadPoolExecutor.CallerRunsPolicy());
```

With `CallerRunsPolicy`, a caller who finds the queue full does the task itself. This slows it down, which is backpressure. `AbortPolicy`, the default, throws an exception, so you can answer "try again later". In Python, a semaphore around `submit` does the job.

A detail that surprises many Java developers: a pool with a small core size and a large maximum starts extra threads only when the **queue is full**. With an unlimited queue, it never does.

### Deadlock in a pool

A task that waits for another task in the same pool is dangerous:

```python
from concurrent.futures import ThreadPoolExecutor, TimeoutError

pool = ThreadPoolExecutor(max_workers=1)


def outer():
    inner = pool.submit(lambda: "inner done")
    try:
        return inner.result(timeout=0.1)
    except TimeoutError:
        return "nobody is free to run the inner task"


print(pool.submit(outer).result())
pool.shutdown()
```

Output:
```text
nobody is free to run the inner task
```

With one thread it fails always. With ten threads it fails when ten outer tasks run at once, so you see it only under load. Use a second pool for inner tasks, or write the code so that no task waits inside the pool.

### Separate pools

If all kinds of work share one pool, a slow partner service can occupy all threads, and then even the health check gets no answer. Give each dependency its own small pool or semaphore. The failure of one stays in its part. This is called a **bulkhead**, after the walls that divide a ship.

### Virtual threads change the picture

In Java 21 and later, `Executors.newVirtualThreadPerTaskExecutor()` starts a new light thread for each task. They are so cheap that a pool for waiting work is not needed. Do not pool them. Limits are still needed for the resources behind: use a semaphore. For calculation they bring nothing, because the cores are the limit.

### Exercise

A service has a pool of 50 threads. Each request calls a partner that normally answers in 100 milliseconds. How many requests per second can the pool handle? What happens when the partner suddenly needs 5 seconds?

### Solution

Each thread handles 10 requests per second, so 50 threads handle 500. At 5 seconds per call, a thread handles 0.2 per second, so the pool handles 10. If 300 requests per second still arrive, 290 of them pile up every second. All threads are busy within a fraction of a second, and other work in the same pool stops too. The cures are a timeout, for example 500 milliseconds, a queue with a limit, a separate pool for this partner, and a circuit breaker that stops calling for a while after many failures.

### Key points

- A pool limits the number of threads and reuses them.
- For calculation, use about as many threads as cores, and for waiting more, up to what the resource behind allows.
- Put a limit on the queue and decide what happens when it is full.
- Never let a task wait for another task in the same pool.
- Give each slow dependency its own pool or limit.

### Questions

Question: Every task in a pool of 10 threads starts a second task in the same pool and waits for it. What can happen?
Answer: If ten outer tasks run at once, all threads are busy waiting, and none is free for the inner tasks. Nothing can continue, which is a deadlock without any lock. Use a separate pool, or combine the steps without waiting inside a task.

Question: How do you choose the size of a thread pool?
Answer: For calculation, about the number of cores. For waiting, cores times one plus the ratio of waiting to calculating time is a starting point. Then I check the limits behind it, such as database connections, and measure under real load.

Question: What is wrong with Executors.newFixedThreadPool in a server?
Answer: Its queue has no limit. When requests arrive faster than they are handled, tasks pile up, latency grows without an error, and memory can run out. A ThreadPoolExecutor with a bounded queue and a rejection policy makes the overload visible.

Question: Should you pool virtual threads in Java?
Answer: No. They are cheap to create, and one per task is the intended use. If you need to limit access to something, such as a database, use a semaphore. A pool for heavy calculation should still be based on normal threads and the number of cores.

## Futures and how to combine them
When you give a task to a pool, the result does not exist yet. You get an object that stands for it: a **future**, also called a promise or a task. You can ask it for the result, and it waits if needed.

```python
from concurrent.futures import ThreadPoolExecutor


def price(product):
    if product == "salt":
        raise LookupError("unknown product")
    return len(product)


with ThreadPoolExecutor() as pool:
    good = pool.submit(price, "tea")
    bad = pool.submit(price, "salt")
    print(good.result())
    print(type(bad.exception()).__name__)
    try:
        bad.result()
    except LookupError as error:
        print("error:", error)
```

Output:
```text
3
LookupError
error: unknown product
```

A future is in one of these states: waiting, running, done with a value, done with an error, or cancelled. It changes only once from unfinished to finished. `result()` raises the exception that happened inside the task. So the error finally reaches the code that asked for the work.

> A future whose result nobody asks for swallows its error. If you use `submit` and forget the future, a failing task leaves no trace at all.

### As they finish

`map` gives results in input order. If the first is slow, you wait although others are ready. `as_completed` gives the futures in the order in which they finish:

```python
from concurrent.futures import ThreadPoolExecutor, as_completed
import time


def load(name, seconds):
    time.sleep(seconds)
    return name


with ThreadPoolExecutor() as pool:
    futures = {pool.submit(load, n, s): s
               for n, s in [("slow", 0.2), ("quick", 0.01)]}
    for future in as_completed(futures):
        print(future.result(), futures[future])
```

Output:
```text
quick 0.01
slow 0.2
```

The dictionary from future to input is a common trick. It tells you which input a result belongs to.

### Combine without waiting

Waiting for a future with `result()` or Java's `get()` blocks a thread. Newer interfaces let you say what should happen **next**, and no thread waits. In Java this is `CompletableFuture`:

```java
import java.util.concurrent.CompletableFuture;

public class Main {
    static CompletableFuture<Integer> price(String product) {
        return CompletableFuture.supplyAsync(() -> product.length() * 10);
    }

    static CompletableFuture<Integer> rate(int price) {
        return CompletableFuture.supplyAsync(() -> price > 35 ? 20 : 0);
    }

    public static void main(String[] args) {
        CompletableFuture<Integer> tea = price("tea");
        CompletableFuture<Integer> rice = price("rice");

        String text = tea
            .thenCombine(rice, Integer::sum)
            .thenApply(sum -> "sum " + sum)
            .join();
        System.out.println(text);

        System.out.println(rice.thenCompose(Main::rate).join());

        int safe = price(null)
            .exceptionally(error -> -1)
            .join();
        System.out.println(safe);
    }
}
```

Output:
```text
sum 70
20
-1
```

| Need | Java | JavaScript | Python asyncio |
|---|---|---|---|
| change the result | `thenApply` | `then` | code after `await` |
| next async step | `thenCompose` | `then` | `await` the next |
| join two | `thenCombine` | `Promise.all` | `gather` |
| wait for all | `allOf` | `Promise.all` | `TaskGroup`, `gather` |
| first one done | `anyOf` | `Promise.race` | `wait(FIRST_COMPLETED)` |
| handle an error | `exceptionally`, `handle` | `catch` | `try` / `except` |

`thenApply` with a function that itself returns a future gives you a future inside a future. `thenCompose` flattens it.

`supplyAsync` without a second argument uses a pool that the whole program shares. Its size is about the number of cores. Do not put slow network calls into it. Pass your own executor.

### Wait for all, and errors

When you wait for several futures, decide what one failure means:

- **All or nothing**: the first error ends the whole. Cancel the others, because nobody needs them.
- **Take what works**: collect results and errors separately. In JavaScript this is `Promise.allSettled`, in Python `gather(..., return_exceptions=True)`.

```javascript
const load = async (name) => {
  if (name === "map") throw new Error("offline");
  return `${name} ok`;
};

const results = await Promise.allSettled(
  ["news", "map", "mail"].map(load),
);
for (const r of results) {
  console.log(r.status, r.value ?? r.reason.message);
}
```

Output:
```text
fulfilled news ok
rejected offline
fulfilled mail ok
```

A page with several independent boxes wants the second kind. A bank transfer wants the first.

### Calculate once, share the result

Futures solve another problem from an earlier lesson. A thousand requests need the same expensive value that is not in the cache yet. Store the **future** in the cache, not the value. The first request creates it, and all others find it and wait for the same result:

```python
import threading
from concurrent.futures import Future


class Once:
    def __init__(self, load):
        self._load, self._lock, self._items = load, threading.Lock(), {}

    def get(self, key):
        with self._lock:
            future = self._items.get(key)
            mine = future is None
            if mine:
                future = self._items[key] = Future()
        if mine:
            try:
                future.set_result(self._load(key))
            except Exception as error:
                with self._lock:
                    del self._items[key]
                future.set_exception(error)
        return future.result()


calls = []
cache = Once(lambda key: calls.append(key) or key.upper())
threads = [
    threading.Thread(target=cache.get, args=("tea",)) for _ in range(20)
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(cache.get("tea"), len(calls))
```

Output:
```text
TEA 1
```

The lock is held only to look up and store the future, not during the slow load. After an error, the entry is removed, so that the next request can try again.

### Exercise

A page needs the user (50 ms), and then the user's orders (80 ms) and messages (120 ms), both of which need the user's id. Independent of that, it needs the weather (100 ms). What is the shortest possible time, and how do you combine the futures?

### Solution

The longest chain is user, then messages: 50 + 120 = 170 milliseconds. Start the user and the weather at once. When the user is there, start orders and messages together. In Java terms: `user.thenCompose(u -> orders(u).thenCombine(messages(u), Page::new))`, and combine the result with the weather by another `thenCombine`. A frequent mistake is to wait for the user first and only then start the weather, which works here because the weather is short, but wastes time as soon as it is the longest part.

### Key points

- A future stands for a result that comes later, and it carries the error too.
- Asking for the result raises the error of the task. An ignored future hides it.
- Chain with `thenApply` and `thenCompose`, and join with `thenCombine` or `Promise.all`, so that no thread waits.
- Decide for each group whether one failure ends all or whether you take what works.
- A cache of futures makes sure that an expensive value is calculated once.

### Questions

Question: What is a future, and what happens to an exception in its task?
Answer: A future is an object for a result that is not ready yet. If the task fails, the exception is stored in the future and raised again when somebody asks for the result. If nobody asks, the error is lost silently, so every future needs an owner.

Question: What is the difference between thenApply and thenCompose in Java?
Answer: thenApply takes a function that returns a plain value. thenCompose takes a function that returns another CompletableFuture and flattens the result, so you do not get a future inside a future. Use it to chain asynchronous steps.

Question: How do you stop a thousand requests from calculating the same missing cache entry?
Answer: Store a future in the cache under a short lock. The first request creates it and does the work, and all others find it and wait for the same result. If the work fails, remove the entry, so that a later request can try again.

Question: What is the difference between Promise.all and Promise.allSettled?
Answer: Promise.all rejects as soon as one promise rejects, so it suits work where all parts are needed. allSettled waits for all and reports a status for each, so you can show the parts that worked.

## Timeouts, cancellation and a clean stop
Starting work is easy. Ending it early is where many programs are weak. A user closes the page, a partner does not answer, the platform wants to replace the server. In each case, running work should stop soon and leave everything in order.

### You cannot kill a thread safely

It seems natural to stop a thread from outside. Nearly all languages forbid it or advise against it. A thread that dies at a random point may hold a lock forever or leave data half changed. So cancellation is **cooperative**: one side asks, and the other checks and ends by itself at a safe point.

```python
import threading


def worker(stop, done):
    while not stop.wait(timeout=0.005):   # sleeps, wakes on stop
        done.append("tick")
    done.append("closed files")


stop = threading.Event()
done = []
thread = threading.Thread(target=worker, args=(stop, done))
thread.start()
while not done:
    stop.wait(0.001)
stop.set()
thread.join()
print(done[0], "/", done[-1])
```

Output:
```text
tick / closed files
```

The worker waits **on the event**, not with `time.sleep`. So it reacts at once when the stop comes, and not only after its pause.

### The mechanisms by language

| Language | Ask | Notice |
|---|---|---|
| Python threads | `event.set()` | `event.is_set()`, `event.wait()` |
| Python asyncio | `task.cancel()` | `CancelledError` at an `await` |
| Java | `thread.interrupt()`, `future.cancel(true)` | `InterruptedException`, `isInterrupted()` |
| Go | `cancel()` of a context | `<-ctx.Done()` |
| JavaScript | `controller.abort()` | the `signal` option |
| Rust async | drop the future | the code stops at its await |

In Java, a blocking method such as `sleep` or `take` reacts to an interrupt by throwing `InterruptedException` and **clears** the mark. The worst thing you can do is to catch it and go on:

```java
public class Main {
    static void work() {
        try {
            while (true) {
                Thread.sleep(10_000);   // stands for waiting for work
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // set the mark again
            System.out.println("closing files");
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            work();
            System.out.println(Thread.currentThread().isInterrupted());
        });
        worker.start();
        worker.interrupt();
        worker.join();
    }
}
```

Output:
```text
closing files
true
```

The `try` is around the whole loop, so the interrupt ends it. Because `work` sets the mark again, the code that called it can see that the thread was asked to stop. An empty `catch` inside the loop would swallow the request, and the thread would run on.

### Timeouts

Every wait for something outside your program needs a limit: network calls, locks, queues, futures. Without one, a hanging partner takes your threads one by one until none is left.

- Choose the limit from what the caller accepts, not from what seems generous. If the page must answer in 2 seconds, a call with a limit of 30 makes no sense.
- A timeout tells you nothing about the other side. The payment may have been made. Before you repeat an action that changes something, it must be **idempotent**, which means that doing it twice has the same effect as once. An idempotency key does this.
- Ending your wait does not end the work. `future.result(timeout=1)` in Python stops waiting, and the task keeps running and keeps its thread. The function inside needs its own limit.

### Pass on a deadline

In a chain of calls, separate timeouts add up. If A waits 2 seconds for B, and B waits 2 seconds for C, B may still work for an answer that A has given up on. Pass on a **deadline**, a fixed moment, and let each step use what is left. Go's `context` does this:

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func query(ctx context.Context, name string, need time.Duration) error {
	select {
	case <-time.After(need):
		fmt.Println(name, "done")
		return nil
	case <-ctx.Done():
		return fmt.Errorf("%s: %w", name, ctx.Err())
	}
}

func main() {
	limit := 100 * time.Millisecond
	ctx, cancel := context.WithTimeout(context.Background(), limit)
	defer cancel()
	fmt.Println(query(ctx, "users", time.Millisecond))
	err := query(ctx, "orders", 5*time.Second)
	fmt.Println(err, errors.Is(err, context.DeadlineExceeded))
}
```

Output:
```text
users done
<nil>
orders: context deadline exceeded true
```

Both calls share one limit of 100 milliseconds.

### Stop a whole service

When a platform replaces your server, it sends a signal and kills the process some time later, often after 30 seconds. A clean stop uses this time:

1. Report "not ready", so that no new requests are sent to you.
2. Stop accepting work, and stop taking from queues.
3. Let running work finish, with a limit shorter than the platform's.
4. Cancel what is still running after that.
5. Close pools, flush logs, end.

Even so, a power failure gives no signal. So work must also survive a sudden end: keep it in a queue that delivers it again, and make it repeatable.

### Clean up when cancelled

Use the block forms, `with`, `try`/`finally`, `defer`, so that files are closed and locks released on every way out. In async Python, cancellation arrives as an exception at an `await`. Do your cleanup and **raise it again**. If you swallow it, the caller waits for a task that ignores the request.

### Exercise

A worker thread loops over 10,000 pictures and scales each, about 50 milliseconds per picture. The user presses "cancel". Where do you check the stop flag, and what happens to the pictures that are already done?

### Solution

Check once per picture, at the top of the loop. Then the worker stops within about 50 milliseconds, which feels immediate, and no picture is half written. Checking inside the scaling would only make the code harder. The finished pictures need a decision that belongs to the product: keep them and allow continuing later, or remove them. For the second, write everything to a temporary folder and rename it at the end, so that a cancelled run leaves nothing visible.

### Key points

- Threads are stopped by asking. They check a flag or a signal at safe points and end by themselves.
- In Java, do not swallow `InterruptedException`. Set the mark again or pass it on.
- Every wait for the outside needs a time limit, and a chain of calls should share one deadline.
- A timeout does not say whether the action happened, so repeated actions must be idempotent.
- Stop a service in steps, and design work so that it survives a sudden end too.

### Questions

Question: Why do languages not offer a safe way to kill a thread?
Answer: The thread may be anywhere, for example in the middle of a change or holding a lock. Killing it there would leave broken data or a lock that is never released. So cancellation is a request, and the thread ends itself at a point where everything is consistent.

Question: What should you do when you catch an InterruptedException?
Answer: Either let it pass to the caller, or clean up, call Thread.currentThread().interrupt() to set the mark again, and end the work. Catching it and going on hides the request, so the thread can no longer be stopped.

Question: A call to a payment service times out. May you simply repeat it?
Answer: Only if the call is idempotent. The first call may have succeeded, and only the answer was lost. Send the same idempotency key with each attempt, so the service recognizes the repetition, or ask for the state of the payment first.

Question: What is the advantage of a deadline over separate timeouts?
Answer: A deadline is one moment for the whole chain of calls. Each step knows how much time is left and gives up when the caller has already given up. With separate timeouts, the times add up, and services work on answers that nobody waits for.
