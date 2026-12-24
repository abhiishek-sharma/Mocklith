---
title: Interview preparation
level: advanced
---

## Core Spring questions and tricky snippets
Spring interviews usually go in three steps. First the basics: beans, injection, annotations. Then "what happens if" questions about proxies, transactions and JPA. For experienced people, a production story follows. This lesson trains the first two steps, and the next one the third.

### How to answer

Give the direct answer in one or two sentences. Then the reason, meaning how it works inside. Then one consequence from practice. For "what is the default scope of a bean?" that is: "Singleton, one object per container. Spring creates it at startup and gives the same one to everybody. So I keep no request data in fields." Stop there. Let the other person ask on.

If you do not know something, say what you know near it and how you would find out: "I do not remember the property, but the condition report would show it."

### Snippet 1: does it roll back?

```java
@Service
class TransferService {
    @Transactional
    public void transfer(long from, long to, long cents) throws IOException {
        accounts.withdraw(from, cents);
        accounts.deposit(to, cents);
        report.write(from, to, cents); // throws IOException
    }
}
```

The money is moved and **committed**, although the caller sees an exception, because `IOException` is a checked exception. Correct it with `rollbackFor = IOException.class`. Better still, ask whether the report belongs into the transaction at all.

### Snippet 2: which thread, which transaction?

```java
@Service
class ReportService {
    @Transactional
    public void createAll(List<Long> ids) {
        ids.forEach(this::createOne);
    }

    @Async
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void createOne(long id) { /* ... */ }
}
```

`this::createOne` goes past the proxy. So both annotations on `createOne` have no effect: everything runs in the thread of the caller and in one transaction. If one report throws an unchecked exception, all are lost.

### Snippet 3: how many queries?

```java
@Transactional(readOnly = true)
public List<String> names() {
    return orders.findAll().stream()
        .map(o -> o.getCustomer().getName())
        .toList();
}
```

With 100 orders of 30 customers and a lazy relation, it runs 31 queries, not 101. Each customer is loaded once and then found in the persistence context. Many candidates say 101. The full answer mentions both: up to N+1, fewer when objects repeat.

### Snippet 4: is the change stored?

```java
@Transactional
public void rename(Product input) {
    Product merged = products.save(input);
    input.setName("later");
}
```

`input` has an id, so `save` calls `merge` and returns another, managed object. The change to `input` afterwards is lost. If `input` were new, `save` would make it managed itself, and the change would be stored.

### Snippet 5: what does the test show?

```java
@SpringBootTest
@Transactional
class PriceTest {
    @Test
    void raisesThePrice() {
        priceService.raise(7, 100);
        assertThat(products.findById(7L).orElseThrow().getPriceCents())
            .isEqualTo(350);
    }
}
```

It passes even if `raise` forgot `@Transactional`. The test itself opens a transaction, so the entity is managed there, and the second `findById` returns the same object from memory. In production the change would be lost. Remove `@Transactional` from the test, or flush and clear before reading.

### Fast comparisons

| Pair | Difference |
|---|---|
| `@Component` and `@Bean` | on a class that is scanned, on a method that builds the object |
| `@Controller` and `@RestController` | returns a view name, returns the body |
| `@RequestParam` and `@PathVariable` | from the query, from the path |
| `@Mock` and `@MockitoBean` | plain Mockito, replaces a bean in the container |
| `findById` and `getReferenceById` | runs a query, gives a proxy without a query |
| `save` and `saveAndFlush` | SQL later, SQL now |
| Filter and interceptor | around the servlet, around the controller method |
| `@PostConstruct` and `ApplicationRunner` | one bean is ready, the whole application is ready |

`getReferenceById` is useful for setting a relation: `new Booking(rooms.getReferenceById(5L), ...)` needs only the id, so no select is sent. If the row does not exist, you learn it when the insert fails.

### Exercise

Answer aloud in one minute: "What happens between `java -jar shop.jar` and the first answered request?" Then compare.

### Solution

