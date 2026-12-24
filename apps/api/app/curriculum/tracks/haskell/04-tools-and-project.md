---
title: Packages, tests and a calculator project
level: advanced
---

## Cabal packages, tests and tools
A single file is enough to learn. A real project has modules, libraries, tests and settings that must be the same on every machine.

### A package

`cabal init` creates a package. Its description is a `.cabal` file:

```text
cabal-version:      3.0
name:               shop
version:            0.1.0.0

common shared
  default-language: GHC2021
  ghc-options:      -Wall
  build-depends:    base, containers, text

library
  import:           shared
  hs-source-dirs:   src
  exposed-modules:  Shop.Price, Shop.Order

executable shop
  import:           shared
  hs-source-dirs:   app
  main-is:          Main.hs
  build-depends:    shop
  ghc-options:      -threaded -rtsopts

test-suite spec
  import:           shared
  type:             exitcode-stdio-1.0
  hs-source-dirs:   test
  main-is:          Spec.hs
  build-depends:    shop, hspec, QuickCheck
```

Keep nearly all code in the library part and make `Main.hs` a few lines. Then the tests can import everything. The module `Shop.Price` is in the file `src/Shop/Price.hs`, and its name must match the path.

| Command | Effect |
|---|---|
| `cabal update` | refresh the list of packages |
| `cabal build`, `cabal run` | build, or build and start |
| `cabal test` | run the tests |
| `cabal repl` | GHCi with the project loaded |
| `cabal freeze` | write the exact versions of all libraries to a file |
| `cabal haddock` | make the documentation |

Libraries come from Hackage, the central archive. For an application, commit the freeze file so that each build is the same. **Stack** is another build tool. It uses fixed sets of library versions that are known to work together. **Nix** is also common in Haskell teams.

### Modules

A module lists what it exports. Everything else stays private, which gives you freedom to change it, and lets GHC optimize better.

```haskell
module Shop.Price
  ( Price
  , mkPrice
  , withTax
  ) where
```

Import with a list, `import Data.List (sortOn)`, or qualified, `import qualified Data.Map.Strict as Map`. Then a reader knows where each name comes from.

### Tests

Pure functions are easy to test. **Hspec** gives readable examples:

```haskell
import Shop.Price
import Test.Hspec
import Test.QuickCheck

main :: IO ()
main = hspec $ do
  describe "withTax" $ do
    it "adds ten percent" $
      withTax 10 200 `shouldBe` 220
    it "never makes a price smaller" $
      property $ \(NonNegative p) -> withTax 10 p >= p
```

The second test uses **QuickCheck**. You state a rule that must hold for all inputs, and the library tries a hundred random ones. If one fails, it searches for a smaller input that also fails and shows that one. Good rules are:

- There and back: `decode (encode x) == Just x`.
- Something that must not change: sorting keeps the length.
- A slow and simple version gives the same result as the fast one.

You can see the idea without a library, by checking all small inputs:

```haskell
import Data.List (sort)

insertSorted :: Int -> [Int] -> [Int]
insertSorted n items = smaller ++ [n] ++ larger
  where
    (smaller, larger) = span (< n) items

staysSorted :: Int -> [Int] -> Bool
staysSorted n items = result == sort result
  where
    result = insertSorted n (sort items)

main :: IO ()
main = print (and [staysSorted n [a, b] | n <- small, a <- small, b <- small])
  where
    small = [-2 .. 2]
```

Output:
```text
True
```

### Tools for daily work

- **HLS**, the language server, shows types, errors and quick fixes in the editor.
- **HLint** suggests simpler code, for example `concatMap` in place of `concat` after `map`.
- **Ormolu** or **Fourmolu** formats the code.
- `Debug.Trace.trace "text" value` prints when `value` is computed. Use it only while you look for a bug, because laziness makes the order surprising.

### Libraries to know

| Need | Common choices |
|---|---|
| JSON | `aeson` |
| Web server | `servant`, `scotty`, `yesod`, all on `warp` |
| HTTP client | `http-client`, `req` |
| Database | `postgresql-simple`, `hasql`, `persistent` |
| Parsing | `megaparsec`, `attoparsec` |
| Threads | `async`, `stm` |
| Command line | `optparse-applicative` |

