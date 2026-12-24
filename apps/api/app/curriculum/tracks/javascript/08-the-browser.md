---
title: JavaScript in the browser
level: intermediate
---

## The DOM: finding and changing elements
When a browser reads HTML, it builds a tree of objects in memory. This tree is the **Document Object Model**, or DOM. Each tag becomes an **element** object, and each piece of text becomes a text node. JavaScript changes the page by changing these objects, and the browser redraws what changed.

```html
<main id="shop">
  <h1 class="title">Tea shop</h1>
  <ul id="list">
    <li data-id="1">Green tea</li>
    <li data-id="2">Black tea</li>
  </ul>
</main>
```

### Finding elements

```javascript
const title = document.querySelector(".title");
const list = document.getElementById("list");
const items = document.querySelectorAll("#list li");
console.log(items.length, title.textContent); // 2 "Tea shop"

for (const item of items) {
  console.log(item.dataset.id);
}
const missing = document.querySelector(".nothing"); // null
```

`querySelector` takes any CSS selector and returns the first match, or `null`. `querySelectorAll` returns all of them in a `NodeList`, which has `forEach` and works in `for...of`, but is not an array. Use `[...items]` to get array methods. You can search inside an element too: `list.querySelector("li")`.

`Cannot read properties of null` nearly always means that the selector found nothing. Either it has a mistake, or the script ran before the element existed.

From an element you can walk the tree: `parentElement`, `children`, `nextElementSibling`. `element.closest("li")` goes up until a selector matches, starting with the element itself. It is very useful in event handlers.

### Reading and changing

| Task | Code |
|---|---|
| text | `element.textContent = "New"` |
| an attribute | `element.getAttribute("href")`, `setAttribute(name, value)` |
| a property | `input.value`, `input.checked`, `link.href` |
| a class | `element.classList.add("open")`, `remove`, `toggle` |
| a `data-` value | `element.dataset.id` |
| one style | `element.style.width = "50%"` |
| read a final style | `getComputedStyle(element).color` |

Prefer changing classes over single styles. The look then stays in the CSS file.

An **attribute** is what stands in the HTML. A **property** is the present state of the object. They often agree, but not always. The attribute `value` of an input is its first value, and the property `value` is what the user has typed.

### textContent or innerHTML

`textContent` puts plain text into the page. `innerHTML` reads the string as HTML and builds elements from it. If the string contains something that a user typed, that user can put a script into your page. So use `textContent` for data.

```javascript
const comment = '<img src="x" onerror="steal()">';
box.textContent = comment; // shows the text, harmless
box.innerHTML = comment;   // builds the image and runs steal()
```

This attack is called cross-site scripting. The lesson on security returns to it.

### Creating and removing

```javascript
function createRow(product) {
  const row = document.createElement("li");
  row.dataset.id = product.id;
  const name = document.createElement("strong");
  name.textContent = product.name;
  row.append(name, ` for ${product.price} EUR`);
  return row;
}
const rows = products.map(createRow);
list.append(...rows);
list.querySelector("li")?.remove();
list.replaceChildren(); // removes everything inside
```

`append` takes elements and strings. A string becomes text and never HTML. `prepend`, `before`, `after` and `replaceWith` put elements in other places. An element can be in one place only: if you append an element that is already on the page, it **moves**.

Build many elements first and add them in one step, as above. For larger pieces, write the HTML in a `<template>` tag, which the browser does not show, and copy it with `template.content.cloneNode(true)`.

### Live and fixed collections

`querySelectorAll` gives a fixed list from the moment of the call. The older `getElementsByClassName` and the property `children` are **live**: they change by themselves when the page changes. Removing elements while you loop over a live collection skips some of them. Copy it into an array first.

### When the page is ready

A module script runs after the HTML is read, so the elements exist. In an old script in the head, wait for the event:

```javascript
document.addEventListener("DOMContentLoaded", start);
```

