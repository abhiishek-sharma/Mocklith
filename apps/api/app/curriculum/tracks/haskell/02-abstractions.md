---
title: Type classes and the shapes of computation
level: intermediate
---

## Type classes share behavior
`show` works on numbers, texts and lists. `==` works on nearly everything. How does one name have many meanings, checked by the compiler? The answer is the **type class**: a named set of functions that a type can support.

### Class and instance

A `class` lists functions with their types. An `instance` gives the code for one type. A function can then ask for any type in the class.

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

The part before `=>` is a **constraint**. `Priced a => [a] -> Int` works for every `a` that has a price. The compiler picks the right instance from the types. A list still holds one type only, so you cannot mix books and seats in it.

This is not a class as in Java. It holds no data, nothing is inherited, and you can write an instance for a type that you did not define.

### The classes you use every day

| Class | Gives | Usually |
|---|---|---|
| `Eq` | `==`, `/=` | derived |
| `Ord` | `<`, `compare`, `max` | derived |
| `Show`, `Read` | text for debugging, and back | derived |
| `Enum`, `Bounded` | ranges, `minBound` | derived |
| `Num`, `Integral`, `Fractional` | arithmetic | for number types |
| `Semigroup`, `Monoid` | joining with `<>`, an empty value | written |
| `Functor`, `Foldable`, `Traversable` | `fmap`, `sum`, `traverse` | derived or written |

A derived `Ord` compares by the order of the forms, and then by the fields from left to right.

### Monoid: things that can be joined

Texts, lists, sums and maps can all be joined, and each has an empty value. `Semigroup` has the operator `<>`, and `Monoid` adds `mempty`. Write these for a small summary type, and you can combine any number of them:

```haskell
data Stats = Stats { count :: Int, total :: Int }
  deriving Show

instance Semigroup Stats where
  Stats a b <> Stats c d = Stats (a + c) (b + d)

instance Monoid Stats where
  mempty = Stats 0 0

one :: Int -> Stats
one n = Stats 1 n

main :: IO ()
main = do
  print (foldMap one [10, 20, 30])
  print (foldMap one [])
  putStrLn (mconcat ["a", "-", "b"])
```

Output:
```text
Stats {count = 3, total = 60}
Stats {count = 0, total = 0}
a-b
```

`foldMap` turns each item into a `Stats` and joins them all. Because joining is **associative**, the work can be split into parts and the parts joined later. That is why reports and parallel jobs like monoids.

### Laws

A class often comes with rules that the compiler cannot check. For a monoid: `(a <> b) <> c` equals `a <> (b <> c)`, and joining with `mempty` changes nothing. Code that uses the class relies on them. An instance that breaks a law compiles and then gives strange results.

### One instance per type

A type can have only one instance of a class in the whole program. Numbers can be joined by adding or by multiplying, so there is no `Monoid Int`. The library has two wrappers, `Sum` and `Product`. This is the usual answer when you need a second behavior: wrap the type in a `newtype`. An instance should live in the module of its class or of its type. Elsewhere it is called an **orphan instance**, and two libraries can then clash.

A class can also depend on another class. `class Eq a => Ord a` means that every type in `Ord` must be in `Eq` first. So a function with `Ord a =>` may use `==` too.

### Exercise

`sortOn` sorts by a key. Define `newtype Reverse = Reverse Int` with an `Ord` instance that turns the order around, and use it to sort `[3, 1, 2]` from large to small.

### Solution

```haskell
import Data.List (sortOn)

newtype Reverse = Reverse Int
  deriving Eq

instance Ord Reverse where
  compare (Reverse a) (Reverse b) = compare b a

main :: IO ()
main = print (sortOn Reverse [3, 1, 2])
```

Output:
```text
[3,2,1]
```

Only `compare` is needed, and the other functions of `Ord` have default code that uses it. The library already has this wrapper as `Down` in `Data.Ord`.

### Key points

- A type class is a set of functions, and an instance is the code for one type.
- `Priced a =>` is a constraint on the type variable.
- A type has one instance per class, so use a `newtype` for a second behavior.
- Many classes have laws that you must check yourself.

### Questions

