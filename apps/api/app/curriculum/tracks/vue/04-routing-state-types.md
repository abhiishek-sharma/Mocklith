---
title: Routing, shared state and types
level: intermediate
---

## Vue Router: pages, links and parameters
A Vue app loads one HTML page and changes its content with JavaScript. But users expect real addresses: they save a link, press "Back" and open a second tab. **Vue Router**, the official router, connects the address with a component.

```javascript
// router.js
import { createRouter, createWebHistory } from 'vue-router';
import HomePage from './pages/HomePage.vue';
import OrderList from './pages/OrderList.vue';
import OrderPage from './pages/OrderPage.vue';
import NotFound from './pages/NotFound.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: HomePage },
    { path: '/orders', name: 'orders', component: OrderList },
    { path: '/orders/:id', name: 'order', component: OrderPage, props: true },
    { path: '/start', redirect: { name: 'home' } },
    { path: '/:rest(.*)*', component: NotFound },
  ],
});
```

In `main.js`, write `createApp(App).use(router).mount('#app')`. The root component shows where pages appear:

```html
<nav>
  <RouterLink to="/">Home</RouterLink>
  <RouterLink :to="{ name: 'orders' }">Orders</RouterLink>
</nav>
<main><RouterView /></main>
```

- `<RouterView />` shows the component of the present route.
- `<RouterLink>` becomes a normal `<a>` but changes the page without loading it anew. It gets the class `router-link-active` when the route fits, and `router-link-exact-active` when it is exactly this one.
- `:id` is a **parameter** and matches one part of the path. `:id(\\d+)` accepts only digits.
- The last route matches everything that no other route matches. In Vue Router, the order of the list hardly matters, because more exact paths win.

With names, you can change a path in one place: `{ name: 'order', params: { id: 7 }, query: { tab: 'items' } }`.

### Reading the route

There are two ways. With `props: true`, parameters arrive as props. The component then does not know the router and is easy to test. Otherwise, use `useRoute()`:

```javascript
const route = useRoute();
const page = computed(() => Number(route.query.page ?? 1));
```

`route.params`, `route.query`, `route.hash` and `route.meta` are the usual parts. Everything from the address is text. A key that appears twice in the query gives an array.

### The same component stays

If the user goes from `/orders/7` to `/orders/8`, the component is the same, so Vue keeps the instance. The script does not run again, and `onMounted` neither. Code that loads the data once keeps showing order 7. This is the most frequent router bug. There are two repairs:

```javascript
const { id } = defineProps({ id: String });
watch(() => id, load, { immediate: true });
```

Or force a new instance with `<RouterView :key="$route.path" />`. This is simple, but everything is built again, also what did not change.

### Going somewhere by code

```javascript
const router = useRouter();

async function save() {
  const order = await createOrder(form.value);
  await router.push({ name: 'order', params: { id: order.id } });
}
```

`push` adds an entry to the history. `replace` does not, which is right after a login, so that "Back" does not lead to the form again. `router.back()` goes one step back.

`route` is where you are, and `router` is the tool that moves you. Mixing them up is common.

### Nested routes

```javascript
{
  path: '/account',
  component: AccountFrame,
  children: [
    { path: '', component: ProfileTab },
    { path: 'invoices', component: InvoiceTab },
  ],
}
```

`AccountFrame` has its own `<RouterView />`. The path of a child has no slash at the start, or it would begin at the root. When the tab changes, the frame stays.

### State in the address

Search text, filters, tab and page number belong in the query. Then links, reload and "Back" work.

```javascript
const search = computed({
  get: () => route.query.q ?? '',
  set: (q) => router.replace({ query: { ...route.query, q: q || undefined } }),
});
```

With `v-model="search"`, the field and the address are always equal. An `undefined` value removes the key.

### The server

`createWebHistory` makes normal addresses. A user who opens `/orders/7` directly asks the web server for this path, so it must answer with `index.html` for all paths that are not files. `createWebHashHistory` avoids this with `/#/orders/7`, but these addresses look worse and suit search engines less.

### Scrolling

