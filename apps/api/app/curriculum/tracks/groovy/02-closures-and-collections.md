---
title: Methods, closures and collections
level: intermediate
---

## Methods and closures
A **method** has a name and belongs to a script or a class. A **closure** is a block of code in braces that you can store in a variable, pass to a method and call later. Almost every Groovy library uses closures, so they are the most important part of the language.

### Methods

```groovy
int area(int width, int height = width) {
    width * height
}

def greet(Map options = [:], String name) {
    def text = "Hello, $name"
    options.loud ? text.toUpperCase() : text
}

println area(3, 4)
println area(5)
println greet('Mina')
println greet('Mina', loud: true)

def average(Number... values) { values.sum() / values.size() }
println average(2, 3, 7)
```

Output:
```text
12
25
Hello, Mina
HELLO, MINA
4
```

A parameter can have a default value, and it may use an earlier parameter. Named arguments such as `loud: true` are collected into a **map** and passed as the first parameter. Wrong names in that map are not reported, so check them yourself if it matters. `Number...` accepts any number of values as an array.

In a script, a method does not see variables declared with `def` outside it. They are local variables of the script's body. Pass them as arguments.

### Closures

```groovy
def twice = { x -> x * 2 }
println twice(4)
println twice.call(5)

def shout = { it.toUpperCase() + '!' }
println shout('hi')

def noArgument = { -> 'done' }
println noArgument()

void repeat(int times, Closure action) {
    for (i in 1..times) action(i)
}
repeat(3) { print "round $it; " }
println()
```

Output:
```text
8
10
HI!
done
round 1; round 2; round 3; 
```

The names before `->` are the parameters. With exactly one parameter you can leave it out and use the name `it`. When a call ends with a closure, you can write the closure **after** the round brackets. If there are no other arguments, the brackets disappear: `list.each { println it }`. That is why code with closures can look like a new kind of statement.

### A closure remembers

A closure can read and change the variables around it, also after the method that created it has ended.

```groovy
def makeCounter(int start) {
    def n = start
    return { n++ }
}
def next = makeCounter(5)
next()
next()
println next()

def total = 0
[3, 4].each { total += it }
println total
```

Output:
```text
7
7
```

Java lambdas may only read variables that never change. Groovy closures have no such limit. If several threads run such a closure, you must protect the variable, as with any shared data.

### return leaves only the closure

```groovy
def firstBig(List list) {
    list.each { if (it > 10) return it }
    'each does not stop'
}
def firstBig2(List list) {
    for (x in list) if (x > 10) return x
    null
}
println firstBig([3, 20, 30])
println firstBig2([3, 20, 30])
println([3, 20, 30].find { it > 10 })
```

Output:
```text
each does not stop
20
20
```

Inside a closure, `return` ends the closure for this one item, and `each` goes on. Use `find`, `any` or a normal `for` loop when you want to stop.

### Work with closures as values

| Call | Result |
|---|---|
| `add.curry(5)` | a closure with the first argument fixed |
| `f >> g` | call `f`, then `g` with the result |
| `f << g` | call `g` first |
| `slow.memoize()` | remembers results for the same arguments |
| `obj.&name` or `obj::name` | a method as a closure |
| `{ ... } as Runnable` | an object of a Java interface |

```groovy
def add = { a, b -> a + b }
def addFive = add.curry(5)
def format = { n -> "<$n>" }
println((addFive >> format)(1))
println(['b', 'a'].collect(String::toUpperCase))

def names = ['Lena', 'Bo', 'Mia']
names.sort { a, b -> a.size() <=> b.size() }
println names
Comparator<String> byLength = { a, b -> b.size() <=> a.size() }
println names.toSorted(byLength)
```

Output:
```text
<6>
[B, A]
[Bo, Mia, Lena]
[Lena, Mia, Bo]
```

`<=>` compares and gives -1, 0 or 1. Where Java code expects an interface with one method, you can pass a closure, and Groovy converts it. Since Groovy 3 you can also write Java lambdas, `(a, b) -> a + b`.

### Exercise

Write `retry(int times, Closure action)`. It calls the action with the number of the try until no exception is thrown, and returns the result. After the last failure it throws the exception again.

### Solution

