---
title: Coroutines and flows
level: advanced
---

## Suspend functions, builders and dispatchers
An app often waits: for a server, a disk or a timer. If a thread waits, it does nothing and still costs memory. On the main thread of a phone, waiting freezes the screen. A **coroutine** is a piece of work that can pause without holding a thread and continue later.

The language gives you the word `suspend`. The rest lives in the library `kotlinx.coroutines`, which you add to the build. So the programs in this chapter that use it have no Output here, and the text says what they do.

```kotlin
dependencies {
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.10.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.10.2")
}
```

### Suspend functions

```kotlin
import kotlinx.coroutines.*

suspend fun loadUser(id: Int): String {
    delay(1000)
    return "user $id"
}

suspend fun loadOrders(user: String): List<Int> {
    delay(1000)
    return listOf(7, 9)
}

fun main() = runBlocking {
    val user = loadUser(1)
    val orders = loadOrders(user)
    println("$user has ${orders.size} orders")
}
```

`delay` pauses the coroutine and frees the thread. The code reads from top to bottom, without callbacks, and takes about two seconds. A `suspend` function can be called only from another suspend function or from a coroutine. **Suspending does not mean parallel.** The second call starts when the first is done.

### Starting coroutines

Ordinary code starts a coroutine with a **builder**.

| Builder | Gives back | Use it for |
|---|---|---|
| `launch { }` | a `Job` | work without a result |
| `async { }` | a `Deferred<T>`, read with `await()` | results in parallel |
| `runBlocking { }` | the result, and blocks the thread | `main` functions, rarely elsewhere |

`launch` and `async` need a **scope**, which you meet in the next lesson. `coroutineScope { }` gives you one inside a suspend function.

```kotlin
suspend fun loadPage(): String = coroutineScope {
    val user = async { loadUser(1) }
    val news = async { loadNews() }
    "${user.await()} sees ${news.await()}"
}
```

Both requests now run at the same time. If each takes one second, the page takes about one second. Start all `async` calls before the first `await`. `async { a() }.await()` on one line waits at once and gains nothing.

### Dispatchers: which thread does the work

| Dispatcher | Threads | For |
|---|---|---|
| `Dispatchers.Default` | about as many as processor cores | calculations, sorting, parsing |
| `Dispatchers.IO` | a larger pool, 64 or more | blocking calls such as files and JDBC |
| `Dispatchers.Main` | the one UI thread | changing the screen |

`withContext(Dispatchers.IO) { ... }` runs a block on another dispatcher, waits for its result without blocking, and comes back.

```kotlin
suspend fun readConfig(file: File): String =
    withContext(Dispatchers.IO) { file.readText() }
```

The word `suspend` does not make slow code friendly. `Thread.sleep` or a blocking database call in a suspend function still holds its thread. So the rule is that a suspend function must be **main-safe**: it moves its own blocking work to the right dispatcher, and callers need not think about it.

### How a function can pause

The compiler rewrites each suspend function into a **state machine**. Every place where it may pause becomes a numbered state. The local variables are saved in an object called a **continuation**, which is passed as a hidden extra parameter. When the result arrives, the function is called again, looks at the number and jumps to the right place. So a waiting coroutine is only a small object. That is why you can have 100,000 of them, but not 100,000 normal threads.

The `sequence` builder of the standard library uses the same rewriting, so you can watch a pause without the library:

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

The block stopped in the middle, the caller did something else, and the block went on where it had stopped.

### Turning a callback into a suspend function

`suspendCancellableCoroutine` pauses until your code calls `resume`.

```kotlin
suspend fun Sensor.read(): Int = suspendCancellableCoroutine { cont ->
    val listener = Listener { value -> cont.resume(value) }
    register(listener)
    cont.invokeOnCancellation { unregister(listener) }
}
```

Resume exactly once, and remove the listener when the coroutine is cancelled.

### Exercise

`price(shop: String): Int` is a suspend function that takes one second. Write `suspend fun cheapest(shops: List<String>): Int` that asks all shops at the same time and returns the lowest price.

