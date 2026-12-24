---
title: Inside the Java Virtual Machine
level: advanced
---

## Class files, class loading and initialization
A program fails at night with `NoClassDefFoundError`, although the class is there on your laptop. To solve such problems you must know how the JVM finds classes and when it runs their code.

The compiler writes one `.class` file for each class, nested ones included. It holds bytecode. The JVM is a **stack machine**: instructions push values on a small operand stack and take them off again. You can look at it with `javap -c Calc`.

```text
static int area(int, int);
  Code:
     0: iload_0      push the first int parameter
     1: iload_1      push the second one
     2: imul         multiply the two values on top
     3: ireturn      return the result
```

A **jar** file is a zip archive of class files and resources. The **classpath** is the list of folders and jars where the JVM looks, in order. If two jars contain the same class, the first one wins.

### Three steps for each class

Classes are loaded when they are needed, not all at the start.

1. **Loading**: a class loader finds the bytes and makes a `Class` object from them.
2. **Linking**: the JVM verifies that the bytecode is safe, reserves the static fields with default values, and resolves the names of other classes to real references, often later, at the first use.
3. **Initialization**: static fields get their real values and `static` blocks run, from top to bottom, once, protected by a lock.

Initialization happens at the first real use: creating an object, calling a static method, or reading or writing a static field. A constant is an exception.

```java
public class Main {
    static class Limits {
        static final int MAX = 10;
        static final String NAME = "limits".toUpperCase();

        static {
            System.out.println("Limits is initialized");
        }
    }

    public static void main(String[] args) {
        System.out.println(Limits.MAX);
        Limits[] none = new Limits[3];
        System.out.println(none.length);
        System.out.println(Limits.NAME);
    }
}
```

Output:
```text
10
3
Limits is initialized
LIMITS
```

`MAX` is a **compile time constant**. The compiler copied the 10 into `Main`, so `Limits` was not touched. This also means: if you change such a constant in a library and replace only the library jar, programs compiled against the old one still use the old value. `NAME` is computed at run time, so reading it starts the initialization. Making an array of a class does not.

### Class loaders

```java
public class Main {
    public static void main(String[] args) {
        ClassLoader loader = Main.class.getClassLoader();
        System.out.println(loader.getName());
        System.out.println(loader.getParent().getName());
        System.out.println(String.class.getClassLoader());
    }
}
```

Output:
```text
app
platform
null
```

| Loader | Loads |
|---|---|
| Bootstrap | the core classes such as `java.lang`, shown as `null` |
| Platform | other modules of the JDK |
| Application (`app`) | your classes from the classpath |

A loader first asks its parent. Only if the parent does not find the class, it looks itself. This is **parent delegation**. It guarantees that nobody can replace `java.lang.String` with their own version.

A class is identified by its name *and* its loader. Two loaders can load the same file, and the results are two different types. A cast between them fails with a strange message such as `User cannot be cast to User`. Application servers and plugin systems use one loader for each application on purpose, so that each can have its own version of a library.

### The errors and what they tell you

| Error | Meaning |
|---|---|
| `ClassNotFoundException` | code asked for a class by name, for example `Class.forName`, and it is not on the classpath |
| `NoClassDefFoundError` | the class was there when you compiled but cannot be loaded now |
| `ExceptionInInitializerError` | a static block or static field threw an exception |
| `NoSuchMethodError` | an older or newer version of a library is loaded than the one you compiled against |
| `UnsupportedClassVersionError` | the class was compiled for a newer Java than the one that runs it |

A `NoClassDefFoundError` with the text "Could not initialize class" has another cause. The class is there, but its static initialization failed earlier. Search the log for the first `ExceptionInInitializerError`.

For `NoSuchMethodError`, look at your dependency tree, and start the program with `-verbose:class` or `-Xlog:class+load` to see from which jar a class came.

### Exercise

What does this print, and why? Think about parents and about the order from top to bottom.

