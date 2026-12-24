---
title: First steps
level: basic
---

## Your first project and component
A page that only shows text needs nothing but HTML. A large application, such as a bank portal or a warehouse tool, needs much more: screens that react to data, addresses for each screen, forms with checks, calls to a server, tests and a build. You can collect a library for each of these. **Angular** is a framework that brings them together, made to fit each other and updated together. You write in **TypeScript**, which is JavaScript with types, so you should know basic TypeScript, HTML and CSS first.

That is the main difference from a view library. Angular decides more for you. In return, two Angular projects look alike, and a developer can move between them quickly.

### Creating a project

You need Node.js. The **Angular CLI** is the command line tool that creates, runs, tests and builds projects.

```bash
npx @angular/cli@latest new shop
cd shop
npx ng serve
```

The first command asks a few questions, such as the style format, and creates the folder `shop`. `ng serve` builds the app, opens a local server on port 4200 and updates the page whenever you save a file.

| Command | What it does |
|---|---|
| `ng serve` | runs the app for development |
| `ng build` | makes optimized files in `dist/` |
| `ng test` | runs the unit tests |
| `ng generate component cart` | creates a component with its files |
| `ng add <package>` | installs a package and sets it up |
| `ng update` | raises Angular and changes old code where it can |

### The files that matter

```text
src/
  index.html        the only HTML page, contains <app-root>
  main.ts           starts the app
  styles.css        styles for the whole page
  app/
    app.config.ts   services for the whole app
    app.routes.ts   the list of addresses and screens
    app.ts          the root component
    app.html        its template
angular.json        settings for build, serve and test
```

The browser loads `index.html`, which holds the empty tag `<app-root>`. Then `main.ts` runs `bootstrapApplication(App, appConfig)`. This creates the root component `App` and puts it into that tag. Everything else on the screen is inside `App`.

### What a component is

A **component** is a piece of the screen: a class with data and behavior, plus a **template**, which is HTML that shows the data. You build a screen as a tree of components.

```typescript
import { Component } from '@angular/core';

@Component({
  selector: 'app-price-tag',
  template: `
    <p class="price">{{ name }} costs {{ price }}</p>
  `,
  styles: `
    .price { font-weight: bold; }
  `,
})
export class PriceTag {
  name = 'Desk lamp';
  price = 24;
}
```

`@Component` is a **decorator**: a function call placed before a class that gives Angular information about it. `selector` is the tag name for using the component. `template` is its HTML, and `{{ name }}` shows a value from the class. For longer templates, use `templateUrl: './price-tag.html'` and `styleUrl: './price-tag.css'`.

The styles apply only to this component. Angular adds a special attribute to its elements and to the CSS rules, so `.price` here does not change a `.price` elsewhere. This is called **view encapsulation**. The reverse also holds: a rule in a parent component does not reach the inside of a child.

### Using one component in another

```typescript
import { Component } from '@angular/core';
import { PriceTag } from './price-tag';

@Component({
  selector: 'app-root',
  imports: [PriceTag],
  template: `
    <h1>My shop</h1>
    <app-price-tag />
    <app-price-tag />
  `,
})
export class App {}
```

There are two different imports. The first line is the normal TypeScript import of the class. The `imports` list tells Angular that this **template** uses the component. Forget it, and the build stops with an error that `app-price-tag` is not a known element.

A component that lists its own needs like this is called **standalone**. That has been the default since version 19. In older code you find `standalone: true` written out, or classes called `NgModule` that declare many components together. The last chapter shows how to read that code.

### Which names to use

Recent versions of the CLI create short names: file `price-tag.ts` and class `PriceTag`. Older projects use `price-tag.component.ts` and `PriceTagComponent`. Both work. Follow the style that your project already has. Keep the prefix `app-`, or one of your team, in every selector. It avoids clashes with HTML tags of today and tomorrow, which is why custom tags need a hyphen.

### Exercise

