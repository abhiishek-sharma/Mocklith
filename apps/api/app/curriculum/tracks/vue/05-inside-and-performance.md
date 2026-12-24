---
title: How Vue works inside
level: advanced
---

## Reactivity built from scratch
Vue seems to know by itself what depends on what. There is no magic in it. The whole idea fits into forty lines: **when something reads a value, write down who it was. When the value changes, run those again.** If you can explain this, you can answer most deep questions about Vue.

```javascript
let active = null;
const readers = new WeakMap(); // object -> key -> effects

function track(target, key) {
  if (!active) return;
  if (!readers.has(target)) readers.set(target, new Map());
  const keys = readers.get(target);
  if (!keys.has(key)) keys.set(key, new Set());
  keys.get(key).add(active);
}

function trigger(target, key) {
  const effects = readers.get(target)?.get(key) ?? [];
  for (const run of [...effects]) run();
}

function reactive(object) {
  return new Proxy(object, {
    get(target, key, receiver) {
      track(target, key);
      return Reflect.get(target, key, receiver);
    },
    set(target, key, value, receiver) {
      const old = target[key];
      const done = Reflect.set(target, key, value, receiver);
      if (!Object.is(old, value)) trigger(target, key);
      return done;
    },
  });
}

function effect(work) {
  const run = () => {
    active = run;
    work();
    active = null;
  };
  run();
}

const cart = reactive({ price: 10, count: 2, note: '' });
effect(() => console.log('total', cart.price * cart.count));
cart.count = 3;
cart.note = 'gift';
cart.count = 3;
```

Output:
```text
total 20
total 30
```

### Reading the code

1. `effect` sets itself as `active` and runs the work.
2. The work reads `cart.price` and `cart.count`. The proxy's `get` notes: "this effect uses these two keys of this object".
3. `cart.count = 3` calls `set`, which finds the effect and runs it again.
4. `cart.note` has no reader, so nothing runs. The second `cart.count = 3` is the same value, so nothing runs.

In Vue, the drawing of each component is such an effect. That is why a component updates only for values that its template has read, and why Vue needs no comparison of all data.

### From here to the real thing

**A ref** is an object with a getter and a setter for `value` that call the same `track` and `trigger`. No proxy is needed, so refs can hold simple values.

**A computed value** is both. It is an effect, because it reads others, and a source, because others read it. When a source changes, it is only marked as possibly old. It calculates at the next read.

**Dependencies are renewed.** In our version, an effect stays registered even if a later run no longer reads a value. Vue removes such old connections. So in `isOpen.value ? name.value : ''`, a change of `name` does nothing while `isOpen` is false.

**Deep by laziness.** `reactive` does not walk through the whole object. When you read `state.user`, and the result is an object, the `get` wraps it at that moment. Parts that nobody reads cost nothing.

**Arrays** work through the same proxy. `push` sets an index and the length. Vue handles methods such as `push` and `includes` specially, so that they do not cause loops and find the right items.

### Consequences you meet in daily work

- **A proxy is not its original.** `reactive(obj) === obj` is false. If you put a raw object into a reactive list and later look for it with `===`, the items that you read from the list are proxies. Compare ids. `toRaw(proxy)` gives the original.
- **Reads must happen while the effect runs.** After an `await`, `active` is empty. That is why `watchEffect` does not track what comes later.
- **Destructuring reads once** and keeps a plain value.
- **`markRaw(obj)`** tells Vue never to wrap an object. `shallowRef` and `shallowReactive` stop at the first level.

| Function | Wraps |
|---|---|
| `ref`, `reactive` | all levels, when they are read |
| `shallowRef` | only `.value` |
| `shallowReactive` | only the first level |
| `readonly` | all levels, and writing gives a warning |

After you changed something inside a `shallowRef`, `triggerRef(rows)` tells the readers by hand.

### Vue 2 was different

Vue 2 used getters and setters on each property instead of a proxy, made when the object was created. It could not see **new** properties or `list[0] = x`. So old code contains `this.$set(obj, 'key', value)`. Vue 3 needs none of this.

### Signals

Other frameworks call the same idea **signals**. A Vue ref is a signal: it has a value, it tracks readers, and it tells them about changes. The difference lies in what happens afterwards. In Vue, a change draws the template of the component again and compares. The next lesson shows this step.

### Exercise

Add `ref` to the small system: `const n = ref(1)`, an effect that prints `n.value`, and `n.value = 2`. Use `track` and `trigger`. A second effect that reads the ref must also run.

### Solution

