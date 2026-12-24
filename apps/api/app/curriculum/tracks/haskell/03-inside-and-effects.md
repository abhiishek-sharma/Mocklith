---
title: Laziness, exceptions, concurrency and advanced types
level: advanced
---

## Lazy evaluation and space leaks
Haskell computes a value only when something needs it. This is called **lazy evaluation**. It allows endless lists and saves work. It also makes memory use harder to predict, and this is the topic that separates beginners from people who run Haskell in production.

### Thunks

Until a value is needed, the program keeps a small note of the work to do. This note is called a **thunk**. When something looks at the value, the thunk runs once, and its result replaces it. So work with a name is done at most once.

```haskell
main :: IO ()
main = do
  print (fst (1, undefined))
  print (length [undefined, undefined])
  let primes = sieve [2 ..]
      sieve (p : rest) = p : sieve [n | n <- rest, n `mod` p /= 0]
      sieve []         = []
  print (take 6 primes)
```

Output:
```text
1
2
[2,3,5,7,11,13]
```

`undefined` stops the program when it is evaluated. Here nobody looks at it. `length` counts the cells and never opens the items. The list of primes has no end, and `take 6` asks for only six.

### How far is a value computed?

A pattern match computes only the outermost constructor. This state is called **weak head normal form**. A pair is "ready" when we know that it is a pair, while its two parts may still be thunks. `seq a b` computes `a` to this state and then gives `b`. `deepseq`, from a library, computes everything inside.

### When thunks pile up

`foldl (+) 0 [1 .. 1000000]` does not add. Without the optimizer it builds the note `((0 + 1) + 2) + 3 ...` and works it out at the end. This growth is a **space leak**: memory held by work that could have been done earlier. `foldl'` computes the running value at each step.

But it computes only to the outermost constructor. With a pair as the running value, the two numbers inside can still grow. Strict fields fix this. The `!` says that a field is computed when the value is built.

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

A **bang pattern** does the same for a parameter: `go !total (x : rest) = go (total + x) rest`.

### Good habits

- Make the fields of long-lived records strict with `!`. The extension `StrictData` does it for a whole module.
- Use `foldl'`, `Data.Map.Strict` and `modifyIORef'`. A quote at the end of a name usually means the strict version.
- Do not use lazy file reading for real work. `readFile` for `String` reads bit by bit and may keep the file open. Use the `Text` or `ByteString` version, or a streaming library such as `conduit`.

### Finding a leak

The optimizer, `-O2`, sees that many values are needed anyway and computes them early. This is **strictness analysis**. So always measure an optimized build.

1. Run the program with `+RTS -s`. Look at the maximum memory in use and at the share of time spent in garbage collection.
2. Build with profiling and run with `+RTS -hc`, which records which functions hold memory over time.
3. Look at the place that grows, and make its state strict.

Laziness is also useful in design. You can write "all solutions" as a list, and take the first one elsewhere. The work stops there.

### Exercise

`mean` walks the list twice, once for `sum` and once for `length`, so the whole list stays in memory. Write it with one strict fold. The mean of 1 to 100000 is 50000.5.

### Solution

```haskell
import Data.List (foldl')

data Acc = Acc !Double !Int

mean :: [Double] -> Double
mean ns = total / fromIntegral count
  where
    Acc total count = foldl' add (Acc 0 0) ns
    add (Acc t c) n = Acc (t + n) (c + 1)

main :: IO ()
main = print (mean [1 .. 100000])
```

Output:
```text
50000.5
```

Each cell can be freed right after its step, because nothing else refers to the list. For an empty list this gives `NaN`, so real code should return a `Maybe`.

### Key points

- A thunk is delayed work, and it runs at most once.
- Matching computes only the outermost constructor.
- A space leak is a growing pile of thunks, often in a running total.
- Use strict fields and functions, and measure an optimized build with `+RTS -s`.

### Questions

Question: Why can foldl' with a plain tuple as the running value still use too much memory?
Answer: foldl' evaluates only the outer layer, which is the tuple itself. The values inside can stay as growing chains of unfinished work unless you make them strict, for example with strict fields.

