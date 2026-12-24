---
title: Haskell
group: languages
summary: Write pure, strongly typed functional programs and control effects through types.
aliases: GHC, Haskell functional programming
---

# Basic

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

Question: Why is a data type with three forms better than one record with several fields that may be empty?
Answer: Each form carries only the data that makes sense for it, so impossible combinations cannot be built. Pattern matching also makes you handle each form, and warnings point out a missing one.

# Intermediate

## Type classes share behavior
A type class names a set of functions that a type can support, such as `Show` for turning a value into text or `Eq` for comparing. An instance gives the code for one type. A function can then ask for any type in the class: `Priced a => [a] -> Int` works for every `a` that has a price. The compiler picks the right instance from the types. A list still holds one type only, so you cannot mix books and seats in it. A type can have only one instance per class. When you need a second behavior, wrap the type in a `newtype`.

```haskell
class Priced a where
  price :: a -> Int

data Book = Book
newtype Seat = Seat Int

instance Priced Book where
  price Book = 20

instance Priced Seat where
  price (Seat row) = 100 - row

total :: Priced a => [a] -> Int
total items = sum (map price items)

main :: IO ()
main = do
  print (total [Book, Book])
  print (total [Seat 1, Seat 10])
```

Output:
```text
40
189
```

Question: What does the part before the arrow mean in the type Priced a => [a] -> Int?
Answer: It is a constraint. The function accepts a list of any type a, as long as that type has an instance of Priced, so price can be called on its items.

## Monads connect steps that depend on results
A monad is a type with a way to run a second step that uses the result of the first. For `Either`, that means: if a step gives `Left`, stop and return the error, otherwise pass the value on. `do` notation writes such steps line by line. The same notation works for `Maybe`, `IO`, lists and parsers, and each type decides what "then" means. If your steps do not depend on each other, the simpler `Applicative` style is enough. Use `fmap`, from `Functor`, when you only change the value inside.

```haskell
parsePort :: String -> Either String Int
parsePort text = case reads text of
  [(n, "")] -> Right n
  _         -> Left "not a number"

checkRange :: Int -> Either String Int
checkRange n
  | n >= 1 && n <= 65535 = Right n
  | otherwise            = Left "out of range"

readPort :: String -> Either String Int
readPort text = do
  n <- parsePort text
  checkRange n

main :: IO ()
main = do
  print (readPort "8080")
  print (readPort "99999")
  print (readPort "abc")
```

Output:
```text
Right 8080
Left "out of range"
Left "not a number"
```

Question: In a do block for Either, what happens to the later steps when an early step returns Left?
Answer: They are skipped and the whole block returns that Left. The monad for Either passes a value on only when the step gave Right, so you do not write the check yourself.

# Advanced

## Lazy evaluation and space leaks
Haskell computes a value only when something needs it. Until then it keeps a small note of the work, called a thunk. This allows infinite lists and avoids unused work. The cost is memory. A running total built with `foldl` can become a long chain of unfinished additions. The strict version, `foldl'`, computes each step at once. It evaluates only the outer layer, so a tuple as the running value can still hide thunks inside. Strict fields and bang patterns fix that. The optimizer often removes simple leaks, so use heap profiling on an optimized build to find the real ones.

```haskell
import Data.List (foldl')

data Stats = Stats !Int !Int

step :: Stats -> Int -> Stats
step (Stats count total) n = Stats (count + 1) (total + n)

main :: IO ()
main = do
  let Stats count total = foldl' step (Stats 0 0) [1 .. 100000]
  print count
  print total
  print (take 3 (filter even [1 ..]))
```

Output:
```text
100000
5000050000
[2,4,6]
```

Question: Why can foldl' with a plain tuple as the running value still use too much memory?
Answer: foldl' evaluates only the outer layer, which is the tuple itself. The values inside can stay as growing chains of unfinished work unless you make them strict, for example with strict fields.

## Shared state with software transactional memory
GHC threads are light, so a program can have many thousands. When they share data, locks are easy to get wrong. Software transactional memory, STM, lets you group reads and writes of `TVar` values in a block that runs with `atomically`. Other threads see all of the changes or none. If another thread changed something you read, your block runs again. `check` or `retry` makes the block wait until a value it read changes. The type `STM` does not allow `IO` inside, because a block may run several times. Long blocks on busy data can restart often, so keep them short.

```haskell
import Control.Concurrent.STM

transfer :: TVar Int -> TVar Int -> Int -> STM ()
transfer from to amount = do
  balance <- readTVar from
  check (balance >= amount)
  modifyTVar' from (subtract amount)
  modifyTVar' to (+ amount)

main :: IO ()
main = do
  a <- newTVarIO 100
  b <- newTVarIO 0
  atomically (transfer a b 30)
  left  <- readTVarIO a
  right <- readTVarIO b
  print (left, right)
```

Output:
```text
(70,30)
```

Question: Why does the type system stop you from sending an email inside an STM block?
Answer: A block can be run again when another thread changes data it read, so an effect such as an email could happen several times. STM allows only transactional reads and writes, which can be thrown away safely.
