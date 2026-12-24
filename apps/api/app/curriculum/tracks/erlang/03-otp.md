---
title: OTP building blocks
level: advanced
---

## gen_server: a server without the loop
The server loop that you wrote by hand has gaps. What if the server is gone when you call it? What if an unknown message arrives? How does it stop cleanly? **OTP** has solved these questions once, in modules called **behaviours**. A behaviour contains the general part. You write a **callback module** with the special part. `gen_server` is the most used one.

### A first server

```erlang
-module(main).
-mode(compile).
-behaviour(gen_server).
-export([main/1, start_link/1, add/1, reset/0]).
-export([init/1, handle_call/3, handle_cast/2]).

start_link(First) ->
    gen_server:start_link({local, counter}, ?MODULE, First, []).

add(N) -> gen_server:call(counter, {add, N}).
reset() -> gen_server:cast(counter, reset).

init(First) -> {ok, First}.

handle_call({add, N}, _From, Total) ->
    {reply, Total + N, Total + N}.

handle_cast(reset, _Total) ->
    {noreply, 0}.

main(_) ->
    {ok, _Pid} = start_link(10),
    io:format("~p~n", [add(5)]),
    io:format("~p~n", [add(2)]),
    reset(),
    io:format("~p~n", [add(1)]).
```

Output:
```text
15
17
1
```

`?MODULE` is a **macro**, a name that the compiler replaces, here with the name of the module. The line `-mode(compile)` matters only for scripts. `{local, counter}` registers the name `counter`.

The file has two halves. `start_link`, `add` and `reset` are the interface, and they run in the process of the caller. The callbacks run in the server. Keep the messages, such as `{add, N}`, private to this module. Then you can change them without touching the callers.

### The callbacks

| Callback | Called for | Common results |
|---|---|---|
| `init/1` | start | `{ok, State}`, `{stop, Reason}` |
| `handle_call/3` | `gen_server:call` | `{reply, Reply, State}`, `{noreply, State}` |
| `handle_cast/2` | `gen_server:cast` | `{noreply, State}`, `{stop, Reason, State}` |
| `handle_info/2` | every other message | `{noreply, State}` |
| `handle_continue/2` | after `{continue, Term}` in a result | `{noreply, State}` |
| `terminate/2` | the end, if possible | ignored |

`call` waits up to 5 seconds by default and then the caller exits with `timeout`. It monitors the server, so if the server dies, the caller learns it at once. `cast` returns immediately and tells you nothing. Use `call` unless you have a reason. It also slows down callers when the server cannot keep up.

### Rules for good servers

- **Never block.** While a callback runs, all other requests wait. Give slow work to another process. Then answer later: return `{noreply, State}`, keep `From`, and call `gen_server:reply(From, Answer)` when the result is there.
- **Start fast.** The process that starts the server waits until `init` returns. Return `{ok, State, {continue, load}}` and do the slow part in `handle_continue`.
- **Do not call yourself.** A `call` from inside a callback to the same server waits for itself until the time limit. Two servers that call each other have the same problem.
- **Handle the unknown.** A message that you did not expect goes to `handle_info`. Log it, and keep the state.
- **Keep the state small and clear.** A record or a map with named fields is better than a tuple with six parts.

### Look inside

`sys:get_state(counter)` returns the state of a running server. `sys:trace(counter, true)` prints each message and answer. Every OTP process supports this, which is a great help when you look for a bug. Do not leave tracing on in production.

### Stopping

A callback can end the server with `{stop, Reason, State}`, or with `{stop, Reason, Reply, State}` when a caller waits. `gen_server:stop(Pid)` asks from outside. The reason `normal` or `shutdown` is a planned end, and every other reason writes an error report. `terminate/2` is called before the end if the server stops by itself or traps exits. So use it for polite clean-up only, and never as the only place where data is saved.

### Exercise

Write the callbacks of a server that hands out numbers: `next()` returns 1, then 2, and so on. `peek()` returns the next number and does not use it up. The state is the next number.

