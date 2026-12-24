---
title: The basics
level: basic
---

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

### Key points

- It limits the styles to elements of that component.

### Questions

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

### Key points

- Destructuring copies the current value into a plain variable.

### Questions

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

### Key points

- Choose v-show when the element is shown and hidden often, because it stays in the page and only its CSS changes.

### Questions

Question: When would you choose v-show instead of v-if?
Answer: Choose v-show when the element is shown and hidden often, because it stays in the page and only its CSS changes. v-if creates and removes the element each time, which suits content that is rarely needed.
