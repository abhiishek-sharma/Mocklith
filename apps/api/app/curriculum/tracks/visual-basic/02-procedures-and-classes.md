---
title: Procedures and classes
level: intermediate
---

## Subs, functions, ByVal and ByRef
A **procedure** is a named piece of code. Visual Basic has two kinds. A `Sub` does something and returns nothing. A `Function` returns a value.

```vbnet
Option Strict On
Imports System

Module Program
    Function PriceWithTax(net As Decimal, Optional rate As Decimal = 25D) As Decimal
        Return net * (100 + rate) / 100
    End Function

    Sub Show(label As String, ParamArray values() As Decimal)
        Console.WriteLine($"{label}: {String.Join(" ", values)}")
    End Sub

    Sub Main()
        Show("tax", PriceWithTax(100), PriceWithTax(100, 10))
        Show("named", PriceWithTax(rate:=0, net:=80))
        Show("none")
    End Sub
End Module
```

Output:
```text
tax: 125 110
named: 80
none: 
```

An `Optional` parameter needs a default value and must stand at the end. `ParamArray` takes any number of values as an array. With `name:=value` you say which parameter you mean. That helps when a call has several numbers or `True` and `False` values.

`Return` ends the function at once. Old code assigns to the name of the function, `PriceWithTax = 5`, and goes on. That still works, and `Return` is clearer.

The brackets around the arguments are always written. A `Sub` may be called with the old word `Call`, which adds nothing.

### ByVal and ByRef

`ByVal` is the default: the procedure gets a **copy** of the value. `ByRef` gives it the variable of the caller, so an assignment is visible outside.

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic

Module Program
    Sub AddOne(ByVal n As Integer)
        n += 1
    End Sub

    Sub AddOneRef(ByRef n As Integer)
        n += 1
    End Sub

    Sub Fill(list As List(Of String))
        list.Add("tea")
        list = New List(Of String) From {"new"}
    End Sub

    Sub Main()
        Dim n = 5
        AddOne(n)
        Console.WriteLine(n)
        AddOneRef(n)
        Console.WriteLine(n)
        Dim items As New List(Of String) From {"milk"}
        Fill(items)
        Console.WriteLine(String.Join(" ", items))
    End Sub
End Module
```

Output:
```text
5
6
milk tea
```

The last part is the one that interviews ask about. For a class such as `List`, the value of the variable is a **reference**. `ByVal` copies the reference, so both sides see one list, and `Add` changes it. The assignment inside only moves the local copy, and the caller does not notice. With `ByRef list`, the caller would get the new list too.

Use `ByRef` rarely. A function that returns a value is easier to read and to test. When there are two results, return a **tuple**:

```vbnet
Option Strict On
Imports System

Module Program
    Function MinMax(values As Integer()) As (Low As Integer, High As Integer)
        Dim low = values(0)
        Dim high = values(0)
        For Each v In values
            If v < low Then low = v
            If v > high Then high = v
        Next
        Return (low, high)
    End Function

    Sub Main()
        Dim range = MinMax({7, 2, 9})
        Console.WriteLine($"{range.Low} to {range.High}")
    End Sub
End Module
```

Output:
```text
2 to 9
```

> `ByRef` is one of the oldest traps when code moves from Visual Basic 6. There, `ByRef` was the default. In .NET it is `ByVal`, so an old procedure that changed its arguments silently stops doing so.

### Scope and lifetime

A variable lives in the block where it is declared: an `If`, a loop or a procedure. A field of a module lives as long as the program. A variable declared with `Static` inside a procedure keeps its value between calls:

```vbnet
Option Strict On
Imports System

Module Program
    Function NextNumber() As Integer
        Static last As Integer = 100
        last += 1
        Return last
    End Function

    Sub Main()
        NextNumber()
        Console.WriteLine(NextNumber())
    End Sub
