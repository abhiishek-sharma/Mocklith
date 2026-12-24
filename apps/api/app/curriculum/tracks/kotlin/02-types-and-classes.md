---
title: Null safety and classes
level: basic
---

## Null safety in the type
Many languages have a value that means "nothing here", and using it by mistake is one of the most common causes of crashes. In Kotlin, `null` is that value, and the **type** says whether it is allowed. The compiler then finds most mistakes before the program runs.

### Two versions of each type

A `String` always holds text. A `String?` holds text or `null`. The question mark works with every type: `Int?`, `List<String>?`, and so on. You cannot use a `String?` as if it were a `String`.

```kotlin
fun greet(name: String?): String {
    if (name == null) return "Hello, guest"
    return "Hello, ${name.uppercase()}"
}

fun main() {
    println(greet("Asha"))
    println(greet(null))
}
```

Output:
```text
Hello, ASHA
Hello, guest
```

Without the first line of `greet`, `name.uppercase()` would be a compile error. After the check, the compiler knows that `name` is not null and treats it as a `String`. This is called a **smart cast**. The same happens inside `if (name != null) { ... }`.

### Short ways to handle null

| Operator | Name | Meaning |
|---|---|---|
| `a?.b` | safe call | use `b` if `a` is not null, else the result is null |
| `a ?: b` | Elvis operator | `a` if it is not null, else `b` |
| `a!!` | not-null assertion | `a`, or a `NullPointerException` if it is null |
| `a as? T` | safe cast | `a` as type `T`, or null if it has another type |

```kotlin
fun cityLength(cities: Map<String, String>, name: String): Int =
    cities[name]?.trim()?.length ?: 0

fun parseAge(text: String?): Int {
    val number = text?.toIntOrNull() ?: return -1
    return number
}

fun main() {
    val cities = mapOf("Asha" to " Pune ")
    println(cityLength(cities, "Asha"))
    println(cityLength(cities, "Ben"))
    println(parseAge("31") + parseAge("old"))
}
```

Output:
```text
4
0
30
```

Reading a map gives a nullable result, because the key may be missing. The chain of safe calls stops at the first null. The Elvis operator then gives the fallback. On its right side you may also write `return` or `throw`. Both have the type `Nothing` from the last chapter, so the result on the left is known to be not null. This is the usual way to leave a function early when something is missing.

To run a block only for a value that is there, use `let`: `user?.let { send(it) }`. The value is called `it` inside the block. A list has helpers too. `filterNotNull()` removes the nulls and changes the type, and `mapNotNull` transforms and removes in one step.

### When a smart cast does not work

A smart cast needs a value that cannot change between the check and the use. A local `val` is fine. A property declared with `var` is not, because another thread could set it to null in between. Copy it into a local value first.

```kotlin
class Session {
    var user: String? = null

    fun show() {
        val current = user
        if (current != null) {
            println(current.length)
        }
    }
}
```

### Where a null pointer exception still comes from

- `!!` on a null value. Each `!!` is a promise that you make to the compiler. Keep them rare, and prefer `requireNotNull(x) { "message" }`, which explains itself.
- Values from **Java** code. The Kotlin compiler cannot know whether a Java method returns null, unless the Java code has annotations for it. Such a type is called a **platform type**. Give the value a Kotlin type at once: `val name: String? = person.getName()`.
- Generic types. A `T` without a bound can be nullable. Write `T : Any` to forbid it.

### lateinit

Sometimes a value cannot be set in the constructor, for example because a framework sets it later. Making it nullable would force a check at each use. `lateinit var repo: Repository` promises that it will be set before the first use. If you break the promise, you get an `UninitializedPropertyAccessException`, whose message names the property. `lateinit` works only with `var` and not with types such as `Int`.

> Design so that null appears in few places. Turn missing data into a default or an error at the border of your program, and use plain types inside.

### Exercise

Write `fun domain(email: String?): String`. It returns the part after `@` in lower case. For `null`, for a text without `@`, and for an empty part it returns `unknown`. `domain("ann@EXAMPLE.com")` gives `example.com`.

