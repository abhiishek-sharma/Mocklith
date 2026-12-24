---
title: Everyday features and Mockito
level: intermediate
---

## Parameterized tests
A shipping rule has a limit at 50 euros. You want to check 0, 49.99, 50.00 and 100. Four copies of the same test differ only in two numbers. A **parameterized test** is written once and runs for each set of values, and every run is reported on its own.

```java
class ShippingTest {
    @ParameterizedTest
    @CsvSource({
        "0,     490",
        "4999,  490",
        "5000,  0",
        "10000, 0",
    })
    void dependsOnTheTotal(int total, int expected) {
        assertEquals(expected, Shipping.cost(total));
    }
}
```

`@ParameterizedTest` replaces `@Test`. If you write both, the method runs in two ways, and the plain one fails because nobody supplies the parameters. In the report you find four entries, and a failure names its values.

### Where the values come from

| Source | Gives |
|---|---|
| `@ValueSource(ints = {1, 2})` | single values, also `strings`, `longs`, `classes` |
| `@NullSource`, `@EmptySource`, `@NullAndEmptySource` | null and empty text or collection |
| `@EnumSource(Status.class)` | all constants of an enum, or a selection |
| `@CsvSource` | rows with several columns |
| `@CsvFileSource(resources = "/prices.csv")` | rows from a file in `src/test/resources` |
| `@MethodSource("orders")` | whatever a method returns |
| `@FieldSource` | the same from a field |

Several can stand together. For a method that refuses useless names:

```java
@ParameterizedTest
@NullAndEmptySource
@ValueSource(strings = {" ", "\t"})
void refusesBlankNames(String name) {
    assertThrows(IllegalArgumentException.class, () -> new Customer(name));
}
```

In a CSV row, an empty column means `null`, and two single quotes `''` mean an empty text. Single quotes also protect a comma: `'Smith, Ann'`.

### Objects as arguments

CSV holds text, and JUnit converts it into numbers, enums, dates and other simple types. For real objects use a method:

```java
static Stream<Arguments> discounts() {
    return Stream.of(
        arguments("new customer", new Customer(0), 0),
        arguments("one year", new Customer(1), 5),
        arguments("ten years", new Customer(10), 15));
}

@ParameterizedTest(name = "{0}")
@MethodSource("discounts")
void growsWithTheYears(String title, Customer customer, int percent) {
    assertEquals(percent, Discount.percentFor(customer));
}
```

The method must be static, unless the class uses the lifecycle `PER_CLASS`. If you leave out the name in `@MethodSource`, JUnit looks for a method with the name of the test.

`name = "{0}"` sets the text in the report. `{0}` is the first argument, `{index}` the number of the run. Without a good name, objects appear as `Customer@4e25`.

### One rule per test

The body of a parameterized test should be a straight line. As soon as you write `if (expected == null) assertThrows(...)`, the rows follow **two** rules. Then write two tests, one for valid and one for invalid values. Logic inside a test needs a test itself.

Do not put fifty rows into a table because it is easy. Take the limits and one value for each group. A reader should see why each row exists.

### Whole classes with parameters

Since JUnit 5.13, `@ParameterizedClass` runs all tests of a class for each set of values. It is useful when several tests should run against two implementations of the same interface:

```java
@ParameterizedClass
@MethodSource("stores")
class StoreContractTest {
    private final Store store;

    StoreContractTest(Store store) { this.store = store; }

    static List<Store> stores() {
        return List.of(new MemoryStore(), new FileStore());
    }

    @Test
    void returnsWhatWasSaved() {
        store.save("7", "pen");
        assertEquals("pen", store.find("7"));
    }
}
```

### Exercise

`Grade.of(int points)` returns `F` below 50, `C` from 50, `B` from 70 and `A` from 90 up to 100. Values below 0 and above 100 are refused. Which parameterized tests do you write, and with which rows?

### Solution

```java
@ParameterizedTest
@CsvSource({"0,F", "49,F", "50,C", "69,C", "70,B", "89,B", "90,A", "100,A"})
void followsTheLimits(int points, Grade expected) {
    assertEquals(expected, Grade.of(points));
}

@ParameterizedTest
@ValueSource(ints = {-1, 101})
void refusesImpossiblePoints(int points) {
    assertThrows(IllegalArgumentException.class, () -> Grade.of(points));
}
```

Each limit appears with the value on both sides. JUnit converts the text `F` into the enum constant. The invalid values follow another rule, so they have their own test.

### Key points

