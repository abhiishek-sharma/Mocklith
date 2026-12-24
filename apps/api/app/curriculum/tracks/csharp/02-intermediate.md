---
title: Going further
level: intermediate
---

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

### Key points

- The query runs only when its results are read, and it runs again on each read.

### Questions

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

### Key points

- The object that owns the event keeps a reference to every subscriber.

### Questions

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

### Key points

- The collector only tracks memory and runs at a time you do not control.

### Questions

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

### Key points

- A record compares each property with that property's own equality.

### Questions

Question: Two records hold lists with the same items, but comparing them gives false. Why?
Answer: A record compares each property with that property's own equality. A List is compared by reference, so two different list objects are not equal even when their items match.
