---
title: Closures, this and classes
level: intermediate
---

## Closures and private state
A function can use the variables around the place where it was written. It keeps that access even after the outer function has returned. The function together with the variables it can reach is a **closure**. Closures are not a special feature that you switch on. Every function has one.

```javascript
function makeCounter() {
  let count = 0;
  return () => {
    count += 1;
    return count;
  };
}
const first = makeCounter();
const second = makeCounter();
console.log(first(), first(), second());
```

Output:
```text
1 2 1
```

Normally a local variable is gone when its function ends. Here the returned function still needs `count`, so the engine keeps it. Each call of `makeCounter` makes a new `count`, so the two counters do not affect each other. No code outside can read or change `count`, except through the returned function. That is real privacy.

### The variable is kept, not its value

A closure holds the variable itself. If the variable changes later, the closure sees the new value.

```javascript
let greeting = "Hello";
const greet = (name) => `${greeting}, ${name}`;
greeting = "Good evening";
console.log(greet("Mina"));
```

Output:
```text
Good evening, Mina
```

This explains the most famous closure question. With `var`, a loop has one variable for all turns. All the functions share it, and by the time they run it has its last value. `let` in a `for` loop makes a new variable for each turn.

```javascript
const withVar = [];
const withLet = [];
for (var i = 0; i < 3; i++) withVar.push(() => i);
for (let j = 0; j < 3; j++) withLet.push(() => j);
console.log(withVar.map((read) => read()));
console.log(withLet.map((read) => read()));
```

Output:
```text
[ 3, 3, 3 ]
[ 0, 1, 2 ]
```

Before `let` existed, people passed the value to a function that was called at once, `((n) => { ... })(i)`, because a parameter is a new variable for every call.

### Where closures are useful

- **Private data**: a function that returns an object of methods, all sharing hidden variables. This is called the module pattern.
- **Remembering settings**: `hasRole("admin")` from an earlier lesson returned a function that knew its role.
- **Callbacks**: a click handler uses variables from the code that registered it.
- **Remembering results**: a cache that belongs to one function.

```javascript
function createWallet(start) {
  let balance = start;
  return {
    pay(amount) {
      if (amount > balance) return false;
      balance -= amount;
      return true;
    },
    get balance() {
      return balance;
    },
  };
}
const wallet = createWallet(50);
console.log(wallet.pay(30), wallet.pay(30), wallet.balance);
```

Output:
```text
true false 20
```

`get balance()` is a **getter**, a function that runs when you read the property. Outside code can look at the balance but cannot set it.

### Stale closures

A closure can also hold an old variable when you wanted the new one. Here a report function is created once per call of `start`, and it keeps the values of that call:

```javascript
function start(user) {
  return () => `saving for ${user}`;
}
let save = start("Mina");
const timerCallback = save;
save = start("Omar");
console.log(timerCallback(), "|", save());
```

Output:
```text
saving for Mina | saving for Omar
```

If a timer or a listener was registered with the first function, it keeps using Mina's data. This is called a **stale closure**. The cure is to register the new function in place of the old one, or to read the current value from an object that everyone shares.

### The cost

Variables that a closure can reach stay in memory for as long as the closure does. A small counter costs nothing worth mentioning. But a listener that is never removed, and that can reach a large list, keeps that list alive. Remove listeners and timers that you no longer need.

### Exercise

Write `once(fn)`. It returns a function that calls `fn` the first time and afterwards always gives back the first result without calling `fn` again.

### Solution

```javascript
function once(fn) {
  let called = false;
  let result;
  return (...args) => {
    if (!called) {
      called = true;
      result = fn(...args);
    }
    return result;
  };
}
const connect = once((name) => {
  console.log("connecting", name);
  return `link to ${name}`;
});
console.log(connect("db"));
console.log(connect("other"));
```

Output:
```text
connecting db
link to db
link to db
```

`called` and `result` live in the closure. A separate flag is needed, because `fn` may correctly return `undefined`.

### Key points

