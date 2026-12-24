---
title: First steps in Erlang
level: basic
---

## The shell and your first module
Erlang was made for telephone systems: many calls at the same time, updates without a break, and no failure that stops everything. The same needs exist today in chat, payments and message brokers. Erlang is a small language. Its strength is the virtual machine, called the **BEAM**, and **OTP**, the libraries that come with it.

### The shell

Install Erlang/OTP and start the shell with `erl`. Each expression ends with a dot.

```text
1> 2 + 3 * 4.
14
2> Name = "Mina".
"Mina"
3> string:uppercase(Name).
"MINA"
4> q().
ok
```

The dot is easy to forget. Without it, the shell waits for more. `f()` forgets all variables, `c(shop)` compiles the module in `shop.erl` and loads it, and `q()` ends the shell.

### A module

All functions live in modules. A file holds one module with the same name as the file. Save this as `main.erl`:

```erlang
-module(main).
-export([main/1]).

greet(Name) ->
    "Hello, " ++ Name.

main(_) ->
    io:format("~s~n", [greet("Mina")]),
    io:format("~p~n", [2 + 3 * 4]),
    io:format("~p ~p~n", [7 div 2, 7 rem 2]).
```

Output:
```text
Hello, Mina
14
3 1
```

- Lines that start with `-` are **attributes** of the module. `-export` lists the functions that others may call. `main/1` means the function `main` with one parameter. This number is the **arity**, and functions with the same name and another arity are different functions.
- Variables start with a capital letter: `Name`. Names with a small letter are function names or atoms.
- `,` separates steps, and the last one gives the result of the function. `.` ends the function. There is no `return`.
- A function from another module is called with a colon: `io:format`.
- `_` is a parameter that you do not use.

Run it with `escript main.erl`. This starts a file as a script and calls `main/1` with the list of arguments. In a project you compile with a build tool instead, as a later chapter shows.

### Printing

`io:format(Text, List)` fills places in the text with values from the list. The list is needed even for one value.

| Place | Shows |
|---|---|
| `~p` | any value in readable form, with line breaks if it is long |
| `~w` | any value, plain, lists of numbers as numbers |
| `~s` | text |
| `~ts` | text with characters outside Latin-1 |
| `~.2f` | a float with two decimals |
| `~b` | a whole number |
| `~n` | a new line |

If the number of places and values differ, you get a `badarg` error. Check the list first.

### Numbers and comparing

Whole numbers have no upper limit. `/` always gives a float. `div` and `rem` work on whole numbers.

| Operator | Meaning |
|---|---|
| `==`, `/=` | equal, not equal, and `1 == 1.0` is true |
| `=:=`, `=/=` | exactly equal, and `1 =:= 1.0` is false |
| `<`, `>`, `>=`, `=<` | order. Note `=<` for "less or equal" |
| `andalso`, `orelse`, `not` | logic that stops as soon as the result is known |

Use `=:=` by default. It says what you mean and is a little faster.

### Reading error messages

A typical first error is "variable 'name' is unbound" for a name that you wrote with a capital by mistake, or "function foo/2 undefined". Read the arity in the message: often you passed one argument too few. "syntax error before: ..." usually means that the line above ends with the wrong sign, a dot in place of a comma or a missing comma.

### Exercise

Write a function `label(Name, Count)` that prints `4 x pen` for `"pen"` and 4. Call it from `main`.

### Solution

```erlang
-module(main).
-export([main/1]).

label(Name, Count) ->
    io:format("~b x ~s~n", [Count, Name]).

main(_) ->
    label("pen", 4),
    label("cup", 1).
```

Output:
```text
4 x pen
1 x cup
```

The values in the list have the same order as the places in the text.

### Key points

- Expressions in the shell end with a dot.
- Variables start with a capital letter, and atoms and functions with a small one.
- A comma separates steps, and a dot ends the function.
- Name and arity together identify a function.

### Questions

Question: What does -export([start/0, add/2]) do?
Answer: It makes two functions callable from other modules: start without parameters and add with two. All other functions of the module stay private.

Question: What is the difference between == and =:=?
Answer: == compares numbers by value, so 1 == 1.0 is true. =:= also compares the type, so 1 =:= 1.0 is false. Use =:= unless you really want to mix whole numbers and floats.

