---
title: Tools, macros, web services and a project
level: advanced
---

## Mix projects, tests and debugging
**Mix** is the build tool of Elixir. It creates projects, fetches libraries, compiles, tests and formats. `mix new shop --sup` creates a project with an application module and a top supervisor.

```text
shop/
  mix.exs            name, version, libraries
  config/config.exs  settings per environment
  lib/shop.ex        your code
  test/shop_test.exs tests
```

Libraries come from Hex, the package archive. You list them in `mix.exs`:

```elixir
defp deps do
  [
    {:jason, "~> 1.4"},
    {:credo, "~> 1.7", only: [:dev, :test], runtime: false}
  ]
end
```

`~> 1.4` allows every 1.x version from 1.4 on, but not 2.0. The exact versions are written to `mix.lock`. Commit that file.

| Command | Effect |
|---|---|
| `mix deps.get` | fetch the libraries |
| `iex -S mix` | a prompt with your project loaded |
| `mix test` | run all tests |
| `mix test test/shop_test.exs:12` | the test at that line |
| `mix test --failed` | only those that failed last time |
| `mix format` | format the code |
| `mix compile --warnings-as-errors` | stop on every warning |

### Tests with ExUnit

```elixir
defmodule Shop.CartTest do
  use ExUnit.Case, async: true
  doctest Shop.Cart

  setup do
    %{cart: Shop.Cart.new()}
  end

  test "adds an item", %{cart: cart} do
    cart = Shop.Cart.add(cart, "pen", 2)
    assert Shop.Cart.count(cart) == 2
  end

  test "refuses zero", %{cart: cart} do
    assert {:error, reason} = Shop.Cart.add(cart, "pen", 0)
    assert reason == :bad_count
  end
end
```

`assert` is a macro. It sees both sides of `==` and shows them when the test fails, so no special functions such as `assertEquals` are needed. `assert pattern = value` checks the shape and binds names. `setup` runs before each test, and the map it returns is passed to the test.

`async: true` runs this file at the same time as others. Use it when the tests share no database rows, files or named processes.

A **doctest** takes the examples from the documentation of a function and checks them:

```elixir
@doc """
Adds two prices.

    iex> Shop.Cart.sum(2, 3)
    5
"""
def sum(a, b), do: a + b
```

### Testing processes

Start a server with `start_supervised!({Counter, 0})`. ExUnit stops it after each test. When your code should send a message, use `assert_receive {:done, _}`, which waits a short time. Never use a long `Process.sleep` in a test to wait for work. A synchronous `call` to the server is better, because when it returns, all earlier messages have been handled.

To replace an outside service, define a behaviour and pass the module in. The library **Mox** makes test modules for a behaviour and checks how they were called.

### Finding a problem

```elixir
[1, 2, 3]
|> Enum.map(&(&1 * 2))
|> IO.inspect(label: "doubled")
|> Enum.sum()
|> IO.inspect(label: "sum")
```

Output:
```text
doubled: [2, 4, 6]
sum: 12
```

`IO.inspect` returns its argument, so it fits into a pipe. `dbg()` at the end of a pipe shows every step with its code. `iex -S mix` with `break!` or `IEx.pry()` stops at a line.

### Types and checks

You can describe functions with `@spec add(integer(), integer()) :: integer()`. The tool **Dialyzer** reads these and finds calls that can never succeed. Newer Elixir versions also check types in the compiler, without any annotations: they find, for example, a comparison of two types that are never equal, or a missing key of a struct. **Credo** reports style and unclear code. In a pipeline, run the format check, the compiler with warnings as errors, Credo and the tests.

### What to test

Most tests should call plain functions with plain data. They are fast and never fail by chance. Add tests of a server for the order of messages and for what happens after a crash. Add a few tests through the web layer for the most important paths. With the library StreamData you can state a rule that must hold for every input, and it tries many random values, as with sorting a list twice. When you fix a bug, write the test that fails first.

### Key points

- `mix.lock` fixes exact versions and belongs in version control.
- `assert` shows both sides, and `assert pattern = value` checks a shape.
- Doctests keep examples in the documentation correct.
- Test servers with `start_supervised!`, and do not sleep.

### Questions

