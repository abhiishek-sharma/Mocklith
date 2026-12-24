---
title: First steps with data and functions
level: basic
---

## Your first Elixir script and IEx
Elixir is a **functional** language: you write functions that turn data into new data. It runs on the **BEAM**, the virtual machine that was made for Erlang and for telephone systems that must not stop. From the BEAM, Elixir gets cheap processes, protection from crashes and a large set of proven libraries. From its own design it gets a friendly syntax and good tools.

### The tools

You install Erlang and Elixir together. A version manager can keep different versions per project. Then you have three commands:

| Command | Use |
|---|---|
| `iex` | an interactive prompt |
| `elixir hello.exs` | run a script |
| `mix` | create, build and test projects |

A file that ends in `.exs` is a script. A file that ends in `.ex` is compiled as part of a project. Save this as `hello.exs` and run it with `elixir hello.exs`:

```elixir
defmodule Greeter do
  def hello(name) do
    "Hello, #{name}"
  end
end

IO.puts(Greeter.hello("Mina"))
IO.puts(2 + 3 * 4)
IO.inspect({"tea", 3, true})
```

Output:
```text
Hello, Mina
14
{"tea", 3, true}
```

- `defmodule` makes a **module**, a named group of functions. All named functions live in a module.
- `def` defines a function. The value of the last expression is the result, and there is no `return`.
- `"#{name}"` puts a value into a text.
- `IO.puts` writes text. `IO.inspect` writes any value in the form in which you would type it, and it returns the value, so you can put it anywhere while you look for a bug.

### Functions have a name and an arity

The number of parameters is called the **arity**, and it is part of the identity of a function. `hello/1` and `hello/2` are two different functions. Documentation and error messages always use this form. When you read "undefined function hello/2", first count your arguments.

```elixir
defmodule Price do
  def with_tax(amount, percent \\ 10) do
    amount + tax(amount, percent)
  end

  defp tax(amount, percent), do: div(amount * percent, 100)
end

IO.puts(Price.with_tax(200))
IO.puts(Price.with_tax(200, 5))

double = fn n -> n * 2 end
add = &(&1 + &2)
IO.puts(double.(21))
IO.puts(add.(1, 2))
```

Output:
```text
220
210
42
3
```

`\\ 10` gives a default value. `defp` makes a private function, which only this module can call. `do: ...` is the short form for one line.

`fn n -> n * 2 end` is a function without a name. You call it with a dot, `double.(21)`. The dot shows that `double` is a variable that holds a function. `&(&1 + &2)` is the short form, in which `&1` is the first argument. `&Price.with_tax/1` turns a named function into a value.

### The basic values

- Integers of any size, `42` or `1_000_000`, and floats, `2.5`.
- `true`, `false` and `nil`. Only `false` and `nil` count as false in a condition.
- **Atoms** such as `:ok`. An atom is a name that stands for itself. `true` and `nil` are atoms too, and so are module names.
- Strings in double quotes.

`7 / 2` is always a float, 3.5. Use `div(7, 2)` and `rem(7, 2)` for whole numbers. `<>` joins two strings. `==` compares values, and `===` also says that 1 and 1.0 are different.

### Work in IEx

In `iex`, `h String.split` shows the documentation, `i value` tells you what a value is, and `v()` gives the last result. `recompile()` loads your changes in a project. Tab completes names. To leave, press Ctrl+C twice. If the prompt shows `...`, it waits for the rest of an expression. Type `#iex:break` to give up on it.

### Exercise

Write a module `Shop` with `label(name, count)`, which returns `"4 x pen"` for `"pen"` and 4. The count is 1 if it is left out.

### Solution

```elixir
defmodule Shop do
  def label(name, count \\ 1), do: "#{count} x #{name}"
end

IO.puts(Shop.label("pen", 4))
IO.puts(Shop.label("cup"))
```

Output:
```text
4 x pen
1 x cup
```

The default creates two functions, `label/1` and `label/2`.

### Key points

- Elixir code runs on the BEAM, the virtual machine of Erlang.
- Named functions live in modules, and name and arity together identify them.
- Call a function that is held in a variable with a dot: `double.(21)`.
- Only `false` and `nil` count as false.

### Questions

Question: What is the relation between Elixir and Erlang?
Answer: Both compile to the same bytecode and run on the same virtual machine, the BEAM. So Elixir can call every Erlang library directly, for example :ets or :crypto. Elixir adds its own syntax, macros and tools such as Mix.

