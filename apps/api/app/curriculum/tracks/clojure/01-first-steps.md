---
title: First steps with data and functions
level: basic
---

## The REPL and your first expressions
Clojure is a small, functional language. It belongs to the **Lisp** family and runs on the Java virtual machine (JVM), so it can use every Java library. Its center is plain data that never changes, and functions that work on it. It is also a language in which you build a program while it is running, piece by piece.

### Run something

You need a Java Development Kit and the Clojure command-line tools. Then `clj` starts a prompt, and `clojure -M hello.clj` runs a file. Save this as `hello.clj`:

```clojure
(defn greet [name]
  (str "Hello, " name))

(println (greet "Mina"))
(println (+ 2 (* 3 4)))
(println (/ 7 2) (quot 7 2) (/ 7 2.0))
```

Output:
```text
Hello, Mina
14
7/2 3 3.5
```

There is one rule of syntax: `(function argument argument)`. The first thing in round brackets is what to call, and the rest are the arguments. This holds for functions, for arithmetic and for definitions.

- `(+ 2 (* 3 4))`: the inner part is computed first. There is no order of operations to remember, because the brackets say everything. `+` can take any number of arguments: `(+ 1 2 3)`.
- `defn` defines a function: its name, its parameters in square brackets and its body. The value of the last expression is the result.
- `str` joins values into one text. `println` prints values with a space between them.
- `(/ 7 2)` gives an exact fraction, `7/2`. If one number is a float, so is the result.

### Names and values

`(def tax 10)` gives a name to a value for the whole file. `let` gives names for one block only:

```clojure
(let [price 200
      tax (quot (* price 10) 100)]
  (println "total" (+ price tax)))
```

Output:
```text
total 220
```

The names come in pairs of name and value, and a later one can use an earlier one. Names can contain a hyphen, so Clojure people write `unit-price`. A name that ends in `?` belongs to a function that answers yes or no, such as `empty?`. A name that ends in `!` warns that something is changed.

### Basic values

| Kind | Example |
|---|---|
| whole number, float, fraction | `42`, `2.5`, `1/3` |
| text, character | `"tea"`, `\a` |
| keyword | `:name` |
| boolean, nothing | `true`, `false`, `nil` |
| symbol, a name in code | `price` |

A **keyword** is a name that stands for itself. You will use it mainly as a key in maps. Whole numbers are 64 bits, and an overflow raises an error in place of a wrong result. `42N` is a whole number of any size, and `2.50M` an exact decimal for money.

### Work with the REPL

The prompt is called the **REPL**: read, evaluate, print, loop. In other languages people start it for small tests. In Clojure it is the main way to work. You connect your editor to a running REPL and send it single expressions with a key. You change one function, send it, and call it at once with real data. The program keeps running, and there is no wait for a build.

```text
user=> (doc quot)
user=> (source greet)
user=> *1
```

`doc` shows the documentation of a function, `*1` is the last result, and `*e` is the last error. `user` is the current **namespace**, a named group of definitions.

Write calls that you want to keep for testing inside `(comment ...)` at the end of a file. The code in it is never run by itself, but you can send its lines to the REPL.

### Brackets are not a problem

New people fear the brackets. An editor with **structural editing** closes them for you and moves whole expressions at once. Read the code by its indentation, as you do in other languages. If you get "EOF while reading", a closing bracket is missing.

### Exercise

Write `(label name n)`, which returns `"4 x pen"` for `"pen"` and 4. Print the result.

### Solution

```clojure
(defn label [name n]
  (str n " x " name))

(println (label "pen" 4))
```

Output:
```text
4 x pen
```

The function returns the text and does not print it. So you can also use it in other places.

### Key points

- The first item in round brackets is called with the others as arguments.
- `def` names a value for the file, and `let` for a block.
- The last expression is the result of a function.
- Develop with a REPL that is connected to your editor.

### Questions

