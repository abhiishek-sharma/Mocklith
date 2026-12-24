---
title: Production quality and a project
level: advanced
---

## Server rendering and Nuxt
A normal Vue app sends an almost empty HTML page. The content appears after the JavaScript was loaded and has run. That is slow on weak phones, and search engines or link previews may see nothing. With **server-side rendering**, short SSR, a server runs the components and sends finished HTML.

### The steps

1. A request arrives. The server creates the app, loads the data and calls `renderToString(app)`.
2. The browser shows the HTML at once. Buttons do nothing yet.
3. The JavaScript arrives. Vue runs the same components, finds the existing elements and attaches the events. This is **hydration**.
4. From now on it is a normal app.

```javascript
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import App from './App.vue';

export async function renderPage() {
  const app = createSSRApp(App);
  return renderToString(app);
}
```

Doing it all by hand, with routes, data and build files, is much work. So nearly everybody uses a framework, and for Vue that is **Nuxt**.

### What Nuxt adds

- **Pages from files.** `pages/orders/[id].vue` becomes the route `/orders/:id`.
- **Automatic imports** of components, composables and Vue functions.
- **Data loading** that works on both sides.
- **Server functions** in `server/api/`, so front end and small back end live together.
- **A choice for each route**, how it is made.

```vue
<script setup lang="ts">
const route = useRoute();
const { data: order, error } = await useFetch(
  () => `/api/orders/${route.params.id}`,
);
</script>

<template>
  <p v-if="error">This order could not be loaded.</p>
  <h1 v-else>{{ order?.title }}</h1>
</template>
```

`useFetch` runs on the server, and its result is written into the page. During hydration the browser reads it from there and does not ask again. A plain `fetch` in the script would run twice, once on each side.

| Way | HTML is made | Fits |
|---|---|---|
| static (prerendered) | at build time | help pages, blogs |
| server-rendered | at each request | fresh or personal data |
| cached for a time | at the first request, then reused | shops, news |
| client only | in the browser | tools behind a login |

### Code that must know where it runs

On the server there is no `window`, `document` or `localStorage`. `onMounted` does not run there, so it is the safe place for browser code. The script itself runs on **both** sides. So do not start timers or listeners in it: on the server, nobody would stop them.

### Hydration mismatches

Vue expects the same elements in the browser as on the server. Otherwise it warns in development and repairs or rebuilds the part. Usual reasons:

- values that differ: the present time, random numbers, the language or time zone, something from `localStorage`,
- invalid HTML, such as a `<div>` in a `<p>`, which the browser corrects by itself,
- `v-if="isBrowser"` with a check of `window`.

Start both sides with the same value and change it in `onMounted`. For ids of form fields, use `useId()`, which gives the same id on both sides. If a difference is wanted and harmless, such as a formatted date, `data-allow-mismatch` on the element stops the warning. In Nuxt, `<ClientOnly>` renders a part only in the browser.

### The leak between users

This is the most serious mistake with SSR, and a favorite question. This program imitates a server with two requests.

```javascript
let currentUser = null; // top of a module: exists once

async function handleWrong(name) {
  currentUser = name;
  await null; // waiting for the database
  return `page for ${currentUser}`;
}
async function handleRight(name) {
  const state = { user: name }; // new for each request
  await null;
  return `page for ${state.user}`;
}

console.log(await Promise.all([handleWrong('Ana'), handleWrong('Bo')]));
console.log(await Promise.all([handleRight('Ana'), handleRight('Bo')]));
```

Output:
```text
[ 'page for Bo', 'page for Bo' ]
[ 'page for Ana', 'page for Bo' ]
```

In the browser, a `ref` at the top of a file belongs to one user. On the server, the module is loaded once for **all** users. Ana gets Bo's page. So create the app, the router and the Pinia instance new for each request. Pinia then writes its state into the page, and the browser takes it over. In Nuxt, use Pinia or `useState('key', ...)` for shared state, never a `ref` at the top of a module.

### Is it worth it

SSR helps public pages that must appear fast and be found. It costs a running server, more places for errors and code that works on both sides. An internal tool behind a login does not need it.

### Exercise

This component gives a mismatch warning and wrong greetings. Repair it.

