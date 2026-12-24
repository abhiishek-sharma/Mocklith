---
title: Groovy in depth
level: advanced
---

## Delegates, builders and small languages
Gradle and Jenkins files look like configuration, but they are Groovy code. This lesson shows how that works, and how to build such a small language of your own. It is called a **DSL**, a domain specific language.

### Three objects behind a closure

When a closure uses a name that it does not define itself, Groovy asks other objects. A closure knows three of them.

| Name | What it is |
|---|---|
| `this` | the object of the class in which the closure is written |
| `owner` | the code around the closure: that object, or an outer closure |
| `delegate` | an object that **you** can set, at first the same as the owner |

By default Groovy asks the owner first and then the delegate. If you set the delegate and choose `DELEGATE_FIRST`, a line such as `port 8080` becomes a call to `port(8080)` on your object.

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

Follow it step by step. `server { ... }` calls the method with a closure. The method creates the target, points the closure at it and runs the closure. Inside, `host 'example.com'` is a normal method call without brackets. `@DelegatesTo` changes nothing while the program runs. It tells the editor and the type checker which object the names belong to.

Groovy has a short form for the same idea: `obj.with { ... }` runs a closure with `obj` as the delegate, and `obj.tap { ... }` does the same and returns `obj`.

```groovy
def text = new StringBuilder().tap {
    append 'a'
    append 'b'
    reverse()
}
println text
```

Output:
```text
ba
```

### Nested blocks

Real configurations have blocks in blocks. Each level is a method that takes a closure and gives it a new delegate.

```groovy
class Stage {
    String name
    List<String> steps = []
    void run(String command) { steps << command }
}

class Pipeline {
    List<Stage> stages = []
    void stage(String name, @DelegatesTo(Stage) Closure body) {
        def stage = new Stage(name: name)
        body = body.rehydrate(stage, this, this)
        body.resolveStrategy = Closure.DELEGATE_ONLY
        body()
        stages << stage
    }
}

def pipeline(@DelegatesTo(Pipeline) Closure body) {
    new Pipeline().tap { p -> p.with(body) }
}

def p = pipeline {
    stage('build') { run 'make' }
    stage('test') {
        run 'make test'
        run 'make report'
    }
}
p.stages.each { println "$it.name: $it.steps" }
```

Output:
```text
build: [make]
test: [make test, make report]
```

`rehydrate` makes a copy of the closure with a new delegate, owner and `this`, so the original is not changed. `DELEGATE_ONLY` means that no other object is asked. A misspelled name then gives an error at once and does not find something in the script by accident.

### Builders

A **builder** turns every unknown method name into a part of the output. `MarkupBuilder` writes XML or HTML, and `JsonBuilder` writes JSON.

```groovy
import groovy.xml.MarkupBuilder

def writer = new StringWriter()
def xml = new MarkupBuilder(writer)
def items = [[id: 7, name: 'pen'], [id: 9, name: 'cup & saucer']]
xml.order(city: 'Pune') {
    items.each { i -> item(id: i.id, i.name) }
}
println writer
```

Output:
```text
<order city='Pune'>
  <item id='7'>pen</item>
  <item id='9'>cup &amp; saucer</item>
</order>
```

There is no method `order` or `item` in the class. Groovy calls a special method named `invokeMethod` for names that it cannot find, and the builder creates an element. Named arguments become attributes, the text becomes the content, and special signs are escaped. Plain Groovy such as `each` works inside, which is the strength of this approach.

### The price

A DSL is pleasant to read and harder to debug. A spelling mistake shows up only while the program runs. A reader cannot always see where a name comes from. So build one when many people write many such files. For five settings, a map or a properties file is enough. Remember also that a DSL file is a **program**: whoever may write it can run any code on that computer.

### Exercise

Write a method `mail` with a block in which `to`, `subject` and `line` can be called. `line` can be called several times. The method returns a text with the parts.

### Solution

