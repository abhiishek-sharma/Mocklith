---
title: Modules, declarations and configuration
level: intermediate
---

## Modules and type only imports
As soon as a program has more than one file, each file must say what it offers and what it needs. TypeScript uses the module syntax of JavaScript, `export` and `import`, and lets you export types in the same way.

```typescript
// src/price.ts
export interface Price {
  amount: number;
  currency: string;
}

export function format(price: Price): string {
  return `${price.amount} ${price.currency}`;
}
```

```text
// src/main.ts
import { format, type Price } from "./price.js";

const price: Price = { amount: 5, currency: "EUR" };
console.log(format(price));
```

A file with at least one `import` or `export` at the top level is a **module**, and its names are private to it. A file without any is a **script**, and its names are global for the whole project. That is the cause of odd errors such as "Cannot redeclare block-scoped variable 'name'" in a new file. Add an `export {}`, or set `moduleDetection` to `force`.

### Why the path ends in .js

In the example the import says `./price.js`, but the file is `price.ts`. The compiler does not change import paths. It writes them to the output as they are, and in the output the file is really called `price.js`. Node demands the full name with its extension, so you write the name that will exist at run time. TypeScript knows that the `.ts` file belongs to it.

If you run the TypeScript files directly, the import must say `./price.ts`. For that there is the option `allowImportingTsExtensions`, and `rewriteRelativeImportExtensions` changes `.ts` to `.js` when `tsc` writes the output. If a bundler builds your program, set `moduleResolution` to `bundler`, and you may leave the extension out.

### Types disappear, so imports of types can too

`Price` does not exist at run time. After type erasure, an import of it has nothing left to import. Write `import type`, or `type` in front of the name, to say so:

```typescript
import type { IncomingMessage } from "node:http";
import { createServer, type ServerResponse } from "node:http";

type Handler = (request: IncomingMessage, response: ServerResponse) => void;
const handler: Handler = (_request, response) => response.end("ok");
console.log(typeof createServer, handler.length);
```

Output:
```text
function 2
```

Why does it matter? The compiler sees the whole project and could drop unused imports by itself. Tools that work on one file at a time cannot know whether `Price` is a type or a value. If they keep the import, the program fails to start, with a message that the module has no export named `Price`. Set the option `verbatimModuleSyntax`: then every import without `type` stays in the output exactly as you wrote it, and the compiler demands `type` where it is needed.

The same goes for exporting a type again: `export type { Price } from "./price.js"`.

### Default exports and index files

A module may have one `export default`. The importer chooses its name, so the same thing can have a different name in each file, and automatic renaming works less well. Many teams use named exports only, except where a framework requires a default.

An `index.ts` that exports everything of a folder again is called a **barrel**. It makes imports short. It can also create import circles, and it forces tools to load every file of the folder to reach one name. Use one at the public border of a package, not in every folder.

### Import circles

If `a.ts` imports `b.ts` and `b.ts` imports `a.ts`, one of them starts before the other has finished, and it may see a value that is not ready yet. Circles that consist only of `import type` do no harm, because nothing is left of them at run time. If a real circle appears, move the shared part into a third file.

### CommonJS

Older Node code uses `require` and `module.exports`. Whether a `.ts` file becomes an ES module or a CommonJS module depends, under `nodenext`, on the `"type"` field in the nearest `package.json`. The endings `.mts` and `.cts` decide it for one file. `esModuleInterop` makes default imports from CommonJS packages behave as you expect. It is on by default for the modern module settings.

### Exercise

A build with a fast single-file tool succeeds, but the program stops at start with `The requested module './user.js' does not provide an export named 'User'`. `User` is an interface. Explain, and give the fix and the setting that prevents it.

### Solution

The tool sees only one file, so it could not know that `User` is a type, and it kept the import. At run time, no such export exists. Write `import type { User } from "./user.js"`. With `verbatimModuleSyntax` on, the compiler reports every import of a type that lacks the word `type`, so it cannot happen again.

### Key points

- Each file with an import or export is a module with its own names.
- Import paths are not changed, so with Node modules you write the `.js` name of the output.
- Use `import type` for types, and turn on `verbatimModuleSyntax` to enforce it.
- Avoid barrels inside a package, and break real import circles with a third file.

### Questions

