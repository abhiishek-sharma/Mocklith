---
title: First steps
level: basic
---

## Set up F#, values, functions and the pipe
F# is a programming language for .NET, the platform that C# also uses. It is **functional first**: you write small functions that turn input into output, and values normally do not change. The compiler works out the types for you, so the code is short and still checked before it runs. Teams use F# for business rules, finance, data work and web services.

### Create and run a program

Install the .NET SDK. Then three commands give you a running program:

```bash
dotnet new console -lang F# -o Shop
cd Shop
dotnet run
```

The project has a file `Program.fs` for the code and `Shop.fsproj` for the settings. For quick tries, `dotnet fsi` opens a prompt where each input ends with `;;`. A single file with the ending `.fsx` is a script, and `dotnet fsi report.fsx` runs it without a project.

```fsharp
let name = "Asha"
let tasks = 3
printfn "Hello, %s. You have %d tasks." name tasks
```

Output:
```text
Hello, Asha. You have 3 tasks.
```

`let` gives a name to a value. You did not write a type, and the compiler knows that `name` is a `string` and `tasks` is an `int`. This is called **type inference**. `printfn` prints a line. `%s` is a place for a text and `%d` for a whole number. If you pass the wrong type, the program does not compile.

A comment starts with `//`. There are no braces around blocks. **Indentation** shows what belongs together, so use four spaces and never tabs.

### Functions

A function is also defined with `let`. The names after the function name are its parameters, separated by spaces.

```fsharp
let area width height = width * height

let describe size =
    let kind = if size > 20 then "large" else "small"
    $"{size} is {kind}"

printfn "%d" (area 3 4)
printfn "%s" (describe (area 5 6))
```

Output:
```text
12
30 is large
```

You call a function without brackets and commas: `area 3 4`. Brackets only group, as in `describe (area 5 6)`. Without them, the compiler would think that `describe` gets three arguments. There is no `return`. The **last expression** is the result. `if` is an expression too, so it gives a value, and both branches must have the same type. A text that starts with `$` can contain values in braces.

If you write `let area (width: float) (height: float) : float = ...`, you state the types yourself. Do this for public functions, because it helps readers and gives clearer error messages. Without a hint, `*` is taken to mean `int`.

### The pipe

`x |> f` means `f x`. It passes a value into the next function, so a series of steps reads from top to bottom.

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

`[ 10; 25; 40 ]` is a list, and its items are separated by **semicolons**. `fun p -> p > 20` is a small function without a name. Read the chain like this: take the prices, keep those above 20, add 5 to each, add them up. Without the pipe you would write `List.sum (List.map ... (List.filter ... prices))` and read it from the inside out.

### Values do not change

A name that you bind with `let` keeps its value. This is a feature: when you read `total` ten lines later, nobody has changed it. When you really need a variable that changes, say so with `mutable` and update it with `<-`.

```fsharp
let mutable count = 1
count <- count + 4
printfn "%d" count
printfn "%b" (count = 5)

let price = 10
let discounted =
    let price = 8
    price - 1
printfn "%d %d" price discounted
```

Output:
```text
5
true
10 7
```

`=` outside a `let` **compares**. A beginner writes `count = 5` and wonders why nothing changes. The line only gives `true` or `false`, and the compiler warns that the result is ignored. The second part shows that an inner `let` with the same name hides the outer one and does not change it. This is called **shadowing**.

### unit

Some functions have an effect and no useful result, such as `printfn`. They return the value `()`, whose type is called **unit**. A function that needs no input takes `()`: `let greet () = printfn "hi"`. You must write the brackets to call it. `greet` alone is the function itself and prints nothing.

If you do not need a result, pass it to `ignore`. Then the reader sees that this is on purpose.

### Exercise

Write `toFahrenheit celsius` with the formula `c * 9 / 5 + 32` for `float` values. Then take the list `[ 0.0; 21.5; 100.0 ]`, convert each value with a pipe, and print each with one decimal.

### Solution

```fsharp
let toFahrenheit celsius = celsius * 9.0 / 5.0 + 32.0

[ 0.0; 21.5; 100.0 ]
|> List.map toFahrenheit
|> List.iter (fun f -> printfn "%.1f" f)
```

