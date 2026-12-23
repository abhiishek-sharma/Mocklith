---
title: Concurrency
group: foundations
summary: Run tasks side by side without lost updates, deadlocks or surprises that appear only in production.
aliases: multithreading, parallel programming, asynchronous programming, thread safety
---

# Basic

## Concurrent is not the same as parallel
Concurrent means that several tasks are in progress during the same time. Parallel means that they really run at the same instant, on different processor cores. One core can handle many concurrent tasks by switching between them. The difference tells you what will help. A program that mostly waits, for the network or a disk, gets faster with concurrency, even on one core, because other tasks use the waiting time. A program that calculates all the time gets faster only with more cores. In the standard build of Python, for example, threads help with waiting but not with pure calculation, because a global lock lets only one thread run Python code at a time. So first ask what your program waits for.

```python
import asyncio


async def download(name, log):
    log.append(f"start {name}")
    await asyncio.sleep(0.01)  # waiting, not calculating
    log.append(f"end {name}")


async def main():
    log = []
    await asyncio.gather(download("a", log), download("b", log))
    print(log[:2])


asyncio.run(main())
```

Output:
```text
['start a', 'start b']
```

Question: A program downloads 100 pages one after another. Will it get faster on one core if the downloads are concurrent? Why?
Answer: Yes. Almost all of the time is spent waiting for the network, and other downloads can go on during that time. More cores would matter only if the program were busy calculating.

## Race conditions
A race condition means that the result depends on which task happens to be faster. Adding one to a counter looks like one step but is three: read, add, write. If two threads read 5 at the same time, both write 6, and one update is lost. The same happens with "check, then act": both see that one seat is free, and both sell it. Such errors are hard to find, because they appear rarely and often disappear when you add a log line. Tests that pass a thousand times prove little. Look for data that several threads share and that at least one of them changes. Then protect it, or better, do not share it.

```python
counter = 5

# Two threads, written out in one possible order:
read_by_first = counter
read_by_second = counter
counter = read_by_first + 1
counter = read_by_second + 1

print("two updates, but the counter is", counter)
```

Output:
```text
two updates, but the counter is 6
```

Question: Two threads each add one to a counter that holds 5. How can the result be 6?
Answer: Both read 5 before either has written. Each then writes 6, so the second write covers the first and one update is lost.

## A mutex guards shared data
A mutex, or lock, lets only one thread at a time into a part of the code. A thread takes the lock, works with the shared data and gives the lock back. Others wait. It works only if every access uses the same lock, reads included, so decide which lock protects which data and write it down. Always release it, also when an error happens; most languages have a form that does this for you, such as `with` in Python or `defer` in Go. Hold it for a short time, and never during a slow call to the network, because all others would wait for it too. One lock for everything is simple and safe, but slow when many threads need it.

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	var mu sync.Mutex
	var wg sync.WaitGroup
	total := 0
	for i := 0; i < 1000; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			mu.Lock()
			defer mu.Unlock()
			total++
		}()
	}
	wg.Wait()
	fmt.Println(total)
}
```

Output:
```text
1000
```

Question: A program locks every write to a shared map but reads it without the lock. Is that safe?
Answer: No. A read can happen in the middle of a write and see half-changed data, and in some languages the program can crash. Reads need the same lock, or a read lock that works together with it.

# Intermediate

## Deadlocks
In a deadlock, threads wait for each other forever. The first holds lock A and wants B, the second holds B and wants A. Four things must be true together: a resource is used by one at a time, a thread holds one while it waits for another, nobody can take it away, and the waiting forms a circle. Break one of them. The usual way is a fixed order: every thread takes locks in the same order, for example by account number, so no circle can form. You can also use a time limit and try again, or need only one lock. A program in a deadlock is quiet: no error, no processor use. A dump of all threads shows who holds what.

```python
import threading


class Account:
    def __init__(self, number, balance):
        self.number, self.balance = number, balance
        self.lock = threading.Lock()


def transfer(source, target, amount):
    first, second = sorted((source, target), key=lambda a: a.number)
    with first.lock, second.lock:  # same order for everyone
        source.balance -= amount
        target.balance += amount


a, b = Account(1, 100), Account(2, 100)
jobs = [threading.Thread(target=transfer, args=pair) for pair in [(a, b, 1), (b, a, 1)] * 50]
for job in jobs:
    job.start()
for job in jobs:
    job.join()
print(a.balance, b.balance)
```

Output:
```text
100 100
```

Question: One transfer goes from A to B while another goes from B to A. How does a fixed lock order prevent a deadlock?
Answer: Both transfers take the lock of the lower number first. One of them gets it and the other waits before it holds anything, so they can never each hold a lock that the other needs.

## Producers, consumers and a full queue
Often one part of a program creates work and another handles it. A thread-safe queue between them is simpler than shared data with locks, because each item has one owner at a time. Give the queue a maximum size. If it is full, the producer must wait, and so its speed fits the consumer's. This is called backpressure. Without a limit, a fast producer fills the memory until the program dies. Also plan the end: how does a consumer know that no more work comes? A special last item for each consumer, or closing the queue, are common ways. If a consumer waits for a condition by itself, it must check it again in a loop after waking up, because another thread may have been faster.

```python
import queue, threading

work, results = queue.Queue(maxsize=2), []


