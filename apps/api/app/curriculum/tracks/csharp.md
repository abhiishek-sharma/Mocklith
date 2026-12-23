---
title: C#
group: languages
summary: Learn C# types, LINQ and cleanup, then async, memory use and safe shared state in .NET.
aliases: CSharp, C Sharp, C#.NET, .NET C#
---

# Basic

## Structs are copied, classes are shared
A `class` is a reference type. A variable holds a reference to an object, so assigning it gives you a second name for the same object. A `struct` is a value type. Assigning it copies all of its fields, and the two copies are then independent. Types such as `int`, `bool` and `DateTime` are structs. Use a struct for small values that do not change, such as a point or an amount of money, and a class for almost everything else. Structs that can change are a common trap, because you may edit a copy and lose the result. Declare them as `readonly struct` where you can. A `string` is a class, but it can never change, so edits always make a new one.

```csharp
using System;

var a = new PointClass { X = 1 };
var b = a;
b.X = 5;

var c = new PointStruct { X = 1 };
var d = c;
d.X = 5;

Console.WriteLine($"{a.X} {c.X}");

class PointClass { public int X; }
struct PointStruct { public int X; }
```

Output:
```text
5 1
```

Question: You assign one variable to another and then change a field. When does the first variable see the change?
Answer: When the type is a class, because both variables refer to one object. With a struct, the assignment copies the fields, so a change to the copy does not affect the original.

## Properties protect the data
A property looks like a field to the caller, but it runs code. `get` returns the value and `set` can check the new one first. Expose properties instead of public fields, so you can add a rule later without changing the callers. `{ get; }` can be set only in the constructor or where it is declared. `init` allows a value only while the object is being created, and `required` makes the caller supply it. Together they make objects that do not change after they are built, which are easier to trust. Keep `get` fast and free of surprises, because callers expect it to act like reading a field. Put slow work, such as a database call, in a method.

```csharp
using System;

var account = new Account { Owner = "Mina" };
account.Balance = 50;
try
{
    account.Balance = -1;
}
catch (ArgumentOutOfRangeException)
{
    Console.WriteLine("rejected");
}
Console.WriteLine($"{account.Owner} {account.Balance}");

class Account
{
    private int balance;
    public required string Owner { get; init; }
    public int Balance
    {
        get => balance;
        set => balance = value >= 0 ? value : throw new ArgumentOutOfRangeException(nameof(value));
    }
}
```

Output:
```text
rejected
Mina 50
```

Question: Why expose a property instead of a public field, even when it only stores a value today?
Answer: You can later add checks or change how the value is stored without changing the code that uses it. You can also limit who may set it, for example only during creation with init.

## Virtual, override and new
In C#, methods are not virtual unless you say so. Mark a base method `virtual` or `abstract`, and a child class can replace it with `override`. The call then depends on the real object, whatever the type of the variable. If the child uses `new` instead, it only hides the base method, and the type of the variable decides which one runs. That surprises people, so hiding is rarely what you want. An abstract class can share fields and code, while an interface describes what a type can do, and a class can implement many of them. Mark a class `sealed` when it was not designed for others to extend.

```csharp
using System;

Animal first = new Dog();
Animal second = new Cat();
Console.WriteLine(first.Sound());
Console.WriteLine(second.Sound());
Console.WriteLine(new Cat().Sound());

class Animal
{
    public virtual string Sound() => "...";
}
class Dog : Animal
{
    public override string Sound() => "woof";
}
class Cat : Animal
{
    public new string Sound() => "meow";
}
```

Output:
```text
woof
...
meow
```

Question: A Cat stored in an Animal variable uses the base method instead of its own. What is the likely mistake?
Answer: The method in Cat hides the base method with new instead of replacing it with override. With hiding, the type of the variable decides, so the Animal version runs.

## Nullable reference types warn early
Using a member of a `null` reference throws a `NullReferenceException`. With nullable reference types turned on, `string` means "should never be null" and `string?` means "may be null". The compiler then warns when you use a value that may be null without a check. These are warnings at compile time only. Nothing is checked while the program runs, so data from JSON or old libraries can still be null. `?.` stops and gives null when the left side is null, `??` supplies a replacement, and `??=` assigns only when the value is null. The `!` operator only silences the warning. A nullable value type such as `int?` is different: it is a real struct with `HasValue`.

```csharp
#nullable enable
using System;

string? nickname = null;
Console.WriteLine(nickname?.Length ?? 0);

nickname ??= "Mina";
Console.WriteLine(nickname.Length);

int? age = null;
Console.WriteLine(age.HasValue);
Console.WriteLine(Describe(null));

static string Describe(string? name) => name is null ? "no name" : $"name {name}";
```

Output:
```text
0
4
False
no name
```

Question: A property is declared as string, not string?, and it is still null at run time. How is that possible?
Answer: Nullable reference types only give compiler warnings and are not checked while the program runs. Data from JSON, reflection or older code can still put null there, so check values that come from outside.

# Intermediate

