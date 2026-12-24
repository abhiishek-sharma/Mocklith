---
title: How Angular works and runs
level: advanced
---

## Change detection and signals inside
Your code changes data, and some time later the page is right. The work between is called **change detection**. If you know how it works, you can explain most "why does the page not update" and "why is it slow" questions.

### What the compiler makes of a template

Angular does not read your template in the browser. The build turns it into a function with two parts. The **create** part builds the elements once. The **update** part compares each binding with its last value and touches the page only when the value differs. In simplified form:

```javascript
function template(isCreate, ctx) {
  if (isCreate) {
    element(0, 'p');
    text(1);
  } else {
    textInterpolate(ctx.count()); // compares, writes only if different
  }
}
```

There is no virtual copy of the page. Angular compares the **values of bindings**, not trees of elements. Changes go from parent to child, in one direction. That is why a child must not change a value that its parent has already shown in this round. In development, Angular checks twice and reports `ExpressionChangedAfterItHasBeenCheckedError` in such a case. The repair is to compute the value earlier, not to hide the error with a timer.

### Who starts a round

This is the great difference between old and new apps.

**With Zone.js.** The library Zone.js replaces browser functions such as `setTimeout`, `addEventListener` and promise callbacks. After each of them, it tells Angular "something may have happened", and Angular checks the components, by default all of them. It feels like magic: a plain field works everywhere. The price is many useless checks, longer error traces, extra download size, and trouble with native `async`, which must be compiled to older code.

**Without it, zoneless.** Angular starts a round only when it is told:

- a signal that a template reads has changed,
- an event handler in a template or in `host` ran,
- the `async` pipe got a value, or code called `markForCheck()`,
- an input was set by code with `setInput`.

New projects are zoneless since version 21. Older ones use `provideZoneChangeDetection()`, or `provideZonelessChangeDetection()` to switch in versions before that.

Several changes in a row cause one round, because Angular plans it and does not start at once.

### OnPush

`changeDetection: ChangeDetectionStrategy.OnPush` lets Angular skip a component, together with its children, unless it has a reason to look:

1. an input got a new value, compared by identity,
2. an event handler inside it ran,
3. a signal that its template reads changed,
4. `markForCheck()` was called, for example by the `async` pipe.

Since version 22, OnPush is the default. The old behavior of checking always is now named `Eager`, and `ng update` writes it into components that relied on it. In older versions, `Default` was the name.

The most frequent OnPush question: a parent does `this.items.push(x)` and the child does not update. The input is still the same array, so reason 1 does not apply.

With signals, Angular can be more exact. When a signal in one component changes, it marks this component, and on the way down it only passes through its parents without checking their bindings.

### How signals remember

A signal is a small graph. Each reader is recorded while it runs. This program is a working model.

```typescript
type Node = { stale: boolean; readers: Set<Node> };
let active: Node | null = null;

function markStale(node: Node) {
  for (const reader of node.readers) {
    if (reader.stale) continue;
    reader.stale = true;
    markStale(reader);
  }
}

function signal<T>(value: T) {
  const node: Node = { stale: false, readers: new Set() };
  const read = () => {
    if (active) node.readers.add(active);
    return value;
  };
  const set = (next: T) => {
    if (Object.is(value, next)) return;
    value = next;
    markStale(node);
  };
  return Object.assign(read, { set });
}

function computed<T>(work: () => T) {
  const node: Node = { stale: true, readers: new Set() };
  let value: T;
  return () => {
    if (active) node.readers.add(active);
    if (node.stale) {
      const outer = active;
      active = node;
      value = work();
      active = outer;
      node.stale = false;
    }
    return value;
  };
}

const price = signal(10);
const count = signal(2);
const total = computed(() => {
  console.log('calculating');
  return price() * count();
});
console.log(total(), total());
price.set(20);
count.set(3);
console.log(total());
```

Output:
```text
calculating
20 20
calculating
60
```

Two things are visible. The second read costs nothing. And after **two** changes there was **one** calculation, because `set` only marks the readers as stale, and the work happens at the next read. So nobody ever sees a half-updated value, such as the new price with the old count. This is called **glitch-free**.

The real version also stores a version number for each value. If a computed signal calculates again but gets an equal result, its own readers do not run. For objects you can say what "equal" means: `computed(() => ..., { equal: (a, b) => a.id === b.id })`.

### Exercise

