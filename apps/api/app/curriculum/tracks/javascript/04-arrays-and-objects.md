---
title: Arrays, objects, Map and Set
level: basic
---

## Creating and changing arrays
An **array** is an ordered list of values. Its positions start at 0. It grows and shrinks as you need, and it can hold any mix of types, though a list of one kind of thing is easier to work with.

```javascript
const queue = ["Mina", "Omar"];
queue.push("Sara");
queue.unshift("Vip");
console.log(queue, queue.length);
console.log(queue.pop(), queue.shift());
console.log(queue, queue[0], queue.at(-1), queue[9]);
```

Output:
```text
[ 'Vip', 'Mina', 'Omar', 'Sara' ] 4
Sara Vip
[ 'Mina', 'Omar' ] Mina Omar undefined
```

`push` and `pop` work at the end. `unshift` and `shift` work at the front. Reading a position that does not exist gives `undefined` and no error.

The two ends do not cost the same. Adding at the end is fast. Adding or removing at the front may have to move every other item by one place, so it gets slower as the array grows. For a long queue that is emptied from the front, keep a position counter instead of calling `shift` many times.

### Methods that change and methods that copy

Some methods change the array you call them on. Others leave it alone and return a new one. Mixing them up is a frequent source of bugs, so learn which is which.

| Changes the array | Returns something new |
|---|---|
| `push`, `pop`, `shift`, `unshift` | `concat`, `[...a, x]` |
| `splice(start, count, ...items)` | `slice(start, end)`, `toSpliced(...)` |
| `sort`, `reverse` | `toSorted`, `toReversed` |
| `fill(value)` | `with(index, value)` |

```javascript
const letters = ["a", "b", "c", "d", "e"];
console.log(letters.slice(1, 3), letters.length);
const removed = letters.splice(1, 2, "X");
console.log(removed, letters);
console.log(letters.with(0, "A"), letters[0]);
```

Output:
```text
[ 'b', 'c' ] 5
[ 'b', 'c' ] [ 'a', 'X', 'd', 'e' ]
[ 'A', 'X', 'd', 'e' ] a
```

`slice` copies a part. `splice` removes items in place, puts new ones there, and returns the removed ones. The names differ by one letter and the effects are very different. `slice()` with no arguments copies the whole array, as `[...letters]` does.

### Making arrays

```javascript
console.log(Array.from({ length: 4 }, (_, i) => i * i));
console.log(new Array(3).fill(0));
console.log([..."abc"], Array.of(7));

const grid = new Array(2).fill([]);
grid[0].push("x");
console.log(grid);
const safeGrid = Array.from({ length: 2 }, () => []);
safeGrid[0].push("x");
console.log(safeGrid);
```

Output:
```text
[ 0, 1, 4, 9 ]
[ 0, 0, 0 ]
[ 'a', 'b', 'c' ] [ 7 ]
[ [ 'x' ], [ 'x' ] ]
[ [ 'x' ], [] ]
```

`Array.from` builds an array from anything that has a length or can be looped over. Its second argument makes each item. The name `_` is a custom for "a parameter that I do not use".

The grid shows a trap. `fill([])` puts the **same** inner array in every place, so a change in one row shows in all. `Array.from` with a function makes a new inner array each time.

### Empty places and length

`new Array(3)` makes an array with length 3 and no items. These empty places are called **holes**, and some methods skip them, so `new Array(3).map(() => 1)` still has only holes. Fill the array first, or use `Array.from`.

`length` can be assigned. `list.length = 0` empties the array for everyone who holds it, while `list = []` only moves your own name to a new array. Do not use `delete list[1]`, because it leaves a hole. Use `splice` or `filter`.

### Joining and flattening

`join` makes a string, `concat` or spread joins arrays, and `flat` removes one level of nesting, or more if you pass a number.

```javascript
const morning = ["tea", "bread"];
const evening = ["soup"];
const day = [...morning, ...evening];
console.log(day.join(", "));
console.log([1, [2, [3, [4]]]].flat(), [1, [2, [3]]].flat(Infinity));
```

Output:
```text
tea, bread, soup
[ 1, 2, [ 3, [ 4 ] ] ] [ 1, 2, 3 ]
```

> An array passed to a function is the same array, not a copy. If the function calls `push` or `sort` on it, the caller's data changes.

### Exercise

Write `removeAt(list, index)` that returns a new array without the item at that position. The original stays as it was.

### Solution

