---
title: Modules, errors and processes
level: intermediate
---

## Structs, protocols and behaviours
Plain maps are flexible, but a map can have any key, and a spelling mistake goes unnoticed. For the main things in your program you want a fixed shape. And when several types should answer the same question in their own way, you need a contract.

### Structs

A **struct** is a map with a name and a fixed set of keys. It is defined in a module, which also holds the functions for it.

```elixir
defmodule Item do
  @enforce_keys [:name]
  defstruct [:name, price: 0]

  def new(name, price), do: %__MODULE__{name: name, price: price}

  def raise_price(%__MODULE__{price: price} = item, extra) do
    %{item | price: price + extra}
  end
end

pen = Item.new("pen", 20)
IO.inspect(Item.raise_price(pen, 5))
IO.puts(pen.price)
```

Output:
```text
%Item{name: "pen", price: 25}
20
```

- `defstruct` lists the keys, some with defaults. `@enforce_keys` names those that must be given.
- `__MODULE__` is the name of the current module.
- The pattern `%__MODULE__{...} = item` checks that the argument is an `Item`, takes out the price and keeps the whole struct as `item`.
- An unknown key does not compile.

`@enforce_keys` starts with `@`, so it is a **module attribute**, a value that is fixed at compile time. You can define your own, for example `@max_tries 3`, for constants.

A struct does not support `item[:name]`. Use `item.name`. In a single script you can write `%Item{}` only inside other modules, not at the top level of the same file, because that code is read before `Item` exists.

### Using other modules

| Word | Effect |
|---|---|
| `alias Shop.Order.Line` | write `Line` in place of the full name |
| `import Enum, only: [map: 2]` | call `map` without the module name |
| `require Logger` | allow the macros of a module |
| `use GenServer` | let the module add code to yours |

Prefer `alias`. Use `import` rarely, because readers cannot see where a name comes from.

### Protocols: one function for many types

A **protocol** names functions, and each type can have its own implementation. The choice is made by the type of the first argument. You can add an implementation later, also for a type from a library.

```elixir
defprotocol Price do
  def of(thing)
end

defmodule Book do
  defstruct pages: 0

  defimpl Price do
    def of(book), do: 100 + book.pages
  end
end

defimpl Price, for: List do
  def of(items), do: items |> Enum.map(&Price.of/1) |> Enum.sum()
end

book = struct!(Book, pages: 50)
IO.puts(Price.of(book))
IO.puts(Price.of([book, book]))
```

Output:
```text
150
300
```

`struct!` builds a struct from its module name and values. The library uses protocols in this way: `String.Chars` decides what `"#{value}"` prints, `Enumerable` makes a type work with `Enum`, and `Inspect` decides what `IO.inspect` shows. If a type has no implementation, you get a `Protocol.UndefinedError`.

### Behaviours: one role, many modules

A **behaviour** lists functions that a module must offer. Use it when you want to exchange a whole module, for example a real mail service and one for tests.

```elixir
defmodule Notifier do
  @callback deliver(to :: String.t(), text :: String.t()) :: :ok | {:error, term()}
end

defmodule ConsoleNotifier do
  @behaviour Notifier

  @impl true
  def deliver(to, text) do
    IO.puts("to #{to}: #{text}")
    :ok
  end
end

notifier = ConsoleNotifier
IO.inspect(notifier.deliver("mina", "paid"))
```

Output:
```text
to mina: paid
:ok
```

`@callback` states the name and the types. `@impl true` marks a function that fulfils it, and the compiler warns if it does not. A module name is just an atom, so you can keep it in a variable or in the configuration and call it.

Remember the difference: a protocol chooses by the **data**, and a behaviour is chosen by **you**, as a module.

### Documentation and types

Write `@moduledoc` at the top of a module and `@doc` above each public function, as text in triple quotes. `h` in IEx and the generated web pages show them. For a struct, add a type that others can use in their descriptions: `@type t :: %__MODULE__{name: String.t(), price: non_neg_integer()}`. Then `Item.t()` appears in a signature as the type of an item.

