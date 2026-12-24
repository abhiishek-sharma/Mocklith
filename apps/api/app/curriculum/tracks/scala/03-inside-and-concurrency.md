---
title: Generic types, concurrency and the JVM
level: advanced
---

## Generics, bounds and variance
A generic type has a type parameter, such as `Box[A]`. It lets you write a container once and keep the types of what is inside. Three questions follow. What may `A` be? Is a box of cats also a box of animals? And what is left of `A` when the program runs?

### Bounds limit the parameter

Without a limit, you can do nothing special with an `A`. An **upper bound** `A <: Animal` says that `A` must be an `Animal` or a subtype, so you can call the methods of `Animal`.

```scala
trait Animal:
  def name: String

case class Cat(name: String, lives: Int) extends Animal

def longest[A <: Animal](items: List[A]): A =
  items.maxBy(_.name.length)

@main def run(): Unit =
  val cat = longest(List(Cat("Io", 9), Cat("Mimi", 7)))
  println(cat.lives)
```

Output:
```text
7
```

The result has the type `Cat`, not only `Animal`, so `lives` is available. A method `longest(items: List[Animal]): Animal` would lose that. A **lower bound** `B >: A` says that `B` is `A` or a parent of it.

### Variance

**Variance** says how a generic type behaves when its argument is a subtype.

| Written | Name | Rule | Example |
|---|---|---|---|
| `Box[+A]` | covariant | a box of cats is a box of animals | `List`, `Option` |
| `Handler[-A]` | contravariant | a handler of animals is a handler of cats | the parameter of a function |
| `Cell[A]` | invariant | no relation | `Array`, mutable collections |

The rule behind it: a type that only gives out an `A` can be covariant. A type that only takes in an `A` can be contravariant. One that does both must be invariant.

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

A handler that can deal with anything can deal with text, so the assignment is safe. For `Box`, a method `add(item: A)` does not compile. The message says "covariant type A occurs in contravariant position". If it were allowed, someone could see a `Box[Int]` as a `Box[Any]` and add text to it. The usual solution is the lower bound in the example. Adding text to a box of numbers gives a new box of a wider type, and the old box is unchanged.

A function `A => B` is contravariant in `A` and covariant in `B`. So where a `Cat => Any` is needed, you may pass an `Animal => String`.

### Types are erased

The JVM does not keep type arguments. At run time a `List[Int]` and a `List[String]` are both just `List`. This is called **erasure**, and it has two effects. You cannot test `value.isInstanceOf[List[Int]]` in full, and you cannot write `new Array[A](10)` for an unknown `A`, because an array does need its element type. For the array, ask for a `ClassTag`, a small value that carries the type to run time:

```scala
import scala.reflect.ClassTag

def pair[A: ClassTag](a: A, b: A): Array[A] = Array(a, b)
```

### Types that take types

A parameter can itself be generic: `F[_]` stands for `List`, `Option`, `Future` and others. This is a **higher-kinded type**. Libraries use it to write one method for all containers, for example `trait Functor[F[_]]` with a `map`. You will read such code more often than you write it.

### Exercise

Write a covariant `enum Tree[+A]` with the cases `Leaf` and `Node(left, value, right)`, and a function `size`. A tree with two nodes has size 2.

### Solution

```scala
enum Tree[+A]:
  case Leaf
  case Node(left: Tree[A], value: A, right: Tree[A])

import Tree.*

def size(tree: Tree[Any]): Int = tree match
  case Leaf                 => 0
  case Node(left, _, right) => size(left) + 1 + size(right)

@main def run(): Unit =
  println(size(Node(Leaf, "root", Node(Leaf, "right", Leaf))))
```

Output:
```text
2
```

Because the tree is covariant, one `Leaf` of type `Tree[Nothing]` fits everywhere, and `size` accepts a tree of any type.

### Key points

- `A <: T` lets you use the members of `T` and keeps the exact type.
- `+A` fits types that only give out values, and `-A` types that only take them.
- A method that adds to a covariant type needs `B >: A`.
- Type arguments are erased at run time, and a `ClassTag` brings one back.

### Questions

Question: Why is an immutable List covariant while an Array is not?
Answer: A list only gives values out, so treating cats as animals is safe. An array can also be written to, and seeing an array of cats as an array of animals would let someone store a dog in it.

Question: What does "covariant type A occurs in contravariant position" mean?
Answer: A type marked +A is used as a method parameter, where values go in. That would let someone put a wrong value into it through a wider type. Give the method its own type parameter with a lower bound, B >: A, and return the wider type.

