---
title: TypeScript
group: languages
summary: Describe your data with types, narrow them safely and build types that catch mistakes early.
aliases: TS, Typed JavaScript
---

# Basic

## Types are checked, then removed
TypeScript is JavaScript with types that are checked before the program runs. After the check, the types are erased and plain JavaScript is left. This has two results. First, types cost nothing while the program runs. Second, they cannot protect you from data that arrives at run time, such as a server reply with the wrong shape. You also cannot test `value instanceof SomeInterface`, because the interface no longer exists. Let TypeScript infer the types of local variables, and write types for function parameters and for public results.

```typescript
interface User {
  name: string;
}

function greet(user: User): string {
  return `Hello ${user.name}`;
}

const reply = JSON.parse('{"nickname": "Mina"}') as User;
console.log(greet({ name: "Omar" }));
console.log(greet(reply));
```

Output:
```text
Hello Omar
Hello undefined
```

Question: Your code compiles, but a server reply has a missing field and the program misbehaves. Why did TypeScript not catch it?
Answer: Types are checked before the program runs and then removed. TypeScript trusted the type you claimed for the reply and never looked at the real data, so outside data must be checked by code at run time.

## Interfaces and type aliases
Both can describe the shape of an object, and for that job they work almost the same way. An `interface` can be extended, and two declarations with the same name merge into one, which libraries use to let you add fields. A `type` alias can name anything: a union, a tuple, a function or an object. A simple rule is to use `interface` for object shapes that others extend and `type` for everything else, and to follow what the project already does. A `?` marks a property that may be missing, and `readonly` stops assignment at compile time only.

```typescript
interface Account {
  readonly id: number;
  email: string;
  phone?: string;
}

interface Admin extends Account {
  permissions: string[];
}

type Status = "active" | "closed";

const admin: Admin = { id: 7, email: "a@example.com", permissions: ["read"] };
const current: Status = "active";
console.log(admin.id, admin.phone?.length, current);
```

Output:
```text
7 undefined active
```

Question: What can a type alias describe that an interface cannot, and what can an interface do that an alias cannot?
Answer: An alias can name unions, tuples and other types that are not object shapes. An interface can be declared more than once, and the declarations merge into one.

## Union types and narrowing
A union such as `string | number` says the value is one of several types. Until you know which, TypeScript allows only what is valid for all of them. You find out with a normal JavaScript check: `typeof`, `in`, `instanceof`, or a comparison. TypeScript follows the check and gives the value a smaller type inside that branch. This is called narrowing. With `strictNullChecks`, a value that may be missing has `undefined` or `null` in its union, so you must handle that case. Avoid `!`, which only silences the check and can still fail at run time.

```typescript
function describe(value: string | number | undefined): string {
  if (value === undefined) return "nothing";
  if (typeof value === "number") return value.toFixed(1);
  return value.toUpperCase();
}

console.log(describe(3), describe("ok"), describe(undefined));

const found = [4, 8].find((n) => n > 5);
console.log(found === undefined ? "none" : found + 1);
```

Output:
```text
3.0 OK nothing
9
```

Question: Why does TypeScript refuse value.toUpperCase() when value is string | number, and how do you make it accept it?
Answer: The value might be a number, which has no such method. Check it first, for example with typeof value === "string". Inside that branch TypeScript narrows the type to string and allows the call.

## Prefer unknown over any
`any` switches type checking off. You can do anything with it, and it spreads silently into every value you build from it. `unknown` also accepts every value, but you must check what it is before you use it. So `unknown` is the right type for data from outside your program: parsed JSON, message payloads and caught errors. A type guard is a function that returns `value is Something` and lets you reuse a check. TypeScript trusts the guard completely, so a guard with a wrong check is as harmful as `any`.

```typescript
interface Point {
  x: number;
  y: number;
}

function isPoint(value: unknown): value is Point {
  if (typeof value !== "object" || value === null) return false;
  return "x" in value && typeof value.x === "number"
    && "y" in value && typeof value.y === "number";
}

const data: unknown = JSON.parse('{"x": 2, "y": 5}');
console.log(isPoint(data) ? data.x + data.y : "not a point");
console.log(isPoint("text"));
```

Output:
```text
7
false
```

Question: Both any and unknown accept every value. Why is unknown the better type for parsed JSON?
Answer: With unknown, the compiler makes you check the value before you use it, so wrong data is handled in one clear place. With any, there are no checks at all, and the unchecked type spreads into the rest of the code.

# Intermediate

