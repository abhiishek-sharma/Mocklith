---
title: Events, failures and web APIs
level: intermediate
---

## Three ways to call a function, retries and dead letters
A function throws an error. What happens next? Is the event lost, is it tried again, by whom, how often? The answer depends on **how** the function was called. If you cannot answer it for each of your functions, you will lose data one day without noticing.

### The three ways

| Way | Examples | After an error |
|---|---|---|
| **Synchronous** | HTTP gateway, direct call | the caller gets the error and must decide |
| **Asynchronous** | new file, notice, schedule | the platform tries again some times, then gives up |
| **Polling** | queue, stream | the platform reads the same messages again |

In the synchronous way, somebody waits. In the asynchronous way, the platform takes the event, says "accepted", and calls your function later. The sender never hears of your error. With polling, the platform itself fetches messages from a queue and passes them to the function. If the function ends well, they are deleted.

On Lambda, an asynchronous event is tried **two more times** after the first failure. After that it is **gone**, unless you set a place for failed events. Other platforms have other numbers, and some do not repeat at all unless you switch it on. Look it up for each trigger that you use.

### Which errors are worth repeating

- **Errors that pass**: a timeout, a database that restarts, "too many requests", status 429 or 503. Repeat.
- **Errors that stay**: a missing field, an unknown customer, status 400. Repeating gives the same result a hundred times and hides good work behind it.

So sort errors in the code. Raise an error only for the first kind. For the second, note the event and end normally.

```python
class Temporary(Exception):
    pass


def store(order):
    if order.get("total") is None:
        return "rejected: no total"
    if order.get("database") == "down":
        raise Temporary("database is down")
    return "stored"


def run(order, tries=3):
    for attempt in range(1, tries + 1):
        try:
            return f"{store(order)} (try {attempt})"
        except Temporary as error:
            last = str(error)
    return f"dead letter: {last}"


print(run({"id": 1, "total": 5}))
print(run({"id": 2}))
print(run({"id": 3, "total": 5, "database": "down"}))
```

Output:
```text
stored (try 1)
rejected: no total (try 1)
dead letter: database is down
```

`run` plays the role of the platform here.

### Pauses between tries

If a database is overloaded and a thousand instances try again at once, they push it down again. So wait longer after each failure: one second, two, four, eight. This is **exponential backoff**. And add a random part, called **jitter**, or all come back at the same moment.

```python
import random


def pause(attempt, base=1.0, limit=30.0, rng=random):
    return rng.uniform(0, min(limit, base * 2 ** attempt))


print([min(30.0, 2.0 ** attempt) for attempt in range(7)])
rng = random.Random(1)
print(all(pause(5, rng=rng) <= 30.0 for _ in range(1000)))
```

Output:
```text
[1.0, 2.0, 4.0, 8.0, 16.0, 30.0, 30.0]
True
```

The list shows the upper limits. The real pause is anywhere between zero and the limit.

Do not sleep for long **inside** a function, because you pay for the waiting time. Let the queue or the platform wait: give the message back with a delay.

### Too many layers of retries

Your code tries three times, the library that it uses tries three times, and the queue delivers five times. That makes 45 calls to a service that is already in trouble. Decide on **one** place that repeats. Usually the queue is the best, and the code tries at most once more for a short network fault.

### Dead letters

An event that failed too often goes to a **dead-letter queue** (DLQ), a place where it waits for a person. It has two purposes: the bad event no longer blocks others, and it is not lost.

A dead-letter queue that nobody watches is only a slower way to lose data. You need three things:

1. An alarm as soon as it is not empty.
2. The reason, together with the event: error text, time, version of the code.
3. A tested way to send events back after the repair.

On Lambda, an **on-failure destination** is better than the older DLQ setting of the function, because it also stores the error and the answer. For queues, the setting belongs to the **queue**: after `maxReceiveCount` deliveries, the message moves.

### Timeouts

A function that exceeds its time limit is stopped hard, in the middle of its work. No `except` and no `finally` runs. So:

- Set the time limit of **outside calls** much shorter than that of the function, for example 3 seconds out of 10. Then your code can react.
- For long work in a loop, look at the remaining time and stop in good order:

```python
class Context:
    def __init__(self, times):
        self.times = iter(times)

    def get_remaining_time_in_millis(self):
        return next(self.times)


def handler(event, context):
    done = 0
    for item in event["items"]:
        if context.get_remaining_time_in_millis() < 2_000:
            break
        done += 1
    return {"done": done, "rest": event["items"][done:]}


print(handler({"items": ["a", "b", "c"]}, Context([9_000, 4_000, 1_500])))
```

Output:
```text
{'done': 2, 'rest': ['c']}
```

`Context` is our stand-in for the real object. The rest can go into a new message.

### Exercise

A nightly schedule starts a function that asks a partner for prices. The partner was down for 20 minutes at that time. In the morning, the old prices are still shown, and there is no alarm. Say what happened, and name three improvements.

### Solution

The schedule calls the function asynchronously. It failed, was tried two more times within a few minutes, and the event was dropped.

1. Set a failure destination, for example a queue, with an alarm.
2. Spread the tries over more time than such an outage: put the work into a queue with a delay between deliveries, or use a scheduler with its own retries over hours.
3. Alarm on the **result** and not only on the error: "the newest price is older than 26 hours". This also finds the case that the schedule never started.

### Key points

- Know for each trigger who repeats, how often, and what happens at the end.
- Repeat only errors that can pass, with growing and random pauses, in one place.
- Set a failure destination or dead-letter queue, with an alarm.
- Outside calls need a shorter time limit than the function.

### Questions

Question: What is the difference between a synchronous and an asynchronous call of a function?
Answer: In a synchronous call, the caller waits and gets the result or the error, so it decides about retries. In an asynchronous call, the platform takes the event and confirms at once, and it later runs and repeats the function by itself. After the last try, the event is lost unless a failure destination is set.

Question: When should a function not raise an error for a failed event?
Answer: When repeating cannot help, for example with a missing field or an invalid format. Then I record the event with its reason and end normally, so it does not come back again and again and does not block other messages.

Question: Why do you add jitter to retries?
Answer: Without a random part, all callers that failed at the same moment also try again at the same moment, and the service is hit by the next wave. Random pauses spread the calls over time and let the service recover.

Question: A function has a time limit of 10 seconds and calls an API with a limit of 30 seconds. What goes wrong?
Answer: If the API hangs, the platform kills the function after 10 seconds, without cleanup and with a poor error message. The API limit must be clearly below the function's, such as 3 seconds, so that my code can log the reason, answer the caller or try again.

## Idempotency: when the same event arrives twice
A customer orders once and is charged twice. The logs show no error. The function ran twice for one order, and both runs were successful. This is not a rare fault of the platform. It is how these systems are made.

### Why events come twice

Nearly every event source promises **at-least-once** delivery. It keeps an event until it hears "done". If the function finishes its work, and the "done" gets lost, the source must send the event again, since it cannot know what happened. The other promise, at most once, would lose events. Twice is the better evil, because you can protect yourself against it.

More reasons: the function was slower than the waiting time of the queue. A user clicked twice. A client repeated a request after a network error. A person sent back the messages of the dead-letter queue.

A function is **idempotent** if a second run with the same event leaves the same result as one run.

### Some work is idempotent already

| Work | Twice is harmless? |
|---|---|
| Set the state of an order to "paid" | yes |
| Write a file with a fixed name | yes |
| Delete a row by its ID | yes |
| Add 5 to a balance | no |
| Insert a row with a new random ID | no |
| Send a mail, charge a card | no |

So the first step is to **change the work**: "set the balance to 25" and not "add 5". Name a result after the event and not at random.

### Remember what was done

If that is impossible, store a mark for each finished event. The obvious code has a gap:

```python
done = set()
charges = []


def check(event):
    return event["id"] in done


def finish(event):
    charges.append(event["id"])
    done.add(event["id"])


first = check({"id": "e1"})   # instance A looks
second = check({"id": "e1"})  # instance B looks at the same time
if not first:
    finish({"id": "e1"})
if not second:
    finish({"id": "e1"})
print(charges)
```

Output:
```text
['e1', 'e1']
```

Both instances looked **before** one of them wrote. "Look, then write" as two steps lets both pass. You need **one step** that only one of them can win. A database has this: a unique key.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE payments (order_id TEXT PRIMARY KEY, amount INTEGER)")