Question: Why is a function contravariant in its parameter?
Answer: A function that accepts any animal can be used where only cats will be passed, because it can handle more than it must. The other direction is unsafe, since a function for cats could get a dog.

## Opaque types, unions and other type tools
Types can carry more meaning than `String` and `Long`. Scala 3 has several small tools for this, and most of them cost nothing at run time.

### Opaque types

An id and an amount may both be a `Long`, and it is easy to pass one where the other is expected. A case class around the number prevents this but usually creates an object for each value. An **opaque type** gives you the safety without that object.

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

Inside `Ids`, the compiler knows that `UserId` is a `Long`. Outside, it is a separate type with only the methods you offer, so every value must pass through the check in `from`. At run time it is still a plain `Long`. That is the price: a type test cannot tell the two apart, and printing shows only the number.

A plain **alias**, `type Name = String`, is different. It is only a second name, and the two can be mixed freely.

### Union and intersection types

`A | B` is a value that is an `A` or a `B`. You find out which one by matching.

```scala
type Id = Int | String

def find(id: Id): String = id match
  case number: Int  => s"by number $number"
  case code: String => s"by code $code"

@main def run(): Unit =
  println(find(7))
  println(find("A-7"))
```

Output:
```text
by number 7
by code A-7
```

Unions fit small cases and Java interfaces. For your own model, an `enum` is clearer, because each case has a name. `A & B` is a value that is both. A parameter `item: Named & Priced` accepts anything that has both traits, without a new trait for the pair.

With the compiler option `-Yexplicit-nulls`, a type such as `String` no longer contains `null`, and you write `String | Null` for a value from Java.

### Inline and macros

`inline` tells the compiler to copy the method to the place of the call. Together with an `inline if`, it can remove code:

```scala
inline val debug = false

inline def trace(inline text: String): Unit =
  inline if debug then println(text)
```

With `debug` false, a call to `trace` leaves nothing in the program, and its argument is never built. **Macros** go further: they are functions that run in the compiler and work on code. Libraries use them to read a case class and write a JSON encoder, for example. You will rarely write one. Prefer `inline` and `derives`.

### Types that you should be able to read

- **Match types** choose a type by matching on another type.
- **Literal types**: `val mode: "on" | "off" = "on"` allows only these two texts.
- **Context functions**, `Config ?=> A`, are functions whose parameter is filled in by the compiler.
- **Named tuples**, in newer Scala 3 versions: `(name = "Mina", age = 31)`.

### How far should you go?

A type that prevents a real mistake is worth it. A type that only the author understands is a cost for the team. A good order is: case classes and enums first, opaque types for ids and units, and the rest only when a library needs it.

### Exercise

Write an object `Money` with an opaque type `Cents` over `Long`, a method `Cents.of(value: Long): Cents`, and an extension `plus`. Also give it `text`, so that 250 prints as `2.50`.

### Solution

```scala
object Money:
  opaque type Cents = Long
  object Cents:
    def of(value: Long): Cents = value
  extension (a: Cents)
    def plus(b: Cents): Cents = a + b
    def text: String = f"${a / 100}%d.${a % 100}%02d"

import Money.*

@main def run(): Unit =
  println(Cents.of(200).plus(Cents.of(50)).text)
```

Output:
```text
2.50
```

Outside the object, `Cents.of(200) + 1` does not compile, so nobody can add a plain number by mistake.

### Key points

- An opaque type is a separate type for the compiler and the plain value at run time.
- A type alias gives no protection.
- `A | B` is one of two types, and `A & B` is both at once.
- `inline` copies code at compile time, and macros can create code.

### Questions

Question: What do you gain and lose with an opaque type compared with a case class around the same value?
Answer: You gain type safety without creating a wrapper object for each value. You lose the separate identity at run time, so type tests cannot recognize it and it prints like the plain value.

Question: When would you use a union type instead of an enum?
Answer: For a small, local choice between types that already exist, such as Int | String as an id, or a value that may be null from Java. For the main model of a program an enum is better, because its cases have names and their own fields.

Question: What is the difference between a type alias and an opaque type?
Answer: An alias is a second name for the same type, so both can be mixed. An opaque type is known to equal the other type only inside the object that defines it. Everywhere else it is a different type.

## Futures and execution contexts
A program that asks two services for data should not wait for one and then the other. A `Future[A]` stands for a value that will arrive later. The work runs on another thread, and you say what should happen with the result.

### Starting and combining

A `Future` starts its work as soon as you create it. It runs on the threads of an `ExecutionContext`, which is a pool of threads. The import below uses the global one.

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

  val broken = Future("six".toInt).recover:
    case _: NumberFormatException => -1
  println(Await.result(broken, 5.seconds))
