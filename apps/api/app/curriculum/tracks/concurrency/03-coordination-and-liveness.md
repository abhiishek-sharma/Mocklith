---
title: Coordination, deadlock and starvation
level: intermediate
---

## Condition variables
A mutex keeps threads apart. Often you need the opposite: one thread must **wait until** another has done something. A consumer waits for an item. A thread waits until a pool has a free connection. Asking again and again in a loop burns a processor core. Sleeping between the questions reacts too late.

A **condition variable** solves this. A thread goes to sleep until another says that something has changed. It always works together with a mutex, because the question "is there an item?" reads shared data.

```python
import threading
from collections import deque


class Mailbox:
    def __init__(self):
        self._items = deque()
        self._changed = threading.Condition()

    def put(self, item):
        with self._changed:
            self._items.append(item)
            self._changed.notify()

    def take(self):
        with self._changed:
            while not self._items:
                self._changed.wait()
            return self._items.popleft()


box = Mailbox()
received = []
reader = threading.Thread(
    target=lambda: received.extend(box.take() for _ in range(3))
)
reader.start()
for word in ["one", "two", "three"]:
    box.put(word)
reader.join()
print(received)
```

Output:
```text
['one', 'two', 'three']
```

A Python `Condition` contains its own lock, and `with self._changed` takes it.

### What wait does

`wait()` does three things: it **releases** the lock, sleeps, and **takes the lock again** before it returns. Releasing and falling asleep happen as one step. If they were two, a notification could come between them and be missed, and the thread would sleep forever.

Because the lock is released during the wait, the producer can get in and add an item. If you kept the lock while sleeping, nobody could ever change the condition.

### Always wait in a loop

`while not self._items`, not `if`. There are three reasons:

1. **Another thread was faster.** Two consumers sleep. One item arrives, and one consumer is woken. Before it gets the lock, a third consumer takes the item. The woken one finds an empty queue.
2. **Spurious wakeups.** The rules of most systems allow `wait` to return without any notification.
3. **Several conditions share one variable.** You may be woken for something that is not meant for you.

So being woken never means "the condition is true". It means "look again".

### notify or notify all

`notify` wakes one waiting thread, and `notify_all` wakes all. Waking one is cheaper. It is correct only if every waiting thread waits for the same thing and one item helps exactly one thread. If producers wait for free space and consumers wait for items on the **same** variable, `notify` can wake the wrong kind, and everybody sleeps on. Use `notify_all`, or better two condition variables.

### A bounded buffer in Java

This is the classic interview task: a queue with a limited size, where `put` waits when it is full and `take` waits when it is empty. Java's `ReentrantLock` can have several conditions.

```java
import java.util.ArrayDeque;
import java.util.concurrent.locks.Condition;
import java.util.concurrent.locks.ReentrantLock;

public class Main {
    static class Buffer<T> {
        private final ArrayDeque<T> items = new ArrayDeque<>();
        private final int limit;
        private final ReentrantLock lock = new ReentrantLock();
        private final Condition notFull = lock.newCondition();
        private final Condition notEmpty = lock.newCondition();

        Buffer(int limit) { this.limit = limit; }

        void put(T item) throws InterruptedException {
            lock.lock();
            try {
                while (items.size() == limit) notFull.await();
                items.addLast(item);
                notEmpty.signal();
            } finally {
                lock.unlock();
            }
        }

        T take() throws InterruptedException {
            lock.lock();
            try {
                while (items.isEmpty()) notEmpty.await();
                T item = items.removeFirst();
                notFull.signal();
                return item;
            } finally {
                lock.unlock();
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Buffer<Integer> buffer = new Buffer<>(2);
        Thread producer = new Thread(() -> {
            try {
                for (int n = 1; n <= 100; n++) buffer.put(n);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        producer.start();
        int sum = 0;
        for (int i = 0; i < 100; i++) sum += buffer.take();
        System.out.println(sum);
    }
}
```

Output:
```text
5050
```

With two conditions, a `put` wakes only a consumer, and a `take` wakes only a producer. The older form with `synchronized`, `wait()` and `notifyAll()` has only one condition per object, so there you need `notifyAll()`.

### Names in other languages

