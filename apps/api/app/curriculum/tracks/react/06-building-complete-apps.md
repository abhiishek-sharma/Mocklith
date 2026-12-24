---
title: Building complete apps
level: intermediate
---

## Project structure, styling and builds
Tutorials show one component at a time. A real project has hundreds of files, a design, settings for several environments and a build. React has no opinion on these, so each team decides. This lesson gives you defaults that work and the reasons behind them.

### Folders by feature

Beginners often sort files by kind: all components in one folder, all hooks in another. In a growing project, one change then touches five folders. Sort by **feature** instead, and keep only truly shared parts apart.

```text
src/
  main.jsx            starts the app
  app/                routes, providers, page layout
  features/
    orders/
      OrderList.jsx
      OrderList.test.jsx
      useOrders.js
      orderTotals.js  plain functions
    account/
  shared/
    ui/               Button, Dialog, TextField
    api.js            one place for requests
```

Two rules keep this healthy. A feature does not import from the inside of another feature. And things that belong together stand together: the test next to the component, the helper next to its user. A component moves to `shared` when a second feature needs it, not before.

Split a component when it has two reasons to change, when a part has its own state, or when you want to test a part alone. Length by itself is no reason.

### Styling

React puts `className` and `style` on elements, and the rest is CSS. These are the usual ways.

| Way | Good | Watch out |
|---|---|---|
| plain CSS files | simple, no tools | class names are global and can collide |
| CSS Modules | names are local to a file | you switch between two files |
| utility classes, such as Tailwind CSS | fast, no naming, small output | long class lists |
| CSS in JavaScript | styles can use props | work while rendering, weak fit with server components |
| `style` attribute | values that change, such as a width | no hover, no media queries |

**CSS Modules** work in Vite and Next.js without setup. A file `Button.module.css` gives you an object, and the build tool makes each name unique.

```jsx
import styles from "./Button.module.css";

export function Button({ kind = "plain", className = "", ...rest }) {
  const classes = [styles.button, styles[kind], className]
    .filter(Boolean)
    .join(" ");
  return <button type="button" className={classes} {...rest} />;
}
```

`...rest` passes `onClick`, `disabled` and `aria-label` on, so the component behaves like a real button. Many projects use the small package `clsx` to join classes under conditions.

For values that change all the time, set a CSS variable: `style={{ "--progress": `${percent}%` }}`. The CSS file then uses `width: var(--progress)`.

### Settings and secrets

Addresses and switches differ between your computer and production. Vite reads them from files such as `.env` and gives your code only names that start with `VITE_`:

```jsx
const apiUrl = import.meta.env.VITE_API_URL;
```

The value is written into the JavaScript file at build time, so **every visitor can read it**. Never put a password or a private key there. A browser app cannot keep a secret. Calls that need a key go through your own server.

### The build

`npm run build` joins modules, removes unused code, shortens names and adds a hash to each file name, such as `index-4f2a91.js`. The hash changes with the content. So the server may let browsers cache these files for a year, while `index.html` itself must be checked each time.

An app with client-side routes needs one more setting. If a visitor opens `/orders/7` directly, the server looks for a file with that name and answers 404. Tell the server to send `index.html` for all unknown paths. The router then shows the right page.

### Quality tools

- **ESLint** with `eslint-plugin-react-hooks` finds broken rules of hooks, and `eslint-plugin-jsx-a11y` finds missing labels.
- **Prettier** formats the code, so that nobody discusses commas.
- **TypeScript** checks props.
- The **React Developer Tools**, an extension for the browser, show the component tree with props, state and hooks, and record what rendered.

Run lint, type check, tests and build on each pull request.

### Exercise

Write a component `Progress({ percent })` with a CSS Module. The bar must accept numbers outside 0 to 100 without breaking, and assistive technology should read the value.

### Solution

```jsx
import styles from "./Progress.module.css";

export function Progress({ percent, label }) {
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <div
      className={styles.track}
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={styles.bar} style={{ width: `${value}%` }} />
    </div>
  );
}
```

The fixed look is in the CSS file, and only the changing width is an inline style.

### Key points

- Group files by feature, and share only what a second feature needs.
- CSS Modules and utility classes avoid global name clashes without work at run time.
- Everything in the browser build is public, including settings that start with `VITE_`.
- File names with hashes can be cached for long, and the server must send `index.html` for client-side routes.

### Questions

