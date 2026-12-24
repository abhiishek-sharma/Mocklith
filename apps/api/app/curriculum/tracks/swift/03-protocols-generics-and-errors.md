---
title: Protocols, generics and errors
level: intermediate
---

## Inheritance, protocols and extensions
Different types often share an ability. An invoice, a photo and a contact can all be exported. You want one piece of code that works with all of them. Swift gives you two ways: a class can **inherit** from another class, and any type can adopt a **protocol**. Swift code prefers the second, and this lesson shows why.

### Inheritance in short

```swift
class Document {
    let title: String
    init(title: String) { self.title = title }
    func summary() -> String { title }
}

final class Invoice: Document {
    let total: Int

    init(title: String, total: Int) {
        self.total = total
        super.init(title: title)
    }

    override func summary() -> String {
        super.summary() + ", total \(total)"
    }
}

let items: [Document] = [
    Document(title: "Notes"), Invoice(title: "March", total: 90),
]
for item in items {
    print(item.summary())
    if let invoice = item as? Invoice { print("due: \(invoice.total)") }
}
```

Output:
```text
Notes
March, total 90
due: 90
```

A subclass gets everything from its parent. `override` replaces a method, and the compiler insists on the word, so you cannot replace one by accident. `super` calls the parent's version. The array holds `Document`, but the right method runs for each object.

`as?` tries to convert to a more specific type and gives an optional. `as!` stops the program if it fails. `is` only asks. `final` forbids subclasses. Write it on every class that is not designed for them.

Inheritance has limits. A class has one parent. Structs and enums cannot take part. And a change in the parent can break its children.

### A protocol describes an ability

A **protocol** lists what a type must offer, without saying how.

```swift
protocol Exportable {
    var name: String { get }
    func export() -> String
}

extension Exportable {
    func export() -> String { "file: \(name)" }
}

struct Photo: Exportable {
    let name: String
}

struct Contact {
    let first: String
    let phone: String
}

extension Contact: Exportable {
    var name: String { first }
    func export() -> String { "\(first) <\(phone)>" }
}

let things: [any Exportable] = [
    Photo(name: "sea"), Contact(first: "Lena", phone: "555-0100"),
]
for thing in things { print(thing.export()) }
```

Output:
```text
file: sea
Lena <555-0100>
```

`{ get }` means that the property can be read. A type may offer it as a stored or a computed property. A **protocol extension** gives a default version, which `Photo` uses. `any Exportable` is the type for "some value that adopts this protocol". The next lesson looks at it closely.

An **extension** adds methods, computed properties and protocols to an existing type, even one that you did not write, such as `Int`. It cannot add stored properties. Many teams write one extension per protocol, which keeps a type tidy.

### The trap with default methods

If a method is only in the extension and not listed in the protocol, Swift chooses the version from the declared type of the variable, not from the real value.

```swift
protocol Report {
    func title() -> String
}

extension Report {
    func title() -> String { "Untitled" }
    func footer() -> String { "End" }
}

struct Sales: Report {
    func title() -> String { "Sales" }
    func footer() -> String { "Private" }
}

let sales = Sales()
let report: any Report = sales
print(report.title(), sales.title())
print(report.footer(), sales.footer())
```

Output:
```text
Sales Sales
End Private
```

`title` is a requirement of the protocol, so the real type decides. `footer` is not, so a value known only as `Report` uses the default. List every method in the protocol that types should be able to replace.

### Common uses

- **Swapping parts for tests.** A screen that needs data takes `any OrderSource`. The app passes the network version, and a test passes a simple one with fixed data.
- **Delegates.** An object reports events to another one through a protocol, for example "the download finished". The reference to a delegate is usually `weak`, for reasons the chapter on memory explains. Such a protocol is limited to classes: `protocol DownloadDelegate: AnyObject`.
- **Several abilities.** `any Exportable & Hashable` asks for both. A protocol can also build on another one: `protocol Shareable: Exportable`.

Do not write a protocol for a type that has only one version and needs no replacement in tests. It adds a file and answers no question.

