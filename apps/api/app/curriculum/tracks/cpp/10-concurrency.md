---
title: Threads, locks and atomics
level: advanced
---

## Starting and joining threads
A **thread** is a path of execution inside a program. All threads of a program share its memory, but each has its own stack. Threads are useful for two reasons: to use several processor cores for one large job, and to keep working while something slow, such as a network call, is going on.

```cpp
#include <functional>
#include <iostream>
#include <numeric>
#include <thread>
#include <vector>

void sum_part(const std::vector<int>& data, std::size_t from,
              std::size_t to, long long& result) {
    long long sum = 0;
    for (std::size_t i = from; i < to; ++i) sum += data[i];
    result = sum;
}

int main() {
    std::vector<int> data(100000);
    std::iota(data.begin(), data.end(), 1);
    const std::size_t half = data.size() / 2;
    long long low = 0;
    long long high = 0;

    std::thread first(sum_part, std::cref(data), 0, half, std::ref(low));
    std::thread second(sum_part, std::cref(data), half, data.size(),
                       std::ref(high));
    first.join();
    second.join();
    std::cout << low + high << "\n";
}
```

Output:
```text
5000050000
```

`std::thread` starts at once and calls the function with the given arguments. `join()` waits until it has finished. Only after `join` is it safe to read `low` and `high` in the main thread.

The arguments are **copied** into the thread. To pass a reference, wrap it in `std::ref`, or `std::cref` for a constant one. This makes you think about the question that matters: does the object live longer than the thread?

Each thread writes to its own result. Nothing is shared for writing, so no lock is needed. This is the best form of parallel work: split the data, compute apart, combine at the end.

### Join, detach and jthread

A `std::thread` object that still represents a running thread must not be destroyed. If its destructor runs before `join()` or `detach()`, `std::terminate` ends the program. This happens easily when an exception skips the `join`.

`detach()` lets the thread run alone. You can never wait for it, and when `main` ends it is simply cut off, perhaps while it uses destroyed objects. Avoid it.

C++20 has `std::jthread`, which joins in its destructor. Make it your default. It also supports a polite way to stop.

```cpp
#include <atomic>
#include <chrono>
#include <iostream>
#include <stop_token>
#include <thread>

int main() {
    std::atomic<int> rounds{0};
    {
        std::jthread worker([&rounds](std::stop_token stop) {
            while (!stop.stop_requested()) {
                ++rounds;
                std::this_thread::sleep_for(std::chrono::milliseconds(1));
            }
        });
        while (rounds < 3) std::this_thread::yield();
    }
    std::cout << (rounds >= 3 ? "worker stopped after some rounds\n" : "?\n");
}
```

Output:
```text
worker stopped after some rounds
```

At the end of the inner block the destructor of `jthread` calls `request_stop()` and then joins. The thread must look at the token by itself. There is no safe way to kill a thread from outside, since it might hold a lock or be in the middle of a change. `std::atomic` makes the counter safe to share. The last lesson of this chapter covers it.

### Data races

If two threads use the same memory at the same time, at least one of them writes, and nothing orders the two, you have a **data race**. That is undefined behavior, not just a wrong number.

`counter++` looks like one step, but it is three: read, add, write. Two threads can read the same old value, and one of the additions is lost. The next lesson shows how to protect it.

Reading the same data from many threads is fine as long as nobody writes. Standard containers follow this rule: `const` functions may run at the same time in several threads, and any change needs the container to itself. Writing to two different items of a vector from two threads is allowed, except for `std::vector<bool>`, which packs several values into one byte.

### How many threads

`std::thread::hardware_concurrency()` gives a hint about the number of cores. For work that only computes, more threads than cores do not help. Each thread costs memory for its stack and time to create, tens of microseconds or so. So do not start a thread for each small job. Create a few and give them jobs from a queue: a **thread pool**. The next lessons build one.

Not everything gets faster. If 10 percent of a job must run in sequence, then even with endless cores it can become at most 10 times faster. This is **Amdahl's law**. Measure before and after.