```java
public class Main {
    static class Base {
        static { System.out.println("static base"); }
        { System.out.println("block base"); }
        Base() { System.out.println("constructor base"); }
    }

    static class Child extends Base {
        static { System.out.println("static child"); }
        { System.out.println("block child"); }
        Child() { System.out.println("constructor child"); }
    }

    public static void main(String[] args) {
        new Child();
        System.out.println("--");
        new Child();
    }
}
```

### Solution

```text
static base
static child
block base
constructor base
block child
constructor child
--
block base
constructor base
block child
constructor child
```

The first `new Child()` initializes the classes, the parent first. Then the object is built: the parent part completely, with its block and constructor, and after that the child part. The second object needs no static initialization, because each class is initialized only once.

### Key points

- Classes are loaded, linked and initialized when they are first needed.
- Static code runs once, at the first real use, and a compile time constant does not trigger it.
- A loader asks its parent first, so core classes cannot be replaced.
- `ClassNotFoundException` comes from a lookup by name, and `NoClassDefFoundError` from a class that was there at compile time.
- `NoSuchMethodError` almost always means a wrong library version.

### Questions

Question: What is the difference between ClassNotFoundException and NoClassDefFoundError?
Answer: The first is a checked exception when code asks for a class by its name and it is not found. The second is an error when the JVM needs a class that existed at compile time and cannot load it now, for example because a jar is missing or its static initialization failed before.

Question: What is parent delegation in class loading and why does it exist?
Answer: A class loader asks its parent before it searches itself. So core classes always come from the bootstrap loader, there is one version of each, and an application cannot slip in its own java.lang.String.

Question: When is a class initialized?
Answer: At the first use that needs it: creating an instance, calling a static method, using a static field that is not a compile time constant, or initializing a subclass. The JVM does it once and holds a lock, so it is safe with many threads.

Question: Your service throws NoSuchMethodError after a dependency update. How do you investigate?
Answer: Two versions of a library are in play. The code was compiled against one, and another is loaded at run time. Print the dependency tree of the build tool, find which path brings the other version, fix the version there, and confirm with the class loading log.

## Memory areas and out of memory errors
Where does an object live, and why does a server with 8 GB of memory die although the heap is limited to 4 GB? The JVM divides its memory into areas with different rules.

| Area | Holds | Shared by threads | When full |
|---|---|---|---|
| Heap | all objects and arrays | yes | `OutOfMemoryError: Java heap space` |
| Stack | one frame for each running method | no, one for each thread | `StackOverflowError` |
| Metaspace | class descriptions and methods | yes | `OutOfMemoryError: Metaspace` |
| Code cache | machine code from the JIT | yes | the JIT stops compiling |
| Direct memory | buffers outside the heap | yes | `OutOfMemoryError` for direct memory |

Metaspace replaced the old permanent generation in Java 8. It uses native memory and grows until a limit that you set, or until the machine is full.

### Stack and heap together

```java
public class Main {
    static class Order {
        int items;
        String city;
    }

    static int countUp(Order order, int by) {
        int next = order.items + by;
        order.items = next;
        return next;
    }

    public static void main(String[] args) {
        Order order = new Order();
        order.city = "Pune";
        int total = countUp(order, 3);
        System.out.println(total + " " + order.items);
    }
}
```

Output:
```text
3 3
```

When `main` runs, its **stack frame** holds the variables `args`, `order` and `total`. `order` is only a reference. The object itself, with its fields `items` and `city`, is on the heap. The call to `countUp` puts a new frame on top, with a copy of the reference, the number 3 and the variable `next`. When the method returns, its frame is removed at once. The object stays, because `main` can still reach it.

So "primitives are on the stack" is only half true. A local `int` is in a frame. An `int` that is a field of an object is on the heap, inside that object.

### The size of an object

On a usual 64 bit JVM an object has a **header** of 12 bytes, with its class and its lock and hash information. Then come the fields, and the size is filled up to a multiple of 8. A reference needs 4 bytes as long as the heap is below about 32 GB, thanks to **compressed references**. So an `Integer` needs 16 bytes for 4 bytes of data, and a reference to it needs 4 more. An `int[]` with a million places needs about 4 MB, and an `ArrayList<Integer>` with a million different values about 20 MB. For large numeric data this decides what fits.

