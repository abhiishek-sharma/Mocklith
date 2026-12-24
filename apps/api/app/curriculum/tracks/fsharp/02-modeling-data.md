---
title: Modeling data and handling failure
level: intermediate
---

## Tuples and records
Real data has parts: an order has a customer, a city and a total. F# has a quick way to put values together and a named way.

### Tuples

A **tuple** joins a few values with commas. You take it apart with a pattern.

```fsharp
let minMax (list: int list) = List.min list, List.max list

let low, high = minMax [ 4; 9; 2 ]
printfn "%d to %d" low high

let swap (a, b) = b, a
printfn "%A" (swap (1, "one"))
```

Output:
```text
2 to 9
("one", 1)
```

The type of the result is written `int * int`. A tuple is right for a pair that lives for one or two lines, such as two results of a function. With three or more parts, nobody remembers the order. Then use a record.

### Records

```fsharp
type Order =
    { Customer: string
      City: string
      Total: decimal
      Paid: bool }

let order =
    { Customer = "Mina"
      City = "Oslo"
      Total = 40M
      Paid = false }

let paid = { order with Paid = true }
printfn "%s %b %b" paid.Customer order.Paid paid.Paid
printfn "%b" (paid = { order with Paid = true })

let label { City = city; Total = total } = $"{city}: {total}"
printfn "%s" (label order)
printfn "%A" order
```

Output:
```text
Mina false true
true
Oslo: 40
{ Customer = "Mina"
  City = "Oslo"
  Total = 40M
  Paid = false }
```

`type` defines the record, and each field has a name and a type. You create a value by naming **all** fields. The compiler finds the type from the names. If two records have the same fields, the one defined last wins, so write the type: `let order: Order = { ... }`.

A record does not change. `{ order with Paid = true }` makes a **copy** with one different field, and `order` stays as it was. Two records are equal if all their fields are equal. You get this comparison, ordering and a readable print without writing any code. In C# terms, you did not need to write `Equals` and `GetHashCode`.

The function `label` takes a record apart in its parameter. Only the fields that you name are needed.

### Members

A record can have methods and calculated properties. Use them for things that belong only to this data.

```fsharp
type Box =
    { Width: float
      Height: float }
    member box.Area = box.Width * box.Height
    member box.Scale factor =
        { box with
            Width = box.Width * factor
            Height = box.Height * factor }
    static member Square side = { Width = side; Height = side }

let box = Box.Square 2.0
printfn "%.1f %.1f" box.Area (box.Scale 3.0).Area
```

Output:
```text
4.0 36.0
```

The name before the dot, `box`, stands for the value itself. You choose the name. Many people write `this` or `x`.

Most F# code keeps data and functions apart: a type, and next to it a **module** with the same name and the functions for it. Functions work well with the pipe and with type inference, and members appear when you type a dot. Both are fine.

### Nested data

```fsharp
type Address = { Street: string; City: string }
type Person = { Name: string; Home: Address }

let person =
    { Name = "Omar"
      Home = { Street = "Lake Road 1"; City = "Pune" } }

let moved = { person with Home.City = "Delhi" }
printfn "%s -> %s" person.Home.City moved.Home.City

let byCity =
    [ person; moved; { moved with Name = "Lena" } ]
    |> List.countBy (fun p -> p.Home.City)
printfn "%A" byCity
```

Output:
```text
Pune -> Delhi
[("Pune", 1); ("Delhi", 2)]
```

`with Home.City = ...` changes a field inside. It needs F# 8 or later. In older code you see `{ person with Home = { person.Home with City = "Delhi" } }`.

### Other forms

- An **anonymous record** needs no type: `{| Name = "Mina"; Age = 31 |}`. It is good for a result that you use at once, for example as JSON.
- `[<Struct>]` above a record or tuple stores it without a separate object. This saves memory for small values in large arrays. Measure before you use it.
- A type abbreviation gives another name: `type CustomerId = string`. The compiler treats both as the same, so it protects from nothing. The next lesson shows a real protection.

### Does copying cost much?

`with` copies the fields of one record, not the data that they point to. For a normal record this is a few machine words. It rarely matters. If a loop changes one large structure millions of times, use an array or a mutable class inside that function, and return an immutable result.

