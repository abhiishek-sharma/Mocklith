---
title: The main data types
level: basic
---

## Strings and counters
A string is the simplest type: one key, one value. The value is a row of bytes, up to 512 MB: a text, a number, JSON, or a picture. With a few options, strings solve more problems than you would expect.

### The options of SET

```text
> SET lamp:price 30
OK
> SET lamp:price 35 NX
(nil)
> SET lamp:price 32 XX GET
"30"
> GET lamp:price
"32"
```

| Option | Effect |
|---|---|
| `EX s`, `PX ms`, `EXAT t` | sets an expiry |
| `KEEPTTL` | keeps the old expiry |
| `NX` | only if the key does **not** exist |
| `XX` | only if it exists |
| `GET` | returns the old value |

`(nil)` after `SET ... NX` means that nothing was written. `NX` is the base of simple locks and of "do this only once":

```text
> SET mail:order:101:sent 1 NX EX 86400
OK
> SET mail:order:101:sent 1 NX EX 86400
(nil)
```

Two servers may try to send the same mail. Only one of them gets `OK`, and only that one sends it.

Older commands do parts of this: `SETNX`, `SETEX`, `GETSET`. Use `SET` with options. `GETDEL` reads and removes a key in one step, which fits codes that may be used only once. `GETEX` reads and sets a new expiry, which fits sessions.

### Counters

If the content is a whole number, Redis can calculate with it.

```text
> INCR views:42
(integer) 1
> INCRBY views:42 10
(integer) 11
> DECR views:42
(integer) 10
> INCRBYFLOAT temperature 21.5
"21.5"
```

A missing key counts as 0. The numbers have 64 bits. `INCR` returns the new value, so each caller gets a different number. This is a simple way to give out ids.

Why not `GET`, add, `SET`? Because two clients can read 10 at the same time and both write 11. One visit is lost. This program plays through that order of events, and then through the right one.

```python
store = {"views": 10}

a = store["views"]
b = store["views"]
store["views"] = a + 1
store["views"] = b + 1
print("read and write back:", store["views"])

store["views"] = 10
for client in ("a", "b"):
    store["views"] += 1
print("one step per client:", store["views"])
```

Output:
```text
read and write back: 11
one step per client: 12
```

`INCRBYFLOAT` works with floating point numbers and has their small errors. For money, count in cents with `INCRBY`.

### Many keys at once

Each command needs a trip over the network. If one trip takes half a millisecond, 100 single `GET` commands take 50. `MGET` gets them all in one.

```text
> MSET stock:lamp 12 stock:pen 0
OK
> MGET stock:lamp stock:cup stock:pen
1) "12"
2) (nil)
3) "0"
```

The answers have the order of the keys, with `(nil)` for missing ones. `MSET` cannot set an expiry for each key. For that, use a pipeline, which a later lesson explains.

### Parts of a string

`APPEND log:7 "text"` adds to the end. `STRLEN` gives the length in bytes, so `STRLEN` of a word with accents is larger than its number of letters. `GETRANGE key 0 99` reads the first 100 bytes, and `SETRANGE` overwrites a part.

### JSON in a string

To cache an object, most programs turn it into JSON and store the text. This is simple and good when you always read and write the whole thing. It is bad when you change one field: you must read, change and write everything, and two clients can overwrite each other. Then use a hash, or the JSON type of newer versions.

Compress large texts in the application before you store them. A page of 100 KB of JSON often shrinks to 15 KB. Avoid values of many megabytes. They keep the network and the single thread busy, and all other clients wait.

### Exercise

A site wants a number for each visitor of the day, starting at 1, and the counter should disappear two days later. Which commands do you send? What is the danger if you send them as two separate commands, and how can you avoid it?

### Solution

```text
> INCR visitors:2026-03-01
(integer) 1
> EXPIRE visitors:2026-03-01 172800 NX
(integer) 1
```

If the program stops after `INCR`, the key has no expiry. Here that is repaired by the next visitor, because each one sends `EXPIRE ... NX`, which sets the time only if there is none. Without `NX`, the end would move with each visitor. To be fully safe, send both in one transaction with `MULTI`, as a later lesson shows.

