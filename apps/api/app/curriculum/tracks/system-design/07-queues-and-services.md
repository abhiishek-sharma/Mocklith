---
title: Queues, events and services
level: intermediate
---

## Message queues and delivery guarantees
A customer places an order. The system must save it, send an email, make an invoice and update a report. If all of this happens inside the request, the customer waits for the slowest part, and one broken mail server stops all sales. Do only what the answer needs, and put the rest into a **queue**.

A **message queue** is a service that keeps messages until someone has processed them. The part that sends is the **producer**. The part that receives and works is the **consumer** or worker.

```text
request -> app -> save order -> answer the customer
             \
              -> queue -> worker 1, worker 2, worker 3 -> email, invoice
```

You gain three things. The user waits less. A peak makes the queue longer but does not break the workers. And if the mail server is down for ten minutes, the messages wait.

### The life of a message

1. The producer sends the message, and the queue stores it on disk, usually on several machines.
2. A worker receives it. The queue hides the message from others for some time, the **visibility timeout**.
3. The worker does the job and then confirms with an **acknowledgement**. The queue deletes the message.
4. If no confirmation comes in time, the queue gives the message to another worker.

### Three guarantees

| Guarantee | Meaning | Reason |
|---|---|---|
| At most once | may be lost, never repeated | confirm before the work |
| At least once | never lost, may be repeated | confirm after the work |
| Exactly once | the effect happens once | at least once plus a safe receiver |

Consider a worker that sends the email and crashes before it confirms. The queue cannot know whether the email went out. It must either forget the message or deliver it again. Nearly all systems choose at least once. So your worker must be ready for a repeat. "Exactly once" between a queue and any outside system is only possible in effect: the message may come twice, but the second time does nothing.

```python
from collections import deque

queue = deque([("m1", "invoice 7"), ("m2", "invoice 8")])
done, printed = set(), []


def work(message, crash_before_confirm=False):
    message_id, job = message
    if message_id not in done:
        printed.append(job)
        done.add(message_id)
    return not crash_before_confirm


crashes = {"m1"}
while queue:
    message = queue.popleft()
    crash = message[0] in crashes
    crashes.discard(message[0])
    if not work(message, crash):
        queue.append(message)
        print("again:", message[0])
print(printed)
```

Output:
```text
again: m1
['invoice 7', 'invoice 8']
```

In a real worker, "the job" and "remember the id" must be saved in one transaction. Otherwise a crash between them brings the problem back.

### Order

With one worker, messages are handled in order. With several, message 2 can finish before message 1. Often this does not matter. When it does, for example for changes of one account, use a queue that keeps order within a **group key**, such as the account id. Different accounts still run in parallel.

### When work fails

A worker gets an error. Try again, but not at once and not forever. Wait longer after each attempt. After, for example, five attempts, move the message to a **dead letter queue**. This is a separate place for messages that cannot be processed. An alarm tells a person, who fixes the cause and sends them again. Without it, one broken message can come back forever and block others. Such a message is called a **poison message**.

### When the queue grows

A queue smooths peaks. It does not create capacity. If 1,000 messages arrive per second and workers finish 800, the queue grows by 200 each second, and after an hour it holds 720,000. Watch the **age of the oldest message**. It says how late your users' work really is, which the number of messages does not. React by adding workers, by dropping or delaying unimportant work, or by slowing down producers.

> More workers help only if the workers are the limit. If they all wait for the same database, more of them make it worse.

### When not to use a queue

If the user must know the result before going on, such as "is this seat mine?", do it in the request. A queue also makes errors harder to see: the request says "accepted", and the failure happens an hour later. Offer a status that the user can check.

### Exercise

A service creates thumbnails. 300 uploads per second arrive at noon for 20 minutes, and 60 per second during the rest of the day. One worker makes 10 per second. How many workers do you need so that nobody waits longer than 5 minutes at noon?

### Solution