```groovy
def retry(int times, Closure action) {
    for (int i = 1; i <= times; i++) {
        try {
            return action(i)
        } catch (IOException e) {
            println "try $i: $e.message"
            if (i == times) throw e
        }
    }
}

println retry(3) { n ->
    if (n < 3) throw new IOException('offline')
    "loaded in try $n"
}
```

Output:
```text
try 1: offline
try 2: offline
loaded in try 3
```

The `for` loop belongs to the method, so `return` ends the method. Only `IOException` is caught, because a wrong name in the closure should not be tried three times.

### Key points

- A closure is code as a value, with `it` as the name of a single parameter.
- A last closure argument goes after the round brackets.
- Closures can change the variables around them.
- `return` leaves only the closure, so use `find` or a `for` loop to stop.
- Named arguments arrive as a map in the first parameter.

### Questions

Question: You write return inside the closure of an each call to stop at the first match, but the loop goes on. Why?
Answer: return leaves only the closure for that one item, and each then calls it for the next item. Use find, any or a normal for loop to stop early.

Question: How is a Groovy closure different from a Java lambda?
Answer: A closure is an object of the class Closure. It can change local variables around it, has the implicit parameter it, has a delegate that can be set, and offers methods such as curry and memoize. A lambda is only an implementation of an interface and can read only effectively final variables.

Question: Why can a method in a script not see a variable declared with def at the top?
Answer: The script becomes a class. The top-level code is its run method, so def makes a local variable of run, and other methods cannot see it. Pass it as a parameter, or declare it with @Field if it must be shared.

Question: What does list.each { ... } do with the brackets?
Answer: each is a method with a closure as its last argument. That argument may stand after the round brackets, and empty brackets can be left out, so list.each({ ... }) and list.each { ... } are the same call.

## Transforming collections
Most script work is "take these things, keep some, change them, and sum up". Groovy adds methods to all Java collections for this. They take closures, and the original collection stays as it is.

```groovy
def orders = [
    [city: 'Pune', amount: 30],
    [city: 'Delhi', amount: 50],
    [city: 'Pune', amount: 20]
]

println(orders.findAll { it.city == 'Pune' }.sum { it.amount })
println(orders.collect { it.amount * 2 })
println(orders.find { it.amount > 25 }.city)
```

Output:
```text
50
[60, 100, 40]
Pune
```

Read a chain from left to right, one step after another. If a chain gets long, put each step on its own line with the dot in front.

### The methods to know

| Method | Result |
|---|---|
| `each { }` | visits every item, returns the same collection |
| `eachWithIndex { x, i -> }` | the same with a number |
| `collect { }` | a list with the result for each item |
| `collectMany { }` | the same, and joins the lists it gets |
| `findAll { }`, `find { }` | all that fit, the first that fits or `null` |
| `any { }`, `every { }` | true if one fits, if all fit |
| `count { }` | how many fit |
| `sum { }`, `max { }`, `min { }` | totals and extremes by a value |
| `groupBy { }` | a map from a key to the list of items |
| `countBy { }` | a map from a key to a number |
| `collectEntries { }` | a map built from the items |
| `inject(start) { acc, x -> }` | combine everything step by step |
| `split { }` | two lists: those that fit and the rest |
| `collate(3)` | groups of three |
| `withIndex()`, `indexed()` | items together with their numbers |

If you know Java streams: `collect` is `map`, `findAll` is `filter`, and `inject` is `reduce`. Groovy's methods run at once and return a finished collection, while a stream waits until its last step.

### Group and count

```groovy
def orders = [
    [city: 'Pune', amount: 30],
    [city: 'Delhi', amount: 50],
    [city: 'Pune', amount: 20]
]
def totals = orders.groupBy { it.city }
    .collectEntries { city, list -> [city, list.sum { it.amount }] }
println totals
println totals.sort { -it.value }
println totals.max { it.value }.key
println orders.countBy { it.amount >= 30 ? 'large' : 'small' }
```

Output:
```text
[Pune:50, Delhi:50]
[Pune:50, Delhi:50]
Pune
[large:2, small:1]
```

`collectEntries` expects a small list `[key, value]` or a map from the closure. A closure for a map can take two parameters, key and value, or one, the entry with `it.key` and `it.value`. When two values are equal, sorting keeps their order, so Pune stays first. The minus sign turns the order around.

