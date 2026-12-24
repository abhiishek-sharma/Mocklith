---
title: Hooks, reducers and context
level: intermediate
---

## Every hook and the rules of hooks
A **hook** is a function that connects a component to a feature of React. You know `useState`, `useEffect` and `useRef`. This lesson explains the rules that hold for all of them and gives you a map of the rest.

### Two rules

1. Call hooks **only at the top level** of a component or of another hook. Not in conditions, loops, nested functions, `try` blocks or after an early return.
2. Call hooks **only from React functions**: components and custom hooks.

The first rule follows from the way React stores state. A call such as `useState(0)` contains no name. React keeps the values of one component in a list and hands them out **by the order of the calls**. If a condition skips the second hook in one render, the third call gets the value of the second. React notices a different number of hooks and stops with the error "Rendered fewer hooks than expected" or "Rendered more hooks than during the previous render".

```jsx
function Profile({ user }) {
  const [open, setOpen] = useState(false);
  if (!user) return <p>Please sign in</p>; // early return
  const [tab, setTab] = useState("info"); // wrong: not always called
  return <Details user={user} open={open} tab={tab} onTab={setTab} />;
}
```

Move the second hook above the `if`, or split the component in two. The second way is often cleaner. There is one exception: `use`, which reads a promise or a context, may be called in conditions and loops.

The ESLint plugin `eslint-plugin-react-hooks` finds violations. Keep it on in every project.

### The map

| Hook | What it is for |
|---|---|
| `useState` | a value that belongs to the component |
| `useReducer` | state with many kinds of changes |
| `useContext` | read a value that a component above provides |
| `useRef` | a hidden value or a DOM element |
| `useImperativeHandle` | choose what a ref to your component offers |
| `useEffect` | keep an outside system in step |
| `useLayoutEffect` | the same, before the browser draws |
| `useInsertionEffect` | add style rules; only for CSS libraries |
| `useEffectEvent` | latest values inside an effect |
| `useMemo` | cache a calculated value |
| `useCallback` | cache a function |
| `useTransition` | mark an update as not urgent |
| `useDeferredValue` | let a value lag behind |
| `useId` | an id that is the same on server and browser |
| `useSyncExternalStore` | read a store outside React |
| `useDebugValue` | a label for a custom hook in the developer tools |
| `useActionState` | the result and waiting state of an action |
| `useOptimistic` | show the expected result early |
| `useFormStatus` | is the form around me sending? (in `react-dom`) |
| `use` | read a promise or a context |

Most of your code will use the first six. The small ones below are easy to learn now, and the rest get lessons of their own.

### useLayoutEffect

`useEffect` normally runs after the browser has drawn. If an effect measures an element and then moves it, the user sees it jump. `useLayoutEffect` runs after React has changed the DOM but **before** the browser draws. A state change inside it is drawn together with the first one.

```jsx
import { useLayoutEffect, useRef, useState } from "react";

function Tooltip({ children }) {
  const box = useRef(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    setHeight(box.current.getBoundingClientRect().height);
  }, [children]);
  return (
    <div ref={box} style={{ position: "absolute", top: -height }}>
      {children}
    </div>
  );
}
```

The browser has to wait for it, so slow work there delays the screen. Use it only for measuring and for corrections that must not be seen.

### useId

A label needs the id of its field. A fixed id breaks when the component appears twice on a page. A random id differs between server and browser. `useId` gives an id that is unique and stable.

```jsx
function EmailField() {
  const id = useId();
  return (
    <>
      <label htmlFor={id}>Email</label>
      <input id={id} type="email" aria-describedby={`${id}-hint`} />
      <small id={`${id}-hint`}>We only send receipts</small>
    </>
  );
}
```

It is not for keys in a list. Those come from the data.

### useSyncExternalStore

This hook reads a value that lives outside React, such as a browser setting or a store library. It takes a function that subscribes, a function that reads the present value, and one that gives the value on the server.