### Exercise

Write a protocol `Priced` with a readable property `cents`. Give every priced thing a method `label()` that returns text such as "2.50". Adopt it in a struct `Tea` with a fixed price of 250 and in a struct `Bundle` that holds several priced things.

### Solution

```swift
protocol Priced {
    var cents: Int { get }
}

extension Priced {
    func label() -> String {
        let rest = cents % 100
        return "\(cents / 100).\(rest < 10 ? "0" : "")\(rest)"
    }
}

struct Tea: Priced {
    let cents = 250
}

struct Bundle: Priced {
    let parts: [any Priced]
    var cents: Int { parts.reduce(0) { $0 + $1.cents } }
}

print(Tea().label())
print(Bundle(parts: [Tea(), Tea(), Bundle(parts: [Tea()])]).label())
```

Output:
```text
2.50
7.50
```

`Bundle` is priced itself, so a bundle can contain another bundle. `label` is meant to be the same for all types, so it can stay out of the protocol.

### Key points

- Any type can adopt a protocol, and only classes can inherit.
- A protocol extension gives default code to all types that adopt the protocol.
- Methods that are only in the extension are chosen by the declared type, so list replaceable methods in the protocol.
- Mark classes `final` unless they are designed for subclasses.

### Questions

Question: Your type has its own version of a method, but the default from the protocol extension runs. Why?
Answer: The method exists only in the extension and is not listed in the protocol. Swift then picks it from the declared type, so a value held as the protocol uses the default. Add the method to the protocol to fix it.

Question: Why does Swift code prefer protocols over base classes?
Answer: Structs and enums can adopt them, a type can adopt many, and code shared through extensions does not tie types to one parent. Protocols also make it easy to pass a simple replacement in a test.

Question: What is the difference between as?, as! and as?
Answer: `as?` tries a conversion and gives an optional. `as!` forces it and stops the program if the type is wrong. Plain `as` is for conversions that always work, such as from a subclass to its parent.

Question: What can an extension not do?
Answer: It cannot add stored properties and cannot override existing methods. It can add methods, computed properties, initializers, nested types and protocol conformances.

## Generics, some and any
You write a function that finds the largest number in an array of `Int`. Then you need it for `Double`, then for dates. The code is the same, and only the type changes. **Generics** let you write it once and keep full type checks.

### A type as a parameter

```swift
func largest<T: Comparable>(_ items: [T]) -> T? {
    guard var best = items.first else { return nil }
    for item in items where item > best { best = item }
    return best
}

struct Stack<Element> {
    private var items: [Element] = []
    var top: Element? { items.last }

    mutating func push(_ item: Element) { items.append(item) }
    mutating func pop() -> Element? { items.popLast() }
}

print(largest([4, 9, 2]) ?? 0, largest(["fig", "pear"]) ?? "")
var stack = Stack<String>()
stack.push("a")
stack.push("b")
print(stack.pop() ?? "empty", stack.top ?? "empty")
```

Output:
```text
9 pear
b a
```

`T` stands for a type that the caller decides. Without a limit, you could do almost nothing with a `T`, because Swift knows nothing about it. The **constraint** `T: Comparable` promises that `>` works. `Array<Int>` and `Optional<String>` are generic types of the standard library, and `[Int]` and `String?` are short forms.

### Extensions with conditions

You can add abilities only for some element types.

```swift
extension Array where Element == Int {
    var average: Double {
        isEmpty ? 0 : Double(reduce(0, +)) / Double(count)
    }
}

struct Pair<Value> {
    let left: Value
    let right: Value
}

extension Pair: Equatable where Value: Equatable {}

print([1, 2, 6].average)
print(Pair(left: 1, right: 2) == Pair(left: 1, right: 2))
```

Output:
```text
3.0
true
```

`["a"].average` does not compile. A pair is `Equatable` only when its values are. This is called **conditional conformance**.

### Protocols with an associated type

A protocol can leave a type open and let each adopting type fill it in.

