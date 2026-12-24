---
title: Going further
level: intermediate
---

## Sealed types and when
A sealed interface or class has a fixed set of direct subtypes that the compiler knows. This suits a result that can be one of a few things, each with its own data. When you use `when` as an expression on a sealed type, the compiler checks that every case is covered. After the `is` check it also treats the value as that subtype. Leave out the `else` branch on purpose. If someone adds a new subtype later, the code then fails to compile until you handle it. With an `else`, the new case would slip through in silence.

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

### Key points

- Without else, the compiler checks that every subtype is handled and reports an error when a new one is added.

### Questions

Question: Why should you avoid an else branch in a when over a sealed type?
Answer: Without else, the compiler checks that every subtype is handled and reports an error when a new one is added. An else would accept the new case without telling you.

## Extension functions are chosen early
An extension function lets you call your own function as if it belonged to a class, even a class you cannot edit. It is only a neat way to write a normal function whose first argument is the object. It does not change the class and cannot see its private parts. The compiler picks the function from the declared type of the variable, not from the real object at run time, so extensions cannot be overridden like methods. If the class already has a member with the same name and parameters, the member wins. Use extensions for small helpers and members for behavior that subclasses must change.

```kotlin
open class Shape
class Circle : Shape()

fun Shape.label() = "shape"
fun Circle.label() = "circle"

fun String.initials() = split(" ").map { it.first() }.joinToString("")

fun main() {
    val shape: Shape = Circle()
    println(shape.label())
    println(Circle().label())
    println("Asha Rao".initials())
}
```

Output:
```text
shape
circle
AR
```

### Key points

- The one written for Shape.

### Questions

Question: A variable of type Shape holds a Circle. Which extension function runs, and why?
Answer: The one written for Shape. Extensions are chosen by the compiler from the declared type, unlike member methods, which are chosen from the real object while the program runs.

## Collections and sequences
Functions such as `map` and `filter` on a list run at once, and each one builds a new list. A chain of three steps over a big list makes two lists that you throw away. `asSequence()` makes the chain lazy. Items pass through all steps one at a time, and work stops as soon as the result is known. Nothing happens until a final call such as `first`, `sum` or `toList`. Sequences help with large inputs, long chains and early stops. For a short list, the normal functions are often faster because a sequence adds some cost for each item. Measure when it matters.

```kotlin
fun main() {
    var eager = 0
    val a = (1..100).map { eager++; it * it }.first { it > 50 }

    var lazy = 0
    val b = (1..100).asSequence().map { lazy++; it * it }.first { it > 50 }

    println("$a after $eager steps")
    println("$b after $lazy steps")
}
```

Output:
```text
64 after 100 steps
64 after 8 steps
```

### Key points

- When the input is large, the chain has several steps or you can stop early, because items go through one at a time and no lists are built in between.

### Questions

Question: When does turning a list into a sequence save work?
Answer: When the input is large, the chain has several steps or you can stop early, because items go through one at a time and no lists are built in between. For small lists the extra cost per item can make it slower.
