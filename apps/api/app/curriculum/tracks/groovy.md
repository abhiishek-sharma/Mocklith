---
title: Groovy
group: languages
summary: Write short scripts, builds and Jenkins pipelines on the Java platform.
aliases: Apache Groovy, Groovy scripting, Jenkins Groovy
---

# Basic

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

Question: You write return inside the closure of an each call to stop at the first match, but the loop goes on. Why?
Answer: return leaves only the closure for that one item, and each then calls it for the next item. Use find, any or a normal for loop to stop early.

# Intermediate

## Groovy truth and safe navigation
Groovy accepts any value in a condition. `null`, zero, an empty string and an empty list or map all count as false. Two operators build on this. `a?.b` gives `null` instead of an error when `a` is `null`. `a ?: b` gives `a` if it counts as true, and otherwise `b`. They make reading optional settings short. The trap is a value that is valid but counts as false. `retries ?: 3` turns a setting of 0 into 3. When zero or empty text is a real choice, compare with `null` yourself.

```groovy
def settings = [name: '', owner: null, retries: 0]

println(settings.name ?: 'unnamed')
println(settings.owner?.email)
println(settings.retries ?: 3)
println(settings.retries != null ? settings.retries : 3)
```

Output:
```text
unnamed
null
3
0
```

Question: A user sets retries to 0, but the script still tries three times because of retries ?: 3. What is wrong?
Answer: Zero counts as false in Groovy, so the operator uses the default. Compare with null instead, so only a missing setting gets the default.

## Delegates turn closures into small languages
Gradle and Jenkins files look like configuration, but they are Groovy code. The trick is the closure's delegate. When a closure calls a method that it does not define, Groovy looks in the owner, which is the code around the closure, and in the delegate, an object you can set. If you set the delegate and choose `DELEGATE_FIRST`, a line such as `port 8080` becomes a call to `port(8080)` on your object. This gives readable configuration with real code behind it. The cost is that a spelling mistake shows up only at run time, and it can be hard to see where a name comes from. `@DelegatesTo` tells the editor and the type checker.

```groovy
class Server {
    String address = 'localhost'
    int number = 80
    void host(String value) { address = value }
    void port(int value) { number = value }
}

def server(@DelegatesTo(Server) Closure config) {
    def target = new Server()
    config.delegate = target
    config.resolveStrategy = Closure.DELEGATE_FIRST
    config()
    return target
}

def result = server {
    host 'example.com'
    port 8080
}
println("${result.address}:${result.number}")
```

Output:
```text
example.com:8080
```

Question: In a Gradle file you write a line such as port 8080 inside braces. How does Groovy know which object to call?
Answer: The braces are a closure, and the tool sets that closure's delegate to its own object before running it. Method names not found in the closure are looked up on the delegate.

# Advanced

## Runtime dispatch and static compilation
By default Groovy picks the method at run time, using the real types of the arguments. Java picks an overload at compile time from the declared types, so the same code can call a different method. Runtime lookup also allows adding methods through a metaclass, but it is slower, and errors appear only when the line runs. `@TypeChecked` makes the compiler report wrong names and types. `@CompileStatic` does that too and also compiles direct calls, as Java does, so it is faster but ignores metaclass changes. A good rule is static compilation for libraries and plugins, and dynamic code for short scripts and configuration.

```groovy
import groovy.transform.CompileStatic

class Printer {
    String describe(Object o) { 'object' }
    String describe(String s) { 'string' }

    String dynamicCall(Object value) { describe(value) }

    @CompileStatic
    String staticCall(Object value) { describe(value) }
}

def printer = new Printer()
println(printer.dynamicCall('hi'))
println(printer.staticCall('hi'))
```

Output:
```text
string
object
```

Question: Why can adding @CompileStatic to a method change which overload it calls?
Answer: Dynamic Groovy chooses the overload from the real type of the argument at run time. Static compilation chooses it from the declared type at compile time, as Java does.

## Why Jenkins pipelines save their state
A Jenkins pipeline must survive a controller restart, so Jenkins rewrites your Groovy code to run in small steps and saves the variables to disk between them. Every local variable that is alive at a step must be serializable. A regex matcher is not, so keeping one in a variable while a step such as `sh` runs gives a `NotSerializableException`. Put such code in a function marked `@NonCPS`, which runs as normal Groovy, and return a plain string. A `@NonCPS` function must not call pipeline steps. The rewriting also makes heavy loops slow on the controller. Do real work in a script that runs on an agent, and keep the pipeline for order and conditions.

```groovy
@NonCPS
def versionFrom(String text) {
    def match = text =~ /version=(\S+)/
    return match ? match[0][1] : null
}

pipeline {
    agent any
    stages {
        stage('Read version') {
            steps {
                script {
                    def version = versionFrom(readFile('build.properties'))
                    echo "Building ${version}"
                }
            }
        }
    }
}
```

Question: Why does a Jenkins pipeline fail with NotSerializableException when a regex matcher is kept in a variable?
Answer: Jenkins saves the pipeline's variables to disk between steps so it can continue after a restart, and a matcher cannot be saved. Use it inside a @NonCPS function and return a plain value such as a string.