The loader in the jar starts the main class. `SpringApplication.run` prepares the environment from files, variables and arguments. It creates the application context, reads the bean definitions from the component scan and from the auto-configuration whose conditions are true. Then it creates the singletons in the order of their dependencies: constructor, `@PostConstruct`, proxies. The data source connects, migrations run before Hibernate is set up, and Tomcat opens the port. Runners run, and the application reports that it is ready. The first request goes through the filters to the `DispatcherServlet`, which is set up at the first use, then to the controller, and the result is written as JSON. The first request is slower, because classes are loaded and code is not compiled yet.

### Key points

- Answer first, then the inside, then a consequence.
- For every annotation, ask: is there a proxy, and does the call go through it?
- For every JPA snippet, ask: managed or detached, and which queries?
- Checked exceptions commit. Calls through `this` skip the proxy.

### Questions

Question: What is the difference between BeanFactory and ApplicationContext?
Answer: BeanFactory is the basic container that creates and connects beans. ApplicationContext extends it with events, resource loading, environment and profiles, automatic detection of post-processors and creation of singletons at startup. Applications use ApplicationContext.

Question: What is a BeanPostProcessor?
Answer: A hook that gets every bean before and after its initialization and may replace it. This is where Spring wraps beans in proxies for transactions, caching or async methods, and where @Autowired and @PostConstruct are handled. You rarely write one yourself.

Question: Can a @Transactional method be private?
Answer: The annotation then has no effect, because the proxy is a subclass or an interface implementation and cannot intercept private methods. Final methods have the same problem. Use a public method on another bean, or a TransactionTemplate.

Question: What happens if two beans have the same name?
Answer: Boot stops the start, because overriding bean definitions is off by default. This protects you from a silent replacement. Rename one of them. Allowing the override by a setting is possible but makes it unclear which one is used.

Question: How would you find out why a certain bean exists or is missing?
Answer: I start with --debug and read the condition report, which lists matches and failed conditions. In a running application the Actuator endpoints beans and conditions show the same. For my own beans I check the package of the scan and the active profile.

## Production stories and design rounds
In the second half of an interview you get a problem without a fixed answer. The interviewer wants to see how you search and how you weigh. This lesson gives you a method for both kinds, faults and designs, and complete examples.

### A method for faults

1. **Limit the damage first.** Can we go back to the last version, or switch the function off?
2. **What changed, and when did it start?** A deployment, more traffic, a certificate, a partner.
3. **Who is affected?** All paths or one, all copies or one, all customers or one.
4. **Which resource is full?** Processor, memory, threads, connections, locks.
5. **Prove the cause** with a trace, a thread dump or a query plan before you change anything.
6. **Prevent it**: an alert, a test, a limit.

### Story 1: everything hangs at noon

"Every day at noon the service stops answering for ten minutes. The processor is almost idle."

An idle processor and no answers mean that threads wait. A thread dump at noon shows most Tomcat threads in `HikariPool.getConnection`. So the pool is empty. Who holds the connections? The database shows ten sessions that are "idle in transaction". They have a transaction open but run no query, so the application does something else in the middle. The code calls a tax service inside a `@Transactional` method, and at noon that service is slow. The lasting correction: call it before the transaction, and add timeouts. As a guard: an alert on waiting threads of the pool, and a limit for idle transactions in the database.

### Story 2: memory grows for three days

"After about three days the service gets slower and then dies with `OutOfMemoryError`."

A pattern over days is a leak: objects that nobody needs are still referenced. Compare two heap dumps, one from the first day and one from the third. The larger number is a `ConcurrentHashMap` in a singleton that keeps an entry for each session and never removes one. In Spring applications the usual suspects are: own maps used as a cache without a limit, `ThreadLocal` values that are not removed, the default cache without an end time, and listeners that are registered again and again. Replace the map by Caffeine with a size and an end time.

### Story 3: one customer sees data of another

Take this seriously at once: switch the function off, inform the people who are responsible, and keep the logs. Then look for shared state. The candidates are a field in a singleton, a cache key without the customer, a `ThreadLocal` that was not cleaned, a query without the owner, or a proxy in front that caches private answers. A test with two users at the same time often finds it quickly.

### A design round: "Design a link shortener"

**Ask.** How many links and visits? Say 1 million new links per month and 100 visits for each. Must links end? Do we count visits? May two people get the same short code for the same address?

**Estimate.** 100 million visits a month are about 40 per second on average, and maybe 400 at the peak. That is not much. One database with an index is enough, plus a cache.