End Module
```

Output:
```text
102
```

`Static` hides state inside a procedure, which makes tests hard. A small class with a field shows it openly.

Keep procedures short, about one screen, and give each a name that says what it does. Several procedures may share a name if their parameters differ. This is called **overloading**, and the compiler chooses by the types of the arguments.

### Exercise

Write `Function TryDivide(a As Integer, b As Integer, ByRef result As Double) As Boolean`, in the style of `TryParse`. It returns `False` for a division by zero.

### Solution

```vbnet
Option Strict On
Imports System

Module Program
    Function TryDivide(a As Integer, b As Integer,
                       ByRef result As Double) As Boolean
        If b = 0 Then
            result = 0
            Return False
        End If
        result = a / b
        Return True
    End Function

    Sub Main()
        Dim r As Double
        Console.WriteLine(TryDivide(7, 2, r) AndAlso r = 3.5)
        Console.WriteLine(TryDivide(7, 0, r))
    End Sub
End Module
```

Output:
```text
True
False
```

This is a case where `ByRef` is accepted: one answer says whether it worked, and the other is the value. Returning a `Double?` would work as well.

### Key points

- A `Sub` acts, and a `Function` returns a value.
- `ByVal` is the default and copies the value, which is a reference for classes.
- With `ByVal`, changes inside an object are visible, but a new object is not.
- Return a tuple in place of several `ByRef` parameters.
- In Visual Basic 6 the default was `ByRef`.

### Questions

Question: What is the difference between ByVal and ByRef?
Answer: ByVal passes a copy of the variable's value, so an assignment inside stays inside. ByRef passes the variable itself, so an assignment changes the caller's variable. ByVal is the default in .NET.

Question: You pass a List ByVal and add an item. Does the caller see it?
Answer: Yes. The copy is a copy of the reference, and both references lead to the same list. Only an assignment of a new list to the parameter stays local.

Question: When would you use ByRef?
Answer: For the Try pattern, where the return value says if it worked, and for calls to system functions that need it. For normal results, a return value or a tuple is clearer.

Question: What does Static do for a local variable?
Answer: The variable keeps its value between calls but is visible only in that procedure. It is hidden state, so a class with a field is usually better.

## Classes, properties, modules and structures
Business programs are full of things with data and rules: a customer, an invoice, a stock item. A **class** describes such a thing, and an **object** is one of them.

```vbnet
Option Strict On
Imports System

Public Class Account
    Private _balance As Decimal
    Public ReadOnly Property Owner As String
    Public Property Note As String = ""

    Public Sub New(owner As String, Optional start As Decimal = 0D)
        If String.IsNullOrWhiteSpace(owner) Then
            Throw New ArgumentException("owner is missing", NameOf(owner))
        End If
        Me.Owner = owner
        _balance = start
    End Sub

    Public ReadOnly Property Balance As Decimal
        Get
            Return _balance
        End Get
    End Property

    Public Sub Deposit(amount As Decimal)
        If amount <= 0 Then Throw New ArgumentOutOfRangeException(NameOf(amount))
        _balance += amount
    End Sub
End Class

Module Program
    Sub Main()
        Dim account As New Account("Mina", 10D)
        account.Deposit(5D)
        account.Note = "first"
        Console.WriteLine($"{account.Owner} {account.Balance} {account.Note}")
    End Sub
End Module
```

Output:
```text
Mina 15 first
```

- `Sub New` is the **constructor**. It runs when you write `New`, and it makes sure that no object starts in a wrong state.
- `Public Property Note As String` is an **auto-property**. The compiler adds the hidden field.
- A `ReadOnly Property` can be set only in the constructor, or it calculates its value in `Get`.
- `Me` is the current object. It is needed here because the parameter has the same name.
- `Private` hides a member. Only `Deposit` can change `_balance`, so the rule about amounts cannot be passed by.

A property can also check a new value in `Set`:

```vbnet
Option Strict On
Imports System

Public Class Product
    Private _price As Decimal
    Public Property Name As String

    Public Property Price As Decimal
        Get
            Return _price
        End Get
        Set(value As Decimal)
            If value < 0 Then Throw New ArgumentException("negative price")
            _price = value
        End Set
    End Property

    Public Overrides Function ToString() As String
        Return $"{Name} at {Price}"
    End Function
End Class

