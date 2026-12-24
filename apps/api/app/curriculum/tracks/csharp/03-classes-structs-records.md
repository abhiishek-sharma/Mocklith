---
title: Classes, structs and records
level: basic
---

## Classes, constructors and static members
A **class** describes a kind of thing: which data it has and what it can do. An **object** is one thing of that kind, made with `new`. Classes keep data and the code that works on it in one place.

```csharp
using System;

var lamp = new Lamp("desk", 60);
lamp.Switch();
lamp.Switch();
lamp.Switch();
Console.WriteLine(lamp.Describe());
Console.WriteLine(Lamp.Made);

class Lamp
{
    private readonly string place;
    private readonly int watts;
    private bool isOn;

    public static int Made { get; private set; }

    public Lamp(string place, int watts)
    {
        this.place = place;
        this.watts = watts;
        Made++;
    }

    public Lamp(string place) : this(place, 40)
    {
    }

    public void Switch() => isOn = !isOn;

    public string Describe() => $"{place} lamp, {(isOn ? watts : 0)} W";
}
```

Output:
```text
desk lamp, 60 W
1
```

- `place`, `watts` and `isOn` are **fields**, the data of each object.
- The method with the name of the class and no result type is the **constructor**. It runs at `new` and gives the fields their first values.
- `this` is the object itself. `this.place` is the field, and `place` alone is the parameter.
- `: this(place, 40)` calls the other constructor, so that the work is written once.
- `readonly` fields can be set only where they are declared or in a constructor. Use it whenever a value should not change.

If you write no constructor, there is one without parameters. As soon as you write any, this free one is gone.

### Who may see what

| Word | Visible to |
|---|---|
| `private` | this class only (the default for members) |
| `protected` | this class and classes that inherit from it |
| `internal` | the same project (the default for classes) |
| `public` | everybody |
| `protected internal` | the same project, or classes that inherit |

Make everything as private as possible. What nobody can see, you can change freely.

### Static members

A **static** member belongs to the class and not to an object. There is one `Made` for all lamps, and you use it as `Lamp.Made`. Static methods suit calculations that need only their parameters, such as `Math.Max`. A `static class` has only such members and cannot be created.

Be careful with static data that changes. It lives as long as the program, all threads share it, and tests influence each other through it.

### Object initializers

After `new` you can set public properties in braces: `new Person { Name = "Mina", Age = 30 }`. The compiler turns this into a normal construction and assignments. When the type is known from the left side, `Lamp x = new("hall", 25);` is enough.

### The short form: primary constructors

Since C# 12 the parameters can stand behind the class name. They are visible in the whole class.

```csharp
using System;

var greeter = new Greeter("Hello", 2);
Console.WriteLine(greeter.Greet("Ben"));

class Greeter(string word, int times)
{
    private readonly int times = Math.Max(1, times);

    public string Greet(string name)
    {
        string text = "";
        for (int i = 0; i < times; i++)
        {
            text += word + " ";
        }
        return text + name;
    }
}
```

Output:
```text
Hello Hello Ben
```

The parameter `word` is kept in the object because a method uses it. It is not `readonly`, so a method could change it by mistake. This form is popular for classes that only receive other objects. If you need checks, assign the parameter to a `readonly` field, as with `times`, and use only the field.

### How objects end

You never delete an object. When nothing refers to it any more, the garbage collector frees its memory at some later time. Things that must be closed at a certain moment, such as files, need the pattern `IDisposable`, which a later lesson covers.

> A class should have one reason to change. If you describe it with "and", it is probably two classes. `InvoiceCalculatorAndMailer` is a clear case.

### Exercise

Write a class `Counter` with a start value and an optional largest value (default 10). `Next()` returns the next number and starts again at the start value after the largest. For `new Counter(8)`, five calls give `8 9 10 8 9`.

### Solution

