---
title: Delegates, events and LINQ
level: intermediate
---

## Delegates, lambdas and closures
Sometimes a method needs to know not a value but an action: how to compare, what to do when ready, which items to keep. In C# a method can be stored in a variable and passed on. The type of such a variable is a **delegate**.

```csharp
using System;

Func<int, int, int> add = (a, b) => a + b;
Func<string, bool> isShort = text => text.Length < 4;
Action<string> print = Console.WriteLine;

print(add(2, 3).ToString());
print(isShort("tea").ToString());
Console.WriteLine(Repeat(3, n => $"<{n}>"));

static string Repeat(int times, Func<int, string> make)
{
    string result = "";
    for (int i = 1; i <= times; i++)
    {
        result += make(i);
    }
    return result;
}
```

Output:
```text
5
True
<1><2><3>
```

| Type | Meaning |
|---|---|
| `Func<T, R>` | takes a `T`, returns an `R`; the last type is always the result |
| `Action<T>` | takes a `T`, returns nothing |
| `Predicate<T>` | takes a `T`, returns a `bool` |

`(a, b) => a + b` is a **lambda**, a method without a name. With one parameter, the brackets may be left out. For several statements, use braces and `return`. `Console.WriteLine` without brackets, as in the third line, is the method itself and not a call.

You can declare your own delegate type, `delegate decimal PriceRule(decimal price);`. It makes sense when the name explains something, or for parameters with `ref` and `out`. Mostly `Func` and `Action` are enough.

### Closures

A lambda can use variables from around it. It does not get a copy of the value. It keeps the variable itself.

```csharp
using System;
using System.Collections.Generic;

int factor = 2;
Func<int, int> scale = n => n * factor;
factor = 10;
Console.WriteLine(scale(4));

var actions = new List<Func<int>>();
for (int i = 0; i < 3; i++)
{
    actions.Add(() => i);
}
foreach (int x in new[] { 0, 1, 2 })
{
    actions.Add(() => x);
}
foreach (Func<int> action in actions)
{
    Console.Write(action() + " ");
}
Console.WriteLine();
```

Output:
```text
40
3 3 3 0 1 2 
```

`scale` uses 10, the value at the time of the call. In the `for` loop there is one `i` for all rounds, and after the loop it is 3. So all three lambdas give 3. In a `foreach`, each round has its own variable. If you need the value of a `for` variable, copy it inside the loop: `int copy = i;`.

Behind the scenes, the compiler makes a class with the captured variables as fields, and the lambda is a method of it. So a captured variable lives on the heap, as long as the lambda lives. In code that runs millions of times, this costs memory. `static n => n * 2` is a lambda that may capture nothing, and the compiler checks it.

### Several methods in one delegate

A delegate can hold more than one method. `+=` adds one and `-=` removes one. A call runs them in order.

```csharp
using System;

Action<string> log = text => Console.WriteLine($"A {text}");
log += text => Console.WriteLine($"B {text}");
log("start");

Func<int> numbers = () => 1;
numbers += () => 2;
Console.WriteLine(numbers());

Action? nothing = null;
nothing?.Invoke();
```

Output:
```text
A start
B start
2
```

With a result, you get only that of the last one. If one of them throws, the later ones do not run. An empty delegate is `null`, so call it with `?.Invoke()`.

### What delegates are good for

They let you pass behavior without a class. Sorting takes a comparison, LINQ takes conditions, and a cache takes a function that makes a missing value. An interface with a single method does the same job with more ceremony. Prefer the interface when the thing has a name and a state of its own, or when it belongs to the set of services of your application.

> Two lambdas with the same text are two different objects. `log -= text => ...` with a new lambda removes nothing. Keep the delegate in a variable if you want to remove it.

### Exercise

Write `Compose`, which takes two functions `Func<int, int>` and returns a new one that applies the first and then the second. Use it to build "double, then add one", and call it with 5.

### Solution

```csharp
using System;

var doubleThenAdd = Compose(n => n * 2, n => n + 1);
Console.WriteLine(doubleThenAdd(5));
Console.WriteLine(Compose(doubleThenAdd, doubleThenAdd)(1));

static Func<int, int> Compose(Func<int, int> first, Func<int, int> second)
{
    return n => second(first(n));
}
```

Output:
```text
11
7
```

The returned lambda captures `first` and `second`, so they stay alive after `Compose` has returned. The second line gives 1 to 3 to 7.

### Key points

- A delegate is a type for methods. `Func` returns something, `Action` does not.
- A lambda captures the variable and not its value.
- In a `for` loop all lambdas share one variable, in `foreach` each round has its own.
- Delegates can hold several methods, and an empty one is null.

### Questions

