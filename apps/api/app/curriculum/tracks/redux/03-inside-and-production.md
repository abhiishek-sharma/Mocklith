---
title: Inside Redux, advanced patterns and production
level: advanced
---

## Middleware and listeners
You want to write each action to a log. You want to save the settings a moment after the last change. You want to stop an action of a user without rights. All this must happen between `dispatch` and the reducer, or right after it. The place for it is **middleware**.

### How the chain is built

Middleware is a function in three steps: `store => next => action`. `next` passes the action on to the following middleware and at last to the reducer.

```javascript
const logger = (store) => (next) => (action) => {
  const before = store.getState();
  const result = next(action);
  console.log(action.type, before, "->", store.getState());
  return result;
};

const thunk = (store) => (next) => (action) =>
  typeof action === "function"
    ? action(store.dispatch, store.getState)
    : next(action);

function createStore(reducer, middlewares) {
  let state = reducer(undefined, { type: "init" });
  const store = {
    getState: () => state,
    dispatch: (action) => {
      state = reducer(state, action);
      return action;
    },
  };
  const reduce = store.dispatch;
  store.dispatch = middlewares
    .map((middleware) => middleware(store))
    .reduceRight((next, wrap) => wrap(next), reduce);
  return store;
}

const count = (n = 0, action) => (action.type === "added" ? n + action.by : n);
const store = createStore(count, [thunk, logger]);
store.dispatch({ type: "added", by: 2 });
store.dispatch((dispatch, getState) => {
  dispatch({ type: "added", by: getState() });
});
```

Output:
```text
added 0 -> 2
added 2 -> 4
```

The chain is built from the back. The logger's `next` is the reducer step, and the `next` of the thunk middleware is the logger. The function in the last call never reaches the logger, since the thunk middleware does not pass it on. What it dispatches starts again at the **first** middleware, because `store.dispatch` is the whole chain.

The three steps run at different times: `store` and `next` once at the start, `action` for each action.

### Adding your own

```typescript
import { isAction, type Middleware } from '@reduxjs/toolkit';

const crashInfo: Middleware = () => (next) => (action) => {
  if (isAction(action)) remember(action.type);
  return next(action);
};

configureStore({
  reducer: rootReducer,
  middleware: (getDefault) => getDefault().concat(crashInfo),
});
```

Always build on `getDefault()`. If you return a list of your own, thunks and the checks for development are gone. `concat` and `prepend` keep the types, and spread into an array loses them.

If middleware forgets `return next(action)`, the action ends there. If it calls `store.dispatch(action)` in place of `next(action)`, it runs in an endless loop.

### The listener middleware

Most reactions have the form "when this action happens, do that". For this, Redux Toolkit has a ready middleware:

```typescript
import { createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';

export const listeners = createListenerMiddleware();
const startListening = listeners.startListening.withTypes<RootState, AppDispatch>();

startListening({
  matcher: isAnyOf(filterChanged, columnsChanged),
  effect: async (_action, api) => {
    api.cancelActiveListeners();
    await api.delay(500);
    const { ui } = api.getState();
    localStorage.setItem('board-settings', JSON.stringify(ui));
  },
});
```

Add it with `getDefault().prepend(listeners.middleware)`. The effect runs **after** the reducer. This one waits until the user has stopped for half a second: each new action cancels the waiting effect and starts again. That is **debouncing**.

| You need | Use |
|---|---|
| exactly these actions | `actionCreator` or `matcher` |
| a condition on the state | `predicate: (action, now, before) => ...` |
| the state before the action | `api.getOriginalState()` |
| to wait for a later action | `await api.take(matcher)` |
| to run something beside it | `api.fork(...)` |

Two older libraries do similar things. **Redux-Saga** describes flows with generator functions, and **redux-observable** uses streams of RxJS. Both are powerful and have much to learn. You will meet them in older code. New code starts with thunks and listeners.

### Thunk, listener or effect?

- The user clicks, and something should happen: **thunk**, called in the handler.
- An action happened, whoever sent it, and something follows: **listener**.
- A component is on the screen and must be connected to something outside: `useEffect`.

The mistake is a `useEffect` that watches the state and dispatches the next action. It runs once more than you think, causes an additional render, and vanishes together with the component. Follow-ups of actions belong in listeners or in the reducer.

> A reaction that only changes state needs none of these. Let the other reducer handle the same action.

### Exercise

Write middleware that stops every action whose type begins with `admin/` if `state.session.role` is not `"admin"`. Is this security?

### Solution

