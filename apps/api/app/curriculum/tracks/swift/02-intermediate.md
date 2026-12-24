---
title: Going further
level: intermediate
---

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

### Key points

- The method is defined only in the extension and is not listed in the protocol.

### Questions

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

### Key points

- If an object stores a closure and the closure holds self strongly, each keeps the other alive and neither is freed.

### Questions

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

### Key points

- You lose the reason for the failure, because every error becomes nil.

### Questions

Question: What do you lose when you use try? instead of do and catch?
Answer: You lose the reason for the failure, because every error becomes nil. That is fine when any failure is treated the same, but it makes real problems hard to find.
