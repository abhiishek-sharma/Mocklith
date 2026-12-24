---
title: Tools for larger components
level: intermediate
---

## Watchers: doing something after a change
`computed` gives a value. But sometimes a change must cause an **action**: load data for a new id, save a draft, start an animation. That is the job of a watcher.

```javascript
import { ref, watch } from 'vue';

const theme = ref('light');

watch(theme, (now, before) => {
  localStorage.setItem('theme', now);
  console.log(`${before} -> ${now}`);
});
```

The first argument is the **source**, the second a function that gets the new and the old value. It runs after a change, not at the start.

### What can be a source

| Source | Example |
|---|---|
| a ref or computed | `watch(theme, ...)` |
| a function that returns a value | `watch(() => props.userId, ...)` |
| several | `watch([page, search], ([p, s]) => ...)` |
| a reactive object | `watch(state, ...)`, watches everything inside |

`watch(props.userId, ...)` is a typical mistake. It passes the present number, not something that can be watched. Wrap it in a function.

### Options

- `{ immediate: true }` runs the function once at the start as well. Good for loading data.
- `{ once: true }` stops after the first run.
- `{ deep: true }` also notices changes inside an object in a ref. Without it, `watch(user, ...)` reacts only when `user.value` is replaced. In a deep watcher, the new and the old value are the same object, so you cannot compare them. Vue must visit every field, which is slow for large data. Since version 3.5, `deep` can be a number of levels.
- `{ flush: 'post' }` runs after the page was updated, so you can read elements.

It is often better to watch one field with a function, `() => user.value.name`, than the whole object deeply.

### watchEffect

```javascript
watchEffect(() => {
  document.title = `${unread.value} new messages`;
});
```

It runs at once and finds its sources by itself, like `computed`. It is short when all sources are used anyway. `watch` is better when you want to say exactly what starts the action, need the old value, or do not want a first run.

Only what is read **before the first `await`** counts as a source. If the code after it reads `filter.value`, a change of `filter` does nothing.

### Old answers that arrive late

This is the most important part of the lesson. The user clicks on customer 1 and quickly on customer 2. The answer for 1 is slow and arrives last. The page shows the wrong customer. This program shows it, with timers in place of a server.

```javascript
const delays = { 1: 30, 2: 10 };
const load = (id) =>
  new Promise((done) => setTimeout(() => done(`customer ${id}`), delays[id]));

async function run(isSafe) {
  let shown = '';
  let cancelLast = () => {};
  const jobs = [1, 2].map(async (id) => {
    cancelLast();
    let isOld = false;
    cancelLast = () => { isOld = true; };
    const data = await load(id);
    if (!isSafe || !isOld) shown = data;
  });
  await Promise.all(jobs);
  return shown;
}

console.log('without cleanup:', await run(false));
console.log('with cleanup:   ', await run(true));
```

Output:
```text
without cleanup: customer 1
with cleanup:    customer 2
```

In a watcher, Vue gives you a place for the cleanup. It runs before the next run and when the component leaves.

```javascript
watch(
  () => props.customerId,
  async (id, _old, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    error.value = '';
    try {
      const res = await fetch(`/api/customers/${id}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Status ${res.status}`);
      customer.value = await res.json();
    } catch (err) {
      if (err.name !== 'AbortError') error.value = 'Could not load';
    }
  },
  { immediate: true },
);
```

`abort` cancels the request and makes `fetch` throw an `AbortError`, which is no real error, so it is not shown. Register the cleanup before the first `await`.

### Waiting for a pause

```javascript
watch(search, (text, _old, onCleanup) => {
  const timer = setTimeout(() => loadResults(text), 300);
  onCleanup(() => clearTimeout(timer));
});
```

Each new letter cancels the timer of the last one. Only a pause of 300 ms starts a request. This is called **debouncing**.

### When watchers stop

A watcher that was created while the component is set up stops with the component. One that you create later, for example in a `setTimeout` or after an `await` in a function, is not connected to it. Keep the function that `watch` returns and call it to stop.

### When not to use one

