---
title: Memory, data and testing
level: intermediate
---

## Automatic reference counting
Every object you create takes memory, and somebody must give it back. Some languages stop the program now and then to look for unused objects. Swift does it differently. It counts, for each class instance, how many strong references point at it. When the count reaches zero, the object is freed at once. This is **automatic reference counting**, or ARC. The compiler inserts the counting code for you.

Only class instances, actors and closures are counted. Structs, enums and numbers are plain values and need no count of their own.

### Watch the count work

```swift
final class Node {
    let name: String

    init(_ name: String) {
        self.name = name
        print("\(name) created")
    }

    deinit { print("\(name) freed") }
}

var first: Node? = Node("a")
var second = first
first = nil
print("still used by second")
second = nil
print("end")
```

Output:
```text
a created
still used by second
a freed
end
```

`second = first` adds a reference, so there are two. After the first `nil` one is left, and the object stays. After the second there is none, and `deinit` runs immediately. The moment is predictable, so `deinit` can also close a file or stop a timer.

### The cycle problem

Counting has one weakness. If two objects hold each other, each count stays at one or more, even when nobody else can reach them. The memory **leaks**. This is a **strong reference cycle**, also called a retain cycle.

A person has a flat, and the flat knows its tenant. One of the two references must not count. A `weak` reference points at an object without keeping it alive. When the object is freed, the weak reference becomes `nil` by itself. So it must be an optional `var`.

```swift
final class Person {
    let name: String
    var flat: Flat?
    init(_ name: String) { self.name = name }
    deinit { print("\(name) freed") }
}

final class Flat {
    weak var tenant: Person?
    deinit { print("flat freed") }
}

var person: Person? = Person("Mina")
var flat: Flat? = Flat()
person?.flat = flat
flat?.tenant = person
print(flat?.tenant?.name ?? "empty")
person = nil
print(flat?.tenant?.name ?? "empty")
flat = nil
```

Output:
```text
Mina
Mina freed
empty
flat freed
```

Remove the word `weak`, and neither "freed" line appears.

### weak, unowned or strong

| Reference | Counts | When the object is gone | Use when |
|---|---|---|---|
| strong (default) | yes | cannot happen | this object owns the other |
| `weak` | no | becomes `nil` | the other may end first |
| `unowned` | no | using it stops the program | the other surely lives at least as long |

Think about **ownership**. A parent owns its children, so it holds them strongly. A child only points back, so its reference is weak. An object that reports to a delegate does not own the delegate, so that reference is weak too.

`unowned` avoids the optional. A credit card always belongs to a customer who outlives it, so `unowned let customer: Customer` is fair. If you are wrong, the program stops. When in doubt, use `weak`.

### What ARC costs

Each new strong reference to an object adds one to a counter, and the counter must be safe across threads, so this is not free. In very hot loops over many objects, the counting can show up in a profile. The answer is usually to use structs or arrays of plain values. Do not reach for `unowned` to save time.

A long chain can also surprise you. When the first item of a linked list with a million nodes is freed, it frees the next one, and so on, each inside the last. This can use up the stack. The standard collections do not have this problem.

### How to find leaks

- Add a `print` in `deinit` and check that it appears when a screen closes.
- In Xcode, the memory graph shows which objects are alive and who holds them.
- Instruments, the profiler that comes with Xcode, has tools for leaks and for memory growth.
- In a test, keep a weak reference to an object, drop the strong one, and check that the weak one is `nil`.

> Growing memory is not always a cycle. A cache or an array that never shrinks keeps objects alive in a perfectly normal way.

### Exercise

Write a class `Folder` with a name, a list of child folders and a reference to its parent. `add(_:)` puts a folder into another one. A property `path` gives text such as "home/docs/tax". The structure must not leak.

### Solution

```swift
final class Folder {
    let name: String
    private(set) var children: [Folder] = []
    private(set) weak var parent: Folder?

    init(_ name: String) { self.name = name }

    func add(_ child: Folder) {
        children.append(child)
        child.parent = self
    }

    var path: String {
        guard let parent else { return name }
        return parent.path + "/" + name
    }
}

let home = Folder("home")
let docs = Folder("docs")
let tax = Folder("tax")
home.add(docs)
docs.add(tax)
print(tax.path)
```