```javascript
function removeAt(list, index) {
  return [...list.slice(0, index), ...list.slice(index + 1)];
}
const names = ["Mina", "Omar", "Sara"];
console.log(removeAt(names, 1), names.length);
```

Output:
```text
[ 'Mina', 'Sara' ] 3
```

The new array joins the part before the position and the part after it. `list.toSpliced(index, 1)` does the same in current engines.

### Key points

- `push` and `pop` at the end are fast. `shift` and `unshift` at the front get slower with size.
- `slice` copies, and `splice` changes the array in place.
- `fill` with an object puts the same object in every place. Use `Array.from` with a function.
- Never use `delete` on an array item, because it leaves a hole.

### Questions

Question: What is the difference between slice and splice?
Answer: slice(start, end) returns a copy of a part and does not change the array. splice(start, count, ...items) removes and inserts items in the array itself and returns the removed ones.

Question: You create a grid with new Array(3).fill([]) and pushing to one row changes all rows. Why?
Answer: fill stores the same array reference in every place, so there is only one inner array. Use Array.from({ length: 3 }, () => []), which calls the function for each place and makes a new array.

Question: Why can shift be slow on a large array?
Answer: Removing the first item means that every other item gets a new position, so the work can grow with the length. pop only touches the end. For a big queue, keep an index to the front item or use a structure made for queues.

Question: What is the difference between list.length = 0 and list = []?
Answer: The first empties the array itself, so every variable that points at it sees an empty array. The second makes one variable point at a new array, and other references still see the old items.

## Transforming and searching arrays
Most work with arrays is one of four things: change every item, keep some items, find one item, or combine all items into one result. Arrays have a method for each. They take a function, call it for the items, and leave the original array as it was.

```javascript
const cart = [
  { name: "pen", price: 2, inStock: true },
  { name: "bag", price: 40, inStock: true },
  { name: "lamp", price: 25, inStock: false },
];
console.log(cart.map((item) => item.name));
console.log(cart.filter((item) => item.inStock).length);
console.log(cart.find((item) => item.price > 20).name);
console.log(cart.reduce((sum, item) => sum + item.price, 0));
```

Output:
```text
[ 'pen', 'bag', 'lamp' ]
2
bag
67
```

- `map` returns a new array of the same length, with the results of the function.
- `filter` returns a new array with the items for which the function gives a truthy value.
- `find` returns the first item that fits, or `undefined`.
- `reduce` carries one value from item to item and returns it at the end.

### How reduce works

`reduce` takes a function and a starting value. The function receives the value so far, called the **accumulator**, and the current item. What it returns becomes the accumulator for the next item.

For the cart above: start with 0, then 0 + 2 is 2, then 2 + 40 is 42, then 42 + 25 is 67.

The result does not have to be a number. A common use is grouping items into an object:

```javascript
const orders = [
  { city: "Pune", total: 10 },
  { city: "Delhi", total: 5 },
  { city: "Pune", total: 7 },
];
const byCity = orders.reduce((groups, order) => {
  groups[order.city] = (groups[order.city] ?? 0) + order.total;
  return groups;
}, {});
console.log(byCity);
```

Output:
```text
{ Pune: 17, Delhi: 5 }
```

Two mistakes are common. If you forget to return the accumulator, the next call receives `undefined`. If you leave out the starting value, the first item is used instead, and an empty array throws a `TypeError`. Always pass a starting value.

If a `reduce` is hard to read, write a `for...of` loop. For grouping whole items, current engines also have `Object.groupBy(orders, (order) => order.city)`, which returns lists of items per key.

### Yes or no questions

```javascript
const ages = [17, 25, 40];
console.log(ages.some((age) => age < 18), ages.every((age) => age < 18));
console.log(ages.includes(25), ages.indexOf(40), ages.findIndex((a) => a > 90));
console.log([].some(() => true), [].every(() => false));
```

Output:
```text
true false
true 2 -1
false true
```

`some` asks whether at least one item fits, and `every` asks whether all do. Both stop as soon as the answer is known. For an empty array `every` is true, because no item breaks the rule. This surprises people when they write "all items are valid" and the list is empty.

### Choosing the right method

| You want | Method | When nothing fits |
|---|---|---|
| one result per item | `map` | an empty array |
| the items that fit | `filter` | an empty array |
| the first item that fits | `find` | `undefined` |
| its position | `findIndex` | -1 |
| the last one that fits | `findLast`, `findLastIndex` | `undefined`, -1 |
| does this value exist | `includes` | `false` |
| does any item fit | `some` | `false` |
| do all items fit | `every` | `true` for an empty array |
| one value from all items | `reduce` | the starting value |
| several results per item | `flatMap` | an empty array |

