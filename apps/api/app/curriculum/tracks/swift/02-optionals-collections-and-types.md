---
title: Optionals, collections and your own types
level: basic
---

## Optionals: values that may be missing
Many crashes in other languages have one cause: code uses a value that is not there. The type says "string", but at run time it is null. In Swift, a normal value is never missing. If a value may be absent, its type says so with a question mark, and the compiler makes you deal with it.

`Int?` is an **optional**. It holds either an `Int` or `nil`, which means no value. An `Int?` is a different type from `Int`, so you cannot add 1 to it until you **unwrap** it.

### Ways to unwrap

```swift
let ages = ["Asha": 31]

func describe(_ name: String) -> String {
    guard let age = ages[name] else {
        return "\(name) is not in the list"
    }
    return "\(name) is \(age)"
}

if let age = ages["Asha"] {
    print("next year:", age + 1)
}
print(describe("Asha"))
print(describe("Ben"))
print(ages["Ben"] ?? 0)
```

Output:
```text
next year: 32
Asha is 31
Ben is not in the list
0
```

- `if let` unwraps for one block. The new name exists only inside it. If the names are equal, you can write `if let age { }`.
- `guard let` is for conditions that must hold. The `else` part must leave the function, and the unwrapped value stays usable below. The main path is then not nested.
- `??` gives a fallback for `nil`. The right side runs only when it is needed.

You can unwrap several values and add conditions in one line: `guard let user, let age = user.age, age >= 18 else { return }`. They are checked from left to right.

### Optional chaining

Often one missing thing hides behind another. `?.` goes on only if there is a value. If any step is `nil`, the whole expression is `nil`.

```swift
struct Address {
    var city: String?
}

struct Customer {
    var name: String
    var address: Address?
}

let customers = [
    Customer(name: "Asha", address: Address(city: "Pune")),
    Customer(name: "Ben", address: nil),
]
for customer in customers {
    let length = customer.address?.city?.count
    print(customer.name, customer.address?.city ?? "unknown", length ?? 0)
}
```

Output:
```text
Asha Pune 4
Ben unknown 0
```

`count` is an `Int`, but the chain gives an `Int?`, because each step before it may fail.

### Forced unwrapping

An exclamation mark says "I am sure". `ages["Ben"]!` stops the program if there is no value. Use it only when a missing value would be a mistake in your own code and nothing sensible could follow, for example for a file that ships with the app. Never use it for input from a user, a file or a server.

A type written `Int!` is an **implicitly unwrapped optional**. It is an optional that Swift unwraps by force each time you use it. You see it for values that are set shortly after an object is made, for example connections to a screen design in older app code. Avoid it in new code.

### What an optional is

An optional is a normal enum in the standard library with two cases, `none` and `some(value)`. `nil` is short for `none`. That is why you can also match it in a `switch`, and why it has methods:

```swift
let text: String? = "21"
let number = text.flatMap { Int($0) }
let doubled = number.map { $0 * 2 }
print(number as Any, doubled ?? 0)

switch number {
case .some(let value) where value > 20: print("large \(value)")
case .some(let value): print("small \(value)")
case .none: print("nothing")
}
```

Output:
```text
Optional(21) 42
large 21
```

`map` changes the value inside if there is one. `flatMap` is for a change that itself gives an optional, such as `Int($0)`. With `map` you would get an optional inside an optional, `Int??`. When you print an optional, you see the word `Optional`, which is a common mistake on real screens. Unwrap before you show a value.

> Comparing works without unwrapping: `ages["Asha"] == 31` is fine, and so is `value == nil`. Ordering with `<` does not work on optionals.

### Exercise

Write `firstNumber(in: [String]) -> Int?`. It returns the first text that is a whole number, as an `Int`, or `nil`. Then write `label(for: [String]) -> String`, which uses `guard` and returns "no number" or "number 7".

### Solution

```swift
func firstNumber(in texts: [String]) -> Int? {
    for text in texts {
        if let number = Int(text) { return number }
    }
    return nil
}

func label(for texts: [String]) -> String {
    guard let number = firstNumber(in: texts) else { return "no number" }
    return "number \(number)"
}

print(label(for: ["tea", "7", "9"]))
print(label(for: []))
```

