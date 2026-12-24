---
title: First steps with pure functions
level: basic
---

## Your first Haskell program and GHCi
Haskell is a **functional** language. A program is a set of definitions, and running it means working out their values. Nothing is changed in place. The compiler checks types with great care, so many mistakes never reach a running program. This way of thinking is new for most people, so go slowly and try each example.

### The tools

The main compiler is **GHC**. The usual way to get it is `ghcup`, an installer that manages versions of GHC, of the build tool `cabal` and of the editor support HLS. After that you have these commands:

| Command | Use |
|---|---|
| `ghci` | an interactive prompt |
| `runghc Main.hs` | run a file without making a program |
| `ghc -O2 Main.hs -o app` | compile to a fast program |
| `cabal run` | build and run a project |

Save this as `Main.hs` and run it with `runghc Main.hs`:

```haskell
module Main where

main :: IO ()
main = do
  let count = 3 :: Int
  putStrLn "Hello from Haskell"
  putStrLn ("Packages: " ++ show count)
  print (count * 2)
```

Output:
```text
Hello from Haskell
Packages: 3
6
```

- `module Main where` names the file as a module. For a single file you may leave the line out.
- `main :: IO ()` is a **type signature**. Read `::` as "has the type". `IO ()` is an action that does something in the outside world and gives back nothing useful.
- `do` starts a block of steps that run from top to bottom.
- `let` names a value inside the block.
- `++` joins two texts, and `show` turns a value into text. `print` is `putStrLn` after `show`.

There are no brackets around arguments and no commas between them. `show count` calls `show` with `count`. The brackets in `putStrLn ("Packages: " ++ show count)` only group: they say that the whole text is the one argument.

### Work in GHCi

GHCi is where you learn most. It shows the value of each expression, and commands start with a colon.

```text
ghci> 7 `div` 2
3
ghci> :type not
not :: Bool -> Bool
ghci> :load Main.hs
ghci> main
```

`:type` (or `:t`) shows a type, `:info` (or `:i`) shows where a name is defined and what it supports, and `:reload` (or `:r`) reads the file again after a change. A common way of working is to keep GHCi open next to the editor and reload after each small step.

### Layout matters

Haskell uses indentation in place of braces. The rule: lines that start in the same column belong to the same block, and a line that starts further right continues the line above it. Use spaces and never tabs. When you see "parse error on input", look at the indentation of the line before.

### Names

Names of values and functions start with a small letter: `count`, `parseLine`. Types and modules start with a capital letter: `Int`, `Data.List`. This is a rule of the language and not only a habit. A single quote may be part of a name, so `x'` is a normal name, often used for "the next x".

Comments start with `--` and go to the end of the line. `{-` and `-}` surround longer ones.

### A definition is not an assignment

`count = 3` does not mean "put 3 into count". It means "count is 3", forever, in this scope. Writing `count = count + 1` does not add one. It defines `count` by itself, and the program then runs forever or stops with `<<loop>>`. If you need a new value, give it a new name.

> Turn on warnings from the first day with `ghc -Wall` or `:set -Wall` in GHCi. They find unused names and missing cases.

### Exercise

Write a program with two values, `pens` as 4 and `price` as 25. It prints `4 pens cost 100`.

### Solution

```haskell
module Main where

main :: IO ()
main = do
  let pens = 4 :: Int
      price = 25
  putStrLn (show pens ++ " pens cost " ++ show (pens * price))
```

Output:
```text
4 pens cost 100
```

The two names under `let` start in the same column, so they belong to one block. The type of `price` follows from the multiplication with `pens`.

### Key points

- A Haskell program is a set of definitions that never change.
- A function call has no brackets: `show count`.
- Indentation defines blocks, and tabs cause trouble.
- `:type`, `:info` and `:reload` in GHCi are your main tools.

### Questions

Question: What happens if you write count = count + 1 in Haskell?
Answer: It defines count by itself and not from an older value, because = is a definition and not an assignment. When the value is needed, the program loops forever or stops with a loop error. For a new value you use a new name.

