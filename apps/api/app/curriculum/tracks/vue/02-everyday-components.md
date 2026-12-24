---
title: Everyday components
level: basic
---

## Computed values
Many things on a page follow from other things: the total from the cart, the visible rows from the list and the filter, "3 of 8 done" from the tasks. If you store such a value in its own ref, you must remember to update it at each place that changes the source. Sooner or later one is missed. A **computed** value is calculated from its sources and is always right.

```vue
<script setup>
import { computed, ref } from 'vue';

const lines = ref([
  { id: 1, name: 'Tea', price: 4, count: 2 },
  { id: 2, name: 'Cup', price: 9, count: 1 },
]);
const total = computed(() =>
  lines.value.reduce((sum, line) => sum + line.price * line.count, 0),
);
const hasFreeDelivery = computed(() => total.value >= 50);
</script>

<template>
  <p>Total: {{ total }}</p>
  <p v-if="hasFreeDelivery">Delivery is free.</p>
</template>
```

`computed` takes a function and returns a read-only ref. In the script you read `total.value`. One computed value may use another.

### Cached until a source changes

Vue notes which reactive values the function read. The result is kept, and the function runs again only when it is read **and** one of those values has changed. A normal function in the template, `{{ getTotal() }}`, runs at every update of the component, even if only an unrelated field changed.

Here is a small model that shows both properties, the memory and the laziness.

```javascript
function computed(work, source) {
  let value;
  let seen = null;
  return () => {
    if (seen !== source.version) {
      value = work();
      seen = source.version;
    }
    return value;
  };
}

let runs = 0;
const cart = { version: 1, prices: [4, 9] };
const total = computed(() => {
  runs += 1;
  return cart.prices.reduce((a, b) => a + b, 0);
}, cart);

console.log(total(), total(), 'runs:', runs);
cart.prices.push(7);
cart.version += 1;
console.log(total(), 'runs:', runs);
```

Output:
```text
13 13 runs: 1
20 runs: 2
```

The real Vue finds the sources by itself. You never list them.

Only **reactive** sources count. `computed(() => Date.now())` is calculated once and then never again, because nothing in it can report a change. The same is true for `localStorage.getItem('theme')` or a plain variable.

### Rules for the function

- **Only calculate and return.** Do not change other state, send requests or touch the page. If something must happen after a change, use a watcher.
- **Not async.** An async function returns a promise, and the template would show an object.
- **Do not change the sources.** `sort()` on the original array is a change.
- **Do not change the result.** `total.value = 5` only gives a warning. Change the source instead.

### Dependencies found while running

```javascript
const label = computed(() =>
  isMember.value ? `Member price ${price.value - 5}` : 'Join us',
);
```

As long as `isMember` is false, `price` is not read. So a change of the price does not cause a new calculation. When `isMember` changes, the list of sources is built anew.

### Filter, sort, count

The most frequent use is the list that the user sees. Keep the full list and the settings as state, and compute the rest.

```javascript
const visible = computed(() => {
  const text = search.value.trim().toLowerCase();
  return products.value
    .filter((product) => product.name.toLowerCase().includes(text))
    .toSorted((a, b) => a.price - b.price);
});
```

`filter` already made a new array, so sorting it would not harm the source. `toSorted` makes this clear to the reader.

### Computed values that can be written

Sometimes a value should look like one field, although it is built from two.

```javascript
const fullName = computed({
  get: () => `${first.value} ${last.value}`,
  set: (text) => {
    [first.value, last.value = ''] = text.split(' ');
  },
});
```

Now `fullName.value = 'Mira Diaz'` changes both sources. Use this rarely. It is good for a checkbox "select all", where the getter asks whether all are selected and the setter selects all or none.

### Computed, function or watcher

| You want | Use |
|---|---|
| a value that follows from state | `computed` |
| the same with an argument, such as `priceOf(item)` | a function |
| to do something when a value changes | a watcher |

A computed value takes no arguments. If you need one for each row, a function is fine for cheap work. For expensive work, compute a whole list or a `Map` once.

### Exercise

`tasks` is a list of objects with `isDone`. Compute `doneCount`, `percent` as a whole number (0 for an empty list), and `allDone`, which can be written: setting it to `true` or `false` changes all tasks.

### Solution

```javascript
const doneCount = computed(
  () => tasks.value.filter((task) => task.isDone).length,
);
const percent = computed(() =>
  tasks.value.length === 0
    ? 0
    : Math.round((doneCount.value / tasks.value.length) * 100),
);
const allDone = computed({
  get: () =>
    tasks.value.length > 0 && doneCount.value === tasks.value.length,
  set: (isDone) => {
    for (const task of tasks.value) task.isDone = isDone;
  },
});
```

