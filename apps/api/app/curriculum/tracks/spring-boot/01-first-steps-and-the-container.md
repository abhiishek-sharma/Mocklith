---
title: First steps and the container
level: basic
---

## What Spring does and what Spring Boot adds
Think of a small shop service. A client sends a request over HTTP, the program checks who is calling, reads some JSON, loads rows from a database, applies a rule and sends JSON back. Only the rule is about your shop. The rest is the same in every company. If you write it by hand, you spend weeks on parsing, connections, transactions and error handling before the first useful line.

**Spring Framework** is a set of Java libraries that does this common work. Its center is the **container**, a part that creates your objects and connects them. Around it are modules for web requests, databases, transactions, security, messages and tests.

Spring is a **framework**, not only a library. You call a library. A framework calls you: you write a method and mark it, and Spring decides when to run it. This turning around of control is called **inversion of control**.

```java
@RestController
class PriceController {
    @GetMapping("/price")
    String price() {
        return "250";
    }
}
```

You never call `price()`. Spring calls it when a request for `/price` arrives. The words that start with `@` are **annotations**: notes on your code that Spring reads when the program starts.

### What was hard before Boot

Spring alone gives you parts, and you must assemble them. You choose dozens of libraries whose versions fit together, describe each object, set up a web server and deploy your program into it. **Spring Boot** is a layer on top that removes this work. It adds five things:

- **Starters**: one dependency that brings all libraries for a job, in versions that were tested together.
- **Auto-configuration**: Boot looks at the libraries and settings that it finds and creates sensible objects for you.
- **An embedded server**: the web server is a library inside your program, so you start everything with a plain `main` method.
- **External configuration**: settings come from files, environment variables or the command line, so one build runs everywhere.
- **Production features**: health checks and measurements through a module called Actuator.

Boot does not replace Spring and does not generate code. Everything it creates could be written by hand, and when you define your own object of the same kind, Boot steps back and uses yours.

### The family

| Name | Job |
|---|---|
| Spring Framework | container, web layer (Spring MVC), transactions |
| Spring Boot | starters, auto-configuration, running and operating |
| Spring Data | less code for databases |
| Spring Security | who are you, and what may you do |
| Spring for Apache Kafka | sending and receiving messages |
| Spring Cloud | help for many cooperating services |

### Versions you will meet

Boot 3 stands on Spring Framework 6, and Boot 4 on Spring Framework 7. Both need Java 17 or newer, and both use the package names `jakarta.persistence`, `jakarta.validation` and so on. Boot 2 used the older names that start with `javax`. If you find an example with `javax.persistence`, it is from that time and will not compile today.

This course uses the names of Boot 4. Most code is the same in Boot 3. The differences that you meet first are these:

| Topic | Boot 3 | Boot 4 |
|---|---|---|
| Web starter | `spring-boot-starter-web` | `spring-boot-starter-webmvc` |
| Aspect starter | `spring-boot-starter-aop` | `spring-boot-starter-aspectj` |
| Flyway | the library alone | `spring-boot-starter-flyway` |
| JSON library | Jackson 2 | Jackson 3, with new package names |
| Replacing a bean in a test | `@MockBean`, later `@MockitoBean` | `@MockitoBean` |

### When something else fits better

Spring Boot is a strong choice for services and web applications that live for years and need databases, security and messages. For a tiny command line tool it is too much: starting a container takes around a second or more and tens of megabytes of memory. A plain `main` method is enough there. Other Java frameworks exist that do more work at build time and start faster. Boot has its own answer to that, native images, in a later chapter.

> The price of so much help is that much happens out of sight. Do not accept it as magic. For each annotation, learn who reads it and what it creates. This course tells you each time.

### Exercise

A colleague says: "Spring Boot is a web server that replaces Spring." Write down two mistakes in this sentence and correct them.

### Solution

First, Boot is not a web server. It starts one that is embedded as a library, Tomcat by default, and it can also build programs with no web part at all. Second, it does not replace Spring. It uses Spring Framework and adds starters, automatic configuration, external settings and production features. The objects in your program are still managed by the Spring container.

