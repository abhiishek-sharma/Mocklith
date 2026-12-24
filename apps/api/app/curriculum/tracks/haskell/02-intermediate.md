---
title: Going further
level: intermediate
---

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

### Key points

- It is a constraint.

### Questions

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

### Key points

- They are skipped and the whole block returns that Left.

### Questions

Question: In a do block for Either, what happens to the later steps when an early step returns Left?
Answer: They are skipped and the whole block returns that Left. The monad for Either passes a value on only when the step gave Right, so you do not write the check yourself.
