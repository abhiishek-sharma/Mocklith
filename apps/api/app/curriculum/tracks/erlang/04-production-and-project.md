---
title: The virtual machine, releases and a project
level: advanced
---

## Small heaps and fair scheduling
You can write Erlang for months without knowing how the BEAM works. When a system under load becomes slow or eats memory, you need this lesson.

### Scheduling by reductions

The machine starts one **scheduler** thread per core. Each has a queue of processes that are ready. A process gets a budget of work, counted in **reductions**, which are roughly function calls. When the budget is used, another process runs. This keeps response times steady under load: one busy process cannot freeze the others. A scheduler with nothing to do takes processes from another one.

Native C functions, called **NIFs**, are not interrupted. A long one must yield by itself or run on a **dirty scheduler**, a separate thread for such work. A crash in a NIF stops the whole virtual machine, so none of the protection of Erlang applies to it.

### Memory of a process

Each process has its own heap and its own garbage collection, so one busy process does not pause all the others. The collector has two generations: new data is checked often, and data that survived is checked rarely. When a process ends, its memory is freed at once, without a search.

Two habits follow from this. Give short jobs their own process, and their garbage disappears with them. And a process that sleeps for long after heavy work may keep a large heap. `erlang:hibernate` or the `hibernate` option in OTP results shrinks it.

### Messages and binaries

Messages are copied between heaps. A large term sent to ten processes is copied ten times. Binaries larger than 64 bytes are the exception. They are stored outside, shared and counted by references. This makes network servers fast, because the data of a packet is not copied from process to process.

The sharing has a trap. A part cut out of a large binary only points into it, so the whole one stays in memory.

```erlang
-module(main).
-export([main/1]).

main(_) ->
    Packet = binary:copy(<<"x">>, 100000),
    Part = binary:part(Packet, 0, 100),
    io:format("~p~n", [binary:referenced_byte_size(Part)]),
    Own = binary:copy(Part),
    io:format("~p~n", [binary:referenced_byte_size(Own)]).
```

Output:
```text
100000
100
```

If you keep parts for a long time, for example as keys in a table, copy them with `binary:copy/1`.

### Look at a running system

```erlang
Info = erlang:process_info(Pid, [message_queue_len, memory, reductions]),
io:format("~p~n", [Info]),
io:format("~p~n", [erlang:memory()]).
```

| Sign | Likely meaning |
|---|---|
| long message queue | the process cannot keep up |
| `binary` memory grows | parts of large binaries are kept |
| `atom` memory grows | atoms are made from input |
| `ets` memory grows | a table without cleanup |
| many processes of one kind | workers do not end |

`observer:start()` shows all this in a window. The library `recon` is made for production: it lists the largest processes and traces calls with a limit, so that the tracing itself does no harm.

### Overload

If work arrives faster than it is done, queues grow until memory is gone. No scheduler can fix that. Put a limit at the entrance: a maximum number of workers, a `call` in place of a `cast`, or a clear "busy" answer. Refusing some requests early is better than answering all of them too late.

### Speed

The just-in-time compiler turns BEAM code into machine code when it is loaded, so no option is needed. Usually the design matters more: too many messages, a central process or text as lists. Find the hot place with `tprof` or `eprof`, and measure single functions with `timer:tc`.

### Exercise

A log server receives lines with `cast` from 5000 processes and writes them to a slow disk. At peak time the system runs out of memory. Explain and give two changes.

### Solution

`cast` never waits, so the senders are faster than the disk, and the mailbox of the log server grows without limit. First, let senders use `call`, at least when the queue is long, so that they are slowed down. Second, write many lines at once: collect what is waiting and write it as one iolist. If losing some lines is acceptable, drop low levels when the queue passes a limit, and count what was dropped. The `logger` of OTP works in this way.

### Key points

- Reductions give each process a fair share of a scheduler.
- Each process has its own heap, and memory is freed when it ends.
- Large binaries are shared, so copy small parts that you keep.
- Limit work at the entrance, because queues have no upper limit.

