---
title: Visual Basic at work
level: advanced
---

## Async, Await and frozen screens
A user clicks "Load", and the window turns white until the data arrives. The reason: the thread that draws the window is waiting for the database. An `Async` procedure can wait for slow work with `Await` and give its thread back meanwhile.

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

`Task(Of Integer)` is a promise of a number that comes later. `Await` takes the number out when it is ready. In between, the procedure is paused and no thread is blocked. A procedure without a result is `Async Function ... As Task`. By habit, the names end in `Async`.

The example blocks with `GetResult` only because `Sub Main` in Visual Basic cannot be `Async`. In a console program there is no screen thread, so nothing can freeze.

### In a form

```vbnet
Private Async Sub LoadButton_Click(sender As Object, e As EventArgs) _
    Handles LoadButton.Click

    LoadButton.Enabled = False
    Try
        OrdersGrid.DataSource = Await _store.LoadOrdersAsync()
    Catch ex As IOException
        MessageBox.Show("The orders could not be loaded. Please try again.")
    Finally
        LoadButton.Enabled = True
    End Try
End Sub
```

After `Await`, the code continues on the screen's thread, so it may touch controls. The button is disabled first, so nobody starts the work twice. `Async Sub` is allowed **only** for event handlers. Nobody can wait for a `Sub`, and an exception that leaves it can end the program. That is why the `Try` is inside.

### The deadlock

What if the handler calls `LoadOrdersAsync().Result`? `.Result` blocks the screen's thread until the task ends. The task has finished its waiting and wants to go on **on that same thread**. Each waits for the other, and the window hangs forever. This is called a **deadlock**. So use `Await` all the way up, and never mix it with `.Result` or `.Wait()`. In library code, `Await x.ConfigureAwait(False)` says that the rest need not run on the screen's thread. It makes libraries safer, but it does not excuse blocking.

### Several things at once

```vbnet
Option Strict On
Imports System
Imports System.Linq
Imports System.Threading.Tasks

Module Program
    Async Function PriceAsync(item As Integer) As Task(Of Integer)
        Await Task.Delay(If(item = 1, 20, 5))
        If item = 9 Then Throw New ArgumentException("no item 9")
        Return item * 100
    End Function

    Async Function RunAsync() As Task
        Dim jobs = {1, 2, 3}.Select(Function(n) PriceAsync(n)).ToList()
        Dim prices = Await Task.WhenAll(jobs)
        Console.WriteLine(String.Join(" ", prices))
        Try
            Await PriceAsync(9)
            Console.WriteLine("priced")
        Catch ex As ArgumentException
            Console.WriteLine(ex.Message)
        End Try
    End Function

    Sub Main()
        RunAsync().GetAwaiter().GetResult()
    End Sub
End Module
```

Output:
```text
100 200 300
no item 9
```

The three tasks start when `ToList` runs the query, and `WhenAll` waits for all. The results keep the order of the list. Two `Await` lines one after another would add the waiting times. Without `Await`, a call only starts the work, and its errors are lost. The compiler warns about it.

### Work for the processor

`Await` helps when the program waits for others. Heavy calculation needs a real thread: `Await Task.Run(Function() Calculate(data))` moves it away from the screen's thread. Such code must not touch controls. Report progress with `Progress(Of T)`, which calls back on the screen's thread.

### Cancel

```vbnet
Option Strict On
Imports System
Imports System.Threading
Imports System.Threading.Tasks

Module Program
    Async Function CountAsync(token As CancellationToken) As Task(Of Integer)
        Dim n = 0
        Do While True
            n += 1
            If n = 5 Then Throw New TimeoutException("should not come here")
            Await Task.Delay(TimeSpan.FromMinutes(1), token)
        Loop
        Return n
    End Function

    Sub Main()
        Using source As New CancellationTokenSource(50)
            Try
                CountAsync(source.Token).GetAwaiter().GetResult()
            Catch ex As OperationCanceledException
                Console.WriteLine("canceled")
            End Try
        End Using
    End Sub
End Module
```

