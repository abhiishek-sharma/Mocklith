---
title: Project: an expense tool for the command line
level: advanced
---

## Step 1: a package, the rules and their tests
You will build `expenses`, a program for the terminal. It stores what you spend and prints a report per category. It is small, but it has the parts of every real project: a package, rules without side effects, storage, input from outside, errors and tests.

```text
$ expenses add 4.50 food tea and cake
added 4.50 food
$ expenses report
food 4.50
total 4.50
```

### The package

A **package** is a folder with a `Package.swift`, which describes how to build it.

```bash
mkdir Expenses && cd Expenses
swift package init --type executable
swift build
swift run
swift test
```

Change the description to two targets:

```swift
// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "Expenses",
    targets: [
        .target(name: "ExpenseCore"),
        .executableTarget(name: "expenses", dependencies: ["ExpenseCore"]),
        .testTarget(name: "ExpenseCoreTests", dependencies: ["ExpenseCore"]),
    ]
)
```

A **target** is one module, built from a folder with its name in `Sources` or `Tests`. The rules go into the library `ExpenseCore`. The program `expenses` is a thin layer on top. Tests then check the library without starting a program, and an app could use the same library later.

```text
Expenses/
  Package.swift
  Sources/ExpenseCore/Money.swift  Ledger.swift  Command.swift  Store.swift
  Sources/expenses/main.swift
  Tests/ExpenseCoreTests/LedgerTests.swift
```

A library from elsewhere is listed under `dependencies:` with its address and a version, such as `from: "1.2.0"`. This means any version from 1.2.0 up to, but not including, 2.0.0. The exact versions that were chosen are written to `Package.resolved`. Commit that file for a program, so that everybody builds the same.

> A different module sees only what is `public`. In the package, mark `Money`, `Ledger`, their members and their initializers `public`. The code below leaves the word out to stay short.

### Money first

The first type is the amount. Money as a `Double` collects small errors, so count cents. Parsing is where bad input arrives, so it must be strict.

```swift
struct Money: Hashable, Codable, CustomStringConvertible {
    var cents: Int

    init(cents: Int) { self.cents = cents }

    init?(_ text: String) {
        let parts = text.split(separator: ".", omittingEmptySubsequences: false)
        let allDigits = parts.allSatisfy { part in
            !part.isEmpty && part.allSatisfy { ("0"..."9").contains($0) }
        }
        guard allDigits, parts.count <= 2, let units = Int(parts[0]) else {
            return nil
        }
        guard units < 1_000_000 else { return nil }
        var rest = 0
        if parts.count == 2 {
            guard parts[1].count == 2 else { return nil }
            rest = Int(parts[1]) ?? 0
        }
        cents = units * 100 + rest
    }

    var description: String {
        let rest = cents % 100
        return "\(cents / 100).\(rest < 10 ? "0" : "")\(rest)"
    }

    static func + (left: Money, right: Money) -> Money {
        Money(cents: left.cents + right.cents)
    }
}

for text in ["4.50", "12", "0.07", "4.5", "-3", "", "1.2.3"] {
    print(text.isEmpty ? "(empty)" : text, Money(text)?.description ?? "refused")
}
```

Output:
```text
4.50 4.50
12 12.00
0.07 0.07
4.5 refused
-3 refused
(empty) refused
1.2.3 refused
```

Three choices are worth a look. "4.5" is refused, because the user may have meant 4.05. Digits are checked by hand, because `Int("-3")` and `Int("+3")` would pass. And the limit of a million makes sure that the later multiplication cannot overflow and stop the program.

### The ledger

The **ledger** is the list of expenses with its rules. It is a struct, it knows nothing about files or the screen, and so it is simple to test.

```swift
struct Expense: Codable, Equatable {
    let cents: Int
    let category: String
    let note: String
}

struct Ledger: Codable, Equatable {
    private(set) var expenses: [Expense] = []

    mutating func add(_ expense: Expense) {
        expenses.append(expense)
    }

    func totals() -> [(category: String, cents: Int)] {
        let sums = expenses.reduce(into: [String: Int]()) { result, expense in
            result[expense.category, default: 0] += expense.cents
        }
        return sums.map { (category: $0.key, cents: $0.value) }
            .sorted { ($1.cents, $0.category) < ($0.cents, $1.category) }
    }
}

var ledger = Ledger()
ledger.add(Expense(cents: 450, category: "food", note: "tea"))
ledger.add(Expense(cents: 900, category: "travel", note: "bus"))
ledger.add(Expense(cents: 450, category: "books", note: "used"))
for line in ledger.totals() { print(line.category, line.cents) }
```

Output:
```text
travel 900
books 450
food 450
```

