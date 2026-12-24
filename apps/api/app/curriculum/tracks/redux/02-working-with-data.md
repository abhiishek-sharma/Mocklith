---
title: Working with data
level: intermediate
---

## Selectors and memoization
The state is small, and the screen needs more: a sorted list, a total, tickets joined with table names. This is **derived data**. You compute it in selectors, and you must know when they run and what they return.

### Selectors as an interface

A **selector** is any function that takes the state and returns something. Put it next to the slice, and let components import it:

```typescript
const ticketsSlice = createSlice({
  name: 'tickets',
  initialState,
  reducers: { /* ... */ },
  selectors: {
    selectTickets: (tickets) => tickets.tickets,
    selectFilter: (tickets) => tickets.filter,
  },
});

export const { selectTickets, selectFilter } = ticketsSlice.selectors;
```

The functions in `selectors` get only their slice. The exported versions take the whole state. If the shape of the state changes, you change the selectors, and no component notices.

### The problem with new references

`useSelector` runs the selector after each action and compares by reference. `filter`, `map`, `sort` on a copy, and `{ ... }` give a new reference each time, even if the content is equal. The component then renders after each action. And a slow calculation runs each time as well.

**Memoization** solves both: remember the last inputs and the last result, and if the inputs are the same, return the same result.

```javascript
function createSelector(inputs, combine) {
  let lastArgs = null;
  let lastResult;
  return (state) => {
    const args = inputs.map((input) => input(state));
    const same = lastArgs && args.every((arg, i) => arg === lastArgs[i]);
    if (!same) {
      lastResult = combine(...args);
      lastArgs = args;
    }
    return lastResult;
  };
}

let runs = 0;
const selectOpen = createSelector([(s) => s.tickets], (tickets) => {
  runs += 1;
  return tickets.filter((t) => t.open);
});

const one = { tickets: [{ id: 1, open: true }, { id: 2 }], clock: 1 };
const two = { ...one, clock: 2 };
const three = { ...two, tickets: [...two.tickets, { id: 3, open: true }] };
console.log(selectOpen(one) === selectOpen(two), runs);
console.log(selectOpen(three).length, runs);
```

Output:
```text
true 1
2 2
```

The clock changed, but the tickets are the same list, so the old result comes back without work. Only the third state has another list.

### createSelector

Redux Toolkit exports the function of the library Reselect:

```typescript
import { createSelector } from '@reduxjs/toolkit';

export const selectVisibleTickets = createSelector(
  [selectTickets, selectFilter],
  (tickets, filter) =>
    tickets
      .filter((t) => filter === 'all' || t.state === filter)
      .toSorted((a, b) => a.table - b.table),
);
```

The first argument is a list of **input selectors**. They run each time and must be cheap: only read, never create. The last function is the **result function**. It runs only when an input has changed.

The two typical mistakes:

- An input selector that creates something: `(state) => state.tickets.filter(...)`. Its result is always new, so the memory never helps.
- A result function that only passes its input on: `[(s) => s.items], (items) => items`. It does nothing. Then you need no `createSelector`.

In development, Reselect warns about both.

### Selectors with arguments

```typescript
export const selectTicketsOfTable = createSelector(
  [selectTickets, (_state: RootState, table: number) => table],
  (tickets, table) => tickets.filter((t) => t.table === table),
);

const mine = useAppSelector((state) => selectTicketsOfTable(state, table));
```

Every input selector gets all arguments. Since version 5 of Reselect, which Redux Toolkit 2 uses, results are remembered for each combination of arguments. In older versions, the memory held only **one** result. If two components used the selector with different tables, they threw out each other's result, and each had to make its own copy of the selector with a factory and `useMemo`.

### When not to memoize

A selector that reads a value, or returns a number or text, needs nothing. `state.tickets.tickets.find(...)` returns an existing object. It needs no memory either, although it searches the list each time. Memoization costs memory and makes code harder to follow. Use it when a selector returns a new object or list, or when a measured calculation is slow.

### Do not store results

It is tempting to keep `visibleTickets` in the state and update it in each reducer. Then two places must agree at all times. Keep the tickets and the filter. The rest follows.