```swift
protocol Source {
    associatedtype Item
    var items: [Item] { get }
}

extension Source where Item: CustomStringConvertible {
    func text() -> String {
        items.map(\.description).joined(separator: ", ")
    }
}

struct Ports: Source {
    let items = [80, 443]
}

print(Ports().text())
```

Output:
```text
80, 443
```

For `Ports`, Swift sees that `Item` is `Int`. The standard library uses this everywhere: every `Collection` has an associated `Element`.

### some and any

Both words let you write code against a protocol without naming the exact type. They mean different things.

- `some Priced` is **one specific type**. The compiler knows it, even if the reader does not. Calls are direct and can be optimized. In a parameter, it is a short way to write a generic: `func show(_ item: some Priced)`.
- `any Priced` is a **box** that can hold any type that adopts the protocol, a different one each time. Swift finds the method through a table while the program runs, and larger values are stored on the heap.

```swift
protocol Priced {
    var price: Int { get }
}

struct Book: Priced { let price = 12 }
struct Pen: Priced { let price = 3 }

func totalOfOneType(_ items: [some Priced]) -> Int {
    items.reduce(0) { $0 + $1.price }
}

func totalOfMixed(_ items: [any Priced]) -> Int {
    items.reduce(0) { $0 + $1.price }
}

func cheapest() -> some Priced { Pen() }

print(totalOfOneType([Book(), Book()]))
print(totalOfMixed([Book(), Pen()]))
print(cheapest().price)
```

Output:
```text
24
15
3
```

`cheapest` hides its exact type from the caller, which is called an **opaque type**. It must return the same type on every path. If it returned a book in one case and a pen in another, it would need `any Priced`. App code uses this form for screens: `some View`.

| Question | `some P` | `any P` |
|---|---|---|
| Can a list mix types? | no | yes |
| Is the type fixed? | yes, chosen once | no, may change |
| Cost of a call | low | a lookup at run time |
| Good for | parameters, results | mixed collections, stored parts that vary |

Start with a concrete type. Move to `some` when several types should work. Use `any` when you really need to mix or replace values at run time.

A protocol can name its main associated type, and then you can fix it in short form: `some Collection<Int>` accepts an array, a slice or a set of numbers.

### Exercise

Write a generic function `split(_:where:)`. It takes an array of any type and a test, and returns a tuple with the items that pass and the items that do not. Try it with the numbers 1 to 5 and "is even".

### Solution

```swift
func split<T>(_ items: [T], where test: (T) -> Bool) -> (yes: [T], no: [T]) {
    var yes: [T] = [], no: [T] = []
    for item in items {
        if test(item) { yes.append(item) } else { no.append(item) }
    }
    return (yes, no)
}

let parts = split([1, 2, 3, 4, 5]) { $0.isMultiple(of: 2) }
print(parts.yes, parts.no)
```

Output:
```text
[2, 4] [1, 3, 5]
```

No constraint is needed, because the function never looks inside an item. The closure does that. Calling `filter` twice would also work but would run the test twice per item.

### Key points

- A generic function or type takes a type as a parameter, and constraints say what that type can do.
- An associated type is a type that each adopter of a protocol fills in.
- `some P` is one fixed type that the compiler knows. `any P` is a box for different types.
- Prefer a concrete type, then `some`, then `any`.

### Questions

Question: What does any Priced cost compared with some Priced, and when is it worth it?
Answer: `any` stores the value in a box and finds methods at run time, so it is slower and may use extra memory. It is worth it when one collection or property must hold different types at the same time.

Question: Why use a generic function instead of parameters of type Any?
Answer: With `Any`, the compiler forgets the type, so you must cast and mistakes appear at run time. A generic keeps the type: the result of `largest([Int])` is an `Int?`, and wrong calls do not compile.

Question: What is an opaque result type?
Answer: A result written as `some P`. The function returns one fixed type and hides its name from the caller. The caller can use it through the protocol, and the compiler still knows the real type.

Question: What is conditional conformance?
Answer: A generic type adopts a protocol only when its type parameter meets a condition. For example, an array is Equatable only if its elements are Equatable.

