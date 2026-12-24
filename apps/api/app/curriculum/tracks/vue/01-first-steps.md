---
title: First steps
level: basic
---

## Your first Vue app
A page that shows data must be updated when the data changes. With plain JavaScript, you find the element, build the new text and write it, at each place that changes something. After twenty such places, one is forgotten, and the page shows something wrong. **Vue** is a framework that turns this around. You describe once how the page looks for given data. When the data changes, Vue updates the page.

You should know HTML, CSS and basic JavaScript: functions, objects, arrays, modules and promises.

### Creating a project

You need Node.js. This command asks a few questions, such as whether you want TypeScript, the router and tests, and creates a folder.

```bash
npm create vue@latest shop
cd shop
npm install
npm run dev
```

The last command starts **Vite**, the build tool. It serves the app on your machine and updates the page when you save a file, usually without losing its state. `npm run build` makes optimized files in `dist/`.

```text
index.html          the only HTML page, contains <div id="app">
src/
  main.js           starts the app
  App.vue           the root component
  components/       smaller components
  assets/           styles and images
```

### Starting the app

```javascript
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
```

`createApp` makes an app from the root component. `mount` puts it into the element with the id `app`. Between the two calls you can add plugins, for example `app.use(router)`. Mount only once, at the end.

### A single-file component

A Vue app is a tree of **components**, pieces of the page with their own data and look. Each lives in a file that ends in `.vue`.

```vue
<script setup>
import { ref } from 'vue';

const name = 'Desk lamp';
const count = ref(1);

function add() {
  count.value += 1;
}
</script>

<template>
  <section class="item">
    <h2>{{ name }}</h2>
    <p>{{ count }} in your cart</p>
    <button type="button" @click="add">One more</button>
  </section>
</template>

<style scoped>
.item { border: 1px solid #ccc; padding: 1rem; }
</style>
```

- `<script setup>` holds the logic. Its code runs once for each instance of the component. Everything you declare or import there can be used in the template.
- `<template>` is HTML with additions. `{{ name }}` shows a value, and `@click` runs a function at a click.
- `<style scoped>` limits the styles to this component. Vue adds a special attribute to the elements and to the selectors. Without `scoped`, the styles apply to the whole page.
- `ref(1)` makes a value that Vue watches. In the script you use `count.value`, and in the template just `count`. The third lesson explains why.

Browsers cannot read `.vue` files. The build turns each into normal JavaScript and CSS.

### Using one component in another

```vue
<script setup>
import CartItem from './components/CartItem.vue';
</script>

<template>
  <h1>My cart</h1>
  <CartItem />
  <CartItem />
</template>
```

Import the file and write its name as a tag. Nothing else is needed. Each `<CartItem />` has its own `count`, so a click on one does not change the other. Give components names of at least two words, such as `CartItem`. Then they never clash with HTML tags. In `.vue` files, write the tag in the same form as the import.

### Vue without a build

For a small addition to an existing page, a script tag that loads Vue is enough. You then write `createApp({ setup() { ... } }).mount('#box')`, and Vue reads the template from the page. There are no `.vue` files, no scoped styles and no early error messages, so projects use a build.

### Two styles of writing

This course uses the **Composition API** with `<script setup>`: plain variables and functions. In older code you find the **Options API**, an object with fixed parts:

```javascript
export default {
  data() {
    return { count: 1 };
  },
  methods: {
    add() {
      this.count += 1;
    },
  },
};
```

Both work in Vue 3 and create the same kind of component. The Composition API is better for sharing logic and for TypeScript. The last chapter shows how to translate between them.

### Helpful tools

Install the official Vue extension for your editor. It checks templates and finds wrong names. The Vue DevTools for the browser show the tree of components with their data. Vue's warnings in the browser console are precise, so read them first when something does not work.

### Exercise

Write a component `LikeButton.vue`. It shows a button with the text "Like (0)". Each click raises the number. Use it three times in `App.vue`, and say what happens when you press the second button.

### Solution

```vue
<script setup>
import { ref } from 'vue';

const likes = ref(0);
</script>

<template>
  <button type="button" @click="likes++">Like ({{ likes }})</button>
</template>
```

Only the second button counts up. `<script setup>` runs for each instance, so each has its own `likes`. For one short step, you may write the code directly in the template.

### Key points

- You describe the page for given data, and Vue updates it when the data changes.
- A `.vue` file has a script, a template and a style block.
- Everything declared in `<script setup>` is available in the template.
- Each use of a component is an instance with its own state.
- `scoped` styles apply only to the component.

### Questions

