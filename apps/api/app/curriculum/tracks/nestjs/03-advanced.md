---
title: In depth
level: advanced
---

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

### Key points

- Every class that depends on it, directly or through others, also becomes request-scoped.

### Questions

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

### Key points

- It lets the app start but keeps the tight coupling and an undefined creation order.

### Questions

Question: Why is forwardRef usually not a real fix for two services that depend on each other?
Answer: It lets the app start but keeps the tight coupling and an undefined creation order. Move the shared logic into a third service, or let one side publish an event that the other handles.
