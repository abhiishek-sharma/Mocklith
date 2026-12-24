---
title: Components and reactivity
level: basic
---

## What Svelte is and your first component
A web page that changes has two jobs. It must hold the data, and it must keep the page in step with that data. If you do the second job by hand with `document.querySelector`, you soon forget a place that needs an update. **Svelte** does this second job for you. You describe how the page looks for the data you have, and Svelte changes the page when the data changes.

Svelte is a **compiler**. That is a program that reads your source files and writes other code from them. You write files that end in `.svelte`. When you build the project, the compiler turns each one into a normal JavaScript module. The browser never sees the `.svelte` file. Your app also contains a small runtime library, which holds the shared code that all components need.

You should know basic HTML, CSS and JavaScript before you start, including functions, arrays, modules and promises.

### Creating a project

You need Node.js. This command asks a few questions and creates a folder:

```bash
npx sv create my-app
cd my-app
npm install
npm run dev
```

`sv` is the command line tool of Svelte. It creates a **SvelteKit** project. Svelte itself is only for components. SvelteKit is the framework around it, with pages, routing and a server. The dev server is started by **Vite**, a build tool. It shows the address to open and updates the browser when you save a file.

```text
my-app/
  src/
    app.html            the outer HTML page
    lib/                your own components and helpers
    routes/
      +page.svelte      the page at /
  static/               files that are served as they are
  svelte.config.js      settings of Svelte and SvelteKit
  vite.config.js        settings of the build tool
```

Everything in `src/lib` can be imported with the short path `$lib`, from any depth of folders.

### The three parts of a component

A **component** is a piece of the page with its own logic, markup and styles. All three live in one file, and all three are optional.

```svelte
<script>
  let name = 'Mina';
  let guests = 3;
</script>

<h1>Hello {name}</h1>
<p class="info">You invited {guests} people, so buy {guests + 1} plates.</p>

<style>
  .info {
    color: darkgreen;
  }
</style>
```

- The `<script>` part is JavaScript. It runs once for each copy of the component that is created.
- The markup is HTML with additions. Curly braces hold any JavaScript **expression**, which is code that has a value. Svelte puts that value into the page as text.
- The `<style>` part is CSS. It applies only to this component, so `.info` in another file is not touched.

For TypeScript, write `<script lang="ts">`. The rest of this course uses plain JavaScript to stay short.

### Using one component in another

Save a component as `src/lib/Badge.svelte`. Its file is a module, and the component is the default export. The name must start with a capital letter when you use it, because Svelte reads lowercase tags as HTML elements.

```svelte
<script>
  import Badge from '$lib/Badge.svelte';
</script>

<h1>Team</h1>
<Badge />
<Badge />
```

Each `<Badge />` is a separate **instance**. The script of `Badge` runs twice here, and the two copies share no variables.

### Attributes

Braces work in attributes too. When the name of the attribute and the name of the variable are the same, there is a short form.

```svelte
<script>
  let src = '/logo.png';
  let busy = true;
</script>

<img {src} alt="Company logo" />
<button disabled={busy}>Save</button>
<a href="/users/{42}">Profile</a>
```

`disabled={false}` removes the attribute. This matters, because in HTML the mere presence of `disabled` turns a button off. For most other attributes, `null` and `undefined` remove them.

### Common first mistakes

- Text in braces is always shown as text. If a string holds `<b>`, the user sees the letters `<b>`. This protects you from injected code.
- A component file can hold several top level elements. You do not need one outer `div`.
- The compiler prints warnings, for example for an image without `alt`. Read them. They point at real problems for people who use a screen reader.

### Exercise

Create a component `Price.svelte` with two variables, `net = 80` and `taxPercent = 25`. Show the net price, the tax and the total in a list. Make the total bold with a style rule that is scoped to the component.

### Solution

```svelte
<script>
  let net = 80;
  let taxPercent = 25;
</script>

<ul>
  <li>Net: {net}</li>
  <li>Tax: {(net * taxPercent) / 100}</li>
  <li class="total">Total: {net + (net * taxPercent) / 100}</li>
</ul>

<style>
  .total {
    font-weight: bold;
  }
</style>
```

It shows 80, 20 and 100. The tax is calculated twice. The lesson on derived values shows how to name such a result once.

### Key points

- Svelte compiles `.svelte` files to JavaScript modules at build time.
- A component has a script, markup and styles in one file, and its styles are scoped to it.
- Braces hold any expression, and its value is shown as safe text.
- Svelte is the component language, and SvelteKit is the app framework around it.

### Questions

