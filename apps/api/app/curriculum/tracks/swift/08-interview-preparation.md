---
title: Interview preparation
level: advanced
---

## Core questions and tricky code
Swift interviews have three parts. First come short questions about the language. Then you read a piece of code and say what it prints or why it is wrong. Then you write or design something. This lesson trains the first two.

### How to answer a short question

Say the definition in one sentence, then the reason, then one example or one limit. For "What is an optional?" a strong answer is: "An enum with the cases some and none, so a missing value is part of the type. The compiler forces me to handle it. I use guard let at the start of a function, and I avoid forced unwraps on outside data."

These topics come up in almost every interview:

| Topic | The sentence to have ready |
|---|---|
| struct or class | copy or share, struct by default, class for identity |
| ARC | counts strong references, frees at zero, cycles leak |
| weak or unowned | nil afterwards, or a crash if used too late |
| protocol extension | methods outside the protocol are chosen by declared type |
| `some` or `any` | one fixed type, or a box for many |
| escaping closure | runs after the function returned |
| actor | one task at a time, but others enter at an await |
| Sendable | safe to pass between tasks |
| copy on write | shared storage until a change |

### Puzzle 1: what does the closure see?

```swift
var steps: [() -> Int] = []
var total = 0
for index in 1...3 {
    total += index
    steps.append { index * 10 + total }
}
print(steps.map { $0() })
```

Output:
```text
[16, 26, 36]
```

`index` is a new constant in each round, so each closure has its own. `total` is one shared variable, and the closures run after the loop, when it is 6. Many people answer 11, 23, 36. To freeze the value, write `{ [total] in index * 10 + total }`.

### Puzzle 2: copies in a loop

```swift
struct Player {
    var name: String
    var score = 0
}

var players = [Player(name: "Ana"), Player(name: "Bo")]
for var player in players {
    player.score += 5
}
print(players.map(\.score))
for index in players.indices {
    players[index].score += 5
}
print(players.map(\.score))
```

Output:
```text
[0, 0]
[5, 5]
```

`for var player` gives you a copy of each struct. The array does not change. With a class, the first loop would have worked, since the copy would be a reference to the same object.

### Puzzle 3: which method runs?

```swift
class Base {
    func hello() -> String { "base" }
}

class Child: Base {
    override func hello() -> String { "child" }
}

protocol Named {}

extension Named {
    func label() -> String { "protocol" }
}

struct Item: Named {
    func label() -> String { "item" }
}

func show(_ value: some Named) -> String { value.label() }

let object: Base = Child()
print(object.hello(), Item().label(), show(Item()))
```

Output:
```text
child item protocol
```

A class method is found through the real object. `label` is not a requirement of `Named`, so inside `show`, Swift uses the version of the protocol extension, even with `some`. Add `func label() -> String` to the protocol, and the last word becomes "item".

### Puzzle 4: defer and the returned value

```swift
func next(_ value: inout Int) -> Int {
    defer { value += 1 }
    return value
}

var number = 5
print(next(&number), number)
print(next(&number), number)
```

Output:
```text
5 6
6 7
```

The result is worked out first, and then `defer` runs. The arguments of `print` are evaluated from left to right, so the second one sees the new value.

### Puzzle 5: optional in optional

```swift
let limits: [String: Int?] = ["a": 1, "b": nil]
print(limits["b"] == nil, limits["c"] == nil)
print(limits.count, limits.keys.sorted())
```

Output:
```text
false true
2 ["a", "b"]
```

The lookup gives an `Int??`. For "b", the key exists and its value is `nil`, which is not the same as no key. Avoid optional values in dictionaries.

### Small tasks that are often asked

Practice these without help: reverse the words of a sentence, find the first character that appears once, check brackets with an array as a stack, group words that are anagrams, write a least recently used cache, merge two sorted arrays, and write `map` and `filter` yourself.

### Exercise

Write `firstUnique(_ text: String) -> Character?`, which returns the first character that appears exactly once. Say how the time grows with the length.