```

Output:
```text
42
-1
```

`Await.result` blocks the thread until the value is there. Use it only at the very end of a program or in tests. Everywhere else, use `map` and `flatMap`, or return the future.

### The start is eager

If you create two futures inside a `for`, the second starts only after the first has finished, because it is created inside a `flatMap`. The example creates them before the `for`, so they run at the same time.

For many futures, use `Future.sequence` or `Future.traverse`. They turn a list of futures into one future of a list, in the same order:

```scala
import scala.concurrent.{Await, Future}
import scala.concurrent.ExecutionContext.Implicits.global
import scala.concurrent.duration.*

def square(n: Int): Future[Int] = Future(n * n)

@main def run(): Unit =
  val all = Future.traverse(List(1, 2, 3))(square)
  println(Await.result(all, 5.seconds))
  println(Await.result(all.map(_.sum), 5.seconds))
```

Output:
```text
List(1, 4, 9)
14
```

If one fails, the whole result fails, but the others keep running. A `Future` cannot be cancelled.

### Blocking is the larger danger

The global context has about as many threads as you have cores. A few blocking database calls can use them all, and then everything else waits. Two answers are common. Give blocking work its own pool:

```scala
import java.util.concurrent.Executors
import scala.concurrent.ExecutionContext

val databasePool: ExecutionContext =
  ExecutionContext.fromExecutorService(Executors.newFixedThreadPool(16))
```

Or, on Java 21 and later, use `Executors.newVirtualThreadPerTaskExecutor()`. A virtual thread is very cheap, so a blocked one does little harm. You can also wrap the call in `blocking { ... }`, which allows the global context to add threads for a while.

### Errors

An exception inside a future does not reach the code that started it. It becomes a failed future. If nobody looks at it, it is lost. So end every chain with a handler: `recover`, `recoverWith` for a second future, or `onComplete` to log it.

### Shared data

Two futures that change the same `var` can lose updates. Keep data immutable and join results with `map`. If you must share a counter or a cache, use `AtomicInteger` or `TrieMap` from the libraries.

### Other models

| Tool | Idea | Choose it for |
|---|---|---|
| `Future` | a running computation | simple services, library APIs |
| Effect libraries (Cats Effect, ZIO) | a description that runs later, with cancel and retry | large services with much concurrency |
| Actors (Pekko, Akka) | objects that handle one message at a time | state per device or user, across machines |
| Streams (FS2, Pekko Streams) | data in steps with back pressure | long or endless data |

An effect value such as `IO` does nothing until it is run. So you can define two of them in any order, retry one and cancel it. With a `Future`, naming the value has already started the work.

### Exercise

`load(id: Int): Future[String]` returns `"user 1"` for 1, and fails for 0. Write code that loads 1 and 0 and prints both, with `"guest"` for a failure.

### Solution

```scala
import scala.concurrent.{Await, Future}
import scala.concurrent.ExecutionContext.Implicits.global
import scala.concurrent.duration.*

def load(id: Int): Future[String] =
  if id > 0 then Future(s"user $id")
  else Future.failed(IllegalArgumentException("bad id"))

@main def run(): Unit =
  val safe = Future.traverse(List(1, 0)): id =>
    load(id).recover { case _: IllegalArgumentException => "guest" }
  println(Await.result(safe, 5.seconds))
```

Output:
```text
List(user 1, guest)
```

The `recover` sits on each single future. If it were on the whole list, one failure would replace all the results.

### Key points

- A `Future` starts at once, so create independent futures before the `for`.
- Never block on the global execution context, and use a separate pool.
- A failed future is silent unless you handle it.
- Effect types describe work, and a `Future` is work that already runs.

### Questions

Question: Two futures are created inside a for expression and take twice as long as expected. Why?
Answer: The second future is created inside the flatMap of the first, so it starts only when the first is done. Create both before the for expression so that they run at the same time.

Question: A service becomes slow for every request when the database is slow, even for pages without the database. What is the likely cause?
Answer: Blocking database calls run on the shared execution context and hold all its threads, so other futures cannot start. Give the blocking calls their own thread pool, or run them on virtual threads, and set time limits.

Question: What is the difference between a Future and an effect type such as IO?
Answer: A Future is already running and remembers its result. An IO is a value that describes the work and runs only when the program starts it. So an IO can be repeated, combined and cancelled before or during its run.

Question: Why should you avoid Await in a web service?
Answer: It blocks a thread while it waits. Under load, all the threads wait, and the work that would finish the futures may not get a thread, which can stop the service. Return the future or use map and flatMap.

## Recursion, laziness and speed on the JVM
Scala code is short, and short code can hide a lot of work. You need a picture of what runs, so that you can write clearly first and fix the few hot places later.

### Tail recursion

A method that calls itself uses a new stack frame each time. After some thousands of calls, the program fails with a `StackOverflowError`. If the call to itself is the very last step, the compiler turns the method into a loop. This is a **tail call**. `@tailrec` makes the compiler refuse the code if that is not possible.

```scala
import scala.annotation.tailrec