### Exercise

Define a record `Product` with `Name`, `Stock` and `Price` (`decimal`). Write `sell quantity product`. It returns a product with less stock. If there is not enough, it returns the product as it is. Use the pipe to sell 3 and then 20 of a product with 10 in stock.

### Solution

```fsharp
type Product =
    { Name: string
      Stock: int
      Price: decimal }

let sell quantity product =
    if quantity <= product.Stock then
        { product with Stock = product.Stock - quantity }
    else
        product

let pen = { Name = "pen"; Stock = 10; Price = 2.5M }
let after = pen |> sell 3 |> sell 20
printfn "%d of %d left" after.Stock pen.Stock
```

Output:
```text
7 of 10 left
```

The product is the last parameter, so `sell` fits into a pipe. The second sale changed nothing, and the caller cannot see this. The lesson on `Result` repairs that weakness.

### Key points

- A tuple is for two values for a moment, and a record is for named data.
- `{ x with Field = value }` makes a changed copy.
- Records compare by content and print themselves.
- Put functions for a type into a module, or write members.

### Questions

Question: How do you change a field of a record?
Answer: You do not change it, you create a copy with { record with Field = value }. The original stays valid for everyone who uses it. A field can be declared mutable, but that is rare.

Question: What does an F# record give you compared with a simple class in C#?
Answer: Immutable fields, a constructor that needs every field, equality and ordering by content, a readable print, copy with changes, and patterns. Records in C# offer much of this too.

Question: When do you choose a tuple and when a record?
Answer: A tuple is fine for two values that are used right away, such as a minimum and a maximum. As soon as the data is stored, passed on or has more than two parts, a record with names prevents mix-ups.

## Unions and pattern matching
Many values can take one of several forms. A payment is cash, or a card with digits, or a transfer with a bank and a reference. In other languages this becomes a class with many fields that are sometimes empty. F# has a type for it, the **discriminated union**.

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

Each line after `|` is a **case**, and each case carries its own data. You create a value by using the name of the case like a function. `match` handles each form and takes the data out. The digits exist only for a card, so nobody can read them from a cash payment by mistake.

If you forget a case, the compiler warns: "Incomplete pattern matches on this expression". This is the great strength of unions. Add a case `Voucher` next year, and the compiler lists every place that needs a decision. Many teams turn this warning into an error.

> Avoid the wildcard `_` in a match on your own union. It accepts future cases silently, and the warning never comes.

### Patterns can be deep

```fsharp
type Shape =
    | Circle of radius: float
    | Rectangle of width: float * height: float

let info shape =
    match shape with
    | Circle r when r <= 0.0 -> "bad circle"
    | Circle r -> sprintf "circle %.1f" (System.Math.PI * r * r)
    | Rectangle (w, h) when w = h -> sprintf "square %.1f" w
    | Rectangle (w, h) -> sprintf "rectangle %.1f" (w * h)

let first items =
    match items with
    | [] -> "nothing"
    | [ one ] -> info one
    | Circle _ :: _ -> "starts with a circle"
    | one :: rest -> $"{info one} and {List.length rest} more"

printfn "%s" (first [ Rectangle (2.0, 2.0) ])
printfn "%s" (first [ Circle 1.0; Circle 2.0 ])
printfn "%s" (first [ Rectangle (2.0, 3.0); Circle 1.0 ])
```

Output:
```text
square 2.0
starts with a circle
rectangle 6.0 and 1 more
```

A pattern can look at a list, at a union case inside it and at a condition, all in one line. Order matters: the case with `when` must stand before the general one.

| Pattern | Fits |
|---|---|
| `5`, `"x"` | this value |
| `name` | anything, and gives it a name |
| `_` | anything, without a name |
| `Case x` | a union case |
| `(a, b)` | a tuple |
| `{ Field = x }` | a record |
| `[]`, `[ a; b ]`, `a :: rest` | lists |
| `A \| B` | one of two patterns |
| `Case x as whole` | the case, and the full value too |
| `:? string as s` | a value of this .NET type |

When a function only matches its last argument, `function` saves a line: `let isCash = function Cash -> true | _ -> false`.

### Give a simple value its own type

