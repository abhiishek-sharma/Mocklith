---
title: First steps with C# and .NET
level: basic
---

## How a C# program is built and run
C# is a language. **.NET** is the platform that it runs on: a runtime, a large library and tools. You write C#, the compiler turns it into a middle form, and the runtime executes it on Windows, Linux or macOS. Web services, desktop programs, games and cloud functions are all written this way.

### Your first program

Install the .NET SDK, the package with the compiler and the tools. Then create a console program and start it:

```bash
dotnet new console -o Hello
cd Hello
dotnet run
```

The first command makes a folder with two files. `Hello.csproj` describes the project, and `Program.cs` holds the code. Replace its content with this:

```csharp
using System;

string name = "Mina";
int year = 2026;
Console.WriteLine("Hello, " + name);
Console.WriteLine($"Next year is {year + 1}");
```

Output:
```text
Hello, Mina
Next year is 2027
```

Read it line by line:

- `using System;` says that names from the **namespace** `System` can be used in their short form. A namespace is a group of names. Without this line you would write `System.Console`. New projects add the most common ones for you, so you often see programs without it.
- `string name = "Mina";` creates a variable with a type, a name and a value. A statement ends with a semicolon.
- `Console.WriteLine` prints a line.
- `$"..."` is an **interpolated string**. The part in braces is calculated and put into the text.

Text after `//` is a comment. Longer ones go between `/*` and `*/`.

### Where is Main?

Every program needs a starting point. In older code you see it written out:

```csharp
using System;

class Program
{
    static void Main(string[] args)
    {
        Console.WriteLine("Hello");
    }
}
```

`Main` is the method that the runtime calls first. In the short form, called **top-level statements**, the compiler writes this class and method around your lines. Only one file of a project can have them. If the file also defines classes, they come after the statements. Arguments from the command line are in `args` in both forms.

### What happens when you build

1. The compiler, called Roslyn, checks the code. A mistake such as adding a number to an unknown name stops here, with a file, a line and a code like `CS0103`.
2. It writes **IL**, the intermediate language, into an **assembly**, a file such as `Hello.dll`. IL is the same for every machine.
3. At start, the runtime, the **CLR**, loads the assembly. Its **JIT** compiler (just in time) turns each method into machine code when it is called for the first time.
4. While the program runs, the **garbage collector** frees memory that nobody uses any more.

So C# is compiled twice: once on your machine and once where it runs. You do not notice the second step, except that the first call of a method is slower.

### The commands you need

| Command | Job |
|---|---|
| `dotnet new console` | create a project |
| `dotnet run` | build and start |
| `dotnet build` | only build |
| `dotnet test` | run the tests |
| `dotnet add package Name` | add a library |
| `dotnet watch run` | restart when a file changes |
| `dotnet publish -c Release` | make the files for delivery |

By default you build the **Debug** version, which is easy to examine. For real use, build **Release**. The compiler and the JIT then optimize, and the program can be several times faster.

### Versions

A new .NET version appears each November. Versions with an even number, such as 8 and 10, get fixes for three years and are called LTS, long term support. The older **.NET Framework** runs only on Windows and gets no new features. Its last version is 4.8. New work uses the current .NET.

C# has its own version numbers, which go with .NET: C# 12 came with .NET 8, C# 13 with .NET 9 and C# 14 with .NET 10. You set the target in the project file with `<TargetFramework>net10.0</TargetFramework>`, and the language version follows from it.

> When you get many errors at once, correct the first one and build again. The others are often only a result of it.

### Exercise

Write a program with a variable for the price of a book in cents (1250) and one for the number of books (3). Print one line: `3 books cost 3750 cents`.

### Solution

```csharp
using System;

int priceCents = 1250;
int count = 3;
Console.WriteLine($"{count} books cost {count * priceCents} cents");
```

Output:
```text
3 books cost 3750 cents
```

The calculation can stand inside the braces. Whole cents avoid rounding problems with money, which the next lesson explains.

### Key points

- C# is the language, and .NET is the runtime, the library and the tools.
- The compiler makes IL in an assembly, and the JIT makes machine code from it at run time.
- Top-level statements are a short form of a class with `Main`.
- Build with `-c Release` for real use and for measurements.

### Questions

Question: What happens between writing C# code and running it?
Answer: The compiler checks the code and writes intermediate language into an assembly. When the program starts, the CLR loads the assembly, and the JIT compiler turns each method into machine code at its first call. The garbage collector manages the memory while it runs.

