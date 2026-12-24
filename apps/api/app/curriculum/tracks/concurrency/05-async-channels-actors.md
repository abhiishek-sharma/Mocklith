---
title: Async code, channels and actors
level: intermediate
---

## Event loops and async functions
A server with ten thousand open connections does almost nothing for most of them. Giving each one a thread costs a lot of memory only for waiting. An **event loop** turns this around: one thread looks after all connections and does a small piece of work whenever one of them is ready.

### What the loop does

The operating system can tell a program which of its many connections have new data. The loop is simple:

1. Run everything that is ready.
2. Ask the system: "wake me when one of these connections is ready, or when the next timer is due".
3. Sleep until then, and start again.

We can build a tiny one with Python generators. `yield` gives control back to the loop, which is exactly what `await` does at the lowest level:

```python
import heapq


def run(tasks):
    now, ready, order = 0, [], 0
    for task in tasks:
        heapq.heappush(ready, (0, order, task))
        order += 1
    while ready:
        now, _, task = heapq.heappop(ready)
        try:
            delay = next(task)
        except StopIteration:
            continue
        heapq.heappush(ready, (now + delay, order, task))
        order += 1
    return now


def cook(name, minutes):
    print("start", name)
    yield minutes
    print("done", name)


print("time:", run([cook("rice", 12), cook("egg", 7)]))
```

Output:
```text
start rice
start egg
done egg
done rice
time: 12
```

The clock here is only a number, so the program runs at once. Two dishes with 12 and 7 minutes are ready after 12, with one cook. A real loop sleeps and also watches network connections.

### async and await

Languages hide this machinery behind two words. An `async` function can pause. At `await`, it gives control back to the loop until the result is there. Python's version:

```python
import asyncio


async def load(name, delay, log):
    log.append(f"ask {name}")
    await asyncio.sleep(delay)
    log.append(f"got {name}")
    return len(name)


async def main():
    log = []
    sizes = await asyncio.gather(
        load("orders", 0.03, log),
        load("users", 0.01, log),
    )
    print(sizes)
    print(log)


asyncio.run(main())
```

Output:
```text
[6, 5]
['ask orders', 'ask users', 'got users', 'got orders']
```

`gather` starts both and waits for both. The results come in the order of the arguments, whichever finishes first. If you write `await load(...)` twice, one after the other, nothing overlaps. This is the most common beginner mistake.

### Do not block the loop

There is only one thread. While your code calculates or calls a blocking function, no other task runs, no timer fires, and no connection is served.

```python
import asyncio
import time


async def heartbeat(beats):
    while True:
        beats.append(time.perf_counter())
        await asyncio.sleep(0.01)


async def longest_gap(job):
    beats = []
    task = asyncio.create_task(heartbeat(beats))
    await asyncio.sleep(0.03)
    await job()
    await asyncio.sleep(0.03)
    task.cancel()
    return max(b - a for a, b in zip(beats, beats[1:]))


async def blocking():
    time.sleep(0.3)


async def in_thread():
    await asyncio.to_thread(time.sleep, 0.3)


print("blocking:", asyncio.run(longest_gap(blocking)) >= 0.3)
print("in a thread:", asyncio.run(longest_gap(in_thread)) >= 0.3)
```

Output:
```text
blocking: True
in a thread: False
```

With `time.sleep`, the heartbeat stopped for 0.3 seconds. `asyncio.to_thread` moved the blocking call to another thread, and the loop went on. Typical blockers are ordinary database drivers and HTTP clients, reading large files, hashing passwords, and parsing a huge JSON text. For heavy calculation in Python, use a process pool.

In JavaScript, everything runs on such a loop from the beginning. The word order there is known as "run to completion": a function is never interrupted by another callback in the middle.

### Threads or async?

| Point | Threads | Async tasks |
|---|---|---|
| switch | any time, decided by the system | only at `await` |
| cost of waiting | a stack per thread | a small object |
| blocking library | fine | stops everything |
| use of several cores | yes, unless a global lock prevents it | one loop uses one core |
| code | normal functions | `async` spreads through all callers |