```csharp
using System;

var counter = new Counter(8);
for (int i = 0; i < 5; i++)
{
    Console.Write(counter.Next() + " ");
}
Console.WriteLine();

class Counter
{
    private readonly int start;
    private readonly int max;
    private int current;

    public Counter(int start, int max = 10)
    {
        if (start > max)
        {
            throw new ArgumentException("start is above max", nameof(start));
        }
        this.start = start;
        this.max = max;
        current = start;
    }

    public int Next()
    {
        int result = current;
        current = current == max ? start : current + 1;
        return result;
    }
}
```

Output:
```text
8 9 10 8 9 
```

The constructor refuses values that make no sense. So every `Counter` that exists is correct, and `Next` needs no checks. `nameof(start)` gives the name as text and follows when you rename the parameter.

### Key points

- The constructor brings a new object into a correct state, or throws.
- Mark fields `readonly` when they do not change, and members `private` unless others need them.
- Static members exist once for the whole program. Avoid static data that changes.
- A primary constructor saves typing, but its parameters are not read-only.

### Questions

Question: What is the difference between a static and an instance member?
Answer: An instance member belongs to one object and can use its fields. A static member belongs to the type, exists once and is called through the type name. Static methods cannot use this. Changing static data is shared by all threads.

Question: What is the difference between const and readonly?
Answer: const is a compile-time constant, must be a simple value and is copied into the code that uses it. readonly is set at run time in the declaration or the constructor and can differ per object. If a public const changes, other assemblies must be compiled again to see the new value.

Question: What does the access modifier internal mean?
Answer: The member or type is visible only inside the same assembly, normally the same project. It is the default for classes that are not nested. It lets the parts of a library work together without showing them to users.

Question: Why should a constructor check its arguments?
Answer: Then no object can exist in a wrong state, and all other methods can rely on that. The error also appears where the wrong value was passed, and not much later in another place.

## Properties, indexers and encapsulation
If a field is public, everybody can set it to anything. An account can get a balance of minus a million, and the class cannot stop it. **Encapsulation** means that the class guards its own data. In C#, the usual tool is the **property**. It looks like a field to the caller and runs code inside.

```csharp
using System;

var room = new Room("Blue") { Seats = 6 };
Console.WriteLine($"{room.Name} {room.Seats} {room.IsLarge}");
try
{
    room.Seats = 0;
}
catch (ArgumentOutOfRangeException e)
{
    Console.WriteLine($"refused: {e.ParamName}, still {room.Seats}");
}

class Room
{
    private int seats = 1;

    public Room(string name) => Name = name;

    public string Name { get; }

    public int Seats
    {
        get => seats;
        set
        {
            if (value < 1)
            {
                throw new ArgumentOutOfRangeException(nameof(value));
            }
            seats = value;
        }
    }

    public bool IsLarge => Seats >= 10;
}
```

Output:
```text
Blue 6 False
refused: value, still 6
```

There are three kinds here:

- `Name { get; }` is an **auto property**. The compiler makes the hidden field. Without `set`, only the constructor can give it a value.
- `Seats` has a written `get` and `set`. In `set`, the word `value` is the new value.
- `IsLarge` is **computed**. Nothing is stored, so it can never be out of step with `Seats`.

### Who may write

| Form | Can be set |
|---|---|
| `{ get; }` | in the constructor |
| `{ get; init; }` | in the constructor or in the braces after `new` |
| `{ get; private set; }` | by the class itself at any time |
| `{ get; set; }` | by everybody at any time |

`required` in front of a property forces the caller to give a value:

```csharp
using System;

var order = new Order { Customer = "Asha", Pieces = 3 };
Console.WriteLine($"{order.Customer}: {order.Pieces}, {order.Note.Length}");

class Order
{
    public required string Customer { get; init; }
    public int Pieces { get; init; } = 1;
    public string Note { get; init; } = "";
}
```

Output:
```text
Asha: 3, 0
```

