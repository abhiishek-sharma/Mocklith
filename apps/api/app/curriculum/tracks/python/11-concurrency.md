---
title: Concurrency: threads, processes and asyncio
level: advanced
---

## The GIL and choosing a concurrency model
A program downloads 100 pages, and each takes one second. One after another, that is 100 seconds, and the processor sleeps nearly all the time. Another program calculates for 100 seconds, and seven of your eight cores do nothing. Both could be faster, but they need different cures. This lesson helps you to pick the right one.

Two words first. **Concurrency** means that several jobs are in progress at the same time, perhaps by taking turns. **Parallelism** means that several jobs really run at the same moment, on several cores.

And two kinds of work.

- **I/O-bound** work waits: for the network, the disk, a database. I/O is short for input and output.
- **CPU-bound** work calculates: compressing, parsing, image processing.

### What the GIL is

In the normal build of CPython there is one lock for the whole interpreter, the **global interpreter lock**, or GIL. A thread must hold it to run Python code. A **thread** is a line of execution inside a process. You can have many, but only one of them runs Python code at any moment.

Why does it exist? CPython counts how many references each object has. Two threads that change a count at the same time could destroy it. One big lock makes this safe and keeps programs with a single thread fast and extensions in C simple.

The lock is not held all the time. A thread gives it up when it waits for input or output, and many C libraries give it up during long calculations. A thread that keeps calculating in Python is asked to give it up about every 5 milliseconds, so that others get a turn.

```python
import threading
import time


def wait():
    time.sleep(0.2)


start = time.perf_counter()
threads = [threading.Thread(target=wait) for _ in range(5)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
elapsed = time.perf_counter() - start
print("five waits in less than 0.9 s:", elapsed < 0.9)
```

Output:
```text
five waits in less than 0.9 s: True
```

One after another, the waits would take 1 second. With threads they overlap, because a waiting thread does not hold the GIL. If `wait` calculated in pure Python, five threads would need as long as one after another, or a little longer.

### The choices

| Work | Tool | Why |
|---|---|---|
| a few dozen waits, normal libraries | threads | simple, works with blocking code |
| thousands of connections | asyncio | a waiting task costs very little |
| calculations in pure Python | processes | each has its own interpreter and its own GIL |
| calculations on arrays | NumPy or similar | works in C, often without the GIL |

Before all of these, ask if you need any. A better algorithm or one query for 100 rows, not 100 queries, often wins more and brings no new kind of bug.

### Python without the GIL

Since Python 3.13 there is a second build of CPython, the **free-threaded** build, which has no GIL. In 3.13 it was experimental. Since 3.14 it is officially supported, but it is still an option that you must choose, and the normal build remains the default. The command is usually called `python3.14t`.

In this build, threads run Python code in parallel on several cores. The price is that code with one thread is somewhat slower, and that packages with C code must be prepared for it. If you import one that is not, the interpreter turns the GIL on again and gives a warning. `sys._is_gil_enabled()` tells you the state.

Two things stay the same. Built-in types such as `list` and `dict` protect their own structure with internal locks, so they do not break. But your own logic over several steps is not protected.

### The GIL does not make your code safe

This is the most common misunderstanding. The GIL protects the interpreter, not your data. `counter += 1` is three steps: read, add, write. Another thread can run between them. So shared data needs a lock with or without the GIL. The next lesson shows how.

### Exercise

Choose a tool for each job and say why. (a) A script calls 40 web addresses with the `requests` library. (b) A chat server holds 20,000 open connections. (c) A pure Python function checks 5 million numbers. (d) A program multiplies large matrices with NumPy.

### Solution

- (a) A pool of threads. The work is waiting, `requests` blocks, and 40 is a small number.
- (b) asyncio. 20,000 threads would need a lot of memory and switching, while tasks are cheap. All libraries in use must support it.
- (c) A pool of processes, with the numbers cut into large pieces. Threads would take turns because of the GIL. Rewriting the loop with NumPy may be even better.
- (d) Nothing extra at first. NumPy calculates in C, and its matrix functions often use several cores already.

### Key points

- I/O-bound work waits, and CPU-bound work calculates. They need different tools.
- With the GIL, only one thread runs Python code at a time, but waiting threads release it.
- Threads or asyncio for waiting, processes or C libraries for calculating.
- The free-threaded build is optional, and it runs Python threads in parallel.
- `x += 1` is not safe across threads, in any build.

