---
title: Lambdas, streams and Optional
level: intermediate
---

## Lambdas and functional interfaces
Often you want to pass a piece of behavior to a method: how to sort, what to keep, what to do on a click. Before Java 8 this needed an anonymous class, five lines around one line of logic. A **lambda** is the short form: a function without a name that you can store in a variable and pass around.

```java
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        Comparator<String> old = new Comparator<String>() {
            @Override
            public int compare(String a, String b) {
                return Integer.compare(a.length(), b.length());
            }
        };
        Comparator<String> modern =
            (a, b) -> Integer.compare(a.length(), b.length());

        List<String> words = new ArrayList<>(List.of("banana", "fig", "pear"));
        words.sort(old);
        System.out.println(words);
        words.sort(modern.reversed());
        System.out.println(words);
    }
}
```

Output:
```text
[fig, pear, banana]
[banana, pear, fig]
```

Left of the arrow are the parameters, right of it is the result. The types are known from the context. One parameter needs no brackets: `word -> word.length()`. No parameter is written `() -> 42`. A body with several statements needs braces and `return`.

### Functional interfaces

A lambda has no type of its own. It fits every interface that has exactly one abstract method. Such an interface is a **functional interface**. The annotation `@FunctionalInterface` lets the compiler check this for your own ones. The package `java.util.function` has ready ones for most cases.

| Interface | Method | Takes | Gives |
|---|---|---|---|
| `Function<T, R>` | `apply` | T | R |
| `Predicate<T>` | `test` | T | boolean |
| `Consumer<T>` | `accept` | T | nothing |
| `Supplier<T>` | `get` | nothing | T |
| `UnaryOperator<T>` | `apply` | T | T |
| `BinaryOperator<T>` | `apply` | two T | T |
| `BiFunction<T, U, R>` | `apply` | T and U | R |
| `Runnable` | `run` | nothing | nothing |

There are versions for primitives, such as `IntPredicate` and `ToIntFunction<T>`, which avoid boxing.

```java
import java.util.List;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.Supplier;

public class Main {
    static int count(List<String> items, Predicate<String> wanted) {
        int count = 0;
        for (String item : items) {
            if (wanted.test(item)) {
                count++;
            }
        }
        return count;
    }

    public static void main(String[] args) {
        List<String> names = List.of("Asha", "", "Ben", "Anna");
        Predicate<String> empty = String::isEmpty;
        Predicate<String> startsWithA = name -> name.startsWith("A");
        System.out.println(count(names, empty.negate().and(startsWithA)));

        Function<Integer, Integer> twice = n -> n * 2;
        Function<Integer, Integer> plusOne = n -> n + 1;
        System.out.println(twice.andThen(plusOne).apply(5));
        System.out.println(twice.compose(plusOne).apply(5));

        Supplier<String> greeting = () -> "made only when asked";
        System.out.println(greeting.get());
    }
}
```

Output:
```text
2
11
12
made only when asked
```

`count` does not know what it counts. The caller decides. `andThen` runs the second function on the result of the first, and `compose` runs the argument first.

### Method references

If a lambda only calls one method, name the method.

| Kind | Example | Same as |
|---|---|---|
| Static method | `Integer::parseInt` | `s -> Integer.parseInt(s)` |
| Method of one given object | `System.out::println` | `x -> System.out.println(x)` |
| Method of the parameter | `String::length` | `s -> s.length()` |
| Constructor | `ArrayList::new` | `() -> new ArrayList<>()` |

### What a lambda can see

A lambda can use local variables of the method around it, but only if they never change. They must be `final` or **effectively final**, which means that nobody assigns them again.

```java
int count = 0;
names.forEach(name -> count++);   // error: must be effectively final
```

The reason is that a lambda can live longer than the method, for example in another thread. It gets a copy of the value, and a copy that could differ from the original would confuse everyone. Do not work around this with an array of one element. Use a loop or a stream that returns the count. Fields of the object can be read and changed, since the lambda keeps `this`.

In a lambda, `this` is the object around it. In an anonymous class, `this` is the anonymous object itself.

### Exceptions

The method of `Function` declares no checked exceptions. So `paths.forEach(path -> Files.delete(path))` does not compile, because `delete` throws `IOException`. Catch it inside the lambda and throw an unchecked one, such as `UncheckedIOException`, or write a normal loop.