`DOMContentLoaded` fires when the HTML is read. The `load` event on `window` fires later, when images and styles have arrived too.

### Exercise

Write `render(products)` that replaces the content of the list with one row per product, and shows the text "Nothing here yet" when there are none. Product names come from users.

### Solution

```javascript
function render(products) {
  if (products.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "Nothing here yet";
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...products.map(createRow));
}
```

`replaceChildren` removes the old rows and adds the new ones in one step. `createRow` uses `textContent`, so a name such as `<b>x</b>` appears as plain text.

### Key points

- The DOM is a tree of objects that the browser builds from HTML.
- `querySelector` returns the first match or `null`, and `querySelectorAll` returns a fixed `NodeList`.
- Attributes are the starting values in the HTML, and properties are the present state.
- Use `textContent` for data. `innerHTML` with user text lets attackers run code.
- An element has one place, so appending it again moves it.

### Questions

Question: What is the difference between textContent and innerHTML?
Answer: textContent treats the string as plain text. innerHTML parses it as HTML and creates elements, so text from users can carry code that runs. Use textContent for data, and innerHTML only for markup that you control or have cleaned.

Question: What is the difference between an attribute and a property?
Answer: The attribute is written in the HTML and is always text. The property belongs to the DOM object and holds the present state, with any type. For an input, the attribute value is the starting text and the property value is what the user has typed.

Question: document.querySelector returns null although the element is in the HTML. What are the likely causes?
Answer: The script ran before the element was read, which defer or type="module" solves. Or the selector is wrong, for example without the dot for a class. The element may also be created later by other code, or live in an iframe or shadow tree.

Question: What is the difference between a live collection and a static NodeList?
Answer: A live collection, such as children or getElementsByClassName, changes when the page changes. querySelectorAll returns a static list that stays as it was. Removing items while looping over a live one skips elements.

## Events, bubbling and delegation
The browser tells your code what happens through **events**: a click, a key, a finished download. You register a function for an event type on an object, and the browser calls it with an **event object** that describes what happened.

```javascript
const button = document.querySelector("#save");
function onSave(event) {
  console.log(event.type, event.target.id);
}
button.addEventListener("click", onSave);
button.removeEventListener("click", onSave);
```

`removeEventListener` needs the **same function**. If you registered an arrow function written in place, you cannot remove it later, because a second arrow function is a different object. Keep a name for it, or register it with a signal and abort that.

The third argument holds options:

| Option | Effect |
|---|---|
| `once: true` | the listener is removed after its first call |
| `capture: true` | it runs on the way down instead of on the way up |
| `passive: true` | it promises not to call `preventDefault`, so scrolling stays smooth |
| `signal` | aborting the signal removes the listener |

### The journey of an event

If you click a button inside a form inside a page, which of them was clicked? All of them. The event travels through three phases.

1. **Capture**: from `window` down to the parent of the button.
2. **Target**: the button itself.
3. **Bubbling**: from the button back up to `window`.

Normal listeners run in the target and bubbling phases. So a listener on the form also hears a click on the button.

- `event.target` is the innermost element where it happened.
- `event.currentTarget` is the element whose listener is running now.

Most events bubble. `focus`, `blur`, `mouseenter` and `mouseleave` do not. For focus there are `focusin` and `focusout`, which do.

### Stopping things

Two methods are often mixed up.

- `event.preventDefault()` stops what the browser would do by itself: follow the link, send the form, scroll. The event still travels.
- `event.stopPropagation()` stops the journey. The browser's own action still happens.

Avoid `stopPropagation` when you can. Code further up, such as a menu that closes on a click anywhere, then stops working, and the reason is hard to find.

### Delegation

You have a list with 500 rows, and each has a delete button. You could add 500 listeners, and one more for each new row. Bubbling offers a better way: put **one** listener on the list and find out which row was meant. This is **event delegation**.

