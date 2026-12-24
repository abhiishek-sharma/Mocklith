---
title: Text, dates and collections
level: basic
---

## Strings and StringBuilder
A `string` is a row of characters. You use it in every program, and two of its properties decide how you should use it: it is an object, and it never changes.

```csharp
using System;

string city = "  Pune  ";
string clean = city.Trim();
Console.WriteLine($"[{clean}] {clean.Length} {clean[0]}");
Console.WriteLine(clean.ToUpperInvariant());
Console.WriteLine(clean.Replace("P", "T") + " " + clean);
Console.WriteLine(clean.Contains("un") + " " + clean.IndexOf("ne"));
Console.WriteLine("a;b;;c".Split(';').Length);
Console.WriteLine(string.Join("-", "red", "blue"));
Console.WriteLine("2026-05-10".Substring(5, 2));
Console.WriteLine("2026-05-10"[..4]);
```

Output:
```text
[Pune] 4 P
PUNE
Tune Pune
True 2
4
red-blue
05
2026
```

Each method returns a new string. `clean.Replace(...)` did not touch `clean`. A frequent mistake is to write `clean.Trim();` and ignore the result.

Positions start at 0. `Substring(5, 2)` means "from position 5, two characters". `[..4]` is a **range**: everything before position 4. `[^1]` is the last character. An index outside throws an exception.

### Useful methods

| Method | Does |
|---|---|
| `Trim`, `TrimStart`, `TrimEnd` | remove white space at the ends |
| `StartsWith`, `EndsWith`, `Contains` | test |
| `IndexOf`, `LastIndexOf` | position, or -1 |
| `Split` | parts as an array; an option can drop empty ones |
| `string.Join` | one text from many |
| `PadLeft`, `PadRight` | fill up to a width |
| `string.IsNullOrWhiteSpace` | is there anything useful in it? |

### Comparing

`==` compares the characters, so two different string objects with the same text are equal. It distinguishes capital letters. For a comparison without that, say so:

```csharp
using System;

string a = "Straw";
string b = "STRAW";
Console.WriteLine(a == b);
Console.WriteLine(a.Equals(b, StringComparison.OrdinalIgnoreCase));
Console.WriteLine(string.CompareOrdinal("a", "b") < 0);
```

Output:
```text
False
True
True
```

**Ordinal** means that the raw characters are compared. Use it for file names, keys, codes and everything technical. The other way, by **culture**, follows the rules of a language and is meant for sorting names that people read. The difference is real: in Turkish, the small form of `I` is not `i`, so `ToLower()` with a Turkish setting makes `file` out of `FILE` with a different letter. Use `ToUpperInvariant` or an ordinal comparison for technical text.

### Writing text in code

```csharp
using System;

string path = @"C:\data\new";
string json = """
    {
      "name": "Mina"
    }
    """;
Console.WriteLine(path);
Console.WriteLine(json);
Console.WriteLine("tab\tand \"quotes\"");
```

Output:
```text
C:\data\new
{
  "name": "Mina"
}
tab	and "quotes"
```

In a normal string, `\` starts a special sign: `\n` is a new line, `\t` a tab, `\"` a quote. With `@` in front, the backslash is an ordinary character. A **raw string** begins and ends with three quotes and takes everything as it is. The indentation of the closing quotes is removed from each line.

### Building long text

`text += part` in a loop makes a new string each time and copies all that came before. For 10,000 parts, that is about 50 million copied characters per character of a part. `StringBuilder` has a buffer that grows:

```csharp
using System;
using System.Text;

var report = new StringBuilder();
for (int day = 1; day <= 3; day++)
{
    report.Append("Day ").Append(day).AppendLine();
}
report.Length -= Environment.NewLine.Length;
Console.WriteLine(report.ToString());
```

Output:
```text
Day 1
Day 2
Day 3
```

Joining four parts in one line with `+` or `$` needs no builder. The compiler makes one call out of it.

### What is a character?

A `char` holds 16 bits, one unit of the encoding UTF-16. Most characters need one unit. Some signs, such as many rare Chinese characters, need two, so `Length` counts units and not what a person sees. If you cut a text for display, use the class `StringInfo`, or you may cut a sign in half.

> Never build SQL, HTML or commands by joining text from users. Use parameters and the escaping functions of the library.

### Exercise

Write `Initials(string name)`, which returns the first letters in capitals: `" asha  rao "` gives `AR`. It must accept several spaces between the words.