```typescript
const adminOnly: Middleware<{}, RootState> = (store) => (next) => (action) => {
  const isAdminAction = isAction(action) && action.type.startsWith('admin/');
  if (isAdminAction && store.getState().session.role !== 'admin') {
    console.warn('Refused', action.type);
    return undefined;
  }
  return next(action);
};
```

It keeps the interface consistent, but it is no security. The user controls the browser and can change any state there. The server must check every request.

### Key points

- Middleware has the form `store => next => action` and wraps `dispatch`.
- `next` goes on in the chain, and `store.dispatch` starts at the beginning.
- Listeners react to actions after the reducer and can wait, cancel and debounce.
- Do not chain actions with `useEffect`.

### Questions

Question: What is the difference between next(action) and store.dispatch(action) inside middleware?
Answer: next passes the action to the following middleware and finally the reducer. store.dispatch sends it through the whole chain from the start, which in the same middleware can lead to an endless loop.

Question: Why must the thunk middleware come before a logger?
Answer: Thunks are functions and not plain actions. The thunk middleware catches them, so later middleware sees only objects with a type.

Question: How do you save settings 500 ms after the last change?
Answer: With a listener for the actions that change settings. It cancels other running instances of itself, waits 500 ms and saves the present state. Each new change starts the waiting again.

Question: When do you use a listener and not a thunk?
Answer: When the reaction depends on an action, whoever dispatches it. A thunk is called explicitly at one place. The listener also catches actions from other features or from the server connection.

## How Immer and React Redux work inside
Two things in daily Redux look like magic: `push` that changes nothing, and components that render only when their piece changes. Both rest on a small idea. If you know it, you can explain strange effects.

### Immer: recording changes

JavaScript has `Proxy`, an object that stands in front of another one and sees each access. Immer gives you a proxy, copies an object only at its first change, and joins the pieces at the end. This reduced version shows it:

```javascript
function makeDraft(base, onChange) {
  let copy = null;
  const children = new Map();
  const change = () => {
    if (copy) return;
    copy = Array.isArray(base) ? [...base] : { ...base };
    onChange();
  };
  const proxy = new Proxy(base, {
    get(_, key) {
      const value = (copy ?? base)[key];
      if (typeof value !== "object" || value === null) return value;
      if (!children.has(key)) children.set(key, makeDraft(value, change));
      return children.get(key).proxy;
    },
    set(_, key, value) {
      change();
      children.delete(key);
      copy[key] = value;
      return true;
    },
  });
  const finish = () => {
    if (!copy) return base;
    for (const [key, child] of children) copy[key] = child.finish();
    return copy;
  };
  return { proxy, finish };
}

function produce(base, recipe) {
  const draft = makeDraft(base, () => {});
  recipe(draft.proxy);
  return draft.finish();
}

const old = { filter: "all", t1: { dishes: ["Soup"] }, t2: { dishes: [] } };
const next = produce(old, (draft) => {
  draft.t1.dishes.push("Bread");
});
console.log(next.t1.dishes, old.t1.dishes);
console.log(next === old, next.t2 === old.t2);
console.log(produce(old, (d) => { d.filter.length; }) === old);
```

Output:
```text
[ 'Soup', 'Bread' ] [ 'Soup' ]
false true
true
```

A read creates a child draft when it is needed. The first write copies the object and tells the parent, which copies itself too, up to the root. Everything else is reused. If nothing was written, the old object comes back.

This explains the rules from the lesson on slices. `state = x` changes only a local name, and no proxy sees it. A draft is useless after the reducer has ended, so do not keep it in a closure for a promise. And in the real library, the results are **frozen**: a later mutation, even in a component, throws an error in strict mode.

Immer costs some time. It is not noticeable for ordinary actions. If one action changes tens of thousands of objects, a handwritten update can be faster.

### React Redux: subscriptions

In principle, `useSelector` is built on a hook of React for outside stores:

```typescript
function useSelector<T>(selector: (state: RootState) => T): T {
  const store = useContext(StoreContext);
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
  );
}
```

`StoreContext` holds the store, which never changes, so the context causes no renders. The hook subscribes the component. After each action, React calls the second function and compares the result with `Object.is`. If it is different, the component renders. The real hook adds memory for the selector, the custom comparison, and an order of subscriptions from parent to child.

`useSyncExternalStore` solves one problem of concurrent React. React can prepare a screen in pieces and pause between them. If the store changed in between, one half would show the old state and the other half the new one. This is called **tearing**. The hook notices the change and renders again in one go.

As a consequence, updates from a store are not split by `useTransition`. A slow list that depends on the store blocks the input. Give the slow part a delayed copy of the value with `useDeferredValue`.