### Solution

```kotlin
fun domain(email: String?): String =
    email?.substringAfter('@', "")
        ?.lowercase()
        ?.takeIf { it.isNotEmpty() }
        ?: "unknown"

fun main() {
    println(domain("ann@EXAMPLE.com"))
    println(domain("ann"))
    println(domain(null))
}
```

Output:
```text
example.com
unknown
unknown
```

`substringAfter` takes a second argument for the case that `@` is missing. `takeIf` returns the value if the condition holds and null if not, so all bad cases end at the Elvis operator.

### Key points

- `String` never holds null, and `String?` may.
- `?.` stops at null, and `?:` gives a fallback, a return or a throw.
- After a check, the compiler smart casts local values, but not a `var` property.
- `!!`, Java code and a broken `lateinit` promise can still crash.

### Questions

Question: Kotlin tracks null in its types. How can a null pointer exception still happen?
Answer: The operator !! throws one when the value is null. A null can also come from Java code, because the compiler cannot check Java values that are not annotated. Reading a lateinit property too early throws a similar exception of its own.

Question: Why does the compiler refuse a smart cast on a mutable property?
Answer: Another function or thread could change the property between the check and the use, so the check proves nothing. Copy the property into a local val, check that, and use it.

Question: What does the Elvis operator allow on its right side?
Answer: Any expression that gives a fallback value, and also return or throw. Those never produce a value, so after the line the result on the left is known to be not null.

Question: When would you choose lateinit and when a nullable type?
Answer: Choose lateinit when the value is always set before use, only not in the constructor, such as an object from a dependency injection framework or a test setup. Choose a nullable type when the value can really be missing, because then the compiler makes you handle that case.

## Classes, properties and constructors
A **class** is a plan for objects. It joins data with the functions that work on it. A function in a class is called a **method** or member function, and a piece of data is a **property**.

### A class in one line

```kotlin
class Account(val owner: String, var balance: Int = 0)

fun main() {
    val account = Account("Asha", 50)
    account.balance += 25
    println("${account.owner} has ${account.balance}")
}
```

Output:
```text
Asha has 75
```

The brackets after the name are the **primary constructor**. A parameter with `val` or `var` becomes a property. A parameter without them is only available while the object is being built. There is no `new`; you call the class like a function.

A property is more than a field. When you read `account.balance`, a **getter** runs, and when you assign, a **setter** runs. Usually both are generated and do the obvious thing, but you can write them yourself.

### Rules that protect the data

Here anyone can set the balance to a negative number. A better class protects its own rules.

```kotlin
class Wallet(val owner: String, start: Int) {
    var balance: Int = start
        private set

    val isEmpty: Boolean
        get() = balance == 0

    init {
        require(start >= 0) { "start must not be negative" }
    }

    fun pay(amount: Int): Boolean {
        if (amount <= 0 || amount > balance) return false
        balance -= amount
        return true
    }
}

fun main() {
    val wallet = Wallet("Ben", 30)
    println(wallet.pay(50))
    println(wallet.pay(30))
    println(wallet.isEmpty)
}
```

Output:
```text
false
true
true
```

- `start` has no `val`, so it is a plain parameter that is used once.
- `private set` lets everyone read `balance`, but only the class can change it.
- `isEmpty` has a getter and stores nothing. It is worked out each time.
- The `init` block runs while the object is built. `require` throws an `IllegalArgumentException` if its condition is false.

Property values and `init` blocks run in the order in which they stand in the class, from top to bottom. An `init` block cannot use a property that is declared below it.

### Your own setter

In a setter, the word `field` means the stored value, called the **backing field**.

```kotlin
class Thermostat {
    var target: Int = 20
        set(value) {
            field = value.coerceIn(5, 30)
        }
}

fun main() {
    val thermostat = Thermostat()
    thermostat.target = 80
    println(thermostat.target)
}
```

Output:
```text
30
```

If you wrote `target = value` inside the setter, the setter would call itself without end. `field` avoids that.

### Who may use what

