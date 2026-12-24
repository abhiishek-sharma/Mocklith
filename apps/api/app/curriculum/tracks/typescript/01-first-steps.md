---
title: First steps
level: basic
---

## What TypeScript adds to JavaScript
JavaScript finds many mistakes only when the broken line runs. You rename a field from `name` to `fullName`, you miss one place, and a customer meets the bug weeks later. TypeScript exists to find such mistakes while you type.

TypeScript is JavaScript plus a language for describing your data. You write `name: string`, and a program called the **compiler** reads your code and checks that every use fits the description. All JavaScript syntax is still there, so what you know about functions, objects, promises and modules stays true.

```typescript
interface Customer {
  fullName: string;
  points: number;
}

function label(customer: Customer): string {
  return `${customer.fullName} has ${customer.points} points`;
}

console.log(label({ fullName: "Mina", points: 40 }));
```

Output:
```text
Mina has 40 points
```

`interface Customer` describes an object with two fields. `customer: Customer` says what the function accepts, and the `: string` after the parentheses says what it returns. If you wrote `customer.name` by mistake, the editor would mark it at once, because `Customer` has no such field.

### Two separate steps

It helps to keep two moments apart.

1. **Type check.** The compiler reads all files and compares each use with the declared types. No code runs.
2. **Run.** The types are removed, and plain JavaScript is left. Node or the browser runs that JavaScript.

Removing the types is called **type erasure**. After it, the interface above does not exist at all. The function becomes this:

```javascript
function label(customer) {
  return `${customer.fullName} has ${customer.points} points`;
}
```

### What erasure means for you

Most surprises for beginners come from forgetting the second step.

- Types cost nothing while the program runs. They add no size and no time.
- You cannot ask about a type while the program runs. `value instanceof Customer` is an error when `Customer` is an interface, because no such thing exists then.
- A type does not convert anything. Writing `const n = input as number` does not turn text into a number. `Number(input)` does.
- A type does not check data that arrives from outside. The compiler believes what you write about it.

The last point deserves an example. `JSON.parse` returns a value that TypeScript knows nothing about, and here we claim that it is a customer.

```typescript
interface Customer {
  fullName: string;
  points: number;
}

const reply = '{"name": "Omar", "points": "12"}';
const customer = JSON.parse(reply) as Customer;

console.log(customer.fullName);
console.log(customer.points + 1);
```

Output:
```text
undefined
121
```

The code passes the type check with no complaint. At run time the field has another name, and the points are text, so `+` joins two strings. Later you will learn to check outside data in one place, so that the types are true everywhere behind it.

### What the checker is good at

| Mistake | Found by the type check? |
|---|---|
| Misspelled property or method | Yes |
| Wrong argument type, or too few arguments | Yes |
| A value that may be missing is used directly | Yes, in strict mode |
| A new case that one switch forgot | Yes, if you write the switch for it |
| Wrong formula, wrong business rule | No |
| Wrong data from a server | No |

So types do not replace tests. They remove a whole group of simple mistakes, which leaves tests free to check behavior. They also serve as documentation that cannot go stale, and they let the editor complete names, jump to definitions and rename safely.

> TypeScript is not a guarantee. The type system has known gaps, chosen on purpose so that normal JavaScript patterns stay usable. You will meet them later in this course.

### Key points

- TypeScript is JavaScript with types that are checked before the program runs and then removed.
- Because types are erased, they cost nothing at run time and cannot be inspected there.
- A type annotation or `as` never converts or validates a value.
- Data from outside must be checked by code that runs.

### Questions

Question: What happens to types when a TypeScript program runs?
Answer: They are gone. The compiler checks the types and then removes them, so the engine runs plain JavaScript. That is why types have no run time cost, and also why you cannot test a value against an interface at run time.

Question: Your code compiles, but a server reply has a missing field and the page shows "undefined". Why did TypeScript not catch it?
Answer: The compiler never sees real data. It trusted the type that the code claimed for the reply. Outside data must be validated at run time, at the point where it enters the program.

