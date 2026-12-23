---
title: Java
group: languages
summary: Learn how Java passes values, models data and stores keys, then concurrency and memory in the JVM.
aliases: Java SE, Core Java, JDK
---

# Basic

## Java always passes by value
Java has primitives, such as `int` and `boolean`, which hold a value directly, and references, which lead to an object. When you call a method, Java copies what the variable holds. For an object variable, that is a copy of the reference. So the method can change the same object, and the caller sees it. But if the method assigns a new object to its parameter, only its own copy changes. People often say objects are passed by reference. That is wrong, and this example shows why.

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    static void change(List<String> names) {
        names.add("Mina");
        names = new ArrayList<>();
        names.add("Omar");
    }

    public static void main(String[] args) {
        List<String> names = new ArrayList<>();
        change(names);
        System.out.println(names);
    }
}
```

Output:
```text
[Mina]
```

Question: A method adds an item to a list parameter and then assigns a new list to it. What does the caller see, and why?
Answer: The caller sees the added item but not the new list. The method got a copy of the reference, so it can change the shared object, but assigning the parameter changes only its local copy.

## Comparing with == and equals
For primitives, `==` compares values. For objects, it asks whether both references lead to the very same object. To compare content, call `equals`. Text is the usual trap. String literals are shared, so `==` may seem to work in a small test and then fail with text that came from a file or a user. Boxed numbers behave the same way: small `Integer` values are cached and larger ones usually are not. `Objects.equals(a, b)` also handles `null` safely. If neither your class nor its parent overrides `equals`, it behaves like `==`.

```java
import java.util.Objects;

public class Main {
    public static void main(String[] args) {
        String a = "blue";
        String b = new String("blue");
        System.out.println(a == b);
        System.out.println(a.equals(b));
        System.out.println(Objects.equals(null, a));
    }
}
```

Output:
```text
false
true
false
```

Question: Why might comparing two strings with == pass your test and fail with real input?
Answer: Identical literals in the code share one object, so == is true for them. Text read at run time is normally a different object with the same content, so == is false. Use equals to compare content.

## Interfaces and abstract classes
An interface says what a type can do. A class can implement many interfaces, and an interface can offer `default` methods but no instance fields. An abstract class is a partly finished class. It can hold fields and constructors, but a class can extend only one. Choose an interface when different classes share an ability, and an abstract class when closely related classes share state. Declare variables with the interface type, such as `List` instead of `ArrayList`, so you can swap the implementation later. Deep inheritance is the trap: a change in the parent can break every child, so often it is better to hold another object than to extend it.

```java
interface Notifier {
    void send(String text);

    default void sendTwice(String text) {
        send(text);
        send(text);
    }
}

class ConsoleNotifier implements Notifier {
    public void send(String text) {
        System.out.println("Sent: " + text);
    }
}

public class Main {
    public static void main(String[] args) {
        Notifier notifier = new ConsoleNotifier();
        notifier.sendTwice("Hi");
    }
}
```

Output:
```text
Sent: Hi
Sent: Hi
```

Question: When would you choose an abstract class instead of an interface?
Answer: When closely related classes share state or constructor logic, because an interface cannot hold instance fields. The cost is that a class can extend only one class, while it can implement many interfaces.

## Checked and unchecked exceptions
Checked exceptions, such as `IOException`, must be caught or declared with `throws`, because the caller can often do something about them. Unchecked exceptions extend `RuntimeException` and usually mean a mistake in the code, such as a null value or a bad argument. Use try-with-resources for anything that must be closed: Java closes it even when an exception is thrown. The worst habit is an empty `catch`, which hides the problem. If you turn one exception into another, pass the original as the cause so the full story stays in the log.

```java
class Connection implements AutoCloseable {
    void query() {
        throw new IllegalStateException("query failed");
    }

    @Override
    public void close() {
        System.out.println("closed");
    }
}

public class Main {
    public static void main(String[] args) {
        try (Connection connection = new Connection()) {
            connection.query();
        } catch (IllegalStateException e) {
            System.out.println("caught: " + e.getMessage());
        }
    }
}
```

Output:
```text
closed
caught: query failed
```

Question: What is the difference between a checked and an unchecked exception, and when does each fit?
Answer: The compiler makes you catch or declare a checked exception, which fits problems a caller can handle, such as a missing file. Unchecked exceptions need no declaration and usually signal a mistake in the code, such as a bad argument.

# Intermediate

## How HashMap finds a key
A `HashMap` calls `hashCode` on the key to choose a bucket, then uses `equals` to find the right key inside that bucket. So the two methods must agree: equal objects must return the same hash code. If you override only `equals`, two equal keys can land in different buckets and the lookup fails. Lookups take constant time on average, and a bucket with many colliding keys is turned into a tree so it stays usable. Never change a key after you insert it. The entry stays in its old bucket and you can no longer find it. Strings and records make good keys.

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Main {
    record Seat(int row, int number) {}

    public static void main(String[] args) {
        Map<Seat, String> seats = new HashMap<>();
        seats.put(new Seat(1, 2), "Mina");
        System.out.println(seats.get(new Seat(1, 2)));

        Map<List<Integer>, String> risky = new HashMap<>();
        List<Integer> key = new ArrayList<>(List.of(1));
        risky.put(key, "home");
        key.add(2);
        System.out.println(risky.get(key) + " " + risky.size());
    }
}
```