### Questions

Question: Why can a slow native function hurt an Erlang system more than a slow Erlang function?
Answer: Erlang code is stopped after its budget of reductions so others can run. A normal NIF is not interrupted, so it holds a scheduler thread, and other processes wait until it returns.

Question: Why does garbage collection rarely cause long pauses in Erlang?
Answer: Each process has a small heap of its own and is collected alone, while the others go on. Many processes end before they need a collection, and then their memory is simply freed.

Question: What do you check first when an Erlang node gets slow?
Answer: The message queue lengths, because a long queue points directly at the process that cannot keep up. Then the scheduler use, memory by type, and the state of that process with sys:get_state or process_info.

## Loading new code and talking between nodes
Two abilities of the BEAM are rare elsewhere: replacing code while the system runs, and sending messages to processes on another machine as if they were local. Both come from the world of telephone exchanges. You should know what they can do and when not to use them.

### Two versions of a module

The virtual machine keeps two versions of a module, **current** and **old**. A process moves to the new version only when it makes a call that includes the module name, such as `?MODULE:loop(State)`. A plain `loop(State)` stays in the version it is running.

```erlang
loop(State) ->
    receive
        {add, N} ->
            loop(State + N);
        upgrade ->
            ?MODULE:loop(State);
        {get, From} ->
            From ! {value, State},
            loop(State)
    end.
```

For the call with the module name, `loop/1` must be exported. Before a third version loads, the oldest one is purged, and any process still running it is killed.

In development, `c(shop)` in the shell or a tool that watches files loads new code after each change. The state of the running processes is kept, which makes trying things out very fast.

### Upgrades in production

The new code may expect another shape of the state. In OTP behaviours, the callback `code_change/3` turns the old state into the new one. A full upgrade of a release also needs a plan that says in which order modules are replaced. This is hard to test, and a mistake shows only in the running system. So many teams use **rolling restarts**: start new servers, move the traffic, stop the old ones. Keep hot loading for systems that cannot drop connections, and for loading one small fix or some extra logging by hand.

### Nodes

A running virtual machine with a name is a **node**. Start two shells:

```bash
erl -sname a -setcookie demo
erl -sname b -setcookie demo
```

In the shell of `a`, on a machine with the name `host`:

```text
(a@host)1> net_adm:ping(b@host).
pong
(a@host)2> spawn(b@host, fun() -> io:format("on ~p~n", [node()]) end).
on b@host
<9012.95.0>
(a@host)3> {shop, b@host} ! hello.
hello
```

A pid from another node works like a local one. Links and monitors work too, and they report a lost connection with the reason `noconnection`. `erpc:call(Node, Module, Function, Args)` calls a function elsewhere. The module `pg` keeps groups of processes across nodes.

### What does not disappear

The network is still there, although the syntax hides it.

- A message can be lost when the connection breaks.
- You cannot tell a slow node from a dead one. After a time limit, the work may or may not have been done.
- In a **net split**, two halves run on without each other. Both may think that they are in charge. When they meet again, their data can differ, and somebody must decide which is right.
- By default, every node connects to every other one. This is fine for some dozens of nodes and not for hundreds.

So design messages between nodes to be safe to repeat, and keep lasting truth in one place, such as a database.

### Security

The **cookie** is only a shared word that keeps clusters apart. Whoever knows it and can reach the port can run any code on all nodes. So never open the distribution ports to the internet. Put the nodes into a private network, and use TLS for the connection between them if the network is not yours alone. The function `binary_to_term` on data from outside is dangerous too. Use the option `[safe]`, or better a format such as JSON.

### Exercise

Two nodes each keep a counter of free seats for the same event. The network between them breaks for a minute, and both sell the last seat. What went wrong, and what would you do?

### Solution

