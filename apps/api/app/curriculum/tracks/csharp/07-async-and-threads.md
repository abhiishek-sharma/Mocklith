---
title: Asynchronous code and threads
level: advanced
---

## async and await in daily use
A program that asks a web service waits perhaps 50 milliseconds for the answer. For a processor that is an eternity. If a thread just stands there, it costs memory and does nothing. A server with a few hundred such threads stops answering, although its processor is idle.

**Asynchronous** code gives the thread back while it waits. In C# you write it almost like normal code.

```csharp
using System;
using System.Threading.Tasks;

Console.WriteLine("start");
Task<int> pending = LoadAsync();
Console.WriteLine("caller continues");
Console.WriteLine(await pending);

static async Task<int> LoadAsync()
{
    Console.WriteLine("runs until the first wait");
    await Task.Delay(100);
    return 42;
}
```

Output:
```text
start
runs until the first wait
caller continues
42
```

- A `Task` stands for work that will be finished later. `Task<int>` will have an `int` as its result.
- `async` in front of a method allows `await` in it.
- `await` means: if the work is not finished, leave this method now, and continue here when it is done. The value of the `await` expression is the result.
- By convention the names end in `Async`.

The method runs like any other until the first `await` on something unfinished. Only then does the caller continue. So a method that is `async` but calculates for ten seconds before its first `await` blocks its caller for ten seconds.

### What it gives and what not

One request does not get faster. The wait takes as long as before. But the server can handle many more requests with the same threads, and in a desktop program the window stays alive.

| Work | Tool |
|---|---|
| waiting for network, disk, database | `await` on an `...Async` method |
| calculating for a long time in a desktop program | `await Task.Run(() => Calculate())` |
| calculating in a web server | just calculate; `Task.Run` only moves it to another thread |

### Several things at once

Starting a task and waiting for it are two steps. Use that when things are independent:

```csharp
using System;
using System.Diagnostics;
using System.Threading.Tasks;

var watch = Stopwatch.StartNew();
Task<string> user = FetchAsync("user");
Task<string> orders = FetchAsync("orders");
Task<string> news = FetchAsync("news");
string[] all = await Task.WhenAll(user, orders, news);
Console.WriteLine(string.Join(" ", all));
Console.WriteLine(watch.ElapsedMilliseconds < 850);

static async Task<string> FetchAsync(string name)
{
    await Task.Delay(300);
    return name.ToUpperInvariant();
}
```

Output:
```text
USER ORDERS NEWS
True
```

Three waits of 300 ms take about 300 ms together. If you write `await FetchAsync("user")` and then the next one, they take 900. This is the most common missed chance in asynchronous code. `Task.WhenAll` keeps the order of its arguments in the results.

### The rules

1. **Async all the way.** Never call `.Result`, `.Wait()` or `.GetAwaiter().GetResult()` on a task that is not finished. In desktop programs it can freeze the program for ever. In servers it blocks threads, which was the very thing to avoid.
2. **Never `async void`**, except for event handlers. The caller cannot wait for it, and an exception in it ends the program.
3. **Do not forget the `await`.** `SaveAsync();` alone starts the work, and nobody sees its errors. The compiler warns inside async methods.
4. **Pass a `CancellationToken`** on, as the lesson after the next shows.
5. Do not mark a method `async` if it has nothing to wait for.

### Exceptions

An exception in an async method is stored in the task and thrown at the `await`. So a normal `try` around the `await` catches it. A `try` around the start alone does not.

```csharp
Task save = SaveAsync(order);   // an error is stored here
try
{
    await save;                 // and comes out here
}
catch (IOException e)
{
    log.LogError(e, "Saving failed");
}
```

> `using var stream = ...; return ReadAsync(stream);` without `await` closes the stream before the reading is done. Inside `using` or `try`, always write `return await`.

### Exercise

`DescribeAsync(int id)` needs the name, which takes 100 ms, and then the price for this name, which takes 100 ms, and independently the stock for the id, which takes 100 ms. Write it so that it takes about 200 ms.

### Solution

```csharp
using System;
using System.Threading.Tasks;

Console.WriteLine(await DescribeAsync(7));

static async Task<string> DescribeAsync(int id)
{
    Task<int> stock = Later(id * 2);
    string name = await Later("pen");
    int price = await Later(name.Length * 100);
    return $"{name} {price} ({await stock} left)";
}

static async Task<T> Later<T>(T value)
{
    await Task.Delay(100);
    return value;
}
```

Output:
```text
pen 300 (14 left)
```

The stock is started first and waits in the background. Name and price depend on each other, so they come one after another. When the price is there, the stock has long been ready, and its `await` costs nothing.

### Key points