With a heap a little above 32 GB, references grow to 8 bytes, and the program may hold fewer objects than before. So stay below the limit or go far above it.

### Setting sizes

```bash
java -Xms512m -Xmx512m -jar app.jar        # heap at start and at most
java -XX:MaxRAMPercentage=75 -jar app.jar  # heap as a share of the memory
java -Xss1m -jar app.jar                   # stack size for each thread
```

Without a setting the maximum heap is a quarter of the memory. In a container the JVM sees the limit of the container, not of the machine. The whole process needs more than the heap: metaspace, thread stacks, code cache, buffers and the garbage collector itself. If you set `-Xmx` equal to the container limit, the system kills the process, and you find no Java error at all, only the exit code 137. Leave about a quarter free and measure.

### Reading an OutOfMemoryError

- **Java heap space**: too many reachable objects. Either the load needs more memory, or there is a leak.
- **GC overhead limit exceeded**: the JVM spends nearly all its time on collecting and frees almost nothing. The cause is the same.
- **Metaspace**: too many classes, often generated ones, or class loaders that are never freed.
- **unable to create native thread**: the operating system refuses more threads. The heap has nothing to do with it.

Always start servers with these two options, so that the evidence is saved:

```bash
java -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/var/dumps -jar app.jar
```

A **heap dump** is a file with all objects. Open it in a tool such as Eclipse Memory Analyzer. Look at the **retained size**, the memory that would be free without this object, and at the path that keeps it reachable. Be careful with the file, because it contains all data of the program, passwords included.

> Do not catch `OutOfMemoryError` and go on. Any thread may have failed in the middle of its work. Let the process end and be restarted, with `-XX:+ExitOnOutOfMemoryError`.

### Exercise

A container has a limit of 1 GB. The service starts with `-Xmx1g`, runs 400 platform threads and is killed from time to time without a Java error. Explain why, and suggest settings.

### Solution

The heap alone may use the whole gigabyte. In addition there are up to 400 stacks, which can reach 1 MB each in the worst case, the metaspace, often 100 to 200 MB for a service with a large framework, the code cache and the data of the collector. The sum passes the limit, and the operating system kills the process. The JVM cannot report that.

Set the heap to a share, for example `-XX:MaxRAMPercentage=60`, and reduce the threads or use virtual ones. Then measure the parts with `-XX:NativeMemoryTracking=summary` and `jcmd <pid> VM.native_memory summary`, and adjust. If the heap is then too small for the load, give the container more memory.

### Key points

- Objects are on the heap, and local variables are in the stack frame of their method.
- Every thread has its own stack, and all share the heap.
- Class descriptions are in metaspace, outside the heap.
- The process needs clearly more memory than `-Xmx`.
- Write a heap dump on `OutOfMemoryError`, and look for what keeps objects reachable.

### Questions

Question: What is stored on the stack and what on the heap?
Answer: Each method call has a frame on the stack of its thread with the parameters, local variables and references. Objects and arrays, with all their fields, are on the heap, which all threads share. A frame disappears when the method returns, while an object lives until nothing can reach it.

Question: What is the difference between StackOverflowError and OutOfMemoryError?
Answer: StackOverflowError means that one thread has too many nested calls, usually endless recursion. OutOfMemoryError means that an area such as the heap or metaspace has no space left and the collector cannot free enough.

Question: A Java container is killed with exit code 137, and the log shows no exception. What do you suspect?
Answer: The operating system killed it for passing its memory limit. The heap plus stacks, metaspace, code cache and buffers together exceed the limit. Lower the heap to a share such as 70 percent of the container memory, or raise the limit, and check native memory use.

Question: Why can an ArrayList of Integer need five times the memory of an int array?
Answer: The array stores 4 bytes for each number in a row. The list stores a reference of 4 bytes for each entry, and each Integer is an object of 16 bytes with a header. Reading it is also slower, because the objects are spread over memory.

