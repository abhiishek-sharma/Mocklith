---
title: Interview preparation
level: advanced
---

## Core questions and code to review
Redux appears in many React interviews, often with the question whether it is still needed. The interviewer wants two things: that you understand the principle, and that you can say when it helps.

### Topics by experience

| Level | Typical topics |
|---|---|
| junior | store, action, reducer, hooks, why no mutation |
| middle | Redux Toolkit, thunks, memoized selectors, RTK Query tags, tests |
| senior | choice of tools, structure, performance, optimistic updates, server rendering, migration |

### Short answers worth having ready

- **What is a pure function?** Same input, same output, and no effect outside.
- **Is `dispatch` synchronous?** Yes. When it returns, the store has the new state. Only thunks go on later.
- **Can you dispatch in a reducer?** No. It throws an error. React to the same action in another reducer or use a listener.
- **One store or several?** One for each application. Several make tools and common actions useless.
- **What is a store enhancer?** A function that wraps the creation of the store. Middleware and DevTools are added this way.
- **How big may the state be?** Size hurts little. Frequent actions and expensive selectors hurt.
- **Is Redux still needed?** Less often than before, because query caches and the hooks of React took over many tasks. It is still good for complex shared client state.
- **Difference to Zustand?** Zustand has no fixed actions and no provider, and needs less code. Redux has stricter rules, better traceability and a larger set of tools, which helps large teams.

### Puzzle 1: what is printed?

```javascript
function reducer(state = { list: [1] }, action) {
  switch (action.type) {
    case "a":
      state.list.push(2);
      return state;
    case "b":
      return { ...state, list: state.list.concat(3) };
    default:
      return state;
  }
}

const s0 = reducer(undefined, {});
const s1 = reducer(s0, { type: "a" });
const s2 = reducer(s1, { type: "b" });
console.log(s0 === s1, s1 === s2);
console.log(s0.list, s2.list);
```

Output:
```text
true false
[ 1, 2 ] [ 1, 2, 3 ]
```

Case `a` changes the old state and returns the same object. Subscribers see no change, and the first state is destroyed. `concat` makes a new list and is correct. The list `[1]` in the default is made new for each call with `undefined`, so there is no shared default here.

### Puzzle 2: which reducers work?

```typescript
reducers: {
  a: (state) => { state.n += 1; },
  b: (state) => ({ ...state, n: state.n + 1 }),
  c: (state) => { state = { ...state, n: state.n + 1 }; },
  d: (state) => { state.n += 1; return { ...state }; },
  e: (state) => state.n += 1,
}
```

`a` and `b` work: the first changes the draft, the second returns a new value. `c` does nothing, because it assigns only to the parameter. `d` throws an error, since it changes the draft **and** returns another object. `e` also throws, because the arrow function without braces returns the number.

### Puzzle 3: how often does it render?

```tsx
const A = () => useAppSelector((s) => s.cart.items.length);
const B = () => useAppSelector((s) => s.cart.items.filter((i) => i.sale)).length;
const C = () => useAppSelector((s) => s.cart).items.length;
```

An action changes `s.user.name`. `A` does not render: the number is the same. `C` does not render: the cart is the same object. `B` renders, because `filter` made a new list. Now an action changes `s.cart.coupon`. `A` does not render, `B` and `C` do.

### Review: find the problems

```tsx
function Orders() {
  const dispatch = useDispatch<AppDispatch>();
  const { orders, loading, user } = useSelector((s: RootState) => s.app);
  useEffect(() => {
    dispatch(setLoading(true));
    fetch(`/api/orders?user=${user.id}`)
      .then((r) => r.json())
      .then((data) => {
        dispatch(setOrders(data));
        dispatch(setTotal(data.reduce((s, o) => s + o.price, 0)));
        dispatch(setLoading(false));
      });
  }, []);
  // ...
}
```

1. `user.id` is missing in the dependencies, so another user keeps the old orders.
2. No error handling. After a failure `loading` stays true for ever, and a status 500 is read as data.
3. No protection against answers in the wrong order.
4. `total` is derived data and should be a selector.
5. Four actions named `set...` for one event. `ordersLoaded` would do.
6. The selector takes the whole slice `app`, so the component renders for everything in it.
7. The whole thing is server data. With RTK Query, one hook replaces the effect and all flags.

### Exercise

Explain in one minute what happens from the click on "Add" until the new number is on the screen.

### Solution

The handler calls an action creator, which returns an object with a type and a payload. `dispatch` sends it through the middleware, which may catch thunks and later start listeners. The root reducer calls each slice reducer with its part of the state. The slice for the cart works on an Immer draft, and a new state comes out, in which only the changed branch is new. The store replaces its state and informs its subscribers. React Redux runs the selectors of all mounted components and compares the results with the old ones. The component that selects the number sees another value, renders, and React changes the text in the DOM.

### Key points

- Know when not to use Redux, and say it.
- `dispatch` is synchronous, and variables of the present render stay old.
- Draft: change or return, and braces around statements.
- In reviews, first ask whether the data belongs to the server.

### Questions

Question: Is Redux still a good choice today?
Answer: For complex client state that many parts share and change, yes: clear rules, tools and testable logic. For server data I use a query cache, for local state the hooks of React. Many applications need no Redux then.

