---
title: Designs that survive failure
level: advanced
---

## Timeouts, retries, backoff and jitter
Your service calls another one. Normally the answer comes in 50 milliseconds. Today it does not come at all. What happens to your service? Without a decision in the code, it waits, and with every new request one more thread waits too. After a minute, your service is dead as well, although nothing is wrong with it.

### Timeouts

A **timeout** is the longest time that you are willing to wait. Every call over a network needs one, and many libraries have none by default, or one of several minutes.

- Distinguish between the time to **connect** and the time to get the **answer**. If a connection takes more than a second inside one data center, it will not come.
- Choose the value from measured data: a bit above the 99.9th percentile of the normal duration. With p99.9 at 300 milliseconds, 500 to 800 is sensible.
- The timeout of the caller must be **longer** than that of the service it calls, including its retries. Otherwise the caller gives up, and the work goes on for nobody.

The last point can be solved cleanly with a **deadline**. The first service decides: "the answer is needed by 10:00:02.500". Each following call receives the remaining time. Whoever sees that the time is over stops at once.

### When a retry helps

A **retry** helps with short, accidental failures: a lost packet, a server that is just restarting. It does not help with a wrong request, and it makes an overload worse.

| Situation | Retry? |
|---|---|
| connection refused, 502, 503 | yes, with a pause |
| 429, too many requests | yes, after the time in `Retry-After` |
| timeout | perhaps: the request may have been carried out |
| 400, 401, 404, 422 | no, it will fail again |

The timeout is the difficult case. You do not know whether the payment was made. A retry is safe only if the operation is **idempotent**, which means that a second time has no further effect. For a payment, send an **idempotency key**: the client creates a unique number for the order, and the server carries out each number only once.

### Retries multiply

Three services call each other in a chain, and each tries three times:

```python
for layers in (1, 2, 3, 4):
    print(f"{layers} layers with 3 attempts: {3 ** layers} requests at the bottom")
```

Output:
```text
1 layers with 3 attempts: 3 requests at the bottom
2 layers with 3 attempts: 9 requests at the bottom
3 layers with 3 attempts: 27 requests at the bottom
4 layers with 3 attempts: 81 requests at the bottom
```

The database at the bottom has a problem and now gets 27 times the load. This is a **retry storm**, and it can keep a system down after the original fault is gone. So retry in **one** layer only, usually the one directly above the failing call. And limit the total: a **retry budget** allows, for example, retries for at most 10 percent of the requests. In normal times this is plenty. In an outage it prevents the storm.

### Backoff and jitter

If you try again at once, the other side is still sick. Wait longer after each attempt. This is **exponential backoff**: 0.1, 0.2, 0.4 seconds, up to a maximum.

There is one more problem. A thousand clients failed at the same moment, so they all wait equally long and come back together, again and again. So add chance: each waits a random time between zero and the calculated value. This is **jitter**.

```python
import random
import time


def call_with_retry(call, attempts=4, base=0.1, longest=2.0):
    for attempt in range(attempts):
        try:
            return call()
        except ConnectionError:
            if attempt == attempts - 1:
                raise
            limit = min(longest, base * 2 ** attempt)
            time.sleep(random.uniform(0, limit))


answers = iter([ConnectionError(), ConnectionError(), "paid"])


def flaky():
    answer = next(answers)
    if isinstance(answer, Exception):
        raise answer
    return answer


print(call_with_retry(flaky))
```

Output:
```text
paid
```

The function catches only the error that is worth a retry. After the last attempt, it lets the error go up, so the caller learns about it.

### Exercise

A shop calls a tax service. Its p99.9 is 180 milliseconds. The shop has promised users an answer within 2 seconds, and its own work needs 400 milliseconds. Choose the timeout, the number of attempts and the pauses, and check the sum.

### Solution

A timeout of 400 milliseconds leaves room above 180. Two retries with pauses of at most 100 and 200 milliseconds give in the worst case 3 * 400 + 100 + 200 = 1500 milliseconds. Together with 400 of own work, this is 1900, just below the promise. If the service is still not available, the shop needs another answer, for example the last known tax rate, which is the subject of the next lesson.

### Key points

- Every network call needs a timeout, chosen from measured durations.
- The caller waits longer than the called side, or passes on a deadline.
- Retry only accidental failures, only idempotent operations, and only in one layer.
- Exponential backoff with jitter spreads the attempts, and a retry budget limits them.

### Questions

Question: Why do you need jitter in addition to exponential backoff?
Answer: Clients that failed at the same time would wait the same time and come back together, so the load arrives in waves. A random part spreads them. The service gets a steady stream and can recover.

Question: A payment call timed out. Can you simply try again?
Answer: Not without protection, because the payment may have succeeded and only the answer was lost. I send the same idempotency key with each attempt, so the provider carries it out once and returns the stored result for the second attempt. Without such a key, I ask for the status first.

