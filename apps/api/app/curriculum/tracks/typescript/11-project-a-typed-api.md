---
title: Project: a typed API from server to client
level: advanced
---

## Step 1: a small schema library
In this chapter you build a small web API in three steps: the checks for outside data, the server, and a client for the browser. One description of the API feeds all three, so they cannot drift apart. The example is a task list, and nothing but Node is needed.

The first step is a small schema library. Libraries of this kind look like magic: you call some functions, and a precise type appears. You can build one in about fifty lines, and "how would you build this" is a popular question in senior interviews.

### The core idea

A schema is an object with a method that turns `unknown` into `T` or throws.

```typescript
interface Schema<T> {
  parse(input: unknown, path?: string): T;
}

const text: Schema<string> = {
  parse(input, path = "value") {
    if (typeof input !== "string") throw new Error(`${path}: expected text`);
    return input;
  },
};

type Infer<S> = S extends Schema<infer T> ? T : never;
type Example = Infer<typeof text>; // string

const example: Example = text.parse("ink");
console.log(example);
```

Output:
```text
ink
```

`Infer` reads the `T` out of a schema. It is a conditional type: if S is a schema of something, give me that something.

### Combine schemas

The interesting part is a function that takes an object of schemas and returns a schema for an object.

```typescript
interface Schema<T> {
  parse(input: unknown, path?: string): T;
}
type Infer<S> = S extends Schema<infer T> ? T : never;

function check<T>(name: string, test: (v: unknown) => v is T): Schema<T> {
  return {
    parse(input, path = "value") {
      if (!test(input)) throw new Error(`${path}: expected ${name}`);
      return input;
    },
  };
}

const text = check("text", (v): v is string => typeof v === "string");
const number = check("number", (v): v is number => Number.isFinite(v));

function list<T>(item: Schema<T>): Schema<T[]> {
  return {
    parse(input, path = "value") {
      if (!Array.isArray(input)) throw new Error(`${path}: expected a list`);
      return input.map((value, i) => item.parse(value, `${path}[${i}]`));
    },
  };
}

function object<S extends Record<string, Schema<unknown>>>(
  shape: S,
): Schema<{ [K in keyof S]: Infer<S[K]> }> {
  return {
    parse(input, path = "value") {
      if (typeof input !== "object" || input === null) {
        throw new Error(`${path}: expected an object`);
      }
      const source = input as Record<string, unknown>;
      const entries = Object.entries(shape).map(([key, schema]) => [
        key,
        schema.parse(source[key], `${path}.${key}`),
      ]);
      return Object.fromEntries(entries);
    },
  };
}

const Order = object({
  id: number,
  lines: list(object({ product: text, amount: number })),
});
type Order = Infer<typeof Order>;

const order: Order = Order.parse({
  id: 1,
  lines: [{ product: "ink", amount: 2 }],
  extra: true,
});
console.log(JSON.stringify(order), order.lines[0].amount + 1);

try {
  Order.parse({ id: 1, lines: [{ product: "ink", amount: "2" }] }, "order");
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
{"id":1,"lines":[{"product":"ink","amount":2}]} 3
order.lines[0].amount: expected number
```

### How the type appears

Follow the call `object({ product: text, amount: number })`.

1. The compiler infers `S` as `{ product: Schema<string>; amount: Schema<number> }`. The constraint `Record<string, Schema<unknown>>` only demands that every value is some schema. `S` remembers which one.
2. The result type is a **mapped type**. `[K in keyof S]` goes through the keys, and `Infer<S[K]>` takes the type out of each schema. The result is `{ product: string; amount: number }`.
3. `list` puts `[]` behind it, and the outer `object` does the same work again. Nesting needs no extra code, neither in the values nor in the types.

`order.lines[0].amount + 1` compiles, because `amount` is known to be a number. Nobody wrote an interface.

### Where the compiler has to trust us