- `await` gives the thread back while it waits, and does not make one task faster.
- Start independent work first, then wait for all of it.
- Never block on a task with `.Result` or `.Wait()`.
- Exceptions come out at the `await`.
- `async void` is only for event handlers.

### Questions

Question: Does async make a program faster?
Answer: A single operation takes as long as before. The gain is that no thread is blocked while waiting, so a server handles more requests and a user interface stays responsive. Independent waits can also overlap, which shortens the total.

Question: What is the difference between await Task.WhenAll(a, b) and awaiting a and then b?
Answer: If both tasks were already started, they run at the same time in both cases. WhenAll waits for all of them and collects the results and errors. The real mistake is to start the second one only after the first was awaited.

Question: Why is async void dangerous?
Answer: The caller gets no task, so it cannot wait for the end or catch exceptions. An exception goes to the synchronization context or the thread pool and usually ends the process. Return Task instead, except in event handlers.

Question: When is Task.Run useful?
Answer: For a long calculation that must not block the current thread, mainly the user interface thread of a desktop program. In a web server it only moves the work from one pool thread to another. For waiting on the network it is wrong, because the async methods need no thread.

## What the compiler builds from async
In interviews, "what happens at an await?" is a standard question. You can use async without the answer, but you cannot explain a frozen program without it.

### The state machine

The compiler turns an async method into an object that can stop and go on. Look at this method and at a simplified version of what is generated:

```csharp
static async Task<int> LengthAsync(HttpClient http, string url)
{
    string text = await http.GetStringAsync(url);
    return text.Length;
}
```

```csharp
class LengthMachine
{
    int state = 0;
    TaskAwaiter<string> awaiter;
    TaskCompletionSource<int> result;

    void MoveNext()
    {
        if (state == 0)
        {
            awaiter = http.GetStringAsync(url).GetAwaiter();
            if (!awaiter.IsCompleted)
            {
                state = 1;
                awaiter.OnCompleted(MoveNext); // call me again later
                return;                        // give the thread back
            }
        }
        string text = awaiter.GetResult();     // result or exception
        result.SetResult(text.Length);
    }
}
```

- Local variables become fields, so they survive the pause.
- At each `await` the machine asks whether the task is finished. If yes, it goes on without a break. If no, it leaves its own `MoveNext` with the task and returns.
- When the task ends, somebody calls `MoveNext` again, and it continues after the `await`.

While it waits, there is no thread anywhere. For a network answer, the operating system tells .NET when data has arrived, and then a thread from the pool runs the rest.

You can see the pause with a `TaskCompletionSource`, a task that you finish by hand:

```csharp
using System;
using System.Threading.Tasks;

var door = new TaskCompletionSource<string>();
Task<int> waiting = WaitForDoorAsync(door.Task);
Console.WriteLine(waiting.IsCompleted);
door.SetResult("open");
Console.WriteLine(await waiting);

static async Task<int> WaitForDoorAsync(Task<string> door)
{
    Console.WriteLine("before");
    string state = await door;
    Console.WriteLine($"after: {state}");
    return state.Length;
}
```

Output:
```text
before
False
after: open
4
```

`TaskCompletionSource` is also the way to turn old code with callbacks into a task.

### Where does it go on?

At an `await`, the current **synchronization context** is remembered, if there is one. It says where the rest must run.

- Desktop programs (WPF, Windows Forms, MAUI) have one: the rest runs on the window's thread, so you may touch the controls.
- ASP.NET Core and console programs have none: the rest runs on any thread of the pool.

Now the classic deadlock is easy to explain. In a desktop program a click handler calls `LoadAsync().Result`. The window's thread stands still and waits for the task. The task wants to run its last part on the window's thread. Each waits for the other. The cure is `await` in place of `.Result`.

`await task.ConfigureAwait(false)` says: "I do not need the context, go on anywhere." In libraries that others use in desktop programs, write it at every `await`. In ASP.NET Core and in console programs it changes nothing.

Because the thread can change at each `await`, values in `ThreadStatic` or `ThreadLocal` get lost. `AsyncLocal<T>` flows with the async code. Logging uses it to keep a request id.

### ValueTask

Each `Task` is an object. If a method nearly always has its result at once, for example from a cache, that is many objects for nothing. `ValueTask<T>` is a struct that holds either the value or a task.

```csharp
ValueTask<Product> GetAsync(int id) =>
    cache.TryGetValue(id, out Product? hit)
        ? ValueTask.FromResult(hit)
        : new ValueTask<Product>(LoadAsync(id));
```

The price is a rule: await a `ValueTask` exactly once, and at once. Do not store it, do not await it twice and do not pass it to `Task.WhenAll` (use `AsTask()` for that). Use `Task` as your normal choice and `ValueTask` when a measurement shows the need.

### What it costs

