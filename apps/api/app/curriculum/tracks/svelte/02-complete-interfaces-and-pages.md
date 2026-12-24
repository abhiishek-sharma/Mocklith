---
title: Complete interfaces and pages
level: intermediate
---

## Forms and two-way bindings
Props carry data down. In a form, data also comes back: the user types, and your state must follow. You could write a handler for each field that copies `event.target.value` into the state. A **binding** does both directions with one word.

```svelte
<script>
  let name = $state('');
  let age = $state(18);
  let plan = $state('basic');
  let accepted = $state(false);
</script>

<input bind:value={name} placeholder="Your name" />
<input type="number" bind:value={age} min="0" />
<select bind:value={plan}>
  <option value="basic">Basic</option>
  <option value="team">Team</option>
</select>
<label><input type="checkbox" bind:checked={accepted} /> I accept</label>
<button disabled={!accepted || name.trim() === ''}>Join as {name}</button>
```

When the user types, `name` changes. When the code sets `name = ''`, the field becomes empty.

Two details save you time later. A field with `type="number"` or `type="range"` gives a number, not text. If the user empties the number field, you get `undefined` or `null`, so check for that before you calculate. And an `option` can have any value, even an object: `<option value={city}>`.

### Groups, files and elements

```svelte
<script>
  let size = $state('M');
  let extras = $state([]);
  let field;

  function focusSearch() {
    field.focus();
  }
</script>

{#each ['S', 'M', 'L'] as option (option)}
  <label><input type="radio" bind:group={size} value={option} />{option}</label>
{/each}
{#each ['lid', 'straw'] as extra (extra)}
  <label>
    <input type="checkbox" bind:group={extras} value={extra} />{extra}
  </label>
{/each}
<input type="search" bind:this={field} />
<button onclick={focusSearch}>Search</button>
```

- `bind:group` connects radio buttons to one value, and checkboxes to an array of values.
- `bind:files` on a file field gives you the chosen files.
- `bind:this` gives you the element itself. It is `undefined` until the component is on the page, so use it in handlers and effects, not directly in the script.
- There are also read-only bindings, such as `bind:clientWidth`, which tell you the size of an element.

Here are the bindings that you will use most:

| Binding | Element | Gives you |
|---|---|---|
| `bind:value` | text, number, date, `textarea`, `select` | text or number; a date field gives text such as `'2026-05-01'` |
| `bind:value` on `select multiple` | a list with several choices | an array |
| `bind:checked` | checkbox | `true` or `false` |
| `bind:group` | radio buttons, checkboxes | one value, or an array |
| `bind:open` | `details` | whether it is open |
| `bind:innerText` | an element with `contenteditable` | the edited text |
| `bind:currentTime`, `bind:paused` | `audio` and `video` | the state of the player |

### Changing the value on the way

Sometimes the text in the field and the state should differ, for example a code that is always in capital letters. A **function binding** takes a pair: how to read, and how to write.

```svelte
<script>
  let code = $state('');
</script>

<input bind:value={() => code, (typed) => (code = typed.toUpperCase())} />
```

### Your own components

A parent can bind to a prop of your component only if the component allows it with `$bindable`.

```svelte
<!-- Rating.svelte -->
<script>
  let { value = $bindable(0), max = 5 } = $props();
</script>

{#each { length: max }, i}
  <button
    aria-label="{i + 1} of {max}"
    aria-pressed={i < value}
    onclick={() => (value = i + 1)}
  >
    {i < value ? 'full' : 'empty'}
  </button>
{/each}
```

Now `<Rating bind:value={review.stars} />` works. Use this for components that behave like a form field. For everything else, prefer a callback prop. With many two-way links it becomes hard to say who changed a value.

### Submitting and checking

Put the fields in a real `<form>`. Then the Enter key works, the browser offers its own checks such as `required` and `type="email"`, and screen readers understand the structure.

```svelte
<script>
  let email = $state('');
  let touched = $state(false);
  let problem = $derived(
    email.includes('@') ? '' : 'Please enter an email address.'
  );

  function submit(event) {
    event.preventDefault();
    touched = true;
    if (!problem) save(email);
  }
</script>

<form onsubmit={submit} novalidate>
  <label for="email">Email</label>
  <input
    id="email"
    bind:value={email}
    onblur={() => (touched = true)}
    aria-invalid={touched && problem !== ''}
    aria-describedby="email-problem"
  />
  <p id="email-problem">{touched ? problem : ''}</p>
  <button>Send</button>
</form>
```

