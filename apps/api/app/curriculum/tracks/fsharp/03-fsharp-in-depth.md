---
title: F# in depth
level: advanced
---

## Units of measure, generics and types that forbid mistakes
The best bug is one that does not compile. This lesson shows three ways in which types can rule out mistakes.

### Units of measure

You can attach a unit to a number type, such as `float<km>`. The compiler checks the units in every calculation.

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

`speed` returns `float<km/h>`. Adding kilometers to hours does not compile, and neither does passing the arguments in the wrong order. Units exist only while the program compiles. At run time the value is a plain `float`, so there is no cost, but you also cannot ask a value for its unit. Data from a file arrives without one, so attach it once at the edge, by multiplying by `1.0<km>`. Units also work for money and counts, for example `decimal<EUR>`. They stop you from adding euros to rupees, and they do not know exchange rates.

### Make wrong states impossible

Look at this record: `{ Email: string; Verified: bool; VerifiedAt: DateTime option }`. It allows nonsense, such as "not verified" with a date. Every function must check for that. Describe the real situations with a union:

```fsharp
type Contact =
    | Unverified of email: string
    | Verified of email: string * year: int

let mayOrder contact =
    match contact with
    | Verified (_, year) when year >= 2025 -> true
    | Verified _
    | Unverified _ -> false

printfn "%b" (mayOrder (Verified ("mina@example.com", 2026)))
printfn "%b" (mayOrder (Unverified "omar@example.com"))
```

Output:
```text
true
false
```

Now a date without verification cannot be written at all. Ask for each type: which combinations exist in reality? If a field is empty "when the other one is false", you probably want a union.

### Check once, trust later

Some rules are about the content, such as "between 1 and 100". Hide the constructor, and offer one function that checks.

```fsharp
module Sales =
    type Percent = private Percent of int

    module Percent =
        let create n =
            if n >= 0 && n <= 100 then Ok (Percent n)
            else Error $"{n} is not a percent"
        let value (Percent n) = n

    let discount (price: int) percent =
        price * (100 - Percent.value percent) / 100

for n in [ 20; 120 ] do
    match Sales.Percent.create n with
    | Ok p -> printfn "%d" (Sales.discount 50 p)
    | Error text -> printfn "%s" text
```

Output:
```text
40
120 is not a percent
```

`private` on the cases means that only the module can build a `Percent`. Everyone else must go through `create`. So `discount` needs no check: if it has a `Percent`, the value is good. This idea is often called "parse, do not validate". You turn raw input into a type that proves the check.

### Generics

If a function does not care about the type of its data, F# makes it **generic** by itself. A type parameter is written with a quote, `'T` or `'a`.

```fsharp
type Tree<'T> =
    | Leaf
    | Node of Tree<'T> * 'T * Tree<'T>

let rec insert x tree =
    match tree with
    | Leaf -> Node (Leaf, x, Leaf)
    | Node (left, v, right) when x < v -> Node (insert x left, v, right)
    | Node (left, v, right) when x > v -> Node (left, v, insert x right)
    | Node _ -> tree

let rec toList tree =
    match tree with
    | Leaf -> []
    | Node (left, v, right) -> toList left @ [ v ] @ toList right

let build items = List.fold (fun tree x -> insert x tree) Leaf items
printfn "%A" (build [ 5; 2; 8; 2 ] |> toList)
printfn "%A" (build [ "pear"; "fig" ] |> toList)
```

Output:
```text
[2; 5; 8]
["fig"; "pear"]
```

`insert` has the type `'a -> Tree<'a> -> Tree<'a>` with the condition `'a: comparison`, because it uses `<`. The compiler found this alone. A function type cannot be compared, so a tree of functions is refused.

One message puzzles many people: **value restriction**. `let empty = List.map id []` fails with "Value restriction", because a value that is the result of a call cannot stay generic. Give it a type, or make it a function by adding a parameter.

### inline

Operators such as `+` work on many number types, but a normal function must decide for one. `inline` puts the code of the function at the place of the call, so each call can use its own type.