An async method that never has to wait is nearly as cheap as a normal one. When it waits, an object with the state is made. This is nothing against a network call, but in a loop over a million small steps it counts. Do not make small calculations async.

> A method that only passes a task on can leave out `async` and `await`: `Task SaveAsync() => store.SaveAsync();`. It saves the machine, but the method is then missing in the stack trace, and it must not be done inside `using` or `try`.

### Exercise

Write `WaitForClickAsync(Button button)` that turns the event `Clicked` into a task. The handler must be removed after the first click. Show that it works with two calls of `Press`.

### Solution

```csharp
using System;
using System.Threading.Tasks;

var button = new Button();
Task<int> click = WaitForClickAsync(button);
button.Press(5);
button.Press(6);
Console.WriteLine(await click);
Console.WriteLine(button.HasHandlers);

static Task<int> WaitForClickAsync(Button button)
{
    var source = new TaskCompletionSource<int>();
    void Handler(int x)
    {
        button.Clicked -= Handler;
        source.SetResult(x);
    }
    button.Clicked += Handler;
    return source.Task;
}

class Button
{
    public event Action<int>? Clicked;
    public bool HasHandlers => Clicked is not null;
    public void Press(int x) => Clicked?.Invoke(x);
}
```

Output:
```text
5
False
```

A local function has a name, so it can remove itself. Without the removal, the second press would call `SetResult` again, which throws, because a task can finish only once.

### Key points

- The compiler makes a state machine. Locals become fields, and each `await` is a point where it can leave and return.
- During the wait no thread is used.
- A synchronization context brings the rest back to the window's thread, which explains the deadlock with `.Result`.
- `ConfigureAwait(false)` is for libraries. ASP.NET Core has no context.
- Await a `ValueTask` once only.

### Questions

Question: What happens at an await?
Answer: If the awaited task is finished, the method simply continues. If not, the method registers the rest of itself as a continuation, stores its state and returns to the caller. When the task completes, the continuation runs, on the captured context or on a pool thread.

Question: Explain the deadlock with .Result in a desktop application.
Answer: The user interface thread blocks on .Result. The async method inside has captured the context of this thread and needs it for its continuation. The thread is blocked, so the continuation never runs and the task never finishes. Awaiting instead of blocking solves it.

Question: What does ConfigureAwait(false) do, and where do you need it?
Answer: It tells the await not to return to the captured synchronization context, so the rest runs on a pool thread. It is useful in library code that may be called from user interface threads. In ASP.NET Core there is no such context, so it has no effect there.

Question: When would you return ValueTask instead of Task?
Answer: When the result is very often available at once and the method is called so often that the task objects matter, as with a cache or a buffered reader. The caller must await it only once. In all other cases Task is simpler and safer.

## Cancellation, timeouts and many tasks
Users close pages, and services hang. Good asynchronous code can stop, does not wait for ever and does not start ten thousand things at once.

### Cancellation

.NET stops work by asking politely. A `CancellationTokenSource` sends the signal, and its `Token` is passed to the methods that should listen.

```csharp
using System;
using System.Threading;
using System.Threading.Tasks;

using var stop = new CancellationTokenSource();
try
{
    await CopyAsync(5, part =>
    {
        Console.WriteLine($"part {part}");
        if (part == 2)
        {
            stop.Cancel();
        }
    }, stop.Token);
}
catch (OperationCanceledException)
{
    Console.WriteLine("stopped");
}

static async Task CopyAsync(int parts, Action<int> onPart, CancellationToken token)
{
    for (int i = 1; i <= parts; i++)
    {
        await Task.Delay(10, token);
        onPart(i);
    }
}
```

Output:
```text
part 1
part 2
stopped
```

- Pass the token to every async method that accepts one, such as `Task.Delay`, database calls and `HttpClient`. They stop by throwing an `OperationCanceledException`.
- In long calculations, call `token.ThrowIfCancellationRequested()` from time to time.
- By convention the token is the last parameter.
- In ASP.NET Core, a `CancellationToken` parameter of an endpoint is signaled when the client goes away.

Cancellation is no error. Catch the exception where you started the work, and do not log it as a failure. And think about the moment: after the money was taken, do not cancel the step that stores this fact.

### Timeouts

```csharp
using var limit = CancellationTokenSource.CreateLinkedTokenSource(token);
limit.CancelAfter(TimeSpan.FromSeconds(2));
string text = await http.GetStringAsync(url, limit.Token);
```

A **linked** source is signaled when the outer token is signaled or its own time is over. If a method accepts no token, `await task.WaitAsync(TimeSpan.FromSeconds(2))` throws a `TimeoutException` after two seconds. But the work itself goes on in the background, because nobody told it to stop.

