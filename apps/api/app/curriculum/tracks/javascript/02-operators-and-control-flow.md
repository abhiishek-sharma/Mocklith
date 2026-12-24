---
title: Operators and control flow
level: basic
---

## Operators, truthy values and defaults
An **expression** is a piece of code that gives a value, such as `price * 2`. An **operator** is the sign that combines values inside it. Most operators look like school math. The ones that work with true and false need more care, because in JavaScript they do not always give you true or false.

### Arithmetic and assignment

`+ - * /` work as expected, `%` gives the remainder and `**` is the power. The remainder takes the sign of the left side, so `-7 % 3` is `-1`. `+` also joins strings.

`total += 5` is short for `total = total + 5`, and the same form exists for the other signs. `count++` adds one. As a separate statement it is clear. Inside a larger expression, `count++` gives the old value and `++count` gives the new one, which is easy to misread, so avoid it there.

```javascript
let stock = 10;
const before = stock++;
console.log(before, stock);
stock -= 4;
console.log(stock, -7 % 3, 2 ** 3);
console.log(2 + 3 * 4, (2 + 3) * 4);
```

Output:
```text
10 11
7 -1 8
14 20
```

### Truthy and falsy

A condition does not need a real boolean. JavaScript converts any value to true or false. The values that count as false are called **falsy**: `false`, `0`, `-0`, `0n`, `""`, `null`, `undefined` and `NaN`. Everything else is **truthy**. That includes `"0"`, `"false"`, an empty array and an empty object.

> `if (list)` does not test whether an array has items, because an empty array is truthy. Write `if (list.length > 0)`.

### Logical operators return one of their sides

`!` turns a value into the opposite boolean. `&&` (and) and `||` (or) are different. They return one of the two values, unchanged, and they stop as soon as the answer is known. Stopping early is called **short-circuiting**.

- `a && b` gives `a` if `a` is falsy, otherwise `b`.
- `a || b` gives `a` if `a` is truthy, otherwise `b`.
- `a ?? b` gives `b` only if `a` is `null` or `undefined`, otherwise `a`.

```javascript
const settings = { retries: 0, title: "" };
console.log(settings.retries || 3);
console.log(settings.retries ?? 3);
console.log(settings.title || "Untitled");
console.log(settings.color ?? "blue");
console.log(settings.missing && settings.missing.length);
```

Output:
```text
3
0
Untitled
blue
undefined
```

The first two lines show why `??` exists. Zero retries is a real choice, but `||` replaces it, because 0 is falsy. Use `??` for defaults. Use `||` only when an empty string or zero should also be replaced.

There are short assignment forms too. `options.size ??= 10` assigns only when the property is missing.

### Optional chaining

Reading a property of `undefined` throws a `TypeError`. This is the most common error in JavaScript programs. The operator `?.` stops and gives `undefined` instead.

```javascript
const order = { customer: { name: "Omar" } };
console.log(order.customer?.address?.city);
console.log(order.customer?.address?.city ?? "no city");
console.log(order.print?.());
try {
  console.log(order.customer.address.city);
} catch (error) {
  console.log(error.message);
}
```

Output:
```text
undefined
no city
undefined
Cannot read properties of undefined (reading 'city')
```

`order.print?.()` calls the method only if it exists. Use `?.` where a value may really be missing. Do not put it after every dot, because then a real mistake turns into a silent `undefined`.

### The order of operators

When several operators meet, the ones with higher **precedence** run first. You only need to remember a few levels. Use parentheses whenever a reader could hesitate.

| Order | Operators |
|---|---|
| 1 | `( )`, then `.` `?.` `[ ]` and calls |
| 2 | `!`, `typeof`, `await`, unary `-` |
| 3 | `**` |
| 4 | `*` `/` `%` |
| 5 | `+` `-` |
| 6 | `<` `<=` `>` `>=` `in` `instanceof` |
| 7 | `===` `!==` `==` `!=` |
| 8 | `&&` |
| 9 | `\|\|` and `??` |
| 10 | `? :`, `=>`, then `=` and its relatives |

Mixing `??` with `||` or `&&` without parentheses is a syntax error, on purpose.

There are also **bitwise** operators (`&`, `|`, `^`, `~`, `<<`, `>>`, `>>>`), which work on the 32 single bits of a number. You meet them in flags and binary formats, and rarely in ordinary pages.

### Exercise

`readPort(config)` should return `config.server.port`, or 8080 when any part is missing. A port of 0 is valid and must be kept.

### Solution

