---
title: Project with a live quiz
level: advanced
---

## Live quiz part 1: keys, answers and the ranking
You will build the fast part of a live quiz. A host asks a question, 20,000 people answer within 15 seconds on their phones, and everybody sees the ranking move. Each answer counts once, quick answers get more points, and late ones count nothing. The questions and the final results are kept in a normal database. Redis carries the moment in between.

### Step 1: what happens, and how often

| Event | Load |
|---|---|
| a player joins | 20,000 in the first minute |
| a player answers | up to 20,000 within a few seconds |
| show the top 10 | after each question, for everyone |
| show my own place | once per player and question |
| the result is saved | once at the end |

A relational database could store the answers, but computing the ranks for 20,000 players again after each question, and for each of them, is heavy work. This is what a sorted set is for.

### Step 2: the keys

| Key | Type | Content |
|---|---|---|
| `quiz:{77}:info` | hash | current question, its start time, the right choice |
| `quiz:{77}:players` | hash | player id to name |
| `quiz:{77}:answered:3` | set | who has answered question 3 |
| `quiz:{77}:score` | sorted set | points |
| `quiz:{77}:events` | stream | what must reach the screens and the database |

77 is the number of the quiz. The braces are a hash tag, so all keys of one quiz lie on one node of a cluster, and one script can use several of them. Different quizzes are spread over the nodes. Every key gets an expiry of a day, so a forgotten quiz cleans itself up.

### Step 3: joining

```text
> HSET quiz:{77}:info question 0 state waiting
(integer) 2
> HSETNX quiz:{77}:players p1 Mina
(integer) 1
> ZADD quiz:{77}:score NX 0 p1
(integer) 1
> EXPIRE quiz:{77}:players 86400 NX
(integer) 1
```

`HSETNX` and `ZADD NX` make joining harmless when it is repeated. If a phone loses its connection and joins again, the points stay. The program sends these commands in one pipeline.

### Step 4: starting a question

```python
def start_question(r, quiz, number, right_choice, seconds):
    key = f"quiz:{{{quiz}}}"
    now_s, now_us = r.time()
    start_ms = now_s * 1000 + now_us // 1000
    with r.pipeline(transaction=True) as pipe:
        pipe.hset(f"{key}:info", mapping={
            "question": number, "right": right_choice, "state": "open",
            "start": start_ms, "end": start_ms + seconds * 1000,
        })
        pipe.xadd(f"{key}:events", {"type": "question", "number": number})
        pipe.execute()
```

In a Python f-string, `{{` stands for one brace, so the key begins with `quiz:{77}`. The time comes from Redis, with `TIME`, and not from the web server. All servers and the script then use the same clock.

### Step 5: an answer

Now the heart of the project. The script checks the question, the time and the repetition, and gives points, all in one atomic step.

```lua
local info = redis.call("HMGET", KEYS[1], "question", "right", "start", "end")
local t = redis.call("TIME")
local now = t[1] * 1000 + math.floor(t[2] / 1000)
if info[1] ~= ARGV[2] or now > tonumber(info[4]) then
  return -1
end
if not redis.call("ZSCORE", KEYS[3], ARGV[1]) then
  return -3
end
if redis.call("SADD", KEYS[2], ARGV[1]) == 0 then
  return -2
end
if info[2] ~= ARGV[3] then
  return 0
end
local length = info[4] - info[3]
local points = 500 + math.floor(500 * (info[4] - now) / length)
redis.call("ZINCRBY", KEYS[3], points, ARGV[1])
return points
```

`KEYS` are the info hash, the set for this question and the ranking. `ARGV` are the player, the number of the question and the choice.

- `-1`: another question is running, or the time is over. A late answer to question 3 cannot count for question 4.
- `-3`: this player never joined.
- `-2`: the player has answered before. `SADD` returns 0 for a repeat. So a double tap on the phone changes nothing.
- `0`: a wrong answer.
- Otherwise a right answer gives 500 points, plus up to 500 for speed.

All checks that lead to a refusal come before the first write. After a write there is no way back in a script. The set gets an expiry too, which the program sets when it starts the question or in the same pipeline as the call.

20,000 calls of this script need about 10 microseconds each, so 0.2 seconds in total. The network will be the limit, and not Redis.

### Step 6: the ranking