| Word | In a class | At the top of a file |
|---|---|---|
| `public` | everywhere, the default | everywhere |
| `private` | only in this class | only in this file |
| `protected` | this class and its subclasses | not allowed |
| `internal` | everywhere in the same module | everywhere in the same module |

A **module** is a set of files compiled together, such as one Gradle module. Java has no exact match for `internal`. Start with `private` and open things up when someone needs them.

### More than one way to build an object

Default values usually make one constructor enough. A **secondary constructor** exists for special cases, mostly for Java frameworks. It is written with `constructor(...)` in the body and must call the primary one with `: this(...)`.

If building an object can fail or needs a name, a factory function is clearer than a second constructor. Later in this chapter you see how a companion object holds it.

### Values that are expensive to make

`val report by lazy { build() }` does not run the block until the first read, and then it keeps the result. A lesson on delegation explains how it works.

### Nested classes

A class inside another class is by default independent of the outer object. This is a **nested class**. If you mark it `inner`, each object holds a reference to its outer object and can use it as `this@Outer`. The default avoids a memory leak that is common in Java, where an inner object keeps a large outer object alive.

### Exercise

Write a class `Rectangle` with `width` and `height`. Both must be positive. It has a property `area` that is worked out on each read, and a method `scale(factor: Int)` that returns a new `Rectangle`. Print the area of a 2 by 3 rectangle after scaling it by 2. The result is 24.

### Solution

```kotlin
class Rectangle(val width: Int, val height: Int) {
    init {
        require(width > 0 && height > 0) { "sides must be positive" }
    }

    val area: Int get() = width * height

    fun scale(factor: Int) = Rectangle(width * factor, height * factor)
}

fun main() {
    println(Rectangle(2, 3).scale(2).area)
}
```

Output:
```text
24
```

Because the properties are `val`, `scale` cannot change the object. It returns a new one, and the caller's rectangle stays as it was.

### Key points

- `val` or `var` in the primary constructor makes a property, and a plain parameter does not.
- Properties always go through getters and setters, and `field` is the stored value.
- `private set` gives read access to all and write access to the class only.
- Initializers and `init` blocks run from top to bottom.
- Nested classes hold no reference to the outer object unless they are `inner`.

### Questions

Question: What is the difference between a constructor parameter with val and one without?
Answer: With val, it becomes a property that you can read on the object later. Without it, the parameter is only available in initializers and init blocks while the object is built.

Question: What does field mean in a setter?
Answer: It is the backing field, the place where the value of the property is stored. Assigning to the property name inside its own setter would call the setter again without end, so you assign to field.

Question: How does a property with only a getter differ from a stored one?
Answer: It has no backing field and takes no memory. The getter runs at each read, so the result always fits the present state. If the work is slow, store the value or use lazy.

Question: What does internal mean?
Answer: The declaration is visible everywhere in the same module, which is a set of files compiled together, and hidden from other modules. It lets a library share helpers between its files without offering them to users.

## Inheritance, interfaces and composition
Often several kinds of objects should be used in the same way. An order total should not care whether a discount is a percentage or a fixed amount. **Interfaces** and **inheritance** make this possible.

### Interfaces

An interface lists what an object can do. A class that has the interface must provide it.

```kotlin
interface Discount {
    val name: String
    fun apply(price: Int): Int
    fun describe(price: Int) = "$name: ${apply(price)}"
}

class Percent(private val percent: Int) : Discount {
    override val name = "$percent% off"
    override fun apply(price: Int) = price * (100 - percent) / 100
}

class Fixed(private val amount: Int) : Discount {
    override val name = "$amount less"
    override fun apply(price: Int) = maxOf(0, price - amount)
}

fun main() {
    val discounts: List<Discount> = listOf(Percent(10), Fixed(30))
    for (discount in discounts) println(discount.describe(200))
}
```

Output:
```text
10% off: 180
30 less: 170
```

The list knows only the type `Discount`. While the program runs, each object uses its own `apply`. This is called **polymorphism**. `describe` has a body in the interface, so classes get it for free and may override it. An interface can declare properties, but it cannot store a value. `override` is required in Kotlin, so a spelling mistake cannot create a new method in silence.

