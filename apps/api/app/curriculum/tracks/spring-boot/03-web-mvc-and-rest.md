---
title: Web MVC and REST APIs
level: intermediate
---

## How a request reaches your controller
**Spring MVC** is the part of Spring that handles web requests. You write methods in controllers, and it does the rest. Many questions later, about errors, security and JSON, become easy when you know the path of one request.

### The path

1. Tomcat accepts the connection and reads the HTTP request. It takes a thread from its pool. This thread stays with the request until the answer is written.
2. The request goes through the **filters**. These are general steps for all requests, such as security.
3. It reaches the `DispatcherServlet`. This is one object for the whole application, the front door of Spring MVC.
4. The dispatcher asks its **handler mapping**: which method fits this path and HTTP method? Boot built this table at startup from your annotations.
5. **Argument resolvers** prepare each parameter of your method: they read path parts, query values and headers, and turn the body into an object.
6. Your method runs.
7. A **message converter** writes the return value as JSON into the response.
8. If anything threw an exception, an exception handler makes the answer.

```text
client -> Tomcat -> filters -> DispatcherServlet -> controller -> service
client <- Tomcat <- filters <- JSON converter    <- return value
```

Because one thread serves one request from start to end, normal blocking code is fine, and the call stack in an error shows the whole way. The default pool of Tomcat has 200 threads. If all of them wait for something slow, new requests queue.

### A controller

```java
@RestController
@RequestMapping("/api/products")
class ProductController {
    private final ProductService products;

    ProductController(ProductService products) {
        this.products = products;
    }

    @GetMapping
    List<ProductView> search(@RequestParam(defaultValue = "") String text) {
        return products.search(text);
    }

    @GetMapping("/{id}")
    ProductView one(@PathVariable long id) {
        return products.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ProductView create(@Valid @RequestBody NewProduct body) {
        return products.create(body);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable long id) {
        products.delete(id);
    }
}
```

`@RequestMapping` on the class is the common start of all paths. `@RestController` is `@Controller` plus `@ResponseBody`, which means that return values are written into the body. With plain `@Controller`, a returned text is the name of a page template. This is a typical mistake: the method returns `"done"`, and the server looks for a page with that name and fails.

### Matching rules

A path can have variables (`/{id}`), a rule for them (`/{id:[0-9]+}`), one free part (`/files/*`) and any number of parts at the end (`/files/**`). If several methods fit, the most exact path wins: `/products/new` before `/products/{id}`. If two methods have the same path and HTTP method, the application does not start and names both.

A mapping can also look at other things: `consumes = "application/json"` for the type of the body, `produces` for the type of the answer, `params` and `headers`.

What the client gets when nothing fits tells you where to look:

| Status | Meaning here |
|---|---|
| 404 | no method has this path |
| 405 | the path exists, but not with this HTTP method |
| 415 | the content type of the body is not supported |
| 406 | the client accepts only types that you cannot write |
| 400 | a parameter is missing or has the wrong type |

A slash at the end counts. Since Spring Framework 6, `/products/` does not match `/products`.

### Keep controllers thin

A controller translates between HTTP and your program. It reads input, calls one service method and returns the result. Rules about prices or stock belong in the service, because a message listener or a nightly job must follow the same rules and has no HTTP request. A good sign: the service has no parameter such as `HttpServletRequest` or `ResponseEntity`.

Controllers are singletons, like all beans, so the rule from the first chapter holds: no data of a request in fields.

> To see which method answers which path, open the Actuator endpoint `mappings`, or set `logging.level.org.springframework.web=debug`. Then each request logs the method that was chosen.

### Exercise

A controller has `@GetMapping("/orders/{id}")` with `@PathVariable long id` and also `@GetMapping("/orders/latest")`. Which status or method do you get for `GET /orders/latest`, `GET /orders/abc`, `POST /orders/5` and `GET /order/5`?

### Solution

`/orders/latest` runs the second method, because an exact path beats a variable. `/orders/abc` fits the first path, but `abc` is not a number, so the answer is 400. `POST /orders/5` gives 405, since the path exists only for GET. `/order/5` gives 404, since no method has that path.

### Key points

- Filters, then the DispatcherServlet, then argument resolvers, your method, and a message converter.
- One thread serves a request from start to end.
- `@RestController` writes return values as JSON, `@Controller` treats a text as a page name.
- 404 is a wrong path, 405 a wrong method, 415 a wrong body type.
- Controllers translate HTTP. Rules belong in services.