- A closure is a function plus the variables it can reach, and it outlives the outer function.
- It keeps the variable, not a copy of the value at that time.
- `var` gives a loop one shared variable, and `let` gives each turn its own.
- Closures give private state, and they keep what they reach in memory.

### Questions

Question: What is a closure?
Answer: It is a function together with the variables from the scope where it was written. The function can still use them after the outer function has returned. Common uses are private state, functions with remembered settings, and callbacks.

Question: Callbacks created in a var loop all print the last value. Why, and how does let fix it?
Answer: The closures share one var variable, and it holds the final value by the time they run. With let, each turn of the loop gets its own variable, so each callback remembers a different one.

Question: How do you make a variable private without a class?
Answer: Declare it inside a function and return functions or an object of methods that use it. Outside code can only reach it through those methods, because the variable is not a property of anything.

Question: Can closures cause a memory leak?
Answer: Yes, when a long-lived function, such as a listener that is never removed, can reach large data. The data cannot be collected while the function is alive. Remove the listener or timer when it is no longer needed.

## How this gets its value
`this` is a hidden parameter of a normal function. Its value is not decided by where you write the function. It is decided by **how you call it**. Look at the call, and you know the answer.

```javascript
function show() {
  return this === undefined ? "nothing" : this.name;
}
const user = { name: "Mina", show };
console.log(user.show());
console.log(show());
console.log(show.call({ name: "Omar" }));
```

Output:
```text
Mina
nothing
Omar
```

The same function gave three answers, from three kinds of call.

### The rules

| How the function is called | `this` is |
|---|---|
| `new User()` | the new object |
| `fn.call(x)`, `fn.apply(x)`, a bound function | `x` |
| `object.fn()` | the object before the dot |
| `fn()` | `undefined` in strict mode, otherwise the global object |
| an arrow function | the `this` of the code around it |

Check them from top to bottom. The first that fits wins. Remember that modules and classes are always in strict mode.

### Losing this

The third row depends on the dot. When you take a method out of its object and call it alone, there is no dot any more. This happens every time you pass a method as a callback.

```javascript
const counter = {
  count: 2,
  read() {
    return this.count;
  },
};
const read = counter.read;
try {
  read();
} catch (error) {
  console.log(error.name);
}
const viaArrow = () => counter.read();
const viaBind = counter.read.bind(counter);
console.log(viaArrow(), viaBind());
```

Output:
```text
TypeError
2 2
```

Both cures work. The arrow function calls the method with its dot. `bind` returns a new function whose `this` is fixed for good. A second `bind`, or `call`, cannot change it.

A DOM event listener that is a normal function gets the element as `this`, because the browser calls it that way. So `button.addEventListener("click", counter.read)` looks for `count` on the button and finds `undefined`.

### call, apply and bind

All three set `this` by hand.

- `fn.call(thisValue, a, b)` calls now, with single arguments.
- `fn.apply(thisValue, [a, b])` calls now, with the arguments in an array. Since spread exists, you need it less.
- `fn.bind(thisValue, a)` does not call. It returns a new function, and can also fix the first arguments.

```javascript
function charge(currency, amount) {
  return `${this.name} pays ${amount} ${currency}`;
}
const mina = { name: "Mina" };
console.log(charge.call(mina, "EUR", 5));
console.log(charge.apply(mina, ["EUR", 6]));
const inEuro = charge.bind(mina, "EUR");
console.log(inEuro(7));
```

Output:
```text
Mina pays 5 EUR
Mina pays 6 EUR
Mina pays 7 EUR
```

### Arrow functions have no this

An arrow function does not get its own `this`. It uses the one from the place where it was written, like any other variable from outside. That makes it perfect inside a method:

```javascript
const team = {
  name: "Blue",
  members: ["Mina", "Omar"],
  list() {
    return this.members.map((member) => `${member} (${this.name})`);
  },
  broken: () => typeof this,
};
console.log(team.list());
console.log(team.broken());
```

Output:
```text
[ 'Mina (Blue)', 'Omar (Blue)' ]
undefined
```

