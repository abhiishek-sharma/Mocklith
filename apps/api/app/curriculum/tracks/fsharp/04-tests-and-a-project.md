---
title: Tests and a project
level: advanced
---

## Testing F# with xUnit and properties
F# code is pleasant to test. A function that gets values and returns a value needs no setup and no mocks. So the first rule is about design: keep the rules in such **pure** functions, and keep files, clocks and networks in a thin layer around them.

### A test project

```bash
dotnet new xunit -lang F# -o tests/Shop.Tests
dotnet add tests/Shop.Tests reference src/Shop.Core
dotnet test
```

The function to test:

```fsharp
module Shop.Pricing

let shipping (total: decimal) country =
    match country with
    | "IN" when total >= 500M -> 0M
    | "IN" -> 40M
    | _ -> 300M
```

The tests:

```fsharp
module Shop.PricingTests

open Xunit
open Shop.Pricing

[<Fact>]
let ``a large order in India ships for free`` () =
    Assert.Equal(0M, shipping 500M "IN")

[<Theory>]
[<InlineData(499, "IN", 40)>]
[<InlineData(0, "IN", 40)>]
[<InlineData(9000, "DE", 300)>]
let ``shipping has a fixed price otherwise`` (total: int, country, fee: int) =
    Assert.Equal(decimal fee, shipping (decimal total) country)
```

A name in double backticks may contain spaces, so a test name can be a sentence. `[<Fact>]` marks one test, and `()` makes it a function. `[<Theory>]` runs the test once for each line of data. Attributes cannot hold `decimal`, so the test converts.

| Check | Meaning |
|---|---|
| `Assert.Equal(expected, actual)` | equal content, also for records, unions and F# lists |
| `Assert.True(condition)` | true |
| `Assert.Empty(list)` | no items |
| `Assert.Throws<ArgumentException>(fun () -> f 1 \|> ignore)` | raises this error |

Because records and unions compare by content, you can check a complete result in one line: `Assert.Equal(Ok { Name = "pen"; Quantity = 2 }, parse "pen 2")`. There is no need to check field by field. Some teams use packages such as Unquote, where you write `test <@ shipping 500M "IN" = 0M @>` and a failure shows each step.

### Fakes are functions

If the code needs the outside world, pass it as a function.

```fsharp
type Bill = { Owner: string; DueDay: int }

let remind (today: int) (send: string -> unit) bills =
    bills
    |> List.filter (fun bill -> bill.DueDay < today)
    |> List.iter (fun bill -> send bill.Owner)

let sent = ResizeArray<string>()
remind 10 sent.Add [ { Owner = "Mina"; DueDay = 9 }
                     { Owner = "Omar"; DueDay = 10 } ]
printfn "%A" (List.ofSeq sent)
```

Output:
```text
["Mina"]
```

The real program passes the current day and a function that sends mail. The test passes a fixed day and a list that remembers. No library for mocks is needed.

### Property tests

An example test checks the cases that you thought of. A **property test** states a rule that must hold for **all** input, and the library FsCheck tries a hundred random values. If one breaks the rule, FsCheck makes the input smaller and shows the simplest one that still fails.

```fsharp
open FsCheck.Xunit

[<Property>]
let ``reversing twice gives the same list`` (items: int list) =
    List.rev (List.rev items) = items

[<Property>]
let ``a saved order can be read again`` (name: string) (quantity: int) =
    let order = { Name = name; Quantity = quantity }
    parse (print order) = Ok order
```

The second one will soon fail: names with line breaks, empty names, `null`. Each failure is a question about your rules. Good properties are often of these kinds:

- **There and back**: write and read, encode and decode.
- **Something stays the same**: sorting keeps the number of items, a transfer keeps the total money.
- **Doing it twice changes nothing more**: trimming, removing repeats.
- **Two ways, one answer**: the fast version agrees with a simple slow one.

You can see the idea without the package:

```fsharp
let insertSorted x list =
    let smaller, larger = List.partition (fun y -> y <= x) list
    smaller @ [ x ] @ larger

let random = System.Random 7
let holds () =
    let items = List.init (random.Next 8) (fun _ -> random.Next 20) |> List.sort
    let result = insertSorted 10 items
    result = List.sort result && result.Length = items.Length + 1

let ok = Seq.init 200 (fun _ -> holds ()) |> Seq.forall id
printfn "%b" ok
```

Output:
```text
true
```

### What to test

Test each rule with one normal case and its borders: 499 and 500 in the example above. Test each `Error` once. Do not test what the compiler already proves, for example that a record has a field, or that a match handles all cases. That is why F# projects often need fewer tests than projects in languages without such types.

### When a test fails

`printfn "%A" value` shows any value. A debugger works in every editor for .NET. In a long pipe, put a step into the chain that prints and passes the value on:

