---
title: Going further
level: intermediate
---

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

### Key points

- Both transfers take the lock of the lower number first.

### Questions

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

### Key points

- If work arrives faster than it is handled, an unlimited queue grows until memory runs out.

### Questions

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

### Key points

- If ten outer tasks run at once, all threads are busy waiting and none is free for the inner tasks.

### Questions

Question: Every task in a pool of 10 threads starts a second task in the same pool and waits for it. What can happen?
Answer: If ten outer tasks run at once, all threads are busy waiting and none is free for the inner tasks. Nothing can continue, which is a deadlock without any lock. Use a separate pool or do not wait inside a task.
