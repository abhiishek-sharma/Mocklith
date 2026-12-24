---
title: Data, storage and state
level: intermediate
---

## Load data from a server
The function `fetch` works in React Native as in a browser. What differs is the world around it: phones lose the connection in tunnels, users leave the app in the middle of a request, and an installed app can be a year older than your server.

### A request done properly

```typescript
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const BASE = 'https://api.example.com/v1';

export async function getJson<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!response.ok) {
    throw new ApiError(response.status, `GET ${path} failed`);
  }
  return (await response.json()) as T;
}
```

`fetch` rejects only if there is no answer at all. A 404 or 500 is a normal answer for it, so you must check `response.ok`. `as T` is only a claim. If the server sends something else, the app fails later in a strange place. For important data, check it with a schema library such as Zod right here.

### Load in a component

```tsx
type State<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'failed'; reason: 'offline' | 'server' };

export function useRecipes(query: string): State<Recipe[]> {
  const [state, setState] = useState<State<Recipe[]>>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    const path = `/recipes?q=${encodeURIComponent(query)}`;
    getJson<Recipe[]>(path, controller.signal)
      .then((data) => setState({ status: 'ready', data }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        const reason = error instanceof ApiError ? 'server' : 'offline';
        setState({ status: 'failed', reason });
      });
    return () => controller.abort();
  }, [query]);

  return state;
}
```

- One type holds the whole state, so "loading and failed at once" cannot happen.
- When `query` changes or the screen is removed, the cleanup cancels the request. An old answer can then not replace a newer one.
- The screen gets a reason and picks the words. "You are offline" helps more than "Error".

This is worth understanding, but you will not write it for each screen. A later lesson of this chapter shows **TanStack Query**, a library that does this and also keeps results.

### Time limits

`fetch` can wait very long on a bad connection. Give up after a while:

```typescript
export async function withTimeout<T>(
  ms: number,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await work(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}
```

`finally` clears the timer in both cases, also after an error.

### Try again, with pauses

Many failures last only a second. Wait longer after each attempt, and stop at some point.

```typescript
export function retryDelay(attempt: number, random = Math.random()): number {
  const base = Math.min(1000 * 2 ** attempt, 30_000);
  return Math.round(base / 2 + (base / 2) * random);
}

for (const attempt of [0, 1, 2, 6]) {
  console.log(attempt, retryDelay(attempt, 0), retryDelay(attempt, 1));
}
```

Output:
```text
0 500 1000
1 1000 2000
2 2000 4000
6 15000 30000
```

The random part keeps thousands of phones from asking at the same moment when the server comes back. Repeat only what is safe to repeat. A `GET` is safe. A `POST` that creates something may have worked although the answer was lost. Send an id that the phone made, so the server can recognize it.

Do not repeat after a 400 or 404. The same request gives the same answer.

### Is the phone online?

`@react-native-community/netinfo` tells you about the connection. Use it to show a hint and to send waiting work when the network returns. Do not use it to decide whether to try a request. A Wi-Fi without internet also counts as a connection.

### On the simulator

`localhost` means the device itself. The iOS Simulator shares the network of your Mac, so it works there. The Android emulator reaches your computer under `10.0.2.2`. A real phone needs the address of your computer in the same Wi-Fi. Both systems block plain `http` in release builds unless you allow it, so use HTTPS for everything outside your own desk.

There is no CORS in a React Native app. That rule belongs to browsers.

### Upload a file

```typescript
export async function uploadPhoto(uri: string, id: string): Promise<void> {
  const form = new FormData();
  form.append('id', id);
  form.append('photo', {
    uri,
    name: `${id}.jpg`,
    type: 'image/jpeg',
  } as unknown as Blob);

  const response = await fetch(`${BASE}/photos`, { method: 'POST', body: form });
  if (!response.ok) throw new ApiError(response.status, 'upload failed');
}
```

