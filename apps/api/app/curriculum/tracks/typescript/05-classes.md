---
title: Classes
level: intermediate
---

## Fields, constructors and access modifiers
A class groups data with the code that keeps the data correct. JavaScript already has classes. TypeScript adds types for the fields and rules about who may touch them.

```typescript
class Account {
  readonly id: number;
  private balance = 0;

  constructor(id: number) {
    this.id = id;
  }

  deposit(amount: number): void {
    if (amount <= 0) throw new Error("Amount must be positive");
    this.balance += amount;
  }

  get total(): number {
    return this.balance;
  }
}

const account = new Account(7);
account.deposit(50);
console.log(account.id, account.total);
// account.balance does not compile: it is private.
// account.total = 5 does not compile: there is only a getter.
```

Output:
```text
7 50
```

Every field is declared with its type at the top. `balance = 0` needs no annotation, since the type is inferred from the value. `readonly` allows assignment only in the declaration and in the constructor.

With `strict`, the compiler checks that every field gets a value before the constructor ends. If you forget, you see "Property 'id' has no initializer and is not definitely assigned in the constructor". Give it a value, or admit in the type that it may be undefined. The form `id!: number` silences the check and is meant for frameworks that fill the field later.

### Who may use a member

| Modifier | The class itself | Subclasses | Everyone else |
|---|---|---|---|
| `public` (default) | yes | yes | yes |
| `protected` | yes | yes | no |
| `private` | yes | no | no |
| `#name` | yes | no | no, also at run time |

`private` and `protected` are checked only by the compiler. In the running program, the property is an ordinary one. JavaScript has its own private fields, written with `#`, and the engine enforces them.

```typescript
class Vault {
  private soft = "soft secret";
  #hard = "hard secret";

  reveal(): number {
    return this.#hard.length;
  }
}

const vault = new Vault();
console.log(Object.keys(vault));
console.log((vault as any).soft, vault.reveal());
```

Output:
```text
[ 'soft' ]
soft secret 11
```

`soft` is visible to `Object.keys`, to `JSON.stringify` and to anyone who uses `any`. `#hard` is not. Use `#` when the privacy must be real, for example in a published library. Use `private` when a rule for your team is enough, or when tests or tools need to look inside. Neither is a security border against code that runs in the same process, so never treat a field as a safe for keys.

### Parameter properties

Writing each field three times is boring, so TypeScript has a short form. A modifier in front of a constructor parameter declares the field and assigns it.

```typescript
class Money {
  constructor(
    readonly amount: number,
    readonly currency: string,
  ) {}

  add(other: Money): Money {
    if (other.currency !== this.currency) throw new Error("Currency differs");
    return new Money(this.amount + other.amount, this.currency);
  }
}

const sum = new Money(5, "EUR").add(new Money(7, "EUR"));
console.log(sum.amount, sum.currency);
```

Output:
```text
12 EUR
```

This is one of the few TypeScript features that produce code. Tools that only strip types cannot handle it, and the option `erasableSyntaxOnly` forbids it. In such a project, write the fields out.

### Static members

`static` members belong to the class itself and not to its objects: `Money.zero("EUR")`. A common use is a named way to create an object, together with a private constructor. Then all creation goes through your checks:

```typescript
class Email {
  private readonly text: string;
  private constructor(text: string) {
    this.text = text;
  }
  static parse(text: string): Email | undefined {
    return text.includes("@") ? new Email(text.trim()) : undefined;
  }
  toString(): string {
    return this.text;
  }
}

console.log(String(Email.parse(" mina@example.com ")), Email.parse("mina"));
```

Output:
```text
mina@example.com undefined
```

Nobody can hold an `Email` that did not pass the check.

### Key points

- Declare each field with a type, and strict mode checks that the constructor fills it.
- `private` exists only for the compiler, while `#name` is private at run time.
- A modifier on a constructor parameter declares and fills a field, but it needs generated code.
- A private constructor with a static method forces every object through your checks.

### Questions

Question: What is the difference between `private name` and `#name`?
Answer: private is a TypeScript rule that is erased, so the property is visible at run time through any, Object.keys or JSON. A # field is a JavaScript feature that the engine enforces, so code outside the class cannot reach it at all.

