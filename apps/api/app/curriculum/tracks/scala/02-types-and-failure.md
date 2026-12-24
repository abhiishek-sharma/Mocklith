---
title: Types, missing values and failure
level: intermediate
---

## Option, Either and Try instead of null and exceptions
A method cannot always give an answer. The user is not in the map, the text is not a number, the file is gone. In Java you often get `null` or an exception, and the type of the method does not tell you. Scala code puts the possibility into the result type, so the caller must deal with it.

### Option: a value or nothing

An `Option[A]` is either `Some(value)` or `None`. Use `map` to change the value if it is there, `getOrElse` for a fallback, and `match` to treat both cases.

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

When a Java method may return `null`, wrap the result with `Option(value)`, which turns `null` into `None`. `Some(null)` does not do this, so it hides a null inside.

Avoid `.get`. It throws on `None` and brings back the problem that you wanted to avoid. Other useful methods are `orElse` (try another option), `filter`, `exists`, `contains` and `fold(ifEmpty)(f)`.

### Either: a value or a reason

`None` does not say why there is no value. An `Either[E, A]` is `Left(error)` or `Right(value)`. By habit the right side holds the good result, and `map` and `flatMap` work on it.

```scala
enum OrderError:
  case NotANumber(text: String)
  case TooMany(max: Int)

def quantity(text: String): Either[OrderError, Int] =
  text.toIntOption match
    case None              => Left(OrderError.NotANumber(text))
    case Some(n) if n > 99 => Left(OrderError.TooMany(99))
    case Some(n)           => Right(n)

@main def run(): Unit =
  println(quantity("5"))
  println(quantity("five"))
  println(quantity("500").left.map(_ => "ask the shop"))
```

Output:
```text
Right(5)
Left(NotANumber(five))
Left(ask the shop)
```

An `enum`, which has its own lesson later, lists all the ways to fail. That is better than a plain `String`, because the caller can treat each case. `toIntOption` is the safe form of `toInt`. `toRight(error)` turns an `Option` into an `Either`.

### Try: catch what others throw

Java libraries throw. `Try(code)` runs the code and gives `Success(value)` or `Failure(exception)`.

```scala
import scala.util.{Failure, Success, Try}

@main def run(): Unit =
  println(Try("42".toInt))
  Try("4x".toInt) match
    case Success(n)     => println(n)
    case Failure(error) => println(error.getMessage)
  println(Try("4x".toInt).toOption)
```

Output:
```text
Success(42)
For input string: "4x"
None
```

`Try` catches only errors that make sense to handle. Fatal ones, such as running out of memory, still pass through. For a file or a connection, use `scala.util.Using(resource)(use)`, which closes the resource and returns a `Try`.

Scala also has `try`, `catch` and `finally`. There `catch` takes cases, and the whole thing is an expression:

```scala
val port =
  try text.toInt
  catch case _: NumberFormatException => 8080
```

Scala has no checked exceptions, so the compiler never warns that a method throws.

### Which one?

| Situation | Use |
|---|---|
| A value may simply be missing | `Option` |
| The caller needs the reason | `Either` with your own error type |
| Calling a library that throws | `Try`, then convert at the border |
| A bug, such as an impossible state | throw an exception |

### Work at the border

A good habit is to turn outside failures into your own types as early as possible. The code that reads a file or calls a library knows about `Try`, exceptions and null. It converts them once, for example with `Try(call()).toEither.left.map(error => NotAvailable(error.getMessage))`. Everything further inside sees only your enum of errors. Then the rules of your business are not mixed with the habits of a library, and you can change the library without touching them.

Do not use `Option` for everything either. A list that may be empty needs no `Option` around it, because the empty list already says that there is nothing.

### Exercise

Write `half(text: String): Either[String, Int]`. It returns `Left("not a number")` for bad text, `Left("odd")` for an odd number, and otherwise half of the number.

### Solution