### Key points

- `SET` with `NX`, `XX`, `EX` and `GET` replaces a group of older commands.
- `INCR` is atomic, while reading, adding and writing back loses updates.
- `MGET` and `MSET` save network trips.
- A JSON string is good for whole objects and bad for changing single fields.

### Questions

Question: Why is INCR safe with many clients, and GET followed by SET not?
Answer: INCR reads, adds and writes in one command, and Redis runs commands one after another. With GET and SET, another client can change the value between the two, and its change is overwritten. That is a lost update.

Question: How do you make sure that only one of several servers sends an e-mail?
Answer: Each server tries SET key 1 NX EX with a time. Only the first gets OK and sends the mail. The others get nil. The expiry removes the mark later. If the first server fails before sending, the mail is missing, so important mails need a status in the database as well.

Question: What is the difference between SET with NX and SET with XX?
Answer: NX writes only if the key does not exist, for locks and first-time marks. XX writes only if it exists, for example to refresh a cache entry without creating a new one.

Question: Would you store a user object as a JSON string or as a hash?
Answer: As a JSON string if it is always read and written as a whole, or has nested data. As a hash if single fields are read, changed or counted, because a hash can change one field atomically without sending the rest.

## Hashes for objects
A session has a user id, a language, a cart and a time of last use. As one JSON text, each change sends everything back and forth. A **hash** stores fields and values under one key, like a small dictionary, and you can touch each field alone.

### The commands

```text
> HSET session:81 user 7 lang en cart 0
(integer) 3
> HGET session:81 lang
"en"
> HINCRBY session:81 cart 2
(integer) 2
> HSET session:81 lang de
(integer) 0
> HMGET session:81 user cart theme
1) "7"
2) "2"
3) (nil)
> HGETALL session:81
1) "user"
2) "7"
3) "lang"
4) "de"
5) "cart"
6) "2"
```

`HSET` returns the number of **new** fields. The second call returned 0, because `lang` existed and was only changed. `HGETALL` returns names and values in turns, and client libraries make a dictionary of it.

| Command | Does |
|---|---|
| `HSET key f v [f v ...]` | sets one or more fields |
| `HSETNX key f v` | sets a field only if it is missing |
| `HGET`, `HMGET`, `HGETALL` | read one, some, all fields |
| `HINCRBY`, `HINCRBYFLOAT` | calculates with a field |
| `HDEL key f` | removes a field; the last one removes the key |
| `HEXISTS`, `HLEN` | tests a field, counts the fields |
| `HKEYS`, `HVALS` | only names, only values |
| `HSCAN` | walks through a large hash in steps |
| `HRANDFIELD` | picks random fields |

Values are strings only. A hash cannot contain another hash or a list. For nested data, use a field with a JSON text, more keys, or the JSON type.

### Hash or several strings

You could also write `session:81:user`, `session:81:lang` and so on. A hash is better here for three reasons. All data of the session is read in one command, it is deleted in one command, and it has one expiry. It also needs far less memory. Each key costs about 50 to 90 bytes of overhead, whatever its value is. A small hash is stored as one compact block, in which a field costs only its own bytes and a few more. The lesson about memory shows the limits.

This leads to a known trick. For hundreds of millions of tiny values, do not use one key each. Put a hundred of them into one hash: user 123456 becomes field `56` of the hash `u:1234`. The memory often shrinks to a fraction.

### Expiry for a hash and for fields

`EXPIRE session:81 1800` gives the whole hash a life of 30 minutes. For a session that should live as long as it is used, call it on every request.

Since Redis 7.4, single **fields** can expire as well:

```text
HEXPIRE session:81 60 FIELDS 1 cart
1) (integer) 1
HTTL session:81 FIELDS 2 cart lang
1) (integer) 60
2) (integer) -1
```

`FIELDS 1` says how many field names follow. The field `cart` disappears after 60 seconds, and the others stay. In older versions, store the end time as a value in the hash and check it in your program.

