---
title: First steps
level: basic
---

## Set up Kotlin and run a program
Kotlin is a programming language with static types. This means that the compiler knows the type of every value before the program runs, so it finds many mistakes early. Kotlin is used most for Android apps and for servers. It works together with Java: a project can hold both languages, and each can call the other.

### What happens to your code

You write text files that end in `.kt`. The Kotlin **compiler** turns them into something that a machine can run. What it makes depends on the **target**.

| Target | What the compiler makes | Used for |
|---|---|---|
| Kotlin/JVM | bytecode in `.class` files, the same format as Java | servers, desktop tools |
| Android | bytecode that the build changes for Android | phone apps |
| Kotlin/Native | a machine program | iOS code, small tools |
| Kotlin/JS and Wasm | JavaScript or WebAssembly | code for browsers |

This course uses the JVM, the virtual machine that also runs Java. You need a **JDK**, which is the Java development kit, because it contains that machine.

### Your first program

```kotlin
fun main() {
    val language = "Kotlin"
    println("Hello from $language")
}
```

Output:
```text
Hello from Kotlin
```

- `fun` declares a function. The function named `main` is where a program starts.
- The code between `{` and `}` is the body.
- `val language = "Kotlin"` gives a name to a text value.
- `println` prints a line. It belongs to the standard library, and you need no import for it.
- `$language` inside the text is replaced by the value.

There is no semicolon at the end of a line. You need one only to put two statements on the same line. A function does not have to be inside a class, unlike in Java.

If the program should read words from the command line, write `fun main(args: Array<String>)`. The words are then in `args`.

### Three ways to run it

An editor is the easiest way. IntelliJ IDEA and Android Studio support Kotlin directly. Create a Kotlin project, open the file and click the green arrow beside `main`.

With the command line compiler, two steps do the same:

```bash
kotlinc hello.kt -include-runtime -d hello.jar
java -jar hello.jar
```

`-include-runtime` puts the Kotlin standard library into the jar file. Without it, `java` cannot find classes that your program needs.

Real projects use a build tool, normally **Gradle**. It downloads libraries, compiles the code, runs the tests and packs the result. Its settings are written in Kotlin too.

```kotlin
plugins {
    kotlin("jvm") version "2.2.0"
    application
}

repositories { mavenCentral() }

dependencies { testImplementation(kotlin("test")) }

kotlin { jvmToolchain(21) }

application { mainClass.set("MainKt") }

tasks.test { useJUnitPlatform() }
```

This file is called `build.gradle.kts`. The code goes in `src/main/kotlin` and the tests in `src/test/kotlin`. `./gradlew run` starts the program and `./gradlew test` runs the tests. The name `MainKt` surprises many beginners. The JVM knows only classes, so the compiler puts the functions of a file `Main.kt` into a class with the name `MainKt`.

### Reading the messages of the compiler

A message has a file, a line, a column and a sentence. Start with the first error, because one mistake can cause several more below it.

```text
main.kt:3:18: error: unresolved reference: lenght
```

An **error** stops the build. "Unresolved reference" means that the compiler does not know this name. Look for a spelling mistake or a missing import. A **warning** does not stop the build, but it often points to a real problem, such as a variable that is never used.

### Comments and packages

`//` starts a comment to the end of the line, and `/* ... */` can cover several lines. A comment that starts with `/**` is called KDoc. Tools show it when someone uses your function.

A file may begin with `package com.example.shop`. A **package** is a name that groups related code, so that two libraries can both have a class called `Order`. To use a name from another package, write `import com.example.shop.Order` at the top. Common packages such as `kotlin.collections` and `kotlin.text` are imported for you.

> Small experiments do not need a project. `kotlinc` without a file opens an interactive prompt, and the editor offers scratch files with the ending `.kts`.

### Exercise

Write a complete program with two values, `item` with the text `tea` and `count` with the number 3. It prints exactly `Order: 3 x tea`.

### Solution

```kotlin
fun main() {
    val item = "tea"
    val count = 3
    println("Order: $count x $item")
}
```

Output:
```text
Order: 3 x tea
```

The number needs no conversion. A text with `$count` calls the text form of the value for you.

### Key points

- Kotlin has static types and compiles to JVM bytecode, native programs, JavaScript or WebAssembly.
- A program starts in the function `main`, which does not need a class.
- Functions in `Main.kt` end up in a JVM class called `MainKt`.
- Gradle builds real projects from `build.gradle.kts`, with code in `src/main/kotlin`.