The only state is `tasks`. With `<input type="checkbox" v-model="allDone">`, the checkbox shows and changes all tasks. The next lesson explains `v-model`.

### Key points

- Store facts, compute everything that follows from them.
- A computed value is cached and calculated again only after a reactive source has changed.
- The function must only calculate. No requests, no changes, no async.
- Sources that are not reactive, such as the clock, never cause a new calculation.

### Questions

Question: What is the difference between a computed value and a method in the template?
Answer: The computed value is cached and runs again only when one of its reactive sources has changed. The method runs at every update of the component. For a cheap call it does not matter, but for filtering a long list it does.

Question: A computed value with Date.now() never changes. Why?
Answer: Vue runs the function again only when a reactive source changes, and the clock is not one. Store the time in a ref that a timer updates, and compute from that ref.

Question: Why should a computed function not send a request or change other state?
Answer: You do not control when and how often it runs, because Vue may skip or repeat it. Changing state in it can also start endless updates. Such work belongs in an event handler or a watcher.

Question: When would you use a writable computed?
Answer: When one field on the page stands for other state, such as a "select all" checkbox or a value shown in another unit. The getter derives the value, and the setter changes the real sources.

## Forms and v-model
A text field has its own value, which the user changes. Your data has a value too. `v-model` keeps both equal.

```vue
<script setup>
import { ref } from 'vue';

const email = ref('');
const topics = ref([]);
const plan = ref('free');
const accepted = ref(false);
</script>

<template>
  <form @submit.prevent="send">
    <label>Email <input v-model="email" type="email" /></label>
    <label><input v-model="topics" type="checkbox" value="news" /> News</label>
    <label><input v-model="topics" type="checkbox" value="tips" /> Tips</label>
    <select v-model="plan" aria-label="Plan">
      <option value="free">Free</option>
      <option value="team">Team</option>
    </select>
    <label><input v-model="accepted" type="checkbox" /> I agree</label>
    <button>Send</button>
  </form>
</template>
```

For a text field, `v-model="email"` is short for two things you know:

```html
<input :value="email" @input="email = $event.target.value" />
```

| Element | Uses | Your value |
|---|---|---|
| text, `textarea` | `value` and `input` | a text |
| one checkbox | `checked` and `change` | true or false |
| several checkboxes with the same array | `checked` and `change` | an array of their values |
| radio buttons | `checked` and `change` | the chosen value |
| `select` | `value` and `change` | the chosen value |
| `select multiple` | the same | an array |

`v-model` ignores the attributes `value`, `checked` and `selected` as start values. The start value comes from your data. For a `<textarea>`, `{{ text }}` between the tags does not work, so use `v-model`.

`:value="plan"` on an option may be an object or a number, not only a text. If the start value of a select fits no option, nothing is chosen. Add a disabled first option "Please choose" with an empty value.

### Modifiers

- `v-model.trim` removes spaces at both ends.
- `v-model.number` turns the text into a number if possible. An empty field stays an empty text, so check for that. For `type="number"` it is applied automatically.
- `v-model.lazy` updates when the user leaves the field and not at each letter.

> For languages that are typed with an input window, such as Chinese or Japanese, `v-model` updates only after a word is complete. If you need every step, use `:value` and `@input`.

### One object for the form

With many fields, keep them together. Then you can send, reset and compare them in one step.

```javascript
const empty = () => ({ name: '', guests: 2, note: '' });
const form = ref(empty());

function reset() {
  form.value = empty();
}
```

`empty` is a function, so each reset gets a new object. With a constant object, the first typing would change the "empty" form too.

### Checking the entries

Compute the errors from the values. Then they can never be out of date.

```javascript
const errors = computed(() => {
  const found = {};
  if (!form.value.name.trim()) found.name = 'Please enter a name.';
  if (form.value.guests < 1) found.guests = 'At least one guest.';
  return found;
});
const isValid = computed(() => Object.keys(errors.value).length === 0);
```

Do not show errors before the user had a chance to type. Remember which fields the user has left:

```html
<label for="name">Name</label>
<input
  id="name"
  v-model="form.name"
  :aria-invalid="Boolean(touched.name && errors.name)"
  aria-describedby="name-error"
  @blur="touched.name = true"
/>
<p id="name-error">{{ touched.name ? errors.name : '' }}</p>
```

On submit, mark all fields as touched, stop if `isValid` is false, and move the focus to the first wrong field. Do not disable the button because of errors. A disabled button does not say what is missing.

### Sending

