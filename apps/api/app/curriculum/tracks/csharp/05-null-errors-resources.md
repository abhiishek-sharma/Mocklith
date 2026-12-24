---
title: Null, errors, resources and files
level: intermediate
---

## Null and nullable references
A reference can point to no object. This state is `null`. Using a member of it throws a `NullReferenceException`, the most frequent error in C# programs. Since C# 8 the compiler helps you to avoid it before the program runs.

### Telling the compiler what may be null

With **nullable reference types** switched on, which new projects do with `<Nullable>enable</Nullable>`, the types speak:

- `string` means: this should never be null.
- `string?` means: this may be null, so check before you use it.

```csharp
#nullable enable
using System;
using System.Collections.Generic;

var phones = new Dictionary<string, string> { ["Mina"] = "555-0100" };
Console.WriteLine(Show(phones, "Mina"));
Console.WriteLine(Show(phones, "Ben"));

static string? Find(Dictionary<string, string> phones, string name) =>
    phones.TryGetValue(name, out string? phone) ? phone : null;

static string Show(Dictionary<string, string> phones, string name)
{
    string? phone = Find(phones, name);
    if (phone is null)
    {
        return $"{name} has no phone";
    }
    return $"{name}: {phone.Replace("-", " ")}";
}
```

Output:
```text
Mina: 555 0100
Ben has no phone
```

Without the check, `phone.Replace` gives the warning CS8602, "Dereference of a possibly null reference". After the check, the compiler knows that `phone` is not null on that path. This is called **flow analysis**.

These are warnings, and only at compile time. Nothing is checked while the program runs. Data from JSON, from a database or from older code can still be null in a `string`. So check at the borders of your program, and trust the types inside. Many teams turn these warnings into errors with `<WarningsAsErrors>nullable</WarningsAsErrors>`.

### The operators

| Operator | Meaning |
|---|---|
| `a?.B` | if `a` is null, the result is null, otherwise `a.B` |
| `a?[0]` | the same for an index |
| `a ?? b` | `a`, or `b` if `a` is null |
| `a ??= b` | set `a` to `b` if `a` is null |
| `a!` | "I know that it is not null", silences the warning |

```csharp
#nullable enable
using System;

string? nick = null;
Console.WriteLine(nick?.Length ?? -1);
nick ??= "Mina";
Console.WriteLine(nick.Length);

int? age = null;
Console.WriteLine($"[{age}] {age.HasValue} {age ?? 18}");
Console.WriteLine(age > 10);
Console.WriteLine(age + 1 is null);
```

Output:
```text
-1
4
[] False 18
False
True
```

`?.` stops the whole chain: in `order?.Customer.Name`, nothing after a null `order` is evaluated. Since C# 14 it may also stand on the left side of an assignment: `order?.Note = "late";`.

The `!` changes nothing at run time. Each one is a promise of yours without proof. If you use it often, the types are wrong.

### Nullable values

`int?` looks alike and is something else: a real struct, `Nullable<int>`, with `HasValue` and `Value`. Reading `Value` when there is none throws an `InvalidOperationException`. A calculation with null gives null, and every comparison with `<` or `>` gives false. So `age > 10` and `age <= 10` are both false for a missing age.

### Checking arguments

At the entrance of public methods, fail early and with a clear name:

```csharp
public void Send(string address, string? note)
{
    ArgumentException.ThrowIfNullOrWhiteSpace(address);
    note ??= "";
}
```

The message then says `address`, and the error appears where the wrong value came in and not five calls deeper.

### Designing without null

- Return an empty list and not null.
- Use `required` or a constructor, so that no property begins as null.
- For "not found", return `T?`, or use the form `bool TryFind(..., out T result)`.
- Attributes help the analysis in special cases. `[NotNullWhen(true)] out string? value` tells it that the value is there when the method returns true.

In an old project, switch the feature on file by file with `#nullable enable`, beginning with the classes that depend on nothing.

> A warning about null is a question from the compiler: "What should happen here if nothing is there?" Answer it in the code, not with `!`.

### Exercise

Write a method `Longest(string? text)` that returns the length of the longest word, or null if the text is null or has no words. Use it to print the result or `none`.

### Solution