Output:
```text
home/docs/tax
```

Parents own children through the array. The way back is weak, so dropping `home` frees the whole tree when nobody else holds a part of it.

### Key points

- ARC frees an object as soon as its last strong reference is gone.
- Two objects that hold each other strongly are never freed.
- `weak` becomes `nil` when the object ends, and `unowned` stops the program if you use it too late.
- Owners hold strongly, and references back to the owner are weak.

### Questions

Question: How does ARC differ from garbage collection?
Answer: ARC counts references with code that the compiler inserts and frees an object at once when the count reaches zero. A garbage collector searches for unreachable objects from time to time. ARC is predictable, but it cannot free reference cycles by itself.

Question: What is the difference between weak and unowned?
Answer: Neither keeps the object alive. A weak reference is an optional that becomes nil when the object is freed. An unowned reference is not checked by you, and using it after the object is gone stops the program.

Question: Why are delegates usually weak?
Answer: The delegate, such as a screen, often owns the object that reports to it. A strong reference back would make a cycle, and neither would be freed.

Question: Can structs create reference cycles?
Answer: Not alone, because they are copied and not counted. But a struct can hold a class instance or a closure, and through those it can be part of a cycle.

## Closures and reference cycles
The most common leak in real Swift code is not two classes that point at each other. It is an object that stores a closure, while the closure uses the object. This lesson shows how to see it, how to fix it, and when no fix is needed.

### The leak

A closure captures what it uses, and by default it does so strongly. If the object also holds the closure, you have a circle: object, closure, object.

```swift
final class Player {
    let name: String
    var onStop: (() -> Void)?

    init(name: String) { self.name = name }

    func prepare(safe: Bool) {
        if safe {
            onStop = { [weak self] in print("stop", self?.name ?? "-") }
        } else {
            onStop = { print("stop", self.name) }
        }
    }

    deinit { print("\(name) freed") }
}

for safe in [false, true] {
    var player: Player? = Player(name: safe ? "two" : "one")
    player?.prepare(safe: safe)
    player?.onStop?()
    player = nil
}
```

Output:
```text
stop one
stop two
two freed
```

Player "one" is never freed. In the safe version, the capture list `[weak self]` makes the captured reference weak. Inside the closure, `self` is then an optional.

Swift helps a little. In an escaping closure you must write `self.` before a property of a class, so that you notice the capture. It does not warn about the cycle itself.

### The usual form

If the closure does more than one step, unwrap once at the top:

```swift
loader.load { [weak self] text in
    guard let self else { return }
    self.title = text
    self.isLoading = false
}
```

After the `guard`, `self` is a strong reference until the closure ends, so the object cannot disappear halfway. It does not cause a leak, because it lasts only for this one run.

### When you do not need weak

Writing `[weak self]` everywhere is a habit, not an understanding. Ask one question: **does something that lives long hold this closure?**

- `items.map { self.format($0) }` runs at once and is not kept. No cycle is possible.
- A closure that runs once, such as an animation or one network reply, holds `self` until it has run. This is no lasting cycle. The object may only live a little longer.
- A closure that is stored in the object itself, or in something that the object owns, such as a timer, a subscription or a child object, makes a cycle. Here you need `weak`.

With a repeating timer the rule is stricter. The system holds the timer, and the timer holds the closure. Even without a cycle, a strong `self` keeps the object alive until you stop the timer.

There is a cost to too many weak references: work may be skipped silently. If a "save" closure captures `self` weakly and the screen closes, nothing is saved. Capture what you really need instead.

### Capture less

Often the closure needs one value and not the whole object. Copy it in the capture list:

```swift
final class Report {
    var title = "May"
    var onPrint: (() -> String)?

    func prepare() {
        onPrint = { [title] in "Report \(title)" }
    }

    deinit { print("freed") }
}

var report: Report? = Report()
report?.prepare()
let saved = report?.onPrint
report = nil
print(saved?() ?? "nothing")
```

