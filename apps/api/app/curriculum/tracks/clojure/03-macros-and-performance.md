---
title: Macros, transducers and concurrency
level: advanced
---

## Macros run before your code
Clojure code is made of its own data: lists, symbols and vectors. The text `(+ 1 2)` is read as a list with three items, and only then compiled. A **macro** is a function that sits between these two steps. It receives code as data during compilation and returns new code. This is why `when`, `->` and `cond` can be macros and not special parts of the language.

### Look at an expansion

A quote stops evaluation: `'(+ 1 2)` is the list itself. `macroexpand-1` shows what a macro makes of a piece of code. It is your main tool for understanding and for finding mistakes.

```clojure
(defmacro unless [test & body]
  `(if ~test nil (do ~@body)))

(println (unless false 1 2))
(println (macroexpand-1 '(unless ready? (start))))
```

Output:
```text
2
(if ready? nil (do (start)))
```

- The backquote makes a template of code.
- `~` puts a value into the template.
- `~@` puts in the items of a list, without its brackets.

A function could not do this. The arguments of a function are computed before the call, so `(start)` would always run. A macro decides if and when its arguments run.

### Names that do not clash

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

Three things are worth a closer look.

- A name that ends in `#` becomes a unique name in the finished code. So it cannot clash with a name in the code of the caller.
- `'~expr` puts in the code itself, quoted. This is how the macro can print `(+ 1 2)`.
- `~expr` appears only once as real code. If you wrote it twice, the work would be done twice: `(traced (save! x))` would save two times. So bind an argument to a local name once.

Inside the backquote, plain symbols get their full name: `println` becomes `clojure.core/println`. The macro therefore works in every namespace, even if someone has their own `println`.

### Macros that you use every day

| Macro | Purpose |
|---|---|
| `defn`, `when`, `cond`, `and`, `or` | short forms for basic code |
| `->`, `->>`, `some->`, `as->`, `cond->` | chains |
| `for`, `doseq`, `loop` | going through data |
| `with-open`, `binding`, `time` | something before and after a body |
| `delay`, `future`, `lazy-seq` | run a body later |

`cond->` is a useful one that people miss: `(cond-> order vip? (assoc :discount 10))` changes the order only if `vip?` is true and otherwise returns it as it is.

### When to write one

Macros cannot be passed to `map` like functions, because they do not exist while the program runs. They are harder to test, and errors point at generated code. So use this order:

1. Can plain data describe it? Then use a map or a vector.
2. Can a function do it, perhaps with a function as its argument? Then write a function.
3. Do you need to control evaluation, or need the code itself? Only then write a macro, and keep it thin.

A good macro calls a function that does the work:

```clojure
(defn with-retry* [times action]
  (loop [left times]
    (let [result (try {:ok (action)}
                      (catch Exception e {:error e}))]
      (cond
        (contains? result :ok) (:ok result)
        (> left 1) (recur (dec left))
        :else (throw (:error result))))))

(defmacro with-retry [times & body]
  `(with-retry* ~times (fn [] ~@body)))

(def tries (atom 0))
(println (with-retry 3
           (when (< (swap! tries inc) 3)
             (throw (ex-info "not yet" {})))
           (str "worked on try " @tries)))
```

Output:
```text
worked on try 3
```

The macro only wraps the body in a function. All logic is in `with-retry*`, which you can test and call directly. By habit, such a helper has the same name with a star.

### Exercise

Write a macro `debug` that prints the name of a variable and its value, and returns the value. `(let [price 40] (debug price))` prints `price = 40`.

### Solution

```clojure
(defmacro debug [form]
  `(let [value# ~form]
     (println '~form "=" value#)
     value#))

(let [price 40]
  (println (+ 2 (debug price))))
```

Output:
```text
price = 40
42
```

It works for whole expressions too, because `'~form` can be any code.

### Key points

- A macro takes code and returns code while the program is compiled.
- `~` inserts a value, `~@` inserts items, and `name#` makes a unique name.
- Use each argument once in the template.
- Prefer data, then functions, then macros.

### Questions

Question: When is a macro the right choice instead of a function?
Answer: When you must control how or whether an argument is evaluated, or need the code itself, as in printing the expression. A function gets values that are already computed, but it is easier to combine and debug.

Question: Why does a macro use names such as result#?
Answer: The mark creates a unique name for each expansion. Without it, a name in the macro could hide or change the meaning of the same name in the code of the caller.

Question: How do you find out why a macro produces wrong code?
Answer: Call macroexpand-1 with the quoted form in the REPL and read the result. Often an argument is used twice, a list was inserted with ~ in place of ~@, or a quote is missing.

## Transducers cut the steps in between
A chain of `map` and `filter` on a collection builds a lazy sequence at every step. For small data nobody notices. For millions of items, or for data that does not come from a collection at all, there is a better tool.

### Steps without a collection

A **transducer** describes the same steps without any collection. You get one by calling `map` or `filter` with only the function, and you join them with `comp`. Then you choose how to run it.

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

- `(into target steps source)` puts the results into a collection.
- `(transduce steps f start source)` reduces them to one value.
- `(sequence steps source)` gives a lazy sequence.
- `(eduction steps source)` runs the steps each time you reduce over it, and stores nothing.
- A channel of core.async can have steps too, as the next lesson shows.

Each item goes through all steps at once, so there are no sequences in between and less memory to clean up. With transducers, `comp` runs from left to right for the data: first `filter`, then `map`. This is the opposite of normal functions and often confuses people.

### Steps that stop or remember

`take` stops the whole process early. `partition-by`, `dedupe` and `distinct` keep a little state while they run.

```clojure
(println (into [] (comp (map inc) (take 3)) (range)))
(println (into [] (partition-by even?) [2 4 1 6]))
(println (transduce (comp (map #(* % %)) (take-while #(< % 50))) + (range)))
```

Output:
```text
[1 2 3]
[[2 4] [1] [6]]
140
```

The source `(range)` has no end, but `take` ends the work after three items. The last line adds 0, 1, 4, 9, 16, 25, 36 and 49. If you leave out the start value, `(+)` without arguments gives it, which is 0.

### How it works

A function for `reduce` takes the result so far and an item. A transducer takes such a function and returns a new one with an extra step in front. `(map f)` turns `rf` into a function that calls `(rf result (f item))`. That is all. The step does not know if `rf` adds numbers, fills a vector or puts items on a channel. So the same steps can be used everywhere.

### When speed matters

Measure before you change code. The library `criterium` runs code many times and gives trustworthy numbers. A plain `(time ...)` in the REPL measures the first, slow runs of the JVM. For a whole program use a profiler, for example `clj-async-profiler`.

Typical gains, from common to rare:

1. A better algorithm or data structure: a set in place of a search through a vector.
2. Remove reflection with type hints.
3. A transducer or `reduce` in place of a long lazy chain.
4. A **transient**: a collection that may change while one function builds it. `into` uses this inside already.
5. Java arrays and primitive numbers: `(areduce ...)` and hints such as `^long`.

```clojure
(defn squares-of [n]
  (loop [i 0
         result (transient [])]
    (if (< i n)
      (recur (inc i) (conj! result (* i i)))
      (persistent! result))))

(println (squares-of 6))
```

Output:
```text
[0 1 4 9 16 25]
```

`transient` opens a collection for changes, `conj!` adds, and `persistent!` closes it again. Always use the returned value, as with normal collections.

### Which form to write

Use `->>` for daily work on small data, because everyone can read it. Use a transducer for hot paths, for large data, and for steps that you want to use in several places.

### Exercise

Write one transducer that keeps texts longer than 2 characters, turns them into upper case and takes at most two. Use it with `into []` on `["a" "tea" "ab" "milk" "coffee"]`.

### Solution

```clojure
(require '[clojure.string :as str])

(def steps
  (comp (filter #(> (count %) 2))
        (map str/upper-case)
        (take 2)))

(println (into [] steps ["a" "tea" "ab" "milk" "coffee"]))
```

Output:
```text
[TEA MILK]
```

`"coffee"` is never turned into upper case, because the work stops after the second result.

### Key points

- A transducer is a description of steps, separate from source and target.
- `comp` of transducers runs from left to right.
- Each item passes all steps at once, with no sequences in between.
- Measure first, and look at the data structure before small tricks.

### Questions

Question: What does a transducer avoid compared with a normal chain of map and filter?
Answer: It avoids building a sequence for each step in between, because each item passes through all steps at once. The same steps can also be reused for collections, sums and channels.

Question: Why does (comp (filter odd?) (map inc)) filter first, although comp normally works from right to left?
Answer: Each transducer wraps the next reducing function. The outermost one, which is the first in comp, sees the item first and passes it inward. So the data flows from left to right.

Question: What is a transient, and what must you watch?
Answer: It is a version of a vector, map or set that can be changed, for fast building inside one function. You must use the value that conj! or assoc! returns, call persistent! at the end, and not share it while it is open.

## Futures, promises and core.async
Because data never changes, Clojure code is ready for several threads. Nobody can disturb the data that you read. What is left is starting work, waiting for it and passing results.

### Futures and promises

`future` runs a body on another thread. `deref`, or `@`, waits for the result and then remembers it. If the body failed, `deref` throws the error. If you never look, you never learn about it. A **promise** is an empty box that some thread fills once with `deliver`.

```clojure
(defn slow-square [n]
  (Thread/sleep 50)
  (* n n))

(def jobs (mapv #(future (slow-square %)) [1 2 3]))
(println (mapv deref jobs))

(def answer (promise))
(future (deliver answer 42))
(println @answer)
(println (deref (promise) 100 :timeout))

(shutdown-agents)
```

Output:
```text
[1 4 9]
42
:timeout
```

`mapv` starts all three jobs first, and the second `mapv` waits for them. With the lazy `map`, a job might start only when you ask for it. `(deref x 100 :timeout)` waits at most 100 ms and then returns the last argument. Always use this form for calls to other systems.

`pmap` works like `map` on several threads. It helps only if the work per item is large, because passing items between threads has a cost. `delay` computes something once, when it is first needed. It is a good way to open a costly resource late.

Futures use a pool of threads without a limit. If a thousand requests each start ten, you have ten thousand threads. Use a Java executor with a fixed size for such work, or virtual threads on Java 21 and later: `(Executors/newVirtualThreadPerTaskExecutor)`.

### core.async: channels

The library `core.async` offers **channels**: queues through which processes pass values. A **go block** is a light process. When it waits for a channel, it gives its thread back, so thousands can run on a few threads.

```clojure
(require '[clojure.core.async :as async
           :refer [chan go go-loop >! <! <!! close! timeout alts!!]])

(def orders (chan 10))

(go
  (doseq [id [1 2 3]]
    (>! orders {:id id}))
  (close! orders))

(go-loop []
  (when-let [order (<! orders)]
    (println "handled" (:id order))
    (recur)))
```

| Form | Meaning |
|---|---|
| `(chan 10)` | a channel that can hold 10 values |
| `>!` and `<!` | put and take inside a go block, waiting lightly |
| `>!!` and `<!!` | the same on a normal thread, which is blocked |
| `close!` | no more values. A take then gives `nil` |
| `alts!` | take from whichever channel is ready first |
| `(timeout 100)` | a channel that closes after 100 ms |

`nil` cannot be put on a channel, because it means "closed". `go-loop` is a `go` with a `loop` inside.

If the channel is full, the sender waits. This is **back pressure**: a fast producer cannot fill the memory. `(async/sliding-buffer 1)` drops old values instead, which fits a display that needs only the newest one. `(chan 10 (filter :paid))` applies a transducer to everything that passes.

Three rules keep you out of trouble:

- Never block inside a `go`: no `<!!`, no database call, no `Thread/sleep`. There are only a few threads for all go blocks. Use `async/thread` for such work.
- An error inside a go block goes to the handler of its thread, and the block just ends. Catch it and send it on as data.
- `<!` works only directly in the go block, and not in a function that you define inside it.

`async/pipeline-blocking` runs a step on several threads and keeps the order, which is what most people really want.

### Choosing

| Need | Use |
|---|---|
| one result from another thread | `future` |
| shared state | `atom` |
| a stream of values, several stages | core.async |
| jobs that must survive a restart | a real queue outside, such as a database table or Kafka |

### Exercise

Write `(first-of a b)`. It takes two functions without arguments, runs both on other threads and returns the result that comes first. Use a promise. Test with one that sleeps 300 ms and returns `:slow`, and one that returns `:fast`.

### Solution

```clojure
(defn first-of [a b]
  (let [result (promise)]
    (doseq [f [a b]]
      (future (deliver result (f))))
    @result))

(println (first-of (fn [] (Thread/sleep 300) :slow)
                   (fn [] :fast)))
(shutdown-agents)
```

Output:
```text
:fast
```

A promise takes only the first `deliver` and ignores later ones. In real code you would also wait with a time limit, because both could fail.

### Key points

- `future` starts work at once, and `deref` waits and passes on errors.
- Give every wait for another system a time limit.
- Channels with a limited size slow down fast producers.
- Never block inside a go block.

### Questions

Question: What is the difference between a future and a promise?
Answer: A future has a body that runs on another thread and gives the value. A promise has no work of its own. Any thread can fill it once with deliver, and all who wait get the value.

Question: Why does a program with many go blocks hang when each calls a database?
Answer: Go blocks share a small pool of threads. A blocking call holds its thread, and when all are held, no other go block can run. Put blocking work into async/thread or pipeline-blocking, and only pass the result through a channel.

Question: Why does a small script with a future take a minute to end?
Answer: The threads of futures stay alive for a while, waiting for more work, and the JVM does not stop before they end. Call shutdown-agents at the end of the script.
