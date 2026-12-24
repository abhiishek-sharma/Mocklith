---
title: Inside Nest, large systems and production
level: advanced
---

## How the container works: scopes and circles
Nest creates your objects in the right order without being told. When this fails, or when you need one object per request, you must know what happens behind the constructor.

### From types to objects

TypeScript has an option, `emitDecoratorMetadata`. With it, the compiler writes the types of constructor parameters into the output, for every class that has a decorator. Nest reads this list and knows: `EnrollmentsService` needs `CoursesService` and `MailService`.

This small container does the same. The types are written by hand here:

```typescript
type Class<T = unknown> = new (...args: any[]) => T;
const needs = new Map<Class, Class[]>();

class Container {
  private objects = new Map<Class, unknown>();
  private path: Class[] = [];

  get<T>(type: Class<T>): T {
    if (this.objects.has(type)) return this.objects.get(type) as T;
    if (this.path.includes(type)) {
      const names = [...this.path, type].map((c) => c.name).join(' -> ');
      throw new Error(`Circle: ${names}`);
    }
    this.path.push(type);
    const args = (needs.get(type) ?? []).map((need) => this.get(need));
    this.path.pop();
    console.log('create', type.name);
    const object = new type(...args);
    this.objects.set(type, object);
    return object;
  }
}

class Mail {}
class Courses {}
class Enrollments {
  constructor(readonly courses: Courses, readonly mail: Mail) {}
}
class Orders {}
class Invoices {}
needs.set(Enrollments, [Courses, Mail]);
needs.set(Orders, [Invoices]);
needs.set(Invoices, [Orders]);

const container = new Container();
const enrollments = container.get(Enrollments);
console.log(enrollments.courses === container.get(Courses));
try {
  container.get(Orders);
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
create Courses
create Mail
create Enrollments
true
Circle: Orders -> Invoices -> Orders
```

The container goes down to the classes without needs, creates them first, and keeps every object. The real one works per module, supports async factories and knows scopes, but the core is this.

It also explains a limit. Build tools that only strip types, such as a plain esbuild setup, do not write this metadata, and injection by type then fails. Use the Nest CLI with the TypeScript compiler or SWC.

### Scopes

| Scope | One object | Use |
|---|---|---|
| `DEFAULT` | for the application | nearly everything |
| `REQUEST` | for each request | rarely |
| `TRANSIENT` | for each class that injects it | a logger that knows its owner |

Request scope looks attractive for the current user or the tenant. But it **spreads upward**. If `TenantService` is request-scoped, then everything that injects it becomes request-scoped, up to the controller. For each request, Nest must build this whole chain again. One small logger can multiply the work of every request. Code without a request, such as a scheduled job, also has difficulties with such providers.

### A better way for request data

**AsyncLocalStorage** of Node.js holds a value that follows a chain of async calls:

```typescript
import { AsyncLocalStorage } from 'node:async_hooks';
import { setTimeout as sleep } from 'node:timers/promises';

const store = new AsyncLocalStorage<{ requestId: string }>();

class AppLogger {
  info(text: string) {
    console.log(`[${store.getStore()?.requestId ?? '-'}] ${text}`);
  }
}
const logger = new AppLogger();

async function handle(requestId: string, wait: number) {
  await store.run({ requestId }, async () => {
    logger.info('start');
    await sleep(wait);
    logger.info('end');
  });
}

await Promise.all([handle('a1', 60), handle('b2', 10)]);
logger.info('done');
```

Output:
```text
[a1] start
[b2] start
[b2] end
[a1] end
[-] done
```

There is one logger for all, and still each line has the right id. In Nest, a middleware calls `store.run({ requestId }, () => next())`, and singletons read the store. Use it for technical things such as ids for the log. Pass important values such as the user as arguments, so that they stay visible.

### Circles

`OrdersService` needs `InvoicesService`, and the other way round. No order of creation is possible. The message at the start speaks of a circular dependency, or a parameter is suddenly `undefined`, because two files import each other.

`forwardRef` lets the application start:

```typescript
constructor(
  @Inject(forwardRef(() => InvoicesService))
  private readonly invoices: InvoicesService,
) {}
```

Both sides need it. The order in which the constructors run is then not defined, so do not use the other object in the constructor. And the real problem remains: two parts that cannot be understood, tested or moved alone. Better cures:

