---
title: Interview preparation
level: advanced
---

## The Options API and tricky questions
Most companies have Vue code that is older than your course. An interviewer wants to know two things: can you write in the present way, and can you find your way in the old one? This lesson gives you a translation table and then the small questions that decide many interviews.

### Reading the Options API

```javascript
export default {
  props: { userId: { type: Number, required: true } },
  emits: ['saved'],
  data() {
    return { user: null, draft: '' };
  },
  computed: {
    isChanged() {
      return this.user !== null && this.draft !== this.user.name;
    },
  },
  watch: {
    userId: { handler: 'load', immediate: true },
  },
  methods: {
    async load() {
      this.user = await fetchUser(this.userId);
      this.draft = this.user.name;
    },
  },
  mounted() {
    this.$refs.name.focus();
  },
};
```

Everything lies on `this`. `data` is a function, so that each instance gets its own object.

| Options API | Composition API |
|---|---|
| `data()` | `ref`, `reactive` |
| `computed: {}` | `computed()` |
| `methods: {}` | functions |
| `watch: {}` | `watch`, `watchEffect` |
| `created` | the script itself |
| `mounted`, `unmounted` | `onMounted`, `onUnmounted` |
| `this.$emit` | `emit` from `defineEmits` |
| `this.$refs.name` | `useTemplateRef('name')` |
| `mixins` | composables |
| `this.$nextTick` | `nextTick` |

A classic trap: `methods: { load: () => this.user }`. An arrow function has no own `this`, so `this` is not the component. Use the short form `load() {}`.

The Options API is not deprecated. A project can use both. For new code, the Composition API keeps one topic together, shares logic without mixins and works better with TypeScript.

### From Vue 2 to Vue 3

Vue 2 gets no more updates. When you read old code, look for these differences:

- `new Vue({...})` became `createApp`.
- `this.$set` and `this.$delete` are gone, because a proxy sees new properties.
- `v-model` on a component used `value` and `input`. Now it is `modelValue` and `update:modelValue`, and `.sync` is replaced by `v-model:name`.
- Filters such as `{{ price | money }}` are gone. Use functions.
- `destroyed` is now `unmounted`.
- An event bus made from `new Vue()` no longer works, because `$on` was removed.
- `v-if` now wins over `v-for` on one element.
- Several root elements are allowed.

For a large app, there is a special compatibility build that runs old code with warnings, so that you can move step by step.

### What does this print

```javascript
const state = reactive({ count: 0, user: { name: 'Mira' } });
const { count, user } = state;

watch(() => state.count, (now) => console.log('count', now));
watch(() => state.user, () => console.log('user'));

state.count = 1;
state.count = 2;
user.name = 'Bo';
console.log('plain', count);
```

Think it through before you read on.

- `count` is a plain copy, so the last line prints `plain 0`. It runs first, since watchers wait for the queue.
- The first watcher runs **once**, with the last value: `count 2`.
- The second prints nothing. `user` is the nested proxy, so `user.name = 'Bo'` does change the state and the page. But the watcher looks only at `state.user`, which is still the same object. It needs `deep: true` or `() => state.user.name`.

The output is `plain 0`, then `count 2`.

### Short questions with a trap

**Is a `ref` with an object deep?** Yes. `user.value.name = 'x'` updates the page. Only `shallowRef` ignores it. But `watch(user, ...)` on a ref is not deep by default.

**Can two components have the same `ref`?** Yes, if it stands outside, in a module, a store, or is provided.

**Does `v-show` save the work of the first drawing?** No, only `v-if` does.

**When does a computed value run if nobody reads it?** Never.

**Why does the child not notice that I changed the prop object?** It does notice, since objects are reactive in depth. What fails is a watcher without `deep`, or a copy that was made at the start.

**`watch` in a composable called after an `await`: what is the problem?** It may not be connected to a component, so it does not stop with it.

**Can I use `key` on something that is not in a list?** Yes. A changed key makes a new instance, for example a fresh form.

### Vue compared with others

Interviewers ask why Vue and not React or Angular. Do not praise or attack. Compare the facts:

- **React** runs the component function again at each state change. You keep values stable by hand or with its compiler. In Vue, the setup runs once, and dependencies are found by tracking. Vue has templates and official packages for routing and state. In React, you choose them.
- **Angular** is a full framework with dependency injection and fixed structure. Vue is smaller at the start and leaves more decisions to the team.

The team's knowledge, the libraries you need and the people you can hire often matter more than technical details. Say this too.

### Exercise

Translate the component at the start of this lesson to `<script setup>`. Repair the race between two quick changes of `userId`.

### Solution

```vue
<script setup>
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';

const props = defineProps({ userId: { type: Number, required: true } });
defineEmits(['saved']);

const user = ref(null);
const draft = ref('');
const field = useTemplateRef('name');
const isChanged = computed(
  () => user.value !== null && draft.value !== user.value.name,
);

watch(
  () => props.userId,
  async (id, _old, onCleanup) => {
    let isOld = false;
    onCleanup(() => { isOld = true; });
    const loaded = await fetchUser(id);
    if (isOld) return;
    user.value = loaded;
    draft.value = loaded.name;
  },
  { immediate: true },
);
onMounted(() => field.value.focus());
</script>
```

In the old version, a slow answer for the first user could overwrite the second one. The cleanup marks it as old.

### Key points

- Know both columns of the table and be able to translate.
- Vue 2 lacked proxies, so it needed `$set`, and several names have changed since.
- Watchers run once per update with the last value and are not deep for refs and getters.
- Compare frameworks with facts and with the needs of the team.

### Questions

Question: Why is data a function in the Options API?
Answer: Each instance needs its own state. If data were an object, all instances of the component would share it, and a change in one would appear in all.

Question: What are the most important changes from Vue 2 to Vue 3?
Answer: Reactivity with proxies, the Composition API, createApp instead of a global constructor, several root elements, new names for v-model on components, and the removal of filters, event buses and `$set`. Teleport and async components with Suspense were added.

Question: Would you rewrite Options API components in a stable app?
Answer: Not without a reason. Both styles are supported and can live together. I write new components with the Composition API and convert old ones when they need larger changes, or when shared logic should move from a mixin to a composable.

Question: How does Vue's way of updating differ from React's?
Answer: Vue tracks which component reads which value and updates only those. Its setup function runs once. React runs the function of the component and its children again after a state change and compares the result. So Vue code needs fewer manual optimizations.

Question: Why must you not use an arrow function as a method in the Options API?
Answer: Vue binds `this` to the component for normal functions. An arrow function takes `this` from where it was written, which is the module, so `this.user` fails.

## Scenario questions for Vue developers
Longer questions have no single right answer. The interviewer wants to see how you work: ask, name likely causes in order, check, repair, and say what the repair costs. Answer each one aloud before you read on.

### The page does not update

**Question:** "After saving, the console shows the new data, but the page shows the old."

**Answer:** The data arrives, so the connection between data and page is broken. I check the usual places. Was the value destructured from `reactive`, a store or a composable that returns a reactive object? Was a `reactive` variable replaced by a new object, so that the page follows the old one? Is it a plain variable or a `shallowRef` that was changed inside? Does the page show a copy that was made from a prop at the start? In the Vue DevTools I look at the state of the component. If the new value is there and the page is old, it is the drawing. If it is not there, it is the connection. The repair is mostly one `ref` that is changed in one place.

### Sometimes the wrong customer

**Question:** "When users click quickly through the list, the details sometimes belong to another customer."

**Answer:** This is a race between requests: the older answer arrives later. I can show it by slowing down the first request in the browser tools. The repair is in the watcher: abort the old request in the cleanup, or ignore its answer. A query library with the customer id in its key solves it as well. If the data of another **user** appears, the problem is worse: shared state on the server or a shared cache.

### A form with forty fields

**Question:** "Typing in our insurance form is slow, and nobody understands the code."

**Ask first:** Which fields depend on others? Is it sent at once or in steps? What happens to entries after a reload?

**Answer:** First I measure what is drawn at each letter. Probably all fields stand in one component with a deep watcher on the whole form. I split it into sections, each with its own component and `defineModel` for its part, so that a letter updates only one section. The rules go into a schema outside the components, which gives errors per field and can be tested. Fields that depend on others are computed, not set by watchers. Long steps become routes with a store for the draft, which is saved in the browser, without sensitive data.

