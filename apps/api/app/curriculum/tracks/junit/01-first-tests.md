---
title: First tests with JUnit
level: basic
---

## A first test with JUnit Jupiter
You write a method that calculates a price. To check it, you put a `println` into `main`, look at the number, and delete the line again. Next month somebody changes the method, and nobody looks. A **unit test** keeps that check: a small program that calls your code and compares the result with what you expect. **JUnit** is the framework that finds and runs such tests in Java and Kotlin.

### Setting it up

In Maven, add one dependency:

```xml
<dependency>
  <groupId>org.junit.jupiter</groupId>
  <artifactId>junit-jupiter</artifactId>
  <version>6.0.1</version>
  <scope>test</scope>
</dependency>
```

In Gradle, add two lines and turn on the platform:

```kotlin
dependencies {
    testImplementation("org.junit.jupiter:junit-jupiter:6.0.1")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.test { useJUnitPlatform() }
```

Version 6 needs Java 17 or newer. With an older Java use version 5. Nearly everything in this course is the same in both.

### Code and test

```java
// src/main/java/shop/Price.java
package shop;

public class Price {
    public static int withTax(int cents, int percent) {
        return cents + cents * percent / 100;
    }
}
```

```java
// src/test/java/shop/PriceTest.java
package shop;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class PriceTest {
    @Test
    void addsTheTaxToThePrice() {
        int result = Price.withTax(500, 20);

        assertEquals(600, result);
    }
}
```

- The test lies in `src/test/java`, in the **same package** as the class. So it can also use methods without the word `public`.
- `@Test` marks a method as a test. The class and the method need not be public, they must not be private, and the method returns nothing.
- `import static` lets you write `assertEquals` without the class name in front.
- `assertEquals(expected, actual)` compares. If the values differ, it throws an error, and the test fails.

A test has three parts: prepare the data, call the code, check the result. An empty line between them makes this visible.

### Running it

```bash
./mvnw test
./gradlew test --tests PriceTest
```

In an editor such as IntelliJ IDEA, click the green arrow beside the method. If you break the code, for example with `percent / 10`, you see:

```text
PriceTest > addsTheTaxToThePrice() FAILED
    org.opentest4j.AssertionFailedError: expected: <600> but was: <1500>
        at shop.PriceTest.addsTheTaxToThePrice(PriceTest.java:12)
```

Read it in this order: name of the test, expected value, actual value, line. A test that you have never seen failing is not yet trustworthy, so break the code once on purpose.

### Expected first

The order of the arguments matters only for the message, but there it matters a lot. If you write `assertEquals(result, 600)`, the failure says "expected 1500 but was 600", and you search in the wrong direction.

### Old and new JUnit

You will find many examples for **JUnit 4**, the version before 2017. The names are similar, and this leads to a famous trap:

| JUnit 4 | Current JUnit |
|---|---|
| `org.junit.Test` | `org.junit.jupiter.api.Test` |
| `org.junit.Assert` | `org.junit.jupiter.api.Assertions` |
| `@Before`, `@After` | `@BeforeEach`, `@AfterEach` |
| `@Ignore` | `@Disabled` |

The new programming model is called **Jupiter**. If a class imports the old `Test` and only Jupiter is installed for running, the test is **not found**. There may be no error, only a smaller number of tests. Look at the import when a test does not run.

### Exercise

Write a test class for `static boolean freeShipping(int cents)`, which is true from 5000 upwards. Choose the values that find a mistake with `>` and `>=`.

### Solution

```java
class ShippingTest {
    @Test
    void isFreeFromFiftyEuros() {
        assertTrue(Shipping.freeShipping(5000));
    }

    @Test
    void costsMoneyBelowFiftyEuros() {
        assertFalse(Shipping.freeShipping(4999));
    }
}
```

The two values lie directly at the limit. A test with 100 and 9000 would pass with both operators and find nothing.

### Key points

- A test calls your code and compares the result with an expected value.
- `@Test` must come from `org.junit.jupiter.api`.
- The expected value is the first argument, and the actual one is the second.
- See a test fail once before you trust it.