Question: What is the difference between putStrLn and print?
Answer: putStrLn takes a String and writes it as it is. print takes any value with a Show instance, turns it into text with show and writes that. So print "tea" shows the quotes, and putStrLn "tea" does not.

Question: Why do Haskell developers work so much in GHCi?
Answer: It gives quick answers without a build. You can call any function with test values, ask for the type of an expression with :type and reload the file after each change.

## Functions, types and currying
Functions are the main building block, and types are the main documentation. In many cases a Haskell developer reads only the type of a function to know how to use it.

### Reading a type

`length :: [a] -> Int` takes a list and gives an `Int`. A small letter such as `a` is a **type variable**: any type fits. With two arguments the type is `replicate :: Int -> a -> [a]`. The last type is the result.

The basic types are `Int` (64 bits on normal machines, can overflow), `Integer` (any size), `Double`, `Bool`, `Char` and `String`, which is a list of `Char`. Numbers are never converted in silence. Use `fromIntegral` to go from a whole number to another number type. `/` works on `Double`, and `div` and `mod` on whole numbers.

### Writing functions

Choose between results with `if`, with several equations, or with **guards**. A guard is a condition after `|`. The first one that is true wins, and `otherwise` is always true.

```haskell
fee :: Int -> Int
fee weight
  | weight <= 5 = base
  | otherwise   = base + extra * 8
  where
    base  = 40
    extra = weight - 5

main :: IO ()
main = do
  print (fee 3)
  print (fee 8)
  print (fromIntegral (fee 8) / 2 :: Double)
```

Output:
```text
40
64
32.0
```

`where` names helper values for all guards. `let ... in ...` does the same inside an expression. A negative argument needs brackets, `fee (-1)`, or the compiler reads a subtraction.

### Currying and partial application

Every function takes exactly one argument. `replicate 3 'x'` is really `(replicate 3) 'x'`: the first call gives a function that waits for the rest. This is called **currying**, and it explains the arrows in the type. Giving fewer arguments than a function can take is **partial application**, and it is how you make small functions from larger ones.

```haskell
import Data.Char (toUpper)

addTax :: Int -> Int -> Int
addTax percent amount = amount + amount * percent `div` 100

shout :: String -> String
shout = map toUpper . reverse

main :: IO ()
main = do
  print (map (addTax 10) [100, 200])
  print (map (* 2) [1, 2, 3])
  print (filter (> 15) [10, 20, 30])
  putStrLn (shout "tea")
  print $ sum $ map (addTax 5) [100, 200]
```

Output:
```text
[110,220]
[2,4,6]
[20,30]
AET
315
```

- `addTax 10` is a function of type `Int -> Int`. So put the argument that changes least first.
- `(* 2)` and `(> 15)` are **sections**: operators with one side filled in. `(- 2)` is the number minus two, so write `subtract 2`.
- `f . g` joins two functions: first `g`, then `f`. `shout` has no visible parameter, because it is defined as the join of two functions.
- `$` calls a function with everything to its right. It only saves brackets.
- Backquotes around a name turn a function into an operator, as with `div` in the code above.

A function without a name is a **lambda**: `\n -> n * 2`. The backslash stands for the start of the parameters.

### Functions that take functions

`map` and `filter` are **higher-order functions**, because they take a function. This is how Haskell shares work: the general part is written once. Common ones are `map`, `filter`, `foldr`, `zipWith`, `any`, `all`, `takeWhile` and `iterate`.

### Let the compiler help

GHC can find types by itself, but write a signature for every top-level function. It is checked documentation, and errors then appear where the mistake is. If you do not know what goes in a place, write `_` there. The error lists the type that is needed and names that fit. This is called a **typed hole**.

### Exercise

Write `clamp :: Int -> Int -> Int -> Int`. `clamp low high n` returns `n`, but not less than `low` and not more than `high`. Use it with `map` to bring `[5, 50, 500]` into the range 10 to 100.

