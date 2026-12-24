---
title: Data pipelines, regions and long-term operation
level: advanced
---

## Batch and stream processing
The product database answers "what is in this order?" It is bad at "how did sales per country change over three years?" Such a question reads billions of rows and would slow down the shop. So data moves into other systems, where it is processed in large amounts.

### Two worlds of data

| Point | Transactional (OLTP) | Analytical (OLAP) |
|---|---|---|
| Question | one order, one user | sums over millions of rows |
| Layout on disk | rows together | columns together |
| Writes | many small ones | large loads |
| Users | customers | analysts, reports |

In a **column store**, all values of one column lie together. A sum over `price` reads only this column and skips the other 40. Equal values next to each other also compress very well. A **data warehouse** is such a store for the whole company. A **data lake** is a large object storage with raw files, for data that you may need later in another form.

### Batch processing

A **batch job** takes a fixed amount of data, such as all events of yesterday, and calculates a result. The classic model is **MapReduce**.

1. **Map**: many machines each read one part of the input and output pairs of key and value.
2. **Shuffle**: all pairs with the same key are sent to the same machine. This is the expensive part, because it uses the network.
3. **Reduce**: each machine combines the values of its keys.

```python
from collections import defaultdict

parts = [
    ["NO 20", "PE 5", "NO 7"],
    ["PE 10", "IN 30"],
]


def map_part(lines):
    totals = defaultdict(int)
    for line in lines:
        country, amount = line.split()
        totals[country] += int(amount)
    return totals.items()


groups = defaultdict(list)
for part in parts:
    for country, amount in map_part(part):
        groups[country].append(amount)
print(dict(groups))
print({country: sum(amounts) for country, amounts in sorted(groups.items())})
```

Output:
```text
{'NO': [27], 'PE': [5, 10], 'IN': [30]}
{'IN': 30, 'NO': 27, 'PE': 15}
```

The map step already adds up within its part. This **combiner** idea sends far less over the network. Newer engines keep data in memory between steps and plan the whole chain, but the shuffle is still the main cost. If one key has most of the data, one machine works for hours while others wait. This is **skew**. Divide such a key into several and combine at the end.

If a machine dies, its part is simply calculated again, because the input does not change. For the same reason, a job should replace its output for a day as a whole. Then you can run it again at any time.

### Stream processing

A fraud check cannot wait until tomorrow. A **stream processor** handles each event as it arrives and keeps state, such as the number of payments per card in the last ten minutes.

The hard part is time. **Event time** is when something happened. **Processing time** is when you see it. A phone without network sends its events an hour later. If you count by processing time, the numbers are wrong and change when you run again. So count by event time in **windows**:

- **Tumbling**: fixed and without overlap, 10:00 to 10:05, then 10:05 to 10:10.
- **Sliding**: overlapping, such as the last five minutes, moved each minute.
- **Session**: ends when nothing has come for a time.

When is a window finished? A **watermark** is the system's estimate: "I think that all events up to 10:04 have arrived." When it passes the end of a window, the result goes out. Later events are dropped, collected aside, or cause a corrected result.

```python
events = [(61, "a"), (118, "b"), (65, "c"), (130, "d"), (100, "late"),
          (190, "e"), (70, "too late")]
SIZE, ALLOWED = 60, 20
windows, closed, watermark, dropped = {}, {}, 0, []

for time, name in events:
    start = time // SIZE * SIZE
    if start + SIZE <= watermark:
        dropped.append(name)
        continue
    windows.setdefault(start, []).append(name)
    watermark = max(watermark, time - ALLOWED)
    for ready in [w for w in windows if w + SIZE <= watermark]:
        closed[ready] = windows.pop(ready)
print("closed:", closed)
print("open:", windows, "dropped:", dropped)
```

Output:
```text
closed: {60: ['a', 'b', 'c', 'late']}
open: {120: ['d'], 180: ['e']} dropped: ['too late']
```

A larger allowed delay gives more complete results that come later. That trade cannot be avoided.

A stream job must survive a restart. It saves its state together with its reading position from time to time, a **checkpoint**. After a crash, it loads both and continues, so each event changes the state exactly once. Results that go outside must still be safe to repeat.

### Combining both

