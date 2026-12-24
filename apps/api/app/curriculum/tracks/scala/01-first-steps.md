---
title: First steps in Scala 3
level: basic
---

## Run your first Scala program
Scala is a language for the Java virtual machine (JVM). It joins two styles. In **object-oriented** code you group data and behavior in classes. In **functional** code you build programs from functions and from data that does not change. Scala lets you use both, and it checks the types of everything before the program runs. This course teaches Scala 3.

### What you need

Scala code is compiled to JVM bytecode, the same format that Java uses, so you need a Java Development Kit (JDK). You also need the `scala` command. The current command can compile, run, test and package code, and it can fetch a JDK and libraries for you. Check that it works:

```bash
scala version
```

Save this as `hello.scala`:

```scala
@main def hello(): Unit =
  val language = "Scala"
  val version = 3
  println(s"Hello from $language $version")
  println(s"Next: ${version + 1}")
```

Output:
```text
Hello from Scala 3
Next: 4
```

Run it with `scala run hello.scala`. Now look at each part.

- `@main` marks the method where the program starts.
- `def hello()` defines a **method**. The empty brackets mean that it takes no arguments.
- `: Unit` is the result type. `Unit` means "no useful value", like `void` in Java.
- `=` comes before the body. The body is the indented block.
- `val` gives a name to a value. The compiler sees that `"Scala"` is a `String`, so you need not write the type.
- `s"..."` is a string with **interpolation**: `$name` puts in a value, and `${...}` puts in the result of any expression.

### Indentation is part of the language

In Scala 3 the indentation shows where a block begins and ends. Two spaces is the usual step. Braces also work, and older code uses them everywhere, so you must be able to read both:

```scala
def double(n: Int): Int = {
  n * 2
}
```

Do not mix the two styles in one file. A formatter, scalafmt, keeps a whole project in one style.

### Arguments from the command line

A `@main` method can have parameters. Scala reads them from the command line and converts them to the right type.

```scala
@main def repeat(word: String, times: Int): Unit =
  println(word * times)
```

`scala run repeat.scala -- ha 3` prints `hahaha`. If the second argument is not a number, the program prints a clear error instead of a stack trace.

### Try things in the REPL

Type `scala` alone and you get a prompt called the **REPL** (read, evaluate, print, loop). It runs each line and shows the value with its type:

```text
scala> 7 / 2
val res0: Int = 3
scala> 7 / 2.0
val res1: Double = 3.5
scala> "tea".toUpperCase
val res2: String = TEA
```

The REPL is the fastest way to answer "what does this return?". Use `:type expression` to see only the type, and `:quit` to leave.

### More about strings

| Form | Use |
|---|---|
| `"text\n"` | plain text, with escapes such as `\n` |
| `s"$name"` | put values into the text |
| `f"$price%.2f"` | the same, with a checked format, here two decimals |
| `raw"C:\new"` | leave backslashes as they are |
| `"""many lines"""` | text over several lines, no escapes |

### When the compiler complains

Scala reports most mistakes before the program runs. Read the first error first, because later ones are often a result of it. An error names the file, the line, the type that was found and the type that was required. For example, `val n: Int = "5"` gives "Found: String, Required: Int". There is no silent conversion from text to number. You write `"5".toInt`.

### Exercise

Write a program that has two values, `item` with `"pen"` and `count` with `4`, and a price of `2.5`. It prints `4 x pen = 10.00`.

### Solution

```scala
@main def bill(): Unit =
  val item = "pen"
  val count = 4
  val price = 2.5
  println(f"$count x $item = ${count * price}%.2f")
```

Output:
```text
4 x pen = 10.00
```

The `f` form checks at compile time that the format fits the type. `%.2f` on a `String` would not compile.

### Key points

- Scala compiles to JVM bytecode and can use every Java library.
- `@main` marks the start, `def` a method, `val` a value.
- Indentation marks blocks in Scala 3, and braces are still allowed.
- `s"$x"` inserts values, and `f"$x%.2f"` also formats them.

### Questions

Question: What does it mean that Scala runs on the JVM?
Answer: The compiler produces the same bytecode as Java, and the Java virtual machine runs it. So Scala programs can call Java libraries directly, and they use the JVM's garbage collector, threads and tools.

