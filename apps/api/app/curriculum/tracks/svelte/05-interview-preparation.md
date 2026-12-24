---
title: Interview preparation
level: advanced
---

## Explaining Svelte and comparing it
Interviews about Svelte rarely ask for syntax alone. They ask if you understand the model, if you can compare it with other tools, and if you know both the old and the new way to write it. This lesson prepares those three.

### The two-minute explanation

Practice an answer to "What is Svelte and why would you use it?" that moves from the idea to the consequences:

1. It is a component framework whose compiler turns `.svelte` files into JavaScript that updates the page directly.
2. Reactivity is based on signals. A change informs exactly the places that read the value, so there is no comparison of whole trees.
3. In practice this means little code to ship for small and medium apps, few manual optimizations, and components that are close to HTML and CSS.
4. SvelteKit adds routing, server rendering, load functions and form actions.
5. The price is a smaller choice of ready libraries and fewer developers who know it than with the largest frameworks.

The last point is important. A candidate who names no weakness sounds like an advertisement.

### Compared with React and Vue

| Question | Svelte 5 | React | Vue 3 |
|---|---|---|---|
| how a component is written | `.svelte` file, compiled | function that returns JSX | usually a `.vue` file, compiled |
| what runs on a change | only the effects that read the value | the component function again | the render function of the component |
| virtual DOM | no | yes | yes, with hints from the compiler |
| state | `$state`, assigned directly | `useState` with a setter | `ref` and `reactive` |
| calculated value | `$derived`, tracked | in render, or `useMemo` with a list | `computed`, tracked |
| change an object in place | yes | no, make a new one | yes |
| two-way form binding | `bind:value` | by hand | `v-model` |
| app framework | SvelteKit | several, such as Next.js | Nuxt |

A common question follows from the second row: "Why does Svelte not need `useMemo` or `useCallback`?" In React, the component function runs again on each update. It creates new functions and objects and repeats calculations, unless you or a compiler keep the old ones. In Svelte, the script runs once per instance. Functions are created once, and `$derived` is cached.

Do not claim that Svelte is always faster. A slow request, large images or a list of 10,000 rows are slow everywhere. For many apps, the choice depends more on the team, the libraries and the hiring market than on speed.

### Old and new syntax

Svelte 5 introduced runes. Components in the older style still work, and both can exist in one app, but one component file uses one of the two modes. You will meet both at work.

| Svelte 3 and 4 | Svelte 5 |
|---|---|
| `let count = 0` is reactive at the top level | `let count = $state(0)` |
| `$: total = a * b` | `let total = $derived(a * b)` |
| `$: { console.log(a) }` | `$effect(() => { console.log(a) })` |
| `export let name` | `let { name } = $props()` |
| `$$restProps` | `let { ...rest } = $props()` |
| `on:click={save}` | `onclick={save}` |
| `on:click\|preventDefault={save}` | call `event.preventDefault()` in `save` |
| `createEventDispatcher` | a callback prop |
| `<slot />`, `<slot name="x" />` | `{@render children()}`, a snippet prop |
| `items = items` after `push` | `items.push(x)` is enough |
| `new App({ target })` | `mount(App, { target })` |
| `$app/stores` in SvelteKit | `$app/state` |

"Why did Svelte move to runes?" is a likely question. A strong answer has these points. The old reactivity worked only at the top level of a component file, so moving logic to a normal file meant rewriting it with stores. `$:` found its dependencies at build time from the text of the statement, so a read hidden in a function was missed. And `let` meant something different inside a component than elsewhere. Runes are explicit, work the same in components and in `.svelte.js` files, and track at run time.

To move an app, use `npx sv migrate svelte-5` as a first step, then go through it component by component. The tool turns some `$:` statements into a compatible `run(...)`, which you should replace by `$derived` or `$effect` by hand. Pay attention to `$:` blocks that set several variables, because they often hide a derived value.

### Words you should be able to define

