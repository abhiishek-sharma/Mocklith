---
title: Worked designs: links, limits, feeds and messages
level: advanced
---

## Design a URL shortener
A user pastes a long address and gets a short one, such as `sho.example/aZ3k9Q`. Everyone who opens the short address is sent to the long one. The task looks small, and that is why it is popular: you have time to show all steps.

### Requirements

- Create a short link for a long address, with an optional end date.
- Open a short link and be redirected.
- Show the number of clicks per link and day.
- Qualities: redirects are fast (under 50 milliseconds on the server) and nearly always available. A link, once created, never points to another target. Click numbers may be a minute old.
- Out: user accounts in detail, custom domains.

### Numbers

100 million new links a month are about 40 per second, perhaps 120 at peak. With 100 reads per write, that is 4,000 redirects per second, 12,000 at peak. One link takes about 500 bytes, so five years bring 6 billion links and 3 TB. Writes are few, and reads are many and simple: a cache will do most of the work.

### API and data

| Call | Answer |
|---|---|
| `POST /links` with `url`, `ends_at` | 201 with the short code |
| `GET /{code}` | 302 with the long address, or 404 / 410 |
| `GET /links/{code}/stats` | clicks per day |

```text
links:        code (key), url, owner_id, created_at, ends_at
daily_clicks: code + day (key), count
```

The main question is "give me the row for this code". So a key-value store or a relational table with the code as its primary key both work.

### Drawing

```text
browser -> CDN/LB -> redirect service -> cache -> links database
                          |
                          +-> stream of clicks -> counter job -> daily_clicks

browser -> LB -> create service -> links database
```

Reading and creating are separate services, because their load differs so much, and redirects must work even when creation is broken.

### Deep dive: making the code

With 62 characters (a to z, A to Z, 0 to 9), seven places give 62^7, about 3.5 trillion codes. That is far more than 6 billion.

- **Hash of the address, cut to seven characters.** Two addresses can give the same code, so you must check and try again.
- **Random code.** Also needs a check, but collisions are rare: only about 0.2% of all codes are used after five years. The unique rule of the database finds them. Codes cannot be guessed easily.
- **A counter in base 62.** No collisions at all. But people can guess the next code and count your links. A central counter is also a bottleneck, so each server takes a block of 1,000 numbers.

A counter with a fixed mix of the number gives both: no collisions and no visible order.

```python
ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
SIZE = 62 ** 7
FACTOR = 1_580_030_173_397


def code(number):
    mixed = number * FACTOR % SIZE
    letters = ""
    for _ in range(7):
        mixed, rest = divmod(mixed, 62)
        letters = ALPHABET[rest] + letters
    return letters


print(code(1), code(2), code(3))
print(len({code(n) for n in range(100_000)}))
```

Output:
```text
rOFLAnr TDlxaKS ls1iL8j
100000
```

The factor has no common divisor with 62^7, so each number gives a different result. This hides the order from users, but it is not a secret code. Links that must stay private need long random codes.

### Deep dive: the redirect

A **301** says "moved forever". Browsers remember it and do not ask you again. This saves load, but you lose the clicks, and you cannot stop a harmful link. A **302** is asked each time. If you need numbers or control, choose 302.

Because a link never changes, caching is easy. Popular links are answered from memory. Cache unknown codes for a short time too, because people try random ones.

Do not add 1 in the database for each click. Send an event to a stream, and let a job add up a minute of clicks and write one update per link. If the stream is down, drop the event: the redirect is more important than the number.

### Trade-offs

Random codes need one check per creation and are simple, so take them unless creation is very heavy. Statistics that are a minute late cost a hundred times less than exact ones. For abuse, check new addresses against a list of harmful sites and allow a link to be blocked. The block must also clear the caches.

### Exercise

The product manager wants the same long address to always give the same short code. What changes in the design, and what problem comes with it?

### Solution

You need a second lookup from the long address to the code. Store a hash of the normalized address with a unique rule, and on creation return the existing row. Now two users share one link, so clicks, end dates and deletion are mixed. Make the rule per user instead: the unique key is `(owner_id, url_hash)`.