def charge(event):
    try:
        with db:
            db.execute(
                "INSERT INTO payments VALUES (?, ?)",
                (event["order_id"], event["amount"]),
            )
    except sqlite3.IntegrityError:
        return "already charged"
    return "charged"


print(charge({"order_id": "o1", "amount": 20}))
print(charge({"order_id": "o1", "amount": 20}))
print(db.execute("SELECT COUNT(*) FROM payments").fetchone()[0])
```

Output:
```text
charged
already charged
1
```

The insert either works or fails, and the database decides. `with db:` makes one transaction. If the real result, for example a new balance, is in the **same database**, put both changes into this transaction. Then you are finished, and the solution is complete.

In a key-value store, the same thing is a **conditional write**: "write this item only if the key does not exist".

### Work outside of your database

A payment partner is not part of your transaction. Think about where the function can die:

1. Write "o1 started".
2. Call the partner.
3. Write "o1 finished" with the result.

If it dies between 1 and 2, nothing was charged, but the mark exists. If it dies between 2 and 3, the money has moved, and nobody wrote it down. On the next try you cannot tell the two apart. Two things solve this:

- **An idempotency key for the partner.** Send a key such as `charge-o1` with the call. A good payment service stores it, and at the second call it returns the first result without charging again. Then you can simply repeat.
- **An end time for "started".** If a mark is older than the longest run of the function, the run is dead, and another may take over.

If the partner knows no such key, ask it first: "is there already a charge for o1?"

### Choosing the key

Take an ID from the **business**: the order number, the invoice number. Not the message ID of the queue. If a customer clicks twice, two messages with different IDs arrive for one order. The message ID protects against a repeated delivery only.

For an API, let the client create a random key and send it as a header, such as `Idempotency-Key`. Store the key with the answer, and return the stored answer on a repeat. If the same key comes with **other content**, refuse it.

Delete old marks after some days or weeks, but keep them longer than any queue keeps its messages.

### A trap: parallel runs

The second event can arrive while the first is **still running**. "Already started, so I say done" is wrong, since the first run could still fail, and then nobody does the work. Raise an error, so that the event comes back later. By then the first run is finished or its mark has expired.

### Exercise

A function receives "customer earned 10 points" and runs `UPDATE customers SET points = points + 10`. Events have an `id`. Rewrite the steps so that a repeated event does no harm, using one database.

### Solution

```sql
CREATE TABLE customers (id TEXT PRIMARY KEY, points INTEGER);
CREATE TABLE seen (event_id TEXT PRIMARY KEY);
INSERT INTO customers VALUES ('c1', 0);

BEGIN;
INSERT INTO seen VALUES ('e7');
UPDATE customers SET points = points + 10 WHERE id = 'c1';
COMMIT;

SELECT points FROM customers;
```

Output:
```text
points
10
```

The mark and the points change in one transaction. If event `e7` comes again, the first insert fails because of the primary key, the transaction is rolled back, and the points stay at 10. The function then ends normally.

### Key points

- At-least-once delivery means that each handler must expect repeats.
- Prefer work that is idempotent by nature, such as setting a value.
- Store a mark in one atomic step, together with the result if possible.
- Use a key from the business, and pass it on to outside services.

### Questions

Question: What does idempotent mean, and why does a function that reads from a queue need it?
Answer: Handling the same event twice has the same result as handling it once. Queues deliver at least once: after a timeout, a crash or a lost confirmation, the message comes again. Without idempotency, a customer could be charged twice.

Question: Why is "check whether the ID exists, then insert it" not safe?
Answer: Two instances can both check before one of them inserts, so both continue. The check and the write must be one atomic operation, such as an insert with a unique key or a conditional write, where the database lets only one win.

Question: Your function crashed after charging the card and before saving the result. How do you make the retry safe?
Answer: I pass a stable idempotency key to the payment provider, derived from the order. The retry sends the same key, and the provider returns the first result without a second charge. If the provider has no such feature, I look up existing charges for the order first.

Question: Should you use the message ID as the idempotency key?
Answer: Only against repeated deliveries of one message. If the sender publishes twice, the message IDs differ although the business event is the same. An ID such as the order number covers both cases.

## Queues, batches and order
A shop gets 5,000 orders in one minute. Each needs half a second of work, and the database can bear 20 at a time. If the web request starts the work directly, everything breaks. A **queue** between the two lets orders wait, and a function takes them at a speed that the rest can stand.

### How a queue feeds a function

The platform asks the queue for messages and calls your function with a **batch**, for example ten. While the function works, the messages are **hidden** from others for a time, the **visibility timeout**. If the function ends well, the platform deletes them. If it fails or the time is over, they appear again.

Two settings decide whether this works:

- The visibility timeout must be **longer** than the function's time limit. AWS recommends six times as long for Lambda. Otherwise a second instance gets a message while the first one still works on it.
- After a number of deliveries, the message goes to the dead-letter queue. Allow a few, for example five, so that a short fault does not send good messages there.

### How long will the queue take?

```python
def drain_minutes(waiting, per_minute_in, workers, seconds_each):
    per_minute_out = workers * 60 / seconds_each
    spare = per_minute_out - per_minute_in
    return None if spare <= 0 else round(waiting / spare, 1)