- To calculate a value: use `computed`. A watcher that sets a ref from another ref causes an extra update and can be forgotten.
- To react to a click: put the code into the click handler, where you know the reason.
- Watchers that change each other's sources can run in circles. Vue stops them with the warning "Maximum recursive updates exceeded".

### Exercise

A filter object `filter` (a ref with `text` and `page`) should be loaded with `load(filter.value)`. When `text` changes, `page` must go back to 1, and there should be only one request. Write the watchers.

### Solution

```javascript
watch(
  () => filter.value.text,
  () => { filter.value.page = 1; },
);

watch(
  () => [filter.value.text, filter.value.page],
  () => load(filter.value),
  { immediate: true },
);
```

Vue collects the watchers and runs them after your code, in the order in which they were created. The first sets the page, and the second then runs once with both new values. An even clearer way is to set the page in the handler that changes the text.

### Key points

- `watch` runs an action after a change, and `computed` calculates a value.
- Watch a field of an object or prop through a function.
- Cancel or ignore old requests in the cleanup function.
- `watchEffect` runs at once and tracks only what is read before the first `await`.
- Watchers created during setup stop with the component.

### Questions

Question: What is the difference between watch and watchEffect?
Answer: watch has an explicit source, gives the old and new value and by default waits for the first change. watchEffect runs at once and tracks every reactive value that it reads. I use watch when I want to control what starts the action.

Question: Your watcher on `props.userId` never runs. What is wrong?
Answer: Probably the value itself was passed, `watch(props.userId, ...)`, which is only a number. Pass a function, `() => props.userId`, so that Vue can read it again and track it.

Question: How do you prevent an old response from overwriting a new one?
Answer: Use the cleanup function of the watcher. It runs before the next run, so there I abort the old request with an AbortController or mark it as outdated and ignore its result.

Question: In a deep watcher, why are the old and new value the same?
Answer: The object was changed in place, so both arguments point at the same object. If you need the old state, watch a function that returns a copy or only the field you care about.

## Lifecycle hooks and element access
`<script setup>` runs before there is any element on the page. Some work must wait for the elements or must happen at the end. For this, Vue offers **lifecycle hooks**: functions to which you give code that should run at a certain moment.

```vue
<script setup>
import { onMounted, onUnmounted, ref } from 'vue';

const seconds = ref(0);
let timer;

onMounted(() => {
  timer = setInterval(() => { seconds.value += 1; }, 1000);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <p>Open for {{ seconds }} seconds</p>
</template>
```

| Hook | When it runs |
|---|---|
| the script itself | first, no elements yet |
| `onBeforeMount` | just before the elements are created |
| `onMounted` | the elements are on the page |
| `onBeforeUpdate` | data changed, the page is still old |
| `onUpdated` | after the page was updated |
| `onBeforeUnmount` | still complete, about to leave |
| `onUnmounted` | removed |
| `onActivated`, `onDeactivated` | shown or stored by `<KeepAlive>` |
| `onErrorCaptured` | a child has thrown an error |

`onMounted` is the most used: starting a chart, measuring, setting the focus. When a parent's `onMounted` runs, its children are already mounted.

Loading data does not need `onMounted`. You can start it directly in the script, which is a little earlier. But the choice matters on a server, where `onMounted` does not run.

Do not change state in `onUpdated`. The change causes the next update, and so on. A watcher is nearly always the better tool.

### Hooks belong to the component

You must call the hooks **while the script runs**, directly or in functions called from it. Vue then knows to which component they belong. A hook registered in a click handler or after a delay is not connected, and Vue warns. A top-level `await` in `<script setup>` is handled by the compiler, so hooks after it work.

### Cleaning up

Everything that you start outside of Vue must be stopped: timers, listeners on `window` or `document`, sockets, observers, objects of other libraries. Listeners in the template are removed for you. Forgotten cleanup makes the app slower with each visited page. The usual pattern is a pair of `onMounted` and `onUnmounted` standing next to each other.

### Getting an element

```vue
<script setup>
import { onMounted, useTemplateRef } from 'vue';

const field = useTemplateRef('search-field');

onMounted(() => field.value.focus());
</script>

<template>
  <input ref="search-field" aria-label="Search" />
</template>
```