def digits(number: Int): Int =
  @tailrec
  def loop(left: Int, count: Int): Int =
    if left < 10 then count else loop(left / 10, count + 1)
  loop(number, 1)

@main def run(): Unit =
  println(digits(90210))
```

Output:
```text
5
```

`count + loop(left / 10)` would not be a tail call, because the addition comes after the call. The usual trick is the extra parameter that carries the result so far, called an **accumulator**. Only calls to itself are changed. Two methods that call each other still use the stack.

### Views and lazy lists

Each `map` and `filter` on a `List` builds a whole new list. A **view** does not. It remembers the steps and runs them item by item when you ask for a result.

```scala
@main def run(): Unit =
  var seen = 0
  val first = (1 to 1000).view
    .map { n => seen += 1; n * n }
    .find(_ > 50)
  println(s"$first after $seen steps")

  val powers = LazyList.iterate(1)(_ * 2)
  println(powers.takeWhile(_ < 50).toList)
```

Output:
```text
Some(64) after 8 steps
List(1, 2, 4, 8, 16, 32)
```

Without `.view`, the `map` would handle all 1000 numbers first. A view runs its steps again each time you use it. A `LazyList` can be endless and keeps the items that it has computed. So if you hold its first cell in a `val` and walk far, all of it stays in memory.

### What costs time and memory

- **Boxing.** An `Int` in an `Array[Int]` is a plain 4-byte number. In a `List[Int]` each number is an object, and the chain has one more object per cell. For numeric hot loops use arrays.
- **`for` over a range** calls a function for each step. The JVM usually makes this fast. In the hottest loops a `while` is still the sure choice.
- **Wrong collection.** `list(i)`, `list.length` and `list :+ x` walk or copy the list.
- **Text in a loop.** `text += part` copies the text each time. Use `mkString` or a `StringBuilder`.
- **`lazy val`** has a small cost on every read, because it must be safe with threads.

### Equality on arrays

An `Array` is a Java array. Its `==` compares identity.

```scala
@main def run(): Unit =
  println(Array(1, 2) == Array(1, 2))
  println(Array(1, 2).sameElements(Array(1, 2)))
  println(List(1, 2) == Vector(1, 2))
```

Output:
```text
false
true
true
```

All sequences compare by content, even a `List` with a `Vector`, but arrays do not.

### Measure

The JVM starts slowly and gets faster while it runs, because it compiles hot methods to machine code. A loop with a stopwatch therefore gives wrong numbers. Use JMH, the benchmark tool of the JVM, which has an sbt plugin. For a running service, use a profiler such as Java Flight Recorder. Look at memory too: many short-lived objects mean more work for the garbage collector.

Before you change any code for speed, write down the number you measured. After the change, measure again in the same way. If the gain is small, keep the clearer version.

### Exercise

Write a tail-recursive `sumTo(n: Int): Long`, the sum of 1 to n. `sumTo(100000)` is 5000050000.

### Solution

```scala
import scala.annotation.tailrec

def sumTo(n: Int): Long =
  @tailrec
  def loop(left: Int, total: Long): Long =
    if left == 0 then total else loop(left - 1, total + left)
  loop(n, 0L)

@main def run(): Unit =
  println(sumTo(100000))
```

Output:
```text
5000050000
```

The total is a `Long`, because the result does not fit in an `Int`.

### Key points

- A tail call becomes a loop, and `@tailrec` checks it.
- A view joins steps and stops early, but runs again at each use.
- Collections box numbers, and arrays do not.
- Measure with JMH and a profiler, not with a stopwatch in a loop.

### Questions

Question: What does the @tailrec annotation do?
Answer: It does not change the code. It makes the compiler report an error if the recursive call is not in tail position. The compiler turns direct tail calls into loops with or without it, so the annotation is a safety check.

Question: What is the difference between a view and a LazyList?
Answer: Both delay work. A view remembers only the steps and computes the items again at each use. A LazyList stores each item once it is computed, can be endless, and can fill memory if you keep its start.

Question: Why is sum(rest) + first not tail recursive, and how do you fix it?
Answer: The addition happens after the recursive call returns, so each frame must stay on the stack. Pass the running total as a parameter, so that the call itself is the last step.