```javascript
function readPort(config) {
  return config?.server?.port ?? 8080;
}
console.log(readPort({ server: { port: 0 } }), readPort({}), readPort(null));
```

Output:
```text
0 8080 8080
```

Optional chaining gives `undefined` for a missing part, and `??` then supplies the default without touching 0.

### Key points

- The falsy values are false, 0, -0, 0n, "", null, undefined and NaN. Empty arrays and objects are truthy.
- `&&` and `||` return one of their operands, not a boolean, and stop early.
- `??` falls back only for null and undefined, so it keeps 0, "" and false.
- `?.` gives undefined instead of an error when the left side is missing.

### Questions

Question: A setting may be 0. Why is settings.retries || 3 a bug, and what should you write?
Answer: The || operator uses the right side for every falsy value, so a valid 0 is replaced by 3. Use ??, which falls back only when the value is null or undefined.

Question: What does "a" && "b" return, and why?
Answer: It returns "b". The && operator returns the first falsy operand, or the last one if all are truthy. "a" is truthy, so the result is the right side.

Question: Is an empty array truthy or falsy, and what mistake follows from it?
Answer: It is truthy, because every object is. So if (items) is true even for an empty array, and code that should run only when there are items runs anyway. Test items.length > 0 instead.

Question: When is optional chaining a bad idea?
Answer: When the value must always be there. If a required field is missing, ?. hides the problem and passes undefined further along, where it is harder to trace. Use it only for data that is allowed to be absent.

## Equality and type coercion
JavaScript often changes the type of a value by itself so that an operation can continue. This automatic change is called **coercion**. It is behind many strange results and many interview questions. The rules are few, and once you know them the results stop being strange.

### Two kinds of equality

`===` is **strict equality**. If the types differ, the answer is false. `==` is **loose equality**. If the types differ, it converts the values and then compares.

```javascript
console.log(1 === "1", 1 == "1");
console.log("" == 0, "0" == 0, "" == "0");
console.log(null == undefined, null == 0, undefined == 0);
console.log(NaN === NaN);
```

Output:
```text
false true
true true false
true false false
false
```

Look at the second line. An empty string equals 0, and `"0"` equals 0, but the two strings are not equal to each other. An operator with such results is hard to trust, so use `===` nearly always. One use of `==` is common in good code: `value == null` is true for `null` and `undefined` and for nothing else.

The rules of `==` are:

1. If the types are the same, it works like `===`.
2. `null` and `undefined` equal each other and nothing else.
3. A boolean is turned into a number, 1 or 0.
4. A number and a string are compared as numbers.
5. An object and a primitive: the object is turned into a primitive first, then the rules start again.

### Objects are equal only to themselves

For objects, both operators ask whether the two sides are the same object. The content does not matter.

```javascript
const first = { id: 1 };
const second = { id: 1 };
const same = first;
console.log(first === second, first === same);
console.log([1, 2] === [1, 2]);
console.log(Object.is(NaN, NaN), Object.is(0, -0));
```

Output:
```text
false true
false
true false
```

`Object.is` is a third comparison. It works like `===` with two differences: `NaN` equals itself, and 0 is not the same as -0. To compare content, compare the fields you care about, or write a deep comparison, which a later chapter does.

### How values become numbers and strings

`+` has two jobs. If either side is a string after objects have been converted, it joins text. Otherwise it adds. The other arithmetic signs have only one job, so they convert both sides to numbers.

```javascript
console.log("5" + 3, "5" - 3, "5" * "2");
console.log(1 + 2 + "3", "1" + 2 + 3);
console.log(true + 1, null + 1, undefined + 1);
console.log([] + [], [1, 2] + "!");
```

Output:
```text
53 2 10
33 123
2 1 NaN
 1,2!
```

`1 + 2 + "3"` runs from left to right: first 3, then the text `"33"`. The last line prints an empty string first, because an empty array becomes `""` when it is turned into text.

| Value | `Number(value)` | `String(value)` | `Boolean(value)` |
|---|---|---|---|
| `""` | 0 | `""` | false |
| `"12"` | 12 | `"12"` | true |
| `"tea"` | NaN | `"tea"` | true |
| `null` | 0 | `"null"` | false |
| `undefined` | NaN | `"undefined"` | false |
| `true` | 1 | `"true"` | true |
| `[]` | 0 | `""` | true |
| `[7]` | 7 | `"7"` | true |
| `{}` | NaN | `"[object Object]"` | true |

If you see `[object Object]` on a page, somebody joined an object with a string.

### How an object becomes a primitive

