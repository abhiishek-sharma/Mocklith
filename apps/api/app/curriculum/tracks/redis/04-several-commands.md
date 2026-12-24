---
title: Clients, transactions, scripts and messages
level: intermediate
---

## Clients, connections and pipelines
Redis answers a command in a few microseconds. Yet a page that sends 200 commands takes 100 milliseconds. The time is lost on the way: each command travels to the server and back before the next one starts. This lesson shows how to use connections well and how to send many commands in one trip.

### The protocol in one minute

Client and server talk over a TCP connection with a simple text protocol, **RESP**. A command is sent as a list of strings, and the answer comes back on the same connection. The client may send the second command before the first answer has arrived. The answers come in the same order. This is the base of pipelining.

### A connection pool

Opening a connection needs a network round trip, more with TLS and a login. So client libraries keep connections open.

```python
import redis

pool = redis.ConnectionPool.from_url(
    get_redis_url(),
    max_connections=50,
    decode_responses=True,
    socket_connect_timeout=1,
    socket_timeout=0.5,
    health_check_interval=30,
)
r = redis.Redis(connection_pool=pool)
```

Create the client once per process and share it. `get_redis_url` stands for your way to read the address with its password. The server accepts 10,000 clients by default (`maxclients`). It closes no idle connection by itself (`timeout 0`), but a firewall may.

**Set time limits.** Without `socket_timeout`, a request waits for as long as the network allows when Redis hangs, and soon all your threads wait. For a cache, half a second is a lot.

Decide what your code does when Redis does not answer. For a cache: catch the error, count it, and read from the database. A cache that takes the whole site down when it fails has missed its purpose. But be careful with the database, which suddenly gets all the reads.

Repeats are a matter of thought. After a timeout, you do not know whether the command was executed. `SET` or `DEL` can be sent again. `INCR` or `LPUSH` sent twice counts or adds twice.

### Pipelines

A **pipeline** collects commands in the client and sends them together.

```python
def load_products(r, ids):
    with r.pipeline(transaction=False) as pipe:
        for product_id in ids:
            pipe.hgetall(f"product:{product_id}")
        return pipe.execute()
```

For 200 products, this needs one round trip instead of 200. `execute` returns a list with one result per command, in order. The effect can be calculated:

```python
def total_ms(commands, round_trip_ms, server_us, batch):
    trips = -(-commands // batch)
    return trips * round_trip_ms + commands * server_us / 1000


for batch in (1, 10, 100, 1000):
    print(batch, round(total_ms(1000, 0.5, 5, batch), 1))
```

Output:
```text
1 505.0
10 55.0
100 10.0
1000 5.5
```

With a round trip of 0.5 ms and 5 microseconds of work per command, 1000 commands take 505 ms one by one and 10 ms in batches of 100.

A few facts about pipelines:

- They are **not atomic**. Commands of other clients can run in between. With `transaction=True`, which is the default in this library, the batch is also wrapped in `MULTI` and `EXEC`, and that is the next lesson.
- An error in one command does not stop the others. By default, `execute` raises the first error at the end. With `raise_on_error=False`, you find the errors in the list.
- You cannot use the result of one command in a later one of the same pipeline, because nothing was sent yet. For that, you need a script.
- Do not send a million commands in one batch. Both sides must keep them in memory. Some hundred to a few thousand is a good size.

### MGET, pipeline or script

| Tool | Use when |
|---|---|
| `MGET`, `HMGET`, `SADD` with many items | one command can do it |
| pipeline | many independent commands |
| `MULTI` | they must run without others in between |
| script | a later step depends on an earlier result |

### Loading much data

For a first load, generate the commands as a file and send it with `redis-cli --pipe`. It writes without waiting for answers and reports the number of errors at the end.

```bash
seq 1 100000 | awk '{print "SET key:" $1 " " $1}' | redis-cli --pipe
```

### Several clients in one application

