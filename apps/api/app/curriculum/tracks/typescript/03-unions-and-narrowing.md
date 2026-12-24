---
title: Unions and narrowing
level: basic
---

## Union types, literal types and enums
Real values are often "one of a few things". An id may be a number in one system and a string in another. A setting may be `"small"` or `"large"` and nothing else. A **union type** writes this down with a vertical bar: `string | number` means that the value is a string or a number.

```typescript
function showId(id: string | number): string {
  return `#${id}`;
}

console.log(showId(12), showId("a7"));
```

Output:
```text
#12 #a7
```

A union is wider than its parts: both strings and numbers fit in it. So passing a value in is easy. Using it is harder, because TypeScript allows only what is valid for **every** member.

```typescript
function size(value: string | string[]): number {
  return value.length; // both have length
}

console.log(size("tea"), size(["a", "b"]));
// value.toUpperCase() would be an error here:
// Property 'toUpperCase' does not exist on type 'string[]'.
```

Output:
```text
3 2
```

To use what belongs to only one member, you first have to find out which one you hold. That is narrowing, the subject of the next lesson.

### Literal types

A type can be a single value: the type `"small"` contains only the string `"small"`. Alone that is not useful. In a union it is one of the best tools in the language.

```typescript
type Size = "small" | "medium" | "large";
type Dice = 1 | 2 | 3 | 4 | 5 | 6;

const extra: Record<Size, number> = { small: 0, medium: 2, large: 5 };

function price(base: number, size: Size): number {
  return base + extra[size];
}

const roll: Dice = 4;
console.log(price(10, "medium"), roll);
```

Output:
```text
12 4
```

`price(10, "medum")` does not compile, and the editor offers the three valid words while you type. If the parameter were a plain `string`, the typing mistake would travel silently into the program. So whenever a string has a fixed list of values (a status, a role, a direction, an event name), give it a union of literals.

### The widening trap

This code looks right and fails:

```typescript
type Method = "GET" | "POST";
function send(url: string, method: Method): string {
  return `${method} ${url}`;
}

const request = { url: "/orders", method: "GET" };
// @ts-expect-error Type 'string' is not assignable to type 'Method'.
send(request.url, request.method);

const fixed = { url: "/orders", method: "GET" } as const;
console.log(send(fixed.url, fixed.method));
```

Output:
```text
GET /orders
```

You learned that object properties widen: `request.method` has the type `string`, because somebody could assign another string later. There are three fixes. Add `as const` as here, which keeps every literal exact and makes the properties readonly. Annotate the object with a type that contains `Method`. Or write the literal directly in the call.

### Unions of objects

The same rule holds for objects. With `Cat | Dog` you can read only the properties that both have.

| Type | A value must be | You may use |
|---|---|---|
| `A \| B` | an A or a B (or both) | what A and B share |
| `A & B` | an A and a B at once | everything from A and from B |

### When you need the values at run time too

Types are erased, so a union cannot give you a list of its members. Start from a value and derive the type:

```typescript
const levels = ["debug", "info", "error"] as const;
type Level = (typeof levels)[number]; // "debug" | "info" | "error"

function isLevel(text: string): text is Level {
  return (levels as readonly string[]).includes(text);
}

console.log(levels.length, isLevel("info"), isLevel("loud"));
```

Output:
```text
3 true false
```

`typeof levels` in a type is the type of that array, and `[number]` asks for the type of any item. The next chapter explains both, and a later lesson of this chapter explains the result type `text is Level`. The one list now feeds the type, the check and, for example, a menu.

### Enums

The older way to name a fixed set is the `enum`:

```typescript
enum Priority {
  Low,
  High,
}
enum Role {
  Admin = "admin",
}

