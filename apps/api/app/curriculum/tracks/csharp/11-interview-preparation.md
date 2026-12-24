---
title: Interview preparation
level: advanced
---

## Core C# questions and tricky snippets
Interviews for C# usually begin with quick questions about types, then show small programs and ask "what does this print?". The interviewer wants to see whether you know the rules or guess. This lesson trains both.

### How to answer

Say the result first, then the rule, then what you would write in real code. If you are not sure, think aloud: "`record` compares by content, but the list inside is a class, so ...". A clear way of thinking is worth more than a lucky answer.

Read a snippet in this order: which of the types are classes and which are structs, which calls are virtual, what is only described and runs later, and which exceptions can leave a method. Nearly every tricky snippet hides one of these four points.

### Snippet 1: copy or reference

```csharp
using System;

var first = new Settings { Size = 1, Spot = new Spot { X = 1 } };
var second = first;
second.Size = 2;
second.Spot.X = 5;
Spot spot = first.Spot;
spot.X = 9;
Console.WriteLine($"{first.Size} {first.Spot.X}");

class Settings
{
    public int Size;
    public Spot Spot;
}
struct Spot { public int X; }
```

Output:
```text
2 5
```

`Settings` is a class, so `first` and `second` are one object. The field `Spot` is a struct inside that object, and `second.Spot.X = 5` changes it in place. But `spot` is a copy, so 9 is not seen. If `Spot` were a property, `second.Spot.X = 5` would not compile, because a property returns a copy.

### Snippet 2: which method?

```csharp
using System;

Base item = new Derived();
item.Show(5);
((Derived)item).Show(5);

class Base
{
    public virtual void Show(int n) => Console.WriteLine("Base int");
}
class Derived : Base
{
    public override void Show(int n) => Console.WriteLine("Derived int");
    public void Show(object o) => Console.WriteLine("Derived object");
}
```

Output:
```text
Derived int
Derived object
```

The first call is an ordinary override. The second surprises almost everyone. When the compiler looks for a method on `Derived`, methods declared new in `Derived` win over overrides of methods from `Base`, as long as they fit at all. `object` accepts an `int`, so it is chosen. The lesson: avoid overloads that differ only between a general and a special type.

### Snippet 3: when does it run?

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

var numbers = new List<int> { 1, 2, 3 };
int limit = 1;
IEnumerable<int> query = numbers.Where(n => n > limit);
limit = 2;
numbers.Add(4);
Console.WriteLine(string.Join(",", query));

try
{
    IEnumerable<int> broken = Checked(null);
    Console.WriteLine("no error yet");
    broken.First();
}
catch (ArgumentNullException)
{
    Console.WriteLine("error at the first element");
}

static IEnumerable<int> Checked(int[]? items)
{
    ArgumentNullException.ThrowIfNull(items);
    foreach (int item in items)
    {
        yield return item;
    }
}
```

Output:
```text
3,4
no error yet
error at the first element
```

Two rules meet: the query runs when it is read, and the lambda sees the variable `limit` and not its old value.

### Snippet 4: finally and return

```csharp
using System;

Console.WriteLine(Test());

static int Test()
{
    int value = 1;
    try
    {
        return value;
    }
    finally
    {
        value = 2;
        Console.WriteLine("finally");
    }
}
```

Output:
```text
finally
1
```

`return value` calculates the result and puts it aside. Then `finally` runs and changes the variable, but not the stored result. If `value` were a reference to a list and `finally` added an element, the caller would see the element.

### Snippet 5: strings and equality

```csharp
using System;

