---
title: First steps with Redis
level: basic
---

## What Redis is and when to use it
A product page needs ten database queries and takes 80 milliseconds. A thousand people open the same page in the same minute, and the database computes the same answer a thousand times. If you keep the finished answer in memory, the next request takes less than a millisecond. Redis is a server made for this kind of work: it keeps data in memory and gives many programs very quick access to it.

### A server of data structures

Redis stores **values** under **keys**, like a big dictionary that all your application servers share. A key is a text such as `product:42`. The value can be more than a text. Redis knows several **data types**, and each has its own commands.

| Type | Holds | Typical use |
|---|---|---|
| string | text, number or bytes | cache, counter |
| hash | fields with values | an object such as a session |
| list | items in order | simple queue, latest entries |
| set | different items without order | tags, "has seen" |
| sorted set | items with a score, sorted | ranking, time index |
| stream | a log of entries | events, queues with several workers |
| bitmap, HyperLogLog, geo | special forms of the above | daily users, counting, places |

This is what separates it from a plain cache. The server does the work on the data. To raise a counter, you send `INCR visits`, and not "read, add one, write back". So two clients can never overwrite each other's change.

```text
> INCR visits
(integer) 1
> INCR visits
(integer) 2
```

Each line with `>` is a command that a client sends, and the line below it is the answer.

### Why it is fast

1. **Memory.** Reading from memory takes about 100 nanoseconds, from an SSD about 100 microseconds. That is a factor of a thousand.
2. **Simple commands.** There is no query language, no planner, no joins. Most commands do a small, fixed amount of work.
3. **One command at a time.** A single thread executes the commands one after the other. There are no locks between them, and each command is **atomic**: no other command can run in the middle of it.

One server handles more than 100,000 simple commands per second. In practice the network, and not Redis, takes most of the time of a request.

### What this costs

- **Memory is limited and more expensive than disk.** You must know how large your data gets and what happens when the memory is full.
- **Data can be lost.** Redis can write to disk, but with its usual settings a crash can lose the last second of writes, or more.
- **You can only find what you planned for.** You read by key. There is no `WHERE`, unless you build an index yourself or use the search feature of newer versions.
- **One slow command stops everybody**, because all wait for the same thread.

### Good and bad uses

| Fits well | Better elsewhere |
|---|---|
| cache for database results and pages | the only copy of orders or payments |
| sessions and login codes | data much larger than memory |
| counters, rate limits, rankings | reports over all data |
| short-lived locks, queues, live messages | relations with many joins |

The usual design is a relational or document database as the **source of truth** and Redis beside it for the parts that must be quick. Ask yourself: what happens if Redis loses everything right now? If the answer is "the site is slower for five minutes", you use it well. If the answer is "we lose orders", read the lesson about persistence very carefully, or choose another store.

### Redis, Valkey and versions

In 2024 the license of Redis changed, and a group of its developers continued the last open version under the name **Valkey**. Both speak the same protocol, and what you learn here works in both, except for some newer features. Since version 8, Redis includes JSON documents, search and other types that were separate modules before. This course says when a command needs a certain version. Cloud providers offer both as managed services.

Memcached is an older cache in memory. It knows only strings, has no persistence and no replication, and uses several threads. It is good for a plain cache. Redis does the same and much more, so most teams choose it.

### Exercise

Decide for each case whether Redis is a good place, and which type you would try: (a) the number of views of each article today, (b) the invoices of a company, (c) the ten best players of a game, (d) the content of a cart for a visitor without an account.

### Solution

(a) Yes, a string as a counter, or a sorted set if you also want the most viewed ones. (b) No, invoices must never be lost and are needed in reports. They belong in a database. (c) Yes, a sorted set, which keeps the players in order. (d) Yes, a hash with an expiry time, if losing a cart is annoying but not terrible.

### Key points

- Redis keeps data in memory under keys and offers a set of data types with their own commands.
- Commands run one after the other, so each one is atomic.
- Memory is limited, and data can be lost, so keep the truth in a database in most cases.
- Choose the type by the operations that you need.