Blocking commands such as `BLPOP`, and subscriptions, hold their connection. Give them a client of their own, with a longer time limit. In asynchronous programs, use the asynchronous variant of the library, `redis.asyncio` in Python, or one slow answer stops the event loop.

The command `CLIENT LIST` shows all connections with their age and last command. Give your program a name with `CLIENT SETNAME`, or in the options of the library, so that you can recognize it there.

### Exercise

A page shows 30 articles. For each one, the code sends `GET article:N`, `SCARD likes:N` and `SISMEMBER likes:N user`. The round trip is 1 ms. How long does it take now, and how do you improve it?

### Solution

30 times 3 is 90 commands, so about 90 ms. Put all of them into one pipeline without a transaction. Then it is one trip and a little work, about 1 to 2 ms. The articles alone could also come from one `MGET`. The results arrive as one flat list, so you must split it into groups of three again. In the code, a small helper function that takes the article ids and returns finished objects hides this detail.

### Key points

- Share one client with a pool per process, and set time limits.
- The network round trip, not Redis, is usually the slow part.
- A pipeline sends many commands in one trip but is not atomic by itself.
- Your application must survive when the cache does not answer.

### Questions

Question: What is pipelining in Redis?
Answer: The client sends many commands without waiting for each answer and reads all answers afterwards. This saves network round trips, which are usually far longer than the execution. It is not a transaction, because commands of other clients may run in between.

Question: What should an application do when its Redis cache is down?
Answer: Use a short timeout, catch the error, and read from the database. It should also limit how many requests hit the database at once, because the cache normally takes most of the load. After several errors, a circuit breaker can skip the cache for some seconds.

Question: Is it safe to repeat a command after a timeout?
Answer: Only if it is idempotent, like SET or DEL. After a timeout the command may have been executed although the answer was lost. An INCR or LPUSH that is repeated can count or add twice. For such cases, use a script with a unique request id.

Question: Why can 1,000 GET commands take half a second when Redis is so fast?
Answer: If they are sent one by one, each waits for a round trip of perhaps half a millisecond. The server itself needs only a few microseconds for each. MGET or a pipeline sends them together, and the time falls to a few milliseconds.

## Transactions with MULTI and WATCH
A single command is atomic. But often two commands belong together: raise a counter **and** set its expiry, or move points from one player to another. `MULTI` and `EXEC` run a group of commands without anyone else in between.

### A group of commands

```text
> MULTI
OK
> INCR rate:7
QUEUED
> EXPIRE rate:7 60
QUEUED
> EXEC
1) (integer) 1
2) (integer) 1
```

After `MULTI`, Redis does not execute the commands but puts them into a queue. `EXEC` runs all of them, one directly after the other, and returns all results. No other client can run a command between them. `DISCARD` empties the queue in place of `EXEC`.

If the connection breaks before `EXEC`, nothing is executed. So the counter can never exist without its expiry.

### There is no rollback

This is the difference to a database that surprises most people.

```text
> SET name "Mina"
OK
> MULTI
OK
> INCR visits
QUEUED
> INCR name
QUEUED
> INCR visits
QUEUED
> EXEC
1) (integer) 1
2) (error) ERR value is not an integer or out of range
3) (integer) 2
> GET visits
"2"
```

The second command failed, and the others were executed anyway. Redis does not undo them. There are two kinds of errors:

- **Before `EXEC`**, for example a misspelled command: Redis remembers it, and `EXEC` refuses the whole group with `EXECABORT`.
- **During `EXEC`**, such as a wrong type: only this command fails.

The second kind is always a mistake in the program, so test your code. A Redis transaction means "all together and without interruption". It does not mean "all or nothing" as in SQL.

### You cannot read and decide inside

Between `MULTI` and `EXEC`, every answer is only `QUEUED`. So you cannot read a balance and decide whether to continue. For that, there are two ways: `WATCH`, or a script.

### WATCH: only if nothing has changed