The error is derived from the input, so it cannot get out of step. It is shown only after the user has left the field, because an error on an untouched form is annoying. The `event.preventDefault()` stops the browser from loading a new page.

> Checks in the browser help the user. They do not protect you, because anyone can send a request without your form. The server must check everything again.

### Exercise

Build a tip calculator. The user enters a bill amount and chooses 5, 10 or 15 percent with radio buttons. Show the tip and the total. If the amount is missing or negative, show a message and no numbers.

### Solution

```svelte
<script>
  let bill = $state(50);
  let percent = $state(10);
  let valid = $derived(typeof bill === 'number' && bill >= 0);
  let tip = $derived(valid ? (bill * percent) / 100 : 0);
</script>

<label>Bill <input type="number" bind:value={bill} min="0" step="0.01" /></label>
{#each [5, 10, 15] as option (option)}
  <label>
    <input type="radio" bind:group={percent} value={option} />{option}%
  </label>
{/each}
{#if valid}
  <p>Tip {tip.toFixed(2)}, total {(bill + tip).toFixed(2)}</p>
{:else}
  <p role="alert">Please enter an amount of 0 or more.</p>
{/if}
```

It starts with a tip of 5.00 and a total of 55.00. The type check covers the empty field, which does not give a number.

### Key points

- `bind:value`, `bind:checked` and `bind:group` keep a field and a state variable in step in both directions.
- `bind:this` gives the DOM element, and only after the component is on the page.
- A component must mark a prop with `$bindable` before a parent can bind to it.
- Browser checks are for comfort. The server decides.

### Questions

Question: When would you use a callback prop instead of a bindable prop?
Answer: Use a callback for most events, because it is clear who changes the state and the parent can react or refuse. A bindable prop fits components that act like a form field, such as a rating or a date picker, where the parent only wants the current value.

Question: bind:this gives undefined in the script. Why?
Answer: The script runs before the elements exist. The variable is set when the component is put on the page. Use it in an event handler, in onMount or in an effect.

Question: Why use a form element when you handle everything in JavaScript?
Answer: A form gives you submission with Enter, built-in checks, autofill and the right meaning for screen readers. In SvelteKit it can also work before the JavaScript has loaded. You only need to prevent the default page load if you handle it yourself.

## Effects and the life of a component
State, derived values and markup cover most of a component. Some work lies outside: a timer, a chart library that draws on a canvas, a connection to a server, the title in a browser API. This work must start, react to changes and stop at the right moment. For this there is `$effect`.

```svelte
<script>
  let seconds = $state(0);
  let speed = $state(1000);

  $effect(() => {
    const id = setInterval(() => {
      seconds += 1;
    }, speed);
    return () => clearInterval(id);
  });
</script>

<p>{seconds}</p>
<button onclick={() => (speed = 200)}>Faster</button>
```

### When an effect runs

1. The component is put on the page. Then the effect runs for the first time.
2. While it runs, Svelte notes each reactive value that it reads. Here this is `speed`. There is no list of dependencies to write.
3. When one of these values changes, Svelte first updates the page. Then it calls the **cleanup** function, which the effect returned, and runs the effect again.
4. When the component is removed, the cleanup runs a last time.

Several changes in one handler lead to one run, not many. Effects never run on the server.

### What is not tracked

Only reads during the run itself count. The timer callback above changes `seconds` later, so `seconds` is not a dependency. In the same way, values that you read after an `await` or in a `setTimeout` are not tracked. If the effect needs such a value, read it into a variable at the top.

An effect also depends only on what it read in its **last** run. In `if (open) { show(text); }`, a change of `text` does nothing while `open` is false.

When you want to read a value without depending on it, wrap the read in `untrack`, which you import from `svelte`.

### The most common mistake

```svelte
<script>
  let price = $state(10);
  let count = $state(2);
  let total = $state(0);

  $effect(() => {
    total = price * count;      // works, but wrong tool
  });
</script>
```

The page is updated twice, first with the old total and then with the new one. During server rendering, the total stays 0, because effects do not run there. And if an effect reads and writes the same state, it starts itself again. Svelte stops such a loop with an error. Here `$derived(price * count)` is the right answer.

Ask before each effect: does this work touch something outside Svelte?

