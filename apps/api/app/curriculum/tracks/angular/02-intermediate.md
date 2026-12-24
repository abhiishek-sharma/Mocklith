---
title: Going further
level: intermediate
---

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

### Key points

- It runs when the value is read after a signal it used has changed.

### Questions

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

### Key points

- The observable is lazy, so the request is sent only when something subscribes to it.

### Questions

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

### Key points

- No.

### Questions

Question: A route guard blocks normal users from the admin page. Is the admin data now safe?
Answer: No. The guard runs in the browser and can be bypassed, and the API can be called directly. The server must check the user's rights for every request.
