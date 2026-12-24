---
title: Inside Svelte and in production
level: advanced
---

## How signals and the compiler work
Svelte updates only what changed, without comparing the whole page. You use this every day, and interviewers like to ask how it works. The answer has two parts: the compiler finds out what depends on what in the markup, and **signals** find it out at run time.

A signal is a small object that holds a value and a list of those who read it. When the value changes, it informs them. Here is a complete model in plain JavaScript.

```javascript
let running = null;
const queue = new Set();

function state(value) {
  const readers = new Set();
  return {
    get() {
      if (running) {
        readers.add(running);
        running.sources.add(readers);
      }
      return value;
    },
    set(next) {
      if (Object.is(next, value)) return;
      value = next;
      for (const reader of readers) queue.add(reader);
    },
  };
}

function effect(work) {
  const run = () => {
    for (const readers of run.sources) readers.delete(run);
    run.sources.clear();
    const before = running;
    running = run;
    work();
    running = before;
  };
  run.sources = new Set();
  run();
}

function flush() {
  const jobs = [...queue];
  queue.clear();
  for (const job of jobs) job();
}

const name = state("Mina");
const visits = state(1);
const showVisits = state(false);

effect(() => {
  const extra = showVisits.get() ? `, visits: ${visits.get()}` : "";
  console.log(`Hello ${name.get()}${extra}`);
});

visits.set(2);
flush();
name.set("Omar");
name.set("Lena");
flush();
showVisits.set(true);
flush();
visits.set(3);
flush();
```

Output:
```text
Hello Mina
Hello Lena
Hello Lena, visits: 2
Hello Lena, visits: 3
```

### Reading the model

- `running` holds the effect that is being executed. When `get` is called, the signal writes this effect into its list of readers. This is why you never list dependencies, and why a read after an `await` is not tracked: at that time, no effect is running.
- Before each run, the effect removes itself from all old lists. So its dependencies are always those of the last run. The first `visits.set(2)` prints nothing, because the effect had not read `visits`.
- `set` does not run anything. It puts the reader into a queue. So two changes of `name` lead to one run. This is **batching**. Svelte empties the queue in a **microtask**, a job that runs as soon as the current code has finished.

### What the compiler adds

You write a component like this:

```svelte
<script>
  let count = $state(0);
</script>
<button onclick={() => count++}>{count}</button>
```

The compiler produces something close to this simplified code:

```javascript
const template = parseHtml('<button> </button>');

function Counter(anchor) {
  const count = state(0);
  const button = template.cloneNode(true);
  const text = button.firstChild;
  onClick(button, () => set(count, get(count) + 1));
  templateEffect(() => setText(text, get(count)));
  anchor.before(button);
}
```

The static HTML becomes a template that is cloned, which is fast. For each dynamic place there is an effect that touches one text node or one attribute. The component function runs **once** per instance. In React, a component function runs again for each update, and the result is compared with the last one, the **virtual DOM**. In Svelte only the small effect runs again. This is also the reason why a plain `const label = name.toUpperCase()` in the script stays old.

### Derived values: push, then pull

A derived value is both a reader and a source. When its source changes, it does not calculate. It only gets a mark, "maybe old", and passes the mark on. This is the push part. When an effect reads it, it checks its sources and calculates if needed. This is the pull part. This order avoids two problems:

- Work for values that nobody looks at.
- **Glitches**. If `c` depends on `a` and `b`, and `b` depends on `a`, then `c` must never see the new `a` with the old `b`. Because values are pulled fresh, it cannot.

### Deep state and its price

`$state` wraps arrays and plain objects in a JavaScript `Proxy`. The proxy creates a signal for each property that is read. `rows[3].done = true` informs only the readers of that field. The price is a little work at each access and more memory. For large data that you replace as a whole, such as 50,000 points from a server, use `$state.raw`. It has no proxy, so only an assignment of a new value is noticed.

The proxy is not the original object. So `proxy === original` is false, and some libraries that clone or compare objects have trouble with it. `$state.snapshot(value)` gives you a plain copy for them.

### Exercise

Extend the model with `derived(compute)`. A simple version may calculate again on each read. It must work inside an effect, so that the effect runs again when a source changes.

### Solution

