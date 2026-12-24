---
title: Laziness, state, Java and polymorphism
level: intermediate
---

## Lazy sequences
Functions such as `map` and `filter` return a **lazy sequence**. It does its work only when something asks for the items. So you can describe an endless sequence and take a few items from it, or go through a large file without loading it.

### Describe first, take later

```clojure
(def squares (map #(* % %) (range)))

(println (take 5 squares))
(println (first (drop-while #(< % 50) squares)))
(println (take 4 (iterate #(* 2 %) 1)))
(run! println ["a" "b"])
```

Output:
```text
(0 1 4 9 16)
64
(1 2 4 8)
a
b
```

`(range)` counts from 0 without an end. `iterate` applies a function again and again. An item is computed once and then remembered, so a second look at `squares` costs nothing for the first items. In the REPL, never print an endless sequence without `take`, because printing asks for all of it.

### What is a sequence?

A **sequence** is a view with two parts: the first item and the rest. `seq` makes one from any collection, and all the functions of the last lesson work on it. This is why they can handle vectors, maps, sets, texts and lazy data in the same way. It also explains why `map` over a vector returns something with round brackets. If you need a vector, use `mapv`, `filterv` or `(into [] ...)`.

### Trap one: effects that do not happen

`map` is for values. If you use it for printing or saving, the work may never run, because nobody asks for the results. In the REPL it seems to work, since the REPL prints the result and so asks for it. In the finished program it does nothing.

- `run!` calls a function for each item, for its effect.
- `doseq` does the same with a body of code.
- `doall` forces a lazy sequence and returns it, and `dorun` forces it and drops the items.

### Trap two: work that happens too late

```clojure
(with-open [reader (clojure.java.io/reader "log.txt")]
  (map count (line-seq reader)))
```

`with-open` closes the file at the end of the block. The lazy result has read nothing yet, and when someone uses it, the file is closed: "Stream closed". Force the work inside, for example with `(mapv count (line-seq reader))` or `(reduce + (map count (line-seq reader)))`.

The same happens with errors. A `try` around a lazy `map` catches nothing, because the function runs later, outside the `try`. And `binding`, which sets a value for a block, has ended by then too.

### Trap three: holding on to the start

If a name refers to the first item of a long sequence while you walk through it, all items stay in memory. So do not `def` a sequence over a large file. Let it flow through a chain into one result.

### Groups of 32

For speed, many functions compute items in groups, usually 32 at a time. If your function calls a paid service, `(first (map call items))` may call it 32 times. Do not depend on exactly when an item is computed. If each step has a cost, use `reduce` with `reduced`, a `loop`, or a transducer.

```clojure
(println
  (reduce (fn [total n]
            (if (> total 10) (reduced total) (+ total n)))
          0
          (range)))
```

Output:
```text
15
```

`reduced` ends a `reduce` early with this value: 0 + 1 + 2 + 3 + 4 + 5 is 15.

### Write your own

`lazy-seq` delays its body until it is needed:

```clojure
(defn countdown [n]
  (lazy-seq
    (when (pos? n)
      (cons n (countdown (dec n))))))

(println (countdown 4))
```

Output:
```text
(4 3 2 1)
```

`cons` puts an item in front of a sequence. You rarely need this, except for pages from a web service, for which `iteration` in the core library is made.

### Exercise

List the powers of 2 below 50 with `iterate` and `take-while`.

### Solution

```clojure
(println (take-while #(< % 50) (iterate #(* 2 %) 1)))
```

Output:
```text
(1 2 4 8 16 32)
```

`filter` in place of `take-while` would never end, because it cannot know that no smaller number follows.

### Key points

- `map` and `filter` do nothing until someone asks for the items.
- Use `run!` or `doseq` for effects.
- Finish reading before the file closes, with `mapv`, `into` or `reduce`.
- Items may be computed in groups of 32.

### Questions