| You want to | Use |
|---|---|
| calculate from state | `$derived` |
| react to a click or to typing | an event handler |
| load data for a page | a load function in SvelteKit |
| control a canvas, timer, socket or library | `$effect` with a cleanup |

### Running something once

`onMount` from `svelte` runs once, after the component is on the page. It does not track anything.

```svelte
<script>
  import { onMount } from 'svelte';
  let canvas;

  onMount(() => {
    const chart = createChart(canvas);
    return () => chart.destroy();
  });
</script>

<canvas bind:this={canvas}></canvas>
```

The function you pass must not be `async` if you return a cleanup, because an async function returns a promise and not your function. Call an async function inside it instead.

`tick()` is a small helper. It returns a promise that is done when pending changes have reached the page. You need it when you change state and then want to measure or focus the new element: `editing = true; await tick(); field.focus();`. There is also `$effect.pre`, which runs before the page is updated, for example to note the scroll position of a chat.

### Listening to the window

For events on the window you do not need an effect. Svelte has special elements that add the listener and remove it again.

```svelte
<script>
  let width = $state(0);
  let online = $state(true);
</script>

<svelte:window bind:innerWidth={width} bind:online />
<svelte:head><title>{online ? 'Notes' : 'Notes (offline)'}</title></svelte:head>
```

### Requests that overtake each other

If an effect loads search results for a query, the answer to the first query may arrive after the answer to the second. Then old results replace the new ones. This is a **race condition**. Cancel the old request in the cleanup.

```svelte
<script>
  let query = $state('');
  let results = $state([]);

  $effect(() => {
    const controller = new AbortController();
    fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((data) => (results = data))
      .catch((error) => {
        if (error.name !== 'AbortError') results = [];
      });
    return () => controller.abort();
  });
</script>
```

### Exercise

Write an effect that saves the text of a note to `localStorage`, but only when the user has not typed for half a second.

### Solution

```svelte
<script>
  let text = $state('');

  $effect(() => {
    const current = text;
    const id = setTimeout(() => localStorage.setItem('note', current), 500);
    return () => clearTimeout(id);
  });
</script>

<textarea bind:value={text}></textarea>
```

Each key press runs the cleanup, which cancels the waiting timer. The value must be read outside the timer, or the effect would have no dependency and would run only once.

### Key points

- An effect runs after the page was updated, tracks what it reads, and is for work outside Svelte.
- Return a cleanup function. It runs before the next run and when the component goes away.
- Reads after an `await` or in a timer are not tracked.
- Never use an effect to calculate state from state. Use `$derived`.

### Questions

Question: What is wrong with setting state in an effect to keep it in step with other state?
Answer: The page is first drawn with the old value and then again with the new one, it does not work during server rendering, and it can cause endless loops. A derived value gives the right result at once and says clearly where the value comes from.

Question: How does $effect know when to run again?
Answer: While the effect runs, Svelte records each reactive value that is read. When one of them changes, the effect is scheduled again. Values read later, after an await or inside a timer callback, are not recorded.

Question: What is the difference between onMount and $effect?
Answer: Both run after the component is on the page and can return a cleanup. onMount runs once and tracks nothing. An effect runs again whenever something it read has changed.

Question: A search box sometimes shows the results of an earlier query. What is the cause and the fix?
Answer: The requests finish in a different order than they were sent, and the old answer overwrites the new one. Abort the previous request in the cleanup of the effect, or ignore an answer that does not belong to the latest query.

## Sharing state between components
Props are fine for one or two levels. When many components far apart need the same data, passing it through each level is tiresome. Svelte gives you two tools. A **module** holds state for the whole browser tab. **Context** holds state for one part of the component tree.

### State in a module

Runes work in component files and in files that end in `.svelte.js` or `.svelte.ts`. In a plain `.js` file they do not, because the compiler does not touch it.

```javascript
// src/lib/cart.svelte.js
export class Cart {
  lines = $state([]);
  total = $derived(
    this.lines.reduce((sum, line) => sum + line.price * line.count, 0)
  );

  add(product) {
    const line = this.lines.find((l) => l.id === product.id);
    if (line) line.count += 1;
    else this.lines.push({ ...product, count: 1 });
  }

  clear = () => {
    this.lines = [];
  };
}

export const cart = new Cart();
```

Every component that imports `cart` sees the same object. When one calls `cart.add(product)`, all others update. The class keeps the rules in one place, and you can test it without any markup.