```jsx
import { useSyncExternalStore } from "react";

function subscribe(onChange) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
}
```

Two demands are easy to break. The read function must return the same value while nothing has changed. If it builds a new object each time, React renders without end. And `subscribe` should stand outside the component, or React subscribes again on each render.

The advantage over an effect is safety. All components that read the store in one render see the same value, even if the store changes while React is working.

### Key points

- React matches hooks to their stored values by the order of the calls, so every render must call the same hooks.
- Call hooks at the top level of components and custom hooks. Only `use` may stand in a condition.
- `useLayoutEffect` runs before the browser draws. Use it to measure and correct.
- `useId` links labels and fields, and `useSyncExternalStore` reads stores outside React.

### Questions

Question: Why must hooks not be called inside a condition?
Answer: React does not know hooks by name. It stores their values in a list for the component and matches them by call order. If a condition skips one, all later hooks would get the wrong slot, so React stops with an error.

Question: What is the difference between useEffect and useLayoutEffect?
Answer: Both run after React has changed the DOM. useLayoutEffect runs before the browser draws and blocks it, so it suits measuring and moving elements without a visible jump. useEffect normally runs after drawing and should be the default.

Question: Why not use a random number or a counter for the id of an input?
Answer: With server rendering, the server and the browser would produce different ids, which breaks hydration. A fixed id collides when the component is used twice. useId gives an id that is unique on the page and equal on both sides.

Question: What is useSyncExternalStore for?
Answer: It subscribes a component to data outside React, such as a store library or navigator.onLine. It guarantees that all components in one render see the same snapshot, which an effect with useState cannot promise during concurrent rendering.

## Custom hooks
Two components need the same behavior: both save a draft in the browser, or both wait until the user stops typing. You could copy the state and the effect. A **custom hook** puts them in one function that both call.

A custom hook is an ordinary function with two properties: its name starts with `use`, and it calls other hooks. The name matters, because the linter applies the rules of hooks to such functions. A helper that calls no hooks should not have the prefix.

### A first hook

```jsx
import { useState } from "react";

function useToggle(initial = false) {
  const [on, setOn] = useState(initial);
  const toggle = () => setOn((current) => !current);
  return [on, toggle];
}

function Faq({ question, answer }) {
  const [open, toggle] = useToggle();
  return (
    <section>
      <button aria-expanded={open} onClick={toggle}>{question}</button>
      {open && <p>{answer}</p>}
    </section>
  );
}
```

Custom hooks share **logic, not state**. Ten `Faq` components have ten separate values. If two components must see the same value, lift the state up or use context or a store.

When the hook's state changes, the component that called it renders again. There is no extra layer. You can think of the code of the hook as if it stood in the component.

### Waiting for the user to pause

A search that starts at each key press sends too many requests. **Debouncing** means to wait until nothing has changed for a while.

```jsx
import { useEffect, useState } from "react";

function useDebouncedValue(value, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return settled;
}

function Search() {
  const [text, setText] = useState("");
  const query = useDebouncedValue(text);
  return (
    <>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <Results query={query} />
    </>
  );
}
```

Each key changes `value`. The cleanup cancels the last timer, and a new one starts. Only when the user pauses for 300 milliseconds does the timer finish and pass the text on.

### State that survives a reload

```jsx
import { useEffect, useState } from "react";

function useStoredState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved === null ? initial : JSON.parse(saved);
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue];
}
```

The lazy initializer reads the storage once. The `try` covers broken data and browsers that forbid storage. The result has the same form as `useState`, so you can replace one with the other. On a server there is no `localStorage`, so an app with server rendering must read it after the first render.

### Designing a hook

