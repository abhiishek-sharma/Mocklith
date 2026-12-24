---
title: Effects and refs
level: intermediate
---

## Effects: connecting to outside systems
Rendering must be pure, and event handlers run when the user does something. One kind of work fits neither place: keeping something **outside React** in step with what is on the screen. A chat room must be connected while its page is visible. The browser tab should show the present title. A map library needs to be told the new position. For this, React has **effects**.

```jsx
import { useEffect, useState } from "react";

function WindowWidth() {
  const [width, setWidth] = useState(window.innerWidth);

  useEffect(() => {
    function update() {
      setWidth(window.innerWidth);
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return <p>{width} pixels wide</p>;
}
```

`useEffect` takes two arguments: a **setup** function and a list of **dependencies**. The setup may return a **cleanup** function.

### When the parts run

1. The component renders, and React updates the page.
2. React runs the setup, usually after the browser has drawn the new screen. The user is not kept waiting.
3. On a later render, React compares each dependency with its last value, using `Object.is`. If all are equal, nothing happens. If one differs, React runs the **cleanup of the last run** and then the new setup.
4. When the component leaves the page, React runs the last cleanup.

| Second argument | The effect runs |
|---|---|
| missing | after every render |
| `[]` | after the first render only |
| `[roomId]` | after the first render, and when `roomId` has changed |

Adding a component to the page is called **mounting**, and removing it is called **unmounting**.

### An effect with a dependency

```jsx
function ChatRoom({ roomId }) {
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    const connection = openConnection(roomId);
    connection.onMessage((message) => {
      setMessages((current) => [...current, message]);
    });
    return () => connection.close();
  }, [roomId]);

  return <MessageList messages={messages} />;
}
```

When `roomId` changes from "tea" to "coffee", the order is: render with "coffee", close "tea", open "coffee". The cleanup sees the values of its own render, so it closes the right connection.

Read the effect as one unit: "while this component shows this room, stay connected to it". Do not think in terms of "on mount" and "on update". If start and stop mirror each other, the effect is right for every order of events.

### Cleanup is not optional

Whatever the setup starts, the cleanup must stop.

| Setup | Cleanup |
|---|---|
| `addEventListener` | `removeEventListener` with the same function |
| `setInterval`, `setTimeout` | `clearInterval`, `clearTimeout` |
| open a socket or a subscription | close it |
| start a request | abort it or ignore its result |
| create a widget from another library | destroy it |

Without cleanup, each change of room would leave an open connection. The user would get messages from old rooms, and memory would grow.

In development, Strict Mode runs setup, cleanup and setup again right after mounting. If something is then visible twice, such as two messages or two timers, the cleanup is missing or incomplete. Do not try to block the second run with a flag. Repair the cleanup.

### Common mistakes

- **Making the setup `async`.** An async function returns a promise, and React expects a cleanup function or nothing. Define an async function inside the effect and call it.
- **Setting state in an effect without dependencies.** The state change renders, the render runs the effect, and the loop never ends.
- **Putting a new object in the dependencies.** `[{ page }]` is different on every render, so the effect always runs.

### When something else is better

An effect is for synchronization. If the work belongs to a click, put it in the click handler. If you only want to calculate something, do it while rendering. The third lesson of this chapter goes through these cases.

### Exercise

Write `Clock` that shows how many seconds have passed since it appeared. Use `setInterval`. The interval must stop when the component leaves the page, and the effect should run only once.

### Solution

```jsx
import { useEffect, useState } from "react";

function Clock() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return <p>{seconds} s</p>;
}
```

The updater function `(s) => s + 1` means that the effect does not read `seconds`. So it needs no dependency and does not restart each second.

### Key points

- An effect keeps an outside system in step with the props and state of a component.
- React runs it after the page is updated, and again when a dependency has changed.
- The cleanup runs before the next setup and when the component is removed.
- Strict Mode runs setup and cleanup one extra time to reveal missing cleanup.
- The setup function cannot be async.

### Questions

Question: When does the cleanup function of an effect run?
Answer: Before the effect runs again because a dependency changed, and when the component is removed from the page. It sees the props and state of the render that created it, so it can close exactly what that run opened.

