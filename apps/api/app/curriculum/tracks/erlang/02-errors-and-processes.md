---
title: Errors, processes and shared data
level: intermediate
---

## Exceptions and what they mean
You have seen `badmatch`, `function_clause` and `badarg`. These are run-time errors, and Erlang has a clear system for them. You should know it well, but write little code that catches errors. The reason comes in the lesson on links.

### Three classes

| Class | Raised by | Meant for |
|---|---|---|
| `error` | the machine, or `error(Reason)` | bugs: this should not happen |
| `throw` | `throw(Term)` | leaving deep code early with a value |
| `exit` | `exit(Reason)` | ending the process |

`try` runs an expression. After `of` you handle the normal value, and after `catch` the exceptions, each with its class.

```erlang
-module(main).
-export([main/1]).

classify(F) ->
    try F() of
        Value -> {ok, Value}
    catch
        throw:Term -> {thrown, Term};
        error:badarith -> {error, bad_math};
        error:Reason -> {error, Reason};
        exit:Reason -> {exit, Reason}
    end.

zero() -> 0.

main(_) ->
    io:format("~p~n", [classify(fun() -> 5 + 1 end)]),
    io:format("~p~n", [classify(fun() -> throw(stop) end)]),
    io:format("~p~n", [classify(fun() -> 1 / zero() end)]),
    io:format("~p~n", [classify(fun() -> exit(done) end)]).
```

Output:
```text
{ok,6}
{thrown,stop}
{error,bad_math}
{exit,done}
```

If you leave out the class, as in `catch Term ->`, only `throw` is caught. To see where an error happened, add a third part: `error:Reason:Stack`. A last part, `after`, runs in every case and closes files or connections:

```erlang
read_first(Path) ->
    {ok, File} = file:open(Path, [read]),
    try
        io:get_line(File, "")
    after
        file:close(File)
    end.
```

You will also see the old form `catch Expression` in older code. It mixes normal values and errors, so do not use it in new code.

### The errors you will meet

| Reason | Usual cause |
|---|---|
| `{badmatch, V}` | the right side of `=` was `V` and did not fit |
| `function_clause` | no clause fits the arguments |
| `{case_clause, V}` | no branch fits `V` |
| `badarg` | wrong argument for a built-in function |
| `badarith` | arithmetic with something that is no number, or a division by zero |
| `undef` | the function does not exist, is not exported or the module is not loaded |
| `{badkey, K}` | the map has no key `K` |
| `{noproc, _}` | a call to a process that is not there |

An error report also shows a **stack trace**: a list of `{Module, Function, Arity, Location}`, with the newest call first. For `function_clause` you see the real arguments in place of the arity. So you can often solve the problem from the log alone.

### Return a value or raise?

- The failure is a normal event, such as a wrong password: return `{error, Reason}`.
- The caller has made a mistake, or the state is broken: raise, or simply let a match fail.
- You check input at the border of the system, and once it is inside you trust it. Do not check the same thing in every function. This is called writing for the good case. The code gets shorter, and errors appear close to their cause.

A function that returns `{ok, Value}` in one case and raises for expected failures in another is hard to use. Choose one way and say it in the documentation.

### Raise with more information

`error({unknown_currency, Code})` tells the reader of a log much more than `error(badarg)`. Any term can be the reason, and a tuple with an atom in front is the usual form. Do not catch an exception only to write it to the log and raise it again. The process that fails is reported anyway, and the same problem would then appear twice. If you must add context, raise a new reason that contains the old one.

> A `try` inside a loop has a cost: a recursive call between `try` and `catch` is not a tail call, because the machine must remember the handler. Put the `try` into a small function of its own, and call the loop outside of it.

### Exercise

Write `to_integer(Text)`, which returns `{ok, N}` for `"42"` and `{error, not_a_number}` for `"4x"`. `list_to_integer` raises `badarg` for bad text.

### Solution

```erlang
-module(main).
-export([main/1]).

to_integer(Text) ->
    try list_to_integer(Text) of
        N -> {ok, N}
    catch
        error:badarg -> {error, not_a_number}
    end.

main(_) ->
    io:format("~p ~p~n", [to_integer("42"), to_integer("4x")]).
```