When an operation needs a primitive, JavaScript asks the object. It first looks for a method named by the special key `Symbol.toPrimitive`. Without that, it calls `valueOf` and then `toString`, or the other way round when text is wanted. This explains why subtracting two dates works: a date's `valueOf` gives milliseconds.

```javascript
const price = {
  amount: 40,
  valueOf() {
    return this.amount;
  },
  toString() {
    return `${this.amount} EUR`;
  },
};
console.log(price * 2, price > 30);
console.log(`${price}`);
```

Output:
```text
80 true
40 EUR
```

Knowing this helps you to read code. In your own code, a normal method such as `price.toCents()` is clearer.

### Comparing with less than

`<` and `>` compare two strings as text and convert everything else to numbers. So `"10" < "9"` is true, because the character 1 comes before 9, while `"10" < 9` is false. Values from forms and web addresses are always strings, so convert them with `Number` before you compare.

### Exercise

Say what each expression gives, then check: `"3" + 4 * 2`, `"10" > "9"`, `[] == false`, `null >= 0`.

### Solution

```javascript
console.log("3" + 4 * 2);
console.log("10" > "9");
console.log([] == false);
console.log(null >= 0);
```

Output:
```text
38
false
true
true
```

Multiplication runs first, then the text is joined. The strings are compared as text. `[]` becomes `""`, then 0, and `false` becomes 0 too. `>=` converts `null` to 0, although `null == 0` is false, because `==` has its own rule for `null`.

### Key points

- `===` never converts. Use it by default, and `== null` for "null or undefined".
- Objects are equal only when they are the same object.
- `+` joins text if either side is a string. The other arithmetic signs convert to numbers.
- `Number("")`, `Number(null)` and `Number([])` are 0, while `Number(undefined)` is `NaN`.
- Two strings compared with `<` are compared as text, so "10" is smaller than "9".

### Questions

Question: What is the difference between == and ===?
Answer: === compares without converting, so values of different types are never equal. == converts first when the types differ, for example a string to a number. The rules of == give surprising results, so === is the normal choice, with value == null as a useful exception.

Question: Why is [] == false true although [] is truthy?
Answer: The two use different rules. A condition only asks whether the value is on the falsy list, and no object is. The == operator converts both sides to numbers: the array becomes an empty string and then 0, and false becomes 0, so they are equal.

Question: What does "5" + 3 - 1 give?
Answer: It gives 52. The + joins the text to make "53", and the - converts that text to the number 53 and subtracts 1. The two signs treat strings differently.

Question: How does JavaScript turn an object into a number?
Answer: It calls the object's Symbol.toPrimitive method if there is one, otherwise valueOf and then toString, and converts the result to a number. That is why subtracting two dates gives milliseconds.

## Conditions with if, switch and the ternary
Programs make decisions. JavaScript gives you three main ways to write one, and a lookup in an object as a fourth. Choosing the right one keeps code easy to read.

### if, else if and else

```javascript
function shippingCost(weight) {
  if (weight <= 0) {
    return "invalid weight";
  } else if (weight < 2) {
    return 5;
  } else if (weight < 10) {
    return 12;
  } else {
    return 30;
  }
}
console.log(shippingCost(1), shippingCost(9), shippingCost(50), shippingCost(-1));
```

Output:
```text
5 12 30 invalid weight
```

The conditions are tested from top to bottom, and only the first one that is true runs. So order matters: if `weight < 10` came first, light parcels would pay 12. By the time the code reaches `weight < 10`, you already know that the weight is at least 2.

Always write the braces, even for one line. Without them only the next statement belongs to the `if`, and a second line that somebody adds later runs every time.

### Leaving early

Deeply nested conditions are hard to follow. A **guard clause** deals with a special case first and returns. The normal path then stands at the left edge, with no nesting.

```javascript
function checkout(cart, user) {
  if (!user) return "please sign in";
  if (cart.length === 0) return "your cart is empty";
  const total = cart.reduce((sum, item) => sum + item.price, 0);
  return `paid ${total}`;
}
console.log(checkout([], { name: "Mina" }));
console.log(checkout([{ price: 5 }, { price: 7 }], { name: "Mina" }));
```

Output:
```text
your cart is empty
paid 12
```

A short `return` on the same line as its `if` is the one place where many teams allow a missing pair of braces. `reduce` adds up the prices, and a later lesson explains it.

### The ternary operator

`condition ? a : b` is an expression, so it gives a value. It is right for choosing between two values. It is wrong for running actions, and a chain of several is hard to read.

```javascript
const count = 1;
const label = count === 1 ? "item" : "items";
console.log(count, label);
```

Output:
```text
1 item
```

### switch