Question: What is a retry storm, and how do you prevent it?
Answer: Many clients and several layers retry during a fault, so the weak service gets a multiple of its normal load and cannot recover. I retry in one layer only, use backoff with jitter, limit retries with a budget, and stop calling with a circuit breaker.

Question: How do you choose a timeout?
Answer: From the measured distribution of durations: a bit above p99.9, so that healthy but slow calls succeed. Then I check that it fits into the time that the caller has, including retries. A default of 30 seconds is nearly always wrong for a request that a person is waiting for.

## Circuit breakers, bulkheads and graceful degradation
The recommendations service has been slow for ten minutes. Each page of the shop waits for its timeout, 800 milliseconds, and then goes on without it. That works, but every page is slow, for a part that nobody misses. The shop already **knows** that the call will fail. So why does it ask?

### Circuit breaker

A **circuit breaker** stands in front of a call and remembers the results. It has three states:

- **Closed**: calls go through. Failures are counted.
- **Open**: after too many failures, calls are refused at once, without asking. The other service gets a rest.
- **Half-open**: after some time, a few test calls go through. If they work, it closes. If not, it opens again.

```python
class CircuitBreaker:
    def __init__(self, limit=3, pause=10):
        self.limit, self.pause = limit, pause
        self.failures, self.opened_at = 0, None

    def call(self, function, now, fallback):
        if self.opened_at is not None and now - self.opened_at < self.pause:
            return fallback, "not asked"
        try:
            result = function()
        except ConnectionError:
            self.failures += 1
            if self.failures >= self.limit:
                self.opened_at = now
            return fallback, "failed"
        self.failures, self.opened_at = 0, None
        return result, "ok"


def service(now):
    if now < 15:
        raise ConnectionError
    return ["tea", "cups"]


breaker = CircuitBreaker()
for now in (0, 1, 2, 3, 9, 12, 18, 22, 23):
    print(now, *breaker.call(lambda: service(now), now, fallback=[]))
```

Output:
```text
0 [] failed
1 [] failed
2 [] failed
3 [] not asked
9 [] not asked
12 [] failed
18 [] not asked
22 ['tea', 'cups'] ok
23 ['tea', 'cups'] ok
```

At second 12, one test call fails, and the breaker opens for another ten seconds. At second 22, the test succeeds. The service was healthy from second 15, so the price of a breaker is some lost time after the recovery.

A real one uses the share of failures in a window, not a simple count, and it lets only a few test calls through at once. Use a finished library or the feature of your proxy or service mesh. And make the state visible in a metric. An open breaker that nobody notices is a silent outage of a function.

### Bulkhead

A ship is divided into chambers, so that one hole does not sink it. In software, a **bulkhead** limits how much one part may use. If all outgoing calls share one pool of 100 threads, one slow service soon holds all 100. Give each its own limit: 20 for recommendations, 50 for payment. If recommendations hang, 20 threads wait, and the rest works.

The same idea exists on many levels: separate connection pools, separate queues for important and unimportant work, separate servers for one very large customer. Groups of customers can each have a complete small copy of the system, called a **cell**. A fault then hits one cell and not everybody.

### Graceful degradation

What do users see when a part is missing? **Graceful degradation** means that the system offers less, but goes on working. Decide for each dependency:

| Missing part | Answer |
|---|---|
| recommendations | show nothing, or a fixed list of popular products |
| exchange rates | use the last known rate, if it is less than a day old |
| search | show the categories |
| reviews | hide the area |
| payment | keep the order and charge later, if the business accepts the risk |
| login | users who are logged in go on, new logins wait |

Two terms help in the design: a dependency is **hard** if nothing works without it, and **soft** if a fallback exists. Go through the list and ask for each hard one: must it be? Turning a hard dependency into a soft one often brings more than another server.

### Fallbacks need tests

A fallback that runs once a year usually does not work. Perhaps the cache of old rates was never filled, or the fallback needs the same database that has failed. A fallback that is more expensive than the normal way is dangerous: if the cache fails and all requests go to the database, the fallback kills the database. So:

- Keep it simple, and let it depend on as little as possible.
- Use it regularly: switch off the dependency in a test, or for 1 percent of requests.
- Count how often it is used, and alert if it is used for long.

Sometimes, an honest error is better than a wrong answer. An old price can cost money, and an old account balance can mislead. Ask the people who own the product.

### Exercise

A travel site shows on one page: flights (from an airline system), weather at the destination, the user's saved trips, and an advertisement. The page waits for all four. Classify the parts, and give a time limit and a fallback for each.

### Solution

- **Flights**: hard for this page. Limit 3 seconds, then a clear message with a button to try again. Prices must not come from an old cache without a note.
- **Weather**: soft. Limit 300 milliseconds, else hide the area. A cache of one hour is fine.
- **Saved trips**: soft. Limit 500 milliseconds, else show "Your trips cannot be loaded now", so nobody thinks they are deleted.
- **Advertisement**: soft. Load it after the page, without waiting.

