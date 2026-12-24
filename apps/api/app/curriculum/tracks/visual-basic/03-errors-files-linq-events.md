---
title: Errors, files, queries and events
level: intermediate
---

## Exceptions and Using blocks
Files are missing, networks fail, and users type strange things. .NET reports such problems as **exceptions**. An exception stops the normal flow and goes up from call to call until somebody handles it. If nobody does, the program ends.

```vbnet
Option Strict On
Imports System

Module Program
    Function ReadPort(text As String) As Integer
        Try
            Dim port = Integer.Parse(text)
            If port < 1 OrElse port > 65535 Then
                Throw New ArgumentException($"port {port} is out of range")
            End If
            Return port
        Catch ex As FormatException
            Throw New ArgumentException($"'{text}' is not a number", ex)
        Finally
            Console.WriteLine($"checked {text}")
        End Try
    End Function

    Sub Main()
        For Each entry In {"80", "70000", "abc"}
            Try
                Console.WriteLine(ReadPort(entry))
            Catch ex As ArgumentException
                Console.WriteLine(ex.Message)
            End Try
        Next
    End Sub
End Module
```

Output:
```text
checked 80
80
checked 70000
port 70000 is out of range
checked abc
'abc' is not a number
```

`Try` holds the code that may fail. `Catch` names the type that it handles. The first `Catch` that fits is used, so put special types before general ones. `Finally` runs in every case. When you throw a new exception, pass the old one as the second argument. It becomes the `InnerException`, and the log then shows where the problem began.

A `Catch` can have a condition, called a filter: `Catch ex As IOException When attempts < 3`. If the filter is false, the exception goes on as if the `Catch` were not there.

### Rules for handling

- Catch only what you can do something about: ask again, use a default, tell the user.
- Let the rest go up to one place at the top that logs it and shows a clear message.
- Never leave a `Catch` empty. A hidden error comes back later as wrong data.
- Do not use exceptions for normal cases. `TryParse` is better than catching a `FormatException`.

### Throw and Throw ex

When you catch an error only to log it, write `Throw` alone to pass it on. `Throw ex` starts a **new** stack trace and hides where the error began. This is a popular interview question, and a common mistake in old code.

### Close things with Using

Files, database connections and similar resources must be closed even when something fails. Such classes have the method `Dispose`. A `Using` block calls it at the end, both on success and on an error.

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

"closed" comes first: the block is left, and only then does the `Catch` run. If a class of yours holds something that must be disposed, let it implement `IDisposable` too.

### The old way: On Error

Code that came from Visual Basic 6 may contain `On Error GoTo Handler` or `On Error Resume Next`. The second one means "ignore every error and go on with the next line".

```vbnet
Option Strict On
Imports System

Module Program
    Function OldPrice(text As String) As Decimal
        On Error Resume Next
        Dim price As Decimal = 100D
        price = Decimal.Parse(text)
        Return price * 2
    End Function

    Sub Main()
        Console.WriteLine(OldPrice("5"))
        Console.WriteLine(OldPrice("five"))
    End Sub
End Module
```

Output:
```text
10
200
```

The second result is a price that nobody entered. Replace such code with `Try` around the smallest part that can fail, one procedure at a time. A procedure cannot contain both `On Error` and `Try`.

### Your own exception

Write your own type when a caller must treat this case differently.

```vbnet
Public Class StockException
    Inherits Exception
    Public ReadOnly Property Missing As Integer

    Public Sub New(item As String, missing As Integer)
        MyBase.New($"{item}: {missing} missing")
        Me.Missing = missing
    End Sub
End Class
```

### Exercise

Write `Retry(times, action)`, where `action` is a `Func(Of Integer, String)` that gets the number of the try. It catches `TimeoutException`, prints it and tries again. The last failure goes to the caller. Use a filter.

### Solution

