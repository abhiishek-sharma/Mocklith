---
title: Interview preparation
level: advanced
---

## Core questions and how to answer them
A TypeScript interview usually has three parts. First come short questions about concepts. Then you read or write some typed code. At senior level, you also talk about decisions: strictness, migration, data from outside. This lesson prepares the first part. The next two deal with code and with scenarios.

### The shape of a good answer

Answer in three steps, in less than a minute:

1. **Say the point in one sentence.** "`unknown` is the safe version of `any`."
2. **Give the reason or an example.** "Both accept every value, but you must narrow `unknown` before you use it."
3. **Say when you use it.** "I use it for parsed JSON and for caught errors."

Interviewers notice the third step, because it shows that you have really worked with the language. If you do not know something, say what you do know and how you would find out. A guess that sounds certain costs more than a gap.

### Pairs that are asked again and again

| Pair | The difference in one line |
|---|---|
| `interface` and `type` | interfaces extend and merge, aliases can name any type |
| `any` and `unknown` | any switches checks off, unknown demands a check |
| `void` and `never` | void returns nothing useful, never does not return |
| `type` assertion and annotation | an annotation is checked, an assertion is a claim |
| `satisfies` and annotation | satisfies keeps the inferred type |
| `private` and `#field` | private is erased, # is enforced at run time |
| `Omit` and `Exclude` | Omit works on properties, Exclude on union members |
| `enum` and literal union | an enum creates an object, a union does not |
| optional `x?` and `x: T \| undefined` | the first may be left out, the second must be given |
| `target` and `lib` | syntax of the output, and known built-in APIs |

Cover the right column and say each line aloud. If you hesitate, go back to that lesson.

### Questions behind the questions

Some questions test whether you understand one central fact: **types are erased**. They look different and have the same root.

- "How do you check at run time that a value is a `User`?" You cannot ask the type. You write a guard or use a schema.
- "Can you overload a function with two bodies?" No. After erasure there is one function, so there is one implementation.
- "Why does `instanceof` not work with an interface?" The interface does not exist when the program runs.
- "Does `Readonly` protect the object?" Only from code that is type checked.

Another group tests **structural typing**: "Can I pass a `Cat` where a `Dog` is expected?" If the shape fits, yes. Mention the exceptions: fresh object literals with extra properties, classes with private members, and branded types.

### Show the idea in a small example

When you explain a concept, a few lines help more than a definition. Prepare one small example for each of these: a discriminated union with an exhaustive check, a generic function with `keyof`, a type guard, a mapped type. This one shows three at once and takes a minute to write:

```typescript
type Job =
  | { state: "waiting" }
  | { state: "running"; percent: number }
  | { state: "failed"; reason: string };

type Texts = {
  [S in Job["state"]]: (job: Extract<Job, { state: S }>) => string;
};

const texts: Texts = {
  waiting: () => "waiting",
  running: (job) => `${job.percent}%`,
  failed: (job) => `failed: ${job.reason}`,
};

function show<S extends Job["state"]>(job: Extract<Job, { state: S }>): string {
  const text = texts[job.state as S] as (job: Job) => string;
  return text(job);
}

console.log(show({ state: "running", percent: 40 }));
console.log(show({ state: "failed", reason: "disk full" }));
```

Output:
```text
40%
failed: disk full
```

It also gives you something honest to say: the table is exact, but the compiler cannot connect the key with the function inside `show`, so there is one assertion. A plain `switch` with a `never` check needs none and is easier to read. Being able to say which version you would merge, and why, is worth more than the clever one.

### Before the interview

- Read the key points of the lessons on narrowing, generics, utility types and conditional types again.
- Write `Partial`, `Pick`, `Exclude`, `ReturnType` and `Awaited` by hand, without looking.
- Prepare one story from your own work: a bug that types found, or a place where they did not help.

### Key points

- Answer with the point, the reason and the use, in that order.
- Many questions come down to two facts: types are erased, and types are compared by shape.
- Know the common pairs well enough to say the difference in one line.
- Prefer the readable solution, and say why you prefer it.

### Questions

Question: What are the benefits and the costs of TypeScript?
Answer: It finds a group of mistakes before the code runs, documents interfaces, and makes refactoring and completion reliable. The costs are a build or strip step, time to learn, some effort for difficult types, and the risk of trusting types for data that nobody checked. For code that lives long or has several authors, the benefits usually win.

Question: Explain type erasure and name two consequences.
Answer: After the check, all type information is removed and plain JavaScript runs. So types cost nothing at run time, but you also cannot test a value against an interface, and data from outside is not validated by a type.