Question: How do you organize the files of a large React project?
Answer: By feature, with components, hooks, helpers and tests of one feature together, and a small shared folder for common parts. A change then stays in one place. Features should not import internals of each other.

Question: Can you store an API key in an environment variable of a Vite app?
Answer: Not a secret one. The value is copied into the JavaScript that every visitor downloads. Keep the key on a server and let the browser call that server.

Question: Users get a 404 when they reload /orders/7, but links inside the app work. Why?
Answer: The router in the browser handles links without asking the server. A reload asks the server for that path, and no such file exists. Configure the server to answer unknown paths with index.html.

Question: What are the trade-offs between CSS Modules and CSS in JavaScript?
Answer: CSS Modules are created at build time, cost nothing while rendering and keep names local, but you work with two files. CSS in JavaScript can use props directly, but many such libraries create styles while rendering, which costs time and fits badly with server components.

## Routing between pages
A React app often consists of one HTML page. If you showed another "page" by changing state only, the address would stay the same. The Back button would leave the app, and nobody could send a link to an order. A **router** connects the address with what is shown. It changes the address with the browser's history API, without loading a new document, and renders the component that belongs to it.

React Router is a common choice. The ideas are the same in others, such as TanStack Router.

### Describing the routes

```jsx
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Home /> },
      { path: "orders", element: <Orders /> },
      { path: "orders/:orderId", element: <OrderDetails /> },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
```

- `children` are **nested routes**. The parent shows the frame, and the child fills it.
- `index` is what the parent shows at its own address.
- `:orderId` is a **parameter**. It matches any one part of the path.
- `*` matches everything else.

You will also meet the older form with `<BrowserRouter>`, `<Routes>` and `<Route path="orders" element={<Orders />} />`. In versions before 7, the imports come from `react-router-dom`.

### The layout and links

```jsx
import { NavLink, Outlet } from "react-router";

function Layout() {
  return (
    <>
      <nav>
        <NavLink to="/">Home</NavLink>
        <NavLink to="/orders">Orders</NavLink>
      </nav>
      <main>
        <Outlet />
      </main>
    </>
  );
}
```

`<Outlet />` marks the place where the child appears. When you move from one child to another, the layout stays and keeps its state.

`Link` renders a real `a` element, so a middle click and "copy link" work, and it prevents the full page load. `NavLink` also sets the class `active` and `aria-current="page"` on the present link. A plain `<a href>` to your own page would load the whole app again and lose all state.

### Reading the address

```jsx
import { useParams, useSearchParams, useNavigate } from "react-router";

function OrderDetails() {
  const { orderId } = useParams(); // always a string
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const tab = params.get("tab") ?? "items";

  async function handleDelete() {
    await deleteOrder(orderId);
    navigate("/orders", { replace: true });
  }
  return (
    <>
      <h1>Order {orderId}</h1>
      <button onClick={() => setParams({ tab: "history" })}>History</button>
      <p>Showing {tab}</p>
      <button onClick={handleDelete}>Delete</button>
    </>
  );
}
```

`replace: true` overwrites the present entry in the history, so that Back does not return to a deleted order. Use `navigate` after something happened in code. For something the user can click, use a link.

### The address is state

Filters, sorting, the page number and the open tab are good candidates for the query string: `/orders?status=open&page=2`. A reload keeps them, a link shares them, and Back undoes them. Do not copy them into `useState` as well, or you have two sources of truth.

### Loading data with the route

If a component loads its data in an effect, the browser first loads the code, then renders, and only then asks for data. A **loader** runs as soon as the navigation starts, and all loaders of nested routes run at the same time.

```jsx
const orderRoute = {
  path: "orders/:orderId",
  loader: async ({ params, request }) => {
    const response = await fetch(`/api/orders/${params.orderId}`, {
      signal: request.signal,
    });
    if (!response.ok) throw new Response("Not found", { status: 404 });
    return response.json();
  },
  element: <OrderDetails />,
  errorElement: <OrderError />,
};
```

The component reads the result with `useLoaderData()`. If the loader throws, the nearest `errorElement` is shown.

### Protected pages

```jsx
function RequireUser({ children }) {
  const { user } = useSession();
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return children;
}
```

This is for comfort, not for safety. All code of the page is in the browser, and anyone can call your API directly. The **server** must check the rights on every request.

### Things a page load used to do

After a change in the browser, the title, the scroll position and the focus stay as they were. Set the title per page. React 19 lets you render `<title>Orders</title>` in any component and moves it into the head. Add `<ScrollRestoration />` from React Router. Move the focus to the heading of the new page, so that users of screen readers notice the change.

