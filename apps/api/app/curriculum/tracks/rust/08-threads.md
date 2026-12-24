---
title: Threads and shared data
level: advanced
---

## Threads, join and scoped threads
A program that calculates on one processor core leaves the others idle. A **thread** is a separate line of execution inside your program. The operating system runs several threads at the same time, on different cores.

```rust
use std::thread;

fn main() {
    let handle = thread::spawn(|| {
        let sum: u64 = (1..=1000).sum();
        sum
    });
    println!("main goes on");
    let sum = handle.join().unwrap();
    println!("{sum}");
}
```

Output:
```text
main goes on
500500
```

`thread::spawn` takes a closure, starts it in a new thread and returns at once. `join` waits for the end and gives you the value that the closure returned. When `main` ends, the whole program ends, even if other threads are still working. So keep the handles and join them.

`join` returns a `Result`. It is `Err` if the thread panicked. A panic ends only its own thread, not the program, unless it is the main thread.

### Why move is needed

```rust
use std::thread;

fn main() {
    let names = vec!["Ada", "Lin"];
    let handle = thread::spawn(move || {
        println!("{} names", names.len());
    });
    handle.join().unwrap();
}
```

Output:
```text
2 names
```

Without `move`, the closure would borrow `names`. But the compiler cannot know how long the new thread lives. `main` could drop `names` first. So `spawn` asks for a closure that is `'static`: it must own everything it uses. With `move`, the vector goes to the thread, and `main` can no longer use it. The error message for a missing `move` is "closure may outlive the current function".

### Several threads

```rust
use std::thread;

fn main() {
    let mut handles = Vec::new();
    for id in 1..=3 {
        handles.push(thread::spawn(move || id * 100));
    }
    let results: Vec<i32> =
        handles.into_iter().map(|h| h.join().unwrap()).collect();
    println!("{results:?}");
}
```

Output:
```text
[100, 200, 300]
```

The threads run in any order. The results are in order because we join in order. First start all, then join. If you join inside the first loop, each thread waits for the one before, and nothing runs in parallel.

### Scoped threads

Often the threads should only borrow data and be done before the function goes on. `thread::scope` guarantees that all its threads end before the scope ends. So borrowing is allowed, without `move` and without copies.

```rust
use std::thread;

fn sum_parallel(numbers: &[u64], parts: usize) -> u64 {
    let size = numbers.len().div_ceil(parts).max(1);
    thread::scope(|scope| {
        let handles: Vec<_> = numbers
            .chunks(size)
            .map(|chunk| scope.spawn(move || chunk.iter().sum::<u64>()))
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).sum()
    })
}

fn main() {
    let numbers: Vec<u64> = (1..=10_000).collect();
    println!("{}", sum_parallel(&numbers, 4));
}
```

Output:
```text
50005000
```

`chunks` cuts the slice into parts of equal size, and each thread adds up its own part. `chunks_mut` gives each thread a mutable part, and the compiler accepts that because the parts do not overlap. This is safe parallel writing without a lock.

### How many threads?

A thread costs time to start and memory for its stack. For pure calculation, more threads than cores bring nothing. `thread::available_parallelism()` tells you a good number. For ten additions, a thread is far slower than a loop. Measure with real sizes.

For work on large lists, the crate `rayon` keeps a pool of threads and divides the work by itself. You change `iter()` to `par_iter()`:

```rust
use rayon::prelude::*;

fn total_length(texts: &[String]) -> usize {
    texts.par_iter().map(|text| text.len()).sum()
}
```

If tasks mostly **wait** for a network, threads work too, but thousands of them are expensive. That is where async code helps, which is the subject of the next chapter.

### Names, sleep and settings

`thread::Builder::new().name("loader".into()).stack_size(...).spawn(...)` sets a name that appears in panic messages, and returns an error in place of a panic if the system refuses. `thread::sleep(Duration::from_millis(50))` pauses the thread. Never use sleep to wait for another thread. Use `join`, a channel or a condition variable.

`thread_local!` declares a variable of which every thread has its own copy.

### Exercise

Count the words in several texts in parallel, one scoped thread per text, and return the total. Use `["a b c", "d e", "f"]`.

### Solution

