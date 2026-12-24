---
title: State and interaction
level: basic
---

## Handling events
A page becomes an app when it reacts to the user. In React you attach a handler with a prop such as `onClick`. You do not call `addEventListener` yourself.

```jsx
function SaveBar({ onSave }) {
  function handleReset() {
    console.log("reset");
  }
  return (
    <div>
      <button onClick={onSave}>Save</button>
      <button onClick={handleReset}>Reset</button>
      <button onClick={() => console.log("help")}>Help</button>
    </div>
  );
}
```

### Pass the function, do not call it

`onClick={handleReset}` gives React the function, and React calls it later. `onClick={handleReset()}` calls it **now**, during rendering, and hands over its result. This is one of the most common beginner mistakes. If the handler changes state, the component renders again, calls it again, and React stops with the error "Too many re-renders".

To pass an argument, wrap the call in an arrow function:

```jsx
<button onClick={() => removeItem(item.id)}>Remove</button>
```

### The event object

React calls your handler with an event object. It is a thin wrapper, called a **synthetic event**, with the same methods and fields as the browser's event. The original is in `event.nativeEvent`.

| Event prop | Fires when |
|---|---|
| `onClick` | a click, also Enter or Space on a button |
| `onChange` | the value of a field changes, on every key press |
| `onSubmit` | a form is sent, on the form element |
| `onKeyDown` | a key goes down; look at `event.key` |
| `onFocus`, `onBlur` | an element gains or loses focus |
| `onPointerEnter`, `onPointerLeave` | a pointer moves over or away |

`onChange` differs from plain JavaScript. The browser's own `change` event on a text field waits until the field loses focus. React's version fires for each change, like the browser's `input` event.

### Default action and bubbling

Two methods solve two different problems.

- `event.preventDefault()` stops what the browser would do by itself. The classic case is a form, which would otherwise reload the page.
- `event.stopPropagation()` stops the event from travelling to parent elements.

```jsx
function MessageRow({ message, onOpen, onDelete }) {
  return (
    <li onClick={() => onOpen(message.id)}>
      {message.title}
      <button
        onClick={(event) => {
          event.stopPropagation();
          onDelete(message.id);
        }}
      >
        Delete
      </button>
    </li>
  );
}
```

A click on the button would also reach the list item and open the message, because events bubble upward. Here the handler stops that. If you want to hear an event on its way down, before any child, use the capture form `onClickCapture`.

React events bubble through the component tree, not the DOM tree. The two are usually the same. They differ for portals, which a later lesson explains.

### How React listens

React does not put a listener on every button. It attaches one listener per event type to the root element and finds out from the event which handlers to run. You get event delegation without writing it. So a list with a thousand rows does not cost a thousand listeners.

### Handlers may have side effects

Rendering must be pure, but handlers do not have to be. A handler runs because of one definite action of the user. It is the right place to change state, send a request, write to storage or show a message. When you wonder where some code belongs, ask first: is there an event that causes it?

### Naming

The usual convention is `onSomething` for props and `handleSomething` for the functions. Your own components choose their event names by meaning: `onSelect`, `onUpload`. Prefer a name that says what happened over a name such as `onClick2`.

Use a real `button` for actions, not a `div` with `onClick`. A button can be reached and pressed with the keyboard, and screen readers announce it. Inside a form, write `type="button"` for buttons that must not send it, because the default type is `submit`.

### Exercise

Write `Toolbar({ actions })`. Each action has `id`, `label` and a function `run`. Show a button per action. A click calls `run` with the text of its label. It must not send a surrounding form.

### Solution

```jsx
function Toolbar({ actions }) {
  return (
    <div>
      {actions.map((action) => (
        <button
          key={action.id}
          type="button"
          onClick={() => action.run(action.label)}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}
```

The arrow function delays the call until the click. `onClick={action.run(action.label)}` would run every action while rendering.

### Key points

- Give React the function itself. With arguments, wrap the call in an arrow function.
- `onChange` in React fires on every change of a field, not when it loses focus.
- `preventDefault` stops the browser's action, and `stopPropagation` stops the event from reaching parents.
- Side effects that belong to a user action go into the event handler.

### Questions

Question: What is the difference between onClick={save} and onClick={save()}?
Answer: The first passes the function, and React calls it on each click. The second calls save during rendering and passes its return value as the handler. If save sets state, this leads to an endless loop of renders.

