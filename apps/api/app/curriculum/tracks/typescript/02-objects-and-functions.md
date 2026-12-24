---
title: Objects and functions
level: basic
---

## Object types, optional properties and dictionaries
Most data in a program is held in objects: a user, an order, a set of options. An **object type** lists the properties that an object has and the type of each one.

```typescript
function area(shape: { width: number; height: number }): number {
  return shape.width * shape.height;
}

console.log(area({ width: 3, height: 4 }));
```

Output:
```text
12
```

The type here is written in place. It works like any other type, so you can nest it and use it inside arrays: `{ name: string; tags: string[] }[]` is a list of such objects. When you need the same type twice, give it a name, which is the subject of the next lesson.

### Optional properties

A question mark after the name says that the property may be missing.

```typescript
type Profile = {
  name: string;
  phone?: string;
};

function contact(profile: Profile): string {
  const phone = profile.phone ?? "no phone";
  return `${profile.name}: ${phone}`;
}

console.log(contact({ name: "Mina" }));
console.log(contact({ name: "Omar", phone: "555-0100" }));
```

Output:
```text
Mina: no phone
Omar: 555-0100
```

Reading `profile.phone` gives `string | undefined`, so you must deal with the missing case. The operator `??` returns its right side when the left side is `null` or `undefined`. Another common form is `profile.phone?.length`, which gives `undefined` when there is no phone and does not throw.

Note the difference between these two types:

| Type | `{}` allowed? | `{ phone: undefined }` allowed? |
|---|---|---|
| `{ phone?: string }` | yes | yes, unless `exactOptionalPropertyTypes` is on |
| `{ phone: string \| undefined }` | no | yes |

The second form forces the caller to think about the property. It is useful when forgetting it would be a bug.

### Readonly properties

`readonly` in front of a property stops assignment after the object was made.

```typescript
type Invoice = {
  readonly id: number;
  readonly lines: string[];
  paid: boolean;
};

const invoice: Invoice = { id: 7, lines: ["paper"], paid: false };
invoice.paid = true;
invoice.lines.push("ink"); // allowed!
// invoice.id = 8 does not compile:
// Cannot assign to 'id' because it is a read-only property.
console.log(invoice);
```

Output:
```text
{ id: 7, lines: [ 'paper', 'ink' ], paid: true }
```

`readonly` is **shallow**. The property `lines` cannot point at another array, but the array itself can still change. To protect the items too, write `readonly lines: readonly string[]`. And as always, the check exists only at compile time.

### Types that accept too much

Three types look like "an object" and behave differently.

- `object` means any value that is not a primitive. You can read almost nothing from it.
- `{}` means any value except `null` and `undefined`, even a number. It is rarely what you want.
- `Record<string, unknown>` means an object with string keys whose values are unknown. Use it for "some object that I will inspect".

### Objects used as dictionaries

Sometimes the keys are words from a text or user ids, and you learn them only while the program runs. An **index signature** describes such an object: `{ [word: string]: number }` means "for every string key, the value is a number". `Record<string, number>` says the same and is shorter.

```typescript
function countWords(text: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const word of text.split(" ")) {
    counts[word] = (counts[word] ?? 0) + 1;
  }
  return counts;
}

console.log(countWords("tea milk tea"));
```

Output:
```text
{ tea: 2, milk: 1 }
```

There is a gap here. `counts["coffee"]` has the type `number`, although the key may not exist. The option `noUncheckedIndexedAccess` turns such reads into `number | undefined`. Without it, write `Record<string, number | undefined>`.

For data that changes a lot, a `Map` is often better than an object.

| Question | Object as dictionary | `Map<K, V>` |
|---|---|---|
| Key types | strings, numbers and symbols | anything, also objects |
| Missing key | typed as present by default | `get` returns `V \| undefined` |
| Inherited names | `"toString" in {}` is true | none |
| JSON | works directly | needs a conversion |

Use an object for data that goes to or comes from JSON. Use a `Map` when keys come from users or when entries come and go. With plain objects, a key such as `"__proto__"` has a special meaning, so keys from users are a real risk.

### Exercise

Write a type `Product` with an id that cannot be reassigned, a name, a price and an optional discount in percent. Then write `finalPrice(product)`. A product that costs 80 with a discount of 25 gives 60, and without a discount it gives 80.

### Solution

