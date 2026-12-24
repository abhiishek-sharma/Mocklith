---
title: Inheritance, interfaces and generics
level: intermediate
---

## Inheritance, virtual and override
**Inheritance** builds a class on another one. The derived class has everything of the base class and adds or changes something. Use it when the new thing really is a special form of the old one.

```csharp
using System;

Notice[] notices = { new Notice("tea is ready"), new Urgent("fire drill") };
foreach (Notice notice in notices)
{
    Console.WriteLine(notice.Format());
}

class Notice
{
    protected string Text { get; }

    public Notice(string text) => Text = text;

    public virtual string Format() => $"- {Text}";
}

class Urgent : Notice
{
    public Urgent(string text) : base(text)
    {
    }

    public override string Format() => base.Format().ToUpperInvariant() + "!";
}
```

Output:
```text
- tea is ready
- FIRE DRILL!
```

- `class Urgent : Notice` means that `Urgent` inherits from `Notice`. A class has exactly one base class. Without one, it is `object`.
- `: base(text)` calls the constructor of the base class. That part is always built first.
- `protected` members are visible to derived classes.
- `virtual` allows a method to be replaced, and `override` replaces it. `base.Format()` calls the original.

The loop is the point of it all. The variable has the type `Notice`, but the call runs the method of the real object. This is **polymorphism**. You can add a new kind of notice without changing the loop.

### Override or hide

Methods in C# are not virtual unless you say so. If a derived class declares a method with the same name without `override`, it only **hides** the old one, and the type of the variable decides.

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

`new` says that you hide on purpose and silences the warning of the compiler. It is almost never what you want. If you see that warning, you have probably forgotten `override`.

### Order at construction

Field initializers of the derived class run first, then the constructor of the base class, then the constructor of the derived class. So if a base constructor calls a virtual method, the overriding method runs before its own constructor. It may find empty fields. Never call virtual methods in a constructor.

### Casting

An `Urgent` can always be used as a `Notice`. The other way needs a check:

```csharp
using System;

object[] things = { "text", 5, 2.5 };
foreach (object thing in things)
{
    if (thing is string s)
    {
        Console.WriteLine($"string of length {s.Length}");
    }
    else
    {
        string? text = thing as string;
        Console.WriteLine($"{thing.GetType().Name}, as string: {text is null}");
    }
}
```

Output:
```text
string of length 4
Int32, as string: True
Double, as string: True
```

`is` tests and gives you a variable of the right type. `as` gives `null` if it does not fit. A cast with `(string)thing` throws an `InvalidCastException`. If you write many such tests, a virtual method is usually the better design.

### What every object has

All types inherit from `object`: `ToString`, `Equals`, `GetHashCode` and `GetType`. Override `ToString` in your own classes. It helps in logs and in the debugger.

### Sealed

`sealed` forbids inheritance. A class that was not designed for it should be sealed, because every `virtual` method and every `protected` member is a promise to unknown classes. The runtime can also call methods of sealed classes a little faster.

### Composition instead

Inheritance ties two classes tightly. A `Stack` that inherits from `List` also gets `Insert`, and anybody can break the order. **Composition** is the alternative: the class has a private field with the other object and offers only what makes sense. Ask "is it a ..., in every situation?" If the answer is no, use a field. A test for a good base class is this: every place that works with the base must also work with the derived class, without surprises. This is known as the **Liskov substitution principle**.

> Keep hierarchies flat. With more than two or three levels, nobody can say which method runs without searching.

### Exercise

`Shape` has a virtual method `Area()` that returns 0. Write `Rectangle(width, height)` and `Circle(radius)`, and print the sum of the areas of a 2 by 3 rectangle and a circle with radius 1, with two digits. What is unpleasant about a base method that returns 0?

### Solution

```csharp
using System;

Shape[] shapes = { new Rectangle(2, 3), new Circle(1) };
double sum = 0;
foreach (Shape shape in shapes)
{
    sum += shape.Area();
}
Console.WriteLine($"{sum:F2}");

class Shape
{
    public virtual double Area() => 0;
}
class Rectangle(double width, double height) : Shape
{
    public override double Area() => width * height;
}
class Circle(double radius) : Shape
{
    public override double Area() => Math.PI * radius * radius;
}
```