```javascript
scrollBehavior(to, from, saved) {
  return saved ?? (to.hash ? { el: to.hash } : { top: 0 });
}
```

This function in `createRouter` goes to the top on a new page and to the old position after "Back".

### Exercise

A help area: `/help` shows a list, `/help/payment` an article with its name in the address. Both stand in `HelpFrame`. Write the routes with names, and a link to the article "payment".

### Solution

```javascript
const helpRoutes = {
  path: '/help',
  component: HelpFrame,
  children: [
    { path: '', name: 'help', component: HelpList },
    {
      path: ':article',
      name: 'help-article',
      component: HelpArticle,
      props: true,
    },
  ],
};
```

```html
<RouterLink :to="{ name: 'help-article', params: { article: 'payment' } }">
  Payment
</RouterLink>
```

The name stands on the empty child, not on the frame, because this child is what `/help` shows.

### Key points

- `<RouterView>` shows the page, and `<RouterLink>` moves without a page load.
- `props: true` passes parameters as props.
- The component is reused when only a parameter changes, so watch the parameter.
- `useRoute` tells where you are, and `useRouter` moves.
- The server must return `index.html` for unknown paths.

### Questions

Question: The user goes from user 1 to user 2, and the page still shows user 1. Why?
Answer: Both addresses use the same route, so Vue reuses the component and its setup does not run again. Watch the id with immediate loading, or give the RouterView a key with the path.

Question: What is the difference between useRoute and useRouter?
Answer: useRoute returns the present route with params, query and meta, which is reactive. useRouter returns the router object with methods such as push, replace and back.

Question: Why does a reload on `/orders` give a 404 on the server?
Answer: The path exists only in the JavaScript router. The server must return index.html for paths without a file, and then the router shows the right page.

Question: When do you use replace instead of push?
Answer: When the present entry should not stay in the history, for example after a login or when a filter changes at each letter. Otherwise "Back" would lead to the form or through every step of typing.

## Navigation guards and lazy routes
Two needs come with a growing app. Some pages need a signed-in user, and nobody should download the code of the admin area to see the start page.

### Pages that load later

```javascript
{
  path: '/reports',
  component: () => import('./pages/ReportPage.vue'),
  meta: { needsLogin: true },
}
```

Instead of the component, you give a function that imports it. The build makes a separate file, and the browser loads it at the first visit. Make every page lazy except the start page. The code of the page must not be imported normally anywhere else, or it lands in the first download again.

Give the function itself to the route. Do not use `defineAsyncComponent` here, because the router handles the loading.

### Guards

A guard is a function that the router calls before it changes the page.

```javascript
router.beforeEach(async (to, from) => {
  const user = useUserStore();
  await user.ready;
  if (to.meta.needsLogin && !user.isSignedIn) {
    return { name: 'login', query: { from: to.fullPath } };
  }
});
```

| Return value | Effect |
|---|---|
| nothing or `true` | go on |
| `false` | stay on the present page |
| an address | go there instead |
| throws an error | stop, and call `router.onError` |

In older code you find a third parameter `next` that had to be called exactly once: `next()`, `next(false)` or `next('/login')`. Forgetting it stopped the navigation, and calling it twice gave strange bugs. Return values are the present way.

`meta` holds your own data for a route. `to.meta` contains the values of all levels, the child after the parent, so you can mark a parent once and all its children are protected.

Be careful with circles. If the guard also protects the login page, the user is sent from login to login. The router notices endless redirects and stops with an error.

> A guard is not security. It runs in the browser, and the API can be called without your app. The server must check each request.

### Where guards can stand

1. `router.beforeEach` for every navigation.
2. `beforeEnter` on one route, a function or a list. It does not run when only the parameters change.
3. In a component: `onBeforeRouteLeave` and `onBeforeRouteUpdate`.
4. `router.beforeResolve`, right before the end, when all lazy components are loaded.
5. `router.afterEach`, after the change. It cannot stop anything. It is good for titles and page statistics.

The order in a navigation: leave guards of the old page, `beforeEach`, `onBeforeRouteUpdate` of reused components, `beforeEnter`, loading of lazy components, `beforeResolve`, then the change and `afterEach`.