Load each page with `lazy`, so that visitors download only the code of the page they open.

### Exercise

A product list has a text filter in `useState`. Users complain that a reload loses it and that they cannot share a result. Rewrite the filter with the query string, and keep the history clean while the user types.

### Solution

```jsx
import { useSearchParams } from "react-router";

function ProductFilter() {
  const [params, setParams] = useSearchParams();
  const text = params.get("q") ?? "";

  function handleChange(event) {
    const next = new URLSearchParams(params);
    if (event.target.value) next.set("q", event.target.value);
    else next.delete("q");
    setParams(next, { replace: true });
  }
  return <input aria-label="Filter" value={text} onChange={handleChange} />;
}
```

The copy keeps other parameters, such as the page. With `replace`, typing ten letters does not add ten steps to the Back button.

### Key points

- A router shows components for addresses and changes the address without loading a new document.
- Nested routes share a layout, and `Outlet` marks the place of the child.
- Use `Link` for things to click and `navigate` for results of code.
- Keep filters and page numbers in the address.
- A protected route is not security. The server checks the rights.

### Questions

Question: What is the difference between Link and a normal anchor tag in a single page app?
Answer: Link renders an anchor but handles the click itself. It changes the address through the history API and lets the router render the new page, so the document is not loaded again and state is kept. A plain anchor to your own site reloads the whole app.

Question: Which state would you put into the URL?
Answer: Everything that describes what the user is looking at and may want to share or keep after a reload: filters, sorting, page number, selected tab, search text. Temporary things such as an open menu or a half-filled form stay in component state.

Question: How do you protect a route, and is it enough?
Answer: A wrapper checks the session and redirects to the login page if there is no user, remembering the wanted address. It only improves the experience. The API must check the user and the rights on each request, because the browser code can be bypassed.

Question: What is the advantage of route loaders over fetching in useEffect?
Answer: Loaders start when the navigation starts, in parallel for all nested routes, and not after the component has rendered. That avoids waterfalls and gives one place for errors and cancelling.

## State libraries compared
React's own tools carry you far: `useState` near the use, `useReducer` for complex rules, context for a few shared values, the address for filters, a query library for server data. When these are in place, surprisingly little global state is left. This lesson is about that rest: a shopping cart, an editor document, a player that many parts of the page control.

### Why not just context?

Every reader of a context renders on every change. If forty components read a store with ten fields, one changed field renders all forty. State libraries keep the state **outside** the React tree, and components **subscribe to the part they need** through a **selector**, a function that picks a piece. A component renders only when its piece has changed.

### How a store works

This small store shows the principle. Libraries add comfort around it.

```javascript
function createStore(initial) {
  let state = initial;
  const listeners = new Set();
  return {
    get: () => state,
    set(change) {
      const next = typeof change === "function" ? change(state) : change;
      state = { ...state, ...next };
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const store = createStore({ items: 0, open: false });
let seen = store.get().items;
store.subscribe(() => {
  const items = store.get().items;
  if (!Object.is(items, seen)) console.log("items changed to", items);
  seen = items;
});
store.set({ open: true });
store.set((state) => ({ items: state.items + 1 }));
```

Output:
```text
items changed to 1
```

The change of `open` reached the listener, but its selected value was equal, so nothing happened. In React, `useSyncExternalStore` makes the connection: `useSyncExternalStore(store.subscribe, () => store.get().items)`.

### Zustand: one small store

```jsx
import { create } from "zustand";

const useCart = create((set) => ({
  lines: [],
  add: (product) => set((state) => ({ lines: [...state.lines, product] })),
  clear: () => set({ lines: [] }),
}));

function CartCount() {
  const count = useCart((state) => state.lines.length);
  return <span>{count}</span>;
}

function AddButton({ product }) {
  const add = useCart((state) => state.add);
  return <button onClick={() => add(product)}>Add</button>;
}
```

There is no provider. `set` merges like `setState` in classes. The selector decides when to render: `AddButton` never renders because of the cart, since `add` stays the same. Do not build a new object in a selector, as in `(s) => ({ a: s.a, b: s.b })`. It is different each time and leads to an endless loop. Select two values with two calls, or use `useShallow`.

### Redux Toolkit: actions and one history

Redux has one store, changed only by actions through reducers. Redux Toolkit is the official way to write it.

