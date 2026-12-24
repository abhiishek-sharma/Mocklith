---
title: Types from types
level: advanced
---

## Mapped types and key remapping
You have a type for a form with ten fields. You also need a type for its error messages, with the same ten names and text values, and one that says which fields were touched, with booleans. Writing them by hand means changing three types for each new field. A **mapped type** builds an object type by going through a set of keys.

```typescript
interface SignUp {
  email: string;
  age: number;
}

type Errors<T> = { [K in keyof T]?: string };
type Touched<T> = { [K in keyof T]: boolean };

const errors: Errors<SignUp> = { age: "must be 18 or more" };
const touched: Touched<SignUp> = { email: true, age: false };
console.log(errors.email ?? "ok", errors.age, touched.email);
```

Output:
```text
ok must be 18 or more true
```

Read `[K in keyof T]` as a loop: for each key `K` of `T`, make a property with this name. What follows the colon is the type of the property, and it may use `K`. Most often it uses `T[K]`, the original type.

You already know several mapped types. This is how the built-in ones are defined, in essence:

```typescript
type MyPartial<T> = { [K in keyof T]?: T[K] };
type MyReadonly<T> = { readonly [K in keyof T]: T[K] };
type MyPick<T, Keys extends keyof T> = { [K in Keys]: T[K] };
type MyRecord<Keys extends PropertyKey, V> = { [K in Keys]: V };
```

`PropertyKey` is `string | number | symbol`, everything that can be a property name.

### Add and remove modifiers

`?` and `readonly` can be added, and with a minus sign they can be taken away.

| Syntax | Effect |
|---|---|
| `[K in keyof T]?:` | make optional |
| `[K in keyof T]-?:` | make required, and remove the undefined that `?` added |
| `readonly [K in keyof T]:` | make readonly |
| `-readonly [K in keyof T]:` | make writable |

Without a sign, a mapped type over `keyof T` **keeps** the modifiers of the original. That is why `Touched` of a type with optional fields has optional fields too. Such a mapped type is called homomorphic. The same kind also handles arrays and tuples sensibly: `MyPartial<string[]>` maps the items, not the array methods.

### Rename and filter keys with as

After `as`, you can compute a new name. If the name is `never`, the property is dropped.

```typescript
type Getters<T> = {
  [K in keyof T & string as `get${Capitalize<K>}`]: () => T[K];
};
type OnlyText<T> = {
  [K in keyof T as T[K] extends string ? K : never]: T[K];
};

interface Book {
  title: string;
  isbn: string;
  pages: number;
}

const getters: Getters<Book> = {
  getTitle: () => "Maps",
  getIsbn: () => "111",
  getPages: () => 210,
};
const texts: OnlyText<Book> = { title: "Maps", isbn: "111" };
console.log(getters.getTitle(), getters.getPages(), Object.keys(texts));
```

Output:
```text
Maps 210 [ 'title', 'isbn' ]
```

In `Getters`, the new name is a template literal type, which the lesson after the next one explains. `keyof T & string` keeps only the text keys, because `Capitalize` works on strings. In `OnlyText`, the condition `T[K] extends string ? K : never` decides for each key whether it stays.

### From a union to an object

The keys need not come from `keyof`. Any union of names works, and so does a union of objects:

```typescript
type Event =
  | { type: "sold"; amount: number }
  | { type: "closed"; at: string };

type Handlers = {
  [E in Event as E["type"]]: (event: E) => string;
};

const handlers: Handlers = {
  sold: (event) => `sold ${event.amount}`,
  closed: (event) => `closed at ${event.at}`,
};
console.log(handlers.sold({ type: "sold", amount: 3 }));
```

Output:
```text
sold 3
```

The loop variable `E` is a whole member of the union, and `as E["type"]` takes its discriminant as the name. Each handler receives exactly its own event. When someone adds an event, this object fails to compile until it has a handler for it.

### When not to use them

