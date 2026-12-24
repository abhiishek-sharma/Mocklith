---
title: In depth
level: advanced
---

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

### Key points

- foldl' evaluates only the outer layer, which is the tuple itself.

### Questions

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

### Key points

- A block can be run again when another thread changes data it read, so an effect such as an email could happen several times.

### Questions

Question: Why does the type system stop you from sending an email inside an STM block?
Answer: A block can be run again when another thread changes data it read, so an effect such as an email could happen several times. STM allows only transactional reads and writes, which can be thrown away safely.
