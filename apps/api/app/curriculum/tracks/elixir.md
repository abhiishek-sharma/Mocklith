---
title: Elixir
group: languages
summary: Build concurrent, fault-tolerant services on the Erlang virtual machine.
aliases: Elixir/OTP, Elixir OTP
---

# Basic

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

Question: You call Map.put(cart, :total, 99) and the total in cart does not change. Why?
Answer: Data is immutable, so Map.put returns a new map and leaves the old one alone. You must use the returned map, for example by binding it to a name.

# Intermediate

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

Question: In a with form, what is returned when the second step gives {:error, "bad age"} and there is no else?
Answer: The with form stops at that step and returns {:error, "bad age"} unchanged. Later steps and the body do not run.

# Advanced

## GenServer and its single queue
A GenServer is a process that keeps state and answers requests. You write the callbacks, and the library handles the message loop. `call` waits for a reply, five seconds by default, and then the caller exits. `cast` sends and does not wait. A GenServer handles one message at a time. That keeps its state safe without locks, but it also makes it a bottleneck: slow work inside a callback delays every caller. Move slow work into a task, or let callers read from an ETS table, which many processes can read at once. Heavy use of `cast` removes back pressure, so the mailbox can grow without limit.

```elixir
defmodule Counter do
  use GenServer

  def start_link(first), do: GenServer.start_link(__MODULE__, first, name: __MODULE__)
  def add(n), do: GenServer.call(__MODULE__, {:add, n})

  @impl true
  def init(first), do: {:ok, first}

  @impl true
  def handle_call({:add, n}, _from, total) do
    {:reply, total + n, total + n}
  end
end

{:ok, _pid} = Counter.start_link(10)
IO.puts(Counter.add(5))
IO.puts(Counter.add(2))
```

Output:
```text
15
17
```

Question: Callers of one GenServer start to time out under load. What is the likely cause, and what can you do?
Answer: The GenServer handles one message at a time, so slow work in a callback makes all others wait past the call timeout. Move slow work out into tasks, split the state over several processes, or serve reads from ETS.

## Supervision trees and restarts
A supervisor starts child processes, watches them and restarts them when they crash. The strategy decides who else restarts. `:one_for_one` restarts only the failed child. `:one_for_all` restarts all of them. `:rest_for_one` restarts the failed child and those started after it, which fits when later children depend on earlier ones. A restart gives a clean state, so it fixes temporary faults, not a bad configuration. If a child fails too often in a short time, the supervisor gives up and exits, and its own supervisor takes over. State kept only in the crashed process is lost, so store what matters elsewhere.

```elixir
children = [
  {Registry, keys: :unique, name: Shop.CartRegistry},
  {DynamicSupervisor, name: Shop.CartSupervisor, strategy: :one_for_one}
]

Supervisor.start_link(children,
  strategy: :rest_for_one,
  max_restarts: 3,
  max_seconds: 5
)
```

Question: Cart processes register their names in a registry that starts before them. Why does rest_for_one fit better than one_for_one?
Answer: If the registry crashes, its names are gone and the carts would run without being found. rest_for_one also restarts what was started after the registry, so the carts start again and register again.
