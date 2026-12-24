---
title: Interview preparation
level: advanced
---

## Tricky cases and scenario questions
Interviews for Haskell work are often friendlier than others, but they go deep. People want to see that you can explain ideas in simple words, that you read types well, and that you know what happens at run time.

### How each area is asked

| Area | First question | What follows |
|---|---|---|
| Purity | why is `IO` in the type? | how do you test code with effects? |
| Types | `data` or `newtype`? | how do you make a wrong state impossible? |
| Classes | what is a constraint? | why only one instance per type? |
| Monads | explain it simply | when is `Applicative` enough? |
| Laziness | what is a thunk? | how do you find a space leak? |
| Concurrency | what is STM? | why is `IO` not allowed inside? |

Use a small example in each answer. "A monad is a type with bind" is correct and says nothing. "With `Maybe`, bind stops at the first `Nothing`, so I write only the good path" shows that you have used it.

### Cases that surprise people

Guess each line before you look.

```haskell
main :: IO ()
main = do
  print (length (1, 2))
  print (fmap (+ 1) (3, 4))
  print (round 2.5, round 3.5)
  print (zip [1 ..] "ab")
  print (minimum [[2], [1, 9], [1]])
  print ((-7) `div` 2, (-7) `quot` 2)
```

Output:
```text
1
(3,5)
(2,4)
[(1,'a'),(2,'b')]
[1]
(-4,-3)
```

- A pair counts as a container with one item, its second part. The first part is like a label. So `length` is 1, and `fmap` changes only the 4.
- `round` goes to the even neighbor when the value is exactly in the middle.
- `zip` stops at the shorter list, so the endless one is fine.
- Lists compare item by item, and a list that ends first is smaller.
- `div` rounds down, and `quot` cuts toward zero.

### A coding task

"Check that the brackets in a text match." Say the idea first: keep a stack of the closing brackets that you expect. A list is a stack.

```haskell
balanced :: String -> Bool
balanced = go []
  where
    go open [] = null open
    go open (c : rest)
      | c `elem` "([{" = go (closing c : open) rest
      | c `elem` ")]}" = case open of
          top : others | top == c -> go others rest
          _                       -> False
      | otherwise = go open rest
    closing '(' = ')'
    closing '[' = ']'
    closing _   = '}'

main :: IO ()
main = print (map balanced ["a(b[c])", "(]", "((", ""])
```

Output:
```text
[True,False,False,True]
```

Then say what it costs: one pass, and memory for the depth of the brackets. Name the cases that you tested: a wrong kind, a missing end and an empty text.

### Reading a type aloud

You may get a type and be asked what the function does. For `(a -> Maybe b) -> [a] -> [b]`, the only useful reading is: apply the function to each item and keep those that gave a `Just`. That is `mapMaybe`. For `a -> a` there is only one function that always returns: `id`. Say what the function cannot do, because it knows nothing about `a`.

### If you are asked to refactor

A common exercise shows working but clumsy code and asks you to improve it. Go in this order, and say each step aloud:

1. Add type signatures, so that you both know what each part does.
2. Replace `Bool` flags and text codes with a data type.
3. Pull pure decisions out of `IO`.
4. Replace hand-written recursion with `map`, a fold or `traverse` where it reads better.
5. Only then think about speed.

Do not try to show every feature that you know. Simple code with good types makes a better impression than a stack of extensions.

### Exercise

A colleague wrote `count = foldl (\(a, b) n -> (a + 1, b + n)) (0, 0)` and it runs out of memory on a large list. Name two problems and give a corrected version in words.

### Solution

First, `foldl` does not compute the running value at each step, so a long chain of calls builds up. Second, even with `foldl'` the pair is computed only as a pair, and the two sums inside stay as thunks. Use `foldl'` with a small record that has two strict fields, or put bang patterns on `a` and `b`. Then every number is computed at each step.

### Key points

- Explain with a small example, not with a definition.
- A pair is a container of its second part.
- Read a type for what a function cannot do.
- For memory questions, say "thunk", "strict field" and "profile".

### Questions

Question: Your team wants to add Haskell for one service. What would you say about benefits and risks?
Answer: The types catch many mistakes early, and large changes are safe because the compiler shows every place to fix. Light threads and STM fit services with many connections. The risks are a smaller pool of developers, fewer libraries for some vendors, slower builds, and memory behavior that the team must learn. I would start with a small service with clear rules, such as pricing, and agree on a simple style.

Question: How do you design a function so that a wrong order state cannot be stored?
Answer: I would write one data type with a form per state, each with only its own data, so a shipped order must have a tracking code. Raw input is turned into this type at the border by a function that returns an Either. The constructors of checked values, such as an email, are hidden. After that, no function needs to check again.

Question: A web service in Haskell has short pauses in which no request is answered. What could it be?
Answer: The garbage collector stops all threads while it works, and a large live heap makes the pause longer. I would look at the runtime statistics for pause times and the size of live data. Then I would remove leaks, keep large caches smaller or outside the heap, and try the non-moving collector. If the pauses do not match the collector, I would look for a long STM block or a foreign call that blocks.

Question: How would you test a function that reads the clock and writes to a database?
Answer: I would move the decision into a pure function that takes the time and the current data and returns what to write. That is tested with plain values. The thin part with IO gets its actions from a record, so a test can pass a fixed time and an in-memory store. A few tests run against a real database.

Question: What is referential transparency, and why does it matter in practice?
Answer: You can replace an expression with its value, and the program does the same. So you can read a function alone, move code around, and trust a refactoring. The compiler uses it too: it can join two maps into one or compute something only once.

Question: When would you not use laziness in Haskell?
Answer: For running totals, counters, long-lived state and data that crosses threads, because delayed work there costs memory or moves the work to another thread. I use strict fields and strict functions in those places. I keep laziness for building results that may be used only in part.
