---
title: Inside the runtime
level: advanced
---

## The CLR, IL, the JIT and assemblies
The **CLR**, the common language runtime, runs your program. It loads code, compiles it for the processor, manages memory, checks types and handles exceptions. C#, F# and Visual Basic all compile to the same form, so they can use each other's libraries.

### From C# to machine code

The compiler writes **IL**, a simple language for an imaginary machine with a stack. For `static int Add(int a, int b) => a + b;` it looks like this:

```text
ldarg.0      put the first argument on the stack
ldarg.1      put the second argument on the stack
add          take both, push the sum
ret          return what is on the stack
```

You can read the IL of any assembly with a tool such as ILSpy. It shows what `foreach`, `async` or a record really becomes, and it settles many arguments.

When a method is called for the first time, the **JIT** compiler turns its IL into machine code. It does this in two stages, called **tiered compilation**:

- **Tier 0**: quick to compile, not optimized. The program starts fast.
- **Tier 1**: after about 30 calls, or many rounds of a loop, the method is compiled again with all optimizations, in the background.

Between them the runtime watches the method: which branch is usual, which class usually stands behind an interface? Tier 1 uses this knowledge. This is **dynamic PGO**, profile-guided optimization. So a .NET program gets faster in its first seconds, and a measurement must warm up first.

The most important optimization is **inlining**: the body of a small method is copied into its caller. Then a property costs nothing. Large methods, and those with a `try` block, are inlined less often.

### Assemblies

An **assembly** is a `.dll` file with IL and **metadata**: a full description of all types, members and references. The metadata makes reflection possible.

```csharp
using System;
using System.Linq;
using System.Reflection;

Assembly mine = Assembly.GetExecutingAssembly();
var types = mine.GetTypes()
    .Where(t => t.Namespace == "Garden")
    .Select(t => $"{t.Name}:{(t.IsPublic ? "public" : "internal")}")
    .Order();
Console.WriteLine(string.Join(" ", types));
Console.WriteLine(typeof(int).Assembly == typeof(string).Assembly);

namespace Garden
{
    public class Tree { }
    class Tool { }
}
```

Output:
```text
Tool:internal Tree:public
True
```

Assemblies are loaded when a method that needs them is compiled. If the file is missing, you get a `FileNotFoundException` or `FileLoadException` at that moment, and not at the start. The file `Hello.deps.json` lists what the program expects, and `Hello.runtimeconfig.json` names the runtime version.

If two libraries want different versions of a third one, the build picks one, and it can happen that a method is missing at run time: `MissingMethodException`. Look at `dotnet list package --include-transitive` to see who brings which version.

### Type initialization

A static constructor, or the initializers of static fields, run once before the first use of the type, protected against several threads. If one throws, every later use of the type throws a `TypeInitializationException`. The real error is inside, as `InnerException`. So do not read files there.

### Ways to publish

| Form | Needs an installed runtime | Start | Size |
|---|---|---|---|
| framework-dependent | yes | normal | small |
| self-contained | no | normal | the runtime comes along |
| ReadyToRun | either | faster | larger, with compiled code inside |
| Native AOT | no | very fast | one small native file |

```bash
dotnet publish -c Release -r linux-x64 --self-contained
```

**ReadyToRun** puts machine code beside the IL, so the JIT has less to do at the start. **Native AOT** compiles everything ahead and leaves the JIT out. It has its own part later in this chapter.

### Safety

The runtime checks every array index, every cast and every null reference. That is why a mistake gives an exception and not a damaged memory. Code marked `unsafe` can use pointers and loses this protection. You need it only for special cases, such as calling C libraries.

> "Managed code" is code that the CLR runs and whose memory it manages. "Unmanaged" is everything else, such as a library written in C. Calling one from the other is called **P/Invoke**.

### Exercise

A service answers its first request in 900 ms and all later ones in 20 ms. Name two causes from this lesson and two ways to improve it.

### Solution

At the first request, many methods run for the first time, so the JIT must compile them, and assemblies are loaded. Static constructors, the first database connection and the preparation of JSON types come on top. To improve it: publish with ReadyToRun, so that much code is compiled already. And warm up: send some requests to the service itself before it reports that it is ready, so that no customer is the first.

### Key points

- C# becomes IL, and the JIT makes machine code at the first call.
- Tiered compilation: fast start first, optimized code for hot methods later.
- An assembly holds IL and metadata, and is loaded when it is first needed.
- An error in a static constructor makes the type unusable.