## Equality, hashing, order and sequences
Much of Swift's convenience comes from a few small protocols. Adopt them, and your own type works with `==`, sorting, sets, printing and `for` loops. Interviews ask about them often, because they show whether you understand value and identity.

### Equatable and Hashable

For a struct whose properties are all `Equatable`, you only name the protocol. The compiler writes `==` and compares all properties. The same holds for `Hashable` and for enums. A class must write them itself.

Sometimes comparing everything is wrong. A user is the same user after a change of name:

```swift
struct User: Hashable {
    let id: Int
    var name: String

    static func == (left: User, right: User) -> Bool {
        left.id == right.id
    }

    func hash(into hasher: inout Hasher) {
        hasher.combine(id)
    }
}

var team: Set = [User(id: 1, name: "Mina")]
let result = team.insert(User(id: 1, name: "Mina L."))
print(result.inserted, result.memberAfterInsert.name, team.count)
```

Output:
```text
false Mina 1
```

`Hashable` includes `Equatable`, and the two must agree: **equal values must have equal hashes**. If you compare by `id` but hash the name as well, the set looks in the wrong place and holds duplicates. Different values may share a hash, which is only slower.

> Comparing only the id has a price. Code that checks "did anything change?" with `==`, such as a user interface, will miss a new name. Often it is better to keep the full comparison and to use the id where you mean identity.

Hash values differ in each run of a program, so never store them.

### Comparable and text form

`Comparable` needs only `<`. From it you get `>`, `sorted()`, `min()`, `max()` and ranges.

```swift
struct Version: Comparable, CustomStringConvertible {
    let major: Int
    let minor: Int

    var description: String { "\(major).\(minor)" }

    static func < (left: Version, right: Version) -> Bool {
        (left.major, left.minor) < (right.major, right.minor)
    }
}

let versions = [
    Version(major: 2, minor: 10), Version(major: 1, minor: 9),
    Version(major: 2, minor: 9),
]
print(versions.sorted())
print(versions[0] > versions[2], "2.10" > "2.9")
```

Output:
```text
[1.9, 2.9, 2.10]
true false
```

Comparing two tuples compares the first parts, and the second parts only if the first are equal. This is the shortest correct way to sort by several properties. As strings, "2.10" comes before "2.9", which is the bug that this type avoids. `CustomStringConvertible` decides how the value looks in `print` and in `"\(value)"`.

### Sequence and Collection

A `for` loop works with every **Sequence**. A sequence gives an **iterator**, which returns the next item until it returns `nil`.

```swift
struct Countdown: Sequence, IteratorProtocol {
    var current: Int

    mutating func next() -> Int? {
        guard current > 0 else { return nil }
        let value = current
        current -= 1
        return value
    }
}

for number in Countdown(current: 2) { print(number) }
print(Countdown(current: 6).filter { $0.isMultiple(of: 2) })
print(Array(Countdown(current: 5).prefix(2)))
```

Output:
```text
2
1
[6, 4, 2]
[5, 4]
```

You wrote one method and received `map`, `filter`, `contains`, `prefix` and many more. A sequence may be endless and may be readable only once. A **Collection** promises more: it is finite, you can go through it again, and it has indices and a `count`. Arrays, dictionaries, sets, strings and ranges are collections. For quick cases there are ready functions, such as `sequence(first: 1) { $0 * 2 }` for an endless series of powers of two.

### Operators and other small protocols

You can give your type operators, if the meaning is clear to everyone.

```swift
struct Money: Hashable {
    var cents: Int

    static func + (left: Money, right: Money) -> Money {
        Money(cents: left.cents + right.cents)
    }
}

print((Money(cents: 250) + Money(cents: 99)).cents)
```

Output:
```text
349
```