### Unsaved changes

```javascript
import { onBeforeRouteLeave } from 'vue-router';

onBeforeRouteLeave(() => {
  if (!isChanged.value) return true;
  return window.confirm('Leave without saving?');
});
```

This covers only moves inside the app. For closing the tab, listen to `beforeunload` on `window`, and only while there are unsaved changes.

### After each change of page

```javascript
router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title} | Shop` : 'Shop';
});
```

For people who use a screen reader, also move the focus to the main heading, because nothing else tells them that the page is new.

### Loading data before or after

You can load data in a guard and show the page when it is there, or show the page at once with a loading state. The second is usually better: the user sees at once that the click worked, and an error belongs to a part of the page and does not block the move. If you load in a guard, show a progress bar, started in `beforeEach` and stopped in `afterEach`.

### Failed downloads after a release

After a new release, the file names of the lazy pages are different, and the old files may be gone. A user with an open tab clicks and gets an error. Handle it once:

```javascript
router.onError((err, to) => {
  if (/import/i.test(err.message)) {
    window.location.assign(to.fullPath);
  }
});
```

Browsers word this error differently, but all mention the import. The full page load fetches the new version. Keep old files on the server for some days as well, and make sure that this cannot repeat forever if the file is really missing.

### Exercise

Routes have `meta.role`, for example `'admin'`. Write a guard: guests go to the login and come back later. Signed-in users without the role go to the route `forbidden`. Routes without a role are open. Write the decision as a plain function and test it.

### Solution

```javascript
function decide(to, user) {
  const role = to.meta.role;
  if (!role) return true;
  if (!user) return { name: 'login', query: { from: to.fullPath } };
  return user.roles.includes(role) ? true : { name: 'forbidden' };
}

const admin = { fullPath: '/admin', meta: { role: 'admin' } };
const help = { fullPath: '/help', meta: {} };
console.log(decide(help, null));
console.log(decide(admin, null));
console.log(decide(admin, { roles: ['editor'] }));
console.log(decide(admin, { roles: ['admin'] }));
```

Output:
```text
true
{ name: 'login', query: { from: '/admin' } }
{ name: 'forbidden' }
true
```

The guard is then one line: `router.beforeEach((to) => decide(to, useUserStore().user))`. After the login, check that `from` is a path inside your app, starting with one slash, before you go there. Otherwise a prepared link could send users to a foreign page.

### Key points

- Give a function with `import()` as the component to load a page when it is needed.
- A guard returns nothing or true, false, or another address.
- `meta` marks routes, and children take over the marks of their parents.
- Guards guide honest users. The server protects the data.
- `afterEach` is the place for the title and the focus.

### Questions

Question: How do you protect a group of routes with Vue Router?
Answer: Put a mark in the meta field of their parent route and check it in a global beforeEach guard. If the user is not signed in, the guard returns the login route with the wanted address in the query. The API must check the rights as well.

Question: What is the difference between beforeEach, beforeEnter and onBeforeRouteUpdate?
Answer: beforeEach runs for every navigation. beforeEnter belongs to one route and runs when it is entered from another route. onBeforeRouteUpdate runs in a component that stays while its parameters change.

Question: How do lazy routes make an app faster?
Answer: Each page becomes its own file, loaded at the first visit. The first download contains only the frame and the first page, so it is smaller and starts earlier.

Question: Users report errors when they click a link shortly after a release. What is a likely reason?
Answer: Their tab runs the old version and asks for page files that were deleted by the release. Handle the error with a full page load, and keep the old files for some time.

## Shared state with Pinia
Most state belongs to one component. Some does not: the signed-in user, the cart, settings. Many distant components read it, and several change it. **Pinia** is the official store library for this.

```javascript
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