print(drain_minutes(5000, 200, workers=20, seconds_each=0.5))
print(drain_minutes(5000, 200, workers=2, seconds_each=0.5))
print(drain_minutes(5000, 200, workers=1, seconds_each=0.5))
```

Output:
```text
2.3
125.0
None
```

With 20 workers, the peak is gone in about two minutes. With one, 120 go out and 200 come in, so the queue grows without end. That is why you watch the **age of the oldest message**. Its number of messages alone does not tell you whether you keep up.

### One bad message in a batch

Nine messages work, the tenth fails. If you raise an error, **all ten** come back, and nine are done again. So report only the failed ones:

```python
import json


def ship(order):
    if order["weight"] <= 0:
        raise ValueError("weight must be positive")


def handler(event, context):
    failed = []
    for record in event["Records"]:
        try:
            ship(json.loads(record["body"]))
        except Exception as error:
            print("failed", record["messageId"], error)
            failed.append({"itemIdentifier": record["messageId"]})
    return {"batchItemFailures": failed}


weights = [2, 0, 5]
records = [
    {"messageId": f"m{number}", "body": json.dumps({"weight": weight})}
    for number, weight in enumerate(weights, start=1)
]
print(handler({"Records": records}, None))
```

Output:
```text
failed m2 weight must be positive
{'batchItemFailures': [{'itemIdentifier': 'm2'}]}
```

This is the form for Lambda with SQS, and it must be switched on in the trigger (`ReportBatchItemFailures`). Without the switch, the answer is ignored, and all messages count as done, the bad one too. Test this once with a broken message.

### How large should a batch be?

Large batches need fewer calls and can write to a database in one step. But the whole batch must fit into the time limit, and one slow message delays the rest. For work of milliseconds, take 100 or more with a short waiting time to fill the batch. For work of seconds, take one to ten.

### Order

Ordinary queues do **not** keep the order. "Order cancelled" can arrive before "order created". There are two ways to live with it.

**Do not need order.** Give each event a version or time, and ignore older ones:

```python
state = {}


def apply(event):
    current = state.get(event["id"], {"version": 0})
    if event["version"] <= current["version"]:
        return "ignored"
    state[event["id"]] = event
    return "applied"


