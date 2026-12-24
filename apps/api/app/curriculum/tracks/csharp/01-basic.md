---
title: The basics
level: basic
---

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

### Key points

- When the type is a class, because both variables refer to one object.

### Questions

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

### Key points

- You can later add checks or change how the value is stored without changing the code that uses it.

### Questions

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

### Key points

- The method in Cat hides the base method with new instead of replacing it with override.

### Questions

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

### Key points

- Nullable reference types only give compiler warnings and are not checked while the program runs.

### Questions

Question: A property is declared as string, not string?, and it is still null at run time. How is that possible?
Answer: Nullable reference types only give compiler warnings and are not checked while the program runs. Data from JSON, reflection or older code can still put null there, so check values that come from outside.