```csharp
#nullable enable
using System;

foreach (string? text in new[] { "one three", "   ", null })
{
    int? longest = Longest(text);
    Console.WriteLine(longest?.ToString() ?? "none");
}

static int? Longest(string? text)
{
    int? best = null;
    string[] words = text?.Split(' ', StringSplitOptions.RemoveEmptyEntries) ?? [];
    foreach (string word in words)
    {
        best = Math.Max(best ?? 0, word.Length);
    }
    return best;
}
```

Output:
```text
5
none
none
```

`?? []` turns a missing text into an empty array, so the loop needs no special case. `longest?.ToString()` is null for a missing number, and `??` supplies the word.

### Key points

- `string?` says "may be null", and the compiler warns when you use it without a check.
- The checks exist only at compile time. Data from outside can still be null.
- `?.` stops, `??` replaces, `??=` fills in, and `!` only silences.
- `int?` is a struct. Comparisons with a missing value are false.
- Return empty collections instead of null.

### Questions

Question: A property has the type string, not string?, and is still null at run time. How can that happen?
Answer: Nullable reference types are only an analysis by the compiler. A JSON reader, reflection, older code or a ! can put null there without an error. Values from outside must be checked at the border.

Question: What is the difference between int? and string? ?
Answer: int? is a different type, Nullable of int, a struct with HasValue and Value. string? is the same type as string at run time, and the question mark is only a note for the compiler.

Question: What does the null-forgiving operator do?
Answer: The ! after an expression tells the compiler to treat it as not null and removes the warning. It has no effect at run time, so if the value is null, the program still throws. It should be rare and have a reason.

Question: What is the result of comparing a null int? with a number using less than or greater than?
Answer: Always false, for both directions. So the opposite of x > 5 is not x <= 5 when x can be missing. Handle the missing value first.

## Exceptions
An **exception** is an object that reports that a method could not do its work. It stops the normal flow and goes up the calls until somebody handles it. If nobody does, the program ends with an error message and the list of calls, the **stack trace**.

```csharp
using System;

foreach (string text in new[] { "20", "zero", "0" })
{
    try
    {
        int people = int.Parse(text);
        Console.WriteLine($"{100 / people} each");
    }
    catch (FormatException)
    {
        Console.WriteLine($"'{text}' is not a number");
    }
    catch (DivideByZeroException e)
    {
        Console.WriteLine(e.GetType().Name);
    }
    finally
    {
        Console.WriteLine($"done with {text}");
    }
}
```

Output:
```text
5 each
done with 20
'zero' is not a number
done with zero
DivideByZeroException
done with 0
```

The first `catch` whose type fits is used, so special types come before general ones. The compiler refuses the wrong order. `finally` runs in every case, also after a `return`. For closing things, `using` is shorter, as the next lesson shows.

### Which type to throw

| Type | Meaning |
|---|---|
| `ArgumentException`, `ArgumentNullException`, `ArgumentOutOfRangeException` | the caller passed something wrong |
| `InvalidOperationException` | the object is not in a state for this call |
| `NotSupportedException` | this type can never do that |
| `KeyNotFoundException`, `FormatException` | from the library |
| `IOException`, `HttpRequestException` | the world outside failed |

`NullReferenceException` and `IndexOutOfRangeException` mean a bug. Do not throw or catch them. Correct the code.

Write your own type when a caller wants to react to it:

```csharp
using System;

try
{
    Withdraw(100, 250);
}
catch (NotEnoughMoneyException e) when (e.Missing < 200)
{
    Console.WriteLine($"{e.Message} Missing: {e.Missing}");
}

static void Withdraw(int balance, int amount)
{
    if (amount > balance)
    {
        throw new NotEnoughMoneyException(amount - balance);
    }
}

class NotEnoughMoneyException : Exception
{
    public int Missing { get; }

    public NotEnoughMoneyException(int missing)
        : base("The account does not have enough money.")
    {
        Missing = missing;
    }
}
```

Output:
```text
The account does not have enough money. Missing: 150
```

`when` is an **exception filter**. The block is used only if the condition is true, and otherwise the search goes on. Filters are checked before the stack is taken down, which keeps all information for a debugger.

### Throwing on