### Combine with inject

`inject` starts with a value and hands the result of each step to the next.

```groovy
println([3, 4, 5].inject(1) { product, n -> product * n })

def path = ['a', 'b', 'c'].inject([]) { list, part ->
    list << (list ? list[-1] + '/' + part : part)
}
println path
```

Output:
```text
60
[a, a/b, a/b/c]
```

If the closure needs more than one line of thought, a plain `for` loop is easier to read. There is no prize for the shortest form.

### Order by several rules

```groovy
def people = [
    [name: 'Omar', age: 25], [name: 'Mina', age: 31], [name: 'Asha', age: 25]
]
println people.toSorted { a, b -> a.age <=> b.age ?: a.name <=> b.name }*.name
println people.toSorted { it.name }*.name
println people.split { it.age > 30 }*.name
```

Output:
```text
[Asha, Omar, Mina]
[Asha, Mina, Omar]
[[Mina], [Omar, Asha]]
```

The first line uses a small trick: `<=>` gives 0 for equal ages, 0 counts as false, and `?:` goes on to the name. With one parameter, the closure returns the value to sort by.

### What goes wrong

- An empty list has no sum: `[].sum()` is `null`. Write `[].sum(0)` or `sum() ?: 0`. `max` and `min` also give `null`.
- `each` returns the original list. `def x = list.each { it * 2 }` stores the unchanged list. You wanted `collect`.
- Removing items from a list inside its own `each` throws a `ConcurrentModificationException`. Use `removeAll { }` or `findAll { }`.
- Each step of a chain builds a new list. For millions of items, use a loop or a Java stream.

```groovy
def sizes = [4, 9, 2]
println sizes.each { it * 2 }
println([].sum(0))
sizes.removeAll { it < 3 }
println sizes
```

Output:
```text
[4, 9, 2]
0
[4, 9]
```

### Exercise

From log lines such as `'api ERROR'`, print a map from each service to its share of errors in whole percent, for all services with at least one error: `[api:50, db:100]` for the lines below.

### Solution

```groovy
def lines = ['api ERROR', 'web INFO', 'api INFO', 'db ERROR']
def share = lines*.tokenize()
    .groupBy { it[0] }
    .collectEntries { name, rows ->
        [name, (rows.count { it[1] == 'ERROR' } * 100).intdiv(rows.size())]
    }
    .findAll { it.value > 0 }
println share
```

Output:
```text
[api:50, db:100]
```

`tokenize()` splits each line into words. `count` with a closure counts what fits, and `intdiv` gives whole numbers. The filter comes last, because it needs the finished percentage.

### Key points

- `findAll` filters, `collect` transforms, `find` gets the first, `inject` combines.
- `groupBy` with `collectEntries` makes totals by key.
- `each` is for side effects and returns the original collection.
- `sum`, `max` and `min` of an empty list are `null`.

### Questions

Question: What is the difference between each and collect?
Answer: each calls the closure for its effect and returns the original collection. collect returns a new list with the closure's results. Assigning the result of each is a common mistake.

Question: How do you compute a total per city from a list of orders?
Answer: Group with groupBy { it.city }, and then use collectEntries to turn each list into its sum. Both steps read in the order in which they happen.

Question: How do Groovy's collection methods differ from Java streams?
Answer: They run immediately and return a new collection after each step, so they are simple to read and to debug. Streams are lazy and process items one by one, which saves memory for large data and allows stopping early.

Question: What does [].sum() return, and why does it matter?
Answer: It returns null, because there is no start value. A later calculation then fails or prints null. Give a start value with sum(0).

## Classes, properties and traits
For more than a few values, a class with names and types is clearer than a map. Groovy classes are Java classes, so Java code can use them, and they need far less text.

### Properties

```groovy
class Account {
    final String owner
    private BigDecimal balance = 0
    static int opened = 0

    Account(String owner) {
        this.owner = owner
        opened++
    }

    void deposit(BigDecimal amount) {
        if (amount <= 0) throw new IllegalArgumentException('not positive')
        balance += amount
    }

    String getSummary() { "$owner has $balance" }
}

def account = new Account('Mina')
account.deposit(12.50)
println account.summary
println account.owner + ' ' + Account.opened
try {
    account.owner = 'Omar'
} catch (ReadOnlyPropertyException e) {
    println 'owner is read-only'
}
```