The last line is a real cost: only an `async` function can `await`, so one async call at the bottom changes all functions above it. Go and Java's virtual threads avoid this. There you write ordinary blocking code, and the runtime does the switching.

Async is worth it for many connections that mostly wait. For a script with ten downloads, a thread pool is just as good and simpler.

### Exercise

This code takes 3 seconds. Why, and how do you get to about 1? `for url in three_urls: pages.append(await fetch(url))`, where each fetch takes 1 second.

### Solution

Each `await` in the loop waits for one fetch before the next begins. Create all calls first and wait for them together:

```python
import asyncio


async def fetch(url):
    await asyncio.sleep(0.05)
    return url.upper()


async def main():
    urls = ["a", "b", "c"]
    loop = asyncio.get_running_loop()
    start = loop.time()
    pages = await asyncio.gather(*(fetch(url) for url in urls))
    print(pages, loop.time() - start < 0.12)


asyncio.run(main())
```

Output:
```text
['A', 'B', 'C'] True
```

With a thousand URLs, you also need a limit. The next lesson shows it.

### Key points

- An event loop runs ready tasks on one thread and sleeps until something happens.
- `await` gives control back to the loop, and between two awaits nothing else runs.
- Awaiting calls one after the other is sequential. Use `gather` or a task group.
- A blocking call or a long calculation stops all tasks. Move it to a thread or a process.

### Questions

Question: How can one thread serve ten thousand connections?
Answer: Most connections are idle. The operating system tells the event loop which ones have data, and the loop runs a short piece of code for each. A waiting connection is only a small object in memory and not a thread with a stack.

Question: What happens if you call time.sleep in an async function?
Answer: The whole event loop stands still for that time, because it runs on the same thread. Other tasks, timers and connections wait. Use the async version, or move the blocking call to a thread.

Question: When would you choose threads over async code?
Answer: When the libraries are blocking, when the number of tasks is moderate, or when the work is calculation in a language with parallel threads. The code stays ordinary. Async pays off with very many connections that mostly wait.

Question: What does it mean that async functions "color" the code?
Answer: Only an async function can await another one, so a single async call makes its callers async too, up to the top. Libraries often need two versions. Runtimes with light threads, such as Go or Java's virtual threads, avoid this split.

## Async in practice: races, limits and task groups
With one thread and switches only at `await`, async code looks safe. Many small races do disappear. But not all, and new problems come with thousands of tasks.

### Races across an await

Between two awaits, no other task runs. So `count += 1` is safe in async Python and JavaScript. As soon as an `await` stands between reading and writing, others can come in between:

```python
import asyncio

balance = 100


async def withdraw(amount):
    global balance
    if balance >= amount:
        await asyncio.sleep(0)      # for example: write a log entry
        balance -= amount
        return True
    return False


async def main():
    print(await asyncio.gather(withdraw(80), withdraw(80)), balance)


asyncio.run(main())
```

Output:
```text
[True, True] -60
```

Both checked before either had subtracted. The repair is the same as with threads: check and act without a gap. Move the subtraction before the `await`, or hold an `asyncio.Lock` around the whole section. In a real system, the balance is in a database, and the check belongs there.

When you review async code, look at every `await` and ask what may have changed when it returns.

### Limit how much runs at once

`gather` over 10,000 URLs opens 10,000 connections at once. Your system runs out of file handles, or the other side blocks you. A semaphore sets the limit:

```python
import asyncio

active = highest = 0


async def fetch(number, permits):
    global active, highest
    async with permits:
        active += 1
        highest = max(highest, active)
        await asyncio.sleep(0.001)
        active -= 1
        return number * 2


async def main():
    permits = asyncio.Semaphore(5)
    results = await asyncio.gather(*(fetch(n, permits) for n in range(50)))
    print(sum(results), highest)


asyncio.run(main())
```

Output:
```text
2450 5
```

For a very long or endless list, do not create all tasks at the start. Use a fixed number of workers that read from an `asyncio.Queue` with a limit.

### Forgotten tasks

