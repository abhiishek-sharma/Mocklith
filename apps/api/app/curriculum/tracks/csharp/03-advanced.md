---
title: In depth
level: advanced
---

## What async and await really do
The compiler turns an `async` method into a state machine. It runs normally until an `await` on something unfinished. Then it returns a `Task` to the caller and frees the thread. When the operation ends, the rest continues, often on a different thread. So async does not make one request faster. It lets a server handle more requests with fewer threads. Do not block with `.Result` or `.Wait()`. In apps with a synchronization context, such as desktop apps, this can deadlock, and on servers it uses up the thread pool. Use `Task.WhenAll` for independent work, pass a `CancellationToken`, and avoid `async void` except in event handlers, because the caller cannot catch its exceptions.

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

### Key points

- The call blocks the main thread while it waits.

### Questions

Question: Why can calling .Result on a task freeze a desktop application?
Answer: The call blocks the main thread while it waits. The awaited method wants to continue on that same thread, which is blocked, so each waits for the other. Use await all the way up instead of blocking.

## Generations and the large object heap
The .NET garbage collector sorts objects by age. New ones start in generation 0, which is collected often and cheaply. Survivors move to generation 1 and then 2, and a full collection of generation 2 costs the most. Large objects, of about 85,000 bytes or more, go to a separate large object heap that is collected together with generation 2 and is not compacted by default. So creating big arrays again and again causes costly collections. Rent them from `ArrayPool` instead. Avoid finalizers, because they keep an object alive for at least one more collection. Do not call `GC.Collect` to fix a problem. Measure with counters and a memory dump, and look for allocations in hot code and for references held too long.

```csharp
using System;
using System.Buffers;

byte[] buffer = ArrayPool<byte>.Shared.Rent(100_000);
try
{
    Console.WriteLine(buffer.Length >= 100_000);
}
finally
{
    ArrayPool<byte>.Shared.Return(buffer);
}
```

Output:
```text
True
```

### Key points

- Buffers that large go to the large object heap, which is collected only with generation 2, the most expensive collection.

### Questions

Question: A service creates a new 1 MB buffer for each request and shows long pauses. What is happening, and what would you change?
Answer: Buffers that large go to the large object heap, which is collected only with generation 2, the most expensive collection. Creating many of them triggers it often. Reuse buffers, for example by renting them from ArrayPool.

## Span reads memory without copying
`Substring` and array copies allocate a new object each time, and in hot code this keeps the garbage collector busy. `Span<T>` is a small view over existing memory: an array, part of a string, or memory on the stack. Slicing it makes a new view and copies nothing. `ReadOnlySpan<char>` is the version for strings, and many parsing methods accept it. A span is a `ref struct`, so it can live only on the stack. You cannot store it in a class field or keep it across an `await`. Use `Memory<T>` for those cases. A write through a `Span<T>` changes the original data. Use spans where measurements show a problem, since normal strings are easier to read.

```csharp
using System;

string line = "2026-12-23";
ReadOnlySpan<char> text = line;
int year = int.Parse(text[..4]);
int month = int.Parse(text.Slice(5, 2));
Console.WriteLine($"{year} {month}");

int[] data = { 1, 2, 3, 4 };
Span<int> middle = data.AsSpan(1, 2);
middle[0] = 20;
Console.WriteLine(string.Join(",", data));
```

Output:
```text
2026 12
1,20,3,4
```

### Key points

- A span is only a view of existing memory, so slicing allocates and copies nothing.

### Questions

Question: What does Span give you over Substring, and why can you not store a Span in a class field?
Answer: A span is only a view of existing memory, so slicing allocates and copies nothing. It may point at stack memory that ends with the method, so the compiler keeps it on the stack and forbids storing it in an object on the heap.

## Locks, Interlocked and SemaphoreSlim
When threads share data that changes, you must protect it. `lock` lets one thread at a time into a block. Lock on a private object made for this purpose, never on `this` or a string, because other code could lock the same object. `Interlocked` does simple updates, such as adding one, as a single step without a lock. You cannot use `await` inside a `lock`, so use `SemaphoreSlim` with `WaitAsync`, and release it in `finally`. `ConcurrentDictionary` keeps each call safe, but the function you give to `GetOrAdd` may run more than once when threads race. Keep locked blocks short, and take several locks always in the same order to avoid deadlock.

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

### Key points

- The compiler does not allow await inside a lock, because the code may continue on another thread and a lock belongs to the thread that took it.

### Questions

Question: You need to await a network call while only one caller may be inside. Why not use lock, and what do you use?
Answer: The compiler does not allow await inside a lock, because the code may continue on another thread and a lock belongs to the thread that took it. Use a SemaphoreSlim with a count of one, wait with WaitAsync, and release it in finally.