In `list`, the arrow function uses the `this` of `list`, which is `team`. With a normal function in `map`, `this` would be `undefined`.

`broken` shows the opposite mistake. An object literal does not create a `this`, so an arrow function used as a method sees the `this` of the module, which is `undefined`.

A simple rule follows. Use the method form `list() {}` for methods, and arrow functions for callbacks inside them.

> In a class, a field such as `onClick = () => { this.count++ }` keeps the right `this` even when it is passed around. The price is one function per object instead of one for all.

### Exercise

`setTimeout(user.save, 100)` fails because `this` is wrong inside `save`. Give two ways to repair the call without changing `save`.

### Solution

```javascript
const user = {
  name: "Mina",
  save() {
    console.log("saved", this.name);
  },
};
setTimeout(() => user.save(), 0);
setTimeout(user.save.bind(user), 0);
```

Output:
```text
saved Mina
saved Mina
```

There is a small difference. The arrow function looks up `user.save` when the timer fires, so it uses a replaced method. `bind` keeps the function that existed when it was called.

### Key points

- `this` depends on the call: `new`, then `call`, `apply` or `bind`, then the object before the dot, then `undefined`.
- Passing a method as a callback loses the dot and so loses `this`.
- `call` and `apply` run the function now. `bind` returns a new function with a fixed `this`.
- Arrow functions take `this` from the code around them, so use them for callbacks and not as object methods.

### Questions

Question: You pass user.save as a click handler and inside it this is no longer the user. Why, and what are two ways to fix it?
Answer: The value of this depends on the call, and the handler is not called as user.save(). The browser calls it with the element as this. Pass user.save.bind(user), or an arrow function that calls user.save().

Question: What is the difference between call, apply and bind?
Answer: call and apply run the function at once with a chosen this. call takes single arguments and apply takes an array. bind does not run it, but returns a new function with this, and optionally the first arguments, fixed.

Question: Why should you not use an arrow function as an object method?
Answer: An arrow function has no this of its own. An object literal does not create one either, so this comes from the surrounding module or function and not from the object. Use the short method form instead.

Question: What is this in a plain function call in a module?
Answer: It is undefined, because modules are in strict mode. In an old script without strict mode it would be the global object, which hides the mistake by reading or creating global properties.

## Prototypes and the new operator
Objects can share behavior. In JavaScript this works through a hidden link: nearly every object points to another object, its **prototype**. When you read a property that the object does not have, the engine looks in the prototype, then in the prototype of that object, and so on until the link is `null`. This path is the **prototype chain**.

```javascript
const animal = {
  describe() {
    return `${this.name} has ${this.legs} legs`;
  },
  legs: 4,
};
const dog = Object.create(animal);
dog.name = "Rex";
console.log(dog.describe());
console.log(Object.keys(dog), Object.getPrototypeOf(dog) === animal);
dog.legs = 3;
console.log(dog.legs, animal.legs);
```

Output:
```text
Rex has 4 legs
[ 'name' ] true
3 4
```

`Object.create(animal)` makes an empty object whose prototype is `animal`. `dog` has only a `name`, and it finds `describe` and `legs` through the link. In `dog.describe()`, `this` is `dog`, because that is the object before the dot. It does not matter where the method was found.

Reading goes up the chain, but **writing does not**. `dog.legs = 3` puts a new property on `dog`, which hides the one below. The shared `animal` is unchanged.

### Constructor functions and new

You want many dogs, all with the same methods. Before classes existed, people wrote a normal function and called it with `new`.

```javascript
function Dog(name) {
  this.name = name;
}
Dog.prototype.speak = function () {
  return `${this.name} says woof`;
};
const rex = new Dog("Rex");
const luna = new Dog("Luna");
console.log(rex.speak(), "/", luna.speak());
console.log(rex.speak === luna.speak);
console.log(Object.getPrototypeOf(rex) === Dog.prototype);
console.log(rex.constructor === Dog);
```

Output:
```text
Rex says woof / Luna says woof
true
true
true
```

