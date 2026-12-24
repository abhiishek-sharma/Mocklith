---
title: Testing, scaling and distributed work
level: advanced
---

## Test concurrent code
A normal test runs the code once and checks the result. For concurrent code, one run shows one order out of millions. A green test therefore proves less. You need a plan with several layers.

### First: make most code not concurrent

The best way to test concurrent code is to have little of it. Separate the **decision** from the **coordination**. A function that calculates the next state from the current state and an event is pure and easy to test. Around it, a thin layer has the lock or the queue.

```python
def next_state(seats, event):
    kind, name = event
    if kind == "book" and seats["free"] > 0 and name not in seats["names"]:
        return {"free": seats["free"] - 1, "names": seats["names"] | {name}}
    if kind == "cancel" and name in seats["names"]:
        return {"free": seats["free"] + 1, "names": seats["names"] - {name}}
    return seats


state = {"free": 1, "names": frozenset()}
for event in [("book", "ada"), ("book", "bo"), ("cancel", "ada")]:
    state = next_state(state, event)
    print(state["free"], sorted(state["names"]))
```

Output:
```text
0 ['ada']
0 ['ada']
1 []
```

All rules are tested without a single thread. What remains to check is that the layer around calls this function under protection.

### Second: stress tests

Let many threads call the object at once, and then check an **invariant**, not an exact order. Good invariants are: nothing was lost, nothing appears twice, the sum stays the same, a limit was never exceeded.

```python
import threading


class Pool:
    def __init__(self, size):
        self._lock = threading.Lock()
        self._free = list(range(size))

    def take(self):
        with self._lock:
            return self._free.pop() if self._free else None

    def give(self, item):
        with self._lock:
            self._free.append(item)


def stress(pool, threads=8, rounds=500):
    in_use, clashes = set(), []
    guard, start = threading.Lock(), threading.Barrier(threads)

    def work():
        start.wait()
        for _ in range(rounds):
            item = pool.take()
            if item is None:
                continue
            with guard:
                if item in in_use:
                    clashes.append(item)
                in_use.add(item)
            with guard:
                in_use.discard(item)
            pool.give(item)

    group = [threading.Thread(target=work) for _ in range(threads)]
    for thread in group:
        thread.start()
    for thread in group:
        thread.join(timeout=30)
        assert not thread.is_alive(), "a thread hangs"
    return clashes


pool = Pool(3)
print(stress(pool), len({pool.take() for _ in range(3)}))
```

Output:
```text
[] 3
```

Notice the details. A barrier makes the threads start together. The `join` has a time limit, so a deadlock fails the test and does not block the whole build. After the run, the pool must again have exactly its three items.

To provoke more orders, use more threads than cores, and short random pauses at interesting places. In Python, `sys.setswitchinterval(1e-6)` makes the interpreter switch threads much more often.

### Third: force the bad order

If you know which order is dangerous, do not wait for luck. Use events or barriers to create it, as in the lesson about races. Such a test is deterministic, fast and a good documentation of a repaired bug. To allow this, the code needs a place to hook in, for example a function that is passed in and called between two steps.

### Fourth: tools that look for races

| Tool | Language | Finds |
|---|---|---|
| `go test -race` | Go | data races that happen during the run |
| ThreadSanitizer, `-fsanitize=thread` | C, C++ | data races, some lock order problems |
| jcstress | Java | surprising results under the memory model |
| Loom | Rust | explores possible orders of a small test |
| Miri | Rust | data races in unsafe code, and more |

A race detector records memory accesses and the "happens before" relation. It reports a race even if the result was right this time. But it sees only code that **ran**. So combine it with stress tests, and run it in CI. It makes programs several times slower, so it is not for production in general.

**Model checking** tries all orders of a small program systematically. Loom does this for Rust code. TLA+ and similar languages do it for a description of an algorithm, before any code exists. That is worth it for things like a protocol between servers.

### Never sleep in a test