Question: Does TypeScript make tests unnecessary?
Answer: No. It finds mistakes about the shape of data, such as wrong names, wrong types and missing values. It cannot know whether a calculation or a business rule is right, so tests are still needed for behavior.

## Set up a project and run a file
You need two tools: Node, which runs JavaScript, and the TypeScript compiler, which is an npm package. Install the compiler inside each project and not only on your machine. Then everybody who works on the project, and the build server, uses the same version.

```bash
mkdir shop && cd shop
npm init -y
npm install --save-dev typescript @types/node
npx tsc --init
```

The first two lines make a folder with a `package.json`. The third installs the compiler, plus type descriptions for Node itself, so that names such as `process` are known. `--save-dev` marks them as tools for development, because the finished program does not need them. The last line writes `tsconfig.json`, the file that holds the compiler settings.

A small project usually looks like this:

```text
shop/
  package.json
  tsconfig.json
  src/
    main.ts
    price.ts
  dist/          (made by the compiler)
    main.js
    price.js
```

You write in `src`, and the compiler writes JavaScript to `dist`. Never edit `dist`, and leave it out of version control.

### A first tsconfig

```json
{
  "compilerOptions": {
    "target": "es2023",
    "module": "nodenext",
    "strict": true,
    "types": ["node"],
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src"]
}
```

- `target` says which JavaScript version to write. Newer syntax is rewritten for older engines.
- `module` says which module system to use. `nodenext` follows the rules of Node.
- `strict` turns on the important checks. Always keep it on in new code.
- `types` lists the global type packages to load, here the one for Node.
- `rootDir` and `outDir` say where the sources are and where the result goes.
- `include` says which files belong to the project.

With `nodenext`, also add `"type": "module"` to `package.json`, so that your files are treated as modern modules with `import` and `export`.

### The commands you use every day

| Command | What it does |
|---|---|
| `npx tsc` | Check everything and write JavaScript |
| `npx tsc --noEmit` | Check only, write nothing |
| `npx tsc --watch` | Stay running and check again on every save |
| `npx tsc --build` | Build a project made of several parts |
| `node dist/main.js` | Run the result |

If you name a file, as in `npx tsc src/main.ts`, the compiler does not use your `tsconfig.json`. This surprises many people, because the same file then shows different errors. Run `tsc` with no file name inside a project.

### Running without a build step

For small scripts, a build step is a burden. Node 22.18 and later can run a `.ts` file directly:

```bash
node src/main.ts
```

Node only strips the types. It does **not** check them, so a program with type errors still starts. It also refuses the few TypeScript features that need real code, such as `enum`, unless you turn on extra support. The same is true of most fast tools for web projects: they remove types quickly and leave the checking to you. So a common setup has two parts: a fast tool runs the code, and `tsc --noEmit` runs in the editor and on the build server.

### Errors do not stop the output

By default `tsc` writes JavaScript even when it reports type errors. That helps when you move old code to TypeScript, but it means that a folder full of `.js` files does not prove that the check passed. Look at the exit code, which is not zero when there are errors, or set `noEmitOnError` to true.

```json
{
  "scripts": {
    "check": "tsc --noEmit",
    "build": "tsc",
    "start": "node dist/main.js"
  }
}
```

With these scripts in `package.json`, `npm run check` gives everyone the same command.

### Exercise

You join a project where `npm run dev` works, yet the build server fails with type errors. Name the likely reason, and say which command you would run before each push.

### Solution

The dev command uses a tool that strips the types and never checks them, so the errors were hidden on your machine. Run `npx tsc --noEmit`, or the script that wraps it, before each push. The editor shows errors only for files that you open, so it is not enough.

### Key points

- Install TypeScript in each project as a development dependency.
- `tsc` checks and writes JavaScript, and `tsc --noEmit` only checks.
- Node and most fast build tools strip types without checking them.
- Naming a file on the `tsc` command line ignores `tsconfig.json`.

