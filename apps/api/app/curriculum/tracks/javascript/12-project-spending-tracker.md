---
title: Project: a spending tracker
level: advanced
---

## Project step 1: plan the data and write the logic
In this chapter you build a small program for the browser, a spending tracker. A user adds what they paid for, removes entries, filters by category and sees totals. The data stays after a reload. There is no library. The aim is to see how the parts of this course fit together in one clean design.

### What it must do

1. Add an entry with a text, an amount and a category. Refuse wrong input with a clear message.
2. Remove an entry.
3. Show only one category, or all.
4. Show the total of what is visible, and the sum per category.
5. Keep everything after a reload.

### The design

Many first projects read values back from the page: the total is calculated by reading the numbers in the list. This breaks as soon as the look of the page changes. We turn it around. The **state**, one plain object, is the truth. The page is only a picture of it.

```text
user action -> new state -> save
                         -> draw the page
```

The files:

```text
index.html
src/
  logic.js    pure functions, no page, no storage
  store.js    holds the state and tells others about changes
  storage.js  loads and saves
  view.js     draws the state and reads the form
  main.js     connects the parts
test/
  logic.test.js
```

Each file has one job. `logic.js` can be tested in Node.js in milliseconds, because it knows nothing about a browser. The examples below run as single files. In the project, write `export` in front of each function and constant that another file uses.

### The state

Ask what the smallest set of facts is. The entries and the chosen filter are facts. The total is not, because it can be calculated. If you stored it, you would have to keep it right in every place that changes an entry. So store facts and calculate the rest.

Amounts are kept in whole cents, for the reason you know from the lesson on numbers.

### Reading user input

Users type `"12.50"`, `"12,5"` or `"abc"`. One function turns the text into cents or throws an error with a message for the user.

```javascript
function parseAmount(text) {
  const clean = text.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) {
    throw new RangeError("Enter an amount such as 12.50");
  }
  const [whole, part = ""] = clean.split(".");
  const cents = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  if (cents === 0) throw new RangeError("The amount must be above zero");
  return cents;
}
for (const text of ["12.50", "12,5", "7", "abc", "0", "1.999"]) {
  try {
    console.log(text, "->", parseAmount(text));
  } catch (error) {
    console.log(text, "->", error.message);
  }
}
```

Output:
```text
12.50 -> 1250
12,5 -> 1250
7 -> 700
abc -> Enter an amount such as 12.50
0 -> The amount must be above zero
1.999 -> Enter an amount such as 12.50
```

The two halves are handled as whole numbers. `Number("1.15") * 100` would give `114.99999999999999`.

### Changes as pure functions

Each change takes the present state and an **action**, an object that says what happened, and returns a new state. A function of this form is called a **reducer**, because it has the shape of the function you give to `reduce`.

```javascript
const CATEGORIES = ["food", "travel", "home", "other"];
const initialState = { entries: [], filter: "all" };

function reduce(state, action) {
  switch (action.type) {
    case "add": {
      const { id, text, cents, category } = action.entry;
      if (text.trim() === "") throw new RangeError("Enter a description");
      if (!CATEGORIES.includes(category)) throw new RangeError("Pick a category");
      const entry = { id, text: text.trim(), cents, category };
      return { ...state, entries: [entry, ...state.entries] };
    }
    case "remove":
      return {
        ...state,
        entries: state.entries.filter((entry) => entry.id !== action.id),
      };
    case "filter":
      return { ...state, filter: action.category };
    default:
      throw new Error(`unknown action: ${action.type}`);
  }
}

const actions = [
  { type: "add", entry: { id: 1, text: "Bus ", cents: 250, category: "travel" } },
  { type: "add", entry: { id: 2, text: "Soup", cents: 480, category: "food" } },
  { type: "remove", id: 1 },
];
const end = actions.reduce(reduce, initialState);
console.log(end.entries, initialState.entries.length);
```

Output:
```text
[ { id: 2, text: 'Soup', cents: 480, category: 'food' } ] 0
```

The id comes from outside. If the reducer made a random id itself, it would no longer be pure, and a test could not know the result.

The whole history of actions gives the final state through `reduce`. This makes bugs easy to repeat: record the actions, and run them again.

### Calculated values

