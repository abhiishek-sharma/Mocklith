---
title: In depth
level: advanced
---

## Render, reconcile and commit
An update has two main steps. In the render phase, React calls your components and compares the new tree with the old one. This comparison is called reconciliation. In the commit phase, React applies the differences to the page and then runs effects. The render phase can be paused, repeated or thrown away, so it must have no side effects. A commit runs from start to finish.

When React compares trees, the same component type at the same position keeps its state, and a different type destroys the old subtree. This explains two common bugs. A component defined inside another one is a new type on every render, so its state resets. And a form for user A keeps its text when you switch to user B, unless you change its `key`.

```jsx
function ProfilePage({ userId }) {
  return <ProfileForm key={userId} userId={userId} />;
}
```

### Key points

- React uses type, position and key to decide whether it is the same component as before.

### Questions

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

### Key points

- The parent probably passes a new object, array or function on each render, so the shallow comparison sees a changed prop.

### Questions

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

### Key points

- The input update is urgent and shows at once, while the list update has lower priority.

### Questions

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

### Key points

- Props that cross the boundary are serialized and sent to the browser, so the user can read every field, including private ones.

### Questions

Question: Why should you avoid passing a whole database record from a Server Component to a Client Component?
Answer: Props that cross the boundary are serialized and sent to the browser, so the user can read every field, including private ones. Send only the fields that the Client Component needs.
