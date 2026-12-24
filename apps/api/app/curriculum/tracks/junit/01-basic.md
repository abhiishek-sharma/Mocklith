---
title: The basics
level: basic
---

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

### Key points

- The class may import the JUnit 4 annotation while the build runs only the Jupiter engine.

### Questions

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

### Key points

- Fields then start fresh every time, so a change made in one test cannot reach another.

### Questions

Question: Why does JUnit create a new object of the test class for each test method?
Answer: Fields then start fresh every time, so a change made in one test cannot reach another. Tests stay independent and can run in any order.
