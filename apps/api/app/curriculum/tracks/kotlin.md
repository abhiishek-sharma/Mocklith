---
title: Kotlin
group: languages
summary: Write short, null safe code for Android and the server, and run work safely with coroutines.
aliases: Kotlin JVM, Kotlin Multiplatform, Kotlin/JVM
---

# Basic

## Fixed and changing variables
`val` names a value that you cannot assign again, and `var` names one that you can. Use `val` by default, because a reader then knows the name always means the same thing. The type is usually worked out for you, so `val count = 3` is an `Int`. The trap is thinking that `val` makes the object itself fixed. It fixes only the name. A mutable list in a `val` can still get new items. The type `List` offers no way to add items, but it can be a view of a list that someone else changes. Call `toList()` when you need your own copy.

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

Question: A list is stored in a val, yet its content changes. How is that possible?
Answer: A val stops you from assigning another object to the name, but it does not freeze the object. If the list is mutable, any code that holds it can add or remove items.

## Null safety in the type
In Kotlin the type says whether a value can be `null`. A `String` always holds text, and a `String?` may hold `null`. The compiler does not let you use a `String?` until you have dealt with the missing case. `?.` calls a method only if the value is there, and `?:` gives a fallback. After an `if (name != null)` check, the compiler treats a local value as not null. The operator `!!` says that you are sure, and it throws an exception when you are wrong, so keep it rare. One gap remains: values that come from Java code may be null without a warning, unless the Java code marks this.

```kotlin
fun greet(name: String?): String {
    if (name == null) return "Hello, guest"
    return "Hello, ${name.uppercase()}"
}

fun main() {
    val cities = mapOf("Asha" to "Pune")
    println(cities["Ben"]?.length ?: 0)
    println(greet("Asha"))
    println(greet(null))
}
```

Output:
```text
0
Hello, ASHA
Hello, guest
```

Question: Kotlin tracks null in its types. How can a null pointer exception still happen?
Answer: The operator !! throws one when the value is null. A null can also come from Java code, because the Kotlin compiler cannot check Java values that are not marked as nullable.

## Data classes hold values
A data class is made for storing data. From the properties in its main constructor, Kotlin creates `equals`, `hashCode`, `toString`, `copy` and support for taking the object apart into variables. Two objects with the same content are then equal, so they work well as keys in a map. `copy` makes a new object with a few changes, which lets you keep every property a `val`. There are two traps. Properties declared in the class body are not part of `equals`. And `copy` is shallow, so a mutable list inside is shared by both objects.

```kotlin
data class Order(val id: Int, val city: String) {
    var note: String = ""
}

fun main() {
    val first = Order(1, "Pune")
    val second = Order(1, "Pune")
    second.note = "call first"

    println(first == second)
    println(first.copy(city = "Delhi"))
    val (id, city) = first
    println("$id in $city")
}
```

Output:
```text
true
Order(id=1, city=Delhi)
1 in Pune
```

Question: Two data class objects have different notes but are equal. What explains this?
Answer: The generated equals uses only the properties in the main constructor. If note is declared in the class body, it is ignored, so objects that differ only there are equal.

# Intermediate

## Sealed types and when
A sealed interface or class has a fixed set of direct subtypes that the compiler knows. This suits a result that can be one of a few things, each with its own data. When you use `when` as an expression on a sealed type, the compiler checks that every case is covered. After the `is` check it also treats the value as that subtype. Leave out the `else` branch on purpose. If someone adds a new subtype later, the code then fails to compile until you handle it. With an `else`, the new case would slip through in silence.

```kotlin
sealed interface Payment
data class Paid(val amount: Int) : Payment
data class Failed(val reason: String) : Payment
data object Pending : Payment

fun describe(payment: Payment): String = when (payment) {
    is Paid -> "paid ${payment.amount}"
    is Failed -> "failed: ${payment.reason}"
    Pending -> "still waiting"
}

fun main() {
    println(describe(Paid(40)))
    println(describe(Failed("card expired")))
    println(describe(Pending))
}
```

Output:
```text
paid 40
failed: card expired
still waiting
```

Question: Why should you avoid an else branch in a when over a sealed type?
Answer: Without else, the compiler checks that every subtype is handled and reports an error when a new one is added. An else would accept the new case without telling you.

## Extension functions are chosen early
An extension function lets you call your own function as if it belonged to a class, even a class you cannot edit. It is only a neat way to write a normal function whose first argument is the object. It does not change the class and cannot see its private parts. The compiler picks the function from the declared type of the variable, not from the real object at run time, so extensions cannot be overridden like methods. If the class already has a member with the same name and parameters, the member wins. Use extensions for small helpers and members for behavior that subclasses must change.

```kotlin
open class Shape
class Circle : Shape()

fun Shape.label() = "shape"
fun Circle.label() = "circle"

fun String.initials() = split(" ").map { it.first() }.joinToString("")

fun main() {
    val shape: Shape = Circle()
    println(shape.label())
    println(Circle().label())
    println("Asha Rao".initials())
}
```

