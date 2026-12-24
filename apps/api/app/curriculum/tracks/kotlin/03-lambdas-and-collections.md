---
title: Lambdas and collections
level: intermediate
---

## Lambdas and higher-order functions
Two pieces of code often differ in only one step. One keeps the cheap products, another keeps the ones in stock. The loop is the same, and the test differs. In Kotlin you can pass that test as a value. A function that takes or returns another function is a **higher-order function**.

### Functions as values

A **lambda** is a function without a name, written in braces. The parameters stand before the arrow, and the last expression is the result. There is no `return` for that.

```kotlin
fun keep(numbers: List<Int>, test: (Int) -> Boolean): List<Int> {
    val result = mutableListOf<Int>()
    for (n in numbers) if (test(n)) result.add(n)
    return result
}

fun main() {
    val prices = listOf(5, 40, 12)
    val cheap: (Int) -> Boolean = { price -> price < 20 }
    println(keep(prices, cheap))
    println(keep(prices) { it % 2 == 0 })
}
```

Output:
```text
[5, 12]
[40, 12]
```

`(Int) -> Boolean` is a **function type**: one `Int` goes in and a `Boolean` comes out. `() -> Unit` takes nothing and returns nothing useful. `(String) -> Int?` may return null, and `((String) -> Int)?` may itself be missing. You call a missing one safely with `callback?.invoke("x")`.

Two shortcuts appear in the last line. If the last argument is a lambda, it goes outside the brackets, and empty brackets disappear. If a lambda has one parameter, you can leave out its name and use `it`. In nested or long lambdas, give the parameter a name.

### Function references

If a function that does the job already exists, refer to it with `::`.

| Form | Example | Type |
|---|---|---|
| top-level function | `::isCheap` | `(Int) -> Boolean` |
| method of a class | `String::uppercase` | `(String) -> String` |
| method of one object | `cart::add` | the object is fixed |
| constructor | `::Point` | `(Int, Int) -> Point` |
| property | `User::name` | `(User) -> String` |

`names.map(String::length)` does the same as `names.map { it.length }`. Use the form that reads better.

### Closures

A lambda can use variables from the place where it was made. Unlike in Java, it can also change them. The lambda together with these variables is a **closure**.

```kotlin
fun counter(step: Int): () -> Int {
    var count = 0
    return {
        count += step
        count
    }
}

fun main() {
    val byTwo = counter(2)
    val byTen = counter(10)
    byTwo()
    println(byTwo())
    println(byTen())
}
```

Output:
```text
4
10
```

Each call of `counter` makes a new `count`, and the returned lambda keeps it alive. On the JVM, a changed variable is stored in a small helper object. Keep in mind that a lambda that lives long also keeps everything it uses in memory. This is a common leak in Android apps.

### return inside a lambda

`return` in a lambda is a surprise in interviews. Look at this function:

```kotlin
fun firstNegative(numbers: List<Int>): Int? {
    numbers.forEach { n ->
        if (n < 0) return n
    }
    return null
}

fun printPositive(numbers: List<Int>) {
    numbers.forEach { n ->
        if (n < 0) return@forEach
        print("$n ")
    }
    println("done")
}

fun main() {
    println(firstNegative(listOf(3, -4, -9)))
    printPositive(listOf(1, -2, 3))
}
```

Output:
```text
-4
1 3 done
```

A plain `return` leaves the **surrounding function**, here `firstNegative`. This is a non-local return. It is allowed only because `forEach` is an **inline** function, whose code is copied into the caller. A later lesson explains this. `return@forEach` leaves only the lambda, so it acts like `continue`.

If the lambda is stored or runs later, a plain `return` does not compile, because the outer function may have ended already. An **anonymous function**, `fun(n: Int): Boolean { return n < 0 }`, is a third form. Its `return` leaves only itself.

### Functions that build functions

A function can return a function, and you can combine them. This gives small tools that you can join.

