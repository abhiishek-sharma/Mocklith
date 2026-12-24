---
title: Exceptions and generics
level: intermediate
---

## Exceptions: throw, catch and finally
A method cannot always do its job. The file is missing, the number is not a number, the account is empty. In some languages the method returns an error code, and callers forget to check it. In Java the method **throws** an **exception**: an object that describes the problem. The normal flow stops at once, and the JVM goes back through the callers until it finds one that **catches** it.

```java
public class Main {
    static int percent(String part, String whole) {
        int a = Integer.parseInt(part);
        int b = Integer.parseInt(whole);
        return a * 100 / b;
    }

    static String report(String part, String whole) {
        try {
            return percent(part, whole) + "%";
        } catch (NumberFormatException e) {
            return "not a number: " + e.getMessage();
        } catch (ArithmeticException e) {
            return "the whole is zero";
        } finally {
            System.out.println("checked " + part + "/" + whole);
        }
    }

    public static void main(String[] args) {
        System.out.println(report("3", "4"));
        System.out.println(report("x", "4"));
        System.out.println(report("3", "0"));
    }
}
```

Output:
```text
checked 3/4
75%
checked x/4
not a number: For input string: "x"
checked 3/0
the whole is zero
```

- `try` holds the code that may fail. After an exception, the rest of the block is skipped.
- Each `catch` names a type. The first one that fits handles the exception, and then the program continues after the whole statement.
- `finally` runs in every case: after success, after a `catch`, and also when an exception leaves the method. It even runs before the `return` takes effect, as you can see from the order of the lines.

You throw one yourself with `throw new IllegalArgumentException("age must be positive")`. No statement after a `throw` in the same block can run, and the compiler rejects code there.

### The family of exceptions

All of them are objects under `Throwable`.

- **Error**: serious problems of the JVM, such as `OutOfMemoryError` and `StackOverflowError`. Do not catch them in normal code.
- **Exception**: problems that a program may handle. The compiler checks these, except for the next group.
- **RuntimeException**: a subclass of `Exception`, mostly for mistakes in the code. The compiler does not force you to handle them.

| Exception | Usual cause |
|---|---|
| `NullPointerException` | a method or field used on `null` |
| `IndexOutOfBoundsException` | a wrong index in a list, array or text |
| `IllegalArgumentException` | a parameter with a value that makes no sense |
| `IllegalStateException` | the object is not ready for this call |
| `ClassCastException` | a cast to a type that the object does not have |
| `NumberFormatException` | text that is not a number |
| `UnsupportedOperationException` | for example a change to an unmodifiable list |
| `IOException` | files or network, checked by the compiler |

A `catch` also fits all subtypes of its type, so put the special ones first. `catch (Exception e)` above `catch (IOException e)` does not compile. To handle two types in the same way, write `catch (IOException | NumberFormatException e)`.

### Reading a stack trace

An exception that nobody catches ends its thread and prints a **stack trace**.

```text
Exception in thread "main" java.lang.IllegalStateException: cannot load order 7
    at OrderService.load(OrderService.java:21)
    at Main.main(Main.java:8)
Caused by: java.lang.NumberFormatException: For input string: "7a"
    at java.base/java.lang.Integer.parseInt(Integer.java:652)
    at OrderService.load(OrderService.java:18)
    ... 1 more
```

Read it in this order. The first line gives the type and the message. The lines with `at` list the calls, the newest on top. If there is a `Caused by`, go to the last one, since it names the original problem. Then find the first line there that belongs to your own code: here `OrderService.java`, line 18.

### Mistakes with finally

A `return` inside `finally` replaces the result of the `try` and silently drops an exception that was on its way. Never do it. A `throw` in `finally` has the same effect. Use `finally` only for cleaning up, and prefer the statement for closing resources, which the next lesson shows.

`finally` does not run if the JVM stops, for example through `System.exit` or a killed process.

### Exercise

Write `lookup(int[] values, String index)`. It returns the value at the index as text. It returns `"bad index"` if the text is not a number, and `"out of range"` if the number is too large or negative.

### Solution