Output:
```text
shape
circle
AR
```

Question: A variable of type Shape holds a Circle. Which extension function runs, and why?
Answer: The one written for Shape. Extensions are chosen by the compiler from the declared type, unlike member methods, which are chosen from the real object while the program runs.

## Collections and sequences
Functions such as `map` and `filter` on a list run at once, and each one builds a new list. A chain of three steps over a big list makes two lists that you throw away. `asSequence()` makes the chain lazy. Items pass through all steps one at a time, and work stops as soon as the result is known. Nothing happens until a final call such as `first`, `sum` or `toList`. Sequences help with large inputs, long chains and early stops. For a short list, the normal functions are often faster because a sequence adds some cost for each item. Measure when it matters.

```kotlin
fun main() {
    var eager = 0
    val a = (1..100).map { eager++; it * it }.first { it > 50 }

    var lazy = 0
    val b = (1..100).asSequence().map { lazy++; it * it }.first { it > 50 }

    println("$a after $eager steps")
    println("$b after $lazy steps")
}
```

Output:
```text
64 after 100 steps
64 after 8 steps
```

Question: When does turning a list into a sequence save work?
Answer: When the input is large, the chain has several steps or you can stop early, because items go through one at a time and no lists are built in between. For small lists the extra cost per item can make it slower.

# Advanced

## How suspend functions pause
A `suspend` function can pause and continue later without holding a thread. The compiler turns it into a state machine. Each point where it may pause becomes a state, and the local variables are saved in an object called a continuation. When the result is ready, the function continues from the saved state. So thousands of waiting coroutines need only a few threads. The word `suspend` does not make slow code friendly. A blocking call inside still holds its thread, so move it with `withContext(Dispatchers.IO)`. The standard `sequence` builder uses the same mechanism, and it lets you watch a function pause and continue.

```kotlin
fun main() {
    val steps = sequence {
        println("start")
        yield("first")
        println("continue")
        yield("second")
    }.iterator()

    println(steps.next())
    println("the caller runs")
    println(steps.next())
}
```

Output:
```text
start
first
the caller runs
continue
second
```

Question: A suspend function makes a blocking database call on the main thread and the app freezes. Why does suspend not help?
Answer: Suspend only allows a function to pause at points that support it. A blocking call never pauses, so it holds the thread. Run it on a dispatcher meant for blocking work, for example with withContext(Dispatchers.IO).

## Structured concurrency and cancellation
In the kotlinx.coroutines library, every coroutine belongs to a scope. `coroutineScope` waits for all coroutines started inside it, and if one fails, it cancels the others and passes the error on. No work is forgotten in the background. Cancellation is cooperative. It is delivered as a `CancellationException` at points where the code can pause, so a long calculation should call `ensureActive()` now and then. The trap is `catch (e: Exception)` around a suspending call, because it also catches the cancellation and the coroutine carries on. Throw it again. When one failure must not cancel the rest, use `supervisorScope`.

```kotlin
suspend fun loadPage(id: Int): Page = coroutineScope {
    val user = async { api.user(id) }
    val orders = async { api.orders(id) }
    Page(user.await(), orders.await())
}

suspend fun loadOrNull(id: Int): Page? =
    try {
        loadPage(id)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }
```

Question: Why can catching every Exception in a coroutine break cancellation?
Answer: Cancellation arrives as a CancellationException. If you catch it and do nothing, the coroutine keeps running although its scope wants it to stop. Catch it first and throw it again, or catch only the errors you expect.

## Generics with in and out
A `Dog` is an `Animal`, but a `MutableList<Dog>` is not a `MutableList<Animal>`. If it were, someone could add a cat to your list of dogs. Kotlin lets a type state how it uses its parameter. `out T` means the type only gives out values of `T`, so a source of dogs can stand in for a source of animals. `in T` means it only takes values in, so the direction turns around: a printer for anything can serve as a printer for numbers. This is why the read-only `List` is declared with `out` and accepts subtypes. On the JVM the type argument is normally erased at run time, so you cannot test `is T` unless the function is `inline` and `T` is `reified`.

```kotlin
interface Source<out T> { fun next(): T }
interface Sink<in T> { fun accept(item: T) }

class Sevens : Source<Int> {
    override fun next() = 7
}

class Printer : Sink<Any> {
    override fun accept(item: Any) = println("got $item")
}

fun main() {
    val anything: Source<Any> = Sevens()
    val numbers: Sink<Int> = Printer()
    println(anything.next())
    numbers.accept(8)
}
```

Output:
```text
7
got 8
```

Question: Why can you pass a List of Dog where a List of Animal is expected, but not a MutableList?
Answer: The read-only List only gives values out, so every dog it returns is a valid animal. A MutableList also takes values in, and accepting it as a list of animals would let someone add a cat to a list of dogs.
