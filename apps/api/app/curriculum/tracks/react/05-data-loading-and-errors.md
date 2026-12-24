---
title: Data, loading and errors
level: intermediate
---

## Fetching data without race conditions
Nearly every app shows data from a server. The request takes time, can fail, and can be overtaken by a newer one. So a component that loads data has more states than "I have it". This lesson builds a correct loader with plain React. You need to understand it even if a library does it for you later.

### The first version and its bugs

```jsx
function Product({ id }) {
  const [product, setProduct] = useState(null);
  useEffect(() => {
    fetch(`/api/products/${id}`)
      .then((response) => response.json())
      .then(setProduct);
  }, [id]);
  return <h1>{product.name}</h1>;
}
```

It has four problems.

- On the first render `product` is `null`, so `product.name` throws.
- An error is never shown. Also, `fetch` does not reject for a status such as 404 or 500. You must check `response.ok`.
- While a new product loads, the old one stays on the screen.
- It has a **race condition**.

### The race

The user opens product 1 and quickly changes to product 2. Two requests are on their way, and nothing guarantees their order.

```text
request 1 sent ........................ answer 1 arrives
      request 2 sent ..... answer 2 arrives
screen:                    product 2    product 1   (wrong!)
```

The page says product 2, but shows the data of product 1. This happens rarely on a fast connection, so you will not see it on your computer. The cure is the cleanup function: when `id` changes, the last request is cancelled, or its answer is ignored.

### A correct version

```jsx
import { useEffect, useState } from "react";

function useProduct(id) {
  const [state, setState] = useState({ id, status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setState({ id, status: "loading" });
      try {
        const response = await fetch(`/api/products/${id}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Server says ${response.status}`);
        const product = await response.json();
        setState({ id, status: "done", product });
      } catch (error) {
        if (!controller.signal.aborted) {
          setState({ id, status: "error", error });
        }
      }
    }
    load();
    return () => controller.abort();
  }, [id]);

  return state;
}

function Product({ id }) {
  const { status, product, error } = useProduct(id);
  if (status === "loading") return <p>Loading</p>;
  if (status === "error") return <p role="alert">{error.message}</p>;
  return <h1>{product.name}</h1>;
}
```

Look at the details.

- `status` is one value, so "loading" and "error" cannot be true together.
- `AbortController` cancels the request. `fetch` then rejects, and the `catch` sees that the signal is aborted and stays silent. Leaving a page is not an error.
- The async function is defined inside the effect, because the effect itself must not be async.
- If a function cannot be cancelled, use a variable: `let active = true`, the cleanup sets it to `false`, and you set state only `if (active)`.

### Waterfalls

`Page` loads the user. When it has the user, it shows `Orders`, which then loads the orders. Each level waits for the level above, although the requests do not depend on each other. This chain is a **waterfall**. Three requests of 300 milliseconds take 900 instead of 300.

Start independent requests together, for example with `Promise.all` in one place, or start them before the component renders. Routers and frameworks do this in **loaders** that run when the user clicks a link.

### Sending data

Requests that change something belong in event handlers, not effects.

```jsx
async function handleSubmit(event) {
  event.preventDefault();
  setStatus("saving");
  try {
    const response = await fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, text }),
    });
    if (!response.ok) throw new Error("Could not save the review");
    setStatus("saved");
  } catch (error) {
    setStatus("error");
  }
}
```

Disable the button while `status` is `"saving"`, so that a double click does not send twice. The server should still protect itself against repeats.

### What is still missing

The hook above loads the same product again each time the component appears. Two components that need the same product send two requests. There is no retry and no refresh. After you save a change, other parts of the page show old data. You can build all this, but it is a cache, and good ones exist. The next lesson explains them.

### Exercise

The component below shows suggestions while the user types. Name the bug, and repair it without `AbortController`.

```jsx
useEffect(() => {
  loadSuggestions(text).then(setSuggestions);
}, [text]);
```

### Solution

```jsx
useEffect(() => {
  let active = true;
  loadSuggestions(text).then((found) => {
    if (active) setSuggestions(found);
  });
  return () => {
    active = false;
  };
}, [text]);
```