Question: What does hello/2 mean?
Answer: It is the function hello with two parameters. The number is called the arity. Functions with the same name and another arity are different functions.

Question: Why is there a dot in double.(21)?
Answer: double is a variable that holds an anonymous function, and the dot calls it. Without the dot, Elixir looks for a named function double/1. So the two kinds cannot be mixed up.

## Matching with the equals sign
In most languages `=` stores a value in a variable. In Elixir `=` is the **match operator**. It tries to make the left side fit the right side. This idea appears everywhere in the language, so learn it well.

### What a match does

A plain name on the left takes the value. A structure on the left checks the shape and pulls out the parts. If the shapes do not fit, you get a `MatchError`.

```elixir
defmodule Report do
  def describe({:ok, value}), do: "value #{value}"
  def describe({:error, reason}), do: "failed: #{reason}"
end

{:ok, port} = {:ok, 8080}
IO.puts(port)
IO.puts(Report.describe({:ok, 42}))
IO.puts(Report.describe({:error, "timeout"}))
```

Output:
```text
8080
value 42
failed: timeout
```

Look at line 6. The right side is a **tuple**, a small group of values. The left side has the same shape, so `:ok` is compared with `:ok`, and `port` takes 8080.

### Tagged tuples

Functions often return `{:ok, value}` or `{:error, reason}`. The atom in front is a tag that tells you how to read the rest. You can react in two ways:

- `{:ok, text} = File.read("a.txt")` says "this must work". If it does not, the program fails right here with a clear message.
- With several clauses or a `case`, you handle both results.

Many library functions exist in two forms. `File.read` returns a tagged tuple. `File.read!` returns the text or raises an error. Use the form with `!` when a failure is a bug and not a normal event.

### Functions with several clauses

`Report.describe` has two **clauses**. Elixir tries them from top to bottom and runs the first one whose pattern fits. If none fits, you get a `FunctionClauseError`. This replaces many `if` statements, and each clause can be read alone. Put special clauses before general ones.

### Matching in lists and maps

```elixir
[first, second | rest] = [1, 2, 3, 4]
IO.inspect({first, second, rest})

%{name: name, address: %{city: city}} =
  %{name: "Mina", age: 31, address: %{city: "Pune"}}

IO.puts("#{name} lives in #{city}")
```

Output:
```text
{1, 2, [3, 4]}
Mina lives in Pune
```

`[first | rest]` splits a list. A map pattern needs only the keys that you name, and other keys are ignored. So `age` causes no error. The empty map `%{}` matches every map.

### Names can be used again

Elixir lets you bind a name a second time. `x = 1` and then `x = 2` is allowed. The value 1 did not change. The name `x` now stands for another value from this line on. Code that got the old value still has it.

But this causes a typical mistake in patterns. A plain name on the left always takes the new value. To compare with the value that a variable already holds, write the **pin operator** `^`:

```elixir
expected = 200

check = fn
  ^expected -> "as expected"
  other -> "got #{other}"
end

IO.puts(check.(200))
IO.puts(check.(404))
```

Output:
```text
as expected
got 404
```

Without the pin, the first clause would match everything, and `expected` would only be a new name inside it. The compiler then warns about an unused variable. Take that warning seriously.

`_` matches anything and keeps nothing. A name such as `_age` does the same and tells the reader what is ignored. If the same name appears twice in one pattern, both places must be equal: `{a, a}` matches `{1, 1}` and not `{1, 2}`.

### Match in the function head or in the body?

Put a pattern in the head when it decides which clause runs, such as `{:ok, value}` or an empty list. When a pattern only takes out fields that the body needs, a line in the body is often easier to read. A head that takes ten fields out of a nested map hides what really makes the clause special.

### Exercise

Write `Point.where/1` with several clauses. `{0, 0}` gives `"origin"`, `{x, x}` gives `"on the diagonal"`, and anything else `"somewhere"`.

### Solution

```elixir
defmodule Point do
  def where({0, 0}), do: "origin"
  def where({x, x}), do: "on the diagonal"
  def where({_, _}), do: "somewhere"
end

IO.puts(Point.where({0, 0}))
IO.puts(Point.where({4, 4}))
IO.puts(Point.where({4, 5}))
```

Output:
```text
origin
on the diagonal
somewhere
```

The origin also fits the second clause, so it must come first.

