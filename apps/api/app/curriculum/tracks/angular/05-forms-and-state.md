---
title: Forms and shared state
level: intermediate
---

## Reactive and template-driven forms
A form looks simple until you list what it must do: check the entries, show errors at the right moment, compare two fields, ask the server whether a name is free, block a double submit. Angular has three form systems. This lesson covers the two that you find in existing code, and the next one the newest.

### Template-driven forms

You write `[(ngModel)]` on each field, and Angular builds the form model from the template.

```html
<form #f="ngForm" (ngSubmit)="send()">
  <input name="email" type="email" required [(ngModel)]="email" />
  <button [disabled]="f.invalid">Send</button>
</form>
```

It needs `FormsModule` and is quick for one or two fields. The rules are spread over the template, and tests need a rendered page. So larger forms use the second way.

### Reactive forms

Here you build the model in the class, and the template only connects to it.

```typescript
@Component({
  selector: 'app-sign-up',
  imports: [ReactiveFormsModule],
  templateUrl: './sign-up.html',
})
export class SignUp {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(10)]],
    news: [false],
  });

  send() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const data = this.form.getRawValue();
    console.log(data.email);
  }
}
```

```html
<form [formGroup]="form" (ngSubmit)="send()">
  <label for="email">Email</label>
  <input id="email" type="email" formControlName="email" />
  @let email = form.controls.email;
  @if (email.touched && email.hasError('required')) {
    <p>Please enter your email address.</p>
  } @else if (email.touched && email.hasError('email')) {
    <p>This is not a complete address.</p>
  }
  <button>Create account</button>
</form>
```

There are three building blocks. A **FormControl** is one field. A **FormGroup** is a set of named fields. A **FormArray** is a list of any length, for example phone numbers, with `push` and `removeAt`. The builder is a short way to write them. All are typed, so `data.email` is a string.

With the plain `FormBuilder`, `reset()` sets each field to `null`, and the types include `null`. `NonNullableFormBuilder` goes back to the start value instead.

### The state of a field

| Pair | Meaning |
|---|---|
| `valid` / `invalid` | do all validators agree? |
| `touched` / `untouched` | has the user left the field once? |
| `dirty` / `pristine` | has the user changed the value? |
| `pending` | an asynchronous check is running |
| `disabled` / `enabled` | a disabled field is left out of `value` |

Show an error when the field is `touched`, not at the first letter. On submit, `markAllAsTouched` shows all errors at once. A submit button that is disabled as long as the form is invalid gives no hint what is wrong, so let the user press it and then explain.

`form.value` leaves out disabled fields. `getRawValue()` includes them. `setValue` needs every field, and `patchValue` takes some.

### Your own validators

A validator is a function. It gets the control and returns `null` when all is well, or an object that names the error.

```typescript
export const passwordsMatch: ValidatorFn = (group) => {
  const first = group.get('password')?.value;
  const second = group.get('repeat')?.value;
  return first === second ? null : { different: true };
};

this.fb.group({ password: [''], repeat: [''] }, { validators: passwordsMatch });
```

A rule about two fields belongs to the group that holds both, and the error is then on the group: `form.hasError('different')`.

An asynchronous validator returns an Observable or a promise, for example to ask whether a name is taken. It runs only when the normal validators agree. Delay it with `timer(400).pipe(switchMap(() => ...))`, or the server gets a request for each letter. Angular cancels the old check when the value changes.

### Reacting to changes

`valueChanges` is an Observable on each control and group. A typical use is: when the country changes, load the list of regions. Two traps wait here. If you set the same field inside its own `valueChanges`, you get an endless loop. Pass `{ emitEvent: false }` to `setValue` to stop it. And in the `valueChanges` of a single control, the parent group still has the old value, because parents are updated afterwards.

### Your own field components

A date picker should work with `formControlName` like an `<input>`. For this it implements the interface **ControlValueAccessor**.

| Method | Called |
|---|---|
| `writeValue(value)` | when the form sets the value |
| `registerOnChange(fn)` | once; keep `fn` and call it when the user changes the value |
| `registerOnTouched(fn)` | once; call it when the user leaves the field |
| `setDisabledState(isDisabled)` | when the form disables the field |

It registers itself with the provider `{ provide: NG_VALUE_ACCESSOR, useExisting: DatePicker, multi: true }`. Interviewers like this topic, because it shows that you understand the border between form and field.

### Exercise

Write a validator `range(min, max)` for a number field. It returns `{ range: { min, max } }` for a value outside. An empty value is fine, because "required" is another rule. Write it as a plain function on a value and test it.

### Solution

```typescript
type Errors = { range: { min: number; max: number } } | null;

function range(min: number, max: number) {
  return (control: { value: number | null }): Errors => {
    const value = control.value;
    if (value === null) return null;
    return value < min || value > max ? { range: { min, max } } : null;
  };
}

const guests = range(1, 8);
console.log(guests({ value: 4 }));
console.log(guests({ value: null }));
console.log(JSON.stringify(guests({ value: 9 })));
```