| Action | Python | Java (object) | Java (lock) | Go | C++ |
|---|---|---|---|---|---|
| wait | `wait()` | `wait()` | `await()` | `Wait()` | `wait(lock)` |
| wake one | `notify()` | `notify()` | `signal()` | `Signal()` | `notify_one()` |
| wake all | `notify_all()` | `notifyAll()` | `signalAll()` | `Broadcast()` | `notify_all()` |

Python has `wait_for(condition)` and C++ has `wait(lock, condition)`, which write the loop for you.

> Change the shared data while you hold the lock, and then notify. If you set the flag without the lock, the waiting thread may check the condition, find it false, and go to sleep just after your notification. This is a **lost wakeup**.

In application code, you rarely need condition variables directly. A blocking queue, a semaphore or a future is built on them and is harder to misuse.

### Exercise

Write a class `Gate` in Python with `open()` and `pass_through()`. Threads wait in `pass_through` until the gate is open. Once open, it stays open. Which kind of notify do you need?

### Solution

```python
import threading


class Gate:
    def __init__(self):
        self._open = False
        self._changed = threading.Condition()

    def open(self):
        with self._changed:
            self._open = True
            self._changed.notify_all()

    def pass_through(self):
        with self._changed:
            self._changed.wait_for(lambda: self._open)


gate = Gate()
threads = [threading.Thread(target=gate.pass_through) for _ in range(3)]
for thread in threads:
    thread.start()
gate.open()
for thread in threads:
    thread.join()
print("all passed")
```

Output:
```text
all passed
```

`notify_all` is needed, because the opening helps every waiting thread. The flag matters too: a thread that arrives after `open` must not wait for a notification that has already happened. Python's `threading.Event` is exactly this class.

### Key points

- A condition variable lets a thread sleep until another says that shared data has changed.
- `wait` releases the lock while sleeping and takes it again before returning.
- Always check the condition in a loop.
- Use notify-all when different threads wait for different things on the same variable.
- Change the data under the lock before you notify.

### Questions

Question: Why must you call wait inside a while loop and not after an if?
Answer: Being woken does not prove that the condition holds. Another thread may have taken the item first, the wakeup may be spurious, or it was meant for a different condition. The loop checks again after every wakeup.

Question: Why does a condition variable need a mutex?
Answer: The condition is about shared data, so checking it needs protection. And going to sleep must be one step with releasing the lock. Otherwise a change and its notification could happen between the check and the sleep, and the thread would miss it.

Question: What is the difference between notify and notifyAll, and when is notify wrong?
Answer: notify wakes one waiting thread and notifyAll wakes all. notify is wrong when threads wait for different conditions on the same object, because it can wake one that cannot go on, while the right one keeps sleeping. It is also wrong when one change helps many threads.

Question: What is a lost wakeup?
Answer: A notification arrives when nobody is waiting yet, and the thread that should get it goes to sleep afterwards. It happens when the state is changed or checked without the lock. The cure is a state variable that is changed under the lock and checked before every wait.

## Semaphores, latches and barriers
Some coordination problems come up so often that there are ready tools for them. Knowing their names saves you from building them out of locks.

### Semaphore: at most n at a time

A **semaphore** is a counter of permits. `acquire` takes a permit and waits if there is none. `release` gives one back. Use it to limit how many threads do something at the same time, such as calling a service that accepts five connections.

```python
import threading
import time

permits = threading.Semaphore(3)
lock = threading.Lock()
active = 0
highest = 0


def call_service():
    global active, highest
    with permits:
        with lock:
            active += 1
            highest = max(highest, active)
        time.sleep(0.01)  # stands for the call
        with lock:
            active -= 1


threads = [threading.Thread(target=call_service) for _ in range(12)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(highest <= 3, active)
```

Output:
```text
True 0
```

A semaphore with one permit looks like a mutex, but there is a difference: a mutex has an **owner**, and only the thread that locked it should unlock it. A permit has no owner. One thread may acquire and another may release. That makes a semaphore useful for signals between threads, and unsuitable for protecting data when you want help against mistakes.

A `BoundedSemaphore` in Python raises an error if you release more often than you acquired, which finds such mistakes early.

### Event and latch: wait until something has happened

An **event** is a flag that threads can wait for. A **countdown latch** is a counter: threads wait until it reaches zero. It is used once. Two typical uses: "start all workers at the same moment", and "wait until all parts are ready".

