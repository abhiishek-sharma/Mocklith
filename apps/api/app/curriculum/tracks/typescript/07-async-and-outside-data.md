---
title: Async code and data from outside
level: intermediate
---

## Typing promises and async functions
A promise is a value that arrives later, and its type says what will arrive: `Promise<User>`. An `async` function always returns a promise, so its return type is always `Promise<...>`, and `await` takes the value out again.

```typescript
interface User {
  id: number;
  name: string;
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

async function loadUser(id: number): Promise<User> {
  await wait(5);
  return { id, name: `user${id}` };
}

const user = await loadUser(3); // User
console.log(user.name);
```

Output:
```text
user3
```

`new Promise<void>` needs the type argument, because the compiler cannot see from `setTimeout` what the promise will hold. `void` means "nothing useful, only the moment". Inside `loadUser` you return a plain `User`. The function wraps it in a promise by itself.

The type `Promise<User>` tells you nothing about failure. A promise can always be rejected, and the types do not say with what. The next lesson deals with that.

### Several at once

`await` in a loop waits for one result before it starts the next. When the calls do not depend on each other, start them together:

```typescript
const later = <T>(value: T) =>
  new Promise<T>((done) => setTimeout(() => done(value), 5));

const [name, stock] = await Promise.all([later("ink"), later(4)]);
console.log(name.toUpperCase(), stock + 1);

const settled = await Promise.allSettled([
  later("fine"),
  Promise.reject(new Error("no paper")),
]);
for (const result of settled) {
  if (result.status === "fulfilled") console.log(result.value);
  else console.log(result.reason instanceof Error, result.reason.message);
}
```

Output:
```text
INK 5
fine
true no paper
```

`Promise.all` keeps the type of each position: `name` is a string and `stock` a number. It is rejected as soon as one of them fails. `Promise.allSettled` waits for all and gives you a discriminated union with `status`. `reason` has the type `any`, so check it.

| Method | Finishes when | Result |
|---|---|---|
| `Promise.all` | all succeed, or the first one fails | a tuple or list of values |
| `Promise.allSettled` | all are finished | a list of `fulfilled` or `rejected` |
| `Promise.race` | the first is finished, well or badly | that one value |
| `Promise.any` | the first succeeds, or all fail | that one value |

### The forgotten await

This is the most frequent bug with promises, and types find only half of it.

```typescript
async function isAllowed(name: string): Promise<boolean> {
  return name === "admin";
}

async function remove(name: string): Promise<string> {
  // if (isAllowed(name)) ... is an error: the promise is always truthy.
  if (await isAllowed(name)) return "removed";
  return "refused";
}

console.log(await remove("guest"));
```

Output:
```text
refused
```

TypeScript reports a promise used directly as a condition. It says nothing when you call an async function and ignore the result. Then the code goes on too early, and an error inside is reported nowhere near the cause. The lint rule for floating promises, which uses type information, finds these places. Turn it on.

Another silent mistake is `items.forEach(async (item) => ...)`. `forEach` expects a callback that returns `void`, a promise is accepted there, and nobody waits for it. Use `for...of` with `await`, or `await Promise.all(items.map(...))`.

### Awaited

`Awaited<T>` gives the type that you get from awaiting `T`, also when promises are nested. Together with `ReturnType` you can name the result of an async function that belongs to someone else:

```typescript
async function getReport() {
  return { title: "Sales", rows: [3, 4] };
}

type Report = Awaited<ReturnType<typeof getReport>>;

const empty: Report = { title: "None", rows: [] };
console.log(empty.rows.length, (await getReport()).rows.length);
```

Output:
```text
0 2
```

### Cancel work

Long calls should be stoppable. JavaScript has a standard type for that, `AbortSignal`. Accept it as an optional setting and hand it on: `function load(url: string, options: { signal?: AbortSignal } = {})`. `AbortSignal.timeout(2000)` creates a signal that stops the call after two seconds.

### Exercise

Write `mapInOrder(items, work)`, where `work` is async. It runs one item after the other and returns the results in order. The types must work for any item and any result. With items 1, 2, 3 and work that doubles, the result is `[2, 4, 6]`.

### Solution

```typescript
async function mapInOrder<Item, Result>(
  items: readonly Item[],
  work: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results: Result[] = [];
  for (const item of items) results.push(await work(item));
  return results;
}

console.log(await mapInOrder([1, 2, 3], async (n) => n * 2));
```