Question: What does it mean that Clojure runs on the JVM?
Answer: Clojure code is compiled to JVM bytecode. So it uses the garbage collector and the threads of the JVM and can call every Java library directly. There are also versions for JavaScript, ClojureScript, and for .NET.

Question: How is work with the REPL different from a normal build and run?
Answer: The program stays running while you change single functions and send them to it. You call them at once with real data and see the result. So the time between an idea and its test is very short, and you do not lose the state of the program.

Question: What does (/ 7 2) return, and why?
Answer: The exact fraction 7/2. Clojure does not lose information in silence. Use quot for whole division, or a float such as 2.0 if you want 3.5.

## Collections that never change
Four kinds of collections carry most of the data in Clojure programs. None of them can be changed. This sounds like a limit, and it is the best feature of the language.

### The four collections

| Kind | Written | Good for |
|---|---|---|
| vector | `[1 2 3]` | items in order, access by position |
| map | `{:name "Mina" :age 31}` | values by key |
| set | `#{1 2 3}` | "is it in there?" |
| list | `'(1 2 3)` | code, and adding at the front |

Commas count as spaces, so `{:a 1, :b 2}` is only easier to read. A list needs a quote in front, or Clojure would try to call `1` as a function. In daily work use vectors.

### A change makes a new value

`assoc`, `conj` and `update` return a new collection, and the old one stays valid.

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

`->` passes a value through several steps, as the first argument of each. The new map shares most of its parts with the old one, so this is much cheaper than a full copy. The large collections are wide, shallow trees. A change builds new nodes only on the path to the changed place, which is a handful of steps even for a million items. This is called **structural sharing**.

Since nobody can change your data, you can pass it to other functions and threads safely. You never need to ask "did that function modify my map?".

### Reading and changing

```clojure
(def user {:name "Mina" :age 31 :address {:city "Pune"}})

(println (:name user) (user :age))
(println (get user :phone "none"))
(println (get-in user [:address :city]))
(println (:address (assoc-in user [:address :zip] 411001)))
(println (dissoc user :address))
(println (get [10 20 30] 1) (nth [10 20 30] 2))
```

Output:
```text
Mina 31
none
Pune
{:city Pune, :zip 411001}
{:name Mina, :age 31}
20 30
```

A keyword works as a function that looks itself up: `(:name user)`. A map is also a function of its keys. A missing key gives `nil`, or the default that you pass. The functions with `-in` take a path through nested data.

| To do this | Function |
|---|---|
| add or replace a key | `(assoc m :k v)` |
| change a value with a function | `(update m :n inc)` |
| remove a key, or a set item | `(dissoc m :k)`, `(disj s x)` |
| join maps, the last one wins | `(merge a b)` |
| keep some keys | `(select-keys m [:a :b])` |
| keys, values | `(keys m)`, `(vals m)` |

### conj and contains? surprise people

```clojure
(println (conj [1 2] 3) (conj '(1 2) 3))
(println (contains? #{5 6} 5) (contains? [5 6] 5))
(println (some #{5} [4 5 6]))
```

Output:
```text
[1 2 3] (3 1 2)
true false
5
```

`conj` adds where it is cheap: at the end of a vector and at the front of a list. `contains?` asks for a **key**. The keys of a vector are its positions, and this one has only 0 and 1. To look for a value in a vector, use `some` with a set, which returns the item or `nil`.

Collections are equal if their contents are equal: `(= [1 2] [1 2])` is true. So whole maps and vectors work as keys in other maps.

> A small map keeps the order in which you wrote it, and a large one does not. Never rely on it. Use `sorted-map`, or sort the keys when you print.

### Exercise

`order` is `{:id 7 :lines [{:item "pen" :n 2} {:item "cup" :n 1}]}`. Add one to the `:n` of the first line, and add the key `:paid` with `true`. Print the lines and the value of `:paid`.

### Solution

```clojure
(def order {:id 7 :lines [{:item "pen" :n 2} {:item "cup" :n 1}]})

(def changed
  (-> order
      (update-in [:lines 0 :n] inc)
      (assoc :paid true)))

(println (:lines changed) (:paid changed))
```