created = {"id": "o1", "version": 1, "status": "created"}
cancelled = {"id": "o1", "version": 2, "status": "cancelled"}
print(apply(cancelled), apply(created), state["o1"]["status"])
```

Output:
```text
applied ignored cancelled
```

This works if each event has the **whole** state. It also makes repeats harmless. In a real database, the comparison belongs into the condition of the update.

**Let the queue keep order per key.** FIFO queues, sessions and ordering keys keep the order of all messages with the same key, for example the customer. Different customers still run in parallel. The price: a message that fails holds back all later ones of its key.

Never ask for one order over **everything**. That means one worker, and no scaling.

### Queue or stream

A **stream** such as Kinesis, Kafka or Event Hubs keeps all records for some days, in order within a **partition**. Reading does not delete. Several applications can read the same data, and you can go back.

| Question | Queue | Stream |
|---|---|---|
| After reading | the message is deleted | it stays |
| Several readers of all data | one queue for each | yes |
| Order | none, or per key | within a partition |
| A bad message | goes aside after some tries | blocks its partition until you act |
| Parallel work | many workers | about one per partition |

The line about bad messages is important. With a stream, a function that always fails at one record stops all progress in this partition, perhaps for days. So limit the tries and the age, let the platform split a failing batch, and set a failure destination.

### Exercise

Messages of a queue are sometimes handled twice, always the large ones. The function's time limit is 60 seconds, the visibility timeout is 30 seconds, and large messages take about 45 seconds. Explain it and repair it.

### Solution

After 30 seconds, the queue believes that the worker is dead and shows the message again. A second instance starts it while the first still works. Small messages finish in time, so only large ones are affected. Set the visibility timeout well above the time limit, for example to 6 minutes. This removes the reason but not the general possibility of repeats, so the handler must be idempotent as well. If large messages are far slower than the rest, a queue of their own is worth considering.

### Key points

- The visibility timeout must be longer than the function's time limit.
- Report failed messages one by one, and check that the setting is on.
- Watch the age of the oldest message.
- Keep order per key or make order unnecessary, never order for everything.

### Questions

Question: Why put a queue between an API and a slow job?
Answer: The API can answer at once, a peak waits in the queue and does not overload the systems behind it, and failed work is repeated by itself. I control the speed through the number of workers. The user gets an ID and can ask for the state.

Question: One message in a batch of ten fails, and nine customers get their mail twice. What is wrong?
Answer: The function raised an error for the whole batch, so all ten were delivered again. It should catch errors per message and report only the failed IDs, and the trigger must have this partial response turned on. The mail step should also be idempotent.

Question: How can a function handle events that arrive in the wrong order?
Answer: Each event carries a version or a time of the source together with the full state, and the update is made only if the version is newer than the stored one. If each step really depends on the one before, I use a queue with order per key, and accept that a failing message blocks its key.

Question: What happens when a function that reads from a stream fails at one record again and again?
Answer: The stream keeps its order, so the partition does not move on until the record works, expires or is given up. I limit the number of tries and the record age, let the platform split the batch to isolate the bad record, and send it to a failure destination.

## HTTP APIs with functions
A mobile app needs an API. A function has no address of its own by nature. In front of it stands an **API gateway**, or a simple function address of the platform. It takes the HTTP request, turns it into an event, calls the function synchronously and turns the result into an answer.

### What a gateway does for you

- **Routes**: `GET /orders/{id}` goes to one function, `POST /orders` to another.
- **Sign-in**: it checks a token before your code runs. Bad requests then cost you nothing.
- **Limits**: so many requests per second for each client.
- **Domain, certificate, CORS and logs.**

A plain function address is enough for a webhook or an internal call. For a public API with users, take the gateway.

### One function or many?

| Design | Good | Bad |
|---|---|---|
| One function per route | small rights, own limits | many parts, more cold starts for rare routes |
| One function for the whole API | simple, warm more often, runs locally as a normal app | all routes share rights, memory and limits |
| One function per topic, such as orders | a good middle | you must choose the border |

Start with one per topic. Split off a route when it needs other memory, other rights or another limit.

### A small router

```python
import json
import re

ORDERS = {"o1": {"id": "o1", "owner": "u1", "total": 20}}
ROUTES = []


def route(method, pattern):
    compiled = re.compile(re.sub(r"{(\w+)}", r"(?P<\1>[^/]+)", pattern) + "$")

    def register(function):
        ROUTES.append((method, compiled, function))
        return function

    return register


@route("GET", "/orders/{id}")
def get_order(user, id):
    order = ORDERS.get(id)
    if order is None or order["owner"] != user:
        return 404, {"error": "not found"}
    return 200, order


def handler(event, context):
    user = event["user"]
    for method, pattern, function in ROUTES:
        match = pattern.match(event["path"])
        if match and method == event["method"]:
            status, data = function(user, **match.groupdict())
            break
    else:
        status, data = 404, {"error": "no such route"}
    return {"statusCode": status, "body": json.dumps(data)}