Output:
```text
canceled
```

A **cancellation token** is handed to every step that can wait. Here it cancels itself after 50 milliseconds. A "Cancel" button would call `source.Cancel()`.

### Shared data

When code really runs on several threads, protect shared data with `SyncLock`, and never use `Await` inside it, which the compiler forbids. For a counter, `Interlocked.Increment` is enough.

### Exercise

`SaveAsync(name)` waits a moment and returns the length of the name. Write `SaveAllAsync(names)`, which saves all at the same time and returns the sum. Test with `{"web", "api", "log"}`.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Linq
Imports System.Threading.Tasks

Module Program
    Async Function SaveAsync(name As String) As Task(Of Integer)
        Await Task.Delay(5)
        Return name.Length
    End Function

    Async Function SaveAllAsync(names As IEnumerable(Of String)) As Task(Of Integer)
        Dim lengths = Await Task.WhenAll(names.Select(AddressOf SaveAsync))
        Return lengths.Sum()
    End Function

    Sub Main()
        Dim sum = SaveAllAsync({"web", "api", "log"}).GetAwaiter().GetResult()
        Console.WriteLine(sum)
    End Sub
End Module
```

Output:
```text
9
```

For thousands of names, limit how many run at once, for example with a `SemaphoreSlim`, or the server at the other end suffers.

### Key points

- `Await` waits without blocking the thread.
- Never block the screen's thread with `.Result` or `.Wait()`.
- `Async Sub` is only for event handlers, with a `Try` inside.
- `Task.WhenAll` runs independent work together.
- Use `Task.Run` for calculations, and a token to cancel.

### Questions

Question: Why can calling .Result on a task in a button click handler freeze the whole form?
Answer: .Result blocks the screen's thread until the task ends, but the task needs that same thread to run the code after its Await. Each waits for the other, so use Await in the handler.

Question: Why should you avoid Async Sub outside event handlers?
Answer: The caller gets no task, so it cannot wait for the end or catch an exception. An error then goes to the top of the program and can end it. Return a Task from an Async Function.

Question: What is the difference between Await and Task.Run?
Answer: Await waits for something without blocking, such as a file or a network answer, and needs no extra thread. Task.Run moves work to another thread, which is right for heavy calculation. Often you use both: Await Task.Run(...).

Question: Two Await calls take four seconds together, and each takes two. How do you make it faster?
Answer: Start both tasks first and store them, then Await Task.WhenAll. This works only if the second does not need the result of the first.

## Databases and safe code
Most Visual Basic applications live around a database. The basic library for it is **ADO.NET**. Each database has a provider: `Microsoft.Data.SqlClient` for SQL Server, `Npgsql` for PostgreSQL. The classes have the same shape.

### Read rows

```vbnet
Public Async Function LoadAsync(city As String) As Task(Of List(Of Order))
    Const Sql = "SELECT Id, Total FROM Orders WHERE City = @city ORDER BY Id"
    Dim result As New List(Of Order)
    Using connection As New SqlConnection(_connectionString)
        Await connection.OpenAsync()
        Using command As New SqlCommand(Sql, connection)
            command.Parameters.Add("@city", SqlDbType.NVarChar, 50).Value = city
            Using reader = Await command.ExecuteReaderAsync()
                Do While Await reader.ReadAsync()
                    result.Add(New Order With {
                        .Id = reader.GetInt32(0),
                        .Total = reader.GetDecimal(1)
                    })
                Loop
            End Using
        End Using
    End Using
    Return result
