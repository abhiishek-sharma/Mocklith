---
title: Async programming
level: advanced
---

## Futures do nothing until polled
A chat server holds ten thousand open connections. Nearly all of them are silent at any moment. A thread for each one would cost gigabytes of memory for stacks and much time for switching. **Async** code lets a few threads serve many tasks that mostly wait.

To use it well in Rust, you should know what happens inside. Other languages start an async function when you call it. Rust does not.

```rust
use std::future::Future;
use std::pin::pin;
use std::task::{Context, Poll, Waker};

async fn load() -> u32 {
    println!("running");
    42
}

fn main() {
    let mut future = pin!(load());
    println!("created");
    let mut context = Context::from_waker(Waker::noop());
    if let Poll::Ready(value) = future.as_mut().poll(&mut context) {
        println!("value {value}");
    }
}
```

Output:
```text
created
running
value 42
```

Calling `load()` ran nothing. It returned a **future**: a value that describes work that is not finished yet. The work goes on only when somebody calls `poll`.

### The Future trait

```rust
pub trait Future {
    type Output;
    fn poll(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Self::Output>;
}
```

`poll` means "go as far as you can". It returns one of two answers:

- `Poll::Ready(value)`: finished, here is the result.
- `Poll::Pending`: I must wait. I have arranged that somebody calls the **waker** when it is worth trying again.

The waker is in the `Context`. For a network connection, the runtime registers the socket with the operating system. When data arrives, it calls `wake`, and the future is polled again. Nobody asks in a loop, and a waiting task costs no processor time.

### async fn and await

The compiler turns an `async fn` into a state machine, an enum with one state per place where it can wait. `.await` polls the inner future. If that is not ready, the outer function returns `Pending` too and remembers where it stopped, with all local variables that are still needed. At the next poll it goes on from there.

Here is a small future of our own that is ready only at the third poll, and a simple **executor** that drives it:

```rust
use std::future::Future;
use std::pin::{pin, Pin};
use std::sync::Arc;
use std::task::{Context, Poll, Wake, Waker};
use std::thread::{self, Thread};

struct Countdown(u32);

impl Future for Countdown {
    type Output = &'static str;

    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>)
        -> Poll<Self::Output> {
        if self.0 == 0 {
            return Poll::Ready("go");
        }
        println!("{}", self.0);
        self.0 -= 1;
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}

struct ThreadWaker(Thread);

impl Wake for ThreadWaker {
    fn wake(self: Arc<Self>) {
        self.0.unpark();
    }
}

fn block_on<F: Future>(future: F) -> F::Output {
    let mut future = pin!(future);
    let waker = Waker::from(Arc::new(ThreadWaker(thread::current())));
    let mut context = Context::from_waker(&waker);
    loop {
        match future.as_mut().poll(&mut context) {
            Poll::Ready(value) => return value,
            Poll::Pending => thread::park(),
        }
    }
}

fn main() {
    let text = block_on(async {
        let word = Countdown(2).await;
        format!("{word}!")
    });
    println!("{text}");
}
```

Output:
```text
2
1
go!
```

`block_on` polls. On `Pending` it puts the thread to sleep with `park`, and the waker wakes it with `unpark`. A real runtime does the same for many tasks and connects the wakers to the operating system. If a future returned `Pending` without arranging a wake, the program would sleep forever. That is a typical bug in futures written by hand.

### Why Pin?

The state machine may hold a reference into **itself**, for example to a local buffer that is used across an await. If such a value moved in memory, the reference would point to the old place. `Pin<&mut F>` is a promise that the value will not move again. In daily work you meet it rarely. `Box::pin(future)` or `pin!(future)` creates one when a function asks for it. Most types do not care about being moved. They are `Unpin`.

### Rust brings no runtime

The language has `async` and `await`, and the standard library has the `Future` trait. The executor, timers and sockets come from a library. The most common one is Tokio. On small devices, others are used. That keeps Rust usable where there is no operating system.

### What this design means

- A future that nobody awaits does nothing. The compiler warns about it.
- There is no hidden allocation for each await. The state of the whole call chain lies in one value.
- To cancel a future, you drop it.
- Between two awaits, nothing can interrupt the code. A long calculation holds the thread.

### Exercise

What does this program print? Explain the order. `async fn step(n: u32) { println!("step {n}"); }`, and in an async block: `let a = step(1); let b = step(2); b.await; a.await;`.

### Solution

It prints `step 2` and then `step 1`. The calls only create the futures. Their bodies run when they are awaited, and `b` is awaited first. Here it is with a tiny driver that polls once, which is enough because nothing waits:

