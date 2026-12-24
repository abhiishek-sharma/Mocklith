---
title: Worked designs: places, money and coordination
level: advanced
---

## Design a ride matching service
A rider opens the app, sees cars nearby, asks for a ride, and gets a driver within seconds. Drivers move all the time. The hard parts are the search by place and the promise that one driver gets only one ride.

### Requirements

- Drivers send their position every 4 seconds while they are free or on a ride.
- A rider asks for a ride, and the system offers it to a good nearby driver.
- A driver has 15 seconds to accept. If not, ask the next.
- Both see each other on the map until the end of the ride.
- Qualities: a match within about 30 seconds, never two riders for one driver. Payment is out of scope.

### Numbers

1 million active drivers send 250,000 positions per second. 10 million rides per day are 115 per second, about 500 at peak. So positions are the heavy part. But only the newest position of each driver is needed for matching: 1 million rows of 100 bytes are 100 MB. That belongs in memory, not in a database with 250,000 transactions per second.

### Finding what is near

"All drivers within 2 kilometers" is a question in two dimensions. An index on latitude alone gives a strip around the whole earth. The solution is to divide the map into **cells** and to store the drivers of each cell.

- A **geohash** halves the world again and again and writes the path as text. Places with a common beginning are near each other, so a prefix search works. The reverse is not always true: two neighbors on two sides of a border can have different texts. So always search the neighbor cells too.
- A **quadtree** divides only cells with many points. Cities get small cells, and the sea gets one large one.
- Some libraries use hexagons, where all neighbors have about the same distance.

```python
from collections import defaultdict
from math import cos, floor, hypot, radians

SIZE = 0.01  # degrees, about 1.1 km north to south
cells = defaultdict(dict)


def cell(lat, lon):
    return floor(lat / SIZE), floor(lon / SIZE)


def move(driver, lat, lon):
    for old in cells.values():
        old.pop(driver, None)
    cells[cell(lat, lon)][driver] = (lat, lon)


def nearest(lat, lon, limit):
    row, column = cell(lat, lon)
    found = []
    for r in (row - 1, row, row + 1):
        for c in (column - 1, column, column + 1):
            for driver, (y, x) in cells.get((r, c), {}).items():
                dy = (y - lat) * 111
                dx = (x - lon) * 111 * cos(radians(lat))
                found.append((round(hypot(dx, dy), 2), driver))
    return sorted(found)[:limit]


move("d1", 59.9130, 10.7401)
move("d2", 59.9099, 10.7399)
move("d3", 59.9500, 10.7400)
print(nearest(59.9101, 10.7402, limit=5))
```

Output:
```text
[(0.03, 'd2'), (0.32, 'd1')]
```

Driver d2 is in another cell in both directions but only some meters away. It is found because all nine cells are searched. (A real program remembers the last cell of each driver, so that `move` does not look at all cells.)

### Drawing

```text
driver app <-> connection servers -> location service (cells in memory)
                     ^                        ^
                     |                        | nearby?
rider app  <-> connection servers -> ride service -> matcher
                                        |
                                 rides database (by city)
positions -> stream -> history storage, traffic data
```

### API and data

```text
rides:   ride_id (key), city, rider_id, driver_id, state, places, times
offers:  ride_id + driver_id (key), state, ends_at
drivers: driver_id (key), state (free, offered, busy), ride_id, version
```

`POST /rides` creates a ride with an idempotency key and answers 202. The rest arrives over the open connection.

### Deep dive: one driver, one ride

The state of a ride is a small machine: `searching`, `offered`, `accepted`, `started`, `finished`, `cancelled`. The matcher takes the best candidate and reserves the driver with one conditional update: `UPDATE drivers SET state = 'offered', ride_id = 77 WHERE driver_id = 5 AND state = 'free'`. If no row changes, another ride was faster, and the matcher takes the next candidate. If the driver does not accept within 15 seconds, a job sets the driver back to `free`, with a condition on the ride id, and the search goes on.

The driver's position in memory may be some seconds old and may even be wrong about "free". That does no harm, because the database update decides.

### Deep dive: better than "the nearest"

The nearest driver in a straight line may be on the other side of a river. So take the 20 nearest, ask a route service for the driving time, and choose by time. In busy areas, collect requests for two or three seconds and match a group of riders with a group of drivers together. The total waiting time falls, and nobody notices the two seconds.

### Scaling and failure

