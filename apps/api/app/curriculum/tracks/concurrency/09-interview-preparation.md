---
title: Interview preparation
level: advanced
---

## Classic problems and their solutions
A few small stories are asked in interviews again and again. They are not about forks or barbers. Each stands for a kind of problem that you meet in real systems. Learn the kind, not the text.

### Dining philosophers: several locks at once

Five philosophers sit around a table. Between each two lies one fork. To eat, a philosopher needs both the left and the right fork. If all take the left fork at the same moment, everyone waits for the right one forever. This stands for every situation in which a task needs several shared resources.

The usual solution is a fixed order. The forks have numbers, and everybody takes the lower number first:

```java
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.locks.ReentrantLock;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        int seats = 5, meals = 100;
        ReentrantLock[] forks = new ReentrantLock[seats];
        for (int i = 0; i < seats; i++) forks[i] = new ReentrantLock();
        AtomicInteger eaten = new AtomicInteger();
        Thread[] philosophers = new Thread[seats];

        for (int i = 0; i < seats; i++) {
            int left = i, right = (i + 1) % seats;
            ReentrantLock first = forks[Math.min(left, right)];
            ReentrantLock second = forks[Math.max(left, right)];
            philosophers[i] = new Thread(() -> {
                for (int m = 0; m < meals; m++) {
                    first.lock();
                    try {
                        second.lock();
                        try {
                            eaten.incrementAndGet();
                        } finally {
                            second.unlock();
                        }
                    } finally {
                        first.unlock();
                    }
                }
            });
            philosophers[i].start();
        }
        for (Thread p : philosophers) p.join();
        System.out.println(eaten.get());
    }
}
```

Output:
```text
500
```

Only the last philosopher takes the forks the other way round, and that breaks the circle. Other solutions:

- Let at most four sit down, with a semaphore of 4 permits. Then one of them always gets both forks.
- A waiter: one lock around "take both or none". Simple, but it lets fewer eat at the same time than possible.
- `tryLock` with a time limit, putting the first fork back, and a random pause. Beware of livelock.

Be ready for the follow-up: does everybody get to eat? A fixed order prevents deadlock but does not promise fairness.

### Readers and writers

Many may read at once, and a writer needs to be alone. You know the ready-made read-write lock. In an interview, you may have to build one. A condition variable makes it short:

```python
import threading


class ReadWriteLock:
    def __init__(self):
        self._changed = threading.Condition()
        self._readers, self._writing, self._writers_waiting = 0, False, 0

    def start_read(self):
        with self._changed:
            while self._writing or self._writers_waiting:
                self._changed.wait()
            self._readers += 1

    def end_read(self):
        with self._changed:
            self._readers -= 1
            self._changed.notify_all()

    def start_write(self):
        with self._changed:
            self._writers_waiting += 1
            while self._writing or self._readers:
                self._changed.wait()
            self._writers_waiting -= 1
            self._writing = True

    def end_write(self):
        with self._changed:
            self._writing = False
            self._changed.notify_all()


lock, value, seen = ReadWriteLock(), [0, 0], []


def write():
    for n in range(1, 101):
        lock.start_write()
        value[0] = n
        value[1] = n
        lock.end_write()


def read():
    for _ in range(100):
        lock.start_read()
        seen.append(value[0] == value[1])
        lock.end_read()


threads = [threading.Thread(target=f) for f in (write, read, read)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(value, all(seen), len(seen))
```

Output:
```text
[100, 100] True 200
```

The counter `_writers_waiting` holds back new readers as soon as a writer waits. Without it, a steady stream of readers could starve the writer. The price is that under many writers, the readers wait longer. Say this trade-off aloud. It is what the question is about.

### Producer and consumer

The most frequent of all. You have seen it with condition variables, with a queue and with a channel. Practice writing the version with a mutex and two conditions by heart, with the wait in a `while` loop.

### The sleeping barber

A shop has one barber and three chairs for waiting. If nobody is there, the barber sleeps. If all chairs are taken, a new customer leaves. This is a server with a limited queue that rejects work, and a worker that sleeps when idle. In Go, it is a buffered channel and a `select` with `default`:

