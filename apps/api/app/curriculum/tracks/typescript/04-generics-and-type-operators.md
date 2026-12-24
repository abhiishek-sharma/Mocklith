---
title: Generics and type operators
level: intermediate
---

## Generic functions and generic types
Write a function that returns the last item of an array. For an array of numbers it returns a number, and for an array of users a user. What is its type? With `any[]` the function works for all of them, but the result is `any`, so the caller loses all help. With `number[]` it works for numbers only.

A **generic** function has a **type parameter**, which stands for a type that is decided at each call.

```typescript
function last<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}

const age = last([31, 28]); // number | undefined
const user = last([{ name: "Mina" }, { name: "Omar" }]);
console.log(age, user?.name);
```

Output:
```text
28 Omar
```

Read `<T>` as "for any type T". The signature then says: give me a list of T, and I give back a T or undefined. The letter is a name like any other. `T` is a habit for a single one, and longer names such as `Item` help when there are several.

You did not write a type at the call. TypeScript looks at the argument, sees `number[]`, and decides that `T` is `number`. You can also say it yourself: `last<number>([31, 28])`. That is needed only when there is nothing to infer from.

### The purpose is to connect

A type parameter links places in a signature. Here it links the input to the output. It can also link two inputs, or an input to a callback:

```typescript
function groupBy<Item, Key>(
  items: readonly Item[],
  keyOf: (item: Item) => Key,
): Map<Key, Item[]> {
  const groups = new Map<Key, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

const words = ["tea", "milk", "ink", "rice"];
const byLength = groupBy(words, (word) => word.length);
console.log(byLength.get(3), byLength.get(4));
```

Output:
```text
[ 'tea', 'ink' ] [ 'milk', 'rice' ]
```

`Item` is learned from the array, so `word` in the callback is a string. `Key` is learned from what the callback returns, so the result is a `Map<number, string[]>`. Nobody wrote either type.

A useful test follows from this. If a type parameter appears only **once** in the signature, it connects nothing, and you do not need it.

```typescript
// T appears once, so it adds nothing.
function logAll<T>(items: T[]): void {
  console.log(items.length);
}
// The same, and simpler:
function logEvery(items: unknown[]): void {
  console.log(items.length);
}
```

### The return-only trap

A signature like `function load<T>(url: string): T` looks handy: `load<User>("/me")`. But `T` appears once, in the result. Nothing connects it to a real value, so the function returns whatever the caller claims. It is a hidden `as`. Such a function should return `unknown`, or take a second argument that checks the data, which the chapter on outside data shows.

### Inside the body, T is a stranger

Within the function you know nothing about `T`. You can store it, return it and pass it on. You cannot read `item.name` or call `item.toFixed()`, because `T` might be anything. The next lesson shows how to demand more.

You also cannot create a `T`, and you cannot test for it. `T` is erased like every type, so `typeof x === T` makes no sense.

### Generic types

A page of results, a cache or a tree has a structure that does not depend on what it holds. Types and interfaces can take parameters too.

```typescript
interface Page<Item> {
  items: Item[];
  total: number;
}
type Result<Value, Problem = string> =
  | { ok: true; value: Value }
  | { ok: false; error: Problem };

function mapPage<A, B>(page: Page<A>, change: (item: A) => B): Page<B> {
  return { ...page, items: page.items.map(change) };
}

const users: Page<{ name: string }> = { items: [{ name: "Mina" }], total: 40 };
const failed: Result<number> = { ok: false, error: "no data" };
console.log(mapPage(users, (user) => user.name), failed.ok);
```

Output:
```text
{ items: [ 'Mina' ], total: 40 } false
```

`Page` alone is not a type. It becomes one when you give it an argument. For types you must write the arguments, unless there is a **default**, as `Problem = string` has. You already use generic types: `Array<T>`, `Map<K, V>` and `Promise<T>`.

A type may also refer to itself, which describes trees and JSON: `type Json = string | number | boolean | null | Json[] | { [key: string]: Json }`.

The place of the parameter matters. With `type F<T> = (x: T) => T`, you choose `T` when you name the type. With `type G = <T>(x: T) => T`, the function itself is generic and must work for every `T`.