### Questions

Question: What happens inside Spring MVC when a request arrives?
Answer: After the filters, the DispatcherServlet looks up the method for the path and HTTP method. Argument resolvers build the parameters, the method runs, and a message converter writes the return value, usually as JSON. Exceptions go to exception handlers that create the error response.

Question: What is the difference between @Controller and @RestController?
Answer: @RestController adds @ResponseBody to every method, so return values are written into the response body. With @Controller a returned string is the name of a view to render. For JSON APIs use @RestController.

Question: How many instances of a controller exist, and what follows from that?
Answer: One, because it is a singleton bean. Many request threads use it at the same time, so it must not keep data of a request in fields. Pass such data as parameters.

Question: A client gets 405 for a path that you know exists. What does it mean?
Answer: The path matches, but no method handles this HTTP method, for example a POST to a path that only has a GET mapping. The Allow header of the response lists the methods that work.

## Reading input and writing JSON
A request carries data in five places. For each there is an annotation.

| Where | Annotation | Example |
|---|---|---|
| Path | `@PathVariable long id` | `/orders/7` |
| Query | `@RequestParam int page` | `?page=2` |
| Body | `@RequestBody NewOrder body` | JSON |
| Header | `@RequestHeader("If-Match") String tag` | `If-Match: "3"` |
| Form with files | `@RequestParam MultipartFile file` | an upload |

A `@RequestParam` is required unless you give a `defaultValue`, set `required = false` or use `Optional`. For several filters, use a class without an annotation. Spring fills it from the query:

```java
record ProductFilter(String text, Integer maxPrice, List<String> tag) {}

@GetMapping
List<ProductView> search(ProductFilter filter) {
    return products.search(filter);
}
```

`GET /products?text=pen&tag=blue&tag=new` gives a filter with two tags and a `maxPrice` of null. Dates need a format hint: `@DateTimeFormat(iso = ISO.DATE) LocalDate day` accepts `2026-03-01`.

### Use separate classes for the API

It is tempting to accept and return your database class directly. Do not. A class made for the API is often called a **DTO**, a data transfer object, and records fit well.

```java
record NewProduct(String name, long priceCents) {}

record ProductView(long id, String name, long priceCents, boolean available) {
    static ProductView of(Product product) {
        return new ProductView(product.getId(), product.getName(),
            product.getPriceCents(), product.getStock() > 0);
    }
}
```

There are three reasons:

- **Safety on input.** If the body is bound to your `User` entity, a client can add `"admin": true` to the JSON and set a field that you never meant to open. This attack is called **mass assignment**. A `NewUser` record without that field cannot be tricked.
- **Safety on output.** A new column, such as a password hash, does not appear in the API by accident.
- **Freedom.** You can rename a column without breaking every client.

### How JSON is made

Boot uses the Jackson library. For each class it reads the record components or getters. Some annotations change the result:

```java
record OrderView(
        @JsonProperty("order_id") long id,
        @JsonInclude(JsonInclude.Include.NON_NULL) String note,
        @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal total,
        Instant createdAt) {
}
```

`@JsonProperty` sets the name, `NON_NULL` leaves the field out when it is null, and the total is written as text, so that no client turns it into an inexact number. Dates and times are written in ISO form, such as `"2026-03-01T10:15:30Z"`. Use `Instant` for moments, so that the time zone is clear.

Settings for all JSON go into the configuration, for example `spring.jackson.default-property-inclusion=non_null`.

### What happens with bad JSON

If the body is not valid JSON, or a text stands where a number must be, Spring throws `HttpMessageNotReadableException` and answers 400. Your method is not called. Two cases are quiet and more dangerous:

- An unknown field, such as `pricecents` in place of `priceCents`, is ignored by default. The real field is then missing.
- A missing field becomes null. For a primitive `long`, the result depends on the version and the settings: it may silently become 0 or be an error.

So use wrapper types such as `Long` in input records and check them with `@NotNull`, which the lesson on validation shows. Then a missing value is never confused with 0.

### Enums and long numbers

Enums are written by name. If you rename a constant, the API changes, so treat these names as public. A `long` id above 9,007,199,254,740,991 loses its last digits in JavaScript clients, because their numbers are doubles. Write such ids as text.

### Files

An upload uses a form of type `multipart/form-data`:

```java
@PostMapping("/{id}/photo")
@ResponseStatus(HttpStatus.NO_CONTENT)
void upload(@PathVariable long id, @RequestParam MultipartFile file)
        throws IOException {
    photos.store(id, file.getInputStream(), file.getSize());
}
```

