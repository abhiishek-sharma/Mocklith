---
title: Services, injection and RxJS
level: intermediate
---

## Services and the inject function
Two components need the same cart. One page adds items, and the header shows their number. If each component keeps its own list, they disagree. If a component also talks to the server and stores things in the browser, it becomes long and hard to test. The answer to both problems is a **service**: a class for data and work that does not belong to one screen.

```typescript
import { Injectable, computed, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly _items = signal<string[]>([]);

  readonly items = this._items.asReadonly();
  readonly count = computed(() => this._items().length);

  add(item: string) {
    this._items.update((all) => [...all, item]);
  }
}
```

`@Injectable` tells Angular that it may create this class and hand it out. `providedIn: 'root'` means: one instance for the whole app. The writable signal is private, so other classes can read the items but must call `add` to change them.

### Asking for a service

```typescript
@Component({
  selector: 'app-buy-button',
  template: `<button (click)="cart.add(product())">Buy</button>`,
})
export class BuyButton {
  protected readonly cart = inject(CartService);
  readonly product = input.required<string>();
}

@Component({
  selector: 'app-cart-badge',
  template: `Cart ({{ cart.count() }})`,
})
export class CartBadge {
  protected readonly cart = inject(CartService);
}
```

No component writes `new CartService()`. It asks with `inject`, and Angular gives it the instance. This is **dependency injection**, short DI: a class says what it needs and something else supplies it. The supplier is called an **injector**. When the first component asks, the injector creates the service, keeps it, and gives the same object to everybody who asks later.

So a click on "Buy" changes the badge in the header, although neither component knows the other. The badge reads a signal of the shared service, and the signal tells its readers.

`protected` means that the template may use the field, but other classes may not.

### Why not simply import an object

You could export one `cart` object from a file and import it everywhere. DI gives you three things more.

- **Tests can replace it.** A test tells the injector to hand out a fake `CartService`, and the component is not changed.
- **The implementation can be chosen.** The app may use another class for a shop without internet, in one place.
- **The lifetime is controlled.** A service can live as long as the app, as long as one page, or as long as one component. On a server, each request gets its own.

A service with `providedIn: 'root'` that nobody asks for is left out of the built files. This is called **tree shaking**.

### Services that use services

```typescript
@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly cart = inject(CartService);
  private readonly log = inject(LogService);

  finish() {
    this.log.info(`Ordering ${this.cart.count()} items`);
  }
}
```

The injector builds the chain for you. If two services ask for each other, Angular stops with a circular dependency error. Then move the shared part into a third service.

### Where inject may be called

`inject` works only in an **injection context**: while Angular is creating a class, that is in field values and the constructor, in the functions that Angular calls for you such as route guards and factories, or in functions called from there. In a click handler or after an `await`, it throws an error. Ask for the service in a field, and use the field later.

If you must call it later, keep the injector: `runInInjectionContext(this.injector, () => ...)`, where `injector = inject(Injector)`.

Older code lists dependencies in the constructor: `constructor(private cart: CartService) {}`. The result is the same, and you can use both. `inject` works in functions too, and it makes classes that extend others simpler, because a child class no longer passes everything on to `super`.

### The shorter decorator

Angular 22 added `@Service()`, which means the same as `@Injectable({ providedIn: 'root' })`. A class with it must use `inject` and not constructor parameters. The CLI creates it in new projects. This course writes `@Injectable`, because it works in every version and you will meet it everywhere.

### What belongs in a service

Put data access, shared state, calculations with business rules, and access to browser features there. Leave in the component what is about display: which tab is open, what a click does. A good test is this question: would another screen need it, or would you want to test it without a page? If yes, it is a service or a plain function.

### Exercise

Write a `ToastService` for short messages. `show(text)` adds a message with a new id, and after 4 seconds the message disappears. Other classes can read the list but not change it. Then say how a component shows the messages.

### Solution

```typescript
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private readonly _toasts = signal<{ id: number; text: string }[]>([]);
  readonly toasts = this._toasts.asReadonly();

  show(text: string) {
    const id = this.nextId++;
    this._toasts.update((all) => [...all, { id, text }]);
    setTimeout(() => this.remove(id), 4000);
  }

  remove(id: number) {
    this._toasts.update((all) => all.filter((t) => t.id !== id));
  }
}
```

One component in the root template injects the service and shows `toasts()` with `@for`, tracked by `id`. Any other class calls `inject(ToastService).show('Saved')`, with the injection done in a field.

### Key points

- A service holds shared data and work that is not about display.
- `providedIn: 'root'` gives one instance for the app and allows tree shaking.
- `inject` works only in an injection context, such as field values and constructors.
- DI makes parts replaceable, most of all in tests.
- Give out read-only signals and change data through methods.

