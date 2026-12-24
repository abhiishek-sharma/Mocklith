---
title: Testing Spring applications
level: intermediate
---

## Unit tests and web slice tests
A test should fail for one clear reason and run fast. Spring can start parts of your application for a test, but that costs seconds. So the first question is always: do I need Spring here at all?

| Kind | Starts | Time | Good for |
|---|---|---|---|
| Unit test | nothing | milliseconds | rules and calculations |
| Slice test | one layer | about a second | mapping, JSON, queries |
| Full test | the whole application | several seconds | wiring, important flows |

Most tests should be in the first row. Full tests catch problems of cooperation, but they are slow and say less clearly what is broken.

### Without Spring

Constructor injection pays off here. Create the class with `new` and pass what the test controls.

```java
class CouponServiceTest {
    private final Clock clock =
        Clock.fixed(Instant.parse("2026-05-10T10:00:00Z"), ZoneOffset.UTC);

    @Test
    void couponIsValidOnItsLastDay() {
        CouponStore store = code -> LocalDate.of(2026, 5, 10);
        var service = new CouponService(store, clock);

        assertThat(service.valid("SPRING")).isTrue();
    }
}
```

`CouponStore` has one method, so a lambda is a fake. The fixed clock makes the test give the same result tomorrow.

For larger interfaces, **Mockito** creates stand-in objects, called **mocks**. You say what they answer, and afterwards you can ask how they were used.

```java
@ExtendWith(MockitoExtension.class)
class OrderServiceTest {
    @Mock OrderRepository orders;
    @Mock StockService stock;
    @InjectMocks OrderService service;

    @Test
    void savesNothingWhenStockIsMissing() {
        doThrow(new OutOfStockException(17, 0)).when(stock).take(17, 1);

        assertThatThrownBy(() -> service.place(new NewOrder(17, 1)))
            .isInstanceOf(OutOfStockException.class);

        verify(orders, never()).save(any());
    }
}
```

Use `verify` only for effects that matter, such as "no mail was sent". A test that checks every call repeats the code and breaks with each harmless change. Do not mock your own data classes or simple helpers; use the real ones.

### What a unit test cannot see

A controller called with `new` works, but the test says nothing about the path, the JSON, the validation or the security. These come from annotations, and only Spring reads them. For that there is a **slice test**: Spring starts only the web layer.

```java
@WebMvcTest(OrderController.class)
@Import(SecurityConfig.class)
class OrderControllerTest {
    @Autowired MockMvcTester mvc;
    @MockitoBean OrderService service;

    @Test
    @WithMockUser
    void rejectsQuantityZero() {
        assertThat(mvc.post().uri("/api/orders").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"productId": 17, "quantity": 0}
                    """))
            .hasStatus(HttpStatus.BAD_REQUEST);

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser
    void returnsTheOrder() {
        when(service.get(5)).thenReturn(new OrderView(5, "OPEN"));

        assertThat(mvc.get().uri("/api/orders/5"))
            .hasStatusOk()
            .bodyJson().extractingPath("$.status").isEqualTo("OPEN");
    }
}
```

- `@WebMvcTest` creates the named controller, the advice classes, JSON support, validation and the security filters. Services and repositories are not created.
- `@MockitoBean` puts a mock into the container in place of the real service. Older code uses `@MockBean`, which no longer exists in Boot 4.
- No server and no port are used. The request goes directly into the `DispatcherServlet`.
- `MockMvcTester` is the newer interface with AssertJ. Older tests use `MockMvc` with `mvc.perform(get("/api/orders/5")).andExpect(status().isOk())`.

In Boot 4 each technology has its own test starter, for example `spring-boot-starter-webmvc-test` and `spring-boot-starter-security-test`.

### Testing security

`@WithMockUser(roles = "ADMIN")` sets the caller. For an API with tokens, use `.with(jwt().jwt(t -> t.subject("42")).authorities(...))`. Write at least three tests for each protected endpoint: without sign-in expect 401, with the wrong role 403, and with a foreign object 404. The last one finds the hole from the security chapter.

### Testing only JSON

`@JsonTest` starts nothing but the JSON support. It fits when the exact form of a message is a contract with others. It is the fastest way to learn that a renamed field breaks clients.

> A good test name says the rule: `rejectsQuantityZero`, not `testCreate2`. When it fails in the build, the name alone should tell what is wrong.