```javascript
list.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button || !list.contains(button)) return;
  const id = button.closest("li").dataset.id;
  if (button.dataset.action === "delete") deleteItem(id);
  if (button.dataset.action === "edit") editItem(id);
});
```

`event.target` may be an icon inside the button, so `closest` walks up to the button itself. If the click was somewhere else in the list, `closest` returns `null` and nothing happens. Rows that are added later work without any extra code.

### Running code without a page

The event system is a class, `EventTarget`, that also exists in Node.js. You can use it for your own objects.

```javascript
class Cart extends EventTarget {
  #items = [];
  add(item) {
    this.#items.push(item);
    const detail = { item, count: this.#items.length };
    this.dispatchEvent(new CustomEvent("change", { detail }));
  }
}
const cart = new Cart();
cart.addEventListener("change", (event) => console.log(event.detail));
cart.addEventListener("change", () => console.log("once"), { once: true });
cart.add("tea");
cart.add("milk");
```

Output:
```text
{ item: 'tea', count: 1 }
once
{ item: 'milk', count: 2 }
```

A `CustomEvent` carries your data in `detail`. Listeners run at once and in the order in which they were added. `dispatchEvent` returns after all of them have run.

### Keyboard and pointer

Use `keydown` and read `event.key`, such as `"Enter"`, `"Escape"` or `"a"`. `event.ctrlKey` and the others tell you which helper keys are held. For mouse, finger and pen together, use pointer events such as `pointerdown` and `pointermove`.

> Use a real `button` for actions. It can be reached with the keyboard, and Enter and Space press it without extra code. A clickable `div` gives none of this, and many people cannot use it.

### Events that come too often

`scroll`, `pointermove` and `input` can fire many times per second. Do little work in them, or limit how often your function runs. The helpers for that, debounce and throttle, are written step by step in a later chapter.

### Exercise

A menu opens with a button. It should close when the user clicks anywhere outside it or presses Escape. All listeners must be gone after it closes.

### Solution

```javascript
function openMenu(menu) {
  const controller = new AbortController();
  const { signal } = controller;
  menu.hidden = false;
  const close = () => {
    menu.hidden = true;
    controller.abort();
  };
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (!menu.contains(event.target)) close();
    },
    { signal },
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape") close();
    },
    { signal },
  );
}
```

`contains` asks whether the click was inside the menu. One `abort()` removes both listeners, so nothing piles up when the menu is opened many times.

### Key points

- An event goes down to its target (capture) and then back up (bubbling).
- `target` is where it happened, and `currentTarget` is where your listener sits.
- `preventDefault` stops the browser's action, and `stopPropagation` stops the journey.
- Delegation uses one listener on a parent and `closest` to find the item.
- To remove a listener, you need the same function or an abort signal.

### Questions

Question: What is event delegation and why is it useful?
Answer: You add one listener to a parent element and use event.target, usually with closest, to see which child was meant. It works because events bubble. It needs fewer listeners and also handles children that are added later.

Question: What is the difference between event.target and event.currentTarget?
Answer: target is the element where the event started, for example an icon inside a button. currentTarget is the element that the running listener was added to. In a delegated listener they are usually different.

Question: What is the difference between preventDefault and stopPropagation?
Answer: preventDefault cancels the built in action of the browser, such as sending a form, and the event continues to travel. stopPropagation keeps other elements from hearing the event, but the built in action still happens.

Question: Why does removeEventListener("click", () => save()) not remove anything?
Answer: It must receive the same function object that was registered. The arrow function in this call is a new object. Store the function in a variable, or register it with an AbortSignal and abort it.

## Forms and input validation
Forms are how users send data. The browser already does a lot: it collects values, checks simple rules, supports the keyboard and offers saved data. Good JavaScript adds to this and does not rebuild it.

