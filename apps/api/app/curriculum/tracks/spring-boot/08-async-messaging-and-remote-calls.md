---
title: Caching, background work, Kafka and remote calls
level: advanced
---

## Caching results
A product page reads the same category tree 500 times per minute, and it changes once a week. A **cache** keeps the result of an expensive read, so that later calls get it from memory. The gain is speed. The price is that somebody may see an old value.

Add `spring-boot-starter-cache` and put `@EnableCaching` on a configuration class. Then annotations do the work:

```java
@Service
class CategoryService {
    private final CategoryRepository categories;

    CategoryService(CategoryRepository categories) {
        this.categories = categories;
    }

    @Cacheable(cacheNames = "categories", key = "#language")
    public List<CategoryView> tree(String language) {
        return categories.loadTree(language);
    }

    @CacheEvict(cacheNames = "categories", allEntries = true)
    public void rename(long id, String name) {
        categories.rename(id, name);
    }
}
```

`@Cacheable` first looks for the key. If it is there, your method does not run at all. If not, the method runs and the result is stored. `@CacheEvict` removes entries when the data changes. `@CachePut` always runs the method and stores the result.

Without a `key`, all parameters together form it. Think about everything the result depends on. If the answer differs by user and the user is not part of the key, one customer sees the data of another. This is the worst mistake with caches.

These annotations work through a proxy, so a call from the same class goes past the cache.

### Where the values live

| Store | Speed | Shared by all copies | Use |
|---|---|---|---|
| Map in memory (default) | fastest | no | tests, tiny fixed data |
| Caffeine | fastest | no | small, hot data with limits |
| Redis | a network call | yes | larger data, several copies |

The default map has no limit and no end time. In production it grows until the memory is full. Always set a size and a time to live:

```yaml
spring:
  cache:
    type: caffeine
    cache-names: categories, rates
    caffeine:
      spec: maximumSize=5000,expireAfterWrite=10m
```

For Redis, add `spring-boot-starter-data-redis` and set `spring.cache.redis.time-to-live=10m`. Values must be turned into bytes, and JSON is the best form for that. Remember that after a deployment, the new code reads values that the old code wrote. Put a version into the cache name when the class changes.

### When the cached value is wrong

With two copies of the service and Caffeine, copy A changes a category and clears its own cache. Copy B shows the old name until its time to live ends. Decide for each kind of data how old it may be. For a category name, ten minutes are fine. For a price at the checkout or a right to access, read the database.

There is also a race inside one copy. If you evict before the transaction commits, another thread can read the old row and put it back into the cache. Evict after the commit. The easiest way is to put `@CacheEvict` on a method that calls the transactional one in another bean, so that the eviction runs when the inner transaction is finished.

### The stampede

A popular entry ends at 12:00:00. In the next second 300 threads find nothing and all start the same slow query. This is a **cache stampede**. `@Cacheable(cacheNames = "rates", sync = true)` lets only one thread for each key calculate, while the others wait. It works inside one copy. For very hot keys, use a cache that refreshes the value in the background shortly before it ends.

### What to cache

Good: data that is read much, changes rarely and is expensive to get. Bad: data that is different for each request, that must be exact, or that is already fast. A cache around a query by primary key often saves nothing worth the risk. First look whether an index solves the problem.

Cache finished records, never JPA entities. An entity in a cache is detached: its lazy relations cannot load, and a change to it is seen by every thread that shares it.

Measure the **hit rate**, the share of reads that find a value. Actuator shows it. A cache with a hit rate of 5 percent costs memory and gives nothing.

> A cache must be allowed to be empty. If the service cannot survive a cold cache, it cannot survive a restart of Redis either. Test that.

### Exercise

`@Cacheable("price") public Price priceFor(long productId, long customerId)` is correct, but the hit rate is 2 percent. There are 50,000 products and 200,000 customers, who belong to four price groups. Improve it.

### Solution

The key is product and customer, so almost every combination is new. The price depends only on the group. Change the method to `priceFor(long productId, PriceGroup group)` and look up the group of the customer before. Now there are at most 200,000 keys in place of ten billion, and popular products are found nearly always. The general rule: put into the key only what the result really depends on.

### Key points

- `@Cacheable` skips the method on a hit. The key must contain everything the result depends on.
- Always set a maximum size and a time to live.
- A local cache is not shared between copies, and Redis is.
- Evict after the commit, and use `sync = true` for hot keys.
- Cache records, not entities, and watch the hit rate.

### Questions

Question: What can go wrong with @Cacheable?
Answer: A key that misses the user or the language gives wrong data to people. No limit fills the memory. Old values stay after changes, especially with several copies. And calls inside the same class skip the proxy, so nothing is cached.

Question: When do you choose Caffeine and when Redis?
Answer: Caffeine is in the memory of each instance, so it is extremely fast but not shared, which means different instances can show different values. Redis is shared and survives restarts of the service but costs a network call and must be operated. Small hot data fits Caffeine, larger shared data Redis.

Question: What is a cache stampede and how do you avoid it?
Answer: Many requests miss the same key at the same time and all compute it, which can overload the database. sync = true lets one thread compute per key in an instance. Refreshing before expiry and slightly random expiry times also help.

Question: Why not cache JPA entities?
Answer: They are detached and mutable. Lazy relations fail after the session is gone, and a change by one thread is visible to all without reaching the database. Immutable DTOs or records are safe to share and to serialize.