### Exercise

`DiscountController` has `GET /discount?total=...` and calls `DiscountService`, which gives 5 percent from 100.00 upwards. Which tests do you write, and of what kind?

### Solution

The rule belongs to unit tests of `DiscountService` without Spring: 99.99, 100.00, 100.01 and 0. These are the edges, where mistakes hide. For the controller, a slice test with a mocked service: a valid request gives 200 and the right JSON field, a missing or broken `total` gives 400. No test needs the whole application, because nothing here depends on the cooperation of many parts.

### Key points

- Test rules without Spring, with `new`, fakes and a fixed clock.
- Mocks are for things at the border. Verify only effects that matter.
- `@WebMvcTest` checks paths, JSON, validation and security with mocked services.
- Test for each protected endpoint: not signed in, not allowed, not the owner.

### Questions

Question: When do you not need Spring in a test?
Answer: Whenever the class can be created with new, which is the case for services with constructor injection. The test is then thousands of times faster than one that starts a context. I use Spring only for what annotations do, such as mapping, validation, queries and wiring.

Question: What does @WebMvcTest load, and what not?
Answer: It loads the web layer: the chosen controllers, advice classes, converters, validation and security filters. It does not load services, repositories or the database, so those are replaced with @MockitoBean. No real server is started.

Question: What is the danger of too many mocks?
Answer: The test then only repeats how the code calls its helpers. It breaks at every change of the structure and still passes when the real parts do not fit together. I use real objects where they are simple and mocks only for slow or outside parts.

Question: How do you test code that depends on the current time?
Answer: I inject a Clock and use LocalDate.now(clock) or Instant.now(clock) in the code. The test passes Clock.fixed with the exact moment, so it covers edges such as the last valid day and gives the same result every day.

## Database tests, containers and full application tests
A mocked repository always answers what you told it. It cannot tell you that the query is wrong, that a column is missing or that a unique index stops the second insert. For that you need a real database.

### Use the same database as production

An in-memory database such as H2 starts quickly, but it is a different product. It has other types, other locking and other SQL. Tests pass there and the code fails in production, or you avoid good features to keep the tests alive. **Testcontainers** is a library that starts the real database in a container for the test and removes it afterwards. The machine needs a container runtime such as Docker.

```java
@DataJpaTest
@Testcontainers
class OrderRepositoryTest {
    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres =
        new PostgreSQLContainer("postgres:17-alpine");

    @Autowired OrderRepository orders;
    @Autowired TestEntityManager db;

    @Test
    void findsOnlyOpenOrdersOfTheCustomer() {
        Customer mina = db.persist(new Customer("Mina"));
        Customer ben = db.persist(new Customer("Ben"));
        Order open = db.persist(new Order(mina, OrderStatus.OPEN));
        db.persist(new Order(mina, OrderStatus.PAID));
        db.persist(new Order(ben, OrderStatus.OPEN));
        db.flush();
        db.clear();

        assertThat(orders.findByCustomerIdAndStatus(
                mina.getId(), OrderStatus.OPEN))
            .extracting(Order::getId)
            .containsExactly(open.getId());
    }
}
```

- `@DataJpaTest` starts the data layer only: entities, repositories, Flyway and the data source.
- `@Container` on a static field starts one container for the whole class.
- `@ServiceConnection` tells Boot to take address, user and password from the container, so you write no properties.
- Your migrations run at the start, so they are tested as well.

`flush` and `clear` are important. Without `flush`, inserts may never be sent. Without `clear`, the query may return the objects from the persistence context, and you test memory and not the table.

Each `@DataJpaTest` method runs in a transaction that is rolled back at the end. So tests do not see each other's rows. The price: things that happen only at a commit are not tested. For those, such as an `AFTER_COMMIT` listener or two competing transactions, switch the outer transaction off with `@Transactional(propagation = Propagation.NOT_SUPPORTED)` and clean up yourself.

### The whole application

```java
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@AutoConfigureRestTestClient
@Import(ContainerConfig.class)
class OrderFlowTest {
    @Autowired RestTestClient client;

    @Test
    void anOrderCanBePlacedAndRead() {
        URI location = client.post().uri("/api/orders")
            .contentType(MediaType.APPLICATION_JSON)
            .body(new NewOrder(17, 2))
            .exchange()
            .expectStatus().isCreated()
            .returnResult(OrderView.class)
            .getResponseHeaders().getLocation();

        client.get().uri(location).exchange()
            .expectStatus().isOk()
            .expectBody().jsonPath("$.quantity").isEqualTo(2);
    }
}
```

