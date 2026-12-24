---
title: Going further
level: intermediate
---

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

### Key points

- The effect reads speed while it runs, so Svelte tracks it.

### Questions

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

### Key points

- Choose the server file when you need a database, a secret key or private logic, because it never runs in the browser.

### Questions

Question: When do you choose +page.server.js over +page.js for loading data?
Answer: Choose the server file when you need a database, a secret key or private logic, because it never runs in the browser. The plain file can also run in the browser, so everything in it is public.