export const useCartStore = defineStore('cart', () => {
  const lines = ref([]);
  const total = computed(() =>
    lines.value.reduce((sum, line) => sum + line.price * line.count, 0),
  );

  function add(product) {
    const line = lines.value.find((entry) => entry.id === product.id);
    if (line) line.count += 1;
    else lines.value.push({ ...product, count: 1 });
  }

  return { lines, total, add };
});
```

This is a **setup store**. It is written like a component script: refs are the **state**, computed values are the **getters**, functions are the **actions**. `'cart'` is a unique id. All state must be returned, or the developer tools and server rendering miss it.

In `main.js`, add `app.use(createPinia())` before you use a store. In a component:

```vue
<script setup>
import { storeToRefs } from 'pinia';
import { useCartStore } from '@/stores/cart';

const cart = useCartStore();
const { lines, total } = storeToRefs(cart);
const { add } = cart;
</script>
```

`useCartStore()` creates the store at the first call and returns the same one afterwards. The store is a reactive object, so plain destructuring of state would give dead copies. `storeToRefs` turns state and getters into refs. Actions can be taken directly.

### The other form

The option store looks like the Options API. Both can be mixed in one app.

```javascript
export const useCartStore = defineStore('cart', {
  state: () => ({ lines: [] }),
  getters: {
    count: (state) => state.lines.length,
  },
  actions: {
    clear() {
      this.lines = [];
    },
  },
});
```

It has a ready method `$reset()` that puts back the first state. In a setup store, you write such a function yourself.

### Actions

Actions may be async. Put the whole step there: the request, the error, the change of the state.

```javascript
async function signIn(name, password) {
  problem.value = '';
  try {
    user.value = await api.signIn(name, password);
  } catch {
    problem.value = 'Name or password is wrong.';
  }
}
```

Components can also change state directly, `cart.lines = []`, and the tools show it. Still, many teams change state only in actions, because then all rules stand in one place and are easy to test. For several fields at once, there is `cart.$patch({ ... })`.

One store may use another: call `useUserStore()` inside an action. Two stores that read each other while they are being created run in a circle, so move such reads into actions.

### Stores outside components

`useCartStore()` needs an active Pinia. At the top of `router.js`, the app may not have called `app.use(pinia)` yet, and you get the error "getActivePinia was called with no active Pinia". Call the store **inside** the guard function, which runs later.

### Saving a store

```javascript
const cart = useCartStore();
cart.$subscribe((_change, state) => {
  localStorage.setItem('cart', JSON.stringify(state.lines));
});
```

`$subscribe` runs after each change. Read the stored value when the store is created. Do not store tokens or personal data this way without thinking, since every script on the page can read it. Plugins can add such behavior to all stores: a function given to `pinia.use(...)` gets each store.

### What does not belong in a store

| State | Better place |
|---|---|
| is a menu open | the component |
| filter, tab, page number | the address |
| form entries | the form component |
| lists from the server | a query library or a loading composable |
| the user, the cart, settings | a store |

Server data is a copy that gets old. A store does not help with loading, refreshing and removing it.

### Pinia, Vuex or a composable

**Vuex** is the older library. It has separate **mutations**, the only place where state may change, and modules with text names. Pinia has no mutations, works well with TypeScript, and consists of many small stores. New projects use Pinia, and Vuex gets no new features.

For a small app, a composable with a ref outside the function is enough. Pinia adds developer tools with a history, safe server rendering, plugins and help for tests.

### Exercise

Write a setup store `useFavoritesStore` that holds a list of product ids. It offers `toggle(id)`, `has(id)` and `count`. Explain why it stores ids and not products.

### Solution

```javascript
export const useFavoritesStore = defineStore('favorites', () => {
  const ids = ref([]);
  const count = computed(() => ids.value.length);
  const has = (id) => ids.value.includes(id);

  function toggle(id) {
    ids.value = has(id)
      ? ids.value.filter((one) => one !== id)
      : [...ids.value, id];
  }
  return { ids, count, has, toggle };
});
```

`has` is a function, because it needs an argument. Called in a template, it reads `ids`, so the page updates. A stored product would be a copy whose price or name gets old. The id always points to the present data.

### Key points

- A Pinia store has state, getters and actions, written as refs, computed values and functions.
- Use `storeToRefs` to destructure state and getters.
- Put rules and requests into actions.
- Call stores inside functions when the code stands outside of components.
- Only state that distant parts share belongs in a store.

### Questions

Question: You destructure `const { total } = useCartStore()` and it never updates. Why?
Answer: The store is a reactive object, so destructuring copies the present value. Use storeToRefs for state and getters, or read `cart.total`. Actions can be destructured.

Question: How does Pinia differ from Vuex?
Answer: Pinia has no mutations, so actions change the state directly. It consists of separate small stores instead of one with nested modules, has good TypeScript support and needs less code. It is the recommended store today.

Question: What do you put into a store and what not?
Answer: State that distant components read and change, such as the user or the cart. Local state stays in the component, filters go to the address, and server lists go to a query library, because they are a cache with other needs.

Question: Why can calling a store at the top of the router file fail?
Answer: The module runs before the app has installed Pinia, so there is no active instance. Call it inside the guard. On a server, it could also connect to the wrong request.

## Loading server data
Nearly every page shows data from a server. The code looks short: call `fetch`, put the result in a ref. A page for real users needs more. This lesson goes through what a request can do wrong and shows a structure that handles it.

### Five states

1. **Waiting:** nothing asked yet, for example an empty search.
2. **Loading** for the first time.
3. **Data** is there. It may be an empty list, which needs its own text.
4. **Error**, with a way to try again.
5. **Refreshing:** old data is visible while new data loads.

Separate refs such as `isLoading`, `error` and `data` can contradict each other. One ref with the state is safer.

```vue
<script setup>
import { ref, watch } from 'vue';
import { listOrders } from '@/api/orders';