An exception that leaves the function of a thread ends the program. Catch it inside the thread, or use a future, which carries the exception to the waiting thread.

### Exercise

Count the even numbers in a vector with `n` threads. Split the vector into `n` parts, let each thread write its count into its own slot of a result vector, and add them up. Use `std::jthread`.

### Solution

```cpp
#include <algorithm>
#include <iostream>
#include <numeric>
#include <thread>
#include <vector>

long count_even(const std::vector<int>& v, std::size_t n) {
    std::vector<long> found(n, 0);
    {
        std::vector<std::jthread> workers;
        for (std::size_t t = 0; t < n; ++t) {
            workers.emplace_back([&v, &found, t, n] {
                const auto from = v.begin() + v.size() * t / n;
                const auto to = v.begin() + v.size() * (t + 1) / n;
                found[t] = std::count_if(from, to,
                                         [](int x) { return x % 2 == 0; });
            });
        }
    }
    return std::accumulate(found.begin(), found.end(), 0L);
}

int main() {
    std::vector<int> v(1001);
    std::iota(v.begin(), v.end(), 0);
    std::cout << count_even(v, 4) << "\n";
}
```

Output:
```text
501
```

The inner block ends the workers before the results are read. `t` is captured by value. By reference, all threads would share the loop variable, which changes and then disappears. The formula for the borders covers sizes that cannot be divided evenly.

### Key points

- Threads share memory, so every object that one of them writes needs a plan.
- Join every thread, best with `std::jthread`, which does it in the destructor.
- Arguments are copied into the thread, and `std::ref` passes a reference.
- A data race is undefined behavior, not only a wrong result.
- Split the data so that threads do not share anything they write.

### Questions

Question: What happens if a std::thread is destroyed without join or detach?
Answer: The destructor calls std::terminate and the program ends. This often happens when an exception skips the join. std::jthread avoids it, because its destructor requests a stop and joins.

Question: What is a data race?
Answer: Two threads access the same memory location without any ordering between them, and at least one of the accesses is a write. In C++ the behavior is then undefined. It is prevented with a mutex, with atomics, or by not sharing the data.

Question: Why must you use std::ref to pass a reference to a thread?
Answer: The thread constructor copies its arguments into storage of its own, because the thread may outlive the caller's variables. std::ref passes a small wrapper that refers to the original, and makes you responsible for its lifetime.

Question: Your program with 64 threads on 8 cores is slower than with 8. Why?
Answer: For work that only computes, the extra threads cannot run at the same time. They cost stack memory, switching between them takes time, and they push each other's data out of the cache. Contention for locks may add to it. Use about as many threads as cores for such work.

## Mutexes and deadlocks
When threads must change the same data, they have to take turns. A **mutex** (mutual exclusion) is an object that only one thread can lock at a time. A second thread that wants it waits until the first has unlocked it. The code between lock and unlock is the **critical section**.

```cpp
#include <iostream>
#include <map>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

class HitCounter {
public:
    void add(const std::string& page) {
        std::lock_guard lock(mutex_);
        ++hits_[page];
    }
    int get(const std::string& page) const {
        std::lock_guard lock(mutex_);
        const auto it = hits_.find(page);
        return it == hits_.end() ? 0 : it->second;
    }
private:
    mutable std::mutex mutex_;
    std::map<std::string, int> hits_;
};

int main() {
    HitCounter counter;
    {
        std::vector<std::jthread> threads;
        for (int t = 0; t < 4; ++t) {
            threads.emplace_back([&counter] {
                for (int i = 0; i < 1000; ++i) counter.add("home");
            });
        }
    }
    std::cout << counter.get("home") << " " << counter.get("help") << "\n";
}
```

Output:
```text
4000 0
```

`std::lock_guard` locks in its constructor and unlocks in its destructor. It is RAII for locks. Never call `lock()` and `unlock()` by hand: a `return` or an exception between them leaves the mutex locked forever.