Question: What kind of system is Erlang made for?
Answer: Systems with very many activities at the same time that must stay available, such as telephone exchanges, chat servers and message brokers. Processes are cheap, failures stay local, and code can be replaced while the system runs.

## Atoms, tuples and pattern matching
Most Erlang code asks one question: what shape does this value have? The answer picks the next step. The tool for this is pattern matching.

### Atoms

An **atom** is a name that stands for itself, such as `ok`, `error` or `timeout`. It has no other value. Atoms are compared very fast and make results readable. `true` and `false` are atoms too. An atom with spaces or a capital letter needs single quotes: `'DOWN'`.

Atoms are kept in a table with a fixed limit and are never removed. So do not turn text from users into atoms with `list_to_atom`. Enough different values would fill the table and stop the whole virtual machine. `list_to_existing_atom` is safe.

### Tuples

A **tuple** groups a fixed number of values: `{pen, 20}`. By habit, the first element is an atom that says what the tuple is. Functions that can fail return `{ok, Value}` or `{error, Reason}`.

### The match

A variable gets a value once. After that, `=` checks for a match instead of assigning again. So `X = 1, X = 2` fails with a `badmatch` error. If both sides have the same shape, the free variables on the left take their values from the right.

```erlang
-module(main).
-export([main/1]).

describe({ok, Value}) -> io_lib:format("value ~p", [Value]);
describe({error, Reason}) -> io_lib:format("failed: ~p", [Reason]).

main(_) ->
    io:format("~s~n", [describe({ok, 42})]),
    io:format("~s~n", [describe({error, timeout})]),
    {ok, {Name, Age}} = {ok, {"Mina", 31}},
    io:format("~s is ~p~n", [Name, Age]).
```

Output:
```text
value 42
failed: timeout
Mina is 31
```

`describe` has two **clauses**, separated by `;`, with a dot after the last. Erlang picks the first clause whose pattern fits. If none fits, you get a `function_clause` error. `io_lib:format` works like `io:format` but returns the text.

### Say what you expect

`{ok, File} = file:open("a.txt", [read])` means "this must work". If the file is missing, the process stops at this line, and the error shows the real value: `{badmatch, {error, enoent}}`. This is good style when you cannot go on without the file. If a missing file is normal, use `case` and handle both results.

### Patterns can use known values

If a variable already has a value, a pattern compares with it. The same variable twice in one pattern means "equal".

```erlang
-module(main).
-export([main/1]).

where({0, 0}) -> origin;
where({X, X}) -> diagonal;
where({_, _}) -> somewhere.

main(_) ->
    io:format("~p ~p ~p~n", [where({0, 0}), where({4, 4}), where({4, 5})]).
```

Output:
```text
origin diagonal somewhere
```

`_` matches anything and keeps nothing. A name that starts with an underscore, such as `_Reason`, does the same for the reader's benefit: it tells what is ignored. Without the underscore, the compiler warns that the variable is unused.

This has a trap. In `case X of Limit -> ... end`, the variable `Limit` is compared if it already has a value, and gets one if it has not. So read upwards from a pattern to see which variables are known. In a `fun`, the parameters are always new and hide outer variables, and the compiler warns about that.

### Why single assignment helps

A variable that never changes can be read without asking "and what is it now?". No other process can change your data either. Where other languages change a variable, Erlang code uses a new name, such as `State1` after `State0`, or passes the new value to a function.

### Exercise

Write `area/1` for `{circle, R}`, with 3 in place of pi, and `{rect, A, B}`. Any other value gives `{error, unknown_shape}`.

### Solution

```erlang
-module(main).
-export([main/1]).

area({circle, R}) -> {ok, 3 * R * R};
area({rect, A, B}) -> {ok, A * B};
area(_) -> {error, unknown_shape}.

main(_) ->
    io:format("~p~n", [area({circle, 2})]),
    io:format("~p~n", [area({rect, 2, 3})]),
    io:format("~p~n", [area(line)]).
```

Output:
```text
{ok,12}
{ok,6}
{error,unknown_shape}
```

The atom in front lets one function handle many kinds of values.

### Key points

- `=` is a match, and a variable gets a value only once.
- `{ok, Value}` and `{error, Reason}` are the usual results.
- Atoms are stored in a limited table and are never freed.
- A variable that already has a value is compared, not bound again.

### Questions