## Generics keep types connected
A generic function has a type parameter that is filled in for each call. Its job is to connect types: what goes in decides what comes out. In the example, passing a list of users gives back a user, not `any`. You usually do not write the type yourself, because it is inferred from the arguments. Use `extends` to say what the type must support. Here `K extends keyof T` allows only real property names of the item. If a type parameter appears only once in the signature, it connects nothing, and you probably do not need a generic.

```typescript
function pluck<T, K extends keyof T>(items: T[], key: K): T[K][] {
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

Question: What does a generic function give you that a function using any does not?
Answer: It keeps the link between the input type and the output type. The caller gets an exact result type and mistakes are reported, while any would lose the type information and switch off checking.

## Discriminated unions and exhaustive checks
Give each member of a union one shared field with a different literal value, such as `kind` or `status`. Checking that field narrows the whole object, so each branch sees only its own properties. It is a much better way to describe states than one object with many optional fields, because impossible mixes such as "loading with an error" cannot be written. Add a `never` check at the end. When someone adds a new member and forgets this function, the value is no longer `never` there and the code stops compiling.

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
      return state.reason;
    default: {
      const missing: never = state;
      return missing;
    }
  }
}

console.log(show({ status: "done", items: ["a", "b"] }));
console.log(show({ status: "failed", reason: "No network" }));
```

Output:
```text
2 items
No network
```

Question: How does assigning to a never variable in the default branch help you when a new state is added later?
Answer: When every state is handled, nothing is left and the value has type never. A new unhandled state reaches that line with a real type, which cannot be assigned to never, so the compiler points at every place that needs updating.

## Utility types derive new shapes
Write each shape once and build the others from it, so they cannot drift apart. `Partial<T>` makes every property optional, `Pick` and `Omit` choose properties, `Record<K, V>` describes an object with known keys, `ReturnType` reads what a function returns, and `Awaited` unwraps a promise. `Record` with a union of keys also makes you list every key. Keep in mind that these change types only. A value of type `Omit<User, "password">` may still carry a password at run time if you passed the full object, so remove the field in code before you send it out.

```typescript
interface User {
  id: number;
  name: string;
  password: string;
}
type PublicUser = Omit<User, "password">;
type UserUpdate = Partial<Pick<User, "name" | "password">>;

const stored: User = { id: 1, name: "Mina", password: "made-up" };
const typedOnly: PublicUser = stored;
console.log(Object.keys(typedOnly).length);

const { password, ...safe } = stored;
const update: UserUpdate = { name: "Lena" };
console.log({ ...safe, ...update });
```

Output:
```text
3
{ id: 1, name: 'Lena' }
```

Question: You return a full user object from a function typed as Omit<User, "password">. Is the password safe from the caller? Explain.
Answer: No. Omit changes only the type, and types are gone at run time. The object still has the password and would be sent if you serialize it, so you must build a new object without that field.

## Structural typing and extra properties
TypeScript compares types by shape, not by name. If an object has all the required properties with fitting types, it is accepted, even when it was declared as something else. This suits JavaScript, where many objects are written in place. There is one stricter rule: when you write an object literal directly where a type is expected, unknown properties are an error, because they are probably typing mistakes. Assign the object to a variable first and that check does not run. Shape matching also means a user id and an order id are the same type when both are `number`. A small marker property, called a brand, can keep them apart.

```typescript
interface HasName {
  name: string;
}
const hello = (item: HasName) => `Hello ${item.name}`;

const city = { name: "Oslo", population: 700_000 };
console.log(hello(city));
// @ts-expect-error A literal written here may not have extra properties.
console.log(hello({ name: "Oslo", population: 700_000 }));

type UserId = number & { readonly brand: "UserId" };
const toUserId = (id: number) => id as UserId;
const load = (id: UserId) => `user ${id}`;
console.log(load(toUserId(5)));
// load(5) does not compile: a plain number has no brand.
```

Output:
```text
Hello Oslo
Hello Oslo
user 5
```

Question: Two types have the same properties and different names. Can you pass one where the other is expected, and why?
Answer: Yes. TypeScript uses structural typing, so it compares the properties and ignores the names. If two values must not be mixed up, add something that differs in the type, such as a brand.

# Advanced

## Conditional types and infer
A conditional type picks one of two types with a test: `T extends Shape ? A : B`. With `infer` you name a part of the matched type and use it in the result, which is how helpers such as `ReturnType` are written. When `T` is a plain type parameter and you pass a union, the test runs on each member separately and the results are joined. This is called distribution. It is useful for filtering a union, and surprising when you did not want it. Wrap both sides in square brackets to test the union as a whole. Reach for these types in shared helpers, not in everyday code, because they are hard to read and give long error messages.

