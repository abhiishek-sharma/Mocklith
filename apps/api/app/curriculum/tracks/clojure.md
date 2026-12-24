---
title: Clojure
group: languages
summary: Work with immutable data in a modern Lisp that runs on the Java virtual machine.
aliases: ClojureScript, clj
---

# Basic

## Collections that never change
Clojure code is written as lists: `(function argument argument)`. The main data types are vectors `[1 2]`, maps `{:name "Asha"}` and sets `#{1 2}`. A word that starts with a colon is a keyword, often used as a map key. None of these collections change. `assoc`, `conj` and `update` return a new collection, and the old one stays valid. The new one shares most of its parts with the old one, so this is much cheaper than a full copy. Since no one can change your data, you can pass it to other functions and threads safely.

```clojure
(def cart {:items ["pen"] :total 2})

(def bigger
  (-> cart
      (update :items conj "book")
      (assoc :total 12)))

(println (:items cart))
(println (:items bigger) (:total bigger))
```

Output:
```text
[pen]
[pen book] 12
```

Question: Why is it cheap to add an item to a large Clojure map, even though maps never change?
Answer: The new map shares most of its internal parts with the old one and creates only the few parts that differ. Nothing is copied in full, and the old map stays valid.

## Plain maps and small functions
Many Clojure programs do not define a class for each kind of data. They use plain maps with keywords as keys, and general functions such as `map`, `filter`, `reduce` and `group-by`. A keyword works as a function that looks itself up in a map, so `(map :amount orders)` collects the amounts. The macro `->>` puts the result of each step in the last position of the next one, which suits these functions. The risk is spelling. A wrong key returns `nil` without an error, so check data at the edges of the system, for example with `clojure.spec` or a schema library.

```clojure
(def orders
  [{:city "Pune" :paid true :amount 30}
   {:city "Delhi" :paid false :amount 50}
   {:city "Pune" :paid true :amount 20}])

(->> orders
     (filter :paid)
     (map :amount)
     (reduce +)
     println)

(println (:amonut (first orders)))
```

Output:
```text
50
nil
```

Question: What is one benefit and one risk of using plain maps instead of a class for each kind of data?
Answer: The same general functions work on all your data, so you write less code. The risk is that a misspelled or missing key gives nil instead of an error, so data should be checked at the edges.

# Intermediate

## Lazy sequences
Functions such as `map` and `filter` return a lazy sequence. It does its work only when something asks for the items, so you can describe an endless sequence and take a few items from it. Lazy work has two traps. First, side effects may not happen, or may happen later than you think, so use `run!` or `doseq` for effects. Second, if you build a lazy sequence from an open file and return it, the file may be closed before the lines are read. Force the work with `doall` or use `into` before the file closes. Items may also be computed in groups of 32, so do not depend on exact timing.

```clojure
(def squares (map #(* % %) (range)))

(println (take 5 squares))
(println (first (drop-while #(< % 50) squares)))
(run! println ["a" "b"])
```

Output:
```text
(0 1 4 9 16)
64
a
b
```

Question: You return (map parse-line lines) from inside a block that opens a file, and get an error that the stream is closed. Why?
Answer: map is lazy, so the lines are read only when someone uses the result, and by then the file is closed. Force the work inside the block, for example with doall or into.

## Atoms, refs and agents
Values never change in Clojure, but a reference can point at a new value over time. An atom holds one independent value. `swap!` applies a function to the current value and tries again if another thread changed it first, so that function may run more than once and must have no side effects. Refs are for changing several values together inside a `dosync` transaction. Agents run changes later, one after another, on other threads. Most programs need only a few atoms. A common mistake is to read an atom, compute, and then `reset!` it, which can lose another thread's update.

```clojure
(def visits (atom {}))

(defn record! [page]
  (swap! visits update page (fnil inc 0)))

(def jobs
  (mapv (fn [_] (future (record! :home))) (range 20)))

(run! deref jobs)
(println (:home @visits))
(shutdown-agents)
```

Output:
```text
20
```

Question: Why must the function you give to swap! be free of side effects?
Answer: swap! runs the function again if another thread changed the atom in the meantime. A side effect such as sending a message could then happen more than once.

# Advanced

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

Question: What does a transducer avoid compared with a normal chain of map and filter?
Answer: It avoids building a sequence for each step in between, because each item passes through all steps at once. The same steps can also be reused for collections, sums and channels.