Question: What is weak head normal form?
Answer: A value is computed far enough to know its outermost constructor, or that it is a function. The parts inside may still be thunks. Pattern matching and seq compute to this point and no further.

Question: A Haskell service uses more memory every hour. What do you check?
Answer: I would run an optimized build with heap profiling and see which data grows. Typical causes are a lazy counter in an IORef or map, a state record with lazy fields, and data kept alive by a thunk that still refers to it. The fix is strict fields and strict update functions.

## Exceptions and resources
You already know `Maybe` and `Either` for failures that belong to the work. The outside world fails in other ways: a file is missing, a connection breaks. In `IO`, Haskell uses **exceptions** for this.

### Throwing and catching

Any type can be an exception if it has a `Show` instance and an empty `Exception` instance. `throwIO` throws one. `try` runs an action and gives an `Either`, with the exception on the left.

```haskell
import Control.Exception

data ShopError
  = OutOfStock String
  | NoSuchOrder Int
  deriving Show

instance Exception ShopError

ship :: Int -> IO String
ship 1 = pure "sent"
ship n = throwIO (NoSuchOrder n)

main :: IO ()
main = do
  good <- try (ship 1) :: IO (Either ShopError String)
  bad <- try (ship 7) :: IO (Either ShopError String)
  print good
  print bad
```

Output:
```text
Right "sent"
Left (NoSuchOrder 7)
```

You must say which type of exception you want, here in the signature. `try` lets every other type pass. This is important: catch what you can handle, and nothing more. `SomeException` catches everything. Use it only at the outermost level, to log the error and answer the user.

### Exceptions from pure code

Pure code can fail too: `div` by zero, `head []`, a missing pattern, or a call to `error`. You can catch such an exception only in `IO`. And because of laziness it appears where the value is used, not where it is written. `evaluate` forces a value at a point that you choose.

```haskell
import Control.Exception

main :: IO ()
main = do
  result <- try (evaluate (10 `div` (0 :: Int)))
  case result of
    Left DivideByZero -> putStrLn "cannot divide by zero"
    Left other        -> print other
    Right n           -> print n
```

Output:
```text
cannot divide by zero
```

With `pure` in place of `evaluate`, `try` would return a `Right` with a thunk inside, and the program would fail later, outside the `try`.

`error` is for bugs: "this cannot happen". Do not use it for wrong input.

### Resources

A file handle or a connection must be closed, also when something fails. `bracket open close use` guarantees that `close` runs.

```haskell
import Control.Exception

main :: IO ()
main = do
  result <- try work
  print (result :: Either IOException Int)
  where
    work = bracket open close use
    open = putStrLn "open" >> pure 5
    close _ = putStrLn "close"
    use n
      | n > 3     = throwIO (userError "too big")
      | otherwise = pure n
```

Output:
```text
open
close
Left user error (too big)
```

`withFile path ReadMode action` is a `bracket` for files. `finally` runs a last action when there is nothing to open. A trap is to return something lazy that still needs the closed resource, as with lazy reading of a file.

### Exceptions from other threads

An exception can also come from outside, at any moment: a time limit or a thread that is being stopped. This is an **asynchronous exception**. A `catch` for `SomeException` would swallow it, and then the thread cannot be stopped. `bracket` handles this correctly. So prefer it to your own `catch`. Many teams use the library `safe-exceptions` or `unliftio`, whose `catch` ignores asynchronous ones.

### Which one to use

| Situation | Use |
|---|---|
| A normal "no" or bad input, in pure code | `Maybe`, `Either` |
| Files, network, database in `IO` | exceptions, with `try` near the caller |
| Must clean up | `bracket` |
| Impossible state | `error`, with a clear text |

Avoid hiding everything in `IO (Either e a)` when the action can throw as well. The caller then has two ways of failing to handle. Say in the documentation what an action throws.

### Handling several types

`catch` and `handle` take the action and a handler function, whose parameter type decides what is caught. For several types use `catches` with a list of `Handler` values. Keep the handled part small: put only the call that can fail inside `try`, and not the ten lines after it. Otherwise you may catch an error from a line that you did not think of and treat it as the wrong problem.

