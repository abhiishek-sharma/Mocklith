---
title: Interview preparation
level: advanced
---

## How React is asked, and output puzzles
React interviews usually have three parts: questions about concepts, a small program where you say what happens, and a component to build. The last chapter covered the building. This lesson covers the first two.

### What is asked at which level

| Level | Typical topics |
|---|---|
| junior | JSX, props and state, keys, events, controlled inputs, `useEffect` basics |
| middle | dependencies and stale closures, custom hooks, context and its cost, `memo`, data fetching, testing |
| senior | reconciliation, concurrent rendering, server components, performance of a real app, state design, accessibility, security |

Answer in three steps: a definition in one sentence, the reason it exists, and an example or a limit from practice. "Keys identify items in a list between renders. React uses them to keep state with the right item. With the index as key, I once saw text jump to another row after a delete." Then stop and let the interviewer choose where to go deeper.

If you do not know something, say what you know near it and how you would find out. An invented answer is worse than none.

### A method for puzzles

1. Which values does each function see? Write the render number next to it.
2. Which state changes are in one event? They are batched.
3. Is the change an updater function or a value?
4. What runs in the render, in the layout phase, in effects?
5. Do type, place or key change? Then state is reset.

### Puzzle 1: mixed updates

```jsx
function Counter() {
  const [n, setN] = useState(1);
  function handleClick() {
    setN(n + 5);
    setN((x) => x * 2);
    setN(n + 1);
    setN((x) => x + 10);
    console.log(n);
  }
  return <button onClick={handleClick}>{n}</button>;
}
```

The console shows `1`, and the button then shows `12`. The queue is: replace by 6, double to 12, replace by 2, add 10. A plain value replaces whatever came before. `n` is 1 in the whole handler.

### Puzzle 2: a timer in a render

```jsx
function Delay() {
  const [n, setN] = useState(0);
  function later() {
    setTimeout(() => {
      console.log("saw", n);
      setN(n + 1);
    }, 1000);
  }
  return <button onClick={later}>{n}</button>;
}
```

The user clicks three times within one second. The console shows `saw 0` three times, and the button shows `1`. All three functions were made in the render with `n = 0`. With `setN((x) => x + 1)` it would show 3.

### Puzzle 3: how often does it log?

```jsx
function Page() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    console.log("effect", on);
    return () => console.log("cleanup", on);
  }, [on]);
  console.log("render", on);
  return <button onClick={() => setOn(true)}>Go</button>;
}
```

First render, without Strict Mode: `render false`, `effect false`. After one click: `render true`, `cleanup false`, `effect true`. The cleanup belongs to the first render, so it sees the old value. A second click sets the same value. React may call the component once more to check, but it runs no effect.

### Puzzle 4: does the text stay?

```jsx
function App() {
  const [big, setBig] = useState(false);
  return (
    <>
      <button onClick={() => setBig(!big)}>Switch</button>
      {big ? <h1><input /></h1> : <p><input /></p>}
    </>
  );
}
```

The typed text is lost. The parent changes its type from `p` to `h1`, so React rebuilds everything inside. With `<div className={big ? "big" : ""}><input /></div>` the type stays, and the text stays.

### Puzzle 5: the endless loop

```jsx
function Users() {
  const [filter, setFilter] = useState({ active: true });
  const [users, setUsers] = useState([]);
  const params = { ...filter };
  useEffect(() => {
    loadUsers(params).then(setUsers);
  }, [params]);
  return <UserTable users={users} onFilter={setFilter} />;
}
```

`params` is a new object on each render. So the effect runs each time, sets new users, and causes the next render. Depend on `filter`, which keeps its reference, and build the parameters inside.

### Quick answers worth knowing

