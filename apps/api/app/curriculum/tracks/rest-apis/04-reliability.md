---
title: Reliability and speed
level: intermediate
---

## Timeouts, retries and idempotency keys
A client sends a payment. Ten seconds later there is still no answer. Did the payment happen? There are three possibilities: the request never arrived, the server is still working, or the work is done and the answer got lost. From outside they look the same. This lesson is about being right in all three.

### Retrying safely

The client's part has four rules.

1. **Set a timeout.** Waiting forever is not an option.
2. **Repeat only what may be repeated.** GET, PUT and DELETE are idempotent. POST is not, without the help that follows below.
3. **Repeat only when it can help.** After a lost connection, a timeout, 429, 502, 503 or 504. After 400 or 422, the same request fails again.
4. **Wait longer each time, with some chance in it.** This is **exponential backoff with jitter**.

Why the chance? If a server stops for a moment, a thousand clients fail in the same second. If all wait exactly one second, they come back in the same second and knock it over again. A random part spreads them.

```python
import random


def waits(attempts, base=0.5, limit=8.0, chance=random.random):
    for attempt in range(attempts):
        yield round(chance() * min(limit, base * 2**attempt), 2)


print("highest:", list(waits(6, chance=lambda: 1.0)))
print("lucky:  ", list(waits(6, chance=lambda: 0.1)))
```

Output:
```text
highest: [0.5, 1.0, 2.0, 4.0, 8.0, 8.0]
lucky:   [0.05, 0.1, 0.2, 0.4, 0.8, 0.8]
```

If the server sends `Retry-After`, that value counts and not your own.

Also limit the retries as a whole. If service A calls B, and B calls C, and each tries three times, one click can cause 27 calls to C, just when C is in trouble. Retry at one level only.

### Idempotency keys

To make a POST repeatable, the client creates a unique key for **the action**, usually a UUID, and sends the same key with each attempt:

```http
POST /v1/payments HTTP/1.1
Idempotency-Key: 0b5e6c1e-3d0f-4b7a-9f52-7a1d2c9be001
Content-Type: application/json

{"order_id": "17", "amount": "24.90", "currency": "EUR"}
```

The server stores the key with the result. If the key comes again, it returns the stored result and does nothing else.

```python
import json
import sqlite3

db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("CREATE TABLE payments (id INTEGER PRIMARY KEY, amount TEXT)")
db.execute("CREATE TABLE keys (key TEXT PRIMARY KEY, request TEXT, answer TEXT)")


def pay_once(key, body):
    request = json.dumps(body, sort_keys=True)
    query = "SELECT request, answer FROM keys WHERE key = ?"
    seen = db.execute(query, [key]).fetchone()
    if seen:
        same = seen[0] == request
        return (201, json.loads(seen[1])) if same else (422, "key was reused")
    row = db.execute("INSERT INTO payments (amount) VALUES (?)", [body["amount"]])
    answer = {"id": str(row.lastrowid), "amount": body["amount"]}
    values = [key, request, json.dumps(answer)]
    db.execute("INSERT INTO keys VALUES (?, ?, ?)", values)
    return 201, answer


def pay(key, body):
    db.execute("BEGIN IMMEDIATE")
    try:
        result = pay_once(key, body)
    except Exception:
        db.execute("ROLLBACK")
        raise
    db.execute("COMMIT")
    return result


print(pay("k-1", {"amount": "24.90"}))
print(pay("k-1", {"amount": "24.90"}))
print(pay("k-1", {"amount": "99.00"}))
print(pay("k-2", {"amount": "24.90"}))
print(db.execute("SELECT count(*) FROM payments").fetchone())
```

Output:
```text
(201, {'id': '1', 'amount': '24.90'})
(201, {'id': '1', 'amount': '24.90'})
(422, 'key was reused')
(201, {'id': '2', 'amount': '24.90'})
(2,)
```

The details decide whether it works.

