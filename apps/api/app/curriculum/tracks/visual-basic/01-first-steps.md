---
title: First steps
level: basic
---

## Your first program and Option Strict
Visual Basic .NET is a programming language for .NET, the platform that C# also uses. Its keywords are English words, and blocks end with a line such as `End If`. Many companies run business applications written in it: order entry, warehouse screens, reports. Most jobs with Visual Basic are about keeping such programs healthy and extending them. The language is stable and fully supported, and it gets few new features.

Do not mix it up with two relatives. **Visual Basic 6** is the old language from before .NET. **VBA** is the macro language inside Excel and Word. They look similar, and they are different products.

### Create and run a program

Install the .NET SDK, and use any editor. Many teams use Visual Studio on Windows, because it has the designers for screens.

```bash
dotnet new console -lang VB -o Shop
cd Shop
dotnet run
```

The file `Program.vb` holds the code, and `Shop.vbproj` holds the settings.

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Dim customer As String = "Asha"
        Dim tasks As Integer = 3
        Console.WriteLine("Hello, " & customer & ".")
        Console.WriteLine($"You have {tasks} tasks.")
    End Sub
End Module
```

Output:
```text
Hello, Asha.
You have 3 tasks.
```

Read it from the top. `Imports System` lets you write `Console` in place of `System.Console`. A **module** is a container for code, and `Sub Main` is where the program starts. `Dim` declares a variable, and `As` names its type. `&` joins texts. A text with `$` in front can hold values in braces. A comment starts with a single quote sign `'`.

There are no semicolons. One line is one statement. A long statement may go on in the next line after a comma, an operator or an opening bracket. Upper and lower case do not matter: `customer` and `Customer` are the same name.

### The compiler as a helper

Visual Basic can convert types for you without a word. With `Option Strict Off`, `"42" + 1` gives 43, and `"42" & 1` gives `"421"`. This looks helpful until a text such as `"4O"`, with a letter O, arrives, and the program fails while a customer is using it.

`Option Strict On` makes the compiler refuse conversions that can lose data, and calls on objects of unknown type. So the mistake shows up when you build.

| Option | Meaning | Use |
|---|---|---|
| `Option Explicit On` | every variable must be declared | always, it is the default |
| `Option Strict On` | no silent risky conversions, no unknown members | turn it on yourself |
| `Option Infer On` | the type may be found from the first value | default in new projects |

Set them for a whole project in the project file with `<OptionStrict>On</OptionStrict>`. In an old project, turn strict on file by file, because each file can have its own line at the top.

### Convert text safely

Text from users must be checked. `TryParse` returns `False` for bad input and does not raise an error.

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Dim number As Integer
        If Integer.TryParse("42", number) Then
            Console.WriteLine(number + 1)
        End If
        If Not Integer.TryParse("4O", number) Then
            Console.WriteLine("not a number")
        End If
    End Sub
End Module
```

Output:
```text
43
not a number
```

The second argument receives the number. For conversions that you are sure about, there are short functions: `CInt`, `CLng`, `CDbl`, `CDec`, `CStr`, `CBool`, `CDate`. They raise an error if the value does not fit.

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Console.WriteLine(CInt(2.5) & " " & CInt(3.5))
        Console.WriteLine(CInt(Math.Floor(2.9)) & " " & CInt("7") * 2)
        Dim total = 5 + 2.5
        Console.WriteLine(total.GetType().Name)
    End Sub
End Module
```

Output:
```text
2 4
2 14
Double
```

`CInt` rounds, and a half goes to the nearest **even** number. Use `Math.Floor` or `Fix` to cut. `Dim total = ...` without `As` lets the compiler find the type. It is still fixed: `total` can never hold a text.

### Exercise

Read the texts `"12"`, `"x"` and `"30"` from an array. Print the sum of the valid numbers and how many were bad.