### Key points

- Spring Framework gives the container and the libraries. Boot makes them quick to set up and to run.
- A framework calls your code, which is called inversion of control.
- A starter brings libraries, and auto-configuration creates objects from what it finds.
- The web server is inside your program.
- Your own objects win over the defaults of Boot.

### Questions

Question: What is the difference between Spring and Spring Boot?
Answer: Spring Framework provides the container and modules for web, data, transactions and more. Spring Boot builds on it and adds starters with matching versions, auto-configuration, an embedded server, external configuration and production features. Boot does not replace Spring, it saves the setup work.

Question: What does inversion of control mean?
Answer: In a normal program your code creates objects and calls libraries. With a framework the control is turned around: the framework creates the objects and calls your methods at the right time. In Spring you declare controllers and services, and the container builds, connects and calls them.

Question: What is a starter?
Answer: A starter is a dependency that mostly contains other dependencies. It brings all libraries for one job, such as web or JPA, in versions that work together. It saves you from choosing and matching each version yourself.

Question: What is the advantage of an embedded web server?
Answer: The server is a library inside the program, so the whole service is one file that starts with java -jar. There is no separate server to install and match, and the same file runs on a laptop, in tests and in production.

## Creating and reading a first application
You start a project from a generator, called Spring Initializr, which is built into most Java editors and is also a website of the Spring project. You choose Maven or Gradle, a Java version and the starters you need, and get a small project. Here is what matters in it.

```text
shop/
  pom.xml                                   libraries and build
  mvnw                                      runs Maven without installing it
  src/main/java/com/example/shop/
    ShopApplication.java                    the main class
  src/main/resources/
    application.properties                  settings
  src/test/java/com/example/shop/
    ShopApplicationTests.java               one test: does it start?
```

### The build file

```xml
<parent>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-parent</artifactId>
  <version>4.0.0</version>
</parent>
<properties>
  <java.version>21</java.version>
</properties>
<dependencies>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc</artifactId>
  </dependency>
  <dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webmvc-test</artifactId>
    <scope>test</scope>
  </dependency>
</dependencies>
```

The `parent` holds a list of several hundred libraries with their versions. That is why the dependencies below have no version. When you upgrade the one number in `parent`, everything moves together. Use the newest patch release, since old ones stop getting security fixes. Do not set versions of single libraries unless you must, because you leave the tested combination.

### The main class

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

`SpringApplication.run` creates the container, finds your classes, creates all objects and starts the web server. `@SpringBootApplication` stands for three annotations:

- `@SpringBootConfiguration`: this class may define objects for the container.
- `@EnableAutoConfiguration`: switch on the defaults of Boot.
- `@ComponentScan`: search this package and all packages below it for marked classes.

The last one explains a common beginner problem. A controller in `com.example.web` is not found when the main class is in `com.example.shop`, because it is not below it. The program starts without an error, and every request gets 404. Keep the main class in the top package.

### A first endpoint

An **endpoint** is an address with an HTTP method that your program answers.

```java
package com.example.shop;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class GreetingController {
    record Greeting(String text) {}

    @GetMapping("/greeting")
    Greeting greet(@RequestParam(defaultValue = "guest") String name) {
        return new Greeting("Hello, " + name);
    }
}
```

Start it and call it from another terminal:

```bash
./mvnw spring-boot:run
curl "http://localhost:8080/greeting?name=Mina"
```

The answer is `{"text":"Hello, Mina"}`. The record became JSON without any code of yours. `@RequestParam` read the part after the question mark, and `guest` is used when it is missing.

### Reading the start log

```text
Starting ShopApplication using Java 21 with PID 4711
No active profile set, falling back to 1 default profile: "default"
Tomcat initialized with port 8080 (http)
Tomcat started on port 8080 (http) with context path '/'
Started ShopApplication in 1.4 seconds (process running for 1.7)
```

If the start fails, Boot prints a block with **Description** and **Action** that names the cause in plain words, such as `Port 8080 was already in use`. Read this block first. When there is none, look at the last `Caused by:` in the long stack trace, because the first lines only say that some object could not be created.