End Function
```

A **connection** is the line to the database, a **command** holds the SQL text, and a **reader** gives one row after another. `Using` closes all three. Open late and close early. Opening is cheap, because .NET keeps finished connections in a **pool** and gives them out again. If a program forgets to close them, the pool runs empty, and after some time every request fails with a timeout. This is the most common database problem in old applications.

| Method | For |
|---|---|
| `ExecuteReader` | rows |
| `ExecuteScalar` | one value, such as a count |
| `ExecuteNonQuery` | insert, update, delete, and it returns the number of rows |

### Parameters, always

Look at `@city`. The value travels apart from the SQL text. Compare it with this line from an old program:

```vbnet
Dim sql = "SELECT * FROM Orders WHERE City = '" & CityBox.Text & "'"
```

If somebody types `' OR '1'='1`, the condition is true for every row. With other text they could delete data. This is **SQL injection**. A city such as `L'Aquila` breaks the query even without bad intent. Parameters solve both. A parameter can hold only a value. If the user chooses a column to sort by, compare the choice with a fixed list of names.

A small program shows the difference without a database:

```vbnet
Option Strict On
Imports System

Module Program
    Function Unsafe(city As String) As String
        Return "WHERE City = '" & city & "'"
    End Function

    Function OrderColumn(choice As String) As String
        Select Case choice.ToLowerInvariant()
            Case "date" : Return "OrderDate"
            Case "total" : Return "Total"
            Case Else : Return "Id"
        End Select
    End Function

    Sub Main()
        Console.WriteLine(Unsafe("Pune"))
        Console.WriteLine(Unsafe("' OR '1'='1"))
        Console.WriteLine(OrderColumn("total") & " " & OrderColumn("x; DROP TABLE"))
    End Sub
End Module
```

Output:
```text
WHERE City = 'Pune'
WHERE City = '' OR '1'='1'
Total Id
```

### Missing values

A database `NULL` is not `Nothing`. It arrives as `DBNull.Value`, and reading it as a number raises an exception. Ask first: `If(reader.IsDBNull(2), Nothing, reader.GetString(2))`. When you write a missing value, pass `DBNull.Value` to the parameter. With numbers, remember that `If(isNull, Nothing, reader.GetInt32(3))` gives 0, because `Nothing` for an `Integer` is 0. Convert to `Integer?` with `CType(Nothing, Integer?)`.

### Transactions

When several changes belong together, such as an invoice and its lines, use a **transaction**. Either all are saved or none.

```vbnet
Using transaction = connection.BeginTransaction()
    Dim id = InsertInvoice(connection, transaction, invoice)
    For Each line In invoice.Lines
        InsertLine(connection, transaction, id, line)
    Next
    transaction.Commit()
End Using
```

If an exception leaves the block before `Commit`, `Dispose` rolls everything back.

### DataSet, Dapper and Entity Framework

- **DataTable** and **DataSet** hold rows in memory, with changes. Older forms are bound to them. They work, but columns are found by text names, so spelling mistakes appear at run time.
- **Dapper** is a small library that fills your classes from a query: `connection.Query(Of Order)(sql, New With {city})`.
- **Entity Framework Core** writes the SQL from LINQ. It works with Visual Basic, but its tools create C# code, so teams often put this layer into a C# project.

### Other rules of safety

- Keep the connection string out of the source code. Use Windows sign-in to the database, environment variables or a secret store.
- Give the application's database user only the rights that it needs.
- Never store passwords as text. Store a slow, salted hash, for example with `Rfc2898DeriveBytes`.
- Do not show `ex.ToString()` to users, because it reveals names of tables and servers. Log it, and show a short message with a number.
- `BinaryFormatter` can run foreign code when it reads data, and current .NET has removed it. Use JSON.

### Exercise

A colleague wrote: `cmd.CommandText = "UPDATE Items SET Price = " & PriceBox.Text & " WHERE Id = " & id`. Name three problems, and write it properly.

### Solution

```vbnet
Dim price As Decimal
If Not Decimal.TryParse(PriceBox.Text, price) OrElse price < 0 Then
    ShowError("Please enter a price")
    Return
End If
command.CommandText = "UPDATE Items SET Price = @price WHERE Id = @id"
command.Parameters.Add("@price", SqlDbType.Decimal).Value = price
command.Parameters.Add("@id", SqlDbType.Int).Value = id
Dim changed = Await command.ExecuteNonQueryAsync()
If changed = 0 Then ShowError("The item no longer exists")
```