```scala
def half(text: String): Either[String, Int] =
  text.toIntOption.toRight("not a number").flatMap: n =>
    if n % 2 == 0 then Right(n / 2) else Left("odd")

@main def run(): Unit =
  println(List("8", "7", "x").map(half))
```

Output:
```text
List(Right(4), Left(odd), Left(not a number))
```

`flatMap` runs the second check only if the first one gave a `Right`.

### Key points

- `Option` says that a value may be missing, and `Either` also says why.
- `Option(x)` turns null into `None`, but `Some(null)` keeps the null.
- `Try` catches exceptions from code that you do not control.
- Never call `.get` on an `Option` in normal code.

### Questions

Question: What is the difference between Option(x) and Some(x) when x may be null?
Answer: Option(x) checks for null and gives None in that case. Some(x) wraps whatever it gets, so you end up with Some(null) and a null error later.

Question: When do you return Either and when do you throw an exception?
Answer: Return Either for failures that are a normal part of the work, such as bad input, so the type shows them and the caller must decide. Throw for bugs and for states that should never happen, where no caller could do anything useful.

Question: Why is Either with an enum of errors better than Either with a String?
Answer: The caller can match on each case and react differently, and the compiler warns if a case is forgotten. A String can only be shown or compared as text, and it breaks when someone changes the wording.

## What a for expression becomes
You often have several steps that each may fail, and each needs the result of the one before. With `flatMap` alone the code moves further to the right at each step. A `for` with `yield` is another way to write the same chain, and it stays flat.

### The translation

The compiler rewrites a `for` into method calls:

| In the `for` | Becomes |
|---|---|
| each `x <- box`, except the last | `box.flatMap(x => ...)` |
| the last `x <- box` | `box.map(x => ...)` |
| `if condition` | `withFilter(x => condition)` |
| `y = value` | a name for later lines |
| `for ... do` without `yield` | `foreach` |

So `for` is not only for lists. It works with every type that has these methods: `Option`, `Either`, `Try`, `Future` and many library types.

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

With `Either`, the chain stops at the first `Left`. You write the normal path, and the first error comes out at the end. The last line of the program is what the compiler makes of `sum`.

### With lists

With collections, `for` makes every combination, like nested loops:

```scala
@main def run(): Unit =
  val labels =
    for
      size <- List("S", "M")
      color <- List("red", "blue")
      if !(size == "S" && color == "blue")
      code = s"$size-$color"
    yield code
  println(labels)
```

Output:
```text
List(S-red, M-red, M-blue)
```

The type of the first line decides the type of the result. Start with a `Vector` and you get a `Vector`.

### One kind of box at a time

You cannot put a `Future` line between `Either` lines, because every step must fit the same kind of container. The error message then talks about a type mismatch in `flatMap`. The usual fixes are:

- Convert first. Turn an `Option` into an `Either` with `toRight`, and a `Try` into an `Either` with `toEither`.
- Use two `for` expressions, one inside the other.
- For `Future[Either[E, A]]`, use a wrapper type from a library, called a monad transformer, such as `EitherT` in Cats.

An `if` line needs the method `withFilter`. `Either` does not have it, because it would not know which error to use. Write a small check that returns an `Either` and use it as a step.

### The first error only

A `for` over `Either` reports one error and skips the rest. For a form, users want to see all mistakes at once. Then the steps do not depend on each other, so do not chain them. Check each field on its own and collect the results:

```scala
def check(name: String, ok: Boolean): Either[String, Unit] =
  if ok then Right(()) else Left(s"$name is wrong")

@main def run(): Unit =
  val results = List(
    check("email", false),
    check("age", true),
    check("city", false)
  )
  val (errors, _) = results.partitionMap(identity)
  println(if errors.isEmpty then "saved" else errors.mkString(", "))
```

Output:
```text
email is wrong, city is wrong
```

`partitionMap(identity)` splits a list of `Either` into all the left values and all the right values.

### When a plain call is better

A `for` with one generator and a short `yield` is only a longer way to write `map`. For lists, `items.filter(...).map(...)` is often easier to read. Use `for` when there are two or more steps that depend on each other, or when you need a name for a value in the middle.

