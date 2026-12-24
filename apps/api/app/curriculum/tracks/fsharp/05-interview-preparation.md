---
title: Interview preparation
level: advanced
---

## F# puzzles and short answers
F# interviews mix questions about functional ideas with questions about .NET. Interviewers want to see that you can explain the ideas in simple words, and that you know when not to use them.

### Answers to have ready

| Topic | The core |
|---|---|
| immutability | values do not change, so code is easier to follow and safe between threads |
| type inference | the compiler finds the types, and they are still checked |
| currying | a function with two parameters is a function that returns a function |
| record, union | "this and that", "this or that" |
| option, result | may be missing, may fail with a reason |
| `map`, `bind` | change the inside, chain steps that wrap |
| `seq` | lazy, may run again |
| async, task | cold, hot |
| tail call | recursion without a growing stack |
| units of measure | checked by the compiler, gone at run time |

### Puzzle 1: what does each line print?

```fsharp
let shadow () =
    let x = 5
    let f y = x + y
    let x = 100
    printfn "%d %d" (f 1) x

shadow ()

let items = [ 1, 2; 3, 4 ]
printfn "%d %d" items.Length (items |> List.sumBy fst)

let mutable a = 1
let b = a
a <- 9
printfn "%d %d" a b
```

Output:
```text
6 100
2 4
9 1
```

The second `let x` hides the first one, but `f` was built with the old `x`. Only commas between the numbers make pairs, so the list has two items. `b` got the value of `a`, not a link to it. This is allowed inside a function. At the top level of a file, two values with one name are an error.

### Puzzle 2: lazy sequences

```fsharp
let numbers =
    seq {
        for n in 1..3 do
            printf "[%d]" n
            n * 10
    }

let first = Seq.head numbers
let total = Seq.sum numbers
printfn ""
printfn "%d %d" first total
let stored = Seq.toList numbers
printfn ""
printfn "%d" (List.sum stored + List.sum stored)
```

Output:
```text
[1][1][2][3]
10 60
[1][2][3]
120
```

`Seq.head` asks for one item, so the code runs only until the first value. `Seq.sum` starts from the beginning. After `toList`, the values are stored, and nothing runs again.

### Puzzle 3: partial application and effects

```fsharp
let log level =
    printf "(create) "
    fun message -> printfn "%s: %s" level message

let warn = log "WARN"
warn "disk"
warn "memory"

let addLine a b =
    printf "+"
    a + b
let half = addLine 1
printfn "%d %d" (half 1) (half 2)
```

Output:
```text
(create) WARN: disk
WARN: memory
++2 3
```

`log` has one parameter and returns a function. Its first line runs once, when `warn` is created. `addLine` has two parameters, and its body runs only when both are there.

### Puzzle 4: patterns

```fsharp
let limit = 10
let check n =
    match n with
    | limit -> $"got {limit}"

let kind items =
    match items with
    | [] | [ _ ] -> "short"
    | a :: b :: _ when a = b -> "starts with a pair"
    | _ :: rest -> $"{rest.Length} more"

printfn "%s" (check 3)
printfn "%s, %s, %s" (kind [ 1 ]) (kind [ 2; 2; 3 ]) (kind [ 1; 2; 3 ])
```

Output:
```text
got 3
short, starts with a pair, 2 more
```

A lower-case name in a pattern takes the value. It does not compare with the `limit` outside. Use `when n = limit`, or mark a constant with `[<Literal>]` and an upper-case name.

### Puzzle 5: equality

```fsharp
type Point = { X: int; Y: int }
type Node(name: string) =
    member _.Name = name

printfn "%b" ({ X = 1; Y = 2 } = { X = 1; Y = 2 })
printfn "%b" (Node "a" = Node "a")
printfn "%b" ([ 1; 2 ] = [ 1; 2 ])
printfn "%b" ([| 1; 2 |] = [| 1; 2 |])
printfn "%b" ((Some 1, "a") < (Some 2, "a"))
```

Output:
```text
true
false
true
true
true
```

Records, lists, arrays, tuples and options compare by content with `=`. A class compares by identity. The `Equals` method of an array, which C# uses, also compares identity. So the F# operator `=` and C# can disagree about arrays.

### Puzzle 6: types as an answer

Say the types of these functions without a computer:

```fsharp
let a x = x
let b f x = f (f x)
let c f g x = g (f x)
let d list = List.map (fun (k, v) -> v, k) list
printfn "%d" (b (c a ((+) 3)) 1)
printfn "%A" (d [ 1, "x" ])
```

Output:
```text
7
[("x", 1)]
```

`a` is `'a -> 'a`. `b` is `('a -> 'a) -> 'a -> 'a`. `c` is `('a -> 'b) -> ('b -> 'c) -> 'a -> 'c`, the same as `>>`. `d` is `('a * 'b) list -> ('b * 'a) list`. Follow what goes in and what comes out, and give the same letter to parts that must fit.

### Exercise

Explain `List.fold (fun acc x -> x :: acc) [] [ 1; 2; 3 ]` step by step. What is it? Then write `map` with `List.foldBack`.

### Solution

```fsharp
printfn "%A" (List.fold (fun acc x -> x :: acc) [] [ 1; 2; 3 ])

let map f list = List.foldBack (fun x acc -> f x :: acc) list []
printfn "%A" (map (fun n -> n * n) [ 1; 2; 3 ])
```

Output:
```text
[3; 2; 1]
[1; 4; 9]
```

The running value is `[]`, `[1]`, `[2; 1]`, `[3; 2; 1]`, so this is `List.rev`. `foldBack` starts at the end, so putting each item in front keeps the order. Its function takes the item first and the running value second.

### Key points

- `let` binds once, and a later `let` with the same name hides and does not change.
- Commas make tuples, and semicolons separate items.
- A name in a pattern takes the value and never compares.
- `=` compares content for F# data and identity for classes.
- Read types from left to right, and the last one is the result.

### Questions

Question: What does "functional first" mean for F#?
Answer: Functions, immutable values and expressions are the normal style, and the language makes them short. It also has classes, loops and mutable variables for libraries and for speed. So you choose, but the easy way is the functional one.

Question: What is a higher-order function?
Answer: A function that takes a function as an argument or returns one. List.map, List.fold and >> are examples. They let you write the general form once and pass the specific part in.

Question: What is a pure function, and why does it matter?
Answer: Its result depends only on its arguments, and it changes nothing outside. It is easy to test, can run in parallel, and a call can be replaced by its result. A program needs effects too, so keep them at the edge.

Question: What is the difference between fold and reduce?
Answer: fold gets a start value, whose type may differ from the items, and works for an empty list. reduce uses the first item as the start, so the result has the type of the items and an empty list raises an error.

## F# scenarios with full answers
These tasks show how you think in types. Begin with the types, say them aloud, and write the functions after that.

### Task 1: model a rule

"A discount is a percentage, a fixed amount, or 'buy 3, pay 2'. Compute the price. Discounts never make a price negative."

```fsharp
type Discount =
    | Percent of int
    | Amount of decimal
    | ThreeForTwo

let priceOf (unitPrice: decimal) quantity discount =
    let full = unitPrice * decimal quantity
    match discount with
    | None -> full
    | Some (Percent p) -> full * decimal (100 - p) / 100M
    | Some (Amount a) -> max 0M (full - a)
    | Some ThreeForTwo -> full - unitPrice * decimal (quantity / 3)

[ None; Some (Percent 10); Some (Amount 50M); Some ThreeForTwo ]
|> List.iter (fun d -> printfn "%.2f" (priceOf 10M 4 d))
```

Output:
```text
40.00
36.00
0.00
30.00
```

Say what you would ask: can discounts be combined, can a percentage be above 100, how is a price rounded? If the answer to the first is yes, the type becomes a list and the order starts to matter. A `Percent` above 100 should be refused by a `create` function, not handled in each calculation.

### Task 2: group events into sessions

"Given the minutes of clicks, sorted, group them into sessions. A gap of more than 10 minutes starts a new one."

```fsharp
let sessions gap clicks =
    let add click groups =
        match groups with
        | (next :: _ as group) :: rest when next - click <= gap ->
            (click :: group) :: rest
        | _ -> [ click ] :: groups
    List.foldBack add clicks []

printfn "%A" (sessions 10 [ 1; 4; 9; 25; 30; 60 ])
printfn "%A" (sessions 10 [])
```

Output:
```text
[[1; 4; 9]; [25; 30]; [60]]
[]
```

`foldBack` starts with the last click, so each click only looks at the group that is in front. `(next :: _ as group)` takes the first item and names the whole group too. Mention the cost: one pass, and memory for the result. For an endless stream you would go forward and give out each session as soon as it is complete.