```fsharp
let peek label value =
    printfn "%s: %A" label value
    value

[ 3; 8; 12 ]
|> List.filter (fun n -> n > 5)
|> peek "large"
|> List.sum
|> peek "sum"
|> ignore
```

Output:
```text
large: [8; 12]
sum: 20
```

### Exercise

A function `split total people` divides an amount in cents among people, so that the parts differ by at most one cent. Write it, and check two properties for all totals from 0 to 200 and 1 to 7 people: the parts add up to the total, and the largest and smallest differ by at most 1.

### Solution

```fsharp
let split total people =
    let share, rest = total / people, total % people
    List.init people (fun i -> if i < rest then share + 1 else share)

let good total people =
    let parts = split total people
    List.sum parts = total && List.max parts - List.min parts <= 1

let allGood =
    Seq.allPairs [ 0..200 ] [ 1..7 ] |> Seq.forall (fun (t, p) -> good t p)
printfn "%A %b" (split 100 3) allGood
```

Output:
```text
[34; 33; 33] true
```

The input is small enough to try every combination. With FsCheck you would get random values and no border at 200.

### Key points

- Pure functions need no mocks, so keep effects at the edge.
- Double backticks allow sentences as test names.
- Records and unions can be compared as a whole.
- Pass a function in place of a clock or a mail service.
- A property test checks a rule for many random inputs and shows the smallest failure.

### Questions

Question: What is property-based testing, and how is it different from example tests?
Answer: You state a rule that must be true for all inputs, and a library such as FsCheck generates many random values and shrinks a failing one to the simplest form. Example tests check chosen inputs. Properties find cases that nobody thought of, and examples document the expected behavior.

Question: How do you test a function that needs the current time?
Answer: Do not call the clock inside. Take the time, or a function that gives it, as a parameter. The test passes a fixed value, and the program passes the real one.

Question: Why do F# projects often need fewer unit tests?
Answer: The compiler already checks that values are present, that units fit and that every case is handled. Tests are left for calculations and rules. They are also short, because pure functions need no setup.

Question: Name a good property for a function that removes duplicates.
Answer: The result has no repeated items, it contains exactly the same set of values as the input, and applying the function again changes nothing.

## Project: a stock ledger
You will build a small program that reads commands for a warehouse and keeps the stock. It shows the usual form of an F# program: types first, pure rules next, input and output at the end.

### What it does

The input is a text file with one command per line:

```text
receive pen 10
ship pen 4
ship pen 9
count pen
```

The program prints a line for each command and a table at the end. A bad line gets a message and does not stop the rest.

### Step 1: types

Two ideas help. A **command** is a wish of the user, and it may be refused. An **event** is something that has happened, and it is never refused. The state of the warehouse is the result of all events.

```fsharp
type Command =
    | Receive of item: string * quantity: int
    | Ship of item: string * quantity: int
    | Count of item: string

type Event =
    | Received of item: string * quantity: int
    | Shipped of item: string * quantity: int

type Problem =
    | UnknownCommand of line: string
    | BadQuantity of text: string
    | NotEnough of item: string * wanted: int * available: int

let example = [ Receive ("pen", 10); Count "pen" ]
printfn "%A" example
```

Output:
```text
[Receive ("pen", 10); Count "pen"]
```

Somebody who runs a warehouse can read these types and tell you what is missing. That is a good test for a model.

### Step 2: read a line

```fsharp
type Command =
    | Receive of item: string * quantity: int
    | Ship of item: string * quantity: int
    | Count of item: string

type Problem =
    | UnknownCommand of line: string
    | BadQuantity of text: string

let quantity (text: string) =
    match System.Int32.TryParse text with
    | true, n when n > 0 -> Ok n
    | _ -> Error (BadQuantity text)

let parse (line: string) =
    match line.Split(' ', System.StringSplitOptions.RemoveEmptyEntries) with
    | [| "receive"; item; n |] ->
        quantity n |> Result.map (fun n -> Receive (item, n))
    | [| "ship"; item; n |] ->
        quantity n |> Result.map (fun n -> Ship (item, n))
    | [| "count"; item |] -> Ok (Count item)
    | _ -> Error (UnknownCommand line)

[ "receive pen 10"; "ship  pen -4"; "count pen"; "sell pen" ]
|> List.iter (fun line -> printfn "%A" (parse line))
```

Output:
```text
Ok (Receive ("pen", 10))
Error (BadQuantity "-4")
Ok (Count "pen")
Error (UnknownCommand "sell pen")
```

The pattern checks the word and the number of parts in one step.

### Step 3: the rules

Two small functions hold all the logic. `decide` looks at the state and a command, and answers with events or a problem. `apply` changes the state with one event.