Sometimes you want to write a log line and let the exception continue.

```csharp
catch (IOException e)
{
    log.LogError(e, "Could not read {File}", path);
    throw;
}
```

`throw;` alone keeps the original stack trace. `throw e;` starts a new one at this line, and the place of the real error is lost. This is a favorite interview question.

If you want to translate the error for the caller, put the old one inside: `throw new ReportException("Report 7 failed", e);`. It is then in `InnerException`, and the output shows both.

### Where to catch

Catch where you can do something useful: try another way, ask the user, or end this one request and keep the server alive. In most methods the right answer is not to catch at all.

- **Never** write an empty `catch { }`. The error is still there, and only the knowledge is gone.
- Do not catch `Exception` in the middle of the code. Do it once at the top: in the main loop, or in the error handler of the web framework.
- Do not log and throw on every level, or one error fills ten pages.

### Exceptions or a result?

An exception costs thousands of times more than a normal return, because the runtime walks through the calls and collects the trace. For rare events that does not matter. For things that happen all the time, such as wrong input from a user, use the `Try` form or return a result object.

Ask: is it normal that this fails? "The user typed letters" is normal. "The file with our settings is gone" is not.

### State after an error

If a method throws in the middle, what does the object look like? The best is that nothing has changed. Do everything that can fail first, and change your fields at the end.

> The text of an exception is for developers. Do not show it to users, since it can contain paths, names of servers or SQL.

### Exercise

Write `ReadAge(string text)`, which returns the age. For text that is not a number, throw an `ArgumentException` with your own message that keeps the original error. For numbers below 0 or above 130, throw `ArgumentOutOfRangeException`. Print the message and the type of the inner exception for `"abc"`.

### Solution

```csharp
using System;

Console.WriteLine(ReadAge("42"));
try
{
    ReadAge("abc");
}
catch (ArgumentException e)
{
    Console.WriteLine($"{e.Message} <- {e.InnerException?.GetType().Name}");
}

static int ReadAge(string text)
{
    int age;
    try
    {
        age = int.Parse(text);
    }
    catch (FormatException e)
    {
        throw new ArgumentException($"'{text}' is not an age", e);
    }
    if (age is < 0 or > 130)
    {
        throw new ArgumentOutOfRangeException(nameof(text));
    }
    return age;
}
```

Output:
```text
42
'abc' is not an age <- FormatException
```

`ArgumentOutOfRangeException` inherits from `ArgumentException`, so a caller who catches the general type gets both cases. If wrong text is normal in your program, offer `TryReadAge` as well.

### Key points

- Catch only what you can handle, special types first.
- `throw;` keeps the stack trace, `throw e;` loses it.
- Put the original error into `InnerException` when you translate it.
- Exceptions are for the unusual. For normal failure use `Try` methods.
- Catch everything only at the top, and never silently.

### Questions

Question: What is the difference between throw; and throw ex; in a catch block?
Answer: throw; passes the same exception on with its original stack trace. throw ex; resets the stack trace to the current line, so the place where the error really happened is lost. Use throw; or wrap the exception as an inner exception.

Question: What is an exception filter?
Answer: A condition after catch with the word when. The block is entered only if it is true, otherwise the runtime looks for another handler. It is evaluated before the stack is unwound, so no information is lost, unlike catching and throwing again.

Question: Does finally always run?
Answer: It runs after normal completion, after a return and after an exception. It does not run if the process is killed, on a stack overflow or when Environment.FailFast is called. So it is for cleaning up in the program, not a guarantee against a crash.

Question: Why is it bad to use exceptions for normal control flow?
Answer: Throwing is slow, because the runtime captures the stack and searches for a handler. It also hides the normal path from the reader and stops the debugger again and again. A bool result or a result object says clearly that failure is expected.

## IDisposable and using
The garbage collector frees memory at a time of its own choice. For a file, a network connection or a lock, that is too late. The file would stay locked, and the database would run out of connections. Such things are **resources**, and they must be given back at a fixed moment.

The agreement for this is the interface `IDisposable` with one method, `Dispose()`. The statement `using` calls it for you.