### Solution

```csharp
using System;
using System.Text;

Console.WriteLine(Initials(" asha  rao "));
Console.WriteLine(Initials("ben"));

static string Initials(string name)
{
    var result = new StringBuilder();
    string[] words = name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
    foreach (string word in words)
    {
        result.Append(char.ToUpperInvariant(word[0]));
    }
    return result.ToString();
}
```

Output:
```text
AR
B
```

Without `RemoveEmptyEntries`, the spaces would give empty parts, and `word[0]` would throw on them.

### Key points

- Strings never change. Every method gives a new one, so use the result.
- Say which comparison you mean: ordinal for technical text, culture for sorted lists that people read.
- Use `StringBuilder` for loops, and `+` or `$` for a few parts.
- `Length` counts UTF-16 units and not visible signs.

### Questions

Question: Why are strings immutable in C#?
Answer: It makes them safe to share between variables, threads and as dictionary keys, because nobody can change them. The runtime can also keep one object for equal literals. The price is that each change makes a new string.

Question: When is StringBuilder better than concatenation?
Answer: When the number of parts is large or unknown, usually in a loop. Each += copies the whole text again, so the cost grows with the square of the length. For a few parts in one expression, normal concatenation is as fast and easier to read.

Question: What does StringComparison.OrdinalIgnoreCase do, and why use it?
Answer: It compares the characters by their code without looking at case and without language rules. The result is the same on every machine, and it is fast. Use it for keys, file extensions or header names.

Question: Does == on two strings compare the references?
Answer: No, string defines == to compare the content. If the variables have the type object, == compares references, so use Equals there. Two strings with equal text are therefore equal even when they are different objects.

## Formatting, parsing and dates
Programs turn values into text for people and text into values for calculation. Both directions depend on the country: 1,234.5 in one place is 1.234,5 in another. If you ignore this, your program works on your machine and fails on a server.

### Format strings

After a colon in an interpolated string comes the format, and after a comma the width.

```csharp
using System;
using System.Globalization;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
double value = 1234.5678;
Console.WriteLine($"{value:F2}|{value:N1}|{value:0.#}");
Console.WriteLine($"{42:D5}|{255:X}|{0.256:P0}");
Console.WriteLine($"{"tea",-6}|{3.5,6:F2}|");
```

Output:
```text
1234.57|1,234.6|1234.6
00042|FF|26 %
tea   |  3.50|
```

| Format | Meaning |
|---|---|
| `F2` | two digits after the point |
| `N0` | with separators for thousands |
| `D5` | whole number, filled with zeros |
| `X` | hexadecimal |
| `P1` | percent |
| `0.##` | at most two digits after the point |
| `yyyy-MM-dd` | date |

### Culture

The first line of the program sets the **culture**, the rules of a language and region. `InvariantCulture` is a fixed one that is the same everywhere. Without that line, .NET uses the settings of the user, which is right for a desktop program and wrong for files and messages.

```csharp
using System;
using System.Globalization;

double price = 1234.5;
var german = new NumberFormatInfo
{
    NumberDecimalSeparator = ",",
    NumberGroupSeparator = "."
};
Console.WriteLine(price.ToString("N2", german));
Console.WriteLine(price.ToString("N2", CultureInfo.InvariantCulture));
Console.WriteLine(double.Parse("1.234,5", german) == price);
```

Output:
```text
1.234,50
1,234.50
True
```

The rule: text for people uses the culture of the person. Text for machines, such as files, JSON and web addresses, uses `CultureInfo.InvariantCulture`, in both directions.

### Parsing

`int.Parse("12")` gives the number or throws a `FormatException`. `int.TryParse` returns false and does not throw. Use the second for everything that a person types.

### Dates and times

| Type | Holds | Example |
|---|---|---|
| `DateOnly` | a day | birthday, due date |
| `TimeOnly` | a time of day | opening hours |
| `DateTime` | day and time, zone unclear | older code |
| `DateTimeOffset` | day, time and distance from UTC | a moment that happened |
| `TimeSpan` | a length of time | 90 minutes |