Question: What is a synthetic event?
Answer: It is the object that React passes to handlers. It wraps the browser event and offers the same interface in all browsers. The browser's own event is available as nativeEvent.

Question: A delete button inside a clickable row also opens the row. Why, and how do you fix it?
Answer: The click bubbles from the button to the row, so both handlers run. Call event.stopPropagation() in the button's handler, or restructure the row so that the clickable part and the button are siblings.

Question: Does React add a listener to each element with an onClick?
Answer: No. It registers one listener per event type at the root container and works out which handlers to call along the path of the event. This is event delegation, so many elements with handlers are cheap.

## State with useState
Props come from outside. A component often needs memory of its own: is the menu open, what did the user type, which tab is active. An ordinary variable does not work for this.

```jsx
function BrokenCounter() {
  let count = 0;
  return <button onClick={() => { count = count + 1; }}>{count}</button>;
}
```

There are two reasons. React does not know that `count` changed, so it does not draw again. And if it did, it would call the function anew, and `count` would start from 0.

**State** solves both. The function `useState` keeps a value between calls and gives you a second function that changes it and asks for a new render.

```jsx
import { useState } from "react";

function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>{count}</button>;
}
```

`useState(0)` returns an array with two items: the present value and the **setter**. The 0 is used for the first render only. Functions whose names start with `use` are called **hooks**. Call them at the top of the component, never inside a condition, a loop or an event handler. The reason follows in the lesson on the rules of hooks.

State belongs to one place on the screen. If you show `<Counter />` twice, each has its own number.

### State is a snapshot

`setCount` does not change the variable `count`. It cannot, because `count` is a constant in a function call that is already running. It tells React: call me again, and give me the new value then.

```jsx
function handleClick() {
  setCount(count + 1);
  console.log(count); // still the old value
}
```

So each render has its own fixed set of values. Its handlers, its timers and its JSX all see the values of that render. This explains many surprises. A timer that was started while `count` was 3 reads 3, even if ten clicks happened since.

### Updating from the previous value

What does this do if `count` is 0?

```jsx
function addThree() {
  setCount(count + 1);
  setCount(count + 1);
  setCount(count + 1);
}
```

All three lines say "set it to 1". The result is 1. When the next value depends on the last one, pass a function. React puts these **updater functions** in a queue and runs them one after the other, each with the result of the one before.

```jsx
function addThree() {
  setCount((current) => current + 1);
  setCount((current) => current + 1);
  setCount((current) => current + 1);
}
```

Now the result is 3. An updater must be pure, because Strict Mode calls it twice in development.

### Batching

React does not render after each setter. It waits until the handler has finished, and then renders once with all changes. This is **batching**. It happens in handlers, in timers and after `await` as well. It avoids wasted work, and the user never sees a half-changed screen.

If the new value is the same as the old one, compared with `Object.is`, React skips the update.

### Costly starting values

`useState(loadDraft())` calls `loadDraft` on every render, although the result is used only once. Pass the function instead: `useState(loadDraft)` or `useState(() => loadDraft(userId))`. React calls it for the first render only. This is a **lazy initializer**.

For the same reason, storing a function in state needs a wrapper: `setFormatter(() => myFunction)`. Otherwise React takes the function for an updater and calls it.

### How many state variables?

Use one variable for each independent fact. Put values together in one object when they always change together, such as the `x` and `y` of a position.

### Exercise

Write `LikeButton` with a heart button and a counter for likes and a second button "Boost" that adds five likes by calling the setter five times in a loop. Then say what would happen without updater functions.

### Solution

```jsx
import { useState } from "react";

function LikeButton() {
  const [likes, setLikes] = useState(0);
  function boost() {
    for (let i = 0; i < 5; i++) setLikes((current) => current + 1);
  }
  return (
    <p>
      {likes} likes
      <button onClick={() => setLikes((current) => current + 1)}>Like</button>
      <button onClick={boost}>Boost</button>
    </p>
  );
}
```

With `setLikes(likes + 1)` in the loop, all five calls would ask for the same number, and Boost would add one.

### Key points

- State keeps a value between renders, and its setter asks React for a new render.
- The value is fixed for one render. After the setter, the variable still holds the old value.
- Use `setX((current) => ...)` when the next value depends on the last one.
- React groups all setters of one event into one render.

