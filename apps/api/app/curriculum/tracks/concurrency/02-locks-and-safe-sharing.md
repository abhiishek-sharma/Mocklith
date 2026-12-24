---
title: Locks and safe sharing
level: basic
---

## A mutex guards shared data
You have seen how two threads lose an update. The most common cure is a **mutex**, short for mutual exclusion, also simply called a **lock**. Only one thread at a time can hold it. Others that want it must wait. The code between taking and releasing the lock is the **critical section**.

```python
import threading

stock = 100
sold = 0
lock = threading.Lock()


def sell(times):
    global stock, sold
    for _ in range(times):
        with lock:
            if stock > 0:
                stock -= 1
                sold += 1


threads = [threading.Thread(target=sell, args=(40,)) for _ in range(4)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(stock, sold)
```

Output:
```text
0 100
```

Four threads tried to sell 160 items, and exactly 100 were sold. The check and both changes are inside one critical section, so no other thread can come between them.

### The same in Java and Go

In Java, every object has a built-in lock. `synchronized` takes it at the start and releases it at the end of the block, also when an exception is thrown.

```java
public class Main {
    static class Counter {
        private int value = 0;

        synchronized void add() {
            value++;
        }

        synchronized int value() {
            return value;
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Counter counter = new Counter();
        Runnable work = () -> {
            for (int i = 0; i < 10_000; i++) counter.add();
        };
        Thread a = new Thread(work), b = new Thread(work);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println(counter.value());
    }
}
```

Output:
```text
20000
```

```go
package main

import (
	"fmt"
	"sync"
)

type Counter struct {
	mu    sync.Mutex
	value int
}

func (c *Counter) Add() {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.value++
}

func main() {
	var counter Counter
	var wg sync.WaitGroup
	for range 1000 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			counter.Add()
		}()
	}
	wg.Wait()
	fmt.Println(counter.value)
}
```

Output:
```text
1000
```

Go's `defer` runs the unlock when the function ends, whatever happens.

### Rules for using a lock

1. **Every access uses the same lock**, reading included. A reader without the lock can see half-finished changes. If one place forgets it, the protection is gone.
2. **Always release it.** Use the form of your language that cannot forget: `with`, `synchronized`, `defer`, `try`/`finally`, a guard object in C++ and Rust.
3. **Write down what it protects.** A lock does not know which data belongs to it. Keep the lock and its data together in one class, both private, and add a comment such as "mu guards value".
4. **Hold it for a short time.** Do not call a network, read a file or run unknown code while you hold it.

### What a lock really promises

It promises two things. First, only one thread is inside at a time. Second, when you take the lock, you see everything that the previous holder wrote before releasing it. The second promise is called **visibility**. Without it, a thread might work with an old copy of a value from a processor cache. A later chapter explains this in depth. It is the reason why reading without the lock is wrong, even for a single number.

### Lock the data, not the code

A lock that is created inside the function protects nothing, because each call has its own:

```python
def add():
    lock = threading.Lock()     # wrong: a new lock for every call
    with lock:
        total["count"] += 1
```

The same mistake in Java is `synchronized (new Object())`, or two instances of a class that change one `static` field while each locks itself. Everyone who touches the data must use the **same** lock object.

### Two kinds of waiting

When a lock is taken, a waiting thread normally goes to sleep, and the operating system wakes it later. That costs some microseconds. A **spin lock** asks again and again in a loop. It wastes processor time, but it is faster if the lock is free again within a tiny moment. Modern mutexes combine both: they spin briefly and then sleep. Do not write your own.

### Exercise

A class `Account` has `deposit(amount)`, which locks, and `balance()`, which returns `self._balance` without a lock. Another method, `deposit_twice(amount)`, calls `deposit` two times. A colleague says that everything is safe. Name two problems.

### Solution

First, `balance()` reads without the lock. In most languages this is a data race and may return an old value. Second, `deposit_twice` is not one step. Between its two calls, another thread can see the balance with only one of the two deposits, or change it. If that must not be visible, the lock has to cover both changes, in one critical section. Whether it matters is a question about the meaning of the method, not about the lock.