### Questions

Question: What is the difference between running a file with Node directly and compiling it with tsc?
Answer: Node removes the types and runs the code without checking anything. tsc checks the types and can write JavaScript files. Many projects use the fast path to run code and `tsc --noEmit` as a separate check.

Question: Does tsc produce JavaScript when there are type errors?
Answer: Yes, by default it reports the errors and still writes the files. Set noEmitOnError to stop that, and make the build fail on the exit code of tsc.

Question: Why install the compiler per project instead of globally?
Answer: Different compiler versions can report different errors. A version recorded in the project and its lock file gives every developer and the build server the same result.

## Primitive types, inference and annotations
A **type** is a set of values together with what you can do with them. The simplest types are the primitive ones, and they match the values that JavaScript already has.

| Type | Values | Note |
|---|---|---|
| `string` | `"tea"`, `` `a${1}` `` | any text |
| `number` | `3`, `2.5`, `NaN` | one type for whole and decimal numbers |
| `boolean` | `true`, `false` | only these two, not `0` or `""` |
| `bigint` | `10n` | whole numbers of any size |
| `symbol` | `Symbol("id")` | unique values, often used as keys |
| `null`, `undefined` | one value each | separate types in strict mode |

Write them in lower case. `String`, `Number` and `Boolean` with a capital letter are the types of wrapper objects, and you almost never want them.

### Annotations and inference

You can write the type of a variable after a colon. This is an **annotation**. Usually you do not need it, because TypeScript works out the type from the value. This is **inference**.

```typescript
const city: string = "Oslo";
const country = "Norway"; // no annotation needed
let visits = 3;
visits = visits + 1;

const lengths = [city, country].map((word) => word.length);
console.log(visits, lengths);
```

Output:
```text
4 [ 4, 6 ]
```

`visits` is a `number` because it starts as `3`. If you later write `visits = "four"`, the compiler reports an error, since a variable keeps its type. In the call to `map`, even `word` needs no annotation. The array holds strings, so the callback must receive a string.

Where should you write types, then? A good habit is this:

- **Annotate function parameters.** They cannot be inferred from the body. In strict mode, a parameter without a type is an error.
- **Annotate the return type of exported functions.** The function then fails at its own `return` line when you make a mistake, and not in a distant file that uses it.
- **Let local variables be inferred.** Writing `const total: number = 5` adds noise.
- **Annotate empty starts.** For `const names: string[] = []` there is no value to learn from.

### Why let and const infer different types

Hover over these two names in an editor and you see something odd.

```typescript
let size = "small"; // type: string
const color = "red"; // type: "red"

size = "large";
console.log(size, color);
```

Output:
```text
large red
```

`color` has the type `"red"`, which is a **literal type**: a type with exactly one value. A `const` can never change, so the exact type is right. A `let` may change, so TypeScript picks the wider type `string`. This step from an exact type to a general one is called **widening**. It also happens to the properties of an object, because properties can be changed even when the object is held by a `const`:

```typescript
const box = { label: "small" }; // { label: string }
box.label = "large";
```

You will see later how `as const` asks for the exact types.

### The dangerous default: any

When TypeScript has nothing to go on, it may use the type `any`, which switches checking off for that value. In strict mode the compiler reports most of these places with the message "Parameter 'x' implicitly has an 'any' type". Do not silence it by writing `any`. Give the real type.

```typescript
function double(value: number): number {
  return value * 2;
}

console.log(double(21));
// double("21") does not compile:
// Argument of type 'string' is not assignable to parameter of type 'number'.
```

Output:
```text
42
```

> A type annotation makes no promise about how a number is stored. `number` is always a 64-bit floating point value, so `0.1 + 0.2` is still not exactly `0.3`.

### Exercise

Remove every annotation that TypeScript can infer from this code, and keep the ones it needs.

