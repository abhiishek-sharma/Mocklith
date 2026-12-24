---
title: Running in production
level: advanced
---

## Actuator, metrics, logs and traces
Your service is live, and a user says: "it is slow today". You cannot attach a debugger to production. You need the service to tell you how it is. This ability is called **observability**, and it has three sources: **metrics** (numbers over time), **logs** (what happened in one case) and **traces** (the way of one request through all services).

### Actuator

Add `spring-boot-starter-actuator`. It offers endpoints below `/actuator`. Over HTTP only `health` is open by default. Choose the others by name:

```yaml
management:
  server:
    port: 9001
  endpoints:
    web:
      exposure:
        include: health, info, prometheus, loggers
  endpoint:
    health:
      show-details: when-authorized
```

| Endpoint | Shows |
|---|---|
| `health` | whether the service and its parts work |
| `prometheus`, `metrics` | measurements |
| `loggers` | log levels, which you can also change while running |
| `env`, `configprops` | settings and where they come from |
| `beans`, `conditions`, `mappings` | what Spring has built |
| `threaddump`, `heapdump` | the inside of the JVM |

`env` and `heapdump` can reveal secrets, because the heap contains everything in memory. Never write `include: "*"` on a port that the world can reach. A separate management port, open only inside your network, is a good habit.

### Health

`health` combines small checks: the database answers, Redis answers, the disk has room. Platforms ask two different questions, and you must not mix them:

- **Liveness**, `/actuator/health/liveness`: is this process broken beyond repair? If yes, restart it.
- **Readiness**, `/actuator/health/readiness`: can it take requests now? If no, send none for a while.

In Boot 4 both are there by default. In Boot 3 they appear on Kubernetes, or with `management.endpoint.health.probes.enabled=true`.

Never put the database into liveness. If the database is down for two minutes, all copies would be restarted again and again, and that makes the recovery slower. Your own check is a bean:

```java
@Component
class QueueHealthIndicator implements HealthIndicator {
    private final OutboxRepository outbox;

    QueueHealthIndicator(OutboxRepository outbox) {
        this.outbox = outbox;
    }

    @Override
    public Health health() {
        long waiting = outbox.countUnsent();
        return (waiting < 10_000 ? Health.up() : Health.down())
            .withDetail("waiting", waiting).build();
    }
}
```

### Metrics

Boot uses **Micrometer**, one interface for many monitoring systems. Add the library `micrometer-registry-prometheus`, and Prometheus can collect the numbers. Many exist without any work: time and count of HTTP requests by path and status, memory, garbage collection, the connection pool, caches, Kafka.

Add numbers of your business:

```java
@Component
class OrderMetrics {
    private final Counter placed;
    private final Timer payment;

    OrderMetrics(MeterRegistry registry) {
        placed = Counter.builder("orders.placed").register(registry);
        payment = Timer.builder("payment.time")
            .publishPercentiles(0.5, 0.99).register(registry);
    }

    void placed() {
        placed.increment();
    }

    <T> T timePayment(Supplier<T> call) {
        return payment.record(call);
    }
}
```

A metric can have **tags**, such as `method=card`. Each combination of tags is its own series of numbers in the monitoring system. A tag with the user id makes millions of them and can bring the system down. Tags need a small, fixed set of values.

Look at percentiles and not at the average. If 98 of 100 requests take 20 ms and two take 5 seconds, the average is about 120 ms and looks fine. The 99th percentile says 5 seconds.

For each service, watch four things: how many requests, how many errors, how long they take, and how full the scarce resources are (threads, connections, memory). Set alerts on what users feel, such as the share of errors, and not on processor use.

### Logs that machines can read

One line of JSON for each event can be searched by field. Boot does it with a setting: `logging.structured.format.console=ecs`. Log to the console and let the platform collect the lines. Log ids, never passwords, tokens or whole request bodies.

### Traces

A request goes through four services. Which one is slow? A **trace** has an id that travels with the request in a header. Each step, a **span**, reports its start and its length. With the tracing starter (`spring-boot-starter-opentelemetry` in Boot 4), Boot creates spans for incoming requests and for calls through its client builders, and sends them to a collector. The trace id also appears in your log lines, so from one slow trace you find all its logs in every service.

Recording everything is expensive. The setting `management.tracing.sampling.probability=0.1` keeps every tenth trace, which is also the default. Set 1.0 in development.

> Change a log level without a restart: `curl -X POST localhost:9001/actuator/loggers/com.example.shop -H "Content-Type: application/json" -d '{"configuredLevel":"DEBUG"}'`. Set it back afterwards.