```javascript
let active = null;

function ref(value) {
  const effects = new Set();
  return {
    get value() {
      if (active) effects.add(active);
      return value;
    },
    set value(next) {
      if (Object.is(value, next)) return;
      value = next;
      for (const run of [...effects]) run();
    },
  };
}
function effect(work) {
  const run = () => { active = run; work(); active = null; };
  run();
}

const n = ref(1);
effect(() => console.log('first', n.value));
effect(() => console.log('second', n.value * 10));
n.value = 2;
```

Output:
```text
first 1
second 10
first 2
second 20
```

A ref has only one key, so it can keep its own set of effects and needs no `WeakMap`. The copy `[...effects]` protects the loop from effects that are added or removed while it runs. In a version that removes and adds each effect at every run, a loop over the set itself would never end.

### Key points

- While an effect runs, each reactive read registers it. A write runs the registered effects.
- `reactive` uses a Proxy, and a ref uses a getter and setter for `value`.
- Nested objects are wrapped only when they are read.
- A proxy is not equal to its original object.
- The drawing of a component is an effect, so only components that read a value update.

### Questions

Question: Explain how Vue knows which components to update.
Answer: The drawing of each component runs as an effect. While it runs, every reactive value that is read registers this effect. When such a value changes, only the registered effects are scheduled again. So no comparison of all data is needed.

Question: Why does Vue 3 use Proxy, and what did it improve?
Answer: A proxy sees every access to an object, also new properties, deleted ones and array indexes. Vue 2 defined getters and setters for the properties that existed at the start, so it missed those cases and needed `$set`.

Question: You push an object into a reactive list, and `list.value.find((x) => x === object)` finds nothing. Why?
Answer: Items read from a reactive list are proxies, and a proxy is not equal to its original. Vue handles methods such as includes specially, but your own comparison with `===` fails. Compare ids instead.

Question: When do you use shallowRef?
Answer: For large data that is only replaced as a whole, and for objects of other libraries that must not be wrapped. It tracks only the assignment of `.value`, so it saves work and avoids breaking the inside.

## Rendering, updates and nextTick
The last lesson ended with "run the effect of the component again". What does this do, and why is the page not redrawn as a whole?

### From template to page

1. The build compiles the template to a **render function**.
2. The function returns a tree of plain objects, the **virtual DOM**. Each object, a **vnode**, describes an element: its type, its attributes, its children.
3. At the first time, Vue creates real elements from it. This is **mounting**.
4. After a change, the function runs again and gives a new tree. Vue compares it with the old one and changes only what differs. This is called **patching**.

You can write a render function yourself with `h`:

```javascript
import { h, ref } from 'vue';

export default {
  setup() {
    const count = ref(0);
    return () =>
      h('button', { onClick: () => count.value++ }, `Clicked ${count.value}`);
  },
};
```

Templates are better for nearly everything, because they are easier to read and the compiler can do more with them. Render functions help when the structure itself is calculated, for example a heading component with a level from 1 to 6.

### What the compiler knows

The comparison of two large trees would be slow. But the compiler has read the template, so it knows what can change at all.

- **Static parts** are created once and used again.
- **Patch flags** mark dynamic elements with a number that says what can change: only the text, only the class, only these attributes. The comparison then looks at nothing else.
- **Blocks** collect the dynamic elements of a part in a flat list. So Vue does not walk through the static elements between them.

A page with a hundred static elements and one `{{ name }}` compares one text. Hand-written render functions do not get this.

### Lists and keys

For the children of a `v-for`, Vue compares the old and new rows by their keys. It keeps equal starts and ends, removes and adds, and finds the smallest number of moves for the rest. This program shows only the first part, which rows are kept.

```javascript
function compare(oldKeys, newKeys) {
  const old = new Set(oldKeys);
  const now = new Set(newKeys);
  return {
    kept: newKeys.filter((key) => old.has(key)),
    created: newKeys.filter((key) => !old.has(key)),
    removed: oldKeys.filter((key) => !now.has(key)),
  };
}

console.log(compare(['a', 'b', 'c'], ['c', 'a', 'd']));
```

Output:
```text
{ kept: [ 'c', 'a' ], created: [ 'd' ], removed: [ 'b' ] }
```

A kept row keeps its element, with focus and typed text, and its component with all state. A random key makes every row "created".

A changed `:key` on a single component is therefore a tool: `<ProfileForm :key="user.id" />` builds a fresh form for each user.

### Updates are planned, not done at once