The mutex is private and stands next to the data that it protects. Every function that touches `hits_` locks, the reading one too. Reading while another thread writes is a data race. `mutable` allows locking in a `const` function.

### Mistakes with the right tool

- **An unnamed guard.** `std::lock_guard<std::mutex>{mutex_};` creates a temporary that is destroyed at once, so nothing is protected. Give it a name.
- **Letting the data out.** A function that returns a reference to `hits_` lets the caller use it without the lock. Return a copy or a result.
- **Check, then act.** `if (!queue.empty()) x = queue.pop();` with a lock inside each call is still wrong. Between the two calls another thread can empty the queue. Offer one function that does both under one lock: `std::optional<T> try_pop()`.
- **Slow work in the critical section.** Reading a file while holding a lock makes everybody wait. Prepare outside, lock shortly, change, unlock.

### Deadlock

Thread 1 holds lock A and waits for B. Thread 2 holds B and waits for A. Both wait forever. This is a **deadlock**. It needs four conditions at the same time: only one can hold a lock, threads hold one while they wait for another, locks cannot be taken away, and there is a circle of waiting. Break one of them, usually the circle: always take locks in the same order.

For two mutexes at once, `std::scoped_lock` does it for you.

```cpp
#include <iostream>
#include <mutex>
#include <thread>

struct Account {
    std::mutex mutex;
    int balance = 1000;
};

void transfer(Account& from, Account& to, int amount) {
    if (&from == &to) return;
    std::scoped_lock lock(from.mutex, to.mutex);
    from.balance -= amount;
    to.balance += amount;
}

int main() {
    Account a;
    Account b;
    {
        std::jthread one([&] { for (int i = 0; i < 500; ++i) transfer(a, b, 1); });
        std::jthread two([&] { for (int i = 0; i < 300; ++i) transfer(b, a, 1); });
    }
    std::cout << a.balance << " " << b.balance << "\n";
}
```

Output:
```text
800 1200
```

With two `lock_guard` lines, one for `from` and one for `to`, the two threads could each hold one lock and wait for the other. `scoped_lock` takes both without that risk, whatever the order. The first line stops the function from locking the same mutex twice, which is undefined behavior for a `std::mutex`.

Another source of deadlocks is calling unknown code, such as a callback, while you hold a lock. The callback may try to take the same lock. Copy what you need, unlock, then call.

### Other locks

| Type | Use |
|---|---|
| `std::lock_guard` | the simple case, one mutex, one block |
| `std::scoped_lock` | one or several mutexes |
| `std::unique_lock` | can unlock early, lock later, and works with condition variables |
| `std::shared_mutex` with `std::shared_lock` | many readers at once, or one writer |
| `std::recursive_mutex` | the same thread may lock again, often a sign of an unclear design |
| `std::call_once` | run something exactly once |

A `shared_mutex` is heavier than a plain one. It pays off only when reads are long and writes are rare. Measure it.

A static local variable, as shown in an early lesson, is set up exactly once even when several threads arrive together. So `static Config config = load();` inside a function is a safe way to create a single shared object.

### Exercise

Write a class `Inventory` with `bool take(const std::string& item)` that reduces the stock by one if there is any, and `void put(const std::string& item, int n)`. It must never go below zero with many threads. Let 4 threads try to take 50 lamps each when 100 are in stock, and print how many succeeded.

### Solution

```cpp
#include <atomic>
#include <iostream>
#include <map>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

class Inventory {
public:
    void put(const std::string& item, int n) {
        std::lock_guard lock(mutex_);
        stock_[item] += n;
    }
    bool take(const std::string& item) {
        std::lock_guard lock(mutex_);
        const auto it = stock_.find(item);
        if (it == stock_.end() || it->second == 0) return false;
        --it->second;
        return true;
    }
private:
    std::mutex mutex_;
    std::map<std::string, int> stock_;
};

int main() {
    Inventory inventory;
    inventory.put("lamp", 100);
    std::atomic<int> sold{0};
    {
        std::vector<std::jthread> buyers;
        for (int t = 0; t < 4; ++t) {
            buyers.emplace_back([&] {
                for (int i = 0; i < 50; ++i) if (inventory.take("lamp")) ++sold;
            });
        }
    }
    std::cout << sold << "\n";
}
```