### Key points

- Redirects are about a hundred times more frequent than creations, so caching is the center.
- Seven characters of base 62 give trillions of codes.
- Random codes need a collision check. Counters need blocks of numbers and hide nothing.
- 302 keeps control and statistics, 301 saves requests.
- Count clicks outside the redirect.

### Questions

Question: How would you generate short codes on many servers without collisions?
Answer: Either random codes with a unique rule in the database and a second attempt after a collision, or a counter from which each server takes a block of numbers. The counter can be mixed so that codes do not show the order. Both avoid a central call for each link.

Question: Would you use 301 or 302 for the redirect?
Answer: 302 if clicks are counted or links can be blocked, because browsers ask every time. 301 is cached by browsers for long, which saves requests but hides clicks and makes later changes impossible for these users.

Question: One link is posted by a famous person and gets 100,000 requests per second. What happens?
Answer: The row never changes, so each redirect server keeps it in local memory for some seconds, and a CDN can answer for a short time too. The shared cache then sees only a few requests per server. Click events go into the stream, where counts are added up locally before they are sent.

## Design a rate limiter
A client with a bug sends 5,000 requests per second. Everyone else gets slow answers. A **rate limiter** counts requests per client and refuses those above a limit. It protects against overload, against guessing passwords, and against one customer using what others pay for.

### Requirements

- Limits by user, API key or address, and per endpoint, such as "100 per minute for search".
- A refused request gets status 429 and the time after which to try again.
- It adds less than 5 milliseconds and works over all gateway servers together.
- If the limiter itself is broken, normal traffic should pass, except for the login.

### Numbers

50,000 requests per second pass the gateway. One million clients are active in an hour. With about 100 bytes per client, that is 100 MB, so a single cache server can hold it, and the 50,000 small operations per second fit too. Use two or three shards for reserve.

### Algorithms

| Algorithm | Idea | Good | Bad |
|---|---|---|---|
| Fixed window | count per clock minute | one number | double traffic at the border |
| Sliding log | keep the time of each request | exact | much memory |
| Sliding counter | weigh the last window | two numbers, nearly exact | an estimate |
| Token bucket | tokens refill steadily, each request takes one | allows short bursts | two values per client |
| Leaky bucket | queue that drains at a fixed speed | even output | bursts wait |

The fixed window has a known hole. With 100 per minute, a client can send 100 at 10:00:59 and 100 at 10:01:00, which is 200 in two seconds.

The **token bucket** is the usual choice. A bucket holds at most `capacity` tokens and gets `rate` new ones per second. No timer is needed: calculate the new tokens from the time that has passed since the last request.

```python
class TokenBucket:
    def __init__(self, capacity, rate):
        self.capacity, self.rate = capacity, rate
        self.tokens, self.last = capacity, 0.0

    def allow(self, now):
        gained = (now - self.last) * self.rate
        self.tokens = min(self.capacity, self.tokens + gained)
        self.last = now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


bucket = TokenBucket(capacity=3, rate=1)
for now in (0, 0.1, 0.2, 0.3, 1.5, 10):
    print(now, bucket.allow(now))
```

Output:
```text
0 True
0.1 True
0.2 True
0.3 False
1.5 True
10 True
```

### Data and drawing

```text
client -> gateway 1 -+-> service
client -> gateway 2 -+-> service
             |
             +-> shared cache:  limit:user7:search -> tokens, last time
             +-> rules (loaded every minute): search = 100 per minute
```

The rules live in a configuration store, and each gateway keeps a copy.

### Deep dive: many gateways, one count

If each gateway counts alone, a limit of 100 becomes 100 per gateway. So the state is shared. Now two gateways can read "1 token left" at the same moment, and both allow the request. Reading, calculating and writing must be one step. Shared caches allow a small script that runs as a unit on the server, and that is the usual solution.

