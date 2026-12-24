---
title: Reliable, observable and secure systems
level: advanced
---

## Failures: timeouts, retries, breakers and shedding load
In a system with a hundred machines, something is always broken. The question is not how to prevent every failure, but how to keep one failure from becoming a failure of everything. When a small problem moves from part to part until all stops, it is called a **cascading failure**.

A typical story: the recommendation service gets slow. The shop page calls it and waits. All threads of the shop wait. Now the checkout, which has nothing to do with recommendations, has no free thread. A side feature has stopped the sales.

### Timeouts

Each call to another machine needs a time limit. Without one, a request can wait for minutes and hold memory, a thread and a connection. Choose the limit from measurements: a little above the p99 of normal calls, not "30 seconds to be safe". Slow is worse than dead, because a dead service answers with an error at once.

Pass the remaining time on. If the user's request may take 2 seconds and 1.5 are gone, the next service should know that it has only half a second. Work that nobody waits for is wasted.

### Retries with growing pauses

A short network error is gone a moment later, so one more try helps. But retries also multiply load. Use **exponential backoff** with **jitter**: double the pause after each attempt and choose a random time up to that limit. Limit the number of attempts, and the share of retries in the whole traffic, for example 10%.

```python
import random


def pauses(attempts, base=0.1, limit=5.0, rng=random):
    return [rng.uniform(0, min(limit, base * 2 ** n)) for n in range(attempts)]


waits = pauses(8, rng=random.Random(4))
limits = [min(5.0, 0.1 * 2 ** n) for n in range(8)]
print("limits:", limits)
print("all inside:", all(wait <= top for wait, top in zip(waits, limits)))
```

Output:
```text
limits: [0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 5.0, 5.0]
all inside: True
```

### Circuit breakers

If the last 50 calls to a service have failed, the next one will probably fail too. A **circuit breaker** stops calling for a while. It has three states:

- **Closed**: calls pass, and failures are counted.
- **Open**: calls fail at once, without touching the network.
- **Half open**: after a pause, a few test calls may pass. If they work, the breaker closes. If not, it opens again.

```python
class Breaker:
    def __init__(self, limit, pause):
        self.limit, self.pause = limit, pause
        self.failures, self.opened_at = 0, None

    def call(self, action, now):
        if self.opened_at is not None and now - self.opened_at < self.pause:
            return "not called"
        try:
            result = action()
        except ConnectionError:
            self.failures += 1
            if self.failures >= self.limit:
                self.opened_at = now
            return "failed"
        self.failures, self.opened_at = 0, None
        return result


def broken():
    raise ConnectionError


breaker = Breaker(limit=2, pause=10)
print([breaker.call(broken, now) for now in (0, 1, 2, 3)])
print(breaker.call(lambda: "ok", 5), "/", breaker.call(lambda: "ok", 12))
```

Output:
```text
['failed', 'failed', 'not called', 'not called']
not called / ok
```

The breaker helps both sides. The caller answers quickly, and the sick service gets time to recover.

### Bulkheads and fallbacks

A **bulkhead** gives each dependency its own limited pool, for example 20 connections for recommendations. When they are all busy, only recommendations fail. A **fallback** is the answer without the missing part: popular products in place of personal ones, or an empty box. This is **graceful degradation**. Decide with the product owner what each page shows when a part is missing.

### Too much load

When more requests arrive than you can serve, you have three tools.

- **Rate limits** stop single clients that send too much. A later design covers them.
- **Backpressure** tells the sender to slow down: a full queue refuses new items, and the producer waits.
- **Load shedding** refuses some requests early with a 503, so that the others still work. Drop the least important first: analytics before search, search before checkout.

Without shedding, an overloaded server works on every request a little and finishes them after the client has given up. It is busy all the time and useful for nobody. Keep queues in front of servers short for this reason.

> Test failures on purpose. Stop a service in a test environment, add delay to its answers, and look at the page. A fallback that was never used usually does not work.

### Exercise

The checkout calls an address checker with p50 of 80 and p99 of 400 milliseconds. It has no timeout. Last week the checker hung, and the shop sold nothing for 40 minutes. List your changes.

### Solution