### Questions

Question: What is dependency injection, and what is it good for in Angular?
Answer: A class asks for what it needs and does not create it. An injector creates the objects and hands them out. So many classes can share one instance, tests can supply a fake, and the lifetime of an object is decided in one place.

Question: You call inject inside a click handler and get an error. Why?
Answer: inject works only in an injection context, that is while Angular creates the class or runs functions such as guards and factories. A click comes later. Inject the service in a field and use the field in the handler.

Question: What does providedIn root do?
Answer: It registers the service with the root injector, so the whole app shares one instance, created at first use. If no code asks for the service, the build can remove it.

Question: How do two components far apart share state?
Answer: Both inject the same root service, which holds the state in signals. One calls a method that changes it, and the other reads the signal in its template and is updated. Neither has to know the other.

## Providers, tokens and the injector tree
So far, one class was asked for and the same class was handed out, once per app. Real projects need more: a setting that is no class, another implementation in tests, or a separate instance for each page. For this you give the injector a rule, called a **provider**. A provider joins a **token**, the thing that is asked for, with a recipe for the value.

| Provider | Meaning |
|---|---|
| `CartService` | short for the next line with the same class twice |
| `{ provide: A, useClass: B }` | who asks for A gets an instance of B |
| `{ provide: A, useValue: x }` | who asks for A gets this ready value |
| `{ provide: A, useFactory: () => ... }` | a function makes the value and may call `inject` |
| `{ provide: A, useExisting: B }` | A is a second name for the instance of B |

With `useClass`, asking for A and for B gives two objects. With `useExisting`, it gives one. This difference is a common interview question.

### Tokens for things that are not classes

A TypeScript interface or a string type does not exist when the program runs, so it cannot be a token. Create an `InjectionToken`.

```typescript
export interface ShopConfig {
  apiUrl: string;
  currency: string;
}

export const SHOP_CONFIG = new InjectionToken<ShopConfig>('shop config', {
  providedIn: 'root',
  factory: () => ({ apiUrl: '/api', currency: 'EUR' }),
});
```

`inject(SHOP_CONFIG)` returns a value of the type `ShopConfig`. The factory gives a default. The text is only for error messages. To change the value for the whole app, add a provider in `app.config.ts`:

```typescript
export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    { provide: SHOP_CONFIG, useValue: { apiUrl: '/v2', currency: 'USD' } },
    { provide: LogService, useClass: RemoteLogService },
  ],
};
```

`provideRouter` and similar functions simply return a group of providers.

With `multi: true`, several providers for one token are collected into a list. Angular uses this for things that many parts add to, such as start-up code or form validators.

### The injectors form a tree

There is not one injector but many. When a component asks for something, Angular searches in two rounds.

1. **Element injectors.** It looks at the providers of the component itself, then of its parent, and so on up to the root component.
2. **Environment injectors.** It looks at the injector of the lazy route, if there is one, then at the root injector of the app.

The first match wins. If there is none, you get `NullInjectorError: No provider for ...`.

This program shows the rule with a tiny model of a tree.

```typescript
class Injector {
  private made = new Map<string, object>();
  constructor(
    private recipes: Record<string, () => object>,
    private parent?: Injector,
  ) {}

  get(token: string): object {
    if (this.made.has(token)) return this.made.get(token)!;
    if (this.recipes[token]) {
      this.made.set(token, this.recipes[token]());
      return this.made.get(token)!;
    }
    if (this.parent) return this.parent.get(token);
    throw new Error(`No provider for ${token}`);
  }
}

const makeCart = () => ({ items: [] });
const root = new Injector({ cart: makeCart });
const header = new Injector({}, root);
const checkout = new Injector({ cart: makeCart }, root);

console.log(header.get('cart') === root.get('cart'));
console.log(checkout.get('cart') === root.get('cart'));
```

Output:
```text
true
false
```

`checkout` has its own recipe, so it gets a second cart. The header finds none and goes up.

### Providing a service in a component

```typescript
@Component({
  selector: 'app-order-form',
  providers: [OrderDraft],
  imports: [AddressStep, PaymentStep],
  template: `<app-address-step /> <app-payment-step />`,
})
export class OrderForm {}
```

Each `OrderForm` gets its own `OrderDraft`, shared with all components below it. When the form is destroyed, so is the draft, and its `ngOnDestroy` runs. This is right for the state of one page or one widget, for example two editors side by side.

It is also the source of a well-known bug. Someone sees "No provider", or simply copies code, and adds a root service to the `providers` of a component. Now this part of the page has a second cart. Nothing fails, but the header stays at zero. Whenever two parts do not share data as expected, look for a provider list between them.