Before you choose a library, look at when it was last updated and which versions of `base` it allows. A message about "could not resolve dependencies" usually means that two libraries need different versions of a third one.

A pipeline for each change usually runs three steps: check the format, build with `-Wall -Werror`, and run the tests. The first build of a project is slow, because all libraries are compiled, so keep the package store in the cache of the pipeline.

### Key points

- Put the code in a library, and keep the program and the tests thin.
- `-Wall` belongs in every package.
- QuickCheck tests rules with random input and shows a small failing case.
- Commit the freeze file of an application.

### Questions

Question: What is property testing?
Answer: You write a rule that must hold for every input, and the library checks it with many random values. If it finds a failure, it reduces the input to a small one. It finds cases that you did not think of, such as empty lists and negative numbers.

Question: How do you organize a Haskell project so that it is easy to test?
Answer: Put all logic in the library part of the package, mostly as pure functions. The executable only reads the settings and calls it. The test suite depends on the library, and code with effects takes its actions as parameters or from a record.

Question: What does cabal freeze do, and when do you use it?
Answer: It writes the exact version of every library to a file, and later builds use these versions. Use it for applications, so that a build next month is the same. A published library should give ranges and not fixed versions.

## Project: a calculator with its own parser
You will build a program that reads `1 + 2 * 3`, respects the order of operations and reports errors. The parts are the same as in a compiler: a type for expressions, a parser and an evaluator. You will write the parser type yourself in a few lines, which shows how much the classes from earlier lessons give you.

### Step 1: the data

An expression is a number, or an operation on two expressions. The four operations are their own type, so there can be no unknown one. The text `1 + 2 * 3` becomes `Bin Add (Num 1) (Bin Mul (Num 2) (Num 3))`. The tree already holds the right order, so no brackets are needed in it.

### Step 2: what is a parser?

A **parser** is a function from text to a result and the text that is left. It may fail, so the type is `String -> Maybe (a, String)`. This looks like `State` with a `Maybe`, and the instances are similar:

- `fmap` changes the result.
- `<*>` and `>>=` run one parser and then the next on the rest of the text.
- `<|>`, from the class `Alternative`, tries the second parser if the first fails.

From `Alternative` you also get `many p` (zero or more times) and `some p` (one or more) for free.

### Step 3: small parsers

`satisfy` takes one character that passes a test. `token` runs a parser and drops the spaces after it, so no other parser has to think about spaces. `symbol` and `number` are built from these.

### Step 4: the grammar

Three parsers call each other, one per level:

- an expression is terms joined by `+` or `-`,
- a term is factors joined by `*` or `/`,
- a factor is a number or an expression in brackets.

Because a term is read as a whole before the `+` is seen, `*` binds more tightly. `chain` reads one item and then as many pairs of operator and item as there are. It puts each result on the left side, so `10 - 4 - 3` means `(10 - 4) - 3`.

### Step 5: evaluate

`eval` walks the tree. Division by zero is a normal error, so the result is an `Either`.