1. Move the shared part into a third service that both use.
2. Let one side announce what happened with an event, and the other side listen.
3. Join the two modules, if they are really one topic.

Sometimes only the files form a circle, through an `index.ts` that exports everything. Import directly from the file instead.

### Exercise

A `CurrentUserService` with request scope is injected into `AuditService`, which is used in 40 services. After the change, the latency under load doubles. What do you propose?

### Solution

All 40 services and their controllers have become request-scoped, so each request builds dozens of objects. Make `CurrentUserService` a normal singleton that reads the user from an AsyncLocalStorage, which a middleware or the guard fills. Or let the callers pass the user id to `audit.log(...)`, which is the clearest way.

### Key points

- Nest reads constructor types from metadata that the compiler emits.
- Request scope spreads to everything above it and costs time for each request.
- AsyncLocalStorage gives singletons access to data of the present request.
- `forwardRef` hides a circle. Move shared code or use events.

### Questions

Question: Why can one request-scoped provider slow down a large part of the app?
Answer: Every class that depends on it, directly or through others, becomes request-scoped too. Nest builds all of them again for each request.

Question: How does Nest know what to inject into a constructor?
Answer: With emitDecoratorMetadata, the compiler stores the parameter types of decorated classes as metadata. Nest reads the list and looks up each type as a token. For interfaces there is nothing to read, so an explicit token is needed.

Question: Why is forwardRef usually not a real solution?
Answer: It only delays the access so that the app can start. The two services stay coupled, and the order of their constructors is undefined. Extract the shared logic, or let one side publish an event.

Question: How do you get a request id into every log line without request scope?
Answer: A middleware starts an AsyncLocalStorage context with the id. The logger is a singleton and reads the id from the store at each call.

## Events, queues, schedules and other transports
An order comes in. The customer gets a mail, the accounting gets a record, the statistics change. If `OrdersService` calls all of this directly, it depends on everybody, and the customer waits for the slowest. This lesson shows the ways to separate them, from simple to safe.

### Events inside the process

```typescript
@Injectable()
export class EnrollmentsService {
  constructor(private readonly events: EventEmitter2) {}

  async enroll(courseId: number, studentId: number) {
    const enrollment = await this.save(courseId, studentId);
    this.events.emit('enrollment.created', { id: enrollment.id });
    return enrollment;
  }
}

@Injectable()
export class WelcomeListener {
  @OnEvent('enrollment.created')
  async sendWelcome(event: { id: number }) {
    await this.mail.welcome(event.id);
  }
}
```

This comes from the package `@nestjs/event-emitter`. The service no longer knows about mail. But know the limits. The event lives only in memory. If the process stops, it is lost. And if you emit inside a transaction, the listener may run before the commit or although the transaction fails later. So emit after the commit, and use this way only for things that may be lost.

### A queue for work that must happen

`@nestjs/bullmq` connects the library BullMQ, which keeps jobs in Redis:

```typescript
@Injectable()
export class CertificatesService {
  constructor(@InjectQueue('certificates') private readonly queue: Queue) {}

  request(enrollmentId: number) {
    return this.queue.add(
      'create',
      { enrollmentId },
      { attempts: 5, backoff: { type: 'exponential', delay: 2000 } },
    );
  }
}

@Processor('certificates', { concurrency: 3 })
export class CertificatesWorker extends WorkerHost {
  async process(job: Job<{ enrollmentId: number }>) {
    await this.certificates.createOnce(job.data.enrollmentId);
  }
}
```

A job survives a restart, is tried again after an error with growing pauses, and can run in another process. The worker may be a Nest application without HTTP: `NestFactory.createApplicationContext(WorkerModule)`. Then heavy jobs do not slow down the API.

A job can run twice, for example if the worker dies after the work and before the confirmation. So `createOnce` must check whether the certificate exists. Put ids into jobs and not whole objects.

### The outbox

There is still a gap: the enrollment is saved, the process stops, and the job was never added. If both must happen, write the message into a table in the **same transaction**:

```typescript
await this.dataSource.transaction(async (tx) => {
  const enrollment = await tx.save(Enrollment, { courseId, studentId });
  await tx.insert(OutboxMessage, {
    type: 'enrollment.created',
    payload: { id: enrollment.id },
  });
});
```