Output:
```text
32.0
70.7
212.0
```

`9.0` makes the compiler choose `float`. F# never mixes `int` and `float` by itself, so `9` would be an error. `List.map` takes the function by its name. `List.iter` runs a function for each item when only the effect matters.

### Key points

- `let` binds a value that does not change, and `let mutable` with `<-` is the exception.
- Call functions with spaces, and use brackets only to group.
- The last expression is the result, and `if` gives a value.
- `|>` passes a value into the next function.
- `=` compares outside a `let`.

### Questions

Question: Inside a function, a line says count = 5 but count does not change. Why?
Answer: In F# the equals sign outside a let compares two values, so the line only gives true or false. To change a value it must be declared mutable and updated with the left arrow.

Question: What does the pipe operator do, and why is it used so much?
Answer: x |> f calls f with x. A chain then reads in the order in which the steps happen, no temporary names are needed, and type inference works better, because the type of x is known before the next function is read.

Question: Why is it useful that values do not change by default?
Answer: You can read a part of the program without searching for places that modify a value. It also makes sharing data between threads safe and tests simpler, because the same input gives the same result.

Question: What is the type unit for?
Answer: It is the type with the single value (). A function returns it when it has only an effect, such as printing. It plays the role that void has in C#, but it is a real value, so all functions can be handled in the same way.

## Types, numbers, text and conversions
Every value has a type, and F# never converts one type to another behind your back. That feels strict in the first week, and later it saves you from many bugs.

### Basic types

| Type | Example | Notes |
|---|---|---|
| `int` | `42`, `1_000_000` | whole number, 32 bits |
| `int64` | `42L` | 64 bits |
| `float` | `3.14`, `1e6` | binary fraction, 64 bits, `double` in C# |
| `decimal` | `19.99M` | exact decimal, for money |
| `string` | `"text"` | cannot change |
| `char` | `'x'` | one character |
| `bool` | `true`, `false` | `&&`, `\|\|` and `not` |
| `unit` | `()` | no useful value |

```fsharp
printfn "%d %d" (7 / 2) (7 % 2)
printfn "%.2f" (float 7 / 2.0)
printfn "%b" (0.1 + 0.2 = 0.3)
printfn "%b" (0.1M + 0.2M = 0.3M)
printfn "%d" (int 3.9 + int "12")
printfn "%.0f" (2.0 ** 10.0)
printfn "%b" (3 <> 4 && not (3 > 4))
```

Output:
```text
3 1
3.50
false
true
15
1024
true
```

Two whole numbers divide to a whole number. A function with the name of a type converts to that type: `float 7`, `int 3.9` (which cuts the fraction), `int "12"`, `string 5`. `<>` means not equal. `**` works on `float`. Use `decimal` for money, because `float` cannot store `0.1` exactly.

`int` overflows without a message: adding 1 to the largest `int` gives a negative number. `open Checked` at the top of a file makes `+`, `-` and `*` raise an error in that case.

### Printing

`printfn` takes a format that the compiler checks.

| Place | For |
|---|---|
| `%s`, `%d`, `%b`, `%c` | text, whole number, bool, char |
| `%f`, `%.2f` | float or decimal, with two decimals |
| `%5d`, `%-8s`, `%05d` | width 5, left in width 8, zeros in front |
| `%A` | any value, in F# notation |
| `%O` | any value, with its `ToString` |

`sprintf` gives the text back in place of printing it. `eprintfn` writes to the error channel.

```fsharp
let item, price = "tea", 2.5
let line = sprintf "%-6s|%6.2f|" item price
printfn "%s" line
printfn $"{item}: {price:F2} for {1 + 1} cups"
printfn $"%s{item} costs %.1f{price}"
printfn "%A" [ 1; 2 ]
printfn "%A" ("tea", 2.5)
```

Output:
```text
tea   |  2.50|
tea: 2.50 for 2 cups
tea costs 2.5
[1; 2]
("tea", 2.5)
```

`let item, price = ...` binds two names at once. In a text with `$`, `{price:F2}` uses a .NET format. `%.1f{price}` combines both styles, so the type is checked too. `{price:F2}` follows the language settings of the computer, while `%.2f` always prints a point.

### Working with text

