---
title: TypeScript in Node and React
level: intermediate
---

## Node programs: settings, files and errors
A Node program in TypeScript uses the same built-in modules as in JavaScript. The types come from the package `@types/node`. Install the version that matches your Node major version, or the types may offer functions that your runtime does not have.

```bash
npm install --save-dev @types/node
```

Add `"types": ["node"]` to `tsconfig.json`, and import with the `node:` prefix, which makes clear that the module is built in.

### Read settings once

`process.env.PORT` has the type `string | undefined`, and it is always text. Many programs read it in twenty places, with twenty small conversions. Read all settings in one module instead, check them, and export a typed object. If something is missing, the program stops at the start with a clear message, and not at night in the middle of a request.

```typescript
type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Missing setting ${name}`);
  return value;
}

export function loadSettings(env: Env) {
  return {
    databaseUrl: required(env, "DATABASE_URL"),
    port: Number(env.PORT ?? 8080),
    production: env.NODE_ENV === "production",
  } as const;
}

export type Settings = ReturnType<typeof loadSettings>;

const settings = loadSettings({ DATABASE_URL: "postgres://db.example.com/shop" });
console.log(settings.port, settings.production);
```

Output:
```text
8080 false
```

In the real program, call `loadSettings(process.env)`.

### Files

The functions in `node:fs/promises` return promises. What you get depends on the arguments, and the types show it:

```typescript
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folder = await mkdtemp(join(tmpdir(), "notes-"));
const file = join(folder, "note.txt");
await writeFile(file, "ink\npaper\n");

const bytes = await readFile(file); // Buffer
const text = await readFile(file, "utf8"); // string
console.log(bytes.length, text.trim().split("\n"));

await rm(folder, { recursive: true });
```

Output:
```text
10 [ 'ink', 'paper' ]
```

Without an encoding you get a `Buffer` of bytes, and with one you get a string. These are overloads, the feature you learned earlier.

### Errors from the system

When a file is missing, Node throws an `Error` with an extra field `code`, such as `ENOENT`. In a `catch` the error is `unknown`, so you need a guard:

```typescript
import { readFile } from "node:fs/promises";

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

async function readOrDefault(path: string, fallback: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (hasCode(error, "ENOENT")) return fallback;
    throw error;
  }
}

console.log(await readOrDefault("/no/such/file", "empty"));
```

Output:
```text
empty
```

Only the expected case is handled. A missing permission is another problem, so it is thrown again. Compare the `code`, never the text of the message.

### Common globals and their types

| Value | Type to remember |
|---|---|
| `process.argv.slice(2)` | `string[]`, the arguments of the command |
| `process.env.X` | `string \| undefined` |
| `setTimeout(...)` | `NodeJS.Timeout` in Node, `number` in browsers |
| `Buffer.from("a")` | `Buffer`, a kind of `Uint8Array` |
| `import.meta.dirname` | the folder of this module, in ES modules |

For code that must run in both worlds, write `ReturnType<typeof setTimeout>`, as in the lesson on errors.

### How to run it

- **In development:** `node --watch src/main.ts` on a recent Node version, or a runner that strips types. Remember that neither checks types.
- **In production:** compile with `tsc` and run `node dist/main.js`, or run the `.ts` files directly if your Node version supports it. Compiled output starts without extra work, and the image needs no source files.
- **Error positions:** with `"sourceMap": true` and `node --enable-source-maps`, stack traces show the lines of your `.ts` files.

### Exercise

A program contains `const limit = Number(process.env.LIMIT) || 100`. An operator sets `LIMIT=0` to switch something off, and it has no effect. Explain, and write a helper `numberSetting(env, name, fallback)` that also rejects text such as `ten`.

### Solution

`Number("0")` is `0`, which is falsy, so `||` takes 100. The same line also hides wrong text, because `NaN` is falsy too.

```typescript
function numberSetting(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
): number {
  const text = env[name];
  if (text === undefined || text.trim() === "") return fallback;
  const value = Number(text);
  if (Number.isNaN(value)) throw new Error(`${name}: "${text}" is no number`);
  return value;
}

