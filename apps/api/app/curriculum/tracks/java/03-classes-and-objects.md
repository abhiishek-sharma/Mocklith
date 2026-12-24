---
title: Classes and objects
level: basic
---

## Classes, objects and constructors
Imagine a program for a small bank. Without classes you would keep a list of owners, a list of balances and a list of limits, and hope that the three stay in the same order. A **class** puts data that belongs together in one type, together with the code that works on it. An **object** is one concrete item made from the class.

```java
class Account {
    String owner;
    long cents;

    Account(String owner, long cents) {
        this.owner = owner;
        this.cents = cents;
    }

    void deposit(long amount) {
        cents += amount;
    }
}

public class Main {
    public static void main(String[] args) {
        Account rent = new Account("Asha", 5_000);
        Account savings = new Account("Ben", 0);
        rent.deposit(250);
        System.out.println(rent.owner + " " + rent.cents);
        System.out.println(savings.owner + " " + savings.cents);
    }
}
```

Output:
```text
Asha 5250
Ben 0
```

- `owner` and `cents` are **fields**. Every object has its own copy of them.
- `Account(String owner, long cents)` is a **constructor**. It has the name of the class and no return type. It runs when the object is made and gives the fields their first values.
- `deposit` is an **instance method**. It has no `static`, so you call it on an object, and `cents` inside it is the field of that object.
- `new Account(...)` reserves memory, runs the constructor and gives back a reference.
- `this` is the current object. In the constructor the parameter hides the field with the same name, so `this.owner` says that you mean the field.

A file can hold several classes, but only one of them can be `public`. In real projects each class has its own file.

### Default values and the default constructor

A field that you do not set gets a default: `0`, `false` or `null`. This differs from local variables, which have no value until you assign one.

If you write no constructor, the compiler adds one without parameters. As soon as you write any constructor, that free one is gone. This surprises people when a framework needs an empty constructor and the class no longer has it.

### Several constructors

```java
class Parcel {
    final String city;
    final int grams;
    final boolean express;

    Parcel(String city, int grams, boolean express) {
        if (grams <= 0) {
            throw new IllegalArgumentException("grams must be positive: " + grams);
        }
        this.city = city;
        this.grams = grams;
        this.express = express;
    }

    Parcel(String city, int grams) {
        this(city, grams, false);
    }
}

public class Main {
    public static void main(String[] args) {
        Parcel parcel = new Parcel("Pune", 800);
        System.out.println(parcel.city + " " + parcel.express);
        try {
            new Parcel("Oslo", -1);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());
        }
    }
}
```

Output:
```text
Pune false
grams must be positive: -1
```

`this(...)` calls another constructor of the same class, so the check exists only once. In Java 21 it must be the first statement. Java 25 allows statements before it, as long as they do not use the new object.

The constructor refuses bad values. This is a strong habit: if an object cannot be made in a wrong state, no other code has to check it again. The `final` fields must be set in every constructor and never change afterwards.

When a constructor has many parameters, calls become hard to read, for example `new Parcel("Pune", 800, true, false, null)`. A **static factory method** with a good name helps: `Parcel.express("Pune", 800)`. For many optional values people use a **builder**, a helper object that collects the values one by one and then makes the result.

### The life of an object

An object lives as long as the program can reach it through some variable or field. You never free it yourself. When no reference leads to it any more, the **garbage collector** may take its memory back. A later chapter explains how.

> Do not do heavy work in a constructor, such as opening a network connection. It makes the class hard to test, and an error leaves a half made object.

### Exercise

Write a class `Counter` with a start value, a method `next()` that returns the current value and then adds one, and a second constructor without parameters that starts at 1. Two counters must not affect each other.

### Solution

```java
class Counter {
    private int value;

    Counter(int start) {
        value = start;
    }

    Counter() {
        this(1);
    }

    int next() {
        return value++;
    }
}

public class Main {
    public static void main(String[] args) {
        Counter a = new Counter();
        Counter b = new Counter(100);
        a.next();
        System.out.println(a.next() + " " + b.next());
    }
}
```

Output:
```text
2 100
```

`value` is an instance field, so each object counts alone. `private` hides it from other classes, which is the topic of the next lesson. `value++` returns the old value and then adds one, exactly what the task asks for.

### Key points