The text goes into the SQL without a check, so it allows injection. On a computer with a decimal comma, `3,50` breaks the statement. And nobody notices when no row was changed. The new code checks the input, sends values as parameters and looks at the number of rows.

### Key points

- Open late, close early, and put connection, command and reader into `Using`.
- Values go into parameters, and names of columns come from a fixed list.
- `DBNull.Value` is not `Nothing`, so test with `IsDBNull`.
- A transaction saves all changes or none.
- Secrets do not belong in the code or in messages to users.

### Questions

Question: After some hours, the application reports timeouts when it opens a connection, and a restart helps. What is the cause?
Answer: Most likely connections are not closed, often after an exception, so the pool has no free ones. Put every connection into a Using block. Raising the pool size only delays the problem.

Question: How do parameters prevent SQL injection?
Answer: The SQL text and the values are sent separately, so the database never reads a value as part of the command. Quotes in a value have no special meaning, and dates and numbers are sent in their own types.

Question: What is the difference between Nothing and DBNull.Value?
Answer: Nothing means no object, or the default value, in Visual Basic. DBNull.Value is an object that stands for NULL from a database. A test with Is Nothing does not find it, so use IsDBNull.

Question: When do you need a transaction?
Answer: When several changes must succeed or fail together, such as taking money from one account and adding it to another. Without it, an error in the middle leaves half of the change in the database.

## Projects, packages and moving old code forward
Many jobs start with a sentence like this: "We have an application from 2008, and it must live on." You need to know how projects are built, and how to change old code without breaking it.

### Solution, project, package

A **project** becomes one assembly, a `.dll` or `.exe` file. A **solution** groups projects. A good structure separates the parts:

```text
Shop.sln
  src/Shop.Core/      rules, no screens and no database
  src/Shop.Data/      database access
  src/Shop.Desktop/   Windows Forms
  tests/Shop.Tests/
```

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <RootNamespace>Shop.Core</RootNamespace>
    <OptionStrict>On</OptionStrict>
    <OptionExplicit>On</OptionExplicit>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

A detail that surprises people from C#: Visual Basic puts the **root namespace** in front of every namespace in the code. With the setting above, `Namespace Pricing` in a file becomes `Shop.Core.Pricing`. Packages from NuGet are added with `dotnet add package`, and `dotnet build`, `dotnet test` and `dotnet publish` work as for every .NET language.

One project holds one language. A solution can mix them, because both compile to the same kind of assembly.

### .NET Framework and .NET

| Point | .NET Framework 4.8 | current .NET |
|---|---|---|
| Runs on | Windows only | Windows, Linux, macOS |
| Console, libraries | yes | yes |
| Windows Forms, WPF | yes | yes, on Windows |
| Web Forms | yes | no |
| New features | no, only fixes | yes |

Visual Basic is supported on both. Microsoft keeps the language stable, and new language features go to C#. A web application in Web Forms needs a new design, not only a new build. For new web work, most teams use C# and call their Visual Basic libraries from it.

### What you find in old code

| Old | Why it hurts | Better |
|---|---|---|
| `Option Strict Off` | errors at run time | turn it on, file by file |
| `On Error Resume Next` | hides failures | `Try` with a specific `Catch` |
| late binding, `obj.DoIt()` on `Object` | no check, slow | interfaces and types |
| `ArrayList`, `Hashtable` | conversions everywhere | generic collections |
| public variables in modules | changed from anywhere | classes with constructors |
| SQL in click handlers | injection, copies | a data class with parameters |

**Late binding** means that the member is searched while the program runs:

```vbnet
Option Strict Off
Imports System

Module Program
    Sub Main()
        Dim thing As Object = "tea"
        Console.WriteLine(thing.Length)
        Try
            Console.WriteLine(thing.Lenght)
        Catch ex As MissingMemberException
            Console.WriteLine("found only at run time")
        End Try
        Console.WriteLine("42" + 1)
        Console.WriteLine("42" & 1)
    End Sub
End Module
```

Output:
```text
3
found only at run time
43
421
```

With `Option Strict On`, three of these lines do not compile. Late binding still has one fair use: controlling programs such as Excel through COM, when their version is not known.

### A safe path

A full rewrite at once is the risky choice, because old screens contain rules that nobody wrote down. Go in small steps, and keep the program running all the time.

1. Put the code in version control, and make sure that a clean computer can build it.
2. Write **characterization tests**: run the important calculations with real inputs, and store the results as they are now, right or wrong.
3. Move rules out of the forms into a class library, one at a time, with the tests as protection.
4. Turn on `Option Strict` for each file that you touch.
5. Move the library to current .NET, then the data layer, and then the forms. The .NET upgrade tools list the parts that do not fit.
6. Write new parts in C# if the team wants that. The languages can live side by side for years.

For translating to C#, converters exist and do most of the lines. Check by hand what differs: array sizes, rounding with `CInt`, `Nothing` compared with `""`, overflow, `And` and `AndAlso`, events and optional parameters.

### Exercise

You turn on `Option Strict` and get errors for these lines: `Dim n As Integer = TextBox1.Text`, `Dim row = table.Rows(0)("Price") * 2` and `Dim c As Char = "x"`. Say what each means, and repair it.

### Solution

```vbnet
Option Strict On
Imports System

Module Program
    Sub Main()
        Dim typed As String = "12"
        Dim n As Integer
        If Not Integer.TryParse(typed, n) Then Console.WriteLine("bad input")
        Dim cell As Object = 2.5D
        Dim price = DirectCast(cell, Decimal) * 2
        Dim c As Char = "x"c
        Console.WriteLine($"{n} {price} {c}")
    End Sub
End Module
```

Output:
```text
12 5.0 x
```

The first line converts text from a user without a check. The second multiplies an `Object`, whose type is known only at run time. The third puts a `String` into a `Char`, and the letter `c` after the quotes makes it a character. None of the repairs changes the result, but two of them close a hole.

### Key points

- The root namespace of the project stands in front of all your namespaces.
- One project has one language, and a solution can mix them.
- Web Forms exists only on the old .NET Framework.
- Store today's results as tests before you change old code.
- Move one library at a time, and turn on `Option Strict` as you go.

### Questions

Question: How would you modernize a large Visual Basic application without rewriting it all at once?
Answer: Add tests around the important behavior, move business rules out of the forms into libraries, and turn on Option Strict. Then move one library at a time to current .NET, and write new parts in C# if the team wants, since a solution can mix both.

Question: What is late binding, and what does it cost?
Answer: A member is called on a variable of type Object, and .NET searches it while the program runs. Spelling mistakes appear only then, the editor cannot help, and each call is slower. Option Strict On forbids it.

Question: Can C# and Visual Basic be used together?
Answer: Yes, in one solution, but not in one project. Both compile to the same intermediate code and types, so a C# project can reference a Visual Basic library and the other way round.

Question: What is a characterization test?
Answer: A test that records what the program does today, without judging whether it is right. It protects you while you change the structure, because every difference shows up. Known mistakes are corrected later, on purpose, together with the test.

## Project: an invoice library with tests
You will build the core of an invoice program: read order lines, calculate totals with tax and discounts, and print an invoice. The rules are in a library, so a form, a console program or a web page can use them.

### Step 1: the plan

The input is a text with one line per item: `pen;3;2.50`. A bad line must not stop the program, but the user must learn about it. The rules:

- The net amount of a line is quantity times price.
- From 100 on, there is a discount of 10 percent on the net sum.
- Tax is 25 percent of the sum after the discount, rounded to two decimals.