**API.** `POST /links` with the address gives 201 and a code. `GET /{code}` gives 302 with `Location`. Use 302 and not 301, because browsers keep a 301 forever, and then you count no visits and cannot change the target.

**Data.** A table with `code` as the unique key, the address, the owner and the end date. The code is 7 characters of letters and digits, made at random. If the unique index refuses it, make another.

```java
@Transactional
public String shorten(URI target, Caller caller) {
    for (int attempt = 0; attempt < 5; attempt++) {
        String code = codes.next();
        if (links.insertIfAbsent(code, target.toString(), caller.id())) {
            return code;
        }
    }
    throw new IllegalStateException("no free code found");
}
```

`insertIfAbsent` runs `insert ... on conflict do nothing` and looks at the number of changed rows. A failed insert that throws would spoil the transaction in PostgreSQL, so this form is better.

**Read path.** Caffeine or Redis in front of the table, because a link hardly changes. **Counting**: do not update a counter in the row for each visit, since a popular link would become a queue for one lock. Send an event, and add the numbers up in groups.

**Weak points.** Bad addresses: check the scheme, and block known harmful targets. Guessing codes: random and long enough. Greedy users: a rate limit. Cache wrong after a deletion: a short time to live.

Say what you leave out on purpose: "At 400 requests per second I would not split this into services."

### What good answers have in common

They name numbers, choose something and say what it costs. "It depends" is only a start. Follow it with "on this and this, and here I would take the first, because ...".

### The last week

- Days 1 and 2: container, scopes, proxies, configuration. Draw the way of a request.
- Days 3 and 4: transactions, isolation, locking, JPA states, N+1. Write each snippet of the last lesson from memory.
- Day 5: security: session, CSRF, JWT, OAuth, and the check of the owner.
- Day 6: messages, timeouts, health, deployment. Two production stories of your own, with numbers.
- Day 7: your project. What was hard, what was wrong at first, what you would change.

### Exercise

"Your endpoint `GET /reports/sales` needs 25 seconds, and the gateway stops after 10. The manager wants it fixed today." Answer as in an interview: first today, then properly.

### Solution

Ask first: who uses it, how often, and how fresh must the numbers be? Today: look at the query plan. A missing index or an N+1 problem would be a small correction. If the query is just large, calculate the report every night or every hour into a table with `@Scheduled`, and let the endpoint read the finished row. This is quick to build, and the date of the numbers is shown on the page. Properly: if people need their own filters, make it a job. `POST /reports` answers 202 with an address, a worker calculates on a read replica, and the page asks until it is done. I would not raise the timeout of the gateway, because the slow query would then also hold connections for longer and endanger the shop.

### Key points

- Faults: limit the damage, ask what changed, find the full resource, prove, prevent.
- An idle processor with slow answers means waiting.
- Designs: ask, estimate, API, data, the hard part, weak points.
- Choose something and name its price.

### Questions

Question: How do you investigate a service that is slow only at certain times?
Answer: I compare metrics of the slow and the normal time: traffic, errors, pool usage, garbage collection and partner times. I look for something with the same rhythm, such as a job, a backup or a slow partner. During the slow time a thread dump and traces show where requests wait.

Question: How would you make an endpoint that takes 25 seconds acceptable?
Answer: First check the query and the number of queries. If the work is really large, take it out of the request: prepare the result regularly, or accept the job with 202 and let the client ask for the result. Raising timeouts only moves the problem and holds resources longer.

Question: How do you protect an API against a client that sends too many requests?
Answer: With a rate limit for each client at the gateway or in a filter, with counters in a shared store, and an answer 429 that says when to try again. Limits on page size and body size help too. Expensive endpoints get their own, lower limit.

Question: You inherit a large Boot application without tests. How do you begin?
Answer: I first make it observable, so that I see errors and slow paths. Then I write a few full tests for the flows that earn money, with a real database in a container. After that, each change gets its own tests, and I clean up only the parts that I have to touch.

Question: Tell me when you would not use Spring Boot.
Answer: For a tiny tool or a script, because the start time and size are not worth it. For a function that starts for each event, unless as a native image. And when the team knows another platform well and the task has no need for the Java world. For long-running business services I would choose it.