Question: Is Scala an object-oriented or a functional language?
Answer: Both. Every value is an object with methods, and there are classes and traits. Functions are also values, data is immutable by default in the standard collections, and almost everything is an expression. Teams choose how far they go in the functional direction.

Question: What is the type Unit used for?
Answer: Unit is the type of an expression that has no useful value, such as println. It has exactly one value, written (). A method with the result type Unit is called for its effect.

## Values, methods and expressions
Scala code is built from **expressions**. An expression gives back a value. An `if` gives the value of the branch it takes, and a block gives its last line. So you rarely need `return`, or a variable that you fill in later.

### val, var, def and lazy val

| Word | When the right side runs | Can you assign again? |
|---|---|---|
| `val` | once, right now | no |
| `var` | once, right now | yes |
| `lazy val` | once, on first use | no |
| `def` | on every use | no |

Use `val` by default. A name that never changes is easier to follow, because you find its value in one place. Keep `var` for small local counters.

The trap is mixing up `val` and `def` when the right side does real work:

```scala
@main def run(): Unit =
  var calls = 0
  def fresh: Int =
    calls += 1
    calls
  val fixed = fresh

  println(s"$fixed $fixed")
  println(s"$fresh $fresh")

  val size = if calls > 2 then "many" else "few"
  println(size)
```

Output:
```text
1 1
2 3
many
```

`fixed` ran the body once and kept `1`. Each use of `fresh` runs the body again. If the body opened a file, `def` would open it at each use.

### The basic types

| Type | Holds | Example |
|---|---|---|
| `Int` | whole number, 32 bits | `42` |
| `Long` | whole number, 64 bits | `42L` |
| `Double` | number with a decimal part | `2.5` |
| `BigDecimal` | exact decimal, for money | `BigDecimal("2.50")` |
| `Boolean` | true or false | `true` |
| `Char` | one character | `'a'` |
| `String` | text | `"tea"` |

These have capital letters because in Scala every value is an object. The compiler still uses fast JVM numbers where it can. `Int` arithmetic does not warn when it gets too large: `Int.MaxValue + 1` becomes a negative number. Use `Long` or `BigInt` when that can happen.

All types have the parent `Any`. At the bottom is `Nothing`, a type with no values. An expression that throws has the type `Nothing`, so it fits anywhere.

### Methods with default and named arguments

A method states its parameter types. The result type can be left out, but write it for every method that others call. It is documentation, and it stops a change in the body from changing the type by accident.

```scala
def price(amount: Int, tax: Int = 10, gift: Boolean = false): String =
  val total = amount + amount * tax / 100
  if gift then s"$total (gift)" else s"$total"

@main def run(): Unit =
  println(price(200))
  println(price(200, tax = 5))
  println(price(gift = true, amount = 50))
```

Output:
```text
220
210
55 (gift)
```

`tax = 10` is a **default argument**. A caller can leave it out. A caller can also name an argument, which makes `true` or `5` readable at the call and lets you change the order.

### Loops

Scala has `while`, and a `for` with `do` that repeats an action:

```scala
@main def run(): Unit =
  for n <- 1 to 3 do print(s"$n ")
  println()
  for n <- 0 until 10 by 5 do print(s"$n ")
  println()
```

Output:
```text
1 2 3 
0 5 
```

`1 to 3` includes the 3, and `0 until 10` leaves out the 10. You will use loops less than in Java. To build a new list from an old one you call methods such as `map`, which the lesson on collections shows.

> A line that starts with an `if` and has no `else` gives `Unit` when the condition is false. For a useful value, always write the `else`.

### Operators are methods

`a + b` is a call of the method `+` on `a`. This is why `BigDecimal` and your own classes can use the same signs. The usual order of arithmetic applies: `*` before `+`, and both before comparisons. Dividing two `Int` values cuts off the decimal part, so `7 / 2` is 3. Write `7 / 2.0` when you want 3.5. Assignment is not a value in Scala, so `if x = 5` does not compile, and that old mistake cannot happen.

### Exercise

A parcel up to 5 kg costs 40. Each extra kilogram costs 8. Write `fee(weight: Int): Int` without `var` or `return`. `fee(3)` is 40 and `fee(8)` is 64.

### Solution