### A program with sessions

```python
import secrets


def open_session(r, user_id, lang):
    token = secrets.token_urlsafe(32)
    key = f"session:{token}"
    with r.pipeline(transaction=True) as pipe:
        pipe.hset(key, mapping={"user": user_id, "lang": lang, "cart": 0})
        pipe.expire(key, 1800)
        pipe.execute()
    return token


def load_session(r, token):
    key = f"session:{token}"
    data = r.hgetall(key)
    if data:
        r.expire(key, 1800)
    return data or None
```

`pipeline(transaction=True)` sends both commands together, and the server runs them as one unit. So there is never a session without an expiry. For a missing key, `hgetall` returns an empty dictionary, not an error. The token is random and long, so nobody can guess it.

### Large hashes

`HGETALL` on a hash with a million fields returns all of them at once and blocks the server while it does. Read single fields, or use `HSCAN`. If a hash gets so large, ask whether it should be split into parts.

### Exercise

A shop keeps the stock of each product by size: product 42 has 5 pieces in S, 0 in M and 9 in L. Design the key. Show how a sale of one L is stored, and how the page gets all sizes. What prevents the stock from going below zero?

### Solution

```text
> HSET stock:42 S 5 M 0 L 9
(integer) 3
> HINCRBY stock:42 L -1
(integer) 8
> HGETALL stock:42
1) "S"
2) "5"
3) "M"
4) "0"
5) "L"
6) "8"
```

`HINCRBY` alone does not stop at zero. A sale of M would give -1. You can look at the returned number and add the piece again when it is negative, which leaves a short wrong moment. Or do the check and the change together in a Lua script, which a later lesson explains.

### Key points

- A hash holds fields and string values under one key, without nesting.
- `HINCRBY` and `HSET` change one field without touching the others.
- Small hashes need much less memory than many separate keys.
- `EXPIRE` works for the whole hash, and single fields can expire since version 7.4.

### Questions

Question: What are the advantages of a hash over a JSON string for a session?
Answer: You can read, set and count single fields atomically without sending the whole object, so two requests that change different fields do not overwrite each other. Small hashes are also stored very compactly. JSON is better for nested data that is always read as a whole.

Question: What does HSET return, and why can it be 0 although it worked?
Answer: It returns the number of fields that were newly created. When all named fields existed already, their values are changed and the result is 0.

Question: Can a field in a hash have its own expiry?
Answer: Since Redis 7.4, yes, with HEXPIRE. Before that, only the whole key could expire. The usual alternatives were separate keys, or an end time stored in the hash and checked by the application.

Question: Why is storing many small values in hashes cheaper than one key for each?
Answer: Every key has a fixed overhead of several dozen bytes for the entry in the main table and the object around the value. In a small hash, all fields are in one compact block of memory, so this overhead is paid once.

## Lists and simple queues
A list keeps items in the order in which you add them. You can add and remove at both ends very quickly. This makes it a queue, a stack, or a list of the latest news.

### The commands

```text
> RPUSH tasks "resize 1" "resize 2" "resize 3"
(integer) 3
> LRANGE tasks 0 -1
1) "resize 1"
2) "resize 2"
3) "resize 3"
> LPOP tasks
"resize 1"
> LLEN tasks
(integer) 2
```

`L` stands for the left end, the head, and `R` for the right end, the tail. `RPUSH` and `LPOP` together make a queue: first in, first out. `LPUSH` and `LPOP` make a stack.

`LRANGE key start stop` reads a part. Positions begin at 0, negative ones count from the end, and `stop` is included. So `0 -1` is everything and `0 9` are the first ten items.

| Command | Does | Cost |
|---|---|---|
| `LPUSH`, `RPUSH`, `LPOP`, `RPOP` | work at the ends | constant |
| `LLEN` | length | constant |
| `LRANGE` | reads a part | grows with distance and size |
| `LINDEX`, `LSET` | reads or changes at a position | slow in the middle of long lists |
| `LINSERT`, `LREM`, `LPOS` | search by value | walks through the list |
| `LTRIM` | keeps only a part | number of removed items |
| `LMOVE` | moves an item to another list | constant |