`clear` is an arrow function on purpose. With `onclick={cart.clear}`, the browser calls the function without its object, and a normal method would lose its `this`. An arrow function keeps it. The other way is to write `onclick={() => cart.clear()}`.

### Why you cannot export a changing variable

```javascript
// Not allowed
export let count = $state(0);
export function increase() {
  count += 1;
}
```

The compiler changes each use of `count` into a call that reads the reactive value. It handles one file at a time, so the importing file would not know that `count` needs this treatment. Svelte reports an error if you reassign an exported state. Export an object whose fields change, as the class above does, or export functions that read and write.

The same reason explains why a function that receives a value does not stay connected. If a helper must follow a state, pass a function: `createTimer(() => delay)`.

### Context for one part of the tree

Suppose a page shows two boards side by side, and each has its own filter. One module variable would mix them. With context, a component makes a value available to everything below it.

```svelte
<!-- Board.svelte -->
<script>
  import { setContext } from 'svelte';
  import { Filter } from './filter.svelte.js';
  let { children } = $props();
  setContext('filter', new Filter());
</script>

{@render children()}
```

```svelte
<!-- Column.svelte, anywhere inside a Board -->
<script>
  import { getContext } from 'svelte';
  const filter = getContext('filter');
</script>

<p>Showing {filter.text || 'everything'}</p>
```

Context is not reactive by itself. You pass an object, and its `$state` fields are reactive. If you wrote `setContext('count', count)` with a number, the children would only get the first number. Call both functions while the component is being created, not in a handler or after an `await`. Use a constant or a symbol from a shared file as the key, so two libraries cannot clash.

### The server trap

In a SvelteKit app, components are also rendered on the server. A module is loaded once per server process and serves all users. If the `cart` above were filled during server rendering, one user could see the cart of another.

> Never put data of a user into a module variable that is written on the server. Create the object in the root layout and share it with context, because each request then gets its own.

For a purely client-side app, a shared module is fine.

### Stores, the older way

Before runes, shared state lived in **stores** from `svelte/store`. A store is an object with a `subscribe` method. In a component you write `$` before its name to read it.

```svelte
<script>
  import { writable } from 'svelte/store';
  const theme = writable('light');
</script>

<button onclick={() => theme.set('dark')}>Now: {$theme}</button>
```

Stores still work, and you will meet them in existing projects and libraries. They are also useful for streams of values that come from outside. For new shared state, a class or object with runes is simpler.

### Keep the address in mind

Before you build shared state, ask if the value belongs in the URL. Filters, the sort order, the open tab and the page number are good candidates. Then the back button works, a reload keeps the view, and the user can send the link to a colleague.

### Exercise

Write `toasts.svelte.js` with a class that holds short messages. `show(text)` adds one and returns its id, and `dismiss(id)` removes it. Say how you would make it safe for server rendering.

### Solution

```javascript
export class Toasts {
  items = $state([]);
  #nextId = 1;

  show(text) {
    const id = this.#nextId++;
    this.items.push({ id, text });
    return id;
  }

  dismiss(id) {
    this.items = this.items.filter((item) => item.id !== id);
  }
}
```

The file exports only the class. The root layout creates one instance and passes it on with `setContext`. So each server request has its own list.

### Key points

- Runes outside components need a file that ends in `.svelte.js` or `.svelte.ts`.
- Export an object or class with state fields, not a variable that is reassigned.
- Context gives a value to one part of the tree, and it stays reactive if the value is an object with state fields.
- On the server, module variables are shared by all users.

### Questions

Question: Why does Svelte not let you export a $state variable that is reassigned?
Answer: The compiler turns each read of the variable into a call, but it handles one file at a time. The importing file does not know that the name is reactive state and would read the wrong thing. Exporting an object and changing its fields works, because the reactivity is in the object.

Question: When do you choose context instead of a shared module?
Answer: Choose context when the value belongs to one part of the page, when several instances must be independent, or when the app is rendered on the server. A module variable is one value for the whole process, so on the server it would be shared by all users.

Question: What is a store and do you still need it?
Answer: A store is an object with a subscribe method, and components read it with a dollar sign before the name. It was the standard way to share state before runes. It still works and suits streams and older libraries, but new code usually uses state in a .svelte.js file.

## Styles, motion and attachments
A finished interface has a consistent look and movement that explains changes. Both should be cheap for you to write.