```kotlin
fun <A, B, C> chain(first: (A) -> B, second: (B) -> C): (A) -> C =
    { second(first(it)) }

fun main() {
    val clean = chain(String::trim, String::lowercase)
    val length = chain(clean, String::length)
    println(clean("  TEA "))
    println(length("  TEA "))
}
```

Output:
```text
tea
3
```

`A`, `B` and `C` stand for any types. You will learn about them in the lesson on generics.

### Interfaces with one method

A `fun interface` has exactly one method without a body. You can create it from a lambda: `fun interface Rule { fun check(text: String): Boolean }` and then `Rule { it.isNotBlank() }`. Use it when the role deserves a name and documentation. Use a function type when the shape says enough. Java interfaces with one method, such as `Runnable`, accept a lambda in the same way.

### Exercise

Write `fun retry(times: Int, action: (Int) -> String?): String`. It calls `action` with the number of the attempt, starting at 1, until the result is not null. If all attempts return null, it returns `gave up`. Test it with an action that succeeds at the third attempt.

### Solution

```kotlin
fun retry(times: Int, action: (Int) -> String?): String {
    for (attempt in 1..times) {
        val result = action(attempt)
        if (result != null) return result
    }
    return "gave up"
}

fun main() {
    println(retry(5) { if (it == 3) "ok at $it" else null })
    println(retry(2) { null })
}
```

Output:
```text
ok at 3
gave up
```

The loop knows nothing about the action, so the same function can retry anything.

### Key points

- `(Int) -> Boolean` is a function type, and a lambda `{ n -> ... }` is a value of it.
- The last expression of a lambda is its result.
- A lambda can read and change variables around it, and it keeps them alive.
- A plain `return` leaves the surrounding function and works only in inlined lambdas; `return@name` leaves the lambda.

### Questions

Question: What is a higher-order function? Give an example.
Answer: It is a function that takes a function as a parameter or returns one. filter is an example: it owns the loop, and the caller passes the test as a lambda.

Question: What does return do inside a lambda passed to forEach?
Answer: It returns from the surrounding function, not only from the lambda. That is possible because forEach is inline. To skip just one item, write return@forEach.

Question: What is a closure, and how does Kotlin differ from Java here?
Answer: A closure is a lambda together with the outer variables that it uses. A Kotlin lambda can also change such a variable, while Java allows only variables that never change. The captured objects stay in memory as long as the lambda does.

Question: When would you declare a fun interface where a function type would also work?
Answer: When the role should have a name, documentation or extra methods, or when Java code implements it. A function type is shorter and better when its parameters and result already explain it.

## Lists, sets, maps and arrays
Most programs hold groups of values. Kotlin has three main kinds of collections, each in a read-only and a mutable version. Picking the right one saves code and time.

### Read-only and mutable

```kotlin
fun main() {
    val tags = mutableListOf("new")
    val view: List<String> = tags
    val copy = tags.toList()

    tags.add("sale")
    println(view)
    println(copy)
}
```

Output:
```text
[new, sale]
[new]
```

`List` offers no way to add or remove. But it is only a **read-only view**, not a promise that nothing changes. Here `view` and `tags` are the same object. `toList()` makes a separate copy. For real guarantees, there is the library `kotlinx.collections.immutable`.

A class should keep its mutable list private and offer the read-only type. Give out a copy if the caller must not see later changes.

| Kind | Read-only | Mutable | Use it for |
|---|---|---|---|
| List | `listOf(1, 2)` | `mutableListOf(1)` | order, positions, duplicates allowed |
| Set | `setOf("a")` | `mutableSetOf("a")` | unique items, quick membership tests |
| Map | `mapOf("a" to 1)` | `mutableMapOf("a" to 1)` | finding a value by its key |

`emptyList()`, `listOfNotNull(a, b)`, `List(5) { it * it }` and `buildList { add(1); addAll(other) }` create lists too. `buildList` gives you a mutable list inside the block and a read-only one as the result.