Output:
```text
freed
Report May
```

The closure holds a string and not the report. It works after the report is gone, but it does not see later changes of the title.

### Three hidden captures

**A method used as a closure.** `onStop = stopAll` looks harmless, but `stopAll` is a method, so the closure holds `self` strongly. Write `onStop = { [weak self] in self?.stopAll() }`.

**Nested closures.** If only the inner closure says `[weak self]`, the outer one must capture `self` to be able to hand it on, and it does so strongly. Put the capture list on the outermost closure that is stored.

**Tasks.** `Task { await self.refresh() }` holds `self` until the work ends. For a short request this is fine. For an endless loop, such as listening to updates, the object is never freed. Then use `[weak self]` and unwrap inside the loop, or cancel the task when the screen closes. The chapter on concurrency explains tasks.

### Exercise

This class leaks. Say why, and change one line to fix it.

```swift
final class Ticker {
    var count = 0
    var steps: [() -> Void] = []

    func start() {
        steps.append { self.count += 1 }
    }

    deinit { print("ticker freed, count \(count)") }
}
```

### Solution

The ticker owns the array, the array holds the closure, and the closure holds the ticker. The fix makes the last link weak:

```swift
final class Ticker {
    var count = 0
    var steps: [() -> Void] = []

    func start() {
        steps.append { [weak self] in self?.count += 1 }
    }

    deinit { print("ticker freed, count \(count)") }
}

var ticker: Ticker? = Ticker()
ticker?.start()
ticker?.steps.forEach { $0() }
ticker = nil
```

Output:
```text
ticker freed, count 1
```

`self?.count += 1` does nothing if the ticker is gone. The leak was easy to miss, because the closure sits inside an array and not directly in a property.

### Key points

- A stored closure that uses `self` strongly makes a cycle with its owner.
- `[weak self]` with `guard let self` is the usual fix.
- Closures that run once and are not kept need no weak reference.
- A method passed as a closure and the outer one of two nested closures also hold `self`.

### Questions

Question: How can a closure cause a memory leak in Swift, and how do you prevent it?
Answer: If an object stores a closure and the closure holds `self` strongly, each keeps the other alive and neither is freed. Capture `self` weakly, or capture only the values that the closure needs.

Question: Do you need weak self in a closure passed to map?
Answer: No. `map` uses the closure during the call and does not keep it, so no cycle can form. Weak captures matter for closures that are stored or that live long.

Question: What does guard let self at the top of a closure do?
Answer: It turns the weak reference into a strong one for this run of the closure. The object stays alive until the closure ends, so all steps run or none do, and it causes no lasting cycle.

Question: You assign a method of the same object to a stored closure property. Is that safe?
Answer: No. The method reference holds the object strongly, so the object keeps itself alive. Wrap the call in a closure with `[weak self]`.

## JSON, files and dates with Foundation
Swift's own library covers numbers, text and collections. For files, dates, web requests and JSON you import **Foundation**. It is part of Apple systems, and the Swift toolchain for Linux and Windows includes a version too.

### JSON with Codable

`Codable` is the pair `Encodable` and `Decodable`. If all properties of a type are codable, the compiler writes the code for you.

```swift
import Foundation

struct Product: Codable {
    let id: Int
    let title: String
    let inStock: Bool
    let oldPrice: Double?

    enum CodingKeys: String, CodingKey {
        case id, title
        case inStock = "in_stock"
        case oldPrice = "old_price"
    }
}

let json = """
    [{"id": 1, "title": "Lamp", "in_stock": true, "old_price": 19.5},
     {"id": 2, "title": "Desk", "in_stock": false}]
    """
let products = try JSONDecoder().decode([Product].self, from: Data(json.utf8))
for item in products { print(item.title, item.inStock, item.oldPrice ?? 0) }

let encoder = JSONEncoder()
encoder.outputFormatting = .sortedKeys
let data = try encoder.encode(products[1])
print(String(decoding: data, as: UTF8.self))
```