```typescript
const rate: number = 0.2;
const names: string[] = [];
function addTax(price: number): number {
  const tax: number = price * rate;
  return price + tax;
}
```

### Solution

```typescript
const rate = 0.2;
const names: string[] = [];
function addTax(price: number): number {
  const tax = price * rate;
  return price + tax;
}

names.push("Mina");
console.log(addTax(50), names.length);
```

Output:
```text
60 1
```

`rate` and `tax` have a value to learn from. `names` starts empty, and the parameter has no value yet, so both keep their types. The return type could be inferred, but on a function that others use it is worth writing.

### Key points

- Annotate parameters, exported return types and empty arrays, and let the rest be inferred.
- `const` keeps the literal type, and `let` and object properties widen to the general type.
- Use lower case `string`, `number` and `boolean`.
- An implicit `any` means that a value is unchecked, so give it a real type.

### Questions

Question: What is the difference between a type annotation and type inference?
Answer: An annotation is a type you write yourself, as in `count: number`. Inference is when the compiler works out the type from the value or the context. Good code relies on inference for local variables and uses annotations at the borders, mainly function parameters and exported results.

Question: Why does `const x = "a"` have the type "a" while `let x = "a"` has the type string?
Answer: A const can never hold another value, so the exact literal type is safe and useful. A let is expected to change, so TypeScript widens the literal to string.

Question: Why is an explicit return type on an exported function useful when it can be inferred?
Answer: It states the contract, so a mistake in the body is reported inside the function and not at its callers. It also keeps the public type stable when the body changes, and it helps the compiler to work faster in large projects.

## Arrays, tuples and readonly lists
Programs handle lists all the time, and there are two kinds. A shopping cart has any number of items of the same kind. A point on a map has exactly two numbers, and their order has a meaning. TypeScript has a type for each: the **array** and the **tuple**.

### Arrays

Write `string[]` for an array of strings. `Array<string>` means the same thing, and most teams pick one form and use it everywhere. For anything longer than one word, add parentheses: `(string | number)[]` is an array whose items may be strings or numbers.

```typescript
const prices: number[] = [12, 5, 30];
prices.push(8);

const total = prices.reduce((sum, price) => sum + price, 0);
const cheap = prices.filter((price) => price < 10);
console.log(total, cheap);
```

Output:
```text
55 [ 5, 8 ]
```

All array methods know the item type. `price` is a number inside each callback, and `cheap` is a `number[]`. An attempt to call `prices.push("free")` does not compile.

### Reading past the end

Here is a gap you must know. TypeScript gives `prices[99]` the type `number`, although the value is `undefined`. The compiler does not track the length of an array.

```typescript
const queue: string[] = ["Mina"];
const next = queue[1]; // type: string, value: undefined
console.log(next);

const last = queue.at(-1); // type: string | undefined
console.log(last?.toUpperCase());
```

Output:
```text
undefined
MINA
```

`queue.at()` and `queue.find()` are more honest: their result type includes `undefined`, so you have to deal with it. The compiler option `noUncheckedIndexedAccess` makes the square brackets honest too. Turn it on in new projects. A `for...of` loop needs no such care, because it never goes past the end.

### Tuples

A tuple is an array with a fixed length, where each position has its own type.

```typescript
type Range = [start: number, end: number];

function clamp(value: number, [start, end]: Range): number {
  return Math.min(Math.max(value, start), end);
}

const pair: [string, number] = ["pen", 3];
const [product, amount] = pair;
console.log(clamp(14, [0, 10]), product, amount);
```

Output:
```text
10 pen 3
```

`start:` and `end:` are labels. They change nothing about the type, but the editor shows them, which helps the reader. The third example uses destructuring, and each name gets the type of its position: `product` is a string and `amount` a number.

You must ask for a tuple. A plain `const pair = ["pen", 3]` is inferred as `(string | number)[]`, because TypeScript assumes that you may push more items. Add the annotation, or `as const`, when you want the fixed form.