To save the network call, a gateway can take tokens in advance: it fetches 10 at once and spends them locally. The limit is then less exact. For protection against overload, that is fine.

Clocks of gateways differ, so use the time of the cache server in the script.

### Deep dive: when the limiter fails

If the shared cache does not answer within a few milliseconds, there are two ways. **Fail open** lets the request pass. That is right for most endpoints, because a limiter must not stop the business. Fall back to a local limit per gateway, so that there is still some protection. **Fail closed** refuses. Use it where abuse costs more than an outage, such as login attempts or sending text messages.

### Answers that help the client

Send `429 Too Many Requests` with `Retry-After: 12`. Good clients wait. Also tell clients their remaining number in headers, so that they can slow down before they are refused. Put the limiter before expensive work, but after the login check if limits are per user. Before the login, limit by address, with care: many people in one office share one address.

### Trade-offs

The token bucket accepts a burst up to its capacity. If the service behind cannot stand bursts, use a small capacity or a leaky bucket. Exact counting with a log is for cases with few and expensive actions, such as 5 password resets per day.

### Exercise

A limit is 10 requests per minute with a sliding counter. The last minute had 8 requests. In the current minute, 15 seconds have passed and 3 requests came. Is the next request allowed?

### Solution

The estimate is the current count plus the part of the last window that still counts. 45 of 60 seconds of the last minute are inside the sliding window: 8 * 0.75 = 6. So 6 + 3 = 9, and one more makes 10, which is allowed. The one after that is refused. The method assumes that the requests of the last minute were spread evenly.

### Key points

- The token bucket limits the average and allows short bursts, with two values per client.
- Fixed windows allow double traffic at the border.
- Shared state needs one atomic step for read and write.
- Decide for each endpoint whether to fail open or closed.
- Answer with 429 and the time to wait.

### Questions

Question: Compare the token bucket with the fixed window.
Answer: The fixed window counts requests per clock interval, needs one number, and lets a client send twice the limit around the border of two windows. The token bucket refills steadily, so there is no border, and it allows a burst up to its capacity. It stores two values.

Question: How do you enforce one limit over ten gateway servers?
Answer: Keep the counter in a shared cache and change it with one atomic script, so that two gateways cannot use the same token. If the extra call is too slow, each gateway takes small groups of tokens in advance, and the limit becomes slightly inexact.

Question: What should happen if the shared store of the limiter is down?
Answer: For normal endpoints, let requests pass with a simple local limit, because a protection should not cause an outage. For login or costly actions, refuse. In both cases raise an alarm, because the protection is weak now.

Question: Why is limiting by IP address alone not enough?
Answer: Many users can share one address behind an office or mobile network, so honest people are blocked. An attacker can also use many addresses. Combine it with limits per account and API key, and use the address mainly before login.

## Design a notification system
The shop, the chat and the calendar all want to tell users something: by push message to the phone, by email or by text message. If each team builds this alone, users get five messages in a minute, and nobody respects the setting "no messages at night". So you design one system for all.

### Requirements

- Other services ask to notify a user, with a type and data.
- Channels: push, email, SMS. Users choose channels per type and quiet hours.
- Urgent ones, such as login codes, arrive within seconds. Marketing may take hours.
- No message is lost without a trace, and nobody gets the same one twice, if possible.
- You can see whether a message was sent, delivered or refused.

### Numbers

50 million users get about 4 messages a day: 200 million, on average 2,300 per second. Big campaigns want to send 10 million at once. A record is 500 bytes, so 100 GB per day, and kept for 30 days that is 3 TB. The peak from campaigns decides the design, not the average.

### API and data

```json
{
  "key": "order-7-shipped",
  "user_id": 42,
  "type": "order_shipped",
  "priority": "normal",
  "data": { "order": 7, "carrier": "post" }
}
```

`POST /notifications` answers 202. The `key` prevents repeats. The sender gives data, not finished text, so that texts can be translated and changed in one place.