```csharp
using System;
using System.Globalization;

var culture = CultureInfo.InvariantCulture;
var due = new DateOnly(2026, 1, 31);
Console.WriteLine(due.AddMonths(1).ToString("yyyy-MM-dd", culture));
Console.WriteLine(due.AddDays(1).DayOfWeek);

var start = new DateTimeOffset(2026, 5, 10, 9, 30, 0, TimeSpan.FromHours(2));
var end = start.AddMinutes(95);
TimeSpan length = end - start;
Console.WriteLine($"{length.TotalHours:F2} h = {length.Hours}:{length.Minutes}");
Console.WriteLine(start.ToUniversalTime().ToString("O", culture));

DateTimeOffset same = DateTimeOffset.Parse("2026-05-10T07:30:00Z", culture);
Console.WriteLine(start == same);
```

Output:
```text
2026-02-28
Sunday
1.58 h = 1:35
2026-05-10T07:30:00.0000000+00:00
True
```

- One month after January 31 is February 28. The library uses the last day that exists.
- `TotalHours` is the whole length in hours. `Hours` is only the hour part. Mixing them up is a classic mistake.
- `"O"` is the ISO form for machines, which loses nothing.
- Two `DateTimeOffset` values are equal if they mean the same moment.

### Rules for time

1. Store moments in UTC: `DateTimeOffset.UtcNow`. Convert to local time only when you show them.
2. `DateTime.Now` on a server gives the time of the server, not of the user.
3. For a meeting in the future, also store the time zone, because the rules for summer time can change.
4. To measure a duration, use `Stopwatch`. The clock of the computer can be set back while you measure.
5. Code that needs the current time should get a `TimeProvider`. A test then passes one with a fixed time.

### Time zones

A moment becomes a local time through a time zone, which knows the rules for summer and winter. Names in the form `Europe/Berlin` work on all systems with current .NET versions.

```csharp
TimeZoneInfo zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Berlin");
DateTimeOffset local = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zone);
```

A distance such as `+02:00` is not a zone. Berlin has it in summer and `+01:00` in winter. So "every day at nine" can only be calculated with the zone, and adding 24 hours to a moment gives the wrong time on two days of the year.

> The month in a format is `MM`, and minutes are `mm`. `yyyy-mm-dd` compiles and prints the minutes where the month should be.

### Exercise

Read the text `"2026-12-24;19.90"` into a date and a decimal, independent of the machine. Print the day of the week and the price with a tax of 19 percent, with two digits.

### Solution

```csharp
using System;
using System.Globalization;

var culture = CultureInfo.InvariantCulture;
string[] parts = "2026-12-24;19.90".Split(';');
DateOnly day = DateOnly.ParseExact(parts[0], "yyyy-MM-dd", culture);
decimal price = decimal.Parse(parts[1], culture);
decimal total = Math.Round(price * 1.19m, 2);
Console.WriteLine($"{day.DayOfWeek} {total.ToString(culture)}");
```

Output:
```text
Thursday 23.68
```

`ParseExact` accepts only this one format, so a swapped day and month is found at once. 19.90 times 1.19 is 23.681, which is rounded to 23.68.

### Key points

- Text for people uses their culture, text for machines uses `InvariantCulture`.
- Use `TryParse` for input from people and `ParseExact` for fixed formats.
- `DateTimeOffset` for moments in UTC, `DateOnly` for days, `TimeSpan` for lengths.
- `TotalHours` and `Hours` are different things.

### Questions

Question: A program writes 3,5 on one machine and 3.5 on another. Why, and what do you do?
Answer: Number formatting follows the current culture of the machine. For files and interfaces, pass CultureInfo.InvariantCulture when writing and when reading. For text that a user reads, the local format is right.

Question: What is the difference between DateTime and DateTimeOffset?
Answer: DateTime stores a day and time with only a vague hint about the zone, so the exact moment may be unclear. DateTimeOffset also stores the distance from UTC and so describes one exact moment. For timestamps, DateTimeOffset is the safer choice.

Question: Why should you store times in UTC?
Answer: UTC has no summer time and is the same on all servers, so values can be compared and subtracted. The local time is made only for display. For future appointments, the time zone is stored too, because its rules may change.

Question: What is the difference between TimeSpan.Minutes and TotalMinutes?
Answer: Minutes is the minute part of the value, from 0 to 59. TotalMinutes is the complete length in minutes with a fraction. For 95 minutes, Minutes is 35 and TotalMinutes is 95.

## Arrays, lists and ranges
An **array** holds a fixed number of values of one type, side by side in memory. A `List<T>` can grow. `T` stands for the type of the elements, so `List<string>` is a list of texts.