object a = "tea";
object b = new string(new[] { 't', 'e', 'a' });
Console.WriteLine(a == b);
Console.WriteLine(a.Equals(b));
Console.WriteLine((string)a == (string)b);
```

Output:
```text
False
True
True
```

`==` is chosen by the types that the compiler sees. For `object` it compares references, for `string` the characters. `Equals` is virtual, so the real type decides.

### Fast comparisons

| Pair | Difference |
|---|---|
| `class` and `struct` | reference and heap object, value that is copied |
| `const` and `readonly` | fixed when compiled, fixed after construction |
| `ref` and `out` | must have a value before, must get one inside |
| `IEnumerable` and `IQueryable` | runs in memory, is translated |
| `Task` and `Thread` | a promise of a result, a worker of the system |
| `Dispose` and finalizer | called by you, called by the GC at some time |
| `throw` and `throw e` | keeps the trace, starts a new one |
| `is` and `as` | test with a variable, conversion or null |
| `string` and `StringBuilder` | never changes, has a growing buffer |
| `virtual` and `abstract` | may be replaced, must be written |

### Exercise

What does this print, and why? `int? a = null; Console.WriteLine(a == null); Console.WriteLine(a > 0 || a <= 0); Console.WriteLine((a ?? 0) + 1);`

### Solution

```csharp
using System;

