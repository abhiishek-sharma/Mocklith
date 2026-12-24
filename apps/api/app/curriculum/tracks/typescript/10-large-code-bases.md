---
title: TypeScript in large code bases
level: advanced
---

## Variance and the gaps in the type system
Is a list of dogs also a list of animals? Can a function that handles dogs be used where one that handles animals is expected? **Variance** answers such questions. It says how the relation between two types carries over to types built from them.

Take `Dog extends Animal`, so every dog is an animal.

- Something that **gives** you a dog also gives you an animal. The relation goes in the same direction. This is **covariance**.
- Something that **receives** an animal can also receive a dog. The relation is turned around. This is **contravariance**.

```typescript
interface Animal {
  name: string;
}
interface Dog extends Animal {
  bark: () => string;
}
type Source<T> = () => T;
type Handler<T> = (value: T) => void;

const rex: Dog = { name: "Rex", bark: () => "woof" };
const giveDog: Source<Dog> = () => rex;
const giveAnimal: Source<Animal> = giveDog; // fine: covariant

const showName: Handler<Animal> = (animal) => console.log(animal.name);
const forDogs: Handler<Dog> = showName; // fine: contravariant
forDogs(rex);

const makeBark: Handler<Dog> = (dog) => console.log(dog.bark());
// @ts-expect-error The caller may pass an animal that cannot bark.
const forAnimals: Handler<Animal> = makeBark;
console.log(giveAnimal().name, typeof forAnimals);
```

Output:
```text
Rex
Rex function
```

The rejected line is the one to remember. If it were allowed, someone could call `forAnimals({ name: "Tom" })`, and `dog.bark` would not exist.

If a type both gives and receives `T`, for example an object with a getter and a setter, neither direction is safe. Then it is **invariant**: only exactly the same type fits.

| Where T appears | Variance | `X<Dog>` usable as `X<Animal>`? |
|---|---|---|
| result, readonly property | covariant | yes |
| function parameter | contravariant | no, but the reverse is |
| both | invariant | no |

The compiler works this out by itself. You can state it in a generic type with `in` and `out`, as in `interface Source<out T>`. That is documentation which is checked, and it is rarely needed.

### Gap one: methods

The strict check for parameters, `strictFunctionTypes`, applies to function types written as properties. It does **not** apply to members written in method form.

```typescript
interface Animal { name: string }
interface Dog extends Animal { bark: () => string }

interface Loose { handle(dog: Dog): void } // method form
interface Strict { handle: (dog: Dog) => void } // property form

const loose: Loose = { handle: (dog) => void dog.bark() };
const wide: { handle(animal: Animal): void } = loose; // allowed, unsafe

const strict: Strict = { handle: (dog) => void dog.bark() };
// @ts-expect-error The property form is checked.
const wideStrict: { handle: (animal: Animal) => void } = strict;
console.log(typeof wide.handle, typeof wideStrict.handle);
```

Output:
```text
function function
```

The gap exists on purpose. With the strict rule for methods, `Dog[]` would not be usable as `Animal[]`, because `push` receives an item. For your own callbacks, write the property form and get the real check.

### Gap two: mutable arrays

```typescript
interface Animal { name: string }
interface Dog extends Animal { bark: () => string }

const dogs: Dog[] = [];
const animals: Animal[] = dogs; // allowed, not safe
animals.push({ name: "Tom" });
console.log(typeof dogs[0]?.bark);
```

Output:
```text
undefined
```

A cat is now in the list of dogs. Accept `readonly Animal[]` in functions that only read. It says what you mean, and it closes this door.

### The other known gaps

The type system is not **sound**: a program can pass the check and still have a value of the wrong type. The places are known.

- `any`, `as` and `!` are claims that you make.
- A type guard with a wrong test makes a false claim.
- An index read beyond the end, without `noUncheckedIndexedAccess`.
- Declaration files that do not match the JavaScript.
- Data from outside that nobody checked.
- An object that is changed through a second name with a wider type.

The designers accept these gaps, so that common JavaScript stays easy to write. Your job is to know them, and to put checks and tests where they matter.

### Exercise

`type Compare<T> = (a: T, b: T) => number`. You have `byName: Compare<Animal>` and `byBark: Compare<Dog>`. Which one can sort a `Dog[]`, and which one an `Animal[]`?