`WATCH` marks keys. If one of them changes before `EXEC`, the group is not executed and `EXEC` returns `(nil)`. This is **optimistic locking**: you do not lock, you check at the end.

```python
import redis


def transfer(r, source, target, amount):
    with r.pipeline() as pipe:
        for attempt in range(10):
            try:
                pipe.watch(source)
                balance = int(pipe.get(source) or 0)
                if balance < amount:
                    pipe.unwatch()
                    return False
                pipe.multi()
                pipe.decrby(source, amount)
                pipe.incrby(target, amount)
                pipe.execute()
                return True
            except redis.WatchError:
                continue
    raise RuntimeError("too much traffic on one key")
```

Follow it. After `pipe.watch`, the library sends commands at once, so `get` returns a real value. `pipe.multi()` begins to collect. `pipe.execute()` sends the group. If another client changed `source` in the meantime, the library raises `WatchError`, and the loop reads the new balance and tries again.

Here you can see the refusal by hand. The change of the key comes from the same connection, but before `MULTI`, so it counts:

```text
> SET stock 5
OK
> WATCH stock
OK
> SET stock 4
OK
> MULTI
OK
> DECR stock
QUEUED
> EXEC
(nil)
```

`WATCH` ends with `EXEC`, `DISCARD`, `UNWATCH` or the end of the connection.

If many clients work on the same key, most tries fail, and all repeat. Then a script is better.

### In a cluster

All keys of a transaction must be on the same node, and in fact in the same hash slot. The lesson about Redis Cluster shows how to arrange this with braces in the names.

### Which tool

| Need | Use |
|---|---|
| one value, one step | the right single command: `INCR`, `SET NX`, `ZADD GT` |
| several writes together, no decision | `MULTI` |
| read, decide, write, few conflicts | `WATCH` |
| read, decide, write, many conflicts | a Lua script |

Always look for a single command first. Redis has many with conditions built in.

### Exercise

A shop puts an order into Redis: the hash `order:101`, its id into the set `orders:open`, and `+1` for the counter `orders:count`. Write the commands so that nobody sees one without the others. What happens if the server loses power directly after `EXEC`?

### Solution

```text
> MULTI
OK
> HSET order:101 customer 7 total 54
QUEUED
> SADD orders:open 101
QUEUED
> INCR orders:count
QUEUED
> EXEC
1) (integer) 2
2) (integer) 1
3) (integer) 1
```

All three appear together. Whether they survive a loss of power depends on the settings for persistence. With the append only file and `everysec`, the last second can be lost, but the group is written as a unit, so after the restart either all three are there or none.

### Key points

- `MULTI` and `EXEC` run a group without interruption.
- There is no rollback. A command that fails does not stop or undo the others.
- Inside of `MULTI`, you cannot use results. Read before it, protected by `WATCH`.
- `EXEC` returns nil when a watched key has changed, and then you repeat.

### Questions

Question: How does a Redis transaction differ from a transaction in SQL?
Answer: The commands are queued and then run one after another without other clients in between. But there is no rollback: if one command fails during EXEC, the others are still applied. You also cannot read a value and use it inside, because the answers arrive only after EXEC.

Question: What does WATCH do?
Answer: It observes keys on this connection. If any of them is changed before EXEC, the transaction is not executed and EXEC returns nil. The program then reads the new values and tries again. This is optimistic locking.

Question: What is the difference between a pipeline and MULTI?
Answer: A pipeline only saves round trips by sending commands together. Other clients can run commands between them. MULTI and EXEC guarantee that the group runs without interruption. Libraries often combine both, so that a transaction needs only one trip.

Question: One command in a MULTI block has a spelling error. What happens?
Answer: Redis answers with an error when the command is queued and marks the transaction. EXEC then refuses to run anything and returns EXECABORT. This is different from an error during execution, where the other commands are applied.

## Lua scripts and functions
"Take three pieces from the stock, but only if there are at least three." You must read, decide and write, and nobody may come in between. A script does this on the server, in one atomic step and with one network trip.