console.log(numberSetting({ LIMIT: "0" }, "LIMIT", 100));
console.log(numberSetting({}, "LIMIT", 100));
```

Output:
```text
0
100
```

An empty value is treated as missing here, because `Number("")` would be 0, which surprises operators.

### Key points

- Install `@types/node` for your Node version and list `node` in `types`.
- Read and check environment variables once and pass a typed object on.
- Check the `code` of a system error, and throw again what you do not expect.
- Use source maps in production, so stack traces point at your TypeScript.

### Questions

Question: Why is process.env a weak point in a typed program?
Answer: Every value is text or undefined, and nothing checks the names. Conversions are repeated, and a missing value is found only when it is used. Loading and checking all settings once at the start gives the rest of the program a typed object.

Question: Why does readFile return a string in one call and a Buffer in another?
Answer: The function has overloads. If you pass an encoding such as "utf8", the matching signature returns a promise of a string. Without an encoding, the raw bytes are returned as a Buffer.

Question: How do you handle only a missing file and nothing else?
Answer: Catch the error, check that it is an Error whose code is ENOENT, and return a default. Throw every other error again, so that problems with permissions or the disk are not hidden.

## The DOM and a typed fetch client
In the browser, your code finds elements, listens to events and talks to servers. All three have types, and all three have a place where the compiler cannot know enough.

### Finding elements

```typescript
const form = document.querySelector("form"); // HTMLFormElement | null
const field = document.querySelector("#email"); // Element | null
const input = document.querySelector<HTMLInputElement>("#email");

if (input) input.value = "mina@example.com";
```

For a tag name such as `"form"`, TypeScript knows the exact element type. For any other selector it knows only that it is an `Element`, which has no `value`. The version with the type argument is a claim that you make: if `#email` is a `div`, nothing warns you. All of them can be `null`, because the element may not exist.

The honest version checks:

```typescript
function mustFind<T extends Element>(
  selector: string,
  kind: new () => T,
): T {
  const found = document.querySelector(selector);
  if (!(found instanceof kind)) {
    throw new Error(`${selector} is not a ${kind.name}`);
  }
  return found;
}

const email = mustFind("#email", HTMLInputElement);
email.select();
```

You pass the class `HTMLInputElement` itself, so the function can test it at run time, and `T` follows from it.

### Events

The type of an event follows from its name when you write the handler in place:

```typescript
const button = document.createElement("button");

button.addEventListener("click", (event) => {
  // event: PointerEvent or MouseEvent, depending on the DOM version
  event.preventDefault();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") button.blur();
});
```

`event.target` has the type `EventTarget | null`, not the element. The event may come from a child: when a button contains an icon, a click on the icon has the icon as its target. `event.currentTarget` is the element where the listener sits. To use the target, check it: `if (event.target instanceof HTMLInputElement)`.

### A typed client

`fetch` has three traps.

1. It is **not** rejected for a 404 or 500. Only a network failure rejects. You must look at `response.ok`.
2. `response.json()` returns `Promise<any>`, so every mistake passes.
3. Nothing connects the address with the type of the reply.

A small client deals with all of them. It asks for a parser, so that the result type comes from code that really checks:

```typescript
type Parser<T> = (input: unknown) => T;
type FetchLike = (url: string) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, url: string) {
    super(`${url} answered ${status}`);
    this.status = status;
  }
}

async function getJson<T>(
  url: string,
  parse: Parser<T>,
  send: FetchLike = fetch,
): Promise<T> {
  const response = await send(url);
  if (!response.ok) throw new HttpError(response.status, url);
  return parse(await response.json());
}

const parseNames: Parser<string[]> = (input) => {
  if (!Array.isArray(input)) throw new Error("expected a list");
  return input.map(String);
};
const fake: FetchLike = async (url) => ({
  ok: url !== "/missing",
  status: url === "/missing" ? 404 : 200,
  json: async () => ["Mina", "Omar"],
});

console.log(await getJson("/names", parseNames, fake));
await getJson("/missing", parseNames, fake).catch((error) => {
  console.log(error instanceof HttpError, error.message);
});
```

Output:
```text
[ 'Mina', 'Omar' ]
true /missing answered 404
```