If a step has a result that you do not need, write `_ <- step`. The step still runs, and its failure still stops the chain. This is common for checks that return `Either[Problem, Unit]`.

### Exercise

`users` maps a name to an email, and `plans` maps an email to a plan. Write `planOf(name: String): Option[String]` with a `for`. An unknown name, or an email without a plan, gives `None`.

### Solution

```scala
val users = Map("Mina" -> "m@example.com", "Omar" -> "o@example.com")
val plans = Map("m@example.com" -> "team")

def planOf(name: String): Option[String] =
  for
    email <- users.get(name)
    plan <- plans.get(email)
  yield plan

@main def run(): Unit =
  println(planOf("Mina"))
  println(planOf("Omar"))
```

Output:
```text
Some(team)
None
```

Both lookups return an `Option`, so they fit in one `for`.

### Key points

- `for` with `yield` is `flatMap` for all steps and `map` for the last.
- With `Either` and `Option` the chain stops at the first failure.
- All steps must use the same kind of container.
- To report every error, check the parts on their own and use `partitionMap`.

### Questions

Question: What does the compiler turn a for expression with yield into?
Answer: Each generator becomes a flatMap call, the last one becomes map, and an if becomes withFilter. Without yield it becomes foreach. So any type with these methods can be used in a for.

Question: In a for over Either values, what happens when the second step returns a Left?
Answer: The chain stops there. The later steps do not run, and the whole expression returns that Left, so the caller gets the first error.

Question: Your for expression mixes an Option and an Either and does not compile. How do you fix it?
Answer: Every step must have the same container type. Turn the Option into an Either with toRight and an error value, and then all the steps are Either.

## Traits and objects
A **trait** names a set of members that a type offers. Some can be only declared, and others can already have a body. Traits are how you hide a decision behind an interface, and how you share behavior between classes.

### An interface with some help

```scala
trait Store:
  def load(key: String): Option[String]
  def save(key: String, value: String): Unit
  def loadOr(key: String, default: String): String =
    load(key).getOrElse(default)

class MemoryStore extends Store:
  private var data = Map.empty[String, String]
  def load(key: String): Option[String] = data.get(key)
  def save(key: String, value: String): Unit =
    data = data + (key -> value)

@main def run(): Unit =
  val store: Store = MemoryStore()
  store.save("theme", "dark")
  println(store.loadOr("theme", "light"))
  println(store.loadOr("font", "serif"))
```

Output:
```text
dark
serif
```

`MemoryStore` had to write only the two methods without a body. The rest of the program asks for a `Store`, so a test can pass this one, and production can pass one that uses a database. This is called **dependency injection**. In Scala you mostly do it by plain constructor parameters, without a framework.

### Several traits and their order

A class can extend one class and any number of traits. If two traits define the same method, Scala puts them in one line, called the **linearization**. The last trait in the list is asked first, and `super` goes to the next one to its left.

```scala
trait Text:
  def show(text: String): String = text

trait Quoted extends Text:
  override def show(text: String): String = "'" + super.show(text) + "'"

trait Loud extends Text:
  override def show(text: String): String = super.show(text) + "!"

object First extends Text, Quoted, Loud
object Second extends Text, Loud, Quoted

@main def run(): Unit =
  println(First.show("tea"))
  println(Second.show("tea"))
```

Output:
```text
'tea'!
'tea!'
```

In `First`, `Loud` runs first. Its `super.show` calls `Quoted`, and that one calls `Text`. In a trait, `super` is therefore not known until a class mixes it in. This makes it possible to stack small behaviors, such as logging around a store. Use it with care, because the result depends on the order.

### Trait or abstract class?

| Question | Trait | Abstract class |
|---|---|---|
| How many can you extend? | many | one |
| Constructor parameters | yes, in Scala 3 | yes |
| Easy to use from Java | less so | yes |