Output:
```text
{ok,42} {error,not_a_number}
```

Only `badarg` is caught. Another error would be a bug in this function and should be visible.

### Key points

- `error` is for bugs, `throw` for early exits and `exit` for ending a process.
- `catch Term ->` without a class catches only `throw`.
- `after` runs in every case and is the place to close things.
- Return tagged tuples for expected failures.

### Questions

Question: What is the difference between error, exit and throw?
Answer: All three leave the current code. error means a bug and includes a stack trace in the report. exit says that the process should end, with a reason that linked processes see. throw returns a value from deep code to a catch and is a normal, though rare, way of control.

Question: You get undef for a function that you can see in the source file. What do you check?
Answer: The number of arguments, whether the function is exported, whether the newest version is compiled and loaded, and the spelling of the module name. In a release, also whether the application with this module is included.

Question: What does "write for the good case" mean?
Answer: Code states what it expects with patterns and does not check everything again. If something else arrives, the process fails at once with a clear reason, and a supervisor restarts it. Input from outside is checked once at the border.

## Processes, messages and the mailbox
A **process** is a running function with its own memory. It belongs to the virtual machine and not to the operating system. Starting one takes a few microseconds and a few kilobytes, so a system can have hundreds of thousands. In Erlang you use one process for each activity: one per call, per connection, per device.

### Sending and receiving

`spawn(Fun)` starts a process and returns its **pid**, its address. `Pid ! Message` puts a message in the mailbox of that process and does not wait. The message is copied, so the two processes share nothing. `self()` is your own pid.

`receive` looks through the mailbox in order for the first message that fits one of its patterns, and leaves the others. This is called **selective receive**.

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

If nothing fits, the process sleeps and costs no processor time. `after 1000` ends the waiting after 1000 milliseconds. `after 0` only looks at what is already there.

### A process with state

A server is a function that receives a message, answers and calls itself with the new state.

```erlang
-module(main).
-export([main/1]).

loop(Total) ->
    receive
        {add, N} ->
            loop(Total + N);
        {get, From, Ref} ->
            From ! {Ref, Total},
            loop(Total);
        stop ->
            ok
    end.

get_total(Pid) ->
    Ref = make_ref(),
    Pid ! {get, self(), Ref},
    receive
        {Ref, Total} -> Total
    after 1000 ->
        timeout
    end.

main(_) ->
    Pid = spawn(fun() -> loop(0) end),
    Pid ! {add, 5},
    Pid ! {add, 7},
    io:format("~p~n", [get_total(Pid)]),
    Pid ! stop.
```

Output:
```text
12
```

`make_ref()` creates a unique value. The answer carries it back, so the caller takes exactly this answer and not an old one that came too late. This is the pattern behind every call in OTP.

The state is an argument, so no other process can touch it. Messages are handled one by one, which makes locks unnecessary.

### What is guaranteed

- Messages from one process to another arrive in the order of sending.
- Between different senders there is no order.
- Sending to a pid that has ended does not fail. The message is lost. If you need to know, wait for an answer or use a monitor.

### The cost of waiting messages

Selective receive has a price. If thousands of messages wait and none fits, each `receive` looks at all of them. A process that ignores unknown messages gets slower and slower and fills the memory. So add a clause for unknown messages in long-lived loops, and watch the queue length of busy processes. With the pattern above, a fresh reference in every clause, the compiler can skip old messages.

### Names

`register(shop, Pid)` gives a process a name, and then `shop ! Message` works. Names are atoms, so use them for a few fixed processes and never for one per user. For those, keep a map from key to pid, or use a library for process names.

### Do you need a process?

Use a process when something happens at the same time as other things, keeps its own state over time, or must be able to fail alone. Do not use one only to structure code. A module with functions does that. If a caller always waits for the answer and nothing is shared, a normal function call is faster, needs no copy and cannot time out.

### Exercise

Write `pmap(F, Items)`, which calls `F` for each item in its own process and returns the results in the order of the items. `pmap(fun(N) -> N * N end, [1, 2, 3])` gives `[1,4,9]`.

