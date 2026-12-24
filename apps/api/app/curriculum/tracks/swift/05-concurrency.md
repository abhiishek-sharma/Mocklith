---
title: Concurrency
level: advanced
---

## Async functions and tasks
An app loads a list from a server. The answer takes a second. If the code simply waits, the screen freezes. The old solution was to pass a closure that runs when the answer arrives. With three requests in a row, you get closures inside closures, and one forgotten error path means that the user waits forever. Swift's answer is `async` and `await`: code that waits without blocking, but still reads from top to bottom.

### Waiting without blocking

A function marked `async` can pause. `await` marks each place where that may happen. While it is paused, its thread is free to do other work.

```swift
func fetch(_ name: String) async throws -> String {
    try await Task.sleep(for: .milliseconds(20))
    return "\(name) ready"
}

func loadPage() async throws {
    let user = try await fetch("user")
    print(user)

    async let orders = fetch("orders")
    async let news = fetch("news")
    let both = try await [orders, news]
    print(both)
}

try await loadPage()
```

Output:
```text
user ready
["orders ready", "news ready"]
```

`Task.sleep` stands for a slow request here. The first request must finish before the next line runs. The other two do not depend on each other, so `async let` starts both at once, and `await` collects them. In a row, two requests of one second need two seconds. Together they need about one.

You can use `await` only inside an `async` function, inside a task, or at the top level of `main.swift`.

> After an `await`, the world may have changed. Other code ran in the meantime. Values that you checked before may be out of date.

### Threads and the pool

An `async` function is not a thread. Swift keeps a small pool of threads, about one per processor core, and moves the ready pieces of work onto them. A function may continue on another thread after an `await`. This has two results:

- Thousands of waiting tasks are cheap, because a waiting task holds no thread.
- You must never block a thread of the pool. A semaphore, `Thread.sleep` or a long loop without any `await` takes a thread away from everybody. With enough of them, all async work stops.

Marking a function `async` does not move a heavy calculation to the background. It only allows waiting.

### Tasks

A **task** is a unit of async work. To call async code from normal code, for example from a button, you create one:

```swift
func price(of item: String) async -> Int {
    item.count * 10
}

let task = Task {
    await price(of: "lamp") + price(of: "desk")
}
let total = await task.value
print(total)
```

Output:
```text
80
```

One `await` covers the whole expression. `task.value` waits for the result. If the closure can throw, reading `value` needs `try`. An error in a task that nobody reads is lost silently, so handle errors inside the task when you do not read its value.

### Structured and unstructured

| Form | Lives as long as | Cancelled with its parent | Use for |
|---|---|---|---|
| `async let` | the current scope | yes | a few known pieces |
| task group | the group's closure | yes | a number known at run time |
| `Task { }` | itself | no | starting async work from normal code |
| `Task.detached { }` | itself | no | rare work that must not inherit anything |

The first two are **structured**. A child cannot outlive the scope that started it, just as a local variable cannot. If the function throws, unfinished children are cancelled and awaited. Nothing keeps running unseen. Prefer this form.

`Task { }` is **unstructured**. It takes over the priority and the actor of the place where it was made, which the lesson on actors explains, but nobody ends it for you. Keep it in a property if you may need to cancel it. `Task.detached` inherits nothing, and you will seldom need it.

### Exercise

`stock(of:)` and `price(of:)` are async functions, each about 20 milliseconds slow. Write `describe(_ item: String) async -> String` that runs both at the same time and returns text such as "lamp: 4 in stock at 40".

### Solution

```swift
func stock(of item: String) async -> Int {
    try? await Task.sleep(for: .milliseconds(20))
    return item.count
}

func price(of item: String) async -> Int {
    try? await Task.sleep(for: .milliseconds(20))
    return item.count * 10
}

func describe(_ item: String) async -> String {
    async let count = stock(of: item)
    async let cost = price(of: item)
    let (pieces, euros) = await (count, cost)
    return "\(item): \(pieces) in stock at \(euros)"
}

print(await describe("lamp"))
```