### Exercise

Write `zip(left, right)`. It takes two arrays, possibly of different types, and returns an array of pairs, as long as the shorter input. `zip(["a", "b"], [1, 2, 3])` returns `[["a", 1], ["b", 2]]`.

### Solution

```typescript
function zip<A, B>(left: readonly A[], right: readonly B[]): [A, B][] {
  const length = Math.min(left.length, right.length);
  const pairs: [A, B][] = [];
  for (let i = 0; i < length; i++) pairs.push([left[i], right[i]]);
  return pairs;
}

const pairs = zip(["a", "b"], [1, 2, 3]);
console.log(pairs);
console.log(pairs[0][0].toUpperCase(), pairs[1][1] + 1);
```

Output:
```text
[ [ 'a', 1 ], [ 'b', 2 ] ]
A 3
```

Two parameters are needed, because the lists are independent. The explicit return type matters: without the tuple type, the pairs would become `(A | B)[]`.

### Exercise

Write a generic type `Cache<Value>` with `get(key)` that may find nothing and `set(key, value)`. Then write a function `createCache` that returns one and keeps at most `limit` entries, dropping the oldest. With limit 2, after setting a, b and c, `get("a")` is undefined.

### Solution

```typescript
interface Cache<Value> {
  get(key: string): Value | undefined;
  set(key: string, value: Value): void;
}

function createCache<Value>(limit: number): Cache<Value> {
  const entries = new Map<string, Value>();
  return {
    get: (key) => entries.get(key),
    set(key, value) {
      entries.set(key, value);
      const oldest = entries.keys().next().value;
      if (entries.size > limit && oldest !== undefined) entries.delete(oldest);
    },
  };
}

const cache = createCache<number>(2);
cache.set("a", 1);
cache.set("b", 2);
cache.set("c", 3);
console.log(cache.get("a"), cache.get("b"), cache.get("c"));
```

Output:
```text
undefined 2 3
```

A `Map` remembers the order of insertion, so its first key is the oldest. `createCache<number>(2)` needs the explicit type, because no argument of the call mentions the value.

### Key points

- A type parameter stands for a type that is chosen at each call, usually by inference.
- Its job is to connect parts of a signature, so one that appears only once is not needed.
- A type parameter used only in the return type is a disguised type assertion.
- Type arguments of types are not inferred, but they can have defaults.
- Types can refer to themselves, which describes trees and JSON.

### Questions

Question: What does a generic function give you that a function with any does not?
Answer: It keeps the relation between input and output. The caller gets the exact result type, and mistakes are reported on both sides. With any, the result has no useful type and nothing after it is checked.

Question: What is wrong with `function getJson<T>(url: string): Promise<T>`?
Answer: T is chosen by the caller and never connected to the data that arrives. The function claims a type without checking, so it is the same as a type assertion. It should return unknown or accept a validator that proves the type.

Question: How does TypeScript decide what T is in a call?
Answer: It compares the argument types with the parameter types and collects candidates for T. Then it picks the best common one. If nothing gives a candidate, T becomes unknown, or its default if it has one.

Question: What is the difference between `type A<T> = (x: T) => T` and `type B = <T>(x: T) => T`?
Answer: For A, you choose T when you write the type, and the function then works for that one type. For B, the function itself is generic, so T is chosen at each call, and an implementation must handle every type.

Question: How would you type any JSON value?
Answer: With a recursive union: string, number, boolean, null, an array of the same type, or an object whose values are the same type. It is better than any, because it rejects values that JSON cannot carry, such as functions.

## Constraints and keyof
A plain type parameter allows every type, so the body can do almost nothing with it. If your function needs something, say so with a **constraint**, written with `extends`.

```typescript
function longest<T extends { length: number }>(a: T, b: T): T {
  return a.length >= b.length ? a : b;
}

console.log(longest("tea", "coffee"));
console.log(longest([1, 2, 3], [4]));
// longest(5, 10) does not compile: a number has no length.
```

Output:
```text
coffee
[ 1, 2, 3 ]
```