Output:
```text
number 7
no number
```

The result type `Int?` tells the caller that there may be no answer. A special value such as -1 would be easy to forget.

### Key points

- An optional is an enum with the cases `some` and `none`, and it must be unwrapped before use.
- `guard let` leaves early and keeps the value for the rest of the function.
- `?.` stops at the first `nil`, and `??` gives a fallback.
- `!` stops the program when the value is missing, so never use it on outside data.

### Questions

Question: When is guard let a better choice than if let?
Answer: When the function cannot go on without the value. `guard` leaves early, so the main path is not nested, and the unwrapped value stays available for the rest of the function.

Question: How are optionals implemented?
Answer: As a generic enum with two cases, `none` and `some(Wrapped)`. The question mark, `nil` and `??` are convenient forms for working with that enum.

Question: What is the difference between map and flatMap on an optional?
Answer: `map` wraps the result again, so a closure that returns an optional would give a nested optional. `flatMap` returns the closure's optional directly, so the result has one level.

Question: Is a forced unwrap ever acceptable?
Answer: Yes, when a missing value can only be a programming mistake, such as a file bundled with the app, and there is no sensible way to go on. For data from outside it is a crash waiting to happen.

## Arrays, dictionaries and sets
Most programs keep groups of things. Swift has three main collections. The right choice depends on one question: how will you look things up?

| Type | Written | Order | Look up by |
|---|---|---|---|
| Array | `[Int]` | kept, duplicates allowed | position |
| Dictionary | `[String: Int]` | none | key |
| Set | `Set<String>` | none | the value itself |

All three hold items of one type, and all three are values: when you assign one to another variable, you get an independent copy. With `let`, a collection cannot change at all.

### Arrays

```swift
var queue = ["Mina", "Ravi"]
queue.append("Lena")
queue.insert("Omar", at: 0)
let removed = queue.remove(at: 1)
print(queue, removed)
print(queue.first ?? "nobody", queue.contains("Ravi"), queue[1...])
```

Output:
```text
["Omar", "Ravi", "Lena"] Mina
Omar true ["Ravi", "Lena"]
```

`first` and `last` are optionals, because the array may be empty. `queue[9]` is not an optional: it stops the program if the position does not exist. So check with `queue.indices.contains(9)` when the index comes from outside.

`append` is fast. `insert(at: 0)` and `removeFirst()` move all other items, so they are slow for large arrays. Removing while you loop over positions also goes wrong. Use `removeAll(where: { $0.isEmpty })`.

> `queue[1...]` is an `ArraySlice`. It shares memory with the array, and it keeps the old positions: its first index is 1, not 0. Turn it into an array with `Array(queue[1...])` before you store it.

### Dictionaries

A lookup gives an optional, because the key may not be there. Assigning `nil` removes the key. The form with `default:` helps with counting.

```swift
let words = "red blue red green blue red".split(separator: " ")
var counts: [String: Int] = [:]
for word in words {
    counts[String(word), default: 0] += 1
}
counts["green"] = nil
for (word, count) in counts.sorted(by: { $0.value > $1.value }) {
    print(word, count)
}
print(counts["green"] ?? 0, counts.keys.sorted())
```

Output:
```text
red 3
blue 2
0 ["blue", "red"]
```

The order of a dictionary is not defined, and it changes from one run of the program to the next. If you print or show it, sort first. Never rely on the order you happened to see.

To group a list, use `Dictionary(grouping: people, by: \.city)`. It gives a dictionary from city to an array of people. `\.city` is a **key path**, a short way to name a property.

### Sets

A set answers one question very fast: is this value in it? It also drops duplicates and knows the operations from mathematics.

```swift
let server: Set = ["go", "sql", "swift"]
let mobile: Set = ["swift", "kotlin"]
print(server.intersection(mobile))
print(server.union(mobile).sorted())
print(server.subtracting(mobile).sorted())

var seen = Set<Int>()
let unique = [3, 1, 3, 2, 1].filter { seen.insert($0).inserted }
print(unique)
```