Three classes follow. `InvoiceLine` is one line, `Invoice` calculates, and `LineReader` reads text. None of them knows a screen or a file.

### Step 2: lines and totals

```vbnet
Public Class InvoiceLine
    Public ReadOnly Property Name As String
    Public ReadOnly Property Quantity As Integer
    Public ReadOnly Property Price As Decimal

    Public Sub New(name As String, quantity As Integer, price As Decimal)
        If quantity <= 0 Then Throw New ArgumentException("quantity must be > 0")
        If price < 0 Then Throw New ArgumentException("price is negative")
        Me.Name = name
        Me.Quantity = quantity
        Me.Price = price
    End Sub

    Public ReadOnly Property Net As Decimal
        Get
            Return Quantity * Price
        End Get
    End Property
End Class
```

The constructor refuses impossible values, so no calculation needs to check them again. The invoice adds the lines up. To keep the next program short, its lines are only net amounts. In the library, the list holds `InvoiceLine` objects, and `Net` is `_lines.Sum(Function(l) l.Net)`.

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Linq

Public Class Invoice
    Private Const DiscountLimit As Decimal = 100D
    Private ReadOnly _lines As List(Of Decimal)

    Public Sub New(lines As IEnumerable(Of Decimal))
        _lines = lines.ToList()
    End Sub

    Public Function Net() As Decimal
        Return _lines.Sum()
    End Function
    Public Function Discount() As Decimal
        Return If(Net() >= DiscountLimit, Net() * 0.1D, 0D)
    End Function
    Public Function Tax() As Decimal
        Return Math.Round((Net() - Discount()) * 0.25D, 2,
                          MidpointRounding.AwayFromZero)
    End Function
    Public Function Total() As Decimal
        Return Net() - Discount() + Tax()
    End Function
End Class

Module Program
    Sub Main()
        Dim small As New Invoice({5D, 2.46D})
        Dim large As New Invoice({60D, 40D})
        Console.WriteLine($"{small.Net()} {small.Discount()} {small.Tax()}")
        Console.WriteLine(large.Discount() = 10D AndAlso large.Total() = 112.5D)
    End Sub
End Module
```

Output:
```text
7.46 0 1.87
True
```

`Math.Round` without the last argument rounds a half to the **even** digit. The tax here is 1.865, and it would become 1.86. Accountants usually expect rounding away from zero, so the code says it. Ask which rule applies, because it can differ by country. `lines.ToList()` makes a private copy, so a later change of the caller's list cannot change the invoice.

### Step 3: read the text

The reader returns two lists: good lines and messages. An exception would report only the first problem.

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Globalization

Public Class LineReader
    Public ReadOnly Property Good As New List(Of String)
    Public ReadOnly Property Problems As New List(Of String)

    Public Sub Read(text As String)
        Dim number = 0
        For Each raw In text.Split(CChar(vbLf))
            number += 1
            Dim line = raw.Trim()
            If line = "" Then Continue For
            Dim parts = line.Split(";"c)
            Dim quantity As Integer
            Dim price As Decimal
            If parts.Length <> 3 Then
                Problems.Add($"line {number}: 3 parts expected")
            ElseIf Not Integer.TryParse(parts(1), quantity) OrElse
                   quantity <= 0 Then
                Problems.Add($"line {number}: bad quantity '{parts(1)}'")
            ElseIf Not Decimal.TryParse(parts(2), NumberStyles.Number,
                                        CultureInfo.InvariantCulture, price) Then
                Problems.Add($"line {number}: bad price '{parts(2)}'")
            Else
                Good.Add($"{parts(0)} x{quantity}")
            End If
        Next
    End Sub
End Class

Module Program
    Sub Main()
        Dim reader As New LineReader()
        reader.Read("pen;3;2.50" & vbLf & vbLf & "cup;x;4" & vbLf & "hat;1")
        Console.WriteLine(String.Join(", ", reader.Good))
        For Each problem In reader.Problems
            Console.WriteLine(problem)
        Next
    End Sub
End Module
```

