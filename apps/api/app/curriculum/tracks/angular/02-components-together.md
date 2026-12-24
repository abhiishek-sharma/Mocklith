---
title: Components that work together
level: basic
---

## Inputs, outputs and projected content
A screen in one component grows until nobody understands it. You split it into smaller ones, and then they must talk: the list tells the row which order to show, and the row tells the list that "Delete" was pressed. The rule is: **data goes down through inputs, events go up through outputs.**

### Inputs

```typescript
import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-order-row',
  template: `
    <span>{{ label() }}</span>
    <button (click)="removed.emit(order().id)">Delete</button>
  `,
})
export class OrderRow {
  readonly order = input.required<Order>();
  readonly compact = input(false);
  readonly removed = output<number>();

  readonly label = computed(() =>
    this.compact() ? this.order().title : `${this.order().title} (open)`,
  );
}
```

`input()` declares a value that comes from outside. The result is a read-only signal, so you read it with brackets and can use it in `computed`. There are two kinds:

- `input(false)` has a default value for when the parent gives nothing.
- `input.required<Order>()` must be set. If the parent forgets it, the build fails.

An input can convert what it receives. With `input(false, { transform: booleanAttribute })`, the parent may write `<app-order-row compact />`, as with normal HTML attributes. `numberAttribute` does the same for numbers.

### Outputs

`output<number>()` declares an event that carries a number, and `emit` sends it. The parent listens in the same way as to a click, and `$event` is the value.

```html
@for (order of orders(); track order.id) {
  <app-order-row [order]="order" (removed)="deleteOrder($event)" />
}
```

The child does not delete the order. It only reports what the user wants, and the parent, which owns the list, decides. So one place is responsible for the data, and the row can be used in other lists. Name outputs after what happened, such as `removed`, and do not use names of real DOM events such as `click`, or a handler may run twice.

An input signal cannot be set by the child. But if the input is an object, nothing stops the child from changing a field inside it. Do not do this. The parent does not learn of the change, and the page may not update.

### Both directions with model

For something like a date picker, the parent gives a value and also wants the new one. `model()` creates an input and a matching output in one step.

```typescript
@Component({
  selector: 'app-stepper',
  template: `
    <button (click)="value.set(value() - 1)">-</button>
    {{ value() }}
    <button (click)="value.set(value() + 1)">+</button>
  `,
})
export class Stepper {
  readonly value = model(0);
}
```

The parent writes `<app-stepper [(value)]="guests" />`, where `guests` is one of its own signals. Note that there are no brackets after `guests`, because the signal itself is handed over. When the stepper sets its value, `guests` changes too. The output is called `valueChange`, following the rule from the lesson on binding.

### Content from outside

A card or a dialog should not know what stands inside it. With **content projection**, the parent writes the content between the tags, and `<ng-content>` marks where it appears.

```typescript
@Component({
  selector: 'app-card',
  template: `
    <header><ng-content select="[card-title]">Untitled</ng-content></header>
    <div class="body"><ng-content /></div>
  `,
})
export class Card {}
```

```html
<app-card>
  <h2 card-title>Invoice 12</h2>
  <p>Due on Friday.</p>
</app-card>
```

`select` takes a CSS selector and picks matching content. The `<ng-content>` without `select` takes the rest. "Untitled" is the **fallback**, shown when nothing matches. The projected content belongs to the parent: it reads the parent's data and gets the parent's styles.

`<ng-content>` only decides where the content stands, not whether it is created. If you put it inside an `@if` that is false, the components in it are created anyway. When content must be created only if needed, or several times, the parent passes an `<ng-template>`, and the child shows it with `[ngTemplateOutlet]`.

### The older form

Older classes use decorators: `@Input() order!: Order;` and `@Output() removed = new EventEmitter<number>();`. In the template of the parent, both forms look the same. A decorator input is a plain field, so code that must react to a new value needs a setter or the `ngOnChanges` method. With signal inputs, `computed` is enough.

### Choosing how components talk

| Situation | Tool |
|---|---|
| parent gives data to a child | input |
| child reports something | output |
| child edits one value of the parent | model |
| parent gives markup | content projection |
| parent calls a method of a child | a query, shown two lessons from here |
| distant components share data | a service, shown in the next chapter |

### Exercise

Write `Rating` with the selector `app-rating`. It has a required input `label`, a two-way value `stars` that starts at 0, and an optional input `max` with the default 5. It shows one button for each star. A click on the third button sets 3.

### Solution

```typescript
@Component({
  selector: 'app-rating',
  template: `
    <span>{{ label() }}</span>
    @for (n of numbers(); track n) {
      <button
        type="button"
        [class.on]="n <= stars()"
        [attr.aria-label]="n + ' of ' + max()"
        (click)="stars.set(n)"
      >
        *
      </button>
    }
  `,
})
export class Rating {
  readonly label = input.required<string>();
  readonly max = input(5);
  readonly stars = model(0);
  readonly numbers = computed(() =>
    Array.from({ length: this.max() }, (_, i) => i + 1),
  );
}
```

