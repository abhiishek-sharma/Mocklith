---
title: In depth
level: advanced
---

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

### Key points

- The GenServer handles one message at a time, so slow work in a callback makes all others wait past the call timeout.

### Questions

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

### Key points

- If the registry crashes, its names are gone and the carts would run without being found.

### Questions

Question: Cart processes register their names in a registry that starts before them. Why does rest_for_one fit better than one_for_one?
Answer: If the registry crashes, its names are gone and the carts would run without being found. rest_for_one also restarts what was started after the registry, so the carts start again and register again.
