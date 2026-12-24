---
title: In depth
level: advanced
---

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

### Key points

- Suspend only allows a function to pause at points that support it.

### Questions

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

### Key points

- Cancellation arrives as a CancellationException.

### Questions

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

### Key points

- The read-only List only gives values out, so every dog it returns is a valid animal.

### Questions

Question: Why can you pass a List of Dog where a List of Animal is expected, but not a MutableList?
Answer: The read-only List only gives values out, so every dog it returns is a valid animal. A MutableList also takes values in, and accepting it as a list of animals would let someone add a cat to a list of dogs.