const { customerId } = defineProps({ customerId: String });
const state = ref({ kind: 'loading' });

async function load(signal) {
  state.value = { kind: 'loading' };
  try {
    const orders = await listOrders(customerId, { signal });
    state.value = { kind: 'ready', orders };
  } catch (err) {
    if (err.name !== 'AbortError') state.value = { kind: 'failed' };
  }
}

watch(
  () => customerId,
  (_id, _old, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    load(controller.signal);
  },
  { immediate: true },
);
</script>

<template>
  <p v-if="state.kind === 'loading'">Loading...</p>
  <p v-else-if="state.kind === 'failed'" role="alert">
    Could not load the orders.
    <button type="button" @click="load()">Try again</button>
  </p>
  <p v-else-if="state.orders.length === 0">No orders yet.</p>
  <ul v-else>
    <li v-for="order in state.orders" :key="order.id">{{ order.title }}</li>
  </ul>
</template>
```

### A small layer for the API

Do not write `fetch` in components. Put it into one function that knows the rules, and small functions for each address.

```javascript
export class ApiError extends Error {
  constructor(status, body) {
    super(`Request failed with ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

export async function request(path, { body, ...options } = {}) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const listOrders = (customerId, options) =>
  request(`/customers/${encodeURIComponent(customerId)}/orders`, options);
```

- `fetch` fails only when no answer arrives. A 404 or 500 is a normal answer, so check `ok`.
- An empty body, as after a delete, would make `res.json()` fail.
- `encodeURIComponent` protects the address against special characters in the id.
- Tokens, the language and the reaction to 401 also belong here, once for all.

### Changing data

A write belongs in an event handler, never in a watcher. After it, the list is old. You can load it again, put the server's answer into it, or change the list first and repair it if the request fails. The last is an **optimistic update**:

```javascript
async function toggle(task) {
  const before = task.isDone;
  task.isDone = !before;
  try {
    await saveTask(task);
  } catch {
    task.isDone = before;
    message.value = 'Not saved. Please try again.';
  }
}
```

It feels fast. Use it where success is nearly certain and a wrong display for a second does no harm. Not for a payment.

### Query libraries

When many pages show server data, new wishes come: two components need the same list but only one request should go out, data should be fresh when the user returns to the tab, a change should refresh three lists. A **query library** solves this. In Vue, TanStack Query and Pinia Colada are common.

```javascript
const { data, error, isPending } = useQuery({
  queryKey: computed(() => ['orders', props.customerId]),
  queryFn: ({ signal }) => listOrders(props.customerId, { signal }),
});
```

The key names the data. Components with the same key share one request and one copy. When the customer changes, the key changes, and another entry of the cache is used. After a write, you mark keys as old, and the library loads them again. Everything that the function uses must be in the key, or the page shows data of another customer.

### Many pages of data

For page numbers, keep the number in the address and the old rows on the screen while the next ones load. For endless scrolling, ask the server with a **cursor**, the id of the last item, and not with a number of rows to skip. Otherwise, a new item at the top shifts everything, and one appears twice.

### Exercise

This component has four faults. Name them.

```javascript
const orders = ref([]);
onMounted(async () => {
  const res = await fetch('/api/orders?name=' + props.name);
  orders.value = await res.json();
});
```

### Solution

1. When `props.name` changes, nothing is loaded again. Use a watcher with `immediate`.
2. An error answer is not noticed, because `res.ok` is not checked. Then `orders` may hold an error object, and `v-for` shows nonsense.
3. The user sees neither loading nor an error, only an empty page.
4. The name is not encoded, so "A&B" breaks the address.

Once the watcher exists, there is a fifth: an old answer can overwrite a new one, so the request needs a cleanup.

### Key points

- Plan for loading, empty, error and refreshing, not only for success.
- One ref with a `kind` cannot contradict itself.
- Keep requests in an API layer that checks `ok` and encodes values.
- Send writes from event handlers, then refresh or repair the data.
- Query libraries share, refresh and remove server data by key.

### Questions

Question: Does fetch throw an error for status 500?
Answer: No. It fails only when no answer arrives, for example without a network, or when it is aborted. You must check `res.ok` yourself and handle the error status.

Question: Why use a query library and not a Pinia store for lists from the server?
Answer: Server data is a cache. It needs one request for several users, refreshing, an age, and removal. The library does this by key. With a store, you would write all of it by hand.

Question: What is an optimistic update and what is its risk?
Answer: The page shows the result before the server has confirmed it, and goes back if the request fails. It feels fast, but the user may see something that did not happen. So it fits small, safe actions and not payments.

Question: How do you load data again when a prop changes?
Answer: Watch the prop through a function with immediate set, start the request there and cancel the old one in the cleanup. With a query library, put the prop into the key.

## TypeScript in Vue components
With TypeScript, the editor knows which props a component takes and which event sends what. A renamed field shows its errors at once, in templates too. Vue itself is written in TypeScript and supports it well. This lesson expects that you know basic types.

### Props and events

```vue
<script setup lang="ts">
interface Task {
  id: number;
  title: string;
  isDone: boolean;
}

const { task, size = 'normal' } = defineProps<{
  task: Task;
  size?: 'small' | 'normal';
}>();

const emit = defineEmits<{
  toggle: [id: number];
  rename: [id: number, title: string];
}>();
</script>

<template>
  <li :class="size">
    <button type="button" @click="emit('toggle', task.id)">
      {{ task.title }}
    </button>
  </li>
</template>
```

`lang="ts"` turns TypeScript on. The type between the angle brackets replaces the object with `type` and `required`. A question mark makes a prop optional. `<TaskRow :task="42" />` is now an error in the editor. For events, each name has a list of its arguments.

The compiler also creates simple checks for the running program from these types. Interfaces from other files can be used too.

In code from before version 3.5, defaults are written with a helper: `withDefaults(defineProps<Props>(), { size: 'normal' })`.

### Refs and computed values

```typescript
const count = ref(0); // Ref<number>
const user = ref<User | null>(null);
const tasks = ref<Task[]>([]);
const open = computed(() => tasks.value.filter((t) => !t.isDone));
```

Mostly the type is found from the start value. Give it yourself for empty lists and for values that come later. Without it, `ref([])` cannot know its items, and `ref(null)` could only ever hold `null`.

`user.value.name` is then an error, because the user can be missing. Handle it: `user.value?.name`, or `v-if="user"` in the template, after which the type is known to be present.

### Elements, slots, models, inject

| Need | Code |
|---|---|
| an element | `useTemplateRef<HTMLInputElement>('field')` |
| a component instance | `useTemplateRef<InstanceType<typeof SearchBox>>('box')` |
| a model | `defineModel<string>({ required: true })` |
| slot arguments | `defineSlots<{ row(props: { item: Task }): any }>()` |
| an injection key | `const key: InjectionKey<Theme> = Symbol('theme')` |
| an event in a handler | `(event.target as HTMLInputElement).value` |

With a typed `InjectionKey`, `provide` checks the value, and `inject(key)` returns the right type or `undefined`.

### Generic components

A list component does not know its items, but it should pass their type on to the slot.

```vue
<script setup lang="ts" generic="T extends { id: number }">
defineProps<{ items: T[] }>();
defineSlots<{ default(props: { item: T }): any }>();
</script>

<template>
  <ul>
    <li v-for="item in items" :key="item.id"><slot :item="item" /></li>
  </ul>
</template>
```

If the parent passes orders, `item` in the slot is an order, with all its fields known.

### States that exclude each other

The state object from the last lesson becomes much safer with a **union** type.

```typescript
type State =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; orders: string[] };

function describe(state: State): string {
  switch (state.kind) {
    case 'loading':
      return 'Loading';
    case 'failed':
      return `Error: ${state.message}`;
    case 'ready':
      return `${state.orders.length} orders`;
  }
}

const states: State[] = [
  { kind: 'loading' },
  { kind: 'ready', orders: ['Lamp', 'Desk'] },
  { kind: 'failed', message: 'offline' },
];
console.log(states.map(describe).join('\n'));
```

Output:
```text
Loading
2 orders
Error: offline
```

`state.orders` can be used only where `kind` is `'ready'`, in the script and in the template after `v-if="state.kind === 'ready'"`. If someone adds a fourth state, the function no longer returns in every case, and the compiler reports it.

### Checking

Vite only removes the types. It does not check them, so a wrong type does not stop `npm run dev`. The tool `vue-tsc` checks `.vue` files. Run `vue-tsc --noEmit` in your build and before each merge. Projects made with `create-vue` have the script `type-check`.

Types describe what you expect. They do not check what arrives. `const data: Order[] = await res.json()` believes everything. For data from outside, use a schema library that checks at run time and gives you the type as well.

### Types for route and store

Pinia stores need no extra types, because the functions carry them. Parameters of routes are `string | string[]`, so convert and check them. With `props: true` and a typed prop, remember that the value is still a text.

### Exercise

Type a component `UserSelect`: props `users` (id and name) and an optional `label`, a model with the id of the chosen user or `null`, and an event `create` with the typed name.

### Solution

```vue
<script setup lang="ts">
interface UserOption {
  id: number;
  name: string;
}

const { users, label = 'User' } = defineProps<{
  users: UserOption[];
  label?: string;
}>();
const chosen = defineModel<number | null>({ required: true });
const emit = defineEmits<{ create: [name: string] }>();
</script>
```

The model says that "nobody chosen" is a real case. The parent must then use a `ref<number | null>(null)`, and the compiler reminds it to handle `null`.

### Key points

- `defineProps<...>()` and `defineEmits<...>()` take their types in angle brackets.
- Give a type to empty lists and to values that are `null` at first.
- Union types with a `kind` make impossible states impossible.
- `vue-tsc` checks the types. Vite only removes them.
- Types do not check data that arrives from a server.

### Questions

Question: How do you type props with script setup?
Answer: With a type argument, `defineProps<{ title: string; size?: number }>()`. The compiler creates the runtime declaration from it. Defaults come from destructuring in Vue 3.5 or later, or from withDefaults in older code.

Question: Your project has type errors, but the dev server runs without a message. Why?
Answer: Vite removes types without checking them, to be fast. The check is a separate step with vue-tsc, which should run in the editor and in the automatic checks before a merge.

Question: What is a generic component good for?
Answer: For lists, tables and selects that work with any item type. The attribute generic on the script tag declares the type, so the slot arguments and events of the component have the type of the items that the parent passed.

Question: Is data safe when you write `const order: Order = await res.json()`?
Answer: No. The type is only a claim and is gone at run time. If the server sends something else, the error appears later. Check the data with a schema at the border of the app.