### Key points

- `=` matches the left side against the right side.
- A failed match raises a `MatchError`, and this is often what you want.
- Clauses are tried from top to bottom.
- `^name` compares with the value that the name already holds.

### Questions

Question: What happens on the line {:ok, port} = result when result is {:error, "timeout"}?
Answer: The shapes do not match because :ok is not :error, so Elixir raises a MatchError. Use case or several function clauses when an error is a normal result.

Question: What does the pin operator do?
Answer: It uses the current value of a variable inside a pattern. ^id matches only a value equal to id. Without the pin, id would be a new variable that matches anything.

Question: Data in Elixir cannot change, but x = 1 followed by x = 2 works. Is that a contradiction?
Answer: No. The second line binds the name x to another value. The first value is not touched, and any function or process that received it still sees 1. Only the name moves, inside this scope.

Question: When do you use File.read and when File.read!?
Answer: File.read returns a tagged tuple, for cases where a missing file is normal and you handle it. File.read! raises, for files that must be there, such as a template that ships with the program.

## Lists, tuples, maps and strings
A few kinds of data carry almost all Elixir programs. Each has a job that it does well.

### Which one?

| Type | Written | Use it for |
|---|---|---|
| List | `[1, 2, 3]` | many items, read from the front |
| Tuple | `{:ok, 5}` | a fixed, small group with known positions |
| Map | `%{name: "Mina"}` | values by key |
| Keyword list | `[limit: 5, order: :asc]` | options for a function |
| Range | `1..10` | a run of numbers |

A **list** is a chain of cells. Adding at the front, `[0 | list]`, is fast. Adding at the end, `list ++ [4]`, copies the whole chain, and so does asking for the length: it walks all the cells. A **tuple** lies in one block, so `elem(tuple, 1)` is fast, but a change copies all of it.

A **keyword list** is a list of pairs with atoms as keys. `[limit: 5]` is short for `[{:limit, 5}]`. Keys can repeat, and the order is kept. As the last argument of a call, the brackets can be left out: `query(limit: 5)`.

### Maps

```elixir
user = %{name: "Mina", age: 31}
older = %{user | age: 32}

IO.puts(older.age)
IO.inspect(Map.get(user, :city, "unknown"))
IO.inspect(user[:city])
IO.inspect(Map.put(%{}, "tea", 3))
```

Output:
```text
32
"unknown"
nil
%{"tea" => 3}
```

- `user.age` needs the atom key and raises a `KeyError` if it is missing. Use it for keys that must exist.
- `user[:city]` returns `nil` if the key is missing.
- `%{user | age: 32}` changes a key that exists and raises if it does not. This finds spelling mistakes.
- `Map.put` adds or replaces.
- `%{name: ...}` is short for `%{:name => ...}`. Other keys, such as strings, need `=>`.

Data from outside, such as JSON, has string keys. Do not turn unknown strings into atoms with `String.to_atom`. Atoms are never removed from memory, and their number is limited. An attacker who sends many different keys could stop the whole system. `String.to_existing_atom` is safe.

A map has no promised order. Sort the keys when the order matters.

For nested data use `get_in(user, [:address, :city])`, `put_in` and `update_in`, which save you from rebuilding each level by hand.

### Strings are bytes in UTF-8

```elixir
word = "café"
IO.puts(String.length(word))
IO.puts(byte_size(word))
IO.inspect(String.split("a, b,c", ","))
IO.inspect(String.trim("  tea "))
IO.puts(String.replace("2026-03-01", "-", "/"))
```

Output:
```text
4
5
["a", " b", "c"]
"tea"
2026/03/01
```

A string is a **binary**, a row of bytes. The last letter of the word takes two bytes, so the two numbers differ. `byte_size` is instant, while `String.length` must read the text.

You can take a binary apart in a pattern. This is one of the strengths of the BEAM, because network messages and file headers look like this:

```elixir
<<kind::binary-size(3), number::16, rest::binary>> = "PNG" <> <<1, 2>> <> "data"
IO.inspect({kind, number, rest})
```

Output:
```text
{"PNG", 258, "data"}
```

`number::16` reads 16 bits as a whole number: 1 times 256 plus 2.

### Charlists look strange

`'hi'` in single quotes, or `~c"hi"`, is a **charlist**: a list of numbers, one per character. Old Erlang functions use it. A list of small numbers can therefore be shown as text: `[104, 105]` is printed as `~c"hi"`. The data is right, and only the display surprises you.