```typescript
type Product = {
  readonly id: number;
  name: string;
  price: number;
  discount?: number;
};

function finalPrice(product: Product): number {
  const discount = product.discount ?? 0;
  return product.price * (1 - discount / 100);
}

console.log(finalPrice({ id: 1, name: "Lamp", price: 80, discount: 25 }));
console.log(finalPrice({ id: 2, name: "Desk", price: 80 }));
```

Output:
```text
60
80
```

`??` is the right operator here. `||` would also replace a real `0`, which is harmless in this example and a bug in many others.

### Exercise

Write `groupByCity(people)`. Each person has a `name` and a `city`. The result is a `Map` from the city to the list of names. For Mina in Oslo, Omar in Rome and Lena in Oslo, the entry for Oslo is `["Mina", "Lena"]`.

### Solution

```typescript
interface Person {
  name: string;
  city: string;
}

function groupByCity(people: readonly Person[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const { name, city } of people) {
    const names = groups.get(city) ?? [];
    names.push(name);
    groups.set(city, names);
  }
  return groups;
}

const groups = groupByCity([
  { name: "Mina", city: "Oslo" },
  { name: "Omar", city: "Rome" },
  { name: "Lena", city: "Oslo" },
]);
console.log(groups.get("Oslo"), groups.get("Paris"));
```

Output:
```text
[ 'Mina', 'Lena' ] undefined
```

`get` may return `undefined`, so `?? []` gives a new list for a city that was not seen before. The compiler insists on this step, which is what makes `Map` pleasant here.

### Key points

- `name?: T` may be missing, while `name: T | undefined` must be written by the caller.
- `readonly` is shallow and exists only during the type check.
- `Record<string, T>` types a missing key as `T` unless `noUncheckedIndexedAccess` is on.
- Prefer a `Map` for changing data and for keys that come from users.

### Questions

Question: What is the difference between `phone?: string` and `phone: string | undefined`?
Answer: With the question mark the property can be left out. With the union the property must be present, although its value may be undefined. The second form makes the caller decide on purpose.

Question: You marked a property as readonly, and its array still changed. How is that possible?
Answer: readonly protects the property itself, not what it points at. Nobody can assign another array, but push still changes the existing one. Use a readonly array type as well, and remember that neither one exists at run time.

Question: What is the risk of `Record<string, User>`?
Answer: It claims that every string key has a user, so a read of a missing key is typed as User while the value is undefined. Turn on noUncheckedIndexedAccess, add undefined to the value type, or use a Map, whose get method includes undefined.

Question: When would you choose a Map over a plain object?
Answer: When keys come from outside or are not strings, when entries are added and removed often, or when you need the size and a stable insertion order. A plain object fits fixed keys and data that is sent as JSON.

## Interfaces and type aliases
Writing an object type in place is fine once. In a real program the same shape appears in many functions, so you give it a name. TypeScript has two ways to do that, and interviewers love to ask about the difference.

```typescript
interface Account {
  id: number;
  email: string;
}

type Address = {
  street: string;
  city: string;
};

const account: Account = { id: 1, email: "mina@example.com" };
const address: Address = { street: "Hill Road 4", city: "Bergen" };
console.log(account.email, address.city);
```

Output:
```text
mina@example.com Bergen
```

For a plain object shape they work the same way. You use both like any type, both disappear at run time, and a class can implement either.

### Building on another shape

An interface can **extend** other interfaces. A type alias combines types with `&`, which is called an **intersection**: a value must satisfy both sides.

```typescript
interface Account {
  id: number;
  email: string;
}

interface Admin extends Account {
  permissions: string[];
}

type WithDates = { createdAt: string };
type StoredAccount = Account & WithDates;

const admin: Admin = { id: 7, email: "a@example.com", permissions: ["read"] };
const stored: StoredAccount = {
  id: 8,
  email: "b@example.com",
  createdAt: "2026-03-01",
};
console.log(admin.permissions.length, stored.createdAt);
```

Output:
```text
1 2026-03-01
```

The two forms differ when properties conflict. If `Admin` declared `id: string`, the compiler would report an error at the interface, because an admin could no longer be used as an account. With `&` there is no error at the declaration. The property gets the type `number & string`, which no value has, and you find out only when you try to create one. This is a good reason to prefer `extends` for object shapes.

### What only an alias can do

An alias gives a name to **any** type, not only to objects:

```typescript
type Id = string | number; // union
type Pair = [string, number]; // tuple
type Compare = (a: number, b: number) => number; // function
type Size = "small" | "large"; // literals
```

An interface describes an object shape only. (It can also describe something callable, but an alias is shorter for that.)

### What only an interface can do

If you declare the same interface twice in the same scope, the two declarations are joined. This is **declaration merging**.

