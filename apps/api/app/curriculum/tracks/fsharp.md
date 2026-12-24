---
title: F#
group: languages
summary: Write short, typed functional code on .NET next to C# libraries.
aliases: FSharp, F Sharp
---

# Basic

## Values, functions and the pipe
F# is a functional language for .NET. `let` gives a name to a value, and the value does not change. Functions are defined the same way, and the compiler works out the types. You call a function without brackets, and the last expression is its result. The pipe `|>` passes a value into the next function, so a series of steps reads from top to bottom. A beginner mistake is the equals sign: `count = 5` compares and does not assign. When you really need a changing variable, declare it `let mutable` and update it with `<-`.

```fsharp
let prices = [ 10; 25; 40 ]

let total =
    prices
    |> List.filter (fun p -> p > 20)
    |> List.map (fun p -> p + 5)
    |> List.sum

printfn "%d" total
```

Output:
```text
75
```

Question: Inside a function, a line says count = 5 but count does not change. Why?
Answer: In F# the equals sign outside a let compares two values, so the line only gives true or false. To change a value it must be declared mutable and updated with the left arrow.

## Unions and records model your data
A record groups named fields and does not change. You make a changed copy with `{ order with Paid = true }`. A discriminated union lists the forms a value can take, each with its own data. `match` handles each form, and the compiler warns when you forget one. Together they let you describe the business so that wrong combinations cannot be written. Records and unions compare by content, not by identity, without extra code. Avoid the wildcard `_` in a match on your own union. If you add a form later, the wildcard hides the warning that would show you every place to update.

```fsharp
type Payment =
    | Cash
    | Card of lastDigits: string
    | Transfer of bank: string * reference: string

let describe payment =
    match payment with
    | Cash -> "cash"
    | Card digits -> "card ending " + digits
    | Transfer (bank, _) -> "transfer from " + bank

printfn "%s" (describe (Card "0000"))
printfn "%b" (Card "0000" = Card "0000")
```

Output:
```text
card ending 0000
true
```

Question: Why is a wildcard case risky when you match on a union you own?
Answer: When you add a new form later, the wildcard silently handles it and the compiler gives no warning. Listing every form makes the compiler point at each place that needs an update.

# Intermediate

## Option and Result for missing and failed
`Option` is either `Some value` or `None`. It shows in the type that a value can be missing, and you must handle that before you use it. `Result` is `Ok value` or `Error reason`, for steps that can fail in expected ways. Chain such steps with `Result.bind`: it runs the next function only if the last one gave `Ok`. Use `Result.map` when the next function cannot fail. Keep exceptions for bugs and for failures you cannot plan for. Do not call `.Value` on an option without a check, because on `None` it raises an error, which brings back the problem you wanted to avoid.

```fsharp
let parsePort (text: string) =
    match System.Int32.TryParse(text) with
    | true, n -> Ok n
    | _ -> Error "not a number"

let checkRange n =
    if n >= 1 && n <= 65535 then Ok n else Error "out of range"

let readPort text = parsePort text |> Result.bind checkRange

printfn "%A" (readPort "8080")
printfn "%A" (readPort "99999")
printfn "%A" (readPort "abc")
```

Output:
```text
Ok 8080
Error "out of range"
Error "not a number"
```

Question: What does Result.bind do when the step before it returned Error?
Answer: It skips the next function and passes the same Error on. The next function runs only when the step before gave Ok, so the first failure is what you get at the end.

## Units of measure catch wrong sums
You can attach a unit to a number type, such as `float<km>`. The compiler checks the units in every calculation, so adding kilometers to hours does not compile, and dividing them gives `km/h`. This catches a kind of mistake that tests can miss. Units exist only while the program compiles. At run time the value is a plain `float`, so there is no cost, but you also cannot ask a value for its unit. Data from a file or a C# library arrives without a unit, so attach it once at the edge, by multiplying by `1.0<km>`. Units help most in science, finance and engineering code.

```fsharp
[<Measure>] type km
[<Measure>] type h

let speed (distance: float<km>) (time: float<h>) = distance / time

let fromFile = 150.0
let result = speed (fromFile * 1.0<km>) 2.0<h>

printfn "%.1f" (float result)
```

Output:
```text
75.0
```

Question: Why do units of measure not slow a program down, and what limit comes with that?
Answer: The compiler checks them and then removes them, so at run time only plain numbers remain. For the same reason, a running program cannot look up a value's unit, and data from outside must be given one by hand.

# Advanced

## Cold async and hot task
F# has two ways to write asynchronous code. An `async { }` block only describes work. Nothing happens until you start it, and starting it twice runs it twice. It also passes a cancellation token to the inner steps for you. A `task { }` block makes a .NET task that starts at once, and reading its result twice gives the same value. Tasks usually cost less and fit C# libraries directly, so many web projects use `task`. With tasks you pass the cancellation token yourself. A common bug is creating an `async` value and never starting it, for example with `|> ignore`. The code compiles and does nothing.

```fsharp
let cold =
    async {
        printfn "async ran"
        return 1
    }

let hot =
    task {
        printfn "task ran"
        return 2
    }

printfn "after both"
let first = Async.RunSynchronously cold
printfn "%d" (first + hot.Result)
```

Output:
```text
task ran
after both
async ran
3
```

Question: You write saveOrder order |> ignore, where saveOrder returns an async value, and nothing is saved. Why?
Answer: An async value only describes the work and does not start it. Ignoring it throws the description away. You must await it inside another async block or start it, while a task would already be running.

## Writing F# that C# can call
F# and C# share the same runtime, but some F# shapes look strange from C#. Option values, F# lists, unions and curried functions all show up as special types or awkward calls. So keep them inside, and give the outer layer normal .NET shapes: classes, methods with arguments in brackets, `Task`, arrays or `IReadOnlyList`, and `Nullable` for a number that may be missing. In the other direction, a C# method can return `null` even where F# code does not expect it. Turn it into an option at the edge with `Option.ofObj`. File order matters too. F# compiles files from top to bottom, so code can only use what is defined above it. That makes circular dependencies rare.

```fsharp
namespace Shop

open System
open System.Threading.Tasks

type Catalog() =
    let find code = if code = "A1" then Some 25 else None

    member _.FindPrice(code: string) : Nullable<int> =
        find code |> Option.toNullable

    member _.LoadCodes() : Task<string[]> =
        Task.FromResult([| "A1"; "B2" |])
```

Question: What should you change at the edge of an F# library that C# code will call?
Answer: Expose normal .NET types and methods, such as arrays, Task and Nullable, and keep options, F# lists and curried functions inside. Also turn null values that come from C# into options where they enter.