### Exercise

Write `apply(String text, List<UnaryOperator<String>> steps)`, which runs all steps one after another. Use it to strip `"  Hello World "`, make it lower case and replace spaces with `-`. The result is `hello-world`.

### Solution

```java
import java.util.List;
import java.util.function.UnaryOperator;

public class Main {
    static String apply(String text, List<UnaryOperator<String>> steps) {
        String result = text;
        for (UnaryOperator<String> step : steps) {
            result = step.apply(result);
        }
        return result;
    }

    public static void main(String[] args) {
        System.out.println(apply("  Hello World ", List.of(
            String::strip,
            String::toLowerCase,
            text -> text.replace(' ', '-'))));
    }
}
```

Output:
```text
hello-world
```

The list holds behavior, not data. A new step is a new entry, and `apply` never changes.

### Key points

- A lambda is an implementation of an interface with exactly one abstract method.
- Know `Function`, `Predicate`, `Consumer` and `Supplier` by heart.
- Local variables used in a lambda must be effectively final.
- A method reference is a shorter lambda that only calls one method.
- `this` inside a lambda is the surrounding object.

### Questions

Question: What is a functional interface?
Answer: An interface with exactly one abstract method. It may also have default and static methods. A lambda or a method reference can be used wherever such an interface is expected. Comparator, Runnable and Predicate are examples.

Question: Why must local variables used in a lambda be effectively final?
Answer: The lambda gets a copy of the value and may run later or in another thread, after the method has ended. If the variable could change, the copy and the original would differ. So the compiler allows only variables that never change.

Question: What is the difference between a lambda and an anonymous class?
Answer: A lambda works only for functional interfaces, and its `this` is the surrounding object. An anonymous class can extend any class or interface, can have fields, and has its own `this`. The compiler also makes a separate class file only for the anonymous class.

Question: What is the difference between andThen and compose on a Function?
Answer: `f.andThen(g)` runs f first and gives its result to g. `f.compose(g)` runs g first and gives its result to f.

## Streams: describe the work, not the loop
A loop mixes what you want with how to get it: counters, temporary lists, conditions. A **stream** is a pipeline over data. You say what should happen to the items, and the library does the looping.

```java
import java.util.List;

public class Main {
    record Order(String customer, int cents, boolean paid) {}

    public static void main(String[] args) {
        List<Order> orders = List.of(
            new Order("Mina", 4_000, true),
            new Order("Ben", 1_500, false),
            new Order("Asha", 9_000, true),
            new Order("Mina", 2_500, true));

        List<String> bigSpenders = orders.stream()
            .filter(Order::paid)
            .filter(order -> order.cents() >= 2_500)
            .map(Order::customer)
            .distinct()
            .sorted()
            .toList();
        System.out.println(bigSpenders);

        int total = orders.stream().mapToInt(Order::cents).sum();
        System.out.println(total);
    }
}
```

Output:
```text
[Asha, Mina]
17000
```

A pipeline has three parts: a **source** (`orders.stream()`), any number of **intermediate operations** that return a stream again, and one **terminal operation** that produces a result and starts the work.

| Intermediate | Meaning |
|---|---|
| `filter(p)` | keep the items for which p is true |
| `map(f)` | replace each item with f(item) |
| `flatMap(f)` | replace each item with several items |
| `distinct()`, `sorted()` | no duplicates, in order |
| `limit(n)`, `skip(n)` | the first n, or all but the first n |
| `takeWhile(p)` | up to the first item for which p is false |

| Terminal | Meaning |
|---|---|
| `toList()` | an unmodifiable list |
| `collect(c)` | any other container, next lesson |
| `count()`, `sum()`, `max(c)`, `min(c)` | one number or item |
| `reduce(start, f)` | combine all items into one |
| `anyMatch(p)`, `allMatch(p)`, `noneMatch(p)` | a boolean |
| `findFirst()` | the first item as an `Optional` |
| `forEach(c)` | do something with each item |

### Streams are lazy

Intermediate operations only describe the work. Nothing runs before the terminal operation. Then the items flow through one at a time, so a search can stop early.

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

`cat` and `zebra` were never checked. Laziness also allows sources without an end: `Stream.iterate(1, n -> n * 2).limit(10)` gives the first ten powers of two. Without the `limit` a terminal operation would run forever.

