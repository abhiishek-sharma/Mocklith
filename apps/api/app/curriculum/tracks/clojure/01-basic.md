---
title: The basics
level: basic
---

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

### Key points

- The new map shares most of its internal parts with the old one and creates only the few parts that differ.

### Questions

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

### Key points

- The same general functions work on all your data, so you write less code.

### Questions

Question: What is one benefit and one risk of using plain maps instead of a class for each kind of data?
Answer: The same general functions work on all your data, so you write less code. The risk is that a misspelled or missing key gives nil instead of an error, so data should be checked at the edges.