## Garbage collection and memory leaks
In C you free memory yourself. Forget it, and the program leaks. Free it twice, and it crashes. In Java the **garbage collector** (GC) does this. It finds objects that the program can no longer reach and reuses their memory.

An object is **reachable** if a chain of references leads to it from a **GC root**. Roots are local variables of running threads, static fields, and a few internal references. Everything else is garbage. The collector does not count references, so two objects that point only at each other are collected without a problem.

### Generations

Most objects die young: a text for one log line, a list for one request. A few live for the whole run. Collectors use this.

- New objects are created in the **young generation**, in an area called eden.
- When eden is full, a **young collection** copies the few living objects out, and the rest is free at once. Its cost depends on the living objects, not on the garbage.
- Objects that survive several collections move to the **old generation**.
- The old generation is cleaned less often, for the most part while your program keeps running.

During some phases all program threads must stand still. This is a **stop the world** pause. Choosing a collector means choosing between short pauses, high throughput and low memory use.

| Collector | Option | Good for |
|---|---|---|
| G1 | `-XX:+UseG1GC` | the balance, default on servers |
| Parallel | `-XX:+UseParallelGC` | batch jobs, where pauses do not matter |
| ZGC | `-XX:+UseZGC` | very short pauses, also with huge heaps |
| Serial | `-XX:+UseSerialGC` | small programs with one core |

G1 divides the heap into many regions of equal size and first cleans those with the most garbage. That is where its name, garbage first, comes from. It tries to keep pauses below a target, 200 ms by default, which you change with `-XX:MaxGCPauseMillis`. ZGC does nearly all its work while the program runs, and its pauses stay below a millisecond in most cases. It pays with some processor time and memory. In Java 21 add `-XX:+ZGenerational` to give it generations. Newer versions do that by default.

If the JVM sees a very small machine with one core or little memory, it picks the Serial collector by itself. In small containers this can be a surprise, so name the collector.

### Looking at it

```bash
java -Xmx64m -Xlog:gc -jar app.jar
```

```text
[0.004s] Using G1
[0.028s] GC(0) Pause Young (Normal) (G1 Evacuation Pause) 14M->1M(64M) 1.267ms
[0.036s] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 32M->3M(64M) 1.396ms
```

A line shows the reason, the used memory before and after, the heap size and the length of the pause. The important number is the memory after a collection of the old generation. If it rises over hours and never falls back, you have a leak.

### Leaks in Java

The collector frees only what cannot be reached. An object that nobody needs but somebody still references stays forever.

```java
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.WeakHashMap;

public class Main {
    static final List<byte[]> HISTORY = new ArrayList<>();

    static void handleRequest() {
        byte[] body = new byte[1_000];
        HISTORY.add(body);
    }

    public static void main(String[] args) throws InterruptedException {
        for (int i = 0; i < 100; i++) {
            handleRequest();
        }
        System.out.println("still reachable: " + HISTORY.size());

        Map<Object, String> notes = new WeakHashMap<>();
        Object key = new Object();
        notes.put(key, "note");
        System.out.println(notes.size());
        key = null;
        while (!notes.isEmpty()) {
            System.gc();
            Thread.sleep(5);
        }
        System.out.println("the entry is gone");
    }
}
```

Output:
```text
still reachable: 100
1
the entry is gone
```

The usual suspects are these:

- static collections and caches without a size limit
- listeners that are added and never removed
- `ThreadLocal` values in pooled threads
- keys in a map without a correct `equals`, so each `put` adds an entry
- inner classes and lambdas that keep a large outer object

A `WeakHashMap` holds its keys by **weak references**, which do not keep an object alive. There are three special kinds of reference.

| Kind | Object is freed | Use |
|---|---|---|
| Soft | when memory is short | simple caches, hard to predict |
| Weak | at the next collection | extra data about an object |
| Phantom | already unreachable, only a signal | cleaning up native memory |