`viewProviders` is like `providers`, but components projected from outside do not see them.

### Controlling the search

`inject` takes options as the second argument:

| Option | Effect |
|---|---|
| `{ optional: true }` | returns `null` when nothing is found |
| `{ self: true }` | looks only at this element |
| `{ skipSelf: true }` | starts at the parent |
| `{ host: true }` | stops at the component that owns the template |

`skipSelf` with `optional` helps a nested menu to find the menu around it. Older code uses the decorators `@Optional()`, `@Self()`, `@SkipSelf()` and `@Host()`.

### Providers for a route

A route can have `providers: [ReportService]`. The service is then created for this route and its children, and code that is used only there is loaded with them. Note that by default Angular keeps such an injector after the user leaves the route, so the state is still there on the next visit.

### Exercise

An app has `abstract class KeyStore` with `save(key, value)`. In the browser it should use `BrowserKeyStore`, and in tests a version that only keeps a `Map`. Write the providers for both, and say why `KeyStore` can be a token here although an interface could not.

### Solution

```typescript
// app.config.ts
const appProvider = { provide: KeyStore, useClass: BrowserKeyStore };

// in a test
const memory = new Map<string, string>();
const testProvider = {
  provide: KeyStore,
  useValue: { save: (k: string, v: string) => memory.set(k, v) },
};
```

An abstract class remains in the JavaScript as a class, so it can serve as a key at run time. An interface is removed by the compiler. The test version needs no class at all: any object with the right methods will do.

### Key points

- A provider joins a token with a recipe: class, value, factory or another token.
- Use `InjectionToken` for settings, functions and interfaces.
- The search goes up through the elements, then through the route and root injectors.
- A service in the `providers` of a component exists once for each instance of that component.
- Data that is not shared as expected often means a second provider.

### Questions

Question: What is the difference between useClass and useExisting?
Answer: useClass creates a new instance of the given class for the token. useExisting makes the token a second name for another token, so both return the same object. Use useExisting when an old and a new name must share one instance.

Question: Two components use CartService but see different data. How is this possible with providedIn root?
Answer: One of them, or a component above it, lists CartService in its providers. The search starts at the element and stops there, so this part of the tree gets its own instance. Remove the extra provider.

Question: Why do you need an InjectionToken for a configuration object?
Answer: The injector needs a key that exists at run time. An interface disappears when TypeScript is compiled, so it cannot be the key. An InjectionToken is an object that serves as the key and carries the type of the value.

Question: When would you provide a service in a component and not in root?
Answer: When the state belongs to that part of the page and should end with it, such as the draft of a form or the state of an editor that can appear twice. Each instance of the component gets its own service, which is destroyed with it.

Question: What does NullInjectorError mean?
Answer: Angular searched all injectors from the element up to the root and found no provider for the token. Often a service has no providedIn, or a provider function such as provideRouter is missing in the app configuration or in the test.

## Observables, observers and subscriptions
A promise gives one value, once. But many things in an app give several values over time: keys in a search field, messages from a socket, the present route, a request that reports its progress. **RxJS** is a library for such streams, and Angular uses it for HTTP, routing and forms. Its central type is the **Observable**: a description of values that will arrive.

"Description" is meant literally. An Observable does nothing until someone calls `subscribe`. A small version of the class makes this clear, so here is one to run.

```typescript
class MiniObservable<T> {
  constructor(private start: (next: (v: T) => void) => () => void) {}

  subscribe(next: (v: T) => void) {
    const stop = this.start(next);
    return { unsubscribe: stop };
  }

  map<R>(change: (v: T) => R) {
    return new MiniObservable<R>((next) =>
      this.start((value) => next(change(value))),
    );
  }
}

const numbers = new MiniObservable<number>((next) => {
  console.log('started');
  next(1);
  next(2);
  return () => console.log('stopped');
});

const doubled = numbers.map((n) => n * 2);
console.log('nothing has happened yet');
const subscription = doubled.subscribe((n) => console.log('got', n));
subscription.unsubscribe();
```

Output:
```text
nothing has happened yet
started
got 2
got 4
stopped
```

An Observable is little more than a function that starts the work and returns a way to stop it. `map` does not change `numbers`. It builds a new Observable that will use `numbers` later. The real library adds errors, an end, safety and many operators.

### The contract

A subscriber can give three functions. Together they are the **observer**.

```typescript
const subscription = this.http.get<User[]>('/api/users').subscribe({
  next: (users) => this.users.set(users),
  error: (err) => this.message.set('Could not load users'),
  complete: () => console.log('finished'),
});
```

- `next` runs for each value, zero or more times.
- `error` runs at most once and ends the stream.
- `complete` runs at most once and ends the stream.