```vue
<script setup>
const hour = new Date().getHours();
</script>

<template><p>{{ hour < 12 ? 'Good morning' : 'Hello' }}</p></template>
```

### Solution

```vue
<script setup>
import { onMounted, ref } from 'vue';

const greeting = ref('Hello');
onMounted(() => {
  if (new Date().getHours() < 12) greeting.value = 'Good morning';
});
</script>

<template><p>{{ greeting }}</p></template>
```

The server has its own time zone, so its hour is wrong for many users and differs from the browser. Now both sides start with "Hello", and the browser corrects it with the user's clock.

### Key points

- SSR sends finished HTML, and hydration makes it interactive.
- The script of a component runs on both sides, `onMounted` only in the browser.
- The first HTML must be the same on server and browser.
- State at the top of a module is shared by all requests on a server.
- Nuxt handles routes, data and builds for SSR.

### Questions

Question: What is hydration in Vue?
Answer: The browser already shows HTML from the server. Vue runs the components, connects them with the existing elements and adds the events, without building the page again. It needs the same structure on both sides.

Question: Why can a module-level ref leak data with server rendering?
Answer: The server loads the module once and serves many users with it. Their requests overlap, so one user's value can appear in the page of another. State must be created for each request, for example in a Pinia instance made for it.

Question: Why use useFetch in Nuxt and not fetch in the script?
Answer: The script runs on the server and in the browser, so a plain fetch would load the data twice. useFetch loads it on the server, puts the result into the page and uses it again during hydration.

Question: Which apps do not need SSR?
Answer: Apps behind a login, such as dashboards and internal tools. Search engines do not see them, and users keep them open for a long time. A client app is simpler to build and to run.

## Testing Vue apps
Tests let you change code without fear. In Vue projects, the usual tools are **Vitest**, a test runner that uses your Vite settings, and **Vue Test Utils**, which mounts components in a simulated page. For whole ways through the app in a real browser, take Playwright or Cypress.

### Start with plain functions

The cheapest tests are those without Vue. Put rules into functions and check their limits. A composable that uses only refs can be called directly as well:

```javascript
import { expect, it } from 'vitest';
import { useCounter } from './useCounter.js';

it('stops at the limit', () => {
  const { count, add } = useCounter(0, 2);
  add();
  add();
  add();
  expect(count.value).toBe(2);
});
```

If a composable uses `onMounted` or `inject`, it needs a component. Mount a tiny one in the test that only calls it.

### A component

```javascript
import { mount } from '@vue/test-utils';
import TaskRow from './TaskRow.vue';

it('reports the id when the user removes a task', async () => {
  const wrapper = mount(TaskRow, {
    props: { task: { id: 7, title: 'Buy paint', isDone: false } },
  });

  expect(wrapper.text()).toContain('Buy paint');

  await wrapper.get('button').trigger('click');
  expect(wrapper.emitted('remove')).toEqual([[7]]);
});
```

- `mount` creates the component with its children and returns a **wrapper**.
- `get` finds an element by a CSS selector and fails if there is none. `find` returns an empty wrapper, which is useful with `exists()`.
- `trigger` returns a promise. **Await it**, because Vue updates the page a little later. The same holds for `setValue` on fields and `setProps`.
- `emitted('remove')` is a list with one entry for each event, and each entry is the list of its arguments. That is why there are two brackets.

Test what a user or a parent can see: text, elements, events. `wrapper.vm.isOpen` works, but a test on inner names breaks at every rename. Many teams use Testing Library for Vue, which finds elements by role and label and has no access to the inside.

### What components need around them

```javascript
import { createTestingPinia } from '@pinia/testing';
import { vi } from 'vitest';

const wrapper = mount(CartBadge, {
  global: {
    plugins: [
      createTestingPinia({
        createSpy: vi.fn,
        initialState: { cart: { lines: [{ id: 1, price: 5, count: 2 }] } },
      }),
    ],
    provide: { [themeKey]: { theme: ref('light') } },
    stubs: { PriceChart: true },
  },
  slots: { default: 'Checkout' },
});
```

`createTestingPinia` gives a store with your state and replaces the actions by empty functions that record their calls. So you can check `expect(cart.clear).toHaveBeenCalled()`. A **stub** replaces a child that is slow or cannot run here, such as a chart. `shallowMount` replaces all children. Use it rarely, because the test then no longer sees whether the parts fit.