React Native accepts an object with `uri`, `name` and `type` as a file, which TypeScript does not know, so a cast is needed. Do not set the `Content-Type` header yourself. `fetch` adds it with the border text that separates the parts.

### Exercise

A list shows "Server error" when the user is in a tunnel. The code is `catch { setError('Server error') }`. Explain which cases reach this `catch` and write a function `messageFor(error: unknown): string`.

### Solution

```typescript
class ApiError extends Error {
  constructor(readonly status: number) { super(`status ${status}`); }
}

export function messageFor(error: unknown): string {
  if (!(error instanceof ApiError)) return 'You seem to be offline.';
  if (error.status === 401) return 'Please sign in again.';
  if (error.status >= 500) return 'The server has a problem. Try later.';
  return 'This did not work.';
}

console.log(messageFor(new TypeError('Network request failed')));
console.log(messageFor(new ApiError(503)));
```

Output:
```text
You seem to be offline.
The server has a problem. Try later.
```

Without an answer, `fetch` throws a `TypeError`. An answer with a bad status is thrown by our own code as `ApiError`. A third case is broken JSON, a `SyntaxError`. In a real app, treat it as a server problem and report it.

### Key points

- `fetch` rejects only without an answer, so check `response.ok`.
- Cancel requests in the cleanup of the effect.
- Repeat with growing, slightly random pauses, and only requests that are safe to repeat.
- On an Android emulator, your computer is `10.0.2.2`, not `localhost`.

### Questions

Question: fetch got a 500 answer, but your catch block did not run. Why?
Answer: For fetch, every answer from the server is a success. It rejects only when no answer arrives, for example without a network. Check response.ok and throw your own error.

Question: Why does a request to localhost fail on an Android phone?
Answer: On the phone, localhost is the phone itself. The emulator reaches the computer under 10.0.2.2, and a real phone needs the address of the computer in the local network.

Question: Why add a random part to the waiting time between attempts?
Answer: If a server fails, all phones notice at the same time. With equal pauses they would all come back at the same moment and overload it again. The random part spreads them.

Question: Does a React Native app have to deal with CORS?
Answer: No. CORS is a rule that browsers apply to pages. A native app sends requests without it. The server must check rights in any case.

## Store data on the phone
Data in state is gone when the app is closed. What should stay must go to the storage of the phone. There are four kinds, and choosing the wrong one leads to slow or unsafe apps.

### Which store for what

| Store | Good for | Not for |
|---|---|---|
| AsyncStorage | small settings, a saved draft | secrets, large lists |
| MMKV | the same, but fast and synchronous | secrets without encryption |
| SecureStore | tokens and small secrets | anything large |
| SQLite | lists, searches, relations, offline data | single settings |
| files (`expo-file-system`) | photos, documents | data that you search in |

All of them belong to your app. When the user deletes the app, the data is gone. One exception surprises many: on iOS, entries in the Keychain, which SecureStore uses, can still be there after the app is installed again.

### AsyncStorage

It stores texts by key. Everything else must be turned into JSON.

```typescript
import AsyncStorage from '@react-native-async-storage/async-storage';

type Settings = { sortBy: 'name' | 'date'; showEmpty: boolean };

const KEY = 'settings.v1';
const defaults: Settings = { sortBy: 'name', showEmpty: true };

export async function loadSettings(): Promise<Settings> {
  try {
    const text = await AsyncStorage.getItem(KEY);
    return text ? { ...defaults, ...JSON.parse(text) } : defaults;
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: Settings): Promise<void> {
  return AsyncStorage.setItem(KEY, JSON.stringify(settings));
}
```

Spreading the defaults first means that a setting added in a newer version has a value. The version in the key helps when the form changes completely. Reading is asynchronous, so the app starts without the settings. Keep the splash screen until they are read, or the user sees the wrong theme for a moment.

**MMKV** (`react-native-mmkv`) reads at once without `await` and is much faster. It is a good choice when you read many values at the start.