```haskell
module Main where

import Control.Applicative
import Data.Char (isDigit, isSpace)

data Op = Add | Sub | Mul | Div

data Expr = Num Int | Bin Op Expr Expr

newtype Parser a = Parser { runParser :: String -> Maybe (a, String) }

instance Functor Parser where
  fmap f (Parser p) = Parser $ \s -> case p s of
    Nothing        -> Nothing
    Just (a, rest) -> Just (f a, rest)

instance Applicative Parser where
  pure a = Parser $ \s -> Just (a, s)
  Parser pf <*> pa = Parser $ \s -> case pf s of
    Nothing        -> Nothing
    Just (f, rest) -> runParser (fmap f pa) rest

instance Monad Parser where
  Parser p >>= next = Parser $ \s -> case p s of
    Nothing        -> Nothing
    Just (a, rest) -> runParser (next a) rest

instance Alternative Parser where
  empty = Parser (const Nothing)
  Parser p <|> Parser q = Parser $ \s -> maybe (q s) Just (p s)

satisfy :: (Char -> Bool) -> Parser Char
satisfy ok = Parser step
  where
    step (c : rest) | ok c = Just (c, rest)
    step _                 = Nothing

token :: Parser a -> Parser a
token p = p <* many (satisfy isSpace)

symbol :: Char -> Parser Char
symbol c = token (satisfy (== c))

number :: Parser Expr
number = token (Num . read <$> some (satisfy isDigit))

chain :: Parser Expr -> Parser Op -> Parser Expr
chain item operator = item >>= more
  where
    more left = next left <|> pure left
    next left = do
      op <- operator
      right <- item
      more (Bin op left right)

expr, term, factor :: Parser Expr
expr   = chain term (Add <$ symbol '+' <|> Sub <$ symbol '-')
term   = chain factor (Mul <$ symbol '*' <|> Div <$ symbol '/')
factor = number <|> (symbol '(' *> expr <* symbol ')')

parse :: String -> Either String Expr
parse text = case runParser (many (satisfy isSpace) *> expr) text of
  Just (e, "")   -> Right e
  Just (_, rest) -> Left ("cannot read: " ++ rest)
  Nothing        -> Left "need a number or a bracket"

eval :: Expr -> Either String Int
eval (Num n)         = Right n
eval (Bin op left right) = do
  a <- eval left
  b <- eval right
  case op of
    Add -> Right (a + b)
    Sub -> Right (a - b)
    Mul -> Right (a * b)
    Div | b == 0    -> Left "division by zero"
        | otherwise -> Right (a `div` b)

calculate :: String -> String
calculate text = either ("error: " ++) show (parse text >>= eval)

main :: IO ()
main = mapM_ (putStrLn . calculate)
  ["1 + 2 * 3", "(1 + 2) * 3", "10 - 4 - 3", "8 / (4 - 4)", "2 + x", ""]
```

Output:
```text
7
9
3
error: division by zero
error: cannot read: + x
error: need a number or a bracket
```

`Add <$ symbol '+'` runs the parser for the plus sign and replaces its result with `Add`.

### Step 6: make it a program

To read lines from the user, replace `main` with `interact (unlines . map calculate . lines)`. `interact` passes the whole input through a pure function. Thanks to laziness, each line can be answered as it arrives.

### Limits, and what to use at work

This parser says little about where an error is, and `String` is slow for large inputs. The library `megaparsec` works in the same way, with the same names `many`, `some` and `<|>`. It adds line numbers, better messages and speed. One rule differs: there, `a <|> b` tries `b` only if `a` failed without reading anything, and `try a` removes that limit.

### Exercise

Allow a minus sign in front of a factor, so that `2 * -3` gives `-6`. Change only `factor`.

### Solution

```haskell
factor :: Parser Expr
factor = number <|> brackets <|> negative
  where
    brackets = symbol '(' *> expr <* symbol ')'
    negative = Bin Sub (Num 0) <$> (symbol '-' *> factor)
```

A negative factor is stored as zero minus the factor, so the evaluator needs no change. Because `negative` calls `factor` again, `--3` also works.

### Key points

- A parser is a function from text to a result and the rest of the text.
- With `Functor`, `Monad` and `Alternative` instances you get `many`, `some` and `do` for free.
- One parser per level of the grammar gives the right order of operations.
- Keep parsing and evaluating apart, with a data type between them.

### Questions

Question: What is a parser combinator?
Answer: A function that builds a larger parser from smaller ones, such as many, or the operator that tries an alternative. Each parser is a normal value, so the grammar is written directly in Haskell, without a separate tool.

Question: How does the grammar make multiplication bind more tightly than addition?
Answer: An expression is made of terms, and a term is made of factors joined by multiplication. The parser reads a whole term before it looks for a plus sign. So each product is finished first and becomes one side of the sum.

Question: Why does the project return Either from eval and not throw an exception?
Answer: Division by zero is an expected result of user input. Either shows this in the type, stays pure and is easy to test. An exception could be caught only in IO, and at a moment that depends on laziness.