Output:
```text
100
```

The check and the change happen under the same lock. A separate `count()` followed by `take()` would let two buyers see the last lamp.

### Key points

- Lock with RAII objects, never by hand, and give the lock object a name.
- Every access to shared data needs the lock, reads included.
- Check and act under one lock.
- Prevent deadlocks with a fixed lock order or `std::scoped_lock`.
- Hold a lock for a short time, and never while calling unknown code.

### Questions

Question: What is a deadlock, and how do you prevent it?
Answer: Two or more threads wait for locks that the others hold, so none can go on. Prevent it by always taking locks in the same order, by taking several at once with std::scoped_lock, by holding only one lock at a time, and by not calling foreign code while holding one.

Question: What is the difference between lock_guard and unique_lock?
Answer: lock_guard locks for the whole scope and has no other functions. unique_lock can be unlocked and locked again, can be moved, and can start without locking. It is needed for condition variables, which must release the lock while waiting. It costs a little more.

Question: Each function of your queue class locks correctly, and `if (!q.empty()) q.pop();` still fails with several threads. Why?
Answer: The two calls are safe one by one but not together. Another thread can take the last item between them. The class must offer one operation that checks and removes under the same lock, for example try_pop that returns an optional.

Question: When does a shared_mutex help?
Answer: When many threads read for a noticeable time and writes are rare, because readers can hold it together. For very short critical sections its larger overhead makes it slower than a plain mutex.

## Condition variables, futures and a thread pool
Threads often have to wait for each other: a worker for the next job, a caller for a result. Asking again and again in a loop burns processor time. A **condition variable** lets a thread sleep until another one wakes it.

```cpp
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <optional>
#include <queue>
#include <thread>
#include <utility>

template <typename T>
class Channel {
public:
    void push(T item) {
        {
            std::lock_guard lock(mutex_);
            items_.push(std::move(item));
        }
        ready_.notify_one();
    }
    void close() {
        {
            std::lock_guard lock(mutex_);
            closed_ = true;
        }
        ready_.notify_all();
    }
    std::optional<T> pop() {
        std::unique_lock lock(mutex_);
        ready_.wait(lock, [this] { return closed_ || !items_.empty(); });
        if (items_.empty()) return std::nullopt;
        T item = std::move(items_.front());
        items_.pop();
        return item;
    }
private:
    std::mutex mutex_;
    std::condition_variable ready_;
    std::queue<T> items_;
    bool closed_ = false;
};

int main() {
    Channel<int> channel;
    int sum = 0;
    {
        std::jthread consumer([&] {
            while (auto item = channel.pop()) sum += *item;
        });
        for (int i = 1; i <= 10; ++i) channel.push(i);
        channel.close();
    }
    std::cout << sum << "\n";
}
```

Output:
```text
55
```

`wait(lock, condition)` does the following. It tests the condition while holding the lock. If it is false, it unlocks the mutex and sleeps, both as one step. When it is woken, it locks again and tests again. It returns only when the condition is true, and then the lock is held.

The condition is necessary for two reasons. A thread may wake up without a call to `notify`, which is called a **spurious wakeup**. And another consumer may have taken the item already. Never wait without a condition, and change the data that it reads only under the mutex. Otherwise a wakeup can get lost between the test and the sleep.

`notify_one` wakes one waiting thread, `notify_all` all of them. Use the second when the change concerns everybody, such as closing. `close` is important: without it, the consumer would wait forever at the end of the program.

When a thread should not wait forever, use `wait_for(lock, 2s, condition)`. It returns false if the condition is still false when the time is over. Every wait for something outside your program, such as a server, should have such a limit. Otherwise one lost answer can block a thread until the program is restarted.

### Futures: a result that comes later

For a single result there is something simpler. A **future** is a handle to a value that will be ready later.

