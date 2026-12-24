---
title: Generics, inline code, DSLs and Java
level: advanced
---

## Generics and variance
A list of names and a list of prices need the same code. **Generics** let you write it once with a placeholder for the type, and the compiler still checks every use.

### Type parameters and bounds

```kotlin
class Box<T>(private var item: T) {
    fun get(): T = item
    fun swap(new: T): T = item.also { item = new }
}

fun <T : Comparable<T>> largest(items: List<T>): T? {
    var best: T? = null
    for (item in items) {
        val current = best
        if (current == null || item > current) best = item
    }
    return best
}

fun main() {
    val box = Box("tea")
    println(box.swap("rice") + " " + box.get())
    println(largest(listOf(3, 9, 4)))
}
```

Output:
```text
tea rice
9
```

`T` is a **type parameter**. For `Box("tea")` the compiler works out `Box<String>`. In `largest`, the part `: Comparable<T>` is an **upper bound**. It says that `T` can be compared, and only because of it may you write `item > current`. Without a bound, `T` can be anything, even a nullable type. Write `T : Any` to forbid null. For several bounds, use `where T : Closeable, T : Comparable<T>` after the parameters.

### The problem: a box of dogs is not a box of animals

Suppose `Dog` is a subtype of `Animal`. You might expect a `MutableList<Dog>` to be a `MutableList<Animal>`. If that were allowed, this would compile:

```kotlin
val dogs: MutableList<Dog> = mutableListOf(Dog())
val animals: MutableList<Animal> = dogs // does not compile
animals.add(Cat()) // a cat in the list of dogs
```

So by default there is no relation between `Box<Dog>` and `Box<Animal>`. The type is **invariant**. But if a type only gives values out, the mix-up cannot happen. Kotlin lets the author of a class say so.

- `out T`: the type only **produces** `T`. Then `Source<Dog>` is a `Source<Animal>`. This is called **covariance**.
- `in T`: the type only **consumes** `T`. Then the relation turns around, and `Sink<Animal>` is a `Sink<Dog>`. A thing that accepts every animal also accepts dogs. This is **contravariance**.

```kotlin
open class Animal(val name: String)
class Dog(name: String) : Animal(name)

interface Source<out T> { fun next(): T }
interface Sink<in T> { fun accept(item: T) }

class Kennel : Source<Dog> {
    override fun next() = Dog("Rex")
}

class Register : Sink<Animal> {
    override fun accept(item: Animal) = println("saved ${item.name}")
}

fun main() {
    val animals: Source<Animal> = Kennel()
    val dogs: Sink<Dog> = Register()
    println(animals.next().name)
    dogs.accept(Dog("Bella"))
}
```

Output:
```text
Rex
saved Bella
```

The compiler enforces the promise. In an `out T` type, `T` may be a result but not a parameter of a public function. The read-only `List<out E>` is covariant, so a `List<Dog>` fits where a `List<Animal>` is expected. `MutableList<E>` takes and gives, so it is invariant. `Comparable<in T>` is contravariant.

### Variance at the place of use

If you cannot change the class, set the direction where you use it. `out` and `in` in the type of a parameter correspond to `? extends` and `? super` in Java.

```kotlin
fun <T> copyAll(from: MutableList<out T>, to: MutableList<in T>) {
    for (item in from) to.add(item)
}

fun main() {
    val ints = mutableListOf(1, 2)
    val anything = mutableListOf<Any>("start")
    copyAll(ints, anything)
    println(anything)
}
```

Output:
```text
[start, 1, 2]
```

| Declared | You may pass for `Box<Animal>` | You may do |
|---|---|---|
| `Box<Animal>` | only `Box<Animal>` | read and write |
| `Box<out Animal>` | `Box<Dog>` too | read an `Animal`, not write |
| `Box<in Dog>` | `Box<Dog>`, `Box<Animal>`, `Box<Any>` | write a `Dog`, read only `Any?` |
| `Box<*>` | every `Box` | read `Any?`, not write |

`Box<*>` is a **star projection**. It means "a box of some type that I do not know". Use it when the type does not matter, for example to ask for the size of any list.

### Types are erased at run time