### Logging

Use a logger, never `System.out.println`. Lines from a logger carry a time, a level and the class, and can be switched on and off by configuration.

```java
private static final Logger log = LoggerFactory.getLogger(OrderService.class);

void ship(long orderId) {
    log.info("Shipping order {}", orderId);
}
```

The levels are `trace`, `debug`, `info`, `warn` and `error`. By default you see `info` and above. The setting `logging.level.com.example.shop=debug` shows more for your own packages only. The `{}` is filled in only when the line is really written.

### Working faster

The module `spring-boot-devtools` restarts the application when compiled classes change, which takes less time than a full start. It is switched off when you run the packaged file, so it does no harm in production. Build that file with `./mvnw package` and run it with `java -jar target/shop-0.0.1-SNAPSHOT.jar`.

### Exercise

Your application starts without errors, but `/orders` answers 404. The main class is `com.example.shop.app.ShopApplication` and the controller is `com.example.shop.order.OrderController`. Find the cause and give the best fix.

### Solution

The scan covers `com.example.shop.app` and what is below it. The controller is in a sister package, so nobody finds it. The best fix is to move the main class up to `com.example.shop`. You could also write `@SpringBootApplication(scanBasePackages = "com.example.shop")`, but then other searches that start at the main package, such as the one for database classes, need the same extra setting.

### Key points

- The parent sets the versions, so your dependencies need none.
- `@SpringBootApplication` means configuration, auto-configuration and component scan.
- Put the main class in the top package, because the scan goes only downwards.
- On a failed start, read Description and Action, then the last `Caused by`.
- Log through a logger with `{}` places.

### Questions

Question: What does @SpringBootApplication do?
Answer: It combines three annotations. @SpringBootConfiguration marks the class as a source of bean definitions, @EnableAutoConfiguration switches on the defaults of Boot, and @ComponentScan searches the package of the class and those below it for components.

Question: The application starts, but a controller answers 404. What do you check first?
Answer: Whether the controller was found at all. It must be annotated with @RestController or @Controller and be in the package of the main class or below it. After that I check the path, the HTTP method and a possible context path.

Question: Why do the dependencies in a Boot project have no version numbers?
Answer: The Boot parent, or its dependency list imported into the build, manages the versions of hundreds of libraries that were tested together. You change one number to upgrade them all. Overriding a single version is possible but leaves the tested combination.

Question: How do you find out why a Boot application fails to start?
Answer: Boot often prints a report with a description and an action, so I read that first. Otherwise I go to the last "Caused by" in the stack trace, which is the root problem. Starting with --debug also shows which automatic configuration was used and why.

## Dependency injection and the container
An `OrderService` needs something that stores orders and something that sends mail. The simple way is to create them inside: `private final MailSender mail = new SmtpMailSender("mail.example.com")`. That line looks harmless and causes three problems. The service now knows how mail is set up. You cannot test it without sending real mail. And if ten classes do the same, a change of the mail server touches ten classes.

An object that another object needs is a **dependency**. **Dependency injection** means that an object does not create its dependencies. It receives them, normally through the constructor.

```java
interface MailSender {
    void send(String to, String text);
}

class OrderService {
    private final MailSender mail;

    OrderService(MailSender mail) {
        this.mail = mail;
    }
}
```

Now the service depends on an interface. In production it gets the real sender, and in a test a fake one. The question that remains is who creates everything in the right order. In a program with three classes, `main` can do it. With three hundred, you want help. That help is the container.

### A container in thirty lines

Nothing about the idea is mysterious. This program asks each class for its constructor, finds the needed objects first, and keeps each object for the next one who asks.

