---
title: Scala
group: languages
summary: Combine objects and functions in Scala 3, with strong types and clear handling of failure.
aliases: Scala 3, Scala 2, Scala lang
---

# Basic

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

Question: What is the difference between Option(x) and Some(x) when x may be null?
Answer: Option(x) checks for null and gives None in that case. Some(x) wraps whatever it gets, so you end up with Some(null) and a null error later.

# Intermediate

## Enums for a fixed set of cases
A Scala 3 `enum` defines a type with a closed set of cases, and each case can carry its own fields. Use it for something that is exactly one of several things, such as the result of a payment. The compiler knows all the cases, so it warns you when a `match` forgets one. Many teams turn that warning into a build error. A final `case _` removes this help, because a case added later falls into it in silence. When the cases must be larger classes with much behavior of their own, use a `sealed trait` with subclasses, which gives the same check.

```scala
enum Payment:
  case Paid(amount: Int)
  case Failed(reason: String)
  case Pending

import Payment.*

def describe(payment: Payment): String = payment match
  case Paid(amount)   => s"paid $amount"
  case Failed(reason) => s"failed: $reason"
  case Pending        => "still waiting"

@main def run(): Unit =
  List(Paid(40), Failed("card expired"), Pending)
    .map(describe)
    .foreach(println)
```

Output:
```text
paid 40
failed: card expired
still waiting
```

Question: Why does a catch-all case weaken a match on an enum?
Answer: Without it, the compiler warns when a case is not handled, for example after someone adds one. A catch-all accepts every new case, so the warning never appears and the new case may be treated wrongly.

## What a for expression becomes
A `for` with `yield` is another way to write a chain of calls. Each `<-` line becomes `flatMap`, the last one becomes `map`, and an `if` becomes `withFilter`. It is not limited to lists. It works with any type that has these methods, such as `Option`, `Either` and `Future`. With `Either`, the chain stops at the first `Left`, so you write the normal path and the first error comes out at the end. The trap is mixing types in one `for`. You cannot put a `Future` line between `Either` lines, because every step must fit the same kind of container.

```scala
def parse(text: String): Either[String, Int] =
  text.toIntOption.toRight(s"not a number: $text")

def sum(a: String, b: String): Either[String, Int] =
  for
    x <- parse(a)
    y <- parse(b)
  yield x + y

@main def run(): Unit =
  println(sum("4", "6"))
  println(sum("4", "six"))
  println(parse("4").flatMap(x => parse("6").map(y => x + y)))
```

Output:
```text
Right(10)
Left(not a number: six)
Right(10)
```

Question: In a for over Either values, what happens when the second step returns a Left?
Answer: The chain stops there. The later steps do not run, and the whole expression returns that Left, so the caller gets the first error.

## Givens and type classes
A type class describes something you can do with a type, without changing that type. You write a trait such as `Show[A]`, and then a `given` value that says how it works for `Int`, for lists and so on. A method asks for one with `using`, and the compiler passes in the matching given. It can even build one for `List[Int]` from the one for `Int`. Libraries use this for ordering, JSON and more. The compiler looks in the current scope and in the companion objects of the types involved, so put your givens in a companion. The trap is having two givens that fit equally well: the code then does not compile.

```scala
trait Show[A]:
  def show(value: A): String

object Show:
  given number: Show[Int] = value => s"number $value"
  given list[A](using inner: Show[A]): Show[List[A]] =
    values => values.map(inner.show).mkString("[", ", ", "]")

def display[A](value: A)(using show: Show[A]): Unit =
  println(show.show(value))

@main def run(): Unit =
  display(7)
  display(List(1, 2))
```

Output:
```text
number 7
[number 1, number 2]
```

Question: What does a type class give you that a normal parent trait does not?
Answer: You can add the behavior to a type you do not own, such as Int, without changing it. The compiler finds the matching given, and it can build one for a list from the one for its elements.

# Advanced

## Variance in your own types
Variance says how a generic type behaves when its argument is a subtype. `List[+A]` is covariant: a list of cats can be used as a list of animals, because it only gives values out. `Handler[-A]` is contravariant: a handler for any value can be used where a handler for text is needed, because it only takes values in. With no sign the type is invariant, as `Array` is, since it does both. The compiler rejects a covariant type that takes `A` as a method argument. The usual solution is a lower bound such as `def add[B >: A](item: B)`, which returns a collection of the wider type.

```scala
trait Handler[-A]:
  def handle(value: A): String

class Box[+A](val items: List[A]):
  def add[B >: A](item: B): Box[B] = Box(item :: items)

@main def run(): Unit =
  val anything: Handler[Any] = value => s"got $value"
  val texts: Handler[String] = anything
  println(texts.handle("tea"))

  val numbers: Box[Int] = Box(List(2, 3))
  val mixed: Box[Any] = numbers.add("one")
  println(mixed.items)
```

Output:
```text
got tea
List(one, 2, 3)
```

Question: Why is an immutable List covariant while an Array is not?
Answer: A list only gives values out, so treating cats as animals is safe. An array can also be written to, and seeing an array of cats as an array of animals would let someone store a dog in it.

## Futures and execution contexts
A `Future` starts its work as soon as you create it and runs it on the threads of an `ExecutionContext`. This eager start has a side effect. If you create two futures inside a `for`, the second starts only after the first has finished. Create them before the `for` and they run at the same time. The larger danger is blocking. The global context has about as many threads as you have cores, and a few blocking database calls can use them all, so everything else waits. Give blocking work its own thread pool. Also handle failures with `recover`, because an exception in a future that nobody looks at is easily lost.

```scala
import scala.concurrent.{Await, Future}
import scala.concurrent.ExecutionContext.Implicits.global
import scala.concurrent.duration.*

@main def run(): Unit =
  val price = Future(40)
  val tax = Future(2)
  val total =
    for
      p <- price
      t <- tax
    yield p + t
  println(Await.result(total, 5.seconds))

  val broken = Future("six".toInt).recover { case _: NumberFormatException => -1 }
  println(Await.result(broken, 5.seconds))
```

Output:
```text
42
-1
```

Question: Two futures are created inside a for expression and take twice as long as expected. Why?
Answer: The second future is created inside the flatMap of the first, so it starts only when the first is done. Create both before the for expression so that they run at the same time.

## Opaque types without a wrapper
An id and an amount may both be a `Long`, and it is easy to pass one where the other is expected. A case class around the number prevents this but usually creates an object for each value. An opaque type gives you the safety without that object. Inside the object that defines it, `UserId` is known to be a `Long`. Outside, it is a separate type with only the methods you offer, so you can force every value through a check. At run time it is still a plain `Long`. This is the trade-off: you cannot tell the two apart with a type test, and printing it shows only the number.

```scala
object Ids:
  opaque type UserId = Long

  object UserId:
    def from(raw: Long): Option[UserId] =
      if raw > 0 then Some(raw) else None

  extension (id: UserId) def next: UserId = id + 1

import Ids.*

@main def run(): Unit =
  println(UserId.from(41).map(_.next))
  println(UserId.from(-5))
```

Output:
```text
Some(42)
None
```

Question: What do you gain and lose with an opaque type compared with a case class around the same value?
Answer: You gain type safety without creating a wrapper object for each value. You lose the separate identity at run time, so type tests cannot recognize it and it prints like the plain value.