Write a component `OpeningHours` with the selector `app-opening-hours`. It has a field `days` with the value "Monday to Friday" and a field `hours` with "9 to 17", and shows both in one paragraph. Then show it under the heading in `App`.

### Solution

```typescript
import { Component } from '@angular/core';

@Component({
  selector: 'app-opening-hours',
  template: `<p>Open {{ days }}, {{ hours }}</p>`,
})
export class OpeningHours {
  days = 'Monday to Friday';
  hours = '9 to 17';
}

@Component({
  selector: 'app-root',
  imports: [OpeningHours],
  template: `
    <h1>My shop</h1>
    <app-opening-hours />
  `,
})
export class App {}
```

Both parts of the connection are needed: the tag in the template and the class in `imports`. In a real project each component has its own file.

### Key points

- Angular is a full framework: components, routing, forms, HTTP, tests and build tools fit together.
- A component is a class with a template, joined by the `@Component` decorator.
- A standalone component lists what its template uses in `imports`.
- `main.ts` calls `bootstrapApplication` with the root component and the app configuration.
- Component styles apply only to that component.

### Questions

Question: What is the difference between Angular and a view library such as React?
Answer: Angular is a framework with official parts for routing, forms, HTTP, dependency injection and testing, and it has a clear project structure. A view library covers the screen, and the team chooses the rest. Angular needs more learning at the start and gives more uniform projects.

Question: What does standalone mean for a component?
Answer: The component lists the components, directives and pipes of its template in its own `imports`. It does not have to be declared in an NgModule. It is the default since version 19.

Question: The build says that `app-cart` is not a known element, although the class exists. What is wrong?
Answer: The component that uses the tag does not list the cart class in the `imports` of its `@Component` decorator, or the selector is spelled differently. A TypeScript import at the top of the file alone is not enough.

Question: A class name in your component has the same name as one in another component. Do the styles collide?
Answer: No. By default Angular limits component styles to the elements of that component, by adding an attribute to the elements and selectors. Only rules in the global stylesheet apply everywhere.

## Binding data and events in templates
A template is HTML with connections to the class. The parts that change are marked with a small set of signs. Once you know which sign means which direction, you can read any Angular template.

| Syntax | Direction | Meaning |
|---|---|---|
| `{{ total }}` | class to page | show a value as text |
| `[disabled]="busy"` | class to page | set a property of an element |
| `[attr.aria-label]="label"` | class to page | set an HTML attribute |
| `[class.active]="isActive"` | class to page | add or remove a class |
| `[style.width.px]="size"` | class to page | set a style with a unit |
| `(click)="save()"` | page to class | run code on an event |
| `[(ngModel)]="name"` | both | a value and its change event |

Square brackets carry data into the element. Round brackets carry events out.

### Text and properties

Between double braces and quotes you write an **expression** in a language close to JavaScript: names of class members, calculations, method calls, conditions with `? :`, and `?.` for a value that may be missing. You cannot declare functions with blocks or create objects with `new`, and you have no access to globals such as `window`. This keeps templates about display.

```typescript
@Component({
  selector: 'app-profile',
  template: `
    <img [src]="photo" [alt]="name" />
    <p>{{ name }}, member for {{ 2026 - joined }} years</p>
    <button [disabled]="!canEdit">Edit</button>
  `,
})
export class Profile {
  name = 'Mira';
  photo = '/photos/mira.jpg';
  joined = 2021;
  canEdit = false;
}
```

Without brackets, `disabled="canEdit"` would be plain HTML with the text "canEdit". A button with a `disabled` attribute is disabled, whatever the text says. This is a frequent beginner mistake.

Angular sets the **property** of the DOM object, not the attribute in the HTML text. An attribute is the start value in the markup, and a property is the current value in memory. A few things exist only as attributes, such as `aria-label` or `colspan`. For these use `[attr.name]`. If the value is `null` or `undefined`, Angular removes the attribute.

Text in double braces is always shown as text. If a user's name contains `<script>`, the page shows these characters and runs nothing.