Output:
```text
Mina has 12.50
Mina 1
owner is read-only
```

`final` gives a property without a setter. A method `getSummary()` can be read as `account.summary`. If you write a setter `setX` yourself, `obj.x = 5` calls it, so you can add a check later without changing the callers.

> Groovy does not enforce `private` strictly for dynamic code. Other Groovy code can still reach a private field. Respect the word anyway.

If a class has no constructor, you get one with named values: `new Order(city: 'Pune')`. As soon as you write your own constructor with parameters, that one is gone.

### Annotations that write code

An **AST transformation** changes your class while it is compiled. You add an annotation, and the methods are there.

| Annotation | Adds |
|---|---|
| `@ToString` | a readable `toString` |
| `@EqualsAndHashCode` | comparison by content |
| `@TupleConstructor` | a constructor with values in order |
| `@Canonical` | the three above |
| `@Immutable` | the same, and nothing can change |
| `@Sortable` | an order by the properties |
| `@Slf4j` | a `log` field |
| `@Lazy` | a value that is computed on first use |

```groovy
import groovy.transform.Immutable

@Immutable
class Point {
    int x
    int y
    Point move(int dx) { new Point(x + dx, y) }
}

def p = new Point(1, 2)
println p
println p == new Point(x: 1, y: 2)
println p.move(4)
println([(p): 'start'][new Point(1, 2)])
try {
    p.x = 9
} catch (ReadOnlyPropertyException e) {
    println 'cannot change'
}
```

Output:
```text
Point(1, 2)
true
Point(5, 2)
start
cannot change
```

Objects that never change are safe to share between threads and safe as map keys. Groovy 4 also has `record Point(int x, int y) {}`, as in Java.

### Operators call methods

An operator is a short way to call a method: `a + b` calls `a.plus(b)`, `a[0]` calls `a.getAt(0)`, `a << b` calls `leftShift`, and `a == b` calls `equals` or `compareTo`. Define the method in your class, and the operator works.

```groovy
import groovy.transform.Canonical

@Canonical
class Money {
    BigDecimal amount
    String currency
    Money plus(Money other) {
        assert currency == other.currency
        new Money(amount + other.amount, currency)
    }
    Money multiply(Number n) { new Money(amount * n, currency) }
    String toString() { "$amount $currency" }
}

println new Money(2.50, 'EUR') * 3 + new Money(1, 'EUR')
```

Output:
```text
8.50 EUR
```

Use this only where the meaning is obvious, such as money, dates or vectors.

### Traits

A class can have one parent class. A **trait** is behavior, with methods and also fields, that any class can take with `implements`. It avoids deep family trees.

```groovy
trait Named {
    String name
    String label() { "[$name]" }
}
trait Timed {
    int minutes = 5
    String label() { super.label() + " ${minutes}min" }
}

class Task implements Named, Timed { }

def task = new Task(name: 'backup', minutes: 20)
println task.label()
println task instanceof Named
```

Output:
```text
[backup] 20min
true
```

When two traits have the same method, the **last** one named wins. Here `super.label()` in `Timed` calls the trait before it, so the two are stacked.

### Exercise

Write an immutable class `Version` with `major` and `minor` that can be compared with `<` and printed as `2.10`. Check that 2.9 is smaller than 2.10.

### Solution

```groovy
import groovy.transform.Immutable

@Immutable
class Version implements Comparable<Version> {
    int major
    int minor
    int compareTo(Version o) { major <=> o.major ?: minor <=> o.minor }
    String toString() { "$major.$minor" }
}

def a = new Version(2, 9)
def b = new Version(2, 10)
println a < b
println([b, a].sort())
```

Output:
```text
true
[2.9, 2.10]
```

Groovy uses `compareTo` for `<`, for sorting and for `==`. As texts, `2.10` would come before `2.9`.

### Key points

- A field without a modifier is a property, and `final` makes it read-only.
- `getX()` is read as `obj.x`, and `setX` runs on assignment.
- `@Canonical` and `@Immutable` write constructors, `equals` and `toString`.
- Operators are method calls that your class can define.
- Traits add behavior to any class, and the last trait wins.

### Questions