```java
public class Main {
    static String lookup(int[] values, String index) {
        int position;
        try {
            position = Integer.parseInt(index);
        } catch (NumberFormatException e) {
            return "bad index";
        }
        if (position < 0 || position >= values.length) {
            return "out of range";
        }
        return String.valueOf(values[position]);
    }

    public static void main(String[] args) {
        int[] values = {5, 8, 13};
        System.out.println(lookup(values, "2"));
        System.out.println(lookup(values, "two"));
        System.out.println(lookup(values, "3"));
    }
}
```

Output:
```text
13
bad index
out of range
```

Text can only be checked by trying to parse it. The range can be checked with a simple `if`, which is clearer and cheaper than catching `ArrayIndexOutOfBoundsException`.

### Key points

- `throw` stops the normal flow, and the nearest `catch` that fits handles the exception.
- `finally` runs after success and after failure.
- Put special exception types above general ones.
- In a stack trace, look for the last `Caused by` and the first line of your own code.
- Never return from `finally`.

### Questions

Question: What is the difference between an Error and an Exception?
Answer: An Error is a serious problem of the JVM, such as running out of memory, which a program normally cannot repair. An Exception is a problem that a program may expect and handle. Both extend Throwable.

Question: A try block returns 1 and its finally block returns 2. What does the method return?
Answer: 2. The finally block runs before the return takes effect, and its own return replaces the first one. It would also swallow an exception, so returning from finally is a mistake.

Question: Does finally always run?
Answer: It runs whenever control leaves the try block, whether normally, by return or by an exception. It does not run if the JVM ends, for example through System.exit or a crash, or if the code in try never finishes.

Question: What is the difference between throw and throws?
Answer: `throw` is a statement that throws one exception object now. `throws` is part of a method declaration and tells callers which exceptions the method may let through.

## Checked exceptions, your own types and closing resources
Java divides exceptions into two groups, and choosing well between them is part of good design.

A **checked exception** must be caught or declared. `IOException` is one. If a method reads a file, it either handles the problem or says `throws IOException`, and then its caller has to decide. The compiler enforces this, because the caller can often do something: ask for another file, or use a default.

An **unchecked exception** is a `RuntimeException` or a subclass. Nothing must be declared. It usually means that the code is wrong, such as a `null` where none is allowed, and the fix is to change the code.

| Point | Checked | Unchecked |
|---|---|---|
| Extends | `Exception`, but not `RuntimeException` | `RuntimeException` |
| Compiler | forces catch or `throws` | says nothing |
| Meaning | an outside problem that a caller may handle | mostly a mistake in the code |
| Examples | `IOException`, `SQLException` | `NullPointerException`, `IllegalStateException` |

In modern code, most libraries and frameworks use unchecked exceptions, because checked ones spread through every signature and do not work well with lambdas. Choose a checked one only when the direct caller can really react.

### Your own exception type

Write your own type when a caller needs to tell your problem apart from others, or needs data about it.

```java
public class Main {
    static class OrderNotFoundException extends RuntimeException {
        private final int orderId;

        OrderNotFoundException(int orderId, Throwable cause) {
            super("no order with id " + orderId, cause);
            this.orderId = orderId;
        }

        int orderId() {
            return orderId;
        }
    }

    static String load(int id) {
        try {
            throw new java.io.IOException("connection reset");
        } catch (java.io.IOException e) {
            throw new OrderNotFoundException(id, e);
        }
    }

    public static void main(String[] args) {
        try {
            load(7);
        } catch (OrderNotFoundException e) {
            System.out.println(e.getMessage() + ", id " + e.orderId());
            System.out.println("cause: " + e.getCause().getMessage());
        }
    }
}
```

Output:
```text
no order with id 7, id 7
cause: connection reset
```

`load` translates a low level problem into one that fits its own level. It passes the original as the **cause**. Without that, the log would never show the broken connection, and somebody would search for hours.

### Closing resources

Files, sockets and database connections must be closed, also after an error. The operating system allows only a limited number of them. The statement **try-with-resources** closes them for you. It works with everything that implements `AutoCloseable`.

