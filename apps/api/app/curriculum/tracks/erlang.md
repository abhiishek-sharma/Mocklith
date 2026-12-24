---
title: Erlang
group: languages
summary: Run many isolated processes in systems that must stay up while parts fail.
aliases: Erlang/OTP, Erlang OTP
---

# Basic

## Atoms, tuples and pattern matching
An atom is a name that stands for itself, such as `ok` or `error`. Variables start with a capital letter and get a value once. After that, `=` checks for a match instead of assigning again. Functions often return a tuple with an atom first, like `{ok, Value}`, and you write one clause per shape. Erlang picks the first clause that matches. Atoms are kept in a table with a fixed limit and are never removed, so do not turn text from users into atoms. Enough different values would fill the table and stop the whole virtual machine.

```erlang
-module(main).
-export([main/1]).

describe({ok, Value}) -> io_lib:format("value ~p", [Value]);
describe({error, Reason}) -> io_lib:format("failed: ~p", [Reason]).

main(_) ->
    io:format("~s~n", [describe({ok, 42})]),
    io:format("~s~n", [describe({error, timeout})]).
```

Output:
```text
value 42
failed: timeout
```

Question: Why is it dangerous to turn text from users into new atoms?
Answer: Atoms are stored in a limited table and are never freed. A user who sends many different values can fill it, and then the whole virtual machine stops.

## Recursion in place of loops
Variables cannot change, so Erlang has no loop with a counter. You write a function that calls itself with new arguments, and one clause that ends it. When the call to itself is the last thing the function does, it is a tail call. Erlang then reuses the same stack space, so the function can run forever. That is how server processes stay alive. A running total passed as an argument, called an accumulator, is the usual way to get a tail call. Building a list this way gives it in reverse order, so finish with `lists:reverse`. For common cases use `lists:map` and list comprehensions.

```erlang
-module(main).
-export([main/1]).

sum([], Total) -> Total;
sum([First | Rest], Total) -> sum(Rest, Total + First).

main(_) ->
    io:format("~p~n", [sum([10, 20, 12], 0)]),
    io:format("~p~n", [[N * 2 || N <- [1, 2, 3], N > 1]]).
```

Output:
```text
42
[4,6]
```

Question: Why can an Erlang server process call itself forever without running out of stack?
Answer: The call to itself is a tail call, meaning nothing is left to do after it. Erlang reuses the same stack space for it, so the stack does not grow.

# Intermediate

## Selective receive and the mailbox
Every process has a mailbox. `Pid ! Message` puts a message there and does not wait. `receive` looks through the mailbox in order for the first message that fits one of its patterns, and leaves the others. This is called selective receive, and it lets a process handle an important message first. The cost is the search. If thousands of messages wait and none fits, each `receive` scans them all. Add a clause for unknown messages and an `after` time limit, and watch the queue length of busy processes.

```erlang
-module(main).
-export([main/1]).

main(_) ->
    self() ! {log, "starting"},
    self() ! {urgent, "disk full"},
    receive
        {urgent, Text} -> io:format("urgent: ~s~n", [Text])
    end,
    receive
        {log, Line} -> io:format("log: ~s~n", [Line])
    after 1000 ->
        io:format("nothing else~n")
    end.
```

Output:
```text
urgent: disk full
log: starting
```

Question: How can selective receive make a busy process slow?
Answer: Messages that do not match stay in the mailbox, and each receive scans past them again. With a long queue, every receive does a lot of work, so the process falls further behind.

## Links, monitors and let it crash
Erlang processes share no memory, so one can crash without damaging another. A link joins two processes: when one ends with an error, the other ends too, unless it traps exits and gets a message. A monitor goes one way and only sends a `'DOWN'` message. "Let it crash" means you write the normal path, do not guess at repairs for unexpected states, and leave recovery to a supervisor that restarts the process from a known good state. It does not mean you ignore expected errors. A wrong password is a normal result and should return a value.

```erlang
-module(main).
-export([main/1]).

main(_) ->
    {Pid, Ref} = spawn_monitor(fun() -> exit(bad_input) end),
    receive
        {'DOWN', Ref, process, Pid, Reason} ->
            io:format("worker ended: ~p~n", [Reason])
    end,
    io:format("still running~n").
```

Output:
```text
worker ended: bad_input
still running
```

Question: When would you use a monitor instead of a link?
Answer: Use a monitor when you only want to know that another process ended, without being affected yourself. A link goes both ways, so by default a failure in one ends the other.

# Advanced

## Small heaps and fair scheduling
Each Erlang process has its own heap and its own garbage collection, so one busy process does not pause all the others. The scheduler gives each process a budget of work, counted in reductions, which are roughly function calls. When the budget is used, another process runs. This keeps response times steady under load. Messages are copied between heaps, except large binaries, which are shared and reference counted. That sharing has a trap: a small slice of a big binary keeps the whole one in memory. Native C functions, called NIFs, are not interrupted, so a long one must yield or run on a dirty scheduler.

```erlang
Info = erlang:process_info(Pid, [message_queue_len, memory, reductions]),
io:format("~p~n", [Info]),
Small = binary:copy(binary:part(Packet, 0, 16)).
```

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

Question: You loaded a new version of a module, but a long-running process still behaves the old way. Why?
Answer: The process keeps calling itself with a plain local call, which stays in the old version. It moves to the new code only when it makes a call with the module name in front.
