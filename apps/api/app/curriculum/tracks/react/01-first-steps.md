---
title: First steps with React
level: basic
---

## What React does and your first app
A web page is a tree of elements that the browser calls the **DOM**. With plain JavaScript you change that tree step by step: find the list, create a row, insert it, update the counter, hide the empty message. This works for a small page. In a larger one, ten different events can change the same counter, and one forgotten step leaves the screen showing something that is no longer true.

React turns the work around. You write functions that say what the screen should look like **for the present data**. When the data changes, React calls your functions again, compares the new description with the last one, and changes only the parts of the page that differ. You describe the result, and React works out the steps. This style is called **declarative**.

React is a library for the user interface only. It does not decide how you load data, how you move between pages or how you style things. You add those pieces yourself, or you use a framework that includes them, such as Next.js.

### Two packages

- `react` holds the core: components, state and the other tools you will learn. It knows nothing about browsers.
- `react-dom` draws the result into a web page. Other packages draw somewhere else, for example React Native for phone apps.

### Creating a project

You need Node.js. Browsers do not understand the syntax that React code uses, so a **build tool** translates your files. Vite is a common choice for an app that runs only in the browser.

```bash
npm create vite@latest my-shop -- --template react
cd my-shop
npm install
npm run dev
```

The last command starts a development server and prints an address on your own computer. Open it, and each time you save a file the page updates.

```text
index.html          the only HTML page, with an empty div
src/main.jsx        starts React
src/App.jsx         your first component
package.json        packages and commands
vite.config.js      settings of the build tool
```

### How the first page appears

`index.html` contains `<div id="root"></div>` and loads `src/main.jsx`:

```jsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

`createRoot` takes over the empty element. From now on React owns everything inside it, so you should not change that part with your own DOM code. `render` tells React which component stands at the top. `App` is a function in its own file:

```jsx
export default function App() {
  const product = "Green tea";
  const stock = 12;
  return (
    <main>
      <h1>{product}</h1>
      <p>{stock} packs left</p>
    </main>
  );
}
```

The part that looks like HTML is called **JSX**. The curly braces put a JavaScript value into it. The next lesson explains it in full.

### Strict Mode

`StrictMode` adds checks while you develop and does nothing in production. It calls your components twice and runs each effect one extra time, so that hidden mistakes show up early. If a `console.log` in a component appears twice, this is the reason. Do not remove it. Code that breaks when it runs twice has a bug that users will meet later.

### Building for production

`npm run build` writes a folder named `dist` with small, optimized files. Any web server can deliver them, because they are plain HTML, CSS and JavaScript. `npm run preview` lets you look at that result on your computer. Always measure speed on this build. The development version is much slower on purpose.

### When React is a good choice

React pays off when a page has much state: filters, forms, live data, parts that depend on each other. For a page of text with one menu, plain HTML and a few lines of JavaScript are faster to load and easier to keep.

### Exercise

Create the project and change `App` so that it shows your name in an `h1`, and below it the sum of two constants `a` and `b` in a sentence such as "3 plus 4 is 7". Do not write the 7 yourself.

### Solution

```jsx
export default function App() {
  const name = "Sofia";
  const a = 3;
  const b = 4;
  return (
    <main>
      <h1>{name}</h1>
      <p>
        {a} plus {b} is {a + b}
      </p>
    </main>
  );
}
```

Any JavaScript expression can stand inside the braces, so `{a + b}` is calculated each time the component runs.

### Key points

- You describe the screen for the present data, and React makes the needed changes to the page.
- `react` is the core, and `react-dom` draws into the browser.
- `createRoot(element).render(<App />)` starts an app, and React then owns that element.
- Strict Mode runs components and effects an extra time in development to reveal mistakes.

### Questions

Question: What problem does React solve compared with changing the DOM by hand?
Answer: By hand you must write every step that brings the page from one state to the next, and a forgotten step leaves the screen wrong. In React you describe the screen for the present data, and React finds and applies the differences. The screen then always follows from the data.

Question: What is the difference between the packages react and react-dom?
Answer: react contains components, state and hooks and does not know where the result is shown. react-dom is the renderer for browsers and has createRoot. The split lets the same core draw to other places, such as phone apps.

Question: A console.log in your component prints twice in development. Is that a bug?
Answer: Usually not. Strict Mode calls components twice in development to find code that is not pure. It does not happen in the production build. If the double call breaks something, your component changes data outside itself and should be fixed.

Question: Is React a framework?
Answer: React is a library for building user interfaces. It has no built-in routing, data loading or project structure. Frameworks such as Next.js are built on top of it and add those parts.

## JSX: markup inside JavaScript
A component has to say which elements it wants. You could do that with function calls, but nested calls are hard to read. **JSX** is an extension of JavaScript that lets you write the same thing in the shape of HTML. The build tool turns it into function calls before the browser sees it.

```jsx
const label = <p className="note">Ready</p>;

