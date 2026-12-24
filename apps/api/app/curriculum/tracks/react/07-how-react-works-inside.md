---
title: How React works inside
level: advanced
---

## Render, commit and reconciliation
You can use React for a long time without knowing how it works. But questions such as "why did my input lose its text?" or "why does this render?" need the inner picture. An update goes through three steps.

### Trigger, render, commit

1. **Trigger.** The first `render` call or a state change asks for an update. React notes it and plans the work.
2. **Render.** React calls your components, starting with the one whose state changed, and gets a new tree of elements. It compares this with the last tree and notes the differences. Nothing on the page has changed yet.
3. **Commit.** React applies the noted changes to the DOM in one go. Then it sets refs and runs layout effects. The browser draws, and the effects from `useEffect` follow.

So "render" in React means **calling your function**, not drawing on the screen. A component can render and cause no change in the DOM at all. That is normal, and it is usually cheap.

The render step can be paused, repeated or thrown away. This is why components must be pure. The commit step always runs to its end without a break, so the user never sees half of an update.

### What causes a render

A component renders for three reasons:

- its own state changed
- a component above it rendered
- a context that it reads has a new value

"Its props changed" is not on the list. When a parent renders, React calls all children that the parent creates, whether their props differ or not. Only `memo` or the React Compiler add a comparison of props.

There is one shortcut you should know. If the parent returns **the same element object** as last time, React skips that part. This is why passing `children` helps: when `Frame` changes its own state, the elements in `children` were made by someone else and are the same objects.

```jsx
function Frame({ children }) {
  const [open, setOpen] = useState(true);
  return (
    <section onClick={() => setOpen(!open)}>
      {open ? "open" : "closed"}
      {children}
    </section>
  );
}
```

`<Frame><SlowChart /></Frame>`: a click renders `Frame`, but not `SlowChart`.

### Reconciliation: comparing two trees

The comparison of the old tree with the new one is called **reconciliation**. Finding the smallest set of changes between two trees in general is very slow. React uses two simple rules that make it linear, which means one walk through the tree.

1. **A different type means a different thing.** If a place held a `div` and now holds a `section`, or `Profile` and now `Login`, React removes the old subtree with all its state and DOM nodes and builds the new one. If the type is the same, React keeps the DOM node or the component's state and updates only the attributes and props that differ.
2. **Children are matched by key**, or by position if there is no key.

### State belongs to a place in the tree

From these rules follows when state is kept.

```jsx
function Contact({ isCompany }) {
  return (
    <form>
      {isCompany ? (
        <Field label="Company name" />
      ) : (
        <Field label="Your name" />
      )}
    </form>
  );
}
```

Look at the result, not at the code. In both cases the form has a `Field` at its first place. The type and the place are equal, so React keeps the component and its state. A name typed in one mode stays in the box in the other mode. If you want two separate fields, give them different keys: `key="company"` and `key="person"`.

With `{isCompany && <Field />}` and `{!isCompany && <Field />}` on two lines, there are **two places**. An empty place counts as well, since `false` holds it. There the state is lost on each switch.

And now the reason for an earlier rule is clear. A component that is defined inside another one is a **new function** on each render. For React that is a different type, so the whole subtree is thrown away, and inputs lose their text and focus after each key.

### The order of the steps

```jsx
function Child() {
  console.log("render child");
  useLayoutEffect(() => {
    console.log("layout child");
    return () => console.log("clean layout child");
  });
  useEffect(() => {
    console.log("effect child");
    return () => console.log("clean effect child");
  });
  return null;
}
function Parent() {
  console.log("render parent");
  useEffect(() => {
    console.log("effect parent");
    return () => console.log("clean effect parent");
  });
  return <Child />;
}
```

The first render, without Strict Mode, prints:

```text
render parent
render child
layout child
effect child
effect parent
```

Rendering goes from the parent down. Effects run from the inside out, so that a parent's effect finds its children ready. When both render a second time, the order is:

```text
render parent
render child
clean layout child
layout child
clean effect child
clean effect parent
effect child
effect parent
```

All cleanups of effects run before the first new effect.

### Exercise