### Questions

Question: What does the JIT compiler do, and what is tiered compilation?
Answer: It turns the IL of a method into machine code when the method is first called. With tiers, the first version is made quickly without optimization. Methods that are called often are compiled again with full optimization and with knowledge from the running program.

Question: What is in an assembly?
Answer: IL code, metadata that describes all types and members, a manifest with name, version and references, and optional resources. The metadata allows other compilers, debuggers and reflection to use the types.

Question: Why do you see a TypeInitializationException, and where is the cause?
Answer: A static constructor or static field initializer threw an exception. The runtime wraps it, and the type cannot be used any more in this process. The real error is in the InnerException.

Question: What is the difference between framework-dependent and self-contained deployment?
Answer: Framework-dependent needs the .NET runtime on the target machine, so the files are small and the runtime can be updated separately. Self-contained brings its own runtime, is larger and independent, but you must publish again to get fixes of the runtime.

## Garbage collection and memory leaks
You create objects and never free them. The **garbage collector**, GC, finds out which are still needed and takes back the rest. It is not free of charge, and it cannot solve every problem.

### What is garbage?

The GC does not count references. It starts at the **roots**: local variables of running methods, static fields and a few handles of the runtime. From there it follows all references. What it can reach stays. Everything else is garbage, also two objects that point only at each other.

### Generations

Most objects die young: a string for a log line, a list inside a method. A few live long. So the heap is divided by age:

- **Generation 0** holds new objects. It is small and is cleaned often, in well under a millisecond in good cases.
- **Generation 1** holds what survived once. It is a buffer.
- **Generation 2** holds long-living objects. Cleaning it means looking at the whole heap, so it is expensive and rarer.
- The **large object heap** takes objects of 85,000 bytes and more. It is cleaned only together with generation 2, and its holes are normally not closed.

```csharp
using System;

var keep = new object();
Console.WriteLine(GC.GetGeneration(keep));
GC.Collect();
Console.WriteLine(GC.GetGeneration(keep));
GC.Collect();
Console.WriteLine(GC.GetGeneration(keep));
Console.WriteLine(GC.GetGeneration(new byte[100_000]));
GC.KeepAlive(keep);
```

Output:
```text
0
1
2
2
```

The call of `GC.Collect` is for this demonstration. Do not use it in real programs: it pushes young objects into older generations and makes things worse.

After cleaning, the surviving objects are moved together, so that new ones can be placed one after another. That is why creating an object in .NET is very cheap: the runtime moves a pointer. The bill comes later, when objects survive.

### Pauses and settings

During parts of a collection, your threads stand still. Generation 2 is mostly cleaned in the background while the program runs. There are two modes:

| Mode | Heaps | Good for |
|---|---|---|
| Workstation | one | desktop programs, small containers |
| Server | one for each core | services with much throughput |

ASP.NET Core uses the server mode when the machine has several cores. It uses more memory, which matters with a small limit for the container. Since .NET 9 it adapts its size to the load by default. The setting `GCHeapHardLimit` sets a fixed upper limit.

### Creating less

The best garbage is none. In hot code: reuse buffers with `ArrayPool`, use `StringBuilder`, avoid boxing and captured variables, give lists their size at the start, and use spans, as the next lesson shows. In normal code, do not care. An object that dies in generation 0 costs almost nothing.

The worst case is "middle-aged" objects: they live long enough to reach generation 2 and then die. A cache with a short life time or large requests that take seconds have this effect.

### Leaks

A leak in .NET means that something is still reachable, although nobody needs it. The usual suspects:

- a static list or dictionary that only grows
- an event whose subscribers never unsubscribe
- a cache without a limit
- a timer that is not disposed, which keeps its object alive
- a lambda that captures a large object and is stored somewhere

A `WeakReference<T>` points to an object without keeping it alive. `ConditionalWeakTable` attaches data to an object for as long as that object lives. Both are rare tools.

### Finding a leak

```bash
dotnet-counters monitor -p 4711
dotnet-gcdump collect -p 4711
```

1. Watch the size of generation 2 after collections. If the low points rise over hours, something is leaking.
2. Take a dump early and one later, and compare which type has grown.
3. For one of these objects, look at the path to the root. It names the static field or event that holds it.

Memory that rises and falls like the teeth of a saw is normal. And a process that does not give memory back to the operating system at once is not leaking either.