### Key points

- A mutex lets one thread at a time into a critical section.
- Every read and write of the shared data must use the same lock.
- Use the form that always releases, such as `with`, `synchronized` or `defer`.
- Keep the lock next to the data that it protects, and hold it for a short time.
- Taking a lock also makes the previous holder's changes visible.

### Questions

Question: A program locks every write to a shared map but reads it without the lock. Is that safe?
Answer: No. A read can happen in the middle of a write and see half-changed data, and in some languages the program can crash. It may also see old values. Reads need the same lock, or a read lock that works together with it.

Question: Which two guarantees does a mutex give?
Answer: Mutual exclusion, so only one thread is in the critical section. And visibility: a thread that takes the lock sees all changes made by the threads that held it before. Both are needed for correct shared data.

Question: What is a critical section, and why should it be short?
Answer: It is the code that runs while a lock is held. All other threads that need the lock wait during this time, so long sections turn a parallel program into a sequential one. Prepare data before taking the lock and do slow work after releasing it.

Question: What is the difference between a spin lock and a normal mutex?
Answer: A spin lock keeps checking in a loop until the lock is free, which burns processor time but reacts at once. A normal mutex puts the thread to sleep. Spinning pays off only when the wait is shorter than going to sleep and waking up.

## What a lock should cover
Putting a lock around single lines is easy. The harder question is which steps belong together, and how much one lock should protect. If it covers too little, the program is wrong. If it covers too much, it is slow.

### Find the invariant

An **invariant** is a statement about the data that must be true whenever nobody is changing it. For a transfer between accounts: the sum of all balances stays the same. For a list with a separate length field: the length matches the list. While you change the data, the statement is false for a moment. The lock must cover the **whole** time from true to true again.

```python
import threading


class Bank:
    def __init__(self, balances):
        self._lock = threading.Lock()
        self._balances = dict(balances)

    def transfer(self, source, target, amount):
        with self._lock:
            if self._balances[source] < amount:
                return False
            self._balances[source] -= amount
            self._balances[target] += amount
            return True

    def total(self):
        with self._lock:
            return sum(self._balances.values())


bank = Bank({"ada": 100, "bo": 50})
jobs = [
    threading.Thread(target=bank.transfer, args=pair)
    for pair in [("ada", "bo", 5), ("bo", "ada", 3)] * 10
]
for job in jobs:
    job.start()
for job in jobs:
    job.join()
print(bank.total())
```

Output:
```text
150
```

If the lock were released between the two changes, `total` could see money that has left one account and has not arrived at the other.

### Thread-safe parts do not make a safe whole

Many libraries offer collections where each single operation is safe. People then believe that their code is safe too. But two safe steps in a row are still two steps:

```java
import java.util.concurrent.ConcurrentHashMap;

public class Main {
    static final ConcurrentHashMap<String, Integer> votes =
        new ConcurrentHashMap<>();

    static void unsafeVote(String name) {
        Integer old = votes.get(name);          // step 1
        votes.put(name, old == null ? 1 : old + 1); // step 2
    }

    static void safeVote(String name) {
        votes.merge(name, 1, Integer::sum);     // one step
    }

    public static void main(String[] args) throws InterruptedException {
        Thread[] threads = new Thread[4];
        for (int t = 0; t < threads.length; t++) {
            threads[t] = new Thread(() -> {
                for (int i = 0; i < 1000; i++) safeVote("lin");
            });
            threads[t].start();
        }
        for (Thread thread : threads) thread.join();
        System.out.println(votes);
    }
}
```

Output:
```text
{lin=4000}
```

`unsafeVote` can lose votes between `get` and `put`. Concurrent collections offer combined operations for exactly this: `merge`, `computeIfAbsent`, `putIfAbsent`, `replace` with an expected old value. Use them and not your own pair of calls.

### One big lock or many small ones