A parent uses it as `<app-rating label="Service" [(stars)]="service" />`. The list of numbers follows from `max`, so it is computed and not stored.

### Key points

- Inputs bring data in, outputs send events out, and the owner of the data makes the change.
- `input.required` makes a missing value a build error.
- `model()` creates an input and an output for two-way binding.
- `<ng-content>` places the content that a parent writes between the tags.
- `@Input` and `@Output` are the older decorator form.

### Questions

Question: Why should a child component not change an object that it received as an input?
Answer: Parent and child share the same object. The parent does not learn of the change, so the page may not update, and it becomes unclear who owns the data. The child should emit an output, and the parent replaces the object.

Question: What does model() give you that input() does not?
Answer: A model signal can be written by the component itself. Each write is also sent to the parent through an output with the name plus Change. So the parent can bind it with `[( )]`.

Question: What is content projection used for?
Answer: For container components such as cards, dialogs and tabs, which give a frame and do not know their content. The parent writes the content between the tags, and ng-content shows it at the right place. With select, a component can have several such places.

Question: You wrap ng-content in an @if. Is the projected component created only when the condition is true?
Answer: No. Projected content is created with the parent's template, whether it is shown or not. To create it only when needed, pass an ng-template and render it with ngTemplateOutlet.

## Pipes and directives
Two needs appear in every app. Raw values must be shown in a readable form: a date as "24 Dec 2026", a number with two decimals. And elements need the same extra behavior in many places, such as closing a menu on a click outside. **Pipes** solve the first, **directives** the second.

### Built-in pipes

A pipe takes a value and returns what should be shown. You write it after a vertical bar in the template, with options after colons, and import its class.

```typescript
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-invoice-line',
  imports: [CurrencyPipe, DatePipe],
  template: `
    <td>{{ due() | date: 'd MMM y' }}</td>
    <td>{{ amount() | currency: 'EUR' }}</td>
  `,
})
export class InvoiceLine {
  readonly due = signal(new Date(2026, 11, 24));
  readonly amount = signal(1250.5);
}
```

With the default locale, this shows `24 Dec 2026` and `€1,250.50`.

| Pipe | Example | Result |
|---|---|---|
| `uppercase`, `titlecase` | `'open order' \| titlecase` | Open Order |
| `number` | `3.14159 \| number: '1.0-2'` | 3.14 |
| `percent` | `0.256 \| percent: '1.0-1'` | 25.6% |
| `currency` | `9 \| currency: 'USD'` | $9.00 |
| `date` | `day \| date: 'yyyy-MM-dd'` | 2026-12-24 |
| `slice` | `'Angular' \| slice: 0 : 3` | Ang |
| `json` | `user \| json` | the object as text, for debugging |
| `keyvalue` | `map \| keyvalue` | a list of key and value pairs |
| `async` | `users$ \| async` | the latest value of a stream |

The text `'1.0-2'` means: at least 1 digit before the point, and between 0 and 2 after it. How dates and numbers look depends on the **locale** of the app. English for the United States is the default. For another one, register its data and set the `LOCALE_ID` token.

For an app in several languages, mark texts in templates with the attribute `i18n`. The command `ng extract-i18n` collects them in a file for the translators, and the build then makes one version of the app per language. Teams that want to change the language while the app runs use a translation library instead.

### Your own pipe

```typescript
@Pipe({ name: 'fileSize' })
export class FileSizePipe implements PipeTransform {
  transform(bytes: number, digits = 1): string {
    if (bytes < 1000) return `${bytes} B`;
    if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(digits)} kB`;
    return `${(bytes / 1_000_000).toFixed(digits)} MB`;
  }
}
```

`{{ 2500 | fileSize }}` shows `2.5 kB`. A pipe is **pure** by default: Angular calls `transform` again only when the value or an option is a different one, compared by identity. This makes pipes cheap. It also means that a pipe does not notice an item that was pushed into the same array. The answer is again a new array, not the option `pure: false`, which runs the pipe on every check.

Use a pipe for formatting that many templates share. For filtering or sorting a list, a `computed` signal is clearer.

### Attribute directives

A directive is a class like a component, but without a template. It is attached to an existing element through its selector.

```typescript
@Directive({
  selector: '[appClickOutside]',
  host: { '(document:click)': 'check($event)' },
})
export class ClickOutside {
  private readonly element: ElementRef<HTMLElement> = inject(ElementRef);
  readonly appClickOutside = output<void>();