```cpp
#include <future>
#include <iostream>
#include <stdexcept>
#include <string>

int parse_age(const std::string& text) {
    const int age = std::stoi(text);
    if (age < 0) throw std::invalid_argument("negative age");
    return age;
}

int main() {
    auto good = std::async(std::launch::async, parse_age, "41");
    auto bad = std::async(std::launch::async, parse_age, "-5");
    std::cout << good.get() << "\n";
    try {
        std::cout << bad.get() << "\n";
    } catch (const std::invalid_argument& error) {
        std::cout << "failed: " << error.what() << "\n";
    }
}
```

Output:
```text
41
failed: negative age
```

`std::async` runs a function and gives back a future. `get()` waits and returns the result. If the function threw, `get()` throws the same exception in the thread that asks. `get()` works only once.

Pass `std::launch::async`. Without it the library may delay the work until you call `get()`, so nothing runs in parallel. Also store the future. The destructor of a future from `std::async` waits for the task. So `std::async(...);` on a line alone runs like a normal call.

A `std::promise<T>` is the other end: a thread calls `set_value` or `set_exception` on it, and the matching future becomes ready. A `std::packaged_task` wraps a function and stores its result in a future.

### A small thread pool

These pieces together give a pool. The workers take jobs from the queue. `submit` returns a future for each job.

```cpp
#include <condition_variable>
#include <functional>
#include <future>
#include <iostream>
#include <memory>
#include <mutex>
#include <queue>
#include <thread>
#include <utility>
#include <vector>

class ThreadPool {
public:
    explicit ThreadPool(int n) {
        for (int i = 0; i < n; ++i) workers_.emplace_back([this] { work(); });
    }
    ~ThreadPool() {
        { std::lock_guard lock(mutex_); stopping_ = true; }
        wake_.notify_all();
        for (auto& worker : workers_) worker.join();
    }
    std::future<int> submit(std::function<int()> job) {
        auto task = std::make_shared<std::packaged_task<int()>>(std::move(job));
        auto result = task->get_future();
        { std::lock_guard lock(mutex_); jobs_.push([task] { (*task)(); }); }
        wake_.notify_one();
        return result;
    }
private:
    void work() {
        while (true) {
            std::unique_lock lock(mutex_);
            wake_.wait(lock, [this] { return stopping_ || !jobs_.empty(); });
            if (jobs_.empty()) return;
            auto job = std::move(jobs_.front());
            jobs_.pop();
            lock.unlock();
            job();
        }
    }
    std::mutex mutex_;
    std::condition_variable wake_;
    std::queue<std::function<void()>> jobs_;
    bool stopping_ = false;
    std::vector<std::thread> workers_;
};

int main() {
    ThreadPool pool(3);
    std::vector<std::future<int>> results;
    for (int i = 1; i <= 5; ++i) {
        results.push_back(pool.submit([i] { return i * i; }));
    }
    int sum = 0;
    for (auto& r : results) sum += r.get();
    std::cout << sum << "\n";
}
```

Output:
```text
55
```

Look at three details. The lock is released before the job runs, or only one job could run at a time. The workers leave only when the queue is empty, so jobs that were accepted are finished. And `workers_` is the last member, so everything else exists before the first thread starts. The task is held by a `shared_ptr` because `std::function` needs something that can be copied.

> A job in a pool that waits for another job in the same pool can cause a deadlock: if all workers wait, nobody is left to run what they wait for.

### Exercise

Change `Channel` so that it holds at most `limit` items: `push` waits while the channel is full. Which part needs a second condition variable, and what must `pop` do?

### Solution

```cpp
void push(T item) {
    std::unique_lock lock(mutex_);
    has_space_.wait(lock, [this] { return items_.size() < limit_; });
    items_.push(std::move(item));
    lock.unlock();
    ready_.notify_one();
}
// at the end of pop, after items_.pop():
//     lock.unlock();
//     has_space_.notify_one();
```