`includes` finds `NaN` and `indexOf` does not. `flatMap` is a `map` whose array results are joined, so returning `[]` drops an item and returning two items adds one.

### Chains

Each method returns an array, so you can write one after the other and read them like steps.

```javascript
const words = "The tea and the bread and the soup".toLowerCase().split(" ");
const skip = ["the", "and"];
const result = words
  .filter((word) => !skip.includes(word))
  .map((word, index) => `${index + 1}. ${word}`)
  .join("; ");
console.log(result);
```

Output:
```text
1. tea; 2. bread; 3. soup
```

Every step makes a new array. For a few thousand items this does not matter. For very large lists in a hot path, one loop does less work.

### map or forEach

`forEach` calls a function for each item and returns nothing. Use `map` only when you use its result. A `map` whose result is thrown away tells the reader something false.

> The callback may still change the objects inside the array. `users.map((u) => { u.age++; return u; })` returns a new array that holds the same, changed objects. Return a new object: `users.map((u) => ({ ...u, age: u.age + 1 }))`.

### Exercise

From a list of students with `name` and `scores`, return the names of those whose average is at least 50, in upper case.

### Solution

```javascript
const students = [
  { name: "Mina", scores: [80, 60] },
  { name: "Omar", scores: [30, 40] },
  { name: "Sara", scores: [50, 50] },
];
const average = (list) => list.reduce((sum, n) => sum + n, 0) / list.length;
const passed = students
  .filter((student) => average(student.scores) >= 50)
  .map((student) => student.name.toUpperCase());
console.log(passed);
```

Output:
```text
[ 'MINA', 'SARA' ]
```

The filter comes first, so the name is changed only for the students who stay. A small named function for the average keeps the chain readable.

### Key points

- `map` changes each item, `filter` keeps some, `find` returns one, and `reduce` combines all.
- Always give `reduce` a starting value and always return the accumulator.
- `every` on an empty array is true, and `some` is false.
- The methods return a new array, but the objects inside are still shared.

### Questions

Question: What is the difference between map and forEach?
Answer: map returns a new array with the result of the function for each item. forEach returns undefined and is only for side effects. Use map when you need the new array, and a loop or forEach when you do not.

Question: What happens when you call reduce on an empty array without a starting value?
Answer: It throws a TypeError, because there is no first item to use as the accumulator. With a starting value it returns that value and never calls the function.

Question: What does [].every(isValid) return, and when can that be a bug?
Answer: It returns true, because no item fails the test. If a form should have at least one valid entry, an empty list would pass. Check the length as well.

Question: Does map protect the original data from changes?
Answer: It leaves the original array as it was, but the objects in it are shared. If the callback changes a property of an item, the original object changes too. Return a new object from the callback, for example with spread.

## Sorting arrays the right way
Sorting looks simple, and two details catch almost everybody: the default order is text order, and `sort` changes the array itself.

```javascript
const scores = [10, 9, 1, 100];
console.log([...scores].sort());
console.log([...scores].sort((a, b) => a - b));
console.log([...scores].sort((a, b) => b - a));
```

Output:
```text
[ 1, 10, 100, 9 ]
[ 1, 9, 10, 100 ]
[ 100, 10, 9, 1 ]
```

Without a function, `sort` turns every item into a string and compares the strings, so `"100"` comes before `"9"`. For numbers you must pass a function.

### The compare function

The function receives two items, `a` and `b`, and tells `sort` which one comes first.

- A negative number: `a` comes first.
- A positive number: `b` comes first.
- Zero: keep their present order.

For numbers, `a - b` gives exactly this. For strings, `a.localeCompare(b)` does. A function that returns `a > b`, a boolean, is wrong: it can never say "a comes first", so the result may be out of order.

The function must also be consistent. If it answers differently for the same pair, or if some items have `NaN` where others have numbers, the order of the result is not defined. This is why `sort(() => Math.random() - 0.5)` is a bad way to shuffle a list. Some orders come out much more often than others.

### Sorting objects by one or more fields