For caches use a library with a size limit and an expiry time.

### How to search for a leak

1. Confirm it: used memory after old collections keeps rising under a steady load.
2. Take two histograms some time apart with `jcmd <pid> GC.class_histogram` and compare which classes grow.
3. Take a heap dump with `jcmd <pid> GC.heap_dump file.hprof`.
4. In the analyzer, open the path from the growing objects to a GC root. The reference that should not be there is your bug.

`System.gc()` is only a request, and production code should not call it. Tuning starts with a sensible heap size and creating less garbage, not with twenty options.

> `finalize()` is deprecated for removal. It runs late or never. Use try-with-resources to close things, and `Cleaner` only as a safety net for native resources.

### Exercise

A service keeps user sessions in a static `ConcurrentHashMap`. Sessions are removed at logout. After five days it runs out of memory. Name the cause, how you would prove it and two ways to fix it.

### Solution

Many users close the browser and never log out, so their sessions stay in the map, which is reachable from a static field. A histogram shows a growing number of `Session` objects, and in the heap dump the path to the root goes through the static map.

First fix: store the time of the last use in each session and let a scheduled task remove those that are older than, for example, 30 minutes. Second fix: use a cache library with expiry after access and a maximum size, or keep sessions in an external store such as Redis with an expiry time. A larger heap would only move the crash from day five to day ten.

### Key points

- The collector frees objects that no GC root can reach.
- Young collections are cheap, because most objects die young.
- G1 is the balanced default, Parallel favors throughput and ZGC favors short pauses.
- A Java leak is a reference that should have been removed.
- Compare histograms and follow the path to the GC root in a heap dump.

### Questions

Question: How can a Java program leak memory when it has a garbage collector?
Answer: The collector frees only objects that cannot be reached. If a static collection, cache or listener list still refers to objects nobody needs, they stay reachable and are never freed. A heap dump shows which reference holds them.

Question: What is a GC root? Give examples.
Answer: A starting point for finding living objects. Local variables and parameters of running threads, static fields of loaded classes and references from native code are roots. Everything that can be reached from a root stays alive.

Question: Two objects reference each other, and nothing else references them. Are they collected?
Answer: Yes. The JVM looks for objects that can be reached from the roots and does not count references. No root leads to this pair, so both are garbage.

Question: How do you choose between G1, Parallel GC and ZGC?
Answer: Start with G1. If only the total run time matters, as in a batch job, Parallel often gives the best throughput. If response times must have no visible pauses, or the heap is very large, take ZGC and accept some extra processor time. Decide by measuring your own load.

Question: Why is the young generation separate?
Answer: Most objects die soon after they are made. A small area that is collected often frees much memory for little work, since the cost depends only on the few survivors. The long living objects are not looked at each time.

## The JIT compiler, measuring and diagnosing
Java starts by interpreting bytecode, which is slow. While it runs, the JVM counts how often each method is called and each loop runs. The parts that run often are **hot**, and the **just in time compiler** (JIT) turns them into machine code. The code runs on real data by then, so the compiler knows things that no compiler could know in advance.

There are two compilers. **C1** compiles quickly with simple improvements. **C2** takes longer and produces much better code for the hottest methods. A method normally moves from the interpreter to C1 and then to C2. This is called **tiered compilation**.

### What the JIT does

- **Inlining**: the body of a small method replaces the call. This is the most important step, because it makes the others possible. So small methods and getters cost nothing.
- **Escape analysis**: if an object never leaves a method, the JIT can keep its fields in registers and make no object on the heap.
- **Loop improvements**: index checks are removed where they cannot fail, and several values are processed in one step.
- **Speculation**: if only one implementation of an interface was seen, the call becomes direct. If another one appears later, the code is thrown away and the interpreter takes over for a while. This is **deoptimization**.

So a Java program needs a **warm-up**. The first thousand requests are slower than the later ones. After a new version starts, send it traffic slowly.