A worker reads this table, sends each message to the queue or the broker, and marks it as sent. This pattern is called **outbox**. A message can be sent twice, so receivers must accept repeats.

### Schedules

```typescript
@Cron('0 6 * * *', { timeZone: 'Europe/Vienna' })
async sendReminders() {
  await this.reminders.sendForTomorrow();
}
```

This is `@nestjs/schedule`. Every copy of the app runs its own schedule, so with three copies the mail goes out three times. Let the job take a lock in the database or Redis first, use repeatable jobs of the queue, or let the platform start one command at the right time.

### Between services

Nest can speak other protocols with the same controllers. Instead of `@Get()`, methods have `@MessagePattern('course.find')` for a question with an answer, or `@EventPattern('enrollment.created')` for news without an answer. The **transport** is chosen at the start: TCP, Redis, NATS, RabbitMQ, Kafka or gRPC.

```typescript
const app = await NestFactory.create(AppModule);
app.connectMicroservice<MicroserviceOptions>({
  transport: Transport.RMQ,
  options: { urls: [rabbitUrl], queue: 'mail', noAck: false },
});
await app.startAllMicroservices();
await app.listen(3000);
```

Guards, pipes, interceptors and filters work here too, but the context is another one. Code that calls `switchToHttp()` must check `context.getType()` first. A global guard is not used by such a **hybrid application** unless you pass `{ inheritAppConfig: true }`.

Do not begin with many services. One application with clean modules is easier to run, to test and to change. This is called a **modular monolith**. Cut out a service when it needs its own team, its own scaling or its own release rhythm.

### GraphQL and WebSockets

With `@nestjs/graphql`, a class with `@Resolver()` takes the place of a controller, and `@Query()` and `@Mutation()` that of routes. Each field that loads data for a list can cause one query per element, so use a DataLoader that collects ids and loads them together.

For live updates there are **gateways**, classes with `@WebSocketGateway()` whose methods have `@SubscribeMessage('join')`. Check the login when the connection opens. With several copies of the app, messages must travel through an adapter such as Redis, or clients on other copies never get them.

### Exercise

"After payment, the course place must be booked, a mail sent, and a counter for the start page raised." Choose a way for each of the three.

### Solution

The booking belongs into the same transaction as the confirmation of the payment, because one without the other is wrong. The mail must arrive but may be late: outbox and queue, with a check that makes repeats harmless. The counter may be wrong for a moment, so an event in memory is enough, and a nightly job counts again.

### Key points

- Events in memory separate modules but can be lost.
- Queues keep jobs and repeat them, so jobs must tolerate repeats.
- The outbox writes data and message in one transaction.
- Schedules run in every copy of the app.
- Start with a modular monolith.

### Questions

Question: What is the weakness of the in-process event emitter?
Answer: Events are lost when the process stops, they cannot be repeated, and a listener may run before the commit of the transaction. Use it only for effects that may be missing.

Question: What problem does the outbox pattern solve?
Answer: Saving data and sending a message are two systems without a common transaction. The message is stored in the same transaction as the data, and a worker sends it later. So neither can happen without the other.

Question: A cron job sends each reminder three times. Why?
Answer: Three copies of the app run, and each has the schedule. Take a shared lock before the work, use the scheduler of a queue, or start the job once from the platform.

Question: When do you split a Nest application into services?
Answer: When a part needs its own scaling, release or team, and its border is already clean as a module. Before that, the network, separate data and tracing cost more than they bring.

## Ready for production
The service works on your computer. In production it must describe itself, log usefully, survive attacks and load, and stop without losing requests.

### An API description

`@nestjs/swagger` builds an OpenAPI document from controllers and DTOs:

```typescript
const config = new DocumentBuilder()
  .setTitle('School API')
  .setVersion('1.0')
  .addBearerAuth()
  .build();
const document = SwaggerModule.createDocument(app, config);
SwaggerModule.setup('docs', app, document);
```

Without help, DTO fields are missing from the document, since their types vanish at run time. Turn on the CLI plugin `@nestjs/swagger` in `nest-cli.json`, which adds the information during the build. From the document, others can generate typed clients. Decide whether `/docs` should be open to everybody.

When a change would break clients, use versions: `app.enableVersioning({ type: VersioningType.URI })` and `@Controller({ path: 'courses', version: '2' })` give `/v2/courses`.

### Logs and health

