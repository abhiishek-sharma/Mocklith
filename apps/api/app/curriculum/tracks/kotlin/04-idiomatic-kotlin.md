---
title: Idiomatic Kotlin
level: intermediate
---

## Extension functions and operators
You often want a small helper for a class that you cannot change, such as `String` or a class from a library. In many languages you write a utility class and call `TextUtils.initials(name)`. In Kotlin you can write the helper as if it belonged to the class.

### Write an extension

```kotlin
fun String.initials(): String =
    split(" ").mapNotNull { it.firstOrNull() }.joinToString("")

val String.isShout: Boolean
    get() = isNotEmpty() && all { it.isUpperCase() }

fun String?.orDash(): String = if (this.isNullOrBlank()) "-" else this

fun main() {
    println("Asha Rao".initials())
    println("HELP".isShout)
    val city: String? = null
    println(city.orDash())
}
```

Output:
```text
AR
true
-
```

The type before the dot is the **receiver type**. Inside the function, `this` is the object before the dot, and you can leave `this` out when you call its methods. An extension property needs a getter, because it has no place to store a value. The receiver type may also be nullable, as in the third function. Then you can call it on null without `?.`, and the function handles null itself.

### An extension is a normal function

The class does not change. On the JVM, the compiler makes a static method whose first parameter is the receiver. Three rules follow from this.

1. An extension cannot see private or protected members.
2. If the class has a member with the same name and parameters, the member wins.
3. The compiler picks the extension from the **declared** type of the variable, not from the real object.

```kotlin
open class Shape { open fun name() = "shape" }
class Circle : Shape() { override fun name() = "circle" }

fun Shape.label() = "any shape"
fun Circle.label() = "round shape"

fun main() {
    val shape: Shape = Circle()
    println(shape.name())
    println(shape.label())
    println(Circle().label())
}
```

Output:
```text
circle
any shape
round shape
```

The method `name` is chosen from the real object while the program runs. The extension `label` is chosen by the compiler, and it sees only `Shape`. So extensions cannot be overridden. If subclasses must behave differently, use a member.

An extension from another package must be imported by name. This keeps helpers from filling every file. An extension can also be declared inside a class. It is then only usable there, and it sees both objects.

### When to use one

Good uses are small helpers for types that you do not own, conversions such as `OrderEntity.toOrder()`, and helpers that only one file needs, marked `private`. Do not put the main behavior of your own class into extensions. Readers look for it inside the class. Be careful with very common receiver types such as `Any`, because the function then appears after every dot.

### Operators

In Kotlin, an operator is a call of a function with a fixed name. `a + b` calls `a.plus(b)`. If you mark a function with that name as `operator`, your type can use the sign.

| You write | It calls |
|---|---|
| `a + b`, `a - b`, `a * b` | `plus`, `minus`, `times` |
| `-a`, `!a`, `a++` | `unaryMinus`, `not`, `inc` |
| `a == b` | `equals` (safe for null) |
| `a < b` | `compareTo`, then compared with 0 |
| `a[i]`, `a[i] = b` | `get`, `set` |
| `x in a` | `a.contains(x)` |
| `a..b` | `rangeTo` |
| `a()` | `invoke` |
| `for (x in a)` | `iterator` |

```kotlin
data class Money(val cents: Long) : Comparable<Money> {
    operator fun plus(other: Money) = Money(cents + other.cents)
    operator fun times(count: Int) = Money(cents * count)
    override fun compareTo(other: Money) = cents.compareTo(other.cents)
    override fun toString() =
        "${cents / 100}.${(cents % 100).toString().padStart(2, '0')}"
}

class Cart(private val lines: Map<String, Money>) {
    operator fun get(name: String) = lines[name]
    operator fun contains(name: String) = name in lines
}

fun main() {
    val tea = Money(250)
    val total = tea * 3 + Money(5)
    println(total)
    println(total > tea)
    val cart = Cart(mapOf("tea" to tea))
    println("tea" in cart)
    println(cart["tea"])
}
```

Output:
```text
7.55
true
true
2.50
```