After `error` or `complete`, nothing more comes. An HTTP request sends one value and completes. A stream of clicks never completes. If you give no `error` function, a failure is reported as an uncaught error in the console.

### Stopping

`subscribe` returns a **Subscription**. Its `unsubscribe()` stops the work: a timer is cleared, a listener is removed, and a running HTTP request is cancelled in the browser. A stream that completes cleans up by itself. A stream that does not must be stopped, or it keeps running after the component is gone. A later lesson shows how to do this without effort.

### Cold and hot

A **cold** Observable starts its own work for each subscriber. `http.get(...)` is cold: two subscriptions send two requests, and no subscription sends none. A forgotten `subscribe` is why a "save" button may do nothing at all.

A **hot** source exists on its own, and subscribers listen in. Clicks happen whether or not someone listens. Who subscribes late has missed the earlier ones.

### Making Observables

| Function | Gives |
|---|---|
| `of(1, 2, 3)` | these values, then completes |
| `from(list)` | the items of an array, or the result of a promise |
| `interval(1000)` | 0, 1, 2 and so on, one each second |
| `timer(500)` | one value after half a second |
| `fromEvent(button, 'click')` | events of an element |
| `EMPTY` | completes at once without a value |
| `throwError(() => new Error('x'))` | an error at once |
| `defer(() => ...)` | an Observable made new for each subscriber |

`of([1, 2])` sends one array. `from([1, 2])` sends two numbers. `from(fetch(url))` is not lazy, because the promise has already started. `defer(() => fetch(url))` waits for the subscription.

By convention, names of Observables end with a dollar sign, such as `users$`.

### To and from promises

`await firstValueFrom(user$)` gives the first value as a promise and then unsubscribes. `lastValueFrom` waits for the end. If the stream ends without a value, both throw an error, unless you give a `defaultValue`. This is convenient in an async method that saves something and then goes to another page.

### Observable, promise or signal

| Question | Promise | Observable | Signal |
|---|---|---|---|
| Values | one | any number | always has a present value |
| Starts | at once | at `subscribe` | no start |
| Can be cancelled | no | yes | not needed |
| Good for | one result | events and timing | state on the screen |

Signals hold state. Observables describe events. In modern Angular, a component keeps its state in signals and uses RxJS where time matters: waiting, cancelling, retrying, combining.

### Exercise

What does this program print with the mini class above, if a second line `doubled.subscribe((n) => console.log('B', n));` is added at the end? Is the source cold or hot?

### Solution

```text
started
B 2
B 4
```

These lines come after the earlier output. "started" is printed again, because each subscription calls the start function anew. So the source is cold. "stopped" does not appear a second time, because nobody unsubscribed.

### Key points

- An Observable is lazy: nothing happens before `subscribe`.
- `next` can come many times, `error` or `complete` once, and then nothing more.
- Cold sources work once for each subscriber. Hot sources are shared.
- `unsubscribe` stops the work and cancels an HTTP request in the browser.
- `firstValueFrom` turns a stream into a promise.

### Questions

Question: What are the main differences between a promise and an Observable?
Answer: A promise starts at once, gives one result and cannot be cancelled. An Observable starts at subscribe, can send many values, can be stopped by unsubscribing, and has operators for time and combination.

Question: What is the difference between a cold and a hot Observable?
Answer: A cold one creates its work for each subscriber, so two subscribers to an HTTP call send two requests. A hot one shares a source that exists independently, such as clicks or a Subject, and late subscribers miss earlier values.

Question: Does unsubscribing from an HTTP request undo the work on the server?
Answer: No. The browser aborts the request and the app ignores any answer, but the server may already have received and handled it. For reading this does not matter. For writing you must not assume that nothing happened.

Question: What is the difference between of([1, 2]) and from([1, 2])?
Answer: of sends each argument as a value, so here one array. from goes through an array, a promise or another iterable and sends each item, so here the numbers 1 and 2.

## Operators you use every day
An operator is a function that takes a stream and returns a new one. You join operators with `pipe`, and the values run through from top to bottom.

```typescript
const names$ = this.users$.pipe(
  filter((users) => users.length > 0),
  map((users) => users.map((user) => user.name)),
  tap((names) => console.log('names', names)),
);
```

`pipe` changes nothing in `users$` and starts nothing. If you call `users$.pipe(...)` and do not use the result, the code has no effect.

### Reading a marble diagram

Streams are drawn on a line. Each sign is a moment, a letter is a value, `|` is the end and `#` is an error.

```text
source        a--b--c---|
map(upper)    A--B--C---|
filter(not b) a-----c---|
```

### The everyday list