- A timeout of about 600 milliseconds, just above the p99.
- One retry at most, and only if time is left.
- A circuit breaker, so that a dead checker costs nothing.
- A fallback: accept the address, mark it "not checked" and check it later from a queue.
- An own connection pool with a limit for this service.
- An alarm on the share of fallbacks, because otherwise nobody notices that the check is off.

### Key points

- Every remote call has a timeout that comes from measured latency.
- Retry few times, with growing random pauses, and only what is safe to repeat.
- A breaker stops hopeless calls. A bulkhead keeps one slow part from using all resources.
- Under overload, refuse some requests early, and the least important first.
- Plan what users see when a part is missing.

### Questions

Question: Why is a slow dependency often worse than a dead one?
Answer: A dead one gives an error at once, and the caller can go on. A slow one holds threads, connections and memory of every caller, until these have no capacity for other work, and the slowness spreads. Timeouts turn slow into dead.

Question: What are the three states of a circuit breaker?
Answer: Closed lets calls pass and counts failures. Open refuses calls at once after too many failures. Half open lets a few test calls through after a pause, and closes again if they work.

Question: Why add a random part to retry pauses?
Answer: Clients that failed together would otherwise all come back at the same moments and create new peaks. Random pauses spread them, so that the service can recover.

Question: What is the difference between backpressure and load shedding?
Answer: Backpressure slows the producer, which works when you control it, such as an inner pipeline. Load shedding refuses requests, which you need when the senders are users that you cannot slow down. Both keep the system from accepting more than it can finish.

## Availability in numbers: redundancy and objectives
"It must always be up" is not a requirement that you can design for. A number is. **Availability** is the part of the time (or of the requests) for which the system works.

| Availability | Down per year | Down per month |
|---|---|---|
| 99% | 3.7 days | 7.3 hours |
| 99.9% | 8.8 hours | 44 minutes |
| 99.99% | 53 minutes | 4.4 minutes |
| 99.999% | 5.3 minutes | 26 seconds |

Each additional nine costs much more than the one before. At 99.99%, a person who must wake up, find a laptop and log in has already used the month. Repair must be automatic.

### Calculating with parts

If a request needs several parts **one after the other**, multiply their availability. Five parts with 99.9% each give 0.999^5, about 99.5%. If parts are **copies** and one is enough, multiply their chances to fail. Two copies with 99% each are both down in 0.01 * 0.01 of the time, so together they give 99.99%.

```python
from math import prod


def chain(*parts):
    return prod(parts)


def copies(part, count):
    return 1 - (1 - part) ** count


print(f"five parts in a row: {chain(*[0.999] * 5):.4%}")
print(f"two copies of 99%:   {copies(0.99, 2):.4%}")
site = chain(copies(0.99, 2), copies(0.995, 3), 0.999)
print(f"balancers, servers, one database: {site:.4%}")
```

Output:
```text
five parts in a row: 99.5010%
two copies of 99%:   99.9900%
balancers, servers, one database: 99.8900%
```

The last line shows the use of it: with redundant balancers and servers, the single database decides the result. That is where the next copy belongs.

The formula for copies is true only when failures are **independent**. Two servers on one power supply, with the same bug or the same wrong configuration, fail together. In real outages, a change made by people is a common cause, and it hits all copies at once. So put copies in different **availability zones** (separate buildings with their own power) and release changes in steps.

### Active and passive

- **Active-passive**: one works, one waits. Simple data rules, but the switch takes time, and the waiting one may turn out to be broken.
- **Active-active**: all work and share the load. You use all machines and test them every day. Each must be able to carry the load of a lost one, so with three zones, plan each zone for half of the total, not a third.

### SLI, SLO and SLA

- **SLI** (indicator): what you measure, such as "the part of requests that got a good answer within 300 milliseconds".
- **SLO** (objective): your target for it, such as 99.9% over 30 days.
- **SLA** (agreement): a contract with customers that says what you pay when you miss a level. It is looser than your own objective.

Measure as near to the user as possible. A server that says "I am fine" while the network in front of it is broken gives you a nice and useless number.

### The error budget

An SLO of 99.9% allows 0.1% errors. With 100 million requests in a month, that is 100,000 failed ones. This is your **error budget**. While some of it is left, the team may release often and take risks. When it is used up, work on reliability comes first. It ends the old fight between "faster" and "safer" with a number that both sides agreed to.