Output:
```text
9.14
```

If somebody writes a new shape and forgets `Area`, the sum is silently wrong. An `abstract` method, shown in the next lesson, makes the compiler ask for it.

### Key points

- `virtual` allows replacement, `override` replaces, `new` only hides.
- With `override` the real object decides, with `new` the type of the variable.
- Never call virtual methods in a constructor.
- Seal classes that are not meant for inheritance.
- Prefer a field over a base class when "is a" is not true in every case.

### Questions

Question: What is the difference between override and new on a method?
Answer: override replaces the virtual method, so the version of the real object runs, whatever the type of the variable. new declares an unrelated method that hides the old one, so the type of the variable decides. Hiding is usually a mistake.

Question: Why should a constructor not call a virtual method?
Answer: The base constructor runs before the derived constructor. If the method is overridden, it runs on an object whose derived part is not set up yet and may meet null fields. Do such work after construction or in a factory method.

Question: Can a class in C# inherit from two classes?
Answer: No, only one base class is allowed. It avoids the question of which version of a member counts. A class can implement any number of interfaces, and shared behavior can come from fields that hold other objects.

Question: What does the as operator do if the type does not fit?
Answer: It returns null and throws nothing, so the result must be checked. A cast throws an InvalidCastException. The pattern form, value is Type name, tests and assigns in one step and is usually the best choice.

## Interfaces and abstract classes
An **interface** says what a type can do, and not how. Code that needs a sender of messages should not care whether it is mail, SMS or a list in a test.

```csharp
using System;
using System.Collections.Generic;

var memory = new MemorySender();
new Welcome(memory).Greet("mina@example.com");
new Welcome(new ConsoleSender()).Greet("ben@example.com");
Console.WriteLine($"in memory: {memory.Sent.Count}");

interface ISender
{
    void Send(string to, string text);
}

class ConsoleSender : ISender
{
    public void Send(string to, string text) =>
        Console.WriteLine($"to {to}: {text}");
}

class MemorySender : ISender
{
    public List<string> Sent { get; } = new();
    public void Send(string to, string text) => Sent.Add(to);
}

class Welcome(ISender sender)
{
    public void Greet(string address) => sender.Send(address, "Welcome");
}
```

Output:
```text
to ben@example.com: Welcome
in memory: 1
```

`Welcome` knows only `ISender`. A test passes `MemorySender`, and no mail is sent. This way of passing in what a class needs is **dependency injection**, and interfaces make it possible. By convention, names of interfaces begin with `I`.

A class can implement many interfaces: `class Report : IPrintable, IDisposable`. All members of an interface are public by default.

### Abstract classes

An **abstract class** stands between. It can have fields, constructors and finished methods, and also methods without a body that derived classes must write. You cannot create an object of it.

```csharp
using System;

Exporter exporter = new CsvExporter();
Console.WriteLine(exporter.Export(new[] { "a", "b" }));

abstract class Exporter
{
    public string Export(string[] cells)
    {
        if (cells.Length == 0)
        {
            return "(empty)";
        }
        return Header() + Row(cells);
    }

    protected virtual string Header() => "";
    protected abstract string Row(string[] cells);
}

class CsvExporter : Exporter
{
    protected override string Header() => "csv: ";
    protected override string Row(string[] cells) => string.Join(";", cells);
}
```

Output:
```text
csv: a;b
```

The base class fixes the order of the steps, and the derived class fills them. This is the **template method** pattern.

| Point | Interface | Abstract class |
|---|---|---|
| How many per class | many | one |
| Fields for each object | no | yes |
| Constructor | no | yes |
| Finished code | default methods | yes |
| Says | "can do" | "is a" |

Start with an interface when unrelated types share an ability. Use an abstract class when related types share data and steps. Often you see both: an interface for the callers and an abstract class that makes implementing it easy.

### Default methods

An interface may contain a method with a body. It was added so that an interface in a library can grow without breaking all classes that implement it. The body is found only through a variable of the interface type, not of the class. Use this rarely.