`total += tea` works too. For a `var`, it becomes `total = total + tea`. If a type has `plusAssign`, as a mutable list has, that is called and the object changes in place. With a mutable list in a `var`, both are possible, and the compiler reports an error. Use `val` for mutable collections.

Define an operator only when its meaning is clear without reading the code. Adding two amounts of money is clear. Adding a user to a report is not.

### infix functions

A member or extension with one parameter can be marked `infix`. Then you may leave out the dot and the brackets. `1 to "a"` is such a call, and so are `until` and `downTo`.

### Exercise

Write an extension `fun List<Int>.median(): Double?`. It returns null for an empty list, the middle value for an odd size and the mean of the two middle values for an even size. The list itself must not change. `listOf(5, 1, 3)` gives `3.0` and `listOf(4, 1)` gives `2.5`.

### Solution

```kotlin
fun List<Int>.median(): Double? {
    if (isEmpty()) return null
    val sorted = sorted()
    val middle = size / 2
    return if (size % 2 == 1) sorted[middle].toDouble()
    else (sorted[middle - 1] + sorted[middle]) / 2.0
}

fun main() {
    println(listOf(5, 1, 3).median())
    println(listOf(4, 1).median())
    println(emptyList<Int>().median())
}
```

Output:
```text
3.0
2.5
null
```

`sorted()` returns a new list, so the receiver keeps its order. Dividing by `2.0` avoids whole number division.

### Key points

- An extension is a static function with a receiver, and it does not change the class.
- It is chosen from the declared type at compile time and cannot be overridden.
- A member with the same signature always wins.
- Operators are functions with fixed names, marked `operator`.

### Questions

Question: A variable of type Shape holds a Circle. Which extension function runs, and why?
Answer: The one written for Shape. Extensions are chosen by the compiler from the declared type, unlike member methods, which are chosen from the real object while the program runs.

Question: What happens if you write an extension with the same name and parameters as a member?
Answer: The member is called, and the compiler warns that the extension is shadowed. So an extension can never replace the behavior of a class.

Question: Can an extension function be called on null?
Answer: Yes, if its receiver type is nullable, such as String?. Inside, this may be null and must be checked. isNullOrBlank from the standard library works this way.

Question: What does a += b do for a var that holds a read-only list, and for a val that holds a mutable list?
Answer: For the read-only list, it builds a new list with plus and assigns it to the var. For the mutable list, it calls plusAssign and changes the same object, so everyone who holds the list sees the change.

## Scope functions: let, run, with, apply and also
Often you want to do a few things with one object and need no lasting name for it. Kotlin has five small functions for this. They look alike, and many interviews ask about the difference.

### Two questions tell them apart

Each function takes a block and runs it at once. Ask: how is the object called inside the block, and what does the whole call give back?

| Function | Object in the block | Result | Typical use |
|---|---|---|---|
| `let` | `it` | last expression | work with a value that may be null |
| `run` | `this` | last expression | set up an object and calculate a result |
| `with(x)` | `this` | last expression | several calls on one object |
| `apply` | `this` | the object | configure a new object |
| `also` | `it` | the object | an extra step, such as a log line |

Inside a block with `this`, you call methods without a name before them. Such a block is a **lambda with receiver**.

### apply and also give back the object

```kotlin
class Request {
    var url = ""
    var retries = 0
    val headers = mutableMapOf<String, String>()
}

fun main() {
    val request = Request().apply {
        url = "https://example.com/orders"
        retries = 2
        headers["Accept"] = "application/json"
    }
    println("${request.url} ${request.retries} ${request.headers}")

    val numbers = mutableListOf(3, 1, 2)
        .also { println("before: $it") }
        .apply { sort() }
    println(numbers)
}
```

Output:
```text
https://example.com/orders 2 {Accept=application/json}
before: [3, 1, 2]
[1, 2, 3]
```

`apply` suits objects that are set up through properties, which is common with Java classes. `also` adds a side step to a chain without changing the value that flows through it.

### let, run and with give back the result of the block