A class may have many interfaces. If two of them bring the same method with a body, the class must override it and can choose with `super<First>.method()`.

### Classes are closed by default

A class can take over the code of another class. The class it takes from must allow this with `open`, and each method that may change must be `open` too. An **abstract** class cannot be created by itself and can leave methods without a body.

```kotlin
abstract class Report(private val title: String) {
    abstract fun rows(): List<String>

    open fun footer() = "end"

    fun print() {
        println("== $title ==")
        rows().forEach { println(it) }
        println(footer())
    }
}

class StockReport(private val items: Map<String, Int>) : Report("Stock") {
    override fun rows() = items.map { (name, count) -> "$name $count" }
    override fun footer() = super.footer() + " of ${items.size} rows"
}

fun main() {
    StockReport(mapOf("tea" to 4, "rice" to 9)).print()
}
```

Output:
```text
== Stock ==
tea 4
rice 9
end of 2 rows
```

`: Report("Stock")` calls the constructor of the parent. A class has at most one parent class. `super.footer()` runs the parent's version. Every class has `Any` at the top, which brings `equals`, `hashCode` and `toString`.

Why closed by default? A subclass depends on details of its parent. If the author did not plan for subclasses, a later change in the parent can break them. `open` is a promise that this was planned.

| Question | Interface | Abstract class |
|---|---|---|
| Stored state | no | yes |
| Constructor | no | yes |
| How many per class | many | one |
| Good for | a role that many classes can play | shared code and data of close relatives |

### A trap with the order of construction

The parent is built before the child. If the constructor of the parent calls an `open` method, the child's version runs before the child's properties have values.

```kotlin
open class Base {
    init { describe() }
    open fun describe() = println("base")
}

class Child : Base() {
    private val label = "child"
    override fun describe() = println("label is $label")
}

fun main() {
    Child()
}
```

Output:
```text
label is null
```

`label` has the type `String`, yet it prints null, because it was not set yet. Never call an open method from a constructor. The editor warns about it.

### Prefer composition

Inheritance is a strong tie. Often it is better to give an object the parts that it needs. A `Checkout(private val discount: Discount)` can work with any discount, you can change it while the program runs, and a test can pass a simple one. Use inheritance when the child really is a special kind of the parent and can replace it everywhere. Use **composition**, which means holding other objects, for everything else.

### Exercise

Write an interface `Notifier` with `fun send(message: String): String`. Write `EmailNotifier` with an address, and `Repeating`, which holds another `Notifier` and a number, and joins the results of that many sends with ` | `. `Repeating(EmailNotifier("a@example.com"), 2).send("hi")` returns `a@example.com: hi | a@example.com: hi`.

### Solution

```kotlin
interface Notifier {
    fun send(message: String): String
}

class EmailNotifier(private val address: String) : Notifier {
    override fun send(message: String) = "$address: $message"
}

class Repeating(
    private val inner: Notifier,
    private val times: Int,
) : Notifier {
    override fun send(message: String) =
        List(times) { inner.send(message) }.joinToString(" | ")
}

fun main() {
    println(Repeating(EmailNotifier("a@example.com"), 2).send("hi"))
}
```

Output:
```text
a@example.com: hi | a@example.com: hi
```

`Repeating` works with every notifier, also with ones written later. An object that wraps another one with the same interface is called a decorator.

### Key points

- Classes and methods are final unless they are marked `open` or `abstract`.
- An interface can have methods with bodies but no stored state, and a class can have many.
- The method that runs depends on the real object, not on the type of the variable.
- Do not call open methods in a constructor, because the child is not ready.
- Prefer composition, and use inheritance for real "is a" relations.

### Questions

Question: Why are Kotlin classes final by default?
Answer: A subclass depends on inner details of its parent, and a parent that was not designed for it can break its children with a harmless looking change. With open, the author states that a class was planned for inheritance.

Question: When do you pick an abstract class over an interface?
Answer: When close relatives share stored state or a constructor, or when you want to control how steps are run. An interface is better for a role, because a class can have several of them, and it can also bring methods with bodies.

