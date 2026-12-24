---
title: Going further
level: intermediate
---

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

### Key points

- Use computed when you need a value that comes from other values.

### Questions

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

### Key points

- The parent and child share the same object, so the parent's data changes without the parent knowing.

### Questions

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

### Key points

- A ref created inside the function is new for each call, so each component has its own.

### Questions

Question: Two components call the same composable. When do they share state, and when does each have its own?
Answer: A ref created inside the function is new for each call, so each component has its own. A ref created at the top of the module exists once, so all callers share it.