```scala
def fee(weight: Int): Int =
  if weight <= 5 then 40
  else 40 + (weight - 5) * 8

@main def run(): Unit =
  println(fee(3))
  println(fee(8))
```

Output:
```text
40
64
```

The `if` is the last expression, so its value is the result of the method.

### Key points

- Almost everything is an expression, so `if` and blocks give a value.
- `val` runs once, `lazy val` once on first use, and `def` on every use.
- Prefer `val`, and write result types on public methods.
- `to` includes the end, and `until` does not.

### Questions

Question: What changes if you define a database connection with def instead of val?
Answer: The body of a def runs on each use, so every use opens a new connection. A val runs it once and keeps the result, and a lazy val waits until the first use.

Question: Why does Scala rarely need return?
Answer: The body of a method is an expression, and its value is the result. An if or a match also gives a value, so each branch simply ends with its result. In Scala 3, return inside a nested function is also deprecated, because it had to work by throwing an exception.

Question: What is the type Nothing for?
Answer: It is a subtype of every type and has no values. An expression that never returns normally, such as a throw, has this type. So `if ok then 5 else throw error` still has the type Int.

## Classes, case classes and matching
You need a way to describe your own things: an order, a customer, a counter. Scala gives you classes for things with behavior and state, and **case classes** for plain data.

### Classes and companion objects

The parameters after the class name are the constructor. The body can hold values and methods.

```scala
class Counter(start: Int):
  private var current = start
  def next(): Int =
    current += 1
    current

object Counter:
  def fromZero: Counter = new Counter(0)

@main def run(): Unit =
  val tickets = Counter.fromZero
  tickets.next()
  println(tickets.next())
  println(Counter(10).next())
```

Output:
```text
2
11
```

You can create an instance as `Counter(10)`. The word `new` is optional. A plain parameter such as `start` is private to the class. Write `val start: Int` to let others read it.

`object Counter` is a single object with the same name, in the same file. It is called the **companion object**. Scala has no `static` keyword, so this is the place for factory methods and constants. The class and its companion can use each other's private members.

### Case classes hold data

A **case class** gives you, for free, what data needs. You get readable printing, comparison by content, a matching `hashCode`, fields that all can read, and `copy`, which makes a new object with some fields changed. Fields cannot be assigned again.

### Matching takes values apart

`match` compares a value with patterns from top to bottom and runs the first one that fits. A pattern can name the fields, and it can have a **guard**, a condition after `if`. The pattern `_` fits anything.

```scala
case class Order(id: Int, city: String, total: Int)

def describe(order: Order): String = order match
  case Order(_, _, 0)                => "free"
  case Order(id, "Pune", _)          => s"order $id is local"
  case Order(_, city, t) if t > 100  => s"large order to $city"
  case _                             => "normal order"

@main def run(): Unit =
  val order = Order(1, "Pune", 40)
  println(describe(order))
  println(describe(order.copy(city = "Delhi", total = 500)))
  println(order == Order(1, "Pune", 40))
```

Output:
```text
order 1 is local
large order to Delhi
true
```

In Scala `==` compares content, by calling `equals`. To ask whether two names point at the same object, use `eq`.

### Other patterns

Patterns also work on constants, types and lists. In a list pattern, `first :: rest` splits off the first item.

```scala
def shape(value: Any): String = value match
  case 0               => "zero"
  case n: Int if n < 0 => "negative"
  case text: String    => s"text of ${text.length}"
  case List(a, b)      => s"pair $a $b"
  case first :: _      => s"list from $first"
  case _               => "other"

@main def run(): Unit =
  println(shape(-3))
  println(shape("tea"))
  println(shape(List(1, 2)))
  println(shape(List(7, 8, 9)))
```

Output:
```text
negative
text of 3
pair 1 2
list from 7
```

If no case fits, the program throws a `MatchError`. Two mistakes are common. A general case placed first hides the ones below it. And a lower-case name in a pattern is a new variable, so `case limit =>` matches everything, even if you already have a value named `limit`. To compare with that value, write the name in backquotes, or give the value a name with a capital letter, as in `case Limit =>`.

> The JVM forgets type arguments at run time, so a pattern such as `case xs: List[Int]` cannot be checked in full. The compiler warns you. Match on the items instead.