### Explicit implementation

If two interfaces have a method with the same name, or if a method should not show up on the class, write the name of the interface in front:

```csharp
class Basket : IEnumerable<string>
{
    private readonly List<string> items = new();
    public void Add(string item) => items.Add(item);
    public IEnumerator<string> GetEnumerator() => items.GetEnumerator();
    IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
}
```

The last method belongs to the old version of the interface without a type. It can be called only through `IEnumerable`. With this class, `foreach (string item in basket)` works.

### Interfaces that you will meet

| Interface | Gives |
|---|---|
| `IEnumerable<T>` | `foreach` and LINQ |
| `IDisposable` | `using`, for cleaning up |
| `IComparable<T>` | sorting |
| `IEquatable<T>` | equality without boxing |
| `IFormattable` | format strings |

You can also ask an object at run time whether it has an ability: `if (sender is IDisposable d) { d.Dispose(); }`. That is fine for optional extras. If a method cannot work without the ability, demand it in the parameter type.

### How large?

Keep interfaces small. A class that needs only `Send` should not have to implement `Connect`, `Ping` and `Statistics`. And do not make an interface for every class out of habit. It is worth it when there are two implementations, or when you need to replace something in tests, such as time, network or disk.

> Adding a method to a public interface breaks every class that implements it. Think about its members before others use it.

### Exercise

An application stores notes either in memory or in a file. Write the interface `INoteStore` with two methods, the version in memory, and a class `Notebook` that uses it and refuses empty notes.

### Solution

```csharp
using System;
using System.Collections.Generic;

var notebook = new Notebook(new MemoryStore());
notebook.Write("buy ink");
try
{
    notebook.Write("  ");
}
catch (ArgumentException e)
{
    Console.WriteLine(e.Message);
}
Console.WriteLine(notebook.Count);

interface INoteStore
{
    void Add(string note);
    IReadOnlyList<string> All();
}

class MemoryStore : INoteStore
{
    private readonly List<string> notes = new();
    public void Add(string note) => notes.Add(note);
    public IReadOnlyList<string> All() => notes;
}

class Notebook(INoteStore store)
{
    public int Count => store.All().Count;

    public void Write(string note)
    {
        if (string.IsNullOrWhiteSpace(note))
        {
            throw new ArgumentException("a note needs text");
        }
        store.Add(note);
    }
}
```

Output:
```text
a note needs text
1
```

The rule about empty notes is in `Notebook` and not in the store. Otherwise the version with a file would have to repeat it.

### Key points

- An interface says what is possible. Code that uses it can be tested with a fake.
- An abstract class shares data and steps, and leaves gaps that must be filled.
- One base class, many interfaces.
- Keep interfaces small, and create them for a reason.

### Questions

Question: When do you use an interface and when an abstract class?
Answer: An interface for an ability that unrelated types can have, and to separate callers from implementations. An abstract class when related types share fields or a fixed order of steps. A class can have only one base class, so an interface leaves more freedom.

Question: What is explicit interface implementation good for?
Answer: The member can be called only through the interface and does not appear on the class. It solves name clashes between two interfaces and hides members that would confuse users, such as the non-generic GetEnumerator.

Question: Can an interface contain code?
Answer: Yes, since C# 8 it can have default implementations. They are meant for extending an existing interface without breaking its users. They cannot use fields of the object, and they are called only through the interface type.

Question: Why do interfaces make unit tests easier?
Answer: The class under test asks for an interface in its constructor. The test passes a simple fake that returns fixed values or records calls. So the test needs no network, database or clock, and is fast and repeatable.

## Generic types, constraints and variance
Suppose you need a box that remembers the last five temperatures, and another for the last five names. Without generics you would write it twice, or once with `object`, and then cast and box. A **generic** type has a parameter for a type, written in angle brackets.