### Exercise

Why does this component render after each action, and how do you correct it?

```tsx
const names = useAppSelector((s) => s.tables.list.map((t) => t.name));
```

### Solution

`map` creates a new list each time, so the comparison by reference always fails. Either move the calculation to a memoized selector, `createSelector([(s: RootState) => s.tables.list], (list) => list.map((t) => t.name))`, or select `s.tables.list` and call `map` in the component. The second is simpler here, since the list itself changes rarely.

### Key points

- Selectors hide the shape of the state and compute derived data.
- A selector that returns a new object or list must be memoized.
- Input selectors only read, and the result function computes.
- Never store in the state what follows from it.

### Questions

Question: A component renders after every action, although its data is the same. What is wrong?
Answer: Its selector probably returns a new array or object each time, and useSelector compares by reference. Select existing values, or use createSelector so that equal inputs give the same reference.

Question: How does createSelector work?
Answer: It runs the input selectors and compares their results with those of the last run. If all are the same references, it returns the stored result. Otherwise it runs the result function and stores the new one.

Question: Why must an input selector not call filter?
Answer: filter returns a new array every time. The inputs then always look changed, so the result function runs at each call and memoization has no effect.

Question: Why is derived data not kept in the store?
Answer: Two copies of one truth can disagree. Every reducer that changes the source would have to update the copy. A selector always gives the right value, and memoization keeps it cheap.

## Async work with thunks
A reducer must not wait or ask a server. But applications do little else. Where does this code go? Into a **thunk**: a function that you dispatch instead of an object.

### The idea

```javascript
function createStore(reducer) {
  let state = reducer(undefined, { type: "init" });
  const store = {
    getState: () => state,
    dispatch(action) {
      if (typeof action === "function") {
        return action(store.dispatch, store.getState);
      }
      console.log(action.type);
      state = reducer(state, action);
      return action;
    },
  };
  return store;
}

const reducer = (state = { list: [], loading: false }, action) => {
  if (action.type === "menu/started") return { ...state, loading: true };
  if (action.type === "menu/loaded") {
    return { list: action.payload, loading: false };
  }
  return state;
};

const fetchMenu = async () => ["Soup", "Bread"];

const loadMenu = () => async (dispatch, getState) => {
  if (getState().loading) return;
  dispatch({ type: "menu/started" });
  dispatch({ type: "menu/loaded", payload: await fetchMenu() });
};

const store = createStore(reducer);
await Promise.all([store.dispatch(loadMenu()), store.dispatch(loadMenu())]);
console.log(store.getState());
```

Output:
```text
menu/started
menu/loaded
{ list: [ 'Soup', 'Bread' ], loading: false }
```

If the thing that you dispatch is a function, the store calls it and passes `dispatch` and `getState`. The function may wait, read the state, and send normal actions when it knows something. The reducer stays pure.

The second call of `loadMenu` did nothing, because the state already said `loading`. `configureStore` contains this extension from the start.

### createAsyncThunk

Each request has a beginning and a good or bad end. `createAsyncThunk` sends the three actions for you:

```typescript
export const loadTickets = createAsyncThunk(
  'tickets/load',
  async (kitchenId: string, { signal }) => {
    const response = await fetch(`/api/kitchens/${kitchenId}/tickets`, { signal });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    return (await response.json()) as Ticket[];
  },
);

const ticketsSlice = createSlice({
  name: 'tickets',
  initialState: {
    list: [] as Ticket[],
    status: 'idle' as 'idle' | 'loading' | 'ready' | 'failed',
    error: null as string | null,
    requestId: '',
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadTickets.pending, (state, action) => {
        state.status = 'loading';
        state.requestId = action.meta.requestId;
      })
      .addCase(loadTickets.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = 'ready';
        state.list = action.payload;
      })
      .addCase(loadTickets.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = 'failed';
        state.error = action.error.message ?? 'Unknown error';
      });
  },
});
```

`fetch` does not throw for 404 or 500, so check `response.ok` yourself.