```go
package main

import "fmt"

func main() {
	chairs := make(chan int, 3)
	served := make(chan int)

	left := 0
	for customer := 1; customer <= 5; customer++ {
		select {
		case chairs <- customer:
		default:
			left++
		}
	}
	close(chairs)

	go func() { // the barber
		count := 0
		for range chairs {
			count++
		}
		served <- count
	}()
	fmt.Println("served", <-served, "left", left)
}
```

Output:
```text
served 3 left 2
```

To keep the result fixed, all customers arrive here before the barber starts. In reality they overlap. `range` sleeps while the channel is empty, and `default` runs when it is full.

### A map of the classics

| Story | Real problem | Main tool |
|---|---|---|
| dining philosophers | several resources per task | lock order |
| readers and writers | shared data, mostly read | read-write lock, snapshots |
| producer and consumer | work handed over | bounded queue |
| sleeping barber | overload of a service | bounded queue with rejection |
| cigarette smokers | wait for a combination of things | condition variable |
| bank transfer | rule over several objects | lock order, transaction |

### Exercise

At a one-lane bridge, cars from both sides may cross, but only in one direction at a time. Several cars in the same direction may be on the bridge together. Which classic problem is this, what state do you need, and where is the danger?

### Solution

It is readers and writers with two groups of readers: cars in the same direction do not disturb each other, and the two directions exclude each other. The state is the current direction and the number of cars on the bridge, protected by a mutex, with a condition variable. A car waits while the bridge has cars of the other direction. The danger is starvation: a steady stream from one side never lets the other side cross. Count the waiting cars of the other side, and after, for example, five cars in a row, let the direction change.

### Key points

- Recognize the kind of problem behind the story: several locks, shared reading, handing over, overload.
- For several resources, name the fixed order first, then alternatives.
- In readers and writers, the interesting part is who may starve.
- A bounded queue with a wait or a rejection solves producer and consumer and the sleeping barber.

### Questions

Question: How do you solve the dining philosophers problem?
Answer: Number the forks and let everyone take the lower number first. Then no circle of waiting can form. Alternatives are to let at most four sit down at once, or to take both forks as one step. I would also mention that fairness is a separate question.

Question: Your read-write lock lets readers in at any time while other readers are active. What is the problem?
Answer: With a constant stream of readers, there is always at least one inside, so a writer waits forever. Hold back new readers when a writer is waiting. That favors writers, so with many writers you may need to alternate.

Question: What does the sleeping barber have in common with a web server?
Answer: Both have a limited number of workers and a limited waiting room. When the room is full, new customers must be turned away quickly, and when it is empty, the worker should sleep without using the processor. A bounded queue gives you both.

## Coding tasks with threads
In a live task you often get a small class and must make it correct with threads. Work in this order: name the shared state, state the rule that must hold, choose the simplest tool, write it, and then look for lost wakeups, missing releases and starvation.

### Task 1: print in order

"Three threads call `first`, `second` and `third` in any order. The output must be first, second, third." Each step waits for a signal from the one before:

```python
import threading


class InOrder:
    def __init__(self):
        self._first_done = threading.Event()
        self._second_done = threading.Event()

    def first(self):
        print("first")
        self._first_done.set()

    def second(self):
        self._first_done.wait()
        print("second")
        self._second_done.set()

    def third(self):
        self._second_done.wait()
        print("third")


steps = InOrder()
threads = [
    threading.Thread(target=f)
    for f in (steps.third, steps.second, steps.first)
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
```

Output:
```text
first
second
third
```

An event remembers that it was set. A plain `notify` would be lost if nobody was waiting yet.

### Task 2: take turns

"Two threads print ping and pong alternately, three times." Here the signal goes back and forth, so use two semaphores. One starts with a permit, and the other without:

```java
import java.util.concurrent.Semaphore;

public class Main {
    static void play(String word, Semaphore mine, Semaphore other) {
        for (int i = 0; i < 3; i++) {
            mine.acquireUninterruptibly();
            System.out.print(word + " ");
            other.release();
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Semaphore ping = new Semaphore(1), pong = new Semaphore(0);
        Thread a = new Thread(() -> play("ping", ping, pong));
        Thread b = new Thread(() -> play("pong", pong, ping));
        b.start();
        a.start();
        a.join();
        b.join();
        System.out.println();
    }
}
```

Output:
```text
ping pong ping pong ping pong 
```

This works because a permit may be released by another thread than the one that acquired it. With a mutex it would be wrong.

### Task 3: a connection pool

"At most n connections exist. `borrow` waits up to a time limit. `give_back` returns one." A queue filled with the connections does nearly everything. The context manager makes sure that they come back:

```python
import queue
from contextlib import contextmanager


class ConnectionPool:
    def __init__(self, connect, size):
        self._free = queue.LifoQueue()
        for _ in range(size):
            self._free.put(connect())

    @contextmanager
    def connection(self, timeout=1.0):
        try:
            connection = self._free.get(timeout=timeout)
        except queue.Empty:
            raise TimeoutError("no free connection") from None
        try:
            yield connection
        finally:
            self._free.put(connection)


numbers = iter(range(1, 100))
pool = ConnectionPool(lambda: f"connection {next(numbers)}", size=1)
with pool.connection() as c:
    print(c)
    try:
        with pool.connection(timeout=0.01):
            pass
    except TimeoutError as error:
        print(error)
with pool.connection() as c:
    print(c)
```

Output:
```text
connection 1
no free connection
connection 1
```

Good follow-ups to mention yourself: a broken connection must be replaced and not returned. Connections could be created only when needed. The last-in, first-out order keeps a few connections busy, so the others can be closed after some idle time.

### Task 4: a web crawler

"Start at a page, visit every page once, use several workers, and stop when everything is done." The hard part is the end: a worker that finds the queue empty cannot leave, because another one may still find new links. Count the pages that are not finished.

```python
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait

SITE = {
    "/": ["/a", "/b"],
    "/a": ["/b", "/c"],
    "/b": ["/"],
    "/c": [],
}


def crawl(start, links_of, workers=4):
    seen, running = {start}, set()
    with ThreadPoolExecutor(workers) as pool:
        running.add(pool.submit(links_of, start))
        while running:
            done, running = wait(running, return_when=FIRST_COMPLETED)
            for future in done:
                for link in future.result():
                    if link not in seen:
                        seen.add(link)
                        running.add(pool.submit(links_of, link))
    return sorted(seen)


print(crawl("/", SITE.__getitem__))
```

Output:
```text
['/', '/a', '/b', '/c']
```

The trick is that only the **main thread** touches `seen` and `running`. The workers only load pages and return links. So no lock is needed, and the end is simple: nothing is running any more. A real crawler also needs a limit per host, timeouts, and an answer for `future.result()` raising an error.

### Task 5: find the mistakes

```java
class Cache {
    private Map<String, Data> map = new HashMap<>();
    private final Object lock = new Object();

    Data get(String key) {
        if (map.containsKey(key)) return map.get(key);   // 1
        synchronized (lock) {
            Data data = download(key);                   // 2
            map.put(key, data);                          // 3
            return data;
        }
    }
}
```

1. The map is read without the lock while others write. That is a data race, and a `HashMap` can return wrong results during a change.
2. The slow download runs under the lock, so all other keys wait too.
3. Between the check and the lock, another thread may have loaded the same key. There is no second check, so the key is downloaded twice.

A good repair is `ConcurrentHashMap.computeIfAbsent(key, this::download)`, which loads each key once and blocks only those who need nearby keys. For very slow loads, store a future in the map.

### Exercise

"Write a `RateLimitedPrinter` that lets each message through at most once in 10 seconds." `should_print(timestamp, message)` returns a bool and is called by several threads. State the shared state, the rule and the code.

### Solution

The shared state is a table from message to the time of the last print. The rule: check and update are one step. So one lock covers the whole method.