```csharp
using System;
using System.Collections.Generic;

var temps = new LastItems<int>(2);
temps.Add(18);
temps.Add(21);
temps.Add(20);
Console.WriteLine(string.Join(" ", temps.Items));
Console.WriteLine(Pick("a", "b", first: false));

static T Pick<T>(T one, T two, bool first) => first ? one : two;

class LastItems<T>
{
    private readonly Queue<T> items = new();
    private readonly int limit;

    public LastItems(int limit) => this.limit = limit;

    public IEnumerable<T> Items => items;

    public void Add(T item)
    {
        items.Enqueue(item);
        if (items.Count > limit)
        {
            items.Dequeue();
        }
    }
}
```

Output:
```text
21 20
b
```

`T` is filled in where you use the type. `temps.Add("warm")` does not compile. A method can have its own type parameter, like `Pick<T>`. The compiler usually finds it from the arguments, so you need not write `Pick<string>`.

At run time, generics stay real. `List<int>` and `List<string>` are different types, and `typeof(T)` works. For value types the JIT makes special machine code for each, without boxing. For reference types it shares one version.

### Constraints

Inside `Pick`, you can do almost nothing with a `T`, because it can be anything. A **constraint** demands something, and in return you may use it.

| Constraint | Demands |
|---|---|
| `where T : class` | a reference type |
| `where T : struct` | a value type that is not nullable |
| `where T : notnull` | no nullable type |
| `where T : new()` | a constructor without parameters |
| `where T : Animal` | this class or a derived one |
| `where T : IComparable<T>` | this interface |

```csharp
using System;
using System.Collections.Generic;
using System.Numerics;

Console.WriteLine(Largest(new[] { "kiwi", "plum", "fig" }));
Console.WriteLine(Sum(new[] { 1.5, 2.5 }) + Sum(new[] { 1, 2 }));

static T Largest<T>(IReadOnlyList<T> items) where T : IComparable<T>
{
    T best = items[0];
    foreach (T item in items)
    {
        if (item.CompareTo(best) > 0)
        {
            best = item;
        }
    }
    return best;
}

static T Sum<T>(IEnumerable<T> items) where T : INumber<T>
{
    T sum = T.Zero;
    foreach (T item in items)
    {
        sum += item;
    }
    return sum;
}
```

Output:
```text
plum
7
```

`INumber<T>` is implemented by all number types. It uses **static abstract** members of interfaces: `T.Zero` and `+` belong to the type and not to an object. This is called generic math and lets one method work for `int`, `double` and `decimal`.

`default(T)`, or just `default`, is the empty value of a type: 0 for numbers, `null` for classes. In a method `T? Find<T>(...)`, it is the usual answer for "nothing found".

### Variance

A `Dog` is an `Animal`. Is a list of dogs a list of animals? For `List`, no, and for a good reason: through a variable `List<Animal>` you could add a cat to the dogs. For a sequence that is only read, it is safe:

```csharp
IEnumerable<Dog> dogs = new List<Dog>();
IEnumerable<Animal> animals = dogs;        // allowed

Action<Animal> feedAny = a => Console.WriteLine("fed");
Action<Dog> feedDog = feedAny;             // allowed
```

`IEnumerable<out T>` only gives out values, so it may go from special to general. This is **covariance**. `Action<in T>` only takes values in, so it goes the other way: who can feed any animal can feed a dog. This is **contravariance**. The words `out` and `in` stand at the type parameter of the interface or delegate. Classes such as `List<T>` have neither. It works for reference types only, so an `IEnumerable<int>` is not an `IEnumerable<object>`.

Arrays are covariant too, and there it is a mistake of history: `object[] a = new string[1]; a[0] = 5;` compiles and throws an `ArrayTypeMismatchException` when it runs.

Static fields in a generic class are separate for each type argument, because `LastItems<int>` and `LastItems<string>` are different types. This is sometimes used on purpose to keep prepared data for each type, and sometimes it is a surprise.

> Write a generic class when you have two real uses for it. A generic class with one user is only harder to read.

### Exercise

Write a generic method `CountBy<T, TKey>` that takes items and a function that gives a key for each, and returns a dictionary with the number of items for each key. Which constraint does `TKey` need?

### Solution