Output:
```text
[ 2, 4, 6 ]
```

`Result` is taken out of the promise that the callback returns. For work that may run at the same time, `Promise.all(items.map(work))` is faster.

### Key points

- An async function returns `Promise<T>`, and `await` gives you the `T`.
- `Promise.all` keeps the type of each entry, and `allSettled` gives a union to check.
- A promise type does not say how the promise can fail.
- Ignored promises are not type errors, so use a lint rule that finds them.

### Questions

Question: Why does `items.forEach(async (item) => { await save(item); })` finish before the items are saved?
Answer: forEach ignores what the callback returns, and here that is a promise. So nobody waits. TypeScript accepts it because a callback typed to return void may return anything. Use for...of with await, or Promise.all with map.

Question: What is the type of the result of `Promise.all([getUser(), getOrders()])`?
Answer: A promise of a tuple with the result of each call at its position, for example `Promise<[User, Order[]]>`. After await you can destructure it, and each part keeps its own type.

Question: What does Awaited do?
Answer: It gives the type that await would produce, and it also unwraps nested promises. Combined with ReturnType it names the result of an async function without writing the type again.

## Typing errors
In TypeScript, a function signature does not say what it can throw. And in JavaScript, `throw` accepts any value, not only errors. Both facts shape how you handle failure.

### The caught value is unknown

```typescript
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    // error is unknown, so check before you use it
    const reason = error instanceof Error ? error.name : String(error);
    return `failed: ${reason}`;
  }
}

console.log(parse("[1, 2]"), parse("{oops"));
```

Output:
```text
[ 1, 2 ] failed: SyntaxError
```

You cannot write `catch (error: ApiError)`, because nothing guarantees that only such errors arrive. Even a typing mistake inside the `try` block lands in the same `catch`.

### Your own error classes

When callers should react differently to different failures, give each failure a class with useful fields.

```typescript
class NotFound extends Error {
  override name = "NotFound";
  readonly id: number;
  constructor(id: number, options?: ErrorOptions) {
    super(`Order ${id} was not found`, options);
    this.id = id;
  }
}

function loadOrder(id: number): string {
  if (id > 100) throw new NotFound(id);
  return `order ${id}`;
}

try {
  loadOrder(404);
} catch (error) {
  if (error instanceof NotFound) console.log(error.id, error.message);
  else throw error; // not ours, so pass it on
}
```

Output:
```text
404 Order 404 was not found
```

`else throw error` is important. A `catch` that swallows everything hides real bugs. When you wrap a low level error in a better one, keep the first as its cause: `new NotFound(id, { cause: error })`. Then logs show both.

### Failure as a value

For failures that are normal, such as wrong input or a missing record, throwing has a weakness: the caller can forget them, and the compiler does not help. A **result type** puts the failure into the return type.

```typescript
type Result<Value, Problem> =
  | { ok: true; value: Value }
  | { ok: false; problem: Problem };

type AgeProblem = "not a number" | "too young";

function readAge(text: string): Result<number, AgeProblem> {
  const age = Number(text);
  if (!Number.isInteger(age)) return { ok: false, problem: "not a number" };
  if (age < 18) return { ok: false, problem: "too young" };
  return { ok: true, value: age };
}

for (const text of ["30", "x", "12"]) {
  const result = readAge(text);
  console.log(result.ok ? result.value + 1 : result.problem);
}
```

Output:
```text
31
not a number
too young
```

The caller cannot reach `value` without checking `ok`, and the possible problems are listed in the type. The price is more code at each step, since every caller must pass the problem on.

| Situation | Good choice |
|---|---|
| A bug, a broken assumption | throw |
| The network or the disk fails | throw, and catch near the top |
| Wrong user input, a rule that says no | result type |
| Simply no value | `T \| undefined` |

Use both, with a clear border: results for what callers should decide about, exceptions for what they cannot repair.

### Turn one into the other

```typescript
type Result<T> = { ok: true; value: T } | { ok: false; error: Error };

async function attempt<T>(work: () => Promise<T> | T): Promise<Result<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    return { ok: false, error };
  }
}

const good = await attempt(() => 5);
const bad = await attempt(async () => {
  throw "plain text";
});
console.log(good.ok, bad.ok ? "" : bad.error.message);
```

Output:
```text
true plain text
```

The helper also repairs values that are not errors, so the code after it can rely on `error.message`.