## Asynchronous methods and scheduled jobs
After an upload, your service creates three smaller pictures. The user should not wait for that. And each night, expired reservations should be removed. Both are work outside a request.

### @Async

Put `@EnableAsync` on a configuration class. A call to a method with `@Async` returns at once, and the method runs in another thread.

```java
@Service
class PictureService {
    @Async
    public CompletableFuture<Integer> createSizes(long photoId) {
        int made = 3; // resize and store here
        return CompletableFuture.completedFuture(made);
    }
}
```

Return `void` if nobody needs the result, or a `CompletableFuture`. A plain return type such as `int` makes no sense, because the caller does not wait. The proxy rules hold: the call must come from another bean.

Four things do not travel to the new thread:

- **The transaction.** The method starts its own. If the caller has not committed yet, the new thread does not find the new row. Start such work after the commit.
- **The security context** and MDC values, unless you copy them with a `TaskDecorator`.
- **The exception.** With `void`, nobody can catch it. It is logged by an `AsyncUncaughtExceptionHandler`. With a future, it appears when somebody asks for the result.
- **Safety.** If the process stops, waiting tasks in memory are gone.

### The thread pool behind it

Boot creates a pool with 8 threads and an endless queue. An endless queue means that the pool never grows, and that under load tasks pile up until the memory is full. Set limits:

```yaml
spring:
  task:
    execution:
      pool:
        core-size: 4
        max-size: 16
        queue-capacity: 100
      shutdown:
        await-termination: true
        await-termination-period: 20s
```

The order is not obvious: up to 4 tasks get a new thread, then tasks wait in the queue, and only when 100 are waiting do more threads start, up to 16. After that a new task is refused with an exception. Refusing is better than collapsing, because the caller learns about it.

### Virtual threads

With Java 21 or newer you can set `spring.threads.virtual.enabled=true`. A **virtual thread** is a cheap thread managed by Java. While it waits for a network answer, it gives its real thread back. Tomcat then runs each request in a virtual thread, and so do `@Async` methods. Normal blocking code can handle many thousand waiting requests.

They do not make calculations faster. And they remove a limit that protected you: 200 Tomcat threads could make at most 200 calls to a partner at once, and now there may be 10,000. The database pool still has ten connections. Limit such calls yourself, for example with a `Semaphore` or `@ConcurrencyLimit`, which the lesson on resilience shows. On Java 21 to 23, waiting inside a `synchronized` block also holds the real thread. Java 24 removed this restriction.

### Scheduled jobs

Add `@EnableScheduling`, and mark a method without parameters:

```java
@Component
class ReservationCleaner {
    private final ReservationService reservations;

    ReservationCleaner(ReservationService reservations) {
        this.reservations = reservations;
    }

    @Scheduled(fixedDelayString = "${shop.cleanup-delay:PT1M}")
    void removeExpired() {
        reservations.expireOldOnes();
    }

    @Scheduled(cron = "0 30 4 * * *", zone = "Europe/Berlin")
    void nightlyReport() {
        // every night at 04:30
    }
}
```

| Setting | Meaning |
|---|---|
| `fixedDelay` | wait this long after the end of the last run |
| `fixedRate` | start every so often, measured from start to start |
| `cron` | at certain times: second, minute, hour, day, month, weekday |

Spring's cron has six fields and starts with the seconds, while the cron of Linux has five. Always set the zone, or the job moves when the server has another clock. And avoid times between 02:00 and 03:00 if a missing or doubled hour in spring and autumn matters.

By default a single thread runs all scheduled methods. One slow job delays all others. Raise `spring.task.scheduling.pool.size`. If a method throws, the error is logged and the next run happens as planned.

### Several copies

Three copies of the service run the job three times. If this hurts, take a lock in the database. The library ShedLock does this with one more annotation: `@SchedulerLock(name = "nightlyReport", lockAtMostFor = "15m")`. Only one copy gets the lock. The other way is to run the job outside, for example as a scheduled job of Kubernetes.

Still, write each job so that running it twice does no harm. "Delete everything that has expired" is fine twice. "Add monthly interest" needs a record that it was done for this month. And a job that handles many rows should work in small transactions and remember its position.

> For work that must not be lost, `@Async` is not enough. Write a row into a table in the same transaction and let a job handle it, or send a message to a broker.

### Exercise

`placeOrder` is `@Transactional`, saves an order and calls `invoice.createAsync(orderId)`, which is `@Async` and starts with `orders.findById(orderId).orElseThrow()`. It fails sometimes with "no such order". Explain and correct it.

### Solution

The new thread has its own transaction. If it runs before the caller commits, the order is not visible yet. On a slow machine it often works, which hides the fault. Publish an event in `placeOrder`, and start the invoice in a listener with `@TransactionalEventListener` and `@Async`. The listener runs only after the commit. If an invoice must never be lost, also store its state in the order, so that a job can find orders without one.

### Key points

- `@Async` needs a call from another bean. Transaction, security context and exceptions do not cross over.
- Limit the pool and its queue, because the default queue is endless.
- Virtual threads make waiting cheap, not calculations or database connections.
- Spring's cron starts with seconds. Set the zone.
- With several copies, lock the job and make it safe to repeat.

### Questions