### SecureStore

```typescript
import * as SecureStore from 'expo-secure-store';

export const saveToken = (token: string) =>
  SecureStore.setItemAsync('refresh_token', token);
export const readToken = () => SecureStore.getItemAsync('refresh_token');
export const deleteToken = () => SecureStore.deleteItemAsync('refresh_token');
```

It encrypts with the **Keychain** on iOS and the **Keystore** on Android. Keep values small, about 2 KB at most. A token in AsyncStorage is plain text and can be read from a backup or on a rooted phone.

### SQLite

For lists that grow, use a real database. `expo-sqlite` gives you SQL.

```typescript
import { openDatabaseSync } from 'expo-sqlite';

const db = openDatabaseSync('pantry.db');

export async function prepareDatabase() {
  await db.execAsync('PRAGMA journal_mode = WAL');
  const row = await db.getFirstAsync<{ user_version: number }>(
    'PRAGMA user_version',
  );
  if ((row?.user_version ?? 0) < 1) {
    await db.execAsync(`
      CREATE TABLE items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        amount REAL NOT NULL,
        updated_at INTEGER NOT NULL
      );
      PRAGMA user_version = 1;
    `);
  }
}

export const findItems = (text: string) =>
  db.getAllAsync<ItemRow>(
    'SELECT * FROM items WHERE name LIKE ? ORDER BY name',
    `%${text}%`,
  );
```

- `user_version` is a number in the database file. It tells you which changes of the tables have already been made. For version 2, add a second `if` with `ALTER TABLE`. Never change the first block, because old phones have already run it.
- `?` is a parameter. Never build SQL from user text with a template, or a quote sign breaks the query and an attacker can change it.
- Several writes belong into `withTransactionAsync`, so that all happen or none, and so that a thousand inserts are fast.

Drizzle and other libraries add types on top of SQLite. WatermelonDB and similar ones also bring observing and sync.

### Files

Photos go into files, and the database keeps only the name. Save the file name and not the full path. On iOS, the folder of the app gets a new path after an update, so a stored full path is wrong afterwards. The **document** folder stays, and the **cache** folder may be emptied by the system at any time. A picture from the picker lies in the cache, so copy it to the document folder.

### Save while the user types

Writing on each letter is too much. Wait until the user pauses, and write at once when the app goes to the background.

```tsx
export function useSavedDraft(text: string, save: (text: string) => void) {
  const latest = useRef({ text, save });
  useEffect(() => {
    latest.current = { text, save };
    const timer = setTimeout(() => save(text), 500);
    return () => clearTimeout(timer);
  }, [text, save]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') latest.current.save(latest.current.text);
    });
    return () => sub.remove();
  }, []);
}
```

The ref holds the newest values, so the listener does not have to be registered again for each letter.

### Exercise

Name the store and the reason: (a) the chosen language, (b) 5,000 products with a search, (c) a refresh token, (d) the photo of a product, (e) an answer of the server that can be loaded again.

### Solution

(a) AsyncStorage or MMKV, because it is one small value. (b) SQLite, because it can search with an index without loading everything. (c) SecureStore, because it is a secret. (d) A file in the document folder, with its name in SQLite. (e) The cache folder or the store of the query library, because it may be lost at any time.

### Key points

- AsyncStorage is for small plain values, and it is not encrypted.
- Tokens go into SecureStore.
- Lists go into SQLite, with parameters, transactions and a version number for changes.
- Store file names, not full paths, and copy picked files out of the cache.

### Questions

Question: Why should a token not be stored in AsyncStorage?
Answer: It is saved as plain text. It can be read on a rooted phone, from some backups or by tools with access to the files. SecureStore encrypts it with the Keychain or the Keystore.

Question: How do you change the tables of a database in an app that is already installed?
Answer: Keep a version number in the file, for example with PRAGMA user_version. At the start, run each missing step in order and raise the number. Released steps never change, because phones have already run them.