`ref="search-field"` in the template names the element. `useTemplateRef` with the same name gives a ref that holds it. Before mounting, it is `null`, and it is `null` again while the element is hidden by a `v-if`.

`useTemplateRef` came with version 3.5. Before, you declared `const field = ref(null)`, and the name of the variable had to be the same as in the template. You will see this form in most existing code.

Inside a `v-for`, the ref holds an array of elements. Its order is not guaranteed to match your list. For control over each element, pass a function: `:ref="(el) => { ... }"`.

### Getting a child component

A `ref` on a component gives its instance. But components with `<script setup>` are **closed**: from outside you see nothing. The child must say what may be used.

```vue
<script setup>
import { useTemplateRef } from 'vue';

const input = useTemplateRef('input');

defineExpose({
  focus: () => input.value.focus(),
});
</script>
```

Then the parent calls `searchBox.value.focus()`. Use this only for commands, such as focus, scroll or play. For data, use props and events.

### After a change: nextTick

You show a field with `v-if` and want to put the focus into it. In the same moment the field does not exist yet, because Vue updates the page a little later.

```javascript
import { nextTick, ref, useTemplateRef } from 'vue';

const isEditing = ref(false);
const field = useTemplateRef('field');

async function edit() {
  isEditing.value = true;
  await nextTick();
  field.value.focus();
}
```

`nextTick()` returns a promise that is fulfilled when the page has been updated.

### Using a library that draws by itself

```vue
<script setup>
import { onMounted, onUnmounted, useTemplateRef, watch } from 'vue';
import { createChart } from './chart.js';

const { points } = defineProps({ points: Array });
const box = useTemplateRef('box');
let chart;

onMounted(() => { chart = createChart(box.value, points); });
watch(() => points, (next) => chart?.setPoints(next));
onUnmounted(() => chart?.destroy());
</script>

<template><div ref="box" class="chart"></div></template>
```

Create, update, destroy: this is the shape of every such wrapper. The `chart` is a plain variable, not a ref, because the page does not show it. Keep Vue out of the element that the library owns: leave the `div` empty in the template.

### Exercise

Write a component that shows the present width of the window and keeps it up to date. Then say what goes wrong when the cleanup is missing and the user opens the page ten times.

### Solution

```vue
<script setup>
import { onMounted, onUnmounted, ref } from 'vue';

const width = ref(0);
const update = () => { width.value = window.innerWidth; };

onMounted(() => {
  update();
  window.addEventListener('resize', update);
});
onUnmounted(() => window.removeEventListener('resize', update));
</script>

<template><p>{{ width }} pixels wide</p></template>
```

Without the cleanup, ten functions react to each resize, and `window` keeps all ten in memory together with the state they use. Note that both calls need the same function, so it has a name.

### Key points

- Elements exist from `onMounted` on, not in the script.
- Register hooks while the component is being set up.
- Whatever you start in `onMounted` must be stopped in `onUnmounted`.
- `useTemplateRef` gives an element, and `defineExpose` opens parts of a component.
- After a change, await `nextTick` before you touch new elements.

### Questions

Question: Why can you not access an element directly in `<script setup>`?
Answer: The script runs before the template is rendered, so the element does not exist and the template ref is null. Use onMounted, or nextTick if the element appears later through v-if.

Question: What must you do when a component adds a listener to window?
Answer: Remove it in onUnmounted with the same function. Otherwise the listener stays after the component is gone, keeps its memory and runs again and again.

Question: A parent has a ref to a child with script setup, but the child's method is undefined. Why?
Answer: Such components are closed by default. The child must list what is available with defineExpose. It is meant for a few commands such as focus, not for sharing data.

Question: Where would you load the data of a component, in the script or in onMounted?
Answer: Both work in the browser. The script starts slightly earlier. With server rendering, onMounted does not run on the server, so data loaded there would be missing in the HTML. In such apps I use the loading function of the framework.

## Composables: sharing logic
Three pages need the same thing: load a list, show a loading sign, show an error, try again. You could copy the code. A **composable** is better: a function that contains reactive state and the logic around it. By custom, its name starts with `use`.