- A class describes the fields and methods, and each object has its own field values.
- A constructor has no return type and runs once, when `new` makes the object.
- The free empty constructor disappears when you write your own.
- `this(...)` lets one constructor reuse another.
- Check values in the constructor, so that a wrong object can never exist.

### Questions

Question: What is the difference between a class and an object?
Answer: A class is the description: its fields, methods and constructors. An object is one instance of it in memory with its own field values. One class can have any number of objects.

Question: You add a constructor with parameters, and other code that calls `new Order()` stops compiling. Why?
Answer: The compiler adds an empty constructor only when the class has none. Your new constructor removed it. Add an empty constructor yourself if it still makes sense, or change the callers.

Question: What happens if you write `void Account(String owner)` by mistake?
Answer: With a return type it is an ordinary method that happens to have the name of the class. It is not a constructor, so `new Account("Asha")` does not compile.

Question: Why would you use a static factory method instead of a constructor?
Answer: It has a name, so the call says what it makes. It can return an existing object instead of a new one, and it can return a subtype. `List.of` and `Integer.valueOf` are examples.

## Access control, packages and static members
If every part of a program can change every field, you cannot know who broke a balance. **Encapsulation** means that a class keeps its data to itself and offers methods that keep it correct. Java supports this with **access modifiers**.

| Modifier | Same class | Same package | Subclass elsewhere | Everyone |
|---|---|---|---|---|
| `private` | yes | no | no | no |
| none (package-private) | yes | yes | no | no |
| `protected` | yes | yes | yes | no |
| `public` | yes | yes | yes | yes |

Start with the smallest access that works. Make fields `private`. Every `public` member is a promise that other code will depend on.

```java
class Wallet {
    private long cents;

    long getCents() {
        return cents;
    }

    void spend(long amount) {
        if (amount <= 0 || amount > cents) {
            throw new IllegalArgumentException("cannot spend " + amount);
        }
        cents -= amount;
    }

    void add(long amount) {
        cents = Math.addExact(cents, amount);
    }
}

public class Main {
    public static void main(String[] args) {
        Wallet wallet = new Wallet();
        wallet.add(1_000);
        wallet.spend(300);
        System.out.println(wallet.getCents());
    }
}
```

Output:
```text
700
```

No code outside can make the balance negative. Notice that there is no `setCents`. A setter for every field gives the data away again. Offer actions that mean something, such as `spend`, and add getters only where they are needed. `private` works for each class, not for each object: a method of `Wallet` may read the private field of another `Wallet`.

### Packages and imports

A **package** groups classes and prevents name clashes. It matches the folders: a class in the package `com.example.shop` is in the folder `com/example/shop`.

```java
package com.example.shop;

import java.util.List;
import static java.lang.Math.max;

public class Basket {
    private List<String> items = List.of();

    int shownItems() {
        return max(items.size(), 1);
    }
}
```

`package` is the first line. `import` lets you write the short name `List` instead of `java.util.List`. It loads nothing and costs nothing at run time. `import static` does the same for static members. The classes of `java.lang`, such as `String` and `Math`, need no import. If two imported classes share a name, use the full name for one of them.

### Static members

A `static` member belongs to the class, not to an object. There is one copy for all.

```java
class Ticket {
    static final int MAX_SEATS = 3;
    private static int sold = 0;
    final int number;

    Ticket() {
        if (sold == MAX_SEATS) {
            throw new IllegalStateException("sold out");
        }
        number = ++sold;
    }

    static int left() {
        return MAX_SEATS - sold;
    }
}

public class Main {
    public static void main(String[] args) {
        new Ticket();
        Ticket second = new Ticket();
        System.out.println(second.number + " " + Ticket.left());
    }
}
```

Output:
```text
2 1
```

`static final` makes a constant. `sold` is shared by all tickets. `left()` is a static method, so you call it on the class. It has no `this`, so it cannot read `number`, which belongs to one object. That explains the common error `non-static method cannot be referenced from a static context` in `main`.

Use static methods for helpers that need no state, such as `Math.max`. Be careful with static fields that can change. Every part of the program shares them, tests influence each other, and several threads can damage them.

### The order of initialization

When a class is used for the first time, its static fields and `static { }` blocks run once, from top to bottom. For each new object the instance fields and `{ }` blocks run from top to bottom, and then the rest of the constructor. If a parent class exists, its parts run first. An exception inside a static block makes the class unusable: the first use throws `ExceptionInInitializerError`, and later uses throw `NoClassDefFoundError`.

