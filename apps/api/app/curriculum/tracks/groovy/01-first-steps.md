---
title: First steps
level: basic
---

## What Groovy changes from Java
Groovy is a language for the **Java virtual machine** (JVM), the program that runs Java code. It can use every Java class and library, and it removes much of the writing. You meet it in three places: build files for Gradle, pipelines for Jenkins, and tests with the Spock framework. It is also a good language for short scripts on a system that already has Java.

### Run a script

You need a Java installation and Groovy itself. Save this as `hello.groovy` and run `groovy hello.groovy`.

```groovy
def name = 'Asha'
int tasks = 3
println "Hello, $name. You have $tasks tasks."
```

Output:
```text
Hello, Asha. You have 3 tasks.
```

There is no class and no `main` method. Groovy wraps the script in a class for you. `def` declares a variable without naming its type. `int tasks` names the type, as in Java. Semicolons are optional, and so are the round brackets around the arguments of a call such as `println`. Brackets are required when a method has no arguments: `list.size()`.

Two more tools come with Groovy. `groovysh` is a prompt where each line runs at once, and `groovyc` compiles files to normal Java class files. `groovy -e "println 6 * 7"` runs one line.

### A class with little text

```groovy
class Order {
    String city
    BigDecimal amount
}

def order = new Order(city: 'Pune', amount: 19.99)
println(order.city)
println(order.amount + 0.01)
println(0.1 + 0.2 == 0.3)
```

Output:
```text
Pune
20.00
true
```

A field without a modifier is a **property**. Groovy writes the getter and the setter, and `order.city` calls `getCity()` behind the scenes. The constructor accepts named values. The last line is false in Java. There, `0.1` is a `double`, stored in binary. In Groovy a decimal literal is a `BigDecimal`, which stores decimal digits exactly, so simple money sums have no rounding errors.

### The differences that matter

| Topic | Java | Groovy |
|---|---|---|
| `a == b` for objects | same object | equal value, like `equals`, and safe for null |
| same object | `a == b` | `a.is(b)` or `a === b` |
| `19.99` | `double` | `BigDecimal` |
| `7 / 2` | 3 | 3.5, and `7.intdiv(2)` gives 3 |
| `'x'` | a `char` | a `String` |
| a method without a modifier | visible in the package | public |
| last value of a method | needs `return` | is returned without it |
| checked exceptions | must be caught or declared | no need to |
| which method is called | chosen when compiling | chosen while running, from the real type |

The first line is the famous one. A Java programmer reads `==` as "same object". In Groovy it asks for equal content. For types that can be ordered, Groovy uses `compareTo` for `==`, so `1.0 == 1.00` is true.

### Imports and types

These packages are ready without an import: `java.lang`, `java.util`, `java.io`, `java.net`, `groovy.lang` and `groovy.util`, and also `BigDecimal` and `BigInteger`. So `new Date()`, `new ArrayList()` and `new File('x')` just work.

`def` means "any object". The variable can then hold a text and later a number. Types are still useful: write them on method parameters, on return values and on the fields of classes. A reader learns more from `List<Order> open(String city)` than from `def open(city)`. A wrong type is also found earlier.

```groovy
def value = 5
println value.class.simpleName
value = 'five'
println value.class.simpleName

int count = 5
try {
    count = 'five'
} catch (ClassCastException e) {
    println 'not an int'
}
```

Output:
```text
Integer
String
not an int
```

`value.class` is short for `value.getClass()`. Even a small number is an object in Groovy, so you can call methods on it.

> Java code is mostly valid Groovy, so you can start by renaming a `.java` file. The meaning can still differ, above all for `==`, for division and for overloaded methods.

### When to use it

Groovy fits scripts, builds, tests and small tools next to Java code. For a large application most teams choose Java or Kotlin, because the compiler finds more mistakes and the tools know more about the code.

### Exercise

Write a class `Item` with `name`, `price` and `quantity`. Create an item with named values, and print `3 x pen = 7.50` for a pen that costs 2.50.

### Solution

```groovy
class Item {
    String name
    BigDecimal price
    int quantity
}

def item = new Item(name: 'pen', price: 2.50, quantity: 3)
println "$item.quantity x $item.name = ${item.price * item.quantity}"
```

Output:
```text
3 x pen = 7.50
```

`$item.name` works in a text for a simple path. A calculation needs `${ }`. The result keeps two decimals, because `BigDecimal` keeps the scale of `2.50`.

### Key points