Question: What does it mean that Svelte is a compiler?
Answer: Svelte reads your component files at build time and writes JavaScript modules that create and update the page. The browser gets this output and a small runtime, not the .svelte files. Because the compiler sees the markup, it knows in advance which parts of the page depend on which values.

Question: What is the difference between Svelte and SvelteKit?
Answer: Svelte is the language and runtime for components. SvelteKit is a framework that uses it and adds routing, server rendering, data loading, form handling and builds for different hosts. You can use Svelte alone, for example for a widget inside an existing page.

Question: Two components both have a rule for the class title. Do they affect each other?
Answer: No. Svelte adds a generated class to the elements and rules of each component, so a rule matches only elements written in that component. A global rule must be asked for, with :global or a normal stylesheet.

## Markup: conditions, lists and waiting
Plain HTML has no "if" and no "repeat". Svelte adds **blocks** for this. A block opens with `{#`, continues with `{:` and closes with `{/`.

### Showing something only sometimes

```svelte
<script>
  let { order } = $props();
</script>

{#if order.status === 'paid'}
  <p>Thank you. We are packing your order.</p>
{:else if order.status === 'open'}
  <p>Please pay {order.total} to continue.</p>
{:else}
  <p>This order was cancelled.</p>
{/if}
```

The line with `$props()` receives values from outside. A later lesson explains it. For now, read it as "the caller gives this component an order".

When the condition becomes false, Svelte removes the elements from the page and destroys the components inside. Their state is lost. If you only want to hide something and keep its state, leave it in the page and use the `hidden` attribute or CSS.

### Repeating for each item

```svelte
<ul>
  {#each products as product, index (product.id)}
    <li>{index + 1}. {product.name}</li>
  {:else}
    <li>No products found.</li>
  {/each}
</ul>
```

`index` is optional and starts at 0. The `{:else}` part is shown for an empty list. You can also take fields out directly: `{#each products as { id, name } (id)}`.

The part in round brackets is the **key**. It tells Svelte which item is which. Think of a list of three rows, each with a text field. Now the first item is removed.

- With a key, Svelte sees that item 1 is gone. It removes the first row. The other rows keep their elements, their focus and their typed text.
- Without a key, Svelte goes by position. It gives row 1 the data of item 2, row 2 the data of item 3, and removes the last row. Text that Svelte does not control, such as something typed into a field without a binding, stays in the wrong row.

Use a real id from the data as the key. The index is no better than no key, because it is the position again. Two items with the same key are an error.

### Waiting for a promise

A **promise** stands for a value that arrives later. The await block shows each of its three phases.

```svelte
<script>
  async function loadWeather() {
    const response = await fetch('/api/weather');
    if (!response.ok) throw new Error('The weather service did not answer.');
    return response.json();
  }

  let weather = loadWeather();
</script>

{#await weather}
  <p>Loading...</p>
{:then data}
  <p>{data.city}: {data.degrees} degrees</p>
{:catch error}
  <p role="alert">{error.message}</p>
{/await}
```

If you leave out `{:catch}`, a failure shows nothing. Always decide what the user should see. In a SvelteKit app, most data comes from load functions instead, which you meet in the lesson on loading data.

### Smaller tags

| Syntax | Purpose |
|---|---|
| `{#key value}...{/key}` | destroy and create the content again when the value changes |
| `{@const x = ...}` | name a value inside a block |
| `{@html text}` | insert a string as real HTML |
| `{@render part()}` | show a snippet, explained in the lesson on props |
| `<!-- text -->` | a comment, not shown |

`{@const}` is allowed as a direct child of a block. It is handy in lists:

```svelte
{#each lines as line (line.id)}
  {@const total = line.price * line.count}
  <p>{line.name}: {total}</p>
  {#if total > 100}<p>Free delivery</p>{/if}
{/each}
```

> `{@html}` does not clean the string. If any part of it comes from a user, an attacker can put a script handler in it that runs for everybody who opens the page. Clean such text with a well-tested sanitizer library first, or show it as text.

### Classes and styles that depend on data

The `class` attribute accepts a string, an array or an object. In an object, each key is a class name, and its value decides if it is set.

```svelte
<li class={['row', { done: task.done, late: task.isLate }]}>
  {task.title}
</li>
<div style:width="{percent}%" style:--accent={color}></div>
```

`style:width` sets one CSS property. It also works for custom properties, such as `--accent`. In older code you will see `class:done={task.done}`, which means the same as the object form for one class.

### Exercise