```javascript
// useCounter.js
import { computed, ref } from 'vue';

export function useCounter(start = 0, max = Infinity) {
  const count = ref(start);
  const isFull = computed(() => count.value >= max);

  function add() {
    if (!isFull.value) count.value += 1;
  }
  return { count, isFull, add };
}
```

```vue
<script setup>
import { useCounter } from './useCounter.js';

const { count, isFull, add } = useCounter(0, 5);
</script>
```

Return a plain object that holds refs. Then the caller can destructure it, and each part stays reactive. If you returned a `reactive` object, destructuring would break the connection.

Each call makes its own refs, so two components do not share the count.

### With lifecycle and cleanup

A composable may use hooks and watchers. They belong to the component that calls it.

```javascript
import { onMounted, onUnmounted, ref } from 'vue';

export function useOnline() {
  const isOnline = ref(true);
  const update = () => { isOnline.value = navigator.onLine; };

  onMounted(() => {
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
  });
  onUnmounted(() => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  });
  return { isOnline };
}
```

Start and stop stand together in one file, so no component can forget half of it. For the same reason, call composables directly in the script and not in a handler or after a delay.

### Arguments that change

A composable for loading gets an address. If the caller passes a plain text, it is fixed forever. To follow changes, accept a ref or a function, and read it with `toValue`. This works with all three forms: a plain value, a ref and a function.

```javascript
import { ref, toValue, watchEffect } from 'vue';

export function useJson(url) {
  const data = ref(null);
  const error = ref(null);
  const isLoading = ref(false);

  watchEffect(async (onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    isLoading.value = true;
    error.value = null;
    try {
      const res = await fetch(toValue(url), { signal: controller.signal });
      if (!res.ok) throw new Error(`Status ${res.status}`);
      data.value = await res.json();
      isLoading.value = false;
    } catch (err) {
      if (err.name === 'AbortError') return;
      error.value = err;
      isLoading.value = false;
    }
  });
  return { data, error, isLoading };
}
```

`toValue(url)` is read before the first `await`, so the effect tracks it. The caller writes `useJson(() => '/api/users/' + props.id)`. After an abort, the function returns without touching `isLoading`, because the next request is already running.

### Shared or separate state

Where the ref stands decides who shares it. This program needs no Vue to show it.

```javascript
const shared = { count: 0 };

function useShared() {
  return shared;
}
function useOwn() {
  return { count: 0 };
}

const a = useShared();
const b = useShared();
a.count += 1;
const c = useOwn();
const d = useOwn();
c.count += 1;
console.log(b.count, d.count);
```

Output:
```text
1 0
```

A ref at the top of the file exists once for the whole app, so all callers see the same value. This is a simple store, and it is fine in a browser. With server rendering it is dangerous, since all users share it. The lesson on server rendering explains this.

### Composables and the older ways

| Way | Problem |
|---|---|
| mixins (Options API) | names collide, and you cannot see where a field comes from |
| renderless components | an extra component for each use |
| utility functions | cannot hold reactive state or hooks |
| composables | none of these, but they need the Composition API |

A plain calculation, such as formatting a price, needs no composable. Write a normal function.

There are large collections of ready composables, for example for the size of an element, storage or the clipboard. Look there before you write one, but read its code: such functions are short.

### Exercise

Write `useStored(key, start)`. It returns a ref that begins with the value stored under `key` in `localStorage`, or with `start`, and saves every change, also inside objects. Broken stored text must not crash the app.

### Solution

```javascript
import { ref, watch } from 'vue';

export function useStored(key, start) {
  const value = ref(read(key, start));
  watch(value, (now) => localStorage.setItem(key, JSON.stringify(now)), {
    deep: true,
  });
  return value;
}

function read(key, start) {
  try {
    const text = localStorage.getItem(key);
    return text === null ? start : JSON.parse(text);
  } catch {
    return start;
  }
}
```

It returns the ref itself, because there is only one thing to return. Two components with the same key have separate refs and overwrite each other's value. If both must agree, keep the state in a store.

### Key points

- A composable is a function with reactive state, named `useSomething`.
- Return an object of refs, so that callers can destructure it.
- Hooks inside belong to the calling component, so call composables in the setup.
- Accept refs and functions as arguments and read them with `toValue`.
- State outside the function is shared by all callers.

