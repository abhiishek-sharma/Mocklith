---
title: Interview preparation
level: advanced
---

## Older Angular code and tricky questions
Most companies have Angular code that is several years old. So interviews contain two kinds of questions: do you know the present way, and can you read the old one? This lesson gives you a dictionary for old code, explains modules and upgrades, and then goes through cases that sound simple and are not.

### A dictionary

| Older code | Today |
|---|---|
| `NgModule` with `declarations` | standalone components with `imports` |
| `platformBrowserDynamic().bootstrapModule` | `bootstrapApplication` |
| `*ngIf`, `*ngFor`, `*ngSwitch` | `@if`, `@for`, `@switch` |
| `@Input()`, `@Output()` with `EventEmitter` | `input()`, `output()`, `model()` |
| `@ViewChild`, `@ContentChild` | `viewChild()`, `contentChild()` |
| `@HostListener`, `@HostBinding` | the `host` object |
| constructor parameters for services | `inject()` |
| `BehaviorSubject` as state | `signal()` |
| `ngOnChanges` to compute something | `computed()` |
| guard and resolver classes | functions |
| `HttpClientModule` | `provideHttpClient()`, or nothing |
| Zone.js and `Default` checking | zoneless and OnPush |
| Karma and Jasmine | Vitest |

"AngularJS" is a different framework, version 1, with `$scope` and controllers. "Angular" means version 2 and later. If someone asks about both, say that they share a name and little code, and that AngularJS no longer gets updates.

### Reading an NgModule

```typescript
@NgModule({
  declarations: [OrderList, OrderRow],
  imports: [CommonModule, RouterModule, OrderCard],
  providers: [OrderService],
  exports: [OrderList],
})
export class OrdersModule {}
```

- `declarations` are the components, directives and pipes that belong to this module. Each may be declared in one module only.
- `imports` brings what the templates of these components may use: other modules, or standalone components such as `OrderCard`.
- `exports` is what others get when they import this module. The rest is private.
- `providers` are services. In a module that is loaded at the start, they land in the root injector. In a lazy module, they get their own injector, and so a second instance.

`forRoot()` in names such as `RouterModule.forRoot(routes)` means: import this once, in the root module, because it brings services. `forChild` brings only the components.

Standalone components and modules work together, so a change can be made step by step. The command `ng generate @angular/core:standalone` does most of it in three runs.

### Upgrading

A new major version comes about twice a year. `ng update @angular/core @angular/cli` changes packages and rewrites code that the tool understands. Good practice:

1. Go **one major version at a time**.
2. Commit before, run the update, build, test, commit.
3. Check whether your libraries support the new version. They are what holds upgrades back most often.
4. Do optional changes, such as signal inputs or zoneless, afterwards and one at a time.

### Which lines are printed

```typescript
const list = signal([1, 2]);
const size = computed(() => list().length);
effect(() => console.log('effect', size()));

list().push(3);
console.log('now', size());
list.set([1, 2, 3]);
list.update((all) => [...all, 4]);
```

Suppose that this stands in a constructor. Go step by step. `size` is read for the first time in the `console.log` line, after the push. So it calculates now, and the array has three items: `now 3`. If the template or the effect had read `size` before the push, the cached value 2 would be printed, because the push told nobody. This is what makes changes in place so confusing: the result depends on who read first. The effect runs later, once, after the constructor: `effect 4`.

### Short questions with a trap

**Does `async` in two places send two requests?** Yes, if the source is a cold HTTP stream. Use one `@let` or `@if (...; as data)`, `shareReplay`, or a signal.

**Can a service be provided in root and in a component?** Yes, and that part of the page then has its own instance.

**Why is an input `undefined` in the constructor?** Because inputs are set after the constructor. A required signal input even throws when it is read there.

**What is the difference between `ng-container`, `ng-template` and `ng-content`?** `ng-container` groups without adding an element. `ng-template` holds content that is not shown until something creates it. `ng-content` marks the place for content from the parent.

**Is `effect` the new `ngOnChanges`?** Only when you must do something outside Angular. To derive a value, use `computed`.

**What happens to `setTimeout` in a zoneless app?** It works, but nobody checks the page afterwards. If it changes a signal, the page updates.

**Why does the pipe not see my change?** It is pure, and you changed the array in place.

**AOT or JIT?** Ahead-of-time compilation turns templates into code during the build. It finds errors early and the browser does not need the compiler. Just-in-time does this in the browser. AOT has been the default for years.