Both nodes went on during the net split, and nobody could check with the other. For seats, a wrong sale is worse than a refused one. So one place must decide: a database row with a condition such as "only if seats are left", or a majority of an odd number of nodes, where the smaller side stops selling. If short refusals are not acceptable, you can sell from a fixed share per node, so each half can sell only its own seats.

### Key points

- Current and old code exist side by side, and a call with the module name switches.
- Rolling restarts are simpler than hot upgrades for most systems.
- Remote pids work like local ones, but the network can fail.
- The cookie is not strong security, so protect the ports.

### Questions

Question: You loaded a new version of a module, but a long-running process still behaves the old way. Why?
Answer: The process keeps calling itself with a plain local call, which stays in the old version. It moves to the new code only when it makes a call with the module name in front.

Question: What is a net split, and why is it hard?
Answer: The connection between groups of nodes breaks, while each group keeps running. Each side sees the others as down and may take over their work, so data and roles can conflict. You must choose between refusing work on one side and repairing differences later.

Question: Is it safe to connect Erlang nodes over the internet with a long cookie?
Answer: No. The cookie only checks that both know a word, and a connected node can run any code. Use a private network or a VPN, limit the ports with a firewall and add TLS with certificates.

## Projects, tests and releases
A real Erlang project is an application, or several, with libraries, tests and a package for the server. The common tool is **rebar3**.

### A project

`rebar3 new app name=shop` creates a library application, and `rebar3 new release name=shop` one that can be shipped.

```text
shop/
  rebar.config        libraries and settings
  src/shop.app.src    the application resource
  src/shop_app.erl    starts the top supervisor
  src/shop_sup.erl    the top supervisor
  test/               tests
  config/sys.config   settings for the release
  config/vm.args      settings for the virtual machine
```

```erlang
{erl_opts, [debug_info, warnings_as_errors]}.
{deps, [{cowboy, "2.12.0"}]}.
{relx, [{release, {shop, "1.0.0"}, [shop, sasl]},
        {include_erts, true}]}.
```

Libraries come from Hex, the archive that Elixir uses too. `rebar.lock` holds the exact versions. Commit it.

| Command | Effect |
|---|---|
| `rebar3 compile` | build |
| `rebar3 shell` | a shell with the project started |
| `rebar3 eunit` | unit tests |
| `rebar3 ct` | Common Test suites |
| `rebar3 dialyzer` | look for wrong types |
| `rebar3 xref` | find calls to functions that do not exist |
| `rebar3 as prod release` | build the package for the server |

### Unit tests with EUnit

```erlang
-module(price_tests).
-include_lib("eunit/include/eunit.hrl").

tax_test() ->
    ?assertEqual(220, price:with_tax(200, 10)).

bad_input_test() ->
    ?assertMatch({error, _}, price:parse("4x")).

server_test_() ->
    {setup,
     fun() -> {ok, Pid} = counter:start_link(0), Pid end,
     fun(Pid) -> gen_server:stop(Pid) end,
     fun(_Pid) -> [?_assertEqual(1, counter:add(1))] end}.
```

A function whose name ends in `_test` is a test. One that ends in `_test_`, with an underscore, returns a description of tests, here with start and clean-up. `?assertEqual` takes the expected value first.

**Common Test** is for larger tests: start the whole application, open real connections, use several nodes. A suite is a module `..._SUITE` with `all/0` and functions such as `init_per_testcase/2`. **PropEr** adds property tests, which check a rule with many random values. It can even create random series of calls to a server and compare the answers with a simple model.

### Types with Dialyzer

Erlang has no type check at compile time, but you can describe types:

```erlang
-type reason() :: not_a_number | too_large.
-spec parse(string()) -> {ok, integer()} | {error, reason()}.
```

**Dialyzer** studies the whole program and reports what can never work, for example a pattern that can never fit. It gives no false alarms in its normal mode, but it does not find everything. A tool with stricter checks is `eqwalizer`. Specs also serve as documentation, so write them for every exported function.

### Releases

