---
title: Quality and a complete project
level: advanced
---

## Testing Angular code
A test runs a piece of your app and compares the result with what you expect. Good tests let you change code without fear. Angular projects come ready for them: `ng test` runs all files that end in `.spec.ts`. New projects use the test runner **Vitest** since version 21. Older ones use Jasmine with Karma. The functions `describe`, `it` and `expect` look the same in both.

### Three levels

1. **Plain functions and stores**, without Angular. They are fast, so put rules there and test them well.
2. **Components** with `TestBed`: class and template together.
3. **End-to-end tests** in a real browser with a tool such as Playwright, for the few most important ways through the app.

### A service

```typescript
describe('CartStore', () => {
  it('adds up the lines', () => {
    const store = TestBed.inject(CartStore);
    store.add({ id: 1, name: 'Tea', price: 4, count: 2 });
    store.add({ id: 2, name: 'Cup', price: 9, count: 1 });
    expect(store.total()).toBe(17);
  });
});
```

`TestBed` is a small Angular environment for tests, with its own injector. `TestBed.inject` gives an instance as in the app. Each test starts with a fresh injector, so the cart is empty again.

### A component

```typescript
it('reports the id when the user deletes', async () => {
  const fixture = TestBed.createComponent(OrderRow);
  fixture.componentRef.setInput('order', { id: 7, title: 'Lamp' });
  const removed: number[] = [];
  fixture.componentInstance.removed.subscribe((id) => removed.push(id));
  await fixture.whenStable();

  const page: HTMLElement = fixture.nativeElement;
  expect(page.textContent).toContain('Lamp');

  page.querySelector('button')!.click();
  expect(removed).toEqual([7]);
});
```

- The **fixture** holds the component and its elements.
- `setInput` sets an input as a parent would.
- `await fixture.whenStable()` waits until Angular has updated the page. In older tests you see `fixture.detectChanges()`, which starts the update by hand.
- The test looks at text and presses a button. It does not call private methods.

Write tests from the view of the user. A test that checks `component.isOpen` fails after a rename, although the app still works. Many teams use Testing Library, which finds elements by role and visible name, or the **component harnesses** of Angular Material, which hide the inner HTML of a component.

### Replacing dependencies

```typescript
beforeEach(() => {
  TestBed.configureTestingModule({
    providers: [
      { provide: OrderApi, useValue: { list: () => of([{ id: 1 }]) } },
    ],
  });
});
```

This is the reward for dependency injection. The component asks for `OrderApi` and gets an object that answers at once. Replace what is slow or outside your control: the server, the clock, random values. Do not replace everything. A test in which every part is fake only checks your fakes.

If a service stands in the `providers` of the component itself, this list does not reach it, because the component's own provider is found first. Use `TestBed.overrideComponent`.

### Testing requests

```typescript
TestBed.configureTestingModule({
  providers: [provideHttpClient(), provideHttpClientTesting()],
});
const api = TestBed.inject(OrderApi);
const backend = TestBed.inject(HttpTestingController);

let result: Order[] = [];
api.list(2).subscribe((orders) => (result = orders));

const call = backend.expectOne('/api/orders?page=2');
expect(call.request.method).toBe('GET');
call.flush([{ id: 5 }]);
expect(result.length).toBe(1);
backend.verify();
```

No real request leaves. `expectOne` finds the waiting request and fails if there is none or more than one. `flush` sends the answer, and you can give a status for the error case: `call.flush('no', { status: 500, statusText: 'Error' })`. `verify` checks that no unexpected request remains.

### Time and routes

For debounce and timers, do not wait really. Use the fake timers of the runner: `vi.useFakeTimers()`, then `await vi.advanceTimersByTimeAsync(300)`. In Zone.js projects, `fakeAsync` with `tick(300)` does the same.

`RouterTestingHarness` opens a route in a test. A guard is a function, so test it directly: `TestBed.runInInjectionContext(() => adminOnly(route, segments, snapshot))`.