The default limits are 1 MB per file and 10 MB per request. Change them with `spring.servlet.multipart.max-file-size` and `max-request-size`. Never use the file name that the client sends as a path on your disk, because it can contain `../`. Make your own name, and check the content, not only the ending.

To send a file, return a `Resource`. Spring copies it in small pieces, so a large file does not fill the memory:

```java
@GetMapping("/{id}/photo")
ResponseEntity<Resource> photo(@PathVariable long id) {
    return ResponseEntity.ok()
        .contentType(MediaType.IMAGE_JPEG)
        .body(new FileSystemResource(photos.pathOf(id)));
}
```

### Exercise

The entity `Account` has the fields `id`, `email`, `passwordHash`, `role` and `createdAt`. Write the records for creating an account and for showing one, and say which fields are left out and why.

### Solution

```java
record NewAccount(String email, String password) {}

record AccountView(long id, String email, Instant createdAt) {
    static AccountView of(Account account) {
        return new AccountView(account.getId(), account.getEmail(),
            account.getCreatedAt());
    }
}
```

`NewAccount` has no `role`, so a client cannot make itself an administrator, and no `id` or date, since the server sets them. `AccountView` has no `passwordHash`. It also leaves out `role`, because nobody asked for it, and a field is easier to add than to remove.

### Key points

- Path for identity, query for filters, body for data, headers for details about the message.
- Use own records for input and output, never the entity.
- Binding a body to an entity allows mass assignment.
- Unknown JSON fields are ignored by default, so check required fields.
- Never trust the file name of an upload.

### Questions

Question: What is mass assignment and how do you prevent it in Spring?
Answer: If a request body is bound directly to an entity, the client can set any field by adding it to the JSON, for example a role. I bind to a separate input record that has only the allowed fields and copy them in the service.

Question: Why use DTOs when they have almost the same fields as the entity?
Answer: They separate the public API from the tables. New columns do not leak, clients cannot set internal fields, and lazy relations are not loaded by the JSON writer. The small copy code buys the freedom to change one side alone.

Question: A client sends a wrongly spelled field name and gets no error. Why?
Answer: Boot sets Jackson to ignore unknown fields, so the value is dropped and the real field stays null. Mark required fields with @NotNull and validate, or set the reader to fail on unknown properties if you want to be strict.

Question: How should an API send amounts of money and very large ids?
Answer: Money as whole cents or as text, so that no client uses a rounding floating point number. Ids beyond the exact range of a double, about nine quadrillion, as text, because JavaScript would change the last digits.

## Designing a REST resource
**REST** is a style for web APIs. You model your data as **resources** with addresses, and you use the methods and status codes of HTTP with their real meaning. Then clients, caches and tools understand your API without special rules.

### Addresses and methods

Use nouns in the plural for addresses. The method says what to do.

| Request | Meaning | Usual answer |
|---|---|---|
| `GET /orders` | list | 200 |
| `GET /orders/7` | one order | 200, or 404 |
| `POST /orders` | create one | 201 with `Location` |
| `PUT /orders/7` | replace it completely | 200 or 204 |
| `PATCH /orders/7` | change parts of it | 200 or 204 |
| `DELETE /orders/7` | remove it | 204 |
| `POST /orders/7/cancellation` | an action, as a resource | 200 or 201 |

Two properties matter. **Safe** methods, such as GET, change nothing. **Idempotent** methods have the same effect once or many times: GET, PUT and DELETE. POST is not. If a client loses the connection, it can repeat a PUT without fear, but a repeated POST may create a second order.

### Creating with a Location

```java
@PostMapping
ResponseEntity<OrderView> create(@Valid @RequestBody NewOrder body) {
    OrderView created = orders.create(body);
    URI location = ServletUriComponentsBuilder.fromCurrentRequest()
        .path("/{id}").buildAndExpand(created.id()).toUri();
    return ResponseEntity.created(location).body(created);
}
```

`ResponseEntity` gives control of the status, the headers and the body. Use it when you need that control. In other cases return the object and set the status with `@ResponseStatus`.

### Safe repeats for POST

Let the client send a header such as `Idempotency-Key` with a random value for each order. Store the key with the result, with a unique index on the key. If the same key comes again, return the stored result. This is the usual answer to "how do you prevent double payments when the client retries?".

### PUT or PATCH