A mapped type is worth it when one type must follow another. If the second type has its own reasons to change, link nothing and write it out. An interface with five lines is easier to read than a clever type that produces it. In an editor, hover over the finished type to see what it became.

### Exercise

Write `Nullable<T>`, which allows `null` for every property, and `KeysOfType<T, V>`, the union of the keys whose values fit `V`. For `Book` above, `KeysOfType<Book, number>` is `"pages"`.

### Solution

```typescript
interface Book {
  title: string;
  isbn: string;
  pages: number;
}

type Nullable<T> = { [K in keyof T]: T[K] | null };
type KeysOfType<T, V> = {
  [K in keyof T]-?: T[K] extends V ? K : never;
}[keyof T];

const draft: Nullable<Book> = { title: "Maps", isbn: null, pages: null };
const numeric: KeysOfType<Book, number> = "pages";
console.log(draft.isbn, numeric);
```

Output:
```text
null pages
```

The second type first builds an object whose values are key names or `never`. Then it reads all the values with `[keyof T]`. The result is a union in which `never` disappears. `-?` is needed so that an optional key does not add `undefined` to the union.

### Key points

- `{ [K in Keys]: ... }` makes one property for each member of a union of keys.
- Mapping over `keyof T` keeps `?` and `readonly`, and `-?` and `-readonly` remove them.
- `as` renames a key, and renaming to `never` drops it.
- Reading a mapped type with `[keyof T]` turns its values into a union.

### Questions

Question: How is Partial implemented?
Answer: As a mapped type, `{ [K in keyof T]?: T[K] }`. It goes through all keys of T, keeps the type of each property and adds the question mark. It changes only the first level.

Question: How do you remove properties by the type of their value?
Answer: Use a mapped type with key remapping: `{ [K in keyof T as T[K] extends Function ? never : K]: T[K] }`. A key that is remapped to never is left out, so this example drops all methods.

Question: What is the main benefit of deriving a type with a mapped type?
Answer: The derived type follows its source. When a field is added, removed or changed, the derived type changes too, and code that no longer fits stops compiling. The cost is that it is harder to read than a plain interface.

## Conditional types and infer
A conditional type chooses between two types with a test: `T extends Shape ? A : B`. If `T` is assignable to `Shape`, the result is `A`, and otherwise `B`. It is the `if` of the type language.

```typescript
type IdOf<T> = T extends { id: infer Id } ? Id : never;

interface User {
  id: number;
  name: string;
}
interface Country {
  id: string;
}

const userId: IdOf<User> = 7; // number
const countryId: IdOf<Country> = "NO"; // string
console.log(userId, countryId);
```

Output:
```text
7 NO
```

`infer Id` declares a new type variable inside the pattern. It means "whatever stands here, call it Id". The name can be used only in the true branch. With `infer` you take types apart, much as destructuring takes values apart.

### Useful patterns

```typescript
type ItemOf<T> = T extends readonly (infer Item)[] ? Item : never;
type ResultOf<F> = F extends (...args: any[]) => infer R ? R : never;
type FirstArg<F> = F extends (first: infer A, ...rest: any[]) => any ? A : never;
type Unwrap<T> = T extends Promise<infer Inner> ? Unwrap<Inner> : T;

type A = ItemOf<string[]>; // string
type B = ResultOf<() => { ok: boolean }>; // { ok: boolean }
type C = FirstArg<(id: number, name: string) => void>; // number
type D = Unwrap<Promise<Promise<Date>>>; // Date

const checks: [A, B, C] = ["ink", { ok: true }, 3];
const day: D = new Date(0);
console.log(checks.length, day.getTime());
```

Output:
```text
3 0
```

`ResultOf` is what the built-in `ReturnType` does, and `Unwrap` is a simple form of `Awaited`. It calls itself until no promise is left. The use of `any` in the patterns is correct: it means "accept every parameter list". With `unknown` in that place, most functions would not match.

An `infer` can have a constraint, as in `T extends [infer Head extends string, ...unknown[]]`. The pattern then matches only when the part fits too.