### Questions

Question: What is the GIL, and why does CPython have it?
Answer: It is one lock that a thread must hold to run Python code, so only one thread does so at a time. It protects the internal state, mainly the reference counts, and keeps single-threaded code fast and C extensions simple. The cost is that threads cannot speed up pure Python calculations.

Question: If there is a GIL, why are threads still useful?
Answer: A thread releases the GIL while it waits for the network, the disk or a sleep, and many C functions release it too. So many waits can overlap. Threads help I/O-bound programs, not pure Python calculations.

Question: Does the GIL make counter += 1 safe?
Answer: No. The statement reads, adds and writes, and another thread can run between these steps, so updates can be lost. The GIL protects the interpreter and not my logic. I use a Lock or give the counter to one thread.

Question: What changes in the free-threaded build of Python?
Answer: It has no GIL, so threads can run Python code on several cores at once. Single-threaded code is somewhat slower, and C extensions must declare that they support it. My shared data needs locks as before, and hidden races show up more often.

## Threads, locks and queues
Threads share all memory. That makes them easy to start with and easy to get wrong. This lesson shows the typical bug, two ways to prevent it, and a pattern that avoids the problem.

### A lost update

Two people take money from one account at the same time. To make the bug appear every time, the example uses a `Barrier`, which holds both threads until each of them has read the balance.

```python
import threading

balance = 100
both_have_read = threading.Barrier(2)


def withdraw(amount):
    global balance
    seen = balance
    both_have_read.wait()
    balance = seen - amount


threads = [threading.Thread(target=withdraw, args=(30,)) for _ in range(2)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(balance)
```

Output:
```text
70
```

60 was taken, and the balance shows 70. Both threads saw 100, and both wrote 70. One update is lost. This is a **race condition**: the result depends on the order in which the threads run. In real code it happens once in a million runs, on the day with the most customers.

`start` begins a thread, and `join` waits until it has ended. `args` is a tuple of arguments, so one argument needs a comma.

### Locks

A **lock** can be held by one thread at a time. Others wait. Put the lock around the whole read, change and write.

```python
import threading


class Account:
    def __init__(self, balance):
        self._balance = balance
        self._lock = threading.Lock()

    def withdraw(self, amount):
        with self._lock:
            if self._balance < amount:
                return False
            self._balance -= amount
            return True


account = Account(100)
results = []
threads = [
    threading.Thread(target=lambda: results.append(account.withdraw(30)))
    for _ in range(5)
]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(sorted(results), account._balance)
```

Output:
```text
[False, False, True, True, True] 10
```

Note that the check and the change are under the **same** lock. If only the change were protected, two threads could both pass the check and then both take money. `with` releases the lock even if an error happens.

Keep the locked part short, and never wait for the network inside it. Keep the lock next to the data that it protects, as in this class.

### Deadlock

Thread 1 holds lock A and wants B. Thread 2 holds B and wants A. Both wait for ever. This is a **deadlock**. The simple rule against it: always take several locks in the same order, for example by account number. You can also use `lock.acquire(timeout=5)` and give up. A normal `Lock` also blocks the thread that already holds it. If a locked method must call another locked method, use `RLock`, which the same thread can take several times.

### Do not share, send

The safest shared data is none. A `queue.Queue` moves work between threads and has all the locks inside. Workers take jobs from one queue and put results into another.

```python
import queue
import threading

jobs = queue.Queue(maxsize=100)
results = queue.Queue()
STOP = object()


def worker():
    while (job := jobs.get()) is not STOP:
        results.put((job, job * job))


workers = [threading.Thread(target=worker) for _ in range(3)]
for thread in workers:
    thread.start()
for number in range(6):
    jobs.put(number)
for _ in workers:
    jobs.put(STOP)
for thread in workers:
    thread.join()
print(sorted(results.get() for _ in range(6)))
```

Output:
```text
[(0, 0), (1, 1), (2, 4), (3, 9), (4, 16), (5, 25)]
```

- `:=` assigns a value inside an expression and gives it back. Here it takes a job and tests it in one line.
- `STOP` is a unique object that means "no more work". Each worker needs its own.
- `maxsize` makes `put` wait when the queue is full. So a fast producer cannot fill the memory. This is called **back pressure**.
- The workers finish in any order, so the results are sorted before printing.

### Things to know