```rust
use std::thread;

fn count_words(texts: &[&str]) -> usize {
    thread::scope(|scope| {
        let handles: Vec<_> = texts
            .iter()
            .map(|text| scope.spawn(|| text.split_whitespace().count()))
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).sum()
    })
}

fn main() {
    println!("{}", count_words(&["a b c", "d e", "f"]));
}
```

Output:
```text
6
```

`collect` in the middle is important. Without it, the lazy iterator would start one thread, join it, and only then start the next.

### Key points

- `thread::spawn` starts a thread, and `join` waits and returns its result.
- A spawned closure must own its data, so it usually needs `move`.
- `thread::scope` lets threads borrow, because they end with the scope.
- Start all threads first and join afterwards.
- For calculation, use about as many threads as cores.

### Questions

Question: Why does thread::spawn require a 'static closure, and how do scoped threads avoid it?
Answer: A spawned thread may live longer than the function that started it, so it must not borrow local data. thread::scope joins all its threads before it returns. So the compiler knows that borrowed data outlives them and allows plain references.

Question: What happens when a thread panics?
Answer: Only that thread ends. join returns an Err with the panic value, so the starting thread can react. If nobody joins, the panic is only printed. A panic in the main thread ends the program.

Question: Someone wrote `ids.iter().map(|id| thread::spawn(...)).map(|h| h.join())` and sees no speedup. Why?
Answer: Iterators are lazy and handle one item at a time. So each thread is started and joined before the next one starts. Collect the handles into a vector first, and join them in a second step.

## Share data with Arc, Mutex and RwLock
Several threads count finished orders in one number. If two of them read 5 at the same time and both write 6, one order is lost. In Rust you cannot write this bug by accident: two threads cannot both have a mutable reference. You need a type that hands out access to one thread at a time.

### Mutex

A `Mutex<T>` holds its data **inside**. The only way to the data is to take the lock.

```rust
use std::sync::{Arc, Mutex};
use std::thread;

fn main() {
    let total = Arc::new(Mutex::new(0));
    let mut handles = Vec::new();
    for _ in 0..4 {
        let total = Arc::clone(&total);
        handles.push(thread::spawn(move || {
            for _ in 0..1000 {
                *total.lock().unwrap() += 1;
            }
        }));
    }
    for handle in handles {
        handle.join().unwrap();
    }
    println!("{}", *total.lock().unwrap());
}
```

Output:
```text
4000
```

- `lock()` waits until the lock is free and returns a **guard**. You use the guard like a mutable reference.
- When the guard is dropped, the lock opens. There is no `unlock` to forget.
- `Arc` is `Rc` with an atomic counter. Each thread needs its own owner. The line `let total = Arc::clone(&total);` before `spawn` is a very common pattern.

In many languages, the lock and the data are separate, and only a comment says that they belong together. Here the compiler makes it impossible to touch the data without the lock.

With scoped threads you do not need the `Arc`. A plain `&Mutex<T>` can be borrowed.

### Hold the lock for a short time

The guard lives until the end of its scope, often longer than you think.

```rust
use std::sync::Mutex;

fn main() {
    let queue = Mutex::new(vec![3, 4]);

    let job = queue.lock().unwrap().pop();
    println!("{job:?}, free again: {}", queue.try_lock().is_ok());

    let guard = queue.lock().unwrap();
    println!("still {}, free: {}", guard.len(), queue.try_lock().is_ok());
    drop(guard);
    println!("free: {}", queue.try_lock().is_ok());
}
```

Output:
```text
Some(4), free again: true
still 1, free: false
free: true
```

In the first case, the guard is a temporary value and ends with the statement. A trap: in `match queue.lock().unwrap().pop() { ... }`, the temporary guard lives until the end of the **whole** match. The same holds for `while let Some(job) = queue.lock().unwrap().pop()`: the lock is held while the body works, so all other threads wait. Take the value out with a `let` first.

### Poisoning

If a thread panics while it holds the lock, the data may be half changed. The mutex is then **poisoned**, and `lock` returns an `Err` from then on. Most programs write `.unwrap()`, so the panic spreads. If you can repair or accept the data, `lock().unwrap_or_else(|e| e.into_inner())` goes on.

### Deadlocks are still possible

Rust prevents data races. It does not prevent two threads from waiting for each other. If thread one takes A and then B, and thread two takes B and then A, both can wait forever. Take locks always in the same order, and hold only one if you can. Locking the same `Mutex` twice in one thread also blocks or panics. It is not reentrant.