> Unmanaged memory is invisible to the GC. Pictures, native buffers and open handles can fill the machine while the managed heap is small. Dispose such objects.

### Exercise

Users upload files of 20 MB. The code calls `file.ReadAllBytes()`, checks them and writes them to storage. Under load, memory rises to gigabytes, and pauses appear. Explain the link with generations, and give a better way.

### Solution

Each array of 20 MB goes to the large object heap. With 100 uploads at once, that is 2 GB, and the memory is only taken back with generation 2, the most expensive collection. So collections are frequent and long. Do not hold the whole file: copy the stream in pieces, `await input.CopyToAsync(output, token)`, and calculate the check on the way. The buffer is small and reused, and memory stays flat whatever the size of the files.

### Key points

- The GC keeps what can be reached from the roots, so circles are no problem.
- Young objects are cheap, survivors in generation 2 and large objects are expensive.
- A leak is a forgotten reference: static collections, events, caches, timers.
- Never call `GC.Collect` to solve a problem. Measure and create less.

### Questions

Question: How does the .NET garbage collector decide what to free?
Answer: It starts from roots such as local variables and static fields, marks everything that is reachable, and treats the rest as garbage. It does not count references, so objects that only refer to each other are collected.

Question: Why does the GC use generations?
Answer: Most objects become garbage soon after their creation. Checking only the young ones frees much memory for little work. Objects that survive move to older generations, which are examined less often because a full collection is expensive.

Question: What is special about the large object heap?
Answer: Objects from about 85,000 bytes go there directly. It is collected only with generation 2 and is not compacted by default, so it can have holes. Creating many large arrays causes costly collections. Reuse them with ArrayPool or work with streams.

Question: How can a managed program leak memory?
Answer: By keeping references that are no longer needed, for example in a static dictionary, through event handlers or in a cache without a limit. The objects stay reachable, so the collector must keep them. A memory dump shows which root holds them.

## Span, Memory and reusing buffers
Code that handles much text or data often copies more than it calculates. `line.Substring(5, 2)` makes a new string for two characters. In a loop over ten million lines, that keeps the garbage collector busy. **Span** is the answer: a window onto memory that already exists.

```csharp
using System;

string line = "2026-12-23;1250";
ReadOnlySpan<char> text = line;
int cut = text.IndexOf(';');
int year = int.Parse(text[..4]);
int cents = int.Parse(text[(cut + 1)..]);
Console.WriteLine($"{year} {cents}");

int[] data = { 1, 2, 3, 4, 5 };
Span<int> middle = data.AsSpan(1, 3);
middle[0] = 20;
middle.Reverse();
Console.WriteLine(string.Join(",", data));
```

Output:
```text
2026 1250
1,4,3,20,5
```

`text[..4]` is not a new string. It is a start and a length. `middle` looks at three places of `data`, so a change through it changes the array. Most methods of the library that read text accept a `ReadOnlySpan<char>`.

### What a span is

A `Span<T>` holds two things: a reference to the first element and a length. The memory behind it can be an array, a part of a string, memory on the stack or memory from a C library. The code that uses it is the same.

```csharp
using System;

Span<char> buffer = stackalloc char[16];
int number = 1_234_567;
number.TryFormat(buffer, out int written);
Console.WriteLine($"{written} characters: {buffer[..written].ToString()}");

Span<byte> bytes = stackalloc byte[4];
System.Buffers.Binary.BinaryPrimitives.WriteInt32BigEndian(bytes, 258);
Console.WriteLine(string.Join(" ", bytes.ToArray()));
```

Output:
```text
7 characters: 1234567
0 0 1 2
```

`stackalloc` takes memory from the stack. It costs nothing for the garbage collector and is gone when the method returns. Use it for small, fixed sizes, up to about a kilobyte. A large one, or one inside a loop, overflows the stack and ends the process.

### The price: where it may live

A span may point into the stack, so it must never outlive the method. The compiler enforces this. `Span<T>` is a `ref struct`:

- it cannot be a field of a class or an element of an array
- it cannot be boxed or captured by a lambda
- it cannot be used across an `await` or `yield return`

Where that is too strict, use `Memory<T>` or `ReadOnlyMemory<T>`. It can be stored and passed to async methods. When you want to work, take a span from it with `memory.Span`:

```csharp
async Task<int> CountLinesAsync(Stream input, Memory<byte> buffer)
{
    int lines = 0;
    int read;
    while ((read = await input.ReadAsync(buffer)) > 0)
    {
        lines += buffer.Span[..read].Count((byte)'\n');
    }
    return lines;
}
```