### Solution

```kotlin
suspend fun cheapest(shops: List<String>): Int = coroutineScope {
    shops.map { shop -> async { price(shop) } }
        .awaitAll()
        .min()
}
```

`map` starts all requests first, and `awaitAll` waits for all results. With ten shops this takes about one second instead of ten. For very many shops, limit how many run at once, for example with a `Semaphore`.

### Key points

- A coroutine can pause without holding a thread, so many can wait cheaply.
- Suspend functions run one after the other unless you use `async`.
- `launch` returns a `Job`, and `async` returns a `Deferred` with a result.
- Move blocking work to `Dispatchers.IO` with `withContext`.
- The compiler turns a suspend function into a state machine with a continuation.

### Questions

Question: A suspend function makes a blocking database call on the main thread and the app freezes. Why does suspend not help?
Answer: Suspend only allows a function to pause at points that support it. A blocking call never pauses, so it holds the thread. Run it on a dispatcher meant for blocking work, for example with withContext(Dispatchers.IO).

Question: What is the difference between launch and async?
Answer: launch starts work without a result and returns a Job. async returns a Deferred, whose await gives the result or throws the exception. Use async only when you need results from work that runs in parallel.

Question: Why are coroutines cheaper than threads?
Answer: A thread reserves memory for its stack and is managed by the operating system. A paused coroutine is only an object with its saved variables and state, and a few threads can serve many of them.

Question: What does the compiler do with a suspend function?
Answer: It adds a hidden continuation parameter and rewrites the body into a state machine. At each point where it may pause, the variables and the state number are saved, and later the function continues from that state.

## Structured concurrency, cancellation and failures
Background work that nobody watches causes trouble. It goes on after the user has left, its errors get lost, and it uses battery. Coroutines solve this with a rule: every coroutine has a parent. This is **structured concurrency**.

### Scopes and jobs

A `CoroutineScope` owns coroutines. Each coroutine has a `Job`, and a coroutine started inside another becomes its child. Three things follow.

1. A parent finishes only when all of its children have finished.
2. Cancelling a parent cancels all of its children.
3. A failing child cancels its parent, and with it the other children.

```kotlin
import kotlinx.coroutines.*

fun main() = runBlocking {
    val job = launch {
        launch { delay(100); println("small task done") }
        launch { delay(5000); println("never printed") }
    }
    delay(500)
    job.cancelAndJoin()
    println("stopped")
}
```

This prints `small task done` and `stopped`. Cancelling the outer job also stopped the long task.

Use a scope that belongs to something with an end. On Android, `viewModelScope` ends with the screen. In your own class, create `CoroutineScope(SupervisorJob() + Dispatchers.Default)` and cancel it when the class is closed. Avoid `GlobalScope`. Its coroutines have no parent, so nothing stops them and no one sees their failures.

A **coroutine context** is the set of settings a coroutine has: its job, dispatcher, name and exception handler. Children inherit it, and `+` combines parts.

### Cancellation needs your help

Cancelling a coroutine only marks it. The next suspending call from the library notices the mark and throws a `CancellationException`, which ends the coroutine in a normal way. A long calculation without such a call never notices. Check for yourself:

```kotlin
suspend fun countWords(files: List<String>): Int =
    withContext(Dispatchers.Default) {
        var sum = 0
        for (file in files) {
            ensureActive()
            sum += file.split(" ").size
        }
        sum
    }
```

Because cancellation is an exception, a wide `catch` can break it.

```kotlin
suspend fun loadOrNull(id: Int): Page? =
    try {
        loadPage(id)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        null
    }
```

Without the first `catch`, the coroutine would swallow the signal and go on. Catching only the errors that you expect, such as `IOException`, is even better.

`finally` runs on cancellation too, so it is the place to clean up. If the cleaning itself must suspend, wrap it in `withContext(NonCancellable) { ... }`. For a time limit, `withTimeoutOrNull(2000) { ... }` cancels the block and returns null.