A component has a plain field `status = 'waiting'` and a method called from a WebSocket callback: `this.status = 'connected'`. It worked for years and stopped after moving to zoneless. Explain and repair it.

### Solution

Zone.js had patched the WebSocket events, so each message started a round of checks, and Angular found the changed field by accident. Without Zone.js, nobody tells Angular. Make the field a signal: `status = signal('waiting')`, and in the callback `this.status.set('connected')`. The template reads `status()`, so the change is announced. `markForCheck()` in the callback would also work, but it must be remembered at each place.

### Key points

- Templates are compiled into functions that compare binding values and update only what differs.
- Zone.js starts a check after every asynchronous event. Zoneless apps check only after a clear notice.
- OnPush skips components without a new input, an event, a changed signal or a mark.
- Signals mark readers as stale and calculate at the next read.
- `ExpressionChangedAfterItHasBeenChecked` means that a value changed after it was shown in the same round.

### Questions

Question: What does Zone.js do, and why do new apps work without it?
Answer: It patches timers, events and promises, so that Angular can check for changes after each of them. That causes many useless checks and adds size. Signals tell Angular exactly what changed, so the patches are no longer needed.

Question: When does Angular check an OnPush component?
Answer: When an input gets a new reference, when an event handler in it runs, when a signal read in its template changes, or when it is marked with markForCheck, which the async pipe does. A change inside an object that is passed as input is not noticed.

Question: What causes ExpressionChangedAfterItHasBeenCheckedError?
Answer: A binding got another value after Angular had already checked it in the same round, often because a child or a late hook changes data of the parent. Angular checks a second time in development to find this. Move the change earlier or derive the value with computed.

Question: What does glitch-free mean for signals?
Answer: No reader ever sees a mix of old and new values. A change only marks the dependent values as stale, and they are calculated when read, after all changes are done. So one read gives one consistent result.

Question: Does Angular use a virtual DOM?
Answer: No. The compiler creates update functions for each template. They compare the present value of each binding with the last one and change the real elements directly.

## Performance and deferred loading
"The app is slow" can mean two things. It takes long until the first screen can be used, or the running app reacts late. The causes and the tools differ, so measure first. The browser's performance panel shows long tasks, and the Angular DevTools extension shows which components were checked and how long each took.

### Less to download

- Make routes lazy, as the lesson on guards shows.
- Look at what is in the bundle. `ng build --stats-json` writes a file that an analyzer can show as a map. Often one library for dates or charts is half of it.
- Set **budgets** in `angular.json`. The build then warns or fails when a bundle grows over a limit.
- Defer heavy parts **inside** a page.

### Defer blocks

A page about a product shows a chart far down. The chart library is large, and most visitors never scroll that far.

```html
@defer (on viewport; prefetch on idle) {
  <app-price-chart [productId]="id()" />
} @placeholder {
  <div class="chart-frame">Price history</div>
} @loading (after 150ms; minimum 400ms) {
  <app-spinner />
} @error {
  <p>The chart could not be loaded.</p>
}
```

The components inside `@defer` go into their own chunk. The placeholder is shown first. When it becomes visible, the code is loaded and replaces it. `prefetch on idle` downloads the file earlier, when the browser has time, without showing it.

| Trigger | Starts when |
|---|---|
| `on idle` | the browser has time (the default) |
| `on viewport` | the placeholder becomes visible |
| `on interaction` | the user clicks or types in it |
| `on hover` | the mouse is over it |
| `on timer(5s)` | after a time |
| `on immediate` | right after the page is drawn |
| `when condition()` | an expression becomes true |

`after 150ms` avoids a flicker for fast connections, and `minimum` keeps the spinner visible long enough to be understood. Give the placeholder the final size, or the page jumps. Do not defer what is visible at once: the main content would only come later.

A component leaves the main bundle only if it is not also used outside the block in the same file, and not imported elsewhere in the normal way.

### Less work while running

- **Track by id** in `@for`, so that rows are kept.
- **Use `computed`** instead of methods in the template.
- **Limit long lists.** Ten thousand rows are ten thousand sets of elements. Show pages, or use **virtual scrolling** from the Angular CDK, which creates only the visible rows.
- **Move heavy work away.** A calculation of 200 ms freezes the page. Put it in a Web Worker, which `ng generate web-worker` prepares.
- **Watch frequent events.** `mousemove` or `scroll` in a template starts a round of checks each time. Read them through RxJS with `throttleTime`, or attach them by hand and set a signal only when something visible changes. In apps with Zone.js, use `NgZone.runOutsideAngular`.

