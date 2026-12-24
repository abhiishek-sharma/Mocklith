---
title: The basics
level: basic
---

## Fixed and changing variables
`val` names a value that you cannot assign again, and `var` names one that you can. Use `val` by default, because a reader then knows the name always means the same thing. The type is usually worked out for you, so `val count = 3` is an `Int`. The trap is thinking that `val` makes the object itself fixed. It fixes only the name. A mutable list in a `val` can still get new items. The type `List` offers no way to add items, but it can be a view of a list that someone else changes. Call `toList()` when you need your own copy.

```kotlin
fun main() {
    val tags = mutableListOf("new")
    val view: List<String> = tags
    val copy = tags.toList()

    tags.add("sale")
    println(view)
    println(copy)
}
```

Output:
```text
[new, sale]
[new]
```

### Key points

- A val stops you from assigning another object to the name, but it does not freeze the object.

### Questions

Question: A list is stored in a val, yet its content changes. How is that possible?
Answer: A val stops you from assigning another object to the name, but it does not freeze the object. If the list is mutable, any code that holds it can add or remove items.

## Null safety in the type
In Kotlin the type says whether a value can be `null`. A `String` always holds text, and a `String?` may hold `null`. The compiler does not let you use a `String?` until you have dealt with the missing case. `?.` calls a method only if the value is there, and `?:` gives a fallback. After an `if (name != null)` check, the compiler treats a local value as not null. The operator `!!` says that you are sure, and it throws an exception when you are wrong, so keep it rare. One gap remains: values that come from Java code may be null without a warning, unless the Java code marks this.

```kotlin
fun greet(name: String?): String {
    if (name == null) return "Hello, guest"
    return "Hello, ${name.uppercase()}"
}

fun main() {
    val cities = mapOf("Asha" to "Pune")
    println(cities["Ben"]?.length ?: 0)
    println(greet("Asha"))
    println(greet(null))
}
```

Output:
```text
0
Hello, ASHA
Hello, guest
```

### Key points

- The operator !!

### Questions

Question: Kotlin tracks null in its types. How can a null pointer exception still happen?
Answer: The operator !! throws one when the value is null. A null can also come from Java code, because the Kotlin compiler cannot check Java values that are not marked as nullable.

## Data classes hold values
A data class is made for storing data. From the properties in its main constructor, Kotlin creates `equals`, `hashCode`, `toString`, `copy` and support for taking the object apart into variables. Two objects with the same content are then equal, so they work well as keys in a map. `copy` makes a new object with a few changes, which lets you keep every property a `val`. There are two traps. Properties declared in the class body are not part of `equals`. And `copy` is shallow, so a mutable list inside is shared by both objects.

```kotlin
data class Order(val id: Int, val city: String) {
    var note: String = ""
}

fun main() {
    val first = Order(1, "Pune")
    val second = Order(1, "Pune")
    second.note = "call first"

    println(first == second)
    println(first.copy(city = "Delhi"))
    val (id, city) = first
    println("$id in $city")
}
```

Output:
```text
true
Order(id=1, city=Delhi)
1 in Pune
```

### Key points

- The generated equals uses only the properties in the main constructor.

### Questions

Question: Two data class objects have different notes but are equal. What explains this?
Answer: The generated equals uses only the properties in the main constructor. If note is declared in the class body, it is ignored, so objects that differ only there are equal.
