---
title: NestJS
group: frameworks
summary: Structure Node.js servers with modules, dependency injection, pipes and guards.
aliases: Nest.js, Nest JS
---

# Basic

## Modules, controllers and providers
NestJS gives a Node.js server a fixed structure in TypeScript. A controller receives requests and returns answers. A provider, usually a service, holds the business logic. A module groups the two for one topic and says what it shares. Nest creates the objects and passes them into constructors, so a controller never writes `new TasksService()`. This makes parts easy to replace in tests. A provider is private to its module by default. To use it elsewhere, list it in `exports` and import the module there. Under the surface, Nest runs on Express by default, or on Fastify.

```typescript
@Injectable()
export class TasksService {
  private tasks = [{ id: 1, title: 'Plan the week' }];
  findOne(id: number) {
    return this.tasks.find((t) => t.id === id);
  }
}

@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    const task = this.tasks.findOne(id);
    if (!task) throw new NotFoundException();
    return task;
  }
}

@Module({
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}
```

Question: Another module wants to use TasksService and Nest says it cannot resolve the dependency. What should you do?
Answer: Export the service from its own module and import that module in the other one. Providers are private to their module unless they are exported.

## Pipes validate the input
A pipe works on a value before it reaches your method. It can convert it, such as text to a number, or reject it. For JSON bodies, write a DTO class with validation decorators and turn on the `ValidationPipe`. It must be a class, not an interface, because interfaces are gone after TypeScript is compiled and Nest needs something to read at runtime. A bad body then gets status 400 before your code runs.

Turn on `whitelist`, so that unknown fields are removed. Without it, a client could send `isAdmin` along with the normal fields and your code may pass it on to the database.

```typescript
export class CreateUserDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(2)
  name: string;
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }
}

// main.ts
app.useGlobalPipes(
  new ValidationPipe({ whitelist: true, transform: true }),
);
```

Question: Why must a DTO be a class and not an interface?
Answer: Interfaces exist only for the TypeScript compiler and disappear at runtime. The validation pipe needs a real class with its decorators to know the rules.

# Intermediate

## The order of the request lifecycle
A request passes several layers, and each has one job. Middleware comes first and works with the raw request. Guards decide if the request may continue. Interceptors wrap the handler and can change or measure the result. Pipes check the arguments just before the handler runs. Exception filters turn errors into responses.

The order explains many bugs. Guards run before pipes, so a guard sees input that is not validated yet. A guard also knows which handler will run, so it can read a role from a decorator, which middleware cannot do easily. If you register a guard globally with `useGlobalGuards`, it is created outside of the container and cannot have injected services. Register it as an `APP_GUARD` provider instead.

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

@Module({ providers: [{ provide: APP_GUARD, useClass: RolesGuard }] })
export class AuthModule {}
```

Question: Why is a guard a better place for a role check than middleware?
Answer: A guard knows which handler and class will run, so it can read the required roles from their decorators. Middleware sees only the raw request and does not know the target handler.

## Custom providers and test doubles
A provider does not have to be a class that Nest creates. With `useValue` you give a ready object, with `useFactory` you build one from other providers, and with `useClass` you choose an implementation. The name you ask for is called a token. TypeScript interfaces do not exist at runtime, so they cannot be tokens. Use a constant with `@Inject()`, or an abstract class.

The same idea makes tests simple. The testing module builds the container, and `overrideProvider` replaces the real mail or payment client with a fake. A factory may be async, and Nest waits for it before the app starts. That fits a database connection.

```typescript
export const RATES = Symbol('RATES');

@Module({
  providers: [
    {
      provide: RATES,
      inject: [ConfigService],
      useFactory: async (config: ConfigService) =>
        connectToRates(config.getOrThrow('RATES_URL')),
    },
    PriceService,
  ],
})
export class PriceModule {}

// in a test
const moduleRef = await Test.createTestingModule({ imports: [PriceModule] })
  .overrideProvider(RATES)
  .useValue({ get: () => 1.1 })
  .compile();
```

Question: You want to inject something by its interface and Nest cannot do it. Why, and what do you use instead?
Answer: Interfaces are removed when TypeScript is compiled, so there is nothing to look up at runtime. Use a token such as a symbol with Inject, or an abstract class.

# Advanced

## Injection scopes and their cost
Providers are singletons by default: one instance serves every request. That is fast and usually right, but it means a field must never hold data of one user. With request scope, Nest creates a new instance for each request. The scope spreads upward. A controller that uses a request-scoped service becomes request-scoped too, and so does everything between them. One small logger with this scope can cause hundreds of objects to be built per request.

For values such as a request id or a tenant, `AsyncLocalStorage` from Node.js is often the better tool. Middleware stores the value once, and singletons can read it anywhere in the same chain of async calls. Also, code that runs without a request, such as scheduled jobs, does not fit well with request-scoped providers.

```typescript
import { AsyncLocalStorage } from 'node:async_hooks';

export const requestStore = new AsyncLocalStorage<{ requestId: string }>();

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    requestStore.run({ requestId: randomUUID() }, () => next());
  }
}

@Injectable()
export class AppLogger {
  info(message: string) {
    const requestId = requestStore.getStore()?.requestId;
    process.stdout.write(JSON.stringify({ requestId, message }) + '\n');
  }
}
```

Question: Why can one request-scoped provider slow down a large part of the app?
Answer: Every class that depends on it, directly or through others, also becomes request-scoped. Nest must then build all of them again for each request instead of using single shared instances.

## Module boundaries and circular dependencies
Two services that need each other form a circle, and Nest cannot create either one first. `forwardRef` can make it start, but the order in which the constructors run is then not defined, and the design problem stays. A circle usually means that some logic belongs in a third service, or that one side should only announce what happened. If orders publish an event and mail listens to it, orders no longer need to know about mail.

Be careful with in-process events. They are lost if the process stops, and a listener may run before the transaction has been committed. For steps that must happen, write the event to a table in the same transaction and let a worker deliver it. Also avoid making every module `@Global()`, because hidden dependencies make later splitting hard.

```typescript
@Injectable()
export class OrdersService {
  constructor(private readonly db: Database) {}

  async place(dto: PlaceOrderDto) {
    return this.db.transaction(async (tx) => {
      const order = await tx.orders.insert(dto);
      await tx.outbox.insert({
        type: 'order.placed',
        payload: { orderId: order.id },
      });
      return order;
    });
  }
}
```

Question: Why is forwardRef usually not a real fix for two services that depend on each other?
Answer: It lets the app start but keeps the tight coupling and an undefined creation order. Move the shared logic into a third service, or let one side publish an event that the other handles.