### Solution

```haskell
clamp :: Int -> Int -> Int -> Int
clamp low high = max low . min high

main :: IO ()
main = print (map (clamp 10 100) [5, 50, 500])
```

Output:
```text
[10,50,100]
```

The number comes last in the type, so `clamp 10 100` is ready to be used with `map`.

### Key points

- The last type in a signature is the result, and small letters stand for any type.
- Every function takes one argument, so a call with fewer arguments gives a function.
- `f . g` joins functions, and `$` saves brackets.
- Put the argument that changes most at the end.

### Questions

Question: What is currying?
Answer: A function of several arguments is a function that takes one argument and returns a function for the rest. In Haskell all functions work this way. It makes partial application natural, for example map (addTax 10) prices.

Question: What does the type [a] -> Int tell you about a function?
Answer: It takes a list of any type and returns an Int. Since it knows nothing about a, it cannot look inside the items. So the result can depend only on the shape of the list, such as its length.

Question: What is the difference between . and $?
Answer: The dot joins two functions into a new one and does not call them. The dollar sign calls the function on its left with the value on its right, with the lowest priority, so that you need fewer brackets.

## Lists, patterns and recursion
The list is the everyday collection in Haskell. There are no loops, so you handle a list with ready-made functions, with a comprehension or with a function that calls itself.

### How a list is built

A list is either empty, `[]`, or a first item in front of another list, `x : rest`. The operator `:` is called **cons**. `[1, 2, 3]` is short for `1 : 2 : 3 : []`. All items have the same type. Taking the first item is fast. Reaching item number n takes n steps, and `length` walks the whole list.

### Patterns and recursion

A **pattern** on the left side of an equation describes the shape of the argument. You write one equation for the empty list and one for the rest. The function calls itself on the shorter list until nothing is left.

```haskell
total :: [Int] -> Int
total []         = 0
total (x : rest) = x + total rest

steps :: [a] -> [(a, a)]
steps (x : y : rest) = (x, y) : steps (y : rest)
steps _              = []

main :: IO ()
main = do
  print (total [10, 20, 12])
  print (steps "tea")
```

Output:
```text
42
[('t','e'),('e','a')]
```

Read `total` as two facts: the total of nothing is 0, and the total of a list is the first item plus the total of the others. The brackets around `x : rest` are needed. `_` fits anything and gives no name. Equations are tried from top to bottom.

`case` does the same inside an expression:

```haskell
describe :: [Int] -> String
describe items = case items of
  []  -> "none"
  [x] -> "only " ++ show x
  _   -> show (length items) ++ " items"
```

### Ranges and comprehensions

`[1 .. 5]` counts, and `[10, 20 .. 50]` counts in steps. A **comprehension** builds a list from others: the part before `|` is the result, `<-` takes each item, and a condition keeps some.

```haskell
main :: IO ()
main = do
  print [n * n | n <- [1 .. 10], even n]
  print [(size, n) | size <- "SM", n <- [1, 2 :: Int]]
  print (takeWhile (< 40) [n * n | n <- [1 ..]])
```

Output:
```text
[4,16,36,64,100]
[('S',1),('S',2),('M',1),('M',2)]
[0,1,4,9,16,25,36]
```

The last list has no end. Haskell computes only the items that are asked for, as the lesson on laziness explains.

### Functions you should know

| Function | Example | Result |
|---|---|---|
| `take`, `drop` | `take 2 [5,6,7]` | `[5,6]` |
| `splitAt`, `span` | `span (< 3) [1,2,3,1]` | `([1,2],[3,1])` |
| `zip`, `zipWith` | `zipWith (+) [1,2] [10,20]` | `[11,22]` |
| `elem` | `elem 3 [1,2,3]` | `True` |
| `concatMap` | `concatMap show [1,2]` | `"12"` |
| `words`, `unwords` | `words "a b"` | `["a","b"]` |
| `lines`, `unlines` | `lines "a\nb"` | `["a","b"]` |
| `replicate` | `replicate 3 'x'` | `"xxx"` |