### What to test

- Rules and calculations, with limits: zero, one, too many.
- What the user can do in a component, and its error state.
- Every bug you repair: first a test that fails, then the repair.

Do not test Angular itself, such as that a binding works. A high coverage number says that lines ran, not that results were checked.

### Exercise

`Stepper` from the lesson on inputs shows a value with minus and plus buttons. Write a test: start at 3, press plus twice, and check that the page shows 5.

### Solution

```typescript
it('counts up', async () => {
  const fixture = TestBed.createComponent(Stepper);
  fixture.componentRef.setInput('value', 3);
  await fixture.whenStable();
  const page: HTMLElement = fixture.nativeElement;
  const plus = page.querySelectorAll('button')[1];
  plus.click();
  plus.click();
  await fixture.whenStable();
  expect(page.textContent).toContain('5');
});
```

The second wait is needed, because the page is updated after the clicks and not during them.

### Key points

- Put rules into plain functions and services, where tests are fast.
- Test components through the page: text, clicks and outputs.
- Wait with `whenStable` after a change before you look at the page.
- Replace the outside world with providers, not the parts you want to test.
- `HttpTestingController` answers requests without a server.

### Questions

Question: How do you test a component that loads data from a service?
Answer: I provide a fake of the service in TestBed that returns known data, create the component, wait for it to be stable and check the page. Then I do the same with an error, to see the error state. The real service is tested on its own with HttpTestingController.

Question: What is TestBed?
Answer: It is a test environment that builds an injector and creates components as the app does. You configure providers in it, so dependencies can be replaced. createComponent returns a fixture with the component and its elements.

Question: You provide a fake service in TestBed, but the component still uses the real one. Why?
Answer: The component lists the service in its own providers, and the search for a dependency starts there. Override the provider of the component with TestBed.overrideComponent.

Question: What makes a component test break without a real error?
Answer: It checks inner details, such as private fields or exact CSS classes. A rename breaks it although users see no difference. Tests should use visible text, roles and events.

## Security and accessibility
Two qualities are easy to forget, because the app looks fine without them. A page can be attacked, and a page can shut people out. Interviewers ask about both, and for many companies they are legal duties.

### Scripts from strangers

In **cross-site scripting**, short XSS, an attacker gets their text shown as code on your page, for example in a comment. The script then acts with the rights of the reader.

Angular treats every value as unsafe. Text in `{{ }}` is shown as text. If you bind HTML, dangerous parts are removed:

```html
<p>{{ comment }}</p>
<div [innerHTML]="comment"></div>
```

For `<b>Hi</b><script>steal()</script>`, the first line shows all characters as they are. The second shows a bold "Hi", and the script is gone. The same cleaning, called **sanitization**, covers addresses: `javascript:` links do not work.

You can break the protection yourself:

- `bypassSecurityTrustHtml` turns the cleaning off. Use it only for text that your own team wrote, never for user text.
- `element.nativeElement.innerHTML = text` goes around Angular completely.
- A template made from user text at run time is code. Never do it.

Add a **Content Security Policy**, a response header that tells the browser which scripts may run. It is the second wall if the first one has a hole.

### Tokens and requests

- Everything in the bundle can be read by everybody. A key for a paid service does not belong there. Call such a service from your server.
- A token in `localStorage` can be read by any script on the page. A cookie with `HttpOnly` cannot. But a cookie is sent automatically, so requests from a foreign page could use it. This attack is called **CSRF**.
- Against CSRF, `HttpClient` supports a common method: the server sets a cookie `XSRF-TOKEN`, and Angular copies its value into the header `X-XSRF-TOKEN` of changing requests to your own address. A foreign page cannot read the cookie, so it cannot send the header.
- Guards and hidden buttons protect nothing. The server checks every request.

Keep packages current and look at the report of `npm audit`.