Question: Photos are shown well, but after an app update on iOS they are missing. What happened?
Answer: The app saved the full path. The path of the app folder changes with an update. Save only the file name and join it with the present document folder when you read it.

Question: Why not keep 5,000 items as one JSON text in AsyncStorage?
Answer: Each change would read, parse and write everything, which is slow and uses memory, and there may be a size limit. If two writes overlap, one is lost. A database changes single rows and searches with an index.

## Shared state and server data
Some data is needed on many screens: the user, the settings, the shopping list. Before you pick a library, sort your data into two groups, because they need different tools.

- **Client state** belongs to the app: a filter, a theme, the content of a form. It is always correct, because only the app changes it.
- **Server state** is a copy of something that lives on a server. It can be old, it must be loaded, and others change it too.

Many large, tangled stores come from treating the second like the first.

### Server state with a query library

**TanStack Query** (also called React Query) keeps copies of server data under a key and knows how old they are.

```tsx
const client = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 2 } },
});

export function useItems() {
  return useQuery({
    queryKey: ['items'],
    queryFn: ({ signal }) => getJson<Item[]>('/items', signal),
  });
}

export function ItemsScreen() {
  const { data, isPending, isError, refetch, isRefetching } = useItems();
  if (isPending) return <ActivityIndicator />;
  if (isError && !data) return <ErrorBox onRetry={refetch} />;
  return <PantryList items={data} onRefresh={refetch} refreshing={isRefetching} />;
}
```

Wrap the app in `<QueryClientProvider client={client}>`. Ten components can call `useItems()`, and there is one request. For 60 seconds the data counts as fresh. After that, it is shown at once and loaded again in the background when a component appears or `refetch` is called.

In a browser, the library also loads again when the window gets the focus or the network returns. On a phone you must connect these signals once:

```typescript
export function connectQueryToPhone() {
  AppState.addEventListener('change', (state) => {
    focusManager.setFocused(state === 'active');
  });
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => setOnline(!!state.isConnected)),
  );
}
```

Without this, users who return after an hour see old data.

### Changes

```tsx
export function useAddItem() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (item: Item) => postJson('/items', item),
    onMutate: async (item) => {
      await client.cancelQueries({ queryKey: ['items'] });
      const before = client.getQueryData<Item[]>(['items']);
      client.setQueryData<Item[]>(['items'], (old = []) => [...old, item]);
      return { before };
    },
    onError: (_error, _item, context) =>
      client.setQueryData(['items'], context?.before),
    onSettled: () => client.invalidateQueries({ queryKey: ['items'] }),
  });
}
```

This is an **optimistic update**. The item appears before the server has answered. If the request fails, `onError` puts the old list back. `invalidateQueries` then loads the truth. Use it for small, likely successful changes, and not for payments.

### Client state

Start with `useState` and pass props. For values that many components read and that seldom change, use React context, as for the theme. For values that change often, context has a weakness: every component that reads it renders again at each change of any part. A small store solves this. **Zustand** is a common choice.

```typescript
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

type FilterStore = {
  text: string;
  onlyMissing: boolean;
  setText: (text: string) => void;
  toggleMissing: () => void;
};

export const useFilter = create<FilterStore>()(
  persist(
    (set) => ({
      text: '',
      onlyMissing: false,
      setText: (text) => set({ text }),
      toggleMissing: () => set((s) => ({ onlyMissing: !s.onlyMissing })),
    }),
    { name: 'filter', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
```

A component picks one value: `const text = useFilter((s) => s.text)`. It renders again only when this value changes. `persist` saves the store on the phone. **Redux Toolkit** does the same job with more structure: actions, reducers and a history of changes in the developer tools. Many large companies use it, so you should be able to read it.

### Choose

| Data | Tool |
|---|---|
| used by one component | `useState` |
| theme, language, signed-in user | context |
| shared and changing often | Zustand, Redux Toolkit |
| copy of server data | TanStack Query, or RTK Query with Redux |
| must work offline for days | SQLite as the source, with your own sync |