A **coarse** lock protects much data, for example a whole cache. It is simple and hard to get wrong. When many threads need it at the same time, they stand in line. This is **contention**.

**Fine-grained** locks protect small parts. A common middle way is **striping**: divide the data into, say, 16 parts by the hash of the key, each with its own lock. Threads that work on different parts do not disturb each other.

```python
import threading


class StripedCounter:
    def __init__(self, stripes=16):
        self._parts = [(threading.Lock(), {}) for _ in range(stripes)]

    def _part(self, key):
        return self._parts[sum(key.encode()) % len(self._parts)]

    def add(self, key):
        lock, counts = self._part(key)
        with lock:
            counts[key] = counts.get(key, 0) + 1

    def get(self, key):
        lock, counts = self._part(key)
        with lock:
            return counts.get(key, 0)


counter = StripedCounter()
for word in ["tea", "rice", "tea"]:
    counter.add(word)
print(counter.get("tea"), counter.get("rice"))
```

Output:
```text
2 1
```

The price: an operation over **all** keys, such as a total, must take all locks, or accept a result that mixes different moments. And with several locks, a deadlock becomes possible, which has its own lesson.

Start with one lock. Measure. Divide it only when it is really the bottleneck.

### Make sections shorter first

Before you add more locks, move work out of the section:

```python
def refresh(self, key):
    value = self.load_from_network(key)   # slow, without the lock
    with self._lock:
        self._items[key] = value          # quick
```

Now two threads may load the same key at the same time. If that is too expensive, remember that a load is in progress and let the others wait for its result. You will build this in a later chapter.

### Do not call out while holding a lock

A callback, an event handler or an overridden method is unknown code. It may take long, or it may try to take another lock, or the same one. Copy what you need, release the lock, and then call.

### Reentrant locks

What happens if a thread takes a lock that it already holds, for example because one locked method calls another? With a **reentrant** lock, it simply goes on, and a counter remembers how often it must release. Java's `synchronized` and `ReentrantLock` are like this, and Python has `RLock`. With `threading.Lock`, Go's `sync.Mutex` and Rust's `Mutex`, the thread waits for itself forever or fails.

A clean way without reentrancy: public methods take the lock, and private helpers with a name such as `_add_locked` expect that it is already held.

### Exercise

A cache has the methods `has(key)`, `get(key)` and `put(key, value)`, each with the lock. A caller writes `if not cache.has(k): cache.put(k, load(k))`. What can go wrong, and what would you change in the class?

### Solution

Two threads can both see that the key is missing. Both load the value, which wastes time, and the second result replaces the first. If two callers must share one object, they now have different ones. The class should offer the combined step itself, for example `get_or_load(key, load)`. It checks, loads if needed and stores, as one operation from the caller's view. A class should offer the operations that its users need as a whole, not only small safe parts.

### Key points

- A lock must cover the time in which an invariant is broken.
- Several safe operations in a row are not one safe operation. Use combined ones such as `merge` or `computeIfAbsent`.
- Begin with one lock, and divide it only if measurements show contention.
- Do slow work and callbacks outside the lock.
- A reentrant lock can be taken again by the same thread, and many locks are not reentrant.

### Questions

Question: You replaced a HashMap by a ConcurrentHashMap, but counts are still wrong. Why?
Answer: Each single operation is safe, but get followed by put is two steps, and another thread can change the value in between. Use one atomic operation such as merge or compute.

Question: What is lock striping?
Answer: You split the data into parts, for example by the hash of the key, and give each part its own lock. Threads that touch different parts do not wait for each other. Operations over all data become harder, because they need all locks or accept an inexact snapshot.

Question: What does it mean that a lock is reentrant?
Answer: The thread that holds it may take it again without waiting for itself, and it must release it as often as it took it. This helps when one synchronized method calls another. With a lock that is not reentrant, the same code blocks forever.

Question: How do you decide how large a critical section must be?
Answer: I ask which invariant the data must keep. The section starts before the first change that breaks it and ends when it holds again, checks included. Everything else, such as loading, formatting or logging, stays outside.