  check(event: Event) {
    if (!this.element.nativeElement.contains(event.target as Node)) {
      this.appClickOutside.emit();
    }
  }
}
```

```html
<div class="menu" (appClickOutside)="isOpen.set(false)">...</div>
```

- The selector in square brackets matches any element with this attribute or binding. The using component must list `ClickOutside` in its `imports`.
- `host` connects the directive with its **host element**, the element on which it stands. Here it listens to clicks in the whole document. `host` can also set things, for example `'[class.open]': 'isOpen()'`. It works in components too.
- `ElementRef` gives the real DOM element. `inject` asks Angular for it, and the next chapter explains that function.

Older code uses the decorators `@HostListener` and `@HostBinding` for the same purpose as `host`.

Directives can have inputs. An input with the same name as the selector lets you write `[appTooltip]="text"` in one step.

### Structural directives

A directive with a star in front, such as `*appIfRole="'admin'"`, adds or removes its element. The star is short for wrapping the element in an `<ng-template>`. The directive injects this `TemplateRef` and a `ViewContainerRef`, and calls `createEmbeddedView` to show it. You rarely write one today, because `@if (auth.isAdmin())` is clearer. You will see them in component libraries, for example for table cells.

### Reusing behavior without inheritance

A component can apply directives to itself with `hostDirectives`. A `Tooltip` directive then becomes part of a button component, and the user of the button writes nothing extra.

```typescript
@Component({
  selector: 'app-icon-button',
  hostDirectives: [{ directive: Tooltip, inputs: ['appTooltip: hint'] }],
  template: `<ng-content />`,
})
export class IconButton {}
```

Only the inputs in the list are visible outside, here under the new name `hint`.

### Component, directive or pipe

- It has its own markup: a component.
- It changes how an existing element looks or behaves: a directive.
- It changes how a value is written: a pipe.

### Exercise

Write a pipe `initials`. It turns "Mira van Dijk" into "MD": the first letter of the first and the last word, in capitals. A single word gives one letter, and an empty text gives "?". Show the core as a function and test it.

### Solution

```typescript
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return (first + last).toUpperCase();
}

console.log(initials('Mira van Dijk'));
console.log(initials('  cher '));
console.log(initials(''));
```

Output:
```text
MD
C
?
```

The pipe is then a thin class: `@Pipe({ name: 'initials' })` with `transform = initials`, or a method that calls it. Logic in a plain function can be tested without Angular.

### Key points

- A pipe formats a value in the template, and its class goes into `imports`.
- Pure pipes run again only when the input is a different value or object.
- An attribute directive adds behavior to an existing element.
- `host` binds properties and events of the element on which a component or directive stands.
- `hostDirectives` builds a component from ready pieces of behavior.

### Questions

Question: What is the difference between a pure and an impure pipe?
Answer: A pure pipe is called again only when its value or options change by identity. An impure pipe is called on every check of the template, so it can be slow. Pure is the default and is right in nearly all cases.

Question: A filter pipe does not show a new item that you pushed into the array. Why?
Answer: The pipe is pure and the array is still the same object, so Angular does not call it again. Replace the array with a new one, or better, keep the list in a signal and filter in a computed signal.

Question: How does a directive differ from a component?
Answer: A component is a directive with a template of its own, and it creates markup. A directive without a template is attached to an existing element and changes its look or behavior. Several directives can stand on one element, but only one component.

Question: What does the star in `*ngIf` mean?
Answer: It is a short form. Angular wraps the element in an ng-template and gives the template to the directive, which decides whether and how often to create it. That is why such directives are called structural.

## Lifecycle, effects and element access
Some code must run at a certain moment: load data when the component appears, start a chart when its canvas is on the page, stop a timer when the component leaves. Angular calls certain methods of your class at fixed moments, the **lifecycle hooks**. Signals have made many of them unnecessary, so it is worth knowing which tool fits today.

### From creation to destruction

1. The **constructor** and the field values run. Dependencies are available, inputs are not yet.
2. Angular sets the inputs.
3. `ngOnInit` runs once.
4. The template is created and updated, with all children.
5. `ngAfterViewInit` runs once. The elements of the template exist.
6. Later changes update the template again.
7. `ngOnDestroy` runs when the component is removed.

| Hook | When | Typical use |
|---|---|---|
| `ngOnChanges` | before `ngOnInit`, then at each input change | react to decorator inputs |
| `ngOnInit` | once, inputs are set | first work with inputs |
| `ngDoCheck` | at every check | rarely needed, runs often |
| `ngAfterContentInit` | projected content is ready | container components |
| `ngAfterViewInit` | own template is ready | first access to elements |
| `ngOnDestroy` | before removal | stop what was started |

There are also `ngAfterContentChecked` and `ngAfterViewChecked`, which run after every check. Slow code there slows down the whole app.

Reading a required input in the constructor throws an error, because no value has arrived. Read it in `ngOnInit`, or in a `computed` or an effect, which run later.

### Cleaning up

```typescript
export class Clock {
  readonly seconds = signal(0);