An exception in a thread does not stop the program. It is printed, and `join` returns as if all was well. The pools in the next lesson pass exceptions on to you, which is a good reason to prefer them.

There is no safe way to kill a thread from outside. Let it check a `threading.Event` regularly: `while not stop.is_set():`. A `daemon=True` thread is cut off when the program ends, so do not use it for work that must be completed.

`threading.local()` gives each thread its own value, for example its own database connection.

### Exercise

Write a class `Counter2` with `add(word)` and `total(word)` that many threads can use. Then start four threads that each add the word "tea" 1000 times, and print the total.

### Solution

```python
import threading


class Counter2:
    def __init__(self):
        self._counts = {}
        self._lock = threading.Lock()

    def add(self, word):
        with self._lock:
            self._counts[word] = self._counts.get(word, 0) + 1

    def total(self, word):
        with self._lock:
            return self._counts.get(word, 0)


counter = Counter2()


def work():
    for _ in range(1000):
        counter.add("tea")


threads = [threading.Thread(target=work) for _ in range(4)]
for thread in threads:
    thread.start()
for thread in threads:
    thread.join()
print(counter.total("tea"))
```

Output:
```text
4000
```

The lock belongs to the object, and no caller has to remember it. For counting in bulk, it is faster if each thread counts alone and the results are added at the end.

### Key points

- A race condition is a result that depends on the order of threads. Reading, changing and writing must be one locked step.
- Protect the check and the change with the same lock.
- Take several locks always in the same order to avoid a deadlock.
- A `Queue` moves work between threads safely, and `maxsize` limits memory.
- An exception in a plain thread does not reach the code that started it.

### Questions

Question: What is a race condition? Give an example.
Answer: The result depends on which thread runs first. Two threads read a balance of 100, each takes 30, and both write 70, so one withdrawal is lost. The cure is a lock around the whole read, check and write.

Question: What is a deadlock, and how do you prevent it?
Answer: Threads wait for each other's locks and none can go on. I prevent it by always taking locks in one fixed order, holding only one at a time where possible, and using timeouts. Not sharing data, for example with a queue, avoids the question.

Question: How do you stop a worker thread cleanly?
Answer: It has to stop itself. I send a special stop value through its queue, or I set an Event that it checks regularly, and then I join it. Python has no safe way to kill a thread, because it could hold a lock or leave data half written.

Question: Why give a queue a maximum size?
Answer: If the producer is faster than the consumers, an unlimited queue grows until the memory is full. With maxsize, put waits until there is room, so the producer slows down to the speed of the consumers.

## Pools of threads and processes
Starting threads by hand and collecting their results is a lot of code. `concurrent.futures` does it for you, with the same interface for threads and for processes.

```python
import time
from concurrent.futures import ThreadPoolExecutor, as_completed


def load(name, seconds):
    time.sleep(seconds)
    if name == "bad":
        raise ConnectionError("no answer")
    return name.upper()


with ThreadPoolExecutor(max_workers=4) as pool:
    print(list(pool.map(str.upper, ["a", "b", "c"])))
    futures = {
        pool.submit(load, "slow", 0.4): "slow",
        pool.submit(load, "fast", 0.05): "fast",
        pool.submit(load, "bad", 0.2): "bad",
    }
    for future in as_completed(futures):
        try:
            print(futures[future], "gave", future.result())
        except ConnectionError as error:
            print(futures[future], "failed:", error)
```

Output:
```text
['A', 'B', 'C']
fast gave FAST
bad failed: no answer
slow gave SLOW
```

- The pool has a fixed number of workers and uses them again and again.
- `pool.map` works like a loop and gives the results **in the order of the input**.
- `pool.submit` starts one call and returns a **future**, an object that will hold the result. `as_completed` gives the futures as they finish.
- `future.result()` waits, and it raises the exception if the call failed. If you never ask, you never learn about the error.
- `with` waits for all work at the end.

For waiting work, more workers than cores make sense, for example 20 or 50. The limit is what the other side can stand. A database with 20 allowed connections does not get faster with 100 threads.

### Processes for calculations

A process has its own memory, its own interpreter and its own GIL. So eight processes can use eight cores.