A union with one case makes a type that cannot be mixed up with another.

```fsharp
type CustomerId = CustomerId of int
type OrderId = OrderId of int

let cancel (OrderId id) = $"order {id} canceled"

printfn "%s" (cancel (OrderId 7))
let (CustomerId raw) = CustomerId 9
printfn "%d" raw
```

Output:
```text
order 7 canceled
9
```

At run time both are small wrappers around a number. For the compiler they are different types, so `cancel (CustomerId 9)` does not compile. The pattern `(OrderId id)` in the parameter takes the number out. This works for `let` too, because there is only one case.

### Unions that contain themselves

A case can hold values of the same union. This describes trees: folders, menus, formulas.

```fsharp
type Expr =
    | Number of int
    | Add of Expr * Expr
    | Times of Expr * Expr

let rec eval expr =
    match expr with
    | Number n -> n
    | Add (a, b) -> eval a + eval b
    | Times (a, b) -> eval a * eval b

let rec show expr =
    match expr with
    | Number n -> string n
    | Add (a, b) -> $"({show a} + {show b})"
    | Times (a, b) -> $"{show a} * {show b}"

let formula = Times (Number 3, Add (Number 4, Number 5))
printfn "%s = %d" (show formula) (eval formula)
```

Output:
```text
3 * (4 + 5) = 27
```

A type for a small language and two functions fit on one screen. The equivalent with classes needs one class per case and a method in each.

### Union or interface?

With a union, the cases are fixed and it is easy to add **functions**. With an interface and classes, the operations are fixed and it is easy to add **types**, also from another project. Choose a union when you know all the cases, which is usual for business rules. Choose an interface for plugins.

### Exercise

A door is `Open`, `Closed` or `Locked` with a code (`int`). Write `press code door`: a closed door opens, a locked door opens only with the right code, and an open door stays open. Print the results for a locked door with a wrong and a right code.

### Solution

```fsharp
type Door =
    | Open
    | Closed
    | Locked of code: int

let press code door =
    match door with
    | Open
    | Closed -> Open
    | Locked secret when secret = code -> Open
    | Locked _ -> door

let door = Locked 42
printfn "%A" (press 1 door)
printfn "%A" (press 42 door)
```

Output:
```text
Locked 42
Open
```

Two patterns can share one result. A name in a pattern, such as `secret`, always takes the value and never compares. That is why the test needs `when`. Writing `Locked code` would only hide the parameter `code`.

### Key points

- A union lists the forms of a value, and each case has its own data.
- `match` must handle every case, and the compiler warns if one is missing.
- Leave out the wildcard on your own unions.
- A single-case union gives an id its own type.
- A lower-case name in a pattern takes any value, and does not compare.

### Questions

Question: Why is a wildcard case risky when you match on a union you own?
Answer: When you add a new form later, the wildcard silently handles it and the compiler gives no warning. Listing every form makes the compiler point at each place that needs an update.

Question: What is the difference between a discriminated union and an enum?
Answer: An enum is a named number and can hold values without a name. A union case can carry its own data, only the listed cases exist, and the compiler checks that a match is complete.

Question: How do you stop a customer id from being passed where an order id is expected?
Answer: Wrap each in a union with a single case, such as type OrderId = OrderId of int. They are then different types, and a mix-up does not compile.

Question: When is an interface better than a union?
Answer: When new kinds must be added by other code without changing yours, for example plugins. With a union, a new case means that every match must be updated, which is good inside one program and impossible across owners.

## Option and Result for missing and failed
A search may find nothing. A conversion may fail. In many languages the function then returns `null` or throws, and its type says nothing about it. F# puts the possibility into the type.

### Option

`Option` is either `Some value` or `None`. A function that returns `int option` tells you to handle both.

```fsharp
let stock = Map [ "pen", 5; "cup", 0 ]

let report name =
    match Map.tryFind name stock with
    | Some 0 -> $"{name}: sold out"
    | Some n -> $"{name}: {n}"
    | None -> $"{name}: unknown"

[ "pen"; "cup"; "hat" ] |> List.iter (fun n -> printfn "%s" (report n))

let doubled = Map.tryFind "pen" stock |> Option.map (fun n -> n * 2)
printfn "%A %d" doubled (Map.tryFind "hat" stock |> Option.defaultValue -1)
```