Each call gets its own small pool. The page is then as slow as the flights, not as the slowest of four.

### Key points

- A circuit breaker stops calls that are known to fail and tests now and then whether the service is back.
- Bulkheads limit how much one dependency can use.
- For each dependency, decide whether it is hard or soft, and what users see without it.
- Test fallbacks regularly, and count their use.

### Questions

Question: What are the states of a circuit breaker?
Answer: Closed, where calls pass and failures are counted. Open, where calls are refused at once after too many failures. Half-open, where some test calls after a pause decide whether it closes or opens again. It protects the caller from waiting and gives the other service time to recover.

Question: What is the difference between a retry and a circuit breaker?
Answer: A retry assumes that the failure is short and accidental, so it tries again. A circuit breaker assumes that the service is down for a while and stops trying. They work together: a few retries for single failures, and the breaker for a longer fault.

Question: What is a bulkhead in software?
Answer: It separates resources so that one failing part cannot use them all, for example an own connection pool per dependency. If one service is slow, only its pool is full, and requests that do not need it are not affected.

Question: When is a fallback dangerous?
Answer: When it needs the same broken part, when it causes more load than the normal way, when it gives wrong data without a sign, or when it has never been tested. Then it turns a small fault into a large one or hides it.

## Overload and cascading failures
A system that can handle 1000 requests per second gets 1200. You would hope that it answers 1000 and refuses 200. Without preparation, it often answers none. This lesson explains why, and what to do.

### Why everything stops

Requests that cannot be handled wait in a queue. The queue grows, so each request waits longer. After a while, the waiting time is longer than the patience of the clients. They give up, but their requests stay in the queue. The server now works only on requests for which nobody is waiting any more:

```python
def simulate(capacity, arrivals, patience, longest_queue=None):
    queue, good_per_second = [], []
    for second in range(1, 61):
        for _ in range(arrivals):
            if longest_queue is None or len(queue) < longest_queue:
                queue.append(second)
        good = 0
        for _ in range(min(capacity, len(queue))):
            if second - queue.pop(0) <= patience:
                good += 1
        good_per_second.append(good)
    return [good_per_second[s - 1] for s in (1, 20, 40, 60)]


print("no limit:  ", simulate(100, 120, 5))
print("queue <300:", simulate(100, 120, 5, longest_queue=300))
```

Output:
```text
no limit:   [100, 100, 0, 0]
queue <300: [100, 100, 100, 100]
```

Capacity is 100 per second, 120 arrive, and clients wait at most 5 seconds. Without a limit, the useful work falls to **zero** after about half a minute, while the server is 100 percent busy. With a limit on the queue, it stays at 100. The rest is refused at once.

So the first rule is: **no queue without a limit.** The longest useful queue is the capacity per second times the patience.

### Load shedding

**Load shedding** means refusing work early and cheaply. An answer `503` with the header `Retry-After` in one millisecond is better for everyone than a timeout after 30 seconds. Choose what to refuse:

1. first work that nobody waits for, such as background jobs and preloading
2. then optional parts, such as recommendations
3. then new visitors, before those who are in the middle of paying

Health checks must always get through, or the load balancer removes healthy but busy servers and makes it worse.

**Rate limiting** is related: each client may send only a certain number of requests, whether the system is busy or not. It protects against one wild client. Load shedding protects against the sum of all. **Backpressure** means that a full system tells the sender to slow down, for example by not reading from a connection or a queue.

### The cascade

Three servers carry 900 requests per second, 300 each, and each can handle 400. One fails:

```text
3 servers:  300  300  300     fine
2 servers:  450  450          too much, both get slow
1 server:   900               fails at once
0 servers
```

This is a **cascading failure**: the failure of one part overloads the next. And the start is difficult too. The first server that comes back gets the load of all and dies again. Ways out during the incident:

- Reduce the traffic at the load balancer to a level that the servers can handle, for example 20 percent. Let caches fill, then increase step by step.
- Start all servers before the traffic returns.
- Switch off expensive functions.
- Stop retries of the clients, if you can.

Prevention begins with the arithmetic. With N servers, the rest must be able to carry the load when one is missing. In the example, 900 requests need at least three remaining servers of 400, so four in total.

### Failures that hold themselves up

Sometimes the original cause is gone, and the system still does not recover. The retries of the clients, or the empty cache, are enough to keep it overloaded. This is a **metastable failure**. More patience does not help. The load must first be reduced below the normal level.

A typical example is a cache. In normal times it answers 95 percent of the reads, and the database handles the other 5. When the cache is restarted, the database gets 20 times its normal load. Protect it: limit the parallel reads for the same key to one, fill the cache before the traffic comes, and test whether the system can start with an empty cache.