- **Why `className`?** JSX is JavaScript, and `class` is a reserved word. React uses the name of the DOM property.
- **What is the virtual DOM?** A loose name for the tree of React elements in memory, which React compares to find changes. It is not faster than perfect handwritten DOM code. It makes good results the normal case.
- **What is lifting state up?** Moving state to the closest common parent of the components that need it.
- **Can a component return an array or a string?** Yes. Also a number, `null` or a promise in a Server Component.
- **Is `setState` asynchronous?** It returns at once and schedules a render. It gives no promise. The value of the present render never changes.
- **What is `flushSync`?** A function of `react-dom` that applies an update at once, for example to scroll to a row that was just added. Use it rarely.

### Exercise

What does the user see after one click, and what does the console show?

```jsx
function Quiz() {
  const [a, setA] = useState(1);
  const b = useRef(1);
  function handle() {
    b.current = b.current + 1;
    setA(a + b.current);
    b.current = b.current + 1;
    console.log(a, b.current);
  }
  return <button onClick={handle}>{a}-{b.current}</button>;
}
```

### Solution

The console shows `1 3`. The ref changes at once, to 2 and then to 3, while `a` stays 1 in this render. `setA` received 1 + 2. So the button shows `3-3`. The example also reads a ref while rendering, which works here only because `setA` causes a render. If the handler changed only the ref, the button would keep the old number.

### Key points

- Answer with a definition, a reason and an example or limit.
- In puzzles, first find out from which render each function comes.
- A plain value replaces the queue so far, and an updater continues it.
- A change of type, place or key resets state.

### Questions

Question: What is the virtual DOM, and is it faster than the real one?
Answer: It is a common name for the tree of element objects that components return. React compares the new tree with the old one and changes only what differs. It adds work of its own, so it cannot beat ideal manual updates, but it keeps the number of DOM changes small without effort from you.

Question: A handler runs setN(n + 5) and then setN(x => x * 2) with n equal to 1. What is the result?
Answer: The result is 12. React works through the queue in order: the first entry replaces the value by 6, and the updater doubles it. In the running handler, n is still 1.

Question: Explain in one minute what happens when you call a state setter.
Answer: React puts the change into the queue of that hook and schedules an update with a priority. After the event, it calls the component with the new state, renders the children, compares the result with the last tree and notes the differences. In the commit it changes the DOM and runs layout effects, and after the browser has drawn, normal effects.

Question: How do you answer a question about a feature you have not used?
Answer: Say so openly, then explain what problem it solves as far as you know, and compare it with something you have used. Add how you would check it, for example with a small test. Interviewers value honest reasoning more than guesses.

## Scenarios: debugging and designing with React
Senior rounds use open stories: "this page is slow", "design the front end of a chat". There is no single right answer. The interviewer wants to see an order in your thinking: ask, find the cause, compare options, name the price of your choice.

### The page becomes slower the longer it is open

**Think:** something is added and never removed. Ask whether memory grows and which page it is.

**Answer:** I would take two heap snapshots with some minutes of use between them and compare them. Then I would read the effects of that page and look for setups without cleanup: listeners, intervals, sockets, observers, widgets of other libraries. A quick test is to open and close the page twenty times and count the active timers or requests. Other causes are a list in state that only grows and a cache without a limit.

### Typing in a large form is slow

**Think:** which components render for each letter, and why?

**Answer:** I record one key press with the Profiler. Usually the state of all fields lives in the top component, so each letter renders 80 fields. Options, from the smallest change on: move the state of a field into the field and report on blur; use uncontrolled fields and read them on submit; use a form library that subscribes per field; wrap fields in `memo` with stable handlers or switch on the React Compiler. If one part is slow by itself, such as a preview, I use `useDeferredValue` for it. I would not start with `memo` everywhere, since it hides the wrong place of the state.

### Users sometimes see the data of another record

**Think:** state kept at the same place, a race between requests, or a shared cache.

**Answer:** I would check three things. Does an effect load by id without cancelling the old request? Then a slow answer overwrites a new one. Does a form copy props into state when it first renders? Then it keeps the values of the last record, and a `key` with the id repairs it. Does a cache key miss something, such as the id or the user? If the problem crosses **users**, I stop everything else: on a server, a value in a module is shared by all requests, and personal data in a shared cache is a security incident.

### Design the front end of a chat