| Protocol | You write | You get |
|---|---|---|
| `Equatable` | often nothing | `==`, `contains` |
| `Hashable` | often nothing | sets, dictionary keys |
| `Comparable` | `<` | sorting, ranges |
| `Identifiable` | `id` | lists in user interfaces |
| `CustomStringConvertible` | `description` | readable text |
| `CaseIterable` | nothing, for simple enums | `allCases` |
| `Codable` | often nothing | JSON in and out |
| `Sequence` | `next()` | `for`, `map`, `filter` |
| `ExpressibleByStringLiteral` | an initializer | a value from a literal |

### Exercise

Write a struct `Task` with `title`, `priority` (a higher number is more urgent) and `day`. Make it `Comparable`, so that the most urgent task comes first and tasks with equal priority are ordered by day.

### Solution

```swift
struct Task: Comparable {
    let title: String
    let priority: Int
    let day: Int

    static func < (left: Task, right: Task) -> Bool {
        (right.priority, left.day) < (left.priority, right.day)
    }
}

let tasks = [
    Task(title: "call", priority: 1, day: 2),
    Task(title: "pay", priority: 5, day: 9),
    Task(title: "ship", priority: 5, day: 3),
]
print(tasks.sorted().map(\.title))
```

Output:
```text
["ship", "pay", "call"]
```

Swapping `left` and `right` for the priority turns the order around for that part only. If a type has more than one natural order, do not make it `Comparable`. Pass a closure to `sorted` at each place.

### Key points

- Structs and enums get `==` and hashing from the compiler, and classes do not.
- Equal values must have equal hashes, so use the same properties in both.
- `Comparable` needs only `<`, and tuples make sorting by several keys short.
- A `Sequence` can be walked at least once. A `Collection` can be walked again and has indices.

### Questions

Question: What happens if two equal values have different hashes?
Answer: Sets and dictionaries look in the wrong place, so they may not find a stored key or may keep duplicates. The rule is that equal values must always produce equal hashes.

Question: What is the difference between Sequence and Collection?
Answer: A sequence only gives items one after the other and may be endless or usable once. A collection is finite, can be visited many times and offers indices, `count` and subscripts.

Question: How do you sort by last name and then by first name?
Answer: Compare tuples: `people.sorted { ($0.last, $0.first) < ($1.last, $1.first) }`. The second part counts only when the first parts are equal.

Question: Should two users with the same id and different names be equal?
Answer: It depends on the use. For identity in a set, comparing ids makes sense. If `==` is also used to detect changes, such as in a user interface, all properties should be compared and the id used separately.

## Throwing and handling errors
Reading a file can fail. So can parsing a number or calling a server. An optional can say "no value", but not why. For that, Swift functions **throw** an error, and the caller must react. Nothing fails silently.

### Throw and catch

An error is any type that adopts the empty protocol `Error`. An enum fits best.

```swift
enum LoadError: Error {
    case missing(String)
    case tooLarge(size: Int, limit: Int)
}

func load(_ name: String) throws -> String {
    print("open \(name)")
    defer { print("close \(name)") }
    switch name {
    case "a.txt": return "hello"
    case "big.txt": throw LoadError.tooLarge(size: 90, limit: 50)
    default: throw LoadError.missing(name)
    }
}

for name in ["a.txt", "big.txt", "x.txt"] {
    do {
        print(try load(name))
    } catch LoadError.missing(let file) {
        print("missing \(file)")
    } catch {
        print("failed: \(error)")
    }
}
```

Output:
```text
open a.txt
close a.txt
hello
open big.txt
close big.txt
failed: tooLarge(size: 90, limit: 50)
open x.txt
close x.txt
missing x.txt
```

A function that can fail is marked `throws`. Each call to it needs `try`, so a reader sees every place where the flow can jump away. The `catch` parts are patterns, checked from top to bottom. The last one, without a pattern, receives everything else in a constant named `error`.

If a function does not want to handle an error, it is marked `throws` itself, and the error moves up to its caller.

`defer` holds clean-up code that runs when the current scope ends, whether by a normal return or by an error. Write it right after you open the thing it closes. Several `defer` blocks run in reverse order.

### try? and try!