### Exercise

At 14:05 the share of errors rises to 8 percent. Describe how you use metrics, traces and logs, in this order, to find the cause.

### Solution

Metrics narrow it down: which path, which status, since when, only one copy or all, and does a pool or the memory look different? Say that only `POST /orders` gives 500, and the number of waiting threads for connections is high. Then open some failed traces of this path. They show that the span "select product" takes 3 seconds. With the trace id, the logs show the timeout of the pool and the slow statement. Last question: what changed at 14:05? Often it is a deployment, and going back is the quickest help.

### Key points

- Metrics tell that something is wrong, traces tell where, logs tell why.
- Open only the endpoints that you need, and never `env` or `heapdump` to the world.
- Liveness must not depend on the database or on partners.
- Use percentiles. Keep tags to a few fixed values.
- The trace id connects services and log lines.

### Questions

Question: What is the difference between liveness and readiness?
Answer: Liveness says whether the process must be restarted. Readiness says whether it can take traffic at the moment. A lost database may make the service not ready, but it must not make it not alive, because a restart would not help.

Question: Why is a user id a bad tag for a metric?
Answer: Each different tag value creates a separate time series. With a million users the monitoring system must store a million series, which costs much and can stop it. High variety belongs in logs and traces, not in metrics.

Question: Why look at the 99th percentile and not the average?
Answer: The average hides rare but bad cases. The 99th percentile shows the time that one request in a hundred exceeds. A page often makes many calls, so a large part of users meet these slow cases.

Question: What are the risks of Actuator endpoints?
Answer: Some reveal much: env shows settings, heapdump contains all memory including secrets, and loggers can be changed. Expose only what you need, on an internal port or behind authentication.

## Microservices: when they help and what they cost
A **monolith** is one application that is built and deployed as a whole. **Microservices** are many small applications, each with its own data, its own team and its own deployment. Interviews often ask about them, and good answers start with the price.

### What you gain and what you pay

| Point | Monolith | Microservices |
|---|---|---|
| Call between parts | a method call, always arrives | a network call, can fail |
| Change of data in two parts | one transaction | several steps, with repair |
| Deploy | everything together | each alone |
| Scale | everything together | each part as needed |
| Find a fault | one log, one debugger | traces over many services |
| Teams | must agree on releases | work independently |

The main reason to split is people. If eight teams wait for each other to release one application, independent services help. If five developers build a shop, they get all costs and no gain. A **modular monolith** is a better start: one application with clear parts, where each part has its own package and tables, and others use only its public interface. The library Spring Modulith can check these borders in a test. If a part must become a service later, the cut already exists.

### Where to cut

Cut by business ability, such as orders, stock, billing. Do not cut by technical layer: a "database service" that everyone calls couples everything. A good sign is that a typical change touches one service. If every feature needs releases of three services in a fixed order, you have a **distributed monolith**, with the disadvantages of both.

Each service owns its data. No other service reads its tables. Otherwise nobody can change a column without asking all. This means that data is copied: the invoice service keeps the address that it needs, and learns about changes by events.

### A business step over several services

Placing an order takes stock, charges money and books a parcel. There is no common transaction. A **saga** is a chain of local transactions. If one step fails, earlier steps are undone by a **compensation**, a new action such as "give the stock back". There are two forms:

- **Choreography**: each service reacts to events of the others. Easy to start, but with many steps nobody sees the whole.
- **Orchestration**: one service leads, sends commands and stores the state. More code in one place, but clear.

In between, the data is not consistent for some seconds. The user interface must show this honestly: "your order is being checked".

### What a set of services needs

- **Gateway**: one entrance that knows the routes, checks tokens and limits requests. Spring Cloud Gateway is one.
- **Finding each other**: in Kubernetes the name of the service is enough. Elsewhere a registry such as Eureka lists the running copies.
- **Shared settings**: from the platform, or from a config server.
- **Resilience**: timeouts, limits and breakers at every call.
- **Observability**: traces, or you will not find any fault.
- **Contracts**: a change must not break callers.

For the last point, the caller writes down which requests and answers it needs. The build of the called service checks them. These are **contract tests**, and tools such as Spring Cloud Contract and Pact do it. They replace most of the slow tests in which all services run together.

### Synchronous or by event?

If service A calls B, B calls C, and each is up 99.9 percent of the time, the chain is up about 99.7 percent. Chains of direct calls make you fragile and slow. Ask for each call: do I need the answer now? "Is it in stock?" at the checkout: yes. "Tell billing about it": no, send an event.