### What an action costs

1. All middleware runs.
2. The root reducer calls **every** slice reducer. Most return at once.
3. All subscribed selectors run.
4. Components with another result render.

Two thousand components with cheap selectors are no problem. Two hundred selectors that each search a list of ten thousand items are one, at every action. So use lookups by id, memoize, and dispatch less often. During a mouse movement or a stream of prices, collect changes and dispatch once per frame.

Several `dispatch` calls in one event handler give several runs of steps 1 to 3, but React joins the renders. One action that describes the whole event is still better.

### Exercise

This reducer throws or has no effect. Explain:

```typescript
loadLater(state) {
  setTimeout(() => {
    state.ready = true;
  }, 1000);
},
```

### Solution

After the reducer ends, Immer finishes the draft and switches the proxy off. One second later, the access to it throws an error that speaks of a revoked proxy. A reducer must also not start timers, since it is pure. Put the timer into a thunk or a listener, and dispatch an action that sets `ready`.

### Key points

- Immer records changes with a proxy, copies on the first write and shares the rest.
- Drafts live only during the reducer, and results are frozen.
- `useSelector` subscribes and compares results. The context carries only the store.
- Each action runs all reducers and all mounted selectors, so keep selectors cheap.

### Questions

Question: How does Immer make a new state from code that looks like a mutation?
Answer: The code works on a proxy. On the first write to an object, Immer copies it and its parents and records the change there. At the end it returns the new copies, and unchanged parts are the same objects as before.

Question: Why does the context in React Redux not render the whole app at each change?
Answer: The context holds the store object, which stays the same. Each component subscribes to the store by itself and renders only if the result of its selector changes.

Question: What is tearing, and how does React Redux avoid it?
Answer: During concurrent rendering, parts of one screen could show different versions of an outside store. React Redux uses useSyncExternalStore, which detects a change during the render and repeats it synchronously.

Question: What happens in the app for one dispatched action?
Answer: The middleware chain runs, all slice reducers are called, then every mounted selector runs, and components whose selected value changed are rendered. That is why expensive selectors slow down every action.

## RTK Query in depth
Loading and refreshing works. Now users want more: a click should show its effect at once, the list should load while scrolling, and an expired login should renew itself. RTK Query has a place for each.

### Showing a change before the server answers

Between a click and the new list there are two round trips: the mutation and the reload. An **optimistic update** changes the cache at once and takes it back if the server refuses.

```typescript
advanceTicket: build.mutation<Ticket, { id: string; state: TicketState }>({
  query: ({ id, state }) => ({
    url: `tickets/${id}`, method: 'PATCH', body: { state },
  }),
  async onQueryStarted({ id, state }, { dispatch, queryFulfilled }) {
    const patch = dispatch(
      api.util.updateQueryData('getTickets', {}, (draft) => {
        const ticket = draft.find((t) => t.id === id);
        if (ticket) ticket.state = state;
      }),
    );
    try {
      await queryFulfilled;
    } catch {
      patch.undo();
    }
  },
}),
```

`updateQueryData` changes the cache entry of `getTickets` with the argument `{}`. The argument must match exactly, because it is the key. If you show several filtered lists, each has its own entry. `api.util.selectInvalidatedBy(state, tags)` finds all entries with a tag.

The function works on an Immer draft. The library keeps the reverse steps, and `undo` applies them.

If several changes run at the same time, undoing one of them can bring back an odd state. Then load again after a failure, by invalidating the tag. Use optimistic updates where failures are rare and harmless, such as a like or a move on a board. Do not use them for a payment.

A **pessimistic update** waits for the answer and then writes it into the cache: `const { data } = await queryFulfilled;`. It saves the reload but not the wait.

### Staying fresh

- `pollingInterval: 10_000` asks again every ten seconds. With `skipPollingIfUnfocused: true`, it pauses in a hidden tab.
- `refetchOnFocus` and `refetchOnReconnect` load again when the user returns or the network is back. Both need one call at the start: `setupListeners(store.dispatch)`.
- For live data, open a connection while the entry is in use:

```typescript
async onCacheEntryAdded(_arg, { updateCachedData, cacheDataLoaded,
  cacheEntryRemoved }) {
  const source = new EventSource('/api/tickets/live');
  try {
    await cacheDataLoaded;
    source.onmessage = (event) => {
      const ticket: Ticket = JSON.parse(event.data);
      updateCachedData((draft) => {
        const index = draft.findIndex((t) => t.id === ticket.id);
        if (index >= 0) draft[index] = ticket;
        else draft.push(ticket);
      });
    };
  } catch {
    // the entry was removed before the first answer
  }
  await cacheEntryRemoved;
  source.close();
}
```

