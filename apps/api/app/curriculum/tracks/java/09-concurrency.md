---
title: Threads and concurrency
level: advanced
---

## Threads, their life and how to stop them
A server answers hundreds of users at the same time. A desktop program must react to the mouse while it saves a file. Both need several flows of work in one program. A **thread** is one such flow. Every program starts with one, the main thread, and can start more. Threads of one program share all objects on the heap, but each has its own stack with its own local variables.

```java
public class Main {
    static int sum = 0;

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            for (int i = 1; i <= 100; i++) {
                sum += i;
            }
        }, "adder");
        System.out.println(worker.getState());
        worker.start();
        worker.join();
        System.out.println(worker.getState() + " " + sum);
    }
}
```

Output:
```text
NEW
TERMINATED 5050
```

- The lambda is a `Runnable`, the work to do. The second argument is a name, which makes logs and thread dumps readable. Always give one.
- `start()` asks the JVM to create the thread and run the code in it. `start` returns at once.
- `join()` waits until the thread has ended. After that, the main thread is sure to see everything the worker wrote.

Calling `run()` instead of `start()` is a classic mistake. It runs the code in the current thread, like any other method. A thread can be started only once. A second `start` throws `IllegalThreadStateException`.

**Concurrency** means that several tasks are in progress in the same period. **Parallelism** means that they really run at the same instant, on several processor cores. One core can run many threads in turn. The operating system decides who runs when, so you can never rely on an order that you did not enforce.

### The states

| State | Meaning |
|---|---|
| `NEW` | created, not started |
| `RUNNABLE` | running or ready to run |
| `BLOCKED` | waits for a lock |
| `WAITING` | waits for another thread, for example in `join` |
| `TIMED_WAITING` | the same with a time limit, for example in `sleep` |
| `TERMINATED` | finished |

### Stopping a thread

There is no safe way to kill a thread from outside. It could be in the middle of a change. Instead you ask it to stop, and it decides when. This is **interruption**: `thread.interrupt()` sets a flag in the thread.

```java
public class Main {
    public static void main(String[] args) throws InterruptedException {
        Thread sleeper = new Thread(() -> {
            try {
                Thread.sleep(60_000);
                System.out.println("slept enough");
            } catch (InterruptedException e) {
                boolean flag = Thread.currentThread().isInterrupted();
                System.out.println("woken early, flag is " + flag);
            }
        });
        Thread counter = new Thread(() -> {
            long rounds = 0;
            while (!Thread.currentThread().isInterrupted()) {
                rounds++;
            }
            System.out.println("counted, more than zero: " + (rounds > 0));
        });

        sleeper.start();
        sleeper.interrupt();
        sleeper.join();
        counter.start();
        Thread.sleep(50);
        counter.interrupt();
        counter.join();
    }
}
```

Output:
```text
woken early, flag is false
counted, more than zero: true
```

There are two cases. A thread that waits in `sleep`, `join` or a similar method gets an `InterruptedException` at once. A thread that calculates must look at the flag itself.

Notice `flag is false`. Throwing the exception clears the flag. If your method cannot pass the exception on, set the flag again with `Thread.currentThread().interrupt()`, so that the code above you learns about the request. An empty `catch (InterruptedException e) {}` makes a thread that cannot be stopped. This is one of the most common faults in Java code.

### Daemon threads

The JVM ends when the last normal thread ends. **Daemon** threads do not count. Set one with `thread.setDaemon(true)` before `start`. They are cut off in the middle of their work, without running `finally`, so never let them write important data.

### Exceptions in threads

An exception that leaves `run` ends only that thread. It is printed, and the main thread does not notice. You cannot catch it around `start()`. Set an `UncaughtExceptionHandler` to log it, or use an executor, which hands the exception to you. Executors come later in this chapter.

> In real programs you rarely write `new Thread` yourself. Creating a thread costs time and about a megabyte of reserved memory for its stack. Executors and virtual threads solve this.

### Exercise

Write a program that adds the numbers from 1 to 1,000,000 with two threads, one for each half, and prints the total. Let each thread write only to its own place in an array.

### Solution

```java
public class Main {
    public static void main(String[] args) throws InterruptedException {
        long[] parts = new long[2];
        Thread[] workers = new Thread[2];
        for (int t = 0; t < 2; t++) {
            int id = t;
            workers[t] = new Thread(() -> {
                long sum = 0;
                for (int n = id * 500_000 + 1; n <= (id + 1) * 500_000; n++) {
                    sum += n;
                }
                parts[id] = sum;
            }, "adder-" + t);
            workers[t].start();
        }
        for (Thread worker : workers) {
            worker.join();
        }
        System.out.println(parts[0] + parts[1]);
    }
}
```

Output:
```text
500000500000
```

The threads share no variable that both write, so there is nothing to protect. `join` makes sure that the results are ready and visible. Do not call `join` in the loop that starts the threads, or the second would only start after the first ends. The copy `id` is needed, because a lambda can only use variables that never change.

### Key points

- `start` runs the code in a new thread, and `run` is only a method call.
- `join` waits for a thread and makes its writes visible.
- Interruption is a request. The thread has to react to it.
- After catching `InterruptedException`, throw it on or set the flag again.
- An exception ends only its own thread.

### Questions

Question: What is the difference between start and run?
Answer: start creates a new thread that then calls run. Calling run directly executes the code in the current thread, so nothing happens in parallel. start can be called only once for each Thread object.