On the JVM, type arguments exist only for the compiler. A running program sees a `List`, not a `List<String>`. This is called **type erasure**. So `if (x is List<String>)` does not compile when `x` is an `Any`. You can test `x is List<*>` and then check the items. A cast `x as List<String>` compiles with a warning called "unchecked cast". It cannot fail at the cast, but it can fail later, far from the mistake. The next lesson shows how `reified` helps.

### Exercise

Write a generic class `Cache<K : Any, V : Any>(private val limit: Int)`. `put(key, value)` stores a value, and when there are more than `limit` entries, the oldest one is removed. `get(key)` returns the value or null. With limit 2, after putting a, b and c, `a` is gone.

### Solution

```kotlin
class Cache<K : Any, V : Any>(private val limit: Int) {
    private val entries = linkedMapOf<K, V>()

    fun put(key: K, value: V) {
        entries.remove(key)
        entries[key] = value
        if (entries.size > limit) entries.remove(entries.keys.first())
    }

    fun get(key: K): V? = entries[key]
}

fun main() {
    val cache = Cache<String, Int>(2)
    cache.put("a", 1)
    cache.put("b", 2)
    cache.put("c", 3)
    println("${cache.get("a")} ${cache.get("c")}")
}
```

Output:
```text
null 3
```

A linked map keeps the order of insertion, so the first key is the oldest. The bound `V : Any` makes null clear: it can only mean that the key is missing.

### Key points

- A bound such as `T : Comparable<T>` allows operations on `T`, and `T : Any` forbids null.
- `out T` is for producers and keeps the direction of subtypes, and `in T` is for consumers and turns it around.
- `List` is covariant, and `MutableList` is invariant.
- `Box<*>` means a box of an unknown type.
- Type arguments are erased on the JVM, so `is List<String>` cannot be tested.

### Questions

Question: Why can you pass a List of Dog where a List of Animal is expected, but not a MutableList?
Answer: The read-only List only gives values out, so every dog it returns is a valid animal. A MutableList also takes values in, and accepting it as a list of animals would let someone add a cat to a list of dogs.

Question: Explain in and out in one sentence each.
Answer: out T means the type only produces T, so a Source of Dog can be used as a Source of Animal. in T means the type only consumes T, so a Sink of Animal can be used as a Sink of Dog.

Question: What is type erasure, and where do you notice it?
Answer: On the JVM the type arguments of generic types are not kept at run time. So you cannot test whether a value is a List of String, and a wrong unchecked cast fails only later, when an item is used.

Question: What is the difference between List of star and List of Any?
Answer: The star means that the type of the items is unknown, while Any is a known type. The difference shows with mutable lists. You can add any object to a MutableList of Any, but you cannot add to a MutableList of star, because the real type might be String. In both cases you can read items.

## Inline functions and reified types
Lambdas are convenient, but on the JVM a lambda is an object, and calling it is one more call. In a loop that runs millions of times, this can count. **Inline** functions remove the cost and bring two new abilities.

### What inline does

When a function is marked `inline`, the compiler copies its body, and the body of the lambdas passed to it, into the place of the call.

```kotlin
inline fun <T> logged(name: String, block: () -> T): T {
    println("start $name")
    val result = block()
    println("end $name")
    return result
}

fun main() {
    val sum = logged("sum") { (1..4).sum() }
    println(sum)
}
```

Output:
```text
start sum
end sum
10
```

After compiling, `main` looks as if you had written the two `println` lines and `(1..4).sum()` by hand. No lambda object is made. This is why `forEach`, `map`, `filter`, `let` and `use` cost no more than a loop.

Mark a function `inline` when it takes lambdas and is small. Do not do it for a normal function without lambdas. The virtual machine already inlines small hot methods, and copying a long body to many places makes the program bigger. The compiler warns you in this case.

Inlining has limits. The body becomes part of the caller, so a public inline function cannot use private members of its class. If a library changes an inline function, programs that use it must be compiled again to get the change. An inline function cannot be recursive, and inline methods cannot be overridden.

### Non-local return, noinline and crossinline