- Groovy runs on the JVM and uses all Java libraries.
- `==` compares values, and `is` compares identity.
- Decimal literals are `BigDecimal`, and `/` does not cut the fraction.
- A field without a modifier is a property with a getter and a setter.
- `def` allows any type, and types on method borders help the reader.

### Questions

Question: In Groovy, 0.1 + 0.2 == 0.3 is true, but in Java it is false. Why?
Answer: Groovy reads decimal literals as BigDecimal, which stores them exactly in decimal. Java reads them as double, which has small binary rounding errors.

Question: What does == do in Groovy, and how do you test for the same object?
Answer: It compares values, using equals or compareTo, and it is safe when one side is null. Use a.is(b), or === in Groovy 3 and later, to ask whether both are one object.

Question: Is Groovy statically or dynamically typed?
Answer: Both are possible. By default types are checked and methods are chosen while the program runs. With @TypeChecked or @CompileStatic the compiler checks types as Java does.

Question: What happens to a Java file when you rename it to .groovy?
Answer: Most of it compiles, but some things change meaning: == compares values, 7 / 2 gives 3.5, decimal literals are BigDecimal, single quotes make a String, and overloaded methods are chosen from the real type at run time.

## Strings, numbers and patterns
Scripts spend most of their time on text: paths, versions, log lines. Groovy has several kinds of text literals, and it helps to know which one to choose.

| Literal | Replaces `$` values | Use |
|---|---|---|
| `'text'` | no | plain text |
| `"text $x"` | yes | text with values |
| `'''text'''`, `"""text $x"""` | no, yes | several lines |
| `/\d+ $x/` | yes | patterns, because `\` is a normal sign |

```groovy
def user = [name: 'Mina', tasks: 3]
println 'Hello $user.name'
println "Hello $user.name, ${user.tasks + 1} tasks"
println "Price: \$5"
def mail = """\
    Dear ${user.name},
    your order is ready.
    """.stripIndent()
