---
title: In depth
level: advanced
---

## Macros run before your code
Clojure code is made of its own data: lists, symbols and vectors. A macro is a function that receives code as data during compilation and returns new code. This is why `when`, `->` and `cond` can be macros and not special parts of the language. The backquote makes a template, `~` inserts a value, and a name ending in `#` becomes unique so it cannot clash with the caller's names. Bind an argument to a local name once, or its code may run twice. Macros cannot be passed to `map` like functions, so write a function first and use a macro only when you must control evaluation.

```clojure
(defmacro traced [expr]
  `(let [result# ~expr]
     (println '~expr "gives" result#)
     result#))

(def total (traced (+ 1 2)))
(println (* total 10))
```

Output:
```text
(+ 1 2) gives 3
30
```

### Key points

- When you must control how or whether an argument is evaluated, or need the code itself, as in printing the expression.

### Questions

Question: When is a macro the right choice instead of a function?
Answer: When you must control how or whether an argument is evaluated, or need the code itself, as in printing the expression. A function gets values that are already computed, but it is easier to combine and debug.

## Transducers cut the steps in between
A chain of `map` and `filter` on a collection builds a lazy sequence at every step. A transducer describes the same steps without any collection. You get one by calling `map` or `filter` with only the function, and you join them with `comp`. Then you choose how to run it: `into` for a collection, `transduce` for a single result, or a core.async channel. Each item goes through all steps at once, so there are no sequences in between and less memory to clean up. With transducers, `comp` runs from left to right for the data. Use them for hot paths or reusable steps. For small data, `->>` is easier to read.

```clojure
(def paid-amounts
  (comp (filter :paid)
        (map :amount)))

(def orders
  [{:paid true :amount 30}
   {:paid false :amount 50}
   {:paid true :amount 20}])

(println (into [] paid-amounts orders))
(println (transduce paid-amounts + 0 orders))
```

Output:
```text
[30 20]
50
```

### Key points

- It avoids building a sequence for each step in between, because each item passes through all steps at once.

### Questions

Question: What does a transducer avoid compared with a normal chain of map and filter?
Answer: It avoids building a sequence for each step in between, because each item passes through all steps at once. The same steps can also be reused for collections, sums and channels.