### Solution

```swift
func firstUnique(_ text: String) -> Character? {
    var counts: [Character: Int] = [:]
    for character in text { counts[character, default: 0] += 1 }
    return text.first { counts[$0] == 1 }
}

print(firstUnique("swiss") ?? "-", firstUnique("aabb") ?? "-")
```

Output:
```text
w -
```

The function walks through the text twice, so the time grows in a straight line with the length. The second walk uses the text and not the dictionary, because a dictionary has no order. Comparing `counts[$0] == 1` works with the optional directly.

### Key points

- Answer with a definition, a reason and an example or a limit.
- Loop variables are new in each round, while outside variables are shared by all closures.
- `for var item in array` changes copies of structs, not the array.
- `defer` runs after the return value has been worked out.

### Questions

Question: Three closures are made in a loop and capture a variable declared outside the loop. What do they see?
Answer: The same variable, with its value at the time they run. The constant of the loop itself is new in each round, so each closure keeps its own. A capture list copies the outside value at creation.

Question: You change structs in a for loop, and the array stays the same. Why?
Answer: The loop gives a copy of each struct. Change the elements through their index, or build a new array with `map`.

Question: How do you find the first character without a repeat in linear time?
Answer: Count all characters in a dictionary in one pass, then walk through the text again and return the first with a count of one. The second pass goes over the text because dictionaries have no order.

Question: What is printed by a function that returns a value and has a defer block that changes that value?
Answer: The returned value is worked out before `defer` runs, so the caller gets the old value, while the variable itself has changed afterwards.

## Scenario questions with full answers
In a longer interview you get a situation without one right answer. The interviewer wants to see how you think: what you ask, what you check first, and which trade-offs you name. Speak your steps aloud. This lesson shows five such questions and how a strong answer is built.

### A steady way to answer

1. Repeat the problem in your own words and ask for the missing facts.
2. Say how you would measure or reproduce it.
3. Name the two or three most likely causes, the most likely first.
4. Give a fix, its cost, and how you would check that it worked.
5. Say how you would stop it from coming back.

### Scenario 1: memory grows

"Users open and close a chat screen. After an hour, the app uses 900 MB."

First, reproduce it: open and close the screen ten times and look at the memory graph. If ten chat objects are alive, they leak. The graph shows who holds them. The usual cause is a stored closure or a task that listens for messages and holds `self`. The fix is a weak capture, or cancelling the task when the screen closes. If only one object is alive, it is not a leak but growth: a cache without a limit or full-size pictures in memory. Then limit the cache and load smaller pictures. To prevent it, add a test that keeps a weak reference to the screen's model and expects `nil` after closing.

### Scenario 2: a crash that you cannot reproduce

"A few users crash in a dictionary update. The trace looks impossible."

A strange crash in a standard collection often points to a data race: two threads change the same dictionary. Turn on the Thread Sanitizer and run the tests and the app. Look for a shared class with a changing property. Then move the state into an actor, or on the main actor if it belongs to a screen. Turn on complete concurrency checking for that module, so that the compiler finds the next one. Adding a lock around one place only hides the problem if other places touch the same data.

### Scenario 3: design a loader for images

"Many rows show the same picture. Design the loader."

Ask first: how many pictures, how large, must they survive a restart? Then build it in layers. An actor holds a dictionary from address to a running task, so that ten rows cause one download. A memory cache with a size limit keeps finished pictures, and a disk cache serves the next start. Make the pictures small before you keep them. When a row disappears, it stops waiting. The download may go on if others wait for it. Limit the number of downloads at the same time. Test it with a fake network that counts its calls.