`T extends { length: number }` means that `T` must be a type with at least this property. The body may read `length`, and callers may pass a string, an array or their own object. In this position, `extends` has nothing to do with classes. Read it as "must be assignable to".

Why not simply write `(a: { length: number }, b: { length: number })`? Because then the result would be only `{ length: number }`. The constraint says what is needed, and `T` remembers what was really passed.

### keyof

The operator `keyof` turns an object type into the union of its property names.

```typescript
interface Book {
  title: string;
  pages: number;
}

type BookKey = keyof Book; // "title" | "pages"

const key: BookKey = "pages";
console.log(key);
```

Output:
```text
pages
```

Together with a constraint, it solves a classic problem: read a property whose name is given as a value.

```typescript
function pluck<T, K extends keyof T>(items: readonly T[], key: K): T[K][] {
  return items.map((item) => item[key]);
}

const users = [
  { name: "Mina", age: 31 },
  { name: "Omar", age: 28 },
];
const names = pluck(users, "name"); // string[]
const ages = pluck(users, "age"); // number[]
console.log(names.join(" "), ages[0] + ages[1]);
```

Output:
```text
Mina Omar 59
```

Go through the signature slowly, since interviewers ask for it often.

- `T` is the type of an item, learned from the array.
- `K extends keyof T` says that `key` must be one of the property names of `T`. `pluck(users, "email")` does not compile.
- `T[K]` is the type of the property `K` in `T`. For `"name"` it is `string`, and for `"age"` it is `number`.

If you wrote `key: keyof T` without `K`, the result would be `(string | number)[]` for every call. The extra parameter remembers **which** key was used.

### One parameter may depend on another

A setter shows the same idea with two linked arguments:

```typescript
function withValue<T, K extends keyof T>(target: T, key: K, value: T[K]): T {
  return { ...target, [key]: value };
}

const book = { title: "Maps", pages: 210 };
console.log(withValue(book, "pages", 250));
// withValue(book, "pages", "many") does not compile.
```

Output:
```text
{ title: 'Maps', pages: 250 }
```

The type of `value` follows from the key that you passed.

### A common mistake: returning the constraint

```typescript
interface HasId {
  id: number;
}

function reset<T extends HasId>(item: T): T {
  // return { id: 0 } does not compile, and rightly so.
  return { ...item, id: 0 };
}

console.log(reset({ id: 9, name: "Lena" }));
```

Output:
```text
{ id: 0, name: 'Lena' }
```

The commented line gives a message that puzzles many people: "`{ id: number; }` is assignable to the constraint of type `T`, but `T` could be instantiated with a different subtype". It means that the caller may have passed something with more properties, and you promised to return the same type. An object with only an id would break that promise.

### keyof details

- For an array type, `keyof` includes `number`, `"length"` and all method names. It is rarely what you want.
- For a type with a string index signature, `keyof` is `string | number`, because JavaScript turns number keys into strings.
- Property names can be symbols, so a `K` used as text may need `K & string` or `String(key)`.

### Exercise

Write `sortBy(items, key)`. It returns a new list sorted by a property whose value is a number. Passing the name of a text property must not compile. For people with `name` and `age`, `sortBy(people, "age")` puts the youngest first.

### Solution

```typescript
function sortBy<K extends string, T extends Record<K, number>>(
  items: readonly T[],
  key: K,
): T[] {
  return [...items].sort((a, b) => a[key] - b[key]);
}

const people = [
  { name: "Mina", age: 31 },
  { name: "Omar", age: 28 },
];
console.log(sortBy(people, "age").map((person) => person.name));
// @ts-expect-error The property name is not a number.
sortBy(people, "name");
```

Output:
```text
[ 'Omar', 'Mina' ]
```

`T extends Record<K, number>` says that the items must have a number at that key. The result is still `T[]`, so the names are not lost.

### Key points

- `T extends X` limits a type parameter and lets the body use what X has.
- A constraint keeps the exact type of the argument, while a plain parameter type would lose it.
- `keyof T` is the union of the property names of T, and `T[K]` is the type of one property.
- `K extends keyof T` links a key argument to the type of its value.

### Questions

