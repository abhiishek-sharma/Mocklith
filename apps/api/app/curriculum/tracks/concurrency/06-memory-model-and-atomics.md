---
title: Memory models, atomics and lock-free ideas
level: advanced
---

## Visibility and happens before
One thread writes `data = 42` and then `ready = true`. Another waits until `ready` is true and reads `data`. It seems obvious that it reads 42. Without further measures, it may read 0, or wait forever. This lesson explains why, and what the rules are.

### Three reasons

1. **The compiler reorders.** It may move, combine or remove reads and writes, as long as **one thread alone** sees no difference. A loop `while (!ready) {}` can become "read `ready` once, and then loop forever", because nothing in the loop changes it.
2. **The processor reorders.** It executes instructions out of order, and it keeps writes in a small buffer before they reach the shared cache.
3. **Registers.** A value may stay in a processor register, where no other thread can see it.

The caches themselves are kept consistent by the hardware on common processors. The popular picture "each core has its own old copy in its cache" is not quite right, but the effect on your program is the same: another thread can see your writes late or in another order.

### The memory model

Each language with threads defines a **memory model**. It says when a read is guaranteed to see a write. The central idea is the relation **happens before**. If action A happens before action B, then B sees the effects of A. If two actions are not ordered by it, you may assume nothing.

Within one thread, each line happens before the next. Between threads, only **synchronization** creates the relation:

| Action A | Action B, which A happens before |
|---|---|
| releasing a lock | taking the same lock later |
| writing a `volatile` or atomic variable | reading that written value |
| starting a thread | everything in that thread |
| everything in a thread | a successful `join` on it |
| putting an item into a queue | taking this item out |
| sending on a channel | receiving that value |
| completing a future | reading its result |

The relation is a chain. If A happens before B, and B before C, then A happens before C. That is why one volatile flag can publish a lot of ordinary data:

```java
public class Main {
    static int data = 0;
    static volatile boolean ready = false;

    public static void main(String[] args) throws Exception {
        Thread reader = new Thread(() -> {
            while (!ready) Thread.onSpinWait();
            System.out.println(data);
        });
        reader.start();
        data = 42;       // 1
        ready = true;    // 2: volatile write
        reader.join();
    }
}
```

Output:
```text
42
```

`data = 42` comes before the volatile write in the same thread. The volatile write happens before the read that sees `true`. That read comes before the print. So the print must see 42. Without `volatile`, there is no chain, and the program may print 0 or never end.

### A data race

If two threads access the same variable, at least one writes, and no "happens before" orders them, you have a data race. What it means depends on the language:

- **C and C++**: undefined behavior. The whole program has no meaning any more.
- **Java**: you may see an old value, but always one that some thread wrote. (A `long` or `double` without `volatile` may be seen half written on some 32-bit systems.)
- **Go**: for a value of up to machine-word size you see some written value. For larger ones, such as slices, strings and interfaces, you can see a mixture, which can corrupt memory.
- **Python**: the interpreter protects its own objects, but the order across several steps is not protected.

In no language is a data race a clever trick. Remove it.

### What volatile does, and what it does not

In Java, `volatile` gives **visibility and order**. It does not make several steps one. `volatile int count; count++;` still loses updates, because it reads, adds and writes. Use an atomic class for that.

In C and C++, `volatile` means something completely different. It is for memory of devices and is **not** a tool for threads. There you use `std::atomic`.

### In daily work

You rarely think about reordering, because all the normal tools create the relation for you. If every access to shared data is under the same lock, or data travels through a queue, a future or a `join`, the program behaves as if all steps happened in some simple order. The rule has a name: programs **without data races** behave as if they ran in sequential steps.

It becomes dangerous when somebody "saves" a lock: "it is only a boolean", "we only read it". Those are the places to look at.

### Why tests do not find it

Common PC processors (x86) keep the order of most operations. They only let a read overtake an earlier write to another place. ARM processors, in phones and many servers, reorder more. So code can work on your laptop for years and fail after a move to another machine. And the compiler can reorder on any machine, for example only when optimization is on.

### Exercise

In this Java class, `Config` has a normal field `Map<String, String> values`. One thread builds a new map, fills it and assigns it to the field. Others read the field without a lock. What can they see, and what is the smallest repair?