A page shows `{tab === "a" ? <Notes user="a" /> : <Notes user="b" />}`. The text typed for user a appears under user b. Explain it, and give two repairs.

### Solution

Both branches put a `Notes` at the same place, so React keeps the component and its state and only changes the prop. The first repair is `<Notes key={tab} user={tab} />`: a new key means a new component with empty state. The second is to keep the texts of both users in the parent, for example in an object by user. Then the text of each user also survives the switch.

### Key points

- Rendering means calling components. The commit then changes the DOM.
- A component renders because of its own state, a rendering parent or a context.
- Same type at the same place keeps state and DOM. Another type or key destroys and rebuilds.
- Layout effects run before the browser draws, and effects usually after it. Children come before parents.

### Questions

Question: What is the difference between rendering and committing?
Answer: Rendering calls the components and compares the new tree with the old one. It is pure and may be repeated or dropped. Committing applies the differences to the DOM in one step that cannot be interrupted, sets refs and runs effects.

Question: What are the two assumptions behind React's comparison algorithm?
Answer: Elements of different types produce different trees, so React rebuilds the subtree when the type changes. And keys tell which children stay the same between renders. With these, one pass through the tree is enough, where a general tree comparison would be far too slow.

Question: Does a component render only when its props change?
Answer: No. By default it renders whenever its parent renders, even with equal props, and also when its own state or a context it reads changes. memo adds the comparison of props.

Question: Why does an input lose focus after each letter when its component is defined inside another component?
Answer: Each render of the outer component creates a new function. React sees a different component type at that place, removes the old input and creates a new one, which has no focus. Define components at the top level of the file.

Question: In which order do effects of a parent and a child run?
Answer: The effects of the child run first, then those of the parent. Within one component, layout effects run before normal effects. On an update, all cleanups run before the new effects.

## Fibers, priorities and how hooks are stored
Earlier versions of React walked through the tree with recursive calls. Once started, the walk could not stop. With a large tree it kept the browser busy for a long time, and typing felt stuck. Since version 16, React uses its own data structure and its own loop, called **Fiber**. This lesson shows what it is and why it matters for you.

### What a fiber is

A **fiber** is a plain object for one component or one element. It lives as long as the thing is on the page. Elements from JSX are made anew on every render, and fibers are the lasting records behind them. A fiber holds, among other things:

| Field | Content |
|---|---|
| `type`, `key` | what it is |
| `child`, `sibling`, `return` | first child, next sibling, parent |
| `memoizedProps`, `memoizedState` | props and hooks of the last render |
| `stateNode` | the DOM node, for elements |
| `flags` | what the commit must do: insert, update, delete |
| `lanes` | which waiting updates it has |
| `alternate` | its partner in the other tree |

The three links turn the tree into a list that a simple loop can walk. After each fiber React can stop, remember where it was and go on later. The stack of function calls could not do that.

### Two trees

React keeps two trees. The **current** tree describes what is on the screen. During rendering, React builds the **work in progress** tree beside it. When everything is ready, the commit makes the second tree the current one. If the work is no longer needed, React simply drops it. The screen never showed anything of it.

### Priorities: lanes

Not all updates are equally urgent. A typed letter should appear at once, and a filtered list may come a moment later. React gives each update a priority, called a **lane**. The lanes are bits in a number, so that React can combine and compare them quickly.

- A click or a key press is synchronous. React finishes it without a pause.
- Updates from a timer or a network answer have the default priority.
- Updates in a **transition** have a low priority. React works on them in slices of a few milliseconds and gives the browser a turn in between.

If an urgent update arrives during a transition, React puts the unfinished tree aside, does the urgent work first, and then starts the transition again with the new state. This ability is called **concurrent rendering**. It is not parallel. There is still one thread. React takes turns.

One consequence concerns outside data. If a component reads a changing global variable, and React pauses in the middle of a render, one part of the page may show the old value and another the new one. This is called **tearing**. `useSyncExternalStore` exists to prevent it.

### How hooks are stored

The hooks of a component form a linked list in its fiber. There are no names, only the order. The following program has the same idea with an array. It is a model, not the real code.