### Reusing arrays

If you need a large buffer often, rent it from a pool and give it back:

```csharp
using System;
using System.Buffers;

byte[] rented = ArrayPool<byte>.Shared.Rent(10_000);
try
{
    Span<byte> buffer = rented.AsSpan(0, 10_000);
    buffer.Fill(1);
    int sum = 0;
    foreach (byte b in buffer)
    {
        sum += b;
    }
    Console.WriteLine($"{sum} {rented.Length >= 10_000}");
}
finally
{
    ArrayPool<byte>.Shared.Return(rented);
}
```

Output:
```text
10000 True
```

The array can be longer than you asked for, and it contains old data. So work only with your part. After `Return`, never touch it again: another piece of code has it now, and you would destroy foreign data. This error is hard to find, so hide the pool inside one class.

### Other savers

- `string.Create` builds a string in place without a temporary buffer.
- `text.Split` for spans gives ranges and not strings.
- `CollectionsMarshal.AsSpan(list)` looks into a `List<T>` directly. Do not change the list while you use it.
- Since C# 14, arrays convert to spans in more places by themselves, so calls often become faster without a change.

### When to use it

Most programs need none of this. Use it in code that a measurement has shown to be hot: parsers, network protocols, formats, encoders. A business method with spans everywhere is harder to read and not noticeably faster.

> A `ReadOnlySpan<char>` compared with `==` asks whether both look at the same memory. Compare the content with `SequenceEqual`, or for text with `text.Equals("abc", StringComparison.Ordinal)`.

### Exercise

Write `SumFields(ReadOnlySpan<char> line)`, which adds whole numbers separated by commas, without creating any string. `"10,20,,5"` gives 35. Empty fields count as 0.

### Solution

```csharp
using System;

Console.WriteLine(SumFields("10,20,,5"));
Console.WriteLine(SumFields(""));

static int SumFields(ReadOnlySpan<char> line)
{
    int sum = 0;
    while (!line.IsEmpty)
    {
        int comma = line.IndexOf(',');
        ReadOnlySpan<char> field = comma < 0 ? line : line[..comma];
        if (!field.IsEmpty)
        {
            sum += int.Parse(field);
        }
        line = comma < 0 ? default : line[(comma + 1)..];
    }
    return sum;
}
```

Output:
```text
35
0
```

`line` is only a window, so moving it forward is a change of two numbers. A string can be passed directly, because it converts to a `ReadOnlySpan<char>` by itself.

### Key points

- A span is a view of existing memory. Cutting it copies nothing, and writing changes the original.
- It lives only on the stack: no fields, no lambdas, no `await`. Use `Memory<T>` for that.
- `stackalloc` is for small fixed sizes.
- A rented array is longer than asked, holds old data and must not be used after its return.

### Questions

Question: What does Span give you that Substring does not?
Answer: Substring creates a new string and copies the characters. A slice of a span is only a reference and a length onto the existing memory. So there is no allocation and no copy, which matters in parsers and hot loops.

Question: Why can a Span not be a field of a class?
Answer: It may point to stack memory, which disappears when the method ends. An object on the heap could live longer and would then point to invalid memory. The compiler therefore restricts ref structs to the stack. Memory of T can be stored.

Question: What must you watch when you use ArrayPool?
Answer: The array can be larger than requested and contains old content, so use only your length and clear it if needed. Return it in a finally block, and never use it after returning. If the content is secret, return it with clearArray set to true.

Question: When is stackalloc dangerous?
Answer: When the size is large or comes from outside, or when it is in a loop, because the stack is small and an overflow ends the process without an exception you can catch. Use a limit, and rent from the pool above it.

## Reflection and attributes
Some code must handle types that it does not know when it is written: a JSON library, a test runner, a dependency injection container. **Reflection** lets a program look at types at run time: which properties exist, which methods, with which notes on them. The notes are **attributes**.

```csharp
using System;
using System.Reflection;

object item = new Lamp { Name = "desk", Watts = 40 };
Type type = item.GetType();
foreach (PropertyInfo property in type.GetProperties())
{
    Console.WriteLine($"{property.Name} = {property.GetValue(item)}");
}

MethodInfo method = type.GetMethod("Dim")!;
method.Invoke(item, new object[] { 10 });
Console.WriteLine(((Lamp)item).Watts);

object made = Activator.CreateInstance(type)!;
Console.WriteLine(made.GetType().Name);

class Lamp
{
    public string Name { get; set; } = "";
    public int Watts { get; set; }
    public void Dim(int by) => Watts -= by;
}
```