Question: What is the difference between .NET Framework and .NET?
Answer: .NET Framework is the old platform for Windows only and gets just fixes. .NET, once called .NET Core, runs on Windows, Linux and macOS, is faster and gets a new version each year. New projects use .NET.

Question: What are top-level statements?
Answer: Statements written directly in a file without a class and a Main method. The compiler puts them into a generated Main. Only one file of a project may contain them, and type definitions must come after them.

Question: Why should you measure speed only with a Release build?
Answer: A Debug build switches most optimizations off and keeps variables for the debugger. Methods are not inlined, for example. Release code can be several times faster, so numbers from Debug say nothing about production.

## Variables, numbers and conversions
A variable has a type, and the type never changes. The compiler uses it to find mistakes before the program runs: you cannot store text in a number by accident.

```csharp
int count = 3;
var price = 12.5;      // the compiler sees a double
const int MaxItems = 50;
```

`var` does not mean "any type". The compiler takes the type from the right side, and from then on it is fixed. Use `var` where the type is obvious, and write it out where it helps the reader. `const` is a value that is fixed when you compile.

### The number types

| Type | Size | Range or accuracy | Use |
|---|---|---|---|
| `int` | 4 bytes | about -2.1 to 2.1 billion | the normal whole number |
| `long` | 8 bytes | about 9 quintillion each way | ids, large counts |
| `byte` | 1 byte | 0 to 255 | raw data |
| `double` | 8 bytes | about 15 to 17 digits | measurements, science |
| `float` | 4 bytes | about 6 to 9 digits | graphics |
| `decimal` | 16 bytes | 28 to 29 digits | money |

There are also `short`, and unsigned forms such as `uint` and `ulong`. Other simple types are `bool` with `true` and `false`, and `char` for one character in single quotes. In numbers you may write underscores for the eye: `1_000_000`. Letters at the end choose the type: `10L` is a `long`, `1.5m` a `decimal`, `1.5f` a `float`.

### Why 0.1 + 0.2 is not 0.3

A `double` stores numbers in base two. 0.1 has no exact form there, as 1/3 has none in our decimal system. `decimal` works in base ten, so it is exact for amounts of money. It is slower, which hardly matters for invoices.

```csharp
using System;

Console.WriteLine(0.1 + 0.2);
Console.WriteLine(0.1 + 0.2 == 0.3);
Console.WriteLine(0.1m + 0.2m);
Console.WriteLine(19.90m * 3);
Console.WriteLine(Math.Abs(0.1 + 0.2 - 0.3) < 1e-9);
```

Output:
```text
0.30000000000000004
False
0.3
59.70
True
```

Never compare two calculated `double` values with `==`. Ask whether the distance is small enough, as in the last line.

### Whole numbers have two traps

```csharp
using System;

Console.WriteLine(7 / 2);
Console.WriteLine(7 / 2.0);
Console.WriteLine(-7 / 2);
Console.WriteLine(-7 % 2);

int big = int.MaxValue;
Console.WriteLine(big + 1);
try
{
    Console.WriteLine(checked(big + 1));
}
catch (OverflowException)
{
    Console.WriteLine("too large");
}
```

Output:
```text
3
3.5
-3
-1
-2147483648
too large
```

First, `/` between two whole numbers gives a whole number and cuts off the rest. Make one side a `double` or `decimal` if you want the fraction. The remainder `%` has the sign of the left number, so `n % 2 == 1` misses negative odd numbers. Write `n % 2 != 0`.

Second, a number that becomes too large starts again at the other end, without an error. This is **overflow**. `checked` turns it into an exception. For counts that may grow, use `long`.

### Converting

If nothing can be lost, the conversion is automatic: `int` to `long`, `int` to `double`. In the other direction you must write a **cast**, and with it you accept the loss.

```csharp
using System;

double measured = 3.99;
Console.WriteLine((int)measured);
Console.WriteLine(Math.Round(2.5));
Console.WriteLine(Math.Round(2.5, MidpointRounding.AwayFromZero));
Console.WriteLine(Convert.ToInt32("42") + 1);
int large = 300;
Console.WriteLine((byte)large);
```

Output:
```text
3
2
3
43
44
```

A cast to `int` cuts off the fraction and does not round. `Math.Round` rounds a half to the nearest even number, which avoids a drift in long sums but surprises people. Pass the second argument for the rule that you learned in school. The last line shows that a cast also overflows silently: 300 minus 256 is 44. For a constant, as in `(byte)300`, the compiler notices the loss and refuses.

### Short forms