```text
preferences:   user_id + type (key), channels, quiet_from, quiet_to
devices:       user_id + device_id (key), push_token, platform, last_seen
notifications: id (key), user_id, type, state, created_at
deliveries:    notification_id + channel (key), state, attempts, provider_id
```

### Drawing

```text
services -> API -> queue "incoming" -> router (preferences, templates)
                                          |
          +---------------+---------------+
          v               v               v
     push queue      email queue      SMS queue
          |               |               |
     push workers    email workers    SMS workers -> providers
                                                        |
     deliveries table  <--- webhooks with results ------+
```

### Deep dive: why a queue per channel

Each outside provider has its own speed, limits and failures. If the SMS provider is down, SMS messages wait, and push goes on. This is the bulkhead idea. Inside a channel, have separate queues for priorities. Otherwise a login code waits behind 10 million marketing emails. Workers of the urgent queue do nothing else.

The email workers must also respect the limits of providers: a token bucket per provider sets the speed.

### Deep dive: not twice, not never

The incoming call is stored with a unique rule on `key`, so a retry by the sender creates nothing new. The router writes one row per channel in `deliveries` in the same transaction as the entries for the queues, with an outbox. A worker takes a message, sets the row to `sending`, calls the provider, and sets it to `sent`. If the worker dies between the call and the last step, nobody knows whether the message went out. If the provider accepts a key for repeats, use the delivery id, and the problem is gone. If not, decide by type: send a login code again, and do not repeat marketing.

So the honest promise is: at least once for important messages, with duplicates that are rare.

Failed attempts go back with growing pauses and end in a dead letter queue. Some errors are final: "this device token is not valid any more". Then delete the token, or you will pay for useless calls and lose your good name with the provider.

### Deep dive: too many messages

The router checks preferences, quiet hours in the time zone of the user, and a limit per user, such as at most 5 marketing messages a week. Similar events are collected: not 30 pushes for 30 likes, but one after some minutes, "30 people liked your photo". For this, keep an open group per user and type, and send it when a time has passed. Login codes skip all of this except the user's choice of channel.

```python
def route(message, preference, hour):
    if message["priority"] == "urgent":
        return "send now", preference["channels"][:1]
    if message["type"] in preference["off"]:
        return "drop", []
    start, end = preference["quiet"]
    quiet = hour >= start or hour < end if start > end else start <= hour < end
    return ("wait" if quiet else "send now"), preference["channels"]


mina = {"channels": ["push", "email"], "off": {"offers"}, "quiet": (22, 7)}
print(route({"type": "shipped", "priority": "normal"}, mina, 23))
print(route({"type": "shipped", "priority": "normal"}, mina, 9))
print(route({"type": "code", "priority": "urgent"}, mina, 23))
print(route({"type": "offers", "priority": "normal"}, mina, 9))
```

Output:
```text
('wait', ['push', 'email'])
('send now', ['push', 'email'])
('send now', ['push'])
('drop', [])
```

### Trade-offs

A campaign for 10 million users is expanded slowly: a job reads the list in pages and feeds the low-priority queue at a set speed. This takes an hour and protects both you and the providers. Checking preferences at the moment of sending, not at the moment of the request, respects a user who has just said no.

### Exercise

The email provider accepts everything but delivers with a delay of two hours today. How do you notice, and what can the system do?

### Solution

Providers report results by webhook. Measure the time between `sent` and `delivered` per provider, and raise an alarm on its p95. Keep a second email provider ready, and let the router move the traffic for urgent types to it. For login codes, offer the user another channel after 30 seconds. Do not send all waiting emails again through the second provider, because the first will still deliver them.

### Key points

- One router applies preferences, quiet hours, limits and templates for all services.
- Separate queues per channel and priority keep failures and campaigns apart.
- A key from the sender and a row per delivery prevent most repeats.
- Final errors remove dead device tokens.
- Group similar events before you send.

### Questions

Question: Why does each channel get its own queue?
Answer: Providers have different speeds and failures. With one queue, a slow SMS provider would block push and email. Separate queues and workers isolate the problem and can be scaled alone.