- **One purpose.** `useOnline`, `useOrders(customerId)`. A hook with twelve options is hard to use.
- **Name the purpose, not the time.** A hook such as `useMount` hides the dependencies from the linter and brings back the thinking that effects should avoid.
- **What to return.** An array suits one or two values that callers rename. An object suits three or more, because callers pick by name.
- **Stable functions.** If the hook returns functions that callers may put into dependencies, wrap them in `useCallback` or let the React Compiler do it.
- **Take values, return values.** Let the caller pass what the hook needs. Then a test can call it easily.

### Hooks that use other hooks

Hooks combine like functions. `useProductSearch(text)` can call `useDebouncedValue` for the pause and another hook for the request, and return `{ products, status }`. The component that uses it contains no timer, no address and no effect. If the way of loading changes one day, only the hook changes.

When a hook misbehaves, look at the developer tools. They show the hooks of a component by name, with their present values. `useDebugValue(online ? "online" : "offline")` inside a hook adds a readable label there. This pays off only in hooks that many people share.

### Do you need a hook?

Extract a hook when an effect needs a name or when logic appears a second time. A plain calculation is a plain function. A piece of the screen is a component.

### Exercise

Write `usePrevious(value)` that returns the value from the last time it was different. On the first render it returns `null`. A price display can then show an arrow up or down. Do not read a ref while rendering.

### Solution

```jsx
import { useState } from "react";

function usePrevious(value) {
  const [current, setCurrent] = useState(value);
  const [previous, setPrevious] = useState(null);
  if (value !== current) {
    setPrevious(current);
    setCurrent(value);
  }
  return previous;
}
```

Setting state during rendering is allowed in this one form: only for the component itself, and only under a condition that becomes false. React then repeats the render at once, before it draws. Older code does this with a ref and an effect, but it reads the ref while rendering and gives the value of the last render, which is not always the last different value.

### Key points

- A custom hook is a function that starts with `use` and calls other hooks.
- It shares logic. Every component that calls it has its own state.
- Name hooks after their purpose, and give them one job.
- If a function calls no hooks, leave the prefix out.

### Questions

Question: Do two components that use the same custom hook share state?
Answer: No. Each call has its own state and effects, as if the code were copied into the component. To share the value itself, move it to a common parent, a context or an external store.

Question: How would you build a debounced search input?
Answer: Keep the typed text in state, so that the field stays fast. A useDebouncedValue hook copies it to a second state with a timer in an effect, and the cleanup clears the timer when the text changes again. The search uses the delayed value.

Question: Why must the name of a custom hook start with use?
Answer: The prefix tells readers and the linter that the function calls hooks and must follow the rules of hooks. Without it, a violation such as calling it in a condition would not be found.

Question: What do you consider when a hook reads localStorage in an app with server rendering?
Answer: The server has no localStorage, and the first browser render must produce the same output as the server. So start with a default value and read the storage in an effect after hydration, or use useSyncExternalStore with a server snapshot.

## Reducers with useReducer
A component with five setters and eight handlers becomes hard to follow. To know how the cart can change, you must read every handler. A **reducer** collects all changes in one function outside the component.

The component no longer says **how** the state changes. It says **what happened**, by sending an object called an **action**. The reducer receives the present state and the action and returns the next state.

### A reducer is a plain function

```javascript
function cartReducer(state, action) {
  switch (action.type) {
    case "added": {
      const known = state.lines.some((line) => line.id === action.product.id);
      const lines = known
        ? state.lines.map((line) =>
            line.id === action.product.id
              ? { ...line, count: line.count + 1 }
              : line
          )
        : [...state.lines, { ...action.product, count: 1 }];
      return { ...state, lines };
    }
    case "removed":
      return {
        ...state,
        lines: state.lines.filter((line) => line.id !== action.id),
      };
    case "couponEntered":
      return { ...state, coupon: action.code.trim().toUpperCase() };
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

const start = { lines: [], coupon: "" };
const tea = { id: "t1", name: "Tea", price: 4 };
const events = [
  { type: "added", product: tea },
  { type: "added", product: tea },
  { type: "couponEntered", code: " spring " },
];
console.log(JSON.stringify(events.reduce(cartReducer, start)));
```