Tuples can also have optional positions, as in `[number, number?]`, and an open end, as in `[string, ...number[]]`, which is one string followed by any number of numbers.

When a tuple gets longer than two or three positions, use an object. `{ start, end, step }` explains itself, and `[0, 10, 2]` does not.

### Lists that must not change

A function that sorts or empties the array of its caller causes confusing bugs. Mark such parameters with `readonly`:

```typescript
function sorted(scores: readonly number[]): number[] {
  // scores.sort() does not compile: sort changes the array.
  return [...scores].sort((a, b) => a - b);
}

const scores = [30, 4, 100];
console.log(sorted(scores), scores);
```

Output:
```text
[ 4, 30, 100 ] [ 30, 4, 100 ]
```

`readonly number[]` has no `push`, `sort` or `splice`, and you cannot assign to an index. You can pass a normal array to it, since the function promises to do less than it could. The other direction fails: a readonly array cannot go where a mutable one is expected.

Like every type, `readonly` exists only during the check. It does not freeze the array at run time. `Object.freeze` does that.

### Exercise

Write `minMax(values)`. It takes a list of numbers that it must not change and returns a tuple with the smallest and the largest value. For an empty list it returns `undefined`. `minMax([4, 9, 2])` returns `[2, 9]`.

### Solution

```typescript
function minMax(values: readonly number[]): [number, number] | undefined {
  if (values.length === 0) return undefined;
  return [Math.min(...values), Math.max(...values)];
}

console.log(minMax([4, 9, 2]), minMax([]));
```

Output:
```text
[ 2, 9 ] undefined
```

The return type says both things that a caller must know: there are two numbers, and there may be no result. Without the annotation, the result would be inferred as `number[]`, and the caller would lose the fact that there are exactly two.

### Key points

- `T[]` is a list of any length, and a tuple `[A, B]` has a fixed length and a type per position.
- An index read such as `list[5]` hides a possible `undefined` unless `noUncheckedIndexedAccess` is on.
- `readonly T[]` promises that a function will not change the array it receives.
- An array literal is inferred as an array, so ask for a tuple with an annotation or `as const`.

### Questions

Question: What is the difference between an array type and a tuple type?
Answer: An array type describes any number of items of one type. A tuple has a known length and a separate type for each position, for example `[string, number]`. Use tuples for small fixed groups such as a key with its value.

Question: Why can `list[10]` be undefined at run time while its type is string?
Answer: TypeScript does not track array lengths, so by default an index read returns the item type. The option noUncheckedIndexedAccess adds undefined to the type and makes you check. Methods such as at and find already include undefined.

Question: A function has the parameter `items: string[]`, and you hold a `readonly string[]`. Can you pass it?
Answer: No, because the function might change the array. If the function only reads, change its parameter to `readonly string[]`, which accepts both kinds. Otherwise pass a copy.

## Reading compiler errors
New users often see a wall of text and add `any` until it goes away. The messages are more regular than they look. Once you know how they are built, most take a few seconds.

Every error has a place, a code and a message:

```text
src/order.ts:12:7 - error TS2322: Type 'string' is not assignable to type 'number'.
```

This is line 12, column 7 of the file. `TS2322` is a code that you can search for. The message itself nearly always has the form "I got this, and that was expected". The first type is what your code gives, and the second is what the place accepts. **Assignable** is the central word: it means that a value of the first type can safely be used where the second is expected.

### Long messages go from general to exact

With nested data, the message has several lines, each one step deeper.

```text
error TS2345: Argument of type '{ id: number; owner: { name: number; }; }'
  is not assignable to parameter of type 'Order'.
  The types of 'owner.name' are incompatible between these types.
    Type 'number' is not assignable to type 'string'.
```

Read the **last** line first. It names the exact problem: a number where a string was needed. The line above says where: `owner.name`. The first line only says which call failed. With the most complicated types, this habit saves a lot of time.