This starts everything, with a real server on a free port. `RestTestClient` is new in Spring Framework 7. In Boot 3 use `TestRestTemplate` or `WebTestClient`. Test here only the few flows that earn the money: place an order, pay, sign in.

A test with a real port runs in another thread than the server. So `@Transactional` on the test does not roll back what the server wrote. Give each test its own data, for example a new customer, or empty the tables before each test.

### Why the suite becomes slow

Spring keeps a started application context in memory and reuses it for the next test class, but only if the configuration is the same. These make it different: another set of `@MockitoBean` fields, other properties, another profile, other imported classes. Ten test classes with ten combinations of mocks start the application ten times.

- Write one base class or one annotation for all full tests, with the same setup.
- Avoid `@MockitoBean` in full tests. Replace partner services by a small fake HTTP server, which also tests your client.
- Do not use `@DirtiesContext`. It throws the context away. Fix the test that leaves something behind.
- Share the containers: define them as beans in one configuration class that all tests import.

```java
@TestConfiguration(proxyBeanMethods = false)
class ContainerConfig {
    @Bean
    @ServiceConnection
    PostgreSQLContainer postgres() {
        return new PostgreSQLContainer("postgres:17-alpine");
    }
}
```

The same class can start your application for development, with a database that needs no installation: a `main` method in the test folder calls `SpringApplication.from(ShopApplication::main).with(ContainerConfig.class).run(args)`.

### Testing calls to partners

For code with `RestClient`, `@RestClientTest` gives a `MockRestServiceServer` that plays the partner. Test not only the good answer. Test 500, a timeout, an empty body and an unknown field. These are the cases that hurt at night.

### Waiting for work in the background

A message listener does its work a moment later. Never write `Thread.sleep(5000)`. It is too long on good days and too short on bad ones. The library Awaitility asks again and again until the condition is true or the time is up:

```java
await().atMost(Duration.ofSeconds(10))
    .untilAsserted(() -> assertThat(orders.countByStatus(PAID)).isEqualTo(1));
```

> Run the test suite with a slow network and in random order from time to time. Tests that depend on an order or on speed fail only in the build, and only sometimes, and then people stop trusting them.

### Exercise

The suite has 40 classes with `@SpringBootTest` and takes 14 minutes. The log shows 23 starts of the application. Give a plan with three steps.

### Solution

First, find out why the contexts differ: search for `@MockitoBean`, `properties`, `@ActiveProfiles` and `@DirtiesContext`. Bring all classes to one shared setup, so that one or two contexts remain. Second, move checks to a cheaper kind: rules to unit tests, mapping and validation to `@WebMvcTest`, queries to `@DataJpaTest`. Third, share one database container and give each test its own data in place of a cleanup by restart. Most of the gain comes from step one, because each start costs many seconds.

### Key points

- Test queries against the real type of database, in a container.
- Use `flush` and `clear` in repository tests, or you test the memory.
- Contexts are reused only for the same configuration. Different mocks mean new starts.
- Full tests are for a few important flows, each with its own data.
- Wait for a condition, never for a fixed time.

### Questions

Question: Why not use H2 for repository tests?
Answer: It behaves differently from the production database in types, functions, locking and constraints. A test can pass on H2 and the query can fail in production. With Testcontainers the real database runs in a container, and the migrations are tested too.

Question: Why did the integration test suite become so slow?
Answer: Usually the Spring context is started many times. Spring reuses it only for the same configuration, and each different set of mock beans, properties or profiles needs a new one. Sharing one setup and moving tests to slices or plain unit tests helps most.

Question: @DataJpaTest passes, but in production the entity is not stored. What could the test have missed?
Answer: The test runs in one transaction that is rolled back, and reads may come from the persistence context. Without flush and clear the insert is maybe never sent. Also a missing @Transactional in the service does not show, because the test itself provides a transaction.

Question: How do you test a listener that works in the background?
Answer: Trigger it, then poll for the expected state with a limit, for example with Awaitility. A fixed sleep is either too long or not long enough. The code under test can also offer a hook, but waiting for the visible result is closer to reality.