```java
public class Main {
    static class Connection implements AutoCloseable {
        private final String name;

        Connection(String name) {
            this.name = name;
            System.out.println("open " + name);
        }

        void query() {
            throw new IllegalStateException("query failed on " + name);
        }

        @Override
        public void close() {
            System.out.println("close " + name);
            throw new IllegalStateException("close failed on " + name);
        }
    }

    public static void main(String[] args) {
        try (Connection first = new Connection("a");
             Connection second = new Connection("b")) {
            second.query();
        } catch (IllegalStateException e) {
            System.out.println("caught: " + e.getMessage());
            for (Throwable hidden : e.getSuppressed()) {
                System.out.println("also: " + hidden.getMessage());
            }
        }
    }
}
```

Output:
```text
open a
open b
close b
close a
caught: query failed on b
also: close failed on b
also: close failed on a
```

Three details matter here. Resources are closed in the reverse order. They are closed before the `catch` block runs. And if closing fails as well, the first exception stays the main one and the others are attached as **suppressed** exceptions. With a handwritten `finally`, the error from `close` would replace the real one.

### Good habits

- Catch an exception only where you can do something useful. Otherwise let it pass.
- Never leave a `catch` block empty. It hides the problem and turns a clear failure into a strange one later.
- Log an exception or throw it on, not both. Doing both fills the log with copies.
- Pass the exception object to the logger, not only its message, so that the stack trace is kept.
- Write messages with the values that matter: `"no order with id 7"`, not `"error"`. Leave out passwords and tokens.
- Do not use exceptions for normal decisions, such as ending a loop. Creating one is slow, because it records the stack.
- Put one general handler at the edge of the program, for example around each web request, that logs the problem and returns a plain error.

> `InterruptedException` is special. It asks your thread to stop. If you catch it and cannot throw it on, call `Thread.currentThread().interrupt()`. The concurrency chapter explains why.

### Exercise

Write `retry(int times, Task task)`, where `Task` is an interface with `String run() throws Exception`. It returns the first successful result. After the last failure it throws an `IllegalStateException` with the number of tries in the message and the last problem as the cause.

### Solution

```java
public class Main {
    interface Task {
        String run() throws Exception;
    }

    static class FailsTwice implements Task {
        private int calls = 0;

        public String run() throws Exception {
            calls++;
            if (calls <= 2) {
                throw new java.io.IOException("try " + calls + " failed");
            }
            return "done on try " + calls;
        }
    }

    static String retry(int times, Task task) {
        Exception last = null;
        for (int i = 0; i < times; i++) {
            try {
                return task.run();
            } catch (Exception e) {
                last = e;
            }
        }
        throw new IllegalStateException("failed after " + times + " tries", last);
    }

    public static void main(String[] args) {
        System.out.println(retry(3, new FailsTwice()));
        try {
            retry(2, new FailsTwice());
        } catch (IllegalStateException e) {
            System.out.println(e.getMessage() + ": " + e.getCause().getMessage());
        }
    }
}
```

Output:
```text
done on try 3
failed after 2 tries: try 2 failed
```

`return` inside the `try` ends the loop on success. Real code would wait a little longer after each failure and retry only problems that can pass, such as a timeout.

### Key points

- Checked exceptions must be caught or declared, and unchecked ones need not.
- Pass the original exception as the cause when you throw another one.
- Try-with-resources closes in reverse order and keeps the first error.
- An exception from `close` is attached as a suppressed exception.
- Catch only where you can react, and never leave the block empty.

### Questions

Question: What is the difference between a checked and an unchecked exception, and when does each fit?
Answer: The compiler makes you catch or declare a checked exception, which fits outside problems that the caller can handle, such as a missing file. Unchecked exceptions extend RuntimeException, need no declaration and usually signal a mistake in the code.

Question: What happens when both the body and close throw in a try-with-resources statement?
Answer: The exception from the body is thrown, and the one from close is added to it as a suppressed exception, which you can read with getSuppressed. With an ordinary finally block, the second would replace the first.

Question: Why is catching Exception everywhere a bad idea?
Answer: It also catches mistakes such as NullPointerException and hides them, and the program goes on in an unknown state. Catch the specific types you can handle, and keep one general handler at the edge that logs the rest.

