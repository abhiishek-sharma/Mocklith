---
title: In depth
level: advanced
---

## Choosing between consistency and availability
When data lives on several machines, the network between them will sometimes break. During that time a machine has two choices for a request. It can refuse, because it cannot be sure that its data is current. That keeps the data consistent. Or it can answer with what it has and repair differences later. That keeps the system available. This is the core of the CAP theorem, and it is a choice only during the break. The rest of the time the trade is between consistency and speed, because asking other machines costs time. Choose for each kind of data, not for the whole system. A bank transfer should refuse. A shopping cart may accept both versions and merge them. Always say what the user would see in each case.

### Key points

- Payments and the last items in stock need strict rules, because mistakes cost money and trust.

### Questions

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

### Key points

- It is a cache stampede.

### Questions

Question: At midnight your database gets a huge peak because the cache entry for the home page ended. What is this problem called and how do you prevent it?
Answer: It is a cache stampede. Let one request rebuild the entry while others wait or use the old value, refresh popular entries before they end, and add a random part to end times.

## One action over several services
In one database, a transaction makes several changes together or not at all. With separate services and databases, that is gone. Locking all of them together with a two phase commit is possible, but slow, and it blocks when the coordinator fails. Many systems use a saga: a chain of local transactions, each with an action that undoes it. If the payment fails, the reservation is cancelled. Others can see the state in between, so give it a name, such as "pending".

A smaller problem hides inside: a service saves its data and then sends an event, but it can crash between the two. The outbox pattern stores the event in the same database transaction, and another process sends it later. It may be sent twice, so receivers must handle repeats.

### Key points

- A crash after saving means the event is never sent, and other services do not learn about the order.

### Questions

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

### Key points

- A dead one fails at once and callers can react.

### Questions

Question: Why can a slow dependency be more dangerous than one that is completely down?
Answer: A dead one fails at once and callers can react. A slow one holds threads and connections while callers wait, so they run out of them and fail too. Timeouts and a circuit breaker turn slow into a quick failure.