The peak brings 300 * 1,200 = 360,000 images. With 30 workers there is no waiting. With fewer, a queue builds up. The last image of the peak waits for `queue length / speed`. With w workers, speed is 10w, and the queue at the end is 1,200 * (300 - 10w). The wait is 120 * (300 - 10w) / w seconds. For 300 seconds: 36,000 - 1,200w = 300w, so w = 24. So 24 workers are enough at noon, and 6 or 7 do the rest of the day.

### Key points

- Put work into a queue when the user does not need its result at once.
- At least once is the normal guarantee, so workers must be safe to repeat.
- Confirm after the work is done, not before.
- Failed messages go to a dead letter queue after some attempts.
- The age of the oldest message is the best number to watch.

### Questions

Question: Why is exactly-once delivery so hard?
Answer: After a worker does its job and crashes before confirming, the queue cannot tell whether the job was done. It must either risk losing it or repeat it. So systems deliver at least once and make the effect happen once, by remembering message ids together with the result.

Question: What is a dead letter queue for?
Answer: It takes messages that failed several times, so that they do not block others or repeat forever. A person or a tool can study them, fix the cause and send them back. An alarm on its size shows new kinds of errors quickly.

Question: How do you keep the order of messages when you have many workers?
Answer: Order all messages only where it is needed. Give messages that belong together the same group key, such as the account id, and let the queue hand each group to one worker at a time. Other groups run in parallel.

Question: Which parts of placing an order would you do inside the request?
Answer: Check the input, reserve the stock and save the order, because the customer must know whether it worked. Emails, invoices, reports and search updates go through a queue, since a short delay does no harm there.

## Event streams and the log
A queue deletes a message when it is done. That is right for a job. But think of "order 7 was paid". Shipping wants to know it, and so do accounting, the recommendation team and a new team that starts next year. They need a record that many can read, each at its own speed. This is an **event stream**, built on a **log**.

### The log

A log is a list where you can only add at the end. Each entry has a number, its **offset**. Readers do not remove anything. Each reader keeps its own position.

```text
offset:     0      1      2      3      4
log:      paid7  paid8  ship7  paid9  ship8
                          ^             ^
               accounting: next 2     shipping: next 4
```

Entries stay for a set time, such as seven days, or until the log has a certain size. A new reader can start at 0. After a bug, you fix the code, set the position back, and process the old events again. This is called **replay**.

| Point | Queue | Log |
|---|---|---|
| After processing | message is deleted | entry stays |
| Several readers | compete for messages | each group sees everything |
| Order | often not guaranteed | fixed within a partition |
| Read again | no | yes, change the position |
| Scaling | add workers freely | limited by partitions |
| Good for | single jobs | facts that others react to |

### Partitions and groups

One log on one machine would be a limit, so a topic is divided into **partitions**. The producer gives a key, and equal keys go to the same partition. Order is guaranteed inside a partition only. So choose the key by asking which events must stay in order. For orders, use the order id. Then "paid" always comes before "shipped" for each order.

Readers form a **consumer group**. Within a group, each partition is read by exactly one member. With 12 partitions, up to 12 members work in parallel, and a thirteenth would have nothing to do. When a member dies, its partitions go to the others. Another group reads the same partitions independently.

```python
import zlib

partitions = [[], [], []]


def publish(key, event):
    number = zlib.crc32(key.encode()) % len(partitions)
    partitions[number].append((key, event))


for key, event in [("order-1", "created"), ("order-2", "created"),
                   ("order-1", "paid"), ("order-3", "created"),
                   ("order-1", "shipped"), ("order-2", "cancelled")]:
    publish(key, event)

positions = [0, 0, 0]
state = {}
for number, partition in enumerate(partitions):
    for key, event in partition[positions[number]:]:
        state[key] = event
        positions[number] += 1
print(dict(sorted(state.items())))
print("read:", sum(positions))
```

Output:
```text
{'order-1': 'shipped', 'order-2': 'cancelled', 'order-3': 'created'}
read: 6
```

### Positions and repeats

A reader processes some events and then saves its position. If it crashes between the two, it starts from the older position and sees some events twice. If it saves first and then crashes, it skips some. So here too you choose at least once and make processing safe to repeat. A good way is to save the result and the position in the same database transaction.