int? a = null;
Console.WriteLine(a == null);
Console.WriteLine(a > 0 || a <= 0);
Console.WriteLine((a ?? 0) + 1);
```

Output:
```text
True
False
1
```

Equality with null works as you expect. The comparisons `>` and `<=` are both false when a value is missing, so the sentence "a number is above zero or not above zero" is false here. In real code, handle the missing value first.

### Key points

- Result, rule, real code: answer in this order.
- For each `=`, ask whether a reference or a value is copied.
- For each sequence, ask when it runs and how often.
- `==` depends on the type of the variable, `Equals` on the real object.

### Questions

Question: What is the difference between string and String?
Answer: None. string is a keyword of C# that stands for the type System.String. The same holds for int and System.Int32. By convention, the keywords are used in code.

Question: Can you change a string through reflection or unsafe code, and should you?
Answer: Technically the memory can be changed with unsafe code, but it breaks a basic promise. Equal literals share one object, and hash codes and dictionary keys rely on the content staying the same. The result would be errors in unrelated places.

Question: What is the difference between an abstract class with only abstract methods and an interface?
Answer: A class can implement many interfaces but inherit only one class. An abstract class can later get fields, constructors and shared code. An interface is the better choice for a pure description of abilities.

Question: Why does a list of structs not let you write list[0].X = 5?
Answer: The indexer returns a copy of the struct. Changing the copy would have no effect, so the compiler reports an error. With an array it works, because an array element is a variable. For a list, take the value out, change it and write it back.

Question: What are the differences between is, as and a cast?
Answer: is tests the type and can give a variable. as converts or returns null, and works only for reference types and nullable values. A cast converts or throws an InvalidCastException, and it can also run user-defined conversions.

## Async, memory and production scenarios
For experienced people, the second part of the interview is a story: "Your service does X. Why, and what do you do?" There is no single correct answer. The interviewer looks at how you narrow the problem down. Use the same steps each time:

1. What do we see exactly, since when, for whom?
2. What changed?
3. Which resource is short: processor, threads, memory, connections, something outside?
4. What proves it? Counters, a trace, a dump.
5. The small correction now, and the lasting one.

### Scenario 1: slow under load, processor idle

"The service answers in 50 ms. With 300 users, answers take 20 seconds, and the processor is at 10 percent."

An idle processor means waiting. `dotnet-counters` shows a long queue of the thread pool, and the number of threads grows slowly. That is thread pool starvation. A dump shows hundreds of threads in the same method, which calls `client.GetStringAsync(url).Result`. Each request blocks a thread, and the thread that should finish the task gets no turn. Now: raise the minimum number of threads, `ThreadPool.SetMinThreads`, as a bandage. Lasting: `await` all the way up, and an analyzer rule against `.Result`.

### Scenario 2: the desktop program freezes

"The program hangs when the user clicks on Save, but only on this button."

The handler calls `SaveAsync().Wait()`. The continuation inside wants the window's thread, which is standing in `Wait`. Make the handler `async void`, await the task, and put a `try` around it, because nobody else can catch its exceptions.

### Scenario 3: memory climbs for days

Compare two heap dumps. If `EventHandler` objects and view classes grow, subscribers do not unsubscribe. If a `Dictionary` in a static field grows, it is a cache without a limit; use `MemoryCache` with a size and an end time. If the managed heap is small but the process is large, look for undisposed native objects or for many threads. Say which of the three you would check first, and why: look at the size of the managed heap, because it divides the possibilities in half.

### Scenario 4: a number is sometimes wrong

"A counter of downloads is a few percent too low."

`count++` from several threads loses updates. In one process, use `Interlocked.Increment`. With several copies of the service, no lock in the process helps. Count in the database with `set count = count + 1`, or in Redis, or send events and add them up. A strong candidate asks at once: "How many instances run?"

### Scenario 5: works on my machine

"Prices are a hundred times too high on the new server."

`decimal.Parse("12.50")` used a culture in which the point separates thousands, so 1250 came out. The laptop has another language than the server. Use `CultureInfo.InvariantCulture` for all data between machines, and an analyzer such as CA1305 to find every place. Then ask what is already stored wrongly, because correcting the code does not correct the data.

### Questions with a trap

- "Is async faster?" No. It frees threads.
- "Does `ConfigureAwait(false)` make it faster?" In ASP.NET Core there is no context, so no.
- "Should every method be async?" No, only those that wait for something.
- "Does calling `GC.Collect` help against high memory?" It hides the cause and costs pauses.
- "Is a `struct` always faster than a `class`?" No, large ones are copied, and boxing makes objects.
- "Is a `ConcurrentDictionary` enough for thread safety?" Only for single calls.

### Exercise

"Every night at two, our import of 3 million rows ends with `OutOfMemoryException`. The code reads the file with `File.ReadAllLines`, makes entities and calls `db.AddRange(all)` and `SaveChanges` once." Give an answer with today's correction and the lasting one.

### Solution

Three things hold everything in memory at once: the array of lines, the list of entities, and the change tracking of the context, which keeps each entity and its original values. In addition, one transaction with 3 million rows locks the table for long.

Today: read with `File.ReadLines`, take pieces of 1,000 with `Chunk(1_000)`, save each piece with a new context, and remember the number of the last saved piece, so that a restart continues there.

```csharp
int part = 0;
foreach (string[] lines in File.ReadLines(path).Chunk(1_000))
{
    if (++part <= lastSavedPart)
    {
        continue;
    }
    await using var db = await factory.CreateDbContextAsync(token);
    db.Rows.AddRange(lines.Select(ParseRow));
    ImportState state = await db.Imports.SingleAsync(i => i.File == path, token);
    state.Part = part;
    await db.SaveChangesAsync(token);
}
```

The rows and the position are saved in one transaction, so no piece can be lost or doubled. Lasting: use the bulk copy of the database, for example `SqlBulkCopy`, into an empty side table, check the data there, and then move it over with one statement. That is many times faster than single inserts.

### Key points

- Idle processor and slow answers: something waits. Busy processor: something calculates.
- Freezing window: somebody blocks on a task.
- Growing memory: find out first whether the managed heap grows.
- Ask how many copies of the service run before you propose a lock.
- Always name a correction for now and one that lasts.

### Questions

Question: How would you find out why a .NET process uses 4 GB of memory?
Answer: First I look at the counters: is the managed heap large or only the process? If the heap is large, I take two dumps at different times, compare the types that grow and follow the path to the root. If not, I look at native memory, threads and undisposed objects.

Question: What would you do if you find .Result in a hundred places of an old service?
Answer: I start at the entrances with the most traffic and make the whole path async from top to bottom, one endpoint after another, since mixing keeps the problem. An analyzer forbids new cases. Until then, a higher minimum of pool threads reduces the damage.

Question: Two users edit the same record, and one change is lost. How do you prevent it in a .NET application?
Answer: With optimistic concurrency: a version column that is part of the update condition, for example a concurrency token in EF Core. If no row matches, the application informs the user or merges and retries. The version also travels through the form, so changes made during editing are detected.

Question: Your service calls a partner that sometimes needs 30 seconds. What do you change?
Answer: Set a timeout that fits the user, pass the cancellation token, retry only safe calls with growing pauses, and stop calling for a while when most calls fail. If the result is not needed at once, do the call in the background. Libraries such as Polly offer these pieces ready-made.

## Coding and design rounds
In a coding round, you solve a small problem while somebody watches. In a design round, you plan a class or a system. Both are trained by doing them aloud. This lesson shows the steps with complete examples.

### Steps for a coding task

1. Repeat the task in your words, and ask about empty input, size and duplicates.
2. Write one example with its result.
3. Name the simple solution and its cost.
4. Improve it, usually with a dictionary, a set, sorting or two positions.
5. Write it, and speak while you do.
6. Test it with the example and with the edges.

### Example: first letter that appears once

"Find the first character that appears only once in a text." The simple way compares each letter with all others, n times n. Counting first needs two passes:

```csharp
using System;
using System.Collections.Generic;

