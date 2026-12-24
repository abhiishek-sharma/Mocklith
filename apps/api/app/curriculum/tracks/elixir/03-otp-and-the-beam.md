---
title: OTP and the BEAM
level: advanced
---

## GenServer and its single queue
In the lesson on processes you wrote a loop that receives a message and calls itself with a new state. Every such loop needs the same extras: replies, time limits, handling of unknown messages, a clean end. **OTP** is the set of libraries that comes with Erlang and has these parts ready and tested. The most used one is **GenServer**, short for generic server.

### Callbacks

You write **callbacks**, and the library runs the loop. The upper functions are the public interface and run in the process of the caller. The callbacks run inside the server.

```elixir
defmodule Counter do
  use GenServer

  def start_link(first) do
    GenServer.start_link(__MODULE__, first, name: __MODULE__)
  end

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

`init` returns the first state. `handle_call` returns `{:reply, answer, new_state}`. The option `name:` registers the process under a name, so that callers need no pid.

| Callback | Runs for | Returns, for example |
|---|---|---|
| `init/1` | start | `{:ok, state}` |
| `handle_call/3` | `GenServer.call`, the caller waits | `{:reply, answer, state}` |
| `handle_cast/2` | `GenServer.cast`, nobody waits | `{:noreply, state}` |
| `handle_info/2` | any other message, such as a timer | `{:noreply, state}` |
| `handle_continue/2` | a step right after `init` or a reply | `{:noreply, state}` |
| `terminate/2` | the end, in some cases only | anything |

### Call or cast

`call` waits for the answer, five seconds by default. After that the caller exits. `cast` sends and does not wait. It cannot tell you whether the server is alive. Prefer `call`, even when the answer is only `:ok`. It slows callers down when the server is busy, and this natural brake is called **back pressure**. Heavy use of `cast` removes it, and the mailbox can grow without limit.

### Timers

A server can send itself a message later. Here a cache forgets an entry after some time:

```elixir
defmodule Cache do
  use GenServer

  def start_link(ttl), do: GenServer.start_link(__MODULE__, ttl)
  def put(pid, key, value), do: GenServer.call(pid, {:put, key, value})
  def get(pid, key), do: GenServer.call(pid, {:get, key})

  @impl true
  def init(ttl), do: {:ok, %{ttl: ttl, data: %{}}}

  @impl true
  def handle_call({:put, key, value}, _from, state) do
    Process.send_after(self(), {:drop, key}, state.ttl)
    {:reply, :ok, put_in(state.data[key], value)}
  end

  def handle_call({:get, key}, _from, state) do
    {:reply, state.data[key], state}
  end

  @impl true
  def handle_info({:drop, key}, state) do
    {:noreply, %{state | data: Map.delete(state.data, key)}}
  end
end

{:ok, cache} = Cache.start_link(100)
Cache.put(cache, "rate", 5)
IO.inspect(Cache.get(cache, "rate"))
Process.sleep(300)
IO.inspect(Cache.get(cache, "rate"))
```

Output:
```text
5
nil
```

### One message at a time

A GenServer handles one message after the other. That keeps its state safe without locks, but it also makes it a bottleneck. If one request takes 50 ms, the server can answer 20 requests in a second, on any machine. When more arrive, the queue grows, and callers start to time out.

- Do slow work, such as an HTTP call, in the process of the caller or in a task.
- Reply later: return `{:noreply, state}` and call `GenServer.reply(from, answer)` when the result is there.
- Split the state, for example one server per user in place of one for all.
- Let readers use an ETS table, which many processes can read at once.

Do not start with a slow `init` either. The process that starts the server waits for it. Return `{:ok, state, {:continue, :load}}` and do the work in `handle_continue`.

> A deadlock is easy to build: server A calls B, and B calls A before it answers. Both wait until the time limit. A server that calls itself with `call` has the same problem.

Keep the callbacks thin. Put the rules into plain functions that take the state and return a new one. You can test those without a process, and the server is then only the part that keeps the state alive between messages.

### Exercise

Write a `Stack` server with `push/2` and `pop/1`. `pop` returns `{:ok, item}` or `:empty`.

### Solution

```elixir
defmodule Stack do
  use GenServer

  def start_link(items), do: GenServer.start_link(__MODULE__, items)
  def push(pid, item), do: GenServer.call(pid, {:push, item})
  def pop(pid), do: GenServer.call(pid, :pop)

  @impl true
  def init(items), do: {:ok, items}

  @impl true
  def handle_call({:push, item}, _from, items), do: {:reply, :ok, [item | items]}
  def handle_call(:pop, _from, []), do: {:reply, :empty, []}
  def handle_call(:pop, _from, [top | rest]), do: {:reply, {:ok, top}, rest}