```kotlin
data class User(val name: String, val email: String?)

fun domainOf(user: User?): String =
    user?.email?.let { it.substringAfter('@') } ?: "no address"

fun main() {
    println(domainOf(User("Asha", "asha@example.com")))
    println(domainOf(User("Ben", null)))

    val text = with(StringBuilder()) {
        append("a")
        append("b")
        toString()
    }
    println(text)

    val size = listOf(1, 2, 3).run { first() + last() }
    println(size)
}
```

Output:
```text
example.com
no address
ab
4
```

`value?.let { ... }` is the most common of all. The block runs only if the value is not null, and `it` then has the type without the question mark. It also solves the smart cast problem with a `var` property, because `it` cannot change.

There is also `run { ... }` without an object. It only groups several statements where one expression is needed.

### A trap with let and the Elvis operator

```kotlin
fun save(name: String): String? = null

fun main() {
    val name: String? = "Asha"
    name?.let { save(it) } ?: println("no name given")
}
```

Output:
```text
no name given
```

The name was there. But `save` returned null, so the whole left side is null and the right side runs as well. `let` with `?:` is not a replacement for `if` and `else`. When both sides do real work, write a normal `if (name != null) { ... } else { ... }`.

### takeIf and takeUnless

`x.takeIf { condition }` gives `x` if the condition holds and null if not. It joins well with safe calls: `text.trim().takeIf { it.isNotEmpty() } ?: "unnamed"`.

### Keep it readable

- Do not nest scope functions. With two levels of `this`, nobody knows which object a call belongs to. Give the object a name.
- Do not use `let` for a value that cannot be null, if a plain `val` says the same.
- In long blocks, name the parameter: `user?.let { found -> ... }`.
- In `apply`, check that a name really belongs to the object. A misspelled name can refer to a property of the class around it.

Scope functions are inline, so they create no object for the lambda. The choice among them is about clear code and not about speed.

### Exercise

Rewrite this code as one expression without a temporary name. The result must stay the same.

```kotlin
fun buildLine(price: Int?): String {
    val builder = StringBuilder()
    builder.append("price: ")
    if (price != null) builder.append(price * 2) else builder.append("none")
    return builder.toString()
}
```

### Solution

```kotlin
fun buildLine(price: Int?): String = buildString {
    append("price: ")
    append(price?.let { it * 2 } ?: "none")
}

fun main() {
    println(buildLine(20))
    println(buildLine(null))
}
```

Output:
```text
price: 40
price: none
```

`buildString` works like `run` on a new `StringBuilder` and returns the text. Here `let` with `?:` is safe, because `it * 2` is never null.

### Key points

- `let`, `run` and `with` return the result of the block, and `apply` and `also` return the object.
- `let` and `also` call the object `it`, and the others use `this`.
- `?.let { }` runs a block only for a value that is not null.
- `x?.let { a() } ?: b()` also runs `b` when `a` returns null.

### Questions

Question: What is the difference between apply and also?
Answer: Both return the object itself. In apply the object is this, so it reads well for setting properties. In also it is it, which fits side steps such as logging, where you want to see clearly that the object is only used.

Question: When do you use let?
Answer: Mostly with a safe call, to run code only when a value is not null and to have it as a non-null value in the block. It is also used to transform a value inside a chain. It returns the last expression of the block.

Question: Why is value?.let { save(it) } ?: showError() risky?
Answer: The part after the Elvis operator runs whenever the left side is null. That is also the case when value exists but save returns null. Use if and else when the two paths must exclude each other.

Question: Do scope functions make a program slower?
Answer: No. They are inline functions, so the compiler copies the block into the caller and creates no lambda object. The real cost is readability when they are nested.

## Delegation of classes and properties
Sometimes an object should behave like another one, with a small difference. Sometimes many properties need the same extra behavior, such as being calculated only once. Kotlin has the keyword `by` for both. It means: another object does this work.

### Class delegation

Think of a list that also counts how many items were ever added. Inheriting from a list class ties you to its inner details. Wrapping a list means writing a dozen methods that only pass on the call. `by` writes them for you.

