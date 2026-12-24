---
title: The basics
level: basic
---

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

### Key points

- Use guard let when the function cannot go on without the value.

### Questions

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

### Key points

- It sees the change.

### Questions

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

### Key points

- The enum can be in only one case at a time, so impossible mixes such as loading with an error cannot exist.

### Questions

Question: Why is one enum with data better than separate properties for loading, items and error?
Answer: The enum can be in only one case at a time, so impossible mixes such as loading with an error cannot exist. The compiler also checks that each switch handles every case.
