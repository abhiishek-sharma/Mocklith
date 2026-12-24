---
title: Inheritance, interfaces and data types
level: intermediate
---

## Inheritance and overriding
Suppose you sell tickets. A student ticket is a ticket with a lower price. You could copy the class and change one method, but then every later fix has to be made twice. With **inheritance** a class takes over the fields and methods of another class and changes only what differs.

```java
class Ticket {
    protected final int cents;

    Ticket(int cents) {
        this.cents = cents;
    }

    int price() {
        return cents;
    }

    String label() {
        return "ticket for " + price();
    }
}

class StudentTicket extends Ticket {
    StudentTicket(int cents) {
        super(cents);
    }

    @Override
    int price() {
        return super.price() / 2;
    }
}

public class Main {
    public static void main(String[] args) {
        Ticket ticket = new StudentTicket(900);
        System.out.println(ticket.label());
        System.out.println(ticket instanceof StudentTicket);
    }
}
```

Output:
```text
ticket for 450
true
```

- `extends` names the **superclass**. `StudentTicket` is the **subclass**. A class has exactly one superclass, and `Object` if you name none.
- `super(cents)` calls the constructor of the superclass. The parent part of the object must be ready first. If you leave it out, the compiler inserts `super()`, which fails when the parent has no empty constructor.
- `price()` in the subclass **overrides** the inherited method. `super.price()` calls the parent version.

### Dynamic dispatch

Look at `ticket.label()` again. `label` is written only in `Ticket`, and it calls `price()`. Still, the student price was used. At run time the JVM looks at the real class of the object and picks the method from there. This is **dynamic dispatch**, and the ability to treat different classes through one type is **polymorphism**.

So two types are involved. The **declared type** of the variable, here `Ticket`, decides which methods you may call. The compiler checks this. The **real type** of the object decides which version runs.

Not everything works this way. Static methods, private methods and fields are not overridden. They are chosen from the declared type.

```java
class Base {
    String name = "base";

    static String kind() {
        return "static base";
    }

    String who() {
        return "who base";
    }
}

class Child extends Base {
    String name = "child";

    static String kind() {
        return "static child";
    }

    @Override
    String who() {
        return "who child";
    }
}

public class Main {
    public static void main(String[] args) {
        Base item = new Child();
        System.out.println(item.name);
        System.out.println(item.who());
        System.out.println(Base.kind() + ", " + Child.kind());
        System.out.println(((Child) item).name);
    }
}
```

Output:
```text
base
who child
static base, static child
child
```

The object has two fields called `name`. The child field hides the other one, which only confuses readers, so never reuse a field name. `(Child) item` is a cast: you tell the compiler that the object is a `Child`. If it is not, the cast throws `ClassCastException`. Test with `instanceof` first.

### Rules for overriding

- The name and the parameter types must match.
- The return type may be a subtype of the original one.
- The access may become wider, but not narrower.
- The method may not declare new checked exceptions, which the chapter on exceptions explains.
- A `final` method cannot be overridden, and a `final` class cannot be extended. `String` is final.

### Overriding is not overloading

| Point | Overriding | Overloading |
|---|---|---|
| Where | subclass and superclass | usually one class |
| Parameters | the same | different |
| Chosen | at run time, by the object | at compile time, by the argument types |

### When inheritance hurts

Inheritance ties the subclass to the inside of the superclass. A change in the parent can break every child. It also promises that the child can stand in wherever the parent is expected. This is the **substitution principle**. The classic failure is a `Square` that extends a `Rectangle` with a `setWidth` method. Code that sets the width and expects the height to stay is now wrong.

Ask whether the child really *is* a kind of the parent, everywhere. If you only want to reuse code, hold the other object in a field and call it. This is **composition**, and the next lesson shows it.

> Do not call a method that can be overridden from a constructor. The child version would run before the fields of the child have their values.

### Exercise

Predict what this prints and explain it. Then say how to fix the design.

```java
class Report {
    Report() {
        print();
    }

    void print() {
        System.out.println("report");
    }
}

class SalesReport extends Report {
    private final String region;

    SalesReport(String region) {
        this.region = region;
    }

    @Override
    void print() {
        System.out.println("sales in " + region);
    }
}

public class Main {
    public static void main(String[] args) {
        new SalesReport("north");
    }
}
```

