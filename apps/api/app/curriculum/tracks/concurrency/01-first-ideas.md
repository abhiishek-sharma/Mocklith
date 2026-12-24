---
title: First ideas
level: basic
---

## Concurrency, parallelism and waiting
A shop's web page needs the product, the stock and the reviews. Each comes from another service and takes 100 milliseconds. If the program asks for one after the other, the customer waits 300. During almost all of this time, the program does nothing. It waits.

**Concurrency** means that several tasks are in progress during the same period. The program starts all three requests, and handles each answer when it comes. **Parallelism** means that several things really happen at the same instant, on different processor cores.

Think of one cook with three pots. While the water heats, the cook cuts vegetables. That is concurrency with one worker. Two cooks who both cut vegetables are parallel.

```python
import asyncio


async def download(name, log):
    log.append(f"start {name}")
    await asyncio.sleep(0.01)  # stands for waiting on the network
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

Do not worry about the words `async` and `await` yet. What matters is the log: the second download starts before the first has ended, although only one thread is running.

### What does your program wait for?

This question decides everything else. There are two kinds of work:

- **I/O-bound** work spends its time waiting: for a network, a disk, a database, a user. More tasks in progress help, even on one core.
- **CPU-bound** work calculates all the time: compressing a video, training a model, sorting. Only more cores help.

| Work | Example | What helps |
|---|---|---|
| I/O-bound | call 50 web services | async code or many threads |
| CPU-bound | resize 1000 images | about as many threads or processes as cores |
| mixed | download and then resize | both, with a queue between them |

If you use the wrong tool, nothing gets faster. A hundred threads do not calculate faster on four cores. They only take turns.

### How much can you gain?

For the page above, the three requests are independent, so the total time falls from 300 to about 100 milliseconds: the time of the slowest. If the reviews need the product's id, they have to come after the product, and the total is 200. Draw the tasks and the arrows between them. The **longest chain** of dependent tasks is the best time that you can reach.

```python
def longest_chain(times, needs):
    done = {}

    def finish(task):
        if task not in done:
            start = max((finish(n) for n in needs.get(task, [])), default=0)
            done[task] = start + times[task]
        return done[task]

    return max(finish(task) for task in times)