## Read-write locks and concurrent collections
A table of settings is read thousands of times per second and changed once an hour. With a mutex, readers wait for each other, although reading at the same time would do no harm. A **read-write lock** has two modes. Any number of readers may hold it together, or exactly one writer.

```go
package main

import (
	"fmt"
	"sync"
)

type Settings struct {
	mu     sync.RWMutex
	values map[string]string
}

func (s *Settings) Get(key string) string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.values[key]
}

func (s *Settings) Set(key, value string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.values[key] = value
}

func main() {
	settings := &Settings{values: map[string]string{"theme": "dark"}}
	var wg sync.WaitGroup
	for range 100 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			settings.Get("theme")
		}()
	}
	settings.Set("theme", "light")
	wg.Wait()
	fmt.Println(settings.Get("theme"))
}
```

Output:
```text
light
```

| Held by others | A reader | A writer |
|---|---|---|
| nobody | enters | enters |
| readers | enters | waits |
| a writer | waits | waits |

Java has `ReentrantReadWriteLock`, C++ has `std::shared_mutex`, and Rust has `RwLock`. Python's standard library has none.

### When it helps, and when not

It helps if reads are much more frequent than writes **and** the read section takes some time. If a read only fetches one value, the bookkeeping of the read-write lock costs as much as the read, and all readers still change the same counter in memory. Then a plain mutex is as fast or faster. Measure.

Two traps:

- **Upgrading.** A thread holds the read lock, finds that it must change something, and asks for the write lock. The writer waits until all readers are gone, and one of these readers is the thread itself. It waits forever. Release the read lock first, take the write lock, and **check again**, because another thread may have done the work.
- **Starvation.** If readers come all the time, a writer may never get in. Many implementations therefore stop new readers when a writer waits. The price is that a reader who takes the read lock twice can block itself.

### Snapshot in place of a lock

For data that is read very often, there is something better: never change the object. Build a new one and exchange the pointer.

```python
import threading


class Settings:
    def __init__(self, values):
        self._write_lock = threading.Lock()
        self._current = dict(values)

    def snapshot(self):
        return self._current

    def set(self, key, value):
        with self._write_lock:
            changed = dict(self._current)
            changed[key] = value
            self._current = changed


settings = Settings({"theme": "dark", "lines": 40})
before = settings.snapshot()
settings.set("theme", "light")
print(before["theme"], settings.snapshot()["theme"])
```

Output:
```text
dark light
```

This is **copy on write**. A reader takes the pointer once and then works with a version that nobody changes. It needs no lock at all, and all values fit together, because they are from the same moment. Only writers use a lock, so that two of them do not lose each other's changes. In Java, the field must be `volatile`, and in Go an `atomic.Pointer`, so that readers see the new version. Each write copies the whole table, so this suits small data or rare writes.

### Collections that are ready to use

Languages with real parallel threads have collections that were built for them:

| Need | Java | Go | Python |
|---|---|---|---|
| map | `ConcurrentHashMap` | map with mutex, or `sync.Map` | dict with a lock |
| list with rare changes | `CopyOnWriteArrayList` | slice behind an atomic pointer | tuple, replaced as a whole |
| queue | `ArrayBlockingQueue`, `LinkedBlockingQueue` | channel | `queue.Queue` |
| sorted map | `ConcurrentSkipListMap` | with a lock | with a lock |
| counter under heavy load | `LongAdder` | `atomic.Int64` | with a lock |

`Collections.synchronizedMap` in Java puts one lock around every call of a normal map. Going through its entries still needs a lock around the whole loop. `ConcurrentHashMap` locks only small parts, and its iterators never fail when the map changes. They may or may not show changes made during the walk. This is called **weakly consistent**. `size()` is therefore only an estimate while others write.

In Go, a normal map that is written by two goroutines at once ends the program with "concurrent map writes". `sync.Map` is good only for special cases, such as keys that are written once and read often. A map with a mutex is the usual choice.

