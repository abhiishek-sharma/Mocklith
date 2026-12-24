---
title: Going further
level: intermediate
---

## Processes talk by messages
Elixir code runs in processes. They are not operating system processes. They belong to the Erlang virtual machine, they start in a very small amount of memory, and one machine can run a huge number of them. Processes share no variables. They send messages, which are copied into the other process's mailbox. `receive` takes the first message that fits one of its patterns. Messages that fit no pattern stay in the mailbox, so a process that ignores unknown messages slowly fills memory. Add an `after` time limit so you do not wait forever.

```elixir
pid =
  spawn(fn ->
    receive do
      {:double, from, n} -> send(from, {:result, n * 2})
    end
  end)

send(pid, {:double, self(), 21})

receive do
  {:result, value} -> IO.puts("got #{value}")
after
  1000 -> IO.puts("no answer")
end
```

Output:
```text
got 42
```

### Key points

- It stays in the mailbox.

### Questions

Question: What happens to a message that does not fit any pattern in receive, and why does that matter?
Answer: It stays in the mailbox. If such messages keep arriving, the mailbox grows, uses memory and makes each receive slower, so long-lived processes should have a clause for unknown messages.

## Chaining tagged results
Many steps return `{:ok, value}` or `{:error, reason}`. Nesting `case` for each step soon becomes hard to read. The `with` form runs steps in order as long as each result fits its pattern. When one does not fit, `with` stops and returns that result as it is, or sends it to an `else` block. Keep `else` small. If several steps fail in the same shape, you cannot tell which one failed, so let each helper return its own clear error. Use `raise` for bugs, and tagged results for failures you expect.

```elixir
defmodule Signup do
  def run(params) do
    with {:ok, email} <- fetch(params, "email"),
         {:ok, age} <- parse_age(params["age"]) do
      {:ok, "#{email} is #{age}"}
    end
  end

  defp fetch(params, key) do
    if value = params[key], do: {:ok, value}, else: {:error, "missing #{key}"}
  end

  defp parse_age(text) do
    case Integer.parse(text || "") do
      {n, ""} -> {:ok, n}
      _ -> {:error, "bad age"}
    end
  end
end

IO.inspect(Signup.run(%{"email" => "a@example.com", "age" => "30"}))
IO.inspect(Signup.run(%{"age" => "30"}))
IO.inspect(Signup.run(%{"email" => "a@example.com", "age" => "x"}))
```

Output:
```text
{:ok, "a@example.com is 30"}
{:error, "missing email"}
{:error, "bad age"}
```

### Key points

- The with form stops at that step and returns {:error, "bad age"} unchanged.

### Questions

Question: In a with form, what is returned when the second step gives {:error, "bad age"} and there is no else?
Answer: The with form stops at that step and returns {:error, "bad age"} unchanged. Later steps and the body do not run.