```groovy
class Mail {
    private String receiver, title
    private List<String> lines = []
    void to(String value) { receiver = value }
    void subject(String value) { title = value }
    void line(String value) { lines << value }
    String toString() { "To: $receiver\n$title\n" + lines.join('\n') }
}

String mail(@DelegatesTo(Mail) Closure body) {
    def result = new Mail()
    body.delegate = result
    body.resolveStrategy = Closure.DELEGATE_ONLY
    body()
    result.toString()
}

println mail {
    to 'mina@example.com'
    subject 'Backup done'
    line '12 files'
    line 'no errors'
}
```

Output:
```text
To: mina@example.com
Backup done
12 files
no errors
```

The class collects values through short methods, and only the method `mail` knows how to connect it with the closure.

### Key points

- A closure looks up unknown names in its owner and its delegate.
- Set the delegate and `DELEGATE_FIRST` or `DELEGATE_ONLY`, and a block becomes configuration.
- `with` and `tap` run a block on an object.
- Builders turn unknown method names into output.
- A DSL file is code, so treat it as code in reviews.

### Questions

Question: In a Gradle file you write a line such as port 8080 inside braces. How does Groovy know which object to call?
Answer: The braces are a closure, and the tool sets that closure's delegate to its own object before running it. Method names not found in the closure are looked up on the delegate.

Question: What is the difference between owner and delegate?
Answer: The owner is fixed: it is the object or closure around the place where the closure was written. The delegate starts as the owner, and other code can replace it. The resolve strategy decides which is asked first.

Question: What do with and tap return?
Answer: Both run the closure with the object as delegate. with returns the result of the closure, and tap returns the object itself, which is useful for setting up a new object in one expression.

Question: Why choose DELEGATE_ONLY in your own DSL?
Answer: Names are then looked up only on the object of the current block. A misspelled name or a call that belongs to an outer block fails at once and does not silently use something from outside.

## Dynamic dispatch, metaprogramming and static compilation
By default Groovy decides **while the program runs** which method a call means. This gives great freedom, and it has a price in speed and safety. You can choose per class or per method.

### The method is chosen from the real type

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

The parameter is declared as `Object`, and the value is a `String`. Dynamic Groovy looks at the value and takes the more exact method. Java, and Groovy with `@CompileStatic`, looks at the declared type when compiling. This is called **multiple dispatch** against static overloading, and it is a popular interview question.

### Add methods to classes that exist

Each class has a **metaclass**, an object that knows its methods. You can add to it, even for classes of Java.

```groovy
String.metaClass.shout = { -> delegate.toUpperCase() + '!' }
println 'hello'.shout()

class TextTools {
    static String initials(String self) {
        self.tokenize()*.charAt(0).join('')
    }
}
use(TextTools) {
    println 'Mina Larsen'.initials()
}
try {
    'Mina'.initials()
} catch (MissingMethodException e) {
    println 'gone outside the block'
}
```

Output:
```text
HELLO!
ML
gone outside the block
```

The first way changes `String` for the whole program, so all code can see it. The second way is a **category**: a class with static methods whose first parameter is the object. It is active only inside the `use` block and only in this thread. For a library, the clean way is an **extension module**. It has the same form as a category, plus a small description file in the jar, and it works with static compilation too.

A class can also answer for names that do not exist:

```groovy
class Settings {
    private Map data = [:]
    def propertyMissing(String name) { data[name] ?: "no $name" }
    void propertyMissing(String name, value) { data[name] = value }
    def methodMissing(String name, args) {
        if (name.startsWith('is')) {
            return data.containsKey(name.substring(2).toLowerCase())
        }
        throw new MissingMethodException(name, Settings, args as Object[])
    }
}

def s = new Settings()
s.color = 'red'
println s.color + ', ' + s.size
println s.isColor()
```

Output:
```text
red, no size
true
```

Always throw the exception for names that you do not handle, or spelling mistakes disappear.

> Use these tools in small doses. A method that appears from nowhere cannot be found by a search or by the editor, and two libraries may add the same name.

### Turn the compiler back on