times = {"product": 100, "stock": 100, "reviews": 100}
print(sum(times.values()))
print(longest_chain(times, {}))
print(longest_chain(times, {"reviews": ["product"]}))
```

Output:
```text
300
100
200
```

### Why it is hard

A program that does one thing after the other has one possible order. With two tasks of three steps each, there are already 20 possible orders. With ten steps each, there are 184,756. Most of them are harmless. One of them loses an order or stops the program, perhaps once a week, and never on your own machine.

So you cannot test your way to correct concurrent code. You need rules that make **all** orders correct. This course is about these rules. They come in three families:

1. Do not share. Each task has its own data, and results are passed on.
2. Share only what never changes.
3. If you must share something that changes, protect every access.

### When to leave it out

Concurrency costs: the code is harder to read, harder to test and harder to repair. A program that takes one second and runs once a day needs none of it. First make the single-threaded version simple and measure it. A better query or algorithm often gains more than eight cores.

### Exercise

For each task, say whether it is I/O-bound or CPU-bound, and what you would try first: (a) send 10,000 emails through a mail service, (b) find prime numbers up to a billion, (c) read 200 log files from a network drive and count errors.

### Solution

(a) is I/O-bound. Almost all time is waiting for the mail service, so many sends can be in progress, with a limit that the service accepts. (b) is CPU-bound. Split the range into parts and use as many workers as there are cores. (c) is mostly I/O-bound, because of the network drive, so read several files at the same time. If the counting turns out to be heavy, it becomes mixed work. Measure before you decide.

### Key points

- Concurrency means several tasks in progress, and parallelism means several at the same instant.
- Waiting work gains from concurrency on one core, and calculating work needs more cores.
- The longest chain of dependent steps limits the best possible time.
- The number of possible orders is huge, so correctness must come from rules and not from tests alone.

### Questions

Question: What is the difference between concurrency and parallelism?
Answer: Concurrency is about structure: several tasks are in progress and may take turns, even on one core. Parallelism is about execution: tasks run at the same moment on several cores. A program can be concurrent without being parallel.

Question: A program downloads 100 pages one after another. Will it get faster on one core if the downloads are concurrent?
Answer: Yes. Almost all of the time is spent waiting for the network, and other downloads can go on during that time. More cores would matter only if the program were busy calculating.

Question: What do I/O-bound and CPU-bound mean, and why do you ask?
Answer: I/O-bound work mostly waits for something outside, and CPU-bound work mostly calculates. For the first, many threads or async code help. For the second, only as many workers as cores bring a gain, and more only add switching.

Question: Why are concurrency bugs hard to find with tests?
Answer: The result depends on the order in which steps from different tasks happen, and there are very many orders. A test run sees only a few of them, usually the common ones. The bug may need a rare order that appears only under load.

## Processes, threads and lighter tasks
To run several things, a program needs somebody who runs them. The operating system offers two units, and many languages add a third one.

### Processes

A **process** is a running program with its own memory. Two processes cannot read each other's variables. If one crashes, the other goes on. They talk through pipes, sockets or files. Starting a process takes milliseconds, and each needs its own copy of the program's data.

### Threads

A **thread** is a line of execution inside a process. All threads of a process share the same memory: one thread can change a variable and another sees it. That makes communication fast, and it is the source of nearly all problems in this course. Each thread has its own **stack**, where its local variables live, and its own position in the code.

| Property | Process | Thread | Light task |
|---|---|---|---|
| Memory | separate | shared | shared |
| Start | slow | medium | very fast |
| Memory needed | megabytes | a stack, often up to 1 MB or more reserved | a few hundred bytes to a few kilobytes |
| A crash | hurts only itself | usually ends the whole process | depends on the language |
| Managed by | operating system | operating system | the language's runtime |
| How many | tens to hundreds | hundreds to thousands | hundreds of thousands |

### Light tasks

Go has **goroutines**, Java has **virtual threads** (since version 21), Python, JavaScript, C# and Rust have **async tasks**. Many of them share a few real threads. When a task waits, the runtime puts it aside and runs another one on the same thread. So a server can hold a hundred thousand waiting connections.

### Who runs when

A computer with 8 cores may have a thousand threads. The **scheduler** of the operating system gives each a short time on a core and then switches to the next. This is **preemptive**: a thread can be stopped between any two machine instructions, without being asked. You cannot know when.

A switch from one thread to another is a **context switch**. The system saves the registers of one and loads those of the other. It costs around a microsecond, and afterwards the caches of the processor hold the wrong data. With too many busy threads, a machine spends its time with switching.

Async tasks are usually **cooperative**. They give up control only at certain points, such as `await`. That is easier to reason about, but a task that never gives up control blocks all others.

A thread is always in one of a few states:

```text
new --> ready <--> running --> finished
          ^           |
          |           v
          +------ waiting (lock, network, sleep)
```

A waiting thread needs no processor time, only memory. "Ready" means that it could run, but all cores are busy. If many threads are ready and few are waiting, you have more work than cores.

### Python's special case

In the usual build of Python, a global lock, the **GIL**, lets only one thread execute Python code at a time. Threads still help when they wait, because the lock is released during input and output. They do not speed up calculations in Python code. For that you use several processes, or libraries such as NumPy that release the lock during heavy work. Since Python 3.13 there is also a separate "free-threaded" build without this lock. Java, Go, C++ and Rust have no such lock.

> The GIL does not make your code thread-safe. The lock can move to another thread between any two small steps of your code, so `count += 1` can still lose updates.

### See memory being shared, and not

```python
import multiprocessing
import threading

count = 0


def add():
    global count
    count += 1


if __name__ == "__main__":
    thread = threading.Thread(target=add)
    thread.start()
    thread.join()
    print("after a thread:", count)

    process = multiprocessing.get_context("fork").Process(target=add)
    process.start()
    process.join()
    print("after a process:", count)