```java
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        int parts = 3;
        CountDownLatch ready = new CountDownLatch(parts);
        AtomicInteger loaded = new AtomicInteger();
        for (int i = 1; i <= parts; i++) {
            int size = i * 10;
            Thread.startVirtualThread(() -> {
                try {
                    loaded.addAndGet(size);
                } finally {
                    ready.countDown();
                }
            });
        }
        ready.await();
        System.out.println("loaded " + loaded.get());
    }
}
```

Output:
```text
loaded 60
```

`countDown` is in `finally`. If a part failed without counting down, `await` would wait forever. For the same reason, prefer `await(10, TimeUnit.SECONDS)` in production.

Go's `WaitGroup` is close to a latch whose count can also go up. In C++ there is `std::latch`.

### Barrier: everybody waits for everybody

A **barrier** is for work in rounds. All n threads must reach the barrier, and only then they all go on. It can be used again for the next round. Simulations do this: each thread calculates its part of the next step, and nobody may begin step 2 before step 1 is complete.

```python
import threading

values = [1, 2, 3, 4]
following = [0] * 4


def finish_round():
    values[:] = following


barrier = threading.Barrier(4, action=finish_round)


def worker(i):
    for _ in range(2):
        following[i] = values[i] + values[(i + 1) % 4]
        barrier.wait()


threads = [threading.Thread(target=worker, args=(i,)) for i in range(4)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(values)
```

Output:
```text
[8, 12, 12, 8]
```

Each thread reads its own value and its neighbor's. The action runs once per round, in one thread, while all others still wait. So nobody reads a mix of old and new values.

If one thread of a barrier dies, the others would wait forever. Implementations therefore have a **broken** state: a timeout or an error in one thread makes the wait of all others fail.

### Which tool?

| You want | Tool |
|---|---|
| one thread at a time in a section | mutex |
| at most n at a time | semaphore |
| wait for a one-time signal | event |
| wait until n things are done | latch, WaitGroup |
| all wait for all, again and again | barrier |
| hand over items | queue, channel |
| wait for one result | future |

### Exercise

A test should show that a class breaks when ten threads call it at once. If you start the threads in a loop, the first is often finished before the last has started. How do you make them all begin at nearly the same moment?

### Solution

Let every thread wait for a common start signal. Count the arrivals too, so that the signal comes only when all are ready. A barrier does both:

```python
import threading

start = threading.Barrier(10)
hits = []


def attack():
    start.wait()
    hits.append(1)      # the call to test goes here


threads = [threading.Thread(target=attack) for _ in range(10)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(len(hits))
```

Output:
```text
10
```

In Java you would use two latches, one for "ready" and one for "go", or a `CyclicBarrier`.

### Key points

- A semaphore limits how many threads do something at once, and its permits have no owner.
- A latch waits until a number of things is done and works once.
- A barrier makes all threads of a round wait for each other and can be reused.
- Count down in a `finally` block, and give every wait a time limit in production.

### Questions

Question: What is the difference between a mutex and a semaphore with one permit?
Answer: A mutex has an owner: the thread that locked it must unlock it, and the system can check this. A semaphore is only a counter, so any thread can release a permit. Use a mutex to protect data and a semaphore to limit a number or to signal.

Question: What is the difference between a latch and a barrier?
Answer: With a latch, some threads wait until a counter reaches zero, and the counting threads do not have to wait. It is used once. With a barrier, all threads wait for each other at the same point, and it can be used for many rounds.

Question: Your service may make at most 20 calls at once to a partner. How do you enforce it inside one process?
Answer: With a semaphore of 20 permits that is acquired before each call and released in a finally block or with statement. I would add a timeout to the acquire, so requests fail quickly when the partner is slow. Across several processes, a shared limit is needed.

## Producers, consumers and queues
Often one part of a program creates work and another handles it. A web server accepts uploads quickly, and making preview pictures is slow. If the two parts are tied together, the visitor waits. Put a **queue** between them: the producer adds items and goes on, and consumers take them when they have time.

A thread-safe queue is the most useful tool in this whole course. Each item belongs to one thread at a time, so the items themselves need no lock.