```vbnet
Option Strict On
Imports System

Module Program
    Function Retry(times As Integer, action As Func(Of Integer, String)) As String
        Dim attempt = 1
        Do
            Try
                Return action(attempt)
            Catch ex As TimeoutException When attempt < times
                Console.WriteLine($"try {attempt}: {ex.Message}")
            End Try
            attempt += 1
        Loop
    End Function

    Function Load(attempt As Integer) As String
        If attempt < 3 Then Throw New TimeoutException("too slow")
        Return "loaded"
    End Function

    Sub Main()
        Console.WriteLine(Retry(3, AddressOf Load))
    End Sub
End Module
```

Output:
```text
try 1: too slow
try 2: too slow
loaded
```

At the last try the filter is false, so the exception leaves the function with its original stack trace. `AddressOf` passes a procedure as a value, as the lesson on LINQ explains.

### Key points

- Catch special types first, and only what you can handle.
- `Throw` keeps the stack trace, and `Throw ex` starts a new one.
- `Using` closes a resource in every case.
- `On Error Resume Next` hides failures, so replace it.
- Add the old exception as the inner one when you throw a new type.

### Questions

Question: What is the difference between Throw and Throw ex inside a Catch block?
Answer: Throw passes on the same exception with its original stack trace. Throw ex resets the trace to the current line, so you lose the place where the error really started.

Question: What does a Using block do?
Answer: It calls Dispose on the object when the block ends, no matter whether it ended normally, with Return or with an exception. It is the short form of Try and Finally.

Question: Why is On Error Resume Next dangerous?
Answer: After an error the program goes on with the next line, so variables keep old values and wrong data is saved without any message. Replace it with Try around the statement that may fail, and handle only the expected exception.

Question: What is an exception filter?
Answer: It is a condition after When in a Catch line. The Catch is used only if the condition is true, and otherwise the exception goes on untouched, which keeps the full stack trace for logging.

## Files, folders, JSON and XML
Business programs read exports, write reports and exchange data with other systems. The classes for files are in `System.IO`.

### Text files

```vbnet
Option Strict On
Imports System
Imports System.IO
Imports System.Linq

Module Program
    Sub Main()
        Dim folder = Directory.CreateTempSubdirectory("vb-demo").FullName
        Dim file1 = Path.Combine(folder, "orders.txt")
        File.WriteAllLines(file1, {"pen;3", "cup;x", "tea;5"})
        File.AppendAllText(file1, "hat;1" & Environment.NewLine)

        Dim total = 0
        Dim lineNumber = 0
        For Each line In File.ReadLines(file1)
            lineNumber += 1
            Dim parts = line.Split(";"c)
            Dim quantity As Integer
            If parts.Length = 2 AndAlso Integer.TryParse(parts(1), quantity) Then
                total += quantity
            Else
                Console.WriteLine($"line {lineNumber} is bad: {line}")
            End If
        Next
        Console.WriteLine(total)
        Console.WriteLine(Path.GetFileNameWithoutExtension(file1))
        Console.WriteLine(Directory.GetFiles(folder, "*.txt").Count())
        Directory.Delete(folder, recursive:=True)
        Console.WriteLine(File.Exists(file1))
    End Sub
End Module
```

Output:
```text
line 2 is bad: cup;x
9
orders
1
False
```

`File.ReadLines` gives one line at a time, so a very large file is no problem. `File.ReadAllLines` and `File.ReadAllText` load everything. `Path.Combine` puts the right separator between the parts, and you should never join paths with `&`. Report the number of a bad line, because a user can then find it.

For writing many lines, use a `StreamWriter`:

```vbnet
Using writer As New StreamWriter(path, append:=False, Encoding.UTF8)
    For Each order In orders
        writer.WriteLine($"{order.Id};{order.Total}")
    Next
End Using
```

The `Using` block closes the file, which also writes the last part from memory to the disk. Programs that forget this lose the end of the file. Name the encoding when other systems read the file. Old files are often in Windows-1252, and then letters such as `ä` look broken when they are read as UTF-8.

Visual Basic also has the `My` helpers, such as `My.Computer.FileSystem` in Windows programs, and `Microsoft.VisualBasic.FileIO.TextFieldParser`, which reads CSV files with quoted fields. For real CSV files, do not split by hand, because a field may contain the separator.

### JSON

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Text.Json