### Exercise

Write `retry :: Int -> IO a -> IO (Either IOException a)`. It tries an action up to the given number of times and returns the first success or the last error. Test it with an action that always fails, and count the tries with an `IORef`.

### Solution

```haskell
import Control.Exception
import Data.IORef

retry :: Int -> IO a -> IO (Either IOException a)
retry times action = do
  result <- try action
  case result of
    Left _ | times > 1 -> retry (times - 1) action
    _                  -> pure result

main :: IO ()
main = do
  tries <- newIORef (0 :: Int)
  let broken = modifyIORef' tries (+ 1) >> throwIO (userError "offline")
  result <- retry 3 broken :: IO (Either IOException ())
  print result
  readIORef tries >>= print
```

Output:
```text
Left user error (offline)
3
```

An `IORef` is a variable that can change, usable only in `IO`. Real code would also wait a little longer before each new try.

### Key points

- `try` needs the type of exception that you want to handle.
- `evaluate` forces a pure value, so that its exception appears there.
- `bracket` closes a resource in every case.
- Do not swallow `SomeException`, because it also stops threads.

### Questions

Question: Why does try (pure (1 `div` 0)) return a Right?
Answer: pure does not compute the value, so try sees no exception and returns a Right with a thunk. The exception appears later, when the value is used. Use evaluate to force it inside the try.

Question: What does bracket guarantee?
Answer: If opening succeeded, the closing action runs once, whether the work ends normally, throws, or is stopped from another thread. It also makes sure that no such stop slips in between opening and registering the close.

Question: Why is it risky to catch SomeException in the middle of a program?
Answer: It also catches exceptions that other threads send to stop this one, such as a timeout, and errors that are bugs. The thread then cannot be cancelled, and problems are hidden. Catch the types that you can handle.

## Threads and software transactional memory
GHC threads are light. They are run by the program itself and not by the operating system, so you can have many thousands. A thread that waits for the network costs only a little memory. You can write simple code that blocks, one thread per connection.

### Starting threads

`forkIO` starts a thread. An `MVar` is a box that is empty or full. `takeMVar` waits until it is full and empties it, and `putMVar` waits until it is empty. So it can carry a result, or work as a lock.

```haskell
import Control.Concurrent
import Control.Monad (forM)

main :: IO ()
main = do
  boxes <- forM [1 .. 3 :: Int] $ \n -> do
    box <- newEmptyMVar
    _ <- forkIO (putMVar box (n * n))
    pure box
  results <- mapM takeMVar boxes
  print results
```

Output:
```text
[1,4,9]
```

The results come in order, because we wait for the boxes in order. When `main` ends, the whole program ends, even if other threads are still working. If a forked thread throws, the others do not notice. In real programs use the library `async`: `concurrently a b` and `mapConcurrently f items` wait for the results, pass on exceptions and stop the other thread if one fails.

### Transactions in place of locks

When threads share several values, locks are easy to get wrong. **Software transactional memory** (STM) lets you group reads and writes of `TVar` values in a block that runs with `atomically`. Other threads see all of the changes or none.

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

If another thread changed something that the block read, the block runs again. `check condition` makes the block wait: it tries again only when one of the values that it read has changed. No signals or condition variables are needed. `orElse a b` tries `b` if `a` would wait.

The type `STM` does not allow `IO` inside, because a block may run several times. Sending an email there could send it twice. Return what should happen, and do it after `atomically`.

The greatest gain is that transactions combine. Two correct `STM` actions in one `atomically` are one correct larger action. With locks this is not true.

### Limits

- Long blocks on data that changes often run again and again. Keep them short, and split one large `TVar` into several.
- A `TVar` holds a lazy value, so use `modifyTVar'`.
- If a thread waits for something that no other thread can change, the runtime usually throws "blocked indefinitely".

`TChan` and `TBQueue` are ready-made queues. A `TBQueue` has a maximum size, so a fast producer has to wait. This is **back pressure**, and it keeps memory small.

### Concurrency and parallelism

