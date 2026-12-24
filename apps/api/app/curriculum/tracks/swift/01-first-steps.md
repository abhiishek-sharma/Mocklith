---
title: First steps
level: basic
---

## Set up Swift and run a program
Swift is a compiled language with strict types. It was made for the phones and computers of Apple, but the compiler is open source, and it also runs on Linux and Windows. People use it for apps, for servers and for command line tools. The compiler checks a lot before your program starts, so many mistakes that would crash a program in other languages never reach the user.

### Install and run

On a Mac, install **Xcode**. It contains the compiler, an editor and the phone simulator. On Linux or Windows, install the Swift toolchain from the language's own site. Then check it in a terminal.

```bash
swift --version
swift hello.swift
swiftc hello.swift -o hello
./hello
```

The second line runs a file directly, which is good for trying things out. `swiftc` compiles the file into a program that you can start later. `swift repl` opens a prompt where each line runs at once. Real projects use a package, which you build in the project chapter near the end of this course.

A Swift file named `main.swift`, or a single file that you run alone, may contain statements at the top level. No `main` function is needed, and lines do not end with a semicolon.

### Constants and variables

`let` makes a **constant** and `var` makes a **variable**. Use `let` until you need to change the value. The compiler warns you when a `var` never changes.

```swift
let seats = 40
var sold = 12
sold += 5
let price = 7.5
let income = Double(sold) * price
print("Sold \(sold) of \(seats)")
print("Income: \(income)")
```

Output:
```text
Sold 17 of 40
Income: 127.5
```

You did not write any types, but every value has one. The compiler works it out from the first value: `seats` is an `Int` and `price` is a `Double`. This is **type inference**. You can also write the type yourself, as in `let limit: Double = 40`. A variable never changes its type later. `\(...)` inside a string puts a value into the text.

### Basic types

| Type | Holds | Example |
|---|---|---|
| `Int` | whole numbers, 64 bits on current devices | `42`, `1_000_000` |
| `Double` | decimal numbers, 64 bits | `3.5` |
| `Float` | decimal numbers, 32 bits, less exact | `Float(3.5)` |
| `Bool` | `true` or `false` | `sold > 10` |
| `String` | text | `"tea"` |
| `Character` | one character of a text | `let c: Character = "t"` |
| `UInt8`, `Int32` and others | whole numbers of a fixed size | bytes, file formats |

### No silent conversion

Swift never mixes number types on its own. `sold * price` does not compile, because one is an `Int` and the other a `Double`. You write `Double(sold)`, and a reader sees where the conversion happens.

```swift
print(7 / 2, 7.0 / 2, -7 % 3)
print(0.1 + 0.2)
print(Int(3.99))
print(Int("42") ?? 0, Int("4x") ?? 0)
```

Output:
```text
3 3.5 -1
0.30000000000000004
3
42 0
```

Dividing two whole numbers drops the rest. `%` gives the remainder and keeps the sign of the left side. Decimal numbers are stored in binary, so `0.1 + 0.2` is not exactly `0.3`. For money, count whole cents in an `Int`, or use the `Decimal` type from Foundation, the standard helper library. `Int("4x")` can fail, so it gives an optional. `??` supplies a fallback. The next chapter explains optionals.

### Overflow stops the program

An `Int8` holds -128 to 127. In many languages, going past the limit silently wraps around and gives a wrong number. Swift stops the program instead. A crash is bad, but a wrong balance that nobody notices is worse. When you do want to wrap, for example in a checksum, use the operators `&+`, `&-` and `&*`.

```swift
let small: UInt8 = 250
print(small &+ 10)
let (result, overflow) = small.addingReportingOverflow(10)
print(result, overflow)
```

Output:
```text
4
4 true
```

The second form tells you whether the limit was passed, so you can react.

### Exercise

A cinema has rows of 14 seats and a group of 45 people. Print how many full rows the group fills, how many people sit in the last row, and the average number of people per row used as a decimal number with 4 rows.

### Solution

```swift
let people = 45
let seatsInRow = 14
print(people / seatsInRow)
print(people % seatsInRow)
print(Double(people) / 4)
```

Output:
```text
3
3
11.25
```