Output:
```text
{"lines":[{"id":"t1","name":"Tea","price":4,"count":2}],"coupon":"SPRING"}
```

The program uses no React at all. You can test every rule of the cart with plain calls. The name comes from the array method `reduce`, which works the same way: it combines a list of actions into one result.

### Using it in a component

```jsx
import { useReducer } from "react";

function Cart({ products }) {
  const [cart, dispatch] = useReducer(cartReducer, { lines: [], coupon: "" });
  const total = cart.lines.reduce((sum, l) => sum + l.price * l.count, 0);
  return (
    <>
      {products.map((product) => (
        <button
          key={product.id}
          onClick={() => dispatch({ type: "added", product })}
        >
          Add {product.name}
        </button>
      ))}
      <ul>
        {cart.lines.map((line) => (
          <li key={line.id}>
            {line.name} x {line.count}
            <button onClick={() => dispatch({ type: "removed", id: line.id })}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <p>Total {total}</p>
    </>
  );
}
```

`useReducer` returns the state and `dispatch`. Calling `dispatch(action)` puts the action in a queue, and React renders with the new state. As with a setter, the variable `cart` does not change in the running render. `dispatch` is the same function on every render, so it is safe in dependencies.

A third argument delays costly setup: `useReducer(reducer, userId, createInitialState)` calls `createInitialState(userId)` for the first render only.

### Rules for a good reducer

- **Pure.** No requests, no timers, no `Math.random()`, no changes to the old state. Strict Mode calls it twice to find mistakes. Make ids and times in the handler and put them into the action.
- **Return the whole state.** The result replaces the old state. Spread the old one first.
- **One action per event of the user.** `"formReset"` is better than five actions that each clear a field. The list of actions then reads like a diary of what happened.
- **Throw on unknown types.** A spelling mistake is found at once.
- Use braces around a `case` that declares variables, because all cases share one scope otherwise.

### Where side effects go

New users often ask where the request belongs if the reducer must stay pure. It belongs in the event handler, around the dispatches:

```jsx
async function handlePay() {
  dispatch({ type: "paymentStarted" });
  try {
    const receipt = await pay(cart);
    dispatch({ type: "paymentSucceeded", receipt });
  } catch (error) {
    dispatch({ type: "paymentFailed", message: error.message });
  }
}
```

The handler does the work and reports each step. The reducer only notes what it means for the state.

### Modes instead of flags

A reducer is a good place for steps that follow each other. Let `status` say where you are, and let each case check whether the event makes sense there. A second click on Pay while `status` is `"sending"` can simply return the same state. Then impossible situations cannot occur.

### useState or useReducer?

| Situation | Better choice |
|---|---|
| one or two independent values | `useState` |
| several values change together | `useReducer` |
| many handlers change the same data | `useReducer` |
| the logic deserves its own tests | `useReducer` |

You can mix both in one component. Changing from one to the other later is easy, because only the component itself sees the difference.

### Exercise

Write a reducer for a text with undo. The state is `{ past: [], text: "" }`. The action `typed` has a `text`, and `undone` goes one step back. Undo with an empty past changes nothing.

### Solution

```javascript
function textReducer(state, action) {
  switch (action.type) {
    case "typed":
      return { past: [...state.past, state.text], text: action.text };
    case "undone": {
      if (state.past.length === 0) return state;
      return { past: state.past.slice(0, -1), text: state.past.at(-1) };
    }
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

let state = { past: [], text: "" };
for (const action of [
  { type: "typed", text: "a" },
  { type: "typed", text: "ab" },
  { type: "undone" },
]) {
  state = textReducer(state, action);
}
console.log(state);
```

Output:
```text
{ past: [ '' ], text: 'a' }
```

Returning the same `state` object tells React that nothing changed, so it does not need to draw.

### Key points

