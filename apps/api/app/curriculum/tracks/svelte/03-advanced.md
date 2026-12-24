---
title: In depth
level: advanced
---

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

### Key points

- Use it for large data that you replace as a whole, because it avoids the cost of the proxy.

### Questions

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

### Key points

- The module is loaded once and serves all requests in that process.

### Questions

Question: Why is a module variable a bad place for the signed-in user on the server?
Answer: The module is loaded once and serves all requests in that process. Another user's request can read or overwrite the value. Keep it in the request data and pass it down from there.