Output:
```text
Name = desk
Watts = 40
30
Lamp
```

`typeof(Lamp)` gives the `Type` for a name that you know, and `GetType()` that of an object. By default only public members are found. `BindingFlags` widen the search, also to private ones, which tests sometimes misuse.

### Attributes

An attribute is extra information in the metadata, written in square brackets. It does nothing by itself. Somebody must read it. `[JsonIgnore]` is read by the JSON library, `[Fact]` by the test runner, `[Obsolete]` by the compiler.

You write your own as a class that inherits from `Attribute`:

```csharp
using System;
using System.Collections.Generic;
using System.Reflection;

foreach (string error in Check(new SignUp { Name = "Al", City = "Pune" }))
{
    Console.WriteLine(error);
}

static IEnumerable<string> Check(object item)
{
    foreach (PropertyInfo property in item.GetType().GetProperties())
    {
        var rule = property.GetCustomAttribute<MinLengthAttribute>();
        if (rule is null)
        {
            continue;
        }
        string text = property.GetValue(item) as string ?? "";
        if (text.Length < rule.Length)
        {
            yield return $"{property.Name} needs {rule.Length} characters";
        }
    }
}

[AttributeUsage(AttributeTargets.Property)]
class MinLengthAttribute(int length) : Attribute
{
    public int Length { get; } = length;
}

class SignUp
{
    [MinLength(3)]
    public string Name { get; set; } = "";
    public string City { get; set; } = "";
}
```

Output:
```text
Name needs 3 characters
```

`AttributeUsage` says where it may stand. When you use it, the ending `Attribute` may be left out. The arguments must be constants, because they are stored in the assembly: numbers, texts, enums, types, but no objects.

### The price

- **Speed.** Looking up and calling through reflection is many times slower than a direct call. Do the search once and keep the result. For frequent calls make a delegate from it: `method.CreateDelegate<Action<Lamp, int>>()`.
- **Safety.** Names are text. If somebody renames `Dim`, the compiler says nothing, and `GetMethod` returns null. Use `nameof(Lamp.Dim)` where you can.
- **Trimming.** When you publish with trimming or Native AOT, unused code is removed. The tool cannot see what reflection will need, so a type may be missing at run time. The attribute `[DynamicallyAccessedMembers]` tells it.

An exception inside an invoked method arrives wrapped in a `TargetInvocationException`. The real one is in `InnerException`.

### Where it is right

Frameworks, plugins and tools need reflection. In business code it is usually a sign that an interface or a generic method is missing. For work that used to be done with reflection, such as JSON and mapping, source generators, the topic of the next lesson, do it at compile time.

A typical good use is finding all classes that implement an interface at startup:

```csharp
var handlers = typeof(IHandler).Assembly.GetTypes()
    .Where(t => t is { IsClass: true, IsAbstract: false }
        && t.IsAssignableTo(typeof(IHandler)))
    .ToList();
```

Generic types can be examined and built too. `typeof(List<>)` is the open form without a type argument, and `typeof(List<>).MakeGenericType(typeof(int))` gives `List<int>`. A dependency injection container uses this to create a `Repository<Order>` when you have registered only `Repository<>`.

### dynamic

A variable of the type `dynamic` skips the checks of the compiler. `item.Dim(5)` is looked up at run time and fails there if it does not exist. It helps with office programs and scripts. For JSON or your own classes, stay with real types.

> Never create a type from a name that a user sends, `Type.GetType(input)`. An attacker could make your program create a class that does damage. Compare with a list of allowed names.

### Exercise

Write `Describe(object item)`, which returns all properties whose type is `int` as `Name=Value`, joined by a comma. Test it with an anonymous object.

### Solution

```csharp
using System;
using System.Linq;

Console.WriteLine(Describe(new { Rows = 3, Title = "plan", Seats = 12 }));

static string Describe(object item) => string.Join(",", item.GetType()
    .GetProperties()
    .Where(p => p.PropertyType == typeof(int))
    .Select(p => $"{p.Name}={p.GetValue(item)}"));
```

Output:
```text
Rows=3,Seats=12
```

The anonymous type has a real class made by the compiler, so reflection can read it. In a program that calls this often, keep the filtered properties for each type in a `ConcurrentDictionary<Type, PropertyInfo[]>`.