```python
from concurrent.futures import ProcessPoolExecutor


def is_prime(n):
    return n > 1 and all(n % d for d in range(2, int(n**0.5) + 1))


def count_primes(limits):
    return sum(is_prime(n) for n in range(*limits))


def main():
    parts = [(start, start + 2500) for start in range(0, 10000, 2500)]
    with ProcessPoolExecutor(max_workers=2) as pool:
        found = list(pool.map(count_primes, parts))
    print(found, sum(found))


if __name__ == "__main__":
    main()
```

Output:
```text
[367, 302, 281, 279] 1229
```

The interface is the same, but four rules are different.

1. **The main guard is required.** On Windows and macOS, and on Linux since Python 3.14, a new process does not start as a copy of the running program. It imports your file first. Without the guard, each child would start the pool again.
2. **Arguments and results are copied** with `pickle`. A lambda, an open file or a database connection cannot be sent. Functions must stand at the top level of a module.
3. **Copying costs time.** Sending a large list to do a tiny calculation is slower than one process. Send little, for example a range or a file name, and give each call enough work. `pool.map(func, items, chunksize=500)` sends items in bundles.
4. **Memory is not shared.** A global variable changed in one process does not change in the others.

A good rule: one call should take many milliseconds at least, or the overhead eats the gain.

### How much faster can it get?

If 10 percent of a program cannot be split, it can never be more than 10 times as fast, with any number of cores, because those 10 percent remain. This is known as **Amdahl's law**. Measure first where the time goes.

### Other tools

- `multiprocessing` is the layer below, with `Queue`, `Pipe`, and `shared_memory` for large arrays without copying.
- `InterpreterPoolExecutor`, new in Python 3.14, runs several interpreters in one process, each with its own GIL.
- For jobs that must survive a restart or run on several machines, use a task queue with a broker, not a pool.

### When things fail

If a worker process is killed, for example because memory ran out, you get a `BrokenProcessPool` error, and the pool cannot be used again. `future.result(timeout=5)` stops **waiting** after five seconds, but it does not stop the work. A thread that hangs also keeps the program from ending. So put timeouts into the calls themselves.

### Exercise

You have a function `fetch(name)` that takes some time and may raise a `ConnectionError`. Write `fetch_all(names, workers)` that returns two dicts, results and errors, by name. One failure must not lose the others.

### Solution

```python
from concurrent.futures import ThreadPoolExecutor


def fetch(name):
    if name.startswith("x"):
        raise ConnectionError(f"{name} is down")
    return len(name)


def fetch_all(names, workers=8):
    results, errors = {}, {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {name: pool.submit(fetch, name) for name in names}
        for name, future in futures.items():
            try:
                results[name] = future.result()
            except ConnectionError as error:
                errors[name] = str(error)
    return results, errors


print(fetch_all(["home", "x1", "cart"]))
```

Output:
```text
({'home': 4, 'cart': 4}, {'x1': 'x1 is down'})
```

`pool.map` would be shorter, but its loop ends at the first exception, and the later results are lost. With `submit`, each future keeps its own result or error.

### Key points

- `ThreadPoolExecutor` is for waiting work and `ProcessPoolExecutor` for pure Python calculations.
- `map` keeps the order of the input, and `as_completed` gives results as they finish.
- `future.result()` returns the value or raises the exception of the call.
- Processes need the main guard and top-level functions, and they copy their data with pickle.
- Send little data and give each process enough work, or it gets slower.

### Questions

Question: Your process pool is slower than a simple loop. What are likely reasons?
Answer: The jobs are too small, so starting processes and copying data with pickle cost more than the work. Or large objects are sent for each call. I send bundles with chunksize, pass only small descriptions such as a file name, and check that the work is really CPU-bound.

Question: Why must code that starts processes stand under if __name__ == "__main__"?
Answer: With the spawn and forkserver methods, a new process imports the main file to find the functions. Without the guard, that import would run the code that creates the pool again. Python detects it and raises an error.

Question: What happens to an exception inside a function that runs in a pool?
Answer: The future stores it. It is raised when I call result(), or when I reach that item in map. If I never ask for the result, the error is lost without a message.

Question: How many workers do you choose?
Answer: For calculations about as many processes as there are cores. For waiting work more threads than cores, but limited by what the other side allows, for example the size of a connection pool. I measure and do not guess.

## Asyncio from the ground up
A thread for each connection works for a hundred connections. For ten thousand it needs too much memory, and the system spends its time switching. `asyncio` uses **one** thread that never waits idly. When one job has to wait, it works on another.