Question: How do you keep a marketing campaign from delaying login codes?
Answer: Use separate queues and workers for urgent messages, so they never wait behind others. The campaign is fed in slowly at a fixed speed. The limit at the provider must also keep a reserve for urgent traffic.

Question: Can you guarantee that a push message is sent exactly once?
Answer: Not in general. If a worker crashes after calling the provider, it cannot know whether the message went out. With a provider that accepts an idempotency key, repeats do no harm. Without it, choose per type between a possible repeat and a possible loss.

## Design a news feed
Users follow others and see the newest posts of these people when they open the app. The question behind it is a classic: do you do the work when someone writes, or when someone reads?

### Requirements

- Publish a post with text and pictures.
- Follow and unfollow.
- Read the feed: newest posts of followed accounts, in pages.
- Qualities: opening the feed takes under 200 milliseconds on the server. A post may appear with a delay of some seconds. Feeds must stay available, even if they are a little old.
- Out: ads, direct messages. Ranking only in short.

### Numbers

200 million daily users open the feed 5 times: 1 billion reads per day, 12,000 per second, 36,000 at peak. Each fifth user posts once a day: 40 million posts, 460 per second. An average account has 200 followers, and some have 50 million. So reads are 25 times more frequent than posts, but one post can concern millions of people.

### API and data

| Call | Answer |
|---|---|
| `POST /posts` | 201 with the id |
| `PUT /me/following/{user_id}` | 204 |
| `GET /feed?cursor=...&limit=20` | posts and the next cursor |

```text
posts:     post_id (key, sorted by time), author_id, text, media_keys
by_author: author_id (partition), post_id (sort, newest first)
follows:   follower_id (partition), followee_id
followers: followee_id (partition), follower_id
feeds:     user_id -> list of the newest 500 post ids (in a cache)
```

The follow relation is stored twice, because you ask in both directions.

### Two ways

**Fan-out on write (push).** When Ana posts, write the post id into the feed list of each follower. Reading is one lookup. But a star with 50 million followers causes 50 million writes, and much of this is for people who never open the app.

**Fan-out on read (pull).** Store only the post. When Ben opens his feed, get the newest posts of the 300 accounts he follows and merge them. Writing is cheap, and each read costs hundreds of lookups.

| Point | Push | Pull |
|---|---|---|
| Read | very fast | slow |
| Write | expensive for stars | one write |
| Unused work | feeds of sleeping users | none |
| Unfollow | old entries must be filtered | right at once |

### The mix

Use push for normal accounts and pull for stars. A feed is then the stored list plus the newest posts of the few stars that this user follows, merged at reading time.

```python
import heapq

by_author = {"star": [90, 40], "ana": [80, 20], "ben": [70]}
following = {"mina": ["ana", "ben", "star"]}
stars = {"star"}
feeds = {"mina": []}


def deliver(author, post_id):
    if author not in stars:
        for user, authors in following.items():
            if author in authors:
                feeds[user].insert(0, post_id)


def read_feed(user, limit):
    lists = [feeds[user]]
    lists += [by_author[a] for a in following[user] if a in stars]
    merged = heapq.merge(*lists, reverse=True)
    return [post_id for post_id, _ in zip(merged, range(limit))]


for author, post_id in [("ana", 20), ("ben", 70), ("ana", 80)]:
    deliver(author, post_id)
print(feeds["mina"], read_feed("mina", 4))
```

Output:
```text
[80, 70, 20] [90, 80, 70, 40]
```

### Drawing

```text
app -> post service -> posts database -> stream "PostCreated"
                                              |
                                        fan-out workers -> feeds (cache)
                                              ^
                                        followers table

app -> feed service -> feeds (cache) + star posts -> post cache -> answer
```

### Deep dive: reading

1. Get the ids from the list of the user, and the newest ids of followed stars from a cache.
2. Merge, take 20, and load the posts from the post cache in one call.
3. Remove posts that were deleted, or whose author was unfollowed or blocked.
4. Return them with a cursor that holds the last post id.