### Questions

Question: Why does console.log show the old value right after you call the setter?
Answer: The setter does not change the variable of the running render. It schedules a new render, and that call of the component receives the new value. If you need the value at once, calculate it in a variable first and pass that to the setter.

Question: Why use state and not a normal variable?
Answer: A normal variable is created again on each render, so it forgets its value, and changing it does not tell React to draw again. State is stored by React outside the function, and the setter triggers a render.

Question: count is 0 and a handler calls setCount(count + 1) three times. What is the result, and how do you get 3?
Answer: The result is 1, because all three calls read the same 0. With the updater form setCount(c => c + 1), React runs the functions in order, each with the latest value, and the result is 3.

Question: What is automatic batching?
Answer: React collects several state changes and renders once for all of them. Since React 18 this also applies in timers, promises and native event handlers, not only in React handlers.

Question: What is the difference between useState(compute()) and useState(compute)?
Answer: The first runs compute on every render and ignores the result after the first one. The second passes the function, and React calls it only for the initial render. Use it when the starting value is slow to calculate.

## Objects and arrays in state
State can hold any value, but objects and arrays need one more rule: **treat them as read-only, and set a new one**. This lesson shows why and gives you a pattern for each kind of change.

### Why changing in place fails

```jsx
const [user, setUser] = useState({ name: "Mina", city: "Pune" });

function moveBroken() {
  user.city = "Oslo";
  setUser(user);
}
```

`setUser` receives the same object as before. React compares old and new with `Object.is`, sees no difference and does not render. The city on the screen stays "Pune", although the object says "Oslo". Later, some other update draws the page again, and the change appears suddenly. Such bugs are hard to find.

There are more reasons to avoid it. Optimizations such as `memo` compare references. And the last render, which handlers and running transitions may still use, would see its data change behind its back.

### Changing an object

Copy the old fields with the spread syntax, then write the new ones after them.

```jsx
function move() {
  setUser({ ...user, city: "Oslo" });
}

function handleChange(event) {
  const { name, value } = event.target;
  setUser((current) => ({ ...current, [name]: value }));
}
```

`[name]` uses the value of the variable as the field name, so one handler serves several inputs whose `name` matches the field. Read `event.target` before the updater, as here, to keep the updater pure.

The spread copies one level. For nested data, copy each level on the way to the change:

```jsx
setOrder({
  ...order,
  address: { ...order.address, city: "Oslo" },
});
```

### Changing an array

| Task | Avoid, changes in place | Use, gives a new array |
|---|---|---|
| add | `push`, `unshift` | `[...items, item]`, `[item, ...items]` |
| remove | `splice`, `pop`, `shift` | `items.filter((x) => x.id !== id)` |
| replace one | `items[i] = x` | `items.map((x) => x.id === id ? changed : x)` |
| sort, reverse | `sort`, `reverse` | `items.toSorted(compare)`, `items.toReversed()` |
| insert | `splice` | `items.toSpliced(index, 0, item)` |

`toSorted` and its relatives exist in all current browsers. In older code you see `[...items].sort(compare)`, which copies first.

```jsx
import { useState } from "react";

function Shopping() {
  const [items, setItems] = useState([
    { id: 1, name: "Rice", done: false },
    { id: 2, name: "Lentils", done: true },
  ]);

  function toggle(id) {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    );
  }

  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>
          <label>
            <input
              type="checkbox"
              checked={item.done}
              onChange={() => toggle(item.id)}
            />
            {item.name}
          </label>
        </li>
      ))}
    </ul>
  );
}
```

The changed item is a new object, and all other items are the same objects as before. This is called **structural sharing**. It is cheap, and it lets React and your own code see quickly what changed.

A common half-mistake is to copy the array and then change an item inside: `const next = [...items]; next[0].done = true;`. The array is new, but the item is the old object, which the last render still uses.

### Map and Set

`Map` and `Set` are changed in place by their methods, so the same rule holds: `setPicked(new Set(picked).add(id))`.

### Avoid deep nesting

If you need three spreads for one change, the shape of the state is the problem. Store the data flat, for example an object of items by id and an array of ids for the order. If deep data cannot be avoided, the library Immer lets you write changes in the ordinary way on a draft and builds the new object for you.

### Exercise

