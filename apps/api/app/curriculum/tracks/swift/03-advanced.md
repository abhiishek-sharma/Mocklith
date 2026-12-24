---
title: In depth
level: advanced
---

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

### Key points

- While the method waits, another call can run on the actor and change the balance, so the first check may be out of date.

### Questions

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

### Key points

- any stores the value in a box and finds the method at run time, so it is slower and may use extra memory.

### Questions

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

### Key points

- The copy shares the same storage, and Swift duplicates the elements only when one side changes the array while it is shared.

### Questions

Question: Why is passing a large array to a function cheap in Swift, although an array is a value type?
Answer: The copy shares the same storage, and Swift duplicates the elements only when one side changes the array while it is shared. A function that only reads it never causes a real copy.
