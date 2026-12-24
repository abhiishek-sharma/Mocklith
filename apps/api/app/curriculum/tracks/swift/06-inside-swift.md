---
title: Inside Swift
level: advanced
---

## Memory layout, copy on write and method dispatch
Most Swift code is fast enough without thought. When it is not, you need to know what the simple words cost: a copy, a call, a class. This lesson opens the three parts that matter most, and then shows how to find the slow place.

### Where values live

A local struct usually lives on the **stack**, a region that is freed at once when the function returns. A class instance always lives on the **heap**. Getting heap memory needs a search and bookkeeping, and the object also carries a type pointer and a reference count, together 16 bytes on 64-bit devices.

A struct inside an array lies directly in the array's memory, one next to the other. An array of class instances holds only references, and each object is somewhere else. Walking through the first is much friendlier to the processor.

The order of properties changes the size of a struct, because each value must start at an address that fits its type:

```swift
struct Loose {
    var active: Bool
    var id: Int64
    var visible: Bool
}

struct Tight {
    var id: Int64
    var active: Bool
    var visible: Bool
}

print(MemoryLayout<Loose>.size, MemoryLayout<Loose>.stride)
print(MemoryLayout<Tight>.size, MemoryLayout<Tight>.stride)
print(MemoryLayout<Int64>.size, MemoryLayout<Int64?>.size)
```

Output:
```text
17 24
10 16
8 9
```

`size` is what the value needs, and `stride` is the distance between two of them in an array. In `Loose`, seven bytes after `active` stay empty. This matters for a million items and not for ten.

### Copy on write by hand

An array is a small struct that points to storage on the heap. A copy shares the storage. Before a change, the array asks whether it is the only owner. If not, it copies the elements first. You can build the same:

```swift
final class Storage {
    var items: [Int]
    init(_ items: [Int]) { self.items = items }
}

struct Scores {
    private var storage = Storage([])
    var count: Int { storage.items.count }

    mutating func add(_ value: Int) {
        if !isKnownUniquelyReferenced(&storage) {
            print("copying")
            storage = Storage(storage.items)
        }
        storage.items.append(value)
    }
}

var first = Scores()
first.add(10)
var second = first
second.add(20)
second.add(30)
print(first.count, second.count)
```

Output:
```text
copying
1 3
```

Only the first change after the copy is expensive. This is not automatic for your own structs. A normal struct that contains an array already gets it through the array, so write it by hand only for a large struct that is copied often.

The practical trap: something keeps a second reference while you change an array in a loop, for example `var copy = items; copy.append(x); items = copy` in each round. Then every round copies everything.

### How a method is found

| Way | Used for | Cost |
|---|---|---|
| direct call | structs, enums, `final` and `private` methods, extension methods | lowest, may be inlined |
| class table | methods of classes that may be overridden | one lookup |
| protocol table | calls through `any P`, or a generic that was not specialized | one or two lookups |
| message | methods marked `@objc dynamic`, for the older Objective-C system | highest |

**Inlining** puts the body of a small function in place of the call, and this allows more optimization. A lookup prevents it. That is the real cost.

**Generics** can be fast: the compiler makes a special version for each type that is used, called **specialization**. This works well inside one module. Across modules it may not see the body, unless the library marks the function `@inlinable`.

So: mark classes `final`, use `some` instead of `any` in hot code, and build with optimization. With `-O`, whole module optimization can also see that nobody overrides a method.

### Overlapping access

Swift forbids two overlapping accesses to one variable if one of them writes. `change(&numbers[0], &numbers[1])` with two `inout` parameters does not compile, because both arguments access the whole array. For swapping there is `numbers.swapAt(0, 1)`. This rule, the **law of exclusivity**, lets the compiler trust that a value does not change behind its back.

### Ownership

Some things must not be copied at all, such as a file handle that is closed exactly once. A struct marked `~Copyable` has one owner. A parameter then says what happens: `borrowing` only looks, and `consuming` takes it over, so the caller cannot use it afterwards. The compiler checks this without any counting. You will meet it in low-level libraries and rarely in apps.

### Find the slow place first

Never guess. Measure an optimized build: `swift build -c release`, or the profile action in Xcode, which starts Instruments. A debug build can be many times slower and shows different hot places. In the time profiler, look for these:

- `swift_retain` and `swift_release` high in the list: too many class references in a loop.
- Memory allocation in a loop: build strings and arrays once, use `reserveCapacity`.
- Copying of arrays: a second owner exists.
- `contains` on an array inside a loop: use a set.

A better algorithm wins over all small tricks.

### Exercise

This function is slow for a long list. Name two reasons and write a faster version with the same result.

```swift
func labels(_ ids: [Int], hidden: [Int]) -> [String] {
    var result: [String] = []
    for id in ids {
        if !hidden.contains(id) { result = result + ["#\(id)"] }
    }
    return result
}
```

### Solution

`hidden.contains` walks through the array for each id. And `result + [...]` builds a completely new array each time.

```swift
func labels(_ ids: [Int], hidden: [Int]) -> [String] {
    let hiddenSet = Set(hidden)
    var result: [String] = []
    result.reserveCapacity(ids.count)
    for id in ids where !hiddenSet.contains(id) {
        result.append("#\(id)")
    }
    return result
}

print(labels([1, 2, 3, 4], hidden: [2, 4]))
```

Output:
```text
["#1", "#3"]
```

The time now grows with the number of items and not with its square. `ids.filter { }.map { }` would be fine too.

### Key points

- Structs are stored inline, and class instances live on the heap with a reference count.
- Copy on write shares storage until one owner changes it, and `isKnownUniquelyReferenced` makes your own version possible.
- Direct calls can be inlined, while calls through class or protocol tables usually cannot.
- Measure a release build before you optimize.

### Questions

Question: Why is passing a large array to a function cheap, although an array is a value type?
Answer: The copy shares the same heap storage and only adds to a reference count. The elements are duplicated only when one side changes the array while it is shared.

Question: Which kinds of method dispatch does Swift have?
Answer: Direct calls for structs and final methods, a table for overridable class methods, a protocol table for calls through a protocol type, and message sending for Objective-C methods marked dynamic. Direct calls are fastest, because they can be inlined.

Question: Does final make code faster?
Answer: It can. The compiler then knows that no subclass overrides the method, so it can call directly and inline it. With whole module optimization it often finds this out itself for internal classes. The bigger gain is a clearer design.

Question: Why can two structs with the same properties have different sizes?
Answer: Each property must start at an address that fits its alignment, so the order can leave empty bytes between them. Put large properties first to reduce the gaps.

## Property wrappers, result builders and macros
Modern Swift libraries look almost like new languages. You see `@State`, a list of views without commas, or `@Observable` in front of a class. None of this is magic. Each is one of a few language features that generate ordinary code. When you know them, you can read any such library and write small ones.

### Property wrappers

The same rule often guards many properties, for example "between 0 and 10". A **property wrapper** is a type that stores the value and applies the rule.

```swift
@propertyWrapper
struct Clamped {
    private var value: Int
    private let range: ClosedRange<Int>

    init(wrappedValue: Int, _ range: ClosedRange<Int>) {
        self.range = range
        value = min(max(wrappedValue, range.lowerBound), range.upperBound)
    }

    var wrappedValue: Int {
        get { value }
        set { value = min(max(newValue, range.lowerBound), range.upperBound) }
    }

    var projectedValue: ClosedRange<Int> { range }
}

struct Speaker {
    @Clamped(0...10) var volume = 5
}

var speaker = Speaker()
speaker.volume = 40
print(speaker.volume, speaker.$volume)
```

Output:
```text
10 0...10
```

For `volume`, the compiler creates a hidden property `_volume` of type `Clamped`, and turns `speaker.volume` into calls of `wrappedValue`. The name with a dollar sign gives the **projected value**, an extra that the wrapper may offer. In SwiftUI, `$name` of a state gives a two-way link by the same rule.

A wrapper hides code. That is good for a rule that is simple and often used, and bad when the reader is surprised by what an assignment does.

### Key paths

`\Order.total` is a **key path**: a property as a value, which you can store and pass on.

```swift
struct Order {
    let city: String
    let total: Int
}

extension Sequence {
    func sorted<Value: Comparable>(by path: KeyPath<Element, Value>) -> [Element] {
        sorted { $0[keyPath: path] < $1[keyPath: path] }
    }
}

let orders = [Order(city: "Pune", total: 20), Order(city: "Lima", total: 65)]
print(orders.sorted(by: \.city).map(\.city))
print(orders.sorted(by: \.total).map(\.total))
```

Output:
```text
["Lima", "Pune"]
[20, 65]
```