`x += 5` means `x = x + 5`, and the same exists for the other operators. `x++` raises by one after the value was used, `++x` before. Do not hide them inside larger expressions.

> A local variable must have a value before you read it. The compiler refuses to guess, and says "Use of unassigned local variable".

### Exercise

A car used 41.5 liters for 612 km. Print the liters for 100 km with one digit after the point. Then print how many full trips of 45 km fit into 612 km, and how many km are left.

### Solution

```csharp
using System;

double liters = 41.5;
int km = 612;
Console.WriteLine($"{liters / km * 100:F1}");
Console.WriteLine($"{km / 45} trips, {km % 45} km left");
```

Output:
```text
6.8
13 trips, 27 km left
```

`liters` is a `double`, so the first division keeps the fraction. The second uses whole numbers on purpose. `:F1` means one digit after the point.

### Key points

- `var` lets the compiler find the type, which then stays fixed.
- Use `decimal` for money, `double` for measurements, and never compare doubles with `==`.
- Division of whole numbers cuts off the rest.
- Overflow is silent unless you use `checked`.
- A cast to `int` cuts, and `Math.Round` rounds a half to the even neighbor.

### Questions

Question: What is the difference between float, double and decimal?
Answer: float and double are binary floating point numbers with 4 and 8 bytes, fast but not exact for decimal fractions. decimal has 16 bytes, works in base ten and is exact for values such as 0.1, so it is used for money. It is slower and has a smaller range.

Question: Is var the same as a dynamic type?
Answer: No. With var the compiler decides the type from the assigned value, and it cannot change later. Every mistake is still found at compile time. The keyword dynamic is different: it moves the checks to run time.

Question: What happens when an int becomes larger than its maximum?
Answer: By default it wraps around to the smallest negative value without an error. Inside a checked block or with the compiler option for checks, an OverflowException is thrown. If the count may be large, use long.

Question: What does Math.Round(2.5) return, and why?
Answer: It returns 2. The default is banker's rounding, which rounds a half to the nearest even number, so sums do not drift upwards. Pass MidpointRounding.AwayFromZero to get 3.

## Conditions, switch and loops
A program makes decisions and repeats work. The forms are close to those of other languages, but C# is stricter and has a powerful `switch`.

### Conditions

```csharp
using System;

int stock = 4;
bool isOpen = true;

if (stock == 0)
{
    Console.WriteLine("sold out");
}
else if (stock < 5 && isOpen)
{
    Console.WriteLine("only a few left");
}
else
{
    Console.WriteLine("available");
}

string label = stock == 1 ? "piece" : "pieces";
Console.WriteLine($"{stock} {label}");
```

Output:
```text
only a few left
4 pieces
```

The condition must be a `bool`. `if (stock)` or `if (stock = 0)` do not compile, so a whole group of mistakes from other languages cannot happen.

`&&` means and, `||` means or, `!` means not. Both stop early: in `list != null && list.Count > 0`, the right side is not looked at when the left side is false. This is called **short circuit**, and it protects the right side. The form `condition ? a : b` is an expression that gives one of two values. Use it for short cases only.

### Switch as a statement and as an expression

The older form runs code. The newer one gives a value, and it is shorter:

```csharp
using System;

foreach (int hour in new[] { 3, 9, 13, 22, 30 })
{
    string part = hour switch
    {
        < 0 or > 23 => "not an hour",
        < 6 => "night",
        < 12 => "morning",
        < 18 => "afternoon",
        _ => "evening"
    };
    Console.WriteLine($"{hour}: {part}");
}

string command = "stop";
switch (command)
{
    case "start":
    case "run":
        Console.WriteLine("going");
        break;
    case "stop":
        Console.WriteLine("halting");
        break;
    default:
        Console.WriteLine("unknown");
        break;
}
```

Output:
```text
3: night
9: morning
13: afternoon
22: evening
30: not an hour
halting
```

The **switch expression** is read from top to bottom, and the first line that fits gives the value. `_` means everything else. If nothing fits, an exception is thrown, and the compiler warns you when it sees such a gap.

In the **switch statement**, each case must end, usually with `break`. Falling into the next case by accident is an error in C#. Only empty cases, such as `"start"` above, may share the code of the next one.

### Loops

| Loop | Use |
|---|---|
| `foreach (var x in items)` | every element, the normal choice |
| `for (int i = 0; i < n; i++)` | when you need the position |
| `while (condition)` | repeat until something changes |
| `do { } while (condition)` | the same, but at least once |