`asyncio.create_task(send_mail())` starts a task and goes on. If nobody keeps the task, three things can go wrong: its error is only a line in the log, the program may end before it is done, and in Python the task may even be removed by the garbage collector, since the loop keeps only a weak reference. A task without an owner is like an ignored future.

### Structured concurrency

The clean answer is a rule: **tasks live inside a block, and the block ends only when all its tasks have ended.** This is structured concurrency. Python has `asyncio.TaskGroup`:

```python
import asyncio


async def slow():
    try:
        await asyncio.sleep(10)
    except asyncio.CancelledError:
        print("slow: cleaned up")
        raise


async def broken():
    await asyncio.sleep(0.01)
    raise ValueError("no connection")


async def main():
    try:
        async with asyncio.TaskGroup() as group:
            group.create_task(slow())
            group.create_task(broken())
    except* ValueError as errors:
        print("failed:", errors.exceptions[0])


asyncio.run(main())
```

Output:
```text
slow: cleaned up
failed: no connection
```

What the block gives you:

- When one task fails, the others are cancelled.
- All of them have ended when the block is left. Nothing keeps running unnoticed.
- Errors reach the caller. Several can happen together, so they come as an **exception group**, which `except*` takes apart.

The plain `gather` behaves differently: when one fails, it passes on the error, and the others keep running. Kotlin's `coroutineScope`, Swift's task groups and Go's `errgroup` package follow the structured idea.

### Timeouts and cancelling

```python
import asyncio


async def answer(delay):
    await asyncio.sleep(delay)
    return "answer"


async def main():
    for delay in (0, 5):
        try:
            async with asyncio.timeout(0.05):
                print(await answer(delay))
        except TimeoutError:
            print("too slow")


asyncio.run(main())
```

Output:
```text
answer
too slow
```

Cancelling raises `CancelledError` inside the task, at the `await` where it is waiting. Three rules follow:

1. Clean up in `finally` or with `async with`, and let the error go on.
2. `except Exception` does not catch it, since it is a `BaseException`. A bare `except:` does, which is one more reason to avoid it.
3. Assume that every `await` can be the last line that runs. Steps that must happen together belong in one database transaction or in a task that is protected with `asyncio.shield`.

A task that never awaits cannot be cancelled. The same holds for a function in `to_thread`: the waiting ends, and the thread runs on.

### Exercise

A chat server sends each message to all members with `for m in members: await m.send(text)`. Two problems appear: one slow member delays everybody, and sometimes the program fails with "set changed size during iteration". Explain both and propose a repair.

### Solution

The loop waits for each member before it goes to the next, so a slow connection holds up all others. And at each `await`, other tasks can run, for example one that removes a member from the set during the loop. Copy the set before the loop. Give each member an own queue with a limit and an own sending task. The server puts the message into all queues without waiting. If a queue is full, the member is too slow, and the server disconnects them.

### Key points

- Races in async code happen when an `await` lies between reading and writing.
- Limit parallel work with a semaphore or a fixed number of workers.
- Every task needs an owner. A task group waits for all, cancels the rest on an error and passes errors on.
- Cancellation arrives as an exception at an `await`. Clean up and raise it again.

### Questions

Question: Async code runs on one thread. Can it still have race conditions?
Answer: Yes. At every await, other tasks may run and change shared state. If you check a value, await something and then act on the check, the check may be out of date. Do both without an await in between, or use an async lock.

Question: What does a task group give you that starting tasks one by one and forgetting them does not?
Answer: The block waits for all its tasks, passes on their errors and cancels the others when one fails. So no task keeps running unnoticed, and no failure is lost. The lifetime of the tasks is visible in the code.

Question: You must fetch 100,000 URLs with async code. How do you structure it?
Answer: A fixed number of workers, for example 50, read URLs from a bounded queue that one producer fills. Each fetch has a timeout and a small number of retries with jitter. That limits connections and memory, and errors are recorded per URL.

Question: What is wrong with catching CancelledError and continuing?
Answer: The caller asked the task to stop and waits for its end. If the task swallows the cancellation, a shutdown or timeout hangs. Do the cleanup and raise the error again.

