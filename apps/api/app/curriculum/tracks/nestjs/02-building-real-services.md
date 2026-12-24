---
title: Building real services
level: intermediate
---

## The request lifecycle: middleware, guards, interceptors, pipes
Some work belongs to many routes: write a log line, check a login, measure time, shape errors. Nest has a special kind of class for each. You choose the right one if you know when it runs and what it can see.

### The order

1. **Middleware**: raw request, before Nest knows which method will run.
2. **Guards**: may this request continue?
3. **Interceptors**, first half: around the handler.
4. **Pipes**: check and convert the arguments.
5. The **handler**, your controller method.
6. **Interceptors**, second half: see and change the result.
7. **Exception filters**: whenever something throws from the guards on.

This small program imitates the order without Nest:

```typescript
type Next = () => Promise<string>;
const log: string[] = [];

const guard = async (user?: string) => {
  log.push('guard');
  if (!user) throw new Error('401');
};
const interceptor = async (next: Next) => {
  log.push('before');
  const result = await next();
  log.push('after');
  return `{"data":"${result}"}`;
};
const pipe = (id: string) => {
  log.push('pipe');
  if (!/^\d+$/.test(id)) throw new Error('400');
  return Number(id);
};
const handler = async (id: number) => {
  log.push('handler');
  return `course ${id}`;
};

async function handle(id: string, user?: string) {
  log.length = 0;
  let answer: string;
  try {
    await guard(user);
    answer = await interceptor(async () => handler(pipe(id)));
  } catch (error) {
    log.push('filter');
    answer = (error as Error).message;
  }
  console.log(answer, '|', log.join(' > '));
}

await handle('7', 'ana');
await handle('x', 'ana');
await handle('x');
```

Output:
```text
{"data":"course 7"} | guard > before > pipe > handler > after
400 | guard > before > pipe > filter
401 | guard > filter
```

Learn from the last two lines. Guards run before pipes, so a guard sees input that nobody has checked. And a stranger with a wrong id gets 401 and not 400.

### A guard

A guard returns `true` or `false`, or throws.

```typescript
export const Roles = Reflector.createDecorator<string[]>();

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride(Roles, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true;
    const { user } = context.switchToHttp().getRequest();
    return roles.includes(user?.role);
  }
}

@Delete(':id')
@Roles(['admin'])
remove(@Param('id', ParseIntPipe) id: number) {
  return this.courses.remove(id);
}
```

`ExecutionContext` knows the class and the method that will run. `Reflector` reads what the decorator `@Roles` stored there. `getAllAndOverride` takes the value of the method and, if there is none, that of the class. Middleware could not do this, because it runs before the method is known. If a guard returns `false`, the client gets 403.

### Middleware

```typescript
@Module({ controllers: [CoursesController] })
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*path');
  }
}
```

Use it for libraries made for Express or Fastify, such as `helmet`, and for things that concern the raw request, such as a request id.

### Where to attach them

| Reach | Guard, interceptor, pipe or filter |
|---|---|
| one method | `@UseGuards(RolesGuard)` above the method |
| one controller | the same above the class |
| the whole app | `app.useGlobalGuards(...)` or a provider with the token `APP_GUARD` |

There is an important difference in the last row. `app.useGlobalGuards(new RolesGuard(...))` creates the object outside of the container, so nothing can be injected. The other form lets Nest create it:

```typescript
@Module({
  providers: [{ provide: APP_GUARD, useClass: RolesGuard }],
})
export class AuthModule {}
```

It works for the whole application, whichever module it stands in. `APP_INTERCEPTOR`, `APP_PIPE` and `APP_FILTER` exist too.

Several of a kind run in the order global, controller, method. On the way back, interceptors run in the opposite order. Filters are asked from the inside to the outside: first the method, then the controller, then global.

### Which one do I need?

- Allow or refuse: guard.
- Check or convert one argument: pipe.
- Do something before and after, or change the result: interceptor.
- Turn an error into an answer: filter.
- Work on the raw request: middleware.

### Custom parameter decorators

If a guard has put the user on the request, reading it in each method is noise. Write a decorator:

```typescript
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest().user,
);

@Get('me')
me(@CurrentUser() user: SessionUser) {
  return this.users.profile(user.id);
}
```

### Exercise

You want to refuse requests with status 409 when the body contains a course id that is already full, and a colleague proposes a guard. What speaks against it?

### Solution

The guard runs before the pipes, so the body is not validated yet, and `courseId` may be anything. Also, this is not about access. It is a rule of the business that may change between the check and the write. It belongs in the service, inside the transaction that adds the enrollment.

### Key points

- Order: middleware, guards, interceptors, pipes, handler, interceptors, filters.
- Guards know the target method and can read its decorators.
- Global ones that need injected services are registered with `APP_GUARD` and similar tokens.
- Guards see input before validation.

### Questions

Question: Why is a guard better than middleware for a role check?
Answer: A guard knows which method and class will run and can read the required roles from their decorators. Middleware sees only the raw request.

Question: What is the difference between useGlobalGuards and APP_GUARD?
Answer: useGlobalGuards takes an object that you create yourself, so it cannot have injected dependencies. APP_GUARD is a provider that Nest creates in the container, with injection.

Question: In which order do guards, pipes and interceptors run?
Answer: Guards first, then the part of the interceptors before the handler, then the pipes and the handler, and then the second part of the interceptors. An exception from any of them goes to the filters.

Question: What happens when a guard returns false?
Answer: Nest throws a ForbiddenException, so the client gets 403. For a missing login, throw UnauthorizedException yourself to answer 401.

## Interceptors and exception filters
Two needs appear in every API. All answers should follow one shape, and so should all errors. Interceptors take care of the first, filters of the second.

### How an interceptor works

```typescript
@Injectable()
export class TimingInterceptor implements NestInterceptor {
  private readonly log = new Logger(TimingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const start = performance.now();
    const name = `${context.getClass().name}.${context.getHandler().name}`;
    return next.handle().pipe(
      tap(() => {
        this.log.log(`${name} ${Math.round(performance.now() - start)} ms`);
      }),
    );
  }
}
```

`next.handle()` stands for the handler. Whatever is before it runs before the handler. It returns an **Observable** of the library RxJS, a stream of values. For a normal route it carries exactly one value, the result. You need only a few functions for it:

| Function | Use |
|---|---|
| `map(value => ...)` | change the result |
| `tap(value => ...)` | look at it without changing it |
| `catchError(error => ...)` | react to an error |
| `timeout(5000)` | give up after a time |
| `of(value)` | an Observable with a ready value |

If you never call `next.handle()`, the handler does not run. A cache works like this: return `of(stored)` for a hit.

### One shape for answers

```typescript
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(map((data) => ({ data })));
  }
}
```

Think twice whether you want such an envelope. HTTP has a status and headers already, and files or empty answers need exceptions from the rule. For lists with a cursor it can be useful.

### Leaving out private fields

An entity from the database may contain a password hash. Never rely on remembering to delete it. Either map to an output class by hand, or use the built-in interceptor:

```typescript
export class UserView {
  id: number;
  name: string;

  @Exclude()
  passwordHash: string;

  constructor(partial: Partial<UserView>) {
    Object.assign(this, partial);
  }
}

app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
```

`@Exclude()` works only if the handler returns an **instance** of the class. For a plain object, the interceptor finds no rules and sends everything. The safer direction is `@Exclude()` on the class and `@Expose()` on each allowed field, or an explicit mapping such as `return { id: user.id, name: user.name }`, which cannot go wrong silently.

### Exception filters

Nest has a built-in filter: `HttpException` and its children become an answer with their status, and everything else becomes 500 and is logged. Your own filter is needed when errors from libraries have a meaning, or when all errors should have one format.

```typescript
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger(ProblemFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const { httpAdapter } = this.adapterHost;
    const known = error instanceof HttpException;
    const status = known ? error.getStatus() : 500;
    if (!known) this.log.error(error);
    const body = {
      title: known ? error.message : 'Internal server error',
      status,
      path: httpAdapter.getRequestUrl(http.getRequest()),
      details: known ? error.getResponse() : undefined,
    };
    httpAdapter.reply(http.getResponse(), body, status);
  }
}
```