**Lag** is the distance between the newest entry and the position of a group. Watch it. If a group is behind for longer than the entries are kept, it loses data.

### Keeping only the newest value

For some topics, only the newest value per key matters, such as the current address of each customer. With **log compaction**, the system removes older entries of a key and keeps the last one. A new reader can then build a complete table from the log.

### Event design

An event is a fact in the past: `OrderPaid`, not `SendInvoice`. The producer does not know who listens. Give each event an id, a time, a type, a version of its format, and the data that readers need. If it holds only an id, each reader must call back and ask for details, and you get a wave of calls. If it holds too much, readers depend on your inner structure. Changes follow the same rule as with APIs: add optional fields, never change the meaning of old ones. Many teams check formats with a **schema registry**, a service that refuses a change that would break readers.

> Some teams store all events forever as the source of truth and calculate the current state from them. This is **event sourcing**. It gives a perfect history, and it costs a lot of work: old formats live on, and every question needs its own view. Use it where history is the product, such as accounting, and not as a general habit.

### Exercise

A topic with 6 partitions uses the city as the key. One city produces half of all events, and its reader is always behind. More readers do not help. Why, and what do you change?

### Solution

All events of one city go to one partition, and only one member of a group reads it. New readers cannot share this partition. If order matters only per customer, use the customer id as the key. The events of the large city then spread over all partitions. The change affects only new events, so first let the old ones be processed, or accept a mix during the switch.

### Key points

- A log keeps entries, and each reader has its own position, so many teams can read and replay.
- Order holds only within a partition, so the key decides what stays in order.
- The number of partitions limits the readers that work in parallel in one group.
- Save the position after the work, and make the work safe to repeat.
- Events are facts in the past with a stable, growing format.

### Questions

Question: When do you choose a log over a queue?
Answer: When several independent readers need the same facts, when order per key matters, or when you want to process old data again. For single jobs such as "make this thumbnail", where each message is done once and forgotten, a queue is simpler.

Question: Why can you not add more readers than partitions?
Answer: Within one group, each partition is given to exactly one reader, which keeps its order. With more readers than partitions, some get none. If you need more parallel work, use more partitions or work in parallel inside a reader.

Question: A consumer had a bug for two days and wrote wrong totals. How does a log help?
Answer: The events are still there. Fix the bug, clear or version the wrong totals, set the position back to the time before the bug, and process the events again. This works if the events are kept long enough and processing has no outside effect such as sending emails twice.

Question: What is consumer lag, and why is it important?
Answer: It is the number of entries, or the time, between the end of the log and the position of a reader. Growing lag means that processing is too slow. If it becomes longer than the time entries are kept, events are lost for that reader.

## Idempotency and safe retries
Networks fail at the worst moment. A client sends "pay 20" and gets no answer. There are three possible stories: the request never arrived, the server failed in the middle, or the payment worked and only the answer was lost. The client cannot tell them apart. If it tries again, the customer may pay twice. If it does not, perhaps nothing was paid.

The way out is to make the second attempt harmless. An operation is **idempotent** if running it several times has the same effect as running it once.

### Some operations already are

| Operation | Safe to repeat? | Why |
|---|---|---|
| Set the address to X | yes | same result |
| Delete order 7 | yes | it is gone after the first |
| Add 20 to the balance | no | adds each time |
| Create an order | no | makes a second one |
| Send an email | no | a second one arrives |

Often you can turn one kind into the other. "Set status to paid where status is open" can run twice. "Add 20" becomes "insert the entry with id 991 for 20", and the unique id refuses the second insert.

### Idempotency keys

For the rest, the client creates a random unique id for the action, an **idempotency key**, and sends the same id with every attempt. The server works like this:

1. Insert the key into a table with a unique rule. If the insert works, this is the first attempt.
2. Do the work, and save the answer next to the key.
3. If the key was already there with an answer, return that saved answer.
4. If the key was there without an answer, another attempt is running now. Answer 409, or wait.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
    CREATE TABLE accounts (name TEXT PRIMARY KEY, balance INTEGER);
    CREATE TABLE requests (key TEXT PRIMARY KEY, amount INTEGER, answer TEXT);
    INSERT INTO accounts VALUES ('mina', 100);
""")


def pay(key, amount):
    try:
        with db:
            db.execute("INSERT INTO requests VALUES (?, ?, NULL)", (key, amount))
            left = db.execute(
                "UPDATE accounts SET balance = balance - ? WHERE name = 'mina' "
                "RETURNING balance", (amount,)).fetchone()[0]
            answer = f"paid {amount}, left {left}"
            db.execute("UPDATE requests SET answer = ? WHERE key = ?",
                       (answer, key))
            return answer
    except sqlite3.IntegrityError:
        old_amount, answer = db.execute(
            "SELECT amount, answer FROM requests WHERE key = ?", (key,)).fetchone()
        return answer if old_amount == amount else "error: key used before"


print(pay("k-1", 20))
print(pay("k-1", 20))
print(pay("k-1", 50))
print(pay("k-2", 20))
```

Output:
```text
paid 20, left 80
paid 20, left 80
error: key used before
paid 20, left 60
```

`with db:` makes one transaction: the key and the money change together or not at all. `RETURNING` gives back the new balance. If the server crashes in the middle, both are undone, and the next attempt starts clean. The third call shows a useful check: the same key with other content is a mistake of the client and must not return an old answer silently.

### Who makes the key, and when

The client makes it, once per **intention** of the user, not once per request. Create it when the payment form opens, and keep it when the user presses the button twice. If the client made a new key for each attempt, the key would be useless. The server cannot make it, because it cannot know if two equal requests are one retry or two real orders.

Keep keys for a limited time, such as 24 hours or some days, longer than any client will retry.

### When an outside service is involved

You call a payment provider inside your work. A database transaction cannot undo that call. So pass a key to the provider too, made from your own, and save the state in steps: `started`, then `charged`, then `done`. After a crash, a job finds rows that are stuck in `started`, asks the provider about this key, and continues. If a provider offers no key and no way to ask, a repeat is a risk that you cannot remove. Then people must check.

### Retries in the right way

- Retry only errors that can pass: timeouts, 503, 429. A 400 will fail each time.
- Wait longer after each attempt, and add a random part, so that clients do not all return together.
- Stop after a few attempts.
- Retry at one level only. If three layers each try three times, one click becomes 27 calls.

> Retry without idempotency is a bug that appears only on bad days. Design them together.

### Exercise

Every night a job credits 5 points to each customer who was active that day. Yesterday it crashed halfway and was started again, and some customers got 10. Change the design so that it can be restarted at any time.

### Solution

Do not add to a number. Insert a row per customer and day into `point_entries (customer_id, day, points)` with a unique rule on `(customer_id, day)`, and ignore rows that exist already. The total is the sum of the entries, or a stored total that is updated in the same transaction as each new entry. A second run then inserts only what is missing. As an extra gain, you have a history that explains each total.

### Key points

- After a timeout, the client cannot know whether the work was done.
- An idempotency key is made by the client once per intention and sent with every attempt.
- Save the key and the effect in one transaction, with a unique rule.
- Pass keys on to outside services and record each step, so that a crash can be repaired.
- Retry only errors that may pass, with growing random pauses, at one level.

### Questions

Question: Who should create the idempotency key, and why?
Answer: The client, once for each action the user intends, and it must send the same key again on every retry. The server cannot know whether two equal requests are a retry or two real payments.

Question: Two attempts with the same key arrive at the same moment on two servers. What prevents a double payment?
Answer: A unique rule on the key in the shared database. Both try to insert it, and only one succeeds. The other sees that the key exists and returns the saved answer, or a conflict while the first is still running.

Question: How do you make "increase the balance by 20" safe to repeat?
Answer: Store it as an entry with a unique id, such as the id of the payment, and insert the entry and change the balance in one transaction. A repeat fails on the unique id, so the balance changes only once.

Question: Why can retries turn a small problem into an outage?
Answer: When a service is slow, every client sends its request again, so the load rises exactly when the service is weak. If several layers retry, the number multiplies. Growing pauses, a limit on attempts, and retry at only one level prevent it.

## From a monolith to services
A **monolith** is one program that contains all functions and is released as a whole. **Microservices** divide the system into small programs, each with its own job, its own data and its own releases, that talk over the network. Many people treat the second as the modern way. In truth both are tools, and the choice depends mainly on the number of people.

### What each gives you

| Point | Monolith | Microservices |
|---|---|---|
| Call between parts | a function call, never lost | a network call that can fail |
| Transactions | one database transaction | steps with compensation |
| Release | everything together | each part alone |
| Finding an error | one log, one debugger | traces over many programs |
| Scaling | copies of the whole | only the busy part |
| Teams | get in each other's way as they grow | work alone within clear borders |

With 8 developers, a monolith is faster in every way. With 200, waiting for a common release can cost more than the network. Then services pay off. Good reasons to separate one part are a very different load, a different need for safety (payments), or a team that must release on its own.

A **modular monolith** is a good middle: one program, but with clear modules that call each other only through defined interfaces and do not touch the tables of others. If you need a separate service later, the border already exists.

### Where to cut

Cut along business abilities, such as orders, stock, payments and shipping, not along technical layers. If each new feature needs changes in four services, the cuts are wrong. A useful idea from domain design is the **bounded context**, an area in which words have one meaning. "Product" means price and pictures for the shop, but weight and size for the warehouse. These are two contexts, and they may keep separate models.

Rules that keep services independent:

- Each service owns its data. Others ask through its API or listen to its events. They never read its tables.
- Interfaces change only by adding.
- A service should do something useful even when its neighbors are down.

If services share a database or must be released together, you have a **distributed monolith**: all the costs and none of the gains.

### How services find each other

Servers come and go, so an address in a config file is soon wrong. **Service discovery** keeps a list of living instances. Each instance registers itself, or the platform does, and must renew its entry every few seconds. If it stops, the entry ends.

- **Client-side**: the caller asks the registry, gets a list and chooses an instance. No extra hop, but every language needs this code.
- **Server-side**: the caller uses one fixed name, and a load balancer or the platform's network sends the call to a living instance. This is simple for the caller, and it is what container platforms offer.

```python
class Registry:
    def __init__(self, lifetime):
        self.lifetime = lifetime
        self.seen = {}

    def heartbeat(self, service, address, now):
        self.seen[(service, address)] = now

    def lookup(self, service, now):
        return sorted(address for (name, address), last in self.seen.items()
                      if name == service and now - last <= self.lifetime)


registry = Registry(lifetime=10)
registry.heartbeat("stock", "10.0.0.5", now=0)
registry.heartbeat("stock", "10.0.0.6", now=0)
registry.heartbeat("stock", "10.0.0.6", now=8)
print(registry.lookup("stock", now=9))
print(registry.lookup("stock", now=12))
```

Output:
```text
['10.0.0.5', '10.0.0.6']
['10.0.0.6']
```

Clients should keep the last list. If the registry itself is down, an old list is better than none.

Some teams move retries, timeouts, encryption and measurements out of the code and into a small proxy next to each service. All proxies together are a **service mesh**. It gives equal behavior for all languages, and adds parts to operate and a little latency.

### Talking: ask or tell

A direct call is easy to follow, but it ties the two together in time. If A calls B, B calls C, and each is available 99.9% of the time, the chain has only about 99.7%. Use calls when you need an answer now. Use events when others should only know. After an order, the order service publishes "OrderPlaced". Stock, mail and analytics react, and the order service does not know them.

### Moving step by step

Never rewrite everything at once. Put a proxy in front of the monolith, take out one part, and send only its paths to the new service. Keep the old code until the new part is proven, then remove it and go on. This is often called the **strangler** pattern.

> In an interview, start with a few services with a clear reason for each border. Ten boxes for a small task look like habit, not design.

### Exercise

A shop with 12 developers has a monolith. Image processing uses 80% of the processor time and makes the checkout slow. The team wants to divide everything into 15 services. What do you suggest?

### Solution

Take out only image processing. It has a clear border (an image goes in, sizes come out), needs no transaction with the shop, and has a different load. Put a queue between the two. The checkout gets fast again, and the image workers can be scaled alone. For the rest, 12 people do well with clear modules inside the monolith. Fifteen services would cost each developer more than one service to run, with network errors and no gain.

### Key points

- Services solve problems of many teams and different loads. They cost network failures and harder data rules.
- Cut by business ability, and let each service own its data.
- Shared tables or common releases make a distributed monolith.
- Discovery finds living instances through heartbeats and a registry or the platform.
- Move one part at a time behind a proxy.

### Questions

Question: When would you advise against microservices?
Answer: When the team is small, the borders of the domain are still unclear, or there is no practice in automated releases and monitoring. A modular monolith gives clear structure without network failures, and parts can be separated later for a concrete reason.

Question: What is a distributed monolith?
Answer: Services that cannot work or be released without each other, for example because they share a database or every feature changes several of them. You pay for the network and get no independence. The fix is to change the borders and give each service its own data.

Question: What is the difference between client-side and server-side discovery?
Answer: In client-side discovery, the caller gets the list of instances from a registry and chooses one itself. In server-side discovery, it calls a fixed name, and a balancer or the platform chooses. The first saves a hop, the second keeps callers simple.

Question: Service A calls B, B calls C, and C is slow. What happens to A?
Answer: Requests in B wait for C and hold threads, then requests in A wait for B, so slowness moves up the chain and can stop A completely. Timeouts, circuit breakers and limits per dependency stop it, and events instead of calls avoid it where no answer is needed.

## Transactions across services: two-phase commit, sagas and the outbox
A travel booking needs a flight, a hotel and a payment. They live in three services with three databases. In one database, a transaction would do all or nothing. Here, the hotel may fail after the flight is already booked. How do you keep them together?

### Two-phase commit

**Two-phase commit** (2PC) has a coordinator that asks all participants.

1. **Prepare**: "Can you do this?" Each participant does the work, locks its rows, writes everything to disk, and answers yes or no. After a yes it must be able to finish, whatever happens.
2. **Commit**: if all said yes, the coordinator writes down its decision and tells all to commit. If anyone said no, all undo.

The weak point is a coordinator that dies between the phases. Participants that said yes may not decide alone, so they keep their locks and wait. Other work on these rows stops. It is also slow, because every step waits for the slowest. So 2PC is used inside some databases, where the coordinator itself is replicated, and rarely between services of different teams.

### Sagas

A **saga** is a chain of local transactions. Each step commits at once in its own service. If a later step fails, earlier ones are undone by a **compensation**, a new action that has the opposite effect.

| Step | Action | Compensation |
|---|---|---|
| 1 | reserve flight | release flight |
| 2 | reserve hotel | release hotel |
| 3 | charge card | refund card |
| 4 | confirm all | none, this is the end |

```python
def run_saga(steps):
    finished = []
    for name, action, undo in steps:
        try:
            action()
            print("done:", name)
            finished.append((name, undo))
        except RuntimeError as error:
            print("failed:", name, "-", error)
            for old_name, old_undo in reversed(finished):
                old_undo()
                print("undone:", old_name)
            return "cancelled"
    return "booked"


def no_room():
    raise RuntimeError("no room")


seats = {"free": 3}
steps = [
    ("flight", lambda: seats.update(free=2), lambda: seats.update(free=3)),
    ("hotel", no_room, lambda: None),
]
print(run_saga(steps), seats)
```

Output:
```text
done: flight
failed: hotel - no room
undone: flight
cancelled {'free': 3}
```

A saga has no isolation. Others can see the state in the middle, such as a reserved flight for a trip that will be cancelled. So give these states names: `pending`, `confirmed`, `cancelled`. Do steps that are easy to undo first, and those that are hard to undo last. You can refund money, but you cannot take back an email.

Compensations must not fail for good. If one gets an error, it is repeated until it works, so it must be idempotent. If it cannot work, a person must be told.

There are two ways to control the steps:

- **Orchestration**: one service holds the plan, stores the state after each step and tells the others what to do. You can see in one place where a booking stands. This is good for three or more steps.
- **Choreography**: each service listens to events and reacts. There is no center, but the whole process is written down nowhere, and it becomes hard to follow.

The real orchestrator must save its state in a database after each step. After a crash it reads the state and continues.

### The dual write problem

A smaller problem hides in every step. A service saves an order and then sends an event. If it crashes in between, the order exists, but nobody hears about it. If you send first, the event may tell about an order that was never saved. Writing to two systems without a common transaction is called a **dual write**, and it always has this gap.

The **transactional outbox** closes it. In the same database transaction as the order, write the event into a table `outbox`. A separate process reads this table and sends the events. If it crashes after sending and before marking, it sends again. So the event goes out at least once, and receivers must handle repeats.

```sql
CREATE TABLE orders (id INTEGER PRIMARY KEY, state TEXT);
CREATE TABLE outbox (id INTEGER PRIMARY KEY, event TEXT, sent INTEGER DEFAULT 0);

BEGIN;
INSERT INTO orders VALUES (7, 'pending');
INSERT INTO outbox (event) VALUES ('OrderPlaced:7');
COMMIT;

SELECT id, event FROM outbox WHERE sent = 0 ORDER BY id;
UPDATE outbox SET sent = 1 WHERE id = 1;
SELECT count(*) AS waiting FROM outbox WHERE sent = 0;
```

Output:
```text
id | event
1 | OrderPlaced:7
waiting
0
```

Instead of a process that asks the table again and again, you can read the change log of the database (**change data capture**). On the receiving side, an **inbox** table with the event ids refuses repeats.

> Before you build a saga, ask whether the steps really belong to different services. If two pieces of data must always change together, perhaps they belong into one service with one transaction.

### Exercise

An order service, a stock service and a payment service work together. Payment is refused after the stock was reserved. Describe the messages in an orchestrated saga, and what happens if the orchestrator crashes right after the refusal.

### Solution

The orchestrator saves the order as `pending`, tells stock to reserve, and saves "reserved". It tells payment to charge, and gets "refused". It saves "cancelling", tells stock to release, and after the confirmation sets the order to `cancelled` and informs the customer. If it crashes after the refusal, it finds the order in "reserved, payment asked" after the restart. It asks payment again with the same idempotency key, gets the same refusal, and goes on. The stock reservation also has a time limit, so it ends even if everything else fails.

### Key points

- Two-phase commit gives all or nothing, but blocks when the coordinator fails.
- A saga is a chain of local commits with compensations, and others can see the states in between.
- Put steps that are hard to undo at the end.
- Orchestration keeps the plan in one place. Choreography has no center and is harder to follow.
- The outbox saves the event with the data in one transaction, so it cannot be lost.

### Questions

Question: Why is two-phase commit rarely used between microservices?
Answer: All participants hold locks until the coordinator decides, so one slow or dead part blocks everyone. All of them must support the protocol, and the services are no longer independent. Sagas accept states in between and avoid the common lock.

Question: What is a compensating action, and what must be true about it?
Answer: It is a new transaction that reverses the effect of an earlier step, such as a refund for a charge. It must be safe to repeat, and it is retried until it works, because the saga cannot end while it is open.

Question: A service saves data and then publishes an event. What can go wrong, and how do you fix it?
Answer: It can crash between the two, so the data exists but the event is never sent. Write the event into an outbox table in the same transaction and send it from there. It may be sent twice, so receivers must ignore repeats.

Question: Orchestration or choreography: how do you choose?
Answer: For two simple reactions, events without a center are fine. As soon as there are several steps, timeouts and compensations, I prefer an orchestrator that stores the state, because one can see and repair a single process in one place.
