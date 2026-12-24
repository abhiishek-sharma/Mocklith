---
title: Performance
level: advanced
---

## Finding and fixing slow screens
Performance work often starts at the wrong end: someone wraps every function in `useCallback` and hopes. Start by measuring. Most renders are fast and need no care. The problem is usually in one place.

### Which kind of slow?

| What users notice | Where to look |
|---|---|
| the first page takes long to appear | size of the JavaScript, images, server |
| typing or clicking feels late | long work after each event |
| scrolling jerks | too many elements, work in scroll handlers |
| data appears late | chains of requests |

Only the second and third are about rendering. For the first, look at the network panel of the browser, not at React.

### Measuring

Always test with a **production build** on a slow device, or with the CPU slowed down in the performance panel. The development build does many checks and gives wrong numbers.

The **Profiler** in the React Developer Tools records an interaction. It shows each commit, which components rendered and how long each took. Switch on the option that records why each component rendered. Look for two things: a component that is slow itself, and a fast component that renders a thousand times.

In code, the `Profiler` component reports times:

```jsx
import { Profiler } from "react";

function report(id, phase, actualDuration) {
  if (actualDuration > 16) console.log(id, phase, actualDuration.toFixed(1));
}

const page = (
  <Profiler id="ProductTable" onRender={report}>
    <ProductTable />
  </Profiler>
);
```

16 milliseconds is the time for one frame at 60 frames per second. `actualDuration` is the time spent on this part in this commit.

### Move state closer to its use

The best optimization is often not to render at all. Here each letter renders the whole page:

```jsx
function Page() {
  const [text, setText] = useState("");
  return (
    <main>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <p>{text.length} letters</p>
      <SlowReport />
    </main>
  );
}
```

Only two lines need `text`. Put them, with the state, into their own component `<Counter />`, and `SlowReport` no longer renders. If the state must wrap the slow part, let the wrapper take it as `children`, as shown in the chapter before. Both changes need no memoization and cannot break.

### Do less work per render

Look for expensive steps in the component: sorting ten thousand rows, building a large lookup table, formatting dates with a new `Intl.DateTimeFormat` for each row. Create the formatter once outside the component. Replace a `find` inside a `map` by a `Map` that you build once. The next lesson shows how to cache results.

### Long lists

A table with 10,000 rows is slow whatever you do in React, because the browser must build and lay out all those elements. The user sees about 20. **Virtualization**, also called windowing, renders only the visible rows and a few around them, inside a box that has the full height.

```jsx
import { useState } from "react";

function VirtualList({ items, rowHeight = 32, height = 320 }) {
  const [top, setTop] = useState(0);
  const first = Math.max(0, Math.floor(top / rowHeight) - 3);
  const count = Math.ceil(height / rowHeight) + 6;
  const visible = items.slice(first, first + count);
  return (
    <div
      style={{ height, overflow: "auto" }}
      onScroll={(event) => setTop(event.currentTarget.scrollTop)}
    >
      <div style={{ height: items.length * rowHeight, position: "relative" }}>
        {visible.map((item, i) => (
          <div
            key={item.id}
            style={{
              position: "absolute",
              top: (first + i) * rowHeight,
              height: rowHeight,
            }}
          >
            {item.name}
          </div>
        ))}
      </div>
    </div>
  );
}
```

This version needs rows of equal height. Libraries such as TanStack Virtual handle different heights, grids and keyboard focus. Note the price: search in the page with the browser does not find rows that are not there, and screen readers need extra attributes. Showing pages of 50 rows is often the simpler answer.

### A smaller download

- Split the code by route with `lazy`.
- Look at the bundle with an analyzer. One date or chart library is often larger than your own code.
- Import single functions, not whole packages, if the package does not support removing unused code.
- Give images a size and the right format, and use `loading="lazy"` below the first screen.

Three measures describe the experience: **LCP**, when the main content appears, **INP**, how fast the page answers to input, and **CLS**, how much the layout jumps. They come from real visits and tell you whether your work mattered.

### Exercise

A page has a clock that updates each second in the top component. The Profiler shows that a large table renders every second. The team suggests `memo` for the table and its 40 cells. What do you suggest?

### Solution

Move the clock with its state and its interval into a component `Clock`. The state change then renders only the clock. The page and the table are not touched, and no `memo` is needed. With `memo`, each prop of the table would have to stay equal forever, which one careless arrow function can break.