| Operator | What it does |
|---|---|
| `map(f)` | changes each value |
| `filter(f)` | lets matching values through |
| `tap(f)` | runs code, passes the value on unchanged |
| `take(n)` | the first n values, then completes |
| `first()` | the first value, an error if there is none |
| `skip(n)` | leaves out the first n |
| `startWith(x)` | sends x first |
| `scan(f, start)` | running result, like `reduce` but sends each step |
| `distinctUntilChanged()` | leaves out a value equal to the one before |
| `debounceTime(ms)` | waits for a pause, then sends the last value |
| `throttleTime(ms)` | sends a value, then ignores others for a time |
| `delay(ms)` | sends everything later |
| `finalize(f)` | runs code when the stream ends or is stopped |

`tap` is for side effects that do not change the data, such as logging. `finalize` runs after completion, after an error and after unsubscribing, so it is the right place to hide a loading sign.

`distinctUntilChanged` compares with `===`. For objects, give a comparison or a key: `distinctUntilKeyChanged('id')`.

### Debounce or throttle

For a search field you want one request when the user pauses. That is **debounce**: each new key restarts the waiting time. For scrolling or moving the mouse you want regular updates while it goes on. That is **throttle**.

```text
source            a-b-c-----------d---|
debounceTime(4)   --------c-----------(d|)
throttleTime(3)   a---c-----------d---|
```

After the pause, only `c` came through debounce. When the source completes, debounce sends the waiting value at once.

### Joining several streams

| Function | Sends | When it completes |
|---|---|---|
| `combineLatest({ a: a$, b: b$ })` | the latest of all, at each change of one | when all have |
| `forkJoin({ a: a$, b: b$ })` | once, the last value of each | after that |
| `merge(a$, b$)` | every value of both as it comes | when all have |
| `concat(a$, b$)` | first all of a, then all of b | after the last |
| `zip(a$, b$)` | pairs: first with first, second with second | when one runs out |
| `a$.pipe(withLatestFrom(b$))` | when a sends, together with the latest b | with a |

`forkJoin` fits several HTTP requests that a page needs together. `combineLatest` fits filters: text, category and page number, each changing on its own.

```typescript
const page$ = forkJoin({
  user: this.http.get<User>('/api/me'),
  orders: this.http.get<Order[]>('/api/orders'),
});
```

There are two traps. `combineLatest` sends nothing until **every** source has sent at least one value, so a silent filter blocks the page. Give it a `startWith`. `forkJoin` needs every source to **complete**. With a stream that never ends, such as the route parameters, it waits forever. If one source ends without a value, `forkJoin` completes without a result. If one fails, the whole result is an error.

### An example with scan

This small model shows what `scan` does to a stream of events. An array stands for the stream.

```typescript
type Action = { type: 'add' | 'remove'; name: string };

const actions: Action[] = [
  { type: 'add', name: 'tea' },
  { type: 'add', name: 'milk' },
  { type: 'remove', name: 'tea' },
];

let state: string[] = [];
for (const action of actions) {
  state =
    action.type === 'add'
      ? [...state, action.name]
      : state.filter((name) => name !== action.name);
  console.log(state.join(', '));
}
```

Output:
```text
tea
tea, milk
milk
```

With RxJS, the loop body is the function of `scan`, and each printed line is one value of the resulting stream. This is the idea behind state libraries such as NgRx: a stream of actions becomes a stream of states.

### Order matters

`take(1), filter(isReady)` takes the first value and then perhaps throws it away, so nothing may come. `filter(isReady), take(1)` waits for the first ready value. `distinctUntilChanged` belongs after `debounceTime`: typing a letter and deleting it then causes no new search. Read a pipe from the top and ask at each line what still gets through.

### Exercise

A price field sends its text at each key press. Build `price$`: wait for a pause of 300 ms, turn the text into a number, leave out what is not a number, and leave out a repeated value. In which order do the operators stand?

### Solution

```typescript
const price$ = this.priceField.valueChanges.pipe(
  debounceTime(300),
  map((text) => Number(text)),
  filter((price) => !Number.isNaN(price)),
  distinctUntilChanged(),
);
```

The debounce stands first, so that the other steps run once for each pause. The comparison stands last and compares numbers. "5" and "5.0" are then the same price. Note that `Number('')` is 0, so handle the empty text separately if it should mean "no price".

### Key points

- `pipe` returns a new stream and starts nothing.
- `debounceTime` waits for a pause, and `throttleTime` limits the rate.
- `combineLatest` needs a first value from every source, and `forkJoin` needs every source to complete.
- `tap` is for side effects, and `finalize` runs at every kind of end.
- The order of operators changes the result.

### Questions