### Questions

Question: A test class compiles, but the build reports zero tests. What import mistake could explain it?
Answer: The class may import the JUnit 4 annotation while the build runs only the Jupiter engine. Use the Test annotation from org.junit.jupiter.api, or add the engine for old tests. The name of the class and a missing useJUnitPlatform in Gradle are other possible reasons.

Question: Why is the test usually in the same package as the class it tests?
Answer: Then it can call package private methods and constructors without making them public. The files still lie in different source folders, so the test is not part of the delivered jar.

Question: What happens if you swap the two arguments of assertEquals?
Answer: The test passes and fails in the same cases, but the message names the wrong value as expected. That misleads whoever reads the failure, so the expected value comes first.

## Assertions in detail
An **assertion** is the line in which a test decides. JUnit has about twenty of them. The choice matters, because it decides what you read when the test fails at two in the morning. `assertTrue(list.contains("pen"))` only says "expected true but was false".

### The set you need

| Assertion | Checks |
|---|---|
| `assertEquals(a, b)` | equal by `equals` |
| `assertNotEquals`, `assertNull`, `assertNotNull` | as the name says |
| `assertTrue`, `assertFalse` | a condition |
| `assertSame(a, b)` | one and the same object |
| `assertArrayEquals(a, b)` | arrays, element by element |
| `assertIterableEquals(a, b)` | collections, element by element |
| `assertLinesMatch(a, b)` | lists of text, with patterns allowed |
| `assertInstanceOf(Type.class, x)` | the type, and returns `x` with this type |
| `assertThrows(...)` | an exception, see the next lesson |
| `fail("...")` | always fails |

### Equality has details

`assertEquals` calls `equals`. For your own classes, this works only if they define it. A `record` does so automatically:

```java
import java.util.List;

public class Main {
    record Item(String name, int cents) {}

    static class OldItem {
        final String name;
        OldItem(String name) { this.name = name; }
    }

    public static void main(String[] args) {
        System.out.println(new Item("pen", 200).equals(new Item("pen", 200)));
        System.out.println(new OldItem("pen").equals(new OldItem("pen")));
        System.out.println(new int[] {1, 2}.equals(new int[] {1, 2}));
        System.out.println(List.of(1, 2).equals(List.of(1, 2)));
        System.out.println(0.1 + 0.2 == 0.3);
    }
}
```

Output:
```text
true
false
false
true
false
```

The second line shows a class without `equals`: two objects with the same content are not equal. The third line is why arrays need `assertArrayEquals`. The last line shows that decimal numbers are not exact. For `double` you give the allowed difference as a third argument:

```java
assertEquals(0.3, 0.1 + 0.2, 0.0001);
```

For money, do not use `double` at all, but whole cents or `BigDecimal`. `BigDecimal` has its own trap: `new BigDecimal("2.0").equals(new BigDecimal("2.00"))` is false, because the number of digits counts. Compare with `assertEquals(0, a.compareTo(b))`.

### Messages

Each assertion accepts a text as the **last** argument:

```java
assertEquals(3, cart.size(), "cart after adding a duplicate");
assertTrue(order.isPaid(), () -> "not paid: " + order.describe());
```

The second form creates the text only in case of a failure. This is useful if the text is expensive to build. Write a message only if it says something new. With a good test name you rarely need one.

### Checking several things

An ordinary test stops at the first failed assertion. If a result has five fields, you repair one and then see the next. `assertAll` runs all checks and reports every failure together:

```java
@Test
void readsAnOrderLine() {
    OrderLine line = OrderLine.parse("pen;2;250");

    assertAll(
        () -> assertEquals("pen", line.product()),
        () -> assertEquals(2, line.quantity()),
        () -> assertEquals(250, line.cents()));
}
```

`() -> ...` is a function that JUnit calls itself. Even simpler here: if `OrderLine` is a record, compare the whole object with one `assertEquals`. Do not use `assertAll` to push unrelated checks into one test.

### Libraries for more readable checks

Many projects use **AssertJ** in addition. You write what you have, then what you expect, and the editor proposes the fitting checks:

```java
assertThat(names).hasSize(2).contains("pen").doesNotContain("book");
assertThat(order.total()).isEqualTo(1250);
assertThat(result).usingRecursiveComparison().isEqualTo(expected);
```

If the first line fails, the message shows the full list and what is missing. The third form compares field by field, even if the class has no `equals`. JUnit and AssertJ work together, because both simply throw an `AssertionError`. Choose one style per project.

### Exercise

This test passes, although `total` returns the wrong number. Find the mistake.

```java
@Test
void sumsPrices() {
    double total = cart.total();
    assertEquals(19.99, total, 1.0);
}
```

### Solution

The third argument allows a difference of one full euro, so every value from 18.99 to 20.99 passes. Somebody probably took it for a message or copied it. Use a small difference such as `0.001`, or better let `total` return cents as a whole number and compare exactly.

### Key points

- Choose the most specific assertion, because its failure message tells more.
- `assertEquals` uses `equals`, so classes need it, and records have it.
- For `double`, give a small tolerance, and for arrays use `assertArrayEquals`.
- `assertAll` reports all failures of one result together.

### Questions

Question: What is the difference between assertEquals and assertSame?
Answer: assertEquals compares by equals, so two different objects with the same content pass. assertSame demands that both names refer to one and the same object. You need it only when identity matters, for example for a cached or shared instance.

Question: assertEquals fails with "expected: OrderLine@1b6d but was: OrderLine@4e25", although the contents look equal. Why?
Answer: The class does not define equals, so objects are equal only if they are identical, and it has no toString either. Make it a record or write equals, hashCode and toString. In a test you can also compare field by field.

Question: What does assertAll do that several assertions in a row do not?
Answer: It runs every check and reports all failures together. With plain assertions in a row, the first failure ends the test, and you do not see whether the others would fail too.

Question: How do you compare two double values in a test?
Answer: With a third argument that gives the allowed difference, because decimal calculations have small rounding errors. For money I avoid double and use whole cents or BigDecimal, which I compare with compareTo.

## Testing exceptions
Good code refuses bad input. This is part of its behavior, so it must be tested as well: does the right error come, and does nothing else happen? The older way was a `try` with a `fail()` in it, which was long and easy to get wrong.

### assertThrows

```java
@Test
void refusesNegativeAmounts() {
    Account account = new Account(1000);

    var error = assertThrows(IllegalArgumentException.class,
        () -> account.withdraw(-5));

    assertEquals("amount must be positive", error.getMessage());
    assertEquals(1000, account.balance());
}
```

`assertThrows` gets the expected type and a function. It calls the function and checks three cases:

- The right exception comes: the assertion passes and **returns** it, so that you can look at its message or fields.
- Another exception comes: the test fails and names both types.
- Nothing is thrown: the test fails with "Expected ... to be thrown, but nothing was thrown."

The last line of the test is often forgotten. After an error, the object should be unchanged. Many real bugs are of this kind: the exception comes, but the money is already gone.

### How it works

The function is needed because Java evaluates arguments before a call. In `assertThrows(X.class, account.withdraw(-5))`, the exception would fly before JUnit gets control. A small copy makes this clear:

```java
import java.util.function.Supplier;

public class Main {
    interface Action { void run() throws Throwable; }

    static <T extends Throwable> T expect(Class<T> type, Action action) {
        try {
            action.run();
        } catch (Throwable error) {
            if (type.isInstance(error)) return type.cast(error);
            throw new AssertionError("expected " + type.getSimpleName()
                + " but was " + error.getClass().getSimpleName());
        }
        throw new AssertionError("nothing was thrown");
    }

    static String attempt(Supplier<String> test) {
        try {
            return test.get();
        } catch (AssertionError error) {
            return "FAIL " + error.getMessage();
        }
    }

    public static void main(String[] args) {
        Action parse = () -> Integer.parseInt("ten");
        System.out.println(attempt(() ->
            expect(IllegalArgumentException.class, parse).getMessage()));
        System.out.println(attempt(() ->
            expect(NullPointerException.class, parse).getMessage()));
        System.out.println(attempt(() ->
            expect(RuntimeException.class, () -> {}).getMessage()));
    }
}
```