`Double(people) / 4` converts first. `Double(people / 4)` would divide whole numbers first and give 11.0.

### Key points

- Use `let` by default and `var` only for values that change.
- Types are inferred, fixed, and never converted silently.
- Whole number division drops the rest, and `Int("4x")` gives an optional.
- Overflow stops the program unless you use `&+`, `&-` or `&*`.

### Questions

Question: What is the difference between let and var, and why prefer let?
Answer: `let` makes a constant and `var` a variable. With `let`, a reader knows that the value stays the same, and the compiler can report accidental changes and optimize more easily.

Question: Does type inference mean that Swift is dynamically typed?
Answer: No. The compiler decides each type before the program runs, and the type never changes. Inference only saves you from writing it.

Question: What happens when an Int8 with the value 127 is increased by one?
Answer: The program stops with a runtime error, because Swift checks for overflow. If wrapping is wanted, use `&+`, or call `addingReportingOverflow` to get the result together with a flag.

Question: Why does multiplying an Int by a Double not compile?
Answer: Swift has no implicit number conversion, because it can lose precision or hide mistakes. You convert one side yourself, for example with `Double(count)`.

## Conditions, loops and switch
A program needs to choose and to repeat. Swift has the usual `if`, `for` and `while`, but it also has a `switch` that is much stronger than in older languages. It is used all the time, so learn it well early.

### If and conditional values

The condition of an `if` must be a `Bool`. `if count` does not compile when `count` is a number. You write `if count > 0`. Round brackets are not needed, but curly brackets always are, even for one line.

`if` can also produce a value. Each branch then holds one expression of the same type.

```swift
let temperatures = [18, 25, 31]
for (index, value) in temperatures.enumerated() {
    let label = if value >= 30 { "hot" } else { value >= 20 ? "warm" : "cool" }
    print(index, label)
}
```

Output:
```text
0 cool
1 warm
2 hot
```

The part `value >= 20 ? "warm" : "cool"` is the **ternary** form for a short choice: condition, value if true, value if false. Combine conditions with `&&`, `||` and `!`. The right side of `&&` runs only when the left side is true.

### Loops and ranges

`for name in names` visits each item. `enumerated()` adds a counter that starts at 0. To count, loop over a **range**.

| Range | Values |
|---|---|
| `1...5` | 1 to 5, with the end |
| `0..<5` | 0 to 4, without the end |
| `3...` | from 3 on, for slices and patterns |
| `stride(from: 10, to: 0, by: -4)` | 10, 6, 2 |

If you do not need the counter, write `for _ in 1...3`. `while` checks its condition first. `repeat { } while` runs the body at least once.

`continue` goes to the next round, and `break` leaves the loop. With nested loops, give the outer loop a **label** and name it.

```swift
let rows = [[3, 8], [5, -1], [9, 2]]
search: for (number, row) in rows.enumerated() {
    for value in row where value < 0 {
        print("found \(value) in row \(number)")
        break search
    }
    print("row \(number) is fine")
}
```

Output:
```text
row 0 is fine
found -1 in row 1
```

Without the label, `break` would leave only the inner loop. `where` after the loop header filters the items, so the body runs only for matching ones.

> `for i in 5...1` compiles and then stops the program, because a range must not start above its end. This happens with an empty list and `0...items.count - 1`. Use `items.indices`, or better, loop over the items.

### Switch must cover everything

A `switch` compares a value with patterns from top to bottom, and the first match runs. It differs from C in two ways. The cases do not run into each other, so you need no `break`. And the cases must be **exhaustive**: every possible value must be covered, or the code does not compile.

```swift
func shipping(weight: Int, express: Bool) -> String {
    switch (weight, express) {
    case (...0, _):
        return "invalid weight"
    case (1...5, false):
        return "letter post"
    case (1...5, true), (6...20, true):
        return "courier"
    case let (kilos, _) where kilos > 1000:
        return "truck for \(kilos) kg"
    default:
        return "parcel post"
    }
}

print(shipping(weight: 3, express: false))
print(shipping(weight: 12, express: true))
print(shipping(weight: 2000, express: false))
print(shipping(weight: 30, express: true))
```