Question: What does @Immutable give you?
Answer: The compiler makes all fields final, adds constructors, equals, hashCode and toString, copies collections or refuses types it cannot protect, and changes at run time throw ReadOnlyPropertyException. Such objects are safe to share and to use as map keys.

Question: What is the difference between a trait and an interface?
Answer: A trait can hold state in fields and full methods, and several traits can be stacked with super calls. A Java interface can have default methods but no fields for an object's state.

Question: You wrote order.total = 5 and a check runs. Where is it?
Answer: In setTotal. An assignment to a property calls the setter if there is one. Inside the class itself, this.@total accesses the field directly.

Question: How do you make the + operator work for your own class?
Answer: Define a method named plus with one parameter that returns the result. Groovy translates a + b to a.plus(b).

## Files, JSON, XML and the web
Scripts live on files and data formats. Groovy adds short methods to Java's `File` class, and it has readers and writers for JSON and XML.

### Files

```groovy
def dir = File.createTempDir()
def file = new File(dir, 'notes.txt')
file.text = 'first\nsecond\n'
file << 'third\n'

println file.readLines().size()
file.eachLine { line, n -> println "$n: $line" }
println "${file.exists()} $file.name ${file.size()}"

def copy = new File(dir, 'loud.txt')
copy.withWriter('UTF-8') { out ->
    file.eachLine { out.writeLine(it.toUpperCase()) }
}
println copy.text.readLines()
println dir.listFiles()*.name.sort()
dir.deleteDir()
println dir.exists()
```

Output:
```text
3
1: first
2: second
3: third
true notes.txt 19
[FIRST, SECOND, THIRD]
[loud.txt, notes.txt]
false
```

`file.text` reads or writes the whole file. `<<` appends. For a large file use `eachLine` or `withReader`, which hold one line at a time. `withWriter`, `withReader` and `withInputStream` open the file, run your closure and **close it in every case**, also after an exception. Give the encoding when other systems read the file: `file.getText('UTF-8')`.

`dir.eachFileRecurse { }` walks through all folders, and `eachFileMatch(~/.*\.log/) { }` filters by name.

### JSON

`JsonSlurper` turns JSON into maps and lists. `JsonOutput` does the opposite.

```groovy
import groovy.json.JsonOutput
import groovy.json.JsonSlurper

def text = '{"name":"api","ports":[80,443],"tls":{"on":true}}'
def config = new JsonSlurper().parseText(text)
println config.ports.sum()
println config.tls.on
config.name = 'gateway'
config.remove('tls')
println JsonOutput.toJson([name: config.name, size: config.ports.size()])
println JsonOutput.prettyPrint(JsonOutput.toJson(tags: ['a', 'b']))
```

Output:
```text
523
true
{"name":"gateway","size":2}
{
    "tags": [
        "a",
        "b"
    ]
}
```

A missing key gives `null`. So check the fields that you need, and stop with a clear message when one is absent. `parse(file)` reads directly from a file.

### XML

`XmlSlurper` gives you a tree where a dot walks to child elements and `@` reads an attribute.

```groovy
import groovy.xml.XmlSlurper

def xml = '''
<orders>
  <order id="7"><city>Pune</city><total>30</total></order>
  <order id="9"><city>Oslo</city><total>50</total></order>
</orders>'''

def orders = new XmlSlurper().parseText(xml)
println orders.order.size()
println orders.order[1].city.text()
println orders.order.find { it.city == 'Pune' }.@id
println orders.order.collect { it.total.toInteger() }.sum()
println orders.customer.name.text().isEmpty()
```

Output:
```text
2
Oslo
7
80
true
```

A path that does not exist gives an empty result, not `null` and no exception. `XmlSlurper` reads lazily and suits reading. `XmlParser` builds a tree of nodes that you can change more easily. To write XML, use `MarkupBuilder`, which the lesson on builders shows.

### Run other programs

A text has a method `execute()`. It starts the program. The list form is safer, because each item is one argument.

```groovy
def process = ['java', '-version'].execute()
def out = new StringBuilder()
def err = new StringBuilder()
process.waitForProcessOutput(out, err)
println process.exitValue() == 0 ? 'java works' : "failed: $err"
```

Output:
```text
java works
```