```javascript
let hooks = [];
let index = 0;

function useState(initial) {
  const place = index++;
  if (!(place in hooks)) hooks[place] = { value: initial, queue: [] };
  const hook = hooks[place];
  for (const change of hook.queue) {
    hook.value = typeof change === "function" ? change(hook.value) : change;
  }
  hook.queue = [];
  const setState = (change) => hook.queue.push(change);
  return [hook.value, setState];
}

function useMemo(calculate, deps) {
  const place = index++;
  const old = hooks[place];
  const same = old && deps.every((dep, i) => Object.is(dep, old.deps[i]));
  if (same) return old.value;
  hooks[place] = { value: calculate(), deps };
  return hooks[place].value;
}

function render(component) {
  index = 0;
  return component();
}

function Cart() {
  const [count, setCount] = useState(1);
  const [name] = useState("tea");
  const label = useMemo(() => {
    console.log("calculate label");
    return name.toUpperCase();
  }, [name]);
  return { text: `${count} ${label}`, setCount };
}

let view = render(Cart);
console.log(view.text);
view.setCount((c) => c + 1);
view.setCount((c) => c + 1);
view = render(Cart);
console.log(view.text);
```

Output:
```text
calculate label
1 TEA
3 TEA
```

You can see several rules in it.

- `index` starts at 0 on each render, and each hook takes the next place. Skip one, and all others read the wrong place. This is the rule about the order of hooks.
- The setter puts a change into a queue. The value changes only on the next render, when the queue is worked off. This is why `count` stays the same in the running render.
- Updater functions get the result of the one before.
- `useMemo` compares each dependency with `Object.is` and runs the function only if one differs.

Real React stores this per fiber, so two `Cart` components have two lists. It also plans the next render by itself after a setter is called.

### Skipping work

When React reaches a fiber on its way, it asks: are the props the same object, is there no waiting update, and did no context that it reads change? If all are true, React reuses the old result. It also looks at `childLanes`, a summary of waiting updates further down. If there are none, it skips the whole subtree. So a state change low in the tree is cheap, even in a very large app.

### What you take from this

You will not work with fibers yourself. Internal fields change between versions, so never read them in your code. But the model explains the behavior: why components must be pure, why hooks need a fixed order, why state is a snapshot, why transitions keep a page usable, and why state low in the tree is fast.

### Exercise

In the program above, change `Cart` so that the second hook is called only when `count` is below 2: `const name = count < 2 ? useState("tea")[0] : "tea";`. Say what the second render does before you run it.

### Solution

In the first render, place 0 is the count, place 1 the name and place 2 the memo. In the second render, `count` is 3 and the name takes no place. So `useMemo` gets place 1, where the state object of the name lives. It reads `old.deps`, which is `undefined`, and the program stops with a `TypeError`. Real React checks the hooks on each render and stops with a clear message about a changed order or number.

### Key points

- A fiber is the lasting record of a component or element, linked to its parent, child and sibling.
- React prepares a second tree and swaps it in one commit.
- Lanes are priorities. Transitions can be interrupted by urgent updates.
- Hooks are a list in the fiber, found by the order of the calls.
- React skips a subtree without new props, updates or context changes.

### Questions

Question: What is React Fiber, and which problem did it solve?
Answer: It is the architecture in which React represents its tree as linked objects and walks them in its own loop. The old recursive walk could not stop. With fibers, React can pause, give urgent updates priority, reuse work or drop it.

Question: What does concurrent rendering mean? Are components rendered in parallel?
Answer: No, there is one thread. It means that React can interrupt a render that is not urgent, handle an urgent update and return to it later or start it again. The unfinished tree is never visible.

Question: How does React know which useState belongs to which value?
Answer: By the order of the calls. Each fiber has a list of hook records, and each call takes the next one. This is the reason why hooks cannot be called in conditions or loops.

Question: What is tearing, and how do you avoid it?
Answer: During an interruptible render, an outside value can change, so that two parts of the page show different versions of it. useSyncExternalStore lets React check the snapshot and render again synchronously if it changed. State managed by React does not have this problem.