The largest sum comes first, and equal sums are sorted by name. Without the second rule, the order of equal sums would come from the dictionary and change in each run. A test for it would then fail now and then, which is the worst kind of test.

In the real package, `Expense` holds a `Money`. Here it holds cents, so that the program stands alone.

### Tests for the rules

```swift
import Testing
@testable import ExpenseCore

struct MoneyTests {
    @Test(arguments: [("4.50", 450), ("12", 1200), ("0.07", 7)])
    func reads(text: String, cents: Int) throws {
        let money = try #require(Money(text))
        #expect(money.cents == cents)
        #expect(Money(money.description) == money)
    }

    @Test(arguments: ["", "4.5", "-3", "1.2.3", "tea", "99999999999999999999"])
    func refuses(text: String) {
        #expect(Money(text) == nil)
    }
}
```

The third line of the first test is a **round trip**: writing a value and reading it again must give the same value. The last bad input is larger than an `Int`, so `Int(...)` returns `nil`, and nothing crashes.

### Exercise

Add `func filtered(category: String) -> Ledger` to the ledger. The comparison ignores upper and lower case. Say what you would test.

### Solution

```swift
extension Ledger {
    func filtered(category: String) -> Ledger {
        var result = Ledger()
        for expense in expenses
        where expense.category.lowercased() == category.lowercased() {
            result.add(expense)
        }
        return result
    }
}
```

Test a match with different case, no match, and that the original ledger is unchanged. Returning a `Ledger` and not an array means that `totals()` works on the result too. Better still, store categories in lower case when they are read, so that "Food" and "food" are one line in the report.

### Key points

- A package has a `Package.swift` with targets, and `swift build`, `run` and `test` work with it.
- Put the rules into a library target and keep the program thin.
- Refuse bad input at the edge, in an `init?` or a throwing function.
- Give every sorted output a second key, so that the order is always the same.

### Questions

Question: Why split a command line program into a library and an executable target?
Answer: The library holds the rules and can be tested and reused without starting the program. The executable only reads arguments, calls the library and prints.

Question: What is Package.resolved for?
Answer: It records the exact version of each dependency that was chosen. With it in the repository, every developer and the build server use the same versions until somebody updates on purpose.

Question: Why is Double a poor type for money?
Answer: Values such as 0.1 have no exact binary form, so sums drift by small amounts and comparisons fail. Whole cents in an Int, or the Decimal type, are exact.

## Step 2: commands, storage and the finished program
The rules are done. Now connect them to the outside: words typed by a user and a file on the disk. Both can be wrong in many ways, and the program must give a clear message instead of a crash.

### Commands as an enum

Turn the raw words into a type as early as possible. After that, no other code deals with loose strings.

```swift
enum Command: Equatable {
    case add(cents: Int, category: String, note: String)
    case report
    case help
}

enum UsageError: Error, Equatable {
    case unknown(String)
    case missing(String)
    case badAmount(String)
}

func parse(_ words: [String], amount: (String) -> Int?) throws -> Command {
    switch words.first {
    case nil, "help":
        return .help
    case "report":
        return .report
    case "add":
        guard words.count >= 2 else { throw UsageError.missing("amount") }
        guard let cents = amount(words[1]) else {
            throw UsageError.badAmount(words[1])
        }
        guard words.count >= 3 else { throw UsageError.missing("category") }
        let note = words.dropFirst(3).joined(separator: " ")
        return .add(cents: cents, category: words[2].lowercased(), note: note)
    case let other?:
        throw UsageError.unknown(other)
    }
}

let inputs = [
    ["add", "450", "Food", "tea", "and", "cake"], ["add", "x"], ["ad"], [],
]
for words in inputs {
    do {
        print(try parse(words) { Int($0) })
    } catch {
        print("error: \(error)")
    }
}
```

Output:
```text
add(cents: 450, category: "food", note: "tea and cake")
error: badAmount("x")
error: unknown("ad")
help
```

The switch works on an optional. `nil` is the case without any word, and `case let other?` matches every remaining value and unwraps it. The function reads no global state and prints nothing, so a test can call it with any list of words. In the package, the amount is read with `Money(_:)` instead of the closure.

### Storage behind a protocol

The program must remember its data. Hide the way behind a protocol, so that tests need no disk.

```swift
import Foundation

struct Item: Codable, Equatable {
    let cents: Int
    let category: String
}

protocol Store {
    func load() throws -> [Item]
    func save(_ items: [Item]) throws
}

struct FileStore: Store {
    let url: URL

    func load() throws -> [Item] {
        do {
            let data = try Data(contentsOf: url)
            return try JSONDecoder().decode([Item].self, from: data)
        } catch let error as CocoaError where error.code == .fileReadNoSuchFile {
            return []
        }
    }

    func save(_ items: [Item]) throws {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        try encoder.encode(items).write(to: url, options: .atomic)
    }
}

let folder = FileManager.default.temporaryDirectory
let store = FileStore(url: folder.appendingPathComponent("expenses-demo.json"))
try? FileManager.default.removeItem(at: store.url)
print(try store.load().count)
try store.save([Item(cents: 450, category: "food")])
print(try store.load() == [Item(cents: 450, category: "food")])
try FileManager.default.removeItem(at: store.url)
```