### Solution

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Dim inputs = {"12", "x", "30"}
        Dim sum = 0
        Dim bad = 0
        For Each item In inputs
            Dim number As Integer
            If Integer.TryParse(item, number) Then
                sum += number
            Else
                bad += 1
            End If
        Next
        Console.WriteLine($"sum {sum}, bad {bad}")
    End Sub
End Module
```

Output:
```text
sum 42, bad 1
```

`{"12", "x", "30"}` is an array. `For Each` visits every item, and `+=` adds to a variable. Later lessons explain both in detail.

### Key points

- `Option Strict On` turns risky conversions into errors of the compiler.
- `Dim name As Type` declares, and `Option Infer` finds the type from the value.
- `TryParse` checks input from users, and `CInt` is for values that you trust.
- `CInt` rounds halves to the even number.
- Visual Basic .NET, Visual Basic 6 and VBA are three different things.

### Questions

Question: What does Option Strict On protect you from?
Answer: It makes the compiler refuse implicit conversions that can lose data and calls on objects of unknown type. Mistakes then show up when you build, not when a user enters unexpected text.

Question: What is the difference between Option Strict and Option Explicit?
Answer: Option Explicit demands that every variable is declared, so a misspelled name is an error. Option Strict is about types: no silent narrowing conversions and no late binding. New code should have both on.

Question: How do you convert a text from a text box to a number?
Answer: With Integer.TryParse or Decimal.TryParse. It returns False for bad input, so you can show a message. CInt or Parse would raise an exception, which is meant for unexpected cases.

Question: Is a variable declared with Dim x = 5 dynamically typed?
Answer: No. With Option Infer the compiler sees an Integer and fixes that type. It is only a shorter way to write Dim x As Integer = 5.

## Types, operators and text
Every variable has a type. The names in Visual Basic are words, and each stands for a .NET type.

| Type | Holds | Example |
|---|---|---|
| `Integer`, `Long` | whole numbers, 32 and 64 bits | `42`, `42L` |
| `Double` | binary fractions | `3.14` |
| `Decimal` | exact decimals, for money | `19.99D` |
| `Boolean` | `True` or `False` | `True` |
| `String` | text | `"tea"` |
| `Char` | one character | `"x"c` |
| `Date` | date and time | `#3/14/2026#`, always month first |
| `Object` | a value of any type | `"x"` or `5` |

Numbers, `Boolean`, `Char` and `Date` are **value types**: a variable holds the value itself, and an assignment copies it. `String`, arrays and classes are **reference types**: a variable points at an object.

### Operators

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Console.WriteLine(7 / 2)
        Console.WriteLine(7 \ 2)
        Console.WriteLine(7 Mod 3)
        Console.WriteLine(2 ^ 10)
        Console.WriteLine(0.1 + 0.2 = 0.3)
        Console.WriteLine(0.1D + 0.2D = 0.3D)
        Console.WriteLine(5 <> 6 AndAlso Not 5 > 6)
        Dim count = 10
        count -= 3
        count *= 2
        Console.WriteLine(count)
    End Sub
End Module
```

Output:
```text
3.5
3
1
1024
False
True
True
14
```

`/` always gives a fraction, and `\` divides whole numbers. `=` has two jobs: at the start of a statement it assigns, and inside an expression it compares. `<>` means not equal. There is no `++`. Use `Decimal` for money, because `Double` cannot store 0.1 exactly.

An `Integer` that grows above 2,147,483,647 raises an `OverflowException`. In C# the same calculation silently gives a wrong number by default. That is a real difference between the two languages.

### Text

A `String` never changes. Every method returns a new text.

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Dim raw = "  Oslo;Pune;Lima "
        Dim cities = raw.Trim().Split(";"c)
        Console.WriteLine(cities.Length & " " & cities(1))
        Console.WriteLine(String.Join(", ", cities))
        Console.WriteLine(cities(0).ToUpper().Substring(0, 2))
        Console.WriteLine(raw.Contains("Lima") & " " & raw.IndexOf("Pune"))
        Console.WriteLine("a" & 1 & "b")
        Console.WriteLine("one" & vbCrLf.Length)
        Console.WriteLine("She said ""hi"".")
    End Sub
End Module
```

