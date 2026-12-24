---
title: Testing, building, databases and services
level: advanced
---

## Testing Java code with JUnit and Mockito
You change one line, and something breaks in another place. Without tests a customer finds it. A **unit test** is a small program that calls your code with known input and checks the result. In Java the standard tool is **JUnit**, and **Mockito** is the usual helper for replacing neighbors. Both are libraries that your build tool downloads, so the examples here are parts of a project, not programs to run alone.

Say you have this class:

```java
public class Discount {
    public int apply(int cents, int percent) {
        if (percent < 0 || percent > 100) {
            throw new IllegalArgumentException("percent: " + percent);
        }
        return cents - cents * percent / 100;
    }
}
```

The test is in the same package, under `src/test/java`.

```java
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class DiscountTest {
    private final Discount discount = new Discount();

    @Test
    void takesTheShareOff() {
        assertEquals(750, discount.apply(1_000, 25));
    }

    @ParameterizedTest
    @CsvSource({"1000, 0, 1000", "1000, 100, 0", "99, 50, 50"})
    void handlesTheEdges(int cents, int percent, int expected) {
        assertEquals(expected, discount.apply(cents, percent));
    }

    @Test
    void rejectsMoreThanEverything() {
        var error = assertThrows(IllegalArgumentException.class,
            () -> discount.apply(1_000, 101));
        assertEquals("percent: 101", error.getMessage());
    }
}
```

- `@Test` marks a test method. It returns nothing and needs no `public`.
- In `assertEquals` the expected value comes first. If you swap them, a failure message says the opposite of the truth.
- `@ParameterizedTest` runs once for each row.
- `assertThrows` checks that the exception comes, and returns it. The code that should fail goes into a lambda.
- JUnit makes a new object of the class for each test, so fields are fresh and tests do not disturb each other.

### The life of a test class

| Annotation | Runs |
|---|---|
| `@BeforeEach`, `@AfterEach` | around every test |
| `@BeforeAll`, `@AfterAll` | once for the class, static by default |
| `@Nested` | groups tests in an inner class |
| `@DisplayName("...")` | a readable name |
| `@TempDir` | injects a folder that is deleted afterwards |
| `@Disabled("reason")` | skips the test |
| `@Timeout(2)` | fails after 2 seconds |

### A good test

Build it in three steps: **arrange** the data, **act** by calling one thing, **assert** the result. Give it a name that says the behavior. Test through public methods, not private details, or each cleanup of the code breaks the tests. Cover the normal case, the edges (empty, zero, one, the limit) and the failures. A test must not depend on the clock, on random numbers, on the order of tests or on the network. Pass a `Clock` and other changing things in from outside.

### Replacing neighbors

A class that sends mail or reads a database is hard to test alone. Give it its neighbors through the constructor, and pass a stand-in.

```java
@Test
void tellsTheCustomerAfterPayment() {
    Orders orders = mock(Orders.class);
    Notifier notifier = mock(Notifier.class);
    when(orders.find(7)).thenReturn(Optional.of(new Order(7, "asha@example.com")));

    new PaymentService(orders, notifier).paid(7);

    verify(notifier).send("asha@example.com", "Order 7 is paid");
}
```

`mock` makes an object that does nothing and returns empty values. `when(...).thenReturn(...)` teaches it an answer, and `verify` checks that a call happened. A stand-in with fixed answers is a **stub**, one that checks calls is a **mock**, and a small working version, such as a repository on a `HashMap`, is a **fake**.

Do not mock everything. A test full of `verify` repeats the code line by line and fails with every change. Use real objects for simple values, a fake for storage, and mocks for effects such as sending mail.

### Different levels

- **Unit tests**: one class or a few, milliseconds, many of them.
- **Integration tests**: your code with a real database or a real HTTP call. The library Testcontainers starts a real database in Docker for the test, which finds errors in SQL that a mock never could.
- **End to end tests**: the whole system, slow, only a few.

A tool such as JaCoCo measures **coverage**, the share of lines that the tests run. Low coverage shows untested parts. High coverage proves nothing about good checks, because a test without assertions also covers lines.

### Exercise