### Exercise

Define `Ticket` with `:id` required and `status: :open`. Add `close/1`, which works only for an open ticket and returns `{:ok, ticket}`, and otherwise `{:error, :not_open}`. Close one twice.

### Solution

```elixir
defmodule Ticket do
  @enforce_keys [:id]
  defstruct [:id, status: :open]

  def new(id), do: %__MODULE__{id: id}

  def close(%__MODULE__{status: :open} = ticket) do
    {:ok, %{ticket | status: :closed}}
  end

  def close(%__MODULE__{}), do: {:error, :not_open}
end

{:ok, closed} = Ticket.close(Ticket.new(7))
IO.inspect(closed.status)
IO.inspect(Ticket.close(closed))
```

Output:
```text
:closed
{:error, :not_open}
```

The rule is in the pattern of the first clause, so the body has no `if`.

### Key points

- A struct is a map with fixed keys and the name of its module.
- A protocol dispatches on the type of its first argument.
- A behaviour is a list of callbacks that a module promises to have.
- Prefer `alias` to `import`.

### Questions

Question: What is the difference between a protocol and a behaviour?
Answer: A protocol picks the implementation by the type of the data in the first argument, like String.Chars. A behaviour is a contract for a whole module, like GenServer, and the caller chooses the module. Use a protocol for many data types and a behaviour for exchangeable parts such as adapters.

Question: What do you gain from a struct over a plain map?
Answer: The keys are fixed, so a wrong key fails at compile time or with a clear error. Patterns can check the type, and protocols can treat it in its own way. It also documents the shape in one place.

Question: What does use do?
Answer: use Module calls the macro __using__ of that module, which adds code to yours at that point. For GenServer it adds default callbacks and a child specification. So look at the documentation of the module to see what you get.

## Tagged results, with and exceptions
Things go wrong in two ways. Some failures are part of normal work: a wrong password, a missing field. Others are bugs or broken surroundings. Elixir treats them in different ways, and good code keeps them apart.

### Chaining steps with with

Many steps return `{:ok, value}` or `{:error, reason}`. Nesting a `case` for each step soon becomes hard to read. `with` runs steps in order as long as each result fits its pattern.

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

When a result does not fit, `with` stops and returns that result as it is. The body is skipped. `Integer.parse` returns the number and the rest of the text, so `{n, ""}` means that nothing was left over.

An `else` block can change the failures. Keep it small. If several steps fail in the same shape, such as a plain `:error`, you cannot tell in `else` which one failed. Let each helper return its own clear error, as above. A plain line `name = String.trim(text)` is also allowed between the steps.

### Raising and rescuing

`raise "text"` stops the current function with a `RuntimeError`. You can define your own exceptions, which are structs:

```elixir
defmodule StockError do
  defexception [:item, message: "out of stock"]
end

defmodule Store do
  def take(item, 0), do: raise(StockError, item: item)
  def take(_item, left), do: left - 1

  def safe_take(item, left) do
    take(item, left)
  rescue
    error in StockError -> "#{error.item}: #{error.message}"
  end
end

IO.inspect(Store.safe_take("pen", 3))
IO.inspect(Store.safe_take("cup", 0))
```

Output:
```text
2
"cup: out of stock"
```

A function body can have `rescue` directly, without a separate `try`. Always name the exception that you expect. `after` adds a block that runs in every case, for example to delete a temporary file.

### Let it crash

You will write `rescue` far less often than in other languages. The reason is the way that Elixir systems are built. Code runs in small processes, and a **supervisor** starts a process again when it fails. So for an unexpected error, the best answer is often to do nothing: the process ends, the error is logged with all details, and a fresh one starts from a good state. Code that hides errors and goes on with broken data is worse. This is what people mean by "let it crash".

It does not mean that a user should see a crash for a wrong password. That is an expected result, so return a tagged tuple.

| Situation | Do this |
|---|---|
| Expected: bad input, not found | return `{:error, reason}` |
| Must be true, or the code is wrong | match with `=`, use the `!` form |
| Library that raises for normal events | `rescue` that one exception at the border |
| Everything else | let the process crash |