Public Class Server
    Public Property Name As String
    Public Property Ports As List(Of Integer)
End Class

Module Program
    Sub Main()
        Dim web As New Server With {
            .Name = "web", .Ports = New List(Of Integer) From {80, 443}}
        Console.WriteLine(JsonSerializer.Serialize(web))

        Dim text = "{""name"":""api"",""ports"":[8080]}"
        Dim options As New JsonSerializerOptions With {
            .PropertyNameCaseInsensitive = True}
        Dim api = JsonSerializer.Deserialize(Of Server)(text, options)
        Console.WriteLine($"{api.Name} {api.Ports(0)}")
    End Sub
End Module
```

Output:
```text
{"Name":"web","Ports":[80,443]}
api 8080
```

The serializer works with public **properties**, not with fields. Names must match exactly unless you set the option. A property that is missing in the text stays `Nothing` or 0, so check the object before you use it. Bad JSON raises a `JsonException`.

### XML in the language

Visual Basic has something that C# does not: **XML literals**. You write XML in the code, and `<%= %>` puts a value in.

```vbnet
Option Strict On
Imports System
Imports System.Linq
Imports System.Xml.Linq

Module Program
    Sub Main()
        Dim items = {New With {.Name = "pen", .Qty = 3},
                     New With {.Name = "cup & bowl", .Qty = 1}}
        Dim doc = <order city="Oslo">
                      <%= From i In items
                          Select <item qty=<%= i.Qty %>><%= i.Name %></item> %>
                  </order>
        Console.WriteLine(doc)
        Console.WriteLine(doc.@city & " " & doc.<item>.Count())
        Console.WriteLine(doc.<item>(1).Value)
        Dim sum = doc.<item>.Sum(Function(x) CInt(x.@qty))
        Console.WriteLine(sum)
    End Sub
End Module
```

Output:
```text
<order city="Oslo">
  <item qty="3">pen</item>
  <item qty="1">cup &amp; bowl</item>
</order>
Oslo 2
cup & bowl
4
```

The values are escaped for you: `&` became `&amp;`. To read, `doc.@city` gives an attribute, `doc.<item>` the child elements and `doc...<item>` elements at any depth. This is very pleasant for reports and for older interfaces that use XML. Load a file with `XDocument.Load(path)`.

### Settings

A modern program reads `appsettings.json` with the package Microsoft.Extensions.Configuration, or environment variables with `Environment.GetEnvironmentVariable("SHOP_DB")`. Older programs use `App.config` and `My.Settings`. Passwords do not belong into any of these files in version control.

### Exercise

Read this XML and print the names of items with a price above 5: `<shop><item price="4">pen</item><item price="9">lamp</item><item price="12">bag</item></shop>`.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.Linq
Imports System.Xml.Linq

Module Program
    Sub Main()
        Dim shop = XElement.Parse(
            "<shop><item price=""4"">pen</item><item price=""9"">lamp</item>" &
            "<item price=""12"">bag</item></shop>")
        For Each item In shop.<item>.Where(Function(i) CInt(i.@price) > 5)
            Console.WriteLine(item.Value)
        Next
    End Sub
End Module
```

Output:
```text
lamp
bag
```

An attribute is text, so it is converted before the comparison. As texts, `"12" > "5"` would be false.

### Key points

- `File.ReadLines` reads line by line, and `ReadAllText` loads all.
- `Path.Combine` builds paths, and a `Using` block closes a writer.
- JSON uses properties, and names must match or be set to ignore case.
- XML literals write XML in the code and escape values.
- Name the encoding when files travel between systems.

### Questions

Question: A report file sometimes misses its last lines. What do you suspect?
Answer: The StreamWriter was not closed, so the last part stayed in its buffer when the program ended or failed. Put it into a Using block.

Question: What are XML literals?
Answer: A feature of Visual Basic where XML is written directly in the code and becomes an XElement or XDocument. Values are inserted with <%= %> and are escaped, and elements and attributes can be read with .<name> and .@name.