```jsx
import { configureStore, createSlice } from "@reduxjs/toolkit";
import { useDispatch, useSelector } from "react-redux";

const cartSlice = createSlice({
  name: "cart",
  initialState: { lines: [] },
  reducers: {
    lineAdded(state, action) {
      state.lines.push(action.payload); // safe here, see below
    },
    cartCleared(state) {
      state.lines = [];
    },
  },
});
export const { lineAdded, cartCleared } = cartSlice.actions;
export const store = configureStore({ reducer: { cart: cartSlice.reducer } });

function AddButton({ product }) {
  const dispatch = useDispatch();
  const count = useSelector((state) => state.cart.lines.length);
  return (
    <button onClick={() => dispatch(lineAdded(product))}>Add ({count})</button>
  );
}
```

`push` looks like a forbidden change. Inside `createSlice`, the library Immer gives you a draft and builds a new object from what you do to it. Outside, the old rule holds.

The app is wrapped in `<Provider store={store}>`. The strength of Redux is order: every change has a name, tools show the whole list of actions and let you step back, and large teams write in one style. The price is more code and more ideas to learn.

### Atoms: Jotai

Atomic libraries turn the picture around. Instead of one store you define many small pieces, called atoms, and combine them.

```jsx
import { atom, useAtom, useAtomValue } from "jotai";

const priceAtom = atom(20);
const countAtom = atom(1);
const totalAtom = atom((get) => get(priceAtom) * get(countAtom));

function Total() {
  const [count, setCount] = useAtom(countAtom);
  const total = useAtomValue(totalAtom);
  return <button onClick={() => setCount(count + 1)}>Total {total}</button>;
}
```

A component renders only when an atom that it reads has changed. This suits screens with many small values that depend on each other.

### Which one?

| Situation | Reasonable choice |
|---|---|
| state of one component or page | `useState`, `useReducer` |
| data from a server | query library or framework |
| theme, language, session | context |
| some shared client state | Zustand |
| many small, linked values | Jotai |
| large team, complex flows, need for a full log | Redux Toolkit |
| filters, page, tab | the address |

Decide by the kind of state, not by fashion. One app may use several of these at once.

### Exercise

Sort these into places: the text of an open search field, the signed-in user, the list of orders, the selected order status filter, the notes of a drawing that eight panels edit.

### Solution

The search text is local state of the search field. The user changes rarely and is needed everywhere, so context fits. The orders are server state and belong in a query cache. The filter goes into the address, so that it can be shared. The drawing is client state with many readers and frequent changes, so a store with selectors is the best place.

### Key points

- First sort your state into local, server, address and shared client state. Little needs a library.
- Stores live outside React, and selectors let a component render only when its part has changed.
- Zustand is small and needs no provider. Redux Toolkit gives named actions and strong tools. Jotai builds from atoms.
- A selector must not create a new object on each call.

### Questions

Question: When do you need a state management library?
Answer: When client state is shared by many distant components, changes often, and context causes too many renders, or when the team needs a log of all changes. Server data belongs in a query cache first, which often removes most of the global state.

Question: How does a selector reduce renders?
Answer: The component subscribes to the store, and after each change the library runs the selector and compares the result with the last one. Only if the result differs does the component render. Context has no such step, so all readers render.

Question: Why can you write state.lines.push(...) in a Redux Toolkit slice?
Answer: createSlice uses Immer. The reducer receives a draft that records your changes, and Immer builds a new immutable state from them. In a normal reducer or with useState, the same line would be a mutation and a bug.

Question: How would you compare Zustand and Redux Toolkit in an interview?
Answer: Both keep state outside React and use selectors. Zustand is tiny, has little ceremony and needs no provider. Redux Toolkit forces changes through named actions, which gives a clear history, strong developer tools and one style for large teams, at the cost of more code.

## TypeScript with React
Props are the interface of a component. In plain JavaScript, nothing tells you that `onSelect` needs an id and not an event. TypeScript checks each use of a component while you type and offers the right props. This lesson assumes that you know basic types. Files with JSX end in `.tsx`.

### Typing props

```tsx
import type { ReactNode } from "react";

type AlertProps = {
  title: string;
  tone?: "info" | "danger";
  children: ReactNode;
  onClose?: () => void;
};

export function Alert({ title, tone = "info", children, onClose }: AlertProps) {
  return (
    <div role="alert" className={`alert-${tone}`}>
      <strong>{title}</strong>
      {children}
      {onClose && <button onClick={onClose}>Close</button>}
    </div>
  );
}
```

