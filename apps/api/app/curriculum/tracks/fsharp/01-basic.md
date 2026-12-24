---
title: The basics
level: basic
---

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

### Key points

- In F# the equals sign outside a let compares two values, so the line only gives true or false.

### Questions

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

### Key points

- When you add a new form later, the wildcard silently handles it and the compiler gives no warning.

### Questions

Question: Why is a wildcard case risky when you match on a union you own?
Answer: When you add a new form later, the wildcard silently handles it and the compiler gives no warning. Listing every form makes the compiler point at each place that needs an update.