`throw` and `catch` also exist, for leaving deep code early. They are rare. `exit` ends the current process. A failed call to another process also arrives as an exit, as you will see with `GenServer`.

### What to put in the reason

The reason is read by code and by people. An atom, such as `:not_found`, is easy to match. If the caller needs more, use a tuple or a struct, such as `{:too_large, max: 10}`. Do not return a finished sentence for the user from deep inside the program. The web layer knows the language of the user and can turn a reason into text. A log needs the details, and the user should not see them.

### Exercise

Write `Calc.divide(a, b)`, where both are strings. It returns `{:ok, result}` with a whole number, `{:error, :not_a_number}` or `{:error, :zero}`. Use `with`.

### Solution

```elixir
defmodule Calc do
  def divide(a, b) do
    with {:ok, x} <- parse(a),
         {:ok, y} <- parse(b),
         :ok <- not_zero(y) do
      {:ok, div(x, y)}
    end
  end

  defp parse(text) do
    case Integer.parse(text) do
      {n, ""} -> {:ok, n}
      _ -> {:error, :not_a_number}
    end
  end

  defp not_zero(0), do: {:error, :zero}
  defp not_zero(_), do: :ok
end

IO.inspect(Calc.divide("9", "2"))
IO.inspect(Calc.divide("9", "x"))
IO.inspect(Calc.divide("9", "0"))
```

Output:
```text
{:ok, 4}
{:error, :not_a_number}
{:error, :zero}
```

A step that only checks returns `:ok`, and its pattern is just `:ok`.

### Key points

- `with` runs steps while they match and returns the first result that does not.
- Give each helper its own error, so that no `else` is needed.
- Return tagged tuples for expected failures, and raise for bugs.
- Rescue only a named exception, at the border to other code.

### Questions

Question: In a with form, what is returned when the second step gives {:error, "bad age"} and there is no else?
Answer: The with form stops at that step and returns {:error, "bad age"} unchanged. Later steps and the body do not run.

Question: What does "let it crash" mean, and what does it not mean?
Answer: For unexpected errors, do not try to repair the state by guessing. Let the process end, and let a supervisor start a new one from a known good state. It does not mean ignoring expected failures such as bad input. Those are normal results and return an error tuple.

Question: Why should you avoid a rescue that catches every exception?
Answer: It hides bugs such as a wrong function name or a failed match, and the program goes on with bad data. Rescue only the exception you expect and can handle, and let the others reach the supervisor and the log.

## Processes talk by messages
All Elixir code runs in **processes**. They are not processes of the operating system. They belong to the BEAM, start with a very small amount of memory and take very little time to create. One machine can run hundreds of thousands of them. A web server can give each connection its own process.

### Sending and receiving

Processes share no variables. `send` puts a message into the **mailbox** of another process and does not wait. `receive` takes the first message that fits one of its patterns, and waits if there is none.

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

`spawn` starts a process that runs the function and then ends. It returns the **pid**, the address of the process. `self()` is your own pid. The sender puts it into the message, so that the other one can answer. `after 1000` limits the waiting to 1000 milliseconds.

Data in a message is copied, so no process can change what another one sees. That is why you need no locks. Messages from one process to another arrive in the order in which they were sent. Between different senders there is no fixed order.

Messages that fit no pattern stay in the mailbox. A process that lives long and ignores unknown messages slowly fills its memory, and each `receive` has to pass over the old ones again.

### State is a function that calls itself

A process that keeps data is a function that receives a message and calls itself with the new state. This is the idea behind everything in the chapter on OTP.

```elixir
defmodule Tally do
  def start, do: spawn(fn -> loop(0) end)
  def add(pid, n), do: send(pid, {:add, n})

  def total(pid) do
    send(pid, {:total, self()})

    receive do
      {:total, n} -> n
    after
      1000 -> :timeout
    end
  end

  defp loop(sum) do
    receive do
      {:add, n} ->
        loop(sum + n)

      {:total, from} ->
        send(from, {:total, sum})
        loop(sum)
    end
  end
end

pid = Tally.start()
Tally.add(pid, 5)
Tally.add(pid, 7)
IO.puts(Tally.total(pid))
```