### Questions

Question: What is a composable?
Answer: A function that uses Vue's reactivity and hooks to hold logic with state, such as loading data or watching the window size. Components call it in their setup and get refs and functions back. It replaces copied code and mixins.

Question: Why are composables better than mixins?
Answer: With a composable you see in the code where each value comes from, and you can rename it at the call. Mixins add fields invisibly, names of two mixins can collide, and they cannot take arguments in a clean way.

Question: Two components use the same composable. Do they share the state?
Answer: It depends on where the refs are created. Refs inside the function are new for each call. Refs at the top of the module exist once and are shared by all.

Question: The composable `useUser(props.id)` does not load again when the prop changes. Why?
Answer: The call passes the present number, not something reactive. Pass a function or a ref, `useUser(() => props.id)`, and let the composable read it with toValue inside a watcher or effect.

## v-model on components, provide and inject
Two more connections between components are needed often. A field component should work with `v-model` like a normal input. And data such as the theme or the present form must reach components far below, without passing through every level.

### v-model on your own component

```vue
<script setup>
const text = defineModel({ type: String, required: true });
const { label } = defineProps({ label: String });
</script>

<template>
  <label>
    {{ label }}
    <input v-model="text" />
  </label>
</template>
```

```html
<TextField v-model="name" label="Your name" />
```

`defineModel` returns a ref. Reading it gives the parent's value, and writing to it asks the parent to change it. Behind it stand the two things you know from the last chapter: a prop `modelValue` and an event `update:modelValue`. In code from before version 3.4 you see them written out:

```vue
<script setup>
defineProps(['modelValue']);
const emit = defineEmits(['update:modelValue']);
</script>

<template>
  <input
    :value="modelValue"
    @input="emit('update:modelValue', $event.target.value)"
  />
</template>
```

A component can have several models with names: `const from = defineModel('from')`, used as `v-model:from="start"`. Your own modifiers are possible too. `const [text, modifiers] = defineModel()` tells you whether the parent wrote `v-model.capitalize`, and a `set` option can change the value on its way.

If the model holds an object, the same warning applies as for props: replace the object, do not change its fields.

### The problem of long ways

A theme lives at the top, and a button eight levels below needs it. Passing it as a prop through seven components that do not care is called **prop drilling**. `provide` and `inject` make a direct connection.

```javascript
// themeKey.js
export const themeKey = Symbol('theme');

// in the component at the top
const theme = ref('light');
function toggle() {
  theme.value = theme.value === 'light' ? 'dark' : 'light';
}
provide(themeKey, { theme: readonly(theme), toggle });

// in any component below
const { theme, toggle } = inject(themeKey);
```

- The key is a `Symbol` in its own file, so that two libraries cannot use the same name by accident. A text also works for small apps.
- Provide the **ref**, not `theme.value`. Otherwise the components below get a dead copy.
- `readonly` prevents that somebody deep in the tree changes the value. Changes go through the function that belongs to the owner.

If nobody above provides the key, `inject` gives `undefined` and a warning. You can give a default: `inject(themeKey, null)`. A component below may provide the same key again. Then the nearest one wins, just as with a table inside a card with another theme.

With `app.provide(key, value)`, a value is available in the whole app. Plugins use this.

### Groups of components

`provide` is the right tool for components that only make sense together, such as tabs, a menu or a form with fields.

```vue
<script setup>
import { provide, readonly, ref } from 'vue';

const active = ref(null);
const titles = ref([]);

function register(title) {
  titles.value.push(title);
  active.value ??= title;
}
provide('tabs', { active: readonly(active), register });
</script>

<template>
  <button
    v-for="title in titles"
    :key="title"
    type="button"
    :aria-pressed="title === active"
    @click="active = title"
  >
    {{ title }}
  </button>
  <slot />
</template>
```

```vue
<script setup>
import { inject } from 'vue';

const { title } = defineProps({ title: String });
const { active, register } = inject('tabs');
register(title);
</script>

<template><div v-show="active === title"><slot /></div></template>
```