Question: What must you know about exceptions in @Async methods?
Answer: The caller has already moved on, so it cannot catch them. For a void method they go to the AsyncUncaughtExceptionHandler, which logs by default. If the caller needs the result or the error, return a CompletableFuture and handle it there.

Question: What is the difference between fixedRate and fixedDelay?
Answer: fixedRate counts from start to start, so runs follow a steady beat. fixedDelay counts from the end of one run to the start of the next, so there is always a pause. For jobs with unknown length, fixedDelay is the calmer choice.

Question: A nightly job sends every mail three times since you scaled the service. Why, and what do you do?
Answer: Each instance has its own scheduler, so three copies run the job. Take a shared lock, for example with ShedLock in the database, or move the job to a scheduler outside. In addition, mark each mail as sent, so that a repeated run does not send it again.

Question: Do virtual threads replace WebFlux and thread pools?
Answer: They remove most reasons for reactive code when the goal is only to handle many waiting requests, because blocking code scales too. Pools for them make no sense, but you still need limits for scarce things such as connections and partner services. For calculations, a fixed pool of real threads stays right.

## Kafka: sending and receiving messages
When an order is placed, the warehouse, the invoice service and the statistics need to know. If the order service calls each of them, it is slow, and it fails when one is down. With a **message broker** it writes one message, and each interested service reads it when it can.

**Kafka** stores messages in **topics**. A topic is a log: messages are added at the end and stay for a set time, also after somebody has read them. Each topic is split into **partitions**, so that several machines can share the work. Order is guaranteed only inside one partition. Messages with the same **key** always go to the same partition. So use the order id as the key, and all events of one order stay in order.

Readers belong to a **consumer group**. Each partition is read by exactly one member of the group. With 6 partitions, up to 6 members work in parallel, and a seventh has nothing to do. Two different groups each get all messages. The **offset** is the position up to which a group has read.

### Setup

Add `spring-boot-starter-kafka`.

```yaml
ser: org.springframework.kafka.support.serializer
spring:
  kafka:
    bootstrap-servers: localhost:9092
    producer:
      value-serializer: ${ser}.JacksonJsonSerializer
    consumer:
      group-id: invoice
      auto-offset-reset: earliest
      value-deserializer: ${ser}.ErrorHandlingDeserializer
      properties:
        spring.deserializer.value.delegate.class: ${ser}.JacksonJsonDeserializer
        spring.json.value.default.type: com.example.invoice.OrderPlaced
        spring.json.use.type.headers: false
```

The key `ser` is only a short name of our own for the long package. A **serializer** turns an object into bytes. In Boot 3 the two JSON classes are named `JsonSerializer` and `JsonDeserializer`. The `ErrorHandlingDeserializer` around the real one is important, and the next lesson explains why. The last two lines say which class the reader wants, whatever class name the sender used. Each service has its own class for the message and needs only the fields that it uses.

`auto-offset-reset: earliest` counts only for a group that has no stored position: it starts at the oldest message. The default `latest` starts with new ones only.

### Sending

```java
record OrderPlaced(long orderId, String email, long totalCents) {}

@Component
class OrderEvents {
    private final KafkaTemplate<String, OrderPlaced> kafka;

    OrderEvents(KafkaTemplate<String, OrderPlaced> kafka) {
        this.kafka = kafka;
    }

    void placed(OrderPlaced event) {
        String key = String.valueOf(event.orderId());
        kafka.send("orders", key, event).whenComplete((result, error) -> {
            if (error != null) {
                log.error("order {} was not sent", event.orderId(), error);
            }
        });
    }
}
```

`send` returns a future at once, and the client sends in groups in the background. If you ignore the future, you never learn about a failure. Create topics on purpose, with a chosen number of partitions, and not by accident at the first message:

```java
@Bean
NewTopic orders() {
    return TopicBuilder.name("orders").partitions(6).replicas(3).build();
}
```

You can add partitions later, but then keys move to other partitions, and the order of old and new messages with one key is no longer sure. Start with some reserve.

### Receiving

```java
@Component
class InvoiceListener {
    private final InvoiceService invoices;

    InvoiceListener(InvoiceService invoices) {
        this.invoices = invoices;
    }

    @KafkaListener(topics = "orders", concurrency = "3")
    void on(OrderPlaced event) {
        invoices.createFor(event.orderId(), event.totalCents());
    }
}
```

`concurrency = "3"` starts three consumers in this process. Each gets some of the partitions. More consumers than partitions is a waste.

Spring stores the offset after your method has handled the messages of one fetch. If the process dies in between, the messages come again to the next member of the group. This is **at least once** delivery: nothing is lost, but something may come twice. Your method must cope with that, which is the main topic of the next lesson.

A consumer must ask for new messages regularly. If your method needs longer for one fetch than `max.poll.interval.ms`, five minutes by default, Kafka believes that it is dead and gives its partitions to others. This is a **rebalance**, and the same messages are handled again. Fetch fewer with `spring.kafka.consumer.max-poll-records`, or make the work faster.

### Watching

The most important number is the **lag**: how many messages wait behind the offset of a group. A lag that grows all day means that the consumers are too slow. Then add partitions and consumers, or handle messages in groups with a `List<OrderPlaced>` parameter and `batch = "true"`.

### Kafka, a queue, or a direct call?

Use a direct HTTP call when you need the answer now. Use a classic broker such as RabbitMQ for tasks that one worker should do once, with flexible routing. Use Kafka for streams of events that several groups read, or read again later. For a service that only needs work in the background, a table with a job is often enough.