Console.WriteLine(FirstSingle("swiss"));
Console.WriteLine(FirstSingle("noon") is null);

static char? FirstSingle(string text)
{
    var counts = new Dictionary<char, int>();
    foreach (char c in text)
    {
        counts[c] = counts.GetValueOrDefault(c) + 1;
    }
    foreach (char c in text)
    {
        if (counts[c] == 1)
        {
            return c;
        }
    }
    return null;
}
```

Output:
```text
w
True
```

Going through the text a second time, and not through the dictionary, gives the first one, because the order of a dictionary is not guaranteed. Time grows with n, memory with the number of different letters. Returning `char?` makes "there is none" visible in the type.

### Example: longest run without repetition

"Find the length of the longest part of a text without a repeated letter." Move a window over the text:

```csharp
using System;
using System.Collections.Generic;

Console.WriteLine(LongestRun("abcabcbb"));
Console.WriteLine(LongestRun("abba"));
Console.WriteLine(LongestRun(""));

static int LongestRun(string text)
{
    var lastSeen = new Dictionary<char, int>();
    int start = 0;
    int best = 0;
    for (int i = 0; i < text.Length; i++)
    {
        if (lastSeen.TryGetValue(text[i], out int before) && before >= start)
        {
            start = before + 1;
        }
        lastSeen[text[i]] = i;
        best = Math.Max(best, i - start + 1);
    }
    return best;
}
```

Output:
```text
3
2
0
```

`abba` is the test that finds the usual mistake. At the last `a`, the old position 0 lies before the window, and without `before >= start` the window would move backwards.

### Example: design a small cache

"Write a cache with a maximum size that drops what was not used for the longest time." This is an **LRU cache**. Ask: from several threads? How large? Then combine two structures: a dictionary finds an entry, and a linked list keeps the order of use.

```csharp
using System;
using System.Collections.Generic;

var cache = new LruCache<string, int>(2);
cache.Set("a", 1);
cache.Set("b", 2);
cache.TryGet("a", out _);
cache.Set("c", 3);
Console.WriteLine(cache.TryGet("b", out _));
Console.WriteLine(cache.TryGet("a", out int a) + " " + a);

class LruCache<TKey, TValue>(int capacity) where TKey : notnull
{
    private readonly LinkedList<(TKey Key, TValue Value)> order = new();
    private readonly Dictionary<TKey, LinkedListNode<(TKey Key, TValue Value)>>
        nodes = new();

    public bool TryGet(TKey key, out TValue? value)
    {
        if (!nodes.TryGetValue(key, out var node))
        {
            value = default;
            return false;
        }
        order.Remove(node);
        order.AddFirst(node);
        value = node.Value.Value;
        return true;
    }

