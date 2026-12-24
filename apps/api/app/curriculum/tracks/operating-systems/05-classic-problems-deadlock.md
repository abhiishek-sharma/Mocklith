---
title: Classic problems and deadlock
level: intermediate
---

## Producers, readers and dining philosophers
Three small stories appear in almost every course and in many interviews. Each stands for a real situation. If you know their structure, you recognize it in new problems.

### Producer and consumer

Producers put items into a buffer with n places, and consumers take them out. A web server that hands requests to worker threads is one example. Three things must hold: a producer waits when the buffer is full, a consumer waits when it is empty, and only one thread changes the buffer at a time.

The classic answer uses three semaphores. `empty` counts free places and starts with n. `full` counts items and starts with 0. `mutex` starts with 1.

```python
import threading
from collections import deque

SIZE = 3
buffer = deque()
empty = threading.Semaphore(SIZE)
full = threading.Semaphore(0)
mutex = threading.Semaphore(1)
taken = []


def produce(count):
    for number in range(count):
        empty.acquire()
        with mutex:
            buffer.append(number)
        full.release()


def consume(count):
    for _ in range(count):
        full.acquire()
        with mutex:
            taken.append(buffer.popleft())
        empty.release()


threads = [threading.Thread(target=produce, args=(5,)) for _ in range(2)]
threads += [threading.Thread(target=consume, args=(5,)) for _ in range(2)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(sorted(taken), len(buffer))
```

Output:
```text
[0, 0, 1, 1, 2, 2, 3, 3, 4, 4] 0
```

The order of the two `acquire` lines matters. If a producer first took `mutex` and then waited for `empty`, it would sleep with the mutex. No consumer could enter to make space, so all threads would wait forever. Rule: first wait for the resource, then take the lock.

### Readers and writers

Many threads read some data, and a few change it. Readers do not disturb each other, so they may read together. A writer needs the data alone. The first solution counts the readers. The first reader locks out the writers, and the last reader lets them in again.

```python
import threading


class ReadWriteLock:
    def __init__(self):
        self.readers = 0
        self.count_lock = threading.Lock()
        self.data_free = threading.Semaphore(1)

    def start_read(self):
        with self.count_lock:
            self.readers += 1
            if self.readers == 1:
                self.data_free.acquire()

    def end_read(self):
        with self.count_lock:
            self.readers -= 1
            if self.readers == 0:
                self.data_free.release()

    def try_write(self):
        return self.data_free.acquire(blocking=False)


lock = ReadWriteLock()
lock.start_read()
lock.start_read()
print("readers:", lock.readers, "writer may enter:", lock.try_write())
lock.end_read()
lock.end_read()
print("readers:", lock.readers, "writer may enter:", lock.try_write())
```

Output:
```text
readers: 2 writer may enter: False
readers: 0 writer may enter: True
```

`data_free` must be a semaphore and not a mutex, because the thread that takes it (the first reader) may not be the one that releases it (the last reader).

This version prefers readers. If new readers keep coming, `readers` never reaches 0, and a writer starves. In a version that prefers writers, new readers wait as soon as a writer waits, so now readers can starve. A fair version lets everyone pass one common gate in order of arrival. When you use a read-write lock from a library, look up which of these it does.

### Dining philosophers

Five philosophers sit at a round table. Between each pair lies one fork, so there are five forks. A philosopher thinks, gets hungry, needs the left and the right fork to eat, and puts both back. The forks stand for locks, and the philosophers for threads that each need two of them.

The obvious program takes the left fork and then the right one. If all five take the left fork at the same moment, each waits forever for the right one. This is a **deadlock**, the subject of the next lesson.

There are several correct solutions:

- **Order the forks.** Number them 0 to 4 and always take the lower number first. Then the last philosopher takes fork 0 before fork 4, and the circle is broken. This is the standard answer for locks in real programs.
- **Limit the guests.** Let at most four sit down, with a semaphore that starts at 4. At least one of them can then get both forks.
- **Take both or none.** Check and take both forks inside one critical section.
- **Break the symmetry.** Let one philosopher take the right fork first.