### Distribution over unions

This is the behavior that surprises everyone once.

```typescript
type ToArray<T> = T extends unknown ? T[] : never;
type E = ToArray<string | number>; // string[] | number[]

type ToOneArray<T> = [T] extends [unknown] ? T[] : never;
type F = ToOneArray<string | number>; // (string | number)[]

const e: E = [1, 2];
const f: F = [1, "two"];
console.log(e.length, f.length);
```

Output:
```text
2 2
```

If the tested type is a plain type parameter, and you pass a union, the test runs for **each member separately**, and the results are joined. This is a **distributive** conditional type. The mixed list `[1, "two"]` would be refused by `E`.

Distribution is what makes `Exclude` work in one line:

```typescript
type MyExclude<T, Drop> = T extends Drop ? never : T;
type Open = MyExclude<"new" | "open" | "closed", "closed">; // "new" | "open"

const state: Open = "open";
console.log(state);
```

Output:
```text
open
```

Each word is tested alone. `"closed"` becomes `never`, and `never` disappears in the union.

To stop distribution, wrap both sides in square brackets, as in `ToOneArray`. The parameter is then no longer plain, and the union is tested as a whole.

### The never case

`never` is a union with zero members. A distributive type over it does zero tests, so the result is `never`, whatever the branches say:

```typescript
type IsNever<T> = [T] extends [never] ? true : false;
type Wrong<T> = T extends never ? true : false;

const right: IsNever<never> = true;
type W = Wrong<never>; // never, not true
console.log(right);
```

Output:
```text
true
```

### Make a utility work for each member

Earlier you read that `Omit` flattens a union of objects. A distributive helper repairs it:

```typescript
type DistributiveOmit<T, K extends PropertyKey> =
  T extends unknown ? Omit<T, K> : never;

type Shape =
  | { id: number; kind: "circle"; radius: number }
  | { id: number; kind: "square"; side: number };

type NewShape = DistributiveOmit<Shape, "id">;

const circle: NewShape = { kind: "circle", radius: 2 };
console.log(circle.kind);
```

Output:
```text
circle
```

`T extends unknown` is always true. It is there only to start the distribution.

### Conditional types in functions

Inside a generic function, `T` is not known, so the compiler cannot decide the condition. A return type such as `T extends string ? number : boolean` is then hard to satisfy: your `return` statements do not fit without an assertion. Overloads or a lookup type `Map[K]` are often easier to write and to read. Keep conditional types for type helpers.

### Exercise

Write `PropsOf<T>`: if `T` is a function whose first parameter is an object, the result is that object type, otherwise `never`. Then write `LastOf<T>`, the type of the last position of a tuple. `LastOf<[1, 2, 3]>` is `3`.

### Solution

```typescript
type PropsOf<T> = T extends (props: infer P extends object) => unknown
  ? P
  : never;
type LastOf<T extends readonly unknown[]> =
  T extends readonly [...unknown[], infer Last] ? Last : never;

const Card = (props: { title: string }) => props.title;
const props: PropsOf<typeof Card> = { title: "Stock" };
const last: LastOf<[1, 2, 3]> = 3;
console.log(Card(props), last);
```

Output:
```text
Stock 3
```

A spread inside a tuple pattern may stand at the beginning, so `infer Last` picks the end. For an empty tuple the pattern does not match, and the result is `never`.

### Key points

- `T extends X ? A : B` tests assignability, and `infer` names a part of the matched type.
- A plain type parameter distributes over a union, one member at a time.
- `[T] extends [X]` tests the union as a whole, and it is the correct way to test for `never`.
- `Exclude`, `Extract`, `ReturnType` and `Awaited` are all conditional types.

### Questions

Question: What does it mean that a conditional type distributes over a union?
Answer: When the tested type is a plain type parameter and you pass a union, the condition is applied to each member and the results form a new union. Wrap both sides of extends in square brackets to test the whole union at once.