`new Dog("Rex")` does four things:

1. It makes a new empty object.
2. It links that object to `Dog.prototype`.
3. It runs `Dog` with `this` set to the new object.
4. It returns the new object, unless the function returns another object.

There is one `speak` for all dogs, stored on `Dog.prototype`. If you put `this.speak = function ...` inside the constructor, every dog would get its own copy.

### Two things called prototype

This confuses many people. `Dog.prototype` is an ordinary property of the function `Dog`. It is the object that new dogs will be linked to. The hidden link of an object is a different thing, and you read it with `Object.getPrototypeOf(rex)`. You will also see the old spelling `rex.__proto__`. So `Object.getPrototypeOf(rex) === Dog.prototype`, but `rex.prototype` is `undefined`.

### The chain of built in objects

Arrays, functions and dates work in the same way. That is why every array has `map`, and why every object has `toString`.

```text
rex            -> Dog.prototype      -> Object.prototype -> null
[1, 2]         -> Array.prototype    -> Object.prototype -> null
() => 1        -> Function.prototype -> Object.prototype -> null
```

`instanceof` asks a question about this chain: is `Dog.prototype` somewhere on the chain of `rex`?

```javascript
const list = [1, 2];
console.log(list instanceof Array, list instanceof Object);
console.log(Object.hasOwn(list, "map"), "map" in list);
const dictionary = Object.create(null);
dictionary.word = 1;
console.log("toString" in dictionary, "toString" in {});
```

Output:
```text
true true
false true
false true
```

`Object.create(null)` makes an object with no prototype at all. It is a safe dictionary, because it has no inherited names. A `Map` is usually the better choice.

### What to avoid

- Do not add methods to `Array.prototype` or other built in objects. All code on the page sees the change, and it can clash with a future method of the same name. The one accepted reason is a **polyfill**, which adds a standard method that an old engine lacks.
- Do not change the prototype of an existing object with `Object.setPrototypeOf`. Engines optimize for links that stay the same, so this can make the code slow.
- Do not put changeable data on a prototype. If `Dog.prototype.tricks = []`, then `rex.tricks.push("sit")` teaches every dog to sit, because `push` changes the shared array and does not write to `rex`.

### Exercise

Write `isInChain(object, prototype)` that does by hand what `instanceof` does: follow the links and return true if `prototype` is found.

### Solution

```javascript
function isInChain(object, prototype) {
  let current = Object.getPrototypeOf(object);
  while (current !== null) {
    if (current === prototype) return true;
    current = Object.getPrototypeOf(current);
  }
  return false;
}
console.log(isInChain([], Array.prototype), isInChain([], Object.prototype));
console.log(isInChain({}, Array.prototype));
```

Output:
```text
true true
false
```

Every chain ends in `null`, so the loop always stops.

### Key points

- Reading a property follows the prototype chain. Writing puts the property on the object itself.
- `new` makes an object, links it to the function's `prototype`, runs the function with it as `this`, and returns it.
- `Dog.prototype` is the object that instances link to. `Object.getPrototypeOf(rex)` reads the link.
- Methods on a prototype exist once. An array on a prototype is shared by all instances.
- Do not extend built in prototypes.

### Questions

Question: What does the new operator do?
Answer: It creates an object, links it to the prototype property of the constructor, runs the constructor with this set to the new object, and returns that object. If the constructor returns another object, that one is returned instead.

Question: What is the prototype chain?
Answer: Each object has a link to its prototype, which is an object with its own prototype. When a property is missing, the engine follows these links until it finds the property or reaches null, and then the result is undefined.

Question: You create a thousand Dog objects. How many copies of a method on Dog.prototype exist?
Answer: One. The instances do not have the method themselves. Each lookup follows the link to Dog.prototype. A method that is assigned inside the constructor would exist a thousand times.

Question: What goes wrong with an array stored on a prototype?
Answer: All instances share it. Calling push through one instance changes the one shared array, so every instance sees the new item. Create such data in the constructor or as a class field, so that each instance has its own.