### Taking apart outside a match

A pattern can also stand on the left of a `val`: `val Order(id, city, _) = order` gives you two names in one line. Use this only when the pattern always fits, because otherwise it throws a `MatchError`. Pairs work the same way: `val (name, count) = ("pen", 3)`.

### Who can see a member

| Written | Visible to |
|---|---|
| nothing | everyone |
| `private` | the class and its companion |
| `protected` | the class and its subclasses |
| `private[shop]` | everything inside the package `shop` |

Hide by default what is not part of the promise that your class makes. You can always open it later, but you cannot easily take it back.

### Exercise

Define `case class Point(x: Int, y: Int)` and `where(p: Point): String`. It returns `origin`, `on the x axis`, `on the y axis` or `somewhere`.

### Solution

```scala
case class Point(x: Int, y: Int)

def where(p: Point): String = p match
  case Point(0, 0) => "origin"
  case Point(_, 0) => "on the x axis"
  case Point(0, _) => "on the y axis"
  case _           => "somewhere"

@main def run(): Unit =
  println(where(Point(0, 0)))
  println(where(Point(4, 0)))
  println(where(Point(2, 3)))
```

Output:
```text
origin
on the x axis
somewhere
```

`Point(0, 0)` must come first, because it also fits the two cases below it.

### Key points

- A companion object holds what Java would make static.
- A case class gives equality by content, `toString`, `hashCode` and `copy`.
- Cases are tried from top to bottom, and no fit means a `MatchError`.
- A lower-case name in a pattern is a new variable, not a comparison.

### Questions

Question: What does a case class give you that a normal class does not?
Answer: Its parameters become public, unchangeable fields. The compiler writes equals, hashCode, toString and copy, and a way to take it apart in a pattern. So it fits plain data, compares by content and works as a key in a map.

Question: Why does the order of cases in a match matter?
Answer: Scala tries the cases from top to bottom and takes the first one that fits. If a general case comes first, the specific cases below it are never reached.

Question: What is a companion object?
Answer: An object with the same name as a class, in the same file. It holds factory methods, constants and givens that belong to the type and not to one instance. The two can see each other's private members.

Question: What is the difference between == and eq?
Answer: == compares values by calling equals and is safe with null. eq asks whether two references point at the same object. You nearly always want ==.

## Functions as values
In Scala a function is a value, like a number. You can store it, pass it to a method and return it. This is what makes `map`, `filter` and many libraries possible: they do the general work, and you pass in the part that differs.

### Writing a function

`(amount: Int) => amount * 2` is a function literal, also called a **lambda**. Its type is `Int => Int`. If the compiler already knows the parameter type, you can leave it out. If each parameter is used once, an underscore can stand for it.

```scala
@main def run(): Unit =
  val addTax: Int => Int = amount => amount + amount / 10
  val label = (amount: Int) => s"$amount rupees"
  val bill = addTax.andThen(label)

  println(bill(200))
  println(List(3, 1, 2).map(_ * 10))
  println(List(3, 1, 2).sortWith(_ < _))
  println(List("pen", "book").map(_.length))
```

Output:
```text
220 rupees
List(30, 10, 20)
List(1, 2, 3)
List(3, 4)
```

`addTax.andThen(label)` joins two functions: the result of the first goes into the second. `_ < _` has two underscores, so it is a function of two parameters. When an underscore becomes hard to read, give the parameter a name.

A method that takes or returns a function is called a **higher-order** method.

### Methods and functions

A `def` is a method and not an object. When you pass it where a function is expected, the compiler wraps it for you. This is called **eta expansion**. So `prices.map(roundUp)` works for `def roundUp(n: Int): Int`.

### Closures

A function can use names from the place where it was written. It then carries them with it, and we call it a **closure**. If the name is a `var`, the function sees later changes, which causes confusing bugs. Capture only values.

```scala
def limiter(max: Int): Int => Boolean =
  amount => amount <= max

@main def run(): Unit =
  val small = limiter(50)
  val large = limiter(1000)
  println(List(20, 80).map(small))
  println(List(20, 80).map(large))
```

Output:
```text
List(true, false)
List(true, true)
```

### Several parameter lists and by-name parameters