Rides are local, so divide everything by city or by large cells. A failure in one city does not touch another. If a location server dies, its data comes back by itself within 4 seconds, because every driver sends a new position. So no copy on disk is needed.

### Trade-offs

Sending positions every 4 seconds costs battery and traffic. Send less often when the car stands still. Small cells find near drivers quickly in cities and need many cells in the country, so widen the search ring by ring until there are enough candidates.

### Exercise

After a concert, 5,000 people ask for a ride at one place, and 200 drivers are free. What goes wrong with "take the 20 nearest and try to reserve", and how do you improve it?

### Solution

All matchers choose the same nearest drivers, and most updates fail, so there is much useless work and long waiting. Use one matcher per area that sees all waiting rides of its cells and assigns each driver once. It works in rounds of some seconds. Riders in the line see an honest estimate. Informing drivers of neighboring areas about the demand brings more cars.

### Key points

- Keep only the newest position in memory. Send the history through a stream.
- Search by cells, and always include the neighbors.
- A conditional update on the driver row prevents two rides for one driver.
- Offers have a time limit, and a job frees the driver.
- Divide by city, because rides are local.

### Questions

Question: Why is a normal index on latitude and longitude not enough?
Answer: An index on two columns narrows only the first range well. "Between these latitudes" is a strip around the world with very many rows. Cells turn a place into one key, so nearby points are found with a few exact lookups.

Question: How do you prevent that two riders get the same driver?
Answer: The reservation is a conditional update in one database: set the driver to offered only if the state is free. Exactly one of two attempts changes the row. The other matcher sees zero changed rows and tries another driver.

Question: What happens to the location data when its server crashes?
Answer: It is lost and does not matter, because drivers send a new position every few seconds. A new server is filled quickly. The rides themselves are in the database.

Question: Why must you search neighboring cells?
Answer: The rider may stand near the border of a cell, and the closest driver may be just behind it. Searching only one cell would miss this driver. The ring of eight neighbors, or more if needed, solves it.

## Design ticket booking
A concert with 20,000 seats goes on sale at 10:00, and 500,000 people wait. Each seat may be sold once. People need a few minutes to pay, and some never finish.

### Requirements

- Show the seats of an event with their state.
- Hold up to 6 chosen seats for 8 minutes, pay, and get tickets.
- Never sell a seat twice. Unpaid seats become free again.
- The sale stays fair and usable at the start of a popular event.

### Numbers

On normal days there are 200 bookings per minute. At a big start, 500,000 people load the page within a minute, that is more than 8,000 page views per second, and each looks at the seat map again and again. But only 20,000 seats can be sold, and at 2 seats per booking there are only 10,000 successful bookings. So the write load for real sales is small. The problem is the crowd around it.

### API and data

| Call | Answer |
|---|---|
| `GET /events/{id}/seats` | map with states, may be 2 seconds old |
| `POST /holds` with event, seats, key | 201 with `ends_at`, or 409 |
| `POST /holds/{id}/pay` | 202, result follows |

```text
seats: event_id + seat (key), state, hold_id, held_until
holds: hold_id (key), user_id, event_id, state, ends_at, request_key
```

### Drawing

```text
users -> CDN -> waiting room -> booking service -> database (seats, holds)
                                     |                    |
                                     |                    +-> outbox -> mail
                                     +-> payment provider
seat map: built every second -> cache / CDN
```

### Deep dive: holding seats

The core is one transaction with a condition. A seat can be taken if it is free, or if its hold has ended.

```sql
CREATE TABLE seats (
  seat TEXT PRIMARY KEY, state TEXT, hold_id INTEGER, held_until INTEGER
);
INSERT INTO seats VALUES
  ('A1', 'free', NULL, NULL),
  ('A2', 'held', 7, 1000),
  ('A3', 'held', 8, 2000),
  ('A4', 'sold', 5, NULL);

UPDATE seats SET state = 'held', hold_id = 9, held_until = 1980
WHERE seat IN ('A1', 'A2')
  AND (state = 'free' OR (state = 'held' AND held_until < 1500));

SELECT seat, state, hold_id FROM seats ORDER BY seat;
SELECT count(*) AS got FROM seats WHERE hold_id = 9;
```

Output:
```text
seat | state | hold_id
A1 | held | 9
A2 | held | 9
A3 | held | 8
A4 | sold | 5
got
2
```

At time 1500, the hold of A2 has ended, so it can be taken again without waiting for a cleaning job. The program compares the number of changed rows with the number of wanted seats. If fewer were changed, it rolls back, so that a family does not get two of three seats.