```fsharp
type Command =
    | Receive of item: string * quantity: int
    | Ship of item: string * quantity: int

type Event =
    | Received of item: string * quantity: int
    | Shipped of item: string * quantity: int

type Problem = NotEnough of item: string * wanted: int * available: int

let inStock item stock =
    Map.tryFind item stock |> Option.defaultValue 0

let decide stock command =
    match command with
    | Receive (item, n) -> Ok [ Received (item, n) ]
    | Ship (item, n) ->
        let available = inStock item stock
        if n > available then Error (NotEnough (item, n, available))
        else Ok [ Shipped (item, n) ]

let apply stock event =
    match event with
    | Received (item, n) -> Map.add item (inStock item stock + n) stock
    | Shipped (item, n) -> Map.add item (inStock item stock - n) stock

let start = Map.empty<string, int>
let after = List.fold apply start [ Received ("pen", 10); Shipped ("pen", 4) ]
printfn "%A" (decide after (Ship ("pen", 9)))
printfn "%A" (decide after (Ship ("pen", 6)))
```

Output:
```text
Error (NotEnough ("pen", 9, 6))
Ok [Shipped ("pen", 6)]
```

`List.fold apply start events` plays all events from the beginning. If you store the events in a file, you can rebuild the state on any day, and you have a history for free. This design is called **event sourcing**. It is worth its cost when the history matters, as in a ledger.

### Step 4: the program

The last file connects the rules with the outside world.

```fsharp
let step (stock, events) line =
    match parse line |> Result.bind (decide stock) with
    | Ok news ->
        printfn "ok      %s" line
        List.fold apply stock news, events @ news
    | Error problem ->
        printfn "refused %s (%s)" line (explain problem)
        stock, events

[<EntryPoint>]
let main args =
    match args with
    | [| file |] when System.IO.File.Exists file ->
        let lines =
            System.IO.File.ReadLines file |> Seq.filter (fun l -> l.Trim() <> "")
        let stock, _ = Seq.fold step (Map.empty, []) lines
        stock |> Map.iter (fun item n -> printfn "%-10s %5d" item n)
        0
    | _ ->
        eprintfn "usage: ledger <file>"
        2
```

`Result.bind` connects reading and deciding, so both kinds of failure end in the same `Error` branch. `explain` turns a `Problem` into a sentence with one `match`. In the full program, `decide` also answers `Count` with `Ok []`, because counting changes nothing. When you add a case to `Problem`, the compiler points at `explain`. Only `main` touches files and the exit code.

### Files and tests

```text
src/Ledger/Types.fs      Command, Event, Problem
src/Ledger/Parse.fs      parse
src/Ledger/Rules.fs      decide, apply
src/Ledger/Program.fs    step, explain, main
tests/Ledger.Tests/RulesTests.fs
```

Tests for `decide` read like the rules: given these events, when this command comes, then expect this. A good property: after any list of commands, no stock is below 0.

### Exercise

Write `report events`, which gives for each item the total received and the total shipped.

### Solution

```fsharp
type Event =
    | Received of item: string * quantity: int
    | Shipped of item: string * quantity: int

let report events =
    let add item (dIn, dOut) totals =
        let sumIn, sumOut = Map.tryFind item totals |> Option.defaultValue (0, 0)
        Map.add item (sumIn + dIn, sumOut + dOut) totals
    (Map.empty, events)
    ||> List.fold (fun totals event ->
        match event with
        | Received (item, n) -> add item (n, 0) totals
        | Shipped (item, n) -> add item (0, n) totals)

report [ Received ("pen", 10); Shipped ("pen", 4); Received ("pen", 1) ]
|> Map.iter (fun item (i, o) -> printfn "%s: in %d, out %d" item i o)
```

Output:
```text
pen: in 11, out 4
```

The report needs no change in the rules, because the events hold the whole history. `||>` passes two values into a function.

### Key points

- Write the types first, and let people who know the work read them.
- `decide` answers a command with events or a problem, and `apply` changes the state.
- A fold over events gives the state, and the events are the history.
- Only the last file touches the outside world.

### Questions

Question: What is the difference between a command and an event?
Answer: A command asks for something and can be refused, such as Ship 9 pens. An event says what has happened and is a fact, such as Shipped 4 pens. State is built only from events.

Question: What are the benefits and costs of event sourcing?
Answer: You get a full history, can rebuild the state at any time and can answer new questions about the past. The costs are more code, the care for old event formats and slower reads without stored snapshots. It fits ledgers and orders, not simple lists.

Question: How would you structure an F# application?
Answer: Types that describe the domain first, then pure functions with the rules, and at the outside a thin layer for files, databases and the web that calls them. The order of files in the project shows this direction, and the rules can be tested without the outside world.