```kotlin
class CountingList<T>(
    private val inner: MutableList<T> = mutableListOf(),
) : MutableList<T> by inner {
    var added = 0
        private set

    override fun add(element: T): Boolean {
        added++
        return inner.add(element)
    }

    override fun addAll(elements: Collection<T>): Boolean {
        added += elements.size
        return inner.addAll(elements)
    }
}

fun main() {
    val list = CountingList<String>()
    list.add("a")
    list.addAll(listOf("b", "c"))
    list.remove("a")
    println("size=${list.size} added=${list.added}")
}
```

Output:
```text
size=2 added=3
```

`size`, `remove` and the other methods work, though you did not write them. The compiler made them, and each one calls `inner`.

Two rules explain most surprises. First, only the members of the **interface** `MutableList` are passed on. `toString` belongs to `Any`, so `println(list)` would show the default text with the class name. Add `override fun toString() = inner.toString()` if you want the text of the inner list.

Second, the inner object does not know about your class. If its `addAll` calls its own `add`, your `add` is not used. That is why both are overridden here. With inheritance, the count could be doubled, because the parent's `addAll` might call your `add`. Delegation avoids this.

### lazy: calculate once, on first use

A property can delegate too. Reads and writes then go to the delegate object.

```kotlin
class Catalog(private val lines: List<String>) {
    val index: Map<String, Int> by lazy {
        println("building")
        lines.withIndex().associate { (i, line) -> line to i }
    }
}

fun main() {
    val catalog = Catalog(listOf("tea", "rice"))
    println("created")
    println(catalog.index["rice"])
    println(catalog.index["tea"])
}
```

Output:
```text
created
building
1
0
```

The block runs at the first read, and its result is kept. By default a lock makes sure that only one thread runs it. If only one thread ever uses the property, `lazy(LazyThreadSafetyMode.NONE)` saves that lock. If the block throws, nothing is stored and the next read tries again. `lazy` works only with `val`.

| Wish | Use |
|---|---|
| calculate once on first read, `val` | `by lazy { }` |
| set later by a framework, `var`, not null | `lateinit var` |
| calculate again on each read | a getter |

### observable, vetoable and maps

`Delegates.observable` calls a block after each change. `Delegates.vetoable` calls it before the change and keeps the old value if the block returns false. A map can be a delegate as well. The name of the property is then the key.

```kotlin
import kotlin.properties.Delegates

class Settings(data: Map<String, Any?>) {
    val theme: String by data
    val size: Int by data

    var volume: Int by Delegates.vetoable(5) { _, _, new -> new in 0..10 }
    var name: String by Delegates.observable("none") { _, old, new ->
        println("$old -> $new")
    }
}

fun main() {
    val settings = Settings(mapOf("theme" to "dark", "size" to 14))
    println("${settings.theme} ${settings.size}")
    settings.volume = 50
    println(settings.volume)
    settings.name = "Asha"
}
```

Output:
```text
dark 14
5
none -> Asha
```

An underscore stands for a parameter that you do not use.

### Write your own delegate

A delegate is any object with an `operator fun getValue`, and `setValue` for a `var`. The second parameter describes the property, so you know its name. The interface `ReadWriteProperty` helps you to get the types right.

```kotlin
import kotlin.properties.ReadWriteProperty
import kotlin.reflect.KProperty

class Trimmed(private var value: String = "") :
    ReadWriteProperty<Any?, String> {

    override fun getValue(thisRef: Any?, property: KProperty<*>) = value

    override fun setValue(
        thisRef: Any?, property: KProperty<*>, value: String,
    ) {
        require(value.isNotBlank()) { "${property.name} is blank" }
        this.value = value.trim()
    }
}

class Form {
    var city: String by Trimmed()
}

fun main() {
    val form = Form()
    form.city = "  Pune "
    println("[${form.city}]")
    println(runCatching { form.city = " " }.exceptionOrNull()?.message)
}
```

Output:
```text
[Pune]
city is blank
```

The compiler stores the delegate in a hidden field and turns each read into a call of `getValue`. Android libraries use this a lot, for example in `var count by remember { mutableStateOf(0) }`.

### Exercise

An interface `Store` has `fun get(key: String): String?` and `fun keys(): Set<String>`. Write a class `CachedStore` that delegates to another `Store`, but asks it only once for each key that has a value. Show that two calls for the same key read once.

### Solution