Question: How do you stop a running thread correctly?
Answer: Call interrupt on it. If it sleeps or waits, it gets an InterruptedException. If it calculates, it must check isInterrupted from time to time and end. The method stop is unsafe, because it could end a thread in the middle of a change.

Question: Why should you call Thread.currentThread().interrupt() in a catch block for InterruptedException?
Answer: Throwing the exception clears the interrupt flag. If you cannot pass the exception on, you set the flag again, so that callers and later blocking calls still see that the thread was asked to stop.

Question: What is the difference between a process and a thread?
Answer: A process is a running program with its own memory. Threads live inside a process and share its heap, while each has its own stack. Sharing makes communication cheap and is also the source of race conditions.

## Race conditions, locks and deadlock
`count++` looks like one step. It is three: read the value, add one, write it back. If two threads read 5 at the same time, both write 6, and one update is lost. When the result depends on who is faster, you have a **race condition**. Such bugs appear rarely, on busy days, and never in the debugger.

The part of the code that must not be run by two threads at once is a **critical section**. A **lock** protects it: only one thread can hold it, and the others wait.

```java
public class Main {
    static class Counter {
        private int count = 0;

        synchronized void add() {
            count++;
        }

        synchronized int get() {
            return count;
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Counter counter = new Counter();
        Runnable work = () -> {
            for (int i = 0; i < 50_000; i++) {
                counter.add();
            }
        };
        Thread a = new Thread(work);
        Thread b = new Thread(work);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println(counter.get());
    }
}
```

Output:
```text
100000
```

Without `synchronized`, this usually prints less than 100000, and another number each time.

### How synchronized works

Every Java object has a lock inside, its **monitor**. A `synchronized` method takes the monitor of `this`, and a static one takes that of the class object. A block names the object: `synchronized (lock) { ... }`. The lock is released when the block ends, also through an exception. A thread may enter again a lock that it holds already, so one synchronized method can call another. Such a lock is **reentrant**.

Three rules make locking correct:

1. Every access to the shared data uses the lock, reading included. A `get` without it may see an old value.
2. All use the same lock object. Two different locks protect nothing.
3. The lock covers the whole decision. `if (balance >= x) balance -= x;` must be inside one block, not two.

Use a private lock object, `private final Object lock = new Object();`, so that foreign code cannot take your lock. Never lock on a `String` or an `Integer`, which may be shared with unknown code. Keep the block short, and do not call a network inside it.

### ReentrantLock

`ReentrantLock` does the same with more options.

```java
private final ReentrantLock lock = new ReentrantLock();

void update() {
    lock.lock();
    try {
        // change the shared data
    } finally {
        lock.unlock();
    }
}
```

The `finally` is required, because nothing releases the lock for you. In return you get `tryLock(time, unit)`, which gives up after a while, `lockInterruptibly()`, and an optional fair order. A `ReadWriteLock` allows many readers or one writer, which helps when reads are long and writes rare. Start with `synchronized`, and change when you need one of these features.

### Deadlock

Two transfers run at once. The first locks account A and wants B. The second locks B and wants A. Both wait forever. This is a **deadlock**. The cure is a fixed order: everyone locks in the same order.

```java
public class Main {
    static class Account {
        final int id;
        long cents;

        Account(int id, long cents) {
            this.id = id;
            this.cents = cents;
        }
    }

    static void transfer(Account from, Account to, long amount) {
        Account first = from.id < to.id ? from : to;
        Account second = first == from ? to : from;
        synchronized (first) {
            synchronized (second) {
                if (from.cents >= amount) {
                    from.cents -= amount;
                    to.cents += amount;
                }
            }
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Account a = new Account(1, 100_000);
        Account b = new Account(2, 100_000);
        Thread one = new Thread(() -> {
            for (int i = 0; i < 1_000; i++) transfer(a, b, 5);
        });
        Thread two = new Thread(() -> {
            for (int i = 0; i < 1_000; i++) transfer(b, a, 3);
        });
        one.start();
        two.start();
        one.join();
        two.join();
        System.out.println(a.cents + " " + b.cents);
    }
}
```

Output:
```text
98000 102000
```

Whatever the direction, the account with the smaller id is locked first. So no circle can form. A deadlock needs four things at once: exclusive locks, holding one while waiting for another, no way to take a lock away, and a circle of waiting. Break one of them, and it cannot happen. `tryLock` with a time limit breaks the second.

To find a deadlock in a running program, make a **thread dump** with `jstack <pid>` or `jcmd <pid> Thread.print`. The JVM names the threads and locks of the circle.

Related problems are **livelock**, where threads keep reacting to each other without progress, and **starvation**, where one thread never gets its turn.

### Other ways to be safe

The best lock is the one you do not need. Use immutable objects, which nobody can damage. Keep data in local variables, which belong to one thread. Give each thread its own part and join the results. Or use the ready classes of the next lessons.

### Exercise

This class is used by many threads. Find two faults and correct them.

```java
class Stock {
    private int pieces = 10;

    boolean take() {
        if (pieces > 0) {
            synchronized (this) {
                pieces--;
            }
            return true;
        }
        return false;
    }

    int left() {
        return pieces;
    }
}
```

### Solution

The check is outside the lock. With one piece left, two threads can both see `pieces > 0` and both take it, so the stock becomes -1. And `left` reads without the lock, so it may return an old value.

```java
class Stock {
    private int pieces = 10;

    synchronized boolean take() {
        if (pieces == 0) {
            return false;
        }
        pieces--;
        return true;
    }

    synchronized int left() {
        return pieces;
    }
}
```

The check and the change now form one step. The first fault is called **check then act**, and it is the most common race condition in business code.