### Classes and styles

`[class.selected]="isSelected"` switches one class. `[class]="{ selected: isSelected, big: isBig }"` switches several, and works together with a normal `class` attribute. For styles, `[style.color]="color"` or `[style.height.%]="part"` sets one. Older code uses `[ngClass]` and `[ngStyle]` for the same work. The plain bindings need no import, so use them in new code.

### Events

The code in quotes after an event runs each time the event happens. `$event` is the event object.

```typescript
@Component({
  selector: 'app-note',
  template: `
    <input #box (keydown.enter)="add(box.value)" aria-label="Note" />
    <button type="button" (click)="add(box.value)">Add</button>
    <p>{{ last }}</p>
  `,
})
export class Note {
  last = 'Nothing yet';

  add(text: string) {
    this.last = text.trim();
  }
}
```

- `#box` is a **template reference variable**. It names the element, so that other parts of the template can use it. On a component, it gives the component object.
- `(keydown.enter)` runs only for the Enter key. You can also write `(keydown.escape)` or `(keydown.control.s)`.
- Changing `last` in the handler is enough. After an event in the template, Angular checks this component and updates the text.

With `$event` you often need a type, because an event can come from any element. Write a handler such as `onInput(event: Event)` and read `(event.target as HTMLInputElement).value`.

### Both directions at once

A form field shows a value and also changes it. The double sign `[( )]` does both. `ngModel` from `FormsModule` is the best known use.

```typescript
@Component({
  selector: 'app-greeting',
  imports: [FormsModule],
  template: `
    <label>Name <input [(ngModel)]="name" /></label>
    <p>Hello, {{ name }}</p>
  `,
})
export class Greeting {
  name = 'Ana';
}
```

It is short for `[ngModel]="name" (ngModelChange)="name = $event"`: a property goes in, and an event with the same name plus `Change` comes out. You will use this rule for your own components later. The error "Can't bind to 'ngModel' since it isn't a known property of 'input'" means that `FormsModule` is missing from `imports`.

### Keep expressions cheap

Angular may evaluate a template expression many times. A method call that sorts a thousand rows would then sort again and again. An expression must also not change anything. If a value needs work, calculate it once in the class. The lesson on signals shows the right tool, `computed`.

### Exercise

Write a component `Volume` with a number `level` that starts at 5. It shows the level, a "Louder" button and a "Softer" button. "Louder" is disabled at 10 and "Softer" at 0. The text gets the class `loud` when the level is above 7.

### Solution

```typescript
@Component({
  selector: 'app-volume',
  template: `
    <button (click)="change(-1)" [disabled]="level === 0">Softer</button>
    <span [class.loud]="level > 7">{{ level }}</span>
    <button (click)="change(1)" [disabled]="level === 10">Louder</button>
  `,
})
export class Volume {
  level = 5;

  change(step: number) {
    this.level += step;
  }
}
```

The limits are visible in the template, so no message is needed. Only the class changes the number, and the template only shows it.

### Key points

- `[ ]` sends data into an element, `( )` sends events out, and `[( )]` does both.
- Property binding sets the DOM property. Use `[attr.x]` for things that exist only as attributes.
- `{{ }}` always shows text and never runs HTML.
- `#name` gives the template a name for an element or a component.
- Template expressions should be fast and must not change data.

### Questions

Question: What is the difference between `disabled="isBusy"` and `[disabled]="isBusy"`?
Answer: The first is a plain HTML attribute with the text "isBusy", so the button is always disabled. The second is a property binding. Angular evaluates `isBusy` in the class and keeps the DOM property up to date.

Question: When do you need `[attr.something]`?
Answer: When there is no DOM property with that meaning, for example `aria-label` in a simple form, `colspan` or a `data-` attribute. Angular then sets or removes the attribute itself. A `null` value removes it.

Question: What does `[(value)]` mean, and what does it stand for?
Answer: It is two-way binding. It is short for a property binding `[value]` together with an event binding `(valueChange)` that assigns the event value. It works for any component that has such an input and output pair.

