---
title: In depth
level: advanced
---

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

### Key points

- .Result blocks the screen's thread until the task ends, but the task needs that same thread to run the code after its Await.

### Questions

Question: Why can calling .Result on a task in a button click handler freeze the whole form?
Answer: .Result blocks the screen's thread until the task ends, but the task needs that same thread to run the code after its Await. Each waits for the other, so use Await in the handler.

## Moving an old application forward
Visual Basic is still supported on current .NET for libraries, console programs, Windows Forms and WPF, but the language itself changes little. Web Forms exists only on the older .NET Framework, so a web application needs a new design, not only a new build. One project holds one language, but a solution can mix them, because both compile to the same kind of assembly. That gives a safe path. Add tests around important behavior, move business rules out of forms into a class library, turn on `Option Strict`, and move one library at a time. New parts can be in C#. A full rewrite at once is the risky choice, because old screens contain rules nobody wrote down.

### Key points

- Add tests around the important behavior, move business rules out of the forms into libraries, and turn on Option Strict.

### Questions

Question: How would you modernize a large Visual Basic application without rewriting it all at once?
Answer: Add tests around the important behavior, move business rules out of the forms into libraries, and turn on Option Strict. Then move one library at a time to current .NET, and write new parts in C# if the team wants, since a solution can mix both.