`sorted` and `distinct` have to remember items. `sorted` needs all of them before it can pass on the first.

### flatMap

When each item leads to a list, `map` gives a stream of lists. `flatMap` puts the inner items into one stream.

```java
import java.util.Arrays;
import java.util.List;
import java.util.stream.IntStream;

public class Main {
    public static void main(String[] args) {
        List<String> lines = List.of("red blue", "green red");
        List<String> words = lines.stream()
            .flatMap(line -> Arrays.stream(line.split(" ")))
            .distinct()
            .toList();
        System.out.println(words);

        int product = IntStream.rangeClosed(1, 5).reduce(1, (a, b) -> a * b);
        System.out.println(product);
        System.out.println(IntStream.of(4, 8, 6).average().getAsDouble());
        List<Integer> squares = IntStream.range(0, 4)
            .map(n -> n * n).boxed().toList();
        System.out.println(squares);
    }
}
```

Output:
```text
[red, blue, green]
120
6.0
[0, 1, 4, 9]
```

`IntStream`, `LongStream` and `DoubleStream` work on primitives without boxing, and they have `sum` and `average`. `range(0, 4)` leaves out the 4, and `rangeClosed` includes it. `boxed()` goes back to a stream of objects.

### Rules

- A stream can be used **once**. A second terminal operation throws `IllegalStateException`. Make a new stream from the source.
- A stream does not change its source.
- Keep the functions free of side effects. Do not add to an outside list in `forEach`. Return the result with `toList` or `collect`.
- `reduce` needs a function where grouping does not matter, such as plus or max. Minus would give different results in a parallel stream.

A stream is not always better. A loop is clearer when you need the index, several results at once, checked exceptions, or an early exit with complex conditions. For a few items the loop is also faster, which rarely matters.

### Exercise

From a list of sentences, get the three longest different words in lower case, longest first, and words of the same length in alphabetical order. For `"The river is wide"` and `"a wide bridge"` the result is `[bridge, river, wide]`.

### Solution

```java
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

public class Main {
    public static void main(String[] args) {
        List<String> lines = List.of("The river is wide", "a wide bridge");
        List<String> longest = lines.stream()
            .flatMap(line -> Arrays.stream(line.split(" ")))
            .map(String::toLowerCase)
            .distinct()
            .sorted(Comparator.comparingInt(String::length).reversed()
                .thenComparing(Comparator.naturalOrder()))
            .limit(3)
            .toList();
        System.out.println(longest);
    }
}
```

Output:
```text
[bridge, river, wide]
```

The order of the steps matters. `limit` must come after `sorted`, or you would only sort the first three words.

### Key points

- A pipeline has a source, intermediate operations and one terminal operation.
- Nothing runs before the terminal operation, and items pass one at a time.
- `map` gives one result for each item, and `flatMap` gives any number.
- A stream can be used only once.
- Keep lambdas free of side effects.

### Questions

Question: Why does the filter in a stream not run when you write it, and why does findFirst not check every item?
Answer: Intermediate steps are lazy and only describe the work until a terminal operation starts it. Items then pass through one by one, so findFirst can stop as soon as one item matches.

Question: What is the difference between map and flatMap?
Answer: map turns each item into exactly one result. flatMap turns each item into a stream and joins all those streams into one. Use it when each item holds a list, such as the lines of many orders.

Question: What is the difference between a collection and a stream?
Answer: A collection stores items, can be changed and can be walked through many times. A stream stores nothing. It describes a calculation over a source, runs only when a terminal operation asks, and can be used once.

Question: What happens when you call a second terminal operation on the same stream variable?
Answer: It throws IllegalStateException with the message that the stream has already been operated upon or closed. Create a new stream from the source, or store the result in a list first.

## Collectors, grouping and parallel streams
`toList` is only one way to end a stream. Reports need totals for each customer, a map from id to object, or a joined text. A **collector** describes how to gather the items into a result. You pass it to `collect`, and most collectors come from the class `Collectors`.