One old plan, the **lambda architecture**, runs a stream for fast results and a batch job for exact ones. The logic then exists twice. The **kappa** plan uses only the stream and replays the log to calculate anew. Many teams choose a simple mix: a stream for live numbers, and a nightly job that is the official truth for money.

> Ask how fresh the result must be. "Every morning" is a batch job with a tenth of the work of a stream.

### Exercise

A shop wants (a) the invoice totals for each seller at the end of the month, and (b) a warning within a minute when one card is used in more than five cities in an hour. Choose a kind of processing for each and give the reason.

### Solution

- (a) Batch. The input is complete, the result must be exact, and a job that replaces its output can be repeated and checked.
- (b) Stream. State per card, a sliding window of one hour by event time, and the card number (or better its token) as the partition key. A few events that come late are acceptable, because a warning is only a sign.

### Key points

- Analytical questions belong in a column store, away from the product database.
- In batch jobs, the shuffle and skewed keys cost most.
- Streams should count by event time, with windows and watermarks.
- A checkpoint saves the state and the reading position together.
- Prefer batch when the result may wait.

### Questions

Question: Why are column stores fast for analysis?
Answer: A query usually needs a few columns of very many rows. A column store reads only these columns, and equal kinds of values next to each other compress well. It is slow for reading or changing one whole row, so it does not replace the product database.

Question: What is the difference between event time and processing time?
Answer: Event time is when it happened at the source, and processing time is when the system handles it. Networks and offline devices make them differ. Results based on event time stay correct when data is late or replayed.

Question: What is a watermark?
Answer: It is a moving mark that says up to which event time the system believes to have seen all data. It decides when a window can close. If it is too optimistic, late events are lost, and if it is too careful, results come late.

Question: A batch job takes five hours because one of its 200 tasks is slow. What is the likely reason?
Answer: Skew: one key, such as one huge customer, has much more data than the others, and all of it goes to one machine. Split this key into several parts with an extra number, combine in a second step, or handle it on its own.

## Several regions and recovery from disaster
All your servers are in one city. A user on the other side of the world waits 200 milliseconds for each round trip. And one flood can stop everything. So you think of a second **region**. This is one of the most expensive decisions in a design, so begin with the reason.

There are three reasons: **latency** for distant users, **survival** when a region is lost, and **law**, when data must stay in a country. Each leads to another design.

### First, the cheap steps

A region usually consists of several availability zones a few kilometers apart, with a round trip of about a millisecond. Synchronous copies between zones are fine. This already covers the loss of a building. For distant readers, a CDN and read replicas in other regions help a lot. Many products need nothing more.

### Two numbers for disasters

- **RPO** (recovery point objective): how much data may be lost, in time. An RPO of 5 minutes means that the last 5 minutes may be gone.
- **RTO** (recovery time objective): how long may it take until the service works again?

| Plan | RPO | RTO | Cost |
|---|---|---|---|
| Backup in another region | hours | hours to days | low |
| Small standby, data is copied | seconds to minutes | tens of minutes | medium |
| Full standby, ready to go | seconds | minutes | high |
| Active in several regions | near zero | near zero | very high |

The business must choose, because each line costs more. An RPO of exactly zero needs a synchronous copy in another region. Then every write waits for the distance, for example 30 to 150 milliseconds.

### Who may write where

1. **One region writes.** Others have read replicas. Writes from far away are slow, and reads may be old. Simple and very common.
2. **Each user has a home region.** European users are written in Europe, Asian users in Asia. All writes are near, there are no conflicts, and legal rules are easy to meet. Actions between two users of different regions need messages between regions. When a region is lost, its users must move, with the newest data of the copy.
3. **Every region writes everything.** Fast everywhere, with conflicts that must be merged. Only for data that allows it.
4. **A database with consensus over regions.** Strong rules, and each write waits for a majority of regions. Good for small, important data such as accounts and settings.

```python
HOME = {"ana": "eu", "ken": "asia", "leo": "us"}
DELAY = {("eu", "eu"): 5, ("asia", "eu"): 160, ("us", "eu"): 90,
         ("asia", "asia"): 5, ("us", "us"): 5}


def write_delay(user_region, plan, user):
    target = "eu" if plan == "one writer" else HOME[user]
    return DELAY[(user_region, target)]


for plan in ("one writer", "home region"):
    print(plan, {user: write_delay(region, plan, user)
                 for user, region in HOME.items()})
```