A method can have more than one parameter list. If you give only the first, you get a function that waits for the rest. This is called **currying**. The main use in practice is a last list with a block of code, so that your method reads like part of the language.

A parameter written `action: => Unit` is a **by-name parameter**. The argument is not computed before the call. It runs each time the method uses it, perhaps never.

```scala
def repeat(times: Int)(action: => Unit): Unit =
  var left = times
  while left > 0 do
    action
    left -= 1

def orElse(value: Int, other: => Int): Int =
  if value != 0 then value else other

@main def run(): Unit =
  repeat(2):
    println("knock")
  println(orElse(5, sys.error("never runs")))
```

Output:
```text
knock
knock
5
```

`getOrElse` on an `Option` and most logging methods use by-name parameters, so a costly default is computed only when it is needed. If the body uses the parameter twice, the work happens twice. Store it in a `lazy val` when you need it once.

### Partial functions

A block of cases, `{ case ... }`, is also a function. If it does not cover every input, it is a **partial function**. The method `collect` uses one to filter and change items in one step: it skips the items that no case fits.

```scala
@main def run(): Unit =
  val inputs = List("7", "x", "12")
  val digits = inputs.collect { case s if s.forall(_.isDigit) => s.toInt }
  println(digits)
```

Output:
```text
List(7, 12)
```

### When to give a function a name

A lambda is good for one short expression. If it has several lines, or if you need it twice, write a `def` with a name and pass that. The name explains the purpose, and a stack trace shows it, while a lambda appears there as something like `$anonfun$1`. For the same reason, avoid long chains with nested underscores. A reader should be able to say what each step does.

### Exercise

Write `twice(f: Int => Int): Int => Int`. It returns a function that applies `f` two times. `twice(n => n * 3)(2)` is 18.

### Solution

```scala
def twice(f: Int => Int): Int => Int =
  n => f(f(n))

@main def run(): Unit =
  println(twice(n => n * 3)(2))
```

Output:
```text
18
```

`twice` returns a closure that remembers `f`. You could also write `f.andThen(f)`.

### Key points

- A function is a value with a type such as `Int => Int`.
- A closure carries the names it uses, so capture values and not a `var`.
- A by-name parameter `=> A` runs at each use, or never.
- `collect` filters and maps in one step with a partial function.

### Questions

Question: What is the difference between a method and a function in Scala?
Answer: A method is defined with def and belongs to a class, an object or a file. A function is a value, an object with an apply method. The compiler turns a method into a function when one is expected, which is called eta expansion.

Question: When would you use a by-name parameter?
Answer: When the argument should run only if it is needed, or several times. Examples are a default value that is costly to compute, a log message, or a block of code for a retry helper.

Question: What is the difference between map and collect on a list?
Answer: map applies a function to every item, so the function must handle all of them. collect takes a partial function, skips the items that it does not cover and changes the rest.

## Lists, vectors, maps and sets
Most programs spend their time on collections. The Scala collections are immutable by default: an operation returns a new collection and leaves the old one alone. The new one shares memory with the old one where it can, so this is cheaper than it sounds.

### Which collection?

| Type | Good at | Slow at |
|---|---|---|
| `List` | adding and taking at the front | index, `length`, adding at the end |
| `Vector` | index and update anywhere, adding at both ends | nothing much, the safe choice |
| `Map` | finding a value by key | finding a key by value |
| `Set` | "is it in there?", no duplicates | keeping an order |
| `Array` | raw speed, mutable, fixed size | growing, comparing with `==` |
| `Range` | a sequence such as `1 to 10` | anything that is not a pattern of numbers |

A `List` is a chain. Each cell points at the next, so `items(500)` walks 500 cells. A `Vector` is a wide and shallow tree, so any index takes only a few steps.

### The methods you use daily

```scala
case class Sale(city: String, amount: Int)

@main def run(): Unit =
  val sales = Vector(Sale("Pune", 30), Sale("Delhi", 50), Sale("Pune", 20))
  println(sales.map(_.amount).sum)
  println(sales.filter(_.city == "Pune").map(_.amount))
  val totals = sales.groupMapReduce(_.city)(_.amount)(_ + _)
  println(totals.toList.sortBy(_._1))
  println(sales.maxBy(_.amount).city)
```

Output:
```text
100
Vector(30, 20)
List((Delhi,50), (Pune,50))
Delhi
```