### Key points

- `count++` is a read, a calculation and a write, so it is not safe.
- Every read and write of shared data must use the same lock.
- The lock must cover the check and the change together.
- Avoid deadlock by taking locks in one fixed order.
- A thread dump shows which threads wait for which locks.

### Questions

Question: What is a race condition? Give an example.
Answer: The result depends on the timing of threads. Two threads both check that one seat is free, both see it, and both book it. The check and the booking must be one step under a lock or an atomic operation.

Question: What are the differences between synchronized and ReentrantLock?
Answer: Both are reentrant and give the same visibility. synchronized releases the lock by itself and is simpler. ReentrantLock needs unlock in a finally block, and offers a time limit, interruptible waiting, fairness and several conditions.

Question: How do you prevent deadlock?
Answer: Take several locks always in the same order, for example by id. Hold as few locks as possible for as short as possible, do not call unknown code while holding one, and use tryLock with a time limit where an order is not possible.

Question: If one thread is in a synchronized method of an object, can another thread call a different synchronized method of the same object?
Answer: No, both methods use the monitor of the same object, so the second thread waits. It can call methods that are not synchronized, or synchronized methods of another object.

## The memory model, volatile and atomics
Locks have a second job besides order. They make changes **visible**. Without a rule, one thread may never see what another thread wrote. The compiler, the JIT and the processor all keep values in registers and caches and change the order of independent steps, because that is faster. In one thread you cannot notice. Between threads you can.

The **Java Memory Model** says when a write is guaranteed to be visible. Its central idea is **happens-before**. If action A happens before action B, then B sees everything that A did.

| Rule | Happens before |
|---|---|
| Inside one thread | each step before the next in the code |
| Lock | releasing a lock before the next time it is taken |
| Volatile | writing a volatile field before each later read of it |
| Start | `thread.start()` before the first step of the thread |
| Join | the last step of a thread before `join()` returns |
| Final fields | the end of the constructor before others read the fields, if the object is not leaked earlier |

The rules can be chained. If two threads touch the same variable, at least one of them writes, and no such chain orders them, the program has a **data race**. Then it may show old values.

### volatile

```java
public class Main {
    static volatile boolean running = true;
    static int result = 0;

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            while (running) {
                Thread.onSpinWait();
            }
            System.out.println("stopped, result is " + result);
        });
        worker.start();
        Thread.sleep(50);
        result = 42;
        running = false;
        worker.join();
    }
}
```

Output:
```text
stopped, result is 42
```

Without `volatile` the JIT may read `running` once, keep it, and turn the loop into an endless one. With it, the worker sees the write. It also sees `result = 42`, although that field is not volatile, because the write to `result` comes before the write to `running`.

What `volatile` does not give is **atomicity**. `count++` on a volatile field is still a read and a write, and updates are lost. Use `volatile` when one thread writes and others only read, or when the new value does not depend on the old one, such as a stop flag or a reference to a new configuration.

### Atomic classes

The package `java.util.concurrent.atomic` has variables with safe combined steps.

```java
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        AtomicInteger hits = new AtomicInteger();
        AtomicInteger highest = new AtomicInteger();
        Runnable work = () -> {
            for (int i = 1; i <= 20_000; i++) {
                hits.incrementAndGet();
                highest.accumulateAndGet(i, Math::max);
            }
        };
        Thread a = new Thread(work);
        Thread b = new Thread(work);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println(hits.get() + " " + highest.get());

        AtomicReference<String> owner = new AtomicReference<>(null);
        System.out.println(owner.compareAndSet(null, "a"));
        System.out.println(owner.compareAndSet(null, "b") + " " + owner.get());
    }
}
```

Output:
```text
40000 20000
true
false a
```

They use a processor instruction called **compare and set** (CAS): write the new value only if the old one is still what I read. If another thread was faster, the operation reads again and repeats. No thread waits for a lock, so this is called **lock-free**. `updateAndGet(f)` runs any function in this way. The function may run several times, so it must have no side effects.

If very many threads add to one counter, they fail and repeat often. `LongAdder` spreads the counts over several cells and adds them when you ask for the sum. It is the right choice for statistics.

An atomic class protects one variable. If two values must change together, use a lock, or put both into one immutable record and swap it with an `AtomicReference`.

### Publishing objects safely

A famous example is the singleton that is created at the first use with two checks.

```java
class Config {
    private static volatile Config instance;

    static Config get() {
        Config local = instance;
        if (local == null) {
            synchronized (Config.class) {
                local = instance;
                if (local == null) {
                    local = new Config();
                    instance = local;
                }
            }
        }
        return local;
    }
}
```

Without `volatile`, another thread could see the reference before it sees the fields of the object, and use a half built `Config`. This is **double checked locking**. A simpler way uses class loading, which the JVM already makes safe:

```java
class Settings {
    private static class Holder {
        static final Settings INSTANCE = new Settings();
    }

    static Settings get() {
        return Holder.INSTANCE;
    }
}
```

`Holder` is loaded when `get` is called for the first time, and exactly once.

### Exercise

A cache of settings is a `Map` that many threads read. Once a minute one thread loads new settings. Reads must be fast and must never see a mixture of old and new. Which tool do you use, and what does the code look like?

### Solution

Build a new unmodifiable map and replace the reference in one step.

```java
class SettingsCache {
    private volatile Map<String, String> settings = Map.of();

    String get(String key) {
        return settings.get(key);
    }

    void reload(Map<String, String> fresh) {
        settings = Map.copyOf(fresh);
    }
}
```