### Reading and changing

```kotlin
fun main() {
    val queue = mutableListOf("Ann", "Ben", "Cem")
    queue.add("Dia")
    queue.removeAt(0)
    queue[0] = "Bea"
    println(queue)
    println(queue.getOrNull(9) ?: "nobody")
    println("${queue.first()} ${queue.last()} ${queue.lastIndex}")
    println("Cem" in queue)
    println(queue + "Eli" - "Cem")
}
```

Output:
```text
[Bea, Cem, Dia]
nobody
Bea Dia 2
true
[Bea, Dia, Eli]
```

`+` and `-` on a list do not change it. They return a new list with an item added or removed. `getOrNull` gives null for a position that does not exist, where `queue[9]` would throw an `IndexOutOfBoundsException`.

### Maps

```kotlin
fun main() {
    val stock = mutableMapOf("tea" to 4)
    stock["rice"] = 9
    stock["tea"] = stock.getValue("tea") - 1
    println(stock["salt"])
    println(stock.getOrDefault("salt", 0))
    stock.getOrPut("oil") { 2 }

    for ((name, count) in stock) print("$name=$count ")
    println()

    val words = "to be or not to be".split(" ")
    val counts = mutableMapOf<String, Int>()
    for (word in words) counts[word] = (counts[word] ?: 0) + 1
    println(counts)
}
```

Output:
```text
null
0
tea=3 rice=9 oil=2 
{to=2, be=2, or=1, not=1}
```

`map[key]` gives null for a missing key, and `getValue` throws an exception. `getOrPut` returns the value, and if there is none, it first stores the result of the block. This suits caches and maps of lists.

The maps and sets from these functions keep the order in which items were added. `hashMapOf` promises no order, and `sortedMapOf` keeps the keys sorted (on the JVM).

### What an operation costs

| Operation | List (array based) | Set, Map (hash based) | Sorted set, map |
|---|---|---|---|
| read by position | O(1) | not possible | not possible |
| `x in items` | O(n) | O(1) on average | O(log n) |
| add at the end | O(1) on average | O(1) on average | O(log n) |
| insert or remove at the front | O(n) | O(1) on average | O(log n) |

O(n) means that the time grows with the number of items. If you test membership in a loop, turn the list into a set first. For a queue with fast access at both ends, use `ArrayDeque` with `addLast` and `removeFirst`.

Items in a set and keys in a map need a correct `equals` and `hashCode`. Data classes have them.

### Arrays

`arrayOf("a", "b")` creates an array. Its length is fixed, but its items can change. `IntArray`, created with `intArrayOf(1, 2)` or `IntArray(5)`, holds plain numbers without an object for each one, while `Array<Int>` holds objects. Arrays compare by identity, so use `contentEquals` to compare what is inside, and `contentToString` to print. Use lists in normal code. Use arrays for a Java interface, for `vararg`, or for heavy number work.

```kotlin
fun main() {
    val a = intArrayOf(3, 1, 2)
    val b = intArrayOf(3, 1, 2)
    println(a == b)
    println(a.contentEquals(b))
    a.sort()
    println(a.contentToString())
}
```

Output:
```text
false
true
[1, 2, 3]
```

### Exercise

Write `fun duplicates(items: List<String>): Set<String>` that returns every item that occurs more than once. Walk over the list only once. For `a, b, a, c, b, a` the result is `[a, b]`.

### Solution

```kotlin
fun duplicates(items: List<String>): Set<String> {
    val seen = mutableSetOf<String>()
    val twice = mutableSetOf<String>()
    for (item in items) {
        if (!seen.add(item)) twice.add(item)
    }
    return twice
}

fun main() {
    println(duplicates(listOf("a", "b", "a", "c", "b", "a")))
}
```

Output:
```text
[a, b]
```

`add` on a set returns false if the item was already there, so one call both tests and stores. The time is O(n). Comparing each item with all others would be O(n * n).

