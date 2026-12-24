---
title: First steps
level: basic
---

## Running JavaScript in a browser and in Node.js
JavaScript is a programming language that was made to give web pages behavior. Today it runs in two main places. Every web browser runs it inside pages. **Node.js** runs it outside the browser, for servers, scripts and tools. The language is the same in both. What differs is what the program can reach.

Two words help here. The **engine** is the program that reads your code and executes it. The **host** is the program around the engine, which gives your code extra tools. In a browser the host gives you `document`, which is the page. In Node.js the host gives you files and network servers instead. So `const total = 2 + 3` works everywhere, but `document` does not exist in Node.js.

### Your first program

Install Node.js, make a file called `hello.mjs`, and put this in it:

```javascript
const name = "Mina";
const items = 3;
console.log("Hello, " + name);
console.log("You have", items, "items");
```

Output:
```text
Hello, Mina
You have 3 items
```

Run it from a terminal, in the folder that holds the file:

```bash
node hello.mjs
```

`const` gives a name to a value. `console.log` prints to the terminal, or to the console panel of the developer tools when the code runs in a page. You can give it several values with commas between them, and it prints them with spaces. The ending `.mjs` tells Node.js to treat the file as a modern **module**, a file with its own scope that can share code with other files.

You can also type `node` alone to get a prompt where each line runs at once. Browsers have the same thing: press F12 and open the Console tab.

### Adding JavaScript to a page

A page loads a script with the `script` tag. The browser reads HTML from top to bottom, so it matters when the script runs. If it runs before the rest of the page is read, it cannot find elements further down.

```html
<!doctype html>
<html lang="en">
  <head>
    <title>Shop</title>
    <script type="module" src="app.js"></script>
  </head>
  <body>
    <h1 id="title">Loading</h1>
  </body>
</html>
```

| Tag | Download | Runs |
|---|---|---|
| `<script src>` | stops the reading of HTML | at once, before the rest of the page |
| `<script defer src>` | while HTML is read | after the HTML is read, in order |
| `<script async src>` | while HTML is read | as soon as it arrives, in any order |
| `<script type="module" src>` | while HTML is read | after the HTML is read, in order |

Use `type="module"` for new code. Use `async` only for a script that depends on nothing else, such as one that counts visits.

### Statements, comments and semicolons

A program is a list of **statements**, and they run from top to bottom. A statement normally ends with a semicolon. If you leave it out, the engine often adds it at the end of the line. This is called **automatic semicolon insertion**, and it sometimes guesses wrong:

```javascript
function getUser() {
  return
  { name: "Mina" };
}
console.log(getUser()); // the object is never returned
```

Output:
```text
undefined
```

The engine puts a semicolon right after `return`, so the function returns nothing, which JavaScript shows as `undefined`. Keep the value, or at least its opening brace, on the same line as `return`. Most teams let a formatter add semicolons for them.

Text after `//` is a comment that the engine ignores. A longer comment goes between `/*` and `*/`.

### Reading an error

When something goes wrong, the program stops and prints an error. Read the first line of the message, then the first file and line number that belong to you.

```text
file:///home/mina/hello.mjs:3
console.log("Hello, " + nane);
                        ^
ReferenceError: nane is not defined
    at file:///home/mina/hello.mjs:3:25
```

`ReferenceError` means that a name does not exist, and here it is a typing mistake. A `SyntaxError` means that the engine could not read the file, so no line of it ran. A `TypeError` means that you used a value in a way it does not support, such as calling a number as if it were a function.

### Strict mode

Old JavaScript let some mistakes pass in silence. For example, assigning to a name that you never declared created a global variable. **Strict mode** turns such mistakes into errors. Modules and classes are always strict. An old script opts in with the line `"use strict";` at its top. All code in this course is strict.

### Exercise

Write a file that stores a city and a temperature and prints `It is 31 degrees in Pune`. Then misspell one name on purpose and read the error.

### Solution

```javascript
const city = "Pune";
const degrees = 31;
console.log("It is", degrees, "degrees in", city);
```

Output:
```text
It is 31 degrees in Pune
```

If you write `degres` in the last line, you get `ReferenceError: degres is not defined` with the line number.

### Key points