```java
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class Main {
    record Sale(String region, String item, int cents) {}

    static final List<Sale> SALES = List.of(
        new Sale("north", "lamp", 4_000),
        new Sale("south", "desk", 9_000),
        new Sale("north", "desk", 8_500),
        new Sale("south", "lamp", 4_200),
        new Sale("north", "lamp", 3_900));

    public static void main(String[] args) {
        Map<String, List<Sale>> byRegion = SALES.stream()
            .collect(Collectors.groupingBy(Sale::region));
        System.out.println(byRegion.get("south").size());

        Map<String, Integer> totals = SALES.stream()
            .collect(Collectors.groupingBy(Sale::region, TreeMap::new,
                Collectors.summingInt(Sale::cents)));
        System.out.println(totals);

        Map<String, Long> counts = SALES.stream()
            .collect(Collectors.groupingBy(Sale::item, TreeMap::new,
                Collectors.counting()));
        System.out.println(counts);

        System.out.println(SALES.stream().map(Sale::item).distinct().sorted()
            .collect(Collectors.joining(", ", "[", "]")));
    }
}
```

Output:
```text
2
{north=16400, south=13200}
{desk=2, lamp=3}
[desk, lamp]
```

`groupingBy` is like `GROUP BY` in SQL. With one argument it makes a map from the key to a list of items. The version with three arguments takes the key, the kind of map, and a **downstream collector** that says what to do with the items of each group.

| Collector | Result |
|---|---|
| `toList()`, `toSet()` | a collection |
| `toMap(key, value)` | a map with one value for each key |
| `groupingBy(f)` | a map from key to list |
| `partitioningBy(p)` | a map with the keys `true` and `false` |
| `counting()`, `summingInt(f)`, `averagingInt(f)` | numbers |
| `mapping(f, down)` | change the items before the next collector |
| `joining(sep)` | one text |
| `minBy(c)`, `maxBy(c)` | an `Optional` |
| `teeing(a, b, f)` | two collectors at once, combined by f |

### The trap in toMap

```java
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class Main {
    record Price(String item, int cents) {}

    public static void main(String[] args) {
        List<Price> prices = List.of(
            new Price("tea", 300), new Price("milk", 120), new Price("tea", 250));
        try {
            prices.stream().collect(Collectors.toMap(Price::item, Price::cents));
        } catch (IllegalStateException e) {
            System.out.println("a key appeared twice");
        }
        Map<String, Integer> cheapest = prices.stream()
            .collect(Collectors.toMap(
                Price::item, Price::cents, Math::min, TreeMap::new));
        System.out.println(cheapest);
        Map<Boolean, Long> parts = prices.stream()
            .collect(Collectors.partitioningBy(
                price -> price.cents() > 200, Collectors.counting()));
        System.out.println(parts);
    }
}
```

Output:
```text
a key appeared twice
{milk=120, tea=250}
{false=1, true=2}
```

`toMap` with two arguments throws when a key comes twice. Give a third argument that decides which value wins. A `null` value makes `toMap` throw as well. If several values belong to a key, you want `groupingBy` instead.

### toList is not always the same

`stream.toList()` returns an unmodifiable list. `collect(Collectors.toList())` returns an `ArrayList` today, but the documentation does not promise it. If you need a list that you can change, say so: `Collectors.toCollection(ArrayList::new)`.

### Parallel streams

`list.parallelStream()` splits the data and works on the parts in several threads. It uses the **common pool**, a group of threads that the whole program shares, with about as many threads as there are processor cores.

It helps only when all of these are true:

- There is much data, or each item needs real calculation.
- The source splits well. Arrays, `ArrayList` and number ranges do, a `LinkedList` does not.
- The functions have no side effects and do not depend on order.
- The work does not wait for a network or a disk. Waiting tasks would block the shared pool for everyone.

```java
import java.util.stream.LongStream;

public class Main {
    static boolean isPrime(long n) {
        return n > 1 && LongStream.rangeClosed(2, (long) Math.sqrt(n))
            .noneMatch(d -> n % d == 0);
    }

    public static void main(String[] args) {
        long count = LongStream.rangeClosed(1, 50_000)
            .parallel()
            .filter(Main::isPrime)
            .count();
        System.out.println(count);
    }
}
```

Output:
```text
5133
```

For small lists the cost of splitting and joining is larger than the gain. Measure before you use it. In a web server that already handles many requests at once, it usually brings nothing.

> `forEach` on a parallel stream has no fixed order, and adding to an `ArrayList` from it loses items. Use `collect`, which joins the partial results safely.

### Exercise