Output:
```text
For input string: "ten"
FAIL expected NullPointerException but was NumberFormatException
FAIL nothing was thrown
```

The first case passes, although `parseInt` throws a `NumberFormatException`. This class is a **subclass** of `IllegalArgumentException`, and subclasses are accepted. If you want exactly one type, use `assertThrowsExactly`.

### Only one call inside

```java
assertThrows(IllegalArgumentException.class, () -> {
    Account account = new Account(-1000);
    account.withdraw(-5);
});
```

Here nobody knows which line threw. If the constructor refuses the negative start, the test passes, and `withdraw` was never called. Do the preparation outside and put only the one call into the function.

Do not demand too much of the text either. If the message is only for developers, check that it names the wrong value, for example with `assertTrue(error.getMessage().contains("-5"))`. Then a better wording does not break ten tests.

### The opposite

`assertDoesNotThrow(() -> validator.check(order))` says that no error is expected. A test without it would fail in the same case, since each exception that leaves a test makes it fail. So the call is only useful to make the intention clear.

### Exceptions of the test itself

If your test calls a method with a checked exception, such as `IOException`, simply add `throws Exception` to the test method. Do not catch it. A `catch` block that only prints makes the test green, although nothing was checked.

A test fails in two ways. An assertion gives a **failure**. Any other exception is called an **error** in the Maven report. The first says "the result is wrong", the second "something broke before we could compare".

### Exercise

`Booking.create(LocalDate from, LocalDate to)` must refuse a `to` before `from` with an `IllegalArgumentException` whose message contains both dates. Write the test.

### Solution

```java
@Test
void refusesAnEndBeforeTheStart() {
    LocalDate from = LocalDate.of(2026, 5, 10);
    LocalDate to = LocalDate.of(2026, 5, 9);

    var error = assertThrows(IllegalArgumentException.class,
        () -> Booking.create(from, to));

    assertTrue(error.getMessage().contains("2026-05-10"));
    assertTrue(error.getMessage().contains("2026-05-09"));
}
```

The dates differ by one day, which is the limit of the rule. A second test should show that the same day for both is allowed or not, whichever the rule says.

### Key points

- `assertThrows` runs a function, checks the type and returns the exception.
- It accepts subclasses, and `assertThrowsExactly` does not.
- Put only the call that should fail into the function.
- Check also that the object is unchanged after the error.

### Questions

Question: Why does assertThrows need a lambda instead of the direct call?
Answer: Java evaluates arguments first, so the exception would be thrown before assertThrows starts. With a lambda, JUnit receives the code itself, runs it inside its own try block and can check what is thrown.

Question: A test expects IllegalArgumentException and passes, although the method throws NumberFormatException. Is this a mistake?
Answer: No. NumberFormatException is a subclass of IllegalArgumentException, and assertThrows accepts subclasses. If the exact class matters, use assertThrowsExactly.

Question: What is the danger of several statements inside assertThrows?
Answer: Any of them can throw the expected type. If the preparation fails with the same exception, the test passes without ever reaching the code that it should check. So only the one call belongs inside.

## Setup, cleanup and a new object per test
Five tests in a class need the same cart with one item. Copying the lines into each test is noise. Keeping one shared cart is worse, because then each test finds what the last one left behind. JUnit offers methods that run around the tests, and it takes care that the tests do not share their fields.

```java
class CartTest {
    private Cart cart;

    @BeforeEach
    void createCart() {
        cart = new Cart();
        cart.add("pen", 200);
    }

    @Test
    void sumsAllItems() {
        cart.add("book", 1000);
        assertEquals(1200, cart.total());
    }

    @Test
    void startsWithTheTotalOfOneItem() {
        assertEquals(200, cart.total());
    }
}
```

### The four annotations

| Annotation | Runs |
|---|---|
| `@BeforeAll` | once, before the first test of the class |
| `@BeforeEach` | before every test |
| `@AfterEach` | after every test, also after a failed one |
| `@AfterAll` | once, after the last test |