- **The key and the effect in one transaction.** If the server stores the payment, dies, and never stores the key, the retry pays again.
- **A unique constraint on the key.** Two attempts can arrive at the same moment. Looking first and inserting later is a race. Only the database can decide who was first. The loser waits, or gets 409 with "still in progress".
- **Compare the content.** The same key with other data is a mistake in the client. Refuse it.
- **Bind the key to the caller.** The unique pair is client and key. Otherwise one client could read another's stored answer.
- **Do not store every failure.** After a 500 or 503, the client must be able to try again with the same key.
- **Delete old keys**, for example after 24 hours or some days, and document it.

The client must create the key **before the first attempt** and keep it, best next to the order in its own database. A client that makes a new key for each attempt has gained nothing.

### When the effect is elsewhere

Often the payment happens at another company, and your transaction cannot include it. Then write first, in your database, "payment 9 is starting, key K". Then call the provider and pass K on. Then store the result. If you die in the middle, a cleanup job finds the open payment and asks the provider what became of key K. The rule is the same at each step: record the intention, use a key, and be able to ask.

### Exactly once?

People ask for "exactly once" delivery. Over a network that loses messages, the sender can only choose between "at most once" (never repeat) and "at least once" (repeat until it is confirmed). At least once plus an idempotent receiver gives the **effect** of exactly once. That is what you should say in an interview.

### Exercise

A shop app sends `POST /orders` when the user presses "Buy". The user presses twice, because nothing seems to happen, and gets two orders. The API already supports idempotency keys. The app makes a new key in the function that sends the request. What is wrong, and where should the key be made?

### Solution

Each press calls the function and gets another key, so the server sees two different actions. The key belongs to the cart that the user confirms. Make it when the confirmation page opens, keep it with the cart, and send it with every press and every automatic retry. Make a new one only when the cart changes or a new order begins. Disabling the button after the first press is also good, but only for comfort. It does not help when the app restarts after a lost answer.

### Key points

- After a timeout, the client cannot know whether the work was done.
- Retry with growing and random waits, only for idempotent requests and only for errors that can pass.
- An idempotency key makes a POST repeatable. It is stored with the result in one transaction and is unique.
- At least once plus idempotent handling has the effect of exactly once.

### Questions

Question: What is an idempotency key, and who creates it?
Answer: A unique text for one action, created by the client before the first attempt and sent with every retry. The server stores it with the result, and answers a repetition with the stored result without doing the work again.

Question: Why must the key and the payment be saved in one transaction?
Answer: If they are saved apart, a crash in between leaves a payment without a key, and the retry pays again. Two parallel retries could also both pass the check. One transaction with a unique constraint closes both gaps.

Question: Why do you add a random part to the waiting time between retries?
Answer: After a failure, all clients would otherwise return at the same moments and overload the server again. The random part spreads them over time.

Question: Which errors would you never retry?
Answer: Those that say the request itself is wrong: 400, 401 after one new login, 403, 404 and 422. The answer will be the same. Retrying only adds load.

## Caching with HTTP
The fastest request is one that never reaches your server. HTTP has a complete system for storing answers, built into browsers, proxies and content delivery networks. It costs you a few headers, and the wrong header can show one customer's data to another.

### Who stores what?

A **private cache** belongs to one user, such as the browser. A **shared cache** serves many: a company proxy, or a **CDN**, a network of servers close to the users. The header `Cache-Control` tells them what is allowed.

| Directive | Meaning |
|---|---|
| `max-age=60` | may be used for 60 seconds without asking |
| `s-maxage=600` | another time for shared caches |
| `public` | may be stored in shared caches |
| `private` | only in the user's own cache |
| `no-cache` | may be stored, but ask the server before each use |
| `no-store` | do not store at all |
| `must-revalidate` | when it is old, never use it without asking |
| `stale-while-revalidate=30` | use the old one for 30 more seconds while you fetch a new one |
| `immutable` | will never change, do not even ask |

The names mislead. **`no-cache` does not mean "do not cache".** That is `no-store`.