```javascript
const people = [
  { name: "Omar", age: 30 },
  { name: "Sara", age: 25 },
  { name: "Mina", age: 30 },
];
const sorted = people.toSorted(
  (a, b) => b.age - a.age || a.name.localeCompare(b.name),
);
console.log(sorted.map((p) => `${p.name} ${p.age}`));
console.log(people[0].name);
```

Output:
```text
[ 'Mina 30', 'Omar 30', 'Sara 25' ]
Omar
```

The first part puts older people first. When the ages are equal, the difference is 0, which is falsy, so `||` moves on to the names. You can add more fields in the same way.

### sort changes the array

`sort` and `reverse` work in place and also return the same array. That makes this bug easy to write:

```javascript
const original = [3, 1, 2];
const ordered = original.sort((a, b) => a - b);
console.log(original, ordered === original);
```

Output:
```text
[ 1, 2, 3 ] true
```

If another part of the program needs the old order, it is gone. Copy first with `[...original].sort(...)`, or use `toSorted`, which returns a new array. In user interface libraries, sorting state in place is a well known cause of screens that do not update.

### Stable sorting

A sort is **stable** if equal items keep their earlier order. JavaScript guarantees this. So you can sort a table by name and then by city, and inside each city the names stay in order.

### Missing values and mixed case

Real data has gaps. `undefined` items always go to the end, and `sort` never passes them to your function. A property that is `undefined` is different: `a.age - b.age` becomes `NaN`. Decide where such items belong and say so in the function.

```javascript
const files = [
  { name: "b.txt", size: 20 },
  { name: "File10.txt" },
  { name: "file9.txt", size: 5 },
];
const bySize = files.toSorted(
  (a, b) => (a.size ?? Infinity) - (b.size ?? Infinity),
);
console.log(bySize.map((f) => f.name));

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
console.log(files.map((f) => f.name).sort(collator.compare));
```

Output:
```text
[ 'file9.txt', 'b.txt', 'File10.txt' ]
[ 'b.txt', 'file9.txt', 'File10.txt' ]
```

`Infinity` sends files without a size to the end. Two missing sizes give `Infinity - Infinity`, which is `NaN`, and `sort` reads `NaN` as 0, so they count as equal. An `Intl.Collator` compares text by the rules of a language. `numeric: true` puts file 9 before file 10. Making one collator and reusing it is faster than calling `localeCompare` for every pair in a long list.

### How much work it is

Sorting n items takes about n times log n comparisons. For 1,000 items that is roughly 10,000. If you only need the largest item, do not sort. One loop, or `Math.max`, looks at each item once.

> `Math.max(...list)` passes every item as an argument, and a very large array can exceed the limit on arguments and throw a `RangeError`. Use `reduce` or a loop for large lists.

### Exercise

Sort these tasks so that open tasks come before done ones, and within each group the higher priority comes first. Do not change the original array.

```javascript
const tasks = [
  { title: "call", done: true, priority: 3 },
  { title: "pay", done: false, priority: 1 },
  { title: "write", done: false, priority: 2 },
];
```

### Solution

```javascript
const tasks = [
  { title: "call", done: true, priority: 3 },
  { title: "pay", done: false, priority: 1 },
  { title: "write", done: false, priority: 2 },
];
const view = tasks.toSorted(
  (a, b) => Number(a.done) - Number(b.done) || b.priority - a.priority,
);
console.log(view.map((task) => task.title));
```

Output:
```text
[ 'write', 'pay', 'call' ]
```

`Number(false)` is 0 and `Number(true)` is 1, so open tasks get the smaller value and come first.

### Key points

- Without a function, `sort` compares items as text, so 10 comes before 9.
- A compare function returns a negative number, zero or a positive number, never a boolean.
- `sort` and `reverse` change the array. `toSorted` and `toReversed` return a new one.
- Sorting is stable, and `||` between comparisons adds a second sort field.

### Questions

Question: Why does sorting the numbers 10, 9 and 1 with plain sort() put 10 before 9?
Answer: Without a compare function, sort turns the items into strings and compares them as text, and "10" comes before "9". Pass a function such as (a, b) => a - b to compare them as numbers.

Question: Why is (a, b) => a > b a wrong compare function?
Answer: It returns true or false, which become 1 and 0. It can say that b comes first or that the items are equal, but never that a comes first. The result may be in the wrong order. Return a number below, equal to or above zero.

Question: How do you sort by two fields?
Answer: Compare the first field, and use || to continue with the second when the first comparison gives 0. For example (a, b) => a.city.localeCompare(b.city) || a.age - b.age.