```html
<form id="signup" novalidate>
  <label for="email">Email</label>
  <input id="email" name="email" type="email" required
         aria-describedby="email-error">
  <p id="email-error" class="error"></p>

  <label for="age">Age</label>
  <input id="age" name="age" type="number" min="18" required
         aria-describedby="age-error">
  <p id="age-error" class="error"></p>

  <button>Sign up</button>
</form>
```

- `name` decides the key under which a value is sent. An input without a name is not sent.
- A `label` connected with `for` makes the text clickable, and screen readers read it.
- A `button` in a form sends it unless you write `type="button"`.
- `required`, `min`, `maxlength`, `pattern` and `type="email"` are checks that the browser knows.
- `novalidate` turns off the browser's own message boxes, so that you can show your own text. The checks still work from JavaScript.

### Handling the submit event

Listen to `submit` on the form and not to `click` on the button. Pressing Enter in a field also sends the form.

```javascript
const form = document.querySelector("#signup");
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!showErrors(form)) return;
  const values = Object.fromEntries(new FormData(form));
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    await sendSignup({ ...values, age: Number(values.age) });
    form.reset();
  } finally {
    button.disabled = false;
  }
});
```

`preventDefault` keeps the browser from loading a new page. `FormData` collects all named values, and `Object.fromEntries` turns them into an object. Disabling the button prevents a double order from an impatient second click.

`FormData` works outside a page too, so you can see its behavior:

```javascript
const data = new FormData();
data.append("email", "mina@example.com");
data.append("age", 30);
data.append("topic", "tea");
data.append("topic", "food");
const values = Object.fromEntries(data);
console.log(values);
console.log(typeof values.age, data.getAll("topic"));
```

Output:
```text
{ email: 'mina@example.com', age: '30', topic: 'food' }
string [ 'tea', 'food' ]
```

Two facts matter here. Every value is a **string**, so convert numbers yourself. And when several fields have the same name, as with a group of checkboxes, `fromEntries` keeps only the last. Use `getAll`. A checkbox that is not checked does not appear at all.

### Showing errors

Each input has a `validity` object that says which rule failed, and `checkValidity()` returns true or false.

```javascript
function messageFor(input) {
  const { validity } = input;
  if (validity.valueMissing) return "Please fill in this field";
  if (validity.typeMismatch) return "This does not look like an email address";
  if (validity.rangeUnderflow) return `The minimum is ${input.min}`;
  return validity.valid ? "" : "Please check this value";
}
function showErrors(form) {
  let firstBad = null;
  for (const input of form.querySelectorAll("input")) {
    const text = messageFor(input);
    document.getElementById(`${input.id}-error`).textContent = text;
    input.setAttribute("aria-invalid", String(text !== ""));
    if (text && !firstBad) firstBad = input;
  }
  firstBad?.focus();
  return firstBad === null;
}
```

Moving the focus to the first wrong field helps everybody, and most of all people who use a keyboard or a screen reader. Show an error when the user leaves the field or sends the form, not after the first letter.

For your own rules, such as two passwords that must match, call `input.setCustomValidity("text")`. An empty string clears it.

### Which event to use

| Event | When |
|---|---|
| `input` | after every change of the value |
| `change` | when the user has finished, for example by leaving the field |
| `blur` | when the field loses the focus |
| `submit` | when the form is sent and the browser's checks passed, or with `novalidate` always |

### The server decides

Checks in the browser are for comfort. Anyone can send a request without your page. So the server must check everything again, and its answer may contain errors too, such as "this email is already used". Show them in the same place as your own.

> Do not stop users from pasting, and do not refuse names or addresses because of a narrow pattern. Real names have spaces, dashes and accents.

### Files

An `<input type="file">` gives `input.files`, a list of `File` objects with `name`, `size` and `type`. Put the file in a `FormData` and pass it as the `body` of `fetch`. Do not set the content type yourself then, because the browser must add a separator to it.

### Exercise