Question: What is the difference between combineLatest and forkJoin?
Answer: combineLatest sends a combination each time one source changes, after all have sent one value. forkJoin waits until all sources complete and sends their last values once. Use forkJoin for parallel requests and combineLatest for values that keep changing.

Question: Your page with combineLatest stays empty. What do you check first?
Answer: Whether each source has sent a value. One silent stream, such as a form field that nobody has touched, blocks the result. Add startWith with a first value to it.

Question: When do you use debounceTime and when throttleTime?
Answer: Debounce when only the final value matters, such as a search text after the user stops typing. Throttle when you want regular updates during a long action, such as the position while scrolling.

Question: Why does `take(1)` before `filter` often give nothing?
Answer: take(1) lets only the first value through and completes. If the filter then rejects that value, nothing is left. Put the filter first, then take the first value that passes.

## Flattening operators and error handling
Often one stream starts another. Each search text starts a request, each click on "Save" starts a save. If you write `map((text) => this.http.get(...))`, you get a stream of Observables, which nobody subscribes to. You need an operator that subscribes to the inner stream and sends its values on. There are four, and they differ in one question: **what happens when a new value comes while the inner stream is still running?**

| Operator | With a new value | Typical use |
|---|---|---|
| `switchMap` | stops the old inner stream, starts the new one | search, details of the selected item |
| `concatMap` | puts it in a queue | saves that must stay in order |
| `mergeMap` | runs both at the same time | independent work, such as uploads |
| `exhaustMap` | ignores the new value | a login or pay button |

This program plays the four rules with a fake clock. Three values come at the times 0, 10 and 20, and each inner job takes 15.

```typescript
const arrivals = [
  { name: 'a', at: 0 },
  { name: 'b', at: 10 },
  { name: 'c', at: 20 },
];
const DURATION = 15;

function play(kind: 'switch' | 'concat' | 'merge' | 'exhaust') {
  let jobs: { name: string; end: number }[] = [];
  for (const { name, at } of arrivals) {
    const busyUntil = Math.max(0, ...jobs.map((job) => job.end));
    if (kind === 'exhaust' && busyUntil > at) continue;
    if (kind === 'switch') jobs = jobs.filter((job) => job.end <= at);
    const start = kind === 'concat' ? Math.max(at, busyUntil) : at;
    jobs.push({ name, end: start + DURATION });
  }
  return jobs.map((job) => `${job.name}@${job.end}`).join(' ');
}

for (const kind of ['switch', 'concat', 'merge', 'exhaust'] as const) {
  console.log(kind.padEnd(8), play(kind));
}
```

Output:
```text
switch   c@35
concat   a@15 b@30 c@45
merge    a@15 b@25 c@35
exhaust  a@15 c@35
```

With `switch`, only the last one finishes. With `exhaust`, `b` is lost, because `a` was still running at time 10.

### A search that works

```typescript
@Component({
  selector: 'app-product-search',
  imports: [ReactiveFormsModule, AsyncPipe],
  template: `
    <input [formControl]="text" aria-label="Search products" />
    @for (product of results$ | async; track product.id) {
      <p>{{ product.name }}</p>
    }
  `,
})
export class ProductSearch {
  private readonly api = inject(ProductApi);
  readonly text = new FormControl('', { nonNullable: true });

  readonly results$ = this.text.valueChanges.pipe(
    debounceTime(300),
    distinctUntilChanged(),
    switchMap((text) =>
      this.api.search(text).pipe(catchError(() => of([]))),
    ),
  );
}
```

`switchMap` solves a real problem here, a **race**. Without it, the slow answer for "la" could arrive after the fast answer for "lamp" and replace it. Now the old request is cancelled.

For saving, `switchMap` is a mistake. A quick second save cancels the first in the browser, while the server may or may not have done it. Use `concatMap` for changes that must all happen in order, and `exhaustMap` for an action that must not be started twice.

`mergeMap` takes a limit as second argument: `mergeMap(upload, 3)` runs at most three at the same time. `concatMap` is the same with a limit of one.

### Where to catch errors

An error ends a stream. `catchError` replaces the failed stream with another one that you return. Where you put it decides what survives.

- **Inside** the flattening operator, as above, one failed request gives an empty list, and the search goes on.
- **Outside**, at the end of the outer pipe, the error has already ended the outer stream. The user sees an empty list once, and the search field is dead from then on.

This is one of the most frequent RxJS bugs, and it is asked in interviews.

If the caller must know about the problem, change the error and throw it again: `catchError((err) => throwError(() => new Error('Could not load orders')))`. Do not swallow errors silently. An empty list that means "failed" looks the same as one that means "nothing found". A better inner result says which: `of({ kind: 'failed' as const })`.

### Trying again