`Data.List` has more: `sort`, `sortOn`, `group`, `nub`, `partition`, `intercalate`, `isPrefixOf`.

### Functions that can fail

`head []`, `maximum []` and `[1,2] !! 5` stop the program with an error. Newer compilers warn about `head`. Write a pattern instead, or use `listToMaybe` from `Data.Maybe`, which gives `Nothing` for an empty list.

> A pattern that misses a case also stops the program at run time. `-Wall` tells you about it when you compile.

### Recursion with a running value

`total` above must remember to add each `x` after the inner call is finished. Often it is better to carry the result so far in an extra parameter, called an **accumulator**. By habit the helper is called `go` and is hidden in a `where`: `go acc (x : rest) = go (acc + x) rest`. When the list is empty, `go` returns the accumulator. To build a list in this way, add to the front and `reverse` it at the end. Never write `acc ++ [x]` in a loop. It walks the whole list for each new item, so the time grows with the square of the length.

In a pattern, `all@(x : rest)` names the parts and also the whole list.

### Exercise

Write `runs :: String -> [(Char, Int)]`, which counts equal neighbors. `runs "aabccc"` is `[('a',2),('b',1),('c',3)]`. Use `span`.

### Solution

```haskell
runs :: String -> [(Char, Int)]
runs [] = []
runs (c : rest) = (c, 1 + length same) : runs others
  where
    (same, others) = span (== c) rest

main :: IO ()
main = print (runs "aabccc")
```

Output:
```text
[('a',2),('b',1),('c',3)]
```

`span` splits the rest into the equal characters at the front and the others. The function goes on with the others, which is always a shorter list, so it ends.

### Key points

- A list is `[]` or `x : rest`, and functions follow these two shapes.
- A recursive function has an end case and a step to something smaller.
- Comprehensions build lists with `<-` and conditions.
- Avoid `head` and `!!`, and use patterns.

### Questions

Question: How do you loop over a list in Haskell?
Answer: Usually with map, filter, a fold or a comprehension. When none fits, you write a recursive function with one equation for the empty list and one for the first item and the rest.

Question: Why is head a dangerous function?
Answer: Its type says that it always gives an item, but an empty list has none, so it stops the program. A pattern match or listToMaybe makes the empty case visible and the compiler can check it.

Question: What does the pattern (x : y : rest) match?
Answer: A list with at least two items. x is the first, y the second and rest is the list of the others, which may be empty. Shorter lists need another equation.

## Data types with fixed choices
Good Haskell code starts with types. You describe which values can exist, and then the functions almost write themselves.

### One of several forms

A `data` type lists the forms a value can take. Each form has a name, called a **constructor**, and can carry its own data. You read the value with pattern matching, one equation per form.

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

This lets you make wrong states impossible. A shipped order always has a tracking code, because the form requires one. There is no order that is a draft and shipped.

### Records name the fields

With several fields, names are clearer than positions. Each field name is also a function that reads the field.

```haskell
data Item = Item
  { name  :: String
  , price :: Int
  } deriving (Show, Eq)

raise :: Int -> Item -> Item
raise extra item = item { price = price item + extra }

main :: IO ()
main = do
  let pen = Item { name = "pen", price = 20 }
  print (raise 5 pen)
  print (pen == raise 0 pen)
```

Output:
```text
Item {name = "pen", price = 25}
True
```

`item { price = ... }` makes a new record with one field changed. `deriving` asks the compiler to write common abilities: `Show` for text, `Eq` for `==`, `Ord` for comparing, `Enum` and `Bounded` for `[minBound ..]`.

Field names are normal functions, so two records in one module cannot easily share a field name. Many teams use prefixes such as `itemName`, or language extensions that allow `item.name`.

> Do not put field names on a type with several forms. Reading a field that the form does not have stops the program.