Output:
```text
["swift"]
["go", "kotlin", "sql", "swift"]
["go", "sql"]
[3, 1, 2]
```

`insert` tells you whether the value was new. The last example uses this to remove duplicates and keep the order, which is a common interview task. `Array(Set(items))` is shorter but loses the order.

### What a key must be

Dictionary keys and set items must be **Hashable**. The collection computes a number from the value, the hash, and uses it to find the right place directly. Strings, numbers, enums without data and most simple structs work. A lookup takes about the same time for ten items and for a million.

### Cost of common operations

| Operation | Array | Dictionary or Set |
|---|---|---|
| read by index or key | constant | constant on average |
| add at the end, or add an item | constant on average | constant on average |
| insert or remove at the front | grows with the size | no front |
| `contains` | grows with the size | constant on average |
| sort | n log n | gives a sorted array |

The classic slow program calls `array.contains` inside a loop over another array. For 10,000 items on each side, that is up to 100 million steps. Build a set first, and it is 20,000.

If you know the final size, call `reserveCapacity` before you fill a large array. It then does not have to move to a larger block of memory several times.

### Exercise

Write `common(_ first: [String], _ second: [String]) -> [String]`. It returns the items of `first` that are also in `second`, in the order of `first`, without duplicates. It must be fast for large lists.

### Solution

```swift
func common(_ first: [String], _ second: [String]) -> [String] {
    let wanted = Set(second)
    var seen = Set<String>()
    return first.filter { wanted.contains($0) && seen.insert($0).inserted }
}

print(common(["b", "a", "b", "c"], ["c", "b"]))
```

Output:
```text
["b", "c"]
```

Both checks take constant time, so the function visits each list once. `&&` stops early, so only wanted items are added to `seen`.

### Key points

- An array index out of range stops the program, while `first`, `last` and a dictionary lookup give optionals.
- Dictionaries and sets have no fixed order. Sort before you show them.
- `contains` is slow on a large array and fast on a set.
- `dictionary[key, default: 0] += 1` counts things.

### Questions

Question: When do you choose a Set over an Array?
Answer: When you ask often whether a value is present, or when duplicates make no sense. A set checks membership in constant time on average. An array must look at each item but keeps the order.

Question: Why does a dictionary lookup return an optional, while an array subscript does not?
Answer: A missing key is a normal situation, so the type shows it. An index out of range is seen as a mistake in the program, so Swift stops. For an index from outside, check it against `indices` first.

Question: You need to remove duplicates but keep the order. How?
Answer: Keep a set of seen values and filter the array with `seen.insert(item).inserted`, which is true only for the first time. Converting to a set and back would lose the order.

## Closures and collection methods
Often you want to tell a function what to do with each item: how to compare, what to keep, what to run later. You can write a named function for each case. A **closure** is a function without a name that you write right where you need it.

### From the long form to the short one

```swift
let prices = [40, 5, 22]
let a = prices.sorted(by: { (x: Int, y: Int) -> Bool in return x > y })
let b = prices.sorted(by: { x, y in x > y })
let c = prices.sorted { $0 > $1 }
let d = prices.sorted(by: >)
print(a == b, b == c, c == d, d)
```

Output:
```text
true true true [40, 22, 5]
```

All four lines do the same. The first shows the full form: parameters and result, then `in`, then the body. Swift knows the types from `sorted`, so you may leave them out. A single expression needs no `return`. `$0` and `$1` are the first and second argument. If the closure is the last argument, you may write it after the brackets, which is called a **trailing closure**. And an operator is a function too, so `>` fits directly.

Use `$0` for short closures. In longer ones, a name makes the code easier to read.

### The methods that replace loops