PUT sends the whole new state. A field that is missing is a field that becomes empty. PATCH sends only changes. In Java there is a difficulty: with a record, a missing field and a field set to null both arrive as null. For most APIs a simple rule is enough: null means "do not change", and clearing a value has its own request. If you need both, accept the body as a JSON tree and check whether the field is present.

### Lists need pages

Never return a whole table. It works in tests with ten rows and stops the server with ten million.

```java
record PageView<T>(List<T> items, int page, int size, long total) {
    static <T> PageView<T> of(Page<T> page) {
        return new PageView<>(page.getContent(), page.getNumber(),
            page.getSize(), page.getTotalElements());
    }
}

@GetMapping
PageView<OrderView> list(@PageableDefault(size = 20) Pageable pageable) {
    return PageView.of(orders.list(pageable));
}
```

`Pageable` is filled from `?page=0&size=20&sort=createdAt,desc`. Set an upper limit with `spring.data.web.pageable.max-page-size`. An own `PageView` keeps your JSON independent of the classes of Spring Data. Allow sorting only by fields that you know, because a sort by a column without an index can be very slow.

Page numbers have two weak points. The database must count past all skipped rows, so page 5,000 is slow. And if rows are added while somebody reads, items appear twice or are missed. For long lists use a **cursor**: `?after=8841&limit=20`, which becomes `where id < 8841 order by id desc limit 20`. It is fast at every depth, but you cannot jump to page 7.

### Avoiding lost changes and useless traffic

An **ETag** is a header with a short version mark of the resource. The client sends it back:

- With `If-None-Match`, on a GET: if nothing changed, answer 304 without a body.
- With `If-Match`, on a PUT: if somebody else changed it in between, answer 412 and change nothing.

The version number of a row, which the lesson on locking adds, is a good ETag.

### Choosing the status

| Situation | Status |
|---|---|
| Input breaks a rule | 400 (some teams use 422) |
| Not signed in | 401 |
| Signed in, but not allowed | 403 |
| Does not exist, or the user must not know | 404 |
| Conflicts with the current state, such as a taken name | 409 |
| Too many requests | 429 |
| Your own bug | 500 |
| A partner service failed or was too slow | 502 or 504 |

Never answer 200 with `{"error": ...}` in the body. Clients, monitoring and caches look at the status first.

> Work that takes minutes should not hold the request open. Answer 202 with the address of a job resource, `/exports/91`, which the client can read until it is finished.

### Exercise

Design the endpoints for a library: list books by author, read one, lend a book to a member, and return it. Give method, path, success status, and the status when the book is already lent.

### Solution

- `GET /books?author=...&page=0` gives 200 with a page of books.
- `GET /books/{id}` gives 200 or 404.
- `POST /books/{id}/loans` with `{"memberId": 5}` gives 201 and the address of the loan. If the book is lent, 409, because the request is correct but does not fit the current state.
- `PUT /loans/{id}/return` gives 204. Returning twice has the same effect as once, so PUT fits.

Making the loan a resource of its own gives you a history for free.

### Key points

- Nouns for addresses, HTTP methods for actions, real status codes for results.
- PUT and DELETE can be repeated safely. Give POST an idempotency key when repeats hurt.
- Every list has a page size with an upper limit. Use a cursor for very long lists.
- 401 is "who are you", 403 is "you may not", 409 is "not in this state".

### Questions

Question: What does idempotent mean, and which HTTP methods are?
Answer: Repeating the request has the same effect as sending it once. GET, PUT and DELETE are idempotent, POST is not, and PATCH depends on its content. It matters because clients repeat requests after network errors.

Question: A mobile app retries a payment after a timeout, and the customer is charged twice. How do you fix the API?
Answer: The app sends a unique idempotency key with each payment. The server stores the key with the result under a unique index in the same transaction. When the key comes again, it returns the stored result and charges nothing.

Question: When do you answer 401, 403 and 404 for a protected resource?
Answer: 401 when the caller is not authenticated, 403 when the caller is known but lacks the right. 404 when it does not exist, and often also when the caller must not learn that it exists, for example an order of another customer.

Question: Why is paging with large page numbers slow, and what is the alternative?
Answer: With an offset the database reads and throws away all rows before the page. A cursor uses the last seen key in a where clause with an index, so each page costs the same and new rows cause no repeats. The price is that you cannot jump to a page number.

## Validating input
Data from outside is wrong sooner or later. If you check it at the entrance, the rest of the program can trust it, and the client gets a useful message in place of an error from the database.

