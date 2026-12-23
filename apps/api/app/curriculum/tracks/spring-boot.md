---
title: Spring Boot
group: frameworks
summary: Build Java services with dependency injection, auto-configuration, JPA and transactions.
aliases: SpringBoot, Spring Framework, Spring MVC, Spring Data JPA
---

# Basic

## Starters and auto-configuration
Spring is a large set of Java libraries. Spring Boot makes them quick to start with. A starter is one dependency that brings the libraries for a job in versions that fit together. Auto-configuration then looks at what is on the class path and in your settings, and creates sensible objects for you. With the web starter, you get an embedded web server and JSON support without setup, so the app runs from a plain `main` method. If you define your own object of the same kind, Boot usually steps back and uses yours. Nothing is hidden for good: start with `--debug` to see a report of what was configured and why.

```java
package com.example.shop;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class ShopApplication {
    public static void main(String[] args) {
        SpringApplication.run(ShopApplication.class, args);
    }
}
```

Question: What does auto-configuration do, and what happens when you define your own bean instead?
Answer: It creates common objects based on the libraries and settings it finds. If you define your own bean of that kind, Boot usually does not create its default and uses yours.

## Beans and constructor injection
A bean is an object that Spring creates and manages. Classes marked with `@Component`, `@Service` or `@Repository` are found by scanning the package of your main class and the packages below it. When a bean needs another one, ask for it in the constructor. Spring passes it in. With constructor injection the fields can be `final`, missing parts are noticed at startup, and a unit test can create the class with plain `new`.

By default there is one instance of each bean for the whole app, and many requests use it at the same time. So never keep data of one request in a field.

```java
@Service
public class OrderService {
    private final OrderRepository orders;
    private final MailSender mail;

    public OrderService(OrderRepository orders, MailSender mail) {
        this.orders = orders;
        this.mail = mail;
    }

    public void place(Order order) {
        orders.save(order);
        mail.sendReceipt(order);
    }
}
```

Question: Why is it a bug to store the current user in a field of a service class?
Answer: A service is a single shared instance by default, and many requests use it at once. One request would overwrite the user of another. Pass the user as a method parameter instead.

## REST controllers
A class with `@RestController` handles web requests, and its return values are written to the response as JSON. `@GetMapping` and similar annotations connect a method to a path and an HTTP method. `@PathVariable` reads a part of the path, `@RequestParam` reads the query string, and `@RequestBody` turns JSON into an object. Keep controllers thin: read the request, call a service, return the answer. Return a small response class, often a Java record, not your database entity. An entity can leak private columns, and it ties your public API to your tables.

```java
@RestController
@RequestMapping("/orders")
public class OrderController {
    private final OrderService service;

    public OrderController(OrderService service) {
        this.service = service;
    }

    @GetMapping("/{id}")
    public OrderView one(@PathVariable long id) {
        return service.find(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderView create(@RequestBody NewOrder body) {
        return service.create(body);
    }
}
```

Question: Why should a controller return a separate response class instead of the database entity?
Answer: The entity may contain fields the client must not see, and any table change would change the public API. A separate class makes you choose exactly what is sent.

# Intermediate

## Spring Data and the N+1 problem
With Spring Data JPA you declare an interface, and Spring creates the code. It can build a query from a method name, or you write one with `@Query`. A lazy relation is loaded only when you touch it. Collections are lazy by default, and single relations such as a customer are often marked lazy too. If you load 100 orders and read the customer of each, you can get one query for the orders and up to 100 more. Turn on SQL logging in development to see this.

Load what you need in one query with a `join fetch` or an `@EntityGraph`, or select only the needed columns into a record. Changing the mapping to eager is a poor fix. Every load then pays for it, and a written query can still run one extra query per row. If you touch a lazy relation after the session is closed, you get a `LazyInitializationException`.

```java
public interface OrderRepository extends JpaRepository<Order, Long> {

    List<Order> findByStatus(OrderStatus status);

    @Query("select o from Order o join fetch o.customer where o.status = :status")
    List<Order> findWithCustomer(@Param("status") OrderStatus status);
}
```

Question: Showing 100 orders with customer names runs 101 queries. What is happening and how do you fix it?
Answer: The customers are loaded lazily, one query for each order. Fetch them together with a join fetch or an entity graph, or select only the needed fields in one query.

## Configuration and profiles
The same build should run in every environment, so settings must live outside the code. Boot reads them from `application.yml`, environment variables and command line arguments, and later sources win over earlier ones. An environment variable therefore overrides the file. `@ConfigurationProperties` binds a group of settings to a typed class. Add `@Validated` and constraints, and the app refuses to start with a bad value. That is better than failing on the first request.

A profile switches settings or beans on for one environment, such as `dev`. Keep the number of profiles small, because each one is a version of the app you must test. Never commit passwords. Pass them in from the environment or a secret store.

```java
@Validated
@ConfigurationProperties(prefix = "payments")
public record PaymentSettings(
        @NotBlank String baseUrl,
        @NotNull Duration timeout,
        @Min(0) @Max(5) int retries) {
}

@Configuration
@EnableConfigurationProperties(PaymentSettings.class)
class PaymentConfig {
}
```