**Ask first:** how many messages, groups or pairs, files, must it work offline, which devices?

**Answer:** I would name the parts: list of conversations, message list, input. Then the state by kind. Conversations and messages are server state in a cache with the conversation id as key. The draft text is local state per conversation. The open conversation is in the address. A socket delivers new messages, and one place, not each component, writes them into the cache. Sending is optimistic: the message appears at once with a temporary id, which the answer replaces, and a failed one shows a retry button. The server ignores a repeated temporary id, so a retry does not send twice. The message list loads older pages with a cursor at the top and keeps the scroll position, and long lists are virtualized. After a lost connection, the client asks for everything after its last known message. New messages are announced in a live region.

### A widget crashes and takes the page with it

**Answer:** An error while rendering without a boundary removes the whole tree. I add error boundaries around the page and around each independent part, with a useful message and a retry, and send errors with the component stack to a logging service. Then I look at the cause. Often it is data that does not have the expected shape, so I check responses at the border with a schema. Errors in handlers need their own `try` and `catch`.

### Move a large class code base to modern React

**Answer:** Not in one step. Classes still work, so there is no need to rewrite what is stable. First I would make updates possible: raise the version step by step, fix deprecated calls, add tests around important paths. New code uses functions. Old components are converted when someone must change them anyway. Removed features in React 19 need attention: `propTypes` checks and `defaultProps` on function components are ignored, and string refs and the old `ReactDOM.render` are gone. Tools called codemods change many of these automatically.

### Which state library for a new project?

**Answer:** First I would list the state. If most of it comes from a server, I take a query library or a framework that loads on the server, and little is left. For the rest I start with `useState`, the address and one or two contexts. When distant parts share changing state, I take a small store with selectors. For a large team with complex flows, Redux Toolkit pays off through its clear rules. I would say what would make me change my mind, for example many context readers that render too often.

### Questions to ask back

Good questions show experience. What does the user do most often here? Which devices and networks? How large can the data get? What may be old, and for how long? What happens if the request fails? Who else uses this component?

### Exercise

Answer aloud: "Our dashboard needs eight seconds until something useful appears. It is a client-rendered app. What do you do in the first week?" Write down five steps in order.

### Solution

1. Measure: a trace on a normal phone, the size of the JavaScript, the chain of requests, and real numbers from users.
2. Split the code by route, and remove or load late what the first page does not need, such as an editor or a map.
3. Repair the request chain: start independent requests together, and before the component code has loaded if possible.
4. Show the frame of the page at once with fallbacks of the final size, and let slow parts follow.
5. Look at the server: slow queries, missing compression, missing cache headers for files with hashes.

After that I would discuss server rendering, with its costs. The order matters: cheap measures with a large effect first, and a new measurement after each.

### Key points

- Ask, find the cause, compare options, and name the price of the choice.
- Slow over time means missing cleanup or growing data. Slow per key means state in the wrong place.
- Wrong data on the screen points to races, kept state or cache keys.
- In design questions, sort the state by kind and speak about failure and repeated requests.

### Questions

Question: How would you find a memory leak in a React app?
Answer: Repeat an action such as opening and closing a page many times, and compare heap snapshots before and after. Objects that remain show the source. The usual cause is an effect that starts a listener, timer or subscription and has no complete cleanup.

Question: The list shows old data after a user saved a change. What do you check?
Answer: I check whether the cache of the list is invalidated after the change, whether the query keys match, and whether a component holds a copy in its own state. If the server caches as well, I check that layer. Then I decide whether the list should be loaded again or updated optimistically.

Question: Would you rewrite old class components as function components?
Answer: Not for its own sake. Classes work and can stand next to functions. I convert a component when I must change it anyway and have tests for it. New code uses functions and hooks. An error boundary stays a class.

Question: How do you keep a component library consistent across teams?
Answer: Small components with clear props, built on accessible headless parts, documented with live examples and tested with the keyboard and a checker. Design values such as colors are shared variables. Changes follow versions with notes, and teams can extend a component through children and slots instead of new flags.