### The first script

Redis contains an interpreter for **Lua**, a small programming language.

```lua
local stock = tonumber(redis.call("GET", KEYS[1]) or "0")
local wanted = tonumber(ARGV[1])
if stock < wanted then
  return -1
end
return redis.call("DECRBY", KEYS[1], wanted)
```

- `local` creates a variable.
- `redis.call` runs a Redis command. A missing key gives `false`, so `or "0"` supplies a value.
- `KEYS` and `ARGV` are the parameters. Lists in Lua begin at **1**.
- Redis gives numbers as text, so `tonumber` converts them.

You run it with `EVAL`, followed by the number of keys, the keys, and the other arguments:

```text
> SET stock:lamp 5
OK
> EVAL "return redis.call('DECRBY', KEYS[1], ARGV[1])" 1 stock:lamp 3
(integer) 2
```

While a script runs, no other command is executed. So the check and the change belong together. No `WATCH` and no repeat is needed.

### From a program

```python
TAKE_STOCK = """
local stock = tonumber(redis.call("GET", KEYS[1]) or "0")
local wanted = tonumber(ARGV[1])
if stock < wanted then return -1 end
return redis.call("DECRBY", KEYS[1], wanted)
"""

take_stock = r.register_script(TAKE_STOCK)
left = take_stock(keys=["stock:lamp"], args=[3])
```

`register_script` does not send the text each time. The server stores a script under a hash of its text, and the client calls it with `EVALSHA` and this hash. If the server does not know it, for example after a restart, it answers `NOSCRIPT`, and the library sends the full text. This store of scripts is only a cache, so your program must always be able to send the text again.

### Rules for scripts

**Pass every key through `KEYS`.** Do not build key names inside the script. A cluster must know from the outside which node is responsible.

**Never build the text of the script from values.** Put values into `ARGV`. Otherwise every call is a new script that fills the memory, and user input can become code.

**Keep it short.** A script stops the whole server while it runs. After 5 seconds (`busy-reply-threshold`), Redis answers other clients with `BUSY`. `SCRIPT KILL` can end a script that has only read. One that has already written can only be stopped with `SHUTDOWN NOSAVE`, which loses data.

**There is no rollback.** If the script fails in the middle, the writes before stay. `redis.call` raises an error and ends the script, while `redis.pcall` returns the error as a value. So check everything first, and write at the end.

### What comes back

| Lua | Redis answer |
|---|---|
| number | integer, **decimals are cut off** |
| string | string |
| table `{1, 2}` | list |
| `false` or `nil` | nil |
| `true` | integer 1 |

```text
> EVAL "return 3.99" 0
(integer) 3
> EVAL "return tostring(3.99)" 0
"3.99"
> EVAL "return {1, 'two', false, 4}" 0
1) (integer) 1
2) "two"
3) (nil)
4) (integer) 4
```

Return decimals as text. A `nil` inside a table ends the list, so use `false` for a gap.

### A larger example: a check with several keys

A coupon may be used 100 times in total, and once per user.

```lua
if redis.call("SISMEMBER", KEYS[2], ARGV[1]) == 1 then
  return "used"
end
if redis.call("SCARD", KEYS[2]) >= tonumber(ARGV[2]) then
  return "empty"
end
redis.call("SADD", KEYS[2], ARGV[1])
redis.call("HINCRBY", KEYS[1], "used", 1)
return "ok"
```

`KEYS[1]` is the hash of the coupon, `KEYS[2]` the set of its users, `ARGV[1]` the user and `ARGV[2]` the limit. All decisions come before the first write.

### Functions

Since version 7, scripts can be stored on the server as named **functions** in a library. They are saved and copied to replicas together with the data.

```lua
#!lua name=shop
redis.register_function('add_once', function(keys, args)
  if redis.call('SADD', keys[1], args[1]) == 1 then
    return redis.call('INCR', keys[2])
  end
  return 0
end)
```