```javascript
function derived(compute) {
  return { get: () => compute() };
}
```

This is enough, because `compute` calls `get` on the sources while the effect is running, so the effect itself becomes a reader of the sources. What is missing is the cache: two readers calculate twice, and the effect runs even if the result is the same. A real implementation gives the derived value its own list of readers and a mark for old results.

### Key points

- A signal records who reads it and informs them when it changes.
- The compiler creates a template and one small effect for each dynamic place, so the component function runs once.
- Changes are collected and applied together in a microtask.
- Derived values are marked when a source changes and calculated when they are read.

### Questions

Question: How does Svelte update the page without a virtual DOM?
Answer: The compiler creates code that builds the elements once and connects each dynamic text or attribute to the signals it reads. When a signal changes, only these small effects run and write to the exact DOM node. There is no new tree to build and compare.

Question: What is the difference between the rendering models of React and Svelte?
Answer: React calls the component function again for each update and compares the new description with the old one. Svelte calls the component once, and later runs only the effects whose values changed. So in Svelte you rarely need to memoize, but a value calculated in the script must be a derived value to stay current.

Question: What does $state.raw do and when is it useful?
Answer: It makes the variable reactive but does not wrap the value in a proxy. Changes inside the object are not seen, only assigning a new value. It fits large data that is replaced as a whole, because it avoids the cost of the proxy on every access.

Question: You set three state variables in one handler. How often does an effect that reads all three run?
Answer: Once. Changes only mark the effect and put it into a queue, and Svelte runs the queue after the current code has finished. With flushSync you can force it to run earlier.

## Server rendering, hydration and deployment
When a browser asks a SvelteKit app for a page, the server runs your components and sends ready HTML. This is **server-side rendering**, or SSR. The user sees content early, and search engines can read it. Then the JavaScript arrives and takes over the existing elements. It attaches handlers and creates the signals. This step is called **hydration**. From then on, navigation happens in the browser.

### When server and browser disagree

Hydration expects the same markup that a fresh browser render would create. If they differ, you get a hydration warning in development, and a wrong or flickering page. Typical causes:

- `window`, `document` or `localStorage` used in the script. They do not exist on the server, and the request fails with an error.
- The current time, random numbers, or the language and time zone of the machine. These differ between the two runs.
- Invalid HTML, such as a `div` inside a `p`. The browser repairs it, and the structure no longer matches.

Move browser-only work into `onMount` or an effect, which never run on the server. For a check in other code, import `browser` from `$app/environment`. A library that touches `window` as soon as it is loaded can be imported inside `onMount` with `await import('...')`. For unique ids in forms, use `$props.id()`, which gives the same value on both sides.

### Choosing per page

Each `+page.js`, `+layout.js` or server version of them can export options.

| Option | Effect | Good for |
|---|---|---|
| `export const prerender = true` | HTML is made once, during the build | documentation, landing pages |
| `export const ssr = false` | the server sends an empty frame | tools behind a login that need the browser |
| `export const csr = false` | no JavaScript for this page | pure text pages |

You can mix them. A site may prerender its articles and render its account pages for each request. A page can be prerendered only if every visitor should see the same content, and it cannot have form actions.

With `ssr = false` in the root layout you get a **single-page app**. The first view is slower, because the browser must load the code before it can show anything.

### Adapters

`npm run build` creates files for one kind of host. An **adapter** in `svelte.config.js` decides which.

```javascript
import adapter from '@sveltejs/adapter-node';

export default {
  kit: { adapter: adapter() },
};
```

`adapter-node` creates a Node.js server, which you start with `node build` and can put into a container. `adapter-static` writes only files, for sites that are fully prerendered or for a single-page app. Others exist for serverless and edge hosts. `adapter-auto`, the default in new projects, detects some of these hosts.

Behind a reverse proxy, tell the Node.js server its public address with the environment variable `ORIGIN`. Without it, form posts can fail the check against foreign sites, because the address does not match.

Static and dynamic environment variables differ in timing. `$env/static/private` is fixed at build time. `$env/dynamic/private` is read when the server runs. If one container image must run in a test and a live environment, use the dynamic ones.

### One server, many users

> A variable at the top of a server module lives as long as the process and is shared by all requests.