### How scoped styles work

Svelte adds a generated class to each element that a rule of the component can match, and to the rule itself. So `p { color: gray }` in one component means "the paragraphs written in this file". It does not reach into child components, even if they contain a `p`.

The compiler also removes rules that match nothing, and warns you. This can surprise you with HTML that comes from `{@html}`, because the compiler cannot see it. Then you need `:global`.

```svelte
<article>{@html cleanedText}</article>

<style>
  article {
    line-height: 1.6;
  }
  article :global(h2) {
    margin-top: 2rem;
  }
</style>
```

Keep a scoped element before the `:global(...)` part, as here, so that the rule stays inside your article.

To let a parent influence a child, do not break the scope. Use CSS custom properties. They are inherited, so they pass through component borders.

```svelte
<!-- Button.svelte: a fallback after the comma -->
<script>
  let { children, ...rest } = $props();
</script>

<button {...rest}>{@render children()}</button>

<style>
  button {
    background: var(--button-color, steelblue);
  }
</style>
```

The parent writes `<Button --button-color="crimson" />`. Svelte puts a small wrapper element around the component to hold the value. Global things, such as fonts and base colors, belong in one CSS file that the root layout imports. Utility class libraries work as well, since classes are plain strings.

### Transitions

When an element appears or disappears, a short movement helps the user see what happened. A **transition** is a function that you put on the element.

```svelte
<script>
  import { fade, fly } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  let { notices, ondismiss } = $props();
</script>

{#each notices as notice (notice.id)}
  <div
    animate:flip={{ duration: 200 }}
    in:fly={{ y: 20, duration: 200 }}
    out:fade={{ duration: 150 }}
  >
    {notice.text}
    <button onclick={() => ondismiss(notice.id)}>Close</button>
  </div>
{/each}
```

- `in:` runs when the element is added, `out:` when it is removed. `transition:` sets both and can be reversed in the middle.
- On removal, Svelte keeps the element in the page until the transition is over.
- `animate:flip` moves the other items of a keyed list smoothly to their new places.
- A transition runs only when the block that directly contains it changes. Add `|global`, as in `in:fade|global`, if it should also run when an outer block appears.

For numbers that should glide, such as a progress bar, `svelte/motion` offers the classes `Tween` and `Spring`. Some people feel sick from movement. Their system setting is available as `prefersReducedMotion.current` from the same module. Use a duration of 0 for them.

### Attachments: reuse behavior on elements

Some behavior belongs to an element, not to a component: focus a field when it appears, close a menu on a click outside, connect a tooltip library. An **attachment** is a function that receives the element when it is put on the page. It may return a cleanup.

```svelte
<script>
  let open = $state(false);

  function clickOutside(close) {
    return (element) => {
      const listen = (event) => {
        if (!element.contains(event.target)) close();
      };
      document.addEventListener('pointerdown', listen);
      return () => document.removeEventListener('pointerdown', listen);
    };
  }
</script>

<button onclick={() => (open = true)}>Menu</button>
{#if open}
  <div {@attach clickOutside(() => (open = false))}>...</div>
{/if}
```

An attachment runs like an effect. If state that it reads changes, it is cleaned up and attached again. The older form of this idea is an **action**, written `use:clickOutside={...}`. You will still see many of them in libraries.

### Access for everyone

- Use real buttons and links. Then the keyboard works by itself.
- After you open a dialog, move the focus into it. After closing, put it back. The native `<dialog>` element with `showModal()` does most of this.
- Do not remove the focus outline without a visible replacement.
- Announce changes such as "Saved" in an element with `role="status"`.

Svelte warns at build time about a number of these mistakes, such as a click handler on a `div`. Do not silence the warning. Change the element.

### Exercise

Write an attachment `autofocus` that focuses the element when it appears and selects its text. Use it on an input that is shown in an if block.

### Solution

```svelte
<script>
  let editing = $state(false);
  let title = $state('My list');

  function autofocus(element) {
    element.focus();
    element.select();
  }
</script>

{#if editing}
  <input {@attach autofocus} bind:value={title} onblur={() => (editing = false)} />
{:else}
  <button onclick={() => (editing = true)}>{title}</button>
{/if}
```

The function needs no parameters, so it is itself the attachment. It runs each time the input is created. It does not read `title`, so typing does not run it again.

### Key points