Question: Why should you avoid calling an expensive method in a template?
Answer: Angular runs template expressions whenever it checks the component, which can be often. The work is repeated even when nothing important has changed. A computed signal stores the result and calculates it again only when its data changes.

## Conditions, lists and the @ blocks
Nearly every screen has parts that are sometimes there and parts that repeat: a message for an empty cart, one row per order. Templates describe both with **control flow blocks**, which start with `@`. They are part of the template language, so you import nothing.

### Showing something under a condition

```html
@if (order.status === 'paid') {
  <p>Thank you. We are packing your order.</p>
} @else if (order.status === 'open') {
  <button (click)="pay()">Pay now</button>
} @else {
  <p>This order was cancelled.</p>
}
```

When the condition is false, the elements inside are not on the page at all. They are not hidden with CSS. The components inside are destroyed and created again later, so what the user typed there is lost. If you want to keep it, hide the part with `[hidden]` or a class.

A condition can also save its result under a name. This is useful for a value that may still be missing:

```html
@if (selectedUser(); as user) {
  <h2>{{ user.name }}</h2>
}
```

`selectedUser()` with round brackets reads a signal, which is the subject of the next lesson. Inside the block, `user` is never `null`, and TypeScript knows it.

### Repeating for a list

```html
<ul>
  @for (task of tasks; track task.id) {
    <li [class.first]="$first">
      {{ $index + 1 }}. {{ task.title }}
    </li>
  } @empty {
    <li>No tasks. Enjoy your day.</li>
  }
</ul>
```

`@empty` shows its content when the list has no items. Inside the block you can use these names:

| Name | Meaning |
|---|---|
| `$index` | position, starting at 0 |
| `$count` | number of items |
| `$first`, `$last` | true for the first or last item |
| `$even`, `$odd` | true for even or odd positions |

In nested loops, give them another name: `@for (row of rows; track row.id; let r = $index)`.

### Why track is required

When the list changes, Angular must find out which existing rows belong to which items. `track` gives each item its identity. Take a list of three tasks where the first one is removed.

- With `track task.id`, Angular sees that rows 2 and 3 are the same tasks as before. It removes one row and keeps the other two, together with their focus, their open menus and the text typed into them.
- With `track $index`, the identity is the position. Angular thinks that the last row disappeared and writes new data into the first two rows. The typed text now stands next to the wrong task.

So track a unique id of the data. `track $index` is fine for a list that never changes its order. `track item` compares the objects themselves. If the server sends new objects on every load, all rows are then rebuilt, which is slow. If two items have the same key, Angular prints a warning in development, because it can no longer tell them apart.

### Choosing between many cases

```html
@switch (file.kind) {
  @case ('image') { <app-image-preview [file]="file" /> }
  @case ('pdf') { <app-pdf-preview [file]="file" /> }
  @default { <p>No preview for this file.</p> }
}
```

Cases are compared with `===`. There is no `break`, and one case never runs into the next.

### A name inside the template

`@let` gives a name to an expression, so that you do not repeat it.

```html
@let price = item.price * item.count;
<td>{{ price }}</td>
<td>{{ price > 100 ? 'Free delivery' : 'Delivery 5' }}</td>
```

A `@let` value follows its data. You cannot assign to it, and it is visible only from that point on in the same block. For anything longer than a small calculation, use the class.

### Animating what comes and goes

Add `animate.enter="fade-in"` to an element inside a block, and Angular puts the CSS class `fade-in` on it while it appears. `animate.leave="fade-out"` keeps the element on the page until the animation of that class has ended. You write the animation itself in CSS. Older projects use the package `@angular/animations`, which is deprecated.

### The older directives

Before version 17, the same work was done with attributes that start with a star. They are deprecated now, but there is a lot of such code.

```html
<p *ngIf="orders.length === 0; else list">No orders</p>
<ng-template #list>
  <li *ngFor="let order of orders; trackBy: byId">{{ order.title }}</li>
</ng-template>
```

