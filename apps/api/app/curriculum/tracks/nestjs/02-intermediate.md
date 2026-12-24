---
title: Going further
level: intermediate
---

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

### Key points

- A guard knows which handler and class will run, so it can read the required roles from their decorators.

### Questions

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

### Key points

- Interfaces are removed when TypeScript is compiled, so there is nothing to look up at runtime.

### Questions

Question: You want to inject something by its interface and Nest cannot do it. Why, and what do you use instead?
Answer: Interfaces are removed when TypeScript is compiled, so there is nothing to look up at runtime. Use a token such as a symbol with Inject, or an abstract class.