### Questions

Question: Why is Redis so fast although it executes commands in a single thread?
Answer: The data is in memory, the commands are simple, and one thread needs no locks and no switching between threads. The processor is seldom the limit. Most of the time of a request is spent on the network.

Question: What does it mean that Redis commands are atomic?
Answer: Redis finishes one command completely before it begins the next. No client can see a half finished command or change data in the middle of it. So INCR is a safe counter with any number of clients.

Question: Would you use Redis as the only database for a shop?
Answer: Normally not. The data must fit in memory, with the usual settings the last second of writes can be lost in a crash, and there are no free queries or joins. I would keep orders in a database and use Redis for the cache, sessions, counters and queues.

Question: What is the difference between Redis and Memcached?
Answer: Memcached stores only strings, uses several threads, and forgets everything at a restart. Redis has many data types with commands that work on the server, persistence, replication, scripts and streams. For a pure cache of strings, both are fine.

## Installing Redis and using redis-cli
Reading about commands is not enough. Start a server now and type along. Every example in this course is short enough to try, and a mistake costs nothing.

### Start a server

```bash
docker run --name redis -d -p 6379:6379 redis:8
docker exec -it redis redis-cli
```

6379 is the usual port. On Linux you can install the package `redis` or `redis-server` instead, and it runs as a service. For Valkey, the image is `valkey/valkey` and the client is `valkey-cli`.

`redis-cli` opens a session. The prompt shows the address, such as `127.0.0.1:6379>`. This course writes only `>` for it. Your input follows the prompt, and the answer comes below.

```text
> PING
PONG
> SET greeting "Good morning"
OK
> GET greeting
"Good morning"
> GET nothing
(nil)
```

`SET` stores a value and `GET` reads it. `(nil)` means that there is no such key. The names of commands may be written in upper or lower case. Keys are different: `Greeting` and `greeting` are two keys.

### Kinds of answers

```text
> INCR visits
(integer) 1
> RPUSH colors red blue
(integer) 2
> LRANGE colors 0 -1
1) "red"
2) "blue"
> INCR greeting
(error) ERR value is not an integer or out of range
> LPUSH greeting hello
(error) WRONGTYPE Operation against a key holding the wrong kind of value
```

| Answer | Meaning |
|---|---|
| `OK` | done |
| `"text"` | a string |
| `(integer) 5` | a number, often a count |
| `1) ... 2) ...` | a list of answers |
| `(nil)` | nothing there |
| `(error) ...` | the command failed and changed nothing |

`WRONGTYPE` is the error that every beginner meets. A key has one type, given by the command that created it. `TYPE greeting` tells you which. Delete the key, or use another name.

### Help and one-line use

`HELP SET` explains a command, and `HELP @hash` lists all commands of a group. Press the tab key to complete a command. In a shell script, put the command behind `redis-cli`:

```bash
redis-cli SET lamp:price 30
redis-cli -h cache.example.com -p 6379 --tls GET lamp:price
redis-cli --stat
redis-cli --scan --pattern 'lamp:*'
```

`--stat` prints a line per second with the number of keys, the memory and the clients. For a server with a password, set the environment variable `REDISCLI_AUTH`, so that it does not appear in your history.

`MONITOR` shows every command that the server receives, from all clients. It is a great way to see what your application really does on your own machine. Do not leave it running in production, because it costs a lot of capacity and may show private data.

### Settings

The server reads the file `redis.conf` at the start. You can look at settings and change many of them while it runs.

```text
> CONFIG GET maxmemory
1) "maxmemory"
2) "0"
> CONFIG SET maxmemory 100mb
OK
> CONFIG GET maxmemory
1) "maxmemory"
2) "104857600"
```

`0` means without limit. `CONFIG SET` lasts only until the restart. `CONFIG REWRITE` writes the current values into the file. Managed services often block `CONFIG` and offer their own page for it.