- The engine runs the language, and the host (browser or Node.js) adds tools such as `document` or file access.
- `defer` and `type="module"` scripts run after the HTML is read, in order. `async` scripts run in any order.
- A line break after `return` ends the statement, so the function returns `undefined`.
- Modules are always in strict mode.

### Questions

Question: What is the difference between defer and async on a script tag?
Answer: Both download the file while the HTML is still being read. A deferred script waits until the HTML is read and keeps the order of the tags. An async script runs as soon as it arrives, so its order is not known and it may run before the page is complete.

Question: Why does document work in the browser console but fail in Node.js?
Answer: `document` is not part of the language. The browser is the host that provides it. Node.js is another host, which provides files, processes and servers but has no page.

Question: A function has return on one line and an object on the next line. What does it return?
Answer: It returns undefined. The engine inserts a semicolon directly after return when a line break follows, so the object below is never reached. The opening brace must be on the same line as return.

Question: What does strict mode change?
Answer: It turns silent mistakes into errors, for example assigning to a name that was never declared or writing to a read-only property. It also makes `this` undefined in a plain function call. Modules and class bodies are always strict.

## Variables with let, const and var
A program needs to remember values and give them names. A **variable** is a name that is connected to a value. JavaScript has three words for making one: `const`, `let` and `var`. New code uses the first two.

```javascript
const taxRate = 0.2;
let total = 50;
total = total + total * taxRate;
console.log(total);

let coupon;
console.log(coupon);
```

Output:
```text
60
undefined
```

The equals sign is not a claim that two things are equal. It is an action, called **assignment**: work out the right side, then connect the name on the left to the result. A `let` variable without a value holds `undefined` until you assign one. A `const` must get its value where it is made.

### What const protects

You cannot assign a `const` name a second time. That is all it protects. If the value is an object or an array, its content can still change.

```javascript
const user = { name: "Mina" };
user.name = "Omar";
console.log(user.name);

try {
  user = { name: "Sara" };
} catch (error) {
  console.log(error.name + ": " + error.message);
}
```

Output:
```text
Omar
TypeError: Assignment to constant variable.
```

The `try` and `catch` words let the program continue after an error. A later lesson covers them. Here they only show what the error says.

### Blocks

A pair of braces that holds statements is a **block**. Variables made with `let` and `const` live only inside the block where they are made. This is good: a name that is used in ten lines cannot clash with the same name somewhere else.

```javascript
const price = 100;
if (price > 50) {
  const discount = 10;
  console.log(price - discount);
}
console.log(typeof discount);
```

Output:
```text
90
undefined
```

After the closing brace, `discount` does not exist. Using it directly would throw a `ReferenceError`. The operator `typeof` is safe to use with an unknown name, and it answers `undefined`.

### Why var is avoided

`var` is the old way. It ignores blocks and belongs to the whole function around it. You may also declare the same name twice with no error. Both habits hide bugs.

```javascript
if (true) {
  var leaked = "still here";
}
console.log(leaked);
```

Output:
```text
still here
```

You will meet `var` in old code and in interviews, so know its rules. The lesson on scope explains them fully.

| Word | Lives in | Assign again | Declare twice | Value before its line |
|---|---|---|---|---|
| `const` | block | no | error | throws |
| `let` | block | yes | error | throws |
| `var` | function | yes | allowed | `undefined` |

### Choosing names

A name can hold letters, digits, `_` and `$`, and it cannot start with a digit. Upper and lower case are different, so `total` and `Total` are two names. By custom, variables and functions use `camelCase`, classes use `PascalCase`, and fixed settings use `UPPER_CASE`, as in `MAX_RETRIES`. Say what the value means, not what type it is: `unpaidOrders` is better than `arr`.

> Start with `const`. Change it to `let` only when you really assign the name again. A reader who sees `const` then knows that the name keeps its value.

### Exercise

Two variables hold the wrong values: `let first = "tea"` and `let second = "milk"`. Swap them so that `first` holds `"milk"`, using one extra variable.

### Solution

```javascript
let first = "tea";
let second = "milk";
const saved = first;
first = second;
second = saved;
console.log(first, second);
```

Output:
```text
milk tea
```

Without `saved`, the first assignment would lose the word `tea`. Later you will learn a shorter way: `[first, second] = [second, first]`.

### Key points