### Signs and settings

Watch the length of queues and the waiting time, not just the processor. Set the maximum number of parallel requests per server from a load test. Some servers choose it by themselves: they lower the limit when the latency rises.

### Exercise

A service has 5 servers, each good for 200 requests per second. The peak is 700. (a) What happens if one server fails? If two fail? (b) The queue of each server is unlimited, and clients wait 2 seconds. Which limit do you set for the queue?

### Solution

(a) With 4 servers, 700 / 4 = 175 each, which is fine. With 3 servers, it is 233, more than 200. The queues grow, and without a limit all three stop doing useful work after a while. So the service survives one failure, not two. If two must be survived, 6 servers are needed: 700 / 4 = 175.

(b) 200 requests per second times 2 seconds = 400 at most. Better is a smaller number, such as 200, because waiting time and work together must fit into 2 seconds.

### Key points

- Without a limit, an overloaded server works on requests that nobody waits for.
- Limit each queue, and refuse early with a cheap answer.
- After one failure, the remaining servers must be able to carry the peak.
- During a cascade, reduce the traffic first, then increase it step by step.
- Retries and empty caches can keep a system down after the cause is gone.

### Questions

Question: What is a cascading failure?
Answer: One part fails, its load moves to the others, they become overloaded and fail too, until nothing is left. Retries make it faster. I prevent it with spare capacity, load shedding and circuit breakers, and stop it by cutting traffic and bringing it back in steps.

Question: Why can a server at 100 percent load do no useful work?
Answer: Its queue is so long that every request waits longer than its client. When the server reaches it, the client has given up, so the answer is worthless. A limit for the queue, and dropping requests whose deadline has passed, keep the useful work at the level of the capacity.

Question: What is the difference between rate limiting and load shedding?
Answer: Rate limiting gives each client a fixed allowance, independent of the state of the system. Load shedding looks at the state of the system and refuses work when it is overloaded, ideally the least important first. Usually both are needed.

Question: After an outage, the servers crash again as soon as they start. What do you do?
Answer: The full load hits the first servers with empty caches. I block or reduce traffic at the load balancer, start all servers, let them warm up, and then let in 10, 25, 50 and 100 percent, watching latency at each step.

## Redundancy and failure domains
"We have two servers, so we are safe." Then the power fails, and both stand in the same rack. Doubling a part helps only if the two do not fail for the same reason.

### Parts in a row and side by side

If a request needs **all** parts, their availabilities are multiplied. If **one of several** equal parts is enough, their chances of failure are multiplied:

```python
def all_needed(*parts):
    result = 1
    for part in parts:
        result *= part
    return result


def one_is_enough(part, copies):
    return 1 - (1 - part) ** copies


print(f"five parts with 99.9% in a row: {all_needed(*[0.999] * 5):.2%}")
print(f"two copies with 99%: {one_is_enough(0.99, 2):.2%}")
print(f"three copies with 99%: {one_is_enough(0.99, 3):.4%}")
```

Output:
```text
five parts with 99.9% in a row: 99.50%
two copies with 99%: 99.99%
three copies with 99%: 99.9999%
```

Two lessons. A long chain of good parts is worse than each of them. And copies help enormously, **if they fail independently**. In reality they never do completely. All copies run the same program with the same error, get the same wrong configuration, and use the same DNS. So treat the third number as an upper limit, not as a promise.

### Failure domains

A **failure domain** is everything that fails together:

| Domain | Fails through | Protection |
|---|---|---|
| process | a crash | several processes |
| server | hardware, kernel | several servers |
| rack or zone | power, network, cooling | several **availability zones** |
| region | large events, errors of the provider | several regions |
| software version | an error in the code | gradual release |
| configuration | a wrong setting for all | gradual rollout, cells |
| provider or account | locked account, global fault | second provider, for few cases |

The lower rows matter more than people think. Zones protect against power failures. But most outages come from changes, and those reach all zones at the same time. So a gradual release is a kind of redundancy as well.

### How many copies?

**N + 1** means: N servers carry the load, and one more is there. **N + 2** allows one failure while another server is being updated. With three zones, plan so that two can carry everything. If one zone fails, each of the others goes from a third of the load to a half. So each must normally be used for at most two thirds of its capacity.

### Active and passive

- **Active-active**: all copies work all the time. A failure means less capacity, and nobody has to switch. You know every day that each copy works.
- **Active-passive**: the second waits. It is simpler for databases, because only one accepts writes. But the switch, the **failover**, must work, and it is needed rarely. An untested failover is a hope.

An automatic failover has a danger. If the connection between the two breaks, each may think that the other is dead, and both accept writes. This **split brain** destroys data. So a majority must decide, which needs at least three voters, or a neutral third place.

### Several regions