Question: What is a delegate?
Answer: A type that describes a method signature. A variable of this type holds one or more methods with that signature and can be called like a method. It is type safe and is the base for lambdas, events and LINQ.

Question: What is a closure, and which trap comes with it?
Answer: A lambda together with the variables it uses from its surroundings. It captures the variables, not their values. So lambdas made in a for loop all see the final value of the counter unless you copy it inside the loop.

Question: What is the difference between Func, Action and Predicate?
Answer: Func returns a value, and its last type argument is the result type. Action returns nothing. Predicate takes one value and returns bool, so it is like Func with bool. They save you from declaring your own delegate types.

Question: What happens if one method in a multicast delegate throws?
Answer: The exception goes to the caller, and the methods after it are not called. If all must run, go through GetInvocationList and call each inside its own try block.

## Events and subscriptions
A download should tell others about its progress: a window draws a bar, a log writes a line. The download should not know them. An **event** lets an object announce something, and others subscribe if they care.

```csharp
using System;

var download = new Download();
download.Progress += (sender, e) => Console.WriteLine($"bar {e.Percent}");
download.Progress += OnProgress;
download.Run();
download.Progress -= OnProgress;
download.Run();

static void OnProgress(object? sender, ProgressEventArgs e)
{
    if (e.Percent == 100)
    {
        Console.WriteLine("log: ready");
    }
}

class ProgressEventArgs(int percent) : EventArgs
{
    public int Percent { get; } = percent;
}

class Download
{
    public event EventHandler<ProgressEventArgs>? Progress;

    public void Run()
    {
        foreach (int percent in new[] { 50, 100 })
        {
            Progress?.Invoke(this, new ProgressEventArgs(percent));
        }
    }
}
```

Output:
```text
bar 50
bar 100
log: ready
bar 50
bar 100
```

- `event` in front of a delegate field limits what others can do: only `+=` and `-=`. They cannot call it, and they cannot remove the others by setting it to null.
- `EventHandler<T>` is the usual type: a method with the sender and an object with the data.
- `Progress?.Invoke(...)` calls all subscribers, or does nothing when there are none.

The subscribers are called one after another, in the thread that raises the event. `Run` waits for all of them. So a slow handler slows the download, and an exception in a handler ends it.

### The memory leak

The object with the event holds a reference to every subscriber. If the publisher lives long and the subscriber should go away, it cannot: it is still referenced, and the garbage collector must keep it.

A common case: each window of a program subscribes to a static settings object, and closed windows stay in memory for ever. The cure is to unsubscribe when the subscriber is finished, typically in `Dispose`:

```csharp
sealed class PriceView : IDisposable
{
    private readonly PriceFeed feed;

    public PriceView(PriceFeed feed)
    {
        this.feed = feed;
        feed.Changed += OnChanged;
    }

    private void OnChanged(object? sender, EventArgs e) { /* redraw */ }

    public void Dispose() => feed.Changed -= OnChanged;
}
```

The other direction is harmless. If the publisher dies first, nothing holds it.

Remember that you can only remove what you have added: the same method, or the same lambda kept in a variable.

### Events and threads

If two threads raise and subscribe at the same time, `Progress?.Invoke` is safe, because it reads the field once. But a handler may still be called shortly after it was removed. In desktop programs, a handler that is called from another thread must not touch the window directly.

### Asynchronous handlers

A handler has no result, so an asynchronous one is `async void`. That is the one place where this is accepted. An exception in it cannot be caught by the publisher and can end the program, so put a `try` around its whole body.

### Event, callback or something else?

| Need | Use |
|---|---|
| exactly one receiver, required | a parameter of type `Action` or an interface |
| any number of receivers, inside one program | an event |
| receivers in other threads that need time | a `Channel`, see the chapter on threads |
| receivers in other programs | a message broker |
| streams of values that you filter and combine | `IObservable<T>` with the Rx library |

Events are common in desktop programs and in libraries that should not know their users. In services, a direct call or a message is often clearer, because the reader can see who reacts.

> The name of an event says what happened or happens: `Closing` before, `Closed` after. The method that raises it is called `OnClosed` by convention.

### Exercise

Write a class `Stock` with `Take(int pieces)` and an event `Low` that is raised once, when the number falls below 5, and not again for each further piece. Start with 7 and take 1, 2, 1.

### Solution

```csharp
using System;

var stock = new Stock(7);
stock.Low += (_, _) => Console.WriteLine($"low: {stock.Pieces} left");
foreach (int pieces in new[] { 1, 2, 1 })
{
    stock.Take(pieces);
    Console.WriteLine(stock.Pieces);
}

class Stock(int pieces)
{
    public event EventHandler? Low;

    public int Pieces { get; private set; } = pieces;

    public void Take(int count)
    {
        bool wasEnough = Pieces >= 5;
        Pieces -= count;
        if (wasEnough && Pieces < 5)
        {
            Low?.Invoke(this, EventArgs.Empty);
        }
    }
}
```