`groupMapReduce` takes three functions: the key, the value and how to join two values. The result is a `Map`. A normal map promises no order, so the program turns it into a list of pairs and sorts it. `_._1` is the first part of a pair.

```scala
@main def run(): Unit =
  val words = List("ant", "bear", "cat", "deer")
  val (short, long) = words.partition(_.length == 3)
  println(short)
  println(words.zip(1 to 4).take(2))
  println(words.foldLeft("")((text, word) => text + word.head))
  println(words.grouped(3).toList)
  println(List(List(1, 2), List(3)).flatMap(row => row.map(_ * 10)))
```

Output:
```text
List(ant, cat)
List((ant,1), (bear,2))
abcd
List(List(ant, bear, cat), List(deer))
List(10, 20, 30)
```

`foldLeft` is the general tool. It starts with a value, here the empty string, and joins one item after the other to it. `sum`, `max` and even `map` can be written with it. `flatMap` maps each item to a collection and joins the results into one.

### Maps

```scala
@main def run(): Unit =
  val stock = Map("pen" -> 3)
  val more = stock + ("ink" -> 7)
  val sold = more.updatedWith("pen")(_.map(_ - 1))
  println(sold)
  println(stock)
  println(sold.getOrElse("cup", 0))
```

Output:
```text
Map(pen -> 2, ink -> 7)
Map(pen -> 3)
0
```

`stock("cup")` throws an exception when the key is missing. `get` returns an `Option`, which a later lesson explains, and `getOrElse` returns your default.

### Traps

- `head`, `max` and `reduce` throw on an empty collection. Use `headOption`, `maxOption` and `reduceOption`.
- `items.length == 0` walks a whole list. Use `items.isEmpty`.
- `list :+ item` copies the whole list. Add at the front with `item :: list` and call `reverse` at the end, or use a `Vector`.
- Nothing changes in place. `stock + ("ink" -> 7)` alone on a line does nothing useful.

When a hot loop needs a collection that changes, import `scala.collection.mutable` and use `mutable.ArrayBuffer` or `mutable.HashMap`. Keep it inside one method, and return an immutable collection.

### More methods worth knowing

| Method | Result |
|---|---|
| `zipWithIndex` | each item with its position |
| `sliding(2)` | neighbors, as overlapping groups |
| `distinct` | without repeated items |
| `sortBy(_.name)` | sorted by a key |
| `exists`, `forall` | is it true for one, or for all? |
| `scanLeft(0)(_ + _)` | running totals |
| `mkString(", ")` | one text with a separator |
| `toMap`, `toSet`, `toVector` | another collection |

A collection of pairs becomes a map with `toMap`. If a key appears twice, the last one wins, and nothing warns you.

### Exercise

Write `topWord(text: String): String`, which returns the most frequent word, in lower case. `topWord("Tea or tea or coffee tea")` is `tea`.

### Solution

```scala
def topWord(text: String): String =
  text.toLowerCase
    .split(" ")
    .groupBy(identity)
    .maxBy((word, copies) => copies.length)
    ._1

@main def run(): Unit =
  println(topWord("Tea or tea or coffee tea"))
```

Output:
```text
tea
```

`groupBy(identity)` gives a map from each word to all its copies. `maxBy` picks the pair with the longest array, and `_1` is its key.

### Key points

- Collections are immutable by default, so use the returned value.
- `List` is fast at the front, and `Vector` is a good general choice.
- `foldLeft` can express most other operations.
- `head`, `max` and `map(key)` can throw, and their `Option` versions cannot.

### Questions

Question: When do you choose a Vector over a List?
Answer: Choose Vector when you read by index, update in the middle or add at the end, because each takes only a few steps. List is best when you work from the front, as in recursion and pattern matching. Reading item n in a List walks n cells.

Question: What is the difference between map and flatMap?
Answer: map turns each item into one new item. flatMap turns each item into a collection and joins them all into one flat collection. If you use map with a function that returns lists, you get a list of lists.

Question: A loop appends 100000 items to a List with :+ and is very slow. Why?
Answer: Each :+ copies the whole list, so the total work grows with the square of the size. Prepend with :: and reverse at the end, or use a Vector or an ArrayBuffer.