Producers wait for space and consumers wait for items, so each group gets its own condition variable. `pop` must tell the producers that a place is free. A limit like this is called **backpressure**. It stops a fast producer from filling the memory. A complete version would also stop waiting when the channel is closed.

### Key points

- Wait on a condition variable with a condition, because of spurious wakeups and other consumers.
- Change the shared state under the mutex, then notify.
- A future carries a result or an exception from one thread to another.
- Give `std::async` the policy `std::launch::async` and keep the future.
- A pool reuses a few threads and must release the lock while a job runs.

### Questions

Question: Why does condition_variable::wait need a predicate?
Answer: A thread can wake up without a notification, and another thread may have consumed the event before it gets the lock back. The predicate is tested again under the lock after every wakeup, so the thread goes on only when the state is really right. It also handles a notification sent before the wait began.

Question: Why does a condition variable need a unique_lock and not a lock_guard?
Answer: While waiting, the mutex must be released so that others can change the state, and taken again before wait returns. A lock_guard cannot be unlocked and locked again, but a unique_lock can.

Question: What happens to an exception thrown in a std::async task?
Answer: It is caught and stored in the shared state of the future. When you call get, it is thrown again in the calling thread. If you never call get, the exception is lost without a message.

Question: How would you shut down a thread pool cleanly?
Answer: Set a stop flag under the mutex, notify all workers, and join them. Workers check the flag in their wait condition and leave when the queue is empty, or at once if waiting jobs should be dropped. Refuse new jobs after the flag is set.

## Atomics and the memory model
For a single counter or flag, a mutex is more than you need. `std::atomic<T>` from `<atomic>` makes each operation on one value indivisible. No other thread sees it half done, and concurrent use is not a data race.

```cpp
#include <atomic>
#include <iostream>
#include <thread>
#include <vector>

int main() {
    std::atomic<int> hits{0};
    std::atomic<int> highest{0};
    {
        std::vector<std::jthread> threads;
        for (int t = 1; t <= 4; ++t) {
            threads.emplace_back([&, t] {
                for (int i = 0; i < 10000; ++i) hits.fetch_add(1);
                int seen = highest.load();
                while (seen < t && !highest.compare_exchange_weak(seen, t)) {
                }
            });
        }
    }
    std::cout << hits << " " << highest << "\n";
}
```

Output:
```text
40000 4
```

`fetch_add` reads, adds and writes in one step. `++hits` and `hits += 1` do the same. But `hits = hits + 1` is two steps, a load and a store, and loses updates.

### Compare and exchange

Some updates have no ready function, such as "store the maximum". The tool for them is **compare and exchange**. `x.compare_exchange_weak(expected, wanted)` stores `wanted` if `x` still has the value `expected`. Otherwise it writes the current value into `expected` and returns false. So you read, compute, and try again until nobody interfered. The `weak` form may fail without a reason on some processors, which is fine in a loop. Use `compare_exchange_strong` outside a loop.

A loop like this is **lock-free**: no thread can block all others by stopping in the wrong place. There is a trap, the **ABA problem**: a value changes from A to B and back to A, and the compare notices nothing. It matters for linked structures, where the same address can be used again for another node. Writing lock-free containers is work for specialists. Use tested libraries.

### Why order matters

A processor and a compiler may reorder reads and writes, as long as one thread alone cannot tell. Another thread can. So the question "is it atomic?" is followed by a second one: "what else may the other thread rely on?".

```cpp
#include <atomic>
#include <iostream>
#include <string>
#include <thread>

int main() {
    std::string message;
    std::atomic<bool> ready{false};

    std::jthread writer([&] {
        message = "prices loaded";
        ready.store(true, std::memory_order_release);
    });
    while (!ready.load(std::memory_order_acquire)) {
        std::this_thread::yield();
    }
    std::cout << message << "\n";
}
```

Output:
```text
prices loaded
```

`message` is not atomic, yet this program is correct. A **release** store publishes everything that the thread wrote before it. An **acquire** load that reads this value sees all of that. We say that the store **happens before** the reads that follow the load. A mutex gives the same promise: unlocking is a release and locking is an acquire.