```java
import java.lang.reflect.Constructor;
import java.util.HashMap;
import java.util.Map;

public class Main {
    static class Stock {
        boolean has(String item) {
            return item.equals("pen");
        }
    }

    static class Orders {
        final Stock stock;

        Orders(Stock stock) {
            this.stock = stock;
        }

        String place(String item) {
            return stock.has(item) ? "ordered " + item : "no " + item;
        }
    }

    static class Container {
        private final Map<Class<?>, Object> beans = new HashMap<>();

        <T> T get(Class<T> type) throws Exception {
            Object bean = beans.get(type);
            if (bean == null) {
                Constructor<?> constructor = type.getDeclaredConstructors()[0];
                Object[] needs = new Object[constructor.getParameterCount()];
                for (int i = 0; i < needs.length; i++) {
                    needs[i] = get(constructor.getParameterTypes()[i]);
                }
                bean = constructor.newInstance(needs);
                System.out.println("created " + type.getSimpleName());
                beans.put(type, bean);
            }
            return type.cast(bean);
        }
    }

    public static void main(String[] args) throws Exception {
        Container container = new Container();
        Orders orders = container.get(Orders.class);
        System.out.println(orders.place("pen"));
        System.out.println(container.get(Stock.class) == orders.stock);
    }
}
```

Output:
```text
created Stock
created Orders
ordered pen
true
```

`Stock` was created first, because `Orders` needs it. The last line shows that everyone gets the same `Stock`. The Spring container works on this principle and adds much more: interfaces, configuration, different lifetimes, and wrapping objects with extra behavior.

### The words of Spring

An object that the container creates and manages is a **bean**. An object that you make with `new` is not one, and Spring features do not work on it. The container itself is the **application context**, with the type `ApplicationContext`. At start it does two steps. First it collects **bean definitions**: recipes with the class, the name and the needed dependencies. Then it creates the beans from them, dependencies first.

You can ask the context for a bean with `context.getBean(OrderService.class)`. In normal code you should not. A class that asks the container hides what it needs and cannot be used without Spring.

### Three ways to inject

| Way | Example | Use |
|---|---|---|
| Constructor | `OrderService(MailSender mail)` | the normal case |
| Setter | `@Autowired void setMail(MailSender m)` | rare, for optional things |
| Field | `@Autowired private MailSender mail;` | only in test classes |

`@Autowired` marks a place where Spring should put a bean. A class with a single constructor does not need it there. Constructor injection is preferred for good reasons:

- The fields can be `final`, so nobody changes them, and all threads see them safely.
- The object cannot exist without what it needs. With field injection, `new OrderService()` compiles and fails later with a `NullPointerException`.
- A unit test calls the constructor with fakes and needs no Spring.
- A constructor with nine parameters looks bad, and it should. It tells you that the class does too much.

### When the wiring fails

If no bean fits, the application does not start, and the message says so: `required a bean of type 'com.example.shop.MailSender' that could not be found`. Failing at the start is a feature. The mistake appears on your machine and not at night on the first request.

> A constructor should only store what it gets. Do not call a database or read a file in it, because the rest of the application is not ready yet.

### Exercise

Rewrite this class so that a test can control the time and the storage. Say what the test passes in.

```java
@Service
class CouponService {
    private final CouponStore store = new JdbcCouponStore();

    boolean valid(String code) {
        return store.expiry(code).isAfter(LocalDate.now());
    }
}
```

### Solution

```java
@Service
class CouponService {
    private final CouponStore store;
    private final Clock clock;

    CouponService(CouponStore store, Clock clock) {
        this.store = store;
        this.clock = clock;
    }

    boolean valid(String code) {
        return store.expiry(code).isAfter(LocalDate.now(clock));
    }
}
```

The current time is a dependency too. The test passes a fake store, for example a lambda that returns a fixed date, and `Clock.fixed(...)`. The application must offer a `Clock` bean, which the next lesson shows.

### Key points

- Dependency injection means that an object receives what it needs and does not create it.
- The container collects bean definitions, then creates beans in the right order.
- Prefer constructor injection: `final` fields, complete objects and simple tests.
- An object made with `new` is not a bean and gets no Spring features.
- A missing bean stops the start, which is good.

### Questions