Because the lambda is copied into the caller, a `return` in it leaves the caller. You saw this with `forEach`. Two words change how a lambda parameter is treated.

| Word | Meaning | When you need it |
|---|---|---|
| (none) | copied, plain `return` is allowed | the normal case |
| `noinline` | stays an object | to store the lambda or pass it to a normal function |
| `crossinline` | copied, but plain `return` is forbidden | the lambda is called inside another lambda or object |

```kotlin
inline fun onClick(
    crossinline action: () -> Unit,
    noinline onError: (Exception) -> Unit,
): Runnable {
    handlers.add(onError)
    return Runnable { action() }
}
```

`action` runs later, inside the `Runnable`. At that time the caller has already finished, so a `return` out of it would make no sense. `crossinline` makes the compiler reject it.

### reified: keep the type

Because of type erasure, a normal function cannot ask what `T` is. In an inline function the compiler knows the real type at each call, and it copies the code with that type filled in. You ask for this with `reified`.

```kotlin
inline fun <reified T> List<*>.firstOf(): T? {
    for (item in this) if (item is T) return item
    return null
}

inline fun <reified T : Enum<T>> parse(text: String): T? =
    enumValues<T>().find { it.name.equals(text, ignoreCase = true) }

enum class Size { SMALL, LARGE }

fun main() {
    val mixed = listOf(1, "tea", 2.5)
    println(mixed.firstOf<String>())
    println(mixed.firstOf<Boolean>())
    println(parse<Size>("large"))
    println(mixed.filterIsInstance<Number>())
}
```

Output:
```text
tea
null
LARGE
[1, 2.5]
```

`item is T` and `T::class` work only with `reified`. This is how a JSON library can offer `decode<User>(text)`, where Java needs `decode(text, User.class)`. Two limits remain. The function must be `inline`, so Java code cannot call it. And only the outer type is real: for `firstOf<List<String>>()` the program still sees only a `List`.

### Inline together with value classes

`inline` copies functions. A value class, which you know from an earlier lesson, avoids a wrapper object for data. Both remove the cost of an abstraction, and both are used all over the standard library.

### Measure before you optimize

A few habits matter more than inlining:

- Avoid boxed numbers in large data. Use `IntArray` or `LongArray`.
- Use sequences for long chains over large lists.
- Build long texts with `buildString`, not with `+` in a loop, because each `+` copies the text again.
- Look up in a set or map, not in a list.

Measure with a benchmark tool such as JMH. A simple loop with a clock misleads you, because the virtual machine makes code faster while it runs and may remove work whose result is not used.

### Exercise

Write `inline fun <reified T> countOf(items: List<Any?>): Int` that counts the items of type `T`. Then explain in one sentence why it cannot be a normal function. `countOf<Int>(listOf(1, "a", 2, null))` gives 2.

### Solution

```kotlin
inline fun <reified T> countOf(items: List<Any?>): Int =
    items.count { it is T }

fun main() {
    val items = listOf(1, "a", 2, null)
    println(countOf<Int>(items))
    println(countOf<String?>(items))
}
```

Output:
```text
2
2
```

A normal function is compiled once for all types, and `T` is erased in it, so `is T` has nothing to test against. The second call shows that the question mark counts too: null is a `String?`.

### Key points

- `inline` copies the function and its lambdas into the caller, so no lambda object is made.
- Use it for small functions with lambda parameters.
- `noinline` keeps a lambda as an object, and `crossinline` forbids a plain `return` in it.
- `reified` keeps the type argument, so `is T` and `T::class` work.

### Questions

Question: What does inline do, and when should you use it?
Answer: The compiler copies the function body and its lambda arguments to the call site. This avoids lambda objects and extra calls. Use it for small functions that take lambdas. For large bodies or functions without lambdas it mostly makes the code bigger.

Question: Why does reified need an inline function?
Answer: Type arguments are erased when a function is compiled once for all callers. An inline function is copied to each call, where the real type is known, so the compiler can put that type into the copy.

Question: What is the difference between noinline and crossinline?
Answer: A noinline lambda is not copied and stays an object, so you can store it or pass it on. A crossinline lambda is copied, but it may not contain a plain return, because it is called from another function or object where leaving the caller is impossible.