Think about a cook with five pots. The cook does not stand in front of one pot until it boils. The cook starts it, turns to the next, and comes back when something is ready. In asyncio the cook is the **event loop**.

```python
import asyncio


async def cook(name, seconds):
    print("start", name)
    await asyncio.sleep(seconds)
    print("ready", name)
    return f"{name} done"


async def main():
    async with asyncio.TaskGroup() as group:
        rice = group.create_task(cook("rice", 0.3))
        soup = group.create_task(cook("soup", 0.1))
    print(rice.result(), "|", soup.result())


asyncio.run(main())
```

Output:
```text
start rice
start soup
ready soup
ready rice
rice done | soup done
```

### The words

- `async def` defines a **coroutine function**. Calling it runs nothing. It returns a **coroutine**, an object that can be run, much like a generator.
- `await x` means: run `x`, and if it has to wait, give control back to the event loop until it is ready.
- A **task** is a coroutine that the event loop runs on its own, next to others. `create_task` starts one.
- `asyncio.run(main())` starts the loop, runs `main` and closes the loop. You call it once, at the top of the program.
- `TaskGroup`, since Python 3.11, starts several tasks and waits for all of them at the end of the block.

You can use `await` only inside `async def`. So if one function has to wait, its caller must be async too, and so on up to `main`.

### Await alone is not parallel

This is the most common mistake of beginners. Here nothing overlaps.

```python
import asyncio
import time


async def wait(seconds):
    await asyncio.sleep(seconds)
    return seconds


async def main():
    start = time.perf_counter()
    await wait(0.3)
    await wait(0.3)
    print("one after another:", time.perf_counter() - start > 0.55)

    start = time.perf_counter()
    results = await asyncio.gather(wait(0.3), wait(0.3))
    print("together:", time.perf_counter() - start < 0.55, results)


asyncio.run(main())
```

Output:
```text
one after another: True
together: True [0.3, 0.3]
```

`await wait(0.3)` starts the coroutine and waits until it is done. To run several at once, they must be tasks. `asyncio.gather` turns coroutines into tasks and gives the results in the order of its arguments. `TaskGroup` is safer when something fails, and the next lesson explains why.

If you forget `await` and write only `wait(0.3)`, nothing happens, and Python warns "coroutine 'wait' was never awaited".

### One rule: do not block the loop

There is only one thread. A task gives up control only at an `await` that really waits. If a coroutine calls `time.sleep(5)`, or a normal database driver, or calculates for five seconds, **everything** stops for five seconds, and all other users wait.

- Use libraries made for asyncio: `httpx` or `aiohttp` for the web, an async driver for the database.
- For a blocking function that you cannot change, write `await asyncio.to_thread(func, arg)`. It runs in a thread, and the loop goes on.
- Send heavy calculations to a process pool with `loop.run_in_executor`.

`asyncio.run(main(), debug=True)` reports callbacks and steps that hold the loop for longer than 100 milliseconds.

### async with and async for

Opening a connection can take time, and so can reading the next row. So there are versions of `with` and `for` that may wait: `async with client.stream(...)` and `async for row in cursor`. An async generator is an `async def` with `yield`.

```python
import asyncio


async def pages(count):
    for number in range(1, count + 1):
        await asyncio.sleep(0.01)
        yield f"page {number}"


async def main():
    async for page in pages(3):
        print(page)
    print([page async for page in pages(2)])


asyncio.run(main())
```

Output:
```text
page 1
page 2
page 3
['page 1', 'page 2']
```

`async for` does not run the steps at the same time. It only lets other tasks work while it waits for the next item.

### Is it safer than threads?

Partly. Between two `await` lines nothing else runs, so `counter += 1` is safe. But if you read a value, then `await` something, and then write it back, another task may have changed it in between. That is the same lost update as with threads. `asyncio.Lock` protects such a part.

### Exercise

`price(shop)` waits and then returns a number. Write `cheapest(shops)`, which asks all shops at the same time and returns the name of the shop with the lowest price. Use the given delays to show that the slowest shop decides the total time.

### Solution

```python
import asyncio

SHOPS = {"north": (0.15, 30), "south": (0.05, 25), "west": (0.1, 40)}


async def price(shop):
    delay, amount = SHOPS[shop]
    await asyncio.sleep(delay)
    return amount


async def cheapest(shops):
    amounts = await asyncio.gather(*(price(shop) for shop in shops))
    return min(zip(amounts, shops))[1]


print(asyncio.run(cheapest(list(SHOPS))))
```