Question: Why do you import "./price.js" when the file is called price.ts?
Answer: TypeScript writes import paths unchanged into the JavaScript output, and there the file is price.js. Node needs the exact file name. The compiler maps the .js name to the .ts source while it checks.

Question: What is `import type` for?
Answer: It marks an import that is used only for types and is removed completely from the output. Tools that handle one file at a time need this information, and it also avoids loading a module, or creating an import circle, only for a type.

Question: What is the difference between a module and a script in TypeScript?
Answer: A file with a top level import or export is a module, and its names are local. A file without them is a script whose declarations are global, so two such files can clash. The setting moduleDetection: force treats every file as a module.

## Declaration files and module augmentation
Most npm packages contain JavaScript. Your compiler still knows what their functions take and return. That information comes from **declaration files**, which end in `.d.ts`. They contain types and no code.

```typescript
// what a file such as slug.d.ts contains
export interface SlugOptions {
  separator?: string;
}
export declare function slug(text: string, options?: SlugOptions): string;
export declare const version: string;
```

`declare` means "this exists somewhere at run time, and here is its type". There are no function bodies, because the real code is in `slug.js` next to it.

### Where types come from

1. **The package brings its own.** Its `package.json` points to a declaration file. You do nothing.
2. **A separate types package.** For a package `slug` without types, somebody may have written `@types/slug`. Install it as a development dependency. The name for a scoped package `@shop/slug` is `@types/shop__slug`.
3. **Nobody wrote any.** You get error TS7016, "Could not find a declaration file for module". Then you write a small one yourself.

A types package describes a certain version. If the package is at version 4 and its types at version 2, the types may promise functions that no longer exist. Keep the major versions equal, and remember that these types are written by hand and can be wrong.

### Write a declaration for an untyped package

Create a file such as `types/slug.d.ts` inside your project, and make sure that `include` covers it.

```typescript
declare module "slug" {
  export function slug(text: string): string;
}
```

Describe only what you use. A short and correct description beats a long guess. If you are in a hurry, `declare module "slug";` alone makes everything from that package `any`. It works, and it switches off all checks for it, so leave a note to replace it.

### Make declarations for your own package

If other projects use your code, let the compiler write the files. With `"declaration": true`, `tsc` creates a `.d.ts` next to each `.js`. Add `"declarationMap": true`, and "go to definition" in an editor leads to your TypeScript source and not to the declaration.

This code:

```typescript
export function total(prices: readonly number[], tax = 0.2) {
  const sum = prices.reduce((all, price) => all + price, 0);
  return { sum, withTax: sum * (1 + tax) };
}
```

produces this declaration:

```typescript
export declare function total(prices: readonly number[], tax?: number): {
  sum: number;
  withTax: number;
};
```

### Common problems

| Sign | Likely cause |
|---|---|
| TS7016, no declaration file | no types: install `@types/...` or write a `declare module` |
| TS2688, cannot find type definition file | the `types` option names a package that is not installed |
| TS2591 or TS2580, cannot find name 'process' | Node types are missing, or `types` does not list `node` |
| Errors inside `node_modules` | two packages disagree about types: `skipLibCheck` hides it |
| `describe` is unknown in tests | the test tool's types are not listed in `types` |

`types` in `tsconfig.json` lists the packages whose **global** names are loaded. Since TypeScript 6.0, its default is an empty list, so global types such as those of Node must be named. Packages that you import are found without it.

> A `.d.ts` file is not checked against the JavaScript. If the two differ, you have a lie that compiles. Write `.ts` files for your own code and let the compiler create the declarations.

### Add to types that are not yours

A framework gives you a request object, your login code puts a user id on it, and TypeScript says that no such property exists. Interfaces merge, so you can add to one by declaring it again **in the scope of its module**. This is **module augmentation**:

```typescript
import "node:http";

declare module "node:http" {
  interface IncomingMessage {
    userId?: number;
  }
}
```

The file must be a module, so it needs an `import` or `export`. In a file without one, `declare module` defines the whole module from scratch and hides the real types. Also use the name of the module in which the interface was first declared, and make sure that `include` covers the file. You can add members this way, but you cannot change existing ones or add to a `type` alias.

For global names, write `declare global { ... }` inside a module: `interface Window { appVersion?: string }` for a browser global, or `var requestCount: number` for a property of `globalThis`. It creates only the type, not the value. Use all of this only where a framework is made for it, because such additions are visible in every file and nobody sees where they came from.

