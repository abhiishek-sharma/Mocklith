---
title: Interview preparation
level: advanced
---

## Groovy puzzles and short answers
Groovy questions usually come up in interviews for build, DevOps or test automation work, next to Java. You should explain what differs from Java, how closures and delegates make Gradle and Jenkins files possible, and why some errors appear only while the program runs.

### Answers to have ready

| Topic | The core |
|---|---|
| `==`, `is` | equal value, same object |
| `def` | any type, checked while running |
| GString | text with values, not a `String`, careful as a map key |
| Groovy truth | null, 0, empty text and empty collections are false |
| `?.`, `?:` | safe navigation, default for false values |
| closure | code as an object, with owner and delegate |
| property | field with generated getter and setter |
| trait | behavior with state for many classes |
| `@CompileStatic` | types checked and calls fixed when compiling |
| CPS | Jenkins runs the pipeline in pieces and saves the state |

### Puzzle 1: equality

```groovy
def a = 'port'
def n = 1
println "x$n" == 'x1'
println "x$n".equals('x1')
println 1 == 1.0
println([1, 2] == [1, 2])
println([1, 2].is([1, 2]))
println(["x$n": 5]['x1'])
```

Output:
```text
true
false
true
true
false
null
```

`==` compares a GString and a `String` by their text. The Java method `equals` says no, because the classes differ. A map uses `equals` and hash codes, so the last line finds nothing. `null == 5` is allowed too and gives false.

### Puzzle 2: brackets and closures

```groovy
def list = [1, 2, 3]
println list.collect { it * 2 }
println list.each { it * 2 }
println list.findAll { it > 1 }.collect { n -> [n, n * n] }
println list.inject { a, b -> a * 10 + b }
def result = list.collect {
    if (it == 2) return 'two'
    it
}
println result
```

Output:
```text
[2, 4, 6]
[1, 2, 3]
[[2, 4], [3, 9]]
123
[1, two, 3]
```

`each` returns the original list. Without a start value, `inject` begins with the first item. In `collect`, `return` gives the result for this item only.

### Puzzle 3: maps

```groovy
def color = 'red'
def m = [color: 1, (color): 2]
println m
println m.color + m.red
println m.missing?.size()
println m.get('new', 7) + m.size()
m.each { println "$it.key=$it.value" }
```

Output:
```text
[color:1, red:2]
3
null
10
color=1
red=2
new=7
```

`get` with a default stored the entry, so the size is 3 and the sum is 10.

### Puzzle 4: sharing

```groovy
def first = [1, 2]
def second = first
second << 3
println first
second += 4
println first
println second

def rows = [[0] * 2] * 2
rows[0][0] = 9
println rows
def better = (1..2).collect { [0] * 2 }
better[0][0] = 9
println better
```

Output:
```text
[1, 2, 3]
[1, 2, 3]
[1, 2, 3, 4]
[[9, 0], [9, 0]]
[[9, 0], [0, 0]]
```

`<<` changes the shared list. `+=` makes a new list and moves only the name `second` to it. Multiplying a list repeats the **same** inner list.

### Puzzle 5: the last value

```groovy
def f(x) {
    if (x > 0) {
        'positive'
    } else if (x < 0) {
        'negative'
    }
}
println f(5)
println f(0)
def g = { a, b = 10 -> a + b }
println g(1) + g(1, 1)
println 5 / 2 + 5.intdiv(2)
println '5' + 2 + 3
println 2 + 3 + '5'
```

Output:
```text
positive
null
13
4.5
523
55
```

A method returns its last value, also from a branch, and `null` if no branch fits. Closure parameters may have default values. With text on the left, `+` joins.

### Puzzle 6: owner and delegate

```groovy
class Box { String name = 'box' }
class Room {
    String name = 'room'
    String ask(int strategy) {
        def c = { name }
        c.delegate = new Box()
        c.resolveStrategy = strategy
        c()
    }
}
println new Room().ask(Closure.OWNER_FIRST)
println new Room().ask(Closure.DELEGATE_FIRST)
```

Output:
```text
room
box
```

The default asks the owner, the `Room`. With `DELEGATE_FIRST`, the `Box` answers. This is the whole secret of build files.

### Exercise

Say what this prints, and why: `def x = [3, 1, 2]; def y = x.sort(); println x.is(y); println x`. How do you keep `x` as it is?

### Solution

```groovy
def x = [3, 1, 2]
def y = x.sort()
println x.is(y)
println x
def z = [3, 1, 2]
println z.toSorted() + ' ' + z
```

Output:
```text
true
[1, 2, 3]
[1, 2, 3,  , 3, 1, 2]
```

`sort()` changes the list and returns the same object. `toSorted()` or `sort(false)` returns a copy. The last line has a second lesson: `+` on a **list** makes a longer list. The space became an item, and the second list was joined on. Use `"${z.toSorted()} $z"` for text.

### Key points

- Explain `==`, GString keys and `each` versus `collect` without hesitation.
- `<<` changes, `+` and `+=` make a new list.
- The operator belongs to the left side: list plus text gives a list, and text plus list gives a text.
- Know the resolve order of a closure, because every DSL question leads there.

### Questions

Question: What are the main reasons to use Groovy next to Java?
Answer: Short scripts and build logic, readable tests with Spock, easy work with JSON, XML and collections, and DSLs. It uses the same libraries and class files, so both can live in one project.

Question: Why did a Gradle or Jenkins file fail only after ten minutes, although a name was misspelled?
Answer: The file is dynamic Groovy. A name is looked up when the line runs, so a mistake in a late stage appears late. Use the linter for declarative pipelines, keep code in tested libraries, and use @CompileStatic there, or the Kotlin DSL in Gradle.