```fsharp
let inline square x = x * x

printfn "%d" (square 7)
printfn "%.2f" (square 1.5)
printfn "%M" (square 0.1M)
```

Output:
```text
49
2.25
0.01
```

Without `inline`, the first call would fix the type as `int`, and the other two would not compile. This is a tool for small number libraries. The error messages become hard to read, so do not use `inline` without a reason.

### Exercise

Model a parcel that is `Packed` with a weight in kilograms, `Shipped` with a tracking code or `Delivered` with a name. Use a unit for the weight. Write `track`, which gives the code if there is one.

### Solution

```fsharp
[<Measure>] type kg

type Parcel =
    | Packed of weight: float<kg>
    | Shipped of code: string
    | Delivered of receiver: string

let track parcel =
    match parcel with
    | Shipped code -> Some code
    | Packed _
    | Delivered _ -> None

[ Packed 2.5<kg>; Shipped "X7"; Delivered "Lena" ]
|> List.choose track
|> printfn "%A"
```

Output:
```text
["X7"]
```

With one record and three optional fields, a delivered parcel without a receiver would be possible. Here it is not.

### Key points

- Units of measure are checked by the compiler and disappear at run time.
- Use a union so that impossible combinations cannot be written.
- A private constructor with a `create` function proves that a value was checked.
- Generic types use `'T`, and the compiler finds conditions such as `comparison`.

### Questions

Question: What happens to units of measure when the program runs?
Answer: They are gone. The compiler checks them and then removes them, so the value is a normal number without any cost, and the program cannot look up the unit of a value.

Question: What does "make illegal states unrepresentable" mean?
Answer: You choose types in which wrong combinations cannot be built. For example, a union with Unverified and Verified with a date replaces a flag and an optional date. Checks and tests for the impossible cases are then not needed.

Question: How do you make sure that an email value has always been checked?
Answer: Define a type with a private constructor and one create function that returns a Result. Other code can only get a value through create, so every function that receives the type can trust it.

Question: What is the value restriction?
Answer: The compiler does not let a value that is computed by a call stay generic, because that would be unsafe with changeable data. Add a type annotation, or turn the value into a function with an explicit parameter.

## Computation expressions and active patterns
Two features make F# code read like the problem. A **computation expression** hides the steps between lines, and an **active pattern** lets you invent your own patterns.

### The problem

Three steps can fail, and the last one needs the results of all. With `Result.bind` you must nest functions, and the code moves to the right with every step. What you want to write is "get a, get b, use both, and stop at the first error".

```fsharp
type ResultBuilder() =
    member _.Bind(result, next) = Result.bind next result
    member _.Return value = Ok value
    member _.ReturnFrom result = result

let result = ResultBuilder()

let number name (text: string) =
    match System.Int32.TryParse text with
    | true, n -> Ok n
    | _ -> Error $"{name} is not a number"

let total price quantity =
    result {
        let! p = number "price" price
        let! q = number "quantity" quantity
        let sum = p * q
        return sum
    }

printfn "%A" (total "20" "3")
printfn "%A" (total "20" "three")
```

Output:
```text
Ok 60
Error "quantity is not a number"
```

`let!` (say "let bang") means: take the value out if it is `Ok`, and otherwise leave the block with the error. `let` without `!` is a normal value. `return` wraps the final result.

### How it works

The compiler turns the block into calls of methods on the object `result`. `let! p = x` followed by more code becomes `result.Bind(x, fun p -> ...the rest...)`, and `return s` becomes `result.Return s`. So a computation expression is only another way to write nested functions. The class that offers the methods is called a **builder**.

| In the block | Method |
|---|---|
| `let! x = e` | `Bind` |
| `return e` | `Return` |
| `return! e` | `ReturnFrom` |
| `do! e` | `Bind` with `unit` |
| `yield e` | `Yield` |
| `for`, `while` | `For`, `While` |

You already used builders without knowing it. `seq { }`, `async { }`, `task { }` and `query { }` are computation expressions. In real projects take the `result` builder from a package such as FsToolkit.ErrorHandling. It also has versions that combine `Result` with `async` and `task`.