for user, path in [("u1", "/orders/o1"), ("u2", "/orders/o1"), ("u1", "/x")]:
    event = {"method": "GET", "path": path, "user": user}
    print(handler(event, None)["statusCode"])
```

Output:
```text
200
404
404
```

`route` stores each function with its pattern. In real work, use a small framework that does this. The important line is another one: `order["owner"] != user`. The gateway checked **who** the user is. Whether this user may see **this order** only your code can know. If this check is missing, everybody can read all orders by trying IDs. This is one of the most common holes in APIs. The answer is 404 and not 403, so that nobody learns which IDs exist.

`event["user"]` stands for the ID from the **checked token**, which the gateway passes on in the event. Never take the user from the body or a query parameter.

### Checking input

Check each field: does it exist, is it the right type, is it in the allowed range, is the list not too long? Answer 400 with a clear reason. A limit on size matters more than usual, because a caller can otherwise make you pay for computing.

### Time

The user waits, and the chain has several time limits: client, gateway, function, database. Each inner one must be **shorter** than the outer one. For the REST APIs of Amazon's gateway, the default maximum is 29 seconds, whatever the function's limit. If the function takes longer, the client gets 504 and the function **goes on working**. The client repeats, and now the work is done twice.

For work that is longer than a few seconds, split:

1. `POST /reports` checks the input, stores a job, puts a message on a queue, and answers **202 Accepted** with an ID.
2. A second function takes the message, works, and stores the result.
3. `GET /reports/{id}` returns the state, and at the end a signed link to the file.

### Large files

Gateways and functions limit the size of a request, often to 6 or 10 MB. Do not send files through the function. It checks the user and returns a **signed URL**, and the browser uploads directly to the file store. The new file then starts the next function by an event.

### CORS

A browser asks for permission before a page from `shop.example.com` may call `api.example.com`. It sends an `OPTIONS` request first. Let the gateway answer it. The headers must also be on **error** answers. Otherwise the browser reports a CORS error and hides the real 500. When you see a CORS error that appears only sometimes, look into the function's log first.

### Live connections

A function cannot hold an open connection for hours. For live updates, the gateway can hold **WebSocket** connections. It calls your function for each message, and you store the connection IDs in a table. Some platforms can **stream** the answer, so that the first part reaches the user while the rest is made. This is useful for long texts from a model.

### Exercise

`POST /exports` creates a file with all orders of a customer. For large customers it takes 50 seconds, they see 504, click again, and then get three mails with the export. Repair the design.

### Solution

The gateway gives up after its limit while the function goes on, and each click starts a new export. New design: `POST /exports` creates a job with the state `waiting` and answers 202 with its ID. If an export for this customer is already waiting or running, it returns the **existing** ID, so repeated clicks do nothing. This check must be an atomic write, for example with the key `customer#running`. A function behind a queue creates the file, stores it, and sets the state to `done`. The page asks for the state every few seconds and shows a signed link. The mail is sent when the state changes to `done`, so exactly for one job.

### Key points

- The gateway checks who the user is, and your code checks what this user may see.
- Inner time limits are shorter than outer ones.
- Long work gets 202, a queue and a state.
- Large files go directly to the file store with a signed URL.

### Questions

Question: What does an API gateway do in front of functions?
Answer: It gives a stable address with routes, a domain and a certificate, checks tokens, limits requests per client, answers CORS requests and writes access logs. It turns each request into an event and calls the right function. So functions contain only the business work.

Question: One function per route or one for the whole API?
Answer: I begin with one function per business topic. Many tiny functions bring overhead and more cold starts, and one large function gets all rights and one common limit. I split a route off when it needs different memory, permissions or scaling.

Question: The gateway returns 504 after 29 seconds, but the data appears in the database a bit later. What happened?
Answer: The gateway stopped waiting, while the function continued to its end. The client believes that it failed and may repeat. I would answer early with 202, do the work behind a queue, and make it idempotent, or make the request fast enough.

Question: Users can read orders of others by changing the ID in the address, although every request needs a valid token. Why?
Answer: The token proves only who the user is. The function does not check whether the order belongs to this user. It must compare the owner with the user ID from the verified token, best as part of the database query, and answer 404 otherwise.