`Object.fromEntries` returns `any` here, so the return statement of `object` is not checked. The type says that every key was parsed, and the loop does it, but the compiler cannot see the connection. This is normal in library code: a few trusted lines inside, and exact types outside. Such lines need tests more than any others.

### Add an optional field

`optional(schema)` should accept a missing value:

```typescript
interface Schema<T> {
  parse(input: unknown, path?: string): T;
}

function optional<T>(inner: Schema<T>): Schema<T | undefined> {
  return {
    parse: (input, path) =>
      input === undefined ? undefined : inner.parse(input, path),
  };
}
```

With this version, the property is `string | undefined`, but its key is still required in the type. Real libraries split the keys into two groups, required and optional, with a mapped type that filters keys, as you saw in the chapter on types from types.

### Exercise

Add `oneOf(...values)` to the library: a schema for a union of literal texts. `oneOf("open", "paid")` must have the type `Schema<"open" | "paid">` and reject other values with `expected one of open, paid`.

### Solution

```typescript
interface Schema<T> {
  parse(input: unknown, path?: string): T;
}

function oneOf<T extends string>(...values: T[]): Schema<T> {
  return {
    parse(input, path = "value") {
      const found = values.find((value) => value === input);
      if (found === undefined) {
        throw new Error(`${path}: expected one of ${values.join(", ")}`);
      }
      return found;
    },
  };
}

const status = oneOf("open", "paid"); // Schema<"open" | "paid">
console.log(status.parse("paid"));
try {
  status.parse("lost", "status");
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
paid
status: expected one of open, paid
```

`T extends string` keeps the literals, as you learned in the lesson on inference. Returning `found` and not `input` means that no assertion is needed, since `found` is already a `T`.

### Key points

- A schema is a value with a method from `unknown` to `T`, so the type can be read from it.
- `Infer` takes the type out of a schema with a conditional type and `infer`.
- A mapped type over the shape turns an object of schemas into an object type.
- Library code often has a few lines the compiler cannot verify, and these need tests.

### Questions

Question: How can a validation library produce a static type from run time code?
Answer: Each schema function returns a generic object such as `Schema<string>`, so the compiler already tracks a type for every schema value. An object function maps over its shape and extracts the inner types with a conditional type. `typeof schema` then connects the value back to the type level.

Question: Why does the object function use a type parameter S for the shape and not just `Record<string, Schema<unknown>>`?
Answer: With the plain type, the compiler would forget the exact keys and their schemas, and the result would be a record of unknown. The type parameter remembers the exact shape, and the constraint only guarantees that each value is a schema.

Question: Why is a path passed through parse?
Answer: So that an error can name the exact place, such as `order.lines[0].amount`. Each level adds its part and hands the path to the next one. Without it, the user only learns that something is wrong somewhere.

## Step 2: the contract and the server
In most web projects the server and the browser code repeat the same facts: the address, the method and the shapes of body and reply. When one side changes, nothing tells the other. Here you write the facts once, in a **contract**.

### Describe an endpoint

Put this in a file `contract.ts`, which both sides import. A `Parser<T>` is the `parse` function of a schema from step 1. For the lesson, two small ones are written by hand.

```typescript
export type Parser<T> = (input: unknown) => T;

export interface Endpoint<Path extends string, In, Out> {
  method: "GET" | "POST";
  path: Path;
  input: Parser<In>;
  output: Parser<Out>;
}

export function endpoint<const Path extends string, In, Out>(
  description: Endpoint<Path, In, Out>,
): Endpoint<Path, In, Out> {
  return description;
}

export interface Task {
  id: number;
  title: string;
}
const nothing: Parser<undefined> = () => undefined;
const newTask: Parser<{ title: string }> = (input) => {
  const title = (input as { title?: unknown } | null)?.title;
  if (typeof title !== "string" || title.trim() === "") {
    throw new Error("title is required");
  }
  return { title: title.trim() };
};
const task: Parser<Task> = (input) => {
  const { id, title } = input as Task;
  return { id: Number(id), title: String(title) };
};

export const api = {
  createTask: endpoint({
    method: "POST", path: "/tasks", input: newTask, output: task,
  }),
  getTask: endpoint({
    method: "GET", path: "/tasks/:id", input: nothing, output: task,
  }),
};
```