Text has the methods of the .NET class `String`, which you call with a dot, and F# adds a module `String`.

```fsharp
let raw = "  Oslo;Pune;Lima "
let cities = raw.Trim().Split(';')
printfn "%d %s" cities.Length cities[1]
printfn "%s" (String.concat ", " cities)
printfn "%s" (cities[0].ToUpper().Substring(0, 2))
printfn "%b" (raw.Contains "Lima")
printfn "%s" (String.replicate 3 "ab")
printfn "%s" ("ab" + "c" + string 1)
let path = @"C:\data\new.txt"
printfn "%s" path
printfn "%s" """She said "hi"."""
```

Output:
```text
3 Pune
Oslo, Pune, Lima
OS
true
ababab
abc1
C:\data\new.txt
She said "hi".
```

`open System` at the top of a file makes the names of that namespace available, for example `DateTime`. The method `Trim()` returns a new text, because a string never changes. `cities[1]` reads an item of an array. A text with `@` in front takes backslashes as they are, and three quotes allow quotes inside.

To join many pieces, use `String.concat` or a `StringBuilder`. Adding to a text in a long loop copies the text each time.

### Turn text into numbers safely

`int "abc"` raises an error. For input from people, use `TryParse`. In C# it has an extra output parameter. In F# you get both results as a pair.

```fsharp
let readNumber (text: string) =
    match System.Int32.TryParse text with
    | true, n -> n
    | false, _ -> -1

printfn "%d %d" (readNumber "42") (readNumber "4x")
```

Output:
```text
42 -1
```

`match` compares a value with several forms. Here the first form is "true and some number", and the second is "false and I do not care". The type `string` on the parameter is needed, because `TryParse` has several versions. A later lesson replaces the `-1` by something better.

### When the types do not fit

The messages of the compiler follow a pattern: "This expression was expected to have type A but here has type B". Read the line that it names, and ask where A was decided. Often it is an earlier line. Typical causes:

- `1 + 2.5`: convert one side, `float 1 + 2.5`.
- A function used without its last argument. The type then shows an arrow, such as `int -> int`.
- An `if` without `else` whose branch is not `unit`.
- A method call on a value whose type is not known yet. Add a type: `(text: string)`.

### Exercise

A line has the form `"pen;3;2.50"`. Print `pen: 7.50`, the product of quantity and price, with a width of 6 for the name. Use `decimal`.

### Solution

```fsharp
let line = "pen;3;2.50"
let parts = line.Split ';'
let invariant = System.Globalization.CultureInfo.InvariantCulture
let price = System.Decimal.Parse(parts[2], invariant)
let total = decimal (int parts[1]) * price
printfn "%-6s: %.2f" parts[0] total
```

Output:
```text
pen   : 7.50
```

`InvariantCulture` means that the point is always the decimal sign, whatever the language of the computer. `int` and `decimal` cannot be multiplied, so the quantity is converted.

### Key points

- There are no silent conversions: write `float n`, `int text`, `decimal x`.
- `/` on whole numbers cuts the fraction.
- Use `decimal` for money.
- `printfn` formats are checked by the compiler, and `%A` prints any value.
- `TryParse` returns a pair of a flag and a value.

### Questions

Question: Why does 5 + 2.5 not compile in F#?
Answer: One side is an int and the other a float, and F# never converts by itself. Write float 5 + 2.5 or 5.0 + 2.5. The rule prevents hidden loss of precision.

Question: What is the difference between sprintf and an interpolated string?
Answer: Both build text. sprintf uses format places such as %d that the compiler checks against the arguments. An interpolated string puts the values inside the text, and it can use %d{x} to get the same check.

Question: Which type do you choose for prices, and why?
Answer: decimal, because it stores decimal digits exactly. float is binary, so values such as 0.1 are only close, and sums can be off by a tiny amount.

Question: How does F# show the out parameter of a method such as Int32.TryParse?
Answer: You can leave the out argument away, and the method returns a tuple with the normal result and the out value, for example (true, 42). You then match on the pair.

## Choices, recursion and functions as values
Programs decide and repeat. In F# you use `if`, `match`, recursion and functions that take other functions. Classic loops exist, and you need them less.

### match