> Treat the format of a message like a public API. Other teams read it, and old messages stay in the topic. Add optional fields, and never rename or remove one that somebody uses.

### Exercise

A topic has 4 partitions. The invoice group has 6 consumers, and events are sent without a key. Two events of the same order, "placed" and "cancelled", are sometimes handled in the wrong order. Name two problems and correct them.

### Solution

Without a key, the two events can be in different partitions, which different consumers read at their own speed. Send the order id as the key, and both land in one partition, in order. Second, with 4 partitions only 4 of 6 consumers get work. Reduce to 4, or raise the number of partitions. If you raise it, do it at a quiet time, because keys then change their partition.

### Key points

- Order holds inside a partition only, and the key decides the partition.
- One partition is read by one consumer of a group. Different groups each get everything.
- Delivery is at least once, so messages can come twice.
- Look at the result of `send`, or you lose messages silently.
- Watch the lag of each group.

### Questions

Question: How does Kafka guarantee the order of messages?
Answer: Only inside one partition. Messages with the same key go to the same partition, and one consumer of the group reads it in order. So I use the id of the thing whose events must stay in order as the key.

Question: You add more consumers, but the lag does not shrink. Why?
Answer: A partition is read by only one member of the group. If there are already as many consumers as partitions, new ones stay idle. More partitions are needed, or faster handling, for example batches or fewer slow calls per message.

Question: What does at least once delivery mean for your code?
Answer: After a crash or a rebalance, messages that were handled but whose offset was not stored come again. The handler must therefore be idempotent, for example by storing the event id with a unique index in the same transaction as the result.

Question: When would you not use Kafka?
Answer: When the caller needs an immediate answer, a direct call is right. For simple background tasks of one service, a job table is easier to run. Kafka pays off when many events flow and several independent readers need them, now or later.

## Kafka: failures, duplicates and the outbox
A listener works well until the first bad message, the first database pause and the first restart in the wrong second. This lesson covers the three problems that every real consumer has.

### Problem 1: a message that cannot be handled

By default, if your listener throws, Spring calls it again for the same message, nine more times without a pause. Then it logs the error and moves on. The message is lost for you. Better: wait longer between attempts, and put a message that never works into a **dead letter topic**, where somebody can look at it.

```java
@Bean
DefaultErrorHandler errorHandler(KafkaTemplate<?, ?> kafka) {
    var toDeadLetters = new DeadLetterPublishingRecoverer(kafka);
    var pause = new ExponentialBackOff(500, 2.0);
    pause.setMaxElapsedTime(30_000);
    var handler = new DefaultErrorHandler(toDeadLetters, pause);
    handler.addNotRetryableExceptions(InvalidMessageException.class);
    return handler;
}
```

Boot finds this bean and uses it for all listeners. Repeat only what can become better: a timeout or a lock conflict. A message without an order id stays broken, so send it away at once.

While a message is repeated, all messages behind it in this partition wait. If one broken partner blocks everything, use `@RetryableTopic` on the listener. It moves failed messages through extra topics with growing delays, so the others go on. But then the order inside the partition is lost for these messages.

A worse case is a message that is not even valid JSON. The error happens before your method, inside the client, and the consumer would read the same bytes again forever. Such a message is called a **poison pill**. The `ErrorHandlingDeserializer` from the last lesson catches the error and hands it to the error handler like any other.

A dead letter topic that nobody watches is a slow way to delete data. Set an alert on it, and have a tool to send messages back after the bug is fixed.

### Problem 2: the same message twice

The listener creates the invoice, and the process dies before the offset is stored. After the restart, the message comes again. The remedy is an **idempotent consumer**: handling a message twice has the same result as once.

```java
@Transactional
public void createFor(UUID eventId, long orderId, long totalCents) {
    int isNew = jdbc.sql("""
            insert into handled_event (id) values (:id)
            on conflict do nothing
            """)
        .param("id", eventId)
        .update();
    if (isNew == 0) {
        return;
    }
    invoices.save(new Invoice(orderId, totalCents));
}
```

The marker and the invoice are in one transaction. Either both are stored or none. The sender must put a unique id into each event. Sometimes the business gives you the same for free: a unique index on `invoice.order_id` also stops a second invoice, and `set status = 'PAID'` has the same effect twice.

What about "exactly once"? Kafka has transactions that make reading, handling and writing one step, but only inside Kafka. As soon as your database or a mail server is part of it, you need idempotent consumers.

### Problem 3: the database says yes, Kafka says no

```java
@Transactional
public void place(NewOrder input) {
    orders.save(order);
    kafka.send("orders", key, event);
}
```

There are two systems and no common transaction. If the message is sent and the commit fails, others hear about an order that does not exist. If you send after the commit and the process dies in between, nobody ever hears about a real order. This is the **dual write** problem. Changing the order of the two lines only changes which mistake you get.

The solution is the **outbox**. Write the message into a table in the same transaction. A separate step reads the table and sends.

```sql
create table outbox (
    id integer primary key,
    msg_key text not null,
    payload text not null,
    sent_at text
);
insert into outbox (msg_key, payload) values
    ('17', '{"orderId":17}'), ('18', '{"orderId":18}'), ('17', '{"cancel":17}');

-- the sender takes the oldest unsent rows
select id, msg_key from outbox where sent_at is null order by id limit 2;

-- after Kafka confirmed them
update outbox set sent_at = '2026-05-10T10:00:00Z' where id in (1, 2);
select count(*) as waiting from outbox where sent_at is null;
```

