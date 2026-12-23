---
title: Swift
group: languages
summary: Use optionals, value types, protocols and actors to write safe code for Apple platforms and servers.
aliases: Swift 5, Swift 6, SwiftLang
---

# Basic

## Optionals make missing values visible
A normal Swift value is never missing. When a value may be absent, its type ends with a question mark, as in `Int?`, and this is called an optional. You must unwrap it before use. `if let` unwraps it for one block. `guard let` leaves the function early if there is no value and keeps the unwrapped value for the rest of the function. `??` gives a fallback. An exclamation mark unwraps by force and crashes the program when the value is missing. Use it only where a missing value would be a mistake in your own code, never for data from a user or a server.

```swift
let ages = ["Asha": 31]

func describe(_ name: String) -> String {
    guard let age = ages[name] else {
        return "\(name) is not in the list"
    }
    return "\(name) is \(age)"
}

print(describe("Asha"))
print(describe("Ben"))
print(ages["Ben"] ?? 0)
```

Output:
```text
Asha is 31
Ben is not in the list
0
```

Question: When is guard let a better choice than if let?
Answer: Use guard let when the function cannot go on without the value. It leaves early, so the main path is not nested, and the unwrapped value stays available for the rest of the function.

## Structs copy and classes share
A struct is a value type. Assign it to another variable and you get an independent copy. A class is a reference type, so both variables point at the same object, and a change through one is seen through the other. Use a struct by default, because nobody else can change your copy. Use a class when identity matters, for example for one shared connection. Swift's arrays, dictionaries and strings are structs too. The trap is a struct with a class inside: copying the struct copies only the reference, so both copies still share that object.

```swift
struct Point {
    var x: Int
}

final class Counter {
    var value = 0
}

let first = Point(x: 1)
var second = first
second.x = 9
print(first.x, second.x)

let a = Counter()
let b = a
b.value = 5
print(a.value, a === b)
```

Output:
```text
1 9
5 true
```

Question: You copy a struct that contains a class object and change that object through the copy. What does the original see?
Answer: It sees the change. Copying the struct copies the reference and not the object, so both structs point at the same class object.

## Enums that carry data
A Swift enum lists the possible cases of something, and each case can hold its own data. This lets you model states that exclude each other. A screen is loading, or has items, or has an error, and never two at once. With three separate optional properties, impossible mixes could happen. A `switch` over an enum must cover every case, and `case .failed(let reason)` takes the data out. Avoid `default` when you switch over your own enum. If you add a case later, the compiler then shows every place that must handle it.

```swift
enum Screen {
    case loading
    case loaded([String])
    case failed(reason: String)
}

func describe(_ screen: Screen) -> String {
    switch screen {
    case .loading:
        return "please wait"
    case .loaded(let items):
        return "\(items.count) items"
    case .failed(let reason):
        return "error: \(reason)"
    }
}

print(describe(.loading))
print(describe(.loaded(["tea", "rice"])))
print(describe(.failed(reason: "no network")))
```

Output:
```text
please wait
2 items
error: no network
```

Question: Why is one enum with data better than separate properties for loading, items and error?
Answer: The enum can be in only one case at a time, so impossible mixes such as loading with an error cannot exist. The compiler also checks that each switch handles every case.

# Intermediate

## Protocols and default methods
A protocol lists what a type must offer, and any struct, class or enum can adopt it. A protocol extension can add default code that all these types share. Here is the trap. If a method is listed in the protocol itself, Swift calls the version that belongs to the real type. If it exists only in the extension, Swift picks it from the declared type, so your own version is ignored when the value is held as the protocol. In the example below, `footer` is not listed in the protocol, so the custom footer does not run. List every method that types should be able to replace.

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
print(report.title())
print(report.footer())
print(sales.footer())
```

Output:
```text
Sales
End
Private
```

Question: Your type has its own version of a method, but the default from the protocol extension runs. Why?
Answer: The method is defined only in the extension and is not listed in the protocol. Swift then picks it from the declared type, so a value held as the protocol uses the default. Add the method to the protocol to fix it.

## Memory and reference cycles
Swift counts how many strong references point at each class object and frees the object when the count reaches zero. This is automatic reference counting. If two objects hold each other strongly, neither count reaches zero, and the memory leaks. Closures cause this often: an object stores a closure, and the closure uses `self`. Write `[weak self]` to break the cycle. Inside the closure `self` is then an optional and becomes `nil` when the object is gone. `unowned` avoids the optional but crashes if the object has already been freed. Not every closure needs this. A closure that runs once and is not stored makes no lasting cycle.

```swift
final class Upload {
    var onDone: (() -> Void)?