```

Output:
```text
after a thread: 1
after a process: 1
```

The thread changed the variable of the program. The process changed only its own copy, which ended with it. (The start method `fork` exists only on Unix systems. It is chosen here to keep the example short.)

### Which one?

- Many waiting tasks: light tasks, or threads if there are only some dozens.
- Calculation in Python: processes. In Java, Go, C++ or Rust: threads or goroutines, about one per core.
- Parts that must not harm each other, or foreign code: separate processes. Browsers do this for their tabs.

### Exercise

A Python program compresses 400 text files with pure Python code. A colleague uses 8 threads on an 8-core machine and sees no improvement. Explain, and give two better ways.

### Solution

Compressing in pure Python is CPU-bound, and in the usual build only one thread at a time runs Python code. Eight threads take turns on one core's worth of work. Better: a pool of 8 processes, each with its own interpreter and its own lock. Or use a compression function written in C, such as the one in the `zlib` module, which releases the lock while it works, so that threads do help.

### Key points

- Processes have separate memory, and threads share the memory of one process.
- The scheduler can stop a thread between any two instructions.
- Light tasks such as goroutines and virtual threads share a few real threads and are cheap while they wait.
- In the usual build of Python, threads help with waiting and not with calculation in Python code.

### Questions

Question: What is the difference between a process and a thread?
Answer: A process has its own memory, so it is isolated and communicates through pipes or sockets. Threads run inside one process and share its memory, so they are cheaper and communicate easily, but a bug in one can damage data of all others.

Question: What is a context switch, and why does it cost time?
Answer: The scheduler stops one thread, saves its registers and loads another one. That takes about a microsecond, and the processor caches must fill again with the data of the new thread. With far more busy threads than cores, this becomes a real share of the time.

Question: Why can a server hold 100,000 goroutines but not 100,000 threads?
Answer: A thread reserves a large stack and is managed by the operating system. A goroutine starts with a few kilobytes, and the Go runtime puts many of them on a few threads. While a goroutine waits for the network, it uses no thread at all.

Question: Does Python's GIL protect your shared data?
Answer: No. It protects the interpreter itself. Your thread can lose the lock between reading a value and writing it back, so a step such as count += 1 can lose updates. Shared data still needs a lock.

## Start and join threads in three languages
Every language has the same basic operations: start a thread, wait for its end, get its result. The names differ. If you know the idea, you can read all of them.

### Python

```python
import threading

results = {}


def load(name):
    results[name] = len(name)


threads = [threading.Thread(target=load, args=(n,)) for n in ["tea", "rice"]]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(sorted(results.items()))
```

Output:
```text
[('rice', 4), ('tea', 3)]
```

`start` returns at once, and the function runs in the new thread. `join` waits until that thread has ended. The result of `load` is lost, so each thread stores its result under its own key. A later lesson shows pools, which hand results back.

A **daemon** thread, `Thread(..., daemon=True)`, does not keep the program alive. When the main thread ends, it is cut off in the middle of its work. Use it only for things that may stop at any point.

### Java

```java
public class Main {
    public static void main(String[] args) throws InterruptedException {
        int[] results = new int[2];
        Thread first = new Thread(() -> results[0] = 10 * 10);
        Thread second = new Thread(() -> results[1] = 5 + 5);
        first.start();
        second.start();
        first.join();
        second.join();
        System.out.println(results[0] + results[1]);
    }
}
```

Output:
```text
110
```

A classic mistake is `first.run()`. That is a normal method call in the current thread. Nothing runs concurrently. Only `start()` creates a new line of execution. A thread can be started only once.

Since Java 21, `Thread.startVirtualThread(task)` starts a light one. It has the same methods.

### Go

```go
package main

import (
	"fmt"
	"sync"
)

func main() {
	names := []string{"tea", "rice"}
	sizes := make([]int, len(names))
	var wg sync.WaitGroup
	for i, name := range names {
		wg.Add(1)
		go func() {
			defer wg.Done()
			sizes[i] = len(name)
		}()
	}
	wg.Wait()
	fmt.Println(sizes)
}
```

Output:
```text
[3 4]
```

Go has no handle to a goroutine and no `join`. A `WaitGroup` counts how many are still running.

### Compared

| Step | Python | Java | Go |
|---|---|---|---|
| create | `Thread(target=f)` | `new Thread(task)` | `go f()` |
| start | `start()` | `start()` | at once |
| wait | `join()` | `join()` | `WaitGroup.Wait()` |
| wait with a limit | `join(timeout=2)` | `join(2000)` | `select` with a timer |
| program ends when | all non-daemon threads ended | all non-daemon threads ended | `main` returns |

### Start all, then join all

```python
for name in names:              # wrong: one after the other
    thread = threading.Thread(target=load, args=(name,))
    thread.start()
    thread.join()
