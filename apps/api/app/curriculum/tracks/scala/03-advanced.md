---
title: In depth
level: advanced
---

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

### Key points

- A list only gives values out, so treating cats as animals is safe.

### Questions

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

### Key points

- The second future is created inside the flatMap of the first, so it starts only when the first is done.

### Questions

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

### Key points

- You gain type safety without creating a wrapper object for each value.

### Questions

Question: What do you gain and lose with an opaque type compared with a case class around the same value?
Answer: You gain type safety without creating a wrapper object for each value. You lose the separate identity at run time, so type tests cannot recognize it and it prints like the plain value.