// What the build tool makes of it, in simplified form:
const same = createElement("p", { className: "note" }, "Ready");
```

The call returns a small plain object called a **React element**. It holds the type (`"p"`), the attributes and the content. It is not a DOM element, and creating it does not touch the page. It is only a description, which is why it is cheap to make again and again.

Newer build tools call a function named `jsx` from `react/jsx-runtime` and add the import themselves. So you do not need `import React from "react"` at the top of each file, although older code has it.

### Curly braces open a door to JavaScript

Inside JSX, `{ }` holds one **expression**, which is anything that gives a value: a variable, a calculation, a function call, a ternary. Statements such as `if` and `for` do not give a value, so they cannot stand there.

```jsx
function Invoice() {
  const customer = { name: "Ravi", vip: true };
  const cents = 1999;
  return (
    <section title={`Invoice for ${customer.name}`}>
      <h2>{customer.name.toUpperCase()}</h2>
      <p>Total: {(cents / 100).toFixed(2)} EUR</p>
      <img src="/stamp.png" alt="Paid" width={80} />
    </section>
  );
}
```

An attribute takes a string in quotes or an expression in braces, never both. `title="{name}"` would show the braces as text.

### Rules that differ from HTML

- **Return one root.** A component returns one value, so several elements need a parent. If you do not want an extra `div` in the page, use a **fragment**: `<>...</>`.
- **Close every tag.** Write `<br />`, `<input />` and `<img />`.
- **Use camelCase names.** Most attributes follow the DOM property: `onClick`, `tabIndex`, `maxLength`. Names that start with `aria-` and `data-` keep their dashes.
- **Two names change** because the words mean something in JavaScript: `class` becomes `className`, and the `for` of a label becomes `htmlFor`.
- **`style` takes an object**, with camelCase names. A number means pixels for most properties.

```jsx
function Alert() {
  return (
    <>
      <label htmlFor="mail">Email</label>
      <input id="mail" className="wide" />
      <p style={{ color: "crimson", marginTop: 8 }}>This field is required</p>
    </>
  );
}
```

The double braces are not special. The outer pair opens JavaScript, and the inner pair is an object.

### What braces show

| Value in braces | What appears |
|---|---|
| string or number | the text |
| `true`, `false`, `null`, `undefined` | nothing |
| an array | each item, one after the other |
| a React element | the element |
| a plain object or a Date | an error: objects are not valid as a React child |

The last row is a very common error message. You usually see it when you wrote `{user}` and wanted `{user.name}`, or when a date needs formatting into text first.

### Text is safe by default

React puts strings into the page as text. If a user typed `<script>`, those characters are shown and nothing runs. The exception is the attribute `dangerouslySetInnerHTML`, which inserts real HTML. Its long name is a warning. The lesson on security returns to it.

### Whitespace

A line break between two tags disappears. A space inside one line stays. When two inline elements stand on separate lines and need a space between them, write `{" "}` at the end of the first line.

### Exercise

This component has five mistakes. Find and repair them.

```jsx
function Card() {
  const user = { name: "Ana" };
  return (
    <h2 class="title">{user}</h2>
    <img src="/ana.png">
    <p style="color: gray">Member</p>
  );
}
```

### Solution

```jsx
function Card() {
  const user = { name: "Ana" };
  return (
    <>
      <h2 className="title">{user.name}</h2>
      <img src="/ana.png" alt="" />
      <p style={{ color: "gray" }}>Member</p>
    </>
  );
}
```

There was no single root, `class` should be `className`, an object was shown as text, `img` was not closed, and `style` was a string. The image also gets an `alt`, which is empty here because the name already stands next to it.

### Key points

- JSX compiles to function calls that return plain objects, called React elements.
- Braces hold an expression, never a statement.
- Return one root, and use a fragment when you want no extra element.
- `null`, `undefined` and booleans show nothing, and a plain object causes an error.
- Strings are inserted as text, so markup in user data does not run.

### Questions

Question: What does JSX become, and what is a React element?
Answer: The build tool compiles JSX to calls of createElement or jsx. The call returns a React element, a plain object with a type, props and children. It describes what should be on the page and is not a DOM node.

Question: Why can you not write an if statement inside JSX braces?
Answer: The braces are compiled into an argument of a function call, and an argument must be an expression with a value. An if statement has none. Use a ternary or &&, or decide before the return and put the result in a variable.

Question: You see the error "Objects are not valid as a React child". What do you look for?
Answer: Somewhere a plain object is placed in braces, for example a whole user, a Date or an error object. Show one of its fields, format it as text, or map over it if it should be a list.

Question: What is a fragment and when do you use it?
Answer: A fragment, written <>...</> or <Fragment>, groups several elements without adding one to the page. It is useful when an extra div would break the layout or invalid HTML would result, such as inside a table. The long form can also carry a key in a list.

## Components and props
A **component** is a function that returns what to show. You use it like a tag. A screen made of components is easier to read, and each piece can be used again and tested alone.

```jsx
function PriceTag({ amount, currency = "EUR" }) {
  return (
    <strong>
      {amount.toFixed(2)} {currency}
    </strong>
  );
}