Question: What is dependency injection, and why is it useful?
Answer: An object receives the objects it needs from outside, usually through its constructor. It then does not know how they are made. You can replace them with fakes in tests, change an implementation in one place, and see all needs of a class in its constructor.

Question: Why is constructor injection better than field injection?
Answer: Fields can be final, the object is never half built, and a test can create it with plain new. Missing beans are found at startup. Many constructor parameters also show clearly that a class has too many tasks, which field injection hides.

Question: What is a bean?
Answer: A bean is an object that the Spring container creates, connects and manages. Only beans get features such as injection and transactions. An object that you create with new is a normal object, and Spring does not know it.

Question: What is the difference between inversion of control and dependency injection?
Answer: Inversion of control is the general idea that a framework is in charge of flow and creation. Dependency injection is one way to do it: the container passes the needed objects into yours instead of your code creating or looking them up.

## Components, bean methods and choosing between beans
The container needs to know your classes. There are two ways to tell it, and you will use both.

### Marking your own classes

Put `@Component` on a class, and the component scan finds it. Three special forms say more about the role:

| Annotation | Role | Extra effect |
|---|---|---|
| `@Component` | anything | none |
| `@Service` | business rules | none, it informs the reader |
| `@Repository` | data access | database errors become Spring exceptions |
| `@Controller`, `@RestController` | web layer | methods can handle requests |

The name of the bean is the class name with a small first letter, so `OrderService` becomes `orderService`.

### Writing a bean method

You cannot put an annotation on a class from a library, and some objects need several lines to build. For them, write a method with `@Bean` in a class with `@Configuration`.

```java
@Configuration
class TimeConfig {
    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    ReportJob reportJob(Clock clock, ReportStore store) {
        return new ReportJob(clock, store, Duration.ofMinutes(5));
    }
}
```

The method name is the bean name, the return type is its type, and the parameters are injected. Spring calls each method once and keeps the result.

There is a trap here. If one bean method calls another, `new ReportJob(clock(), ...)`, you still get the one shared clock, because Spring replaces a `@Configuration` class with a subclass that catches such calls. In a plain `@Component` class this does not happen, and each call makes a new object. Take what you need as a parameter, and you never have to think about it.

### Two beans of the same type

A shop has two ways to pay.

```java
interface PaymentGateway {
    String name();
    void charge(long cents);
}

@Component
class CardGateway implements PaymentGateway { /* ... */ }

@Component
class InvoiceGateway implements PaymentGateway { /* ... */ }
```

A class that asks for a `PaymentGateway` now stops the start with the message `expected single matching bean but found 2`. You have these choices:

1. `@Primary` on one class makes it the default.
2. `@Qualifier("invoiceGateway")` at the parameter asks for one by name.
3. If the parameter name equals a bean name, as in `PaymentGateway cardGateway`, Spring uses that bean. This is easy to break by renaming, so prefer the first two.
4. Ask for all of them.

Asking for all is the most useful and the least known:

```java
@Service
class PaymentService {
    private final Map<String, PaymentGateway> gateways;

    PaymentService(List<PaymentGateway> all) {
        this.gateways = all.stream()
            .collect(Collectors.toMap(PaymentGateway::name, g -> g));
    }

    void pay(String method, long cents) {
        PaymentGateway gateway = gateways.get(method);
        if (gateway == null) {
            throw new IllegalArgumentException("unknown method " + method);
        }
        gateway.charge(cents);
    }
}
```

Spring fills the list with every bean of that type. A new way to pay is now one new class, and `PaymentService` does not change. This is the strategy pattern with the container doing the registration. Use `@Order` on the classes when the order in the list matters.

### Beans that may be missing

Take `ObjectProvider<AuditLog> audit` or `Optional<AuditLog> audit` as a parameter when a bean may not exist. `audit.ifAvailable(log -> ...)` runs only if there is one. An `ObjectProvider` also looks up the bean later, when you ask, which helps with beans that are costly to create.

### Circles

If A needs B in its constructor and B needs A, neither can be created first. Spring reports the circle and stops. You could switch circles on in the settings or put `@Lazy` on one parameter, which passes a stand-in object that finds the real one later. Both hide the real problem. Usually the two classes share a third task. Move that into its own class that both use, or let one publish an event, which the last lesson of this chapter shows.

