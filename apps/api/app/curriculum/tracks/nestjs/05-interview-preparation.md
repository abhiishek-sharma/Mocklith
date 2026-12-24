---
title: Interview preparation
level: advanced
---

## Core questions and code to review
In a Nest interview, you get questions about the building blocks, questions about Node.js underneath, and a piece of code with mistakes. The interviewer wants to know whether you use the structure with a reason or only copy it.

### Topics by experience

| Level | Typical topics |
|---|---|
| junior | modules, controllers, providers, DTOs, pipes, exceptions |
| middle | lifecycle order, guards, interceptors, custom providers, transactions, tests |
| senior | scopes, circles, queues, outbox, shutdown, event loop, modular design |

### Short answers worth having ready

- **Provider, service, injectable?** A provider is anything the container can give out. A service is a provider with business logic. `@Injectable()` marks a class so that its dependencies are known.
- **Pipe, guard or interceptor?** Convert and check a value. Allow or refuse. Work before and after the handler.
- **What is `ExecutionContext`?** The description of the present call. It knows class, method and transport, and it gives access to the request.
- **What does `imports` do?** It makes the exports of other modules usable here. It does not copy anything.
- **Is a service one object per module?** One per provider entry. An exported service is shared. Listed in two modules, it exists twice.
- **Express or Fastify?** Express has more middleware, Fastify is faster in the HTTP layer. Nest hides most differences.
- **Why decorators?** They keep routes, rules and rights next to the code they concern.

Good answers go one step further. "Guards run before pipes" is right. "So a guard must not trust the body, and rules about the body go into the service" shows experience.

### Review 1: the shared field

```typescript
@Injectable()
export class CartService {
  private userId: number;

  async addItem(userId: number, item: ItemDto) {
    this.userId = userId;
    await this.checkStock(item);
    await this.items.save({ ...item, userId: this.userId });
  }
}
```

The service is a singleton. While user 1 waits for `checkStock`, user 2 sets the field to 2, and the item of user 1 lands in the cart of user 2. In a test with one user, all is well. Use the parameter and delete the field. Also, `...item` copies unknown fields if `whitelist` is off.

### Review 2: what does this answer?

```typescript
@Controller('items')
export class ItemsController {
  @Get(':id')
  one(@Param('id') id: number) {
    return typeof id;
  }

  @Get('count')
  count() {
    return 12;
  }
}
```

Without a global pipe, `/items/5` gives `string`. The annotation changes nothing at run time. With `ValidationPipe({ transform: true })` it gives `number`. And `/items/count` never reaches `count()`, because `:id` stands above it.

### Review 3: the order in the output

```typescript
@UseInterceptors(A, B)
@Get()
run() {
  console.log('handler');
}
```

`A` and `B` each write "in" before and "out" after `next.handle()`. The output is: A in, B in, handler, B out, A out. The first one is the outermost layer, as with middleware.

### Review 4: five problems

```typescript
@Post('register')
async register(@Body() body: any, @Res() res: Response) {
  const user = await this.repo.save(body);
  this.mail.welcome(user.email);
  try {
    await this.stats.count();
  } catch {}
  return user;
}
```

1. `any` switches off the validation. With `save(body)`, a client can set `role`, or even an `id` and overwrite another user.
2. The password is stored as it comes.
3. `@Res()` without `passthrough`: the returned value is ignored, and the request hangs.
4. The mail is not awaited. If it fails, the process may end.
5. The empty `catch` hides errors for ever.

If it worked, it would also return the whole row, with the password. A good order for the answer: security first, then the bug that everybody notices, then style.

### Node.js questions that come along

- **What blocks the event loop?** Long calculations, `JSON.parse` of huge texts, synchronous file functions, and regular expressions with extreme backtracking.
- **What is the difference between `Promise.all` and `allSettled`?** The first fails with the first error, while the other calls go on unseen. The second waits for all and reports each result.
- **How do you use several cores?** Several processes or containers. Worker threads are for calculation.

### Exercise

Explain in one minute why Nest needs `@Inject('RATES')` for an interface but not for a class.

### Solution

At the start, Nest must find a provider for each constructor parameter. It uses the types that the TypeScript compiler has written into metadata. A class is also a value at run time, so the compiler can write a reference to it, and this reference is the token under which the provider is registered. An interface exists only for the compiler. In the metadata stands just `Object`, which says nothing. So I name the token myself, a symbol or a text, and register the provider under it. An abstract class avoids this, because it is a type and a value at the same time.

### Key points

- Connect each fact with its consequence, for example singleton and shared fields.
- Annotations change nothing at run time. Pipes do.
- The first interceptor is the outermost one.
- In reviews, name security problems first.

### Questions

Question: One user's item lands in another user's cart, but only under load. What do you suspect?
Answer: A field in a singleton service holds the current user. Between two awaits another request overwrites it. Pass the user as an argument and keep no request data in fields.

Question: What is wrong with @Body() body: any?
Answer: The ValidationPipe has no class with rules, so it checks nothing, and unknown fields pass. If the body goes into save, a client can set any column. Use a DTO class with whitelist.