### Key points

- Reflection reads and uses types that are known only at run time.
- Attributes are passive notes. Some code must look for them.
- It is slow and not checked by the compiler, so search once and keep the result.
- Trimming and Native AOT may remove what only reflection uses.

### Questions

Question: What is reflection, and where is it used?
Answer: It is the ability to examine types and members at run time and to create objects or call methods by name. Serializers, test runners, dependency injection containers and plugin systems use it. In normal application code, interfaces and generics are better.

Question: What does an attribute do on its own?
Answer: Nothing. It is data in the metadata of the assembly. A compiler, a framework or your own code must read it and act. That is why a validation attribute has no effect if nobody runs the validation.

Question: Why is reflection slow, and how do you reduce the cost?
Answer: Members are searched by name, arguments are packed into arrays and boxed, and access is checked at each call. I search once and cache the PropertyInfo or MethodInfo, or create a delegate from it, which is nearly as fast as a direct call.

Question: What problem does reflection have with trimming?
Answer: Trimming removes code that no visible call reaches. A type that is found only by its name looks unused and may be removed, so the lookup fails at run time. Annotations, or source generators in place of reflection, solve this.

## Expression trees, source generators and Native AOT
Libraries need to adapt to your types. There are three moments to do it: at run time with reflection, at run time with code that is built and compiled, and at compile time with generated code. This lesson shows the last two, and what a program looks like when there is no compiler at run time at all.

### Expression trees

You met them with `IQueryable`: a lambda as data. You can read one, and you can build one:

```csharp
using System;
using System.Linq.Expressions;

Expression<Func<int, bool>> rule = n => n > 5;
Console.WriteLine(rule);
var body = (BinaryExpression)rule.Body;
Console.WriteLine($"{body.NodeType} {body.Right}");

ParameterExpression x = Expression.Parameter(typeof(int), "x");
var twice = Expression.Lambda<Func<int, int>>(
    Expression.Multiply(x, Expression.Constant(2)), x);
Func<int, int> run = twice.Compile();
Console.WriteLine($"{twice} = {run(21)}");
```

Output:
```text
n => (n > 5)
GreaterThan 5
x => (x * 2) = 42
```

`Compile` makes machine code. That takes time, perhaps a tenth of a millisecond or more, but the resulting delegate is as fast as normal code. Mapping libraries and object mappers use this: they build the code for each type once and keep the delegate. A practical use in applications is a sort by a field that the user picks, where you build `p => p.Price` from the name, taken from a list of allowed names.

Only expressions are possible in such a lambda. A body with several statements cannot be converted.

### Source generators

A **source generator** is a part of the build that reads your code and adds more C# to it. No reflection is needed at run time, errors appear while you compile, and the code is visible to the debugger. You use some that come with .NET, always with a `partial` class that the generator completes:

```csharp
partial class LogLines
{
    [LoggerMessage(Level = LogLevel.Warning,
        Message = "Order {OrderId} is late by {Days} days")]
    public static partial void OrderLate(ILogger log, int orderId, int days);

    [GeneratedRegex(@"^[A-Z]{2}-\d{4}$")]
    public static partial Regex Sku();
}

[JsonSerializable(typeof(Order))]
partial class ShopJson : JsonSerializerContext
{
}

string json = JsonSerializer.Serialize(order, ShopJson.Default.Order);
```

- `LoggerMessage` writes a log method that formats nothing when the level is off.
- `GeneratedRegex` writes the matching code for the expression at build time. It starts faster than `new Regex(...)`.
- `JsonSerializable` writes the reading and writing code for `Order`, so the serializer needs no reflection.

Writing your own generator is a project for library authors. The interface is `IIncrementalGenerator`. For one class in one project, writing the code by hand is quicker.

### Native AOT

With `<PublishAot>true</PublishAot>`, `dotnet publish` makes a single native file without IL and without JIT.

| Point | JIT | Native AOT |
|---|---|---|
| Start | tenths of a second | a few milliseconds |
| Memory at the start | tens of megabytes | much less |
| Speed after warming up | the best, thanks to dynamic PGO | good, but fixed at build time |
| Reflection, loading plugins | everything | limited or impossible |
| Build | fast, runs on every system | slow, one build for each system |

