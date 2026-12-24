---
title: Project: an application board
level: advanced
---

## Project step 1: the state of an application board
In this chapter you build a complete small app: a board for job applications. Each application is a card with a company and a role. It moves through the columns Saved, Applied, Interview and Closed. The user can add, move, delete, undo a deletion and search, and everything survives a reload. The project shows how the parts of this course work together.

### Plan before code

Write down what the user can do, and what the app must know for it.

1. Add a card with company and role. Both are required.
2. Move a card one column to the left or right.
3. Delete a card and undo the last deletion.
4. Search in company and role.
5. See the number of cards per column.

Now apply the method from the lesson on state. The cards change and cannot be calculated, so they are state. The last deleted card is state, for the undo. The search text is state too, but only the board view needs it. The cards per column, the counts and the search result are **calculated**.

### Files

```text
src/
  main.jsx
  board/
    boardReducer.js        rules, no React
    boardReducer.test.js
    useBoard.js            reducer plus storage
    Board.jsx              columns and search
    Card.jsx
    AddCard.jsx
    Board.test.jsx
```

The rules live in one file without React. It is the most important file, and the easiest to test.

### The reducer

Many handlers will change the same list, so a reducer fits. The actions are named after what the user does.

```javascript
const STAGES = ["saved", "applied", "interview", "closed"];
const emptyBoard = { cards: [], removed: null };

function boardReducer(board, action) {
  switch (action.type) {
    case "cardAdded": {
      const { id, company, role } = action;
      const card = { id, company, role, stage: "saved" };
      return { ...board, cards: [...board.cards, card] };
    }
    case "cardMoved": {
      const move = (card) => {
        const next = STAGES[STAGES.indexOf(card.stage) + action.by];
        return next ? { ...card, stage: next } : card;
      };
      const cards = board.cards.map((card) =>
        card.id === action.id ? move(card) : card
      );
      return { ...board, cards };
    }
    case "cardRemoved": {
      const index = board.cards.findIndex((card) => card.id === action.id);
      if (index === -1) return board;
      return {
        cards: board.cards.toSpliced(index, 1),
        removed: { card: board.cards[index], index },
      };
    }
    case "removalUndone": {
      if (!board.removed) return board;
      const { card, index } = board.removed;
      return { cards: board.cards.toSpliced(index, 0, card), removed: null };
    }
    default:
      throw new Error(`Unknown action: ${action.type}`);
  }
}

const actions = [
  { type: "cardAdded", id: "a", company: "North Bank", role: "Frontend" },
  { type: "cardAdded", id: "b", company: "Tea Works", role: "Full stack" },
  { type: "cardMoved", id: "a", by: 1 },
  { type: "cardMoved", id: "b", by: -1 },
  { type: "cardRemoved", id: "a" },
  { type: "removalUndone" },
];
const board = actions.reduce(boardReducer, emptyBoard);
for (const card of board.cards) console.log(card.id, card.company, card.stage);
console.log(board.removed);
```

Output:
```text
a North Bank applied
b Tea Works saved
null
```

The program runs a small story: two cards arrive, one moves forward, the other tries to move back from the first column, one is deleted and restored. In the project, `boardReducer.test.js` contains the same calls, each with a check of the result.

Look at the decisions.

- The **id comes with the action**. The reducer stays pure, and the test knows the id.
- Moving beyond the first or last column does nothing. `STAGES[-1]` is `undefined`, so the card stays as it is. The interface will disable the button as well, but the rule does not depend on it.
- For the undo, the reducer keeps the card **and its place**, so it returns to where it was.
- `toSpliced` copies the array, so the old state stays untouched.

### Calculated values

```javascript
function groupCards(cards, search) {
  const words = search.trim().toLowerCase();
  const found = cards.filter((card) =>
    `${card.company} ${card.role}`.toLowerCase().includes(words)
  );
  return Object.groupBy(found, (card) => card.stage);
}

const cards = [
  { id: 1, company: "North Bank", role: "Frontend", stage: "applied" },
  { id: 2, company: "Tea Works", role: "Frontend", stage: "saved" },
  { id: 3, company: "Blue Map", role: "Backend", stage: "saved" },
];
const groups = groupCards(cards, " front ");
console.log(Object.keys(groups).join(), groups.saved.length);
```

Output:
```text
applied,saved 1
```

A stage without cards has no key at all, so the view must use `groups[stage] ?? []`. `Object.groupBy` is available in current browsers. For older ones, use a loop.

### Loading from storage

Data from storage is data from **outside**. An older version of the app may have written it, or the user may have changed it. Check it before you use it.

```javascript
const KNOWN = ["saved", "applied", "interview", "closed"];

function readBoard(text) {
  const empty = { cards: [], removed: null };
  try {
    const data = JSON.parse(text);
    if (!Array.isArray(data?.cards)) return empty;
    const cards = data.cards.filter(
      (card) => typeof card?.company === "string" && KNOWN.includes(card.stage)
    );
    return { cards, removed: null };
  } catch {
    return empty;
  }
}

const good = '{"cards":[{"id":"a","company":"X","role":"Y","stage":"saved"}]}';
console.log(readBoard(good).cards.length);
console.log(readBoard("{broken").cards.length, readBoard(null).cards.length);
```