### Solution

```erlang
-module(main).
-mode(compile).
-behaviour(gen_server).
-export([main/1, init/1, handle_call/3, handle_cast/2]).

next() -> gen_server:call(numbers, next).
peek() -> gen_server:call(numbers, peek).

init(First) -> {ok, First}.

handle_call(next, _From, N) -> {reply, N, N + 1};
handle_call(peek, _From, N) -> {reply, N, N}.

handle_cast(_, N) -> {noreply, N}.

main(_) ->
    {ok, _} = gen_server:start_link({local, numbers}, ?MODULE, 1, []),
    io:format("~w~n", [[next(), next(), peek(), next()]]).
```

Output:
```text
[1,2,3,3]
```

Because the server handles one call at a time, two callers can never get the same number.

### Key points

- The behaviour runs the loop, and you write the callbacks.
- Interface functions run in the caller, and callbacks run in the server.
- `call` waits and notices a dead server, and `cast` does not.
- A callback must be quick, because all others wait.

### Questions

Question: Why use gen_server instead of your own receive loop?
Answer: It handles the difficult parts in a tested way: replies with references and monitors, time limits, start-up that reports failure, clean stops under a supervisor, and tools to look at the state. Everyone who knows OTP can read the code.

Question: How can a gen_server answer a call later?
Answer: handle_call returns {noreply, State} and stores the From value. When the result is ready, perhaps sent by a worker, the server calls gen_server:reply(From, Answer). Meanwhile it can serve other requests.

Question: A call to a server fails with a timeout, but later you find that the work was done. How is that possible?
Answer: The time limit only ends the waiting of the caller. The request stays in the mailbox, and the server handles it later. So a retry can do the work twice. Make requests safe to repeat, or give each one an id.

## Supervisors, applications and trees
You have seen a small loop that starts a failed worker again. The OTP behaviour `supervisor` does this with clear rules, and all processes of a system hang together in one tree.

### A supervisor and its child

The callback module of a supervisor has one function, `init/1`. It returns the rules and a list of **child specifications**.

```erlang
-module(main).
-mode(compile).
-behaviour(supervisor).
-export([main/1, init/1, start_counter/0]).

init([]) ->
    Flags = #{strategy => one_for_one, intensity => 3, period => 5},
    Counter = #{id => counter, start => {?MODULE, start_counter, []}},
    {ok, {Flags, [Counter]}}.

start_counter() ->
    Pid = spawn_link(fun() -> loop(0) end),
    register(counter, Pid),
    {ok, Pid}.

loop(N) ->
    receive
        {add, From} ->
            From ! {count, N + 1},
            loop(N + 1);
        crash ->
            exit(broken)
    end.

add() ->
    counter ! {add, self()},
    receive {count, N} -> N end.

main(_) ->
    logger:set_primary_config(level, none),
    {ok, _} = supervisor:start_link(?MODULE, []),
    io:format("~p ~p~n", [add(), add()]),
    counter ! crash,
    timer:sleep(200),
    io:format("~p~n", [add()]).
```

Output:
```text
1 2
1
```

The worker is a plain process here to keep the example short. Normally it is a `gen_server`. After the crash, the supervisor started a new one, and its count begins again. The log is switched off so that the error report does not mix with the output.

### The rules

| Strategy | What is restarted when one child fails |
|---|---|
| `one_for_one` | only that child |
| `one_for_all` | all children |
| `rest_for_one` | that child and those started after it |
| `simple_one_for_one` | for many children of one kind, started on demand |

Children start in the order of the list and stop in reverse. So put what others depend on first, and choose `rest_for_one` when later children need the earlier ones.

`intensity => 3, period => 5` means: if there are more than 3 restarts in 5 seconds, give up. The supervisor then stops its children and ends, and its own supervisor decides. This stops an endless circle of restarts when the cause does not go away.

A child specification can also have:

- `restart`: `permanent` (always, the default), `transient` (only after an abnormal end) or `temporary` (never).
- `shutdown`: how many milliseconds the child has for a clean stop, or `brutal_kill`. For a child that is itself a supervisor, use `infinity`.
- `type`: `worker` or `supervisor`.

Do not put work into a supervisor. It must never fail, so it only starts and watches.

### Applications

An **application** is a unit of code that can be started and stopped as a whole, with a resource file `shop.app`:

```erlang
{application, shop,
 [{vsn, "1.0.0"},
  {registered, [shop_sup]},
  {applications, [kernel, stdlib, crypto]},
  {mod, {shop_app, []}},
  {env, [{port, 8080}]}]}.
```

`mod` names the module whose `start/2` starts the top supervisor. `applications` lists what must run before. `application:get_env(shop, port)` reads a setting. Libraries without processes are applications too, but without `mod`.

### Designing the tree

1. List the processes, and say for each what is lost when it fails.
2. Group those that must fail together.
3. Put risky parts, such as connections to the outside, low in the tree and in their own group, so that their restarts do not reach the rest.
4. Keep state that must survive away from the code that is likely to fail.

> A worker should not need an outside service in `init`. If the database is down, `init` fails, the restarts are used up quickly, and the whole system stops. Start without the connection, and try again with a timer.

In the shell, `supervisor:which_children(Pid)` lists the children with their pids, and `supervisor:start_child(Pid, Spec)` adds one while the system runs. The observer draws the whole tree of each application.

### Exercise

A chat system has one process per room, a registry process that maps room names to pids, and a listener that accepts connections. Draw the tree and choose the strategies.

### Solution

The top supervisor uses `rest_for_one` and starts the registry, then a room supervisor, then the listener. The room supervisor uses `simple_one_for_one`, and rooms are `temporary` or `transient`, since an empty room may end normally. If a room fails, only its members notice. If the registry fails, the room supervisor and the listener are started again too, because old rooms would not be found any more. The listener is last, so no connection arrives before the rest is ready.

### Key points

- A supervisor only starts, watches and restarts.
- Order matters: children start from first to last and stop in reverse.
- Too many restarts in a period end the supervisor and move the problem up.
- An application packs modules, settings and the top supervisor.

### Questions

Question: What do intensity and period mean?
Answer: They limit the restarts. If more than intensity restarts happen within period seconds, the supervisor stops its children and ends. Its parent then decides. So a lasting fault does not cause endless restarts but moves up the tree.

Question: When do you choose one_for_all?
Answer: When the children only make sense together, for example a reader, a writer and a state process for one connection. If one restarts alone, the others hold wrong knowledge about it. Restarting all brings them into one known state.

Question: What is the difference between permanent, transient and temporary?
Answer: permanent children are always restarted, also after a normal end. transient ones are restarted only after an abnormal end, which fits jobs that finish. temporary ones are never restarted, which fits a request that the client can repeat.

## gen_statem: state machines and time
Some processes behave differently depending on their state. A door is locked or open, a call is ringing or connected, and a connection is up or waiting to try again. With `gen_server` you get many clauses that first check a status field. `gen_statem` makes the state part of the structure.

### One function per state

With the mode `state_functions`, each state is a function. It gets the type of the event, the event and the data. This door opens with a code and locks itself after a time.

```erlang
-module(main).
-mode(compile).
-behaviour(gen_statem).
-export([main/1, init/1, callback_mode/0, locked/3, open/3]).

callback_mode() -> state_functions.

init(Code) -> {ok, locked, Code}.

locked({call, From}, {unlock, Code}, Code) ->
    Actions = [{reply, From, opened}, {state_timeout, 100, lock}],
    {next_state, open, Code, Actions};
locked({call, From}, {unlock, _Wrong}, _Code) ->
    {keep_state_and_data, [{reply, From, wrong_code}]};
locked({call, From}, status, _Code) ->
    {keep_state_and_data, [{reply, From, locked}]}.

open(state_timeout, lock, Code) ->
    {next_state, locked, Code};
open({call, From}, _Any, _Code) ->
    {keep_state_and_data, [{reply, From, open}]}.

main(_) ->
    {ok, Door} = gen_statem:start_link(?MODULE, 1234, []),
    io:format("~p~n", [gen_statem:call(Door, {unlock, 1})]),
    io:format("~p~n", [gen_statem:call(Door, {unlock, 1234})]),
    io:format("~p~n", [gen_statem:call(Door, status)]),
    timer:sleep(300),
    io:format("~p~n", [gen_statem:call(Door, status)]).
```