Question: What is a single-file component?
Answer: A `.vue` file that holds the logic, the template and the styles of one component. A build tool such as Vite compiles it to JavaScript and CSS. It keeps together what changes together.

Question: What does `<script setup>` do?
Answer: It is a short form of the setup function. Its code runs once per component instance, and all variables, functions and imported components are available in the template without returning or registering them.

Question: What is the difference between the Options API and the Composition API?
Answer: The Options API sorts code into fixed parts such as data, methods and computed. The Composition API uses functions such as ref and computed in plain code, so code for one topic stays together and can be moved into reusable functions. Both exist in Vue 3.

Question: How do scoped styles work?
Answer: The build adds a unique data attribute to the elements of the component and to each selector in the style block. So the rules match only elements of this component.

## Template syntax: bindings and events
Vue templates are HTML with a few additions. Most are **directives**, attributes that start with `v-`. Two are so frequent that they have a short sign: `:` for data going into an element, and `@` for events coming out.

| Syntax | Short | Meaning |
|---|---|---|
| `{{ value }}` | | show a value as text |
| `v-bind:src="url"` | `:src="url"` | set an attribute or property |
| `v-on:click="save"` | `@click="save"` | react to an event |
| `v-html="html"` | | insert HTML, dangerous for user text |
| `v-text="value"` | | the same as `{{ }}` for the whole element |

### Values in text and attributes

```vue
<script setup>
const user = { name: 'Mira', photo: '/mira.jpg', joined: 2021 };
const canEdit = false;
</script>

<template>
  <img :src="user.photo" :alt="user.name" />
  <p>{{ user.name.toUpperCase() }}, since {{ user.joined }}</p>
  <button type="button" :disabled="!canEdit">Edit</button>
</template>
```

Inside `{{ }}` and in the quotes of a directive, you write one JavaScript **expression**, something that gives a value. `if` statements and `let` are not possible there, but `a ? b : c` is. Only a few global names, such as `Math` and `Date`, are available.

Double braces work only in text, not in attributes. For an attribute, use `:`. A value of `null` or `undefined` removes the attribute. Attributes such as `disabled` are on or off, depending on whether the value counts as true.

If the variable has the same name as the attribute, `:id` alone means `:id="id"`. To set many attributes at once, give an object: `v-bind="{ id: 'mail', type: 'email' }"`.

`{{ }}` always shows text. A name that contains `<script>` appears as these characters. `v-html` inserts real HTML, so never use it with text that users wrote.

### Classes and styles

These two accept objects and arrays, because they change so often.

```html
<li
  class="task"
  :class="{ done: task.isDone, late: task.daysLeft < 0 }"
>
  {{ task.title }}
</li>
<div :class="[sizeClass, isActive ? 'active' : '']"></div>
<div :style="{ width: percent + '%', backgroundColor: color }"></div>
```

In an object, the key is the class, and the value says whether it is on. `class` and `:class` on the same element are joined. Style names are written with capitals, as in JavaScript, or in quotes.

### Events

```vue
<script setup>
import { ref } from 'vue';

const message = ref('');

function greet(name) {
  message.value = `Hello, ${name}`;
}
function report(event) {
  message.value = `Clicked at ${event.clientX}`;
}
</script>

<template>
  <button type="button" @click="greet('Ana')">Greet</button>
  <button type="button" @click="report">Where?</button>
  <p>{{ message }}</p>
</template>
```

There are two forms. With just a name, `@click="report"`, the function gets the browser's event object. With a call, `@click="greet('Ana')"`, it gets your arguments. If you need both, pass `$event`: `@click="greet('Ana', $event)"`.

### Modifiers

Small words after a dot do what you would otherwise write at the start of many handlers.

| Modifier | Effect |
|---|---|
| `@submit.prevent` | stops the browser from reloading the page |
| `@click.stop` | parents do not get the event |
| `@click.self` | only clicks on the element itself, not its children |
| `@click.once` | runs one time |
| `@scroll.passive` | promises not to block scrolling |
| `@keyup.enter` | only this key |
| `@keydown.ctrl.s` | a combination |
| `@click.ctrl.exact` | Ctrl and no other special key |

They can be combined, and the order counts. `@click.self.prevent` prevents only clicks on the element itself, while `@click.prevent.self` prevents all of them.

### Names of attributes that change

Rarely, the name itself is a value: `:[key]="value"` and `@[eventName]="handler"`. The expression in the square brackets gives the name.

### Keep templates simple

A template should be easy to read. If an expression has more than one step, move it to the script and give it a name. Do not call functions that change data while the page is drawn. They run at every update and can start the next one, and so an endless loop.

### Exercise