```python
import threading

forks = [threading.Lock() for _ in range(5)]
meals = [0] * 5


def dine(seat, rounds):
    first, second = sorted((seat, (seat + 1) % 5))
    for _ in range(rounds):
        with forks[first], forks[second]:
            meals[seat] += 1


threads = [threading.Thread(target=dine, args=(seat, 200)) for seat in range(5)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(meals)
```

Output:
```text
[200, 200, 200, 200, 200]
```

`sorted` gives the order. The program always ends, because a circle of waiting is impossible.

> "Everyone puts the left fork back if the right one is not free, and tries again" is not a safe answer. All five can do the same steps at the same speed forever. Nobody is blocked, and nobody eats. This is a **livelock**.

### Which story is it?

| Situation | Story |
|---|---|
| Requests go from acceptors to workers | Producer and consumer |
| A configuration is read often and changed rarely | Readers and writers |
| A transfer locks two accounts | Dining philosophers |
| A shop with 3 chairs, customers leave when full | Sleeping barber: a bounded buffer that rejects |

### Exercise

`transfer(a, b)` locks account a and then account b. Two transfers run at the same time: from 1 to 2 and from 2 to 1. What can happen, and how do you fix it in one line?

### Solution

The first thread holds account 1 and waits for 2. The second holds 2 and waits for 1. Both wait forever. Lock in the order of the account numbers instead: `first, second = sorted((a, b), key=lambda account: account.number)`. Both threads then start with account 1, so one of them waits before it holds anything.

### Key points

- Producer and consumer: count free places and items with semaphores, and take the mutex last.
- Readers and writers: the first reader locks writers out, and the last one lets them in. Watch for starvation.
- Dining philosophers: taking locks in one fixed order prevents the circle.
- Trying again at the same speed can become a livelock.

### Questions

Question: In the bounded buffer with semaphores, what happens if you swap the wait on `empty` and the wait on `mutex` in the producer?
Answer: When the buffer is full, the producer holds the mutex and sleeps on empty. The consumer cannot get the mutex to take an item, so nobody ever signals empty. All threads wait forever, which is a deadlock.

Question: How can writers starve with a read-write lock, and what can you do?
Answer: If readers may enter while other readers are inside, and new ones arrive all the time, the number of readers never becomes zero. Let new readers wait as soon as a writer is waiting, or serve all threads in the order of arrival.

Question: Give two correct solutions for the dining philosophers and say why they work.
Answer: Number the forks and always take the lower one first, so that a circle of waiting cannot form. Or allow only four philosophers at the table, so that at least one can get both forks, eat and free them.

## Deadlock: four conditions and how to prevent it
A **deadlock** is a situation in which a set of threads waits forever, because each waits for something that another one in the set holds. No error appears. The processor has nothing to do, and the program just stands still.

### The four conditions

A deadlock needs all four of these conditions at the same time:

1. **Mutual exclusion**: a resource can be used by only one thread at a time.
2. **Hold and wait**: a thread holds one resource and waits for another.
3. **No preemption**: nobody can take a resource away. The owner must give it back.
4. **Circular wait**: there is a circle in which each thread waits for the next.

If you break one of them, no deadlock can happen. This is the plan behind every method of prevention.

### The resource graph

Draw threads as circles and resources as boxes. An arrow from a resource to a thread means "is held by". An arrow from a thread to a resource means "waits for".

```text
   lock A ----held by----> T1 ----waits for----> lock B
     ^                                              |
     |                                              | held by
     +--------------waits for---- T2 <--------------+
```

If each resource exists once, a circle in this graph means a deadlock. If there are several copies of a resource, a circle is only a warning, because a thread outside of the circle may give back a copy.