### Key points

- `List` is a read-only view, and someone else may still change the object behind it.
- `map[key]` returns null for a missing key, `getValue` throws, and `getOrPut` fills it in.
- Membership tests are slow in a list and fast in a set.
- The default sets and maps keep the order of insertion.
- `IntArray` avoids boxed numbers, and arrays are compared with `contentEquals`.

### Questions

Question: Is a Kotlin List immutable?
Answer: No, it is read-only. The type has no methods to change it, but the object can be a mutable list that another part of the program still changes. Use toList for a copy, or an immutable collection library for a guarantee.

Question: How do you choose between a list, a set and a map?
Answer: A list keeps order and duplicates and gives access by position. A set keeps unique items and answers quickly whether something is in it. A map finds a value by a key.

Question: Code checks for each of 100,000 orders whether its id is in a list of 50,000 blocked ids, and it is slow. What do you change?
Answer: Each test walks through the list, so the work is orders times blocked ids. Turn the blocked ids into a set once before the loop. Each test then takes constant time on average.

Question: What is the difference between Array of Int and IntArray?
Answer: IntArray becomes a primitive int array on the JVM. Array of Int holds a boxed object for each number, which takes more memory and is slower. Prefer IntArray for large amounts of numbers.

## Collection pipelines and sequences
Loops that filter, change and add up values look alike. The standard library gives each of these steps a name. A chain of named steps says what you want, not how the loop runs.

### The most useful steps

| Function | What it does |
|---|---|
| `map`, `mapNotNull` | change each item, and drop nulls |
| `filter`, `filterNot`, `partition` | keep some items, or split into two lists |
| `flatMap` | change each item into a list and join all lists |
| `associateBy`, `associateWith`, `associate` | build a map with one value per key |
| `groupBy`, `groupingBy` | build a map with a list per key, or count and add per key |
| `sumOf`, `count`, `maxByOrNull`, `average` | reduce to one value |
| `any`, `all`, `none` | answer a yes or no question |
| `fold`, `reduce` | build a result step by step |
| `sortedBy`, `sortedWith`, `distinct` | order, or remove duplicates |
| `zip`, `windowed`, `chunked` | pair two lists, slide a window, cut into parts |
| `take`, `drop`, `takeWhile` | keep or skip the start |

```kotlin
data class Sale(val city: String, val item: String, val amount: Int)

fun main() {
    val sales = listOf(
        Sale("Pune", "tea", 40), Sale("Oslo", "rice", 90),
        Sale("Pune", "rice", 70), Sale("Oslo", "tea", 20),
    )
    val perCity = sales.groupBy { it.city }
        .mapValues { (_, list) -> list.sumOf { it.amount } }
    println(perCity)

    val (big, small) = sales.partition { it.amount >= 50 }
    println("${big.size} big, ${small.map { it.item }}")

    val order = compareByDescending<Sale> { it.city }.thenBy { it.amount }
    println(sales.sortedWith(order).map { it.amount })
}
```

Output:
```text
{Pune=110, Oslo=110}
2 big, [tea, tea]
[40, 70, 20, 90]
```

Two details matter. `associateBy` keeps only the **last** item for each key, so use `groupBy` when keys repeat. And names tell you about the original list: `sorted`, `reversed` and `filter` return a new list, while `sort`, `reverse` and `retainAll` change a mutable one.

### fold and reduce

`fold` starts with a value and combines it with each item. The result may have another type than the items. `reduce` starts with the first item, so it throws an exception for an empty list. `runningFold` keeps every step in between.

```kotlin
fun main() {
    val changes = listOf(50, -20, 5)
    println(changes.fold(100) { balance, change -> balance + change })
    println(changes.runningFold(100) { b, c -> b + c })
    println(emptyList<Int>().reduceOrNull { a, b -> a + b })
    println(listOf("a", "b", "c").zip(listOf(1, 2)))
    println((1..7).chunked(3))
}
```