### RwLock

`RwLock<T>` allows many readers **or** one writer. It suits data that is read often and changed rarely, such as settings.

```rust
use std::collections::HashMap;
use std::sync::RwLock;

fn main() {
    let settings = RwLock::new(HashMap::from([("theme", "dark")]));
    {
        let a = settings.read().unwrap();
        let b = settings.read().unwrap();
        println!("{} {}", a["theme"], b.len());
    }
    settings.write().unwrap().insert("theme", "light");
    println!("{}", settings.read().unwrap()["theme"]);
}
```

Output:
```text
dark 1
light
```

It is not always faster than a `Mutex`, because managing the readers costs time too. If the locked part is short, a `Mutex` is often just as good.

### Wait for a condition

A worker should sleep until there is something to do. Asking again and again wastes the processor. A `Condvar` lets a thread sleep and another wake it:

```rust
use std::sync::{Condvar, Mutex};
use std::thread;

fn main() {
    let ready = Mutex::new(None);
    let changed = Condvar::new();
    thread::scope(|scope| {
        scope.spawn(|| {
            *ready.lock().unwrap() = Some("report");
            changed.notify_one();
        });
        let guard = ready.lock().unwrap();
        let guard = changed.wait_while(guard, |r| r.is_none()).unwrap();
        println!("got {:?}", *guard);
    });
}
```

Output:
```text
got Some("report")
```

`wait_while` gives the lock back while it sleeps and takes it again before it looks at the condition. It checks in a loop, because a thread can wake up without a reason. It also works if the value was set before the wait began. In most programs, a channel is easier. It is the subject of the next lesson.

### Exercise

Four threads each add their number (1 to 4) to a shared `Vec`. Afterwards print the sorted content. Use scoped threads.

### Solution

```rust
use std::sync::Mutex;
use std::thread;

fn main() {
    let numbers = Mutex::new(Vec::new());
    thread::scope(|scope| {
        for n in 1..=4 {
            let numbers = &numbers;
            scope.spawn(move || numbers.lock().unwrap().push(n));
        }
    });
    let mut numbers = numbers.into_inner().unwrap();
    numbers.sort();
    println!("{numbers:?}");
}
```

Output:
```text
[1, 2, 3, 4]
```

`move` is needed for `n`. So that it does not move the mutex too, we first make a reference and move that. `into_inner` takes the data out once nobody shares it any more.

### Key points

- `Mutex<T>` owns its data, and the guard from `lock` is the only access and opens the lock when dropped.
- `Arc` gives several threads ownership, and `Arc<Mutex<T>>` is the usual pair.
- Keep guards short, and beware of guards that live through a whole `match` or `while let`.
- A panic while holding a lock poisons it.
- Data races are impossible in safe Rust, and deadlocks are not.

### Questions

Question: Why do you need both Arc and Mutex to share a counter between spawned threads?
Answer: They solve different problems. Arc gives each thread an owner, so the counter lives as long as anyone needs it. Mutex allows changes by one thread at a time. Arc alone gives only shared, read-only access.

Question: What is lock poisoning?
Answer: If a thread panics while it holds a Mutex, the data might be in a broken state. The lock is marked as poisoned, and later calls to lock return an error. You can let the panic spread with unwrap, or take the data with into_inner on the error and repair it.

Question: Which concurrency bugs does Rust prevent, and which not?
Answer: Safe Rust prevents data races, because shared changing access needs a type such as Mutex or an atomic. It does not prevent deadlocks, starvation or wrong ordering of separate steps, for example reading a value, releasing the lock and then writing a result that is out of date.

Question: Workers use `while let Some(job) = queue.lock().unwrap().pop() { run(job) }`, and only one works at a time. Why?
Answer: The guard is a temporary in the condition and lives until the end of the loop body. So the lock is held while the job runs. Take the job with a separate let statement inside a loop, so the guard is dropped before the work begins.

## Channels between threads
Shared data with locks asks every reader of the code to think about all threads at once. Often there is a simpler way: one thread sends finished pieces to another, and each piece has only one owner at a time. A **channel** does this.