```csharp
using System;

try
{
    using var door = new Resource("door");
    using var light = new Resource("light");
    Console.WriteLine("working");
    throw new InvalidOperationException("stop");
}
catch (InvalidOperationException e)
{
    Console.WriteLine(e.Message);
}

class Resource : IDisposable
{
    private readonly string name;

    public Resource(string name)
    {
        this.name = name;
        Console.WriteLine($"open {name}");
    }

    public void Dispose() => Console.WriteLine($"close {name}");
}
```

Output:
```text
open door
open light
working
close light
close door
stop
```

A `using` declaration ends with the block around it. The compiler makes a `try` with a `finally` from it, so `Dispose` runs also after an exception. Several are closed in reverse order, because the later one may need the earlier one. If the resource should end earlier, use the form with its own block:

```csharp
using (var writer = new StreamWriter("out.txt"))
{
    writer.WriteLine("hello");
} // closed here
Console.WriteLine(File.ReadAllText("out.txt"));
```

Without the block, the file would still be open for writing in the last line.

> The word `using` has two unrelated jobs: at the top of a file it brings in a namespace, and in the code it takes care of a resource.

### Asynchronous cleaning

Some resources must wait when they close, for example to send the last bytes. They implement `IAsyncDisposable`, and you write `await using var connection = ...;`.

### Who disposes?

The rule is ownership: who creates it, disposes it.

- You created it in a method: use `using`.
- Your class created it and keeps it in a field: your class implements `IDisposable` and passes the call on.
- Somebody gave it to you, in a constructor for example: leave it alone. Others may still need it.
- A dependency injection container created it: the container disposes it.

```csharp
sealed class LogFile : IDisposable
{
    private readonly StreamWriter writer;
    private bool disposed;

    public LogFile(string path) => writer = new StreamWriter(path);

    public void Write(string line)
    {
        ObjectDisposedException.ThrowIf(disposed, this);
        writer.WriteLine(line);
    }

    public void Dispose()
    {
        if (!disposed)
        {
            disposed = true;
            writer.Dispose();
        }
    }
}
```

`Dispose` must be allowed twice without harm. After it, other methods throw an `ObjectDisposedException`. For a `sealed` class that holds only other disposable objects, this is all you need.

### Finalizers

In older texts you find a longer pattern with a **finalizer**, written `~LogFile()`. The garbage collector calls it before it removes an object. It is a safety net for classes that hold a raw handle of the operating system. You almost never need one, because the library wraps such handles in `SafeHandle`. Finalizers have a real cost: the object survives at least one more collection, and the moment is unknown. A class that has one calls `GC.SuppressFinalize(this)` in `Dispose`, to say that the work is done.

### The special case HttpClient

`HttpClient` is disposable, but do not create and dispose one for each request. After closing, the connection stays reserved in the operating system for a while, and under load the machine runs out of ports. Keep one for the life of the program, or let `IHttpClientFactory` manage them.

### Forgetting it

The compiler does not force you. If you forget `using`, the program often works in tests and fails under load: "the file is used by another process", or "timeout while waiting for a connection from the pool". The analyzers of .NET can warn you, for example with the rule CA2000.

### Exercise

Write a class `Section` that prints a title when it is created and `end of <title>` when it is disposed, and indents nothing. Use it twice, one inside the other, and print one line inside. Then explain in which order the lines come.

### Solution

```csharp
using System;

using (new Section("report"))
{
    using (new Section("details"))
    {
        Console.WriteLine("42 rows");
    }
}

sealed class Section : IDisposable
{
    private readonly string title;

    public Section(string title)
    {
        this.title = title;
        Console.WriteLine($"begin of {title}");
    }

    public void Dispose() => Console.WriteLine($"end of {title}");
}
```

Output:
```text
begin of report
begin of details
42 rows
end of details
end of report
```

The inner one ends first. `using` is not only for files. It fits everything that has a beginning and an end: a lock, a measured time, a changed setting that must be put back.

### Key points

- `Dispose` gives back resources at a known moment. The garbage collector only cares for memory.
- `using` calls `Dispose` also after an exception, in reverse order.
- Who creates a resource disposes it. Do not dispose what was given to you.
- Finalizers are a rare safety net and make objects live longer.
- Reuse `HttpClient`.

### Questions