### Solution

It prints `sales in null`. The hidden `super()` runs first, and the constructor of `Report` calls `print()`. Dynamic dispatch picks the version in `SalesReport`, but `region` has not been assigned yet, so it is still `null`. Remove the call from the constructor and let the caller call `print()` when the object is complete.

### Key points

- The declared type decides what you may call, and the real type decides which method runs.
- Fields, static methods and private methods are not overridden.
- The parent constructor always runs before the child constructor.
- Use inheritance only when the child can stand in for the parent everywhere.
- Never call an overridable method from a constructor.

### Questions

Question: What is the difference between overriding and overloading?
Answer: Overriding replaces an inherited method with the same signature, and the JVM picks the version by the real object at run time. Overloading gives several methods the same name with different parameters, and the compiler picks one from the argument types.

Question: Can you override a static method?
Answer: No. A static method with the same signature in the subclass hides the parent method. Which one runs depends on the class named in the call, not on any object. With @Override the compiler reports an error.

Question: Why does Java not allow a class to extend two classes?
Answer: Both parents could have a field or method with the same name and different code, and it would be unclear which one the child gets. Java avoids this for classes and allows many interfaces instead, where a clash must be solved in the child.

Question: What is the substitution principle in one sentence, and what breaks it?
Answer: Code that works with the parent type must keep working with any subtype. A subclass that rejects valid input, throws where the parent does not, or changes other state than the parent promises, breaks it.

## Interfaces, abstract classes and composition
A service sends messages. Today by email, tomorrow by text message, and in tests nowhere at all. The code that sends should not know which one it uses. An **interface** solves this. It says what a type can do and leaves out how.

```java
import java.util.ArrayList;
import java.util.List;

interface Notifier {
    void send(String text);

    default void sendAll(List<String> texts) {
        for (String text : texts) {
            send(text);
        }
    }
}

class RecordingNotifier implements Notifier {
    final List<String> sent = new ArrayList<>();

    @Override
    public void send(String text) {
        sent.add(text);
    }
}

public class Main {
    public static void main(String[] args) {
        RecordingNotifier notifier = new RecordingNotifier();
        notifier.sendAll(List.of("order 7 paid", "order 7 sent"));
        System.out.println(notifier.sent.size());
        System.out.println(notifier.sent.get(1));
    }
}
```

Output:
```text
2
order 7 sent
```

- `send` has no body. It is **abstract**, and every class that says `implements Notifier` must provide it. Interface methods are `public` by default, so the implementation must be `public` too.
- `default` gives a method a body that all implementations inherit and may override. It lets an interface grow without breaking the classes that exist already.
- A `static` method in an interface is a helper or a factory, such as `List.of`.
- Fields in an interface are always `public static final`, so they are constants. An interface cannot hold the state of an object.

A class can implement many interfaces: `class Report implements Printable, Comparable<Report>`. If two of them bring a default method with the same signature, the class must override it. It can pick one with `Printable.super.show()`.

### Abstract classes

An **abstract class** is a class that is not finished. You cannot make objects of it, but it can have fields, constructors and complete methods.

```java
abstract class Importer {
    private int rows = 0;

    final int run(String data) {
        for (String line : data.split("\n")) {
            if (accept(line)) {
                rows++;
            }
        }
        return rows;
    }

    protected abstract boolean accept(String line);
}

class NumberImporter extends Importer {
    @Override
    protected boolean accept(String line) {
        return !line.isBlank() && line.chars().allMatch(Character::isDigit);
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(new NumberImporter().run("12\nabc\n7"));
    }
}
```

Output:
```text
2
```

The parent fixes the steps in `run`, which is `final`, and leaves one step to the child. This is the **template method** pattern. (`allMatch` asks whether every character passes the test. Streams get their own chapter.)

### Which one to choose

| Point | Interface | Abstract class |
|---|---|---|
| How many | a class implements many | a class extends one |
| Instance fields | no | yes |
| Constructors | no | yes |
| Method bodies | default, static and private methods | any |
| Good for | an ability that different classes share | closely related classes with shared state |

Start with an interface. Choose an abstract class when related classes need the same fields or a fixed order of steps.

