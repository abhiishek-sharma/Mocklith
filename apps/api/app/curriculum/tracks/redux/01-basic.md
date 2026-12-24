---
title: The basics
level: basic
---

## Store, actions and reducers
Redux keeps shared state in one object, the store. You never change it directly. You dispatch an action, a plain object that says what happened. A reducer takes the current state and the action and returns the next state. All changes pass this one path, so you can log them, repeat them and see who caused what. A reducer must be pure: no requests, no random values, no clock. The same input must always give the same result. In React, `useSelector` reads a value and `useDispatch` gives you the function to send actions. Do not put everything in Redux. State used by one component, such as an open menu, belongs in that component.

```tsx
import { useDispatch, useSelector } from 'react-redux';
import { itemAdded } from './cartSlice';

export function AddButton({ id }: { id: string }) {
  const dispatch = useDispatch();
  const count = useSelector((state: RootState) => state.cart.items.length);

  return (
    <button onClick={() => dispatch(itemAdded({ id }))}>
      Add to cart ({count})
    </button>
  );
}
```

### Key points

- A reducer must give the same result for the same input.

### Questions

Question: Why must a reducer not call an API or read the current time?
Answer: A reducer must give the same result for the same input. Only then can you repeat actions, test it easily and trust the history. Requests and times belong in thunks or in the code that creates the action.

## Slices reduce the boilerplate
Redux Toolkit is the standard way to write Redux today. `createSlice` puts the start state, the reducers and their names in one place and creates the action functions for you. Inside a slice you may write code that seems to change the state, such as `state.items.push(item)`. Toolkit uses a library called Immer. It gives you a draft, records your changes and builds a new object from them. This works only inside Toolkit reducers. Either change the draft or return a new value, but not both. `configureStore` joins the slices and adds useful defaults, including checks in development that warn if you change state by mistake.

```typescript
import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';

const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [] as { id: string }[] },
  reducers: {
    itemAdded(state, action: PayloadAction<{ id: string }>) {
      state.items.push(action.payload);
    },
    cartCleared(state) {
      state.items = [];
    },
  },
});

export const { itemAdded, cartCleared } = cartSlice.actions;

export const store = configureStore({
  reducer: { cart: cartSlice.reducer },
});
export type RootState = ReturnType<typeof store.getState>;
```

### Key points

- Immer gives the reducer a draft and not the real state.

### Questions

Question: Redux state must not be changed directly. Why is push allowed inside createSlice?
Answer: Immer gives the reducer a draft and not the real state. It records the changes and creates a new object from them, so the old state stays as it was.