Question: Why is it better to bind settings to a validated class than to read single values where they are needed?
Answer: All settings of one topic are in one typed place, and wrong or missing values stop the app at startup. Otherwise a mistake might show up only when the first request uses that value.

## Validation and error responses
Put rules on the input class with annotations such as `@NotBlank`, and add `@Valid` to the parameter. Spring then checks the body before your method runs and answers with status 400 if a rule is broken. Without `@Valid`, the annotations on the body are silently ignored, which is an easy mistake to miss.

For other errors, collect the handling in one class with `@RestControllerAdvice`. Each method there turns one type of exception into a response. `ProblemDetail` gives a standard JSON format for errors. Return messages that help the client, but never the text of an unexpected exception, because it can reveal table names or file paths.

```java
public record NewOrder(@NotBlank String sku, @Positive int quantity) {
}

@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler(OrderNotFoundException.class)
    ProblemDetail notFound(OrderNotFoundException e) {
        ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.NOT_FOUND);
        problem.setDetail("Order " + e.orderId() + " was not found");
        return problem;
    }
}

// in the controller
@PostMapping
OrderView create(@Valid @RequestBody NewOrder body) {
    return service.create(body);
}
```

Question: You added @NotBlank to a field of the request body, but empty values are still accepted. What is probably missing?
Answer: The controller parameter probably lacks @Valid. Without it, Spring does not check the rules on the body object.

# Advanced

## Transactions work through a proxy
`@Transactional` works because Spring gives other beans a proxy, an object that wraps your bean. The proxy starts the transaction, calls your method, and then commits or rolls back. This explains the usual surprises. If one method of a class calls another method of the same class, the call does not go through the proxy, so the annotation on the second method has no effect. Private methods cannot be intercepted either.

By default, only unchecked exceptions and errors cause a rollback. A checked exception commits, unless you set `rollbackFor`. If you catch an exception inside the method, the proxy never sees it. Do not call a slow remote service inside a transaction, because the database connection stays in use while you wait, and the pool can run empty.

```java
@Service
public class ImportService {
    private final RowSaver saver;

    public ImportService(RowSaver saver) {
        this.saver = saver;
    }

    public void importAll(List<Row> rows) throws ImportException {
        for (Row row : rows) {
            saver.saveOne(row); // another bean, so the proxy is used
        }
    }
}

@Service
class RowSaver {
    @Transactional(rollbackFor = Exception.class)
    public void saveOne(Row row) throws ImportException {
        // several writes that must succeed or fail together
    }
}
```

Question: A method calls this.saveOne, which is marked @Transactional, but no transaction starts. Why?
Answer: The transaction is started by a proxy around the bean. A call through this stays inside the object and skips the proxy. Move the method to another bean, or put the transaction on the outer method.

## Threads, connection pools and virtual threads
In a classic Spring MVC app, each request uses one thread until it is done. If a slow partner service holds those threads, new requests wait even though the CPU is idle. Virtual threads, available from Java 21, make waiting cheap: a blocked virtual thread gives its real thread back. You turn them on with one setting, and normal blocking code can then serve many more waiting requests.

They do not make calculations faster, and they do not add database connections. The pool, often only about ten connections, becomes the new limit, and requests now wait there. So set timeouts on every outside call, keep transactions short, and limit how many calls you make to weak partners. A much larger pool is rarely the answer, since the database has its own limits.

```yaml
spring:
  threads:
    virtual:
      enabled: true
  datasource:
    hikari:
      maximum-pool-size: 10
      connection-timeout: 2000
```

Question: After you turn on virtual threads, many requests fail while waiting for a database connection. Why?
Answer: More requests can now run at the same time, but the number of connections is the same. The pool is the new bottleneck. Shorten transactions, limit the parallel work and check for slow queries before you raise the pool size.

## Test slices and the full context
Choose the smallest test that can fail for the right reason. Business rules need no Spring at all: create the class with `new` and pass fakes. A slice test starts only one layer. `@WebMvcTest` loads the web layer, so you can check paths, JSON, validation and security with fake services. `@DataJpaTest` loads the repositories. `@SpringBootTest` starts the whole app, so keep it for a few important flows.

Spring keeps started contexts and reuses them for tests with the same configuration. Every different set of mock beans or properties needs a new context, which is the usual reason for a slow test suite. An in-memory database can also hide problems, because its SQL differs from your real one. Run repository tests against the real database type in a container.

```java
@WebMvcTest(OrderController.class)
class OrderControllerTest {
    @Autowired MockMvc mvc;
    @MockitoBean OrderService service;

    @Test
    void rejectsAnEmptySku() throws Exception {
        mvc.perform(post("/orders")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"sku\": \"\", \"quantity\": 1}"))
           .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }
}
```

Question: Your Spring test suite became slow because the app starts again and again. What causes this and what helps?
Answer: Spring reuses a context only when the configuration is the same. Different mock beans, profiles or properties each need a new one. Share one test setup, use slices, and test plain logic without Spring.