The connection lives exactly as long as the cache entry.

### Lists that grow

`build.infiniteQuery` (since Redux Toolkit 2.6) keeps several pages in one entry. You say what the first page is and how to find the next one from the last. The hook gives `data.pages`, `fetchNextPage` and `hasNextPage`. For a table with page numbers, an ordinary query with the page as argument is enough, and `usePrefetch` loads the next page when the mouse is over the button.

### One place for tokens and errors

`baseQuery` is the function through which every request goes. Wrap it for things that concern all:

```typescript
const rawQuery = fetchBaseQuery({ baseUrl: '/api', credentials: 'include' });
let renewal: Promise<boolean> | null = null;

const baseQuery: typeof rawQuery = async (args, api, extra) => {
  let result = await rawQuery(args, api, extra);
  if (result.error?.status !== 401) return result;

  renewal ??= Promise.resolve(
    rawQuery({ url: 'session/renew', method: 'POST' }, api, extra),
  )
    .then((answer) => !answer.error)
    .finally(() => { renewal = null; });

  if (await renewal) {
    result = await rawQuery(args, api, extra);
  } else {
    api.dispatch(signedOut());
  }
  return result;
};
```

When the session has expired, five requests may fail at once. They all wait for the same `renewal`, so the session is renewed only once, and then each is repeated.

For repeated attempts after network errors, the library has `retry(baseQuery, { maxRetries: 3 })`. Do not repeat what the server refused with 4xx.

### Signing out

The cache contains data of the user. After signing out, empty it: `dispatch(api.util.resetApiState())`, together with your own slices. Otherwise the next person at the same computer sees the lists of the last one.

### RTK Query or TanStack Query

Both cache by key and refresh. RTK Query lives in the Redux store, describes the API in one place, creates hooks with types, and connects data by tags. It can generate endpoints from an OpenAPI document. TanStack Query needs no Redux and works with any function that returns a promise. If you have Redux already, RTK Query fits. If not, server data alone is no reason to add Redux.

### Exercise

An optimistic update has no visible effect. The component calls `useGetTicketsQuery({ state: 'new' })`, and the mutation has `updateQueryData('getTickets', undefined, ...)`. Why?

### Solution

The cache key is made from endpoint and argument. The entry for `undefined` does not exist, and changing an entry that does not exist does nothing, without an error. Pass the same argument, `{ state: 'new' }`. If the mutation cannot know it, let the component pass it along, or find all entries with `selectInvalidatedBy` or `selectCachedArgsForQuery` and change each.

### Key points

- Optimistic updates change the cache first and undo the change after a failure.
- The argument in `updateQueryData` must be the same as in the hook.
- A connection for live data belongs into `onCacheEntryAdded`.
- Wrap `baseQuery` for renewal, headers and retries, and share one renewal.
- Empty the cache at sign-out.

### Questions

Question: How does an optimistic update work in RTK Query?
Answer: In onQueryStarted the mutation changes the cached query with updateQueryData and keeps the patch. It awaits queryFulfilled and calls undo on the patch if the request fails.

Question: Five requests fail with 401 at the same moment. How do you avoid five renewals?
Answer: Keep the running renewal as a shared promise in the wrapped base query. The first 401 starts it, the others wait for the same promise, and then all repeat their request.

Question: What must happen with the RTK Query cache at sign-out?
Answer: It must be reset with api.util.resetApiState, because it holds data of the old user. Otherwise the next user may see it.

Question: When would you not use an optimistic update?
Answer: When a failure is likely or has weight, such as a payment or a booking of the last seat. The user would see a success that did not happen. Wait for the answer there.

## Structure, performance, storage and security in production
A store that is pleasant with three slices can become a burden with forty. This lesson collects the decisions that matter in large applications and at release.

### Folders by feature

```text
src/
  app/
    store.ts          setupStore, types
    hooks.ts          typed hooks
  features/
    tickets/
      ticketsSlice.ts
      ticketsApi.ts   endpoints
      selectors.ts
      TicketList.tsx
      ticketsSlice.test.ts
    settings/
  shared/             buttons, formatting
```

A feature may import from `app`, from `shared`, and from the public parts of other features. Slices should not import each other's reducers. They react to each other's **actions**. If two slices need each other's actions, a circular import appears, and a name is `undefined` at the start. Move the common action into a file of its own with `createAction`.