For alarms, look at how fast the budget is being used. If errors would use the whole month's budget in two days, wake someone. If they would use it in 25 days, a ticket is enough.

> Do not promise more than your users need or your dependencies give. If the payment provider offers 99.9%, your checkout cannot reach 99.99% without a second provider or a way to pay later.

### Exercise

A service has an SLO of 99.95% for 30 days. How many minutes of full outage does this allow? A release caused 100% errors for 9 minutes. What part of the budget is left?

### Solution

30 days have 43,200 minutes. 0.05% of that is 21.6 minutes. Nine minutes used about 42%, so about 58% is left, or 12.6 minutes. One more such release still fits, but two do not. That is a good moment to add automatic rollback, which would have ended the outage after a minute or two.

### Key points

- 99.9% allows about 44 minutes of outage a month, and 99.99% about 4.
- Parts in a row multiply availability. Independent copies multiply the chance of failure.
- Copies that share power, code or configuration are not independent.
- An SLI is measured, an SLO is the target, and an SLA is the contract.
- The error budget decides between new features and reliability work.

### Questions

Question: Your service calls three others, each available 99.9%. What is the best availability you can reach?
Answer: If all three are needed for each request, about 99.7%, before your own failures. You can do better only by making some calls optional with a fallback, by caching their answers, or by moving them out of the request into a queue.

Question: What is an error budget, and how is it used?
Answer: It is the amount of failure that the objective allows, for example 0.1% of requests in 30 days. While it lasts, the team can release quickly. When it is used up, the team stops risky changes and works on reliability until the service is back within the target.

Question: Why is "two servers with 99% give 99.99%" often too optimistic?
Answer: It assumes that they fail independently. Servers often share power, network, code and configuration, so one bad release or one network error stops both. Separate zones and releases in steps make the assumption more true.

Question: What is the difference between an SLO and an SLA?
Answer: The SLO is an internal target that guides the team. The SLA is a contract with consequences such as credits. The SLO is stricter, so that you notice and act before you break the contract.

## Observability: logs, metrics and traces
At 3 in the morning, an alarm says "checkout errors 8%". You have 40 services. Which one is it, and since when? **Observability** means that you can answer new questions about the inside of the system from what it sends out, without adding code first. There are three classic signals.

| Signal | What it is | Answers | Cost |
|---|---|---|---|
| Metric | a number over time | is something wrong, since when | low and steady |
| Trace | the path of one request | where is the time lost | medium, so take a sample |
| Log | a record of one event | what exactly happened | grows with traffic |

You move from one to the next: a metric raises the alarm, a trace shows the service, and its logs show the reason.

### Metrics

There are three basic types. A **counter** only goes up, such as the number of requests, and you look at its rate. A **gauge** goes up and down, such as free memory. A **histogram** counts how many values fall into ranges, and from it you can calculate percentiles.

Two lists help you to choose what to measure. For each service, watch **rate, errors and duration**. For each resource, such as a disk or a pool, watch **use, waiting and errors**.

Percentiles cannot be averaged. If server A has a p99 of 100 milliseconds and B of 900, the p99 of both is not 500. Add the histograms of both, and then calculate:

```python
LIMITS = [50, 100, 250, 500, 1000]
server_a = [900, 80, 15, 4, 1]
server_b = [10, 20, 30, 35, 5]


def p(counts, percent):
    needed = sum(counts) * percent / 100
    seen = 0
    for limit, count in zip(LIMITS, counts):
        seen += count
        if seen >= needed:
            return limit


both = [a + b for a, b in zip(server_a, server_b)]
print("p99 per server:", p(server_a, 99), p(server_b, 99))
print("p99 of both:", p(both, 99))
print("p50 of both:", p(both, 50))
```

Output:
```text
p99 per server: 250 1000
p99 of both: 500
p50 of both: 50
```

A label on a metric, such as `status` or `region`, creates one time series per value. Never use a user id or a full address as a label. A million users would create a million series and break the metric store. This number is called **cardinality**.

### Logs

Write logs as structured data, not as sentences, so that machines can filter them:

```json
{
  "time": "2026-05-01T10:00:00.120Z",
  "level": "error",
  "service": "checkout",
  "trace_id": "4f1c",
  "event": "payment_refused",
  "order_id": 7,
  "reason": "card_expired"
}
```

Send them to a central place, because the machine may be gone tomorrow. Never log passwords, tokens or card numbers. Decide how long to keep each kind, since logs are often among the largest costs. Keep all errors, and only a part of the lines for successful requests.

### Traces

A request gets a **trace id** at the entrance. Each service passes it on in a header and records **spans**: a name, a start, a duration and the parent span. Put together, they make a picture of the request.

```text
GET /checkout              |==============================| 620 ms
  cart service             |==|                              40 ms
  price service               |====|                         90 ms
  payment service                  |=====================|  470 ms
    call to provider                |===================|   440 ms
```

You see at once that work on the cart is useless. Storing each trace is too expensive, so systems keep a sample. **Head sampling** decides at the start, for example 1%. **Tail sampling** decides at the end and can keep all slow and failed ones, but it must hold every trace for a moment.

Queues break the chain unless you put the trace id into the message. Do that.

### Alarms that people respect

Alarm on what users feel: errors and latency against your objective. Do not wake a person because a processor is at 90%, if all answers are fast. Each alarm needs an action that a person must take now, and a link to a page that says what to check first. An alarm that is ignored three times should be fixed or removed.

After an incident, write down what happened without blaming a person. Ask why the system allowed the mistake and what would have shown it earlier.

> A dashboard with 60 graphs helps nobody at night. Make one overview per service: rate, errors, duration, and the state of its dependencies.

### Exercise

Latency at p99 rose from 300 milliseconds to 4 seconds, while p50 did not change. Errors are normal. How do you find the cause?

### Solution

The typical request is fine, so look for a special group. Divide the metric by region, endpoint and version. Suppose only `/search` is slow. Open some slow traces. Suppose the time is in one database call, always for the same shard. Then look at this shard: waiting locks, a full scan after a release, or one very large customer. The logs with the trace id show the customer. Each step cuts the area, and nobody has to guess.

### Key points

- Metrics show that something is wrong, traces show where, and logs show why.
- Watch rate, errors and duration for each service.
- Merge histograms, and never average percentiles.
- Keep label values few. User ids belong in logs and traces.
- Alarm on what users feel, and only when someone must act.

### Questions

Question: What is the difference between a metric, a log and a trace?
Answer: A metric is a number over time and is cheap, so it is good for alarms. A trace follows one request through all services and shows where time goes. A log records a single event in detail. Together they lead from the alarm to the place and the reason.

Question: Why can you not average the p99 of ten servers?
Answer: A percentile depends on the whole distribution and on the number of requests of each server. The average of percentiles is no percentile of anything. Keep histograms, add their counts and calculate the percentile from the sum.

Question: What is high cardinality, and why is it a problem for metrics?
Answer: It means that a label has very many different values, such as user ids. Each value creates its own time series, so memory and cost grow out of control. Put such details into logs or traces.

Question: What makes a good alarm?
Answer: It shows a problem that users feel, it needs a person to act now, and it says where to start. Causes such as high processor use are useful on a dashboard, but should not wake people if the service still meets its objective.

## Security in a system design
Security is not a box that you add at the end. In a design discussion, spend a few minutes on it for each path of data: who calls, may they do this, and what happens if this part is taken over?

### Who are you, and may you do this?

**Authentication** finds out who the caller is. **Authorization** decides what the caller may do. They fail in different ways. Many real holes are in the second: a user is logged in correctly, calls `/invoices/1002` instead of `/invoices/1001`, and sees the invoice of someone else. Check the owner of each object on the server, on each request.

There are two common ways to remember a login:

| Point | Server session | Signed token |
|---|---|---|
| Content | random id, data in a store | user id, rights and end time, signed |
| Check | one lookup | check the signature, no lookup |
| Log out at once | delete the entry | hard, valid until its end |
| Size | small | larger, sent each time |

A signed token (often a **JWT**) can be read by everyone who has it. It is signed, not encrypted. So put no secrets in it. Let it live for a few minutes, and use a longer **refresh token**, which is stored on the server and can be cancelled, to get a new one.

