---
title: Project: a shared pantry that works offline
level: advanced
---

## Project step 1: model, storage and a queue of changes
You will build an app for a household. Everyone sees what is in the kitchen, adds products and marks what is used up. It must work in a shop without a signal, and changes of two people must not destroy each other. This is a realistic task, and offline sync is a favorite topic in interviews.

### Write the rules first

1. The screen reads only from the local database. It never waits for the network.
2. Each change is saved locally at once and put into a **queue**.
3. When there is a network, the queue is sent in order, and then new data is loaded.
4. A change that is sent twice must have the same effect as once.
5. If two people change the same product, nobody's work is lost without a rule that says so.

```text
app/            _layout, (tabs)/index, item/[id], add, sign-in
src/
  model/        types and pure functions
  db/           SQLite: tables and queries
  sync/         queue, sender, loader
  ui/           Row, PrimaryButton, AppText, theme
```

Files outside `app/` are not routes. The folder `model/` has no React and no Expo in it, so it is easy to test.

### Changes as data

Think about "two people change the amount". Asha has 5 eggs on her screen and uses 2. Ben uses 1 at the same time. If both phones send "the amount is now ...", the last one wins: 3 or 4. Correct is 2. So the phones must not send the result but the **change**: minus 2, minus 1.

```typescript
export type Item = { id: string; name: string; amount: number };

export type Change =
  | { id: string; type: 'add'; item: Item }
  | { id: string; type: 'use'; itemId: string; count: number }
  | { id: string; type: 'rename'; itemId: string; name: string }
  | { id: string; type: 'remove'; itemId: string };

export function apply(items: Item[], change: Change): Item[] {
  switch (change.type) {
    case 'add':
      return items.some((i) => i.id === change.item.id)
        ? items
        : [...items, change.item];
    case 'use':
      return items.map((i) =>
        i.id === change.itemId
          ? { ...i, amount: Math.max(0, i.amount - change.count) }
          : i,
      );
    case 'rename':
      return items.map((i) =>
        i.id === change.itemId ? { ...i, name: change.name } : i,
      );
    case 'remove':
      return items.filter((i) => i.id !== change.itemId);
  }
}

const start: Item[] = [{ id: 'e', name: 'Eggs', amount: 5 }];
const asha: Change = { id: 'c1', type: 'use', itemId: 'e', count: 2 };
const ben: Change = { id: 'c2', type: 'use', itemId: 'e', count: 1 };
console.log([asha, ben].reduce(apply, start)[0].amount);
console.log([ben, asha].reduce(apply, start)[0].amount);
```

Output:
```text
2
2
```

The order of the two changes does not matter for the result. For names, the last change wins, which is fine, because half of one name and half of another make no sense. `apply` is a pure function: it returns a new array and leaves the old one alone. The union type makes TypeScript complain if a new kind of change is not handled.

### What the screen shows

The app keeps two things: the last state that the **server** confirmed, and the queue of **own** changes that are not confirmed yet. What the user sees is the first with the second applied to it.

```typescript
type Item = { id: string; amount: number };
type Use = { id: string; itemId: string; count: number };

export function visible(confirmed: Item[], queue: Use[]): Item[] {
  return queue.reduce(
    (items, use) => items.map((i) =>
      i.id === use.itemId ? { ...i, amount: i.amount - use.count } : i,
    ),
    confirmed,
  );
}

const queue: Use[] = [{ id: 'c1', itemId: 'e', count: 2 }];
console.log(visible([{ id: 'e', amount: 5 }], queue)[0].amount);
console.log(visible([{ id: 'e', amount: 4 }], queue)[0].amount);
console.log(visible([{ id: 'e', amount: 2 }], [])[0].amount);
```

Output:
```text
3
2
2
```

Read it as a story. Asha uses 2 of 5 eggs without a network: 3 are shown. Then a load brings 4, because Ben has used one: 2 are shown. Her change is confirmed, the server says 2 and the queue is empty: still 2. The number never jumps back, and that is the sign of a good sync.

### Tables

```sql
CREATE TABLE items (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL
);

CREATE TABLE changes (
  position INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  body TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
```