`time.sleep(1); assert finished` is either too short on a busy build machine or wastes time. Wait for the event itself, with a limit:

```python
import threading

finished = threading.Event()
threading.Thread(target=finished.set).start()
print("finished:", finished.wait(timeout=5))
```

Output:
```text
finished: True
```

This takes microseconds normally, and five seconds only if something is broken. For code with timers, pass in a clock that the test controls.

### Tests that fail sometimes

A test that fails once in fifty runs is called flaky, and teams tend to press "run again". For concurrent code, this is often a real bug that shows itself. Run the test a thousand times in a loop with the race detector, find the order, and write a test that forces it.

### Exercise

You get this test: `for t in threads: t.start()`, `time.sleep(0.5)`, `assert counter.value == 4000`. Name three weaknesses and improve it.

### Solution

The sleep may be too short on a slow machine, and it wastes time on a fast one. The threads may run one after the other, because each is done before the next starts, so a race is never provoked. And an exception in a thread is not noticed. Use a barrier for the start, `join` with a time limit in place of the sleep, collect exceptions in a list or use a pool whose futures raise them, and then check the value and that no error was collected.

### Key points

- Keep decisions in pure functions and test them without threads.
- Stress tests check invariants with many threads that start together, and every wait has a limit.
- Force a known bad order with events to get a deterministic test.
- Race detectors find races only in code that ran, so combine them with stress tests.
- Never use sleep to wait for a result.

### Questions

Question: How do you test a class that must be thread-safe?
Answer: I test its logic with one thread first. Then I run many threads that start together, call it many times, and check invariants such as "nothing lost, nothing twice". I run this with a race detector where the language has one, and add deterministic tests for known dangerous orders.

Question: What can a race detector not do?
Answer: It sees only accesses that really happened in this run, so untested paths stay unknown. It finds data races but not logical race conditions, such as two separately locked steps. A clean run is therefore good evidence and not a proof.

Question: A test for a queue fails about once in a hundred runs. What do you do?
Answer: I treat it as a real bug. I repeat it many times under load and with a race detector, and look at the failing order, helped by logs or a dump on timeout. Then I write a test that forces this order, repair the code, and repeat the loop.

## Find concurrency problems in a running system
A service hangs, gets slow under load or shows a wrong number once a week. You cannot step through it with a debugger, because stopping it changes the timing. This lesson shows what to collect and how to read it.

### Start with two numbers

Look at the use of the processor and at the progress of the work.

| Processor | Progress | Suspects |
|---|---|---|
| near zero | none | deadlock, waiting for something without a timeout |
| high | none | livelock, endless loop, spinning |
| low | slow | contention, pool or connections exhausted, slow partner |
| high | slow | too much calculation, too many threads, garbage collection |

This table alone often halves the possibilities.

### Thread dumps

A **thread dump** lists every thread with its state and its calls. Take **three**, some seconds apart. A thread that stands at the same line in all three is stuck. Take them **before** you restart the service. After that, the evidence is gone.

```bash
jcmd <pid> Thread.print > dump1.txt        # Java
py-spy dump --pid <pid>                    # Python, a separate tool
kill -QUIT <pid>                           # Go, prints and ends the program
curl localhost:6060/debug/pprof/goroutine?debug=2   # Go with pprof
```

In a Java dump, a waiting thread looks like this:

```text
"order-worker-3" #41 BLOCKED
   at shop.Stock.reserve(Stock.java:58)
   - waiting to lock <0x000000071ab> (a shop.Stock)
   at shop.Orders.place(Orders.java:102)
   - locked <0x000000071ff> (a shop.Orders)

"stock-sync-1" #44 BLOCKED
   at shop.Orders.update(Orders.java:77)
   - waiting to lock <0x000000071ff> (a shop.Orders)
   - locked <0x000000071ab> (a shop.Stock)
```

Read it like a detective. The worker holds `...1ff` and wants `...1ab`. The sync thread holds `...1ab` and wants `...1ff`. That is a circle. With many threads, count first: if 190 of 200 stand at the same line, look at who holds the thing they want, or at the network call they are all in.