> Keep configuration classes small and named by topic, such as `ClientConfig` and `TimeConfig`. One file with sixty bean methods is hard to read and slow to test.

### Exercise

A `PriceService` should apply every discount rule that exists. Each rule is a class with `long apply(long cents)`. Write the interface, one rule and the service, so that adding a rule changes no existing class.

### Solution

```java
interface DiscountRule {
    long apply(long cents);
}

@Component
@Order(1)
class BigOrderRule implements DiscountRule {
    public long apply(long cents) {
        return cents >= 100_00 ? cents * 95 / 100 : cents;
    }
}

@Service
class PriceService {
    private final List<DiscountRule> rules;

    PriceService(List<DiscountRule> rules) {
        this.rules = rules;
    }

    long finalPrice(long cents) {
        for (DiscountRule rule : rules) {
            cents = rule.apply(cents);
        }
        return cents;
    }
}
```

The container passes all rules, sorted by `@Order`. A test can call `new PriceService(List.of(cents -> cents - 100))` without Spring.

### Key points

- Mark your own classes with `@Component` or a special form of it, and use `@Bean` methods for the rest.
- `@Repository` also turns database errors into Spring exceptions.
- With several beans of a type, use `@Primary`, `@Qualifier` or inject a `List`.
- A circle of dependencies means that a class is missing or has too many tasks.

### Questions

Question: What is the difference between @Component and @Bean?
Answer: @Component goes on a class that you own, and the component scan finds it. @Bean goes on a method in a configuration class, and the returned object becomes the bean. Use the method for library classes or when building the object needs code.

Question: Spring finds two beans of the type you inject. What happens and how do you solve it?
Answer: The start fails with a message that a single bean was expected but two were found. Mark one with @Primary as the default, choose by name with @Qualifier, or inject a List or Map of all beans if you really need them all.

Question: Is there a technical difference between @Service and @Component?
Answer: Not in how they are found or created. @Service tells the reader that the class holds business rules, and tools or aspects can select by it. @Repository is different, since it adds translation of database exceptions.

Question: How do you deal with a circular dependency?
Answer: Boot stops at startup and shows the circle. I look for the shared task and move it into a third bean, or let one side publish an event. @Lazy or allowing circular references only hides the design problem.

## Bean scopes, lifecycle and events
How many `OrderService` objects exist when two hundred users order at the same time? One. The number and the lifetime of the objects made from one bean definition are its **scope**.

| Scope | One object per | Use |
|---|---|---|
| `singleton` (default) | container | services, repositories, controllers |
| `prototype` | request for the bean | rare, for helpers with state |
| `request` | HTTP request | data about the current call |
| `session` | user session | a basket kept on the server |

Because a singleton serves all requests at once, its fields are shared between threads. So it must hold no data of one request. This class is broken:

```java
@Service
class CheckoutService {
    private String currentUser;          // shared by all requests

    void start(String user) {
        currentUser = user;
        // a second request can change currentUser here
        createOrderFor(currentUser);
    }
}
```

With one tester it works. With many users, somebody gets an order of somebody else. Pass the user as a parameter. Fields of a singleton should be `final` and hold other beans, settings or structures made for many threads.

### A short-lived bean inside a long-lived one

If a singleton takes a `prototype` bean in its constructor, injection happens once. The singleton keeps the same object forever, and the prototype scope has no effect. Inject `ObjectProvider<Report> reports` and call `reports.getObject()` each time you need a new one.

For `request` and `session`, Spring solves this with a **scoped proxy**. The annotations `@RequestScope` and `@SessionScope` inject a stand-in object. Each call on it goes to the real object of the current request. Outside a request, for example in a background thread, such a call fails.

### The life of a bean

1. Spring calls the constructor with the dependencies.
2. It runs the method with `@PostConstruct`.
3. It may wrap the bean in a **proxy**, an object that adds behavior such as transactions.
4. The bean is used.
5. When the application stops, it runs the method with `@PreDestroy`. Beans that implement `AutoCloseable` and come from a `@Bean` method are closed too.