end

{:ok, stack} = Stack.start_link([])
Stack.push(stack, "a")
Stack.push(stack, "b")
IO.inspect([Stack.pop(stack), Stack.pop(stack), Stack.pop(stack)])
```

Output:
```text
[{:ok, "b"}, {:ok, "a"}, :empty]
```

The empty stack is a clause of its own, so there is no `if` in the server.

### Key points

- Public functions run in the caller, and callbacks run in the server.
- `call` waits and gives back pressure, and `cast` does neither.
- One server handles one message at a time, so slow work blocks everyone.
- Use `handle_continue` for slow start-up work.

### Questions

Question: Callers of one GenServer start to time out under load. What is the likely cause, and what can you do?
Answer: The GenServer handles one message at a time, so slow work in a callback makes all others wait past the call timeout. Move slow work out into tasks, split the state over several processes, or serve reads from ETS.

Question: When is cast the right choice?
Answer: When the caller does not need to know if the message was handled, losing it is acceptable, and the rate is low, for example a hint to refresh a cache. For anything important use call, because it shows failures and slows the callers when the server is busy.

Question: What is handle_info for?
Answer: It handles messages that did not come through call or cast: timers from Process.send_after, :DOWN messages of monitors, results of tasks, and messages from plain send. It is also the place to log unexpected messages.

Question: Two GenServers call each other and both time out. Why?
Answer: Each waits for the other inside a callback, so neither can take the next message from its mailbox. Change one direction to a cast, pass the needed data along, or move the shared part to a third process.

## Supervision trees and restarts
In the lesson on errors you read "let it crash". A **supervisor** makes that safe. It starts child processes, watches them and starts them again when they fail.

### See a restart

```elixir
:logger.set_primary_config(:level, :none)

defmodule Counter do
  use GenServer

  def start_link(first) do
    GenServer.start_link(__MODULE__, first, name: __MODULE__)
  end

  def add, do: GenServer.call(__MODULE__, :add)
  def crash, do: GenServer.cast(__MODULE__, :crash)

  @impl true
  def init(first), do: {:ok, first}

  @impl true
  def handle_call(:add, _from, n), do: {:reply, n + 1, n + 1}

  @impl true
  def handle_cast(:crash, _n), do: raise("broken")
end

{:ok, _} = Supervisor.start_link([{Counter, 0}], strategy: :one_for_one)

IO.puts(Counter.add())
IO.puts(Counter.add())
Counter.crash()
Process.sleep(200)
IO.puts(Counter.add())
```

Output:
```text
1
2
1
```

The first line hides the error report, only to keep the output short. After the crash there is a new process with the same name. Its count starts from the beginning, because the state of the old one is gone. So a restart repairs temporary faults and broken state. It does not repair a wrong password for the database. State that must survive belongs in a database or in another process.

`{Counter, 0}` is a **child specification** in short form. `use GenServer` adds the function `child_spec/1`, which says how to start the child. An option there is `restart:`. `:permanent` always restarts, `:transient` only after an error, and `:temporary` never.

### Strategies

| Strategy | When one child fails |
|---|---|
| `:one_for_one` | restart only that child |
| `:one_for_all` | restart all children |
| `:rest_for_one` | restart it and those started after it |

Children start in the order of the list and stop in reverse order. `:rest_for_one` fits when later children depend on earlier ones.

If a child fails too often in a short time, by default more than 3 times in 5 seconds, the supervisor gives up. It stops its children and ends, and its own supervisor deals with it. So a problem that a small restart cannot fix moves up, until a larger part is started again. Set `max_restarts` and `max_seconds` if your children fail for harmless reasons.

### Children that come and go

For one process per user, room or order, use a `DynamicSupervisor`, which starts children on demand, and a `Registry`, which finds a process by a key.

```elixir
defmodule Cart do
  use GenServer

  def start_link(user), do: GenServer.start_link(__MODULE__, [], name: name(user))
  def add(user, item), do: GenServer.call(name(user), {:add, item})
  defp name(user), do: {:via, Registry, {CartNames, user}}

  @impl true
  def init(items), do: {:ok, items}

  @impl true
  def handle_call({:add, item}, _from, items) do
    {:reply, length(items) + 1, [item | items]}
  end
