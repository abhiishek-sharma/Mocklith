---
title: Spring, databases and a project
level: advanced
---

## Testing Spring code in short
Most Java jobs mean Spring, so interviewers combine the two subjects. The most important sentence first: **most tests of a Spring application need no Spring**. The framework creates objects and connects them. In a test you can do that yourself with `new`, and it takes a millisecond instead of seconds.

### Level 1: plain unit tests

```java
class DiscountServiceTest {
    private final Clock clock =
        Clock.fixed(Instant.parse("2026-05-01T10:00:00Z"), ZoneOffset.UTC);
    private final DiscountService service = new DiscountService(clock);

    @Test
    void givesTenPercentInMay() {
        assertEquals(900, service.reduce(1000));
    }
}
```

`DiscountService` has the annotation `@Service`, and the test does not care. This works if the class gets its helpers through the constructor. A class with `@Autowired` on private fields cannot be created by hand, which is a good reason to avoid that form.

### Level 2: a slice of the application

Paths, JSON, validation and security of a controller come from annotations that only Spring reads. A **slice test** starts just the part that is needed:

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean OrderService orders;

    @Test
    void answersWithTheOrder() throws Exception {
        when(orders.find(5)).thenReturn(new OrderView(5, "OPEN"));

        mvc.perform(get("/api/orders/5"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("OPEN"));
    }

    @Test
    void refusesAnOrderWithoutItems() throws Exception {
        mvc.perform(post("/api/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"items\": []}"))
            .andExpect(status().isBadRequest());

        verifyNoInteractions(orders);
    }
}
```

- `@WebMvcTest` creates the controller and the web parts of Spring, but no services and no database.
- `@MockitoBean` puts a mock into Spring's container. Older code uses `@MockBean`, which was removed in Spring Boot 4.
- `MockMvc` sends a request through Spring without a real network connection.

If the project uses Spring Security, the slice contains its filters as well. A POST then needs a user and a CSRF token in the test, or it is answered with 401 or 403.

Another slice is `@DataJpaTest`, which starts only the database part. It wraps each test in a transaction and rolls it back at the end, so tests leave no rows behind. One effect of this is that a missing `flush` can hide errors. A unique constraint is checked by the database only when the statement is sent, so call `entityManager.flush()` before you expect the error.

### Level 3: the whole application

```java
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
class ShopApplicationTest {
    @LocalServerPort int port;