```rust
use std::sync::mpsc;
use std::thread;

fn main() {
    let (sender, receiver) = mpsc::channel();
    thread::spawn(move || {
        for name in ["users", "orders"] {
            sender.send(format!("{name} loaded")).unwrap();
        }
    });
    for message in receiver {
        println!("{message}");
    }
    println!("all done");
}
```

Output:
```text
users loaded
orders loaded
all done
```

`send` **moves** the value into the channel. The sending thread cannot use it any more, so there is nothing to protect with a lock. The loop over the receiver waits for the next message and ends when all senders are dropped.

### Several senders

`mpsc` means "multiple producer, single consumer". Clone the sender for each thread.

```rust
use std::sync::mpsc;
use std::thread;

fn main() {
    let (sender, receiver) = mpsc::channel();
    for id in 1..=3 {
        let sender = sender.clone();
        thread::spawn(move || {
            sender.send((id, id * id)).unwrap();
        });
    }
    drop(sender);
    let mut results: Vec<(i32, i32)> = receiver.iter().collect();
    results.sort();
    println!("{results:?}");
}
```

Output:
```text
[(1, 1), (2, 4), (3, 9)]
```

The line `drop(sender)` matters. The original sender still exists in `main`. Without the `drop`, the receiver would wait forever for a message that nobody sends. A program that hangs at the end usually has such a forgotten sender.

The messages arrive in any order. So we send the id with the result and sort.

### Which errors can happen

| Call | Result |
|---|---|
| `send(x)` | `Err` if the receiver is gone, and the error contains x |
| `recv()` | waits; `Err` if all senders are gone and nothing is left |
| `try_recv()` | returns at once, `Empty` or `Disconnected` |
| `recv_timeout(d)` | waits at most this long |

A failed `send` is a useful signal: nobody listens any more, so the worker can stop.

### A limit gives backpressure

`channel()` has no limit. If the sender is faster than the receiver, messages pile up until memory runs out. `sync_channel(n)` holds at most `n` messages. A further `send` waits until there is room. So a fast producer is slowed to the speed of the consumer. This is called **backpressure**.

```rust
use std::sync::mpsc::{sync_channel, TrySendError};

fn main() {
    let (sender, receiver) = sync_channel(2);
    sender.send("a").unwrap();
    sender.send("b").unwrap();
    match sender.try_send("c") {
        Err(TrySendError::Full(item)) => println!("full, {item} rejected"),
        other => println!("{other:?}"),
    }
    println!("{:?}", receiver.recv());
    println!("{:?}", sender.try_send("c"));
}
```

Output:
```text
full, c rejected
Ok("a")
Ok(())
```

`try_send` does not wait. With it you can reject work when you are overloaded. With a limit of 0, sender and receiver must meet for every message.

### A worker pool

Several workers should take jobs from one queue. The standard receiver has a single owner, so share it behind a mutex:

```rust
use std::sync::{mpsc, Arc, Mutex};
use std::thread;

fn main() {
    let (job_sender, jobs) = mpsc::channel::<u32>();
    let (result_sender, results) = mpsc::channel();
    let jobs = Arc::new(Mutex::new(jobs));

    for _ in 0..3 {
        let jobs = Arc::clone(&jobs);
        let results = result_sender.clone();
        thread::spawn(move || loop {
            let job = jobs.lock().unwrap().recv();
            match job {
                Ok(n) => results.send(n * 2).unwrap(),
                Err(_) => break,
            }
        });
    }
    drop(result_sender);
    for n in 1..=5 {
        job_sender.send(n).unwrap();
    }
    drop(job_sender);

    let mut all: Vec<u32> = results.iter().collect();
    all.sort();
    println!("{all:?}");
}
```

Output:
```text
[2, 4, 6, 8, 10]
```

`let job = ...;` on its own line releases the lock before the work starts. The end works like a chain: dropping `job_sender` ends the workers, the workers drop their result senders, and the last loop ends.

The crates `crossbeam-channel` and `flume` have receivers that can be cloned, and crossbeam also has a `select!` that waits for several channels at once.

### Channel or mutex?

- Use a **channel** to hand over work or results, when each piece belongs to one side at a time, and for pipelines.
- Use a **mutex** for shared state that everybody reads and changes, such as a cache or a counter.
- A thread that owns the state and receives commands over a channel is a third way. This is the idea of an actor.

### Exercise