`items` holds the confirmed state. `changes` is the queue: `position` keeps the order, and `body` is the change as JSON. All ids are made on the phone with `Crypto.randomUUID()` from `expo-crypto`, so a product can be created and used before the server has ever heard of it.

```typescript
export async function enqueue(change: Change) {
  await db.runAsync(
    'INSERT INTO changes (id, body) VALUES (?, ?)',
    change.id, JSON.stringify(change),
  );
  notifyChanged();
}

export async function readVisible(): Promise<Item[]> {
  const items = await db.getAllAsync<Item>('SELECT * FROM items');
  const rows = await db.getAllAsync<{ body: string }>(
    'SELECT body FROM changes ORDER BY position',
  );
  return rows.map((r) => JSON.parse(r.body) as Change).reduce(apply, items);
}
```

`notifyChanged` tells the screens that something is new. The next step connects it with the query library.

### Exercise

The app loads a new state from the server while the change `c1` has already been processed there, but its confirmation was lost. What does the screen show, and which rule repairs it?

### Solution

The server state already contains the minus 2, and the queue still holds it. The screen subtracts it twice and shows too few eggs. When the phone sends `c1` again, the server knows the id, does nothing and confirms, so the queue gets empty and the number is right again. To avoid even the short mistake, the server sends the ids of the changes from this phone that it has already processed together with the state, and the app removes them from the queue in the same transaction.

### Key points

- The local database is the source for the screen, and changes wait in a queue.
- Send what happened, not the final value, so changes of two people can both count.
- The visible state is the confirmed state with the own queue applied.
- Ids made on the phone allow creating offline and sending twice.

### Questions

Question: Two people lower the same number offline. How do you avoid losing one change?
Answer: Each phone sends the difference and not the new total. The server applies both differences. If the phones sent totals, the later one would overwrite the earlier one.

Question: Why keep the confirmed state and the queue apart?
Answer: New data from the server can then replace the confirmed state without destroying changes that are not sent yet. The screen shows both together, and after a confirmation, only the queue gets shorter.

Question: What makes sending a change twice harmless?
Answer: Each change has a unique id from the phone. The server stores the ids that it has processed and answers a repeated one with success, without applying it again.

## Project step 2: sync, screens and release
The model is ready and tested. Now the app must send the queue, load the state and show both. At the end, you prepare the first release.

### The sync function

```typescript
let running: Promise<void> | null = null;
const canPass = new Set([401, 408, 429]);

export function sync(): Promise<void> {
  running ??= run().finally(() => { running = null; });
  return running;
}

async function run(): Promise<void> {
  for (;;) {
    const next = await firstChange();
    if (!next) break;
    const { status, ok } = await authFetch('/changes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: next.body,
    });
    const refused = status >= 400 && status < 500 && !canPass.has(status);
    if (ok) await deleteChange(next.position);
    else if (refused) await moveToProblems(next);
    else throw new ApiError(status, 'sync failed');
  }
  const response = await authFetch('/items');
  if (!response.ok) throw new ApiError(response.status, 'load failed');
  await replaceItems(await response.json());
  notifyChanged();
}
```

Three decisions are worth explaining in an interview.

1. **Only one sync at a time.** The variable `running` shares the promise, as you saw with the token. Two syncs would send the same change twice and mix up the order.
2. **An error in the network stops the loop.** The change stays first in the queue and is tried at the next sync. The order is kept: "add" must arrive before "use".
3. **A refused change must not block the queue forever.** If the server answers 422, the same change will fail again. It is moved to a table of problems, and the user sees a note. The statuses in `canPass` are exceptions: not signed in, timeout and too many requests can go away, so the code treats them like a network error.

`replaceItems` deletes and writes all rows in one transaction, so a reader never sees an empty table.

### When does it run?

- after each own change, if there is a network
- when the app comes to the front (`AppState`)
- when the network returns (`NetInfo`)
- when the user pulls the list
- as a bonus, in a background task

All of them call the same `sync()`. Because it shares a running promise, they cannot disturb each other. After an error, wait with growing pauses, as in the lesson on requests.

### Connect the screens

```tsx
export function useItems() {
  return useQuery({ queryKey: ['visible-items'], queryFn: readVisible });
}

export function notifyChanged() {
  queryClient.invalidateQueries({ queryKey: ['visible-items'] });
}

export function useChange() {
  return useCallback(async (change: Change) => {
    await enqueue(change);
    sync().catch(() => undefined);
  }, []);
}
```