## Channels and select
Threads with locks share data and protect it. There is another way: tasks share nothing and send each other messages. Go puts it in one sentence: do not communicate by sharing memory, share memory by communicating. The idea is older than Go and is called CSP, communicating sequential processes.

A **channel** is a typed pipe between tasks. It is related to the blocking queue, with two additions: it can have no buffer at all, and you can wait for several channels at once.

```go
package main

import "fmt"

func main() {
	numbers := make(chan int)
	done := make(chan int)

	go func() {
		sum := 0
		for n := range numbers {
			sum += n
		}
		done <- sum
	}()

	for n := 1; n <= 4; n++ {
		numbers <- n
	}
	close(numbers)
	fmt.Println(<-done)
}
```

Output:
```text
10
```

`make(chan int)` creates a channel **without** a buffer. A send waits until somebody receives. So sender and receiver meet at this point, and the sender knows that the value was taken. `make(chan int, 10)` has room for ten values, and a send waits only when it is full.

`close` says that nothing more will come. The `range` then ends. Only the sender closes, and only once.

The variable `sum` belongs to one goroutine alone, so it needs no lock. That is the central idea: **the state has one owner, and others talk to it.**

### Wait for several things

`select` waits for several channel operations and runs the first that is ready:

```go
package main

import (
	"fmt"
	"time"
)

func ask(answer string, delay time.Duration) <-chan string {
	out := make(chan string, 1)
	go func() {
		time.Sleep(delay)
		out <- answer
	}()
	return out
}

func main() {
	fast := ask("from cache", time.Millisecond)
	slow := ask("from database", time.Second)
	select {
	case text := <-fast:
		fmt.Println(text)
	case text := <-slow:
		fmt.Println(text)
	case <-time.After(3 * time.Second):
		fmt.Println("no answer")
	}
}
```

Output:
```text
from cache
```

This one statement covers "the first answer wins", timeouts and stop signals. With a blocking queue, you cannot wait for two queues at once without extra tricks.

The buffer of one in `ask` is important. Nobody will ever receive the slow answer. Without the buffer, its goroutine would wait at the send forever, a **leak**.

### Pipelines

Stages connected by channels handle a stream of items. Each stage has its own goroutine, reads from one channel and writes to the next.

```go
package main

import (
	"fmt"
	"strings"
)

func stage(in <-chan string, change func(string) string) <-chan string {
	out := make(chan string)
	go func() {
		defer close(out)
		for item := range in {
			out <- change(item)
		}
	}()
	return out
}

func main() {
	words := make(chan string)
	go func() {
		defer close(words)
		for _, w := range []string{" tea ", " rice "} {
			words <- w
		}
	}()
	quote := func(s string) string { return "<" + s + ">" }
	for text := range stage(stage(words, strings.TrimSpace), quote) {
		fmt.Println(text)
	}
}
```

Output:
```text
<tea>
<rice>
```

All stages work at the same time on different items. The speed of the whole is the speed of the **slowest** stage. Starting several goroutines for that stage, all reading from the same channel, is called fan-out. Merging their results into one channel is fan-in.

If the last stage stops early, all stages before it wait at their sends forever. So real pipelines also pass a stop signal, in Go a context, and use `select` at every send.

### Channel or lock?

| Situation | Better |
|---|---|
| hand over a piece of work or a result | channel |
| signal "stop" or "ready" to many | closing a channel |
| wait for several things at once | channel with `select` |
| protect a counter, a cache, a map | mutex |
| read a field often and quickly | mutex or atomic |

A counter behind a channel is possible, but it is longer and many times slower than a mutex. Use the one that makes the code clearer.

### Problems that remain

Channels remove shared memory, not all bugs. Two tasks that each wait for the other's message are in a deadlock. A task that nobody listens to leaks. If you send a pointer and keep using the object, you share memory again, with a race.

In other languages: Rust has channels in the standard library and moves the value, so using it afterwards does not compile. Kotlin has channels for coroutines. Clojure has them as a library. In Python, `queue.Queue` and `asyncio.Queue` serve the same purpose without `select`.

### Exercise

