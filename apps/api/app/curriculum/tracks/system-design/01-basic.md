---
title: The basics
level: basic
---

## Begin with what the system must do
A design is only good or bad for a certain need, so find the need first. Ask what users do, which few actions matter most, and what is out of scope. These are functional requirements. Then ask about size, speed, correctness and availability: how many users, how fast an answer must come, whether data may be a few seconds old, and what happens if it is lost. These decide the design. A chat for 200 people in one office and one for 200 million people share a feature list and nothing else. Say your assumptions aloud and write them down. The common mistake is to name databases and queues in the first minute, before anyone knows what they are for.

### Key points

- Good questions are how many people try to book the same event at once, whether a seat may ever be sold twice, and how fast the page must answer.

### Questions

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

### Key points

- Writes are few, so one database can probably take them.

### Questions

Question: Your estimate shows 60 writes and 4,600 reads per second. What does this tell you about where to put your effort?
Answer: Writes are few, so one database can probably take them. Reads are the main load, so think about caching, read copies and simple queries first.

## Many equal servers behind a load balancer
If one server is too slow, you can buy a larger one or use more of them. A larger one is simple, but it has a limit and is still a single point of failure. With several servers, a load balancer spreads the requests and stops sending them to a server whose health check fails. For this to work, any server must be able to answer any request. So keep no user state in a server's memory or on its disk. Sessions go to a shared store or a signed cookie, and files go to object storage. Servers like this are called stateless. You can then add, remove or restart one at any time. The database holds the state, so it is usually the next limit.

### Key points

- The login session is kept in the memory of one server, and the load balancer sends the next request to the other one.

### Questions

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

### Key points

- Delete or update the cache entry when the database changes, and give each entry an end time so that a missed update repairs itself.

### Questions

Question: In the example, the last call returns the old name. What are two ways to limit this problem?
Answer: Delete or update the cache entry when the database changes, and give each entry an end time so that a missed update repairs itself. How short that time is depends on how old the answer may be.