### Fresh and stale

A stored answer is **fresh** until its `max-age` is over. During this time, the cache answers alone. Afterwards it is **stale**, and the cache asks the server whether it is still right. This question is cheap if the answer had a mark for its version:

```http
GET /v1/products/7 HTTP/1.1

HTTP/1.1 200 OK
Cache-Control: public, max-age=60
ETag: "v12"

{"id": "7", "name": "Salt mill"}
```

A minute later:

```http
GET /v1/products/7 HTTP/1.1
If-None-Match: "v12"

HTTP/1.1 304 Not Modified
Cache-Control: public, max-age=60
ETag: "v12"
```

The **ETag** is a short text for one version of the representation. If it still fits, the server answers **304** without a body, and the stored copy is fresh again. The older pair `Last-Modified` and `If-Modified-Since` does the same with a time, only to the second.

```python
import hashlib
import json

product = {"id": "7", "name": "Salt mill"}


def get_product(headers):
    body = json.dumps(product, sort_keys=True)
    tag = '"' + hashlib.sha256(body.encode()).hexdigest()[:8] + '"'
    known = [part.strip() for part in headers.get("If-None-Match", "").split(",")]
    if tag in known:
        return 304, {"ETag": tag}, ""
    return 200, {"ETag": tag, "Cache-Control": "public, max-age=60"}, body


status, headers, body = get_product({})
print(status, len(body), "bytes")
print(get_product({"If-None-Match": headers["ETag"]})[0])
product["name"] = "Pepper mill"
print(get_product({"If-None-Match": headers["ETag"]})[0])
```

Output:
```text
200 32 bytes
304
200
```

This simple form saves only the transfer. The server still loads and builds everything. If the row has a version number or a time of change, use that as the ETag and compare it before you load the rest.

### The key, and Vary

A cache finds an answer by the method and the full address. If the answer also depends on a request header, say so with `Vary`. An answer in Danish or English needs `Vary: Accept-Language`. Without it, the second visitor gets the language of the first.

`Vary: Authorization` or `Vary: Cookie` makes a copy per user. That is correct, but rarely useful in a shared cache.

### Private data

This is where caching goes badly wrong. `GET /me/orders` returns other things for each user, at the same address. If a CDN stores it, the next user sees foreign orders. By the standard, a shared cache must not store the answer to a request with an `Authorization` header, unless the answer allows it, for example with `public`. Do not rely on this alone. Send `Cache-Control: private, no-store` for personal data, and check the settings of your CDN, which can overrule the headers.

### What to choose

| Data | Header |
|---|---|
| product list, the same for all | `public, max-age=60, stale-while-revalidate=300` |
| file with a hash in its name | `public, max-age=31536000, immutable` |
| the user's own profile | `private, no-cache` plus an ETag |
| account balance, health data | `no-store` |
| errors | nothing, or a very short time |

### Removing something early

Once you have said `max-age=3600`, a browser keeps the copy for an hour, and you cannot call it back. So choose short times for things that change, or change the address: `/logo.4f2a.png`. A CDN can usually be told to drop an address, called **purging**. A shared cache with a long `s-maxage` and a purge after each change, together with a short `max-age` for browsers, is a strong combination.

After a successful POST, PUT, PATCH or DELETE to an address, a cache drops its copy of this address. It does not know that `/products` also lists the changed `/products/7`.

### Exercise

An API sends `Cache-Control: no-cache` for the list of countries, 300 kilobytes, which changes about once a year. The team is surprised that the load is high. Explain, and give better headers.

### Solution

`no-cache` allows storing but demands a question before each use. There is no ETag, so the server cannot answer 304 and sends the full list each time. Better: `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` and an `ETag`. Clients then load it at most once a day, mostly as a 304. If a change must be visible at once, put a version into the address, such as `/countries?v=2026-1`.

### Key points