## Classes, private fields and inheritance
The `class` syntax is a cleaner way to write what the last lesson did by hand. A class groups the data of an object with the methods that work on it, and underneath it still uses prototypes.

```javascript
class Account {
  static count = 0;
  #balance = 0;

  constructor(owner) {
    this.owner = owner;
    Account.count += 1;
  }

  deposit(amount) {
    if (amount <= 0) throw new RangeError("amount must be positive");
    this.#balance += amount;
    return this;
  }

  get balance() {
    return this.#balance;
  }
}

const account = new Account("Mina");
account.deposit(50).deposit(20);
console.log(account.owner, account.balance, Account.count);
console.log(Object.keys(account), account);
```

Output:
```text
Mina 70 1
[ 'owner' ] Account { owner: 'Mina' }
```

- `constructor` runs when you write `new Account(...)`. Calling `Account()` without `new` throws a `TypeError`.
- `#balance` is a **private field**. The `#` is part of its name. Code outside the class cannot read it, and even writing `account.#balance` there is a syntax error.
- `deposit` is a method. It lives once on `Account.prototype`. Returning `this` allows chained calls.
- `get balance()` lets you read `account.balance` like a normal property. There is no setter, so writing to it throws in strict mode.
- `static count` belongs to the class itself and not to the objects. Static members suit counters and functions that create objects, such as `Account.fromJson(text)`.

An older custom is a leading underscore, `_balance`. It only asks people to stay away. The `#` enforces it.

### Inheritance

`extends` makes a class that starts with everything another class has. `super(...)` calls the constructor of the parent, and it must run before you use `this`. `super.method()` calls the parent's version of a method.

```javascript
class Shape {
  constructor(name) {
    this.name = name;
  }
  area() {
    return 0;
  }
  toString() {
    return `${this.name}: ${this.area()}`;
  }
}
class Square extends Shape {
  constructor(side) {
    super("square");
    this.side = side;
  }
  area() {
    return this.side ** 2;
  }
}
class LabeledSquare extends Square {
  toString() {
    return `[${super.toString()}]`;
  }
}
const shape = new LabeledSquare(3);
console.log(String(shape), shape instanceof Shape);
```

Output:
```text
[square: 9] true
```

`toString` is written in `Shape`, but it calls `this.area()`. Here `this` is a square, so the square's `area` runs. The parent does not need to know its children. This is called **polymorphism**: one call, and the right behavior for each object.

If a child class has no constructor, it gets one that passes all arguments to `super`.

### Prefer composition when the relation is "has a"

Inheritance ties two classes together. A change in the parent changes all children, and a class can have only one parent. Deep families of classes become hard to change.

Use inheritance when the child really **is a** kind of the parent and can be used everywhere the parent can. When an object only **has** or **uses** something, give it that part. This is **composition**.

```javascript
class EmailSender {
  send(text) {
    return `email: ${text}`;
  }
}
class Shop {
  #sender;
  constructor(sender) {
    this.#sender = sender;
  }
  sell(item) {
    return this.#sender.send(`you bought ${item}`);
  }
}
console.log(new Shop(new EmailSender()).sell("tea"));
console.log(new Shop({ send: (text) => `test: ${text}` }).sell("tea"));
```

Output:
```text
email: you bought tea
test: you bought tea
```

`Shop` works with anything that has a `send` method. In a test you pass a small fake, as in the last line. Passing the parts in from outside is called **dependency injection**.

### When you do not need a class

If there is only one object, a module with functions is enough. If you only carry data, a plain object is enough. Classes are worth it when you create many objects that have both state and behavior, and rules that must always hold.

> Class declarations are not usable before their line, as with `let`. Class bodies are always in strict mode, so a method that loses its object has `this` equal to `undefined`.

### Exercise

Write a class `Temperature` that stores degrees Celsius privately. It has a getter and a setter `fahrenheit`, a getter `celsius`, and a static method `fromFahrenheit(f)`. The setter converts back: C = (F - 32) * 5 / 9.

### Solution