### Questions

Question: How can Kotlin and Java code live in one project?
Answer: On the JVM, both compile to the same bytecode format in class files. So Kotlin can call Java classes and Java can call Kotlin classes, and Java libraries work without changes.

Question: Where do top-level functions go on the JVM, which only knows classes?
Answer: The compiler puts them as static methods into a class named after the file. Functions in Main.kt go into MainKt, which is why a build file names MainKt as the main class.

Question: What does the -include-runtime option of kotlinc do?
Answer: It adds the Kotlin standard library to the jar. Without it, running the jar with plain java fails, because classes of the Kotlin library are missing.

## Variables, numbers and text
A program works with values, and it gives names to them. Kotlin has two words for this, and choosing the right one makes code easier to read.

### val and var

`val` declares a name that cannot be assigned again. `var` declares one that can. Use `val` by default. A reader then knows that the name means the same thing until the end of the block.

```kotlin
fun main() {
    val price = 40
    var total = 0
    total += price
    total += price
    println(total)

    val tags = mutableListOf("new")
    tags.add("sale")
    println(tags)
}
```

Output:
```text
80
[new, sale]
```

The second half shows a common trap. `val` fixes the **name**, not the object. `tags` always points at the same list, but the list itself can grow.

You did not write any types, because the compiler works them out from the value. This is called **type inference**. The type is still fixed: `total = "eighty"` does not compile. You can write the type after a colon, as in `val price: Int = 40`. Do this when the value does not make the type clear, and for the public parts of a library.

### Basic types

| Type | Holds | Example |
|---|---|---|
| `Int` | whole numbers, 32 bits, up to about 2.1 billion | `40`, `1_000_000` |
| `Long` | whole numbers, 64 bits | `40L` |
| `Double` | decimal numbers, 64 bits | `2.5` |
| `Float` | decimal numbers, 32 bits | `2.5f` |
| `Byte`, `Short` | small whole numbers, 8 and 16 bits | `val b: Byte = 7` |
| `Boolean` | `true` or `false` | `true` |
| `Char` | one UTF-16 character | `'a'` |
| `String` | text, which never changes | `"tea"` |

All of them look like objects, so you can write `40.toString()`. On the JVM the compiler uses fast primitive numbers where it can. A number that may be missing, or that sits in a list, is stored as an object instead.

Kotlin never changes one number type into another without being told. Passing an `Int` where a `Long` is expected is an error. You call `toLong()`, `toInt()` or `toDouble()`. This prevents silent loss, but you should still know three rules of arithmetic.

```kotlin
fun main() {
    println(7 / 2)
    println(7 / 2.0)
    println(-7 % 3)
    println(Int.MAX_VALUE + 1)
    println(0.1 + 0.2 == 0.3)
    println(9.99.toInt())
}
```

Output:
```text
3
3.5
-1
-2147483648
false
9
```

1. Dividing two whole numbers gives a whole number. The rest is cut off.
2. A result that is too big wraps around and becomes negative. There is no error. Use `Long`, or `Math.addExact` on the JVM, which throws an exception.
3. A `Double` cannot hold 0.1 exactly. For money, count in the smallest unit, such as cents in a `Long`, or use `BigDecimal`.

### Text

A `String` cannot be changed after it was made. Functions such as `uppercase()` return a new one. In double quotes, `$name` inserts a value, and `${...}` inserts the result of any expression.

```kotlin
fun main() {
    val name = " Asha Rao "
    val clean = name.trim()
    println("${clean.length} letters: ${clean.uppercase()}")
    println(clean.split(" "))
    println(clean.substringAfter(" ") + clean[0])
    println("7".padStart(3, '0'))

    val note = """
        Dear $clean,
          your order is ready.
    """.trimIndent()
    println(note)
}
```

Output:
```text
8 letters: ASHA RAO
[Asha, Rao]
RaoA
007
Dear Asha Rao,
  your order is ready.
```

Three quotes start a **raw string**. It can cover several lines, and a backslash has no special meaning in it, which helps with regular expressions. `trimIndent()` removes the spaces that all lines share.

### From text to numbers

Input from users arrives as text. `"12".toInt()` works, but `"12a".toInt()` throws a `NumberFormatException`. `toIntOrNull()` returns the special value `null` for bad input, which means "no value". A later lesson shows how to work with it safely.