```typescript
interface Settings {
  theme: string;
}
interface Settings {
  language: string;
}

const settings: Settings = { theme: "dark", language: "no" };
console.log(Object.keys(settings).join(" "));
```

Output:
```text
theme language
```

Libraries use this on purpose, so that you can add your own fields to their types. In your own code it can also happen by accident, when two parts of one file use the same name. An alias with a repeated name is simply an error.

### Which one to use

| Need | Use |
|---|---|
| Union, tuple, function type, literal | `type` |
| A type computed from another type | `type` |
| Object shape that others extend | `interface` |
| Shape that users of a library may add to | `interface` |
| Any other object shape | either, but be consistent |

Many teams write `interface` for objects and `type` for everything else. Others write `type` everywhere and use `interface` only when they need merging. Both are fine. Follow the project you are in.

In very large projects, `interface A extends B, C` is also a little cheaper to check than `type A = B & C`, because the compiler can store the finished shape under one name. The name also shows up in error messages, which makes them shorter.

### Exercise

You have `type Animal = { name: string }`. Write a `Dog` shape that adds `breed`, once as an interface and once as an alias. Then make a value that satisfies both.

### Solution

```typescript
type Animal = { name: string };

interface Dog extends Animal {
  breed: string;
}
type DogAlias = Animal & { breed: string };

const rex: Dog = { name: "Rex", breed: "Collie" };
const same: DogAlias = rex;
console.log(same.breed);
```

Output:
```text
Collie
```

An interface can extend an alias, as long as the alias names an object shape. Assigning one to the other works because TypeScript compares shapes, not names.

### Key points

- Both name object shapes, and neither exists at run time.
- Only an alias can name unions, tuples, functions and computed types.
- Only interfaces merge when they are declared twice.
- `extends` reports a conflicting property at once, while `&` turns it into an impossible type.

### Questions

Question: What is the difference between an interface and a type alias?
Answer: For object shapes they are nearly the same. An alias can name any type, including unions, tuples and mapped types. An interface can be extended and merged through repeated declarations, and it gives an error at the declaration when an extension conflicts.

Question: When is declaration merging useful?
Answer: When a library lets users add to its types. For example, an application can add a `user` field to the request type of a web framework by declaring the same interface again inside the module of that framework.

Question: What happens when you intersect two object types that have the same property with different types?
Answer: The property gets the intersection of both types. For `string & number` that is never, so no real object fits. The declaration itself gives no error, and the problem appears where you try to build a value.

## Structural typing and extra properties
In many languages, a class is accepted where an interface is expected only if it says that it implements it. JavaScript objects are often written on the spot and never say what they are. So TypeScript compares **shapes**. If a value has all the required properties with fitting types, it is accepted. This is called **structural typing**.

```typescript
interface Named {
  name: string;
}

function greet(thing: Named): string {
  return `Hello ${thing.name}`;
}

class Robot {
  name = "R7";
  battery = 90;
}

const city = { name: "Oslo", population: 700_000 };
console.log(greet(city));
console.log(greet(new Robot()));
```

Output:
```text
Hello Oslo
Hello R7
```

Neither `city` nor `Robot` mentions `Named`. Both have a string property `name`, and that is enough. Extra properties are fine, because `greet` will never look at them.

One consequence: a type says what a value has **at least**. It does not promise that nothing else is there. That is why `Object.keys(thing)` returns `string[]` and not a list of the known keys. There may be more keys than the type mentions.

### The strict rule for fresh literals

There is one situation where extra properties are an error.

```typescript
interface Options {
  width: number;
  color?: string;
}

function draw(options: Options): string {
  return `${options.width} ${options.color ?? "black"}`;
}

// @ts-expect-error 'colour' does not exist in type 'Options'.
console.log(draw({ width: 5, colour: "red" }));

const saved = { width: 5, colour: "red" };
console.log(draw({ ...saved, width: 6 }));
```

Output:
```text
5 black
6 black
```

When you write an object literal directly where a type is expected, unknown properties are reported. Nobody else can ever see this object, so an extra property is useless, and it is probably a typing mistake like the one here. This is the **excess property check**. It runs only on such fresh literals. If the object comes from a variable, or if the property arrives through a spread, there is no check.

This is important for options objects with optional properties. A misspelled optional property gives no other error, since leaving it out is allowed.

There is a related safety net for variables. If a type has **only** optional properties, a value that shares none of them is rejected, even when it comes from a variable. This is the weak type check.

### When two types should not mix