Show a volume `level` between 0 and 10, starting at 5, with the buttons "Softer" and "Louder". The buttons stop at the limits. A bar under it is `level * 10` percent wide and gets the class `loud` above 7.

### Solution

```vue
<script setup>
import { ref } from 'vue';

const level = ref(5);
</script>

<template>
  <button type="button" :disabled="level === 0" @click="level--">Softer</button>
  <button type="button" :disabled="level === 10" @click="level++">Louder</button>
  <div
    class="bar"
    :class="{ loud: level > 7 }"
    :style="{ width: level * 10 + '%' }"
  ></div>
</template>
```

The state is one number. The limits, the class and the width all follow from it in the template.

### Key points

- `:name` sends data into an element, and `@name` listens to an event.
- `{{ }}` always shows text. `v-html` inserts HTML and is unsafe for user content.
- `:class` takes objects and arrays and is joined with the normal `class`.
- Modifiers such as `.prevent` and `.enter` replace common handler code.
- A template holds expressions, not statements.

### Questions

Question: What is the difference between `src="url"` and `:src="url"`?
Answer: The first is a plain attribute with the text "url". The second is a binding. Vue evaluates the JavaScript expression `url` and keeps the attribute up to date when the value changes.

Question: When is v-html dangerous?
Answer: When the text comes from users or another system. It is inserted as real HTML, so a script in an attribute could run with the rights of the reader. Show such text with double braces, or clean the HTML with a trusted library first.

Question: What is the difference between `@click="save"` and `@click="save()"`?
Answer: With the name only, Vue passes the event object to the function. With the call, it runs exactly that call, so the function gets no arguments. If you need your own argument and the event, write `save(id, $event)`.

Question: What does `@submit.prevent` do, and why is it needed?
Answer: It calls preventDefault on the event. Without it, the browser sends the form in the old way and loads the page again, so the state of the app is lost.

## Reactive state with ref and reactive
A normal variable cannot tell anyone that it has changed. JavaScript has no way to notice `count = 2`. So Vue needs an object around the value that sees reading and writing. That is a **ref**.

```vue
<script setup>
import { ref } from 'vue';

let plain = 0;
const count = ref(0);

function add() {
  plain += 1;
  count.value += 1;
}
</script>

<template>
  <button type="button" @click="add">Add</button>
  <p>{{ plain }} and {{ count }}</p>
</template>
```

`ref(0)` returns an object with one property, `value`. While Vue draws the template, it notes that this component read `count.value`. When `add` writes to it, Vue knows which components to update. `plain` changes too, but nobody is told. In this example you would still see its new value, because `count` causes an update that shows both. Such luck hides many bugs: remove the line with `count`, and `plain` seems frozen.

In the template you write `count` without `.value`, because Vue adds it for you at the top level.

### Objects in a ref

A ref works for every type. If you put an object or an array into it, Vue makes that **deeply** reactive.

```javascript
const user = ref({ name: 'Mira', tags: ['new'] });

user.value.name = 'Ana'; // noticed
user.value.tags.push('vip'); // noticed
user.value = { name: 'Bo', tags: [] }; // noticed
```

Changing an object in place is fine in Vue. This is different from some other frameworks, where you must build a new object each time.

### reactive

`reactive` gives you the object itself without `.value`.

```javascript
import { reactive } from 'vue';

const form = reactive({ name: '', age: 0 });
form.name = 'Mira';
```

It looks nicer, but it has three traps.

1. **It works only for objects, arrays, `Map` and `Set`**, not for numbers or texts.
2. **You cannot replace it.** After `form = reactive({...})`, the page still follows the old object. You must copy the fields: `Object.assign(form, newData)`.
3. **Destructuring breaks the connection.** `const { name } = form` copies the present text into a plain variable.

This program shows why the third one happens. It uses a tiny version of `reactive`.

```javascript
const log = [];
const form = new Proxy(
  { name: 'Mira' },
  {
    get(target, key) {
      log.push(`read ${key}`);
      return target[key];
    },
    set(target, key, value) {
      log.push(`write ${key}`);
      target[key] = value;
      return true;
    },
  },
);

let { name } = form;
name = 'Ana';
form.name = 'Bo';
console.log(log.join(', '));
console.log(name, form.name);
```

Output:
```text
read name, write name
Ana Bo
```

A **Proxy** is a JavaScript object that stands before another one and sees each access. The destructuring reads once. After that, `name` is a normal variable. The line `name = 'Ana'` is not seen at all.

If you need single refs from a reactive object, use `toRefs(form)`. It gives a ref for each field that stays connected.

The simple rule of many teams: **use `ref` for everything**. The `.value` is a bit more to write, but you always see which variables are reactive.