### Requests

```javascript
import { flushPromises, mount } from '@vue/test-utils';
import { listOrders } from '@/api/orders';

vi.mock('@/api/orders');

it('shows an error and loads again', async () => {
  listOrders.mockRejectedValueOnce(new Error('offline'));
  listOrders.mockResolvedValueOnce([{ id: 1, title: 'Lamp' }]);
  const wrapper = mount(OrderList, { props: { customerId: '7' } });

  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain('Could not load');

  await wrapper.get('button').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('Lamp');
});
```

`flushPromises` waits until all promises that are ready have been handled. The test replaces your API layer, not `fetch`, so it does not depend on addresses. A tool that answers at the network level is even closer to reality.

### Router and time

For components with links, use a real router with `createMemoryHistory()` and call `await router.push('/orders')` and `await router.isReady()` before mounting. Pass it in `plugins`. For timers, call `vi.useFakeTimers()`, then `vi.advanceTimersByTime(300)`, and go back with `vi.useRealTimers()` after the test.

### What to test

| Level | How many | What |
|---|---|---|
| functions, composables, stores | many | rules, limits, errors |
| components | some | what the user sees and does |
| end-to-end | few | sign in, buy, pay |

Each bug that you repair gets a test that failed before. **Snapshot tests** store the whole HTML and fail at every change. People then accept the new version without reading. Prefer a few exact checks.

### Exercise

Write a test for `QuantityPicker` from the lesson on props: with `amount` 9 and `max` 10, a click on "More" emits 10. With `amount` 10, a click emits nothing.

### Solution

```javascript
it.each([
  [9, [[10]]],
  [10, undefined],
])('from %i emits %j', async (amount, expected) => {
  const wrapper = mount(QuantityPicker, { props: { amount, max: 10 } });
  await wrapper.get('[aria-label="More"]').trigger('click');
  expect(wrapper.emitted('change')).toEqual(expected);
});
```

`emitted` returns `undefined` when the event never happened. Finding the button by its label also checks that it has one.

### Key points

- Test rules as plain functions, and components through what is visible.
- Await `trigger`, `setValue` and `flushPromises` before you check the page.
- `emitted()` gives a list of events, each with its list of arguments.
- Pass plugins, provided values and stubs in `global`.
- Replace the outside world, not your own logic.

### Questions

Question: A test clicks a button, but the text is still old when you check it. What is missing?
Answer: The await. Vue updates the page in a microtask after the change, and trigger returns a promise for that. With requests, flushPromises is needed as well.

Question: What is the difference between mount and shallowMount?
Answer: mount renders the component with all its children. shallowMount replaces the children by stubs. mount finds errors between the parts, so I prefer it and stub only single children that are slow or impossible in the test.

Question: How do you test a component that uses a Pinia store?
Answer: Pass createTestingPinia as a plugin with a start state. Actions are recorded and not run, so I can check that they were called. The store itself has its own tests with a real Pinia.

Question: Why are large snapshot tests a problem?
Answer: They fail at every harmless change, so people update them without looking. They do not say what matters. A few direct checks of text, roles and events are clearer.

## Errors, security and accessibility
Three things decide whether an app is ready for real users: it survives errors, it cannot be used to attack people, and everybody can use it.

### Errors

An error in an event handler or a hook does not remove the page, but the user sees nothing and nobody hears of it. Set a handler for the whole app and send errors to your logging service:

```javascript
app.config.errorHandler = (err, instance, info) => {
  reportError({ message: err.message, stack: err.stack, info });
};
window.addEventListener('unhandledrejection', (event) => {
  reportError({ message: String(event.reason) });
});
```

`info` says where it happened, for example in a watcher. Errors in a plain `setTimeout` callback do not pass through Vue.

For parts that may fail alone, such as a chart, write a **boundary**:

```vue
<script setup>
import { onErrorCaptured, ref } from 'vue';

const failed = ref(false);
onErrorCaptured((err) => {
  failed.value = true;
  reportError({ message: err.message });
  return false;
});
</script>

<template>
  <p v-if="failed" role="alert">This part could not be shown.</p>
  <slot v-else />
</template>
```