### Exercise

Your project uses a package `tiny-id` that has no types. You call `makeId(8)`, which returns a string, and you read a constant `alphabet`. Write the declaration file. Then say what happens when you call `makeId("8")`.

### Solution

```typescript
declare module "tiny-id" {
  export function makeId(length: number): string;
  export const alphabet: string;
}
```

`makeId("8")` is now an error, because the declaration demands a number. Before, with an untyped import, strict mode would have reported the import itself, and with `declare module "tiny-id";` the wrong call would have passed.

### Exercise

A project uses an installed package called `web-frame`. A developer writes a file `types/web-frame.d.ts` with only `declare module "web-frame" { interface Req { userId?: number } }`. Now every other import from `web-frame`, such as `serve`, is an error. What happened?

### Solution

The file has no `import` or `export`, so it is a script and not a module. There, `declare module` defines a whole new module, which contains only this one interface, and it takes the place of the real types. Add `import "web-frame"` or `export {}` at the top. Then the block adds to the existing module.

### Key points

- A `.d.ts` file holds only types and describes JavaScript that exists elsewhere.
- Types come from the package itself, from `@types/...` or from your own `declare module`.
- Let the compiler create the declarations of your own code with `declaration: true`.
- `declare module "x"` inside a module adds to the types of x, and in a script it replaces them.

### Questions

Question: What is a declaration file, and why does it exist?
Answer: It is a file ending in .d.ts that contains only types. It describes the shape of JavaScript code, so that TypeScript can check code that uses it. The JavaScript and the types can be shipped together or in separate packages.

Question: You install a JavaScript package and get "Could not find a declaration file". What are your options?
Answer: First look for an @types package. If there is none, write a short declare module with the functions that you use. As a last resort, declare the module without a body, which makes it any, and note that this must be improved.

Question: Can the types of a library be wrong?
Answer: Yes. Hand written declarations are not checked against the JavaScript, and a types package may belong to another version. If the behavior differs from the types, look at the real code and check values at the border.

Question: How do you add a `user` property to the request type of a web framework?
Answer: With module augmentation. In a file that is a module, write `declare module "framework"` and declare the same interface with the extra property, usually optional. The two declarations merge. The name must be the module that originally declares the interface.

## The tsconfig options and strict mode
A `tsconfig.json` tells the compiler which files belong to the project, what to check, and what to write. There are more than a hundred options, and a good setup needs about fifteen.

### Which files?

`include` lists folders or patterns, and `exclude` removes some of them again. `files` names single files. A file that is imported by an included file is checked as well, even if `exclude` matches it. So `exclude` is not a wall. It only limits the starting points.

### What does the code run on?

| Option | Meaning |
|---|---|
| `target` | the JavaScript version of the output |
| `lib` | which built-in APIs the types know |
| `types` | which global type packages are loaded |
| `jsx` | how JSX is turned into JavaScript |

`target` and `lib` are different things. `target` changes **syntax**: with an old target, `??` is rewritten. It does not add missing **functions**: if you call `array.toSorted()` and the engine does not have it, the program fails, whatever the target is. `lib` only tells the checker which functions it may assume. Its default follows from `target`. For code that runs in Node only, leave `"dom"` out of `lib`, or `document` and `window` will compile in server code.

### How are modules found?

`module` says which kind of modules to write, and `moduleResolution` says how an import path leads to a file.

| You write | `module` | `moduleResolution` |
|---|---|---|
| A Node program or a library | `nodenext` | follows from it |
| An application for a bundler | `esnext` or `preserve` | `bundler` |

`paths` lets you write `@app/price` instead of `../../price`. Remember that the compiler only believes these names. It does not rewrite them in the output, so the tool that runs or bundles the code must know them too. If you use Node, the `imports` field in `package.json` (names that start with `#`) does the same job, and both sides understand it.

### A starting point

This suits a Node service built with `tsc`:

```json
{
  "compilerOptions": {
    "target": "es2023",
    "lib": ["es2023"],
    "module": "nodenext",
    "types": ["node"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "verbatimModuleSyntax": true,
    "skipLibCheck": true,
    "rootDir": "src",
    "outDir": "dist",
    "sourceMap": true
  },
  "include": ["src"]
}
```