```bash
cat shop.lua | redis-cli -x FUNCTION LOAD REPLACE
redis-cli FCALL add_once 2 voters votes user7
```

The first line of the file names the library. `add_once` counts a vote only if the user is new. The call answers 1 the first time and 0 when it is repeated.

Several applications can then call the same function, without each one carrying its text. The library belongs into your version control and is installed at each release. `REPLACE` exchanges the old one. For a single application, scripts are usually simpler.

### Script or not

Use a script when a decision depends on a value and the step must be atomic, or when many small steps would need many trips. Do not move your business logic into Redis. Scripts are harder to test and to observe, and they use the one thread that all share.

### Exercise

Write a script that sets a key to a new number only if the new number is larger than the old one, and returns 1 if it changed something, and 0 if not. A missing key counts as smaller.

### Solution

```lua
local old = tonumber(redis.call("GET", KEYS[1]))
local new = tonumber(ARGV[1])
if old and new <= old then
  return 0
end
redis.call("SET", KEYS[1], ARGV[1], "KEEPTTL")
return 1
```

If the key is missing, `GET` gives `false`, `tonumber(false)` gives `nil`, and `if old and ...` skips the comparison. `KEEPTTL` keeps an expiry that the key may have. For many keys of this kind, a sorted set with `ZADD GT` does the same without a script.

### Key points

- A script reads, decides and writes in one atomic step.
- Pass keys in `KEYS` and values in `ARGV`, and never build the script's text from data.
- A script blocks the server, so it must be short.
- Writes before an error are not undone, so check first and write last.

### Questions

Question: Why would you use a Lua script and not MULTI with WATCH?
Answer: The script can use the results of its reads to decide, and it runs atomically in one round trip. With WATCH, the program needs several trips and must repeat after a conflict, which gets slow when many clients use the same key.

Question: What is the difference between EVAL and EVALSHA?
Answer: EVAL sends the full text of the script. EVALSHA sends only its hash and runs the copy in the server's script cache, which saves network traffic. If the script is not cached, the server answers NOSCRIPT, and the client must send the text with EVAL.

Question: What happens to other clients while a script runs?
Answer: They wait, since Redis runs one thing at a time. That is why the script is atomic, and why it must be short. After five seconds the server answers other commands with a BUSY error, and a script that has only read can be stopped with SCRIPT KILL.

Question: A script returns 0.75, and the client receives 0. Why?
Answer: Lua numbers are converted to integers in the answer, and decimals are cut off. Return the number as a string with tostring and convert it in the client.

## Pub/sub, notifications and client-side caching
A user changes a setting on one server. Ten other servers keep this setting in their own memory and must hear about it now. For messages that only matter at this moment, Redis has **publish and subscribe**.

### Channels

One connection subscribes, and another publishes.

```text
SUBSCRIBE settings
1) "subscribe"
2) "settings"
3) (integer) 1
```

```text
PUBLISH settings "user:7 changed"
(integer) 1
```

The subscriber then sees:

```text
1) "message"
2) "settings"
3) "user:7 changed"
```

`PUBLISH` returns the number of clients that received the message. A channel is not a key. It is not stored, and it needs no creation. `PSUBSCRIBE settings:*` subscribes to all channels that fit a pattern.

```python
def listen(r, on_change):
    with r.pubsub(ignore_subscribe_messages=True) as channel:
        channel.subscribe("settings")
        for message in channel.listen():
            on_change(message["data"])
```

A connection with a subscription can be used only for that purpose in the older protocol RESP2. So take a connection of its own.

### Fire and forget

The message goes to everyone who is connected **now**. It is not stored. If a subscriber restarts, or its network breaks for two seconds, the messages of this time are lost, and nobody notices. There is no confirmation. This is called **at most once** delivery.

A slow subscriber is a danger. Redis keeps unsent messages in a buffer per client. If it grows above 32 MB, or stays above 8 MB for 60 seconds, Redis cuts the connection.