### Solution

```erlang
-module(main).
-export([main/1]).

start(F, Item) ->
    Parent = self(),
    Ref = make_ref(),
    spawn_link(fun() -> Parent ! {Ref, F(Item)} end),
    Ref.

pmap(F, Items) ->
    Refs = [start(F, Item) || Item <- Items],
    [receive {Ref, Result} -> Result end || Ref <- Refs].

main(_) ->
    io:format("~w~n", [pmap(fun(N) -> N * N end, [1, 2, 3])]).
```

Output:
```text
[1,4,9]
```

`Parent` is needed because `self()` inside the fun would be the new process. The results are taken in the order of the references, whichever finishes first.

### Key points

- Processes share nothing, and messages are copied.
- `receive` takes the first message that fits and leaves the rest.
- State is an argument of a loop that ends in a tail call.
- Use a reference to match an answer to its question.

### Questions

Question: How can selective receive make a busy process slow?
Answer: Messages that do not match stay in the mailbox, and each receive scans past them again. With a long queue, every receive does a lot of work, so the process falls further behind.

Question: Why does a request include a reference from make_ref?
Answer: The reference is unique, and the answer brings it back. So the caller can pick the answer to this request, even if a late answer to an older one is still in the mailbox.

Question: What happens if you send a message to a process that has ended?
Answer: Nothing visible: the send succeeds and the message is lost. To notice it, monitor the process or use a call with a time limit. A send to a registered name that does not exist fails with badarg.

## Links, monitors and let it crash
Processes share no memory, so one can crash without damaging another. But the others often need to know. If the process that holds a connection dies, the one that waits for it should not wait forever.

### Links and monitors

- A **link** joins two processes. When one ends with an error, the other ends too, unless it traps exits and gets a message.
- A **monitor** goes one way. It only sends a `'DOWN'` message and changes nothing else.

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

If the process had already ended when you set the monitor, you still get a `'DOWN'` message, with the reason `noproc`. So there is no gap in which you can miss it.

### Trapping exits

A process that calls `process_flag(trap_exit, true)` does not end when a linked process fails. It receives a message in place of the signal.

```erlang
-module(main).
-export([main/1]).

start_worker() ->
    spawn_link(fun() -> exit(no_disk) end).

watch(_Pid, 0) ->
    io:format("giving up~n");
watch(Pid, Left) ->
    receive
        {'EXIT', Pid, Reason} ->
            io:format("ended: ~p~n", [Reason]),
            watch(start_worker(), Left - 1)
    end.

main(_) ->
    process_flag(trap_exit, true),
    watch(start_worker(), 2).
```

Output:
```text
ended: no_disk
ended: no_disk
giving up
```

This small program is already a simple **supervisor**: it starts a worker, sees it fail and starts it again, but not forever. OTP has a complete one, and you will use that.

### Exit reasons

| Reason | Effect on linked processes |
|---|---|
| `normal` | none, the work is done |
| anything else | they end too, or get `{'EXIT', Pid, Reason}` if they trap exits |
| `kill`, sent with `exit(Pid, kill)` | that process ends at once and cannot trap it; its links see `killed` |

`exit(Reason)` ends your own process. `exit(Pid, Reason)` sends a signal to another one.

### Let it crash

**Let it crash** is the best known idea of Erlang. You write the normal path, do not guess at repairs for unexpected states, and leave recovery to a supervisor that restarts the process from a known good state.

Why does this work? Most faults in running systems are rare and temporary: a lost connection, a strange message, two events in an unlucky order. A fresh start clears them. Code that tries to handle each one is itself rarely tested and often wrong. And the crash leaves an exact report in the log.

It does not mean that you ignore expected errors. A wrong password is a normal result and should return a value. And a crash must lose only little. So think about what one process is responsible for: one call, one request, one device. If all users were in one process, one bad message would hurt them all.

### Which one to use

- Two processes that make no sense without each other: a link, with `spawn_link`.
- You wait for an answer or use another process for a time: a monitor.
- You are responsible for restarting: a supervisor.