Question: What does async: true do in an ExUnit test module, and when is it wrong?
Answer: The module runs at the same time as other async modules, which saves time. It is wrong when tests share something global, such as a named process, a file, application settings or database rows without isolation.

Question: How do you test a GenServer?
Answer: Put complex rules in plain functions and test those directly. For the server, start it with start_supervised!, use its public functions, and check the answers. A call after a cast makes sure that the cast was handled, so no sleep is needed.

Question: How do you replace an HTTP client in tests?
Answer: Define a behaviour with the functions you need, and let the real client and a test version implement it. The code gets the module as an argument or from the configuration. Mox can create the test version and check that it was called.

## Macros write code before it runs
`if`, `def`, `|>` and `assert` are not fixed parts of the compiler. They are **macros**: functions that receive code and return new code while your program is compiled. You will use macros every day and write them rarely. Knowing how they work takes the mystery out of libraries such as Phoenix and Ecto.

### Code is data

Every piece of Elixir code can be shown as plain data. `quote` gives you this form, the **abstract syntax tree**, or AST:

```text
iex> quote do: price > 10
{:>, [...], [{:price, [], Elixir}, 10]}
```

Each call is a tuple with three parts: the name, some extra information, and the list of arguments. A macro gets its arguments in this form, and it must return this form.

### A first macro

`quote` builds code as a template, and `unquote` puts a value into the template. This macro checks a condition and, if it fails, shows the code of the condition. A function could not do that, because it would only get `true` or `false`.

```elixir
defmodule Check do
  defmacro must(expression) do
    text = Macro.to_string(expression)

    quote do
      if unquote(expression), do: :ok, else: IO.puts("failed: " <> unquote(text))
    end
  end
end

defmodule Demo do
  require Check

  def run(price) do
    Check.must(price > 10)
    Check.must(price < 10)
  end
end

IO.inspect(Demo.run(5))
```

Output:
```text
failed: price > 10
:ok
```

`Macro.to_string` turns the tree back into text. This happens at compile time, so the finished program contains only the `if` and the ready text. A module must `require` another module before it uses its macros, so that they are compiled first.

### Run an argument once

If a template contains `unquote(expression)` twice, the code runs twice. Bind it first. `bind_quoted` does this for you:

```elixir
defmacro twice(expression) do
  quote bind_quoted: [value: expression] do
    value + value
  end
end
```

`Check.twice(load_price())` now calls `load_price()` only once.

### Hygiene

Variables inside `quote` do not touch variables of the caller, even with the same name. This is called **hygiene**. So the `value` above cannot overwrite a `value` in the function where the macro is used. `var!(name)` turns this off. Avoid it, because the caller cannot see where the change comes from.

### What use does

`use GenServer, restart: :transient` is short for two lines: `require GenServer` and a call of the macro `GenServer.__using__`, with the options. That macro returns code that is added to your module. You can write your own:

```elixir
defmodule Shop.Worker do
  defmacro __using__(_options) do
    quote do
      use GenServer
      require Logger
      alias Shop.Repo
    end
  end
end
```

Now `use Shop.Worker` adds these three lines. Keep such blocks small. A reader of the module cannot see what was added.

### How libraries use macros

- **Ecto** turns `from u in User, where: u.age > 18` into SQL. The macro sees the condition as code, not as a result. It checks it while compiling, and user values become parameters, so SQL injection is not possible there.
- **Phoenix** turns a list of routes into function clauses with patterns. Finding a route is then as fast as calling a function.
- **ExUnit** makes a function from each `test`.

### When to write one

First write a function. A macro is right only if you need the code itself, must control if and when an argument runs, or must create functions from data at compile time. For the last case a macro is often not even needed:

```elixir
defmodule Status do
  for {name, code} <- [ok: 200, missing: 404] do
    def code(unquote(name)), do: unquote(code)
  end
end

IO.inspect(Status.code(:missing))
```

Output:
```text
404
```

The body of a module is normal code that runs during compilation. The `for` defines one clause for each pair.

Macros have a cost. Errors appear in code that nobody wrote, a change of the macro compiles every module that uses it again, and tools understand less. Put the logic into a normal function, and let the macro only build the call.

### Key points