console.log(Priority.High, Priority[1], Role.Admin);
console.log(Object.keys(Priority).length);
```

Output:
```text
1 High admin
4
```

An enum creates a real object. A numeric enum counts up from zero, and its object also maps numbers back to names, so it has four keys here. Enums have rough edges. A numeric enum accepts any variable of type `number`. If you insert a member in the middle, all later numbers change, which breaks stored data. A string enum does not accept the plain text `"admin"`. And enums need generated code, so tools that only strip types refuse them. For new code, prefer a union, or an `as const` object when names and values differ. In a project that already uses enums, follow its style.

### Exercise

Write a type `Direction` for the four words north, south, east and west, and a function `opposite(direction)` that returns the opposite one. The function must not be able to return any other string.

### Solution

```typescript
type Direction = "north" | "south" | "east" | "west";

const opposites: Record<Direction, Direction> = {
  north: "south",
  south: "north",
  east: "west",
  west: "east",
};

function opposite(direction: Direction): Direction {
  return opposites[direction];
}

console.log(opposite("east"));
```

Output:
```text
west
```

The `Record` checks two things: each direction has an entry, and each entry is a real direction.

### Exercise

You have `enum Color { Red, Green }`, and the numbers are saved in a database. A colleague wants to add `Blue` at the top of the list. What happens to old data, and how do you prevent this kind of problem?

### Solution

`Blue` would become 0, `Red` 1 and `Green` 2. Every saved 0, which meant red, now reads as blue. To prevent it, give explicit values that never change, as in `Red = 0, Green = 1, Blue = 2`, or store strings. A union such as `"red" | "green" | "blue"` has readable stored values and does not depend on the order.

### Key points

- `A | B` accepts either type, and you may use only what both share until you narrow.
- A union of string literals replaces a plain string when the values are known.
- Properties of an object literal widen, so use `as const` or an annotation to keep literals.
- `as const` with `typeof` gives a run time list and a matching type from one source.
- An enum creates a real object, and numeric enums change meaning when the order changes.

### Questions

Question: Why can you use fewer properties on `A | B` than on A alone?
Answer: The value may be an A or a B, and the compiler has no proof of which. So only operations that work for every member are safe. After a check that proves it is an A, all properties of A are available.

Question: You pass `config.mode` to a function that expects "on" | "off", and TypeScript says that string is not assignable. The value is "on". What is wrong?
Answer: The property was inferred as string, because object properties can be reassigned. Add `as const`, or annotate the object with a type where mode is "on" | "off".

Question: Why do many teams prefer literal unions over enums?
Answer: A union adds no run time code, works with plain strings from JSON and needs no import for a value. Enums generate code, which tools that only strip types cannot handle, and numeric enums are loosely checked.

Question: How do you get a union type from an array of strings that also exists at run time?
Answer: Declare the array with `as const`, so that its items keep their literal types. Then write `type T = (typeof list)[number]`. The array stays the only source, so the type and the list cannot differ.

Question: Why does Object.keys return six names for a numeric enum with three members?
Answer: The generated object has an entry from each name to its number and another from each number back to its name. String enums have only the first kind.

## Narrowing with ordinary checks
You have a `string | number`, and you want to call a string method. In other typed languages you would cast. In TypeScript you write a normal JavaScript check, and the compiler follows it. Inside the branch, the variable has a smaller type. This is **narrowing**.

```typescript
function describe(value: string | number | undefined): string {
  if (value === undefined) return "nothing";
  // here: string | number
  if (typeof value === "number") return value.toFixed(1);
  // here: string
  return value.toUpperCase();
}

console.log(describe(3), describe("ok"), describe(undefined));
```

Output:
```text
3.0 OK nothing
```

The compiler walks through the code like a careful reader. After the first `return`, `undefined` is impossible. After the second, only `string` is left. This is called **control flow analysis**. It understands `if`, `else`, `return`, `throw`, `switch`, `? :`, `&&`, `||` and loops.

### The checks it understands

| Check | Use it for |
|---|---|
| `typeof x === "string"` | primitives and functions |
| `x === null`, `x === "open"` | exact values |
| `x != null` | removes both null and undefined |
| `Array.isArray(x)` | arrays |
| `x instanceof Date` | objects made by a class |
| `"email" in x` | objects that differ by a property |
| `if (x)` | removes null, undefined and other falsy values |

```typescript
interface Card { cardNumber: string }
interface Bank { iban: string }

