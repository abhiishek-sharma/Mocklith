---
title: Builds, tests and a small project
level: advanced
---

## Builds, tests and libraries
A real project has several files, outside libraries, tests and rules for the compiler. A **build tool** knows all of this and repeats it in the same way on every machine.

### Small projects: the scala command

For scripts and small tools, the `scala` command is enough. Settings are special comments at the top of a file:

```scala
//> using scala 3
//> using dep org.scalameta::munit::1.0.0
//> using option -Werror
```

`using dep` names a library as group, name and version. The double colon adds the Scala version to the name, because a library is built once for each main Scala version. A Java library uses a single colon. Useful commands are `scala run .`, `scala test .`, `scala fmt .` and `scala --power package .`, which makes one file that you can start.

### Larger projects: sbt

Most Scala teams use **sbt**. The build is described in `build.sbt`:

```scala
ThisBuild / scalaVersion := "3.3.4"

lazy val shop = project
  .in(file("."))
  .settings(
    name := "shop",
    scalacOptions ++= Seq("-Werror", "-deprecation", "-feature"),
    libraryDependencies += "org.scalameta" %% "munit" % "1.0.0" % Test
  )
```

`:=` sets a value, `+=` adds one, and `++=` adds several. `%%` adds the Scala version to the library name, and `% Test` keeps it out of the finished program. Main code is in `src/main/scala` and tests are in `src/test/scala`.

| sbt command | Effect |
|---|---|
| `compile`, `run`, `test` | the daily steps |
| `~test` | run the tests again after every saved change |
| `testOnly shop.PriceSuite` | one group of tests |
| `console` | a REPL that knows your classes |
| `dependencyTree` | which library pulls in which |

Start `sbt` once and type commands into it, because each start takes time. Mill, Maven and Gradle can also build Scala.

Scala 3.3 is a **long-term support** version, meant for libraries and for teams that want few changes. Newer 3.x versions bring features sooner.

### Tests with MUnit

```scala
class PriceSuite extends munit.FunSuite:
  test("a tax is added"):
    assertEquals(price(200), "220")

  test("a bad quantity is a Left"):
    assert(quantity("five").isLeft)

  test("half of an odd number is refused"):
    assertEquals(half("7"), Left("odd"))
```

A failed `assertEquals` shows both values and the difference. ScalaTest is the older common choice, with several styles. ScalaCheck adds **property tests**: you state a rule, such as "reversing a list twice gives the same list", and it tries many random inputs.

Test the pure core with plain values. For code with outside effects, pass a trait with an in-memory version, as in the lesson on traits. A test can also return a `Future`, and MUnit waits for it.

### Compiler options that help

- `-Werror` turns warnings into errors, above all "match may not be exhaustive".
- `-Wunused:all` reports unused imports and names.
- `-deprecation` and `-feature` explain what is old or unusual.

Add scalafmt for the format and scalafix for automatic rewrites. The language server Metals gives editors types, errors and jumps.

### Working with Java

Any Java class can be used directly. Two points need care: `null`, which you wrap in `Option(...)`, and collections, which you convert.

```scala
import scala.jdk.CollectionConverters.*

@main def run(): Unit =
  val names = java.util.ArrayList[String]()
  names.add("mina")
  names.add("omar")
  println(names.asScala.map(_.toUpperCase).toList)
  println(List(3, 1).asJava.size)
```

Output:
```text
List(MINA, OMAR)
2
```

`asScala` does not copy. It wraps the Java list, so call `toList` if you want your own copy.

### Libraries you will meet

| Need | Common choices |
|---|---|
| HTTP server | http4s, Tapir, Play, Pekko HTTP, ZIO HTTP |
| JSON | circe, jsoniter-scala, upickle |
| Database | doobie, Slick, ScalaSql |
| Effects and streams | Cats Effect with FS2, or ZIO |
| Big data | Apache Spark, which many teams use from Scala 2.13 |

Teams usually follow one of three styles: plain Scala with few libraries, the Cats family or ZIO. Ask which one before you join a code base.

### Key points

- `scala` with `//> using` lines suits small tools, and sbt suits projects.
- `%%` picks the library build for your Scala version.
- Use `-Werror`, so that a forgotten case stops the build.
- Convert Java collections with `asScala` and nulls with `Option`.

### Questions

Question: What is the difference between % and %% in sbt?
Answer: %% adds the Scala binary version to the library name, for example munit_3, because Scala libraries are built per version. % uses the name as it is, which is right for Java libraries.

Question: Which compiler settings would you use in a new Scala project, and why?
Answer: -Werror with -deprecation and -Wunused:all. Then a match that misses a case, an old method or an unused import stops the build. I would also run scalafmt in the pipeline, so reviews are not about layout.

Question: How do you test code that calls a database?
Answer: Put the calls behind a trait and pass it in the constructor. Unit tests use a small in-memory version. A few integration tests run the real implementation against a real database in a container.

## Project: an expense report from text
You will build a small tool that reads expenses from text, one per line, and prints the total per category. Bad lines must not stop it. They are listed at the end, with their line number. The project uses most of what you know: case classes, an enum of errors, `Either` and collections.

### Step 1: describe the data

A line looks like `2026-03-01, food, 25000`. The amount is in cents, so there is no rounding. Two things can go wrong: the wrong number of fields, and a bad amount. Write both down as types before you write any logic. Each problem carries what the message needs.

### Step 2: read one line