Write a Go function `first(n int, try func(int) bool) int` that calls `try` for 0 to n-1, each in its own goroutine, and returns the number of one that succeeded, or -1 if none did. No goroutine may leak.

### Solution

```go
package main

import "fmt"

func first(n int, try func(int) bool) int {
	results := make(chan int, n)
	for i := range n {
		go func() {
			if try(i) {
				results <- i
			} else {
				results <- -1
			}
		}()
	}
	for range n {
		if winner := <-results; winner >= 0 {
			return winner
		}
	}
	return -1
}

func main() {
	fmt.Println(first(5, func(i int) bool { return i == 3 }))
	fmt.Println(first(5, func(i int) bool { return false }))
}
```

Output:
```text
3
-1
```

The buffer has room for every result. So all goroutines can finish, even when the function returns after the first success.

### Key points

- Channels pass values between tasks, so the state can have a single owner.
- Without a buffer, sender and receiver meet. With a buffer, a send waits only when it is full.
- `select` waits for several channels, timeouts and stop signals at once.
- The slowest stage limits a pipeline, and every stage needs a way to stop.
- Use channels to hand over work, and a mutex for simple shared state.

### Questions

Question: What is the difference between a buffered and an unbuffered channel?
Answer: On an unbuffered channel, a send completes only when a receiver takes the value, so both sides meet and the sender knows it arrived. A buffered channel stores values up to its capacity, so the sender goes on until it is full.

Question: What does select give you that a blocking queue does not?
Answer: It waits for several channels at the same time and takes the first one that is ready. So one task can listen for work, a timeout and a stop signal in one place. With plain queues you would need polling or extra threads.

Question: How do goroutine leaks happen, and how do you prevent them?
Answer: A goroutine waits forever at a send or receive that nobody will complete, for example after the caller has given up because of a timeout. Prevent it with a buffer for the last result, or with a select that also listens to the done channel of a context.

Question: Does message passing remove deadlocks?
Answer: No. Two tasks can each wait for a message from the other, or a full channel can block a circle of tasks. It removes races on shared memory, as long as nobody keeps using what they have sent.

## Actors, and choosing a model
Imagine a thousand game tables, each with players, cards and rules. A lock per table works, but any function in the program could still touch a table in the wrong way. An **actor** wraps the state completely. An actor is an object with private state, a mailbox and one rule: it handles **one message at a time**.

```python
import queue
import threading


class Account:
    def __init__(self, balance):
        self._mail = queue.Queue()
        self._balance = balance
        self._thread = threading.Thread(target=self._run)
        self._thread.start()

    def _run(self):
        while True:
            message, reply = self._mail.get()
            if message == "stop":
                return
            kind, amount = message
            if kind == "deposit":
                self._balance += amount
            elif kind == "withdraw" and amount <= self._balance:
                self._balance -= amount
            else:
                reply.put("refused")
                continue
            reply.put(self._balance)

    def ask(self, kind, amount):
        reply = queue.Queue(maxsize=1)
        self._mail.put(((kind, amount), reply))
        return reply.get()

    def stop(self):
        self._mail.put(("stop", None))
        self._thread.join()


account = Account(100)
print(account.ask("withdraw", 80))
print(account.ask("withdraw", 80))
print(account.ask("deposit", 5))
account.stop()
```

Output:
```text
20
refused
25
```

`_balance` is only touched by the actor's own thread. There is no lock around it, and "check, then act" is safe, because no second message is handled in between. Any number of threads may call `ask`.

### The rules of the model

1. An actor never gives out references to its state. Messages contain copies or immutable data.
2. In response to a message, it can change its own state, send messages, and create other actors.
3. **Tell** sends a message and goes on. **Ask** waits for an answer.

Languages and libraries built for this, such as Erlang, Elixir and Akka, run hundreds of thousands of actors on a few threads. The actors can even be on different machines. In Erlang and Elixir, they are called processes, and each has its own memory. A **supervisor** watches a group of them and restarts one that fails, with fresh state. The motto there is "let it crash": do not try to repair every strange state, start again from a good one.

### What can go wrong

