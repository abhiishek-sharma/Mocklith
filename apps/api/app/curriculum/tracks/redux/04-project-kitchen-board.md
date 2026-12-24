---
title: Project, a kitchen board
level: advanced
---

## Project part 1: what goes where, and a slice with undo
You build the board for the kitchen of a restaurant. Waiters enter orders on tablets, cooks move them on, and everybody sees the changes at once. The project uses all parts of the course, and the first decision is the most important one: what belongs where?

### The requirements

1. The board shows tickets in the columns new, cooking and ready.
2. A cook moves a ticket on with one click. The screen reacts at once.
3. Changes by others appear without a reload.
4. A waiter puts an order together: table, dishes, notes. They can undo and redo steps before sending.
5. The filter by station, such as grill or cold, survives a reload.

### Sorting the state

| Data | Owner | Place |
|---|---|---|
| tickets on the board | server | RTK Query cache |
| menu with dishes and prices | server | RTK Query cache, kept long |
| order that is being written | client, with rules and history | slice `draft` |
| filter by station | client, shared, to be saved | slice `ui`, listener for saving |
| open dialog, text in the search field | one component | `useState` |

Many people would put the tickets into a slice. Then you would write loading, errors, refreshing and removal yourself. The only real client state with rules is the draft. So this is where Redux shows its strength.

### The rules of the draft

A line has a dish, a number and a note. Adding a dish that is already there raises the number. A number of zero removes the line. The table must be chosen before sending.

### Undo as a wrapper

Undo is easy when states are never changed in place. Keep the earlier ones. The history does not need to know what an order is, so write it as a function that wraps any reducer:

```javascript
function withHistory(reducer, limit = 50) {
  const present = reducer(undefined, { type: "init" });
  const first = { past: [], present, future: [] };
  return (state = first, action) => {
    const { past, present, future } = state;
    if (action.type === "history/undo") {
      if (past.length === 0) return state;
      return {
        past: past.slice(0, -1),
        present: past.at(-1),
        future: [present, ...future],
      };
    }
    if (action.type === "history/redo") {
      if (future.length === 0) return state;
      const [next, ...rest] = future;
      return { past: [...past, present], present: next, future: rest };
    }
    const next = reducer(present, action);
    if (next === present) return state;
    return { past: [...past, present].slice(-limit), present: next, future: [] };
  };
}

function draft(state = { table: null, lines: {} }, action) {
  if (action.type === "draft/dishAdded") {
    const count = (state.lines[action.payload] ?? 0) + 1;
    return { ...state, lines: { ...state.lines, [action.payload]: count } };
  }
  return state;
}

const reducer = withHistory(draft);
const show = (s) => JSON.stringify(s.present.lines);
let state = reducer(undefined, { type: "init" });
for (const dish of ["soup", "soup", "bread"]) {
  state = reducer(state, { type: "draft/dishAdded", payload: dish });
}
console.log(show(state));
state = reducer(state, { type: "history/undo" });
state = reducer(state, { type: "history/undo" });
console.log(show(state), state.future.length);
state = reducer(state, { type: "history/redo" });
console.log(show(state));
state = reducer(state, { type: "draft/dishAdded", payload: "cake" });
console.log(show(state), state.future.length);
```

Output:
```text
{"soup":2,"bread":1}
{"soup":1} 2
{"soup":2}
{"soup":2,"cake":1} 0
```

A reducer that takes a reducer and returns a new one is a **higher-order reducer**. Three details matter:

- If the inner reducer returns the same object, nothing is added. Otherwise foreign actions would fill the history, since every reducer sees every action.
- A new step after an undo empties `future`. Two different futures cannot exist.
- `limit` keeps the memory small. The states share all unchanged parts, so fifty of them cost little.

### The slice with the toolkit

```typescript
interface Draft {
  table: number | null;
  lines: Record<string, { count: number; note: string }>;
}
const empty: Draft = { table: null, lines: {} };

export const draftSlice = createSlice({
  name: 'draft',
  initialState: empty,
  reducers: {
    tableChosen(state, action: PayloadAction<number>) {
      state.table = action.payload;
    },
    countChanged(state, action: PayloadAction<{ dish: string; by: number }>) {
      const { dish, by } = action.payload;
      const count = (state.lines[dish]?.count ?? 0) + by;
      if (count <= 0) delete state.lines[dish];
      else state.lines[dish] = { note: '', ...state.lines[dish], count };
    },
    noteWritten(state, action: PayloadAction<{ dish: string; note: string }>) {
      const line = state.lines[action.payload.dish];
      if (line) line.note = action.payload.note;
    },
    draftCleared: () => empty,
  },
});
```