A list is not an array. Reading item 500,000 of a million means walking there. If you need access by position or by value, choose another type.

### The latest entries

"Show the last 100 actions of a user" is two commands:

```text
> LPUSH recent:7 "login" "view lamp" "buy lamp"
(integer) 3
> LTRIM recent:7 0 99
OK
> LRANGE recent:7 0 1
1) "buy lamp"
2) "view lamp"
```

`LTRIM` cuts away everything after the first 100. Call it after each push, and the list never grows beyond that. Without it, such lists fill the memory slowly and nobody notices.

### Waiting for work

A worker could ask `LPOP` every 100 milliseconds. That wastes work when the queue is empty and adds waiting time when it is not. `BLPOP` waits on the server.

```text
BLPOP tasks urgent 5
1) "tasks"
2) "resize 2"
```

It looks at several lists in the given order and returns the name of the list and the item. If all are empty, it waits up to 5 seconds and then returns `(nil)`. `0` means without limit. Redis does not stand still during this time. Only this one client waits. Many workers can wait on one list, and each item goes to exactly one of them, first to the one that has waited longest.

Use a connection of its own for blocking commands, and set the time limit of the client library higher than the waiting time.

### When a worker dies

`BLPOP` removes the item. If the worker crashes one second later, the task is gone. A safer way moves the item into a second list in the same step.

```python
def work_once(r, handle):
    task = r.blmove("tasks", "tasks:running", 5, "LEFT", "RIGHT")
    if task is None:
        return False
    handle(task)
    r.lrem("tasks:running", 1, task)
    return True
```

`BLMOVE` takes the item from the left of `tasks` and puts it on the right of `tasks:running`. When the work is done, `LREM` removes it. If a worker dies, its task stays in `tasks:running`. A second program must look there for old tasks and put them back. For that, the item must contain an id and a time.

You see that a reliable queue needs more and more code. **Streams**, a later lesson, have all of this built in: several groups of workers, confirmation, and a list of unfinished entries. Use a list for simple jobs where a lost task is not a disaster. For the rest, use streams or a real message broker.

### Limits

A list can hold more than four billion items, but memory ends much earlier. If producers are faster than workers, the list grows until Redis is full. Watch `LLEN`, and decide what the producers do when it is too long.

### Exercise

A printer service gets jobs with two priorities. High priority jobs must go first. Within a priority, the order of arrival counts. Which commands do the producer and the worker use? What happens to normal jobs when there are always urgent ones?

### Solution

The producer uses `RPUSH print:high job` or `RPUSH print:normal job`. The worker uses `BLPOP print:high print:normal 5`. It always looks at the first list first, so an urgent job wins, and within each list the oldest comes first. If urgent jobs never end, normal jobs never run, which is called starvation. One answer is to let every fifth call of the worker name the lists in the other order.

### Key points

- Push and pop at the ends are fast. Access in the middle is slow.
- `RPUSH` with `LPOP` is a queue, `LPUSH` with `LPOP` a stack.
- `LTRIM` after each push keeps a list of the latest entries short.
- `BLPOP` waits without load, but an item is lost if the worker crashes.

### Questions

Question: How do you build a simple job queue with a Redis list?
Answer: Producers add with RPUSH and workers take with BLPOP, which waits until something arrives. Each job goes to exactly one worker. For more safety, BLMOVE puts the job into a second list until the worker confirms it.

Question: Does BLPOP block the Redis server?
Answer: No. Only the client that sent it waits. The server remembers that this client is interested, goes on with other commands, and answers when an item is pushed or the time is over.

Question: How do you keep only the newest 50 messages of a chat room?
Answer: LPUSH the new message and then LTRIM key 0 49, best together in one transaction. Reading them is LRANGE key 0 49. The memory per room stays limited.