Question: You return (map parse-line lines) from inside a block that opens a file, and get an error that the stream is closed. Why?
Answer: map is lazy, so the lines are read only when someone uses the result, and by then the file is closed. Force the work inside the block, for example with doall or into.

Question: A call to (map save! users) works in the REPL but saves nothing in production. Why?
Answer: The REPL prints the result, which forces the lazy sequence. In the program nobody uses the result, so save! never runs. Use run! or doseq for effects.

Question: How can Clojure work with an endless sequence?
Answer: Each part of the sequence is computed only when it is asked for. Functions such as take and first ask for a few items, so the rest is never computed. Functions that need everything, such as count, would run forever.

## Atoms, refs and agents
Values never change in Clojure, but programs have things that do change: a counter, a cache, the users who are online. Clojure separates the two ideas. A **reference** is a fixed thing, and over time it points at different values. Each of these values stays as it is.

### Atoms

An **atom** holds one independent value. `@visits` or `(deref visits)` reads it. `swap!` changes it: it takes a function, applies it to the current value and stores the result.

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

`future` runs its body on another thread, and `deref` waits for it. Twenty threads count at the same time, and no visit is lost. How? `swap!` reads the value, computes the new one and stores it only if nobody changed the atom in the meantime. Otherwise it tries again. So your function may run more than once and must have no side effects.

`(swap! visits update page f)` calls `(update current page f)`. `reset!` stores a value without looking at the old one. A common mistake is to read an atom, compute, and then `reset!` it. Another thread's update in between is lost. Put the whole calculation into the function for `swap!`. `shutdown-agents` ends the threads of futures and agents, so that a script can stop.

If you need the old value, for example to take a job from a queue, `swap-vals!` returns both old and new.

### Refs

Sometimes several references must change together. **Refs** are changed inside a **transaction**, `dosync`. Other threads see all of its changes or none.

```clojure
(def a (ref 100))
(def b (ref 0))

(defn transfer! [from to amount]
  (dosync
    (when (< @from amount)
      (throw (ex-info "too little" {:balance @from})))
    (alter from - amount)
    (alter to + amount)))

(transfer! a b 30)
(println @a @b)

(try
  (transfer! a b 500)
  (catch Exception e
    (println (ex-message e) (ex-data e))))
(println @a @b)
```

Output:
```text
70 30
too little {:balance 70}
70 30
```

If another transaction changed one of the refs, this one starts again. So here too: no side effects inside. This technique is called **software transactional memory**.

In practice you will see refs rarely. One atom that holds a map with both balances does the same with less: `(swap! accounts move 30)`.

### Agents

An **agent** runs changes later, one after another, on another thread. `send` returns at once.

```clojure
(def log (agent []))

(send log conj "start")
(send log conj "stop")
(await log)
(println @log)
(shutdown-agents)
```

Output:
```text
[start stop]
```

Use `send` for calculations and `send-off` for work that waits, such as writing a file. If an action fails, the agent stops taking work until you call `restart-agent`, so watch for errors.

### Which one?

| Reference | Changes | Use |
|---|---|---|
| atom | one value, at once | nearly always |
| ref | several values together | rare |
| agent | later, in order | background work, logs |
| var with `binding` | per thread, for a block | settings such as `*out*` |

`add-watch` calls a function after each change, and a **validator** refuses bad values: `(atom 0 :validator nat-int?)`.

### Keep state small

Most programs need only a few atoms, created at the start and passed to the functions that need them. Write the rules as pure functions from old state to new state. Then `swap!` is one line at the edge, and the rules can be tested without any atom.

A `delay` is a further reference: its body runs on the first `deref` and never again. Use it for one costly thing that may not be needed at all.

### Exercise

An atom holds `{:stock 3}`. Write `(take-one! shop)`, which lowers the stock by one but never below zero. Call it five times and print the state.

### Solution