```javascript
function visibleEntries({ entries, filter }) {
  return filter === "all"
    ? entries
    : entries.filter((entry) => entry.category === filter);
}
const total = (entries) => entries.reduce((sum, { cents }) => sum + cents, 0);
function totalsByCategory(entries) {
  const sums = new Map();
  for (const { category, cents } of entries) {
    sums.set(category, (sums.get(category) ?? 0) + cents);
  }
  return [...sums].sort((a, b) => b[1] - a[1]);
}
const formatMoney = (cents) =>
  new Intl.NumberFormat("en", { style: "currency", currency: "EUR" }).format(
    cents / 100,
  );
const entries = [
  { cents: 480, category: "food" },
  { cents: 250, category: "travel" },
  { cents: 1000, category: "food" },
];
console.log(totalsByCategory(entries));
console.log(formatMoney(total(visibleEntries({ entries, filter: "food" }))));
```

Output:
```text
[ [ 'food', 1480 ], [ 'travel', 250 ] ]
€14.80
```

Functions that calculate values from the state are often called **selectors**.

### Exercise

Add an action `{ type: "edit", id, changes }` that changes some fields of one entry. Other entries must keep their identity, and an unknown id changes nothing.

### Solution

```javascript
function edit(state, { id, changes }) {
  const entries = state.entries.map((entry) =>
    entry.id === id ? { ...entry, ...changes, id } : entry,
  );
  return { ...state, entries };
}
const state = { entries: [{ id: 1, cents: 5 }, { id: 2, cents: 9 }] };
const next = edit(state, { id: 2, changes: { cents: 10 } });
console.log(next.entries, next.entries[0] === state.entries[0]);
```

Output:
```text
[ { id: 1, cents: 5 }, { id: 2, cents: 10 } ] true
```

Writing `id` last protects it from being replaced by `changes`.

### Key points

- One plain object holds the facts. The page is drawn from it and never read back.
- Store facts, and calculate totals when needed.
- A reducer takes a state and an action and returns a new state.
- Pass ids and times in from outside, so the logic stays pure and easy to test.

### Questions

Question: Why should the page not be the place where the state lives?
Answer: Then every calculation depends on the markup, values must be read back from text, and two places can disagree. With one state object, the logic works without a page and the screen can be drawn again at any time.

Question: What is a reducer?
Answer: A pure function that takes the current state and an action and returns the next state. It does not change the old state and has no side effects. That makes changes easy to test, record and repeat.

Question: Why is the total not stored in the state?
Answer: It follows from the entries. If it were stored, every change would also have to update it, and one forgotten place would make it wrong. Calculated values are worked out from the facts, and cached only if that is too slow.

Question: Why does the program parse the amount from text without multiplying a fraction by 100?
Answer: Fractions such as 1.15 are not stored exactly, so the product can be slightly wrong. Handling the part before and after the dot as whole numbers gives exact cents.

## Project step 2: the store and the screen
The logic is ready. Now something must hold the current state, tell others when it changes, and draw it.

### The store

A store has three functions: read the state, send an action, and register a listener. This is the **observer pattern**: many listeners can watch one source without the source knowing them.

```javascript
function createStore(reducer, state) {
  const listeners = new Set();
  return {
    getState: () => state,
    dispatch(action) {
      const next = reducer(state, action);
      if (next === state) return;
      state = next;
      for (const listener of [...listeners]) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
const counter = createStore((n, action) => n + (action.by ?? 0), 0);
const stop = counter.subscribe((n) => console.log("now", n));
counter.dispatch({ by: 2 });
counter.dispatch({ by: 0 });
stop();
counter.dispatch({ by: 5 });
console.log(counter.getState());
```

Output:
```text
now 2
7
```

The state lives in the closure, so nobody can change it except through `dispatch`. If the reducer returns the same state, the listeners are not called. `subscribe` returns the function that removes the listener, which is easier to use than a second method. The loop goes over a copy of the set, so a listener may remove itself while it runs. This small function is the core idea of several well known state libraries.

### The markup