Question: A property of a subclass is null inside an overridden method, though its type does not allow null. How can that happen?
Answer: The constructor of the parent called the open method. The parent is built first, so the properties of the child have not been set yet. Do not call open methods during construction.

Question: What does composition over inheritance mean in practice?
Answer: A class holds other objects behind interfaces and passes work to them, where it could have taken over their code. Parts can then be replaced, combined and tested alone, and a change in one class does not reach into another.

## Data classes, value classes and equality
Much code only carries data: an order, a point, a user. Such objects need to be compared, printed and copied. Kotlin writes this code for you.

### Two kinds of equality

`==` asks whether two objects are equal. It calls their `equals` method, and it is safe with null. `===` asks whether both names point at one and the same object. A normal class inherits `equals` from `Any`, which only checks for the same object.

```kotlin
class PlainPoint(val x: Int, val y: Int)
data class Point(val x: Int, val y: Int)

fun main() {
    println(PlainPoint(1, 2) == PlainPoint(1, 2))
    println(Point(1, 2) == Point(1, 2))
    println(Point(1, 2) === Point(1, 2))
    println(Point(1, 2))
    println(setOf(Point(1, 2), Point(1, 2)).size)
}
```

Output:
```text
false
true
false
Point(x=1, y=2)
1
```

### What a data class gets

For the properties in the primary constructor, the compiler writes:

- `equals` and `hashCode`, so that objects with the same content are equal and work as keys in maps and sets
- `toString`, as in `Point(x=1, y=2)`
- `copy`, which makes a new object with some values changed
- `component1`, `component2` and so on, which let you take the object apart

```kotlin
data class Order(val id: Int, val city: String, val paid: Boolean) {
    var note: String = ""
}

fun main() {
    val first = Order(1, "Pune", false)
    val later = first.copy(paid = true)
    println(first)
    println(later)

    val (id, city) = later
    println("$id goes to $city")

    val same = first.copy()
    same.note = "call first"
    println(first == same)
}
```

Output:
```text
Order(id=1, city=Pune, paid=false)
Order(id=1, city=Pune, paid=true)
1 goes to Pune
true
```

`copy` makes it easy to keep all properties `val`. You do not change an order, you make a new one. The old object stays valid for everyone who still holds it.

### Traps

- **Properties in the body do not count.** `note` is not in the constructor, so `==` ignores it, as the last line shows.
- **`copy` is shallow.** A list inside is shared by both objects. If it is mutable, a change through one is seen through the other. Use read-only lists.
- **Taking apart goes by position.** `val (city, id) = order` compiles and gives wrong names. Use it for small classes with an obvious order.
- **Arrays compare by identity.** A data class with an `Array` property is not equal to another with the same content. Use a `List`.
- **Mutable keys get lost.** If a `var` that counts for `hashCode` changes while the object is a key in a `HashMap`, the map looks in the wrong place.
- **Secrets are printed.** `toString` shows every property, so a password in a data class can land in a log.

A data class cannot be open, abstract or inner, and its constructor needs at least one parameter, each with `val` or `var`.

### Writing equals yourself

Sometimes two objects are equal when only an id matches. If you override `equals`, also override `hashCode`. Equal objects must have the same hash code, because a hash map first uses the hash to find the place and then `equals` to compare.

```kotlin
class User(val id: Int, val name: String) {
    override fun equals(other: Any?) = other is User && other.id == id
    override fun hashCode() = id
}
```

After `other is User`, the compiler smart casts `other`, so `other.id` is allowed.

### Value classes

A function `fun move(userId: Long, orderId: Long)` accepts the ids in the wrong order. A **value class** wraps one value in a type of its own.

```kotlin
@JvmInline
value class UserId(val value: Long)

@JvmInline
value class OrderId(val value: Long) {
    init { require(value > 0) { "order id must be positive" } }
}

fun move(user: UserId, order: OrderId) =
    "order ${order.value} to user ${user.value}"

fun main() {
    println(move(UserId(7), OrderId(31)))
}
```

Output:
```text
order 31 to user 7
```