A slow answer for "te" could arrive after the answer for "tea" and replace it. Each run of the effect has its own `active`. The cleanup of the old run sets it to `false`, so only the newest answer is used. A real version also handles errors and waits until the user pauses.

### Key points

- A request has states: loading, done and failed. Show each of them.
- `fetch` rejects only when no answer arrives. Check `response.ok` for error statuses.
- Answers can arrive in any order. Abort or ignore the old request in the cleanup.
- Start independent requests together to avoid waterfalls.

### Questions

Question: What is a race condition in data fetching, and how do you prevent it in an effect?
Answer: The input changes while a request is running, and the older answer arrives after the newer one and overwrites it. In the cleanup of the effect, abort the request with an AbortController or set a flag so that the old answer is ignored.

Question: Your page shows data although the server answered with status 500. Why?
Answer: fetch rejects only for network problems. A 500 is still an answer, so the promise resolves, and the code went on to read the body. Check response.ok and throw an error yourself.

Question: What is a request waterfall in a component tree?
Answer: A child starts its request only after the parent has finished loading and rendered it, so the times add up. Start independent requests at the same time, for example in the parent, in a route loader or on the server.

Question: Why is an effect not the place for the request that submits a form?
Answer: The request is caused by a user action, so it belongs in the submit handler. In an effect it would depend on state changes, could run again when a dependency changes, and runs twice on mount in development.

## Server state and query libraries
The data in your components comes in two kinds. **Client state** belongs to the browser: an open menu, a half-typed text. You own it, and it is always right. **Server state** is a copy of something that lives elsewhere: products, orders, users. Other people can change the original at any moment, so your copy can be **stale**, which means out of date.

If you put server state into `useState` or a global store, you must write all the code that keeps the copy fresh. A **query library** does this. TanStack Query is widely used, and SWR and RTK Query follow the same ideas.

### The core idea: a cache with keys

Every request gets a **key** that describes the data. The cache stores the promise and the result under that key. Here is the idea in 25 lines of plain JavaScript.

```javascript
const cache = new Map();

function query(key, load, staleTime, now) {
  const id = JSON.stringify(key);
  const entry = cache.get(id);
  if (entry && now - entry.time < staleTime) return entry.promise;
  const promise = load();
  cache.set(id, { promise, time: now });
  promise.catch(() => cache.delete(id));
  return promise;
}

let requests = 0;
const loadProduct = async () => {
  requests += 1;
  return { name: "Kettle" };
};

const key = ["product", 7];
await Promise.all([
  query(key, loadProduct, 1000, 0),
  query(key, loadProduct, 1000, 5),
]);
console.log("two components, requests:", requests);
await query(key, loadProduct, 1000, 900);
console.log("still fresh, requests:", requests);
await query(key, loadProduct, 1000, 2000);
console.log("stale, requests:", requests);
```

Output:
```text
two components, requests: 1
still fresh, requests: 1
stale, requests: 2
```

Two callers share one request, because the promise is stored at once. This is called **deduplication**. Fresh data comes from memory. Stale data is loaded again. A real library adds the connection to React, retries, and cleaning of unused entries.

### Reading with useQuery

```jsx
import { useQuery } from "@tanstack/react-query";

async function getJson(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  return response.json();
}

function Product({ id }) {
  const { data, isPending, error, isFetching } = useQuery({
    queryKey: ["product", id],
    queryFn: ({ signal }) => getJson(`/api/products/${id}`, signal),
    staleTime: 60_000,
  });
  if (isPending) return <p>Loading</p>;
  if (error) return <p role="alert">{error.message}</p>;
  return <h1>{data.name} {isFetching && <small>updating</small>}</h1>;
}
```

- The key must contain **everything the request depends on**. If `id` were missing, all products would share one entry.
- `isPending` means that there is no data yet. `isFetching` means that a request is running, perhaps in the background while old data is shown.
- `staleTime` says how long data counts as fresh. The default is 0.