Output:
```text
wrong_code
opened
open
locked
```

Read the first clause of `locked`: the variable `Code` appears twice, so it fits only if the given code equals the stored one. The result names the next state, the data and a list of **actions**. An action can be a reply or a timer. `state_timeout` belongs to the state: if the door leaves `open` for another reason, the timer is cancelled by itself. With a `gen_server` you would have to remember to do this, and an old timer that fires in the wrong state is a classic bug.

### Useful parts

| Part | Meaning |
|---|---|
| `{next_state, Name, Data, Actions}` | change the state |
| `{keep_state, Data, Actions}` | stay, with new data |
| `postpone` | keep this event and try it again after the next change of state |
| `{state_timeout, Ms, Msg}` | a timer that ends with the state |
| `{{timeout, Name}, Ms, Msg}` | a named timer that lives across states |
| `state_enter` in the mode | call the function also when the state begins |

`postpone` is very helpful. A connection that is not ready yet can postpone requests. When it changes to `connected`, they are handled in the right order.

The other mode, `handle_event_function`, uses one function for all states. Then a state can be any value and not only an atom. Choose it when many events are treated the same in all states.

### When to use it

Use `gen_statem` if you can draw the behavior as circles and arrows, and if the same event means different things in different circles. Protocols, connections with retries, payments and devices are good examples. For a server that only stores and answers, `gen_server` is simpler.

### Other behaviours

- `gen_event` is a process with several handlers that each see every event. It is rarely used today.
- `supervisor` you know.
- You can define your own with `-callback`. A module that lists `-callback handle(Request :: term()) -> term().` lets others write modules that you call.

### Try again after a failure

A connection process often has the states `disconnected` and `connected`. In `disconnected`, a timer tries to connect. After each failure, it waits longer, for example 1, 2, 4 and up to 30 seconds, plus a random part. This is called **backoff**. Without the random part, all clients of a server that was down come back in the same second and bring it down again.

### Exercise

Extend the door in words: after three wrong codes, it must refuse every code for one minute. Which state, data and actions do you need?

### Solution

Add a state `blocked`, and keep the number of wrong tries in the data, for example `#{code => 1234, wrong => 0}`. In `locked`, a wrong code adds one. If the number reaches 3, the result is `{next_state, blocked, Data#{wrong := 0}, [{reply, From, blocked}, {state_timeout, 60000, unblock}]}`. In `blocked`, every call is answered with `blocked`, and the event `state_timeout` leads back to `locked`. A right code sets the number back to 0.

### Key points

- `gen_statem` makes the current state the first question, not a field to check.
- A `state_timeout` is cancelled when the state changes.
- `postpone` keeps an event until the state has changed.
- Use growing, partly random waits when you try to connect again.

### Questions

Question: When would you use gen_statem and not gen_server?
Answer: When the reaction to an event depends on a clear state, such as connecting, connected or closing, and when timers belong to these states. It keeps each state in one place, cancels state timers by itself and can postpone events. For simple storing and answering, gen_server is enough.

Question: What does postpone do?
Answer: It keeps the current event and handles it again after the state has changed. A connection can postpone requests while it is connecting. When it is connected, they come in their old order, with no list that you manage yourself.

Question: Why should a reconnect wait a random extra time?
Answer: After a failure many clients try at the same moment. If they all wait the same time, they also return together and overload the server again. A random part spreads them out.