Output:
```text
12
```

Callers use `add` and `total` and never see the messages. Because the process handles one message at a time, two callers cannot disturb each other. In real programs you write this with `GenServer`, which adds time limits and error handling.

### Links and monitors

What happens to the others when a process fails?

- A **link** ties two processes. If one ends with an error, the other ends too. `spawn_link` creates both at once. Use it for processes that make no sense without each other.
- A **monitor** goes one way. You get a message when the other process ends, and nothing else happens to you.

```elixir
{pid, ref} = spawn_monitor(fn -> exit(:bad_input) end)

receive do
  {:DOWN, ^ref, :process, ^pid, reason} -> IO.puts("ended: #{inspect(reason)}")
end

IO.puts("still running")
```

Output:
```text
ended: :bad_input
still running
```

`ref` is a unique value that belongs to this monitor. A process can turn the exits of linked processes into messages with `Process.flag(:trap_exit, true)`. Supervisors do this. Your own code rarely needs it.

### When to use a process

Use one for something that runs at the same time as other work, that has its own state over time, or that must be able to fail alone. Do not use processes to organize code. That is the job of modules. A calculation that is put into a process only becomes slower, because each call copies messages and waits in a queue.

### Exercise

Start a process that waits for `{:greet, from, name}` and answers with `"hello " <> name`. Start it with a monitor, print the answer, and then print that it ended normally.

### Solution

```elixir
{pid, ref} =
  spawn_monitor(fn ->
    receive do
      {:greet, from, name} -> send(from, "hello " <> name)
    end
  end)

send(pid, {:greet, self(), "Mina"})

receive do
  text when is_binary(text) -> IO.puts(text)
end

receive do
  {:DOWN, ^ref, :process, _pid, reason} -> IO.inspect(reason)
end
```

Output:
```text
hello Mina
:normal
```

A process whose function returns ends with the reason `:normal`.

### Key points

- Processes are cheap, share nothing and copy their messages.
- `receive` takes the first fitting message, and others stay in the mailbox.
- State lives in the argument of a function that calls itself.
- A link spreads a failure, and a monitor only reports it.

### Questions

Question: What happens to a message that does not fit any pattern in receive, and why does that matter?
Answer: It stays in the mailbox. If such messages keep arriving, the mailbox grows, uses memory and makes each receive slower, so long-lived processes should have a clause for unknown messages.

Question: How can Elixir run hundreds of thousands of processes when the operating system cannot?
Answer: They are managed by the BEAM and not by the operating system. Each starts with a small heap and is moved between a few system threads by the schedulers of the virtual machine. Creating and switching them is very cheap.

Question: What is the difference between a link and a monitor?
Answer: A link works in both directions: if one process fails, the other gets an exit signal and by default ends too. A monitor works in one direction and sends a :DOWN message, so the watcher stays alive and can react.

## Tasks and agents
Writing `spawn`, `send` and `receive` by hand is good for learning. For daily work the library has ready forms. A **task** runs one piece of work and gives back a result. An **agent** keeps a small piece of state.

### Run work at the same time

`Task.async` starts a process, and `Task.await` waits for its result.

```elixir
prices =
  [1, 2, 3]
  |> Enum.map(fn id -> Task.async(fn -> id * 100 end) end)
  |> Task.await_many()

IO.inspect(prices)
```

Output:
```text
[100, 200, 300]
```

In a real program, each task would call a service. Three calls of 200 ms then take about 200 ms in total. The results keep the order of the list.

Two facts are important:

- `await` waits at most 5 seconds by default and then ends the caller with an exit. Pass another limit if the work may take longer.
- A task is **linked** to the process that started it. If the task fails, the caller fails too. That is right when you cannot go on without the result.

If a failure should not hurt the caller, start the task under a supervisor with `Task.Supervisor.async_nolink`. The project in this course does this. For work whose result nobody needs, use `Task.Supervisor.start_child`. Do not use a bare `Task.start` for important work, because nothing watches over it when the system stops.