Question: What does the part before the arrow mean in the type Priced a => [a] -> Int?
Answer: It is a constraint. The function accepts a list of any type a, as long as that type has an instance of Priced, so price can be called on its items.

Question: How does a type class differ from an interface in Java?
Answer: The instance is separate from the type, so you can add it later, also for types you do not own. The compiler picks it from the types and not from an object at run time. It can also depend on the result type, as in mempty, where there is no argument at all.

Question: Why is there no Monoid instance for Int?
Answer: There are two good ways to join numbers, adding and multiplying, and a type can have only one instance per class. So the library wraps the number in Sum or Product, and you choose.

## Functor and Applicative
You have a function for plain values, but your value is inside something: a `Maybe`, a list, an `IO` action. You do not want to unpack it by hand each time. Two classes solve this.

### Functor: change what is inside

`fmap :: (a -> b) -> f a -> f b` applies a function inside the container and keeps its shape. The operator `<$>` is the same function.

```haskell
data Tree a = Leaf | Node (Tree a) a (Tree a)

instance Functor Tree where
  fmap _ Leaf         = Leaf
  fmap f (Node l x r) = Node (fmap f l) (f x) (fmap f r)

instance Foldable Tree where
  foldr _ end Leaf         = end
  foldr f end (Node l x r) = foldr f (f x (foldr f end r)) l

main :: IO ()
main = do
  print (fmap (+ 1) (Just 4))
  print (length <$> ["tea", "coffee"])
  let tree = Node (Node Leaf 1 Leaf) 2 (Node Leaf 3 Leaf)
  print (sum (fmap (* 10) tree))
  print (foldr (:) [] tree)
```

Output:
```text
Just 5
[3,6]
60
[1,2,3]
```

With `fmap (+ 1) Nothing` the result is `Nothing`. The function never sees the empty case. For your own container you write the instance, or let GHC do it with `deriving Functor`. `Foldable` lets a type be reduced to one value. From `foldr` alone you get `sum`, `length`, `elem`, `maximum` and `toList`.

The law of `Functor`: `fmap id` changes nothing. So `fmap` may not drop or reorder items.

### Applicative: a function with several wrapped arguments

`fmap` handles one argument. Suppose a `User` needs a name and an age, and both are `Maybe`. `User <$> name` gives a `Maybe` that contains a function waiting for the age. The operator `<*>` applies a wrapped function to a wrapped value.

```haskell
data User = User String Int
  deriving Show

nonEmpty :: String -> Maybe String
nonEmpty "" = Nothing
nonEmpty s  = Just s

validAge :: Int -> Maybe Int
validAge n
  | n >= 0    = Just n
  | otherwise = Nothing

main :: IO ()
main = do
  print (User <$> nonEmpty "Mina" <*> validAge 31)
  print (User <$> nonEmpty "" <*> validAge 31)
  print ((+) <$> [1, 2] <*> [10, 20])
```

Output:
```text
Just (User "Mina" 31)
Nothing
[11,21,12,22]
```

Read `User <$> a <*> b` as "call `User` with what is in `a` and in `b`, if both are there". With lists you get every combination. `pure` puts a plain value into the container with nothing special about it.

`a *> b` runs both and keeps the second result, and `a <* b` keeps the first. Parsers use these a lot.

### traverse: a list of checks

A very common need: apply a check to every item, and get one answer for the whole list. `map` gives a list of `Maybe`. `traverse` gives a `Maybe` of a list.

```haskell
validAge :: Int -> Maybe Int
validAge n = if n >= 0 then Just n else Nothing

main :: IO ()
main = do
  print (map validAge [3, -5])
  print (traverse validAge [3, 5])
  print (traverse validAge [3, -5])
  print (sequenceA [Just 1, Just 2])
```

Output:
```text
[Just 3,Nothing]
Just [3,5]
Nothing
Just [1,2]
```

`sequenceA` is `traverse id`: it turns a list of containers inside out. The function `mapM_` from the lesson on effects is the same idea for actions whose results you do not need.

### Collect all errors