**Concurrency** means handling many things at a time, such as connections. **Parallelism** means using many cores to finish faster. By default a program uses one core. Build it with `-threaded -rtsopts` and run it with `+RTS -N` to use all of them. For pure work, the package `parallel` offers `parMap`, which cannot change the result, only the speed. The runtime can pause all threads for garbage collection, so watch the pause times of services. The option `--nonmoving-gc` helps when the heap is large.

### Exercise

Start ten threads that each add 1 to a `TVar`. The main thread waits, with `check`, until the count is 10, and prints it.

### Solution

```haskell
import Control.Concurrent (forkIO)
import Control.Concurrent.STM
import Control.Monad (forM_)

main :: IO ()
main = do
  counter <- newTVarIO (0 :: Int)
  forM_ [1 .. 10 :: Int] $ \_ ->
    forkIO (atomically (modifyTVar' counter (+ 1)))
  total <- atomically $ do
    n <- readTVar counter
    check (n == 10)
    pure n
  print total
```

Output:
```text
10
```

The main thread sleeps while it waits, and wakes up when the counter changes.

### Key points

- GHC threads are cheap, so blocking code per connection is fine.
- `atomically` makes a group of reads and writes all or nothing.
- `check` waits for a condition without signals.
- Use `async` in place of a plain `forkIO`.

### Questions

Question: Why does the type system stop you from sending an email inside an STM block?
Answer: A block can be run again when another thread changes data it read, so an effect such as an email could happen several times. STM allows only transactional reads and writes, which can be thrown away safely.

Question: What is the advantage of STM over locks?
Answer: You cannot forget a lock or take two in the wrong order, so that kind of deadlock is gone. Small transactions can be put together into a larger one that is still atomic. The cost is that a block may run several times when many threads change the same data.

Question: A program starts threads with forkIO, prints nothing from them and ends. Why?
Answer: The program ends when main ends, without waiting for other threads. Wait for them with an MVar or, better, use the async library, which also passes on exceptions.

## State, readers and monad transformers
In pure code there is no variable to change. A function that needs a counter must take it and return the new one. That is clear, but passing it by hand through many calls is tedious and easy to get wrong. The `State` monad does the passing.

### Building State yourself

A step with state is a function: it takes the old state and gives a result and the new state. Everything else follows from this one line. Build it once, and it is no longer a mystery.

```haskell
newtype State s a = State { runState :: s -> (a, s) }

instance Functor (State s) where
  fmap f (State run) = State $ \s ->
    let (a, next) = run s in (f a, next)

instance Applicative (State s) where
  pure a = State $ \s -> (a, s)
  State runF <*> State runA = State $ \s ->
    let (f, s1) = runF s
        (a, s2) = runA s1
    in (f a, s2)

instance Monad (State s) where
  State run >>= next = State $ \s ->
    let (a, s1) = run s in runState (next a) s1

ticket :: State Int Int
ticket = State $ \n -> (n, n + 1)

label :: String -> State Int String
label name = do
  n <- ticket
  pure (name ++ "-" ++ show n)

main :: IO ()
main = print (runState (mapM label ["a", "b", "c"]) 1)
```

Output:
```text
(["a-1","b-2","c-3"],4)
```

`ticket` gives the current number and leaves the next one. `label` never mentions the counter as a variable, yet each call gets a new number. `mapM` works because `State` is a monad like the others. The program is still pure: the same start gives the same result.

In real code, import it from the library `mtl`: `get`, `put`, `modify'`, `evalState` (only the result) and `execState` (only the state).

### Reader and Writer

`Reader r a` is a step that can read shared settings, `r -> a`. The function `ask` gets them, and `local` changes them for one part. `Writer w a` collects output, such as a log, but it tends to leak memory, so use it only for small amounts.

### Combining effects

A `State` step cannot print, and an `IO` step has no state. A **monad transformer** adds one ability to another monad. `StateT s IO` is `IO` with state, `ExceptT e IO` is `IO` with an early error, and `ReaderT r IO` is `IO` with settings.

```haskell
import Control.Monad.State
import Control.Monad.Trans.Class (lift)

countLines :: StateT Int IO ()
countLines = do
  line <- lift getLine
  if null line
    then get >>= \n -> lift (putStrLn (show n ++ " lines"))
    else modify' (+ 1) >> countLines

main :: IO ()
main = evalStateT countLines 0
```