Write a function `validate(values)` that takes an object with the texts `email` and `age` and returns an object of error messages. It has no errors when the result is empty. This logic can then be tested without a page.

### Solution

```javascript
function validate({ email = "", age = "" }) {
  const errors = {};
  if (!/^\S+@\S+$/.test(email.trim())) errors.email = "Enter an email address";
  const years = Number(age);
  if (age.trim() === "" || !Number.isInteger(years)) {
    errors.age = "Enter a whole number";
  } else if (years < 18) {
    errors.age = "You must be at least 18";
  }
  return errors;
}
console.log(validate({ email: "mina@example.com", age: "30" }));
console.log(validate({ email: "mina", age: "" }));
```

Output:
```text
{}
{ email: 'Enter an email address', age: 'Enter a whole number' }
```

The check for an empty text is needed because `Number("")` is 0. Without it, an empty age would give the message "You must be at least 18".

### Key points

- Listen to `submit` on the form, and call `preventDefault` when you send the data yourself.
- `FormData` values are strings (or files), and `getAll` reads repeated names.
- `input` fires on every change, and `change` when the user is done.
- Connect labels and error texts to their fields, and focus the first wrong field.
- Checks in the browser help the user. Checks on the server protect the data.

### Questions

Question: Why listen to the submit event of the form instead of the click event of the button?
Answer: A form can also be sent with the Enter key in a field, and it may have more than one button. The submit event covers all of these. It fires after the browser's own checks have passed, while a click fires before them. It is also the place where preventDefault stops the page from loading again.

Question: Why is validation in the browser not enough?
Answer: Anyone can turn it off or send a request directly to the server. Browser checks give quick feedback. The server must repeat every check that protects data or money.

Question: What is the difference between the input and change events?
Answer: input fires after every single change, such as each typed letter. For a text field, change fires only when the value has changed and the user leaves the field. For a checkbox or a select, change fires right after the choice.

Question: A quantity from a form is "2", and adding 1 gives "21". What happened?
Answer: Form values are strings, so + joins the texts. Convert the value first with Number(value), and check that the result is a valid number, because an empty field would become 0.

## Loading data with fetch
`fetch` sends a request to a server and gives you the answer without loading a new page. It returns a promise for a `Response`.

```javascript
const response = await fetch("https://api.example.com/users/7");
if (!response.ok) throw new Error(`status ${response.status}`);
const user = await response.json();
```

There are two steps, and both are asynchronous. The first promise is fulfilled when the headers of the answer have arrived. `response.json()` then reads the body and parses it.

### fetch does not reject on 404

This is the most important fact about `fetch`. It rejects only when no answer came: no network, a wrong address, a blocked or aborted request. A 404 or a 500 **is** an answer, so the promise is fulfilled. You must look at `response.ok`, which is true for the status codes 200 to 299.

The `Response` class can be used without a server, so this example shows the rule with a pretend `fetch`:

```javascript
const fakeFetch = async (url) =>
  url === "/ok"
    ? Response.json({ name: "Mina" })
    : new Response("no such page", { status: 404 });

async function getJson(url) {
  const response = await fakeFetch(url);
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${response.status}: ${text}`);
  }
  return response.json();
}
console.log(await getJson("/ok"));
await getJson("/nothing").catch((error) => console.log(error.message));

