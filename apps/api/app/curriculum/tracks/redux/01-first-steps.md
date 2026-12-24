---
title: Store, slices and components
level: basic
---

## What Redux is for, and a store from scratch
In a React application, state lives in components. That works well until many distant parts need the same data. The list of orders in a kitchen is shown on a board, counted in the header, filtered in a side panel and changed by a dialog. If the state sits at the top, you pass it through ten components that do not need it. And when a value is wrong, any of twenty places could have changed it.

**Redux** answers with three rules:

1. Shared state lives in **one object** outside of the components, in the **store**.
2. Nobody changes it directly. You **dispatch** an **action**, a plain object that says what happened.
3. A **reducer**, a function without side effects, computes the next state from the present one and the action.

Data flows in one direction: the interface dispatches an action, the reducer makes a new state, the store tells the interface, and the interface shows it.

### The whole idea in a few lines

You need no library to understand it. This is a working store:

```javascript
function createStore(reducer) {
  let state = reducer(undefined, { type: "init" });
  const listeners = new Set();
  return {
    getState: () => state,
    dispatch(action) {
      state = reducer(state, action);
      listeners.forEach((listener) => listener());
      return action;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function counter(state = { open: 0, served: 0 }, action) {
  switch (action.type) {
    case "orders/placed":
      return { ...state, open: state.open + 1 };
    case "orders/served":
      return { open: state.open - 1, served: state.served + 1 };
    default:
      return state;
  }
}

const store = createStore(counter);
const stop = store.subscribe(() => console.log(store.getState()));
store.dispatch({ type: "orders/placed" });
store.dispatch({ type: "orders/placed" });
store.dispatch({ type: "orders/served" });
stop();
store.dispatch({ type: "orders/placed" });
console.log("last", store.getState().open);
```

Output:
```text
{ open: 1, served: 0 }
{ open: 2, served: 0 }
{ open: 1, served: 1 }
last 2
```

Read it line by line. The store calls the reducer once at the start with `undefined`, so the default value of the parameter becomes the first state. `dispatch` replaces the state with the result of the reducer and then calls all listeners. `subscribe` returns a function that ends the subscription, which is why the last change prints nothing by itself.

The reducer returns `state` unchanged for actions that it does not know. That is important, because every reducer sees every action.

### What you gain

- **One path for changes.** Every change is an action with a name. You can log them, and you see who caused what.
- **Predictable results.** The same state and the same action always give the same next state. Tests need no interface and no server.
- **Tools.** The browser extension Redux DevTools shows each action, the difference that it made, and lets you go back in time.

### What it costs

You write more than with `useState`. You think in actions. New people on the team must learn it. So Redux pays off when several of these are true: much state is shared by distant parts, changes follow complex rules, many people work on the code, or you must understand later how a state came about.

| Kind of state | Good place |
|---|---|
| open menu, text in one input | `useState` in the component |
| theme, language, current user | context |
| filter, page number, selected tab | the address, so that links work |
| copies of server data | a cache for server data, for example RTK Query |
| shared state with rules, changed from many places | a store such as Redux |

Many applications need less global state than people think. First ask whether the data belongs to the server or to the address.

### The names

**Redux** is the small core library. **Redux Toolkit**, short RTK, is the official set of tools around it, and it is how Redux is written today. **React Redux** connects the store with components. **RTK Query** is the part of Redux Toolkit for server data. In older projects you will find Redux without the toolkit, with long `switch` statements and files full of constants. You should be able to read it. New code uses the toolkit.

### Exercise

Extend the reducer with an action `orders/cancelled` that lowers `open` but never below zero. What must the reducer return if `open` is already 0?

### Solution

```javascript
function counter(state = { open: 0, served: 0 }, action) {
  if (action.type === "orders/cancelled") {
    return state.open === 0 ? state : { ...state, open: state.open - 1 };
  }
  return state;
}

const empty = { open: 0, served: 3 };
console.log(counter(empty, { type: "orders/cancelled" }) === empty);
console.log(counter({ open: 2, served: 3 }, { type: "orders/cancelled" }));
```

Output:
```text
true
{ open: 1, served: 3 }
```

If nothing changes, return the same object. Listeners compare references, so the same object means "nothing to do".

### Key points

- State in one store, changes by actions, new state by reducers.
- A store needs only `getState`, `dispatch` and `subscribe`.
- Unknown actions return the state unchanged.
- Use Redux for shared state with rules, not for every value.

