---
title: Interview preparation
level: advanced
---

## Core Kotlin questions and tricky snippets
Kotlin interviews for Android and server jobs follow a pattern. First come short questions about null, classes and collections. Then you read a small program and say what it prints. Then coroutines, and often a short design task. This lesson gathers the points where candidates slip.

### How to answer a concept question

Give the answer in one sentence. Then give the reason, and then one case where it matters. For "What is a sealed class?", a strong answer is: "A type whose direct subtypes are all known to the compiler. So a `when` over it is checked for missing cases. I use it for screen states, because adding a state then shows me every place to update."

### Words that are often mixed up

| Pair | The difference |
|---|---|
| `val` and `const val` | set once at run time, and known at compile time |
| `==` and `===` | equal content, and the same object |
| `List` and `MutableList` | a read-only view, and one with changes |
| `Unit`, `Nothing`, `Any` | no useful result, never returns, the root type |
| `lateinit` and `lazy` | set from outside later, and calculated on first read |
| `object`, `companion object`, `data object` | singleton, singleton of a class, singleton with a good `toString` |
| `open`, `abstract`, `sealed` | may be extended, must be extended, extended only by known types |
| `launch` and `async` | no result, and a result to wait for |
| `throw` and `return` in `?:` | both have the type `Nothing` |

### Snippet 1: order of initialization

```kotlin
class Greeter(name: String) {
    val first = "A".also { print("first ") }

    init { print("init:$name ") }

    val second = "B".also { print("second ") }

    constructor() : this("guest") { print("secondary ") }
}

fun main() {
    Greeter()
    println()
}
```

Output:
```text
first init:guest second secondary 
```

Properties and `init` blocks run in the order of the text. The body of the secondary constructor comes last, because it first has to call the primary one.

### Snippet 2: a shared list and a copy

```kotlin
data class Team(val name: String, val members: MutableList<String>)

fun main() {
    val red = Team("red", mutableListOf("Ann"))
    val blue = red.copy(name = "blue")
    blue.members.add("Ben")
    println(red.members)
    println(red.members === blue.members)
}
```

Output:
```text
[Ann, Ben]
true
```

`copy` is shallow. Explain the repair too: use a `List`, and write `red.copy(members = red.members + "Ben")`.

### Snippet 3: boxed numbers

```kotlin
fun main() {
    val a: Int? = 1000
    val b: Int? = 1000
    println(a == b)

    val lambdas = (1..3).map { n -> { n * 10 } }
    println(lambdas.map { it() })

    val text: String? = null
    println(text.toString().length)
    println(text + "x")
}
```

Output:
```text
true
[10, 20, 30]
4
nullx
```

`Int?` is stored as an object on the JVM. So `a === b` could be false for 1000 and true for small numbers, because small ones are reused. Never compare numbers with `===`. The last lines show that `toString` and `+` accept null and turn it into the word "null". This is a frequent reason for "null" on a screen.

### Snippet 4: finally and return

```kotlin
fun value(): Int {
    try {
        return 1
    } finally {
        println("cleaning")
    }
}

fun main() {
    println(value())
    val list = listOf(1, 2, 3)
    println(list.map { if (it > 1) it }.size)
    println(list.fold("") { acc, n -> "$n$acc" })
}
```

Output:
```text
cleaning
1
3
321
```

`finally` runs before the function gives its value back. In the second call, `if` without `else` gives `Unit` for the first item, so the size stays 3. Say `filter` if you want fewer items.

### Coding tasks

Say your plan, write readable code, then name time and memory. Interviewers like to see the standard library, but be ready to explain what it does. A typical task: find the first letter that occurs only once.

```kotlin
fun firstUnique(text: String): Char? {
    val counts = text.groupingBy { it }.eachCount()
    return text.firstOrNull { counts[it] == 1 }
}

fun main() {
    println(firstUnique("level up"))
    println(firstUnique("aabb"))
}
```

Output:
```text
v
null
```

It walks over the text twice, so the time is O(n). The map holds one entry per different letter.

### Exercise

What does this print, and why? Answer before you read on.

```kotlin
open class A { open val size = 1; init { print("$size ") } }
class B : A() { override val size = 2 }
fun main() { print(B().size) }
```

### Solution