```typescript
type Unwrap<T> = T extends Promise<infer Inner> ? Inner : T;
type A = Unwrap<Promise<string>>; // string
type B = Unwrap<number>; // number

type ToArray<T> = T extends unknown ? T[] : never;
type C = ToArray<string | number>; // string[] | number[]

type ToOneArray<T> = [T] extends [unknown] ? T[] : never;
type D = ToOneArray<string | number>; // (string | number)[]
```

Question: What does it mean that a conditional type distributes over a union, and how do you stop it?
Answer: When you pass a union for a plain type parameter, the condition is applied to each member on its own and the results form a new union. Wrap both sides of extends in square brackets to test the whole union at once.

## Mapped types and key remapping
A mapped type builds an object type by going through a set of keys: `{ [K in keyof T]: ... }`. You can change each value type, add or remove `readonly` and `?`, and rename keys with `as`. Mapping a key to `never` drops it. Together with template literal types, this can describe patterns such as a getter for every field. The benefit is that one source type drives the rest, so adding a field updates every derived type. The cost is reading effort and slower editor checks on very large types. If a plain interface with five lines says the same thing, write the interface.

```typescript
type Getters<T> = {
  [K in keyof T & string as `get${Capitalize<K>}`]: () => T[K];
};
type OnlyStrings<T> = {
  [K in keyof T as T[K] extends string ? K : never]: T[K];
};

interface Book {
  title: string;
  pages: number;
}

const getters: Getters<Book> = {
  getTitle: () => "Maps",
  getPages: () => 210,
};
const texts: OnlyStrings<Book> = { title: "Maps" };
console.log(getters.getTitle(), getters.getPages(), Object.keys(texts));
```

Output:
```text
Maps 210 [ 'title' ]
```

Question: What is the main benefit of deriving a type with a mapped type instead of writing a second interface by hand?
Answer: The derived type follows its source. When a field is added, removed or changed, the derived type changes too, and code that no longer fits stops compiling, so the two shapes cannot drift apart.

## Variance and where checks have gaps
Variance says when a `Box<Dog>` can stand in for a `Box<Animal>`. Values you read are covariant: a producer of dogs is a fine producer of animals. Function parameters go the other way: a handler of any animal can handle dogs, but a handler that needs a dog cannot accept every animal. `strictFunctionTypes` checks this for function type properties, yet methods written in the short form are still checked loosely. Mutable arrays are also treated as covariant, which is convenient and not fully safe. Accept `readonly Animal[]` when you only read, and write callbacks as property function types.

```typescript
interface Animal {
  name: string;
}
interface Dog extends Animal {
  bark: () => string;
}
type Handler<T> = (value: T) => void;

const showName: Handler<Animal> = (animal) => console.log(animal.name);
const forDogs: Handler<Dog> = showName;
forDogs({ name: "Rex", bark: () => "woof" });

const dogs: Dog[] = [];
const animals: Animal[] = dogs; // Allowed, but not safe.
animals.push({ name: "Tom" });
console.log(typeof dogs[0].bark);
```

Output:
```text
Rex
undefined
```

Question: Why can a function that handles any Animal be used where a handler of Dog is expected, but not the other way round?
Answer: A Dog handler is only called with dogs, and every dog is an animal, so the general function can cope. A function that needs a Dog could be given another animal without the dog's own members, so the reverse is unsafe.

## Keeping type checking fast in large projects
In a large codebase, slow type checks hurt editors and builds. First measure with `tsc --extendedDiagnostics` or a trace. Common fixes are `incremental` builds, `skipLibCheck` to skip checking declaration files, and project references that split the code into parts with clear borders. Many teams let a fast tool strip the types and run `tsc --noEmit` as a separate check. Then turn on `isolatedModules`, since such tools see one file at a time. Remember that a tool that only strips types reports no type errors, so the separate check must run in your pipeline. In the code itself, name large types, write return types on exported functions and avoid huge unions.

```json
{
  "compilerOptions": {
    "strict": true,
    "incremental": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "noEmit": true
  }
}
```

Question: Your bundler builds TypeScript very quickly and the build passes, yet a type error reaches the main branch. What went wrong?
Answer: The bundler only strips types from each file and does not check them. You need a separate step, such as tsc --noEmit, that must pass before code is merged.