### An app for everybody

Some people use the keyboard only, some hear the page through a **screen reader**, some need large text. Most of the work is normal, correct HTML.

- Use `<button>` for actions and `<a routerLink>` for navigation. A `<div (click)>` cannot be reached by keyboard and says nothing to a screen reader.
- Every field has a `<label>`. Placeholder text is no label.
- Every image has an `alt`, which is empty for decoration.
- Do not show meaning by color alone.

Bind ARIA attributes with `attr`, for what HTML cannot say:

```html
<button
  type="button"
  [attr.aria-expanded]="isOpen()"
  aria-controls="filters"
  (click)="toggle()"
>
  Filters
</button>
<div id="filters" [hidden]="!isOpen()">...</div>
```

For error messages, connect text and field with `[attr.aria-describedby]` and set `[attr.aria-invalid]`.

### What a single-page app must add

With normal pages, the browser tells a screen reader that a new page is there. With a router, nothing happens for someone who cannot see. So after each navigation:

1. change the title, with `title` in the route,
2. move the focus to the main heading or the content.

```typescript
private readonly main =
  viewChild.required<ElementRef<HTMLElement>>('main');

constructor() {
  inject(Router).events.pipe(
    filter((e) => e instanceof NavigationEnd),
    skip(1),
    takeUntilDestroyed(),
  ).subscribe(() => this.main().nativeElement.focus());
}
```

The element needs `tabindex="-1"` to take the focus. The first navigation is skipped, because the browser has just opened the page.

For messages that appear without focus, such as "Saved", use a live region: `<p aria-live="polite">{{ message() }}</p>`, which is always on the page and changes its text.

### Ready parts

A correct dialog traps the focus, closes with Escape and gives the focus back. A menu needs arrow keys. This is a lot of work. The **Angular CDK** has tools for it: `cdkTrapFocus`, `LiveAnnouncer`, overlays and key managers. **Angular Aria** offers patterns such as tabs, menus and lists with behavior but without a look. **Angular Material** has finished components.

### Checking

Put the mouse away and use the app with Tab, Enter, Escape and arrows. Can you see where you are? Run an automatic checker such as axe, and the accessibility rules of Angular ESLint. Tools find only a part of the problems, so also try a screen reader for the main ways through your app.

### Exercise

Find five problems.

```html
<div class="btn" (click)="remove()"><img src="/bin.svg" /></div>
<input placeholder="Email" [class.red]="hasError()" />
<div [innerHTML]="trusted(bio())"></div>
```

`trusted` calls `bypassSecurityTrustHtml`.

### Solution

1. The `div` is not reachable by keyboard and has no role. Use a `<button type="button">`.
2. The image has no text, so nobody knows what the button does. Give the button `aria-label="Delete entry"` and the image `alt=""`.
3. The field has no label.
4. The error is shown only by color. Add a text, connect it with `aria-describedby`, and set `aria-invalid`.
5. `trusted` turns off the protection for text that a user wrote, which is an open door for XSS. Bind `bio()` directly, or show it as text.

### Key points

- Angular shows text as text and cleans bound HTML. Do not bypass this for user content.
- The browser holds no secrets, and the server checks all rights.
- Use real buttons, links and labels first, ARIA second.
- After a route change, set the title and move the focus.
- Test with the keyboard, not only with a tool.

### Questions

Question: How does Angular protect against XSS, and how can you lose the protection?
Answer: It escapes interpolated text and sanitizes values bound to HTML, styles or addresses. You lose it with the bypassSecurityTrust functions, by writing innerHTML on the native element, or by building templates from user text. A Content Security Policy adds a second protection.

Question: Where would you store a sign-in token?
Answer: Preferably in a cookie with HttpOnly, Secure and SameSite, because scripts cannot read it. Then changing requests need protection against CSRF. A token in localStorage is simple but any injected script can steal it.

