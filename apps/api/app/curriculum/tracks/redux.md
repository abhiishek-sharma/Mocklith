---
title: Redux Toolkit
group: frameworks
summary: Manage shared app state with slices, selectors, async logic and cached server data.
aliases: Redux, RTK, RTK Query, React Redux
---

# Basic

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

Question: Redux state must not be changed directly. Why is push allowed inside createSlice?
Answer: Immer gives the reducer a draft and not the real state. It records the changes and creates a new object from them, so the old state stays as it was.

# Intermediate

## Async logic with thunks
Reducers cannot wait for a request, so async work happens in a thunk. This is a function that receives `dispatch` and `getState` and sends normal actions when something is known. `createAsyncThunk` does this for you. It sends a pending action at the start, and later a fulfilled or a rejected one. Your slice handles them in `extraReducers`.

Store the state of the request as one field with the values idle, loading, failed and ready. Several booleans can contradict each other. When the user changes the search quickly, an older answer may arrive last. Compare the request id in the state with the one in the action, or cancel the old thunk. A rejected thunk does not throw where you dispatched it, so call `unwrap()` there if you need the error.

```typescript
export const loadOrders = createAsyncThunk('orders/load', async (userId: string) => {
  const res = await fetch(`/api/users/${userId}/orders`);
  if (!res.ok) throw new Error('Could not load the orders');
  return (await res.json()) as Order[];
});

const ordersSlice = createSlice({
  name: 'orders',
  initialState: { list: [] as Order[], status: 'idle', requestId: '' },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadOrders.pending, (state, action) => {
        state.status = 'loading';
        state.requestId = action.meta.requestId;
      })
      .addCase(loadOrders.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) return;
        state.status = 'ready';
        state.list = action.payload;
      })
      .addCase(loadOrders.rejected, (state, action) => {
        if (state.requestId === action.meta.requestId) state.status = 'failed';
      });
  },
});
```

Question: Why does the slice compare the request id before it saves the result?
Answer: Requests can finish in a different order than they started. The check makes sure that an older answer does not overwrite the result of the newest request.

## Server data with RTK Query
Data from a server is different from state your app owns. It is a copy that can become old. If you handle it with your own slices, you write loading flags, caching and refreshing again and again. RTK Query does this. You describe the endpoints, and it creates a hook for each. Components that ask for the same data share one request and one cache entry. The entry is removed some time after the last component stops using it.

Tags keep the cache correct. A query provides a tag, and a mutation that changes the data invalidates it. Active queries with this tag then load again. If a list stays old after a save, a missing tag is the usual reason. Do not copy the result into another slice, because the copy will not be refreshed.

```typescript
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

export const api = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ baseUrl: '/api' }),
  tagTypes: ['Task'],
  endpoints: (build) => ({
    getTasks: build.query<Task[], void>({
      query: () => 'tasks',
      providesTags: ['Task'],
    }),
    addTask: build.mutation<Task, { title: string }>({
      query: (body) => ({ url: 'tasks', method: 'POST', body }),
      invalidatesTags: ['Task'],
    }),
  }),
});

export const { useGetTasksQuery, useAddTaskMutation } = api;
```

Question: After you add a task, the list does not show it until you reload the page. What is probably missing?
Answer: The mutation probably does not invalidate the tag that the list query provides. With matching tags, RTK Query loads the active list again after the change.

# Advanced

## Selectors and needless renders
After each action, `useSelector` runs your selector and compares the result with the last one by reference. If it differs, the component renders. A selector that calls `filter` or `map`, or returns a new object, gives a new reference every time. The component then renders after every action, even an unrelated one. Select small values, or make the selector memoized with `createSelector`. It runs the costly part again only when its inputs have changed, and otherwise returns the same reference.

The input selectors should only read values. If one of them creates a new array, the memory is useless. Keep the state small and derive the rest, so there is nothing to keep in step. For a long list, let each row select its own item by id. A change then renders one row and not the whole list.

```typescript
import { createSelector } from '@reduxjs/toolkit';

const selectTasks = (state: RootState) => state.tasks.items;
const selectFilter = (state: RootState) => state.tasks.filter;

export const selectVisibleTasks = createSelector(
  [selectTasks, selectFilter],
  (tasks, filter) => tasks.filter((t) => filter === 'all' || t.status === filter),
);
```

Question: A component renders after every action, even when its data did not change. What is wrong with its selector?
Answer: It probably creates a new array or object on each run, and useSelector compares by reference. Return an existing value, or use createSelector so the same inputs give the same reference.

## Normalized state and entity adapters
If the same user is stored inside every comment, a changed name must be updated in many places, and one is easily missed. Normalized state stores each item once, in an object with the id as key, and other parts refer to it by id. Finding an item is then fast, and an update touches one place. `createEntityAdapter` gives you this shape with ready functions to add, update and remove items, and selectors to read them.

Do not normalize everything. It pays off for data that is shared and edited in several views. For server data that you only show, the RTK Query cache is simpler. Keep state serializable: no class instances, functions or promises, because they break debugging tools and saving. If you save state in the browser, give it a version, since old saved data must still work after a release.

```typescript
import { createEntityAdapter, createSlice } from '@reduxjs/toolkit';

type User = { id: string; name: string };
const usersAdapter = createEntityAdapter<User>({
  sortComparer: (a, b) => a.name.localeCompare(b.name),
});

const usersSlice = createSlice({
  name: 'users',
  initialState: usersAdapter.getInitialState(),
  reducers: {
    usersReceived: usersAdapter.upsertMany,
    userRenamed: usersAdapter.updateOne,
  },
});

export const { selectById: selectUserById } = usersAdapter.getSelectors(
  (state: RootState) => state.users,
);
```

Question: What problem does normalized state solve, and when is it not worth the effort?
Answer: It stores each item once, so an update cannot leave old copies elsewhere, and lookup by id is fast. It is not worth it for server data that you only display, where a query cache is simpler.