    @Test
    void startsAndAnswers() {
        RestClient client = RestClient.create("http://localhost:" + port);

        String answer = client.get().uri("/health").retrieve().body(String.class);

        assertTrue(answer.contains("UP"));
    }
}
```

`@SpringBootTest` starts everything. Use a handful of such tests for the most important paths. They find wrong wiring and missing settings. With a real port, the request runs in another thread, so `@Transactional` on the test does **not** roll back what the server has written.

### Why Spring tests get slow

Spring stores a started **application context** and uses it again for the next class with the **same configuration**. Every difference creates a new one: another set of `@MockitoBean`, another profile, other properties. `@DirtiesContext` throws it away. Thirty classes with thirty different combinations mean thirty starts of several seconds. Put the common configuration into one annotation or parent class, and use mocks in full tests only for partners outside.

### Choosing the level

| Question | Test |
|---|---|
| Is the calculation right? | plain unit test |
| Do path, JSON, validation and rights fit? | `@WebMvcTest` |
| Is the query right? | `@DataJpaTest` with the real database product |
| Does everything fit together? | few `@SpringBootTest` |

### Exercise

A class `InvoiceServiceTest` has `@SpringBootTest`, three `@MockitoBean` and 25 tests for tax rules. It takes 12 seconds. What do you change?

### Solution

Remove Spring from it. Create `new InvoiceService(...)` with Mockito mocks or simple fakes, since the tax rules need no framework. Then the 25 tests take a few milliseconds. The special combination of three mocks had also forced Spring to start an extra context. If one test really checks the cooperation with the database, move it to an integration test that uses the common configuration.

### Key points

- Test rules without Spring, by calling the constructor.
- `@WebMvcTest` and `@DataJpaTest` start only a part of the application.
- `@MockitoBean` replaces an object in Spring's container, and `@Mock` knows nothing of Spring.
- Different configurations prevent the reuse of the context and make the suite slow.

### Questions

Question: What is the difference between @Mock and @MockitoBean?
Answer: @Mock is plain Mockito. It creates a mock that the test passes on itself. @MockitoBean creates a mock and puts it into Spring's application context in place of the real bean, so it needs a Spring test. It also changes the configuration, which can force a new context.

Question: When do you use @WebMvcTest and when @SpringBootTest?
Answer: @WebMvcTest starts only the web layer, so I use it for paths, status codes, JSON, validation and security of a controller, with mocked services. @SpringBootTest starts the whole application, and I use a few of them to show that all parts work together.

Question: Your Spring tests take ten minutes. What are the first two things you look at?
Answer: How many application contexts are started, because each different set of mocks, profiles or properties needs a new one. And how many tests use Spring although they only check rules. The first are unified, and the second become plain unit tests.

## Integration tests with real partners
Mocks tell you that your code asks the question that you had in mind. They do not tell you whether the database understands the question. For the borders of your program you need tests with the real thing: the same database product, a real HTTP connection, real files.

### Why not an in-memory database?

Many projects test with H2, a small database inside the Java process, and use PostgreSQL in production. The two differ in functions, data types, locking and messages. A query can work in one and fail in the other. The tests are then fast and prove little. Today you can start the real product for a test run in a container.

### Testcontainers

The library **Testcontainers** starts containers from Java and removes them afterwards. It needs Docker or a compatible program on the machine.

```java
@Testcontainers
class OrderStoreIT {
    @Container
    static final PostgreSQLContainer DB =
        new PostgreSQLContainer("postgres:18-alpine");

    private OrderStore store;

    @BeforeEach
    void emptyTables() throws SQLException {
        store = new OrderStore(DB.getJdbcUrl(), DB.getUsername(),
            DB.getPassword());
        store.createTables();
        store.deleteAll();
    }

