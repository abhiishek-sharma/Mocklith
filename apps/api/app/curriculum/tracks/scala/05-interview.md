---
title: Interview preparation
level: advanced
---

## Tricky cases and scenario questions
A Scala interview usually has three parts: questions about the language, a small coding task, and a talk about design or a production problem. Interviewers look for one thing in all of them: do you know why you chose something, and what it costs?

### How each area is asked

| Area | Typical first question | What follows |
|---|---|---|
| Language | `val`, `lazy val` and `def` | when does each run, and is it safe with threads? |
| Data | case class and enum | what does the compiler check? |
| Failure | `Option`, `Either`, `Try` | how do you collect several errors? |
| Types | variance | why may `List` do what `Array` may not? |
| Type classes | what is a given? | where does the compiler look? |
| Concurrency | how does `Future` work? | what happens when a call blocks? |

Answer with the rule first, then one short example, then the cost. If you do not know, say what you would test in the REPL.

### Cases that catch people

Read this program and guess the output before you look.

```scala
trait Greeter:
  val name: String
  val greeting: String = s"Hi $name"

class Person extends Greeter:
  val name = "Mina"

@main def run(): Unit =
  println(Person().greeting)
  println(Set(1, 2, 3).map(_ % 2).size)
  println(List(Some(1), None, Some(3)).flatten)
  println(List(1, 2, 3).foldRight("")((n, text) => text + n))
```

Output:
```text
Hi null
2
List(1, 3)
321
```

- **Hi null.** The values of a trait are set before those of the class. When `greeting` is computed, `name` has no value yet. Use a `def` or `lazy val` for `greeting`, or a trait parameter for `name`.
- **2.** Mapping a `Set` gives a `Set`, and equal results become one. If you want to keep all of them, call `toList` first.
- **flatten** drops each `None`, because an `Option` counts as a collection with zero or one item.
- **foldRight** starts at the right end, and the function gets the item first and the running value second. `foldLeft` has them the other way round.

### A coding task

"Given daily amounts, return the first day on which the running total goes over a limit." Say your plan aloud: running totals, then the first index over the limit. `scanLeft` is a fold that keeps every step.

```scala
def firstOver(amounts: List[Int], limit: Int): Option[Int] =
  val totals = amounts.scanLeft(0)(_ + _).tail
  totals.indexWhere(_ > limit) match
    case -1  => None
    case day => Some(day)

@main def run(): Unit =
  println(firstOver(List(10, 20, 30, 5), 25))
  println(firstOver(List(1, 2), 25))
```

Output:
```text
Some(1)
None
```

Then speak about cost: the list is walked twice, and one extra list is built. For very long input, a view or a tail-recursive loop can stop early. Name the border cases too: an empty list, a limit of zero and negative amounts. A clear and correct solution with a comment on its cost is better than a clever one.

### A plan for design questions

1. Ask about size, speed, and what may be lost.
2. Model the data as enums and case classes, and say which wrong states are now impossible.
3. Say where effects happen: files, network, database.
4. Name what can fail, and where it is handled.
5. Say how you would test it and what you would watch in production.

### Questions to ask them

Ask which Scala version is in use, which style the team follows (plain, Cats or ZIO), how long the build takes, and how services are deployed. The answers tell you a lot about daily work, and they show that you have done it before.

### Exercise

Without running it, say what this prints, and why: `val f = Future { println("start"); 1 }` is followed by `f.map(_ + 1)` and by `f.map(_ + 2)`. How many times is "start" printed? What changes if `f` is a `def`?

### Solution

"start" is printed once. A `Future` runs when it is created and keeps its result, and both `map` calls use that result. With `def f`, each use creates a new future, so "start" is printed twice. An effect type such as `IO` behaves like the second case for each time that you run it.

### Key points

- Give the rule, an example and the cost.
- Values in a trait are set before those of the class that extends it.
- Mapping a `Set` can make it smaller.
- Say your plan and the border cases before you write code.

### Questions

Question: A colleague proposes to make every field an Option, "to be safe". What do you say?
Answer: An Option says that a value may really be missing. If every field has it, the type says nothing, and every user must handle cases that never happen. I would make fields required and check them once at the border. If a value exists only in some states, I would use an enum in which only those cases have the field.

Question: A Scala service has high latency at peak time, but the CPU is mostly idle. How do you look for the cause?
Answer: Idle CPU with slow answers points to waiting. I would take a thread dump and see what the threads of the execution context do. Often they block on a database or HTTP call, or on Await. Then I would move blocking calls to their own pool with a fixed size, set time limits, and check that the connection pool is not smaller than the demand. I would add metrics for the pool queue, so that it is visible next time.

Question: How would you move a Scala 2 code base to Scala 3?
Answer: First bring it to the latest 2.13 with the compiler flag for Scala 3 syntax warnings, and update the libraries. Check that all dependencies and macros exist for Scala 3. Then move module by module, because 2.13 and 3 modules can depend on each other in many cases. Let the compiler rewrite the syntax, keep behavior the same, and only later adopt enums and givens.

Question: When is Scala the wrong choice?
Answer: When the team has no time to learn it, for small command-line scripts where JVM start time matters, or when the libraries you need live in another language. Hiring is also harder than for Java. It is a strong choice for complex rules, data processing with Spark, and concurrent services on the JVM.

Question: Explain the difference between a type class and object-oriented polymorphism to a Java developer.
Answer: In Java a class must implement an interface when it is written, and the method is chosen by the object at run time. With a type class the implementation is a separate value, chosen by the compiler from the static type. So you can add it for types you do not own, and have it depend on other instances. The price is that you cannot have a mixed list where each item picks its own behavior, unless you wrap them.

Question: You must process a 50 GB file of events and count them per user on one machine. How do you do it in Scala?
Answer: I would not load it. I would read it line by line with an iterator, or with a streaming library, parse each line to an Either, and fold into a map from user to count. The memory then depends on the number of users and not on the file. If the users do not fit in memory either, I would split the lines by a hash of the user into files and count each file alone. For regular jobs of this size I would look at Spark.