- `Cache-Control` says who may store an answer and for how long.
- `no-cache` means ask before use, and `no-store` means do not store.
- An ETag lets the client ask "still the same?", and 304 answers without a body.
- `Vary` lists the request headers on which the answer depends.
- Personal data is `private` or `no-store`.

### Questions

Question: What is the difference between no-cache and no-store?
Answer: With no-cache, an answer may be stored, but the cache must ask the server before each use, which is cheap with an ETag. With no-store, it must not be stored at all, which is right for sensitive data.

Question: How does a conditional GET work?
Answer: The server sends an ETag with the answer. Later the client sends it back in If-None-Match. If the version is still the same, the server answers 304 without a body, and the client uses its copy.

Question: Users sometimes see data of other users through the CDN. What happened?
Answer: A personal answer was stored in a shared cache under an address that is the same for all. Mark such answers private or no-store, check the CDN rules, and purge what is stored. Vary: Authorization would separate them but makes no sense in a shared cache.

Question: Does an ETag reduce the work of the server?
Answer: It always saves the transfer. It saves the calculation only if the server can find the current version cheaply, for example from a version column, before it builds the whole answer.

## Lost updates and conditional writes
Mina and Omar open the same product. Mina corrects the name and saves. Omar, who still sees the old page, changes the price and saves. His form contains the old name, so Mina's work is gone. Nobody got an error. This is a **lost update**.

### If-Match

The ETag from the last lesson helps here too. The client sends the version that it has read, and the server writes only if this is still the current one.

```http
PUT /v1/products/7 HTTP/1.1
If-Match: "v12"
Content-Type: application/json

{"name": "Salt mill", "price": "14.00"}

HTTP/1.1 412 Precondition Failed
```

The server says: the thing has changed since you looked. The client loads the new version, shows Omar the difference, and lets him save again.

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE products (id INT, name TEXT, price TEXT, version INT)")
db.execute("INSERT INTO products VALUES (7, 'Salt mil', '12.00', 1)")


def save(product_id, if_match, name, price):
    if if_match is None:
        return 428
    changed = db.execute(
        """UPDATE products SET name = ?, price = ?, version = version + 1
           WHERE id = ? AND version = ?""",
        [name, price, product_id, int(if_match.strip('"v'))],
    ).rowcount
    return 200 if changed else 412