```html
<main>
  <h1>Spending</h1>
  <form id="add-form">
    <label>What <input name="text" required maxlength="60"></label>
    <label>Amount <input name="amount" inputmode="decimal" required></label>
    <label>Category
      <select name="category">
        <option>food</option>
        <option>travel</option>
        <option>home</option>
        <option>other</option>
      </select>
    </label>
    <button>Add</button>
    <p id="form-error" role="alert"></p>
  </form>
  <label>Show <select id="filter"></select></label>
  <p>Total: <strong id="total" aria-live="polite"></strong></p>
  <ul id="entries"></ul>
</main>
<script type="module" src="src/main.js"></script>
```

`role="alert"` and `aria-live` make screen readers say the text when it changes. `inputmode="decimal"` shows a number keyboard on a phone.

### Drawing

`render` takes the state and makes the page look like it. It does not know which action happened. That is why the page can never disagree with the state.

```javascript
// view.js
import { visibleEntries, total, formatMoney } from "./logic.js";

const list = document.querySelector("#entries");
const totalBox = document.querySelector("#total");
const filter = document.querySelector("#filter");

function createRow({ id, text, cents, category }) {
  const row = document.createElement("li");
  row.dataset.id = id;
  const label = document.createElement("span");
  label.textContent = `${text} (${category}) ${formatMoney(cents)} `;
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.action = "remove";
  button.textContent = "Remove";
  button.setAttribute("aria-label", `Remove ${text}`);
  row.append(label, button);
  return row;
}

export function render(state) {
  const entries = visibleEntries(state);
  filter.value = state.filter;
  totalBox.textContent = formatMoney(total(entries));
  if (entries.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No entries yet";
    list.replaceChildren(empty);
  } else {
    list.replaceChildren(...entries.map(createRow));
  }
}
```

The user's text goes in with `textContent`, so it cannot carry code. Drawing the whole list for each change is simple and fast enough for hundreds of rows.

It has a cost, though. The old elements are gone, so the focus is lost after a click on "Remove". Move it to a sensible place, such as the next button or the list. With thousands of rows you would compare the old and the new list by id and change only the difference. That is the work that user interface libraries do for you.

### Listening

```javascript
// main.js
import { reduce, initialState, parseAmount, CATEGORIES } from "./logic.js";
import { createStore } from "./store.js";
import { render } from "./view.js";

const store = createStore(reduce, initialState);
const form = document.querySelector("#add-form");
const errorBox = document.querySelector("#form-error");
const filter = document.querySelector("#filter");
filter.append(...["all", ...CATEGORIES].map((name) => new Option(name)));

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const { text, amount, category } = Object.fromEntries(new FormData(form));
  try {
    const cents = parseAmount(amount);
    const entry = { id: crypto.randomUUID(), text, cents, category };
    store.dispatch({ type: "add", entry });
    errorBox.textContent = "";
    form.reset();
    form.elements.text.focus();
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    errorBox.textContent = error.message;
  }
});
filter.addEventListener("change", () => {
  store.dispatch({ type: "filter", category: filter.value });
});
document.querySelector("#entries").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action='remove']");
  if (!button) return;
  store.dispatch({ type: "remove", id: button.closest("li").dataset.id });
});

store.subscribe(render);
render(store.getState());
```

Look at how short each listener is. It reads the input, sends one action and stops. It does not touch the list or the total. The delete buttons use delegation, so new rows work by themselves. Only a `RangeError`, which our own checks throw, is shown to the user. Any other error is a bug and must reach the console.

`crypto.randomUUID()` is available only on secure pages, which means `https` or `localhost`. So test with a small local server and not by opening the file directly. Modules need that too:

```bash
npx serve .
```

### Exercise

Add an undo button. Write `withHistory(reducer)` that wraps any reducer. Its state is `{ past, present }`, and the action `{ type: "undo" }` goes one step back. Keep at most 50 old states.

### Solution

```javascript
function withHistory(reducer, limit = 50) {
  return ({ past, present }, action) => {
    if (action.type === "undo") {
      if (past.length === 0) return { past, present };
      return { past: past.slice(0, -1), present: past.at(-1) };
    }
    const next = reducer(present, action);
    if (next === present) return { past, present };
    return { past: [...past, present].slice(-limit), present: next };
  };
}
const add = withHistory((n, action) => n + action.by);
let state = { past: [], present: 0 };
for (const action of [{ by: 5 }, { by: 3 }, { type: "undo" }]) {
  state = add(state, action);
}
console.log(state);
```

