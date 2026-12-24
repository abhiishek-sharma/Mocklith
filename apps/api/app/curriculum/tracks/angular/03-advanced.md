---
title: In depth
level: advanced
---

## Change detection, OnPush and zoneless
Change detection compares template values with the last ones and updates the page. Classic Angular uses Zone.js, which patches timers, events and promises, and checks the whole tree after each of them. `OnPush` makes Angular skip a component until one of its inputs gets a new reference, an event happens inside it, a signal it reads changes, or it is marked by code such as the `async` pipe.

Recent versions can run without Zone.js. Then Angular checks only after such clear notifications. Code that changes a plain field in a timer and hopes to be noticed stops working, so move that state into signals. An input object changed in place has the same problem with `OnPush`: the reference is the same, so the screen stays old.

```typescript
@Component({
  selector: 'app-clock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ seconds() }} seconds`,
})
export class Clock {
  seconds = signal(0);

  constructor() {
    const id = setInterval(() => this.seconds.update((s) => s + 1), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}
```

### Key points

- OnPush compares the input by reference.

### Questions

Question: A parent pushes an item into an array and passes that array to an OnPush child, but the child does not update. Why?
Answer: OnPush compares the input by reference. The array was changed in place, so its reference is the same and Angular skips the child. Pass a new array, or keep the list in a signal and set a new value.

## Choosing the right flattening operator
Often one stream starts another, for example each search text starts a request. RxJS has four main operators for this, and they differ in what they do when a new value arrives while the old request is still running. `switchMap` cancels the old one, which fits search. `concatMap` waits and keeps the order, which fits saves that must not overtake each other. `mergeMap` runs them all at the same time, so results can come back in any order. `exhaustMap` ignores new values until the current one ends, which fits a login button.

Using `switchMap` for saves is a real bug: the browser drops the first request, but the server may or may not have done the work. Also place `catchError` inside the inner stream. In the outer one, a single failed request ends the whole search.

```typescript
results$ = this.searchText.valueChanges.pipe(
  debounceTime(250),
  distinctUntilChanged(),
  switchMap((text) =>
    this.api.search(text).pipe(catchError(() => of([]))),
  ),
);
```

### Key points

- It drops the running request when a new value arrives.

### Questions

Question: Why is switchMap right for a search box but wrong for saving changes?
Answer: It drops the running request when a new value arrives. For search, old results are useless anyway. For saves, you would lose track of a write that may or may not have reached the server, so concatMap is safer.

## Injector levels decide who shares a service
Angular has more than one injector. The root injector serves the whole app, a route can have its own, and each component can add providers for itself and its children. When you ask for a service, Angular searches from the component upward and uses the first provider it finds. So where you provide a service decides how many instances exist and how long they live.

This is useful: a form page can provide its own state service, which is destroyed with the page. It also causes confusing bugs. If a child lists a root service in its own `providers`, it gets a second instance and no longer sees the shared data. In server rendering, state in module variables is shared between requests of different users, while root services are created again for each request.

```typescript
@Component({
  selector: 'app-checkout',
  providers: [CheckoutState],
  imports: [AddressForm, PaymentForm],
  template: `
    <app-address-form />
    <app-payment-form />
  `,
})
export class Checkout {
  state = inject(CheckoutState);
}
```

### Key points

- Check whether one of them, or a parent, lists the service in its own providers.

### Questions

Question: Two components use the same service, but one does not see the data the other one set. What would you check?
Answer: Check whether one of them, or a parent, lists the service in its own providers. That creates a separate instance for that part of the tree, so the two components no longer share data.
