---
title: The basics
level: basic
---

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

### Key points

- The compiler knows from the markup which values each part uses.

### Questions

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

### Key points

- A derived value always follows the values it uses, so it cannot be forgotten or out of date.

### Questions

Question: Why is $derived better than a second $state that you update in each click handler?
Answer: A derived value always follows the values it uses, so it cannot be forgotten or out of date. With a copy, every place that changes the source must also update the copy.