### Turning one into another

`Map.new(pairs)` makes a map from a list of pairs, and `Map.to_list(map)` goes back. `Tuple.to_list` and `List.to_tuple` convert tuples, and `to_string(5)` makes text. From text to number use `String.to_integer`, which raises for bad text, or `Integer.parse`, which returns the number and the rest, or `:error`. For dates and times there are `Date`, `Time`, `NaiveDateTime` (no time zone) and `DateTime` (with one). `~D[2026-03-01]` writes a date directly.

### Exercise

`line` is `"pen;4;20"`. Turn it into `{"pen", 80}`, the name and the total of count times price, with `String.split`, a match and `String.to_integer`.

### Solution

```elixir
line = "pen;4;20"
[name, count, price] = String.split(line, ";")
total = String.to_integer(count) * String.to_integer(price)
IO.inspect({name, total})
```

Output:
```text
{"pen", 80}
```

The match also checks that there are exactly three parts.

### Key points

- Lists are fast at the front, and tuples are for small fixed groups.
- `map.key` raises for a missing key, and `map[:key]` gives `nil`.
- Never make atoms from input that you do not control.
- Strings are UTF-8 bytes, so length and size can differ.

### Questions

Question: What is the difference between a list and a tuple?
Answer: A list is a chain of cells for any number of items. It is fast at the front and slow by position. A tuple is one block with a fixed number of items, fast to read by position, and it is copied when changed. Tagged results such as {:ok, value} are tuples.

Question: Why is String.to_atom on user input dangerous?
Answer: Atoms live in one table with a fixed limit and are never freed. Many different inputs fill the table, and then the whole virtual machine stops. Keep strings as keys, or use String.to_existing_atom.

Question: IO.inspect([72, 105]) prints ~c"Hi". Is this a bug?
Answer: No. A charlist is a list of character codes, and all these numbers are printable characters, so inspect shows them as text. The value is still the same list. You can pass charlists: :as_lists to see the numbers.

## Immutable data, the pipe and Enum
Data in Elixir never changes. A function such as `Map.put` returns a new map and leaves the old one as it was. The new map shares most of its memory with the old one, so this is cheap. Because of this, you write a program as a series of steps that turn data into new data.

### The pipe

`|>` passes the result of one step as the **first argument** of the next, so the steps read from top to bottom.

```elixir
cart = %{items: ["pen"], total: 2}
Map.put(cart, :total, 99)
IO.puts(cart.total)

[5, 12, 40]
|> Enum.filter(fn price -> price > 10 end)
|> Enum.map(fn price -> price * 2 end)
|> Enum.sum()
|> IO.puts()
```

Output:
```text
2
104
```

The second line has no effect. It makes a new map, and nobody keeps it. This is the most common beginner mistake. Bind the result to a name.

A pipe makes sense for two or more steps. For one step, `Enum.sum(prices)` is clearer. Your own functions fit into pipes if the main data is their first parameter.

### Enum

The module `Enum` works with lists, maps, ranges and other collections. A map is seen as pairs `{key, value}`.

```elixir
sales = [
  %{city: "Pune", amount: 30},
  %{city: "Delhi", amount: 50},
  %{city: "Pune", amount: 20}
]

sales
|> Enum.group_by(& &1.city, & &1.amount)
|> Enum.map(fn {city, amounts} -> {city, Enum.sum(amounts)} end)
|> Enum.sort()
|> IO.inspect()

IO.inspect(Enum.max_by(sales, & &1.amount).city)
IO.inspect(Enum.reduce(sales, 0, fn sale, total -> total + sale.amount end))
```

Output:
```text
[{"Delhi", 50}, {"Pune", 50}]
"Delhi"
100
```

`Enum.reduce` is the general tool. It goes through the items and carries a value along, here `total`, which is called the **accumulator**. Your function gets the item first and the accumulator second. Nearly every other function in `Enum` could be written with it.

| Need | Function |
|---|---|
| change each item | `map`, `flat_map` |
| keep some | `filter`, `reject`, `uniq`, `take_while` |
| find one | `find`, `any?`, `all?`, `member?` |
| count | `count`, `frequencies`, `frequencies_by` |
| arrange | `sort_by`, `group_by`, `chunk_every`, `zip`, `with_index` |
| to one text | `join`, `map_join` |
| to a collection | `into`, `Map.new` |