## LINQ queries run when you read them
LINQ methods such as `Where`, `Select` and `OrderBy` describe a query. They do not run it. The work happens when you read the results, in a `foreach` or with `ToList`, `Count` or `First`. This is called deferred execution, and it has two effects. The query sees changes made to the source after you wrote it. And each time you read it, all the work runs again, which is costly when the source is a database or a slow file. Call `ToList` once when you need the result several times. With `IQueryable`, the query is translated into SQL, so call `ToList` only after your filters. Otherwise you load the whole table first.

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

var numbers = new List<int> { 1, 2, 3 };
var big = numbers.Where(n => n > 1);
numbers.Add(4);
Console.WriteLine(big.Count());

var snapshot = big.ToList();
numbers.Add(5);
Console.WriteLine($"{snapshot.Count} {big.Count()}");
```

Output:
```text
3
3 4
```

Question: What does deferred execution mean in LINQ, and when should you call ToList?
Answer: The query runs only when its results are read, and it runs again on each read. Call ToList when you need the results more than once or want a fixed copy, but after the filters so you do not load too much.

## Delegates, lambdas and events
A delegate is a type for methods, so you can store a method in a variable and pass it on. `Func<int, string>` takes an `int` and returns a `string`, and `Action` returns nothing. A lambda is a short way to write one, and it can use variables around it. An event is a delegate with limits: outside code can only add or remove a handler, not call it or clear the list. The trap is memory. The object with the event holds a reference to each subscriber. If a long-lived object keeps a handler of a window you closed, that window cannot be collected. Remove it with `-=`, which needs the same method or stored lambda that you added.

```csharp
using System;

var button = new Button();
EventHandler onClick = (sender, e) => Console.WriteLine("saved");

button.Clicked += onClick;
button.Press();
button.Clicked -= onClick;
button.Press();
Console.WriteLine("done");

class Button
{
    public event EventHandler? Clicked;
    public void Press() => Clicked?.Invoke(this, EventArgs.Empty);
}
```

Output:
```text
saved
done
```

Question: How can an event cause a memory leak in a language with garbage collection?
Answer: The object that owns the event keeps a reference to every subscriber. If it lives long and the handlers are never removed, the subscribers stay reachable and cannot be collected. Unsubscribe when the subscriber is finished.

## Using and IDisposable
The garbage collector frees memory, but it does not know when to close a file, a database connection or a socket. Types that hold such things implement `IDisposable`, and `Dispose` releases them. A `using` declaration calls `Dispose` when the scope ends, even after an exception. Several of them are disposed in reverse order. For cleanup that must wait, use `await using` with `IAsyncDisposable`. If you forget, a connection may stay open until a finalizer runs, and a busy server can run out. Your own class needs `IDisposable` mainly when it owns another disposable object. Do not dispose things you did not create, such as a service given to you by the framework.

```csharp
using System;

try
{
    using var file = new Resource("file");
    using var writer = new Resource("writer");
    throw new InvalidOperationException("disk full");
}
catch (InvalidOperationException error)
{
    Console.WriteLine(error.Message);
}

class Resource : IDisposable
{
    private readonly string name;
    public Resource(string name) => this.name = name;
    public void Dispose() => Console.WriteLine($"closed {name}");
}
```

Output:
```text
closed writer
closed file
disk full
```

Question: .NET has a garbage collector, so why must you still dispose a database connection?
Answer: The collector only tracks memory and runs at a time you do not control. The connection is a limited outside resource, so it must be given back at once with Dispose, normally through using, or the program may run out of connections.

## Records compare by value
Two objects of a normal class are equal only when they are the same object, unless you override `Equals` and `GetHashCode`. A `record` writes both for you, based on its properties, plus a readable `ToString`. The `with` expression makes a copy with some properties changed, which suits data that should not change. A `record` is a class, and `record struct` is a value type. Two traps matter. The copy is shallow, so a list inside is shared between the copies. And that list is compared by reference, so two records with equal lists in different objects are not equal. Avoid records for database entities whose identity is an id and not their full content.

```csharp
using System;
using System.Collections.Generic;

var home = new Address("Pune", "411001");
var same = new Address("Pune", "411001");
var moved = home with { City = "Delhi" };

Console.WriteLine(home == same);
Console.WriteLine(ReferenceEquals(home, same));
Console.WriteLine(moved);
Console.WriteLine(new Team(new List<int> { 1 }) == new Team(new List<int> { 1 }));

record Address(string City, string Code);
record Team(List<int> Members);
```

Output:
```text
True
False
Address { City = Delhi, Code = 411001 }
False
```

Question: Two records hold lists with the same items, but comparing them gives false. Why?
Answer: A record compares each property with that property's own equality. A List is compared by reference, so two different list objects are not equal even when their items match.

# Advanced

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

Question: You need to await a network call while only one caller may be inside. Why not use lock, and what do you use?
Answer: The compiler does not allow await inside a lock, because the code may continue on another thread and a lock belongs to the thread that took it. Use a SemaphoreSlim with a count of one, wait with WaitAsync, and release it in finally.