### Where exceptions go

| Situation | What happens |
|---|---|
| a suspend function throws | normal: `try` and `catch` around the call |
| a child of `launch` throws | it cancels the parent and all sisters |
| `async` in a `coroutineScope` throws | cancels the scope, and the scope throws to its caller |
| a top-level `launch` in a scope throws | goes to the `CoroutineExceptionHandler`, or crashes the app |

A common mistake is `try { launch { fail() } } catch ...`. `launch` returns at once, and the failure comes later, outside the `try`. Put the `try` inside the coroutine, or around a `coroutineScope { }` that waits for the work.

### When failures should not spread

A dashboard loads three boxes. If one fails, the others should stay. In a **supervisor**, a failing child does not cancel the rest.

```kotlin
suspend fun loadDashboard(): List<String> = supervisorScope {
    val parts = listOf("sales", "news", "tasks").map { name ->
        async { loadBox(name) }
    }
    parts.map { part ->
        try {
            part.await()
        } catch (e: IOException) {
            "not available"
        }
    }
}
```

Use `coroutineScope` when all parts are needed, and `supervisorScope` when each part is useful alone. Do not write `launch(SupervisorJob()) { ... }`. This gives the coroutine a new parent and cuts its tie to the scope, so it is no longer cancelled with it.

### Shared data

Coroutines on `Dispatchers.Default` run on several threads, so `count++` from many of them loses updates. The best fix is to share nothing: let each coroutine return its result and add them up at the end. If you must share, use `Mutex` with `withLock`, an atomic class, or one dispatcher that does a single thing at a time, `Dispatchers.Default.limitedParallelism(1)`. Do not use `synchronized` around a suspending call. A coroutine may continue on another thread, but a lock belongs to one thread.

### Exercise

This function should load two lists in parallel and return an empty list for both if anything fails. Say what is wrong and repair it.

```kotlin
suspend fun both(): Pair<List<Int>, List<Int>> {
    try {
        val a = GlobalScope.async { loadA() }
        val b = GlobalScope.async { loadB() }
        return a.await() to b.await()
    } catch (e: Exception) {
        return emptyList<Int>() to emptyList()
    }
}
```

### Solution

```kotlin
suspend fun both(): Pair<List<Int>, List<Int>> =
    try {
        coroutineScope {
            val a = async { loadA() }
            val b = async { loadB() }
            a.await() to b.await()
        }
    } catch (e: IOException) {
        emptyList<Int>() to emptyList()
    }
```

There were two faults. With `GlobalScope`, the requests go on when the caller is cancelled, and when `loadA` fails, `loadB` keeps running. `coroutineScope` ties both to the caller. The wide `catch` also swallowed cancellation, and `IOException` does not.

### Key points

- Every coroutine has a parent, which waits for it and can cancel it.
- Cancellation is cooperative and arrives as a `CancellationException`, which you must not swallow.
- A failing child cancels its sisters, except under a supervisor.
- `try` around `launch` does not catch failures inside it.
- Avoid shared changing data, or protect it with a `Mutex`.

### Questions

Question: What is structured concurrency?
Answer: Every coroutine is started in a scope and has a parent. The parent waits for its children, cancelling it cancels them, and a failure reaches the parent. So no work is forgotten and no error disappears.

Question: Why can catching every Exception in a coroutine break cancellation?
Answer: Cancellation arrives as a CancellationException. If you catch it and do nothing, the coroutine keeps running although its scope wants it to stop. Catch it first and throw it again, or catch only the errors you expect.

Question: What is the difference between coroutineScope and supervisorScope?
Answer: Both wait for all children. In coroutineScope, the first failure cancels the other children and is thrown to the caller. In supervisorScope, a failing child does not affect the others, so you handle each result on its own.

Question: You cancel a job, but its loop goes on calculating. Why?
Answer: Cancellation only sets a flag, and a loop without suspending calls never looks at it. Call ensureActive in the loop, or check isActive, or call yield.