### Comprehensions

`for` builds a collection from others. It can filter, match and combine.

```elixir
IO.inspect(for n <- 1..10, rem(n, 2) == 0, do: n * n)
IO.inspect(for size <- ["S", "M"], color <- ["red"], do: "#{size}-#{color}")
IO.inspect(for {:ok, n} <- [{:ok, 1}, :error, {:ok, 3}], do: n)
IO.inspect(for {name, n} <- %{"pen" => 2}, into: %{}, do: {name, n * 10})
```

Output:
```text
[4, 16, 36, 64, 100]
["S-red", "M-red"]
[1, 3]
%{"pen" => 20}
```

This is not a loop that changes variables. If an item does not fit the pattern, it is skipped, as with `:error` in the third line.

### Streams do the work later

Each `Enum` step builds a whole new list. A **stream** only remembers the steps and runs them item by item when an `Enum` function asks for results. Use `Stream` for large files, for data without an end, or when you need only the first few results.

```elixir
1..1_000_000
|> Stream.map(&(&1 * &1))
|> Stream.filter(&(rem(&1, 2) == 1))
|> Enum.take(3)
|> IO.inspect()
```

Output:
```text
[1, 9, 25]
```

Only five numbers were squared. `File.stream!("big.log")` reads a file line by line in the same way. For small lists, `Enum` is faster and simpler.

### Each step costs a pass

A pipe with five `Enum` steps goes through the data five times and builds four lists that are thrown away. For some hundreds of items this does not matter, and clear steps are worth more. For large lists there are combined functions, such as `Enum.flat_map`, `Enum.map_join`, `Enum.sum_by` and `Enum.reduce`, or one `for` with a filter.

### Reading a longer pipe

When a pipe gets hard to follow, stop in the middle and give the value a name, such as `paid_orders = ...`. A pipe should have one kind of data flowing through it. If a step turns the value into something quite different, for example from a list of orders into a connection to a file, end the pipe there. Avoid starting a pipe with a function call that has several arguments, and avoid pipes inside pipes. To look at the data between two steps, add `|> IO.inspect()` as a line of its own and delete it afterwards.

### Exercise

Find the most frequent word in `"tea or tea or coffee tea"`, together with its count.

### Solution

```elixir
"tea or tea or coffee tea"
|> String.split()
|> Enum.frequencies()
|> Enum.max_by(fn {_word, count} -> count end)
|> IO.inspect()
```

Output:
```text
{"tea", 3}
```

`Enum.frequencies` returns a map from each word to its count.

### Key points

- Data never changes, so use the returned value.
- `|>` passes the value on as the first argument.
- `Enum.reduce` is the general tool, with the accumulator as second parameter.
- `Stream` delays the work, for large or endless data.

### Questions

Question: You call Map.put(cart, :total, 99) and the total in cart does not change. Why?
Answer: Data is immutable, so Map.put returns a new map and leaves the old one alone. You must use the returned map, for example by binding it to a name.

Question: What is the difference between Enum and Stream?
Answer: Enum does the work at once and builds a list at each step. Stream only describes the steps, and they run item by item when an Enum function asks for the result. Stream is right for large files and endless data, and Enum is faster for small lists.

Question: You need a total and change a variable inside for or Enum.each, but it stays 0 afterwards. Why?
Answer: A binding inside the function is a new name in its own scope, so the outer one is not touched. Use Enum.reduce, which carries the total from item to item and returns it.

## Choosing and repeating
Elixir has no `return`, no `break` and no loop with a counter. Instead, you choose with patterns, and you repeat with `Enum` or with recursion.

### Clauses with guards

A **guard** is an extra condition after `when`. The clause runs only if the pattern fits and the guard is true.

```elixir
defmodule Shipping do
  def fee(weight) when weight <= 0, do: {:error, :bad_weight}
  def fee(weight) when weight <= 5, do: {:ok, 40}
  def fee(weight), do: {:ok, 40 + (weight - 5) * 8}
end

IO.inspect(Shipping.fee(3))
IO.inspect(Shipping.fee(8))
IO.inspect(Shipping.fee(0))
```

Output:
```text
{:ok, 40}
{:ok, 64}
{:error, :bad_weight}
```

Only some functions are allowed in guards: comparisons, arithmetic, `is_integer`, `is_binary`, `is_map`, `map_size`, `in` and a few more. If a guard raises an error, the clause simply does not match.