Question: Is dispatch synchronous or asynchronous?
Answer: Synchronous for plain actions. After it returns, getState gives the new state. Thunks run at once too, but their waiting parts continue later, and they return a promise.

Question: Why do three set actions in a row point to a design problem?
Answer: They describe assignments and not an event. The logic moves into the component, states in between become visible to subscribers, and the log does not tell what happened. One event that several reducers handle is better.

## Scenarios with full answers
Here you show judgment. Ask about size, team and existing code first. Name the simple solution, then its limit.

### A slow table

"Our table has 2,000 rows. With each key in the search field, the page freezes for 300 ms. It is a Redux application."

I record it with the React profiler. I expect that each key dispatches an action, and that all rows render, because the parent selects the whole list and passes objects as props.

The steps: keep the text of the field in local state, and dispatch after a short pause or not at all. Memoize the filtered list. Let the table select ids and each memoized row its own item. Then show only the visible rows with a virtual list, which has the greatest effect, because 2,000 rows are too many for the browser anyway. After each step I measure, and I stop when it is good enough.

### Everything is in Redux

"We have 60 slices, and nobody dares to change anything. What do you do?"

I sort the slices by owner of the data. Typically more than half are copies of server data with their own loading flags. I move these to RTK Query, one feature at a time, and begin with one that has few connections. Then come slices that only one component uses. They become local state. Filters and page numbers go into the address.

What remains is the real client state. There I look for actions named `set...` and move rules from components into reducers. For each step, I first write a test of the screen with a real store, which does not know where the state lives. So it stays valid.

### Several tabs

"A user has our app open in two tabs. Signing out in one leaves the other signed in. The cart also differs."

Each tab has its own store. For events such as signing out, the tabs can talk through a `BroadcastChannel`. A listener sends chosen actions, and the other tab dispatches them with a mark, so that they are not sent back in a circle. Only few actions should be shared, never everything.

For the cart, the server is the better common place. Then each tab loads again when it gets the focus, with `refetchOnFocus`. If the cart must work without an account, `localStorage` with its `storage` event does it.

### Working offline

"Technicians fill in reports in basements without a network. How do you build this?"

I separate three things: what the user has entered, what waits for sending, and what the server knows. The input lies in a slice and is saved in IndexedDB, because `localStorage` is too small for photos and blocks the page.

A second slice holds the **queue**: reports with an id made in the browser and a state such as waiting, sending, failed. A listener sends them one after the other when the network is back. The server treats the id as an idempotency key, so a repeated attempt does not create a second report. If somebody has changed the same report in the office, a version shows it, and the user decides. The interface always shows how many reports are still waiting, because trust depends on it.

### A decision

"New project, four developers, an internal tool with 30 forms and tables. Redux or not?"

Most of it is server data. I would start with a query library, forms with a form library, and filters in the address. Context holds user and language. I see no state that needs Redux.

I would add it, or a smaller store, if something like a complex editor with undo appears, or many views that react to each other. If the team knows Redux well and already uses RTK Query elsewhere, that is a good reason as well. The best tool is also one that the team can maintain.

### Errors that nobody can repeat

"Users report wrong states, but we cannot repeat them."

This is a strength of Redux, if you prepare it. Middleware keeps the last 50 actions in memory, with types and harmless parts of the payload. When an error occurs, they go to the error service, together with a cleaned part of the state. As the reducers are pure, I can play the actions into a test store and see the step where the state becomes wrong. This becomes the test for the correction.

Before that, I remove personal data. It is agreed with the people responsible for data protection which fields may leave the browser.

### Exercise

"Our team stores the access token in a Redux slice and saves it with redux-persist, so that users stay signed in." Judge this in four or five sentences.

### Solution

The token lies in `localStorage`, where every script on the page can read it. One successful XSS, also through a dependency, gives the attacker the account, possibly for a long time. Better is a session cookie with `HttpOnly`, `Secure` and `SameSite`, which the browser sends by itself and no script can read, with protection against CSRF. The store then only knows who is signed in, which it asks the server at the start. If the API needs bearer tokens, keep a short one only in memory and renew it through such a cookie.

### Key points

- Sort state by owner: server, address, component, shared client state.
- Measure, then keep input local, memoize, select by id, and show only visible rows.
- Offline work needs a queue with ids from the client and versions.
- Tokens do not belong in saved state.

### Questions

Question: How do you reduce an application with far too much state in Redux?
Answer: Classify each slice by who owns the data. Server copies move to a query cache, state of one component becomes local, and filters go into the address. Tests on the level of the screen protect each step.

Question: How do you synchronize a sign-out between browser tabs?
Answer: Each tab has its own store, so the event must travel, for example through a BroadcastChannel. A listener sends the action, and the other tabs dispatch it with a mark that prevents sending it again.

Question: How would you support offline input with Redux?
Answer: Store entries in the browser, best in IndexedDB, with ids made by the client. A queue slice tracks what waits, and a listener sends it when the network returns. The ids make repeated attempts harmless.

Question: How can Redux help to repeat an error that a user saw?
Answer: Record the last actions without private data and send them with the error report. Reducers are pure, so playing the same actions into a store leads to the same state and shows the faulty step.