Question: Why is it dangerous to turn text from users into new atoms?
Answer: Atoms are stored in a limited table and are never freed. A user who sends many different values can fill it, and then the whole virtual machine stops.

Question: What happens in X = 1, X = 2?
Answer: The second line is a match and not an assignment. X already has the value 1, which does not match 2, so the process fails with a badmatch error.

Question: Why do Erlang programmers write {ok, File} = file:open(...) without handling the error?
Answer: It states that opening must work here. If it does not, the process stops at the exact line with the real reason in the error report, and a supervisor can start it again. For an expected failure they use case.

## Lists and recursion in place of loops
Variables cannot change, so Erlang has no loop with a counter. You repeat with functions that call themselves, with functions from the module `lists`, or with list comprehensions.

### How a list is built

A list is empty, `[]`, or an item in front of another list, `[First | Rest]`. Adding at the front is fast. Adding at the end with `List ++ [X]` copies the whole list. `length(List)` walks through all cells.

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

One clause handles the empty list, and the other handles one item and goes on with the rest. `Total` carries the result so far and is called an **accumulator**.

When the call to itself is the last thing the function does, it is a **tail call**. Erlang then reuses the same stack space, so the function can run forever. That is how server processes stay alive. `First + sum(Rest)` is not a tail call, because the addition comes after it. It works well for normal lists, but it uses stack for each item.

Building a list with an accumulator gives it in reverse order. Finish with `lists:reverse`, which is very fast.

### Comprehensions

`[N * 2 || N <- List, N > 1]` reads as "N times 2, for each N from the list, if N is greater than 1". Several generators make all combinations. A pattern on the left of `<-` also filters: items that do not fit are skipped.

### The module lists

A **fun** is a function as a value: `fun(P) -> P * 2 end`. Many functions in `lists` take one.

```erlang
-module(main).
-export([main/1]).

main(_) ->
    Prices = [5, 12, 40],
    Double = lists:map(fun(P) -> P * 2 end, Prices),
    Large = lists:filter(fun(P) -> P > 10 end, Prices),
    Total = lists:foldl(fun(P, Sum) -> P + Sum end, 0, Prices),
    io:format("~w ~w ~w~n", [Double, Large, Total]),
    Good = [X || {ok, X} <- [{ok, 1}, error, {ok, 3}]],
    io:format("~w~n", [Good]),
    io:format("~w~n", [lists:seq(1, 10, 3)]).
```

Output:
```text
[10,24,80] [12,40] 57
[1,3]
[1,4,7,10]
```

`foldl` goes from left to right and carries a value along. Your fun gets the item first and the value so far second.

| Need | Function |
|---|---|
| sort | `lists:sort/1`, `lists:sort/2` with your own order |
| find by key in tuples | `lists:keyfind(Key, 1, List)` |
| join | `lists:append/1`, `++` |
| test | `lists:member/2`, `lists:any/2`, `lists:all/2` |
| number the items | `lists:enumerate/1` |
| pair two lists | `lists:zip/2` |
| only for effects | `lists:foreach/2` |

### Strings are lists

Text in double quotes is a list of character codes. So `"Hi"` and `[72, 105]` are the same value. `~p` has to guess and shows a list of printable numbers as text. That is why the program above uses `~w`. With `~p`, `[12, 40]` would be printed as `"\f("`. If numbers in a log turn into strange text, this is the reason, and the data is correct.

### Choosing

Use a comprehension to map and filter, `lists:foldl` for one result, and your own recursion when you must stop early or keep several values. Do not call `length(List) > 0` to test for items. Match on `[_ | _]` or compare with `[]`.

### Common slips

- `[1, 2 | 3]` is allowed but is not a proper list, because it does not end with `[]`. Functions such as `length` fail on it. It usually comes from writing `[List | X]` in place of `[X | List]`.
- `lists:foreach` returns `ok` and not the results. Use `lists:map` or a comprehension when you need them.
- A clause for `[]` is missing, and the function fails at the end with `function_clause`. Write the end case first.

### Exercise

Write `max_of/1`, which returns `{ok, Max}` for a list of numbers and `empty` for `[]`. Use an accumulator and not `lists:max`.

### Solution