```text
client -> gateway -> order service --(event: OrderPlaced)--> Kafka
                         |                                     |
                  stock service (call)          billing, shipping, statistics
```

### Moving out of a monolith

Do not rewrite everything. Put a gateway in front and take out one part at a time, one with a clear border and a real reason. Send its paths to the new service, and leave the rest. This is known as the **strangler** pattern. Moving the data is the hard part: first separate the tables inside the monolith, and only then the process.

> Shared libraries between services are a quiet coupling. Share technical things such as logging setup. Do not share a library with your business classes, or all services must upgrade together.

### Exercise

A team of six has a monolith that is slow on one page: a report that runs heavy queries. Someone proposes to split the application into twelve services. What do you answer?

### Solution

The problem is one slow query and not the shape of the system. Splitting would move the query to another place and add network calls. First look at the query plan, add an index or prepare the numbers at night, and run reports on a read replica. If reports still disturb the shop, take out this one part, because it has a real reason: another kind of load. Six people cannot run twelve services well, and they gain nothing from independent releases.

### Key points

- Microservices solve problems of teams and scaling, and cost network, data and operating effort.
- Start with a modular monolith and clear borders.
- Each service owns its data. Others get it by API or event.
- A saga replaces a common transaction with steps and compensations.
- Prefer events where nobody waits for the answer.

### Questions

Question: When would you choose microservices over a monolith?
Answer: When several teams must release independently, or when parts have very different needs for scaling or safety. The company must also be able to run them, with automatic deployment, monitoring and tracing. For a small team a modular monolith is faster and safer.

Question: How do you keep data consistent across services?
Answer: Not with one transaction. Each service commits locally and publishes events, reliably with an outbox. A saga defines the steps and a compensation for each. The data becomes consistent after a short time, and consumers must handle repeated events.

Question: What is a distributed monolith?
Answer: Services that are separate processes but must be changed and deployed together, for example because they share tables or call each other in long chains. You pay for the network and get no independence. The cure is better borders and owned data.

Question: Why should two services not share a database?
Answer: The tables become a hidden interface. Nobody can change a column or an index safely, one service can lock or slow the other, and rules in the code can be bypassed. Each service should own its tables and offer an API or events.

## Packaging, container images and native images
`./mvnw package` creates one file, for example `shop-1.4.0.jar`. It is an **executable jar**: it holds your classes, all libraries as jars inside, and a small loader that starts them. `java -jar shop-1.4.0.jar` is all you need.

```text
shop-1.4.0.jar
  BOOT-INF/classes/     your code and settings
  BOOT-INF/lib/         100 or more library jars
  org/springframework/boot/loader/   the loader
```

The older way, a WAR file inside a server that is already installed, still exists for companies that run such servers. For new services there is no reason for it.

### A good container image

Images are built in layers. A layer that did not change is not sent again. Your code changes in each build, and the libraries rarely. If both are in one layer, each deployment moves 80 MB. Boot can take the jar apart into layers:

```dockerfile
FROM eclipse-temurin:21-jre AS builder
WORKDIR /work
COPY target/*.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination out

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd --system shop
COPY --from=builder /work/out/dependencies/ ./
COPY --from=builder /work/out/spring-boot-loader/ ./
COPY --from=builder /work/out/snapshot-dependencies/ ./
COPY --from=builder /work/out/application/ ./
USER shop
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]
```

- The first stage only takes the jar apart. It is not part of the final image.
- The order of the `COPY` lines goes from rarely changed to often changed.
- The `jre` image has no compiler, so it is smaller and offers less to an attacker.
- `USER shop` means that the process does not run as root.
- `ENTRYPOINT` with square brackets starts Java directly. Then it receives the stop signal of the platform. With a shell in between, it may not, and it is killed in the middle of requests.

Without a Dockerfile, `./mvnw spring-boot:build-image` makes an image with **buildpacks**, a tool that chooses the base image and settings for you. It is a good default, if your build machine can run containers.

### Memory in a container

The JVM sees the limit of the container. By default it takes only a quarter of it for the heap, so in a container with 1 GB you use 256 MB. `MaxRAMPercentage=75` raises that. The rest is needed for class data, thread stacks and buffers. If the process uses more than the limit, the platform kills it without a Java error. You see exit code 137 and no stack trace. An `OutOfMemoryError` in the log, in contrast, means that the heap itself is full.

### Starting faster

A normal start takes one to several seconds, mostly for loading classes and creating beans. There are three steps to improve it.