### Classes inside classes

A class can be declared inside another one.

- A **static nested class** is a normal class with a longer name, such as `Map.Entry`. Use it for a small helper that belongs to its outer class.
- An **inner class** has no `static`. Each of its objects holds a hidden reference to an object of the outer class, so it can read the outer fields.

That hidden reference keeps the outer object in memory as long as the inner one lives. So make a nested class `static` unless it really needs the outer object.

### Exercise

Write a class `IdMaker` with a static method `next(String prefix)` that returns `A-1`, `A-2` and so on, with one counter shared by the whole program. Nobody should be able to make an `IdMaker` object or change the counter.

### Solution

```java
final class IdMaker {
    private static int last = 0;

    private IdMaker() {
    }

    static String next(String prefix) {
        last++;
        return prefix + "-" + last;
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(IdMaker.next("A"));
        System.out.println(IdMaker.next("B"));
    }
}
```

Output:
```text
A-1
B-2
```

The private constructor blocks `new IdMaker()`. This is the usual form of a utility class. With several threads this counter would not be safe, and the concurrency chapter shows `AtomicInteger` for that case.

### Key points

- Make fields private and offer methods that keep the data correct.
- No modifier means that the member is visible in its own package only.
- `protected` is visible in the package and in subclasses.
- A static member belongs to the class, and static code has no `this`.
- Prefer a static nested class, because an inner class keeps its outer object alive.

### Questions

Question: What is the difference between protected and no modifier at all?
Answer: Both are visible in the same package. A protected member is also visible in subclasses in other packages, and a member without a modifier is not.

Question: Why can a static method not use an instance field directly?
Answer: A static method belongs to the class and is called without an object, so there is no `this`. It would not know whose field to read. It can use the field of an object that it gets as a parameter.

Question: What is the difference between a static nested class and an inner class?
Answer: An inner class object is tied to an object of the outer class through a hidden reference and can use its fields. A static nested class has no such link and can be created alone. The link can keep the outer object in memory longer than expected, so static is the better default.

Question: Does a class with private fields plus a getter and setter for each one have good encapsulation?
Answer: Not really. Every caller can still put any value in any field, so the class cannot protect its rules. It is better to offer actions such as spend or cancel that check the rules and change the fields together.

## Objects in detail: equals, hashCode and toString
Every class in Java has `Object` as its first ancestor. So every object has the methods `equals`, `hashCode` and `toString`. The versions in `Object` are simple: `equals` is the same as `==`, `hashCode` gives a number that is tied to the identity of the object, and `toString` gives the class name and that number. For a class that represents a value, such as a point or an amount of money, that is not what you want.

```java
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

final class Seat {
    private final char row;
    private final int number;

    Seat(char row, int number) {
        this.row = row;
        this.number = number;
    }

    @Override
    public boolean equals(Object other) {
        if (this == other) {
            return true;
        }
        return other instanceof Seat seat
            && row == seat.row
            && number == seat.number;
    }

    @Override
    public int hashCode() {
        return Objects.hash(row, number);
    }

    @Override
    public String toString() {
        return row + "" + number;
    }
}

public class Main {
    public static void main(String[] args) {
        Set<Seat> taken = new HashSet<>();
        taken.add(new Seat('C', 7));
        System.out.println(taken.contains(new Seat('C', 7)));
        System.out.println(taken);
    }
}
```

Output:
```text
true
[C7]
```

`@Override` tells the compiler that you mean to replace a method of the parent. If the signature is wrong, for example `equals(Seat other)`, the compiler reports it. Without the annotation you would have an overload that collections never call.

`other instanceof Seat seat` is true when `other` is a `Seat`, and it also declares the variable `seat` with that type. It is false for `null`, so no extra check is needed.

### The contract of equals

Code everywhere trusts these rules for objects that are not `null`:

1. `x.equals(x)` is true.
2. `x.equals(y)` gives the same answer as `y.equals(x)`.
3. If x equals y and y equals z, then x equals z.
4. The answer stays the same as long as the objects do not change.
5. `x.equals(null)` is false.

The second rule often breaks with inheritance. If a `ColoredSeat` extends `Seat` and also compares its color, then a plain seat can equal a colored one but not the other way round. The simple solution is to make value classes `final`, as here.