- A macro receives code and returns code while the program is compiled.
- `quote` makes a template, and `unquote` puts values into it.
- Bind an argument once, for example with `bind_quoted`.
- Write a function first, and a macro only if a function cannot do it.

### Questions

Question: What is the difference between a macro and a function?
Answer: A function gets values when the program runs. A macro gets the code of its arguments while the program is compiled and returns new code that takes its place. So a macro can decide if an argument runs at all, or show its text.

Question: What does hygiene mean for macros?
Answer: Variables that are created inside a quote block live in their own scope. They cannot clash with variables of the caller by accident. You can break this with var!, but it makes code hard to follow.

Question: Why does Ecto use macros for queries?
Answer: The macro sees the condition as code and can translate it to SQL. It checks the query while compiling and turns outside values into parameters. A function would only get the result of the comparison.

## Phoenix, Ecto and releases
Most Elixir jobs are about web services. You should know the main parts, even if this course does not teach each in full.

### The path of a request

**Phoenix** is the web framework. Each connection runs in its own process. A request passes through **plugs**, which are small functions that take the connection and return it changed: read the session, check the user, set a header. The router then picks a controller function.

```elixir
scope "/api", ShopWeb do
  pipe_through :api
  get "/orders/:id", OrderController, :show
end
```

```elixir
def show(conn, %{"id" => id}) do
  case Orders.fetch(id) do
    {:ok, order} -> json(conn, %{id: order.id, total: order.total})
    {:error, :not_found} -> conn |> put_status(404) |> json(%{error: "not found"})
  end
end
```

`conn` holds everything about the request and the answer. The parameters come as a map with string keys, so a pattern takes the `id` out. `Orders` is a **context**, a plain module with the rules of your business. The controller only translates between HTTP and the context. Keep it this way, because the context can then be tested and used without the web.

If a request process crashes, only this one request gets an error page.

### LiveView and channels

A **channel** is a lasting connection over a WebSocket. **LiveView** builds on it: the server keeps the state of a page in a process, and when the state changes, only the changed parts of the HTML are sent. You write interactive pages with little JavaScript. The cost is a process with its memory for each open page and a round trip to the server for each action. **PubSub** sends a message to all processes that follow a topic, also on other servers. So one user's change appears for all.

### Ecto and the database

**Ecto** has four parts: a **schema** maps a table to a struct, a **query** describes what to read, the **Repo** talks to the database, and a **changeset** checks changes before they are saved.

```elixir
def changeset(user, params) do
  user
  |> cast(params, [:email, :age])
  |> validate_required([:email])
  |> validate_number(:age, greater_than: 17)
  |> unique_constraint(:email)
end
```

`cast` takes only the listed fields from the outside data, so nobody can set `admin` by adding a parameter. `unique_constraint` turns the error of the database index into a normal message. Checking first with a query would not be safe, since two requests can check at the same moment.

Ecto never loads related rows in silence. You ask for them with `preload`. So a query per row, the famous **N+1 problem**, is visible in the code. Several changes that belong together go into `Repo.transact` or an `Ecto.Multi`.

### Configuration and releases

`config/runtime.exs` runs when the program starts, and this is the place to read environment variables. Other files in `config` are read when you build. A classic mistake is to read a secret there: the value of the build machine is then fixed in the program.

`mix release` creates a folder with your program, all libraries and the virtual machine. The server needs no Elixir. Start it with `bin/shop start`, and connect to the running system with `bin/shop remote`. In a container, build in one stage and copy the release into a small image with the same operating system. Run the database migrations with a small function in the release, because Mix is not in it.

### More than one server

Several BEAM nodes can form a **cluster**. Then `send` and PubSub work across machines. The library `libcluster` finds the other nodes. Be careful: a registry is per node, and when the network splits, both halves go on. If only one server may do a job, use a lock in the database or a job queue such as Oban.

### Watch it

Libraries send **Telemetry** events for each request and query. Collect them as metrics. Watch response times, queue lengths of important processes, the waiting time for a database connection, and memory by type. Send logs as JSON with a request id.

### Exercise

A sign-up form checks with a query that an email is free, and then inserts the user. Sometimes two accounts with the same email appear. Explain why, and give the fix.