Do not copy query data into a store. Then you have two copies, and one is soon wrong. What can be calculated is not state either: calculate the filtered list from the items and the filter.

### Exercise

A screen loads the items with `useEffect` into a Zustand store. After adding an item on another screen and going back, the list is old. Explain and repair with a query library.

### Solution

The list screen stayed mounted, so its effect did not run again. The store holds a copy that nobody updated. With TanStack Query, both screens use the key `['items']`. The mutation calls `invalidateQueries({ queryKey: ['items'] })` after success. The query is still mounted, so the library loads it again, and the list is new when the user returns. The Zustand store keeps only the filter.

### Key points

- Separate client state from copies of server data.
- A query library shares requests, keeps results and loads old data again.
- On a phone, connect `focusManager` and `onlineManager` yourself.
- An optimistic update shows the change first and goes back if the request fails.
- A store with selectors avoids renders that context would cause.

### Questions

Question: What is the difference between client state and server state?
Answer: Client state belongs to the app and is always correct, such as a filter. Server state is a copy that can be old and must be loaded and refreshed. The second needs a cache with rules about age, not only a place to store it.

Question: What does staleTime mean?
Answer: It is the time for which a result counts as fresh. During it, the library does not load again by itself. Afterwards it still shows the old result at once and loads a new one in the background at the next occasion.

Question: How does an optimistic update work, and when is it wrong?
Answer: The cache is changed before the server answers, and the old value is kept to restore it after an error. It is wrong when a failure is likely or has serious results, such as a payment, because the user would believe something that did not happen.

Question: Why can context slow down an app?
Answer: Every component that reads a context renders again whenever its value changes, even if it uses only one part. For values that change often, use a store with selectors, or split the context into smaller ones.

## Sign-in, protected screens and links into the app
Most apps have a part that only signed-in users may see. You need a session that survives a restart, a clean switch between two sets of screens, and a way for links to reach the right place.

### Tokens

After sign-in, the server usually returns two tokens. The **access token** goes with each request and lives for some minutes. The **refresh token** gets a new access token and lives for weeks. Keep the access token in memory and the refresh token in SecureStore.

```typescript
let accessToken: string | null = null;
let refreshing: Promise<string> | null = null;

function freshToken(): Promise<string> {
  refreshing ??= requestNewToken().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function authFetch(
  path: string, init: RequestInit = {},
): Promise<Response> {
  const send = (token: string) =>
    fetch(`${BASE}${path}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token}` },
    });

  accessToken ??= await freshToken();
  const first = await send(accessToken);
  if (first.status !== 401) return first;

  accessToken = await freshToken();
  return send(accessToken);
}
```

The variable `refreshing` holds the running promise. If five requests get a 401 at the same moment, they all wait for the same refresh. Without it, each would use the refresh token, and many servers accept it only once, so the user would be signed out. After a second 401, the function gives up and returns the answer.

If the refresh itself is refused, delete the token and show the sign-in screen. If it fails because there is no network, keep the token. Signing people out in a tunnel is a common and annoying bug.

### The session as context

```tsx
type Session =
  | { status: 'loading' }
  | { status: 'out' }
  | { status: 'in'; userId: string };

const SessionContext = createContext<Session>({ status: 'loading' });
export const useSession = () => useContext(SessionContext);

export default function RootLayout() {
  const session = useStoredSession();
  if (session.status === 'loading') return null;
  const signedIn = session.status === 'in';

  return (
    <SessionContext value={session}>
      <Stack>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="item/[id]" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </SessionContext>
  );
}
```

There are three states, not two. Reading the token takes a moment. If you treat this moment as "signed out", signed-in users see the sign-in screen flash at each start. Keep the splash screen with `SplashScreen.preventAutoHideAsync()` until the state is known, then call `SplashScreen.hideAsync()`.