Output:
```text
pen: 5
cup: sold out
hat: unknown
Some 10 -1
```

The module `Option` has functions for common steps, so you do not need a `match` each time:

| Function | With `Some x` | With `None` |
|---|---|---|
| `Option.map f` | `Some (f x)` | `None` |
| `Option.bind f`, where `f` returns an option | `f x` | `None` |
| `Option.defaultValue d` | `x` | `d` |
| `Option.filter p` | `Some x` if `p x` | `None` |
| `Option.iter f` | runs `f x` | does nothing |

Do not call `.Value` on an option without a check. On `None` it raises an error, which brings back the problem that you wanted to avoid. For values from .NET that may be null, use `Option.ofObj` at the border.

### Result

`Option` does not say **why** nothing came back. `Result` is `Ok value` or `Error reason`. Use it for failures that you expect, such as bad input.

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

`Result.bind` runs the next function only if the last one gave `Ok`. An `Error` goes straight to the end. So you can chain many steps, and the first failure is the answer. Use `Result.map` when the next function cannot fail, and `Result.mapError` to change the reason.

### Reasons as a type

A text is fine for a small tool. In a larger program, make the reasons a union. Then the caller can react to each one, and the compiler checks that none is forgotten.

```fsharp
type OrderError =
    | EmptyName
    | NotEnough of wanted: int * available: int

type Line = { Name: string; Quantity: int }

let checkName line =
    if line.Name = "" then Error EmptyName else Ok line

let checkStock available line =
    if line.Quantity > available then
        Error (NotEnough (line.Quantity, available))
    else
        Ok line

let message result =
    match result with
    | Ok line -> $"ordered {line.Quantity} {line.Name}"
    | Error EmptyName -> "please enter a name"
    | Error (NotEnough (wanted, available)) ->
        $"you want {wanted}, we have {available}"

let order line = Ok line |> Result.bind checkName |> Result.bind (checkStock 5)

for line in [ { Name = "pen"; Quantity = 2 }; { Name = ""; Quantity = 9 }
              { Name = "cup"; Quantity = 9 } ] do
    printfn "%s" (message (order line))
```

Output:
```text
ordered 2 pen
please enter a name
you want 9, we have 5
```

The second line is wrong in two ways, and only the first problem is reported. For a form with many fields, users want **all** messages at once. Then check each field alone, collect the errors in a list, and decide at the end.

```fsharp
let problems name (age: int) =
    [ if name = "" then "name is empty"
      if age < 0 then "age is negative"
      if age > 150 then "age is too large" ]

printfn "%A" (problems "" -4)
printfn "%A" (problems "Mina" 31)
```

Output:
```text
["name is empty"; "age is negative"]
[]
```

### Option, Result or exception?

- **Option**: nothing found, and the reason is clear.
- **Result**: an expected failure that the caller should handle, such as invalid input.
- **Exception**: a bug, or something outside your control, such as a lost network connection. The next lesson covers them.

Do not turn every exception into a `Result`. Deep inside a program nobody can do anything about a full disk. Let such an error go up to one place that logs it.

### Exercise

Write `average` for a list of `float`. It returns an option, because an empty list has no average. Then print the average with one decimal, or `no data`.

### Solution

```fsharp
let average numbers =
    match numbers with
    | [] -> None
    | _ -> Some (List.average numbers)

let show numbers =
    average numbers
    |> Option.map (sprintf "%.1f")
    |> Option.defaultValue "no data"

printfn "%s" (show [ 2.0; 3.0; 5.5 ])
printfn "%s" (show [])
```

Output:
```text
3.5
no data
```

`List.average` alone raises an error for an empty list. `sprintf "%.1f"` without its value is a function, so it fits into `Option.map`.

### Key points

- `Option` says "may be missing", and `Result` also says why.
- `map` changes the value inside, and `bind` chains steps that can fail.
- Use a union for reasons that the caller must tell apart.
- `bind` stops at the first error, so collect a list when users need all of them.
- Keep exceptions for bugs and outside failures.

### Questions