- Scoped styles match only elements written in the same file. Use custom properties to let a parent change a look.
- `in:`, `out:` and `transition:` animate elements that appear or disappear, and `animate:flip` moves keyed items.
- Attachments, and the older actions, add reusable behavior to an element and can clean up.
- Respect the reduced motion setting and fix accessibility warnings.

### Questions

Question: How can a parent change the color of a child component when styles are scoped?
Answer: The clean way is a CSS custom property that the child reads with var and a fallback, and that the parent sets on the component. A class prop also works if the child puts it on its element. Global selectors that reach into the child are fragile, because they depend on its inner markup.

Question: A rule in the style block does not apply to HTML inserted with {@html}. Why?
Answer: Svelte scopes rules by adding a class to elements that it can see at build time. Inserted HTML does not get this class, and the compiler may even remove the rule as unused. Wrap the selector in :global, under a scoped parent element.

Question: What is an attachment or action for?
Answer: It runs a function with a DOM element when the element is added to the page and cleans up when it is removed. It is used for behavior that many components need on single elements, such as click outside, focus, observers or connecting a library.

## Routes, layouts and loading data
A component library alone does not make an app. You also need several addresses, a frame that stays in place, and data from a server. This is where SvelteKit comes in.

### Folders are addresses

Each folder in `src/routes` is a part of the URL. Files whose names start with `+` have a meaning. All other files are ignored by the router, so you can keep helper components next to the page that uses them.

| File | Purpose |
|---|---|
| `+page.svelte` | the page for this address |
| `+layout.svelte` | the frame around this page and all pages below it |
| `+page.js`, `+layout.js` | loads data, on the server and in the browser |
| `+page.server.js`, `+layout.server.js` | loads data on the server only |
| `+server.js` | an endpoint that returns any response, such as JSON |
| `+error.svelte` | shown when loading fails |

| Folder | Matches |
|---|---|
| `routes/about` | `/about` |
| `routes/books/[id]` | `/books/42`, with `params.id` equal to `'42'` |
| `routes/files/[...path]` | `/files/a/b/c`, any depth |
| `routes/[[lang]]/help` | `/help` and `/de/help` |
| `routes/(app)/settings` | `/settings`; a name in brackets groups pages for a shared layout |

A layout shows its page with a snippet:

```svelte
<!-- src/routes/+layout.svelte -->
<script>
  import { page } from '$app/state';
  let { children } = $props();
</script>

<nav>
  <a href="/books" aria-current={page.url.pathname === '/books' && 'page'}>
    Books
  </a>
</nav>
<main>{@render children()}</main>
```

Links are normal `<a>` elements. SvelteKit catches the click, loads only what the new page needs and swaps the content. The layout stays, with its state. For navigation from code, call `goto('/books')` from `$app/navigation`.

One effect of this surprises many people. If you go from `/books/1` to `/books/2`, the same page component stays and only its `data` changes. So values based on `data` must be `$derived`, or they show the old book.

### Load functions

A page gets its data from a function called `load`. Its return value arrives in the prop `data`.

```javascript
// src/routes/books/[id]/+page.server.js
import { error } from '@sveltejs/kit';
import { findBook } from '$lib/server/books';

export async function load({ params, locals }) {
  const book = await findBook(params.id, locals.user.id);
  if (!book) error(404, 'We do not have this book.');
  return { book };
}
```

```svelte
<!-- src/routes/books/[id]/+page.svelte -->
<script>
  let { data } = $props();
  let label = $derived(`${data.book.title} (${data.book.year})`);
</script>

<h1>{label}</h1>
```

`error` stops the function and shows the nearest `+error.svelte`. `redirect(303, '/login')` works in the same way.

### Server or universal

A load function in `+page.server.js` runs only on the server. It may use a database, secrets and cookies. Its result is sent to the browser, so it must consist of data that can be written down: plain objects, arrays, dates, maps and similar. A function or a class instance does not work by default.

A load function in `+page.js` is **universal**. It runs on the server for the first page view and in the browser for later navigation. Everybody can read its code. Use it for public APIs, or when you need to return something that cannot be sent, such as a component. Use the `fetch` that load receives as a parameter, not the global one. It works with relative addresses on the server, and it puts the response into the page, so that the browser does not ask a second time.

If in doubt, choose the server file.

### When load runs again