Question: Deserialized objects have only empty values. What do you check?
Answer: The names and their case, because the match is exact by default, and whether the class uses properties and not fields. Set PropertyNameCaseInsensitive or name the property with an attribute.

Question: How do you process a CSV file of 3 GB?
Answer: Read it line by line with File.ReadLines or TextFieldParser, handle each row, and keep only totals. Loading it with ReadAllLines would need memory for the whole file.

## Lambdas and LINQ
Much code loops over a list, keeps some items, changes them and adds them up. **LINQ** does this with short methods that work on every collection.

### Procedures as values

A **delegate** is a type for a procedure, so a procedure can be stored and passed. `Func(Of Integer, Boolean)` is a function that takes an `Integer` and returns a `Boolean`. `Action(Of String)` returns nothing. You create the value with `AddressOf` and a name, or with a **lambda**, a small function without a name.

```vbnet
Option Strict On
Imports System

Module Program
    Function IsEven(n As Integer) As Boolean
        Return n Mod 2 = 0
    End Function

    Function CountIf(values As Integer(),
                     test As Func(Of Integer, Boolean)) As Integer
        Dim count = 0
        For Each v In values
            If test(v) Then count += 1
        Next
        Return count
    End Function

    Sub Main()
        Dim values = {4, 7, 10, 3}
        Console.WriteLine(CountIf(values, AddressOf IsEven))
        Dim limit = 5
        Console.WriteLine(CountIf(values, Function(n) n > limit))
        Dim report As Action(Of String) = Sub(text) Console.WriteLine("> " & text)
        report("done")
    End Sub
End Module
```

Output:
```text
2
2
> done
```

`Function(n) n > limit` can use `limit` from the code around it. A lambda with several lines ends with `End Function`.

### LINQ methods

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Linq

Public Class Order
    Public Property City As String
    Public Property Total As Decimal
End Class

Module Program
    Sub Main()
        Dim orders As New List(Of Order) From {
            New Order With {.City = "Pune", .Total = 30},
            New Order With {.City = "Oslo", .Total = 50},
            New Order With {.City = "Pune", .Total = 20}
        }
        Dim big = orders.Where(Function(o) o.Total >= 30).Select(Function(o) o.City)
        Console.WriteLine(String.Join(" ", big))
        Console.WriteLine(orders.Sum(Function(o) o.Total))
        Console.WriteLine(orders.Any(Function(o) o.City = "Rome"))
        Dim first = orders.FirstOrDefault(Function(o) o.Total > 100)
        Console.WriteLine(first Is Nothing)
        For Each g In orders.GroupBy(Function(o) o.City).OrderBy(Function(x) x.Key)
            Console.WriteLine($"{g.Key} {g.Count()} {g.Max(Function(o) o.Total)}")
        Next
    End Sub
End Module
```

Output:
```text
Pune Oslo
100
False
True
Oslo 1 50
Pune 2 30
```

| Method | Result |
|---|---|
| `Where`, `Select` | keep, transform |
| `OrderBy`, `ThenBy`, `OrderByDescending` | order, with a second rule |
| `First`, `FirstOrDefault`, `Single` | one item, or an error, or `Nothing` |
| `Any`, `All`, `Count` | tests and numbers |
| `Sum`, `Average`, `Min`, `Max` | totals |
| `GroupBy`, `Distinct`, `Take`, `Skip` | groups, unique items, parts |
| `ToList`, `ToArray`, `ToDictionary` | run now, and store the result |

`First` raises an error when nothing fits, and `Single` also when more than one fits. Use `Single` for an id that must be unique.

### Query syntax

Visual Basic has a readable form with keywords, richer than the one of C#.

```vbnet
Option Strict On
Imports System
Imports System.Linq

Module Program
    Sub Main()
        Dim sales = {New With {.City = "Pune", .Total = 30},
                     New With {.City = "Oslo", .Total = 50},
                     New With {.City = "Pune", .Total = 45}}
        Dim report = From s In sales
                     Where s.Total > 10
                     Group By s.City Into Sum(s.Total), Count()
                     Order By Sum Descending
                     Select City, Sum, Count
        For Each row In report
            Console.WriteLine($"{row.City}: {row.Count} orders, {row.Sum}")
        Next
    End Sub