The feed holds only ids. If a post is edited, one entry in the post cache changes, not a million feeds. If the list of a user is missing, because the cache was cleared or the user slept for a month, build it by pull and store it. So the list is a copy and not the truth, and its loss is harmless.

### Deep dive: fan-out workers

A post with 5,000 followers is divided into jobs of 1,000 followers each. Inserting the same id twice must do nothing, so that a job can be repeated. Skip users who have not opened the app for 30 days. If the workers are behind, posts appear late, and nothing breaks. Lists are cut to 500 entries: 200 million lists with 500 ids of 8 bytes are 800 GB, spread over a cache cluster.

### Trade-offs

The border between push and pull, for example 100,000 followers, is a setting that you tune with measurements. For ranking by interest instead of time, a service scores the newest few hundred candidates at reading time. The storage design stays the same.

### Exercise

Mina follows a new account and expects to see its posts at once. With push, only future posts arrive. What do you do?

### Solution

When she follows someone, a small job takes the newest 20 posts of this account and merges their ids into her list. This can happen within the request or right after it. When she unfollows, do not search the list. Filter at reading time by the current follow relation, and let old entries leave with time.

### Key points

- Push makes reads fast and writes expensive. Pull does the reverse.
- The usual answer is push for normal accounts and pull for stars.
- Feeds hold ids only, and posts live once in their own store and cache.
- The stored feed can be rebuilt, so it may live in a cache.
- Filter deleted and blocked posts when reading.

### Questions

Question: Explain fan-out on write and fan-out on read.
Answer: On write, a new post is added to the stored feed of each follower, so reading is one lookup, but accounts with many followers are expensive. On read, the feed is collected from all followed accounts when it is opened, so writing is cheap and reading is slow.

Question: How do you handle an account with 50 million followers?
Answer: Do not push its posts. Keep them in a cache by author, and merge them into the feed of a follower at reading time. Each user follows only a few such accounts, so the extra work is small.

Question: Why store only post ids in the feed lists?
Answer: The lists stay small, and an edit or deletion touches one place. The posts are loaded in one group from a post cache, which has a high hit rate because popular posts are in many feeds.

Question: The feed cache loses one server. What do users see?
Answer: Their lists are gone, but these are only copies. The next read builds the list by asking the followed accounts, which is slower. To avoid a wave of such work, keep a copy of each cache part and limit how many rebuilds run at once.

## Design a chat system
Two people write to each other, or a group of up to 500 does. Messages should arrive within a second, never get lost, and show the same history on the phone and on the laptop.

### Requirements

- One-to-one and group chats, text and pictures.
- Each user has several devices, and each can be offline.
- States: sent, delivered, read. Shows who is online.
- Order is the same for all members of a chat.
- No loss after the app shows "sent". Out: calls, public channels.

### Numbers

50 million daily users send 40 messages: 2 billion per day, 23,000 per second, about 70,000 at peak. At 200 bytes, that is 400 GB per day. At peak, 10 million devices are connected. If one server holds 100,000 connections, you need 100 servers, and more as a reserve.

### API and data

Messages go over a WebSocket, because both sides send often. History is a normal call: `GET /chats/{id}/messages?after=812&limit=50`.

```text
messages: chat_id (partition), seq (sort), sender_id, client_id, body
members:  chat_id (partition), user_id, read_seq
my_chats: user_id (partition), chat_id, last_seq
sessions: user_id -> device, connection server (cache, short life)
```

`seq` is a number that grows by one within a chat. `client_id` is a random id made by the sending app.

### Drawing

```text
phone A <-> connection server 1 -> chat service -> messages database
                                        |
                                  stream by chat_id
                                        |
                                  delivery workers -> sessions
                                        |
              +-------------------------+-----------+
              v                                     v
     connection server 7 <-> laptop B      push service (offline devices)
```

### Deep dive: the path of one message