`status` is one field with four values. With the booleans `isLoading`, `isError` and `isReady`, combinations are possible that make no sense.

### The race between two requests

The user chooses kitchen A and then quickly B. If the answer for A arrives last, the screen shows A under the title B. The comparison of `requestId` prevents this: only the newest request may write. You can also cancel the old one. `dispatch(loadTickets('a'))` returns a promise with a method `abort()`, which signals `signal`. In an effect, return a function that calls it.

### Errors for the caller

The promise returned by `dispatch(thunk)` does **not** reject if the request fails. It resolves with the rejected action. If the component needs the outcome, for example to close a dialog, unpack it:

```tsx
async function handleSave() {
  try {
    await dispatch(saveTicket(ticket)).unwrap();
    onClose();
  } catch (error) {
    setMessage('Saving failed. Please try again.');
  }
}
```

Without `unwrap`, the dialog would close after a failure too. If the server sends useful details, such as errors for each field, pass them on with `return rejectWithValue(body)`. They then stand in `action.payload` and not in `action.error`.

### Conditions and own logic

`createAsyncThunk` accepts an option `condition: (arg, { getState }) => boolean`. If it returns `false`, nothing happens, not even `pending`. That avoids loading twice.

Thunks are also the place for logic that needs state and several actions, without any request:

```typescript
export const closeTable =
  (table: number): AppThunk =>
  (dispatch, getState) => {
    const open = selectTicketsOfTable(getState(), table);
    if (open.some((t) => t.state !== 'ready')) return false;
    dispatch(tableClosed({ table, at: new Date().toISOString() }));
    return true;
  };
```

`AppThunk<R>` is a type that you define once with `ThunkAction<R, RootState, unknown, Action>`.

> If a thunk only loads data and stores it, ask whether you need it at all. RTK Query does loading, caching and refreshing for you. A later lesson shows it.

### Exercise

`await dispatch(deleteTicket(id)); navigate('/tickets');` goes to the list even when the server answers 403. Why, and what is the correction?

### Solution

The promise of a thunk always resolves, with a fulfilled or a rejected action. Write `await dispatch(deleteTicket(id)).unwrap()` inside `try`, navigate after it, and show a message in `catch`. This assumes that the thunk throws for `!response.ok`, or 403 would count as success there already.

### Key points

- A thunk is a dispatched function that gets `dispatch` and `getState`.
- `createAsyncThunk` sends pending, fulfilled and rejected.
- Use one status field, and accept only the answer of the newest request.
- `unwrap()` turns a rejected action into an exception for the caller.

### Questions

Question: Why can you not call an API in a reducer?
Answer: A reducer must be pure and give the next state at once. A request takes time, can fail and gives different results. It belongs in a thunk or a query library, which dispatches actions with the outcome.

Question: A dialog closes even when saving failed. The code awaits the dispatched thunk. What is missing?
Answer: The promise resolves also for a rejected thunk. Call unwrap, which returns the payload or throws the error, and close the dialog only after it.

Question: How do you prevent that an older answer overwrites a newer one?
Answer: Store the request id at pending and compare it at fulfilled and rejected. Only the newest request may write. In addition, abort the old request.

Question: Why one status field and not several booleans?
Answer: Booleans can contradict each other, for example loading and failed at once. One field has exactly one value, and the interface can handle every case.

## Normalized state and entity adapters
The server sends nested data: tickets with dishes, dishes with the cook who prepares them. If you store it like this, the same cook is in the state twenty times. When the cook's name changes, you must find all twenty.

### One place for each thing

**Normalized state** treats the store like a small database. Each kind of thing has a table, each thing stands there once under its id, and others refer to it by the id.

```javascript
const fromServer = [
  { id: "t1", table: 4, cook: { id: "c1", name: "Ana" } },
  { id: "t2", table: 9, cook: { id: "c1", name: "Ana" } },
  { id: "t3", table: 2, cook: { id: "c2", name: "Ben" } },
];

const tickets = { ids: [], entities: {} };
const cooks = { ids: [], entities: {} };
for (const { cook, ...ticket } of fromServer) {
  tickets.ids.push(ticket.id);
  tickets.entities[ticket.id] = { ...ticket, cookId: cook.id };
  if (!cooks.entities[cook.id]) cooks.ids.push(cook.id);
  cooks.entities[cook.id] = cook;
}

cooks.entities.c1 = { ...cooks.entities.c1, name: "Anna" };
const { cookId } = tickets.entities.t2;
console.log(cooks.entities[cookId].name);
console.log(tickets.ids, cooks.ids);
```