```python
import threading


class RateLimitedPrinter:
    def __init__(self, seconds=10):
        self._seconds, self._last = seconds, {}
        self._lock = threading.Lock()

    def should_print(self, timestamp, message):
        with self._lock:
            last = self._last.get(message)
            if last is not None and timestamp - last < self._seconds:
                return False
            self._last[message] = timestamp
            return True


printer = RateLimitedPrinter()
calls = [(1, "disk"), (2, "net"), (8, "disk"), (11, "disk")]
print([printer.should_print(*call) for call in calls])
```

Output:
```text
[True, True, False, True]
```

Mention that the table grows forever. Remove old entries from time to time, for example with a queue ordered by time.

### Key points

- Name the shared state and the rule before you write code.
- Events remember a signal, semaphores can pass a turn, and a queue makes a pool.
- Let one thread own the coordination data, so that workers share nothing.
- In code review tasks, look for reads without the lock, slow work under the lock, and a missing second check.

### Questions

Question: How do you make three threads run their steps in a fixed order?
Answer: Give each step a signal that the previous one sets, such as an event, a latch or a semaphore with zero permits. The signal must be remembered, so that it does not matter whether the waiting thread arrives before or after.

Question: Why can two semaphores make threads take turns, but one mutex cannot?
Answer: Each thread waits for its own permit and gives a permit to the other, so the order is forced. A mutex only guarantees that one runs at a time. The same thread could take it twice in a row, and it may be released only by its owner.

Question: How does a parallel crawler know that it is finished?
Answer: It is finished when no page is waiting and none is being loaded. An empty queue alone is not enough, because a running worker may still add links. So count unfinished pages, or let one coordinator track the running tasks.

## Core questions, scenarios and full answers
This lesson collects what is asked in the talking part of the interview. Read the question, answer aloud, and compare.

### Explain it in one minute

| Topic | The sentence to start with |
|---|---|
| concurrency and parallelism | structure of tasks in progress, or running at the same instant |
| race condition | the result depends on timing |
| mutex | one at a time, and changes become visible |
| condition variable | sleep until shared data has changed, always in a loop |
| semaphore | a counter that limits how many |
| deadlock | a circle of waiting, broken by a fixed order |
| volatile and atomic | visibility, or a single indivisible step |
| compare and swap | replace only if nobody was faster |
| thread pool | a limited number of threads and a queue that needs a limit too |
| event loop | one thread, many waiting tasks, never block it |
| idempotent | doing it twice has the effect of once |

After the first sentence, give an example from your own work, and then say what can go wrong.

### Compare the languages

You may be asked how your language does it.

- **Java**: real parallel threads, `synchronized`, the package `java.util.concurrent`, a precise memory model, and virtual threads since version 21.
- **Python**: in the usual build only one thread runs Python code at a time, so threads and asyncio serve waiting, and processes serve calculation.
- **Go**: goroutines and channels in the language, a race detector, and mutexes for simple state.
- **JavaScript**: one event loop, workers without shared objects for calculation.
- **Rust**: the compiler rejects data races, but not deadlocks.

### Scenario 1: the counter on the product page

**"We show how many people look at a product right now. A thousand requests per second change it."** Ask first how exact it must be. Probably not very. Then each server counts in memory with an atomic number and sends the difference to a shared store every second. The store adds with one atomic operation. A row in the main database that is updated for each request would become a hot spot, because all updates of one row wait for each other.

### Scenario 2: the ticket sale

**"At ten o'clock, 200,000 people want 5,000 tickets."** Separate the rush from the sale. Let people wait in a line that costs little, and admit only as many as the system can handle. Reserve a seat with a conditional update, from "free" to "reserved until 10:12 by order 81". If no row changes, the seat is gone. Reservations expire, so that abandoned ones return. Payment is a later step with an idempotency key. Never hold a database lock while the person types a card number. Explain what happens when the payment arrives after the reservation has expired: refund, or extend it at the start of the payment.

### Scenario 3: it is slower with more servers

