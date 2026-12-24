---
title: Vue
group: frameworks
summary: Build reactive interfaces with single-file components and the Composition API.
aliases: Vue.js, VueJS, Vue 3
---

# Basic

## Single-file components
A Vue component usually lives in one `.vue` file with up to three parts: a script for logic, a template for HTML and a style block for CSS. With `<script setup>`, the variables, functions and imported components in the script can be used in the template directly. Double braces show a value, and `@click` listens to an event. Styles marked `scoped` apply only to this component, so a class name cannot change another part of the page by accident. A build tool such as Vite turns the file into normal JavaScript.

```vue
<script setup>
const name = 'Lina';

function greet() {
  alert(`Hello, ${name}`);
}
</script>

<template>
  <button class="hello" @click="greet">Greet {{ name }}</button>
</template>

<style scoped>
.hello {
  font-weight: bold;
}
</style>
```

Question: What does the word scoped do on a style block, and why is it useful?
Answer: It limits the styles to elements of that component. You can use simple class names without changing the look of other components by accident.

## Reactive state with ref
A normal variable does not update the page when it changes. Wrap the value in `ref()`, and Vue notices each change and updates what depends on it. In the script you read and write the value through `.value`. In the template Vue unwraps it for you. `reactive()` makes a whole object reactive without `.value`, but it has traps: it works only for objects, and if you take a property out with destructuring, that copy is no longer reactive. Many teams use `ref` everywhere for this reason.

```vue
<script setup>
import { ref } from 'vue';

const count = ref(0);

function add() {
  count.value += 1;
}
</script>

<template>
  <button @click="add">Clicked {{ count }} times</button>
</template>
```

Question: You take a property out of a reactive object with destructuring and the page stops updating. Why?
Answer: Destructuring copies the current value into a plain variable. That variable is no longer connected to the reactive object, so Vue cannot see changes to it. Use a ref, or read the property from the object.

## Conditions, lists and form input
Directives are special attributes that start with `v-`. `v-if` adds or removes an element, while `v-show` keeps it and only hides it with CSS. Use `v-show` for something that toggles often. `v-for` repeats an element for each item and needs a `:key` with a stable id, so Vue can match rows when the list changes. `v-model` links a form field and a value in both directions. Do not put `v-if` and `v-for` on the same element. `v-if` runs first there and cannot see the item, so filter the list in a computed value.

```vue
<script setup>
import { ref } from 'vue';

const text = ref('');
const tasks = ref([{ id: 1, title: 'Write tests' }]);

function addTask() {
  tasks.value.push({ id: Date.now(), title: text.value });
  text.value = '';
}
</script>

<template>
  <input v-model="text" @keyup.enter="addTask" />
  <p v-if="tasks.length === 0">Nothing to do.</p>
  <ul v-else>
    <li v-for="task in tasks" :key="task.id">{{ task.title }}</li>
  </ul>
</template>
```

Question: When would you choose v-show instead of v-if?
Answer: Choose v-show when the element is shown and hidden often, because it stays in the page and only its CSS changes. v-if creates and removes the element each time, which suits content that is rarely needed.

# Intermediate

## Computed values and watchers
`computed` builds a value from other reactive values. Vue remembers the result and calculates it again only after something it used has changed. A normal function in the template would run on every render. Keep a computed function pure: it should return a value and change nothing.

Use `watch` when a change must cause an action, such as loading data. If the id changes quickly, an old, slow response can arrive last and overwrite the newer one. Use the cleanup function to cancel or ignore the old request. Do not use a watcher only to calculate a value, because `computed` is shorter and cannot get out of step.

```vue
<script setup>
import { computed, ref, watch } from 'vue';

const props = defineProps({ userId: Number });
const orders = ref([]);
const total = computed(() => orders.value.reduce((sum, o) => sum + o.price, 0));

watch(
  () => props.userId,
  async (id, oldId, onCleanup) => {
    let outdated = false;
    onCleanup(() => {
      outdated = true;
    });
    const res = await fetch(`/api/users/${id}/orders`);
    const data = await res.json();
    if (!outdated) orders.value = data;
  },
  { immediate: true },
);
</script>

<template>Total: {{ total }}</template>
```

Question: How do you decide between computed and watch?
Answer: Use computed when you need a value that comes from other values. Use watch when a change should cause an action, such as a request or saving something.

## Props go down, events go up
A parent gives data to a child through props. The child must not change them, and Vue warns if it tries. To ask for a change, the child emits an event and the parent decides what to do. This keeps one clear owner for each piece of data. `v-model` on a component is a short form of the same pattern: a prop plus an update event. `defineModel` creates both for you.

One trap is an object prop. The child can still change its inner fields without a warning, because both sides hold the same object. That hides where the change came from, so emit an event instead.

```vue
<script setup>
const props = defineProps({
  title: { type: String, required: true },
  done: Boolean,
});
const emit = defineEmits(['toggle']);
</script>

<template>
  <label>
    <input type="checkbox" :checked="props.done" @change="emit('toggle')" />
    {{ props.title }}
  </label>
</template>
```

Question: Vue does not warn when a child changes a field inside an object prop. Why is it still a bad idea?
Answer: The parent and child share the same object, so the parent's data changes without the parent knowing. The owner of the data becomes unclear and bugs are hard to trace. Emit an event and let the parent change it.

## Composables share stateful logic
A composable is a function, usually named with `use`, that groups reactive state and the code around it. Components that call it get the same behavior without copying code. State created inside the function belongs to each caller. State created outside it, at the top of the file, is shared by all callers.

Call a composable directly in `<script setup>`, not later in a callback or after an unrelated wait. Hooks such as `onMounted` must be registered while the component is being set up, or Vue cannot connect them to it. A composable that adds a listener must also remove it.

```javascript
import { onMounted, onUnmounted, ref } from 'vue';

export function useWindowWidth() {
  const width = ref(0);
  const update = () => {
    width.value = window.innerWidth;
  };

  onMounted(() => {
    update();
    window.addEventListener('resize', update);
  });
  onUnmounted(() => window.removeEventListener('resize', update));

  return { width };
}
```

Question: Two components call the same composable. When do they share state, and when does each have its own?
Answer: A ref created inside the function is new for each call, so each component has its own. A ref created at the top of the module exists once, so all callers share it.

# Advanced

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

Question: A shared ref at the top of a module works in the browser. Why can it leak private data in server rendering?
Answer: On the server, one process renders pages for many users and the module is loaded once. All requests share that ref, so one user's data can end up in another user's page. State must be created for each request.