`switch` compares one value with several fixed cases, using `===`. When a case matches, the code runs from there **until a `break` or `return`**. If you forget the `break`, it continues into the next case. This is called falling through.

```javascript
function nextLight(light) {
  switch (light) {
    case "green":
      return "yellow";
    case "yellow":
      return "red";
    case "red":
    case "off":
      return "green";
    default:
      throw new Error(`unknown light: ${light}`);
  }
}
console.log(nextLight("green"), nextLight("off"));

let log = "";
switch (2) {
  case 2:
    log += "two ";
  case 3:
    log += "three ";
    break;
  case 4:
    log += "four ";
}
console.log(log);
```

Output:
```text
yellow green
two three 
```

`"red"` and `"off"` share one result, which is a good use of falling through. The second example shows the bug: case 3 runs although the value is 2. Always add a `default`. When an unknown value should be impossible, throw an error there, so that a new value is noticed at once.

> All cases of a switch share one block. If two cases declare a `const` with the same name, you get a syntax error. Put braces around the body of each case to give each its own block.

### A lookup object

When each case only gives a value, a table in an object is shorter and can be extended without touching the logic.

```javascript
const messages = {
  404: "Page not found",
  500: "The server failed",
};
const messageFor = (status) => messages[status] ?? "Something went wrong";
console.log(messageFor(404), "/", messageFor(418));
```

Output:
```text
Page not found / Something went wrong
```

`messages[status]` reads the property whose name is in `status`. If the key comes from a user, prefer a `Map`, or check with `Object.hasOwn`, because a plain object also inherits names such as `toString`.

### Which one to choose

| Situation | Use |
|---|---|
| ranges and mixed conditions | `if` and `else if` |
| choose one of two values | ternary |
| one value against fixed cases, with actions | `switch` |
| one value mapped to another value | lookup object or `Map` |

### Exercise

Write `grade(score)`: 90 and more is `"A"`, 75 and more is `"B"`, 50 and more is `"C"`, less is `"F"`. A score below 0 or above 100 throws an error.

### Solution

```javascript
function grade(score) {
  if (score < 0 || score > 100) throw new RangeError("score must be 0 to 100");
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 50) return "C";
  return "F";
}
console.log(grade(90), grade(89), grade(50), grade(0));
```

Output:
```text
A B C F
```

The guard comes first. Each later line only runs if the earlier ones did not return, so there is no need to write `score < 90 && score >= 75`. The exercise tests the edges 90, 89 and 50, because mistakes sit there.

### Key points

- Only the first true branch of an `if` chain runs, so put the most specific condition first.
- Guard clauses handle special cases early and keep the main path flat.
- `switch` uses `===` and falls through without `break` or `return`.
- Use a lookup object or a `Map` when every case only gives a value.

### Questions

Question: What happens if you forget a break in a switch?
Answer: Execution continues into the statements of the next case, whether or not it matches, until a break, a return or the end. This is called falling through. It is useful for sharing one result between cases, and otherwise a bug.

Question: How does switch compare values?
Answer: It uses strict equality, so the string "2" does not match case 2. Values from forms and web addresses are strings, so convert them before the switch.

Question: What is a guard clause and why is it useful?
Answer: It is a check at the start of a function that handles a special case and returns or throws at once. The rest of the function can then assume valid input and does not need deep nesting.

Question: When would you replace a switch with an object or a Map?
Answer: When each case only maps one value to another, such as a status code to a message. The table is shorter, easy to extend and can be tested or loaded as data. A switch is still right when the cases run different actions.

## Loops over numbers, arrays and objects
A loop repeats work. JavaScript has five forms. Two of them cover most of your needs: `for...of` for going through items, and the classic `for` when you need the position.

### The classic for loop

```javascript
for (let i = 0; i < 3; i++) {
  console.log("turn", i);
}
```

Output:
```text
turn 0
turn 1
turn 2
```

The three parts in the parentheses are the start (`let i = 0`, runs once), the condition (`i < 3`, tested before every turn) and the step (`i++`, runs after every turn). The variable exists only inside the loop, and each turn gets its own copy of it. This last point matters for functions that are made inside a loop, as you will see in the lesson on closures.

The usual mistake is the edge. An array of three items has the positions 0, 1 and 2, so the condition is `i < list.length`. With `<=` the last turn reads a position that does not exist and gets `undefined`.

### Going through items with for...of

`for...of` gives you each value of an array, string, `Map`, `Set` or any other **iterable** (an object that can hand out its values one by one). There is no counter, so there is no edge to get wrong.