`ReactNode` covers everything that React can show: elements, strings, numbers, `null` and arrays of them. You may meet `React.FC<AlertProps>` in older code. A plain function with typed props is simpler and can be generic.

### Props of a real element

A `Button` should accept everything a real button does. Take the type from React and add yours.

```tsx
import type { ComponentProps } from "react";

type ButtonProps = ComponentProps<"button"> & { busy?: boolean };

export function Button({ busy = false, disabled, ...rest }: ButtonProps) {
  return <button {...rest} disabled={busy || disabled} aria-busy={busy} />;
}
```

`ComponentProps<typeof Alert>` does the same for your own components. In React 19 types, the `ref` is part of these props.

### Props that depend on each other

Optional props can describe impossible combinations. A **union** says which ones belong together.

```tsx
type FieldProps =
  | { kind: "text"; value: string; onChange: (value: string) => void }
  | { kind: "switch"; value: boolean; onChange: (value: boolean) => void };

export function Field(props: FieldProps) {
  if (props.kind === "text") {
    return (
      <input
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    );
  }
  return (
    <button aria-pressed={props.value} onClick={() => props.onChange(!props.value)}>
      {props.value ? "On" : "Off"}
    </button>
  );
}
```

After the check of `kind`, TypeScript knows the type of `value`. Do not take `props` apart in the parameter list if you need this check on several fields.

### State, refs and events

TypeScript infers the type from the first value. Give it yourself when the first value does not tell the whole story.

```tsx
import { useRef, useState, type ChangeEvent } from "react";

type User = { id: number; name: string };
type Status = "idle" | "loading" | "failed";

export function UserSearch() {
  const [text, setText] = useState(""); // string
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const input = useRef<HTMLInputElement>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setText(event.target.value);
  }
  function reset() {
    setUser(null);
    setStatus("idle");
    input.current?.focus();
  }
  return (
    <>
      <input ref={input} value={text} onChange={handleChange} />
      <button onClick={reset}>Reset</button>
      <p>{user?.name ?? status}</p>
    </>
  );
}
```

`useState([])` is a trap: the type becomes `never[]`, and nothing can be added. Write `useState<User[]>([])`. If you write a handler directly in the JSX, the event type is inferred, and you need no import.

The common event types follow one scheme. The part in angle brackets is the element that the handler stands on.

| Handler | Type of the event |
|---|---|
| `onChange` of a field | `ChangeEvent<HTMLInputElement>` |
| `onClick` | `MouseEvent<HTMLButtonElement>` |
| `onKeyDown` | `KeyboardEvent<HTMLInputElement>` |
| `onSubmit` | `SubmitEvent<HTMLFormElement>`, in older types `FormEvent` |

`MouseEvent`, `KeyboardEvent` and `SubmitEvent` also exist as global browser types. Import the ones from `react`, or the compiler will complain about a mismatch. If you do not know a type, write the handler in place, hover over the parameter in the editor and copy what it shows.

A custom hook that returns a pair needs one hint. `return [on, toggle]` is inferred as an array of either kind. Write `return [on, toggle] as const`, and callers get the exact type of each place.

### Reducers and context

List the actions as a union. Each `case` then knows its fields, and a wrong name is an error.

```tsx
import { createContext, useContext } from "react";

type Action = { type: "added"; name: string } | { type: "removed"; id: number };
type Item = { id: number; name: string };

export function itemsReducer(items: Item[], action: Action): Item[] {
  switch (action.type) {
    case "added":
      return [...items, { id: items.length + 1, name: action.name }];
    case "removed":
      return items.filter((item) => item.id !== action.id);
  }
}

const ItemsContext = createContext<Item[] | null>(null);

export function useItems(): Item[] {
  const items = useContext(ItemsContext);
  if (items === null) throw new Error("ItemsContext is missing");
  return items;
}
```

After the check, callers get `Item[]` without `null`.

### Generic components

A list should work for any item and still know its type.

```tsx
import type { ReactNode } from "react";

type ListProps<T> = {
  items: T[];
  getKey: (item: T) => string | number;
  children: (item: T) => ReactNode;
};

export function List<T>({ items, getKey, children }: ListProps<T>) {
  return (
    <ul>
      {items.map((item) => (
        <li key={getKey(item)}>{children(item)}</li>
      ))}
    </ul>
  );
}
```

`T` is inferred from `items`, so inside the function `item` has the right fields.

### What types do not do

Types disappear at build time. Data from a server is `any` or a promise that you wrote yourself. `await response.json() as User` checks nothing. For data from outside, use a schema library such as Zod, which checks the value at run time and gives you the type.