Write the markup for a list of messages, each with `id`, `from`, `text` and `unread`. Show "Inbox is empty" if there are none. Unread messages get the class `unread`, and a text longer than 40 characters is cut and followed by three dots.

### Solution

```svelte
<script>
  let { messages } = $props();
</script>

<ul>
  {#each messages as message (message.id)}
    {@const long = message.text.length > 40}
    <li class={{ unread: message.unread }}>
      <strong>{message.from}</strong>
      {long ? message.text.slice(0, 40) + '...' : message.text}
    </li>
  {:else}
    <li>Inbox is empty</li>
  {/each}
</ul>
```

The key is the id, so a new message at the top does not disturb the rows below it.

### Key points

- Blocks open with `{#`, continue with `{:` and close with `{/`.
- An if block destroys its content when it is false, and the state inside is lost.
- Give each list item a key from the data, never the index.
- `{@html}` inserts raw HTML, so never give it text from users that was not cleaned.

### Questions

Question: Why should an each block have a key?
Answer: The key lets Svelte match old and new items by identity instead of position. When items are added, removed or sorted, the right elements move and keep their focus, typed text and component state. Without a key, rows are reused by position and such state can end up at the wrong item.

Question: What is the danger of {@html}?
Answer: It inserts the string into the page as HTML without cleaning it. If the string contains user input, an attacker can inject code that runs in the browser of other users, which is cross-site scripting. Normal braces are safe, because they insert text.

Question: A tab panel loses what the user typed when they switch tabs. The panels are inside if blocks. What happens?
Answer: When the condition becomes false, Svelte destroys the panel and its state. Either keep the state in the parent, so that the panel receives it again, or keep all panels in the page and hide the inactive ones with the hidden attribute.

## State and derived values with runes
In the first lesson the variables never changed. Now the page must react. Svelte uses **runes** for this. A rune is a special word that starts with a dollar sign and looks like a function call. The compiler understands it, so you never import it.

### Values that change

```svelte
<script>
  let count = $state(0);
</script>

<button onclick={() => (count += 1)}>
  Clicked {count} times
</button>
```

`$state(0)` says: this variable starts at 0, and the page depends on it. After that you use `count` like any other variable. You read it, and you assign to it. There is no setter function. The compiler turns the read and the write into small function calls that keep track of who uses the value.

`onclick` is a normal attribute that holds a function. Give Svelte the function, and do not call it. `onclick={save()}` would call `save` while the page is being built.

A plain `let count = 0` can still be changed, but the page does not notice. The compiler warns you when you change a variable that the markup uses and that is not state.

### Objects and arrays

If you put an array or a plain object into `$state`, you can change it in place.

```svelte
<script>
  let tasks = $state([
    { id: 1, title: 'Buy paint', done: false },
    { id: 2, title: 'Call Omar', done: true },
  ]);

  function add(title) {
    tasks.push({ id: crypto.randomUUID(), title, done: false });
  }
</script>

{#each tasks as task (task.id)}
  <button onclick={() => (task.done = !task.done)}>
    {task.done ? 'Done' : 'Open'}: {task.title}
  </button>
{/each}
<button onclick={() => add('New task')}>Add</button>
```

`push` and `task.done = ...` update the page, and only the parts that show the changed field do any work. This is called **deep state**. Svelte wraps the array in a **proxy**, an object that stands in front of another one and notices each read and write.

Deep state covers arrays and plain objects. It does not cover instances of your own classes, or a `Map` or `Set`. For these, the module `svelte/reactivity` offers `SvelteMap`, `SvelteSet` and a few more.

### Values that follow from others

Do not store what you can calculate. `$derived` describes a value by its formula.

```svelte
<script>
  let price = $state(12);
  let count = $state(1);
  let total = $derived(price * count);
  let shipping = $derived(total > 50 ? 0 : 5);
</script>

<p>{total} plus {shipping} for shipping</p>
<button onclick={() => (count += 1)}>One more</button>
```

`total` is always right, whoever changes `price` or `count`. If you made it a second `$state`, every place that changes the count would have to remember to update it, and one day somebody forgets.

A derived value is **lazy** and **cached**. Svelte marks it as old when something it used has changed. It calculates it again only when somebody reads it. If the new result is equal to the old one, whatever depends on it does not run.

If the calculation needs several lines, pass a function to `$derived.by`:

```svelte
<script>
  let scores = $state([4, 9, 7]);

  let summary = $derived.by(() => {
    if (scores.length === 0) return { best: 0, average: 0 };
    const sum = scores.reduce((a, b) => a + b, 0);
    return { best: Math.max(...scores), average: sum / scores.length };
  });
</script>
```

