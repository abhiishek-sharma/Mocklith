---
title: The basics
level: basic
---

## What Groovy changes from Java
Groovy runs on the Java virtual machine and can use any Java class. It removes much of the writing. Semicolons are optional, `def` declares a variable without naming its type, and a class field without a modifier becomes a property with a getter and a setter. Constructors accept named values. Two differences matter in interviews. First, `==` compares values, like `equals` in Java, and `===` or `is` compares identity. Second, a decimal such as `19.99` is a `BigDecimal`, not a `double`, so simple money sums do not pick up binary rounding errors.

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

### Key points

- Groovy reads decimal literals as BigDecimal, which stores them exactly in decimal.

### Questions

Question: In Groovy, 0.1 + 0.2 == 0.3 is true, but in Java it is false. Why?
Answer: Groovy reads decimal literals as BigDecimal, which stores them exactly in decimal. Java reads them as double, which has small binary rounding errors.

## Closures on collections
A closure is a block of code in braces that you can store, pass and call later. Groovy adds methods to Java collections that take closures: `findAll` filters, `collect` transforms, `each` visits, and `sum` or `inject` combine. If a closure has one parameter you can leave it out and use the name `it`. When a call ends with a closure, you can write the closure after the brackets. One trap comes from `return`. Inside a closure it leaves only the closure, not the method around it, so you cannot stop an `each` early that way. Use `find`, `any` or a normal `for` loop.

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

### Key points

- return leaves only the closure for that one item, and each then calls it for the next item.

### Questions

Question: You write return inside the closure of an each call to stop at the first match, but the loop goes on. Why?
Answer: return leaves only the closure for that one item, and each then calls it for the next item. Use find, any or a normal for loop to stop early.
