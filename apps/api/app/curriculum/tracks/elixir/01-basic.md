---
title: The basics
level: basic
---

## Matching with the equals sign
In Elixir `=` is the match operator. It tries to make the left side fit the right side. A plain name on the left takes the value. A structure on the left checks the shape and pulls out the parts. If the shapes do not fit, you get a `MatchError`. Functions often return `{:ok, value}` or `{:error, reason}`, and you match on that tuple. A function can also have several clauses, and Elixir runs the first one whose pattern fits. To compare with a value a variable already holds, write `^name`, because a plain name would be bound again.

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

### Key points

- The shapes do not match because :ok is not :error, so Elixir raises a MatchError.

### Questions

Question: What happens on the line {:ok, port} = result when result is {:error, "timeout"}?
Answer: The shapes do not match because :ok is not :error, so Elixir raises a MatchError. Use case or several function clauses when an error is a normal result.

## Immutable data and the pipe
Data in Elixir never changes. A function such as `Map.put` returns a new map and leaves the old one as it was. The new map shares most of its memory with the old one, so this is cheap. Because of this, you write programs as a series of steps that turn data into new data. The pipe `|>` passes the result of one step as the first argument of the next, so the steps read from top to bottom. The common mistake is to call `Map.put` and ignore the result. The old variable still holds the old map.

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

### Key points

- Data is immutable, so Map.put returns a new map and leaves the old one alone.

### Questions

Question: You call Map.put(cart, :total, 99) and the total in cart does not change. Why?
Answer: Data is immutable, so Map.put returns a new map and leaves the old one alone. You must use the returned map, for example by binding it to a name.