Output:
```text
3 Pune
Oslo, Pune, Lima
OS
True 7
a1b
one2
She said "hi".
```

An item of an array is read with **round** brackets, `cities(1)`, and the first index is 0. A quote inside a text is written twice. There are no codes such as `\n`. Use `vbCrLf`, `vbTab` or `Environment.NewLine`. So a path needs no special care: `"C:\new"` is just that.

Join texts with `&`, not with `+`. With `Option Strict Off`, `+` may try to calculate.

Older code uses functions such as `Len(s)`, `Mid(s, 2, 3)`, `Left(s, 2)`, `InStr(s, "x")` and `Replace(s, "a", "b")`. They still work. Note one trap: these functions count from **1**, while the .NET methods count from 0.

### Format output

```vbnet
Option Strict On
Imports System
Imports System.Globalization

Module Program
    Sub Main()
        Dim point = CultureInfo.InvariantCulture
        Dim price = 1234.5D
        Dim day = #3/14/2026 9:05:00 AM#
        Console.WriteLine(price.ToString("N2", point))
        Console.WriteLine(price.ToString("0.00", point))
        Console.WriteLine(0.256.ToString("P0", point))
        Console.WriteLine(day.ToString("yyyy-MM-dd HH:mm", point))
        Console.WriteLine($"[{"tea",-6}][{42,5}][{7:D3}]")
        Console.WriteLine(day.AddDays(20).ToString("d MMM", point))
    End Sub
End Module
```

Output:
```text
1,234.50
1234.50
26 %
2026-03-14 09:05
[tea   ][   42][007]
3 Apr
```

Formats follow the language settings of the computer unless you name a culture. For files and other programs use `InvariantCulture`, so that a German computer does not write `1234,5`. For a person at the screen, the settings of the computer are right.

In a format, `MM` is the month and `mm` the minute. Mixing them up is a classic bug.

### Join many pieces

Joining text in a loop with `&=` copies the whole text each time. With thousands of pieces, use a `StringBuilder` from `System.Text`: `builder.AppendLine("...")`, and at the end `builder.ToString()`.

### Exercise

Turn `"larsen,MINA"` into `Mina Larsen`, and print the number of letters.

### Solution

```vbnet
Option Strict On
Imports System

Module Program
    Function Capital(word As String) As String
        Return word.Substring(0, 1).ToUpper() & word.Substring(1).ToLower()
    End Function

    Sub Main()
        Dim parts = "larsen,MINA".Split(","c)
        Dim name = Capital(parts(1)) & " " & Capital(parts(0))
        Console.WriteLine(name)
        Console.WriteLine(name.Length - 1)
    End Sub
End Module
```

Output:
```text
Mina Larsen
10
```

`Substring(1)` without a length goes to the end. The space is not a letter, so 1 is taken off.

### Key points

- `/` gives a fraction, `\` a whole number, and `Mod` the rest.
- Use `Decimal` for money and `&` to join text.
- An `Integer` overflow raises an error in Visual Basic.
- Array items use round brackets and start at 0, and old functions such as `Mid` start at 1.
- Give `InvariantCulture` when text goes to a file or another program.

### Questions

Question: What is the difference between / and \ in Visual Basic?
Answer: / is normal division and gives a fractional result, so 7 / 2 is 3.5. \ is integer division and drops the fraction, so 7 \ 2 is 3.

Question: Why should you join strings with & and not with +?
Answer: & always joins. + may add numbers when Option Strict is off and one side looks like a number, so the result depends on the data.

Question: What happens when an Integer calculation gets too large?
Answer: Visual Basic checks by default and raises an OverflowException. C# wraps around silently unless you ask for a check, which matters when code is moved between the languages.

Question: A program writes 3,5 to a file on one computer and 3.5 on another. Why?
Answer: ToString follows the culture settings of the computer. Pass CultureInfo.InvariantCulture when the text is for a file or another program, and also when you read it back.

## Decisions, loops and Nothing
A program chooses with `If` and `Select Case`, and repeats with `For` and `Do`.

```vbnet
Option Strict On
Imports System