- `@ParameterizedTest` needs a source and must not stand together with `@Test`.
- `@CsvSource` fits simple values, and `@MethodSource` fits objects.
- An empty CSV column is null, and `''` is an empty text.
- An `if` in the test body means that there are two rules, so write two tests.

### Questions

Question: What does an if statement inside a parameterized test usually tell you?
Answer: The rows do not all follow one rule. Split them into two tests, so each has one clear expectation and the test contains no logic of its own.

Question: When do you use MethodSource instead of CsvSource?
Answer: When the arguments are objects or need calculation, or when the rows are long. CSV is good for a few simple values that a reader can compare at a glance.

Question: What is the advantage of a parameterized test over a loop inside one test?
Answer: Each set of values is a test of its own in the report. If one fails, the others still run, and the name shows which values failed. A loop stops at the first failure and hides the rest.

## Organizing tests: names, nesting, tags and conditions
With twenty tests, order does not matter. With two thousand, you want to find the right one, run only the fast ones and see from the report which rule is broken. JUnit offers a few annotations for this.

### Names

The method name should state the rule: `refusesAnExpiredCard`, not `testPay3`. If you want normal sentences in the report, use `@DisplayName("refuses an expired card")`. To avoid writing everything twice, let JUnit create the text:

```java
@DisplayNameGeneration(DisplayNameGenerator.ReplaceUnderscores.class)
class CardPaymentTest {
    @Test
    void refuses_an_expired_card() { }
}
```

The report shows "refuses an expired card". The same can be set for the whole project in the file `src/test/resources/junit-platform.properties`.

### Nested classes

A class with many situations becomes clear if each situation gets its own inner class:

```java
class CartTest {
    Cart cart = new Cart();

    @Nested
    class WhenEmpty {
        @Test
        void costsNothing() { assertEquals(0, cart.total()); }
    }

    @Nested
    class WithOneItem {
        @BeforeEach
        void addItem() { cart.add("pen", 200); }

        @Test
        void costsThePriceOfTheItem() { assertEquals(200, cart.total()); }

        @Test
        void isEmptyAfterRemoving() {
            cart.remove("pen");
            assertEquals(0, cart.total());
        }
    }
}
```

`@Nested` classes must not be static, since they use the fields of the outer class. For each test, JUnit creates an outer and an inner object. The outer `@BeforeEach` runs first, then the inner one. In the report you read "CartTest, WithOneItem, isEmptyAfterRemoving". More than two levels are hard to follow.

### Tags

A **tag** is a label for filtering:

```java
@Tag("slow")
class ImportTest { }
```

```bash
./mvnw test -Dgroups=slow
./mvnw test -DexcludedGroups=slow
```

In Gradle, `useJUnitPlatform { excludeTags("slow") }`. Tags are plain text, so a typing mistake creates a tag that nobody runs. An annotation of your own prevents this:

```java
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Tag("slow")
@Test
@interface SlowTest { }
```

JUnit looks through such **composed annotations**. You now write `@SlowTest` instead of two annotations, and the compiler finds mistakes.

### Turning tests off

- `@Disabled("waits for ticket 412")` skips a test, and the report counts it. Always give a reason. A test that is commented out disappears from every report and is forgotten.
- Conditions run a test only where it makes sense: `@EnabledOnOs(OS.LINUX)`, `@EnabledForJreRange(min = JRE.JAVA_21)`, `@EnabledIfEnvironmentVariable(named = "CI", matches = "true")`, or `@EnabledIf("dockerIsRunning")` with a method of your own.
- An **assumption** decides inside the test:

```java
@Test
void readsTheRealPriceList() {
    Path file = Path.of("/data/prices.csv");
    assumeTrue(Files.exists(file), "price list is not on this machine");
    assertFalse(PriceList.read(file).isEmpty());
}
```

If the assumption is not met, the test is **aborted**, not failed. The report shows it as skipped. Be careful: a test that is skipped everywhere checks nothing. Look at the number of skipped tests from time to time.

### Help for typical needs

| Need | Annotation |
|---|---|
| an empty folder for files | `@TempDir Path folder` as a field or parameter |
| fail if it takes too long | `@Timeout(5)`, in seconds |
| run several times | `@RepeatedTest(10)` |
| close a resource after the test | `@AutoClose` on a field |

`@TempDir` creates a folder for the test and deletes it afterwards, including everything in it. `@Timeout` protects the build from a test that hangs. For a whole project, set `junit.jupiter.execution.timeout.default = 1m` in the properties file. `assertTimeout(ofSeconds(1), ...)` measures one call instead.