A formula must not change state. Svelte stops with an error if you try.

### Where the link gets lost

Svelte tracks **reads that happen while the page or a formula is being calculated**. If you copy a value out, you have an ordinary value.

```svelte
<script>
  let user = $state({ name: 'Mina', city: 'Pune' });
  let { city } = user;                  // a copy, stays 'Pune'
  let place = $derived(user.city);      // follows the change
</script>
```

This is no fault of Svelte. JavaScript itself copies a number or a text when you assign it. Think of `city` as a photo and of `place` as a window. The same thing happens when you pass `user.city` to a normal function: it receives the text of that moment.

### Exercise

Build a shopping cart component with an array of lines `{ id, name, price, count }`. Each line has buttons to add and remove one piece. Show the number of pieces and the total. Below the total, say "Cart is empty" when there are no pieces.

### Solution

```svelte
<script>
  let lines = $state([
    { id: 1, name: 'Tea', price: 4, count: 2 },
    { id: 2, name: 'Cup', price: 7, count: 1 },
  ]);
  let pieces = $derived(lines.reduce((sum, l) => sum + l.count, 0));
  let total = $derived(lines.reduce((sum, l) => sum + l.count * l.price, 0));
</script>

{#each lines as line (line.id)}
  <p>
    {line.name}: {line.count}
    <button onclick={() => (line.count += 1)}>Add</button>
    <button disabled={line.count === 0} onclick={() => (line.count -= 1)}>
      Remove
    </button>
  </p>
{/each}
<p>{pieces} pieces, {total} in total</p>
{#if pieces === 0}<p>Cart is empty</p>{/if}
```

It starts with 3 pieces and a total of 15. Only `lines` is state. The other two values follow from it.

### Key points

- `$state` makes a variable reactive, and you read and assign it like a normal one.
- Arrays and plain objects in `$state` can be changed in place, with `push` or a field assignment.
- Use `$derived` for everything that can be calculated from other state.
- Copying a field into a variable gives you the value of that moment, not a live link.

### Questions

Question: Why is $derived better than a second $state that you update by hand?
Answer: A derived value follows its formula, so it can never be out of date. With a copy, each place that changes the source must also update the copy, and one forgotten place gives a wrong page. Derived values are also calculated only when needed.

Question: You change a variable in a click handler, but the page stays the same. What do you check?
Answer: First, is the variable declared with $state? A plain let is not reactive. Second, is the page showing a copy that was taken out of the state, for example by destructuring? Third, is the value a class instance, Map or Set, which $state does not wrap?

Question: Can you use push on an array in $state?
Answer: Yes. Svelte wraps arrays and plain objects in a proxy that notices changes, so push, splice and field assignments all update the page. With $state.raw there is no proxy, and you must assign a new array.

Question: When is a derived value calculated?
Answer: It is calculated when somebody reads it and one of the values it used has changed since the last time. In between, the stored result is returned. If nobody reads it, the formula does not run.

## Props, callbacks and snippets
A page is a tree of components. They need to talk: a parent gives data to a child, a child reports what the user did, and sometimes the parent decides how a part of the child looks. Svelte has one tool for each of these.

### Data goes down through props

A **prop** is a value that the parent passes like an attribute. The child receives all of them from `$props()`.

```svelte
<!-- Avatar.svelte -->
<script>
  let { name, size = 40, ...rest } = $props();
  let initial = $derived(name.slice(0, 1).toUpperCase());
</script>

<span style:width="{size}px" style:height="{size}px" {...rest}>
  {initial}
</span>
```

`size = 40` is a **fallback**, used when the parent gives nothing or `undefined`. `...rest` collects all other props, and `{...rest}` spreads them on the element. So the parent can add a `title` or a `class` without a change in `Avatar`.

```svelte
<Avatar name="Mina" />
<Avatar name={user.name} size={64} title="Your profile" />
```

Props follow the parent. When `user.name` changes, the child updates. That is why `initial` must be `$derived`. A plain `let initial = name.slice(0, 1)` runs once, when the component is created, and then stays old. The compiler warns about this.

Treat props as read-only. The child may give a prop a new value for itself for a moment, for example for a preview, but this does not reach the parent, and the next change by the parent overwrites it. If the prop is a state object of the parent, changing its fields does work, but Svelte prints a warning in development: the child changes data that belongs to somebody else.

### Reports go up through callbacks

The child should not know what happens to a deleted item. It only says that the user asked for it. The parent passes a function for that.