This small calculation shows what virtual scrolling does.

```typescript
function visibleRange(
  scrollTop: number,
  viewHeight: number,
  rowHeight: number,
  count: number,
  extra = 3,
) {
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - extra);
  const last = Math.min(
    count,
    Math.ceil((scrollTop + viewHeight) / rowHeight) + extra,
  );
  return { first, last, offset: first * rowHeight };
}

console.log(visibleRange(0, 400, 40, 10_000));
console.log(visibleRange(4000, 400, 40, 10_000));
```

Output:
```text
{ first: 0, last: 13, offset: 0 }
{ first: 97, last: 113, offset: 3880 }
```

About 16 rows exist at any time, whatever the length. `offset` moves them to the right place. A few extra rows avoid white gaps while scrolling.

### Images

Images are often the largest part of a page. The directive `NgOptimizedImage` helps with the usual mistakes.

```html
<img ngSrc="/photos/lamp.jpg" width="800" height="600" priority alt="Lamp" />
```

Because of `ngSrc`, Angular loads images late unless they have `priority`, and it warns when width and height are missing, which would make the page jump. Use `priority` for the one large image at the top. With an image service set up, it also creates sizes for different screens.

### Leaks

An app that gets slower during the day has a leak. Subscriptions without an end, timers, listeners on `window` and lists in root services that only grow are the usual reasons. Open and close the same page ten times and compare the memory in the browser tools. Destroyed components should be gone.

### A sensible order

1. Measure on a normal phone, not on your machine.
2. Fix the largest item only.
3. Measure again.

Many small tricks with no measured effect make code harder to read and nothing faster.

### Exercise

A dashboard shows 5000 rows in a table. Each row calls `formatRow(row)`, which takes 0.1 ms. The page has a clock that changes each second. In version 21 without OnPush the page stutters every second. Explain the numbers and give two repairs.

### Solution

With the old default, a change of the clock checks the whole tree. The table then calls the method 5000 times, which takes about 500 ms, and the page freezes for half a second. First, move the clock into its own component and make the table OnPush, so the clock no longer touches it. Second, calculate the formatted rows once in a `computed`. Showing only visible rows also removes most elements and helps at the first display.

### Key points

- Separate slow start from slow reaction, and measure before you change anything.
- `@defer` loads heavy components when they are needed, with placeholder, loading and error states.
- Virtual scrolling keeps only visible rows in the page.
- `computed`, tracking by id and OnPush avoid repeated work.
- Growing memory points to missing cleanup.

### Questions

Question: What does @defer do that lazy routes cannot?
Answer: It loads parts of one page later, for example a chart when it scrolls into view. The compiler puts the components of the block into their own chunk. Lazy routes split only by address.

Question: How do you show a list with 50,000 rows?
Answer: Not all at once. Use paging on the server, or virtual scrolling, which creates only the rows in view plus a few extra and moves them with an offset. Also track by id and keep the row template light.

Question: The first load is too large. What are your first steps?
Answer: Build with statistics and look at the largest parts of the main bundle. Then make routes lazy, put heavy widgets into defer blocks, and replace or remove large libraries. Finally set budgets so that it does not grow back.

Question: Why should you not put the main content of a page in a defer block?
Answer: It would be requested only after the page has started, so the user sees a placeholder first and waits longer. Defer what is not visible at the start or is rarely used.

## Server rendering and hydration
A normal Angular app sends an almost empty HTML page. The user sees nothing until the JavaScript is loaded and has run. Search engines and previews in chat apps may see nothing at all. With **server-side rendering**, short SSR, the server runs the app, creates the HTML, and the browser shows it at once.

You add it with `ng new --ssr` or, in an existing project, `ng add @angular/ssr`.

### Three ways to render a route

```typescript
import { RenderMode, ServerRoute } from '@angular/ssr';

export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'products/:id', renderMode: RenderMode.Server },
  { path: 'account/**', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
```

| Mode | HTML is made | Fits |
|---|---|---|
| `Prerender` | once, during the build | pages that are the same for all |
| `Server` | at each request | data that changes or depends on the request |
| `Client` | in the browser | private areas that search engines do not need |