### return await in try

Inside a `try` block, `return load()` and `return await load()` are different. Without `await`, the promise leaves the block before it fails, and the `catch` next to it never runs. If you want to handle the error here, write `return await`.

### Exercise

`function withTimeout<T>(work: Promise<T>, ms: number): Promise<T>` should reject with a `TimeoutError` that has a field `ms`. Write the class and the function, and show the case where the time runs out.

### Solution

```typescript
class TimeoutError extends Error {
  override name = "TimeoutError";
  readonly ms: number;
  constructor(ms: number) {
    super(`No answer after ${ms} ms`);
    this.ms = ms;
  }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

try {
  await withTimeout(new Promise<string>(() => {}), 10);
} catch (error) {
  if (error instanceof TimeoutError) console.log(error.name, error.ms);
}
```

Output:
```text
TimeoutError 10
```

`Promise<never>` says that this promise never delivers a value, so the type of the race is just `T`. `ReturnType<typeof setTimeout>` works in browsers and in Node, where timers have different types. Note that the work itself is not stopped. For that it must accept an `AbortSignal`.

### Key points

- A caught value is `unknown`, because JavaScript can throw anything.
- Error classes with fields let callers react with `instanceof`, and unknown errors must be thrown again.
- A result type puts expected failures into the signature, so callers cannot forget them.
- Use `return await` inside `try` when the `catch` should handle the failure.

### Questions

Question: Why can you not annotate the error in a catch clause with your own class?
Answer: Any code in the try block can throw anything, so the annotation would be an unproven claim. Only unknown and any are allowed. Check with instanceof and throw the error again if you do not know it.

Question: When would you return a result object instead of throwing?
Answer: When the failure is expected and the caller should decide, such as invalid input. The type then lists the failures, and the compiler forces a check. Exceptions fit unexpected problems that are handled in one place near the top.

Question: What is the difference between `return load()` and `return await load()` inside a try block?
Answer: Without await, the promise is returned at once and a later rejection does not reach the catch block of this function. With await, the function waits inside the try block, so the catch block handles the rejection.

## Validate data at run time
Types describe what you **expect**. A server, a form, a file or a message queue delivers what it wants. If you write `(await response.json()) as User`, the compiler believes you, and the first wrong field causes a confusing error somewhere else. The rule is: check data once, where it enters, and turn it into a value whose type is proven.

### Parse, do not only check

A good border function takes `unknown` and returns the typed value, or fails with a message that names the field.

```typescript
interface Product {
  id: number;
  name: string;
  tags: string[];
}

function parseProduct(input: unknown): Product {
  if (typeof input !== "object" || input === null) {
    throw new Error("product: expected an object");
  }
  const { id, name, tags } = input as Record<string, unknown>;
  if (typeof id !== "number") throw new Error("id: expected a number");
  if (typeof name !== "string") throw new Error("name: expected text");
  if (!Array.isArray(tags) || !tags.every((t) => typeof t === "string")) {
    throw new Error("tags: expected a list of texts");
  }
  return { id, name, tags };
}

console.log(parseProduct(JSON.parse('{"id":1,"name":"Ink","tags":[],"x":9}')));
try {
  parseProduct({ id: "1", name: "Ink", tags: [] });
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
{ id: 1, name: 'Ink', tags: [] }
id: expected a number
```

Look at two details. The one assertion, `as Record<string, unknown>`, is safe, because we have just checked that it is an object, and every value stays `unknown`. And the function builds a **new** object from the checked fields. The extra field `x` does not travel on. That also protects you when somebody sends `"isAdmin": true` in a form.

### Do not write it all by hand

For five types this is fine. For fifty it becomes a source of bugs, because the interface and the check can drift apart: you add a field to the type and forget the check. The better way is to describe the data **once**, as a value, and derive the type from it. That value is called a **schema**.

Many libraries do this. With a typical one, code looks like this:

```typescript
import { z } from "zod";

const Product = z.object({
  id: z.number().int(),
  name: z.string().min(1),
  tags: z.array(z.string()).default([]),
});
type Product = z.infer<typeof Product>;

const result = Product.safeParse(JSON.parse('{"id": 1, "name": ""}'));
if (!result.success) {
  console.log(result.error.issues.map((issue) => issue.path.join(".")));
}
```

This prints a list with the path `name`, because the text is too short. `safeParse` returns a discriminated union and does not throw. `z.infer` reads the type out of the schema, so the check and the type cannot differ. The project near the end of this course builds a small library of this kind, and then nothing about it is magic.