It prints `0 2`. The constructor of `A` runs first and reads `size`. The property is overridden, so the getter of `B` runs, but the field of `B` is not set yet. On the JVM, an unset `Int` field is 0. After the construction it is 2. The lesson is not to read open members while a parent is built.

### Key points

- Answer first, then the reason, then a case from practice.
- Initializers run in the order of the text, parents before children.
- `copy` shares inner objects.
- `if` without `else` in a lambda gives `Unit`, and a null in a text becomes "null".

### Questions

Question: What does Kotlin offer that makes it safer than Java?
Answer: Null is part of the type, so most missing checks are found by the compiler. Classes are final and collections read-only unless you say otherwise. A when over a sealed type must cover all cases. Smart casts remove many unsafe casts.

Question: Is Kotlin slower than Java?
Answer: Both compile to the same bytecode format, so normal code is about equally fast. Watch for costs that are easy to hide: boxed numbers in nullable types and lists, lambdas in functions that are not inline, and long chains that build a list at each step.

Question: What is the difference between a sealed class and a sealed interface?
Answer: A sealed class can hold shared state and has a constructor, but a subtype can extend only one class. A sealed interface has no state, and a type can belong to several. Use the interface unless the cases share stored data.

Question: What does an if without else return when it is the last expression of a lambda?
Answer: It gives Unit when the condition is false, so map produces a list with Unit in it. The compiler does not stop you if the type is inferred as Any. Use mapNotNull or filter to drop items.

## Scenario questions about Kotlin code
Senior interviews describe a situation and watch how you think. A good answer has four steps: ask what is missing, name the likely cause, say how you would check it, and give the repair with its cost. Here are six typical cases with full answers.

### Case 1: a crash in code without question marks

**Situation.** An app crashes with a `NullPointerException` in Kotlin code. No type has a question mark, and there is no `!!`.

**Answer.** The value most likely comes from outside Kotlin's checks. I read the stack trace to find the line. The usual sources are a Java method without annotations, a JSON library that uses reflection and leaves a missing field null, and an open property that is read while the parent class is built. I print or debug the value at the border. As a repair, I declare the type there as nullable and decide on a default or an error. For JSON, I use a library that knows Kotlin types, so a missing field fails with a clear message at the border.

### Case 2: ten requests that take ten seconds

**Situation.** A function calls a suspend function for ten ids in a loop. Each call takes one second.

```kotlin
suspend fun loadAll(ids: List<Int>): List<Item> =
    ids.map { api.item(it) }
```

**Answer.** Suspending is not parallel, so the calls run one after the other. I start them with `async` in a `coroutineScope` and use `awaitAll`. The time drops to about one second. Then I think about the server: a thousand calls at once may be refused. A `Semaphore` limits them.

```kotlin
suspend fun loadAll(ids: List<Int>): List<Item> = coroutineScope {
    val limit = Semaphore(5)
    ids.map { id ->
        async { limit.withPermit { api.item(id) } }
    }.awaitAll()
}
```

I also ask what should happen when one call fails. Here all others are cancelled. If parts are useful alone, I use `supervisorScope` and turn each failure into a value. And I ask if the server has one call for many ids, which is better than any of this.

### Case 3: a memory leak

**Situation.** Memory grows each time a user opens and closes a screen.

**Answer.** Something that lives long holds the closed screen. In Kotlin code I look for a lambda that was registered as a listener and never removed, because it keeps everything it uses. I look for a singleton `object` with a list of callbacks, for a coroutine in `GlobalScope`, and for an `inner` class. A heap dump shows the chain of references from the root to the screen. The repair is to remove the listener when the screen closes, or to start the work in a scope that is cancelled then.

### Case 4: a wrong total under load

**Situation.** A server counts requests with `count++` in a coroutine. In tests the number is right. In production it is too low.

**Answer.** `count++` reads, adds and writes. Two threads can read the same value, and one update gets lost. I can show it with a test that starts 100 coroutines on `Dispatchers.Default` with 1000 steps each. For a single number, `AtomicInteger` is the right tool. For several values that must change together, I use a `Mutex`, or an immutable state in a `MutableStateFlow` with `update`. `@Volatile` does not help, because it makes reads fresh but does not join the three steps.

### Case 5: the design of an API client