Question: Why can a public inline function not use a private property of its class?
Answer: Its body is copied into the calling code, which has no access to the private property. The compiler reports an error. You can expose an internal member with the annotation PublishedApi if you must.

## Lambdas with receiver and your own DSL
Some data has a tree shape: a page with sections, a build file, a menu. Code that builds it with many `add` calls hides the shape. In Kotlin you can design functions so that the code looks like the thing it builds. Such a small language inside Kotlin is called a **DSL**, a domain-specific language. The Gradle file from the first lesson is one.

### The main idea

A normal function type is `(Page) -> Unit`. A function type **with receiver** is `Page.() -> Unit`. In a lambda of this type, `this` is a `Page`, so you call its methods without a name before them. You have used this already in `apply` and `with`.

```kotlin
fun build(block: StringBuilder.() -> Unit): String {
    val builder = StringBuilder()
    builder.block()
    return builder.toString()
}

fun main() {
    val text = build {
        append("tea")
        append(", rice")
    }
    println(text)
}
```

Output:
```text
tea, rice
```

`builder.block()` runs the lambda with `builder` as the receiver. Nothing else is needed.

### A DSL in four steps

You want to describe a menu like this:

```kotlin
val card = menu("Lunch") {
    section("Soups") {
        dish("Tomato", 120)
    }
}
```

1. Write plain, read-only data classes for the result.
2. Write a **builder** class for each level, with a mutable list inside.
3. Give the builder functions that take a lambda with receiver for the next level.
4. Write one top-level function that starts everything and returns the result.

```kotlin
data class Dish(val name: String, val price: Int)
data class Section(val title: String, val dishes: List<Dish>)
data class Menu(val title: String, val sections: List<Section>)

@DslMarker
annotation class MenuDsl

@MenuDsl
class SectionBuilder(private val title: String) {
    private val dishes = mutableListOf<Dish>()

    fun dish(name: String, price: Int) {
        require(price >= 0) { "price of $name is negative" }
        dishes += Dish(name, price)
    }

    fun build() = Section(title, dishes.toList())
}

@MenuDsl
class MenuBuilder(private val title: String) {
    private val sections = mutableListOf<Section>()

    fun section(title: String, block: SectionBuilder.() -> Unit) {
        sections += SectionBuilder(title).apply(block).build()
    }

    fun build() = Menu(title, sections.toList())
}

fun menu(title: String, block: MenuBuilder.() -> Unit): Menu =
    MenuBuilder(title).apply(block).build()

fun main() {
    val extra = listOf("Lentil" to 110, "Corn" to 130)
    val card = menu("Lunch") {
        section("Soups") {
            dish("Tomato", 120)
            for ((name, price) in extra) dish(name, price)
        }
    }
    println(card.sections.first().dishes.map { it.name })
    println(card.sections.sumOf { s -> s.dishes.sumOf { it.price } })
}
```

Output:
```text
[Tomato, Lentil, Corn]
360
```

The block is normal Kotlin. That is why a `for` loop, an `if` and variables work inside it. This is the big advantage over a text format such as YAML. The compiler checks names and types, and the editor completes them.

### What DslMarker is for

Lambdas with receiver can be nested, and the inner block normally sees all outer receivers. Without protection, you could write `section(...)` inside the block of another section. It would compile, and it would add a section to the menu in a confusing place. An annotation marked with `@DslMarker` stops this. Inside a block, only the nearest receiver of that DSL can be used without a name. An outer one must be named: `this@menu.section(...)`.

### Helpful tools for DSLs

- **Operators and infix functions** can make a line read well: `"tea" costs 40`.
- **`operator fun String.invoke(...)`** or `unaryPlus` on `String` are used in some HTML builders, as in `+"text"`. Use them only if readers know the style.
- **Function types with receiver as properties** let a builder store a block and run it later.

### When a DSL is worth it

Write one when people build the same kind of nested thing in many places, such as test data, screens or routes. For a flat object with a few options, named arguments with default values are simpler. A DSL must be learned, documented and tested like any other interface.

### Exercise