Output:
```text
{ past: [ 0 ], present: 5 }
```

This works only because no reducer changes an old state. Keeping 50 states is cheap, since they share all entries that did not change.

### Key points

- A store holds the state in a closure and calls its listeners after each change.
- `render(state)` draws everything from the state and does not care what happened.
- Listeners read input and dispatch one action. They do not change the page themselves.
- Show expected errors to the user, and let unknown ones reach the console.
- Immutable states make undo a matter of keeping the old ones.

### Questions

Question: What is the observer pattern?
Answer: An object keeps a list of listeners and calls each one when something changes. The source does not need to know who listens. DOM events, stores and event emitters all use it. A way to unsubscribe is part of it, or listeners leak.

Question: What is the advantage of drawing the whole view from the state after each change?
Answer: There is one path from data to screen, so the screen cannot drift away from the data, and no action needs its own drawing code. The cost is more DOM work and lost focus, which libraries reduce by changing only the differences.

Question: Why does the click listener sit on the list and not on each button?
Answer: The rows are created again at each drawing. One listener on the parent uses bubbling and closest, so it works for all present and future rows, and no listeners have to be added or removed.

Question: How does immutability make undo simple?
Answer: Each change makes a new state and leaves the old one as it was, so undo only has to put an old state back. If states were changed in place, you would need a reverse operation for every action or deep copies.

## Project step 3: saving, testing and finishing
The program works until you reload the page. Now you add storage, tests and the last touches that separate a demo from something people can use.

### Saving with a version

Saving is one more listener on the store. Loading happens once at the start. What was stored may come from an older version of your program, or may be damaged, so it must be checked. Put a version number next to the data.

```javascript
const KEY = "spending";
const VERSION = 2;

const isEntry = (entry) =>
  typeof entry?.id === "string" &&
  typeof entry.text === "string" &&
  Number.isInteger(entry.cents) &&
  typeof entry.category === "string";

function upgrade({ version, entries }) {
  if (version === 1) {
    return entries.map((entry) => ({ category: "other", ...entry }));
  }
  return version === VERSION ? entries : [];
}
function loadEntries(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY));
    return saved ? upgrade(saved).filter(isEntry) : [];
  } catch {
    return [];
  }
}
function saveEntries(storage, entries) {
  try {
    storage.setItem(KEY, JSON.stringify({ version: VERSION, entries }));
    return true;
  } catch {
    return false;
  }
}

const memory = new Map();
const storage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
};
console.log(loadEntries(storage));
const old = { version: 1, entries: [{ id: "a", text: "Tea", cents: 300 }, 7] };
storage.setItem(KEY, JSON.stringify(old));
console.log(loadEntries(storage));
storage.setItem(KEY, "{broken");
console.log(loadEntries(storage), saveEntries(storage, []));
```

Output:
```text
[]
[ { category: 'other', id: 'a', text: 'Tea', cents: 300 } ]
[] true
```

Version 1 had no categories, so `upgrade` adds one. The item `7` is not an entry and is dropped. Damaged text gives an empty list instead of a white page. Only the entries are saved, not the filter, because a filter from last week would hide data and confuse the user.

`JSON.parse(null)` gives `null`, so the first visit needs no special case.

Connecting it in `main.js` takes a few lines:

```javascript
const entries = loadEntries(localStorage);
const store = createStore(reduce, { ...initialState, entries });
store.subscribe(render);
let saved = entries;
store.subscribe((state) => {
  if (state.entries === saved) return;
  saved = state.entries;
  if (!saveEntries(localStorage, saved)) showWarning("Your data was not saved");
});
```

The comparison `state.entries === saved` shows the use of immutable updates again. A change of the filter keeps the same array, so nothing is written.

### Tests

The logic has the most rules, so it gets the most tests. They need no browser.