SvelteKit remembers what each load function used. It runs again when `params` or a part of `url` that it read has changed, or when you call `invalidate('/api/books')` or `invalidateAll()`. For your own name for a dependency, call `depends('app:books')` in load and `invalidate('app:books')` later.

### Waterfalls and streaming

Three awaits in a row take the sum of their times. Start independent work together. And if one part is slow and not essential, return its promise without `await`. SvelteKit sends the page at once and **streams** the value when it is ready. This works in server load functions.

```javascript
export async function load({ locals }) {
  const [profile, projects] = await Promise.all([
    getProfile(locals.user.id),
    getProjects(locals.user.id),
  ]);
  const statistics = getSlowStatistics(locals.user.id);
  statistics.catch(() => {});
  return { profile, projects, statistics };
}
```

The page shows `statistics` with an await block. The empty `catch` matters: if the promise fails before anyone listens to it, Node.js treats this as an unhandled error and may end the process. The await block still gets the failure.

Layouts and pages load at the same time. If a page needs data from its layout, it can call `await parent()`, but that makes it wait. Do independent work first.

### Key points

- Folders in `src/routes` are addresses, and only files that start with `+` have a meaning.
- `load` in a server file may use secrets and the database. `load` in `+page.js` is public code.
- A page component is reused when only the parameters change, so use `$derived` on `data`.
- Load independent data with `Promise.all`, and stream slow parts by returning a promise.

### Questions

Question: When do you choose +page.server.js over +page.js for loading data?
Answer: Choose the server file when you need a database, a secret or cookies, and as the default. It never runs in the browser. The universal file also runs in the browser, so its code is public, but it can return values that cannot be sent over the network, such as components.

Question: You navigate from /books/1 to /books/2 and the title stays the same. Why?
Answer: SvelteKit keeps the same page component and only passes new data. A plain variable that was calculated from data in the script keeps its first value. Declare it with $derived.

Question: How do you speed up a page whose load function makes four requests one after another?
Answer: Start the independent ones together with Promise.all, so the time is that of the slowest one. Return the promise of a slow and unimportant part without awaiting it, so the page appears first and that part is streamed later.

Question: Why use the fetch passed to load instead of the global one?
Answer: It accepts relative addresses during server rendering and passes on cookies for your own site. It also stores the response in the HTML, so the browser does not repeat the request when it takes over the page.

## Form actions, endpoints and hooks
Loading data is half of an app. The other half is changing it, and making sure that only the right people can.

### Form actions

HTML forms can send data without any JavaScript. SvelteKit builds on that. A `+page.server.js` file may export **actions**, functions that receive a posted form.

```javascript
// src/routes/books/new/+page.server.js
import { fail, redirect } from '@sveltejs/kit';
import { addBook } from '$lib/server/books';

export const actions = {
  default: async ({ request, locals }) => {
    if (!locals.user) redirect(303, '/login');
    const form = await request.formData();
    const title = String(form.get('title') ?? '').trim();
    if (title.length < 2) {
      return fail(400, { title, message: 'The title is too short.' });
    }
    const id = await addBook(locals.user.id, title);
    redirect(303, `/books/${id}`);
  },
};
```

```svelte
<!-- src/routes/books/new/+page.svelte -->
<script>
  import { enhance } from '$app/forms';
  let { form } = $props();
</script>

<form method="POST" use:enhance>
  <input name="title" value={form?.title ?? ''} required />
  {#if form?.message}<p role="alert">{form.message}</p>{/if}
  <button>Add</button>
</form>
```

What the action returns arrives in the prop `form`. `fail` sets an error status and returns data, so that the user sees the message and the typed text. After success, redirect. Then a reload of the page does not send the form a second time.

`use:enhance` improves the form when JavaScript is available: no full page load, and after success it resets the form and runs the load functions again. Without JavaScript, the form still works. This is called **progressive enhancement**. For your own behavior, such as a "Saving" state, pass a function to `enhance`.

A page can have several named actions, such as `actions = { rename, remove }`. The form picks one with `action="?/remove"`. Do not mix named actions with `default` in one file.

### Endpoints

A `+server.js` file answers requests from any client: your own `fetch` calls, a mobile app, a payment service that reports an event.

```javascript
// src/routes/api/books/+server.js
import { json, error } from '@sveltejs/kit';
import { searchBooks } from '$lib/server/books';

export async function GET({ url, locals }) {
  if (!locals.user) error(401, 'Please sign in.');
  const query = url.searchParams.get('q') ?? '';
  return json(await searchBooks(locals.user.id, query));
}
```