Question: Explain the signature `get<T, K extends keyof T>(obj: T, key: K): T[K]`.
Answer: T is the type of the object, and K must be one of its property names. The result T[K] is the type of exactly that property. So a wrong name fails to compile, and each valid name gives its own result type.

Question: Why use a constrained type parameter instead of just writing the constraint as the parameter type?
Answer: With a plain parameter type, the function forgets what was passed and can return only the general type. A type parameter remembers the exact type, so the result keeps all other properties.

Question: Why may a function `<T extends HasId>(x: T): T` not return `{ id: 0 }`?
Answer: The caller chooses T, and it may have more properties than HasId. An object with only an id is a HasId but not every T. Spread the argument and change the id instead.

## keyof, typeof and indexed access types
Often the information you need in a type already exists somewhere: in another type, or in a value. Copying it by hand creates two versions that slowly drift apart. TypeScript has three operators that read types from what you already have.

### typeof: from a value to a type

JavaScript has a `typeof` that runs and gives a string. In a **type position**, `typeof` is a different operator: it gives the full type that the compiler knows for a value.

```typescript
const defaults = {
  host: "localhost",
  port: 8080,
  tls: false,
};

type Config = typeof defaults;
// { host: string; port: number; tls: boolean }

function connect(config: Config): string {
  return `${config.tls ? "https" : "http"}://${config.host}:${config.port}`;
}

console.log(connect({ ...defaults, port: 3000 }));
```

Output:
```text
http://localhost:3000
```

Add a setting to `defaults`, and `Config` has it too. This is the right direction when the value is the source, as with default settings, constants or translation tables. When the type is the source, write the type first and annotate the value.

It works for functions as well: `typeof connect` is `(config: Config) => string`.

### Indexed access: a part of a type

Square brackets after a type read the type of a property:

```typescript
interface Order {
  id: number;
  customer: { name: string; address: { city: string } };
  lines: { product: string; amount: number }[];
}

type City = Order["customer"]["address"]["city"]; // string
type Line = Order["lines"][number]; // { product: string; amount: number }
type IdOrLines = Order["id" | "lines"]; // a union of both

function weight(line: Line): number {
  return line.amount * 2;
}

const city: City = "Oslo";
console.log(city, weight({ product: "ink", amount: 3 }));
```

Output:
```text
Oslo 6
```

`Order["lines"]` is an array type. Reading an array at `number`, the type of any index, gives the item type. This is very handy with types that a tool generated for you and that have no names for their inner parts.

Note that you must use brackets. `Order.id` is not valid in a type.

### Putting the operators together

With `as const`, a table of values can produce every type you need:

```typescript
const currencies = {
  EUR: { digits: 2, sign: "e" },
  JPY: { digits: 0, sign: "y" },
} as const;

type Currency = keyof typeof currencies; // "EUR" | "JPY"
type Sign = (typeof currencies)[Currency]["sign"]; // "e" | "y"

function format(amount: number, currency: Currency): string {
  const { digits, sign } = currencies[currency];
  const shown: Sign = sign;
  return `${amount.toFixed(digits)} ${shown}`;
}

console.log(format(12, "EUR"), format(12, "JPY"));
```

Output:
```text
12.00 e 12 y
```

Read `keyof typeof currencies` from right to left: take the value `currencies`, get its type, and take the keys of that type. `keyof currencies` alone is an error, because `keyof` needs a type and `currencies` is a value.

### Types and values live apart

The same word can mean two things in one file, a type and a value. The position decides. After a colon, after `extends`, inside `< >` and on the right of `type X =`, TypeScript looks for a type. Everywhere else it looks for a value. A `class` and an `enum` create both at once. An `interface` and a `type` create only a type, which explains the message "'User' only refers to a type, but is being used as a value here".

### Reading types from functions

Two built-in helpers belong here, because they work on `typeof` a function:

```typescript
function createSession(userId: number, admin = false) {
  return { userId, admin, pages: [] as string[] };
}

type Session = ReturnType<typeof createSession>;
type SessionArgs = Parameters<typeof createSession>;