`countChanged` handles plus and minus in one place. The rule "zero removes" cannot be forgotten in a component. In the store, use `draft: withHistory(draftSlice.reducer)`.

Selectors combine the draft with the menu:

```typescript
const selectLines = (state: RootState) => state.draft.present.lines;
const selectMenu = api.endpoints.getMenu.select();

export const selectTotal = createSelector(
  [selectLines, (state: RootState) => selectMenu(state).data],
  (lines, menu) =>
    Object.entries(lines).reduce((sum, [dish, { count }]) => {
      const price = menu?.find((m) => m.id === dish)?.cents ?? 0;
      return sum + price * count;
    }, 0),
);
```

`endpoints.getMenu.select()` gives a selector for the cache entry. The total is computed and not stored, in whole cents. The server computes it again, because a price from the browser proves nothing.

### Exercise

After sending the order, `draftCleared` is dispatched. The waiter presses undo, and the sent order is back. Is this wanted? How do you prevent it?

### Solution

It invites double orders. The history must be emptied together with the draft. Let `withHistory` react to an action such as `history/reset`, which returns `first`, and dispatch this one after sending. An alternative is a list of action types in the wrapper that clear the past. If "take back" after sending is wanted, it is another function: a request to the server that cancels the ticket.

### Key points

- Decide the owner of each piece of data before you write a slice.
- Server data goes into the query cache, and client state with rules into slices.
- Undo keeps old states and works for any reducer as a wrapper.
- Totals are computed with selectors and again on the server.

### Questions

Question: How do you implement undo in Redux?
Answer: Keep past, present and future. Each change pushes the old present to the past and clears the future. Undo moves the present to the future and takes the last past state. As states are immutable and share parts, keeping them is cheap.

Question: What is a higher-order reducer?
Answer: A function that takes a reducer and returns a new one with extra behavior, such as history or resetting on sign-out. The inner reducer stays unaware of it.

Question: Why are the tickets not in a slice of their own?
Answer: They belong to the server and change without this client. A query cache brings loading states, sharing, refreshing and removal. A slice would repeat all that by hand and could get out of step.

## Project part 2: live board, sending, tests and release
Now the board becomes alive. The state layer does most of the work, and the components stay small.

### The board

`getTickets` loads the open tickets, and `onCacheEntryAdded` opens the live connection, as in the lesson on RTK Query. `advanceTicket` changes the cache optimistically.

One danger appears: the live connection also reports your own change, and an older message can arrive after a newer one. Then a ticket jumps back for a moment. Give each ticket a **version** that the server raises at every change, and ignore older ones:

```javascript
function applyTicket(tickets, incoming) {
  const index = tickets.findIndex((t) => t.id === incoming.id);
  if (index === -1) return [...tickets, incoming];
  if (tickets[index].version >= incoming.version) return tickets;
  return tickets.with(index, incoming);
}

let board = [{ id: "t1", state: "new", version: 1 }];
const messages = [
  { id: "t1", state: "ready", version: 3 },
  { id: "t1", state: "cooking", version: 2 },
  { id: "t2", state: "new", version: 1 },
];
for (const message of messages) board = applyTicket(board, message);
console.log(board.map((t) => `${t.id} ${t.state}`));
```

Output:
```text
[ 't1 ready', 't2 new' ]
```

Message 2 came late and was ignored. After a lost connection, messages are missing. So when the connection opens again, load the list once completely, by invalidating the tag `LIST`.

The columns come from one memoized function. If each column filters by itself in a selector, each gets a new list at every action. Use `selectFromResult` with a memoized selector, or compute all three columns at once in the board component with `useMemo`.

### Sending an order