Output:
```text
lamp: 4 in stock at 40
```

Both calls start before the first `await`. Written as `let count = await stock(of: item)`, the second would start only after the first had finished.

### Key points

- `await` marks a place where a function may pause and give its thread back.
- `async let` runs a few independent pieces at the same time.
- Structured children end with their scope. `Task { }` does not.
- Never block a thread of the pool, and do not expect `async` to move heavy work away.

### Questions

Question: What happens to the thread when a function reaches an await that must wait?
Answer: The function is suspended, its local state is kept, and the thread goes on with other work. Later the function continues, possibly on another thread.

Question: Two server calls do not depend on each other. What is wrong with awaiting them one after the other?
Answer: The waiting times add up. Start both with `async let` or a task group and await them together, so that they overlap.

Question: What is structured concurrency?
Answer: Child tasks belong to a scope, such as a function with `async let` or a task group. The scope does not end before its children, and cancellation and errors travel along this tree, so no work is left running unseen.

Question: Why must you not use a semaphore to wait for async work?
Answer: It blocks one of the few threads in the pool. If the work that would release it needs a thread too, the program can hang. Use `await` instead.

## Task groups and cancellation
`async let` needs a fixed number of lines. When you want to load one picture for each item in a list, you do not know the number in advance. A **task group** starts any number of children and collects their results. And since users leave screens and type new searches, you also need a clean way to stop work.

### A group of children

```swift
func size(of file: String) async -> Int {
    try? await Task.sleep(for: .milliseconds(10))
    return file.count
}

func sizes(of files: [String]) async -> [String: Int] {
    await withTaskGroup(of: (String, Int).self) { group in
        for file in files {
            group.addTask { (file, await size(of: file)) }
        }
        var result: [String: Int] = [:]
        for await (file, bytes) in group {
            result[file] = bytes
        }
        return result
    }
}

let found = await sizes(of: ["a.txt", "notes.md"])
print(found["a.txt"] ?? 0, found["notes.md"] ?? 0)
```

Output:
```text
5 8
```

`of:` names the type that each child returns. The results arrive **in the order in which the children finish**, not in the order in which you added them. So each child returns its file name as well. If you need the original order, return the index and place the value by index. Only the group's own closure changes `result`, never the children, so there is no conflict.

If children can fail, use `withThrowingTaskGroup` and `for try await`. The first error that you let out of the closure cancels all other children, waits for them, and is then thrown to the caller. If one failed picture should not spoil the rest, let each child return a `Result` or an optional.

### Not too many at once

A thousand children mean a thousand requests at the same time. The server may refuse them, and memory runs out. Start a few, and add one more each time one finishes.

```swift
func load(_ ids: [Int], limit: Int) async -> [Int] {
    await withTaskGroup(of: (Int, Int).self) { group in
        var results = ids
        var next = 0
        func startOne() {
            guard next < ids.count else { return }
            let index = next
            next += 1
            group.addTask { (index, ids[index] * 100) }
        }
        for _ in 0..<limit { startOne() }
        while let (index, value) = await group.next() {
            results[index] = value
            startOne()
        }
        return results
    }
}

print(await load([4, 1, 7, 3, 9], limit: 2))
```

Output:
```text
[400, 100, 700, 300, 900]
```

`group.next()` waits for one finished child. There are never more than two at work, and the index keeps the order.

### Cancellation is a request

`task.cancel()` does not kill anything. It sets a flag. The work must look at the flag and stop at a safe point. This is **cooperative cancellation**.

```swift
let slow = Task { () -> String in
    do {
        try await Task.sleep(for: .seconds(60))
        return "finished"
    } catch {
        return "stopped early, cancelled: \(Task.isCancelled)"
    }
}
slow.cancel()
print(await slow.value)
```