```rust
use std::future::Future;
use std::pin::pin;
use std::task::{Context, Waker};

async fn step(n: u32) {
    println!("step {n}");
}

fn main() {
    let mut all = pin!(async {
        let a = step(1);
        let b = step(2);
        b.await;
        a.await;
    });
    let mut context = Context::from_waker(Waker::noop());
    let done = all.as_mut().poll(&mut context).is_ready();
    println!("{done}");
}
```

Output:
```text
step 2
step 1
true
```

### Key points

- Calling an `async fn` only creates a future. It runs when it is polled, usually through `.await`.
- `poll` returns `Ready` or `Pending`, and on `Pending` a waker must be registered.
- The compiler turns async functions into state machines without a stack of their own.
- `Pin` promises that a future does not move, because it may point into itself.
- The runtime comes from a library such as Tokio.

### Questions

Question: You call an async function and do not await it. What happens?
Answer: Nothing in its body runs. The call only creates a future, and a future makes progress only when it is polled, by an await or by an executor. The compiler warns that the future is unused.

Question: What is the job of a waker?
Answer: When a future returns Pending, it keeps the waker from the context. When the event arrives, such as data on a socket, the waker tells the executor to poll this task again. So the executor does not need to ask all tasks in a loop.

Question: Why does Pin exist?
Answer: An async state machine can contain references to its own fields, because local variables are kept across await points. Moving it would make these references wrong. Pin guarantees that the value stays at its address once it has been polled.

Question: Why does the standard library not contain an async runtime?
Answer: Needs differ too much: a web server wants many threads and sockets, and a small device has not even an operating system. So the language defines only the Future trait and the syntax, and libraries provide executors, timers and network types.

## Async in practice with Tokio
Tokio is the runtime that most Rust services use. It contains an executor with several threads, timers, network types, channels and locks for async code. The examples in this lesson need a project with this dependency:

```toml
[dependencies]
tokio = { version = "1", features = ["full"] }
```

### Start the runtime

```rust
use std::time::Duration;
use tokio::time::sleep;

async fn load(name: &str) -> String {
    sleep(Duration::from_millis(100)).await;
    format!("{name} loaded")
}

#[tokio::main]
async fn main() {
    let users = load("users").await;
    let orders = load("orders").await;
    println!("{users}, {orders}");
}
```

`#[tokio::main]` rewrites `main`: it creates a runtime and runs the async body in it. `tokio::time::sleep` gives the thread back while it waits. This program takes about 200 milliseconds, because the second load starts after the first. **Await one after the other is sequential.** Async alone makes nothing faster.

### Run things at the same time

`join!` drives several futures together, in the same task:

```rust
let (users, orders) = tokio::join!(load("users"), load("orders"));
```

This takes about 100 milliseconds. `try_join!` does the same for futures with a `Result` and stops at the first error.

`tokio::spawn` starts a new **task**. The runtime runs it independently, perhaps on another thread. A task is like a very cheap thread.

```rust
let handle = tokio::spawn(async move { load("prices").await });
match handle.await {
    Ok(text) => println!("{text}"),
    Err(error) => println!("task failed: {error}"),
}
```

The handle gives the result. It is an `Err` if the task panicked or was aborted. If you drop the handle, the task goes on without anyone watching. A spawned future must be `Send` and `'static`, for the same reasons as with threads. For many tasks, `JoinSet` collects them, returns results as they finish and aborts the rest when it is dropped.

| Tool | Runs | Use |
|---|---|---|
| `a.await; b.await` | one after the other | b needs the result of a |
| `join!(a, b)` | together, same task | a fixed, small number |
| `spawn` | independent task | background work, one per connection |
| `JoinSet` | many tasks | a varying number |

### Limit the number

Ten thousand requests at once can bring down the service that you call. A `Semaphore` hands out a fixed number of permits:

```rust
use std::sync::Arc;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;

async fn load_all(names: Vec<String>) -> Vec<String> {
    let permits = Arc::new(Semaphore::new(10));
    let mut tasks = JoinSet::new();
    for name in names {
        let permits = Arc::clone(&permits);
        tasks.spawn(async move {
            let _permit = permits.acquire_owned().await.unwrap();
            load(&name).await
        });
    }
    let mut results = Vec::new();
    while let Some(result) = tasks.join_next().await {
        results.push(result.unwrap());
    }
    results
}
```

Each task waits for a permit and gives it back when `_permit` is dropped. The results come in the order in which tasks finish.

### Never block the thread

A runtime has only a few worker threads. Code that does not reach an `.await` for a long time keeps one of them, and all other tasks on it stand still. Typical blockers are `std::thread::sleep`, `std::fs` functions on slow disks, a synchronous database driver and long calculations.

- Use the async version: `tokio::time::sleep`, `tokio::fs`, an async driver.
- Put blocking code into `tokio::task::spawn_blocking(|| ...).await`, which runs it on a separate pool of threads.
- For heavy calculation, use a pool such as rayon and send the result back over a channel.