Build a pipeline of two threads. The first sends the numbers 1 to 5. The second receives them, multiplies by 10 and sends them on. `main` prints the sum.

### Solution

```rust
use std::sync::mpsc;
use std::thread;

fn main() {
    let (first_out, second_in) = mpsc::channel();
    let (second_out, results) = mpsc::channel();
    thread::spawn(move || {
        for n in 1..=5 {
            first_out.send(n).unwrap();
        }
    });
    thread::spawn(move || {
        for n in second_in {
            second_out.send(n * 10).unwrap();
        }
    });
    println!("{}", results.iter().sum::<i32>());
}
```

Output:
```text
150
```

Because of `move`, each sender belongs to its thread and is dropped when the thread ends. So every loop ends by itself.

### Key points

- `send` moves a value to the receiver, so no data is shared.
- The receiver's loop ends when all senders are dropped, so drop the original one after cloning.
- `sync_channel(n)` limits the queue and slows down a fast sender.
- Use channels to hand over work, and a mutex for shared state.

### Questions

Question: A program with a channel hangs at the end in the receiving loop. What is the likely cause?
Answer: A sender is still alive, often the original one in main that was only cloned for the threads. The loop ends only when all senders are dropped. Drop the original sender after starting the threads.

Question: Why is it safe to send a Vec through a channel without a lock?
Answer: send moves the vector, so the sending thread loses access and the receiver becomes the only owner. Two threads never have access at the same time, so a data race is impossible. Only the small head of the vector is moved, not its items.

Question: What is backpressure, and how do you get it with std channels?
Answer: Backpressure means that a slow consumer slows down the producer, so work does not pile up. Use sync_channel with a limit. send then waits when the queue is full, and try_send lets you reject the work.

## Send, Sync and atomics
How does the compiler know that an `Rc` must not go to another thread, but an `Arc` may? There is no list in the compiler. Two traits without methods carry this knowledge.

- A type is **Send** if its values may be moved to another thread.
- A type is **Sync** if a shared reference to it may be used by several threads at once. In short: `T` is `Sync` when `&T` is `Send`.

They are **marker traits**. The compiler gives them to your types automatically, if all fields have them. `thread::spawn` asks for `Send`, and that is the whole mechanism.

| Type | Send | Sync | Why |
|---|---|---|---|
| `i32`, `String`, `Vec<T>` | yes | yes | plain owned data |
| `Rc<T>` | no | no | its counter is not atomic |
| `Cell<T>`, `RefCell<T>` | yes | no | changes through `&` without protection |
| `Arc<T>` | yes | yes | if T is `Send` and `Sync` |
| `Mutex<T>` | yes | yes | if T is `Send` |
| `MutexGuard<T>` | no | if T is `Sync` | must be unlocked by the same thread |
| raw pointers | no | no | nobody knows what they point at |

Look at `RefCell`. It may move to another thread, because then only that thread has it. It may not be shared. And look at `Mutex<T>`: it turns a type that is only `Send` into one that is also `Sync`.

You can ask the compiler with a small function:

```rust
use std::cell::RefCell;
use std::sync::{Arc, Mutex};

fn assert_send<T: Send>(_: &T) {}
fn assert_sync<T: Sync>(_: &T) {}

fn main() {
    let cell = RefCell::new(1);
    assert_send(&cell);
    let shared = Arc::new(Mutex::new(cell));
    assert_send(&shared);
    assert_sync(&shared);
    println!("all fine");
}
```

Output:
```text
all fine
```

Add `assert_sync(&cell)` with a plain `RefCell`, and it does not compile: "`RefCell<i32>` cannot be shared between threads safely". The error names the type and explains which bound needs it. If your own struct is refused, look for the field that causes it, often an `Rc` or a raw pointer.

You can write `unsafe impl Send for MyType {}` by hand, for example for a wrapper around a C library. With that you promise what the compiler cannot check.

### Atomics

A lock for a single number is a bit much. The types in `std::sync::atomic` change a number in one step that no other thread can interrupt.

```rust
use std::sync::atomic::{AtomicU32, Ordering};
use std::thread;

static VISITS: AtomicU32 = AtomicU32::new(0);

fn main() {
    thread::scope(|scope| {
        for _ in 0..4 {
            scope.spawn(|| {
                for _ in 0..1000 {
                    VISITS.fetch_add(1, Ordering::Relaxed);
                }
            });
        }
    });
    println!("{}", VISITS.load(Ordering::Relaxed));
}
```