Output:
```text
id | msg_key
1 | 17
2 | 18
waiting
1
```

In Spring, the sender is a `@Scheduled` method that runs every second or so, sends the rows in order, waits for the futures and marks the rows. With several copies, only one may send, or the order suffers. If it dies after sending and before marking, the rows are sent again. So the outbox gives at least once, and the idempotent consumer on the other side does the rest. The two patterns belong together.

A tool such as Debezium can read the log of the database and publish the outbox rows without a job. That is faster and needs one more system to run.

### A checklist for a listener

1. Can the same message come twice without harm?
2. Which errors are worth a repeat, and with which pauses?
3. Where do hopeless messages go, and who is told?
4. How long may one message take?
5. What happens if messages arrive late or in another order? A version or time in the event lets you ignore old ones.

> Log the topic, the partition, the offset and the key with each failure. With these four values you can find the exact message later.

### Exercise

A listener sends a mail for each `OrderPlaced`. A mail cannot be rolled back. How do you keep duplicates as rare as possible, and which small risk stays?

### Solution

Store the event id with a unique index first and commit, with the state `SENDING`. Then send the mail, and set the state to `SENT`. If the message comes again and the state is `SENT`, do nothing. The gap is a crash between sending and `SENT`. For rows that stay in `SENDING`, you must choose: send again and risk a second mail, or not and risk none. Two receipts are better than none, so send again. If the mail service accepts an idempotency key, pass the event id, and the gap is closed.

### Key points

- Retry with growing pauses, then a dead letter topic with an alert.
- Do not repeat errors that cannot heal.
- Write the event id and the result in one transaction to make a consumer idempotent.
- Database plus broker is a dual write. The outbox table solves it.
- Outbox gives at least once, so the reader must still handle duplicates.

### Questions

Question: What is the outbox pattern and which problem does it solve?
Answer: A service must change its database and send a message, but there is no common transaction. With the outbox it writes the message into a table in the same transaction as the change. A separate process sends the rows to the broker and marks them. So a message is sent if and only if the change was committed.

Question: How do you make a Kafka consumer idempotent?
Answer: Each event carries a unique id. The consumer inserts it into a table with a unique index in the same transaction as its result. If the insert finds the id already there, it skips the event. A natural unique key, such as one invoice per order, can do the same.

Question: What is a poison pill message?
Answer: A message that can never be handled, for example because it is not valid JSON. Without care the consumer reads it again and again and blocks the partition. The ErrorHandlingDeserializer and an error handler with a dead letter topic move it aside.

Question: Does Kafka's exactly once feature remove the need for all this?
Answer: Only when a process reads from Kafka and writes to Kafka. A database, a mail or an HTTP call is not part of that transaction. For those, at least once delivery with idempotent handling is the practical way.

## Calling other services over HTTP
Your order service needs an exchange rate from a partner. In a test it answers in 20 milliseconds. One day it answers in 30 seconds, or not at all. Most of the work with remote calls is about that day.

### RestClient

`RestClient` is the current client for blocking calls. Add `spring-boot-starter-restclient` in Boot 4; in Boot 3 it is part of the web starter. `RestTemplate` is its predecessor. It still works, but new code should not use it. `WebClient` is the reactive one.

```java
@Configuration
class RateClientConfig {
    @Bean
    RestClient rateRestClient(RestClient.Builder builder, RateSettings settings) {
        HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(1))
            .build();
        var requests = new JdkClientHttpRequestFactory(http);
        requests.setReadTimeout(Duration.ofSeconds(2));
        return builder
            .baseUrl(settings.baseUrl())
            .requestFactory(requests)
            .build();
    }
}
```

Inject the `RestClient.Builder` of Boot, and do not call `RestClient.create()`. The builder has the JSON settings, metrics and tracing of your application.

The two timeouts are the most important lines. Without a read timeout, a silent partner holds your thread for minutes. After some time, all threads wait, and your whole service is down although only one partner is. The **connect timeout** limits the opening of the connection, and one second is plenty. The **read timeout** limits the wait for the answer. Choose it from the real times of the partner, a bit above its slow cases.

### A call

```java
@Component
class RateGateway {
    private final RestClient client;

    RateGateway(RestClient rateRestClient) {
        this.client = rateRestClient;
    }

    BigDecimal rate(String currency) {
        RateAnswer answer = client.get()
            .uri("/rates/{currency}", currency)
            .retrieve()
            .onStatus(status -> status.value() == 404, (request, response) -> {
                throw new UnknownCurrencyException(currency);
            })
            .body(RateAnswer.class);
        return answer.rate();
    }

    record RateAnswer(String currency, BigDecimal rate) {}
}
```

- `{currency}` is filled in and encoded safely. Never join input into an address by hand.
- `retrieve()` with `body` throws `HttpClientErrorException` for 4xx and `HttpServerErrorException` for 5xx. `onStatus` lets you make something meaningful of it.
- A timeout or a broken connection gives `ResourceAccessException`.
- The record `RateAnswer` stays inside this class. The rest of the program sees only `BigDecimal`. When the partner changes its format, one class changes.

### An interface instead of code