The map itself never changes. A reader has either the old or the new one, complete. `volatile` makes the new reference visible to all threads. No lock is needed, because the new value does not depend on the old one. Clearing and filling one shared map would show readers an empty or half filled map.

### Key points

- Without a happens-before relation, a thread may see old values.
- `volatile` gives visibility and order, but not atomic updates.
- Atomic classes update one variable safely with compare and set.
- Two related values need a lock or one immutable object that is swapped.
- Prefer the holder class or an enum over double checked locking.

### Questions

Question: What does volatile guarantee, and why is it not enough for a shared counter?
Answer: It guarantees that a read sees the latest write and everything written before it. Adding one is a read followed by a write, so two threads can read the same value and lose an update. Use an AtomicInteger, a LongAdder or a lock.

Question: What does happens-before mean?
Answer: It is a relation of the memory model. If A happens before B, all effects of A are visible to B. Locks, volatile fields, starting and joining threads create it. Without it, there is no promise about what another thread sees.

Question: How does compare and set work, and what is its weakness?
Answer: It writes a new value only if the current value is still the expected one, in one processor step. If it fails, the code reads again and repeats. Under heavy competition many attempts fail and burn processor time, where LongAdder or a lock can be better.

Question: Why does double checked locking need volatile?
Answer: Creating an object and storing its reference can be seen by other threads in a different order. Without volatile, a second thread can get a reference to an object whose fields are not yet visible. The volatile write makes the finished object visible.

## Executors, futures and thread pools
Starting a thread for each task is expensive, and a sudden wave of tasks would create thousands of threads. An **executor** separates the task from the thread. You submit tasks. A **thread pool** keeps a number of threads that take tasks from a queue and are used again and again.

```java
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class Main {
    static int priceOf(String item) {
        if (item.isEmpty()) {
            throw new IllegalArgumentException("no item");
        }
        return item.length() * 100;
    }

    public static void main(String[] args) throws InterruptedException {
        try (ExecutorService pool = Executors.newFixedThreadPool(3)) {
            List<Future<Integer>> prices = new ArrayList<>();
            for (String item : List.of("lamp", "", "chair")) {
                prices.add(pool.submit(() -> priceOf(item)));
            }
            for (Future<Integer> price : prices) {
                try {
                    System.out.println(price.get());
                } catch (ExecutionException e) {
                    System.out.println("failed: " + e.getCause().getMessage());
                }
            }
        }
    }
}
```

Output:
```text
400
failed: no item
500
```

- `submit` puts the task in the queue and returns a **Future** at once, a ticket for a result that comes later.
- `get()` waits for the result. If the task threw an exception, `get` throws `ExecutionException` with the original as its cause.
- The lambda returns a value, so it is a `Callable`. Unlike a `Runnable`, a `Callable` returns something and may throw checked exceptions.
- Since Java 19 an `ExecutorService` can be used in try-with-resources. `close` accepts no new tasks and waits for the running ones.

If you never call `get`, an exception from `submit` disappears without a trace. For tasks without a result use `execute`, which reports it, or catch and log inside the task.

A `Future` can also be asked with a limit: `get(2, TimeUnit.SECONDS)` throws `TimeoutException`. The task goes on running after that, so call `cancel(true)`, which interrupts it.

### Shutting down

A pool keeps the program alive until it is shut down. `shutdown()` finishes the waiting tasks and accepts no new ones. `shutdownNow()` interrupts the running ones and returns the waiting ones. `awaitTermination(time, unit)` waits for the end. The usual order in a server is `shutdown`, wait for some seconds, then `shutdownNow`.

### The ready made pools

| Factory | Behavior | Danger |
|---|---|---|
| `newFixedThreadPool(n)` | n threads, endless queue | the queue can fill the memory |
| `newCachedThreadPool()` | a new thread whenever none is free | endless threads |
| `newSingleThreadExecutor()` | one thread, tasks in order | endless queue |
| `newScheduledThreadPool(n)` | tasks later or repeated | a task that throws is not repeated |
| `newVirtualThreadPerTaskExecutor()` | a virtual thread for each task | no limit on parallel work |

For important services build the pool yourself, so that every limit is visible.

```java
var pool = new ThreadPoolExecutor(
    4, 8,                               // core and maximum threads
    30, TimeUnit.SECONDS,               // extra threads end after this time
    new ArrayBlockingQueue<>(100),      // at most 100 waiting tasks
    new ThreadPoolExecutor.CallerRunsPolicy());
```

The rules surprise many people. A new task first gets a core thread, up to 4. Then tasks go into the queue. Only when the queue is full does the pool add threads, up to 8. When that is full too, the **rejection policy** decides. The default throws `RejectedExecutionException`. `CallerRunsPolicy` lets the submitting thread do the work, which slows down the source. So with an endless queue, the maximum number is never used.

### How many threads

- **Work for the processor**, such as compressing: about as many threads as cores, `Runtime.getRuntime().availableProcessors()`. More threads only take turns.
- **Work that waits**, such as network calls: more. A rule of thumb is cores times (1 + waiting time / working time). Then measure. Today virtual threads are usually the better answer.

Do not submit a task that waits for another task of the same small pool. All threads can end up waiting for tasks that never get a thread. Use separate pools for different kinds of work.

> `ThreadLocal` values stay in the threads of a pool. Always call `remove()` in a `finally` block, or data of one user can appear in the request of the next.

### Exercise

Three suppliers answer the question for a price. Ask all three in parallel with `invokeAll` and print the lowest price. The suppliers are `Callable<Integer>` that return 900, 750 and 820.