Question: What is the difference between no second argument, an empty array and an array with values?
Answer: Without the argument, the effect runs after every render. With an empty array, it runs once after the first render. With values, it runs after the first render and whenever one of them differs from the last render.

Question: Why does my effect run twice in development?
Answer: Strict Mode mounts each component, runs the cleanup and runs the setup again, to check that the cleanup is complete. It does not happen in production. The right reaction is to write the missing cleanup, not to switch Strict Mode off.

Question: Why can the function passed to useEffect not be async?
Answer: An async function always returns a promise, but React uses the return value as the cleanup function. Declare an async function inside the effect, call it, and return a normal cleanup that aborts or ignores it.

## Dependencies and stale closures
Many bugs with effects come from one source: the function in the effect sees old values. To understand it, remember that a component is a function that runs again on each render. Each run has its own constants, and every function created in that run keeps them. This is a normal JavaScript closure.

```jsx
function Timer() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setCount(count + 1); // count is always 0 here
    }, 1000);
    return () => clearInterval(id);
  }, []);
  return <p>{count}</p>;
}
```

The effect ran once, in the first render, where `count` was 0. The interval keeps that function forever. It sets `0 + 1` each second, so the screen stops at 1. A function that uses values from an old render has a **stale closure**.

### The rule

Every value from the component that the effect reads belongs in the array: props, state, and functions or variables made from them. The array does not say when you **want** the effect to run. It describes what the code uses. The official ESLint plugin `eslint-plugin-react-hooks` checks this with the rule `exhaustive-deps`. Do not silence it. If the list makes the effect run too often, change the code so that it needs fewer dependencies.

Some values may be left out because they never change: setters from `useState`, `dispatch` from `useReducer`, refs from `useRef`, and everything that is defined outside the component.

### Ways to need fewer dependencies

**Use an updater function.** With `setCount((c) => c + 1)`, the effect no longer reads `count`. The timer above is then correct with `[]`.

**Move objects and functions into the effect.** An object that is built in the component is new on every render.

```jsx
function Room({ roomId, server }) {
  useEffect(() => {
    const options = { roomId, server }; // built inside
    const connection = connect(options);
    return () => connection.close();
  }, [roomId, server]);
}
```

If `options` stood outside the effect and in the array, the room would reconnect on every render, for example at each letter typed in a message box. Dependencies should be simple values such as strings and numbers wherever possible.

**Move code out of the component** if it uses no props and no state.

**Split the effect** if it does two unrelated things. Each effect should describe one connection.

### Reading a value without reacting to it

Sometimes an effect needs the latest value of something but should not run again when it changes. Look at a room that shows a message in the present theme when it connects. A change of theme should not reconnect the room, yet the linter asks for `theme` in the array.

Since React 19.2 there is a hook for this, `useEffectEvent`. It gives you a function that always sees the latest props and state, and that is not a dependency.

```jsx
import { useEffect, useEffectEvent } from "react";

function ChatRoom({ roomId, theme }) {
  const onConnected = useEffectEvent(() => {
    showToast("Connected", theme);
  });

  useEffect(() => {
    const connection = openConnection(roomId);
    connection.onOpen(() => onConnected());
    return () => connection.close();
  }, [roomId]);
}
```

Call such a function only from effects, or from code that an effect started, such as the callback above. Do not pass it to other components, and do not use it only to silence the linter. Ask: should the effect run again when this value changes? If yes, it is a dependency.

In older code the same is done with a ref that is updated after each render and read inside the callback.

### Stale closures without effects

The same thing happens wherever a function lives longer than its render: in a timer started by a click, in a function that waits for a server, in a listener that was registered once.

```jsx
async function handleSave() {
  await save(text);
  if (text !== "") showToast(`Saved: ${text}`);
}
```

Here `text` is the value from the moment of the click, even if the user has typed more since. In this case that is what you want. Decide each time whether you need the value of then or the value of now. For the value of now, use an updater function or a ref.

### Finding the reason for too many runs

If an effect runs on every render, log the dependencies and compare them between two renders. The one that is never equal to itself is the object, array or function that is made new each time. Move it, or cache it with `useMemo` or `useCallback`.