```erlang
-module(main).
-export([main/1]).

max_of([]) -> empty;
max_of([First | Rest]) -> {ok, max_of(Rest, First)}.

max_of([], Best) -> Best;
max_of([X | Rest], Best) when X > Best -> max_of(Rest, X);
max_of([_ | Rest], Best) -> max_of(Rest, Best).

main(_) ->
    io:format("~p ~p~n", [max_of([3, 9, 4]), max_of([])]).
```

Output:
```text
{ok,9} empty
```

`max_of/1` and `max_of/2` are two functions. The first item is the first best value, so negative numbers work too.

### Key points

- One clause ends the recursion, and one handles an item and the rest.
- A tail call uses no extra stack, so a process can loop forever.
- Add at the front and reverse at the end.
- Strings are lists of numbers, and `~w` shows the numbers.

### Questions

Question: Why can an Erlang server process call itself forever without running out of stack?
Answer: The call to itself is a tail call, meaning nothing is left to do after it. Erlang reuses the same stack space for it, so the stack does not grow.

Question: What is an accumulator?
Answer: An extra parameter that carries the result so far through a recursive function. It allows a tail call. If you build a list with it, the items come out in reverse, so you call lists:reverse at the end.

Question: A log shows "\f(" where you expect two numbers. What happened?
Answer: A string is a list of character codes. ~p saw a list in which every number is a printable character, here 12 and 40, and showed it as text. Print with ~w to see the numbers.

## Funs, guards and choosing
Patterns look at the shape of a value. For conditions such as "less than 5" you need guards, `case` and `if`. And to pass behavior around, you need funs.

### Guards

A **guard** is a condition after `when`. The clause runs only if the pattern fits and the guard is true.

```erlang
-module(main).
-export([main/1]).

fee(Weight) when Weight =< 0 -> {error, bad_weight};
fee(Weight) when Weight =< 5 -> {ok, 40};
fee(Weight) -> {ok, 40 + (Weight - 5) * 8}.

main(_) ->
    io:format("~p ~p ~p~n", [fee(3), fee(8), fee(0)]).
```

Output:
```text
{ok,40} {ok,64} {error,bad_weight}
```

In a guard, a comma means "and", and a semicolon means "or". Only tests without side effects are allowed: comparisons, arithmetic, `is_integer`, `is_list`, `is_map`, `length`, `map_size` and a few more. You cannot call your own functions. If a guard fails with an error, for example `length` of an atom, the clause just does not match.

### case and if

```erlang
-module(main).
-export([main/1]).

describe(Value) ->
    case Value of
        0 -> zero;
        N when is_integer(N), N < 0 -> negative;
        [_ | _] -> list;
        #{name := Name} -> {named, Name};
        _ -> other
    end.

main(_) ->
    Values = [0, -3, [1], #{name => li}, [], x],
    io:format("~p~n", [[describe(V) || V <- Values]]).
```

Output:
```text
[zero,negative,list,{named,li},other,other]
```

`case` compares one value with patterns and ends with `end`. There is a semicolon between the clauses and none after the last. If nothing fits, you get a `case_clause` error. `#{name := Name}` is a pattern for a map, which the next lesson explains.

`if` has only guards and no value to match:

```erlang
Grade = if
    Points >= 90 -> a;
    Points >= 70 -> b;
    true -> c
end
```

One branch must be true, or the process fails. So the last guard is usually `true`. Erlang programmers use `if` rarely. Function clauses and `case` are clearer.

Erlang also has `maybe`, for steps that each may fail:

```erlang
maybe
    {ok, Text} ?= file:read_file(Path),
    {ok, Order} ?= parse(Text),
    save(Order)
end
```

`?=` goes on if the pattern fits. Otherwise the whole block returns the value that did not fit, for example `{error, enoent}`. It is part of the language by default from OTP 27 on.

### Funs

A **fun** can be stored, passed and returned. It keeps the variables that it uses from its surroundings, so it is a **closure**.

```erlang
-module(main).
-export([main/1]).

limiter(Max) ->
    fun(Amount) -> Amount =< Max end.

main(_) ->
    Small = limiter(50),
    Large = limiter(1000),
    io:format("~p ~p~n", [Small(80), Large(80)]),
    io:format("~p~n", [lists:map(fun erlang:abs/1, [-4, 5, -200])]).
```

Output:
```text
false true
[4,5,200]
```