### Solution

There is no "happens before" between filling the map and reading it. A reader can see the old map forever, or it can see the reference to the new map **before** the writes that filled it, and so find a half-built map. Declare the field `volatile`. The assignment is then a volatile write that comes after all the filling, so whoever sees the new reference also sees the full content. The map must not be changed after that, best enforced with `Map.copyOf`.

### Key points

- Compilers and processors reorder memory operations as long as one thread alone cannot tell.
- A read is sure to see a write only if the write happens before the read.
- Locks, volatile or atomic variables, start, join, queues and futures create this order.
- In Java, `volatile` gives visibility and order, but `count++` is still three steps.
- Code without data races behaves as if all steps ran one after the other.

### Questions

Question: One thread sets data and then a normal flag. Another waits for the flag and then reads data. Why can this fail?
Answer: Nothing orders the writes for the other thread. The reader may never see the flag change, because the compiler keeps it in a register, or it may see the flag before the data. A lock, a volatile field or an atomic flag creates the needed order.

Question: What does "happens before" mean?
Answer: It is the relation that a memory model uses to say when a write is guaranteed to be visible. If A happens before B, B sees the effects of A. It comes from the order in one thread and from synchronization such as locks, volatile variables, start and join.

Question: Is volatile enough for a counter that several threads increase?
Answer: No. Volatile makes each read and write visible, but increasing is a read, an addition and a write. Two threads can read the same value, and one update is lost. Use an AtomicInteger, a LongAdder or a lock.

Question: Code with a data race has worked for years on your servers. Is it fine?
Answer: No. It depends on the current compiler, its settings and the processor. A new version, more optimization or a move to ARM can change the order that threads see. The language gives no guarantee, so the race should be removed.

## Atomics and compare and swap
A lock for a single number is a large tool for a small job: the thread may have to sleep and be woken. Processors offer operations that read, change and write one memory word as a single step. Languages make them available as **atomic** types.

```java
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        AtomicInteger count = new AtomicInteger();
        Thread[] threads = new Thread[4];
        for (int i = 0; i < threads.length; i++) {
            threads[i] = new Thread(() -> {
                for (int n = 0; n < 10_000; n++) count.incrementAndGet();
            });
            threads[i].start();
        }
        for (Thread thread : threads) thread.join();
        System.out.println(count.get());
    }
}
```

Output:
```text
40000
```

### Compare and swap

The most important atomic operation is **compare and swap**, CAS. It takes the value that you expect and a new value. In one step, it checks whether the variable still holds the expected value, replaces it if so, and tells you whether it worked. With CAS, you can build any change of a single value:

1. Read the current value.
2. Calculate the new one.
3. CAS from old to new. If it failed, somebody was faster, so start again at 1.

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

    public static void main(String[] args) throws InterruptedException {
        AtomicInteger sold = new AtomicInteger();
        Thread[] buyers = new Thread[10];
        for (int i = 0; i < buyers.length; i++) {
            buyers[i] = new Thread(() -> {
                if (take()) sold.incrementAndGet();
            });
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

"Check, then act" is safe here, because the CAS succeeds only if the check is still true. No thread holds anything. If one is paused in the middle, the others go on. Java has `updateAndGet(f)` and Rust `fetch_update`, which write the loop for you. The function may run several times, so it must not have side effects.

### Optimistic and pessimistic

A lock is **pessimistic**: it expects a conflict and keeps others out from the start. CAS is **optimistic**: it works without protection and checks at the end. With few conflicts, optimistic is faster. With many threads on the same value, most attempts fail, are repeated and waste processor time. Databases use the same idea with a version column, which you will see later.

### The ABA problem

A thread reads the value A and is paused. Another changes it to B and back to A. The first continues, and its CAS succeeds, although things have happened in between. For a counter this does not matter. For a pointer in a linked structure it can be fatal: the node A may have been removed, reused and put back with another successor.

```python
class Cell:
    def __init__(self, value):
        self.value, self.version = value, 0

    def set(self, value):
        self.value, self.version = value, self.version + 1

    def cas_value(self, old, new):
        if self.value != old:
            return False
        self.set(new)
        return True

    def cas_version(self, version, new):
        if self.version != version:
            return False
        self.set(new)
        return True


cell = Cell("A")
seen_value, seen_version = cell.value, cell.version
cell.set("B")          # another thread
cell.set("A")          # and back again
print(cell.cas_version(seen_version, "C"))
print(cell.cas_value(seen_value, "C"))
```

Output:
```text
False
True
```

(This class only models the idea. Its steps are not atomic.) A **version number** that always grows reveals the change. Java has `AtomicStampedReference` for that. In languages with a garbage collector, the problem is rarer, because a node is not reused while somebody still points at it.

### One value only

Two atomics are not one atomic unit. If `low` and `high` must always satisfy `low <= high`, changing them with two separate operations leaves a gap. Put both into one immutable object and exchange the reference with a CAS, or use a lock:

```java
import java.util.concurrent.atomic.AtomicReference;

public class Main {
    record Range(int low, int high) {}

    static final AtomicReference<Range> range =
        new AtomicReference<>(new Range(0, 10));

    static boolean raiseLow(int low) {
        while (true) {
            Range old = range.get();
            if (low > old.high()) return false;
            if (range.compareAndSet(old, new Range(low, old.high()))) {
                return true;
            }
        }
    }

    public static void main(String[] args) {
        System.out.println(raiseLow(4) + " " + raiseLow(11));
        System.out.println(range.get());
    }
}
```

Output:
```text
true false
Range[low=4, high=10]
```

### Counters under heavy load

If many cores increase the same atomic number all the time, they fight for the one piece of memory that holds it. Java's `LongAdder` keeps several cells and lets each thread add to its own. Reading adds them up. Writes are much faster, and the read is not an exact snapshot. That is right for statistics and wrong for an id generator.

### Exercise

Write `updateMax(AtomicInteger max, int candidate)` in Java, which stores the candidate only if it is larger. Why is `if (candidate > max.get()) max.set(candidate)` wrong?

### Solution

```java
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static void updateMax(AtomicInteger max, int candidate) {
        int seen = max.get();
        while (candidate > seen && !max.compareAndSet(seen, candidate)) {
            seen = max.get();
        }
    }

    public static void main(String[] args) {
        AtomicInteger max = new AtomicInteger(5);
        updateMax(max, 9);
        updateMax(max, 7);
        System.out.println(max.get());
    }
}
```

Output:
```text
9
```

The simple version has a gap. Two threads with 8 and 9 both see 5. The one with 9 writes first, and then the 8 replaces it. The loop gives up as soon as the stored value is at least as large. `max.accumulateAndGet(candidate, Math::max)` does the same in one line.

### Key points

- Atomic operations change one value in a single step without a lock.
- Compare and swap replaces a value only if it is still the expected one, and a loop repeats on failure.
- Optimistic updates are fast with few conflicts and wasteful with many.
- The ABA problem hides a change back and forth. A version number reveals it.
- Several atomics together are not atomic. Put related values into one immutable object.

### Questions

Question: Ten buyers try to take three seats without any lock. How does compare and swap make sure that no seat is sold twice?
Answer: A buyer succeeds only if the number of seats is still the one they read. If someone else was faster, the swap fails and the buyer reads again. So each successful swap stands for exactly one seat.

Question: What is the ABA problem?
Answer: A value changes from A to B and back to A between a thread's read and its compare and swap. The swap succeeds although the state was changed in between. It matters for pointers in linked structures. A version counter next to the value solves it.

Question: When is an atomic slower than you expect?
Answer: When many threads update the same variable all the time. Each update needs exclusive ownership of the same cache line, and failed swaps are repeated. Splitting the counter per thread, as LongAdder does, or batching updates helps.

Question: Can you replace a lock over two related fields by two atomic variables?
Answer: No. Each change alone is atomic, but another thread can see or change the pair between them. Combine both fields in one immutable object and swap the reference, or keep the lock.

## Publish objects safely and memory orders
Creating an object and giving it to other threads is called **publishing**. If this happens without synchronization, others can see the reference before the content. This lesson looks at the most famous case, and then at the finer controls of C++ and Rust.

### Create something once

A service object is expensive to create, and it should be created only when first needed. The simple version has a race:

```java
static Service get() {
    if (instance == null) instance = new Service();
    return instance;
}
```

Two threads may both see `null` and create two services. Putting `synchronized` on the method is correct. The cost of a lock that is usually free is small, so this is often good enough.

People then try to avoid the lock with **double-checked locking**: look without the lock, and only if it is null, lock and look again. Without `volatile`, this is **broken**. `new Service()` consists of several steps: reserve memory, fill the fields, store the reference. The store can become visible before the fields. A second thread then sees a reference that is not null, skips the lock and uses a half-built object. With `volatile`, it is correct:

```java
public class Main {
    static class Service {
        final int size;
        Service() { size = 42; }
    }

    private static volatile Service instance;

    static Service get() {
        Service local = instance;
        if (local == null) {
            synchronized (Main.class) {
                local = instance;
                if (local == null) {
                    instance = local = new Service();
                }
            }
        }
        return local;
    }

    private static class Holder {
        static final Service INSTANCE = new Service();
    }

    public static void main(String[] args) {
        System.out.println(get() == get());
        System.out.println(Holder.INSTANCE.size);
    }
}
```

Output:
```text
true
42
```

`Holder` shows the simpler way in Java. A class is initialized on first use, exactly once, and the language guarantees the safety. Every language has such a tool, and you should prefer it: `sync.Once` or `sync.OnceValue` in Go, `std::call_once` or a local `static` in C++, `OnceLock` and `LazyLock` in Rust. In Python, code at module level runs once, when the module is first imported.

### final fields

In Java, an object whose fields are all `final` is safe even if it is published through a race, as long as `this` does not leave the constructor early. This is one more reason for immutable objects and records.

### Memory orders in C++ and Rust

By default, `std::atomic` in C++ is **sequentially consistent**: all threads agree on one order of all such operations. That is the easiest to reason about and costs a little more on some processors. You can ask for less:

| Order | Guarantee |
|---|---|
| relaxed | only this one operation is atomic, nothing about other data |
| release (on a write) | all my earlier writes become visible to whoever acquires this value |
| acquire (on a read) | I see everything written before the matching release |
| acq_rel | both, for operations that read and write |
| seq_cst | acquire and release, plus one common order for all |

The usual pair is release and acquire. The writer prepares data and then stores the flag with release. The reader loads it with acquire:

```cpp
#include <atomic>
#include <iostream>
#include <string>
#include <thread>

std::string message;                 // ordinary data
std::atomic<bool> ready{false};

int main() {
    std::thread reader([] {
        while (!ready.load(std::memory_order_acquire)) {
            std::this_thread::yield();
        }
        std::cout << message << "\n";
    });
    message = "prepared";
    ready.store(true, std::memory_order_release);
    reader.join();
}
```

Output:
```text
prepared
```

A mutex works in the same way inside: taking it is an acquire, and releasing it is a release. The names come from there.

With relaxed on both sides, the reader could see `ready` as true and `message` as still empty. Relaxed is right for a pure counter whose value nobody uses to draw conclusions about other data.

### Where even acquire and release are not enough

Two threads each announce themselves and then look for the other:

```text
thread 1: x = 1; read y        thread 2: y = 1; read x
```

Can both read 0? With release and acquire: yes. Even x86 processors do this, because a read may overtake an earlier write to another place. Only sequential consistency, or a full **fence** between the write and the read, forbids it. Algorithms that build a lock from plain reads and writes fail exactly here.

### Practical advice

1. Use a mutex, a queue or a ready-made "once" tool.
2. If you need an atomic, use the default order.
3. Choose a weaker order only if a measurement on the real processor shows a gain, and write down the reason for its correctness.
4. Let somebody else review it, and test it with a race detector and on ARM.

### Exercise

A C++ program counts events with `counter.fetch_add(1, std::memory_order_relaxed)` in many threads. After all threads are joined, the main thread prints the counter. Is relaxed enough? And if another thread waits until the counter reaches 100 and then reads a table that the events have filled?

### Solution

For the printed total, yes. Each addition is atomic, so none is lost, and `join` orders everything before the final read. For the second use, no. The counter would then announce that the table is filled. The writers need release and the waiting thread acquire, otherwise it may see 100 and still find empty places in the table.

### Key points

- Publishing an object without synchronization can show it half built.
- Double-checked locking needs `volatile` in Java, and the "once" tools of each language are better.
- Release on the write and acquire on the read pass on all earlier writes.
- Relaxed guarantees only the single operation and suits plain counters.
- Default to locks or sequentially consistent atomics, and weaken only with proof and measurements.

### Questions

Question: Why does double-checked locking need volatile in Java?
Answer: Without it, the reference can become visible before the fields that the constructor wrote. A thread that sees a non-null reference in the first check skips the lock and may use a half-built object. The volatile write orders the constructor's writes before the reference.

Question: What is the simplest safe way to create a singleton lazily?
Answer: Use what the language guarantees: a static holder class or an enum in Java, sync.Once in Go, a function-local static in C++, LazyLock in Rust. They run the initialization once and publish the result safely.

Question: Explain acquire and release.
Answer: A release write makes all earlier writes of that thread visible to a thread that reads the value with acquire. So a flag can announce that other data is ready. Unlocking a mutex is a release, and locking it is an acquire.

Question: When is relaxed ordering correct?
Answer: When only the atomic value itself matters and nobody concludes anything about other memory from it. A statistics counter that is read after joining the threads is the standard example.

## Lock-free ideas and cache lines
A thread that holds a lock can be paused by the scheduler, and all others wait for it. Audio processing, or the inside of a scheduler, cannot accept that. **Lock-free** structures avoid locks completely.

### The words

- **Blocking**: one paused thread can stop others. Everything with a mutex is like this.
- **Lock-free**: at any time, at least **one** thread makes progress. A single thread may have to repeat its attempt many times.
- **Wait-free**: **every** thread finishes in a limited number of steps. This is the strongest promise and hard to build.

Lock-free does not mean faster.

### A lock-free stack

The classic example keeps a pointer to the top and changes it with compare and swap:

```java
import java.util.concurrent.atomic.AtomicReference;

public class Main {
    static class Stack<T> {
        private record Node<T>(T value, Node<T> next) {}
        private final AtomicReference<Node<T>> top = new AtomicReference<>();

        void push(T value) {
            Node<T> old, node;
            do {
                old = top.get();
                node = new Node<>(value, old);
            } while (!top.compareAndSet(old, node));
        }

        T pop() {
            Node<T> old;
            do {
                old = top.get();
                if (old == null) return null;
            } while (!top.compareAndSet(old, old.next()));
            return old.value();
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Stack<Integer> stack = new Stack<>();
        Thread[] threads = new Thread[4];
        for (int t = 0; t < threads.length; t++) {
            threads[t] = new Thread(() -> {
                for (int i = 1; i <= 1000; i++) stack.push(i);
            });
            threads[t].start();
        }
        for (Thread thread : threads) thread.join();
        long sum = 0;
        for (Integer n = stack.pop(); n != null; n = stack.pop()) sum += n;
        System.out.println(sum);
    }
}
```

Output:
```text
2002000
```

A push prepares a node that points at the current top and then tries to exchange the top. If another thread was faster, the CAS fails, and the push starts again. Nodes are immutable, so a reader can never see one half changed.

### Why this is harder than it looks

In Java, the garbage collector solves the hardest part for us. In C++, `pop` must free the node. But another thread may just be reading `old->next` of the same node. Freeing it would be a use after free. And if the memory is reused for a new node at the same address, the ABA problem appears. Solutions have names such as hazard pointers and epoch-based reclamation. They are complex, and they are the reason why you should use a proven library.

A queue is harder still, because it has two ends, and a new item needs two changes: linking the node and moving the tail. Known algorithms let threads help each other to complete a half-done step.

### The simplest useful case

One producer, one consumer and a ring of fixed size need no CAS at all. The producer writes only the tail index, and the consumer writes only the head index:

```rust
use std::cell::UnsafeCell;
use std::sync::atomic::{AtomicUsize, Ordering::*};

struct Ring {
    slots: [UnsafeCell<u32>; 4],
    head: AtomicUsize,
    tail: AtomicUsize,
}

// SAFETY: a slot is read only after the Release store of tail made it
// visible, and reused only after the Release store of head freed it.
unsafe impl Sync for Ring {}

impl Ring {
    fn push(&self, value: u32) -> bool {
        let tail = self.tail.load(Relaxed);
        if tail - self.head.load(Acquire) == 4 {
            return false;
        }
        unsafe { *self.slots[tail % 4].get() = value };
        self.tail.store(tail + 1, Release);
        true
    }

    fn pop(&self) -> Option<u32> {
        let head = self.head.load(Relaxed);
        if head == self.tail.load(Acquire) {
            return None;
        }
        let value = unsafe { *self.slots[head % 4].get() };
        self.head.store(head + 1, Release);
        Some(value)
    }
}

fn main() {
    let ring = Ring {
        slots: std::array::from_fn(|_| UnsafeCell::new(0)),
        head: AtomicUsize::new(0),
        tail: AtomicUsize::new(0),
    };
    let sum = std::thread::scope(|scope| {
        scope.spawn(|| {
            for n in 1..=1000 {
                while !ring.push(n) {
                    std::thread::yield_now();
                }
            }
        });
        let mut sum = 0;
        for _ in 0..1000 {
            sum += loop {
                if let Some(n) = ring.pop() {
                    break n;
                }
                std::thread::yield_now();
            };
        }
        sum
    });
    println!("{sum}");
}
```

Output:
```text
500500
```

The value is written **before** the tail is stored with release. The consumer loads the tail with acquire, so it sees the value. It is correct only for exactly one producer and one consumer.

### Cache lines and false sharing

Processors move memory in blocks, the **cache lines**, usually of 64 bytes. If a core writes to a line, all other cores must drop their copy of it. When two threads write to two **different** variables that lie in the same line, they still disturb each other as if they shared the variable. This is **false sharing**. The program is correct and several times slower than it should be.

Typical case: an array of counters, one per thread, side by side. Cures:

- Let each thread count in a local variable and write the result once at the end.
- Put enough space between the counters, so that each has its own line. C++ has `alignas(64)`, and Go code often uses a padding field.

A sign of it: adding threads makes a program slower, although they share nothing in the source code.

### Should you write lock-free code?

Usually not. A mutex that is free costs a few tens of nanoseconds. Good concurrent queues, maps and counters exist in every language and are tested for years. Read lock-free code to understand your tools. Write it only when a measurement shows that a lock is the bottleneck, and all simpler ways, such as shorter sections, striping or a result per thread, have been tried.

### Exercise

Eight threads count matches in parts of a large text. Each does `counts[id] += 1` for a shared array `counts` of eight integers. The program is slower with eight threads than with two. Explain and repair it.

### Solution

Each thread writes only its own element, so there is no race. But eight integers of eight bytes are 64 bytes and may lie in a single cache line. Every write takes the line away from the other cores, so the threads wait for memory all the time. Count in a local variable inside the thread and write `counts[id] = local` once at the end. The compiler can then keep the counter in a register, which is faster still.

### Key points

- Lock-free means that some thread always makes progress, and wait-free that every thread does.
- Lock-free structures repeat a compare and swap until it succeeds.
- Freeing memory safely is the hard part without a garbage collector.
- A ring for one producer and one consumer needs only acquire and release.
- False sharing slows threads that write to different variables in one cache line.

### Questions

Question: What does lock-free mean, and is it always faster?
Answer: It means that at any time at least one thread makes progress, so a paused thread cannot stop the others. It is not always faster. Under heavy conflict, threads repeat their work, and a short, uncontended mutex is very cheap. The gain is mostly in predictable progress.

Question: What is false sharing, and how do you find it?
Answer: Two threads write to different variables that lie in the same cache line, so the line moves between the cores all the time. A sign is that speed drops with more threads although no data is shared. Profilers with hardware counters show many cache misses. Use local variables or separate the data by padding.

Question: Why is a lock-free stack harder in C++ than in Java?
Answer: pop must free the node, but another thread may still read it, and a reused address causes the ABA problem. Java's garbage collector keeps a node alive while anyone refers to it. In C++ you need hazard pointers or a similar scheme.

Question: When would you write your own lock-free structure?
Answer: Almost never. First I would shorten critical sections, divide the lock or use per-thread results, and then a proven library. Only if measurements still show the lock as the limit, and with careful review and special tests, would I consider it.
