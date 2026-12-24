---
title: The basics
level: basic
---

## Values and expressions
Scala code is built from expressions, so almost everything gives back a value. An `if` returns the value of the branch it takes, and a block returns its last line. You rarely need `return` or a variable that changes. `val` names a value once, and `var` can be assigned again, so use `val` by default. `def` defines a method, and its body runs on every call. `lazy val` is worked out on the first use and then kept. The trap is mixing up `val` and `def` when the right side does real work, such as opening a file: `val` does it once and `def` does it every time.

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

### Key points

- The body of a def runs on each use, so every use opens a new connection.

### Questions

Question: What changes if you define a database connection with def instead of val?
Answer: The body of a def runs on each use, so every use opens a new connection. A val runs it once and keeps the result, and a lazy val waits until the first use.

## Case classes and matching
A case class is a class made for data. You create one without `new`, its fields cannot be assigned again, and two objects with the same content are equal. `copy` makes a new object with some fields changed. Case classes work with `match`, which compares a value with patterns and takes the fields out at the same time. A pattern can have a condition after `if`, and `_` matches anything. The cases are tried from top to bottom, so put the specific ones first. If no case fits, the program throws a `MatchError` at run time.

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

### Key points

- Scala tries the cases from top to bottom and takes the first one that fits.

### Questions

Question: Why does the order of cases in a match matter?
Answer: Scala tries the cases from top to bottom and takes the first one that fits. If a general case comes first, the specific cases below it are never reached.

## Option instead of null
A method that may have no answer returns an `Option`. It is either `Some(value)` or `None`. The type tells the caller that the value can be missing, which `null` never does. Use `map` to change the value if it is there, `getOrElse` for a fallback, and `match` to treat both cases. Avoid calling `.get`, because it throws an exception on `None` and brings back the problem you wanted to avoid. When a Java method may return `null`, wrap it with `Option(value)`, which turns `null` into `None`. `Some(null)` does not do this, so it hides a null inside.

```scala
val ages = Map("Asha" -> 31)

def describe(name: String): String =
  ages.get(name) match
    case Some(age) => s"$name is $age"
    case None      => s"$name is unknown"

@main def run(): Unit =
  println(describe("Asha"))
  println(describe("Ben"))
  println(ages.get("Asha").map(_ + 1).getOrElse(0))

  val fromJava: String = null
  println(Option(fromJava))
  println(Some(fromJava))
```

Output:
```text
Asha is 31
Ben is unknown
32
None
Some(null)
```

### Key points

- Option(x) checks for null and gives None in that case.

### Questions

Question: What is the difference between Option(x) and Some(x) when x may be null?
Answer: Option(x) checks for null and gives None in that case. Some(x) wraps whatever it gets, so you end up with Some(null) and a null error later.