- Use `const` by default and `let` when the name must be assigned again. Avoid `var`.
- `const` protects the name, not the content of the object it points at.
- `let` and `const` live in the nearest block, and `var` lives in the whole function.
- A declared variable without a value holds `undefined`.

### Questions

Question: A const object can still have its properties changed. What does const actually protect?
Answer: It protects the name. You cannot connect that name to a different value, but the object it points at stays changeable unless you freeze it with Object.freeze.

Question: What are the differences between var and let?
Answer: `let` belongs to the nearest block, and `var` belongs to the whole function. Reading a `let` variable before its line throws an error, while a `var` variable reads as undefined. `let` also refuses to declare the same name twice in one scope.

Question: Why do many teams prefer const even for values that nobody would change?
Answer: It tells the reader that the name will keep its value, so there is one thing less to follow. The engine also reports an error if someone assigns the name again by mistake.

Question: What happens if you write const limit; with no value?
Answer: It is a SyntaxError, and the file does not run at all. A const can never be assigned later, so it must receive its value where it is declared.

## Data types and typeof
Every value in JavaScript has a **type**, and the type decides what you can do with the value. The variable itself has no type. The same `let` name can hold a number now and a string later. This is called **dynamic typing**.

There are seven simple types, called **primitives**, and one other type, which is the object.

| Type | Example | `typeof` answers |
|---|---|---|
| string | `"tea"` | `"string"` |
| number | `42`, `3.5`, `NaN` | `"number"` |
| boolean | `true`, `false` | `"boolean"` |
| undefined | `undefined` | `"undefined"` |
| null | `null` | `"object"` |
| bigint | `10n` | `"bigint"` |
| symbol | `Symbol("id")` | `"symbol"` |
| object | `{ a: 1 }`, `[1, 2]` | `"object"` |
| function (a kind of object) | `() => 1` | `"function"` |

### Reading the table

Two lines surprise people. `typeof null` answers `"object"`. It is a mistake from the first version of the language, and it can never be fixed, because old pages depend on it. Also, an array is an object, so `typeof` cannot recognize it. Use `Array.isArray`.

```javascript
console.log(typeof null, typeof [1, 2]);
console.log(Array.isArray([1, 2]), Array.isArray("12"));

const value = null;
console.log(value === null);
console.log(typeof value === "object" && value !== null);
```

Output:
```text
object object
true false
true
false
```

The last line is the usual test for "a real object". It asks for the type and also rules out `null`. The sign `&&` means "and".

### undefined and null

Both mean "no value", but they come from different places. JavaScript itself uses `undefined`: a variable with no value yet, a property that does not exist, a function that returns nothing. People write `null` to say "I know that there is nothing here", for example a user with no photo. Many programs treat both in the same way, with `value == null`, which is true for exactly these two.

### Primitives cannot change

A primitive is **immutable**: nothing can change it from the inside. A method on a string always gives you a new string and leaves the old one alone.

```javascript
const word = "tea";
const loud = word.toUpperCase();
console.log(word, loud);

let a = 5;
let b = a;
b = b + 1;
console.log(a, b);
```

Output:
```text
tea TEA
5 6
```

When you assign a primitive to another name, the two names are independent. Objects act differently, because two names can share one object. A later lesson is about that.

You may ask how a primitive can have a method such as `toUpperCase`. When you write a dot after a string or a number, the engine uses a temporary object that carries the methods, and then forgets it. Never create these objects yourself with `new String("tea")`. The result is an object and not a string, and `typeof` and `===` then give answers that nobody expects.

### Changing one type into another

Do it openly, with a function whose name says the target type.

```javascript
console.log(Number("42") + 1, Number("4x"), Number(""));
console.log(String(42) + 1);
console.log(Boolean("false"), Boolean(""));
console.log(parseInt("42px", 10), parseFloat("3.5kg"));
```

Output:
```text
43 NaN 0
421
true false
42 3.5
```

`Number` wants the whole text to be a number, and answers `NaN` ("not a number") when it is not. An empty string becomes 0, which is a common source of bugs in forms. `parseInt` reads digits from the start and stops at the first other character. Give it the base 10 as a second argument. `Boolean("false")` is true, because every string that is not empty counts as true.

### Exercise

Write a function `describe(value)` that returns `"null"`, `"array"` or the answer of `typeof`. `describe([])` gives `"array"` and `describe(3)` gives `"number"`.