Question: What is a stable sort and does JavaScript have one?
Answer: In a stable sort, items that compare as equal keep the order they had before. The language standard requires Array sort to be stable, so you can sort by one field and then by another and keep the first order inside equal groups.

## Objects, properties and destructuring
An **object** groups values under names. Each pair of a name and a value is a **property**. The name is called the key. Objects are the main way to describe a thing in JavaScript: a user, an order, a set of options.

```javascript
const id = 7;
const user = {
  id,
  name: "Mina",
  "home city": "Pune",
  greet() {
    return `Hi, ${this.name}`;
  },
};
console.log(user.name, user["home city"], user.greet());
const field = "id";
console.log(user[field], user.phone);
```

Output:
```text
Mina Pune Hi, Mina
7 undefined
```

- `id` alone is short for `id: id`.
- Use a dot when you know the key. Use square brackets when the key is in a variable or is not a simple name.
- A function in an object is a **method**. Inside it, `this` is the object before the dot.
- Reading a missing property gives `undefined`, not an error.

A key is always a string or a symbol. If you use a number, it becomes a string, and an object used as a key becomes `"[object Object]"`. For other kinds of keys use a `Map`.

### Adding, changing, removing and testing

```javascript
const stock = { pen: 4 };
stock.bag = 0;
stock["lamp"] = 7;
delete stock.pen;
console.log(stock, "bag" in stock, stock.bag ? "yes" : "no");
console.log("toString" in stock, Object.hasOwn(stock, "toString"));
```

Output:
```text
{ bag: 0, lamp: 7 } true no
true false
```

To ask whether a property exists, do not test its value, because 0 or `""` is falsy. Use `Object.hasOwn(object, key)`. The operator `in` also finds properties that every object inherits, such as `toString`.

### Working with all properties

`Object.keys`, `Object.values` and `Object.entries` return arrays, so all the array methods work on objects too. `Object.fromEntries` goes back from pairs to an object.

```javascript
const prices = { pen: 2, bag: 40, lamp: 25 };
const raised = Object.fromEntries(
  Object.entries(prices).map(([name, price]) => [name, price + 1]),
);
console.log(raised);
console.log(Object.values(prices).reduce((sum, price) => sum + price, 0));
console.log(Object.keys({ b: 1, 2: "x", a: 1, 1: "y" }));
```

Output:
```text
{ pen: 3, bag: 41, lamp: 26 }
67
[ '1', '2', 'b', 'a' ]
```

The last line shows the order of keys. Keys that look like whole numbers come first, from small to large. Other keys follow in the order in which they were added. If the order of numbers matters, use an array or a `Map`.

### Destructuring

**Destructuring** takes values out of an object or array and puts them in variables. For objects the names must match the keys. For arrays the positions count.

```javascript
const order = {
  code: "A1",
  customer: { name: "Omar", address: { city: "Delhi" } },
  lines: ["pen", "bag", "lamp"],
};
const {
  code: orderCode,
  status = "new",
  customer: { address: { city } },
  lines: [first, , third],
} = order;
console.log(orderCode, status, city, first, third);

const { lines, ...rest } = order;
console.log(Object.keys(rest));
```

Output:
```text
A1 new Delhi pen lamp
[ 'code', 'customer' ]
```

- `code: orderCode` takes `code` and stores it under another name.
- `status = "new"` gives a default when the property is `undefined`.
- Nested patterns reach into inner objects. If an outer part is missing, they throw, so do not go too deep.
- An empty place between commas skips an array item.
- `...rest` collects what is left. This is a clean way to copy an object without one property.

Swapping two variables is an array pattern too: `[a, b] = [b, a]`.

### Building new objects with spread

`{ ...a, ...b }` copies the properties of both into a new object. Later ones win.

```javascript
const defaults = { theme: "light", size: 12 };
const chosen = { size: 14 };
const settings = { ...defaults, ...chosen, saved: true };
console.log(settings);
const key = "size";
console.log({ ...settings, [key]: 16 });
```

Output:
```text
{ theme: 'light', size: 14, saved: true }
{ theme: 'light', size: 16, saved: true }
```

`[key]: 16` is a **computed key**: the value of the variable becomes the property name.

> Spread copies `undefined` values too. If `chosen` were `{ size: undefined }`, the default size would be lost.

### Exercise

Write `pick(object, keys)` that returns a new object with only the listed keys that exist. `pick({ a: 1, b: 2, c: 3 }, ["a", "c", "z"])` gives `{ a: 1, c: 3 }`.

