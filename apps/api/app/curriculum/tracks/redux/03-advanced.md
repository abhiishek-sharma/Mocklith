---
title: In depth
level: advanced
---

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

### Key points

- It probably creates a new array or object on each run, and useSelector compares by reference.

### Questions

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

### Key points

- It stores each item once, so an update cannot leave old copies elsewhere, and lookup by id is fast.

### Questions

Question: What problem does normalized state solve, and when is it not worth the effort?
Answer: It stores each item once, so an update cannot leave old copies elsewhere, and lookup by id is fast. It is not worth it for server data that you only display, where a query cache is simpler.