`@Catch()` without arguments catches everything. `@Catch(QueryFailedError)` catches only this class. The adapter writes the answer for both Express and Fastify. Register the filter with `{ provide: APP_FILTER, useClass: ProblemFilter }`, so that it gets its dependency.

Two rules: log unknown errors with their stack, and never send their message to the client. It may contain SQL, paths or addresses of internal servers.

### Errors of the business

Services that also run in jobs should not throw HTTP classes. Give them their own:

```typescript
export class CourseFullError extends Error {
  constructor(readonly courseId: number) {
    super(`Course ${courseId} is full`);
  }
}

@Catch(CourseFullError)
export class CourseFullFilter implements ExceptionFilter {
  catch(error: CourseFullError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    response.status(409).json({ title: error.message, status: 409 });
  }
}
```

### What filters do not catch

A filter sees errors that happen while a request is handled. A promise that nobody awaits is outside:

```typescript
@Post()
create(@Body() input: CreateCourseDto) {
  this.mail.notifyTeachers(input);
  return this.courses.create(input);
}
```

If `notifyTeachers` fails, no filter sees it. In current Node.js versions an unhandled rejection ends the process. Await it, add a `.catch` that logs, or put the work into a queue.

### Exercise

Write an interceptor that ends a request after 5 seconds with status 408.

### Solution

```typescript
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  intercept(_: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      timeout(5000),
      catchError((error) =>
        throwError(() =>
          error instanceof TimeoutError ? new RequestTimeoutException() : error,
        ),
      ),
    );
  }
}
```

The client gets its answer, but the database query goes on. A real limit must also be set where the time is spent, for example as a statement timeout of the database.

### Key points

- An interceptor wraps the handler and works on an Observable with `map`, `tap` and `catchError`.
- `@Exclude()` has an effect only on class instances. Explicit mapping is safest.
- A filter turns errors into answers, logs unknown ones and hides their text.
- A promise without `await` escapes every filter.

### Questions

Question: What can an interceptor do that middleware cannot?
Answer: It sees the result of the handler and can change it, measure it, or return something else without calling the handler. It also knows the class and method.

Question: The password hash is in the response although the field has @Exclude(). Why?
Answer: The handler returned a plain object and not an instance of the class, or the ClassSerializerInterceptor is not active. The rules hang on the class. Map to an output object explicitly.

Question: How does Nest treat an ordinary Error from a service?
Answer: The built-in filter logs it and answers 500 with a neutral message. Only HttpException and its subclasses pass their status and text to the client.

Question: One failing mail takes down the whole server. How is that possible?
Answer: The promise was not awaited, so no filter catches its rejection. An unhandled rejection ends the Node.js process by default. Await the call, handle the error, or use a job queue.

## Custom providers, configuration and lifecycle hooks
Not everything is a class that Nest can simply create. A database client needs an address and must connect first. An exchange rate service should be fake in tests. A constant should be injectable. **Custom providers** cover these cases.

### Token and recipe

Each provider has a **token**, the name under which it is found, and a recipe. `providers: [CoursesService]` is a short form for `{ provide: CoursesService, useClass: CoursesService }`. The class is both.

| Recipe | Meaning |
|---|---|
| `useClass` | create an object of this class |
| `useValue` | use this ready value |
| `useFactory` | call this function, optionally with injected arguments |
| `useExisting` | another name for a provider that exists already |

```typescript
export const RATES = Symbol('RATES');

export interface Rates {
  convert(cents: number, currency: string): Promise<number>;
}

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: RATES,
      inject: [ConfigService],
      useFactory: async (config: ConfigService): Promise<Rates> => {
        const client = new HttpRates(config.getOrThrow('RATES_URL'));
        await client.loadToday();
        return client;
      },
    },
    PriceService,
  ],
  exports: [PriceService],
})
export class PriceModule {}

@Injectable()
export class PriceService {
  constructor(@Inject(RATES) private readonly rates: Rates) {}
}
```

`Rates` is an interface, and interfaces do not exist at run time. So Nest cannot find a provider by it, and you name the token with `@Inject(RATES)`. An **abstract class** is an alternative: it exists at run time and can be both type and token.