Output:
```text
Mina
null 1
```

Question: You override equals in a class but not hashCode, then use it as a HashMap key. What goes wrong?
Answer: Two equal objects will usually have different hash codes, so the map looks in a different bucket and does not find the entry. Equal objects must return the same hash code, so override both together.

## Generics, wildcards and erasure
Generics let the compiler check that a `List<String>` holds only strings, so you need no casts. They are checked at compile time and then erased. At run time both lists below are just `ArrayList`, which is why you cannot write `new T()` or `instanceof List<String>` on an unknown object. A `List<Integer>` is not a `List<Number>`, because someone could then add a `Double` to it. Wildcards give back the flexibility. Use `? extends T` for a source you read from and `? super T` for a target you write to.

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    static double sum(List<? extends Number> numbers) {
        double total = 0;
        for (Number number : numbers) {
            total += number.doubleValue();
        }
        return total;
    }

    public static void main(String[] args) {
        System.out.println(sum(List.of(1, 2)) + sum(List.of(0.5, 3.0)));
        List<String> words = new ArrayList<>();
        List<Integer> counts = new ArrayList<>();
        System.out.println(words.getClass() == counts.getClass());
    }
}
```

Output:
```text
6.5
true
```

Question: Why can you not pass a List of Integer where a List of Number is expected, and what parameter type solves it for reading?
Answer: If it were allowed, the method could add a Double to a list of integers. Declare the parameter as List<? extends Number>, which lets the method read numbers but not add them.

## Streams run only when asked
A stream is a pipeline over data, not a container. Steps such as `filter` and `map` are lazy: they only describe the work. Nothing runs until a final operation, such as `toList`, `count` or `findFirst`. Items then flow through one at a time, so a short search can stop early. A stream can be used only once, and a second use throws an exception. Keep the lambdas free of side effects, because changing outside variables breaks when the stream runs in parallel. Parallel streams help only with large, CPU-heavy work on data that splits well. Measure before you use one.

```java
import java.util.stream.Stream;

public class Main {
    public static void main(String[] args) {
        Stream<String> longWords = Stream.of("ant", "horse", "cat", "zebra")
            .filter(word -> {
                System.out.println("checking " + word);
                return word.length() > 3;
            });
        System.out.println("nothing has run yet");
        System.out.println(longWords.findFirst().orElse("none"));
    }
}
```

Output:
```text
nothing has run yet
checking ant
checking horse
horse
```

Question: Why does the filter in a stream not run when you write it, and why does findFirst not check every item?
Answer: Intermediate steps are lazy and only describe the work until a final operation starts it. Items then pass through one by one, so findFirst can stop as soon as one item matches.

## Records and sealed types
A `record` is a short way to declare a class that only carries data. Java writes the constructor, accessors, `equals`, `hashCode` and `toString`. The fields are final, but a list inside a record can still change, so copy it in the constructor if that matters. A `sealed` interface names every type that may implement it. Together with pattern matching in `switch`, available since Java 21, the compiler can check that you handled each case. Leave out a `default` branch here. Then adding a new shape makes the code fail to compile until you handle it.

```java
public class Main {
    sealed interface Payment permits Card, Cash {}
    record Card(String lastDigits, int amount) implements Payment {}
    record Cash(int amount) implements Payment {}

    static String describe(Payment payment) {
        return switch (payment) {
            case Card(String digits, int amount) -> amount + " by card " + digits;
            case Cash cash -> cash.amount() + " in cash";
        };
    }