```csharp
using System;
using System.Collections.Generic;

int[] temps = { 21, 19, 24 };
temps[1] = 20;
Array.Sort(temps);
Console.WriteLine(string.Join(", ", temps));

var tasks = new List<string> { "write", "test" };
tasks.Add("ship");
tasks.Insert(0, "plan");
tasks.Remove("test");
Console.WriteLine($"{tasks.Count}: {string.Join(", ", tasks)}");
Console.WriteLine(tasks.Contains("ship") + " " + tasks.IndexOf("nap"));
```

Output:
```text
20, 21, 24
3: plan, write, ship
True -1
```

An array has `Length`, a list has `Count`. New arrays are filled with the default of the type: 0, `false` or `null`. An index outside the limits throws `IndexOutOfRangeException` for an array and `ArgumentOutOfRangeException` for a list.

### How a list grows

Inside a `List<T>` is an array. When it is full, the list makes one of twice the size and copies everything. So most calls of `Add` are quick, and a few are expensive. On average it is constant. If you know the number, say it at the start: `new List<string>(10_000)`.

| Action | Cost |
|---|---|
| read or write by index | constant |
| `Add` at the end | constant on average |
| `Insert` or `RemoveAt` at the front | moves all elements |
| `Contains`, `IndexOf` | looks at each element |

If you ask `Contains` often on a long list, use a `HashSet`, which the next lesson shows.

### Ranges and the end

```csharp
using System;

int[] days = { 1, 2, 3, 4, 5, 6 };
Console.WriteLine(days[^1]);
Console.WriteLine(string.Join(" ", days[1..4]));
Console.WriteLine(string.Join(" ", days[^2..]));

int[] copy = days[..];
copy[0] = 99;
Console.WriteLine(days[0]);

int[] joined = [0, .. days[..2], 7];
Console.WriteLine(string.Join(" ", joined));
```

Output:
```text
6
2 3 4
5 6
1
0 1 2 7
```