The factory is async. Nest waits for it before the application starts. If the connection fails, the start fails, which is better than a server that answers every request with an error.

### Configuration

```bash
npm install @nestjs/config
```

```typescript
export function validate(raw: Record<string, unknown>) {
  const port = Number(raw.PORT ?? 3000);
  if (!Number.isInteger(port)) throw new Error('PORT must be a number');
  if (!raw.DATABASE_URL) throw new Error('DATABASE_URL is missing');
  return { PORT: port, DATABASE_URL: String(raw.DATABASE_URL) };
}

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validate })],
})
export class AppModule {}
```

`ConfigModule` reads the environment and, for your own computer, a file `.env`. Variables of the environment win over the file. `validate` gets all values and returns the checked ones. A missing value stops the start with a clear message. For many settings, use a schema library in this function.

Everything in the environment is text. `config.get<number>('PORT')` does not convert anything. The type in angle brackets is only a claim. Convert in `validate`.

> Read the environment in one place. If `process.env` is spread over fifty files, nobody knows which variables the service needs. Never commit `.env`. Commit a file with the names and without the values.

Related settings can be grouped with `registerAs('mail', () => ({ ... }))` and injected with their type through `mailConfig.KEY`.

### Hooks at the start and the end

A provider can take part in the life of the application:

| Hook | When |
|---|---|
| `onModuleInit` | the dependencies of its module are ready |
| `onApplicationBootstrap` | all modules are ready, before the port is opened |
| `onModuleDestroy` | the application is asked to stop |
| `beforeApplicationShutdown` | next, before connections are closed |
| `onApplicationShutdown` | after the server has closed |

```typescript
@Injectable()
export class Cache implements OnModuleInit, OnModuleDestroy {
  private client: RedisClient;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    this.client = await connect(this.config.getOrThrow('REDIS_URL'));
  }

  async onModuleDestroy() {
    await this.client.quit();
  }
}
```

The hooks for stopping are called when you call `app.close()`. To make them react to a signal such as SIGTERM, which a container platform sends, you must write `app.enableShutdownHooks()` in `main.ts`. Without it, connections are cut and running jobs are lost.

### Writing a module with options

If several projects should share your mail module, let it take options. Nest has a helper for it:

```typescript
export const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<MailOptions>().build();

@Module({ providers: [MailService], exports: [MailService] })
export class MailModule extends ConfigurableModuleClass {}

// in the application
MailModule.registerAsync({
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({ from: config.getOrThrow('MAIL_FROM') }),
});
```

`MailService` injects the options with `@Inject(MODULE_OPTIONS_TOKEN)`. The async form is important, because the options usually come from the configuration, which is itself a provider.

### Exercise

`@Inject()` is missing in `constructor(private readonly rates: Rates) {}`. The start fails with "can't resolve dependencies of the PriceService (?)" and names `Object`. Explain why it says `Object`.

### Solution

TypeScript writes the types of constructor parameters into metadata, and Nest reads them as tokens. For an interface nothing exists at run time, so the compiler writes `Object`. No provider has this token. Use `@Inject(RATES)` or an abstract class.

### Key points

- A provider is a token plus a recipe: class, value, factory or alias.
- Interfaces cannot be tokens. Use a symbol with `@Inject` or an abstract class.
- Check the configuration at the start and convert text there.
- Shutdown hooks run for signals only after `enableShutdownHooks()`.

### Questions

Question: You want to inject by an interface, and Nest cannot do it. Why, and what do you use?
Answer: The compiler removes interfaces, so there is no value that could serve as a token. Use a symbol with @Inject, or an abstract class, which exists at run time.

Question: What is the advantage of an async factory for a database client?
Answer: Nest waits for it before the app starts to listen. If the connection cannot be made, the start fails and the platform keeps the old version, and no request meets a half-ready service.

Question: config.get<number>('PORT') returns "3000" as text. Why?
Answer: Environment variables are text, and the type argument only tells the compiler what to believe. Convert the value in the validate function or a configuration factory.

Question: What is the difference between useClass and useExisting?
Answer: useClass creates a new object for the token. useExisting points to a provider that already exists, so both tokens give the same object.

