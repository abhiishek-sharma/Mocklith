---
title: Inside JUnit
level: advanced
---

## How JUnit works inside
How does a method without `main` start to run? Who creates the object? Why does one build find a test and another does not? The answer lies in the structure of JUnit, and with it you can explain most cases of "no tests found".

### Three parts

- The **platform** finds and starts tests of any kind. Build tools and editors talk only to it, through a part called the **launcher**.
- An **engine** knows one kind of test. It searches for its tests, runs them and reports the results to the platform. The **Jupiter engine** knows the tests that you have written so far. The **Vintage engine** runs old JUnit 3 and 4 tests. Other tools, such as Cucumber or jqwik, bring engines of their own.
- The **API** is what you see in your test code: `@Test`, `assertEquals`.

```text
Maven Surefire / Gradle / editor
        |
   launcher (platform)
        |
   +----+-----------+
Jupiter engine   Vintage engine
        |                |
 @Test (jupiter)   @Test (org.junit)
```

The artifact `junit-jupiter` brings the API, the parameterized tests and the engine. If a project contains only `junit-jupiter-api`, the code compiles, and no engine is there to run it.

Engines are found through the class path. The launcher asks the JDK's `ServiceLoader` for all implementations of the interface `TestEngine`. So adding a dependency is enough to add a kind of test.

### A run in two steps

First **discovery**: the launcher asks each engine which tests it finds in the given classes. The result is a tree, the **test plan**, with an id for each entry. Then **execution**: the engine walks through the tree and reports each start and end to listeners. Your editor's green bar and the XML files of the build are such listeners. Because the plan exists before the first test, the editor can show the whole tree at once.

### A small engine

The heart of it is **reflection**: a program can look at classes and methods at run time, read their annotations and call them.

```java
import java.lang.annotation.*;
import java.lang.reflect.*;
import java.util.*;

public class Main {
    @Retention(RetentionPolicy.RUNTIME) @interface BeforeEach {}
    @Retention(RetentionPolicy.RUNTIME) @interface Test {}

    static class CartTest {
        final List<String> cart = new ArrayList<>();

        @BeforeEach void addPen() { cart.add("pen"); }

        @Test void startsWithOne() { check(1, cart.size()); }
        @Test void wrong() { check(3, cart.size()); }
    }

    static void check(int expected, int actual) {
        if (expected == actual) return;
        throw new AssertionError("expected " + expected + " but was " + actual);
    }

    public static void main(String[] args) throws Exception {
        Method[] methods = CartTest.class.getDeclaredMethods();
        Arrays.sort(methods, Comparator.comparing(Method::getName));
        for (Method test : methods) {
            if (!test.isAnnotationPresent(Test.class)) continue;
            Object instance = new CartTest();
            for (Method setup : methods) {
                if (!setup.isAnnotationPresent(BeforeEach.class)) continue;
                setup.invoke(instance);
            }
            try {
                test.invoke(instance);
                System.out.println("ok    " + test.getName());
            } catch (InvocationTargetException e) {
                System.out.println("FAIL  " + test.getName() + "  "
                    + e.getCause().getMessage());
            }
        }
    }
}
```

Output:
```text
ok    startsWithOne
FAIL  wrong  expected 3 but was 1
```

You see several facts of the earlier lessons in the code. `new CartTest()` stands inside the loop, so each test has fresh fields. The setup runs before each test. A failed assertion is nothing but an exception, which the runner catches, so the next test still runs. And `RetentionPolicy.RUNTIME` is needed, because otherwise the annotation is not visible while the program runs. This is a common mistake when people write annotations of their own.

### "No tests found"

With this picture, go through the chain from the outside to the inside:

1. Does the build tool look at the class? Surefire selects by name, `*Test`, `Test*`, `*Tests`.
2. Does it use the platform? In Gradle, `useJUnitPlatform()` is needed.
3. Is an engine on the class path? `junit-jupiter`, or Vintage for old tests.
4. Does the engine accept the method? The right `@Test`, not private, not static, no return value.
5. Is it excluded by a tag or a condition?

### Versions

Up to version 5, the parts had different numbers: platform 1.x and Jupiter 5.x. If they did not fit together, strange errors appeared, such as `NoSuchMethodError` or "TestEngine with ID 'junit-jupiter' failed to discover tests". Since version 6, all parts have the same number. In any case, import the BOM `org.junit:junit-bom`, so that they always belong together.