```javascript
class Temperature {
  #celsius;
  constructor(celsius) {
    this.#celsius = celsius;
  }
  static fromFahrenheit(f) {
    const result = new Temperature(0);
    result.fahrenheit = f;
    return result;
  }
  get celsius() {
    return this.#celsius;
  }
  get fahrenheit() {
    return (this.#celsius * 9) / 5 + 32;
  }
  set fahrenheit(f) {
    this.#celsius = ((f - 32) * 5) / 9;
  }
}
const day = Temperature.fromFahrenheit(212);
console.log(day.celsius);
day.fahrenheit = 32;
console.log(day.celsius, new Temperature(20).fahrenheit);
```

Output:
```text
100
0 68
```

Only one value is stored, so the two scales can never disagree.

### Key points

- A class is a clearer way to write constructor functions and prototypes.
- Fields are created on each object, and methods exist once on the prototype.
- `#name` is truly private, checked by the engine.
- Call `super(...)` before using `this` in a child constructor.
- Inherit for "is a", and pass in parts for "has a".

### Questions

Question: Are classes in JavaScript something new, or just prototypes?
Answer: They are built on prototypes: methods go to the prototype and extends links two prototypes. They also add things that were hard or impossible before, such as private fields with #, required new, and simple extension of built in classes like Error.

Question: What is the difference between a private field and a name with an underscore?
Answer: The underscore is only a custom, and any code can still read the property. A #field can be used only inside the class body, and using it outside is a syntax error. It also does not show up in Object.keys or JSON.

Question: Why must super() be called before this in a child class?
Answer: In a derived class the parent constructor creates the object. Until super has run there is no this, so using it throws a ReferenceError.

Question: When do you choose composition over inheritance?
Answer: When one object uses another but is not a kind of it, or when you would inherit only to reuse some code. Passing the part in keeps the classes independent, allows several parts, and makes testing easy because a fake can be passed.

## Property flags, getters, symbols and Proxy
You already know that a property has a name and a value. It also has three hidden settings, called **flags**. They explain why some properties do not show up in a loop and why some refuse to change.

| Flag | If it is false |
|---|---|
| `writable` | the value cannot be assigned |
| `enumerable` | loops, `Object.keys`, spread and JSON skip it |
| `configurable` | it cannot be deleted, and its flags are fixed |

A property that you create in the normal way has all three set to true. With `Object.defineProperty` they are false unless you say otherwise.

```javascript
const user = { name: "Mina" };
Object.defineProperty(user, "id", { value: 7, enumerable: false });
console.log(user.id, Object.keys(user), JSON.stringify(user));
try {
  user.id = 8;
} catch (error) {
  console.log(error.message);
}
console.log(Object.getOwnPropertyDescriptor(user, "name"));
```

Output:
```text
7 [ 'name' ] {"name":"Mina"}
Cannot assign to read only property 'id' of object '#<Object>'
{ value: 'Mina', writable: true, enumerable: true, configurable: true }
```

Class methods are not enumerable. That is why they do not appear when you loop over an object. `Object.freeze` sets `writable` and `configurable` to false for all properties and blocks new ones. `Object.seal` blocks adding and deleting but still allows changes of values.

### Getters and setters

A property can also be a pair of functions instead of a value. The **getter** runs when the property is read, and the **setter** runs when it is assigned. They are useful for values that are calculated from others, and for checks.

```javascript
const box = {
  width: 2,
  height: 3,
  get area() {
    return this.width * this.height;
  },
  set size(value) {
    if (!(value > 0)) throw new RangeError("size must be positive");
    this.width = value;
    this.height = value;
  },
};
box.size = 5;
console.log(box.area);
console.log({ ...box });
```

Output:
```text
25
{ width: 5, height: 5, area: 25, size: undefined }
```

The last line shows a detail. Spread reads each property and copies the **result**, so the copy has a plain `area` that no longer follows the width. Keep getters cheap and free of side effects, because a reader does not expect work behind a simple read.

### Symbols