Add `spring-boot-starter-validation`. It brings **Bean Validation**: rules as annotations on fields.

```java
record NewOrder(
        @NotBlank @Email String email,
        @NotEmpty @Size(max = 50) List<@Valid Line> lines,
        @Size(max = 500) String note,
        @FutureOrPresent LocalDate deliveryDay) {

    record Line(@NotNull Long productId,
                @NotNull @Min(1) @Max(99) Integer quantity) {
    }
}

@PostMapping
OrderView create(@Valid @RequestBody NewOrder body) {
    return orders.create(body);
}
```

`@Valid` at the parameter starts the check. Without it, the annotations do nothing, and nobody warns you. The `@Valid` inside the list does the same for each line. When a rule is broken, your method is not called. Spring throws `MethodArgumentNotValidException` and answers 400.

### The rules

| Annotation | Checks | Null passes? |
|---|---|---|
| `@NotNull` | is not null | no |
| `@NotEmpty` | text or collection has at least one element | no |
| `@NotBlank` | text has a character that is not white space | no |
| `@Size(min, max)` | length of text or collection | yes |
| `@Min`, `@Max`, `@Positive` | numbers | yes |
| `@DecimalMin("0.01")` | exact decimal limits | yes |
| `@Pattern(regexp)` | text against an expression | yes |
| `@Email` | looks like a mail address | yes |
| `@Past`, `@Future` | dates | yes |

The last column surprises people. Most rules accept null, because "is it there?" is a separate question. So a required quantity needs `@NotNull` and `@Min(1)`.

### Checking parameters

Rules also work directly on path and query parameters. Spring checks them when a parameter carries such an annotation:

```java
@GetMapping
List<ProductView> search(@RequestParam @Size(min = 2) String text,
                         @RequestParam(defaultValue = "20") @Max(100) int limit) {
    return products.search(text, limit);
}
```

On service classes you can switch on the same checks with `@Validated` on the class. A broken rule there throws `ConstraintViolationException`. Boot treats this as a server error with status 500, since a service that is called wrongly is a bug in your code. That is one reason to check user input in the controller layer.

### Your own rule

For a rule that you need often, write an annotation and its checker.

```java
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = SkuValidator.class)
@interface Sku {
    String message() default "must look like AB-1234";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

class SkuValidator implements ConstraintValidator<Sku, String> {
    private static final Pattern FORM = Pattern.compile("[A-Z]{2}-\\d{4}");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        return value == null || FORM.matcher(value).matches();
    }
}
```

The three methods `message`, `groups` and `payload` are required by the standard. Accept null here too, so that your rule combines with `@NotNull`.

For a rule about two fields, the simplest way is a method in the record. A method that starts with `is` and carries `@AssertTrue` is checked like a field:

```java
record Stay(@NotNull LocalDate from, @NotNull LocalDate to) {
    @AssertTrue(message = "from must be before to")
    @JsonIgnore
    public boolean isOrdered() {
        return from == null || to == null || from.isBefore(to);
    }
}
```

### Three kinds of checks

Do not put everything into annotations.

1. **Form**: is the quantity a number from 1 to 99? Annotations at the entrance.
2. **State**: is the product in stock, and does it exist? This needs the database, so it belongs in the service.
3. **Guarantee**: the mail address is unique. Two requests at the same moment both pass a check in the service. Only a unique index in the database is certain. Keep the friendly check, and also handle the error of the index as 409.

> Validation does not replace safe output or safe SQL. A name such as `O'Neil` is valid. Parameters in SQL and escaping in pages protect you, not a list of forbidden characters.

### Exercise

A sign-up takes a user name (3 to 20 characters, only small letters and digits), a password (at least 12 characters) and an age that may be missing but must be at least 16 if present. Write the record. Then say where you check that the name is free.

### Solution

```java
record SignUp(
        @NotNull @Pattern(regexp = "[a-z0-9]{3,20}") String userName,
        @NotNull @Size(min = 12, max = 200) String password,
        @Min(16) Integer age) {
}
```

`age` is an `Integer`, so null means missing, and `@Min` lets null pass. The password has an upper limit, because hashing a text of several megabytes costs time. The service looks whether the name is free, to give a good message, and a unique index in the database decides the race between two sign-ups.

### Key points

- Rules work only with `@Valid` on the body, and again on nested objects.
- Most rules accept null. Add `@NotNull` for required fields.
- Form is checked by annotations, state by the service, uniqueness by the database.
- Broken input is 400. Broken rules inside a service are your own bug.