Question: What is the difference between def, a declared type and var?
Answer: def means that the variable can hold any object. A declared type makes Groovy convert or refuse other values at run time. var is accepted since Groovy 3 and behaves like def in dynamic code, while static compilation infers the type.

Question: Does Groovy have checked types for generics?
Answer: In dynamic code, List<Integer> is only a hint, and a text can be added without an error. With @TypeChecked or @CompileStatic the compiler checks it.

## Groovy scenarios with full answers
These questions test judgment. Say what you would look at first, then what you would change, and name the trade-off.

### Scenario 1: a Jenkinsfile with 900 lines

"Twelve projects have copies of it, and each copy is a little different."

First compare the copies and list what they share. Most differences turn out to be names, versions and one extra stage. Move the shared part into a shared library: one step per task, such as `buildApp` and `deployApp`, with a map of named settings and clear errors for missing ones. Give the library versions, and move one project first. Then take the logic out of Groovy: a shell or Gradle script that runs on the agent and on a laptop replaces long `sh` blocks. Keep the declarative form, because it is easy to read and can be checked before it runs. The trade-off is that a library becomes a product with an owner, tests and release notes.

### Scenario 2: "it works in the script console but not in the pipeline"

The console runs plain Groovy on the controller with full rights. A pipeline runs in the sandbox, in small saved steps, and its commands run on an agent. So check three things: is the method blocked by the sandbox, is a value not serializable, does `new File` look on the wrong computer? The answers are an allowed step such as `readFile`, a `@NonCPS` helper that returns plain values, or a script on the agent.

### Scenario 3: a slow Groovy job

"A script compares 200,000 customers from two files and runs for 40 minutes."

```groovy
def old = [[id: 1, city: 'Pune'], [id: 2, city: 'Oslo'], [id: 3, city: 'Rome']]
def now = [[id: 1, city: 'Pune'], [id: 2, city: 'Bergen'], [id: 4, city: 'Lima']]

def byId = old.collectEntries { [it.id, it] }
def changed = now.findAll { byId[it.id] && byId[it.id].city != it.city }
def added = now.findAll { !byId.containsKey(it.id) }
def ids = now*.id as Set
def removed = old.findAll { !(it.id in ids) }
println "changed ${changed*.id}, added ${added*.id}, removed ${removed*.id}"
```

Output:
```text
changed [2], added [4], removed [3]
```

The slow version surely called `find` on one list for each item of the other: 200,000 times 200,000 comparisons. A map by id makes it one pass over each. Only when the method is right does `@CompileStatic` on the inner function help, and it helps by a constant factor. For files, read with `eachLine`, and do not keep columns that you do not need.

### Scenario 4: Java team, first Spock tests

"The team wants to test Java services with Spock. What do you tell them?"

The tests are Groovy, and the product stays Java. Start with one module. Show the data table, because it replaces ten similar JUnit methods. Explain that `==` compares values, that conditions in `then:` need no `assert`, but a condition inside a loop or closure like `each` does. Say honestly what it costs: a second language in the build, versions of Spock and Groovy that must fit together, and names that the editor cannot always follow. JUnit tests can stay beside the new ones, because both run on the same platform.

### Scenario 5: upgrade from Groovy 2.5 to 4

Read the list of breaking changes first, because the group name changed to `org.apache.groovy`, some classes moved (`groovy.util.XmlSlurper` became `groovy.xml.XmlSlurper`), and modules such as JSON are separate. Go in two steps, first to 3 and then to 4, with green tests between them. Search for libraries that bring the old group with them, because two Groovy versions on one classpath cause confusing errors. Libraries compiled for the old version, such as Spock, need the variant for the new one.

### Exercise

You get a list of build results as maps with `job`, `day` and `ok`. Print each job whose **last** result failed, with the number of failures in a row at the end. Data for a job is in the order of days.

### Solution

```groovy
def builds = [
    [job: 'web', ok: false], [job: 'api', ok: true], [job: 'web', ok: true],
    [job: 'api', ok: false], [job: 'web', ok: true], [job: 'api', ok: false]
]
def failing = builds.groupBy { it.job }
    .collectEntries { job, rows ->
        [job, rows.reverse().takeWhile { !it.ok }.size()]
    }
    .findAll { it.value > 0 }
println failing
```

Output:
```text
[api:2]
```

`takeWhile` on the reversed list counts from the newest result back to the first success. `web` failed earlier, but its end is fine, so its count is 0.

### Key points

- Move shared pipeline code into a versioned library, and real work into scripts on agents.
- Console, sandbox and agent are three different places to run code.
- Choose a better algorithm before static compilation.
- For an upgrade, go one main version at a time, and search for old Groovy on the classpath.

### Questions

Question: How would you review a pull request that adds Groovy code to a pipeline?
Answer: I check that secrets are in single quotes, that values from branches or users do not go into sh texts, that no non-serializable value lives across a step, that library versions are fixed, and that heavy work runs on an agent. I also ask whether the logic could be a tested script.

Question: A Gradle build file has 600 lines of Groovy. What do you suggest?
Answer: Move custom tasks into a plugin in the buildSrc folder or an included build, where they are compiled with static checks and tested. Keep the build file for declarations: plugins, dependencies and settings.

Question: When would you advise against Groovy?
Answer: For a large application with many developers, because dynamic code moves errors to run time and tools know less about it. Java or Kotlin fit better there. Groovy stays a good choice for tests, build logic and small tools.

Question: A map lookup with a key built by "$area-$id" returns null although the entry is printed in the map. Why?
Answer: One side is a GString and the other a String. They look the same but have different hash codes. Make both strings with toString(), or declare the key variable as String, which converts it.