The user of these components writes `<TabGroup><TabPanel title="Data">...</TabPanel></TabGroup>` and never sees the connection. For real tabs, add the roles and arrow keys that assistive technology expects.

### Which way to choose

| Need | Tool |
|---|---|
| parent to child | props |
| child to parent | events |
| one value in both directions | `v-model` with `defineModel` |
| a whole branch of the page | `provide` and `inject` |
| the whole app, changed from many places | a store |

`provide` has a price: you cannot see from the tag what a component needs, and it works only below the provider. Do not use it to avoid two props.

### Exercise

Write `PriceField`. The parent uses `v-model` with a number of **cents**, such as 1250. The field shows and accepts "12.50". Wrong text must not change the parent's value.

### Solution

```vue
<script setup>
import { computed } from 'vue';

const cents = defineModel({ type: Number, required: true });
const text = computed({
  get: () => (cents.value / 100).toFixed(2),
  set: (input) => {
    const amount = Number(input);
    if (input.trim() && !Number.isNaN(amount)) {
      cents.value = Math.round(amount * 100);
    }
  },
});
</script>

<template><input v-model.lazy="text" inputmode="decimal" /></template>
```

The writable computed translates in both directions. `.lazy` waits until the user leaves the field. Otherwise "1" would turn into "1.00" while typing. Whole cents avoid rounding errors.

### Key points

- `defineModel` makes a ref that is connected with the `v-model` of the parent.
- Behind it are the prop `modelValue` and the event `update:modelValue`.
- `provide` and `inject` connect a component with everything below it.
- Provide refs, make them read-only, and provide functions for changes.
- Use a store for state of the whole app.

### Questions

Question: How do you make your own component work with v-model?
Answer: With `defineModel()`, which returns a ref for reading and writing the parent's value. Before Vue 3.4, you declared the prop modelValue and emitted update:modelValue. With names, a component can have several models.

Question: What is prop drilling, and how do you avoid it?
Answer: Passing a prop through many components that do not use it. Provide the value at the top of the branch and inject it where it is needed, or use a store for app-wide state. Often passing a slot also removes the levels between.

Question: You provide `count.value`, and the child does not update. Why?
Answer: The present number was provided, a plain copy. Provide the ref itself or a computed value, so that the connection stays reactive.

Question: What are the disadvantages of provide and inject?
Answer: The dependency is invisible at the tag, the component works only below a provider, and a key can be missing. So I use it for groups of related components or values for a whole branch, and props for everything near.

## Directives, Teleport, transitions and KeepAlive
Vue has a few more built-in tools. You do not need them every day, but when you do, they save much work.

### Your own directive

A directive is reusable code that works on a plain element. In `<script setup>`, any variable whose name starts with `v` and a capital letter can be used as one.

```vue
<script setup>
const vFocus = {
  mounted: (el) => el.focus(),
};
const vClickOutside = {
  mounted(el, binding) {
    el._onDocClick = (event) => {
      if (!el.contains(event.target)) binding.value();
    };
    document.addEventListener('click', el._onDocClick);
  },
  unmounted(el) {
    document.removeEventListener('click', el._onDocClick);
  },
};
</script>

<template>
  <div v-click-outside="close"><input v-focus /></div>
</template>
```

The hooks have names like those of components: `created`, `beforeMount`, `mounted`, `updated`, `unmounted` and others. `binding.value` is what stands in the quotes. In the hook `updated`, you also get `binding.oldValue`. `app.directive('focus', vFocus)` makes one available everywhere.

Choose a directive only when you need the element itself. For logic with state, use a composable, and for markup a component.

### Teleport

A dialog is written inside a card, because its state belongs there. But the card has `overflow: hidden` or a low `z-index`, so the dialog is cut off or covered. `<Teleport>` keeps it in your component and moves only its elements to another place in the page.

```html
<button type="button" @click="isOpen = true">Details</button>
<Teleport to="body">
  <div v-if="isOpen" class="backdrop">
    <div role="dialog" aria-modal="true" aria-label="Details">
      <p>{{ text }}</p>
      <button type="button" @click="isOpen = false">Close</button>
    </div>
  </div>
</Teleport>
```