Without `Customer`, the program does not compile. `Pieces` and `Note` have defaults. An object with only `init` properties cannot change after it was built. Such objects are easy to trust: you can pass them around, and nobody surprises you.

Since C# 14, the word `field` inside `get` or `set` names the hidden field, so you can add a check without declaring one yourself: `set => field = value.Trim();`.

### What the compiler makes of it

A property is a pair of methods, `get_Seats` and `set_Seats`, and an auto property also gets a hidden field. The runtime usually copies such tiny methods into the calling code, so reading a property costs no more than reading a field. Because it is a method, you cannot pass a property as a `ref` argument. And because callers are compiled against the methods, you can change the inside of a property at any time, but turning a field into a property later forces all users of a library to compile again. That is why public fields are avoided from the first day.

### Protecting a collection

A property without `set` does not protect what it points to:

```csharp
public List<string> Tags { get; } = new();
```

Anybody can call `item.Tags.Clear()`. Keep the list private, offer methods with rules, and show a read-only view:

```csharp
private readonly List<string> tags = new();
public IReadOnlyList<string> Tags => tags;

public void AddTag(string tag)
{
    if (tags.Count == 5)
    {
        throw new InvalidOperationException("at most 5 tags");
    }
    tags.Add(tag);
}
```

### Indexers

An **indexer** lets objects of your class be used with square brackets, like a list:

```csharp
using System;

var week = new WeekPlan();
week[DayOfWeek.Monday] = "gym";
Console.WriteLine(week[DayOfWeek.Monday] + ", " + week[DayOfWeek.Friday]);

class WeekPlan
{
    private readonly string?[] entries = new string?[7];

    public string this[DayOfWeek day]
    {
        get => entries[(int)day] ?? "free";
        set => entries[(int)day] = value;
    }
}
```

Output:
```text
gym, free
```

Write one only if the class really is a kind of collection.

### Property or method?

A property should be quick, should not change anything, and should give the same answer if you ask twice. If it does slow work, reads a file or can fail in a normal situation, make it a method: `LoadHistory()`, not `History`. Debuggers and tools read properties by themselves, which is one more reason to keep them harmless.

> Do not start with `{ get; set; }` for everything out of habit. Start with `{ get; }` and open it only when a real use needs it.

### Exercise

Write a class `Temperature` that stores degrees Celsius, refuses values below -273.15, and has a property `Fahrenheit` that can be read and set. Fahrenheit is Celsius times 1.8 plus 32.

### Solution

```csharp
using System;

var water = new Temperature { Celsius = 100 };
Console.WriteLine(water.Fahrenheit);
water.Fahrenheit = 50;
Console.WriteLine(water.Celsius);

class Temperature
{
    private double celsius;

    public double Celsius
    {
        get => celsius;
        set => celsius = value >= -273.15
            ? value
            : throw new ArgumentOutOfRangeException(nameof(value));
    }

    public double Fahrenheit
    {
        get => Celsius * 1.8 + 32;
        set => Celsius = (value - 32) / 1.8;
    }
}
```

Output:
```text
212
10
```

Only one value is stored. If both were fields, they could disagree. Setting Fahrenheit goes through `Celsius`, so the check holds there too.

### Key points

- A property looks like a field and lets the class check or calculate.
- `get` only, `init`, `private set` and `set` say who may write and when.
- `required` makes the caller give a value at construction.
- A get-only list can still be changed by callers. Show a read-only view.
- Slow or failing work belongs into a method.

### Questions

Question: Why use a property instead of a public field?
Answer: The class keeps control. It can check values, compute them, limit who may set them or change how they are stored, without a change for the callers. A public field can be set to anything by anyone, and turning it into a property later breaks compiled callers.

Question: What is the difference between { get; }, { get; init; } and { get; private set; }?
Answer: The first can be set only in the constructor. With init, the caller can also set it in the object initializer, and after that it is fixed. With private set, the class itself can change it at any time, but others cannot.