You call a fun like a function, with its variable name. `fun Module:Name/Arity` turns an existing function into a fun, and `fun name/1` does it for a function of the same module. You can also call a function whose name is known only at run time: `apply(Module, Function, Arguments)`, or `Module:Function(X)`. OTP uses this to call the functions of your modules.

### The punctuation

Three signs cause most syntax errors in the beginning.

| Sign | Use |
|---|---|
| `,` | between steps that run one after the other |
| `;` | between alternatives: clauses of a function, `case`, `if`, `fun` |
| `.` | after a complete function or attribute |

Read `,` as "and then", `;` as "or else" and `.` as "done". If you move a clause to the end of a function, change its semicolon to a dot.

### Recursion inside a fun

A fun has no name, so it cannot easily call itself. Give it a name inside: `fun Loop(0) -> done; Loop(N) -> Loop(N - 1) end`. The name `Loop` is known only in the fun. In most cases a normal function of the module is clearer, and it also appears with its name in a stack trace.

### Macros

`-define(LIMIT, 50).` gives a name to a value, and you use it as `?LIMIT`. The compiler replaces it before it reads the code, so it works in guards and patterns too. Use macros for constants and for little else. A function is easier to test, and a debugger can see it.

### Exercise

Write `retry(Fun, Times)`. It calls the fun until it returns `{ok, Value}`, at most `Times` times, and then returns `{error, gave_up}`. Test it with a fun that always returns `error`, and with one that returns `{ok, 5}`.

### Solution

```erlang
-module(main).
-export([main/1]).

retry(_Fun, 0) -> {error, gave_up};
retry(Fun, Times) ->
    case Fun() of
        {ok, Value} -> {ok, Value};
        _ -> retry(Fun, Times - 1)
    end.

main(_) ->
    io:format("~p~n", [retry(fun() -> error end, 3)]),
    io:format("~p~n", [retry(fun() -> {ok, 5} end, 3)]).
```

Output:
```text
{error,gave_up}
{ok,5}
```

`fun() -> error end` returns the atom `error`. It does not raise anything.

### Key points

- In a guard a comma means "and", and a semicolon means "or".
- `case` matches patterns, and `if` has only guards.
- A fun is a value and remembers the variables around it.
- Comma: next step. Semicolon: alternative. Dot: end.

### Questions

Question: Why can you not call your own function in a guard?
Answer: Guards must be fast, always end and have no side effects, because the virtual machine may test many clauses. So only a fixed set of built-in tests is allowed. Compute the value before, or use case on the result of your function.

Question: What happens when no branch of an if is true?
Answer: The process fails with an if_clause error, because an if must give a value. That is why the last branch is often true. If only one condition matters, a case or function clauses are usually clearer.

Question: What is the difference between fun foo/1 and fun shop:foo/1?
Answer: The first refers to a function of the same module and stays bound to the version of the code in which it was made. The second names the module, and each call uses the current version of that module. This matters when code is replaced in a running system.

## Maps, records and binaries
Tuples are good for two or three values. For larger data you need names, and for data from files and networks you need bytes.

### Maps

A **map** stores values by key. Keys are often atoms, but every value can be a key.

```erlang
-module(main).
-export([main/1]).

main(_) ->
    User = #{name => <<"Mina">>, age => 31},
    Older = User#{age := 32},
    #{age := Age} = Older,
    io:format("~p~n", [Age]),
    io:format("~p~n", [maps:get(city, User, unknown)]),
    io:format("~p~n", [lists:sort(maps:keys(User))]).
```

Output:
```text
32
unknown
[age,name]
```

- `=>` adds a key or replaces its value.
- `:=` changes a key that must exist, and fails with `badkey` if it does not. It is also the sign in patterns.
- `maps:get(Key, Map)` fails for a missing key. With a third argument it returns that default, and `maps:find` returns `{ok, Value}` or `error`.

A map has no promised order, so sort when you print or compare lists. Useful functions are `maps:map`, `maps:filter`, `maps:fold`, `maps:merge` and `maps:update_with`. Comprehensions work too: `#{K => V * 2 || K := V <- Map}`.

### Records

A **record** gives names to the fields of a tuple. The compiler turns the names into positions.

```erlang
-module(main).
-export([main/1]).
-record(item, {name, price = 0}).

raise(Extra, #item{price = Price} = Item) ->
    Item#item{price = Price + Extra}.

main(_) ->
    Pen = #item{name = "pen", price = 20},
    New = raise(5, Pen),
    io:format("~p ~p~n", [New#item.name, New#item.price]),
    io:format("~p~n", [Pen]).
```

