---
title: Interview preparation
level: advanced
---

## Tricky cases and scenario questions
Interviews for Erlang are often about systems and less about syntax. Expect questions such as "what happens if this process dies here?". The interviewer wants to see that you think in processes, messages and failures.

### How each area is asked

| Area | First question | What follows |
|---|---|---|
| Language | what does `=` do? | what is a tail call? |
| Data | list or binary for text? | why does memory stay high? |
| Processes | how does `receive` choose? | what does a long mailbox cost? |
| Failure | link or monitor? | who restarts it, and what is lost? |
| OTP | what runs in the caller, what in the server? | how do you answer later? |
| Operation | how do you find a slow process? | how do you upgrade? |

### Cases that surprise people

Guess each line before you look.

```erlang
-module(main).
-export([main/1]).

main(_) ->
    io:format("~p~n", [[72, 105]]),
    io:format("~p ~p~n", [1 == 1.0, 1 =:= 1.0]),
    io:format("~p~n", [lists:sort([b, 3, "a", {x}, 1])]),
    io:format("~p~n", [10 / 5]),
    io:format("~p~n", [length("abc")]),
    io:format("~w~n", [[1, 2] ++ [3] -- [1]]).
```

Output:
```text
"Hi"
true false
[1,3,b,{x},"a"]
2.0
3
[1,2,3]
```

- A list of printable numbers is shown as text by `~p`.
- All values can be compared. The order of types is: number, atom, reference, fun, port, pid, tuple, map, list, bitstring. So a comparison such as `undefined > 5` is true and can hide a mistake.
- `/` always gives a float.
- `++` and `--` group from the right. So this is `[1, 2] ++ ([3] -- [1])`. Use brackets.

Some more that are often asked in words:

- `{ok, X} = f(), {ok, X} = g()` compares both results, because `X` has a value in the second match.
- `spawn(fun() -> foo() end)` returns a pid even if the function fails at once.
- `if` without a true branch is an error and not "do nothing".

### A coding task

"Count equal neighbors in a list." Say the plan: carry the current item and its count, and put out a pair when a different item comes.

```erlang
-module(main).
-export([main/1]).

runs([]) -> [];
runs([First | Rest]) -> runs(Rest, First, 1).

runs([Same | Rest], Same, Count) -> runs(Rest, Same, Count + 1);
runs([Other | Rest], Item, Count) -> [{Item, Count} | runs(Rest, Other, 1)];
runs([], Item, Count) -> [{Item, Count}].

main(_) ->
    io:format("~p~n", [runs([a, a, b, c, c, c])]),
    io:format("~p~n", [runs([])]).
```

Output:
```text
[{a,2},{b,1},{c,3}]
[]
```

`runs([Same | Rest], Same, Count)` uses the same variable twice, so it fits only if the item is equal to the current one. Mention that the second clause is not a tail call, and that this is fine for normal lists. If asked, turn it into one with an accumulator and `lists:reverse`.

### A plan for design questions

1. Which activities go on at the same time? Each gets a process.
2. What does each process know, and what is lost if it ends?
3. Who starts and restarts it?
4. Where can work pile up, and what sets the limit?
5. What happens if the network or a node fails?

Draw the supervision tree while you talk. It answers questions two and three with one picture.

### Say what you would measure

Many questions end with "and how would you know?". Have an answer ready for each part of a design: the length of a queue, the number of restarts, the time a call takes, the memory by type. Name the tool too, such as `observer` during development, and `recon` or metrics in production. If you have run an Erlang or Elixir system yourself, tell one short story: what you saw, what you guessed, how you checked it, and what you changed. A real mistake with a clear lesson is worth more than a list of functions.

### Exercise

A server accepts sensor readings from 20000 devices, each over its own connection. A dashboard shows the last value of each device. Describe the processes, the data and the failures.

### Solution

One process per connection reads and checks the values. A crash or a bad message affects one device. The process writes the last value to a public ETS table with the device id as the key, so there is no central server that could become a queue. A small, separate process owns the table. The dashboard reads the table directly. A supervisor with `temporary` children holds the connection processes, since devices connect again by themselves. If the history is needed, each process sends its values to a few writers, which save them to a database in groups. A limit on new connections per second protects the start, when all devices return at once.

### Key points

- Think in processes, messages and failures, and say who restarts what.
- Values of different types can be compared, which can hide mistakes.
- `++` and `--` group from the right.
- Every mailbox needs a limit somewhere before it.

### Questions

Question: Why did messaging and telephone companies choose Erlang?
Answer: One cheap process per user or call fits the problem directly. Failures stay in one process, supervisors repair them, and fair scheduling keeps answers steady under load. Code can be replaced without stopping, and nodes can talk to each other with the same messages.

Question: A gen_server crashes every night at the same time, and the supervisor restarts it. Users notice nothing. Do you act?
Answer: Yes. The restart hides the symptom, but state is lost each time, and the cause may grow. I read the crash report for the reason, the last message and the state. A fixed time points to a scheduled job or a daily input. I reproduce it in a test with that message, fix it, and add a metric for restarts.

Question: How would you limit how many requests per second a client can make?
Answer: Keep a counter per client and second in an ETS table and raise it with update_counter, which is safe between processes. If the number is over the limit, answer "too many requests". A process removes old rows from time to time. With several nodes, each node either gets a share of the limit, or the counter lives in a shared store.

Question: A mailbox of one process holds two million messages. The node is still running. What do you do now, and what later?
Answer: Now I find out what the process waits for, with process_info for its current function and a look at the first messages. If it hangs on a slow outside call, I fix that or restart the process, which drops its messages, if losing them is acceptable. Later I change the design: callers use call, slow work goes to a pool of workers, and an alarm watches the queue length.

Question: Compare Erlang's processes with threads and locks in Java.
Answer: Threads share memory, so each shared value needs protection, and one mistake can damage the whole program. Erlang processes share nothing and send copies, so there are no locks, and a failure stays local. Copying costs time, and a central process can become a queue. Java's virtual threads make threads cheap too, but the memory is still shared.

Question: When is Erlang the wrong tool?
Answer: For heavy calculation on numbers, for programs where many tasks must change one large structure, for desktop applications, and when the team has nobody to run OTP systems. A common solution is to keep Erlang for the connections and the coordination, and to give heavy work to a service in another language.