```swift
struct Order {
    let city: String
    let total: Int
}

let orders = [
    Order(city: "Oslo", total: 80), Order(city: "Pune", total: 20),
    Order(city: "Lima", total: 65),
]
print(orders.filter { $0.total >= 50 }.map(\.city))
print(orders.reduce(0) { sum, order in sum + order.total })
print(["4", "x", "7"].compactMap { Int($0) })
print([[1, 2], [3]].flatMap { $0 })
print(orders.min { $0.total < $1.total }?.city ?? "none")
print(orders.contains { $0.total > 100 }, orders.allSatisfy { $0.total > 0 })
```

Output:
```text
["Oslo", "Lima"]
165
[4, 7]
[1, 2, 3]
Pune
false true
```

| Method | Result |
|---|---|
| `map` | each item changed |
| `filter` | only items that pass the test |
| `reduce` | one value from all items |
| `compactMap` | changed items, without the `nil` ones |
| `flatMap` | changed items, with inner lists joined |
| `first(where:)` | the first match, as an optional |
| `sorted`, `min`, `max` | ordering |

Each step builds a new array. For a long chain on a big list, start with `orders.lazy`, which does the work only when an item is asked for. `reduce(into:)` is better than `reduce` when the result is an array or a dictionary, because it changes one value instead of copying it each time.

`forEach` runs a closure for each item. A normal `for` loop is usually better, since `break` and an early `return` from the outer function do not work inside `forEach`.

### Closures remember their surroundings

A closure can use variables from the place where it was written. It **captures** them, and they live as long as the closure does.

```swift
func makeCounter() -> () -> Int {
    var count = 0
    return {
        count += 1
        return count
    }
}

let first = makeCounter()
let second = makeCounter()
print(first(), first(), second())

var rate = 10
let live = { rate }
let fixed = { [rate] in rate }
rate = 20
print(live(), fixed())
```

Output:
```text
1 2 1
20 10
```

`count` would normally end with the function call. The closure keeps it alive, and each call of `makeCounter` creates a new one. A closure captures the variable itself, not its value at that moment, so `live` sees the change to 20. A **capture list** in square brackets copies the value when the closure is made, so `fixed` keeps 10.

### Escaping closures

`sorted` uses its closure during the call and then forgets it. Other functions keep the closure to run it later, for example when a button is pressed. Such a closure outlives the call, so it is **escaping**, and the parameter must say so:

```swift
final class Button {
    private var actions: [() -> Void] = []

    func onTap(_ action: @escaping () -> Void) {
        actions.append(action)
    }

    func tap() {
        for action in actions { action() }
    }
}

let button = Button()
var taps = 0
button.onTap { taps += 1 }
button.tap()
button.tap()
print(taps)
```

Output:
```text
2
```

The compiler treats the two kinds differently. A closure that does not escape can be optimized better, and it can use an `inout` parameter. An escaping one can keep objects in memory for longer than you expect. That can cause a leak, which the chapter on memory explains.

### Exercise

You have the orders above. Build a dictionary from city to the sum of its totals with `reduce(into:)`. Print the cities sorted by name with their sums. Use the pairs ("Oslo", 80), ("Pune", 20), ("Oslo", 15).

### Solution

```swift
let sales = [("Oslo", 80), ("Pune", 20), ("Oslo", 15)]
let totals = sales.reduce(into: [String: Int]()) { result, sale in
    result[sale.0, default: 0] += sale.1
}
for city in totals.keys.sorted() {
    print(city, totals[city] ?? 0)
}
```

Output:
```text
Oslo 95
Pune 20
```

`result` is an `inout` value here, so the closure changes the same dictionary each time.

### Key points

- A closure is a function without a name. `$0` is its first argument.
- `map` changes, `filter` selects, `reduce` combines, and `compactMap` drops `nil`.
- A closure captures variables, not values. A capture list copies the value.
- `@escaping` marks a closure that is kept and runs after the function has returned.

### Questions

Question: What does it mean that a closure captures a variable?
Answer: The closure keeps access to a variable from its surroundings and keeps it alive. It sees later changes, because it holds the variable and not a copy. A capture list such as `[rate]` stores the current value instead.

Question: What is an escaping closure?
Answer: One that may run after the function that received it has returned, because it is stored or used in later work. The parameter needs `@escaping`, and you must think about what the closure keeps in memory.