Showing stale data at once and replacing it when the new answer arrives is called **stale while revalidate**. The user nearly never sees a spinner on a page visited before. By default TanStack Query loads stale data again when a component mounts, when the window gets the focus and when the network returns. It also retries failed queries a few times.

The app needs one `QueryClient` and a `QueryClientProvider` at the top. The cache lives in that client.

### Changing data with mutations

```jsx
import { useMutation, useQueryClient } from "@tanstack/react-query";

function RenameButton({ product }) {
  const client = useQueryClient();
  const rename = useMutation({
    mutationFn: (name) => renameProduct(product.id, name),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["product", product.id] }),
  });
  return (
    <button
      disabled={rename.isPending}
      onClick={() => rename.mutate(`${product.name} (new)`)}
    >
      Rename
    </button>
  );
}
```

**Invalidating** marks entries as stale, and the visible ones are loaded again. You do not patch copies by hand. You say which data is no longer right. A key that begins the same way matches too, so `["product"]` would cover all products.

For a fast feeling, you can write the expected result into the cache before the server answers, and restore the old value if it fails. This is an **optimistic update**. Use it for actions that nearly always succeed, such as a like.

### Two habits that cause trouble

- Copying `data` into `useState`. The copy is not updated when the cache is. Use `data` directly. Copy only as the starting value of a form that the user edits.
- Putting every response into a global store as well. Then two places hold the same facts.

### Pages of data

Put the page number into the key: `["orders", { page, status }]`. Each page is cached by itself. To keep the old page visible while the next one loads, TanStack Query has the option `placeholderData: keepPreviousData`.

### Do you need a library?

A small app that loads one list needs none. If your framework loads data on the server, much of this work is done there. A query library pays off when many components read and change data in the browser.

### Exercise

A page shows orders with the filters `status` and `page`. After an order is cancelled, the list and the number in the header, which has the key `["orderCount"]`, must be right. Write the query key and what happens after the mutation.

### Solution

```jsx
const orders = useQuery({
  queryKey: ["orders", { status, page }],
  queryFn: () => loadOrders({ status, page }),
});

const cancel = useMutation({
  mutationFn: (orderId) => cancelOrder(orderId),
  onSuccess: () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["orders"] }),
      client.invalidateQueries({ queryKey: ["orderCount"] }),
    ]),
});
```

The key `["orders"]` matches every filter and page, so no cached list keeps the cancelled order as open. Returning the promise keeps the mutation pending until the fresh data has arrived.

### Key points

- Server state is a copy that can become stale, and client state is owned by the browser.
- The query key holds everything the request depends on.
- Query libraries give deduplication, caching, background refresh and retries.
- After a change, invalidate the affected keys. Do not copy cached data into other state.

### Questions

Question: What is the difference between client state and server state?
Answer: Client state exists only in the browser and is always current, such as an open dialog. Server state is a copy of data that lives on a server and can change without your app knowing. It needs caching, refreshing and handling of loading and errors.

Question: What does a query library do that a fetch in an effect does not?
Answer: It caches by key, shares one request between components, refreshes stale data in the background, retries failures, avoids races and lets you invalidate data after a change. With plain effects you would write all this yourself.

Question: A list ignores a change of the filter and shows the old result. The code uses useQuery. What is the likely bug?
Answer: The filter is used in the request but missing in the query key. The library sees the same key and returns the cached entry. Put every input of the request into the key.

Question: What does stale while revalidate mean?
Answer: The cached data is shown at once even if it may be old, and a request in the background fetches a new version that replaces it. The user sees content immediately and gets correct data a moment later.

## Suspense, lazy loading and the use function
With `isLoading` flags, every component handles its own waiting. A page with six parts then shows six spinners that disappear one by one, and the content jumps. **Suspense** moves the waiting out of the components. A component says "I am not ready", and a boundary above it decides what to show meanwhile.

```jsx
import { Suspense } from "react";

function Dashboard() {
  return (
    <>
      <h1>Today</h1>
      <Suspense fallback={<p>Loading sales</p>}>
        <SalesChart />
        <TopProducts />
      </Suspense>
      <Suspense fallback={<p>Loading news</p>}>
        <News />
      </Suspense>
    </>
  );
}
```