In Python, single operations on a `dict` or `list`, such as `d[k] = v` or `l.append(x)`, do not break the object. But everything with several steps needs a lock, and it is better style not to rely on the details of the interpreter.

### Exercise

Write a class `Registry` in Python with `add(name)`, `remove(name)` and `names()`. Calls to `names()` are very frequent and must not wait. A caller may go through the result while others add names.

### Solution

```python
import threading


class Registry:
    def __init__(self):
        self._lock = threading.Lock()
        self._names = ()

    def add(self, name):
        with self._lock:
            if name not in self._names:
                self._names = self._names + (name,)

    def remove(self, name):
        with self._lock:
            self._names = tuple(n for n in self._names if n != name)

    def names(self):
        return self._names


registry = Registry()
registry.add("ada")
registry.add("lin")
for name in registry.names():
    registry.remove(name)
print(registry.names())
```

Output:
```text
()
```

The loop goes through the old tuple, which never changes, so removing during the loop is no problem. With a list that is changed in place, the loop would skip entries.

### Key points

- A read-write lock allows many readers or one writer.
- It pays off only when reads are frequent and not tiny.
- Never upgrade from the read lock to the write lock while holding it.
- Copy on write gives readers a consistent snapshot without a lock, at the price of copying.
- Concurrent collections make single operations safe, and their iterators and sizes are only approximate during changes.

### Questions

Question: When is a read-write lock better than a mutex, and when is it not?
Answer: It is better when there are many readers, few writers and the reading takes noticeable time. For very short reads, its own bookkeeping costs more than it saves, so a mutex is as good or better. I would measure before changing.

Question: Why can upgrading a read lock to a write lock cause a deadlock?
Answer: The writer must wait until all readers have left. If the upgrading thread still holds its own read lock, it waits for itself, and two threads that upgrade wait for each other. Release the read lock, take the write lock and check the condition again.

Question: What is copy on write, and what is it good for?
Answer: A change builds a new version of the data and then replaces the reference in one step. Readers keep working with the old version and need no lock, and they always see a consistent state. It fits small, rarely changed data such as configuration or lists of listeners.

Question: What does "weakly consistent" mean for the iterator of a concurrent map?
Answer: The iterator does not fail when the map changes during the walk, and it shows each existing element at most once. Whether it shows changes made meanwhile is not defined. If you need an exact snapshot, take a copy under a lock.

## Share less: immutable data and confinement
A lock is a cure for a problem that you may not need to have. Two conditions must come together for a race: the data is **shared**, and it **changes**. Remove one of them, and no lock is needed. This often gives the simplest and fastest program.

### Immutable data

An object that never changes after it is built can be read by any number of threads. In Python, use tuples, `frozenset` and frozen dataclasses. In Java, use records and `final` fields. "Changing" means building a new object.

```python
from dataclasses import FrozenInstanceError, dataclass, replace


@dataclass(frozen=True)
class Order:
    number: int
    status: str
    items: tuple = ()


order = Order(7, "open", ("tea",))
paid = replace(order, status="paid")
print(order.status, paid.status)
try:
    order.status = "lost"
except FrozenInstanceError:
    print("cannot change")
```

Output:
```text
open paid
cannot change
```

Immutable must mean immutable **all the way down**. A frozen object with a list inside can still change through that list. That is why `items` is a tuple. In Java, a record with a `List` field should store `List.copyOf(items)`.

There is a second benefit. All fields of one object fit together, because they were set at the same time. A reader never sees the new status with the old items.

### Confinement: only one thread has it

If data can be reached by only one thread, it needs no protection.

- **Local variables** are confined by nature, as long as you do not pass them to another thread.
- **Thread-local storage** gives each thread its own copy of a variable. A typical use is a database connection or a formatter that is not thread-safe.
- **One owner by design**: a user interface has one thread that alone may touch the windows. Other threads send it messages.