Output:
```text
135
[100, 150, 130, 135]
null
[(a, 1), (b, 2)]
[[1, 2, 3], [4, 5, 6], [7]]
```

If `fold` needs a long lambda, a normal loop is often easier to read.

### Sequences do only the needed work

On a list, every step runs over all items and builds a new list. A chain of three steps over a million items makes lists that you throw away. `asSequence()` makes the chain **lazy**: each item goes through all steps before the next one starts, and the work stops as soon as the result is known.

```kotlin
fun main() {
    var eager = 0
    val a = (1..100).map { eager++; it * it }.first { it > 50 }

    var lazy = 0
    val b = (1..100).asSequence()
        .map { lazy++; it * it }
        .first { it > 50 }

    println("$a after $eager steps")
    println("$b after $lazy steps")
}
```

Output:
```text
64 after 100 steps
64 after 8 steps
```

Steps such as `map` and `filter` on a sequence are **intermediate**. They only describe work. A **terminal** step such as `first`, `sum`, `toList` or `forEach` starts it. Without a terminal step, nothing happens at all, which is a common bug.

A sequence can also be endless, because items are made one at a time:

```kotlin
fun main() {
    val powers = generateSequence(1) { it * 2 }
    println(powers.takeWhile { it < 100 }.toList())

    val fibonacci = sequence {
        var a = 0
        var b = 1
        while (true) {
            yield(a)
            val next = a + b
            a = b
            b = next
        }
    }
    println(fibonacci.take(8).joinToString())
}
```

Output:
```text
[1, 2, 4, 8, 16, 32, 64]
0, 1, 1, 2, 3, 5, 8, 13
```

`yield` hands out one value and pauses the block until the next one is needed.

### Which one to use

Use normal list functions by default. For short lists they are simple and often faster, because a sequence adds a little cost per item. Use a sequence for large input, several steps, or an early stop. `sorted` and `distinct` on a sequence have to remember items, so they lose part of the advantage. For files, `useLines { lines -> ... }` gives a sequence of lines, so a huge file never has to fit in memory. Some sequences can be walked only once.

### Exercise

From the text `the cat saw the dog and the cat ran`, print the two most frequent words with their counts, as a list of pairs. Words with the same count go in alphabetical order. The result is `[(the, 3), (cat, 2)]`.

### Solution

```kotlin
fun main() {
    val text = "the cat saw the dog and the cat ran"
    val order = compareByDescending<Pair<String, Int>> { it.second }
        .thenBy { it.first }
    val top = text.split(" ")
        .groupingBy { it }
        .eachCount()
        .toList()
        .sortedWith(order)
        .take(2)
    println(top)
}
```

Output:
```text
[(the, 3), (cat, 2)]
```

`groupingBy` with `eachCount` counts without building a list for each word, as `groupBy` would.

### Key points

- List functions run at once and return a new list, and the original does not change.
- `associateBy` keeps the last item per key, and `groupBy` keeps all.
- `reduce` fails on an empty list, and `fold` returns its start value.
- A sequence is lazy, handles one item at a time, and needs a terminal step.
- Use sequences for large input, long chains and early stops.

### Questions

Question: When does turning a list into a sequence save work?
Answer: When the input is large, the chain has several steps or you can stop early, because items go through one at a time and no lists are built in between. For small lists the extra cost per item can make it slower.

Question: What is the difference between fold and reduce?
Answer: fold takes a start value, so it works on an empty list and its result can have another type. reduce uses the first item as the start, so it throws on an empty list and its result has the type of the items or a supertype.

Question: You call map on a sequence and the lambda never runs. Why?
Answer: map on a sequence is an intermediate step and only describes work. Nothing runs until a terminal step such as toList, sum or forEach asks for values.

Question: You build a map of customers by city with associateBy, and customers are missing. What happened?
Answer: associateBy stores one value per key, and a later item replaces an earlier one with the same key. Use groupBy, which keeps a list for each city.