A rule of thumb: between two awaits there should be less than about 100 microseconds of work.

### Locks across await

```rust
let mut cache = state.lock().unwrap();   // std::sync::Mutex
let value = fetch().await;               // guard still alive: bad
cache.insert(key, value);
```

While this task waits, it holds the lock. Another task on the same thread may want it and block the thread, so nobody can finish. The compiler often stops you, because a standard guard is not `Send`, and the task cannot be spawned. The repair is to lock after the await, for a short time:

```rust
let value = fetch().await;
state.lock().unwrap().insert(key, value);
```

A standard `Mutex` is fine in async code, as long as no await lies inside. `tokio::sync::Mutex` may be held across an await. It is slower and is needed only for things like one shared connection.

### Channels in Tokio

| Channel | Shape |
|---|---|
| `mpsc` | many senders, one receiver, with a limit |
| `oneshot` | one value, once, for an answer |
| `broadcast` | every receiver gets every message |
| `watch` | receivers see only the latest value, good for settings and stop signals |

### Exercise

A handler loads a user, then the user's orders, then the weather. Each call takes 100 milliseconds. The orders need the user's id. How fast can it be, and how do you write it?

### Solution

The weather needs nothing, so it can run next to the chain of user and orders. The total is about 200 milliseconds and not 300.

```rust
let account = async {
    let user = load_user(id).await?;
    let orders = load_orders(user.id).await?;
    Ok::<_, AppError>((user, orders))
};
let ((user, orders), weather) =
    tokio::try_join!(account, load_weather())?;
```

An `async` block groups the dependent steps into one future. `Ok::<_, AppError>` tells the compiler the error type of the block.

### Key points

- Awaiting one future after the other is sequential. Use `join!`, `spawn` or `JoinSet` to overlap them.
- A spawned task needs a `Send` and `'static` future, and its handle reports a panic.
- Never block a worker thread. Use async versions or `spawn_blocking`.
- Do not hold a standard lock guard across an await.
- Limit parallel work with a semaphore.

### Questions

Question: You changed a function to async, but it is not faster. Why?
Answer: Awaiting calls one after the other is still sequential. Async only allows other work during the waiting. To gain time, start independent calls together with join! or spawn tasks.

Question: What is the difference between join! and tokio::spawn?
Answer: join! polls several futures inside the current task, so they can borrow local data and run interleaved on one thread. spawn creates an independent task that may run on another thread, so it needs owned, Send data, and it keeps running if the caller goes on.

Question: Every few minutes all requests of an async service stall for a second. What do you look for?
Answer: Something blocks the worker threads: a synchronous call, a long calculation, or a lock held for long. I would look for std::fs, std::thread::sleep and drivers without async, and check with tokio-console or logs which task runs long. The repair is an async version or spawn_blocking.

Question: When is std::sync::Mutex fine in async code, and when do you need tokio::sync::Mutex?
Answer: The standard one is fine and faster when the lock is held only for a short piece of code without an await. The Tokio one is needed when the guard must stay alive across an await, for example for one shared connection.

## Timeouts, select and cancellation
A server that calls another service must expect it to hang. Without a limit, waiting requests pile up until the server fails as well. So waiting always needs an end: a timeout, a stop signal or a cancelled request.

### Timeout

```rust
use std::time::Duration;
use tokio::time::timeout;

async fn price_or_default(id: u32) -> u32 {
    match timeout(Duration::from_millis(300), fetch_price(id)).await {
        Ok(Ok(price)) => price,
        Ok(Err(_)) => 0, // the call failed
        Err(_) => 0,     // the time ran out
    }
}
```

`timeout` wraps a future. If the time is over first, you get an `Err`, and the inner future is dropped. There are two layers of `Result`: one for the time, and one for the call itself.

### select!

`select!` waits for several futures, runs the branch of the first one that is ready, and **drops the others**.

```rust
use tokio::sync::{mpsc, watch};

async fn worker(
    mut jobs: mpsc::Receiver<String>,
    mut stop: watch::Receiver<bool>,
) {
    loop {
        tokio::select! {
            Some(job) = jobs.recv() => println!("run {job}"),
            Ok(()) = stop.changed() => {
                println!("stopping");
                break;
            }
            else => break,
        }
    }
}
```

A branch whose pattern does not fit is switched off for this round. The `else` branch runs when no branch is left, here when the job channel is closed and the stop sender is gone. If several branches are ready, one is chosen at random, so none is starved. Write `biased;` as the first line to check them from top to bottom.

### Cancelling means dropping