```swift
actor ImageLoader {
    private var tasks: [String: Task<[UInt8], Error>] = [:]
    private let fetch: @Sendable (String) async throws -> [UInt8]

    init(fetch: @escaping @Sendable (String) async throws -> [UInt8]) {
        self.fetch = fetch
    }

    func image(_ address: String) async throws -> [UInt8] {
        if let task = tasks[address] { return try await task.value }
        let task = Task { try await fetch(address) }
        tasks[address] = task
        do {
            return try await task.value
        } catch {
            tasks[address] = nil
            throw error
        }
    }
}

func demo() async throws {
    let loader = ImageLoader { address in Array(address.utf8) }
    async let first = loader.image("a.png")
    async let second = loader.image("a.png")
    let sizes = try await [first.count, second.count]
    print(sizes)
}

try await demo()
```

Output:
```text
[5, 5]
```

Mention the `catch`: a failed task must be removed, or the picture could never be loaded again.

### Scenario 4: move to the Swift 6 mode

"The app has 40 modules and many warnings about Sendable. How do you migrate?"

Not all at once. Start with modules that nothing else depends on being changed, usually the lowest ones: models and helpers. Turn on complete checking as warnings, fix them, then switch that module to the Swift 6 mode. Most models become Sendable structs. Classes for screens go to the main actor. Shared services become actors. For libraries that are not ready, use `@preconcurrency import` and note it. Do not write `@unchecked Sendable` just to reach zero warnings, because each one is a hidden data race until somebody proves otherwise. Agree that new code must follow the new rules from day one.

### Scenario 5: review this code

```swift
class Session {
    static var shared = Session()
    var token: String!

    func refresh(done: @escaping () -> Void) {
        Task {
            let (data, _) = try await URLSession.shared.data(from: refreshURL)
            token = String(data: data, encoding: .utf8)!
            done()
        }
    }
}
```

What a reviewer should say, the most serious first:

- `token` is written from a task and read from anywhere, so it is a data race. Make `Session` an actor.
- If the request fails, the task ends, `done` is never called, and the error is lost. Make `refresh` an `async throws` function.
- The status code is not checked, so an error page could become the token.
- Two forced unwraps can crash on outside data.
- Two calls at once refresh twice, and the second may make the first token invalid. Share the running task.
- `static var` can be replaced by anyone. It should be a `let`, and better, the session is passed in, so that tests can replace it.

### Exercise

You are asked: "Our function that builds a report is slow with 50,000 rows. What do you do?" Write your answer in five sentences.

### Solution

"First I ask how slow it is, how fast it must be, and I reproduce it with 50,000 rows in a release build. Then I record a time profile and look at where the time goes, instead of guessing. I expect a hidden square, such as `contains` on an array or a new array in each round, and I would replace it with a set, a dictionary or `append`. If the work is really needed, I move it off the main actor and show progress, so that the screen stays usable. Finally I add a performance test with many rows, so that we notice if it becomes slow again."

The answer names a target, a measurement, a likely cause, a fallback and a guard. It does not begin with a trick.

### Key points

- Ask for facts and measure before you name a cause.
- Memory growth is a leak only if objects stay alive that should be gone.
- A crash that makes no sense in a collection often means a data race.
- In a code review, name data races and lost errors before style.

### Questions

Question: How do you decide whether growing memory is a leak or a cache?
Answer: Open and close the screen several times and count the live objects in the memory graph. If old objects are alive and held by a cycle or a task, it is a leak. If a collection without a limit holds them on purpose, it is growth, and it needs a limit.

Question: Ten rows ask for the same image at the same time. How do you avoid ten downloads?
Answer: Keep the running task for each address in an actor, stored before the first await. Later callers find it and wait for the same result. Remove it if it fails, so that a retry is possible.

Question: How would you introduce strict concurrency checking in a large project?
Answer: Module by module, starting with the lowest ones. First as warnings, then as errors in the Swift 6 mode. Make models Sendable structs, put screen classes on the main actor, and avoid `@unchecked Sendable` as a shortcut.

Question: What is wrong with a completion handler that is not called on failure?
Answer: The caller waits forever, for example with a loading sign that never ends, and nobody learns the reason. An `async throws` function makes this mistake impossible, because it must return or throw.