Give your threads and pools **names**. "order-worker-3" helps, and "pool-7-thread-12" does not.

You can also let a Python program write its own dump:

```python
import faulthandler
import signal

faulthandler.register(signal.SIGUSR1)            # on request
faulthandler.dump_traceback_later(60, exit=True) # if a job takes too long
```

### Waiting costs that nobody sees

If the program is slow but the processor is idle, threads are waiting. A normal profiler shows only running code. Use one that shows waiting: Java Flight Recorder lists the locks with the longest waits, and Go has block and mutex profiles. Often the answer is a surprise, such as a logging library with one global lock.

### Measure before the trouble

Some numbers should be on a dashboard for every pool, queue and lock-like resource:

- **in use and maximum**: are all 20 connections busy?
- **waiting**: how many tasks stand in line, and how old is the oldest?
- **time to get one**: how long does a request wait for a connection, separate from the query itself?
- **rejected and timed out**

An average of the waiting time hides the problem. Look at the 95th and 99th percentile.

```python
def percentile(values, percent):
    ordered = sorted(values)
    position = max(0, -(-len(ordered) * percent // 100) - 1)
    return ordered[position]


waits = [2] * 95 + [900] * 5
print(sum(waits) / len(waits), percentile(waits, 50), percentile(waits, 99))
```

Output:
```text
46.9 2 900
```

The average of 47 milliseconds describes nobody: most wait 2, and some wait 900.

### Wrong results

For a number that is sometimes wrong, there is no dump. Work in this order:

1. List all places that change the data, also other services, scheduled jobs and people with a database tool.
2. For each, write down the steps, and mark where another one could come in between. Look for "read, change, save".
3. Add log lines with the **id of the request**, the old and the new value, and a version number. Then you can see two writers that started from the same old value.
4. Repeat it in a test by putting a pause at the suspicious place.

> Extra logging changes the timing and can hide the bug. Collect events in memory and write them out only when something is wrong.

### Exercise

A service has a pool of 10 database connections. At noon it gets very slow. Processor use is 5 percent. Of 100 request threads, 90 wait in `getConnection`, and 10 are in a call to an email server, inside a transaction. What has happened, and what do you change?

### Solution

The 10 threads hold all connections while they wait for the slow email server. All others wait for a connection. The database itself is idle. Send the email **after** the transaction, best through a queue, so that no connection is held during a network call. Add a timeout to the email call and to `getConnection`, so that the next problem of this kind shows as clear errors and not as a standstill. Making the pool larger would only delay the same result.

### Key points

- Compare processor use and progress to tell deadlock, livelock and contention apart.
- Take several thread dumps before a restart, and look for threads that stay at one line.
- Follow who holds what and who waits for it.
- Name your threads, and watch the use, the waiting time and the rejections of every pool and queue.
- Never hold a connection or a lock during a call to another service.

### Questions

Question: How do you recognize a deadlock in a thread dump?
Answer: Several threads are blocked, and each waits for a lock that another one of them holds, so the waiting forms a circle. In several dumps taken seconds apart they stand at the same lines. Java's tools even report such a cycle directly.

Question: A service is slow, but the processor is almost idle. Where do you look?
Answer: At waiting. I take thread dumps and see where most threads stand: a lock, a connection pool, a call to a slow partner. I check the metrics of pools and queues and use a profiler that shows blocked time. A larger machine would not help.

Question: Why take several thread dumps and not one?
Answer: One dump is a single moment, and a thread at a lock may just be passing by. If the same thread is at the same line in several dumps over some seconds, it is really stuck or that place is a bottleneck.

## Divide work and know the limits of scaling
You have a large calculation and 16 cores. How much faster can it get? The answer is usually "less than 16 times", and there are laws that say how much less.

### Divide the data

The simplest form of parallel work gives each worker a part of the data and combines the results. This is **data parallelism**. In Python, calculation needs processes:

```python
from concurrent.futures import ProcessPoolExecutor


def count_primes(limits):
    low, high = limits
    return sum(
        n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))
        for n in range(low, high)
    )


if __name__ == "__main__":
    parts = [(start, start + 2500) for start in range(0, 10_000, 2500)]
    with ProcessPoolExecutor(max_workers=2) as pool:
        print(sum(pool.map(count_primes, parts)))
```

Output:
```text
1229
```

Between processes, arguments and results are copied. Send a file name or a range, not a gigabyte of data. The line `if __name__ == "__main__"` is needed, because on many systems the new processes load this file again.

**How large should the parts be?** The four parts above are not equal work: larger numbers take longer to test. If one worker gets all the heavy parts, the others stand idle at the end. Many small parts balance better, but each costs overhead. A few parts per worker, such as 4 to 10, is a good start.

**Fork and join** divides a problem again and again until the parts are small, as in merge sort. Good pools for this use **work stealing**: each worker has its own list of tasks, and an idle one takes tasks from the others. Java's `ForkJoinPool`, which also runs parallel streams, and Rust's rayon work like that.

### Amdahl's law

Some part of a program cannot be divided: reading the input, combining the results, a section under a lock. If a share `s` of the time is sequential, then with `n` workers the speedup is at most

```text
speedup = 1 / (s + (1 - s) / n)
```

```python
def speedup(sequential, workers):
    return 1 / (sequential + (1 - sequential) / workers)


for share in (0.0, 0.05, 0.25):
    row = [round(speedup(share, n), 1) for n in (2, 8, 64, 1000)]
    print(f"{share:.0%}", row)
```

Output:
```text
0% [2.0, 8.0, 64.0, 1000.0]
5% [1.9, 5.9, 15.4, 19.6]
25% [1.6, 2.9, 3.8, 4.0]
```

With only 5 percent sequential work, a thousand workers cannot make the program more than 20 times faster. So before you add workers, shrink the sequential part. That includes locks: a section under one common lock is sequential.

There is a more hopeful view, **Gustafson's law**. With more machines, people usually do not solve the same problem faster. They solve a **larger** one in the same time, and then the sequential part matters less.

### When more makes it slower

In practice, speed does not only level off. It can fall. Workers must talk to each other, and with `n` workers there are up to `n * (n - 1) / 2` pairs. More threads also compete for memory, caches and locks. So measure with 1, 2, 4, 8 and 16 workers and draw the line. You choose the point before it bends.

**Efficiency** is the speedup divided by the number of workers. A speedup of 6 on 8 cores is an efficiency of 75 percent.

### Little's law

This one is about systems that serve requests. In a stable system:

```text
tasks in the system = arrivals per second * seconds that each one stays
```

It holds for any order and any distribution. If 200 requests arrive per second and each takes 0.5 seconds, then 100 are in progress on average. With one thread per request, you need at least 100 threads. Turned around: with 20 database connections and 10 milliseconds per query, the most you can get is 2,000 queries per second.

```python
def in_progress(per_second, seconds):
    return per_second * seconds


def highest_rate(slots, seconds):
    return slots / seconds


print(in_progress(200, 0.5), round(highest_rate(20, 0.01)))
```

Output:
```text
100.0 2000
```

### Waiting explodes near the limit

If a worker is busy 50 percent of the time, a new task often finds it free. At 95 percent, it almost never does. For random arrivals, varying work and one worker, a common estimate for the average time in the system is the service time divided by the free share:

```python
for busy in (0.5, 0.8, 0.9, 0.95, 0.99):
    print(f"{busy:.0%} busy: {round(10 / (1 - busy))} ms")
```

Output:
```text
50% busy: 20 ms
80% busy: 50 ms
90% busy: 100 ms
95% busy: 200 ms
99% busy: 1000 ms
```

The work itself takes 10 milliseconds each time. So plan for 60 to 80 percent load where quick answers count, and not for 100. This also explains why a service that was fine yesterday collapses with only 10 percent more traffic.