Output:
```text
Anna
[ 't1', 't2', 't3' ] [ 'c1', 'c2' ]
```

One change, and every ticket shows the new name. `entities` is an object with the id as key, so finding one is a direct access and not a search. `ids` keeps the order, because the order of keys in an object is not made for that. Keys that look like whole numbers, for example, always come first in ascending order.

### createEntityAdapter

Redux Toolkit has this shape ready:

```typescript
import { createEntityAdapter, createSlice } from '@reduxjs/toolkit';

const ticketsAdapter = createEntityAdapter<Ticket>({
  sortComparer: (a, b) => a.table - b.table,
});

const ticketsSlice = createSlice({
  name: 'tickets',
  initialState: ticketsAdapter.getInitialState({ status: 'idle' }),
  reducers: {
    ticketsReceived: ticketsAdapter.setAll,
    ticketUpdated: ticketsAdapter.updateOne,
    ticketRemoved: ticketsAdapter.removeOne,
    allServed(state, action: PayloadAction<number>) {
      for (const ticket of Object.values(state.entities)) {
        if (ticket.table === action.payload) ticket.state = 'ready';
      }
    },
  },
});

export const {
  selectAll: selectAllTickets,
  selectById: selectTicketById,
  selectIds: selectTicketIds,
} = ticketsAdapter.getSelectors((state: RootState) => state.tickets);
```

`getInitialState` returns `{ ids: [], entities: {} }` plus your own fields. If the id has another name, pass `selectId: (t) => t.ticketNo`.

| Method | What it does |
|---|---|
| `addOne`, `addMany` | insert, ignores ids that exist |
| `setOne`, `setMany` | insert or replace completely |
| `setAll` | replace the whole table |
| `upsertOne`, `upsertMany` | insert or merge the fields |
| `updateOne` | merge `{ id, changes }` if the id exists |
| `removeOne`, `removeAll` | delete |

The difference between `set` and `upsert` matters. With `upsert`, a field that the server no longer sends stays in the state.

### Fast lists

Normalized state allows a good pattern. The list selects only the ids, and each row selects its own item:

```tsx
export function TicketList() {
  const ids = useAppSelector(selectTicketIds);
  return ids.map((id) => <TicketRow key={id} id={id} />);
}

const TicketRow = memo(function TicketRow({ id }: { id: string }) {
  const ticket = useAppSelector((state) => selectTicketById(state, id));
  return <li>Table {ticket.table}: {ticket.state}</li>;
});
```

If one ticket changes, only its row renders. The list of ids is the same reference, as long as no ticket is added, removed or moved by the sorting. With a nested list as a prop, the whole list would render for each change.

### Relations

Store a relation on the side where you read it. A ticket has a `cookId`. If you need the tickets of a cook, a memoized selector filters them. For many-to-many relations, use a list of ids on one side or a small table of pairs. When you delete a cook, decide what happens to the tickets: react to `cookRemoved` in the slice of the tickets with `extraReducers`.

### When not to do it

Normalizing costs code. It pays off for data that is **shared** by several views and **edited** in the client: a board, a chat, an editor. If you only show what the server sends, use a cache for server data, and keep the answers as they are. Nested data that belongs to one owner alone, such as the lines of an address, can stay nested.

### Exercise

Messages arrive in pages from the server and also live over a connection, so the same message can come twice. It may have been edited in between. Which method of the adapter do you use, and why not `addOne`?

### Solution

`upsertMany` for pages and `upsertOne` for live messages. A message that exists is updated, a new one is added, and nothing appears twice. `addOne` ignores an id that exists, so an edited text would never arrive. If answers can arrive in the wrong order, compare a version or a time in your own reducer before you overwrite.