```fsharp
let grade points =
    match points with
    | p when p < 0 || p > 100 -> "invalid"
    | 100 -> "perfect"
    | p when p >= 60 -> "passed"
    | _ -> "failed"

[ 100; 72; 15; 130 ]
|> List.map grade
|> String.concat ", "
|> printfn "%s"
```

Output:
```text
perfect, passed, failed, invalid
```

The cases are tried from top to bottom. A case can be a value, a name that takes the value, or a name with a condition after `when`. `_` fits everything. `match` gives a value, and all cases must have the same type. If a possible value has no case, the compiler warns you.

### Loops

```fsharp
for i in 1..3 do
    printf "%d " i
printfn ""

for i in 10 .. -4 .. 1 do
    printf "%d " i
printfn ""

let mutable n = 1
while n < 50 do
    n <- n * 3
printfn "%d" n
```

Output:
```text
1 2 3 
10 6 2 
81
```

`1..3` is a range, and `10 .. -4 .. 1` has a step in the middle. A loop returns `unit`, so it is only for effects. There is no `break`. When you want to stop early, use a function such as `List.tryFind`, or recursion.

### Recursion

A function that calls itself needs the word `rec`.

```fsharp
let rec sum list =
    match list with
    | [] -> 0
    | first :: rest -> first + sum rest

let sumFast list =
    let rec loop total list =
        match list with
        | [] -> total
        | first :: rest -> loop (total + first) rest
    loop 0 list

printfn "%d" (sum [ 1; 2; 3 ])
printfn "%d" (sumFast [ 1..10000 ])
```

Output:
```text
6
50005000
```

`[]` is the empty list, and `first :: rest` takes a list apart into its first item and the others. In `sum`, each call waits for the next one, so every item needs a place on the **stack**, a memory area of limited size. A list with a million items can end the program with a stack overflow.

`sumFast` carries the total along. The inner call is the **last** thing that happens, so nothing has to wait. This is a **tail call**, and the compiler turns it into a loop. The value that is carried along is called the accumulator. In daily work you write recursion rarely, because `List.sum` or `List.fold` already do it. You need it for trees and for retry logic.

### Every function takes one argument

`let add a b = a + b` has the type `int -> int -> int`. Read it as: takes an `int` and gives back a function `int -> int`. So you can give only the first argument and get a new function. This is called **partial application**, and such functions are called **curried**.

```fsharp
let add a b = a + b
let addTen = add 10

let between low high x = x >= low && x <= high
let isPort = between 1 65535

printfn "%d" (addTen 5)
printfn "%b %b" (isPort 80) (isPort 70000)
printfn "%A" ([ 1; 2; 3 ] |> List.map (add 10))
printfn "%A" ([ 1; 2; 3 ] |> List.map ((*) 2))
```

Output:
```text
15
true false
[11; 12; 13]
[2; 4; 6]
```

This is why the data usually comes **last**: `List.map f list`. After you give `f`, the rest is a function that waits for a list, which is just what the pipe needs. An operator in brackets, such as `(*)`, is a normal function.

Methods of .NET are different. They take their arguments in brackets with commas, all at once: `text.Replace("a", "b")`.

### Functions as arguments and results

```fsharp
let applyTwice f x = f (f x)
let trimAll = List.map (fun (s: string) -> s.Trim())
let shorten = trimAll >> List.filter (fun s -> s <> "") >> List.length

printfn "%d" (applyTwice (fun n -> n * 3) 2)
printfn "%d" (shorten [ " a"; "  "; "b " ])

let makeCounter () =
    let next = ref 0
    fun () ->
        next.Value <- next.Value + 1
        next.Value

let next = makeCounter ()
next () |> ignore
printfn "%d" (next ())
```

Output:
```text
18
2
2
```
`f >> g` makes a new function: first `f`, then `g`. Use it to build a function, and use `|>` to work on a value that you have. `makeCounter` returns a function that remembers `next`. A `let mutable` cannot be used inside such an inner function, so the example uses `ref`, a small box whose `Value` can change.

### Exercise

Write `collatz n`. It counts the steps until `n` becomes 1: an even number is halved, and an odd number becomes `3 * n + 1`. `collatz 6` is 8. Use a tail call.

### Solution