`HttpClient` has a time limit of its own, 100 seconds by default, which is far too long for a user who waits. Its `Timeout` property changes it for all calls. When this limit is reached, you get a `TaskCanceledException`, the same type as for a real cancellation. To tell them apart, look at your own token: if `token.IsCancellationRequested` is false, it was the time limit.

In your own methods, offer the token as an optional last parameter, `CancellationToken token = default`, if you write a library. Inside an application, make it required, so that nobody forgets to pass it on.

### Errors in WhenAll

```csharp
using System;
using System.Threading.Tasks;

Task all = Task.WhenAll(
    FailAsync("first"), Task.CompletedTask, FailAsync("third"));
try
{
    await all;
}
catch (InvalidOperationException e)
{
    Console.WriteLine($"caught: {e.Message}");
}
Console.WriteLine($"errors: {all.Exception!.InnerExceptions.Count}");

static async Task FailAsync(string name)
{
    await Task.Yield();
    throw new InvalidOperationException(name);
}
```

Output:
```text
caught: first
errors: 2
```

`WhenAll` waits for all tasks, also when one has failed. `await` throws only one of the errors. If you need all, keep the task and look at its `Exception`. It is an `AggregateException` that holds every error.

`Task.WhenAny` returns the first task that ends. The others keep running, so cancel them. For handling results in the order in which they arrive, `Task.WhenEach` (.NET 9) gives them in an `await foreach`.

### Not everything at once

`urls.Select(FetchAsync)` with 10,000 addresses starts 10,000 requests. The other side breaks down, or it blocks you. Limit the number:

```csharp
using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

int running = 0, highest = 0, done = 0;
object gate = new();
var options = new ParallelOptions { MaxDegreeOfParallelism = 3 };
await Parallel.ForEachAsync(Enumerable.Range(1, 12), options, async (id, token) =>
{
    lock (gate)
    {
        running++;
        highest = Math.Max(highest, running);
    }
    await Task.Delay(20, token);
    lock (gate)
    {
        running--;
        done++;
    }
});
Console.WriteLine($"{done} done, at most 3: {highest <= 3}");
```

Output:
```text
12 done, at most 3: True
```

`Parallel.ForEachAsync` takes the next item when a place is free. An alternative is a `SemaphoreSlim(3)`: `await gate.WaitAsync()` before the call, and `gate.Release()` in a `finally`.

### Repeating

For repeated work use a `PeriodicTimer`. It never starts a round while the last one is still running:

```csharp
using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
while (await timer.WaitForNextTickAsync(token))
{
    await CleanUpAsync(token);
}
```

> "Fire and forget", starting a task and not waiting for it, loses errors, and the work dies when the process ends. In a web application, put such work into a queue that a `BackgroundService` reads.

### Exercise

Write `FirstAnswerAsync`, which asks two sources, returns the faster answer and cancels the other. The sources are `AskAsync(name, delay, token)`. Use delays of 20 and 2000 ms.

### Solution

```csharp
using System;
using System.Threading;
using System.Threading.Tasks;

Console.WriteLine(await FirstAnswerAsync());

static async Task<string> FirstAnswerAsync()
{
    using var stop = new CancellationTokenSource();
    Task<string> near = AskAsync("near", 20, stop.Token);
    Task<string> far = AskAsync("far", 2000, stop.Token);
    Task<string> winner = await Task.WhenAny(near, far);
    stop.Cancel();
    return await winner;
}

static async Task<string> AskAsync(string name, int delay, CancellationToken token)
{
    await Task.Delay(delay, token);
    return $"answer from {name}";
}
```

Output:
```text
answer from near
```

`WhenAny` returns a task and not a value, so there are two `await`s. The second gives the result or throws the error of the winner. Note the weak point: if the fast source fails quickly, it "wins" with an error. In production, go on with the other in that case.

### Key points

- Cancellation is a request through a token. Pass it on everywhere.
- Every call to the outside needs a time limit.
- `WhenAll` waits for all, `await` shows one error, and the task holds all of them.
- Limit how many operations run at the same time.
- Do not start work that nobody waits for.

### Questions

Question: How does cancellation work in .NET?
Answer: It is cooperative. The caller holds a CancellationTokenSource and passes its token. Methods watch the token and stop by throwing an OperationCanceledException. Nothing is killed from outside, so code that ignores the token keeps running.

Question: What happens in Task.WhenAll if two of five tasks fail?
Answer: It waits until all five are finished. Then the await throws the exception of one failed task. The Exception property of the task returned by WhenAll contains both. The results of the successful tasks can still be read from their own tasks.

Question: You must call an API for 10,000 ids. How do you do it?
Answer: Not all at once and not one after another. I use Parallel.ForEachAsync with a limit such as ten, or a SemaphoreSlim, with a timeout for each call and a few retries with pauses. If the API can take many ids in one call, that is better still.