Write the test cases, as a list, for a method `String initials(String name)` that turns `"Asha Rao"` into `"AR"`. Then write one of them in JUnit.

### Solution

Cases: two words, one word, three words, extra spaces between and around, small letters, an empty text, and `null` with the behavior that you decide.

```java
@ParameterizedTest
@CsvSource({
    "Asha Rao, AR",
    "asha, A",
    "'  Asha   K  Rao ', AKR"
})
void takesTheFirstLetterOfEachWord(String name, String expected) {
    assertEquals(expected, Names.initials(name));
}
```

The list makes you decide what should happen in the unclear cases before you write the code. The quotes keep the spaces of the third row, which would otherwise be removed.

### Key points

- A test arranges data, does one action and checks the result.
- JUnit makes a new test object for each test method.
- Use `assertThrows` for errors and `@ParameterizedTest` for many inputs.
- Pass neighbors through the constructor, so that a test can replace them.
- Mock effects at the border, and use real objects or fakes for the rest.

### Questions

Question: What is the difference between a mock and a stub?
Answer: A stub gives prepared answers so that the code can run. A mock also lets you check which calls were made. In Mockito one object can play both roles, with when and thenReturn for answers and verify for checks.

Question: How do you test code that uses the current time?
Answer: Do not call now directly inside the logic. Pass a Clock to the class. The program gives it the system clock, and the test gives it Clock.fixed, so the result is always the same.

Question: Your project has 95 percent line coverage and still many bugs. How is that possible?
Answer: Coverage counts lines that ran, not results that were checked. Tests may have weak or no assertions, miss edge cases, or mock the parts where the errors are. Look at the quality of the assertions and add integration tests.

Question: Why is a test with many mocks a warning sign?
Answer: It describes how the code works and not what it achieves, so it breaks with every change. It also shows that the class has many dependencies and perhaps too many jobs. Split the class or use a fake.

## Maven, Gradle, jars and modules
A real project has hundreds of files and dozens of libraries, and each library needs others. Compiling with `javac` by hand is hopeless. A **build tool** downloads libraries, compiles, runs tests and packs the result, in the same way on every machine. Java has two common ones: **Maven** and **Gradle**.

Both expect this layout:

```text
shop/
  pom.xml  (Maven)  or  build.gradle.kts  (Gradle)
  src/main/java/        your code
  src/main/resources/   files that go into the jar
  src/test/java/        tests
  target/  or  build/   results, never in version control
```

### Maven

Maven describes a project in `pom.xml`.

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.example</groupId>
  <artifactId>shop</artifactId>
  <version>1.0.0</version>
  <properties>
    <maven.compiler.release>21</maven.compiler.release>
  </properties>
  <dependencies>
    <dependency>
      <groupId>org.junit.jupiter</groupId>
      <artifactId>junit-jupiter</artifactId>
      <version>5.11.4</version>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

Group, artifact and version together are the **coordinates**, the address of a library. Libraries come from a **repository**, normally Maven Central, and are kept in the folder `.m2` in your home folder.

Maven has a fixed **lifecycle**. Calling one phase runs all earlier ones: `validate`, `compile`, `test`, `package`, `verify`, `install`, `deploy`.

```bash
./mvnw verify                 # compile, test, pack and check
./mvnw dependency:tree        # who brings which library
./mvnw test -Dtest=DiscountTest
```

`mvnw` is the **wrapper**, a script in the project that uses the right Maven version. Gradle has the same with `gradlew`. Always use it, so that all developers and the build server have the same tool.

### Gradle

```kotlin
plugins {
    application
}

repositories { mavenCentral() }

dependencies {
    testImplementation("org.junit.jupiter:junit-jupiter:5.11.4")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }

application { mainClass = "com.example.shop.Main" }

tasks.test { useJUnitPlatform() }
```

A Gradle build is a program, made of tasks. It runs only the tasks whose input has changed, which makes repeated builds fast. `./gradlew build` compiles, tests and packs.

| Point | Maven | Gradle |
|---|---|---|
| Description | XML, fixed structure | code in Kotlin or Groovy |
| Order of work | fixed lifecycle | graph of tasks |
| Speed | good | faster for repeated builds |
| Freedom | plugins only | any logic, also bad logic |