### Exercise

A report takes 100 seconds: 10 to load data, 80 to calculate, 10 to write the result. A manager wants it in 15 seconds and offers a machine with 64 cores. Is that enough? What do you suggest?

### Solution

Only the 80 seconds can be divided. Even with endless cores, 20 seconds remain. With 64 cores it is 20 + 80 / 64, about 21 seconds. The goal needs work on the sequential part: load only the needed columns, load while the calculation has already started, or write in parallel parts. If loading and writing fall to 5 seconds each, then 8 cores with 10 seconds for the calculation give 20, and 32 cores give 12.5.

### Key points

- Divide data into several parts per worker, balance them, and combine at the end.
- Amdahl's law: the sequential share limits the speedup, however many workers you add.
- More workers can make a program slower through communication and contention, so measure.
- Little's law connects arrival rate, time in the system and the number in progress.
- Waiting times grow sharply when the load gets near 100 percent.

### Questions

Question: What does Amdahl's law say, and what follows from it in practice?
Answer: The speedup is limited by the part that cannot run in parallel. With 10 percent sequential work, it can never exceed 10. So shorten the sequential part, including time under common locks, before buying more cores.

Question: A service gets 300 requests per second, and each takes 200 milliseconds. How many are in progress?
Answer: By Little's law, 300 times 0.2, so 60 on average. The number of threads or connections must allow at least that, with some reserve for peaks. If the time doubles because of a slow partner, the number doubles too.

Question: Why does latency rise so strongly at 95 percent load?
Answer: Requests arrive irregularly. With little free capacity, each short peak creates a line that takes long to clear. The average time in the system grows roughly with one divided by the free share, so from 90 to 95 percent it doubles.

Question: Your program is faster with 8 threads than with 32. Name possible reasons.
Answer: There are fewer than 32 cores, so threads take turns. A common lock or a shared cache line creates contention. The memory bandwidth is used up. Or the parts became so small that starting and combining costs more than the work.

## Concurrency in the database
Most applications keep their important data in a database, and many servers use it at the same time. A lock in your program does not help there, because the other server does not know it. The database has its own tools.

### The same race again

Two requests read the stock, both see 1, both sell:

```sql
CREATE TABLE products (id INTEGER PRIMARY KEY, stock INTEGER, version INTEGER);
INSERT INTO products VALUES (1, 1, 7);

-- request A and request B both read:
SELECT stock FROM products WHERE id = 1;
-- both calculate 1 - 1 in the program and write the result:
UPDATE products SET stock = 0 WHERE id = 1;
UPDATE products SET stock = 0 WHERE id = 1;
SELECT stock FROM products WHERE id = 1;
```

Output:
```text
stock
1
stock
0
```

Two products are sold, and the table says that one was there. "Read in the database, calculate in the program, write back" is the most frequent concurrency bug in web applications.

### Way 1: one statement

Let the database check and change in one step. A single `UPDATE` locks the row while it works:

```sql
CREATE TABLE products (id INTEGER PRIMARY KEY, stock INTEGER);
INSERT INTO products VALUES (1, 1);

UPDATE products SET stock = stock - 1 WHERE id = 1 AND stock > 0;
SELECT changes() AS changed;
UPDATE products SET stock = stock - 1 WHERE id = 1 AND stock > 0;
SELECT changes() AS changed;
```

Output:
```text
changed
1
changed
0
```

The number of changed rows tells you whether you got the product. (`changes()` is the SQLite function. Drivers for all databases return this number.) If the statement is enough, this is the best way.

A **unique constraint** is the same idea for inserting: do not check whether a name is free, just insert it and handle the error if it is taken.

### Way 2: pessimistic lock

If you need several steps between reading and writing, lock the row when you read it. In PostgreSQL, MySQL and Oracle:

```sql
BEGIN;
SELECT stock FROM products WHERE id = 1 FOR UPDATE;
-- other transactions that want this row wait here
UPDATE products SET stock = 0 WHERE id = 1;
COMMIT;
```

The lock ends with the transaction. Keep it short, and never wait for a user or a network call inside. Lock several rows in a fixed order, for example by id. Otherwise two transactions can deadlock. The database then cancels one of them, and your program must repeat it.

`FOR UPDATE SKIP LOCKED` skips rows that others have locked. With it, a table can serve as a job queue: each worker takes a different row.

### Way 3: optimistic lock

A user opens a form, edits for five minutes and saves. You cannot hold a lock that long. Give each row a **version** and check it when writing:

```sql
CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT, version INTEGER);
INSERT INTO notes VALUES (1, 'draft', 7);

-- A and B both loaded version 7
UPDATE notes SET body = 'text of A', version = 8
WHERE id = 1 AND version = 7;
SELECT changes() AS a_changed;
UPDATE notes SET body = 'text of B', version = 8
WHERE id = 1 AND version = 7;
SELECT changes() AS b_changed;
SELECT body, version FROM notes;
```

Output:
```text
a_changed
1
b_changed
0
body | version
text of A | 8
```

B changed no row, so B knows that somebody was faster. The program loads the new state and shows it, or repeats the calculation. This is compare and swap in a table. Web APIs do the same with an `ETag` and the header `If-Match`.

| Point | Optimistic | Pessimistic |
|---|---|---|
| assumes | conflicts are rare | conflicts are likely |
| cost | repeat after a conflict | others wait |
| suits | forms, long steps, few conflicts | short transactions on hot rows |

### Isolation levels

A **transaction** groups statements: all or nothing. How much it sees of others at the same time depends on the isolation level:

| Level | Prevents | Still possible |
|---|---|---|
| read uncommitted | nothing | dirty reads: data that is later taken back |
| read committed | dirty reads | the same query gives different rows |
| repeatable read | changes to rows already read | in the SQL standard, new rows appear |
| serializable | everything, as if one after the other | errors that ask you to repeat |

Many databases use read committed by default, and MySQL's InnoDB uses repeatable read. Neither of these defaults stops the lost update of the first example, where the program calculates the value itself. The exact behavior of each level differs between products, so read the documentation of yours.

A subtle case is **write skew**. Two doctors are on duty, and at least one must stay. Both ask at the same moment "is somebody else on duty?", both see yes, and both sign off. They changed different rows, so row locks do not conflict. Only serializable, or a lock on something that both share, prevents it.

At the serializable level, a transaction can fail with a "could not serialize" error. That is normal. Repeat the **whole** transaction a few times, with a short random pause.

### Exercise

Write the statements for "transfer 30 from account 1 to account 2, only if the money is there", without a race, and say what the program checks.

### Solution

```sql
CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER);
INSERT INTO accounts VALUES (1, 100), (2, 50);

BEGIN;
UPDATE accounts SET balance = balance - 30 WHERE id = 1 AND balance >= 30;
SELECT changes() AS paid;
UPDATE accounts SET balance = balance + 30 WHERE id = 2;
COMMIT;
SELECT id, balance FROM accounts ORDER BY id;
```

Output:
```text
paid
1
id | balance
1 | 70
2 | 80
```

After the first update, the program checks the number of changed rows. If it is 0, it rolls back and reports missing money. Two transfers in opposite directions could deadlock, so change the row with the lower id first, or be ready to repeat.

### Key points

- Locks in your program do not protect data that several servers change.
- Prefer a single conditional `UPDATE` and check the number of changed rows.
- `SELECT ... FOR UPDATE` locks rows until the end of the transaction.
- A version column detects conflicts without holding a lock.
- Know the default isolation level, and be ready to repeat a transaction after a deadlock or serialization error.

### Questions

Question: Two users buy the last item at the same time. How do you prevent overselling?
Answer: With one statement such as UPDATE products SET stock = stock - 1 WHERE id = 1 AND stock > 0, and a check that one row was changed. The database runs the check and the change as one step for this row, so only one buyer succeeds.