Question: Implement ReturnType.
Answer: `type MyReturnType<F extends (...args: any[]) => any> = F extends (...args: any[]) => infer R ? R : never`. The pattern matches any function, and infer R captures the result type. The constraint rejects types that are not functions.

Question: Why does `T extends never ? true : false` not give true for never?
Answer: never is an empty union, so a distributive conditional type has nothing to test and returns never. Compare `[T] extends [never]`, which is not distributive, and it gives true.

## Template literal types and recursion
Strings with a structure are everywhere: routes such as `/users/:id`, event names such as `order:created`, CSS sizes such as `12px`. To a plain `string` type they all look alike. **Template literal types** describe such patterns, with the same syntax as template strings.

```typescript
type Size = `${number}px` | `${number}%`;
type Entity = "user" | "order";
type EventName = `${Entity}:${"created" | "deleted"}`;

const width: Size = "12px";
const name: EventName = "order:created";
// const bad: Size = "12em" does not compile.
console.log(width, name);
```

Output:
```text
12px order:created
```

A union inside a template is multiplied out. `EventName` has four members. Two unions of 50 give 2,500, so large products slow down the compiler, and beyond a limit it reports an error.

Four helpers change the letters: `Uppercase`, `Lowercase`, `Capitalize` and `Uncapitalize`.

### Take text apart

With `infer`, a pattern can read parts of a string type. A type may call itself, so it can go through a text of any length. This one collects the parameters of a route:

```typescript
type ParamNames<Path extends string> =
  Path extends `${string}:${infer Name}/${infer Rest}`
    ? Name | ParamNames<Rest>
    : Path extends `${string}:${infer Name}`
      ? Name
      : never;

type Params<Path extends string> = { [K in ParamNames<Path>]: string };

function link<Path extends string>(path: Path, params: Params<Path>): string {
  let result: string = path;
  for (const [key, value] of Object.entries<string>(params)) {
    result = result.replace(`:${key}`, encodeURIComponent(value));
  }
  return result;
}

const params = { userId: "7", orderId: "a b" };
console.log(link("/users/:userId/orders/:orderId", params));
// link("/users/:userId", { id: "7" }) does not compile.
```

Output:
```text
/users/7/orders/a%20b
```

Go through it for `"/users/:userId/orders/:orderId"`.

1. The first pattern needs a colon, a name, a slash and a rest. It matches with `Name = "userId"` and `Rest = "orders/:orderId"`.
2. The result is `"userId"` joined with `ParamNames` of the rest.
3. The rest has no slash after its colon, so the second pattern matches with `Name = "orderId"`.
4. The final union is `"userId" | "orderId"`, and `Params` makes an object type from it.

Router libraries do exactly this. The path is the only source, so a renamed parameter shows up as an error in each use.

### Recursive object types

The utilities `Partial` and `Readonly` change one level. A version for all levels calls itself for each property:

```typescript
type DeepReadonly<T> =
  T extends (...args: any[]) => unknown ? T
  : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
  : T;

interface Config {
  server: { host: string; ports: number[] };
}

const config: DeepReadonly<Config> = {
  server: { host: "localhost", ports: [80] },
};
// config.server.host = "x" and config.server.ports.push(1) do not compile.
console.log(config.server.ports.length);
```

Output:
```text
1
```

Functions are left alone, simple values end the recursion, and arrays become readonly arrays, because a mapped type over an array maps its items. The same skeleton gives you `DeepPartial` with `?` in place of `readonly`. Think about dates, maps and class instances before you use a deep type on them. Mapping over a `Date` produces an object type with the same members, which is rarely useful, so such types get their own early branch.

### Paths into an object

A recursive type can list every path to a value, for example for a translation function `t("cart.empty")`:

```typescript
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${Paths<T[K]>}`;
}[keyof T & string];

const texts = {
  title: "Shop",
  cart: { empty: "Nothing here", pay: "Pay now" },
};

function t(path: Paths<typeof texts>): string {
  let current: unknown = texts;
  for (const key of path.split(".")) {
    current = (current as Record<string, unknown>)[key];
  }
  return String(current);
}