Question: What is the difference between map, compactMap and flatMap on an array?
Answer: `map` gives one result per item. `compactMap` expects optionals and drops the `nil` results. `flatMap` expects a sequence for each item and joins them into one array.

Question: When would you use lazy?
Answer: When a chain of steps runs on a large collection and you need only part of the result, such as the first match. Lazy versions do the work per item on demand and create no arrays in between.

## Structs and classes
To describe a thing in your program, such as a point or an account, you define a type. Swift offers two that look nearly the same, a **struct** and a **class**. They differ in what happens when you copy them, and that decides which one you need.

### A struct with methods

```swift
struct Account {
    let owner: String
    var balance = 0

    var isEmpty: Bool { balance == 0 }

    mutating func deposit(_ amount: Int) {
        balance += amount
    }
}

var savings = Account(owner: "Mina")
savings.deposit(50)
print(savings.owner, savings.balance, savings.isEmpty)
print(savings)
```

Output:
```text
Mina 50 false
Account(owner: "Mina", balance: 50)
```

Swift writes an initializer for a struct from its properties, so you can call `Account(owner:)` at once. `balance` has a default value, so you may leave it out. A method that changes a property must be marked `mutating`. If `savings` were a `let`, you could not call `deposit`, because the whole value is constant.

### Copy or share

A struct is a **value type**. When you assign it or pass it to a function, the receiver gets its own copy. A class is a **reference type**. The variable holds a reference to an object, and a copy of the reference points at the same object.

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
print(a.value, a === b, a === Counter())
```

Output:
```text
1 9
5 true false
```

The two points are independent. The two counters are one object, so the change through `b` is seen through `a`. The operator `===` asks whether two references point at the same object. `==` compares values, and a class has it only if you write it.

Look at `let b`. The constant is the reference, not the object. You cannot point `b` at another counter, but you can change the counter's properties.

### Which one to choose

Use a struct by default. Nobody can change your copy behind your back, so the code is easier to follow and safer across threads. Swift's strings, arrays, dictionaries and numbers are structs too.

| Point | Struct | Class |
|---|---|---|
| Assignment | copies the value | copies the reference |
| Inheritance | no | yes |
| `deinit` when it ends | no | yes |
| Constant (`let`) | nothing can change | the object can still change |
| Memory | often on the stack or inside its owner | on the heap, with a reference count |

Choose a class when the thing has an **identity** that must be shared: one open file, one database connection, one model that several screens watch. Choose a class also when you need inheritance or must run code when the object ends.

### The trap: a class inside a struct

Copying a struct copies its properties. If a property is a reference, the copy holds the same reference.

```swift
final class Settings {
    var theme = "light"
}

struct Page {
    var title: String
    let settings = Settings()
}

let home = Page(title: "Home")
var copy = home
copy.title = "Copy"
copy.settings.theme = "dark"
print(home.title, home.settings.theme)
```

Output:
```text
Home dark
```

The titles are separate, but the settings are shared. A struct behaves as a full value only when everything inside it does. Keep classes out of your data structs, or copy the object yourself.

### Is copying slow?

A small struct is only a few numbers, and copying it costs almost nothing. For arrays, strings and dictionaries, Swift shares the storage between copies and duplicates it only when one of them changes. This is **copy on write**. So passing a big array to a function that only reads it is cheap. The chapter on the inside of Swift shows how it works.

### Exercise

Write a struct `Playlist` with a name and a list of songs. Add a method `add(_:)` that ignores a song that is already there, and a method `renamed(to:)` that returns a changed copy and leaves the original alone.

### Solution

```swift
struct Playlist {
    var name: String
    var songs: [String] = []

    mutating func add(_ song: String) {
        guard !songs.contains(song) else { return }
        songs.append(song)
    }

    func renamed(to newName: String) -> Playlist {
        var copy = self
        copy.name = newName
        return copy
    }
}

