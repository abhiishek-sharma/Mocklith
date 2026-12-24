---
title: Interview preparation
level: advanced
---

## Visual Basic puzzles and short answers
Interviews for Visual Basic jobs are practical. Teams look for somebody who can read old code, change it safely and explain what differs from C#. Expect short questions about types, `ByRef` and errors, a few lines whose output you must predict, and talk about maintenance.

### Answers to have ready

| Topic | The core |
|---|---|
| `Option Strict` | risky conversions and late binding do not compile |
| `Nothing` | default value of the type, 0 for numbers |
| `And`, `AndAlso` | both sides, or stop early |
| `ByVal`, `ByRef` | copy of the value, or the caller's variable |
| class, structure | shared through references, or copied |
| `Overrides`, `Shadows` | replaces, or only hides |
| `Throw`, `Throw ex` | keeps the trace, or starts a new one |
| `Using` | `Dispose` in every case |
| `Handles`, `AddHandler` | fixed when compiling, or at run time |
| LINQ query | a description, runs when it is read |

### Puzzle 1: variables in a loop

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic

Module Program
    Sub Main()
        For i = 1 To 3
            Dim n As Integer
            n += i
            Console.Write(n & " ")
        Next
        Console.WriteLine()

        Dim actions As New List(Of Action)
        For Each word In {"a", "b"}
            actions.Add(Sub() Console.Write(word & " "))
        Next
        For Each act In actions
            act()
        Next
        Console.WriteLine()
    End Sub
End Module
```

Output:
```text
1 3 6 
a b 
```

A variable that is declared in a loop **without** a value keeps the value of the last round. Write `Dim n As Integer = 0` to start fresh. This surprises everyone who comes from C#. The variable of `For Each` is new in each round, so each lambda remembers its own word. The variable of a `For i = ...` loop is shared, and lambdas would all see its last value.

### Puzzle 2: numbers

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Console.WriteLine($"{CInt(0.5)} {CInt(1.5)} {CInt(2.5)}")
        Console.WriteLine($"{7 \ 2} {-7 \ 2} {-7 Mod 3}")
        Console.WriteLine($"{Math.Round(2.345D, 2)} {Fix(-2.7)} {Int(-2.7)}")
        Try
            Dim big As Integer = Integer.MaxValue
            big += 1
        Catch ex As OverflowException
            Console.WriteLine("overflow")
        End Try
        Dim items(3) As String
        Console.WriteLine(items.Length)
    End Sub
End Module
```

Output:
```text
0 2 2
3 -3 -1
2.34 -2 -3
overflow
4
```

Halves go to the even digit, both in `CInt` and in `Math.Round`. `\` and `Fix` cut toward zero, and `Int` goes down. `Mod` keeps the sign of the left side. An `Integer` checks for overflow. The array has the indexes 0 to 3, so four items.

### Puzzle 3: who changes what?

```vbnet
Option Strict On
Imports System

Class Box
    Public Value As Integer
End Class

Module Program
    Sub Change(b As Box, n As Integer)
        b.Value = 5
        b = New Box With {.Value = 9}
        n = 7
    End Sub

    Sub Grow(ByRef n As Integer)
        n += 1
    End Sub

    Sub Main()
        Dim box1 As New Box With {.Value = 1}
        Dim n = 1
        Change(box1, n)
        Console.WriteLine($"{box1.Value} {n}")
        Grow(n)
        Grow((n))
        Console.WriteLine(n)
    End Sub
End Module
```

Output:
```text
5 1
2
```

`Change` gets copies: of a reference and of a number. The object is changed through the reference, and the new `Box` stays inside. `Grow((n))` has an extra pair of brackets. They make an expression, so a temporary copy is passed, and `n` does not change.

### Puzzle 4: Overrides and Shadows

```vbnet
Option Strict On
Imports System

Class Parent
    Public Overridable Function A() As String
        Return "parent A"
    End Function
    Public Function B() As String
        Return "parent B"
    End Function
End Class

Class Child
    Inherits Parent
    Public Overrides Function A() As String
        Return "child A"
    End Function
    Public Shadows Function B() As String
        Return "child B"
    End Function
End Class

Module Program
    Sub Main()
        Dim c As New Child()
        Dim p As Parent = c
        Console.WriteLine($"{p.A()}, {p.B()}, {c.B()}")
    End Sub
End Module
```

Output:
```text
child A, parent B, child B
```

For `A`, the type of the object decides. For `B`, the type of the variable decides.

### Puzzle 5: missing values

```vbnet
Option Strict On
Imports System