```text
> ZADD quiz:{77}:score 1450 p1 1980 p2 1450 p3 0 p4
(integer) 3
> ZRANGE quiz:{77}:score 0 2 REV WITHSCORES
1) "p2"
2) "1980"
3) "p3"
4) "1450"
5) "p1"
6) "1450"
> ZREVRANK quiz:{77}:score p1
(integer) 2
> ZCOUNT quiz:{77}:score (1450 +inf
(integer) 1
```

p1 and p3 have equal points, but `ZREVRANK` gives them different places. For a fair display, count how many players have **more** points: `ZCOUNT` with an open border gives 1, so both are in place 2.

The names come from `HMGET quiz:{77}:players p2 p3 p1`. The top 10 is the same for everybody. So compute it once after each question and send the result to all, instead of 20,000 times.

### Exercise

The host wants to show how the answers are distributed: how many chose A, B, C, D. Extend the design. Where do you put the counting?

### Solution

Use a hash `quiz:{77}:choices:3` and call `HINCRBY KEYS[4] ARGV[3] 1` in the script directly after the `SADD` that accepted the answer. So each player counts exactly once, also with a wrong answer. After the question ends, `HGETALL` returns the four numbers. Counting in the web servers would need an additional step to add up the parts, and could count repeats.

### Key points

- List the events and their load, and then choose a type for each question that you must answer.
- A hash tag keeps the keys of one quiz together, so that scripts work in a cluster.
- The script checks first and writes last, and `SADD` rejects repeats.
- Use the clock of Redis, so that all servers agree about "too late".

### Questions

Question: Why does the script take the time from Redis and not from the web server or the phone?
Answer: The clocks of several servers differ by some milliseconds or more, and a phone can send any time it wants. One clock for the start of the question and for all answers is fair and cannot be manipulated by a client.

Question: How do you make sure that a player's answer counts only once?
Answer: A set per question holds the players who have answered. SADD returns 1 only for the first time. Since this happens in the same script as the points, two requests at the same moment cannot both count.

Question: Two players have the same score. How do you show the same place for both?
Answer: Do not use ZREVRANK, because it orders equal scores by their bytes. Count the members with a higher score using ZCOUNT with an open lower border, and add one. Equal scores then give equal places.

Question: Why are the braces in the key names important?
Answer: In a cluster only the text in braces decides about the slot. All keys of one quiz get the same slot, so a script can use them together. Different quizzes have different tags and are spread over the nodes.

## Live quiz part 2: live screens, saving and load
The points are counted. Now the result must reach 20,000 screens and later the database, the service must survive a restart, and you should know its limits before the big evening.

### Step 7: sending news to the screens

Each phone keeps a WebSocket connection to one of ten web servers. When a question ends, each server must tell its own 2,000 players the new top 10. One worker computes the result and publishes it.

```python
import json


def close_question(r, quiz, number):
    key = f"quiz:{{{quiz}}}"
    r.hset(f"{key}:info", "state", "closed")
    top = r.zrange(f"{key}:score", 0, 9, desc=True, withscores=True)
    names = r.hmget(f"{key}:players", [p for p, _ in top]) if top else []
    result = {
        "question": number,
        "top": [[name, int(points)] for name, (_, points) in zip(names, top)],
    }
    text = json.dumps(result)
    with r.pipeline(transaction=True) as pipe:
        pipe.hset(f"{key}:info", "last_result", text)
        pipe.publish(f"{key}:live", text)
        pipe.xadd(f"{key}:events", {"type": "closed", "result": text})
        pipe.execute()
```

The same result goes three ways, and each has a purpose.

1. `PUBLISH` reaches all web servers that are connected now. It is quick, and it may be lost.
2. The field `last_result` is for phones that connect a moment later or reconnect. They read it first and then listen.
3. The stream keeps the event for the worker that saves it to the database. There, nothing may be lost.

So the unsafe but fast way is always backed by a safe one.

### Step 8: many players ask for their own place

After each question, 20,000 phones want their place and points. Each web server asks for its 2,000 players in pipelines of a few hundred.

```python
def places(r, quiz, players):
    key = f"quiz:{{{quiz}}}:score"
    with r.pipeline(transaction=False) as pipe:
        for player in players:
            pipe.zscore(key, player)
        scores = pipe.execute()
        for score in scores:
            pipe.zcount(key, f"({score or 0}", "+inf")
        above = pipe.execute()
    return {
        player: (count + 1, int(score or 0))
        for player, count, score in zip(players, above, scores)
    }
```