1. **Fewer beans.** Remove starters that you do not use. `spring.main.lazy-initialization=true` creates beans only when needed. Use it in development only, because it hides wiring errors until the first request.
2. **Class data sharing.** The JVM can store prepared class data in a file and read it at the next start. Newer Java versions extend this to an **AOT cache**. It works with an extracted jar, keeps all features of Java and often cuts the start time clearly.
3. **Native image.** The most radical step.

### Native images

**GraalVM** can compile the whole application ahead of time into a program for one operating system. It starts in a fraction of a second and needs much less memory, because there is no JVM that loads classes and compiles.

```bash
./mvnw -Pnative native:compile
./target/shop
```

The price is a closed world. The compiler must know at build time every class that will be used. Java programs often look up classes by name at run time, with reflection, proxies and resources. Spring helps: during the build it runs its **AOT processing**, decides which beans exist, writes plain Java code for them and lists what reflection needs. It follows that:

- Conditions and profiles that change beans are decided at build time, not at the start.
- A library that uses reflection without telling anyone fails at run time. You can add hints with `RuntimeHintsRegistrar`.
- The build takes minutes and several gigabytes of memory.
- The highest speed after a long run can be lower than with the JVM, which optimizes while it runs.

Native images fit functions that start for each event, command line tools, and services that go from zero to many copies in seconds. A service that runs for weeks gains little.

> Run your tests also against the native program, `./mvnw -PnativeTest test`. A test on the JVM cannot find a missing hint.

### Exercise

A container has a limit of 512 MB. The service dies every few hours with exit code 137, and the Java log shows no error. `MaxRAMPercentage` is 95. Explain and correct.

### Solution

The heap may grow to about 486 MB. Class data, stacks, compiled code and network buffers need perhaps 150 MB more, so the process goes above 512 MB, and the kernel kills it. Java cannot log anything, since it is stopped from outside. Set 60 to 75 percent, or raise the limit. Then measure the memory outside the heap with the JVM metrics. If the heap alone is too small, you will see an `OutOfMemoryError`, which is a different problem.

### Key points

- One executable jar contains code, libraries and a loader.
- Build images in layers, without root, and start Java directly.
- Give the heap about 75 percent of the container, not all.
- Exit code 137 is a kill from outside, `OutOfMemoryError` is a full heap.
- Native images start very fast, but the set of classes and beans is fixed at build time.

### Questions

Question: Why do you split the Boot jar into layers in an image?
Answer: Libraries change rarely and your code changes in each build. In separate layers, only the small layer with your classes is built and transferred again. Builds and deployments become faster and storage smaller.

Question: What are the limits of a GraalVM native image with Spring?
Answer: All reachable classes, reflection and proxies must be known at build time, so dynamic features need hints, and conditions on beans are fixed during the build. Builds are slow and need much memory, and peak speed can be lower than on the JVM.

Question: A container is killed with exit code 137. What does it mean?
Answer: The process got a kill signal, usually because it used more memory than the container allows. For Java, the heap plus the memory outside the heap was too large. Lower the heap percentage or raise the limit, and check memory outside the heap.

Question: How can you speed up the start of a Boot application without a native image?
Answer: Remove unused starters, reduce work in runners and PostConstruct methods, and use class data sharing or the AOT cache with an extracted jar. Give the container enough processor time at the start, because class loading and compilation need it.

## Deploying and tuning a service
A deployment should be boring: users notice nothing, and going back takes a minute. This needs cooperation between your service and the platform.

### On Kubernetes

Kubernetes runs containers in **pods** and replaces them one by one.

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 3
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      terminationGracePeriodSeconds: 45
      containers:
        - name: shop
          image: registry.example.com/shop:1.4.0
          ports:
            - containerPort: 8080
          env:
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef: { name: shop-db, key: password }
          startupProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
            periodSeconds: 3
            failureThreshold: 30
          livenessProbe:
            httpGet: { path: /actuator/health/liveness, port: 8080 }
          readinessProbe:
            httpGet: { path: /actuator/health/readiness, port: 8080 }
          resources:
            requests: { cpu: 500m, memory: 768Mi }
            limits: { memory: 768Mi }