Output:
```text
6
low: 4 left
4
3
```

The event is raised at the change from "enough" to "low". The state is changed before the event, so a handler that reads `Pieces` sees the new number.

### Key points

- An event is a delegate that outsiders can only add to and remove from.
- Handlers run in the thread of the publisher, one after another.
- The publisher keeps subscribers alive. Unsubscribe, or they leak.
- Change the state first, then raise the event.

### Questions

Question: What is the difference between a delegate field and an event?
Answer: A public delegate field can be called, replaced or set to null by everybody. An event allows outside code only += and -=. Only the class that declares it can raise it, so subscribers cannot disturb each other.

Question: How can events cause a memory leak in C#?
Answer: The publisher holds references to all handlers and so to their objects. If the publisher lives longer than the subscriber and nobody unsubscribes, the subscriber can never be collected. Unsubscribe in Dispose, or use weak references in special cases.

Question: Are event handlers called asynchronously?
Answer: No. Invoke calls them one after another in the current thread and returns after the last. A slow handler blocks the publisher, and an exception stops the remaining handlers.

Question: When is async void acceptable?
Answer: Only for event handlers, because the event type demands void. The caller cannot wait or catch exceptions, so the handler needs its own try block. All other async methods should return a Task.

## Extension methods, operators and iterators
Three features make your own types feel like part of the language. LINQ, the subject of the next lessons, is built from them.

### Extension methods

You would like to write `text.Shorten(10)`, but `string` is not your class. An **extension method** is a static method whose first parameter has `this` in front. It can then be called as if it belonged to the type.

```csharp
using System;

Console.WriteLine("a very long title".Shorten(6));
Console.WriteLine("short".Shorten(6));
Console.WriteLine(((string?)null).OrEmpty().Length);

static class TextExtensions
{
    public static string Shorten(this string text, int length) =>
        text.Length <= length ? text : text[..length] + "...";

    public static string OrEmpty(this string? text) => text ?? "";
}
```

Output:
```text
a very...
short
0
```

The compiler turns `"short".Shorten(6)` into `TextExtensions.Shorten("short", 6)`. So nothing is changed in `string`, private members are not visible, and the call works even for null. A real method of the type always wins over an extension with the same signature. The class must be static, and its namespace must be brought in with `using`.

Since C# 14 there is a second form, an `extension(string text) { ... }` block, which also allows properties. The older form stays valid.

Use extensions for small helpers on types that you cannot change, and for methods on interfaces. Do not put business rules on `string` or `int`, because then they appear on every text of the program.

### Operators

For types that behave like numbers, define operators:

```csharp
using System;

var a = new Vector(1, 2);
var b = new Vector(3, 4);
Console.WriteLine(a + b);
Console.WriteLine(2 * a == new Vector(2, 4));

readonly record struct Vector(int X, int Y)
{
    public static Vector operator +(Vector l, Vector r) =>
        new(l.X + r.X, l.Y + r.Y);

    public static Vector operator *(int factor, Vector v) =>
        new(factor * v.X, factor * v.Y);
}
```

Output:
```text
Vector { X = 4, Y = 6 }
True
```

Do it only when the meaning is obvious to everyone. `order + customer` helps nobody. Conversions exist too: `implicit operator` works without a cast and must never lose anything, and `explicit operator` needs one.

### Iterators

A method that returns `IEnumerable<T>` can give its values one after another with `yield return`. The compiler builds an object from it that remembers where the method stopped.

```csharp
using System;
using System.Collections.Generic;

foreach (int n in Doubling(100))
{
    if (n > 10)
    {
        break;
    }
    Console.Write(n + " ");
}
Console.WriteLine("end");

static IEnumerable<int> Doubling(int max)
{
    Console.Write("[start] ");
    for (int n = 1; n <= max; n *= 2)
    {
        yield return n;
    }
    Console.Write("[never reached] ");
}
```

Output:
```text
[start] 1 2 4 8 end
```

The method does not run when you call it. It begins at the first step of the loop, runs to `yield return`, gives the value and waits. After the `break`, the rest is never executed. This has three consequences:

- **Little memory.** An iterator can go through a file with a billion lines, one at a time.
- **Endless sequences** are possible, as long as the reader stops.
- **Late errors.** A check of the arguments at the top runs only when somebody starts to read. For an early check, split it: a normal method checks and then calls the iterator.