Use a trait unless you need a real base class. A `class` that nobody should extend can be marked `final`. In Scala 3, you should mark a class `open` if you plan for others to extend it in another file.

### Objects

`object` creates exactly one instance, on first use. Use it for functions that belong together, for constants and for a companion. A `case object` also gets a readable name when printed. Do not keep changing state in an object. It is a global variable, and tests will affect each other.

### Prefer to combine

Inheritance ties two classes closely. Often it is better to hold another object and pass calls on to it. Scala 3 makes that short with `export`:

```scala
class AuditedStore(inner: Store):
  export inner.{load, loadOr}
  def save(key: String, value: String): Unit =
    println(s"saving $key")
    inner.save(key, value)
```

`export` makes `load` and `loadOr` methods of the new class, and they call `inner`.

### Keep traits small

A trait with twenty methods forces every test version to write twenty methods. Split it by use: one trait to load, another to save. A class can still offer both. Name a trait after what it can do for its user, such as `PriceSource`, and not after how it works. If only one class will ever exist and tests do not need another, a plain class without a trait is enough.

### Exercise

Write a trait `Shape` with `area: Double` and a method `describe` that returns, for example, `area 6.0`. Write a class `Rect` with a width and a height, and print `Rect(2, 3).describe`.

### Solution

```scala
trait Shape:
  def area: Double
  def describe: String = s"area $area"

class Rect(width: Double, height: Double) extends Shape:
  def area: Double = width * height

@main def run(): Unit =
  println(Rect(2, 3).describe)
```

Output:
```text
area 6.0
```

`describe` is written once in the trait and uses `area`, which each shape supplies.

### Key points

- A trait can have abstract members and members with a body.
- A class can extend many traits, and the last one is asked first.
- `super` in a trait goes to the next trait in the linearization.
- Pass dependencies through the constructor, as a trait.

### Questions

Question: What is the difference between a trait and an abstract class?
Answer: A class can extend many traits but only one class. In Scala 3 both can have constructor parameters. An abstract class is easier to use from Java. Use a trait by default, for interfaces and shared behavior.

Question: Two traits define the same method, and a class extends both. What happens?
Answer: If both override a method from a common parent, Scala orders them by linearization. The last trait listed runs first, and its super call goes to the trait before it. If they are unrelated and both have a body, the compiler asks the class to override the method itself.

Question: How do you do dependency injection in Scala without a framework?
Answer: Define a trait for the dependency, take it as a constructor parameter, and create the real objects in one place at the start of the program. Tests pass a simple in-memory version.

## Enums and sealed types for a fixed set of cases
Many values are exactly one of a few things. A payment is paid, failed or still waiting. An `enum` says this in the type, and the compiler then helps you to treat every case. Data built this way, from "one of these" and "all of these together", is called an **algebraic data type**.

### Cases with their own data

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

Compare this with one class that has an `amount`, a `reason` and a flag. That class can be paid and failed at the same time. With the enum, a wrong state cannot even be written.

### The compiler checks every match

The compiler knows all the cases, so it warns you when a `match` forgets one. Turn that warning into an error in the build. A final `case _` removes this help, because a case that is added later falls into it in silence. So list the cases by name when you match on your own types.

### Simple enums

An enum can also be a plain list of names, with values attached.

```scala
enum Level(val weight: Int):
  case Low extends Level(1)
  case High extends Level(5)
  def urgent: Boolean = weight > 3

@main def run(): Unit =
  println(Level.values.map(_.weight).sum)
  println(Level.valueOf("High").urgent)
  println(Level.High.ordinal)
```

Output:
```text
6
true
1
```

`values` gives all cases, `valueOf` finds one by its name and throws if there is none, and `ordinal` is the position. Do not store the ordinal in a database, because it changes when someone moves a line. Store the name.

### Data that contains itself

A case can refer to its own enum. This is the natural form for trees: a menu, a filter, a formula. The functions on it follow the same shape and call themselves.

