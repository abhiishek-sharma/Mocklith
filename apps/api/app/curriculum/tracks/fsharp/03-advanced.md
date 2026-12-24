---
title: In depth
level: advanced
---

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

### Key points

- An async value only describes the work and does not start it.

### Questions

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

### Key points

- Expose normal .NET types and methods, such as arrays, Task and Nullable, and keep options, F# lists and curried functions inside.

### Questions

Question: What should you change at the edge of an F# library that C# code will call?
Answer: Expose normal .NET types and methods, such as arrays, Task and Nullable, and keep options, F# lists and curried functions inside. Also turn null values that come from C# into options where they enter.