Question: What is the difference between a type annotation and a type assertion?
Answer: With `const x: T = value`, the compiler checks that the value fits T. With `value as T`, you tell the compiler to believe you, and it refuses only when the types are unrelated. Annotations are safe, and assertions need a reason.

Question: How do you decide between interface and type?
Answer: For object shapes both work. I use an interface when others will extend it or a library wants merging, and an alias for unions, tuples, functions and computed types. Above all, I follow the convention of the project.

Question: How do you keep any out of a code base?
Answer: Turn on strict, so implicit any is an error, and lint rules that report explicit any and unsafe use of it. Use unknown for outside data and parse it. In old code, count the remaining any in the build and let the number only go down.

## Code reading and live type tasks
In the second part you get code. Sometimes you must say what is wrong or what type something has. Sometimes you write a type while someone watches. Both can be trained.

### What is the type?

Decide before you read on.

```typescript
const a = [1, "x", null];
const b = { kind: "dot" };
const c = { kind: "dot" } as const;
const d = [1, 2].find((n) => n > 1);
const e = Object.keys({ x: 1 });
const f = [1, 2, 3].map(String);
const g = async () => 5;
let h = null;

export const all = [a, b, c, d, e, f, g, h];
```

| Name | Type | Why |
|---|---|---|
| `a` | `(string \| number \| null)[]` | an array, not a tuple |
| `b` | `{ kind: string }` | properties widen |
| `c` | `{ readonly kind: "dot" }` | as const keeps the literal |
| `d` | `number \| undefined` | find may find nothing |
| `e` | `string[]` | a type does not list all keys |
| `f` | `string[]` | String returns a string |
| `g` | `() => Promise<number>` | async wraps the result |
| `h` | `any`, which changes with assignments | a let that starts as null has no other information |

### Find the bug

All of the following compile. What goes wrong at run time?

```typescript
interface Item {
  name: string;
  price?: number;
}

function total(items: Item[]): number {
  return items.reduce((sum, item) => sum + item.price!, 0);
}

function label(discount?: number): string {
  return discount ? `${discount}% off` : "no discount given";
}

const sizes = ["10", "10", "10"].map(parseInt);

console.log(total([{ name: "pen", price: 2 }, { name: "gift" }]));
console.log(label(0));
console.log(sizes);
```

Output:
```text
NaN
no discount given
[ 10, NaN, 2 ]
```

1. `!` hides that a price may be missing. Use `item.price ?? 0`, or decide that a missing price is an error.
2. `0` is falsy, so a real zero is treated as missing. Compare with `undefined`.
3. `map` passes the index as second argument, and `parseInt` reads it as the number base. The types fit, because both are numbers. Write `.map((text) => parseInt(text, 10))` or `.map(Number)`.

### Write a type, live

A typical task is "write `MyOmit` without using `Omit`". Work aloud in four steps.

**1. Repeat the task with an example.** "`MyOmit<{ a: 1; b: 2 }, "a">` should be `{ b: 2 }`."

**2. Name the tool.** "I need a new object type from an old one, so a mapped type. Some keys must disappear, so key remapping to `never`."

**3. Write it, then check the example.**

```typescript
type MyOmit<T, K extends keyof T> = {
  [Key in keyof T as Key extends K ? never : Key]: T[Key];
};

interface User {
  readonly id: number;
  name: string;
  email?: string;
}

const user: MyOmit<User, "id"> = { name: "Mina" };
console.log(user);
```

Output:
```text
{ name: 'Mina' }
```

**4. Speak about the edges.** "It keeps `readonly` and `?`, because it maps over `keyof T`. It demands existing keys, unlike the built-in one. On a union it works member by member, while the built-in one keeps only the common keys."

### Which tool for which task

| The task says | Think of |
|---|---|
| change every property | a mapped type |
| remove or rename keys | `as` in a mapped type |
| take something out of a type | a conditional type with `infer` |
| filter a union | a distributive conditional type |
| test the whole union, or never | `[T] extends [X]` |
| work on text | a template literal type |
| any depth, any length | recursion |
| from a value to a type | `typeof`, `as const`, `keyof` |

Here are three more classics. Cover the right side and try them first.

```typescript
type First<T extends readonly unknown[]> =
  T extends readonly [infer Head, ...unknown[]] ? Head : never;

type TupleToUnion<T extends readonly unknown[]> = T[number];

type UnionToObject<T extends { type: string }> = {
  [Member in T as Member["type"]]: Omit<Member, "type">;
};

const head: First<["a", 2]> = "a";
const either: TupleToUnion<["a", 2]> = 2;
const byType: UnionToObject<{ type: "sold"; amount: number }> = {
  sold: { amount: 1 },
};
console.log(head, either, byType.sold.amount);
```

