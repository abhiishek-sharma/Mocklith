---
title: Going further
level: intermediate
---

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

### Key points

- Messages that do not match stay in the mailbox, and each receive scans past them again.

### Questions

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

### Key points

- Use a monitor when you only want to know that another process ended, without being affected yourself.

### Questions

Question: When would you use a monitor instead of a link?
Answer: Use a monitor when you only want to know that another process ended, without being affected yourself. A link goes both ways, so by default a failure in one ends the other.