`@BeforeEach` prepares, and `@AfterEach` cleans up things outside of the memory: files, connections, global settings. For ordinary objects you need no cleanup, because the garbage collector takes them.

### A new object for each test

For every test method, JUnit creates a **new object** of the test class. You can see it with a few lines that imitate the runner:

```java
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

public class Main {
    static class CartTest {
        static int objects = 0;
        final List<String> cart = new ArrayList<>();

        CartTest() { objects++; }

        void createCart() { cart.add("pen"); }
        void addsBook() { cart.add("book"); }
        void addsNothing() { }
    }

    public static void main(String[] args) {
        List<Consumer<CartTest>> tests =
            List.of(CartTest::addsBook, CartTest::addsNothing);
        for (Consumer<CartTest> test : tests) {
            CartTest instance = new CartTest();
            instance.createCart();
            test.accept(instance);
            System.out.println(instance.cart);
        }
        System.out.println(CartTest.objects + " objects");
    }
}
```

Output:
```text
[pen, book]
[pen]
2 objects
```

So normal fields begin fresh in each test. The first test cannot disturb the second. **Static** fields belong to the class and not to the object, so they keep their values. A static list that tests fill is the usual reason for tests that pass alone and fail together.

This also explains why `@BeforeAll` and `@AfterAll` methods must be `static`: when they run, there is no object that belongs to all tests. If you put `@TestInstance(TestInstance.Lifecycle.PER_CLASS)` on the class, JUnit uses one object for all of its tests. Then these methods need not be static, and the fields are shared. Use this only with a reason.

### The order of tests

JUnit runs the methods in a fixed order that is deliberately not obvious. Do not rely on it. If test B needs the result of test A, both are one test, or B must create its data itself. `@TestMethodOrder` with `@Order` exists for rare cases, for example steps of a long integration test.

### What belongs into the setup

Put only what **every** test in the class needs into `@BeforeEach`. If a reader must scroll up to understand a number in a test, the setup hides too much. A small helper method with a speaking name is often better:

```java
private static Cart cartWith(int... prices) {
    Cart cart = new Cart();
    for (int cents : prices) cart.add("item", cents);
    return cart;
}
```

`cartWith(200, 1000)` in the test shows at once what matters.

If a `@BeforeEach` method fails, the test does not run and is reported as failed. If `@BeforeAll` fails, all tests of the class are lost. So the first question for a class in which everything is red is: does the setup work?

### Inheritance

Setup methods of a parent class run before those of the child, and cleanup methods in the opposite order. A common parent for all tests sounds practical but ties tests together. Extensions, which you will learn later, do this better.

### Exercise

Two tests use `static final List<String> LOG = new ArrayList<>();`. Each adds one entry and expects `LOG.size()` to be 1. Alone, both pass. Together, one fails. Explain why, and name two repairs.

### Solution

The field is static, so both tests share one list, and the second one finds the entry of the first. Remove `static`. Then each test gets its own list, because JUnit creates a new object per test. If the list must be static, because it belongs to the tested class, clear it in `@BeforeEach`. The first way is better, and the second is only a repair for a design with global state.

### Key points

- JUnit creates a new object of the test class for every test method.
- `@BeforeEach` and `@AfterEach` surround each test, and `@BeforeAll` and `@AfterAll` surround the class.
- Static fields survive between tests, so avoid changing them.
- Never let a test depend on the order.

### Questions

Question: Why does JUnit create a new object of the test class for each test method?
Answer: Fields then start fresh every time, so a change made in one test cannot reach another. Tests stay independent and can run in any order.

Question: Why must a method with @BeforeAll normally be static?
Answer: It runs before the first test, when no object of the class exists that all tests share. With the lifecycle PER_CLASS there is one object for the whole class, and then the method may be a normal one.

Question: A test passes alone but fails when the whole class runs. Where do you look?
Answer: At shared state: static fields, singletons, system properties, files or database rows that another test has changed. I make each test create its own data and reset global things in @AfterEach.