Question: Why should you not use GlobalScope?
Answer: Its coroutines belong to nothing with an end, so they run on after the screen or request is gone, and their failures have no parent to handle them. Use a scope that is cancelled with its owner.

## Flows: many values over time
A suspend function returns one value. Many things come as a series: search results while a user types, rows of a table that changes, progress of a download. A **Flow** is a series of values that arrive over time and may suspend between them.

### Build and collect

```kotlin
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*

fun countdown(from: Int): Flow<Int> = flow {
    for (n in from downTo 1) {
        emit(n)
        delay(1000)
    }
}

fun main() = runBlocking {
    countdown(3)
        .map { "$it seconds left" }
        .collect { println(it) }
    println("go")
}
```

`emit` sends a value, and `collect` receives each one. This prints three lines, one per second, and then `go`, because `collect` suspends until the flow ends.

Think of a sequence that can wait. As with a sequence, `map` and `filter` only describe work, and a **terminal** function starts it: `collect`, `first`, `toList`, `fold`. All terminal functions of a flow suspend.

A flow made with `flow { }` is **cold**. The block runs again from the start for each collector. Two collectors of a flow that calls a server make two requests. Flows are also sequential. The emitter waits until the collector is ready for the next value, so a slow collector slows down the source. This is called **backpressure**, and you need no extra code for it.

### Important operators

| Operator | What it does |
|---|---|
| `map`, `filter`, `take`, `onEach` | as for sequences, and the lambda may suspend |
| `debounce(300)` | wait until no new value came for 300 ms |
| `distinctUntilChanged` | drop a value that is equal to the one before |
| `combine(a, b)` | the latest of both, whenever one changes |
| `zip(a, b)` | the first with the first, the second with the second |
| `flatMapLatest` | start a new inner flow and cancel the old one |
| `flatMapConcat`, `flatMapMerge` | run inner flows one after the other, or together |
| `buffer`, `conflate` | let the source run ahead, or keep only the newest value |
| `catch`, `onCompletion`, `retry` | errors and the end |
| `flowOn` | change the dispatcher of everything above it |

A search box shows how they work together:

```kotlin
fun results(queries: Flow<String>, api: Api): Flow<List<String>> =
    queries
        .debounce(300)
        .map { it.trim() }
        .distinctUntilChanged()
        .flatMapLatest { text ->
            flow {
                if (text.isEmpty()) emit(emptyList())
                else emit(api.search(text))
            }
        }
```

When a new text arrives, `flatMapLatest` cancels the running request. An old, slow answer can then never replace a newer one.

### Context and flowOn

A flow runs in the context of its collector. The block of `flow { }` must not switch the dispatcher with `withContext` around `emit`; the library throws an exception. Use `flowOn`, which changes the dispatcher for all steps **above** it.

```kotlin
fun lines(file: File): Flow<String> = flow {
    file.useLines { lines -> lines.forEach { emit(it) } }
}.flowOn(Dispatchers.IO)
```

Collectors can now run on the main thread, while reading happens on the IO dispatcher.

### Errors

`catch` handles exceptions from the steps **above** it, and it can emit a fallback. An exception in `collect { }` is below, so `catch` does not see it. A handy form is to move the work into `onEach`, put `catch` after it, and start everything with `launchIn(scope)`.

```kotlin
prices
    .map { parse(it) }
    .onEach { show(it) }
    .catch { showError(it) }
    .launchIn(scope)
```

After an error the flow is over. `catch` can add values, but the source does not go on. Use `retry(3) { it is IOException }` to start it again. `catch` lets cancellation pass, so it is safe.

### From callbacks

`callbackFlow` turns a listener into a flow. `trySend` hands over a value, and `awaitClose` keeps the flow open and removes the listener at the end.

```kotlin
fun Locations.updates(): Flow<Place> = callbackFlow {
    val listener = Listener { place -> trySend(place) }
    register(listener)
    awaitClose { unregister(listener) }
}
```

### Exercise