### Key points

- Measure first, on a production build, and find the one slow place.
- Move state down or pass children, so that less renders.
- Show long lists in pages or windows.
- For slow first loads, look at the size of the code and at requests, not at renders.

### Questions

Question: A user says that the app is slow. How do you begin?
Answer: I find out which moment is slow: first load, typing, scrolling or waiting for data. For interactions I record it with the Profiler on a production build with a slowed CPU, look for the component that takes the time or renders too often, change one thing and measure again.

Question: How can you avoid renders without memo?
Answer: Keep state in the smallest component that needs it, so its change does not touch the rest. Or pass the slow part as children, because its element stays the same object when only the wrapper's state changes.

Question: What is list virtualization, and what are its drawbacks?
Answer: Only the rows in view are rendered, positioned inside a container with the full height. This keeps the number of elements small. Drawbacks are more code, problems with rows of unknown height, browser search that misses hidden rows, and more work for accessibility.

Question: Why should you not measure performance in development mode?
Answer: The development build has extra checks and warnings, and Strict Mode renders components twice. Times are much higher and spread differently than in production. Use a production or profiling build.

## Memoization by hand and with the React Compiler
**Memoization** means to keep a result and return it again when the inputs are the same. React offers it in three forms, and a build tool can now add it for you.

### The three tools

| Tool | Remembers | Use it when |
|---|---|---|
| `memo(Component)` | the output of a component for equal props | it is slow and often gets equal props |
| `useMemo(fn, deps)` | a value | the calculation is slow, or the reference must stay |
| `useCallback(fn, deps)` | a function | it goes to a `memo` component or into dependencies |

`useCallback(fn, deps)` is the same as `useMemo(() => fn, deps)`.

```jsx
import { memo, useCallback, useMemo, useState } from "react";

const Row = memo(function Row({ product, onPick }) {
  return <li onClick={() => onPick(product.id)}>{product.name}</li>;
});

function ProductList({ products }) {
  const [picked, setPicked] = useState(null);
  const sorted = useMemo(
    () => products.toSorted((a, b) => a.name.localeCompare(b.name)),
    [products]
  );
  const handlePick = useCallback((id) => setPicked(id), []);
  return (
    <>
      <p>Picked: {picked ?? "none"}</p>
      <ul>
        {sorted.map((product) => (
          <Row key={product.id} product={product} onPick={handlePick} />
        ))}
      </ul>
    </>
  );
}
```

When a row is picked, `ProductList` renders. The sorting is skipped, since `products` is the same array. Each `Row` gets the same `product` object and the same function, so `memo` skips all of them.

### How memo compares

`memo` compares each prop of the old and the new render with `Object.is`. This is a **shallow** comparison. Two objects with the same content are different.

```javascript
const same = (a, b) => {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.is(a[key], b[key]))
  );
};
const style = { color: "red" };
console.log(same({ size: 2, style }, { size: 2, style }));
console.log(same({ size: 2, style }, { size: 2, style: { color: "red" } }));
console.log(same({ onPick: () => 1 }, { onPick: () => 1 }));
```

Output:
```text
true
false
false
```

So one `style={{ ... }}`, one `onPick={() => ...}` or one `items={list.filter(...)}` in the parent makes `memo` useless. The component then pays for the comparison **and** renders. `children` written as JSX is a new object each time as well. All props must be stable, or none of it helps.

`memo` also does not stop renders that come from the component's own state or from a context it reads.

### When not to use them

Each use costs memory, a comparison and readability. A component that renders in a tenth of a millisecond gains nothing. The dependency lists can be wrong and then show old data. Treat these tools as an optimization: the program must be correct without them. React may throw a cached value away.

### React Compiler

The **React Compiler** is a build plugin that adds memoization automatically. It reads your components, works out which values depend on which inputs, and writes code that reuses the parts whose inputs did not change. Version 1.0 appeared in 2025. It works with React 19, and with 17 and 18 through a small extra package.

It is finer than handwritten code. It can cache single pieces of JSX inside a component, also after an early return, where you could not call `useMemo`. New objects and arrow functions in props are no longer a problem, because the compiler keeps their references stable.

It has one condition: your code follows the **rules of React**. Components and hooks are pure, props and state are never changed in place, refs are not read while rendering, and hooks are called at the top level. If the compiler sees that a component breaks a rule, it skips that component and leaves it as it was. The ESLint plugin of the hooks reports such places. The directive `"use no memo"` at the top of a function takes it out by hand while you look for a problem.

