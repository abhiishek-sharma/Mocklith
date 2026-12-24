---
title: Going further
level: intermediate
---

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

### Key points

- The customers are loaded lazily, one query for each order.

### Questions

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

### Key points

- All settings of one topic are in one typed place, and wrong or missing values stop the app at startup.

### Questions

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

### Key points

- The controller parameter probably lacks @Valid.

### Questions

Question: You added @NotBlank to a field of the request body, but empty values are still accepted. What is probably missing?
Answer: The controller parameter probably lacks @Valid. Without it, Spring does not check the rules on the body object.