Output:
```text
Lamp true 19.5
Desk false 0.0
{"id":2,"in_stock":false,"title":"Desk"}
```

`[Product].self` names the type to build. The enum `CodingKeys` maps your names to the names in the file. If the only difference is `snake_case`, you can leave it out and set `decoder.keyDecodingStrategy = .convertFromSnakeCase`. A key that may be missing needs an optional property. Keys in the JSON that you do not list are ignored.

> A default value such as `var inStock = true` does not help with a missing key. The generated code still expects the key and throws. Use an optional, or write `init(from:)` yourself and call `decodeIfPresent`.

### When decoding fails

Servers change, and the error tells you exactly what was wrong. Do not hide it behind `try?`.

```swift
import Foundation

struct City: Decodable {
    let name: String
    let people: Int
}

for text in [#"{"name": "Pune"}"#, #"{"name": "Oslo", "people": "many"}"#] {
    do {
        let city = try JSONDecoder().decode(City.self, from: Data(text.utf8))
        print(city.name)
    } catch DecodingError.keyNotFound(let key, _) {
        print("missing key: \(key.stringValue)")
    } catch DecodingError.typeMismatch(_, let context) {
        let path = context.codingPath.map { $0.stringValue }
        print("wrong type at: \(path.joined(separator: "."))")
    }
}
```

Output:
```text
missing key: people
wrong type at: people
```

Two more cases exist: `valueNotFound` for a `null` where a value was needed, and `dataCorrupted` for text that is not JSON.

A useful habit is to keep two types. One mirrors the JSON of the server. The other is the clean type that your app uses. A small function turns the first into the second. If the server changes a name, only one place changes.

### Files

```swift
import Foundation

let folder = FileManager.default.temporaryDirectory
let file = folder.appendingPathComponent("notes-demo.txt")
try "first\nsecond".write(to: file, atomically: true, encoding: .utf8)
let text = try String(contentsOf: file, encoding: .utf8)
print(text.split(separator: "\n").count)
try FileManager.default.removeItem(at: file)
print(FileManager.default.fileExists(atPath: file.path))
```

Output:
```text
2
false
```

`atomically: true` writes to a new file first and then swaps it in. If the program stops halfway, the old file is still whole. Do not check with `fileExists` before you read. The file can vanish between the two steps. Read it and handle the error.

### Dates

A `Date` is a point in time, the same for everybody. It has no time zone and no "day". Days and months come from a `Calendar` with a time zone.

```swift
import Foundation

var calendar = Calendar(identifier: .gregorian)
calendar.timeZone = TimeZone(secondsFromGMT: 0)!
let start = calendar.date(from: DateComponents(year: 2026, month: 1, day: 31))!
let next = calendar.date(byAdding: .month, value: 1, to: start)!
let parts = calendar.dateComponents([.year, .month, .day], from: next)
print(parts.year!, parts.month!, parts.day!)
print(calendar.dateComponents([.day], from: start, to: next).day!)
```

Output:
```text
2026 2 28
28
```

One month after January 31 is February 28. Never add `30 * 24 * 60 * 60` seconds to mean a month, and never add 86,400 to mean a day, because some days have 23 or 25 hours.

For JSON, set `decoder.dateDecodingStrategy = .iso8601`. If you parse a fixed format with `DateFormatter`, set its locale to `en_US_POSIX`. Otherwise the settings of the user's phone can break it. To show a date to a person, do the opposite and follow their settings: `date.formatted(date: .abbreviated, time: .shortened)`.

### Web requests

`URLSession` loads data. The call `try await URLSession.shared.data(from: url)` gives the bytes and a response. A status such as 404 is not a thrown error, so check `statusCode` yourself. On Linux, also import `FoundationNetworking`. The SwiftUI course uses this in full.

### Exercise

Decode `{"name": "Mina", "tags": null}` into a struct with a `name` and a non-optional array `tags`, which is empty when the key is missing or null.

### Solution