### Exercise

This search runs on every render of the page, although the text did not change. Find the reason and repair it.

```jsx
function Results({ text }) {
  const query = { text, limit: 20 };
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let active = true;
    search(query).then((found) => {
      if (active) setRows(found);
    });
    return () => { active = false; };
  }, [query]);
  return <Rows rows={rows} />;
}
```

### Solution

```jsx
function Results({ text }) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let active = true;
    search({ text, limit: 20 }).then((found) => {
      if (active) setRows(found);
    });
    return () => { active = false; };
  }, [text]);
  return <Rows rows={rows} />;
}
```

`query` was a new object on each render, so the comparison always failed. It was even an endless loop: the answer set the state, and the new render started the next search. Now the effect depends on the string `text`, which is equal as long as the text is equal.

### Key points

- Functions keep the props and state of the render in which they were created.
- List every value that the effect reads. The linter rule `exhaustive-deps` finds what is missing.
- Reduce dependencies by changing the code: updater functions, objects built inside, code moved out.
- `useEffectEvent` reads the latest values without making the effect run again.

### Questions

Question: What is a stale closure in React?
Answer: It is a function that still uses props or state from an earlier render, because it was created there and lives longer, for example in an interval. It sees old values. Fix it with correct dependencies, an updater function, an effect event or a ref.

Question: An interval with an empty dependency array calls setCount(count + 1), and the number stops at 1. Explain.
Answer: The callback was created in the first render, where count is 0, and it is never replaced. It sets 1 every time. Use setCount(c => c + 1), so that the callback does not need count at all.

Question: Is it fine to leave a value out of the array because the effect should not run when it changes?
Answer: Not by simply omitting it, because the effect then uses an old value when it runs for another reason. Read it inside a function from useEffectEvent, or change the code so that the value is not needed. The array must describe what the code reads.

Question: An effect runs after every render although the dependencies look the same. What is the cause?
Answer: One of them is an object, array or function that is created during rendering, so its reference is new each time. Build it inside the effect, depend on its simple fields, or memoize it.

## When you do not need an effect
Effects are easy to reach for, and much React code has too many. Each needless effect adds an extra render, a moment in which the screen shows something old, and a place where values can go out of step. Before you write one, ask: **is there a system outside React that I must keep in step?** If not, there is nearly always a simpler way.

### Calculating something from props or state

```jsx
// Not good: state that is copied from other state
const [visible, setVisible] = useState([]);
useEffect(() => {
  setVisible(products.filter((p) => p.name.includes(text)));
}, [products, text]);

// Good: calculated while rendering
const visible = products.filter((p) => p.name.includes(text));
```

The first version renders twice for each letter. In the first of the two renders, the list still belongs to the old text. The second version cannot be wrong. If the filter is slow, wrap it in `useMemo`.

### Reacting to a user action

Suppose a message should appear after a product is put in the cart. An effect that watches the cart seems to do it:

```jsx
useEffect(() => {
  if (cart.length > 0) showToast("Added to cart");
}, [cart]);
```

It also shows the message when the page loads with a saved cart, and when an item is removed. The effect knows only that the cart is different, not why. The click handler knows why. Put `showToast` there.

The same holds for sending an order, tracking a click or going to another page after a form was saved. If the reason is an event, use the handler. If the reason is that the component is visible, use an effect. A request that counts a page view is an example of the second.

### Resetting state when a prop changes

A form should start empty when another user is selected. An effect that sets all fields to `""` works, but it first shows the old text for a moment, and you must remember every field. Give the component a `key` instead:

```jsx
<ProfileForm key={user.id} user={user} />
```

A new key means a new component with fresh state.

### Chains of effects

Effect A changes a state, effect B watches it and changes another one, effect C watches that. Each link costs a render, and the order is hard to follow. Work out the final result in one place: in the event handler, or in a reducer, which the next chapter explains.

### Telling the parent

```jsx
// Not good: the parent hears about it one render late
useEffect(() => {
  onChange(isOn);
}, [isOn, onChange]);

// Good: both change in one event
function toggle() {
  const next = !isOn;
  setIsOn(next);
  onChange(next);
}
```