Module Program
    Sub Main()
        Dim pen As New Product With {.Name = "pen", .Price = 2.5D}
        Console.WriteLine(pen)
        With pen
            .Name = "blue pen"
            .Price = 3D
        End With
        Console.WriteLine(pen)
    End Sub
End Module
```

Output:
```text
pen at 2.5
blue pen at 3
```

`With { .Name = ... }` sets properties while creating the object. The `With` block saves repeating the name. `Overrides Function ToString` decides how the object is printed.

### Shared members and modules

`Shared` members belong to the class and not to one object. You call them with the class name: `Math.Max(1, 2)`. A **module** is a class where everything is shared, and its members can be used without the name. Use modules for helper functions. Avoid public variables in a module: every part of the program can change them, and nobody can say who did.

### Structures

A `Structure` looks like a class, but it is a **value type**: an assignment copies all its fields.

```vbnet
Option Strict On
Imports System

Structure PointS
    Public X As Integer
End Structure

Class PointC
    Public X As Integer
End Class

Module Program
    Sub Main()
        Dim a As New PointS With {.X = 1}
        Dim b = a
        b.X = 9
        Dim c As New PointC With {.X = 1}
        Dim d = c
        d.X = 9
        Console.WriteLine($"{a.X} {c.X}")
        Console.WriteLine(c Is d)
        Console.WriteLine(c.Equals(New PointC With {.X = 9}))
    End Sub
End Module
```

Output:
```text
1 9
True
False
```

`b` is a copy, and `d` is another name for `c`. Choose a structure only for small values such as a point or an amount of money. Two objects of a class are equal only if they are the same object, unless you override `Equals` and `GetHashCode`.

### Enums and access

```vbnet
Option Strict On
Imports System

Public Enum OrderState
    Open = 1
    Paid = 2
    Canceled = 3
End Enum

Module Program
    Sub Main()
        Dim state = OrderState.Paid
        Console.WriteLine($"{state} {CInt(state)}")
        Dim parsed As OrderState
        Dim found = [Enum].TryParse("Open", parsed)
        Console.WriteLine(found AndAlso parsed = OrderState.Open)
        Console.WriteLine([Enum].IsDefined(GetType(OrderState), 7))
    End Sub
End Module
```

Output:
```text
Paid 2
True
False
```

An **enum** gives names to numbers, so the code says `OrderState.Paid` and not `2`. Square brackets allow a name that is also a keyword, such as `[Enum]`.

| Word | Visible |
|---|---|
| `Private` | in the class |
| `Protected` | in the class and its children |
| `Friend` | in the same project |
| `Public` | everywhere |

### Exercise

Write a class `Stock` with `Name`, a read-only `Count` and the methods `Receive(n)` and `Ship(n)`. `Ship` returns `False` and changes nothing if there is not enough.

### Solution

```vbnet
Option Strict On
Imports System

Public Class Stock
    Public ReadOnly Property Name As String
    Private _count As Integer

    Public Sub New(name As String)
        Me.Name = name
    End Sub

    Public ReadOnly Property Count As Integer
        Get
            Return _count
        End Get
    End Property

    Public Sub Receive(n As Integer)
        If n <= 0 Then Throw New ArgumentOutOfRangeException(NameOf(n))
        _count += n
    End Sub

    Public Function Ship(n As Integer) As Boolean
        If n <= 0 OrElse n > _count Then Return False
        _count -= n
        Return True
    End Function
End Class

Module Program
    Sub Main()
        Dim pens As New Stock("pen")
        pens.Receive(10)
        Console.WriteLine($"{pens.Ship(4)} {pens.Ship(9)} {pens.Count}")
    End Sub