```java
@Component
class RateCache {
    private final RateClient client;
    private volatile Map<String, BigDecimal> rates = Map.of();

    RateCache(RateClient client) {
        this.client = client;
    }

    @PostConstruct
    void load() {
        rates = client.fetchAll();
    }

    @PreDestroy
    void stop() {
        client.close();
    }
}
```

`@PostConstruct` runs before step 3, so a `@Transactional` method called from it has no transaction. It also runs before the application is complete. For work that needs everything ready, write a runner:

```java
@Component
class FirstCheck implements ApplicationRunner {
    private final ProductRepository products;

    FirstCheck(ProductRepository products) {
        this.products = products;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (products.count() == 0) {
            throw new IllegalStateException("the product table is empty");
        }
    }
}
```

Runners run after all beans exist, and before the application reports that it is ready for traffic. An exception in a runner stops the program. Prototype beans are different at the end of their life: Spring creates them and forgets them, so `@PreDestroy` is not called for them.

### Events

When an order is placed, mail should go out, points are added and a report is updated. If `OrderService` calls all of them, it depends on everything. With an **event**, it only announces what happened.

```java
record OrderPlaced(long orderId, String email) {}

@Service
class OrderService {
    private final ApplicationEventPublisher events;

    OrderService(ApplicationEventPublisher events) {
        this.events = events;
    }

    void place(NewOrder order) {
        long id = 42; // save the order here
        events.publishEvent(new OrderPlaced(id, order.email()));
    }
}

@Component
class ReceiptMailer {
    @EventListener
    void on(OrderPlaced event) {
        // send the mail
    }
}
```

By default a listener runs at once, in the same thread, as if you had called it. So a slow listener slows the order, and an exception in it goes back to the publisher. If the listener should wait until the database work is safely stored, use `@TransactionalEventListener`, which the chapter on transactions explains. Such events live only in memory. If the program dies, they are lost, so do not use them for messages between services.

> A singleton is one per container, not one per company. If you run three copies of the application, there are three objects and three caches.

### Exercise

`InvoiceNumberService` is a singleton with `private int last;` and `int next() { return ++last; }`. Name two situations in which this gives wrong numbers, and a better place for the counter.

### Solution

First, two requests at the same time: `++last` is a read, an addition and a write, so both can get the same number. Second, a restart sets the field back to 0, and a second copy of the application has its own field, so numbers repeat. `AtomicInteger` repairs only the first problem. The counter belongs in the database, for example as a sequence or as a row that is updated in the same transaction as the invoice.

### Key points

- Beans are singletons by default and are used by many threads at once, so keep no request data in fields.
- A prototype injected into a singleton is created only once. Use `ObjectProvider`.
- `@PostConstruct` runs before the proxy exists. Use an `ApplicationRunner` for work that needs the whole application.
- Events separate the sender from the receivers, but by default they run in the same thread.

### Questions

Question: What is the default scope of a bean, and what does it mean for your code?
Answer: The default is singleton, one object per container. Many requests use it at the same time, so its fields must not hold data of one request. Keep it stateless, or use thread-safe structures for shared data.

Question: A prototype bean is injected into a singleton, but always the same object is used. Why?
Answer: Injection happens once, when the singleton is created, so it keeps that one object. To get a new object for each use, inject an ObjectProvider and call getObject, or use a lookup method.

Question: When do you use @PostConstruct, and when an ApplicationRunner?
Answer: @PostConstruct is for setting up the bean itself after injection, such as filling a small cache. At that time other parts and proxies may not be ready. An ApplicationRunner runs when the whole context is complete, so it is right for checks or work that uses transactions and other beans.

Question: Are Spring application events asynchronous?
Answer: Not by default. The listener runs in the thread of the publisher, and its exception reaches the publisher. Add @Async for another thread, or @TransactionalEventListener to run after the commit. They stay in memory, so they do not replace a message broker.