### Where .value is not needed

| Place | Write |
|---|---|
| script | `count.value` |
| template, ref declared at the top level | `count` |
| template, ref inside a plain object | `item.count.value`, or take it out first |
| ref as a field of a `reactive` object | `state.count` |
| ref inside a reactive array | `list[0].value` |

A frequent error is `if (isOpen)` in the script. The ref object always counts as true. Write `if (isOpen.value)`.

### Updates are collected

If you change three refs in one function, Vue draws the component once, shortly after your function ends. So right after `count.value++`, the page still shows the old number. If you must read the new page, wait with `await nextTick()`. A later lesson explains how this works.

### What not to make reactive

Constants and functions need no ref. Large objects of other libraries, such as a map or a chart, should not be wrapped deeply. Vue would put proxies around their inside, which is slow and can break them. Use `shallowRef` for these: it notices only when `.value` itself is replaced.

### Exercise

Find the two bugs. The page always shows "Hello, guest" and "closed".

```vue
<script setup>
import { reactive, ref } from 'vue';

const state = reactive({ user: 'guest' });
let { user } = state;
const isOpen = ref(false);

function signIn() {
  user = 'Mira';
  if (!isOpen) isOpen.value = true;
}
</script>

<template>
  <p>Hello, {{ user }}: {{ isOpen ? 'open' : 'closed' }}</p>
  <button type="button" @click="signIn">Sign in</button>
</template>
```

### Solution

```vue
<script setup>
import { ref } from 'vue';

const user = ref('guest');
const isOpen = ref(false);

function signIn() {
  user.value = 'Mira';
  isOpen.value = true;
}
</script>
```

`let { user } = state` made a plain copy, so the change was not seen. And `!isOpen` asks whether the ref object is missing, which is never true. With `isOpen.value`, the check would work, but it is not even needed.

### Key points

- A ref is an object whose `value` Vue can watch. Use `.value` in the script.
- `ref` works for all types and makes objects deeply reactive.
- `reactive` only takes objects, cannot be replaced, and loses its connection when destructured.
- Several changes in one function cause one update of the page.
- `shallowRef` watches only the replacement of the value.

### Questions

Question: Why does Vue need `.value`?
Answer: JavaScript offers no way to notice that a variable was assigned. Reading and writing a property of an object can be noticed. The ref is that object, and its value property is where Vue records readers and tells them about changes.

Question: What is the difference between ref and reactive?
Answer: ref works for any type and is read through `.value`. reactive returns a proxy of an object and needs no `.value`, but it cannot hold simple values, cannot be replaced as a whole and loses reactivity when you destructure it. Many teams use only ref.

Question: `const { page } = reactive({ page: 1 })` does not update the template. How do you fix it?
Answer: Destructuring copied the number into a plain variable. Read `state.page` from the object, use `toRefs`, or declare `const page = ref(1)` from the start.

Question: You change a ref and read the text of the page in the next line. Why is it old?
Answer: Vue collects changes and updates the page shortly after your code has ended. Await nextTick before you read the element.

## Conditions and lists in templates
Parts of a page come and go, and parts repeat. Vue has two groups of directives for this: `v-if` with its partners, and `v-for`.

### Conditions

```html
<p v-if="status === 'loading'">Loading...</p>
<p v-else-if="status === 'failed'">
  Something went wrong.
  <button type="button" @click="load">Try again</button>
</p>
<ProductList v-else :items="items" />
```

The three must stand next to each other. When the condition is false, the element is **not on the page**, and components inside are destroyed. If it becomes true again, new ones are created with fresh state.

To switch several elements together without an extra `<div>`, wrap them in `<template v-if="...">`. The `<template>` tag itself does not appear on the page.

### v-show

`v-show="isOpen"` keeps the element and only sets `display: none`.

| Point | v-if | v-show |
|---|---|---|
| false at the start | nothing is created | created, but hidden |
| each switch | creates or destroys | changes one style |
| state inside | lost | kept |
| good for | parts that are rarely needed | parts that switch often |

`v-show` does not work on `<template>` and has no `v-else`.

### Lists

```vue
<script setup>
import { ref } from 'vue';

const tasks = ref([
  { id: 1, title: 'Buy paint', isDone: false },
  { id: 2, title: 'Call the shop', isDone: true },
]);

function remove(id) {
  tasks.value = tasks.value.filter((task) => task.id !== id);
}
</script>

<template>
  <ul v-if="tasks.length > 0">
    <li v-for="(task, index) in tasks" :key="task.id">
      {{ index + 1 }}. {{ task.title }}
      <button type="button" @click="remove(task.id)">Remove</button>
    </li>
  </ul>
  <p v-else>Nothing to do.</p>
</template>
```