Write your variables, parameters and return types with the interface: `List<String> names = new ArrayList<>()`. The code then depends only on what a list can do, and you can change the implementation in one place.

### Composition instead of inheritance

You want a list that counts how many items were ever added. Extending `ArrayList` looks easy, but it is fragile: does `addAll` call `add` for each item, or not? If you count in both, you may count twice, and the answer depends on code you do not own. Hold a list instead.

```java
import java.util.ArrayList;
import java.util.List;

class CountingBasket {
    private final List<String> items = new ArrayList<>();
    private int added = 0;

    void add(String item) {
        items.add(item);
        added++;
    }

    void remove(String item) {
        items.remove(item);
    }

    String summary() {
        return items + " after " + added + " adds";
    }
}

public class Main {
    public static void main(String[] args) {
        CountingBasket basket = new CountingBasket();
        basket.add("tea");
        basket.add("milk");
        basket.remove("tea");
        System.out.println(basket.summary());
    }
}
```

Output:
```text
[milk] after 2 adds
```

The class offers only the methods that make sense, and it does not care how the list works inside. You can also swap the inner object, even while the program runs. That is why "prefer composition over inheritance" is common advice.

### Depend on interfaces

If a class creates its own `EmailNotifier` with `new`, a test always sends real mail. Take the `Notifier` as a constructor parameter instead. The caller decides which one it gets. This is **dependency injection**. Frameworks such as Spring do it automatically, but the idea is only a constructor parameter.

### Exercise

Write an interface `Discount` with a method `int apply(int cents)` and a default method `then(Discount next)` that returns a discount which applies this one first and then `next`. Take 10 percent off 2000 and then subtract 300. The result is 1500.

### Solution

```java
interface Discount {
    int apply(int cents);

    default Discount then(Discount next) {
        Discount first = this;
        return new Discount() {
            @Override
            public int apply(int cents) {
                return next.apply(first.apply(cents));
            }
        };
    }
}

class Percent implements Discount {
    public int apply(int cents) {
        return cents * 90 / 100;
    }
}

class Fixed implements Discount {
    public int apply(int cents) {
        return Math.max(0, cents - 300);
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(new Percent().then(new Fixed()).apply(2000));
    }
}
```

Output:
```text
1500
```

`new Discount() { ... }` is an **anonymous class**: a class without a name, written where its only object is made. Inside it, `this` would be the new object, so the outer one is saved in `first`. Lambdas, in a later chapter, make this much shorter.

### Key points

- An interface says what a type can do, and a class can implement many.
- An abstract class can hold state and constructors, but a class can extend only one.
- Default methods let an interface grow without breaking old classes.
- Declare variables with the interface type.
- Prefer to hold an object over extending its class when you only want to reuse code.

### Questions

Question: When would you choose an abstract class instead of an interface?
Answer: When closely related classes share fields, constructor logic or a fixed order of steps, because an interface cannot hold instance state. The cost is that a class can extend only one class.

Question: What happens when a class implements two interfaces that have the same default method?
Answer: The code does not compile until the class overrides the method. Inside, it can call a specific version with `FirstInterface.super.method()`. If a superclass has the method, the superclass version wins and there is no conflict.

Question: Why were default methods added to interfaces?
Answer: Before Java 8 a new method in an interface broke every class that implemented it. Default methods let the library add methods such as `forEach` and `stream` to its collection interfaces while old implementations keep working.

Question: What does "program to an interface" mean, and what do you gain?
Answer: Declare variables and parameters with the most general type that has what you need, such as List instead of ArrayList. You can then change the implementation or pass a fake one in a test without changing the code that uses it.

## Records and immutable classes
Much code only carries data: a point, a price, the answer of a service. In a normal class you would write private final fields, a constructor, a getter for each field, `equals`, `hashCode` and `toString`. That is fifty lines with no idea in them. A **record** declares all of it in one line.

```java
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class Main {
    record Price(String currency, long cents) {
        Price {
            if (cents < 0) {
                throw new IllegalArgumentException("negative price");
            }
            currency = currency.toUpperCase();
        }

        Price plus(Price other) {
            if (!currency.equals(other.currency)) {
                throw new IllegalArgumentException("different currencies");
            }
            return new Price(currency, cents + other.cents);
        }

        static Price euros(long cents) {
            return new Price("EUR", cents);
        }
    }

    public static void main(String[] args) {
        Price a = new Price("eur", 500);
        Price b = Price.euros(500);
        System.out.println(a);
        Set<Price> prices = new HashSet<>(List.of(a, b));
        System.out.println(a.equals(b) + " " + prices.size());
        System.out.println(a.plus(b).cents());
    }
}
```

