---
title: The path of a request
level: basic
---

## From a name to an answer: DNS, TCP, TLS and HTTP
A user types `shop.example.com` and sees a page a moment later. Several systems worked in between. If you know the steps, you can say where time is lost, where failures come from, and where you can place a cache.

### Step 1: DNS finds the address

Machines are reached by IP address, and people use names. **DNS** (domain name system) translates one into the other. The browser first looks into its own cache, then asks the operating system, which asks a **resolver**, usually run by the internet provider or a public service. If the resolver has no saved answer, it asks a root server, then the servers for `com`, and then the server that is responsible for `example.com`. It gets the address and keeps it.

Each answer has a **TTL** (time to live), the number of seconds that others may keep it. A TTL of one day means few lookups, but after you move the server, some users go to the old address for a day. Before a planned move, teams lower the TTL to about a minute, wait until the old TTL has passed, and then change the address.

| Record | What it holds |
|---|---|
| A | an IPv4 address for a name |
| AAAA | an IPv6 address for a name |
| CNAME | another name that this name stands for |
| MX | the mail server of a domain |
| TXT | free text, used for proofs of ownership |
| NS | the name servers of a domain |

DNS can also distribute load. It can return several addresses, or a different one for each region of the world. This is coarse, because caches keep old answers and some clients ignore the TTL. So do not depend on DNS alone for a fast switch when a server fails.

### Step 2: TCP opens a connection

**TCP** gives two programs a reliable stream of bytes. It numbers the data, confirms it, sends lost parts again and slows down when the network is full. Before the first byte, client and server exchange three small messages, the handshake. That costs one round trip. **UDP** sends single packets with no handshake, no order and no repeat. It is good for live calls, where an old packet is useless.

### Step 3: TLS makes it private

**TLS** encrypts the connection and proves with a **certificate** that the server really belongs to the name. TLS 1.3 needs one more round trip for a new connection. If a user is 150 milliseconds away, TCP and TLS together cost 300 milliseconds before the request even leaves. This is why connections are kept open and reused, and why companies end TLS at servers close to the user.

### Step 4: HTTP asks and answers

**HTTP** is a protocol of requests and answers. A request has a method, a path, headers and sometimes a body. An answer has a status code, headers and a body.

```text
GET /products/42 HTTP/1.1
Host: shop.example.com
Accept: application/json

HTTP/1.1 200 OK
Content-Type: application/json
Cache-Control: max-age=60

{"id": 42, "name": "Lamp"}
```

HTTP is **stateless**: the server need not remember earlier requests. Each request carries what is needed, such as a cookie or a token.

| Version | Main change |
|---|---|
| HTTP/1.1 | connections stay open, one answer at a time on each |
| HTTP/2 | many requests share one TCP connection, headers are compressed |
| HTTP/3 | runs over QUIC on UDP, so one lost packet does not stop the other streams |

With HTTP/2, a lost TCP packet stops all streams on that connection, because TCP delivers bytes strictly in order. This is called head-of-line blocking. QUIC knows the streams, so only one of them waits. It also combines the connection and TLS handshakes into one round trip.

### Adding up the time

A small calculation shows what matters to a distant user.

```python
def first_answer(round_trip, server, new_connection=True):
    trips = 1
    if new_connection:
        trips += 2  # one for TCP and one for TLS 1.3
    return trips * round_trip + server


print("far, new connection:", first_answer(150, 40))
print("far, reused connection:", first_answer(150, 40, new_connection=False))
print("near, new connection:", first_answer(15, 40))
```

Output:
```text
far, new connection: 490
far, reused connection: 190
near, new connection: 85
```

Making the server twice as fast saves 20 milliseconds. Reusing the connection or being near saves hundreds. Always ask first where the time goes.

> When a site is down, check in the same order as the request travels: name, connection, certificate, status code, then the application. Each step has a different owner and a different fix.

### Exercise

You will move `api.example.com` to a new server on Monday at noon. The DNS record has a TTL of 86,400 seconds. Write the plan so that nearly all users are moved within five minutes and nobody gets an error.

### Solution