### Questions

Question: What are the three principles of Redux?
Answer: One store holds the shared state as a single source of truth. The state is read-only and changes only through actions. Changes are made by pure reducers that compute the next state.

Question: When would you not use Redux?
Answer: When the state is local, belongs in the address, or is only a copy of server data. A small app with little shared state is simpler with component state, context and a query library.

Question: Why does a reducer return the old state for an unknown action?
Answer: Every reducer receives every action, also those meant for others. Returning the same reference says that nothing changed, so subscribers need not update.

Question: What is the difference between Redux and Redux Toolkit?
Answer: Redux is the core with the store and the rules. Redux Toolkit is the official way to write it, with slices, good defaults, Immer, async helpers and RTK Query. The concepts are the same.

## Actions, reducers and updates without mutation
A reducer looks simple, but it has strict rules. Breaking them gives bugs that are hard to find: a component that does not update, or a history that makes no sense. This lesson explains the rules and the reason for each.

### Actions describe events

```javascript
const action = {
  type: "tickets/dishAdded",
  payload: { ticketId: "t7", dish: "Soup" },
};
```

`type` is a text, by custom `area/event`. The data stands in `payload`. Name what **happened** and not what should be set. `tickets/dishAdded` is better than `tickets/setDishes`. One event can matter to several reducers, the log reads like a story, and the logic stays in the reducer and not in the component.

An **action creator** is a function that builds an action, so that you do not write the text in many places: `dishAdded({ ticketId, dish })`.

### Reducers are pure

A **pure function** depends only on its arguments and changes nothing outside. So a reducer has no requests, no `Date.now()`, no `Math.random()`, no `localStorage`, and no change to its arguments. Where do an id and the time come from? From the place that creates the action. They travel in the payload.

Why so strict? If you replay the same actions, you must get the same state. The developer tools do exactly this when you jump in time. Tests profit in the same way.

### Never change the old state

Redux and React compare by **reference**: is it the same object as before? If you change an object in place, the reference stays, and the change is invisible.

```javascript
const before = {
  tickets: {
    t7: { dishes: ["Soup"], done: false },
    t8: { dishes: [], done: false },
  },
  filter: "all",
};

function addDish(state, id, dish) {
  return {
    ...state,
    tickets: {
      ...state.tickets,
      [id]: {
        ...state.tickets[id],
        dishes: [...state.tickets[id].dishes, dish],
      },
    },
  };
}

const after = addDish(before, "t7", "Bread");
console.log(after.tickets.t7.dishes, before.tickets.t7.dishes);
console.log(after === before, after.tickets.t7 === before.tickets.t7);
console.log(after.tickets.t8 === before.tickets.t8);
```

Output:
```text
[ 'Soup', 'Bread' ] [ 'Soup' ]
false false
true
```

Everything on the path from the root to the change is new. Everything beside it is shared. This is called **structural sharing**. So a component that shows ticket `t8` sees the same object and does not need to render.

| Task | Changes the original | Makes a new one |
|---|---|---|
| add to a list | `list.push(x)` | `[...list, x]` |
| remove | `list.splice(i, 1)` | `list.filter((x) => x.id !== id)` |
| replace | `list[i] = x` | `list.map((y) => (y.id === x.id ? x : y))` |
| sort | `list.sort()` | `[...list].sort()` or `list.toSorted()` |
| set a field | `o.a = 1` | `{ ...o, a: 1 }` |
| delete a field | `delete o.a` | `const { a, ...rest } = o` |

Spread copies only one level. `{ ...state }` still shares `state.tickets`, and changing something in there changes the old state too. This is the most common mistake in handwritten reducers. The next lesson shows how Redux Toolkit removes this work. You must understand it nevertheless, because the results are the same.

### Combining reducers

A big reducer is split by area. Each part gets only its own piece of the state:

```javascript
function combineReducers(reducers) {
  return (state = {}, action) => {
    let changed = false;
    const next = {};
    for (const [key, reducer] of Object.entries(reducers)) {
      next[key] = reducer(state[key], action);
      changed ||= next[key] !== state[key];
    }
    return changed ? next : state;
  };
}

const filter = (state = "all", action) =>
  action.type === "filter/changed" ? action.payload : state;
const log = (state = [], action) =>
  action.type === "filter/changed" ? [...state, action.payload] : state;

const root = combineReducers({ filter, log });
const first = root(undefined, { type: "init" });
const second = root(first, { type: "filter/changed", payload: "open" });
console.log(first, second);
console.log(root(second, { type: "other" }) === second);
```