`^1` counts from the end. `1..4` begins at 1 and ends before 4. A range on an array makes a copy. The last form, with square brackets, is a **collection expression** (C# 12). It works for arrays, lists and other collections, and `..` puts all elements of another one in.

### Assigning is not copying

`int[] b = a;` gives a second name for the same array. To get your own, write `a.ToArray()`, `a[..]` or `new List<int>(list)`. These copies are shallow: if the elements are objects, both collections point to the same objects.

### Removing while you go through

Changing a list inside `foreach` throws an exception. The best way is `RemoveAll` with a condition:

```csharp
using System;
using System.Collections.Generic;

var marks = new List<int> { 45, 80, 30, 91 };
int gone = marks.RemoveAll(mark => mark < 50);
Console.WriteLine($"{gone} removed, {string.Join(" ", marks)}");

marks.Sort((a, b) => b.CompareTo(a));
Console.WriteLine(string.Join(" ", marks));
```

Output:
```text
2 removed, 80 91
91 80
```

`mark => mark < 50` is a small function, a **lambda**: for each mark it answers whether it is below 50. `Sort` with a comparison sorts in your own order. The function returns a negative number, zero or a positive one, and `b.CompareTo(a)` turns the order around. `List.Sort` and `Array.Sort` do not keep the order of equal elements. If you need that, use `OrderBy` from the chapter on LINQ.

### Methods worth knowing

| Method | Does |
|---|---|
| `AddRange`, `InsertRange` | add many elements at once |
| `Find`, `FindIndex`, `Exists` | first match by a condition |
| `Reverse` | turn the order around in place |
| `GetRange(start, count)` | copy a part of a list |
| `BinarySearch` | find in a sorted collection in log n steps |
| `Array.Fill` | set every element to one value |
| `Array.Resize` | make a new array of another length and copy |

`Find` returns the default when nothing fits, so 0 for a list of numbers. Use `FindIndex` if 0 is also a real value, because it returns -1.

### Arrays with more dimensions

`int[,] grid = new int[3, 4];` is a rectangle in one block, used as `grid[row, column]`. `int[][]` is an array of arrays, whose rows can have different lengths. The second is often faster in loops, and most libraries use it.

> Return an empty collection and never `null` from a method. Then every caller can use `foreach` without a check. `[]` or `Array.Empty<int>()` costs no memory.

### Exercise

Write `Rotate(int[] values, int by)`, which returns a new array where every element has moved to the right by `by` places, and those that fall out come in at the left. `Rotate([1,2,3,4,5], 2)` gives `4 5 1 2 3`. Numbers above the length must work.

### Solution

```csharp
using System;

Console.WriteLine(string.Join(" ", Rotate(new[] { 1, 2, 3, 4, 5 }, 2)));
Console.WriteLine(string.Join(" ", Rotate(new[] { 1, 2, 3 }, 7)));

static int[] Rotate(int[] values, int by)
{
    var result = new int[values.Length];
    for (int i = 0; i < values.Length; i++)
    {
        result[(i + by) % values.Length] = values[i];
    }
    return result;
}
```

Output:
```text
4 5 1 2 3
3 1 2
```

The remainder brings each new position back into the array. 7 places in an array of 3 are the same as one place. An empty array works too, because the loop does not run.

### Key points

- Arrays have a fixed length, lists grow by copying into a larger array.
- Reading by index is fast. `Contains` and inserting at the front look at or move many elements.
- `^1` is the last element, and `a..b` stops before b.
- Assigning a collection does not copy it.
- Use `RemoveAll`, never `Remove` inside `foreach`.

### Questions

Question: What is the difference between an array and a List?
Answer: An array has a fixed length. A List wraps an array and replaces it by a larger one when it is full, so it can grow and offers methods such as Add and RemoveAll. Use an array when the size is known and a List otherwise.

Question: What does List.Add cost?
Answer: Usually constant time, because there is free space in the inner array. When it is full, a new array of double size is made and all elements are copied. Averaged over many calls it is still constant. A given capacity avoids the copies.

Question: Are copies of a list with new List(old) deep or shallow?
Answer: Shallow. The new list has its own places, so adding or removing does not affect the other. But if the elements are objects, both lists refer to the same objects, and a change inside one is seen through both.

Question: What is the difference between int[,] and int[][]?
Answer: The first is a rectangular array in one block of memory with equal rows. The second is an array whose elements are arrays, so rows can differ in length and each row is a separate object. Jagged arrays are often faster to read in loops.

## Dictionaries, sets, queues and choosing a collection
Many tasks need more than a row of values: find a customer by number, keep only different words, handle requests in order. The namespace `System.Collections.Generic` has a type for each.

### Dictionary

A `Dictionary<TKey, TValue>` finds a value by its key without searching through everything.

```csharp
using System;
using System.Collections.Generic;

var stock = new Dictionary<string, int>
{
    ["pen"] = 10,
    ["ink"] = 3
};
stock["pen"] -= 1;
stock["cap"] = 5;

if (stock.TryGetValue("ink", out int ink))
{
    Console.WriteLine($"ink: {ink}");
}
Console.WriteLine(stock.GetValueOrDefault("nib", -1));
Console.WriteLine(stock.TryAdd("pen", 99) + " " + stock["pen"]);

var counts = new SortedDictionary<char, int>();
foreach (char c in "banana")
{
    counts.TryGetValue(c, out int old);
    counts[c] = old + 1;
}
foreach (var (letter, count) in counts)
{
    Console.Write($"{letter}{count} ");
}
Console.WriteLine();
```

Output:
```text
ink: 3
-1
False 9
a3 b1 n2 
```

- `stock["cap"] = 5` adds the key or replaces its value. `Add` throws if the key exists, and `TryAdd` returns false.
- Reading a missing key with `stock["nib"]` throws `KeyNotFoundException`. Use `TryGetValue`, which also looks only once.
- Counting works as shown: a missing key leaves `old` at 0.

The order of a `Dictionary` is not defined, so never rely on it. A `SortedDictionary` keeps its keys in order.

### How it finds a key

The dictionary asks the key for a number, its **hash code**, with `GetHashCode()`. The number chooses a place, a bucket, in an array. There it compares with `Equals` the few keys that landed in the same place. So a lookup takes about the same time for ten and for a million entries.

This works only if equal keys have equal hash codes, and if the key does not change while it is inside. If you change a field that the hash uses, the entry sits in the wrong bucket and cannot be found any more. Use strings, numbers, records or other unchanging values as keys. For keys without regard to case, pass a comparer: `new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase)`.

### Sets

A `HashSet<T>` stores each value once and answers `Contains` as fast as a dictionary.

```csharp
using System;
using System.Collections.Generic;

var seen = new HashSet<int>();
foreach (int id in new[] { 5, 7, 5, 9, 7 })
{
    if (!seen.Add(id))
    {
        Console.Write($"{id} again ");
    }
}
Console.WriteLine(seen.Count);

var mine = new SortedSet<string> { "read", "write" };
mine.UnionWith(new[] { "delete", "read" });
Console.WriteLine(string.Join(" ", mine));
mine.IntersectWith(new[] { "read", "run" });
Console.WriteLine(string.Join(" ", mine));
```

Output:
```text
5 again 7 again 3
delete read write
read
```

`Add` returns false if the value is there already, which makes finding duplicates one line.

### Queues, stacks and priorities

| Type | Order | Methods |
|---|---|---|
| `Queue<T>` | first in, first out | `Enqueue`, `Dequeue`, `Peek` |
| `Stack<T>` | last in, first out | `Push`, `Pop`, `Peek` |
| `PriorityQueue<T, P>` | smallest priority first | `Enqueue(item, p)`, `Dequeue` |
| `LinkedList<T>` | free, cheap changes in the middle | rarely the best choice |

```csharp
using System;
using System.Collections.Generic;

var jobs = new PriorityQueue<string, int>();
jobs.Enqueue("report", 5);
jobs.Enqueue("alarm", 1);
jobs.Enqueue("mail", 3);
while (jobs.TryDequeue(out string? job, out int priority))
{
    Console.WriteLine($"{priority} {job}");
}
```

Output:
```text
1 alarm
3 mail
5 report
```

Elements with the same priority come out in no fixed order.

### Choosing

| Need | Type | Lookup |
|---|---|---|
| a row, access by position | `List<T>` | by index constant, by value slow |
| find by key | `Dictionary` | constant on average |
| each value once | `HashSet` | constant on average |
| keys always sorted | `SortedDictionary` | grows with log n |
| never changes after building | `ImmutableArray`, `FrozenDictionary` | as the normal ones or faster |
| used by several threads | `ConcurrentDictionary` | see the chapter on threads |

### What to show to callers

Accept the most general type and return a useful one. A method that only loops takes `IEnumerable<T>`. A class that gives out its inner list should return `IReadOnlyList<T>`, so that a caller sees no `Add`:

```csharp
private readonly List<string> names = new();
public IReadOnlyList<string> Names => names;
```

> `IReadOnlyList` does not mean that the content never changes. It only means that you cannot change it through this variable. For a real promise, return a copy or an immutable collection.

### Exercise

Two texts are anagrams if they have the same letters equally often. Write `AreAnagrams(string a, string b)` with a dictionary, without sorting. Ignore capital letters.

### Solution

```csharp
using System;
using System.Collections.Generic;

Console.WriteLine(AreAnagrams("Listen", "silent"));
Console.WriteLine(AreAnagrams("aab", "abb"));

static bool AreAnagrams(string a, string b)
{
    if (a.Length != b.Length)
    {
        return false;
    }
    var counts = new Dictionary<char, int>();
    foreach (char c in a.ToLowerInvariant())
    {
        counts[c] = counts.GetValueOrDefault(c) + 1;
    }
    foreach (char c in b.ToLowerInvariant())
    {
        int left = counts.GetValueOrDefault(c);
        if (left == 0)
        {
            return false;
        }
        counts[c] = left - 1;
    }
    return true;
}
```

Output:
```text
True
False
```

Each text is read once, so the time grows with the length. Sorting both texts would also work and costs n log n. Because the lengths are equal, nothing can be left over at the end.

### Key points

- A dictionary finds by hash code first and `Equals` second.
- Keys must not change while they are in the dictionary.
- Use `TryGetValue` instead of asking `ContainsKey` and then reading.
- `HashSet.Add` tells you whether the value was new.
- Give callers `IReadOnlyList` or a copy, not your inner list.

### Questions

Question: How does a Dictionary find a value?
Answer: It calls GetHashCode on the key and uses the number to choose a bucket. Inside the bucket it compares with Equals. With a good hash function there are only a few entries per bucket, so the time does not depend on the size.

Question: What goes wrong if an object used as a key changes afterwards?
Answer: Its hash code may change, but the entry stays in the old bucket. Lookups go to another bucket and do not find it, although it is still inside. Keys should be immutable, for example strings, numbers or records.

Question: List or HashSet for checking whether an id was already seen?
Answer: HashSet. Contains on a list looks at every element, so checking n ids costs n times n. The set needs about constant time for each check. For a handful of values the difference does not matter.

Question: Is the order of a Dictionary guaranteed?
Answer: No. It often looks like the order of insertion, but removing and adding changes that, and the documentation gives no promise. Use SortedDictionary for sorted keys, or keep a list for the order of insertion.