### Solution

```javascript
function pick(object, keys) {
  const result = {};
  for (const key of keys) {
    if (Object.hasOwn(object, key)) result[key] = object[key];
  }
  return result;
}
console.log(pick({ a: 1, b: 2, c: 3 }, ["a", "c", "z"]));
```

Output:
```text
{ a: 1, c: 3 }
```

Without `Object.hasOwn`, the result would hold `z: undefined`, and a key such as `toString` would copy an inherited function.

### Key points

- Keys are strings or symbols. Number keys become strings and come first in the order.
- Test for a property with `Object.hasOwn`, not with its value and not with `in`.
- `Object.entries` and `Object.fromEntries` let you use array methods on objects.
- Destructuring defaults apply only to `undefined`, and `...rest` copies the remaining properties.
- With spread, later properties replace earlier ones.

### Questions

Question: What is the difference between in and Object.hasOwn?
Answer: The in operator is true for a property on the object or anywhere on its prototype chain, so "toString" in {} is true. Object.hasOwn is true only for a property on the object itself, which is what you want when the object holds data.

Question: How do you copy an object without one of its properties?
Answer: Use destructuring with rest: const { password, ...safe } = user. The variable safe is a new object with every other property. It is a shallow copy, so nested objects are shared.

Question: Are object keys ordered?
Answer: Yes, by a fixed rule. Keys that look like whole numbers come first in rising order, then the other string keys in the order they were added, then symbols. If you need plain insertion order for all keys, use a Map.

Question: What does const { a: { b } } = {} do?
Answer: It throws a TypeError, because the pattern tries to read b from undefined. Give the outer part a default, as in const { a: { b } = {} } = {}, or read it with optional chaining.

## References, copies and equality
A variable that holds a number holds the number. A variable that holds an object holds a **reference**, which says where the object is. Assigning the variable copies the reference and not the object. Many bugs in real programs come from forgetting this.

```javascript
const order = { id: 1, tags: ["new"] };
const same = order;
same.id = 2;
console.log(order.id, same === order);
console.log({ id: 1 } === { id: 1 });
```

Output:
```text
2 true
false
```

There is one object with two names, so a change through one name is seen through the other. And two objects with the same content are not equal, because `===` compares references.

### Shallow copies

Spread, `Object.assign({}, a)`, `slice` and `Array.from` make a new outer object and copy each property. If a property holds an object, its reference is copied. The inner object is still shared. This is a **shallow copy**.

```javascript
const original = { id: 1, address: { city: "Pune" } };
const shallow = { ...original };
shallow.id = 2;
shallow.address.city = "Delhi";
console.log(original);
```

Output:
```text
{ id: 1, address: { city: 'Delhi' } }
```

The `id` of the original is safe, but its city changed.

### Deep copies

`structuredClone` copies everything inside too. It handles dates, `Map`, `Set` and objects that refer to themselves. It cannot copy functions or DOM elements, and throws an error for them. It also forgets the class of an object: the copy is a plain object without your methods.

```javascript
const source = { made: new Date(0), sizes: new Set([1, 2]), inner: { n: 1 } };
source.self = source;
const deep = structuredClone(source);
deep.inner.n = 99;
console.log(source.inner.n, deep.made instanceof Date, deep.sizes.has(2));
console.log(deep.self === deep);
try {
  structuredClone({ run() {} });
} catch (error) {
  console.log(error.name);
}
```

Output:
```text
1 true true
true
DataCloneError
```

Older code uses `JSON.parse(JSON.stringify(x))`. That loses data without any message: dates become strings, `undefined` and functions disappear, a `Map` becomes `{}`, and an object that refers to itself throws.

| Way | Inner objects | Dates, Map, Set | Functions |
|---|---|---|---|
| `{ ...x }` | shared | shared | shared |
| `structuredClone(x)` | copied | copied | throws |
| JSON round trip | copied | damaged | dropped |

### Changing data without changing the original

You rarely need a deep copy. To change one nested value, copy only the objects on the path to it and share the rest. This is called an **immutable update**.

```javascript
const state = {
  user: { name: "Mina", address: { city: "Pune", zip: "411001" } },
  items: [{ id: 1, qty: 1 }, { id: 2, qty: 5 }],
};
const next = {
  ...state,
  user: { ...state.user, address: { ...state.user.address, city: "Delhi" } },
  items: state.items.map((item) => (item.id === 2 ? { ...item, qty: 6 } : item)),
};
console.log(state.user.address.city, next.user.address.city);
console.log(state.items[0] === next.items[0], state.items[1] === next.items[1]);
```