print("Mina:", save(7, '"v1"', "Salt mill", "12.00"))
print("Omar:", save(7, '"v1"', "Salt mil", "14.00"))
print("Omar again:", save(7, '"v2"', "Salt mill", "14.00"))
print("Script:", save(7, None, "Mill", "1.00"))
print(db.execute("SELECT * FROM products").fetchone())
```

Output:
```text
Mina: 200
Omar: 412
Omar again: 200
Script: 428
(7, 'Salt mill', '14.00', 3)
```

Look at the UPDATE. The check and the write are **one** statement. If you first read the version, compare it in the program and then write, two requests can both pass the comparison. The number of changed rows tells whether you were in time.

A complete version also separates "changed" from "never existed": if nothing was changed, look whether the row exists, and answer 404 or 412.

### Should the header be required?

If it is optional, careless clients still overwrite. For important data, demand it. A write without `If-Match` gets **428 Precondition Required**, a code made for this. Document it with an example, since many developers have never used the header.

Some APIs put the version into the body instead, `"version": 12`, and answer 409 when it is old. This is easier for forms and has the same effect.

### Optimistic and pessimistic

This way is called **optimistic locking**: hope that nobody else writes, and check at the end. It fits when conflicts are rare and people think for minutes between reading and saving.

**Pessimistic locking** takes a lock first and lets others wait or refuses them. Over HTTP it is awkward. A browser is closed, and the lock stays. If you need it, make the lock a resource with an end time: `POST /documents/5/lock` gives a lock that ends after ten minutes unless it is renewed. Document editors do this.

### Smaller changes, fewer conflicts

Mina changed the name, and Omar the price. There was no real conflict, only a request that was too large. With `PATCH {"price": "14.00"}`, both changes would have survived. So send only what was changed.

Even so, some rules need the whole picture. If `discount` must be lower than `price`, two harmless patches can together break the rule. The server must check inside a transaction.

For numbers that many change, do not let clients write the new value at all. `PATCH {"stock": 41}` from two clients loses one sale. `POST /products/7/stock-movements` with `{"change": -1}` cannot, because the server adds the movements. This also gives you a history.

### Create only if it is not there

`If-None-Match: *` with a PUT means: write only if nothing exists here. Two clients that create `/users/mina/settings` at the same moment get 201 and 412. Without the header, the second would replace the first without knowing it.

### Strong and weak

An ETag such as `"v12"` is **strong**: equal tags mean equal bytes. `W/"v12"` is **weak**: the content is the same in meaning, but perhaps with other spaces or another compression. For caching, both work. `If-Match` compares strongly, so it needs a strong tag.

A proxy that compresses answers sometimes turns a strong tag into a weak one, and then all your writes fail with 412. If this happens in production but not on your desk, look there first.

### Exercise

A team writes meeting notes together through an API with `PUT /notes/5` and `If-Match`. With six people typing, 412 appears all the time. What can you change in the design?

### Solution

The unit of a write is too large: one version for the whole document, and everybody changes it. Cut it into parts. Each paragraph becomes a resource, `/notes/5/blocks/12`, with its own version, so two people clash only in the same paragraph. Send changes as steps ("insert this text here") instead of the whole state, if you need more. For real writing at the same time in one sentence, REST with ETags is the wrong tool. There are special algorithms for merging edits, usually over a WebSocket.

### Key points

- Without a check, the later save wipes out the earlier one silently.
- The client sends the version in `If-Match`, and an old version gets 412.
- The comparison and the write must be one step in the database.
- Small patches and recorded movements avoid many conflicts.

### Questions

Question: Two people edit the same record, and the later save destroys the earlier one. How do ETags prevent this?
Answer: Each client sends the ETag that it read in If-Match. The server writes only if it is still current. The second save gets 412, and the user must load the new version before saving again.

Question: Why is it not enough to read the version, compare it in code and then update?
Answer: Another request can write between the comparison and the update, and both pass the check. Put the version into the WHERE of the UPDATE and look at the number of changed rows.

Question: What is the difference between optimistic and pessimistic locking?
Answer: Optimistic locking lets everybody work and checks at the end whether something has changed. Pessimistic locking reserves the record first, so others must wait. Over HTTP, optimistic is usual, since a client may disappear while it holds a lock.

Question: How would you let many clients change a stock number safely?
Answer: Not by sending the new value. Clients send the change, such as minus one, as a new movement, and the server applies it in one statement that also checks that the stock stays at zero or above.

## Rate limits and overload
One client has a bug and sends a thousand requests per second. Without a limit, it takes the capacity of all others. A **rate limit** says how much each client may ask in a time. It protects the service, keeps things fair, slows down attackers who guess passwords, and can be part of a price plan.

### What the client sees

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 12
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 12
Content-Type: application/problem+json

{"title": "Too many requests", "status": 429, "code": "rate_limited"}
```

`Retry-After` is standard. The names with `X-RateLimit` are a common habit, and their exact meaning differs, for example whether `Reset` is a number of seconds or a point in time. A standard for such headers is being worked on. Send the remaining number with **every** answer, so a good client can slow down before it hits the wall.

### Ways to count

**Fixed window.** Count requests per minute, and start again at zero with the next minute. It is one counter per client. But a client can send 100 requests at 10:00:59 and 100 more at 10:01:00, twice the limit within two seconds.

**Sliding window.** Look at the last 60 seconds from now. It is exact, but you must store the time of each request. A good estimate takes the counters of this and the last minute, weighted by time.

**Token bucket.** Each client has a bucket with room for, say, 10 tokens. Each second, 2 new ones drop in. A request takes one. If the bucket is empty, the request is refused.