`T` is no empty claim here. It is the result of `parse`. The third parameter lets a test replace the network. The real `fetch` fits the type `FetchLike`, because it returns an object with at least these members.

Compare it with the popular shortcut `getJson<User>(url)`. That one looks the same at the call and checks nothing.

### Building addresses

Never glue user text into a URL. `URLSearchParams` does the escaping, and its constructor wants strings:

```typescript
function withQuery(
  path: string,
  query: Record<string, string | number | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const text = params.toString();
  return text === "" ? path : `${path}?${text}`;
}

console.log(withQuery("/search", { q: "red & blue", page: 2, size: undefined }));
```

Output:
```text
/search?q=red+%26+blue&page=2
```

### Exercise

This handler does not compile: `list.addEventListener("click", (e) => { e.target.remove(); })`. Say why, and write a correct body that removes the clicked `li`, even when the click hits a `span` inside it.

### Solution

```typescript
const list = document.createElement("ul");

list.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  event.target.closest("li")?.remove();
});
```

`event.target` is `EventTarget | null`, and that type has no `remove`. After the check it is an `Element`. `closest("li")` goes up from the clicked element to the surrounding `li`, and it may find nothing, so `?.` is needed.

### Key points

- `querySelector` may return null, and its type argument is an unchecked claim.
- `event.target` can be any inner element, so narrow it with `instanceof`.
- `fetch` does not reject on error codes, and `response.json()` gives `any`.
- Let a client function take a parser, so that the result type is proven.

### Questions

Question: Why does TypeScript not let you write `event.target.value`?
Answer: The target is typed as EventTarget or null, because an event can come from any object, also from a child element. Check with `instanceof HTMLInputElement`, or use the reference to the input or currentTarget.

Question: What is wrong with a helper `api<T>(url): Promise<T>`?
Answer: T comes only from the caller, so it is a hidden type assertion on data from the network. Pass a parser or schema to the function, so the type follows from a real check.

Question: Does fetch throw for a 500 answer?
Answer: No. It rejects only when no answer arrives, for example on a network failure or an abort. You must check response.ok or response.status and throw yourself.

## React components, props and events
A React component is a function from **props** to what should be shown. Typing a component is mostly typing one object, the props. The files end in `.tsx`, because they contain JSX, the syntax that looks like HTML.

```tsx
import type { ReactNode } from "react";

interface CardProps {
  title: string;
  tone?: "plain" | "warning";
  children: ReactNode;
}

export function Card({ title, tone = "plain", children }: CardProps) {
  return (
    <section className={`card ${tone}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export const example = (
  <Card title="Stock">
    <p>3 left</p>
  </Card>
);
```

Everything you know applies: optional props with a default, literal unions for variants, and errors where the component is used when a prop is missing. The return type can be left to inference.

`ReactNode` is anything that React can show: elements, text, numbers, `null`, and lists of these. Use it for `children` and for props such as `icon` or `footer`. `ReactElement` is narrower, only the result of JSX, and you need it rarely.

You will meet `React.FC<Props>` in older code. A plain function with typed props does the same with less, and it can be generic.

### Events

Written in place, a handler gets its type from the attribute. As a separate function, it needs an annotation:

```tsx
import { useState, type ChangeEvent } from "react";

export function EmailField({ onSave }: { onSave: (email: string) => void }) {
  const [email, setEmail] = useState("");

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setEmail(event.target.value);
  }

  return (
    <>
      <input value={email} onChange={handleChange} />
      <button type="button" onClick={() => onSave(email)}>
        Save
      </button>
    </>
  );
}
```

For change events on an input, `event.target` is typed as the input, so `value` is available. To find the right event type, hover over the attribute in your editor.

Name your own callback props by what they mean, and pass data, not events. `onSave: (email: string) => void` can be used anywhere. A prop of the type `MouseEventHandler` ties the parent to a button.

### Extend a real element

A design system has a `Button` that should accept everything a normal button does, plus a few props of its own. `ComponentProps` reads the props of an element:

```tsx
import type { ComponentProps } from "react";

interface ButtonProps extends ComponentProps<"button"> {
  loading?: boolean;
}