Functional programmers call a type with such a `Bind` and `Return` a **monad**. For an interview, this sentence is enough: it is a common shape for chaining steps where each step adds something, such as "may fail" or "takes time".

### Active patterns

A pattern can call your own function. A **partial** active pattern may fit or not, and it returns an option.

```fsharp
let (|Int|_|) (text: string) =
    match System.Int32.TryParse text with
    | true, n -> Some n
    | _ -> None

let (|Prefix|_|) (start: string) (text: string) =
    if text.StartsWith start then Some (text.Substring start.Length) else None

let run command =
    match command with
    | "quit" -> "bye"
    | Prefix "add " (Int n) -> $"adding {n}"
    | Prefix "say " words -> words.ToUpper()
    | Int _ -> "a number alone"
    | _ -> "unknown"

[ "add 5"; "say hi"; "12"; "add x"; "quit" ]
|> List.iter (fun c -> printfn "%s" (run c))
```

Output:
```text
adding 5
HI
a number alone
unknown
bye
```

The strange brackets around the name are called banana clips. `|_|` says that the pattern may not fit. `Prefix` takes an extra argument, and its result goes into the next pattern, here `Int n`. The `match` now looks like a description of the commands.

A **complete** active pattern sorts every value into one of a few groups, up to seven:

```fsharp
let (|Cold|Mild|Hot|) degrees =
    if degrees < 10 then Cold
    elif degrees < 25 then Mild
    else Hot (degrees - 25)

let advice degrees =
    match degrees with
    | Cold -> "coat"
    | Mild -> "jacket"
    | Hot extra -> $"shirt, {extra} above limit"

printfn "%s; %s; %s" (advice 4) (advice 20) (advice 31)
```

Output:
```text
coat; jacket; shirt, 6 above limit
```

The compiler knows that these are all the groups, so it warns when one is missing.

### Use them with care

An active pattern is a function call, and it may run several times in one `match`. Do not put slow work or effects inside. If a pattern is used once, a normal function or `when` is simpler. The same is true for your own computation expression: a new keyword-like block is something that every reader must learn. Use known ones first.

### Exercise

Write an `option` builder with `Bind` and `Return`. Use it for `initials`: it takes a `Map` with `first` and `last` and gives the two first letters, or `None` if one is missing.

### Solution

```fsharp
type OptionBuilder() =
    member _.Bind(value, next) = Option.bind next value
    member _.Return value = Some value

let option = OptionBuilder()

let initials person =
    option {
        let! (first: string) = Map.tryFind "first" person
        let! (last: string) = Map.tryFind "last" person
        return $"{first[0]}{last[0]}"
    }

printfn "%A" (initials (Map [ "first", "Mina"; "last", "Larsen" ]))
printfn "%A" (initials (Map [ "first", "Omar" ]))
```

Output:
```text
Some "ML"
None
```

The builder is almost the same as the one for `Result`. Only the type that it chains is different.

### Key points

- `let!` takes a value out of its wrapper or stops, and `return` wraps the result.
- The compiler turns the block into calls of `Bind` and `Return` on a builder object.
- `seq`, `async` and `task` are computation expressions too.
- A partial active pattern returns an option, and a complete one sorts all values.

### Questions

Question: What does let! do inside a result block?
Answer: It calls Bind of the builder. For Ok the value is given a name and the rest of the block runs. For Error the rest is skipped and the error becomes the result of the whole block.

Question: What is a computation expression, explained to a C# developer?
Answer: It is a block whose special keywords the compiler translates into method calls of a builder object. async and await in C# are one fixed version of this idea. In F# the same mechanism serves async, tasks, sequences, results and your own types.

Question: When would you write an active pattern?
Answer: When the same way of looking at data appears in several matches, for example parsing text commands or classifying values. It gives the test a name and lets it combine with other patterns. For a single use, a when condition is enough.

Question: Is an active pattern checked for completeness?
Answer: A complete one, such as (|Cold|Mild|Hot|), is checked, and the compiler warns about a missing group. A partial one, with |_|, may not fit, so you always need another case behind it.