```python
import threading

local = threading.local()


def handle(user, seen):
    local.user = user
    save(seen)


def save(seen):
    seen.append(local.user)    # finds the value of its own thread


results = []
for user in ("ada", "bo"):
    seen = []
    thread = threading.Thread(target=handle, args=(user, seen))
    thread.start()
    thread.join()
    results.append(seen)
print(results, hasattr(local, "user"))
```

Output:
```text
[['ada'], ['bo']] False
```

The main thread has no `user`, because it never set one.

> Be careful with thread-local data in a pool. The threads are reused, so the next task can find the data of the previous one, for example the wrong user. Clear it at the end of each task. In async code, many tasks share one thread, so use the replacement for tasks: `contextvars` in Python, `AsyncLocalStorage` in Node.

### Split the work, combine at the end

Many programs share a result object because it seems natural, not because it is needed. Compare two ways to count words with four threads. In the first, all threads add to one dictionary under a lock, and they spend most of the time waiting. In the second, each has its own:

```python
import threading
from collections import Counter


def count(lines, results, position):
    own = Counter()
    for line in lines:
        own.update(line.split())
    results[position] = own


text = ["a b a", "b c", "a c c", "b"]
results = [None] * 2
threads = [
    threading.Thread(target=count, args=(text[i::2], results, i))
    for i in range(2)
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
total = sum(results, Counter())
print(sorted(total.items()))
```

Output:
```text
[('a', 3), ('b', 3), ('c', 3)]
```

Each thread writes only to its own place in the list. After the joins, one thread adds everything up. There is no lock. This idea, "map, then reduce", scales from two threads to a thousand machines.

### Hand over ownership

Data may change and still be safe if it has only **one owner at a time**. One thread fills a buffer, puts it into a queue and never touches it again. The next thread takes it out and is now the owner. The queue does the synchronization. In Rust the compiler enforces this. In other languages it is a rule that you must keep: after handing over, do not keep a reference.

### Objects that escape

Confinement breaks when a reference gets out. Typical leaks:

- A getter returns the internal list. The caller changes it without your lock. Return a copy or an unmodifiable view.
- A constructor starts a thread or registers `this` as a listener before all fields are set. Another thread can see a half-built object. Build first, publish afterwards.
- A closure captures a loop variable or a local list and runs in another thread.

### Exercise

A Java-like service has a field `List<String> admins`. The method `getAdmins()` returns it under a lock. A caller loops over the result while another thread adds an admin, and the loop fails with a "concurrent modification" error. Why did the lock not help? Give two repairs.

### Solution

The lock protected only the moment of returning the reference. The caller then reads the same list without any lock while it is changed. Repair one: return a copy that is made inside the lock, `List.copyOf(admins)`. Repair two: keep an immutable list in a `volatile` field and replace it as a whole on every change. Then `getAdmins()` needs neither a lock nor a copy. The second is better when reads are much more frequent.

### Key points

- A race needs data that is shared and that changes. Remove one of the two.
- Immutable objects can be shared freely, if everything inside them is immutable as well.
- Confined data belongs to one thread, through local variables, thread-local storage or a single owner.
- Give each worker its own result and combine at the end.
- Do not let internal objects escape through getters or half-built constructors.

### Questions

Question: Why are immutable objects thread-safe?
Answer: A race needs at least one write while others access the data. An immutable object is never written after it is built and handed over correctly, so any number of threads can read it. All its fields also belong to the same moment.

Question: What is thread confinement?
Answer: The data can be reached by only one thread, so no synchronization is needed. Examples are local variables, thread-local storage and a user interface that only its own thread may change. Other threads send messages to it.

Question: What goes wrong with thread-local variables in a thread pool?
Answer: Pool threads live long and run many tasks, so a value from one task is still there for the next one. That can leak memory or, worse, show one user's data to another. The task must set and clear the value in a finally block.

Question: Four workers update one shared result under a lock, and the speed does not improve with more workers. What do you change?
Answer: They spend their time waiting for the lock. Give each worker its own partial result and merge the parts once at the end. The lock disappears from the hot path, and only the short merge is sequential.