const args: SessionArgs = [7, true];
const session: Session = createSession(...args);
console.log(session);
```

Output:
```text
{ userId: 7, admin: true, pages: [] }
```

`ReturnType` gives what the function returns, and `Parameters` gives its parameters as a tuple. Both are useful when a library exports a function but not the type of its result. In your own code, a named and exported type is often clearer.

### Exercise

`const routes = { home: "/", orders: "/orders", help: "/help" } as const`. Write a type for the route names and one for the paths, and a function `go(name)` that returns the path with that exact type.

### Solution

```typescript
const routes = { home: "/", orders: "/orders", help: "/help" } as const;

type RouteName = keyof typeof routes;
type Path = (typeof routes)[RouteName];

function go(name: RouteName): Path {
  return routes[name];
}

console.log(go("orders"));
```

Output:
```text
/orders
```

Without `as const`, `Path` would be just `string`. To get the one exact path for each name, make the function generic: `go<N extends RouteName>(name: N): (typeof routes)[N]`.

### Key points

- `typeof value` in a type position gives the type of a value.
- `Type["key"]` reads the type of a property, and `Type[number]` the item type of an array.
- `keyof typeof table` gives the names in a constant object, and `as const` keeps the values exact.
- Derive a type when another type or value is the true source, so the two cannot drift apart.

### Questions

Question: What is the difference between typeof in JavaScript and typeof in a TypeScript type?
Answer: In an expression, typeof runs and returns a string such as "object". In a type position it gives the complete static type of a variable, with all its properties, and it disappears after compilation.

Question: Why does `keyof settings` fail when settings is a constant object?
Answer: keyof works on types, and settings is a value. Write `keyof typeof settings`: typeof gives the type of the value, and keyof takes its property names.

Question: How do you get the item type of an array type that has no name?
Answer: Use an indexed access with number, as in `Response["items"][number]`. It reads the type that you get for any numeric index, which is the item type.

## Utility types for daily work
One entity often needs several shapes. A stored user has a password. The user you send out does not. An update may contain only some fields. If you write three interfaces by hand, somebody will add a field to one of them and forget the others. The built-in **utility types** derive the variants from one source.

```typescript
interface User {
  id: number;
  name: string;
  email: string;
  password: string;
}

type PublicUser = Omit<User, "password">;
type NewUser = Omit<User, "id">;
type UserUpdate = Partial<Pick<User, "name" | "email">>;

function applyUpdate(user: User, update: UserUpdate): User {
  return { ...user, ...update };
}

const mina: User = { id: 1, name: "Mina", email: "m@example.com", password: "x" };
console.log(applyUpdate(mina, { name: "Mina L" }).name);
```

Output:
```text
Mina L
```

### The ones to know

| Utility | Result |
|---|---|
| `Partial<T>` | every property optional |
| `Required<T>` | every property required |
| `Readonly<T>` | every property readonly |
| `Pick<T, K>` | only the properties K |
| `Omit<T, K>` | all properties except K |
| `Record<K, V>` | an object with keys K and values V |
| `Exclude<U, X>` | the members of the union U that do not fit X |
| `Extract<U, X>` | the members of the union U that fit X |
| `NonNullable<T>` | T without null and undefined |
| `ReturnType<F>` | what the function type F returns |
| `Parameters<F>` | the parameters of F as a tuple |
| `Awaited<T>` | what you get when you await T |

`Pick` and `Omit` work on the **properties** of an object. `Exclude` and `Extract` work on the **members** of a union. Mixing them up is the most common mistake with utility types.

```typescript
type Event =
  | { type: "click"; x: number }
  | { type: "key"; code: string }
  | { type: "close" };

type ClickEvent = Extract<Event, { type: "click" }>;
type QuietEvent = Exclude<Event, { type: "close" }>["type"];

const click: ClickEvent = { type: "click", x: 4 };
const name: QuietEvent = "key";
console.log(click.x, name);
```

Output:
```text
4 key
```

`Extract` finds a member of a discriminated union by its discriminant, which saves you from naming each member.

### Three traps

**They change types, not values.** This is the most important one, and it can be a security problem.

```typescript
interface User {
  id: number;
  name: string;
  password: string;
}
type PublicUser = Omit<User, "password">;