## Cold async and hot task
A program that waits for a network or a disk should not hold a thread while it waits. F# has two ways to write such **asynchronous** code, and interviews like to ask about the difference.

- `async { }` is F#'s own form. The block only **describes** work. Nothing happens until you start it, and starting it twice runs it twice.
- `task { }` makes a .NET `Task`, as C# does. It **starts at once**, and reading its result twice gives the same value.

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

"task ran" comes first, although nobody asked for the result yet. "async ran" comes only when `RunSynchronously` starts the work. That function blocks the thread, so use it only at the edge of a console program or in a script.

> A common bug is creating an `async` value and never starting it: `saveOrder order |> ignore`. The code compiles and does nothing.

### Wait inside a block

`let!` waits for a result without blocking the thread. `do!` waits for work without a result. `use!` waits and then disposes at the end.

```fsharp
open System.Threading.Tasks

let load (name: string) =
    task {
        do! Task.Delay 5
        if name = "" then failwith "no name"
        return name.Length
    }

let total =
    task {
        let! a = load "web"
        let! b = load "gateway"
        try
            let! c = load ""
            return a + b + c
        with e ->
            printfn "caught: %s" e.Message
            return a + b
    }

printfn "%d" total.Result
```

Output:
```text
caught: no name
10
```

The code reads like normal code, and `try` works across the waiting. Here `load "gateway"` starts only after `load "web"` has finished.

### Several at the same time

When the parts do not need each other, start them all and then wait for all.

```fsharp
open System.Threading.Tasks

let price item =
    async {
        do! Async.Sleep (30 - item * 10)
        return item * 100
    }

let prices = [ 1; 2; 3 ] |> List.map price |> Async.Parallel
printfn "%A" (Async.RunSynchronously prices)

let work = task {
    let jobs = [ for n in 1..3 -> task {
                    do! Task.Delay 5
                    return n * n } ]
    let! results = Task.WhenAll jobs
    return Array.sum results
}
printfn "%d" work.Result
```

Output:
```text
[|100; 200; 300|]
14
```

`Async.Parallel` gives the results in the order of the list, not in the order in which they finish. It has a second form with a limit, `Async.Parallel (jobs, 10)`, which is important: a thousand requests at once can break the other side.

### Cancel

`async` passes a **cancellation token** to all inner steps without your help. `Async.Start (work, token)` stops at the next `let!` or `do!` when the token is canceled. With `task`, you pass the token yourself: `client.GetAsync(url, token)`.

### Which one?

| Point | `async` | `task` |
|---|---|---|
| starts | when you say so | at once |
| run it again | yes | no, the result is stored |
| cancellation | passed on for you | you pass the token |
| cost per call | higher | lower |
| fits C# libraries | through `Async.AwaitTask` | directly |

Web projects mostly use `task`, because all .NET libraries return tasks. `async` is good for describing work that is started later, limited or repeated. Convert with `Async.AwaitTask` and `Async.StartAsTask`.

One detail: a very long recursion or loop with `return!` is safe in `async` and can use up memory in `task`. In a `task`, write a `while` loop.

### Agents

When several threads must change one state, do not share a variable. F# has the `MailboxProcessor`, called an **agent**: a loop with a queue in front. It handles one message after another, so its state needs no lock.

```fsharp
type Message =
    | Add of int
    | Get of AsyncReplyChannel<int>

let counter =
    MailboxProcessor.Start(fun inbox ->
        let rec loop total =
            async {
                let! message = inbox.Receive()
                match message with
                | Add n -> return! loop (total + n)
                | Get reply ->
                    reply.Reply total
                    return! loop total
            }
        loop 0)

[ 1..100 ] |> List.map (fun n -> async { counter.Post (Add n) })
|> Async.Parallel |> Async.RunSynchronously |> ignore
printfn "%d" (counter.PostAndReply Get)
```

Output:
```text
5050
```

A hundred pieces of work send messages in any order, and the sum is always right. For large systems with many workers, .NET's `Channel` is a common alternative.

### Exercise