```kotlin
interface Store {
    fun get(key: String): String?
    fun keys(): Set<String>
}

class SlowStore : Store {
    override fun get(key: String): String? {
        println("reading $key")
        return if (key == "a") "apple" else null
    }
    override fun keys() = setOf("a")
}

class CachedStore(private val inner: Store) : Store by inner {
    private val cache = mutableMapOf<String, String>()

    override fun get(key: String): String? =
        cache[key] ?: inner.get(key)?.also { cache[key] = it }
}

fun main() {
    val store = CachedStore(SlowStore())
    store.get("a")
    println(store.get("a"))
    println(store.keys())
}
```

Output:
```text
reading a
apple
[a]
```

`keys` is passed on by the compiler. Only `get` needed code.

### Key points

- `class A(x: I) : I by x` passes all members of the interface to `x`, except those you override.
- The inner object never calls your overrides, and `toString` or `equals` are not delegated.
- `by lazy` runs its block once, on the first read, and is thread safe by default.
- A property delegate is an object with `getValue`, and `setValue` for a `var`.

### Questions

Question: How is class delegation different from inheritance?
Answer: The class implements an interface and the compiler forwards the calls to another object. There is no tie to the inner details of a parent class, and the inner object can be chosen while the program runs. But the inner object does not call your overridden methods, as a parent class would.

Question: What is the difference between lateinit and by lazy?
Answer: lateinit is for a var that someone else sets later, and reading it too early throws. by lazy is for a val that calculates its own value on the first read and keeps it. lazy also works with types such as Int, and by default it is safe with several threads.

Question: What does the compiler do with var name by SomeDelegate()?
Answer: It stores the delegate in a hidden field. Each read becomes a call of getValue and each assignment a call of setValue, with the owner object and a description of the property as arguments.

Question: What happens if the block of a lazy property throws an exception?
Answer: The exception reaches the code that read the property, and no value is stored. The next read runs the block again.

## Exceptions, Result and closing resources
Files are missing, input is wrong and networks fail. A good program decides for each failure who should deal with it. Kotlin has exceptions as Java does, but it uses them a little differently.

### Throw and catch

`throw` stops the present work and looks for a `catch` that fits, first in this function and then in its callers. `finally` runs in every case.

```kotlin
fun readPort(text: String): Int {
    val port = try {
        text.trim().toInt()
    } catch (e: NumberFormatException) {
        8080
    }
    require(port in 1..65535) { "port $port is out of range" }
    return port
}

fun main() {
    println(readPort(" 90 "))
    println(readPort("abc"))
    try {
        readPort("70000")
    } catch (e: IllegalArgumentException) {
        println("Error: ${e.message}")
    } finally {
        println("checked")
    }
}
```

Output:
```text
90
8080
Error: port 70000 is out of range
checked
```

`try` is an expression. Its value is the last expression of the block that ended normally. The value of `finally` is ignored. The order of the `catch` blocks matters: the first one that fits is used, so put special types before general ones.

Kotlin has **no checked exceptions**. The compiler never forces you to catch something. Document what a function can throw, for example with `@throws` in its KDoc.

### Check early

| Function | Throws | Use it for |
|---|---|---|
| `require(ok) { "..." }` | `IllegalArgumentException` | wrong arguments from the caller |
| `check(ok) { "..." }` | `IllegalStateException` | the object is in the wrong state |
| `requireNotNull(x) { "..." }` | `IllegalArgumentException` | a missing argument, returns `x` as not null |
| `error("...")` | `IllegalStateException` | a place that should never be reached |

The message block runs only when the check fails, so it can be expensive. After `require(name != null)`, the compiler even smart casts `name`.

### Your own exception

```kotlin
class StockException(val item: String, cause: Throwable? = null) :
    Exception("not enough of $item", cause)
```

When you catch a low-level error and throw a better one, pass the old one as `cause`. The log then shows both. An empty `catch` block hides the reason for bugs that you will look for later.

### Expected failures belong in the result

An exception is right for something that the direct caller cannot deal with. A wrong password or an empty search result is normal. Put it into the return type, so that the caller cannot overlook it. The usual ways are a nullable type when there is only one reason, and a sealed type when the reasons matter.