A **symbol** is a primitive value that is always unique. Two symbols with the same description are different. Used as a key, it can never clash with another property.

```javascript
const secret = Symbol("secret");
const item = { name: "pen", [secret]: 42 };
console.log(item[secret], Object.keys(item), Symbol("a") === Symbol("a"));
class Range {
  get [Symbol.toStringTag]() {
    return "Range";
  }
}
console.log(String(new Range()));
```

Output:
```text
42 [ 'name' ] false
[object Range]
```

Symbols are skipped by `Object.keys` and JSON, but they are not private: `Object.getOwnPropertySymbols` finds them. Their main use is in the language itself. **Well-known symbols** are fixed keys that the engine looks for. `Symbol.iterator` makes an object work in `for...of`, which the next chapter shows. `Symbol.toPrimitive` controls conversion to a number or text.

`Symbol.for("app.id")` returns the same symbol for the same text everywhere, which helps when two files must agree on it.

### Proxy

A **Proxy** is an object that stands in front of another object and can catch what is done to it: reading, writing, deleting, testing with `in`, and more. The functions that catch these actions are called **traps**.

```javascript
function validated(target, rules) {
  return new Proxy(target, {
    set(object, key, value, receiver) {
      if (rules[key] && !rules[key](value)) {
        throw new TypeError(`bad value for ${String(key)}`);
      }
      return Reflect.set(object, key, value, receiver);
    },
    get(object, key, receiver) {
      if (!(key in object)) throw new ReferenceError(`no ${String(key)}`);
      return Reflect.get(object, key, receiver);
    },
  });
}
const person = validated({ age: 30 }, { age: Number.isInteger });
person.age = 31;
console.log(person.age);
for (const action of [() => (person.age = "old"), () => person.agee]) {
  try {
    action();
  } catch (error) {
    console.log(error.name, error.message);
  }
}
```

Output:
```text
31
TypeError bad value for age
ReferenceError no agee
```

`Reflect` has a function for each trap that performs the normal action, so a trap can add something and then continue as usual. A `set` trap must return a truthy value, or the assignment throws in strict mode.

Libraries use proxies to notice changes and update the screen by themselves. In your own programs they are rarely needed. They hide what happens, they make debugging harder, and each access costs more. Reach for a normal method first.

### Exercise

Make an object `clock` with a stored `seconds` and a property `minutes` that can be read and assigned. Setting `minutes` to 2 makes `seconds` 120.

### Solution

```javascript
const clock = {
  seconds: 30,
  get minutes() {
    return this.seconds / 60;
  },
  set minutes(value) {
    this.seconds = value * 60;
  },
};
console.log(clock.minutes);
clock.minutes = 2;
console.log(clock.seconds);
```

Output:
```text
0.5
120
```

Only the seconds are stored. The getter and the setter are two views of the same value.

### Key points

- Each property has the flags `writable`, `enumerable` and `configurable`.
- Properties that are not enumerable are skipped by loops, `Object.keys`, spread and JSON.
- Spread copies the result of a getter, not the getter.
- A symbol is a unique key, hidden from `Object.keys` but not private.
- A `Proxy` catches operations on an object, and `Reflect` performs the normal version of them.

### Questions

Question: Why do class methods not appear in Object.keys(instance)?
Answer: For two reasons. They live on the prototype and not on the instance, and class methods are defined as not enumerable. Object.keys lists only own enumerable properties with string keys.

Question: What is the difference between Object.freeze and Object.seal?
Answer: Both stop you from adding and deleting properties. freeze also makes the existing values read-only, while seal still lets you change them. Both work on one level only.

Question: What are symbols used for?
Answer: They are unique keys, so a library can add a property without the risk of a clash. The language uses well-known symbols such as Symbol.iterator and Symbol.toPrimitive as hooks that an object can implement.

Question: What is a Proxy and when would you use one?
Answer: It wraps an object and catches operations such as reading and writing properties. It is useful for change tracking, validation and logging, mostly in libraries. It adds cost and hides behavior, so in application code a plain method is usually better.
