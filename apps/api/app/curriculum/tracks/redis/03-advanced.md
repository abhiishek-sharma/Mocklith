---
title: In depth
level: advanced
---

## One thread and slow commands
Redis runs commands one after another on a single main thread. Newer versions can use extra threads for network work, but the commands themselves still take turns. That is why each command is atomic, and why one slow command delays every client. `KEYS *` walks the whole key space and should not run in production. Use `SCAN`, which returns a small batch each time and may repeat a key. Deleting a huge key also takes time, so `UNLINK` frees the memory in the background. Look for big keys and commands that read a whole collection, and check `SLOWLOG`.

```bash
redis-cli SLOWLOG GET 5
redis-cli --bigkeys
redis-cli SCAN 0 MATCH "session:*" COUNT 200
redis-cli UNLINK old:report
```

### Key points

- Commands run one at a time on the main thread, and KEYS must visit every key.

### Questions

Question: One engineer runs KEYS on a large production instance and every service slows down. Why?
Answer: Commands run one at a time on the main thread, and KEYS must visit every key. All other commands wait until it is done. SCAN does the same job in small steps so others can run between them.

## Locks and their limits
A simple lock is `SET key token NX PX 10000`: it succeeds only if the key is absent, and it expires in case the owner dies. Use a random token and release with a script that deletes the key only if the token is still yours. Otherwise you may delete a lock that expired and now belongs to someone else. This lock is not fully safe. The owner can pause for longer than the expiry and then keep writing, and replication is asynchronous, so a failover can lose the lock. Use it to avoid doing work twice. When correctness depends on it, make the protected resource reject old writers, for example with a rising version number.

```lua
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0
```

### Key points

- The lock expires and another worker takes it, then the first wakes up and keeps working, so two workers act at once.

### Questions

Question: A worker holds a Redis lock with a 10 second expiry and then freezes for 15 seconds. What can go wrong?
Answer: The lock expires and another worker takes it, then the first wakes up and keeps working, so two workers act at once. The resource itself must reject the old one, for example by checking a version number that rises with each lock.

## Cluster slots and hash tags
Redis Cluster splits the keys over several servers. A hash of the key picks one of 16384 slots, and each slot belongs to one primary. Clients learn the map and go straight to the right server. The catch is that a command, transaction or script that uses several keys needs all of them in the same slot. If part of the key is in braces, only that part is hashed, so `cart:{42}` and `profile:{42}` stay together. Do not overuse this, because one tag for everything puts all load on one server. A single very popular key also cannot be split, however many servers you add.

```bash
redis-cli -c CLUSTER KEYSLOT "cart:{42}"
redis-cli -c CLUSTER KEYSLOT "profile:{42}"
redis-cli -c MGET "cart:{42}" "profile:{42}"
```

### Key points

- When a key contains braces, only the text inside them is hashed.

### Questions

Question: Why do the keys cart:{42} and profile:{42} always land on the same server in a cluster?
Answer: When a key contains braces, only the text inside them is hashed. Both keys hash the text 42, so they get the same slot, and one command can use both.