Question: What does Result.bind do when the step before it returned Error?
Answer: It skips the next function and passes the same Error on. The next function runs only when the step before gave Ok, so the first failure is what you get at the end.

Question: What is the difference between Option.map and Option.bind?
Answer: map is for a function that returns a plain value, and it wraps the result in Some. bind is for a function that returns an option itself. With map you would get an option inside an option.

Question: Why is an option better than null?
Answer: The type shows that the value can be missing, and the compiler does not let you use it as if it were there. With null, you learn about a forgotten check only when the program fails.

Question: A form has five fields, and users want to see all mistakes at once. Is Result.bind the right tool?
Answer: No, bind stops at the first error. Validate each field separately, collect all errors in a list, and return Ok only when the list is empty. This is often called applicative validation.

## Exceptions, files and JSON
Programs touch the outside world: files, networks, other programs. Things go wrong there that no type can prevent, and .NET reports them as **exceptions**.

### Raise and handle

```fsharp
exception StockError of item: string * missing: int

let take item wanted available =
    if wanted < 0 then invalidArg (nameof wanted) "must not be negative"
    if wanted > available then raise (StockError (item, wanted - available))
    available - wanted

let tryTake wanted =
    try
        try
            printfn "left: %d" (take "pen" wanted 5)
        with
        | StockError (item, missing) -> printfn "%s: %d missing" item missing
        | :? System.ArgumentException as e -> printfn "bad call: %s" e.ParamName
    finally
        printfn "done"

tryTake 3
tryTake 8
tryTake -1
```

Output:
```text
left: 2
done
pen: 3 missing
done
bad call: wanted
done
```

`exception` defines your own kind. `raise` throws one, `failwith "text"` throws a general one, and `invalidArg` is for wrong arguments. `try ... with` uses patterns: a case with an F# exception takes its data out, and `:? Type as e` matches a .NET type. F# has no form with `with` and `finally` together, so one `try` is put in the other. `reraise ()` in a `with` passes the error on and keeps its origin.

`try ... with` is an expression, so it can turn an exception into a value at the border:

```fsharp
let tryDivide a b =
    try Ok (a / b)
    with :? System.DivideByZeroException -> Error "division by zero"

printfn "%A %A" (tryDivide 7 2) (tryDivide 7 0)
```

Output:
```text
Ok 3 Error "division by zero"
```

### Clean up with use

Files and connections must be closed, also after an error. Bind them with `use` in place of `let`. When the block ends, F# calls `Dispose`.

```fsharp
open System.IO

let path = Path.Combine(Path.GetTempPath(), "fs-demo.txt")

let writeLines (lines: string list) =
    use writer = new StreamWriter(path)
    for line in lines do
        writer.WriteLine line

writeLines [ "web 200"; "api 500"; "web 500" ]

File.ReadLines path
|> Seq.filter (fun line -> line.EndsWith "500")
|> Seq.iter (printfn "%s")

printfn "%d" (File.ReadAllLines path).Length
File.Delete path
printfn "%b" (File.Exists path)
```

Output:
```text
api 500
web 500
3
false
```

`writer` is closed at the end of `writeLines`, before the file is read again. `File.ReadLines` is lazy: it reads one line at a time, so a huge file is no problem. `File.ReadAllLines` returns an array with everything. `Path.Combine` puts the right separator between the parts.

> A lazy sequence and `use` do not mix well. If a function opens a file with `use` and returns a `seq` that reads from it, the file is closed before anyone reads. Convert to a list inside the function, or put the `use` inside the `seq { }` block.

### JSON

.NET has `System.Text.Json`. It works with F# records.

```fsharp
open System.Text.Json

type Server =
    { Name: string
      Ports: int list
      Owner: string option }

let web = { Name = "web"; Ports = [ 80; 443 ]; Owner = None }
let text = JsonSerializer.Serialize web
printfn "%s" text

let json = """{"Name":"api","Ports":[8080],"Owner":"mina"}"""
let api = JsonSerializer.Deserialize<Server> json
printfn "%s %A %A" api.Name api.Ports api.Owner
```

Output:
```text
{"Name":"web","Ports":[80,443],"Owner":null}
api [8080] Some "mina"
```