Module Program
    Function Test() As String
        Try
            Return "from Try"
        Finally
            Console.WriteLine("finally")
        End Try
    End Function

    Sub Main()
        Dim x As Integer? = Nothing
        If x = 5 Then
            Console.WriteLine("five")
        ElseIf Not (x = 5) Then
            Console.WriteLine("not five")
        Else
            Console.WriteLine("neither")
        End If
        Dim s As String = Nothing
        Console.WriteLine((s = "") & " " & (s Is Nothing) & " " & (s & "a"))
        Console.WriteLine(Test())
    End Sub
End Module
```

Output:
```text
neither
True True a
finally
from Try
```

A comparison with a missing number is itself missing, and `If` treats that as false in both tests. Joining `Nothing` with `&` gives the other text. `Finally` runs before the function really returns.

### Reading old code aloud

Interviewers often show 20 lines of old code. Go in this order: say what it is meant to do, then what can fail (conversion, `Nothing`, a missing file, no rows), then what happens to connections and files on an error, and last what you would change first. Start with changes that make failures visible, not with style.

### Exercise

What does this print, and why? `Dim a = {1, 2, 3}`, `Dim q = a.Select(Function(n) n * 10)`, `a(0) = 5`, then the sum of `q`. Check your answer.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.Linq

Module Program
    Sub Main()
        Dim a = {1, 2, 3}
        Dim q = a.Select(Function(n) n * 10)
        Dim fixedList = q.ToList()
        a(0) = 5
        Console.WriteLine(q.Sum() & " " & fixedList.Sum())
    End Sub
End Module
```

Output:
```text
100 60
```

`q` is only a description, and it runs inside `Sum`, after the change. `ToList` ran it before the change.

### Key points

- Give a start value to variables that you declare in a loop.
- `CInt` and `Math.Round` round halves to even, `\` and `Fix` cut, and `Int` goes down.
- Extra brackets around a `ByRef` argument pass a copy.
- Test a nullable number with `HasValue` before you compare.
- Explain the reason for each result, not only the result.

### Questions

Question: What are the most important differences between Visual Basic and C#?
Answer: Both use .NET and have almost the same abilities. Visual Basic can turn strict typing off, checks integer overflow by default, writes the last index in array declarations, treats Nothing as a default value and an empty string as equal to it, ignores case in names, and has XML literals and Handles. C# gets the new language features.

Question: Why does a variable declared inside a loop keep its old value?
Answer: Its scope is the block, but its lifetime is the whole procedure, and a declaration without a value does not reset it. Give it a value in the declaration.

Question: What is boxing?
Answer: A value type such as Integer is put into an object on the heap when it is stored as Object, for example in an ArrayList. Reading it back needs a conversion. It costs time and memory, and generic collections avoid it.

Question: How does .NET free memory, and why do you still need Using?
Answer: The garbage collector frees objects that nobody can reach, at a time that it chooses. Files and connections must be closed at once and not at some later time, so Dispose is called by a Using block.

## Visual Basic scenarios with full answers
In these questions, the interviewer wants to hear your order of work and your care for a running business. Say what you check first, what you change, and how you know that nothing broke.

### Task 1: find customers with gaps

"Orders have a customer and a month. Print customers who ordered in month 1 but not in month 2."

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Linq

Module Program
    Sub Main()
        Dim orders = {"Mina;1", "Omar;1", "Mina;2", "Lena;2", "Omar;1", "Asha;1"}
        Dim january As New HashSet(Of String)
        Dim february As New HashSet(Of String)
        For Each line In orders
            Dim parts = line.Split(";"c)
            If parts(1) = "1" Then january.Add(parts(0))
            If parts(1) = "2" Then february.Add(parts(0))
        Next
        january.ExceptWith(february)
        Console.WriteLine(String.Join(", ", january.OrderBy(Function(n) n)))
    End Sub
End Module
```

Output:
```text
Asha, Omar
```

A set removes repeated names by itself and finds a name in one step. Say what you would ask: is the case of names reliable, or is there a customer number? If the orders are in a database, one SQL query with `NOT EXISTS` is better than loading all rows.

### Task 2: sum per month from dates

```vbnet
Option Strict On
Imports System
Imports System.Globalization
Imports System.Linq

Module Program
    Sub Main()
        Dim rows = {"2026-01-30;40", "2026-02-01;5", "2026-01-02;10"}
        Dim point = CultureInfo.InvariantCulture
        Dim months = rows.Select(Function(r) r.Split(";"c)).
            GroupBy(Function(p) Date.ParseExact(p(0), "yyyy-MM-dd", point).Month).
            OrderBy(Function(g) g.Key)
        For Each m In months
            Dim sum = m.Sum(Function(p) Decimal.Parse(p(1), point))
            Console.WriteLine($"month {m.Key}: {sum}")
        Next
    End Sub
End Module
```