```python
class TokenBucket:
    def __init__(self, size, per_second):
        self.size = float(size)
        self.per_second = per_second
        self.tokens = self.size
        self.checked = 0.0

    def allow(self, now):
        earned = (now - self.checked) * self.per_second
        self.tokens = min(self.size, self.tokens + earned)
        self.checked = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


bucket = TokenBucket(size=3, per_second=1)
for now in (0, 0, 0, 0, 0.5, 1.0, 1.1, 9.0):
    print(now, bucket.allow(now), round(bucket.tokens, 1))
```

Output:
```text
0 True 2.0
0 True 1.0
0 True 0.0
0 False 0.0
0.5 False 0.5
1.0 True 0.0
1.1 False 0.1
9.0 True 2.0
```

The token bucket is popular because it fits real clients. An app starts and sends eight requests at once, then nothing for a while. The size allows such bursts, and the refill rate limits the average. You need to store only two numbers per client.

### Per what?

- **Per API key or user**, the normal case.
- **Per address**, for calls without a login. A whole company or mobile network may share one address, so be generous.
- **Per endpoint.** A search costs a hundred times more than reading one thing. Give expensive calls their own limit, or let them cost more tokens.
- **Per account at the login.** Limit attempts per user name and per address, or an attacker simply uses many addresses.

### Several servers

If each of ten servers counts alone, a client gets ten times the limit. Keep the counters in a shared store such as Redis. The check and the change must be one atomic step, by a script or a single command, or parallel requests slip through. If Redis is down, decide: let everything through (usual for normal traffic), or refuse (for logins). An API gateway in front of your service often does all this, and then your code never sees the refused requests.

### Quotas, limits and load

A **quota** is a budget over a long time, such as 10 000 calls per month. A rate limit protects the present second. Both can apply.

Neither protects you when a thousand honest clients come at once. That is overload, and it needs other means:

- **Load shedding**: when too many requests are being worked on, refuse new ones at once with 503. A quick "no" is better than a long wait that ends in a timeout, since the work for a client that has gone is wasted.
- **A limit on parallel work** per client, for example at most five open requests.
- **Priorities**: payments go on, and exports wait.

### The client's side

A good client reads the headers and spreads its requests. After 429 it waits for `Retry-After`. It must not start again with all its threads at the same moment. It uses bulk requests, caches what does not change, and asks for a webhook in place of polling.

### Exercise

Your API allows 100 requests per minute with a fixed window. A partner sends 100 requests in the first second of each minute, and at these moments everybody else is slow. The partner keeps to the rule. What do you change?

### Solution

The rule allows bursts that the server cannot take. A token bucket with a size of 20 and a refill of about 1.7 per second gives the same 100 per minute, but at most 20 at once. A limit of, say, 5 parallel requests per client helps too. Announce the change and send the headers with the remaining number beforehand, so that the partner can spread the calls. Perhaps they fetch things one by one that a single bulk request or a list with `updated_since` would deliver.

### Key points

- A refused client gets 429 with `Retry-After`, and every answer shows what is left.
- A fixed window is simple but allows double bursts. A token bucket allows small bursts and limits the average.
- Several servers need shared counters with an atomic step.
- Rate limits are per client. Against general overload, refuse early with 503.

### Questions

Question: How does a token bucket work, and why is it popular?
Answer: Tokens are added at a fixed rate up to a maximum, and each request takes one. An empty bucket means refusal. It allows short bursts, limits the average, and needs only two stored numbers per client.

Question: What is the weakness of a fixed window counter?
Answer: The counter jumps to zero at the border. A client can use the full limit just before and again just after it, so twice the allowed number within a moment.

Question: You run your API on ten servers. What must you think of for rate limits?
Answer: The counters must be shared, for example in Redis, or each server allows the full number. Checking and counting must be one atomic step. And you must decide what happens when the shared store is down.

Question: What is the difference between 429 and 503?
Answer: 429 says that this client sent too much. 503 says that the service cannot take more at the moment, whoever asks. Both can carry Retry-After.