    public void Set(TKey key, TValue value)
    {
        if (nodes.Remove(key, out var old))
        {
            order.Remove(old);
        }
        else if (nodes.Count == capacity)
        {
            nodes.Remove(order.Last!.Value.Key);
            order.RemoveLast();
        }
        nodes[key] = order.AddFirst((key, value));
    }
}
```

Output:
```text
False
True 1
```

Every step takes constant time. The key is stored in the list too, or you could not remove the oldest entry from the dictionary. Then name the weak points yourself: it is not safe for several threads, so put a `lock` around both methods, and entries have no end time. In a real project, take `MemoryCache`.

### Design questions about systems

For "design a service that sends reminders", the same order helps: ask, estimate, interface, data, the hard part, failures. The hard part here is sending each reminder once. Store reminders in a table with the due time and a state. Workers take rows with a lock that skips locked ones, send, and mark them. A crash between sending and marking leads to a second mail, so pass a unique id to the mail service. Say which .NET parts you would use: a `BackgroundService` with a `PeriodicTimer`, EF Core or plain SQL, a bounded channel, `HttpClient` with timeouts.

### The last week

- Days 1 and 2: types, equality, strings, collections. Predict the output of snippets, then run them.
- Days 3 and 4: delegates, LINQ, exceptions, `IDisposable`.
- Day 5: async, cancellation, locks. Explain the state machine aloud.
- Day 6: memory, generations, dependency injection, EF Core.
- Day 7: your own project. One hard problem, one mistake, one thing you would do differently.

Bring questions: Which .NET version do they use, and how do they upgrade? How does a change reach production? What does a new colleague do in the first month?

### Exercise

Write `Merge`, which joins overlapping ranges. `(1,3) (8,10) (2,6)` becomes `1-6 8-10`. Touching ranges such as `(1,4) (4,5)` are joined too. State the cost.

### Solution

```csharp
using System;
using System.Collections.Generic;
using System.Linq;

Console.WriteLine(Show(Merge([(1, 3), (8, 10), (2, 6)])));
Console.WriteLine(Show(Merge([(1, 4), (4, 5)])));

static string Show(IEnumerable<(int From, int To)> ranges) =>
    string.Join(" ", ranges.Select(r => $"{r.From}-{r.To}"));

static List<(int From, int To)> Merge(List<(int From, int To)> ranges)
{
    var result = new List<(int From, int To)>();
    foreach (var range in ranges.OrderBy(r => r.From))
    {
        if (result.Count > 0 && range.From <= result[^1].To)
        {
            var last = result[^1];
            result[^1] = (last.From, Math.Max(last.To, range.To));
        }
        else
        {
            result.Add(range);
        }
    }
    return result;
}
```

Output:
```text
1-6 8-10
1-5
```

After sorting by the start, a range can only overlap with the last one of the result, so one pass is enough. `Math.Max` is needed because a range may lie completely inside another. Sorting costs n log n, and that is the total. The input list is not changed, because `OrderBy` makes its own order.

### Key points

- Ask, example, simple solution, better solution, code, test.
- Dictionary and set remove inner loops. Sorting makes neighbors comparable.
- Test with empty input, one element, duplicates and the case that breaks your idea.
- Name the cost in time and memory, and the weak points of your design.

### Questions

Question: How do you state the cost of a solution that sorts and then goes through once?
Answer: Sorting costs O(n log n) and the pass O(n), so the total is O(n log n). For memory I name the extra list or the sorted copy, O(n). I also say whether the input is changed.

Question: Why does an LRU cache need both a dictionary and a linked list?
Answer: The dictionary finds an entry in constant time but knows no order. The linked list keeps the order of use, and a known node can be moved or removed in constant time. Together all operations are constant.

Question: You are stuck in the coding round. What do you do?
Answer: I say what I know and where it stops, and go through a small example by hand. Then I write the simple solution, even if it is slow, and look for repeated work in it. A working simple answer with a clear cost is better than an unfinished clever one.

Question: How would you make the cache from this lesson safe for several threads?
Answer: Both methods change the list and the dictionary together, so one private lock must cover each method completely. A ConcurrentDictionary alone is not enough, because the list has to fit it. For heavy use, I would divide the keys over several caches with their own locks, or use MemoryCache.