This code has a serious bug:

```javascript
// src/lib/server/current.js
export let currentUser = null;
export function setUser(user) {
  currentUser = user;
}
```

Request A sets the user and waits for the database. Request B sets another user. When A continues, it reads the user of B. In development, with one person, everything looks fine. Keep such data in `event.locals`, return what the page needs from `load`, and use context below that. For the same reason, load functions should return data and not write to shared state.

A shared cache of public data is fine. But remember that several server processes do not share memory, and a serverless host may start a new process at any time. Put sessions and uploads into a database or file storage.

### Before you go live

1. Run `npm run check`, which finds type errors and problems in markup, then the tests, then `npm run build` and `npm run preview`.
2. Set a **content security policy**, a header that lists where scripts may come from. SvelteKit can create it through `kit.csp` in the configuration.
3. Connect `handleError` to your logging or error tracking.
4. Set caching headers for public pages with `setHeaders` in load. Never let a shared cache store pages with private data.
5. Test on a slow connection, and try the main tasks with the keyboard only.

### Exercise

A page shows "Good morning" or "Good evening" with `new Date().getHours()` in the script. In production some users see the text jump. Explain why and correct it.

### Solution

```svelte
<script>
  import { onMount } from 'svelte';
  let greeting = $state('Hello');

  onMount(() => {
    greeting = new Date().getHours() < 12 ? 'Good morning' : 'Good evening';
  });
</script>

<h1>{greeting}</h1>
```

The server uses its own time zone, so its text can differ from that of the browser. Now both start with the neutral "Hello", and the browser then sets the greeting for the local time. If the change is disturbing, a neutral greeting without the time is the better design.

### Key points

- SSR sends ready HTML, and hydration makes the existing elements interactive.
- The first render in the browser must match the server, so keep browser objects, time and random values out of it.
- `prerender`, `ssr` and `csr` are set per page or layout, and an adapter prepares the build for your host.
- Module variables on the server are shared by all users.

### Questions

Question: What is hydration?
Answer: The server sends finished HTML. In the browser, Svelte runs the components against this existing markup, connects the elements to state and adds event handlers instead of creating new elements. After that the page is interactive.

Question: "window is not defined" appears during a request. What do you do?
Answer: The code runs on the server, where there is no window. Move it into onMount or an effect, or guard it with the browser flag from $app/environment. If a library does this when it is imported, load it with a dynamic import inside onMount.

Question: When can a page be prerendered?
Answer: When all visitors get the same content and it is known at build time, such as articles or documentation. Pages that depend on the user, on cookies or on form actions need rendering per request or data loaded in the browser.

Question: Users sometimes see the name of someone else after signing in. What do you suspect?
Answer: Request data is probably stored in a module variable or an exported store that is written on the server, so parallel requests overwrite each other. It can also be a shared cache that stored a private page. Move the data to event.locals and load, and check the caching headers.

## Testing, debugging and performance
A useful test plan has many small tests of logic, some tests of components and a few tests that use the whole app in a real browser.

### Logic without components

Keep rules in plain functions and in classes in `.svelte.js` files. They are easy to test with **Vitest**, a test runner that uses your Vite settings.

```javascript
// src/lib/cart.svelte.test.js
import { expect, test } from 'vitest';
import { Cart } from './cart.svelte.js';

test('the same product is counted, not added twice', () => {
  const cart = new Cart();
  cart.add({ id: 1, name: 'Tea', price: 4 });
  cart.add({ id: 1, name: 'Tea', price: 4 });
  expect(cart.lines).toHaveLength(1);
  expect(cart.total).toBe(8);
});
```

State and derived values work outside a component. If the test itself uses runes, its own name must contain `.svelte`, as here. Code with `$effect` needs a surrounding `$effect.root`, and `flushSync()` from `svelte` to run waiting effects at once.

### Components

Test what a user sees and does, not internal variables. With `@testing-library/svelte`:

```javascript
import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import Confirm from './Confirm.svelte';

test('calls onyes after a click on the yes button', async () => {
  const onyes = vi.fn();
  render(Confirm, { question: 'Delete?', yesLabel: 'Delete', onyes });
  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  expect(onyes).toHaveBeenCalledOnce();
});
```