The function `endpoint` returns its argument unchanged. It exists only for inference: `Path` becomes the literal `"/tasks/:id"`, and `In` and `Out` are read from the two parsers.

### Derive the handler types

From the contract, two types compute what each handler receives and returns:

```typescript
type ParamNames<Path extends string> =
  Path extends `${string}:${infer Name}/${infer Rest}`
    ? Name | ParamNames<Rest>
    : Path extends `${string}:${infer Name}` ? Name : never;

export interface Call<Path extends string, In> {
  params: { [K in ParamNames<Path>]: string };
  body: In;
}

export type Handlers<Api> = {
  [Name in keyof Api]: Api[Name] extends Endpoint<infer P, infer In, infer Out>
    ? (call: Call<P, In>) => Out | Promise<Out>
    : never;
};
```

`Handlers<typeof api>` is an object with one function for each endpoint. `createTask` gets a body with a title, and `getTask` gets `params.id`. Forget a handler, or misspell `params.idd`, and the server does not compile.

### The server core

The core turns a method, a path and a body into a status and a body. It does not know about HTTP, so a test can call it directly.

```typescript
export class NotFound extends Error {}
type AnyApi = Record<string, Endpoint<string, any, any>>;
export type Send = (
  method: string, path: string, body?: unknown,
) => Promise<{ status: number; body: unknown }>;

function match(pattern: string, path: string) {
  const names = pattern.split("/");
  const parts = path.split("/");
  if (names.length !== parts.length) return undefined;
  const params: Record<string, string> = {};
  for (const [i, name] of names.entries()) {
    if (name.startsWith(":")) params[name.slice(1)] = parts[i] ?? "";
    else if (name !== parts[i]) return undefined;
  }
  return params;
}

export function createApp<Api extends AnyApi>(
  api: Api, handlers: Handlers<Api>,
): Send {
  return async (method, path, body) => {
    for (const name in api) {
      const { input, output, ...route } = api[name]!;
      const params = method === route.method && match(route.path, path);
      if (!params) continue;
      let parsed: unknown;
      try {
        parsed = input(body);
      } catch (error) {
        return { status: 400, body: { error: (error as Error).message } };
      }
      try {
        const run = handlers[name] as (call: unknown) => unknown;
        return { status: 200, body: output(await run({ params, body: parsed })) };
      } catch (error) {
        const status = error instanceof NotFound ? 404 : 500;
        return { status, body: { error: status === 404 ? "not found" : "failed" } };
      }
    }
    return { status: 404, body: { error: "no such address" } };
  };
}
```

Three decisions deserve attention.

- **Errors from parsing give 400**, and errors from the handler give 404 or 500. The text of an unknown error is not sent out, because it may reveal inner details. Write it to the log.
- **The reply goes through `output` too.** That parser builds a new object from known fields. If a handler returns a whole database row, a password hash in it never leaves the server.
- **There is one assertion.** The compiler cannot connect the handler `name` with the endpoint `name` inside the loop. The signature of `createApp` guarantees the pair.

### Write the handlers

```typescript
const tasks = new Map<number, Task>();

export const app = createApp(api, {
  createTask: ({ body }) => {
    const created = { id: tasks.size + 1, title: body.title };
    tasks.set(created.id, created);
    return created;
  },
  getTask: ({ params }) => {
    const found = tasks.get(Number(params.id));
    if (!found) throw new NotFound();
    return found;
  },
});
```

There is no annotation in the handlers, and everything is typed. These calls show the behavior:

```text
await app("POST", "/tasks", { title: " Buy ink " })
  { status: 200, body: { id: 1, title: 'Buy ink' } }
await app("POST", "/tasks", { title: 5 })
  { status: 400, body: { error: 'title is required' } }
await app("GET", "/tasks/9")
  { status: 404, body: { error: 'not found' } }
await app("GET", "/nothing")
  { status: 404, body: { error: 'no such address' } }
```

### Exercise

Add an endpoint `finishTask` with `POST /tasks/:id/done` that needs no body and returns the task. Say which files change, and what the compiler reports in between.

### Solution

First add it to the contract:

```typescript
const extended = {
  ...api,
  finishTask: endpoint({
    method: "POST", path: "/tasks/:id/done", input: nothing, output: task,
  }),
};
```

At once, `createApp` reports that the property `finishTask` is missing in the handlers. The contract became a list of work to do. Then write the handler, `finishTask: ({ params }) => { ... }`, which finds the task by `params.id`, as `getTask` does. The core does not change.

### Key points

- A contract describes each endpoint once, and server and client derive their types from it.
- An identity function such as `endpoint` lets the compiler infer exact types from an object.
- Parse the input before the handler and the output after it, so no unknown field gets in or out.
- A core without HTTP objects can be tested with plain function calls.

### Questions

Question: What is the purpose of a function that only returns its argument, such as `endpoint(...)`?
Answer: It gives the compiler a place to infer type parameters. The literal path and the types of the parsers are captured exactly, and the object is checked against the constraint at the same time. With an annotation you would have to write these types by hand.

Question: Why run the reply through a parser as well?
Answer: A return type does not remove fields. If a handler returns a full database row, every field would be sent. The output parser builds a new object with only the known fields, so secrets cannot leak by accident.

Question: Why should the core of a server not depend on request and response objects?
Answer: A function from plain values to plain values is easy to type and to test, and it can run behind different servers. The code that reads the request and writes the response is small and exists once.

Question: Should an API send the message of an unexpected error to the client?
Answer: No. It may contain paths, queries or other inner details. Send a general message with status 500 and write the full error to the log, best with an id that connects the two.

## Step 3: the client, the tests and the real server
The server is typed from the contract. Now the browser gets its side from the same file. The goal is that a call looks like a local function, `client.getTask({ params: { id: "1" } })`, and returns a checked `Task`.

### Derive the client

```typescript
type Client<Api> = {
  [Name in keyof Api]: Api[Name] extends Endpoint<infer P, infer In, infer Out>
    ? (call: Call<P, In>) => Promise<Out>
    : never;
};

export function createClient<Api extends AnyApi>(
  api: Api, send: Send,
): Client<Api> {
  const entries = Object.entries(api).map(([name, { method, path, output }]) => [
    name,
    async (call: Call<string, unknown>) => {
      const params = call.params as Record<string, string>;
      const url = path.replace(/:(\w+)/g, (_all, key: string) =>
        encodeURIComponent(params[key] ?? ""),
      );
      const reply = await send(method, url, call.body);
      if (reply.status !== 200) {
        throw new Error(`${name} failed with status ${reply.status}`);
      }
      return output(reply.body);
    },
  ]);
  return Object.fromEntries(entries);
}
```

`Client` differs from `Handlers` in one point: the result is always a promise. The function builds an object with one method for each endpoint. The path parameters are escaped, and the reply is parsed again on this side. That is not a waste. The server may be older or newer than this client, and then you want a clear error at the border.

### Test everything without a network

The client needs a `Send` function, and the app from step 2 **is** one. Put them together:

```typescript
const client = createClient(api, app);

const created = await client.createTask({ params: {}, body: { title: "Paint" } });
const loaded = await client.getTask({
  params: { id: String(created.id) },
  body: undefined,
});
console.log(loaded.title);

await client
  .getTask({ params: { id: "99" }, body: undefined })
  .catch((error: Error) => console.log(error.message));
```

With an empty list of tasks at the start, this prints:

```text
Paint
getTask failed with status 404
```