```javascript
const cart = ["pen", "bag", "lamp"];
for (const item of cart) {
  if (item === "bag") continue;
  console.log(item);
}
for (const [index, item] of cart.entries()) {
  console.log(index, item);
}
```

Output:
```text
pen
lamp
0 pen
1 bag
2 lamp
```

`continue` skips the rest of this turn. `break` leaves the loop completely. `entries()` gives pairs of position and value, and the square brackets take each pair apart.

### Going through the keys of an object

`for...in` gives the **keys** of an object, as strings. It also visits keys that the object inherits, and it is wrong for arrays, because it gives positions as text and any extra properties too. The clear way is to ask for the entries and loop over them with `for...of`.

```javascript
const stock = { pen: 4, bag: 0, lamp: 7 };
for (const [name, amount] of Object.entries(stock)) {
  console.log(name, amount);
}
const list = ["a", "b"];
for (const key in list) {
  console.log(key, typeof key);
}
```

Output:
```text
pen 4
bag 0
lamp 7
0 string
1 string
```

### while and do...while

Use `while` when you do not know the number of turns before you start. `do...while` tests at the end, so its body runs at least once.

```javascript
let balance = 100;
let years = 0;
while (balance < 150) {
  balance = balance * 1.1;
  years += 1;
}
console.log(years, balance.toFixed(2));
```

Output:
```text
5 161.05
```

Something inside the loop must move the condition toward false. If not, the loop never ends. In a browser an endless loop freezes the whole tab, because the page and your code share one thread.

### Choosing a loop

| You need | Use |
|---|---|
| each value | `for...of` |
| the position too | `for...of` with `entries()`, or the classic `for` |
| keys of an object | `Object.keys` or `Object.entries` with `for...of` |
| an unknown number of turns | `while` |
| a new array from an old one | `map` and `filter`, in a later lesson |

Arrays also have a method `forEach`, which calls a function for each item. You cannot use `break` in it, and it does not wait for asynchronous work, so `for...of` is usually the better choice.

### Loops inside loops

A loop inside another loop is normal for a table. But look at the amount of work: with 1,000 items in both loops, the body runs 1,000,000 times. If the inner loop only searches for something, a `Set` or `Map` removes it. To leave both loops at once, move them into a function and use `return`. A **label** also works, but few people know it:

```javascript
const seats = [["taken", "taken"], ["taken", "free"], ["free", "free"]];
search: for (let row = 0; row < seats.length; row++) {
  for (let col = 0; col < seats[row].length; col++) {
    if (seats[row][col] === "free") {
      console.log("first free seat:", row, col);
      break search;
    }
  }
}
```

Output:
```text
first free seat: 1 1
```

> Do not add or remove items of an array while you loop over it. Positions shift and items are skipped. Build a new array instead.

### Exercise

Write `countLetters(text)` that returns an object with the number of times each letter appears. Ignore spaces. `countLetters("see me")` gives `{ s: 1, e: 3, m: 1 }`.

### Solution

```javascript
function countLetters(text) {
  const counts = {};
  for (const letter of text) {
    if (letter === " ") continue;
    counts[letter] = (counts[letter] ?? 0) + 1;
  }
  return counts;
}
console.log(countLetters("see me"));
```

Output:
```text
{ s: 1, e: 3, m: 1 }
```

The first time a letter appears, `counts[letter]` is `undefined`, and `??` turns that into 0. This counting pattern appears in many interview tasks.

### Key points

- `for...of` gives values, and `for...in` gives keys as strings, including inherited ones.
- Use `i < list.length`, because the last position is length minus 1.
- `break` leaves a loop, and `continue` goes to the next turn.
- `forEach` cannot be stopped and does not wait for promises.
- An endless loop freezes the page, because code and page share one thread.

### Questions

Question: What is the difference between for...in and for...of?
Answer: for...in goes through the keys of an object as strings, including inherited ones. for...of goes through the values of an iterable, such as an array, string, Map or Set. For arrays use for...of, and for plain objects use Object.entries with for...of.

Question: How do you stop a forEach early?
Answer: You cannot, except by throwing an error. Use for...of with break, or a method that stops by itself, such as some, every or find.

Question: Why is it a problem to remove items from an array while looping over it by position?
Answer: After a removal all later items move one position down, but the counter still goes up, so the item after the removed one is skipped. Build a new array with filter, or loop from the end to the start.

Question: A loop inside a loop compares two lists of 10,000 items each and the page hangs. What do you change?
Answer: The body runs up to 100 million times. Put one list into a Set or a Map first, then loop once over the other list and look each item up. That is about 20,000 steps instead.