The query library reads from SQLite here, not from the server. A query function may be any asynchronous function. Set `networkMode: 'always'` for this query, because otherwise the library waits for a connection that a local read does not need. `useChange` waits for the local save only. The sync runs behind it, and its error is not shown as a failure of the change. A small line on the screen tells the state: "3 changes are waiting".

```tsx
export default function PantryScreen() {
  const { data: items = [], isPending } = useItems();
  const change = useChange();
  const [pulling, setPulling] = useState(false);

  const use = useCallback(
    (itemId: string) =>
      change({ id: randomUUID(), type: 'use', itemId, count: 1 }),
    [change],
  );

  async function pull() {
    setPulling(true);
    try { await sync(); }
    catch { showNote('No connection. Your changes are safe.'); }
    finally { setPulling(false); }
  }

  if (isPending) return <ListPlaceholder />;
  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ItemRow item={item} onUse={use} />}
      ListEmptyComponent={<EmptyPantry />}
      refreshing={pulling}
      onRefresh={pull}
    />
  );
}
```

`ItemRow` is in `memo` and has a button "Use one" with a label for screen readers. A swipe can be added as a second way.

### Test the difficult part

The sync is where bugs hide, so give it a fake server and test stories.

```typescript
type Change = { id: string; count: number };

function createServer(amount: number) {
  const seen = new Set<string>();
  return {
    amount: () => amount,
    receive(change: Change) {
      if (seen.has(change.id)) return 'known';
      seen.add(change.id);
      amount -= change.count;
      return 'done';
    },
  };
}

const server = createServer(5);
const change = { id: 'c1', count: 2 };
console.log(server.receive(change), server.amount());
console.log(server.receive(change), server.amount());
console.log(server.receive({ id: 'c2', count: 1 }), server.amount());
```

Output:
```text
done 3
known 3
done 2
```

Stories to test: the answer gets lost and the change is sent again; the network fails after the second of three changes; the server refuses one; two calls of `sync` at the same time; the app is ended between sending and deleting. Then add component tests for the list and one Maestro flow: airplane mode on, use one egg, airplane mode off, check the number.

### Before you give it to others

1. Release build on a cheap Android phone and on an iPhone, with large text and with a screen reader.
2. A check for the lowest supported version, and the app version in each request.
3. Crash reporting with source maps, without names of products in the reports.
4. On sign-out, delete both tables. Warn if changes are still waiting.
5. A README with the picture of the data flow, the rules of the sync and the reasons.

### Exercise

A user signs out while three changes are waiting, and another person signs in on the same phone. What can go wrong, and what do you do?

### Solution

The three changes would be sent with the session of the second person and land in the wrong household, and that person could see products of the first. So before signing out, try a sync. If it fails, ask: "3 changes were not sent. Sign out anyway?" Then delete both tables, the token and the query cache in one function. For safety, store the user id with each change and send only those that belong to the present session. A running sync must be finished or cancelled first.

### Key points

- One shared sync sends the queue in order and then loads the state.
- Network errors keep the change in the queue, and refused changes are put aside.
- Local saving decides about success for the user, and sending happens later.
- Test the sync with stories about lost answers and broken connections.
- Clear all data of a user at sign-out.

### Questions

Question: Why does the queue stop at the first network error?
Answer: The changes depend on each other: a product must be added before it is used. If later changes were sent first, the server could refuse them. The next sync continues at the same place.

Question: What do you do with a change that the server refuses?
Answer: Sending it again gives the same answer, so it would block all later ones. I move it out of the queue, keep it for a message to the user and continue. Answers such as 401 or 429 are different, because they can work later.

Question: How do you test an offline sync?
Answer: With a fake server that can lose answers and refuse changes, and with stories: send twice, stop in the middle, two syncs at once. At the end, the state on the phone and on the server must be equal. One flow on a real device covers airplane mode.

Question: Why does the hook not wait for the server after a change?
Answer: For the user, the change is done when it is safely stored on the phone. Waiting would make the app slow and useless without a network. The sync delivers it later, and a small line shows what is still waiting.