Output:
```text
month 1: 50
month 2: 5
```

`ParseExact` with a fixed format gives the same result on every computer. A good candidate adds: with data from several years, group by year and month, or January 2025 and 2026 fall together.

### Scenario 1: the window freezes for ten seconds

First find out what it waits for. Pause the program in the debugger during the freeze, and look at the call stack of the main thread. Usually it is a database call in a click handler. Look at the query too: maybe an index is missing, and one second would be fine. Then make the handler `Async`, use the `Async` methods of the data class, disable the button and show progress. Check that nobody up the chain uses `.Result`. If it is a calculation, use `Await Task.Run`. Test what happens when the user closes the window while the data is loading.

### Scenario 2: totals differ by one cent

"The new report shows 104.13, and the old one 104.12."

Compare how each one rounds. One may round every line and the other only the sum. One may use `Double`, and the other `Decimal`. `CInt` and `Math.Round` take halves to the even digit, while SQL Server and Excel round them away from zero. Build a small table with the lines of one invoice that differs, and calculate it both ways. Then ask the accounting team which rule is the right one, write it in **one** function, and test it with exactly these values. The technical part is easy. The decision is not yours.

### Scenario 3: a form with 3,000 lines

"It works, but every change breaks something."

Do not split it at random. Take the next change that is needed, and use it as the reason to clean one corner. Find the rule that must change, copy real cases with their results into tests, and move this rule into a class in a library. The handler then calls it. Repeat this with every change. After some months the busiest parts are clean, and the quiet ones were never touched, which is right. Also turn on `Option Strict` in the new files from the first day.

### Scenario 4: should we move to C#?

A balanced answer: Visual Basic is supported and will keep working, so there is no emergency. Reasons to move are hiring, new language features, and libraries or templates that exist only for C#. Reasons against a big move are cost, risk and no visible gain for users. A mixed way is usually best: new projects in C#, old libraries stay, and a part is translated when it needs large changes anyway. Name the traps of translation: array sizes, `CInt`, overflow, `Nothing` and empty strings, `And`, optional parameters and `Handles`.

### Scenario 5: "it works on my computer"

Compare the two computers step by step: the version of .NET, the language settings (dates and decimal signs), missing files next to the program, rights on folders, and the connection string. Look at the log, not at the message box alone. If there is no log, adding one is the first improvement. Many such cases end at `CDate("03/04/2026")`, which is March on one computer and April on another.

### Exercise

You see this in a review. Name the problems in the order of their weight, and write a better version: `Try : File.Delete(path) : Catch : End Try`, followed by `MsgBox("Deleted")`.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.IO

Module Program
    Function TryDelete(path As String) As String
        Try
            If Not File.Exists(path) Then Return "file not found"
            File.Delete(path)
            Return "deleted"
        Catch ex As IOException
            Return "the file is in use"
        Catch ex As UnauthorizedAccessException
            Return "no right to delete the file"
        End Try
    End Function

    Sub Main()
        Console.WriteLine(TryDelete("no-such-file.tmp"))
    End Sub
End Module
```

Output:
```text
file not found
```

The worst problem is the message: it says "Deleted" even when nothing was deleted. The empty `Catch` hides every error, also those that have nothing to do with the file. `File.Delete` does not complain about a missing file, so the function checks for that. The caller shows the result, so the function can also run in a service without a screen.

### Key points

- Ask about data and rules before you write code.
- Use a set for "in this but not in that", and a fixed format for dates.
- For a frozen window, find the wait first, then use `Await`.
- For cents that differ, find the rounding rule, and let the business decide.
- Improve old code along the changes that are needed anyway.

### Questions

Question: You join a team with a large Visual Basic application and no documentation. What do you do in the first weeks?
Answer: Get it to build and run on a clean computer, and use it like a user. Ask who relies on which parts. Trace one important process from the screen to the database, and write down what I learn. Fix a few small bugs to learn the way to a release, and add logging and first tests before I propose larger changes.

Question: How do you make sure that a refactoring did not change the results?
Answer: Record outputs for real inputs before the change and compare them after it, automatically. Change the structure and the behavior in separate steps. Release small parts, so that a problem can be traced to one change.

Question: When is it right to leave ugly code alone?
Answer: When it works, nobody needs to change it, and no safety or data problem is in it. Every change has a risk and a cost. I note it down and clean it when a real change comes to that place.

Question: How do you explain to a manager why tests are worth the time?
Answer: With their own numbers: how many hours went into bugs that came back after a release, and what a wrong invoice costs. Tests for the few most important calculations take days and protect every later change. I would not promise tests for everything.