Each `foreach` starts the method again from the beginning. If it reads a file, the file is read twice. A `using` or `finally` inside is executed when the loop ends, also with `break`.

### How foreach works

`foreach` asks for an **enumerator** with `GetEnumerator()`, then calls `MoveNext()` until it returns false, and reads `Current` each time. Any type with these members works. Lists have a special enumerator that is a struct, so that looping makes no object on the heap.

> An iterator over a `List` that is changed between two steps fails like `foreach` does. If the caller may change the list, go over a copy.

### Exercise

Write an extension `InGroupsOf(size)` for `IEnumerable<T>` that gives lists with up to `size` elements. The numbers 1 to 5 in groups of 2 give `1 2 | 3 4 | 5`. A size below 1 must throw at once, not at the first step.

### Solution

```csharp
using System;
using System.Collections.Generic;

foreach (List<int> group in new[] { 1, 2, 3, 4, 5 }.InGroupsOf(2))
{
    Console.Write(string.Join(" ", group) + " | ");
}
Console.WriteLine();

static class SequenceExtensions
{
    public static IEnumerable<List<T>> InGroupsOf<T>(
        this IEnumerable<T> items, int size)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(size, 1);
        return Iterate(items, size);
    }

    private static IEnumerable<List<T>> Iterate<T>(IEnumerable<T> items, int size)
    {
        var group = new List<T>(size);
        foreach (T item in items)
        {
            group.Add(item);
            if (group.Count == size)
            {
                yield return group;
                group = new List<T>(size);
            }
        }
        if (group.Count > 0)
        {
            yield return group;
        }
    }
}
```

Output:
```text
1 2 | 3 4 | 5 | 
```

The public method has no `yield`, so its check runs at the call. A new list is made for each group. If you emptied and reused one list, a caller who keeps the groups would see the same content in all of them. The library has this method under the name `Chunk`.

### Key points

- An extension method is a static method that is written like a member. It changes nothing in the type.
- Operators need an obvious meaning.
- `yield return` makes a sequence that runs step by step, only while somebody reads.
- Checks inside an iterator run late. Put them into a normal method around it.

### Questions

Question: How does an extension method work, and what can it not do?
Answer: The compiler rewrites the call into a normal static method call with the object as the first argument. It cannot see private members or replace existing methods. If the type has a fitting method of its own, that one is used.

Question: What happens when you call a method that contains yield return?
Answer: Its body does not run yet. You get an object that implements IEnumerable. Each step of the loop runs the code to the next yield return and then stops. Every new loop starts from the beginning.

Question: Why does an argument check in an iterator method throw later than expected?
Answer: The whole body, including the check, runs only when the first element is requested. To fail at the call, use a normal public method that checks and then returns the result of a private iterator.

Question: What does foreach need from a type?
Answer: A GetEnumerator method whose result has MoveNext and Current. Usually this comes from IEnumerable, but the compiler only looks for the members. If the enumerator is disposable, foreach disposes it at the end.

## LINQ: filter, project and sort
**LINQ** is a set of methods that describe what you want from a sequence: which elements, in which form, in which order. It replaces loops with sentences.

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

var books = new List<Book>
{
    new("Rivers", 2019, 18m), new("Stars", 2024, 25m),
    new("Bread", 2021, 12m), new("Atlas", 2024, 40m)
};

var names = books
    .Where(b => b.Year >= 2020)
    .OrderByDescending(b => b.Year)
    .ThenBy(b => b.Title)
    .Select(b => $"{b.Title} ({b.Year})");

Console.WriteLine(string.Join(", ", names));

record Book(string Title, int Year, decimal Price);
```

Output:
```text
Atlas (2024), Stars (2024), Bread (2021)
```

Read it from top to bottom: take books since 2020, newest first, equal years by title, and make a text of each. `Where` filters, `Select` changes each element into something else, and `OrderBy` sorts. The source list is not changed.

### The methods for every day

| Method | Gives |
|---|---|
| `Where` | elements that fit |
| `Select` | each element changed |
| `SelectMany` | the inner lists of all elements as one sequence |
| `OrderBy`, `ThenBy`, `OrderDescending` | sorted |
| `Take`, `Skip`, `TakeWhile` | a part |
| `Distinct`, `DistinctBy` | no duplicates |
| `First`, `FirstOrDefault` | the first one |
| `Single`, `SingleOrDefault` | the only one |
| `Any`, `All`, `Contains` | `true` or `false` |
| `Count`, `Sum`, `Min`, `Max`, `Average` | one number |
| `MinBy`, `MaxBy` | the element with the smallest or largest key |
| `ToList`, `ToArray`, `ToDictionary` | a finished collection |

### Choosing one element

```csharp
using System;
using System.Linq;