Write `retry times work` for a function `work: int -> Async<int>` that gets the number of the try. It runs again after an exception, up to `times` tries, and prints each failure.

### Solution

```fsharp
let retry times (work: int -> Async<int>) =
    let rec loop attempt =
        async {
            let! outcome = Async.Catch (work attempt)
            match outcome with
            | Choice1Of2 value -> return value
            | Choice2Of2 e when attempt < times ->
                printfn "try %d: %s" attempt e.Message
                return! loop (attempt + 1)
            | Choice2Of2 e -> return raise e
        }
    loop 1

let unstable attempt =
    async { return if attempt < 3 then failwith "offline" else attempt * 10 }

printfn "%d" (retry 5 unstable |> Async.RunSynchronously)
```

Output:
```text
try 1: offline
try 2: offline
30
```

Because `async` is cold, calling `work attempt` again really runs it again. `Async.Catch` turns an exception into a value. With a `Task` as the argument, a retry would only read the stored failure again.

### Key points

- `async` describes work, and `task` starts it at once.
- `let!` waits without blocking, while `.Result` and `RunSynchronously` block.
- Start independent work together with `Async.Parallel` or `Task.WhenAll`, with a limit.
- An agent protects state by handling one message at a time.

### Questions

Question: You write saveOrder order |> ignore, where saveOrder returns an async value, and nothing is saved. Why?
Answer: An async value only describes the work and does not start it. Ignoring it throws the description away. You must await it inside another async block or start it, while a task would already be running.

Question: What are the main differences between async and task in F#?
Answer: async is cold, can be started many times and passes the cancellation token on. task is hot, runs once, is cheaper and is the normal type of .NET libraries. Most web code uses task, and async is used to describe and combine work.

Question: How do you call ten services without waiting for one after another?
Answer: Create the ten pieces of work first and wait for them together, with Async.Parallel for async or Task.WhenAll for tasks. Two let! lines in a row run one after another. For large numbers, set a limit.

Question: What problem does MailboxProcessor solve?
Answer: It lets many threads change one state without locks. They send messages to a queue, and one loop handles them one by one, so two changes can never overlap.

## Classes, interfaces and working with C#
F# and C# share the same runtime. You can use any C# library, and C# can use yours. For both directions, you must know how F# handles objects.

### Classes

```fsharp
type Account(owner: string, start: decimal) =
    let mutable balance = start
    do if start < 0M then invalidArg (nameof start) "negative"

    member _.Owner = owner
    member _.Balance = balance
    member val Note = "" with get, set
    member _.Deposit amount = balance <- balance + amount
    new(owner) = Account(owner, 0M)
    static member Empty = Account "nobody"

let account = Account("Mina", 10M)
account.Deposit 5M
account.Note <- "first"
printfn "%s %M %s" account.Owner account.Balance account.Note
printfn "%M" (Account "Omar").Balance
```

Output:
```text
Mina 15 first
0
```

The brackets after the name are the **main constructor**. `let` inside a class is private. `do` runs when an object is created. `member val` is a property with storage, and `with get, set` lets others change it. `new` adds another constructor, which must call the main one. You do not need the word `new` to create an object, except as a hint for things that must be disposed.

### Interfaces and object expressions

```fsharp
type IClock =
    abstract Hour: int

type IGreeter =
    abstract Greet: name: string -> string

type Greeter(clock: IClock) =
    interface IGreeter with
        member _.Greet name =
            if clock.Hour < 12 then $"Good morning, {name}" else $"Hello, {name}"

let at hour = { new IClock with member _.Hour = hour }

let greeter = Greeter(at 9) :> IGreeter
printfn "%s" (greeter.Greet "Asha")
printfn "%s" ((Greeter(at 15) :> IGreeter).Greet "Asha")
```

Output:
```text
Good morning, Asha
Hello, Asha
```

F# implements interfaces **explicitly**. The method is visible only through the interface, so you convert with `:>`. `{ new IClock with ... }` is an **object expression**: an object of an interface without a class. It is perfect for tests. For one operation, a plain function parameter, such as `getHour: unit -> int`, is simpler than an interface.