What it does not do:

- make a single slow calculation fast on its first run
- repair state in the wrong place, a long list or a slow server
- cache across different components: two components that call the same slow function both pay

With the compiler, you write new code without `memo`, `useMemo` and `useCallback`, and use them only where you need exact control, for example for a value in the dependencies of an effect. In existing code, leave them until you have tests, since removing them can change the result. The developer tools mark components that the compiler has treated.

### Exercise

Why does `Chart` render each time the user types, and how do you repair it without the compiler?

```jsx
const Chart = memo(SlowChart);

function Report({ rows }) {
  const [note, setNote] = useState("");
  return (
    <>
      <input value={note} onChange={(e) => setNote(e.target.value)} />
      <Chart
        points={rows.map((row) => row.total)}
        options={{ color: "teal" }}
      />
    </>
  );
}
```

### Solution

```jsx
const Chart = memo(SlowChart);
const options = { color: "teal" };

function Report({ rows }) {
  const [note, setNote] = useState("");
  const points = useMemo(() => rows.map((row) => row.total), [rows]);
  return (
    <>
      <input value={note} onChange={(e) => setNote(e.target.value)} />
      <Chart points={points} options={options} />
    </>
  );
}
```

Both props were new on each render. The constant object moves out of the component, and the calculated array is memoized. An even simpler repair is to put the input with its state into its own component.

### Key points

- `memo` skips a component when all props are equal by `Object.is`.
- A new object, array or function in the props defeats it.
- `useMemo` keeps a value and `useCallback` keeps a function between renders.
- The React Compiler adds memoization at build time for code that follows the rules of React.
- None of this replaces good placement of state.

### Questions

Question: What is the difference between useMemo and useCallback?
Answer: useMemo runs a function and remembers its result. useCallback remembers the function itself without calling it. useCallback(fn, deps) equals useMemo(() => fn, deps).

Question: A component wrapped in memo still renders each time. Give three possible reasons.
Answer: A prop is a new object, array, function or JSX child on each render. The component's own state changed. Or it reads a context whose value changed. The Profiler can show which one it is.

Question: Should you wrap every component in memo?
Answer: No. The comparison costs time and the code becomes harder to read, while most components render quickly. Use it where the Profiler shows a slow component that often gets equal props. With the React Compiler, handwritten memo is rarely needed.

Question: What does the React Compiler do, and what does it require?
Answer: It analyzes components at build time and inserts caching, so that values, functions and pieces of JSX are reused when their inputs are unchanged. It requires code that follows the rules of React, such as purity and no mutation of props and state. It skips components that it cannot compile safely.

## Transitions and deferred values
A search page filters 5,000 products. On each key press React must render the new list, which takes 200 milliseconds. The letter that the user typed appears only when the list is ready. Typing feels broken. The two updates have different urgency: the letter must appear at once, and the list may follow. React needs to know this from you.

### startTransition

```jsx
import { useState, useTransition } from "react";

function Search({ products }) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleChange(event) {
    const next = event.target.value;
    setText(next); // urgent
    startTransition(() => setQuery(next)); // may wait
  }
  return (
    <>
      <input value={text} onChange={handleChange} />
      <div style={{ opacity: isPending ? 0.6 : 1 }}>
        <ProductTable products={products} query={query} />
      </div>
    </>
  );
}
```

State changes inside `startTransition` are marked as **not urgent**. React first shows the letter. Then it renders the list in the background, in small slices. If another key arrives, React drops the unfinished list, shows the letter and starts the list again with the newer text. `isPending` is true while the background work runs.

Two conditions are necessary.

- The input must have its own urgent state. If `text` itself were changed in the transition, the letter would be late.
- The slow part must be made of many components, or be wrapped so that it is skipped in the urgent render. React can pause **between** components, not inside one long loop. And since `Search` renders for `text` too, `ProductTable` should be a `memo` component or be handled by the compiler. Otherwise it renders in the urgent update as well, with the old query.

A transition does not make the work faster. It keeps the page usable during the work.

### useDeferredValue

Sometimes you do not control the setter, because the value comes as a prop. `useDeferredValue` gives you a copy that may lag behind.