End Module
```

Output:
```text
True False 6
```

Nobody outside can set `Count`, so it can never be negative.

### Key points

- `Sub New` is the constructor and protects the starting state.
- Hide fields with `Private`, and offer properties and methods.
- `Shared` belongs to the class, and a module has only shared members.
- A structure is copied, and a class is shared through references.
- An enum gives names to fixed numbers.

### Questions

Question: What is the difference between a Class and a Structure?
Answer: A class is a reference type: assignments share one object. A structure is a value type: assignments copy all fields, and it cannot inherit from another structure. Structures fit small values that do not change.

Question: What is the difference between a Module and a Class with Shared members?
Answer: A module cannot be created or inherited, all its members are shared, and they can be used without the module name. A class can mix shared and normal members, and its shared ones need the class name.

Question: Why use a property and not a public field?
Answer: A property can check or calculate values, can be read-only, and can change later without changes in the callers. Data binding in Windows Forms and WPF works with properties, not with fields.

Question: What does Friend mean?
Answer: The member is visible everywhere in the same assembly, which is one project, and hidden from others. It corresponds to internal in C#.

## Inheritance, interfaces and generics
Several classes often share something. Visual Basic has two tools for that: a class can inherit code from **one** parent, and it can promise to fulfil any number of **interfaces**.

### Inheritance

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic

Public MustInherit Class Employee
    Public Property Name As String
    Public MustOverride Function MonthlyPay() As Decimal

    Public Function Describe() As String
        Return $"{Name}: {MonthlyPay()}"
    End Function
End Class

Public Class Clerk
    Inherits Employee
    Public Property Salary As Decimal

    Public Overrides Function MonthlyPay() As Decimal
        Return Salary
    End Function
End Class

Public Class Seller
    Inherits Clerk
    Public Property Bonus As Decimal

    Public Overrides Function MonthlyPay() As Decimal
        Return MyBase.MonthlyPay() + Bonus
    End Function
End Class

Module Program
    Sub Main()
        Dim team As New List(Of Employee) From {
            New Clerk With {.Name = "Omar", .Salary = 900D},
            New Seller With {.Name = "Lena", .Salary = 800D, .Bonus = 250D}
        }
        For Each person In team
            Console.WriteLine(person.Describe())
        Next
    End Sub
End Module
```

Output:
```text
Omar: 900
Lena: 1050
```

The list holds `Employee` objects. `Describe` is written once, and each object answers `MonthlyPay` in its own way. This is called **polymorphism**: the real type of the object decides which method runs, not the type of the variable.

| Visual Basic | C# | Meaning |
|---|---|---|
| `Inherits` | `: Base` | has this parent |
| `MustInherit` | `abstract` class | cannot be created itself |
| `MustOverride` | `abstract` method | children must write it |
| `Overridable` | `virtual` | children may replace it |
| `Overrides` | `override` | replaces it |
| `NotInheritable` | `sealed` | no children |
| `MyBase` | `base` | the parent's version |
| `Shadows` | `new` | hides the parent's member |

`Shadows` is not the same as `Overrides`. It makes a second member with the same name, and a variable of the parent type still calls the old one. If you see it in a code review, ask why.

The constructor of a child calls `MyBase.New(...)` in its first line when the parent needs arguments.

### Interfaces

An **interface** lists members without code. A class says `Implements`, and each member names what it fulfils.

```vbnet
Option Strict On
Imports System

Public Interface ISender
    Sub Send(target As String, text As String)
End Interface

Public Class ConsoleSender
    Implements ISender
    Public Sub Send(target As String, text As String) Implements ISender.Send
        Console.WriteLine($"to {target}: {text}")
    End Sub
End Class

Public Class Reminder
    Private ReadOnly _sender As ISender

    Public Sub New(sender As ISender)
        _sender = sender
    End Sub

    Public Sub Remind(customer As String, days As Integer)
        If days > 0 Then _sender.Send(customer, $"{days} days late")
    End Sub
End Class

Module Program
    Sub Main()
        Dim reminder As New Reminder(New ConsoleSender())
        reminder.Remind("Mina", 3)
        reminder.Remind("Omar", 0)
    End Sub
End Module
```

Output:
```text
to Mina: 3 days late
```

`Reminder` knows only the interface. The real program passes a class that sends mail, and a test passes one that remembers the calls. Passing helpers from outside is called **dependency injection**.

Use inheritance only when a child really **is a** kind of the parent, and keep the tree shallow. For everything else, let a class **have** a helper.