The type is checked: `\.towm` does not compile. A `WritableKeyPath` can also change the property.

### Result builders

A **result builder** turns a list of statements into one value. SwiftUI uses it so that you can write views below each other.

```swift
@resultBuilder
enum TextBuilder {
    static func buildExpression(_ line: String) -> [String] { [line] }
    static func buildBlock(_ parts: [String]...) -> [String] {
        parts.flatMap { $0 }
    }
    static func buildOptional(_ part: [String]?) -> [String] { part ?? [] }
    static func buildArray(_ parts: [[String]]) -> [String] { parts.flatMap { $0 } }
}

func page(@TextBuilder _ content: () -> [String]) -> String {
    content().joined(separator: "\n")
}

let paid = false
let receipt = page {
    "Receipt"
    for item in ["tea", "cake"] {
        "- \(item)"
    }
    if !paid {
        "Please pay"
    }
}
print(receipt)
```

Output:
```text
Receipt
- tea
- cake
Please pay
```

The compiler rewrites the closure. Each line goes through `buildExpression`. An `if` without `else` goes through `buildOptional`, a loop through `buildArray`, and `buildBlock` joins all parts. A builder that lacks one of these methods does not allow that statement. This is why error messages in long view bodies are often unclear: the compiler tries to fit everything into one large expression. Split the body, and the message becomes useful.

### Macros

A **macro** creates code while your program is compiled. There are two groups.

| Kind | Looks like | Example |
|---|---|---|
| freestanding | `#name(...)` | `#expect(a == b)` in tests |
| attached | `@Name` before a declaration | `@Observable` on a class |

`#expect` can show both sides of a comparison, because the macro sees the source code and not only the result. `@Observable` rewrites the properties of a class so that reads and writes are recorded.

A macro can only add code, and you can look at it: in Xcode, choose "Expand Macro". A macro is a small compiler plug-in in a target of its own, built on the library SwiftSyntax. Writing one is work, and it makes builds slower. Before you do it, ask whether a function, a generic type or a property wrapper is enough.

### Dynamic features

Two attributes make types more flexible. `@dynamicMemberLookup` lets `settings.theme` call a subscript that you write, often with key paths, so that a wrapper offers all members of what is inside. `@dynamicCallable` lets a value be called like a function. For the common case you need only a method named `callAsFunction`: if `rule` has one, `rule(5)` calls it.

`Mirror(reflecting: value)` lists the stored properties of a value while the program runs. It helps with debug output. It is slow and can only read, so do not build program logic on it.

### Exercise

Write a property wrapper `Trimmed` for strings. It removes spaces at both ends on every assignment and also for the first value.

### Solution

```swift
@propertyWrapper
struct Trimmed {
    private var value = ""

    init(wrappedValue: String) {
        self.wrappedValue = wrappedValue
    }

    var wrappedValue: String {
        get { value }
        set {
            let start = newValue.drop { $0.isWhitespace }
            var end = String(start)
            while end.last?.isWhitespace == true { end.removeLast() }
            value = end
        }
    }
}

struct Form {
    @Trimmed var name: String = "  Mina "
}

var form = Form()
print("[\(form.name)]")
form.name = " Ravi Rao  "
print("[\(form.name)]")
```

Output:
```text
[Mina]
[Ravi Rao]
```

`value` has a default, so all stored properties are set, and the initializer may then use the setter. The rule stands in one place. `drop(while:)` removes from the front only, so the end needs its own loop.

### Key points

- A property wrapper is a type with `wrappedValue`, and `$name` gives its `projectedValue`.
- A key path is a checked reference to a property that you can pass around.
- A result builder rewrites a closure into calls such as `buildBlock` and `buildOptional`.
- A macro adds code during compilation, and Xcode can show you what it adds.

### Questions

Question: What does the compiler do with a property that has a wrapper?
Answer: It creates a hidden stored property of the wrapper type, with an underscore before the name. Reading and writing the property calls `wrappedValue`. If the wrapper has a `projectedValue`, it is offered as `$name`.

Question: How can SwiftUI accept several views in a row without commas or return?
Answer: The closure is marked with a result builder. The compiler turns each line into a build call and combines them into one value whose type contains all the views.

Question: What is the difference between a macro and a property wrapper?
Answer: A wrapper is a normal type that stores one property and runs code on access. A macro runs in the compiler and adds source code, so it can create members, conformances or checks for a whole type.
