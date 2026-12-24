---
title: Going further
level: intermediate
---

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

### Key points

- It skips the next function and passes the same Error on.

### Questions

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

### Key points

- The compiler checks them and then removes them, so at run time only plain numbers remain.

### Questions

Question: Why do units of measure not slow a program down, and what limit comes with that?
Answer: The compiler checks them and then removes them, so at run time only plain numbers remain. For the same reason, a running program cannot look up a value's unit, and data from outside must be given one by hand.