1. On Saturday, lower the TTL to 60 seconds. All old copies of the record end by Sunday.
2. Prepare the new server and test it by its address.
3. On Monday at noon, change the record. Most clients follow within a minute or two.
4. Keep the old server running, or let it forward requests to the new one, until its traffic is gone, because some clients ignore the TTL.
5. Raise the TTL again.

### Key points

- DNS answers are cached for their TTL, so plan changes ahead.
- A new secure connection costs two round trips with TCP and TLS 1.3 before the request.
- HTTP/2 shares one connection, and HTTP/3 avoids that one lost packet blocks all streams.
- For distant users, the number of round trips matters more than server speed.

### Questions

Question: What happens between typing an address and seeing the page?
Answer: The browser finds the IP address with DNS, using caches first. It opens a TCP connection, agrees on encryption with TLS and checks the certificate, and sends an HTTP request. A load balancer or proxy usually passes it to an application server, and the browser draws the page and loads its other files.

Question: Why is DNS alone a weak tool for switching away from a failed server?
Answer: Resolvers, systems and programs keep the old answer until its TTL ends, and some keep it longer. So a part of the users still goes to the dead server. A load balancer with health checks reacts within seconds and does not depend on caches at the client.

Question: When would you choose UDP over TCP?
Answer: When fresh data matters more than complete data, such as live voice, video calls or fast games. TCP would hold back new packets while it repeats a lost one. The application must then handle loss and order itself.

Question: What problem does HTTP/3 solve that HTTP/2 still has?
Answer: HTTP/2 puts all streams into one TCP connection, so one lost packet stops every stream until it arrives again. HTTP/3 uses QUIC over UDP, where streams are independent, so only the stream with the loss waits. It also sets up connections with fewer round trips.

## Load balancers and stateless servers
One server has a limit, and when it stops, the product stops. You can buy a larger machine. This is **vertical scaling**, or scaling up. It is simple, needs no change in the code, and ends at the largest machine that you can get. Or you run several machines that share the work, **horizontal scaling** or scaling out. It has no fixed end and survives the loss of a machine, but something must distribute the requests. That is the job of a **load balancer**.

```text
                  +-> app server 1 -+
clients -> LB ----+-> app server 2 -+--> database, cache,
                  +-> app server 3 -+    object storage
```

### Servers must not remember

Suppose server 1 keeps the shopping cart of Mina in its memory. Her next request goes to server 2, and the cart is empty. There are two answers.

- **Sticky sessions**: the load balancer sends each user always to the same server. This is quick to set up, but the load can be uneven, and when a server stops, its users lose their data.
- **Stateless servers**: the application server keeps nothing between requests. State lives in a database, a shared cache, or a signed token that the client sends. Any server can answer any request.

Stateless servers are the normal choice. You can add one, remove one or replace one at any time. This also makes **autoscaling** possible: a rule adds servers when the load is high and removes them when it is low. Autoscaling needs some minutes to react, so it does not save you from a sudden peak. Keep a reserve.

### How the balancer chooses

| Method | How it works | Good for |
|---|---|---|
| Round robin | one after the other | equal servers, similar requests |
| Weighted | larger servers get more | mixed machine sizes |
| Least connections | the server with the fewest open requests | requests of very different length |
| Hash of a key | same key goes to the same server | caches on the servers |
| Two random choices | pick two at random, take the less busy | many balancers, large groups |

Round robin counts requests, not work. If every fourth request is heavy, it can send all heavy ones to the same machine.

```python
costs = [9, 1, 1, 1] * 6


def spread(choose):
    load = [0, 0, 0, 0]
    for number, cost in enumerate(costs):
        load[choose(number, load)] += cost
    return load


print("round robin", spread(lambda number, load: number % 4))
print("least work ", spread(lambda number, load: load.index(min(load))))
```

Output:
```text
round robin [54, 6, 6, 6]
least work  [20, 16, 15, 21]
```

Here the second method knows the true work, which a real balancer does not. The number of open requests is a good sign for it, because heavy requests stay open longer.

### Layer 4 and layer 7

A **layer 4** balancer sees only addresses and ports. It passes on TCP connections, is very fast, and works for any protocol. A **layer 7** balancer reads HTTP. It can send `/images` to one group of servers and `/api` to another, end TLS, add headers, and try a failed read again on another server. It does more work per request. A long HTTP/2 connection shows the difference: layer 4 sends the whole connection to one server, while layer 7 can distribute each request in it.