Use `spawn_link` and `spawn_monitor` rather than `spawn` followed by `link`. The process could end between the two calls.

A process started with plain `spawn`, without a link or a monitor, is on its own. If it fails, only the log knows. In a finished system almost every process should be below a supervisor.

### Exercise

Write `run(Fun)`, which runs a fun in its own process and returns `{ok, Value}` or `{failed, Reason}`. A failure must not hurt the caller. Hint: the process can end with `exit({value, Result})`.

### Solution

```erlang
-module(main).
-export([main/1]).

run(Fun) ->
    {Pid, Ref} = spawn_monitor(fun() -> exit({value, Fun()}) end),
    receive
        {'DOWN', Ref, process, Pid, {value, Value}} -> {ok, Value};
        {'DOWN', Ref, process, Pid, Reason} -> {failed, Reason}
    end.

main(_) ->
    io:format("~p~n", [run(fun() -> 6 * 7 end)]),
    io:format("~p~n", [run(fun() -> exit(no_disk) end)]).
```

Output:
```text
{ok,42}
{failed,no_disk}
```

The exit reason carries the result, so one message covers both cases. The caller never waits forever, because a process that ends always sends `'DOWN'`.

### Key points

- A link spreads a failure in both directions, and a monitor only reports it.
- `trap_exit` turns exit signals into messages, mainly for supervisors.
- The reason `normal` does not hurt linked processes.
- Let unexpected errors crash, and return values for expected ones.

### Questions

Question: When would you use a monitor instead of a link?
Answer: Use a monitor when you only want to know that another process ended, without being affected yourself. A link goes both ways, so by default a failure in one ends the other.

Question: Is "let it crash" an excuse for bad error handling?
Answer: No. Expected failures are still handled as values, and input is checked at the border. The idea is for states that nobody planned. There a restart from a known good state, with a clear report, is safer than a guess in rarely tested code.

Question: What is the difference between exit(Pid, shutdown) and exit(Pid, kill)?
Answer: Both send an exit signal. A process that traps exits gets shutdown as a message and can clean up first. kill cannot be trapped, so the process ends at once. Supervisors first send shutdown and use kill only if the child does not stop in time.

## The standard library and ETS tables
You know the language now. Daily work also needs the libraries: text, files, time and a fast way to share data between processes.

### Lists of tuples

Many small tables in Erlang are lists of tuples. The `key` functions in `lists` work with them. The number says which position holds the key, and positions start at 1.

```erlang
-module(main).
-export([main/1]).

count(Text) ->
    Add = fun(Word, Map) ->
        maps:update_with(Word, fun(N) -> N + 1 end, 1, Map)
    end,
    lists:foldl(Add, #{}, string:lexemes(Text, " ")).

main(_) ->
    Stock = [{pen, 3}, {cup, 9}, {ink, 5}],
    io:format("~p~n", [lists:keyfind(cup, 1, Stock)]),
    io:format("~p~n", [lists:keysort(2, Stock)]),
    io:format("~p~n", [lists:sum([N || {_, N} <- Stock])]),
    Words = count("tea or tea or coffee tea"),
    io:format("~p~n", [lists:sort(maps:to_list(Words))]).
```

Output:
```text
{cup,9}
[{pen,3},{ink,5},{cup,9}]
17
[{"coffee",1},{"or",2},{"tea",3}]
```

`keyfind` returns `false` if there is no such tuple. `string:lexemes` splits at any of the given characters. `maps:update_with` changes a value with a fun, or puts in the default, here 1.

### Modules worth knowing

| Module | For |
|---|---|
| `lists`, `maps`, `sets`, `queue` | collections |
| `string`, `binary`, `re`, `unicode` | text, bytes, regular expressions |
| `file`, `filename`, `filelib` | files and paths |
| `io`, `io_lib` | output and formatting |
| `calendar`, `erlang:system_time/1` | dates and time |
| `rand`, `crypto` | random numbers. Use `crypto` for anything secret |
| `json` | JSON, part of OTP from version 27 |
| `gen_tcp`, `ssl`, `httpc` | network, TLS, a simple HTTP client |
| `logger` | log messages with levels |