Question: Does WaitAsync with a timeout stop the task?
Answer: No. Only the waiting ends, with a TimeoutException. The task itself continues and may still have effects. To stop it, pass a cancellation token that is signaled after the time.

## Threads, the thread pool and parallel loops
Asynchronous code is about waiting. This lesson is about calculating: how to use several processor cores at the same time.

### Threads

A **thread** is a sequence of instructions that the operating system runs. Each has its own stack, about 1 MB or more of reserved memory, and creating one takes time. You rarely make one yourself:

```csharp
using System;
using System.Threading;

int sum = 0;
var worker = new Thread(() =>
{
    for (int i = 1; i <= 100; i++)
    {
        sum += i;
    }
})
{ Name = "adder", IsBackground = true };
worker.Start();
worker.Join();
Console.WriteLine(sum);
```

Output:
```text
5050
```

`Join` waits for the end. Afterwards the main thread sees everything that the worker wrote. A process ends when all **foreground** threads have ended. **Background** threads are cut off. An exception that leaves a thread ends the whole process.

### The pool

The **thread pool** keeps some threads ready and gives them small pieces of work. `Task.Run(() => ...)`, the continuations after `await` and web requests all use it. It begins with about as many threads as there are processor cores. If all are busy, it adds more, but slowly, only one or two each second.

This explains **thread pool starvation**. Code blocks pool threads with `.Result` or `Thread.Sleep`. All threads wait, the queue grows, and new threads come too slowly. The service hangs with an idle processor, and recovers as if by magic when the traffic falls. The cure is to await and not to block. For work that blocks for a long time by nature, use `Task.Factory.StartNew(Work, TaskCreationOptions.LongRunning)`, which gets its own thread.

### Parallel loops

If each round of a loop is independent and has real work, spread it:

```csharp
using System;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

long total = 0;
Parallel.For(1, 1001,
    () => 0L,                              // start value for each worker
    (i, state, local) => local + i * i,    // work without sharing
    local => Interlocked.Add(ref total, local));
Console.WriteLine(total);

int primes = Enumerable.Range(2, 9_999).AsParallel().Count(IsPrime);
Console.WriteLine(primes);

static bool IsPrime(int n)
{
    for (int d = 2; d * d <= n; d++)
    {
        if (n % d == 0)
        {
            return false;
        }
    }
    return true;
}
```

Output:
```text
333833500
1229
```

`Parallel.For` cuts the range into parts for several threads. The three functions of the first example matter: each worker adds into its own `local`, and only at the end is it added to the shared `total`. If each round wrote to `total` directly, you would need protection in each round, and the threads would spend their time waiting for each other.

`Parallel.ForEach` does the same for a collection. Both block the caller until everything is done. The order of the rounds is not fixed.

### When it pays off

If 80 percent of the work can be shared and 20 percent cannot, then even a thousand cores make the program at most five times faster, since the 20 percent stay. This is **Amdahl's law**. In practice, less comes out, because of the cost of sharing. So:

- Under a millisecond in total, a parallel loop is usually slower than a simple one.
- If memory or the disk is the limit, more threads do not help.
- In a web server, other requests already use the cores. A parallel loop takes them away.
- Never use `Parallel.ForEach` with an `async` lambda. It becomes `async void`, and the loop ends before the work is done. Use `Parallel.ForEachAsync`.

### Which tool?

| Task | Tool |
|---|---|
| wait for I/O | `await` |
| many I/O operations with a limit | `Parallel.ForEachAsync` |
| the same calculation for many values | `Parallel.For`, PLINQ |
| one long calculation beside a user interface | `Task.Run` |
| a worker for the whole life of the program | `BackgroundService` with a channel |

### False sharing

Processors move memory in blocks of 64 bytes, called cache lines. If two threads write to neighbors in one array, the block moves between the cores all the time, and the loop gets slower with more threads. Let each thread calculate in a local variable and store it once at the end.

> First make the calculation itself good. A better algorithm gives a factor of a hundred, and eight cores give at most eight.

### Exercise

Count the words with more than four letters in 1,000 texts in parallel. For the test, all texts are `"the quick brown fox jumps"`. Use PLINQ and check the number.

### Solution

```csharp
using System;
using System.Linq;

string[] texts = Enumerable.Repeat("the quick brown fox jumps", 1_000).ToArray();
int count = texts
    .AsParallel()
    .Sum(text => text.Split(' ').Count(word => word.Length > 4));
Console.WriteLine(count);
```

Output:
```text
3000
```

"quick", "brown" and "jumps" count in each text. No thread touches data of another one, and PLINQ adds the partial sums itself. For such short texts, the version without `AsParallel` is probably as fast. Measure before you keep it.

### Key points

