---
title: In depth
level: advanced
---

## How reactivity tracks dependencies
Vue 3 wraps objects in a JavaScript `Proxy`. While a render or a computed function runs, Vue records each property it reads. When one of those properties is written, Vue runs only the functions that read it. So a component updates for the fields it uses, not for every change. Reads that happen after an `await` in a watcher effect are not recorded, because the tracked part has already ended.

A proxy is not the same object as the original, so comparing them with `===` gives false. Deep tracking also has a cost for very large data. If you only ever replace a big list as a whole, `shallowRef` skips the inner tracking.

```javascript
import { shallowRef, watchEffect } from 'vue';

const rows = shallowRef([]);

watchEffect(() => {
  document.title = `${rows.value.length} rows`;
});

export function replaceRows(newRows) {
  rows.value = newRows; // noticed
}

export function addRowWrong(row) {
  rows.value.push(row); // not noticed by a shallowRef
}
```

### Key points

- Reactive objects are proxies, so Vue records which properties each render or computed function reads.

### Questions

Question: How does Vue know which components to update when one property changes?
Answer: Reactive objects are proxies, so Vue records which properties each render or computed function reads. When a property is written, it runs again only the functions that read that property.

## Batched updates and nextTick
Changing state does not change the page at once. Vue puts the affected components in a queue and updates them together in a later microtask, after your current code. If you change three values in one function, the component renders once. The result is that code which reads the page right after a change sees the old page. Wait for `nextTick()` first.

Watchers have the same timing question. By default a watcher runs before its own component updates the page, so it sees the old elements. Use `flush: 'post'` if it must read the new ones. Most components do not need `nextTick`. Frequent use can mean that you change the page by hand where state would be enough.

```vue
<script setup>
import { nextTick, ref, useTemplateRef } from 'vue';

const messages = ref([]);
const box = useTemplateRef('box');

async function addMessage(message) {
  messages.value.push(message);
  await nextTick();
  box.value.scrollTop = box.value.scrollHeight;
}
</script>

<template>
  <div ref="box">
    <p v-for="m in messages" :key="m.id">{{ m.text }}</p>
  </div>
  <button @click="addMessage({ id: messages.length + 1, text: 'Hello' })">
    Add
  </button>
</template>
```

### Key points

- Vue has not updated the page yet, because it batches changes and applies them later.

### Questions

Question: You add a message and scroll to the bottom, but the list stops one message short. Why?
Answer: Vue has not updated the page yet, because it batches changes and applies them later. The scroll used the old height. Wait for nextTick and then scroll.

## Shared state and server rendering
Pinia is the usual store for state that many distant components need. A store has state, computed values called getters, and functions called actions. For a value used by one part of the page, a prop or a composable is enough.

Server rendering adds a serious risk. In the browser each user has a separate app, but one server process renders pages for many users. A `ref` at the top of a module exists once in that process, so data of one user can appear in the page of another. Create a new app and a new Pinia for each request. The first browser render must also match the server HTML, or you get a hydration mismatch. Dates, random values and `window` are common causes.

```javascript
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

export const useCart = defineStore('cart', () => {
  const items = ref([]);
  const total = computed(() =>
    items.value.reduce((sum, item) => sum + item.price, 0),
  );

  function add(item) {
    items.value.push(item);
  }

  return { items, total, add };
});
```

### Key points

- On the server, one process renders pages for many users and the module is loaded once.

### Questions

Question: A shared ref at the top of a module works in the browser. Why can it leak private data in server rendering?
Answer: On the server, one process renders pages for many users and the module is loaded once. All requests share that ref, so one user's data can end up in another user's page. State must be created for each request.