Shape comparison has a cost. Two types with the same shape are the same type to the compiler, even when they mean different things.

```typescript
type UserId = number;
type OrderId = number;

function loadUser(id: UserId): string {
  return `user ${id}`;
}

const orderId: OrderId = 88;
console.log(loadUser(orderId)); // compiles, and is a bug
```

Output:
```text
user 88
```

An alias is only a second name for the same type. If mixing them up would be costly, you can add a marker that exists only in the type, which is called a brand. The chapter on types from types explains this pattern. For function parameters, an object is often enough: `loadUser({ userId })` is hard to call wrongly.

### Exercise

Which of these calls compile, and why? `function pay(card: { number: string }) {}`

1. `pay({ number: "1", owner: "Lena" })`
2. `const c = { number: "1", owner: "Lena" }; pay(c)`
3. `pay({ owner: "Lena" })`

### Solution

Only the second one compiles. The first is a fresh literal with an unknown property `owner`, so the excess property check rejects it. The second has the same shape but comes from a variable, so only the required properties are compared. The third lacks `number`, which is always an error.

### Key points

- TypeScript compares shapes, not names, so an object with the right properties fits.
- A type describes the minimum that a value has, and there may be more properties.
- Unknown properties are an error only in an object literal written directly in place.
- Two aliases of `number` can be mixed freely, because they are the same type.

### Questions

Question: What is structural typing?
Answer: Compatibility depends on the members of a type, not on its name or on a declared relation. If a value has every required member with a compatible type, it is accepted. This fits JavaScript, where objects are often created without a class.

Question: Why does passing an object literal with an extra property fail, while passing the same object through a variable works?
Answer: A literal written in place gets the excess property check, because an unknown property there is most likely a mistake. Once the object is in a variable, it may be used elsewhere, so the normal rule applies and extra properties are allowed.

Question: Why does Object.keys return string[] and not an array of the known keys?
Answer: A type only promises a minimum. The object may have more properties at run time than its type says, so a narrower result type would be unsafe. If you are sure about the object, you can assert the keys yourself.

## Typing functions, callbacks and overloads
Functions are where types pay off most. A clear signature tells the caller what to pass and what comes back, and the compiler holds both sides to it.

```typescript
function formatPrice(amount: number, currency = "EUR", digits?: number): string {
  return `${amount.toFixed(digits ?? 2)} ${currency}`;
}

console.log(formatPrice(9.5));
console.log(formatPrice(9.5, "USD", 0));
```

Output:
```text
9.50 EUR
10 USD
```

Three kinds of parameters appear here.

- `amount: number` is required.
- `currency = "EUR"` has a default. Its type is inferred from the default, and callers may leave it out.
- `digits?: number` is optional. Inside the function it is `number | undefined`.

Optional parameters come after the required ones. JavaScript would accept too few or too many arguments in silence. TypeScript reports both.

### Functions as values

A function can be stored and passed like any value, so it has a type too: `(a: number, b: number) => number`. The names in it are only for the reader. The arrow separates the parameters from the result.

```typescript
type Rule = (value: string) => string | undefined;

const required: Rule = (value) => (value === "" ? "is required" : undefined);
const short: Rule = (value) => (value.length > 5 ? "is too long" : undefined);

function check(value: string, rules: Rule[]): string[] {
  return rules
    .map((rule) => rule(value))
    .filter((message) => message !== undefined);
}

console.log(check("", [required, short]));
console.log(check("abcdefgh", [required, short]));
```

Output:
```text
[ 'is required' ]
[ 'is too long' ]
```

`value` needs no annotation in the two rules, because the type `Rule` already gives it. Getting a type from the place where a value is used is called **contextual typing**. It is why you should name the function type and then write short functions.

### Fewer parameters are fine

You may pass a function that takes fewer parameters than expected. `items.forEach((item) => ...)` ignores the index and the array, and nobody is harmed. The other direction is an error, because the extra parameter would never be filled.

### void and undefined

`void` as a return type says "the caller should not use the result".

```typescript
function each(items: string[], action: (item: string) => void): void {
  for (const item of items) action(item);
}

const log: string[] = [];
each(["a", "b"], (item) => log.push(item));
console.log(log);
```

Output:
```text
[ 'a', 'b' ]
```

`push` returns a number, and the callback is still accepted. In a function **type**, `void` means that any result is ignored. That is different from `undefined`, which demands that the function returns `undefined`.

### Rest parameters and destructured options

A rest parameter gathers all further arguments in an array: `function sum(...values: number[])`. For many settings, take one object and destructure it. The type goes after the whole pattern:

```typescript
interface SearchOptions {
  text: string;
  page?: number;
  size?: number;
}

function search({ text, page = 1, size = 20 }: SearchOptions): string {
  return `?q=${encodeURIComponent(text)}&page=${page}&size=${size}`;
}

console.log(search({ text: "red pen", size: 5 }));
```

Output:
```text
?q=red%20pen&page=1&size=5
```

Do not write `{ text: string }` inside the pattern. In JavaScript that means "take `text` and call it `string`".

### Typing this

If a function uses `this`, you can declare it as a first, pretend parameter: `function show(this: Panel) {}`. It disappears in the output. The compiler then reports calls where `this` would be something else. In classes and arrow functions you rarely need it.

### Overloads

Some functions return a different type for each kind of input. A signature with unions, `parse(input: string | string[]): number | number[]`, loses that link, so every caller must check the result again. **Overloads** describe the possible calls one by one.

```typescript
function parse(input: string): number;
function parse(input: string[]): number[];
function parse(input: string | string[]): number | number[] {
  return Array.isArray(input) ? input.map(Number) : Number(input);
}

const one = parse("5"); // number
const many = parse(["5", "6"]); // number[]
console.log(one + 1, many.length);
```

Output:
```text
6 2
```

The first two lines have no body. They are what callers see. The third line is the implementation. Its own signature is hidden, and it must cover all the others. The compiler takes the first signature that fits, so put exact cases first. It checks the body only loosely, so test each overload.

An overload is chosen for the whole call. A value of the type `string | string[]` fits neither signature, unless you add one for the union. And often you need no overloads at all: optional parameters, a union parameter or two functions with two names are easier to read.

### Exercise

Write `retry(action, times)`. `action` is a function that receives the number of the attempt, starting at 1, and returns a boolean. `retry` calls it until it returns true or the attempts run out, and returns the number of calls made. An action that succeeds on the third attempt, with `times` 5, gives 3.

### Solution

```typescript
type Action = (attempt: number) => boolean;

function retry(action: Action, times: number): number {
  for (let attempt = 1; attempt <= times; attempt++) {
    if (action(attempt)) return attempt;
  }
  return times;
}

console.log(retry((attempt) => attempt === 3, 5));
console.log(retry(() => false, 2));
```

Output:
```text
3
2
```

The second call passes a function without parameters. It fits `Action`, because ignoring an argument is always safe.

### Exercise

Describe a function `first` with overloads: for a string it returns a string (the first character), and for a `number[]` it returns a `number | undefined`. `first("tea")` gives `"t"`, and `first([])` gives `undefined`.

### Solution

```typescript
function first(input: string): string;
function first(input: number[]): number | undefined;
function first(input: string | number[]): string | number | undefined {
  return typeof input === "string" ? input.charAt(0) : input[0];
}

console.log(first("tea"), first([4, 5]), first([]));
```

Output:
```text
t 4 undefined
```

`charAt` returns an empty string for empty text, so the first promise holds for every string. `input[0]` could be `undefined`, and the second signature says so.

### Key points

- Required parameters come first, then those with a default or a question mark.
- A named function type gives parameter types to every function assigned to it.
- A callback typed to return `void` may return anything, and the result is ignored.
- Overloads list the allowed calls, the first signature that fits is used, and the implementation is hidden.

### Questions

Question: What is contextual typing?
Answer: The type of an expression is taken from the place where it is used. In `names.map((name) => name.length)` the array type tells the compiler that name is a string, so the callback parameter needs no annotation.

Question: Why can you pass `(item) => list.push(item)` where a callback of type `(item: string) => void` is expected, although push returns a number?
Answer: In a function type, void means that the caller will not use the result. A function that returns something is therefore safe to use. If the type demanded undefined, the callback would be rejected.

Question: Why is a function with one parameter accepted where a function with three parameters is expected?
Answer: The caller passes three arguments, and JavaScript lets the function ignore the extra ones. So nothing can go wrong. A function that needs more arguments than it will get is rejected.

Question: What problem do function overloads solve, and why does their order matter?
Answer: They link each kind of argument to its own result type, which one signature with unions cannot do. The compiler takes the first signature that accepts the call, so a general one at the top would hide the exact ones below it.

Question: You pass a value of type `string | number` to a function with one overload for string and one for number, and it fails. Why?
Answer: Overloads are matched against the whole call. Neither signature accepts the union, and the compiler does not split it. Add a signature for the union, or narrow the value before the call.
