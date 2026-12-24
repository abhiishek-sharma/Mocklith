---
title: Interview preparation
level: advanced
---

## Tricky cases and scenario questions
Clojure interviews are often practical. You share a screen, open a REPL and solve a small data problem. People watch how you work: do you look at the data first, build in small steps, and give names to the parts?

### How each area is asked

| Area | First question | What follows |
|---|---|---|
| Data | why immutable collections? | how can that be fast? |
| Functions | `->` or `->>`? | what does `reduce` do here? |
| Laziness | what does `map` return? | when does it go wrong? |
| State | what does `swap!` do? | what if two threads do it? |
| Abstraction | multimethod or protocol? | would a map be enough? |
| Macros | what can only a macro do? | when would you not write one? |

### Cases that surprise people

Guess each line before you look.

```clojure
(println (= [1 2] '(1 2)) (= 1 1.0) (== 1 1.0))
(println (map + [1 2 3] [10 20]))
(println (into () [1 2 3]))
(println (seq "") (empty? nil) (boolean 0))
(println (merge {:a 1 :b 2} {:b 3}))
(println (nth [5 6] 9 :none) (get [5 6] 9))
(println (let [[a b] nil] [a b]))
```

Output:
```text
true false true
(11 22)
(3 2 1)
nil true true
{:a 1, :b 3}
:none nil
[nil nil]
```

- A vector and a list with the same items are equal. A whole number and a float are not, unless you use `==`.
- `map` with two collections stops at the shorter one.
- `into` uses `conj`, and `conj` on a list adds at the front.
- An empty text has no items, so `seq` gives `nil`. The number 0 counts as true.
- `nth` raises an error for a missing position if you give no default, while `get` returns `nil`.
- Taking `nil` apart gives `nil` for each name and no error.

### A coding task

"Check that the brackets in a text match." Say the plan: walk through the characters, keep a stack of the closing brackets that you expect, and use a list as the stack.

```clojure
(def closing {\( \) \[ \] \{ \}})

(defn balanced? [text]
  (loop [[c & more] (seq text)
         open ()]
    (cond
      (nil? c) (empty? open)
      (closing c) (recur more (conj open (closing c)))
      (some #{c} (vals closing)) (if (= c (peek open))
                                   (recur more (pop open))
                                   false)
      :else (recur more open))))

(println (map balanced? ["a(b[c])" "(]" "((" ""]))
```

Output:
```text
(true false false true)
```

`closing` is a map from an opening to a closing bracket, and it is used as a function. `peek` and `pop` work at the front of a list. Then name the cost: one pass, and memory for the depth. Name the cases that you tried: the wrong kind, a missing end, an empty text.

### How to work in a live task

1. Put a small example of the data into a `def` and look at it.
2. Write the first step, run it, and read the result.
3. Add the next step to the chain. Keep each function short enough to explain in one sentence.
4. Say aloud when you choose between two forms, for example a `reduce` and a `group-by`.
5. At the end, move the code into a function, try an empty input, and say what you would test.

Do not write a macro in an interview unless you are asked to. Ask which libraries the team uses and how they check data at the edges. The answers show you how much order there is in the code base.

### Talk about trade-offs

Clojure people like simple answers, but they respect costs. For each strength, know the other side: plain maps are flexible, and nobody checks the keys. The REPL is fast, and it can hide a missing definition. Lazy sequences save work, and they move errors to another place. Small libraries leave you free, and you must choose and join them yourself. If you name both sides without being asked, the talk becomes one between colleagues.

### Exercise

Without running it, say what is wrong here: `(def cache (atom {}))`, and in a function `(if (contains? @cache id) (get @cache id) (let [v (load id)] (reset! cache (assoc @cache id v)) v))`. Name two problems and give a better version in words.

### Solution

First, `reset!` with a value computed from an earlier read can lose the entries that other threads added in between. Use `(swap! cache assoc id v)`. Second, two threads that ask for the same id at the same moment both call `load`. If that is only a waste, accept it. If not, store a `delay` in the atom: `swap!` puts in the delay only if the key is missing, and then every thread derefs the same one, so the loading runs once. A third point is that the cache never forgets. For real use, take a library with a size limit and a time limit, such as `core.cache` or Caffeine.

### Key points

- Look at the data first and build in small steps in the REPL.
- `conj` and `into` depend on the kind of collection.
- `swap!` is right where read and `reset!` is wrong.
- Say the cost and the border cases of your solution.

### Questions

Question: Explain to a Java developer why immutable data does not make Clojure slow.
Answer: A change does not copy the whole collection. It builds a few new nodes and shares the rest with the old version. Reading takes a few steps more than in an array. In return there are no defensive copies and no locks for reading. In hot places you can use transients or Java arrays.

Question: A service computes a report from ten million rows and runs out of memory. The code is a chain of map and filter on the result of a query. What do you check?
Answer: First whether the query loads all rows at once. If so, I stream them, for example with plan in next.jdbc, and reduce over them. Then whether something holds the start of the sequence, such as a def or a let that is used again later. I would write the steps as a transducer with one reduce, so that only the totals stay in memory.

Question: When would you advise a team against Clojure?
Answer: When nobody can support the learning phase, when the program must start in a few milliseconds and run on small devices, or when the team relies on static types for a very large code base. It is a strong choice for programs that move and change data, for small experienced teams, and where Java libraries are needed.

Question: How do you review a pull request that adds three macros to a business module?
Answer: I ask for each what a function could not do. If a macro only saves some characters, it should be a function or data. If it is needed, it should be thin, with the logic in a function, use each argument once, and have an example of its expansion in a test or in the documentation.

Question: Compare core.async channels with an atom for passing work between threads.
Answer: An atom holds a state, and everyone sees the newest value. It has no order of work and no waiting. A channel passes each value to one taker, in order, and makes the sender wait when it is full. So use an atom for "what is the current state?" and a channel for "who does this next?".

Question: Two servers run your service, each with its state in an atom. Users see different data after each click. What is the problem, and what do you do?
Answer: An atom lives in one process, so each server has its own truth. The shared state belongs in a database or another shared store. An atom may stay as a short-lived cache, with a time limit or a message that tells the servers to drop an entry when it changes.