- **An endless mailbox.** If messages arrive faster than they are handled, it grows. Limit it, or measure it.
- **A bottleneck.** One actor handles one message at a time. If all requests need the same actor, the system is as fast as this one. Divide the state among many actors.
- **Waiting for each other.** Actor A asks B and waits, and B asks A. Neither handles messages while it waits. That is a deadlock. Prefer telling over asking.
- **Order.** Messages from one sender to one receiver normally arrive in order. Between different senders, there is no order.
- **Lost work.** If an actor fails, the messages in its mailbox may be lost. If the work matters, the sender needs a confirmation and must be able to repeat it.

### Transactional memory in a few words

A further model borrows from databases. You mark a block as a transaction. The system notices whether another transaction changed the same values, and repeats the block if so. Clojure, Haskell and Scala libraries offer it. It combines well and has no deadlocks. But the block may run several times, so it must have no side effects such as sending a mail.

### Which model for which problem

| Model | State | Good for | Weak at |
|---|---|---|---|
| threads and locks | shared, protected | small shared state, speed | large systems with many locks |
| concurrent collections, atomics | shared, in ready parts | counters, caches, queues | rules over several values |
| async tasks | shared on one thread | very many waiting connections | calculation, blocking libraries |
| channels | handed over | pipelines, coordination | simple counters |
| actors | private to each actor | many independent things with state | operations across several actors |
| parallel map | none | large amounts of equal data | tasks that depend on each other |

Real systems mix them. A typical service uses async or light threads for requests, a queue for background work, a pool for calculation, a mutex around a cache, and the database for everything that must last.

### Questions that lead to a choice

1. Can the state live in the database, so that the program itself shares nothing? For most web applications this is the best answer.
2. Do the tasks wait or calculate?
3. Is the state naturally divided, for example per user, per room, per device? Then actors or one queue per key fit.
4. What does the language make easy? In Go, use goroutines and channels. In Java, virtual threads with ordinary code. In JavaScript, async functions.
5. Which model does the team understand? A simple design that everybody can check is worth more than an elegant one.

### Exercise

You build a server for auctions. There are 5,000 running auctions, and each receives bids. A bid counts only if it is higher than the current one, and the order of bids matters. Which model do you choose inside one process, and what about several servers?

### Solution

The state is divided naturally: each auction is independent. An actor or a small task with a queue per auction handles its bids one after the other. So the check "is it higher?" and the change are never interrupted, and the order is the order in the mailbox. 5,000 light tasks are no problem. The auctions do not wait for each other.

With several servers, each auction must have exactly one place that decides. Either send all requests for one auction to the same server, chosen by its id, or let the database decide with a conditional update: `UPDATE auctions SET bid = 90 WHERE id = 7 AND bid < 90`. If no row was changed, the bid was too low. Accepted bids must be stored before the answer is sent, so that a crash loses none.

### Key points

- An actor has private state and handles one message at a time, so its state needs no lock.
- Supervisors restart failed actors with fresh state.
- Watch mailbox lengths, avoid actors that wait for each other, and divide hot actors.
- Choose the model by asking whether tasks wait or calculate and how the state is divided.
- State in a database often removes the need to share memory at all.

### Questions

Question: Why does an actor not need a lock for its state?
Answer: Only the actor itself can reach its state, and it handles one message at a time. So there is never a second access at the same moment. Other parts of the program can only send messages.

Question: What is the bottleneck of the actor model?
Answer: A single actor processes its messages one after the other. If every request goes through it, the whole system is limited to its speed and its mailbox grows. Split the state, for example one actor per user or per room.

Question: What does "let it crash" mean?
Answer: In place of handling every unexpected state inside a process, you let the process fail, and a supervisor starts a new one with known good state. It works because processes share no memory, so a failure cannot damage others. Expected errors are still handled normally.

Question: How would you choose between threads with locks, async code and actors?
Answer: I look at the work and the state. Very many waiting connections suit async code or light threads. A small shared cache is easiest with a lock. Many independent things with their own state fit actors. I also consider what the language and the team are used to, and whether the database can hold the state.