### Maybe and Either

Haskell has no null. A value that may be missing has the type `Maybe a`, which is defined as `Nothing` or `Just a`. `Either e a` is `Left e` or `Right a`: by habit a reason, or the good result. The type forces you to look before you use the value.

```haskell
safeDivide :: Int -> Int -> Maybe Int
safeDivide _ 0 = Nothing
safeDivide a b = Just (a `div` b)

main :: IO ()
main = do
  print (safeDivide 10 2)
  print (safeDivide 10 0)
  print (maybe "none" show (safeDivide 9 3))
```

Output:
```text
Just 5
Nothing
"3"
```

`maybe default f value` handles both cases in one call. Lookups in the libraries return `Maybe` too. `Maybe` and `Either` take a type as a parameter. Your types can do the same: `data Tree a = Leaf | Node (Tree a) a (Tree a)` is a tree of anything, and it refers to itself.

### newtype and type

| Word | Makes | Cost at run time |
|---|---|---|
| `data` | a new type with any forms | a small box |
| `newtype` | a new type around exactly one value | none |
| `type` | a second name for the same type | none, and no protection |

`newtype UserId = UserId Int` stops you from passing an order number where a user is expected. `type Name = String` only helps the reader.

### How to model a problem

1. Write down the states in words, such as "a payment is waiting, done or refused".
2. Make each state a form, and give it only the data that exists in that state.
3. Replace each `Bool` that is hard to read. `ship True False` says nothing, and `ship Express Unpaid` does.
4. Use a `newtype` for each kind of id and amount.
5. Compile with `-Wall`, so that every function covers every form.

When the rules change later, you add a form, and the compiler shows each function that must be changed. This is why Haskell developers begin with types.

### Exercise

Define `Shape` with a circle (radius) and a rectangle (two sides), and write `area :: Shape -> Double`. Use 3 in place of pi. A circle of 2 has the area 12.0.

### Solution

```haskell
data Shape
  = Circle Double
  | Rect Double Double

area :: Shape -> Double
area (Circle r) = 3 * r * r
area (Rect a b) = a * b

main :: IO ()
main = print (map area [Circle 2, Rect 2 3])
```

Output:
```text
[12.0,6.0]
```

Both forms have the type `Shape`, so they can be in one list.

### Key points

- A `data` type lists forms, and each form carries only its own data.
- Record update makes a new value with some fields changed.
- `Maybe` replaces null, and `Either` adds a reason.
- `newtype` gives a separate type without a cost.

### Questions

Question: Why is a data type with three forms better than one record with several fields that may be empty?
Answer: Each form carries only the data that makes sense for it, so impossible combinations cannot be built. Pattern matching also makes you handle each form, and warnings point out a missing one.

Question: What is the difference between data, newtype and type?
Answer: data makes a new type with one or more forms. newtype makes a new type around exactly one value and has no cost at run time. type only gives another name to an existing type, so the compiler does not stop you from mixing them.

Question: How does Haskell avoid null errors?
Answer: A normal type has no empty value. If something may be missing, its type is Maybe a, and you must match on Just and Nothing before you can use the value.

## Pure functions and separate effects
A **pure** function gives the same result for the same input and does nothing else. In Haskell all ordinary functions are pure. But a program must also print, read files and talk to the network. These effects have a special type, `IO`, so you can see from the type which code touches the outside world.

### What the type tells you

`String -> String` cannot print, read the clock or change a file. `String -> IO ()` can. An `IO a` value is an **action**: a description of work that gives an `a` when it runs. Naming an action does not run it. It runs only when it becomes part of `main`.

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

### Steps in a do block

| You write | Meaning |
|---|---|
| `action` | run it and ignore the result |
| `x <- action` | run it and call the result `x` |
| `let x = value` | name a pure value, no action |
| `pure value` | an action that does nothing and gives this value |

`return` is an older name for `pure`. It does not end the block, unlike in other languages.