```python
import queue
import threading

work = queue.Queue(maxsize=2)
results = queue.Queue()
STOP = object()


def consumer():
    while True:
        item = work.get()
        if item is STOP:
            break
        results.put(item * item)


workers = [threading.Thread(target=consumer) for _ in range(3)]
for worker in workers:
    worker.start()
for number in range(6):
    work.put(number)          # waits while the queue is full
for _ in workers:
    work.put(STOP)
for worker in workers:
    worker.join()
print(sorted(results.get() for _ in range(6)))
```

Output:
```text
[0, 1, 4, 9, 16, 25]
```

`get` waits when the queue is empty, and `put` waits when it is full. All the locks and condition variables from the last lessons are inside.

### Give the queue a limit

If work arrives faster than it is handled, a queue without a limit grows until the memory is full. Then everything dies at once, and the waiting work is lost. With a limit, you must decide what happens when it is full:

| Choice | Effect | Suits |
|---|---|---|
| wait | the producer slows down | files, batch work |
| reject | the caller gets an error and may try later | web requests |
| drop the newest or the oldest | something is lost | metrics, live positions |

Slowing down the producer is called **backpressure**. A limit is not a weakness. It makes the overload visible early, in a place where you can react.

### How long should it be?

A queue smooths **short** bursts. It does not repair a consumer that is always too slow. Think in time and not in items. If workers handle 50 items per second and a caller accepts waiting 2 seconds, more than 100 waiting items are useless. A user whose request has waited for 60 seconds is already gone, and the server still works for them.

Watch the length and the **age of the oldest item**. A length that keeps growing means that you need more workers or less work.

### How does it end?

Consumers wait for the next item, so somebody must tell them that no more will come. There are three ways:

1. **A stop item** ("poison pill"), one per consumer, as above. Items that were added before are still handled.
2. **Closing the queue.** Go channels can be closed, and `range` ends. Python has `Queue.shutdown()` since version 3.13.
3. **A stop flag** together with a timeout on `get`, for stopping at once.

`queue.join()` is something else. It waits until every item was marked with `task_done()`. That tells you that the work is finished, not that the consumers have ended.

### Errors in a consumer

If handling an item raises an exception, the consumer thread ends. With three workers, three bad items are enough to stop everything, and the queue fills up silently. So catch errors per item:

```python
import queue
import threading

work = queue.Queue()
failed = []


def consumer():
    while (item := work.get()) is not None:
        try:
            print(100 // item)
        except Exception as error:
            failed.append((item, type(error).__name__))


thread = threading.Thread(target=consumer)
thread.start()
for item in (5, 0, 4, None):
    work.put(item)
thread.join()
print(failed)
```

Output:
```text
20
25
[(0, 'ZeroDivisionError')]
```

In a larger system, a bad item goes to a separate **dead letter** queue, where a person can look at it.

### Order

One producer and one consumer keep the order. With several consumers, the items are **taken** in order, but they finish in any order. If the order matters only within a group, for example all changes of one customer, give each group a fixed consumer: choose the queue by the hash of the customer number.

### In other languages

In Go, a channel is such a queue, with the limit in `make(chan Job, 100)`. In Java it is a `BlockingQueue`: `put` and `take` wait, `offer` and `poll` return at once or after a time limit. `ArrayBlockingQueue` has a limit. `LinkedBlockingQueue` without an argument practically has none.

A queue in memory is lost when the process ends. If items must survive that, use a message broker or a table in a database.

### Exercise

A log writer puts lines into a queue with a limit of 1000. A thread writes them to disk. When the disk is slow, the whole application stands still. Why, and what would you change?

### Solution

The queue is full, so `put` waits, and every part of the application that logs waits with it. For ordinary log lines, losing some is better than stopping the business. Use `put_nowait` and count the lines that are dropped when the queue is full. Report this number later, so that the loss is visible:

```python
import queue

lines = queue.Queue(maxsize=2)
dropped = 0


def log(line):
    global dropped
    try:
        lines.put_nowait(line)
    except queue.Full:
        dropped += 1


for n in range(5):
    log(f"line {n}")
print(lines.qsize(), dropped)
```

Output:
```text
2 3
```

For records that must never be lost, such as payments, waiting would be right. The counter here is safe only for one logging thread. With several, protect it with a lock.

### Key points

- A blocking queue passes items safely, and each item has one owner at a time.
- A limit gives backpressure. Decide whether to wait, reject or drop when it is full.
- Stop consumers with one stop item each or by closing the queue.
- Catch errors per item, so that one bad item does not kill a worker.
- Several consumers finish in any order. Use one queue per key if order matters.