With `Either`, `<*>` stops at the first `Left`. Because the arguments do not depend on each other, a different type can check them all. The type `Validation` in several libraries does this: it joins the errors with `<>`. It has an `Applicative` instance but no `Monad`, since a later step could not depend on a value that is not there.

### More things are functors

`IO` is a functor: `length <$> getLine` is an action that reads a line and gives its length. `Either e` is one, and `fmap` changes only a `Right`. A pair is one, and `fmap` changes only its second part. Even a function is a functor: `fmap f g` is the same as `f . g`, because the "inside" of a function is its result. A `Map k` changes its values and keeps its keys.

So when you see an unknown type with one free parameter, first ask what `fmap` does for it. `f <$ x` replaces what is inside with the plain value `f`, and `void x` replaces it with `()`, which is useful when an action returns something that nobody needs.

### Exercise

Write `both :: Maybe a -> Maybe b -> Maybe (a, b)` with `<$>` and `<*>`. Print `both (Just 1) (Just 'x')` and `both (Just 1) (Nothing :: Maybe Int)`.

### Solution

```haskell
both :: Maybe a -> Maybe b -> Maybe (a, b)
both a b = (,) <$> a <*> b

main :: IO ()
main = do
  print (both (Just 1) (Just 'x'))
  print (both (Just 1) (Nothing :: Maybe Int))
```

Output:
```text
Just (1,'x')
Nothing
```

`(,)` is the function that makes a pair.

### Key points

- `fmap` or `<$>` changes the values inside and keeps the shape.
- `f <$> a <*> b` calls a function with several wrapped arguments.
- `traverse` applies a check to each item and turns the result inside out.
- `Applicative` fits steps that do not depend on each other.

### Questions

Question: What is the difference between map and traverse with a function that returns Maybe?
Answer: map gives a list of Maybe values, one per item. traverse gives one Maybe: Just the whole list if every item passed, and Nothing if any failed.

Question: When is Applicative enough, and when do you need Monad?
Answer: Applicative is enough when the steps are independent and only their results are combined. You need Monad when a step must look at the result of an earlier one to decide what to do.

Question: What must a lawful Functor instance not do?
Answer: It must not change the structure. fmap id must give back the same value, so an instance may not drop, repeat or reorder the items, and it only changes the values.

## Monads connect steps that depend on results
Often step two needs the answer of step one. You read a port as text, turn it into a number, and only then check the range. A **monad** is a type with a way to do this: run one step, and pass its result to a function that chooses the next.

### The operator behind do

The class has one main function, called bind: `(>>=) :: m a -> (a -> m b) -> m b`. For `Either`, it means: if a step gives `Left`, stop and return the error, otherwise pass the value on. `do` notation writes such steps line by line.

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

The compiler rewrites `readPort` to `parsePort text >>= \n -> checkRange n`, or just `parsePort text >>= checkRange`. `reads` returns a list of possible readings, each with the text left over, so `[(n, "")]` means one reading and nothing left.

### Each type decides what "then" means

| Type | What bind does |
|---|---|
| `Maybe` | stops at the first `Nothing` |
| `Either e` | stops at the first `Left` and keeps the reason |
| list | tries every item and joins all results |
| `IO` | runs the first action, then the next |
| `State s` | passes a changing state along |
| `Reader r` | gives every step the same settings |
| parsers | continues with the text that is left |

The list monad looks surprising at first. It is a nested loop, and a comprehension is another way to write it:

```haskell
labels :: [String]
labels = do
  size <- ["S", "M"]
  color <- ["red", "blue"]
  if size == "S" && color == "blue"
    then []
    else pure (size ++ "-" ++ color)

main :: IO ()
main = print labels
```

Output:
```text
["S-red","M-red","M-blue"]
```

The empty list means "no result on this path", like `Nothing`.

### Functions that work for every monad

`Control.Monad` has helpers for all of them: `mapM` and `forM` for a list of steps, `when` and `unless`, `foldM` for a fold whose step can fail, `replicateM`, and `>=>`, which joins two functions of the form `a -> m b`. You learn them once and use them with `IO`, `Either` and parsers.