Output:
```text
4000
```

`fetch_add` adds and returns the old value. It takes `&self`, so a `static` works without a lock. Note that `load` followed by `store` is **two** steps, and another thread can come between them. Use one operation, such as `fetch_add`, `swap` or `compare_exchange`.

`compare_exchange(old, new, ...)` writes `new` only if the value is still `old`. With it, you can build any single update as a loop. `fetch_update` writes this loop for you:

```rust
use std::sync::atomic::{AtomicU32, Ordering::SeqCst};

fn take_seat(free: &AtomicU32) -> bool {
    free.fetch_update(SeqCst, SeqCst, |n| n.checked_sub(1)).is_ok()
}

fn main() {
    let free = AtomicU32::new(2);
    println!("{} {}", take_seat(&free), take_seat(&free));
    println!("{} {}", take_seat(&free), free.load(SeqCst));
}
```

Output:
```text
true true
false 0
```

### Orderings

Each operation takes an `Ordering`. It says what other threads may conclude about **other** memory when they see the value.

| Ordering | Guarantee | Use |
|---|---|---|
| `Relaxed` | only this value changes in one step | counters |
| `Release` (store) | everything written before it becomes visible | "data is ready" |
| `Acquire` (load) | sees everything written before the matching `Release` | "is data ready?" |
| `AcqRel` | both, for read and write in one | locks |
| `SeqCst` | also one common order of all `SeqCst` operations | when unsure |

A typical pair: one thread fills a buffer and then stores `true` with `Release`. Another loads the flag with `Acquire`. If it sees `true`, it also sees the filled buffer. With `Relaxed`, it might not.

If you do not know which one you need, take `SeqCst`, or better a `Mutex`. Code with several atomics that depend on each other is very easy to get wrong.

### When to use which

- One number, one flag: an atomic.
- Several values that must fit together: a `Mutex`.
- A stop signal for worker threads: `AtomicBool`.
- A value that is set once: `OnceLock` or `LazyLock`.

### Exercise

Write a function `next_id()` that returns 1, 2, 3 and so on, and can be called from any thread. Show that 400 calls from four threads give 400 different ids.

### Solution

```rust
use std::collections::HashSet;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::thread;

fn next_id() -> u64 {
    static LAST: AtomicU64 = AtomicU64::new(0);
    LAST.fetch_add(1, Ordering::Relaxed) + 1
}

fn main() {
    let ids = Mutex::new(HashSet::new());
    thread::scope(|scope| {
        for _ in 0..4 {
            scope.spawn(|| {
                for _ in 0..100 {
                    ids.lock().unwrap().insert(next_id());
                }
            });
        }
    });
    println!("{} {}", ids.lock().unwrap().len(), next_id());
}
```

Output:
```text
400 401
```

`Relaxed` is enough, because only the number itself matters and no other data depends on it.

### Key points

- `Send` means that a value may move to another thread, and `Sync` that it may be shared by reference.
- The compiler works out both from the fields, so an `Rc` inside makes a struct neither.
- `Mutex<T>` makes a `Send` type shareable.
- Atomics change one number in a single step, and `load` plus `store` does not.
- `Release` and `Acquire` publish other data, and `Relaxed` is for plain counters.

### Questions

Question: What do Send and Sync mean, and who implements them?
Answer: Send means that a value can be moved to another thread. Sync means that a shared reference can be used from several threads. They have no methods, and the compiler implements them automatically when all fields qualify. Implementing them by hand is unsafe.

Question: Why is Rc not Send?
Answer: Its owner counter is changed without atomic operations. If two threads cloned or dropped an Rc at the same time, updates could get lost, and the value might be freed too early or never. Arc uses an atomic counter and is allowed.

Question: RefCell is Send but not Sync. What does that allow?
Answer: You may move a RefCell to another thread, since then only that thread uses it. You may not share a reference between threads, because its borrow counter is not protected. To share it, use a Mutex or RwLock in its place.

Question: When is Ordering::Relaxed enough?
Answer: When only the atomic value itself matters, such as a statistics counter or an id generator. As soon as the value tells another thread that other data is ready, you need Release for the store and Acquire for the load.