### Design an autocomplete

**Question:** "Build a field that suggests products while the user types."

**Answer:** The component gets a `search` function and gives the choice through `v-model`. State: the text, the results, the marked row and whether the list is open.

```javascript
watch(text, (query, _old, onCleanup) => {
  if (query.trim().length < 2) {
    results.value = [];
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(async () => {
    try {
      results.value = await props.search(query, controller.signal);
      marked.value = -1;
    } catch (err) {
      if (err.name !== 'AbortError') failed.value = true;
    }
  }, 250);
  onCleanup(() => {
    clearTimeout(timer);
    controller.abort();
  });
});
```

Arrow keys move the mark, Enter chooses, Escape closes. For screen readers it needs the roles of a combobox, `aria-expanded` and `aria-activedescendant`. A click on a result must not be lost because the field loses the focus first, so I use `mousedown.prevent` on the list. In a real project, I first look for a tested component that brings the behavior and no design.

### Several teams share components

**Question:** "Five teams build the same buttons and dialogs. What do you propose?"

**Answer:** A shared library with few, well-made parts: button, field, dialog, table. Props for variants, slots for content, and colors as CSS variables, so that each product can have its look. Each part has an example page, tests with the keyboard and typed props. I would start with the three parts that are copied most often and with one team as the first user. A library that nobody asked for is not used.

### Move from Vue 2

**Question:** "We have 200 components in Vue 2 with Vuex. What is your plan?"

**Answer:** First a list of the packages without a version for Vue 3, because they decide the time. Then tests for the most important ways through the app. In the old app I can already remove what is gone: filters, the event bus, `.sync`. Then I switch to Vue 3 with the compatibility build and work through its warnings. Vuex runs with Vue 3, so the stores can move to Pinia one by one afterwards. Components stay in the Options API until someone has to change them. I would not mix the upgrade with new features in one release.

### The first screen takes six seconds

**Question:** "Our shop is a client-rendered Vue app and slow on phones. What do you do?"

**Answer:** Measure on a normal phone: size of the JavaScript, chain of requests, largest image. Quick gains come first: lazy routes, removing or replacing large libraries, images with the right size, compression and cache headers. Then I look at whether the page waits for several requests one after the other. If public pages must appear fast and be found, I would move them to Nuxt with prerendering or cached server pages. This costs a server, so I would begin with the product page and compare the numbers.

### Exercise

Answer aloud in two minutes: "Our dashboard has ten tiles. When one request fails, the whole page is white." What are your steps?

### Solution

First I find out why everything is white. Probably the page waits for all requests with `Promise.all`, which fails as a whole, or a tile reads a field of `null` and the error stops the drawing. I give each tile its own loading: its own state with loading, error and data, and a button to try again. Around each tile I put a boundary with `onErrorCaptured`, so that an unexpected error stays inside. If one request must serve all, I use `Promise.allSettled`. Then I check that errors are reported with `app.config.errorHandler`, so that we hear of the next one before the users call. At the end I add a test for one failed request.

### Key points

- Ask, order the causes, check, repair, name the cost.
- "Does not update" points to a lost connection, "sometimes wrong" to a race.
- Large forms need sections, rules outside the components and computed dependencies.
- For upgrades: packages first, tests, small steps, no new features in between.

### Questions

Question: The data is right in the DevTools, but the page is old. What do you look for?
Answer: A place where the page shows a copy: a destructured value, a ref made from a prop at the start, or an element that was changed by hand. I also check a wrong key or a v-memo with a missing value, because both keep an old part of the page.

Question: How do you keep a page usable when one of its parts fails?
Answer: Each part loads its own data and has its own error state with a way to try again. An error boundary with onErrorCaptured catches unexpected errors. Several requests are joined with Promise.allSettled and not with Promise.all.

Question: How do you design a component library that several teams accept?
Answer: Start with the parts that are copied most and one real user. Keep the props few, use slots for content and CSS variables for the look, and document with examples. Test the keyboard use, follow clear version rules and listen to the teams.

Question: What do you check first before a move from Vue 2 to Vue 3?
Answer: Whether all packages have a version for Vue 3, or a replacement. They usually decide how long it takes. After that come tests for the main ways through the app and the list of removed features that the code uses.