If two transactions want A1 and A2 in different order, they can block each other. Lock the seats in sorted order.

### Deep dive: payment and the end of the hold

The user pays at 7:58, and the provider answers at 8:05. Meanwhile someone else may have taken the seats. Three rules help:

1. When payment starts, change the hold to `paying` and extend it by some minutes, once.
2. When the success comes, set the seats to `sold` only where `hold_id` is still ours.
3. If this fails, refund the money and tell the user. This must be rare, but the path must exist.

A job looks for holds that are `paying` for too long and asks the provider what happened.

### Deep dive: the crowd

No database helps if 500,000 people press reload. Put a **waiting room** in front. Before the start, each visitor gets a signed token. At 10:00, places in the line are drawn at random, so that arriving at 9:59:59 is no advantage for robots. The system lets in as many people per second as the booking service can handle. The waiting page is static and comes from the CDN, and asks every 10 seconds for its position.

People inside see a seat map that is built once per second and served from a cache. It may show a seat as free that is just taken. The click then gives a 409 and a fresh map. Correctness comes only from the transaction, never from the map.

For events without numbered seats, use a counter: `UPDATE events SET left = left - 2 WHERE id = 7 AND left >= 2`. This row is hot. If one row is too slow, divide the stock into ten rows of 2,000 and choose one at random. Near the end, look into all.

### Trade-offs

A hold of 8 minutes gives calm payment and blocks seats of people who left. A shorter one sells faster and causes more errors. Optimistic work without holds, "who pays first gets it", would be simpler, and people would pay and then hear that the seat is gone. That is a bad experience, so holds are worth it.

### Exercise

Someone suggests keeping holds in a cache with a time limit instead of the database: "set seat A1 to hold 9 if it does not exist, for 8 minutes". What are the advantages and the dangers?

### Solution

It is fast, and holds end by themselves. But if the cache node fails and its replica misses the last writes, two people can hold the same seat. This is acceptable only if the final step in the database still checks: set to sold where the state is not sold. Then the worst case is an unhappy user with a refund, not a seat sold twice. With only thousands of holds, the database is strong enough, so the simple way wins here.

### Key points

- A seat is taken by a conditional update, and the number of changed rows tells you whether you got it.
- An ended hold counts as free in the condition, so no job is needed for correctness.
- Payment can finish after the hold. Plan the extension and the refund.
- A waiting room protects the system from the crowd and makes the order fair.
- The seat map may be old, and only the transaction decides.

### Questions

Question: How do you prevent a seat from being sold twice?
Answer: Each change of a seat is a conditional update inside a transaction: from free or ended hold to held, and from held by me to sold. The database lets only one of two attempts change the row. The code checks the number of changed rows.

Question: What happens if the user closes the browser during the hold?
Answer: Nothing needs to happen at that moment. The hold has an end time, and after it the condition treats the seat as free. A background job also cleans the state, so that the map is correct.

Question: The payment succeeds, but the hold has already ended and another person has the seat. What now?
Answer: The final update finds no seats with this hold id, so the system starts a refund and tells the user. To make it rare, extend the hold when payment begins and set the provider's time limit shorter than the hold.

Question: Why a waiting room and not just more servers?
Answer: Only a small number of seats exists, so most requests cannot succeed anyway. The seat rows are one hot place that more application servers do not make faster. Letting people in at a controlled speed keeps it working and allows a fair order.

## Design a payment system
A shop wants to take money from customers through an outside payment provider, keep correct books, and pay sellers. Users forgive a slow page. They do not forgive a wrong amount.

### Requirements

- Charge a customer for an order, full or partial refund, pay out to sellers.
- Each amount can be explained later, for years.
- No double charge, no lost payment, although networks and the provider fail.
- Card numbers never touch our servers.

### Numbers

5 million payments a day are 58 per second, 300 at peak. Each makes about 6 rows of 200 bytes, so 6 GB a day and 2 TB a year. One relational database can take this. The difficulty is not scale. It is correctness. Say this in the interview, because it shows that you use the numbers.

### API and data

`POST /payments` with order, amount, currency, a payment method token, and an idempotency key. The browser gets this token directly from the provider, so the card number goes from the browser to the provider only.

```text
payments: payment_id (key), order_id, amount, currency, state,
          idempotency_key (unique), provider_ref
events:   provider_event_id (key), payment_id, body, received_at
entries:  entry_id (key), transfer_id, account, amount, created_at
```