Question: What does "no initializer and is not definitely assigned in the constructor" mean?
Answer: The field's type says that it always has a value, but nothing gives it one before the constructor ends. Set a value in the declaration or the constructor, or add undefined to the type if it can really be missing.

Question: When is a private constructor useful?
Answer: When objects may be created only in controlled ways. A static method validates the input or looks up an existing object and then calls the constructor. Other code cannot create an invalid object.

## Inheritance, abstract classes and implements
Two different ideas are often mixed up. An **interface** is a promise about the outside: which members exist. **Inheritance** shares code: a subclass gets the methods of its parent.

### implements

A class can state that it fulfills an interface. The compiler then checks it.

```typescript
interface Notifier {
  send(to: string, text: string): string;
}

class MailNotifier implements Notifier {
  send(to: string, text: string): string {
    return `mail to ${to}: ${text}`;
  }
}

const smsNotifier: Notifier = {
  send: (to, text) => `sms to ${to}: ${text.slice(0, 10)}`,
};

function welcome(notifier: Notifier): string {
  return notifier.send("Mina", "Welcome to the shop");
}

console.log(welcome(new MailNotifier()));
console.log(welcome(smsNotifier));
```

Output:
```text
mail to Mina: Welcome to the shop
sms to Mina: Welcome to
```

`implements` changes nothing about the class. It gives it no members and does not even give types to parameters: `send(to, text)` without annotations would be an error in the class. Because of structural typing, a class with the right shape fits without it. The keyword is still useful, since a mistake is reported at the class and not at some distant call.

`welcome` depends on the interface only. In a test you pass a small object, and no real mail is sent. That is the main reason to write code against interfaces.

### extends and override

```typescript
class Report {
  constructor(protected readonly rows: string[]) {}
  title(): string {
    return "Report";
  }
  print(): string {
    return `${this.title()} (${this.rows.length})`;
  }
}

class SalesReport extends Report {
  override title(): string {
    return `Sales ${super.title()}`;
  }
}

console.log(new SalesReport(["a", "b"]).print());
```

Output:
```text
Sales Report (2)
```

`print` is inherited, and it calls the `title` of the real object. `super.title()` reaches the version of the parent. `override` says that you mean to replace a method. With the option `noImplicitOverride`, the word is required. Then, if someone renames `title` in the parent, the subclass fails to compile instead of silently keeping a method that nobody calls.

A subclass must stay usable as its parent. It may accept more in a parameter and return something more specific, but not the opposite. A subclass constructor calls `super(...)` before it touches `this`.

### Abstract classes

An `abstract` class is a half-finished class. It can hold shared code, and it lists the members that each subclass must supply. You cannot create an object of it.

```typescript
abstract class Importer {
  run(text: string): string {
    const rows = this.parse(text);
    return `${this.name}: ${rows.length} rows`;
  }
  protected abstract readonly name: string;
  protected abstract parse(text: string): string[];
}

class CsvImporter extends Importer {
  protected readonly name = "csv";
  protected parse(text: string): string[] {
    return text.split("\n").filter((line) => line !== "");
  }
}

console.log(new CsvImporter().run("a,1\nb,2\n"));
```

Output:
```text
csv: 2 rows
```

`run` has the fixed steps, and each subclass fills in one of them.

> Do not call an overridden method or read a subclass field in the constructor of the parent. The fields of the subclass are not set yet at that moment, so you read `undefined` although the type says otherwise.

### Interface or abstract class?

| Question | Interface | Abstract class |
|---|---|---|
| Exists at run time | no | yes, `instanceof` works |
| Can contain code | no | yes |
| How many per class | many | one |
| Can a plain object fit | yes | only if it has the same public shape and no private or protected members |

### Prefer composition

Inheritance ties two classes together tightly: every change in the parent can break a child. If you only want to **use** some behavior, hold an object that has it. A `ReportService` that receives a `Notifier` in its constructor can work with mail, SMS or a test double. A `ReportService extends MailNotifier` can never be anything else. Deep class trees are rare in good TypeScript. Unions with functions, or small classes that hold each other, are more common.

### Exercise

Write an interface `Clock` with `now(): number`, and a class `Stopwatch` that receives a clock and has `start()` and `elapsed()`. Show it with a fake clock, so that the output is always the same.

### Solution