int[] numbers = { 4, 8, 15 };
Console.WriteLine(numbers.First(n => n > 5));
Console.WriteLine(numbers.FirstOrDefault(n => n > 50));
Console.WriteLine(numbers.FirstOrDefault(n => n > 50, -1));
try
{
    numbers.Single(n => n > 5);
}
catch (InvalidOperationException)
{
    Console.WriteLine("more than one");
}
Console.WriteLine(numbers.Any() + " " + numbers.All(n => n > 4));
```

Output:
```text
8
0
-1
more than one
True False
```

`First` throws if nothing fits. `FirstOrDefault` gives the default, 0 for numbers and null for objects. `Single` says "there must be exactly one" and throws for two. Use it when a second one would be a mistake that you want to know. For "is there any", write `Any()` and not `Count() > 0`, since `Any` stops at the first element.

### Queries run when you read them

This is the most important property of LINQ. `Where` and `Select` do not work through the list. They build a plan. The work happens when you read: in a `foreach`, or with `ToList`, `Count` or `First`. This is **deferred execution**.

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

var numbers = new List<int> { 1, 2, 3 };
var large = numbers.Where(n =>
{
    Console.Write($"?{n} ");
    return n > 1;
});
Console.WriteLine("nothing yet");
numbers.Add(4);
Console.WriteLine(large.Count());
List<int> fixedCopy = large.ToList();
Console.WriteLine();
numbers.Add(5);
Console.WriteLine(fixedCopy.Count);
```

Output:
```text
nothing yet
?1 ?2 ?3 ?4 3
?1 ?2 ?3 ?4 
3
```

You see two effects. The query sees the 4 that was added after it was written. And every read does all the work again. If you use a result twice, call `ToList()` once and use the list. If the source is a file or a database, this makes the difference between one access and many.

Elements go through the chain one at a time. `Where(...).Select(...).First()` stops as soon as one element comes out at the end. Sorting is an exception, because it must see everything before it can give the first.

### Small helpers

`Select` can also give you the position: `names.Select((name, i) => $"{i + 1}. {name}")`. `OfType<Dog>()` keeps only the elements of one type and skips the rest. `Cast<Dog>()` demands that all are of this type and throws otherwise. `Enumerable.Range(1, 5)` makes the numbers 1 to 5, and `Enumerable.Repeat("-", 3)` repeats a value. `Prepend` and `Append` add one element at an end without changing the source.

### The other way to write it

C# also has a form that looks like SQL:

```csharp
var names = from b in books
            where b.Year >= 2020
            orderby b.Title
            select b.Title;
```

The compiler turns it into the same method calls. It is pleasant for joins and for several `from`, but many methods exist only in the other form. Use what your team uses.

> Do not change things inside a `Select` or `Where`. The code runs later, maybe never, maybe twice. If you want to do something with each element, write a `foreach`.

### Exercise

From the words `"sea", "sun", "tree", "sky", "tea"`, make one text with the distinct first letters of all words with three letters, sorted and in capitals: `S,T`.

### Solution

```csharp
using System;
using System.Linq;

string[] words = { "sea", "sun", "tree", "sky", "tea" };
var letters = words
    .Where(w => w.Length == 3)
    .Select(w => char.ToUpperInvariant(w[0]))
    .Distinct()
    .Order();
Console.WriteLine(string.Join(",", letters));
```

Output:
```text
S,T
```

`Order()` sorts by the elements themselves (.NET 7 and later); in older code you see `OrderBy(c => c)`. Filtering first means that the later steps have less to do.

### Key points

- LINQ describes the result: filter, change, sort, take.
- Most methods build a plan. Reading runs it, each time anew.
- Call `ToList` when you need a result more than once or want a fixed copy.
- `First` for "any fitting one", `Single` for "exactly one, or it is an error".
- No side effects inside a query.

### Questions

Question: What is deferred execution?
Answer: A LINQ query is only a description until something reads it, such as foreach, ToList or Count. It then works with the data as it is at that moment. Reading it twice does the work twice, so store the result with ToList if you need it again.

Question: What is the difference between First, FirstOrDefault and Single?
Answer: First returns the first match and throws if there is none. FirstOrDefault returns the default value in that case. Single throws if there is none or more than one, so it documents that exactly one is expected.

Question: What does SelectMany do?
Answer: It applies a function that returns a sequence for each element and joins all these sequences into one. For example, orders.SelectMany(o => o.Lines) gives all lines of all orders, while Select would give a sequence of lists.

Question: Why prefer Any() over Count() > 0?
Answer: Any stops at the first element. Count may have to go through the whole sequence, and for a query that runs all its work. For a List the difference is small, for a file or a database it can be large.