For a partner with many endpoints, describe them as an interface. Spring makes the implementation, as with repositories.

```java
@HttpExchange("/rates")
interface RateApi {
    @GetExchange("/{currency}")
    RateAnswer one(@PathVariable String currency);

    @PostExchange
    void publish(@RequestBody NewRate rate);
}

@Bean
RateApi rateApi(RestClient rateRestClient) {
    var adapter = RestClientAdapter.create(rateRestClient);
    return HttpServiceProxyFactory.builderFor(adapter).build()
        .createClient(RateApi.class);
}
```

Spring Framework 7 can also register such interfaces for you with `@ImportHttpServices`, so the bean method is not needed. The interface is easy to replace by a fake in a unit test.

### Signing in to the partner

Set a fixed key as a default header in the builder: `.defaultHeader("X-Api-Key", settings.key())`. For OAuth with client credentials, an interceptor from Spring Security, `OAuth2ClientHttpRequestInterceptor`, fetches and renews the token. A `ClientHttpRequestInterceptor` of your own can log each call with time and status. Do not log bodies and keys.

### Several calls at once

A page needs price, stock and reviews from three services, each 200 milliseconds. One after another costs 600. They are independent, so start them together:

```java
CompletableFuture<Price> price =
    CompletableFuture.supplyAsync(() -> prices.get(id), pool);
CompletableFuture<Integer> left =
    CompletableFuture.supplyAsync(() -> stock.left(id), pool);
ProductPage page = new ProductPage(price.join(), left.join());
```

Pass your own executor. Without it, the common pool of Java is used, which has only as many threads as the machine has processors. An executor with virtual threads fits well here.

### What belongs around a call

A remote call is never "just a method". Ask each time: What is the timeout? What does my user see when it fails? May it be repeated? Is it inside a transaction? The last one must be no. The next lesson answers the third.

> Test the client against a fake server that answers slowly, with 500, with broken JSON and with an unknown field. Real partners do all four.

### Exercise

`OrderController` calls `RateGateway`, which uses `RestClient.create("https://rates.example.com")` without timeouts. The partner hangs. Tomcat has 200 threads, and 50 orders arrive per second. What happens, and after how long? What changes with a read timeout of one second?

### Solution

Each order holds a thread. After 200 / 50 = 4 seconds all threads wait, and also requests that need no rate, such as the product list, get no answer. The health check fails too, so the platform may restart the service, which helps nothing. With a timeout of one second, about 50 threads wait at any time. Orders get an error or an older rate after a second, and everything else works.

### Key points

- Always set a connect and a read timeout.
- Build clients from Boot's `RestClient.Builder` to keep JSON settings, metrics and traces.
- Translate the partner's data and errors in one class.
- Start independent calls together with your own executor.
- No remote call inside a transaction.

### Questions

Question: What happens to a service without timeouts when one partner hangs?
Answer: Every request that needs the partner keeps its thread. Soon all threads wait, and the service answers nothing, even for functions that do not need the partner. Timeouts free the threads, and a circuit breaker stops the useless waiting.

Question: RestTemplate, RestClient or WebClient: which one do you use?
Answer: RestClient for normal blocking services, because it is current and easy to read. WebClient when the application is reactive or streams data. RestTemplate only in existing code, since it gets no new features.

Question: Why should you hide a partner's response class from your services?
Answer: Its format belongs to the partner and will change. If one gateway class translates it into your own types, only this class changes. Services can also be tested with a simple fake of the gateway.

Question: How do you reduce the time of a page that needs three independent calls?
Answer: Run them at the same time, for example with CompletableFuture on an executor of my own or with virtual threads, and join the results. The page then takes as long as the slowest call. I also decide which parts are optional and may be missing after a timeout.

## Retries, circuit breakers and limits
Things fail in different ways. A short network hiccup is gone after a moment, so trying again helps. A partner that is down for an hour is not helped by a hundred more calls. **Resilience** means that your service keeps working in a reduced form when others fail.

### Retry with care

Spring Framework 7 has annotations for this. Switch them on with `@EnableResilientMethods` on a configuration class.

```java
@Retryable(
    includes = {ResourceAccessException.class, HttpServerErrorException.class},
    maxRetries = 2, delay = 200, multiplier = 2, jitter = 50)
BigDecimal rate(String currency) {
    return api.one(currency).rate();
}
```

This tries up to three times: once, after about 200 milliseconds and after about 400 more. In Boot 3, the library Spring Retry has a similar `@Retryable` with other attribute names. The words mean:

- **Backoff**: the pause grows with each attempt, so that a weak partner gets time.
- **Jitter**: a random part in the pause. Without it, thousands of clients that failed together come back together.

Three questions before you add a retry:

1. **Can the error heal?** 503 and timeouts can. 400 and 404 will be the same next time.
2. **Is the call safe to repeat?** After a timeout you do not know whether the partner did the work. GET is safe. A payment needs an idempotency key.
3. **Who else retries?** If three services in a row each try three times, one click makes 27 calls at the end of the chain. Retry in one place.

### The circuit breaker

When a partner is down, each call still costs the full timeout. A **circuit breaker** counts failures. After too many it opens: calls fail at once, without touching the partner. After a while it lets one try through. If that works, it closes again.