`execute()` does not start a shell, so `*`, `|` and `>` have no special meaning. Read both output channels, as `waitForProcessOutput` does. If nobody reads them, the program can stop and wait when its buffer is full.

### Web requests and databases

`new URL('https://example.com/data.json').text` fetches a page in one line. For real work, use Java's `HttpClient`, because it has time limits and status codes.

For databases there is `groovy.sql.Sql`:

```groovy
import groovy.sql.Sql

Sql.withInstance(url, user, password, 'org.postgresql.Driver') { sql ->
    def city = 'Pune'
    sql.eachRow("SELECT id, total FROM orders WHERE city = $city") { row ->
        println "$row.id $row.total"
    }
    sql.withTransaction {
        sql.executeUpdate('UPDATE orders SET paid = ? WHERE id = ?', [true, 7])
    }
}
```

This is a clever use of GStrings. `Sql` receives the parts and the values separately, and sends the values as parameters. So `$city` here is **safe** from SQL injection. If you call `toString()` on the text first, or build it with `+`, the protection is gone.

### Exercise

Read this JSON: `[{"name":"web","mb":120},{"name":"api","mb":300}]`. Print the names of all services above 200 MB and the total as `total 420 MB`.

### Solution

```groovy
import groovy.json.JsonSlurper

def text = '[{"name":"web","mb":120},{"name":"api","mb":300}]'
def services = new JsonSlurper().parseText(text)
println services.findAll { it.mb > 200 }*.name
println "total ${services.sum { it.mb }} MB"
```

Output:
```text
[api]
total 420 MB
```

After parsing, JSON is only lists and maps, so all collection methods work.

### Key points

- `file.text` is for small files, and `eachLine` and `withReader` for large ones.
- The `with...` methods close files for you.
- JSON becomes maps and lists, and missing keys are `null`.
- `XmlSlurper` walks elements with dots and attributes with `@`.
- A GString given to `groovy.sql.Sql` is sent with parameters, but only if it stays a GString.

### Questions

Question: Why use withWriter and not new FileWriter(...)?
Answer: withWriter closes the writer after the closure, even when an exception is thrown. With a plain FileWriter you must do that yourself, or the file stays open and data may be missing.

Question: Is "SELECT ... WHERE city = $city" with groovy.sql.Sql open to SQL injection?
Answer: Not as long as the GString itself is passed. Sql turns its values into statement parameters. If the text was converted to a String first, for example by joining with +, the value is part of the SQL and can be abused.

Question: What is the difference between XmlSlurper and XmlParser?
Answer: Both read XML. XmlSlurper evaluates paths lazily and is good for reading parts of a document. XmlParser creates a tree of Node objects in memory, which is easier to change and to visit several times.

Question: A script starts a program with execute() and hangs. What is likely?
Answer: Nobody reads the program's output, so its buffer fills and the program waits. Use waitForProcessOutput with buffers or streams for both the normal and the error output.

## Errors, asserts and debugging
Groovy uses the exceptions of Java. The difference is that Groovy never forces you to catch or declare them, not even checked ones such as `IOException`.

```groovy
def readPort(String text) {
    try {
        def port = text.toInteger()
        if (!(port in 1..65535)) {
            throw new IllegalArgumentException("port $port is out of range")
        }
        return port
    } catch (NumberFormatException e) {
        throw new IllegalArgumentException("'$text' is not a number", e)
    } finally {
        println "checked $text"
    }
}

for (text in ['80', '70000', 'abc']) {
    try {
        println readPort(text)
    } catch (IllegalArgumentException e) {
        println "error: $e.message (cause: ${e.cause?.class?.simpleName})"
    }
}
```

Output:
```text
checked 80
80
checked 70000
error: port 70000 is out of range (cause: null)
checked abc
error: 'abc' is not a number (cause: NumberFormatException)
```

- Catch the type that you can handle. `catch (e)` without a type catches `Exception`, but not `Error`, so a failed `assert` goes through.
- `catch (IOException | ParseException e)` handles two types.
- Pass the old exception as the second argument, the **cause**, so the log shows where the problem began.
- `finally` runs in every case. Do not `return` from it, because that hides the exception.

For resources, use the `with...` methods, `withCloseable { }`, or the `try (def in = ...) { }` form from Java.

### Power assert