```haskell
import Control.Monad (foldM)

pay :: Int -> Int -> Either String Int
pay balance amount
  | amount > balance = Left ("cannot pay " ++ show amount)
  | otherwise        = Right (balance - amount)

main :: IO ()
main = do
  print (foldM pay 100 [30, 50])
  print (foldM pay 100 [30, 80, 5])
```

Output:
```text
Right 20
Left "cannot pay 80"
```

### One monad per block

All lines of a `do` block have the same monad. Inside an `IO` block you cannot write `n <- parsePort text`, because that is an `Either`. Use `case` on it, or a transformer, which a later lesson shows. If you see "Couldn't match type IO with Either", look for this mistake.

### The three functions side by side

- `fmap :: (a -> b) -> m a -> m b`: a plain function.
- `<*> :: m (a -> b) -> m a -> m b`: a wrapped function.
- `=<< :: (a -> m b) -> m a -> m b`: a function that itself returns something wrapped.

If you use `fmap` with a function that returns a `Maybe`, you get a `Maybe (Maybe b)`. Bind also flattens it. The function `join` does only the flattening.

A lawful monad follows three rules. Put simply: `pure` adds nothing of its own, before or after a step, and the grouping of steps does not matter. So you can move some lines of a `do` block into a new function without changing the result.

### Exercise

`users` maps names to emails and `plans` maps emails to plans, both as lists of pairs. Write `planOf :: String -> Maybe String` with `do` and `lookup`.

### Solution

```haskell
users, plans :: [(String, String)]
users = [("Mina", "m@example.com"), ("Omar", "o@example.com")]
plans = [("m@example.com", "team")]

planOf :: String -> Maybe String
planOf name = do
  email <- lookup name users
  lookup email plans

main :: IO ()
main = print (map planOf ["Mina", "Omar", "Li"])
```

Output:
```text
[Just "team",Nothing,Nothing]
```

`lookup key pairs` returns a `Maybe`, and the block ends early at the first `Nothing`.

### Key points

- Bind passes the result of a step to a function that chooses the next step.
- `do` is a nicer way to write a chain of binds.
- Each type decides what happens between two steps.
- One `do` block uses one monad.

### Questions

Question: In a do block for Either, what happens to the later steps when an early step returns Left?
Answer: They are skipped and the whole block returns that Left. The monad for Either passes a value on only when the step gave Right, so you do not write the check yourself.

Question: Explain a monad without using mathematics.
Answer: It is a type for steps with something extra around the result, such as "may be missing" or "has effects". It offers a way to put a plain value in, and a way to feed the result of one step into a function that returns the next step. The extra part is handled in one place and not by every caller.

Question: When do you use fmap and when bind?
Answer: Use fmap when the function returns a plain value. Use bind when the function itself returns a wrapped value, such as another Maybe. With fmap you would get a Maybe inside a Maybe.

## Folds, maps, sets and text
Lists are fine for passing through data once. For lookups, unique values and real text you need other tools. The package `containers`, which comes with GHC, has the common ones.

### Folds

A **fold** reduces a list to one value with a function and a start value. There are two directions.

```haskell
import Data.List (foldl')

main :: IO ()
main = do
  print (foldr (-) 0 [1, 2, 3])
  print (foldl' (-) 0 [1, 2, 3])
  print (foldr (\n rest -> if n > 2 then [n] else rest) [] [1 ..])
```

Output:
```text
2
-6
[3]
```

`foldr` places brackets from the right: `1 - (2 - (3 - 0))`. `foldl'` places them from the left: `((0 - 1) - 2) - 3`. Choose like this:

- `foldl'` for one number or a map at the end, such as a total. It works in constant memory.
- `foldr` when the result is a list, or when you may stop early. The last line stops at 3, although the input has no end, because the function ignores `rest`.
- Plain `foldl` nearly never. It builds up unfinished work, as the lesson on laziness shows.

### Data.Map

A `Map k v` finds a value by its key. It is a balanced tree, so the key must be in `Ord`, and a lookup takes steps in proportion to the logarithm of the size. It is imported **qualified**, because it uses names such as `filter` that lists also have.