A second region protects against rare, large events and costs a lot: double systems, copied data, more difficult operation. The copy of the data travels over a long distance, so either every write waits for it, or the last seconds are lost in a disaster. For most services, three zones in one region and a tested backup in another region are the better choice. Decide by the cost of an outage, not by feeling.

### Hidden common dependencies

Draw all things that both copies need: DNS, login, the certificate, the store for secrets, the image registry, the build system, the chat in which you organize the repair. A classic case: the tool for the failover runs in the region that has failed. Ask for each part: "If this is gone, can we still work, and can we still repair?"

Prefer a system that goes on working with what it has. If the control system is dead, the servers should keep serving with their last known configuration. This is called **static stability**.

### Exercise

A service runs in two zones with four servers each. Each server can handle 100 requests per second, and the peak is 600. All use one database in zone A with a replica in zone B, and the switch is made by hand. Which failures does the service survive? What do you improve first?

### Solution

A server fails: 7 * 100 = 700, enough. Zone B fails: 400 are left, but 600 are needed, so there is an overload. Zone A fails: the same, and the database is gone until somebody switches by hand.

First improvement: capacity, so that one zone can carry the peak, six servers per zone, or better three zones with three servers each, where two zones give 600. Second: a tested, automatic failover of the database with a third voter in the third zone. Load shedding helps until both are done.

### Key points

- Parts that are all needed multiply their availability, so long chains are weak.
- Copies help only as far as they fail independently, and software and configuration fail together.
- Plan the capacity for the loss of the largest failure domain that you want to survive.
- A failover needs a majority to avoid split brain, and regular practice.
- Search for common dependencies, also of the repair itself.

### Questions

Question: Two servers with 99 percent each give 99.99 percent together. Why is reality worse?
Answer: The calculation assumes independent failures. Both servers run the same software and configuration, use the same network and get changes at the same time, so many failures hit both. Also the switch between them can fail.

Question: What is split brain, and how do you avoid it?
Answer: The connection between two nodes breaks, and each takes the role of the leader, so both accept writes and the data drifts apart. A decision by majority with at least three voters avoids it, because only one side can have the majority. In addition, the old leader is cut off before the new one starts.

Question: Do you need several regions?
Answer: Only if the cost of a regional outage justifies double systems and more complexity. For many services, three zones and a tested restore in another region are enough. I would first remove more frequent causes, such as risky releases and configuration changes.

Question: How much of its capacity may each of three zones use, if one may fail?
Answer: At most two thirds. When one zone is lost, the other two each take half of the total instead of a third, which is one and a half times as much. With two thirds as the normal use, they are then exactly full, so in practice I plan a bit less.

## Capacity planning and load testing
On the day of the big sale, the shop has five times the normal traffic and fails after ten minutes. Everyone knew the date for months. **Capacity planning** answers in advance: how much can the system carry, how much will be needed, and what is the first thing that breaks?

### How much can one server do?

Guess with a simple law, then measure. **Little's law** says:

```text
requests in the system = requests per second * seconds per request
```

With 200 requests per second of 0.25 seconds each, 50 requests are being handled at any moment. If your server has 40 worker threads, that cannot work.

The second important fact: waiting time does not grow evenly with the load. In a simple model with random arrivals, a request with 50 milliseconds of work needs on average:

```python
work = 50
for used in (0.5, 0.7, 0.8, 0.9, 0.95, 0.99):
    print(f"{used:.0%} busy: {work / (1 - used):.0f} ms")
```

Output:
```text
50% busy: 100 ms
70% busy: 167 ms
80% busy: 250 ms
90% busy: 500 ms
95% busy: 1000 ms
99% busy: 5000 ms
```

Real systems with several workers behave better, but the shape is the same. From about 80 percent, small additional load makes everything slow. So plan for 60 to 70 percent at the peak. The rest is no waste. It pays for failures and surprises.

### Load tests

A **load test** sends artificial traffic. There are several kinds:

| Test | Question |
|---|---|
| load | does it reach the targets at the expected peak? |
| stress | where does it break, and how? |
| spike | what happens with a sudden rise? |
| soak | is it still well after 12 hours? This finds leaks |

Rules for a test that tells the truth:

- Use realistic requests: the right mix, different products and users. A test that always asks for the same product tests the cache.
- Use an amount of data like that in production. A query is fast on a small table.
- Keep the **rate** of arrivals fixed. Many tools wait for an answer before they send the next request. When the system gets slow, they send less and hide the problem.
- Watch percentiles and errors, not the average.
- Test in a separate environment of the same size, or carefully in production at a quiet hour, with a stop button.

At the end, you know two things: the limit per server, and what sets it. If it is the number of database connections, more web servers do not help. They make it worse.

### Looking ahead

Demand has three parts: the growth, the rhythm of days, weeks and seasons, and events such as a campaign. Ask the marketing department. This is cheaper than any forecast model.