End Module
```

Output:
```text
Pune: 2 orders, 75
Oslo: 1 orders, 50
```

`New With { .City = ... }` creates an object of an **anonymous type**, a class without a name for a short use. The query names its columns by itself.

### When does a query run?

A query is only a **description**. It runs when you loop over it or call `ToList`, `Count` or `Sum`, and it runs again each time.

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Linq

Module Program
    Sub Main()
        Dim numbers As New List(Of Integer) From {1, 2, 3}
        Dim query = numbers.Where(Function(n) n > 1)
        Dim stored = query.ToList()
        numbers.Add(4)
        Console.WriteLine(query.Count() & " " & stored.Count)
    End Sub
End Module
```

Output:
```text
3 2
```

This is **deferred execution**. The query sees the new item, and the stored list does not. If the source is a database, each run sends the query again. Call `ToList` when you use the result more than once.

### Exercise

From `{"web 200", "api 500", "web 500", "db 200", "api 500"}`, print the services with errors (500) and their number, the most errors first.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.Linq

Module Program
    Sub Main()
        Dim lines = {"web 200", "api 500", "web 500", "db 200", "api 500"}
        Dim rows = lines.Select(Function(l) l.Split(" "c)).
            Where(Function(p) p(1) = "500").
            GroupBy(Function(p) p(0)).
            OrderByDescending(Function(g) g.Count())
        For Each g In rows
            Console.WriteLine($"{g.Key} {g.Count()}")
        Next
    End Sub
End Module
```

Output:
```text
api 2
web 1
```

A chain may continue on the next line after a dot. Each step does one thing, so you can read the chain like the task.

### Key points

- A delegate holds a procedure, and a lambda writes one in place.
- `Where`, `Select`, `GroupBy` and `Sum` replace most loops over lists.
- A query runs when its result is needed, and again each time.
- `ToList` runs it now and stores the result.
- `FirstOrDefault` gives `Nothing` when nothing fits, and `First` raises an error.

### Questions

Question: What is deferred execution?
Answer: A LINQ query is not run when it is written, but when its items are read. Changes to the source before that are seen, and each reading runs the query again. ToList or ToArray runs it once and stores the items.

Question: What is the difference between First, FirstOrDefault and Single?
Answer: First raises an exception if nothing fits. FirstOrDefault returns Nothing or the default value. Single raises an exception if there is not exactly one match, so it also checks that the item is unique.

Question: What is a delegate?
Answer: A type-safe reference to a procedure. It has a fixed list of parameters and a return type, and methods with that form can be stored in it, passed on and called later. Func and Action are ready-made ones, and events are built on delegates.

Question: Why did a page with LINQ send the same database query three times?
Answer: The query object was used three times, for example for Count, for a loop and for a total. Each use runs it. Load it once with ToList and work with the list.

## Events and Windows Forms
A business screen waits. The user clicks a button, types in a field or closes a window, and the program reacts. Such messages are **events**.

### Raise and handle

A class declares an event with `Event` and fires it with `RaiseEvent`, which is safe even when nobody listens. Others attach a procedure to it.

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

`Stock` does not know who listens. That is the point: a screen, a log and a test can all listen, and the class stays the same.

There are two ways to listen. `AddHandler` attaches a procedure while the program runs. The other way is a field declared `WithEvents` and a procedure with `Handles`:

```vbnet
Option Strict On
Imports System

Class Door
    Public Event Opened As EventHandler
    Public Sub Open()
        RaiseEvent Opened(Me, EventArgs.Empty)
    End Sub
End Class

Class House
    Private WithEvents Front As New Door()

    Private Sub FrontOpened(sender As Object, e As EventArgs) Handles Front.Opened
        Console.WriteLine($"light on, sender is {sender.GetType().Name}")
    End Sub

    Public Sub Enter()
        Front.Open()
    End Sub
End Class

Module Program
    Sub Main()
        Dim house As New House()
        house.Enter()
    End Sub