Question: What is the difference between optimistic and pessimistic locking?
Answer: Pessimistic locking blocks others from the moment of reading, for example with SELECT FOR UPDATE. Optimistic locking holds nothing and checks a version when writing, and repeats after a conflict. Optimistic fits rare conflicts and long user actions, pessimistic fits short transactions on busy rows.

Question: What is write skew?
Answer: Two transactions read the same data, each makes a decision based on it, and they write different rows. Each alone is fine, but together they break a rule, such as "at least one doctor on duty". Row locks and snapshot isolation do not prevent it. Serializable isolation does.

Question: Your transaction fails with a deadlock error from the database. Is that a bug?
Answer: It can happen in a correct program, so the code should repeat the whole transaction. If it happens often, transactions probably change rows in different orders or are too long. Then I would fix the order and shorten them.

## Distributed locks, leases and idempotency
A nightly job sends invoices. The service runs on three servers for safety, so three jobs start. Only one may send. A mutex reaches only as far as one process. You need something that all servers can see: a **distributed lock**, usually in a database, in Redis, etcd or ZooKeeper.

### A lock that can expire

If a server takes the lock and then crashes, nobody releases it. So a distributed lock is a **lease**: it holds for a limited time and must be renewed. Here is the idea with a table:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE leases (name TEXT PRIMARY KEY, owner TEXT, until INT)")


def acquire(name, owner, now, seconds):
    changed = db.execute(
        "INSERT INTO leases VALUES (?1, ?2, ?3) "
        "ON CONFLICT(name) DO UPDATE SET owner = ?2, until = ?3 "
        "WHERE leases.until <= ?4 OR leases.owner = ?2",
        (name, owner, now + seconds, now),
    ).rowcount
    return changed == 1


def release(name, owner):
    db.execute("DELETE FROM leases WHERE name=? AND owner=?", (name, owner))


print(acquire("invoices", "server-1", now=0, seconds=30))
print(acquire("invoices", "server-2", now=10, seconds=30))
print(acquire("invoices", "server-1", now=20, seconds=30))
print(acquire("invoices", "server-2", now=60, seconds=30))
```

Output:
```text
True
False
True
True
```

The third call renews the own lease. At second 60, it has expired, and the second server takes over. Three details matter:

- Taking it is **one statement**, not "look, then insert".
- `release` checks the owner. Otherwise a late server would delete the lock of another one.
- In a real system, use the clock of the database and not those of the servers, which may differ.

### The lease that ends too early

A lease has a hole that no choice of time closes:

1. Server 1 takes the lease for 30 seconds.
2. Server 1 is paused for 40 seconds. The reason may be a garbage collection, a busy machine or a frozen virtual machine.
3. The lease expires. Server 2 takes it and works.
4. Server 1 wakes up. It believes that it still has the lease, and writes.

Checking "do I still have the lease?" right before writing does not help, because the pause can come after the check.

### Fencing tokens

The solution is that the **target** refuses late writers. With each lease, you get a number that always grows. The writer sends it along, and the storage remembers the highest one it has seen:

```python
class Storage:
    def __init__(self):
        self.highest, self.content = 0, None

    def write(self, token, content):
        if token < self.highest:
            return f"refused: {token} is older than {self.highest}"
        self.highest, self.content = token, content
        return "written"