Output:
```text
Pune Delhi
true false
```

Item 1 did not change, so both versions share it. This is cheap, and it lets a program find out what changed by comparing references. Libraries for user interfaces depend on it: if you change an object in place, the reference stays the same, and they believe that nothing happened.

### Freezing

`Object.freeze(object)` makes the object refuse changes. In strict mode an attempt throws a `TypeError`. It is shallow too: inner objects can still change.

```javascript
const config = Object.freeze({ port: 80, db: { host: "a" } });
try {
  config.port = 81;
} catch (error) {
  console.log(error.name);
}
config.db.host = "b";
console.log(config.port, config.db.host);
```

Output:
```text
TypeError
80 b
```

### Comparing content

There is no built in operator for "same content". For flat objects, compare the keys and values. For nested data in a test, use the deep comparison of your test tool. Comparing the results of `JSON.stringify` works only if the keys are always in the same order and the data is simple. A later chapter writes a full deep comparison.

### Exercise

`addTag(post, tag)` should return a new post with the tag added, and leave the old post and its `tags` array as they were.

### Solution

```javascript
function addTag(post, tag) {
  return { ...post, tags: [...post.tags, tag] };
}
const post = { title: "Tea", tags: ["food"] };
const updated = addTag(post, "drink");
console.log(post.tags, updated.tags, post.title === updated.title);
```

Output:
```text
[ 'food' ] [ 'food', 'drink' ] true
```

Copying only the post would not be enough: `post.tags.push(tag)` would still change the shared array.

### Key points

- Assigning an object copies the reference, so two names share one object.
- Spread copies one level. Nested objects stay shared.
- `structuredClone` makes a deep copy of data, but throws for functions and drops your class.
- For a nested change, copy the objects on the path and share the rest.
- `Object.freeze` protects only the top level.

### Questions

Question: You copied an object with spread, changed a nested field in the copy, and the original changed too. Why?
Answer: Spread copies only the top level. The nested object was not copied, so both objects hold a reference to the same one. Copy the nested part as well, or use structuredClone.

Question: What is wrong with JSON.parse(JSON.stringify(x)) as a deep copy?
Answer: It loses information without an error. Dates become strings, undefined and functions disappear, Map and Set become empty objects, and circular references throw. structuredClone handles all of these except functions, for which it throws.

Question: Why do user interface libraries ask you not to change state in place?
Answer: They compare the old and the new reference to see whether something changed, because that is fast. If you change the same object, the reference is equal and the update is skipped. Create new objects along the changed path.

Question: Does const or Object.freeze make an object immutable?
Answer: const only protects the variable name. Object.freeze blocks adding, removing and changing properties, but only on the object itself. Objects inside it can still change unless you freeze them too.

## Map and Set
Objects and arrays can do a lot, but two jobs have a better tool. A **Map** connects keys to values, and a **Set** holds values without repeats. Both find an entry quickly, however many there are.

### Map

```javascript
const visits = new Map([["home", 2]]);
visits.set("about", 1).set("home", visits.get("home") + 1);
console.log(visits.get("home"), visits.get("none"), visits.has("about"));
console.log(visits.size, [...visits.keys()]);
for (const [page, count] of visits) {
  console.log(page, count);
}
visits.delete("about");
console.log(visits);
```

Output:
```text
3 undefined true
2 [ 'home', 'about' ]
home 3
about 1
Map(1) { 'home' => 3 }
```

You can build a `Map` from an array of pairs. `set` returns the map, so calls can be joined. Looping gives pairs in the order in which the keys were added.

### Map or plain object

| Point | Map | Plain object |
|---|---|---|
| Keys | any value, also objects | strings and symbols |
| Count | `map.size` | `Object.keys(o).length` |
| Order | always the order of adding | number-like keys come first |
| Inherited names | none | `toString`, `constructor` and more |
| Looping | direct | through `Object.entries` |
| JSON | not supported | supported |

Use an object for a thing with known fields, such as a user. Use a `Map` for a table whose keys are data and change while the program runs, such as words and their counts. With an object, a user who types `constructor` as a word would hit an inherited property. A `Map` has no such surprise.

> Do not write `map["home"] = 3`. That puts an ordinary property on the Map object, and `get`, `has` and `size` do not know about it. Use `set`.