- **Hydration**: making server-made HTML interactive.
- **Signal**: a value that knows its readers.
- **Progressive enhancement**: a page that works without JavaScript and gets better with it.
- **Universal load**: a load function that runs on the server and in the browser.
- **Proxy**: the object that lets `$state` notice changes inside arrays and objects.

### Exercise

Rewrite this older component with runes: `export let price; export let count = 1; $: total = price * count; $: if (total > 100) console.log('large');` with a button that uses `on:click={() => count++}`.

### Solution

```svelte
<script>
  let { price, count = 1 } = $props();
  let amount = $derived(count);
  let total = $derived(price * amount);

  $effect(() => {
    if (total > 100) console.log('large');
  });
</script>

<button onclick={() => (amount += 1)}>{amount} for {total}</button>
```

`count` belongs to the parent. The component needs its own number that starts from the prop, so `amount` is a derived value that the button may change for a while. It returns to `count` when the parent changes the prop. If the parent should own the number, use a callback prop or `$bindable`.

### Key points

- Explain Svelte as compiler plus signals, and then name consequences and costs.
- Svelte runs the component script once. React runs the component function for each update.
- Know the pairs of old and new syntax, and three reasons for runes.
- Do not say that one framework is always faster.

### Questions

Question: Why does Svelte not need useMemo and useCallback?
Answer: A Svelte component script runs once per instance, so functions and objects created in it are not made again on updates. Calculated values use $derived, which is cached and tracks what it reads. In React the whole function runs again, so results must be kept explicitly or by a compiler.

Question: What problems of the older reactivity did runes solve?
Answer: The old rules worked only at the top level of component files, so shared logic needed stores. Dependencies of a $: statement were read from its text at build time, so indirect ones were missed. Runes are explicit, track at run time and work in components and in .svelte.js files.

Question: When would you advise against Svelte?
Answer: When the project depends on libraries that exist only for another framework, when the team already knows another tool well and has a tight deadline, or when hiring for it is hard in that place. For a mostly static page with little interaction, plain HTML with a small script may be enough.

Question: Is Svelte a framework without a runtime?
Answer: No. The compiler does much of the work, but the output imports shared functions for signals, blocks and DOM updates. This part is small, and unused functions are removed from the build.

## Tricky cases and scenario questions
These are the kinds of questions that separate reading from experience. Try to answer each one aloud before you read on.

### What does this code do?

**Case 1.** A counter in a helper function.

```svelte
<script>
  let count = $state(0);
  const log = { value: count };
</script>
<button onclick={() => count++}>{log.value}</button>
```

The button always shows 0. `log.value` got a copy of the number when the script ran. The compiler warns that only the first value is captured. Correct: `const log = { get value() { return count; } }`. The getter reads the state each time it is used.

**Case 2.** An effect with an early exit.

```svelte
<script>
  let ready = false;
  let text = $state('');
  $effect(() => {
    if (!ready) return;
    save(text);
  });
  function start() { ready = true; }
</script>
```

`save` is never called, even after `start()`. `ready` is not state, so changing it does not run the effect. In the first run the effect returned before it read `text`, so it depends on nothing at all. Correct: make `ready` a `$state`.

**Case 3.** A list from a prop.

```svelte
<script>
  let { items } = $props();
  let sorted = $derived(items.sort((a, b) => a.price - b.price));
</script>
```

`sort` changes the array in place, and this array belongs to the parent. If it is state, Svelte throws an error, because a derived value must not change state. Correct: `items.toSorted(...)` or `[...items].sort(...)`.

**Case 4.** Two rows with the key `index`. The user types into the second row, then deletes the first. If the row holds its own state, the text now appears to belong to the wrong item, because the component for position 0 stays and gets the data of the second item. Use the id as the key.

**Case 5.** `redirect` inside `try`.

```javascript
try {
  await saveOrder(order);
  redirect(303, '/orders');
} catch (cause) {
  return fail(500, { message: 'Could not save.' });
}
```

The user always sees "Could not save", even after success. `redirect` works by throwing a special object, and the `catch` takes it. Put the redirect after the `try` block.

### Longer scenarios