If start time matters more than top speed, as with command line tools, there are other ways. **Native images** compile the program ahead of time into one binary. It starts in milliseconds and needs less memory, but reflection must be declared in advance and the top speed can be lower. **Class data sharing** stores loaded classes in an archive and makes the normal start faster.

### Why simple measurements lie

```java
long start = System.nanoTime();
for (int i = 0; i < 1_000_000; i++) {
    Math.sqrt(i);
}
System.out.println(System.nanoTime() - start);
```

This measures almost nothing useful. The result of `sqrt` is not used, so the JIT may remove the whole loop. The first rounds run in the interpreter. And a garbage collection may fall into one version and not the other. For small pieces of code use **JMH**, the benchmark tool of the JDK project. It warms up, repeats, runs in fresh processes and makes sure that results are used.

```java
@Benchmark
public String joinWithBuilder() {
    StringBuilder sb = new StringBuilder();
    for (String part : parts) {
        sb.append(part);
    }
    return sb.toString();
}
```

Returning the value keeps the JIT from removing the work.

### Find the slow place first

Never guess. A **profiler** shows where the time goes. The JDK Flight Recorder (JFR) is built in and cheap enough for production.

```bash
jcmd 4242 JFR.start duration=60s filename=/tmp/app.jfr
java -XX:StartFlightRecording=duration=60s,filename=app.jfr -jar app.jar
jfr summary app.jfr
```

Open the file in JDK Mission Control. It shows hot methods, allocations, locks, pauses and input and output.

| Tool | Question it answers |
|---|---|
| `jps -l` | which Java processes run |
| `jcmd <pid> help` | what can I ask this process |
| `jcmd <pid> Thread.print` | what does each thread do now |
| `jcmd <pid> GC.class_histogram` | which objects fill the heap |
| `jcmd <pid> VM.flags` | with which options does it run |
| `jstat -gcutil <pid> 1000` | how busy is the collector |
| JFR | where do time and memory go |

### A slow or stuck service, step by step

1. Look at the processor. **High load**: take three thread dumps some seconds apart, or a JFR recording. A method that is on top each time is the hot one. On Linux, `top -H -p <pid>` shows the number of the busiest thread. Find it in the dump as `nid`. Older Java versions write the `nid` in hexadecimal, so you may have to convert it.
2. **Low load but slow**: threads wait. In the dump many threads stand in the same line, for example waiting for a connection from the pool or for a lock.
3. **Regular short stops**: look at the GC log.
4. Compare with the database and other services. Most slow requests wait for something outside of Java.

### Advice that nearly always holds

Choose the right algorithm and the right collection first. Avoid repeated queries in loops. Then create less garbage in hot code: no boxing, no string joining in loops, no regular expression compiled each time. Do not write unclear code for tricks that the JIT does anyway, such as inlining by hand.

### Exercise

A colleague measured two methods, one after the other in one `main`, each once with 10,000 calls. The second one is "three times faster". Give two reasons why this may be wrong, and say how to measure correctly.

### Solution

The first method ran partly in the interpreter and paid for loading classes and compiling, and the second profited from warm code. Changing the order might turn the result around. If the results are not used, the JIT may also have removed the work of the second one. And one run says nothing about how much the numbers vary.

Write a JMH benchmark for each method, with warm-up rounds, several measured rounds and more than one process, and return the results from the methods. Then compare the averages together with their error range, with realistic data.

### Key points

- The JIT compiles hot code while the program runs, so Java programs need a warm-up.
- Inlining makes small methods free.
- Measure small code with JMH and whole programs with JFR.
- Thread dumps show whether threads calculate or wait.
- Find the slow place with a tool before you change anything.

### Questions

Question: Why is a Java service slower in the first minutes after a start?
Answer: Classes are still being loaded, and code runs in the interpreter until the JIT has seen it often enough to compile it. Caches and connection pools are also empty. Warm it up, or raise the traffic slowly.

Question: What is escape analysis?
Answer: The JIT checks whether an object can be seen outside the method that creates it. If not, it can put the fields into registers instead of making an object on the heap, and it can remove locks on it. So short lived helper objects are often free.