export function Button({ loading = false, disabled, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading}
      {...rest}
    />
  );
}

export const save = <Button loading onClick={() => {}} title="Save" />;
```

`title`, `onClick`, `aria-label` and all others are typed without writing them. `ComponentProps<typeof Card>` does the same for your own component. If a prop of yours has the same name as an existing one but another type, remove the old one first: `Omit<ComponentProps<"button">, "color">`.

### Props that belong together

Some props make sense only in combination. A union says so, and it is the discriminated union that you already know:

```tsx
type LinkOrButton =
  | { kind: "link"; href: string }
  | { kind: "button"; onPress: () => void };

export function Action(props: LinkOrButton & { label: string }) {
  if (props.kind === "link") return <a href={props.href}>{props.label}</a>;
  return (
    <button type="button" onClick={props.onPress}>
      {props.label}
    </button>
  );
}

export const home = <Action kind="link" href="/" label="Home" />;
```

`<Action kind="link" onPress={...} />` does not compile. With optional props `href?` and `onPress?`, a caller could give both or neither, and the component would have to guess. Note that the function keeps `props` as one object and narrows it before it reads the special fields.

### Exercise

Write the props type for a `Price` component. It shows an `amount` and either a fixed `currency`, or the word "free" when `free` is set. It must be impossible to pass `free` together with `amount`.

### Solution

```tsx
type PriceProps =
  | { free: true; amount?: never; currency?: never }
  | { free?: false; amount: number; currency: "EUR" | "USD" };

export function Price(props: PriceProps) {
  if (props.free) return <span>free</span>;
  return (
    <span>
      {props.amount.toFixed(2)} {props.currency}
    </span>
  );
}

export const both = [
  <Price key="a" free />,
  <Price key="b" amount={5} currency="EUR" />,
];
```

`amount?: never` means that the property must be absent, or undefined. After `if (props.free)`, only the second member is left, so `amount` is a number without a further check.

### Key points

- Type a component by typing its props object, and let the return type be inferred.
- Use `ReactNode` for children and for anything that is shown.
- `ComponentProps<"button">` gives all props of an element, so your component can pass them on.
- Use a union of props when some of them belong together.

### Questions

Question: What is the difference between ReactNode and ReactElement?
Answer: ReactNode is everything React can render, including text, numbers, null and arrays. ReactElement is only the object that JSX creates. children should be ReactNode, because callers often pass plain text.

Question: How do you build a Button that accepts all normal button attributes?
Answer: Extend `ComponentProps<"button">` with your own props, take out the ones that you handle, and spread the rest on the element. The compiler then knows every attribute, and new ones work without a change.

Question: How do you make two props exclusive?
Answer: Write a union with one member for each allowed combination, and mark the forbidden props in each member as optional never, or use a discriminant such as kind. A call that mixes them does not compile.

## Hooks, refs, context and generic components
Inside components, most types are inferred. A few hooks need your help, because their start value does not show everything that they will hold later.

### useState and useReducer

```tsx
import { useReducer, useState } from "react";

interface User {
  name: string;
}

type Action = { type: "add"; amount: number } | { type: "reset" };

function reducer(total: number, action: Action): number {
  switch (action.type) {
    case "add":
      return total + action.amount;
    case "reset":
      return 0;
  }
}

export function Cart() {
  const [open, setOpen] = useState(false); // boolean
  const [user, setUser] = useState<User | null>(null);
  const [total, dispatch] = useReducer(reducer, 0);

  return (
    <div>
      <p>{user ? user.name : "guest"}: {total}</p>
      <button onClick={() => dispatch({ type: "add", amount: 5 })}>Add</button>
      <button onClick={() => setUser({ name: "Mina" })}>Log in</button>
      <button onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"}</button>
    </div>
  );
}
```

`useState(false)` is fine. `useState(null)` alone would allow only `null` forever, so you give the full type: `useState<User | null>(null)`. The same goes for `useState<string[]>([])`.

For `useReducer`, type the reducer function itself, and everything else follows. Actions are a discriminated union, so `dispatch({ type: "add" })` without an amount is an error.

If your state has several values that belong together, such as loading, data and error, use one union state and not three `useState` calls. You learned why in the lesson on discriminated unions.

### Refs

A ref holds either an element or any value that should survive renders without causing one.

```tsx
import { useEffect, useRef } from "react";