Mixing up the two no longer compiles. In most places the compiler uses the plain `Long`, so no extra object is made. It does make an object when the value is used as another type, for example as `UserId?` with a primitive inside, as `Any`, or in a list. A **type alias**, `typealias UserId = Long`, only gives a second name to a type. It does not stop you from mixing values up.

### Exercise

Make a data class `Task` with `title`, `done` (default false) and `tags` (a list, default empty). Write `fun finish(task: Task): Task` that returns a finished copy with the extra tag `closed`. Print the old and the new task for the title `Pay rent`.

### Solution

```kotlin
data class Task(
    val title: String,
    val done: Boolean = false,
    val tags: List<String> = emptyList(),
)

fun finish(task: Task) = task.copy(done = true, tags = task.tags + "closed")

fun main() {
    val task = Task("Pay rent")
    println(finish(task))
    println(task)
}
```

Output:
```text
Task(title=Pay rent, done=true, tags=[closed])
Task(title=Pay rent, done=false, tags=[])
```

`task.tags + "closed"` builds a new list, so the first task is not touched.

### Key points

- `==` calls `equals`, and `===` compares identity.
- A data class generates its functions only from the properties in the primary constructor.
- `copy` is shallow and shares what is inside.
- Override `equals` and `hashCode` together.
- A value class gives a single value its own type, usually without an extra object.

### Questions

Question: Two data class objects have different notes but are equal. What explains this?
Answer: The generated equals uses only the properties in the primary constructor. If note is declared in the class body, it is ignored, so objects that differ only there are equal.

Question: What is the difference between == and === in Kotlin?
Answer: == compares content by calling equals, and it handles null on either side. === is true only if both sides are the same object. In Java, == on objects does what === does in Kotlin.

Question: What goes wrong if you override equals but not hashCode?
Answer: Two equal objects can have different hash codes. A HashMap or HashSet then looks in different places for them, so it can miss an entry that exists or keep duplicates.

Question: When does a value class help, and what does it cost?
Answer: It stops you from mixing up values of the same basic type, such as two kinds of ids, and it can check its value. Usually it costs nothing, because the compiler uses the inner value. An object is created when it is used as a generic type, an interface or Any.

## Enums, sealed types and objects
Many values can only be one of a few things. An order is new, paid or sent. A request is loading, finished or failed. If the compiler knows all the cases, it can tell you when you forget one.

### Enums

An `enum class` is a fixed list of named objects. Each may carry data and functions.

```kotlin
enum class Status(val label: String) {
    NEW("New"), PAID("Paid"), SENT("On its way");

    fun next(): Status? = entries.getOrNull(ordinal + 1)
}

fun main() {
    println(Status.NEW.next()?.label)
    println(Status.SENT.next())
    println(Status.valueOf("PAID").ordinal)
    println(Status.entries.map { it.name })
}
```

Output:
```text
Paid
null
1
[NEW, PAID, SENT]
```

`entries` lists all values, `name` is the name in the code, and `ordinal` is the position. `valueOf` throws an exception for an unknown name. Do not store `ordinal` in a database. When someone adds a value in the middle, all old numbers mean something else. Store the name.

### Sealed types

All values of an enum have the same properties. When each case needs different data, use a **sealed** interface or class. Its direct subtypes must be in the same package and module, so the compiler knows the full list.

```kotlin
sealed interface Payment
data class Paid(val amount: Int) : Payment
data class Failed(val reason: String) : Payment
data object Pending : Payment

fun describe(payment: Payment): String = when (payment) {
    is Paid -> "paid ${payment.amount}"
    is Failed -> "failed: ${payment.reason}"
    Pending -> "still waiting"
}

fun main() {
    println(describe(Paid(40)))
    println(describe(Failed("card expired")))
    println(describe(Pending))
}
```

Output:
```text
paid 40
failed: card expired
still waiting
```

`is` tests the type. After it, the compiler smart casts the value, so `payment.amount` works. There is no `else`, and that is on purpose. If someone adds `Refunded`, this `when` no longer compiles until the new case is handled. With an `else`, the new case would slip through in silence.