- A reducer takes the state and an action and returns the next state, without side effects.
- Components dispatch what happened, and the reducer decides how the state changes.
- `dispatch` never changes between renders.
- Reducers are easy to test, because they are plain functions.

### Questions

Question: When do you prefer useReducer over useState?
Answer: When several values change together, when many handlers change the same data, or when the rules are complex enough to be tested alone. For one or two independent values, useState is shorter and clearer.

Question: Why must a reducer be pure?
Answer: React may call it more than once for the same action, and Strict Mode does so on purpose. A request or a random id in the reducer would then happen twice or differ. Put such work in the event handler and pass the result in the action.

Question: You dispatch an action and read the state in the next line. What do you see?
Answer: The old state, because the state of a render is fixed. dispatch schedules a new render with the result of the reducer. If you need the next state at once, call the reducer yourself with the state and the action.

Question: What is the benefit of actions named after events, such as "orderSubmitted"?
Answer: One event may change several fields, and the reducer keeps this in one place. A log of actions then tells the story of what the user did, which helps in debugging. Actions named after setters only move the old problem.

## Context: values for a whole part of the tree
Some values are needed in many places: the signed-in user, the theme, the language. With props you must pass them through every level, also through components that do not use them. This is called **prop drilling**. **Context** lets a component provide a value to everything below it.

### Three steps

```jsx
import { createContext, useContext, useState } from "react";

const ThemeContext = createContext("light"); // 1. create

function App() {
  const [theme, setTheme] = useState("dark");
  return (
    <ThemeContext value={theme}>            {/* 2. provide */}
      <Toolbar />
      <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
        Change theme
      </button>
    </ThemeContext>
  );
}

function Toolbar() {
  return <SaveButton />; // knows nothing about the theme
}

function SaveButton() {
  const theme = useContext(ThemeContext); // 3. read
  return <button className={`button-${theme}`}>Save</button>;
}
```

`useContext` looks up the tree from the component that calls it and takes the value of the **nearest** provider. If there is none, it gets the default from `createContext`. When the provider gets a different value, every component that reads the context renders again, even if a parent in between uses `memo`.

Since React 19 the context itself is the provider. Older code writes `<ThemeContext.Provider value={theme}>`, which still works. `use(ThemeContext)` reads a context too, and may be called in a condition.

A provider can be nested in another one. A dark side bar in a light page simply wraps its content in a second provider.

### A provider with a hook

In real projects, put the context in its own file, and give others a component and a hook, not the context itself.

```jsx
import { createContext, useContext, useMemo, useState } from "react";

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const value = useMemo(
    () => ({ user, signIn: setUser, signOut: () => setUser(null) }),
    [user]
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const session = useContext(SessionContext);
  if (session === null) {
    throw new Error("useSession needs a SessionProvider above it");
  }
  return session;
}
```

The check turns a missing provider into a clear message, where you would otherwise get "Cannot read properties of null" somewhere else.

`useMemo` is there for a reason. `value={{ user, signOut }}` makes a new object on each render of the provider. React compares with `Object.is`, sees a different value, and renders every reader, although nothing changed.

### The cost of context

A reader cannot subscribe to a part of the value. If a context holds the user, the cart and the open menu, each change of the menu renders every component that only wanted the user. Three remedies help.

- **Split by topic**: one context for the session, one for the theme.
- **Split state and changes**: one context for the value, a second one for `dispatch`. Components that only send actions then never render because of the state.
- **Use a store library** when many components need different small parts of data that changes often.

Passing `children` through the provider, as above, helps as well. When the provider's own state changes, `children` is the same element as before, so React does not render it again. Only the readers render.

### Do you need context at all?

Context has a price: the component cannot be used without the provider, and the reader of the code cannot see where a value comes from. Try these first.

1. Pass props. Two or three levels are no problem and make the flow of data visible.
2. Pass elements. If `Layout` hands `user` to `Header`, which hands it to `Avatar`, let the top component write `<Layout header={<Avatar user={user} />} />`. The levels between do not see the user.