| Order | Promise | Use |
|---|---|---|
| `seq_cst` (default) | acquire and release, and one common order of all such operations | always, unless measured |
| `release` and `acquire` | everything before the store is visible after the load | publishing data, building locks |
| `acq_rel` | both, for read-modify-write operations | reference counts |
| `relaxed` | only this one value is atomic, no order for others | simple statistics |

If `ready` used `relaxed`, the reader could see `true` and still find an unfinished message. On common desktop processors this rarely happens, which makes the bug even worse: it appears on another device or with another compiler.

Start with the default order. The weaker ones need a reason that you can write down, a measurement, and a review.

### What atomics are not

- **Not `volatile`.** In C++ `volatile` is for memory that hardware changes. It gives neither atomic access nor order between threads.
- **Not a solution for several values.** Two atomics that belong together, such as a sum and a count, can be read in a mixed state. Use a mutex for them.
- **Not free.** If many threads change one atomic, the memory line with it travels from core to core. Give each thread its own counter and add them at the end.

`std::atomic<T>` works for any type that can be copied byte by byte. For larger types it may use a lock inside. `is_lock_free()` tells you. C++20 adds `wait` and `notify_one` to atomics, plus simple tools such as `std::counting_semaphore`, `std::latch` and `std::barrier`. A latch lets threads wait until a counter has reached zero, once. A barrier does it for repeated rounds.

### Exercise

Write a tiny `SpinLock` with `lock()` and `unlock()` on a `std::atomic<bool>`, using `exchange`. Protect a plain `int` with it in 4 threads. When is such a lock a bad idea?

### Solution

```cpp
#include <atomic>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>

class SpinLock {
public:
    void lock() {
        while (locked_.exchange(true, std::memory_order_acquire)) {
            std::this_thread::yield();
        }
    }
    void unlock() { locked_.store(false, std::memory_order_release); }
private:
    std::atomic<bool> locked_{false};
};

int main() {
    SpinLock spin;
    int total = 0;
    {
        std::vector<std::jthread> threads;
        for (int t = 0; t < 4; ++t) {
            threads.emplace_back([&] {
                for (int i = 0; i < 5000; ++i) {
                    std::lock_guard guard(spin);
                    ++total;
                }
            });
        }
    }
    std::cout << total << "\n";
}
```

Output:
```text
20000
```

`exchange` stores `true` and gives back the old value. If it was `false`, this thread has the lock now. `std::lock_guard` works with any type that has `lock` and `unlock`. A spin lock wastes processor time while it waits, so it is bad when the lock is held long or when there are more threads than cores. A normal mutex puts the thread to sleep.

### Key points

- Operations on `std::atomic` are indivisible, but `x = x + 1` on an atomic is two operations.
- Compare and exchange in a loop builds any single-value update.
- A release store and an acquire load that sees it order all other writes before the store.
- Keep the default order unless a measurement and a written reason say otherwise.
- `volatile` is not for threads.

### Questions

Question: What is the difference between a mutex and an atomic?
Answer: An atomic makes operations on one value indivisible, usually with a processor instruction and without blocking. A mutex protects a whole section of code and any amount of data. When several values must change together, you need the mutex.

Question: Explain acquire and release.
Answer: A release store makes all earlier writes of its thread visible to any thread whose acquire load reads the stored value. The pair works like handing over a finished package. Without it, the flag could become visible before the data that it announces.

Question: Why is volatile not enough for a flag shared by two threads?
Answer: volatile only forces the compiler to perform each read and write. It does not make them atomic and does not order them against other memory accesses, so it is still a data race and undefined behavior. Use std::atomic<bool>.

Question: What is the ABA problem?
Answer: A compare and exchange succeeds because the value is the same as before, although it changed in between and came back. In a lock-free stack, a node may have been removed and its address reused, so the stored next pointer is wrong. Solutions are version counters next to the pointer or safe memory reclamation.