```typescript
interface Clock {
  now(): number;
}

class Stopwatch {
  private startedAt = 0;
  private readonly clock: Clock;
  constructor(clock: Clock) {
    this.clock = clock;
  }
  start(): void {
    this.startedAt = this.clock.now();
  }
  elapsed(): number {
    return this.clock.now() - this.startedAt;
  }
}

let time = 100;
const watch = new Stopwatch({ now: () => time });
watch.start();
time = 350;
console.log(watch.elapsed());
```

Output:
```text
250
```

In the real program you pass `Date` itself, because `Date.now` fits the interface. The class needs no change.

### Key points

- `implements` only checks the class against an interface and adds nothing to it.
- `override` with `noImplicitOverride` catches methods whose parent was renamed.
- An abstract class shares code and leaves some members to its subclasses.
- Depend on small interfaces and hold objects, instead of building deep class trees.

### Questions

Question: What does `implements` do at run time?
Answer: Nothing. It is a compile time check that the class has the members of the interface. A class with the right shape is accepted even without it, but with it the error appears at the class.

Question: When would you choose an abstract class over an interface?
Answer: When the subclasses share real code or state, such as a fixed sequence of steps, or when you need instanceof. If you only need to describe a shape, an interface is lighter and a class can implement several.

Question: Why can a field be undefined when the parent constructor calls a method that the subclass overrides?
Answer: The parent constructor runs before the fields of the subclass are initialized. The overridden method then reads a field that has no value yet. The types do not show this, so avoid calling overridable methods in constructors.

## Generic classes, the this type and decorators
A container class should not care what it holds, but it should remember it. Classes take type parameters like functions and interfaces do.

```typescript
class Queue<Item> {
  #items: Item[] = [];

  add(item: Item): this {
    this.#items.push(item);
    return this;
  }

  take(): Item | undefined {
    return this.#items.shift();
  }

  get size(): number {
    return this.#items.length;
  }
}

const jobs = new Queue<string>();
jobs.add("mail").add("print");
console.log(jobs.take(), jobs.size);
// jobs.add(5) does not compile.
```

Output:
```text
mail 1
```

`new Queue<string>()` fixes `Item` for this object. If the constructor takes an argument that mentions `Item`, the type is inferred from it. A static member cannot use the type parameter, because it belongs to the class and not to one object, so there is no `Item` for it.

### this as a type

`add` returns `this`, which here is a **type**: the type of the object that the method was called on. If the return type were `Queue<Item>`, chaining would lose the subclass:

```typescript
class Query {
  protected parts: string[] = [];
  where(text: string): this {
    this.parts.push(`where ${text}`);
    return this;
  }
  build(): string {
    return this.parts.join(" ");
  }
}

class PagedQuery extends Query {
  page(n: number): this {
    this.parts.push(`page ${n}`);
    return this;
  }
}

console.log(new PagedQuery().where("price > 5").page(2).build());
```

Output:
```text
where price > 5 page 2
```

`where` is defined in the parent, and after it you can still call `page`, because `this` means `PagedQuery` in that call.

### Losing this

This is a JavaScript trap that types help with only a little. A method that you pass as a callback is no longer attached to its object.

```typescript
class Counter {
  count = 0;
  add(): void {
    this.count += 1;
  }
  addSafely = (): void => {
    this.count += 1;
  };
}

const counter = new Counter();
const run = (action: () => void) => action();

run(() => counter.add());
run(counter.addSafely);
try {
  run(counter.add);
} catch (error) {
  console.log(error instanceof TypeError);
}
console.log(counter.count);
```

Output:
```text
true
2
```

`run(counter.add)` compiles, and it fails at run time, because `this` is undefined inside. The arrow function field keeps `this`, at the cost of one function for each object. The wrapper `() => counter.add()` is the usual choice. If you declare `add(this: Counter)`, the compiler reports a direct call of the detached function, but not a method passed as a plain callback like here. The lint rule `unbound-method` finds both.

### Class types: the object and the constructor

The name of a class used as a type means an **object** of that class. The class itself, which you call with `new`, has the type `typeof Counter`. When a function must create objects of a class that it receives, describe the constructor:

```typescript
class Pen {
  label = "pen";
}
class Cup {
  label = "cup";
}

function makeTwo<T>(Kind: new () => T): [T, T] {
  return [new Kind(), new Kind()];
}

const [first] = makeTwo(Pen);
console.log(first.label, makeTwo(Cup).length);
```