`INFO` prints a long report. `INFO memory`, `INFO stats` and `INFO keyspace` show only one part.

### From a program

Each language has a client library. In Python it is `redis`:

```python
import redis

r = redis.Redis(host="localhost", port=6379, decode_responses=True)
r.set("lamp:price", 30)
print(r.get("lamp:price"))
print(r.incrby("lamp:price", 5))
```

This prints `30` and `35`. The methods have the names of the commands. Redis stores bytes, and a number comes back as text. With `decode_responses=True` you get `str` in place of `bytes`. The 30 that you read is the text `"30"`, so convert it before you calculate.

### Exercise

Store the text `on` under `lamp:state`. Find out its type and its length. Then try to raise it by one, and explain the answer.

### Solution

```text
> SET lamp:state on
OK
> TYPE lamp:state
string
> STRLEN lamp:state
(integer) 2
> INCR lamp:state
(error) ERR value is not an integer or out of range
```

`INCR` works only when the string can be read as a whole number. The type of the key is right, but its content is not.

### Key points

- `(nil)` means that a key does not exist, and `WRONGTYPE` that it has another type.
- `HELP`, `TYPE` and `INFO` answer most questions while you learn.
- `CONFIG SET` changes a running server only until its restart.
- Values come back as text or bytes, so convert numbers in your program.

### Questions

Question: What does WRONGTYPE mean?
Answer: You used a command of one data type on a key that holds another, such as LPUSH on a string. The type is fixed by the command that created the key. TYPE shows it. Usually two parts of a program use the same key name for different things.

Question: Why should MONITOR not run on a production server?
Answer: It sends every command of every client to your terminal, which can take a large part of the server's capacity. It can also show private data. Use the slow log and INFO commandstats for questions in production.

Question: You changed maxmemory with CONFIG SET, and after a restart the old value is back. Why?
Answer: CONFIG SET changes only the running process. To keep the value, run CONFIG REWRITE or edit redis.conf, or the configuration of the container or managed service.

Question: A Python program reads a counter with get and adds 1, and gets an error. Why?
Answer: Redis returns strings, so get gives a text or bytes, not a number. Convert with int, or better, let the server do it with incr, which is also atomic.

## Keys, expiry and finding keys
Redis has no tables. The only order in your data is the one that you give it by the names of keys. A good naming rule and an expiry time on temporary data prevent the two most common problems: nobody knows what a key is for, and the memory is full of old things.

### Naming

Use parts separated by a colon, from the general to the special: `shop:cart:42`, `user:7:profile`, `rate:7:2026-03-01T10`. The colon has no meaning for Redis. It is a habit that people and tools understand. Good rules:

- Begin with the application or the area, if several share a server.
- Say what the value is, not only the id.
- Keep keys readable but short. With 50 million keys, 20 characters less save a gigabyte.
- Do not put user input into a key without checking it. A colon or a very long text there leads to surprises.
- Add a version when the format may change: `product:v2:42`.

A server has 16 numbered databases, chosen by `SELECT 1`. They are not separate in memory or speed, and a cluster knows only number 0. Use prefixes, or separate servers, instead.

### Expiry

Any key can have a **time to live**, a TTL.

```text
> SET code:7 "4711" EX 300
OK
> TTL code:7
(integer) 300
> EXPIRE code:7 60
(integer) 1
> PERSIST code:7
(integer) 1
> TTL code:7
(integer) -1
> TTL unknown
(integer) -2
```

`EX 300` sets the value together with a life of 300 seconds. `PX` takes milliseconds, and `EXAT` a point in time. `TTL` returns the seconds that are left, `-1` for a key without an end, and `-2` for a key that does not exist. `EXPIRE` sets or changes the time of an existing key, of any type. Since version 7, it also accepts the conditions `NX` (only if there is none), `XX`, `GT` and `LT`.

> A plain `SET` on an existing key removes its expiry. `SET code:7 "0815"` makes the code live forever. Give the time again, or write `KEEPTTL`. Commands that change a value in place, such as `INCR` or `HSET`, keep it.