| Annotation | Checks names and types | Calls | Metaclass changes |
|---|---|---|---|
| none | while running | dynamic | seen |
| `@TypeChecked` | when compiling | dynamic | seen |
| `@CompileStatic` | when compiling | direct, as in Java | ignored |

```groovy
import groovy.transform.CompileStatic

@CompileStatic
class Stats {
    static double average(List<Integer> numbers) {
        int total = 0
        for (int n in numbers) total += n
        numbers.isEmpty() ? 0d : total / (double) numbers.size()
    }
}
println Stats.average([4, 5])
```

Output:
```text
4.5
```

With `@CompileStatic`, a misspelled name is an error of the compiler, and the calls are about as fast as in Java. The difference is large in loops with many small calculations, and small in code that waits for files or the network. Declare the types of collections, `List<Integer>`, or the checker only sees `Object`. Groovy also understands types after a test: inside `if (x instanceof String)`, `x` counts as a `String`.

A good rule: static compilation for libraries, Gradle plugins and the core of an application, dynamic code for short scripts, configuration and tests. A single method can leave the rule with `@CompileDynamic`.

### How it works inside

`groovyc` makes normal Java class files. A dynamic call is compiled to the JVM instruction `invokedynamic`. At the first call, Groovy finds the method through the metaclass and keeps the result at that place, so later calls with the same types are faster. When types change all the time, it must search again.

AST transformations such as `@Immutable` work earlier. They change the tree that the compiler builds from your source, so their result is visible to Java code and to the static checker. Metaclass changes exist only in the running program.

### Threads

Groovy uses Java's threads. An executor, `CompletableFuture` or `parallelStream()` work as they do in Java, and a closure can be used as a `Runnable` or a `Callable`.

```groovy
import java.util.concurrent.Callable
import java.util.concurrent.Executors

def pool = Executors.newFixedThreadPool(3)
def jobs = [3, 1, 2].collect { n -> { -> n * n } as Callable }
println pool.invokeAll(jobs)*.get()
pool.shutdown()
```

Output:
```text
[9, 1, 4]
```

`invokeAll` returns the results in the order of the jobs. A closure that changes a shared variable from several threads is as wrong here as in Java. `@Synchronized` and the classes of `java.util.concurrent` help.

### Exercise

A colleague added `Integer.metaClass.double = { -> delegate * 2 }` and calls `5.double()` in a class with `@CompileStatic`. What happens, and what do you suggest?

### Solution

```groovy
import groovy.transform.CompileStatic

class IntTools {
    static int twice(int self) { self * 2 }
}

@CompileStatic
class Work {
    static int run() { IntTools.twice(5) }
}
println Work.run()
```

Output:
```text
10
```

The class does not compile, because the static compiler does not know methods that are added while the program runs. A plain static method is clear and fast. If the call must look like `5.twice()`, package `IntTools` as an extension module.

### Key points

- Dynamic Groovy chooses an overload by the real type, and static compilation by the declared type.
- The metaclass can add methods, and a category limits them to a block.
- `@TypeChecked` finds mistakes, and `@CompileStatic` also makes direct calls.
- AST transformations change the class when it is compiled, so Java sees the result.

### Questions

Question: Why can adding @CompileStatic to a method change which overload it calls?
Answer: Dynamic Groovy chooses the overload from the real type of the argument at run time. Static compilation chooses it from the declared type at compile time, as Java does.

Question: What are the ways to add a method to a class that you do not own?
Answer: The metaclass adds it for the whole program at run time, a category adds it only inside a use block, and an extension module adds it through a jar and also works with static compilation. A plain helper method is often the clearest choice.

Question: What is the difference between metaprogramming at run time and at compile time?
Answer: Run-time changes go through the metaclass, methodMissing or propertyMissing, and only dynamic Groovy code sees them. Compile-time changes are AST transformations such as @Immutable, which write real methods into the class file, so Java code and the type checker see them.

Question: When would you use @CompileStatic, and when not?
Answer: Use it for libraries, plugins and hot loops, where speed and early errors matter. Leave it out for DSL files, builders and code that depends on dynamic features, because those names are not known when compiling.