Question: Why is LINDEX on a list with a million items slow?
Answer: A list is a chain of blocks and not an array, so Redis must walk from the nearer end to the position. Only operations at the ends take constant time. For access by a key or rank, a hash or a sorted set fits better.

## Sets and their operations
"Has this user already voted?" "Which friends do two people share?" "How many different visitors came?" All of these are about membership. A **set** holds different items without an order and answers such questions quickly.

### The commands

```text
> SADD voted:poll5 7 9 12
(integer) 3
> SADD voted:poll5 9
(integer) 0
> SISMEMBER voted:poll5 9
(integer) 1
> SCARD voted:poll5
(integer) 3
> SREM voted:poll5 12
(integer) 1
```

`SADD` returns how many items are **new**. So one command both checks and records a vote. If it returns 1, count the vote. If it returns 0, the user has voted before. There is no gap between check and change.

| Command | Does |
|---|---|
| `SADD`, `SREM` | adds, removes |
| `SISMEMBER`, `SMISMEMBER` | tests one, or several items |
| `SCARD` | number of items, stored, so immediate |
| `SMEMBERS` | all items |
| `SSCAN` | walks through in steps |
| `SPOP`, `SRANDMEMBER` | random item, with or without removing it |
| `SMOVE` | moves an item to another set |

`SMEMBERS` on a set with a million items blocks the server and fills the network. Use `SSCAN` for large sets.

### Combining sets

```text
> SADD follows:mina omar lena tara
(integer) 3
> SADD follows:ravi lena tara ben
(integer) 3
> SINTERCARD 2 follows:mina follows:ravi
(integer) 2
> SDIFFSTORE new:for:mina follows:ravi follows:mina
(integer) 1
> SMEMBERS new:for:mina
1) "ben"
```

| Operation | Gives |
|---|---|
| `SINTER a b` | items in both |
| `SUNION a b` | items in at least one |
| `SDIFF a b` | items in a that are not in b |
| `SINTERCARD n a b [LIMIT m]` | only the number of common items |
| `...STORE target a b` | stores the result in a new set |

The number `2` in `SINTERCARD` says how many keys follow. With `LIMIT 10`, it stops counting at 10, which is enough for "10 or more friends in common".

`SDIFF` depends on the order. The example finds people whom Ravi follows and Mina does not, so they are suggestions for Mina.

The cost depends on the sizes. `SINTER` walks through the **smallest** set and tests each item in the others. So combining a small set with a huge one is fast. `SUNION` must read all of them. Two sets with a million items each keep the server busy for a second or so, and everybody waits. Do such work on a replica, in the application, or in advance.

### An index with sets

Redis has no `WHERE`, but sets can serve as an index. For each property, keep a set of the ids that have it.

```text
> SADD color:red 1 4 9
(integer) 3
> SADD size:small 4 9 11
(integer) 3
> SINTER color:red size:small
1) "4"
2) "9"
```

These are the small red products. Your program must update the sets when a product changes, best in the same transaction as the product itself. If you need more than a few such filters, use the search feature of Redis 8 or a database.

### Random picks

`SRANDMEMBER quiz:questions 5` returns five different questions. `SPOP raffle 3` draws three winners and removes them, so nobody wins twice. With a negative number, `SRANDMEMBER key -5` may return the same item several times.

### Sets for "seen before"

A program that reads news from many sources must not store an article twice. `SADD seen <hash of the article>` returns 0 for a repeat. The set grows forever, though, because single items of a set cannot expire. Two ways out:

- One set per day, `seen:2026-03-01`, each with an expiry of a week. Check today's and the last six sets.
- Single keys with `SET seen:<hash> 1 NX EX 604800`, which costs more memory but ends each entry exactly.

If you need only the **number** of different items and not the items, HyperLogLog does it with 12 KB, as a later lesson shows. If a few wrong "yes" answers are acceptable, a Bloom filter saves much memory.

### Exercise

A learning site stores which lessons each user has finished: `done:7` contains `intro`, `lists`. The set `course:redis` contains `intro`, `lists`, `sets`, `streams`. Find (a) the lessons that user 7 still has to do, (b) their progress as a number, (c) whether they have finished `sets`.