`assert` checks something that must be true. When it fails, Groovy prints the value of **each part** of the expression. This is called a power assert.

```groovy
def orders = [[total: 5], [total: 7]]
try {
    assert orders.sum { it.total } == 10 + 1
} catch (AssertionError e) {
    println e.message.readLines()[0]
    println e.message.contains('12') && e.message.contains('false')
}
```

Output:
```text
assert orders.sum { it.total } == 10 + 1
true
```

The full message looks like this:

```text
assert orders.sum { it.total } == 10 + 1
       |      |                |     |
       |      12               false 11
       [['total':5], ['total':7]]
```

You see at once that the sum was 12. Asserts are always active in Groovy, unlike in Java. Use them in tests and for conditions that only a bug can break. For bad input from users, throw an exception with a clear text.

### Errors that Groovy adds

Because names are looked up while the program runs, some mistakes appear late:

| Exception | Usual reason |
|---|---|
| `MissingPropertyException` | a misspelled variable or property |
| `MissingMethodException` | a wrong name, or arguments of the wrong type |
| `GroovyCastException` | a value does not fit the declared type |
| `NullPointerException` | a call on `null`, see the message for the name |

Read a `MissingMethodException` to the end. It lists the types that you passed and often names possible methods. A common case is a GString or a `null` where another type was expected.

```groovy
def order = [total: 5]
try {
    order.totl.round()
} catch (NullPointerException e) {
    println 'a misspelled map key gives null'
}
try {
    'text'.shout()
} catch (MissingMethodException e) {
    println "no method $e.method for $e.type.simpleName"
}
```

Output:
```text
a misspelled map key gives null
no method shout for String
```

### Find a bug

- Print with `println value.dump()`, which shows the class and all fields, or `value.inspect()`, which shows a text with its quotes. That makes a hidden space visible.
- A stack trace from Groovy is long. Look for the lines that name your own files. `groovy.runtime` and `reflect` lines are the machinery. `StackTraceUtils.sanitize(e)` removes them.
- Run a script with `groovy -d script.groovy` to see full traces.
- Any Java debugger works. In IntelliJ IDEA you set a line breakpoint, also inside a closure.
- Add `@TypeChecked` to a class, and the compiler finds the misspelled names. A later lesson explains it.

### Log, do not print

In a tool that runs for others, use a logger. `@Slf4j` or `@Log` adds a field `log` to the class. `log.info("loaded {} orders", count)` puts the value in only when the level is active.

### Exercise

Write `safely(Closure action)`. It returns a map `[ok: true, value: ...]` or `[ok: false, error: message]`, and it catches only `Exception`. Test it with `10 / 2` and with a division by zero.

### Solution

```groovy
Map safely(Closure action) {
    try {
        [ok: true, value: action()]
    } catch (Exception e) {
        [ok: false, error: e.message]
    }
}

println safely { 10 / 2 }
println safely { 1 / 0 }
```

Output:
```text
[ok:true, value:5]
[ok:false, error:Division by zero]
```

The last expression of each branch of `try` and `catch` is the return value of the method. An `AssertionError` or an out-of-memory error is not an `Exception`, so it still stops the program, as it should.

### Key points

- Checked exceptions need no declaration, so read the documentation of what you call.
- Pass the cause when you throw a new exception.
- A power assert shows every value in the failed expression, and asserts are always on.
- Misspelled names fail at run time with `MissingPropertyException` or `MissingMethodException`, and a wrong map key only gives `null`.

### Questions

Question: What is a power assert?
Answer: When an assert fails, Groovy prints the expression with the value of each part below it. You see which part was wrong without adding print lines, so no special assertion methods are needed in tests.

Question: How does Groovy treat checked exceptions?
Answer: The compiler does not make you catch or declare them. This makes scripts short, but you must know which calls can fail, and Java callers of your class are not warned unless you add throws.

Question: Why does catch (e) not catch a failed assert?
Answer: Without a type it means Exception. A failed assert throws AssertionError, which is an Error. Catch AssertionError or Throwable if you really need it, for example in a test tool.

Question: You get MissingMethodException although the method exists. What do you check?
Answer: The types of the arguments in the message. The method may expect other types or another number of arguments, one argument may be null, or the call goes to another class than you think, for example to a Map.