console.log(t("title"), "/", t("cart.empty"));
```

Output:
```text
Shop / Nothing here
```

### The limits

The compiler stops a recursion that goes too deep, with "Type instantiation is excessively deep and possibly infinite". Common causes are a type that contains itself, a very long string, or a very large object. Type level programs are also hard to debug, since there is no `console.log`. So write them only where many callers profit, keep them short, and give them tests, which the next chapter explains. If the result for the caller is a message that nobody understands, a plain `string` may be the better choice.

### Exercise

Write a type `Split<Text, Separator>` that turns `"a,b,c"` with `","` into the tuple `["a", "b", "c"]`.

### Solution

```typescript
type Split<Text extends string, Separator extends string> =
  Text extends `${infer Head}${Separator}${infer Rest}`
    ? [Head, ...Split<Rest, Separator>]
    : [Text];

const parts: Split<"a,b,c", ","> = ["a", "b", "c"];
console.log(parts);
```

Output:
```text
[ 'a', 'b', 'c' ]
```

`infer Head` before a fixed text takes as little as possible, so it stops at the first separator. When no separator is left, the text itself is the last item.

### Key points

- A template literal type describes a string pattern, and unions inside it are multiplied out.
- With `infer` in a template you can read parts of a string type, such as route parameters.
- A type may call itself, and it needs a branch that ends the recursion.
- Deep and clever types cost compile time and readability, so use them where many callers profit.

### Questions

Question: How can a router know the parameter names of "/users/:id"?
Answer: The path is kept as a literal type through a type parameter. A recursive template literal type matches the text after each colon with infer and collects the names in a union. A mapped type then turns the union into an object with these keys.

Question: What does "Type instantiation is excessively deep and possibly infinite" mean?
Answer: A recursive or very large type needed more steps than the compiler allows. Look for a type that refers to itself without an end, or for input that is too large. Simplify the type, or give a wider type at that place.

Question: How would you write DeepPartial, and what must you watch for?
Answer: A mapped type that makes each property optional and applies itself to the property type, with a branch that returns simple values unchanged. Watch for functions, dates, maps and arrays, which should usually not be mapped member by member.

## Branded types and your own utility types
You learned that two types with the same shape are the same type. For an id that is a danger:

```typescript
function transfer(fromAccount: number, toAccount: number, cents: number) {
  return `${cents} from ${fromAccount} to ${toAccount}`;
}

const cents = 500;
console.log(transfer(cents, 12, 34)); // compiles, and is wrong
```

Output:
```text
34 from 500 to 12
```

All three are numbers, so any order is accepted. A **brand** makes a type distinct. It adds a property that exists only in the type:

```typescript
declare const brand: unique symbol;
type Brand<Base, Name extends string> = Base & { readonly [brand]: Name };

type AccountId = Brand<number, "AccountId">;
type Cents = Brand<number, "Cents">;

function toAccountId(value: number): AccountId {
  if (!Number.isInteger(value) || value <= 0) throw new Error("bad account id");
  return value as AccountId;
}
const toCents = (value: number) => Math.round(value) as Cents;

function transfer(from: AccountId, to: AccountId, amount: Cents): string {
  return `${amount} from ${from} to ${to}`;
}

const from = toAccountId(12);
console.log(transfer(from, toAccountId(34), toCents(500)));
// transfer(toCents(500), from, from) does not compile.
// transfer(12, 34, 500) does not compile either.
```

Output:
```text
500 from 12 to 34
```

At run time, `from` is the plain number 12. The property `[brand]` never exists, and nobody can read it, because its key, a `unique symbol`, is not exported. A plain number lacks it, so it is refused. A branded number is still a number, so you can calculate with it, but the result is a plain number again: `amount + 1` is not `Cents` any more.

The important part is the one function that creates the brand. It contains the only `as`, and it checks the value. So the type `AccountId` means "this number was checked". That is why a brand is also good for validated text: `Email`, `NonEmptyText`, `SafeHtml`. A function that takes an `Email` need not check it again.

Use brands for a few types where a mix-up is costly: ids, money, units, checked input. Branding every number makes the code heavy.

### Building a utility type

Good helpers in a project are small and solve a problem that appears many times. Three that are often useful:

```typescript
// Show a computed type as one flat object in the editor.
type Simplify<T> = { [K in keyof T]: T[K] } & {};