Output:
```text
pen 2
```

`new () => T` is a **construct signature**: something you can call with `new` and no arguments, and get a `T`. Dependency injection containers and test helpers use types like this. `InstanceType<typeof Pen>` goes the same way and gives the object type of a class.

### Decorators

Frameworks let you write a line such as `@Get("/users")` above a method. This is a **decorator**: a function that receives a class or a member when the class is defined, and may replace it.

```typescript
const calls: string[] = [];

function logged<This, Args extends unknown[], Result>(
  method: (this: This, ...args: Args) => Result,
  context: ClassMethodDecoratorContext,
) {
  return function (this: This, ...args: Args): Result {
    calls.push(`${String(context.name)}(${args.join(", ")})`);
    return method.call(this, ...args);
  };
}

class Cart {
  private items: string[] = [];

  @logged
  add(item: string): number {
    return this.items.push(item);
  }
}
```

After `new Cart().add("pen")`, `calls` contains `add(pen)`, and the method still returns 1. `logged` runs once, when the class is defined, and the function it returns takes the place of the method. A decorator with settings, such as `@Get("/users")`, is a function call that returns the real decorator. With several decorators, the one closest to the member is applied first, so the top one is the outermost.

Two versions exist, and they do not mix. Standard decorators work by default since TypeScript 5.0 and receive a value and a `context`. The older form needs `experimentalDecorators: true`, receives `(target, key, descriptor)` and also allows decorators on parameters. Several server frameworks are built on the older one. Both need generated code, so Node cannot run them by stripping types.

### Exercise

Write a generic class `History<T>` that starts with a value and has `set(value)`, `undo()` and a getter `current`. `set` and `undo` can be chained. Undo at the first value does nothing. Starting at 1, after `set(2).set(3).undo()`, `current` is 2.

### Solution

```typescript
class History<T> {
  #values: [T, ...T[]];
  constructor(first: T) {
    this.#values = [first];
  }
  get current(): T {
    return this.#values.at(-1) ?? this.#values[0];
  }
  set(value: T): this {
    this.#values.push(value);
    return this;
  }
  undo(): this {
    if (this.#values.length > 1) this.#values.pop();
    return this;
  }
}

const history = new History(1);
console.log(history.set(2).set(3).undo().current);
console.log(history.undo().undo().current);
```

Output:
```text
2
1
```

The tuple type `[T, ...T[]]` says that the list is never empty. `History<number>` was inferred from the argument `1`.

### Exercise

A class has a method with `@a` on the first line and `@b` on the second, above `run()`. Both print their letter each time that the method is called, before they call the next function. What is printed for one call, and why?

### Solution

`a`, then `b`, then whatever `run` does. `@b` is closest to the method, so it wraps `run` first. `@a` then wraps that result, so it is the outermost function and runs first. It is the same as `a(b(run))`.

### Key points

- A method that returns the type `this` keeps the subclass in a chain of calls.
- A method passed as a callback loses `this`, so wrap it in an arrow function.
- `Pen` as a type is the object, and `typeof Pen` is the class that creates it.
- A decorator runs once, when the class is defined, and may replace the decorated member.
- Standard and experimental decorators have different arguments and do not mix.

### Questions

Question: Why return the type this instead of the class name in a chained method?
Answer: The class name would give the parent type after the first call, so methods of a subclass would no longer be available. The type this stands for the actual type of the object, so the chain keeps working in subclasses.

Question: You pass `service.save` as a callback, and it fails with "cannot read properties of undefined". Why?
Answer: The function was separated from its object, so this is undefined when it is called. Pass `() => service.save()`, bind the method, or define it as an arrow function field.

Question: How do you type a parameter that is a class and not an object?
Answer: Use a construct signature such as `new (name: string) => T`, or `typeof MyClass` for one known class. The function can then call new on the parameter, and T is the type of the object that it creates.

Question: When does a decorator function run?
Answer: Once, when the class definition is evaluated, not on each call and not for each object. The function that it returns is what runs on each call. So a counter kept in the decorator is shared by all objects of the class.

Question: A framework tutorial works only with experimentalDecorators. Why?
Answer: The framework was written for the older form of decorators, which receives target, key and descriptor and allows parameter decorators. Standard decorators receive a value and a context object, so the two are not compatible.