Amounts are whole numbers in the smallest unit, such as cents, together with the currency. Floating point numbers cannot hold 0.1 exactly.

### Drawing

```text
browser --card--> provider --token--> browser
browser --token--> payment service -> database (payments, entries, outbox)
                        |                      ^
                        +--> provider ---------+ webhook events
                                |
                     daily report file -> reconciliation job
```

### Deep dive: the states of a payment

`created` -> `sent` -> `succeeded` or `failed`; later `partly_refunded` or `refunded`.

1. Save the payment as `created` with the key of the client.
2. Set it to `sent` and call the provider with our `payment_id` as its idempotency key.
3. If an answer comes, write the result.
4. If the time limit passes, the state is **unknown**, not failed. Do not start a new payment. Ask the provider for the state of this key, or wait for its webhook.

Webhook and direct answer can both arrive, in any order, and more than once. Each change of state is a conditional update, such as "to succeeded, if it is sent". So the second one does nothing.

### Deep dive: the ledger

A **ledger** is a list of entries that are never changed or deleted. In **double-entry bookkeeping**, each transfer has at least two entries, and their sum is zero. Money never appears or disappears. It only moves between accounts.

```sql
CREATE TABLE entries (transfer INTEGER, account TEXT, cents INTEGER);

INSERT INTO entries VALUES
  (1, 'provider', 10000), (1, 'seller:5', -9000), (1, 'our fees', -1000),
  (2, 'provider', -2000), (2, 'seller:5', 1800), (2, 'our fees', 200);

SELECT transfer, sum(cents) AS must_be_zero
FROM entries GROUP BY transfer ORDER BY transfer;

SELECT account, sum(cents) AS balance
FROM entries GROUP BY account ORDER BY account;
```

Output:
```text
transfer | must_be_zero
1 | 0
2 | 0
account | balance
our fees | -800
provider | 8000
seller:5 | -7200
```

Transfer 1 is a sale for 100.00 with a fee of 10%. Transfer 2 is a refund of 20.00. A positive number at "provider" means that the provider owes us money. A negative number at the seller means that we owe the seller 72.00. A mistake is corrected with a new, opposite entry, so the history stays complete.

Write the change of the payment state and its entries in one transaction. If you store balances for speed, update them in the same transaction, and check at night that they equal the sums.

### Deep dive: reconciliation

Even with all this care, two systems will differ sometimes. Every day the provider sends a file with all its transactions. A job compares it with our entries and sorts the result: equal, only here, only there, different amount. Small known cases, such as a payment around midnight, are matched the next day. The rest goes to people. This **reconciliation** is not a sign of bad design. It is the control that finds the bugs that nobody thought of.

### Trade-offs

Everything runs through one database with strong transactions, so writes stop during a failover of some seconds. That is right here: consistency before availability. The order page can still say "payment is being processed" and finish later. A second provider raises availability and doubles the work in reconciliation.

### Exercise

The payment service calls the provider, and the machine crashes before the answer is saved. The customer sees an error and presses "pay" again. Follow the design step by step.

### Solution

The payment is stored as `sent`. The page sends the same idempotency key again, because it was made for this order form. The service finds the payment with this key, sees `sent`, and does not make a new one. It asks the provider for the state by `payment_id`. If the provider charged the card, the payment becomes `succeeded` with its entries. If the provider never got the call, the service sends it now with the same id. In both cases there is at most one charge. If the customer closes the page, a job that looks for old `sent` payments does the same work.

### Key points

- Amounts are whole numbers with a currency, and entries are never changed.
- Every transfer has entries that add up to zero.
- After a timeout, the state is unknown. Ask, do not charge again.
- State changes are conditional, so repeated events do nothing.
- Daily reconciliation with the provider finds what the design missed.

### Questions

Question: A call to the payment provider times out. What do you do?
Answer: I treat the result as unknown. I ask the provider for the state of my idempotency key or repeat the call with the same key, which cannot charge twice. I never create a new payment with a new key, and I show the customer that it is being processed.

Question: Why use double-entry bookkeeping instead of a balance column?
Answer: A balance shows only the last number and not how it came about. Entries that add up to zero show each movement, and errors become visible because the sum is wrong. A stored balance can exist for speed, but it must be possible to calculate it from the entries.