State holds `[{ id, name, count }]`. Write `addOne(items, name)` as a plain function. If a product with this name exists, it returns a new array with its count raised by one. Otherwise it appends the product with count 1 and an id one above the highest. Do not change the input.

### Solution

```javascript
function addOne(items, name) {
  if (items.some((item) => item.name === name)) {
    return items.map((item) =>
      item.name === name ? { ...item, count: item.count + 1 } : item
    );
  }
  const id = Math.max(0, ...items.map((item) => item.id)) + 1;
  return [...items, { id, name, count: 1 }];
}

const before = [{ id: 1, name: "Rice", count: 1 }];
const after = addOne(addOne(before, "Rice"), "Salt");
console.log(before[0].count, after.length, after[0].count, after[1].id);
```

Output:
```text
1 2 2 2
```

The function knows nothing about React, so you can test it alone. In the component you write `setItems((current) => addOne(current, name))`.

### Key points

- Never change an object or array that is in state. Build a new one and set it.
- React compares with `Object.is`, so the same reference means no update.
- `map` replaces, `filter` removes, spread adds, `toSorted` sorts, all without touching the original.
- The spread copies one level only. Copy each level on the way to a nested change.

### Questions

Question: You call items.push(x) and then setItems(items), and the screen does not change. Why?
Answer: The array is the same object as before. React compares the references, sees no change and skips the render. Set a new array: setItems([...items, x]).

Question: How do you change one item in an array in state?
Answer: Map over the array and return a new object for the matching item and the old object for the others. The array and the changed item are new, and the rest is shared.

Question: Is copying the whole state on every change not slow?
Answer: The spread copies only references, one level deep, and the unchanged parts are shared. For normal sizes this is far cheaper than rendering. With very large data, keep it flat, so that only small pieces are copied.

Question: Why is setUser({ city: "Oslo" }) a bug when the state also holds a name?
Answer: The setter of useState replaces the value and does not merge it. The name would be lost. Spread the old object first: setUser({ ...user, city: "Oslo" }).

## Forms: controlled and uncontrolled inputs
An input element has its own memory: the browser keeps what the user typed. A React component has state. Forms raise one question: which of the two holds the truth?

### Controlled inputs

In a **controlled** input, state holds the truth. You pass `value`, and you change the state in `onChange`.

```jsx
import { useState } from "react";

function NameField() {
  const [name, setName] = useState("");
  const tooLong = name.length > 20;
  return (
    <label>
      Name
      <input value={name} onChange={(e) => setName(e.target.value)} />
      <small>{tooLong ? "Too long" : `${20 - name.length} left`}</small>
    </label>
  );
}
```

Each key press runs in a circle: the browser fires the event, the handler sets the state, the component renders, and the input shows the new `value`. The component always knows the text, so it can check it, change it or clear it. `setName(e.target.value.toUpperCase())` would force capital letters.

If you pass `value` without `onChange`, nobody can type, because React resets the field to the state after each key. React warns about this in the console. Use `readOnly` if you mean it, or `defaultValue` for a starting value.

### The other kinds of fields

| Field | Controlled by | Read in the handler |
|---|---|---|
| text, email, `textarea` | `value` | `e.target.value` |
| checkbox | `checked` | `e.target.checked` |
| radio group | `checked={size === "m"}` | `e.target.value` |
| `select` | `value` on the `select` | `e.target.value` |
| file | cannot be controlled | `e.target.files` |

The value of an input is always a string, also with `type="number"`. Keep the string in the state while the user types, and convert it when you use it. If you convert on each key, the user cannot type "1." on the way to "1.5".

### Uncontrolled inputs

In an **uncontrolled** input, the browser holds the truth. You give at most a `defaultValue` and read the value when you need it, usually on submit. The browser's `FormData` collects all fields that have a `name`.

```jsx
function ContactForm({ onSend }) {
  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    onSend(data); // { email: "...", topic: "..." }
    form.reset();
  }
  return (
    <form onSubmit={handleSubmit}>
      <input name="email" type="email" required defaultValue="" />
      <select name="topic" defaultValue="order">
        <option value="order">Order</option>
        <option value="other">Other</option>
      </select>
      <button>Send</button>
    </form>
  );
}
```

This is less code, and typing causes no renders.

### Which one?

Use controlled inputs when the screen must react while the user types: live checks, a preview, a search list, one field that depends on another. Use uncontrolled ones when only the final values matter. Both can live in one form.