Output:
```text
one writer {'ana': 5, 'ken': 160, 'leo': 90}
home region {'ana': 5, 'ken': 5, 'leo': 5}
```

### Sending users to a region

DNS can answer with the address of the nearest region. Some networks announce one address from many places, and the routing brings each user to a near one. This is **anycast**. If a region fails, health checks must take it out. The others must have enough free capacity for its users. A switch that brings double load to a region without reserve causes a second outage.

### Failover is a decision

A switch between regions is often started by a person, although automation does the steps. The reason is the danger of a false alarm: with asynchronous copies, a switch loses the last writes, and going back is hard work. Write the steps down, and practice them at least a few times a year. Also test that each region can start alone. Hidden dependencies, such as a login service that exists in only one region, show up only then.

Also remember backups. All live copies will copy a mistake. Keep backups in another account with separate rights, so that a stolen password cannot delete both, and restore one regularly to prove that it works.

> Ask in the interview: "Is the loss of a whole region part of the requirements?" If the answer is no, use three zones in one region, and say why you stop there.

### Exercise

A company offers payroll in Europe and India. Laws require that the data of each country's employees stay there. An outage of 4 hours is acceptable, a loss of more than 5 minutes of data is not. Suggest a design.

### Solution

Two regions, each with its own complete system and its own database for its customers. A small global directory holds only which company belongs to which region, and the login page uses it. Inside each region, the database runs over three zones with a synchronous copy. For the loss of a region, copy data asynchronously to a second location that the same law allows, with an alarm when the lag exceeds one minute. An RTO of 4 hours allows a small standby that is made larger when needed. The code is the same everywhere, and releases go to one region first.

### Key points

- Name the reason for a second region: latency, survival or law.
- Several zones in one region cover most failures at low cost.
- RPO is lost data, and RTO is lost time.
- A home region per user gives near writes without conflicts.
- A failover needs free capacity and regular practice.

### Questions

Question: What are RPO and RTO?
Answer: RPO is the amount of data, measured in time, that may be lost in a disaster. RTO is the time until the service runs again. RPO decides how data is copied, and RTO decides how much of a standby is already running.

Question: Why is active-active over regions hard?
Answer: Two regions can change the same data at the same time, so you need conflict rules or a slow agreement across long distances. Each region also needs capacity for the users of the others. Giving each user one home region removes most conflicts.

Question: Can you have zero data loss and fast writes when a second region is far away?
Answer: Not both for the same data. Zero loss means that a write is confirmed only after the distant copy has it, so each write waits for the round trip. You can limit this to important data and copy the rest asynchronously.

Question: You have three copies of the database in different zones. Why do you still need backups?
Answer: A wrong delete, a bug or an attacker changes all copies within moments. A backup is an older state that later changes cannot touch. Keep it separate, with other access rights, and test the restore.

## Operating a design: releases, schema changes and cost
A design is drawn once and operated for years. Three questions come up in every good review: how do you change it without an outage, how do you change the data, and what does it cost?

### Releasing without fear

Most outages follow a change. So make changes small, and let only a few users meet a bad one.

| Way | How | Remark |
|---|---|---|
| Rolling | replace servers in small groups | both versions run together |
| Blue-green | full second set, switch all traffic | fast way back, double capacity |
| Canary | 1%, then 10%, then all | compare errors of both groups |
| Feature flag | code is there, a setting turns it on | separate release from launch |

During a rolling release, old and new code run at the same time. So the new version must read what the old one writes, and the reverse. This is true for APIs, messages in queues and tables.

A **feature flag** lets you turn a new function on for some users and off within seconds. Remove old flags, because each doubles the number of possible states.

### Changing a table while it is in use

You want to rename the column `name` to `full_name`. If you do it in one step, the old servers fail at once. The safe way is **expand and contract**, also called parallel change:

1. **Expand**: add the new column, empty and optional.
2. Release code that writes both columns and still reads the old one.
3. Copy old rows in small groups, with pauses. This is a **backfill**.
4. Release code that reads the new column.
5. Release code that no longer writes the old one.
6. **Contract**: remove the old column.