const once = Response.json([1]);
await once.json();
await once.json().catch((error) => console.log(error.name));
```

Output:
```text
{ name: 'Mina' }
404: no such page
TypeError
```

The last lines show that a body can be read **once**. Keep the result, or call `response.clone()` first.

### Sending data

```javascript
const response = await fetch("/api/orders", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ item: "tea", quantity: 2 }),
  signal: AbortSignal.timeout(8000),
});
```

The body must be text or a similar type, so an object has to pass through `JSON.stringify`. If you forget it, the server receives `[object Object]`. Build addresses with `URLSearchParams`, which escapes special characters:

```javascript
const query = new URLSearchParams({ q: "tea & milk", page: 2 });
console.log(`/search?${query}`);
```

Output:
```text
/search?q=tea+%26+milk&page=2
```

### HTTP in short

| Method | Use | Same effect if repeated |
|---|---|---|
| GET | read | yes |
| POST | create, or start an action | no |
| PUT | replace the whole thing | yes |
| PATCH | change a part | not always |
| DELETE | remove | yes |

| Status | Meaning |
|---|---|
| 200, 201, 204 | fine, created, fine with an empty body |
| 301, 304 | moved, not changed since your copy |
| 400, 422 | the request is wrong |
| 401, 403 | not signed in, not allowed |
| 404, 409 | not found, conflict |
| 429 | too many requests |
| 500, 502, 503 | the server failed or is busy |

A 204 has no body, so `response.json()` would throw. Check the status before you parse.

### CORS

A page from one **origin** (scheme, host and port together) may not freely read answers from another origin. This **same-origin policy** protects users: without it, any page could read your mail in the background, using your cookies.

A server can allow it with headers such as `Access-Control-Allow-Origin`. This system is called **CORS**. For requests that are not simple, such as those with a JSON body or a method like DELETE, the browser first sends an `OPTIONS` request to ask for permission. This is the **preflight**.

So a CORS error is repaired on the **server**, not in your JavaScript. The option `mode: "no-cors"` does not help. It gives you an answer that you cannot read. A request from Node.js or a command line tool has no such limit, because the rule exists only in browsers.

Cookies are sent to your own origin by default. For another origin you need `credentials: "include"`, and the server must allow it by name.

### The four states of a screen

A request can be running, finished with data, finished with nothing, or failed. Show something sensible for each: a loading sign, the list, "no results", and an error with a button to try again. Forgetting the last two is the most common weakness of student projects.

### Exercise

Write `requestJson(url, options)` for a project: it sends `options.data` as JSON, throws an error with a `status` property for bad answers, and returns `null` for 204. It takes the fetch function as an option so that it can be tested.

### Solution

```javascript
async function requestJson(url, { data, fetchFn = fetch, ...options } = {}) {
  if (data !== undefined) {
    options.method ??= "POST";
    options.body = JSON.stringify(data);
    options.headers = { "Content-Type": "application/json", ...options.headers };
  }
  const response = await fetchFn(url, options);
  if (!response.ok) {
    const error = new Error(`request failed with status ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}
const echo = async (url, { method = "GET", body }) =>
  url === "/bad"
    ? new Response(null, { status: 503 })
    : Response.json({ method, body: body ?? null });

console.log(await requestJson("/orders", { data: { id: 1 }, fetchFn: echo }));
console.log(await requestJson("/orders", { fetchFn: echo }));
await requestJson("/bad", { fetchFn: echo }).catch((e) => console.log(e.status));
```

Output:
```text
{ method: 'POST', body: '{"id":1}' }
{ method: 'GET', body: null }
503
```

One such function in a project means that no caller can forget the check of `response.ok`.

### Key points

- `fetch` rejects only when no answer arrives. Check `response.ok` for 404 and 500.
- Reading the body is a second asynchronous step, and it works once.
- Send JSON with a `Content-Type` header and `JSON.stringify`.
- The browser enforces CORS, and the server grants it.
- Plan for loading, data, empty and error.

### Questions

Question: Does fetch reject when the server answers with status 404?
Answer: No. A 404 is a complete answer, so the promise is fulfilled with a response whose ok property is false. fetch rejects only for network problems, blocked requests and aborts. The code must check response.ok itself.

Question: What is CORS and where is it fixed?
Answer: Browsers do not let a page read answers from another origin unless that server allows it with headers such as Access-Control-Allow-Origin. So it is fixed on the server, or by sending the request through your own server. Client code cannot switch it off.

Question: What is a preflight request?
Answer: Before certain requests to another origin, such as DELETE or a POST with JSON, the browser sends an OPTIONS request. The server answers which origins, methods and headers it allows. Only then does the browser send the real request.

Question: Why does calling response.json() twice fail?
Answer: The body is a stream that is read once. After the first call it is used up, and the second call rejects with a TypeError. Save the parsed value, or clone the response before reading it.

## Browser storage, URLs and history
A page forgets everything when it is loaded again. If something should stay, you must store it. The browser has several places for this, and the address bar is one of them.

| Place | Size | Lives until | Sent to the server |
|---|---|---|---|
| `localStorage` | about 5 MB | it is deleted | no |
| `sessionStorage` | about 5 MB | the tab is closed | no |
| cookie | about 4 KB each | its date passes | with every request |
| IndexedDB | large | it is deleted | no |
| the URL | short | the link is used | the part before `#` |

All of them belong to one origin. Another site cannot read yours. But every script on your own page can, including the ones you load from others.

### localStorage

It stores strings under names. Anything else must pass through JSON.

```javascript
localStorage.setItem("theme", "dark");
localStorage.getItem("theme");   // "dark"
localStorage.getItem("nothing"); // null
localStorage.removeItem("theme");
localStorage.setItem("cart", JSON.stringify([{ id: 1 }]));
```

Four things go wrong in practice. The stored text may be old or damaged, so parsing can throw. `setItem` throws when the space is full or storage is blocked. The value `false` comes back as the string `"false"`, which is truthy. And the calls are synchronous, so large values slow the page. A small wrapper deals with the first three. It takes the storage as a parameter, so it can be tested with a pretend one:

```javascript
function createStore(storage, key, fallback) {
  return {
    load() {
      try {
        return JSON.parse(storage.getItem(key)) ?? fallback;
      } catch {
        return fallback;
      }
    },
    save(value) {
      try {
        storage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    },
  };
}
const memory = new Map();
const fake = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
};
const settings = createStore(fake, "settings", { sound: true });
console.log(settings.load());
settings.save({ sound: false });
console.log(settings.load());
memory.set("settings", "{broken");
console.log(settings.load());
```

Output:
```text
{ sound: true }
{ sound: false }
{ sound: true }
```

When one tab changes `localStorage`, the other tabs of the same site receive a `storage` event. The tab that made the change does not.

> Do not store passwords or sign-in tokens in `localStorage`. If an attacker manages to run one script in your page, it can read everything there.

### Cookies

A **cookie** is a small text that the browser sends with every request to the site. That is why it suits sign-in and does not suit large data. The server sets it, with rules attached:

```text
Set-Cookie: session=abc123; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400
```

- `HttpOnly`: JavaScript cannot read it. Use it for every sign-in cookie.
- `Secure`: it is sent only over an encrypted connection.
- `SameSite=Lax` or `Strict`: it is not sent, or only in few cases, with requests that start on other sites.
- `Max-Age`: its life in seconds. Without it, the cookie ends with the browser session.

### IndexedDB

IndexedDB is a real database in the browser. It stores objects, files and large lists, it has indexes and transactions, and it works without blocking. Its interface is old and event based, so most teams use a small library around it. Choose it for programs that work without a network, or for data that is too large for `localStorage`.

### State in the URL

If a user filters a list and sends the link to a friend, the friend should see the same filter. So put such state in the address. `URL` and `URLSearchParams` read and change addresses without cutting strings by hand.

```javascript
const url = new URL("https://shop.example.com/list?color=red&page=2#top");
console.log(url.pathname, url.searchParams.get("color"), url.hash);
url.searchParams.set("page", 3);
url.searchParams.append("tag", "tea & milk");
url.searchParams.delete("color");
console.log(url.href);
console.log(new URL("../help", "https://example.com/a/b/c").href);
```

Output:
```text
/list red #top
https://shop.example.com/list?page=3&tag=tea+%26+milk#top
https://example.com/a/help
```

Values from the address are strings, and any user can change them. Check them like any other input.

### The history

A program that changes the page without loading it must also handle the back button.

```javascript
function showPage(number) {
  history.pushState({ number }, "", `?page=${number}`);
  draw(number);
}
window.addEventListener("popstate", (event) => {
  draw(event.state?.number ?? 1);
});
```

`pushState` changes the address and adds an entry, with no request to the server. When the user presses back or forward, the `popstate` event fires and you draw the matching state. `replaceState` changes the current entry without adding one, which suits a filter that changes with every key. Router libraries are built on these calls. Your server must also answer these addresses, because a user can load them directly.

### Other browser tools worth knowing

| Tool | What it does |
|---|---|
| `navigator.clipboard.writeText(text)` | copies text, after a user action |
| `Blob`, `File`, `URL.createObjectURL` | hold raw data and give it an address, for example for a download |
| `matchMedia("(max-width: 600px)")` | asks a CSS media question and reports changes |
| `document.visibilityState` and `visibilitychange` | tell you whether the tab is hidden, so you can pause or save |
| `BroadcastChannel` | sends messages between tabs of the same site |
| `WebSocket`, `EventSource` | receive messages from a server while the page is open |
| `navigator.geolocation`, `Notification` | need the permission of the user |

Before you use a newer tool, test that it exists, as in `if ("share" in navigator)`, and offer another way when it does not. This is called **feature detection**. Ask for a permission only at the moment when the user can see why you need it.

### Exercise

Write `readFilters(search)` that reads `"?sort=price&page=x&tag=a&tag=b"` and returns `{ sort, page, tags }`. The sort must be `"name"` or `"price"`, with `"name"` as default. A page that is not a positive whole number becomes 1.

### Solution

```javascript
function readFilters(search) {
  const params = new URLSearchParams(search);
  const sort = params.get("sort");
  const page = Number(params.get("page"));
  return {
    sort: ["name", "price"].includes(sort) ? sort : "name",
    page: Number.isInteger(page) && page > 0 ? page : 1,
    tags: params.getAll("tag"),
  };
}
console.log(readFilters("?sort=price&page=x&tag=a&tag=b"));
console.log(readFilters(""));
```

Output:
```text
{ sort: 'price', page: 1, tags: [ 'a', 'b' ] }
{ sort: 'name', page: 1, tags: [] }
```

`get` returns `null` for a missing name, and `Number(null)` is 0, which fails the test for a positive number.

### Key points

- `localStorage` keeps strings until they are deleted, and `sessionStorage` until the tab closes.
- Parsing and saving can both fail, so wrap them.
- Cookies travel with every request. Use `HttpOnly`, `Secure` and `SameSite` for sign-in.
- Put state that should be shared or bookmarked in the URL.
- `pushState` adds a history entry, and `popstate` tells you about back and forward.

### Questions

Question: What are the differences between localStorage, sessionStorage and cookies?
Answer: localStorage keeps about 5 MB of text until it is deleted. sessionStorage is the same but ends with the tab. A cookie holds about 4 KB, has an expiry date and is sent to the server with each request. Only a cookie can be hidden from JavaScript with HttpOnly.

Question: Why should a sign-in token not be stored in localStorage?
Answer: Any script that runs on the page can read localStorage. One cross-site scripting hole, or one bad package, would let an attacker copy the token and use it elsewhere. An HttpOnly cookie cannot be read by scripts.

Question: What kind of state belongs in the URL?
Answer: State that describes what the user is looking at: page number, search text, filters, an open item. Then reload, back, bookmarks and shared links work. Private data does not belong there, because addresses end up in logs and histories.

Question: What does history.pushState do and what do you have to handle yourself?
Answer: It changes the address and adds a history entry without loading a page. You must draw the matching content yourself, listen to popstate for back and forward, and make sure the server answers the address when it is loaded directly.