### Questions

Question: You added @NotBlank to a request field, but empty values still pass. Why?
Answer: Most likely @Valid is missing on the @RequestBody parameter, or on the nested object that contains the field. Without it nothing is checked and there is no warning. Also make sure that the validation starter is on the class path.

Question: What is the difference between @NotNull, @NotEmpty and @NotBlank?
Answer: @NotNull only forbids null. @NotEmpty also forbids an empty text or collection. @NotBlank works on text and also forbids text made only of white space. For user names or titles, @NotBlank is usually right.

Question: Is a check in the service enough to guarantee unique mail addresses?
Answer: No. Two requests can both look, both find nothing and both insert. Only a unique index in the database guarantees it. The service check gives a friendly message in the usual case, and the index error is translated to 409.

Question: How do you validate a rule that involves two fields?
Answer: Put it on the class: a method with @AssertTrue in the record, a class level constraint with its own validator, or a check in the constructor. The first is the shortest for a single class, and a custom constraint pays off when several classes need it.

## Turning exceptions into error responses
Something always goes wrong: the order does not exist, the input is broken, the database is down. Clients need answers in one format, with the right status. Your service needs simple code, without a status or a response in it. So the service throws exceptions, and one place translates them.

### The standard format

The web has a standard for errors in JSON, called **problem details**, with the content type `application/problem+json`. Spring has the class `ProblemDetail` for it.

```json
{
  "type": "https://example.com/problems/out-of-stock",
  "title": "Out of stock",
  "status": 409,
  "detail": "Product 17 has 2 pieces left",
  "instance": "/api/orders",
  "productId": 17
}
```

`type` names the kind of problem, `title` is a short text that is always the same for this kind, `detail` describes this case, and you may add fields of your own. A program should decide by `type` or `status`, never by the words in `detail`.

### One class for all errors

```java
class OutOfStockException extends RuntimeException {
    final long productId;
    final int left;

    OutOfStockException(long productId, int left) {
        super("Product " + productId + " has " + left + " pieces left");
        this.productId = productId;
        this.left = left;
    }
}
```

```java
@RestControllerAdvice
class ApiErrors extends ResponseEntityExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler
    ProblemDetail outOfStock(OutOfStockException e) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
            HttpStatus.CONFLICT, e.getMessage());
        problem.setTitle("Out of stock");
        problem.setType(URI.create("https://example.com/problems/out-of-stock"));
        problem.setProperty("productId", e.productId);
        return problem;
    }

    @ExceptionHandler
    ProblemDetail notFound(NotFoundException e) {
        return ProblemDetail.forStatusAndDetail(
            HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler
    ProblemDetail anythingElse(Exception e) {
        log.error("Unexpected error", e);
        return ProblemDetail.forStatusAndDetail(
            HttpStatus.INTERNAL_SERVER_ERROR, "An unexpected error occurred");
    }
}
```

`@RestControllerAdvice` marks a class whose handlers count for all controllers. Each method handles the exception type of its parameter. For a given exception, Spring takes the handler with the closest type, so the order in the file does not matter.

The parent class `ResponseEntityExceptionHandler` already handles the exceptions that Spring itself throws, such as broken JSON, a wrong HTTP method or failed validation, and answers in the same format. Without it, your handler for `Exception` would catch them and turn a client error into 500. That is a common mistake.

### Telling which field is wrong

For failed validation the default answer says only that the content is invalid. Override one method to list the fields:

```java
@Override
protected ResponseEntity<Object> handleMethodArgumentNotValid(
        MethodArgumentNotValidException e, HttpHeaders headers,
        HttpStatusCode status, WebRequest request) {
    Map<String, String> fields = new TreeMap<>();
    e.getBindingResult().getFieldErrors().forEach(error ->
        fields.putIfAbsent(error.getField(), error.getDefaultMessage()));
    ProblemDetail problem = e.getBody();
    problem.setProperty("fields", fields);
    return ResponseEntity.status(status).body(problem);
}
```

The client gets `"fields": {"lines[0].quantity": "must be greater than or equal to 1"}` and can mark the right box in its form. Do not send the rejected value back or write it to the log, because it may be a password.

### What to tell and what to hide

For errors that the client can fix, be exact. For unexpected errors, say nothing about the inside. The text of an exception can contain table names, file paths or parts of data, which helps an attacker. Log the full stack trace on the server, and give the client a number to quote, such as the trace id from the chapter on production.