```typescript
this.http.get<Rate[]>('/api/rates').pipe(
  timeout(5000),
  retry({ count: 2, delay: (error, attempt) => timer(1000 * attempt) }),
  catchError(() => of(this.lastRates)),
);
```

`retry` subscribes to the source again. Because an HTTP Observable is cold, this sends a new request. The delay grows with each attempt. Retry only requests that may safely run twice, such as reading, and only for problems that may go away, such as a lost connection. A "not found" stays not found.

### Nested subscriptions

```typescript
// avoid
this.route.params.subscribe((params) => {
  this.api.user(params['id']).subscribe((user) => this.user.set(user));
});
```

Nobody stops the inner request when the id changes, errors are lost, and the code grows to the right. A `subscribe` inside a `subscribe` is nearly always a missing flattening operator, here `switchMap`.

### Exercise

Choose the operator: (a) a "Pay" button that users click twice, (b) a chat that must send messages in the order typed, (c) loading a customer when the selected row changes, (d) uploading ten photos, three at a time.

### Solution

- (a) `exhaustMap`. The second click is ignored while the payment runs. Also disable the button, and let the server recognize a repeated payment.
- (b) `concatMap`. The next message waits for the one before.
- (c) `switchMap`. Only the last selected customer matters.
- (d) `mergeMap(upload, 3)`. The photos are independent, and the limit protects the connection.

### Key points

- `switchMap` cancels, `concatMap` queues, `mergeMap` runs in parallel, `exhaustMap` ignores.
- Use `switchMap` for reading and never for saves that must not be lost.
- Put `catchError` in the inner pipe so that the outer stream survives.
- `retry` subscribes again, so it repeats the request.
- A subscribe inside a subscribe should become a flattening operator.

### Questions

Question: Explain switchMap, mergeMap, concatMap and exhaustMap.
Answer: All subscribe to an inner stream for each outer value. When a new value comes during a running inner stream, switchMap cancels the old one, mergeMap runs both, concatMap waits until the old one has finished, and exhaustMap ignores the new value.

Question: Your search works until one request fails, and then it never reacts again. Why?
Answer: The error passed through to the outer stream and ended it, or catchError stands in the outer pipe and replaced it. Move catchError into the pipe of the inner request, so that only this request ends.

Question: Why is switchMap dangerous for saving data?
Answer: A new value cancels the running request in the browser. The server may have done the first save or not, and the app does not know. Saves need concatMap to keep the order, or exhaustMap to block a second start.

Question: What does retry do with an HTTP call, and when is it harmful?
Answer: It subscribes again after an error, which sends the request again. It is harmful for requests that change data and are not safe to repeat, such as creating an order, and useless for lasting errors such as 404.

## Subjects, sharing, cleanup and signals
The streams so far had their source inside. Sometimes you want to push values in yourself, let many parts share one stream, or connect a stream with the signals on your page. This lesson closes these gaps.

### Subjects

A **Subject** is an Observable that you can also send values into. It is hot, and all subscribers get the same values.

| Type | What a new subscriber gets first |
|---|---|
| `Subject` | nothing, only later values |
| `BehaviorSubject(start)` | the present value at once |
| `ReplaySubject(n)` | the last n values |
| `AsyncSubject` | only the last value, when the subject completes |

```typescript
@Injectable({ providedIn: 'root' })
export class SearchEvents {
  private readonly submitted = new Subject<string>();
  readonly submitted$ = this.submitted.asObservable();

  submit(text: string) {
    this.submitted.next(text);
  }
}
```

Keep the subject private and give out `asObservable()`, so that others can listen but not send. For years, services held their state in a `BehaviorSubject`. A signal now does this job with less code. Subjects remain right for **events**, where "the present value" has no meaning.

### Sharing one result

A cold HTTP stream sends a request for each subscriber. If the header and the page both use `user$ | async`, two requests go out. `shareReplay` subscribes to the source once and gives its last value to everybody.

```typescript
readonly user$ = this.http
  .get<User>('/api/me')
  .pipe(shareReplay({ bufferSize: 1, refCount: true }));
```

`refCount: true` means that the source is stopped when the last subscriber leaves. Without it, a source that never ends keeps running forever. A finished HTTP result stays stored in both cases, so this is a simple cache that never becomes fresh by itself. A failed request is not stored, and the next subscriber tries again.

`share()` is similar but does not keep old values for late subscribers.

### Cleaning up

Every subscription to a stream that does not end must be stopped. There are four ways, from best to worst.

1. **Do not subscribe.** The `async` pipe in the template and `toSignal` in the class subscribe and unsubscribe for you.
2. **`takeUntilDestroyed()`** ends the stream when the component or service is destroyed.
3. `takeUntil(this.destroyed$)` with a subject that you fire in `ngOnDestroy`. You see this in older code.
4. Keep the subscription and call `unsubscribe` yourself.