Output:
```text
null
null
{"range":{"min":1,"max":8}}
```

A function that takes settings and returns the validator is the usual pattern. The limits in the error object let the template write "Between 1 and 8".

### Key points

- Template-driven forms build the model from the template, reactive forms in the class.
- Show errors when a field is touched, and mark all as touched on submit.
- A rule about several fields belongs to their group.
- Disabled fields are missing in `value` but present in `getRawValue()`.
- `ControlValueAccessor` connects your own component with a form.

### Questions

Question: What is the difference between template-driven and reactive forms?
Answer: In template-driven forms, directives such as ngModel create the model, and the rules stand in the template. In reactive forms, the class creates the model, and the template connects to it. Reactive forms are typed, easier to test and better for dynamic fields.

Question: What does a validator return?
Answer: null when the value is valid, or an object whose key names the error, with details as its value. An asynchronous validator returns an Observable or a promise of the same.

Question: Why is a field missing in form.value?
Answer: It is disabled, and value contains only enabled fields. getRawValue returns all of them. Decide on purpose whether the server needs the disabled value.

Question: What is a ControlValueAccessor?
Answer: An interface that lets a component act as a form field. The form calls writeValue to set the value, and the component calls the registered functions when the user changes the value or leaves the field. Then it works with ngModel and formControlName.

## Signal Forms
Reactive forms have a problem: the data exists twice, once in your model and once in the form, and you copy between them. **Signal Forms**, stable since version 22, turn this around. Your data lives in a normal signal, and the form is a view on it.

### Model, form and fields

```typescript
import {
  FormField, FormRoot, email, form, minLength, required,
} from '@angular/forms/signals';

@Component({
  selector: 'app-sign-up',
  imports: [FormField, FormRoot],
  templateUrl: './sign-up.html',
})
export class SignUp {
  private readonly api = inject(AccountApi);
  readonly model = signal({ email: '', password: '' });

  readonly signUp = form(
    this.model,
    (path) => {
      required(path.email, { message: 'Enter your email address.' });
      email(path.email, { message: 'This address is not complete.' });
      required(path.password, { message: 'Choose a password.' });
      minLength(path.password, 10, { message: 'Use 10 characters or more.' });
    },
    { submission: { action: async () => this.save() } },
  );

  private async save() {
    await firstValueFrom(this.api.create(this.model()));
  }
}
```

1. `model` is a signal with your data. It is the only place where the values live.
2. `form(model, schema)` creates a **field tree**. It has the same shape as the model, so `signUp.email` is the field for `model().email`.
3. The **schema** function runs once. Its `path` describes where a rule applies. You call rule functions on paths. You do not read values there.

```html
<form [formRoot]="signUp">
  <label for="email">Email</label>
  <input id="email" type="email" [formField]="signUp.email" />
  @if (signUp.email().touched()) {
    @for (error of signUp.email().errors(); track error.kind) {
      <p>{{ error.message }}</p>
    }
  }

  <label for="password">Password</label>
  <input id="password" type="password" [formField]="signUp.password" />

  <button [disabled]="signUp().submitting()">Create account</button>
</form>
```

`[formField]` connects an input with a field in both directions. `[formRoot]` handles the submit event: it stops the page load, marks the fields as touched, and calls the action only when the form is valid.

Pay attention to the brackets. `signUp.email` is the field, for binding. `signUp.email()` is its **state**, with signals such as `value()`, `errors()`, `valid()`, `invalid()`, `touched()`, `dirty()`, `pending()`, `disabled()`. And `signUp()` is the state of the whole form.

Changing the model changes the form. `this.model.set({ email: '', password: '' })` clears the fields. To also clear touched and dirty, call `signUp().reset()`.

### Rules that depend on other fields

```typescript
readonly trip = form(this.data, (path) => {
  required(path.returnDate, {
    when: ({ valueOf }) => valueOf(path.isReturn),
    message: 'Choose a day for the way back.',
  });
  validate(path.returnDate, ({ value, valueOf }) =>
    value() !== '' && value() < valueOf(path.startDate)
      ? { kind: 'order', message: 'The return is before the start.' }
      : undefined,
  );
  disabled(path.voucher, { when: ({ valueOf }) => valueOf(path.isFree) });
});
```

`valueOf` reads another field, and the rule runs again when that field changes. In reactive forms you need a group validator or a subscription for this. The error stands at the field where the user should see it. `validate` returns an object with a `kind`, or nothing.