`lift` moves an action of the inner monad up by one layer. `liftIO` moves an `IO` action up through all layers.

The order of layers matters. `StateT s (Either e)` loses the state when an error happens. `ExceptT e (State s)` keeps the state up to the error.

### The usual shape of an application

Large stacks are hard to read, and state in `StateT` is lost or mixed up when threads or exceptions are involved. So many production programs use one simple layer:

```haskell
data App = App
  { appConfig  :: Config
  , appPool    :: ConnectionPool
  , appCounter :: TVar Int
  }

type AppM = ReaderT App IO
```

Settings and connections are in the record. Anything that changes is a `TVar` or `IORef` inside it, so all threads see the same one, and an exception does not lose it. This is known as the **ReaderT pattern**. Functions can ask for just the abilities that they need with constraints, such as `MonadIO m =>`. Libraries for effect systems, such as `effectful`, go further in this direction.

### When you do not need any of this

Often a simple function is enough. `mapAccumL` from `Data.List` passes a state through a list. A fold does the same for a total. Reach for `State` when several functions share the state, as in a compiler, a game or a simulation.

### Exercise

Use `mapAccumL` to turn payments into a running balance. For `[10, 20, 5]` print the final total and the list of balances: `(35,[10,30,35])`.

### Solution

```haskell
import Data.List (mapAccumL)

balances :: [Int] -> (Int, [Int])
balances = mapAccumL step 0
  where
    step total n = let next = total + n in (next, next)

main :: IO ()
main = print (balances [10, 20, 5])
```

Output:
```text
(35,[10,30,35])
```

`step` returns the new state and the item for the result. Note that the state comes first here, and second in `runState`.

### Key points

- `State s a` is a function from the old state to a result and the new state.
- A transformer adds one effect to another monad.
- The order of the layers decides what survives an error.
- For applications, prefer `ReaderT` over `IO` with a record of settings and `TVar` values.

### Questions

Question: How can Haskell have state if nothing can change?
Answer: A step with state is a function that takes the old state and returns a result with the new one. The State monad connects such functions, so you do not pass the state by hand. For real changing cells there are IORef and TVar, which are used in IO and STM.

Question: What does a monad transformer do?
Answer: It adds one effect to another monad. ExceptT e IO, for example, is IO with an early exit with an error. lift runs an action of the inner monad inside the combined one.

Question: Why do many teams use ReaderT over IO and not a deep stack with StateT?
Answer: State in StateT is not shared between threads and is lost when an exception is thrown. A record in ReaderT can hold TVars, which keep their value and are safe between threads. The single layer is also easier to read and faster.

## Types that rule out mistakes
You can use Haskell well with `data`, `newtype` and type classes. GHC also has extensions that let types say more. The aim is always the same: a wrong program should not compile.

### Smart constructors

The simplest tool needs no extension. A module exports the type but not its constructor. Then others can build a value only through your function, which checks it.

```haskell
module Email (Email, mkEmail, emailText) where

newtype Email = Email String
  deriving (Eq, Show)

mkEmail :: String -> Either String Email
mkEmail text
  | '@' `elem` text = Right (Email text)
  | otherwise       = Left "an email needs an @"

emailText :: Email -> String
emailText (Email text) = text
```

`Email (..)` in the list would export the constructor and open the door. The idea is to check once at the border and to keep the knowledge in the type. Any function that receives an `Email` need not check again.

### Phantom types

A type parameter that no field uses is a **phantom type**. It carries a fact for the compiler only. Here it says whether a door is open:

```haskell
{-# LANGUAGE DataKinds, KindSignatures #-}

data DoorState = Opened | Closed

newtype Door (s :: DoorState) = Door String

open :: Door 'Closed -> Door 'Opened
open (Door name) = Door name

walk :: Door 'Opened -> String
walk (Door name) = "through the " ++ name

front :: Door 'Closed
front = Door "front door"

main :: IO ()
main = putStrLn (walk (open front))
```

