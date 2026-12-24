---
title: The basics
level: basic
---

## Keys that expire
Redis is a server that keeps data in memory, so reads and writes are very fast. You store a value under a key and read it back by that key. Give temporary data a time to live, and Redis removes it for you. `SET` with `EX` writes the value and its expiry in one step. `TTL` shows the seconds left, or -1 when the key never expires. One trap: a plain `SET` on an existing key also clears its old expiry, so give the expiry again or add `KEEPTTL`.

```bash
redis-cli SET session:81 "user-42" EX 1800
redis-cli TTL session:81
redis-cli GET session:81
```

### Key points

- The update used a plain SET, which replaces the value and removes the existing expiry.

### Questions

Question: A key was meant to expire in 30 minutes, but after an update it stays forever. What happened?
Answer: The update used a plain SET, which replaces the value and removes the existing expiry. Set the expiry again with EX, or use KEEPTTL to keep the old one.

## Choosing a data type
A Redis value is more than text. A hash holds fields of one object, so you can change one field alone. A list is an ordered queue. A set holds unique members and answers "is this in the group?" quickly. A sorted set keeps members ordered by a score, which suits leaderboards. Picking the right type lets the server do the work. If you store a whole object as one JSON string, then changing a single field means reading, editing and writing it all, and two clients can overwrite each other.

```bash
redis-cli HSET user:42 name Mina visits 1
redis-cli HINCRBY user:42 visits 1
redis-cli SADD online 42 57
redis-cli ZADD scores 310 mina 280 omar
redis-cli ZRANGE scores 0 9 REV WITHSCORES
```

### Key points

- A sorted set keeps every member ordered by its score as scores change, so reading the top players is quick.

### Questions

Question: Why is a sorted set a better fit for a leaderboard than a plain list?
Answer: A sorted set keeps every member ordered by its score as scores change, so reading the top players is quick. With a list, you would have to find and move entries yourself.

## Atomic counters and rate limits
Redis runs each command as one step that no other command can interrupt. So `INCR` is a safe counter even when many servers call it at once, which makes it handy for limiting requests. Count each request under a key that contains the user and the minute, and refuse when the count is too high. If you increment first and set the expiry in a separate call, a crash between the two leaves a counter that never expires. Send both in a transaction. The `NX` option of `EXPIRE`, available since Redis 7, sets the expiry only when there is none.

```bash
redis-cli <<'END'
MULTI
INCR rate:42:1015
EXPIRE rate:42:1015 60 NX
EXEC
END
```

### Key points

- If the program stops after the increment, the key never gets an expiry and the counter lives forever, so the user could stay blocked.

### Questions

Question: Why should the increment and the expiry be sent together and not as two separate calls?
Answer: If the program stops after the increment, the key never gets an expiry and the counter lives forever, so the user could stay blocked. In one transaction, both commands run together.