Output:
```text
Price[currency=EUR, cents=500]
true 1
1000
```

- The names in brackets are the **components**. Each becomes a `private final` field and an accessor method with the same name: `cents()`, not `getCents()`.
- `Price { ... }` without a parameter list is a **compact constructor**. It checks and adjusts the parameters. The assignment to the fields happens by itself at the end.
- A record can have methods, static methods and static fields, and it can implement interfaces. It cannot have other instance fields, and it cannot extend a class.
- A record is `final`.

Use records for data that is defined by its values: results of a method, map keys, messages between services. Do not use them when the object has an identity and changes over time, or when a framework needs an empty constructor and setters, as JPA entities do.

### Changing a record

You cannot change a field. You make a new record with one different value. A small method makes this easy to read.

```java
record Settings(int width, int height, boolean dark) {
    Settings withDark(boolean value) {
        return new Settings(width, height, value);
    }
}
```

### Records are only shallowly immutable

The fields are final, but a list inside a record can still change.

```java
import java.util.ArrayList;
import java.util.List;

public class Main {
    record Open(String name, List<String> members) {}

    record Safe(String name, List<String> members) {
        Safe {
            members = List.copyOf(members);
        }
    }

    public static void main(String[] args) {
        List<String> people = new ArrayList<>(List.of("Asha"));
        Open open = new Open("core", people);
        Safe safe = new Safe("core", people);
        people.add("Ben");
        System.out.println(open.members() + " " + safe.members());
        try {
            safe.members().add("Chen");
        } catch (UnsupportedOperationException e) {
            System.out.println("the copy cannot change");
        }
    }
}
```

Output:
```text
[Asha, Ben] [Asha]
the copy cannot change
```

`List.copyOf` makes a list that rejects changes. The `Safe` record therefore has its own data, and nobody outside can touch it. This is a **defensive copy**.

### Writing an immutable class yourself

An object is **immutable** if nothing about it can change after its constructor ends. Such objects are safe to share between threads, safe as map keys and easy to understand. For a normal class follow these steps:

1. Make the class `final`, so that no subclass adds changing state.
2. Make all fields `private final`.
3. Offer no method that changes a field.
4. Copy arrays, lists and other changeable objects when they come in.
5. Return a copy or an unmodifiable view when they go out.

An array needs special care, since it can always be changed. `return values.clone();` gives the caller a copy.

### Exercise

Write a record `Range(int from, int to)` that rejects a `from` larger than `to`, with the methods `length()` and `overlaps(Range other)`. The `to` value is not part of the range. `Range(1, 5)` and `Range(5, 8)` do not overlap.

### Solution

```java
public class Main {
    record Range(int from, int to) {
        Range {
            if (from > to) {
                throw new IllegalArgumentException(from + " is after " + to);
            }
        }

        int length() {
            return to - from;
        }

        boolean overlaps(Range other) {
            return from < other.to && other.from < to;
        }
    }

    public static void main(String[] args) {
        Range morning = new Range(1, 5);
        System.out.println(morning.length());
        System.out.println(morning.overlaps(new Range(5, 8)));
        System.out.println(morning.overlaps(new Range(3, 4)));
    }
}
```

Output:
```text
4
false
true
```

Two ranges overlap when each starts before the other ends. Because the constructor guarantees the order, `overlaps` can trust its data.

### Key points

- A record writes the constructor, accessors, `equals`, `hashCode` and `toString` from its components.
- Accessors are called `name()`, without `get`.
- A compact constructor checks or adjusts the values before they are stored.
- Record fields are final, but a changeable object inside can still change, so copy it.
- Immutable objects are safe to share between threads and to use as keys.

### Questions

Question: What does the compiler generate for a record?
Answer: A private final field and an accessor for each component, a constructor that takes all of them, and equals, hashCode and toString based on all components. The record itself is final and extends java.lang.Record.

