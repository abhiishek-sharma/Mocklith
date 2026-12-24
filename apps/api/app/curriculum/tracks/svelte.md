---
title: Svelte
group: frameworks
summary: Write components that compile to small JavaScript, and build full apps with SvelteKit.
aliases: SvelteJS, SvelteKit, Svelte Kit
---

# Basic

## Components compile to JavaScript
A Svelte component is a `.svelte` file with a script, markup and styles. A compiler turns it into JavaScript at build time. The result creates and updates the page elements directly, so Svelte does not build a virtual copy of the page and compare it on each change. Some runtime code is still shipped, but small apps stay small. In the markup, braces show a value, `{#if}` and `{#each}` handle conditions and lists, and events are normal attributes such as `onclick`. Styles apply only to the component they are written in. Give `{#each}` a key in round brackets, so rows keep their state when the list changes.

```svelte
<script>
  let { fruits } = $props();
</script>

<ul>
  {#each fruits as fruit (fruit.id)}
    <li>{fruit.name}</li>
  {:else}
    <li>No fruit today</li>
  {/each}
</ul>

<style>
  li { color: green; }
</style>
```

Question: How does Svelte update the page without a virtual copy of it?
Answer: The compiler knows from the markup which values each part uses. It produces code that updates exactly those elements when a value changes, so no full comparison is needed.

## Runes for state and derived values
Svelte 5 marks reactive code with runes, special words that start with a dollar sign. `$state` creates a value that updates the page when it changes. You read and change it like a normal variable. `$derived` calculates a value from other state and stays correct by itself. Runes are part of the language, so you do not import them. They work in `.svelte` files and in `.svelte.js` or `.svelte.ts` files, but not in plain `.js` files. In older code you will see `$:` for derived values instead. Do not copy a value into a second state by hand when `$derived` can express it.

```svelte
<script>
  let price = $state(12);
  let count = $state(1);
  let total = $derived(price * count);
</script>

<button onclick={() => count += 1}>Add one</button>
<p>{count} items cost {total}</p>
```

Question: Why is $derived better than a second $state that you update in each click handler?
Answer: A derived value always follows the values it uses, so it cannot be forgotten or out of date. With a copy, every place that changes the source must also update the copy.

# Intermediate

## Effects are for work outside Svelte
`$effect` runs code after the page has been updated, and again when a value it read has changed. Svelte finds these values by itself, so there is no dependency list. Use it for things outside the component, such as a chart library, a timer or a canvas. Return a function to clean up before the next run and when the component is removed. Effects do not run during server rendering.

Two traps are common. Values read after an `await` or inside a timer callback are not tracked. And an effect that sets state to keep it in step with other state causes extra updates and even endless loops. That case needs `$derived` instead.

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
<button onclick={() => speed = 200}>Faster</button>
```

Question: In the timer example, why does the effect run again when speed changes but not when seconds changes?
Answer: The effect reads speed while it runs, so Svelte tracks it. The value seconds is used only later, inside the timer callback, which is not part of the tracked run.

## SvelteKit load functions
SvelteKit adds routes, server rendering and data loading to Svelte. Each folder in `src/routes` is part of the URL, and `+page.svelte` is the page. A `load` function next to it fetches the data that the page receives in its `data` prop. In `+page.server.js` it runs only on the server, so it may use a database and secrets. In `+page.js` it can run on the server and again in the browser, so it must never contain a secret.

Form actions in the server file handle posts, and they work even before the JavaScript has loaded. Check the user in every load function and action that needs it. A check in a layout alone is easy to miss, because layouts and pages can load independently.

```javascript
// src/routes/orders/[id]/+page.server.js
import { error, fail } from '@sveltejs/kit';
import { db } from '$lib/server/db';

export async function load({ params, locals }) {
  const order = await db.findOrder(params.id, locals.user.id);
  if (!order) error(404, 'Order not found');
  return { order };
}

export const actions = {
  default: async ({ request, params, locals }) => {
    const note = (await request.formData()).get('note');
    if (!note) return fail(400, { message: 'Please write a note' });
    await db.addNote(params.id, locals.user.id, note);
  },
};
```

Question: When do you choose +page.server.js over +page.js for loading data?
Answer: Choose the server file when you need a database, a secret key or private logic, because it never runs in the browser. The plain file can also run in the browser, so everything in it is public.

# Advanced

## Deep state, proxies and raw state
When you put a plain object or array in `$state`, Svelte wraps it in a proxy. The proxy sees reads and writes of single fields, so `todos[3].done = true` updates only the parts that show that field. The work happens at each access, which can cost too much for very large data. `$state.raw` skips the proxy: changing a field does nothing, and you must assign a new object.

Know the limits. Instances of your own classes are not wrapped, so mark their fields with `$state` inside the class. If you destructure a field, you get its value at that moment, and the link is lost. Some libraries dislike proxies, so pass them a plain copy from `$state.snapshot`. When you share state from a module, export an object or functions, because Svelte does not allow you to export a `$state` variable that is reassigned.

```javascript
// src/lib/cart.svelte.js
export class Cart {
  items = $state([]);
  total = $derived(this.items.reduce((sum, i) => sum + i.price, 0));

  add(item) {
    this.items.push(item);
  }

  toJSON() {
    return $state.snapshot(this.items);
  }
}
```

Question: When would you use $state.raw, and what must you do differently with it?
Answer: Use it for large data that you replace as a whole, because it avoids the cost of the proxy. Changes inside the object are not noticed, so you must assign a new object or array.

## Shared server state and safe rendering
SvelteKit renders the first page on the server and then makes it interactive in the browser. One server process handles many users, so a variable at the top of a module is shared by all of them. Writing the current user into such a variable, or into a store exported from a module, can show private data to someone else. Keep request data in `event.locals`, return it from `load`, and pass it down with context, which is separate for each rendered page.

The server output must match the first browser render. Code that uses `window` belongs in `onMount` or an effect. Also avoid slow loading: a server `load` that awaits several independent requests one by one is a waterfall. Start them together. You can also return a promise without awaiting it, and SvelteKit streams that part later.

```javascript
// src/routes/dashboard/+page.server.js
export async function load({ locals }) {
  const [profile, projects] = await Promise.all([
    getProfile(locals.user.id),
    getProjects(locals.user.id),
  ]);

  return {
    profile,
    projects,
    statistics: getSlowStatistics(locals.user.id),
  };
}
```

Question: Why is a module variable a bad place for the signed-in user on the server?
Answer: The module is loaded once and serves all requests in that process. Another user's request can read or overwrite the value. Keep it in the request data and pass it down from there.