A value that is known before the program runs, such as a limit, can be a **constant**: `const val MAX_ITEMS = 50`. It stands outside functions and holds only basic types and text.

### Exercise

Write a program with `val seconds = 7384`. Print the time as hours, minutes and seconds with two digits for the last two. The result is `2:03:04`.

### Solution

```kotlin
fun main() {
    val seconds = 7384
    val hours = seconds / 3600
    val minutes = seconds % 3600 / 60
    val rest = seconds % 60
    val mm = minutes.toString().padStart(2, '0')
    val ss = rest.toString().padStart(2, '0')
    println("$hours:$mm:$ss")
}
```

Output:
```text
2:03:04
```

Whole number division drops the rest, and `%` gives that rest back. Both operators have the same rank, so they are worked out from left to right.

### Key points

- `val` fixes the name, not the object behind it.
- Types are inferred but never change, and number types are never converted silently.
- `Int` overflow wraps around without an error, and `Double` is not exact.
- Strings are immutable, and `$name` and `${expression}` insert values.
- `toIntOrNull` returns null for bad input, where `toInt` throws.

### Questions

Question: What is the difference between val and const val?
Answer: A val is assigned once while the program runs, and its value may come from any calculation. A const val must be known when the code is compiled, can hold only basic types and strings, and is declared at the top level or in an object. The compiler copies its value to the places that use it.

Question: Is an object stored in a val immutable?
Answer: No. The val only stops you from assigning another object to the name. If the object is a mutable list, any code that holds it can still change its content.

Question: Why does Kotlin not accept an Int where a Long is expected?
Answer: The two are different types, and Kotlin does no silent number conversions. You call toLong. This makes each conversion visible, which matters most in the other direction, where data can be lost.

Question: What does Int.MAX_VALUE + 1 give?
Answer: It wraps around to the smallest Int, -2147483648, and throws nothing. Use Long for values that can grow large, or Math.addExact when an overflow should be an error.

## Conditions, when and loops
Programs choose between paths and repeat work. In Kotlin, the parts that choose can also give back a value. This removes many temporary variables.

### if gives a value

```kotlin
fun main() {
    val stock = 4
    val label = if (stock == 0) {
        "sold out"
    } else if (stock < 5) {
        "only $stock left"
    } else {
        "in stock"
    }
    println(label)
}
```

Output:
```text
only 4 left
```

The value of each block is its last expression. When `if` is used as a value, it must have an `else`, because there has to be a result in every case. Kotlin has no `a ? b : c` operator. A short `if (a) b else c` does that job.

Conditions use `==`, `!=`, `<`, `>`, `<=` and `>=`. Combine them with `&&` (and), `||` (or) and `!` (not). `&&` and `||` stop as soon as the result is known, so the right side may never run.

### when

`when` compares one value with several cases. It takes the first case that fits, and it does not fall through to the next one, so no `break` is needed.

```kotlin
fun shipping(weight: Int, country: String): String = when {
    weight <= 0 -> "not possible"
    country == "IN" && weight < 5 -> "free"
    else -> "paid"
}

fun grade(points: Int): String = when (points) {
    100 -> "perfect"
    in 60..99 -> "passed"
    0, 1 -> "check the paper"
    else -> "failed"
}

fun main() {
    println(grade(100) + ", " + grade(75) + ", " + grade(1))
    println(shipping(3, "IN"))
}
```

Output:
```text
perfect, passed, check the paper
free
```

A case can be a value, several values with commas, a range with `in`, or a type with `is`. Without a value in brackets, each case is a condition of its own, and `when` replaces a chain of `else if`. When it gives back a value, all cases must be covered, usually with `else`.

### Ranges and for

`1..5` is a **range** that includes both ends. `0..<5` stops before 5, which is right for positions in a list. Older code writes `0 until 5`. `downTo` counts down and `step` jumps.

```kotlin
fun main() {
    for (n in 1..3) print("$n ")
    for (n in 0..<3) print("$n ")
    for (n in 10 downTo 4 step 3) print("$n ")
    println()

    val cities = listOf("Pune", "Oslo")
    for (city in cities) println(city)
    for ((index, city) in cities.withIndex()) {
        println("$index: $city")
    }
    println(7 in 1..10)
}
```