`Stack.Protected` removes the routes whose guard is false. After signing out, the user is moved to a screen that is still allowed. In plain React Navigation, you do the same by rendering different screens for each state. Do not navigate by hand after sign-in; change the session, and the screens follow.

Hiding screens is comfort, not security. The server must check every request.

### Sign in with another service

For "Sign in with ..." use the system browser through `expo-auth-session` or the SDK of the service, never a WebView in your app. In a WebView, the app could read the password, so services block it. The flow is OAuth with **PKCE**: the app makes a random secret, sends its hash with the first step and the secret itself with the last one. So a stolen code is useless to another app. Do not put a client secret into the app, because everything in it can be read.

On sign-out, delete the tokens, clear the query cache and the local tables of this user, and tell the server to end the refresh token. If you forget the cache, the next user sees data of the one before.

### Deep links

A link such as `https://example.com/item/42` should open the app at the right screen. With Expo Router, the path of the link is the path of the file, so there is little code to write.

| Kind | Example | Notes |
|---|---|---|
| own scheme | `pantry://item/42` | simple; any app can claim the same scheme |
| Universal Link (iOS), App Link (Android) | `https://example.com/item/42` | the domain confirms the app with a file on the site |

```json
{
  "expo": {
    "scheme": "pantry",
    "ios": { "associatedDomains": ["applinks:example.com"] },
    "android": {
      "intentFilters": [
        {
          "action": "VIEW",
          "autoVerify": true,
          "data": [{ "scheme": "https", "host": "example.com" }],
          "category": ["BROWSABLE", "DEFAULT"]
        }
      ]
    }
  }
}
```

The site needs the files `apple-app-site-association` and `assetlinks.json` in the folder `.well-known`. A change here needs a new native build. Test links with the app closed, in the background and open, because these are three paths in the code:

```bash
npx uri-scheme open "pantry://item/42" --ios
```

If a signed-out user opens a link, remember the target and go there after sign-in. Check ids from links as you would check any input.

### Exercise

Five requests start at once, and the access token has expired. Show with a small program that `freshToken` calls the server only once.

### Solution

```typescript
let calls = 0;
let refreshing: Promise<string> | null = null;

async function requestNewToken(): Promise<string> {
  calls += 1;
  await Promise.resolve();
  return `token-${calls}`;
}

function freshToken(): Promise<string> {
  refreshing ??= requestNewToken().finally(() => { refreshing = null; });
  return refreshing;
}

const tokens = await Promise.all([1, 2, 3, 4, 5].map(() => freshToken()));
console.log(new Set(tokens).size, calls);
console.log(await freshToken());
```

Output:
```text
1 1
token-2
```

All five got the same promise. After it was finished, `finally` cleared the variable, so a later call may ask again.

### Key points

- Keep the access token in memory and the refresh token in SecureStore.
- Share one running refresh between all requests.
- A session has three states: loading, out and in.
- Guards hide screens, but only the server protects data.
- Clear tokens, cache and local data when a user signs out.

### Questions

Question: Signed-in users see the sign-in screen for a moment at each start. Why?
Answer: The app treats "not read yet" as "signed out" while it reads the token from the storage. Add a loading state and keep the splash screen until the session is known.

Question: Users are signed out at random when the app opens. The server allows each refresh token once. What is the likely bug?
Answer: Several requests get a 401 together, and each starts its own refresh. The first one uses up the token and the others are refused. Share one running promise for the refresh.

Question: Why should OAuth not run in a WebView?
Answer: The app around a WebView can read what the user types, so many services refuse it. The system browser protects the password, and the user may already be signed in there. PKCE protects the way back.

Question: What is the difference between a custom scheme and a Universal Link?
Answer: A custom scheme such as pantry:// can be claimed by any app and does nothing if the app is not installed. A Universal Link or App Link is a normal https address. The domain confirms the app, and without the app the page opens in the browser.