Output:
```text
a 2 1
```

### Typing a function, live

Another favorite: "Type a function that debounces another function", or `once`, or `memoize`. The key is to take the parameter list as a tuple type and pass it on.

```typescript
function once<Args extends unknown[], Result>(
  work: (...args: Args) => Result,
): (...args: Args) => Result {
  let saved: { value: Result } | undefined;
  return (...args) => {
    saved ??= { value: work(...args) };
    return saved.value;
  };
}

let runs = 0;
const connect = once((host: string) => {
  runs += 1;
  return `connected to ${host}`;
});
console.log(connect("db"), connect("db"), runs);
```

Output:
```text
connected to db connected to db 1
```

Why the object around the value? If `saved` held the result directly, a function that returns `undefined` would run again each time. Mention such a detail before the interviewer asks.

### Exercise

Type and write `debounce(work, ms)`. The returned function takes the same arguments, returns nothing, and has a method `cancel()`.

### Solution

```typescript
interface Debounced<Args extends unknown[]> {
  (...args: Args): void;
  cancel(): void;
}

function debounce<Args extends unknown[]>(
  work: (...args: Args) => void,
  ms: number,
): Debounced<Args> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = (...args: Args) => {
    clearTimeout(timer);
    timer = setTimeout(() => work(...args), ms);
  };
  return Object.assign(run, { cancel: () => clearTimeout(timer) });
}

const save = debounce((text: string) => console.log("saved", text), 10);
save("a");
save("ab");
```

Output:
```text
saved ab
```

An interface can have a call signature and members at once. `Object.assign` returns the intersection of the function and the object, so no assertion is needed. The first call is dropped, because the second came within the time.

### Key points

- Before you read a type, ask: does it widen, may it be missing, is it wrapped in a promise?
- Code can compile and still be wrong, mostly through `!`, truthy checks and callbacks with extra arguments.
- For type tasks, give an example, name the tool, write it, and speak about the edges.
- Capture a parameter list with `Args extends unknown[]` and pass it on with `...args`.

### Questions

Question: Why does `["10", "10", "10"].map(parseInt)` give `[10, NaN, 2]`, and why does TypeScript not complain?
Answer: map calls the function with the item and its index, and parseInt takes the index as the base. Base 0 means automatic, base 1 is invalid and base 2 reads "10" as two. Both parameters are numbers, so the types fit.

Question: Implement Exclude.
Answer: `type MyExclude<T, U> = T extends U ? never : T`. Because T is a plain type parameter, the condition runs for each member of the union. Members that fit U become never and disappear.

Question: How do you type a wrapper that takes any function and returns one with the same signature?
Answer: Use two type parameters, `Args extends unknown[]` and `Result`, take `(...args: Args) => Result` and return the same type. Parameter names and types are kept. For methods, add a parameter for this.

Question: What is the type of `let x = null` in strict mode?
Answer: It starts as an any that evolves. The compiler follows the assignments and gives x the type of the last one. If it cannot follow them, for example in a closure, it reports an implicit any. It is better to write the type.

## Scenario questions with full answers
The last part of an interview is a conversation about real situations. There is rarely one correct answer. The interviewer wants to hear how you find the cause, which options you see, and what you would give up. Take each scenario, answer it aloud, and only then read the answer.

### Scenario 1: the types say yes, production says no

*"Since the last release of another team, our page shows `NaN` in the price column. The build is green."*

Start with the fact that types cannot see the other team's data. Something in the reply changed, for example `price` became text or moved into another object. First look at a real reply in the network tools of the browser and compare it with the interface. To fix the page now, adapt the parser and the type. To prevent the next case, replace `as PriceReply` by a schema at the place where the reply arrives. Then a change gives an error that names the field, and you can send it to your error tracking. Finally, talk about the process: a published description of the API, or a contract test between both teams, would have found it before the release.

### Scenario 2: a shared type is changing

*"We must split `name` into `firstName` and `lastName`. The type is used in 120 files."*

A good answer uses the compiler as a tool. If all code is in one repository, change the type and follow the errors. If that is too large for one change, do it in stages. Add the new fields and keep `name`, marked with `/** @deprecated */`, so editors strike it through. Move the users in several small changes. Then remove `name`, and the compiler proves that nobody is left. Mention what the compiler cannot see: stored data, other services, and places where somebody used `any` or `as`. Search for those by hand.

### Scenario 3: slow editor