Question: Is a record always immutable?
Answer: Only at the first level. The fields cannot be assigned again, but if a component is an ArrayList or an array, its content can change. Copy it in the compact constructor, for example with List.copyOf.

Question: Can a record be used as a JPA entity?
Answer: No. An entity needs a constructor without arguments, fields that can change and a class that is not final, and a record offers none of these. Records are a good fit for query results and for the data you send to clients.

Question: How would you make a class immutable by hand?
Answer: Make the class final and its fields private and final, offer no setters, and copy every changeable object on the way in and on the way out. Methods that would change something return a new object instead.

## Enums: a fixed set of values
An order has a status: new, paid, sent or cancelled. If you store it as text, one typo such as `"payed"` breaks the program at run time. If you use numbers, nobody knows what 3 means. An **enum** is a type with a fixed list of named values, and the compiler checks every use.

```java
public class Main {
    enum Status {
        NEW, PAID, SENT, CANCELLED;

        boolean isFinal() {
            return this == SENT || this == CANCELLED;
        }
    }

    public static void main(String[] args) {
        Status status = Status.PAID;
        System.out.println(status + " " + status.isFinal());
        System.out.println(Status.valueOf("SENT").isFinal());
        for (Status each : Status.values()) {
            System.out.print(each.ordinal() + "=" + each.name() + " ");
        }
        System.out.println();
    }
}
```

Output:
```text
PAID false
true
0=NEW 1=PAID 2=SENT 3=CANCELLED 
```

Each name is an object of the class `Status`, made once when the class is initialized. Nobody can make another one. So `==` is correct and safe for enums, even with `null`.

- `values()` returns all values in the order they are written.
- `valueOf("SENT")` finds one by its exact name and throws `IllegalArgumentException` for an unknown name.
- `name()` is the name in the code. `toString()` gives the same but can be overridden.
- `ordinal()` is the position. Do not store it in a database. A new value in the middle would change the meaning of all old rows. Store the name.

### Enums with data and behavior

An enum is a class, so it can have fields, a constructor and methods.

```java
public class Main {
    enum Plan {
        FREE(0, 3),
        TEAM(900, 50),
        COMPANY(4_900, 1_000) {
            @Override
            int price(int users) {
                return super.price(users) * 80 / 100;
            }
        };

        private final int centsPerUser;
        private final int maxUsers;

        Plan(int centsPerUser, int maxUsers) {
            this.centsPerUser = centsPerUser;
            this.maxUsers = maxUsers;
        }

        int price(int users) {
            if (users > maxUsers) {
                throw new IllegalArgumentException(name() + " allows " + maxUsers);
            }
            return centsPerUser * users;
        }
    }

    public static void main(String[] args) {
        System.out.println(Plan.TEAM.price(10));
        System.out.println(Plan.COMPANY.price(10));
    }
}
```

Output:
```text
9000
39200
```

The constructor is always private. `COMPANY` has its own body that overrides one method. This keeps the rule next to the value and avoids an `if` in many places.

### Enums in switch

```java
static String icon(Status status) {
    return switch (status) {
        case NEW -> "o";
        case PAID -> "$";
        case SENT -> ">";
        case CANCELLED -> "x";
    };
}
```

A switch expression over an enum needs no `default` when all values are listed. Leave it out on purpose. When somebody adds `RETURNED`, this code stops compiling and shows every place that must handle it. A `default` would hide them.

### EnumMap and EnumSet

For keys that are enum values, the library has two special collections. `EnumMap` is an array inside, with one place for each value. `EnumSet` is a set of bits. Both are smaller and faster than their hash versions, and they keep the order of the enum.

```java
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

public class Main {
    enum Day { MON, TUE, WED, THU, FRI, SAT, SUN }

    public static void main(String[] args) {
        Set<Day> weekend = EnumSet.of(Day.SUN, Day.SAT);
        Set<Day> work = EnumSet.complementOf(EnumSet.copyOf(weekend));
        Map<Day, Integer> hours = new EnumMap<>(Day.class);
        hours.put(Day.FRI, 6);
        hours.put(Day.MON, 8);
        System.out.println(weekend + " " + work.size() + " " + hours);
    }
}
```

Output:
```text
[SAT, SUN] 5 {MON=8, FRI=6}
```