Output:
```text
stopped early, cancelled: true
```

`Task.sleep` and network calls of `URLSession` check the flag themselves and throw. Your own long loops must check:

- `try Task.checkCancellation()` throws a `CancellationError`. It suits most code.
- `Task.isCancelled` gives a `Bool`, for when you want to return what you have so far.

Cancelling a parent cancels all structured children. A `Task { }` inside it is not a child, so it goes on. When a user cancels, do not show an error message. Treat `CancellationError` as a normal end.

`withTaskCancellationHandler` runs a closure at the moment of cancellation. You need it to pass the signal on to an older library that has its own `cancel()` method.

### A timeout

Put the work and a sleeping child into one group. The first to finish wins, and the other is cancelled.

```swift
struct TimedOut: Error {}

func withTimeout<T: Sendable>(
    _ limit: Duration, _ work: @escaping @Sendable () async throws -> T
) async throws -> T {
    try await withThrowingTaskGroup(of: T.self) { group in
        group.addTask { try await work() }
        group.addTask {
            try await Task.sleep(for: limit)
            throw TimedOut()
        }
        defer { group.cancelAll() }
        guard let first = try await group.next() else { throw TimedOut() }
        return first
    }
}

do {
    print(try await withTimeout(.seconds(20)) { "quick" })
    print(try await withTimeout(.milliseconds(20)) {
        try await Task.sleep(for: .seconds(20))
        return "slow"
    })
} catch {
    print(error)
}
```

Output:
```text
quick
TimedOut()
```

The group waits for all its children before it returns. So the timeout only works if `work` reacts to cancellation. A loop that never checks would hold the group until it ends. `Sendable` means that a value may safely move between tasks. The last lesson of this chapter covers it.

### Exercise

Write `firstMatch(in numbers: [Int]) throws -> Int?` that looks for a number divisible by 7 and stops when its task is cancelled. Check every 100 items, since a check on each item costs time.

### Solution

```swift
func firstMatch(in numbers: [Int]) throws -> Int? {
    for (index, number) in numbers.enumerated() {
        if index.isMultiple(of: 100) { try Task.checkCancellation() }
        if number.isMultiple(of: 7) { return number }
    }
    return nil
}

print(try firstMatch(in: [3, 10, 21, 5]) ?? 0)

let task = Task { () -> String in
    try? await Task.sleep(for: .seconds(30))
    do {
        let found = try firstMatch(in: [7])
        return "found \(found ?? 0)"
    } catch {
        return "cancelled"
    }
}
task.cancel()
print(await task.value)
```

Output:
```text
21
cancelled
```

The function is not `async`, but it can still ask about the task in which it runs.

### Key points

- A task group starts any number of children, and results arrive in the order of finishing.
- Limit how many run at once by starting a new child each time one ends.
- `cancel()` sets a flag. Work must check it or call something that does.
- Structured children are cancelled with their parent, and a plain `Task` is not.

### Questions

Question: You cancel a task, but it keeps running. Why?
Answer: Cancellation is cooperative. The task must check `Task.isCancelled` or `Task.checkCancellation`, or call functions that do, such as `Task.sleep`. A loop of pure calculation without a check never notices.

Question: How do you keep the order of results in a task group?
Answer: Results come in the order of finishing. Let each child return its index with the value, and store the value at that index, or in a dictionary by id.

Question: What happens in a throwing group when one child fails?
Answer: If the error leaves the group's closure, the remaining children are cancelled and awaited, and then the caller gets the error. To keep the other results, handle the error inside each child.

Question: How would you load 1,000 images without starting 1,000 requests at once?
Answer: Use a task group. Add only a few children at first, and add the next one each time `group.next()` returns. The number of running requests then stays constant.

## Actors and the main actor
Two tasks change the same variable at the same moment. One change gets lost, or the memory is damaged. This is a **data race**, and it may appear once in ten thousand runs. Locks can prevent it, but it is easy to forget one. An **actor** makes the compiler guard the data for you.