*"Completion takes five seconds in our web project."*

Do not guess. Run `tsc --noEmit --extendedDiagnostics`, and look at the number of files and the check time. If far too many files are loaded, check `include`, global `types` and barrels. If the check time is large, create a trace and find the expensive file. Common culprits are large unions of texts, deep recursive types and schemas that are inferred through many levels. Then name the remedies: explicit return types, named interfaces, `skipLibCheck`, project references. End with a measurement that shows the gain.

### Scenario 4: a colleague wants to turn strict off

*"Strict mode slows us down. We write `!` everywhere anyway."*

Agree with the observation before you answer the conclusion. Many `!` are a sign that the types say "may be missing" where the program knows better, or that the check is done too late. Look at the three most frequent places together. Often it is one type with too many optional fields, which should be a union, or a value that should be checked once at the border. Turning strict off makes the errors invisible, not absent. If the team is under pressure, a fair compromise is to keep strict for new code and to list the old files that are still excluded.

### Scenario 5: design a type

*"A payment can be authorized, captured, refunded or failed. How do you model it?"*

```typescript
type Payment =
  | { state: "authorized"; amount: number; expires: string }
  | { state: "captured"; amount: number }
  | { state: "refunded"; amount: number; refunded: number }
  | { state: "failed"; reason: string };

type Captured = Extract<Payment, { state: "captured" }>;

function refund(payment: Captured, amount: number): Payment {
  if (amount <= 0 || amount > payment.amount) {
    throw new RangeError("The refund must be between 0 and the amount");
  }
  return { state: "refunded", amount: payment.amount, refunded: amount };
}

const payment: Payment = { state: "captured", amount: 500 };
if (payment.state === "captured") console.log(refund(payment, 200));
```

Output:
```text
{ state: 'refunded', amount: 500, refunded: 200 }
```

Explain the choices. Each state has only its own data, so a failed payment has no amount to refund. `refund` accepts only a captured payment, so the wrong order of steps does not compile. The rule about the amount cannot be a type, so it is a check. Add that amounts are whole cents, and that a brand could keep cents and euros apart. Say also that the server must check the state again in the database, because two requests may arrive at the same moment.

### Questions that you should ask

An interview goes both ways. These questions tell you much about the code you would work with:

- Is `strict` on, and are there exceptions?
- How is data from outside checked?
- Does the build run a type check next to the bundler?
- What part of the code is still JavaScript or full of `any`?

### Exercise

*"A function `getUser(id)` returns `Promise<User | null>`. In 40 places, people forget the null, because they write `(await getUser(id))!`. What do you do?"* Prepare an answer in four or five sentences.

### Solution

I would first ask what a missing user means in these places. In most of them the id comes from a session or a database relation, so a missing user is a bug and not a normal case. For those I add a second function, `requireUser(id): Promise<User>`, which throws an error with the id, and I replace the `!` with it. `getUser` stays for the few places where "no such user" is a normal answer, such as a search. A lint rule against `!` keeps new ones out, and the errors in the log now name the id instead of failing later with "cannot read properties of null".

### Key points

- Look at real data and measure before you name a cause.
- Use the compiler to find every place that a change touches, and name what it cannot see.
- Offer a fix for today and a change that prevents the next case.
- Put into types what they can guarantee, and check the rest at run time.

### Questions

Question: How would you introduce runtime validation into a program that casts every server reply?
Answer: Begin with one client function through which all replies go. Let it take a schema as an argument, optional at first. Add schemas for the most important or most fragile endpoints and report failures without stopping the user. Then make the argument required and remove the casts.

Question: Two teams share types through a package. After an update, one team has errors. Who is right?
Answer: A change that breaks code at compile time is a breaking change and needs a new major version, even if the JavaScript is the same. The publishing team should have versioned it or kept the old form as deprecated. The using team fixes its code when it chooses to upgrade.

Question: When is any acceptable?
Answer: In a few narrow places: inside a generic helper where the compiler cannot express a relation, in the parameter list of a function pattern in a conditional type, or as a marked step in a migration. It should not appear in an exported signature, and a comment should say why it is there.

Question: A reviewer says that your type is too complex. How do you react?
Answer: Ask what was hard to follow, and check whether the type prevents a mistake that really happens. If two simple types or a small run time check do the job, take them. If the type stays, give it a clear name, examples and type tests.

Question: What would you check first in a TypeScript project that you take over?
Answer: The tsconfig, mainly strict and noUncheckedIndexedAccess, and whether the build runs a real type check. Then how outside data enters the program, and how many any, assertions and expected errors there are. That shows how far the types can be trusted.