`@RepeatedTest` helps to provoke a test that fails now and then. Repeating it until it passes is not a repair.

### Tests created while running

`@TestFactory` returns a list of tests that exist only at run time, for example one for each file in a folder:

```java
@TestFactory
Stream<DynamicTest> everyTemplateCanBeRead() throws IOException {
    return Files.list(Path.of("src/main/templates"))
        .map(file -> dynamicTest(file.getFileName().toString(),
            () -> assertDoesNotThrow(() -> Template.parse(file))));
}
```

Setup methods run once for the factory and not for each dynamic test. In most cases a parameterized test is simpler.

### Exercise

A class has 14 tests for a login. They cover a normal user, a locked user and an unknown name. Each test begins with four lines that prepare the user. Two of them take 20 seconds each. Restructure it in words.

### Solution

Create three nested classes: `WithAnActiveUser`, `WithALockedUser` and `WithAnUnknownName`. Each has a `@BeforeEach` that prepares its user, so the four lines disappear from the tests. Give the two slow tests an own annotation with the tag `slow`, exclude it from the normal run, and run it on the build server in a separate step. Then look at why they need 20 seconds. If they wait for a lock time to pass, a clock that the test controls makes them fast, and the tag is no longer needed.

### Key points

- The name of a test states the rule that it checks.
- `@Nested` groups tests by situation, each with its own setup.
- Tags select tests, and composed annotations protect against typing mistakes.
- Skipped tests check nothing, so give a reason and watch their number.

### Questions

Question: What is the difference between a failed assertion and a failed assumption?
Answer: A failed assertion means that the code is wrong, and the test is red. A failed assumption means that the test makes no sense in this environment, so it is aborted and reported as skipped.

Question: How do you run only the fast tests before a commit?
Answer: I mark slow ones with a tag, best through a composed annotation, and exclude that tag in the normal build. The build server runs all of them in a second step. Integration tests can also live in their own source folder or follow another naming pattern.

Question: What are the benefits of nested test classes?
Answer: They group tests by situation, and each group has its own setup in addition to the outer one. The report reads like a description of the behavior. The setup is written once, and each test contains only what is special.

## Mockito: stubs and mocks
The class `PriceService` asks a remote service for the tax rate. In a unit test you do not want this call. It is slow, it may fail, and you cannot make it return a strange value. So you give the class a replacement that you control. **Mockito** creates such replacements, called **mocks**.

```xml
<dependency>
  <groupId>org.mockito</groupId>
  <artifactId>mockito-junit-jupiter</artifactId>
  <version>5.20.0</version>
  <scope>test</scope>
</dependency>
```

### The class under test

```java
public class PriceService {
    private final RateSource rates;
    private final AuditLog audit;

    public PriceService(RateSource rates, AuditLog audit) {
        this.rates = rates;
        this.audit = audit;
    }

    public int withTax(int cents, String country) {
        int percent = rates.percentFor(country);
        if (percent > 50) audit.warn("strange rate for " + country);
        return cents + cents * percent / 100;
    }
}
```

The two helpers come in through the constructor. This is called **dependency injection**, and it is what makes the class testable. If it created `new RemoteRateSource()` itself, the test could not replace it.

### The test

```java
@ExtendWith(MockitoExtension.class)
class PriceServiceTest {
    @Mock RateSource rates;
    @Mock AuditLog audit;
    @InjectMocks PriceService service;

    @Test
    void addsTheRateOfTheCountry() {
        when(rates.percentFor("DE")).thenReturn(19);

        assertEquals(1190, service.withTax(1000, "DE"));

        verifyNoInteractions(audit);
    }

    @Test
    void reportsAStrangeRate() {
        when(rates.percentFor("XX")).thenReturn(90);

        service.withTax(1000, "XX");

        verify(audit).warn("strange rate for XX");
    }
}
```

- `@ExtendWith(MockitoExtension.class)` lets Mockito create new mocks before each test.
- `@Mock` creates a replacement. `@InjectMocks` creates the real class and passes the mocks to its constructor.
- `when(...).thenReturn(...)` is **stubbing**: it fixes an answer.
- `verify(...)` checks that a call has happened.

A mock answers every method that you did not stub with a default: 0, false, null, an empty list or an empty `Optional`.

### How a mock can exist

`RateSource` is an interface without any implementation, and yet there is an object. Java can create a class at run time that sends each call to one function. For interfaces, the JDK has this built in:

```java
import java.lang.reflect.Proxy;
import java.util.*;

public class Main {
    interface RateSource { int percentFor(String country); }

    static final List<String> calls = new ArrayList<>();
    static final Map<String, Object> answers = new HashMap<>();

    static <T> T mock(Class<T> type) {
        Object proxy = Proxy.newProxyInstance(
            type.getClassLoader(), new Class<?>[] {type},
            (self, method, args) -> {
                String call = method.getName() + Arrays.toString(args);
                calls.add(call);
                return answers.getOrDefault(call, 0);
            });
        return type.cast(proxy);
    }

    public static void main(String[] args) {
        answers.put("percentFor[DE]", 19);
        RateSource rates = mock(RateSource.class);
        System.out.println(rates.percentFor("DE") + " " + rates.percentFor("XX"));
        System.out.println(calls);
    }
}
```

Output:
```text
19 0
[percentFor[DE], percentFor[XX]]
```

The list `calls` is what `verify` looks into, and the map `answers` is what `when` fills. Mockito does the same for classes too, by changing their code when they are loaded.

### Exceptions and changing answers

```java
when(rates.percentFor("??")).thenThrow(new UnknownCountryException("??"));
when(rates.percentFor("DE")).thenReturn(19, 7);      // first 19, then 7
when(rates.percentFor(anyString())).thenReturn(20);  // for every text
doThrow(new DiskFullException()).when(audit).warn(any());
```

The last form is needed for methods without a result, because `when(...)` needs a value as its argument. `anyString()` and `any()` are **matchers**. If you use a matcher for one argument, you must use matchers for all of them: `find(eq("DE"), anyInt())`. A plain value beside a matcher leads to `InvalidUseOfMatchersException`.

### Exercise

`ReminderService.sendDue()` asks `Invoices.overdue()` for a list and calls `Mailer.send(String address)` for each invoice. Write a test for two overdue invoices, and one for an empty list.

### Solution

```java
@Test
void writesToEachLateCustomer() {
    when(invoices.overdue()).thenReturn(List.of(
        new Invoice("ann@example.com"), new Invoice("raj@example.com")));

    service.sendDue();

    verify(mailer).send("ann@example.com");
    verify(mailer).send("raj@example.com");
    verifyNoMoreInteractions(mailer);
}

@Test
void sendsNothingWithoutLateInvoices() {
    service.sendDue();
    verifyNoInteractions(mailer);
}
```

The second test needs no stubbing, because a mock returns an empty list by default. The third check of the first test makes sure that nobody gets a third mail.

### Key points

- Pass helpers in through the constructor, so that a test can replace them.
- `when` fixes an answer, and `verify` checks that a call has happened.
- Calls that are not stubbed return 0, false, null or empty collections.
- If one argument uses a matcher, all of them must.

### Questions

Question: What is the difference between stubbing and verifying?
Answer: Stubbing prepares an answer that the code under test needs, with when and thenReturn. Verifying checks afterwards that the code made a certain call, with verify. Use stubs for input, and verify only for effects that matter, such as a sent mail.

Question: What does a mock return for a method that you did not stub?
Answer: A neutral default: 0 for numbers, false, null for most objects, and empty collections or Optionals. So a forgotten stub often shows itself as a NullPointerException or as a wrong result.

Question: Why is constructor injection good for tests?
Answer: The test can pass mocks or simple fakes without a framework and without reflection. The constructor also shows openly what the class needs. If it has eight parameters, that is a sign that the class does too much.

## Mockito in depth: captors, spies and common traps
Mockito is easy to begin with and easy to misuse. A test suite with too many mocks breaks at every small change and still misses real bugs. This lesson shows the remaining tools, and above all when to leave them alone.

### Looking at an argument

Sometimes the code under test creates an object and passes it to a mock. With an `ArgumentCaptor` you catch it and look inside:

```java
@Test
void savesTheOrderWithItsTotal() {
    service.place("ann", List.of(new Item("pen", 200), new Item("book", 1000)));

    ArgumentCaptor<Order> saved = ArgumentCaptor.forClass(Order.class);
    verify(orders).save(saved.capture());
    assertEquals(1200, saved.getValue().total());
    assertEquals("ann", saved.getValue().customer());
}
```

For one short condition, `verify(orders).save(argThat(o -> o.total() == 1200))` is enough, but its failure message says less.

### How often and in which order

```java
verify(mailer, times(2)).send(any());
verify(mailer, never()).send("blocked@example.com");
verify(mailer, atLeastOnce()).send(any());
verify(mailer, timeout(500)).send(any());   // code in another thread

InOrder order = inOrder(stock, payment);
order.verify(stock).reserve(17);
order.verify(payment).charge(1200);
```