```csharp
using System;

string[] names = { "Asha", "Ben", "Chen" };
foreach (string name in names)
{
    Console.Write(name + " ");
}
Console.WriteLine();

for (int i = names.Length - 1; i >= 0; i--)
{
    if (names[i] == "Ben")
    {
        continue;
    }
    Console.Write($"{i}:{names[i]} ");
}
Console.WriteLine();

int value = 27;
int steps = 0;
while (value != 1)
{
    value = value % 2 == 0 ? value / 2 : 3 * value + 1;
    steps++;
    if (steps == 10)
    {
        break;
    }
}
Console.WriteLine($"{steps} steps, value {value}");
```

Output:
```text
Asha Ben Chen 
2:Chen 0:Asha 
10 steps, value 214
```

`continue` goes on with the next round, and `break` leaves the loop. Both act only on the innermost loop. If you need to leave two loops, put them into a method and use `return`.

`foreach` hides the counting, so it has no off-by-one errors. You cannot assign to its variable, and you must not add or remove elements of a `List` while you go through it. That throws an `InvalidOperationException`. A later lesson shows how to remove correctly.

### Leave early

Deeply nested conditions are hard to read. Handle the special cases first and leave, so that the normal case stands at the left side without nesting. In a method that means `if (order == null) return;` at the top, and in a loop it means `continue`.

### Scope

A variable lives in the block, the pair of braces, in which it is declared. `value` above is known after the loop, because it was declared before it. `name` is not. Keep variables in the smallest block that works. It leaves the reader less to remember.

> Write braces even around a single line. A second line that is added later, with the right indentation but without braces, would run always.

### Exercise

Print the numbers from 1 to 15 in one line, separated by spaces. Print `a` in place of multiples of 3, `b` for multiples of 5 and `ab` for multiples of both. Use a switch expression.

### Solution

```csharp
using System;

for (int n = 1; n <= 15; n++)
{
    string text = (n % 3, n % 5) switch
    {
        (0, 0) => "ab",
        (0, _) => "a",
        (_, 0) => "b",
        _ => n.ToString()
    };
    Console.Write(n < 15 ? text + " " : text);
}
Console.WriteLine();
```

Output:
```text
1 2 a 4 b a 7 8 a b 11 a 13 14 ab
```

The switch looks at a pair of values. The line for both must come first, because the first line that fits wins.

### Key points

- A condition must be a `bool`. `&&` and `||` stop as soon as the result is known.
- The switch expression gives a value. The first line that fits wins, and `_` is the rest.
- Use `foreach` when you do not need the position.
- Do not change a `List` while `foreach` runs over it.

### Questions

Question: What is the difference between a switch statement and a switch expression?
Answer: The statement runs code and each case needs a break or return. The expression returns a value, uses arrows, needs no break, and supports patterns in a compact form. If no arm fits, the expression throws a SwitchExpressionException.

Question: What does short-circuit evaluation mean?
Answer: && does not evaluate the right side if the left side is false, and || does not if the left side is true. So user != null && user.IsActive is safe. The operators & and | evaluate both sides.

Question: What happens if you remove an element from a List inside a foreach over it?
Answer: The next step of the loop throws an InvalidOperationException, because the list notices that it was changed. Use RemoveAll, loop backwards with an index, or collect what to remove first.

Question: Does a case in a C# switch fall through to the next one?
Answer: No, unless the case is completely empty. A case with code must end with break, return, throw or an explicit goto case. This prevents a common mistake from C and Java.

## Methods and their parameters
A **method** is a named piece of code with inputs and a result. It lets you give a thing a name, use it again and test it alone.

```csharp
using System;

Console.WriteLine(Total(250, 3));
Console.WriteLine(Total(250, 3, discount: 10));
PrintLine("done");

static int Total(int price, int count, int discount = 0)
{
    int sum = price * count;
    return sum - sum * discount / 100;
}

static void PrintLine(string text) => Console.WriteLine($"[{text}]");
```

Output:
```text
750
675
[done]
```

The type before the name is the type of the result, and `void` means none. `return` ends the method and gives the value back. If the body is one expression, `=>` is a short form.

`discount = 0` is an **optional parameter**. `discount: 10` is a **named argument**, which makes a call readable, above all for `true` and `false`: `Save(file, overwrite: true)`.

In a file with top-level statements, such methods are **local functions**. `static` in front says that the function uses no variables from around it. In classes, methods look the same.

### Overloads

Several methods may have the same name if their parameters differ. The compiler chooses by the arguments. `Console.WriteLine` has overloads for text, numbers and more. The result type alone is not enough to tell two methods apart.