For code that is loaded later, `combineSlices` creates a root reducer to which slices can be added with `inject`. `injectEndpoints` does the same for an API.

### Finding slow places

Begin with the profiler of React. It shows which components rendered and why. Typical causes in Redux, in the order of how often they occur:

1. A selector returns a new object or list each time.
2. A component selects too much, for example a whole slice.
3. A long list passes items as props and renders completely. Let rows select by id.
4. Actions come too often, for each key or mouse movement.
5. An expensive selector runs without memory.

A state of some megabytes is no problem by itself. The checks for development are slow with it, however. You can exclude single paths with `getDefaultMiddleware({ immutableCheck: { ignoredPaths: ['editor'] } })`. Do not switch them off entirely.

### Saving state in the browser

Users expect their settings to survive a reload. Save only what is worth it, and read it with distrust, because the text in `localStorage` may be old, broken or changed by hand:

```javascript
const VERSION = 2;

function load(text) {
  try {
    const saved = JSON.parse(text);
    if (saved?.version !== VERSION) return undefined;
    const { filter, columns } = saved.data;
    if (typeof filter !== "string" || !Array.isArray(columns)) return undefined;
    return { filter, columns };
  } catch {
    return undefined;
  }
}

const good = { version: 2, data: { filter: "new", columns: ["table"] } };
console.log(load(JSON.stringify(good)));
console.log(load('{"version":1,"data":{}}'), load("{broken"), load(null));
```

Output:
```text
{ filter: 'new', columns: [ 'table' ] }
undefined undefined undefined
```

`undefined` lets the slice use its first value. Pass the result as `preloadedState`, and write with a listener that waits a moment. The library **redux-persist** does this for whole slices. Do not save the query cache without thought, since it is old at the next start.

### Server rendering

On a server, one process answers many users. A store in a module variable would be shared by all, and data of one user would reach another. Make a store **for each request** with `setupStore()`. The server sends its state along in the page, and the browser creates its own store from it.

When you write this state into HTML, escape it. `JSON.stringify` does not escape `</script>`, so a text by a user can break out and run code. Replace `<` by `\u003c`. In frameworks such as Next.js, create the store in a client component with a ref, so that each request gets its own, and load data for the page on the server without Redux.

### Security

- The state is readable for the user and for any script on the page. Keep no secrets in it. Access tokens are safer in an `HttpOnly` cookie, which scripts cannot read.
- Rights in the state only decide which buttons are visible. The server checks each request.
- Tools for error reports may send state and actions. Remove personal data and passwords before.
- In production, limit the DevTools: `devTools: process.env.NODE_ENV !== 'production'`, or clean the state for them. This is not protection, because everything in the browser can be read anyway.

### Changing old code

Move an old Redux application step by step. First replace `createStore` by `configureStore`. All old reducers go on working. The checks for mutations will now show old mistakes. Then turn one reducer at a time into a slice. Replace loading logic with RTK Query, feature by feature, and delete the slices that only held server data. Replace `connect` by hooks when you touch a component anyway. Each step can be released alone.

Often the result is that little remains in Redux. That is a success.

### Exercise

Why is this dangerous in an application with server rendering, and what does a user notice?

```tsx
export const store = setupStore();
export function render(request: Request) {
  store.dispatch(userLoaded(getUser(request)));
  return renderToString(<Provider store={store}><App /></Provider>);
}
```

### Solution

All requests use one store. If two requests overlap, or if a page renders before its own user is loaded, somebody sees the name and data of another user. The state also grows with each request and is never freed. Create the store inside of `render`.

### Key points

- Folders by feature, and slices connected through actions.
- Measure with the profiler. New references in selectors are the most common cause.
- Read stored state with a version and checks.
- On a server, one store per request, and escaped state in HTML.
- No secrets in the state, and rights are checked on the server.

### Questions

Question: Why must a server create a new store for each request?
Answer: A store in a module is shared by all requests of the process. Data of one user would be visible to another. A store per request keeps them apart and is freed afterward.

Question: How do you find out why a Redux screen is slow?
Answer: Record with the React profiler and see which components render without a visible change. Then check their selectors for new references and too much selected data. The DevTools show whether actions are dispatched too often.

Question: What do you consider when you save state in localStorage?
Answer: Save only chosen parts, delay the writing, and store a version. When reading, handle broken and old data and fall back to the first state. Never store tokens or private data there.

Question: How do you bring an old Redux project to Redux Toolkit?
Answer: Replace createStore by configureStore first, since old reducers keep working. Then convert reducers to slices one by one, and move server data to RTK Query. Each step is small and can be released.