### Solution

```text
> SADD course:redis intro lists sets streams
(integer) 4
> SADD done:7 intro lists
(integer) 2
> SDIFF course:redis done:7
1) "sets"
2) "streams"
> SINTERCARD 2 course:redis done:7
(integer) 2
> SISMEMBER done:7 sets
(integer) 0
```

Two of four lessons are done, so 50 percent. `SCARD done:7` alone would be wrong if the user also has lessons of other courses in the set. The order in the answer of `SDIFF` is not fixed.

### Key points

- `SADD` tells whether an item was new, so check and record are one step.
- `SINTER`, `SUNION` and `SDIFF` combine sets on the server.
- Sets have no order, and single items cannot expire.
- Avoid `SMEMBERS` and large unions on huge sets, because they block everyone.

### Questions

Question: How do you make sure that each user votes only once?
Answer: Call SADD for the poll with the user's id. It returns 1 if the user was not in the set and 0 otherwise. Since the command is atomic, two requests at the same time cannot both get 1.

Question: What does SINTER cost?
Answer: It goes through the smallest set and looks up each of its items in the others, so the cost is about the size of the smallest set times the number of sets. If all sets are very large, it blocks the server for a noticeable time.

Question: How would you use sets as an index?
Answer: For each value of a property, keep a set with the ids of the objects that have it, such as color:red. A filter with several conditions is a SINTER of these sets. The application must keep them up to date whenever an object changes.

Question: You want items in a set to disappear after an hour. What can you do?
Answer: A set can only expire as a whole. Use one set per time period, single string keys with an expiry, or a sorted set with the time as the score, from which you remove old entries with ZREMRANGEBYSCORE.

## Sorted sets for rankings and time
A game has two million players. Show the top ten, and show each player their own rank. In a database this means sorting, or counting all players with a higher score, for every request. A **sorted set** keeps the order all the time.

### Items with scores

Each item, called a **member**, is unique and has a number, its **score**. Redis keeps the members sorted by score.

```text
> ZADD game 310 mina 280 omar 455 lena 280 ben
(integer) 4
> ZINCRBY game 50 omar
"330"
> ZRANGE game 0 1 REV WITHSCORES
1) "lena"
2) "455"
3) "omar"
4) "330"
> ZREVRANK game mina
(integer) 2
> ZSCORE game mina
"310"
```

`ZRANGE` reads by position, from the lowest score. `REV` turns the order around, so `0 1 REV` are the best two. `ZREVRANK` gives the position from the top, beginning at 0, so Mina is in third place. Inside, a sorted set is a **skip list** together with a hash table. Adding, changing and finding a rank take a number of steps that grows with the logarithm of the size, about 20 steps for a million members.

Members with equal scores are sorted by their bytes, so alphabetically for simple texts. The score is a floating point number and exact for whole numbers up to about 9 * 10^15.

### The commands

| Command | Does |
|---|---|
| `ZADD key [NX, XX, GT, LT] [CH] score member` | adds or changes; `GT` only if the new score is higher |
| `ZINCRBY` | adds to a score |
| `ZSCORE`, `ZMSCORE` | reads scores |
| `ZRANK`, `ZREVRANK` | position from below, from above |
| `ZRANGE a b [REV]` | by position |
| `ZRANGE a b BYSCORE [LIMIT offset n]` | by score |
| `ZRANGE a b BYLEX` | by text, when all scores are equal |
| `ZCOUNT`, `ZCARD` | number in a range of scores, number in total |
| `ZREM`, `ZREMRANGEBYSCORE`, `ZREMRANGEBYRANK` | removes |
| `ZPOPMIN`, `ZPOPMAX`, `BZPOPMIN` | takes the lowest or highest |
| `ZUNIONSTORE`, `ZINTERSTORE` | combines, with weights |

`ZADD game GT 300 mina` keeps the best result: it writes only if 300 is higher than the current score.