```python
import math

peak_now, growth, event = 900, 1.4, 2.5
per_server, max_use, spare = 200, 0.65, 2
peak = peak_now * growth * event
servers = math.ceil(peak / (per_server * max_use)) + spare
print(peak, servers)
```

Output:
```text
3150.0 27
```

900 requests per second today, 40 percent growth until the event, a factor of 2.5 for the event. With 200 per server at 65 percent use, plus two in reserve, 27 servers are needed.

Remember the limits that nobody sees: quotas of the cloud account, addresses in the network, connections of the database, licenses, and the allowed rate at partners. A quota increase can take days.

### Automatic scaling

**Autoscaling** adds servers when the load rises. It saves money, and it has limits:

- It reacts **after** the rise, and a new server needs minutes. For a spike, that is too late. Before a known event, scale by schedule.
- Choose the signal well. For work that waits for others, the processor stays quiet, and the length of the queue is better.
- Set a maximum. Without one, a wild client costs a fortune, or the database dies from the connections of 300 servers.
- Scale down slowly, to avoid going up and down all the time.

### Costs

Reliability and money are connected, and the same measurements serve both. If the bill must fall, go in this order: things without any use, such as old test systems and unattached disks. Then servers whose peak is below 30 percent. Then work that can wait, on cheaper machines. Then logs and metrics that nobody reads. Check the objectives before and after each step. Do not cut backups, the second person who can repair the system, or the reserve for a zone failure, and write down which reserve is for what.

### Exercise

An API has 8 servers. In the load test, one server reached 150 requests per second before p99 passed the target. The present peak is 600 per second, and grows 10 percent per month. Two servers may fail. In how many months do you need more?

### Solution

```python
capacity = (8 - 2) * 150
peak, months = 600, 0
while peak <= capacity:
    months += 1
    peak *= 1.10
print(capacity, months, round(peak))
```

Output:
```text
900 5 966
```

With two servers missing, 900 per second are possible. The peak passes this in month 5. Because 150 is already the edge for the target, start in month 3 at the latest. And test the database before, because it may be the next limit.

### Key points

- Requests in the system are the rate times the duration.
- Above about 80 percent use, waiting times rise steeply, so plan for less.
- A load test needs realistic data and a fixed arrival rate, and shows the first limit.
- Plan with growth, rhythm and known events, plus the loss of servers.
- Autoscaling reacts late, so scale in advance for known peaks.

### Questions

Question: How do you find out how many servers you need?
Answer: I measure in a load test how many requests one server handles while it meets the latency target. Then I divide the expected peak, including growth and events, by about two thirds of that value, and add servers for failures. I also check shared limits such as the database.

Question: Why should a system not run at 95 percent utilization?
Answer: Waiting time grows steeply near full use, so small variations lead to long delays. There is also no room for a failed server or a peak. 60 to 70 percent at the peak is a common goal for services with waiting users.

Question: Your load test shows good results, but production is slow with the same load. What could be different?
Answer: The test may use too little data, the same few requests that all hit the cache, no background jobs, or a tool that slows down with the system. Also network, neighbors and database size differ. I compare the mix of requests and the hit rate of caches first.

Question: Does autoscaling replace capacity planning?
Answer: No. It reacts with a delay, needs quotas and a healthy database, and cannot help with sudden spikes. I still need to know the limit per server, the maximum, and the shared bottlenecks. For known events, I scale in advance.

Question: What would you refuse to save money on?
Answer: On tested backups, on the capacity that is needed when a zone fails, and on having more than one person who can repair the system. They seem useless on quiet days, and without them a single event can become very expensive. I would rather look for unused resources and oversized logs.

## Backups, recovery and data that must not be lost
A crashed server is annoying. Lost data can end a company. And copies do not protect you here: if somebody runs `DELETE` without a condition, all replicas delete obediently within a second. **Replication is not a backup.**

### Two questions for the business

- **Recovery point objective**, RPO: how much data may be lost? "At most 5 minutes of orders."
- **Recovery time objective**, RTO: how long may the recovery take? "The shop is back after 2 hours."

They are different. A nightly backup has an RPO of up to 24 hours, even if the restore takes only ten minutes. Give each kind of data its own values: orders need other ones than the search index, which can be built again.

### What threatens data

| Danger | Replica helps | Backup helps |
|---|---|---|
| disk or server fails | yes | yes, slowly |
| zone or region fails | if it is elsewhere | if it is elsewhere |
| a person deletes a table | no | yes |
| an error in the program writes wrong values for days | no | only if old backups exist |
| an attacker encrypts everything | no | only if the attacker cannot reach the backup |
| the cloud account is locked | no | only in another account |

A good simple rule is **3-2-1**: three copies, on two kinds of storage, one of them in another place. Add today: one copy that cannot be changed or deleted for a fixed time, even by administrators.