```scala
enum Expr:
  case Num(value: Int)
  case Add(left: Expr, right: Expr)
  case Mul(left: Expr, right: Expr)

import Expr.*

def eval(expr: Expr): Int = expr match
  case Num(n)    => n
  case Add(l, r) => eval(l) + eval(r)
  case Mul(l, r) => eval(l) * eval(r)

@main def run(): Unit =
  println(eval(Add(Num(2), Mul(Num(3), Num(4)))))
```

Output:
```text
14
```

### Sealed traits

When the cases must be larger classes with their own behavior, or need several levels, use a `sealed trait` with case classes:

```scala
sealed trait Event
final case class Clicked(x: Int, y: Int) extends Event
final case class Typed(text: String) extends Event
case object Closed extends Event
```

`sealed` means that all direct subtypes are in this file. So the compiler can make the same check. This was the only way in Scala 2, and you will see it in many projects. An `enum` is the short form for the common case.

> One difference shows up with types. `Paid(40)` has the type `Payment`, while `Clicked(1, 2)` has the type `Clicked`. If a method should take only one case, a sealed trait fits better.

### Adding a case or adding an operation

With an enum it is easy to add a new operation: write one more function. A new case means that you must change every function, and the compiler lists them for you. With a normal trait and classes it is the other way round. Choose by what will change more often.

### Enums with a type parameter

An enum can be generic. The library type `Option` is in spirit just this: `enum Option[+A]` with the cases `Some(value: A)` and `None`. The plus sign is explained in the lesson on variance. You can write your own in the same way, for example a `Loading[A]` with the cases `Waiting`, `Ready(value: A)` and `Broken(reason: String)`, and use it for every kind of data on a screen.

### Exercise

Add a case `Neg(inner: Expr)` for a minus sign, and write `show`, which turns `Add(Num(2), Neg(Num(3)))` into `(2 + -3)`. Leave out `Mul`.

### Solution

```scala
enum Expr:
  case Num(value: Int)
  case Add(left: Expr, right: Expr)
  case Neg(inner: Expr)

def show(expr: Expr): String = expr match
  case Expr.Num(n)      => n.toString
  case Expr.Add(l, r)   => s"(${show(l)} + ${show(r)})"
  case Expr.Neg(inner)  => s"-${show(inner)}"

@main def run(): Unit =
  println(show(Expr.Add(Expr.Num(2), Expr.Neg(Expr.Num(3)))))
```

Output:
```text
(2 + -3)
```

Each case of the function matches one case of the data.

### Key points

- An `enum` lists all cases of a type, each with its own fields.
- The compiler warns about a missing case, unless you write `case _`.
- Recursive enums model trees, and functions on them follow the same shape.
- `sealed trait` gives the same check for larger hierarchies.

### Questions

Question: Why does a catch-all case weaken a match on an enum?
Answer: Without it, the compiler warns when a case is not handled, for example after someone adds one. A catch-all accepts every new case, so the warning never appears and the new case may be treated wrongly.

Question: What does sealed mean?
Answer: All direct subtypes must be in the same source file. The compiler then knows the full list and can check that a match covers it. Code in other files can use the types but cannot add one.

Question: What is an algebraic data type?
Answer: A type built from choices and combinations. An enum or sealed trait is a choice of cases, and each case class combines several fields. Together with pattern matching it lets you model data so that wrong states cannot be written.

## Extension methods, givens and type classes
Suppose you want to turn any value into text for a report: numbers, dates, lists. You cannot add a parent trait to `Int`, because you do not own it. Scala solves this with values that the compiler passes for you.

### Extension methods

An `extension` adds a method to a type from the outside. It is only a function with nicer syntax, so it sees only what is public.

```scala
extension (text: String)
  def initials: String = text.split(" ").map(_.head).mkString
  def shorten(max: Int): String =
    if text.length <= max then text else text.take(max) + "..."

@main def run(): Unit =
  println("Mina Larsen".initials)
  println("a long title".shorten(6))
```

Output:
```text
ML
a long...
```

### A type class