// Make only some keys optional.
type PartialBy<T, K extends keyof T> = Simplify<
  Omit<T, K> & Partial<Pick<T, K>>
>;

// At least one of the keys must be present.
type AtLeastOne<T> = {
  [K in keyof T]: Required<Pick<T, K>> & Partial<Omit<T, K>>;
}[keyof T];

interface Task {
  id: number;
  title: string;
  done: boolean;
}

const input: PartialBy<Task, "id" | "done"> = { title: "Buy ink" };
const search: AtLeastOne<{ title: string; done: boolean }> = { done: true };
// AtLeastOne does not accept {}.
console.log(input.title, search.done);
```

Output:
```text
Buy ink true
```

`Simplify` changes nothing about what is accepted. Hovering over `Omit<...> & Partial<...>` shows just that formula. After `Simplify`, the editor shows the real properties, which helps everyone who uses the type.

`AtLeastOne` uses the trick from the exercise on mapped types: build an object with one variant for each key, and read all variants as a union.

### How to work on a type

1. Write two or three examples of the input and the wanted result.
2. Solve one example by hand with fixed types. Then replace the parts with parameters.
3. Test the edges: a union, `never`, `any`, optional and readonly properties, an empty object.
4. Choose names as you would for a function. `PartialBy` explains itself, and `P2` does not.

### When a type is too clever

Every person on the team must be able to change the code. Ask three questions before you merge a complex type. Does it prevent a mistake that really happens? Is the error message understandable when somebody uses it wrongly? Could two simple types do the same? Code generation is an alternative as well: a script that writes plain interfaces is sometimes easier to maintain than types that compute them.

### Exercise

Write a branded type `Percent` with a function `percent(value)` that accepts only 0 to 100, and `applyDiscount(price, discount)` that takes a `Percent`. `applyDiscount(200, percent(15))` gives 170, and `percent(150)` throws.

### Solution

```typescript
declare const percentBrand: unique symbol;
type Percent = number & { readonly [percentBrand]: true };

function percent(value: number): Percent {
  if (!(value >= 0 && value <= 100)) throw new RangeError(`${value} is no percent`);
  return value as Percent;
}

function applyDiscount(price: number, discount: Percent): number {
  return (price * (100 - discount)) / 100;
}

console.log(applyDiscount(200, percent(15)));
try {
  percent(150);
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
170
150 is no percent
```

The test is written as `!(value >= 0 && value <= 100)` so that `NaN` is refused as well. `applyDiscount(200, 15)` does not compile, which reminds the caller that an unchecked number has no place there.

### Key points

- A brand adds a property that exists only in the type, so equal shapes no longer mix.
- Create branded values in one function that checks them, and the type then means "checked".
- `Simplify` flattens an intersection for readers without changing what it accepts.
- Test utility types with unions, `never`, `any` and optional keys, and prefer simple types.

### Questions

Question: How do you stop a user id from being passed where an order id is expected, if both are numbers?
Answer: Use branded types: `number & { readonly [brand]: "UserId" }` and the same with another name. The marker exists only in the type system. Values are created by a small function that checks and asserts once, and mixing them then fails to compile.

Question: Does a branded type cost anything at run time?
Answer: No. The value stays a plain number or string, and the brand property never exists. The only run time work is the check that you choose to do in the function that creates it.

Question: What is the downside of advanced utility types in application code?
Answer: They are hard to read and to debug, can give long error messages and slow the compiler. They pay off when many places use them and they prevent real mistakes. Otherwise a few plain interfaces are better.