storage = Storage()
print(storage.write(34, "server 2 was here"))
print(storage.write(33, "server 1 is late"))
print(storage.content)
```

Output:
```text
written
refused: 33 is older than 34
server 2 was here
```

Such a number is called a **fencing token**. In a database, a version column does the same. If the target can check nothing, for example an email service, a lock can only make double work rare, and never impossible.

### Ask first whether you need the lock

What do you want the lock for?

- **Efficiency**: to avoid doing the same work twice. If it happens once in a while, nobody is hurt. A simple lease is enough.
- **Correctness**: doing it twice would be wrong. Then do not rely on the lock alone. Use fencing, a unique constraint or a transaction.

Often another design needs no lock:

- One row per job, and each worker claims a row with `FOR UPDATE SKIP LOCKED` or a conditional update.
- A queue that gives each message to one consumer.
- Work divided by key, so that each server is responsible for its own part.

### Idempotency: make twice harmless

In a distributed system, a message can always arrive twice: the answer gets lost, and the sender repeats. "Exactly once" delivery over a network cannot be guaranteed in general. What you can have is "at least once" delivery together with a handler that notices repetitions. An operation is **idempotent** if doing it several times has the effect of doing it once.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE done (key TEXT PRIMARY KEY);
CREATE TABLE account (id INTEGER PRIMARY KEY, balance INTEGER);
INSERT INTO account VALUES (1, 100);
""")


def handle(message):
    try:
        with db:  # one transaction for both statements
            db.execute("INSERT INTO done VALUES (?)", (message["key"],))
            db.execute(
                "UPDATE account SET balance = balance + ? WHERE id = 1",
                (message["amount"],),
            )
        return "applied"
    except sqlite3.IntegrityError:
        return "seen before"


deposit = {"key": "msg-81", "amount": 20}
print(handle(deposit), handle(deposit))
print(db.execute("SELECT balance FROM account").fetchone()[0])
```

Output:
```text
applied seen before
120
```

The key and the change are in **one transaction**. If they were separate, a crash between them would lose the change or apply it twice. Setting a value ("status is paid") is idempotent by nature. Adding is not.

### Leader election

Sometimes one server should have a role for a longer time, for example to plan jobs. The servers compete for a lease, and the winner renews it. etcd, ZooKeeper and Consul are built for this: they agree among several machines by majority, so the lock survives the failure of one of them. The rules stay the same: a leader can be paused and not know that it was replaced, so its orders should carry the number of its term.

### Exercise

The invoice job from the beginning: three servers, each customer must get exactly one invoice per month. Design it without relying on a perfect lock.

### Solution

Create a table with one row per customer and month, with a unique constraint on both columns. All three servers may run "insert the missing rows", because the constraint prevents doubles. Workers claim a row with a conditional update from "open" to "sending" with a time limit, and send. The mail call gets an idempotency key made of customer and month, if the mail service supports it. Afterwards the row is marked "sent". If a worker dies, its claim expires and another takes over. A double mail is then possible only if the crash comes exactly between sending and marking, and the key at the mail service covers that too.

### Key points

- A distributed lock must expire, so it is a lease, and it is taken in one atomic step.
- A paused holder may act after its lease has ended. Only a check at the target, such as a fencing token, is safe.
- Use locks for efficiency, and constraints, transactions or fencing for correctness.
- Messages can arrive twice, so make handlers idempotent and store the key in the same transaction.
- Many jobs need no lock if work is claimed row by row or divided by key.

### Questions

Question: Why does a distributed lock need an expiry time, and which new problem does this create?
Answer: Without it, a crashed holder would block everybody forever. With it, a holder that is only slow or paused can lose the lock without noticing and still write. So two servers may act at the same time, and the target must be able to refuse the old one.

Question: What is a fencing token?
Answer: A number that grows each time the lock is given out. The holder sends it with every write, and the storage refuses writes with a lower number than it has already seen. So a late holder cannot overwrite the work of the new one.

Question: Can you guarantee that a message is processed exactly once?
Answer: Delivery exactly once cannot be guaranteed in general, because the sender cannot know whether a lost answer means a lost message. The practical way is at-least-once delivery with an idempotent handler: store the message key in the same transaction as the effect, and skip known keys.

Question: Three instances of a service run the same scheduled job. How do you make sure that it runs once?
Answer: Take a lease in the shared database or use a scheduler that elects one runner. That avoids most double runs. For correctness I also make the work repeatable, for example with a unique row per run or per item, because a lease alone can fail when its holder is paused.