def consumer():
    while (item := work.get()) is not None:  # None means: no more work
        results.append(item * item)


thread = threading.Thread(target=consumer)
thread.start()
for number in range(5):
    work.put(number)  # waits while the queue is full
work.put(None)
thread.join()
print(results)
```

Output:
```text
[0, 1, 4, 9, 16]
```

Question: Why is a queue with a maximum size safer than one without a limit?
Answer: If work arrives faster than it is handled, an unlimited queue grows until memory runs out. A limited one makes the producer wait or refuse work, so the problem shows early and the program stays alive.

## Thread pools and their size
Starting a thread for each task is costly, and ten thousand at once can bring a machine down. A pool keeps a fixed number of threads that take tasks from a queue. For calculation, use about as many as there are cores. For tasks that mostly wait, more is useful, but what they wait for sets the limit: 200 threads do not help if the database accepts 20 connections. Look at the queue as well, because an unlimited one hides overload until every answer is late. A trap is a task that waits for another task in the same pool. If all threads wait like this, nobody is left to do the inner tasks, and everything stops. Use a separate pool for them, or do not wait inside a task.

```python
from concurrent.futures import ThreadPoolExecutor


def size(word):
    return len(word)


with ThreadPoolExecutor(max_workers=3) as pool:
    print(list(pool.map(size, ["red", "green", "blue", "violet"])))
```

Output:
```text
[3, 5, 4, 6]
```

Question: Every task in a pool of 10 threads starts a second task in the same pool and waits for it. What can happen?
Answer: If ten outer tasks run at once, all threads are busy waiting and none is free for the inner tasks. Nothing can continue, which is a deadlock without any lock. Use a separate pool or do not wait inside a task.

# Advanced

## Visibility and the memory model
A lock does more than keep others out. It also makes changes visible. Compilers and processors may reorder operations and keep values in registers or caches, as long as one thread alone sees no difference. So another thread can see changes late or in a different order: a flag is already true, but the data it announces is not there yet. A memory model defines when you can rely on seeing a write. It uses the relation "happens before", which you create by releasing and then taking the same lock, by writing and reading a `volatile` field in Java, or with atomic operations and channels. Without such a relation you have a data race, and testing on one processor does not prove that it works on another. In C, C++ and Go, avoid data races completely.

```java
public class Main {
    static int data = 0;
    static volatile boolean ready = false;   // without volatile: no guarantee

    public static void main(String[] args) throws Exception {
        Thread reader = new Thread(() -> {
            while (!ready) { Thread.onSpinWait(); }
            System.out.println(data);
        });
        reader.start();
        data = 42;
        ready = true;                        // publishes data as well
        reader.join();
    }
}
```

Output:
```text
42
```

Question: One thread sets data and then a normal flag. Another waits for the flag and then reads data. Why can this fail?
Answer: Nothing makes the writes visible in that order. The reader may never see the flag change, or may see it before the data. A lock, a volatile field or an atomic flag creates the needed order.

## Compare and swap
Processors offer an operation that does three things in one step: compare a value with what you expect, replace it if they are equal, and report whether it worked. With this compare and swap you can update a value without a lock. Read the old value, calculate the new one, and try. If another thread was faster, start again with the new value. No thread holds anything, so a paused thread does not block the others. It suits single values, such as counters. When many threads fight for the same value, most attempts fail and waste processor time. There is also the ABA problem: the value changed from A to B and back to A, and the check notices nothing. A version number that always grows solves that. Databases use the same idea with a version column.

```java
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static final AtomicInteger seats = new AtomicInteger(3);

    static boolean take() {
        while (true) {
            int left = seats.get();
            if (left == 0) return false;
            if (seats.compareAndSet(left, left - 1)) return true;
        }
    }

    public static void main(String[] args) throws Exception {
        AtomicInteger sold = new AtomicInteger();
        Thread[] buyers = new Thread[10];
        for (int i = 0; i < buyers.length; i++) {
            buyers[i] = new Thread(() -> { if (take()) sold.incrementAndGet(); });
            buyers[i].start();
        }
        for (Thread buyer : buyers) buyer.join();
        System.out.println("sold " + sold.get() + ", left " + seats.get());
    }
}
```

Output:
```text
sold 3, left 0
```

Question: Ten buyers try to take three seats without any lock. How does compare and swap make sure that no seat is sold twice?
Answer: A buyer succeeds only if the number of seats is still the one they read. If someone else was faster, the swap fails and the buyer reads again, so each successful swap stands for exactly one seat.

## Async code and structured tasks
With async code, one thread runs an event loop. A task gives up control only at certain points, such as `await`, and the loop then continues another. Between two awaits nothing else runs on that loop, so many small races disappear. They come back when you read a value, await something and then write, because others ran in between. One blocking call stops every task, so use async libraries or move that work to a thread.

The harder question is lifetime. A task started and forgotten can fail without anyone noticing. Structured concurrency ties tasks to a block: the block ends only when all its tasks have ended, and if one fails, the others are cancelled. Set a time limit there as well, and clean up when you are cancelled instead of ignoring it.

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

Question: What does a task group give you that starting tasks one by one and forgetting them does not?
Answer: The block waits for all its tasks, passes on their errors and cancels the others when one fails. So no task keeps running unnoticed and no failure is lost.