Props, events and `inject` work as if it had stayed. The target must exist when the component is mounted. If it is created by Vue in the same update, add `defer`. For dialogs, the HTML element `<dialog>` with `showModal()` also appears above everything and handles focus and Escape for you.

### Transition

When an element appears or leaves through `v-if`, `v-show` or a changed `:key`, `<Transition>` adds CSS classes at the right moments and waits with the removal until the animation has ended.

```vue
<template>
  <Transition name="fade">
    <p v-if="message" :key="message">{{ message }}</p>
  </Transition>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity 0.2s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }
</style>
```

| Class | Time |
|---|---|
| `fade-enter-from` | the first moment of appearing |
| `fade-enter-active` | the whole time of appearing |
| `fade-enter-to` | the end of appearing |
| `fade-leave-from`, `-active`, `-to` | the same for leaving |

It takes exactly one element. With `mode="out-in"`, the old element leaves before the new one comes. `<TransitionGroup>` does the same for a list, and with a class such as `list-move` the remaining rows glide to their new places. Each needs a `:key`. Respect the setting `prefers-reduced-motion` in your CSS.

### KeepAlive

`<component :is="tabs[current]" />` shows a component that is chosen at run time. At each switch, the old one is destroyed, and what the user typed is gone. `<KeepAlive>` stores it instead.

```html
<KeepAlive :max="5" include="SearchTab,ResultTab">
  <component :is="tabs[current]" />
</KeepAlive>
```

`onMounted` and `onUnmounted` do not run at a switch, so use `onActivated` and `onDeactivated`, for example to load fresh data or to pause a timer. Every stored component costs memory. `max` limits their number and drops the one that has not been used for the longest time.

### Components loaded later

```javascript
import { defineAsyncComponent } from 'vue';

const PriceChart = defineAsyncComponent({
  loader: () => import('./PriceChart.vue'),
  loadingComponent: Spinner,
  errorComponent: LoadProblem,
  delay: 200,
  timeout: 10000,
});
```

The build puts `PriceChart` into its own file, which the browser downloads when the component is shown for the first time. `delay` avoids a short flicker of the spinner.

`<Suspense>` waits for async components and for components with a top-level `await`, and shows its `#fallback` slot until then. It is still marked as experimental, so many teams use it only through a framework.

### Plugins

A plugin adds something to the whole app: `app.use(myPlugin, options)`. It is an object with an `install(app, options)` function that can call `app.component`, `app.directive` and `app.provide`. The router and the store are plugins.

### Exercise

Write a directive `v-autosize` for a `<textarea>`: it grows with its text, at the start and after each input. The height of the content is `el.scrollHeight`.

### Solution

```javascript
function fit(el) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}

const vAutosize = {
  mounted(el) {
    fit(el);
    el.addEventListener('input', () => fit(el));
  },
  updated: fit,
};
```

`height = 'auto'` comes first, or the field would never shrink. The listener is on the element itself and disappears with it, so no cleanup is needed. `updated` covers changes that come from the data.

### Key points

- A directive is for direct work on an element. State belongs in a composable.
- `Teleport` moves elements to another place in the page, and the logic stays.
- `Transition` adds classes when one element enters or leaves.
- `KeepAlive` stores hidden components with their state. Use `onActivated` inside.
- `defineAsyncComponent` loads a component when it is first needed.

### Questions

Question: When do you write a custom directive and not a composable or component?
Answer: When the shared behavior is about one plain element, such as focus, automatic size or a click outside. If it holds state, a composable fits better, and if it has its own markup, a component does.

Question: What problem does Teleport solve?
Answer: Dialogs and menus can be cut off or covered by the styles of their parents. Teleport renders their elements elsewhere, usually in the body, while they stay part of the component in logic, props, events and injection.

Question: A component inside KeepAlive shows old data when the user returns. Why?
Answer: It was stored and not created again, so its setup and onMounted do not run. Load fresh data in onActivated, or watch the value that decides what is shown.

Question: How does Transition know when it may remove the element?
Answer: It adds the leave classes and listens for the end of the CSS transition or animation. Then it removes the element. With JavaScript animations, you call the done function of the hook yourself.