### Input type and output type

A schema can change data on the way: a default fills a missing field, a date text becomes a `Date`. So there are two types, the one that comes in and the one that goes out. In the example, `tags` may be missing on the way in, and it is always a list on the way out. Libraries let you read both types. Use the output type inside the program and the input type for what clients send.

### Where to check

| Border | What to check |
|---|---|
| HTTP request to your server | body, query, path and headers, always |
| Reply of another service | the fields that you use |
| Environment variables | all of them, once at the start |
| Stored JSON, local storage | yes, because old versions wrote it |
| A call inside your own code | no, the types already prove it |

Checking everything everywhere is slow and hard to read. Check at the border, and trust the types behind it.

### Generated types

If a service publishes a machine readable description, such as an OpenAPI document or a GraphQL schema, tools can generate TypeScript types from it. That removes typing mistakes. It does not check the data at run time unless the tool also generates checks. Within one company, with tests on both sides, generated types may be enough. For data from strangers, they are not.

### Exercise

Write `readConfig(env)`, where `env` has the type `Record<string, string | undefined>`. It returns `{ port: number; debug: boolean }`. `PORT` must be a whole number between 1 and 65535 and is 8080 when it is missing. `DEBUG` is true only for the text `"true"`. A wrong port throws an error that names the variable.

### Solution

```typescript
interface Config {
  port: number;
  debug: boolean;
}

function readConfig(env: Record<string, string | undefined>): Config {
  const port = Number(env.PORT ?? "8080");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT: "${env.PORT}" is not a valid port`);
  }
  return { port, debug: env.DEBUG === "true" };
}