### Solution

```javascript
function describe(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}
console.log(describe(null), describe([]), describe(3), describe({}));
```

Output:
```text
null array number object
```

The two special cases come first, because `typeof` alone would call both of them an object.

### Key points

- There are seven primitive types (string, number, boolean, undefined, null, bigint, symbol), and everything else is an object.
- `typeof null` is `"object"`, and `Array.isArray` is the test for arrays.
- `undefined` is what the language gives you for a missing value, and `null` is what a person writes.
- Primitives are immutable and independent. Objects can be shared.
- `Number("")` is 0 and `Number("4x")` is `NaN`.

### Questions

Question: Which data types does JavaScript have?
Answer: Seven primitives: string, number, boolean, undefined, null, bigint and symbol. Everything else is an object, including arrays, functions and dates. Primitives are immutable and compared by value, while objects are compared by identity.

Question: How do you check that a value is a real object and not null?
Answer: Use `typeof value === "object" && value !== null`. The second part is needed because typeof null answers "object", which is an old mistake kept for compatibility. An array also passes this test, so use Array.isArray when that matters.

Question: What is the difference between null and undefined?
Answer: The language produces undefined by itself, for a variable without a value or a missing property. A programmer writes null to say that a value is empty on purpose. `null == undefined` is true, and `null === undefined` is false.

Question: How can the string "tea" have methods if it is a primitive?
Answer: When you use a dot on a primitive, the engine wraps it for a moment in an object that carries the methods, calls the method, and discards the wrapper. The primitive itself never changes.

## Numbers, rounding and BigInt
JavaScript has one ordinary number type for whole numbers and fractions. Each number is stored in 64 bits, in a format called **double precision floating point**. It covers a huge range, but it cannot store every value exactly. Most of the strange results come from this one fact.

```javascript
console.log(0.1 + 0.2);
console.log(0.1 + 0.2 === 0.3);
console.log(Math.abs(0.1 + 0.2 - 0.3) < Number.EPSILON);
```

Output:
```text
0.30000000000000004
false
true
```

The computer stores numbers in base two. In base ten you cannot write one third exactly, because the digits never end. In base two the same happens to one tenth. So 0.1 is stored as the nearest value that fits, and the small error shows up after adding. This is true in most languages, not only in JavaScript.

### What to do about it

- To compare results of calculations with fractions, check that the difference is small, as in the last line above. `Number.EPSILON` suits values near 1. For large values choose a tolerance that fits your data.
- For money, store whole cents. `1999` cents is exact, while `19.99` is not. Divide by 100 only when you show the amount.

### Rounding

| Call | Result for 2.5 | Result for -2.5 | Meaning |
|---|---|---|---|
| `Math.round(x)` | 3 | -2 | nearest, half goes up |
| `Math.floor(x)` | 2 | -3 | down |
| `Math.ceil(x)` | 3 | -2 | up |
| `Math.trunc(x)` | 2 | -2 | remove the fraction |

`toFixed` gives a **string** with a fixed number of digits, so use it for showing and not for calculating.

```javascript
const cents = 1999 * 3;
const shown = (cents / 100).toFixed(2);
console.log(shown, typeof shown);
console.log((1.005).toFixed(2));
console.log(Math.max(4, 9, 2), Math.min(4, 9, 2));
console.log(7 / 2, Math.trunc(7 / 2), 7 % 2);
```

Output:
```text
59.97 string
1.00
9 2
3.5 3 1
```

You may expect `1.01` in the second line. The stored value of 1.005 is a little below 1.005, so it rounds down. Notice also that `/` always keeps the fraction. There is no separate division for whole numbers, so use `Math.trunc`. The operator `%` gives the remainder.

### NaN and Infinity

Some calculations have no useful answer, and JavaScript does not throw an error for them. Dividing by zero gives `Infinity`. A failed conversion gives `NaN`. Once `NaN` is in a calculation, every result after it is `NaN` too.

```javascript
const typed = Number("12 apples");
console.log(typed, typed + 1);
console.log(typed === NaN, Number.isNaN(typed));
console.log(1 / 0, 0 / 0);
console.log(Number.isInteger(5.0), Number.isFinite(1 / 0));
```

Output:
```text
NaN NaN
false true
Infinity NaN
true false
```

