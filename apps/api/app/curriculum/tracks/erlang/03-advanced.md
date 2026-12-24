---
title: In depth
level: advanced
---

## Small heaps and fair scheduling
Each Erlang process has its own heap and its own garbage collection, so one busy process does not pause all the others. The scheduler gives each process a budget of work, counted in reductions, which are roughly function calls. When the budget is used, another process runs. This keeps response times steady under load. Messages are copied between heaps, except large binaries, which are shared and reference counted. That sharing has a trap: a small slice of a big binary keeps the whole one in memory. Native C functions, called NIFs, are not interrupted, so a long one must yield or run on a dirty scheduler.

```erlang
Info = erlang:process_info(Pid, [message_queue_len, memory, reductions]),
io:format("~p~n", [Info]),
Small = binary:copy(binary:part(Packet, 0, 16)).
```

### Key points

- Erlang code is stopped after its budget of reductions so others can run.

### Questions

Question: Why can a slow native function hurt an Erlang system more than a slow Erlang function?
Answer: Erlang code is stopped after its budget of reductions so others can run. A normal NIF is not interrupted, so it holds a scheduler thread, and other processes wait until it returns.

## Loading new code while running
Erlang can replace a module without stopping the system. The virtual machine keeps two versions of a module, current and old. A process moves to the new version only when it makes a call that includes the module name, such as `?MODULE:loop(State)`. A plain `loop(State)` stays in the version it is running. Before a third version loads, the oldest one is purged, and any process still running it is killed. The state may also need a new shape, which `code_change` handles in OTP behaviours. This is hard to test, so many teams use rolling restarts and keep code loading for systems that cannot drop connections.

```erlang
loop(State) ->
    receive
        {add, N} ->
            loop(State + N);
        upgrade ->
            ?MODULE:loop(State);
        {get, From} ->
            From ! {value, State},
            loop(State)
    end.
```

### Key points

- The process keeps calling itself with a plain local call, which stays in the old version.

### Questions

Question: You loaded a new version of a module, but a long-running process still behaves the old way. Why?
Answer: The process keeps calling itself with a plain local call, which stays in the old version. It moves to the new code only when it makes a call with the module name in front.