var work = Playlist(name: "Work")
work.add("Rain")
work.add("Rain")
let evening = work.renamed(to: "Evening")
work.add("Sea")
print(work.name, work.songs)
print(evening.name, evening.songs)
```

Output:
```text
Work ["Rain", "Sea"]
Evening ["Rain"]
```

`var copy = self` makes an independent value, so the later song appears only in `work`.

### Key points

- A struct is copied on assignment, and a class instance is shared.
- Methods that change a struct need `mutating` and a `var`.
- `===` compares identity, and `==` compares values.
- Use a struct by default. Use a class for shared identity, inheritance or `deinit`.

### Questions

Question: What is the difference between a value type and a reference type?
Answer: Assigning a value type, such as a struct or an enum, gives an independent copy. Assigning a reference type, such as a class, copies only the reference, so both names use the same object and see each other's changes.

Question: You copy a struct that contains a class object and change that object through the copy. What does the original see?
Answer: It sees the change. Copying the struct copies the reference and not the object, so both structs point at the same object.

Question: Why can you change a property of a class instance that is stored in a let constant?
Answer: The constant is the reference. You cannot assign another object to it, but the object itself can change if its properties are variables. With a struct, `let` makes the whole value constant.

Question: Does passing a large array to a function copy all its elements?
Answer: No. The copy shares the storage. Swift duplicates the elements only when one side changes the array while the storage is shared, which is called copy on write.

## Enums that carry data
A screen is loading, or it shows items, or it shows an error. If you model this with three optional properties, impossible mixes can happen, such as an error together with items. An **enum** lists the possible cases, and a value is always exactly one of them.

### Simple enums and raw values

```swift
enum Size: String, CaseIterable {
    case small, medium, large
}

let choice = Size.medium
print(choice, choice.rawValue)
print(Size(rawValue: "large") == .large, Size(rawValue: "huge") == nil)
print(Size.allCases.map(\.rawValue))
```

Output:
```text
medium medium
true true
["small", "medium", "large"]
```

Where the type is known, you can leave it out: `.large`. A **raw value** is a fixed string or number behind each case, useful for files and servers. `Size(rawValue:)` gives an optional, because the text may match no case. `CaseIterable` adds `allCases`, which is good for menus.

### Associated values

Each case can carry its own data. This is the strongest feature of Swift enums.

```swift
enum Screen {
    case loading
    case loaded([String])
    case failed(reason: String, canRetry: Bool)

    var text: String {
        switch self {
        case .loading:
            return "please wait"
        case .loaded(let items) where items.isEmpty:
            return "nothing here yet"
        case .loaded(let items):
            return "\(items.count) items"
        case .failed(reason: let reason, canRetry: true):
            return "\(reason), try again"
        case .failed(let reason, _):
            return reason
        }
    }
}

print(Screen.loading.text)
print(Screen.loaded(["tea", "rice"]).text)
print(Screen.failed(reason: "no network", canRetry: true).text)
```

Output:
```text
please wait
2 items
no network, try again
```

The items exist only in the case `loaded`, so no code can read them while the screen loads. `case .loaded(let items)` takes the data out. A pattern can also fix part of the data, such as `canRetry: true`. Enums can have methods and computed properties, as shown here.

Do not write `default` when you switch over your own enum. If a case is added later, the compiler then lists each switch that must handle it.

### Looking at one case only

For a single case, a whole `switch` is too much. Use `if case`, `guard case` or `for case`.

```swift
enum Payment {
    case cash(Int)
    case card(last4: String, amount: Int)
}

let payments: [Payment] = [
    .cash(30), .card(last4: "0042", amount: 90), .cash(5),
]
if case .card(let digits, _) = payments[1] {
    print("card ending in \(digits)")
}
var cash = 0
for case .cash(let amount) in payments {
    cash += amount
}
print(cash)
```

Output:
```text
card ending in 0042
35
```

The form reads backwards at first: pattern, equals sign, value. `for case` visits only the matching items.

### Enums that contain themselves

A tree or a formula contains smaller parts of the same kind. An enum value has a fixed size, so it cannot hold itself directly. The word `indirect` stores such a case behind a reference.

```swift
indirect enum Formula {
    case number(Int)
    case add(Formula, Formula)
    case multiply(Formula, Formula)

    func value() -> Int {
        switch self {
        case .number(let n): return n
        case .add(let a, let b): return a.value() + b.value()
        case .multiply(let a, let b): return a.value() * b.value()
        }
    }
}