This is an excellent test. It covers the address, the parameters, both parsers, the handler and the client, and it takes a few milliseconds. In a test file, wrap it in `test("a created task can be loaded", ...)` and compare with `assert.equal`. Tests for wrong input call `app` directly, because the typed client does not let you send a number as title. That is the point of the client.

### Connect real HTTP

On the server, a thin layer translates between Node and the core:

```typescript
import { createServer } from "node:http";

const limit = 100_000;

createServer(async (request, response) => {
  const reply = (status: number, body: unknown) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };
  try {
    let text = "";
    for await (const part of request.setEncoding("utf8")) {
      text += part;
      if (text.length > limit) return reply(413, { error: "too large" });
    }
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    const body: unknown = text === "" ? undefined : JSON.parse(text);
    const result = await app(request.method ?? "GET", pathname, body);
    reply(result.status, result.body);
  } catch {
    reply(400, { error: "the body is not valid JSON" });
  }
}).listen(8080);
```

The layer limits the size of the body, because a stranger could send gigabytes. It answers 400 for broken JSON. The rest was decided in the core.

In the browser, `Send` is a small function around `fetch`:

```typescript
export const send: Send = async (method, path, body) => {
  const response = await fetch(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });
  return { status: response.status, body: await response.json() };
};

export const browserClient = createClient(api, send);
```

### Look back

| Fact | Written once in | Checked by |
|---|---|---|
| Address and method | contract | the compiler, on both sides |
| Shape of input and output | parsers in the contract | the compiler and at run time |
| Which handlers must exist | `Handlers<Api>` | the compiler |
| Business rules | handlers | behavior tests |

Change `title` to `name` in the contract, and the compiler lists every place on the server and in the browser that must change. That is the practical value of all the type work in this course.

### Next steps

- Move the parsers to the schema library from step 1, so `Task` is inferred.
- Give errors a type as well: let an endpoint list its possible problems, and let the client return a result instead of throwing.
- Add a header with a session, and pass a typed `user` to handlers that need one.
- Add a type test: `getTask({ params: {} })` must not compile.

Ready-made libraries do the same with many more features. After this chapter you can read their types and judge whether you need them.

### Exercise

`client.getTask({ params: { id: "1" }, body: undefined })` is awkward, because there is no body. Change the type `Call` so that `body` may be left out when `In` is `undefined`, and stays required otherwise.

### Solution

```typescript
type Params = { params: { id: string } };
type CallWith<In> = undefined extends In
  ? Params & { body?: In }
  : Params & { body: In };

const read: CallWith<undefined> = { params: { id: "1" } };
const write: CallWith<{ title: string }> = {
  params: { id: "1" },
  body: { title: "Paint" },
};
console.log(read.params.id, write.body.title);
```

Output:
```text
1 Paint
```

`undefined extends In` asks whether `undefined` is allowed as a body. Because the tested type is the fixed `undefined` and not the parameter, the condition does not distribute, which is what you want here. An `interface` cannot hold a condition, so `Call` becomes a type alias.

### Key points

- The client type maps over the same contract, so a call to it is checked like a local function.
- If the server core has the same signature as the transport, the client can be tested against it directly.
- Parse replies in the client as well, because the two sides may have different versions.
- The HTTP layer handles size limits and broken JSON and stays free of business rules.

### Questions

Question: What is the benefit of deriving the client and the server from one contract?
Answer: Addresses, inputs and outputs are written once. A change in the contract makes every place that no longer fits fail to compile, on both sides. Without it, the two sides drift apart and the error shows up only at run time.

Question: The client and the server share types. Why validate the reply at run time anyway?
Answer: They are deployed at different moments, and a browser tab may be open for days. So the client may talk to another version of the server. A check at the border gives a clear error instead of a strange failure later.

Question: How do you test an HTTP client without a network?
Answer: Let it receive the function that sends requests. In the test, pass a fake, or better the core of the server itself, which has the same signature. The test then covers both sides and is still fast and repeatable.