```javascript
const queue = new Set();
let isPlanned = false;

function schedule(job) {
  queue.add(job);
  if (isPlanned) return;
  isPlanned = true;
  queueMicrotask(() => {
    for (const run of queue) run();
    queue.clear();
    isPlanned = false;
  });
}

let count = 0;
const draw = () => console.log('page shows', count);
for (let i = 0; i < 3; i += 1) {
  count += 1;
  schedule(draw);
}
console.log('code is done, count is', count);
```

Output:
```text
code is done, count is 3
page shows 3
```

Three changes, one drawing. The queue is a set, so each component is in it only once. It is emptied in a **microtask**, which JavaScript runs right after the present code and before the browser paints. So the user never sees steps between.

`nextTick()` returns a promise for the moment after this queue. That is why `await nextTick()` lets you read the new page.

### The order in one update

1. Watchers with the default timing (`flush: 'pre'`). They see the **old** page.
2. The components, parents before children.
3. `flush: 'post'` watchers and the hooks `onMounted` and `onUpdated`. They see the **new** page.

A watcher with `flush: 'sync'` runs at once at each change, without the queue. Use it only in very special cases.

Because of step 1, a watcher that measures an element gets old sizes. Use `{ flush: 'post' }` or `nextTick`.

### When a child is drawn

If a parent is drawn again, a child is drawn again only when one of its props has changed, or when it has slot content that may have changed. A parent's `:style="{ color: 'red' }"` is a constant that the compiler takes out. But `:options="{ limit: max }"` in a parent makes a new object each time, so the child is drawn too. The next lesson uses this.

### Without a virtual DOM

There is another way of compiling, called **Vapor mode**, which belongs to version 3.6. The compiler then creates code that connects each reactive value directly with its element, so there is no tree to compare. You choose it for single components, and the way you write them stays the same. Check the state of it before you plan to use it in production.

### Exercise

What does this print, and what does the page show at each line? The template is `<p ref="box">{{ n }}</p>`, and `n` starts at 0.

```javascript
async function run() {
  n.value = 1;
  console.log('A', box.value.textContent);
  n.value = 2;
  await nextTick();
  console.log('B', box.value.textContent);
}
```

### Solution

```text
A 0
B 2
```

At A, the change is only planned, so the page still shows 0. The value 1 never appears on the page. After `nextTick`, the update with the last value is done. The page was drawn once.

### Key points

- Templates become render functions that return a tree of vnodes.
- Vue compares the new tree with the old one and changes only the differences.
- The compiler marks what can change, so the comparison is short.
- Changes are collected and applied in one microtask. `nextTick` waits for it.
- Default watchers run before the page is updated.

### Questions

Question: What is the virtual DOM, and why does Vue use it?
Answer: A tree of plain objects that describes the page. After a change, Vue creates a new tree, compares it with the last one and applies only the differences. It lets you describe the page for a state without writing the single steps.

Question: How does Vue's compiler make updates faster?
Answer: It marks dynamic elements with flags that say what can change, takes static parts out, and keeps a flat list of the dynamic elements. The comparison then skips everything static.

Question: Why does Vue not update the page immediately after a change?
Answer: Several changes in one function would cause several drawings. Vue puts the affected components into a queue without duplicates and runs it once in a microtask. Code that needs the new page awaits nextTick.

Question: A watcher measures the height of a list after adding an item and gets the old height. Why?
Answer: By default, watchers run before the component updates the page. Set flush to post, or await nextTick inside the watcher.

## Finding and fixing slow pages
"It is slow" can mean a late first screen or a slow reaction while working. These have different causes. Measure first, or you will work on the wrong one.

### Measuring

- The **performance panel** of the browser records what takes time. Turn on a slower processor in its settings, because users do not have your machine.
- The **Vue DevTools** show which components were updated and for how long.
- For the first screen, look at the network panel: how much JavaScript, and which requests wait for others.

### A smaller start

- Make routes lazy, and load heavy parts such as editors, maps and charts with `defineAsyncComponent`.
- Look into the bundle with an analyzer plugin for Vite. Often one library is half of it.
- Import only what you need: `import { debounce } from 'lodash-es'` and not the whole package.
- Load the main image early, give all images a size, and use modern formats.

### Less work at each change

**Stable props.** A child is updated when a prop changed. Look at this list:

```html
<!-- each row depends on activeId, so all rows update -->
<ListRow
  v-for="item in items" :key="item.id" :item="item" :active-id="activeId" />

<!-- only two rows get another value -->
<ListRow
  v-for="item in items" :key="item.id" :item="item"
  :is-active="item.id === activeId" />
```