Use context for values that are truly shared by a whole area and that change rarely.

Context is also not a state manager. It transports a value. The state itself still lives in `useState`, `useReducer` or a store.

### Exercise

Share the `cartReducer` of the last lesson with the whole app, so that a component that only adds products does not render when the cart changes. Write the provider and two hooks.

### Solution

```jsx
import { createContext, useContext, useReducer } from "react";

const CartContext = createContext(null);
const CartDispatchContext = createContext(null);

export function CartProvider({ children }) {
  const [cart, dispatch] = useReducer(cartReducer, { lines: [], coupon: "" });
  return (
    <CartContext value={cart}>
      <CartDispatchContext value={dispatch}>{children}</CartDispatchContext>
    </CartContext>
  );
}

export const useCart = () => useContext(CartContext);
export const useCartDispatch = () => useContext(CartDispatchContext);
```

`dispatch` never changes, so the readers of the second context do not render when the cart changes.

### Key points

- Context passes a value to all components below a provider, without props at each level.
- Readers get the value of the nearest provider, or the default if there is none.
- All readers render when the value changes, so keep it stable and split it by topic.
- Try props and passing elements first. Context transports state and does not manage it.

### Questions

Question: What is prop drilling, and how can you avoid it?
Answer: It is passing a value through components that do not use it, only to reach a deeper one. You can pass finished elements as children or props, move the state closer to its use, or provide the value through context. Two or three levels of props are usually fine.

Question: Every component that reads your context renders although nothing changed. What do you check?
Answer: The provider probably creates a new object for value on each render, so the reference differs. Build it with useMemo, or let the React Compiler do it, or split it into several contexts with simple values.

Question: Is context a replacement for Redux?
Answer: Not by itself. Context only delivers a value to the components below. It has no selectors, so each reader renders on every change, and it has no tools for logging or side effects. With useReducer it covers small apps, while a store library fits large state that changes often.

Question: Which value does a component get if two providers of the same context are nested?
Answer: The value of the nearest provider above it. The outer one still serves components outside the inner provider. This allows, for example, one area of the page to have another theme.

## Component patterns
When a component is used in many places, people ask for more and more options: an icon, a different footer, a custom row. If each wish becomes a prop, you end up with thirty props that affect each other. This lesson shows patterns that keep components flexible. You will also need them to read existing code.

### Slots: pass elements

The simplest pattern is the best one. Let the caller pass content through `children` or named props such as `header` and `actions`. The component decides the place, and the caller decides the content. You saw it in the lesson on components.

### Compound components

Some components belong together, as `select` and `option` do in HTML. The outer one holds the state, and the inner ones read it through context.

```jsx
import { createContext, useContext, useState } from "react";

const AccordionContext = createContext(null);

function Accordion({ children }) {
  const [openId, setOpenId] = useState(null);
  const toggle = (id) => setOpenId((now) => (now === id ? null : id));
  return (
    <AccordionContext value={{ openId, toggle }}>{children}</AccordionContext>
  );
}

function AccordionItem({ id, title, children }) {
  const { openId, toggle } = useContext(AccordionContext);
  const open = openId === id;
  return (
    <section>
      <button aria-expanded={open} onClick={() => toggle(id)}>{title}</button>
      {open && <div>{children}</div>}
    </section>
  );
}
```

The caller writes `<Accordion>` with any number of `<AccordionItem>` inside, in any order, with other elements between them. Compare this with one component that takes an array of objects: each new wish would need a new field.

### Controlled or uncontrolled, as the caller likes

Inputs in HTML work both ways, and good components do too. If the caller passes `value`, the parent is in charge. If not, the component keeps its own state and starts from `defaultValue`.

```jsx
import { useState } from "react";

function useControllable(value, defaultValue, onChange) {
  const [inner, setInner] = useState(defaultValue);
  const isControlled = value !== undefined;
  const current = isControlled ? value : inner;
  function change(next) {
    if (!isControlled) setInner(next);
    onChange?.(next);
  }
  return [current, change];
}
```