### A singleton

A **singleton** is a class with exactly one object. An enum with one value is the shortest correct way: `enum Registry { INSTANCE; }`. The JVM makes it once, safely with many threads, and neither reflection nor deserialization can make a second one. In most applications a normal object that you create once and pass around is easier to test.

### Exercise

Write an enum `Light` with `RED`, `GREEN` and `YELLOW`. Each has a time in seconds (30, 25, 5). Add a method `next()` that returns the light that follows, in the order of the declaration, and starts again after the last. Print one full round and its total time.

### Solution

```java
public class Main {
    enum Light {
        RED(30), GREEN(25), YELLOW(5);

        final int seconds;

        Light(int seconds) {
            this.seconds = seconds;
        }

        Light next() {
            return values()[(ordinal() + 1) % values().length];
        }
    }

    public static void main(String[] args) {
        Light light = Light.RED;
        int total = 0;
        do {
            System.out.print(light + " ");
            total += light.seconds;
            light = light.next();
        } while (light != Light.RED);
        System.out.println(total);
    }
}
```

Output:
```text
RED GREEN YELLOW 60
```

Here `ordinal()` is fine, because it is used only inside the enum and never stored. The remainder brings the position back to 0 after the last value.

### Key points

- An enum is a class with a fixed set of objects, so `==` is safe.
- Enum values can have fields, methods and even their own overrides.
- Never store `ordinal()`, store the name.
- Leave out `default` in a switch expression over an enum, so that new values are noticed.
- `EnumMap` and `EnumSet` are the fast choice for enum keys.

### Questions

Question: Why is it safe to compare enum values with ==?
Answer: The JVM makes exactly one object for each value, so identity and equality are the same. It also works when one side is null, where calling equals on the null side would throw.

Question: What is wrong with saving the ordinal of an enum in a database?
Answer: The ordinal is only the position in the source code. If someone inserts or reorders values, old rows silently get a new meaning. Save the name, or a code that you define as a field.

Question: Can an enum extend a class or implement an interface?
Answer: It can implement interfaces. It cannot extend a class, because every enum already extends java.lang.Enum. Nobody can extend an enum either, apart from the bodies of its own values.

Question: Why is an enum often recommended for a singleton?
Answer: The JVM guarantees one instance, creates it safely when the class is initialized, and blocks reflection and deserialization from making a second. A handwritten singleton has to deal with all of that itself.

## Sealed types and pattern matching
A payment is a card, cash or a voucher, and nothing else. With a normal interface anyone can add a fourth kind, and code that handles three kinds silently misses it. A **sealed** type names all its direct subtypes. The compiler then knows the full list.

```java
public class Main {
    sealed interface Payment permits Card, Cash, Voucher {}

    record Card(String lastDigits, int cents) implements Payment {}

    record Cash(int cents) implements Payment {}

    record Voucher(String code) implements Payment {}

    static String describe(Payment payment) {
        return switch (payment) {
            case Card(String digits, int cents) when cents > 100_000 ->
                "large card payment, check " + digits;
            case Card(String digits, int cents) -> cents + " by card " + digits;
            case Cash cash -> cash.cents() + " in cash";
            case Voucher(String code) -> "voucher " + code;
        };
    }

    public static void main(String[] args) {
        System.out.println(describe(new Card("0042", 1_500)));
        System.out.println(describe(new Card("0042", 250_000)));
        System.out.println(describe(new Cash(800)));
        System.out.println(describe(new Voucher("SPRING")));
    }
}
```

Output:
```text
1500 by card 0042
large card payment, check 0042
800 in cash
voucher SPRING
```

`permits` lists the allowed subtypes. If they are in the same file, you may leave it out. Every subtype must say what happens below it:

- `final`: nobody can extend it. Records and enums are final already.
- `sealed`: it has its own fixed list.
- `non-sealed`: it is open for everyone again.

The switch has no `default`, and it compiles, because all three kinds are covered. Add a fourth kind, and the compiler points at every switch that must change.

### Patterns

A **pattern** tests a value and takes it apart in one step.