Question: You wrap an SQLException in your own exception and later the log does not show the database error. What was forgotten?
Answer: The original exception was not passed as the cause. Give it to the constructor of the new exception, and the stack trace will contain a "Caused by" part with the real problem.

## Generic classes and methods
Before generics, a list held plain objects. You could put a number into a list of names, and the program failed much later, at a cast far away from the mistake. **Generics** let a type take other types as parameters. `List<String>` is a list of strings, and the compiler rejects anything else.

You use generics all the time with collections. You can write them too.

```java
public class Main {
    static class Pair<A, B> {
        private final A first;
        private final B second;

        Pair(A first, B second) {
            this.first = first;
            this.second = second;
        }

        A first() {
            return first;
        }

        Pair<B, A> swapped() {
            return new Pair<>(second, first);
        }

        static <T> Pair<T, T> twice(T value) {
            return new Pair<>(value, value);
        }
    }

    public static void main(String[] args) {
        Pair<String, Integer> stock = new Pair<>("lamp", 7);
        String name = stock.first();
        int count = stock.swapped().first();
        System.out.println(name + " " + count);
        System.out.println(Pair.twice(3).first() + 1);
    }
}
```

Output:
```text
lamp 7
4
```

- `A` and `B` are **type parameters**. They stand for types that the user of the class chooses. Names are usually one capital letter: `T` for a type, `E` for an element, `K` and `V` for key and value, `R` for a result.
- `new Pair<>("lamp", 7)` uses the **diamond** `<>`. The compiler works out the types.
- `swapped` returns a pair with the types exchanged, and the compiler follows that. No cast is needed.
- `static <T> Pair<T, T> twice(T value)` is a **generic method**. Its own type parameter stands before the return type. A static method cannot use `A` or `B`, because these belong to objects.

Type arguments must be reference types. `Pair<int, int>` does not compile, so you write `Pair<Integer, Integer>`, and boxing does the rest.

### Limiting a type parameter

Inside a generic class you know nothing about `T`, so you can only call the methods of `Object`. A **bound** promises more.

```java
import java.util.List;

public class Main {
    static <T extends Comparable<T>> T largest(List<T> items) {
        if (items.isEmpty()) {
            throw new IllegalArgumentException("no items");
        }
        T best = items.get(0);
        for (T item : items) {
            if (item.compareTo(best) > 0) {
                best = item;
            }
        }
        return best;
    }

    public static void main(String[] args) {
        System.out.println(largest(List.of(4, 9, 2)));
        System.out.println(largest(List.of("pear", "apple", "plum")));
    }
}
```

Output:
```text
9
plum
```

`T extends Comparable<T>` means: any type whose objects can be compared with each other. `extends` is used for classes and interfaces here. Several bounds are joined with `&`, as in `<T extends Number & Comparable<T>>`. A call with a list of objects that cannot be compared does not compile, which is the whole point.

### Generic interfaces

Interfaces take type parameters in the same way. `Comparable<T>`, `Iterable<T>` and `Function<T, R>` are examples from the library. A class can fix the type, or stay generic itself.

```java
interface Store<K, V> {
    void save(K key, V value);

    V find(K key);
}

class UserStore implements Store<Integer, String> { /* keys are Integer */ }

class MemoryStore<K, V> implements Store<K, V> { /* still open */ }
```

### Raw types

`List names = new ArrayList();` without type arguments is a **raw type**. It exists only so that code from before Java 5 still compiles. The compiler gives a warning and stops checking, so a wrong object can slip in and cause a `ClassCastException` elsewhere. Never use raw types in new code. If you really do not know the type, write `List<?>`, which the next lesson explains.

Take warnings about "unchecked" operations seriously. If you have proved that a cast is safe, put `@SuppressWarnings("unchecked")` on that one line with a comment that says why.

### When to write generic code

Write a generic class when the same logic works for any type and the caller should get their own type back: containers, caches, results. If your method only calls one interface, a normal parameter of that interface type is simpler. `void print(Shape shape)` needs no `<T extends Shape>`.

### Exercise

Write a generic class `Box<T>` for a value that may be missing. It has the methods `isEmpty()` and `orElse(T other)`, and two static methods, `Box.of(value)` and `Box.empty()`. `Box.of("tea").orElse("milk")` is `tea`.