Question: Why should card numbers not pass your servers?
Answer: Storing or passing them brings strict security duties and a large risk if someone breaks in. The browser sends the number directly to the provider and gets a token. The token is useless outside our account with this provider.

Question: What is reconciliation?
Answer: It is the regular comparison of our records with those of the provider or bank. It finds payments that exist only on one side or with different amounts. Known differences are resolved automatically, and others are checked by people.

## Design a job scheduler
Other teams want to say: "run this at 02:00 every night", "do this in 30 minutes", "run these three steps one after the other". They must be able to trust that it happens although machines die.

### Requirements

- One-time jobs at a time, and repeated jobs with a plan such as "daily at 02:00".
- Each job runs at least once. A failed one is tried again.
- Start at most a few seconds late.
- See the state and the log of each run, and cancel.
- Later: steps that depend on each other.

### Numbers

10 million runs per day are 115 per second on average. But people like full hours, so 200,000 runs may be due at 00:00:00. If they may start within 60 seconds, that is 3,300 starts per second. A run row has 500 bytes: 5 GB per day, and with 30 days of history 150 GB.

### API and data

`POST /jobs` with name, plan or time, payload, time limit, number of attempts.

```text
jobs: job_id (key), plan, time_zone, payload, next_run_at, active
runs: job_id + due_at (key), state, attempt, worker, lease_until, token
      index on (state, due_at)
```

The key of a run is the job together with its due time. So the same run cannot be created twice, even if two schedulers try.

### Drawing

```text
API -> jobs table
          |
   schedulers (several) -- due jobs --> runs table -> queue -> workers
          ^                                              |
          +---- watcher: leases that ended <-------------+
```

### Deep dive: from plan to run

Every second, each scheduler takes a group of due jobs, creates the runs, and calculates `next_run_at`, all in one transaction. Several schedulers must not take the same rows. Relational databases have a tool for this: `SELECT ... FOR UPDATE SKIP LOCKED` gives each one rows that nobody else holds. For very large numbers, divide the jobs into shards by hash, and give each scheduler some shards.

Calculate the next time from the plan, not from the end of the last run, or the time drifts. Think about time zones: on some days, 02:30 does not exist or exists twice, because clocks change. Decide what happens, for example "run once at the next valid time", and write it down.

If the scheduler was down for an hour, 60 runs of a job "each minute" are late. Usually you want one run now and not sixty. Make this a setting per job.

### Deep dive: a run and its lease

A worker takes a run and gets a lease of, for example, 30 seconds, which it renews while it works. If the worker dies, the lease ends, and the watcher puts the run back with a higher attempt number.

```python
class Run:
    def __init__(self):
        self.state, self.lease_until, self.token = "waiting", 0, 0

    def claim(self, now, seconds=30):
        if self.state == "done" or now < self.lease_until:
            return None
        self.state, self.lease_until = "running", now + seconds
        self.token += 1
        return self.token

    def finish(self, token):
        if token != self.token or self.state == "done":
            return "refused"
        self.state = "done"
        return "saved"


run = Run()
first = run.claim(now=0)
print(first, run.claim(now=10))
second = run.claim(now=40)
print(second, run.finish(first), run.finish(second), run.claim(now=99))
```

Output:
```text
1 None
2 refused saved None
```

The first worker was only slow, not dead. At second 40, another worker took the run with token 2. When the first one finishes, its result is refused. But its work was done, so the job ran twice. The scheduler promises "at least once", and each job must be safe to repeat. Give the job its `run_id`, so that it can use this as an idempotency key.

### Deep dive: the midnight peak

Runs that are due go into queues by priority, and workers take them at their speed. Add workers a few minutes before the full hour, because the plan tells you what will come. Offer users a plan with a random part: "some time between 02:00 and 02:30". Most nightly jobs do not need the exact second. Limits per team prevent that one team with 50,000 jobs blocks the others.

### Steps that depend on each other

Store a workflow as steps with their predecessors, a graph without circles. When a step is done, a transaction marks it and puts every step whose predecessors are all done into the queue. If one fails for good, the steps after it are marked as not started, and someone is told. After the repair, the workflow continues from the failed step, not from the beginning.

### Trade-offs

A database as the center is simple and good for some thousands of starts per second. Above that, shard it or use a memory structure for the next minutes with the database as the truth. Exact start times need free machines that wait, so ask how late is still fine.

### Exercise

A job sends a report by email and takes 40 seconds. The lease is 30 seconds and is not renewed. Describe what users see, and give two repairs.