Output:
```text
1
0 0
```

`JSON.parse(null)` gives `null`, which the optional chaining handles. Without these checks, one broken entry would crash the app on each visit, and the user could not repair it.

### Exercise

Add the action `cardEdited` with an `id` and a `changes` object. Only `company` and `role` may be changed, and an empty text keeps the old value.

### Solution

```javascript
function editCard(card, changes) {
  return {
    ...card,
    company: changes.company?.trim() || card.company,
    role: changes.role?.trim() || card.role,
  };
}

const card = { id: "a", company: "Tea Works", role: "Frontend", stage: "saved" };
console.log(editCard(card, { company: " Tea Works Ltd ", stage: "closed" }));
console.log(editCard(card, { role: "  " }).role);
```

Output:
```text
{ id: 'a', company: 'Tea Works Ltd', role: 'Frontend', stage: 'saved' }
Frontend
```

In the reducer, `case "cardEdited"` maps over the cards and calls `editCard` for the matching one. Naming the allowed fields keeps `stage` and `id` safe.

### Key points

- List what the user can do, then find the smallest state that supports it.
- Keep the rules in a pure reducer, and pass ids and times in with the action.
- Undo needs the removed item and its place.
- Treat stored data like data from a stranger: parse it in a `try` and check its shape.

### Questions

Question: Why does the id of a new card come from the event handler and not from the reducer?
Answer: A reducer must be pure, and React may call it twice for one action. A random id made inside would differ between the calls. The handler makes it once and passes it in the action, which also makes tests simple.

Question: Which data of the board did you not put into state, and why?
Answer: The grouping by column, the counts and the search result. All follow from the cards and the search text, so they are calculated while rendering. Storing them would create copies that can go out of step.

Question: Why do you check data from localStorage?
Answer: It may be missing, broken or written by an older version with another shape. Without a check, the app could fail at every start. A failed check falls back to an empty or cleaned state.

Question: How would you change the reducer to support undo for every action?
Answer: Keep a history: past states, the present one and optionally future ones. Each action pushes the present state on the past. Undo takes the last past state as the present. Since states are immutable and share their unchanged parts, this costs little memory.

## Project step 2: components, storage and tests
The rules of the board are done and tested. Now they get a face. You connect the reducer with storage in a hook, build the components and test the whole from the outside.

### A hook for the board

```jsx
import { useEffect, useReducer } from "react";
import { boardReducer, readBoard } from "./boardReducer.js";

const KEY = "application-board";

export function useBoard() {
  const [board, dispatch] = useReducer(boardReducer, null, () =>
    readBoard(localStorage.getItem(KEY))
  );
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify({ cards: board.cards }));
  }, [board.cards]);
  return [board, dispatch];
}
```

The third argument of `useReducer` reads the storage once, before the first render. If you loaded it in an effect, the page would first show an empty board, and the saving effect could overwrite the data. Saving is a synchronization with something outside React, so it is a proper effect. Only the cards are saved, since an undo after a reload would surprise people.

### The form

Nothing on the screen depends on the text while the user types. So the fields can be uncontrolled.

```jsx
import { useRef } from "react";

export function AddCard({ onAdd }) {
  const firstField = useRef(null);
  function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const company = data.get("company").trim();
    const role = data.get("role").trim();
    if (!company || !role) return;
    onAdd({ company, role });
    form.reset();
    firstField.current.focus();
  }
  return (
    <form onSubmit={handleSubmit}>
      <label>
        Company <input ref={firstField} name="company" required />
      </label>
      <label>
        Role <input name="role" required />
      </label>
      <button>Add</button>
    </form>
  );
}
```

`required` lets the browser explain an empty field. The check in the code covers a text of spaces only. The focus returns to the first field, so several cards can be added without the mouse.

### A card

```jsx
export function Card({ card, isFirst, isLast, onMove, onRemove }) {
  const name = `${card.company}, ${card.role}`;
  return (
    <li>
      <strong>{card.company}</strong>
      <p>{card.role}</p>
      <button
        disabled={isFirst}
        aria-label={`Move ${name} back`}
        onClick={() => onMove(card.id, -1)}
      >
        Back
      </button>
      <button
        disabled={isLast}
        aria-label={`Move ${name} forward`}
        onClick={() => onMove(card.id, 1)}
      >
        Forward
      </button>
      <button aria-label={`Delete ${name}`} onClick={() => onRemove(card.id)}>
        Delete
      </button>
    </li>
  );
}
```

`Card` knows nothing about the reducer. It reports what the user wants. The labels contain the name of the card, because "Delete" twenty times in a row tells a screen reader user nothing. Buttons also work on phones and with the keyboard, where dragging is hard. Dragging can be added later as an extra.

### The board