For locks, you can leave out the resources and draw only who waits for whom. This is the **wait-for graph**. A search for a circle finds the deadlock.

```python
def find_cycle(waits_for):
    for start in waits_for:
        path, thread = [], start
        while thread in waits_for and thread not in path:
            path.append(thread)
            thread = waits_for[thread]
        if thread == start:
            return path + [start]
    return None


print(find_cycle({"T1": "T2", "T2": "T3", "T3": "T1", "T4": "T1"}))
print(find_cycle({"T1": "T2", "T2": "T3", "T4": "T1"}))
```

Output:
```text
['T1', 'T2', 'T3', 'T1']
None
```

In the first case, T1, T2 and T3 are in the deadlock. T4 is not in the circle, but it waits for a thread that will never continue, so it is stuck too.

### Prevention: break one condition

| Condition | How to break it | Price |
|---|---|---|
| Mutual exclusion | Share copies or use data that never changes | Not possible for every resource |
| Hold and wait | Take all locks at once, or give back all before asking for more | Low use, needs early knowledge |
| No preemption | Give up what you hold when the next lock is not free | Work must be repeated, livelock possible |
| Circular wait | Take locks in one global order | The order must be known and kept |

In practice, **lock ordering** is the most useful method. Give each lock a rank and write it down. A thread may take only locks with a higher rank than those it holds. The Linux kernel has a checker (lockdep) that watches the order at run time and reports a wrong one, even if no deadlock has happened yet.

When the order is hard to keep, use a try with a time limit:

```python
import threading

first = threading.Lock()
second = threading.Lock()


def move(lock_a, lock_b):
    with lock_a:
        if not lock_b.acquire(timeout=0.05):
            return "gave up and released"
        try:
            return "moved"
        finally:
            lock_b.release()


second.acquire()
print(move(first, second))
print("first is free again:", not first.locked())
second.release()
print(move(first, second))
```

Output:
```text
gave up and released
first is free again: True
moved
```

After giving up, wait a random time before the next try. Otherwise two threads can disturb each other again and again.

### Deadlock without two locks

Deadlocks do not need two mutexes:

- A thread locks a normal mutex twice and waits for itself.
- A thread holds a lock and waits with `join` for a thread that needs the same lock.
- Two processes each write a large block to the other through pipes. Both pipes are full, and nobody reads.
- All threads of a pool wait for tasks that are still in the queue of the same pool.
- Two database transactions update the same two rows in a different order. The database notices it, stops one of them and reports an error. Your code should then run that transaction again.

### Four strategies

A system can choose between four strategies. **Prevention** breaks a condition by design. **Avoidance** checks each request and refuses it if it could lead to danger, which the next lesson shows. **Detection and recovery** lets deadlocks happen, finds them and ends one of the threads, as databases do. **Ignoring** it is the fourth, sometimes called the ostrich method. General systems such as Linux and Windows do this for user programs, because checks on each lock would cost too much and the program can be started again.

> A program that hangs with zero processor use may be in a deadlock. Take a dump of all thread stacks. If two threads each wait inside a lock call, compare which locks they hold.

### Exercise

Thread 1 takes locks A, B, C in this order. Thread 2 takes C and then A. Is a deadlock possible? Change one line of thread 2 to make it impossible.

### Solution

Yes. Thread 1 holds A and B and waits for C, while thread 2 holds C and waits for A. If thread 2 takes A first and then C, both follow the order A, B, C. A thread then waits only for locks with a higher rank than those it holds, so no circle can form.

### Key points

- Deadlock needs mutual exclusion, hold and wait, no preemption and circular wait, all at once.
- With one copy of each resource, a circle in the graph is a deadlock.
- One global order for locks is the most practical prevention.
- Databases detect deadlocks and stop one transaction, so be ready to run it again.

### Questions

Question: Name the four conditions for a deadlock and one way to break each.
Answer: Mutual exclusion: share data that nobody changes. Hold and wait: take all resources at once. No preemption: release what you hold if the next lock is not free. Circular wait: always take locks in the same global order.