You will also see the older `ZREVRANGE` and `ZRANGEBYSCORE`. They still work, but `ZRANGE` with options has replaced them.

### Ranking per day and week

Use one key per period: `game:2026-03-01`, with an expiry of some weeks. The ranking of a week is a union:

```text
> ZADD day:1 10 mina 5 omar
(integer) 2
> ZADD day:2 7 omar 4 lena
(integer) 2
> ZUNIONSTORE week 2 day:1 day:2
(integer) 3
> ZRANGE week 0 -1 REV WITHSCORES
1) "omar"
2) "12"
3) "mina"
4) "10"
5) "lena"
6) "4"
```

The scores of the same member are added. `AGGREGATE MAX` would take the highest.

### Time as the score

The score can be a time in seconds or milliseconds. Then a sorted set is an index by time.

```text
> ZADD online 1000 mina 1050 omar 1170 lena
(integer) 3
> ZREMRANGEBYSCORE online -inf 1070
(integer) 2
> ZCARD online
(integer) 1
```

Each request of a user sets their score to the current time. To count who was active in the last minutes, remove the older ones and count the rest. `-inf` and `+inf` are the smallest and largest scores. A round bracket excludes a border: `(1070` means greater than 1070.

### Tasks for later

"Send a reminder in 30 minutes." Store the task with its due time as the score. A worker asks every second for what is due.

```python
import time


def take_due(r, limit=10):
    now = time.time()
    taken = []
    for task in r.zrange("later", "-inf", now, byscore=True, offset=0, num=limit):
        if r.zrem("later", task) == 1:
            taken.append(task)
    return taken
```

Several workers may see the same task, but `ZREM` returns 1 for only one of them. This one does the work. As with lists, the task is lost if the worker dies afterwards. A safer form raises the score by five minutes instead of removing the task, and removes it after the work.

### Pages

`ZRANGE news 20 39 REV` is the third page with 20 entries. If new entries arrive at the top, the pages shift, and a reader sees some twice. Continue from the last score instead: `ZRANGE news (1709280000 -inf BYSCORE REV LIMIT 0 20`. With `REV` and `BYSCORE`, the higher border comes first.

### Exercise

A shop wants "the 5 most viewed products of the last 24 hours", updated all the time. Describe keys and commands.

### Solution

Count per hour: `ZINCRBY views:2026-03-01T10 1 product:42`, and give each key an expiry of 25 hours. Once a minute, one server runs `ZUNIONSTORE views:day 24 <the last 24 hour keys>` and sets an expiry of some minutes. Pages read `ZRANGE views:day 0 4 REV WITHSCORES`, which is quick for any number of visitors. The union costs time for all products, but it runs only once a minute. Old hours leave the result by themselves, because they are no longer named.

### Key points

- Members are unique and always sorted by score.
- Rank, change and range need only about log(n) steps.
- With a time as the score, a sorted set becomes a time index or a list of tasks for later.
- `ZADD GT` keeps the best score, and `ZUNIONSTORE` adds several periods.

### Questions

Question: How do you build a leaderboard with Redis?
Answer: Use a sorted set with the player as the member and the points as the score. ZINCRBY or ZADD GT changes a score, ZRANGE with REV reads the top, and ZREVRANK gives the place of one player. All of these are fast even with millions of players.

Question: How is a sorted set built inside?
Answer: Large ones combine a skip list, which keeps the members in order of their scores, and a hash table from member to score. So finding a score takes constant time, and finding a rank or a range takes logarithmic time. Small ones are stored as a compact list.

Question: How can you run tasks at a later time with Redis?
Answer: Store each task in a sorted set with its due time as the score. A worker regularly reads all members up to now with ZRANGE BYSCORE and claims each with ZREM, which succeeds for only one worker. For safety, move the task to a later time while it is processed and remove it afterwards.

Question: How are two members with the same score ordered?
Answer: By their bytes, which is alphabetical order for simple text. If the earlier player should be first, put the time into the score, for example as points plus a small fraction that gets smaller with time, and keep the precision of the number in mind.