Output:
```text
south
```

The total is about 0.15 seconds, the time of the slowest shop, and not the sum of 0.3. `gather` keeps the order of its arguments, so `zip` puts each amount next to its shop.

### Key points

- One thread runs an event loop that switches between tasks at `await`.
- Calling an `async def` function only creates a coroutine. It runs when awaited or made into a task.
- Several `await` lines run one after another. Use `TaskGroup` or `gather` to overlap them.
- A blocking call stops all tasks. Use async libraries or `asyncio.to_thread`.
- State can change at every `await`, so races are still possible.

### Questions

Question: One coroutine in your server calls time.sleep(5). What happens to the other requests?
Answer: They all stop for five seconds. There is one thread, and the event loop can switch only when a task awaits something that waits. I use asyncio.sleep, an async library, or asyncio.to_thread for a blocking function.

Question: What does calling an async function without await do?
Answer: It creates a coroutine object, and none of its body runs. Python later gives a warning that the coroutine was never awaited. I have to await it or create a task from it.

Question: What is the difference between a coroutine and a task?
Answer: A coroutine is the work itself, and it runs only while somebody awaits it. A task wraps a coroutine and lets the event loop run it on its own, at the same time as others. So two awaited coroutines run in sequence, and two tasks overlap.

Question: When would you choose threads over asyncio?
Answer: When the libraries I need are blocking, when there are only some dozens of parallel waits, or when I add a little concurrency to an existing program. asyncio pays off with thousands of connections and when the whole stack supports it.

## Reliable asyncio: limits, timeouts and cancellation
The examples so far had friendly tasks. Real ones hang, fail and come in crowds. A program that handles this well needs three things: a limit on how much runs at once, a limit on time, and a plan for failure.

### Limit the crowd

If you create 10,000 tasks that all call the same service, you overload it, or it blocks you. A **semaphore** allows only a given number of tasks into a block at once.

```python
import asyncio

running = 0
most = 0


async def fetch(number, limit):
    global running, most
    async with limit:
        running += 1
        most = max(most, running)
        await asyncio.sleep(0.01)
        running -= 1
        return number * 2


async def main():
    limit = asyncio.Semaphore(3)
    async with asyncio.TaskGroup() as group:
        tasks = [group.create_task(fetch(n, limit)) for n in range(10)]
    print(sum(task.result() for task in tasks), "most at once:", most)


asyncio.run(main())
```

Output:
```text
90 most at once: 3
```

All ten tasks exist, but at most three are inside the block. For millions of jobs, even creating the tasks is too much. Then start a fixed number of worker tasks that read from an `asyncio.Queue` with a `maxsize`, as you did with threads.

### Limit the time

`asyncio.timeout`, since Python 3.11, stops a block that takes too long.

```python
import asyncio


async def ask(seconds):
    try:
        await asyncio.sleep(seconds)
        return "answer"
    finally:
        print("connection closed")


async def main():
    try:
        async with asyncio.timeout(0.05):
            print(await ask(10))
    except TimeoutError:
        print("too slow")


asyncio.run(main())
```

Output:
```text
connection closed
too slow
```

Look at the order. The timeout **cancelled** the work inside: the `await` in `ask` raised a `CancelledError`, `finally` ran and closed the connection, and at the edge of the block it became a `TimeoutError`.

### How cancellation works

`task.cancel()` does not kill a task. It asks the event loop to raise `CancelledError` inside the task, at its current `await`. So a task that calculates without any `await` cannot be cancelled in the middle.

- Clean up with `try` and `finally` or `async with`.
- `CancelledError` is not a kind of `Exception`, so `except Exception` lets it pass. A bare `except:` would catch it and break timeouts and shutdown.
- If you catch it to do something, raise it again.
- Work in `asyncio.to_thread` is not stopped. You only stop waiting for it.

### When one task fails

`TaskGroup` has a clear rule: if one task fails, the others are cancelled, and the block ends with an `ExceptionGroup` that holds all real errors. `except*` picks errors out of such a group.