### Solution

After 30 seconds the watcher thinks that the worker is dead and starts the run again. Both workers send the email, and perhaps a third one does too. Users get the report several times. First, the worker must renew the lease regularly, for example every 10 seconds, in a separate thread. Second, the job must be safe to repeat: it stores "report for run 881 sent", or gives the run id to the mail provider as a key. The first lowers the number of repeats, and the second makes them harmless.

### Key points

- A run has the key job plus due time, so it is created only once.
- Leases find dead workers, and tokens refuse late results.
- The guarantee is at least once, so jobs must be safe to repeat.
- Calculate the next time from the plan, and decide about time zones and missed runs.
- Spread the peak at full hours with random parts and priorities.

### Questions

Question: How do several schedulers avoid creating the same run twice?
Answer: They lock different rows, for example with skip locked, or each owns other shards. In addition, the run has a unique key of job and due time, so a second insert fails. The key is the real protection, and the locks only save work.

Question: How do you notice that a worker has died?
Answer: It holds a lease that it must renew. If the lease ends, a watcher marks the run as open again and raises the attempt number. The time of the lease is a trade: short finds dead workers fast but repeats work of slow ones.

Question: What is special about "daily at 02:30" in local time?
Answer: On the days when clocks change, this time may be missing or appear twice. Store the plan with its time zone, calculate the next moment with a time zone library, and define whether the job runs once at the next valid time.

Question: Can a scheduler guarantee exactly one execution?
Answer: No, not for work with outside effects. A worker can finish the work and die before it reports. The scheduler must then repeat or give up. So it promises at least once, and the job uses the run id to make a repeat harmless.

## Design a collaborative editor
Several people type in one document at the same time. Each sees the letters of the others within a moment, and at the end all have exactly the same text.

### Requirements

- Up to 50 people edit one document, and more can read.
- Own typing appears at once, without waiting for the network.
- All copies become equal. Nobody's text disappears.
- History, and going back to an old version.
- Short breaks of the network do not lose work.

### Numbers

5 million documents are open in a day, and perhaps 300,000 at the same moment, with 2 editors on average. Someone who types makes about 3 operations per second. With 600,000 people of whom one in five is typing, that is 360,000 small operations per second. For a single document it is a tiny load. So divide by document: each document lives on one server at a time.

### Why simple ways fail

Send the whole text after each change, and the last writer deletes the work of others. Lock the document, and only one can write. Send only operations, such as "insert X at position 4", and positions become wrong:

```text
text: "cat"
Ana:  insert "s" at 3          -> "cats"
Ben:  insert "the " at 0       -> "the cat"
Ana receives Ben's:  "the cats"       right
Ben receives Ana's at 3:  "thes cat"  wrong
```

Ben's change has moved everything by four places. Ana's position must be changed from 3 to 7 before it is used in Ben's copy.

### Deep dive: operational transformation

This is the idea of **operational transformation** (OT): change an operation so that it fits after another one that happened at the same time.

```python
def transform(op, other):
    """Move op so that it is right after other was applied."""
    position, text, author = op
    other_position, other_text, other_author = other
    first = (other_position, other_author) < (position, author)
    return (position + len(other_text) if first else position, text, author)


def apply(document, op):
    position, text, _ = op
    return document[:position] + text + document[position:]


ana, ben = (3, "s", "ana"), (0, "the ", "ben")
ana_copy = apply(apply("cat", ana), transform(ben, ana))
ben_copy = apply(apply("cat", ben), transform(ana, ben))
print(ana_copy, "|", ben_copy)

x, y = (1, "X", "ana"), (1, "Y", "ben")
print(apply(apply("ab", x), transform(y, x)),
      apply(apply("ab", y), transform(x, y)))
```

Output:
```text
the cats | the cats
aXYb aXYb
```

If both insert at the same place, a fixed rule decides, here the name of the author. Without this rule the copies would differ. Deletions need more cases.

To keep it simple, the server gives one order. Each operation from a client says "based on version 118". The server transforms it over all operations after 118, gives it the number 121, saves it, and sends it to everyone. A client applies its own typing at once, and transforms what arrives over its own operations that are not yet confirmed. It sends one group, waits for the confirmation, and then sends the next.

### The other way: CRDTs

A **CRDT** for text gives each character a unique id and remembers after which character it was inserted. Positions do not exist, so nothing has to be transformed. All copies that have the same operations show the same text, in whatever order they arrived.