### Solution

`byName` can sort both. It needs only a name, and every dog has one, so `Compare<Animal>` is usable as `Compare<Dog>`. `byBark` can sort only dogs, because an animal in an `Animal[]` may not bark. `T` appears in parameters only, so `Compare` is contravariant.

### Key points

- Results are covariant, parameters are contravariant, and types that do both are invariant.
- A handler of a general type can stand in for a handler of a special type, not the reverse.
- Methods in short form and mutable arrays are checked loosely, on purpose.
- The type system has known gaps, so checks at the border and tests stay necessary.

### Questions

Question: Why can a function that handles any Animal be used where a handler of Dog is expected, but not the other way round?
Answer: A Dog handler is only called with dogs, and every dog is an animal, so the general function can cope. A function that needs a Dog could be given another animal without the dog's own members, so the reverse is unsafe.

Question: What is the difference between `handle(x: Dog): void` and `handle: (x: Dog) => void` in an interface?
Answer: With strictFunctionTypes, parameters of the property form are checked contravariantly. The method form is checked loosely, so an unsafe assignment can pass. For callbacks, prefer the property form.

Question: Is TypeScript's type system sound?
Answer: No, and that is a deliberate choice. Assertions, any, wrong guards, unchecked index reads and mutable arrays used through a wider type can all lead to values that do not match their type. Strict options and checks at the border reduce the risk.

## Migrate a JavaScript project
Rewriting a working program in one step is risky and stops all other work. TypeScript was made for a gradual move: JavaScript and TypeScript files can live in one project for as long as you need.

### Step 1: let the compiler read the project

Add TypeScript and a `tsconfig.json` that accepts JavaScript and changes nothing about how the program is built.

```json
{
  "compilerOptions": {
    "allowJs": true,
    "checkJs": false,
    "strict": false,
    "noEmit": true,
    "target": "es2023",
    "module": "nodenext",
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

Run `npx tsc` in the build from the first day. It finds almost nothing yet, but from now on nothing can get worse.

### Step 2: check JavaScript files

You can get types without renaming a file. `// @ts-check` at the top turns on checking for one file, and **JSDoc** comments carry the types:

```javascript
// @ts-check

/**
 * @typedef {{ name: string, price: number }} Product
 */

/**
 * @param {Product[]} products
 * @param {number} [limit]
 * @returns {string[]}
 */
export function cheapNames(products, limit = 10) {
  return products.filter((p) => p.price < limit).map((p) => p.name);
}

console.log(cheapNames([{ name: "Pen", price: 2 }, { name: "Desk", price: 90 }]));
```

Output:
```text
[ 'Pen' ]
```

`@typedef` names a type, and square brackets mark an optional parameter. The checker treats this file nearly like TypeScript. Some projects stop here on purpose, because their code then needs no build step.

### Step 3: rename files, from the leaves up

Begin with files that import nothing of your own: helpers, constants, models. Then take the files that use them. If you begin at the top, everything below is still untyped, and you type the same things twice.

For each file: rename it, fix the errors, change nothing else. A rename that also improves the logic is impossible to review. Use `git mv`, and make the rename a commit of its own, so the history of the file stays readable.

### Step 4: remove any, then turn on strict

Turn on `noImplicitAny`, then `strictNullChecks`, then the rest of `strict`, and keep the build clean after each one. For a very large project, use a second config with `strict: true` that lists only the folders that are already clean, and run both. The list grows until it covers everything.

### What to do with difficult places

| Problem | Way out |
|---|---|
| Package without types | a small `declare module` with what you use |
| Object that is filled step by step | build it at once, or use a type for each stage |
| Function that takes "anything" | a union, overloads, or two functions |
| Properties added at run time | a `Map` or a `Record` |
| You cannot solve it today | `// @ts-expect-error` with a reason, not `any` |

```typescript
interface Order {
  id: number;
  total: number;
}

// before: const order = {}; order.id = 1; order.total = 9;
const total = [4, 5].reduce((sum, n) => sum + n, 0);
const order: Order = { id: 1, total };
console.log(order);
```

Output:
```text
{ id: 1, total: 9 }
```

Count the `any` and the expected errors in the build, and let the number only go down.

### Lint rules that use types