### How to answer

Give the short answer first, then the reason, then one case where it matters. "OnPush skips a component whose inputs have the same references. That is why we replace arrays and do not push into them. I once had a table that did not refresh for this reason." If you do not know a new feature, say so, and explain how you would solve the task with what you know.

### Exercise

Change this class to present style. The parent sometimes changes `items`.

```typescript
export class Summary implements OnChanges {
  @Input() items: Item[] = [];
  @Output() cleared = new EventEmitter<void>();
  total = 0;
  constructor(private log: LogService) {}
  ngOnChanges() {
    this.total = this.items.reduce((sum, i) => sum + i.price, 0);
  }
}
```

### Solution

```typescript
export class Summary {
  private readonly log = inject(LogService);
  readonly items = input<Item[]>([]);
  readonly cleared = output<void>();
  readonly total = computed(() =>
    this.items().reduce((sum, i) => sum + i.price, 0),
  );
}
```

`total` was a stored copy that a hook kept up to date. Now it is derived, so the hook is gone. Templates of parents do not change, but the own template must read `items()` and `total()` with brackets.

### Key points

- Know both columns of the dictionary, and say which one you would use in new code.
- A lazy NgModule has its own injector, so its providers are separate instances.
- Upgrade one major version at a time and keep optional changes apart.
- A change in place gives results that depend on who read the signal first.

### Questions

Question: What is an NgModule, and do you still need it?
Answer: It groups components, directives and pipes and says what their templates may use and what is visible outside. Since standalone components list their own imports, new code does not need it. You still read it in older projects and some libraries.

Question: What is the difference between ng-template, ng-container and ng-content?
Answer: ng-template holds markup that is not rendered until a directive or outlet creates it. ng-container groups elements without adding one to the page. ng-content shows markup that the parent wrote between the component's tags.

Question: How would you upgrade an app that is four major versions behind?
Answer: One major version at a time with ng update, building, testing and committing after each. First I would check the libraries and make sure that the most important ways through the app have tests. New styles such as signals or zoneless come afterwards as separate steps.

Question: What is the difference between AOT and JIT compilation?
Answer: AOT compiles templates during the build, so the browser gets finished code, template errors are found early, and the compiler is not shipped. JIT compiles in the browser at start. AOT is the normal way for development and production today.

Question: What is the difference between AngularJS and Angular?
Answer: AngularJS is version 1, with JavaScript controllers, scopes and two-way binding everywhere. Angular from version 2 on is a new framework with TypeScript, components and a compiler. AngularJS is no longer maintained.

## Scenario questions for Angular developers
In longer questions, the interviewer watches how you think. A good answer has a fixed shape: ask one or two questions, name the likely causes in order, say how you would check, and give a repair with its price. Read each scenario, answer it aloud, and then compare.

### The page does not update

**Question:** "A list shows old data after a user adds an item. A reload shows it."

**Answer:** The server has the item, so the problem is in the browser. First I look at how the list is held. If the code pushes into an array inside a signal or an OnPush input, the reference is the same and nobody is told. I replace the array. If the list is a resource or a cached stream with `shareReplay`, it still holds the old answer. I reload it after the save. If the state is in a service, I check whether the form and the list have the **same instance**, because an extra entry in `providers` makes two. Angular DevTools shows the injector tree.

### The search shows wrong results

**Question:** "Users type fast, and sometimes the results belong to an earlier text."

**Answer:** This is a race. Each text sends a request, and a slow old answer arrives last. With RxJS, I use `debounceTime` and `switchMap`, which cancels the old request. With a resource, the change of the parameter cancels it. I would also put `catchError` into the inner stream, so that one failed request does not end the search.

### The app is slow in the afternoon

**Question:** "In the morning everything is fast. After some hours the tab needs much memory."

**Answer:** Growth over time means a leak. I open and close the same page ten times, take memory snapshots and look for destroyed components that are still there. The usual reasons are subscriptions to streams without an end, such as a socket or `router.events`, timers, listeners on `window`, and arrays in root services that only grow. The repair is `takeUntilDestroyed`, `toSignal` or `DestroyRef`, and a limit for the lists.

### Design a table for all teams

**Question:** "Ten teams need a table with sorting, paging and their own cells. How do you design the component?"

**Ask first:** How many rows? Does the server sort and page? Must it work on phones?