## Data access with TypeORM
A list in memory is gone after a restart. Nest works with every database library. This lesson uses **TypeORM**, which has an official package and fits the decorator style. The ideas are the same with Prisma, MikroORM or Drizzle, which are other common choices.

### Setup and entities

```bash
npm install @nestjs/typeorm typeorm pg
```

```typescript
@Entity()
export class Course {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 80, unique: true })
  title: string;

  @Column()
  seats: number;

  @OneToMany(() => Enrollment, (enrollment) => enrollment.course)
  enrollments: Enrollment[];
}

@Entity()
@Unique(['courseId', 'studentId'])
export class Enrollment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  courseId: number;

  @Column()
  studentId: number;

  @ManyToOne(() => Course, (course) => course.enrollments, { onDelete: 'CASCADE' })
  course: Course;
}
```

```typescript
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.getOrThrow('DATABASE_URL'),
        autoLoadEntities: true,
        synchronize: false,
      }),
    }),
    CoursesModule,
  ],
})
export class AppModule {}
```

An **entity** is a class that maps to a table. The functions such as `() => Course` delay the access, because the two files import each other. `forRootAsync` makes the connection pool. In each module, `TypeOrmModule.forFeature([Course])` registers the entities that it uses.

> `synchronize: true` changes the tables to fit the classes at every start. It can delete columns with their data. Use it only in a throwaway database.

### Repositories

```typescript
@Injectable()
export class CoursesService {
  constructor(
    @InjectRepository(Course) private readonly courses: Repository<Course>,
  ) {}

  findOpen(limit: number) {
    return this.courses.find({
      select: { id: true, title: true },
      where: { seats: MoreThan(0) },
      order: { title: 'ASC' },
      take: limit,
    });
  }

  async findOne(id: number) {
    const course = await this.courses.findOneBy({ id });
    if (!course) throw new NotFoundException();
    return course;
  }
}
```

A **repository** has the methods for one table: `find`, `findOneBy`, `save`, `update`, `delete`, `count`. Two traps:

- `findOneBy({ id: undefined })`: TypeORM 0.3 ignores such a condition by default and returns the first row. Check values before you put them into a condition. For something like "the user of this token", this would be a disaster.
- `save(object)` first looks whether the row exists, then inserts or updates. For many rows or a clear case, use `insert` or `update`.

### Relations and the N+1 problem

Relations are not loaded unless you ask, with `relations: { enrollments: true }`. If you load 50 courses and then ask for the enrollments of each in a loop, you send 51 queries. For lists with a number, let the database count:

```typescript
const rows = await this.courses
  .createQueryBuilder('course')
  .leftJoin('course.enrollments', 'enrollment')
  .select('course.title', 'title')
  .addSelect('COUNT(enrollment.id)', 'taken')
  .groupBy('course.id')
  .limit(50)
  .getRawMany<{ title: string; taken: string }>();
```

The driver for PostgreSQL returns `COUNT` as text, because the number could be larger than JavaScript can hold exactly. Convert it with `Number`.

The query builder is also for everything that `find` cannot express. Pass values as parameters: `.where('course.title ILIKE :text', { text })`. Never join them into the text. Set `logging: true` in development, and count the statements of one request.

### Transactions and full courses

Counting the seats and then inserting has a gap. Two students can both see one free seat. Do both in one transaction, and lock the course:

```typescript
async enroll(courseId: number, studentId: number) {
  return this.dataSource.transaction(async (tx) => {
    const course = await tx.findOne(Course, {
      where: { id: courseId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!course) throw new NotFoundException();
    const taken = await tx.countBy(Enrollment, { courseId });
    if (taken >= course.seats) throw new ConflictException('Full');
    return tx.save(Enrollment, { courseId, studentId });
  });
}
```

The second request waits at the lock until the first has committed, and then counts correctly. If the function throws, everything is rolled back.

Inside, use only `tx`. A call to `this.courses` uses another connection from the pool. It does not belong to the transaction, sees other data, and can even wait for a lock that you hold yourself.

The unique rule on `courseId` and `studentId` stops double enrollments. When it is violated, the driver throws a `QueryFailedError`. With PostgreSQL, `error.driverError.code` is `'23505'`. Translate it into 409.

### Migrations