The compiler checks types. A **linter** checks habits. With type information, it finds mistakes that the compiler allows. These rules exist in the common lint plugin for TypeScript, and they are worth the extra time:

| Rule | What it finds |
|---|---|
| `no-floating-promises` | a promise that nobody awaits or handles |
| `no-misused-promises` | an async function where a plain callback is expected |
| `no-unsafe-assignment` and its family | an `any` that spreads |
| `switch-exhaustiveness-check` | a switch over a union with a missing case |
| `no-unnecessary-condition` | a check that is always true according to the types |
| `consistent-type-imports` | a type imported without `type` |

Leave the formatting of code to a formatter, and do not repeat with a linter what the compiler already reports.

### What you will find

Expect real bugs. The usual ones are a misspelled property that was always `undefined`, a missing `await`, a function called with its arguments in the wrong order, and a case that returns nothing. Write them down. They are the best argument for finishing the work.

### Exercise

Your team wants to migrate 400 files. Someone proposes to rename all files in one weekend with a script and to put `// @ts-nocheck` on top of each. Give one advantage and two problems, and propose a better plan.

### Solution

The advantage is that the build is on TypeScript at once, and new files can be strict. The first problem is that nothing is checked, while the file names claim the opposite. The second is that every open branch gets conflicts, and the comments tend to stay for years. A better plan: turn on `allowJs` now, demand TypeScript for new files, move old files from the leaves up whenever they are touched, and show the number of remaining JavaScript files in the build.

### Key points

- `allowJs` lets both languages live in one project, and `// @ts-check` with JSDoc checks JavaScript files.
- Move files from the leaves up, and keep renames apart from changes in behavior.
- Turn on the strict options one at a time, and never let the number of `any` grow.
- Type-aware lint rules find mistakes that the compiler allows, such as forgotten promises.

### Questions

Question: How would you move a large JavaScript project to TypeScript?
Answer: Step by step. First add tsc with allowJs to the build. Then convert files that have no own imports, then the ones that use them, without changing behavior. Turn on the strict options one after the other, and count the remaining any so that the number only falls.

Question: What can JSDoc comments do for you without any TypeScript file?
Answer: With checkJs or a ts-check comment, the compiler reads types from JSDoc and checks the JavaScript file. You get errors, completion and even declaration files, and no build step is needed.

Question: Which mistakes does a type-aware linter find that tsc does not?
Answer: Promises that are neither awaited nor handled, async callbacks where the result is ignored, any values that spread, and conditions that are always true. tsc accepts all of these, because they are legal code.

## Test the code and test the types
Types remove one group of tests: you need not test that a function rejects a number where text is expected, because such a call does not compile. The rest stays. You still test behavior, and in a library you also test the types themselves.

### Tests for behavior

Node has a test runner built in. Tests are normal TypeScript files:

```typescript
import assert from "node:assert/strict";
import { test } from "node:test";

function slug(text: string): string {
  return text.trim().toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
}

test("slug joins words with a dash", () => {
  assert.equal(slug(" Red Pen "), "red-pen");
});

test("slug replaces a group of symbols once", () => {
  assert.equal(slug("a & b"), "a-b");
});
```

Run them with `node --test`. Other popular runners look similar, with `expect(value).toBe(...)`. Whatever you use, remember that most runners strip types without checking them. So run `tsc --noEmit` over the test files too, or a test can call a function that no longer exists in that form and fail with a confusing message.

### Test doubles with types

A test often needs an object that has thirty members, and the code under test uses two. Do not build all thirty, and do not write `as any`. Let the function ask for less:

```typescript
interface Mailer {
  send(to: string, text: string): Promise<void>;
}

async function remind(names: string[], mailer: Pick<Mailer, "send">) {
  for (const name of names) await mailer.send(name, "Please pay");
  return names.length;
}

const sent: string[] = [];
const count = await remind(["Mina", "Omar"], {
  send: async (to) => void sent.push(to),
});
console.log(count, sent);
```

Output:
```text
2 [ 'Mina', 'Omar' ]
```

A narrow parameter type makes the test simple, and it documents what the function really needs. For complete objects, write a builder with defaults: `makeUser({ name: "Mina" })`, typed as `(changes: Partial<User> = {}) => User`. When a field is added to `User`, only the builder has to change.