You have `temperature: Flow<Int>` and `limit: Flow<Int>`. Write a `Flow<Boolean>` that is true when the temperature is above the limit. It should react to a change of either one and send a value only when the answer changes.

### Solution

```kotlin
val alarm: Flow<Boolean> =
    combine(temperature, limit) { now, max -> now > max }
        .distinctUntilChanged()
```

`combine` uses the latest value of both flows and runs again when either changes. It gives its first value once both flows have sent one. `zip` would be wrong, because it would wait for a new limit for each temperature.

### Key points

- A flow sends many values over time, and it is cold: it starts again for each collector.
- Nothing happens until a terminal function such as `collect` runs.
- `flowOn` changes the dispatcher only for the steps above it.
- `catch` sees only errors from above.
- `flatMapLatest` cancels old work when a new value arrives.

### Questions

Question: What does it mean that a flow is cold?
Answer: The code that produces the values does not run until someone collects, and it runs again from the start for every collector. Two collectors of a flow that calls a server cause two calls.

Question: What is the difference between combine and zip?
Answer: combine gives a new result whenever either flow sends a value, and it uses the latest value of the other. zip pairs the first value of one with the first of the other and so on, so it waits for both each time.

Question: A search shows results for an old query after the newer ones. Which operator fixes this and why?
Answer: flatMapLatest. When a new query arrives, it cancels the flow of the old one, so a late answer to the old query is never delivered. debounce also helps by sending fewer queries.

Question: Why can you not call withContext around emit?
Answer: A flow promises that values arrive in the context of the collector, and the library checks this. Use flowOn, which moves the steps above it to another dispatcher and hands the values over safely.

## StateFlow, SharedFlow and channels
A cold flow starts anew for each collector. But some things exist once for all: the present state of a screen, the connection to a server. For these you need a source that is active by itself. Such a flow is called **hot**.

### StateFlow holds the present value

```kotlin
import kotlinx.coroutines.flow.*

data class CartState(val items: List<String> = emptyList()) {
    val isEmpty get() = items.isEmpty()
}

class CartModel {
    private val _state = MutableStateFlow(CartState())
    val state: StateFlow<CartState> = _state.asStateFlow()

    fun add(item: String) {
        _state.update { it.copy(items = it.items + item) }
    }
}
```

A `StateFlow` always has a value, which you can read with `state.value`. A new collector gets this value at once and then every later change. Four properties are worth knowing.

- It needs a start value.
- It never ends, so code after `collect` on it does not run.
- It compares with `==` and drops a value that equals the present one.
- It is **conflated**. A slow collector may miss values in between, but it always gets the newest one.

The third property explains a classic bug. If the state holds a mutable list and you add to that same list, the old and the new state are the same object. Nothing is sent. Use immutable data and `copy`.

`update { }` matters when several threads write. `_state.value = _state.value.copy(...)` reads and writes in two steps, so a change in between gets lost. `update` tries again until no other change came in between, so its block may run more than once and should only calculate.

### SharedFlow sends events

A `SharedFlow` sends each value to all present collectors. It has no single "present value". You choose how many old values a new collector gets.

```kotlin
class Bus {
    private val _events = MutableSharedFlow<String>(
        replay = 0,
        extraBufferCapacity = 16,
        onBufferOverflow = BufferOverflow.DROP_OLDEST,
    )
    val events = _events.asSharedFlow()

    fun send(event: String) { _events.tryEmit(event) }
}
```

With `replay = 0`, an event that is sent while nobody collects is lost. This makes a shared flow risky for something the user must see. A value in the state, which is cleared after it was shown, is safer.

### Turn a cold flow into a hot one

`stateIn` and `shareIn` collect a cold flow once and share the values.

```kotlin
val orders: StateFlow<List<Order>> = repository.ordersFlow()
    .stateIn(
        scope = scope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = emptyList(),
    )
```