### Many items, limited speed

Starting 10000 tasks at once would flood the service you call. `Task.async_stream` keeps only a few running.

```elixir
1..4
|> Task.async_stream(fn n -> n * n end, max_concurrency: 2)
|> Enum.map(fn {:ok, value} -> value end)
|> IO.inspect()

slow = fn
  :slow -> Process.sleep(5_000)
  name -> name
end

[:a, :slow, :b]
|> Task.async_stream(slow, timeout: 200, on_timeout: :kill_task)
|> Enum.to_list()
|> IO.inspect()
```

Output:
```text
[1, 4, 9, 16]
[ok: :a, exit: :timeout, ok: :b]
```

Each result is tagged with `:ok` or `:exit`. The second list looks unusual: it is the list `[{:ok, :a}, {:exit, :timeout}, {:ok, :b}]`, and Elixir shows pairs with an atom in front in the short form of a keyword list.

`on_timeout: :kill_task` stops only the slow task. Without it, the time limit would end the caller. By default as many tasks run as there are cores. For calls to a network service you can set `max_concurrency` higher, because the tasks mostly wait.

### Agents

An `Agent` is a process that holds a value. You read it with a function and change it with a function.

```elixir
{:ok, cart} = Agent.start_link(fn -> %{} end)

add = fn item ->
  Agent.update(cart, fn items -> Map.update(items, item, 1, &(&1 + 1)) end)
end

Enum.each(["pen", "cup", "pen"], add)
IO.inspect(Agent.get(cart, fn items -> items["pen"] end))
IO.inspect(Agent.get_and_update(cart, fn items -> {map_size(items), %{}} end))
IO.inspect(Agent.get(cart, & &1))
```

Output:
```text
2
2
%{}
```

The function runs **inside the agent**. So a slow function blocks all other callers, and data that the function uses is copied. Get what you need, and do long calculations in your own process.

A typical mistake is to read with `get`, compute outside, and write with `update`. Another process can change the value in between, and its change is lost. Use one `update` or `get_and_update`, which cannot be interrupted.

### Task, agent or GenServer?

| Need | Use |
|---|---|
| One result, computed at the same time | `Task` |
| The same work for many items | `Task.async_stream` |
| A small value, with simple changes | `Agent` |
| State with rules, timers or several kinds of messages | `GenServer` |
| Data that many processes read very often | an ETS table |

In practice, agents often grow into a `GenServer`, so many teams begin there. Ask first if you need a process at all. A request in a web application already runs in its own process, and its data can be passed as arguments.

### Exercise

Get the lengths of `["tea", "coffee", "milk"]` with one task per word, and print the sum.

### Solution

```elixir
["tea", "coffee", "milk"]
|> Enum.map(fn word -> Task.async(fn -> String.length(word) end) end)
|> Task.await_many()
|> Enum.sum()
|> IO.puts()
```

Output:
```text
13
```

First all the tasks are started, and then they are awaited. If you call `async` and `await` in the same `map` step, the tasks run one after the other.

### Key points

- `Task.async` and `Task.await` run work at the same time and collect results.
- A task is linked to its caller, so its failure spreads.
- `Task.async_stream` limits how many run at a time.
- Functions given to an agent run inside the agent.

### Questions

Question: You start tasks in a loop, but the total time is the sum of all calls. What is wrong?
Answer: Probably await is called right after async for each item, so each task ends before the next begins. Start all tasks first, for example with Enum.map, and await them in a second step, or use Task.async_stream.

Question: What happens to the caller when a task started with Task.async raises?
Answer: The task is linked to the caller, so the caller gets an exit signal and by default ends as well. To handle the failure as a value, use Task.Supervisor.async_nolink, or async_stream_nolink.

Question: Why is Agent.get followed by Agent.update risky?
Answer: Between the two calls another process may change the state, and your update then overwrites it with a value from old data. Do the whole change in one function passed to update or get_and_update, because the agent handles one request at a time.