```javascript
const isSending = ref(false);
const problem = ref('');

async function send() {
  if (isSending.value) return;
  isSending.value = true;
  problem.value = '';
  try {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form.value),
    });
    if (!res.ok) throw new Error(`Status ${res.status}`);
    reset();
  } catch {
    problem.value = 'Sending failed. Your entries are still here.';
  } finally {
    isSending.value = false;
  }
}
```

The first line blocks a second click. `fetch` does not fail for a status such as 500, so you must check `res.ok`. After an error, the entries stay in the form.

For large forms with many rules, a form library or a schema library saves work. A schema describes the data once and gives the errors. The server must check again in any case.

### Exercise

A field for a price shows an error "Enter a number above 0" when the text is no such number, but only after the user has left the field. Write script and template.

### Solution

```vue
<script setup>
import { computed, ref } from 'vue';

const text = ref('');
const isTouched = ref(false);
const isWrong = computed(() => !(Number(text.value) > 0));
</script>

<template>
  <label for="price">Price</label>
  <input
    id="price"
    v-model="text"
    inputmode="decimal"
    aria-describedby="price-error"
    :aria-invalid="isTouched && isWrong"
    @blur="isTouched = true"
  />
  <p id="price-error">
    {{ isTouched && isWrong ? 'Enter a number above 0' : '' }}
  </p>
</template>
```

`Number('abc')` is `NaN`, and every comparison with it is false, so `!(... > 0)` covers wrong text, zero, negative numbers and an empty field.

### Key points

- `v-model` is short for a value binding plus an event that writes back.
- Checkboxes with a shared array collect their values in it.
- `.trim`, `.number` and `.lazy` change how the value arrives.
- Compute errors from the values and show them after the user has left the field.
- Block double sending and keep the entries after an error.

### Questions

Question: What does v-model do on a text input, written without it?
Answer: It binds the value property to your data and listens to the input event, writing `$event.target.value` back. For checkboxes and selects it uses the checked state or the change event.

Question: Why does `v-model.number` not free you from checking the value?
Answer: It only tries to convert. An empty field stays an empty string, and text that is no number stays text. You must still check the type and the limits.

Question: How do you reset a form with many fields?
Answer: Keep the fields in one object that a function creates, and assign a new one to the ref. A shared constant object would be changed by the first input, so it could not serve as the empty state again.

Question: Why are errors better computed than stored?
Answer: They follow from the values. If they are stored, each place that changes a value must also update them, and one is forgotten. A computed value is always in step.

## Props and events between components
When a component gets large, you split it. Then the parts must talk. In Vue, **data goes down through props, and events go up**. The parent owns the data and decides, and the child shows it and reports what the user did.

```vue
<script setup>
const { task, isCompact = false } = defineProps({
  task: { type: Object, required: true },
  isCompact: Boolean,
});
const emit = defineEmits(['toggle', 'remove']);
</script>

<template>
  <li :class="{ compact: isCompact }">
    <label>
      <input
        type="checkbox"
        :checked="task.isDone"
        @change="emit('toggle', task.id)"
      />
      {{ task.title }}
    </label>
    <button type="button" @click="emit('remove', task.id)">Remove</button>
  </li>
</template>
```

The parent uses it like this:

```html
<TaskRow
  v-for="task in tasks"
  :key="task.id"
  :task="task"
  is-compact
  @toggle="toggleTask"
  @remove="removeTask"
/>
```

`defineProps` and `defineEmits` are compiler macros. They exist only in `<script setup>`, and you do not import them.

### Declaring props

| Setting | Meaning |
|---|---|
| `type: String` | wrong types give a warning in development |
| `required: true` | a missing prop gives a warning |
| `default: 10` | used when the parent gives nothing |
| `default: () => []` | objects and arrays need a function |
| `validator: (v) => v > 0` | your own check |

A prop of the type `Boolean` that is missing is `false`, and `<TaskRow is-compact />` without a value is `true`. Write props with capitals in the script, `isCompact`, and with hyphens in the template, `is-compact`. Vue connects the two.

Remember the colon. `count="5"` passes the **text** "5". `:count="5"` passes the number.

### Reading props

Since Vue 3.5, variables from destructured `defineProps` stay reactive, as in the example. The compiler replaces `isCompact` with `props.isCompact` everywhere. In older versions, the destructured value was a dead copy, so you see `const props = defineProps(...)` and `props.task`. That works in every version.

There is one trap with the destructured form. `watch(isCompact, ...)` passes only the value. Write `watch(() => isCompact, ...)`.

### Props are read-only

`task = {...}` in the child gives a warning and has no effect. There are two usual wishes behind it:

- **The prop is only a start value.** Copy it into your own state: `const draft = ref(task.title)`. The copy does not follow later changes of the prop. If the component should start fresh for another task, give it a `:key` in the parent.
- **The value must be converted.** Use `computed(() => task.title.trim())`.

If the prop is an object, the child **can** change its fields, and Vue does not warn: `task.isDone = true` works, since both hold the same object. Do not do it. The parent does not know who changed its data, and another component may show the same object. Emit an event.

### Events

`emit('remove', task.id)` sends an event with a value. The parent's handler receives the value as its argument. In a template expression it is `$event`.

Events of components go only to the **direct parent**. They do not climb further, unlike clicks in the browser. If the grandparent needs to know, the parent must emit again. For more than one level, a shared store or `provide` is better.

You can check what is sent:

```javascript
const emit = defineEmits({
  remove: (id) => typeof id === 'number',
});
```

If a component declares an event with the name of a real one, such as `click`, then `@click` on it hears only what the component emits.

### Attributes that nobody declared

If the parent writes `<TaskRow class="big" data-test="row" />`, and these are not declared as props, Vue puts them on the root element of the child. Classes are joined. These are **fallthrough attributes**. If the component has several root elements, Vue does not know where they belong. Then place them yourself with `v-bind="$attrs"`. For a field component with a wrapper, turn off the automatic way with `defineOptions({ inheritAttrs: false })`, and bind `$attrs` to the inner `<input>`.

### How large should a component be

Split when a part has its own meaning, repeats, or has its own state. Do not split only to have small files. A component with twelve props and eight events has probably the wrong border.

### Exercise

Write `QuantityPicker`. It gets `amount` and an optional `max` with the default 10. The buttons minus and plus emit `change` with the new number. The picker never emits a value below 1 or above `max`, and it does not store the amount itself.

### Solution

```vue
<script setup>
const { amount, max = 10 } = defineProps({
  amount: { type: Number, required: true },
  max: Number,
});
const emit = defineEmits(['change']);

function step(by) {
  const next = Math.min(max, Math.max(1, amount + by));
  if (next !== amount) emit('change', next);
}
</script>

<template>
  <button type="button" aria-label="Less" @click="step(-1)">-</button>
  <span>{{ amount }}</span>
  <button type="button" aria-label="More" @click="step(1)">+</button>
</template>
```

The parent writes `<QuantityPicker :amount="count" @change="count = $event" />`. If it ignores the event, the number on the page stays the same, because the parent owns it.

### Key points

- Props bring data down, events report upward, and the owner makes the change.
- `:count="5"` passes a number, `count="5"` a text.
- Do not change props, and do not change the inside of an object prop.
- Component events reach only the direct parent.
- Undeclared attributes go to the root element of the child.

### Questions

Question: Why is data flow in one direction useful?
Answer: Each piece of data has one owner, so there is one place where it changes. When something is wrong, you know where to look. If children could change the data of their parents, any component could be the reason.

Question: Vue does not warn when a child changes a field of an object prop. Is it allowed then?
Answer: It works technically, because both share the same object, but it hides who changed the data. The child should emit an event and let the owner change it.

Question: What happens to a class that you put on a component tag?
Answer: If it is not declared as a prop, it falls through to the root element of the component and is joined with the classes there. With several roots, you must place it with `$attrs`.

Question: A child emits an event, and the grandparent listens for it, but nothing happens. Why?
Answer: Component events do not bubble. Only the direct parent receives them. The parent must emit the event again, or the state should live in a store or be provided to the whole branch.

## Slots: content from the parent
A card, a dialog or a page frame should not know what stands inside it. You could pass text as a prop, but not a form with buttons. With a **slot**, the parent writes the content between the tags, and the child decides where it appears.

```vue
<template>
  <section class="card">
    <header><slot name="title">Untitled</slot></header>
    <div class="body"><slot /></div>
    <footer v-if="$slots.actions"><slot name="actions" /></footer>
  </section>
</template>
```

```html
<BaseCard>
  <template #title>Invoice 12</template>

  <p>{{ customer }} has not paid yet.</p>

  <template #actions>
    <button type="button" @click="remind">Send a reminder</button>
  </template>
</BaseCard>
```

- `<slot />` without a name is the **default slot**. It takes everything that is not in a named template.
- `<slot name="title">` is a **named slot**. The parent fills it with `<template #title>`, which is short for `v-slot:title`.
- "Untitled" is the **fallback**, shown when the parent gives nothing.
- `$slots.actions` tells the child whether the slot was filled. Without the check, an empty footer with its padding would remain.

### Whose data is it