`v-for` also works for an object, `(value, key) in settings`, and for a number: `n in 5` counts from **1** to 5. You can destructure: `({ id, title }) in tasks`.

### What the key is for

When the list changes, Vue must decide which old row belongs to which item. The **key** is the identity of a row. This program imitates both ways for a list whose first item is removed. `typed` is what the user wrote into the field of each row, which only the page knows.

```javascript
const rows = [
  { key: 'a', name: 'Anna', typed: 'note for Anna' },
  { key: 'b', name: 'Bill', typed: 'note for Bill' },
];
const next = [{ key: 'b', name: 'Bill' }];

const byKey = next.map((item) => ({
  ...rows.find((row) => row.key === item.key),
  ...item,
}));
const byPosition = next.map((item, i) => ({ ...rows[i], ...item }));

console.log(byKey[0].name, '|', byKey[0].typed);
console.log(byPosition[0].name, '|', byPosition[0].typed);
```

Output:
```text
Bill | note for Bill
Bill | note for Anna
```

With a real key, the right row stays. By position, the first row is reused, gets the new name and keeps the wrong text. That is what happens with `:key="index"`, or without a key, as soon as you remove, insert or sort. Focus, typed text and the state of child components end up in the wrong row.

Use a unique id from the data. Do not use a random number, because then every row is new at each update. For new items without an id from the server, create one when the item is created, not in the template.

### v-if and v-for on one element

`v-if` is evaluated **first**, so it cannot see the variable of the loop. This gives an error:

```html
<li v-for="task in tasks" v-if="!task.isDone" :key="task.id"></li>
```

There are two clean ways. Filter the list in the script with `computed`, which the next chapter shows. Or put the loop on a `<template>` around it:

```html
<template v-for="task in tasks" :key="task.id">
  <li v-if="!task.isDone">{{ task.title }}</li>
</template>
```

In Vue 2 the order was the other way round, so be careful with old examples.

### Changing arrays

Vue sees all changes of a reactive array: `push`, `splice`, `sort`, and `list.value[0] = x`. Methods such as `filter` and `map` return a new array, which you assign. Vue reuses the rows with known keys, so this is not slow.

Be careful with `sort` and `reverse` in a template or a computed value. They change the original array. Copy it first: `[...tasks.value].sort(...)`, or use `toSorted`.

### Exercise

`people` is a ref with objects that have `id`, `name` and `team`. Show the names, with the team in brackets if there is one. Show "Nobody here" for an empty list. Add a button "Sort by name" that must not change the original order of `people`.

### Solution

```vue
<script setup>
import { computed, ref } from 'vue';

const people = ref([
  { id: 1, name: 'Mira', team: 'Sales' },
  { id: 2, name: 'Bo', team: '' },
]);
const isSorted = ref(false);
const shown = computed(() =>
  isSorted.value
    ? [...people.value].sort((a, b) => a.name.localeCompare(b.name))
    : people.value,
);
</script>

<template>
  <button type="button" @click="isSorted = true">Sort by name</button>
  <p v-if="shown.length === 0">Nobody here</p>
  <ul v-else>
    <li v-for="person in shown" :key="person.id">
      {{ person.name }} <span v-if="person.team">({{ person.team }})</span>
    </li>
  </ul>
</template>
```

The button changes only a setting. The sorted list follows from it, and the copy protects the original.

### Key points

- `v-if` creates and destroys, `v-show` only hides.
- `v-for` needs a `:key` with a unique, stable id from the data.
- The index as key goes wrong as soon as rows move or disappear.
- `v-if` is evaluated before `v-for` on the same element, so do not combine them.
- `sort` and `reverse` change the original array. Copy it first.

### Questions

Question: When do you use v-show and when v-if?
Answer: v-show for something that is switched often, because the element stays and only a style changes. v-if for something that is rarely needed or expensive, because it is not created until the condition is true. v-if also resets the state inside.

Question: Why is the index a bad key?
Answer: The index names the position, not the item. After removing or sorting, position 0 belongs to another item, and Vue reuses the wrong row. State such as typed text or focus then stands next to the wrong data. A stable id avoids this.

Question: What happens with v-if and v-for on the same element in Vue 3?
Answer: v-if has priority, so the loop variable does not exist yet and the condition fails. Filter the list in a computed value, or put v-for on a template element outside.

Question: You sort a list in a computed value and other parts of the page change their order too. Why?
Answer: sort changes the array in place, so the source list was reordered. Copy the array before sorting, or use toSorted, which returns a new one.