### Exercise

In the small engine, a method `@Test private void secret()` is added to `CartTest`. The real JUnit would reject it with a message. What does the small engine do, and why does it work without an error for the methods without `public`?

### Solution

It runs `secret` too, since it checks only the annotation. `Main` and its nested class `CartTest` belong together, so Java allows access even to private members between them. In a real project, the engine lies in another package, and JUnit has to open non public methods by `setAccessible(true)`. That private tests are refused is a decision of JUnit: private code cannot be used by subclasses and is often marked as unused by editors, so such a test is probably a mistake.

### Key points

- The platform starts tests, engines find and run them, and your code uses only the API.
- An engine on the class path is found automatically.
- A run has two steps: discovery creates the plan, and execution runs it.
- Runners read annotations by reflection and create a new object per test.

### Questions

Question: What are JUnit Platform, Jupiter and Vintage?
Answer: The platform is the base that build tools and editors call to find and start tests. Jupiter is the current programming model with its own engine. Vintage is an engine that runs old JUnit 3 and 4 tests on the same platform, which helps during a migration.

Question: The tests compile, but none runs in Gradle. What do you check?
Answer: Whether the test task calls useJUnitPlatform, whether the Jupiter engine and the launcher are on the runtime class path, and whether the import of Test comes from Jupiter. After that I look at name patterns, tags and conditions.

Question: How can JUnit call a method that nobody calls in the source?
Answer: By reflection. The engine reads the class, finds methods with the annotation, creates an object and invokes the method. An exception that comes out of the call is recorded as a failure.

## Extensions
Several test classes need a running web server, or you want to know how long each test takes. You could write a common parent class. But Java allows only one parent, and soon somebody needs the server **and** something else. **Extensions** are JUnit's answer: small classes that take part in the run of the tests. A test can use many of them. You know two already: `MockitoExtension` and the one of Spring.

### Points at which an extension can act

| Interface | Moment |
|---|---|
| `BeforeAllCallback`, `AfterAllCallback` | around a class |
| `BeforeEachCallback`, `AfterEachCallback` | around a test, with its setup methods |
| `BeforeTestExecutionCallback`, `AfterTestExecutionCallback` | directly around the test method |
| `ParameterResolver` | supplies a parameter |
| `ExecutionCondition` | decides whether a test runs |
| `TestExecutionExceptionHandler` | receives an exception of the test |
| `TestWatcher` | is told about success, failure and skipping |
| `InvocationInterceptor` | wraps the call itself |

### Supplying a parameter

Test methods and constructors may have parameters, if somebody supplies them. This extension starts a small web server from the JDK for each test and passes its address:

```java
class FakeServer implements ParameterResolver {
    @Override
    public boolean supportsParameter(ParameterContext parameter,
            ExtensionContext context) {
        return parameter.getParameter().getType() == HttpServer.class;
    }

    @Override
    public Object resolveParameter(ParameterContext parameter,
            ExtensionContext context) {
        try {
            var address = new InetSocketAddress("localhost", 0);
            HttpServer server = HttpServer.create(address, 0);
            server.start();
            var space = ExtensionContext.Namespace.create(FakeServer.class);
            AutoCloseable stop = () -> server.stop(0);
            context.getStore(space).put("server", stop);
            return server;
        } catch (IOException e) {
            throw new ParameterResolutionException("no server", e);
        }
    }
}
```

```java
@ExtendWith(FakeServer.class)
class RateClientTest {
    @Test
    void readsTheRate(HttpServer server) throws Exception {
        server.createContext("/rates/DE", exchange -> {
            byte[] body = "19".getBytes();
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        int port = server.getAddress().getPort();

        var client = new RateClient("http://localhost:" + port);

        assertEquals(19, client.percentFor("DE"));
    }
}
```

Port 0 means "any free port", so tests never fight for one.

### Keep state in the store

JUnit creates **one** object of an extension and uses it for many tests, which may even run in parallel. So never keep data of a test in the fields. The `ExtensionContext` offers a **store**, a map for the current test or class. JUnit closes values in it that are `AutoCloseable` at the end. This is the case for JUnit 5.13 and later; in older versions a value must implement `ExtensionContext.Store.CloseableResource`. That is why the example stops its server without an extra callback.

A store of an inner context sees the values of the outer ones. If you put something into the root context, `context.getRoot().getStore(...)`, it lives for the whole run. That is the way to start one expensive thing, such as a database container, only once for all classes.