### Solution

Two requests run in two processes. Both check before either has inserted, and both find the email free. Add a unique index in a migration, and `unique_constraint(:email)` to the changeset. The database then refuses the second insert, and the user sees a normal form error. The early query may stay as a hint for the user, but it is not the protection.

### Key points

- Plugs change the connection step by step, and contexts hold the rules.
- `cast` limits which fields outside data can set.
- A unique index with `unique_constraint` is the safe check.
- Read secrets in `runtime.exs`, and deploy with `mix release`.

### Questions

Question: What is a changeset for?
Answer: It takes outside data, keeps only the allowed fields, converts types, checks rules and collects errors. Only a valid changeset is saved. It also turns database constraints into messages for the user.

Question: When is LiveView a poor choice?
Answer: When the page must work offline, when users have slow connections and every action needs an instant answer, or when the interface is mostly client logic, such as a drawing tool. Each open page also holds a process and a connection on the server.

Question: A release works on the build server but uses the wrong database in production. Where do you look?
Answer: Probably the address is read in config.exs or prod.exs, which run at build time, so the value was fixed there. Move it to config/runtime.exs, which reads the environment when the program starts.

Question: Why do Elixir teams put business code into contexts?
Answer: A context is a plain module with functions for one area, such as orders. Controllers, LiveViews and background jobs all call it. The rules are then in one place, and they can be tested without a web request.

## Project: a job queue with retries
You will build a small job queue. It runs jobs in the background, only a few at a time. When a job fails, it tries again, up to three times. No job may hurt the queue or another job. You will use a GenServer, a task supervisor and a supervision tree together.

### Step 1: who does what

- The **queue** is a GenServer. It keeps the waiting jobs, the running jobs and the results. It must never run a job itself, because then nobody could reach it while the job runs.
- Each **job** runs in its own task, under a `Task.Supervisor`. If it fails, only this task ends.
- A **supervisor** starts the task supervisor first and then the queue.

### Step 2: the state

The state is a map with the limit, the waiting jobs, the running jobs and the results. `:queue` from Erlang is a list that is fast at both ends. A waiting entry is `{name, job, attempt}`. The running jobs are a map from the reference of the task to its entry, because every message about a task carries that reference.

### Step 3: start and finish jobs

`start_jobs` does nothing when the limit is reached. Otherwise, it takes the next entry, starts a task and calls itself again. It is called after each change, so free places are always filled.

`async_nolink` starts a task that is monitored but not linked. The queue then gets one of two messages:

- `{ref, value}`: the job is done. `Process.demonitor(ref, [:flush])` removes the second message that would follow when the task ends.
- `{:DOWN, ref, :process, pid, reason}`: the job failed. It goes back into the queue with a higher attempt number, or it is marked as failed.