## LINQ: group, join and combine
Reports ask questions about groups: how much for each customer, the best of each category, which products were never sold. LINQ can answer them in a few lines.

### Grouping

`GroupBy` puts elements with the same key together. Each group is a sequence with a property `Key`.

```csharp
using System;
using System.Linq;

var sales = new[]
{
    new Sale("tea", "Asha", 3), new Sale("ink", "Ben", 1),
    new Sale("tea", "Ben", 2), new Sale("ink", "Asha", 4),
    new Sale("pen", "Ben", 1)
};

var report = sales
    .GroupBy(s => s.Item)
    .Select(g => new
    {
        Item = g.Key,
        Pieces = g.Sum(s => s.Pieces),
        Best = g.MaxBy(s => s.Pieces)!.Buyer
    })
    .OrderByDescending(r => r.Pieces)
    .ThenBy(r => r.Item);

foreach (var row in report)
{
    Console.WriteLine($"{row.Item,-4}{row.Pieces,2} {row.Best}");
}

record Sale(string Item, string Buyer, int Pieces);
```

Output:
```text
ink  5 Asha
tea  5 Asha
pen  1 Ben
```

`new { Item = ... }` is an **anonymous type**, a class without a name that the compiler makes. It is handy inside a method. To return it, write a record instead.

For a key of several fields, use a tuple or an anonymous type: `GroupBy(s => (s.Item, s.Buyer))`.

### Looking up quickly

`ToDictionary(p => p.Id)` makes a dictionary and throws if a key appears twice. `ToLookup(s => s.Buyer)` allows several values for each key. It is like a finished `GroupBy`: `lookup["Asha"]` gives all her sales, and a missing key gives an empty sequence and no error.

### Joining two lists

```csharp
using System;
using System.Linq;

var customers = new[]
{
    (Id: 1, Name: "Asha"), (Id: 2, Name: "Ben"), (Id: 3, Name: "Chen")
};
var orders = new[]
{
    (CustomerId: 1, Total: 30), (CustomerId: 1, Total: 12),
    (CustomerId: 2, Total: 7)
};

var inner = customers.Join(orders, c => c.Id, o => o.CustomerId,
    (c, o) => $"{c.Name}:{o.Total}");
Console.WriteLine(string.Join(" ", inner));

var all = customers.GroupJoin(orders, c => c.Id, o => o.CustomerId,
    (c, list) => $"{c.Name}:{list.Sum(o => o.Total)}");
Console.WriteLine(string.Join(" ", all));
```

Output:
```text
Asha:30 Asha:12 Ben:7
Asha:42 Ben:7 Chen:0
```

`Join` gives a row for each matching pair, so Chen is missing. `GroupJoin` gives every customer with the list of their orders, also an empty one. It is the way to a left join. .NET 10 adds `LeftJoin` for the flat form. Both build a lookup from the second list, so the time grows with the sum of the lengths. A `Where` inside a `Select` over two lists would grow with the product.

### Lists inside lists

Orders have lines, and you want one row for each line together with its order. `SelectMany` opens the inner lists. Its second function combines the outer and the inner element:

```csharp
var rows = orders.SelectMany(
    order => order.Lines,
    (order, line) => (order.Id, line.Product, line.Quantity));
```

An order without lines gives no row. If you want one anyway, add `DefaultIfEmpty()` to the inner list: `order => order.Lines.DefaultIfEmpty()`. Then `line` is null for such orders, and the combining function must handle that.

### Set operations and pairs

```csharp
using System;
using System.Linq;

int[] a = { 1, 2, 3, 4 };
int[] b = { 3, 4, 5 };
Console.WriteLine(string.Join(" ", a.Intersect(b)));
Console.WriteLine(string.Join(" ", a.Except(b)));
Console.WriteLine(string.Join(" ", a.Union(b)));
Console.WriteLine(string.Join(" ", a.Zip(b, (x, y) => x * y)));
Console.WriteLine(string.Join(" | ", a.Chunk(3).Select(c => string.Join(",", c))));
Console.WriteLine(a.Aggregate(1, (product, n) => product * n));
```

Output:
```text
3 4
1 2
1 2 3 4 5
3 8 15
1,2,3 | 4
24
```

`Zip` joins two sequences step by step and stops with the shorter one. `Chunk` cuts into pieces. `Aggregate` is the general form: it carries a value from element to element. If `Sum` or `Max` fits, use that, because it says more.

There are forms with a key: `ExceptBy`, `UnionBy`, `IntersectBy`. They compare by one property.

### Empty sequences