### Health checks

The balancer must know who is alive. It calls a small address such as `/health` every few seconds. After some failures in a row it stops sending traffic to that server, and after some successes it starts again. Two kinds of checks are useful. **Liveness** asks whether the process still works, and a failure means restart it. **Readiness** asks whether it can take traffic now, and a failure means wait.

> Do not let the health check fail whenever the shared database is slow. Then all servers look dead at once, and the balancer has nowhere to send anything. Check mainly what is specific to this one server.

Before you stop a server for an update, tell the balancer to send no new requests, let the running ones finish, and then stop it. This is called **draining**.

### Who balances the balancer?

A single load balancer is a **single point of failure**, a part whose loss stops everything. So it runs at least twice. In a simple setup, the second takes over the address of the first when it stops. In large setups several are active, and DNS or the network routing spreads clients over them. Managed balancers of cloud providers do this for you.

### Exercise

A site has four application servers, sessions in local memory, and sticky sessions. During each release, some users lose their login. Describe the change that fixes this, and how a release works afterwards.

### Solution

Move the sessions to a shared store, such as a cache with a copy on a second machine, under a random session id that the browser keeps in a cookie. Then turn off sticky sessions. For a release, take one server at a time: mark it as not ready, let its requests finish, update it, wait for its readiness check, and go to the next. No login is lost, because no server holds one.

### Key points

- Scaling up is simple and limited. Scaling out needs a load balancer and stateless servers.
- Keep sessions and files outside the application servers.
- Layer 4 passes on connections, and layer 7 understands and routes each HTTP request.
- Health checks take broken servers out, and draining lets you stop a server without errors.
- The balancer itself needs a second one.

### Questions

Question: Why do you want stateless application servers?
Answer: Any server can handle any request, so you can add, remove or replace servers without losing user data. It makes load balancing even and failures harmless. The state moves to stores that are built to keep and copy it.

Question: When is least connections better than round robin?
Answer: When requests take very different times, or when servers differ in speed. Round robin gives each the same number of requests, so a slow server collects open ones. Least connections notices that and sends less there.

Question: What is the difference between a layer 4 and a layer 7 load balancer?
Answer: Layer 4 decides by IP address and port and passes on connections, so it is fast and works for any protocol. Layer 7 reads HTTP, so it can route by path or header, end TLS and retry single requests. It costs more work per request.

Question: Your health check asks the database, and the database has a short problem. What can happen?
Answer: All servers fail the check at the same time, and the balancer removes all of them, so a small problem becomes a full outage. The check should cover the server itself, and requests that need the database should fail on their own with a clear error.

## Proxies, API gateways and content delivery networks
Between the client and your code there are often other programs that take the request first. They look alike in a drawing but do different jobs. This lesson separates them.

### Forward and reverse proxies

A **proxy** passes requests on for someone else. A **forward proxy** stands on the side of the clients. A company may send all traffic of its employees through one, to filter it or to hide the inner addresses. The server sees the proxy, not the client. A **reverse proxy** stands on the side of the servers. The client believes that it talks to the site itself. Behind it can be one server or a hundred.

A reverse proxy usually does several jobs:

- ends TLS, so that certificates live in one place
- compresses answers and serves static files
- keeps a cache of answers
- holds slow clients, so that application threads are free earlier
- balances load, so the same software often does both jobs

Because the application sees the address of the proxy, the proxy adds a header such as `X-Forwarded-For` with the real client address. Trust this header only when your own proxy set it. A client can send any value.

### API gateway

When there are many services behind one address, an **API gateway** is the common entrance. It is a reverse proxy that knows about your API. It checks the login token, applies rate limits, routes `/orders` and `/users` to different services, and records each call. Then these jobs are not written again in each service.

Two dangers come with it. If business rules move into the gateway, each team must wait for changes there. And it is one more part that can stop everything, so it must run several times and stay simple. A service should still check rights on its own data. The gateway knows who the user is, but only the order service knows whose order it is.

### Content delivery network