Question: Two interceptors A and B are listed in this order. In which order do they see the result?
Answer: B first, then A. Before the handler the order is A, B, and on the way back it is reversed, because A wraps B.

## Scenarios with full answers
These questions have no single right answer. Clarify the numbers and the limits first, begin simply, and say when your solution stops being enough.

### Slow since yesterday

"Since yesterday's release, all routes are slower, also those that nobody touched. The database is fine."

All routes at once points to something shared. I compare the releases and look for three things. First, a new global guard or interceptor that does something slow for each request, such as a query for the user's rights. Second, a provider that became request-scoped and pulled others along. Third, something that blocks the event loop. The delay of the event loop is a metric that Node.js offers, and a CPU profile of a few seconds shows the function.

If users suffer, I roll back first and search afterward.

### Several customers in one system

"Our service should serve many companies. Their data must never mix. How do you build this in Nest?"

I ask how many companies there are and whether contracts demand separate databases. For most cases, one database with a `tenantId` in each table is right. The guard takes the tenant from the token, never from a header that the client can choose freely. It is stored in an AsyncLocalStorage, and the data layer adds it to every query.

As a second wall, I use row-level security in PostgreSQL: at the start of a transaction the service sets the tenant, and the database itself hides other rows. Then a forgotten condition shows nothing instead of the data of others. A test creates two tenants and calls every route of the first with ids of the second.

Unique rules must contain the tenant, and so must cache keys, file paths and jobs in the queue.

### From one service to several

"Management wants microservices. The Nest application has 25 modules and 6 developers. What do you say?"

I ask what problem they should solve. With six developers, separate services bring more network, more deployments and spread data, but hardly more speed. If the modules are tangled, services would be tangled too, over the network.

I propose to clean the borders first: few exports, no foreign tables, events for news. Then one can see which module has other needs, for example the creation of documents, which uses much CPU. This one first becomes a worker with a queue, from the same code. If a real service is needed later, the border exists already.

### Double bookings

"Customers sometimes pay twice. The payment provider calls our webhook."

Payment providers repeat a call if our answer is late or missing. So the same event arrives twice, perhaps in parallel. The handler must accept that. I check the signature over the raw body, for which Nest has the option `rawBody: true`. Then I insert the event id into a table with a unique key, in the same transaction as the booking. If the id exists already, I answer 200 and do nothing.

The answer must be quick, so mails and documents go into the queue. If customers really send two payments because they click twice, the button is not the solution. Each order gets one payment id that is sent to the provider as the idempotency key.

### A test suite that nobody runs

"Our e2e tests take 25 minutes and fail at random. What do you do?"

Random failures come first, because they destroy trust. Usual reasons are shared data between tests, fixed waiting times, dependence on the order, and real calls to other services. I give each test its own data, replace waiting times by waiting for a condition, and use fakes for the outside.

Then the time. I measure what is slow. Often the whole application is created for each file, and each test makes a user with a slow password hash. I start it once for each worker process, create tokens directly, and give each worker its own database schema, so files can run in parallel. Tests that only check a rule become unit tests. Five minutes is a good goal for each change.

### Upload of a price list

"A partner uploads an Excel file with 200,000 prices each night. The API falls over."

The file is read completely into memory, and reading it blocks the event loop, so all other users feel it. I separate accepting and processing. The upload goes as a stream to a file storage, and the route answers 202 with an id. A worker in its own process reads the file in rows, checks them, and writes them in batches of 1,000.

The new prices first go into a separate table. When all are correct, one short transaction switches them. So nobody sees half a list. The partner can ask for the state and gets a list of the wrong rows. If a new file comes while the old one is running, the job with the same partner id waits.

### Exercise

"Users complain that their profile picture is shown to others." There is a `CacheInterceptor` on the whole application. Explain the mistake, the immediate action and the lasting correction.

### Solution

The default key is the address. `/me` has the same address for everybody, so the first answer goes to all. Immediate action: remove the interceptor, clear the cache, and find out whose data was visible to whom, because this may have to be reported as a data leak. Lasting correction: no global cache. Use it only on public routes, build keys with the user id where needed, and add a test in which two users call the same route one after the other.

### Key points

- If everything is slow, look for what all routes share.
- The tenant comes from the token and is enforced a second time in the database.
- Webhooks arrive more than once, so store the event id under a unique key.
- Separate accepting from processing for large or slow work.

### Questions

Question: How do you keep the data of several companies apart in one database?
Answer: Each table has a tenant id, which comes from the signed token and is added to every query in one place. Row-level security in the database is the second wall. Tests call every route with ids of another tenant.

Question: A webhook sometimes books twice. How do you make it safe?
Answer: Check the signature, then insert the event id with a unique key in the same transaction as the booking. A repeated event violates the key, and the handler answers 200 without doing it again.

Question: All routes became slower after a release, but the database is fast. Where do you look?
Answer: At what all routes share: global guards and interceptors, a provider that became request-scoped, and code that blocks the event loop. A CPU profile and the event loop delay show the last one.

Question: When do you advise against microservices?
Answer: When the team is small and the borders in the code are unclear. Services then add network failures, separate data and deployments without a gain. Clean modules in one application first, and cut out a part when it has its own needs.