A **release** is a folder with your applications, the needed parts of OTP and the virtual machine. The server needs no Erlang. Start it with `bin/shop foreground` in a container or `bin/shop daemon` on a machine, and open a shell in the running system with `bin/shop remote_console`.

`sys.config` holds the application settings. With the file name `sys.config.src`, parts such as `${PORT}` are replaced by environment variables at the start. `vm.args` sets the node name, the cookie and limits such as `+P`, the maximum number of processes.

### Logging

Use the macros of `logger`, and give a map in place of a finished text:

```erlang
-include_lib("kernel/include/logger.hrl").

?LOG_WARNING(#{what => payment_failed, order => Id, reason => Reason}).
```

Handlers decide where it goes and in which format. The logger protects itself: under heavy load it first slows down the callers and then drops messages. Crash reports of OTP processes arrive here by themselves. Read them from the top: the reason, the last message and the state.

### Libraries and systems to know

Cowboy (HTTP server), Ranch (connections), Gun and Hackney (HTTP clients), epgsql (PostgreSQL), poolboy (a pool of workers), gproc (process names), telemetry (metrics). Well-known systems written in Erlang are RabbitMQ, CouchDB and ejabberd.

### Key points

- rebar3 builds, tests and packages a project.
- EUnit is for small tests, Common Test for whole systems, PropEr for rules.
- Dialyzer reports only certain errors, so take each report seriously.
- A release contains the virtual machine, so the server needs no Erlang.

### Questions

Question: What does Dialyzer guarantee?
Answer: When it reports a problem in its normal mode, there is a real contradiction in the code. The other way round is not true: a clean result does not prove that the program has no type errors. More specs help it to find more.

Question: When do you use Common Test and not EUnit?
Answer: EUnit fits small functions and single servers. Common Test fits tests that start applications, use real connections or several nodes, and need set-up at several levels, with logs for each case.

Question: How do you give a release different settings for test and production?
Answer: Put environment variables into sys.config.src, and they are filled in when the release starts. So the same package runs everywhere. Secrets come from the environment or a secret store and are never in the repository.

## Project: a chat room that survives its members
You will build a chat room. Members are processes. They join with a name, and everything one says reaches all others. If a member crashes or closes its connection, the room notices and tells the rest. This small design is the heart of real chat servers.

### Step 1: which processes?

- One process per **room**: a `gen_server` that knows its members.
- One process per **member**. In a real system this is the process that handles the network connection.

The room must not depend on its members, so it uses monitors and no links.

### Step 2: the state

The room keeps a map from the monitor reference of each member to `{Pid, Name}`. Why the reference as the key? When a member ends, the `'DOWN'` message brings this reference, and the entry is found at once.

### Step 3: the messages

- `join` is a `call`: the member wants to know that it worked. The caller's pid is in the `From` argument, so nobody can sign up someone else by mistake. A name that is already taken gives an error.
- `say` is a `call` as well. A member that talks very fast is then slowed down by the room.
- `'DOWN'` arrives in `handle_info`.

The room sends plain messages `{room, Text}` to its members. It does not wait for them, so a slow member cannot block the room.