```clojure
(def shop (atom {:stock 3}))

(defn take-one! [shop]
  (swap! shop update :stock #(max 0 (dec %))))

(dotimes [_ 5] (take-one! shop))
(println @shop)
```

Output:
```text
{:stock 0}
```

The check is inside the function for `swap!`, so two threads cannot both take the last one.

### Key points

- A reference points at different values over time, and each value stays unchanged.
- `swap!` may run its function again, so it must be pure.
- Never read, compute and then `reset!`.
- Use one atom with a map before you think about refs.

### Questions

Question: Why must the function you give to swap! be free of side effects?
Answer: swap! runs the function again if another thread changed the atom in the meantime. A side effect such as sending a message could then happen more than once.

Question: When would you use refs in place of an atom?
Answer: When several independent references must change together and putting them into one atom would cause too many conflicts. In most programs, one atom that holds a map is simpler and enough.

Question: What is wrong with (reset! counter (inc @counter))?
Answer: Between reading and writing another thread can change the counter, and that change is lost. (swap! counter inc) does both in one safe step.

## Namespaces, Java and exceptions
A program with many files needs names that do not clash. And because Clojure lives on the JVM, a good part of your tools are Java classes.

### Namespaces

A **namespace** is a named group of definitions, usually one per file. The first form of the file declares it and what it needs:

```clojure
(ns shop.order
  (:require [clojure.string :as str]
            [shop.price :as price])
  (:import (java.time LocalDate)))
```

`shop.order` belongs in the file `src/shop/order.clj`. A hyphen in a namespace becomes an underscore in the file name: `shop.order-line` is in `order_line.clj`. If the two do not fit, you get "Could not locate ... on classpath".

After `:as price` you write `(price/with-tax 200)`, and the reader sees where the function comes from. `:refer [deftest is]` brings in single names without a prefix. Use it for a few well-known ones only. Two namespaces cannot require each other. If this happens, move the shared part to a third one.

`::id` is short for a keyword with the current namespace, `:shop.order/id`. Such **qualified keywords** cannot clash when data from several sources is joined.

### Calling Java

| Clojure | Java |
|---|---|
| `(.length s)` | `s.length()` |
| `(Math/max 3 9)` | `Math.max(3, 9)` |
| `(StringBuilder.)` | `new StringBuilder()` |
| `Integer/MAX_VALUE` | `Integer.MAX_VALUE` |
| `(.. a getB getC)` | `a.getB().getC()` |

```clojure
(import '(java.time LocalDate))

(def start (LocalDate/of 2026 3 1))
(println (.getYear start) (str (.plusDays start 30)))
(println (.toUpperCase "tea") (Math/max 3 9))
(println (-> (StringBuilder.) (.append "a") (.append "b") str))
```

Output:
```text
2026 2026-03-31
TEA 9
ab
```

Clojure texts are Java strings, and vectors and maps can be passed where Java expects a `List` or a `Map` for reading. A Clojure function is also a Java `Runnable` and `Callable`. To pass a Java array, use `into-array`. `bean` turns a Java object with getters into a map. `reify` creates an object for an interface on the spot.

If the compiler does not know the type of an object, it searches for the method while the program runs. This is **reflection**, and it is slow. `(set! *warn-on-reflection* true)` shows where it happens. A **type hint** fixes it: `(defn size [^String text] (.length text))`.

### Exceptions

`try`, `catch` and `finally` work as in Java. For your own errors use `ex-info`, which carries a message and a map with data, so you need no exception classes.

```clojure
(defn find-user [users id]
  (or (get users id)
      (throw (ex-info "unknown user" {:type :not-found :id id}))))

(defn answer [id]
  (try
    (str "found " (find-user {1 "Mina"} id))
    (catch clojure.lang.ExceptionInfo e
      (str (ex-message e) " " (:id (ex-data e))))
    (finally
      (print "checked, "))))

(println (answer 1))
(println (answer 9))
```

