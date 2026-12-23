---
title: JUnit
group: tools
summary: Test Java and Kotlin code with JUnit Jupiter, from first test to extensions.
aliases: JUnit 5, JUnit Jupiter, JUnit 4
---

# Basic

## A first test with JUnit Jupiter
JUnit is the standard test framework for Java. Modern tests use its Jupiter API, which came with JUnit 5. A test is a method with `@Test`, and it checks results with assertions such as `assertEquals`. The first argument is the expected value and the second is the actual one. If you swap them, the test still works, but the failure message is misleading. `@DisplayName` gives a readable name. A common problem is mixing old and new. `org.junit.Test` belongs to JUnit 4, and `org.junit.jupiter.api.Test` is the current one. If only the Jupiter engine is present, tests with the old annotation are not run, and there may be no error.

```java
import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class PriceTest {
    @Test
    @DisplayName("adds 20 percent tax")
    void addsTax() {
        int cents = 500 + 500 / 5;
        assertEquals(600, cents);
    }
}
```

Question: A test class compiles, but the build reports zero tests. What import mistake could explain it?
Answer: The class may import the JUnit 4 annotation while the build runs only the Jupiter engine. Use the Test annotation from org.junit.jupiter.api, or add the engine for old tests.

## Setup, cleanup and a new object per test
`@BeforeEach` runs before every test in the class, and `@AfterEach` runs after it, even if the test failed. `@BeforeAll` and `@AfterAll` run once for the class. By default JUnit makes a new object of the test class for each test method, so fields start fresh and one test cannot see what another put there. This also explains why `@BeforeAll` methods are normally `static`: no object exists yet that all tests share. Do not store results in static fields to pass them from one test to the next. The order of the methods is fixed, but on purpose not obvious, so you should not rely on it.

```java
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class CartTest {
    private List<String> cart;

    @BeforeEach
    void createCart() {
        cart = new ArrayList<>(List.of("pen"));
    }

    @Test
    void addsAnItem() {
        cart.add("book");
        assertEquals(2, cart.size());
    }

    @Test
    void startsWithOneItem() {
        assertEquals(1, cart.size());
    }
}
```

Question: Why does JUnit create a new object of the test class for each test method?
Answer: Fields then start fresh every time, so a change made in one test cannot reach another. Tests stay independent and can run in any order.

# Intermediate

## Parameterized tests
`@ParameterizedTest` runs one method with many inputs and reports each as its own case. You must add a source of values. `@ValueSource` gives single values, `@CsvSource` gives rows, `@EnumSource` gives enum constants, and `@MethodSource` calls a static method, which is the choice for complex objects. In a CSV row, an empty column means `null`, while two single quotes mean an empty string. Use a parameterized test when the same rule applies to all rows. If you need an `if` inside the test to treat some rows differently, you have two rules, so write two tests. A method with both `@Test` and `@ParameterizedTest` is a mistake, because JUnit then tries to run it in two ways.

```java
import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class ShippingTest {
    static int shipping(int total) {
        return total >= 50 ? 0 : 5;
    }

    @ParameterizedTest(name = "total {0} costs {1}")
    @CsvSource({"0, 5", "49, 5", "50, 0", "51, 0"})
    void shippingDependsOnTotal(int total, int expected) {
        assertEquals(expected, shipping(total));
    }
}
```

Question: What does an if statement inside a parameterized test usually tell you?
Answer: The rows do not all follow one rule. Split them into two tests, so each has one clear expectation and the test contains no logic of its own.

## Checking exceptions and groups of facts
`assertThrows` runs a piece of code, checks that it throws the given type and returns the exception, so you can look at its message or fields. Put only the call that should fail inside it. If the setup is inside too, an error from the setup can satisfy the test. `assertThrows` accepts subclasses, while `assertThrowsExactly` does not. A normal test stops at the first failed assertion. `assertAll` runs all of them and reports every failure together, which is useful when you check several fields of one result. Do not use it to push unrelated checks into one test. If nothing in the group relates to the rest, write separate tests.