function mask(method: Card | Bank | Date): string {
  if (method instanceof Date) return "pay later";
  if ("iban" in method) return `bank ${method.iban.slice(0, 2)}**`;
  return `card **${method.cardNumber.slice(-2)}`;
}

console.log(mask({ iban: "NO12345" }));
console.log(mask({ cardNumber: "0000001234" }));
console.log(mask(new Date(0)));
```

Output:
```text
bank NO**
card **34
pay later
```

### Traps

**`typeof null` is `"object"`.** This is an old fact of JavaScript. After `typeof x === "object"`, TypeScript still keeps `null` in the type and warns you, so check for it as well.

**Truthiness removes too much.** `if (count)` is false for `0`, and `if (text)` is false for `""`. When zero or empty text is a valid value, compare with `undefined` instead.

```typescript
function bad(discount?: number): string {
  return discount ? `${discount}%` : "not set";
}
function good(discount?: number): string {
  return discount !== undefined ? `${discount}%` : "not set";
}

console.log(bad(0), "/", good(0));
```

Output:
```text
not set / 0%
```

Both versions compile. The types cannot tell you that zero was meant to count.

**Narrowing can be lost.** The compiler forgets a check when the value might have changed in the meantime. The usual case is a callback that runs later:

```typescript
let current: string | undefined = "Mina";

if (current !== undefined) {
  console.log(current.length);
  const later = () => {
    // current.length would be an error here: possibly undefined.
    return current?.length;
  };
  current = undefined;
  console.log(later());
}
```

Output:
```text
4
undefined
```

The warning is right, because `current` was changed before the callback ran. The usual fix is to copy the value into a `const` before the check. A constant cannot change, so its narrowed type also holds inside callbacks.

**Properties are narrowed too, with some trust.** After `if (user.email)`, the type of `user.email` is narrowed until you assign to it. The compiler does not notice when a function call in between changes the object. A local constant, `const { email } = user`, avoids the question.

### Storing the check

A check may be stored in a constant, and narrowing still works: `const isText = typeof value === "string"; if (isText) ...`. This works when `value` is a constant, or a parameter that is never reassigned.

### Exercise

Write `total(input)`, where `input` is a number, a numeric string, or an array of such values. It returns the sum as a number. `total(5)` is 5, `total("7")` is 7, and `total([1, "2", 3])` is 6.

### Solution

```typescript
type Amount = number | string;

function total(input: Amount | Amount[]): number {
  if (Array.isArray(input)) {
    return input.reduce<number>((sum, item) => sum + Number(item), 0);
  }
  return Number(input);
}

console.log(total(5), total("7"), total([1, "2", 3]));
```

Output:
```text
5 7 6
```

`Array.isArray` splits the union into its two halves. The `<number>` tells `reduce` the type of the sum, since it would otherwise assume the type of the items.

### Key points

- Narrowing uses normal JavaScript checks, and the compiler follows the flow of the code.
- Use `typeof` for primitives, `instanceof` for classes, `in` for differing properties and `===` for exact values.
- A truthy check also removes `0` and `""`, so compare with `undefined` when they are valid.
- A `const` keeps its narrowed type inside callbacks, and a `let` may lose it.

### Questions

Question: What is control flow analysis in TypeScript?
Answer: The compiler follows the possible paths through the code and keeps track of the type of each variable at each point. After a check, a return or an assignment, the type can become narrower. That is why ordinary JavaScript checks are enough and casts are rarely needed.

Question: Why is `if (value)` a risky way to test for a missing number?
Answer: Zero is falsy, so a real 0 is treated as missing. NaN is falsy too. Comparing with undefined, or with null for both, checks exactly what is meant.

Question: A variable is narrowed in an if block, but inside a callback in that block it is possibly undefined again. Why?
Answer: The callback may run later, and the variable is a let that can be reassigned in between. So the compiler cannot rely on the earlier check. Copy the value to a const, and the narrowed type holds.

## null, undefined and strict null checks
Reading a property of a missing value is the most common crash in JavaScript. With `strictNullChecks`, which is part of `strict`, TypeScript makes missing values visible in types. A `string` is then really a string. If it may be missing, the type must say `string | undefined` or `string | null`, and you must handle that before you use it.

```typescript
const users = [
  { id: 1, name: "Mina" },
  { id: 2, name: "Omar" },
];