| Use pub/sub for | Do not use it for |
|---|---|
| "this cache entry changed" | orders and payments |
| live chat for connected users | tasks for workers |
| typing signs, positions of a cursor | anything that must be read later |

A chat uses both: a stream or a database keeps the messages, and pub/sub tells connected users that a new one is there. If a user reconnects, the client loads what it missed from the store.

### Many web servers and one channel

A chat server holds the connections of 5,000 browsers. A message for user 7 may arrive at server A while user 7 is connected to server B. Each server subscribes to a channel, publishes incoming messages there, and passes the ones for its own users on. So the servers need not know each other.

In a cluster, a normal `PUBLISH` is sent to every node, which costs more the larger the cluster is. **Sharded pub/sub**, with `SSUBSCRIBE` and `SPUBLISH` since version 7, keeps a channel on the node that is responsible for its name.

### Keyspace notifications

Redis can send a message when something happens to a key, for example when it expires.

```bash
redis-cli CONFIG SET notify-keyspace-events Ex
redis-cli PSUBSCRIBE '__keyevent@0__:expired'
```

`E` turns on events by name, and `x` stands for expired keys. The message contains the name of the key, not its value, which is already gone.

It is tempting to use this as a timer: "when `reminder:7` expires, send the mail". Do not. The message comes when Redis **deletes** the key, not at the exact second. And it is pub/sub: if your program is not listening at that moment, the reminder is lost. Use a sorted set with due times, as in the lesson about sorted sets. Notifications are good for hints and for statistics.

### Client-side caching

The fastest request to Redis is the one that you do not send. A server can keep very popular values in its own memory for some seconds. The question is again how it learns about changes. Redis can help, and calls it **tracking**. The client says `CLIENT TRACKING ON`. The server then remembers which keys this client has read, and sends an **invalidation** message when one of them changes. Several client libraries do this for you when you turn it on.

```python
import redis
from redis.cache import CacheConfig

r = redis.Redis(protocol=3, cache_config=CacheConfig(max_size=5000))
```

`protocol=3` selects RESP3, the newer protocol, which can deliver such messages on the same connection. Use this for values that are read very often and change seldom, such as settings. Give the local entries a time limit as well, so that an error cannot leave an old value there forever.

### Exercise

Ten servers cache the price list in their memory. When a price changes, the admin tool publishes on `prices`. One day, server 4 shows old prices for hours. How can this happen? Improve the design in two ways.

### Solution

Server 4 was not connected when the message was sent, for example during a restart of the network. Pub/sub does not deliver later. First, give the local copy a short life, such as 60 seconds, so that an error heals by itself. Second, store a version number in Redis, `INCR prices:version`, with each change. Each server compares it every few seconds, and always after a reconnect, and loads the list again if it differs. The message then only makes it faster and is no longer the only way.

### Key points

- Pub/sub delivers only to clients that are connected now, and stores nothing.
- Use streams when a message must not be lost.
- Notifications about expired keys are neither exact in time nor reliable.
- Local caches need an invalidation and a time limit.

### Questions

Question: What happens to a pub/sub message when no client is subscribed?
Answer: It is gone. PUBLISH returns 0. Redis does not store messages, so a client that subscribes later never sees it. If messages must be kept, use a stream.

Question: Why should you not use expiry notifications as a scheduler?
Answer: The event is created when Redis actually removes the key, which can be later than the end time. It is sent by pub/sub, so it is lost when nobody listens. A sorted set with due times that a worker checks is reliable.

Question: How does pub/sub help a chat that runs on several servers?
Answer: Each server holds the connections of some users. It publishes messages to a channel to which all servers subscribe, and each passes them on to its own users. The history is stored elsewhere, so that a user who was offline can load it.

Question: What is client-side caching in Redis?
Answer: The application keeps values in its own memory. With tracking turned on, Redis remembers what each client has read and sends a message when such a key changes, so that the client can throw away its copy. It saves the network trip for very popular keys.