A **migration** is a file with the steps from one version of the tables to the next. `typeorm migration:generate` compares entities and database and writes one. Read it before you commit it, since a renamed column comes out as "drop and add". In production, `migration:run` is a step of the deployment and not something that each copy of the app does at its start.

### Keep the ORM behind the service

Controllers should not get repositories. Return DTOs and not entities, or the next new column appears in your public API. A repository class of your own is useful when queries get long or are used in several places. For simple cases, the one from TypeORM is enough.

### Exercise

A colleague writes in one transaction: `await tx.save(order); await this.stock.reduce(order.lines);`, where `StockService` uses its own repository. The stock is reduced, but the order is sometimes missing. Why?

### Solution

`StockService` works on another connection, so its change is committed at once. If the transaction is rolled back later, only the order disappears. Pass the `EntityManager` to the method, `reduce(tx, order.lines)`, and let it work with `tx.getRepository(Stock)`.

### Key points

- `forRootAsync` once, `forFeature` in each module, `synchronize` never in production.
- Load relations on purpose, and let the database count.
- In a transaction, use only the manager that you were given.
- Lock the row or use a constraint when a rule depends on a count.

### Questions

Question: Why is synchronize: true dangerous?
Answer: At each start TypeORM changes the tables to match the entities. A renamed or removed property drops the column with its data. Use migrations that are reviewed and run once per release.

Question: Two students get the last seat, although the code counts first. How do you repair it?
Answer: Put the count and the insert into one transaction and lock the course row, so the second request waits and then counts again. A conditional update of a counter column is another way.

Question: Part of the work in a transaction is stored although it was rolled back. What is the usual reason?
Answer: That part used an injected repository and not the transaction's entity manager, so it ran on another connection with its own commit. Pass the manager through all functions.

Question: Why should a controller not return entities?
Answer: The API then follows the table. New or private columns become public by accident, and a refactoring of the table breaks clients. An output DTO keeps the two apart.

## Authentication and authorization
Two questions for each request: who are you, and may you do this? In Nest, both are answered by guards.

### Signing in

```typescript
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async signIn(email: string, password: string) {
    const user = await this.users.findByEmail(email);
    const hash = user?.passwordHash ?? DUMMY_HASH;
    const correct = await argon2.verify(hash, password);
    if (!user || !correct) {
      throw new UnauthorizedException('Wrong email or password');
    }
    return {
      accessToken: await this.jwt.signAsync({ sub: user.id, role: user.role }),
    };
  }
}
```

Passwords are stored only as a slow hash with salt, here with Argon2. The message is the same for an unknown address and a wrong password. The check against a dummy hash makes both cases take equally long, so nobody can find out which addresses exist.

A **JWT** is a signed text with claims. `sub` is the user. It is readable for everybody who has it, so it contains no secrets. Set the module up with a short life:

```typescript
JwtModule.registerAsync({
  global: true,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    secret: config.getOrThrow('JWT_SECRET'),
    signOptions: { expiresIn: '15m' },
  }),
});
```

### A guard for everything

```typescript
export const Public = Reflector.createDecorator<boolean>({
  transform: () => true,
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const open = this.reflector.getAllAndOverride(Public, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (open) return true;
    const request = context.switchToHttp().getRequest();
    const [kind, token] = request.headers.authorization?.split(' ') ?? [];
    if (kind !== 'Bearer' || !token) throw new UnauthorizedException();
    try {
      const claims = await this.jwt.verifyAsync(token);
      request.user = { id: claims.sub, role: claims.role };
    } catch {
      throw new UnauthorizedException();
    }
    return true;
  }
}
```

Register it with `APP_GUARD`. Now every route needs a login, and open ones say so with `@Public()`. A new route is closed by default. The other way round, somebody will forget `@UseGuards` one day.

If you register `AuthGuard` and `RolesGuard` both with `APP_GUARD` in one module, they run in the order of the list. The first fills `request.user`, and the second reads it.

Many projects use the library Passport through `@nestjs/passport`. Its **strategies** cover many ways of signing in, for example with an outside account. For plain JWT, the guard above is short enough and has less hidden behavior.

### May this user do it?