const found = users.find((user) => user.id === 3);
// found.name does not compile: 'found' is possibly 'undefined'.
console.log(found?.name ?? "nobody");
```

Output:
```text
nobody
```

`find` cannot promise a result, and its type says so. Without strict null checks, `found.name` would compile and crash.

### Ways to handle a missing value

| Code | Meaning |
|---|---|
| `if (x === undefined) return` | leave early, and x is safe below |
| `x?.name` | the name, or undefined when x is missing |
| `x ?? other` | other, when x is null or undefined |
| `x ??= value` | assign only when x is null or undefined |
| `x!` | "trust me, it is there", with no check at all |

An early return is often the clearest. It handles the special case first and leaves the rest of the function with simple types.

`?.` and `??` are JavaScript operators and work at run time. `!` is only a message to the compiler and disappears in the output.

### Why the exclamation mark is dangerous

```typescript
const prices = new Map([["tea", 3]]);

function cost(item: string): number {
  return prices.get(item)! * 2;
}

console.log(cost("tea"), cost("coffee"));
```

Output:
```text
6 NaN
```

The **non-null assertion** `!` made the error go away and left the bug. `undefined * 2` is `NaN`, which then moves silently through later calculations. Here is the honest version. It fails early, at the place where the problem is:

```typescript
const prices = new Map([["tea", 3]]);

function cost(item: string): number {
  const price = prices.get(item);
  if (price === undefined) throw new Error(`No price for ${item}`);
  return price * 2;
}

try {
  cost("coffee");
} catch (error) {
  console.log(error instanceof Error ? error.message : error);
}
```

Output:
```text
No price for coffee
```

Use `!` only when you can prove that the value exists and the compiler cannot see it, and say why in a comment.

### null or undefined?

JavaScript has two ways to say "nothing". `undefined` appears by itself: for missing properties, missing arguments and functions without a return. `null` appears only when someone writes it, and in JSON, which has no `undefined`. A simple policy works well: use `undefined` in your own code, and accept `null` where an outside system sends it. If a value may be either, test with `x == null`, the one place where two equals signs are common, because it is true for both and for nothing else.

### Do not spread the question

If every function accepts `User | undefined`, every function has to check again. Check once, near the place where the value comes from, and pass a definite `User` to everything behind that point.

```typescript
interface User {
  name: string;
  email?: string;
}

function sendMail(address: string): string {
  return `sent to ${address}`;
}

function notify(user: User | undefined): string {
  if (!user?.email) return "skipped";
  return sendMail(user.email);
}

console.log(notify(undefined), notify({ name: "Omar" }));
console.log(notify({ name: "Mina", email: "mina@example.com" }));
```

Output:
```text
skipped skipped
sent to mina@example.com
```

`!user?.email` covers a missing user, a missing email and an empty one. After it, the compiler knows that `user` exists and that the email is a string. `sendMail` stays simple.

### Exercise

`settings` has the type `{ theme?: { color?: string | null } }`. Write one expression that gives the color, or `"blue"` when any part is missing or null. An empty string is a valid color name and must be kept.

### Solution

```typescript
interface Settings {
  theme?: { color?: string | null };
}
const colorOf = (settings: Settings) => settings.theme?.color ?? "blue";