### Questions

Question: Why is a queue with a maximum size safer than one without a limit?
Answer: If work arrives faster than it is handled, an unlimited queue grows until memory runs out, and every item waits longer and longer. A limited one makes the producer wait or refuse work, so the problem shows early and the program stays alive.

Question: How do you shut down a group of consumer threads cleanly?
Answer: Stop the producers, then put one stop marker per consumer into the queue, or close it if the language allows that. Consumers handle what is left, see the marker and end. Then join them, with a time limit in production.

Question: You need parallel processing, but events of one customer must stay in order. How?
Answer: Divide the work by customer: hash the customer id and send all events of one customer to the same worker queue. Different customers run in parallel, and each customer's events stay in order.

Question: The queue length grows all day and shrinks at night. Is a longer queue the solution?
Answer: No. During the day, more work arrives than is handled. A longer queue only makes items older. Add workers if the resources behind them allow it, make the work cheaper, or accept less. The queue is for short bursts.

## Deadlock and lock order
Two threads transfer money. The first holds the lock of account A and wants B. The second holds B and wants A. Each waits for the other, forever. This is a **deadlock**. The program is quiet: no error, no processor use, only requests that never end.

We can show it without hanging, by giving up after a short time:

```python
import threading

a, b = threading.Lock(), threading.Lock()
both_hold_one = threading.Barrier(2)
got_second = []


def worker(first, second):
    with first:
        both_hold_one.wait()
        ok = second.acquire(timeout=0.1)
        got_second.append(ok)
        both_hold_one.wait()
        if ok:
            second.release()


threads = [
    threading.Thread(target=worker, args=(a, b)),
    threading.Thread(target=worker, args=(b, a)),
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(got_second)
```

Output:
```text
[False, False]
```

Neither got its second lock. Without the timeout, both would still be waiting.

### The four conditions

A deadlock needs all four of these at the same time:

1. **Mutual exclusion**: a resource can be used by only one at a time.
2. **Hold and wait**: a thread keeps one resource while it waits for another.
3. **No preemption**: nobody can take a resource away from a thread.
4. **Circular wait**: the waiting threads form a circle.

Break one of them, and no deadlock is possible. In practice, you attack number 4 or number 2.

### Way 1: a fixed order

If every thread takes locks in the same order, there can be no circle. For accounts, the account number gives an order:

```python
import threading


class Account:
    def __init__(self, number, balance):
        self.number, self.balance = number, balance
        self.lock = threading.Lock()


def transfer(source, target, amount):
    if source is target:
        return
    first, second = sorted((source, target), key=lambda a: a.number)
    with first.lock, second.lock:
        source.balance -= amount
        target.balance += amount


a, b = Account(1, 100), Account(2, 100)
jobs = [
    threading.Thread(target=transfer, args=pair)
    for pair in [(a, b, 1), (b, a, 1)] * 50
]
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

Whichever direction the money goes, the lock with the lower number comes first. The check for `source is target` is needed as well: with a lock that is not reentrant, a transfer to the same account would wait for itself.

For different kinds of locks, write down a global order, such as "first the customer lock, then the order lock", and stick to it.

### Way 2: take less

- Hold only one lock at a time. Often the data can be copied under the first lock before you take the second.
- Use one larger lock for things that change together.
- Hand the work to one owner through a queue, so there is no second lock.
- C++ has `std::scoped_lock(m1, m2)`, which takes several locks without a deadlock.

### Way 3: give up and try again

Take the second lock with a time limit. If you do not get it, **release the first**, wait for a short random time and start again. This works when no fixed order is possible, but it is more complex, and it can lead to a livelock, which is the next lesson.

### Deadlocks without two locks

The circle can contain anything that you wait for:

- A thread holds a lock and waits for another thread with `join`, and that thread needs the lock.
- A task in a pool waits for a second task in the **same** pool, and all threads are busy with waiting tasks.
- A bounded queue is full, and the only consumer tries to put something into the same queue.
- Two database transactions update the same two rows in different order. The database notices it, cancels one, and your code should repeat it.
- An async program calls a blocking wait for a task that needs the same event loop thread.

### Hidden second locks

The dangerous second lock is often not visible. You hold your lock and call a listener, a logger or a method of another object, which takes its own lock. Elsewhere, the same two locks are taken the other way round. This is why the rule "do not call unknown code while holding a lock" prevents deadlocks too.

### See one in a running program

A program with a deadlock uses no processor time and does not react. Take a dump of all threads: `jstack` or `jcmd <pid> Thread.print` for Java, which even prints "Found one Java-level deadlock". For Python there are `faulthandler.dump_traceback()` and the external tool `py-spy dump`. A Go program prints all goroutines when it gets the signal `SIGQUIT`. Look for threads that wait for a lock, and see who holds it.

### Exercise

Thread one runs `with users_lock: with log_lock: ...`. Thread two runs `with log_lock: flush(); with users_lock: ...`, where the second `with` is after the first block and not inside it. Can this deadlock?

### Solution

No. Thread two releases `log_lock` before it takes `users_lock`, so it never holds one while it waits for the other. Condition 2 is missing. It would become dangerous if `flush()` itself took `users_lock` somewhere inside. Then thread two would hold the log lock and wait for the users lock, in the opposite order of thread one. So check also what the called functions lock.

### Key points

- In a deadlock, threads wait for each other in a circle and nothing goes on.
- Four conditions are needed, and breaking one prevents it.
- The usual cure is one fixed order for taking locks.
- Joins, pools, full queues and database rows can be part of the circle too.
- A thread dump shows who holds what and who waits.

### Questions

Question: What are the four conditions for a deadlock?
Answer: Mutual exclusion, hold and wait, no preemption, and circular wait. All four must hold at the same time. In practice you prevent the circle with a fixed lock order or avoid holding one lock while waiting for another.

Question: One transfer goes from A to B while another goes from B to A. How does a fixed lock order prevent a deadlock?
Answer: Both transfers take the lock of the lower account number first. One of them gets it, and the other waits before it holds anything. So they can never each hold a lock that the other needs.

Question: How can a program deadlock without using two locks?
Answer: Any waiting can form the circle. For example, tasks in a pool wait for other tasks that need a thread of the same pool. Or a thread holds a lock and joins a thread that needs this lock. Or a consumer puts items into the full queue that only it empties.

Question: A production service has stopped answering, but the processor is idle. What do you do?
Answer: I take a thread dump, better two, some seconds apart, before restarting. If the same threads wait for locks in both, I follow who holds which lock and look for a circle or a call that never returns, such as a network call without a timeout. Then I fix the order or add the timeout.

## Livelock, starvation and unfair waiting
In a deadlock everybody stands still. There are other ways in which a program fails to make progress, and they are harder to see, because something is moving.

### Livelock

Two people meet in a narrow corridor. Both step aside to the same side, then both to the other side, again and again. In a **livelock**, threads keep reacting to each other and none gets any work done. The processor is busy, and nothing is finished.

The typical source is "give up and try again". Two threads each take one lock, fail to get the second, release, and repeat at exactly the same rhythm. The same happens at a larger scale: a server fails, a thousand clients try again after exactly one second, the server fails again.

The cure is **randomness**. Wait for a random time before the next attempt, and wait longer after each failure. This is called **backoff with jitter**.

```python
import random


def delays(attempts, base=0.1, limit=5.0, rng=random):
    for attempt in range(attempts):
        longest = min(limit, base * 2 ** attempt)
        yield rng.uniform(0, longest)


one = list(delays(5, rng=random.Random(1)))
two = list(delays(5, rng=random.Random(2)))
print([d <= m for d, m in zip(one, [0.1, 0.2, 0.4, 0.8, 1.6])])
print(any(abs(a - b) < 0.0001 for a, b in zip(one, two)))
```

Output:
```text
[True, True, True, True, True]
False
```

Two clients now wait for different times. One of them goes first and succeeds. Also set a maximum number of attempts. Then a permanent problem becomes an error that somebody sees.

### Starvation

A thread **starves** when it could go on but never gets its turn, because others are always preferred. Examples:

- Readers hold a read-write lock without a gap, and the writer waits for minutes.
- A priority queue always has urgent items, and the normal ones are never handled.
- One customer sends a million jobs, and all others wait behind them.
- A thread takes a lock in a tight loop, `while True: with lock: ...`, and takes it again before a sleeping thread has woken up.

### Fair and unfair locks

You might expect that a lock serves waiting threads in order of arrival. Most do not. When a lock becomes free, a thread that is running right now may take it before the waiting one has woken up. This is **barging**. It is faster, because no time is lost for waking. An unfair lock usually gives a clearly higher throughput.

A **fair** lock serves in order. Java offers it as `new ReentrantLock(true)`. Use it only if the longest wait matters more than the total speed. Go's mutex is a mix: it is normally unfair, and it switches to a fair mode when a goroutine has waited for more than a millisecond.

### Aging

For priorities, let the waiting time count. An item gets more important the longer it waits, so sooner or later it is served:

```python
def next_job(jobs, now, points_per_second=1):
    def score(job):
        return job["priority"] + (now - job["since"]) * points_per_second
    return max(jobs, key=score)["name"]