### Objects as keys

Keys are compared almost like `===` (with the difference that `NaN` equals itself). For objects, the reference counts. So a map can hold extra data about an object, but a new object with the same content is a different key.

```javascript
const mina = { id: 1 };
const notes = new Map();
notes.set(mina, "likes tea");
console.log(notes.get(mina), notes.get({ id: 1 }));
```

Output:
```text
likes tea undefined
```

If you want to find data by content, use a text key such as `"1:2024"`, or the id.

### Set

A `Set` keeps each value once. Its main uses are removing repeats and testing quickly whether a value is present.

```javascript
const tags = ["tea", "food", "tea", "home", "food"];
const unique = new Set(tags);
console.log([...unique], unique.size);
unique.add("tea").add("shop");
console.log(unique.has("shop"), unique.has("Tea"), unique.size);
```

Output:
```text
[ 'tea', 'food', 'home' ] 3
true false 4
```

Sets can be combined. Current engines have the methods `union`, `intersection`, `difference` and `isSubsetOf`. With `filter` it works everywhere:

```javascript
const invited = ["Mina", "Omar", "Sara"];
const came = new Set(["Sara", "Mina", "Ravi"]);
console.log(invited.filter((name) => came.has(name)));
console.log(invited.filter((name) => !came.has(name)));
```

Output:
```text
[ 'Mina', 'Sara' ]
[ 'Omar' ]
```

### Why it is fast

`array.includes(x)` looks at the items one by one. With 10,000 items it may do 10,000 comparisons. A `Set` or `Map` uses a table built from the values themselves, so a lookup takes about the same time for ten entries and for a million. This turns a loop inside a loop into a single loop, and it is the most useful speed trick in interviews and in daily work.

```javascript
function findPair(numbers, target) {
  const seen = new Map();
  for (const [index, number] of numbers.entries()) {
    const needed = target - number;
    if (seen.has(needed)) return [seen.get(needed), index];
    seen.set(number, index);
  }
  return null;
}
console.log(findPair([8, 3, 11, 4], 7), findPair([1, 2], 9));
```

Output:
```text
[ 1, 3 ] null
```

For each number the function asks whether its partner was already seen. The map remembers the position of every number so far. One pass is enough.

### WeakMap and WeakSet

A `WeakMap` accepts only objects (and some symbols) as keys, and it does not keep them in memory. When nothing else in the program holds the key, the entry can disappear. You cannot loop over it or ask for its size. It is for attaching private or temporary data to objects you do not own. The lesson on memory comes back to it.

### Exercise

Write `groupBy(items, getKey)` that returns a `Map` from each key to an array of its items.

### Solution

```javascript
function groupBy(items, getKey) {
  const groups = new Map();
  for (const item of items) {
    const key = getKey(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  return groups;
}
console.log(groupBy(["tea", "ham", "soup", "rice"], (word) => word.length));
```

Output:
```text
Map(2) { 3 => [ 'tea', 'ham' ], 4 => [ 'soup', 'rice' ] }
```

The keys stay numbers here. With a plain object they would become strings. Current engines have `Map.groupBy` for the same job.

### Key points

- A `Map` takes any value as a key, keeps the order of adding and has no inherited names.
- A `Set` keeps each value once: `[...new Set(list)]` removes repeats.
- Objects as keys are compared by reference, not by content.
- `has` on a `Set` or `Map` takes about the same time at any size, while `includes` on an array grows with it.
- A `WeakMap` does not keep its keys in memory and cannot be looped over.

### Questions

Question: When would you use a Map instead of an object?
Answer: When the keys are data that changes at run time, when they are not strings, when the order or the number of entries matters, or when keys come from users and could match inherited names such as constructor. For a fixed set of known fields, an object is simpler.

Question: How do you remove duplicates from an array, and what is the limit of this trick?
Answer: Use [...new Set(array)]. It works for primitives. Two objects with the same content are different references, so both stay. For objects, build a Map keyed by an id and take its values.

Question: Why is Set.has faster than Array.includes on large lists?
Answer: includes compares the items one after the other, so its time grows with the length. A Set stores values in a hash table and goes nearly straight to the right place, so its time stays about constant.

Question: You stored a value under map.set({ id: 1 }, "x") and map.get({ id: 1 }) returns undefined. Why?
Answer: Object keys are compared by reference. The second literal creates a new object, so it is a different key. Keep the original object, or use the id itself as the key.