### The contract of hashCode

A **hash code** is an `int` that a hash based collection uses to find an object quickly.

- Equal objects must have equal hash codes.
- Objects that are not equal may have the same hash code. That is allowed, only slower.
- The hash code must not change while the object is in a collection.

If you override only `equals`, two equal seats usually get different hash codes. The set then looks in the wrong place and answers `false`. So always override both, and use the same fields in both.

```java
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class Main {
    static class Tag {
        String name;

        Tag(String name) {
            this.name = name;
        }

        @Override
        public boolean equals(Object other) {
            return other instanceof Tag tag && name.equals(tag.name);
        }

        @Override
        public int hashCode() {
            return Objects.hashCode(name);
        }
    }

    public static void main(String[] args) {
        Tag tag = new Tag("new");
        Set<Tag> tags = new HashSet<>();
        tags.add(tag);
        tag.name = "sale";
        System.out.println(tags.contains(tag) + " " + tags.size());
    }
}
```

Output:
```text
false 1
```

The set still holds the object, but it cannot find it, because the hash code changed after the object was stored. So fields used in `equals` should be `final`.

### toString

`toString` is for people: log lines, debuggers and error messages. Include the values that identify the object. Do not include passwords or personal data, because this text ends up in logs. Do not let other code parse it.

### Records do this for you

Since Java 16 a **record** writes all three methods from its fields: `record Seat(char row, int number) {}`. The next chapter covers records. Interviews still ask you to write `equals` and `hashCode` by hand, and in real code you need them for classes that cannot be records.

For an object with an identity of its own, such as a service or a running task, do not override `equals`. Two different tasks are two things, even if their fields match.

### Other methods of Object

| Method | What to know |
|---|---|
| `getClass()` | the real class of the object |
| `clone()` | a protected, shallow copy with awkward rules, so prefer a copy constructor |
| `finalize()` | deprecated for removal, never use it |
| `wait()`, `notify()` | old tools for threads, covered under concurrency |

> For `double` fields, compare with `Double.compare(a, b) == 0` inside `equals`. The operator `==` says that NaN, the result of a calculation such as 0.0 / 0, is different from itself, and that breaks the first rule.

### Exercise

Write `equals` and `hashCode` for a class `Email` with one `String` field. Two emails are equal when they match without looking at case. Show that a `HashSet` keeps only one of `A@example.com` and `a@example.com`.

### Solution

```java
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

final class Email {
    private final String value;

    Email(String value) {
        this.value = value.toLowerCase(Locale.ROOT);
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof Email email && value.equals(email.value);
    }

    @Override
    public int hashCode() {
        return value.hashCode();
    }
}

public class Main {
    public static void main(String[] args) {
        Set<Email> emails = new HashSet<>();
        for (String text : List.of("A@example.com", "a@example.com")) {
            emails.add(new Email(text));
        }
        System.out.println(emails.size());
    }
}
```

Output:
```text
1
```

The constructor brings the value into one form, so both methods stay simple and always agree. Using `equalsIgnoreCase` in `equals` while hashing the original text would break the contract.

### Key points

- `equals` in `Object` compares identity, so value classes must override it.
- Override `equals` and `hashCode` together, with the same fields.
- Equal objects must have equal hash codes, but not the other way round.
- Do not change a field that is part of the hash code while the object is in a set or is a map key.
- Never put secrets in `toString`.

### Questions

Question: You override equals but not hashCode, then use the class in a HashSet. What goes wrong?
Answer: Two equal objects usually have different hash codes, so the set looks in a different bucket. It stores duplicates and contains may answer false for an equal object. Equal objects must return the same hash code.

Question: May two objects that are not equal have the same hash code?
Answer: Yes. There are far more possible objects than int values, so this must happen. It is called a collision, and the collection then uses equals to tell them apart. Many collisions only make it slower.

Question: Why is `public boolean equals(Seat other)` wrong?
Answer: It has a different parameter type than `equals(Object)`, so it is an overload and does not replace the method. Collections call `equals(Object)` and would still compare identity. The @Override annotation makes the compiler catch this.

Question: Would `return 1;` be a legal hashCode?
Answer: Yes, it follows the contract, because equal objects get equal codes. But every object lands in one bucket, so a hash set or map loses its speed. It is legal and almost never acceptable.