console.log(colorOf({}), colorOf({ theme: { color: null } }));
console.log(colorOf({ theme: { color: "" } }) === "");
```

Output:
```text
blue blue
true
```

`??` reacts only to `null` and `undefined`. With `||`, the empty string would become `"blue"`.

### Key points

- In strict mode, `null` and `undefined` are separate types that must be handled.
- `?.` and `??` work at run time, while `!` only silences the compiler.
- `??` keeps `0` and `""`, and `||` replaces them.
- Check for a missing value once, at the border, and pass definite types inward.

### Questions

Question: What does strictNullChecks change?
Answer: Without it, null and undefined are allowed in every type, so the compiler cannot warn about them. With it, a value that may be missing must have null or undefined in its type, and using it without a check is an error.

Question: What is the difference between `a || b` and `a ?? b`?
Answer: `||` returns b for every falsy a, which includes 0, an empty string and false. `??` returns b only when a is null or undefined. For default values of numbers and text, `??` is usually what you want.

Question: What does `user!.name` compile to, and when does it fail?
Answer: It becomes `user.name`, because the exclamation mark is erased. If user is undefined at run time, it throws a TypeError. The assertion hides the warning but adds no check.

## any, unknown and never
Three special types stand at the edges of the type system. Two of them accept every value, and one accepts none. Knowing when to use each is a mark of experience, and nearly every interview touches on it.

### any switches checking off

A value of type `any` can be assigned to anything, and you can do anything with it. The compiler does not check it at all.

```typescript
const reply: any = { total: "12" };
const total: number = reply.total; // no error, but it is text
console.log(total + 1);
console.log(reply.items?.length);
```

Output:
```text
121
undefined
```

The worse problem is that `any` spreads. Everything read from `reply` is `any` as well, and so is everything calculated from that. One `any` in a shared function can switch off checks in many files, and nothing shows it.

`any` still has some honest uses: during a step by step move from JavaScript, or deep inside a small helper whose outer signature is exact.

### unknown makes you look first

`unknown` also accepts every value. But you may do nothing with it until you have checked what it is.

```typescript
function lengthOf(value: unknown): number {
  // value.length here: 'value' is of type 'unknown'.
  if (typeof value === "string") return value.length;
  if (Array.isArray(value)) return value.length;
  return 0;
}

console.log(lengthOf("tea"), lengthOf([1, 2]), lengthOf(null));
```

Output:
```text
3 2 0
```

So `unknown` is the right type for data from outside: parsed JSON, messages from another window, the value in a `catch`. `JSON.parse` returns `any` for historical reasons. Change that at the door: `const data: unknown = JSON.parse(text)`.

| Question | `any` | `unknown` | `never` |
|---|---|---|---|
| Which values can go in? | all | all | none |
| Where can it be assigned? | everywhere except never | only unknown and any | everywhere |
| Can you use it directly? | yes, unchecked | no, narrow first | there is no value to use |

### never has no values

`never` is the type of something that cannot happen. It appears in three places.

First, as the result of a function that never returns normally, because it always throws or loops forever:

```typescript
function fail(message: string): never {
  throw new Error(message);
}

function parseAge(text: string): number {
  const age = Number(text);
  if (Number.isNaN(age)) fail(`"${text}" is not a number`);
  return age;
}

console.log(parseAge("41"));
```

Output:
```text
41
```

A function that returns nothing but does finish has the type `void`, not `never`.

Second, after narrowing has removed every possibility. If a value is `string | number` and you have handled both, its type in the last `else` is `never`. The next lesson uses this to find forgotten cases.

Third, as the type of impossible combinations, such as `string & number`, or a property that must not be present, written `phone?: never`.

Because `never` has no values, it disappears in a union: `string | never` is just `string`. Later, this becomes the tool for removing members from a union.

### An empty array surprise

If you see `never[]` in an error, the compiler inferred an array that can hold nothing. A typical cause is an empty array passed where the item type must be inferred. Give the array a type, as in `const rows: Row[] = []`.

### Exercise

Change the first line of this function so that wrong use of the data becomes a compile error, then make it safe. It should return the title, or `"untitled"`.

```typescript
function titleOf(json: string): string {
  const data = JSON.parse(json);
  return data.title;
}
```

### Solution

```typescript
function titleOf(json: string): string {
  const data: unknown = JSON.parse(json);
  if (typeof data === "object" && data !== null && "title" in data) {
    if (typeof data.title === "string") return data.title;
  }
  return "untitled";
}