### Tests for types

If you publish generic functions or utility types, a change can break the types while all behavior tests stay green. For example, a result might become `any`, and nothing fails. Type tests run during the type check.

The first tool is `// @ts-expect-error`. It fails the build when the next line has **no** error:

```typescript
function pick<T, K extends keyof T>(source: T, key: K): T[K] {
  return source[key];
}

const book = { title: "Maps", pages: 210 };
// @ts-expect-error There is no such key.
pick(book, "author");
console.log(pick(book, "pages"));
```

Output:
```text
210
```

If somebody widens the parameter to `string`, the wrong call becomes legal, and the comment itself is reported. Keep the line below it short: the comment accepts **any** error there, also a typing mistake.

The second tool compares two types exactly:

```typescript
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Expect<T extends true> = T;

type ItemOf<T> = T extends readonly (infer Item)[] ? Item : never;

type Tests = [
  Expect<Equal<ItemOf<string[]>, string>>,
  Expect<Equal<ItemOf<[1, 2]>, 1 | 2>>,
  Expect<Equal<ItemOf<never>, never>>,
  // @ts-expect-error any is not string
  Expect<Equal<any, string>>,
];
const passed: Tests["length"] = 4;
console.log(passed);
```

Output:
```text
4
```

Why this strange form of `Equal`? A simple version, `A extends B ? B extends A ? true : false : false`, says that `any` equals everything, and it distributes over unions. The form above asks the compiler whether two generic functions are identical, which it answers strictly, so `any` is found. You need not invent it. Test runners offer the same as `expectTypeOf(value).toEqualTypeOf<string>()`. It is enough to know why the simple version fails.

### What to test where

| Part of the program | Useful test |
|---|---|
| Business rules, calculations | behavior tests, always |
| Parsers and type guards | behavior tests with wrong input |
| A plain typed helper | behavior tests, the types check themselves |
| Generic library functions | behavior tests and type tests |
| Code with `as` inside | behavior tests, because the types prove nothing there |

### Exercise

Write a type test for `Partial` on one level: `Partial<{ a: number; b: { c: string } }>` keeps `c` required. Use `Equal` and `Expect`.

### Solution

```typescript
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Expect<T extends true> = T;

type Input = { a: number; b: { c: string } };
type Tests = [
  Expect<Equal<Partial<Input>, { a?: number; b?: { c: string } }>>,
  Expect<Equal<NonNullable<Partial<Input>["b"]>, { c: string }>>,
];
const count: Tests["length"] = 2;
console.log(count);
```

Output:
```text
2
```

The program prints a number only to show that it ran. The real test happened before, when the file was compiled.

### Key points

- Types replace tests about wrong shapes, not tests about behavior.
- Test runners usually do not check types, so run `tsc --noEmit` over tests as well.
- Ask for narrow parameter types, and test doubles become small and honest.
- `@ts-expect-error` and an exact `Equal` test the types of a library.

### Questions

Question: How do you test that a call must not compile?
Answer: Put `// @ts-expect-error` above it. If the call starts to compile, the unused comment becomes an error itself and the check fails. Keep the line minimal, because the comment accepts any error on it.

Question: Why is `A extends B` and `B extends A` not a good test for equal types?
Answer: any is assignable in both directions, so the test says that any equals everything. It also distributes over unions and ignores details such as readonly. The usual Equal helper compares two generic functions, which the compiler does strictly.

Question: Your tests pass, but production code has a type error. How can that be?
Answer: The test runner strips types and does not check them, so the tests run on code that does not pass tsc. Add tsc --noEmit as its own step for sources and tests.

## Compiler speed, project references and publishing
In a small project the check takes a second. In a large one it can take a minute, and the editor answers slowly on every key. Speed is then a real cost for the team. Measure first, since the cause is often one single place.

### Measure

```bash
npx tsc --noEmit --extendedDiagnostics
npx tsc --noEmit --generateTrace trace
```

The first command prints times and counts. Look at four of them:

| Line | If it is large |
|---|---|
| Files | too many files are loaded: check `include`, `types` and barrels |
| Parse time, Bind time | many or very large files |
| Check time | expensive types |
| Memory used | very large types or generated files |

The second writes a trace that you can open in the profiler of a browser. It shows which file and which expression took the time.