An input must not switch between the two. If the state starts as `undefined` and later becomes a string, React warns that a component is changing an uncontrolled input to be controlled. Start with `""`.

### Checking input

Use the browser's rules first: `required`, `type="email"`, `minLength`, `pattern`. For your own rules, calculate the errors from the values while rendering, and show an error only after the user has left the field or tried to submit. Otherwise a message appears after the first letter.

```jsx
function validate({ email, password }) {
  const errors = {};
  if (!email.includes("@")) errors.email = "Enter a full email address";
  if (password.length < 8) errors.password = "Use at least 8 characters";
  return errors;
}
```

The server must check everything again, because a request can be sent without your page.

For long forms with many rules, a form library such as React Hook Form saves work. It mostly uses uncontrolled inputs, so a key press does not render the whole form.

### Exercise

Write `SignUp({ onSubmit })` with controlled fields for email and password. Use `validate` from above. Show the message of a field only after it lost focus or after a try to submit. Call `onSubmit(values)` only without errors.

### Solution

```jsx
import { useState } from "react";

function SignUp({ onSubmit }) {
  const [values, setValues] = useState({ email: "", password: "" });
  const [touched, setTouched] = useState({});
  const errors = validate(values);

  function handleSubmit(event) {
    event.preventDefault();
    setTouched({ email: true, password: true });
    if (Object.keys(errors).length === 0) onSubmit(values);
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {["email", "password"].map((name) => (
        <label key={name}>
          {name}
          <input
            name={name}
            type={name}
            value={values[name]}
            onChange={(e) => setValues({ ...values, [name]: e.target.value })}
            onBlur={() => setTouched({ ...touched, [name]: true })}
          />
          {touched[name] && errors[name] && <em>{errors[name]}</em>}
        </label>
      ))}
      <button>Create account</button>
    </form>
  );
}
```

The errors are not in state, because they always follow from the values. `noValidate` switches the browser's own messages off, so that only yours appear.

### Key points

- Controlled: state holds the value, with `value` and `onChange`. Uncontrolled: the DOM holds it, with `defaultValue`.
- A checkbox uses `checked`, a file input is always uncontrolled.
- Start controlled fields with `""`, never with `undefined`.
- Calculate errors from the values. The server must check the values again.

### Questions

Question: What is the difference between a controlled and an uncontrolled input?
Answer: A controlled input shows a value from React state and reports each change through onChange, so state is the single source of truth. An uncontrolled input keeps its value in the DOM, and you read it with FormData or a ref when you need it.

Question: An input does not accept any typing. What is the likely cause?
Answer: It has a value prop but no onChange that updates the state, so React puts the old value back after each key. Add the handler, or use defaultValue if the input should be uncontrolled.

Question: When would you choose uncontrolled inputs?
Answer: When only the final values matter, for example in a simple contact form. There is less code, and typing does not render the component. File inputs are always uncontrolled.

Question: What does the warning about changing an uncontrolled input to be controlled mean?
Answer: The value was undefined or null on the first render, so React treated the input as uncontrolled, and later it received a string. Give the state a defined starting value such as an empty string.

## Where state should live
In a small component there is little to decide. In a screen with ten components, most problems come from state in the wrong place or state that should not exist. This lesson gives you a method to build a screen from a design.

### Keep only what you cannot calculate

For each piece of data ask three questions.

1. Does it stay the same over time? Then it is a constant or a prop, not state.
2. Does the parent pass it? Then it is a prop.
3. Can you calculate it from other state or props? Then calculate it while rendering.

Only what is left is state. In a product search, the text in the search box is state. The filtered list is not, and neither is the number of results.

```jsx
function Order({ lines }) {
  const [code, setCode] = useState("");
  const total = lines.reduce((sum, line) => sum + line.price, 0);
  const discount = code === "TEA10" ? total * 0.1 : 0;
  return (
    <form>
      <input value={code} onChange={(e) => setCode(e.target.value)} />
      <p>To pay: {total - discount}</p>
    </form>
  );
}
```

If `total` were a second state variable, every place that changes the lines would have to update it as well. One forgotten place, and the page shows a wrong sum.

### Avoid states that contradict each other