In the first form, every row receives a new `activeId` at each click. In the second, only the old and the new active row see a change. With a thousand rows, this is the difference between a thousand updates and two.

**Computed values** instead of functions in the template, for filtering and sorting. A computed value that returns a new object each time still updates its readers, so return simple values where you can.

**Smaller components.** A field that updates at each letter should not stand in the same component as a large table. Move the field and its state into its own component. Then only that is drawn again.

**`v-memo`** skips a part as long as the listed values are equal: `<div v-for="item in items" :key="item.id" v-memo="[item.id === activeId]">`. If you forget a value in the list, the page shows old data. Use it only for lists of a thousand rows or more, after measuring. **`v-once`** draws a part a single time.

### Long lists

Ten thousand rows are ten thousand sets of elements, and that is slow in any framework. Show pages, or use **virtual scrolling**: only the visible rows exist, and an empty space above and below keeps the scroll bar right.

```javascript
function windowOf(scrollTop, height, rowHeight, count, extra = 2) {
  const from = Math.max(0, Math.floor(scrollTop / rowHeight) - extra);
  const to = Math.min(
    count,
    Math.ceil((scrollTop + height) / rowHeight) + extra,
  );
  return { from, to, before: from * rowHeight, after: (count - to) * rowHeight };
}

console.log(windowOf(0, 300, 30, 10000));
console.log(windowOf(3000, 300, 30, 10000));
```

Output:
```text
{ from: 0, to: 12, before: 0, after: 299640 }
{ from: 98, to: 112, before: 2940, after: 296640 }
```

A dozen rows exist in place of ten thousand. In a project, take a library, because rows of different heights are difficult. Remember that the browser's own search on the page finds only rows that exist.

### Large data

A deep `ref` creates a proxy for each object that is read. For a table of 50,000 entries that comes from the server and is only replaced as a whole, use `shallowRef`. Change it then only with a new array.

A calculation of 200 ms blocks the page, whatever Vue does. Move it into a **Web Worker**, or do it on the server.

### Frequent events

Scrolling and mouse moves fire many times per second. If each one sets a ref that the template uses, the component is drawn each time. Set the ref only when something visible changes, for example `isScrolled.value = window.scrollY > 100`, which mostly sets the same value and so does nothing. For a request while typing, wait for a pause.

### Memory

An app that gets slower through the day keeps things that it should let go: listeners on `window`, timers, objects of chart libraries, a store list that only grows, `<KeepAlive>` without `max`. Open and close one page ten times, take a memory snapshot before and after, and see what remains.

### Exercise

A page has a search field, a table with 3000 rows, and `<TableRow :row="row" :selected-ids="selectedIds" />`. The template contains `v-for="row in filterRows(rows)"`. Typing and selecting are slow. Name three improvements in the order of their effect.

### Solution

1. Show fewer rows, with pages or virtual scrolling. This helps with everything: first display, typing and selecting.
2. Pass `:is-selected="selectedIds.has(row.id)"` with a `Set`, and not the whole list. Then a selection updates one row and not 3000.
3. Replace `filterRows(rows)` with a computed value, so that it does not run at each update, and wait for a pause of about 150 ms while typing.

After each step, measure again. Perhaps the first one is enough.

### Key points

- Measure first, and separate slow start from slow reaction.
- Pass each child only what it needs, so that few props change.
- Lazy routes and async components make the first download smaller.
- Show only visible rows of long lists.
- `shallowRef` avoids deep proxies for large data that is replaced as a whole.

### Questions

Question: A click on one row updates all 1000 rows. How do you find and fix the reason?
Answer: The DevTools show the updated components. Usually each row gets a prop that changes for all, such as the active id or a new object. I pass a value that changes only for the affected rows, such as is-active.

Question: What does v-memo do, and what is its danger?
Answer: It skips the update of a part as long as the values in its list stay equal. If the part uses another value that is not listed, the page shows old data. I use it only for very long lists after measuring.

Question: How do you reduce the size of the first download?
Answer: Lazy routes, async components for heavy parts, a look at the bundle with an analyzer, smaller or fewer libraries, and imports of single functions. Then I set a limit in the automatic checks so that it does not grow again.

Question: The app gets slower the longer it is open. What do you suspect?
Answer: A leak. Something started in a component is not stopped: listeners, timers, chart objects, or a store list or KeepAlive that keeps growing. I repeat an action, compare memory snapshots and look for objects that should be gone.