**Situation.** "Design the result type for calls to our server."

**Answer.** First I ask who reacts to which failure. The screen needs to know: no connection, not signed in, or something else. So I use a sealed type.

```kotlin
sealed interface ApiResult<out T> {
    data class Success<T>(val value: T) : ApiResult<T>
    sealed interface Failure : ApiResult<Nothing>
    data object Offline : Failure
    data object SignedOut : Failure
    data class ServerError(val code: Int) : Failure
}

inline fun <T, R> ApiResult<T>.map(change: (T) -> R): ApiResult<R> =
    when (this) {
        is ApiResult.Success -> ApiResult.Success(change(value))
        is ApiResult.Failure -> this
    }
```

`out T` and `Nothing` let one `Offline` object fit every `ApiResult`. One function in the client turns exceptions into these values, and it lets a `CancellationException` pass. Bugs such as a wrong cast stay exceptions, because hiding them helps nobody.

### Case 6: moving a Java service to Kotlin

**Situation.** A team wants to move 200,000 lines of Java to Kotlin.

**Answer.** I would not rewrite everything at once. Both languages compile together, so new code starts in Kotlin, and old files move when someone changes them anyway. Tests come first, and small data classes are an easy start. The converter in the editor gives a first version. I then remove `!!`, turn `var` into `val`, and replace utility classes with top-level functions. In the Java code that stays, I add annotations for null, so Kotlin gets correct types. Where Java calls Kotlin, I check default values and exceptions, and add `@JvmOverloads`, `@JvmStatic` and `@Throws`. I name the costs too: slower builds with two compilers and a time with two styles.

### Before the interview

- Write a sealed type, a generic function, a DSL and a flow from memory, without an editor that helps.
- Prepare two stories: a bug with coroutines or null that you found, and a design that you would do differently today.
- Have a question ready about their code: which Kotlin version they use, how they test, and how they handle errors.

### Exercise

Review this function as in an interview. Name at least four problems and rewrite it.

```kotlin
fun loadNames(ids: List<Int>?): List<String> {
    var result = mutableListOf<String>()
    GlobalScope.launch {
        for (id in ids!!) {
            try { result.add(api.name(id)) } catch (e: Exception) { }
        }
    }
    return result
}
```

### Solution

1. `launch` returns at once, so the function returns an empty list before any name has arrived.
2. `GlobalScope` lets the work go on after the caller has gone.
3. `ids!!` can crash. A missing list should not be a parameter value at all.
4. The empty `catch` hides failures and swallows cancellation.
5. Another thread changes the list that the caller already holds.
6. The calls run one after the other.

```kotlin
suspend fun loadNames(ids: List<Int>): List<String> = coroutineScope {
    ids.map { id -> async { api.name(id) } }.awaitAll()
}
```

The caller now waits without blocking, gets a finished read-only list, sees the first failure, and can cancel everything.

### Key points

- Ask, name the cause, check it, repair it and name the cost.
- Null in Kotlin code usually comes from Java, reflection or the order of construction.
- Suspending code runs in order until you use `async`, and parallel work needs a limit.
- Leaks come from long-lived objects that hold lambdas or listeners.
- Put expected failures in a sealed type and leave bugs as exceptions.

### Questions

Question: How would you limit parallel requests to five at a time?
Answer: Start all of them with async and wrap each call in withPermit of a Semaphore with five permits. Another way is a channel with five workers that take ids from it. For flows, flatMapMerge has a concurrency parameter.

Question: A test with coroutines passes on your machine and sometimes fails in CI. What do you look at?
Answer: Real time and real threads. The code probably uses delay, or a fixed dispatcher such as Dispatchers.IO, that the test does not control. I pass the dispatcher in, use runTest with its virtual clock, and remove every fixed waiting time.

Question: When would you return Result or a sealed type, and when would you throw?
Answer: I return a type when the direct caller is expected to react, such as invalid input or no connection. I throw for bugs and for situations that only a general handler can deal with. Then normal code stays short, and real mistakes are not hidden.

Question: Your team argues about writing a DSL for test data. What do you say?
Answer: I ask how nested the data is and how many tests build it. For flat objects, a factory function with default and named arguments is enough. For trees that many tests build, a small DSL makes tests readable, if someone maintains it and it has a DslMarker.