1. A's app makes a `client_id`, shows the message as "waiting" and sends it.
2. The chat service checks that A is a member. The shard that owns the chat gives the next `seq` and saves the message.
3. Only now does the app get "sent" with the number.
4. An event goes to the stream. A worker looks up the devices of all members and gives the message to their connection servers.
5. A device that is offline gets a push message. The device confirms receipt, and this moves "delivered".

If the answer of step 3 is lost, the app sends the message again with the same `client_id`. A unique rule on `(chat_id, client_id)` returns the old `seq`, so there is no double message.

```python
class Chat:
    def __init__(self):
        self.messages, self.known = [], {}

    def send(self, client_id, sender, body):
        if client_id not in self.known:
            seq = len(self.messages) + 1
            self.known[client_id] = seq
            self.messages.append((seq, sender, body))
        return self.known[client_id]

    def after(self, seq):
        return self.messages[seq:]


chat = Chat()
print(chat.send("c1", "ana", "hi"))
print(chat.send("c2", "ben", "hello"))
print(chat.send("c2", "ben", "hello"))
print(chat.send("c3", "ana", "lunch?"))
print("laptop missed:", chat.after(1))
```

Output:
```text
1
2
2
3
laptop missed: [(2, 'ben', 'hello'), (3, 'ana', 'lunch?')]
```

### Deep dive: catching up

Delivery over the connection is only a fast way and may fail. The truth is the database. Each device remembers the highest `seq` per chat that it has without a gap. If it has 811 and receives 813, it knows that 812 is missing and asks for it. After hours offline, it asks `my_chats` which chats have a higher `last_seq` and loads the difference. So no server needs to remember what each device has missed.

This is why a number per chat is better than a time: gaps are visible.

### Deep dive: groups and read marks

A message to a group of 500 is stored once and delivered to up to 500 members with several devices each. That is still fine. For channels with 100,000 members, do not push the text to all. Tell only open apps that there is something new, and let others load it when they open the chat.

For "read", store one number per member, `read_seq`, not one row per message. "Read by all" is the smallest number of all members.

### Online status

Connection servers send a heartbeat every 30 seconds per user to a cache, and an entry ends after 60. Sending every change to all friends is expensive. Send it only to people who have the chat open now.

### Trade-offs

Connection servers are stateful. During a release, close connections in small groups and let the apps wait a random time before they connect again. Encrypting messages so that only the devices can read them (**end-to-end encryption**) means that the server cannot search history, and that each new device needs a way to get the keys. Ask whether it is required, because it changes many parts.

### Exercise

A user is connected with a phone, sends a message in a tunnel, and closes the app before "sent" appears. What must happen when the app opens again an hour later?

### Solution

The app stored the message locally with its `client_id` before sending. When it opens, it connects, loads what it missed, and then sends all waiting messages with their old `client_id`. If the server had already saved it an hour ago, it answers with the old `seq`, and the app marks it as sent. If not, it is saved now and gets a new number after all messages of the last hour.

### Key points

- A WebSocket is for speed, and the database is the truth.
- The shard of the chat gives growing numbers, so order is clear and gaps are visible.
- A client id makes repeated sending harmless.
- "Sent" is shown only after the message is stored.
- Read marks are one number per member and chat.

### Questions

Question: How do you find the server to which a user is connected?
Answer: When a device connects, its server writes user, device and server name into a shared cache with a short life and renews it by heartbeats. Delivery workers look there. If the entry is wrong or missing, the message is still in the database, and the device gets it when it asks.

Question: How do you guarantee the same order for all members?
Answer: One shard owns a chat and gives each message the next number while saving it. Clients sort by this number, not by time or arrival. Order between different chats is not needed.

Question: How do you prevent duplicates when the app sends again after a timeout?
Answer: The app creates a unique id for each message and keeps it for all attempts. The server has a unique rule on chat and client id, and returns the existing message if it is already there.

Question: What is different for a group with 100,000 members?
Answer: Delivering each message to every device costs too much. Store it once, notify only members who have the group open, and let others load it when they open it. Read marks for each member are usually dropped or only counted.