`NaN` is the only value that is not equal to itself, so test it with `Number.isNaN`. There is also an older global `isNaN`, which converts its argument first, so `isNaN("tea")` is true. Prefer the version on `Number`.

> Check input where it enters the program. If `Number.isFinite(amount)` is false, stop there with a clear message. A `NaN` that travels through ten functions is hard to trace back.

### Very large whole numbers

Whole numbers are exact up to `Number.MAX_SAFE_INTEGER`, which is 9007199254740991. Above that, neighbors begin to share the same stored value. If a system sends you longer ids, keep them as strings. If you must calculate with them, use a **BigInt**, a whole number of any size that you write with an `n` at its end.

```javascript
console.log(2 ** 53 === 2 ** 53 + 1);
console.log(2n ** 64n);
console.log(7n / 2n);
try {
  console.log(5n + 1);
} catch (error) {
  console.log(error.name);
}
```

Output:
```text
true
18446744073709551616n
3n
TypeError
```

`**` means "to the power of". BigInt division drops the fraction. You cannot mix the two types in one calculation, so convert one side with `BigInt(...)` or `Number(...)`. BigInt is slower, and `JSON.stringify` refuses it, so use it only when you need it.

You can write `1_000_000` to make a long number easier to read. The underscores have no effect.

### Exercise

Three friends share a bill of 100.00. Work in cents and print each share so that the shares add up to the full amount. Give the extra cents to the first people.

### Solution

```javascript
const total = 10000;
const people = 3;
const base = Math.trunc(total / people);
const extra = total % people;
for (let i = 0; i < people; i++) {
  const share = base + (i < extra ? 1 : 0);
  console.log((share / 100).toFixed(2));
}
```

Output:
```text
33.34
33.33
33.33
```

The remainder tells you how many cents are left after an even split. `i < extra ? 1 : 0` means "1 if i is smaller than extra, otherwise 0". Rounding each share on its own would lose a cent.

### Key points

- All ordinary numbers are 64 bit floating point, so 0.1 + 0.2 is not exactly 0.3.
- Store money in whole cents, and use `toFixed` only for showing, because it returns a string.
- `NaN` is not equal to itself. Test with `Number.isNaN`.
- Whole numbers are safe up to 2 to the power of 53, minus 1. Use BigInt or strings above that.

### Questions

Question: Why is 0.1 + 0.2 not equal to 0.3?
Answer: Numbers are stored in base two with 64 bits, and one tenth has no exact form in base two. Both inputs are therefore slightly off, and the sum shows the error. Compare with a small tolerance, or work in whole units such as cents.

Question: What is wrong with checking result === NaN?
Answer: It is always false, because NaN is not equal to anything, including itself. Use Number.isNaN(result), which is true only for NaN and does not convert its argument.

Question: Your API returns a 19 digit order id and the last digits come out wrong in the browser. What happened?
Answer: The id is larger than Number.MAX_SAFE_INTEGER, so parsing it as a number rounded it to the nearest value that can be stored. The API should send the id as a string, and the client should keep it as a string.

Question: How do you do whole number division in JavaScript?
Answer: Use Math.trunc(a / b), because the / operator keeps the fraction. Math.floor gives the same result for positive numbers but goes one lower for negative ones. BigInt division drops the fraction by itself.

## Strings and template literals
Text is stored in **strings**. You can write a string with double quotes, single quotes or backticks. The first two mean the same thing, so pick one and let a formatter keep it consistent. Backticks make a **template literal**, which can do more.

```javascript
const name = "Mina";
const count = 3;
const line = `${name} has ${count} item${count === 1 ? "" : "s"}`;
console.log(line);
console.log(`Total: ${count * 20}
Thank you`);
```

Output:
```text
Mina has 3 items
Total: 60
Thank you
```

Inside `${ }` you can put any expression, and its result becomes text. A template literal can also run over several lines. Use it whenever you mix text and values, because it is easier to read than a chain of plus signs.

Some characters need a backslash in front: `\n` is a new line, `\t` is a tab, `\"` is a quote inside quotes, and `\\` is one backslash.

### Reading and cutting text

Each character has a position, or **index**, that starts at 0. `length` tells you how many positions there are.