| Method | On an empty sequence |
|---|---|
| `Sum`, `Count` | 0 |
| `Any` | false |
| `All` | true |
| `Max`, `Min`, `Average` | throws for numbers |
| `First`, `Single` | throws |

An average of nothing has no value, so it throws an `InvalidOperationException`. Convert to a nullable type for a null result: `items.Average(i => (double?)i.Price)`. And `All` on nothing is true, which surprises people: there is no element that breaks the condition.

The order of the steps matters for the cost and sometimes for the result. Filter before you sort and before you group, because the later steps then have less to do. `Take(10)` before `OrderBy` takes the first ten as they come and sorts only those. After it, you get the ten smallest of the whole list.

> Before you write a long chain, ask whether a reader understands it in a minute. Two named steps with `var` in between cost nothing, because nothing runs until the end.

### Exercise

Given marks as pairs (student, mark), print for each student with at least two marks the name and the average with one digit, the best first: Asha 1 and 2, Ben 3, Chen 2 and 2.

### Solution

```csharp
using System;
using System.Globalization;
using System.Linq;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
var marks = new[]
{
    ("Asha", 1), ("Ben", 3), ("Chen", 2), ("Asha", 2), ("Chen", 2)
};
var lines = marks
    .GroupBy(m => m.Item1, m => m.Item2)
    .Where(g => g.Count() >= 2)
    .Select(g => (Name: g.Key, Average: g.Average()))
    .OrderBy(r => r.Average)
    .Select(r => $"{r.Name} {r.Average:F1}");
Console.WriteLine(string.Join(", ", lines));
```

Output:
```text
Asha 1.5, Chen 2.0
```

The second function in `GroupBy` chooses what goes into the groups, here only the mark. The `Where` after the grouping filters whole groups, like `having` in SQL. The best mark here is the smallest.

### Key points

- `GroupBy` gives groups with a `Key`. Calculate inside with `Sum`, `MaxBy` and others.
- `Join` drops elements without a partner, `GroupJoin` keeps them.
- `ToLookup` holds several values for a key and is kind to missing ones.
- `Max` and `Average` throw on empty number sequences, and `All` is true.

### Questions

Question: How do you write a left join with LINQ?
Answer: With GroupJoin, which gives each element of the first list with the possibly empty sequence of matches. For flat rows, follow with SelectMany and DefaultIfEmpty, or use LeftJoin from .NET 10. A plain Join drops elements without a match.

Question: What is the difference between GroupBy and ToLookup?
Answer: GroupBy is deferred and gives a sequence of groups, evaluated again on each read. ToLookup runs at once and returns a structure in memory that you can ask by key many times. A missing key gives an empty sequence.

Question: What does All return for an empty sequence, and why?
Answer: True, because no element breaks the condition. This can hide mistakes, for example "all tests passed" when there were no tests. Combine it with Any when emptiness should count as a failure.

Question: How would you find duplicates in a list with LINQ?
Answer: Group by the value, keep groups with more than one element, and select the key: items.GroupBy(x => x).Where(g => g.Skip(1).Any()).Select(g => g.Key). For very large lists, one pass with a HashSet uses less memory.

## LINQ inside: cost, databases and your own operators
The same line of LINQ can loop over a list or become SQL that runs on a server far away. To use it well, you must know which of the two happens.

### Two interfaces

| Point | `IEnumerable<T>` | `IQueryable<T>` |
|---|---|---|
| Works on | objects in memory | a source with its own language, such as a database |
| `Where` takes | a compiled function, `Func` | a description of the function, an expression tree |
| Runs | in your process | is translated, for example to SQL |

An **expression tree** is code as data. The compiler does not turn `p => p.Price > 10` into machine code. It builds an object that says: "a parameter p, its property Price, greater than, the constant 10". A provider such as EF Core reads this object and writes SQL.

```csharp
IQueryable<Product> cheap = db.Products.Where(p => p.Price < 10);
var firstTen = await cheap.OrderBy(p => p.Name).Take(10).ToListAsync();
```

```sql
SELECT p."Id", p."Name", p."Price" FROM "Products" AS p
WHERE p."Price" < 10 ORDER BY p."Name" LIMIT 10
```

The whole chain became one statement, and ten rows travel over the network. Two mistakes destroy this:

- **Too early into memory.** `db.Products.ToList().Where(...)` loads the complete table first. The same happens silently when a method returns `IEnumerable<Product>`: from there on, every `Where` runs in memory.
- **Untranslatable code.** The database does not know your method `IsPopular(p)`. EF Core throws an exception and says that the query could not be translated. Write the condition with simple comparisons, or do that part after `AsEnumerable()`, when few rows are left.

### What does it cost?

