---
title: The basics
level: basic
---

## Components return a description of the screen
A React component is a function that returns JSX, a syntax that looks like HTML but compiles to plain JavaScript calls. The result is only a description of what the screen should show. React compares it with the previous description and updates the real page for you. You write what the screen should look like for the current data, not the steps to change it. Component names must start with a capital letter, because React treats lowercase tags such as `div` as built-in HTML elements.

```jsx
function Greeting() {
  const name = 'Meera';
  return (
    <section>
      <h1>Hello, {name}</h1>
      <p>You have 3 new messages.</p>
    </section>
  );
}
```

### Key points

- It returns JSX, which describes how the screen should look for the current data.

### Questions

Question: What does a component return, and what does React do with it?
Answer: It returns JSX, which describes how the screen should look for the current data. React compares that description with the previous one and makes the needed changes to the real page.

## Props pass data from parent to child
Props are the inputs of a component. A parent sets them like HTML attributes, and the child receives them as one object. They let you reuse the same component with different data. A child must treat props as read-only. When a child needs to report something, such as a click, the parent passes a function as a prop and the child calls it. Data moves down and events move up, so you can find the owner of any value by following the tree.

```jsx
function PriceTag({ amount, onRemove }) {
  return (
    <div>
      <span>{amount} EUR</span>
      <button onClick={onRemove}>Remove</button>
    </div>
  );
}

function Cart({ item, removeItem }) {
  return <PriceTag amount={item.price} onRemove={() => removeItem(item.id)} />;
}
```

### Key points

- The parent passes a function as a prop and the child calls it.

### Questions

Question: A child component needs to change data that its parent owns. How should it do that?
Answer: The parent passes a function as a prop and the child calls it. The parent then changes its own data, because props are read-only for the child.

## State makes a component remember
State is data that a component keeps between renders. `useState` gives you the current value and a function to change it. Calling that function asks React to run the component again with the new value. A normal variable does not work here, because it is created again on every render and changing it tells React nothing.

The value you read is fixed for one render. If the next value depends on the last one, pass a function to the setter. Never change an object or array in state directly. Make a new one, because React uses the new reference to detect the change.

```jsx
import { useState } from 'react';

function Counter() {
  const [count, setCount] = useState(0);

  function addTwo() {
    setCount((c) => c + 1);
    setCount((c) => c + 1);
  }

  return <button onClick={addTwo}>Count: {count}</button>;
}
```

### Key points

- The value of count is fixed for that render, so both calls ask for the same next value.

### Questions

Question: Why does calling setCount(count + 1) twice in one click add only one?
Answer: The value of count is fixed for that render, so both calls ask for the same next value. Passing a function to the setter works, because each function receives the latest queued value.

## Lists need stable keys
To show a list, you map an array to elements and give each one a `key`. The key tells React which item is which between renders, so it can keep the right state and page element with each item. Use an id that comes from the data. The array index looks fine at first, but when you insert, delete or sort items, the index now points at a different item. Then typed text or a ticked box can appear on the wrong row.

```jsx
function TaskList({ tasks }) {
  return (
    <ul>
      {tasks.map((task) => (
        <li key={task.id}>
          <input type="checkbox" /> {task.title}
        </li>
      ))}
    </ul>
  );
}
```

### Key points

- After sorting, the same index belongs to a different item, so React keeps the old element and its state for the wrong item.

### Questions

Question: What can go wrong if you use the array index as the key in a list that can be sorted?
Answer: After sorting, the same index belongs to a different item, so React keeps the old element and its state for the wrong item. Text in inputs or ticked boxes can then show on the wrong row.