    func prepare() {
        onDone = { [weak self] in self?.finish() }
    }

    func finish() { print("finished") }

    deinit { print("released") }
}

var upload: Upload? = Upload()
upload?.prepare()
upload?.onDone?()
upload = nil
```

Output:
```text
finished
released
```

Question: How can a closure cause a memory leak in Swift, and how do you prevent it?
Answer: If an object stores a closure and the closure holds self strongly, each keeps the other alive and neither is freed. Capture self weakly, so the closure does not count as an owner.

## Throwing and handling errors
A function that can fail is marked `throws`, and each call to it needs the word `try`, so a reader sees every place where the flow can stop. `do` and `catch` handle the error. `try?` turns a failure into `nil`, which is fine when the reason does not matter, but it hides the reason, so do not use it for problems you may need to investigate. `try!` crashes on failure. `defer` holds clean-up code that runs whenever the current scope ends, by a normal return or by an error. Write it right after you open the thing it closes.

```swift
enum LoadError: Error {
    case missing(String)
}

func load(_ name: String) throws -> String {
    defer { print("closing \(name)") }
    guard name == "a.txt" else { throw LoadError.missing(name) }
    return "hello"
}

do {
    print(try load("a.txt"))
    print(try load("b.txt"))
} catch LoadError.missing(let name) {
    print("missing \(name)")
} catch {
    print("other error")
}
```

Output:
```text
closing a.txt
hello
closing b.txt
missing b.txt
```

Question: What do you lose when you use try? instead of do and catch?
Answer: You lose the reason for the failure, because every error becomes nil. That is fine when any failure is treated the same, but it makes real problems hard to find.

# Advanced

## Actors protect shared state
Two threads that change the same variable at once cause a data race. An actor prevents this by letting only one task at a time run code that touches its state. From outside you call its methods with `await`, since you may have to wait your turn. Types that are safe to pass between tasks are marked `Sendable`, and in the Swift 6 language mode the compiler reports possible data races as errors. The senior trap is reentrancy. When a method inside the actor reaches an `await`, other calls can run on the actor before it continues. Anything you checked before the `await` may no longer be true, so check it again afterwards.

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

Question: An actor method checks a balance, awaits a network call and then subtracts. What can still go wrong?
Answer: While the method waits, another call can run on the actor and change the balance, so the first check may be out of date. Check again after the await, or reserve the amount before it.

## Choosing between some and any
Both words let you work with a protocol without naming the exact type. `some Priced` means one specific type that the compiler knows, so calls can be direct and often optimized. `any Priced` is a box that can hold any type that adopts the protocol, and the type may differ from value to value. The box is more flexible, but calls go through a table at run time and large values may need extra memory on the heap. A list of `some Priced` holds items of one type, while a list of `any Priced` can mix them. Start with `some` and change to `any` when you really need mixed types.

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

print(totalOfOneType([Book(), Book()]))
print(totalOfMixed([Book(), Pen()]))
```

Output:
```text
24
15
```

Question: What does any Priced cost compared with some Priced, and when is it worth it?
Answer: any stores the value in a box and finds the method at run time, so it is slower and may use extra memory. It is worth it when one collection or property must hold different types at the same time.

## How copy on write works
Copying a large array looks expensive because arrays are structs. In fact the copy shares the same storage, and the elements are duplicated only when one side changes. This is copy on write. It is not automatic for your own structs. You build it by keeping the data in a class object and calling `isKnownUniquelyReferenced` before each change. If the object is shared, copy it first. The practical trap is speed. If a second reference to an array stays alive while you change it in a loop, the first change copies the whole array, and this happens on every pass if you make a new copy each time.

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

Question: Why is passing a large array to a function cheap in Swift, although an array is a value type?
Answer: The copy shares the same storage, and Swift duplicates the elements only when one side changes the array while it is shared. A function that only reads it never causes a real copy.