### Scenario 1: bring F# into a C# team

"Your team writes C#. You think F# would help. How do you go on?"

Pick one part where F# is clearly better: rules with many cases, calculations, or reading odd file formats. Make it a library in the same solution, with an outer layer of normal methods, so that C# callers see nothing unusual. Give it good tests, and let two colleagues work on it with you, because code that only one person can read is a risk. Agree on a small part of the language: records, unions, `Result`, pipes. Leave clever operators and self-made computation expressions out. An honest answer also names the costs: fewer developers know F#, and some .NET tools support C# better.

### Scenario 2: a slow report

"An F# job takes 20 minutes for two million rows."

Measure with a profiler first. Typical findings are `list @ [ item ]` in a loop, which copies the list each time, `List.length` or access by index on a long list, a lazy `seq` that reads the source several times, and `sprintf` in a hot loop. The answers are to add at the front and reverse once, to use arrays or `ResizeArray` inside the function, to store the sequence once, and to use `String.Concat` or a `StringBuilder`. Then a `Dictionary` for lookups, and `Array.Parallel.map` for heavy calculations that do not depend on each other. Local changeable data is fine in F# when the function still looks pure from outside.

### Scenario 3: errors in a web service

"How do you handle errors from the request to the database?"

Turn the request into a domain type at the border, and collect all input problems for the answer 400. The rules return `Result` with a union of business problems, and one function maps each case to a status code, such as 404 or 409. The compiler checks that none is missing. Database and network failures stay exceptions. One handler at the top logs them and answers 500. Use a builder for tasks with results, so that the steps read in order.

### Scenario 4: review this code

"What would you say about this?"

```fsharp
let mutable result = []
for order in orders do
    if order.Paid = true then
        result <- result @ [ order.Total ]
let total = List.sum result
```

It works, and it is slow and long. `result @ [ x ]` copies the list in every round, so the time grows with the square of the number of orders. `= true` adds nothing. The same in F# style:

```fsharp
type Order = { Paid: bool; Total: decimal }

let orders = [ { Paid = true; Total = 5M }; { Paid = false; Total = 9M }
               { Paid = true; Total = 2M } ]
let total = orders |> List.filter (fun o -> o.Paid) |> List.sumBy (fun o -> o.Total)
printfn "%M" total
```

Output:
```text
7
```

Explain the reason kindly, and check that a test exists before the change.

### Exercise

"Write a function that checks a password: at least 8 characters, a digit and an upper-case letter. Return all broken rules." Write the types first.

### Solution

```fsharp
type Rule =
    | TooShort
    | NoDigit
    | NoUpper

let check (password: string) =
    let rules =
        [ TooShort, password.Length >= 8
          NoDigit, Seq.exists System.Char.IsDigit password
          NoUpper, Seq.exists System.Char.IsUpper password ]
    rules |> List.choose (fun (rule, ok) -> if ok then None else Some rule)

printfn "%A" (check "abc")
printfn "%A" (check "Garden77x")
```

Output:
```text
[TooShort; NoDigit; NoUpper]
[]
```

The rules are data, so a new rule is one line. A text is a sequence of characters, and that is why `Seq.exists` works. The union leaves the wording to the user interface, which may speak several languages.

### Key points

- Say the types before you write functions.
- Name the cost: copies of lists, repeated sequences, memory.
- F# enters a C# team best as a library with a normal .NET surface.
- Business problems are `Result` values, and technical failures are exceptions.

### Questions

Question: When would you advise against F#?
Answer: When nobody else in the team wants to learn it, when the work is mostly screens with designers and tools made for C#, or when a library supports only C#. The rules may still be a small F# library in such a system.

Question: Is mutable data forbidden in F#?
Answer: No. Local mutable variables and arrays are fine inside a function when they make it faster or clearer, as long as callers cannot see them. Shared mutable state between functions or threads is what you should avoid.

Question: How does F# code become fast?
Answer: Measure first. Use arrays for large numeric data, a Dictionary for lookups, struct records for many small values, and avoid appending to lists and formatting text in hot loops. The code compiles to the same machine code path as C#, so a well-written loop has a similar speed.

Question: How do you explain a monad in one minute?
Answer: It is a type that wraps a value with something extra, such as "may be missing", "may fail" or "comes later", together with a function that chains steps on the inside. bind does the chaining, and let! in a computation expression is a readable way to write it.