console.log(titleOf('{"title": "Maps"}'), titleOf("null"), titleOf("[]"));
```

Output:
```text
Maps untitled untitled
```

With `unknown`, the compiler forces each step: it must be an object, it must not be null, it must have the property, and the property must be text. The old version would have crashed on `null`.

### Key points

- `any` accepts everything and disables checking, and it spreads to every value made from it.
- `unknown` accepts everything and demands a check before use.
- `never` has no values: it marks functions that do not return and cases that cannot occur.
- Give outside data the type `unknown` at the point where it enters.

### Questions

Question: Both any and unknown accept every value. What is the difference?
Answer: You can use an any value without checks, so mistakes pass silently. An unknown value cannot be used until you narrow it. That makes unknown the safe choice for data whose type is not known.

Question: What is the difference between void and never as return types?
Answer: A void function finishes and gives no useful result. A never function does not finish normally at all, because it throws or runs forever. The compiler treats code after a call to a never function as unreachable.

Question: Where does never appear without being written?
Answer: In a branch where every member of a union has been handled, in an intersection of types that share no value, and in the item type of an empty array when there is nothing to infer from.

## Discriminated unions and exhaustive checks
Look at this type for a request that is loading, done or failed:

```typescript
type Loose = {
  loading: boolean;
  items?: string[];
  error?: string;
};
```

It allows nonsense: loading with an error, neither items nor an error, or both at once. Every function that reads it has to guess. A better type lists the real states, and each state has exactly the data that belongs to it.

```typescript
type LoadState =
  | { status: "loading" }
  | { status: "done"; items: string[] }
  | { status: "failed"; reason: string };

function show(state: LoadState): string {
  switch (state.status) {
    case "loading":
      return "Please wait";
    case "done":
      return `${state.items.length} items`;
    case "failed":
      return `Sorry: ${state.reason}`;
  }
}

console.log(show({ status: "done", items: ["a", "b"] }));
console.log(show({ status: "failed", reason: "no network" }));
```

Output:
```text
2 items
Sorry: no network
```

This is a **discriminated union**. Every member has one common property, here `status`, with a different literal type. That property is the **discriminant**. When you check it, TypeScript removes all members with another value, so inside `case "done"` the object has `items`, and reading `reason` would be an error.

Impossible states cannot be written any more. `{ status: "loading", reason: "x" }` is a compile error.

### Finding forgotten cases

Suppose a new state `{ status: "cancelled" }` is added months later. Which functions must change? With an **exhaustive check**, the compiler tells you.

```typescript
type Shape =
  | { kind: "circle"; radius: number }
  | { kind: "square"; side: number };

function assertNever(value: never): never {
  throw new Error(`Unhandled value: ${JSON.stringify(value)}`);
}

function area(shape: Shape): number {
  switch (shape.kind) {
    case "circle":
      return Math.round(Math.PI * shape.radius ** 2);
    case "square":
      return shape.side ** 2;
    default:
      return assertNever(shape);
  }
}

console.log(area({ kind: "circle", radius: 2 }));
console.log(area({ kind: "square", side: 3 }));
```

Output:
```text
13
9
```

In `default`, all members have been handled, so `shape` has the type `never`, and it may be passed to `assertNever`. If you add a triangle to `Shape`, the type in `default` becomes the triangle. A triangle is not assignable to `never`, so the code stops compiling at every switch that needs a new case.

The function also throws at run time. That matters when a value arrives from outside that your types do not know, such as a newer version of a server.

Two other ways do a similar job. A function with a declared return type and no `default`, like `show` above, fails to compile when a case is missing, because the end of the function can be reached without a return. And a `Record` with the union as its keys needs an entry for each. Use `assertNever` when the switch returns nothing.

### What can be a discriminant

The common property must have literal types: strings, numbers, booleans, or `null` and `undefined`. A plain `string` cannot be used, because it does not separate the members. Pick one name, such as `type`, `kind` or `status`, and keep to it.

Destructuring works as well, if you destructure in constants or parameters:

```typescript
type Result =
  | { ok: true; value: number }
  | { ok: false; error: string };