### Solution

```java
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

public class Main {
    public static void main(String[] args) throws Exception {
        List<Callable<Integer>> suppliers =
            List.of(() -> 900, () -> 750, () -> 820);
        int lowest = Integer.MAX_VALUE;
        try (ExecutorService pool = Executors.newFixedThreadPool(3)) {
            for (Future<Integer> answer : pool.invokeAll(suppliers)) {
                lowest = Math.min(lowest, answer.get());
            }
        }
        System.out.println(lowest);
    }
}
```

Output:
```text
750
```

`invokeAll` waits until all tasks are done and returns the futures in the order of the tasks. If the first answer were enough, `invokeAny` would return one successful result and cancel the others.

### Key points

- An executor separates tasks from threads and reuses the threads.
- `Future.get` waits, and it wraps a failure in `ExecutionException`.
- A pool adds threads beyond the core size only when the queue is full.
- Give queues a limit and choose a rejection policy.
- Always shut a pool down.

### Questions

Question: Describe what a ThreadPoolExecutor does with a new task.
Answer: If fewer than the core number of threads exist, it starts one. Otherwise it puts the task in the queue. If the queue is full, it starts threads up to the maximum. If that is reached too, the rejection policy runs, which throws by default.

Question: Why is Executors.newFixedThreadPool risky in production?
Answer: Its queue has no limit. When tasks arrive faster than they are done, the queue grows until memory is gone, and waiting times grow without any error. Use a bounded queue and a rejection policy.

Question: What is the difference between Runnable and Callable?
Answer: Runnable has run, returns nothing and cannot throw checked exceptions. Callable has call, returns a value and may throw. The Future from submit gives you the value or the exception of a Callable.

Question: A task submitted to a pool fails, and nothing appears in the log. Why?
Answer: submit stores the exception in the Future. If nobody calls get, it is never seen. Use execute, read the Future, or catch and log inside the task.

## CompletableFuture: combining asynchronous steps
A page needs the customer, then the orders of this customer, and at the same time the shipping prices. With plain futures you wait with `get` between the steps, and each waiting thread does nothing. A `CompletableFuture` lets you say what should happen when a result arrives.

```java
import java.util.concurrent.CompletableFuture;

public class Main {
    static String customer(int id) {
        return "customer-" + id;
    }

    static int openOrders(String customer) {
        return customer.length();
    }

    static int shippingCents(String city) {
        return city.equals("Pune") ? 150 : 400;
    }

    public static void main(String[] args) {
        CompletableFuture<Integer> orders = CompletableFuture
            .supplyAsync(() -> customer(7))
            .thenApply(Main::openOrders);
        CompletableFuture<Integer> shipping = CompletableFuture
            .supplyAsync(() -> shippingCents("Pune"));

        CompletableFuture<String> page = orders.thenCombine(shipping,
            (count, cents) -> count + " orders, shipping " + cents);
        System.out.println(page.join());
    }
}
```

Output:
```text
10 orders, shipping 150
```

`supplyAsync` starts work in another thread and returns at once. `thenApply` changes the result when it is there. `thenCombine` waits for two results and joins them. `join` waits for the end, usually once at the edge of the program. It is like `get`, but it throws the unchecked `CompletionException`.

### The steps

| Method | Takes | Use |
|---|---|---|
| `thenApply(f)` | value to value | change a result |
| `thenCompose(f)` | value to CompletableFuture | the next step is itself asynchronous |
| `thenAccept(c)` | value to nothing | use the result |
| `thenCombine(other, f)` | two values | join two independent results |
| `allOf(a, b, c)` | many | wait for all |
| `anyOf(a, b, c)` | many | the first one |
| `exceptionally(f)` | exception to value | a fallback |
| `handle(f)` | value and exception | both cases |
| `whenComplete(c)` | value and exception | log, without changing the result |

`thenApply` and `thenCompose` are like `map` and `flatMap`. If your function returns a `CompletableFuture` and you use `thenApply`, you get a future inside a future.

### Errors

An exception in one step skips the following steps until something handles it.

```java
import java.util.concurrent.CompletableFuture;

public class Main {
    static int price(String item) {
        if (item.equals("ghost")) {
            throw new IllegalArgumentException("unknown item");
        }
        return 500;
    }

    static CompletableFuture<String> label(String item) {
        return CompletableFuture.supplyAsync(() -> price(item))
            .thenApply(cents -> cents * 2)
            .thenApply(cents -> item + " costs " + cents)
            .exceptionally(e -> item + ": " + e.getCause().getMessage());
    }

    public static void main(String[] args) {
        System.out.println(label("lamp").join());
        System.out.println(label("ghost").join());
    }
}
```

Output:
```text
lamp costs 1000
ghost: unknown item
```

In later steps the exception is wrapped in a `CompletionException`, so the original is its cause. If nobody handles it and nobody calls `join`, it is lost, as with `submit`.

### Which thread runs a step

This is the part that people get wrong. `supplyAsync` without a second argument uses the common pool, which parallel streams use too. Blocking calls there can stop unrelated parts of the program. Pass your own executor for work that waits: `supplyAsync(task, pool)`.

A step such as `thenApply` runs in the thread that finished the previous step, or in the current thread if the result is ready already. `thenApplyAsync` puts the step into a pool again.

### Time limits

`orTimeout(2, TimeUnit.SECONDS)` lets the future fail with a `TimeoutException`. `completeOnTimeout(value, 2, TimeUnit.SECONDS)` gives a default instead. Neither stops the work that is still running. `cancel` on a `CompletableFuture` also does not interrupt the running task. So set time limits in the network client as well.