Write `fun query(table: String, block: QueryBuilder.() -> Unit): String`. In the block, `select("id", "name")` sets the columns and `where("age > 18")` adds a condition. Conditions are joined with `AND`. Without a call of `select`, all columns are used.

### Solution

```kotlin
class QueryBuilder(private val table: String) {
    private var columns = listOf("*")
    private val conditions = mutableListOf<String>()

    fun select(vararg names: String) { columns = names.toList() }
    fun where(condition: String) { conditions += condition }

    fun build() = buildString {
        append("SELECT ${columns.joinToString()} FROM $table")
        if (conditions.isNotEmpty()) {
            append(conditions.joinToString(" AND ", prefix = " WHERE "))
        }
    }
}

fun query(table: String, block: QueryBuilder.() -> Unit): String =
    QueryBuilder(table).apply(block).build()

fun main() {
    println(query("users") {
        select("id", "name")
        where("age > 18")
        where("active = 1")
    })
    println(query("orders") { })
}
```

Output:
```text
SELECT id, name FROM users WHERE age > 18 AND active = 1
SELECT * FROM orders
```

A real query builder must never put user input into the text. It collects the values separately and passes them to the database as parameters.

### Key points

- In a lambda of type `X.() -> Unit`, `this` is an `X`.
- A builder collects changes in private mutable lists and returns read-only data.
- `@DslMarker` stops an inner block from using an outer receiver by accident.
- Blocks are normal code, so loops and conditions work, and the compiler checks everything.

### Questions

Question: What is a lambda with receiver?
Answer: It is a lambda whose type names a receiver, such as StringBuilder.() -> Unit. Inside it, this is that object, so its members can be called without a name. apply, with and builder functions are based on it.

Question: What problem does DslMarker solve?
Answer: In nested blocks, all outer receivers are visible, so a function of the outer level can be called in the inner block by mistake. With the marker annotation, only the nearest receiver can be used without a name, and the compiler reports the mistake.

Question: When would you not write a DSL?
Answer: When the data is flat or built in only one or two places. Named arguments with defaults are then easier to write, read and maintain. A DSL pays off for nested structures that many people build often.

## Java interop, how Kotlin compiles, and multiplatform
Kotlin was designed to live beside Java. You can move a large Java project to Kotlin one file at a time. To do it well, you need to know what each side sees.

### Calling Java from Kotlin

Most things simply work. Getters and setters look like properties: `person.getName()` becomes `person.name`. Collections are the same objects. A Java interface with one method accepts a lambda.

```kotlin
import java.util.TreeMap
import java.util.concurrent.Callable

fun main() {
    val scores = TreeMap<String, Int>(Comparator { a, b -> b.compareTo(a) })
    scores["a"] = 1
    scores["c"] = 3
    println(scores.firstEntry().value)

    val job = Callable { "done" }
    println(job.call())
    println(java.time.LocalDate.of(2026, 1, 31).plusMonths(1).dayOfMonth)
}
```

Output:
```text
3
done
28
```

Three things need care.

- **Null.** A value from Java has a **platform type**, shown as `String!` in messages. The compiler checks nothing. Annotations such as `@Nullable`, or the JSpecify annotations, tell Kotlin the truth. Without them, declare the type yourself at the border.
- **Checked exceptions.** Kotlin does not force you to catch them, so read what the Java method can throw.
- **Names.** A Java method called `in` or `when` must be written between backtick characters, because `in` and `when` are words of Kotlin.

### Calling Kotlin from Java

| Kotlin | What Java sees | Annotation to change it |
|---|---|---|
| `val name` | `getName()` | `@JvmField` makes a plain field |
| function in `Util.kt` | `UtilKt.function()` | `@file:JvmName("Util")` |
| default values | only the full version | `@JvmOverloads` makes shorter versions |
| companion function | `User.Companion.parse()` | `@JvmStatic` makes it static |
| extension function | static method with the receiver first | none needed |
| a function that throws | no checked exception | `@Throws(IOException::class)` |

```kotlin
@file:JvmName("Prices")

package com.example.shop

import java.io.IOException

@JvmOverloads
fun format(cents: Long, currency: String = "EUR") = "$cents $currency"

@Throws(IOException::class)
fun loadPrices(path: String): List<Long> = TODO("read the file")
```