The nearest boundary above the waiting component shows its **fallback**. The first boundary waits until both children are ready, and then shows them together. The news appear on their own. So you design the loading order by placing boundaries.

### What can make a component wait

A normal `fetch` in an effect does **not** activate Suspense. These things do:

- code that is loaded with `lazy`
- a promise that is read with `use`
- libraries and frameworks that support Suspense, for example `useSuspenseQuery` of TanStack Query or data in Next.js

### Loading code on demand

The build tool puts all your code into one file by default. A user who only reads the start page also downloads the admin area. `lazy` splits a component into its own file that is loaded when it is first shown.

```jsx
import { lazy, Suspense, useState } from "react";

const Report = lazy(() => import("./Report.jsx"));

function ReportPage() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Show report</button>
      {open && (
        <Suspense fallback={<p>Loading report</p>}>
          <Report />
        </Suspense>
      )}
    </>
  );
}
```

`import()` is standard JavaScript and returns a promise. `lazy` expects a module with a **default export**. Call `lazy` at the top level of a file, never in a component, or each render creates a new component. Good places to split are pages and heavy parts that few users open, such as an editor or a chart. Splitting every small button makes the app slower, because each file needs a request.

### Reading a promise with use

`use` takes a promise. If it is still pending, React stops rendering this component and shows the fallback. When the promise resolves, React renders the component again, and `use` returns the value. If it rejects, the nearest **error boundary** takes over. The next lesson explains those.

```jsx
import { Suspense, use } from "react";

const profiles = new Map();
function loadProfile(id) {
  if (!profiles.has(id)) profiles.set(id, fetchProfile(id));
  return profiles.get(id);
}

function Profile({ id }) {
  const profile = use(loadProfile(id));
  return <h2>{profile.name}</h2>;
}

function ProfilePage({ id }) {
  return (
    <Suspense fallback={<p>Loading profile</p>}>
      <Profile id={id} />
    </Suspense>
  );
}
```

`Profile` reads like normal code. There is no `if (!profile)`.

The cache in front is essential. If you wrote `use(fetchProfile(id))`, each try to render would create a **new** promise, which is again pending. React would never finish. It warns about promises that are created while rendering in a component of the browser. The promise must come from a cache, from a library, or as a prop from a component that does not render again, such as one on the server.

### Changing what is shown

When `id` changes, the profile waits again, and the fallback replaces the old profile. This flash is often unpleasant. If you make the change in a **transition**, React keeps the old content until the new one is ready. The lesson on transitions explains this. The rule to remember: content that is already visible is hidden by a fallback only for urgent updates.

### What happens to state

When a component suspends on its very first render, React throws away its unfinished state and starts it again later. When it was visible before, React hides it, keeps its state and shows it again. Layout effects are cleaned up while it is hidden.

### Placing boundaries

Ask which parts belong together for the user. One boundary around the whole page means that the slowest part delays everything. A boundary around each small part makes the page flicker. A typical page has one for the main content and one for each slow, less important area. Make the fallback about as large as the content, so that nothing jumps. Such gray placeholder shapes are called **skeletons**.

### Exercise

A page has tabs for "Details", "Reviews" and "Statistics". The last one uses a large chart library. Load it only when it is first opened, and keep the tab bar usable while it loads.

### Solution

```jsx
import { lazy, Suspense, useState } from "react";

const Statistics = lazy(() => import("./Statistics.jsx"));

function ProductTabs({ product }) {
  const [tab, setTab] = useState("details");
  return (
    <>
      {["details", "reviews", "statistics"].map((name) => (
        <button key={name} onClick={() => setTab(name)}>{name}</button>
      ))}
      {tab === "details" && <Details product={product} />}
      {tab === "reviews" && <Reviews product={product} />}
      <Suspense fallback={<p>Loading chart</p>}>
        {tab === "statistics" && <Statistics product={product} />}
      </Suspense>
    </>
  );
}
```

The boundary is below the buttons, so only the content waits. A boundary around everything would hide the buttons as well.

### Key points

