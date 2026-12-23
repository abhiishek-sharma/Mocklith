---
title: Angular
group: frameworks
summary: Build large web apps with standalone components, signals, services and RxJS.
aliases: Angular 2+, Angular framework
---

# Basic

## Components join a class and a template
An Angular app is a tree of components. Each one has a TypeScript class for data and behavior, and an HTML template that shows it. The `@Component` decorator connects them and gives the component a selector, which is the tag you use in other templates. Modern components are standalone: each one lists the components and directives it needs in its own `imports`. Older projects list them in an `NgModule` instead. If you use a tag in a template but forget to import it, the build fails with an unknown element error.

```typescript
import { Component } from '@angular/core';

@Component({
  selector: 'app-welcome',
  template: `
    <h1>Welcome, {{ name }}</h1>
    <button (click)="rename()">Change name</button>
  `,
})
export class Welcome {
  name = 'Asha';

  rename() {
    this.name = 'Ravi';
  }
}
```

Question: What does it mean that an Angular component is standalone?
Answer: The component lists the components and directives its template needs in its own imports. It does not have to be declared in an NgModule, so its dependencies are clear in one place.

## Template binding and control flow
Templates connect to the class in a few ways. Double braces show a value. Square brackets set a property of an element, and round brackets listen to an event. `[(ngModel)]` does both for a form field. For conditions and lists, use `@if` and `@for` blocks. `@for` requires a `track` expression, which tells Angular how to recognize each item. Track a real id, so that Angular moves existing rows when the order changes and does not rebuild them. Keep slow function calls out of templates, because Angular may run them on every check.

```html
@if (orders.length > 0) {
  <ul>
    @for (order of orders; track order.id) {
      <li>
        {{ order.title }}
        <button [disabled]="order.paid" (click)="pay(order.id)">Pay</button>
      </li>
    }
  </ul>
} @else {
  <p>No orders yet.</p>
}
```

Question: Why does @for ask you for a track expression?
Answer: It tells Angular which item is which after the list changes. With a stable id, Angular can keep and move existing rows, which saves work and keeps things like typed text in the right row.

## Services and dependency injection
A service is a class for work that does not belong to one screen, such as calling an API or holding shared data. You do not create it with `new`. You ask for it with `inject()`, or as a constructor parameter, and Angular gives you the instance. This is dependency injection. It lets many components share one instance, and it lets a test provide a simple fake. With `providedIn: 'root'`, there is one instance for the whole app, and it is left out of the bundle if nobody uses it.

```typescript
import { Component, Injectable, inject } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CartService {
  private items: string[] = [];

  add(item: string) {
    this.items.push(item);
  }
}

@Component({
  selector: 'app-buy',
  template: `<button (click)="cart.add('Lamp')">Buy</button>`,
})
export class Buy {
  cart = inject(CartService);
}
```

Question: Why does a component ask for a service with inject instead of creating it with new?
Answer: Angular can then share one instance between many components and choose which class to give. In a test you can provide a fake service without changing the component.

# Intermediate

## Signals track what changed
A signal is a value that tells Angular when it changes. You read it by calling it, such as `price()`, and change it with `set` or `update`. `computed` builds a value from other signals. It runs only when it is read after one of them has changed, and it keeps the result until then. `effect` runs code after a change, for example to save a setting in local storage.

Do not use an effect to copy one signal into another. Use `computed`, so the two can never disagree. Also, changing an object inside a signal in place is not noticed. Set a new object instead.

```typescript
import { Component, computed, signal } from '@angular/core';

@Component({
  selector: 'app-quantity',
  template: `
    <button (click)="add()">Add one</button>
    <p>Total: {{ total() }}</p>
  `,
})
export class Quantity {
  price = signal(20);
  count = signal(1);
  total = computed(() => this.price() * this.count());

  add() {
    this.count.update((n) => n + 1);
  }
}
```

Question: When does the function inside computed run again?
Answer: It runs when the value is read after a signal it used has changed. If nothing changed, Angular returns the stored result without doing the work again.

## HttpClient returns observables
`HttpClient` methods return an observable, not a result. An observable describes work that starts only when someone subscribes. Two subscriptions to the same request send it twice, and no subscription sends nothing. In a template, the `async` pipe subscribes for you and ends the subscription when the component is destroyed. If you subscribe in code to a stream that does not end by itself, stop it with `takeUntilDestroyed`, or it keeps running and holds memory after the component is gone. A typed `get<User>` does not check the data. It only tells TypeScript what you expect.

```typescript
@Component({
  selector: 'app-users',
  imports: [AsyncPipe],
  template: `
    @for (user of users$ | async; track user.id) {
      <p>{{ user.name }}</p>
    }
  `,
})
export class Users {
  private http = inject(HttpClient);
  users$ = this.http.get<User[]>('/api/users');
}
```

Question: You call http.post in a method, but the network tab shows no request. Why?
Answer: The observable is lazy, so the request is sent only when something subscribes to it. Subscribe to it in code, or return it to a caller that does.

## Lazy routes and guards
The router shows a component for each URL. If you import every page directly, the user downloads the whole app before seeing the first screen. With `loadComponent` or `loadChildren`, a page is downloaded only when it is first visited. A guard is a function that runs before a route opens. It can allow it, block it, or send the user to another URL by returning a `UrlTree` or a redirect command.

A guard only improves the experience. The code runs in the browser, where the user can change it. The server must still check rights on every request.

```typescript
export const routes: Routes = [
  { path: '', component: Home },
  {
    path: 'admin',
    canActivate: [
      () => inject(Auth).isAdmin() || inject(Router).parseUrl('/login'),
    ],
    loadComponent: () => import('./admin').then((m) => m.Admin),
  },
];
```

Question: A route guard blocks normal users from the admin page. Is the admin data now safe?
Answer: No. The guard runs in the browser and can be bypassed, and the API can be called directly. The server must check the user's rights for every request.

# Advanced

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

Question: Two components use the same service, but one does not see the data the other one set. What would you check?
Answer: Check whether one of them, or a parent, lists the service in its own providers. That creates a separate instance for that part of the tree, so the two components no longer share data.