let formula = Formula.add(.number(2), .multiply(.number(3), .number(4)))
print(formula.value())
```

Output:
```text
14
```

### Enum or struct or protocol?

Use an enum when the set of kinds is closed and known: states, commands, results. Use a struct when a thing has several values at the same time. Use a protocol, explained in the next chapter, when other people should be able to add new kinds. With an enum it is easy to add a new operation, because you write one more switch. With a protocol it is easy to add a new kind.

### Exercise

Model a parcel with the cases `ordered(day: Int)`, `sent(code: String)` and `delivered`. Add a property `note` that gives "ordered on day 3", "track AB12" or "done". Then count the delivered parcels in a list.

### Solution

```swift
enum Parcel {
    case ordered(day: Int)
    case sent(code: String)
    case delivered

    var note: String {
        switch self {
        case .ordered(let day): return "ordered on day \(day)"
        case .sent(let code): return "track \(code)"
        case .delivered: return "done"
        }
    }
}

let parcels: [Parcel] = [
    .ordered(day: 3), .delivered, .sent(code: "AB12"), .delivered,
]
print(parcels.map(\.note))
var done = 0
for case .delivered in parcels { done += 1 }
print(done)
```

Output:
```text
["ordered on day 3", "done", "track AB12", "done"]
2
```

A tracking code exists only for a sent parcel, so nobody can ask for one too early.

### Key points

- An enum value is exactly one of its cases, so impossible mixes cannot exist.
- Raw values are fixed per case. Associated values are data that differs per value.
- Leave out `default` for your own enums, so that the compiler finds missing cases.
- `if case`, `guard case` and `for case` match a single case.

### Questions

Question: Why is one enum with data better than separate properties for loading, items and error?
Answer: The enum can be in only one case at a time, so mixes such as loading with an error cannot exist. The compiler also checks that each switch handles every case.

Question: What is the difference between raw values and associated values?
Answer: A raw value is a constant that belongs to the case and is the same every time, such as a string for a file. An associated value is stored with each single value and can be different each time.

Question: What does indirect do?
Answer: It stores the data of a case behind a reference. A recursive enum needs this, because a value that contained itself directly would have no fixed size.

## Properties, initializers and access control
A type is more than a box of values. Some values follow from others, some must be checked, and some should not be touched from outside. This lesson shows the tools that keep a type correct.

### Kinds of properties

```swift
struct Thermometer {
    static let boiling = 100.0

    var celsius: Double {
        didSet { print("changed from \(oldValue) to \(celsius)") }
    }

    var fahrenheit: Double {
        get { celsius * 9 / 5 + 32 }
        set { celsius = (newValue - 32) * 5 / 9 }
    }

    var isBoiling: Bool { celsius >= Self.boiling }
}

var sensor = Thermometer(celsius: 20)
print(sensor.fahrenheit)
sensor.fahrenheit = 50
print(sensor.celsius, sensor.isBoiling)
```

Output:
```text
68.0
changed from 20.0 to 10.0
10.0 false
```

- `celsius` is a **stored property**. It takes up memory.
- `fahrenheit` is a **computed property**. It stores nothing. The getter works out the value each time, and the setter changes something else. With a getter only, leave out `get`, as in `isBoiling`.
- `didSet` and `willSet` are **observers**. They run on each change. They do not run while the initializer sets the first value, as the output shows.
- `static` belongs to the type, not to one value. You read it as `Thermometer.boiling`, or `Self.boiling` inside the type.

A `lazy var` computes its first value when it is first read. Use it for something expensive that may never be needed. It must be a `var`. It is not safe when several threads read it first at the same moment.

A computed property should be quick and have no surprising effect. If it does heavy work, a function shows that better.

### Initializers

An **initializer** creates a value and must give every stored property a value before it ends. A struct gets one for free, with a parameter per property. As soon as you write your own inside the struct, the free one disappears. Put yours into an `extension` to keep both.

If creation can fail, write `init?`, which returns `nil`:

```swift
struct Email {
    let text: String