**"Our dashboard needs four seconds to show anything."** Say how you would find the cause before you name one. Open the network tab and look at the first HTML response. If it is slow, the server load is the problem: look for awaits in a row, for a layout load that every page waits for, and for slow queries. Use `Promise.all`, stream the slow part and add an index. If the HTML is quick but empty, somebody turned off `ssr`, or the data is fetched in an effect. Then the browser must load code, run it and only then ask for data. Move the request into a load function.

**"Design a search page with filters."** Put the search text and filters into the URL. Load reads them and asks the database, with paging. The form uses `method="GET"`, so it works without JavaScript. While typing, wait about 300 milliseconds and call `goto` with `replaceState: true`, `keepFocus: true` and `noScroll: true`, so the history does not fill up and the cursor stays. Show the previous results while the new ones load, by looking at `navigating` from `$app/state`.

**"Two users edit the same record."** Without protection, the last one to save wins and the work of the other is lost. Give the record a version number. The form sends the version it was opened with, and the update contains `WHERE id = ? AND version = ?`. If no row changed, return `fail(409)` and show both versions.

**"How would you bring Svelte into a large existing app?"** Start small. Compile one component to a **custom element**, or mount it into an existing page with `mount(Widget, { target, props })`. Pick a part with clear borders, such as a rating widget. Measure size and speed, agree on rules for state, and decide after that. Do not rewrite everything at once.

### What good answers have in common

- They ask or state what is unknown: the number of users, the size of the data, if pages are public.
- They measure before they change something.
- They name the cost of the solution. Streaming, for example, makes error handling harder, because the status code has already been sent.
- They think of the person using the page: keyboard, slow network, failure.

### A short practice task

A typical live task lasts 30 to 45 minutes: "Build a list of contacts with search, add and delete." Work in this order. First the state and the list with keys. Then adding, with a form and a check. Then the search as `$derived`. Then deleting. Then empty states and labels. Speak while you work. Mention what you would add with more time, such as tests, saving on the server and paging.

### Exercise

In a code review you see this in a component: `let users = $state([]); $effect(async () => { users = await fetch('/api/users').then(r => r.json()); });`. Name at least three points that you would raise.

### Solution

First, the page is empty during server rendering and needs an extra round trip, so a load function is the better place. Second, there is no handling of errors or of a waiting state. A response with status 500 would be treated as data. Third, an async function returns a promise, so the effect cannot return a cleanup, and an answer that arrives after the component is gone is not cancelled. Fourth, if the effect later reads a filter before the `await`, answers can overtake each other. Fifth, a big list replaced as a whole does not need deep state.

### Key points

- A copy of state is not reactive. A getter or `$derived` is.
- An effect depends only on what it read in its last run.
- `error` and `redirect` throw, so keep them out of a `try` that catches everything.
- In scenarios, measure first, then name the change and its cost.

### Questions

Question: An effect reads a state value only after an early return. Why might it never run again?
Answer: Dependencies are collected during the run. If the effect returned before it read any state, it has no dependencies and nothing can start it again. The value in the condition must itself be reactive state.

Question: Why does an action that redirects inside a try block report a failure after a successful save?
Answer: In SvelteKit, redirect throws a special object that the framework catches. A surrounding catch block takes it first and treats it as an error. Call redirect after the try block, or throw the object again.

Question: What do you check when a SvelteKit page is slow to show content?
Answer: I look at the time of the first HTML response. If it is slow, I look for sequential awaits, slow queries and layout loads. If it is fast but nearly empty, server rendering is off or data is fetched in the browser after the start, and I move that work into a server load function.

Question: Why is items.sort(...) inside a $derived a mistake?
Answer: sort changes the array in place. That changes data of the owner, and if the array is state, Svelte throws because a derived value must have no side effects. Use toSorted, or copy the array first.

Question: How do you keep the browser history clean when search text is stored in the URL while typing?
Answer: Wait until the user pauses for a moment, and navigate with goto and the replaceState option, so the current history entry is replaced instead of a new one being added. The options keepFocus and noScroll keep the cursor and the scroll position.