Output:
```text
[{:item pen, :n 3} {:item cup, :n 1}] true
```

The path `[:lines 0 :n]` goes through a map, a vector and a map again.

### Key points

- `assoc`, `update` and `conj` return new collections.
- Old and new share their unchanged parts, so changes are cheap.
- A keyword is a function that looks itself up in a map.
- `contains?` checks keys, so use `some` for values in a vector.

### Questions

Question: Why is it cheap to add an item to a large Clojure map, even though maps never change?
Answer: The new map shares most of its internal parts with the old one and creates only the few parts that differ. Nothing is copied in full, and the old map stays valid.

Question: Why does (contains? [5 6] 5) return false?
Answer: contains? asks whether a key exists, and the keys of a vector are its positions, here 0 and 1. Use (some #{5} v) to search for a value, or keep the values in a set.

Question: What does conj do with a list and with a vector?
Answer: It adds the item where that is efficient. In a vector this is the end, and in a list the front. So the result has a different order, which matters if you switch from one to the other.

## Functions, parameters and destructuring
Functions are small in Clojure, often three to five lines. The language helps with several forms of parameters and with a short way to take data apart.

### Several numbers of arguments

One function can have a body for each number of arguments. `&` collects the remaining ones in a list.

```clojure
(defn label
  "Returns a line for a list, with a count of 1 by default."
  ([name] (label name 1))
  ([name n] (str n " x " name)))

(defn total [first-price & more]
  (reduce + first-price more))

(println (label "cup"))
(println (label "pen" 4))
(println (total 10 20 12))
```

Output:
```text
1 x cup
4 x pen
42
```

The text after the name is the documentation that `doc` shows. A wrong number of arguments raises an `ArityException`.

### Destructuring

**Destructuring** takes a collection apart where names are bound: in parameters and in `let`. You write the shape in place of a name.

```clojure
(defn ship [{:keys [city weight] :or {weight 1}}]
  (str weight " kg to " city))

(println (ship {:city "Pune"}))
(println (ship {:city "Delhi" :weight 4}))

(let [[best second-best & others] [90 80 70 60]
      {:keys [name] :as user} {:name "Mina" :age 31}]
  (println best second-best others)
  (println name (:age user)))
```

Output:
```text
1 kg to Pune
4 kg to Delhi
90 80 (70 60)
Mina 31
```

- `{:keys [city weight]}` looks up `:city` and `:weight` and gives you two local names.
- `:or` gives defaults for missing keys.
- `:as user` keeps the whole map too.
- `[a b & others]` takes items by position.

Missing parts become `nil` and raise no error. For a function with more than two or three parameters, pass one map. The call then names each value, `(ship {:city "Pune" :weight 4})`, and you can add an option later without touching old calls.

### Functions as values

`(fn [n] (* n 2))` is a function without a name. The short form is `#(* % 2)`, where `%` is the argument, or `%1` and `%2` for two. Use the short form only for one simple expression. It cannot be nested.

```clojure
(defn limiter [limit]
  (fn [n] (<= n limit)))

(def add-shipping (partial + 40))
(def total-price (comp add-shipping :amount))

(println (map (limiter 50) [20 80]))
(println (map add-shipping [10 200]))
(println (total-price {:amount 60}))
(println (apply max [3 9 4]))
```

Output:
```text
(true false)
(50 240)
100
9
```

- `limiter` returns a function that remembers `limit`. Such a function is called a **closure**.
- `partial` fixes the first arguments of a function.
- `comp` joins functions. The last one runs first, so here `:amount` and then `add-shipping`.
- `apply` calls a function with the items of a collection as its arguments.

A keyword, a map and a set can stand wherever a function is expected, as `:amount` does here.

### Pure functions and effects

A function that only computes a result from its arguments is **pure**. Try to write most of your code this way. Keep reading files, printing and database work in few functions at the edge, and let their names tell it, for example with a `!` at the end. Pure functions are the ones that you can try in the REPL without any preparation.

`defn-` makes a function private to its namespace.

### Checks before and after

A function can state what it expects with a map after the parameters: `{:pre [(pos? n)] :post [(string? %)]}`. If a condition is false, you get an `AssertionError` with the condition in its text. This is good for mistakes of the programmer while you develop. For input from users it is the wrong tool, because assertions can be switched off and the message is not made for people.

### Small functions, good names

Give a name to each step that you can describe in a few words, and put the steps together in one function that reads like a summary. A function that needs a comment in the middle should usually be two functions. Order in a file matters: a name must be defined above the place where it is used. If two functions need each other, announce the second with `(declare name)`.

### Exercise

Write `(invoice {:keys ...})`, which takes `:price`, `:n` (default 1) and `:discount` in percent (default 0) and returns the whole amount. Price 50 and n 4 gives 200, and with a discount of 10 it gives 180.

### Solution

```clojure
(defn invoice [{:keys [price n discount] :or {n 1 discount 0}}]
  (let [full (* price n)]
    (- full (quot (* full discount) 100))))

(println (invoice {:price 50 :n 4}))
(println (invoice {:price 50 :n 4 :discount 10}))
(println (invoice {:price 50}))
```

Output:
```text
200
180
50
```

The defaults are used only when a key is missing. If the key is there with the value `nil`, you get `nil`.

### Key points

- A function can have one body per number of arguments.
- `{:keys [a b] :or {b 1}}` takes values out of a map, with defaults.
- Pass one map when a function needs many values.
- `partial` fixes arguments, and `comp` joins functions from right to left.

### Questions

Question: What is destructuring?
Answer: A way to bind names to parts of a collection by writing its shape, in parameters or let. [a b] takes items by position, and {:keys [name]} takes values by key. Missing parts are nil.

Question: When do you use one map as the parameter?
Answer: When a function has more than two or three values or optional ones. The caller names each value, the order does not matter, and new options do not break old calls.

Question: In which order does (comp f g) run its functions?
Answer: From right to left: g gets the argument, and f gets the result of g. So ((comp f g) x) is the same as (f (g x)).

## Conditions, nil and recursion
You need to choose, to deal with missing values and sometimes to repeat something by hand. All of these are expressions in Clojure: they return a value.

### Choosing

```clojure
(defn fee [weight]
  (cond
    (<= weight 0) nil
    (<= weight 5) 40
    :else (+ 40 (* 8 (- weight 5)))))

(defn describe [status]
  (case status
    :open "waiting"
    (:paid :sent) "done"
    "unknown"))

(println (map fee [3 8 0]))
(println (map describe [:open :sent :lost]))
(println (if (> 3 2) "yes" "no"))
```

Output:
```text
(40 64 nil)
(waiting done unknown)
yes
```

- `(if test then else)` has one expression per branch. Use `do` to put several into one.
- `when` is an `if` without `else`, for one or more steps.
- `cond` takes the first test that is true. `:else` is only a keyword, and it works because every keyword counts as true.
- `case` compares with fixed values and is very fast. The values must be constants and not names. Without a default, an unknown value raises an error.

### What counts as true

Only `false` and `nil` are false. The number 0, an empty text and an empty vector are all true. So to ask whether a collection has items, use `seq`, which returns `nil` for an empty one: `(when (seq items) ...)`. `and` and `or` return one of their values, so `(or name "guest")` gives a default.

### nil is quiet

`nil` means "nothing", and most functions on collections accept it.

```clojure
(println (count nil) (first nil) (:name nil) (conj nil 1))
(println (if-let [user (get {"a" 1} "b")] user "no user"))
(println (some-> {:address {:city "Pune"}} :address :city count))
(println (some-> {:address nil} :address :city count))
```

Output:
```text
0 nil nil (1)
no user
4
nil
```

`if-let` binds a name and takes the first branch only if the value is not `nil` or `false`. `some->` passes a value through steps and stops at the first `nil`.

This is convenient, and it is also a danger. A misspelled key gives `nil`, the `nil` travels through ten functions, and the error appears far away, as a `NullPointerException` in arithmetic or in a Java method. Check data where it enters your program.

### Repeating with loop and recur

Most repeating is done with `map`, `filter` and `reduce`, which come in the next lesson. When they do not fit, use `loop`. It binds names like `let`, and `recur` jumps back with new values.

```clojure
(defn digits [n]
  (loop [left n
         found 1]
    (if (< left 10)
      found
      (recur (quot left 10) (inc found)))))

(println (digits 90210))
```

Output:
```text
5
```

Nothing is changed here. Each round has its own values for `left` and `found`. `recur` must be the last thing that happens, in **tail position**, or the compiler refuses the code. In return it uses no extra stack. Without a `loop`, `recur` jumps back to the start of the function.

A function may also call itself by name. The JVM keeps a stack frame for each open call, so after some thousands of levels you get a `StackOverflowError`. This is fine for trees, which are not deep, and wrong for long lists.

For effects, `doseq` goes through a collection, and `dotimes` repeats a number of times:

```clojure
(doseq [size ["S" "M"]
        color ["red" "blue"]]
  (print (str size "-" color " ")))
(println)
```

Output:
```text
S-red S-blue M-red M-blue 
```

`for` looks the same but returns a sequence of results in place of running effects.

### Tests that you will use a lot

| Question | Function |
|---|---|
| nothing, or something? | `nil?`, `some?` |
| no items? | `empty?` |
| which kind? | `string?`, `number?`, `map?`, `keyword?` |
| compare | `=`, `not=`, `<`, `<=`, also with several values |
| numbers | `pos?`, `neg?`, `zero?`, `even?` |

Comparisons take more than two arguments: `(< 0 n 10)` asks whether `n` lies between 0 and 10.

### Exercise

Write `(countdown n)`, which returns the vector `[3 2 1 :go]` for 3. Use `loop` and `recur`.

### Solution

```clojure
(defn countdown [n]
  (loop [left n
         result []]
    (if (zero? left)
      (conj result :go)
      (recur (dec left) (conj result left)))))

(println (countdown 3))
```

Output:
```text
[3 2 1 :go]
```

Because `conj` on a vector adds at the end, the order is right without reversing. `(conj (vec (range n 0 -1)) :go)` gives the same without a loop.

### Key points

- Only `false` and `nil` count as false.
- Test for items with `seq`, not with `count`.
- `nil` passes through many functions, so check input early.
- `recur` in tail position repeats without using the stack.

### Questions

Question: Why does (if [] "yes" "no") return "yes"?
Answer: Only nil and false are false, and an empty vector is a value. Use (seq v), which returns nil for an empty collection, or empty?.

Question: What is recur, and what are its limits?
Answer: It jumps back to the nearest loop or function start with new values and uses no extra stack. It must be in tail position, and the compiler checks that. The JVM does not do this for normal calls, so a function that calls itself by name can overflow the stack.

Question: A NullPointerException appears deep in a calculation. How do you look for the cause?
Answer: Somewhere a lookup returned nil, often because of a misspelled or missing key. I go up the stack trace to my own code and check the data at each step in the REPL. Then I add a check where the data enters, so that the error appears there.

## Plain maps and small functions
Many Clojure programs do not define a class for each kind of data. They use plain maps with keywords as keys, and a set of general functions that work on all of them. You learn these functions once and use them for orders, users and log lines.

### A chain of steps

The macro `->>` puts the result of each step in the **last** position of the next one, which suits the functions for sequences.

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

`(filter :paid orders)` keeps the maps whose `:paid` is true, and `(map :amount ...)` collects the amounts. The last line shows the risk of plain maps. A misspelled key returns `nil` without an error, so check data at the edges of the system. A later lesson shows how.

Use `->` when the value goes in as the first argument, as with `assoc` and `update` on one map. Use `->>` for `map`, `filter` and `reduce` on many items. Do not mix the two in one chain. Give a middle result a name with `let` instead.

### reduce

`(reduce f start items)` carries a value through a collection. The function gets the value so far and the next item. Everything else can be built from it, for example a map of totals:

```clojure
(def orders
  [{:city "Pune" :amount 30}
   {:city "Delhi" :amount 50}
   {:city "Pune" :amount 20}])

(defn add-order [totals {:keys [city amount]}]
  (update totals city (fnil + 0) amount))

(println (reduce add-order (sorted-map) orders))
(println (update-vals (group-by :city orders) count))
```

Output:
```text
{Delhi 50, Pune 50}
{Pune 2, Delhi 1}
```

`(fnil + 0)` is `+` that uses 0 when the old value is `nil`, which is the case for a new city. `group-by` makes a map from each key to a vector of its items, and `update-vals` applies a function to every value of a map.

### The functions you use daily

| Need | Functions |
|---|---|
| change, keep, drop | `map`, `filter`, `remove`, `keep` |
| one result | `reduce`, `count`, `apply` |
| parts | `take`, `drop`, `take-while`, `partition` |
| order | `sort`, `sort-by`, `reverse` |
| find | `some`, `every?`, `first` |
| group | `group-by`, `frequencies`, `distinct` |
| flatten one level | `mapcat` |
| with positions | `map-indexed` |
| into another collection | `into`, `vec`, `set`, `zipmap` |

`(into {} pairs)` builds a map from pairs, and when you go through a map, you get pairs: `(map (fn [[k v]] ...) m)`.

`for` combines and filters: `(for [n (range 5) :when (odd? n)] (* n n))` gives `(1 9)`.

### Text

The functions for text are in `clojure.string`. You load it with `require` and a short name:

```clojure
(require '[clojure.string :as str])

(println (str/upper-case "tea") (str/trim "  a "))
(println (str/split "pen;4;20" #";"))
(println (str/join ", " ["a" "b"]))
(println (str/replace "2026-03-01" "-" "/"))
```

Output:
```text
TEA a
[pen 4 20]
a, b
2026/03/01
```

`#";"` is a regular expression. `re-find` and `re-seq` search with them, `(parse-long "42")` turns text into a number or `nil`, and `format` fills a text as in Java.

### Why plain data?

A map can be printed, saved, compared, sent to another service and typed into the REPL. A new field needs no change in functions that do not use it. A class for each thing hides the data behind its own methods, and then none of the general functions work on it. The price is that the shape is not written down anywhere, unless you do it.

Sets of maps are data too. `(filter #(= "Pune" (:city %)) orders)` finds rows by any condition, and `(sort-by (juxt :city :amount) orders)` sorts by two keys. `juxt` calls several functions with the same argument and returns a vector of the results.

### Exercise

Find the most frequent word in `"tea or tea or coffee tea"`, together with its count.

### Solution

```clojure
(require '[clojure.string :as str])

(->> (str/split "tea or tea or coffee tea" #" ")
     frequencies
     (apply max-key val)
     println)
```

Output:
```text
[tea 3]
```

`frequencies` gives a map from word to count. `max-key val` compares the pairs by their value, and `apply` passes all pairs as arguments.

### Key points

- Use plain maps and general functions before you define new types.
- `->` puts the value first, and `->>` puts it last.
- `reduce` with a map as the start value groups and counts.
- A misspelled key gives `nil`, so check data at the edges.

### Questions

Question: What is one benefit and one risk of using plain maps instead of a class for each kind of data?
Answer: The same general functions work on all your data, so you write less code. The risk is that a misspelled or missing key gives nil instead of an error, so data should be checked at the edges.

Question: When do you use -> and when ->>?
Answer: -> passes the value as the first argument, which fits functions on one map, such as assoc and update. ->> passes it as the last argument, which fits functions on sequences, such as map and filter.

Question: What does (fnil inc 0) do?
Answer: It returns a function like inc that treats a nil argument as 0. It is used with update when a key may not exist yet, for example to count things in a map.