    @Test
    void findsOrdersOfOneCustomerNewestFirst() {
        store.save(new Order("ann", 1200, LocalDate.of(2026, 5, 1)));
        store.save(new Order("ann", 800, LocalDate.of(2026, 5, 9)));
        store.save(new Order("raj", 500, LocalDate.of(2026, 5, 5)));

        List<Order> found = store.findByCustomer("ann");

        assertEquals(List.of(800, 1200),
            found.stream().map(Order::cents).toList());
    }
}
```

- `@Testcontainers` is an extension that starts and stops the containers.
- `@Container` on a **static** field means one container for the class. On a normal field, each test gets a new one, which is slow.
- The container uses a random free port, so you ask it for the address.
- The example uses version 2 of Testcontainers. In version 1 the class has a type parameter and is written `PostgreSQLContainer<?>`.
- The name ends with `IT`, so that Maven runs it with Failsafe in the phase `integration-test`.

If several classes need the database, start the container once for all of them, in a shared static field or an extension. In Spring Boot, `@ServiceConnection` on the container sets the connection data of the application by itself.

### Clean data

Starting the database is expensive, and deleting rows is cheap. So keep it running and clean the data. There are three ways:

1. Empty the tables **before** each test. Before is better than after, because a failed run leaves its data for you to look at.
2. Run each test in a transaction and roll it back. Fast, but it does not work if the code under test opens its own transactions or runs in another thread.
3. Give each test its own data, for example a customer with a random name, and check only that. This also works in parallel runs.

### HTTP partners

For the other side of an HTTP call, start a small server in the test, as in the lesson on extensions, or use WireMock, which offers matchers and prepared answers. Test above all what goes wrong:

```java
@Test
void givesUpAfterTheTimeLimit() {
    server.createContext("/rates/DE", exchange -> {
        try { Thread.sleep(2000); } catch (InterruptedException e) { return; }
        exchange.close();
    });
    var client = new RateClient(address, Duration.ofMillis(200));

    assertThrows(RateUnavailableException.class,
        () -> client.percentFor("DE"));
}
```

A list for each client: status 404, status 500, an answer that is no valid JSON, no answer at all, a very slow answer. A mock would never show you what your real HTTP library does in these cases.

Whether the real partner behaves as your fake server does is another question. **Contract tests** compare both sides with a shared description, so that a change on their side is noticed.

### How many?

Unit tests are fast and exact, and they do not see the borders. Integration tests see them, and they are slower and tell you less about the place of a mistake. So test all rules in unit tests, and for each border a few cases: one success for every query or call, and the errors that your code treats in a special way.

### Exercise

`UserStore.save` must refuse a second user with the same mail address. The rule is a unique constraint in the database. A unit test with a mocked JDBC connection exists. What does it prove, and what do you write instead?

### Solution

It proves only that the code reacts to an error that the test itself invented. Whether the constraint exists, and which error PostgreSQL really sends, remains open. Write an integration test with the real database: save one user, save another one with the same address in other capital letters, and expect your `DuplicateMailException`. The second detail finds out whether the constraint treats upper and lower case as the rule demands.

### Key points

- Test borders with the real product, for example in a container.
- A static container serves a whole class, and shared ones serve the whole run.
- Clean the data before each test, or give every test its own data.
- For HTTP clients, test errors and slow answers above all.

### Questions

Question: What is wrong with using H2 in tests if production runs PostgreSQL?
Answer: The two databases differ in SQL functions, types, locking and constraints. A test can pass on H2 and the query fails on PostgreSQL, or the other way round. With containers the real product is available in seconds, so the compromise is no longer needed.

Question: Why do you clean the database before a test and not after it?
Answer: If a run is stopped or a test fails, the cleanup afterwards may not happen, and the next test starts with old rows. Cleaning before guarantees a known state. In addition, the data of a failed test stays there and can be examined.

Question: Which cases do you test for a client of a remote service?
Answer: A normal answer, and then the failures: not found, server error, invalid content, a refused connection and an answer that takes too long. I check that the client uses its time limit and turns each case into a clear error for the caller.

## Project: test a loyalty points service
You will build a small service with its tests, in the order in which an experienced developer would do it. Customers collect points: one point per full euro, twice as many for gold members, and on the birthday 50 points extra. Points are stored, and a customer gets a mail when they reach 1,000.

### Step 1: the rule without anything around it

The calculation needs no database and no mail. So it becomes a class without helpers, and its tests need no mocks.

```java
public record Customer(String id, boolean gold, MonthDay birthday) {}

public class PointRules {
    public int pointsFor(int cents, Customer customer, LocalDate day) {
        if (cents < 0) throw new IllegalArgumentException("negative: " + cents);
        int points = cents / 100;
        if (customer.gold()) points *= 2;
        if (customer.birthday().equals(MonthDay.from(day))) points += 50;
        return points;
    }
}
```

```java
class PointRulesTest {
    static final LocalDate MAY_1 = LocalDate.of(2026, 5, 1);
    static final Customer ANN =
        new Customer("ann", false, MonthDay.of(8, 20));
    static final Customer GOLD =
        new Customer("raj", true, MonthDay.of(5, 1));
    final PointRules rules = new PointRules();

    @ParameterizedTest(name = "{0} cents give {1} points")
    @CsvSource({"0,0", "99,0", "100,1", "1999,19"})
    void countsOnlyFullEuros(int cents, int points) {
        assertEquals(points, rules.pointsFor(cents, ANN, MAY_1));
    }

    @Test
    void doublesForGoldAndAddsTheBirthdayAfterwards() {
        assertEquals(70, rules.pointsFor(1000, GOLD, MAY_1));
    }

    @Test
    void refusesNegativeAmounts() {
        assertThrows(IllegalArgumentException.class,
            () -> rules.pointsFor(-1, ANN, MAY_1));
    }
}
```

The second test fixes a detail that the text left open: is the bonus doubled too? 10 euros give 10 points, doubled 20, plus 50 are 70. If the bonus were doubled, it would be 120. Such questions belong to the product owner, and the test then keeps the answer.

### Step 2: the service with its partners

```java
public class PointService {
    private final PointStore store;
    private final Mailer mailer;
    private final PointRules rules = new PointRules();
    private final Clock clock;