export function Search() {
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    input.current?.focus();
    return () => clearTimeout(timer.current);
  }, []);

  return <input ref={input} />;
}
```

`input.current` is `null` until React has created the element, so `?.` is needed. In React 19, `useRef` requires an argument, and a function component can receive `ref` as a normal prop. Older code wraps the component in `forwardRef` for that.

### Context without null checks everywhere

A context needs a default, but often no sensible one exists. Use `null`, and hide the check in a hook of your own:

```tsx
import { createContext, useContext, type ReactNode } from "react";

interface Session {
  userName: string;
  logOut: () => void;
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider");
  return session;
}

export function SessionProvider(props: { value: Session; children: ReactNode }) {
  return (
    <SessionContext.Provider value={props.value}>
      {props.children}
    </SessionContext.Provider>
  );
}
```

Components call `useSession()` and get a complete `Session`. If someone forgets the provider, the message says so at once. A fake default object would hide that mistake.

### Custom hooks

A hook that returns a pair must return a tuple, or the caller gets an array of a union:

```tsx
import { useState } from "react";

export function useToggle(start = false) {
  const [on, setOn] = useState(start);
  const toggle = () => setOn((value) => !value);
  return [on, toggle] as const;
}
```

Without `as const`, the type would be `(boolean | (() => void))[]`, and `toggle()` would not compile in the component that uses it. For three or more values, return an object.

### Generic components

A list component should work for users and for products, and the callback should know which one it gets. Since a component is a function, it can have type parameters:

```tsx
import type { ReactNode } from "react";

interface ListProps<Item> {
  items: readonly Item[];
  keyOf: (item: Item) => string | number;
  children: (item: Item) => ReactNode;
}

export function List<Item>({ items, keyOf, children }: ListProps<Item>) {
  if (items.length === 0) return <p>Nothing here</p>;
  return (
    <ul>
      {items.map((item) => (
        <li key={keyOf(item)}>{children(item)}</li>
      ))}
    </ul>
  );
}

const products = [{ id: 1, name: "Ink", price: 4 }];
export const shown = (
  <List items={products} keyOf={(product) => product.id}>
    {(product) => `${product.name}: ${product.price}`}
  </List>
);
```

`Item` is inferred from `items`, so `product` is fully typed in both callbacks. This is the largest advantage of plain functions over `React.FC`, which cannot be generic.

### Exercise

A `Select` component gets `options`, the current `value` and `onChange`. The options are texts from a union such as `"small" | "large"`, and `onChange` should give back that union, not `string`. Write the props and the component.

### Solution

```tsx
interface SelectProps<Option extends string> {
  options: readonly Option[];
  value: Option;
  onChange: (value: Option) => void;
}

export function Select<Option extends string>(props: SelectProps<Option>) {
  return (
    <select
      value={props.value}
      onChange={(event) => {
        const next = props.options.find((o) => o === event.target.value);
        if (next !== undefined) props.onChange(next);
      }}
    >
      {props.options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </select>
  );
}
```

`event.target.value` is always a plain string. Looking it up in the list proves that it is one of the options, so no `as Option` is needed.

### Key points

- Give `useState` a type when the start value is null, undefined or an empty list.
- Type the reducer function with a union of actions, and dispatch is checked.
- Wrap a nullable context in a hook that throws, so components get a complete value.
- Return pairs from hooks with `as const`, and write generic components as plain functions.

### Questions

Question: Why write `useState<User | null>(null)`?
Answer: From the start value null alone, the state could only ever be null. The type argument tells the compiler that a user will be stored later. Readers must then handle null before they use the user.

Question: How do you avoid checking a context value for null in every component?
Answer: Create the context with null as default and write a custom hook that reads it and throws when it is null. The hook returns the full type, and a missing provider gives a clear error.

Question: Why is a generic list component better than one with `items: any[]`?
Answer: The item type is inferred from the items and used in the callbacks. So the render function knows the fields, and a wrong field name is an error. With any, nothing inside the callbacks would be checked.