Module Program
    Function Rate(points As Integer) As String
        Select Case points
            Case Is < 0, Is > 100
                Return "invalid"
            Case 100
                Return "perfect"
            Case 60 To 99
                Return "passed"
            Case Else
                Return "failed"
        End Select
    End Function

    Sub Main()
        For Each p In {100, 72, 15, 130}
            Console.Write(Rate(p) & " ")
        Next
        Console.WriteLine()
        Dim free = 12
        If free < 5 Then
            Console.WriteLine("critical")
        ElseIf free < 20 Then
            Console.WriteLine("low")
        Else
            Console.WriteLine("fine")
        End If
        Console.WriteLine(If(free > 10, "enough", "short"))
    End Sub
End Module
```

Output:
```text
perfect passed failed invalid 
low
enough
```

`Select Case` compares one value with several cases. A case can list values, use `To` for a range or `Is` for a comparison. Only the first case that fits runs, and no `break` is needed. `If(test, a, b)` is an expression that gives one of two values. The older function `IIf` looks the same but calculates **both** values, so `IIf(x Is Nothing, 0, x.Length)` fails. Use `If`.

### Loops

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        For i = 10 To 1 Step -4
            Console.Write(i & " ")
        Next
        Console.WriteLine()
        Dim n = 1
        Do While n < 50
            n *= 3
        Loop
        Console.WriteLine(n)
        For Each word In {"red", "", "blue", "end", "green"}
            If word = "" Then Continue For
            If word = "end" Then Exit For
            Console.WriteLine(word)
        Next
    End Sub
End Module
```

Output:
```text
10 6 2 
81
red
blue
```

`For i = 1 To 5` includes the 5. The loop calculates its end only once, before it starts. `Do While` tests first, `Do ... Loop While` runs the body at least once, and `Until` means "as long as not". `Continue For` goes to the next round, and `Exit For` leaves the loop.

### Nothing

`Nothing` means the **default value** of a type. For a class it is an empty reference, but for an `Integer` it is 0, and for a `Boolean` it is `False`.

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Dim name As String = Nothing
        If name IsNot Nothing AndAlso name.Length > 0 Then
            Console.WriteLine(name)
        Else
            Console.WriteLine("no name")
        End If
        Dim count As Integer = Nothing
        Console.WriteLine(count)
        Console.WriteLine(name = "")
        Dim limit As Integer? = Nothing
        Console.WriteLine(limit.HasValue & " " & If(limit, 50))
        Console.WriteLine(If(name?.Length, 0))
    End Sub
End Module
```

Output:
```text
no name
0
True
False 50
0
```

Test references with `Is Nothing` and `IsNot Nothing`. The operator `=` between texts treats `Nothing` and `""` as equal, which is why the third line is `True`. `String.IsNullOrWhiteSpace(name)` checks for missing, empty and blank text at once.

If a number can really be missing, declare it as `Integer?`, called a **nullable** type. `If(limit, 50)` with two arguments gives the first value if it exists, and otherwise the second. `name?.Length` gives `Nothing` in place of an error when `name` is empty.

> A test such as `limit = Nothing` is a trap. A comparison with a missing value gives a missing value, never `True`, so the `If` always takes the other branch. Write `limit Is Nothing` or `Not limit.HasValue`.

### AndAlso and OrElse

The operators `And` and `Or` always evaluate **both** sides. So `name IsNot Nothing And name.Length > 0` still reads `name.Length` and fails with a `NullReferenceException`. `AndAlso` and `OrElse` stop as soon as the answer is known. Use them in all conditions, and keep `And` and `Or` for working with bits.

### Exercise

Write a function `Grade(points As Integer?)`. It returns `"missing"` when there is no value, `"passed"` from 60 on and `"failed"` below. Test it with 60, 59 and no value.

### Solution

```vbnet
Option Strict On
Imports System