From the sales in the first program, find the most expensive sale of each region. The result is a sorted map from region to item name.

### Solution

```java
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

public class Main {
    record Sale(String region, String item, int cents) {}

    public static void main(String[] args) {
        List<Sale> sales = List.of(
            new Sale("north", "lamp", 4_000),
            new Sale("south", "desk", 9_000),
            new Sale("north", "desk", 8_500),
            new Sale("south", "lamp", 4_200));
        Map<String, String> best = sales.stream()
            .collect(Collectors.groupingBy(Sale::region, TreeMap::new,
                Collectors.collectingAndThen(
                    Collectors.maxBy(Comparator.comparingInt(Sale::cents)),
                    sale -> sale.orElseThrow().item())));
        System.out.println(best);
    }
}
```

Output:
```text
{north=desk, south=desk}
```

`maxBy` gives an `Optional`, because a group could in theory be empty. `collectingAndThen` runs one last function on the result of a collector. Here a group always has at least one sale, so `orElseThrow` never throws.

### Key points

- `groupingBy` makes groups, and its downstream collector sums, counts or changes them.
- `toMap` throws for duplicate keys unless you give a merge function.
- `partitioningBy` always has both keys, `true` and `false`.
- `stream.toList()` cannot be changed.
- Parallel streams help only for large calculations without waiting or side effects.

### Questions

Question: What happens when Collectors.toMap meets the same key twice?
Answer: It throws IllegalStateException. Pass a third argument, a merge function such as `(a, b) -> b`, to choose or combine the values, or use groupingBy if you want to keep all of them.

Question: What is a downstream collector?
Answer: The collector that groupingBy applies to the items of each group. Without one you get a list. With counting, summingInt or mapping you get a number or a changed collection for each group.

Question: When would you use a parallel stream?
Answer: For large data that splits well, with CPU-heavy functions that have no side effects, and after a measurement shows a gain. Not for network or database calls, because they block the common pool that the whole program shares.

Question: What is the difference between groupingBy with a boolean and partitioningBy?
Answer: partitioningBy always returns a map with both keys, even when one side is empty. groupingBy contains only keys that occurred, so a lookup for the missing one gives null.

## Optional: a result that may be missing
A method looks for a user. What does it return when there is none? If it returns `null`, nothing in its signature warns the caller, and sooner or later somebody forgets the check. `Optional<User>` says it openly: the result may be missing, and you have to decide what happens then.

```java
import java.util.Map;
import java.util.Optional;

public class Main {
    static final Map<Integer, String> EMAILS =
        Map.of(1, "asha@example.com", 2, "");

    static Optional<String> findEmail(int id) {
        return Optional.ofNullable(EMAILS.get(id));
    }

    static String domain(int id) {
        return findEmail(id)
            .filter(email -> email.contains("@"))
            .map(email -> email.substring(email.indexOf('@') + 1))
            .orElse("unknown");
    }

    public static void main(String[] args) {
        System.out.println(domain(1) + " " + domain(2) + " " + domain(3));
        findEmail(1).ifPresent(email -> System.out.println("write to " + email));
        System.out.println(findEmail(9));
    }
}
```

Output:
```text
example.com unknown unknown
write to asha@example.com
Optional.empty
```

An `Optional` is a small box with one value or nothing. `map` changes the value if there is one. `filter` empties the box if the test fails. `orElse` opens it with a value for the empty case. Every step on an empty box simply gives an empty box, so no `if` is needed.

### Making and opening one

| Call | Meaning |
|---|---|
| `Optional.of(x)` | x must not be `null`, otherwise it throws |
| `Optional.ofNullable(x)` | empty if x is `null` |
| `Optional.empty()` | nothing |
| `orElse(d)` | the value or d |
| `orElseGet(() -> d)` | the value, or call the function |
| `orElseThrow()` | the value or `NoSuchElementException` |
| `orElseThrow(() -> new MyError())` | the value or your exception |
| `ifPresentOrElse(a, b)` | one action for each case |
| `or(() -> other)` | another Optional if this one is empty |
| `flatMap(f)` | like `map` when f itself returns an Optional |

`get()` does the same as `orElseThrow()`, but its name hides that it can fail. Code that calls `isPresent()` and then `get()` is just a `null` check in longer form.

### orElse always evaluates its argument