The logger in Nest writes colored text. For machines, write JSON:

```typescript
const app = await NestFactory.create(AppModule, {
  logger: new ConsoleLogger({ json: true }),
});
```

Many teams use the library pino with a request id on each line. Never log bodies with passwords or tokens.

`@nestjs/terminus` helps with health checks. Offer two routes: one that says "the process lives" without asking anything else, and one that says "ready" and checks the database. Only the first may lead to a restart. For traces across services, load OpenTelemetry **before** everything else, in a file that Node.js imports first, because it must wrap the libraries before they are used.

### Performance

Nest itself costs little. The time goes elsewhere, so look in this order:

1. The database: number of queries per request, missing indexes, the size of the pool.
2. Calls to other services one after the other that could run together with `Promise.all`.
3. Request-scoped providers by accident.
4. Work that blocks the **event loop**. Node.js runs your JavaScript on one thread. A calculation of 300 ms stops all other requests for 300 ms.
5. Large answers. `ClassSerializerInterceptor` and `transform` cost time for each object, which counts for lists of thousands.

Heavy calculation belongs in a worker thread or a queue. Password hashing with the native libraries runs outside of the main thread already.

Caching comes after that. `@nestjs/cache-manager` offers a `CacheInterceptor`:

```typescript
@Get('popular')
@UseInterceptors(CacheInterceptor)
@CacheTTL(30_000)
popular() {
  return this.courses.popular();
}
```

Its key is the address. If the answer depends on the user, you must build your own key, or one user sees the data of another. The default store is the memory of the process, so several copies differ. Use a shared store such as Redis if that matters.

The change from Express to Fastify helps only if the framework itself is the limit, which is rare. Check your middleware and every use of the raw request before you change.

### Security list

- Global login guard, checks of ownership in the services.
- `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`.
- `helmet`, exact CORS origins, a limit for the size of bodies.
- `@nestjs/throttler` with shared storage on login and expensive routes.
- Secrets from the environment, checked at the start.
- `npm audit` or a similar tool in the build, and a lock file.
- No stack traces in answers.

### Starting and stopping

```typescript
app.enableShutdownHooks();
```

When a new version is rolled out, the platform sends SIGTERM. With the hooks on, Nest stops accepting connections, waits for running requests and calls `onModuleDestroy` of your providers, which close the database pool and the queues. Open keep-alive connections can delay this, so set `forceCloseConnections: true` in the options of `create` if the shutdown hangs.

```dockerfile
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "dist/main.js"]
```

The final image contains no TypeScript and no tools for development. Start `node` directly and not through `npm`, which does not always pass signals on. One process uses one core for your code, so run several containers for more. Migrations run as a separate step before the rollout.

### Exercise

During each release, a few clients get "connection reset", and the log shows jobs that were cut off. `main.ts` has `create` and `listen` only, and the image starts with `npm run start:prod`. What do you change?

### Solution

Start with `node dist/main.js`, so that the process receives SIGTERM itself. Call `app.enableShutdownHooks()`, and close the pool and the workers in `onModuleDestroy`. BullMQ workers finish their current job when they are closed. The grace period of the platform must be longer than the longest normal request. The readiness check should fail or the instance should leave the load balancer before it closes the port.

### Key points

- Generate the API description from DTOs, with the CLI plugin.
- Separate "alive" and "ready", and log JSON with a request id.
- Look for slow queries, serial calls and a blocked event loop before you blame the framework.
- Enable shutdown hooks and start `node` directly, so that releases lose nothing.

### Questions

Question: Why does a long calculation in one request slow down all others?
Answer: JavaScript code runs on one thread, the event loop. While it calculates, no other callback can run. Move it to a worker thread or to a job in another process.

Question: What does enableShutdownHooks do?
Answer: It makes Nest react to signals such as SIGTERM: the server stops accepting requests, and the lifecycle hooks of the providers run, so connections and queues are closed cleanly. Without it, the process ends at once.

Question: The Swagger page shows DTOs without fields. What is missing?
Answer: The types are not known at run time. Turn on the Swagger plugin in nest-cli.json, or write ApiProperty on each field.

Question: Does a change from Express to Fastify solve performance problems?
Answer: Seldom. In real services most of the time goes into the database and other calls. Measure first. Fastify helps when many small requests are limited by the HTTP layer itself.
