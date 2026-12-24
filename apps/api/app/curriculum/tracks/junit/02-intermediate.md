---
title: Going further
level: intermediate
---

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

### Key points

- The rows do not all follow one rule.

### Questions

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

### Key points

- It runs every check and reports all failures together.

### Questions

Question: What does assertAll do that several assertions in a row do not?
Answer: It runs every check and reports all failures together. With plain assertions in a row, the first failure ends the test and you do not see whether the others would fail too.