Output:
```text
checked, found Mina
checked, unknown user 9
```

`finally` runs in both cases, before the result is used. `(ex-cause e)` gives the error behind an error, and you pass one as a third argument to `ex-info`.

Expected failures, such as bad input, are often returned as data: `{:error :not-found}` or `nil`. Throw when the caller cannot go on. A web service then has one place at the edge that turns `:type` into a status code.

Reading a stack trace takes practice. Find the lines with your own namespaces, such as `shop.order$total.invoke (order.clj:12)`. In the REPL, `*e` holds the last error and `(pst)` prints it in a short form.

### Files

`slurp` reads a whole file as text and `spit` writes one. `(spit "log.txt" "line\n" :append true)` adds to it. `clojure.edn/read-string` reads Clojure data from text. Never use the function `read-string` from the core for data from outside, because it can run code.

### Exercise

Write `(days-between a b)` for two texts such as `"2026-03-01"` and `"2026-03-31"`. Use `LocalDate/parse` and `java.time.temporal.ChronoUnit/DAYS`, which has the method `between`.

### Solution

```clojure
(import '(java.time LocalDate)
        '(java.time.temporal ChronoUnit))

(defn days-between [a b]
  (.between ChronoUnit/DAYS (LocalDate/parse a) (LocalDate/parse b)))

(println (days-between "2026-03-01" "2026-03-31"))
```

Output:
```text
30
```

`ChronoUnit/DAYS` is a constant object, and `.between` is called on it.

### Key points

- One file holds one namespace, and hyphens become underscores in file names.
- `(.method object args)` calls a method, and `(Class/method args)` a static one.
- `ex-info` carries data with an error.
- Type hints remove slow reflection.

### Questions

Question: How do you define your own error types in Clojure?
Answer: Usually you do not write classes. You throw (ex-info message data) with a map that contains a :type key. The handler reads it with ex-data and decides by the type. The map can carry everything that helps to understand the error.

Question: What is reflection in Clojure, and how do you remove it?
Answer: If the compiler does not know the class of an object, it looks up the method at run time, which is much slower. Turn on *warn-on-reflection*, find the places and add a type hint such as ^String to the argument.

Question: Why is read-string on user input dangerous?
Answer: The reader of the language can evaluate code while it reads, so a prepared text could run something on your server. For data use clojure.edn/read-string, which only reads values, or JSON.

## Multimethods, protocols and records
A function sometimes needs to act differently for different kinds of data: the area of a circle and of a square, a save to memory and to a database. With `cond` you must change the function for each new kind. Clojure has two open solutions.

### Multimethods

A **multimethod** chooses its code by the result of a **dispatch function**, which you write. It can look at anything: a key, two arguments, a calculation.

```clojure
(defmulti area :shape)

(defmethod area :circle [{:keys [r]}]
  (* 3 r r))

(defmethod area :rect [{:keys [a b]}]
  (* a b))

(defmethod area :default [thing]
  (throw (ex-info "unknown shape" thing)))

(println (map area [{:shape :circle :r 2}
                    {:shape :rect :a 2 :b 3}]))
```

Output:
```text
(12 6)
```

Here the dispatch function is the keyword `:shape`. Each `defmethod` handles one value, and any file can add another one. `:default` catches the rest. With `derive` you can build families of keywords, so that a method for `::vehicle` also handles `::car`.

### Protocols

A **protocol** is a set of functions that are chosen by the type of the first argument. It is like a Java interface, and nearly as fast as a method call. But you can also add it later to a type that you do not own.

```clojure
(defprotocol Sized
  (size [this] "Number of units in this thing"))

(extend-protocol Sized
  String
  (size [text] (count text))
  Long
  (size [_] 1)
  nil
  (size [_] 0))

(println (size "tea") (size 7) (size nil))
```

Output:
```text
3 1 0
```

If a type has no implementation, you get "No implementation of method". Even `nil` can have one.