### Turning extensions on

- `@ExtendWith(Name.class)` on a class, a method, a field or a parameter.
- `@RegisterExtension` on a field, if the extension needs settings:

```java
@RegisterExtension
static final DatabaseExtension db = new DatabaseExtension("orders_test");
```

- Through an annotation of your own. `@IntegrationTest` can combine `@Tag`, `@ExtendWith` and `@Timeout`, so that tests need one line.
- For all tests of a project, by a file for the `ServiceLoader` and the setting `junit.jupiter.extensions.autodetection.enabled = true`. Use this rarely, because nobody sees it in the test.

Extensions run in the order in which they are registered. For cleaning up, the order is reversed, like layers around the test.

### When to write one

If only one class needs it, methods with `@BeforeEach` are simpler. An extension pays off when several classes need the same technical preparation. It should hide **technical** things, such as servers, time or files. Do not hide data that a reader needs to understand the test.

### Exercise

You want each failed test to print the last lines of the application's log. Which interface do you use, and why not `AfterEachCallback`?

### Solution

```java
class LogOnFailure implements TestWatcher {
    @Override
    public void testFailed(ExtensionContext context, Throwable cause) {
        System.out.println("log of " + context.getDisplayName());
        LogBuffer.lastLines(20).forEach(System.out::println);
    }
}
```

`TestWatcher` is called with the final result, so it also knows about errors in cleanup methods. In an `AfterEachCallback` you would have to ask `context.getExecutionException()` yourself, and it runs for successful tests as well.

### Key points

- Extensions implement small interfaces and replace parent classes, old runners and rules.
- A `ParameterResolver` supplies objects to test methods.
- Keep state in the store of the context, never in fields of the extension.
- Hide technical preparation, not the data of the test.

### Questions

Question: Why should an extension keep its data in the store from the context and not in its own fields?
Answer: One extension object is used for many tests, which may even run in parallel, so fields would mix their data. The store belongs to the current test or class, and JUnit can clean it up at the end.

Question: What is the difference between ExtendWith and RegisterExtension?
Answer: ExtendWith names a class, and JUnit creates the object without settings. RegisterExtension stands on a field that holds an object you created yourself, so you can pass values to its constructor and use it in the test.

Question: How would you start a database only once for 50 test classes?
Answer: With an extension that puts the started database into the store of the root context, if it is not there yet. JUnit closes it at the end of the whole run. All classes use the same annotation, and each test cleans its own data.

## Speed, parallel runs and unstable tests
A suite of 3,000 tests takes 14 minutes. People stop running it before a push. Then tests that fail now and then arrive, and people press "run again" until it is green. Speed and trust belong together, and both can be lost slowly without anyone deciding it.

### Look first

Gradle's HTML report shows the time for each class, and Maven's XML files in `target/surefire-reports` contain it for every test. Sort by time. Usually a few classes need most of it. Typical reasons are: starting a framework again for each class, waiting with `Thread.sleep`, real network calls, and a new database for each test. A unit test that only calculates needs about a millisecond. So 2,000 of them are never the problem.

### Tests at the same time

JUnit can run tests in several threads. Turn it on in `src/test/resources/junit-platform.properties`:

```properties
junit.jupiter.execution.parallel.enabled = true
junit.jupiter.execution.parallel.mode.default = same_thread
junit.jupiter.execution.parallel.mode.classes.default = concurrent
```

The first line alone changes nothing, because the default mode is still one thread. This combination runs **classes** at the same time and the methods within a class one after another. It is a careful start, because fields and setup of a class then need no protection.

By default there is one thread per processor core. For tests that mostly wait, `junit.jupiter.execution.parallel.config.fixed.parallelism` with the strategy `fixed` allows more.

### What breaks

Tests that ran well for years now fail from time to time. The parallel run did not create these mistakes, it only shows them:

- static fields and singletons
- system properties, the default time zone and the default language, which belong to the whole process
- a fixed port or a fixed file name
- the same rows in one database

Repair the cause where you can: `@TempDir`, port 0, a name with a random part for each test. Where a global thing cannot be avoided, say so:

```java
@ResourceLock(Resources.SYSTEM_PROPERTIES)
@Test
void readsTheProxyFromTheSystem() {
    System.setProperty("http.proxyHost", "proxy.example.com");
    assertEquals("proxy.example.com", Settings.load().proxy());
}
```