They must be imported, for example from `CommonModule`. `else` needs a separate `ng-template`, and `trackBy` is optional, so it was often forgotten. The new blocks are shorter, check types better and need no import. The CLI can change old templates for you with `ng generate @angular/core:control-flow`.

Two structural directives could not stand on one element, so old code wraps one of them in `<ng-container>`. This tag groups content without adding an element to the page. You can still use it today for that reason.

### Exercise

`messages` is a list of objects with `id`, `from`, `text` and `isRead`. Show each message with the sender. Unread ones also show a `<strong>New</strong>`. If there is no message, show "Your inbox is empty". Above the list, show the number of messages, but only if there is at least one.

### Solution

```html
@if (messages.length > 0) {
  <p>{{ messages.length }} messages</p>
}
@for (message of messages; track message.id) {
  <article>
    <h3>{{ message.from }}</h3>
    @if (!message.isRead) {
      <strong>New</strong>
    }
    <p>{{ message.text }}</p>
  </article>
} @empty {
  <p>Your inbox is empty</p>
}
```

The rows are tracked by `id`, so a new message at the top adds one article and leaves the others alone.

### Key points

- `@if` adds and removes elements. It does not hide them.
- `@for` needs `track`. Use a unique id from the data.
- `@empty` covers the empty list, and `$index` gives the position.
- `@switch` uses `===` and has no fall-through.
- `*ngIf`, `*ngFor` and `*ngSwitch` are the older form of the same ideas.

### Questions

Question: What happens to a component inside an @if block when the condition becomes false?
Answer: Angular removes its elements and destroys the component, so its state is gone. If the condition becomes true again, a new component is created. To keep the state, hide the element with CSS or store the state outside.

Question: What goes wrong when you track by $index in a list that can be reordered?
Answer: Angular then identifies rows by position. After a removal or a sort, it reuses the wrong rows and writes new values into them. State that lives in the row, such as focus or typed text, ends up next to another item.

Question: Why is `track item` slow after the list is loaded again?
Answer: It uses the object itself as identity. The server response creates new objects, so no item is equal to an old one, and Angular rebuilds every row. Tracking the id lets it keep the rows.

Question: How does the new control flow differ from ngIf and ngFor?
Answer: The @ blocks are built into the template compiler, so nothing is imported. They support else and empty branches directly, narrow types better, and make tracking required. The star directives are deprecated.

## Signals: state that knows who uses it
When data changes, the page must follow. The hard question for a framework is: which parts of the page depend on this value? A **signal** answers it. It is a small object that holds a value and remembers who reads it. When the value changes, exactly these readers are told.

```typescript
import { Component, computed, signal } from '@angular/core';

@Component({
  selector: 'app-tickets',
  template: `
    <button (click)="add()">Add ticket</button>
    <p>{{ count() }} tickets, total {{ total() }}</p>
  `,
})
export class Tickets {
  readonly price = signal(12);
  readonly count = signal(1);
  readonly total = computed(() => this.price() * this.count());

  add() {
    this.count.update((n) => n + 1);
  }
}
```

### The four things you do with a signal

1. **Create** it with a start value: `signal(1)`. TypeScript finds the type, or you give it: `signal<User | null>(null)`.
2. **Read** it by calling it: `count()`. Without the brackets you have the signal object, not its value. A template with `{{ count }}` would show something useless.
3. **Replace** the value with `count.set(5)`.
4. **Change it from the old value** with `count.update((n) => n + 1)`.

The field is `readonly` because the signal object stays the same forever. Only the value inside changes.

### Values that follow from others

`computed` makes a read-only signal from other signals. You never list what it depends on. While the function runs, Angular notes every signal that is read.

A computed signal is **lazy** and **cached**. Its function runs when someone reads it for the first time. After that, the stored result is returned until one of the signals that it used has changed. So reading `total()` ten times in a template multiplies only once.