```java
import java.util.Optional;

public class Main {
    static String loadDefault() {
        System.out.println("loading the default");
        return "guest";
    }

    public static void main(String[] args) {
        Optional<String> name = Optional.of("Asha");
        System.out.println(name.orElse(loadDefault()));
        System.out.println(name.orElseGet(Main::loadDefault));
    }
}
```

Output:
```text
loading the default
Asha
Asha
```

The argument of a method is always computed before the call. So `orElse(loadDefault())` does the work even when it is not needed. If the default costs something, such as a database query, or changes something, use `orElseGet`.

### flatMap for chains

If `user.address()` returns an `Optional<Address>`, then `map` would give an `Optional<Optional<Address>>`. `flatMap` keeps one level.

```java
import java.util.Optional;

public class Main {
    record Address(String city) {}

    record User(String name, Address home) {
        Optional<Address> address() {
            return Optional.ofNullable(home);
        }
    }

    static String city(User user) {
        return Optional.ofNullable(user)
            .flatMap(User::address)
            .map(Address::city)
            .orElse("no city");
    }

    public static void main(String[] args) {
        System.out.println(city(new User("Asha", new Address("Pune"))));
        System.out.println(city(new User("Ben", null)));
        System.out.println(city(null));
    }
}
```

Output:
```text
Pune
no city
no city
```

### Where not to use it

- **Not for fields.** An `Optional` field costs memory, and `Optional` is not `Serializable`. Keep the field `null` inside the class and return an `Optional` from the accessor, as above.
- **Not for parameters.** Callers would have to wrap every value. Offer two methods instead.
- **Not for collections.** Return an empty list, not an `Optional<List<T>>`.
- **Never return `null`** from a method that promises an `Optional`. It breaks the one promise that the type makes.
- **Not in hot loops.** Each one is an object. There are `OptionalInt` and others for primitives.

So the main place is the return type of a method that searches or computes something that may not exist.

In streams, `findFirst`, `max` and `reduce` with one argument return an `Optional`, because the stream may be empty. `optional.stream()` gives a stream of zero or one item, so `ids.stream().map(this::find).flatMap(Optional::stream)` keeps only the found ones.

### Exercise

`settings` is a `Map<String, String>`. Write `port(settings)` that returns the value of `"port"` as a number. If it is missing or not made of digits only, return 8080. Write it as one chain.

### Solution

```java
import java.util.Map;
import java.util.Optional;

public class Main {
    static int port(Map<String, String> settings) {
        return Optional.ofNullable(settings.get("port"))
            .map(String::strip)
            .filter(text -> text.matches("\\d{1,5}"))
            .map(Integer::parseInt)
            .orElse(8080);
    }

    public static void main(String[] args) {
        System.out.println(port(Map.of("port", " 9000 ")));
        System.out.println(port(Map.of("port", "abc")));
        System.out.println(port(Map.of()));
    }
}
```

Output:
```text
9000
8080
8080
```

`filter` drops bad text before `parseInt` sees it, so no exception can happen. `\d{1,5}` means one to five digits. A real program would also log that it ignored a wrong setting, because silent defaults are hard to notice.

### Key points

- `Optional` as a return type says that a result may be missing.
- Use `map`, `filter` and `orElse` instead of `isPresent` and `get`.
- `orElse` always computes its argument, and `orElseGet` only when needed.
- `flatMap` avoids an Optional inside an Optional.
- Do not use it for fields, parameters or collections.

### Questions

Question: What is the difference between orElse and orElseGet?
Answer: The argument of orElse is evaluated every time, even when a value is present. orElseGet takes a function and calls it only when the Optional is empty. Use orElseGet when the default is expensive or has side effects.

Question: Why should you not use Optional for fields and parameters?
Answer: It was designed as a return type. As a field it adds an object for each value and is not serializable. As a parameter it forces callers to wrap values, and they can still pass null.

Question: What is the difference between Optional.of and Optional.ofNullable?
Answer: Optional.of throws NullPointerException for null, so use it when null would be a bug. Optional.ofNullable returns an empty Optional for null, so use it at the border to code that can return null.

Question: Does Optional remove NullPointerException from Java?
Answer: No. It only makes a missing result visible in the signature. A reference can still be null, even an Optional variable. The gain comes when methods that may find nothing return an Optional and callers handle both cases.