### Key points

- Each item stands once under its id, and others refer to the id.
- `createEntityAdapter` gives the shape, the methods and the selectors.
- `upsert` merges, `set` replaces, `add` ignores what exists.
- A list selects ids, and each row selects its item.

### Questions

Question: What problem does normalized state solve?
Answer: The same item is stored only once, so an update changes one place and no old copies remain. Finding an item by id is a direct access, and components can subscribe to single items.

Question: When is normalizing not worth it?
Answer: For server data that is only displayed, or nested data with a single owner. A query cache or the original shape is simpler there.

Question: What is the difference between setOne, upsertOne and updateOne?
Answer: setOne inserts or replaces the whole item. upsertOne inserts or merges the given fields. updateOne merges changes only if the item exists and does nothing otherwise.

Question: How do you keep a list of 1,000 rows fast when one item changes?
Answer: Let the list select only the ids and each memoized row select its own item. Only the row with the changed item then renders.

## Server data with RTK Query
Most "global state" is a copy of something on the server. With your own slices, you write the same things for each address: status, error, caching, refreshing, two components that load the same. **RTK Query** is the part of Redux Toolkit that does this. You describe the addresses, and you get hooks.

### Describe the API

```typescript
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl: '/api' }),
  tagTypes: ['Ticket'],
  endpoints: (build) => ({
    getTickets: build.query<Ticket[], { state?: string }>({
      query: (params) => ({ url: 'tickets', params }),
      providesTags: (result = []) => [
        { type: 'Ticket', id: 'LIST' },
        ...result.map(({ id }) => ({ type: 'Ticket' as const, id })),
      ],
    }),
    updateTicket: build.mutation<Ticket, Pick<Ticket, 'id'> & Partial<Ticket>>({
      query: ({ id, ...body }) => ({ url: `tickets/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'Ticket', id }],
    }),
    addTicket: build.mutation<Ticket, { table: number }>({
      query: (body) => ({ url: 'tickets', method: 'POST', body }),
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }],
    }),
  }),
});