`return false` stops the error from going further up. Expected problems, such as a failed request, do not belong here. Handle them where they happen, with a useful text.

### Security

**Scripts from strangers (XSS).** `{{ }}` and `:title` are safe, because Vue escapes text. The holes are the ones you open:

- `v-html` with text from users. Show it as text, or clean it with a well-kept library such as DOMPurify.
- `:href="user.website"`. An address can start with `javascript:`. Check it, best on the server when it is saved.
- Templates made from user text at run time. This is running foreign code.

```javascript
function safeUrl(text) {
  try {
    const url = new URL(text, 'https://example.com');
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? url.href : '#';
  } catch {
    return '#';
  }
}

console.log(safeUrl('https://example.com/me'));
console.log(safeUrl('javascript:alert(1)'));
console.log(safeUrl('/profile'));
```

Output:
```text
https://example.com/me
#
https://example.com/profile
```

**Secrets.** Everything in the bundle can be read. Vite copies variables whose names start with `VITE_` into the code, so they are public. A secret key belongs on the server.

**Tokens.** Any script on the page can read `localStorage`. A cookie with `HttpOnly` cannot be read by scripts, but then the server needs protection against requests from foreign pages (CSRF).

**Rights.** A hidden button and a router guard protect nothing. The server checks every request. A Content Security Policy header is a good second wall.

### Accessibility

Some people use only the keyboard, some hear the page through a screen reader, some need strong contrast. Most of the work is correct HTML.

- `<button>` for actions, `<RouterLink>` for navigation. A `<div @click>` cannot be reached with the keyboard.
- Every field has a label. Connect them with `for` and `id`. `useId()` gives an id that is unique, also when the component is used twice.
- Do not show errors by color alone, and connect the text with `aria-describedby`.
- After a change of page, set the title and move the focus to the heading, since a router does not load a page that would be announced.
- Messages that appear by themselves go into a region that is always on the page: `<p aria-live="polite">{{ message }}</p>`.

```vue
<script setup>
import { useId } from 'vue';

const text = defineModel({ type: String, default: '' });
const { label, error = '' } = defineProps({ label: String, error: String });
const id = useId();
</script>

<template>
  <label :for="id">{{ label }}</label>
  <input
    :id="id"
    v-model="text"
    :aria-invalid="Boolean(error)"
    :aria-describedby="`${id}-error`"
  />
  <p :id="`${id}-error`">{{ error }}</p>
</template>
```

Put this into one field component, and every form in the app is right.

A dialog must take the focus, keep it, close with Escape and give the focus back. The native `<dialog>` element does most of this. For menus, tabs and selection lists, use a library of components without a look that handles the keys.

### Checking

Use your app with only the keyboard for five minutes. Run axe and the accessibility rules for ESLint. Tools find only a part, so also try a screen reader on the main ways through the app.

### Exercise

Find the problems.

```html
<span class="link" @click="openHelp">Help</span>
<div v-html="comment.text"></div>
<input v-model="email" placeholder="Email" :class="{ red: emailError }" />
```

### Solution

1. The `span` is not reachable by keyboard and has no role. Use a button, or a link if it leads to a page.
2. `v-html` runs what other users wrote. Use `{{ comment.text }}`.
3. The field has no label. A placeholder disappears while typing.
4. The error is only a color. Add a text, connect it with `aria-describedby`, and set `aria-invalid`.

### Key points

- Set `app.config.errorHandler` and report errors, also rejected promises.
- `onErrorCaptured` makes a boundary for parts that may fail alone.
- `v-html`, addresses from users and templates from users are the ways to XSS.
- Variables with `VITE_` are public.
- Real buttons, labels, focus and live messages make most of accessibility.

### Questions

Question: Does Vue protect against XSS?
Answer: It escapes text in double braces and attribute bindings. It does not protect when you use v-html, bind an address from a user without a check, or compile templates from user text. A Content Security Policy is a useful second protection.

Question: Where do you put the secret key of a payment service in a Vue app?
Answer: Not in the app at all. Everything in the bundle is public, also variables with the prefix VITE_. The key stays on the server, and the app calls your own endpoint.