### What does a method get: the value or a reference?

By default a parameter is a new variable that gets a copy of the argument. For a number, that is a copy of the number. For an object, it is a copy of the reference, so both variables point to the same object.

```csharp
using System;
using System.Collections.Generic;

int number = 1;
var list = new List<int> { 1 };
Change(number, list);
Console.WriteLine($"{number} {list.Count}");

static void Change(int n, List<int> items)
{
    n = 99;
    items.Add(2);
    items = new List<int>();
}
```

Output:
```text
1 2
```

`n = 99` changes only the copy. `items.Add(2)` changes the one list that both know. The last line moves only the local variable to a new list, and the caller does not notice.

### ref, out and in

Sometimes a method should work with the variable of the caller itself.

| Word | Meaning |
|---|---|
| `ref` | the variable of the caller, readable and writable, must have a value |
| `out` | the method must assign it, used for extra results |
| `in` | passed by reference, but read-only, for large value types |

```csharp
using System;

if (int.TryParse("125", out int parsed))
{
    Console.WriteLine(parsed + 1);
}
bool ok = int.TryParse("12x", out int broken);
Console.WriteLine($"{ok} {broken}");

int a = 1, b = 2;
Swap(ref a, ref b);
Console.WriteLine($"{a} {b}");

static void Swap(ref int left, ref int right)
{
    (left, right) = (right, left);
}
```

Output:
```text
126
False 0
2 1
```

The `Try` form is a pattern of the whole library: it returns whether it worked, and the value comes through `out`. Prefer it over an exception when bad input is normal. You write `ref` and `out` at the call too, so that the reader sees that the variable may change.

To return several values, a **tuple** is usually better than `out`:

```csharp
using System;

var (low, high) = FindRange(new[] { 4, 9, 2 });
Console.WriteLine($"{low} to {high}");
Console.WriteLine(Sum(1, 2, 3));

static (int Min, int Max) FindRange(int[] values)
{
    int min = values[0], max = values[0];
    foreach (int v in values)
    {
        min = Math.Min(min, v);
        max = Math.Max(max, v);
    }
    return (min, max);
}

static int Sum(params int[] values)
{
    int sum = 0;
    foreach (int v in values)
    {
        sum += v;
    }
    return sum;
}
```

Output:
```text
2 to 9
6
```

`params` lets the caller write any number of arguments, which arrive as an array.

### Good methods

A good method does one thing, and its name says what. If you need the word "and" to describe it, split it. More than four parameters are hard to call, so put them into a class. Check arguments at the start and throw early: `ArgumentNullException.ThrowIfNull(items);`.

> The default of an optional parameter is copied into the code of the caller when that is compiled. If a library changes the default, programs that were built before still use the old one.

### Exercise

Write `TryDivide(int a, int b, out int result)`. It returns false for a division by zero and never throws for it. Print the results for 17 and 5, and for 1 and 0.

### Solution

```csharp
using System;

Console.WriteLine(TryDivide(17, 5, out int first) + " " + first);
Console.WriteLine(TryDivide(1, 0, out int second) + " " + second);

static bool TryDivide(int a, int b, out int result)
{
    if (b == 0)
    {
        result = 0;
        return false;
    }
    result = a / b;
    return true;
}
```

Output:
```text
True 3
False 0
```

An `out` parameter must be assigned on every path before the method returns, also in the case of failure.

### Key points

- Arguments are copied. For objects, the copy is a reference to the same object.
- `ref` gives the method your variable, `out` is an extra result, and `in` is a read-only reference.
- Use the `Try` form when failure is normal.
- Return a tuple for two or three values.
- Named arguments make calls readable.

### Questions

Question: Are objects passed by reference in C#?
Answer: By default everything is passed by value, but for a class the value is a reference. So the method can change the object that the caller sees, but assigning a new object to the parameter does not affect the caller. Only with ref can it replace the caller's variable.

Question: What is the difference between ref and out?
Answer: Both pass the variable itself. With ref the variable must have a value before the call, and the method may read and change it. With out it need not have one, and the method must assign it before returning.

Question: When do you use a TryParse method instead of Parse?
Answer: When wrong input is expected, for example from a user or a file. TryParse returns false, which is cheap and easy to handle. Parse throws an exception, which fits when wrong data means a bug.

Question: Can two methods differ only in the return type?
Answer: No. The compiler chooses an overload by the number and types of the arguments, so two methods with the same parameters and different results are an error.