Question: A production JVM uses 100 percent of one core. How do you find the cause?
Answer: Find the id of the busiest thread with `top -H` and look for it in a thread dump, where it is called nid and is hexadecimal in older versions. Repeat the dump a few times to see whether the same method stays on top. A Flight Recorder recording gives the same answer with more detail.

Question: Why should you use JMH instead of measuring with nanoTime in main?
Answer: A simple loop mixes interpreted and compiled code, may be removed by the JIT when the result is unused, and is disturbed by garbage collection. JMH handles warm-up, repetition, separate processes and unused results.

## Annotations and reflection
You write `@Test` above a method, and the test tool finds and runs it. You write `@Entity` above a class, and a framework maps it to a table. How does code react to a label? Two features work together. An **annotation** is a label with data on a class, method or field. **Reflection** lets a program look at its own classes while it runs.

### Annotations

You know some that speak to the compiler: `@Override`, `@FunctionalInterface`, `@Deprecated` and `@SuppressWarnings`. You can declare your own with `@interface`. Two annotations on it matter most:

- `@Retention` says how long it lives: `SOURCE` until the compiler, `CLASS` in the class file, which is the default, or `RUNTIME`, visible to reflection.
- `@Target` says where it may stand: `TYPE`, `METHOD`, `FIELD`, `PARAMETER` and others.

An annotation does nothing by itself. Some code must look for it.

```java
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.lang.reflect.RecordComponent;
import java.util.ArrayList;
import java.util.List;

public class Main {
    @Retention(RetentionPolicy.RUNTIME)
    @Target({ElementType.FIELD, ElementType.RECORD_COMPONENT})
    @interface Length {
        int min() default 0;

        int max();
    }

    record SignUp(
        @Length(min = 3, max = 12) String name,
        @Length(max = 5) String code) {}

    static List<String> validate(Record data) throws ReflectiveOperationException {
        List<String> problems = new ArrayList<>();
        for (RecordComponent part : data.getClass().getRecordComponents()) {
            Length rule = part.getAnnotation(Length.class);
            if (rule == null) {
                continue;
            }
            String value = (String) part.getAccessor().invoke(data);
            if (value.length() < rule.min() || value.length() > rule.max()) {
                problems.add(part.getName() + " has a wrong length");
            }
        }
        return problems;
    }

    public static void main(String[] args) throws ReflectiveOperationException {
        System.out.println(validate(new SignUp("Asha", "A1")));
        System.out.println(validate(new SignUp("Al", "toolong")));
    }
}
```

Output:
```text
[]
[name has a wrong length, code has a wrong length]
```

`min` and `max` are the elements of the annotation, and `default` makes one optional. `validate` knows nothing about `SignUp`. It asks the class for its components, reads the annotation of each, and calls the accessor through reflection. Validation libraries work on this principle.

### Reflection

The entry is a `Class` object: `User.class`, `object.getClass()` or `Class.forName("com.example.User")`.

| Call | Gives |
|---|---|
| `c.getDeclaredFields()` | all fields of this class, private ones too |
| `c.getMethods()` | public methods, inherited ones too |
| `c.getDeclaredConstructor(types)` | a constructor |
| `constructor.newInstance(args)` | a new object |
| `method.invoke(object, args)` | calls the method |
| `field.setAccessible(true)` | allows access to a private member |

If the called method throws, you get an `InvocationTargetException`, and the real problem is its cause.

Reflection has costs. The compiler checks nothing, so a renamed method fails at run time. It breaks encapsulation. It is slower than a direct call, which matters only in hot code. And tools that compile ahead of time cannot see what you will ask for. Since Java 17 the inner parts of the JDK are closed to it, unless you open them with an option such as `--add-opens`.

Use it for frameworks, serializers and test tools. In business code an interface is nearly always the better answer.

### Dynamic proxies

A **proxy** is an object that stands in front of another and does something before or after each call. Java can create one at run time for any interface.