Tests with the same lock never run at the same time. `@Isolated` on a class lets it run completely alone. `@Execution(SAME_THREAD)` takes a class out of the parallel run.

The other way is several **processes**: `forkCount` in Surefire and `maxParallelForks` in Gradle. Each has its own static fields, so old code needs no change. They still share files, ports and databases, and each process costs memory and start time. Combine both ways only if you have measured a gain.

### Unstable tests

A test that passes and fails without a change of the code is called **flaky**. The reasons are nearly always in this list:

| Cause | Repair |
|---|---|
| waits a fixed time for another thread | wait for the condition, with a limit |
| depends on the current time or date | pass in a fixed `Clock` |
| expects an order from a `HashSet` or a query without `ORDER BY` | sort, or compare without order |
| data left from another test | create own data, clean up |
| random values | fix the seed and print it |
| real network | a local fake server |

For waiting, the library Awaitility is common:

```java
await().atMost(ofSeconds(5)).until(() -> mailbox.size() == 1);
```

It asks again and again and goes on at the first success. So it is faster than a `sleep` of two seconds and more patient at the same time.

To reproduce such a failure, run the test many times with `@RepeatedTest(200)`, run the whole class, and run it under load. Then repair it. Automatic repetition, such as `rerunFailingTestsCount` in Surefire, keeps the build green, but it also hides real mistakes in your program, for example a race between two threads. If you need it for a time, write down which tests were repeated and look at the list each week. Do not leave a known flaky test in the main run. Put it aside with a tag and a ticket, or delete it.

### Test code and secrets

Tests run on developer machines and build servers with access to many things. Never write a real password or token into a test or its resources, since they end up in the repository. Do not use copies of real customer data. Keep test libraries in the test scope, so that they never reach production, and update them like all others.

### Exercise

After turning on parallel classes, `ReportTest` fails sometimes with "file report.pdf is used by another process", and `LocaleTest` makes other tests fail, because it calls `Locale.setDefault(Locale.GERMANY)`. Repair both.

### Solution

`ReportTest` writes to a fixed name. Give it a folder with `@TempDir Path folder` and write to `folder.resolve("report.pdf")`. The locale belongs to the whole process. The best repair is that the code under test receives a `Locale` as a parameter, so the test needs no global change. If that is not possible now, restore the old value in `@AfterEach` and mark the class with `@Isolated`, because other tests read the locale without knowing it. A lock would protect only against tests that use the same lock.

### Key points

- Measure first, since a few classes usually need most of the time.
- Start with parallel classes and serial methods.
- Global state such as system properties and locales needs a lock, isolation or a better design.
- Repair flaky tests at the cause, and do not hide them behind repetitions.

### Questions

Question: After you turn on parallel runs, tests that change a system property fail from time to time. Why, and how do you fix it?
Answer: System properties belong to the whole process, so tests on other threads see the change. Avoid the global property, or give all tests that use it the same resource lock, so they never run at the same time.

Question: What do you do with a flaky test?
Answer: I take it out of the binding run quickly, so that it does not destroy the trust in the suite, and look for the cause: time, order, shared data or a race. I reproduce it by repetition. Sometimes the test has found a real bug in the program. If nobody can repair it, I delete it and cover the rule in another way.

Question: What is the difference between parallel threads in JUnit and several forks in the build tool?
Answer: Threads share one process with its static fields and system properties, so shared state shows up, but they cost little. Forks are separate processes with their own memory, which is safer for old code and needs more memory and start time.

## Moving from JUnit 4 to the current version
Many companies have thousands of JUnit 4 tests. They still run, but new features are missing, and libraries slowly drop their support. The good news: both can live in one project, so you can move step by step.

### Step 1: run both

Keep the old tests and add the new engine beside the old one:

```kotlin
dependencies {
    testImplementation(platform("org.junit:junit-bom:6.0.1"))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testImplementation("junit:junit:4.13.2")
    testRuntimeOnly("org.junit.vintage:junit-vintage-engine")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}
```

The **Vintage engine** runs the old tests on the new platform. Compare the number of tests before and after. If it is smaller, some are not found any more. Vintage is a bridge and is marked as deprecated since JUnit 6, so plan to remove it in the end.

### Step 2: write new tests in the new form, and convert old ones