Content in a slot belongs to the parent. `customer` and `remind` come from the parent's script, and the child's variables are not visible there. The rule is simple: everything written in the parent's template uses the parent's data.

The parent's **scoped styles** apply to the content too, because the parent wrote it. If the child wants to style what comes into its slot, it uses `:slotted(p)` in its style block.

### Scoped slots: data from the child

Sometimes the child has data that the parent needs for the content. A list component knows the rows and handles loading and paging, but the parent should decide how a row looks. The child passes data as attributes of the slot.

```vue
<script setup>
defineProps({
  items: { type: Array, required: true },
  isLoading: Boolean,
});
</script>

<template>
  <p v-if="isLoading">Loading...</p>
  <ul v-else-if="items.length > 0">
    <li v-for="(item, index) in items" :key="item.id">
      <slot name="row" :item="item" :index="index" />
    </li>
  </ul>
  <slot v-else name="empty">Nothing found.</slot>
</template>
```

```html
<DataList :items="orders" :is-loading="isLoading">
  <template #row="{ item, index }">
    {{ index + 1 }}. <strong>{{ item.title }}</strong>
  </template>
  <template #empty>You have no orders yet.</template>
</DataList>
```

The child calls the slot like a function with arguments, and the parent receives them in an object. That is in fact what Vue does inside: a slot is a function that returns content. This small program shows the idea.

```javascript
function renderList(items, slots) {
  if (items.length === 0) return slots.empty?.() ?? 'Nothing found.';
  return items.map((item, index) => slots.row({ item, index })).join('\n');
}

const orders = [{ title: 'Lamp' }, { title: 'Desk' }];
const slots = {
  row: ({ item, index }) => `${index + 1}. ${item.title.toUpperCase()}`,
};
console.log(renderList(orders, slots));
console.log(renderList([], slots));
```

Output:
```text
1. LAMP
2. DESK
Nothing found.
```

If a component has only a default slot, you can write the arguments on the tag itself: `<MouseTracker v-slot="{ x, y }">`. When there are also named slots, use a `<template #default="...">`, or it is unclear to whom the arguments belong.

### Components without a look

A component can have only logic and one slot. It gives data and functions, and the parent draws everything. This is a **renderless** component. Today, a composable, which a later lesson explains, does the same with less work. Use a slot when the shared part includes markup, and a composable when it is only logic.

### Prop or slot

| The parent wants to change | Use |
|---|---|
| a short text, a number, a choice | a prop |
| markup, or other components inside | a slot |
| how each item of a list looks | a scoped slot |

A sign for a missing slot is a component that gets more and more props such as `titleIcon`, `titleBold` and `footerText`. One slot replaces them all.

### Exercise

Write `ConfirmBox`. It has a question in the default slot, and two buttons that emit `yes` and `no`. The text of the yes button can be replaced by the slot `yes-label`, with "OK" as the fallback. Then use it with the question "Delete **3** files?" and the button "Delete".

### Solution

```vue
<script setup>
const emit = defineEmits(['yes', 'no']);
</script>

<template>
  <div class="box">
    <div><slot /></div>
    <button type="button" @click="emit('yes')">
      <slot name="yes-label">OK</slot>
    </button>
    <button type="button" @click="emit('no')">Cancel</button>
  </div>
</template>
```

```html
<ConfirmBox @yes="removeFiles" @no="isAsking = false">
  <p>Delete <strong>{{ files.length }}</strong> files?</p>
  <template #yes-label>Delete</template>
</ConfirmBox>
```

The question contains markup, so a slot is better than a prop. What a press means is decided by the parent.

### Key points

- `<slot />` shows the content that the parent writes between the tags.
- Named slots are filled with `<template #name>`, and text inside `<slot>` is the fallback.
- Slot content uses the parent's data. A scoped slot passes data from the child.
- `$slots.name` tells whether a slot was filled.

### Questions

Question: What is a scoped slot, and when do you need it?
Answer: A slot to which the child passes data, as attributes on the slot tag. The parent receives it and decides how it is shown. A typical case is a table or list component that handles the rows, while the parent defines the look of a row.

Question: Can slot content use variables of the child component?
Answer: Not directly. The content is compiled in the parent and sees the parent's data. The child must pass values explicitly as slot props.

Question: When do you prefer a slot to a prop?
Answer: When the parent wants to give markup or components, or when a component collects many props that only describe its look. For simple values a prop is clearer and can be checked.

Question: How do you avoid an empty footer when the parent gives no actions?
Answer: Check `$slots.actions` with v-if around the footer. Then the wrapper element with its padding is not created when the slot is empty.
