---
title: Going further
level: intermediate
---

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

### Key points

- Without it, the compiler warns when a case is not handled, for example after someone adds one.

### Questions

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

### Key points

- The chain stops there.

### Questions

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

### Key points

- You can add the behavior to a type you do not own, such as Int, without changing it.

### Questions

Question: What does a type class give you that a normal parent trait does not?
Answer: You can add the behavior to a type you do not own, such as Int, without changing it. The compiler finds the matching given, and it can build one for a list from the one for its elements.