```java
import java.util.function.LongSupplier;
import java.util.function.Supplier;

public class Main {
    static class CircuitBreaker {
        private final int limit;
        private final long openMs;
        private final LongSupplier clock;
        private int failures = 0;
        private long openedAt = -1;

        CircuitBreaker(int limit, long openMs, LongSupplier clock) {
            this.limit = limit;
            this.openMs = openMs;
            this.clock = clock;
        }

        synchronized String call(Supplier<String> partner, String fallback) {
            boolean open = failures >= limit;
            if (open && clock.getAsLong() - openedAt < openMs) {
                return fallback + " (not called)";
            }
            try {
                String answer = partner.get();
                failures = 0;
                return answer;
            } catch (RuntimeException e) {
                failures++;
                openedAt = clock.getAsLong();
                return fallback + " (failed)";
            }
        }
    }

    public static void main(String[] args) {
        long[] now = {0};
        var breaker = new CircuitBreaker(2, 1_000, () -> now[0]);
        for (long time : new long[] {0, 100, 200, 900, 1_100, 1_200}) {
            now[0] = time;
            String result = breaker.call(() -> {
                if (time < 1_000) {
                    throw new IllegalStateException("partner is down");
                }
                return "fresh rate";
            }, "old rate");
            System.out.println(time + " " + result);
        }
    }
}
```

Output:
```text
0 old rate (failed)
100 old rate (failed)
200 old rate (not called)
900 old rate (not called)
1100 fresh rate
1200 fresh rate
```

The three states have names: **closed** is normal, **open** refuses, and **half-open** is the test call after the pause. This small version blocks other threads during a call, so do not use it in production. The library **Resilience4j** has a complete one with an annotation: `@CircuitBreaker(name = "rates", fallbackMethod = "lastKnownRate")`. It looks at the share of failures in the last calls, and it can count slow calls as failures.

### Limits

A **bulkhead** keeps one slow partner from taking everything, like the walls inside a ship. Allow, for example, at most ten calls to it at the same time:

```java
@ConcurrencyLimit(10)
ShippingQuote quote(Parcel parcel) {
    return shipping.quote(parcel);
}
```

With this annotation, further callers wait for a free place. That is most useful with virtual threads, where no thread pool limits you any more. A **rate limiter** counts calls per second and protects a partner that allows only a certain number, or your own API from a greedy client. The answer there is 429.

### The fallback

What does the user get when all else fails? Good answers are the last known rate with a note about its age, a page without the recommendations, or "your order is accepted, we will confirm by mail". A bad one is a wrong value without a sign, such as a price of 0. For some things there is no honest fallback. Then give a clear error quickly.

### Putting it together

From outside to inside: circuit breaker, retry, limit, timeout, call. Then the timeout belongs to each attempt, and the breaker sees the final result. Check the total: three attempts of two seconds and the pauses are almost seven seconds. If your own caller gives up after five, the last attempt is wasted.

> Watch the breaker in your monitoring. An open breaker is an incident with a polite face: users see fallbacks, and nobody complains until much later.

### Exercise

Your service calls a payment provider with a read timeout of 3 seconds and `maxRetries = 3`, for every exception. Customers report double charges. Explain how they happen and list the changes.

### Solution

The provider sometimes needs 4 seconds. The client gives up after 3, but the provider finishes the charge. The retry charges again. Changes: send an idempotency key that is the same for all attempts of one payment, so the provider does the work once. Retry only timeouts and 5xx answers, not "card refused". Raise the timeout above the normal slow case. And if all attempts fail, store the payment as "unknown" and ask the provider for its state later, because no answer does not mean no charge.

### Key points

- Retry only errors that can heal and calls that are safe to repeat, with growing pauses and jitter.
- A circuit breaker stops useless waiting and gives the partner time.
- A bulkhead limits how much one partner can take from you.
- A fallback must be honest. No answer is not the same as "not done".
- Add up all attempts and compare with the patience of your caller.

### Questions

Question: What are the states of a circuit breaker?
Answer: Closed means that calls go through and failures are counted. Open means that calls fail at once without reaching the partner. After a pause it is half-open and lets a few test calls through: if they work, it closes, otherwise it opens again.

Question: When is a retry harmful?
Answer: When the error cannot heal, when the call is not idempotent, or when the partner is overloaded, because more calls make it worse. Retries on several levels multiply each other. Backoff, jitter, a small number of attempts and a circuit breaker limit the damage.

Question: What is jitter and why do you need it?
Answer: A random part in the waiting time. If many clients fail at the same moment and all wait exactly one second, they hit the partner together again. Random pauses spread them out.

Question: How do timeout, retry and circuit breaker work together?
Answer: The timeout limits a single attempt. The retry repeats failed attempts a few times with pauses. The circuit breaker is around both, and when the final results are bad, it stops all calls for a while. The total time must stay below what the caller accepts.

## WebFlux and reactive code in short
Spring has a second web framework. **WebFlux** does not give each request a thread. A few threads, about one for each processor, serve everything. They never wait. If data is not there yet, the thread does something else and comes back when it arrives. This style is called **reactive** or non-blocking.

### Mono and Flux

Because nobody waits, a method cannot return the value. It returns a description of how the value will come. `Mono<T>` gives zero or one value, `Flux<T>` gives any number.