Check an order only if it is really a rule, as here: first reserve, then charge.

### Answers that calculate

```java
when(orders.save(any())).thenAnswer(call -> {
    Order given = call.getArgument(0);
    return given.withId(5);
});
```

`thenAnswer` runs a function for every call. This imitates a store that gives an id. If your answers get longer than this, write a small class of your own that keeps orders in a map. Such a **fake** is often easier to read than ten stubs.

### Spies

A **spy** wraps a real object. Its methods really run, unless you replace one:

```java
List<String> list = spy(new ArrayList<>());
doReturn(100).when(list).size();
```

For spies use `doReturn(...).when(spy).method()`. With `when(spy.method())`, the real method would be called while you stub it. A spy on your own class usually means that the class does two things, and that one of them should be a class of its own.

### Static methods and new

`mockStatic` can replace static methods, inside a `try` block:

```java
try (var ids = mockStatic(OrderIds.class)) {
    ids.when(OrderIds::next).thenReturn("A-1");
    assertEquals("A-1", service.newDraft().id());
}
```

This works only in the thread of the test, and it hides a design problem. It is better to pass such things in: a `Supplier<String>` for ids, and a `java.time.Clock` for the time. `Clock.fixed(...)` then gives each test the same date.

### Strict stubs

With the Mockito extension, a stub that is never used makes the test fail with `UnnecessaryStubbingException`. A call of a stubbed method with other arguments fails as well (`PotentialStubbingProblem`). Both are helpful. The first shows remains of old tests, and the second shows that the code asked something else than you think. Remove the stub instead of switching to `lenient()`.

### What not to mock

- **Data classes and records.** Create real ones.
- **Your own simple helpers without outside effects.** Use the real ones. The test then covers more and breaks less.
- **Types that you do not own**, such as an HTTP client or JDBC. You would fix your own belief about their behavior. Put a small class of yours around them, mock that in unit tests, and test the small class itself against a real server or database.

The deeper reason: a mock says what you **expect** the partner to do. If `RateSource` really throws an exception for unknown countries, and your mock returns 0, the test is green and production fails. So for every important border you need at least one test with the real thing.

### A test that only repeats the code

```java
@Test
void place() {
    service.place(request);
    verify(mapper).toOrder(request);
    verify(validator).validate(any());
    verify(orders).save(any());
    verify(events).publish(any());
}
```

This describes the lines of the method. If you rename an inner step, it fails, although nothing is broken. If the total is wrong, it stays green. Check results and the effects that somebody outside can notice.

### Messages about agents

On newer Java versions you may see the warning that Mockito attaches itself as an agent, and that this will not be allowed in the future. Mockito changes classes while they are loaded. The clean way is to start the test process with `-javaagent:` and the path of the Mockito jar. Its documentation shows the few lines for Maven and Gradle.

### Exercise

A test contains `when(repo.find(7)).thenReturn(order)`, and the service calls `repo.find(7L)`, since the id became a `long`, with a second method `find(long)`. The test fails with a `NullPointerException`. Explain it, and say how strict stubs would help.

### Solution

`find(7)` and `find(7L)` now call two different methods. The stub belongs to the first, the service calls the second, and the mock answers with null. The service then uses the null. With the Mockito extension you would also read that the stub for `find(7)` was unnecessary, which leads directly to the cause. Change the stub to `find(7L)`, and remove the old method.

### Key points

- An `ArgumentCaptor` catches an object that was passed to a mock.
- For spies, use `doReturn(...).when(...)`.
- Do not mock data, simple helpers or foreign types.
- Check results and visible effects, not every inner call.

### Questions

Question: What is the difference between a mock and a spy?
Answer: A mock is an empty replacement whose methods return defaults until they are stubbed. A spy wraps a real object, so its methods run for real unless you replace them. A spy is rarely needed and often a hint that a class has two responsibilities.

Question: What does UnnecessaryStubbingException tell you, and how do you react?
Answer: The test prepared an answer that the code never asked for. Either the stub is a leftover, or the code takes another path than the author thought. I find out which one it is and remove or correct the stub, instead of making it lenient.

Question: What is the problem with tests that verify every call?
Answer: They repeat the implementation. Each harmless change breaks them, and a wrong result can stay unnoticed. I verify only effects that matter outside, and otherwise check the returned value or the state.

Question: How do you test code that uses the current time?
Answer: I give the class a java.time.Clock through the constructor. In production it gets the system clock, and in the test Clock.fixed with a known moment. Then the result is always the same, and no static method has to be mocked.