Output:
```text
letter post
courier
truck for 2000 kg
parcel post
```

This switch looks at two values at once by putting them into a **tuple**, a small group of values in brackets. `_` matches anything. `1...5` matches a range. `let (kilos, _)` takes the value out and names it, and `where` adds a condition. Several patterns can share one case, separated by commas.

`default` catches the rest. When you switch over your own enum, which you meet in the next chapter, leave `default` out. The compiler then tells you each place to update when a case is added.

`switch` can also produce a value, like `if`:

```swift
let day = 6
let kind = switch day {
case 6, 7: "weekend"
default: "work day"
}
print(kind)
```

Output:
```text
weekend
```

### Exercise

Write `grade(_ points: Int) -> String`. It returns "A" for 90 to 100, "B" for 75 to 89, "C" for 50 to 74, "F" for 0 to 49 and "invalid" for everything else. Print the grades for 90, 74, 0 and 101.

### Solution

```swift
func grade(_ points: Int) -> String {
    switch points {
    case 90...100: return "A"
    case 75..<90: return "B"
    case 50..<75: return "C"
    case 0..<50: return "F"
    default: return "invalid"
    }
}

for points in [90, 74, 0, 101] {
    print(points, grade(points))
}
```

Output:
```text
90 A
74 C
0 F
101 invalid
```

The ranges with `..<` use the start of the case above, so there is no gap and no overlap.

### Key points

- Conditions must be of type `Bool`, and curly brackets are required.
- `a...b` includes the end and `a..<b` does not. A range whose start is above its end stops the program.
- `switch` runs one case only, needs no `break` and must cover all values.
- Patterns can use ranges, tuples, `let` and `where`.

### Questions

Question: How does a Swift switch differ from a switch in C?
Answer: Cases do not fall into the next one, so no `break` is needed. It must cover every value. And it can match ranges, tuples, enum data and extra `where` conditions, not only single constants.

Question: Why does a loop over `0...items.count - 1` crash for an empty array?
Answer: The end becomes -1, and a range must not end before it starts. Loop over the items directly or over `items.indices`, which is empty for an empty array.

Question: How do you leave two nested loops at once?
Answer: Put a label before the outer loop, such as `search:`, and write `break search`. Another good way is to move the loops into a function and return.

## Functions and argument labels
You give a piece of work a name by putting it into a function. Swift functions read almost like sentences, because each argument can have a label. It looks strange at first, and then other languages look strange.

### Labels and names

```swift
func move(
    _ file: String, from source: String, to target: String = "archive"
) -> String {
    return "\(file): \(source) to \(target)"
}

print(move("a.txt", from: "inbox", to: "done"))
print(move("b.txt", from: "inbox"))
```

Output:
```text
a.txt: inbox to done
b.txt: inbox to archive
```

Each parameter can have two names. `from` is the **argument label**, which the caller writes. `source` is the **parameter name**, which the body uses. With one name only, it serves as both. An underscore means that the caller writes no label. A default value, such as `"archive"`, lets the caller leave the argument out.

`-> String` is the type of the result. If the body is one expression, you may drop `return`. A function without an arrow returns nothing. Labels are part of the function's full name, `move(_:from:to:)`, so two functions with the same first name and different labels can live side by side.

Good labels make a call read as a phrase: `insert(item, at: 3)`. Labels also stop you from mixing up two arguments of the same type.

### Several results

A function returns one value, but that value can be a **tuple** with named parts.

```swift
func summary(of values: [Int]) -> (low: Int, high: Int, total: Int) {
    var low = values[0], high = values[0], total = 0
    for value in values {
        low = min(low, value)
        high = max(high, value)
        total += value
    }
    return (low, high, total)
}

let result = summary(of: [4, 9, 2])
print(result.low, result.high)
let (_, _, total) = summary(of: [1, 2])
print(total)
```

Output:
```text
2 9
3
```

You read the parts by name, or split the tuple into constants. A tuple suits a small result that is used at once. If it travels through your program, make a struct. This function stops the program for an empty list, because `values[0]` does not exist. In the next chapter you learn to return an optional for that.

### Changing the caller's value