```fsharp
let collatz start =
    let rec loop steps n =
        if n = 1 then steps
        elif n % 2 = 0 then loop (steps + 1) (n / 2)
        else loop (steps + 1) (3 * n + 1)
    loop 0 start

printfn "%d %d" (collatz 6) (collatz 1)
```

Output:
```text
8 0
```

`elif` is short for `else if`. In both branches the call of `loop` is the last step, so the stack does not grow.

### Key points

- `match` tries cases from top to bottom, and `when` adds a condition.
- `let rec` allows recursion, and an accumulator makes a tail call.
- Give a function fewer arguments, and you get a new function.
- Put the data last, so that a function fits into a pipe.
- `>>` joins functions, and `|>` passes a value.

### Questions

Question: What is currying, and what is partial application?
Answer: Currying means that a function with several parameters is a chain of functions with one parameter each. Partial application uses this: you give only the first arguments and get a function for the rest, such as let addTen = add 10.

Question: What is a tail call, and why does it matter?
Answer: It is a call that is the last action of a function. The compiler can reuse the current stack frame, so the recursion runs like a loop and cannot overflow the stack. You often need an accumulator to get this form.

Question: What is the difference between |> and >>?
Answer: |> takes a value on its left and gives the result now. >> takes two functions and gives a new function that you can call later.

Question: Why can List.map (add 10) work without naming the list?
Answer: add 10 is a function of one argument, and List.map with only that function is a function that waits for a list. The pipe or a later call supplies the list.

## Lists, arrays, sequences, maps and sets
F# has several collections. Each has a **module** with the same names of functions, so what you learn for `List` also works for `Array` and `Seq`.

| Collection | Literal | Good for |
|---|---|---|
| list | `[1; 2]` | normal work, adding at the front, never changes |
| array | `[\|1; 2\|]` | access by index, large numbers, items can change |
| sequence | `seq { 1; 2 }` | made step by step, large or endless data |
| `Map` | `Map [ "a", 1 ]` | values by key, never changes |
| `Set` | `Set [ 1; 2 ]` | unique values, never changes |

A comma inside the brackets is a common mistake: `[1, 2]` is a list with **one** item, the pair `(1, 2)`.

### The functions to know

```fsharp
let sizes = [ 4; 9; 2; 7 ]
printfn "%A" (0 :: sizes)
printfn "%A" (sizes @ [ 1 ])
printfn "%d %d" (List.max sizes) (List.length sizes)
printfn "%A" (List.sortDescending sizes)
printfn "%b" (List.exists (fun n -> n > 8) sizes)
printfn "%A" (List.tryFind (fun n -> n > 100) sizes)
printfn "%A" (sizes |> List.partition (fun n -> n > 5))
printfn "%d" (sizes |> List.fold (fun acc n -> acc * 10 + n) 0)
printfn "%A" sizes
```

Output:
```text
[0; 4; 9; 2; 7]
[4; 9; 2; 7; 1]
9 4
[9; 7; 4; 2]
true
None
([9; 7], [4; 2])
4927
[4; 9; 2; 7]
```

`::` puts an item in front, which is fast because the old list is shared. `@` joins two lists and must copy the left one. No function changed `sizes`. `tryFind` gives an **option**: `Some 9` if there is a match, or `None`. A later lesson is about options. `List.find` without `try` raises an error when nothing fits.

| Function | Result |
|---|---|
| `map f`, `filter f`, `iter f` | transform, keep, run an effect |
| `choose f` | map and filter in one step, with options |
| `collect f` | map to lists and join them |
| `fold f start` | combine all items with a running value |
| `sumBy f`, `averageBy f`, `maxBy f` | totals by a value |
| `groupBy f`, `countBy f` | pairs of key and items, key and number |
| `sortBy f`, `distinct`, `rev` | order, unique, turn around |
| `zip a b`, `pairwise` | pairs from two lists, neighbors |
| `truncate 3`, `skip 1`, `chunkBySize 2` | parts of a list |

In `fold`, the function gets the running value first and then the item. `take 3` fails if there are fewer than three items, while `truncate 3` does not.

### Build collections with code