print mail
```

Output:
```text
Hello $user.name
Hello Mina, 4 tasks
Price: $5
Dear Mina,
your order is ready.
```

`$user.name` works for a simple path, and `${ }` holds any expression. The backslash after `"""` hides the first line end. `stripIndent()` removes the spaces that all lines have in common.

### GString is not String

Text with values is not a normal `String` but a **GString**. It keeps its parts and becomes a `String` when needed. Mostly you do not notice. In two places it matters.

```groovy
def key = 'port'
def prices = [:]
prices["$key"] = 80
println prices.port
println prices.keySet().first().class.simpleName

def n = 1
def now = "n is $n"
def later = "n is ${-> n}"
n = 2
println now
println later
```

Output:
```text
80
String
n is 1
n is 2
```

`prices["$key"]` converts the key to a `String` for you. With `prices.put("$key", 80)` or with a literal such as `[("$key"): 80]`, the key stays a GString, and a later search with a `String` finds nothing. Call `toString()` in such cases. The second part shows the arrow form `${-> n}`, which is evaluated each time the text is needed.

### Useful methods

| Call | Result |
|---|---|
| `'a,b'.split(',')`, `'a b'.tokenize()` | an array, a list without empty parts |
| `'ab' * 3`, `'abc' - 'b'` | `'ababab'`, `'ac'` |
| `'hello'[0]`, `'hello'[-2..-1]` | `'h'`, `'lo'` |
| `'42'.toInteger()`, `'42'.isInteger()` | 42, true |
| `' x '.trim()`, `'x'.padLeft(3, '0')` | `'x'`, `'00x'` |
| `'one'.capitalize()`, `'abc'.reverse()` | `'One'`, `'cba'` |
| `text.readLines()`, `text.eachLine { }` | line by line |

Every method of the Java `String` class is there too.

### Numbers

```groovy
println 7 / 2
println 7.intdiv(2)
println 7 % 3
println 2 ** 10
println 10 / 3
println((10 / 3).setScale(2, java.math.RoundingMode.HALF_UP))
println 3.7.toInteger()
println String.format('%05d|%.1f', 42, 2.55d)
println 1_000_000 + 1L
```

Output:
```text
3.5
3
1
1024
3.3333333333
3.33
3
00042|2.6
1000001
```

A division that never ends is cut after ten decimals. Use `setScale` for money. The suffixes are `L` for long, `d` for double, `f` for float, `G` for BigInteger and BigDecimal. A sum of two `int` values can overflow, as in Java, so use `L` or `G` for large values.

### Patterns

Groovy has three operators for regular expressions. `~/.../` makes a pattern. `=~` makes a **matcher**, which searches in the text. `==~` is true only if the **whole** text fits.

```groovy
def line = '2026-03-14 ERROR disk full'
println line ==~ /\d{4}-.*/
println line ==~ /\d{4}/

def m = line =~ /(\S+) ([A-Z]+) (.+)/
if (m) {
    println m[0]
    def (all, day, level, text) = m[0]
    println "$level on $day"
}
println 'a1b22'.replaceAll(/\d+/) { "<$it>" }
println 'a1b22c3'.findAll(/\d+/)
```

Output:
```text
true
false
[2026-03-14 ERROR disk full, 2026-03-14, ERROR, disk full]
ERROR on 2026-03-14
a<1>b<22>
[1, 22, 3]
```

A matcher in an `if` is true when it finds something. `m[0]` is the first match: a list with the full text and then each group. Without a group, `m[0]` is only a text. If there is no match, `m[0]` throws an exception, so test first. `def (a, b) = list` gives each item its own name. `replaceAll` and `findAll` accept a pattern, and `replaceAll` can call a piece of code for each match.

### Exercise

Write a method `bump` that takes a version such as `1.4.9` and returns it with the last number raised by one: `1.4.10`. If the text does not have the form of three numbers, return `null`.

### Solution

```groovy
String bump(String version) {
    def m = version =~ /^(\d+)\.(\d+)\.(\d+)$/
    if (!m) return null
    "${m[0][1]}.${m[0][2]}.${m[0][3].toInteger() + 1}"
}

println bump('1.4.9')
println bump('1.4')
```

Output:
```text
1.4.10
null
```

The last expression is returned. The return type `String` turns the GString into a normal text, which is a good habit for methods that others call.

### Key points

- Single quotes are literal, and double quotes insert values.
- `"..."` with values is a GString, so call `toString()` before you use it as a map key.
- `/` gives a decimal result, and `intdiv` a whole number.
- `=~` searches, `==~` needs the whole text to fit.

### Questions

Question: What is a GString, and when does it cause a bug?
Answer: It is the object that Groovy makes for a double-quoted text with values in it. Its hash code differs from that of a String, so a map with a GString key does not find the entry when you search with a String. Convert it with toString().

Question: What is the difference between =~ and ==~?
Answer: =~ creates a matcher that finds the pattern anywhere in the text, and it counts as true if there is a match. ==~ returns a boolean and is true only if the whole text matches.

Question: What does 7 / 2 give in Groovy, and how do you get 3?
Answer: It gives 3.5 as a BigDecimal. Use 7.intdiv(2) for whole number division.

Question: Why use slashes around a pattern?
Answer: In a slashy string the backslash is a normal character, so you write \d and not \\d. Only a slash itself must be escaped.

## Truth, missing values and choices
Every script asks "is there something?". In Java that takes several tests: not null, not empty, not zero. Groovy accepts any value in a condition. This is called **Groovy truth**.

| Value | Counts as false when |
|---|---|
| `null` | always |
| a number | it is 0 |
| text | it is empty |
| list, map, array | it is empty |
| a matcher | it finds nothing |
| an iterator | it has no next element |

A class of your own can define a method `asBoolean()` to join in.

### Two operators for missing values

`a?.b` gives `null` instead of an error when `a` is `null`. `a ?: b` gives `a` if it counts as true, and otherwise `b`. It is called the **Elvis operator**.

```groovy
def settings = [name: '', owner: null, retries: 0]

println(settings.name ?: 'unnamed')
println(settings.owner?.email)
println(settings.retries ?: 3)
println(settings.retries != null ? settings.retries : 3)

def city
city ?= 'Pune'
println city
```

Output:
```text
unnamed
null
3
0
Pune
```

The trap is a value that is valid but counts as false. `retries ?: 3` turns a setting of 0 into 3. When zero or empty text is a real choice, compare with `null` yourself, as in the fourth line. `x ?= y` assigns only when `x` counts as false.

A chain needs the safe sign at each step that can be missing: `order?.customer?.address?.city`. If you need many of them in one line, ask why so much can be missing. Often it is better to stop early with a clear error.

### if and switch

`if`, `else` and the form `test ? a : b` work as in Java. `switch` can do more. Each `case` asks "does the value belong here?", and the case can be a value, a list, a range, a class, a pattern or a closure.

```groovy
String describe(value) {
    switch (value) {
        case null: return 'nothing'
        case 1..9: return 'one digit'
        case [10, 20, 30]: return 'round'
        case Number: return 'a number'
        case ~/\d+/: return 'digits in a text'
        case { it.toString().size() > 8 }: return 'long'
        default: return 'other'
    }
}

println([null, 7, 20, 99, '123', 'very long text', 'ab'].collect { describe(it) }
    .join(', '))
```

Output:
```text
nothing, one digit, round, a number, digits in a text, long, other
```

The first case that fits wins. Behind this is a method called `isCase`: `case x` calls `x.isCase(value)`. A list answers "do I contain it?", a class answers "is it one of mine?", a pattern answers "does the whole text match?". The operator `in` uses the same method, so `5 in 1..9` and `'a' in ['a', 'b']` work.

> As in Java, a case without `return` or `break` falls into the next one. From Groovy 4 on, `switch` can also be used as an expression with arrows: `def size = switch (n) { case 1..9 -> 'small'; default -> 'big' }`. Arrow cases do not fall through.

### Loops

```groovy
for (i in 1..3) print "$i "
println()
for (int i = 0; i < 6; i += 2) print "$i "
println()
def total = 0
for (n in [5, 8, -1, 4]) {
    if (n < 0) break
    total += n
}
println total
3.times { print "x$it " }
println()
1.step(10, 4) { print "$it " }
println()
```

Output:
```text
1 2 3 
0 2 4 
13
x0 x1 x2 
1 5 9 
```

`for (x in something)` works with lists, ranges, maps, texts and arrays. `1..3` is a **range** from 1 to 3, and `1..<3` leaves out the end. `times` and `step` take a block of code, in which `it` is the current number. The next chapter explains such blocks. `break` and `continue` work only in real loops, not inside those blocks.

### Exercise

Write `portOf(config)`. It takes a map or `null`. It returns the value of `port` if there is one, also when it is 0, and otherwise 8080.

### Solution

```groovy
int portOf(Map config) {
    def port = config?.port
    port != null ? port : 8080
}

println portOf([port: 0])
println portOf([:])
println portOf(null)
```

Output:
```text
0
8080
8080
```

`config?.port` is `null` for a missing map and for a missing key. `config?.port ?: 8080` would be shorter and wrong for port 0.

### Key points

- `null`, 0, empty text and empty collections count as false.
- `?.` stops at a missing object, and `?:` gives a default for false values.
- When 0 or empty text is valid, compare with `null`.
- `switch` accepts ranges, lists, classes, patterns and closures as cases.

### Questions

Question: A user sets retries to 0, but the script still tries three times because of retries ?: 3. What is wrong?
Answer: Zero counts as false in Groovy, so the operator uses the default. Compare with null instead, so only a missing setting gets the default.

Question: How does Groovy decide whether a case of a switch fits?
Answer: It calls isCase on the case value. For a class this is an instance test, for a list or range it is contains, for a pattern it is a full match, for a closure it is the result of calling it, and for other values it is equality.

Question: What does user?.address?.city return when address is null?
Answer: It returns null. Each ?. checks the object on its left and gives null instead of throwing a NullPointerException.

## Lists, maps and ranges
Groovy has literals for the two collections that you use all day. `[1, 2]` is a list (a Java `ArrayList`), and `[name: 'pen']` is a map (a `LinkedHashMap`, which keeps the order of its entries).

### Lists

```groovy
def names = ['Ravi', 'Asha']
names << 'Meera'
names.add('Omar')
println names[0] + ' ' + names[-1]
println names[1..2]
println names.size() + ' ' + names[9]
println names + ['Lena'] - 'Ravi'
names[5] = 'Zoe'
println names
```

Output:
```text
Ravi Omar
[Asha, Meera]
4 null
[Asha, Meera, Omar, Lena]
[Ravi, Asha, Meera, Omar, null, Zoe]
```

`<<` adds to the list itself. `+` and `-` make a **new** list. A negative index counts from the end. Reading behind the end gives `null` and no exception, and writing there fills the gap with `null`. That is friendly in a script and hides mistakes in larger code.

| Call | Result |
|---|---|
| `list.first()`, `list.last()` | the ends, with an error if the list is empty |
| `list.take(2)`, `list.drop(2)` | the first two, all but the first two |
| `list.sort()`, `list.toSorted()` | sorts the list itself, returns a sorted copy |
| `list.unique()`, `list.toUnique()` | the same pair for removing repeats |
| `list.reverse()`, `list.flatten()` | new lists |
| `list.contains(x)`, `x in list` | true or false |
| `list*.name` | the property of each item |

> `sort()` and `unique()` change the list that you call them on. If it belongs to somebody else, use `toSorted()` and `toUnique()`.

An empty list is `[]`, an empty map is `[:]`. For other types write `[1, 2] as Set` or `[1, 2] as int[]`.

### Maps

```groovy
def ports = [web: 443, api: 8080]
ports.log = 9000
ports['mail-in'] = 25
def key = 'db'
ports[(key)] = 5432

println ports.web
println ports.get('ftp', 21)
println ports.containsKey('ftp')
ports.each { name, port -> print "$name=$port " }
println()
println ports.findAll { it.value > 5000 }
```

Output:
```text
443
21
true
web=443 api=8080 log=9000 mail-in=25 db=5432 ftp=21 
[api:8080, log:9000, db:5432]
```

Look at two surprises. In a map **literal**, `[key: 5]` uses the text `key`, not the variable. Write `[(key): 5]` for the variable. And `get('ftp', 21)` does not only return the default, it also **stores** it. Use Java's `getOrDefault` when the map must not change.

`map.name` reads the entry with the key `name`. So `map.size` looks for an entry called `size`, and you need `map.size()` for the number of entries. `map.class` is also an entry. Write `map.getClass()`.

`withDefault` makes a map that creates missing values, which is handy for grouping:

```groovy
def byCity = [:].withDefault { [] }
[['Pune', 30], ['Oslo', 20], ['Pune', 5]].each { city, amount ->
    byCity[city] << amount
}
println byCity
```

Output:
```text
[Pune:[30, 5], Oslo:[20]]
```

### Ranges

```groovy
println((1..5).toList())
println((1..<5).size())
println(('a'..'e').join(''))
println((10..1).step(3))
println((1..10).contains(7))
```

Output:
```text
[1, 2, 3, 4, 5]
4
abcde
[10, 7, 4, 1]
true
```

A range is a list that does not store its items. The extra round brackets after `println` are needed, because Groovy would read `println (1..5).toList()` as `println(1..5)` and then call `toList()` on the result.

### Spread

The star takes a list apart. `*.` calls something on every item, `[*a, *b]` joins lists, and `method(*args)` passes the items as separate arguments. For maps, the spread is `*:`.

```groovy
def people = [[name: 'Mina', age: 31], [name: 'Omar', age: 25]]
println people*.name
println people.name

def base = [port: 80, tls: false]
println([*: base, tls: true])
def add = { a, b -> a + b }
println add(*[3, 4])
```

Output:
```text
[Mina, Omar]
[Mina, Omar]
[port:80, tls:true]
7
```

The later key wins, so `[*: defaults, *: given]` merges settings. `people.name` works without the star for a list, but the star shows the reader what happens.

### Exercise

Two lists hold the servers of yesterday and today: `['web', 'api', 'log']` and `['api', 'web', 'db']`. Print which are new, which are gone and which stayed, each list sorted.

### Solution

```groovy
def before = ['web', 'api', 'log']
def after = ['api', 'web', 'db']
println "new: ${(after - before).sort()}"
println "gone: ${(before - after).sort()}"
println "stayed: ${before.intersect(after).sort()}"
```

Output:
```text
new: [db]
gone: [log]
stayed: [api, web]
```

`sort()` changes only the new list that `-` made, so the originals are safe.

### Key points

- `<<` changes a list, and `+` and `-` return new ones.
- Reading outside a list gives `null`, not an error.
- `[(key): x]` uses a variable as key, and `[key: x]` uses the word.
- `map.get(k, default)` stores the default.
- `*.` works on each item, and `*:` merges maps.

### Questions

Question: What is the difference between [key: 1] and [(key): 1]?
Answer: The first has the text "key" as its key. The brackets in the second tell Groovy to use the value of the variable key.

Question: Why does map.class return null and not the class?
Answer: A dot on a map reads an entry, so Groovy looks for the key "class". Use map.getClass().

Question: Which list methods change the original?
Answer: <<, add, remove, sort, unique and assignment by index change it. +, -, collect, findAll, take, reverse, toSorted and toUnique return a new list.

Question: What does people*.name do when an item is null?
Answer: The star with a dot is safe for null items, so the result has null at that place. people.collect { it.name } would throw a NullPointerException.