```jsx
import { memo, useDeferredValue } from "react";

const SlowList = memo(ProductTable);

function Results({ products, text }) {
  const query = useDeferredValue(text);
  const isOld = query !== text;
  return (
    <div style={{ opacity: isOld ? 0.6 : 1 }}>
      <SlowList products={products} query={query} />
    </div>
  );
}
```

React renders first with the old `query`, which is quick, because `SlowList` skips. Then it tries a second render with the new one in the background. New keys interrupt it.

| Question | `useTransition` | `useDeferredValue` |
|---|---|---|
| You wrap | the state change | the value |
| Use it when | you own the setter | the value comes from outside |
| Tells you it is waiting | `isPending` | compare old and new |

### Compared with debouncing

A debounce waits a fixed time, for example 300 milliseconds, and only then starts. On a fast computer that is a needless delay, and on a slow one the render still blocks when it starts. A transition begins at once and adapts to the device. But it does **not** reduce the number of requests. For calls to a server, debounce or cache as well.

### Transitions and Suspense

When something that is already visible suspends, React normally hides it and shows the fallback. In a transition, React **keeps the old content** until the new one is ready.

```jsx
function open(id) {
  startTransition(() => setProductId(id));
}
```

If `ProductPage` for the new id is still loading, the user continues to see the last product, a little faded through `isPending`, and no spinner flashes. Fallbacks still appear for boundaries that are new on the page. Routers use transitions for navigation for this reason.

### Async transitions

The function may be async. `isPending` stays true until it ends, which is the base of actions, as you saw with forms. One detail: state changes **after an `await`** are at present not marked as part of the transition. Wrap them again:

```jsx
startTransition(async () => {
  const saved = await saveDraft(text);
  startTransition(() => setDraft(saved));
});
```

### Animating a transition

Recent versions, from 19.3, also export the component `ViewTransition`. Wrap a part of the page in it, and when a transition changes, adds or removes that part, the browser animates between the old and the new picture. You style the animation with CSS. Ordinary updates are not animated, so typing stays quick.

### Keeping hidden parts alive

Related to this is `Activity`, stable since React 19.2. `<Activity mode={tab === "mail" ? "visible" : "hidden"}>` hides a part of the page and keeps its state and DOM, but cleans up its effects. React updates hidden parts with low priority. It suits tabs whose half-typed text should survive. Without it, `{tab === "mail" && <Mail />}` throws the state away.

### Exercise

A page has three tabs. "Reports" takes half a second to render. After a click on it, the page is frozen, and a click on another tab has no effect until it is done. Repair this with one hook.

### Solution

```jsx
import { useState, useTransition } from "react";

function Tabs() {
  const [tab, setTab] = useState("home");
  const [isPending, startTransition] = useTransition();
  const pick = (name) => startTransition(() => setTab(name));
  return (
    <>
      {["home", "reports", "team"].map((name) => (
        <button key={name} onClick={() => pick(name)}>{name}</button>
      ))}
      <div aria-busy={isPending}>
        {tab === "home" && <Home />}
        {tab === "reports" && <Reports />}
        {tab === "team" && <Team />}
      </div>
    </>
  );
}
```

React renders the reports in the background. If the user clicks on "team" meanwhile, the unfinished work is dropped. The old tab stays visible until the new one is ready.

### Key points

- A transition marks a state change as not urgent, so that React can interrupt its render.
- Keep the state of the input itself urgent.
- `useDeferredValue` does the same for a value that you receive.
- In a transition, visible content is not replaced by a Suspense fallback.
- Transitions do not make work faster and do not reduce requests.

### Questions

Question: What problem does useTransition solve?
Answer: A state change that causes a heavy render blocks the page, so typing and clicking feel stuck. startTransition marks the change as not urgent. React renders it in small steps and interrupts it for urgent updates, and isPending lets you show that something is coming.

Question: What is the difference between useDeferredValue and debouncing?
Answer: Debouncing waits a fixed time before it starts anything. useDeferredValue starts at once in the background and can be interrupted by new input, so it adapts to the speed of the device. It does not reduce the number of network requests, while debouncing does.

Question: You put the setter of the text field into startTransition. What happens?
Answer: The field becomes slow or shows letters late, because its own value now has low priority. A controlled input must be updated urgently. Use a second state for the slow part, or useDeferredValue.

Question: How do transitions work together with Suspense?
Answer: If an update in a transition makes visible content suspend, React keeps showing the old content until the new one is ready, and does not show the fallback. For urgent updates the fallback appears. Boundaries that are newly added show their fallback in both cases.