    public static void main(String[] args) {
        System.out.println(describe(new Card("0042", 15)));
        System.out.println(describe(new Cash(8)));
        System.out.println(new Cash(8).equals(new Cash(8)));
    }
}
```

Output:
```text
15 by card 0042
8 in cash
true
```

Question: What do you gain by leaving out the default branch in a switch over a sealed type?
Answer: The compiler knows every permitted type and checks that all are handled. When someone adds a new type, the switch stops compiling until it is handled. A default branch would hide the missing case.

# Advanced

## Garbage collection and memory leaks
The JVM creates objects on the heap and frees those that no live thread or static field can reach. Most objects die young, so common collectors keep a young area that is cleaned often and cheaply, and move survivors to an old area. G1 aims for a balance of throughput and short pauses, and is the usual default on servers. ZGC keeps pauses very short, in exchange for some extra CPU and memory. Garbage collection does not prevent leaks. A static map that only grows, or a listener that is never removed, keeps objects reachable forever. If memory use after each full collection keeps rising, take a heap dump and see what holds the objects.

```bash
java -Xmx512m -Xlog:gc -XX:+HeapDumpOnOutOfMemoryError -jar app.jar
jcmd 4242 GC.class_histogram
```

Question: How can a Java program leak memory when it has a garbage collector?
Answer: The collector frees only objects that cannot be reached. If a static collection, cache or listener list still refers to objects nobody needs, they stay reachable and are never freed. A heap dump shows which reference holds them.

## Visibility and the volatile keyword
A thread may not see what another thread wrote, because the compiler and the processor can reorder or keep values. The Java memory model says when a write must be visible, using the rule called happens-before. Releasing a lock happens before the next thread takes it. Writing a `volatile` field happens before a later read of it, so everything written earlier is visible too. Starting and joining a thread also give this promise. Without `volatile`, the loop below could run forever. The trap is thinking that `volatile` makes `count++` safe. That is still a read and a write, and updates can be lost.

```java
public class Main {
    static volatile boolean running = true;

    public static void main(String[] args) throws InterruptedException {
        Thread worker = new Thread(() -> {
            while (running) {
                Thread.onSpinWait();
            }
            System.out.println("worker stopped");
        });
        worker.start();
        Thread.sleep(50);
        running = false;
        worker.join();
        System.out.println("done");
    }
}
```

Output:
```text
worker stopped
done
```

Question: What does volatile guarantee, and why is it not enough for a shared counter?
Answer: It guarantees that a read sees the latest write and everything written before it. Adding one is a read followed by a write, so two threads can read the same value and lose an update. Use an AtomicInteger or a lock.

## Safe updates with ConcurrentHashMap
A plain `HashMap` used by several threads can lose data or fail in strange ways. `ConcurrentHashMap` lets many threads read without locks and locks only a small part when writing. But safe single calls do not make a safe sequence. If you call `get` and then `put`, another thread can act between them. Use the methods that do the whole step as one action: `merge`, `computeIfAbsent` and `putIfAbsent`. Keep the function you pass short, because other updates to the same area of the map wait for it. The same idea applies everywhere: protect the whole decision, not each call.

```java
import java.util.concurrent.ConcurrentHashMap;

public class Main {
    public static void main(String[] args) throws InterruptedException {
        ConcurrentHashMap<String, Integer> votes = new ConcurrentHashMap<>();
        Runnable vote = () -> {
            for (int i = 0; i < 10_000; i++) {
                votes.merge("yes", 1, Integer::sum);
            }
        };
        Thread first = new Thread(vote);
        Thread second = new Thread(vote);
        first.start();
        second.start();
        first.join();
        second.join();
        System.out.println(votes.get("yes"));
    }
}
```

Output:
```text
20000
```

Question: You replaced HashMap with ConcurrentHashMap, but get followed by put still loses updates. Why?
Answer: Each call is safe alone, but another thread can change the value between them, and then your put overwrites it. Use an atomic method such as merge or compute, which does the read and the write as one step.

## Virtual threads and thread pools
A platform thread is an operating system thread, so each one is costly and you reuse them through a pool. Virtual threads, final since Java 21, are managed by the JVM. When one waits on the network, the JVM takes it off its carrier thread and lets another run. You can have a very large number of them and write simple blocking code. They do not make calculation faster, so keep a fixed pool, about the size of the CPU count, for CPU work. Do not pool virtual threads, and protect limited resources such as database connections with a semaphore. Before Java 24, blocking inside `synchronized` could hold the carrier thread and remove the benefit.

```java
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

public class Main {
    public static void main(String[] args) {
        AtomicInteger finished = new AtomicInteger();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < 2_000; i++) {
                executor.submit(() -> {
                    Thread.sleep(20);
                    return finished.incrementAndGet();
                });
            }
        }
        System.out.println(finished.get());
    }
}
```

Output:
```text
2000
```

Question: Which kind of work gains from virtual threads, and which does not?
Answer: Work that mostly waits, such as network or database calls, gains, because a waiting virtual thread frees its carrier for others. CPU-heavy work does not, because it still needs a real processor core the whole time.