    public PointService(PointStore store, Mailer mailer, Clock clock) {
        this.store = store;
        this.mailer = mailer;
        this.clock = clock;
    }

    public int purchase(Customer customer, int cents) {
        int before = store.balance(customer.id());
        int after = before
            + rules.pointsFor(cents, customer, LocalDate.now(clock));
        store.save(customer.id(), after);
        if (before < 1000 && after >= 1000) {
            mailer.send(customer.id(), "You have " + after + " points");
        }
        return after;
    }
}
```

`PointRules` is not passed in and not mocked. It is a simple helper of our own. For the store, the test uses a **fake**, a small class with a map, and for the mailer a mock, because there only the call is interesting.

```java
@ExtendWith(MockitoExtension.class)
class PointServiceTest {
    static class MemoryStore implements PointStore {
        final Map<String, Integer> points = new HashMap<>();
        public int balance(String id) { return points.getOrDefault(id, 0); }
        public void save(String id, int value) { points.put(id, value); }
    }

    final MemoryStore store = new MemoryStore();
    @Mock Mailer mailer;
    PointService service;

    @BeforeEach
    void createService() {
        Instant noon = Instant.parse("2026-05-01T12:00:00Z");
        Clock clock = Clock.fixed(noon, ZoneOffset.UTC);
        service = new PointService(store, mailer, clock);
    }

    @Test
    void sendsOneMailWhenTheLimitIsReached() {
        store.save("ann", 990);

        service.purchase(PointRulesTest.ANN, 1000);
        service.purchase(PointRulesTest.ANN, 1000);

        assertEquals(1010, store.balance("ann"));
        verify(mailer, times(1)).send("ann", "You have 1000 points");
        verifyNoMoreInteractions(mailer);
    }
}
```

One test covers the limit exactly (990 plus 10) and the rule that the mail comes only once.

### Step 3: the real store

Write `JdbcPointStoreIT` with Testcontainers, as in the lesson before. It needs only three cases: an unknown customer has 0 points, a saved value is read again, a second save replaces the first. If the fake and the real store should behave in the same way, run the same three tests against both, with a parameterized class.

### Step 4: what is still missing?

Read the service again as a skeptic. Two purchases at the same time read the same old balance, and one of them gets lost. No unit test above notices this. The repair belongs into the store: a method `add(id, points)` that adds in one SQL statement. An integration test with two threads shows the difference.

What happens if the mail server is down after the points were saved? Now the customer gets an error although the points are there. Decide on the behavior, write a test with `doThrow(...).when(mailer).send(any(), any())`, and then change the code.

### Step 5: look at the coverage

JaCoCo shows which lines and branches the tests have run. A line that was never run is surely untested. A line that was run is not necessarily checked. Use the report to find gaps, and not as a goal in percent. A quick test of the tests: change `>=` to `>` in the service. If nothing turns red, a case is missing. Tools such as PIT do this automatically, which is called **mutation testing**.

### Key points

- Separate rules from partners, and most tests need no mocks.
- Use fakes for stores and mocks for effects such as mails.
- Pass a `Clock` in, so that every day can be tested.
- Look for races and failures of partners, which happy tests do not show.

### Questions

Question: Why does the project use a fake for the store and a mock for the mailer?
Answer: The store has state: what is saved must be read again. A small class with a map shows that naturally, while a mock would need many stubs. For the mailer only the fact and the content of the call matter, which verify checks directly.

Question: All tests are green with 100 percent line coverage. What can still be wrong?
Answer: Lines can run without their result being checked. Missing requirements, races between threads, wrong SQL, failures of partners and unusual values are not visible in the number. Coverage finds untested code, but it does not prove tested code right.

Question: How do you find out whether your tests would notice a mistake?
Answer: I change the code on purpose, for example a comparison sign, and see whether a test fails. Mutation testing tools do this systematically and list the changes that no test has noticed.