Output:
```text
pen x3
line 3: bad quantity 'x'
line 4: 3 parts expected
```

In the finished library, `Good` holds `InvoiceLine` objects. The line number counts empty lines too, so it is the number that the user sees in an editor.

### Step 4: tests

Create a test project with `dotnet new mstest -lang VB` or `dotnet new xunit -lang VB`, and add a reference to the library.

```vbnet
Imports Microsoft.VisualStudio.TestTools.UnitTesting

<TestClass>
Public Class InvoiceTests

    <TestMethod>
    <DataRow(99, 0.0)>
    <DataRow(100, 10.0)>
    <DataRow(101, 10.1)>
    Public Sub DiscountStartsAtTheLimit(quantity As Integer, expected As Double)
        Dim invoice As New Invoice({New InvoiceLine("x", quantity, 1D)})
        Assert.AreEqual(CDec(expected), invoice.Discount())
    End Sub

    <TestMethod>
    Public Sub TaxRoundsHalfUp()
        Dim invoice As New Invoice({New InvoiceLine("pen", 2, 3.73D)})
        Assert.AreEqual(1.87D, invoice.Tax())
    End Sub

    <TestMethod>
    Public Sub EmptyInvoiceIsZero()
        Assert.AreEqual(0D, New Invoice({}).Total())
    End Sub
End Class
```

`<TestMethod>` marks a test, and `<DataRow>` runs it with several inputs. Attributes in Visual Basic stand in angle brackets. The rows sit at the border: just below 100, exactly 100, just above. `Assert.AreEqual` takes the expected value **first**. Attributes cannot hold a `Decimal`, so the test converts.

### Step 5: connect it

The form or console program reads a file, passes the text to `LineReader`, shows the problems and prints the invoice with `ToString("N2")` in the user's culture. If the law changes the tax rate, one class and one test change. If the company wants a web page, the library stays as it is.

### Exercise

A new rule: some items, such as books, have a tax rate of 5 percent. Which classes change? Write the calculation for lines that each have their own rate.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.Linq

Module Program
    Sub Main()
        Dim lines = {
            New With {.Net = 40D, .Rate = 0.25D},
            New With {.Net = 20D, .Rate = 0.05D},
            New With {.Net = 10D, .Rate = 0.25D}
        }
        Dim taxes = From l In lines
                    Group By l.Rate Into Net = Sum(l.Net)
                    Order By Rate
                    Select Rate, Tax = Math.Round(Net * Rate, 2)
        For Each t In taxes
            Console.WriteLine($"{t.Rate * 100:0} percent: {t.Tax:0.00}")
        Next
    End Sub
End Module
```

Output:
```text
5 percent: 1.00
25 percent: 12.50
```

`InvoiceLine` gets a property `TaxRate`, and `Invoice` sums per rate, because invoices usually show the tax for each rate. The discount must now be divided among the rates. That is a question for the customer, not a decision for the programmer.

### Key points

- Rules live in a library that knows no screen, file or database.
- Constructors refuse impossible values.
- Say how to round, because the default rounds halves to even.
- Collect all problems with line numbers and do not stop at the first.
- Test the values around each limit.

### Questions

Question: Why does the project calculate with Decimal, and why does it name the rounding rule?
Answer: Decimal stores amounts such as 2.50 exactly. Math.Round rounds halves to the even digit by default, which gives 1.86 for 1.865, while accounting usually rounds halves away from zero and expects 1.87. Naming the rule makes the result clear.

Question: Which values would you test for "discount from 100 on"?
Answer: One just below, exactly 100, and one just above, because mistakes such as > in place of >= appear only there. Also an empty invoice.

Question: How do you design a class so that it can be tested without a form?
Answer: It takes its input as parameters and returns results. It does not read controls, show message boxes or open connections. Helpers it needs, such as a store or a clock, are passed in as interfaces.