Question: Two threads transfer money between the same two accounts in opposite directions, and the service sometimes hangs. What is the reason and the fix?
Answer: Each thread locks its source account first and then waits for the other one, so both hold what the other needs. Lock the accounts in a fixed order, for example by account number. Then both start with the same lock, and a circle is impossible.

Question: Does a cycle in the resource graph always mean a deadlock?
Answer: Only if there is a single instance of each resource in the cycle. With several instances, a thread outside the cycle may release one, and the waiting can end. Then the cycle is necessary for a deadlock but not sufficient.

Question: Why do Linux and Windows not prevent deadlocks between the threads of your program?
Answer: The kernel does not know which locks a program will need later, and checking each request would slow down every program. Deadlocks are rare and are bugs of the program, so the systems leave the prevention to its authors.

## The banker's algorithm, detection and livelock
Prevention forbids certain patterns for everybody. **Avoidance** is more flexible: it looks at each request and grants it only if the system stays safe. For this, every process must say in advance how much it may need at most.

### Safe states

A state is **safe** if there is an order in which all processes can finish, even if each now asks for its maximum. Such an order is a **safe sequence**. An unsafe state is not yet a deadlock. It only means that a deadlock can no longer be ruled out.

The **banker's algorithm** uses this idea.

The data for each process and each type of resource:

- **Allocation**: what the process holds now
- **Max**: the most it will ever need
- **Need** = Max - Allocation
- **Available**: what is free

The test for safety: find a process whose need is at most what is available. Pretend that it finishes and gives everything back. Add its allocation to the available amount. Repeat until all are finished (safe), or until none fits (unsafe).

### A worked example

There are three types of resources with 8, 5 and 7 units in total.

| Process | Allocation | Max | Need |
|---|---|---|---|
| P0 | 1 1 0 | 5 3 2 | 4 2 2 |
| P1 | 2 0 1 | 3 1 3 | 1 1 2 |
| P2 | 3 0 2 | 7 2 6 | 4 2 4 |
| P3 | 0 2 1 | 2 3 3 | 2 1 2 |

The sum of the allocations is 6 3 4, so 2 2 3 is available. P1 needs 1 1 2, which fits. After it finishes, 4 2 4 is available. Now all others fit. So the state is safe, for example with the order P1, P0, P2, P3.

The program checks this and then two requests. To decide about a request, it pretends to grant it and tests the new state.

```python
def safe_order(available, allocation, need):
    free, order, waiting = list(available), [], list(range(len(need)))
    while waiting:
        for p in waiting:
            if all(n <= f for n, f in zip(need[p], free)):
                free = [f + a for f, a in zip(free, allocation[p])]
                order.append(f"P{p}")
                waiting.remove(p)
                break
        else:
            return None
    return order


def request(available, allocation, need, p, wanted):
    if any(w > n for w, n in zip(wanted, need[p])):
        return "error: more than it declared"
    if any(w > a for w, a in zip(wanted, available)):
        return "wait: not available"
    new_available = [a - w for a, w in zip(available, wanted)]
    new_allocation = [list(row) for row in allocation]
    new_need = [list(row) for row in need]
    new_allocation[p] = [a + w for a, w in zip(allocation[p], wanted)]
    new_need[p] = [n - w for n, w in zip(need[p], wanted)]
    order = safe_order(new_available, new_allocation, new_need)
    return f"grant: {' '.join(order)}" if order else "wait: unsafe"


allocation = [[1, 1, 0], [2, 0, 1], [3, 0, 2], [0, 2, 1]]
maximum = [[5, 3, 2], [3, 1, 3], [7, 2, 6], [2, 3, 3]]
need = [[m - a for m, a in zip(*rows)] for rows in zip(maximum, allocation)]
available = [2, 2, 3]
print(safe_order(available, allocation, need))
print(request(available, allocation, need, 1, [1, 0, 2]))
print(request(available, allocation, need, 2, [2, 0, 2]))
```