```elixir
:logger.set_primary_config(:level, :none)

defmodule JobQueue do
  use GenServer
  @max_attempts 3

  def start_link(limit) do
    GenServer.start_link(__MODULE__, limit, name: __MODULE__)
  end

  def push(name, job), do: GenServer.call(__MODULE__, {:push, name, job})
  def results, do: GenServer.call(__MODULE__, :results)

  @impl true
  def init(limit) do
    {:ok, %{limit: limit, waiting: :queue.new(), running: %{}, results: %{}}}
  end

  @impl true
  def handle_call({:push, name, job}, _from, state) do
    {:reply, :ok, state |> enqueue({name, job, 1}) |> start_jobs()}
  end

  def handle_call(:results, _from, state), do: {:reply, state.results, state}

  @impl true
  def handle_info({ref, value}, state) when is_reference(ref) do
    Process.demonitor(ref, [:flush])
    {{name, _job, _attempt}, state} = take_running(state, ref)
    {:noreply, state |> save(name, {:ok, value}) |> start_jobs()}
  end

  def handle_info({:DOWN, ref, :process, _pid, _reason}, state) do
    {{name, job, attempt}, state} = take_running(state, ref)

    state =
      if attempt < @max_attempts,
        do: enqueue(state, {name, job, attempt + 1}),
        else: save(state, name, :failed)

    {:noreply, start_jobs(state)}
  end

  defp enqueue(state, entry) do
    %{state | waiting: :queue.in(entry, state.waiting)}
  end

  defp save(state, name, result), do: put_in(state.results[name], result)

  defp take_running(state, ref) do
    {entry, running} = Map.pop!(state.running, ref)
    {entry, %{state | running: running}}
  end

  defp start_jobs(state) when map_size(state.running) >= state.limit, do: state

  defp start_jobs(state) do
    case :queue.out(state.waiting) do
      {:empty, _} ->
        state

      {{:value, {_name, job, _attempt} = entry}, waiting} ->
        task = Task.Supervisor.async_nolink(JobTasks, job)
        running = Map.put(state.running, task.ref, entry)
        start_jobs(%{state | waiting: waiting, running: running})
    end
  end
end

children = [{Task.Supervisor, name: JobTasks}, {JobQueue, 2}]
{:ok, _} = Supervisor.start_link(children, strategy: :rest_for_one)
{:ok, tries} = Agent.start_link(fn -> 0 end)

flaky = fn ->
  n = Agent.get_and_update(tries, fn n -> {n + 1, n + 1} end)
  if n < 3, do: raise("not yet"), else: "try #{n}"
end

JobQueue.push("mail", fn -> "sent" end)
JobQueue.push("flaky", flaky)
JobQueue.push("broken", fn -> exit(:no_disk) end)

Process.sleep(500)
JobQueue.results() |> Enum.sort() |> Enum.each(&IO.inspect/1)
```

Output:
```text
{"broken", :failed}
{"flaky", {:ok, "try 3"}}
{"mail", {:ok, "sent"}}
```

The flaky job failed twice and then worked. The broken one failed three times. The queue itself was never in danger.

### Step 4: what is missing for real use

- **Waiting between attempts.** Trying again at once rarely helps when a service is down. Send yourself a message with `Process.send_after`, and wait longer after each failure.
- **Lasting storage.** The jobs are in memory, so they are lost when the system stops. Oban stores them in PostgreSQL.
- **Jobs that never end.** Add a time limit per job, and stop the task with `Task.Supervisor.terminate_child`.
- **Repeats.** A job may run twice, for example if it did its work and failed just before the end. So make jobs **idempotent**: running one twice has the same effect as once.

### Why the supervisor uses rest_for_one

If the task supervisor fails, all running tasks are gone with it. The queue would hold references to tasks that no longer exist. It would get `:DOWN` messages for them, but starting it again gives a clean state that is easy to reason about. In the other direction, a failure of the queue leaves the task supervisor alone. The tasks that still run finish, and nobody takes their results. Is this acceptable? For mails, perhaps not, and that is why lasting storage is in the list above.

### Exercise

Add a function `JobQueue.stats/0` that returns the numbers of waiting, running and finished jobs as a map. Show the callback.

### Solution

```elixir
def stats, do: GenServer.call(__MODULE__, :stats)

def handle_call(:stats, _from, state) do
  stats = %{
    waiting: :queue.len(state.waiting),
    running: map_size(state.running),
    finished: map_size(state.results)
  }

  {:reply, stats, state}
end
```

The clause belongs next to the other `handle_call` clauses, because the clauses of one function must stand together. The call is fast, so it does not disturb the queue.

### Key points

- The queue only decides, and the work runs in tasks.
- `async_nolink` reports a result or a failure as a message.
- Match messages to jobs by the reference of the task.
- Jobs should be idempotent, because a retry may repeat work.

### Questions

Question: Why does the queue not run the jobs in its own callbacks?
Answer: It handles one message at a time, so a long job would block push and results for everyone. A failing job would also crash the queue and lose its state. In a separate task, only the job is affected.

Question: What does Process.demonitor(ref, [:flush]) do here?
Answer: The result has arrived, so the :DOWN message at the end of the task is no longer needed. The call stops the monitor, and flush removes the message if it is already in the mailbox. Without it, the queue would treat the finished job as failed.

Question: What does it mean that a job is idempotent, and how do you reach it?
Answer: Running it twice leaves the same state as running it once. Store a unique key for each job and check it when you write, use an insert that ignores duplicates, or give the key to the outside service. It matters because retries can repeat a job that had already done its work.