### How keys disappear

Redis uses two methods together. When a client asks for an expired key, Redis notices, deletes it and answers `(nil)`. This is **lazy** expiry. And several times per second, a background step looks at a random sample of keys with a TTL and deletes the expired ones. If many in the sample are expired, it repeats. This is **active** expiry. So you never see an expired value, but its memory may be used a little longer.

If a million keys expire in the same second, this work can be felt. Add a small random part to the time, for example 3600 plus 0 to 300 seconds.

### Deleting and checking

```text
> MSET a 1 b 2 c 3
OK
> EXISTS a b x
(integer) 2
> DEL a
(integer) 1
> UNLINK b c
(integer) 2
```

`EXISTS` counts how many of the names exist. `DEL` frees the memory at once. For a list with ten million items, that takes long enough to block all others. `UNLINK` removes the name immediately and frees the memory in a background thread. Use `UNLINK` for anything that may be large. `RENAME a b` changes a name and overwrites an existing `b`.

### Finding keys without stopping the server

`KEYS user:*` looks at **every** key in one step. With 50 million keys, all clients wait for many seconds. Use it only on your own machine. In production, use `SCAN`:

```text
SCAN 0 MATCH user:* COUNT 500
1) "17408"
2) 1) "user:7:profile"
   2) "user:9:profile"
```

The first part of the answer is a **cursor**. Call `SCAN 17408 ...` next, and go on until the cursor is `0`. Between the calls, other clients get their turn. Some rules:

- `COUNT` says how many places to look at in a step, not how many results you get. A step may return nothing although more will come.
- A key can appear twice. Your program must tolerate that.
- A key that exists during the whole scan is found. One that is added or removed in the meantime may or may not appear.

`HSCAN`, `SSCAN` and `ZSCAN` do the same inside one large hash, set or sorted set.

If you often need "all sessions of user 7", do not scan. Keep a set `user:7:sessions` with their ids. In Redis, you build your own index.

### Exercise

A shop stores finished product pages under `page:42` for ten minutes, but all pages of a category must be removed when a price list changes. Describe the keys, and how you delete the pages of a category without `KEYS`.

### Solution

When a page is stored, also add its key to a set for the category:

```text
> SET page:42 "<html>...</html>" EX 600
OK
> SADD category:lamps:pages page:42
(integer) 1
> EXPIRE category:lamps:pages 700
(integer) 1
```

To clear the category, read the set with `SMEMBERS`, `UNLINK` all listed keys, and `UNLINK` the set. The set lives a little longer than the pages. A simpler way is a version number in the key: `page:v17:42`. Raise the number for the category, and the old pages are never read again and expire by themselves.

### Key points

- Name keys with parts and colons, and never rely on numbered databases.
- `TTL` gives -1 for "no expiry" and -2 for "no key".
- A plain `SET` removes the expiry of a key.
- Use `SCAN` and `UNLINK` in production, not `KEYS` and a `DEL` of large values.

### Questions

Question: What is the difference between KEYS and SCAN?
Answer: KEYS walks through all keys in one command and blocks the server for that time. SCAN returns a small part with a cursor, so other clients can work between the calls. SCAN may return a key twice, and it gives no exact snapshot.

Question: How does Redis delete expired keys?
Answer: In two ways. When an expired key is accessed, it is deleted and treated as missing. In addition, a background task tests random samples of keys with a TTL several times per second and removes the expired ones. So the memory of an expired key may be freed a little later.

Question: A session should end after 30 minutes, but some never end. The code calls SET on every request. What is wrong?
Answer: SET without an option replaces the value and removes the TTL. The code must set the time again with EX, or use KEEPTTL if the old end should stay.

Question: When do you use UNLINK in place of DEL?
Answer: For large values such as lists, sets or hashes with very many elements. DEL frees the memory in the main thread and blocks others. UNLINK only removes the key there, and a background thread frees the memory.