Module Program
    Function Grade(points As Integer?) As String
        If Not points.HasValue Then Return "missing"
        Return If(points.Value >= 60, "passed", "failed")
    End Function

    Sub Main()
        Console.WriteLine($"{Grade(60)} {Grade(59)} {Grade(Nothing)}")
    End Sub
End Module
```

Output:
```text
passed failed missing
```

A plain `Integer` would turn `Nothing` into 0, and a missing test would count as failed.

### Key points

- `Select Case` takes values, ranges with `To` and comparisons with `Is`.
- `If(a, b, c)` evaluates only what it needs, and `IIf` evaluates everything.
- `Nothing` is 0 for numbers and an empty reference for classes.
- Use `Integer?` when a number can be missing.
- Use `AndAlso` and `OrElse` in conditions.

### Questions

Question: Why can a condition written with And fail when a variable is Nothing, even if you test for that first?
Answer: And evaluates both sides every time, so the second part still uses the empty reference. AndAlso stops after the first part is false.

Question: What does Nothing mean for an Integer?
Answer: It is the default value, 0. An Integer can never be empty. Declare Integer? if you must tell "no value" from 0.

Question: What is the difference between If(a, b, c) and IIf(a, b, c)?
Answer: If is an operator that evaluates only the chosen value and keeps its type. IIf is an old function, so all arguments are evaluated before the call and the result is an Object.

Question: Is an empty string equal to Nothing in Visual Basic?
Answer: With the = operator, yes, because it treats Nothing like an empty string. With Is Nothing, no. Methods called on the variable also behave differently: "".Length is 0, and Nothing raises an error.

## Arrays, lists and dictionaries
Programs handle many values of one kind. An array has a fixed size, a `List` can grow, and a `Dictionary` finds values by a key.

### Arrays

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Dim sizes(2) As Integer
        sizes(0) = 40
        sizes(2) = 10
        Console.WriteLine(sizes.Length & " " & String.Join(",", sizes))
        ReDim Preserve sizes(3)
        sizes(3) = 25
        Array.Sort(sizes)
        Console.WriteLine(String.Join(",", sizes))
        Dim same = sizes
        same(0) = 99
        Console.WriteLine(sizes(0))
        Dim table(1, 2) As Integer
        table(1, 2) = 7
        Console.WriteLine(table.Length & " " & table.GetLength(1))
    End Sub
End Module
```

Output:
```text
3 40,0,10
0,10,25,40
99
6 3
```

Look at the first line. `Dim sizes(2)` makes **three** items, because the number is the highest index, not the size. In C# it would be the size, so this is a trap when code is translated. `ReDim Preserve` makes a new array and copies the old items. It is slow in a loop. `same = sizes` copies only the reference, so both names show one array. Use `sizes.Clone()` or `ToArray()` for a copy.

An index outside the array raises an `IndexOutOfRangeException`. The last index is `sizes.Length - 1`.

### List

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic

Module Program
    Sub Main()
        Dim names As New List(Of String) From {"Ravi", "Asha"}
        names.Add("Meera")
        names.Insert(0, "Omar")
        names.Remove("Ravi")
        Console.WriteLine($"{names.Count} {names(0)} {names.Contains("Asha")}")
        names.Sort()
        Console.WriteLine(String.Join(" ", names))
        For i = names.Count - 1 To 0 Step -1
            If names(i).StartsWith("A") Then names.RemoveAt(i)
        Next
        Console.WriteLine(String.Join(" ", names))
    End Sub