| Pattern | Example | Meaning |
|---|---|---|
| Type pattern | `case Cash cash` | matches the type and names the value |
| Record pattern | `case Card(String d, int c)` | also takes out the components |
| Guard | `when c > 100` | an extra condition |
| Null | `case null` | matches `null`, otherwise the switch throws |
| Unnamed | `case Card(_, int c)` | ignore a part, final since Java 22 |

Record patterns can be nested, and `var` saves the type: `case Line(Point(var x1, var y1), Point end)`. Patterns in `switch` and record patterns are part of the language since Java 21, and `instanceof` with a type pattern since Java 16.

The order matters. The first pattern that fits wins, so a case with a guard comes before the general case. If a general pattern is above a special one, the special one could never run, and the compiler reports that it is **dominated**.

### instanceof with a pattern

```java
public class Main {
    static int size(Object value) {
        if (value instanceof String text && !text.isBlank()) {
            return text.length();
        }
        if (!(value instanceof Integer number)) {
            return -1;
        }
        return number;
    }

    public static void main(String[] args) {
        System.out.println(size("lamp") + " " + size(12) + " " + size(2.5));
    }
}
```

Output:
```text
4 12 -1
```

`text` exists only where the test must have been true. In the second `if` the method returns when the test fails, so `number` can be used after it. The compiler works this out from the flow of the program.

### Two ways to organize behavior

You can put the behavior in the types, with an abstract method that each class overrides. Or you can keep the types as plain data and write a function with a `switch`. Both are good, for different kinds of change.

| Point | Method in each class | Sealed type and switch |
|---|---|---|
| A new kind | one new class | every switch must change, the compiler lists them |
| A new operation | every class must change | one new function |
| Best when | the kinds grow | the kinds are fixed and operations grow |

Sealed types fit results and events very well. A method can return `sealed interface Result permits Ok, Failed`, and the caller has to handle both. This is often clearer than returning `null` or throwing for an outcome that you expect.

> A long chain of `instanceof` over a type that is not sealed is still a warning sign. Nothing tells you when a kind is missing.

### Exercise

Model simple arithmetic: `Num(int value)`, `Add(Expr left, Expr right)` and `Mul(Expr left, Expr right)`, all under a sealed interface `Expr`. Write `eval(Expr e)`. For 2 + 3 * 4 it returns 14.

### Solution

```java
public class Main {
    sealed interface Expr {}

    record Num(int value) implements Expr {}

    record Add(Expr left, Expr right) implements Expr {}

    record Mul(Expr left, Expr right) implements Expr {}

    static int eval(Expr e) {
        return switch (e) {
            case Num(int value) -> value;
            case Add(Expr left, Expr right) -> eval(left) + eval(right);
            case Mul(Expr left, Expr right) -> eval(left) * eval(right);
        };
    }

    public static void main(String[] args) {
        Expr sum = new Add(new Num(2), new Mul(new Num(3), new Num(4)));
        System.out.println(eval(sum));
        System.out.println(sum);
    }
}
```

Output:
```text
14
Add[left=Num[value=2], right=Mul[left=Num[value=3], right=Num[value=4]]]
```

The data describes the expression, and one function gives it a meaning. A second function, for example one that prints it, needs no change in the records.

### Key points

- A sealed type fixes the list of its direct subtypes.
- Subtypes must be `final`, `sealed` or `non-sealed`.
- A switch over a sealed type needs no `default`, and the compiler finds missing cases.
- Record patterns take a record apart while they test it.
- Put guarded and special cases above general ones.

### Questions

Question: What do you gain by leaving out the default branch in a switch over a sealed type?
Answer: The compiler knows every permitted subtype and checks that all are handled. When someone adds a new one, the switch stops compiling until it is handled. A default branch would hide the missing case.

Question: What is the difference between a final class and a sealed class?
Answer: A final class cannot be extended at all. A sealed class can be extended, but only by the subclasses that it names. It sits between a final class and an open one.

Question: What does "this case label is dominated by a preceding case label" mean?
Answer: A more general pattern stands above a more specific one, so the specific case could never be reached. Move the specific or guarded case up. The compiler rejects the code instead of leaving dead cases.

Question: When would you prefer a method on each class over a switch on a sealed type?
Answer: When new kinds are added often, or by other teams, but the operations stay the same. Each new class then brings its own behavior and no existing code changes. A switch fits better when the kinds are fixed and new operations keep coming.