export const {
  useGetTicketsQuery, useUpdateTicketMutation, useAddTicketMutation,
} = api;
```

A **query** reads and is cached. A **mutation** changes something on the server. The two type arguments are the result and the argument. Connect the API with the store:

```typescript
export const store = configureStore({
  reducer: { [api.reducerPath]: api.reducer, ui: uiReducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(api.middleware),
});
```

The middleware manages lifetimes and refreshing. If you forget it, the library reports an error in the console, and caching does not work properly. Use **one** `createApi` for each server. Tags work only within one API. For large applications, add endpoints from other files with `api.injectEndpoints`.

### Use it

```tsx
export function Board() {
  const { data: tickets, isLoading, isError, isFetching, refetch } =
    useGetTicketsQuery({ state: 'new' });
  const [updateTicket, { isLoading: isSaving }] = useUpdateTicketMutation();

  if (isLoading) return <p>Loading...</p>;
  if (isError || !tickets) return <button onClick={refetch}>Try again</button>;

  return (
    <ul aria-busy={isFetching}>
      {tickets.map((t) => (
        <li key={t.id}>
          Table {t.table}
          <button
            disabled={isSaving}
            onClick={() => updateTicket({ id: t.id, state: 'cooking' })}
          >
            Start
          </button>
        </li>
      ))}
    </ul>
  );
}
```

`isLoading` is true only for the first load, when there is no data yet. `isFetching` is true for every running request. If you show a spinner for `isFetching`, the list disappears at each refresh. When the argument changes, `data` keeps the last result until the new one arrives, and `currentData` is `undefined` in this time.

### How the cache works

Each combination of endpoint and argument has one **cache entry**. The key is made from the argument, so `{ state: 'new' }` in two components means one request and one entry. RTK Query counts the components that use an entry. When the last one is gone, the entry stays for 60 seconds, and then it is removed. Change this with `keepUnusedDataFor`.

If a component appears and the entry exists, it gets the stored data at once and **no** new request is sent. If the data must be fresh, use `refetchOnMountOrArgChange: true` or a number of seconds.

### Tags

After a change, the list is out of date. **Tags** are the connection. A query **provides** tags, and a mutation **invalidates** tags. All active queries with one of these tags then load again.

- `LIST` stands for "which tickets exist". Adding a ticket invalidates it.
- `{ type: 'Ticket', id }` stands for one ticket. A change of ticket 7 reloads all queries that contain ticket 7.

If the screen stays old after saving, a tag is missing or does not fit. An entry that nobody uses at that moment is removed and not reloaded.

### Skipping and preparing

`useGetTicketQuery(id, { skip: !id })` waits until there is an id. `transformResponse` changes the answer before it is stored, for example by taking the list out of an envelope. `useLazyGetTicketsQuery` gives a function for a search button.

### Do not copy

A common mistake is an effect that copies `data` into a slice. The copy does not follow when the cache is refreshed. Read the hook in every component that needs the data. It costs no additional request. If you want a derived value, compute it with `selectFromResult`:

```tsx
const { ready } = useGetTicketsQuery({}, {
  selectFromResult: ({ data }) => ({
    ready: data?.filter((t) => t.state === 'ready').length ?? 0,
  }),
});
```

The component then renders only when the number changes.

### Exercise

`addTicket` invalidates `['Ticket']` without an id. The colleague says that this is simpler. What happens, and when is it right?

### Solution

A tag without an id fits **all** tags of this type. So every active query with any ticket loads again, also the detail pages. This is correct and simple, and for a small application it is a good start. With many active queries, it causes needless requests. Then use `LIST` and ids.

### Key points

- Queries are cached by endpoint and argument, and components share one entry.
- `isLoading` is the first load, `isFetching` is every load.
- Mutations invalidate tags, and active queries with these tags load again.
- Read the hook where you need the data, and never copy it into a slice.

### Questions

Question: After adding a ticket the list does not change until a reload. What is probably missing?
Answer: The mutation does not invalidate a tag that the list query provides, or the API middleware is not in the store. With matching tags the active list is loaded again.

Question: What is the difference between isLoading and isFetching?
Answer: isLoading is true for the first request, when there is no data to show. isFetching is true for each request, also a refresh in the background. A full-page spinner belongs to isLoading.

Question: Two components call the same query hook with the same argument. How many requests are sent?
Answer: One. Both subscribe to the same cache entry. It is removed some time after the last component stops using it, 60 seconds by default.

Question: Why should you not copy query results into a slice?
Answer: The cache is refreshed after changes, and the copy is not. You would have two versions and would have to write the update logic again. Use the hook or a selector on the cache.

## Testing Redux logic and components
Redux was made with tests in mind. Reducers and selectors are functions without side effects. But not every kind of test is worth its time. A good rule: test behavior that a user or a developer can see, and not the steps in between.

### Reducers and selectors

Give a state and an action, and compare the result. No store and no mock is needed. With a test runner such as Vitest or Jest:

```typescript
import reducer, { ticketAdvanced } from './ticketsSlice';

const ticket = { id: 't1', table: 4, dishes: ['Soup'], state: 'new' as const };

test('a new ticket goes to cooking', () => {
  const state = reducer({ tickets: [ticket] }, ticketAdvanced('t1'));
  expect(state.tickets[0].state).toBe('cooking');
});

test('an unknown id changes nothing', () => {
  const before = { tickets: [ticket] };
  expect(reducer(before, ticketAdvanced('nope'))).toBe(before);
});

test('has a sensible first state', () => {
  expect(reducer(undefined, { type: 'unknown' })).toEqual({ tickets: [] });
});
```

`toBe` in the second test compares the reference. It proves that no needless new state is made.

Use the action creators in tests and not objects written by hand, so a wrong payload is found by the compiler. For a memoized selector, test the result, and once that two calls with the same state return the same reference.

A plain reducer shows how little is needed. This runs with Node.js alone:

```javascript
import assert from "node:assert/strict";

const NEXT = { new: "cooking", cooking: "ready", ready: "ready" };
const advance = (state, id) => ({
  ...state,
  [id]: { ...state[id], state: NEXT[state[id].state] },
});

for (const [from, to] of Object.entries(NEXT)) {
  const before = Object.freeze({ t1: Object.freeze({ state: from }) });
  assert.equal(advance(before, "t1").t1.state, to);
  assert.equal(before.t1.state, from);
}
console.log("3 cases ok");
```

Output:
```text
3 cases ok
```

`Object.freeze` makes a mutation fail at once, which is a cheap way to protect handwritten reducers.

### A store for each test

For thunks, listeners and components you need a real store. Export a function that makes one:

```typescript
const rootReducer = combineReducers({
  tickets: ticketsReducer,
  [api.reducerPath]: api.reducer,
});

export function setupStore(preloadedState?: Partial<RootState>) {
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault().concat(api.middleware),
    preloadedState,
  });
}
export type RootState = ReturnType<typeof rootReducer>;
export type AppStore = ReturnType<typeof setupStore>;
```

A single store that all tests share carries state from one test to the next. The tests then depend on their order.

### Components with the real store

```tsx
export function renderWithStore(ui: ReactElement, state?: Partial<RootState>) {
  const store = setupStore(state);
  const view = render(<Provider store={store}>{ui}</Provider>);
  return { store, user: userEvent.setup(), ...view };
}