```java
@RestController
class QuoteController {
    private final WebClient partner;
    private final QuoteRepository quotes;

    QuoteController(WebClient partner, QuoteRepository quotes) {
        this.partner = partner;
        this.quotes = quotes;
    }

    @GetMapping("/quotes/{id}")
    Mono<QuoteView> one(@PathVariable long id) {
        return quotes.findById(id)
            .zipWhen(quote -> partner.get()
                .uri("/rates/{c}", quote.currency())
                .retrieve()
                .bodyToMono(Rate.class)
                .timeout(Duration.ofSeconds(2)))
            .map(pair -> QuoteView.of(pair.getT1(), pair.getT2()))
            .switchIfEmpty(Mono.error(new NotFoundException("quote " + id)));
    }

    @GetMapping(path = "/ticks", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    Flux<Long> ticks() {
        return Flux.interval(Duration.ofSeconds(1));
    }
}
```

Nothing runs when these lines are executed. They build a plan. The work starts when somebody **subscribes**, and WebFlux does that when it writes the response. This leads to the classic beginner bug: calling a method that returns a `Mono`, ignoring the result, and wondering why nothing was saved.

| Operator | Meaning |
|---|---|
| `map` | change each value |
| `flatMap` | start another asynchronous step for each value |
| `zip`, `zipWhen` | combine the results of several steps |
| `filter`, `switchIfEmpty` | drop values, or replace nothing |
| `onErrorResume` | another source when it fails |
| `timeout`, `retryWhen` | limits and repeats |

### Backpressure

A `Flux` from a fast source can flood a slow reader. In reactive code the reader says how many items it wants next. This is **backpressure**. Together with streaming, it lets a service pass on millions of rows with little memory.

### The rule that must not be broken

Never block one of the few threads. One call of `Thread.sleep`, JDBC or a blocking HTTP client stops hundreds of requests at once. So everything must be reactive, down to the database driver: R2DBC instead of JDBC, and no JPA. If you must call blocking code, move it aside: `Mono.fromCallable(() -> legacy.load(id)).subscribeOn(Schedulers.boundedElastic())`.

Other things change too. The caller's identity and MDC values do not belong to a thread any more, because a request moves between threads. They travel in the reactive context. Stack traces show the machinery and not your calls. Tests use `StepVerifier`:

```java
StepVerifier.create(service.names())
    .expectNext("Mina", "Ben")
    .verifyComplete();
```

### WebFlux or virtual threads?

The original reason for WebFlux was cost: 5,000 waiting requests need 5,000 threads of the operating system in the classic model. Virtual threads made waiting cheap for normal code. So the balance has moved:

| Point | MVC with virtual threads | WebFlux |
|---|---|---|
| Code | plain, step by step | chains of operators |
| Libraries | JDBC, JPA, everything | only non-blocking ones |
| Debugging | normal stack traces | harder |
| Streams with backpressure | limited | strong |
| Many waiting requests | good | good |

Choose Spring MVC for normal business services. Choose WebFlux when streams of data are the main thing, for example a gateway, live updates to very many clients or long chains of events, and when the team knows the style. Do not add WebFlux only to use `WebClient`; it works inside an MVC application too.

If both starters are on the class path, Boot starts Spring MVC. The controllers look the same in both, so the difference is easy to miss. The return types and the server in the start log (Netty for WebFlux, Tomcat for MVC) tell you.

> Server-sent events, as in `ticks` above, are a simple way to push updates to a browser over HTTP. In Spring MVC you can do the same with `SseEmitter`. For messages in both directions, use WebSockets.

### Exercise

Find the two faults in this WebFlux code.

```java
Mono<Void> cancel(long id) {
    Order order = orders.findById(id).block();
    audit.save(new Audit("cancelled", id));
    return orders.save(order.cancelled()).then();
}
```

### Solution

`block()` waits on a thread that must never wait. WebFlux notices this on its own threads and throws an `IllegalStateException`. And `audit.save(...)` returns a `Mono` that nobody subscribes to, so the audit row is never written. Everything must be one chain:

```java
Mono<Void> cancel(long id) {
    return orders.findById(id)
        .flatMap(order -> orders.save(order.cancelled()))
        .flatMap(saved -> audit.save(new Audit("cancelled", id)))
        .then();
}
```

### Key points

- WebFlux serves all requests with a few threads that never wait.
- `Mono` and `Flux` are plans. Without a subscription nothing happens.
- One blocking call can stop the whole service.
- With virtual threads, normal MVC also handles many waiting requests, so use WebFlux mainly for streams.

### Questions

Question: What is the difference between Spring MVC and WebFlux?
Answer: MVC uses one thread per request, and the code may block. WebFlux uses a small number of event loop threads and non-blocking code with Mono and Flux. MVC works with all libraries, while WebFlux needs reactive drivers all the way down.

Question: What happens if you call a JDBC repository inside a WebFlux handler?
Answer: The call blocks one of the few event loop threads, and all requests that this thread serves wait too. Under load the service almost stops. Either use a reactive driver or move the call to a scheduler for blocking work.

Question: What does "nothing happens until you subscribe" mean?
Answer: A Mono or Flux only describes the steps. They run when a subscriber asks for the result. WebFlux subscribes to what a controller returns, but a Mono that is created and ignored inside a method never runs.

Question: Are there still reasons for WebFlux now that Java has virtual threads?
Answer: Yes, but fewer. Streaming with backpressure, gateways and pushing data to many clients fit it well. If the goal is only to handle many slow requests, MVC with virtual threads gives similar scaling with simpler code.