```python
import base64
import hashlib
import hmac
import json

KEY = b"demo-only"


def encode(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def sign(body):
    return encode(hmac.new(KEY, body.encode(), hashlib.sha256).digest())


def make_token(claims):
    body = encode(json.dumps(claims).encode())
    return body + "." + sign(body)


def check(token, now):
    body, signature = token.split(".")
    if not hmac.compare_digest(sign(body), signature):
        return "bad signature"
    claims = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    return claims["user"] if now < claims["ends"] else "ended"


token = make_token({"user": "mina", "ends": 100})
print(check(token, 50), "/", check(token, 200))
print(check("x" + token, 50))
```

Output:
```text
mina / ended
bad signature
```

Use a proven library in real code. This program only shows the idea.

To let another application act for a user, use **OAuth 2.0**: the user logs in at the owner of the data, agrees to certain rights, and the application gets a limited token. It never sees the password. **OpenID Connect** adds a login on top of it.

### Protecting data

- **On the way**: use TLS everywhere, also between your own services.
- **At rest**: encrypt disks and backups. This protects against stolen disks, not against a bug in your application, which reads the data in clear form.
- **Passwords**: never encrypt them, hash them with a slow function that is made for passwords, such as Argon2 or bcrypt, with a random salt per user.
- **Keys and secrets**: keep them in a secret store, not in code. Change them regularly, and make the change easy.
- **Less is safer**: data that you do not collect cannot be stolen. Give an end date to everything personal. For card numbers, let a payment provider store them and keep only its token.

### Limiting the damage

Assume that one part will be taken over. **Least privilege** means that each service has only the rights that it needs. The picture service must not be able to read payments. Put databases in a private network with no public address. Do not trust a call only because it comes from inside: services should prove who they are, for example with certificates on both sides (**mutual TLS**).

### Common attacks and the answers

| Attack | What happens | Answer |
|---|---|---|
| SQL injection | input becomes part of a query | parameters, never text joining |
| Cross-site scripting | input runs as script in a page | escape output, content security policy |
| Cross-site request forgery | another site uses the user's cookie | SameSite cookies, a token per form |
| Guessing passwords | many attempts | limits per account and address, second factor |
| Server-side request forgery | your server fetches an inner address | allow list for targets, separate network |
| Denial of service | too many requests | CDN, rate limits, cheap checks first |

### Knowing what happened

Write an **audit log** for important actions: who, what, when, from where. Only adding is allowed, and the services that write to it cannot change it. Raise an alarm for strange patterns, such as one support account that opens 5,000 customers in an hour.

> In an interview, tie security to the design: "Uploads go to a private bucket through a presigned URL, and the worker that opens these files has no access to the database of users." This is stronger than a list of words.

### Exercise

A document service has the call `GET /documents/{id}/download`. Name four security points in the design of this one call.

### Solution

- Check the token, then check that this user may read this document. Being logged in is not enough.
- Use random ids that cannot be guessed, as a second barrier and not in place of the check.
- Return a presigned URL that is valid for a minute, so that the link is useless when it is shared later.
- Write the download to the audit log, and limit the number of downloads per user and hour.

### Key points

- Authentication says who you are, and authorization says what you may do. Check the second for each object.
- Signed tokens are fast to check and hard to cancel, so keep their life short.
- Hash passwords with a slow function and a salt.
- Give each service the smallest rights, and do not trust the inner network.
- Do not store what you do not need.

### Questions

Question: What is the difference between a session id and a JWT?
Answer: A session id is a random value that points to data on the server, so it can be cancelled at once but needs a lookup. A JWT carries signed data and is checked without a lookup, but it stays valid until it ends. So use short times with refresh tokens.

Question: Why must passwords be hashed with a slow function?
Answer: If the table is stolen, attackers try billions of guesses. A fast hash lets them test very many per second. A slow function with a salt per user makes each guess expensive and prevents work on all users at once.

Question: A user changes the id in an address and sees another person's order. What is missing?
Answer: Authorization on the object. The server checked only that the user is logged in. Each access must also check that the order belongs to this user, best inside the query itself.

Question: What does least privilege mean for services?
Answer: Each service gets only the rights and network paths that its job needs, with its own identity. If it is taken over, the attacker can reach only a small part. A shared administrator account for all services would open everything.