Log each error once. A service that catches, logs and throws again makes the same trace appear three times. Expected errors, such as "not found", are not errors of your program. Log them at `debug` or `info`, so that alerts on the `error` level stay meaningful.

### Other ways

`@ResponseStatus(HttpStatus.NOT_FOUND)` on an exception class is the short way for a small program. `throw new ResponseStatusException(HttpStatus.NOT_FOUND, "...")` sets the status right where it happens, but it puts HTTP into the code that throws it, so keep it in controllers. An `@ExceptionHandler` inside a controller counts only for that controller.

An exception in a filter happens before the `DispatcherServlet`, so your advice does not see it. This is why errors from Spring Security need their own handling, which the security chapter covers. Such errors end in the default page `/error` of Boot, which also answers in JSON for API clients.

> Set `spring.mvc.problemdetails.enabled=true` if you have no advice class of your own. Then Spring's own errors use the problem format.

### Exercise

`ApiErrors` handles `Exception` with status 500 and does not extend `ResponseEntityExceptionHandler`. A client sends broken JSON. Which status does it get, and why is this bad beyond the wrong number?

### Solution

It gets 500, because `HttpMessageNotReadableException` is an `Exception` and no closer handler exists. The client now believes that your server has a problem and may repeat the same broken request again and again. Your error alerts ring for mistakes that you cannot fix. Extending `ResponseEntityExceptionHandler`, or handling Spring's exceptions yourself, gives the correct 400.

### Key points

- Services throw meaningful exceptions, and one `@RestControllerAdvice` turns them into responses.
- `ProblemDetail` is the standard format. Programs read `type` and `status`, people read `detail`.
- Extend `ResponseEntityExceptionHandler`, or a general handler turns client errors into 500.
- Tell nothing about unexpected errors, and log them once with the stack trace.

### Questions

Question: How do you handle errors in a Spring REST API?
Answer: Services throw their own exceptions without knowing HTTP. A @RestControllerAdvice class maps each type to a ProblemDetail with status, title and detail. A last handler logs unknown exceptions and returns a neutral 500, and framework errors keep their correct 4xx status.

Question: Why must the message of an unexpected exception not go to the client?
Answer: It can contain SQL, table names, paths, host names or data of other people. That helps attackers and does not help the client. Send a neutral text with a trace id, and keep the details in the log.

Question: After adding a handler for Exception, invalid JSON gives 500 instead of 400. What is wrong?
Answer: The general handler also catches Spring's own exceptions. Let the advice class extend ResponseEntityExceptionHandler, which handles those with the right status, or add specific handlers. The closest exception type always wins.

Question: Does a @RestControllerAdvice catch exceptions thrown in a servlet filter?
Answer: No. Filters run before the DispatcherServlet, and the advice belongs to it. Such exceptions go to the error page of the server, and Spring Security has its own entry point and access denied handler. You can pass an exception to the HandlerExceptionResolver if you want one format.

## Filters, interceptors, CORS and API versions
Some work concerns many endpoints at once: measuring time, adding a header, checking a tenant. You do not want to repeat it in every controller. Spring MVC has two places for it.

| Question | Filter | Interceptor |
|---|---|---|
| Belongs to | the servlet server | Spring MVC |
| Runs | around everything, also static files | around controller methods |
| Knows the controller method | no | yes |
| Can replace request or response | yes | no |
| Errors reach your advice | no | yes |
| Typical use | security, request ids, compression | checks that need the target method |

### A filter

Each request should have an id that appears in all its log lines.

```java
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestIdFilter extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest request,
            HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String id = UUID.randomUUID().toString();
        MDC.put("requestId", id);
        response.setHeader("X-Request-Id", id);
        try {
            chain.doFilter(request, response);
        } finally {
            MDC.remove("requestId");
        }
    }
}
```

`chain.doFilter` passes the request on. If you do not call it, the request ends here, which is how a filter refuses someone. The code after it runs when the answer is ready. `OncePerRequestFilter` makes sure that the filter runs once, even if the server forwards the request inside, for example to the error page.

`MDC` is a small map that belongs to the current thread, and the logger adds its values to each line. The `finally` block matters. The thread goes back to the pool and serves the next user, who must not inherit old values.

A filter that is a bean applies to all paths. To limit it, register it with a `FilterRegistrationBean` and set URL patterns.

### An interceptor