Question: How do you catch errors of child components?
Answer: With onErrorCaptured in a component above them. It can show a replacement and return false to stop the error. For everything else there is app.config.errorHandler, which reports it.

Question: What does a single-page app have to do for screen readers after a change of route?
Answer: Set a new title and move the focus to the main heading or content. The browser announces a new page only when it loads one, and a router does not do that.

## Project step 1: rules and state of a habit tracker
In two lessons you build a small complete app. Users write down habits, such as "Read 10 pages", mark them as done for each day, and see how many days in a row they managed. Everything survives a reload and works without a server.

### Plan before code

What can the user do? Add a habit, mark or unmark today, delete a habit and take the deletion back, look at another day. What must the app remember, and where?

| Information | Kind | Place |
|---|---|---|
| the habits with their done days | state | store, saved in the browser |
| the last deleted habit | state | store |
| the chosen day | state | the address, `/day/2026-05-04` |
| the text of the new habit | state | the form component |
| days in a row, share of today | calculated | computed |

Only the facts are stored. The days in a row follow from the list of done days.

```text
src/
  main.js
  router.js
  habits/
    days.js            rules about days, no Vue
    days.test.js
    useHabitStore.js
    DayPage.vue
    HabitRow.vue
    AddHabit.vue
```

### Rules without Vue

Store a day as text, such as `2026-05-04`. A `Date` object holds a moment, and the same moment is another day in another time zone. This is a very common source of errors.

```javascript
function addDays(day, count) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

function streak(doneDays, today) {
  const done = new Set(doneDays);
  let day = done.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (done.has(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

console.log(addDays('2026-02-28', 1), addDays('2026-01-01', -1));
console.log(streak(['2026-05-02', '2026-05-03'], '2026-05-04'));
console.log(streak(['2026-05-02', '2026-05-04'], '2026-05-04'));
console.log(streak([], '2026-05-04'));
```

Output:
```text
2026-03-01 2025-12-31
2
1
0
```

- `addDays` calculates in UTC, where every day has 24 hours. In local time, two days per year have 23 or 25 hours in many countries.
- `streak` counts back from today. If today is not done **yet**, it starts at yesterday. Otherwise the number would fall to zero every morning. This is a decision about the product, so write a test that shows it.

The present day must be the user's local day:

```javascript
export function localToday(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const month = pad(now.getMonth() + 1);
  return `${now.getFullYear()}-${month}-${pad(now.getDate())}`;
}
```

`now` is a parameter, so a test can give a fixed time.

### The store

```javascript
import { ref, watch } from 'vue';
import { defineStore } from 'pinia';

const KEY = 'habits-v1';

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export const useHabitStore = defineStore('habits', () => {
  const habits = ref(readSaved());
  const removed = ref(null);

  watch(habits, (all) => localStorage.setItem(KEY, JSON.stringify(all)), {
    deep: true,
  });

  function add(name) {
    habits.value.push({ id: crypto.randomUUID(), name, doneDays: [] });
  }
  function toggle(id, day) {
    const habit = habits.value.find((one) => one.id === id);
    if (!habit) return;
    habit.doneDays = habit.doneDays.includes(day)
      ? habit.doneDays.filter((one) => one !== day)
      : [...habit.doneDays, day];
  }
  function remove(id) {
    const index = habits.value.findIndex((one) => one.id === id);
    if (index === -1) return;
    const [habit] = habits.value.splice(index, 1);
    removed.value = { habit, index };
  }
  function undo() {
    if (!removed.value) return;
    const { habit, index } = removed.value;
    habits.value.splice(index, 0, habit);
    removed.value = null;
  }
  return { habits, removed, add, toggle, remove, undo };
});
```

Look at the decisions:

- `readSaved` never fails. Broken text or a missing entry gives an empty list. `JSON.parse(null)` gives `null`, which the array check covers.
- The key has a version. If the shape of the data changes later, you can read the old key and convert it.
- `remove` stores the place, so `undo` puts the habit back where it was.
- Each action copes with an id that does not exist.
- The watcher is deep, because `push` and changes in a habit must be saved too.

### What can still go wrong

`localStorage` can be full or forbidden, and then `setItem` throws. For a real product, catch this and tell the user that changes are not saved. Two open tabs overwrite each other. The browser event `storage` on `window` tells one tab about changes of the other.

