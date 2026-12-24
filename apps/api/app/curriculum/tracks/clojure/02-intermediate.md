---
title: Going further
level: intermediate
---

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

### Key points

- map is lazy, so the lines are read only when someone uses the result, and by then the file is closed.

### Questions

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

### Key points

- swap!

### Questions

Question: Why must the function you give to swap! be free of side effects?
Answer: swap! runs the function again if another thread changed the atom in the meantime. A side effect such as sending a message could then happen more than once.