It fits command line tools, small services and functions that start for each event. Console programs and minimal web APIs work well. Libraries that generate code at run time do not. The build prints warnings such as `IL2026` or `IL3050` for each risky place. Take them seriously: a warning in the build is a crash in production. Because reflection is limited, JSON needs the generated context from above.

**Trimming** without AOT, `<PublishTrimmed>true</PublishTrimmed>`, removes unused code from a self-contained program that still has a JIT. The same warnings apply.

### Which one?

- Your own few types: normal code.
- Unknown types, rarely used: reflection.
- Unknown types, used often in a long-running service: compiled expressions.
- Types that are known when you build: source generators. They are the direction of the platform.

> Look at the generated code. Editors show it below the analyzers of the project, or set `<EmitCompilerGeneratedFiles>true</EmitCompilerGeneratedFiles>`. It is the best way to learn how a generator works.

### Exercise

Write `Property<T, R>(string name)` that builds a delegate which reads the property with this name. For a record `Book(string Title, int Pages)`, use it to read `Pages`. Why is this better than `PropertyInfo.GetValue` for a million books?

### Solution

```csharp
using System;
using System.Linq.Expressions;

Func<Book, int> pages = Property<Book, int>("Pages");
Console.WriteLine(pages(new Book("Rivers", 320)));

static Func<T, R> Property<T, R>(string name)
{
    ParameterExpression item = Expression.Parameter(typeof(T), "item");
    MemberExpression read = Expression.Property(item, name);
    return Expression.Lambda<Func<T, R>>(read, item).Compile();
}

record Book(string Title, int Pages);
```

Output:
```text
320
```

`GetValue` checks and boxes at every call and returns an `object`. The compiled delegate does the search once, when it is built, and then reads the property directly as an `int`. A wrong name throws at the building, not at the millionth book. Keep the delegate in a static field.

### Key points

- An expression tree is code as data that can be read, translated or compiled.
- Source generators write C# during the build, so nothing must be searched at run time.
- Native AOT gives a fast start and small memory, and gives up the JIT and much of reflection.
- Treat trimming and AOT warnings as errors.

### Questions

Question: What is the difference between Func<int, bool> and Expression<Func<int, bool>>?
Answer: The first is compiled code that you can only call. The second is a data structure that describes the lambda. It can be examined, translated, for example to SQL, or compiled into a delegate at run time.

Question: What are the advantages of source generators over reflection?
Answer: The work happens during the build, so the program starts faster and each call is a normal call. Errors are found by the compiler. The code works with trimming and Native AOT, because everything that is used is visible.

Question: When would you use Native AOT, and when not?
Answer: For tools, functions and small services where a fast start and little memory matter. Not for applications that load plugins, depend on libraries with run-time code generation, or run for weeks, where the JIT can optimize better.

Question: What does the partial keyword have to do with source generators?
Answer: A partial class or method can be spread over several files. You declare the shape with an attribute, and the generator adds another file with the rest. Without partial, a generator cannot add members to your class, since it may only add code and not change it.

## Measuring and improving performance
Most guesses about slow code are wrong. So the first rule is to measure, the second is to change one thing, and the third is to measure again.

### Ask the right question

"It is slow" can mean four things: one answer takes long, too few requests fit through, too much memory is used, or the start takes long. Each has other tools. Write down a number and a goal first: "99 percent of searches below 200 ms with 50 users".

Then look where the time goes. In business programs it is mostly outside the code: queries, calls to other services, too much data. A trace of one request shows this in a minute. Making a loop twice as fast is worth nothing if it takes 1 percent of the time.

### Tools

| Question | Tool |
|---|---|
| How is the process doing right now? | `dotnet-counters` |
| Which methods use the processor? | `dotnet-trace`, or the profiler of your editor |
| What fills the memory? | `dotnet-gcdump`, `dotnet-dump` |
| Where do threads hang? | `dotnet-stack`, `dotnet-dump` |
| Which of two ways is faster? | BenchmarkDotNet |

`dotnet-counters` shows processor time, collections for each generation, the length of the thread pool's queue and requests per second. A growing queue with an idle processor is the picture of thread pool starvation.

### Comparing two ways

A loop with a `Stopwatch` misleads: the JIT has not optimized yet, the garbage collector interferes, and results that nobody uses are thrown away by the compiler. The library **BenchmarkDotNet** handles all this:

```csharp
[MemoryDiagnoser]
public class JoinBenchmarks
{
    private readonly string[] parts =
        Enumerable.Range(0, 1_000).Select(i => i.ToString()).ToArray();

    [Benchmark(Baseline = true)]
    public string Plus()
    {
        string text = "";
        foreach (string part in parts)
        {
            text += part;
        }
        return text;
    }

    [Benchmark]
    public string Join() => string.Concat(parts);
}

BenchmarkRunner.Run<JoinBenchmarks>();
```

Run it with `dotnet run -c Release`. It prints the average time, the spread and the bytes that each call creates. The last number is often the most useful, since it is exact and the same on each run.

You can see the created bytes in a simple program too:

```csharp
using System;
using System.Text;

long plus = Allocated(() =>
{
    string text = "";
    for (int i = 0; i < 1_000; i++)
    {
        text += "x";
    }
});
long builder = Allocated(() =>
{
    var text = new StringBuilder();
    for (int i = 0; i < 1_000; i++)
    {
        text.Append('x');
    }
    text.ToString();
});
Console.WriteLine(plus > 1_000_000);
Console.WriteLine(builder < 20_000);

static long Allocated(Action work)
{
    work(); // warm up
    long before = GC.GetAllocatedBytesForCurrentThread();
    work();
    return GC.GetAllocatedBytesForCurrentThread() - before;
}
```

Output:
```text
True
True
```

A text of 1,000 characters costs 2 KB. Building it with `+=` creates a thousand texts and about a megabyte of garbage.

### The usual gains

From large to small:

1. **Do less.** Fewer queries, a missing index, only the needed columns, paging, a cache for data that hardly changes.
2. **A better algorithm.** A dictionary in place of a search inside a loop.
3. **Overlap waits.** `Task.WhenAll` for independent calls.
4. **Do not block.** No `.Result`, no synchronous reading in a server.
5. **Create less garbage.** `StringBuilder`, initial sizes, no boxing, pools for large buffers.
6. **Details.** Spans, structs, loops in place of LINQ, `FrozenDictionary` for tables that never change, SIMD types such as `Vector<T>`.

Stop when the goal is reached. Points 5 and 6 make code harder to read, so do them only in places that a profiler has named.

### Things that no longer matter

Old advice often remains in circulation. `for` over an array is not faster than `foreach`. `string.Format` in a place that is called ten times a second is irrelevant. `sealed` everywhere, tiny differences between `if` and `switch`: the JIT handles that. If a colleague gives such advice, ask for the measurement.

### Exercise

A report over 50,000 orders takes 40 seconds. A profile shows 95 percent of the time in `products.First(p => p.Id == line.ProductId)`, where `products` has 20,000 entries. Estimate the number of comparisons, correct it, and estimate again. Each order has two lines.

### Solution

There are 100,000 lines, and each search looks at 10,000 products on average, so a billion comparisons. A dictionary, built once with 20,000 steps, answers each question in about one step:

```csharp
Dictionary<int, Product> byId = products.ToDictionary(p => p.Id);
foreach (OrderLine line in lines)
{
    Product product = byId[line.ProductId];
    total += product.Price * line.Quantity;
}
```

Now there are about 120,000 steps, and the report should take around two seconds, which are the remaining 5 percent. No change of details in the search could have come near that.

### Key points

- Set a goal in numbers, find where the time goes, change one thing, measure again.
- Use a Release build and BenchmarkDotNet for small comparisons.
- Look at created bytes as well as at time.
- Queries, algorithms and overlapping waits bring more than tricks with syntax.

### Questions

Question: How do you approach a slow endpoint?
Answer: I look at a trace first to see how the time is split between database, other services and own code. Then I improve the largest part: queries, number of calls, amount of data. Only if the time is in my own code do I use a profiler, and I measure before and after each change.

Question: Why is a simple Stopwatch loop a poor benchmark?
Answer: The first runs include JIT compilation, garbage collections fall into random places, and the compiler can remove work whose result is unused. Differences get lost in noise. BenchmarkDotNet warms up, repeats, isolates processes and reports the spread and allocations.

Question: The processor is idle, but requests queue up. What do you suspect?
Answer: The threads are blocked and not working: .Result or Wait, synchronous database calls, locks, or an exhausted connection pool. dotnet-counters shows a growing thread pool queue, and a dump or dotnet-stack shows where the threads stand.

Question: Which allocations are worth removing?
Answer: Those in code that runs very often, as shown by a profiler: strings built in loops, boxing, captured lambdas, large buffers. Short-lived small objects in normal code are cheap. Removing them everywhere costs readability for no measurable gain.