### Headless components and hooks

A **headless** piece has behavior but no look. A hook such as `useMenu()` could return the open state, the index of the active item, and props to spread on your own elements. The caller writes the markup and the styles. Many component libraries are built this way, since behavior such as keyboard control is hard and the look differs in every company.

### Render props

A component receives a **function** and calls it to learn what to show.

```jsx
function DataList({ items, renderItem, empty = <p>Nothing here</p> }) {
  if (items.length === 0) return empty;
  return (
    <ul>
      {items.map((item) => (
        <li key={item.id}>{renderItem(item)}</li>
      ))}
    </ul>
  );
}
```

```jsx
<DataList items={orders} renderItem={(order) => <b>{order.number}</b>} />
```

This is still useful when the component decides **how often** and **with which data** something is shown, as in lists and tables. For sharing plain logic, hooks have replaced it.

### Higher-order components

A **higher-order component** is a function that takes a component and returns a new one with extra abilities.

```jsx
function withLogin(Component) {
  return function Protected(props) {
    const { user } = useSession();
    if (!user) return <p>Please sign in</p>;
    return <Component {...props} user={user} />;
  };
}

const AccountPage = withLogin(Account);
```

Older code is full of these. They have drawbacks: you cannot see where a prop comes from, two of them can use the same prop name, and several of them make a deep tree. Prefer a hook, or a wrapper component. `memo` is a higher-order component that is still in daily use. Never create one while rendering, because each call gives a new component type, and its state is lost.

### Choosing

| Need | Pattern |
|---|---|
| other content in a fixed frame | `children` or slots |
| several parts that work together | compound components |
| the same behavior with another look | hook or headless component |
| the component repeats something with its data | render prop |
| reading old code | higher-order component |

Do not start with a pattern. Write the simple component first, and change it when a second or third use shows what must be flexible. A little repetition is cheaper than the wrong abstraction.

### Exercise

A `Card` has the props `title`, `titleIcon`, `showCloseButton`, `onClose`, `footerText` and `footerLink`. Give it a better interface, and show how a caller would use it.

### Solution

```jsx
function Card({ header, footer, children }) {
  return (
    <article className="card">
      {header && <header>{header}</header>}
      {children}
      {footer && <footer>{footer}</footer>}
    </article>
  );
}

function InvoiceCard({ onClose }) {
  return (
    <Card
      header={<>Invoice <button onClick={onClose}>Close</button></>}
      footer={<a href="/invoices">All invoices</a>}
    >
      <p>Due on Friday</p>
    </Card>
  );
}
```

The card keeps only the layout. Icons, buttons and links are the caller's choice, so a new wish needs no new prop.

### Key points

- Pass elements first. Many props that switch parts on and off are a sign that slots are missing.
- Compound components share state through context and leave the arrangement to the caller.
- Hooks have replaced most render props and higher-order components for sharing logic.
- Wait for real repeated use before you make a component flexible.

### Questions

Question: What is a compound component? Give an example.
Answer: A group of components that work together and share state implicitly, usually through context. Tabs with TabList, Tab and TabPanel are an example. The caller arranges the parts freely, and the outer component keeps the active tab.

Question: What is a higher-order component, and why is it less common today?
Answer: It is a function that takes a component and returns a new one with added behavior or props. Hooks share the same logic without extra layers in the tree, without hidden props and without name clashes, so they are preferred.

Question: How do you let a component work both controlled and uncontrolled?
Answer: Check whether the value prop is defined. If it is, show it and only call onChange. If it is not, keep the value in internal state that starts from defaultValue, and call onChange as well. The mode should not change during the life of the component.

Question: When is a render prop still a good choice?
Answer: When the component controls when and with which data the content appears, such as a table, a virtual list or a menu that passes the active item. The caller supplies a function that turns the data into elements.