- Threads are costly. The pool reuses them, and `Task.Run` uses the pool.
- Blocking pool threads leads to starvation: a hanging service with an idle processor.
- Give each worker its own partial result, and join them at the end.
- The part that cannot be shared limits the gain.
- Use `Parallel.ForEachAsync` for async work, never `Parallel.ForEach`.

### Questions

Question: What is thread pool starvation?
Answer: All pool threads are blocked, often by .Result, Wait or synchronous I/O, so queued work cannot run. The pool adds threads only slowly, so response times explode while the processor is idle. The fix is to use await instead of blocking.

Question: What is the difference between Task.Run and new Thread?
Answer: Task.Run puts work into the queue of the thread pool, reuses threads and gives a task with result and exception. A new thread is created for one purpose, costs memory and time, and must be watched by yourself. A dedicated thread fits only long-running or special cases.

Question: When does Parallel.For make a program slower?
Answer: When the work per element is tiny, when the threads must share and lock the same data, when memory speed is the limit, or when the cores are busy already, as in a loaded web server. Splitting and joining have a cost.

Question: Why must you not pass an async lambda to Parallel.ForEach?
Answer: It takes an Action, so the lambda becomes async void. The loop considers each item done at the first await and returns before the work is finished, and exceptions end the process. Parallel.ForEachAsync awaits each item.

## Locks, Interlocked and visibility
`count++` looks like one step and is three: read, add, write. If two threads read 5 at the same time, both write 6, and one step is lost. When a result depends on who is faster, it is a **race condition**. Such errors are rare, appear under load and hide from the debugger.

```csharp
using System;
using System.Threading;
using System.Threading.Tasks;

int counted = 0;
int balance = 0;
object gate = new();

Parallel.For(0, 1000, i =>
{
    Interlocked.Increment(ref counted);
    lock (gate)
    {
        balance += i % 2 == 0 ? 3 : -1;
    }
});
Console.WriteLine($"{counted} {balance}");
```

Output:
```text
1000 1000
```

### lock

`lock (gate)` lets one thread at a time into the block. The others wait. It is released at the end, also after an exception. Rules that make it work:

1. **Every** access to the shared data uses the same lock, reading too.
2. The whole decision is inside: "if there is enough, take it" is one block.
3. Lock a private object made for this purpose. Never `this`, a string or a type, because foreign code could lock them as well.
4. Keep the block short. No network, no unknown callbacks inside.

Since .NET 9 there is a type for it, `private readonly Lock gate = new();` from `System.Threading`. It works with the same `lock` statement, is a little faster and shows its purpose.

A lock belongs to a thread. So `await` inside a `lock` does not compile: the rest could run on another thread. For that, use a `SemaphoreSlim` with one place:

```csharp
private readonly SemaphoreSlim gate = new(1, 1);

public async Task<Token> GetTokenAsync()
{
    await gate.WaitAsync();
    try
    {
        return token ??= await RequestTokenAsync();
    }
    finally
    {
        gate.Release();
    }
}
```

Unlike `lock`, a semaphore is not **reentrant**. If the same code asks for it a second time while it holds it, it waits for itself for ever.

### Interlocked

For one number or one reference, `Interlocked` does the step in the processor without a lock: `Increment`, `Add`, `Exchange`, and the base of all, `CompareExchange`. The last one says: "set the value to B, but only if it is still A", and it returns what it found. With a loop you can build any change on it:

```csharp
using System;
using System.Threading;
using System.Threading.Tasks;

int highest = 0;
Parallel.For(1, 501, i =>
{
    int value = i * 7 % 501;
    int seen = Volatile.Read(ref highest);
    while (value > seen)
    {
        int before = Interlocked.CompareExchange(ref highest, value, seen);
        if (before == seen)
        {
            break;
        }
        seen = before;
    }
});
Console.WriteLine(highest);
```

Output:
```text
500
```

If another thread was faster, `before` differs from `seen`, and the loop decides again with the new value. Two separate `Interlocked` calls are not one step together. If two fields must fit each other, use a lock.

### Visibility

The compiler and the processor may keep a value in a register or change the order of steps, as long as one thread does not notice. Another thread may. A loop `while (!stopped) { }` can run for ever, although another thread has set `stopped` to true. A `lock` on both sides, `Interlocked` or `Volatile.Read` and `Volatile.Write` make changes visible in the right order. The keyword `volatile` on a field does that for each access. It does not make `count++` safe. For stopping, use a `CancellationToken`, which handles all this.

### Deadlock

Thread 1 holds lock A and wants B. Thread 2 holds B and wants A. Both wait for ever. Avoid it by taking several locks always in the same order, for example by the id of the account. `Monitor.TryEnter(gate, timeout)` gives up after a time and is good for finding the problem.

### Better than locks

