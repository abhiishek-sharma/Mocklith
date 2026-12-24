---
title: Going further
level: intermediate
---

## Effects connect to outside systems
Rendering must be pure: the same inputs give the same JSX and nothing else changes. `useEffect` is the place for work outside React, such as a socket, a timer or a browser API. It runs after React has updated the page. The dependency list tells React when to run it again, and the function you return cleans up before the next run and when the component leaves the page.

The usual bug is a missing dependency. The effect then keeps using old values from an earlier render, which is called a stale closure. In development, Strict Mode runs setup and cleanup one extra time to show you missing cleanup.

```jsx
useEffect(() => {
  const socket = connectToRoom(roomId);
  socket.on('message', addMessage);
  return () => socket.close();
}, [roomId, addMessage]);
```

### Key points

- React calls that function before the effect runs again and when the component is removed.

### Questions

Question: Why should an effect that opens a connection return a function?
Answer: React calls that function before the effect runs again and when the component is removed. Without it, old connections stay open, so you leak resources and can handle the same message twice.

## Derived values do not belong in state
If you can calculate a value from props or existing state, calculate it while rendering. Do not store it in a second state variable and copy it over with an effect. The copy causes an extra render, and for a moment the screen shows the old value. Two copies of one fact can also stop matching. Keep the smallest set of state that describes the situation, and derive the rest. If the calculation is slow, cache it with `useMemo`.

```jsx
function ProductSearch({ products }) {
  const [text, setText] = useState('');
  const visible = products.filter((p) =>
    p.name.toLowerCase().includes(text.toLowerCase()),
  );

  return (
    <>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <p>{visible.length} products found</p>
    </>
  );
}
```

### Key points

- The filtered list can always be calculated from the full list and the search text.

### Questions

Question: Why is it a mistake to keep a filtered list in its own state and update it with an effect?
Answer: The filtered list can always be calculated from the full list and the search text. A stored copy adds an extra render and can get out of step with the values it came from.

## Custom hooks and the rules of hooks
A custom hook is a function whose name starts with `use` and which calls other hooks. It lets components share logic, not data: each component that calls it gets its own separate state. Hooks must be called at the top level of a component or another hook, never inside a condition or loop. React matches each hook call to its stored state by the order of the calls. If a condition skips one, every later hook would read the wrong slot.

```jsx
function useOnlineStatus() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  return online;
}
```

### Key points

- React links each hook to its stored state by call order.

### Questions

Question: Why must hooks not be called inside an if statement?
Answer: React links each hook to its stored state by call order. If a condition skips a hook on one render, the order changes and the later hooks would be matched with the wrong state.

## Sharing state with context
When two components need the same state, first move it to their closest shared parent and pass it down. If many levels only pass it along, context helps. A provider sets a value, and any component below it can read that value with `useContext`. It fits data that many places need and that changes rarely, such as the theme or the signed-in user.

Context only delivers a value. It does not manage it. Every component that reads the context renders again when the value changes, even if it uses only one field. Splitting contexts by topic limits that. An object created in the provider on each render also counts as a new value.

```jsx
const ThemeContext = createContext('light');

function App() {
  const [theme, setTheme] = useState('dark');
  return (
    <ThemeContext.Provider value={theme}>
      <Page onToggle={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
    </ThemeContext.Provider>
  );
}

function Panel() {
  const theme = useContext(ThemeContext);
  return <div className={`panel-${theme}`}>Settings</div>;
}
```

### Key points

- Every component that reads it renders again whenever its value changes, even if the part it uses stayed the same.

### Questions

Question: What performance problem can one large context cause?
Answer: Every component that reads it renders again whenever its value changes, even if the part it uses stayed the same. Splitting it into smaller contexts, or keeping state closer to where it is used, reduces this.