end

children = [
  {Registry, keys: :unique, name: CartNames},
  {DynamicSupervisor, name: CartSupervisor, strategy: :one_for_one}
]

{:ok, _} = Supervisor.start_link(children, strategy: :rest_for_one)
{:ok, _} = DynamicSupervisor.start_child(CartSupervisor, {Cart, "mina"})
{:ok, _} = DynamicSupervisor.start_child(CartSupervisor, {Cart, "omar"})
IO.puts(Cart.add("mina", "pen"))
IO.puts(Cart.add("mina", "cup"))
IO.puts(Cart.add("omar", "pen"))
```

Output:
```text
1
2
1
```

`{:via, Registry, {CartNames, user}}` is a name that is looked up in the registry. Never build names with `String.to_atom("cart_" <> user)`, because atoms are not freed.

Here `:rest_for_one` matters. If the registry fails, its names are gone, and the carts would live on without being found. So everything after the registry is started again too.

### The application

A Mix project has one **application** module. Its `start/2` function starts the top supervisor with all children, and Mix calls it when the program starts. The whole tree of supervisors and workers is the **supervision tree**. Draw it for your system: it shows what depends on what, and how far a failure can spread.

### Stopping cleanly

When the system stops, each supervisor stops its children in reverse order. It sends them the exit reason `:shutdown` and waits, by default 5 seconds for a worker, before it kills them. If a server must finish something, such as writing the last events, it sets `Process.flag(:trap_exit, true)` in `init`, and then `terminate/2` is called. Do not rely on `terminate` for anything that must never be lost, because a power failure or a kill does not call it.

A restart that happens too eagerly can also do harm. If every worker connects to the same database at the same moment after a failure, the database fails again. Workers that connect should wait a little, with some random extra time.

### Exercise

A system has a database connection pool, a cache that reads from the database at start, and a mailer that needs neither. Which strategy and order do you choose?

### Solution

Put the pool and the cache under one supervisor with `:rest_for_one`, the pool first. If the pool fails, the cache is started again and reads fresh data. If only the cache fails, the pool stays. The mailer goes under the top supervisor with `:one_for_one`, next to that group, so its failures touch nobody else. The top supervisor starts the group before the web server, because requests need it.

### Key points

- A supervisor restarts failed children, and they begin with fresh state.
- `:rest_for_one` fits children that depend on earlier ones.
- Too many restarts make the supervisor itself fail, and the problem moves up.
- Use `DynamicSupervisor` with `Registry` for one process per thing.

### Questions

Question: Cart processes register their names in a registry that starts before them. Why does rest_for_one fit better than one_for_one?
Answer: If the registry crashes, its names are gone and the carts would run without being found. rest_for_one also restarts what was started after the registry, so the carts start again and register again.

Question: What happens when a child fails again right after every restart?
Answer: The supervisor counts restarts in a time window. When the limit is passed, it stops all its children and exits, and its parent handles that by its own strategy. If this reaches the top, the application stops, which makes a lasting problem visible.

Question: A GenServer loses its data after a crash. How do you keep the data?
Answer: Decide what must survive. Load it in init or handle_continue from a database or from the source of truth. For a cache, an ETS table that belongs to another process can survive. Do not save a state that may have caused the crash without checking it.

## ETS, schedulers and memory on the BEAM
To run Elixir well in production, you should know a little about the machine below. It explains why some code is fast, why a server becomes a bottleneck and where memory goes.

### Fair scheduling

The BEAM starts one **scheduler** per core. Each has a queue of processes that are ready to run. A process gets a budget of work, counted in **reductions**, which are roughly function calls. When the budget is used, the next process runs. So one busy process cannot freeze the others, and response times stay steady under load. An idle scheduler takes work from a busy one.

Native code, called a NIF, is the exception. It is not interrupted. A long NIF must run on a separate **dirty scheduler**, or it delays others.

### Memory per process

Each process has its own small heap and its own garbage collection. A collection stops only that process. When a process ends, its whole heap is freed at once. So short-lived processes, such as one per request, hardly need collection.

Messages are copied from one heap to the other. Sending a large map to a server costs time in proportion to its size, in both directions. Ask the server for the one value that you need, and not for its whole state.

Large binaries, over 64 bytes, are different. They live outside the heaps, are shared and are counted by references. This makes passing them cheap. It also has a trap: a part of a large binary, for example one field cut out of a file, can keep the whole binary in memory. `:binary.copy(part)` makes a separate copy.

### ETS: a shared table

**ETS** is an in-memory table outside all process heaps. Many processes can read and write it without going through one server.

```elixir
table = :ets.new(:prices, [:set, :public, read_concurrency: true])
:ets.insert(table, {"pen", 20})
:ets.insert(table, {"cup", 80})