The second round uses the results of the first, so two trips are needed. `ZCOUNT` takes logarithmic time, so 40,000 commands in total are a fraction of a second of work for Redis. If that is still too much, read the entire sorted set once per server and calculate the places there.

### Step 9: saving at the end

A worker reads the stream with a consumer group, as in the lesson about streams. When it sees the event `finished`, it reads the ranking in portions of 1,000 and writes it to the database in one transaction, with a unique key on `(quiz, player)`. If the worker dies and another one repeats the event, the insert finds the existing rows and changes nothing. Only after the commit does it call `XACK`. Then it can shorten the expiry of the quiz's keys to an hour.

### Step 10: what if Redis fails

Decide this before the evening, together with those who own the product.

- **Persistence**: `appendonly yes` with `everysec`. A crash loses at most about a second of answers.
- **A replica with Sentinel**, or a cluster with replicas. A failover takes some seconds, and the last answers may be missing.
- **The policy** is `noeviction`. A ranking must never be thrown away to make room. So the cache of the website must not share this server.
- **The clients**: a time limit of half a second, one retry for the answer. The retry is safe, because the script ignores a second answer. But the player then gets `-2` for an answer that did count. So the page treats `-2` as "already received" and not as an error.

### Step 11: a load test

```python
import random
import time
from concurrent.futures import ThreadPoolExecutor


def simulate(answer, players, choices="ABCD"):
    def one(player):
        begin = time.perf_counter()
        answer(player, random.choice(choices))
        return (time.perf_counter() - begin) * 1000

    with ThreadPoolExecutor(200) as pool:
        times = sorted(pool.map(one, players))
    return times[len(times) // 2], times[int(len(times) * 0.99)]
```

`answer` calls the script. The function returns the median and the 99th percentile in milliseconds. Run it from several machines, because one Python process is slower than Redis. During the test, look at `INFO commandstats` for the time per script call, at the network, and at `SLOWLOG`. Then check the rules: the number of members in the set equals the number of accepted answers, and the sum of all points equals the sum of the returned values.

And test the failure: stop the primary in the middle of a question.

### What we did not put into Redis

The questions, the accounts and the final results are in the database. If the Redis server burned down between two evenings, nothing of value would be lost. This is a good test for each design with Redis.

### Exercise

The quiz becomes popular: one million players in one quiz. All keys of a quiz lie on one node. Estimate whether it holds for the answers, and say what breaks first. What would you change?

### Solution

One million script calls of 10 microseconds are 10 seconds of work for one thread. The answers arrive within about 15 seconds, but mostly in the first five. So the node is overloaded, and answers wait. Memory is no problem: a sorted set with a million members takes around 100 MB.

Divide the players into 20 groups by a hash of their id: `quiz:{77:g5}:score` and so on. Each group has its own tag, so the groups spread over the nodes, and the script still works inside of one group. For the top 10, read the top 10 of each group and merge the 200 entries in the worker. For the own place, sum `ZCOUNT` over all groups, or show only a rounded place such as "top 5 percent", computed once per question from the distribution of scores. The time for a question is taken from one node and written into the info hash of every group.

### Key points

- Combine pub/sub for speed with a stored value and a stream for safety.
- A retry must be harmless, and the answer to a repeat should not look like an error.
- Keep data that must not be evicted away from a cache.
- When one key is too hot, divide it and merge the parts when you read.

### Questions

Question: Why are both pub/sub and a stream used for the same event?
Answer: They serve different receivers. Pub/sub brings the result to all connected servers at once, but stores nothing. The stream keeps the event until the saving worker has confirmed it, even if the worker was off. A stored last result helps clients that reconnect.

Question: How does the worker avoid saving a result twice?
Answer: It writes to the database with a unique key for quiz and player and confirms the stream entry only after the commit. If it crashes in between, the entry is delivered again, and the second insert changes nothing.

Question: Why may the quiz not share its Redis server with the page cache?
Answer: One server has one eviction policy. The cache needs keys to be removed when memory is full. The quiz needs that never to happen. With separate servers, each has the right policy, and a wave of cache traffic does not slow down the game.

Question: A sorted set receives more updates than one node can execute. What do you do?
Answer: Divide the members into several sorted sets by a hash of the member, each with its own hash tag, so that they lie on different nodes. Read the top of each part and merge them for the overall top. The rank of a member is the sum of the counts of higher scores in all parts.