The list of dependencies is made new on every run. In the next example `discount` is not a dependency as long as `isMember` is false.

```typescript
readonly final = computed(() =>
  this.isMember() ? this.price() - this.discount() : this.price(),
);
```

A function in `computed` must only calculate. It must not set other signals, and Angular throws an error if it tries.

### Changed or not changed

After `set` or `update`, a signal compares the new value with the old one, using `Object.is`. If they are the same, nobody is told. For numbers and strings this is what you expect. For arrays and objects there is a trap: an array that you changed is still the **same** array.

```typescript
const before = ['tea'];

const sameList = before;
sameList.push('milk');
console.log(Object.is(before, sameList), sameList.length);

const newList = [...before, 'bread'];
console.log(Object.is(before, newList), newList.length);
```

Output:
```text
true 2
false 3
```

So `items().push('milk')` changes the data, but the signal does not notice and the page stays old. Always build a new array or object.

| Task | Code |
|---|---|
| add | `items.update((all) => [...all, item])` |
| remove | `items.update((all) => all.filter((x) => x.id !== id))` |
| change one | `items.update((all) => all.map((x) => x.id === id ? { ...x, done: true } : x))` |
| change a field | `user.update((u) => ({ ...u, name }))` |

### What to store

Store the smallest set of facts and compute the rest. If you keep `items` and also `itemCount` as signals, some day one line of code changes the first and forgets the second. With `itemCount = computed(() => this.items().length)`, they cannot disagree.

If other classes should read a signal but not change it, keep the writable one private and give out `this._items.asReadonly()`.

### Signals and plain fields

The components in the last two lessons used plain fields, and they worked, because the change came from an event in their own template. A plain field changed in a timer or after a server answer does not tell Angular anything. In new apps, which run without the older Zone.js library, the page then stays as it was. So the rule for new code is simple: **what the template shows and what can change is a signal.** Values that never change can be plain fields.

### Exercise

Write the class of a shopping list. `items` holds objects with `id`, `name` and `bought`. Add `openCount`, the number of items not yet bought, and two methods: `add(name)` and `toggle(id)`, which switches `bought`. Give new items the next number as id.

### Solution

```typescript
interface Item {
  id: number;
  name: string;
  bought: boolean;
}

export class ShoppingList {
  private nextId = 1;
  readonly items = signal<Item[]>([]);
  readonly openCount = computed(
    () => this.items().filter((item) => !item.bought).length,
  );

  add(name: string) {
    const item = { id: this.nextId++, name, bought: false };
    this.items.update((all) => [...all, item]);
  }

  toggle(id: number) {
    this.items.update((all) =>
      all.map((x) => (x.id === id ? { ...x, bought: !x.bought } : x)),
    );
  }
}
```

Both methods build a new array, and `toggle` also builds a new object for the changed item. `nextId` is not shown on the page, so it is a plain field.

### Key points

- Read a signal by calling it, and change it with `set` or `update`.
- `computed` is lazy, cached, read-only and finds its own dependencies.
- A signal compares with `Object.is`, so arrays and objects must be replaced, not changed in place.
- Store basic facts and compute everything else.
- State that the template shows should be a signal.

### Questions

Question: You push an item into the array inside a signal and the page does not change. Why?
Answer: The signal is told about changes only through set and update, and it compares by identity. Pushing keeps the same array, so there is no change to announce. Use update with a new array, such as `[...all, item]`.

Question: When does the function in a computed signal run?
Answer: When it is read for the first time, and when it is read after one of its dependencies has changed. Otherwise the stored result is returned. If nobody reads it, it does not run.

Question: How does a computed signal know its dependencies?
Answer: While its function runs, Angular records each signal that is read. The record is made new at each run, so a signal in a branch that did not run is not a dependency. You never list them by hand.

Question: What is the difference between a method in the template and a computed signal?
Answer: The method runs each time the template is checked. The computed signal keeps its result and calculates again only after a change of its data. For anything that costs time, the computed signal is better.