For an application that a bundler builds, use `"module": "esnext"`, `"moduleResolution": "bundler"`, add `"dom"` to `lib`, set `jsx`, and replace the output options with `"noEmit": true` and `"isolatedModules": true`. `isolatedModules` reports code that a tool cannot handle when it sees one file at a time. `skipLibCheck` skips the check **inside** declaration files, while your use of them is still checked.

### Sharing settings

A config can build on another with `"extends": "../tsconfig.base.json"`. Options in the file win over the base. Lists such as `include` are replaced, not joined.

### When something is strange

- `npx tsc --showConfig` prints the final options after all `extends`.
- `npx tsc --listFiles` prints every file that was loaded, and `--explainFiles` says why.
- `npx tsc --traceResolution` shows each step of looking for a module.

### Strict mode

`strict` is one switch for a group of checks. It should always be on in new code, and from TypeScript 6.0 it is on by default.

| Option in `strict` | What it reports |
|---|---|
| `strictNullChecks` | use of a value that may be null or undefined |
| `noImplicitAny` | a parameter that became any without being asked |
| `strictFunctionTypes` | callbacks whose parameters are too narrow |
| `strictPropertyInitialization` | class fields that never get a value |
| `useUnknownInCatchVariables` | the caught value is unknown, not any |

Three useful checks are **not** part of it. `noUncheckedIndexedAccess` adds `undefined` to every read by index or free key. `noImplicitOverride` demands the word `override`. `exactOptionalPropertyTypes` separates a missing property from one that is set to `undefined`, which matters when objects are spread:

```typescript
const defaults = { retries: 3 };

function withDefaults(options: { retries?: number }) {
  return { ...defaults, ...options };
}

console.log(withDefaults({}), withDefaults({ retries: undefined }));
```

Output:
```text
{ retries: 3 } { retries: undefined }
```

The explicit `undefined` replaced the real value. With the option on, the second call does not compile.

### Exercise

A server program compiles, but at run time it stops with `document is not defined`. Nobody noticed the use of `document` before. Which option allowed it, and what do you change?

### Solution

`lib` contained `dom`, either written there or as part of the default list, so the checker believed that browser objects exist. Set `"lib": ["es2023"]` and `"types": ["node"]` for the server code. If browser and server code live in one repository, give each part its own `tsconfig.json`.

### Exercise

Under `strict` with `noUncheckedIndexedAccess`, `const [first] = names` gives `string | undefined`. Name two ways to continue safely when an empty list is a bug in your program.

### Solution

Check and stop: `if (first === undefined) throw new Error("names is empty")`. After that line, `first` is a string. Or put the rule into the type: accept `names: [string, ...string[]]`, a list with at least one item, so the caller must prove it. The second way is better if several functions depend on the same rule.

### Key points

- `target` changes the syntax of the output, and `lib` tells the checker which APIs exist, but neither adds missing functions.
- `paths` is not applied to the output, so the runtime or bundler must know the names too.
- Use `nodenext` for Node and `bundler` resolution for code that a bundler builds.
- `strict` is a group of checks, and `strictNullChecks` and `noImplicitAny` find the most bugs.
- Add `noUncheckedIndexedAccess` in new projects, because it is not part of `strict`.

### Questions

Question: What is the difference between target and lib?
Answer: target decides which syntax the compiler may write, and it rewrites newer syntax for older engines. lib decides which built-in functions and objects the type checker knows. If the engine lacks a function, neither option adds it, so you need a polyfill or a newer engine.

Question: Your path alias works in the editor, but Node cannot find the module. Why?
Answer: The paths option only helps the type checker. The import is written unchanged to the output, and Node does not know the alias. Use the imports field in package.json, a tool that rewrites the paths, or relative imports.

Question: What does skipLibCheck skip?
Answer: It skips checking the contents of declaration files, such as those in node_modules. Your code is still checked against the types they declare. It makes checks faster and hides conflicts between libraries, but it also hides mistakes in your own handwritten .d.ts files.

Question: What does strict: true turn on?
Answer: A group of checks, among them strictNullChecks, noImplicitAny, strictFunctionTypes, strictPropertyInitialization and unknown in catch. Each can also be set alone. New versions may add checks to the group, so upgrades can show new errors.

Question: Which useful check is not part of strict, and what does it find?
Answer: noUncheckedIndexedAccess is the best known. It adds undefined to the type of an array item or a value read by a free key. That finds reads past the end of a list and missing dictionary keys.