### Records

A **record** is a map with a fixed set of fields and its own type. It can implement protocols directly.

```clojure
(defprotocol Store
  (save! [store k v])
  (fetch [store k]))

(defrecord MemoryStore [data]
  Store
  (save! [_ k v] (swap! data assoc k v) nil)
  (fetch [_ k] (get @data k)))

(def store (->MemoryStore (atom {})))
(save! store :theme "dark")
(println (fetch store :theme) (fetch store :font))

(defrecord Point [x y])
(def p (->Point 1 2))
(println (:x p) (= p (->Point 1 2)) (= p {:x 1 :y 2}))
```

Output:
```text
dark nil
1 true false
```

`->Point` creates a record from values by position, and `map->Point` from a map. All functions for maps work on it: `(:x p)`, `(assoc p :x 5)`. The last value shows that a record is never equal to a plain map, because its type counts.

`deftype` makes a type without the abilities of a map, for new kinds of collections. You will rarely need it. `reify` creates one object that implements a protocol, which is handy in tests:

```clojure
(def broken-store
  (reify Store
    (save! [_ _ _] (throw (ex-info "disk full" {})))
    (fetch [_ _] nil)))
```

### Which one?

| Need | Use |
|---|---|
| data | plain maps |
| choose by a value in the data | multimethod |
| choose by type, speed matters | protocol |
| exchangeable part, such as a store or a mail service | protocol with a record or `reify` |
| two or three fixed cases that never grow | `case` or `cond` |

Begin with maps and functions. Add a protocol at the borders of the system, where a test wants to put something else in. If you find yourself making a record for every kind of data, you are writing Java in Clojure.

> After you change a `defprotocol` or `defrecord` in the REPL, old objects still belong to the old version, and calls fail in a strange way. Create the objects again. For a changed dispatch function of a `defmulti`, remove the old one first with `ns-unmap`.

### A look at the cost

A protocol call costs about as much as a method call in Java. A multimethod runs your dispatch function and looks up the result, so it is several times slower. In most programs you will never notice this. In a loop over millions of items you may. Then either group the items by kind first and pick the function once per group, or use a protocol.

Do not think of both as a way to build large families of types. A tree of kinds with many special cases is as hard to follow in Clojure as anywhere else. Two or three functions with a clear contract are the best use.

### Exercise

Write a multimethod `price-of` that dispatches on `:type`. A `:book` costs 5 per 10 pages, `:pages` is given. A `:ticket` costs 40, or 20 if `:child` is true. Print the prices of a book with 200 pages and a child's ticket.

### Solution

```clojure
(defmulti price-of :type)

(defmethod price-of :book [{:keys [pages]}]
  (* 5 (quot pages 10)))

(defmethod price-of :ticket [{:keys [child]}]
  (if child 20 40))

(println (price-of {:type :book :pages 200})
         (price-of {:type :ticket :child true}))
```

Output:
```text
100 20
```

A new type, such as `:poster`, needs one more `defmethod` and no change here.

### Key points

- A multimethod dispatches on any value that you compute.
- A protocol dispatches on the type of the first argument and is fast.
- A record behaves like a map but is not equal to one.
- Use plain maps for data and protocols for exchangeable parts.

### Questions

Question: What is the difference between a multimethod and a protocol?
Answer: A multimethod uses a function of your own to choose, so it can look at any part of any argument. A protocol chooses only by the type of the first argument, groups several functions and is faster. Both can be extended from other files.

Question: How is a protocol different from a Java interface?
Answer: A class must name its interfaces when it is written. A protocol can be extended to existing types later, also to String or nil. Its functions are normal functions in a namespace, so there are no name clashes between two protocols.

Question: When do you use a record in place of a map?
Answer: When the thing needs to implement a protocol, or when type-based dispatch and faster field access matter. For normal data, a map is simpler and works better with the REPL and with changing fields.