```haskell
import qualified Data.Map.Strict as Map
import qualified Data.Set as Set

sales :: [(String, Int)]
sales = [("Pune", 30), ("Delhi", 50), ("Pune", 20)]

main :: IO ()
main = do
  let totals = Map.fromListWith (+) sales
  print totals
  print (Map.lookup "Pune" totals)
  print (Map.findWithDefault 0 "Goa" totals)
  print (Map.toList (Map.adjust (* 2) "Delhi" totals))
  print (Set.toList (Set.fromList (map fst sales)))
```

Output:
```text
fromList [("Delhi",50),("Pune",50)]
Just 50
0
[("Delhi",100),("Pune",50)]
["Delhi","Pune"]
```

`fromListWith` joins values with the same key. It is the standard way to group and count. A map is always shown and listed in the order of its keys. As with all data, `adjust` returns a new map, which shares most of its parts with the old one.

| Need | Function |
|---|---|
| add or replace | `Map.insert k v m` |
| add or join | `Map.insertWith (+) k 1 m` |
| change, add or remove | `Map.alter f k m` |
| join two maps | `Map.unionWith (+) a b` |
| keep some | `Map.filter`, `Map.filterWithKey` |

Use `Data.Map.Strict` and not `Data.Map.Lazy`. The strict one computes each value when it is stored, so counters do not pile up unfinished sums. `Data.IntMap.Strict` is faster for `Int` keys. `Data.Sequence` is a list with fast access to both ends. The package `unordered-containers` has hash maps, and `vector` has real arrays.

### Text and bytes

`String` is a list of characters, with a separate cell for each one. It is fine for small things and slow for files. Real programs use `Text` from the package `text` for text, and `ByteString` from `bytestring` for raw bytes, such as files and network data.

```haskell
{-# LANGUAGE OverloadedStrings #-}
import qualified Data.Text as T
import qualified Data.Text.IO as TIO

main :: IO ()
main = TIO.putStrLn (T.toUpper (T.strip "  tea "))
```

The first line is a **language extension**. It lets a literal in quotes be a `Text`. `T.pack` and `T.unpack` convert from and to `String`. To turn bytes into text you must name the encoding, for example with `decodeUtf8'`, which returns an error in place of a crash.

### Which structure for which job

Ask how you will read the data. By position from the front: a list. By key: a `Map`. "Have I seen this?": a `Set`. By number with many reads: a `vector`. If you find yourself calling `lookup` on a list of pairs inside a loop, build a `Map` once and use that.

### Exercise

Write `topWord :: String -> Maybe (String, Int)`, which finds the most frequent word. For `"tea or tea or coffee tea"` it is `Just ("tea",3)`, and for an empty text `Nothing`.

### Solution

```haskell
import Data.List (sortOn)
import qualified Data.Map.Strict as Map
import Data.Maybe (listToMaybe)
import Data.Ord (Down (..))

topWord :: String -> Maybe (String, Int)
topWord text = listToMaybe (sortOn (Down . snd) (Map.toList counts))
  where
    counts = Map.fromListWith (+) [(word, 1) | word <- words text]

main :: IO ()
main = do
  print (topWord "tea or tea or coffee tea")
  print (topWord "")
```

Output:
```text
Just ("tea",3)
Nothing
```

`Down` turns the order around, and `listToMaybe` takes the first item safely.

### Key points

- Use `foldl'` for totals, and `foldr` to build lists or to stop early.
- `Map.fromListWith` groups and counts.
- Import `Data.Map.Strict` qualified.
- Use `Text` for real text and `ByteString` for bytes.

### Questions

Question: When do you use foldr and when foldl'?
Answer: Use foldl' to reduce a whole list to one small value, because it computes each step at once and uses constant memory. Use foldr when the result is built lazily, such as a list, or when the function can stop before the end, even on an endless list.

Question: Why is String a poor choice for large texts?
Answer: It is a linked list with one cell per character, so it uses many times the memory of the text and is slow to walk. Text keeps the characters packed in one block and has the usual text functions.

Question: How do you count words in Haskell?
Answer: Build a map with fromListWith (+) from pairs of each word and 1. Equal keys are joined by adding. With Data.Map.Strict each sum is computed at once, so memory stays small.