Question: Your class has public List<Item> Items { get; }. Is the list protected?
Answer: No. Only the reference is fixed. Callers can still add, remove or clear. Keep the list private, expose it as IReadOnlyList and offer methods that check the rules.

Question: What does required do?
Answer: It tells the compiler that the property must be set when the object is created with an initializer. Leaving it out is a compile error. It is checked at compile time only, so reflection or some serializers can still get around it.

## Value types, reference types and boxing
All types in C# fall into two groups. The difference explains what `=` does, what a method can change, where data lies in memory, and why some programs are slow.

- A variable of a **reference type** holds a reference to an object elsewhere. Classes, arrays, strings, delegates and records are of this kind.
- A variable of a **value type** holds the data itself. Numbers, `bool`, `char`, enums, `DateTime` and every `struct` are of this kind.

```csharp
using System;

var a = new PointClass { X = 1 };
var b = a;
b.X = 5;

var c = new PointStruct { X = 1 };
var d = c;
d.X = 5;
Console.WriteLine($"{a.X} {c.X}");

var array = new PointStruct[2];
array[0].X = 7;
PointStruct copy = array[0];
copy.X = 8;
Console.WriteLine($"{array[0].X} {array[1].X}");

class PointClass { public int X; }
struct PointStruct { public int X; }
```

Output:
```text
5 1
7 0
```

`b = a` copies the reference, so both see one object. `d = c` copies all fields, so there are two independent points. An array of structs holds the structs themselves, already filled with zeros. An array of a class would hold `null`.

### Where the data lies

Each method call gets a part of the **stack**, a fast memory area that is cleaned when the method returns. Objects of classes live on the **heap**, which the garbage collector cleans.

"Structs are on the stack" is often said and only half true. A struct lives where its variable lives. A local variable is usually on the stack. A struct that is a field of a class, an element of an array or a captured variable is inside an object on the heap. The real advantage is that a struct needs no object of its own: an array of a million small structs is one block, while a million small objects are a million things for the garbage collector to follow.

### When to write a struct

Choose a struct only if all of this is true:

- It is small, up to about 16 bytes, or 24.
- It stands for one value, such as a point, an amount or a color.
- It never changes after it was made.
- It is not converted to `object` or an interface often.

```csharp
using System;

var price = new Money(1250, "EUR");
Console.WriteLine(price + new Money(50, "EUR"));

readonly struct Money
{
    public long Cents { get; }
    public string Currency { get; }

    public Money(long cents, string currency)
    {
        Cents = cents;
        Currency = currency;
    }

    public static Money operator +(Money a, Money b)
    {
        if (a.Currency != b.Currency)
        {
            throw new InvalidOperationException("different currencies");
        }
        return new Money(a.Cents + b.Cents, a.Currency);
    }

    public override string ToString() =>
        $"{Cents / 100}.{Cents % 100:D2} {Currency}";
}
```

Output:
```text
13.00 EUR
```

`readonly struct` lets the compiler check that nothing changes. A struct that can change is a trap: `list[0].X = 5` for a `List<PointStruct>` does not even compile, because `list[0]` returns a copy, and changing a copy would do nothing. In other places the compiler does not notice.

Every struct also has a default value with all fields zero or null, `default(Money)`, that passes no constructor of yours. Your code must survive it.

### Boxing

Sometimes a value must be used as an `object` or through an interface. Then the runtime makes an object on the heap and copies the value into it. This is **boxing**. The way back needs a cast and is called unboxing.

```csharp
using System;

int number = 42;
object box = number;
number = 43;
Console.WriteLine($"{box} {number}");
Console.WriteLine((int)box + 1);
try
{
    long wrong = (long)box;
}
catch (InvalidCastException)
{
    Console.WriteLine("unbox to the exact type first");
}
```

Output:
```text
42 43
43
unbox to the exact type first
```

The box holds a copy, so the later change is not seen. One box is cheap. A million in a loop are a million objects. The old collections such as `ArrayList` boxed every number. Generic ones such as `List<int>` do not, which is one of the reasons for generics.