| JUnit 4 | Current JUnit |
|---|---|
| `@Before`, `@After` | `@BeforeEach`, `@AfterEach` |
| `@BeforeClass`, `@AfterClass` | `@BeforeAll`, `@AfterAll` |
| `@Ignore` | `@Disabled` |
| `@Category(Slow.class)` | `@Tag("slow")` |
| `@Test(expected = X.class)` | `assertThrows(X.class, ...)` |
| `@Test(timeout = 500)` | `@Timeout(value = 500, unit = MILLISECONDS)` |
| `@RunWith(...)` | `@ExtendWith(...)` |
| `@Rule TemporaryFolder` | `@TempDir` |
| `@Rule ExpectedException` | `assertThrows` |
| `@RunWith(Parameterized.class)` | `@ParameterizedTest` |

Before and after:

```java
public class AccountTest {
    @Rule public ExpectedException thrown = ExpectedException.none();
    private Account account;

    @Before
    public void setUp() { account = new Account(1000); }

    @Test
    public void refusesTooMuch() {
        thrown.expect(IllegalStateException.class);
        account.withdraw(2000);
    }
}
```

```java
class AccountTest {
    private Account account;

    @BeforeEach
    void openAccount() { account = new Account(1000); }

    @Test
    void refusesTooMuch() {
        assertThrows(IllegalStateException.class,
            () -> account.withdraw(2000));
        assertEquals(1000, account.balance());
    }
}
```

The new form has a real advantage here. With the old rule, the test ended at the exception. Now you can go on and check the balance.

### The trap with messages

In JUnit 4 the message was the **first** argument: `assertEquals("total", 5, x)`. Now it is the **last**. With numbers the compiler reports the mistake. With texts it does not:

```java
assertEquals("name", expectedName, actualName);
```

If `expectedName` and `actualName` are strings, this still compiles in the new version. It then compares `"name"` with `expectedName` and uses the actual name as the message. The test fails, which is lucky. With `assertNotNull("customer", customer)`, the new version checks that the text `"customer"` is not null. This is always true, and the test is green and useless. So do not only exchange the imports. A tool such as OpenRewrite, or the migration of your editor, changes the order as well.

### Step 3: check that nothing got lost

A mixed class with the old `@Before` and the new `@Test` compiles, but the setup is never called. Forbid the old imports in converted modules, for example by a rule of Checkstyle or ArchUnit. When a module has no old test left, remove `junit:junit` and the Vintage engine there. Then the compiler finds every leftover.

### From 5 to 6

This step is small. Version 6 needs Java 17, uses one version number for all parts and removed features that had been deprecated for long. Repair the deprecation warnings under the last version of 5 first. Then raise the number of the BOM. Check libraries that bring extensions, such as those of Spring and Mockito, for matching versions, and very old versions of Surefire.

### Exercise

Convert this test and say what the old one could not check: `@Test(expected = IllegalArgumentException.class) public void bad() { Cart c = new Cart(); c.add(null, 5); }`

### Solution

```java
@Test
void refusesAnItemWithoutName() {
    Cart cart = new Cart();

    var error = assertThrows(IllegalArgumentException.class,
        () -> cart.add(null, 5));

    assertTrue(error.getMessage().contains("name"));
    assertEquals(0, cart.total());
}
```

The old form passed if **any** line threw the exception, also the constructor. It could check neither the message exactly nor the state after the error.

### Key points

- The Vintage engine lets old and new tests run in one build.
- `expected`, rules and runners became `assertThrows`, `@TempDir` and extensions.
- The message moved from the first to the last argument, which can make checks useless without an error.
- Compare the number of tests before and after each step.

### Questions

Question: How do you migrate 4,000 JUnit 4 tests without stopping the work?
Answer: I add Jupiter beside JUnit 4 and let the Vintage engine run the old tests. New tests use the new form. Then I convert module by module with a tool, compare the number of executed tests, forbid the old imports in finished modules, and remove Vintage at the end.

Question: What is dangerous about changing only the imports from org.junit.Assert to Jupiter's Assertions?
Answer: The position of the message changed. assertNotNull("customer", customer) then checks the text and is always true. Calls with three strings also compile and compare the wrong values. The arguments must be reordered.

Question: What replaced runners and rules, and what is better about it?
Answer: Extensions. A class could have only one runner, so two frameworks could not be combined, and rules had their own limits. A test can use any number of extensions, for classes, methods and parameters.