- `Suspense` shows a fallback while something inside it is not ready.
- `lazy` loads the code of a component when it is first shown.
- `use` reads a promise. The promise must be cached, not created while rendering.
- An ordinary fetch in an effect does not activate Suspense.
- The places of the boundaries decide which parts appear together.

### Questions

Question: What does Suspense do?
Answer: It is a boundary that shows a fallback while a component inside it is waiting for code or data. The waiting component does not need its own loading flag. The placement of boundaries decides which parts of the page appear together.

Question: You wrapped a component that fetches in useEffect with Suspense, and the fallback never shows. Why?
Answer: Suspense reacts only to sources that support it, such as lazy, the use function or a library with Suspense support. An effect runs after rendering, so React does not know that the component is waiting.

Question: Why must a promise passed to use be cached?
Answer: React renders the component again after the promise resolves. If that render creates a new promise, it is pending again, so the component suspends forever. The same promise must be returned for the same input.

Question: How would you reduce the size of the first download of a large React app?
Answer: Split the code by route with lazy and dynamic imports, and split heavy parts that few users open, with a Suspense fallback around them. Then check the bundle for large libraries that can be removed or replaced.

## Class components and error boundaries
Before hooks arrived in 2019, only classes could have state. New code uses functions, but you will meet classes in older projects and in interviews. And one feature still needs a class: catching errors while rendering.

### Reading a class component

```jsx
import { Component } from "react";

class Clock extends Component {
  state = { seconds: 0, paused: false };

  componentDidMount() {
    this.timer = setInterval(this.tick, 1000);
  }
  componentDidUpdate(prevProps) {
    if (prevProps.zone !== this.props.zone) this.setState({ seconds: 0 });
  }
  componentWillUnmount() {
    clearInterval(this.timer);
  }
  tick = () => {
    this.setState((state) => ({ seconds: state.seconds + 1 }));
  };
  render() {
    return <p>{this.props.zone}: {this.state.seconds} s</p>;
  }
}
```

Four differences matter.

- Props and state are on `this`. Because `this.props` always points at the latest props, an old callback in a class reads **new** values. A function component keeps the values of its render.
- `setState` **merges** the given fields into the state. `paused` stays as it is. The setter of `useState` replaces the value.
- Handlers must keep their `this`. An arrow function in a class field, like `tick`, does. An ordinary method would need `this.tick.bind(this)`.
- One effect is spread over three methods, and each method mixes unrelated things. This is the main reason why hooks were made.

| Class | Function |
|---|---|
| `componentDidMount` | effect with `[]` |
| `componentDidUpdate` | effect with dependencies |
| `componentWillUnmount` | cleanup of the effect |
| `shouldComponentUpdate`, `PureComponent` | `memo` |
| `getDerivedStateFromError`, `componentDidCatch` | none, a class is needed |

The table is a rough guide. `componentDidMount` runs before the browser draws, like `useLayoutEffect`. There is no need to rewrite working classes. Both kinds work together in one tree.

### When rendering throws

If a component throws while rendering, React cannot know what the screen should be. Without a handler it removes the **whole tree**, and the user sees an empty page. An **error boundary** limits the damage: it catches errors of the components below it and shows something else in their place.

```jsx
import { Component } from "react";

class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    this.props.onError?.(error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return (
        <div role="alert">
          <p>This part could not be shown.</p>
          <button onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
```

`getDerivedStateFromError` turns the error into state, so that the next render shows the message. `componentDidCatch` is the place for reporting. The component stack tells which components led to the error.

```jsx
<ErrorBoundary onError={reportError}>
  <Suspense fallback={<p>Loading</p>}>
    <Orders />
  </Suspense>
</ErrorBoundary>
```

The pair of boundaries covers waiting and failing. A rejected promise that was read with `use` lands in the error boundary.

### What it does not catch

- errors in event handlers
- errors in timers and after `await` in ordinary code
- errors in the boundary itself, which go to the next one above

Rendering is over in those cases, so the screen is still valid. Use `try` and `catch`, and put the problem into state. One case is different: an error in a function that you pass to the `startTransition` of `useTransition`, or to a form's `action`, does reach the boundary.