Question: What must a single-page app do for screen reader users when the route changes?
Answer: Nothing is announced automatically, because no page is loaded. The app should set a new document title and move the focus to the main heading or the main area, so that the user knows where they are.

Question: Why is a div with a click handler not a button?
Answer: It gets no keyboard focus, does not react to Enter or Space, and has no role for assistive technology. All that would have to be added by hand. A button element has it built in.

## Project: a room booking app
In this lesson you build the core of an app for booking meeting rooms. Users see the bookings of a day, add one, and cancel one. Two bookings of one room must not overlap. The project joins what you have learned: rules, a service, a resource, a form, a route and a test.

### Plan

```text
src/app/
  app.config.ts
  app.routes.ts
  bookings/
    overlap.ts            rules, no Angular
    overlap.spec.ts
    booking-api.ts        requests
    day-page.ts           the page
    booking-form.ts       the form
```

First ask which state exists. The **day** belongs in the address, because people share links. The **bookings** come from the server, so they are a resource. The **entries** of the form are the form's own model. Nothing else is needed, so there is no store.

### Step 1: the rule

The most important logic is one function. Times are minutes since midnight, because numbers are easy to compare.

```typescript
interface Booking {
  id: number;
  room: string;
  from: number;
  to: number;
}

function findConflict(all: Booking[], wish: Omit<Booking, 'id'>) {
  return all.find(
    (b) => b.room === wish.room && wish.from < b.to && b.from < wish.to,
  );
}

const day: Booking[] = [
  { id: 1, room: 'Blue', from: 540, to: 600 },
  { id: 2, room: 'Blue', from: 660, to: 720 },
];
console.log(findConflict(day, { room: 'Blue', from: 600, to: 660 }));
console.log(findConflict(day, { room: 'Blue', from: 590, to: 670 })?.id);
console.log(findConflict(day, { room: 'Green', from: 540, to: 600 }));
```

Output:
```text
undefined
1
undefined
```

Two periods overlap when each one starts before the other ends. With `<` and not `<=`, a booking may start exactly when another ends. Test these limits first, because this is where such code usually fails.

### Step 2: requests

```typescript
@Injectable({ providedIn: 'root' })
export class BookingApi {
  private readonly http = inject(HttpClient);

  create(day: string, wish: Omit<Booking, 'id'>) {
    return this.http.post<Booking>(`/api/days/${day}/bookings`, wish);
  }

  cancel(id: number) {
    return this.http.delete<void>(`/api/bookings/${id}`);
  }
}
```

### Step 3: the route and the page

```typescript
export const routes: Routes = [
  {
    path: 'days/:day',
    title: 'Bookings',
    loadComponent: () => import('./bookings/day-page').then((m) => m.DayPage),
  },
];
```

```typescript
@Component({
  selector: 'app-day-page',
  imports: [BookingForm, RouterLink],
  templateUrl: './day-page.html',
})
export class DayPage {
  private readonly api = inject(BookingApi);
  readonly day = input.required<string>();
  readonly message = signal('');

  readonly bookings = httpResource<Booking[]>(
    () => `/api/days/${this.day()}/bookings`,
    { defaultValue: [] },
  );

  async cancel(booking: Booking) {
    try {
      await firstValueFrom(this.api.cancel(booking.id));
      this.message.set(`Booking in room ${booking.room} cancelled.`);
    } catch {
      this.message.set('This did not work. Please try again.');
    }
    this.bookings.reload();
  }
}
```

The day comes from the address through input binding. A link to the next day changes only the parameter, and the resource loads again by itself. After a change, the page asks the server for the new list. This is also right after an error, because another person may have cancelled the booking already.