### Exercise

Write `share(habits, day)`: which part of the habits is done on this day, as a whole percentage. With no habits, the answer is 0.

### Solution

```javascript
function share(habits, day) {
  if (habits.length === 0) return 0;
  const done = habits.filter((habit) => habit.doneDays.includes(day));
  return Math.round((done.length / habits.length) * 100);
}

const habits = [
  { doneDays: ['2026-05-04'] },
  { doneDays: ['2026-05-03'] },
  { doneDays: ['2026-05-03', '2026-05-04'] },
];
console.log(share(habits, '2026-05-04'), share([], '2026-05-04'));
```

Output:
```text
67 0
```

Without the first line, an empty list gives `0 / 0`, which is `NaN`, and the page would show "NaN%".

### Key points

- Decide first what is a fact, what is calculated, and where each fact lives.
- Put rules into plain functions with tests.
- Store calendar days as text, not as moments in time.
- Reading stored data must survive broken and old content.

### Questions

Question: Why is the number of days in a row not stored?
Answer: It follows from the list of done days and today's date. Stored, it would have to be corrected at each change and at midnight. Calculated, it is always right.

Question: Why store a day as text and not as a Date?
Answer: A Date is a moment, and the calendar day of a moment depends on the time zone. The text 2026-05-04 means the same day everywhere and can be compared and sorted.

Question: How do you change the format of saved data without losing old entries?
Answer: Put a version into the key or the data. When the new version finds only old data, it converts it once and saves it in the new form. The code that reads must also cope with broken content.

## Project step 2: pages, components and tests
The rules and the store are ready. Now the page needs three components and one route. Because the logic is done, the components stay short.

### The route

```javascript
import { createRouter, createWebHistory } from 'vue-router';
import { localToday } from './habits/days.js';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: () => `/day/${localToday()}` },
    {
      path: '/day/:day(\\d{4}-\\d{2}-\\d{2})',
      name: 'day',
      component: () => import('./habits/DayPage.vue'),
      props: true,
    },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
});
```

The pattern accepts only texts that look like a day. The redirect is a function, so "today" is calculated when it is used and not when the app starts.

### The page

```vue
<script setup>
import { computed } from 'vue';
import { storeToRefs } from 'pinia';
import { addDays, localToday, share } from './days.js';
import { useHabitStore } from './useHabitStore.js';
import AddHabit from './AddHabit.vue';
import HabitRow from './HabitRow.vue';

const { day } = defineProps({ day: { type: String, required: true } });
const store = useHabitStore();
const { habits, removed } = storeToRefs(store);
const percent = computed(() => share(habits.value, day));
const isToday = computed(() => day === localToday());
</script>

<template>
  <h1>{{ isToday ? 'Today' : day }}</h1>
  <nav aria-label="Days">
    <RouterLink :to="{ name: 'day', params: { day: addDays(day, -1) } }">
      Day before
    </RouterLink>
    <RouterLink
      v-if="!isToday"
      :to="{ name: 'day', params: { day: addDays(day, 1) } }"
    >
      Day after
    </RouterLink>
  </nav>

  <p v-if="habits.length === 0">Add your first habit below.</p>
  <template v-else>
    <p>{{ percent }} % done</p>
    <ul>
      <HabitRow
        v-for="habit in habits"
        :key="habit.id"
        :habit="habit"
        :day="day"
        @toggle="store.toggle(habit.id, day)"
        @remove="store.remove(habit.id)"
      />
    </ul>
  </template>

  <p aria-live="polite">
    <template v-if="removed">
      "{{ removed.habit.name }}" was deleted.
      <button type="button" @click="store.undo()">Undo</button>
    </template>
  </p>
  <AddHabit @add="store.add" />
</template>
```

- The page is the only component that knows the store. The row and the form get props and send events, so they are easy to test and to use elsewhere.
- When the user goes to another day, the component stays, and only the prop `day` changes. `percent` and the rows follow by themselves. Nothing must be loaded, so no watcher is needed.
- The region with `aria-live` is always on the page. If the whole `<p>` had the `v-if`, some screen readers would miss the message.
- Undo is better than the question "Are you sure?", which people learn to click away.