### Placing and resetting

Put one boundary near the top as a last net, one around each route, and one around parts that can fail alone, such as a chart. "Try again" only helps if the cause can change. If the data is broken, the component throws again at once. A common trick is to give the boundary a `key` such as the address of the page. A new page then starts with a fresh boundary.

Many projects use the small package `react-error-boundary`, which offers the class ready made with a reset function.

React 19 also lets you log all errors in one place, with the options `onCaughtError` and `onUncaughtError` of `createRoot`.

### Exercise

A dashboard shows five widgets from an array `widgets` with `id` and `Component`. One broken widget must not hide the others. What do you write, and why is a single boundary not enough?

### Solution

```jsx
function Dashboard({ widgets }) {
  return (
    <main>
      {widgets.map(({ id, Component }) => (
        <ErrorBoundary key={id} onError={reportError}>
          <Component />
        </ErrorBoundary>
      ))}
    </main>
  );
}
```

A boundary replaces everything inside it. One boundary around the list would hide all five widgets. The variable `Component` has a capital letter, so React treats it as a component.

### Key points

- Class state is merged by `setState`, and values are read through `this`.
- Mount, update and unmount methods correspond to one effect with its cleanup.
- An error while rendering removes the whole tree unless an error boundary catches it.
- Error boundaries do not catch errors from event handlers and ordinary asynchronous code.

### Questions

Question: What is an error boundary, and how do you write one?
Answer: It is a component that catches errors thrown while rendering the components below it and shows a fallback. It must be a class with getDerivedStateFromError to set the state, and usually componentDidCatch to report the error. Many teams use a small package instead.

Question: Which errors does an error boundary not catch?
Answer: Errors in event handlers, in timers and other asynchronous code, and errors in the boundary itself. For those you use try and catch and show the problem through state. Errors in form actions and in functions started through useTransition are an exception and do reach the boundary.

Question: How do lifecycle methods map to hooks?
Answer: componentDidMount corresponds to an effect with an empty array, componentDidUpdate to an effect with dependencies, and componentWillUnmount to the cleanup. The better view is that one effect describes a whole connection, with its start and its stop together.

Question: What is the difference between setState in a class and the setter from useState?
Answer: setState merges the given object into the state, so other fields remain. The setter from useState replaces the value, so you must spread the old object yourself. Both are batched, and both accept a function of the previous state.

## Actions: forms that send data
A form that sends data needs the same code each time: prevent the reload, set a waiting flag, call the server, show an error, clear the fields. React 19 supports this pattern directly. A function that runs in a transition and may be async is called an **action**, and a form accepts one.

```jsx
function Newsletter() {
  async function subscribe(formData) {
    await saveAddress(formData.get("email"));
  }
  return (
    <form action={subscribe}>
      <input name="email" type="email" required />
      <button>Subscribe</button>
    </form>
  );
}
```

If `action` is a function, React prevents the reload, collects the fields in a `FormData` object and calls your function. When it has finished without an error, React resets the uncontrolled fields. The inputs need a `name`, because `FormData` contains only named fields.

### The result: useActionState

Most actions give an answer, such as an error message. `useActionState` stores it.

```jsx
import { useActionState } from "react";

async function sendReview(previous, formData) {
  const text = formData.get("text").trim();
  if (text.length < 10) {
    return { error: "Write at least 10 characters", text };
  }
  const saved = await postReview(text);
  if (!saved) return { error: "Could not save, please try again", text };
  return { error: null, text: "" };
}

function ReviewForm() {
  const [state, formAction, isPending] = useActionState(sendReview, {
    error: null,
    text: "",
  });
  return (
    <form action={formAction}>
      <textarea name="text" aria-label="Review" defaultValue={state.text} />
      <button disabled={isPending}>{isPending ? "Sending" : "Send"}</button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
```

You pass the action and the first state. The action receives the **previous state** as its first argument and the form data as its second. What it returns becomes the new state. `isPending` is true while it runs.

Note `defaultValue={state.text}`. After an action, React resets the form, also when your function returned an error as a value, since React sees no exception. Without the text in the state, the user would lose what they typed.