```svelte
<!-- TaskRow.svelte -->
<script>
  let { task, onremove } = $props();
</script>

<li>
  {task.title}
  <button onclick={() => onremove(task.id)}>Remove</button>
</li>
```

```svelte
<!-- TaskList.svelte -->
<script>
  import TaskRow from './TaskRow.svelte';
  let tasks = $state([{ id: 1, title: 'Paint the door' }]);

  function remove(id) {
    tasks = tasks.filter((task) => task.id !== id);
  }
</script>

{#each tasks as task (task.id)}
  <TaskRow {task} onremove={remove} />
{/each}
```

A callback is a normal prop. The name is your choice. Many people start it with `on`. The rule behind this pattern is short: **the component that owns the state changes it**. Older Svelte code uses `createEventDispatcher` and `on:remove` for this job.

### Markup goes down through snippets

Sometimes the child should decide the frame, and the parent the content. Whatever you write between the tags of a component arrives as the prop `children`.

```svelte
<!-- Card.svelte -->
<script>
  let { title, children, actions } = $props();
</script>

<section>
  <h2>{title}</h2>
  {@render children?.()}
  {#if actions}
    <footer>{@render actions()}</footer>
  {/if}
</section>
```

`children` is a **snippet**, a piece of markup that you can call like a function. `{@render children?.()}` shows it, and the `?.` allows for a card without content. A parent can pass more snippets by name:

```svelte
<Card title="Delete account">
  <p>This cannot be undone.</p>
  {#snippet actions()}
    <button onclick={cancel}>Cancel</button>
    <button onclick={destroy}>Delete</button>
  {/snippet}
</Card>
```

A snippet can have parameters. So a table component can handle sorting and paging, while the parent draws each row:

```svelte
<DataTable rows={users}>
  {#snippet row(user)}
    <td>{user.name}</td>
    <td>{user.email}</td>
  {/snippet}
</DataTable>
```

Inside `DataTable`, `{@render row(item)}` in an each block draws the cells. You can also declare a snippet for use in the same file, to avoid writing the same markup twice. In older code you will see `<slot />`, which is the earlier form of the same idea.

### Three smaller patterns

- **A class from outside.** `class` is a normal prop, but it is a reserved word in JavaScript, so rename it: `let { class: extra, ...rest } = $props()`, and then `<span class={['avatar', extra]}>`. The parent can add a class without losing yours.
- **A component as a value.** A capitalized variable can hold a component. With `let Icon = $derived(done ? CheckIcon : ClockIcon)`, write `<Icon />`.
- **A component that contains itself.** For a tree of folders, a file can import itself and show `<Folder />` for each child. Make sure that an if block ends the chain at the leaves.

### Exercise

Write a component `Confirm.svelte` with the props `question`, `onyes`, `onno` and optional content. It shows the question, the content and two buttons. The label of the yes button can be changed and is "Yes" by default.

### Solution

```svelte
<script>
  let { question, onyes, onno, yesLabel = 'Yes', children } = $props();
</script>

<div role="group" aria-label={question}>
  <p>{question}</p>
  {@render children?.()}
  <button onclick={onyes}>{yesLabel}</button>
  <button onclick={onno}>No</button>
</div>
```

The component holds no state and makes no decision. It can be used for deleting, leaving a page or anything else, because the parent decides what the answers mean.

### Key points

- Props go down, and a child that needs a value based on a prop uses `$derived`.
- A child reports user actions by calling a function that it received as a prop.
- The component that owns the state is the one that changes it.
- Content between the tags arrives as the snippet `children` and is shown with `{@render}`.

### Questions

Question: How does a child component tell its parent that something happened?
Answer: The parent passes a function as a prop, such as onremove, and the child calls it with the data the parent needs. The parent then changes its own state, and the new values flow down again. Older code uses createEventDispatcher for the same purpose.

Question: A component calculates const label = name.toUpperCase() from a prop, and the label does not change when the prop does. Why?
Answer: The script of a component runs once, when the instance is created, so label holds the first value only. It must be declared with $derived, so that Svelte calculates it again when the prop changes.

Question: What is a snippet and when would you use one?
Answer: A snippet is a piece of markup that can be passed around and shown with a render tag, and it can take parameters. You use it when a component provides structure or logic, such as a dialog or a table, and the parent decides what the content looks like. The markup between a component's tags arrives as the snippet named children.

Question: What does ...rest in $props() give you?
Answer: It collects every prop that was not named. You can spread it on an element, so that callers can set attributes such as title, id or aria labels on a wrapper component without a change to it.