### Waiting for many

```java
import java.util.List;
import java.util.concurrent.CompletableFuture;

public class Main {
    public static void main(String[] args) {
        List<CompletableFuture<Integer>> parts = List.of(3, 5, 8).stream()
            .map(n -> CompletableFuture.supplyAsync(() -> n * n))
            .toList();
        CompletableFuture.allOf(parts.toArray(new CompletableFuture[0])).join();
        int total = parts.stream().mapToInt(CompletableFuture::join).sum();
        System.out.println(total);
    }
}
```

Output:
```text
98
```

`allOf` returns no values, only the signal that all are done. After it, each `join` returns at once. The `toList()` in the middle is important. If the `join` were in the same stream, laziness would start each task only after the previous one had ended.

### When to use it

`CompletableFuture` is good for a few parallel calls with clear dependencies, and for libraries that are asynchronous already. Long chains are hard to read and debug, since the stack trace no longer shows who started the work. With virtual threads, simple blocking code is often the better choice.

### Exercise

Load a user name and a balance in parallel. If loading the balance fails, use 0. Print `Asha: 0` when the balance service throws an exception.

### Solution

```java
import java.util.concurrent.CompletableFuture;

public class Main {
    static int balance() {
        throw new IllegalStateException("balance service is down");
    }

    public static void main(String[] args) {
        CompletableFuture<String> name =
            CompletableFuture.supplyAsync(() -> "Asha");
        CompletableFuture<Integer> balance =
            CompletableFuture.supplyAsync(Main::balance).exceptionally(e -> 0);
        CompletableFuture<String> line =
            name.thenCombine(balance, (n, b) -> n + ": " + b);
        System.out.println(line.join());
    }
}
```

Output:
```text
Asha: 0
```

`exceptionally` stands directly behind the call that may fail, so only the balance gets a fallback. At the end of the chain it would also hide a failure of the name. A real program should log the error before it uses the default.

### Key points

- `thenApply` changes a value, and `thenCompose` attaches another asynchronous step.
- `thenCombine` joins two results, and `allOf` waits for many.
- An exception skips steps until `exceptionally` or `handle`.
- Without your own executor, work runs in the shared common pool.
- A timeout ends the future but not the running work.

### Questions

Question: What is the difference between thenApply and thenCompose?
Answer: thenApply takes a function that returns a plain value. thenCompose takes a function that returns another CompletableFuture and flattens the result, so you do not get a future inside a future. They relate like map and flatMap.

Question: What does CompletableFuture offer that Future does not?
Answer: You can attach steps that run when the result arrives, combine several futures, handle errors in the chain and complete it by hand. With a plain Future you can only wait with get, ask isDone, or cancel.

Question: Your service becomes slow everywhere after someone added supplyAsync with a database call. What is the likely reason?
Answer: supplyAsync uses the common pool by default, which has few threads and is shared with parallel streams. Blocking calls occupy all of them. Pass a separate executor for blocking work.

Question: What happens to the steps after a failed one?
Answer: thenApply, thenAccept and thenCompose steps are skipped, and the exception moves on, wrapped in a CompletionException. The next exceptionally or handle step gets it and can supply a value, after which the chain continues normally.

## Concurrent collections and coordination
A `HashMap` shared by several threads can lose entries. Wrapping it with `Collections.synchronizedMap` puts one lock around every call, so only one thread works at a time. The package `java.util.concurrent` has collections made for sharing.

```java
import java.util.concurrent.ConcurrentHashMap;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        ConcurrentHashMap<String, Integer> votes = new ConcurrentHashMap<>();
        Runnable vote = () -> {
            for (int i = 0; i < 10_000; i++) {
                votes.merge(i % 2 == 0 ? "yes" : "no", 1, Integer::sum);
            }
        };
        Thread a = new Thread(vote);
        Thread b = new Thread(vote);
        a.start();
        b.start();
        a.join();
        b.join();
        System.out.println(votes.get("yes") + " " + votes.get("no"));
    }
}
```

Output:
```text
10000 10000
```

In a `ConcurrentHashMap` reads take no lock, and writes lock only one bucket. So many threads can work in it at once.

But safe single calls do not make a safe sequence. If you write `votes.put(k, votes.get(k) + 1)`, another thread can act between the two calls. Use the methods that do the whole step: `merge`, `compute`, `computeIfAbsent`, `putIfAbsent`. The function you pass runs while the bucket is locked, so keep it short, and never touch the same map inside it.

`ConcurrentHashMap` allows no `null` keys or values, because `get` returning `null` must mean "not there". Its iterators never throw `ConcurrentModificationException`. They may or may not show changes made during the walk. `size()` is only an estimate while others write.

| Class | Good for |
|---|---|
| `ConcurrentHashMap` | a shared map |
| `ConcurrentSkipListMap` | a shared sorted map |
| `CopyOnWriteArrayList` | many reads, very few writes, such as listeners |
| `ArrayBlockingQueue`, `LinkedBlockingQueue` | handing work from thread to thread |
| `ConcurrentLinkedQueue` | a queue without waiting |

A `CopyOnWriteArrayList` copies the whole array on each write, so an iterator always sees one fixed state.

### Producer and consumer

One part of a program creates work, another part does it, and their speeds differ. A **blocking queue** connects them. `put` waits while the queue is full, and `take` waits while it is empty.