| Point | OT with a server | CRDT |
|---|---|---|
| Needs a central order | yes | no |
| Works offline for long | hard | well |
| Extra data | little | an id per character, deleted marks |
| Difficulty | many cases for transformation | special data structures |

Good libraries exist for both. With a server that you need anyway, both work. If people work offline or without a server, a CRDT fits better.

### API, data and drawing

```text
operations: doc_id (partition), version (sort), author, op, time
snapshots:  doc_id + version (key), storage key
members:    doc_id + user_id (key), role

browser <-WebSocket-> gateway -> document server (owner of doc 7)
                                    |        |
                                    |        +-> operations log
                                    +-> snapshot every 500 operations
coordinator: which server owns which document (lease)
```

Opening a document loads the last snapshot and the operations after it. The history comes from the same log.

If the document server dies, another takes the lease, loads the snapshot and the log, and clients connect again and send their unconfirmed operations. Each has a client id and a counter, so repeats are ignored. The fencing token of the lease stops an old server from writing into the log.

### Cursors and presence

The positions of other people's cursors are sent over the same connection and are not saved. If one message is lost, the next one repairs it. Send them at most a few times per second.

### Trade-offs

A document with 5,000 readers must not have 5,000 connections to its owner. Give readers a separate path: servers that subscribe to the operations and pass them on, a second later. Limit the number of editors, because each operation goes to all of them.

### Exercise

Ben is offline for 20 minutes in a train and writes two pages. Meanwhile Ana deletes the paragraph into which he writes. What happens to his text with OT, and what should the product do?

### Solution

His insertions are based on an old version. The server transforms them over Ana's deletion, and they land at the place where the paragraph was. The text is kept, but it stands without its context. The copies are equal, so technically all is fine, but the meaning is not. For long offline periods, the product should show Ben what changed meanwhile, and mark his new text or offer it as a suggestion. Equal copies are not the same as a good result.

### Key points

- Positions must be adjusted for changes that happened at the same time.
- OT uses a server that gives one order. CRDTs give each character an id and need no order.
- Own typing is shown at once and confirmed later.
- One server owns a document, with a log of operations and snapshots.
- Cursors are sent but not stored.

### Questions

Question: What is operational transformation?
Answer: It changes an operation so that it has the right effect after another one that was made at the same time. For example, an insertion at position 3 becomes one at position 7 if four letters were inserted before it. With a server order, all copies reach the same text.

Question: When would you choose a CRDT instead of OT?
Answer: When clients work offline for a long time or exchange changes without a central server. CRDTs merge in any order. They cost extra data for each character. With a central server and short breaks, OT is also a good choice.

Question: What happens when the server that owns a document crashes?
Answer: Its lease ends, and another server takes over with a new token, loads the last snapshot and the later operations, and continues. Clients connect again and send operations that were not confirmed. Client ids and counters remove repeats.

Question: Why is each document owned by one server at a time?
Answer: One owner can number the operations without talking to others, which gives a clear order at low cost. The load per document is tiny. The system scales because millions of documents are spread over many servers.

## Design a metrics and monitoring system
Every server and service sends numbers, such as requests per second and memory use. Engineers look at graphs, and rules raise alarms. The system must work best at the moment when everything else is broken.

### Requirements

- Collect numbers from 100,000 sources every 10 seconds.
- Graphs over the last hours in under a second, and over a year in some seconds.
- Alarm rules, evaluated every 30 seconds, with messages to people.
- Keep fine data for 14 days and rough data for a year.
- Losing a few values is acceptable. Being down during an outage is not.

### Numbers

100,000 sources with 100 numbers each are 10 million **time series**. Every 10 seconds gives 1 million values per second. Raw, a value has 8 bytes for time and 8 for the number: 16 MB per second, 1.4 TB per day. With good compression, about 2 bytes per value, it is 170 GB per day, and 2.4 TB for 14 days. Writes are constant and huge. Reads are few, but each reads a lot.

### Data

A series is a name with labels, and it has a long list of pairs of time and value.

```text
http_requests{service="shop", status="500", host="a7"}
   -> (10:00:00, 512) (10:00:10, 530) (10:00:20, 530) ...

series index: label=value -> list of series ids   (inverted index)
chunks:       series id + 2 hours (key) -> compressed values
```

The search "all series of service shop with status 500" cuts two lists, just as in text search.

### Drawing