### The codes you will meet most

| Code | Meaning | Usual cause |
|---|---|---|
| TS2322 | Type X is not assignable to type Y | Wrong value for a variable, property or return |
| TS2345 | Argument is not assignable to parameter | Wrong value passed to a function |
| TS2339 | Property does not exist on type | Typing mistake, or a union not narrowed yet |
| TS2353 | Object literal may only specify known properties | An extra or misspelled property |
| TS2741 | Property is missing | A required field was left out |
| TS2554 | Expected N arguments, but got M | Wrong number of arguments |
| TS7006 | Parameter implicitly has an 'any' type | A parameter has no annotation |
| TS18048 | Value is possibly 'undefined' | A missing value is not handled |
| TS2307 | Cannot find module | Wrong path, or no type declarations |

### An order of work

1. Go to the first error in the list. One mistake in a shared type often causes many errors later.
2. Hover over each name in the failing line. The editor shows the type that the compiler sees, which is often not the type you expected.
3. Ask which side is wrong. Sometimes the value is wrong, and sometimes the declared type is out of date.
4. If a big expression fails, move parts of it into named constants. The error then moves to the part that causes it.

```typescript
interface Order {
  id: number;
  owner: { name: string };
}

function owners(orders: Order[]): string {
  return orders.map((order) => order.owner.name).join(", ");
}

const owner = { name: "Lena" }; // hover here: { name: string }
const order = { id: 1, owner }; // and here
console.log(owners([order]));
```

Output:
```text
Lena
```

### Silencing an error

Sometimes the compiler is wrong, or a library has a wrong description. Two comments switch off the error on the next line.

- `// @ts-expect-error` hides the error and complains when there is no error any more. So it cannot stay behind after the problem is fixed.
- `// @ts-ignore` hides the error and never complains.

Always prefer the first, and write the reason next to it.

```typescript
function repeat(text: string, times: number): string {
  return text.repeat(times);
}

// @ts-expect-error The point here is to test a wrong call.
console.log(repeat("ab", "2"));
```

Output:
```text
abab
```

The call works at run time, because JavaScript turns `"2"` into a number inside `repeat`. That is the point to remember: a type error does not always mean that the program crashes, and a program without type errors can still be wrong.

> Do not reach for `as` to make an error disappear. A type assertion tells the compiler to trust you. If you are wrong, the bug is still there, and now it is hidden.

### Exercise

A colleague gets `TS2339: Property 'email' does not exist on type 'User | Guest'`. `User` has an email and `Guest` does not. What does the message mean, and what are two honest ways to fix it?

### Solution

The value may be a `Guest`, which has no email, and TypeScript only allows properties that every member of the union has. The first fix is to check which one it is, for example with `if ("email" in person)`, and read the email inside that branch. The second is to accept only a `User` in this function, so that the caller must decide earlier. Writing `(person as User).email` is not honest, because a guest can still arrive.

### Key points

- Read a long error from the last line, which names the exact mismatch.
- "X is not assignable to Y" means that your code gives X and the place expects Y.
- Fix the first error first, and hover to see the types that the compiler really has.
- Prefer `@ts-expect-error` with a reason over `@ts-ignore`, `any` or `as`.

### Questions

Question: What does "Type A is not assignable to type B" tell you?
Answer: A is the type of the value your code provides, and B is the type that the place accepts. The compiler could not prove that every A is a valid B. The deeper lines of the message name the property where they differ.

Question: Why is @ts-expect-error better than @ts-ignore?
Answer: Both hide the error on the next line. @ts-expect-error itself becomes an error once the line is correct, so it is removed when the problem goes away. @ts-ignore stays forever and can hide a new, different mistake later.

Question: After you change one interface, the compiler reports 80 errors. How do you start?
Answer: Look at whether they share a cause, since one shared type usually explains most of them. Fix the first or most central error and run the check again. The list then shows the places that really need a decision, which is the value of the type check during a refactoring.