export default function ProductCard() {
  return (
    <article>
      <h2>Kettle</h2>
      <PriceTag amount={39.9} />
      <PriceTag amount={44} currency="USD" />
    </article>
  );
}
```

`PriceTag` appears twice with different data. The names after the tag are its **props**, short for properties. React collects them into one object and passes it as the first argument. The function above takes that object apart with destructuring and gives `currency` a default. The default is used when the prop is missing or `undefined`, but not when it is `null`.

### Names start with a capital letter

React looks at the first letter. `<priceTag />` is read as an unknown HTML tag, and your function is never called. `<PriceTag />` is read as the variable `PriceTag`.

### Passing values

A string can stand in quotes. Everything else goes in braces: numbers, booleans, arrays, objects, functions, even elements.

```jsx
<ProductCard
  name="Kettle"
  price={39.9}
  tags={["kitchen", "new"]}
  featured
  onBuy={() => addToCart("kettle")}
/>
```

`featured` alone means `featured={true}`. To pass every field of an object as a prop, write `<ProductCard {...product} />`. Use this with care. The reader can no longer see which props arrive, and fields that you did not mean to pass go along.

### Children

What you write between the tags arrives as the prop `children`. This lets a component be a frame that does not know its content.

```jsx
function Panel({ title, footer, children }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {children}
      {footer && <footer>{footer}</footer>}
    </section>
  );
}