Output:
```text
{ filter: 'all', log: [] } { filter: 'open', log: [ 'open' ] }
true
```

One action was handled by two reducers. That is normal and useful: `session/ended` can empty five areas at once.

### What belongs in the state

Keep it small, and store only plain data: objects, lists, texts, numbers, booleans, `null`. No functions, promises, class instances, `Date` or `Map`. The tools must be able to show and store the state. Write times as ISO text or as a number.

Do not store what can be computed. The number of open tickets follows from the tickets. A second copy must be updated in every reducer, and one day somebody forgets it.

### Exercise

Find the three mistakes:

```javascript
function reducer(state = { items: [], updated: null }, action) {
  if (action.type === "added") {
    state.items.push(action.payload);
    state.updated = Date.now();
    return { ...state };
  }
}
```

### Solution

`push` changes the list of the old state, and the copy at the end shares the same list, so a component that reads `items` sees no new reference. `Date.now()` makes the reducer impure, so put the time into the payload. And for other actions the function returns `undefined`, which destroys the state. It needs `return state` at the end.

### Key points

- Actions name events, and reducers decide what follows from them.
- A reducer is pure: no time, no random values, no requests, no mutation.
- Copy every level from the root to the change, and share the rest.
- Store little and only plain data. Compute the rest.

### Questions

Question: Why must a reducer not change the state directly?
Answer: Redux and React compare references. After a mutation the reference is the same, so components do not update. The old state is also lost, which breaks the time travel in the tools and comparisons with earlier states.

Question: Where do you create an id or a timestamp for a new item?
Answer: Outside of the reducer, in the action creator or a prepare function, and pass it in the payload. The reducer stays pure, so the same action always gives the same state.

Question: Is { ...state } enough to avoid mutation?
Answer: Only for the first level. Nested objects are still shared. Each level on the way to the change must be copied, or you use Immer.

Question: Can one action change several parts of the state?
Answer: Yes. Every reducer sees every action, so several can react to the same event. That is better than dispatching three actions in a row, which would also show states in between.

## Redux Toolkit: configureStore and createSlice
Handwritten Redux needs a constant, an action creator and a case for each event, and long copies with spread. **Redux Toolkit** keeps the rules and removes the writing.

### A slice

```bash
npm install @reduxjs/toolkit react-redux
```

A **slice** is one area of the state with its first value, its reducers and its actions:

```typescript
import { createSlice, nanoid, type PayloadAction } from '@reduxjs/toolkit';

export interface Ticket {
  id: string;
  table: number;
  dishes: string[];
  state: 'new' | 'cooking' | 'ready';
}

const initialState: { tickets: Ticket[] } = { tickets: [] };

const ticketsSlice = createSlice({
  name: 'tickets',
  initialState,
  reducers: {
    dishAdded(state, action: PayloadAction<{ id: string; dish: string }>) {
      const ticket = state.tickets.find((t) => t.id === action.payload.id);
      ticket?.dishes.push(action.payload.dish);
    },
    ticketRemoved(state, action: PayloadAction<string>) {
      state.tickets = state.tickets.filter((t) => t.id !== action.payload);
    },
    ticketOpened: {
      prepare: (table: number) => ({ payload: { id: nanoid(), table } }),
      reducer(state, action: PayloadAction<{ id: string; table: number }>) {
        state.tickets.push({ ...action.payload, dishes: [], state: 'new' });
      },
    },
  },
});

export const { dishAdded, ticketRemoved, ticketOpened } = ticketsSlice.actions;
export default ticketsSlice.reducer;
```

From the name of the slice and the name of the reducer, the toolkit makes the type `tickets/dishAdded` and an action creator `dishAdded(payload)`.

`ticketOpened` has two parts. `prepare` runs when the action is created and may use random values, such as an id from `nanoid`. The reducer stays pure.

### Why push is allowed here

The last lesson said: never change the state. Here stands `push`. The toolkit runs your reducer through the library **Immer**. You do not get the real state but a **draft**, a stand-in that records what you do. At the end, Immer builds a new state with exactly these changes and shares everything else. The old state is untouched.