### Exercise

Type a component `Select` that takes `options` with any string values, a `value` that must be one of them, and `onChange` that reports the same type.

### Solution

```tsx
type SelectProps<T extends string> = {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
};

export function Select<T extends string>(props: SelectProps<T>) {
  const { options, value, onChange } = props;
  return (
    <select
      value={value}
      onChange={(event) => {
        const next = options.find((option) => option === event.target.value);
        if (next !== undefined) onChange(next);
      }}
    >
      {options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </select>
  );
}
```

`find` returns a `T`, so no cast is needed, and a value that is not an option never reaches the caller.

### Key points

- Type props with a plain type, use `ReactNode` for content, and take element props from `ComponentProps`.
- Unions make impossible combinations of props, states and actions an error.
- Give `useState` a type for `null` and empty arrays.
- Generic components keep the type of the caller's data.
- Types are not checked at run time, so validate data from outside.

### Questions

Question: How do you type the children prop?
Answer: Use ReactNode, which covers everything React can render: elements, text, numbers, null and arrays. JSX.Element or ReactElement is narrower and would refuse plain text. For a function as children, type it as a function that returns ReactNode.

Question: How do you write a Button that accepts all attributes of a real button?
Answer: Combine ComponentProps<"button"> with your own props, take out the ones you handle, and spread the rest on the element. Callers can then use onClick, type or aria attributes with full checking.

Question: Why does useState([]) cause type errors later?
Answer: An empty array gives no hint about its items, so TypeScript infers never[], and adding anything fails. Write useState<Item[]>([]).

Question: The API returns a different shape than your type says. Will TypeScript warn you?
Answer: No. Types are removed at build time, and an assertion on response.json() is only a promise by you. Validate the data at the border of the program with a schema, and derive the type from it.

## Accessible components, focus and portals
Some of your users press keys and never use a mouse. Some hear the page through a **screen reader**. Others have a trembling hand or a broken arm this month. An accessible page works for all of them. It is also easier to test, and in many places the law requires it.

### HTML does most of the work

A `button` can be focused, reacts to Enter and Space, and is announced as "button". A `div` with `onClick` has none of that. You would have to add `role="button"`, `tabIndex={0}` and a key handler. So use the right element first.

| You need | Use |
|---|---|
| an action | `button` |
| going to another address | `a href` or `Link` |
| a field | `input` with a `label` |
| structure | `h1` to `h6`, `nav`, `main`, `ul` |
| a dialog | `dialog` or a tested library |

Do not skip heading levels for the look. Do not remove the focus outline without giving another clear mark.

### Names

Each control needs a name that can be read aloud. Text inside a button is its name. A field gets it from a `label`. A placeholder is not a label, because it disappears while typing.

```jsx
import { useId } from "react";

function QuantityField({ value, onChange, error }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>Quantity</label>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && <p id={`${id}-error`}>{error}</p>}
    </div>
  );
}

function CloseButton({ onClose }) {
  return (
    <button type="button" onClick={onClose} aria-label="Close">
      <svg aria-hidden="true" viewBox="0 0 10 10">
        <path d="M1 1 9 9M9 1 1 9" stroke="currentColor" />
      </svg>
    </button>
  );
}
```

`aria-describedby` makes the screen reader read the error together with the field. An icon alone has no name, so the button gets an `aria-label`, and the picture is hidden. Images get an `alt` that says what they mean, or `alt=""` if they are decoration.

### ARIA: states and roles

**ARIA** is a set of attributes that describe what HTML cannot say: `aria-expanded` on a button that opens something, `aria-current="page"` on the present link, `aria-pressed` on a toggle. ARIA only describes. It adds no behavior. If you write `role="tab"`, you promise that arrow keys work, and you must build that yourself. Wrong ARIA is worse than none.

### Telling about changes

When a part of the page changes, a sighted user sees it. A screen reader says nothing, unless the element is a **live region**. `role="status"` is announced when the user pauses, and `role="alert"` at once. Keep the region in the page and change its text, since a region that appears together with its text may be missed.

```jsx
<p role="status">{isPending ? "" : `${results.length} results`}</p>
```

### Focus

When React removes the element that has the focus, the focus is lost, and a keyboard user starts again from the top of the page. Three situations need care.

- **A dialog opens**: move the focus into it, keep it there, and return it to the button on closing.
- **An item is deleted**: move the focus to the next item or to the heading.
- **The page changes in a single page app**: focus the new heading, which needs `tabIndex={-1}`.