jobs = [
    {"name": "report", "priority": 1, "since": 0},
    {"name": "alarm", "priority": 10, "since": 5},
]
print(next_job(jobs, now=6))
jobs[1] = {"name": "alarm 2", "priority": 10, "since": 20}
print(next_job(jobs, now=20))
```

Output:
```text
alarm
report
```

At second 20 the report has waited so long that it goes before a new alarm. Another way is to give each class of work its own queue and its own share of the workers.

### Priority inversion

A thread with low priority holds a lock that an important thread needs. The important one has to wait. Now a thread of medium priority, which needs no lock at all, runs all the time and keeps the low one from finishing. So the medium thread blocks the most important one. This is **priority inversion**.

Operating systems for devices solve it with **priority inheritance**: while an important thread waits for a lock, the holder gets the same high priority and finishes quickly. In application code, the simple advice is not to use thread priorities at all.

### Convoys and thundering herds

- A **lock convoy**: many threads need the same lock for a short time, again and again. They stand in line behind each other, and the program runs at the speed of one thread plus the switching. Shorten the section or divide the lock.
- A **thundering herd**: one event wakes a thousand threads, but only one can use it. The others wake up for nothing. The same happens when a popular cache entry expires and a thousand requests calculate it at once. Wake only as many as needed, and let one request calculate while the others wait for its result.

### Tell them apart

| Problem | Processor | Progress | Look for |
|---|---|---|---|
| deadlock | idle | none for those involved | a circle in the thread dump |
| livelock | busy | none | attempts that repeat in step |
| starvation | busy | some, but not for all | very long waits of single tasks |
| convoy | low | slow | many threads waiting for one lock |

### Exercise

A job system has one queue with priorities and 10 workers. Big customers have high priority. A small customer complains that their report has been waiting since yesterday. Propose two solutions and name the price of each.

### Solution

One: aging, so that waiting time raises the priority. All work gets done in the end. The price is that important jobs wait a little longer at busy times. Two: reserve workers, for example 8 for high and 2 for normal priority. Normal work always moves on. The price is that 2 workers may be idle while high-priority work waits, unless they are allowed to help when their own queue is empty. In both cases, measure the longest waiting time per class, since an average hides the problem.

### Key points

- In a livelock, threads react to each other and do no work. Random, growing delays break the rhythm.
- Starvation means that some task never gets its turn, although the system works.
- Most locks are unfair because that is faster. Fair locks serve in order.
- Aging or reserved workers protect work with low priority.
- Waking or restarting everybody at once creates a thundering herd.

### Questions

Question: What is the difference between a deadlock and a livelock?
Answer: In a deadlock, the threads are blocked and use no processor time. In a livelock, they are active and keep changing state in reaction to each other, but none makes progress. A deadlock is broken by lock order, a livelock by random waiting times.

Question: Why do clients add jitter to their retries?
Answer: Without it, all clients that failed at the same moment try again at the same moment, so the server gets the same peak again. A random part spreads the attempts over time. Growing delays also reduce the load while the problem lasts.

Question: What is a fair lock, and why is it not the default?
Answer: A fair lock gives access in order of arrival. It costs speed, because the lock stays unused while the next waiting thread wakes up. An unfair lock lets a running thread take it at once, which gives more throughput but no promise for a single waiter.

Question: Explain priority inversion.
Answer: An important thread waits for a lock held by an unimportant one. Threads of medium priority keep the holder from running, so in effect they block the important thread. Priority inheritance solves it by raising the holder's priority until it releases the lock.
