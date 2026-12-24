---
title: React
group: frameworks
summary: Build interfaces from components, manage state and keep rendering fast and correct.
aliases: React.js, ReactJS
---

# Basic

## Components return a description of the screen
A React component is a function that returns JSX, a syntax that looks like HTML but compiles to plain JavaScript calls. The result is only a description of what the screen should show. React compares it with the previous description and updates the real page for you. You write what the screen should look like for the current data, not the steps to change it. Component names must start with a capital letter, because React treats lowercase tags such as `div` as built-in HTML elements.

```jsx
function Greeting() {
  const name = 'Meera';
  return (
    <section>
      <h1>Hello, {name}</h1>
      <p>You have 3 new messages.</p>
    </section>
  );
}
```

Question: What does a component return, and what does React do with it?
Answer: It returns JSX, which describes how the screen should look for the current data. React compares that description with the previous one and makes the needed changes to the real page.

## Props pass data from parent to child
Props are the inputs of a component. A parent sets them like HTML attributes, and the child receives them as one object. They let you reuse the same component with different data. A child must treat props as read-only. When a child needs to report something, such as a click, the parent passes a function as a prop and the child calls it. Data moves down and events move up, so you can find the owner of any value by following the tree.

```jsx
function PriceTag({ amount, onRemove }) {
  return (
    <div>
      <span>{amount} EUR</span>
      <button onClick={onRemove}>Remove</button>
    </div>
  );
}

function Cart({ item, removeItem }) {
  return <PriceTag amount={item.price} onRemove={() => removeItem(item.id)} />;
}
```

Question: A child component needs to change data that its parent owns. How should it do that?
Answer: The parent passes a function as a prop and the child calls it. The parent then changes its own data, because props are read-only for the child.

## State makes a component remember
State is data that a component keeps between renders. `useState` gives you the current value and a function to change it. Calling that function asks React to run the component again with the new value. A normal variable does not work here, because it is created again on every render and changing it tells React nothing.

The value you read is fixed for one render. If the next value depends on the last one, pass a function to the setter. Never change an object or array in state directly. Make a new one, because React uses the new reference to detect the change.

```jsx
import { useState } from 'react';

function Counter() {
  const [count, setCount] = useState(0);

  function addTwo() {
    setCount((c) => c + 1);
    setCount((c) => c + 1);
  }

  return <button onClick={addTwo}>Count: {count}</button>;
}
```

Question: Why does calling setCount(count + 1) twice in one click add only one?
Answer: The value of count is fixed for that render, so both calls ask for the same next value. Passing a function to the setter works, because each function receives the latest queued value.

## Lists need stable keys
To show a list, you map an array to elements and give each one a `key`. The key tells React which item is which between renders, so it can keep the right state and page element with each item. Use an id that comes from the data. The array index looks fine at first, but when you insert, delete or sort items, the index now points at a different item. Then typed text or a ticked box can appear on the wrong row.

```jsx
function TaskList({ tasks }) {
  return (
    <ul>
      {tasks.map((task) => (
        <li key={task.id}>
          <input type="checkbox" /> {task.title}
        </li>
      ))}
    </ul>
  );
}
```

Question: What can go wrong if you use the array index as the key in a list that can be sorted?
Answer: After sorting, the same index belongs to a different item, so React keeps the old element and its state for the wrong item. Text in inputs or ticked boxes can then show on the wrong row.

# Intermediate

## Effects connect to outside systems
Rendering must be pure: the same inputs give the same JSX and nothing else changes. `useEffect` is the place for work outside React, such as a socket, a timer or a browser API. It runs after React has updated the page. The dependency list tells React when to run it again, and the function you return cleans up before the next run and when the component leaves the page.

The usual bug is a missing dependency. The effect then keeps using old values from an earlier render, which is called a stale closure. In development, Strict Mode runs setup and cleanup one extra time to show you missing cleanup.

```jsx
useEffect(() => {
  const socket = connectToRoom(roomId);
  socket.on('message', addMessage);
  return () => socket.close();
}, [roomId, addMessage]);
```

Question: Why should an effect that opens a connection return a function?
Answer: React calls that function before the effect runs again and when the component is removed. Without it, old connections stay open, so you leak resources and can handle the same message twice.

## Derived values do not belong in state
If you can calculate a value from props or existing state, calculate it while rendering. Do not store it in a second state variable and copy it over with an effect. The copy causes an extra render, and for a moment the screen shows the old value. Two copies of one fact can also stop matching. Keep the smallest set of state that describes the situation, and derive the rest. If the calculation is slow, cache it with `useMemo`.

```jsx
function ProductSearch({ products }) {
  const [text, setText] = useState('');
  const visible = products.filter((p) =>
    p.name.toLowerCase().includes(text.toLowerCase()),
  );

  return (
    <>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <p>{visible.length} products found</p>
    </>
  );
}
```

Question: Why is it a mistake to keep a filtered list in its own state and update it with an effect?
Answer: The filtered list can always be calculated from the full list and the search text. A stored copy adds an extra render and can get out of step with the values it came from.

## Custom hooks and the rules of hooks
A custom hook is a function whose name starts with `use` and which calls other hooks. It lets components share logic, not data: each component that calls it gets its own separate state. Hooks must be called at the top level of a component or another hook, never inside a condition or loop. React matches each hook call to its stored state by the order of the calls. If a condition skips one, every later hook would read the wrong slot.

```jsx
function useOnlineStatus() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return online;
}
```