Output:
```text
['P1', 'P0', 'P2', 'P3']
grant: P1 P0 P2 P3
wait: unsafe
```

The second request is refused although enough units are free. After it, only 0 2 1 would be available, and no process could be sure to finish.

With m types of resources and n processes, one safety test costs O(m * n²).

### Why real systems rarely use it

Programs do not know their maximum in advance, the set of processes changes all the time, and testing each request costs time. The idea is still useful where the maximum is known, as in a job scheduler that gives out memory.

### Detection and recovery

If a system allows deadlocks, it must find them. With single locks, it looks for a circle in the wait-for graph. With several copies of a resource, it uses almost the same algorithm as the banker, but with the real current requests instead of the maximum needs. Processes that cannot finish are in a deadlock.

Then it must recover:

- **End a process**, or one after another until the circle is broken. Choose by priority, by work done so far, or by the number of resources.
- **Take a resource away and roll back** to an earlier state. Databases can do this, because a transaction can be undone.


### Livelock, starvation and priority inversion

Three problems look like a deadlock but are not.

| Problem | What you see | Cure |
|---|---|---|
| Deadlock | Threads sleep forever, no processor use | Lock order, detection |
| **Livelock** | Threads are busy and react to each other, no progress | Random waiting time before a new try |
| **Starvation** | Others make progress, one thread never does | Fair queues, aging |
| **Priority inversion** | An important thread waits for an unimportant one | Priority inheritance |

Priority inversion needs three threads. A low one holds a lock. A high one waits for it. Then a middle one, which needs no lock, runs instead of the low one. So the middle thread holds up the high thread, although it is less important. With **priority inheritance**, the low thread gets the priority of the high one until it releases the lock. With a **priority ceiling**, a thread that takes the lock at once gets the highest priority of any thread that may use it.

> In a real-time program, switch on priority inheritance for mutexes. In POSIX, it is an attribute of the mutex.

### Exercise

A system has 10 units of one resource. P1 holds 4 with a maximum of 8, P2 holds 2 with a maximum of 5, and P3 holds 2 with a maximum of 4. Is the state safe? P2 asks for one more unit. May it get it?

### Solution

8 units are in use and 2 are free. The needs are 4, 3 and 2. P3 fits: after it finishes, 4 are free. Then P1 or P2 fits, and then the last one. So the state is safe. If P2 gets one unit, 1 is free, and the needs are 4, 2 and 2. Nobody fits, so the state is unsafe, and P2 must wait.

### Key points

- A state is safe if some order lets every process finish with its maximum need.
- Unsafe does not mean deadlock, but a deadlock can no longer be ruled out.
- The banker's algorithm grants a request only if the state after it is safe.
- Livelock is active waiting without progress. Priority inheritance cures priority inversion.

### Questions

Question: What is the difference between an unsafe state and a deadlock?
Answer: In a deadlock, processes already wait forever. In an unsafe state, all may still finish if they ask for less than their maximum or release something early. The system can just not guarantee it, so avoidance never enters such a state.

Question: Why is the banker's algorithm rarely used in general operating systems?
Answer: Each process has to declare its maximum need in advance, which programs usually cannot do. The set of processes and resources also changes constantly, and a safety test on every request is expensive. It fits closed systems with known demands.

Question: What is the difference between deadlock, livelock and starvation?
Answer: In a deadlock, threads are blocked and wait for each other. In a livelock, they run and react to each other, but nobody makes progress. In starvation, the system as a whole makes progress, but one thread never gets its turn.

Question: Explain priority inversion and how to solve it.
Answer: A high-priority thread waits for a lock that a low-priority thread holds, and a middle-priority thread keeps the low one from running. So the high thread effectively waits for the middle one. With priority inheritance, the lock owner temporarily gets the priority of the highest waiting thread and can finish quickly.