End Module
```

Output:
```text
light on, sender is Door
```

The form with `sender` and `EventArgs` is the usual pattern in .NET. `sender` is the object that raised the event, and `e` carries details.

### A form

**Windows Forms** is the library for classic desktop windows. It runs on Windows only. The designer writes the code that creates the controls, and you write the handlers.

```vbnet
Public Class OrderForm
    Private ReadOnly _store As IOrderStore

    Public Sub New(store As IOrderStore)
        InitializeComponent()
        _store = store
    End Sub

    Private Sub SaveButton_Click(sender As Object, e As EventArgs) _
        Handles SaveButton.Click

        Dim quantity As Integer
        If Not Integer.TryParse(QuantityBox.Text, quantity) Then
            ErrorProvider1.SetError(QuantityBox, "Please enter a number")
            Return
        End If
        ErrorProvider1.Clear()
        _store.Save(NameBox.Text, quantity)
        DialogResult = DialogResult.OK
    End Sub
End Class
```

Read the handler as a pattern: check the input, show the problem at the field, call another class for the work. `InitializeComponent` is the designer's code in the second file, `OrderForm.Designer.vb`. Do not edit that file by hand. The underscore at the end of a line continues the statement.

### Keep rules out of the form

In many old programs, the price calculation stands in the click handler, with SQL next to it. Nobody can test it without clicking, and a second screen gets a copy. Move rules into classes that know nothing of controls. The form then only reads fields, calls a method and shows the result.

| In the form | In a class library |
|---|---|
| read and show values | calculate prices |
| enable and disable buttons | decide if an order is allowed |
| show messages | load and save data |

### Memory and the screen's thread

Each `AddHandler` makes the **sender** hold a reference to the listener. If an object that lives long, such as a shared price service, keeps a closed form in its list, that form stays in memory and still reacts. Call `RemoveHandler` when the form closes, for example in `FormClosed`. Events between a form and its own controls need no care, because they go away together.

Only the thread that created the controls may touch them. A handler that does slow work freezes the window, because this thread is busy. The answer is `Async` and `Await`, the next lesson.

### Exercise

Write a class `Counter` with the method `Add` and an event `LimitReached` that is raised when the count reaches 3. Attach a lambda that prints `full`. Call `Add` four times.

### Solution

```vbnet
Option Strict On
Imports System

Class Counter
    Private _count As Integer
    Public Event LimitReached As EventHandler

    Public Sub Add()
        _count += 1
        If _count = 3 Then RaiseEvent LimitReached(Me, EventArgs.Empty)
    End Sub
End Class

Module Program
    Sub Main()
        Dim counter As New Counter()
        AddHandler counter.LimitReached, Sub(sender, e) Console.WriteLine("full")
        For i = 1 To 4
            counter.Add()
        Next
        Console.WriteLine("end")
    End Sub
End Module
```

Output:
```text
full
end
```

The test `= 3` and not `>= 3` raises the event only once. A lambda cannot be removed with `RemoveHandler` unless you keep it in a variable.

### Key points

- `Event` declares, `RaiseEvent` fires, and `AddHandler` or `Handles` listens.
- The sender holds a reference to each listener, so remove handlers from long-lived objects.
- A click handler checks input and calls a class that holds the rules.
- Only the screen's own thread may change controls.

### Questions

Question: How can an event handler keep a closed form in memory?
Answer: AddHandler makes the object that raises the event hold a reference to the form. If that object lives longer, the form cannot be freed until RemoveHandler is called.

Question: What is the difference between Handles and AddHandler?
Answer: Handles connects a procedure at compile time to an event of a WithEvents field, which is what the designer uses. AddHandler connects at run time and works for any object, also for controls created in code, and RemoveHandler undoes it.

Question: What does RaiseEvent do when nobody listens?
Answer: Nothing. Visual Basic checks this for you. In C# you must check for null or use the ?.Invoke form.

Question: Why should business rules not be in a form?
Answer: They cannot be tested without the screen, they get copied to other screens, and they make it hard to move to another user interface. In a class library they can be tested and used by a form, a service or a web page.