function Checkout() {
  return (
    <Panel title="Your order" footer={<a href="/help">Need help?</a>}>
      <p>2 items</p>
      <PriceTag amount={84} />
    </Panel>
  );
}
```

`footer` shows that you can pass elements through any prop. Building large components from small ones in this way is called **composition**. React code uses composition and not class inheritance.

### Props are read-only

A component must never change its props. The data belongs to the parent. If you write `props.price = 0`, React in development has frozen the object and you get an error. If you change an array inside the props, no error appears, but you have changed the parent's data behind its back.

When a child wants something to change, the parent passes a function, and the child calls it. So data goes down through props, and events go up through function calls. You can find the owner of any value by following the tree upward.

### Components must be pure

React may call your function at any time, and more often than you expect. For the same input it must return the same result and change nothing outside itself. Such a function is called **pure**.

```jsx
let row = 0;
function BadRow() {
  row = row + 1; // changes something outside
  return <li>Row {row}</li>;
}

function GoodRow({ number }) {
  return <li>Row {number}</li>;
}
```

Creating and changing new local arrays or objects during the call is fine, because nobody else can see them. Requests, timers and changes to the page do not belong here. They go into event handlers and effects, which later lessons explain.

### Files

Put a component in a file with its name, and export it. Small helpers that only one component uses can stay in the same file. Always define components at the top level of a file. A component that is defined inside another one is a new function on every render, so React throws away its content each time.

### Exercise

Write `Badge({ children, tone })`. It shows its children in a `span` with the class `badge badge-info`, where the second part comes from `tone`, and `info` is the default. Use it twice.

### Solution

```jsx
function Badge({ children, tone = "info" }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

function Status() {
  return (
    <p>
      <Badge>New</Badge> <Badge tone="danger">Sold out</Badge>
    </p>
  );
}
```

The component decides how a badge looks, and the caller decides what it says.

### Key points

- A component is a function with a capital first letter that receives one props object.
- `children` is the content between the tags, and any prop can hold elements.
- Props are read-only. A child asks for a change by calling a function from its parent.
- Rendering must be pure: same input, same result, no changes outside.
- Define components at the top level of a file, never inside another component.

### Questions

Question: What are props, and can a component change them?
Answer: Props are the inputs that a parent gives to a component, collected in one object. They are read-only for the child. If something must change, the parent keeps the data in its state and passes a function that the child calls.

Question: What does it mean that a component must be pure?
Answer: For the same props, state and context it returns the same result, and it changes nothing that existed before the call. React relies on this, because it may call a component twice, pause it or throw a result away.

Question: How do you give a prop a default value, and when is it used?
Answer: Use a default in the destructuring, as in ({ size = 10 }). It applies when the prop is missing or undefined. If the parent passes null or 0, the default is not used.

Question: What is composition in React?
Answer: It means building components out of other components, often by passing elements as children or as other props. A frame such as a panel does not need to know its content. It replaces the class inheritance that other systems use to share a layout.

## Conditional content, lists and keys
Most screens show different things for different data: a message when a cart is empty, a row for each item, a button only for some users. JSX has no special syntax for this. You use plain JavaScript.

### Showing something or not

Four forms cover nearly every case.

```jsx
function OrderStatus({ order, isAdmin }) {
  if (!order) return <p>No order found</p>;

  let note = null;
  if (order.items > 10) note = <p>Large order, please allow extra time</p>;

  return (
    <section>
      <h2>{order.paid ? "Paid" : "Waiting for payment"}</h2>
      {isAdmin && <button>Refund</button>}
      {note}
    </section>
  );
}
```

- An **early return** handles a whole different screen.
- A **variable** set by `if` keeps longer conditions out of the JSX.
- A **ternary** chooses between two things.
- `&&` shows one thing or nothing.

If you return `null`, the component shows nothing. It still exists and keeps its state.

### The zero trap

`a && b` gives `a` when `a` is falsy. React shows nothing for `false`, but the number `0` is a value and appears on the page.

```jsx
{messages.length && <Inbox />}       {/* shows 0 when empty */}
{messages.length > 0 && <Inbox />}   {/* correct */}
```

Make the left side a real boolean.

### Turning an array into elements

`map` turns each piece of data into an element, and React shows the array.

```jsx
function TaskList({ tasks }) {
  const open = tasks.filter((task) => !task.done);
  if (open.length === 0) return <p>All done</p>;
  return (
    <ul>
      {open.map((task) => (
        <li key={task.id}>
          <input type="checkbox" /> {task.title}
        </li>
      ))}
    </ul>
  );
}
```

A `{` after the arrow would start a function body, and you would then need `return`. A forgotten `return` gives an empty list without any error.

### What a key is for

Each element in an array needs a **key**, a string or number that identifies it among its siblings. Without one, React warns in the console.

Imagine the list before and after a change. Three rows became two. Which one was removed? React cannot see that by looking at positions. With keys it can: the key that is missing was removed, a new key was added, and the same key in another place has moved. React then keeps the right DOM element, with its typed text, focus and state, for each item.

### Good and bad keys

Use an id from your data, such as a database id. If items are created in the browser, make the id once, at the moment of creation, for example with `crypto.randomUUID()`.

The **array index** is the usual mistake. It is what React uses when you give no key. Look at a list of three rows where each has a text field, and the user typed "urgent" next to the first one. Then the first item is deleted.

| Key | What happens to the typed text |
|---|---|
| index | key 0 still exists, so "urgent" now stands next to the wrong item |
| `task.id` | the element with that id is removed together with its text |

The index is acceptable only when the list never changes its order, nothing is inserted or removed except at the end, and rows hold no state or input.

`key={Math.random()}` is worse. Every render has new keys, so React deletes and rebuilds all rows, and inputs lose their text and focus.

### Three rules about keys

- Keys must be unique among siblings, not in the whole page.
- The key belongs on the outermost element inside `map`. If the row is its own component, write `<Row key={task.id} task={task} />`, not a key inside `Row`.
- The component cannot read its key as a prop. If it needs the id, pass it a second time under another name.

When each item produces several elements, use the long form of a fragment, because `<>` cannot have a key:

```jsx
import { Fragment } from "react";

function Glossary({ words }) {
  return (
    <dl>
      {words.map((word) => (
        <Fragment key={word.id}>
          <dt>{word.name}</dt>
          <dd>{word.meaning}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
```

### Exercise

Write `Cart({ items })`. Each item has `id`, `name`, `price` and `count`. Show "Your cart is empty" without items. Otherwise show a row per item, the word "last one" when the count is 1, and the total below the list.

### Solution

```jsx
function Cart({ items }) {
  if (items.length === 0) return <p>Your cart is empty</p>;
  const total = items.reduce((sum, item) => sum + item.price * item.count, 0);
  return (
    <>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            {item.name} x {item.count}
            {item.count === 1 && <em> last one</em>}
          </li>
        ))}
      </ul>
      <p>Total: {total}</p>
    </>
  );
}
```

The total is calculated from the items while rendering. It needs no place of its own.

### Key points

- Use early returns, variables, ternaries and `&&` to decide what is shown.
- `0 && <X />` shows a zero, so compare first.
- A key tells React which item is which between renders.
- Use a stable id from the data. The index attaches state to positions, and random keys rebuild everything.

### Questions

Question: Why does React need keys in a list?
Answer: Keys give each item an identity between renders. React can then see which items were added, removed or moved, and keep the right DOM element and state for each. Without them it compares by position, which puts state on the wrong row when the order changes.

Question: When is it safe to use the array index as a key?
Answer: Only when the list is static: it is never sorted, filtered or inserted into, and the rows have no state or inputs. In all other cases the index moves to a different item, and text or ticked boxes appear on the wrong row.

Question: Your page shows a lonely 0 where a list should be hidden. What happened?
Answer: The code uses items.length && <List />. With an empty array the expression gives 0, and React displays numbers. Write items.length > 0 && <List /> or a ternary.

Question: What happens if you use Math.random() as the key?
Answer: Every render produces new keys, so React believes that all items are new. It removes and rebuilds each row, which is slow and loses focus, typed text and component state.