### Usual fixes

1. `"incremental": true` stores the result in a file, and the next run checks only what changed.
2. `"skipLibCheck": true` skips the inside of declaration files.
3. Load less. Exclude build output and generated files, and import from the module that has the thing and not from a barrel that loads a whole folder.
4. Write return types on exported functions, mainly on large ones. The compiler then need not work out the body when another file asks.
5. Name large types. An interface that extends others is stored once, while a long intersection may be worked out again in many places.
6. Avoid unions with thousands of members and deep recursive types. Comparing two unions of size n can take n times n steps.

Also keep checking and building apart. A fast tool strips the types and builds in moments, and `tsc --noEmit` runs next to it. Such tools see one file at a time, so turn on `isolatedModules`.

> TypeScript 6.0 is the last line of the compiler that is itself written in JavaScript. The next major version is a native rewrite with the same type rules and a much faster check. Clean options and code without deprecated settings make that move easy.

### Project references

When a repository has several parts, for example `shared`, `server` and `web`, one large check wastes time, and nothing stops `shared` from importing `server`. **Project references** split it. Each part has its own config:

```json
{
  "compilerOptions": {
    "composite": true,
    "rootDir": "src",
    "outDir": "dist"
  },
  "references": [{ "path": "../shared" }],
  "include": ["src"]
}
```

`composite` demands declaration files and a complete `include`. `references` lists the parts that this one may use. `npx tsc --build` (short: `tsc -b`) builds them in the right order and skips the ones that did not change. A part reads only the **declaration files** of the parts it uses, and not their sources, which is why it is faster. The option `isolatedDeclarations` goes one step further: exports must carry enough type annotations that declarations can be produced from one file alone, so other tools can create them in parallel.

### Publish a typed package

A library should deliver JavaScript and declarations, not TypeScript sources. The important fields in `package.json` are these:

```json
{
  "name": "@example/money",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "files": ["dist"],
  "scripts": { "prepack": "tsc" }
}
```

- `exports` lists what users may import. Everything else is private. `types` must stand first, because conditions are read from top to bottom.
- `files` limits what is published.
- Packages whose types appear in your declarations must be `dependencies` or `peerDependencies`. If your `.d.ts` imports a type from a package that is only a development dependency, users get errors or `any`.

Before you publish, run `npm pack` and install the resulting file in an empty project. Import it there and check the types. That finds nearly all mistakes in `exports`.

Types are part of your public API. A new required parameter, a removed member or a narrower argument type breaks users at compile time, so it needs a new major version. Adding a member to a union that you **return** can also break them, since their exhaustive switches stop compiling.

### Exercise

`--extendedDiagnostics` shows 9,000 files, although your `src` has 300. Name two likely causes and how you would find the right one.

### Solution

One cause is a missing or wide `include`, so that `dist`, generated code or another package is checked too. Another is imports that pull in a lot, such as a barrel of a large package, or global `types` that load many packages. Run `npx tsc --noEmit --explainFiles`. It says for each file why it was loaded, and a look at the folders with the most files leads to the cause.

### Key points

- Measure with `--extendedDiagnostics` before you change anything.
- `incremental`, `skipLibCheck`, fewer loaded files and explicit return types help most.
- Project references check parts against declaration files and are built with `tsc --build`.
- A package publishes JavaScript with declarations, and a change of types can be a breaking change.

### Questions

Question: Type checking has become slow. What do you do?
Answer: Measure with extendedDiagnostics and look at the number of files and the check time. Too many files point to include, types or barrels. A long check time points to expensive types, which a trace can find. Then use incremental builds, explicit return types and simpler types where it hurts.

Question: What do project references give you?
Answer: They split a repository into parts with declared dependencies. Each part is checked against the declaration files of the others, and tsc --build rebuilds only what changed. They also stop imports in the wrong direction.

Question: Your bundler builds TypeScript and the build passes, yet a type error reaches the main branch. What went wrong?
Answer: The bundler only strips types from each file and does not check them. You need a separate step, such as tsc --noEmit, that must pass before code is merged.

Question: Can a change in types alone be a breaking change?
Answer: Yes. If a parameter type becomes narrower, or a returned union gets a new member, the code of users can stop compiling although the JavaScript is the same. Treat exported types as part of the API and raise the major version.