### Scopes and conflicts

Not every library is needed at all times.

| Maven scope | Gradle | When |
|---|---|---|
| `compile` (default) | `implementation`, `api` | always |
| `provided` | `compileOnly` | compile only, the server has it |
| `runtime` | `runtimeOnly` | only when running, such as a JDBC driver |
| `test` | `testImplementation` | tests only |

A library brings its own dependencies. These are **transitive**. If two paths lead to different versions of one library, only one can win. Maven takes the one with the shortest path. Gradle takes the highest version. A wrong choice shows up as `NoSuchMethodError`. Look at the dependency tree and fix the version in one place, in `dependencyManagement` or a Gradle platform. Large frameworks offer a **BOM**, a list of versions that fit together.

### Jars

`java -jar app.jar` needs the name of the main class in the jar's manifest, and it needs the libraries. A normal jar contains only your classes. A **fat jar** also contains all libraries and is easy to deploy. Another way is a container image with one layer for the libraries, which rarely change, and one for your code.

### Modules

Since Java 9 a jar can be a **module**. A file `module-info.java` at the top of the source folder says what it needs and what it shows.

```java
module com.example.shop {
    requires java.sql;
    exports com.example.shop.api;
}
```

Public classes in packages that are not exported stay hidden from other modules. The JDK itself is built from modules, and `jlink` can build a small runtime with only the ones you use. Many applications still run on the plain classpath, where everything is visible, and that is fine. Libraries profit more from modules.

> Pin exact versions, and scan dependencies for known security holes in the build. Most of the code in your jar was written by others.

### Exercise

The build prints `NoSuchMethodError` in a test for a method of a JSON library. The dependency tree shows version 2.17 directly under your project and version 2.12 under another library. Which one does Maven use, which one Gradle, and what do you do?

### Solution

Both use 2.17 here: Maven because the direct path is shorter, Gradle because the number is higher. So the class that was compiled against 2.12 now meets 2.17 and calls a method that no longer exists there.

Update the other library to a version that supports 2.17. If there is none, go back to 2.12 in your project and test it, if your own code allows that. Do not simply exclude the older version. It is not used anyway, and that would not bring the missing method back.

### Key points

- Group, artifact and version identify a library.
- Calling a Maven phase runs all phases before it.
- Commit the wrapper script and use it everywhere.
- Test libraries belong in the test scope.
- Look at the dependency tree when a method or class is missing at run time.

### Questions

Question: What is a transitive dependency, and what problem can it cause?
Answer: A library that you did not name but that one of your libraries needs. Two libraries may want different versions of it, and only one is loaded. The code compiled against the other can then fail with NoSuchMethodError or NoClassDefFoundError.

Question: What is the difference between mvn package and mvn install?
Answer: package compiles, tests and makes the jar in the target folder. install does all that and also copies the jar into the local repository, so that other projects on the same machine can use it. deploy sends it to a shared repository.

Question: Why use the wrapper instead of an installed Maven or Gradle?
Answer: The wrapper fixes the version of the build tool in the project. Every developer and the build server use the same one, and a new machine needs only a JDK. That removes a whole group of "works on my machine" problems.

Question: What does the provided scope mean?
Answer: The library is needed to compile, but it will be there at run time from somewhere else, for example a servlet API that the application server supplies. It is not packed into the result.

## Talking to a database with JDBC
Most services keep their data in a relational database. **JDBC** is the standard way for Java to talk to it. Frameworks such as Hibernate, jOOQ and Spring Data are built on top. If you know JDBC, you understand their errors.

Four types do the work:

| Type | Role |
|---|---|
| `DataSource` | gives connections, usually from a pool |
| `Connection` | one session with the database, holds the transaction |
| `PreparedStatement` | an SQL command with places for values |
| `ResultSet` | the rows of the answer, read one by one |

A **driver** for your database, a jar in the runtime scope, implements them. This code needs such a driver and a table, so it is shown without output.