Java can now write `Prices.format(250)`. `TODO` is a function of the standard library. It has the type `Nothing` and throws an error if it is called.

Kotlin's `List` and `MutableList` are both `java.util.List` for Java. So Java code can change a read-only Kotlin list, or fail with an exception if the object really cannot change. Give Java a copy when that matters.

### What the compiler makes

Knowing the translation helps you to judge cost and to read a stack trace.

- A property becomes a private field with a getter and maybe a setter.
- An object becomes a class with one static instance.
- A `when` over an enum or text becomes a fast jump. A `when` over types becomes a chain of checks.
- For public functions, a check of each non-null parameter is added. If Java passes null, it fails at once with a clear message.
- A `suspend` function gets one hidden extra parameter. You learn about it in the next chapter.

In IntelliJ IDEA, you can show the bytecode of a Kotlin file and decompile it to Java. That answers most questions about cost.

### Kotlin Multiplatform in short

**Kotlin Multiplatform** shares code between targets, for example Android, iOS and a server. Each target is compiled by its own part of the compiler. The code is split into source sets.

```text
shared/src/
  commonMain/kotlin    code for all targets
  androidMain/kotlin   code only for Android
  iosMain/kotlin       code only for iOS
  commonTest/kotlin    tests that run on all targets
```

Common code may use only the Kotlin standard library and libraries made for multiplatform, such as those for coroutines, JSON and HTTP. It cannot use `java.*`. When common code needs something from the platform, there are two ways: pass in an interface, or declare it with `expect` and give the real code with `actual`.

```kotlin
// commonMain
expect fun deviceName(): String

// androidMain
actual fun deviceName(): String = android.os.Build.MODEL

// iosMain
actual fun deviceName(): String = UIDevice.currentDevice.name
```

Teams usually share business rules, networking and storage first and keep the screens native. The screens can be shared too, with Compose Multiplatform. The gain is that a rule exists only once. The cost is a more complex build, and for iOS a layer that Swift code calls, where not every Kotlin feature looks natural. Prefer an interface over `expect` for services, because a test can then replace it.

### Exercise

A Java colleague must call `fun connect(host: String, port: Int = 443, retries: Int = 3)`, which stands in a companion object of the class `Client`. Write the class so that Java can call `Client.connect("example.com")` and `Client.connect("example.com", 80)`.

### Solution

```kotlin
class Client private constructor(val address: String, val retries: Int) {
    companion object {
        @JvmStatic
        @JvmOverloads
        fun connect(host: String, port: Int = 443, retries: Int = 3) =
            Client("$host:$port", retries)
    }
}
```

`@JvmStatic` removes the word `Companion` from the call. `@JvmOverloads` makes versions with one, two and three parameters. It drops parameters from the right, so Java cannot set `retries` and leave out `port`.

### Key points

- Java values have platform types, so give them a Kotlin type at the border.
- `@JvmStatic`, `@JvmOverloads`, `@JvmField` and `@Throws` make Kotlin pleasant to use from Java.
- To Java, a read-only Kotlin list is an ordinary list with methods that change it.
- Multiplatform shares common code and fills gaps with interfaces or with `expect` and `actual`.

### Questions

Question: What is a platform type?
Answer: It is the type of a value from Java that has no information about null, shown with an exclamation mark, as in String!. Kotlin lets you use it as nullable or not null, so a wrong guess fails at run time. Assign it to a variable with an explicit type to fix the decision in one place.

Question: Java code cannot leave out a parameter with a default value. Why, and what helps?
Answer: Java has no default values, so it sees only the version with all parameters. With JvmOverloads the compiler creates extra versions that leave out parameters from the right.

Question: What do expect and actual do?
Answer: In a multiplatform project, expect declares a function or class in common code without a body. Each target gives an actual version with the real code. The compiler checks that every target has one.

Question: Which code would you share first in a multiplatform app?
Answer: Business rules, data models, networking and storage logic, because they must behave the same everywhere and need little from the platform. Screens stay native at first or use a shared UI library if the team accepts it.