```typescript
export class PriceTicker {
  private readonly prices = inject(PriceSocket);

  constructor() {
    this.prices.updates$
      .pipe(takeUntilDestroyed())
      .subscribe((price) => console.log(price));
  }
}
```

Without an argument, `takeUntilDestroyed()` must be called in an injection context, such as the constructor. Elsewhere, pass a `DestroyRef`. Put it **last** in the pipe. If a `switchMap` stands after it, the inner stream can go on although the outer one has ended.

Do you need to unsubscribe from HTTP calls? They complete after one answer, so they do not leak forever. But if the component is gone, its callback still runs on the old object. Stopping it also cancels useless requests.

### From a stream to a signal

`toSignal` and `toObservable` come from `@angular/core/rxjs-interop`.

```typescript
export class Results {
  private readonly api = inject(ProductApi);
  readonly text = signal('');

  readonly products = toSignal(
    toObservable(this.text).pipe(
      debounceTime(300),
      switchMap((text) => this.api.search(text)),
    ),
    { initialValue: [] as Product[] },
  );
}
```

`toObservable` sends the value of a signal whenever it has changed. It uses an effect inside, so it sends later and not at the moment of `set`. If you set the signal three times in one method, only the last value comes through.

`toSignal` subscribes **at once** and unsubscribes at destruction. A signal always has a value, but a stream may not have sent one yet. So you choose:

- `initialValue` gives a first value.
- Without it, the type includes `undefined`.
- `requireSync: true` promises that the stream sends at once, as a `BehaviorSubject` does. Otherwise it throws.

If the stream fails, reading the signal throws that error. So handle errors in the pipe before `toSignal`. Call `toSignal` once in a field, not in a method or a `computed`, because each call makes a new subscription.

There is also `outputFromObservable`, which makes a component output from a stream, and `outputToObservable` for the other direction.

### Signals or RxJS

Take signals for state and everything that the template shows. Take RxJS when the question contains "when", "after", "until" or "how often": debounce, cancel, retry, order, sockets. Many components need only signals. The best code changes from one world to the other once, at a clear border, not in every second line.

### Exercise

A service has `readonly online$ = new BehaviorSubject(true)`. Everybody can call `next` on it. Repair that, offer the state as a signal, and count how often the connection was lost since the start.

### Solution

```typescript
@Injectable({ providedIn: 'root' })
export class ConnectionService {
  private readonly _online = signal(true);
  private readonly _losses = signal(0);
  readonly online = this._online.asReadonly();
  readonly losses = this._losses.asReadonly();

  constructor() {
    merge(
      fromEvent(window, 'online').pipe(map(() => true)),
      fromEvent(window, 'offline').pipe(map(() => false)),
    )
      .pipe(takeUntilDestroyed())
      .subscribe((isOnline) => {
        this._online.set(isOnline);
        if (!isOnline) this._losses.update((n) => n + 1);
      });
  }
}
```

The events come from the browser through RxJS, and the state lives in signals that only the service can change.

### Key points

- A Subject sends to all subscribers, and a BehaviorSubject also gives the present value to new ones.
- `shareReplay({ bufferSize: 1, refCount: true })` shares one request between subscribers.
- Prefer `async` or `toSignal`, then `takeUntilDestroyed` as the last operator.
- `toSignal` subscribes at once and needs an answer for "no value yet".
- Signals hold state, and RxJS handles events and timing.

### Questions

Question: What is the difference between Subject, BehaviorSubject and ReplaySubject?
Answer: A Subject gives new subscribers only later values. A BehaviorSubject needs a start value and gives the present one at once. A ReplaySubject repeats a chosen number of past values to each new subscriber.

Question: How do you avoid memory leaks with subscriptions in Angular?
Answer: Let the async pipe or toSignal subscribe, because they stop with the component. For a manual subscribe, end the pipe with takeUntilDestroyed. Only streams that complete by themselves, such as one HTTP answer, are less critical.

Question: Two components show the same user, and the network tab shows two requests. How do you fix it?
Answer: The HTTP stream is cold, so each async pipe sends a request. Keep one stream in a service with shareReplay, or load once and hold the result in a signal or resource of a root service.

Question: Why must takeUntilDestroyed stand at the end of the pipe?
Answer: It ends only what stands before it. If a switchMap comes after it, the inner stream that is already running is not stopped with the outer one. As the last operator, it ends the whole chain.

Question: What does toSignal return before the stream has sent anything?
Answer: undefined, or the initialValue if you give one. With requireSync it throws an error if the stream does not send at once. After an error in the stream, reading the signal throws that error.