const stored: User = { id: 1, name: "Mina", password: "made-up" };
const typedOnly: PublicUser = stored; // compiles
console.log(Object.keys(typedOnly).length);

const { password, ...safe } = stored;
console.log(safe);
```

Output:
```text
3
{ id: 1, name: 'Mina' }
```

`typedOnly` still carries the password, and `JSON.stringify` would send it. Remove the field in code before the object leaves your program.

**Omit does not check the key.** `Omit<User, "pasword">` compiles, and it omits nothing. `Pick` does check its keys. If this worries you, define your own strict version, `type StrictOmit<T, K extends keyof T> = Omit<T, K>`.

**Omit and Pick flatten unions.** `Omit<Event, "type">` on a union of objects keeps only the properties common to all members. To apply it to each member separately you need a distributive type, which the chapter on types from types explains.

### Shallow by design

`Partial`, `Required` and `Readonly` change one level only. `Partial<Settings>` lets you leave out `theme`, but if you give a `theme`, it must be complete. A deep version is a recursive mapped type, which you will write later.

### Exercise

From `interface Task { id: number; title: string; done: boolean; notes?: string }`, derive a type for creating a task (no id, and `done` may be left out) and a type for a task that surely has notes. Then write `createTask(id, input)`.

### Solution

```typescript
interface Task {
  id: number;
  title: string;
  done: boolean;
  notes?: string;
}

type TaskInput = Omit<Task, "id" | "done"> & Partial<Pick<Task, "done">>;
type TaskWithNotes = Task & Required<Pick<Task, "notes">>;

function createTask(id: number, input: TaskInput): Task {
  return { id, done: false, ...input };
}

const task = createTask(1, { title: "Buy ink" });
const noted: TaskWithNotes = { ...task, notes: "black" };
console.log(task, noted.notes.length);
```

Output:
```text
{ id: 1, done: false, title: 'Buy ink' } 5
```

`Partial<Pick<...>>` makes only chosen properties optional, and the intersection adds the rest. `noted.notes.length` needs no check, since `notes` is required there.

### Key points

- Derive variants of a type with utilities, so a new field reaches all of them.
- `Pick` and `Omit` choose properties, and `Exclude` and `Extract` choose union members.
- Utilities never change values, so remove secret fields in code.
- `Omit` accepts keys that do not exist, and `Partial` works on one level only.

### Questions

Question: A function returns a full user but is typed as `Omit<User, "password">`. Is the password hidden from the client?
Answer: No. Omit changes only the type. The object still has the password at run time, and it is included when the object is turned into JSON. Build a new object without the field.

Question: What is the difference between Omit and Exclude?
Answer: Omit removes properties from an object type. Exclude removes members from a union type. For example, `Omit<User, "id">` is an object without id, and `Exclude<"a" | "b", "a">` is "b".

Question: How would you type a function that updates some fields of a user but must not change the id?
Answer: Take the id as its own parameter and the changes as `Partial<Omit<User, "id">>`. The caller can then pass any subset of the other fields, and an attempt to pass an id in a literal fails to compile.

## Inference in depth, as const and satisfies
Good TypeScript has few annotations, because inference does the work. When inference gives a type that is too wide or too narrow, you need to know what it did and how to steer it.

### An annotation can hide information

```typescript
type Color = string | [number, number, number];

const wide: Record<string, Color> = {
  red: [255, 0, 0],
  green: "#00ff00",
};
// wide.green.toUpperCase() does not compile: it may be a tuple.
// wide.gren compiles, although there is no such key.
console.log(Object.keys(wide).length);
```

Output:
```text
2
```

The annotation checks the values, but from then on the compiler knows only what the annotation says. It forgot that there are exactly two keys and that `green` is a string.

`satisfies` checks a value against a type and **keeps the inferred type**:

```typescript
type Color = string | [number, number, number];

const palette = {
  red: [255, 0, 0],
  green: "#00ff00",
} satisfies Record<string, Color>;

