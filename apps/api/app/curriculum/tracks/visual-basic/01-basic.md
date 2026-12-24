---
title: The basics
level: basic
---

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

### Key points

- It makes the compiler refuse implicit conversions that can lose data and calls on objects of unknown type.

### Questions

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

### Key points

- And evaluates both sides every time, so the second part still uses the empty reference.

### Questions

Question: Why can a condition written with And fail when a variable is Nothing, even if you test for that first?
Answer: And evaluates both sides every time, so the second part still uses the empty reference. AndAlso stops after the first part is false.