A **content delivery network** (CDN) is a group of cache servers in many cities. The user talks to the nearest one, the **edge**. If the edge has the file, it answers at once. If not, it gets the file from your server, the **origin**, keeps a copy and answers.

```text
user in Lima -> edge in Lima --(only on a miss)--> origin in Oslo
```

This gives you three things: short distances, far less traffic at the origin, and protection, because the edges can absorb large peaks and many attacks.

| Pull | Push |
|---|---|
| the edge fetches a file at the first request | you upload files to the CDN before |
| simple, the first user waits | no slow first user |
| good for most sites | good for large files and planned releases |

### Controlling what is cached

The origin says with headers what may be kept.

| Header | Meaning |
|---|---|
| `Cache-Control: max-age=3600` | every cache may keep it for an hour |
| `Cache-Control: s-maxage=600` | shared caches such as a CDN: ten minutes |
| `Cache-Control: private` | only the browser may keep it |
| `Cache-Control: no-store` | nobody may keep it |
| `Cache-Control: no-cache` | may keep it, but must ask before each use |
| `ETag: "abc"` | the version of this content |

With an `ETag`, a browser can ask "has it changed since version abc?" The server answers `304 Not Modified` with no body if it has not. This saves the data, but not the round trip.

The best method for scripts, styles and pictures is a **name with a version**: `app.3f9c.js`. The part in the middle is a hash of the content. The file can then be cached for a year, because new content gets a new name. Only the small HTML page that contains the names must stay fresh. So a release needs no clearing of caches.

```python
import hashlib


def versioned(name, content):
    digest = hashlib.sha256(content.encode()).hexdigest()[:8]
    stem, ending = name.rsplit(".", 1)
    return f"{stem}.{digest}.{ending}"


old = versioned("app.js", "let price = 1;")
new = versioned("app.js", "let price = 2;")
same = versioned("app.js", "let price = 1;")
print(old != new, old == same)
```

Output:
```text
True True
```

> The worst CDN mistake is to cache a personal page. If `/account` is sent without `private` or `no-store` and the CDN is told to cache everything, the next visitor may see the account of the last one.

### Dynamic content

A CDN also helps with answers that cannot be cached. The user opens the connection to an edge nearby, which has a warm, open connection to your origin. The handshakes are then short. Some networks can also run small programs at the edge, for tasks such as a redirect by country or a check of a token.

### Exercise

Choose the `Cache-Control` value for four answers: the hashed script `app.3f9c.js`, the public start page that may be one minute old, a list of the user's invoices, and a product image `lamp.jpg` whose content can change without a new name.

### Solution

- `app.3f9c.js`: `public, max-age=31536000, immutable`, because the name changes with the content.
- Start page: `public, max-age=0, s-maxage=60`. The CDN keeps it for a minute, and browsers ask again.
- Invoices: `private, no-store`, because they are personal.
- `lamp.jpg`: a short time such as `max-age=300` with an `ETag`, or better, give the image a name with a version.

### Key points

- A forward proxy acts for clients, and a reverse proxy acts for servers.
- A gateway collects login checks, limits and routing, but business rules stay in the services.
- A CDN brings copies close to users and takes load from the origin.
- Put a content hash into file names, cache those for a long time, and keep the HTML fresh.
- Never let a shared cache store personal answers.

### Questions

Question: What is the difference between a load balancer, a reverse proxy and an API gateway?
Answer: A reverse proxy is any server that takes requests for the servers behind it. A load balancer is about distributing requests over equal servers. A gateway is a reverse proxy with API jobs such as login checks, limits and routing to different services. One product often does all three.

Question: How do you release a new script when browsers have cached the old one for a year?
Answer: The file name contains a hash of its content, so the new version has a new name. The HTML page is not cached for long and points to the new name. Old copies are never asked for again and need no clearing.

Question: Which content should not go into a CDN cache?
Answer: Anything personal or secret, such as account pages, unless the cache key and rights are handled with great care. Data that must be exact at each read, such as stock at checkout, also does not belong there. Mark such answers with `private` or `no-store`.

Question: How can a CDN make an uncached API call faster?
Answer: The TCP and TLS handshakes happen with a nearby edge, so they are short. The edge keeps open connections to the origin and may use a better network path. Only the request itself travels the full distance.