```java
Optional<Product> find(long id) throws SQLException {
    String sql = "SELECT id, name, cents FROM product WHERE id = ?";
    try (Connection con = dataSource.getConnection();
         PreparedStatement ps = con.prepareStatement(sql)) {
        ps.setLong(1, id);
        try (ResultSet rows = ps.executeQuery()) {
            if (!rows.next()) {
                return Optional.empty();
            }
            return Optional.of(new Product(
                rows.getLong("id"),
                rows.getString("name"),
                rows.getInt("cents")));
        }
    }
}
```

- The `?` is a place for a value. `setLong(1, id)` fills the first one. Numbering starts at 1, not 0.
- `executeQuery` is for `SELECT`. `executeUpdate` is for changes and returns the number of changed rows.
- The cursor starts before the first row. `next()` moves it and returns `false` when there are no more rows. For many rows, use `while (rows.next())`.
- Try-with-resources closes all three. A connection that is never closed is the most common JDBC bug. The pool runs empty, and the whole service hangs.
- `getInt` returns 0 for a NULL column. Ask `rows.wasNull()`, or use `rows.getObject("cents", Integer.class)`, which can return `null`.

### SQL injection

Never put input into the SQL text.

```java
// Dangerous: name = "x' OR '1'='1" returns every row
String sql = "SELECT * FROM account WHERE name = '" + name + "'";
```

With a `PreparedStatement` the database gets the command and the values separately. A value can never become part of the command. Table names and sort directions cannot be a `?`. Choose them from a fixed list in your code. Prepared statements can also be faster, since the database can reuse its plan.

### Transactions

By default each statement is its own transaction. This is **auto commit**. If a transfer changes two rows, both changes must happen or none.

```java
void transfer(long from, long to, int cents) throws SQLException {
    String sql = "UPDATE account SET cents = cents + ? WHERE id = ?";
    try (Connection con = dataSource.getConnection()) {
        con.setAutoCommit(false);
        try (PreparedStatement ps = con.prepareStatement(sql)) {
            change(ps, from, -cents);
            change(ps, to, cents);
            con.commit();
        } catch (SQLException | RuntimeException e) {
            con.rollback();
            throw e;
        }
    }
}

private void change(PreparedStatement ps, long id, int cents) throws SQLException {
    ps.setInt(1, cents);
    ps.setLong(2, id);
    if (ps.executeUpdate() != 1) {
        throw new SQLException("no account " + id);
    }
}
```

Both updates use the same connection, because the transaction belongs to it. Checking the number of changed rows finds a wrong id. Keep a transaction short, and never call another service inside it, because it holds locks and a connection all the time. When a method that you call opens its own connection, its work is outside your transaction. Good pools reset auto commit when the connection comes back.

### Connection pools

Opening a connection takes several network round trips. A **pool**, such as HikariCP, keeps some open and lends them out. `close()` then only gives it back. A pool of 10 to 20 connections serves a surprising number of requests, and a very large one makes the database slower. Set a time limit for waiting, so that a full pool gives a clear error instead of a hanging service.

### Many rows

- **Batch**: for thousands of inserts call `ps.addBatch()` for each row and `ps.executeBatch()` every few hundred. This saves one network trip for each row.
- **N+1 queries**: one query loads 100 orders, and a loop runs one more query for each customer. That makes 101 trips. Use a `JOIN`, or one query with all ids. Mapping frameworks cause this silently, so look at the SQL log.
- **Reading**: some drivers load the full result into memory. Set `ps.setFetchSize(500)` and read the documentation of the driver, since some need more settings.

For a new row whose id the database makes, prepare the statement with `Statement.RETURN_GENERATED_KEYS` and read `ps.getGeneratedKeys()`.

Higher tools save typing. Hibernate and JPA map rows to objects and track changes. jOOQ gives SQL in Java with types. Spring's `JdbcClient` removes the opening and closing. All of them still need you to understand SQL, transactions and pools. Changes to the tables themselves belong in numbered scripts that a tool such as Flyway or Liquibase runs.

### Exercise

Find the three mistakes in this method.