| Function | Purpose |
|---|---|
| `required`, `email`, `pattern` | usual checks |
| `min`, `max`, `minLength`, `maxLength` | limits |
| `validate` | your own rule |
| `validateHttp`, `validateAsync` | ask a server |
| `validateStandardSchema` | rules from a schema library |
| `disabled`, `readonly`, `hidden` | behavior of a field |
| `debounce` | delays the update of the model |
| `applyEach` | rules for each item of a list |

### Lists

For an array in the model, `applyEach` sets the rules of one item. You add and remove items in the model itself, with no special class such as `FormArray`.

```typescript
readonly order = signal({ lines: [{ name: '', count: 1 }] });
readonly orderForm = form(this.order, (path) => {
  applyEach(path.lines, (line) => {
    required(line.name);
    min(line.count, 1);
  });
});

addLine() {
  this.order.update((o) => ({
    ...o,
    lines: [...o.lines, { name: '', count: 1 }],
  }));
}
```

In the template, loop over `orderForm.lines` and bind `line.name` of each.

### Errors from the server

The action can return errors. `{ kind: 'taken', message: 'Already used.', fieldTree: field.email }` puts the message at the email field, where `field` is the argument of the action. While the action runs, `submitting()` is true, so a double click does nothing.

### Your own field component

With Signal Forms, a custom field needs only one thing: a `model` with the name `value`.

```typescript
@Component({
  selector: 'app-star-field',
  template: `
    @for (n of [1, 2, 3, 4, 5]; track n) {
      <button type="button" (click)="value.set(n)">{{ n }}</button>
    }
  `,
})
export class StarField implements FormValueControl<number> {
  readonly value = model(0);
}
```

Use it as `<app-star-field [formField]="review.stars" />`. If you add inputs such as `disabled`, `errors` or `invalid`, the form fills them. For a checkbox, the interface is `FormCheckboxControl` with a `checked` model.

### Which system to choose

For new apps on version 22 or later, take Signal Forms. In an app with many reactive forms, both can live side by side, and there are helper functions for mixing them during a move. A good reactive form does not have to be rewritten. For a single search field, a signal with an `(input)` handler is enough.

### Exercise

A booking has `name`, `guests` and `note`. The name is required. Guests are between 1 and 8. The note is required only for more than 6 guests. Write model and form.

### Solution

```typescript
readonly booking = signal({ name: '', guests: 2, note: '' });

readonly bookingForm = form(this.booking, (path) => {
  required(path.name, { message: 'Who is the table for?' });
  min(path.guests, 1, { message: 'At least one guest.' });
  max(path.guests, 8, { message: 'We have tables for up to 8.' });
  required(path.note, {
    when: ({ valueOf }) => valueOf(path.guests) > 6,
    message: 'Tell us about your group.',
  });
});
```

All rules stand in one place and can be read like a list. When the guests change from 6 to 7, the note becomes required at once, without a subscription.

### Key points

- The data lives in one signal, and the form is a view on it.
- `form.email` is the field, and `form.email()` is its state.
- Rules are functions on paths, and `valueOf` reads other fields.
- `[formField]` connects inputs, and `[formRoot]` handles the submit.
- A custom field needs a `value` model, not a ControlValueAccessor.

### Questions

Question: What is the main idea of Signal Forms compared with reactive forms?
Answer: The model is a signal that you own, and the form is derived from it. There is no second copy of the data to keep in step. Rules are written in one schema function and can read other fields, and all state is available as signals.

Question: What is the difference between `f.email` and `f.email()` in Signal Forms?
Answer: f.email is the field in the tree, which you bind with `[formField]`. Calling it gives the state of the field, with signals for value, errors, touched and so on.

Question: How do you show an error that only the server can find, such as a used email address?
Answer: Send the form in the submission action and return an error object from it, with a kind, a message and the fieldTree of the email field. The message then appears at that field like any other error.

Question: Would you rewrite all reactive forms after an update to version 22?
Answer: No. They are still supported and both systems can be used in one app. I would write new forms with signals and change an old one when it needs work anyway and has tests.

## Shared state: from a signal to a store
State is data that changes while the app runs. The question that decides your structure is where each piece lives. Put it as close as possible to where it is used, and move it further away only for a reason.

| Kind of state | Example | Where |
|---|---|---|
| of one component | an open menu | a signal in the component |
| in the address | filter, page, tab | the router |
| of a form | what the user typed | the form |
| from the server | the list of orders | a resource, perhaps in a service |
| shared by a feature | steps of a booking | a service provided in the feature |
| shared by the app | the signed-in user, the cart | a root service |

Many teams put everything into one global store at the start. Then a checkbox needs four files. Look at the table first. Often little is left that is really global.

### A service as a store

For most shared state, a service with signals is enough. Three rules make it a good store.