Finding elements by role and visible name has a second benefit: the test fails if the button is not accessible. These tests need a page. Use a simulated one such as jsdom, or run them in a real browser with the browser mode of Vitest. Load functions are plain functions, so call them with a small fake `event`.

### Whole pages

**Playwright** starts the built app and drives a browser. Use it for the paths that must never break: sign in, buy, save. Test at least one form with JavaScript turned off if you rely on progressive enhancement.

### Finding out what happens

- `$inspect(cart.total)` prints the value now and on each change, in development only. `console.log` in the script would print once.
- `$inspect.trace()` as the first line of an effect or a `$derived.by` function prints which values caused it to run.
- If `console.log` shows a `Proxy`, print `$state.snapshot(value)` instead.
- The network tab of the browser shows slow or repeated requests. Look for requests that wait for each other.

| Message or symptom | Likely cause |
|---|---|
| `state_unsafe_mutation` | state is changed inside a `$derived` or in the markup |
| `effect_update_depth_exceeded` | an effect changes a value that it also reads |
| `each_key_duplicate` | two list items have the same key |
| `hydration_mismatch` | server and browser created different markup |
| `rune_outside_svelte` | a rune in a file without `.svelte` in its name |

### Errors at run time

`<svelte:boundary>` catches errors that happen while its content is rendered or in its effects, so one broken widget does not take down the page. It does not catch errors in event handlers or in timers.

```svelte
<svelte:boundary onerror={(error) => report(error)}>
  <SalesChart {rows} />
  {#snippet failed(error, reset)}
    <p>The chart could not be shown.</p>
    <button onclick={reset}>Try again</button>
  {/snippet}
</svelte:boundary>
```

### Making it fast

Measure the built app, not the dev server. Then look in this order.

1. **Network.** Avoid waterfalls in load. Compress images and give them `width` and `height`, so the page does not jump. For links, SvelteKit can load data when the pointer rests on them, with `data-sveltekit-preload-data="hover"`.
2. **Amount of JavaScript.** SvelteKit splits code by route. Load heavy parts, such as an editor or a chart library, with `await import(...)` when they are needed.
3. **Long lists.** Ten thousand rows are slow in any framework, because the browser must lay them out. Show pages, or use **virtualization**, which creates only the visible rows.
4. **Heavy calculations.** Use `$derived`, so they run only when their input changes. Use `$state.raw` for large data. If one calculation blocks the page, move it to a web worker.

### Exercise

Users report that a table with 5,000 rows is slow to open, and that typing in the filter field above it lags. The code uses `$state(rows)`, and the filtered list is set in an effect. Name three changes.

### Solution

First, replace the effect by `let shown = $derived(rows.filter(...))`, so each key press causes one update and not two. Second, load the rows with `$state.raw`, because they are replaced as a whole and need no proxy per row. Third, show only the visible rows or a page of 50, since creating and laying out 5,000 rows is the largest part of the cost. Measure after each step with the performance tab of the browser.

### Key points

- Put rules into functions and classes, and test them without markup.
- Component tests look for roles and names, as a user would.
- `$inspect` and `$inspect.trace` show what changed and why.
- Check the network and the amount of JavaScript before you tune code.

### Questions

Question: How do you test a class that uses runes?
Answer: Put it in a .svelte.js file and import it in a Vitest test, where you call its methods and check its fields. State and derived fields work without a component. If the code creates effects, wrap it in $effect.root and call flushSync before you check the result.

Question: An app reports effect_update_depth_exceeded. What does it mean?
Answer: An effect changes state that it reads itself, directly or through another effect, so it starts again and again until Svelte stops it. Usually the changed value should be a $derived. If the read is not meant as a dependency, wrap it in untrack.

Question: What does svelte:boundary not catch?
Answer: It catches errors during rendering and in effects of its content. Errors in event handlers, in timers and in other asynchronous code outside rendering must be handled with try and catch, because they happen after rendering.

Question: A page with a large list is slow. What do you do first?
Answer: Measure the production build with the browser's performance tools to see if the time goes to the network, to scripts or to layout. For long lists, the usual fix is to render fewer rows with paging or virtualization, because the cost lies in the number of elements, not in the framework.