function report({ ok, ...rest }: Result): string {
  return ok ? "fine" : `problem with ${Object.keys(rest).join()}`;
}

function print(result: Result): string {
  return result.ok ? `value ${result.value}` : `error ${result.error}`;
}

console.log(report({ ok: true, value: 1 }));
console.log(print({ ok: false, error: "too big" }));
```

Output:
```text
fine
error too big
```

`print` checks the whole object, which is the simplest form and always narrows.

### Exercise

Model a payment. It is paid by card (last four digits), by invoice (days until due), or in cash (nothing more). Write `describePayment(payment)` with an exhaustive check. A card with 1234 gives `card *1234`, and an invoice with 30 gives `invoice, 30 days`.

### Solution

```typescript
type Payment =
  | { method: "card"; lastFour: string }
  | { method: "invoice"; days: number }
  | { method: "cash" };

function describePayment(payment: Payment): string {
  switch (payment.method) {
    case "card":
      return `card *${payment.lastFour}`;
    case "invoice":
      return `invoice, ${payment.days} days`;
    case "cash":
      return "cash";
    default: {
      const missing: never = payment;
      return missing;
    }
  }
}

console.log(describePayment({ method: "card", lastFour: "1234" }));
console.log(describePayment({ method: "invoice", days: 30 }));
```

Output:
```text
card *1234
invoice, 30 days
```

Assigning to a constant of type `never` is the short form of `assertNever`. It gives the same compile error, but no clear message at run time.

### Key points

- Give each member of a union the same property with a different literal value.
- Checking that property narrows the whole object, so each branch sees only its own data.
- Exact states are better than one type with many optional properties.
- Passing the value to a `never` parameter in `default` makes forgotten cases fail to compile.

### Questions

Question: What is a discriminated union?
Answer: A union of object types that share one property with a different literal type in each member. A check of that property tells the compiler which member it is, so the other properties become available safely.

Question: How does assigning to never help when a new member is added?
Answer: When all members are handled, the remaining type is never, and the assignment is fine. A new unhandled member reaches that line with a real type, which is not assignable to never. The compiler then reports every switch that needs a new case.

Question: Why is a union of three states better than an object with loading, data and error, where the last two are optional?
Answer: The loose object allows combinations that never occur, and each reader must decide what they mean. The union allows exactly the real states. It also guarantees that the data exists in the done state, so no extra checks are needed there.

## Type guards and assertion functions
Narrowing works inside one function. If you need the same check in five places, you want to put it in a function of its own. But then something is lost:

```typescript
interface Point {
  x: number;
  y: number;
}

function looksLikePoint(value: unknown): boolean {
  return typeof value === "object" && value !== null && "x" in value;
}

const data: unknown = { x: 1, y: 2 };
if (looksLikePoint(data)) {
  // data is still unknown here
}
```

The compiler sees only that the function returns a boolean. It does not know what the boolean means. A **type predicate** tells it. You write it in place of the return type: `value is Point`.

```typescript
interface Point {
  x: number;
  y: number;
}

function isPoint(value: unknown): value is Point {
  if (typeof value !== "object" || value === null) return false;
  return (
    "x" in value && typeof value.x === "number" &&
    "y" in value && typeof value.y === "number"
  );
}