### Portals

A menu or dialog inside a box with `overflow: hidden` is cut off, and it can lie below other parts. `createPortal` renders children into another place of the DOM.

```jsx
import { createPortal } from "react-dom";

function Toast({ children }) {
  return createPortal(
    <div role="status" className="toast">{children}</div>,
    document.body
  );
}
```

Only the place in the **DOM** changes. In the **React** tree the toast stays a child of its parent: it reads the same context, and its events bubble to the React parent. So a click inside a portal also reaches an `onClick` of the component that rendered it, although the DOM elements are far apart.

The HTML element `dialog` with `showModal()` is drawn above everything, keeps the rest of the page out of reach and closes with Escape. It often makes a portal unnecessary. The chapter on the coding round builds one.

### Checking

1. Put the mouse away and use the page with Tab, Shift+Tab, Enter, Space, Escape and the arrow keys. Can you see where you are?
2. Run the linter plugin `jsx-a11y` and an automatic checker such as axe. They find perhaps the simpler half of the problems.
3. Zoom to 200 percent, and look at the contrast of text.
4. Listen to the main path once with a screen reader.

For complex parts, such as a date picker or a combobox, use a headless library that has been tested with many screen readers.

### Exercise

Improve this component without changing its look: `<div className="fav" onClick={toggle}><img src={on ? "/full.svg" : "/empty.svg"} /></div>`.

### Solution

```jsx
function FavoriteButton({ on, toggle }) {
  return (
    <button
      type="button"
      className="fav"
      aria-pressed={on}
      aria-label="Favorite"
      onClick={toggle}
    >
      <img src={on ? "/full.svg" : "/empty.svg"} alt="" />
    </button>
  );
}
```

The button can be reached with Tab and is announced as "Favorite, toggle button, pressed". The name stays the same, and `aria-pressed` carries the state. The CSS class can remove the default button look.

### Key points

- Use the right HTML element first. ARIA only describes and adds no behavior.
- Each control needs a name from its text, a label or `aria-label`.
- Move the focus when a dialog opens or closes and when a focused element disappears.
- A portal changes the place in the DOM, not in the React tree, so context and events work as before.

### Questions

Question: Why is a div with onClick not a good button?
Answer: It cannot be focused with the keyboard, does not react to Enter or Space, and a screen reader does not announce it as a control. A real button has all of this built in. Style the button instead of rebuilding its behavior.

Question: What is a portal, and how do events behave in it?
Answer: createPortal renders children into a different DOM node, such as the body, which helps dialogs and tooltips escape from overflow and stacking. In the React tree they stay children of their component, so they read its context, and React events bubble to it.

Question: How do you connect an error message with its input?
Answer: Give the message an id and set aria-describedby on the input to that id, with aria-invalid set to true. The screen reader then reads the message with the field. useId gives an id that is safe when the component is used several times.

Question: What must happen with the focus when a modal opens and closes?
Answer: On opening, it moves into the dialog and must not leave it with Tab. Escape closes it, and the focus returns to the element that opened it. The native dialog element with showModal does most of this.

## Testing components
A test should fail when the user would notice a problem, and stay green when you only rearrange the code. So test components **from the outside**: render them, find elements the way a user does, act, and look at the result. Do not check the names of state variables or how often something rendered.

### The tools

- **Vitest** or Jest runs tests and has `expect`.
- **jsdom** imitates a browser in Node.js. It knows elements and events, but no layout.
- **React Testing Library** renders components and finds elements.
- `@testing-library/user-event` types and clicks like a person.
- `@testing-library/jest-dom` adds checks such as `toBeVisible`.

### A first test

```jsx
import { useState } from "react";

export function AddTask({ onAdd }) {
  const [title, setTitle] = useState("");
  function handleSubmit(event) {
    event.preventDefault();
    if (title.trim() === "") return;
    onAdd(title.trim());
    setTitle("");
  }
  return (
    <form onSubmit={handleSubmit}>
      <label>
        New task
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <button>Add</button>
    </form>
  );
}
```

```jsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { AddTask } from "./AddTask.jsx";

test("sends the trimmed title and clears the field", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  render(<AddTask onAdd={onAdd} />);

  const field = screen.getByLabelText("New task");
  await user.type(field, " Buy milk ");
  await user.click(screen.getByRole("button", { name: "Add" }));

  expect(onAdd).toHaveBeenCalledExactlyOnceWith("Buy milk");
  expect(field).toHaveValue("");
});
```