```swift
import Foundation

struct Profile: Decodable {
    let name: String
    let tags: [String]

    enum CodingKeys: String, CodingKey { case name, tags }

    init(from decoder: Decoder) throws {
        let box = try decoder.container(keyedBy: CodingKeys.self)
        name = try box.decode(String.self, forKey: .name)
        tags = try box.decodeIfPresent([String].self, forKey: .tags) ?? []
    }
}

for text in [#"{"name": "Mina", "tags": null}"#, #"{"name": "Ravi"}"#] {
    let profile = try JSONDecoder().decode(Profile.self, from: Data(text.utf8))
    print(profile.name, profile.tags.count)
}
```

Output:
```text
Mina 0
Ravi 0
```

`decodeIfPresent` gives `nil` for a missing key and for null, and `??` turns it into an empty array. A wrong type still throws, as it should.

### Key points

- `Codable` types get their JSON code from the compiler, and `CodingKeys` maps names.
- A missing key throws unless the property is optional or you decode it by hand.
- Write files atomically, and read them without checking first.
- A `Date` has no time zone. Use a `Calendar` for days and months.

### Questions

Question: A server stops sending one key, and the whole list fails to decode. How do you make it robust?
Answer: Make the property optional, or write `init(from:)` with `decodeIfPresent` and a default. Also log the `DecodingError`, because it names the key and the path, instead of hiding it with `try?`.

Question: Why is it wrong to add 86,400 seconds to get the same time tomorrow?
Answer: When clocks change, a day has 23 or 25 hours. `Calendar.date(byAdding: .day, value: 1, to: date)` respects the time zone and its changes.

Question: Why separate the type that decodes JSON from the type the app uses?
Answer: The JSON type follows the server, with its names, optionals and text dates. The app type can have correct names and strict values. A change on the server then touches only the conversion.

Question: Does URLSession throw for a 500 status?
Answer: No. It throws when no answer arrives, for example without a network. A reply with an error status is a normal response, so the code must check `statusCode`.

## Testing and debugging Swift code
You change one line, and something far away breaks. Automatic tests tell you within seconds. Swift has two test libraries. **Swift Testing** is the newer one and comes with current toolchains. **XCTest** is older and still needed for tests that press buttons in an app. Learn the first, and be able to read the second.

### A first test

Say your package has a function `parsePrice(_:)` that turns "12.50" into 1250 cents and throws for bad input.

```swift
import Testing
@testable import Shop

@Suite("Prices")
struct PriceTests {
    @Test func readsCents() throws {
        let cents = try parsePrice("12.50")
        #expect(cents == 1250)
    }

    @Test("Refuses bad input", arguments: ["", "tea", "-1", "1.2.3"])
    func refuses(text: String) {
        #expect(throws: PriceError.self) {
            try parsePrice(text)
        }
    }
}
```

A test is a function marked `@Test`. `#expect` checks a condition, and on failure it shows both sides of the comparison. The second test is **parameterized**: it runs once for each argument, and each run is reported alone. `@testable import` lets the test see `internal` code. You run everything with `swift test` or in Xcode.

A suite is usually a struct. Swift creates a new one for each test, so tests do not share state. Put common set-up into `init`. If a value must exist for the rest of the test to make sense, use `#require`, which stops the test:

```swift
@Test func firstItemIsCheapest() throws {
    let first = try #require(catalog.sorted().first)
    #expect(first.cents == 90)
}
```

Tests in Swift Testing run at the same time by default. Two tests that write the same file will disturb each other. Give each its own folder, or mark the suite `.serialized`.

### The same in XCTest

```swift
import XCTest
@testable import Shop

final class PriceXCTests: XCTestCase {
    func testReadsCents() throws {
        XCTAssertEqual(try parsePrice("12.50"), 1250)
    }

    func testRefusesText() {
        XCTAssertThrowsError(try parsePrice("tea"))
    }
}
```

| Task | Swift Testing | XCTest |
|---|---|---|
| Mark a test | `@Test` | name starts with `test` |
| Check | `#expect(a == b)` | `XCTAssertEqual(a, b)` |
| Stop if missing | `try #require(x)` | `try XCTUnwrap(x)` |
| Set up | `init` | `setUp()` |
| Many inputs | `arguments:` | a loop by hand |
| Buttons and screens | not supported | `XCUIApplication` |
| Speed measurements | not supported | `measure { }` |