### Solution

```java
public class Main {
    static final class Box<T> {
        private final T value;

        private Box(T value) {
            this.value = value;
        }

        static <T> Box<T> of(T value) {
            return new Box<>(java.util.Objects.requireNonNull(value));
        }

        static <T> Box<T> empty() {
            return new Box<>(null);
        }

        boolean isEmpty() {
            return value == null;
        }

        T orElse(T other) {
            return isEmpty() ? other : value;
        }
    }

    public static void main(String[] args) {
        System.out.println(Box.of("tea").orElse("milk"));
        Box<String> none = Box.empty();
        System.out.println(none.orElse("milk") + " " + none.isEmpty());
    }
}
```

Output:
```text
tea
milk true
```

The `T` of a static method is a new type parameter that only happens to have the same name. In `Box<String> none = Box.empty()`, the compiler takes the type from the variable on the left.

### Key points

- Generics let the compiler check element types, so wrong values are found early and casts disappear.
- A generic method declares its own type parameter before the return type.
- A bound such as `T extends Comparable<T>` lets you call methods on `T`.
- Type arguments are reference types, never primitives.
- Do not use raw types, because they switch the checks off.

### Questions

Question: What problem do generics solve?
Answer: They move type errors from run time to compile time. A List<String> can only receive strings, and get returns a String without a cast. Without generics a wrong element is found only when some later cast fails.

Question: Why does `List<int>` not compile?
Answer: Generic code works with references inside, and a primitive is not an object. Use the wrapper, List<Integer>, and let boxing convert. For large amounts of numbers an int array avoids the cost of boxing.

Question: What does `<T extends Comparable<T>>` mean?
Answer: T can be any type whose objects can be compared with objects of the same type. The bound lets the method call compareTo, and the compiler rejects calls with types that have no natural order.

Question: Why can a static method not use the type parameter of its class?
Answer: The type parameter is chosen for each use of the class, such as Box<String>, while a static method belongs to the class as a whole. So the method must declare its own type parameter.

## Wildcards and type erasure
This code looks reasonable and does not compile:

```java
List<Integer> whole = new ArrayList<>(List.of(1, 2));
List<Number> numbers = whole;   // error: incompatible types
```

An `Integer` is a `Number`, but a `List<Integer>` is not a `List<Number>`. If it were allowed, `numbers.add(2.5)` would put a `Double` into a list of integers. Generic types are **invariant**: different type arguments mean unrelated types, whatever the relation of the arguments is.

But then a method `sum(List<Number> numbers)` cannot be called with your `List<Integer>`, although summing is harmless. **Wildcards** give the flexibility back.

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

    static void addSmall(List<? super Integer> target) {
        target.add(1);
        target.add(2);
    }

    public static void main(String[] args) {
        System.out.println(sum(List.of(1, 2)) + sum(List.of(0.5, 3.0)));
        List<Number> mixed = new ArrayList<>(List.of(9.5));
        addSmall(mixed);
        System.out.println(mixed);
    }
}
```

Output:
```text
6.5
[9.5, 1, 2]
```

- `List<? extends Number>` is a list of some unknown type that is a `Number` or below. You can read numbers from it. You cannot add anything except `null`, because the compiler does not know which type it really holds.
- `List<? super Integer>` is a list of some type that is `Integer` or above. You can add integers. When you read, you only know that you get an `Object`.
- `List<?>` is a list of anything. Use it when the type does not matter, for example to call `size()`.

The rule to remember is **producer extends, consumer super**. If the parameter produces values that you read, use `extends`. If it consumes values that you write, use `super`. If it does both, use neither.

```java
static <T> void copy(List<? extends T> from, List<? super T> to) {
    for (T item : from) {
        to.add(item);
    }
}
```

Use wildcards in parameters, not in return types. A caller who gets a `List<? extends Number>` has to live with the unknown type.

### Type erasure

Generics are checked by the compiler and then removed. In the bytecode, `T` becomes `Object`, or its first bound, and the compiler adds the casts for you. This is **type erasure**. It was done so that old code and new code could work together.

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    @SuppressWarnings({"unchecked", "rawtypes"})
    public static void main(String[] args) {
        List<String> words = new ArrayList<>();
        List<Integer> counts = new ArrayList<>();
        System.out.println(words.getClass() == counts.getClass());

        List raw = words;
        raw.add(42);
        System.out.println(words.size());
        try {
            String first = words.get(0);
            System.out.println(first);
        } catch (ClassCastException e) {
            System.out.println("the hidden cast failed");
        }
    }
}
```