`WhileSubscribed(5_000)` starts the source with the first collector and stops it five seconds after the last one left. The pause is useful on Android. When the phone is rotated, collectors go away for a moment, and the source should not start again. `Eagerly` starts at once, and `Lazily` starts with the first collector; neither stops until the scope ends. Create such a flow once, in a property. If a function calls `stateIn` for each caller, every call starts another collection.

### Channels hand over work

A **channel** is a queue between coroutines. `send` suspends when it is full, and `receive` suspends when it is empty. Each value goes to exactly **one** receiver.

```kotlin
suspend fun processAll(jobs: List<Int>) = coroutineScope {
    val queue = Channel<Int>(capacity = 10)
    repeat(3) { worker ->
        launch {
            for (job in queue) println("worker $worker does $job")
        }
    }
    for (job in jobs) queue.send(job)
    queue.close()
}
```

Three workers share the jobs, so at most three run at once. `close` ends the `for` loops of the workers. If you forget it, `coroutineScope` waits forever.

| Question | Flow | StateFlow | SharedFlow | Channel |
|---|---|---|---|---|
| Runs without collectors | no | yes | yes | yes |
| Who gets a value | each collector has its own run | all | all | one receiver |
| Keeps a value | no | the newest | as many as `replay` | until received |
| Good for | data from a source | state | events for many | work queues |

### Test code with coroutines

The library `kotlinx-coroutines-test` has `runTest`. It uses a virtual clock, so `delay(5000)` takes no real time. Pass dispatchers into your classes, so that a test can replace them with a test dispatcher.

```kotlin
@Test
fun addsAnItem() = runTest {
    val model = CartModel()
    val seen = mutableListOf<Int>()
    backgroundScope.launch(UnconfinedTestDispatcher(testScheduler)) {
        model.state.collect { seen += it.items.size }
    }
    model.add("tea")
    assertEquals(listOf(0, 1), seen)
}
```

`backgroundScope` is cancelled at the end of the test. This is needed because collecting a `StateFlow` never ends. The unconfined dispatcher starts the collector at once, before `add` runs.

### Exercise

A screen has `val query = MutableStateFlow("")` and `suspend fun search(text: String): List<String>`. Build `val results: StateFlow<List<String>>` that searches 300 ms after the last letter, drops old searches and shares its result while someone watches.

### Solution

```kotlin
val results: StateFlow<List<String>> = query
    .debounce(300)
    .mapLatest { text -> if (text.isBlank()) emptyList() else search(text) }
    .stateIn(scope, SharingStarted.WhileSubscribed(5_000), emptyList())
```

`mapLatest` is the short form of `flatMapLatest` for one value per input. `distinctUntilChanged` is not needed on `query`, because a `StateFlow` already drops equal values.

### Key points

- `StateFlow` always has a value, drops equal ones and gives new collectors the present one.
- Use immutable state and `update { it.copy(...) }`.
- `SharedFlow` is for events, and with `replay = 0` an event without collectors is lost.
- `stateIn` with `WhileSubscribed` shares a cold flow while someone collects it.
- In a channel, each value goes to one receiver.

### Questions

Question: What is the difference between StateFlow and SharedFlow?
Answer: StateFlow holds one present value, needs a start value, drops equal values and gives the newest one to each new collector. SharedFlow sends values to all present collectors, and you choose how many old values are replayed. The first is for state, the second for events.

Question: You add an item to a list inside a StateFlow, but the screen does not change. Why?
Answer: You changed the object that is already stored, so the new value equals the old one and nothing is sent. Use immutable lists and set a new state with copy.

Question: Why use update on a MutableStateFlow and not assign value from the old value?
Answer: Reading and assigning are two steps, so a change from another thread in between is lost. update repeats its block until it can swap the value without a conflict.

Question: When would you choose a channel over a flow?
Answer: When each item must be handled by exactly one receiver, such as jobs shared by several workers. Flows deliver to every collector, and a cold flow even runs again for each.

Question: How do you test code that waits for five seconds?
Answer: With runTest, whose virtual clock skips delays at once. The class under test should receive its dispatcher or scope from outside, so that it uses the clock of the test.