Prerendered pages are plain files, so they are fast and cheap, but they are as old as the last build. For a route with a parameter, `getPrerenderParams` returns the list of values to build.

### Hydration

The HTML from the server is only a picture. Someone must connect events and state. In **hydration**, Angular starts in the browser, finds the elements that are already there, and attaches itself to them. It does not throw them away and build new ones, so nothing flickers. `provideClientHydration()` turns it on.

What about a click before the JavaScript is ready? With **event replay**, a tiny script records such events and repeats them after hydration.

With **incremental hydration**, a part of the page stays plain HTML until it is needed. It builds on defer blocks and is on by default since version 22:

```html
@defer (hydrate on viewport) {
  <app-reviews [productId]="id()" />
} @placeholder {
  <p>Reviews</p>
}
```

The server renders the reviews, so everybody can read them. Their JavaScript is loaded only when they come into view. `hydrate never` keeps a part static.

### Code that breaks on the server

On the server there is no `window`, no `document` as you know it, no `localStorage` and no element sizes. `window.innerWidth` in a field stops the page with an error.

- Put browser work into `afterNextRender`, which never runs on the server.
- Do not start `setInterval` in a constructor. An endless timer can hold back the answer in apps with Zone.js, and it goes on running on the server for nobody.
- If you must ask, use `isPlatformBrowser(inject(PLATFORM_ID))`. Do not use it to show different HTML, because that breaks hydration.

### Mismatches

Hydration expects the same elements in the browser as on the server. Typical reasons for an error:

- The template shows the present time, a random number or something from `localStorage`.
- The HTML is invalid, for example a `<div>` inside a `<p>` or a `<tr>` without `<tbody>`. The browser repairs it on its own, and the structure is then another one.
- A library changes the page directly.

Show such values after the first render, for example with a signal that `afterNextRender` sets. As a last way out, the attribute `ngSkipHydration` on a component makes Angular build it anew.

### Not loading data twice

The server has fetched the product. Without help, the browser would fetch it again. `HttpClient` stores the answers of `GET` requests in the page, and the browser reads them from there during hydration. By default, requests with an `Authorization` header are not stored, because the page might contain private data. For your own values there is `TransferState`.

Everything that is transferred stands readable in the HTML. Never put secrets there.

### State between users

In the browser, one app belongs to one user. On the server, one process serves many. Angular creates a new root injector for each request, so services with `providedIn: 'root'` are separate. A variable at the top of a file is **not**. It is shared by all requests, and the data of one user can appear on the page of another. Keep state in services.

### When SSR is worth it

It helps public pages: shops, news, product pages. It costs a server that must run, code that must work in two places, and more ways to fail. For an internal tool behind a login, a client app is usually enough, perhaps with a prerendered start page.

### Exercise

This component fails on the server, and after a quick repair with `isPlatformBrowser` in the template it gives a hydration error. Write it correctly.

```typescript
export class Hello {
  readonly name = localStorage.getItem('name') ?? 'guest';
}
```

### Solution

```typescript
export class Hello {
  readonly name = signal('guest');

  constructor() {
    afterNextRender(() => {
      this.name.set(localStorage.getItem('name') ?? 'guest');
    });
  }
}
```

Server and browser both start with "guest", so the first HTML is the same. After the page is alive, the signal changes the text. If this short change is not acceptable, the server must know the name, for example from a cookie.

### Key points

- SSR sends ready HTML. Hydration connects it with the running app.
- Choose prerender, server or client for each route.
- Browser features belong in `afterNextRender`.
- Server and browser must create the same first HTML.
- Module variables are shared between requests on the server. Root services are not.

### Questions

Question: What is hydration?
Answer: The browser gets finished HTML from the server. Angular then starts, matches its components with the existing elements, and attaches events and state, without building the elements again. After that the page is a normal app.

Question: Name typical reasons for a hydration mismatch.
Answer: Values that differ between server and browser, such as time, random numbers or stored settings, invalid HTML that the browser corrects, and scripts that change the page before Angular. The first render must be the same on both sides.

Question: What is the difference between prerendering and server rendering?
Answer: Prerendering creates the HTML once during the build, which is fast and cheap but as old as the build. Server rendering creates it for each request, so it can use fresh data and the request itself, but it needs a running server.

Question: Why is a module variable dangerous in an app with SSR?
Answer: The server process loads the module once and uses it for all requests. State in it is shared by all users, so private data can leak. State in a root service is created anew for each request.