**Answer:** Inputs are the rows, the columns and the total number. Outputs are `sortChanged` and `pageChanged`, because the table should not load data itself. For cells, teams pass an `ng-template` for each column, which the table shows with `ngTemplateOutlet` and the row as context. So I do not need an option for every wish. Rows are tracked by a function that the user gives. The markup is a real `<table>`, with sort buttons in the headers and `aria-sort`. Large lists use virtual scrolling. I would first check whether the table of the Angular CDK already does most of this.

### Sign-in and expired tokens

**Question:** "Access tokens live ten minutes. How do you renew them without disturbing the user?"

**Answer:** An interceptor adds the token. When a request comes back with 401, it asks for a new token and repeats the request once. The difficult part is that five requests can fail at the same moment, and only **one** renewal may run. So the renewal is one shared stream, and all waiting requests use it. If it fails, I sign the user out and keep the address, so that they come back to it.

```typescript
@Injectable({ providedIn: 'root' })
export class TokenRefresh {
  private readonly auth = inject(AuthApi);
  private running$: Observable<string> | null = null;

  refresh() {
    this.running$ ??= this.auth.renew().pipe(
      finalize(() => (this.running$ = null)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    return this.running$;
  }
}
```

The interceptor uses `switchMap` on `refresh()` and sends a copy of the request with the new token. The request for the renewal itself must not go through this logic, or it waits for itself.

### Move an old app to the present

**Question:** "We have 300 components with modules, Zone.js and `BehaviorSubject` stores. The team wants signals. What is your plan?"

**Answer:** No big rewrite, because the app must go on. First the version upgrades, one major at a time. Then changes that a tool can do: control flow, standalone, `inject`, signal inputs. Each is one commit for one area, with tests before it. New features use signals from the first day. In old services, I can keep the `BehaviorSubject` inside and offer `toSignal` outside, so that readers move one by one. Zoneless comes last, because it needs every changing value to be a signal or marked. I would switch it on in a test environment first and look for pages that stop updating. Stable screens that nobody touches stay as they are.

### Several teams, one app

**Question:** "Four teams work on one shop. How do you structure the code?"

**Answer:** By feature, not by kind of file. Folders such as `cart`, `search` and `account` each contain pages, components and services, and export little. Lint rules forbid that one feature imports the inside of another. Each feature is a lazy route. Splitting into several separately released apps, called micro frontends, solves problems of independent releases, but it costs shared versions, larger downloads and harder testing. I would do it only if teams really need to release alone.

### Exercise

Answer aloud in two minutes: "After the move to zoneless, a page with a map does not show the chosen place, although the click arrives." What do you ask, what do you suspect, what do you do?

### Solution

I ask how the click arrives. A map library calls its own callback, not a template event, so Angular gets no notice. I suspect that the callback sets a plain field, and that Zone.js caused the update before. I check by logging in the callback and looking at the field in DevTools. The repair is a signal for the chosen place, set in the callback. Then I search for other callbacks of outside libraries, sockets and timers that set plain fields, because they have the same problem. I would also check that the map is removed when the component is destroyed.

### Key points

- Ask, name causes in order, check, repair, and say what it costs.
- "Does not update" means a changed object in place, an old cache, a second instance or a missing notice.
- "Wrong answer sometimes" means a race, and "slower over time" means a leak.
- For shared components, leave data loading outside and let users pass templates.
- Change old apps in small steps, with tools and tests, and leave stable parts alone.

### Questions

Question: Several requests fail with 401 at the same time. How do you avoid several token renewals?
Answer: Keep the running renewal as one shared Observable. The first failed request starts it, and the others wait for the same one. After it ends, the reference is cleared. Each request is then repeated once with the new token.

Question: How do you design a reusable component so that it does not end up with fifty inputs?
Answer: Let it do one job and give no data loading to it. Let users pass content with projection or templates for the parts that differ. Offer a few clear inputs and outputs, and split it into smaller parts that can be combined.

Question: How would you structure a large Angular app?
Answer: By features that are lazy routes, each with its own components, state and services and a small public part. Shared code is limited to a design system and technical services. Lint rules check the borders, so that features do not depend on each other's inside.

Question: What do you check when a page stops updating after the move to zoneless?
Answer: I look for values that change outside of template events, for example in timers, sockets and callbacks of other libraries, and are stored in plain fields. These must become signals, or the code must call markForCheck.