```jsx
import { useState } from "react";
import { AddCard } from "./AddCard.jsx";
import { Card } from "./Card.jsx";
import { STAGES, groupCards } from "./boardReducer.js";
import { useBoard } from "./useBoard.js";

export function Board() {
  const [board, dispatch] = useBoard();
  const [search, setSearch] = useState("");
  const groups = groupCards(board.cards, search);

  const add = (fields) =>
    dispatch({ type: "cardAdded", id: crypto.randomUUID(), ...fields });
  const move = (id, by) => dispatch({ type: "cardMoved", id, by });
  const remove = (id) => dispatch({ type: "cardRemoved", id });

  return (
    <main>
      <h1>Applications</h1>
      <AddCard onAdd={add} />
      <input
        aria-label="Search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <p role="status">
        {board.removed && `${board.removed.card.company} was deleted`}
      </p>
      {board.removed && (
        <button onClick={() => dispatch({ type: "removalUndone" })}>
          Undo
        </button>
      )}
      {STAGES.map((stage, index) => (
        <section key={stage} aria-labelledby={stage}>
          <h2 id={stage}>
            {stage} ({(groups[stage] ?? []).length})
          </h2>
          <ul>
            {(groups[stage] ?? []).map((card) => (
              <Card
                key={card.id}
                card={card}
                isFirst={index === 0}
                isLast={index === STAGES.length - 1}
                onMove={move}
                onRemove={remove}
              />
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
```

`groupCards` runs on every render. For some hundred cards this takes far less than a millisecond, so there is no need for `useMemo`. Note also what is missing: there is no effect in this file and no state that repeats another.

The board is short, because the rules are elsewhere. Read it as a list of connections: state in, elements out, events back as actions. The status line stays in the page, and only its text changes, so that screen readers announce it.

### Testing the whole

One test goes through the main path as a user would.

```jsx
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { Board } from "./Board.jsx";

beforeEach(() => localStorage.clear());

test("adds, moves, deletes and restores a card", async () => {
  const user = userEvent.setup();
  const { unmount } = render(<Board />);

  await user.type(screen.getByLabelText("Company"), "Tea Works");
  await user.type(screen.getByLabelText("Role"), "Frontend{Enter}");
  await user.click(screen.getByRole("button", { name: /forward/ }));
  const applied = screen.getByRole("region", { name: "applied (1)" });
  expect(within(applied).getByText("Tea Works")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: /^Delete/ }));
  expect(screen.getByRole("status")).toHaveTextContent("Tea Works was deleted");
  await user.click(screen.getByRole("button", { name: "Undo" }));

  unmount();
  render(<Board />); // like a reload
  expect(screen.getByRole("region", { name: "applied (1)" })).toBeVisible();
});
```

A `section` with a label has the role `region`, so the test finds a column by its heading. Removing and rendering again imitates a reload and proves that the storage works.

### Finishing

1. Put an error boundary around `Board`, with a button that clears the storage.
2. Go through the app with the keyboard alone. After a deletion the focus is lost with the button. Move it to the undo button.
3. Look at 1,000 cards in the Profiler. If typing in the search is late, use `useDeferredValue` for the search text and `memo` for `Card`, or the React Compiler.
4. Build, open the result with `npm run preview`, and deploy the folder `dist`.

### Exercise

The user wants the search to survive a reload and to be part of a link. Which code changes?

### Solution

```jsx
const [params, setParams] = useSearchParams();
const search = params.get("q") ?? "";
const setSearch = (text) =>
  setParams(text ? { q: text } : {}, { replace: true });
```

Only the line with `useState` is replaced. The rest of `Board` uses `search` and `setSearch` as before. This works so easily because the search has one owner and everything else is calculated from it. The app now needs a router around it.

### Key points

- A custom hook joins the reducer and the storage, and components see only state and `dispatch`.
- Read stored state in the initializer, and save it in an effect.
- Small components report events, and the top one turns them into actions.
- One test of the main path plus many tests of the reducer give good safety for little work.

### Questions

Question: Why do you read localStorage in the initializer and not in an effect?
Answer: The initializer runs before the first render, so the stored cards are there at once. With an effect, the user would see an empty board first, and an effect that saves could write the empty state over the stored one. In an app with server rendering, the effect way is needed, with a flag that saving waits for loading.

Question: How would you add a server to this app?
Answer: The cards become server state. I would load them with a query library or a server component, turn each action into a mutation with an optimistic update, and invalidate the list afterwards. Rules such as the allowed stages must be checked on the server as well.

Question: How do you decide what to test in this project?
Answer: The rules are in a pure reducer, so I test its cases there, including the edges such as moving beyond the last column. For the interface I test the main path as a user and the reload. I do not test internal state or styles.

Question: Two browser tabs show the board, and one overwrites the changes of the other. What can you do?
Answer: The storage event fires in other tabs when localStorage changes. Listen to it in an effect and dispatch an action that loads the new cards, or read the storage through useSyncExternalStore. With a server, versions or timestamps on each card help to detect conflicts.