Output:
```text
0
true
```

Look at the `catch`. A missing file is normal on the first start and gives an empty list. Every other failure is passed on. If you wrote `(try? ...) ?? []`, a damaged file would look like an empty one, and the next `save` would destroy all data. This is a very common real bug.

`.atomic` protects the old file if the program is stopped while it writes. In a test, use a second type, `MemoryStore`, that keeps the array in a class.

### The program itself

`main.swift` connects the parts and does nothing clever:

```swift
import ExpenseCore
import Foundation

let home = FileManager.default.homeDirectoryForCurrentUser
let store = FileStore(url: home.appendingPathComponent(".expenses.json"))

do {
    let words = Array(CommandLine.arguments.dropFirst())
    let output = try run(parse(words), store: store)
    print(output)
} catch let error as UsageError {
    FileHandle.standardError.write(Data("\(error.message)\n".utf8))
    exit(2)
} catch {
    FileHandle.standardError.write(Data("cannot go on: \(error)\n".utf8))
    exit(1)
}
```

The first entry of `arguments` is the program itself, so it is dropped. `message` is a small computed property on `UsageError` that turns each case into a sentence. Errors go to the **standard error** stream and not to the normal output, so that `expenses report > may.txt` does not write a message into the file. The **exit code** tells scripts what happened: 0 is success, 2 is wrong usage by custom, and 1 is any other failure.

`run` lives in the library. It takes a command and a store and returns the text to print:

```swift
public func run(_ command: Command, store: any Store) throws -> String {
    switch command {
    case .help:
        return "usage: expenses add <amount> <category> [note] | report"
    case .add(let money, let category, let note):
        var ledger = try store.load()
        ledger.add(Expense(money: money, category: category, note: note))
        try store.save(ledger)
        return "added \(money) \(category)"
    case .report:
        let ledger = try store.load()
        let lines = ledger.totals().map { "\($0.category) \($0.money)" }
        return (lines + ["total \(ledger.total)"]).joined(separator: "\n")
    }
}
```

Because `run` returns text, one test can add two expenses and compare the full report, all in memory.

### Ship it

Build with `swift build -c release`, and copy the file from `.build/release/expenses` to a folder in your path. For a Linux server, `--static-swift-stdlib` includes the Swift library, so that the target machine needs no toolchain. Let a build server run `swift build` and `swift test` for each change.

For larger tools, use the package `swift-argument-parser` instead of your own `parse`. It gives you options, checks and a help text from a struct with properties.

### What to do next

Add dates and `report --month 2026-03`. Add `undo`, which removes the last expense. If two copies of the program may run at once, one can overwrite the other's change, since both load, change and save. A database such as SQLite solves that better than a lock file.

### Exercise

Write `MemoryStore` for the protocol `Store` with items of type `Item`, and show that data saved through it can be loaded again.

### Solution

```swift
struct Item: Equatable {
    let cents: Int
    let category: String
}

protocol Store {
    func load() throws -> [Item]
    func save(_ items: [Item]) throws
}

final class MemoryStore: Store {
    private var items: [Item] = []

    func load() throws -> [Item] { items }
    func save(_ items: [Item]) throws { self.items = items }
}

let store: any Store = MemoryStore()
try store.save(store.load() + [Item(cents: 90, category: "books")])
print(try store.load().map(\.category))
```

Output:
```text
["books"]
```

It must be a class, because `save` is not `mutating` in the protocol, and because all users of the store should see the same data.

### Key points

- Turn raw input into an enum at the border, and work with types from then on.
- Treat a missing file and a damaged file differently, or you will lose data.
- Write errors to standard error and return an exit code other than 0.
- Functions that return text are easier to test than functions that print.

### Questions

Question: Why is `(try? store.load()) ?? []` dangerous before a save?
Answer: Every failure becomes an empty list, also a damaged file or missing rights. The next save then replaces the real data with almost nothing. Only a missing file should count as empty.

Question: How do you test a command line program without starting it?
Answer: Put parsing and running into functions of a library. They take words and a store and return a value or text. The test passes a store in memory and compares the result.

Question: Why write error messages to standard error?
Answer: Users redirect the normal output into files or other programs. Messages on standard error stay visible and do not mix with the data. The exit code tells scripts that something failed.