```fsharp
let squares = [ for n in 1..4 -> n * n ]
let odd =
    [ for n in 1..9 do
        if n % 4 = 1 then
            n ]
printfn "%A %A" squares odd

let grid = Array.init 3 (fun i -> i * 10)
grid[1] <- 99
printfn "%A %d" grid grid.Length

let powers = Seq.initInfinite (fun i -> pown 2 i)
printfn "%A" (powers |> Seq.takeWhile (fun p -> p < 50) |> Seq.toList)
```

Output:
```text
[1; 4; 9; 16] [1; 5; 9]
[|0; 99; 20|] 3
[1; 2; 4; 8; 16; 32]
```

An array item changes with `<-`, although the name `grid` was bound without `mutable`. The name stays, and the content changes.

A **sequence** is **lazy**: it produces an item only when somebody asks. So `powers` can be endless. It is the same type as `IEnumerable<T>` in C#, so every .NET collection is also a sequence. One warning: a sequence can run its code again each time you go through it. If it reads a file or a database, convert it once with `Seq.toList`.

### Maps and sets

```fsharp
let ports = Map [ "web", 443; "api", 8080 ]
let more = ports |> Map.add "log" 9000 |> Map.remove "web"
printfn "%d" ports["api"]
printfn "%A" (Map.tryFind "ftp" more)
for KeyValue(name, port) in more do
    printfn "%s=%d" name port

let words = [ "red"; "blue"; "red"; "green"; "red" ]
words
|> List.countBy id
|> List.sortByDescending snd
|> List.iter (fun (word, n) -> printfn "%s %d" word n)

let a, b = Set [ 1; 2; 3 ], Set [ 3; 4 ]
printfn "%A %A" (Set.union a b) (Set.difference a b)
```

Output:
```text
8080
None
api=8080
log=9000
red 3
blue 1
green 1
set [1; 2; 3; 4] set [1; 2]
```

`Map.add` returns a new map, and `ports` still has two entries. A map keeps its keys in order. `ports["ftp"]` raises an error for a missing key, so prefer `tryFind`. `id` is the function that returns its argument, and `fst` and `snd` read the parts of a pair. `fun (word, n) -> ...` takes a pair apart at once.

A `Map` finds a key in a number of steps that grows slowly with its size. For very large tables or hot loops, `dict` or the mutable `Dictionary` of .NET is faster.

### Which one?

Start with a list. Take an array for numbers in large amounts, for access by index and when a .NET method wants one. Take a sequence for data that you do not want in memory at once.

### Exercise

From `[ "Pune", 30; "Oslo", 20; "Pune", 5 ]`, print each city with its total, the largest first: `Pune 35`, then `Oslo 20`.

### Solution

```fsharp
[ "Pune", 30; "Oslo", 20; "Pune", 5 ]
|> List.groupBy fst
|> List.map (fun (city, sales) -> city, List.sumBy snd sales)
|> List.sortByDescending snd
|> List.iter (fun (city, total) -> printfn "%s %d" city total)
```

Output:
```text
Pune 35
Oslo 20
```

`groupBy` gives pairs of a city and its rows. Each row is still a pair, so `sumBy snd` adds the numbers.

### Key points

- Separate items with semicolons, because a comma makes a pair.
- `List`, `Array` and `Seq` share the same function names.
- Lists, maps and sets never change, and each function returns a new one.
- Sequences are lazy and may run again, so convert them when the source is expensive.
- Prefer `tryFind` and `truncate` to functions that raise errors.

### Questions

Question: What is the difference between a list, an array and a seq?
Answer: A list is an immutable linked list that is fast at the front. An array is one block of memory with fast access by index and changeable items. A seq is a lazy stream that produces items on demand and may be endless.

Question: What does [1, 2, 3] mean in F#?
Answer: It is a list with one item, the tuple (1, 2, 3). Items of a list are separated by semicolons or new lines.

Question: What does List.fold do?
Answer: It goes through the list with a running value. It starts with a given value and calls the function with that value and the next item. The last result is returned. Sum, maximum and building a map can all be written as a fold.

Question: A sequence that reads a file is used twice, and the file is read twice. Why?
Answer: A seq is lazy and holds only the recipe. Each time it is enumerated, the code runs again. Store the result once with Seq.toList or Seq.cache.