- **No sharing.** Each thread works on its own part.
- **No changing.** Records and other immutable objects are safe without protection. To change shared data, build a new object and replace the reference in one step.
- **Ready parts.** `Lazy<T>` makes a value once, even if many threads ask at the same time. The concurrent collections of the next lesson handle the rest.

> A `static` constructor and static field initializers run exactly once, protected by the runtime. `static readonly` fields are therefore a safe and simple singleton.

### Exercise

Find the fault in this class and correct it. It should hand out each ticket once.

```csharp
class Tickets
{
    private readonly Queue<int> free = new(Enumerable.Range(1, 100));

    public int? Take()
    {
        if (free.Count == 0)
        {
            return null;
        }
        lock (free)
        {
            return free.Dequeue();
        }
    }
}
```

### Solution

The question "is there one left?" stands outside the lock. With one ticket left, two threads can both see `Count == 1`. The first takes it, and the second calls `Dequeue` on an empty queue, which throws. In addition, reading `Count` without the lock while another thread changes the queue is not allowed.

```csharp
public int? Take()
{
    lock (free)
    {
        return free.Count == 0 ? null : free.Dequeue();
    }
}
```

`free` is private and never given out, so locking it is acceptable. `ConcurrentQueue<int>` with `TryDequeue` would do the same without a lock of your own.

### Key points

- A lock must cover every access and the whole decision.
- Lock private objects, briefly, and in a fixed order.
- No `await` inside `lock`. Use `SemaphoreSlim` and release it in `finally`.
- `Interlocked` is for one variable. `volatile` gives visibility and not atomic steps.
- Immutable data needs no lock.

### Questions

Question: What does the lock statement do?
Answer: It enters the monitor of the given object, runs the block and leaves the monitor in a finally. Only one thread at a time can be inside for the same object. It also makes sure that changes by the last holder are visible to the next.

Question: Why can you not use await inside a lock?
Answer: The lock belongs to the thread that took it. After an await the method may continue on another thread, which could not release it, and the lock would be held during the whole wait. The compiler forbids it. SemaphoreSlim with WaitAsync is the alternative.

Question: What is the difference between volatile and Interlocked?
Answer: volatile makes reads and writes of a field visible to other threads in order, but a combination such as count++ is still three steps. Interlocked does read, change and write as one atomic step and also gives visibility.

Question: How do you prevent deadlocks?
Answer: Take several locks always in the same global order, hold them briefly, and call no foreign code while holding one. Better still, need only one lock or none. A timeout with Monitor.TryEnter helps to find such cases.

## Concurrent collections, channels and async streams
Threads often pass data to each other: one reads files, several calculate, one writes. .NET has collections for exactly this, so that you need not write the locks yourself.

### Collections for many threads

A normal `Dictionary` or `List` breaks when threads change it at the same time. Entries get lost, or it throws. These types are safe:

| Type | For |
|---|---|
| `ConcurrentDictionary<K, V>` | shared lookup, caches, counting |
| `ConcurrentQueue<T>` | first in, first out |
| `ConcurrentBag<T>` | order does not matter |
| `Channel<T>` | passing work, with waiting |
| `ImmutableDictionary`, `FrozenDictionary` | read by many, never changed |

```csharp
using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Threading.Tasks;

string[] words = "tea ink tea pen tea ink".Split(' ');
var counts = new ConcurrentDictionary<string, int>();
Parallel.ForEach(Enumerable.Repeat(words, 100), group =>
{
    foreach (string word in group)
    {
        counts.AddOrUpdate(word, 1, (_, old) => old + 1);
    }
});
foreach (var (word, count) in counts.OrderBy(p => p.Key))
{
    Console.Write($"{word}={count} ");
}
Console.WriteLine();
```

Output:
```text
ink=200 pen=100 tea=300 
```

Each single method is safe. Two calls together are not: between `ContainsKey` and an assignment, another thread can act. Use the methods that do both, `AddOrUpdate`, `GetOrAdd` and `TryUpdate`.

The function that you give to `GetOrAdd` runs outside the inner lock. If several threads ask for the same missing key, it can run several times, and only one result is kept. For expensive work, store a `Lazy<T>`: `cache.GetOrAdd(key, k => new Lazy<Report>(() => Build(k))).Value`.

For data that is read all the time and changed rarely, such as a price list, no lock is needed at all. Build a new dictionary, and then put it into the field in one step: `prices = freshPrices;` with a `volatile` field. A reader sees either the old list or the new one, and never a half-changed one.

### Channels

A `Channel<T>` is a queue between producers and consumers, made for async code. Whoever reads from an empty channel waits without blocking a thread.