```

This looks concurrent and is not. Each thread is awaited before the next one starts. Use two loops.

### What a join gives you

`join` does two things. It waits, and it makes the work of the ended thread **visible**: everything that the thread wrote before its end can be read safely after the `join`. In the examples, we read the results only after joining. Reading them earlier would be a mistake, even if the thread "is surely done by now".

> Never use `sleep` to wait for another thread. If the machine is busy, the sleep is too short. If not, it wastes time. A sleep makes an error rarer, and does not remove it.

### Errors in a thread

An exception in a thread does not reach the code that started it. In Python and Java, the thread ends, a message is printed, and the program goes on as if nothing had happened. In Go, a panic that is not caught in its own goroutine ends the whole program.

```python
import threading

errors = []


def risky(number):
    try:
        print(10 // number)
    except ZeroDivisionError as error:
        errors.append((number, str(error)))


threads = [threading.Thread(target=risky, args=(n,)) for n in (5, 0)]
for thread in threads:
    thread.start()
    thread.join()
print(errors)
```

Output:
```text
2
[(0, 'integer division or modulo by zero')]
```

Here each thread is joined at once, only to keep the order of the output fixed. Always decide who gets to know about a failure. Pools and futures do this better, and you will soon use them.

### Exercise

This program should print `done 3`, but it often prints a smaller number. Find the reason. `threads = [Thread(target=work) for _ in range(3)]`, then `for t in threads: t.start()`, then `print("done", finished)`, where each `work` adds one to `finished` under a lock.

### Solution

The main thread prints before the others have finished, because nothing waits for them. Add a loop with `join` between start and print.

```python
import threading

finished = 0
lock = threading.Lock()


def work():
    global finished
    with lock:
        finished += 1


threads = [threading.Thread(target=work) for _ in range(3)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print("done", finished)
```

Output:
```text
done 3
```

The lock protects the counter, but it cannot know when all threads are done. These are two different problems with two different tools.

### Key points

- Starting returns at once, and joining waits for the end and makes the results visible.
- Start all threads first, and join them in a second loop.
- In Java, `run()` is a normal call, and only `start()` creates a thread.
- An error in a thread does not reach the code that started it, so plan where it goes.
- Sleeping is never a correct way to wait for another thread.

### Questions

Question: What is the difference between calling run() and start() on a Java thread?
Answer: start() creates a new thread, which then executes run(). Calling run() directly is an ordinary method call in the current thread, so nothing is concurrent. A thread object can be started only once.

Question: What does join guarantee besides waiting?
Answer: Everything that the joined thread wrote before it ended is visible to the thread that called join. So you can read its results without a further lock. Without join or another synchronization, reading them would be a race.

Question: What is a daemon thread, and when is it dangerous?
Answer: A daemon thread does not keep the program alive. When the last normal thread ends, it is stopped in the middle of whatever it does. It is dangerous for work such as writing files, because the result can be half finished.

Question: What happens to an exception in a thread that you started?
Answer: It does not travel to the thread that started it. In Python and Java that thread ends and the message is printed, while the rest goes on. So catch it inside, store it, or use a future, which raises the error again when you ask for the result.

## Race conditions
Two people buy the last ticket at the same moment, and both get a confirmation. The code checked that a ticket was left, and it was. This is a **race condition**: the result depends on which task happens to be faster.

### The lost update

Adding one to a counter looks like one step. For the machine, it is three: read the value, add one, write it back. If two threads do this at the same time, their steps can mix:

| Step | Thread A | Thread B | counter |
|---|---|---|---|
| 1 | reads 5 | | 5 |
| 2 | | reads 5 | 5 |
| 3 | writes 6 | | 6 |
| 4 | | writes 6 | 6 |

Two updates, but the counter grew by one. We can force this order with two events, so that you see it every time:

```python
import threading

counter = 5
a_has_read = threading.Event()
b_has_written = threading.Event()


def thread_a():
    global counter
    value = counter
    a_has_read.set()
    b_has_written.wait()
    counter = value + 1


def thread_b():
    global counter
    a_has_read.wait()
    counter = counter + 1
    b_has_written.set()


threads = [threading.Thread(target=t) for t in (thread_a, thread_b)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print("two updates, and the counter is", counter)
```

Output:
```text
two updates, and the counter is 6
```

In a real program nobody forces this order. It happens by chance, more often when the machine is busy.

### Check, then act

The ticket example has another shape. The program checks a condition and then acts on it. Between the two steps, the condition can change.

```python
def buy(stock, name):          # wrong with several threads
    if stock["tickets"] > 0:
        stock["tickets"] -= 1
        return f"{name} has a ticket"
    return "sold out"
```

You meet this pattern in many forms:

- "if the file does not exist, create it"
- "if the user name is free, register it"
- "if the cache has no entry, calculate it"
- "if the balance is large enough, pay"

The file example also shows that the other side can be a completely different program. The cure is always the same: make check and act **one step** that cannot be divided. That can be a lock, a single database statement, or an operation such as "create only if new", which the system offers.

```python
import os
import tempfile

path = os.path.join(tempfile.mkdtemp(), "claim.txt")


def claim(name):
    try:
        with open(path, "x") as file:   # fails if the file exists
            file.write(name)
        return True
    except FileExistsError:
        return False


print(claim("Ada"), claim("Bo"))
```

Output:
```text
True False
```

### Atomic

An operation is **atomic** if others see it either completely done or not started. A race exists where you treat several steps as if they were atomic. So train yourself to see the hidden steps: `count += 1`, `list[i] = list[i] * 2`, `if key not in d: d[key] = []`, and "read a row, change it, save it" are all more than one step.

### Data race and race condition

The words sound alike and mean different things.

- A **data race** is a low-level error: two threads access the same memory at the same time, at least one writes, and nothing orders them. In C and C++ the result is undefined, so anything may happen. In Go, a map or a slice can be corrupted. In Java, you may see old values.
- A **race condition** is a logical error: the outcome depends on timing.

You can have the second without the first. If you lock the check and lock the action separately, there is no data race, but another thread can still come between them.

### How to find them in code

1. List the data that several threads can reach: globals, fields of shared objects, caches, files, database rows.
2. For each, ask whether somebody changes it after the threads have started.
3. If yes, look at every access, also the reading ones. What protects it?
4. Look for two steps that belong together.

A test that passes a thousand times proves little. And a race often disappears when you add a print, because the print changes the timing.

### Three ways out

1. **Do not share.** Give each thread its own data, and combine the results at the end.
2. **Do not change.** Data that never changes can be read by everybody.
3. **Synchronize.** Use a lock, an atomic operation or a queue.

Try them in this order. The next chapter begins with the third, because you will meet it most often in existing code.

### Exercise

Where is the race in this function of a web shop, and which two bad results are possible? `def visit(user): if user not in carts: carts[user] = []`, then `carts[user].append(item)`. Two requests of the same user arrive at the same time.

### Solution

Both requests can find that the user has no cart. Then both create a list, and the second one replaces the first. If the first request has already added its item, the item is lost. In the other order nothing goes wrong, which is why it is rarely noticed. The check and the creation must be one step. In Python, `carts.setdefault(user, []).append(item)` does this for a simple dictionary. In general, use a lock around both lines, or keep carts in a database with a unique key.

### Key points

- A race condition means that the result depends on timing.
- `count += 1` is read, add, write, and an update can get lost between the steps.
- "Check, then act" must be one indivisible step.
- A data race is unordered access to memory, and a race condition is a logical error that can exist even with locks.
- First avoid sharing, then avoid changing, and only then synchronize.

### Questions

Question: Two threads each add one to a counter that holds 5. How can the result be 6?
Answer: Adding consists of reading, adding and writing. Both threads read 5 before either has written. Each then writes 6, so one update covers the other and is lost.

Question: What is the difference between a data race and a race condition?
Answer: A data race is two unsynchronized accesses to the same memory, at least one of them a write. A race condition is a result that depends on timing. You can remove all data races with locks and still have a race condition, for example when check and action are locked separately.

Question: How do you fix "check, then act" when the check is on a file?
Answer: A lock inside the program does not stop other programs. Use an operation that the system performs in one step, such as opening the file with the "create only if it does not exist" option, and handle the error if it already exists.

Question: A bug disappears when you add log lines. What does that suggest?
Answer: That it depends on timing, so it is probably a race. The logging slows one thread down or adds hidden locking, which makes the bad order rarer. The bug is still there. I would look for shared data without protection and use a race detector if the language has one.