Output:
```text
1 2 3 0 1 2 10 7 4 
Pune
Oslo
0: Pune
1: Oslo
true
```

A `for` loop walks over anything that can be iterated: ranges, lists, maps and the letters of a text. The brackets in `(index, city)` take a pair apart into two names. If you need no position, loop over the items directly. `cities.indices` gives the range of positions, and `repeat(3) { ... }` runs a block three times.

### while, break and continue

`while (condition)` checks first and then runs the body. `do { ... } while (condition)` runs the body at least once. `break` leaves the loop and `continue` goes on with the next round. In nested loops, both act on the inner loop. A **label** names an outer one.

```kotlin
fun main() {
    val rows = listOf(listOf(3, 8), listOf(5, 0), listOf(9, 9))
    var found = ""
    search@ for ((r, row) in rows.withIndex()) {
        for ((c, value) in row.withIndex()) {
            if (value == 0) {
                found = "row $r, column $c"
                break@search
            }
        }
    }
    println(found)
}
```

Output:
```text
row 1, column 1
```

A label is a name with `@` behind it. `break@search` leaves the loop with this label. Labels are fine in rare cases. Often it is clearer to put the search in a function and use `return`.

> Never add or remove items of a list while a `for` loop walks over it. On the JVM this normally throws a `ConcurrentModificationException`. Use `removeAll { ... }` or build a new list.

### Exercise

Print the numbers from 1 to 15 in one line, separated by spaces. Print `Fizz` instead of a multiple of 3, `Buzz` instead of a multiple of 5, and `FizzBuzz` for a multiple of both. Use `when`.

### Solution

```kotlin
fun main() {
    for (n in 1..15) {
        val word = when {
            n % 15 == 0 -> "FizzBuzz"
            n % 3 == 0 -> "Fizz"
            n % 5 == 0 -> "Buzz"
            else -> n.toString()
        }
        print("$word ")
    }
    println()
}
```

Output:
```text
1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz 
```

The order of the cases matters. The first case that is true wins, so the test for 15 has to come first.

### Key points

- `if` and `when` are expressions, so they can give back a value.
- `when` takes the first case that fits and never falls through.
- `1..5` includes 5, and `0..<5` does not.
- `break@label` leaves an outer loop.

### Questions

Question: What is the difference between if as a statement and if as an expression?
Answer: As an expression it gives back the last value of the chosen branch, so you can assign or return it. In that case an else branch is required, because every path needs a value. As a statement, else is optional.

Question: How does when differ from switch in older Java?
Answer: It does not fall through, so there is no break. Its cases can be ranges, types, several values or full conditions, and it can give back a value. When it does, the compiler checks that all cases are covered.

Question: What do 1..5, 0..<5 and 5 downTo 1 produce?
Answer: The first contains 1 to 5 with both ends. The second contains 0 to 4 and leaves out the end. The third counts from 5 down to 1. The range 5..1 is empty, because a normal range only goes up.

Question: What happens if you remove items from a mutable list inside a for loop over it?
Answer: On the JVM, the iterator normally notices the change and throws ConcurrentModificationException. Use removeAll with a condition, or filter into a new list.

## Functions and their parameters
A function gives a name to a piece of work. Kotlin adds a few features to functions that make calls easy to read, and they replace patterns that other languages need, such as many versions of one function.

### Declaring a function

```kotlin
fun area(width: Int, height: Int): Int {
    return width * height
}

fun areaShort(width: Int, height: Int) = width * height

fun show(text: String) {
    println("[$text]")
}

fun main() {
    show("${area(3, 4)} and ${areaShort(2, 5)}")
}
```

Output:
```text
[12 and 10]
```

Each parameter has a name and a type. The type after the brackets is the type of the result. If the body is one expression, use `=` and leave out the braces. The result type is then inferred. Write it anyway for functions that other modules use, so that a small change inside cannot change the type by accident.

`show` returns nothing useful. Its result type is `Unit`, which you can leave out. `Unit` is a real type with one value, unlike `void` in Java. Another special type is `Nothing`. A function with this result never returns, for example because it always throws an exception. The compiler uses this: code after such a call is known to be unreachable.

Parameters are always `val`. You cannot assign to them.

### Default values and named arguments

A parameter can have a default value. The caller may then leave it out. A caller can also write the name of a parameter, and named arguments may come in any order.