Question: Why must hooks not be called inside an if statement?
Answer: React links each hook to its stored state by call order. If a condition skips a hook on one render, the order changes and the later hooks would be matched with the wrong state.

## Sharing state with context
When two components need the same state, first move it to their closest shared parent and pass it down. If many levels only pass it along, context helps. A provider sets a value, and any component below it can read that value with `useContext`. It fits data that many places need and that changes rarely, such as the theme or the signed-in user.

Context only delivers a value. It does not manage it. Every component that reads the context renders again when the value changes, even if it uses only one field. Splitting contexts by topic limits that. An object created in the provider on each render also counts as a new value.

```jsx
const ThemeContext = createContext('light');

function App() {
  const [theme, setTheme] = useState('dark');
  return (
    <ThemeContext.Provider value={theme}>
      <Page onToggle={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
    </ThemeContext.Provider>
  );
}

function Panel() {
  const theme = useContext(ThemeContext);
  return <div className={`panel-${theme}`}>Settings</div>;
}
```

Question: What performance problem can one large context cause?
Answer: Every component that reads it renders again whenever its value changes, even if the part it uses stayed the same. Splitting it into smaller contexts, or keeping state closer to where it is used, reduces this.

# Advanced

## Render, reconcile and commit
An update has two main steps. In the render phase, React calls your components and compares the new tree with the old one. This comparison is called reconciliation. In the commit phase, React applies the differences to the page and then runs effects. The render phase can be paused, repeated or thrown away, so it must have no side effects. A commit runs from start to finish.

When React compares trees, the same component type at the same position keeps its state, and a different type destroys the old subtree. This explains two common bugs. A component defined inside another one is a new type on every render, so its state resets. And a form for user A keeps its text when you switch to user B, unless you change its `key`.

```jsx
function ProfilePage({ userId }) {
  return <ProfileForm key={userId} userId={userId} />;
}
```

Question: Why does changing a component's key reset its state?
Answer: React uses type, position and key to decide whether it is the same component as before. A new key means a different component, so React removes the old one with its state and creates a fresh one.

## Memoization and what breaks it
When a component renders, its children render too by default. That is often cheap, so measure first with the React Profiler. `memo` skips a child when its props are equal to the last ones, compared one by one with a shallow check. `useMemo` caches a value and `useCallback` caches a function, so that their references stay the same.

One new object, array or function in the props defeats `memo`, because it is a new reference each time. React Compiler, a build tool, can add this caching for you if your components follow the rules of React. It does not fix slow work, a badly placed state or a list with thousands of rows. Moving state down or showing only the visible rows helps more there.

```jsx
const Row = memo(function Row({ item, onSelect }) {
  return <li onClick={() => onSelect(item.id)}>{item.name}</li>;
});

function List({ items }) {
  const [selected, setSelected] = useState(null);
  const onSelect = useCallback((id) => setSelected(id), []);
  return (
    <ul data-selected={selected}>
      {items.map((i) => <Row key={i.id} item={i} onSelect={onSelect} />)}
    </ul>
  );
}
```

Question: You wrapped a child in memo but it still renders every time its parent does. What is the likely cause?
Answer: The parent probably passes a new object, array or function on each render, so the shallow comparison sees a changed prop. Keep that reference stable, for example with useCallback or useMemo, or move the value out of the parent.

## Transitions keep typing responsive
Some updates are urgent, such as showing a typed letter. Others can wait, such as drawing a big result list. `startTransition` marks an update as not urgent. React can then pause that render when the user types again, and start over with the newer value. `isPending` lets you show that new content is on its way. `useDeferredValue` does a similar job when you only receive the value and do not control the setter.

A transition does not make the work faster. React can pause between components, not in the middle of one slow function. Also keep the state of the input itself out of the transition, or typing will lag.

```jsx
function Search({ items }) {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [isPending, startTransition] = useTransition();

  function onChange(e) {
    const next = e.target.value;
    setText(next);
    startTransition(() => setQuery(next));
  }

  return (
    <>
      <input value={text} onChange={onChange} />
      <Results items={items} query={query} dimmed={isPending} />
    </>
  );
}
```

Question: How does a transition keep an input responsive if the slow list still has to render?
Answer: The input update is urgent and shows at once, while the list update has lower priority. React can pause or drop the list render when a new key press comes, so the slow work does not block typing.

## Server Components and the client boundary
Server Components run on the server or at build time, and their code is never sent to the browser. They can read a database directly and keep large libraries out of the download. They cannot use state, effects or event handlers. A file that starts with `'use client'` marks a boundary: that file and everything it imports becomes part of the browser code. Client Components are usually still rendered to HTML on the server first, then made interactive in the browser, which is called hydration.

Props that cross the boundary must be serializable, so ordinary functions cannot pass. Everything you pass is visible to the user, so send only the needed fields. A Client Component can still show Server Components that it receives as `children`.

```jsx
// ProductPage.jsx, a Server Component
import { db } from './db';
import { BuyButton } from './BuyButton'; // this file starts with 'use client'

export async function ProductPage({ id }) {
  const product = await db.product.findById(id);
  return (
    <article>
      <h1>{product.name}</h1>
      <BuyButton productId={product.id} />
    </article>
  );
}
```

Question: Why should you avoid passing a whole database record from a Server Component to a Client Component?
Answer: Props that cross the boundary are serialized and sent to the browser, so the user can read every field, including private ones. Send only the fields that the Client Component needs.