This way of modelling also makes wrong states impossible. Compare it with one class that has `amount: Int?`, `reason: String?` and `waiting: Boolean`. That class allows a payment that is waiting and failed at once.

A case may need an extra condition. Since Kotlin 2.2, you can add a guard: `is Paid if payment.amount > 100 -> ...`. In older versions, use an `if` inside the branch.

| Question | Enum | Sealed type |
|---|---|---|
| Cases | single objects | classes and objects |
| Data | the same properties for all | different for each case |
| List of all cases | `entries` | no built-in list |
| Good for | fixed labels and options | results, states, messages |

### object: exactly one

`object` declares a class and its only instance together. It is created when it is first used, and on the JVM this is safe with several threads. `data object` also gives it a readable `toString`.

```kotlin
object Counter {
    private var value = 0
    fun next(): Int = ++value
}

fun main() {
    Counter.next()
    println(Counter.next())
}
```

Output:
```text
2
```

Such a **singleton** is easy to reach from everywhere, and that is also its problem. Shared data that changes makes tests depend on each other. Use objects for things without changing state, and pass other services in through constructors.

An **anonymous object** implements an interface on the spot: `object : Discount { ... }`. It can see the variables around it.

### Companion objects

Kotlin has no `static`. Functions that need no object can stand at the top of a file. If they belong closely to a class, put them in its **companion object**. They are called through the class name, and they may use private members.

```kotlin
class Color private constructor(val code: String) {
    companion object {
        const val LENGTH = 7

        fun parse(text: String): Color? {
            val ok = text.length == LENGTH && text.startsWith("#")
            return if (ok) Color(text.lowercase()) else null
        }
    }
}

fun main() {
    println(Color.parse("#FF8800")?.code)
    println(Color.parse("orange")?.code)
}
```

Output:
```text
#ff8800
null
```

The constructor is private, so `parse` is the only way to get a `Color`, and every color in the program is valid. A companion is a real object. It can have a name and implement an interface.

### Exercise

Model the result of a search as a sealed interface `SearchResult` with `Found` (a list of names), `Empty` and `Offline` (seconds until a retry). Write `fun message(result: SearchResult): String` without `else`. Print the messages for all three.

### Solution

```kotlin
sealed interface SearchResult {
    data class Found(val names: List<String>) : SearchResult
    data object Empty : SearchResult
    data class Offline(val retryIn: Int) : SearchResult
}

fun message(result: SearchResult) = when (result) {
    is SearchResult.Found -> "${result.names.size} found"
    SearchResult.Empty -> "nothing found"
    is SearchResult.Offline -> "try again in ${result.retryIn} s"
}

fun main() {
    println(message(SearchResult.Found(listOf("tea", "teapot"))))
    println(message(SearchResult.Empty))
    println(message(SearchResult.Offline(5)))
}
```

Output:
```text
2 found
nothing found
try again in 5 s
```

The cases are nested in the interface, so their short names cannot clash with other types.

### Key points

- An enum is a fixed list of objects that all have the same properties.
- A sealed type has a known list of subtypes, each with its own data.
- A `when` without `else` over a sealed type fails to compile when a case is missing.
- `object` is a singleton, created on first use.
- A companion object holds factories and constants of a class.

### Questions

Question: Why should you avoid an else branch in a when over a sealed type?
Answer: Without else, the compiler checks that every subtype is handled and reports an error when a new one is added. An else would accept the new case without telling you.

Question: When is an enum enough, and when do you need a sealed type?
Answer: An enum fits when the cases are plain labels with the same properties, such as sort orders. A sealed type fits when cases carry different data, such as a result with a value or an error with a reason.

Question: Why is it risky to save the ordinal of an enum?
Answer: The ordinal is only the position in the source. Adding or moving a value changes the numbers, so old saved data is read as the wrong value. Save the name or an explicit code.

Question: What replaces static members in Kotlin?
Answer: Top-level functions and properties for general helpers, and a companion object for things that belong to a class, such as factories and constants. For real static methods that Java can call directly, add the annotation JvmStatic.