### Ways for databases

- A **logical dump** writes the content as SQL or data. It is portable and slow for large databases.
- A **snapshot** of the disk is fast, but must be consistent.
- **Point-in-time recovery** combines a full copy with the continuous log of all changes. You can go back to any moment, for example to 14:02:59, one second before the mistake. The RPO shrinks to minutes or seconds.

### Only a restore counts

Many teams found out in the emergency that their backup was empty, encrypted with a lost key, or needed 19 hours to load. So test automatically: every week, load the newest backup into an empty system, check it, and measure the time.

```python
def check_restore(expected, restored, newest_minutes, rpo_minutes):
    problems = []
    for table, rows in expected.items():
        found = restored.get(table, 0)
        if found < rows * 0.99:
            problems.append(f"{table}: {found} of about {rows} rows")
    if newest_minutes > rpo_minutes:
        problems.append(f"newest record is {newest_minutes} minutes old")
    return problems or ["ok"]


expected = {"orders": 120_000, "customers": 30_000}
print(check_restore(expected, {"orders": 119_950, "customers": 30_000}, 4, 5))
print(check_restore(expected, {"orders": 119_950}, 55, 5))
```

Output:
```text
['ok']
['customers: 0 of about 30000 rows', 'newest record is 55 minutes old']
```

Alert on the **age of the last successful restore test**, not on "the backup job ended without an error".

### Protection before the backup

Restoring is the last way out. Smaller layers catch most mistakes:

- **Soft delete**: mark data as deleted, and remove it after 30 days. An "undo" is then a small command.
- Rights: applications may not drop tables, and people do not work with administrator rights every day.
- Checks for corruption: compare sums between systems regularly, for example orders with payments. An error that is found after one hour is easy. After three weeks it is terrible.
- Dangerous commands show what they will change before they do it.

### The disaster plan

**Disaster recovery** is more than data. Write down the order: network, login, secrets, database, services, DNS. Who decides? Where is the plan, if the wiki is dead? Practice it once a year on empty systems. The first practice always finds something, such as a password that only the old system knows.

| Way | RTO | Costs |
|---|---|---|
| backup and restore elsewhere | hours to days | low |
| small copy that is always ready (pilot light) | tens of minutes to hours | medium |
| smaller running copy (warm standby) | minutes | higher |
| both places active | seconds to minutes | highest |

### Exercise

At 15:20, somebody notices that a script has been setting wrong prices for some products since 15:05. The database has 2 TB, a full copy from the night and a continuous log. New orders arrive all the time. Do you restore the whole database to 15:04? Describe a better way.

### Solution

A complete restore would delete all orders since 15:04 and take hours. Better:

1. Stop the script, and stop the sale of affected products or switch to a maintenance message for them.
2. Restore the copy with the log to 15:04 into a **second** system.
3. Read the table with the prices from there, and correct only the wrong rows in the live database, after a look at the differences.
4. Find the orders between 15:05 and the correction, and let the business decide what happens to them.

Later: price changes are checked for unusual jumps, and the table keeps old values, so that the next correction is a single command.

### Key points

- Replicas copy mistakes too, so they do not replace backups.
- RPO is the accepted loss of data, RTO the accepted time until the recovery.
- Keep a copy in another place and account that nobody can change.
- A backup counts only after a tested restore, with the time measured.
- Often you restore beside the live system and copy back only what is needed.

### Questions

Question: What is the difference between RPO and RTO?
Answer: RPO is the largest acceptable loss of data, measured as time, for example five minutes. RTO is the longest acceptable duration until the service works again. The RPO decides how often I save or replicate, and the RTO decides how the recovery is built.

Question: We have three replicas. Do we still need backups?
Answer: Yes. Replicas protect against failing hardware. A wrong DELETE, a program error or an attacker changes all replicas at once. Only an older, separate copy that cannot be changed helps then.

Question: How do you know that your backups work?
Answer: By restoring them regularly and automatically into an empty system, checking the content, and measuring the duration. I alert on the age of the last successful restore. A green backup job alone proves nothing.

Question: Somebody deleted important rows an hour ago. What do you do?
Answer: I stop further harm, then use point-in-time recovery to build a second database at the moment before the deletion. From there I copy the missing rows back into the live database. Restoring the live system itself would lose everything that was written since.

## Chaos testing: finding weak points on purpose
On paper, your system survives the loss of a server, a slow database and a missing cache. Is it true? You can wait for the answer until a night in December, or ask the question on a Tuesday at ten in the morning, when everybody is awake. The second is **chaos testing**, also called chaos engineering.

### An experiment, not destruction

The name is misleading. A good test is a careful experiment:

1. **Normal state.** Choose a number that shows health, such as orders per minute or the share of good requests.
2. **Guess.** "If one of three cache nodes disappears, the share of good requests stays above 99.9 percent, and p95 stays below 400 milliseconds."
3. **Limit.** Decide who can be hit: one server, 1 percent of the users, ten minutes. This is the **blast radius**.
4. **Stop.** Fix a condition for ending, and a button that ends it at once.
5. **Do it, and watch.**
6. **Learn.** The guess was right: more trust. It was wrong: you found a fault cheaply. Repair it, and repeat the test.

If you already know that the system will fail, do not run the experiment. Repair it first.

### What to try

| Disturbance | Question |
|---|---|
| stop a process or server | does the load balancer notice, and how many requests are lost? |
| add 500 ms of delay to a call | do timeouts and breakers work? |
| let a dependency return errors | does the fallback work, or are there retries without end? |
| fill the disk, use up memory | is there an alert, and does the service refuse cleanly? |
| cut off a zone | do the others carry the load? |
| stop DNS or the login service | what else fails that nobody expected? |
| move the clock, let a certificate expire | in the test system: who notices? |

Slowness is usually worse than a clean failure. A dead server is recognized quickly. A slow one keeps threads and connections busy everywhere. So always test delay too.

### A small example

You can begin in the code of a test, without any tool:

```python
class Unreliable:
    """Wraps a client and lets chosen calls fail."""

    def __init__(self, client, failing_calls):
        self.client, self.failing, self.count = client, set(failing_calls), 0

    def rate(self, currency):
        self.count += 1
        if self.count in self.failing:
            raise TimeoutError
        return self.client.rate(currency)


class RateClient:
    def rate(self, currency):
        return {"EUR": 0.9, "INR": 85.0}[currency]


def price(amount, currency, client, last_known):
    try:
        last_known[currency] = client.rate(currency)
    except TimeoutError:
        if currency not in last_known:
            return "not available"
    return round(amount * last_known[currency], 2)


client, known = Unreliable(RateClient(), failing_calls=[2, 3]), {}
for currency in ("EUR", "EUR", "INR", "INR"):
    print(currency, price(10, currency, client, known))
```

Output:
```text
EUR 9.0
EUR 9.0
INR not available
INR 850.0
```

The test shows that the fallback works for the euro. It also shows a gap: directly after a start, no last rate is known. So the program should load all rates at the start.

In a running system, tools can add delay or errors in the network, in a proxy or in the service mesh, and for Kubernetes there are projects that stop pods or cut connections according to a plan.

### Where: test or production?

Start in the test system. But some answers exist only in production, because only there are the real load, the real configuration and the real connections. Go there when the tests elsewhere are boring, in working hours, with a small share, and with the knowledge of everyone who could be called.

If the error budget is used up, wait. Experiments are paid from it.

### Game days

A **game day** tests people as well as machines. A small group prepares a fault. The team on call does not know which one, and works as in a real incident: roles, channel, runbooks. The interesting findings are often not technical: the phone list is old, the runbook names a command that no longer exists, only one person has the rights to switch the database.

### Exercise

Write an experiment plan for: "Our shop survives a failure of the recommendations service." Use the six steps.

### Solution

1. Normal state: 99.95 percent good requests, p95 of the product page 280 milliseconds, 40 orders per minute.
2. Guess: with 2 seconds of extra delay in every answer of recommendations, orders and good requests stay the same, and p95 of the page rises to at most 500 milliseconds, because the timeout is 200 and the breaker opens.
3. Limit: 1 percent of the users for ten minutes, on a weekday at 10:00.
4. Stop: at more than 0.5 percent errors in the test group, or a fall of the orders. A flag ends the experiment.
5. Watch: the dashboard for the test group next to all others, the state of the breaker, the number of busy threads.
6. Afterwards: write down the result. If it was right, repeat with 10 percent, then with complete failure instead of delay. Then let it run every month.

### Key points

- A chaos test is an experiment with a guess, a small blast radius and a stop button.
- Test delay as well as failure, because slow parts do more harm.
- Begin in the test system, and go to production in small steps and in working hours.
- Game days test people, runbooks and access rights.
- Do not test what you already know to be broken.

### Questions

Question: What is the purpose of chaos testing?
Answer: To check in a controlled way whether the system reacts to failures as designed. I state what I expect, cause a small, limited fault, and compare. The weaknesses are found when everybody is awake, not in a real outage.

Question: How do you run such a test safely in production?
Answer: I have tested it elsewhere before, limit it to a small share and a short time, tell the people on call, watch a number that shows the users' experience, and have a condition and a button to stop. I do not do it when the error budget is used up.

Question: Why is a slow dependency often worse than a dead one?
Answer: A dead one fails at once, so callers can go on. A slow one holds threads, connections and memory in every caller until their pools are empty, and then parts that do not need it fail as well. Timeouts, bulkheads and breakers are the protection, and the test shows whether they work.