Output:
```text
through the front door
```

`walk front` does not compile. `DataKinds` lets the forms of a data type be used as types, marked with a quote.

### GADTs

In a **generalized algebraic data type** each form can fix the type parameter of its result. The classic use is a small language whose programs always have correct types.

```haskell
{-# LANGUAGE GADTs #-}

data Expr a where
  Num  :: Int -> Expr Int
  Add  :: Expr Int -> Expr Int -> Expr Int
  Less :: Expr Int -> Expr Int -> Expr Bool
  If   :: Expr Bool -> Expr a -> Expr a -> Expr a

eval :: Expr a -> a
eval (Num n)    = n
eval (Add a b)  = eval a + eval b
eval (Less a b) = eval a < eval b
eval (If c a b) = if eval c then eval a else eval b

main :: IO ()
main = print (eval (If (Less (Num 2) (Num 5)) (Add (Num 1) (Num 1)) (Num 0)))
```

Output:
```text
2
```

`Add (Num 1) (Less ...)` is a type error, so `eval` needs no case for "wrong type". When you match on `Num`, the compiler learns that `a` is `Int` in that branch.

### Extensions that you will meet

| Extension | What it allows |
|---|---|
| `OverloadedStrings` | text literals as `Text` |
| `LambdaCase` | `\case` in place of `\x -> case x of` |
| `RecordWildCards` | `Item {..}` brings all fields into scope |
| `ScopedTypeVariables` | use a type variable of the signature in the body |
| `TypeApplications` | `read @Int "5"` picks a type |
| `DerivingStrategies`, `DerivingVia` | say how an instance is derived |
| `MultiParamTypeClasses`, `FunctionalDependencies` | classes over several types |
| `TypeFamilies` | functions from types to types |
| `RankNTypes` | a parameter that is itself polymorphic |

They are switched on at the top of a file or in the project file. `GHC2021` is a set of common, harmless ones, and it is the default in current compilers when you do not name a language.

### Know when to stop

Each step makes error messages longer and new team members slower. A good order is: a plain `data` type, a `newtype` with a smart constructor, a phantom type, and then a GADT. Most business code never needs more than the first two.

### Type families

A **type family** is a function from types to types. With `type family Elem c`, you can say that `Elem Text` is `Char` and `Elem [a]` is `a`. A class can then work for all containers and still know the type of their items. You will see this in container and database libraries. **Functional dependencies** solve the same problem in an older way: `class Container c a | c -> a` says that `c` decides `a`. When an error message mentions either, look for the place where the outer type is still unknown and add a type signature there.

### Exercise

Lengths in meters and in feet must not be added by mistake. Define a phantom type `Length u` over `Double`, with empty types `Meter` and `Foot`, and `plus`. Print the sum of 1.5 and 2 meters.

### Solution

```haskell
data Meter
data Foot

newtype Length u = Length Double

plus :: Length u -> Length u -> Length u
plus (Length a) (Length b) = Length (a + b)

meters :: Double -> Length Meter
meters = Length

value :: Length u -> Double
value (Length n) = n

main :: IO ()
main = print (value (plus (meters 1.5) (meters 2)))
```

Output:
```text
3.5
```

`plus` needs the same `u` twice, so a `Length Foot` does not fit. The unit costs nothing at run time.

### Key points

- Hide the constructor and export a function that checks the value.
- A phantom type carries a fact that only the compiler sees.
- A GADT ties each form to its own result type.
- Use the simplest type that prevents the real mistake.

### Questions

Question: What is a smart constructor?
Answer: A function that checks its input and returns the value only if it is valid, for example as an Either. The module exports the type without its constructor, so this function is the only way to make a value. The rest of the program can then trust the type.

Question: What is a phantom type good for?
Answer: It marks a value with a fact that is not stored, such as a unit, a currency or a state. Functions can demand a certain mark, so mixing meters and feet does not compile. There is no cost at run time.

Question: What does a GADT add to a normal data type?
Answer: Each constructor can state its own result type. When you match on it, the compiler learns that type. So an evaluator can return Int for number expressions and Bool for comparisons, without checks at run time.