```javascript
const code = "INV-2026-042";
console.log(code.length, code[0], code.at(-1));
console.log(code.slice(4, 8), code.slice(-3));
console.log(code.split("-"));
console.log(code.includes("2026"), code.startsWith("INV"));
console.log(code.indexOf("X"));
```

Output:
```text
12 I 2
2026 042
[ 'INV', '2026', '042' ]
true true
-1
```

`slice(4, 8)` takes from position 4 up to, but not including, position 8. A negative position counts from the end. `at(-1)` reads the last character. `indexOf` answers -1 when it finds nothing.

### Strings never change

A string is immutable, as every primitive is. All methods return a new string, and it is a common mistake to ignore the result.

```javascript
let city = "  new delhi ";
city.trim();
console.log(city.length);
city = city.trim().replaceAll("new", "New");
console.log(city, city.length);
console.log("7".padStart(3, "0"), "-".repeat(5));
```

Output:
```text
12
New delhi 9
007 -----
```

The first `trim` did its work, but nobody kept the result.

| Method | What it returns |
|---|---|
| `slice(start, end)` | a part of the text |
| `trim()` | the text without spaces at both ends |
| `split(separator)` | an array of parts |
| `replace(a, b)` | the text with the first `a` replaced |
| `replaceAll(a, b)` | the text with every `a` replaced |
| `toUpperCase()`, `toLowerCase()` | the text in one case |
| `includes`, `startsWith`, `endsWith` | true or false |
| `indexOf(text)` | the first position, or -1 |
| `padStart(length, fill)` | the text filled up at the front |
| `repeat(n)` | the text n times |

### Comparing text

`===` compares strings by content, character by character. The signs `<` and `>` use the numeric code of each character, so every capital letter comes before every small letter, and letters with accents come last. For lists that people read, use `localeCompare`, which follows the rules of a language.

```javascript
console.log("Zoo" < "apple");
console.log(["zoo", "Apple", "éclair"].sort());
console.log(["zoo", "Apple", "éclair"].sort((a, b) => a.localeCompare(b, "en")));
```

Output:
```text
true
[ 'Apple', 'zoo', 'éclair' ]
[ 'Apple', 'éclair', 'zoo' ]
```

### Characters that take two places

JavaScript stores text in units of 16 bits. Common letters need one unit. Many symbols, and most picture characters, need two, so `length` can be larger than the number of characters you see. Splitting with `for...of` or the spread `[...text]` goes by whole characters. Even then, some characters on the screen are built from several pieces. To count what a person sees, use `Intl.Segmenter`.

```javascript
const text = "a\u{1F4E6}b";
console.log(text.length, [...text].length);
```

Output:
```text
4 3
```

`\u{1F4E6}` writes a character by its number, here a picture of a parcel.

### Exercise

Write `toSlug(title)` that turns `"  My First Post "` into `"my-first-post"` for use in a web address.

### Solution

```javascript
function toSlug(title) {
  return title.trim().toLowerCase().split(/\s+/).join("-");
}
console.log(toSlug("  My First   Post "));
```

Output:
```text
my-first-post
```

`/\s+/` is a regular expression that matches one or more spaces, so repeated spaces do not give empty parts. `join("-")` puts the parts together with a dash between them.

### Key points

- Template literals with backticks and `${ }` are the clear way to build text.
- String methods return a new string, so keep the result.
- `slice` excludes its end position and accepts negative positions.
- `<` compares character codes. Use `localeCompare` for lists that people read.
- `length` counts 16 bit units, not visible characters.

### Questions

Question: You call name.toUpperCase() and name is still in lower case. Why?
Answer: Strings are immutable. The method returns a new string and leaves the old one as it was. You need to use or assign the result, as in name = name.toUpperCase().

Question: What can a template literal do that a normal string cannot?
Answer: It can contain expressions inside ${ }, whose results are turned into text, and it can span several lines. It can also be used with a tag, a function that receives the text parts and the values separately.

Question: Why does "Zoo" < "apple" give true?
Answer: The comparison uses the numeric code of each character, and all capital letters have lower codes than small letters. For an order that people expect, use localeCompare or an Intl.Collator.

Question: A user types ten characters, but length says twelve. How is that possible?
Answer: length counts 16 bit units. Many symbols, such as picture characters, need two units each. Spreading the string into an array counts code points, and Intl.Segmenter counts characters as a person sees them.