`parseLine` is a pure function from text to `Either[Problem, Expense]`. It splits the line, and a list pattern checks that there are exactly three fields and names them in one step. `toLongOption` and `filter` refuse text and negative numbers.

### Step 3: read all lines

`zipWithIndex` pairs each line with its position, and `partitionMap` splits the results into problems and expenses. The good lines are used even if others are bad. A `for` over `Either` would have stopped at the first problem.

### Step 4: add up and show

`groupMapReduce` adds up per category. The result is sorted by amount, largest first, and then by name, so that the output is always the same. `render` returns text and prints nothing. Only `main` prints. This keeps every other function easy to test.

```scala
case class Expense(day: String, category: String, cents: Long)

enum Problem:
  case WrongFields(line: Int, found: Int)
  case BadAmount(line: Int, text: String)

  def message: String = this match
    case WrongFields(line, found) => s"line $line: need 3 fields, found $found"
    case BadAmount(line, text)    => s"line $line: '$text' is not an amount"

def parseLine(text: String, line: Int): Either[Problem, Expense] =
  text.split(",").map(_.trim).toList match
    case List(day, category, amount) =>
      amount.toLongOption
        .filter(_ > 0)
        .toRight(Problem.BadAmount(line, amount))
        .map(cents => Expense(day, category, cents))
    case fields => Left(Problem.WrongFields(line, fields.length))

def parseAll(lines: List[String]): (List[Problem], List[Expense]) =
  lines.zipWithIndex
    .map((text, index) => parseLine(text, index + 1))
    .partitionMap(identity)

def totals(expenses: List[Expense]): List[(String, Long)] =
  expenses
    .groupMapReduce(_.category)(_.cents)(_ + _)
    .toList
    .sortBy((category, cents) => (-cents, category))

def render(rows: List[(String, Long)]): String =
  rows
    .map((category, cents) => f"$category%-8s ${cents / 100.0}%8.2f")
    .mkString("\n")

@main def run(): Unit =
  val lines = List(
    "2026-03-01, food, 25000",
    "2026-03-02, travel, 4000",
    "2026-03-02, food, 1250",
    "2026-03-03, rent",
    "2026-03-04, food, ten"
  )
  val (problems, expenses) = parseAll(lines)
  println(render(totals(expenses)))
  problems.foreach(problem => println(problem.message))
```

Output:
```text
food       262.50
travel      40.00
line 4: need 3 fields, found 2
line 5: 'ten' is not an amount
```

### Step 5: read a real file

Only the edge changes. `Using` closes the file even if reading fails, and `toList` reads all lines before that happens.

```scala
import scala.io.Source
import scala.util.{Failure, Success, Using}

@main def report(path: String): Unit =
  Using(Source.fromFile(path))(_.getLines().toList) match
    case Failure(error) => println(s"cannot read $path: ${error.getMessage}")
    case Success(lines) =>
      val (problems, expenses) = parseAll(lines)
      println(render(totals(expenses)))
      problems.foreach(problem => println(problem.message))
```

If you returned `getLines()` without `toList`, you would get an iterator over a closed file, and the program would fail later.

### Step 6: test it

Good tests are one line per rule: a correct line, too few fields, a negative amount, an empty file, and two categories with equal totals. They need no files, because `parseAll` takes a list.

### Where to go next

- The amounts and the day are plain values. An opaque type `Cents` and a `java.time.LocalDate` would refuse more mistakes, such as the day `2026-13-45`.
- For a file of several gigabytes, do not build a list. Fold over the iterator and keep only the totals per category.

### Why this design holds up

Look at what each function knows. `parseLine` knows the format of a line and nothing about totals. `totals` knows nothing about text. So a new input format, for example JSON, touches one function, and a new report touches another. The type `Problem` is the contract between them. When a new kind of mistake appears, you add a case, and the compiler leads you to every place that must deal with it. This is the main reason to spend time on the types first.

### Exercise

Add a check that the category is one of `food`, `travel` and `rent`. Write `known(category: String, line: Int): Either[Problem, String]` with a new case `UnknownCategory`. Show the result for `food` and `foood`.

### Solution

```scala
enum Problem:
  case UnknownCategory(line: Int, name: String)

val categories = Set("food", "travel", "rent")

def known(category: String, line: Int): Either[Problem, String] =
  if categories.contains(category) then Right(category)
  else Left(Problem.UnknownCategory(line, category))

@main def run(): Unit =
  println(known("food", 1))
  println(known("foood", 2))
```

Output:
```text
Right(food)
Left(UnknownCategory(2,foood))
```

In the project, the steps then form a `for` over `Either`: the category first, then the amount. The compiler also tells you that `message` misses the new case.

### Key points

- Model the data and the errors first, and then write the functions.
- Keep the core pure, and print and read files only at the edge.
- Collect all bad lines with `partitionMap` in place of stopping at the first.
- Sort before you print, because a map has no fixed order.

### Questions

Question: In a batch import, one bad line should not stop the others. How do you write this in Scala?
Answer: Parse each line on its own to an Either with an error type. Then split the results with partitionMap into errors and good values. Use the good ones and report the errors with their line numbers.

Question: Why should render return a String instead of printing?
Answer: A function that returns a value can be tested by comparing the result, and it can be reused for a file or a web page. Printing is an effect, so it belongs in main.

Question: A function returns Source.fromFile(path).getLines() from inside Using, and later you get a "Stream Closed" error. Why?
Answer: getLines gives an iterator, which reads only when it is used. By then Using has closed the file. Turn it into a List inside the block, or do all the work inside it.