```javascript
// test/logic.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { reduce, initialState, parseAmount } from "../src/logic.js";

const tea = { id: "1", text: "Tea", cents: 300, category: "food" };

test("adding puts the newest entry first", () => {
  const one = reduce(initialState, { type: "add", entry: tea });
  const two = reduce(one, { type: "add", entry: { ...tea, id: "2" } });
  assert.deepEqual(two.entries.map((entry) => entry.id), ["2", "1"]);
  assert.equal(one.entries.length, 1, "the old state is not changed");
});

test("an empty description is refused", () => {
  const entry = { ...tea, text: "  " };
  assert.throws(() => reduce(initialState, { type: "add", entry }), RangeError);
});

for (const [text, cents] of [["12.50", 1250], ["12,5", 1250], ["0.07", 7]]) {
  test(`${text} is ${cents} cents`, () => {
    assert.equal(parseAmount(text), cents);
  });
}
```

Notice that the first test also checks that the old state did not change. This rule is easy to break later, and hard to notice.

Then add one or two tests in a real browser for the main path: open the page, add an entry, reload, and see that it is still there. That checks what no logic test can: the names of the form fields, the listeners and the storage together.

### A last look before you publish

- **Keyboard.** Use the whole program without a mouse. Is the focus always visible, and where is it after you remove an entry?
- **Names.** Does every input have a label? Do buttons say what they do?
- **Small screens.** Try a narrow window and large text.
- **Bad days.** Fill the storage, block it, type very long words, enter 500 entries.
- **Two tabs.** Open the page twice. Listen to the `storage` event to load the new entries in the second tab. Without this, the last tab to save wins and the other's work is lost.

### Publishing

This program is a set of plain files, so any static web host can serve it. Before that, run the linter and the tests, and let a bundler make a small build with hashed file names. Add a headers rule for a Content Security Policy such as `default-src 'self'`. It works here because the page loads nothing from other places and has no script inside the HTML.

Write a short README: what the program does, how to start it, how to test it, and which decisions you made. In an interview, those decisions are what people ask about.

### What to build next

Each idea trains another part of this course.

- Export the entries as a CSV file with `Blob` and `URL.createObjectURL`, and release the address after the download.
- A chart of spending per month, loaded with `import()` only when it is opened.
- A service worker, so that the page opens without a network.
- A server with accounts. Then the store sends requests, and you need the states loading and failed, retries, and a rule for two devices that change the same entry.

### Exercise

Write `toCsv(entries)`. The first line is `text,category,amount`. Amounts have two digits. A text that contains a comma, a quote or a line break is put in quotes, and quotes inside it are doubled.

### Solution

```javascript
function toCsv(entries) {
  const cell = (value) => {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const rows = entries.map(({ text, category, cents }) =>
    [text, category, (cents / 100).toFixed(2)].map(cell).join(","),
  );
  return ["text,category,amount", ...rows].join("\n");
}
console.log(
  toCsv([
    { text: "Tea, green", category: "food", cents: 300 },
    { text: 'The "Blue" lamp', category: "home", cents: 2550 },
  ]),
);
```

Output:
```text
text,category,amount
"Tea, green",food,3.00
"The ""Blue"" lamp",home,25.50
```

`map(cell)` treats every value in the same way, so no column can be forgotten. If the file will be opened in a spreadsheet program, a text that starts with `=` could be read as a formula. Put a single quote in front of such texts.

### Key points

- Store a version number with saved data, upgrade old versions, and drop what is not valid.
- Loading and saving can fail, and the program must go on.
- Test the rules without a browser, and the main path with one.
- Check the keyboard, small screens, long texts, full storage and two tabs before you publish.

### Questions

Question: Why store a version number with data in localStorage?
Answer: The data outlives your code. A user may return after months with data in an old shape. The version tells the program how to convert it, so new code does not fail or lose the entries.

Question: How would you explain the architecture of a small app without a framework?
Answer: One state object is the source of truth. Listeners turn user input into actions, a pure reducer calculates the next state, and the store tells its subscribers. One subscriber draws the page and another saves. Logic, drawing and storage can be tested and replaced separately.

Question: Two tabs of the same app overwrite each other's data. What can you do?
Answer: Listen to the storage event and load the newer data into the state of the other tab. Before saving, read the stored data again and merge by id if both have changed. For real conflicts between devices, a server with versions per entry is needed.

Question: What do you test in such a project, and at which level?
Answer: The parsing, the reducer and the calculated totals with many fast unit tests, including edges and wrong input. Loading and saving with a pretend storage. Then one or two browser tests for the main path, because they prove that the form, the listeners and the storage work together.