```typescript
export const sendDraft = createAsyncThunk<
  void, void, { state: RootState; rejectValue: string }
>('draft/send', async (_arg, { dispatch, getState, rejectWithValue }) => {
  const { table, lines } = getState().draft.present;
  if (table === null) return rejectWithValue('Choose a table first');
  try {
    await dispatch(
      api.endpoints.addTicket.initiate({
        table,
        requestKey: getState().ui.requestKey,
        lines: Object.entries(lines).map(([dish, line]) => ({ dish, ...line })),
      }),
    ).unwrap();
  } catch {
    return rejectWithValue('The order was not sent. Try again.');
  }
  dispatch(draftSent({ nextKey: nanoid() }));
});
```

`endpoints.addTicket.initiate(...)` starts a mutation outside of a component. The draft is cleared only after success. If the network fails, the waiter keeps everything that was typed.

`requestKey` is a random value for each draft. If the answer is lost and the waiter presses again, the server recognizes the key and does not cook twice. `draftSent` creates the next key and lets the history reset. Two slices react to one action.

Disable the button while the thunk is running. This is comfort, and the key is the protection.

### Saving the filter

A listener on the actions of `ui` waits 300 ms and writes `{ version, data }` into `localStorage`. At the start, `load()` checks the text and gives it to `setupStore` as `preloadedState`. Only the filter is saved. The request key and open dialogs are not.

### The components

```tsx
export function DraftBar() {
  const dispatch = useAppDispatch();
  const total = useAppSelector(selectTotal);
  const canUndo = useAppSelector((s) => s.draft.past.length > 0);
  const [message, setMessage] = useState('');
  const [isSending, setSending] = useState(false);

  async function handleSend() {
    setSending(true);
    setMessage('');
    try {
      await dispatch(sendDraft()).unwrap();
    } catch (error) {
      setMessage(String(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <footer>
      <button disabled={!canUndo} onClick={() => dispatch(undo())}>Undo</button>
      <output>{(total / 100).toFixed(2)}</output>
      <button disabled={isSending} onClick={handleSend}>Send</button>
      <p role="alert">{message}</p>
    </footer>
  );
}
```

With `rejectWithValue`, `unwrap` throws exactly this value, here the text for the waiter. The component contains no rule of the order.

### Tests

1. `withHistory`: undo, redo, a new step after undo, the limit, a foreign action that must not add a step.
2. `draftSlice`: the count goes to zero, a note for a missing line.
3. `applyTicket`: newer, older, unknown.
4. The screen with a real store and a faked network: put an order together, undo, send. Then the case of an error 500: the message appears, and the draft is still there.
5. An optimistic change that the server refuses: the ticket moves and comes back.

The last two are worth the most. They show what happens on a bad evening with a weak Wi-Fi signal.

### Release

- Measure with 300 tickets and ten changes per second. If the board stutters, collect live messages for 100 ms and apply them in one `updateCachedData`.
- Reset the draft, the `ui` slice and the query cache at sign-out, since tablets are shared.
- Tell the user when the live connection is broken. A board that is silently old is worse than none.
- Report errors with the last action types but without notes, because they may contain personal hints such as allergies.

### Exercise

Two cooks press "Next step" on the same ticket at the same moment. It goes from new to ready, although nobody cooked it. How do you prevent it?

### Solution

The request must not say "one step on" without saying from where. Send the target state together with the version that the cook saw: `{ state: 'cooking', version: 4 }`. The server changes the ticket only if the version is still 4. The second request gets 409. The client takes back its optimistic change, loads the ticket again, and shows that a colleague was faster.

### Key points

- Versions on the items make late messages harmless.
- Clear the draft only after success, and send a key against double orders.
- Load the full list after each reconnect.
- Test the failures: server error, refused change, broken connection.

### Questions

Question: Live messages can arrive late or twice. How does the client stay correct?
Answer: Each item carries a version from the server. The client accepts only a higher version than the one it has. After a reconnect it loads the complete list, because messages may be missing.

Question: How do you start an RTK Query mutation inside a thunk?
Answer: Dispatch api.endpoints.name.initiate with the argument. It returns a promise with unwrap, so the thunk can react to success or failure.

Question: Why is a disabled button not enough against double orders?
Answer: The answer can be lost after the server has stored the order, and the user then sends again on purpose. A unique key per draft lets the server recognize the repeat.

Question: Two users advance the same item at once and it skips a step. What do you change?
Answer: Send the version or the expected state with the request, and let the server refuse the change if it does not match. The client then undoes the optimistic update and reloads.