### The row

```vue
<script setup>
import { computed } from 'vue';
import { streak } from './days.js';

const { habit, day } = defineProps({
  habit: { type: Object, required: true },
  day: { type: String, required: true },
});
const emit = defineEmits(['toggle', 'remove']);

const isDone = computed(() => habit.doneDays.includes(day));
const days = computed(() => streak(habit.doneDays, day));
</script>

<template>
  <li :class="{ done: isDone }">
    <label>
      <input type="checkbox" :checked="isDone" @change="emit('toggle')" />
      {{ habit.name }}
    </label>
    <span v-if="days > 1">{{ days }} days in a row</span>
    <button
      type="button"
      :aria-label="`Delete ${habit.name}`"
      @click="emit('remove')"
    >
      Delete
    </button>
  </li>
</template>
```

The checkbox uses `:checked` and an event, not `v-model`, because the row must not change the habit. The label of the button names the habit. Ten buttons that all say "Delete" are of no use to someone who hears them.

### The form

```vue
<script setup>
import { ref } from 'vue';

const emit = defineEmits(['add']);
const name = ref('');
const error = ref('');

function submit() {
  const text = name.value.trim();
  error.value = text ? '' : 'Write what you want to do.';
  if (!text) return;
  emit('add', text);
  name.value = '';
}
</script>

<template>
  <form @submit.prevent="submit">
    <label for="habit">New habit</label>
    <input id="habit" v-model="name" aria-describedby="habit-error" />
    <button>Add</button>
    <p id="habit-error">{{ error }}</p>
  </form>
</template>
```

### Tests

The rules have their own tests. For the page, one test goes through the most important way:

```javascript
it('marks a habit and deletes it with undo', async () => {
  localStorage.clear();
  const wrapper = mount(DayPage, {
    props: { day: '2026-05-04' },
    global: { plugins: [createPinia(), router] },
  });
  await wrapper.get('#habit').setValue('Read');
  await wrapper.get('form').trigger('submit');
  await wrapper.get('input[type="checkbox"]').setValue(true);
  expect(wrapper.text()).toContain('100 % done');

  await wrapper.get('[aria-label="Delete Read"]').trigger('click');
  expect(wrapper.find('li').exists()).toBe(false);
  await wrapper.get('[aria-live] button').trigger('click');
  expect(wrapper.get('li').text()).toContain('Read');
});
```

It uses the real store, because the point is that page, row, form and store fit together. A new Pinia for each test keeps the tests apart.

### Ideas to go on

- A chart of the last four weeks, loaded with `defineAsyncComponent`.
- Reminders, export and import of the data as a file.
- A server, so that several devices share the habits. Then you need sign-in, and an answer to the question what happens when two devices change the same day.

### Exercise

Users want to rename a habit. What do you change in the store, the row and the page? Write the store action, and describe the rest in a few sentences.

### Solution

```javascript
function rename(id, name) {
  const text = name.trim();
  const habit = habits.value.find((one) => one.id === id);
  if (habit && text) habit.name = text;
}
```

The row gets an "Edit" button and local state `draft`, which starts with the present name when editing begins. Enter emits `rename` with the draft, and Escape ends the editing without a change. After "Edit", the focus goes into the field with `nextTick`. The page connects the event with `store.rename`. The draft is not in the store, because no other component needs it.

### Key points

- One page component knows the store. The parts below work with props and events.
- A row that must not change its data uses `:checked` with an event, not `v-model`.
- Undo helps users more than a question before each deletion.
- One test through the whole page shows that the parts fit together.

### Questions

Question: Why does only the page component use the store in this project?
Answer: The row and the form then depend only on props and events. They can be tested without a store and used in another place. The page is the one spot that connects data and display.

Question: Why is there no watcher for the day?
Answer: Nothing has to be loaded or done when the day changes. The percentage and the marks are computed from the prop, so they update by themselves. A watcher would only be needed for an action such as a request.

Question: How would you extend the app to several devices?
Answer: A server stores the habits per user, and the store loads and saves through an API layer with loading and error states. Each marked day can be sent as its own small change, so two devices that mark different days do not overwrite each other. For real conflicts, the later change can win, which is acceptable for this kind of data.