```python
import asyncio


async def job(name, seconds, fail=False):
    try:
        await asyncio.sleep(seconds)
        if fail:
            raise ValueError(f"{name} broke")
        print(name, "finished")
    except asyncio.CancelledError:
        print(name, "cancelled")
        raise


async def main():
    try:
        async with asyncio.TaskGroup() as group:
            group.create_task(job("quick", 0.01))
            group.create_task(job("broken", 0.05, fail=True))
            group.create_task(job("long", 5))
    except* ValueError as group_error:
        print([str(error) for error in group_error.exceptions])

    results = await asyncio.gather(
        job("a", 0.01), job("b", 0.02, fail=True), return_exceptions=True
    )
    print([type(result).__name__ for result in results])


asyncio.run(main())
```

Output:
```text
quick finished
long cancelled
['broken broke']
a finished
['NoneType', 'ValueError']
```

`gather` behaves differently. Without `return_exceptions`, it raises the first error, but the other tasks **keep running** in the background, and nobody waits for them. With `return_exceptions=True`, you get errors as normal values in the result list, and you must check each one.

- Use `TaskGroup` when the results are needed together: one failure makes the rest useless.
- Use `gather(..., return_exceptions=True)`, or a `try` inside each job, when each job stands alone.

### Tasks in the background

`asyncio.create_task(send_mail())` without keeping the result has two dangers. The event loop holds only a weak reference, so the garbage collector may remove a running task. And an exception in it is only reported when the task is destroyed, if at all. Keep the tasks in a set, and remove them with `task.add_done_callback(tasks.discard)`. Or keep one `TaskGroup` open for as long as the program runs.

### Shutdown

When a server stops, it should take no new work, give the running work some seconds, then cancel the rest and close its connections. Pressing Ctrl and C makes `asyncio.run` cancel the main task, so your `finally` blocks run. Container systems send a different signal, SIGTERM, first. Web servers handle it for you. In your own long-running program, add a handler with `loop.add_signal_handler` that sets an event.

### Exercise

Write `fetch_with_retry(call, attempts, seconds)`. It awaits `call()` with a time limit for each attempt. After a `TimeoutError` or a `ConnectionError` it tries again, up to `attempts` times, and then raises the last error. Double the pause between attempts, beginning with 0.01 seconds.

### Solution

```python
import asyncio


async def fetch_with_retry(call, attempts=3, seconds=0.2):
    pause = 0.01
    for attempt in range(1, attempts + 1):
        try:
            async with asyncio.timeout(seconds):
                return await call()
        except (TimeoutError, ConnectionError) as error:
            print("attempt", attempt, type(error).__name__)
            if attempt == attempts:
                raise
        await asyncio.sleep(pause)
        pause *= 2


delays = iter([10, 0.001])


async def service():
    await asyncio.sleep(next(delays))
    return "ok"


print(asyncio.run(fetch_with_retry(service)))
```

Output:
```text
attempt 1 TimeoutError
ok
```

`call` is a function and not a coroutine, because a coroutine can be awaited only once, and each attempt needs a new one. In production, add a small random part to the pause, so that many clients do not all come back at the same moment.

### Key points

- A semaphore limits how many tasks do something at once, and a queue with workers limits how many tasks exist.
- `asyncio.timeout` cancels the block, and the result is a `TimeoutError`.
- Cancelling raises `CancelledError` at an `await`. Clean up in `finally` and do not swallow it.
- `TaskGroup` cancels the other tasks when one fails. `gather` does not.
- Keep a reference to background tasks, or they can disappear with their errors.

### Questions

Question: What is the difference between TaskGroup and gather when a task fails?
Answer: TaskGroup cancels the remaining tasks, waits for them and raises an ExceptionGroup with all errors. gather raises the first error at once and leaves the others running, unless I use return_exceptions=True, which returns errors as values.

Question: How does cancellation work in asyncio?
Answer: cancel() makes the event loop raise CancelledError at the point where the task awaits. The task can clean up in finally, and it should let the error go on. A task that never awaits cannot be interrupted.

Question: You must call an API for 50,000 items, and it allows 20 parallel requests. How do you do it?
Answer: I start 20 worker tasks that take items from an asyncio.Queue with a maximum size, and one producer that fills it. Each call has a timeout and a few retries with growing pauses. A semaphore works too, but it would create all 50,000 tasks at once.

Question: A task started with create_task sometimes never finishes, and there is no error. What could be wrong?
Answer: Nobody keeps a reference to it. The loop holds only a weak reference, so the task can be garbage collected while it waits. I store it in a set until it is done, or I run it in a TaskGroup, which also reports its errors.