**"We doubled the number of application servers, and response times got worse."** The bottleneck is behind them. Twice the servers open twice the connections to the database, which now spends its time on switching and lock waits. Look at the number of active connections, lock waits and the slowest queries. Reduce the pool per server, move work out of transactions, add an index, or cache. By Little's law, 50 connections with 5 milliseconds per query already allow 10,000 queries per second.

### Scenario 4: once a week a wrong total

**"An order total is sometimes missing a line. Nobody can repeat it."** Look for "read, change, save" on the order. Two requests, perhaps a double click or a repeat by the mobile app, load the same order, each adds a line, and the second save overwrites the first. Prove it with the logs: two writes that started from the same version. Then add a version column and refuse the outdated write, or insert each line as its own row and calculate the total from the rows. Add an idempotency key for repeated requests.

### Scenario 5: the job that ran twice

**"A payment run was executed twice after a deployment."** Probably two instances overlapped during the change, or a message was delivered again because the confirmation came too late. "Make sure it never happens" is not possible with a lock alone. Make each payment unique in the database, by run and receiver, and mark it before calling the bank with an idempotency key. Check for payments that hang between "started" and "confirmed", and ask the bank for their state.

### How to talk about a design

1. Ask for numbers: how many requests, how long is each, how exact must the result be?
2. Say where the shared state is, and who owns it.
3. Choose the simplest protection that satisfies the rule.
4. Name what happens when a part is slow, dies, or does something twice.
5. Say how you would test it and what you would measure in production.

Point 4 separates strong candidates from others.

### Common mistakes in answers

- "I would use a lock" without saying what it protects and how long it is held.
- Proposing a lock-free structure as the first idea.
- Forgetting that several servers do not share a mutex.
- Treating a queue as a cure for a system that is always too slow.
- Saying "exactly once" without explaining idempotency.

### Exercise

"Design an in-memory cache for one server: 50,000 reads and 100 writes per second, entries expire after a minute, and a missing entry takes 300 milliseconds to load." Give an answer of about two minutes.

### Solution

The state is a map from key to value and expiry time. Reads are 500 times as frequent as writes, so readers should not wait for each other. A concurrent map, or a map divided into parts with one lock each, is enough. A single mutex might work too, since each read is far below a microsecond, so I would measure before making it complex.

The expensive case is a popular key that expires: hundreds of requests per 300 milliseconds would load the same thing. So I store a future per key, and only the first request loads. Better still, I return the old value for a short time while one task refreshes it in the background. I add a random part to the expiry time, so that not all keys expire together.

If loading fails, the entry must not stay broken: remove the future, and perhaps keep the error for a second to protect the source. The size needs a limit with removal of entries that were not used recently. I would measure the hit rate, the load time and the number of parallel loads, and test with many threads that one key is loaded once.

### Key points

- Start with one clear sentence, then an example, then what can go wrong.
- In designs, ask for numbers, name the owner of the state, and cover slow, dead and repeated parts.
- Conditional updates, versions and idempotency keys solve most business races.
- More servers do not help when the bottleneck is behind them.

### Questions

Question: How would you explain a deadlock and its prevention in thirty seconds?
Answer: Two threads each hold a lock and wait for the lock of the other, so neither continues. It needs a circle of waiting. If all threads take locks in the same fixed order, no circle can form. Alternatively hold only one lock at a time, or give up after a time limit.

Question: Doubling the application servers made a system slower. What is your first suspicion?
Answer: A shared resource behind them, usually the database, is overloaded by more connections and lock conflicts. I would check active connections, lock waits and slow queries, reduce pool sizes and fix the hottest query or row, before adding any more servers.

Question: A mobile app repeats a request because the network was slow, and an order is created twice. How do you prevent it?
Answer: The app creates a unique key per order attempt and sends it with every repetition. The server stores the key with a unique constraint in the same transaction as the order. A second request with the same key gets the stored answer and creates nothing.

Question: What do you ask before you design something concurrent?
Answer: How much load there is, how long one task takes, whether tasks wait or calculate, how exact and how fresh results must be, and what may be lost or done twice. The answers decide between a simple lock, a queue, a database statement or a larger design.