```html
<h1>Bookings on {{ day() }}</h1>
<p aria-live="polite">{{ message() }}</p>

@if (bookings.error()) {
  <button (click)="bookings.reload()">Loading failed. Try again</button>
} @else {
  @for (b of bookings.value(); track b.id) {
    <article>
      {{ b.room }}: {{ b.from }} to {{ b.to }}
      <button (click)="cancel(b)">Cancel booking</button>
    </article>
  } @empty {
    <p>{{ bookings.isLoading() ? 'Loading...' : 'All rooms are free.' }}</p>
  }
  <app-booking-form
    [day]="day()" [existing]="bookings.value()" (booked)="bookings.reload()" />
}
```

### Step 4: the form

```typescript
export class BookingForm {
  private readonly api = inject(BookingApi);
  readonly day = input.required<string>();
  readonly existing = input.required<Booking[]>();
  readonly booked = output<void>();

  readonly wish = signal({ room: 'Blue', from: 540, to: 600 });
  readonly bookingForm = form(this.wish, (path) => {
    validate(path.to, ({ value, valueOf }) =>
      value() <= valueOf(path.from)
        ? { kind: 'order', message: 'The end must be after the start.' }
        : undefined,
    );
    validate(path, ({ value }) =>
      findConflict(this.existing(), value())
        ? { kind: 'conflict', message: 'The room is taken at this time.' }
        : undefined,
    );
  }, { submission: { action: async () => this.save() } });

  private async save() {
    try {
      await firstValueFrom(this.api.create(this.day(), this.wish()));
      this.booked.emit();
      return undefined;
    } catch {
      return { kind: 'server', message: 'The room was just taken.' };
    }
  }
}
```

The second rule reads the input `existing`, which is a signal. When the list is loaded again, the rule runs again. The template binds `[formRoot]="bookingForm"` and the fields, as in the lesson on Signal Forms, and shows `bookingForm().errors()` above the button.

The check in the browser is only for comfort. Two people can press the button in the same second. So the **server** must check again and answer with 409, and the form shows that answer.

### Step 5: what is missing for real use

- Tests for `findConflict` at its limits, for the page with a fake `BookingApi`, and one end-to-end test that books and cancels.
- A pipe that writes 540 as 09:00.
- Sign-in with an interceptor, and rights on the server: who may cancel whose booking?
- A lazy route for reports, and a budget for the bundle size.

### Exercise

Write the function for that pipe: 540 becomes "09:00", 605 becomes "10:05". Then find the free periods of a room between 480 and 1080 for a sorted list of bookings.

### Solution

```typescript
const clock = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:` +
  String(m % 60).padStart(2, '0');

function freePeriods(taken: { from: number; to: number }[]) {
  const free: string[] = [];
  let start = 480;
  for (const { from, to } of [...taken, { from: 1080, to: 1080 }]) {
    if (from > start) free.push(`${clock(start)}-${clock(from)}`);
    start = Math.max(start, to);
  }
  return free;
}

console.log(clock(605));
console.log(freePeriods([{ from: 540, to: 600 }, { from: 660, to: 720 }]));
```

Output:
```text
10:05
[ '08:00-09:00', '10:00-11:00', '12:00-18:00' ]
```

An extra entry at the end of the day closes the last gap, so no special case is needed after the loop.

### Key points

- Decide first where each state lives: address, server, form or component.
- Put the rules into plain functions and test their limits.
- After a change, load the list again, also after an error.
- Checks in the browser are for comfort. The server decides.

### Questions

Question: Why does this app have no global store?
Answer: The day is in the address, the bookings are server data in a resource, and the entries belong to the form. Nothing is left that distant parts must share. A store would only add a second copy that can get old.

Question: The form already checks for conflicts. Why must the server check too?
Answer: Another user can book the same room after the list was loaded, and a request can be sent without the app. Only the server sees all bookings at one moment, so it must check and answer with a conflict error.

Question: How do you test whether two periods overlap?
Answer: They overlap when the first starts before the second ends and the second starts before the first ends. With strict comparison, periods that only touch do not overlap. I test touching, containing, equal and separate periods.