  constructor() {
    const id = setInterval(() => this.seconds.update((s) => s + 1), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }
}
```

`DestroyRef` lets you register cleanup next to the code that needs it, and it works in services and helper functions too. Without the cleanup, the timer would run after the component is gone and keep it in memory. That is a **memory leak**.

### Effects

An `effect` runs a function, and runs it again when a signal that it read has changed. It is for connecting signals with things outside Angular's templates: the browser storage, a chart library, a log.

```typescript
export class ThemePicker {
  readonly theme = signal('light');

  constructor() {
    effect((onCleanup) => {
      const theme = this.theme();
      const id = setTimeout(() => localStorage.setItem('theme', theme), 300);
      onCleanup(() => clearTimeout(id));
    });
  }
}
```

The function passed to `onCleanup` runs before the next run and at destruction. An effect always runs at least once. It does not run at the moment of the change but later, as part of Angular's update, so three changes in one method cause one run. Signals read after an `await` are not tracked. To read a signal without depending on it, wrap the read in `untracked(() => this.user())`.

Do not use an effect to copy state from one signal to another. For a pure calculation, use `computed`. For a value that follows another but that the user can also change, use `linkedSignal`:

```typescript
readonly options = input.required<string[]>();
readonly selected = linkedSignal(() => this.options()[0]);
```

`selected` can be set like a normal signal. When `options` changes, it goes back to the first option. With an effect, the page could show the old selection for a moment.

### Reaching elements and children

A **query** gives the class access to an element or child component of its template.

```typescript
@Component({
  selector: 'app-search',
  template: `
    <button (click)="open()">Search</button>
    <input #box aria-label="Search text" />
  `,
})
export class Search {
  private readonly box =
    viewChild.required<ElementRef<HTMLInputElement>>('box');

  open() {
    this.box().nativeElement.focus();
  }
}
```

- `viewChild('box')` looks for the reference `#box`. `viewChild(Stepper)` looks for a child component by its class and lets you call its methods.
- `viewChildren` gives all matches as a list.
- `contentChild` and `contentChildren` look into the projected content instead of the own template.

The results are signals. An element inside an `@if` is `undefined` while the condition is false. Older code uses `@ViewChild` fields, which have no value before `ngAfterViewInit`.

Use elements directly only for things that a binding cannot do: focus, scrolling, sizes, a library that draws by itself. Do not change text or classes by hand, because Angular does not know of it and may overwrite it.

### After the page is drawn

To measure an element or start a chart, use `afterNextRender(() => ...)` in the constructor. It runs once, after Angular has updated the page. It never runs on a server, where there are no real elements, so it is also the safe place for browser-only code. `afterRenderEffect` does the same but runs again when the signals inside it change.

### Exercise

A component gets an input `userId` and must show in the document title which user is open. When the component leaves, the title should go back to "Shop". Which tools do you use? Write the class body.

### Solution

```typescript
export class UserPage {
  readonly userId = input.required<number>();

  constructor() {
    effect(() => {
      document.title = `User ${this.userId()}`;
    });
    inject(DestroyRef).onDestroy(() => {
      document.title = 'Shop';
    });
  }
}
```

The title is outside the template, so an effect fits. It follows `userId`, also when the same component gets another user. In an app that also renders on a server, use Angular's `Title` service instead of `document`.

### Key points

- Inputs are not available in the constructor. They are in `ngOnInit`, `computed` and effects.
- Register cleanup with `DestroyRef.onDestroy` next to the code that needs it.
- Effects connect signals with the outside world. Use `computed` or `linkedSignal` for state.
- `viewChild` finds elements of the own template, `contentChild` finds projected content.
- `afterNextRender` is the place to measure elements and start browser-only libraries.

### Questions

Question: What is the difference between the constructor and ngOnInit?
Answer: The constructor runs when the class is created. Dependencies can be injected there, but inputs have no values yet. ngOnInit runs once after Angular has set the inputs, so it is the place for first work that needs them.

Question: When should you not use an effect?
Answer: When it only sets another signal. A computed signal, or a linkedSignal for a value that can also be edited, does this without an extra update and without a moment in which the two disagree. Effects are for things outside Angular's state, such as storage or a chart.

Question: Why can viewChild return undefined?
Answer: The element may not exist at that time. This is so before the template is created, and while it stands in an @if block whose condition is false. viewChild.required removes the undefined type but throws an error if there is no match when you read it.

Question: How do you prevent a memory leak from setInterval in a component?
Answer: Keep the id of the timer and clear it when the component is destroyed, with DestroyRef.onDestroy or in ngOnDestroy. The same holds for event listeners, sockets and subscriptions that do not end by themselves.