```typescript
interface CartState {
  lines: CartLine[];
  voucher: string | null;
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly state = signal<CartState>({ lines: [], voucher: null });

  readonly lines = computed(() => this.state().lines);
  readonly total = computed(() =>
    this.lines().reduce((sum, l) => sum + l.price * l.count, 0),
  );

  add(line: CartLine) {
    this.state.update((s) => ({ ...s, lines: [...s.lines, line] }));
  }

  clear() {
    this.state.set({ lines: [], voucher: null });
  }
}
```

1. The writable signal is private.
2. Others read `computed` signals. `total` is never stored.
3. Changes happen only in methods named after what happened. Then you can find every place that changes the state.

### When a simple service is not enough

You feel the limits when many people work on the state, when one event must change several parts, when you need to see the history of changes to find a bug, or when each store repeats the same code for loading and errors. Then a library helps. **NgRx** is the best known one for Angular, and it has two styles.

### NgRx SignalStore

It builds a store from parts, called features.

```typescript
export const CartStore = signalStore(
  { providedIn: 'root' },
  withState<CartState>({ lines: [], voucher: null }),
  withComputed(({ lines }) => ({
    count: computed(() => lines().length),
  })),
  withMethods((store) => ({
    add(line: CartLine) {
      patchState(store, { lines: [...store.lines(), line] });
    },
  })),
);
```

Each field of the state becomes a signal, such as `store.lines()`. The state cannot be changed from outside with `patchState`, unless you allow it. The gain over your own service is reuse: a feature such as `withEntities`, for lists of items with ids, or your own `withLoading` can be added to any store.

### The classic NgRx store

This style follows the **Redux** pattern. All shared state is one object, and it changes in a strict circle.

1. A component dispatches an **action**, an object that says what happened, such as `[Cart Page] Item added`.
2. A **reducer**, a pure function, takes the old state and the action and returns the new state.
3. **Selectors** read parts of the state and cache their result.
4. **Effects** listen to actions, do outside work such as HTTP, and dispatch a new action with the result.

This small program is the core of it, without any library.

```typescript
type Action =
  | { type: 'added'; name: string }
  | { type: 'cleared' };

type State = { readonly names: readonly string[] };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'added':
      return { names: [...state.names, action.name] };
    case 'cleared':
      return { names: [] };
  }
}

const history: State[] = [{ names: [] }];
const actions: Action[] = [
  { type: 'added', name: 'lamp' },
  { type: 'added', name: 'desk' },
  { type: 'cleared' },
];
for (const action of actions) {
  history.push(reducer(history[history.length - 1], action));
}
console.log(history.map((s) => s.names.length).join(' > '));
console.log(history[2].names.join(', '));
```

Output:
```text
0 > 1 > 2 > 0
lamp, desk
```

Because every step makes a new state and nothing is changed in place, you can keep the history and look at each moment. The NgRx developer tools show exactly this. Many reducers can react to one action, so parts of the app stay independent.

The price is a lot of code for small things, and one more step to follow when you read it. It pays off in large apps with many teams and complex flows. For a form with three fields, it does not.

### Server data is special

Data from a server is a copy that gets old. If you copy it by hand into a store, you must solve loading, errors, refreshing and removal yourself. Keep it in a resource or a query library, and use the store for state that belongs to the client.

### Exercise

A shop page has: the text in the search field, the list of products, the products marked as favorites (kept after a reload and shown in the header), and whether the filter panel is open. Decide for each where it lives.

### Solution

- Search text: in the address as a query parameter, so that links and "Back" work. The field reads and writes it.
- Products: a resource in the page or in an API service, with the search text as its parameter.
- Favorites: a root service with a private signal and an effect that writes the ids to `localStorage`. Store the ids, not whole products, because those would get old.
- Filter panel: a signal in the page component.

None of these needs a global store library.

### Key points

- Keep state close to its use, and share it only for a reason.
- A store service has a private signal, computed values and methods with meaningful names.
- In Redux, actions describe events, reducers make new state, selectors read, and effects do outside work.
- SignalStore builds stores from reusable features with less code.
- Treat server data as a cache, not as your own state.

### Questions

Question: When do you need NgRx and when is a service enough?
Answer: A service with signals is enough for most shared state. A store library helps when many parts react to the same events, many people change the state, or you need the history of actions for debugging. I would start with a service and name what problem the library would solve.

Question: Explain the data flow of the classic NgRx store.
Answer: A component dispatches an action. A reducer returns a new state from the old state and the action. Selectors give parts of it to the components. Effects react to actions with outside work, such as a request, and dispatch another action with the result.

Question: Why must a reducer be pure?
Answer: The same state and action must always give the same new state. Then tests are simple, and tools can replay the actions. A request or a random value in the reducer breaks that, and a change in place hides the difference from selectors and signals.

Question: Why should you not copy server data into a global store without thinking?
Answer: It becomes a second copy that gets old, and you must write loading, errors, refreshing and removal by hand. Resources and query libraries handle this. Store only what belongs to the client, or keys that point to the data.