Export one function per HTTP method. For a form on your own page, prefer an action. For anything else, use an endpoint.

### Hooks: code around each request

The file `src/hooks.server.js` can export `handle`, which wraps every request to your app. It is the place to find out who the user is.

```javascript
// src/hooks.server.js
import { findSession } from '$lib/server/sessions';

export async function handle({ event, resolve }) {
  const token = event.cookies.get('session');
  event.locals.user = token ? await findSession(token) : null;
  const response = await resolve(event);
  response.headers.set('X-Frame-Options', 'DENY');
  return response;
}

export function handleError({ error, event }) {
  const id = crypto.randomUUID();
  console.error(id, event.url.pathname, error);
  return { message: 'Something went wrong.', id };
}
```

`event.locals` is an object that belongs to one request. Load functions, actions and endpoints all receive it. `handleError` gets every unexpected error. The user sees only what you return, never the stack trace. Errors that you raise with `error(404, ...)` are expected and do not go there.

### Signing in

Create a long random token, store it on the server with the user id and an end date, and give it to the browser in a cookie.

```javascript
cookies.set('session', token, {
  path: '/',
  httpOnly: true,
  sameSite: 'lax',
  secure: true,
  maxAge: 60 * 60 * 24 * 7,
});
```

`httpOnly` hides the cookie from JavaScript, so injected code cannot read it. Store passwords only as a hash made with a slow password function such as Argon2, through a library that is well maintained.

### Check rights at every door

> A check in a layout does not protect the pages below it. Layouts and pages load at the same time, SvelteKit may skip the layout load on a later navigation, and actions and endpoints do not run it at all.

Check in `handle` for whole areas, for example every address that starts with `/admin`. Check again where the data is used, with the user id in the query, as `findBook(params.id, locals.user.id)` does. Otherwise somebody can read a stranger's book by changing the number in the address.

SvelteKit helps with other risks. It rejects form posts that come from another site, which prevents **cross-site request forgery**. Secrets belong in environment variables. Import them from `$env/static/private` or `$env/dynamic/private`. If such a module, or anything in `$lib/server`, is imported by browser code, the build fails. Values for the browser come from `$env/static/public` and must start with `PUBLIC_`.

### Exercise

Add an action `remove` that deletes a book by the id in a hidden field. It must be impossible to delete the book of another user.

### Solution

```javascript
export const actions = {
  remove: async ({ request, locals }) => {
    if (!locals.user) error(401, 'Please sign in.');
    const id = String((await request.formData()).get('id') ?? '');
    const removed = await removeBook(id, locals.user.id);
    if (!removed) return fail(404, { message: 'Book not found.' });
    return { removed: true };
  },
};
```

`removeBook` must run something like `DELETE FROM books WHERE id = ? AND user_id = ?` and report whether a row was deleted. A hidden field is not secret, and the user can change it. So the owner is part of the query and comes from the session, never from the form.

### Key points

- Form actions handle posted forms on the server and work without JavaScript. `use:enhance` makes them smoother.
- Return `fail` for bad input, and redirect with status 303 after success.
- `handle` runs for each request and puts the user into `event.locals`.
- Check rights in every load function, action and endpoint, not only in a layout.

### Questions

Question: What is progressive enhancement in SvelteKit forms?
Answer: The form is a normal HTML form that posts to a server action, so it works even if JavaScript has not loaded or failed. With use:enhance, the same form is sent with fetch when JavaScript is there, and the page updates without a full reload.

Question: Why is a login check in +layout.server.js not enough?
Answer: Layout and page load functions run in parallel, the layout load may not run again on a client navigation, and actions and endpoints never run it. So the check can be missed. Put it in the handle hook for a whole area, and check the owner again where the data is read or changed.

Question: How do secrets stay out of the browser?
Answer: They are read from $env/static/private or $env/dynamic/private, or used in files under $lib/server. SvelteKit stops the build if browser code imports one of these. Only variables with the PUBLIC_ prefix are meant for the browser.

Question: When do you write an action and when a +server.js endpoint?
Answer: Use an action for a form of your own page, because it works without JavaScript and refreshes the data. Use an endpoint for other clients, for JSON or files, and for calls that are not form submissions, such as a search while typing or an event from another service.
