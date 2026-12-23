---
title: System design
group: foundations
summary: Turn vague needs into a design with clear numbers, trade-offs and answers for failure.
aliases: distributed systems, software architecture, high level design
---

# Basic

## Begin with what the system must do
A design is only good or bad for a certain need, so find the need first. Ask what users do, which few actions matter most, and what is out of scope. These are functional requirements. Then ask about size, speed, correctness and availability: how many users, how fast an answer must come, whether data may be a few seconds old, and what happens if it is lost. These decide the design. A chat for 200 people in one office and one for 200 million people share a feature list and nothing else. Say your assumptions aloud and write them down. The common mistake is to name databases and queues in the first minute, before anyone knows what they are for.

Question: You are asked to design a system for booking seats. Which two or three questions would change the design the most?
Answer: Good questions are how many people try to book the same event at once, whether a seat may ever be sold twice, and how fast the page must answer. They decide how strict the data must be and where the load falls.

## Rough numbers show where the problem is
A short calculation tells you what kind of system you need. Turn users into requests per second, bytes per second and storage per year. A day has 86,400 seconds, and 100,000 is close enough. Multiply the average by a factor of 2 to 10 for the busy hour. The aim is the size, not the exact number: 50 requests per second fit on one server, 50,000 do not. Compare reads with writes too, because a system with a hundred reads for each write needs different help than one that mostly writes. After each number, say what it means for the design. A number without a conclusion does not help.

```python
users = 2_000_000
posts_per_day = users * 0.5
reads_per_day = users * 40
day = 86_400
peak = 5

print("writes per second at peak:", round(posts_per_day * peak / day))
print("reads per second at peak:", round(reads_per_day * peak / day))
print("text per year in GB:", round(posts_per_day * 1_000 * 365 / 1e9))
```

Output:
```text
writes per second at peak: 58
reads per second at peak: 4630
text per year in GB: 365
```

Question: Your estimate shows 60 writes and 4,600 reads per second. What does this tell you about where to put your effort?
Answer: Writes are few, so one database can probably take them. Reads are the main load, so think about caching, read copies and simple queries first.

## Many equal servers behind a load balancer
If one server is too slow, you can buy a larger one or use more of them. A larger one is simple, but it has a limit and is still a single point of failure. With several servers, a load balancer spreads the requests and stops sending them to a server whose health check fails. For this to work, any server must be able to answer any request. So keep no user state in a server's memory or on its disk. Sessions go to a shared store or a signed cookie, and files go to object storage. Servers like this are called stateless. You can then add, remove or restart one at any time. The database holds the state, so it is usually the next limit.

Question: Users are logged out at random after you add a second web server. What is the likely reason?
Answer: The login session is kept in the memory of one server, and the load balancer sends the next request to the other one. Put sessions in a shared store or a signed cookie, so that any server can answer.

## Caching saves repeated work
A cache keeps the result of slow work close by, so the next request gets it quickly. Caches exist in the browser, in a content delivery network near the user, in memory next to your servers and inside databases. They work well when the same data is read often and changes rarely. The usual pattern is called cache-aside: look in the cache, and on a miss read the database and store the result with an end time. The hard part is old data. When the source changes, delete the cache entry, and keep an end time as a safety net. Before you add a cache, ask how old an answer may be. A price at checkout and a list of popular posts have different answers.

```python
database = {"p1": "Lamp"}
cache = {}


def get_product(key):
    if key in cache:
        return cache[key], "cache"
    value = database[key]
    cache[key] = value  # a real cache also sets an end time
    return value, "database"


print(get_product("p1"))
print(get_product("p1"))
database["p1"] = "Desk lamp"
print(get_product("p1"))
```

Output:
```text
('Lamp', 'database')
('Lamp', 'cache')
('Lamp', 'cache')
```

Question: In the example, the last call returns the old name. What are two ways to limit this problem?
Answer: Delete or update the cache entry when the database changes, and give each entry an end time so that a missed update repairs itself. How short that time is depends on how old the answer may be.

# Intermediate