Each step in memory calls a function for each element, and the chain makes a few small objects. For normal business code, this is nothing. In a loop that runs a million times a second, a plain `for` is faster.

More often the shape is the problem:

```csharp
foreach (Order order in orders)
{
    Customer c = customers.First(x => x.Id == order.CustomerId);
}
```

With 10,000 orders and 10,000 customers, this makes up to 100 million comparisons. Build a dictionary once, `customers.ToDictionary(c => c.Id)`, and each lookup is one step.

Some methods know shortcuts. `Count()` on a list reads its `Count` property. `OrderBy(...).First()` looks for the smallest without sorting everything. But do not rely on it blindly: `MinBy` says directly what you mean.

### The same query twice

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

int reads = 0;
IEnumerable<int> Read()
{
    reads++;
    yield return 3;
    yield return 9;
}

IEnumerable<int> values = Read().Where(v => v > 1);
if (values.Any())
{
    Console.WriteLine(values.Max() + values.Count());
}
Console.WriteLine($"read {reads} times");
```

Output:
```text
11
read 3 times
```

`Any`, `Max` and `Count` each start again. If `Read` asks a web service, that is three requests, and the answers may differ. A parameter of the type `IEnumerable<T>` can always hide such a query. If your method reads it more than once, make a list first, or ask for `IReadOnlyCollection<T>`.

### Writing your own operator

With extension methods and `yield`, you can add what is missing. This one gives each element together with the one before:

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

int[] meter = { 100, 130, 125, 160 };
var changes = meter.Pairwise((before, now) => now - before);
Console.WriteLine(string.Join(" ", changes));
Console.WriteLine(new[] { 5 }.Pairwise((a, b) => a + b).Count());

static class MoreLinq
{
    public static IEnumerable<R> Pairwise<T, R>(
        this IEnumerable<T> source, Func<T, T, R> combine)
    {
        using IEnumerator<T> e = source.GetEnumerator();
        if (!e.MoveNext())
        {
            yield break;
        }
        T previous = e.Current;
        while (e.MoveNext())
        {
            yield return combine(previous, e.Current);
            previous = e.Current;
        }
    }
}
```

Output:
```text
30 -5 35
0
```

It reads the source once, keeps one element in memory and is as lazy as the built-in methods. `yield break` ends the sequence.

### Parallel

`source.AsParallel()` spreads the work over several processor cores. It pays off only for heavy calculations on many elements. The order of the results is lost unless you add `AsOrdered()`, and the function must not change shared data. For waiting on the network it is the wrong tool.

> Look at the SQL that EF Core sends. In development, switch on the logging of commands. A query that looks harmless in C# can be a full read of a large table.

### Exercise

This method is slow, although `products` has only 200,000 rows in the database. Find two problems and correct them.

```csharp
IEnumerable<Product> All() => db.Products;

decimal AveragePrice(string category) =>
    All().Where(p => p.Category == category).ToList()
         .Average(p => p.Price);
```

### Solution

`All` returns `IEnumerable`, so `Where` runs in memory, and the whole table is loaded for each call. Then `ToList` stores products only to calculate one number. Return `IQueryable<Product>`, or use the set directly:

```csharp
Task<decimal?> AveragePrice(string category) =>
    db.Products.Where(p => p.Category == category)
        .AverageAsync(p => (decimal?)p.Price);
```

Now the database calculates, and one number comes back. The conversion to `decimal?` gives null for a category without products, where the old version throws.

### Key points

- `IEnumerable` runs functions in memory. `IQueryable` translates expressions to another language.
- Filter, sort and count in the database, and load only the result.
- A search inside a loop is quadratic. Build a dictionary first.
- Each read of a deferred query does the work again.

### Questions

Question: What is the difference between IEnumerable and IQueryable?
Answer: With IEnumerable the operators take delegates and run in the memory of the process. With IQueryable they take expression trees, which a provider translates, for example to SQL. If you change to IEnumerable too early, all rows are loaded and filtered in memory.

Question: What is an expression tree?
Answer: A lambda stored as a data structure and not as compiled code. A program can look at it, change it or translate it. EF Core uses it to turn C# conditions into SQL. It can also be compiled into a delegate at run time.

Question: Is LINQ slow compared to a plain loop?
Answer: It has a small cost for each element through delegate calls and some allocations. In most code the readability is worth more. In very hot paths a loop can be better, which should be measured. Bad shapes, such as a search inside a loop or loading a whole table, cost far more than LINQ itself.

Question: Your method receives an IEnumerable and uses it twice. What can go wrong?
Answer: It may be a deferred query, so the work runs twice, costs double, and can give different results. Convert it to a list at the beginning, or change the parameter to IReadOnlyCollection to show that a finished collection is needed.