test('a cook moves a ticket on', async () => {
  const { user } = renderWithStore(<Board />, { tickets: { tickets: [ticket] } });

  await user.click(screen.getByRole('button', { name: 'Next step' }));

  expect(screen.getByText('cooking')).toBeInTheDocument();
});
```

This test clicks like a user and looks at the screen. Component, action, reducer and selector are tested together. If you rename an action or move state from Redux to `useState`, the test still passes. A test with a mocked `useSelector` would break at each such change and find fewer real mistakes.

### Requests

Do not replace RTK Query or the thunk. Answer at the border, the network. The library **Mock Service Worker** catches `fetch` calls:

```tsx
const server = setupServer(
  http.get('/api/tickets', () => HttpResponse.json([ticket])),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

test('shows a retry button when loading fails', async () => {
  const failure = () => new HttpResponse(null, { status: 500 });
  server.use(http.get('/api/tickets', failure));
  renderWithStore(<Board />);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
});
```

`findBy...` waits until the element appears. In a test environment without a page address, relative addresses such as `/api` may fail, so set an absolute base address for tests.

A thunk alone is tested through the store: dispatch it, await it, and check the state, not the list of dispatched actions.

### What to test how

| Part | Test |
|---|---|
| reducers with rules | direct calls with many cases |
| simple setters | not alone, components cover them |
| memoized selectors with logic | direct calls |
| thunks, listeners | real store, faked network |
| components | real store, clicks, visible text |

### Exercise

A test does `expect(dispatch).toHaveBeenCalledWith({ type: 'tickets/ticketAdvanced', payload: 't1' })` with a mocked `useDispatch`. What does it prove, and what does it miss?

### Solution

It proves only that the click sends this object. It does not prove that a reducer handles it, that the state changes, or that the screen shows it. It breaks when the action gets another name, although nothing changed for the user. Render with a real store and check the visible text.

### Key points

- Reducers and selectors are tested with direct calls, without mocks.
- Make a new store for each test with `setupStore`.
- Test components with the real store and through what the user sees.
- Fake the network and not the Redux parts.

### Questions

Question: How do you test a connected component?
Answer: Render it in a Provider with a fresh real store and a prepared state, act like a user, and check what is visible. That covers component, actions, reducer and selectors together and survives refactoring.

Question: Why not mock useSelector and useDispatch?
Answer: The test then checks implementation details. It passes even if the reducer is broken and fails after harmless renames. The real store is fast enough to be used.

Question: How do you test code that loads data with RTK Query?
Answer: Use a real store with the API middleware and answer the requests at the network level, for example with Mock Service Worker. Test loading, success and failure through the interface.

Question: Tests pass alone but fail together. What is a likely reason in a Redux project?
Answer: They share one store, so state and cached queries from one test reach the next. Create a new store for each test.