The most common mistake is to use an action as if it were its result. `length getLine` does not compile, because `getLine` is an `IO String` and not a `String`. You cannot take a value out of `IO`. You use it inside another `IO` action with `<-`.

### Repeating and choosing

There is no loop statement, but functions that take actions. `mapM_` and `forM_` run an action for each item, and `when` runs one only if a condition is true.

```haskell
import Control.Monad (forM_, when)

report :: [(String, Int)] -> [String]
report rows = [name ++ ": " ++ show n | (name, n) <- rows, n > 0]

main :: IO ()
main = do
  let rows = [("pens", 3), ("cups", 0), ("books", 5)]
  forM_ (report rows) putStrLn
  when (length rows > 2) $ putStrLn "long list"
  total <- pure (sum (map snd rows))
  print total
```

Output:
```text
pens: 3
books: 5
long list
8
```

`mapM` without the underscore also collects the results in a list.

### Reading input safely

`read "12"` stops the program if the text does not fit. `readMaybe` returns a `Maybe`.

```haskell
import Text.Read (readMaybe)

parse :: String -> Maybe Int
parse text = readMaybe text

main :: IO ()
main = print (map parse ["12", " 7 ", "x"])
```

Output:
```text
[Just 12,Just 7,Nothing]
```

A program that asks the user looks like this:

```haskell
import System.IO (hFlush, stdout)
import Text.Read (readMaybe)

ask :: IO Int
ask = do
  putStr "Weight: "
  hFlush stdout
  line <- getLine
  case readMaybe line of
    Just n  -> pure n
    Nothing -> putStrLn "Please type a number." >> ask
```

`hFlush` sends the text to the screen before the program waits. `a >> b` runs `a`, then `b`. The action calls itself to ask again. `readFile`, `writeFile` and `appendFile` work with whole files, and `getArgs` from `System.Environment` gives the command line.

### A pure core and a thin edge

Put the decisions in pure functions, and keep `main` small: read, call the pure part, write. Pure code is easy to test, because you compare a result with an expected value. It is also safe to run in parallel, to cache and to move around.

### Time, random numbers and settings

The clock and random numbers are effects too, because they give a different answer each time. So `getCurrentTime` is an `IO` action. Do not call it deep inside your rules. Read the time once in `main` and pass it as an argument: `isLate :: UTCTime -> Order -> Bool` stays pure, and a test can pass any time it likes. Do the same with settings from the environment. To end a program with an error code for the shell, use `exitWith (ExitFailure 1)` or `die "message"` from `System.Exit`.

### Exercise

Write a pure `average :: [Int] -> Maybe Double`, and an action `showAverage :: [Int] -> IO ()` that prints the average or `no data`. Try it with `[4, 5]` and `[]`.

### Solution

```haskell
average :: [Int] -> Maybe Double
average [] = Nothing
average ns = Just (fromIntegral (sum ns) / fromIntegral (length ns))

showAverage :: [Int] -> IO ()
showAverage ns = putStrLn (maybe "no data" show (average ns))

main :: IO ()
main = mapM_ showAverage [[4, 5], []]
```

Output:
```text
4.5
no data
```

The calculation can be tested without any output, and the printing is one line.

### Key points

- A function without `IO` in its type has no effects.
- `x <- action` runs an action, and `let x = value` only names a value.
- `pure` gives a value and does not leave the block.
- Keep decisions pure and `main` thin.

### Questions

Question: What does it tell you when a function's type has no IO in it?
Answer: The function is pure, so it depends only on its arguments and does no printing, file access or other effects. That makes it easy to test, because the same input always gives the same result.

Question: How do you get the String out of an IO String?
Answer: You do not take it out. Inside another IO action you write line <- getLine, and line is a String for the steps that follow. The function that does this has IO in its own type, so the effect stays visible.

Question: What is the difference between <- and let in a do block?
Answer: The arrow runs an action and names its result. let names a pure expression and runs nothing. If you write let line = getLine, then line is the action itself, and no input is read.