### Test and convert types

```vbnet
Option Strict On
Imports System

Module Program
    Function Info(value As Object) As String
        If TypeOf value Is String Then
            Return "text of " & DirectCast(value, String).Length
        End If
        Dim comparable = TryCast(value, IComparable)
        Return If(comparable Is Nothing, "other", "comparable")
    End Function

    Sub Main()
        Console.WriteLine(Info("tea"))
        Console.WriteLine(Info(5))
        Console.WriteLine(Info(New Object()))
    End Sub
End Module
```

Output:
```text
text of 3
comparable
other
```

| Tool | When it does not fit |
|---|---|
| `DirectCast(x, T)` | raises `InvalidCastException`, the type must really match |
| `TryCast(x, T)` | gives `Nothing`, for reference types only |
| `CType(x, T)` | also converts, for example text to a number, and raises an error if it cannot |

### Generics

A class or a procedure can leave a type open. `(Of T)` is the place for it, and `As` sets a condition.

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic

Module Program
    Function Largest(Of T As IComparable(Of T))(items As IEnumerable(Of T)) As T
        Dim best As T = Nothing
        Dim first = True
        For Each item In items
            If first OrElse item.CompareTo(best) > 0 Then best = item
            first = False
        Next
        Return best
    End Function

    Sub Main()
        Console.WriteLine(Largest({4, 9, 2}))
        Console.WriteLine(Largest({"fig", "pear", "apple"}))
    End Sub
End Module
```

Output:
```text
9
pear
```

The condition `T As IComparable(Of T)` allows `CompareTo`. The compiler finds `T` from the argument. For an empty list the function returns `Nothing`, which is 0 for numbers. A stricter version would raise an error.

### Exercise

Write an interface `IShape` with `Function Area() As Double`, the classes `Square` and `Circle`, and a function that sums the areas of a list. Print the sum with two decimals for a square with side 2 and a circle with radius 1.

### Solution

```vbnet
Option Strict On
Imports System
Imports System.Collections.Generic
Imports System.Globalization

Public Interface IShape
    Function Area() As Double
End Interface

Public Class Square
    Implements IShape
    Public Property Side As Double
    Public Function Area() As Double Implements IShape.Area
        Return Side * Side
    End Function
End Class

Public Class Circle
    Implements IShape
    Public Property Radius As Double
    Public Function Area() As Double Implements IShape.Area
        Return Math.PI * Radius ^ 2
    End Function
End Class

Module Program
    Sub Main()
        Dim sum = 0.0
        For Each shape In New List(Of IShape) From {
                New Square With {.Side = 2}, New Circle With {.Radius = 1}}
            sum += shape.Area()
        Next
        Console.WriteLine(sum.ToString("F2", CultureInfo.InvariantCulture))
    End Sub
End Module
```

Output:
```text
7.14
```

There is no shared code, so an interface is enough, and a common parent class would add nothing.

### Key points

- `MustInherit` and `MustOverride` define a parent that children complete.
- The object's real type decides which overridden method runs.
- `Implements` stands at the class and at each member.
- `DirectCast` raises an error, `TryCast` gives `Nothing`, and `CType` converts.
- Generics keep the type, so no conversions are needed.

### Questions

Question: What is the difference between MustInherit and an interface?
Answer: A MustInherit class can contain code and fields, and a class can have only one parent. An interface describes what a class can do, and a class can implement many. Use a parent class for shared code and an interface for a shared promise.

Question: What is the difference between Overrides and Shadows?
Answer: Overrides replaces an Overridable member, so calls through a parent variable reach the new version. Shadows only hides the name: a call through a variable of the parent type still runs the parent's version.

Question: When do you use DirectCast, TryCast and CType?
Answer: DirectCast when I am sure of the type and want an error if I am wrong. TryCast when the object may be of another type and I will check for Nothing. CType when a real conversion is needed, such as text to a number.

Question: How do interfaces make a class testable?
Answer: The class receives its helpers as interfaces through the constructor. A test passes simple fakes, so no database or mail server is needed, and it can check which calls were made.