```csharp
using System;
using System.Linq;
using System.Threading.Channels;
using System.Threading.Tasks;

var channel = Channel.CreateBounded<int>(capacity: 5);

Task producer = Task.Run(async () =>
{
    for (int n = 1; n <= 20; n++)
    {
        await channel.Writer.WriteAsync(n);
    }
    channel.Writer.Complete();
});

Task<int>[] consumers = Enumerable.Range(0, 3)
    .Select(_ => Task.Run(() => SumAsync()))
    .ToArray();

await producer;
int[] sums = await Task.WhenAll(consumers);
Console.WriteLine(sums.Sum());

async Task<int> SumAsync()
{
    int sum = 0;
    await foreach (int n in channel.Reader.ReadAllAsync())
    {
        sum += n;
    }
    return sum;
}
```

Output:
```text
210
```

- `CreateBounded(5)` holds at most five items. If it is full, `WriteAsync` waits. So a fast producer is slowed to the speed of the consumers. This is **backpressure**. An unbounded channel grows until the memory is full when the consumers are too slow.
- `Complete()` says that nothing more will come. The loops of the consumers then end. If you forget it, they wait for ever.
- Each item goes to exactly one consumer.

This is the base for background work in a service: an endpoint writes to the channel, and a `BackgroundService` reads it. Remember that the content is lost when the process stops.

### Async streams

An `IAsyncEnumerable<T>` gives values one after another, and each may take time: pages of a web service, rows of a query, messages. You write it with `yield return` in an async method and read it with `await foreach`.

```csharp
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

await foreach (string name in NamesAsync())
{
    Console.WriteLine(name);
    if (name == "Chen")
    {
        break;
    }
}

static async IAsyncEnumerable<string> NamesAsync()
{
    string[][] pages = [["Asha", "Ben"], ["Chen", "Dora"], ["Emil"]];
    for (int page = 0; page < pages.Length; page++)
    {
        await Task.Delay(10);
        Console.WriteLine($"(page {page + 1})");
        foreach (string name in pages[page])
        {
            yield return name;
        }
    }
}
```

Output:
```text
(page 1)
Asha
Ben
(page 2)
Chen
```

The third page is never fetched, because the reader stopped. For cancellation, the method takes a parameter `[EnumeratorCancellation] CancellationToken token`, and the reader writes `.WithCancellation(token)`.

### Choosing

- One result later: `Task<T>`.
- Many results, one after another, pulled by one reader: `IAsyncEnumerable<T>`.
- Several producers and consumers at their own speed: `Channel<T>`.
- A shared table: `ConcurrentDictionary`.

> An exception in a consumer ends that consumer quietly, while the others go on. With a bounded channel and no consumer left, the producer waits for ever. Await all tasks, and pass a failure on with `channel.Writer.Complete(exception)`.

### Exercise

A pipeline has two steps: step one squares numbers, step two adds them. Connect them with a channel. Numbers 1 to 5 give 55. Make sure that an error in step one reaches the caller.

### Solution

```csharp
using System;
using System.Threading.Channels;
using System.Threading.Tasks;

var squares = Channel.CreateBounded<int>(2);
Task first = SquareAsync();
int sum = 0;
await foreach (int square in squares.Reader.ReadAllAsync())
{
    sum += square;
}
await first;
Console.WriteLine(sum);

async Task SquareAsync()
{
    Exception? failure = null;
    try
    {
        for (int n = 1; n <= 5; n++)
        {
            await squares.Writer.WriteAsync(n * n);
        }
    }
    catch (Exception e)
    {
        failure = e;
    }
    squares.Writer.Complete(failure);
}
```

Output:
```text
55
```

`Complete` is called in every case. With an exception as argument, the reader's loop throws it after the remaining items. Without this, an error in step one would leave step two waiting for ever.

### Key points

- Single methods of concurrent collections are safe. Combinations are not, so use `AddOrUpdate` and `GetOrAdd`.
- The function for `GetOrAdd` can run more than once.
- Bounded channels slow the producer down. Always call `Complete`.
- Async streams fetch the next part only when the reader asks for it.

### Questions

Question: Is this safe: if (!dict.ContainsKey(k)) dict[k] = Create(k), with a ConcurrentDictionary?
Answer: Each call is safe, but not the pair. Another thread can add the key in between, and its value is replaced. Use GetOrAdd. If Create must run only once, store a Lazy value.

Question: Why use a bounded channel and not an unbounded one?
Answer: If producers are faster than consumers, an unbounded channel grows until memory runs out. A bounded one makes the writer wait, which passes the pressure back to the source. You can also choose to drop items when it is full.

Question: What is IAsyncEnumerable good for?
Answer: For a sequence whose elements arrive over time, such as paged web results or database rows. The reader handles each element as it comes with await foreach, without holding everything in memory, and can stop early.

Question: What happens if a producer never calls Complete on its channel?
Answer: The readers finish the items that are there and then wait for more without end, so the program or the shutdown hangs. Complete belongs in a path that always runs, also after an error.