React batches both changes into one render. Often it is better still to let the parent own the state and pass `isOn` down.

### Starting the app

Code that must run once when the program starts, such as setting up error reporting, does not need a component. Put it in `main.jsx` before `createRoot`. Remember that an effect with `[]` runs once per mounted component, and twice in development.

### Reading from an outside store

If you read a value that lives outside React and changes over time, an effect with `addEventListener` works, but `useSyncExternalStore` is made for this. The lesson on every hook shows it.

### What about loading data?

A request while the component is visible is a real case for an effect, since the server is outside React. But plain effects leave much to you: races, caching, errors, repeated requests. Chapter 5 shows the problem and better tools.

### A quick decision table

| What you want | Where it goes |
|---|---|
| a value from other values | calculate while rendering |
| a slow value from other values | `useMemo` |
| do something after a click | event handler |
| fresh state for another item | `key` |
| listen to the browser, a socket, a widget | effect |
| run once at program start | module code |

### Exercise

Remove every effect from this component without changing what the user sees.

```jsx
function Cart({ items }) {
  const [total, setTotal] = useState(0);
  const [ordered, setOrdered] = useState(false);
  useEffect(() => {
    setTotal(items.reduce((sum, item) => sum + item.price, 0));
  }, [items]);
  useEffect(() => {
    if (ordered) sendOrder(items);
  }, [ordered]);
  return <button onClick={() => setOrdered(true)}>Pay {total}</button>;
}
```

### Solution

```jsx
function Cart({ items }) {
  const total = items.reduce((sum, item) => sum + item.price, 0);
  return <button onClick={() => sendOrder(items)}>Pay {total}</button>;
}
```

The total follows from the items. The order is the result of a click, so it belongs to the handler. The old version had a real danger: in development, a component that mounts with `ordered` set would send the order twice.

### Key points

- Use an effect only to keep something outside React in step with the component.
- Calculate derived values while rendering.
- Work caused by an event belongs in the event handler.
- Reset state with a `key`, not with an effect.
- Chains of effects cost renders and hide the logic.

### Questions

Question: How do you decide between an effect and an event handler?
Answer: Ask why the code should run. If the user did something, such as a click or a submit, use the handler, which knows exactly what happened. If the code should run because the component is on the screen with certain props, use an effect.

Question: What is wrong with copying a prop into state with an effect?
Answer: It renders twice for each change, and the first of the two shows the old value. The copy can also go out of step. Use the prop directly, calculate from it, or give the component a key if it should start fresh for a new item.

Question: You see three effects that each set state which the next one watches. How do you improve this?
Answer: Compute the final state in one step, in the event handler that started the chain or in a reducer. Values that follow from others are calculated while rendering. This removes the extra renders and makes the logic readable from top to bottom.

Question: Name three proper uses of useEffect.
Answer: Subscribing to a browser event or a socket, controlling a widget from a library that is not written in React, and starting a request while a component is visible. In each, something outside React must be started and stopped with the component.

## Refs: values without renders and access to the DOM
Sometimes a component must remember something that is not shown, such as the id of a timer. And sometimes you need the real DOM element, for example to put the cursor into a field. Both are jobs for a **ref**.

`useRef(initial)` returns an object with one property, `current`. React gives you the same object on every render. You may change `current` at any time, and React does **not** render because of it.

| Question | State | Ref |
|---|---|---|
| Changing it renders | yes | no |
| Change it by | the setter | writing to `ref.current` |
| Read it while rendering | yes | no |
| Use it for | everything on the screen | timer ids, DOM nodes, last values |

### A value that nobody sees

```jsx
import { useRef, useState } from "react";

function Stopwatch() {
  const [seconds, setSeconds] = useState(0);
  const timer = useRef(null);

  function start() {
    if (timer.current !== null) return;
    timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
  }
  function stop() {
    clearInterval(timer.current);
    timer.current = null;
  }
  return (
    <p>
      {seconds} s <button onClick={start}>Start</button>
      <button onClick={stop}>Stop</button>
    </p>
  );
}
```

The number is on the screen, so it is state. The id of the timer is only needed by the handlers, so it is a ref. A plain variable would be lost on the next render. A complete version would also stop the timer in the cleanup of an effect, in case the component is removed while it runs.