```java
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;

public class Main {
    static final String END = "END";

    public static void main(String[] args) throws InterruptedException {
        BlockingQueue<String> queue = new ArrayBlockingQueue<>(2);
        Thread producer = new Thread(() -> {
            try {
                for (int i = 1; i <= 4; i++) {
                    queue.put("order " + i);
                }
                queue.put(END);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        });
        producer.start();
        String next;
        while (!(next = queue.take()).equals(END)) {
            System.out.println("packed " + next);
        }
        producer.join();
    }
}
```

Output:
```text
packed order 1
packed order 2
packed order 3
packed order 4
```

The limit of 2 is important. A fast producer has to wait, so memory stays small. This is called **backpressure**. The special item `END` tells the consumer to stop. With several consumers you need one for each.

Interviewers sometimes ask for the same thing with `wait` and `notifyAll`. A thread calls `wait()` on an object whose lock it holds. This releases the lock and sleeps until another thread calls `notifyAll()`. Always wait in a loop, `while (queue.isEmpty()) lock.wait();`, because a thread can wake up without a reason, or another one may have taken the item first. In real code use a `BlockingQueue`.

### Tools for coordination

| Class | What it does | Example |
|---|---|---|
| `CountDownLatch` | threads wait until a counter reaches 0, once | start after 3 services are ready |
| `CyclicBarrier` | a fixed group meets at a point, again and again | rounds of a simulation |
| `Semaphore` | at most n threads at the same time | 10 calls to a slow partner |
| `Phaser` | a flexible barrier with changing members | work in stages |

```java
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        Semaphore permits = new Semaphore(2);
        CountDownLatch done = new CountDownLatch(6);
        AtomicInteger inside = new AtomicInteger();
        AtomicInteger most = new AtomicInteger();
        for (int i = 0; i < 6; i++) {
            new Thread(() -> {
                try {
                    permits.acquire();
                    try {
                        most.accumulateAndGet(inside.incrementAndGet(), Math::max);
                        Thread.sleep(20);
                        inside.decrementAndGet();
                    } finally {
                        permits.release();
                    }
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    done.countDown();
                }
            }).start();
        }
        done.await();
        System.out.println("never more than two: " + (most.get() <= 2));
    }
}
```

Output:
```text
never more than two: true
```

`acquire` takes a permit or waits, and `release` gives it back, always in `finally`. `countDown` also stands in `finally`. If one thread failed without it, `await` would wait forever. In production use `await` with a time limit.

### Exercise

Several threads ask for exchange rates by currency. Loading one is slow, so each currency should be loaded only once, even if two threads ask at the same moment. Write the class and show that three questions for the same currency load once.

### Solution

```java
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static class Rates {
        final AtomicInteger loads = new AtomicInteger();
        private final ConcurrentHashMap<String, Integer> cache =
            new ConcurrentHashMap<>();

        int rate(String currency) {
            return cache.computeIfAbsent(currency, this::load);
        }

        private int load(String currency) {
            loads.incrementAndGet();
            return currency.equals("EUR") ? 90 : 83;
        }
    }

    public static void main(String[] args) throws InterruptedException {
        Rates rates = new Rates();
        Thread[] threads = new Thread[3];
        for (int i = 0; i < 3; i++) {
            threads[i] = new Thread(() -> rates.rate("EUR"));
            threads[i].start();
        }
        for (Thread thread : threads) {
            thread.join();
        }
        System.out.println(rates.rate("EUR") + " loaded " + rates.loads.get());
    }
}
```

Output:
```text
90 loaded 1
```

`computeIfAbsent` runs the function at most once for a missing key, and other threads asking for it wait. `if (!cache.containsKey(...)) cache.put(...)` would allow two loads. A real cache also needs an expiry time and a size limit, which libraries provide.

### Key points

- `ConcurrentHashMap` makes each call safe, not a sequence of calls.
- Use `merge` and `computeIfAbsent` for combined steps.
- A bounded `BlockingQueue` connects producers and consumers and limits memory.
- A `Semaphore` limits parallel use, and a `CountDownLatch` waits for a number of events.
- Release permits and count down in `finally`.

### Questions

Question: You replaced HashMap with ConcurrentHashMap, but get followed by put still loses updates. Why?
Answer: Each call is safe alone, but another thread can change the value between them, and then your put overwrites it. Use an atomic method such as merge or compute, which does the read and the write as one step.

Question: What is the difference between ConcurrentHashMap and Collections.synchronizedMap?
Answer: synchronizedMap locks the whole map for every call, and you must lock it yourself while you iterate. ConcurrentHashMap reads without locks, locks only one bucket for writes, and its iterators are safe without a lock.

Question: What is the difference between CountDownLatch and CyclicBarrier?
Answer: A latch counts events down to zero once, and any thread can count. A barrier makes a fixed number of threads wait for each other, and it resets itself for the next round.

Question: Why must wait be called in a while loop and not in an if?
Answer: A thread can wake up without a notify, and after a notifyAll another thread may take the item first. The loop checks the condition again each time before going on.

## Virtual threads
Most servers spend their time waiting: for a database, for another service, for a file. A normal Java thread, now called a **platform thread**, is a thread of the operating system. While it waits, it does nothing but still holds memory. A few thousand are the practical limit. That is why pools and asynchronous code were needed.

A **virtual thread** is managed by the JVM. It runs on a platform thread, its **carrier**. When it has to wait, the JVM takes it off the carrier, keeps its small stack on the heap, and lets another virtual thread run. When the answer arrives, it continues on any free carrier. So you can have a million of them. They are a final feature since Java 21.