Return expected problems, such as wrong input, as values. **Throw** only for the unexpected. A thrown error goes to the nearest error boundary, and the form is replaced.

If the user sends twice, React runs the calls one after the other, each with the result of the last.

### A button that knows its form

`useFormStatus` tells a component whether the form around it is sending. This lets you build one submit button for the whole app.

```jsx
import { useFormStatus } from "react-dom";

function SubmitButton({ children }) {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? "Please wait" : children}</button>;
}
```

It reads the **parent** form. Called in the component that itself renders the `form`, it always says that nothing is pending. This is the usual mistake.

### Showing the result before it is there

`useOptimistic` holds a temporary value while an action runs.

```jsx
import { useOptimistic } from "react";

function Comments({ comments, addComment }) {
  const [shown, addOptimistic] = useOptimistic(
    comments,
    (current, text) => [...current, { id: "new", text, sending: true }]
  );

  async function send(formData) {
    const text = formData.get("text");
    addOptimistic(text);
    await addComment(text);
  }

  return (
    <>
      <ul>
        {shown.map((comment) => (
          <li key={comment.id} style={{ opacity: comment.sending ? 0.5 : 1 }}>
            {comment.text}
          </li>
        ))}
      </ul>
      <form action={send}>
        <input name="text" aria-label="Comment" />
        <button>Add</button>
      </form>
    </>
  );
}
```

The new comment appears at once in gray. When the action ends, React drops the temporary list and shows `comments`, which by then should contain the saved one. If the action failed, `comments` is unchanged, and the gray entry disappears. You do not write code for the way back, but you should tell the user what happened.

Call the function from `useOptimistic` only inside an action or a transition.

### Actions without a form

A button can use the same mechanics with a transition:

```jsx
const [isPending, startTransition] = useTransition();
const archive = () =>
  startTransition(async () => {
    await archiveOrder(order.id);
  });
```

### Is onSubmit out of date?

No. `onSubmit` with controlled fields is right for forms that react while the user types. Actions save code when a form simply sends its fields, and they can work together with functions on the server, as a later lesson shows.

### Exercise

Write `RenameForm({ name, rename })`. `rename(name)` returns a promise with `{ ok, message }`. Show the message on failure, keep the typed name, and disable the button while it runs. Reject an empty name without calling `rename`.

### Solution

```jsx
import { useActionState } from "react";

function RenameForm({ name, rename }) {
  const [state, action, isPending] = useActionState(
    async (previous, formData) => {
      const next = formData.get("name").trim();
      if (next === "") return { name: next, error: "Enter a name" };
      const result = await rename(next);
      return { name: next, error: result.ok ? null : result.message };
    },
    { name, error: null }
  );
  return (
    <form action={action}>
      <input name="name" aria-label="Name" defaultValue={state.name} />
      <button disabled={isPending}>Save</button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
```

All the state of the form is in one value that the action returns, so message and text always fit together.

### Key points

- A form can take a function as `action`. It gets the `FormData`, and React resets the fields afterwards.
- `useActionState` keeps the result and tells whether the action is running.
- `useFormStatus` works only in a component inside the form.
- `useOptimistic` shows a temporary value until the action ends.
- Return expected errors, and throw unexpected ones.

### Questions

Question: What does useActionState return, and what does its action receive?
Answer: It returns the current state, an action to pass to the form and a pending flag. The action receives the previous state and the form data, and the value it returns becomes the new state.

Question: useFormStatus always says pending is false. What is the likely mistake?
Answer: The hook is called in the same component that renders the form. It reads the status of a parent form, so it must be in a child component inside the form, such as a submit button.

Question: What happens to an optimistic value when the action fails?
Answer: When the action ends, React shows the real state again. Since the real state did not change, the temporary value disappears without extra code. You should still show a message, so that the user knows it failed.

Question: Why do the inputs become empty after an action that returned a validation error?
Answer: React resets uncontrolled fields when the action finishes, and a returned error does not count as a failure for React. Return the typed values with the error and use them as defaultValue.