Three booleans `isLoading`, `isError` and `isDone` allow eight combinations, and most make no sense. One variable `status` with the values `"idle"`, `"loading"`, `"error"` and `"done"` cannot contradict itself.

In the same spirit, store the **id** of a selected item, not a copy of the item. If the item is renamed, a copy would still show the old name.

### Lifting state up

Two components need the same data. Neither can read the state of the other. Move the state to their **closest common parent**, pass the value down, and pass a function down that changes it. This is called **lifting state up**.

```jsx
import { useState } from "react";

function ProductPage({ products }) {
  const [text, setText] = useState("");
  const visible = products.filter((product) =>
    product.name.toLowerCase().includes(text.toLowerCase())
  );
  return (
    <>
      <SearchBox text={text} onTextChange={setText} />
      <ProductTable products={visible} />
    </>
  );
}

function SearchBox({ text, onTextChange }) {
  return (
    <input
      aria-label="Search"
      value={text}
      onChange={(event) => onTextChange(event.target.value)}
    />
  );
}

function ProductTable({ products }) {
  if (products.length === 0) return <p>Nothing found</p>;
  return (
    <ul>
      {products.map((product) => (
        <li key={product.id}>{product.name}</li>
      ))}
    </ul>
  );
}
```

`ProductPage` owns the text. `SearchBox` and `ProductTable` have no state, so they are easy to test and to use elsewhere.

### And pushing it down

The opposite mistake is to keep everything at the top. Whether a menu is open matters only to the menu, so the state belongs there. State high in the tree makes a larger part of the page render on each change, and it makes the top component hard to read. The rule is: **as close as possible to where it is used, and as high as necessary**.

### From a design to a screen

1. Draw boxes around the parts of the design and name them. These are your components.
2. Build a version without interaction. It takes data through props and has no state.
3. List all data on the screen, and strike out what can be calculated.
4. For each remaining piece, find the components that use it, and put the state in their closest common parent.
5. Add the functions that change the state and pass them down.

Step 2 is mostly typing, and steps 3 to 5 are mostly thinking. Doing them apart is easier than doing both at once.

### Resetting state

React keeps the state of a component as long as the same component stands at the same place in the tree. If a chat page switches from one person to another, a half-written message would stay in the box. Give the component a different `key` for each person, and React starts it fresh: `<MessageBox key={person.id} person={person} />`.

### Exercise

A quiz page shows a question with answer buttons and, in a side bar, "Answered 2 of 5". Questions come as a prop. Which state do you need, where does it live, and what is calculated?

### Solution

```jsx
import { useState } from "react";

function Quiz({ questions }) {
  const [answers, setAnswers] = useState({}); // question id -> option
  const [index, setIndex] = useState(0);
  const question = questions[index];
  const isLast = index === questions.length - 1;
  return (
    <>
      <Question
        question={question}
        picked={answers[question.id]}
        onPick={(option) =>
          setAnswers({ ...answers, [question.id]: option })
        }
        onNext={isLast ? undefined : () => setIndex(index + 1)}
      />
      <p>
        Answered {Object.keys(answers).length} of {questions.length}
      </p>
    </>
  );
}
```

The answers and the position are the only facts. The present question, the picked option and the number of answers are calculated. The state lives in `Quiz`, because the question and the side bar both need it.

### Key points

- State is only what changes over time and cannot be calculated from other data.
- Use one status value and not several booleans that can contradict each other.
- Lift shared state to the closest common parent, and keep other state as low as possible.
- Store ids, not copies of items.
- A new `key` gives a component fresh state.

### Questions

Question: Two sibling components need the same value. How do you share it?
Answer: Move the state to their closest common parent. The parent passes the value to both and a function that changes it to the one that needs to change it. This is called lifting state up and keeps one source of truth.

Question: What is derived state, and why is storing it a problem?
Answer: It is a value that can be calculated from props or other state, such as a filtered list. A stored copy must be updated in every place that changes the source, and it goes wrong when one is forgotten. Calculate it while rendering, and use useMemo only if it is slow.

Question: Why is one status string better than isLoading and isError?
Answer: Two booleans allow impossible combinations, such as loading and error at once. One status has exactly one value at a time, so the code that shows the screen has clear cases.

Question: What is the drawback of keeping all state in the top component?
Answer: Every change renders the top component and, by default, everything below it. The component also becomes long, and props pass through many levels. Keep state next to the part that uses it.