### An actor protects its state

An actor is a reference type like a class. Only one task at a time runs code inside it. From outside, you must use `await`, because you may have to wait for your turn.

```swift
actor Counter {
    private var value = 0

    func add() { value += 1 }
    func current() -> Int { value }
}

let counter = Counter()
await withTaskGroup(of: Void.self) { group in
    for _ in 1...100 {
        group.addTask { await counter.add() }
    }
}
print(await counter.current())
```

Output:
```text
100
```

With a class, the result could be 97. Inside the actor, the code is **isolated** and needs no `await` for its own properties. From outside, you can read a property with `await`, but you can never set one directly. You call a method, so the actor keeps its rules in one place.

A method marked `nonisolated` does not touch the changing state and can be called without `await`.

### Reentrancy: the trap

An actor runs one task at a time, but only **between** awaits. When a method waits, the actor is free, and another call may enter.

```swift
actor Account {
    private(set) var balance = 100

    func askBank() async { try? await Task.sleep(for: .milliseconds(50)) }

    func withdraw(_ amount: Int) async -> Bool {
        guard balance >= amount else { return false }
        await askBank()
        balance -= amount
        return true
    }

    func safeWithdraw(_ amount: Int) async -> Bool {
        guard balance >= amount else { return false }
        balance -= amount
        await askBank()
        return true
    }
}

func compare() async {
    let first = Account()
    async let a = first.withdraw(80)
    async let b = first.withdraw(80)
    print([await a, await b].filter { $0 }.count, await first.balance)

    let second = Account()
    async let c = second.safeWithdraw(80)
    async let d = second.safeWithdraw(80)
    print([await c, await d].filter { $0 }.count, await second.balance)
}

await compare()
```

Output:
```text
2 -60
1 20
```

In the first version, both calls pass the check while the balance is still 100. No data race happened, and the result is still wrong. The rule: **change the state before you wait, or check again after it**. If the bank refuses later, give the money back.

The same happens with caches. Two tasks ask for the same picture, find nothing, and both download it. Store the running `Task` in the actor before the first `await`. The second caller then waits for the same task.

### The main actor

User interfaces must change only on the main thread. Swift expresses this with a global actor named `@MainActor`.

```swift
@MainActor
final class SearchModel {
    private(set) var titles: [String] = []

    func show(_ found: [String]) {
        titles = found
    }
}

func search(_ word: String) async -> [String] {
    [word, word + "s"]
}

@MainActor
func run(_ model: SearchModel) async {
    let found = await search("lamp")
    model.show(found)
    print(model.titles)
}

await run(SearchModel())
```

Output:
```text
["lamp", "lamps"]
```

Everything in the class runs on the main thread. During the `await`, the main thread is free to draw. You can mark a type, a function or a property. `await MainActor.run { }` jumps there for one block.

A `Task { }` created in main actor code also runs on the main actor. So a heavy loop in it freezes the screen, though it is "in a task". Move the calculation into a function that is not isolated to the main actor, or into another actor.

New app projects in recent versions of Xcode set the main actor as the default for the whole module. Code then runs on the main thread unless you say otherwise. This removes many warnings for simple apps, and you mark the few heavy parts yourself, for example with `@concurrent`.

### Actor, class or lock?

- One small value, very short operations, called from normal code: a lock such as `Mutex`.
- State that belongs together and is used by async code: an actor.
- State of a screen: a class on the main actor.
- Data that only one task uses: a plain struct. Most data is of this kind.

Each jump between actors costs a little. A loop that calls an actor for every item is slow. Pass the whole array in one call.

### Exercise

Write an actor `Cache` with `value(for:)`. It calls a slow loader for a missing key, but it must call the loader only once per key, even when several tasks ask at the same time.

### Solution