### Null

A reference can be `null`, meaning "no object". A value type cannot, unless you write a question mark: `int?` is short for `Nullable<int>`, a struct with `HasValue` and `Value`.

> Before you turn classes into structs for speed, measure. A large struct that is passed through many methods is copied each time and can be slower than a class.

### Exercise

Say what this prints, and why.

```csharp
var list = new List<PointStruct> { new PointStruct { X = 1 } };
var first = list[0];
first.X = 9;
Console.WriteLine(list[0].X);
```

What would it print if the type were a class? How do you change the element in the list?

### Solution

It prints 1. `list[0]` returns a copy of the struct, and only the copy changes. With a class it would print 9, because the variable and the list would refer to one object. To change the struct in the list, write the whole value back: `first.X = 9; list[0] = first;`. This detour is a good reason to make structs unchangeable from the start.

### Key points

- Assigning a class copies a reference, assigning a struct copies the data.
- A struct lives where its variable lives, not always on the stack.
- Structs should be small, stand for one value and be `readonly`.
- Boxing makes an object with a copy of the value. Generics avoid it.
- Every struct has a default value that skips your constructor.

### Questions

Question: What is the difference between a class and a struct?
Answer: A class is a reference type: variables hold references, objects live on the heap, it supports inheritance and null. A struct is a value type: assignment copies all fields, there is no inheritance between structs, and it can live inside other objects or arrays without its own allocation.

Question: Are structs always on the stack?
Answer: No. A struct is stored where its variable is. As a local variable it is usually on the stack or in a register. As a field of a class, in an array or when it is captured by a lambda or boxed, it is on the heap.

Question: What is boxing, and why can it hurt?
Answer: Boxing puts a value type into a new object on the heap so that it can be used as object or through an interface. Each box is an allocation and a copy, so in hot loops it creates work for the garbage collector. Generic collections and generic constraints avoid it.

Question: Why are mutable structs dangerous?
Answer: You often work with a copy without noticing, for example from a property or a list, so a change is lost. Two variables that look the same drift apart. A readonly struct makes this impossible.

## Equality and records
When are two objects equal? For numbers it is clear. For your own classes there are two possible answers: they are the same object, or they have the same content.

By default, `==` and `Equals` on a class ask whether both references point to one object. For two addresses with the same street, you usually want the other answer. Then you must tell the class.

```csharp
using System;
using System.Collections.Generic;

var a = new Isbn("978-1");
var b = new Isbn("978-1");
Console.WriteLine(a == b);
Console.WriteLine(a.Equals(b));
Console.WriteLine(new HashSet<Isbn> { a, b }.Count);

sealed class Isbn : IEquatable<Isbn>
{
    private readonly string text;
    public Isbn(string text) => this.text = text;

    public bool Equals(Isbn? other) => other is not null && text == other.text;
    public override bool Equals(object? obj) => Equals(obj as Isbn);
    public override int GetHashCode() => text.GetHashCode();
}
```

Output:
```text
False
True
1
```

`Equals` now compares the content, and the set keeps only one. `==` still compares references, because it is a separate operator that you would have to define too.

### The contract

If you change `Equals`, you must change `GetHashCode` as well. The rule: equal objects have equal hash codes. If you break it, a dictionary looks in the wrong bucket and finds nothing. The reverse is not required: different objects may share a hash code, which only costs time.

For several fields use `HashCode.Combine(first, second)`. Hash codes are not stable: for strings they change with every start of the program. Never store them in a file.

### Records do it for you

A **record** is a class for data. The compiler writes `Equals`, `GetHashCode`, `==`, a readable `ToString` and more.

```csharp
using System;

var home = new Address("Pune", "411001");
var same = new Address("Pune", "411001");
var moved = home with { City = "Delhi" };

Console.WriteLine(home == same);
Console.WriteLine(ReferenceEquals(home, same));
Console.WriteLine(moved);
var (city, code) = moved;
Console.WriteLine($"{code} is in {city}");

record Address(string City, string Code);
```