```sql
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT);
INSERT INTO users VALUES (1, 'Ana Ruiz'), (2, 'Ken Mori'), (3, 'Leo Park');

ALTER TABLE users ADD COLUMN full_name TEXT;
UPDATE users SET full_name = name
WHERE id IN (SELECT id FROM users WHERE full_name IS NULL ORDER BY id LIMIT 2);

SELECT id, full_name FROM users ORDER BY id;
SELECT count(*) AS still_open FROM users WHERE full_name IS NULL;
```

Output:
```text
id | full_name
1 | Ana Ruiz
2 | Ken Mori
3 | NULL
still_open
1
```

Each step can be undone, and you can stop for days between them. The `LIMIT` keeps each transaction short, so other users do not wait. Be careful with commands that lock a large table, such as adding a check on all rows. Learn which ones do so in your database.

### What makes it expensive

Cost is a requirement like latency. You should know the largest parts of the bill of your design.

- **Compute** that runs all the time but is mostly idle.
- **Storage** that only grows: old logs, copies of copies, forgotten backups.
- **Network**: data that leaves the cloud to the internet or crosses regions often costs money, while traffic into it is often free.
- **Managed services** that bill per request. They are cheap at the start and can be expensive at scale.
- **People**: a system that needs two engineers to keep it alive is not cheap.

### Ways to lower it

| Problem | Step |
|---|---|
| Idle servers | autoscaling, smaller machines, shared use |
| Steady base load | long-term contracts for the base, flexible machines above |
| Work that may be stopped | cheap machines that the provider can take back |
| Old data | cheaper storage class, end dates, sums in place of raw values |
| Outgoing traffic | CDN, compression, smaller images |
| Traffic between zones | keep calls in one zone where possible |

Give the cost a unit: per 1,000 orders, or per active user and month. The total grows with success, and that is fine. If the cost per order grows, something is wrong. Tag every resource with its team, so that somebody feels responsible.

A calculation can change a design. The rough comparison below uses invented prices to show the method:

```python
def monthly(requests_million, price_per_million, fixed):
    return requests_million * price_per_million + fixed


for millions in (10, 100, 1000):
    per_call = monthly(millions, 4, 0)
    own_servers = monthly(millions, 0.2, 600)
    better = "per call" if per_call < own_servers else "own servers"
    print(millions, per_call, round(own_servers), better)
```

Output:
```text
10 40 602 per call
100 400 620 per call
1000 4000 800 own servers
```

Pay per call is better at low load, and a fixed set of servers wins at high load. The point where they cross is what you need to know. In real life, add the time of the people who care for the servers.

> Do not save on the wrong side. An hour of outage of the checkout may cost more than the second database costs in a year. Compare both numbers.

### Exercise

A log system stores 2 TB per day for 365 days in fast storage. People search nearly always in the last 7 days. An auditor needs access logs (2% of the volume) for a year. Suggest a cheaper plan.

### Solution

Keep 7 days in fast storage: 14 TB. Move the rest compressed to cheap object storage and keep it for 30 days, for rare questions. Keep only the access logs for the full year: 40 GB per day, about 15 TB. Fast storage falls from 730 TB to 14 TB. Also look at the source: sample the log lines of successful requests, which are usually the largest part and are hardly ever read.

### Key points

- Small steps, a canary and a fast way back make releases safe.
- Old and new code run together, so data and messages must work with both.
- Change tables by expand, backfill and contract.
- Know the largest cost of your design, and measure cost per order or per user.
- Traffic that leaves, idle servers and old data are common wastes.

### Questions

Question: How do you rename a column without downtime?
Answer: Add the new column, write both, copy old rows in small groups, switch reads to the new one, stop writing the old one, and then drop it. Each step is a separate release that works with the version before it, so each can be undone.

Question: What is the difference between a canary and a blue-green release?
Answer: A canary sends a small share of the traffic to the new version and raises it while errors stay normal, so few users see a bug. Blue-green has two complete sets and switches all traffic at once. It gives a fast way back but needs double capacity for a while.

Question: Why should new code be able to read data written by old code, and also the reverse?
Answer: During a release both versions run, and messages from the old one may still be in queues. If you roll back, the old code meets data from the new one. Without this care, a rollback can break more than the bug did.

Question: How would you lower the cost of a design that serves many images?
Answer: Reduce outgoing traffic: a CDN with long cache times, modern compressed formats, and sizes that fit the screen. Move old originals to a cheaper storage class. Create rare sizes only when they are asked for.