IO.inspect(:ets.lookup(table, "pen"))
IO.inspect(:ets.lookup(table, "hat"))
IO.inspect(:ets.update_counter(table, "pen", 5))
IO.inspect(:ets.info(table, :size))
```

Output:
```text
[{"pen", 20}]
[]
25
2
```

Rows are tuples, and the first element is the key. `:set` allows one row per key, `:ordered_set` keeps the keys sorted, and `:bag` allows several rows. `update_counter` changes a number in one safe step.

- The table belongs to the process that made it and is deleted when that process ends. So let a stable, supervised process own it.
- `:protected`, the default, lets only the owner write, while all may read. A common pattern is a GenServer that writes and callers that read directly.
- Reading copies the row into your heap, so do not store huge values.
- `lookup` and then `insert` is not one step. Two processes can overwrite each other.

For settings that nearly never change, `:persistent_term` is read without any copying. But a change is costly for the whole system. Libraries such as Cachex build on ETS and add time limits and size limits.

### Look inside a running system

```elixir
Process.info(pid, [:message_queue_len, :memory, :reductions])
:erlang.memory()
```

A long message queue is the most important warning sign. `:observer.start()` opens a graphical view of all processes, and Phoenix LiveDashboard shows the same in a browser. `:recon`, an Erlang library, has safe tools for production, for example to list the processes with the most memory.

### Data in stages

When work arrives faster than you can finish it, something must say "not yet". **GenStage** connects producers and consumers, and a consumer asks for as many events as it can take. **Broadway** builds on it for message queues such as Kafka or SQS, with batches and acknowledgements. For background jobs stored in PostgreSQL, **Oban** is the usual choice.

### Speed

The BEAM is made for many small jobs and steady answers, not for heavy number work. The just-in-time compiler makes normal code quite fast. For large matrices use `Nx`, and for hot native code a NIF, often written in Rust with Rustler. Measure with the library Benchee and the profilers in Mix, `mix profile.tprof`, before you change anything.

### Exercise

A GenServer holds a map of 200000 prices. Each web request calls it for one price, and under load the calls time out. Describe a better design and one thing to watch.

### Solution

Keep the GenServer as the only writer and as owner of a `:protected` ETS table with `read_concurrency: true`. Requests call a function that does `:ets.lookup` in their own process, so reads run on all cores and no queue forms. Watch what happens when the owner restarts: the table is gone until it is filled again, so readers need an answer for "not there", or the table needs a more stable owner.

### Key points

- Reductions give each process a fair share of a scheduler.
- Heaps are separate, so collections are small, and messages are copied.
- ETS lets many processes read without a single queue.
- Watch the message queue length first when something is slow.

### Questions

Question: Why does one busy process not block the others on the BEAM?
Answer: Each process gets a budget of reductions. When it is used up, the scheduler lets another process run, even in the middle of a long recursion. Only native code that does not yield can hold a scheduler.

Question: Memory grows, although all your maps are small. What could keep it?
Answer: References to parts of large binaries keep the whole binaries alive, for example fields cut from big files or messages. Copy the part with :binary.copy. Other causes are growing mailboxes, ETS tables without cleanup and atoms made from input.

Question: What is the risk of an ETS table owned by a normal worker?
Answer: The table is deleted when its owner ends. If the worker crashes, all readers lose the data at once. Let a simple, supervised process own the table, or name an heir that takes it over.