```java
List<String> names(String city) throws SQLException {
    Connection con = dataSource.getConnection();
    Statement st = con.createStatement();
    ResultSet rows = st.executeQuery(
        "SELECT name FROM customer WHERE city = '" + city + "'");
    List<String> result = new ArrayList<>();
    do {
        result.add(rows.getString(0));
    } while (rows.next());
    return result;
}
```

### Solution

First, nothing is closed, so each call takes a connection from the pool for good. Second, the input is part of the SQL text, which allows injection and also fails for a city such as `Land's End`. Third, the reading is wrong twice: the cursor is before the first row until `next()` is called, and columns are numbered from 1.

```java
List<String> names(String city) throws SQLException {
    String sql = "SELECT name FROM customer WHERE city = ? ORDER BY name";
    try (Connection con = dataSource.getConnection();
         PreparedStatement ps = con.prepareStatement(sql)) {
        ps.setString(1, city);
        try (ResultSet rows = ps.executeQuery()) {
            List<String> result = new ArrayList<>();
            while (rows.next()) {
                result.add(rows.getString("name"));
            }
            return result;
        }
    }
}
```

The `ORDER BY` is not required, but without it the database may return the rows in any order.

### Key points

- Use `PreparedStatement` with `?` for every value.
- Close connection, statement and result set with try-with-resources.
- Turn auto commit off when several changes belong together, and roll back on failure.
- A pool lends connections, and a connection that is not closed is lost for it.
- Watch for one query in each round of a loop.

### Questions

Question: How does a PreparedStatement prevent SQL injection?
Answer: The SQL text is fixed, and the values are sent separately as data. Whatever a value contains, the database never reads it as part of the command. Joining input into the text has no such separation.

Question: Your service hangs after some hours, and the thread dump shows many threads waiting for a connection. What is the likely cause?
Answer: A connection leak. Some path, often one with an exception, does not close its connection, so the pool runs empty. Use try-with-resources everywhere, and switch on the leak detection of the pool to find the place.

Question: What is the N+1 problem?
Answer: One query loads a list, and then one more query runs for each item in it. With 100 items this is 101 round trips. Load the related data with a join or with one query for all ids.

Question: Why must both updates of a money transfer use the same Connection?
Answer: A transaction belongs to a connection. If the second update used another one, it would be a separate transaction, and a failure could leave the money taken from one account but not added to the other.

## Logging, HTTP calls and safe code
Code that works on your machine still has to survive in production. You need to see what it does, it must talk to other services that are sometimes slow or down, and it must not open a door for attackers.

### Logging

`System.out.println` has no level, no time and no way to switch it off. Use a **logger**. Most projects write against the interface **SLF4J** and put an implementation such as Logback or Log4j 2 behind it.

```java
private static final Logger log = LoggerFactory.getLogger(OrderService.class);

void ship(Order order) {
    log.info("shipping order {} to {}", order.id(), order.city());
    try {
        carrier.send(order);
    } catch (IOException e) {
        log.error("order {} was not shipped", order.id(), e);
        throw new ShippingException(order.id(), e);
    }
}
```

The braces are placeholders. The text is built only if the level is switched on, so `debug` lines cost almost nothing in production. The exception goes last, without a placeholder, and the logger prints its stack trace. (This example logs and throws. Do that only at a border where the detail would otherwise be lost.)

| Level | For |
|---|---|
| `error` | something failed and a person should look |
| `warn` | strange, but the program handled it |
| `info` | important events, such as start and finished jobs |
| `debug` | details for developers, off in production |

Add an id for each request to every line, with the **MDC** of the logging library, so that you can follow one request through many threads and services. Never log passwords, tokens or card numbers.

### Calling another service

Java has an HTTP client in the package `java.net.http`. This program starts a tiny server on your own machine, so that you can see both sides.

```java
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

public class Main {
    public static void main(String[] args) throws Exception {
        HttpServer server =
            HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/price", exchange -> {
            byte[] body = "{\"cents\": 450}".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();

        HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .build();
        String base = "http://127.0.0.1:" + server.getAddress().getPort();
        for (String path : new String[] {"/price", "/nothing"}) {
            HttpRequest request = HttpRequest.newBuilder(URI.create(base + path))
                .timeout(Duration.ofSeconds(3))
                .header("Accept", "application/json")
                .GET()
                .build();
            HttpResponse<String> response =
                client.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            String shown = status == 200 ? response.body() : "-";
            System.out.println(status + " " + shown);
        }
        server.stop(0);
    }
}
```