```swift
actor Cache {
    private var running: [String: Task<Int, Never>] = [:]
    private(set) var loads = 0

    func value(for key: String) async -> Int {
        if let task = running[key] { return await task.value }
        loads += 1
        let task = Task {
            try? await Task.sleep(for: .milliseconds(20))
            return key.count
        }
        running[key] = task
        return await task.value
    }
}

func demo() async {
    let cache = Cache()
    async let a = cache.value(for: "lamp")
    async let b = cache.value(for: "lamp")
    print(await a, await b, await cache.loads)
}

await demo()
```

Output:
```text
4 4 1
```

The task is stored before the first `await`, so there is no moment in which a second caller finds nothing. A finished task keeps its value, so the dictionary is also the cache.

### Key points

- An actor lets one task at a time touch its state, and callers use `await`.
- At each `await` inside an actor, other calls can enter and change the state.
- `@MainActor` marks code that must run on the main thread.
- Actors prevent data races, but not mistakes in the order of steps.

### Questions

Question: An actor method checks a balance, awaits a network call and then subtracts. What can still go wrong?
Answer: While it waits, another call can enter the actor and change the balance, so the check is out of date. Reserve the amount before the wait, or check again after it.

Question: What is the difference between a data race and a race condition?
Answer: A data race is unprotected access to the same memory from two threads, at least one of them writing. Actors prevent that. A race condition is a wrong result because steps ran in an unlucky order, and it can still happen in an actor.

Question: You start a Task in a button handler, and the screen freezes. Why?
Answer: The task inherits the main actor from the handler, so its heavy work runs on the main thread. Move the calculation to a function outside the main actor and await its result.

Question: When is a lock better than an actor?
Answer: For a small value with very short operations that must also be used from normal, non-async code. An actor always needs `await` from outside, which would force the callers to be async.

## Sendable, async sequences and old callbacks
Actors protect their own state. But what about a value that you hand from one task to another? If two tasks hold the same class instance, the problem is back. The compiler checks this too, with a protocol named `Sendable`. This lesson covers it, and then the two tools that connect async code with the rest of the world.

### Sendable

A type is **Sendable** if it is safe to use from several tasks at once. The protocol has no methods. It is a promise that the compiler checks.

| Type | Sendable? |
|---|---|
| numbers, strings, `Bool` | yes |
| structs and enums | yes, if everything inside is |
| arrays, dictionaries, optionals | yes, if their elements are |
| actors | yes, always |
| `final` classes with only `let` properties that are Sendable | yes, if you declare it |
| classes with changing properties | no |
| closures | only if marked `@Sendable` |

For structs inside one module, the compiler works it out by itself. A `public` type must say it: `public struct Order: Sendable`.

A class that protects its own state can be Sendable. `Mutex` from the `Synchronization` module holds a value that you can only reach while the lock is held:

```swift
import Synchronization

final class Hits: Sendable {
    private let count = Mutex(0)

    func add() { count.withLock { $0 += 1 } }
    var total: Int { count.withLock { $0 } }
}

func demo() async {
    let hits = Hits()
    await withTaskGroup(of: Void.self) { group in
        for _ in 1...50 { group.addTask { hits.add() } }
    }
    print(hits.total)
}

await demo()
```

Output:
```text
50
```

`@unchecked Sendable` tells the compiler to believe you. It changes nothing about safety. Use it only for a class that really has a lock inside, and write down why.

### Swift 6 mode

Older language modes give these checks as warnings or not at all. In the **Swift 6 language mode**, possible data races are compile errors. A project moves step by step: first turn on complete checking as warnings, module by module, then switch the mode.

Typical errors and good answers:

- **A global `var`.** Anyone can change it from anywhere. Make it a `let`, or put it on the main actor.
- **A class is passed to another task.** Turn it into a struct, or make it an actor or a main actor class.
- **A library that knows nothing about Sendable.** `@preconcurrency import` lowers its errors to warnings.