```java
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;

class AccountTest {
    record Account(String owner, int cents) {
        Account {
            if (cents < 0) throw new IllegalArgumentException("negative balance");
        }
    }

    @Test
    void rejectsNegativeBalance() {
        var error = assertThrows(IllegalArgumentException.class, () -> new Account("Mina", -1));
        assertEquals("negative balance", error.getMessage());
    }

    @Test
    void keepsItsValues() {
        var account = new Account("Mina", 500);
        assertAll(
            () -> assertEquals("Mina", account.owner()),
            () -> assertEquals(500, account.cents()));
    }
}
```

Question: What does assertAll do that several assertions in a row do not?
Answer: It runs every check and reports all failures together. With plain assertions in a row, the first failure ends the test and you do not see whether the others would fail too.

# Advanced

## Extensions replace runners and rules
JUnit 4 allowed one runner per class, so you could not easily combine, for example, a mocking tool and a framework. Jupiter replaced runners and rules with extensions, and a class can use many. An extension implements small interfaces for the points it cares about: before and after a test, supplying a parameter, deciding whether a test runs, or handling an exception. Tests turn it on with `@ExtendWith`. With `@RegisterExtension` on a field you can pass settings to it.

Write one when several test classes need the same setup, such as starting a server or measuring time. That is often better than a base class, because Java allows only one parent and deep test hierarchies are hard to read. Do not keep state in the extension's fields, since one extension object serves many tests. Use the store that JUnit gives you in the context. Resources placed there can be closed by JUnit at the end.

```java
import org.junit.jupiter.api.extension.AfterEachCallback;
import org.junit.jupiter.api.extension.BeforeEachCallback;
import org.junit.jupiter.api.extension.ExtensionContext;

class TimingExtension implements BeforeEachCallback, AfterEachCallback {
    private static final ExtensionContext.Namespace SPACE =
        ExtensionContext.Namespace.create(TimingExtension.class);

    @Override
    public void beforeEach(ExtensionContext context) {
        context.getStore(SPACE).put("start", System.nanoTime());
    }

    @Override
    public void afterEach(ExtensionContext context) {
        long start = context.getStore(SPACE).remove("start", long.class);
        long millis = (System.nanoTime() - start) / 1_000_000;
        System.out.println(context.getDisplayName() + " took " + millis + " ms");
    }
}
```

Question: Why should an extension keep its data in the store from the context and not in its own fields?
Answer: One extension object is used for many tests, which may even run in parallel, so fields would mix their data. The store belongs to the current test or class, and JUnit can clean it up at the end.

## Running tests in parallel
Jupiter runs tests one after another by default. You turn on parallel runs in `junit-platform.properties`, and you must also set the default mode, since enabling alone still keeps tests in one thread. A careful first step is to run classes in parallel and the methods in each class in order. This can save a lot of time when tests wait for input and output.

Parallel runs reveal shared state: static fields, system properties, the default time zone, a fixed port or the same database row. Fix these where you can by giving each test its own data. Where you cannot, put `@ResourceLock` on the tests that use the same thing, or `@Isolated` on a class that must run alone. Remember that the build tool can also start several processes. Separate processes do not share static fields, which is safer for old code, but each needs memory and time to start. Do not combine both without measuring.

```text
# src/test/resources/junit-platform.properties
junit.jupiter.execution.parallel.enabled = true
junit.jupiter.execution.parallel.mode.default = same_thread
junit.jupiter.execution.parallel.mode.classes.default = concurrent
```

Question: After you turn on parallel runs, tests that change a system property fail from time to time. Why, and how do you fix it?
Answer: System properties belong to the whole process, so tests on other threads see the change. Avoid the global property, or give all tests that use it the same resource lock so they never run at the same time.