Output:
```text
200 {"cents": 450}
404 -
```

- Make one client and reuse it. It keeps connections open.
- A status such as 404 or 500 is not an exception. Check it yourself.
- Always set both time limits. Without them, one hanging partner can block all your threads.
- `sendAsync` returns a `CompletableFuture`. `POST(HttpRequest.BodyPublishers.ofString(json))` sends data.

Calls over a network fail. **Retry** only errors that can pass, such as 503 or a timeout, a few times, with growing pauses and a random part. Retry only requests that are safe to repeat. A payment without an idempotency key is not. If a partner stays down, a **circuit breaker** stops calling it for a while.

### Reading JSON

The JDK has no JSON parser. With Jackson, a record is enough: `mapper.readValue(body, Price.class)`. Do not cut JSON apart with regular expressions.

### Safe code

- **Input**: check type, length and range at the border. Accept what you know instead of rejecting what you fear.
- **SQL**: prepared statements only. **Commands**: `ProcessBuilder` with a list of arguments, never one text for a shell.
- **Files**: normalize and check paths that contain input.
- **Deserialization**: no `ObjectInputStream` for foreign data.
- **XML**: switch external entities off in the parser, or an attacker can read files of your server.
- **Randomness**: use `SecureRandom` for tokens. `Random` can be predicted.
- **Passwords**: store a slow hash such as Argon2 or bcrypt, never the password, never plain SHA-256.
- **Secrets**: read them from the environment or a secret store, never from the source code.
- **Comparing secrets**: `MessageDigest.isEqual`, which takes the same time for any difference.
- **Libraries**: keep them up to date and scan them.

Configuration follows the same idea. Read ports, addresses and limits from environment variables or files outside the jar, check them at the start, and stop with a clear message if one is missing.

### Exercise

A service calls a partner like this. What can go wrong in production?

```java
String rate(String currency) throws Exception {
    HttpClient client = HttpClient.newHttpClient();
    HttpRequest request = HttpRequest
        .newBuilder(URI.create("https://rates.example.com/" + currency)).build();
    return client.send(request, HttpResponse.BodyHandlers.ofString()).body();
}
```

### Solution

There is no time limit, so a hanging partner blocks the thread forever. The status is not checked, so the text of an error page is returned as a rate. A new client is made for each call, which gives up the reuse of connections and wastes threads. The input goes into the address unchecked, so a value such as `../admin` changes the target. And `throws Exception` hides from the caller what can happen.

Create one client as a field with a connect timeout, set a timeout on the request, accept only currencies that match three capital letters, throw a clear exception for any status other than 200, and pass on `IOException` and `InterruptedException` separately. For rates, a short cache would also help when the partner is down.

### Key points

- Log through SLF4J with placeholders, and pass the exception as the last argument.
- Reuse one `HttpClient`, set time limits and check the status code.
- Retry only errors that can pass and requests that may be repeated.
- Treat every input as wrong until it is checked.
- Keep secrets out of code and logs.

### Questions

Question: Why use `log.debug("user {}", id)` instead of joining the text with plus?
Answer: With the placeholder, the logger builds the text only if debug is switched on. Joining with plus builds it every time, even when nobody reads it. Structured tools can also treat the value as separate data.

Question: Does the Java HttpClient throw an exception for status 500?
Answer: No. It throws only when there is no response, for example for a refused connection or a timeout. A 500 is a normal response, so your code has to check statusCode.

Question: A partner service becomes slow, and soon your own service answers nobody. What is missing?
Answer: Time limits and a limit on parallel calls. Each request waits for the partner and holds a thread or a connection until none is left. Set timeouts, cap the calls with a semaphore or a pool, and stop calling for a while with a circuit breaker.

Question: What is wrong with generating a password reset token with java.util.Random?
Answer: Its values follow from a small starting state, so someone who sees a few of them can compute the next ones. Use SecureRandom with at least 16 bytes, let the token expire, and store only its hash.