## Read replicas and old data
A database can copy its changes to other servers, called replicas. Reads can go to them while writes go to one leader. This gives more room for reads and a spare server if the leader fails. Most setups copy asynchronously: the leader answers before the replicas have the change. So a replica can be behind for a moment, and a user who saves a profile and loads the page again may see the old version. Send such reads to the leader for a short time after a write, or wait until the replica has reached that write. Asynchronous copying also means that the newest writes can be lost if the leader dies. Synchronous copying avoids that, but each write must wait for another server.

Question: A user changes their name, reloads and sees the old one. The database has read replicas. What happened and what can you do?
Answer: The read went to a replica that had not received the change yet. Read the user's own data from the leader shortly after a write, or wait until the replica has caught up to that write.

## Splitting data over several databases
Replicas help with reads, but every one of them holds all data and takes all writes. When the data or the writes are too much for one machine, you split them: each shard holds a part. The shard key decides where a row goes, and it is the most important choice. A good key spreads the load evenly and is part of most queries, so a request goes to one shard. If you split messages by day, all of today's writes hit one shard. If you split by user, one very large customer can still be too big. Queries over all shards, joins and transactions between them become slow or hard. Try simpler things first: better indexes, a larger machine, caching, and moving old data away.

```python
import zlib
from collections import Counter

messages = [(f"user-{i % 50}", "2026-05-01") for i in range(1000)]


def shard(key):
    return zlib.crc32(key.encode()) % 4


by_day = Counter(shard(day) for user, day in messages)
by_user = Counter(shard(user) for user, day in messages)
print("by day:", sorted(by_day.items()))
print("by user:", sorted(by_user.items()))
```

Output:
```text
by day: [(2, 1000)]
by user: [(0, 260), (1, 240), (2, 260), (3, 240)]
```

Question: Why is the date often a bad shard key for a system that stores new messages all day?
Answer: All new messages have the same date, so every write goes to one shard while the others rest. A key such as the conversation or user id spreads the writes.

## Queues move slow work out of the request
If a request must send an email, resize a picture and update a report, the user waits for all of it, and one failure breaks everything. Do only what the answer needs, put the rest into a queue, and let workers handle it. A peak then makes the queue longer but does not break the site. You pay with new questions. The user may not see the result at once, so show a status. A message may arrive twice, so workers must be safe to repeat. Order may change with several workers. And if workers are always slower than the incoming work, the queue grows without end. Watch the age of the oldest message, because it shows how late your users' work really is.

Question: Which parts of placing an order would you do inside the request, and which through a queue?
Answer: Check and save the order inside the request, because the user must know whether it worked. Emails, invoices, reports and search updates can go through a queue, since a short delay does no harm.

## Safe repeats with idempotency keys
Networks fail at the worst moment. A client sends "pay 20" and gets no answer. Was it paid or not? If the client tries again, the customer may pay twice, and if it does not, perhaps nothing was paid. An idempotency key solves this. The client creates a unique id for the action and sends the same id with every attempt. The server stores the id with the result. If the id is already known, it returns the saved result and does not pay again. Store the id and the change in one transaction, with a unique rule in the database, so that two attempts at the same moment cannot both pass. Requests that set a value, such as "set the address to X", are naturally safe to repeat.

```python
results = {}
balance = 100


def pay(key, amount):
    global balance
    if key not in results:
        balance -= amount
        results[key] = f"paid {amount}, balance {balance}"
    return results[key]


print(pay("order-7", 20))
print(pay("order-7", 20))
print(balance)
```

Output:
```text
paid 20, balance 80
paid 20, balance 80
80
```

Question: Who should create the idempotency key, the client or the server, and why?
Answer: The client, once for each intended action, and it must send the same key again when it retries. The server cannot know by itself whether two equal requests are one retry or two real payments.

# Advanced