Parameters are constants. `values.append(1)` inside the function above would not compile. This is on purpose: a call should not change your data by surprise. When a function must change a value of the caller, mark the parameter `inout`, and mark the argument with `&`.

```swift
func applyDiscount(_ prices: inout [Int], percent: Int) {
    for index in prices.indices {
        prices[index] = prices[index] * (100 - percent) / 100
    }
}

var prices = [200, 50]
applyDiscount(&prices, percent: 10)
print(prices)
```

Output:
```text
[180, 45]
```

The `&` warns the reader that this call may change `prices`. You can pass only a `var`, not a constant or a literal. Use `inout` rarely. Returning a new value is easier to follow and to test. You already know one `inout` function: `+=`.

### More forms

A **variadic** parameter takes any number of values: `func add(_ numbers: Int...) -> Int`. Inside, `numbers` is an array.

If the caller ignores a result, the compiler warns. Mark the function `@discardableResult` when ignoring is normal, for example for `remove`, which also returns the removed item.

Functions can be nested inside other functions, which keeps helpers private. And a function is a value with a type of its own, such as `(Int) -> Int`. You can store it and pass it on:

```swift
func double(_ x: Int) -> Int { x * 2 }

func twice(_ value: Int, using change: (Int) -> Int) -> Int {
    change(change(value))
}

print(twice(5, using: double))
```

Output:
```text
20
```

This is the base for closures, which come later.

### Exercise

Write `clamp(_:to:)`, which keeps an `Int` inside a closed range: `clamp(12, to: 0...10)` returns 10. Then write `clampAll(_:to:)`, which changes an array in place.

### Solution

```swift
func clamp(_ value: Int, to range: ClosedRange<Int>) -> Int {
    min(max(value, range.lowerBound), range.upperBound)
}

func clampAll(_ values: inout [Int], to range: ClosedRange<Int>) {
    for index in values.indices {
        values[index] = clamp(values[index], to: range)
    }
}

var levels = [12, -3, 7]
print(clamp(12, to: 0...10))
clampAll(&levels, to: 0...10)
print(levels)
```

Output:
```text
10
[10, 0, 7]
```

The second function uses the first, so the rule exists only once. `0...10` is a value of type `ClosedRange<Int>`.

### Key points

- The label is for the caller and the parameter name is for the body. `_` removes the label.
- Parameters are constants. `inout` with `&` lets a function change the caller's variable.
- Return a tuple for a small group of results and a struct for a larger one.
- Functions are values with types such as `(Int) -> Int`.

### Questions

Question: What are argument labels for?
Answer: They are the names a caller writes, separate from the names used in the body. They make a call read like a phrase, prevent mixing up arguments, and are part of the function's name, so they allow overloads.

Question: What does inout do?
Answer: It lets a function change a variable of the caller. The value is passed in, changed and written back when the function ends. The caller marks the argument with `&`, so the change is visible at the call.

Question: When would you return a struct instead of a tuple?
Answer: When the result is used in many places, needs methods or must adopt protocols such as Equatable or Codable. A tuple is fine for two or three values that the caller unpacks at once.

## Strings and characters
Text looks simple until a name with an accent has the wrong length. Many languages count bytes or code units. Swift counts what a person sees as one character. This makes strings correct by default, and it also explains why you cannot write `text[0]`.

### Characters are what people see

```swift
let short = "caf\u{E9}"
let long = "cafe\u{301}"
print(short.count, long.count)
print(short.unicodeScalars.count, long.unicodeScalars.count)
print(short.utf8.count, long.utf8.count)
print(short == long)
```

Output:
```text
4 4
4 5
5 6
true
```

Both strings show the word "café". The first uses one code point for the last letter. The second uses a plain `e` followed by a combining accent. For Swift, both have four characters, and they are equal.

There are three layers. A **byte** is what is stored, and Swift strings use UTF-8. A **Unicode scalar** is a code point, a number for a symbol. A `Character` is one or more scalars that show as one symbol. You reach the layers with `utf8`, `unicodeScalars` and the string itself.

### Why there is no text[0]

Characters have different sizes in memory. To find the fifth one, Swift must walk from the start. An integer index would look cheap and be slow, and a loop with it would take quadratic time. So a string uses its own index type.

