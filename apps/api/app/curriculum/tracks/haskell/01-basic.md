---
title: The basics
level: basic
---

## Pure functions and separate effects
A pure function gives the same result for the same input and does nothing else. In Haskell all ordinary functions are pure. Printing, reading files and other effects have a special type, `IO`, so you can see from the type which code touches the outside world. `String -> String` cannot print, while `IO ()` can. The usual design is a pure core with a thin `IO` layer around it. Pure code is easy to test and safe to run in parallel. You cannot simply take a value out of `IO`. You use it inside another `IO` action with `<-`.

```haskell
label :: String -> Int -> String
label name count = name ++ ": " ++ show count

main :: IO ()
main = do
  let line = label "pens" 3
  putStrLn line
  putStrLn (label "books" 5)
```

Output:
```text
pens: 3
books: 5
```

### Key points

- The function is pure, so it depends only on its arguments and does no printing, file access or other effects.

### Questions

Question: What does it tell you when a function's type has no IO in it?
Answer: The function is pure, so it depends only on its arguments and does no printing, file access or other effects. That makes it easy to test, because the same input always gives the same result.

## Data types with fixed choices
A `data` type lists the forms a value can take, and each form can carry its own data. You read the value with pattern matching, one case per form. This lets you make wrong states impossible: a shipped order always has a tracking code because the form requires one. For a value that may be missing, Haskell has `Maybe`, which is `Nothing` or `Just x`, in place of null. Turn on compiler warnings. By default a missing case can compile without a word and then crash at run time.

```haskell
data Order
  = Draft
  | Paid Int
  | Shipped String

describe :: Order -> String
describe Draft          = "not paid yet"
describe (Paid amount)  = "paid " ++ show amount
describe (Shipped code) = "sent as " ++ code

main :: IO ()
main = do
  putStrLn (describe Draft)
  putStrLn (describe (Paid 40))
  putStrLn (describe (Shipped "T-100"))
```

Output:
```text
not paid yet
paid 40
sent as T-100
```

### Key points

- Each form carries only the data that makes sense for it, so impossible combinations cannot be built.

### Questions

Question: Why is a data type with three forms better than one record with several fields that may be empty?
Answer: Each form carries only the data that makes sense for it, so impossible combinations cannot be built. Pattern matching also makes you handle each form, and warnings point out a missing one.