`<Server>` tells the function which type to create. Lists and options work. **Unions with data do not**, and you get an exception. Use a package that adds this, such as FSharp.SystemTextJson, or, better, write a simple record for the format of the file and convert it to your own types. The second way also keeps your file format stable when your types change.

A field that is missing in the JSON becomes `null` or 0, even for a type that F# treats as never null. So check data from outside before the rest of the program sees it.

### Arguments and exit codes

```fsharp
[<EntryPoint>]
let main args =
    match List.ofArray args with
    | [ file ] ->
        printfn "reading %s" file
        0
    | _ ->
        eprintfn "usage: report <file>"
        2
```

The attribute marks the function where the program starts. It must be the last thing in the last file. The number is the exit code, and 0 means success. Without it, the lines at the bottom of `Program.fs` run from top to bottom.

### Exercise

Write `readConfig` for text with lines such as `port=8080`. Skip empty lines and comments that start with `#`. Return a `Map`. Print the port, and the number of entries.

### Solution

```fsharp
let readConfig (text: string) =
    text.Split '\n'
    |> Seq.map (fun line -> line.Trim())
    |> Seq.filter (fun line -> line <> "" && not (line.StartsWith "#"))
    |> Seq.choose (fun line ->
        match line.Split('=', 2) with
        | [| key; value |] -> Some (key.Trim(), value.Trim())
        | _ -> None)
    |> Map.ofSeq

let config = readConfig "# shop\nport = 8080\n\nurl=http://example.com?a=1\n"
printfn "%s %s %d" config["port"] config["url"] config.Count
```

Output:
```text
8080 http://example.com?a=1 2
```

The limit 2 in `Split` keeps the second `=` inside the value. `Seq.choose` drops lines without a sign. A stricter version would return an `Error` with the number of the bad line.

### Key points

- `try ... with` uses patterns, and `finally` needs its own `try`.
- `use` closes a resource at the end of the block.
- `File.ReadLines` is lazy, and `ReadAllLines` loads everything.
- Convert JSON to simple records first, check it, and then build your own types.

### Questions

Question: What is the difference between let and use?
Answer: use is for values that must be disposed, such as files and connections. At the end of the block F# calls Dispose, also when an exception was raised. With let, the resource stays open until the garbage collector finds it.

Question: A function opens a file with use and returns a seq of its lines. The caller gets ObjectDisposedException. Why?
Answer: The sequence is lazy, so nothing is read before the function returns, and by then the file is closed. Read into a list or array inside the function, or place use inside the seq expression so that the file lives as long as the reading.

Question: How do you catch only one type of .NET exception?
Answer: With a type test pattern in the with part: | :? System.IO.FileNotFoundException as e -> ... . Exceptions that fit no case go on to the caller.

Question: Why convert JSON to a separate record and not directly to your domain types?
Answer: The serializer does not know your rules and can leave nulls, and it does not support unions with data by itself. A simple record mirrors the file, and one function checks it and builds valid domain values or returns errors. The file format can then change without touching the rules.

## Modules, projects and packages
When code grows, it needs names that do not clash, files in a sensible order, and libraries from others.

### Modules

A **module** groups functions and values. You reach them with a dot, or open the module and leave the name out.

```fsharp
type Money = { Amount: decimal; Currency: string }

module Money =
    let private round (x: decimal) = System.Math.Round(x, 2)

    let create amount currency = { Amount = round amount; Currency = currency }

    let add a b =
        if a.Currency = b.Currency then
            Ok (create (a.Amount + b.Amount) a.Currency)
        else
            Error $"cannot add {a.Currency} and {b.Currency}"

let price = Money.create 9.999M "EUR"
printfn "%M" price.Amount
printfn "%A" (Money.add price (Money.create 1M "INR"))
```

Output:
```text
10.00
Error "cannot add EUR and INR"
```

A type and a module may share a name, and this is a common style: the data, and beside it the functions for it. `private` hides a helper from other code. That small module is also the place where rules live, such as the rounding.

A **namespace** groups types and modules, as in C#, but it cannot hold functions directly. A file usually starts with one line, either `module Shop.Pricing` for a file with functions or `namespace Shop` for a file with several modules and types. `open Shop.Pricing` in another file then makes its names available.