```kotlin
fun ticket(
    title: String,
    priority: Int = 3,
    urgent: Boolean = false,
): String {
    val mark = if (urgent) "!" else ""
    return "$title (p$priority)$mark"
}

fun main() {
    println(ticket("Login fails"))
    println(ticket("Slow page", 2))
    println(ticket("Data lost", urgent = true, priority = 1))
}
```

Output:
```text
Login fails (p3)
Slow page (p2)
Data lost (p1)!
```

Use names for `true`, `false` and bare numbers. A reader of `ticket("Data lost", 1, true)` has to guess what the values mean. Defaults are calculated at each call, so `items: MutableList<Int> = mutableListOf()` gives every call its own list. A default may also use a parameter that stands before it.

### Several values, one function

`vararg` accepts any number of arguments. Inside the function it is an array. To pass an array that you already have, put `*` before it. This is the **spread** operator.

```kotlin
fun sumOfAll(vararg numbers: Int): Int {
    var sum = 0
    for (n in numbers) sum += n
    return sum
}

fun minMax(numbers: List<Int>): Pair<Int, Int> =
    numbers.min() to numbers.max()

fun main() {
    val more = intArrayOf(4, 5)
    println(sumOfAll(1, 2, *more))
    val (low, high) = minMax(listOf(7, 2, 9))
    println("$low to $high")
}
```

Output:
```text
12
2 to 9
```

A function returns one value. For two values, `Pair` works, and `a to b` builds one. If the values have a meaning, a small class with names is clearer. You meet data classes in the next chapter.

### Overloads and local functions

Two functions may share a name if their parameter types differ. The compiler picks the one that fits the arguments. With default values you rarely need this.

A function can also stand inside another function. It sees the variables of the outer one. This suits a small step that is needed twice and nowhere else.

### Recursion and tailrec

A function may call itself. Each call that waits needs room on the stack, and a very deep chain ends in a `StackOverflowError`. If the call to itself is the very last step, mark the function `tailrec`. The compiler then turns it into a loop.

```kotlin
tailrec fun gcd(a: Int, b: Int): Int =
    if (b == 0) a else gcd(b, a % b)

tailrec fun sumTo(n: Long, sum: Long = 0): Long =
    if (n == 0L) sum else sumTo(n - 1, sum + n)

fun main() {
    println(gcd(48, 36))
    println(sumTo(1_000_000))
}
```

Output:
```text
12
500000500000
```

`sumTo` carries the sum along in a parameter, so nothing is left to do after the inner call. A version with `n + sumTo(n - 1)` still has to add afterwards. It is not a tail call, and the compiler warns that `tailrec` has no effect.

### Exercise

Write `fun repeatText(text: String, times: Int = 2, separator: String = "-"): String`. `repeatText("ab")` gives `ab-ab`, and `repeatText("x", separator = "", times = 4)` gives `xxxx`.

### Solution

```kotlin
fun repeatText(
    text: String,
    times: Int = 2,
    separator: String = "-",
): String = List(times) { text }.joinToString(separator)

fun main() {
    println(repeatText("ab"))
    println(repeatText("x", separator = "", times = 4))
}
```

Output:
```text
ab-ab
xxxx
```

`List(times) { text }` builds a list of that length, and `joinToString` puts the separator between the items, not after the last one.

### Key points

- Default values and named arguments replace most overloads.
- `Unit` is the type of a function without a useful result, and `Nothing` means that a function never returns.
- `vararg` takes any number of arguments, and `*array` spreads an array.
- `tailrec` turns recursion into a loop, but only if the call is the last step.

### Questions

Question: How do default and named arguments reduce the number of overloads?
Answer: One function with defaults covers all the calls that would need separate versions. Named arguments let a caller set only the parameter that differs, in any order, and they make values such as true readable.

Question: What is the difference between Unit and Nothing?
Answer: Unit is the result of a function that ends normally without a useful value, and it has exactly one value. Nothing has no value at all. A function with this result type never returns, because it throws or loops forever, and the compiler treats code after it as unreachable.

Question: Why is a function that returns n + f(n - 1) not optimized by tailrec?
Answer: The call to f is not the last step, because the addition happens after it returns. Every call must keep its frame on the stack. Carry the sum in an extra parameter, so that the recursive call is the final action.

Question: When is a default value of a parameter calculated?
Answer: At each call that leaves the argument out. So a default of mutableListOf() creates a new list for every call and is not shared between calls.