### Code that can be tested

A function that reads the clock, the network and a global variable is hard to test. Pass such things in.

```swift
protocol Clock {
    func hour() -> Int
}

struct FixedClock: Clock {
    let value: Int
    func hour() -> Int { value }
}

struct Greeter {
    let clock: any Clock

    func text(for name: String) -> String {
        clock.hour() < 12 ? "Good morning, \(name)" : "Hello, \(name)"
    }
}

print(Greeter(clock: FixedClock(value: 9)).text(for: "Mina"))
print(Greeter(clock: FixedClock(value: 15)).text(for: "Mina"))
```

Output:
```text
Good morning, Mina
Hello, Mina
```

The app passes a clock that asks the system. The test passes a fixed one, a **stub**. This is **dependency injection**: a type receives what it needs instead of creating it. For one function, a closure such as `hour: () -> Int` is enough, and no protocol is needed.

Test the rules and the borders: zero, one and many, empty text, the first value that is refused, each error. When you fix a bug, write the failing test first. Do not test private details, because such tests break with every clean-up.

An `async` test is just marked `async`, and it uses `await`. Never wait with a fixed sleep. Wait for the result itself.

### Debugging

Read a crash from the bottom of the message to your own code. Common messages are "Unexpectedly found nil while unwrapping an Optional value", "Index out of range" and "Arithmetic operation results in an overflow". Each names the line in a debug build.

In Xcode, click next to a line to set a **breakpoint**. The program stops there. In the console, `p name` shows a value, `po object` its description, `bt` the chain of calls, `n` runs the next line and `c` goes on. A breakpoint can have a condition, such as `index == 40`, or print a message without stopping.

`dump(value)` prints a value with everything inside it. For messages that stay in the code, use `Logger` from the `os` module on Apple systems instead of `print`. It has levels and can hide private data.

Two checks find mistakes that tests alone may miss. Run your tests with the **Thread Sanitizer** for data races and the **Address Sanitizer** for memory errors in unsafe code: `swift test --sanitize=thread`.

### Exercise

`Cart.checkout()` calls a payment server. Design it so that a test can check two things without a network: the right amount is sent, and a refused payment keeps the items.

### Solution

```swift
protocol PaymentService {
    func pay(cents: Int) throws
}

struct Refused: Error {}

final class FakePayment: PaymentService {
    var amounts: [Int] = []
    var refuses = false

    func pay(cents: Int) throws {
        amounts.append(cents)
        if refuses { throw Refused() }
    }
}

struct Cart {
    var prices: [Int]

    mutating func checkout(with service: any PaymentService) throws {
        try service.pay(cents: prices.reduce(0, +))
        prices.removeAll()
    }
}

let payment = FakePayment()
payment.refuses = true
var cart = Cart(prices: [250, 100])
try? cart.checkout(with: payment)
print(payment.amounts, cart.prices.count)
```

Output:
```text
[350] 2
```

The fake records what it was asked to do. The items are removed only after the payment, so a refusal leaves them in place. In a real test, both prints become `#expect` lines.

### Key points

- `@Test`, `#expect` and `#require` are the core of Swift Testing, and arguments run one test on many inputs.
- XCTest is still used for user interface tests and speed measurements.
- Pass in clocks, services and storage, so that tests can use simple replacements.
- `p`, `po` and `bt` are the most useful commands in the debugger.

### Questions

Question: What is the difference between #expect and #require?
Answer: `#expect` records a failure, and the test goes on. `#require` throws, so the test stops. It can also unwrap an optional, which makes it the right choice when later lines need the value.

Question: How do you test code that depends on the current time?
Answer: Do not read the system clock inside the code. Pass in a clock or a closure. The test gives a fixed time, so the result is always the same.

Question: Tests pass alone but fail together. What do you suspect?
Answer: Shared state, such as a file, a singleton or stored defaults. Swift Testing runs tests in parallel, which makes this visible. Give each test its own objects and folders, or run that suite serially as a last resort.