Rules for drafts:

- Either change the draft **or** return a new value. Not both.
- `state = { tickets: [] }` does nothing, since it only gives a new value to the local variable. Write `return { tickets: [] }` or change a field.
- An arrow function without braces returns its value: `(state) => state.count++` changes and returns, and Immer throws. Use braces.
- It works only inside of the toolkit's reducers. `push` on state in a component is still a mutation.
- `console.log(state)` shows a strange object. Use `current(state)` from the toolkit to see the values.

### The store

```typescript
import { configureStore } from '@reduxjs/toolkit';
import ticketsReducer from './features/tickets/ticketsSlice';
import settingsReducer from './features/settings/settingsSlice';

export const store = configureStore({
  reducer: {
    tickets: ticketsReducer,
    settings: settingsReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
```

The keys of `reducer` become the keys of the state: `state.tickets.tickets`. `configureStore` also does this for you:

- It connects the Redux DevTools.
- It adds the **thunk** middleware for async work, a topic of the next chapter.
- In development, it checks after each action whether somebody has changed the state directly or stored something that is not plain data. These checks cost time with a very large state. They do not run in production.

The two types are derived from the store. You never write them by hand.

### Reacting to other actions

`reducers` creates new actions. `extraReducers` reacts to actions that come from elsewhere:

```typescript
import { createSlice } from '@reduxjs/toolkit';
import { signedOut } from '../session/sessionSlice';

const ticketsSlice = createSlice({
  name: 'tickets',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(signedOut, () => initialState);
  },
});
```

`builder` also has `addMatcher`, for all actions that fulfill a condition, and `addDefaultCase`. The builder gives the right types for each case.

### Old Redux code

You will meet this in older projects:

```javascript
const DISH_ADDED = "DISH_ADDED";
const dishAdded = (id, dish) => ({ type: DISH_ADDED, id, dish });

function tickets(state = [], action) {
  switch (action.type) {
    case DISH_ADDED:
      return state.map((t) =>
        t.id === action.id ? { ...t, dishes: [...t.dishes, action.dish] } : t
      );
    default:
      return state;
  }
}
```

It works, and it can live in the same store as new slices. Replace one reducer at a time.

### Exercise

Add a reducer `ticketAdvanced` that moves a ticket from `new` to `cooking` and from `cooking` to `ready`. A ticket that is ready stays as it is.

### Solution

```typescript
const NEXT = { new: 'cooking', cooking: 'ready', ready: 'ready' } as const;

ticketAdvanced(state, action: PayloadAction<string>) {
  const ticket = state.tickets.find((t) => t.id === action.payload);
  if (ticket) ticket.state = NEXT[ticket.state];
},
```

`find` returns a draft of the ticket, so assigning to its field is recorded. The component only says which ticket was touched. Which state follows is decided by the reducer.

### Key points

- `createSlice` makes the reducer, the action types and the action creators.
- Immer lets you write changes to a draft and builds a new state from them.
- Change the draft or return a new value, never both.
- `configureStore` brings the tools, thunks and checks for mutation.

### Questions

Question: Redux state must not be changed. Why is state.items.push allowed in createSlice?
Answer: The state there is an Immer draft. Immer records the changes and creates a new state from them, with unchanged parts shared. The original stays as it was.

Question: Why does state = initialState inside a slice reducer have no effect?
Answer: It only assigns to the local parameter. Immer sees neither a change of the draft nor a returned value. Return initialState.

Question: What does configureStore do beyond createStore?
Answer: It combines the slice reducers, adds the thunk middleware, connects the DevTools, and in development checks for mutations and for values that cannot be serialized.

Question: What is the difference between reducers and extraReducers?
Answer: reducers define new actions together with their handling. extraReducers handle actions that were created elsewhere, for example by another slice or an async thunk.

## Using the store in React components
The store knows nothing about React. **React Redux** joins the two with one component and two hooks.

### Provider, useSelector, useDispatch

```tsx
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { store } from './store';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <Provider store={store}>
    <App />
  </Provider>,
);
```

`Provider` stands at the top and makes the store available to all components below. For TypeScript, make versions of the hooks that know your types, once:

```typescript
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from './store';

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
```

And use them:

```tsx
export function TicketCard({ id }: { id: string }) {
  const ticket = useAppSelector((state) =>
    state.tickets.tickets.find((t) => t.id === id),
  );
  const dispatch = useAppDispatch();
  if (!ticket) return null;

  return (
    <article>
      <h3>Table {ticket.table}</h3>
      <ul>{ticket.dishes.map((dish, i) => <li key={i}>{dish}</li>)}</ul>
      <button onClick={() => dispatch(ticketAdvanced(id))}>Next step</button>
    </article>
  );
}
```

`useSelector` takes a **selector**, a function that picks a value from the state. The component is now subscribed: after every action, the selector runs again, and if its result is another one than before, the component renders. `useDispatch` returns the function that sends actions.

### When a component renders

The comparison is `===`. This has two consequences.

Select small values. `useAppSelector((s) => s.tickets)` renders the component at each change of any ticket. `useAppSelector((s) => s.tickets.tickets.length)` renders it only when the number changes.

Do not create something new in a selector:

```tsx
const { table, dishes } = useAppSelector((s) => ({
  table: s.ui.table,
  dishes: s.ui.dishes,
}));
```

The object is new at each call, so the component renders after **every** action in the whole application. In development, React Redux warns about it in the console. Call the hook twice instead, once for each value. The next chapter shows memoized selectors for lists that must be computed.

### Dispatch and then read

`dispatch` changes the store at once, but the variables in your function keep their value:

```tsx
function handleClick() {
  dispatch(dishAdded({ id, dish: 'Bread' }));
  console.log(ticket.dishes.length);
}
```

This prints the old number. `ticket` belongs to the render that is over. The new value comes with the next render. If logic needs the state after a change, put it into a thunk, where `getState()` gives the present state.

### What the component should not do

A component says what the user did. It does not compute the next state. Compare:

```tsx
// The rule sits in the component and must be repeated elsewhere
const state = ticket.state === 'new' ? 'cooking' : 'ready';
dispatch(ticketStateSet({ id, state }));

// The rule sits in the reducer
dispatch(ticketAdvanced(id));
```

The second one also behaves correctly if two clicks come quickly after each other, because the reducer always sees the present state.

### Forms and local state

Do not dispatch on each key press unless other parts need the text while it is typed. Keep the draft in `useState` or in a form library, and dispatch once when the user saves. The same holds for open menus, hover effects and animations. A good question: would it matter to anyone else, and should it survive when the component disappears?

### Context or Redux?

Both avoid passing props through many levels. But context is only a way to hand a value down. Every reader renders when the value changes, and it has no actions, no tools and no middleware. It suits values that change rarely, such as language or theme. React Redux itself uses a context to pass the **store**, which never changes, and subscribes each component to its own piece.

You may also see `connect(mapState, mapDispatch)(Component)` in older code. It does the same for class components and wraps the component. The hooks are simpler for new code.

### Exercise

The header shows the number of tickets that are ready. Write the component. When does it render?

### Solution

```tsx
export function ReadyCount() {
  const count = useAppSelector(
    (state) => state.tickets.tickets.filter((t) => t.state === 'ready').length,
  );
  return <span>{count} ready</span>;
}
```

The list made by `filter` is new each time, but the selector returns a number. Numbers are compared by value, so the component renders only when the count changes. The filtering itself runs after each action, which is cheap for a few hundred tickets.

### Key points

- `Provider` gives the store, `useSelector` reads and subscribes, `useDispatch` sends.
- A component renders when the selected value is not `===` the last one.
- Never return a new object or list from a selector without memoization.
- Components report events, and reducers hold the rules.
- Drafts of forms and open menus stay in local state.

### Questions

Question: How does useSelector decide whether a component renders?
Answer: After each dispatched action it runs the selector and compares the result with the previous one by reference. If they differ, the component renders. A second argument can supply another comparison, such as shallowEqual.

Question: You dispatch an action and read the selected value in the next line, and it is old. Why?
Answer: The variable was captured in the present render. The store has the new state, but the component sees it only after its next render. In a thunk, getState returns the new state at once.

Question: Is React context a replacement for Redux?
Answer: Only for values that change rarely. Context passes a value down, and every consumer renders at each change. It has no selectors, action log or middleware. Redux manages state and lets components subscribe to parts.

Question: Should the text of an input be in Redux?
Answer: Usually not. Keep it local and dispatch the final value on save. It belongs in the store only when other parts of the application need it while the user is typing.