```csharp
using System;
using System.Collections.Generic;

string[] words = { "ant", "bee", "wolf", "bear", "eagle" };
var byLength = CountItems(words, word => word.Length);
Console.WriteLine($"{byLength[3]} {byLength[4]} {byLength[5]}");

static Dictionary<TKey, int> CountItems<T, TKey>(
    IEnumerable<T> items, Func<T, TKey> keyOf) where TKey : notnull
{
    var counts = new Dictionary<TKey, int>();
    foreach (T item in items)
    {
        TKey key = keyOf(item);
        counts[key] = counts.GetValueOrDefault(key) + 1;
    }
    return counts;
}
```

Output:
```text
2 2 1
```

`TKey` needs `notnull`, because a dictionary accepts no null keys. `Func<T, TKey>` is the type of a function that takes a `T` and returns a `TKey`. The compiler finds both types from the call. In the solution the method is called `CountItems`, since newer versions of .NET already have a `CountBy`.

### Key points

- Generics write the code once and keep the types exact, without casts and boxing.
- Constraints say what a type must be able to do.
- `out` types go from special to general, `in` types the other way. Lists do neither.
- `INumber<T>` allows calculations with any number type.

### Questions

Question: What are the advantages of generics over using object?
Answer: The compiler checks the types, so mistakes appear before the program runs. No casts are needed, and value types are not boxed. The code is written once and still works with exact types.

Question: Why can you not assign List<Dog> to a variable of type List<Animal>?
Answer: Through that variable somebody could add a Cat to the list of dogs. A List both gives and takes values, so it must be invariant. IEnumerable of T only gives values, so assigning it to IEnumerable<Animal> is safe and allowed.

Question: What do the constraints class, struct and new() mean?
Answer: class requires a reference type, struct a non-nullable value type, and new() a public constructor without parameters, so that the code can write new T(). They restrict the callers and give the generic code more rights.

Question: How do generics in .NET differ from those in Java?
Answer: In .NET the type arguments exist at run time. List<int> stores ints without boxing, and typeof(T) works. In Java the arguments are erased by the compiler, primitive types cannot be used and are wrapped.

## Enums, tuples and pattern matching
Much code asks about the shape of data: is it paid, is it empty, is it a circle larger than ten? C# has compact ways to name fixed values, to group values and to ask such questions.

### Enums

An **enum** is a type with a fixed set of named values. `OrderState.Paid` is clearer than `2`, and a method that takes an `OrderState` cannot get any other type by accident.

```csharp
using System;

OrderState state = OrderState.Paid;
Console.WriteLine($"{state} {(int)state}");
Console.WriteLine(Enum.TryParse("Shipped", out OrderState parsed) + " " + parsed);
Console.WriteLine(Enum.IsDefined((OrderState)99));

Rights rights = Rights.Read | Rights.Write;
Console.WriteLine($"{rights}: {rights.HasFlag(Rights.Write)}");
rights &= ~Rights.Write;
Console.WriteLine(rights);

enum OrderState { Open, Paid, Shipped }

[Flags]
enum Rights { None = 0, Read = 1, Write = 2, Delete = 4 }
```

Output:
```text
Paid 1
True Shipped
False
Read, Write: True
Read
```

Inside, an enum is a number, by default an `int` that starts at 0. Any number can be cast to it, also 99, so check values from outside. The first value should be the harmless one, because it is the default. If the numbers are stored in a file or database, write them out and never reorder them.

With `[Flags]` and powers of two, one variable holds several options. `|` adds one, `&= ~` removes one.

### Tuples

A **tuple** groups a few values without a class: `(string Name, int Age) person = ("Mina", 30);`. You use it as `person.Name`. It is ideal for returning two values from a private method. For something that appears in several places, write a record, because it has a name of its own.

You can take a tuple apart with `var (name, age) = person;`, and `_` skips a part.

### Patterns

A **pattern** describes the shape of a value. It works in `is`, in `switch` and in switch expressions.

| Pattern | Example | Fits when |
|---|---|---|
| type | `is Circle c` | the type fits, and names it `c` |
| constant | `is null`, `is 5` | equal |
| relation | `is > 0 and < 10` | in the range |
| property | `is { Length: > 3 }` | not null, and the property fits |
| list | `is [1, .., 9]` | first is 1 and last is 9 |
| logic | `and`, `or`, `not` | combined |