Question: .NET has a garbage collector. Why do we need IDisposable?
Answer: The collector frees memory when it decides to. Files, sockets and database connections are limited and must be released right after use. Dispose does that at a fixed moment, and using makes sure that it is called.

Question: What does the compiler make of a using statement?
Answer: A try block with the code and a finally block that calls Dispose if the object is not null. So the resource is released on a normal end, on return and on an exception.

Question: What is the difference between Dispose and a finalizer?
Answer: Dispose is called by your code at a known time. A finalizer is called by the garbage collector at an unknown time, on a special thread, if at all, and it delays freeing the memory. It is only a safety net for raw system handles.

Question: A class receives a DbConnection in its constructor. Should it dispose it?
Answer: No, unless it is clearly documented that it takes over ownership. The creator is responsible, because others may still use the connection. A class disposes only what it created itself.

## Files, streams and JSON
Programs read settings, write reports and exchange data. The namespaces `System.IO` and `System.Text.Json` have what you need.

### Small files in one line

```csharp
using System;
using System.IO;

string folder = Path.Combine(Path.GetTempPath(), "lesson-" + Guid.NewGuid());
Directory.CreateDirectory(folder);
string file = Path.Combine(folder, "notes.txt");

File.WriteAllText(file, "first\n");
File.AppendAllLines(file, new[] { "second", "third" });

string[] lines = File.ReadAllLines(file);
Console.WriteLine($"{lines.Length} lines, last: {lines[^1]}");
Console.WriteLine(Path.GetFileName(file) + " " + Path.GetExtension(file));
Console.WriteLine(File.Exists(Path.Combine(folder, "gone.txt")));

Directory.Delete(folder, recursive: true);
```

Output:
```text
3 lines, last: third
notes.txt .txt
False
```

`Path.Combine` puts in the right separator for the system. Never build paths with `"\\"`, because that fails on Linux. Remember that file names on Linux distinguish capital letters: a program that opens `Data.json` for a file `data.json` works on Windows and fails in a container.

A relative path starts at the **current directory**, which is where the program was started, not where it lies. For files next to the program use `AppContext.BaseDirectory`.

### Large files

`ReadAllText` loads everything into memory. For a log of 5 GB, go line by line. `File.ReadLines` gives one line after another and holds only one:

```csharp
int errors = 0;
foreach (string line in File.ReadLines("server.log"))
{
    if (line.Contains("ERROR"))
    {
        errors++;
    }
}
```

### Streams

A **stream** is a flow of bytes: from a file, the network, memory or a compressed archive. You can put one around another. A `StreamReader` or `StreamWriter` turns bytes into text.

```csharp
using System;
using System.IO;
using System.IO.Compression;
using System.Text;

byte[] packed;
using (var memory = new MemoryStream())
{
    using (var zip = new GZipStream(memory, CompressionLevel.Optimal))
    using (var writer = new StreamWriter(zip, Encoding.UTF8))
    {
        writer.Write(new string('a', 10_000));
    }
    packed = memory.ToArray();
}
Console.WriteLine(packed.Length < 200);

using var reader = new StreamReader(
    new GZipStream(new MemoryStream(packed), CompressionMode.Decompress));
Console.WriteLine(reader.ReadToEnd().Length);
```

Output:
```text
True
10000
```

The writer has a buffer. Only when it is disposed is everything written, so `memory.ToArray()` stands after the inner block. A forgotten `Dispose` gives an empty or cut file. One more trap: `stream.Read(buffer)` may return fewer bytes than you asked for. Loop until you have all, or call `ReadExactly`.

Text needs an **encoding**, the rule that turns characters into bytes. .NET uses UTF-8 unless you say otherwise. Set another one only if the other side demands it.

### JSON

```csharp
var options = new JsonSerializerOptions
{
    PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    WriteIndented = false
};
var trip = new Trip("Pune", new DateOnly(2026, 5, 10), ["walk", "swim"]);
string json = JsonSerializer.Serialize(trip, options);
Trip? back = JsonSerializer.Deserialize<Trip>(json, options);

record Trip(string City, DateOnly Day, List<string> Plans);
```

The text in `json` is this:

```json
{"city":"Pune","day":"2026-05-10","plans":["walk","swim"]}
```

Things to know:

- Create the options once and keep them, for example in a `static readonly` field. They hold prepared information about your types, and making it again for each call is slow.
- Names are compared exactly when reading. `PropertyNameCaseInsensitive = true` relaxes that. The preset `JsonSerializerOptions.Web` fits web interfaces.
- A missing field leaves the default. For a `string` that is null, whatever the type says. Mark such properties `required`, and then reading fails with a clear error.
- `[JsonPropertyName("trip_city")]` sets a name, and `[JsonIgnore]` leaves a property out.
- Enums are written as numbers unless you add a `JsonStringEnumConverter`.
- Unknown fields are ignored.

For JSON whose shape you do not know, read it as a tree:

```csharp
using System;
using System.Text.Json;

string text = """{"items":[{"id":1,"price":2.5},{"id":2}]}""";
using JsonDocument doc = JsonDocument.Parse(text);
foreach (JsonElement item in doc.RootElement.GetProperty("items").EnumerateArray())
{
    int id = item.GetProperty("id").GetInt32();
    bool priced = item.TryGetProperty("price", out JsonElement price);
    Console.WriteLine(priced ? $"{id}: {price.GetDecimal()}" : $"{id}: none");
}
```

Output:
```text
1: 2.5
2: none
```

### Folders and large results

`Directory.EnumerateFiles(folder, "*.csv", SearchOption.AllDirectories)` finds files one after another while you loop, so you can stop early. `Directory.GetFiles` first collects all names in an array. In code that waits much, such as a web service, use the asynchronous forms like `File.ReadAllTextAsync`, so that no thread is blocked by the disk.

### Writing safely

If the program dies while it overwrites a file, half a file remains. Write to a new file in the same folder first, then replace the old one in one step: `File.Move(temp, target, overwrite: true)`.

> Never use a file name from a user without a check. `../../secret.txt` leaves your folder. Take only `Path.GetFileName(input)`, or build the full path with `Path.GetFullPath` and check that it begins with your folder.

### Exercise

A text has lines `name;amount`. Read it with a `StringReader`, skip empty and broken lines, and print the sum and the number of broken lines. Use this text: `"rent;900\n\nfood;abc\nbus;45\n"`.

### Solution

```csharp
using System;
using System.IO;

string text = "rent;900\n\nfood;abc\nbus;45\n";
int sum = 0;
int broken = 0;
using var reader = new StringReader(text);
while (reader.ReadLine() is { } line)
{
    if (line.Length == 0)
    {
        continue;
    }
    string[] parts = line.Split(';');
    if (parts.Length == 2 && int.TryParse(parts[1], out int amount))
    {
        sum += amount;
    }
    else
    {
        broken++;
    }
}
Console.WriteLine($"{sum} {broken}");
```

Output:
```text
945 1
```

`ReadLine() is { } line` means "is not null, and call it line", so the loop ends at the end of the text. `StringReader` and `StreamReader` share the base class `TextReader`. If a method takes a `TextReader`, tests can pass a string and the program a file.

### Key points

- `File` methods for small files, `ReadLines` or streams for large ones.
- Build paths with `Path.Combine`, and mind capital letters on Linux.
- Writers have buffers, so dispose them before you read the result.
- Reuse `JsonSerializerOptions`, and use `required` for fields that must exist.
- Write to a temporary file and move it into place.

### Questions

Question: How do you process a file that is larger than the memory?
Answer: I read it as a stream, for example line by line with File.ReadLines or a StreamReader, and keep only what I need. ReadAllLines or ReadAllText would load everything at once.

Question: A file written with StreamWriter is empty or cut off. Why?
Answer: The writer collects text in a buffer and writes it when the buffer is full or when it is flushed or disposed. If Dispose was never called, the rest stays in the buffer. A using statement solves it.

Question: Why should JsonSerializerOptions be reused?
Answer: The options object caches how each type is read and written. Creating a new one for every call builds this again and is much slower. Keep one static instance per set of settings.

Question: Your program finds a file on Windows but not in a Linux container. What do you check?
Answer: Capital letters in the name, because Linux distinguishes them, backslashes written by hand, and the current directory, which can differ. Path.Combine and AppContext.BaseDirectory avoid the last two.