```java
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        AtomicInteger finished = new AtomicInteger();
        long start = System.nanoTime();
        try (ExecutorService pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 2_000; i++) {
                pool.submit(() -> {
                    Thread.sleep(50);
                    return finished.incrementAndGet();
                });
            }
        }
        long ms = (System.nanoTime() - start) / 1_000_000;
        System.out.println(finished.get() + " tasks, under 20 s: " + (ms < 20_000));

        Thread single = Thread.ofVirtual().name("mail").start(() -> {
            System.out.println(Thread.currentThread().isVirtual());
        });
        single.join();
    }
}
```

Output:
```text
2000 tasks, under 20 s: true
true
```

One after another, these tasks would need 100 seconds. With virtual threads they all sleep at the same time, and the program ends in about the time of one sleep. The code is simple and blocking. There are no callbacks, and a stack trace shows the whole path.

### What they do not do

Virtual threads are not faster threads. They help programs that wait a lot. A calculation needs a processor core for its whole time, and a million threads do not create more cores. For that, keep a fixed pool with about one thread for each core.

| Point | Platform thread | Virtual thread |
|---|---|---|
| Managed by | the operating system | the JVM |
| Cost | about 1 MB of reserved stack | starts small and grows |
| Number | thousands | millions |
| Pooling | yes | no, make a new one for each task |
| Good for | calculation | waiting |
| Daemon | your choice | always |

### Habits that change

- **Do not pool them.** A pool exists to reuse something expensive. Virtual threads are cheap. Create one for each task.
- **Limit resources, not threads.** A pool of 20 threads used to limit the database calls to 20 by accident. With virtual threads, 10,000 tasks can ask for a connection at once. Use a `Semaphore`, or the limit of the connection pool.
- **Be careful with `ThreadLocal`.** It works, but a large object in each of a million threads needs much memory. For passing data down to called methods, Java 25 has **scoped values**, which are immutable and end with the call.

### Pinning

Sometimes a virtual thread cannot leave its carrier while it waits. It is **pinned**. In Java 21 to 23 this happens when it blocks inside a `synchronized` block or method. If many are pinned, all carriers are taken and the program stands still. The advice there was to use `ReentrantLock` around long waits. Since Java 24 `synchronized` no longer pins. Calls into native code can still do it.

To find it in Java 21, start with `-Djdk.tracePinnedThreads=full`, or look for the event `jdk.VirtualThreadPinned` in a recording with the JDK Flight Recorder.

### Structured concurrency

With an executor, a task can outlive the method that started it, and a failure in one task does not stop the others. **Structured concurrency** ties subtasks to a block: when the block ends, all of them are finished or cancelled. The API, `StructuredTaskScope`, was still a preview in Java 25, so check its state in your version before you use it. You get much of the effect with try-with-resources on an executor, as above, because `close` waits for all tasks.

### Using them in practice

Web frameworks can handle each request in a virtual thread, often with one setting. Before you switch, check three things: that your libraries do not block inside `synchronized` for a long time, if you run Java 21 to 23, that your database pool has a sensible size and waiting limit, and that your monitoring can handle very many threads. Then measure under load.

### Exercise

100 tasks call a partner service that accepts at most 5 calls at once. Each call takes 10 ms. Use virtual threads and prove that the limit holds.

### Solution

```java
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    static final Semaphore LIMIT = new Semaphore(5);
    static final AtomicInteger active = new AtomicInteger();
    static final AtomicInteger most = new AtomicInteger();

    static void callPartner() throws InterruptedException {
        LIMIT.acquire();
        try {
            most.accumulateAndGet(active.incrementAndGet(), Math::max);
            Thread.sleep(10);
            active.decrementAndGet();
        } finally {
            LIMIT.release();
        }
    }

    public static void main(String[] args) {
        AtomicInteger done = new AtomicInteger();
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 100; i++) {
                pool.submit(() -> {
                    callPartner();
                    return done.incrementAndGet();
                });
            }
        }
        System.out.println(done.get() + " calls, limit kept: " + (most.get() <= 5));
    }
}
```

Output:
```text
100 calls, limit kept: true
```

All 100 threads exist at once, and 95 of them wait at the semaphore, which costs almost nothing. The limit is now written where it belongs, next to the partner, and not hidden in the size of a pool.

### Key points

- A virtual thread leaves its carrier while it waits, so few platform threads serve very many tasks.
- They help with waiting, not with calculating.
- Create one for each task and never pool them.
- Limit scarce resources with a semaphore or a connection pool.
- Blocking inside `synchronized` pins the carrier in Java 21 to 23, but not since 24.

### Questions

Question: Which kind of work gains from virtual threads, and which does not?
Answer: Work that mostly waits, such as network or database calls, gains, because a waiting virtual thread frees its carrier for others. CPU-heavy work does not, because it still needs a real processor core the whole time.

Question: Why should you not put virtual threads into a pool?
Answer: A pool reuses threads because creating platform threads is expensive. Virtual threads are cheap to create, so a pool brings nothing and limits the number for no reason. If you need a limit, use a semaphore on the scarce resource.

Question: What is pinning?
Answer: A virtual thread that blocks but cannot leave its carrier thread. In Java 21 to 23 blocking inside synchronized causes it, and so do native calls. With enough pinned threads no carrier is free. Java 24 removed the cause in synchronized.

Question: After moving a service to virtual threads, the database reports too many waiting connections. What happened?
Answer: The old thread pool also limited how many requests reached the database at once. Now every request has a thread and asks for a connection. Set a limit with a semaphore or the connection pool, with a time limit for waiting.