Put `[<RequireQualifiedAccess>]` above a module or union to force callers to write the full name. That is useful for names such as `Error` or `map` that would clash.

### The order of files

F# reads files from **top to bottom**, in the order of the project file. Code can use only what stands above it, in the file and in the list.

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <Compile Include="Domain.fs" />
    <Compile Include="Pricing.fs" />
    <Compile Include="Program.fs" />
  </ItemGroup>
</Project>
```

People from C# find this strange at first. It has a benefit: circular dependencies between files are impossible, and a newcomer can read the project like a book, from the basic types to the program. A new file must be added to this list, or it is not compiled. If you see "The value or constructor X is not defined" for something that exists, check the order first.

Two types that need each other must be defined together with `and`:

```fsharp
type Folder = { Name: string; Entries: Entry list }

and Entry =
    | File of size: int
    | Sub of Folder

let rec size folder =
    folder.Entries
    |> List.sumBy (function
        | File s -> s
        | Sub f -> size f)

let docs = { Name = "docs"; Entries = [ File 5; File 7 ] }
printfn "%d" (size { Name = "home"; Entries = [ File 1; Sub docs ] })
```

Output:
```text
13
```

### Solutions and packages

A larger system has several projects: a library with the rules, a program and tests. A **solution** file ties them together.

```bash
dotnet new sln -n Shop
dotnet new classlib -lang F# -o src/Shop.Core
dotnet new console -lang F# -o src/Shop.App
dotnet add src/Shop.App reference src/Shop.Core
dotnet add src/Shop.App package FSharp.SystemTextJson
dotnet build
dotnet test
```

NuGet is the package store of .NET, and F# can use every package there, also those written in C#. In a script, `#r "nuget: Name, 1.2.3"` loads one.

| Need | Common choice |
|---|---|
| web services | ASP.NET Core, with Giraffe or its minimal APIs |
| tests | xUnit, NUnit or Expecto, and FsCheck |
| typed access to CSV, JSON and HTML | FSharp.Data |
| SQL | Dapper, Donald, or typed SQL libraries |
| web pages in F# | Fable, which compiles F# to JavaScript |
| formatting code | Fantomas |

`dotnet publish -c Release` creates the files for a server. Add `--self-contained` to include .NET itself.

### Scripts and the prompt

F# teams use `dotnet fsi` a lot. Load your own files in a script with `#load "Domain.fs"`, try a function with real data, and move the result into the project when it is good. In an editor you can send marked lines to the prompt with a key.

### Exercise

You get these three files in the wrong order: `Report.fs` uses `Order` and `total`, `Orders.fs` defines `total` for a list of `Order`, `Types.fs` defines `Order`. Give the right order, and write them in one program as modules.

### Solution

```fsharp
module Types =
    type Order = { Item: string; Price: int }

module Orders =
    open Types
    let total orders = orders |> List.sumBy (fun o -> o.Price)

module Report =
    open Types
    let line (orders: Order list) =
        $"{List.length orders} orders, {Orders.total orders} in total"

let orders: Types.Order list =
    [ { Item = "pen"; Price = 3 }; { Item = "cup"; Price = 8 } ]
printfn "%s" (Report.line orders)
```

Output:
```text
2 orders, 11 in total
```

The order is `Types.fs`, `Orders.fs`, `Report.fs`: what others need comes first. In real files, each `module` line would be the first line, without `=` and without indentation of the rest.

### Key points

- A module groups functions, and often shares its name with a type.
- Files are compiled in the order of the project file, and code sees only what is above.
- `and` joins types that need each other.
- F# uses all NuGet packages, also those written in C#.

### Questions

Question: Why does the order of files matter in F#?
Answer: The compiler reads files from top to bottom, and code can only use what was defined earlier. This prevents circular dependencies and shows the structure of the program. A definition that seems to be missing is often just in a file further down.

Question: What is the difference between a module and a namespace?
Answer: A module can contain functions, values and types, and becomes a static class for other .NET languages. A namespace contains only types and modules and only gives them a longer name.

Question: How do you define two types that refer to each other?
Answer: Define them in one group with type A = ... and B = .... For functions, use let rec f ... and g .... If it happens often, think about whether the types should be separated in another way.