```kotlin
sealed interface Parsed
data class Ok(val amount: Int) : Parsed
data class Bad(val reason: String) : Parsed

fun parseAmount(text: String): Parsed {
    val number = text.toIntOrNull() ?: return Bad("not a number")
    return if (number > 0) Ok(number) else Bad("must be positive")
}

fun main() {
    println(listOf("12", "x", "-3").map(::parseAmount))
}
```

Output:
```text
[Ok(amount=12), Bad(reason=not a number), Bad(reason=must be positive)]
```

### runCatching and Result

`runCatching { ... }` runs a block and gives a `Result`, which holds either the value or the exception. You can then use `getOrElse`, `getOrNull`, `map`, `onFailure` and `fold`.

```kotlin
fun main() {
    val good = runCatching { "42".toInt() }
    val bad = runCatching { "4x".toInt() }
    println(good.map { it * 2 }.getOrNull())
    println(bad.getOrElse { -1 })
    println(bad.isFailure)
}
```

Output:
```text
84
-1
true
```

`runCatching` catches every `Throwable`. That includes programming mistakes, an `OutOfMemoryError` and, in coroutines, the exception that signals cancellation. So do not put it around large blocks or around suspending code. A `try` with a precise type is usually better.

### Closing what you open

Files, sockets and database connections must be closed, also when something fails. Any `Closeable` or `AutoCloseable` has the function `use`. It runs a block and closes the resource at the end, in every case.

```kotlin
class Printer(private val name: String) : AutoCloseable {
    fun print(text: String) {
        check(text.isNotEmpty()) { "nothing to print" }
        println("$name: $text")
    }
    override fun close() = println("$name closed")
}

fun main() {
    val result = runCatching {
        Printer("P1").use { printer ->
            printer.print("page 1")
            printer.print("")
        }
    }
    println(result.exceptionOrNull()?.message)
}
```

Output:
```text
P1: page 1
P1 closed
nothing to print
```

If the block and `close` both throw, you get the exception of the block, and the one from `close` is attached to it as **suppressed**. For small files, `File("a.txt").readText()` closes by itself.

### Exercise

Write `fun total(lines: List<String>): Int`. Each line looks like `tea=40`. Add up the numbers. For a bad line, throw an `IllegalArgumentException` with the message `line 2: price` that names the line, counted from 1. Test it with `tea=40` and `price`.

### Solution

```kotlin
fun total(lines: List<String>): Int =
    lines.withIndex().sumOf { (index, line) ->
        line.substringAfter('=', "").toIntOrNull()
            ?: throw IllegalArgumentException("line ${index + 1}: $line")
    }

fun main() {
    println(total(listOf("tea=40", "rice=2")))
    try {
        total(listOf("tea=40", "price"))
    } catch (e: IllegalArgumentException) {
        println(e.message)
    }
}
```

Output:
```text
42
line 2: price
```

The message says where the problem is. That saves the reader of a log a lot of time.

### Key points

- `try` is an expression, and Kotlin has no checked exceptions.
- `require` checks arguments, and `check` checks state.
- Return null or a sealed type for failures that the caller should expect.
- `runCatching` catches everything, so avoid it around suspending code.
- `use` closes a resource in every case.

### Questions

Question: Kotlin has no checked exceptions. What does that change for you?
Answer: The compiler does not tell you which calls can fail, so you must read the documentation and test. In return, lambdas and interfaces stay simple. Failures that callers should expect are better put in the return type.

Question: What is the difference between require and check?
Answer: require is for the arguments of a function and throws IllegalArgumentException, so the caller made the mistake. check is for the state of the object and throws IllegalStateException, for example when a method is called before the object was opened.

Question: Why can runCatching be harmful in a coroutine?
Answer: It catches every Throwable, also the CancellationException that tells a coroutine to stop. The coroutine then goes on although it was cancelled. Catch precise types, or throw the cancellation again.

Question: What does use do if both the block and close throw?
Answer: The caller gets the exception from the block, because it is the real cause. The exception from close is added to it as a suppressed exception, so it is not lost.