A **type class** describes something that you can do with a type, without changing that type. It has three parts: a trait with a type parameter, a `given` value for each type that supports it, and methods that ask for one with `using`.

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

`display(7)` has a second parameter list, but you do not fill it in. The compiler looks for a given of type `Show[Int]` and passes it. For `List[Int]` it builds one: the given `list` needs a `Show[Int]`, and there is one. For a type without a given, the code does not compile. So a missing case is found before the program runs.

A trait with one method can be written as a lambda, as above. For more methods, write `given Show[Int] with` and an indented body with the methods.

### Where the compiler looks

It looks first in the current scope: local values, `using` parameters and imports. Givens need their own import, `import tools.given`. Then it looks in the companion objects of the types involved, here `Show` and the type argument. Put your givens in one of these companions, and users need no import. If two givens fit equally well, the code does not compile, and the message says "ambiguous".

### The short form and an everyday example

`def display[A: Show](value: A)` is a **context bound**. It means the same as a `using Show[A]` parameter. Inside, `summon[Show[A]]` gets the value.

The standard library uses type classes too. `sorted` asks for an `Ordering`:

```scala
case class Job(name: String, priority: Int)

object Job:
  given Ordering[Job] = Ordering.by((job: Job) => (-job.priority, job.name))

def best[A: Ordering](items: List[A]): Option[A] = items.minOption

@main def run(): Unit =
  val jobs = List(Job("mail", 1), Job("audit", 1), Job("fix", 9))
  println(jobs.sorted.map(_.name))
  println(best(jobs).map(_.name))
```

Output:
```text
List(fix, audit, mail)
Some(fix)
```

The minus sign puts high priorities first. JSON libraries work the same way: they need a given encoder for each type, and `derives` can write it for you, as in `case class User(name: String) derives Encoder`.

### Scala 2 used one word for all of this

Older code uses `implicit` for givens, for `using` parameters, for extension methods and for silent conversions. Scala 3 split them up. Conversions still exist as `given Conversion[A, B]`, but avoid them, because they hide what the code does.

### When a given is missing

The error "No given instance of type Show[User] was found" means one of three things. There is no such given, it exists but is not imported, or it needs another given that is missing. Ask for the parts one by one with `summon[Show[User]]` in the REPL, and the compiler tells you which one fails. Many "strange" errors from JSON and database libraries are of this kind: one field of a case class has a type without a given.

### Exercise

Write a type class `Area[A]` with `area(value: A): Int`, a given for `case class Square(side: Int)`, and `total[A: Area](items: List[A]): Int`. The total of squares 2 and 3 is 13.

### Solution

```scala
trait Area[A]:
  def area(value: A): Int

case class Square(side: Int)
object Square:
  given Area[Square] = square => square.side * square.side

def total[A: Area](items: List[A]): Int =
  items.map(summon[Area[A]].area).sum

@main def run(): Unit =
  println(total(List(Square(2), Square(3))))
```

Output:
```text
13
```

The given sits in the companion of `Square`, so the compiler finds it without an import.

### Key points

- An extension method adds a method to a type you do not own.
- A type class is a trait `T[A]` plus one given for each type.
- The compiler fills in `using` parameters and can combine givens.
- Put givens in a companion object, so that no import is needed.

### Questions

Question: What does a type class give you that a normal parent trait does not?
Answer: You can add the behavior to a type you do not own, such as Int, without changing it. The compiler finds the matching given, and it can build one for a list from the one for its elements.

Question: Where does the compiler look for a given?
Answer: First in the current scope, which includes local definitions, using parameters and imported givens. Then in the companion objects of the types in the wanted type, for example Show and User for Show[User]. If it finds none, or two that fit equally well, the code does not compile.

Question: What did implicit mean in Scala 2, and what replaced it?
Answer: One word had several jobs: values passed by the compiler, conversions and extension classes. Scala 3 has a given and using for the first, extension for methods, and the Conversion type class for conversions. The intention is now visible in the code.