console.log(readConfig({}), readConfig({ PORT: "3000", DEBUG: "true" }));
try {
  readConfig({ PORT: "80a" });
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
{ port: 8080, debug: false } { port: 3000, debug: true }
PORT: "80a" is not a valid port
```

Call it once at the start with `process.env`, and pass the result on. The function takes the environment as a parameter, so tests need no real variables.

### Key points

- Types do not check outside data, so parse it from `unknown` at the border.
- Build a new object from the checked fields, so unknown fields do not travel on.
- A schema describes the data once, and the type is derived from it.
- Generated types remove typing mistakes but do not prove what arrives.

### Questions

Question: What is wrong with `const user = (await res.json()) as User`?
Answer: It claims a type without checking anything. If the reply differs, the program goes on with wrong values and fails somewhere else. Treat the reply as unknown and parse it with a function or a schema that reports the wrong field.

Question: Why derive a type from a schema and not write both?
Answer: Two descriptions of the same data drift apart. If a field is added to the interface but not to the check, the type claims something that nobody verified. With one schema and an inferred type, there is a single source.

Question: Should every function validate its arguments at run time?
Answer: No. Validate where data enters the program, such as requests, files and environment variables. Inside, the types already guarantee the shape, so more checks only add noise. Real rules, such as "the amount must be positive", still belong in the code that owns them.

## Iterators, generators and streams of events
Some data does not come as one finished list. You read a large file line by line, fetch page after page, or wait for events. JavaScript has a common protocol for "one value after another", and TypeScript has types for it.

### Three names

| Type | Meaning |
|---|---|
| `Iterable<T>` | works in `for...of` and with spread: arrays, sets, maps, strings |
| `Iterator<T>` | the object with `next()` that delivers the values |
| `Generator<Yield, Return, Next>` | what a `function*` returns, and it is both of the above |

As a parameter type, `Iterable<T>` is friendlier than an array. The caller may pass a `Set`, a `Map` or a generator.

```typescript
function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

function* evens(limit: number): Generator<number, void, undefined> {
  for (let n = 2; n <= limit; n += 2) yield n;
}

console.log(sum([1, 2]), sum(new Set([5, 5])), sum(evens(6)));
```

Output:
```text
3 5 12
```

`function*` with `yield` creates a generator. It is **lazy**: each value is computed only when the loop asks for the next one, so a generator can describe an endless series. The three type arguments are the type of the yielded values, the type of a final `return`, and the type of what `next(value)` may send in. Usually you leave the annotation out, or write only `Iterable<number>` as the return type, which hides details that callers do not need.

### Async generators

When each value needs a wait, use `async function*` and `for await`. A typical use is an API with pages. The caller sees one simple stream and knows nothing about pages.

```typescript
interface Page {
  items: string[];
  next?: number;
}

async function fetchPage(page: number): Promise<Page> {
  const all = [["pen", "ink"], ["cup"]];
  const next = page + 1 < all.length ? page + 1 : undefined;
  return { items: all[page] ?? [], ...(next !== undefined && { next }) };
}

async function* allItems(): AsyncGenerator<string> {
  let page: number | undefined = 0;
  while (page !== undefined) {
    const result: Page = await fetchPage(page);
    yield* result.items;
    page = result.next;
  }
}

for await (const item of allItems()) {
  console.log(item);
  if (item === "ink") break; // the second page is never fetched
}
```

Output:
```text
pen
ink
```

`yield*` hands out every value of another iterable. The annotation on `result` is needed here. Without it, the compiler sees that `page` depends on `result` and `result` depends on `page`, and reports that the type refers to itself.

When the loop ends early, through `break` or an error, the generator is closed, and a `finally` block inside it runs. That is the place to close a file or a connection.

### Typed events

Node programs and browsers use event emitters. The weak point is that the event name is text and the data can be anything. Describe all events in one interface, and derive the rest with `keyof`:

```typescript
interface ShopEvents {
  sold: { product: string; amount: number };
  closed: undefined;
}

type Listener<Data> = (data: Data) => void;

class Emitter<Events extends object> {
  #listeners = new Map<keyof Events, Set<Listener<any>>>();

  on<Name extends keyof Events>(
    name: Name,
    listener: Listener<Events[Name]>,
  ): () => void {
    const set = this.#listeners.get(name) ?? new Set();
    this.#listeners.set(name, set.add(listener));
    return () => set.delete(listener);
  }

  emit<Name extends keyof Events>(name: Name, data: Events[Name]): void {
    for (const listener of this.#listeners.get(name) ?? []) listener(data);
  }
}

const shop = new Emitter<ShopEvents>();
const stop = shop.on("sold", ({ product, amount }) => {
  console.log(`${amount} x ${product}`);
});
shop.emit("sold", { product: "ink", amount: 2 });
stop();
shop.emit("sold", { product: "cup", amount: 1 });
// shop.emit("sold", { product: "cup" }) does not compile.
```

Output:
```text
2 x ink
```

`Name extends keyof Events` allows only known names, and `Events[Name]` ties the data to that name. The `any` inside is a small, honest one: a map cannot say that each key has its own listener type, and the public methods make sure that the pairs are right. `on` returns a function that removes the listener, which is easier than keeping the function around for later.

### Exercise

Write a generator `chunks(items, size)` that takes any iterable and yields arrays of at most `size` items. For `[1, 2, 3, 4, 5]` and size 2, it yields `[1, 2]`, `[3, 4]` and `[5]`.

### Solution

```typescript
function* chunks<T>(items: Iterable<T>, size: number): Generator<T[]> {
  let chunk: T[] = [];
  for (const item of items) {
    chunk.push(item);
    if (chunk.length === size) {
      yield chunk;
      chunk = [];
    }
  }
  if (chunk.length > 0) yield chunk;
}

console.log([...chunks([1, 2, 3, 4, 5], 2)]);
```

Output:
```text
[ [ 1, 2 ], [ 3, 4 ], [ 5 ] ]
```

A new array is made after each `yield`. If the code emptied the old one with `chunk.length = 0`, it would change a list that the caller already holds.

### Key points

- `Iterable<T>` as a parameter accepts arrays, sets, maps and generators.
- A generator computes values on demand, and `async function*` with `for await` adds waiting.
- Leaving a loop early closes the generator, so clean up in `finally`.
- An interface that maps event names to data makes `on` and `emit` type safe.

### Questions

Question: Why might a function accept `Iterable<T>` instead of `T[]`?
Answer: If it only loops over the values once, it does not need an array. An iterable accepts sets, map values and lazy generators as well, and it documents that the function neither indexes nor changes the data.

Question: What are the three type arguments of Generator?
Answer: The type of the values that it yields, the type of the value that it returns at the end, and the type that callers can send in with next. Most generators use only the first, and the others are void and undefined or unknown.

Question: How do you make an event emitter type safe?
Answer: Describe all events in one interface from name to data. Make on and emit generic with `Name extends keyof Events`, and type the data as `Events[Name]`. Unknown names and wrong data then fail to compile.