Output:
```text
"pen" 25
{item,"pen",20}
```

`#item{price = Price} = Item` in the head takes out the price and keeps the whole record. As the last line shows, a record is only a tuple with its name in front. A module that wants to use it needs the same definition, which is why records are put in `.hrl` files and included. When you add a field, all modules must be compiled again.

| Point | Map | Record |
|---|---|---|
| Keys | any, at run time | fixed, at compile time |
| Wrong key | error when it runs | does not compile |
| Sharing with other modules | easy | needs a header file |

By habit, records hold the inner state of a module, and maps go between modules and to the outside.

### Binaries

A **binary** is a row of bytes: `<<"tea">>` or `<<1, 2, 255>>`. Text in a binary needs one byte per character, while a string as a list needs a whole cell for each. So real programs keep text in binaries. For characters outside ASCII write `<<"café"/utf8>>`.

Erlang can take binaries apart with a pattern, down to single bits. Reading a protocol becomes a description of its format:

```erlang
-module(main).
-export([main/1]).

main(_) ->
    Packet = <<"PNG", 1, 2, "data">>,
    <<Kind:3/binary, Number:16, Rest/binary>> = Packet,
    io:format("~s ~p ~s~n", [Kind, Number, Rest]),
    Parts = binary:split(<<"pen;4;20">>, <<";">>, [global]),
    io:format("~p~n", [Parts]).
```

Output:
```text
PNG 258 data
[<<"pen">>,<<"4">>,<<"20">>]
```

`Kind:3/binary` takes three bytes. `Number:16` reads 16 bits as a whole number: 1 times 256 plus 2. `Rest/binary` takes what is left. You can add `little` for the other byte order, `signed`, and sizes that come from an earlier field: `<<Size:8, Body:Size/binary, _/binary>>`.

### Text in practice

The module `string` works with lists and with binaries: `string:trim`, `string:split`, `string:uppercase`, `string:lexemes`. To convert, use `integer_to_binary`, `binary_to_integer`, `atom_to_binary` and `unicode:characters_to_binary`.

To build output, do not join binaries again and again. Many functions accept an **iolist**: a nested list of binaries, strings and bytes, such as `[<<"id=">>, Id, "\n"]`. Files and sockets write it in one go, without a copy in between.

### Converting between forms

`maps:from_list([{pen, 3}])` makes a map from pairs, and `maps:to_list` goes back. Old functions in OTP take options as a list, called a **property list**: `[{port, 8080}, verbose]`, where `verbose` is short for `{verbose, true}`. Read it with `proplists:get_value(port, Options, 80)`.

### Exercise

A message has one byte for the length of a name, the name, and one byte for the age. Write `read/1`. For `<<4, "Mina", 31>>` it returns `{ok, <<"Mina">>, 31}`, and for broken data `error`.

### Solution

```erlang
-module(main).
-export([main/1]).

read(<<Size:8, Name:Size/binary, Age:8>>) -> {ok, Name, Age};
read(_) -> error.

main(_) ->
    io:format("~p~n", [read(<<4, "Mina", 31>>)]),
    io:format("~p~n", [read(<<9, "Mina", 31>>)]).
```

Output:
```text
{ok,<<"Mina">>,31}
error
```

`Size` is read first and used at once in the same pattern. If the length does not fit, the clause does not match.

### Key points

- `=>` sets a key, and `:=` needs an existing key.
- A record is a tuple with names that only the compiler knows.
- Binary patterns describe a format by sizes and types.
- Use binaries for text and iolists for output.

### Questions

Question: When do you use a map and when a record?
Answer: A record fits the internal state of one module: the fields are fixed, and a wrong name does not compile. A map fits data with free or optional keys and data that goes between modules, because no shared header file is needed.

Question: Why are strings as lists a problem for large texts?
Answer: Each character takes a whole list cell, which is many times more than one byte, and finding position n means walking there. A binary holds the bytes in one block and can be shared between processes.

Question: What is an iolist?
Answer: A nested list of binaries, strings and byte values. Output functions accept it directly. You build a message by putting parts into a list, with no copying, and the parts are joined only when they are written.