```java
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Proxy;

public class Main {
    interface Prices {
        int priceOf(String item);
    }

    static Prices logged(Prices real) {
        InvocationHandler handler = (proxy, method, args) -> {
            Object result = method.invoke(real, args);
            System.out.println(method.getName() + "(" + args[0] + ") = " + result);
            return result;
        };
        return (Prices) Proxy.newProxyInstance(
            Prices.class.getClassLoader(), new Class<?>[] {Prices.class}, handler);
    }

    public static void main(String[] args) {
        Prices prices = logged(item -> item.length() * 100);
        prices.priceOf("lamp");
        System.out.println(prices.priceOf("chair") + 1);
    }
}
```

Output:
```text
priceOf(lamp) = 400
priceOf(chair) = 500
501
```

Every call on the proxy goes to the handler. Frameworks use this to open and commit transactions around methods, check permissions or cache results. For classes without an interface they generate a subclass instead.

This explains a famous trap. If a method of an object calls another method of the same object, the call goes through `this` and not through the proxy. So the transaction or the cache of the second method does nothing.

### Annotation processors

Not all annotations use reflection. An **annotation processor** runs inside the compiler and generates source code, for example mapping code or builders. The program then has no run time cost and mistakes show up when you compile.

### Exercise

Write `run(Class<?> type)`, which makes an object of the class and calls every method marked with your own annotation `@Check`. Print `ok` or `failed` with the name of the method, in alphabetical order. The methods take no parameters.

### Solution

```java
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.Comparator;

public class Main {
    @Retention(RetentionPolicy.RUNTIME)
    @interface Check {}

    static class SumChecks {
        @Check
        void addsTwoNumbers() {
            if (2 + 2 != 4) throw new AssertionError("sum");
        }

        @Check
        void findsWrongTotal() {
            throw new AssertionError("expected 5");
        }

        void helper() {}
    }

    static void run(Class<?> type) throws ReflectiveOperationException {
        Object target = type.getDeclaredConstructor().newInstance();
        Method[] methods = type.getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method method : methods) {
            if (!method.isAnnotationPresent(Check.class)) continue;
            try {
                method.invoke(target);
                System.out.println("ok " + method.getName());
            } catch (InvocationTargetException e) {
                String why = e.getCause().getMessage();
                System.out.println("failed " + method.getName() + ": " + why);
            }
        }
    }

    public static void main(String[] args) throws ReflectiveOperationException {
        run(SumChecks.class);
    }
}
```

Output:
```text
ok addsTwoNumbers
failed findsWrongTotal: expected 5
```

This is a test framework in its smallest form. The methods are sorted, because `getDeclaredMethods` promises no order. The error of the check arrives as the cause of `InvocationTargetException`.

### Key points

- An annotation is only data. Some tool or code must read it.
- `@Retention(RUNTIME)` is needed to see an annotation through reflection.
- Reflection finds and calls members by name at run time, without help from the compiler.
- A dynamic proxy catches every call on an interface.
- A call to another method of the same object does not pass the proxy.

### Questions

Question: Your own annotation is on the class, but getAnnotation returns null. What did you forget?
Answer: `@Retention(RetentionPolicy.RUNTIME)`. The default retention keeps the annotation in the class file but does not make it available to reflection at run time.

Question: What are the disadvantages of reflection?
Answer: Errors appear at run time instead of at compile time, it can break encapsulation, it is slower than direct calls, and it makes ahead of time compilation harder. The code is also harder to follow for people and tools.

Question: How does a framework run code before and after your method when you only add an annotation?
Answer: It gives other code a proxy instead of your object. The proxy checks for the annotation, does the extra work, such as opening a transaction, and then calls your real method. Interfaces get a dynamic proxy, and classes a generated subclass.

Question: A method calls another method of the same class that has a transaction annotation, and no transaction starts. Why?
Answer: The call goes through `this`, directly to the real object, and never passes the proxy that would start the transaction. Move the second method to another object, or start the transaction in the outer method.