const data: unknown = JSON.parse('{"x": 2, "y": 5}');
console.log(isPoint(data) ? data.x + data.y : "not a point");
console.log(isPoint({ x: 1 }));
```

Output:
```text
7
false
```

A function like this is called a **type guard**. When it returns true, the argument has the type `Point` in that branch. When it returns false, `Point` is removed from the type.

### The compiler trusts you

The compiler checks that the function returns a boolean. It does not check that your test proves the type. If `isPoint` forgot to look at `y`, it would still compile, and the wrong claim would spread. A guard with a wrong test is as harmful as `any`, so write guards carefully and test them with bad input.

A predicate must be true in **both** directions. `function isShort(value: string | number): value is string` that returns true only for strings under five characters is wrong. For a long string it returns false, and the compiler then believes that the value is a number.

### Filtering a list

Since version 5.5, TypeScript infers a predicate for simple functions, so this works with no annotation:

```typescript
const raw = ["3", "x", "8"];
const numbers = raw
  .map((text) => (Number.isNaN(Number(text)) ? undefined : Number(text)))
  .filter((value) => value !== undefined);
// numbers: number[]

console.log(numbers.reduce((sum, value) => sum + value, 0));
```

Output:
```text
11
```

In older code you will see `.filter((v): v is number => v !== undefined)`, which does the same by hand. Inference needs an exact test. `filter(Boolean)` and `filter((v) => v)` do not narrow a list of numbers, because `0` would be dropped too, and then "false means undefined" is not true.

### Assertion functions

Sometimes you do not want to branch. You want to stop when the value is wrong. An **assertion function** has the return type `asserts value is Type`. If it returns at all, the claim holds for the rest of the block.

```typescript
function assertDefined<T>(value: T, name: string): asserts value is NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error(`${name} is missing`);
  }
}

const scores = new Map([["Mina", 12]]);
const score = scores.get("Mina");
assertDefined(score, "score");
console.log(score + 1); // score is a number from here on

try {
  assertDefined(scores.get("Omar"), "score of Omar");
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
13
score of Omar is missing
```

`<T>` makes the function work for any type. You will study this in the next chapter. `NonNullable<T>` is `T` without `null` and `undefined`. This helper is an honest replacement for `!`, because it really checks.

There is a shorter form, `asserts condition`, for a general `assert(condition)` function: after `assert(typeof x === "string")`, `x` is a string.

One rule often causes confusion. The compiler must know the type of an assertion function from a declaration. A `function` statement is fine. An arrow function in a constant needs an explicit type on that constant.

### Which one to choose

| You want to | Use |
|---|---|
| Go two different ways | an inline check, or a guard when it is reused |
| Stop with an error when the value is wrong | an assertion function |
| Check large structures from outside | a validation function or library, shown later |

### Exercise

Write a guard `isStringArray(value: unknown)`. Then use it to write `joinAll(value: unknown)`, which returns the texts joined with `-`, or `"bad input"`. `joinAll(["a", "b"])` gives `a-b`, and `joinAll(["a", 1])` gives `bad input`.

### Solution

```typescript
function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

function joinAll(value: unknown): string {
  return isStringArray(value) ? value.join("-") : "bad input";
}

console.log(joinAll(["a", "b"]), joinAll(["a", 1]), joinAll("a"));
```

Output:
```text
a-b bad input bad input
```

`Array.isArray` alone gives `any[]`, so the items must be checked as well. A test with a mixed array is the one that finds a careless guard.

### Key points

- `value is Type` as a return type lets the caller narrow with your function.
- The compiler does not verify the test inside a guard, so a wrong guard creates wrong types.
- A guard must return true for every value of the type, not only for some.
- `asserts value is Type` narrows for the rest of the block, because the function throws otherwise.

### Questions

Question: What is a user-defined type guard?
Answer: A function whose return type is a predicate such as `value is User`. When it returns true, the compiler treats the argument as a User in that branch. It lets you reuse a check in many places.

Question: What is the danger of type guards?
Answer: TypeScript believes the predicate without checking that the body proves it. If the test is incomplete, wrong values pass with a trusted type, and the failure appears far away. Guards need careful tests with invalid data.

Question: When would you use an assertion function instead of a guard?
Answer: When there is no useful way to continue with a wrong value. The function throws, so the code after it runs only with the right type, and there is no extra nesting.
