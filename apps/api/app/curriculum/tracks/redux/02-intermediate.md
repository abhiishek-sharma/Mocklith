---
title: Going further
level: intermediate
---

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

### Key points

- Requests can finish in a different order than they started.

### Questions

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

### Key points

- The mutation probably does not invalidate the tag that the list query provides.

### Questions

Question: After you add a task, the list does not show it until you reload the page. What is probably missing?
Answer: The mutation probably does not invalidate the tag that the list query provides. With matching tags, RTK Query loads the active list again after the change.