The compiler is also clever about one case. If you create an object, hand it to a task and never touch it again, that is allowed, because only one side can use it.

### Async sequences

An **AsyncSequence** is a sequence whose next item may have to be awaited: lines of a download, messages, positions. You read it with `for await`. To make one, use an `AsyncStream`:

```swift
func progress(steps: Int) -> AsyncStream<Int> {
    AsyncStream { continuation in
        for step in 1...steps {
            continuation.yield(step * 100 / steps)
        }
        continuation.finish()
    }
}

func watch() async {
    for await percent in progress(steps: 4) where percent > 25 {
        print(percent)
    }
    print("done")
}

await watch()
```

Output:
```text
50
75
100
done
```

`yield` sends a value, and `finish` ends the loop. Forget `finish`, and the reader waits forever. Values that nobody has read yet are kept in a buffer without a limit, unless you pass a policy such as `bufferingPolicy: .bufferingNewest(1)`, which fits positions and other values where only the latest matters. `continuation.onTermination` runs when the reader stops. Turn the source off there, for example a sensor.

A stream is for **one** reader. If two loops read the same stream, each value goes to only one of them.

### From a callback to async

Many older functions report through a completion handler. A **continuation** turns such a call into an async function.

```swift
struct NotFound: Error {}

func oldLoad(_ id: Int, done: (Result<String, Error>) -> Void) {
    done(id > 0 ? .success("item \(id)") : .failure(NotFound()))
}

func load(_ id: Int) async throws -> String {
    try await withCheckedThrowingContinuation { continuation in
        oldLoad(id) { result in
            continuation.resume(with: result)
        }
    }
}

for id in [7, 0] {
    do {
        print(try await load(id))
    } catch {
        print("failed: \(error)")
    }
}
```

Output:
```text
item 7
failed: NotFound()
```

The rule is strict: resume **exactly once on every path**. Twice stops the program. Never means that the caller waits forever. The "checked" version reports such mistakes while the program runs. Look for early returns in the old code that do not call the handler.

### Exercise

An old class `Sensor` has a property `onValue: ((Int) -> Void)?` and calls it for each new value. Write `values()` that offers the same as an `AsyncStream` and removes the handler when the reader stops.

### Solution

```swift
@MainActor
final class Sensor {
    var onValue: ((Int) -> Void)?

    func values() -> AsyncStream<Int> {
        AsyncStream { continuation in
            onValue = { continuation.yield($0) }
            continuation.onTermination = { [weak self] _ in
                Task { @MainActor [weak self] in self?.onValue = nil }
            }
        }
    }
}
```

The sensor keeps the handler, and the handler keeps only the continuation, so nothing holds the sensor in a circle. Both nested closures name `self` as weak, because the outer one would otherwise hold it strongly. `onTermination` can run on any thread, so it jumps to the main actor before it changes the property.

### Key points

- `Sendable` marks types that are safe to share between tasks, and the compiler checks it.
- `@unchecked Sendable` silences the compiler and makes nothing safe.
- `for await` reads an async sequence, and an `AsyncStream` must be finished.
- A continuation must be resumed exactly once on every path.

### Questions

Question: Why is a struct with only strings and numbers Sendable, but a class with a changing property is not?
Answer: Each task gets its own copy of the struct, so nobody shares memory. A class instance is shared, and two tasks could change the property at the same time without protection.

Question: What does the Swift 6 language mode change?
Answer: Possible data races become compile errors, such as passing a non-Sendable object to another task or using a global variable that is not protected. Earlier modes only warn or say nothing.

Question: What happens if a continuation is never resumed?
Answer: The async function never returns, so the caller waits forever, and memory held by it is not freed. The checked version logs a message when the continuation is thrown away without a resume.

Question: When is @unchecked Sendable acceptable?
Answer: When the class protects its state in a way that the compiler cannot see, such as an internal lock around every access. The reason should be written next to it, because the compiler no longer helps.