Output:
```text
true
1
the hidden cast failed
```

The raw variable put a number into a list of strings, and nothing complained when it happened. The failure came later, at the cast that the compiler had added. This state is called **heap pollution**, and it is why raw types are dangerous.

Erasure explains a list of limits:

| Not possible | Why | What to do |
|---|---|---|
| `new T()` | the class is not known at run time | pass a `Supplier<T>` or a `Class<T>` |
| `new T[10]` | arrays need the real type at run time | use a `List<T>` |
| `x instanceof List<String>` on an `Object` | the argument is gone | test with `List<?>` |
| overloads `f(List<String>)` and `f(List<Integer>)` | both become `f(List)` | use two names |
| `catch (MyError<T> e)` | exceptions cannot be generic | a normal field |

Some generic information does survive in class files: the declarations of fields, methods and superclasses. Libraries that turn JSON into objects use this. That is why they ask you to pass something like `new TypeReference<List<User>>() {}`. The small anonymous class carries the full type in its declaration.

### Arrays are different

Arrays are **covariant**: an `Integer[]` can be used as a `Number[]`. The price is a check at run time. Storing a `Double` through that variable throws `ArrayStoreException`. Generics find the same mistake when you compile, so lists are the safer choice.

### Exercise

Write `moveMatching(from, to, wanted)`. It moves all items that are equal to `wanted` from one list to another. It must accept a `List<Integer>` as the source and a `List<Object>` as the target. Choose the wildcards.

### Solution

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    static <T> void moveMatching(
            List<? extends T> from, List<? super T> to, T wanted) {
        for (int i = from.size() - 1; i >= 0; i--) {
            if (from.get(i).equals(wanted)) {
                to.add(from.get(i));
                from.remove(i);
            }
        }
    }

    public static void main(String[] args) {
        List<Integer> numbers = new ArrayList<>(List.of(5, 3, 5, 8));
        List<Object> found = new ArrayList<>(List.of("fives"));
        moveMatching(numbers, found, 5);
        System.out.println(numbers + " " + found);
    }
}
```

Output:
```text
[3, 8] [fives, 5, 5]
```

`from` produces items, so it has `extends`. `to` consumes them, so it has `super`. Removing from a list with `? extends` is allowed, since only adding could break the type. The loop runs backwards so that removing an item does not move the ones still to be checked.

### Key points

- `List<Integer>` is not a `List<Number>`, because someone could then add a wrong number.
- Producer extends, consumer super.
- You cannot add to a `List<? extends T>`, and you read only `Object` from a `List<? super T>`.
- Generics are erased at run time, so all lists share one class.
- Erasure forbids `new T()`, `new T[n]` and overloads that differ only in type arguments.

### Questions

Question: Why can you not pass a List of Integer where a List of Number is expected, and what parameter type solves it for reading?
Answer: If it were allowed, the method could add a Double to a list of integers. Declare the parameter as List<? extends Number>. The method can then read numbers but not add them.

Question: What does "producer extends, consumer super" mean?
Answer: If a parameter gives you values, declare it with `? extends T`, so that lists of subtypes are accepted. If you put values into it, declare it with `? super T`, so that lists of supertypes are accepted. If you do both, use the exact type.

Question: What is type erasure, and name one effect of it.
Answer: The compiler checks generic types and then removes them, replacing T with Object or its bound and adding casts. As a result a List<String> and a List<Integer> have the same class at run time, and you cannot write new T() or test instanceof T.

Question: What is the difference between List<Object> and List<?>?
Answer: List<Object> is a list into which any object can be put, and a List<String> cannot be used as one. List<?> is a list of one unknown type, so every list fits, but you cannot add anything except null.