```erlang
-module(main).
-mode(compile).
-behaviour(gen_server).
-export([main/1, join/2, say/2]).
-export([init/1, handle_call/3, handle_cast/2, handle_info/2]).

join(Room, Name) -> gen_server:call(Room, {join, Name}).
say(Room, Text) -> gen_server:call(Room, {say, Text}).

init([]) -> {ok, #{}}.

handle_call({join, Name}, {Pid, _}, Members) ->
    Taken = [N || {_, N} <- maps:values(Members), N =:= Name],
    case Taken of
        [] ->
            tell(Members, Pid, [Name, " joined"]),
            Ref = erlang:monitor(process, Pid),
            {reply, ok, Members#{Ref => {Pid, Name}}};
        _ ->
            {reply, {error, name_taken}, Members}
    end;
handle_call({say, Text}, {Pid, _}, Members) ->
    case [N || {P, N} <- maps:values(Members), P =:= Pid] of
        [Name | _] ->
            tell(Members, Pid, [Name, ": ", Text]),
            {reply, ok, Members};
        [] ->
            {reply, {error, not_a_member}, Members}
    end.

handle_cast(_, Members) -> {noreply, Members}.

handle_info({'DOWN', Ref, process, Pid, _Reason}, Members) ->
    case maps:take(Ref, Members) of
        {{Pid, Name}, Rest} ->
            tell(Rest, Pid, [Name, " left"]),
            {noreply, Rest};
        error ->
            {noreply, Members}
    end.

tell(Members, Sender, Text) ->
    [P ! {room, Text} || {P, _} <- maps:values(Members), P =/= Sender],
    ok.

show_next() ->
    receive
        {room, Text} -> io:format("mina sees: ~s~n", [Text])
    after 1000 ->
        io:format("nothing~n")
    end.

main(_) ->
    {ok, Room} = gen_server:start_link(?MODULE, [], []),
    io:format("~p~n", [say(Room, "anyone here?")]),
    ok = join(Room, "mina"),
    Omar = spawn(fun() ->
        ok = join(Room, "omar"),
        ok = say(Room, "hello"),
        receive crash -> exit(no_network) end
    end),
    show_next(),
    show_next(),
    io:format("~p~n", [join(Room, "omar")]),
    Omar ! crash,
    show_next().
```

Output:
```text
{error,not_a_member}
mina sees: omar joined
mina sees: omar: hello
{error,name_taken}
mina sees: omar left
```

The text is an iolist, `[Name, ": ", Text]`, so nothing is joined until it is printed.

### Step 4: from here to a real server

- **Many rooms.** A `simple_one_for_one` supervisor starts rooms, and a registry maps names to pids.
- **Network.** A listener accepts a connection and starts a member process for it. When the connection closes, that process ends, and the room sees it without extra code.
- **History.** The room is started again without its members after a crash. The members should monitor the room and join again. Keep old messages in a database if they matter.
- **Slow readers.** A member that does not read its messages gets a long mailbox. Let the member process watch its own queue and close the connection when it is too long.

### Test the room without a network

The room knows nothing about connections, and this makes it easy to test. A test process joins, a second one is started with `spawn`, and the test waits for the messages with a time limit, just like `show_next` does. Three cases matter most: a name that is taken, a member that ends with an error, and a member that ends normally. For the last one the room must also say "left", because a monitor reports every end, with the reason `normal`. A test like this takes some milliseconds. The code that reads from a socket then needs only a few tests of its own.

Note also what the room does not do. It does not know if a member has read a text. If you need that, the member must send an answer, and you must decide what happens when none comes.

### Exercise

Add a function `members(Room)` that returns the sorted names. Write the interface function and the callback clause.

### Solution

```erlang
members(Room) -> gen_server:call(Room, members).

handle_call(members, _From, Members) ->
    Names = [Name || {_, Name} <- maps:values(Members)],
    {reply, lists:sort(Names), Members};
```

The clause ends with a semicolon, because it stands before the other clauses of `handle_call`. The state is returned unchanged.

### Key points

- One process per room and per connection keeps failures small.
- The room monitors its members, so it learns about every end.
- The pid of the caller comes from `From` and not from the message.
- Sending to members does not wait, so a slow one cannot block the room.

### Questions

Question: Why does the room monitor its members and not link to them?
Answer: With a link, a crash of one member would end the room, or the room would have to trap exits. A monitor gives the room a message and leaves it untouched. Also the end of the room does not kill the members, which can join a new one.

Question: How does the room find out that a client lost its network connection?
Answer: The process that handles the connection ends when the connection closes. The room has a monitor on it and gets a DOWN message with the reference, removes the entry and tells the others.

Question: What limits the size of one room, and what could you do about it?
Answer: One process sends each text to all members, one after the other. With very many members and many texts, it becomes the bottleneck. You can let several helper processes each serve a part of the members, or split the room into groups that pass texts on.