`:>` goes up to a parent type and is checked by the compiler. `:?>` goes down and is checked at run time, so it can fail.

Use classes when a library wants them, when something holds a resource, or when state is really needed. For rules and data, records, unions and functions are shorter and safer.

### Use C# libraries

```fsharp
open System
open System.Collections.Generic

let table = Dictionary<string, int>()
table["a"] <- 1
match table.TryGetValue "b" with
| true, n -> printfn "%d" n
| _ -> printfn "no b"

let evens = List<int>([ 1; 2; 3; 4 ]).FindAll(fun n -> n % 2 = 0)
printfn "%d" evens.Count

let fromOutside: string = null
printfn "%A" (Option.ofObj fromOutside)
printfn "%s" (String.Join("-", [| "x"; "y" |]))
```

Output:
```text
no b
2
None
x-y
```

An F# `fun` becomes a C# delegate when a method expects one. The name `List<int>` with `System.Collections.Generic` open means the C# list, which F# itself calls `ResizeArray<int>`. A C# method can return `null` where F# code does not expect it. Turn it into an option at the edge. Newer F# versions can also track null for you if the project sets `<Nullable>enable</Nullable>`.

### Write F# that C# can call

Some F# shapes look strange from C#: options, F# lists, unions and curried functions show up as special types. Keep them inside, and give the outer layer normal .NET shapes.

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

| Inside | At the border |
|---|---|
| `'T option` | `Nullable<T>`, or a `Try...` method |
| F# list | array or `IReadOnlyList<T>` |
| `Async<'T>` | `Task<T>` |
| `a -> b -> c` | a method with `(a, b)` |
| function value | `Func<...>` or `Action<...>` |
| union | an interface, or methods that answer questions |

F# records are fine for C#. It sees a class with read-only properties and a constructor. Put `[<CLIMutable>]` on a record if an old serializer or database tool needs a constructor without arguments.

### Equality and references

Records, unions, tuples and F# lists compare by content. Classes compare by identity unless you override `Equals`. `obj.ReferenceEquals(a, b)` asks for the same object. A record with a function or a class inside may not support `=`, and the compiler tells you.

### Exercise

Write an interface `IStore` with `Save: string -> unit` and `Count: int`. Give an object expression that keeps the texts in a list in memory, and use it in a function `import` that saves all non-empty lines.

### Solution

```fsharp
type IStore =
    abstract Save: string -> unit
    abstract Count: int

let memoryStore () =
    let items = ResizeArray<string>()
    { new IStore with
        member _.Save text = items.Add text
        member _.Count = items.Count }

let import (store: IStore) (text: string) =
    for line in text.Split '\n' do
        if line.Trim() <> "" then store.Save line

let store = memoryStore ()
import store "a\n\nb\n"
printfn "%d" store.Count
```

Output:
```text
2
```

`items` lives inside the function and is reachable only through the two members. `import` does not know which store it uses, so a test needs no database.

### Key points

- A class has its main constructor in the first line, and `let` inside is private.
- Interfaces are implemented explicitly, and an object expression implements one without a class.
- Turn nulls from C# into options where they enter.
- For C# callers, offer methods, arrays, `Task` and `Nullable`.

### Questions

Question: What should you change at the edge of an F# library that C# code will call?
Answer: Expose normal .NET types and methods, such as arrays, Task and Nullable, and keep options, F# lists and curried functions inside. Also turn null values that come from C# into options where they enter.

Question: Why can you not call an interface method directly on an F# object?
Answer: F# implements interfaces explicitly, so the members belong to the interface and not to the class. Convert with obj :> IName, or write the function parameter with the interface type, and the conversion happens at the call.

Question: What is an object expression?
Answer: It is { new IName with member ... }, an object that implements an interface or overrides a class without a named type. It is useful for small adapters and for fakes in tests, and it can use the variables around it.

Question: What is the difference between :> and :?> ?
Answer: :> converts to a parent type or interface, is always safe and is checked by the compiler. :?> converts to a more specific type at run time and raises InvalidCastException when the object is of another type.
