---
title: The basics
level: basic
---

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

### Key points

- Atoms are stored in a limited table and are never freed.

### Questions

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

### Key points

- The call to itself is a tail call, meaning nothing is left to do after it.

### Questions

Question: Why can an Erlang server process call itself forever without running out of stack?
Answer: The call to itself is a tail call, meaning nothing is left to do after it. Erlang reuses the same stack space for it, so the stack does not grow.