```csharp
using System;

object[] shapes =
{
    new Circle(2), new Box(3, 3), new Box(2, 5), new Circle(0), "line"
};
foreach (object shape in shapes)
{
    Console.WriteLine(Describe(shape));
}

static string Describe(object shape) => shape switch
{
    Circle { Radius: <= 0 } => "a point",
    Circle c => $"circle {c.Radius}",
    Box(var w, var h) when w == h => $"square {w}",
    Box { Height: > 4 } => "tall box",
    Box => "box",
    null => "nothing",
    _ => $"unknown {shape.GetType().Name}"
};

record Circle(int Radius);
record Box(int Width, int Height);
```

Output:
```text
circle 2
square 3
tall box
a point
unknown String
```

Read each line as a sentence. `{ Radius: <= 0 }` looks into a property. `Box(var w, var h)` takes a record apart, and `when` adds a free condition. The order matters: special cases first. If a line can never be reached, the compiler reports an error.

### List patterns

```csharp
using System;

foreach (string line in new[] { "add 2 3", "quit", "add 1", "neg 7" })
{
    string answer = line.Split(' ') switch
    {
        ["add", var a, var b] => $"{int.Parse(a) + int.Parse(b)}",
        ["neg", var a] => $"-{a}",
        ["quit"] => "bye",
        [var name, ..] => $"wrong use of {name}",
        [] => "empty"
    };
    Console.WriteLine(answer);
}
```

Output:
```text
5
bye
wrong use of add
-7
```

`..` stands for any number of elements. Small command parsers become very short this way.

### Pattern or virtual method?

Both choose code by type. If the kinds of things change often, use virtual methods: a new class brings its own code. If the kinds are stable and you often add new operations, use a switch over records, because the whole operation is in one place. C# does not check that you handled all derived classes, so end with a line for the rest that throws.

> Write `x is null` and `x is not null`. A class can define `==` in a strange way, but it cannot change what a pattern does.

### Exercise

Shipping costs: free from 50.00 on. Otherwise 4.00 inside the country and 9.00 abroad. Express adds 6.00, always. Write `Cost(decimal total, bool abroad, bool express)` with a switch expression.

### Solution

```csharp
using System;
using System.Globalization;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
Console.WriteLine(Cost(60m, true, false));
Console.WriteLine(Cost(20m, true, true));
Console.WriteLine(Cost(20m, false, false));

static decimal Cost(decimal total, bool abroad, bool express)
{
    decimal basic = (total, abroad) switch
    {
        (>= 50m, _) => 0m,
        (_, true) => 9.00m,
        _ => 4.00m
    };
    return express ? basic + 6.00m : basic;
}
```

Output:
```text
0
15.00
4.00
```

The pair `(total, abroad)` puts the table of rules into the code almost word for word. The express part is separate, because it does not depend on the others.

### Key points

- Enums name fixed values, but any number can be cast to them, so check input.
- Tuples suit small private results, records suit things with a name.
- Patterns test type, properties, ranges and lists, and the first fitting line wins.
- Use virtual methods when types grow, and switches when operations grow.

### Questions

Question: What does the Flags attribute do?
Answer: It marks an enum whose values are combined with bit operators. The values must be powers of two. The attribute mainly changes ToString and parsing, so a combination prints as Read, Write and not as a number.

Question: What is the difference between a tuple and a record?
Answer: A tuple is an unnamed group of values, a value type with fields, useful for local results. A record is a named type with properties, can have methods and checks, and can appear in public interfaces. Both compare by content.

Question: What happens in a switch expression when no arm matches?
Answer: A SwitchExpressionException is thrown at run time. The compiler warns when it can see that cases are missing. An arm with an underscore catches the rest, and it should throw a clear error if the value is unexpected.

Question: Why is value is null better than value == null?
Answer: The pattern always tests for the null reference. The operator == can be overloaded by a class and may do something else or be slow. In normal classes both give the same result.
