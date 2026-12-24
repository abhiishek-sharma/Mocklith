---
title: Going further
level: intermediate
---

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

### Key points

- Throw passes on the same exception with its original stack trace.

### Questions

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

### Key points

- AddHandler makes the object that raises the event hold a reference to the form.

### Questions

Question: How can an event handler keep a closed form in memory?
Answer: AddHandler makes the object that raises the event hold a reference to the form. If that object lives longer, the form cannot be freed until RemoveHandler is called.