## Choosing between consistency and availability
When data lives on several machines, the network between them will sometimes break. During that time a machine has two choices for a request. It can refuse, because it cannot be sure that its data is current. That keeps the data consistent. Or it can answer with what it has and repair differences later. That keeps the system available. This is the core of the CAP theorem, and it is a choice only during the break. The rest of the time the trade is between consistency and speed, because asking other machines costs time. Choose for each kind of data, not for the whole system. A bank transfer should refuse. A shopping cart may accept both versions and merge them. Always say what the user would see in each case.

Question: In one shop system, which data would you keep strictly consistent, and which may be old for a while?
Answer: Payments and the last items in stock need strict rules, because mistakes cost money and trust. Product texts, ratings and recommendations may be some seconds or minutes old without harm. The point is to choose per kind of data and give a reason.

## When the cache makes things worse
A cache can hide a database that is too weak to work alone, and you notice this only when the cache is empty. In a stampede, a popular entry ends, and a thousand requests miss at the same moment and all ask the database. Let only one of them rebuild the entry while others wait or get the old value. If many entries were stored together, they also end together, so add a random part to each end time. Requests for keys that do not exist always miss, so store "not found" for a short time too. A very popular key can overload a single cache server, and a small local copy in each web server helps. Test what happens after a full cache restart, before it happens in production.

```python
import random


def end_time(base_seconds, rng):
    return base_seconds + rng.randint(0, base_seconds // 10)


rng = random.Random(1)
times = [end_time(600, rng) for _ in range(1000)]
print("all between 600 and 660:", min(times) >= 600 and max(times) <= 660)
print("same second at most:", max(times.count(t) for t in set(times)) < 100)
```

Output:
```text
all between 600 and 660: True
same second at most: True
```

Question: At midnight your database gets a huge peak because the cache entry for the home page ended. What is this problem called and how do you prevent it?
Answer: It is a cache stampede. Let one request rebuild the entry while others wait or use the old value, refresh popular entries before they end, and add a random part to end times.

## One action over several services
In one database, a transaction makes several changes together or not at all. With separate services and databases, that is gone. Locking all of them together with a two phase commit is possible, but slow, and it blocks when the coordinator fails. Many systems use a saga: a chain of local transactions, each with an action that undoes it. If the payment fails, the reservation is cancelled. Others can see the state in between, so give it a name, such as "pending".

A smaller problem hides inside: a service saves its data and then sends an event, but it can crash between the two. The outbox pattern stores the event in the same database transaction, and another process sends it later. It may be sent twice, so receivers must handle repeats.

Question: A service saves an order and then publishes an event. Why is this order of steps not enough, and how does an outbox table help?
Answer: A crash after saving means the event is never sent, and other services do not learn about the order. With an outbox, the order and the event are saved in one transaction, and a separate process sends the event until it succeeds.

## Design for the day a part fails
In a large system something is always broken, so decide what users see then. Every call over the network needs a timeout, or one slow service takes all threads of its callers. Retry only a few times, with growing random waits. A circuit breaker counts failures and, after too many, stops calling for a while, which gives the other side time to recover. Separate pools of connections keep one bad dependency from using up everything. Then plan the reduced version: search without personal results is better than an error page. Go through your drawing part by part and ask "what if this is slow?", which is harder than "what if this is gone?". Finally, name the numbers you would watch to know that it happens.

```python
class Breaker:
    def __init__(self, limit):
        self.limit, self.failures = limit, 0

    def call(self, action, fallback):
        if self.failures >= self.limit:
            return fallback  # a real one tries again after a pause
        try:
            result = action()
            self.failures = 0
            return result
        except TimeoutError:
            self.failures += 1
            return fallback


calls = 0


def slow_service():
    global calls
    calls += 1
    raise TimeoutError


breaker = Breaker(limit=3)
answers = [breaker.call(slow_service, "popular items") for _ in range(10)]
print(answers[-1], "| real calls:", calls)
```

Output:
```text
popular items | real calls: 3
```

Question: Why can a slow dependency be more dangerous than one that is completely down?
Answer: A dead one fails at once and callers can react. A slow one holds threads and connections while callers wait, so they run out of them and fail too. Timeouts and a circuit breaker turn slow into a quick failure.