The test has three parts: arrange, act, check. `vi.fn()` makes a function that remembers its calls. `userEvent` fires all events that a real person causes, so prefer it to the lower-level `fireEvent`.

### Finding elements

| Query | Use it for |
|---|---|
| `getByRole("button", { name: "Add" })` | first choice for nearly everything |
| `getByLabelText` | form fields |
| `getByText` | text that is not a control |
| `getByTestId` | last resort, with `data-testid` |

If `getByRole` does not find your button, a screen reader will not either. So good tests push you toward accessible code.

The first word matters too.

- `getBy` throws if there is no match. Use it for what must be there.
- `queryBy` returns `null`. Use it to check that something is **not** there.
- `findBy` returns a promise and waits up to a second. Use it for what appears later.

### Asynchronous screens

```jsx
import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Product } from "./Product.jsx";

afterEach(() => vi.unstubAllGlobals());

test("shows a message when the server fails", async () => {
  vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));
  render(<Product id={7} />);

  expect(screen.getByText("Loading")).toBeInTheDocument();
  expect(await screen.findByRole("alert")).toHaveTextContent("500");
  expect(screen.queryByText("Loading")).not.toBeInTheDocument();
});
```

Replacing `fetch` is fine for a few tests. In larger projects, a library such as Mock Service Worker answers requests at the network level, so the code under test stays complete.

If you see the warning "not wrapped in act", the state changed after your test had moved on. Do not wrap things in `act` by hand. Wait for the visible result with `findBy` or `waitFor`.

### Providers, hooks and time

If a component needs a router or a context, write your own `renderWithProviders(ui)` and use it everywhere. Create a fresh query client or store for each test, so that tests do not influence each other.

A custom hook can be tested with `renderHook`:

```jsx
import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useToggle } from "./useToggle.js";

test("toggles", () => {
  const { result } = renderHook(() => useToggle());
  act(() => result.current[1]());
  expect(result.current[0]).toBe(true);
});
```

Often it is better to test the component that uses the hook. For timers, use `vi.useFakeTimers()` and move the clock forward yourself. A test should never really wait.

### What to test where

- **Plain functions and reducers**: many small, fast tests for all cases.
- **Components**: the behavior that users rely on, including empty, loading and error states.
- **The whole app in a real browser**, with Playwright or Cypress: a few important paths, such as sign in and pay. Only here do layout, real navigation and the real server take part.

**Snapshot tests** store the full markup and fail on each difference. Large ones break with every change of style, and people approve them without reading. Keep them small or leave them out.

### Exercise

Which three tests would you write for the component `SignUp` from the lesson on forms? Write the one that shows that wrong input is not sent.

### Solution

```jsx
test("does not send a short password", async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<SignUp onSubmit={onSubmit} />);

  await user.type(screen.getByLabelText("email"), "ana@example.com");
  await user.type(screen.getByLabelText("password"), "short");
  await user.click(screen.getByRole("button", { name: "Create account" }));

  expect(screen.getByText("Use at least 8 characters")).toBeVisible();
  expect(onSubmit).not.toHaveBeenCalled();
});
```

The other two are: correct input calls `onSubmit` with the values, and no message is visible before the user has left a field. The three cover the good way, the bad way and the timing of the messages.

### Key points

- Test what the user sees and does, not state or internal functions.
- Prefer `getByRole` with a name, and `userEvent` for actions.
- `getBy` for present, `queryBy` for absent, `findBy` for later.
- Put rules into plain functions, where tests are quick and simple.

### Questions

Question: What is the main idea of React Testing Library?
Answer: Tests should use the component as a user does: find elements by role, label or text, interact with them, and check what is visible. The tests do not depend on state or component structure, so they survive refactoring.

Question: When do you use getBy, queryBy and findBy?
Answer: getBy throws if the element is missing, so it is for things that must be there now. queryBy returns null, so it is for checking absence. findBy returns a promise and waits, so it is for things that appear after asynchronous work.

Question: What does the warning about act mean, and how do you react?
Answer: A state update happened outside the part of the test that React Testing Library waits for, usually after a request. The test ended or went on too early. Wait for the visible result with findBy or waitFor instead of adding act yourself.

Question: Why are large snapshot tests often of little use?
Answer: They fail on every change of markup, also harmless ones, so people update them without looking. They also do not say what behavior matters. Explicit checks of role, text and state describe the intention better.