```java
class TimingInterceptor implements HandlerInterceptor {
    @Override
    public boolean preHandle(HttpServletRequest request,
            HttpServletResponse response, Object handler) {
        request.setAttribute("start", System.nanoTime());
        return true; // false would stop here
    }
    @Override
    public void afterCompletion(HttpServletRequest request,
            HttpServletResponse response, Object handler, Exception ex) {
        long nanos = System.nanoTime() - (long) request.getAttribute("start");
        // report the time together with the handler
    }
}

@Configuration
class WebConfig implements WebMvcConfigurer {
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new TimingInterceptor())
            .addPathPatterns("/api/**");
    }
}
```

`WebMvcConfigurer` is the place for changes to Spring MVC. Do not add `@EnableWebMvc` in a Boot application. It switches off the automatic setup, and suddenly JSON settings and static files behave differently.

### CORS

A page from `https://shop.example.com` calls your API at `https://api.example.com`. The browser sees two different **origins**, which means scheme, host and port together, and blocks the page from reading the answer. **CORS** is the set of headers with which your server allows it.

For anything beyond simple requests, the browser first sends an `OPTIONS` request, the **preflight**, and asks whether the real one is allowed.

```java
@Override
public void addCorsMappings(CorsRegistry registry) {
    registry.addMapping("/api/**")
        .allowedOrigins("https://shop.example.com")
        .allowedMethods("GET", "POST", "PUT", "DELETE")
        .maxAge(3600);
}
```

Two things are often misunderstood. CORS protects users of browsers. It does not protect your API, because `curl` and other servers ignore it. And with Spring Security, add `http.cors(Customizer.withDefaults())`, so that the preflight, which carries no sign-in, is answered before the security check. Never allow every origin together with cookies.

### Changing an API without breaking clients

Adding an optional field to an answer breaks nobody, if clients ignore unknown fields. Removing or renaming a field, or making an input field required, breaks clients. For that you need a **version**, and the old one must live for a while.

The path is the simplest: `/api/v1/orders` and `/api/v2/orders`. A header keeps the addresses stable but is harder to try out by hand. Since Spring Framework 7 the mapping supports this directly:

```java
@Override
public void configureApiVersioning(ApiVersionConfigurer configurer) {
    configurer.useRequestHeader("API-Version").setDefaultVersion("1");
}

@GetMapping(path = "/{id}", version = "2")
OrderViewV2 oneV2(@PathVariable long id) {
    return orders.getV2(id);
}
```

Whatever you choose, only the thin web layer has versions. The services stay the same. Measure who still uses the old version before you remove it.

### Documentation

Clients need a description. **OpenAPI** is the standard format, a file that lists paths, inputs and answers. The community library `springdoc-openapi` creates it from your controllers and shows a page to try requests. From that file, teams create client code and check in the build that a change does not break the contract.

### Exercise

You need to reject requests without the header `X-Tenant` for all paths below `/api`, with your normal problem format. Would you use a filter or an interceptor? Why?

### Solution

An interceptor. It is registered for `/api/**`, and an exception thrown in `preHandle` goes to your `@RestControllerAdvice`, so the client gets the normal format. A filter would have to write the JSON itself. If the header were needed for the security decision, a filter inside the security chain would be right, since interceptors run too late for that.

### Key points

- Filters wrap everything and know nothing about controllers. Interceptors wrap controller methods.
- Clear thread values such as MDC in `finally`, because threads are reused.
- CORS lets browsers read answers across origins. It does not protect the API.
- Adding optional output is safe. Removing, renaming or requiring more needs a new version.

### Questions

Question: What is the difference between a filter and an interceptor?
Answer: A filter belongs to the servlet server and runs around every request, before Spring MVC. An interceptor belongs to Spring MVC, knows which controller method was chosen, and its exceptions reach the advice class. Security is done in filters, checks about the target method in interceptors.

Question: What is a CORS preflight?
Answer: Before a request that is not simple, such as a PUT or one with JSON, the browser sends an OPTIONS request and asks if the origin, method and headers are allowed. The real request follows only if the server agrees. If security rejects the preflight, the page sees a CORS error.

Question: Someone says that CORS protects the API from attackers. Is that right?
Answer: No. Only browsers follow it, and it controls which pages may read the answer. A script outside a browser can call the API anyway. Protection comes from authentication, authorization and rate limits.

Question: Which API changes need a new version?
Answer: Those that can break existing clients: removing or renaming a field, changing its type or meaning, making an input required, or changing a status code. New optional inputs and new output fields normally do not.