In Rust, any future can be cancelled at any await, simply because its owner drops it. This happens with a timeout, in `select!`, when a client closes its connection, or with `handle.abort()`. The code after that await never runs. Local values are dropped, so files close and locks open.

You can see it without a runtime. We poll a future once and then drop it:

```rust
use std::future::Future;
use std::pin::Pin;
use std::task::{Context, Poll, Waker};

struct Guard;

impl Drop for Guard {
    fn drop(&mut self) {
        println!("cleaned up");
    }
}

struct Never;

impl Future for Never {
    type Output = ();
    fn poll(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<()> {
        Poll::Pending
    }
}

async fn save() {
    let _guard = Guard;
    println!("step 1");
    Never.await;
    println!("step 2");
}

fn main() {
    let mut task = Box::pin(save());
    let mut context = Context::from_waker(Waker::noop());
    let state = task.as_mut().poll(&mut context);
    println!("pending: {}", state.is_pending());
    drop(task);
    println!("end");
}
```

Output:
```text
step 1
pending: true
cleaned up
end
```

`step 2` never happened. If step 1 had taken money from one account and step 2 had added it to another, the data would now be wrong.

### Cancel safety

A function is **cancel safe** if dropping it at an await loses nothing. This matters in a `select!` inside a loop, where the losing future is dropped in each round.

- `mpsc::Receiver::recv` is cancel safe: a message is either still in the channel or was returned to you.
- Reading an exact number of bytes with `read_exact` is not: bytes that were already read are lost with the dropped future.

Ways to write robust code:

1. Keep steps that belong together free of awaits, or put them into one database transaction, which rolls back when it is dropped.
2. Run work that must finish in its own task with `spawn`. Dropping the waiting side does not stop a spawned task.
3. Create a long future once, outside the loop, and poll it by reference, with `tokio::pin!` and `&mut future`.

```rust
let work = long_download();
tokio::pin!(work);
loop {
    tokio::select! {
        result = &mut work => break result,
        _ = ticker.tick() => println!("still working"),
    }
}
```

Here the download is not started again at every tick.

### A clean stop

A good service does not end in the middle of a request:

1. Wait for the signal, for example with `tokio::signal::ctrl_c()`, or a termination signal from the platform.
2. Stop accepting new connections.
3. Tell the tasks, through a `watch` channel or a `CancellationToken` from `tokio-util`.
4. Wait for them with a time limit, then end.

### Streams

A **stream** is the async version of an iterator: a row of values that arrive over time. The usual loop is `while let Some(item) = stream.next().await`. The trait `Stream` and its helpers come from the crates `futures` or `tokio-stream`. `buffer_unordered(10)` is a very useful one: it runs up to ten futures of a stream at the same time.

### Async functions in traits

You can write `async fn` in a trait. Such a trait works well with generics. It cannot be used directly as `dyn Trait`. For that, many projects use the `async-trait` crate, which puts each future into a `Box`.

### Exercise

A handler charges a card with `charge().await` and then writes `save_order().await`. Users who close the browser during the request are sometimes charged without an order. Explain it and repair it.

### Solution

When the connection closes, the framework drops the handler's future. If that happens at the second await, the charge is done and the order is missing. Move both steps into a task that does not depend on the connection:

```rust
let handle = tokio::spawn(async move {
    let receipt = charge(&order).await?;
    save_order(&order, &receipt).await
});
let result = handle.await;
```

Now only the waiting is cancelled. A crash of the server can still come between the steps. So the full solution first saves the order as "pending", uses an idempotency key for the charge, and has a job that completes unfinished orders.

### Key points

- Give every wait on another system a time limit with `timeout`.
- `select!` runs the first ready branch and drops the others.
- Cancelling is dropping, and it can happen at every await.
- Work that must finish belongs in its own task or in a transaction.
- Stop a service in steps: no new work, signal the tasks, wait with a limit.

### Questions

Question: How do you cancel an async operation in Rust, and what happens to its code?
Answer: You drop the future, or abort the task that runs it. The code stops at the await where it was waiting and never continues. Local variables are dropped, so cleanup in Drop runs, but later steps do not.

Question: What does cancel safe mean?
Answer: A future is cancel safe if it can be dropped at any await and nothing is lost. Receiving from a Tokio mpsc channel is cancel safe. Reading an exact number of bytes is not, since part of the data may already be taken. It matters most in select! inside a loop.

Question: How do you run something in select! repeatedly without starting it again each round?
Answer: Create the future once before the loop, pin it with tokio::pin!, and use &mut future in the branch. select! then polls the same future each round, and only the reference is dropped.

Question: How would you shut down an async server without losing requests?
Answer: On the signal, stop accepting connections, and tell running tasks through a watch channel or cancellation token. Wait until they finish, with a time limit shorter than the platform's kill limit, then close pools and exit.