Output:
```text
True
False
Address { City = Delhi, Code = 411001 }
411001 is in Delhi
```

The parameters become public properties with `init`, so the object does not change. `with` makes a copy with some values replaced. The last lines take the record apart into variables, which is called **deconstruction**.

You can add checks and members:

```csharp
using System;

var stay = new Stay(new DateOnly(2026, 5, 10), 3);
Console.WriteLine(stay.End.ToString("yyyy-MM-dd"));

record Stay(DateOnly Start, int Nights)
{
    public int Nights { get; init; } = Nights > 0
        ? Nights
        : throw new ArgumentOutOfRangeException(nameof(Nights));

    public DateOnly End => Start.AddDays(Nights);
}
```

Output:
```text
2026-05-13
```

Writing the property `Nights` yourself replaces the generated one, and its first value passes a check. Note that `stay with { Nights = -1 }` goes past this check, because `with` sets the property directly.

### Kinds of records

| Form | Kind | Can change |
|---|---|---|
| `record` or `record class` | reference type | no, with the short form |
| `record struct` | value type | yes |
| `readonly record struct` | value type | no |

A `readonly record struct` is a good choice for small values: `readonly record struct ProductId(int Value);` gives an id its own type. Then nobody passes a customer number where a product number belongs.

### Two traps

First, a record compares each property with that property's own `Equals`. A `List` compares by reference, so two records with equal lists in different objects are not equal. The copy made by `with` is shallow, so both share one list.

Second, records can inherit from each other, and equality also compares the exact type. A `Dog` and an `Animal` with the same name are not equal.

### Which one to choose

- **record**: data that travels, such as messages, results, settings and keys.
- **class**: things with a life and an identity, such as an account or a service. Two customers with the same name are still two customers.
- **Entities of a database** should be classes. Their identity is the id, and they change over time.

> For sorting, implement `IComparable<T>`, or pass a comparison to the sort method. Equality and order are separate questions.

### Exercise

You collect visits as `(string Page, DateOnly Day)` and want to know how many different pairs there are. Solve it with a record and a set for four visits, two of which are the same.

### Solution

```csharp
using System;
using System.Collections.Generic;

var day = new DateOnly(2026, 5, 10);
var visits = new List<Visit>
{
    new("home", day), new("shop", day),
    new("home", day), new("home", day.AddDays(1))
};
Console.WriteLine(new HashSet<Visit>(visits).Count);

readonly record struct Visit(string Page, DateOnly Day);
```

Output:
```text
3
```

The set uses `Equals` and `GetHashCode`, which the compiler wrote from both properties. With a normal class, the answer would be 4.

### Key points

- Classes compare by reference unless you override `Equals` and `GetHashCode` together.
- Equal objects must have equal hash codes.
- Records compare by content, print readable text and copy with `with`.
- Lists inside records are compared and copied by reference.
- Use records for data, and classes for things with an identity.

### Questions

Question: Why must you override GetHashCode when you override Equals?
Answer: Dictionaries and sets first use the hash code to choose a bucket and only then call Equals. If two equal objects have different hash codes, they land in different buckets, so the collection does not find them or keeps both.

Question: What does a record give you compared to a class?
Answer: Equality by content, a matching hash code, a readable ToString, copying with a with expression and deconstruction. In the short form the properties can only be set at creation. It is still a reference type unless you write record struct.

Question: Two records hold lists with the same items but are not equal. Why?
Answer: A record compares each property with the property's own equality. List does not define equality by content, so two different list objects are unequal. Use an immutable value-like collection with its own equality, or write Equals yourself.

Question: Would you use a record for a database entity?
Answer: Usually no. An entity is identified by its key and changes during its life, while a record compares all values. Tracking tools such as EF Core rely on object identity. Records fit results, messages and value objects better.
