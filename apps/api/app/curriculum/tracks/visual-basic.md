---
title: Visual Basic .NET
group: languages
summary: Maintain and extend business applications written in Visual Basic on .NET.
aliases: VB.NET, VBNET, Visual Basic
---

# Basic

## Option Strict and safe conversions
Visual Basic can convert types for you without a word. With `Option Strict Off`, `"42" + 1` gives 43 and `"42" & 1` gives "421". This looks helpful until text such as "4O" arrives and the program fails at run time. `Option Strict On` makes the compiler refuse conversions that can lose data, and calls on objects of unknown type. Turn it on for new projects. In old projects turn it on file by file, because each file can have its own line at the top. Convert text from users with `TryParse`, which returns `False` instead of raising an error.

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

Question: What does Option Strict On protect you from?
Answer: It makes the compiler refuse implicit conversions that can lose data and calls on objects of unknown type. Mistakes then show up when you build, not when a user enters unexpected text.

## Nothing, AndAlso and OrElse
`Nothing` means the default value of a type. For a class it is an empty reference, but for an `Integer` it is 0. Use `Is Nothing` and `IsNot Nothing` to test references. The operators `And` and `Or` always evaluate both sides. So `x IsNot Nothing And x.Length > 0` still reads `x.Length` and fails when `x` is `Nothing`. `AndAlso` and `OrElse` stop as soon as the answer is known. Use them in conditions, and keep `And` and `Or` for working with bits. If a number can really be missing, declare it as `Integer?`, because a plain `Integer` cannot be empty.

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
    End Sub
End Module
```

Output:
```text
no name
0
```

Question: Why can a condition written with And fail when a variable is Nothing, even if you test for that first?
Answer: And evaluates both sides every time, so the second part still uses the empty reference. AndAlso stops after the first part is false.

# Intermediate

## Exceptions and Using blocks
`Try`, `Catch` and `Finally` handle errors. Catch the specific type you can deal with, and let the others go up. Files, database connections and similar resources must be closed even when something fails. A `Using` block calls `Dispose` at the end, both on success and on an error. When you catch an error only to log it, write `Throw` on its own to pass it on. `Throw ex` starts a new stack trace and hides where the error began. Old code may use `On Error GoTo` or `On Error Resume Next`. The second one ignores failures, so replace it with real handling.

```vbnet
Option Strict On
Imports System

Class Connection
    Implements IDisposable

    Public Sub Dispose() Implements IDisposable.Dispose
        Console.WriteLine("closed")
    End Sub
End Class

Module Program
    Sub Main()
        Try
            Using link As New Connection()
                Throw New InvalidOperationException("query failed")
            End Using
        Catch ex As InvalidOperationException
            Console.WriteLine(ex.Message)
        End Try
    End Sub
End Module
```

Output:
```text
closed
query failed
```

Question: What is the difference between Throw and Throw ex inside a Catch block?
Answer: Throw passes on the same exception with its original stack trace. Throw ex resets the trace to the current line, so you lose the place where the error really started.

## Raising and handling events
Business screens in Visual Basic are built on events. A class declares an event with `Event`, and fires it with `RaiseEvent`, which is safe even when nobody listens. There are two ways to listen. A field declared `WithEvents` lets you attach a method with a `Handles` clause, which is what form designers write. `AddHandler` attaches one while the program runs, for objects you create in code. Each `AddHandler` makes the sender hold a reference to the listener. If a long-lived object keeps a closed form in its list, that form stays in memory, so call `RemoveHandler` when the form closes.

```vbnet
Option Strict On
Imports System

Class Stock
    Public Event Changed(count As Integer)

    Public Sub Update(count As Integer)
        RaiseEvent Changed(count)
    End Sub
End Class

Module Program
    Private Sub Show(count As Integer)
        Console.WriteLine("stock: " & count.ToString())
    End Sub

    Sub Main()
        Dim item As New Stock()
        AddHandler item.Changed, AddressOf Show
        item.Update(7)
        RemoveHandler item.Changed, AddressOf Show
        item.Update(3)
    End Sub
End Module
```

Output:
```text
stock: 7
```

Question: How can an event handler keep a closed form in memory?
Answer: AddHandler makes the object that raises the event hold a reference to the form. If that object lives longer, the form cannot be freed until RemoveHandler is called.

# Advanced

## Async, Await and frozen screens
An `Async` function can wait for slow work with `Await` and give its thread back meanwhile. In a desktop app this keeps the screen responsive. After `Await`, the code normally continues on the screen's thread, which waits in a queue for its turn. If you block that thread with `.Result` or `.Wait()`, the code after `Await` can never get in, and both sides wait forever. So use `Await` all the way up. Write `Async Function ... As Task`, and keep `Async Sub` for event handlers, because nobody can wait for a `Sub` or catch its errors. In library code, `ConfigureAwait(False)` avoids the need to return to the screen thread. The example blocks only because `Sub Main` in a console program cannot be `Async`, and there is no screen thread there.

```vbnet
Option Strict On
Imports System
Imports System.Threading.Tasks

Module Program
    Async Function LoadAsync() As Task(Of Integer)
        Await Task.Delay(10)
        Return 42
    End Function

    Sub Main()
        Dim value As Integer = LoadAsync().GetAwaiter().GetResult()
        Console.WriteLine(value)
    End Sub
End Module
```

Output:
```text
42
```

Question: Why can calling .Result on a task in a button click handler freeze the whole form?
Answer: .Result blocks the screen's thread until the task ends, but the task needs that same thread to run the code after its Await. Each waits for the other, so use Await in the handler.

## Moving an old application forward
Visual Basic is still supported on current .NET for libraries, console programs, Windows Forms and WPF, but the language itself changes little. Web Forms exists only on the older .NET Framework, so a web application needs a new design, not only a new build. One project holds one language, but a solution can mix them, because both compile to the same kind of assembly. That gives a safe path. Add tests around important behavior, move business rules out of forms into a class library, turn on `Option Strict`, and move one library at a time. New parts can be in C#. A full rewrite at once is the risky choice, because old screens contain rules nobody wrote down.

Question: How would you modernize a large Visual Basic application without rewriting it all at once?
Answer: Add tests around the important behavior, move business rules out of the forms into libraries, and turn on Option Strict. Then move one library at a time to current .NET, and write new parts in C# if the team wants, since a solution can mix both.