### Files

`file:read_file(Path)` returns `{ok, Binary}` with the whole file. `file:write_file(Path, Data)` accepts an iolist. For large files, open the file with `[read, binary, read_ahead]` and read line by line with `file:read_line`. An open file is a process that is linked to the one that opened it, so it is closed when that process ends.

### Time

`erlang:system_time(millisecond)` is the clock on the wall, which can jump when the clock is set. `erlang:monotonic_time(millisecond)` only moves forward, so use it to measure how long something takes. `timer:sleep(100)` pauses the process. `erlang:send_after(100, Pid, Message)` sends a message later and does not block.

### ETS

An **ETS** table keeps tuples in memory outside of all processes. Many processes can read it at the same time, with no server in between.

```erlang
-module(main).
-export([main/1]).

main(_) ->
    Table = ets:new(prices, [set, public, {read_concurrency, true}]),
    ets:insert(Table, [{pen, 20}, {cup, 80}, {hat, 80}]),
    io:format("~p~n", [ets:lookup(Table, pen)]),
    io:format("~p~n", [ets:lookup(Table, ink)]),
    io:format("~p~n", [ets:update_counter(Table, pen, 5)]),
    Names = [Name || [Name] <- ets:match(Table, {'$1', 80})],
    io:format("~p~n", [lists:sort(Names)]).
```

Output:
```text
[{pen,20}]
[]
25
[cup,hat]
```

- `set` allows one row per key, `ordered_set` sorts by key, and `bag` allows several rows per key.
- The access is `private`, `protected` (the owner writes and all read, the default) or `public`.
- `lookup` by key is fast. `match`, with `'$1'` for the parts you want, may have to look at every row.
- The table is deleted when the process that made it ends. Let a stable process own it.
- A row is copied out on reading and in on writing.

`dets` stores a similar table in a file, with a limit of 2 GB. **Mnesia** builds on both and adds transactions and copies on several nodes. It is good for small, shared data such as sessions, and hard to run when the network between nodes breaks. For most lasting data, teams use a normal database.

### Finding things in the documentation

The shell can show help: `h(lists, foldl)` prints the documentation of a function in current versions. The names follow patterns. Functions that fail come without a tuple, such as `maps:get/2`, and their careful sisters return a tagged result, such as `maps:find/2`. The collection is the last parameter in most functions of `lists` and `maps`. When you miss a function in one module, look in the related one: work on characters is in `string`, and work on raw bytes is in `binary`.

### Exercise

`Orders` is `[{mina, 30}, {omar, 50}, {mina, 20}]`. Compute the total per name and print the result, sorted by name.

### Solution

```erlang
-module(main).
-export([main/1]).

totals(Orders) ->
    Add = fun({Name, Amount}, Map) ->
        maps:update_with(Name, fun(Sum) -> Sum + Amount end, Amount, Map)
    end,
    lists:sort(maps:to_list(lists:foldl(Add, #{}, Orders))).

main(_) ->
    io:format("~p~n", [totals([{mina, 30}, {omar, 50}, {mina, 20}])]).
```

Output:
```text
[{mina,50},{omar,50}]
```

The default for a new name is the first amount. The fun is used only when the name is already there.

### Key points

- `lists:keyfind` and `lists:keysort` work on lists of tuples.
- Use monotonic time to measure, and system time to show a date.
- ETS lets many processes read shared data without a server.
- A table disappears with the process that owns it.

### Questions

Question: When do you put data into ETS and not into the state of a process?
Answer: When many processes read it often. A process answers one request at a time, so it would become a queue. With ETS the readers look up the row in their own process. Data that only one process uses should stay in its state.

Question: Why should you not measure a duration with system time?
Answer: The system clock can be corrected while your code runs, so the difference can be wrong or even negative. Monotonic time never goes backward and is made for this.

Question: What happens to an ETS table when its owner crashes?
Answer: The table is deleted at once, and all its data is lost. So the owner should be a simple process that does nothing risky, or the table names an heir, which receives it when the owner ends.