```swift
let code = "AB-2048"
if let dash = code.firstIndex(of: "-") {
    let letters = code[..<dash]
    let digits = code[code.index(after: dash)...]
    print(letters, digits)
}
let first: Character = code.first ?? "?"
print(code.prefix(2), code.suffix(4), first)
```

Output:
```text
AB 2048
AB 2048 A
```

Most code never touches an index. Use `first`, `last`, `prefix`, `suffix`, `dropFirst` and `split`. `text.count` also walks through the whole string, so check for an empty string with `isEmpty`, which is instant.

### Substrings share memory

A slice has the type `Substring`. It does not copy the text. It points into the original, which makes it fast, but it also keeps the whole original in memory. So use substrings for short work and turn them into a `String` before you store them: `String(letters)`. A function that wants a `String` does not accept a `Substring`, which reminds you of this.

### Everyday methods

```swift
let line = "milk,tea,,bread"
print(line.split(separator: ","))
print(line.split(separator: ",", omittingEmptySubsequences: false).count)
print(["a", "b", "c"].joined(separator: "-"))
print("Tea".uppercased(), "tea" < "ten", line.contains("bread"))
print(line.hasPrefix("milk"), String(repeating: "=", count: 5))
print(String("stressed".reversed()))
```

Output:
```text
["milk", "tea", "bread"]
4
a-b-c
TEA true true
true =====
desserts
```

`split` drops empty parts by default. If your data has columns, that shifts them, so pass `omittingEmptySubsequences: false`. `<` compares by Unicode values, not by the rules of a language. To sort names for people, use Foundation's `localizedStandardCompare`.

A `Character` answers questions about itself: `isLetter`, `isNumber`, `isWhitespace`, `isUppercase`.

### Writing strings in code

Three quotes start a text over several lines. The position of the closing quotes decides how much space is removed from the left. A backslash is an escape: `\n` is a new line, `\"` a quote, `\t` a tab. In a **raw string**, written `#"..."#`, backslashes are normal characters, which helps with patterns and paths.

```swift
let name = "Mina"
let letter = """
    Dear \(name),
      thank you.
    """
print(letter)
print(#"C:\new\table"#)
```

Output:
```text
Dear Mina,
  thank you.
C:\new\table
```

### Changing strings

A `var` string can grow with `+=` and `append`. Strings are values: a copy is independent, as you will see with structs. When you build a long text from many parts, append to one string or collect the parts in an array and join them.

### Exercise

Write `isPalindrome(_ text: String) -> Bool`. It ignores case and everything that is not a letter or a number. "Never odd, or even" returns true.

### Solution

```swift
func isPalindrome(_ text: String) -> Bool {
    let letters = text.lowercased().filter { $0.isLetter || $0.isNumber }
    return letters == String(letters.reversed())
}

print(isPalindrome("Never odd, or even"))
print(isPalindrome("Swift"))
```

Output:
```text
true
false
```

`filter` on a string keeps the characters for which the condition holds. `$0` is the current character. You learn this short form in the lesson on closures. A string that has no letters at all counts as a palindrome here.

### Key points

- A `Character` is what a person sees, and it may consist of several Unicode scalars.
- `count` walks through the string. Use `isEmpty` to test for empty text.
- Strings use their own index type, because characters have different sizes.
- A `Substring` shares memory with its string. Convert it before you store it.

### Questions

Question: Why can you not access a character of a Swift string with an integer?
Answer: Characters take different numbers of bytes, so finding position n means walking from the start. Swift does not hide this slow step behind a simple subscript and uses `String.Index` instead.

Question: What is a Substring, and why should you not keep it for long?
Answer: It is a view into another string without a copy. While it lives, the whole original text stays in memory. Convert it with `String(...)` before you store it.

Question: Two strings look the same but have a different number of bytes. Can they be equal in Swift?
Answer: Yes. Swift compares characters by canonical equivalence. A letter with an accent as one code point equals the same letter followed by a combining accent.

Question: Why is `text.isEmpty` better than `text.count == 0`?
Answer: `count` must look at every character to find the borders, so it takes time in proportion to the length. `isEmpty` only checks whether there is a first one.