```

- The **startup probe** gives the application up to 90 seconds. The other probes wait until it succeeds. Without it, a slow start looks like a dead process.
- A pod gets traffic only when the readiness probe says yes. So a version that cannot start never replaces the old one.
- Use an exact image version, never `latest`, or you do not know what is running.
- With a strict processor limit, Java starts slowly, because the start needs much computing. Many teams set a request and leave the limit out.

If the management port is separate, the probes should still tell you whether the main port works. The setting `management.endpoint.health.probes.add-additional-paths=true` offers them on the main port as `/livez` and `/readyz`.

### Stopping without errors

When a pod stops, Java gets a signal. Boot then takes no new requests, waits for the running ones to end, up to `spring.lifecycle.timeout-per-shutdown-phase` (30 seconds by default), and closes the pools. This is a **graceful shutdown**, and in current versions it is on by default. The grace period of Kubernetes must be longer than Boot's, here 45 seconds.

One gap stays. The load balancer needs a moment to learn that the pod is leaving, and still sends requests to it. A short pause before the stop closes the gap: a `preStop` hook that sleeps for five to ten seconds.

### Safe releases

Old and new versions run together for minutes. So the database change must fit both, as in the lesson on migrations, and so must messages and session data. For risky changes, send first 5 percent of the traffic to the new version, a **canary**, and compare the errors. Or hide the new function behind a switch that you can turn off without a deployment.

### Tuning: measure first

Do not change numbers by feeling. Put a realistic load on a copy of the system, with a tool such as k6 or Gatling, and look at which resource is full first.

| Sign | Likely limit | First step |
|---|---|---|
| Processor at 100 percent | your code or JSON | profile it |
| Processor low, answers slow | waiting | thread dump, traces |
| Threads wait for connections | the pool | shorter transactions, faster queries |
| Long pauses, much garbage collection | memory | less data at once, larger heap |
| Database processor full | queries | indexes, fewer queries |

A formula helps with pools: the number of things in progress is the arrival rate times the time each takes. This is **Little's law**. With 200 requests per second that each hold a connection for 20 ms, 200 x 0.02 = 4 connections are busy on average. Ten are enough. If a remote call makes it 500 ms, you need 100, and that is a sign to move the call out of the transaction and not to enlarge the pool.

Sum up all copies: 12 pods with a pool of 20 are 240 connections. Check the limit of the database before you scale the service. For more, a pooler such as PgBouncer stands in between.

Usual gains, in the order of effort: a missing index, an N+1 problem, too much data in one answer, no paging, a cache for reference data, and only then settings of the JVM.

### Before the first release

1. Health probes, metrics, alerts and a dashboard exist.
2. Every remote call has a timeout.
3. Secrets come from the platform, and Actuator is not public.
4. `open-in-view` is off, and `ddl-auto` is `validate`.
5. A backup was restored once as a test.
6. You have tried the way back to the last version.

> Keep Boot and its libraries current. Security holes in libraries are the most common way in. One small upgrade each month is easier than one large upgrade every three years.

### Exercise

During each deployment, about 1 percent of requests fail with 502 for ten seconds. Startup and tests are fine. What are the likely causes, and what do you set?

### Solution

The failures come from pods that stop. Either they end before running requests are finished, or they still receive new ones after they have stopped listening. Check that graceful shutdown is on and that its time is shorter than `terminationGracePeriodSeconds`. Check that Java gets the signal, so no shell in front of it. Then add a `preStop` pause of some seconds, so that the load balancer has time to remove the pod. If the failures came from new pods instead, the readiness probe would say yes too early.

### Key points

- Startup, readiness and liveness probes have different jobs.
- Graceful shutdown plus a short pause before the stop avoids errors during releases.
- Old and new versions overlap, so the database, messages and sessions must fit both.
- Load test, find the full resource, change one thing.
- Pool size follows from rate times duration, and counts for all copies together.

### Questions

Question: How do you deploy a new version of a Boot service without downtime?
Answer: Several copies are replaced one by one. A new one gets traffic only when readiness succeeds, and an old one finishes its requests through graceful shutdown. Database changes work with both versions, following expand and contract. Going back means deploying the old image again.

Question: Processor use is low, but responses are slow. Where do you look?
Answer: The threads are waiting for something: connections from the pool, a slow query, a lock or a partner service. A thread dump shows where they stand, pool metrics show waiting threads, and traces show which step takes the time.

Question: How do you estimate the size of the connection pool?
Answer: Requests per second times the seconds that each holds a connection gives the average number in use. I add some reserve and test under load. All instances together must stay below the limit of the database. If the number is large, the transactions are too long.

Question: What does a readiness probe do during a deployment?
Answer: The platform sends traffic to a new pod only when its readiness probe succeeds, and it stops an old pod only when enough new ones are ready. If the new version never becomes ready, the rollout stops and the old version keeps serving.
