---
title: In depth
level: advanced
---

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

### Key points

- One extension object is used for many tests, which may even run in parallel, so fields would mix their data.

### Questions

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

### Key points

- System properties belong to the whole process, so tests on other threads see the change.

### Questions

Question: After you turn on parallel runs, tests that change a system property fail from time to time. Why, and how do you fix it?
Answer: System properties belong to the whole process, so tests on other threads see the change. Avoid the global property, or give all tests that use it the same resource lock so they never run at the same time.