End Module
```

Output:
```text
3 Omar True
Asha Meera Omar
Meera Omar
```

`(Of String)` says what the list holds. This is a **generic** type: one class works for every item type, and the compiler checks what you add. `From { }` fills the list at once.

You must not add or remove items inside a `For Each` over the same list. .NET raises an `InvalidOperationException`. Go backwards with an index, as above, or write `names.RemoveAll(Function(n) n.StartsWith("A"))`.

### Dictionary

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Linq

Module Program
    Sub Main()
        Dim ports As New Dictionary(Of String, Integer) From {
            {"web", 443}, {"api", 8080}
        }
        ports("log") = 9000
        Dim port As Integer
        If Not ports.TryGetValue("ftp", port) Then Console.WriteLine("no ftp")
        For Each pair In ports.OrderBy(Function(p) p.Key)
            Console.WriteLine($"{pair.Key} {pair.Value}")
        Next

        Dim count As New Dictionary(Of String, Integer)
        For Each word In "red blue red".Split(" "c)
            Dim n As Integer
            count.TryGetValue(word, n)
            count(word) = n + 1
        Next
        Console.WriteLine($"red {count("red")}, blue {count("blue")}")
    End Sub
End Module
```

Output:
```text
no ftp
api 8080
log 9000
web 443
red 2, blue 1
```

`ports("log") = 9000` adds or replaces. `ports.Add` raises an error if the key exists. **Reading** a missing key with `ports("ftp")` raises a `KeyNotFoundException`, so use `TryGetValue`. When the key is missing, it sets the variable to 0, which is just what counting needs. A dictionary promises no order, so sort when the order can be seen.

Keys that are text compare with case. Create the dictionary with `New Dictionary(Of String, Integer)(StringComparer.OrdinalIgnoreCase)` to ignore it.

### Which collection?

| Need | Type |
|---|---|
| fixed number, by index | array |
| grows, keeps order | `List(Of T)` |
| find by key | `Dictionary(Of K, V)` |
| unique values, "is it there?" | `HashSet(Of T)` |
| first in, first out | `Queue(Of T)` |
| last in, first out | `Stack(Of T)` |

Old programs use `ArrayList`, `Hashtable` and `Collection`. They hold `Object`, so every read needs a conversion and mistakes appear late. Replace them with the generic types when you touch such code.

### Exercise

From the array `{"Pune:30", "Oslo:20", "Pune:5"}`, print each city with its total in alphabetical order.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic

Module Program
    Sub Main()
        Dim totals As New SortedDictionary(Of String, Integer)
        For Each line In {"Pune:30", "Oslo:20", "Pune:5"}
            Dim parts = line.Split(":"c)
            Dim old As Integer
            totals.TryGetValue(parts(0), old)
            totals(parts(0)) = old + CInt(parts(1))
        Next
        For Each pair In totals
            Console.WriteLine($"{pair.Key} {pair.Value}")
        Next
    End Sub
End Module
```

Output:
```text
Oslo 20
Pune 35
```

A `SortedDictionary` keeps its keys in order. `TryGetValue` sets `old` to 0 for a new city.

### Key points

- `Dim a(2)` has three items, because the number is the last index.
- An assignment of an array copies the reference, not the items.
- Use `List(Of T)` and `Dictionary(Of K, V)`, and not the old collections of `Object`.
- `TryGetValue` avoids an error for a missing key.
- Never change a list inside a `For Each` over it.

### Questions

Question: How many items does Dim a(5) As Integer have?
Answer: Six, with the indexes 0 to 5. The number in brackets is the highest index, unlike in C#, where it is the length.

Question: What is the difference between ArrayList and List(Of T)?
Answer: ArrayList stores Object, so anything can be added, values need a conversion and numbers are boxed, which costs time. List(Of T) is checked by the compiler and needs no conversions. Use ArrayList only where old code demands it.

Question: What happens if you remove an item inside For Each?
Answer: The next round raises an InvalidOperationException, because the collection was modified. Loop backwards by index, use RemoveAll, or collect the items first and remove them afterwards.

Question: How do you read from a dictionary when the key may be missing?
Answer: With TryGetValue, which returns False and does not raise an error. Checking ContainsKey and then reading also works, but it searches twice.