Roles answer "may a teacher create courses". They do not answer "may **this** teacher change **this** course". A guard with roles lets every teacher change all courses. Check the owner in the service, best in the query itself:

```typescript
async update(id: number, teacherId: number, input: UpdateCourseDto) {
  const result = await this.courses.update({ id, teacherId }, input);
  if (result.affected === 0) throw new NotFoundException();
}
```

A stranger gets 404 and does not learn that the course exists. The id of the teacher comes from `request.user` and never from the body. This check is missing in many real services. The mistake is called **broken object level authorization**.

For complex rules, use a class with methods such as `canEdit(user, course)`, or a library such as CASL. Keep the rules in one place, and test them without HTTP.

### Ending a session

A JWT is checked without asking the database. This is fast, and it means that nobody can call it back. So make the access token short and add a **refresh token**: a long random value that is stored as a hash, exchanged for a new pair and used only once. If an old one is used again, it was probably stolen. Then end the whole family of tokens.

For a website on the same domain, a server-side session with an `HttpOnly` cookie is often simpler and can be ended at any time. Then you need CSRF protection for requests that change something. Tokens in `localStorage` can be read by any injected script.

### Further protection

- Limit attempts: `@nestjs/throttler` counts requests. `@Throttle({ default: { limit: 5, ttl: 60_000 } })` on the login route allows five per minute. With several copies of the app, use a shared storage.
- `app.use(helmet())` sets protective headers.
- `app.enableCors({ origin: ['https://app.example.com'] })` allows scripts of your website. It is a rule for browsers and no replacement for a login.
- Behind a proxy, set `trust proxy` of Express. Otherwise all users seem to have the same address, and they share one limit.

### Exercise

This guard should protect the profile page. Find the security hole: `const claims = this.jwt.decode(token); request.user = { id: claims.sub }; return true;`

### Solution

`decode` only reads the token and does not check the signature or the expiry. Anybody can write a token with `sub: 1` and is then user 1. Use `verifyAsync`, which throws for a wrong signature or an expired token. The case of a missing token is not handled either.

### Key points

- A global `AuthGuard` closes everything, and `@Public()` opens single routes.
- `verify` checks a token, and `decode` only reads it.
- Roles are not enough, so check the owner of each record in the query.
- Short access tokens, refresh tokens that work once, limits on login attempts.

### Questions

Question: How do you make sure that a new route is not public by mistake?
Answer: Register the authentication guard globally with APP_GUARD, so every route needs a login. Routes that are open carry an explicit decorator, which the guard reads with the Reflector.

Question: What is the difference between jwt.verify and jwt.decode?
Answer: verify checks the signature and the expiry and throws if they are wrong. decode returns the content without any check, so its result must never decide about access.

Question: Every teacher can edit every course. The roles guard works correctly. What is missing?
Answer: The check on the single record. The guard knows only the role. The service must include the teacher's id in the condition or compare it after loading.

Question: How do you sign out a user at once when you use JWT?
Answer: You cannot call back a JWT. Keep it short and revoke the refresh token. For an immediate effect, check a deny list or a token version of the user on each request, or use server-side sessions.

## Testing units and whole requests
The structure of Nest pays back in tests. Every dependency comes through the constructor, so every dependency can be replaced. The project template already contains **Jest** and **Supertest**.

### Unit tests without Nest

A service is a class. Often you need no framework at all:

```typescript
describe('PriceService', () => {
  const rates: Rates = { convert: async (cents) => cents * 2 };
  const service = new PriceService(rates);

  it('adds ten percent for late bookings', async () => {
    await expect(service.total({ cents: 1000, late: true })).resolves.toBe(2200);
  });

  it('refuses negative prices', async () => {
    await expect(service.total({ cents: -1, late: false })).rejects.toThrow(
      'negative',
    );
  });
});
```

The object `rates` is a **fake** that fulfills the interface. This is the fastest kind of test. Use it for everything with rules.

### The testing module

If a class has many dependencies, or if you want to test the wiring, build a small container:

```typescript
describe('EnrollmentsService', () => {
  let service: EnrollmentsService;
  const mail = { confirm: jest.fn() };

  beforeEach(async () => {
    mail.confirm.mockReset();
    const module = await Test.createTestingModule({
      providers: [
        EnrollmentsService,
        { provide: CoursesService, useValue: { findOne: () => ({ seats: 1 }) } },
        { provide: MailService, useValue: mail },
        {
          provide: getRepositoryToken(Enrollment),
          useValue: { countBy: jest.fn(async () => 1), save: jest.fn() },
        },
      ],
    }).compile();
    service = module.get(EnrollmentsService);
  });

  it('refuses a full course and sends no mail', async () => {
    await expect(service.enroll(1, 5)).rejects.toThrow(ConflictException);
    expect(mail.confirm).not.toHaveBeenCalled();
  });
});
```

`getRepositoryToken(Enrollment)` is the token behind `@InjectRepository(Enrollment)`.

Such mocks have a limit. `countBy` returns what you told it. If the real query is wrong, the test does not notice. So do not test database code with mocked repositories. Test it with a database.

### Whole requests

An **end-to-end test** starts the application and sends HTTP requests:

```typescript
describe('Courses (e2e)', () => {
  let app: INestApplication;
  const mail = { confirm: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MailService)
      .useValue(mail)
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  it('refuses a course without a title', () =>
    request(app.getHttpServer())
      .post('/courses')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ seats: 5 })
      .expect(400)
      .expect(({ body }) => expect(body.message[0]).toContain('title')));

  it('needs a login', () =>
    request(app.getHttpServer()).post('/courses').send({}).expect(401));
});
```

`overrideProvider` replaces one provider deep in the real application. There are also `overrideGuard`, `overridePipe`, `overrideInterceptor` and `overrideFilter`.

One trap: `main.ts` does not run in tests. If the `ValidationPipe` is set there, the test application has none, and invalid input passes. Put all these settings into one function, `configureApp(app)`, and call it in both places. Or register them with `APP_PIPE` in the module.

A global guard that was registered with `useClass` cannot be replaced directly. Register it with `{ provide: APP_GUARD, useExisting: AuthGuard }` and list `AuthGuard` as a provider. Then `overrideProvider(AuthGuard)` works. It is better, though, to leave the guard on and make real tokens for the tests.

### A database for tests

Start the same database as in production in a container, run the migrations once, and give each test clean data: empty the tables before each test, or create your own records with random names and look only at those. SQLite in place of PostgreSQL behaves differently with types, locks and constraints. Tests that share data must not run in parallel files, or each file needs its own schema.

### How much of which

| Kind | Checks | Number |
|---|---|---|
| unit | rules, limits, calculations | many |
| with a database | queries, constraints, transactions | some |
| end-to-end | routes, validation, access, wiring | the main path and the refusals of each route |

Do not test that a controller calls its service. Such a test copies the line it checks. The end-to-end test covers it.

### Exercise

All e2e tests pass, but after a test run Jest reports that it did not exit, and hangs. What is the usual reason?

### Solution

Something is still open: the server, a pool of database connections, a Redis client or a timer. Call `await app.close()` in `afterAll`. If it still hangs, a provider opens a connection and does not close it. Add `onModuleDestroy` there. This is useful in production too, because the same leak would delay each shutdown. The option `--detectOpenHandles` of Jest helps to find the place.

### Key points

- Test rules with plain objects, without the container.
- `overrideProvider` replaces only what lies outside of your system.
- Settings from `main.ts` are missing in tests, so share them in a function.
- Queries, locks and constraints need a real database.

### Questions

Question: Validation works in the running app but not in the e2e test. Why?
Answer: The ValidationPipe is registered in main.ts, which the test does not run. Move the setup into a shared function or register the pipe with APP_PIPE.

Question: What does overrideProvider do?
Answer: It replaces the provider with a given token in the testing module before it is compiled. The rest of the application stays real, so you can, for example, swap only the mail client.

Question: When is mocking a repository the wrong choice?
Answer: When the query itself is what can be wrong. The mock returns what the test says, so a bad condition, a missing relation or a lock problem stays hidden. Use a real database for that.

Question: How do you inject a fake for @InjectRepository(Course)?
Answer: Provide it under getRepositoryToken(Course) with useValue. That function gives the token that the decorator uses.