console.log(palette.green.toUpperCase(), palette.red[0]);
// palette.gren is now an error.
```

Output:
```text
#00FF00 255
```

You get both: a mistake such as `red: 255` is reported at once, and each property keeps its own type. `satisfies` is ideal for configuration objects, route tables and lists of options.

| Form | Checks the value? | Type afterwards |
|---|---|---|
| `const x: T = v` | yes | `T` (narrowed at first if T is a union) |
| `const x = v satisfies T` | yes | the inferred type of `v` |
| `const x = v as T` | only roughly | `T` |
| `const x = v as const` | no | the most exact type, readonly |

### as is a claim

`v as T` is a **type assertion**. It tells the compiler to treat the value as `T`. It is refused only when the two types have nothing to do with each other, and it adds no check at run time. `as unknown as T` gets past even that refusal. Legitimate uses are few: a DOM element that you know better than the compiler, a test that passes a partial object, or the last line of a function that has just validated something. When you see `as` in a review, ask what proves it.

### as const

`as const` asks for the most exact reading of a literal: strings and numbers keep their literal types, arrays become readonly tuples, and properties become readonly, at every depth. It combines well with `satisfies`:

```typescript
const menu = [
  { path: "/", label: "Home" },
  { path: "/orders", label: "Orders" },
] as const satisfies readonly { path: string; label: string }[];

type Path = (typeof menu)[number]["path"]; // "/" | "/orders"
const start: Path = "/orders";
console.log(start, menu.length);
```

Output:
```text
/orders 2
```

### How type arguments are chosen

For a generic call, the compiler collects candidates for each parameter and picks one that fits. Three facts explain most surprises.

- **Literals are widened** unless something asks for the literal. `T` for `["a", "b"]` is `string`. With the constraint `T extends string`, it becomes `"a" | "b"`.
- **All places vote.** In `f<T>(a: T, b: T)`, the call `f(1, "x")` is an error, because the candidates do not agree.
- **A callback without annotated parameters waits.** The compiler first learns from the other arguments and then types the callback.

You can steer this. A `const` type parameter asks for the most exact type without making callers write `as const`. `NoInfer<T>` says that a place must accept `T` but may not help to choose it.

```typescript
function tabs<const T extends readonly string[]>(
  names: T,
  active: NoInfer<T[number]>,
): string {
  return names.map((n) => (n === active ? `[${n}]` : n)).join(" ");
}

console.log(tabs(["info", "price", "help"], "price"));
// @ts-expect-error "prices" is not one of the names.
tabs(["info", "price"], "prices");
```

Output:
```text
info [price] help
```

### All or nothing

If a function has two type parameters and you write one at the call, you must write both. There is no partial inference. The usual way out is a function that returns a function: the first call takes the explicit type, and the second one infers the rest.

### Exercise

This code compiles, and then the last line prints `undefined`. Change the declaration so that the wrong name is an error, and the values must still be numbers.

```typescript
const limits: Record<string, number> = { free: 3, team: 50 };
console.log(limits.temas);
```

### Solution

```typescript
const limits = { free: 3, team: 50 } satisfies Record<string, number>;
console.log(limits.team);
```

Output:
```text
50
```

`satisfies` checks that every value is a number, while the type keeps the two known keys. So `limits.temas` no longer compiles.

### Key points

- `satisfies` checks a value against a type without widening it to that type.
- `as` is an unchecked claim, and `as const` asks for the exact, readonly type.
- Generic inference widens literals unless a constraint or a `const` type parameter asks for them.
- `NoInfer<T>` keeps an argument from influencing what T becomes.

### Questions

Question: What is the difference between an annotation and satisfies?
Answer: Both check the value. After an annotation, the variable has the annotated type, so details such as exact keys are lost. With satisfies, the variable keeps its inferred type, so you get the check and the precision.

Question: Why is `as` risky, and when is it acceptable?
Answer: It changes what the compiler believes without checking anything, so a wrong claim becomes a hidden bug. It is acceptable when you have proof that the compiler cannot see, for example right after validating data or with a known DOM element.

Question: What does as const do to an object?
Answer: It keeps every literal type exact, makes all properties readonly and turns arrays into readonly tuples, at every level. It affects only types, so the object can still be changed at run time through code that ignores the types.
