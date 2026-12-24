---
title: The basics
level: basic
---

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

### Key points

- The component lists the components and directives its template needs in its own imports.

### Questions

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

### Key points

- It tells Angular which item is which after the list changes.

### Questions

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

### Key points

- Angular can then share one instance between many components and choose which class to give.

### Questions

Question: Why does a component ask for a service with inject instead of creating it with new?
Answer: Angular can then share one instance between many components and choose which class to give. In a test you can provide a fake service without changing the component.