Do not read or write `ref.current` while rendering. React cannot know that the result depends on it, so the screen may show an old value. Use refs in handlers and effects.

### Getting a DOM element

Pass a ref to a built-in tag with the prop `ref`. After React has put the element into the page, `current` holds it. When the element is removed, React sets it to `null`.

```jsx
function SearchPage() {
  const input = useRef(null);
  return (
    <>
      <button onClick={() => input.current.focus()}>Search</button>
      <input ref={input} aria-label="Search text" />
    </>
  );
}
```

Good uses are focus, selection, scrolling, measuring, playing media, and handing the element to another library. Do not use a ref to change text, classes or children. React controls those, and the next render may undo your change or fail.

### Refs to your own components

Since React 19, `ref` is an ordinary prop of function components. The component decides which element gets it.

```jsx
function TextField({ label, ref, ...rest }) {
  return (
    <label>
      {label} <input ref={ref} {...rest} />
    </label>
  );
}
```

Before version 19, a function component had to be wrapped: `forwardRef((props, ref) => ...)`. You will see this in many libraries, and it still works.

If the parent should get only a few actions and not the whole element, use `useImperativeHandle`:

```jsx
import { useImperativeHandle, useRef } from "react";

function VideoBox({ src, ref }) {
  const video = useRef(null);
  useImperativeHandle(ref, () => ({
    play: () => video.current.play(),
    restart: () => { video.current.currentTime = 0; },
  }), []);
  return <video ref={video} src={src} />;
}
```

This is for actions that cannot be said with props. If something can be a prop, such as `isOpen`, make it a prop.

### Callback refs

`ref` also accepts a function. React calls it with the element when it appears. Since React 19 the function can return a cleanup, which runs when the element goes away. This is useful for measuring and for lists, where you cannot call `useRef` in a loop.

```jsx
const rows = useRef(new Map());

const list = items.map((item) => (
  <li
    key={item.id}
    ref={(node) => {
      rows.current.set(item.id, node);
      return () => rows.current.delete(item.id);
    }}
  >
    {item.name}
  </li>
));
```

Now `rows.current.get(id).scrollIntoView()` reaches any row.

### Exercise

Write a chat box that scrolls to the newest message each time a message is added. The messages come as the prop `messages`.

### Solution

```jsx
import { useEffect, useRef } from "react";

function ChatLog({ messages }) {
  const end = useRef(null);
  useEffect(() => {
    end.current.scrollIntoView({ block: "nearest" });
  }, [messages.length]);
  return (
    <div style={{ height: 300, overflow: "auto" }}>
      {messages.map((message) => (
        <p key={message.id}>{message.text}</p>
      ))}
      <div ref={end} />
    </div>
  );
}
```

Scrolling is a command to the DOM, so it goes into an effect. When the effect runs, the new message is already in the page.

### Key points

- A ref is an object that stays the same between renders, and changing it does not render.
- What the user sees belongs in state. Ids, nodes and other hidden values belong in refs.
- Read and write refs in handlers and effects, not while rendering.
- `ref` on a built-in tag gives the DOM element. In React 19, `ref` is a normal prop of your own components.

### Questions

Question: What is the difference between useRef and useState?
Answer: Both keep a value between renders. Changing state through its setter renders the component, while changing ref.current does not. So state is for what is shown, and refs are for hidden values such as timer ids and DOM elements.

Question: Why should you not read ref.current while rendering?
Answer: Changing a ref does not cause a render, so the screen could show an old value, and React cannot see the dependency. It also makes the component impure, which breaks features that render more than once. If the value affects the output, it should be state.

Question: How does a parent focus an input that lives inside a child component?
Answer: The parent creates a ref and passes it as a prop, and the child puts it on the input. In React 19, ref is a normal prop, and before that the child needed forwardRef. If only focus should be allowed, the child exposes a small object with useImperativeHandle.

Question: When is changing the DOM directly acceptable in a React app?
Answer: When React does not manage that aspect, such as focus, scroll position, text selection, media playback or a widget from another library in an empty container. Do not add, remove or edit nodes that React rendered.