`try?` turns a failure into `nil`: `let text = try? load("x.txt")`. This is fine if any failure means the same to you. But it throws the reason away, so do not use it for problems that you may have to investigate. `try!` stops the program on failure. Like the forced unwrap, it belongs only where a failure is a mistake in your own code.

### Result

A thrown error travels at once. Sometimes you need to keep the outcome, for example to store it or to pass it to a closure that runs later. `Result` is an enum with the cases `success` and `failure`.

```swift
enum ParseError: Error {
    case notANumber(String)
}

func parse(_ text: String) throws -> Int {
    guard let number = Int(text) else { throw ParseError.notANumber(text) }
    return number
}

let results = ["4", "x"].map { text in Result { try parse(text) } }
for result in results {
    switch result {
    case .success(let number): print("number \(number)")
    case .failure(let error): print("problem: \(error)")
    }
}
print((try? results[0].get()) ?? 0)
```

Output:
```text
number 4
problem: notANumber("x")
4
```

`Result { ... }` runs the closure and stores either outcome. `get()` turns it back into a value or a thrown error. Older code with completion handlers uses `Result` a lot. Code with `async` functions, which come later, simply throws.

### Typed throws

A function can name its error type: `throws(ParseError)`. The caller then knows which errors are possible and needs no general `catch`. This suits small, closed parts of a program and code for tiny devices. For most code, plain `throws` is better, because the list of possible errors grows over time, and a typed list would then break the callers.

A function that takes a closure may be marked `rethrows`: it throws only if the closure does. That is why `filter` needs `try` only when your closure can fail.

### Errors for people and errors for programmers

Make error cases that a caller can act on: try again, sign in, choose another file. For a text on the screen, adopt `LocalizedError` from Foundation and give an `errorDescription`.

Do not throw for mistakes in the program itself. Stop there instead, so that you find them early.

| Tool | Use for | In a release build |
|---|---|---|
| optional | a normal "not there" | works |
| `throws` | failure outside your control | works |
| `assert` | checks while developing | removed |
| `precondition` | a rule that callers must follow | stays, stops the program |
| `fatalError` | a place that can never be reached | stays, stops the program |

### Exercise

Write `func price(from text: String) throws -> Int`. "12" gives 1200 cents. Throw a different error for an empty text, for something that is not a number, and for a negative number. Print the outcome for "12", "", "tea" and "-3".

### Solution

```swift
enum PriceError: Error {
    case empty
    case notANumber(String)
    case negative(Int)
}

func price(from text: String) throws -> Int {
    guard !text.isEmpty else { throw PriceError.empty }
    guard let units = Int(text) else { throw PriceError.notANumber(text) }
    guard units >= 0 else { throw PriceError.negative(units) }
    return units * 100
}

for text in ["12", "", "tea", "-3"] {
    do {
        print(try price(from: text))
    } catch {
        print(error)
    }
}
```

Output:
```text
1200
empty
notANumber("tea")
negative(-3)
```

Each `guard` states one rule, and the value that caused the problem travels with the error.

### Key points

- `throws` marks a function that can fail, and `try` marks each call to one.
- `catch` works with patterns, and a plain `catch` receives the rest as `error`.
- `defer` runs its code on every way out of the scope.
- `try?` loses the reason, and `try!` stops the program.
- Use `precondition` for mistakes of the programmer and `throws` for failures of the outside world.

### Questions

Question: What do you lose when you use try? instead of do and catch?
Answer: You lose the reason for the failure, because every error becomes `nil`. That is fine when all failures are treated the same, but it makes real problems hard to find.

Question: When do you return an optional, and when do you throw?
Answer: Return an optional when "not there" is one simple, normal outcome, such as a search without a match. Throw when there are several reasons for failure or when the caller should know why.

Question: When is Result still useful in modern Swift?
Answer: When the outcome must be stored or passed on, for example to a completion handler, or when you collect successes and failures of many items. For normal calls, `throws` is shorter.

Question: What is the difference between assert and precondition?
Answer: Both stop the program when a condition is false. `assert` is removed from release builds, so it only helps during development. `precondition` also checks in release builds.