### case, cond and if

- `case` compares one value with several patterns.
- `cond` takes the first condition that is true. Use it when the conditions look at different things.
- `if` is for one yes-or-no question. Without `else`, it gives `nil` when the condition is false.

```elixir
classify = fn value ->
  case value do
    0 -> "zero"
    n when is_integer(n) and n < 0 -> "negative"
    [_ | _] -> "list with items"
    %{name: name} -> "map of #{name}"
    _ -> "other"
  end
end

[0, -3, [1], %{name: "Li", age: 3}, "x"]
|> Enum.map_join(", ", classify)
|> IO.puts()

level = 72

grade =
  cond do
    level >= 90 -> "A"
    level >= 70 -> "B"
    true -> "C"
  end

IO.puts(grade)
```

Output:
```text
zero, negative, list with items, map of Li, other
B
```

If no pattern fits, `case` raises a `CaseClauseError`, and `cond` raises a `CondClauseError`. In `cond`, a last line with `true` catches the rest.

These are expressions. So assign their result, as with `grade`. A name that you bind inside a branch is not visible after it:

```elixir
total = 100
if vip?, do: total = 90
# total is still 100 here
```

Write `total = if vip?, do: 90, else: 100`.

### Recursion

When `Enum` does not fit, a function calls itself. One clause handles the end, and another does one step and goes on with the rest.

```elixir
defmodule Numbers do
  def total(list), do: total(list, 0)

  defp total([], sum), do: sum
  defp total([first | rest], sum), do: total(rest, sum + first)
end

IO.puts(Numbers.total([10, 20, 12]))
```

Output:
```text
42
```

`sum` carries the result so far. The call to itself is the last thing the function does, so this is a **tail call**. The BEAM then uses the same stack space again, and the function can run for any number of steps. If you build a list this way, add each item at the front and finish with `Enum.reverse`.

### and, or, &&, ||

`and`, `or` and `not` need real booleans on the left and raise otherwise. `&&`, `||` and `!` accept anything and treat `nil` and `false` as false. `name || "guest"` gives a default for a missing name. It also replaces `false`, so do not use it for a setting that may be `false`. An empty string and 0 count as true.

### Which one should you use?

1. Different shapes of the argument: function clauses.
2. Different results of a call: `case`.
3. Steps that each may fail: `with`, which comes in a later lesson.
4. Plain yes or no: `if`.
5. Each item of a collection: `Enum` or `for`.

### Conditions that return booleans

By habit, a function that returns `true` or `false` has a name that ends in a question mark: `empty?`, `vip?`. Functions that can be used in guards begin with `is_`, such as `is_nil`. You can give a name to your own guard with `defguard is_adult(age) when is_integer(age) and age >= 18` and use it after `when` like the others.

`unless` was the opposite of `if`. In new code write `if not ready?` or turn the two branches around. A chain of nested `if` expressions is nearly always a sign that a `case` on a tuple is clearer: `case {paid?, stock} do` with patterns such as `{true, n} when n > 0` shows all the combinations in one table.

### Exercise

Write `Countdown.text/1`. For 3 it returns `"3 2 1 go"`. Use recursion and handle 0 as the end.

### Solution

```elixir
defmodule Countdown do
  def text(0), do: "go"
  def text(n) when n > 0, do: "#{n} " <> text(n - 1)
end

IO.puts(Countdown.text(3))
```

Output:
```text
3 2 1 go
```

The guard stops a negative number with an error. Without it, the function would never reach 0 and would run forever.

### Key points

- Clauses with guards replace most `if` chains.
- `case`, `cond` and `if` are expressions, so use their value.
- A name bound inside a branch is not visible outside it.
- A tail call uses no extra stack, so recursion can replace loops.

### Questions

Question: What is a tail call, and why does it matter on the BEAM?
Answer: It is a call that is the very last step of a function. The virtual machine reuses the current stack frame for it. So a function can call itself millions of times, and a server process can loop forever, without using more stack.

Question: What is the difference between || and or?
Answer: or needs a boolean on its left side and raises for anything else. || accepts any value and returns the first one that is not nil or false. So || is used for defaults, and or is used for real conditions.

Question: What happens when no clause of a case matches?
Answer: Elixir raises a CaseClauseError and the process stops at that point, unless someone handles it. Add a last clause with _ only if there is a sensible answer for the unknown case.