```text
agents on servers -> receivers -> stream (by series) -> storage nodes
                                       |                    |
                                       v                    v
                                  alarm engine      old chunks -> object storage
                                       |                    ^
                                       v                    |
                                  notifier           query service <- graphs
```

**Pull or push?** In a pull system, the collector asks each source every 10 seconds. It then also knows when a source does not answer. In a push system, sources send by themselves, which works for short jobs and through firewalls. Both are fine. Say which you choose and why.

### Deep dive: storing cheaply

Two facts about metrics allow strong compression. Times come in equal steps, so the difference of the differences is nearly always zero. And neighboring values are similar, so few bits change. Store only the changes:

```python
def shrink(times):
    result = [times[0], times[1] - times[0]]
    for before, here, after in zip(times, times[1:], times[2:]):
        result.append((after - here) - (here - before))
    return result


def restore(data):
    times, step = [data[0], data[0] + data[1]], data[1]
    for change in data[2:]:
        step += change
        times.append(times[-1] + step)
    return times


times = [1000, 1010, 1020, 1030, 1041, 1051]
small = shrink(times)
print(small, restore(small) == times)
```

Output:
```text
[1000, 10, 0, 0, 1, -1] True
```

A zero can be stored in a single bit. This is how a pair of 16 bytes becomes one or two.

New values go into memory and into a write-ahead log. After two hours, a chunk is closed and written once as a file that never changes. Old files are deleted as a whole, which is far cheaper than deleting rows.

### Deep dive: rough data for old times

A graph of a year has 1,000 points on the screen. Reading 3 million values for it is waste. So calculate for each series and hour: minimum, maximum, sum and count. This is **downsampling**. Keep all four, not only the average, because averages hide peaks, and a sum with a count can be combined into longer times. A query service chooses the level by the time range.

### Deep dive: too many series

A developer adds the label `user_id`, and 10,000 series become 10 million. The index does not fit into memory any more, and the system dies. Protect it with a limit of series per service, refuse new ones above it, and tell the team. This is the most common way in which such systems fail.

### Deep dive: alarms

The alarm engine evaluates rules such as "error rate above 2% for 5 minutes". The words "for 5 minutes" prevent an alarm for each small peak. The notifier groups related alarms, so that a broken database does not cause 200 messages, and repeats an alarm that nobody has accepted, to the next person.

Who watches the watcher? The system should run apart from what it observes: other machines, no dependence on the company's login or its main database. A simple outside check expects a sign of life each minute, and calls someone when it is missing.

### Trade-offs

Values are kept in memory for up to two hours before they reach a file, so the log and a second copy are needed. If a storage node is down for a minute, a small gap in a graph is fine, so choose availability over consistency. This is the opposite of the payment system, and it is a good comparison to mention.

### Exercise

An alarm rule says "processor above 90%" for 3,000 servers. The team gets 40 alarms per day and ignores them. Suggest better rules and explain them.

### Solution

A busy processor is not a problem by itself. Alarm on what users feel: "the share of failed requests of the shop is above 1% for 5 minutes" and "the p99 is above 800 milliseconds for 10 minutes". One rule per service replaces thousands of machine rules. Keep the processor values for graphs, where they help to find the cause. For slow trends, such as a disk that will be full in three days, create a ticket and wake nobody.

### Key points

- Metrics mean constant, huge writes and few, wide reads.
- Similar neighbors allow strong compression in chunks that never change.
- Keep rough values for old data: minimum, maximum, sum and count.
- Too many label values are the main danger, so set limits.
- The monitoring system must not depend on what it watches.

### Questions

Question: Why not store metrics in a normal relational table?
Answer: One million rows per second with an index would be too much for one database, and each row costs far more than the two bytes that a compressed chunk needs. Deleting old rows is expensive too. A time series store writes compressed files once and drops them as a whole.

Question: What is downsampling, and why keep more than the average?
Answer: Old values are combined into one row per hour or so. The average hides short peaks, so also keep minimum and maximum. With sum and count, correct averages can be calculated for longer times.

Question: Pull or push for collecting metrics?
Answer: With pull, the collector controls the speed and notices a dead source at once, but it must reach every source and know the list. With push, sources send by themselves, which suits short jobs and closed networks, but silence is harder to interpret. Many systems support both.

Question: How do you make sure that an outage of the main database does not stop the alarms?
Answer: The monitoring system has its own storage, its own machines and its own way to send messages, and does not use the services it watches. In addition, an outside check expects a regular sign of life from it.