    init?(_ raw: String) {
        let clean = raw.lowercased().filter { !$0.isWhitespace }
        let parts = clean.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2, !parts[0].isEmpty, parts[1].contains(".") else {
            return nil
        }
        text = clean
    }
}

print(Email(" Mina@Example.com ")?.text ?? "not valid")
print(Email("mina@home")?.text ?? "not valid")
```

Output:
```text
mina@example.com
not valid
```

This idea is powerful. If a function takes an `Email` instead of a `String`, the check has already happened, and no other code must repeat it.

### Initializers of classes

A class has two kinds. A **designated** initializer sets all properties of its class. A **convenience** initializer offers a shorter way and must call another one of the same class.

```swift
class Vehicle {
    let wheels: Int
    let name: String

    init(name: String, wheels: Int) {
        self.name = name
        self.wheels = wheels
    }

    convenience init(car name: String) {
        self.init(name: name, wheels: 4)
    }

    deinit { print("\(name) is gone") }
}

var car: Vehicle? = Vehicle(car: "van")
print(car?.wheels ?? 0)
car = nil
```

Output:
```text
4
van is gone
```

`deinit` runs just before the object is freed. In a subclass, the initializer first sets its own new properties, then calls `super.init`, and only then may use `self` freely or change inherited properties. This order makes sure that no method can see a property without a value.

### Who may use what

**Access control** hides details, so that you can change them later without breaking other code.

| Level | Visible in |
|---|---|
| `private` | the type, and its extensions in the same file |
| `fileprivate` | the file |
| `internal` | the module, meaning your app or library (the default) |
| `package` | all modules of the same package |
| `public` | everywhere, but other modules cannot subclass or override |
| `open` | everywhere, and other modules may subclass and override |

The form `private(set) var` is very useful: everybody may read the property, but only the type may change it.

```swift
struct Stock {
    private(set) var count = 0

    mutating func add(_ amount: Int) {
        count += max(0, amount)
    }
}

var stock = Stock()
stock.add(5)
stock.add(-9)
print(stock.count)
```

Output:
```text
5
```

`stock.count = -1` does not compile outside the type, so the rule in `add` always holds. Start with `private` and open only what others need.

### Exercise

Write a struct `Percent` that can only hold 0 to 100. `Percent(140)` must give `nil`. It has a read-only `value`, a computed `fraction` (0.25 for 25) and a static constant `full`.

### Solution

```swift
struct Percent {
    let value: Int
    static let full = Percent(100)!

    init?(_ value: Int) {
        guard (0...100).contains(value) else { return nil }
        self.value = value
    }

    var fraction: Double { Double(value) / 100 }
}

print(Percent(25)?.fraction ?? -1, Percent(140) == nil)
print(Percent.full.value)
```

Output:
```text
0.25 true
100
```

`value` is a `let`, so it cannot change after the check. The forced unwrap in `full` is fine: 100 is our own constant and always passes.

### Key points

- Stored properties hold data, and computed properties work it out on each read.
- Observers do not run while an initializer sets the first value.
- `init?` lets a type refuse bad input, so every existing value is valid.
- `private(set)` allows reading everywhere and writing only inside the type.

### Questions

Question: What is the difference between a computed property and a lazy property?
Answer: A computed property stores nothing and runs its code on every read. A lazy property runs its code once at the first read and then stores the result, so it must be a variable.

Question: What is the difference between public and open?
Answer: Both are visible in other modules. A `public` class cannot be subclassed and its methods cannot be overridden outside its module. `open` allows both, which is a promise that the author must keep.

Question: Why does a struct lose its automatic initializer?
Answer: It disappears when you write your own initializer in the struct itself, because Swift assumes that yours contains rules that must not be skipped. Put your initializer in an extension to keep both.

Question: What is the job of a convenience initializer?
Answer: It gives a shorter way to create a class instance, for example with default values. It must call another initializer of the same class, and in the end a designated one sets all properties.
