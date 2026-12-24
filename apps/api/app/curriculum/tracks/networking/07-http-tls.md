---
title: HTTP and TLS
level: intermediate
---

## HTTP messages, methods and status codes
**HTTP** (Hypertext Transfer Protocol) is the language between browsers, apps and servers. The client sends a **request**, and the server sends a **response**. The protocol is **stateless**: the server treats each request alone and remembers nothing from the one before, unless the messages carry something to connect them.

### The shape of a message

In HTTP/1.1, messages are text. A request has a first line, headers, an empty line and sometimes a body:

```text
POST /orders?draft=1 HTTP/1.1
Host: shop.example.com
Content-Type: application/json
Content-Length: 27
Accept: application/json

{"item": "lamp", "count":2}
```

Every line ends with two characters, `\r\n`. The response looks the same, but the first line has a status:

```text
HTTP/1.1 201 Created
Content-Type: application/json
Location: /orders/815
Content-Length: 11

{"id": 815}
```

`Host` is required, because one server with one address can serve many sites. This program takes a request apart with simple text operations.

```python
import json
from urllib.parse import parse_qs, urlsplit

raw = (b"POST /orders?draft=1 HTTP/1.1\r\nHost: shop.example.com\r\n"
       b"Content-Type: application/json\r\nContent-Length: 27\r\n\r\n"
       b'{"item": "lamp", "count":2}')

head, _, body = raw.partition(b"\r\n\r\n")
first, *lines = head.decode().split("\r\n")
method, target, version = first.split(" ")
headers = {}
for line in lines:
    name, _, value = line.partition(":")
    headers[name.lower()] = value.strip()

url = urlsplit(target)
print(method, url.path, parse_qs(url.query), version)
print(headers["host"], int(headers["content-length"]) == len(body))
print(json.loads(body)["item"])
```

Output:
```text
POST /orders {'draft': ['1']} HTTP/1.1
shop.example.com True
lamp
```

Header names do not depend on upper or lower case, so the program changes them all to lower case.

### Where does the body end?

The receiver must know the size, because the connection stays open for the next message. Either `Content-Length` gives the number of bytes, or the body comes in pieces: `Transfer-Encoding: chunked`. Each piece begins with its size in hexadecimal, and a piece of size 0 ends the body. A server uses this when it does not know the size in advance.

If a proxy and a server disagree about where a request ends, an attacker can hide a second request inside the first. This is **request smuggling**. So servers must reject messages with contradicting sizes.

### Methods

| Method | Purpose | Safe | Idempotent |
|---|---|---|---|
| GET | Read | Yes | Yes |
| HEAD | Like GET, only headers | Yes | Yes |
| OPTIONS | What is allowed here? | Yes | Yes |
| PUT | Replace completely | No | Yes |
| DELETE | Remove | No | Yes |
| POST | Create or process something | No | No |
| PATCH | Change a part | No | Not guaranteed |

**Safe** means that the client asks for no change. **Idempotent** means that sending it twice has the same effect as once. This matters when a connection breaks and you do not know whether the request arrived. A PUT can be sent again. A POST could create a second order. For such cases, APIs accept an **idempotency key**: the client sends a random number, and the server ignores a repeat with the same number.

Never change data with GET. Search engines, browsers that load ahead, and caches call GET addresses on their own.

### Status codes

| Code | Meaning | Remember |
|---|---|---|
| 200, 201, 204 | OK, created, OK without a body | The request worked |
| 301, 308 | Moved permanently | 308 keeps the method |
| 302, 307 | Moved for now | 307 keeps the method |
| 304 | Not modified | Use your cached copy |
| 400 | Bad request | The message itself is wrong |
| 401 | Not signed in | Who are you? |
| 403 | Forbidden | I know you, but no |
| 404, 405 | Not found, method not allowed | Wrong address or method |
| 409 | Conflict | For example, changed by someone else |
| 422 | Content does not fit the rules | The format is right, a value is not |
| 429 | Too many requests | See the header `Retry-After` |
| 500 | Error in the application | Look in its log |
| 502 | Bad gateway | A proxy got a broken answer or none |
| 503 | Not available now | Overload or maintenance |
| 504 | Gateway timeout | A proxy waited too long |

The first digit tells who must act: 4xx means that the client should change something, 5xx means that the server has a problem. Repeating a request after a 400 makes no sense. After a 503, it does, with a growing pause.

### Useful headers

- `Accept` and `Content-Type`: the format that the client wants, and the format of the body.
- `Accept-Encoding: gzip, br` and `Content-Encoding`: compression.
- `Authorization: Bearer ...`: who is asking.
- `Location`: the new address after a 201 or a redirect.
- `Range: bytes=1000-1999`: only a part, for example to continue a download. The answer has status 206.
- `Vary`: which request headers change the answer. Caches need it.

> Do not put secrets into the address. URLs end up in server logs, in the history of the browser, and in the `Referer` header sent to other sites.

### Exercise

Choose the method and the status code: (a) a client deletes order 7, and it works, without a body in the answer, (b) a user who is signed in opens the page of another customer, (c) an API client sends 1000 requests per second and should slow down.

### Solution

(a) `DELETE /orders/7` with 204. (b) `GET` with 403, or 404 if you do not want to tell that the page exists. (c) 429 with a `Retry-After` header.

### Key points

- A message has a first line, headers, an empty line and a body.
- Content-Length or chunked encoding shows where the body ends.
- GET, PUT and DELETE are idempotent, and POST is not.
- 4xx means a problem of the request, and 5xx a problem of the server.

### Questions

Question: What does it mean that HTTP is stateless?
Answer: Each request is complete in itself, and the protocol does not require the server to remember earlier ones. State such as a login is added with cookies or tokens that the client sends each time. This makes it easy to spread requests over many servers.

Question: What is the difference between 401 and 403?
Answer: 401 means that the server does not know who you are, because the credentials are missing or invalid, so signing in may help. 403 means that it knows you, but you are not allowed. Signing in again changes nothing.

Question: What does idempotent mean, and why does it matter for retries?
Answer: Sending the request several times has the same effect as sending it once. If a connection breaks, the client does not know whether the request was processed. Idempotent requests can simply be repeated. For a POST, you need an idempotency key.

Question: What is the difference between 502 and 504?
Answer: Both come from a proxy or load balancer. 502 means that the server behind it refused the connection, closed it or gave an invalid answer. 504 means that it did not answer in time. The first points to a crashed or wrongly configured application, the second to a slow one.

## From HTTP/1.1 to HTTP/2 and HTTP/3
A web page today needs a hundred files or more. The meaning of HTTP has stayed the same for decades: methods, headers and status codes. What changed is how the messages travel. Each version removes a kind of waiting.

### HTTP/1.0 and HTTP/1.1

HTTP/1.0 opened a new TCP connection for each file. HTTP/1.1 keeps the connection open (**persistent connection**, also called keep-alive). But there is only one request at a time. The next one must wait until the answer is complete. The standard has **pipelining** (send several requests without waiting), but the answers must come in order, and it caused so many problems that browsers do not use it.

So browsers open about six connections for each host. Developers invented tricks: joining many scripts into one file, putting small images into one large image, spreading files over several host names.

### HTTP/2

HTTP/2 uses **one** connection for everything. It cuts messages into small binary **frames**. Each frame has a **stream** number, and each request with its response is one stream. The frames of many streams are mixed on the way. This is **multiplexing**.

Headers repeat a lot. HTTP/2 compresses them with **HPACK**: both sides keep a table of headers they have seen and send only a short number.

```python
def http1(sizes, connections):
    free = [0] * connections
    for size in sizes:
        first = free.index(min(free))
        free[first] += size
    return max(free)


def finish_times(sizes):
    left, clock, done = dict(enumerate(sizes)), 0, {}
    while left:
        for stream in list(left):
            clock += 1
            left[stream] -= 1
            if left[stream] == 0:
                done[stream] = clock
                del left[stream]
    return [done[n] for n in range(len(sizes))]


sizes = [6, 1, 1, 2]
print("one after another:", [sum(sizes[:n + 1]) for n in range(4)])
print("mixed frames:     ", finish_times(sizes))
print("two connections, all done at", http1(sizes, 2))
```

Output:
```text
one after another: [6, 7, 8, 10]
mixed frames:      [10, 2, 3, 6]
two connections, all done at 6
```

The numbers are time units. One after another, the small files wait behind the large one and are ready at 7, 8 and 10. With mixed frames, they are ready at 2, 3 and 6. The large one is ready at 10 and not at 6. Mixing does not make the line faster. It only stops small answers from waiting behind a large one. (The third line assumes that each connection has full speed.)

With HTTP/2, the old tricks do harm. Many small files are fine and can be cached one by one. **Server push**, the idea of sending files before the client asks, did not work well in practice, and browsers have removed it.

### The weakness of HTTP/2

TCP delivers bytes in order and knows nothing about streams. If one packet is lost, everything behind it waits, even the frames of other streams. This is head-of-line blocking on the TCP level. On a poor mobile network, HTTP/2 can be slower than six connections of HTTP/1.1, because a loss stops only one of the six.

### HTTP/3 and QUIC

HTTP/3 replaces TCP with **QUIC**, a protocol on top of UDP.

- **Streams are independent.** A lost packet delays only the streams whose data it carried.
- **A faster start.** QUIC joins the transport handshake with TLS 1.3. A new connection is ready after one round trip and not after two. If the client has been there before, it can send data with the first packet (**0-RTT**).
- **It survives a change of the network.** A connection has its own ID and does not depend on the addresses. If your phone changes from Wi-Fi to mobile data, the download goes on.
- **Always encrypted**, including most of the transport information.

0-RTT has a danger: an attacker can record the first packet and send it again (**replay**). So use it only for requests that change nothing.

| Property | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | QUIC over UDP |
| Format | Text | Binary frames | Binary frames |
| Parallel requests | Several connections | Streams | Streams |
| Header compression | No | HPACK | QPACK |
| A lost packet stops | One connection | All streams | Only affected streams |
| New encrypted connection | 2 round trips (TLS 1.3) | 2 round trips | 1 round trip |

### How the client finds the version

For HTTP/2, the client lists its versions during the TLS handshake with **ALPN**, and the server chooses. So no extra round trip is needed. For HTTP/3, the client does not know at first whether the server supports it. The server tells it in a header of an earlier answer (`Alt-Svc: h3=":443"`) or in a DNS record of type HTTPS. If UDP is blocked, the client returns to HTTP/2.

```bash
curl -sI --http2 https://example.com/ | head -1
curl -sI --http3 https://example.com/ | head -1      # only if curl supports it
curl -so /dev/null -w '%{http_version}\n' https://example.com/
```

> Between your load balancer and your application, HTTP/1.1 is often used, although the browser speaks HTTP/2 or HTTP/3 with the load balancer. This is fine, since the network there is short and has few losses. But gRPC needs HTTP/2 on the whole way.

### Exercise

A company moves a site from HTTP/1.1 to HTTP/2. Until now, all scripts were joined into one file of 2 MB. What should change, and why?

### Solution

Split the file into parts by page or feature. With HTTP/2, many files cost no extra connections. After a small change, users must load only one small part again and not 2 MB. Each page loads only what it needs. But do not go to thousands of tiny files, because each still costs some work, and compression is better on larger files.

### Key points

- HTTP/1.1 handles one request at a time on a connection.
- HTTP/2 mixes many streams on one TCP connection, but one lost packet stops them all.
- HTTP/3 uses QUIC over UDP with independent streams and a faster start.
- The meaning of methods, headers and codes is the same in all versions.

### Questions

Question: What problem of HTTP/1.1 does HTTP/2 solve, and which one is left?
Answer: HTTP/1.1 can handle only one request at a time per connection, so a slow answer blocks the next ones. HTTP/2 sends many streams in parallel on one connection. But all of them share one TCP stream, so a single lost packet still holds up everything.

Question: Why does HTTP/3 use UDP?
Answer: TCP is built into operating systems and middleboxes and can hardly be changed, and its strict order is the problem. UDP adds almost nothing, so QUIC can implement reliable, independent streams, encryption and its own handshake in the application.

Question: Is 0-RTT always a good idea?
Answer: It saves a round trip, but an attacker can record the first message and send it again. So it is safe only for requests without side effects, such as a normal GET. Servers should reject other requests in early data.

Question: Do you need to change your application code for HTTP/2?
Answer: Usually not. Methods, headers and status codes stay the same, and the server or load balancer handles the version. But you should review old performance tricks, such as joining all files or using several host names, because they no longer help.

## Cookies, sessions, caching and origins
HTTP forgets everything after each request. Still, you stay signed in, and the shopping cart keeps its content. And a page that you open again appears at once. Headers make all of this possible.

### Cookies

The server sends `Set-Cookie: name=value`. The browser stores it and sends it back with every following request to that site in the header `Cookie`.

```python
from http.cookies import SimpleCookie

cookie = SimpleCookie()
cookie["session"] = "k7Qx92"
cookie["session"]["httponly"] = True
cookie["session"]["secure"] = True
cookie["session"]["samesite"] = "Lax"
cookie["session"]["path"] = "/"
cookie["session"]["max-age"] = 3600
print(cookie.output())

request = SimpleCookie("session=k7Qx92; theme=dark")
print(request["session"].value, request["theme"].value)
```

Output:
```text
Set-Cookie: session=k7Qx92; HttpOnly; Max-Age=3600; Path=/; SameSite=Lax; Secure
k7Qx92 dark
```

The attributes decide about security:

| Attribute | Effect |
|---|---|
| `Secure` | Sent only over HTTPS |
| `HttpOnly` | JavaScript cannot read it, so a script attack cannot steal it |
| `SameSite=Lax` | Not sent with most requests that other sites start, but sent when the user follows a link |
| `SameSite=Strict` | Never sent with requests from other sites |
| `SameSite=None` | Always sent, needs Secure |
| `Max-Age`, `Expires` | Lifetime. Without them, the cookie ends with the browser session |
| `Domain`, `Path` | Where it is sent |

### Sessions and tokens

There are two ways to keep a user signed in.

- **Server session**: the cookie holds only a long random number. The server stores the data under it, often in Redis. You can end a session at once by deleting it. The price is one lookup for each request and shared storage for all servers.
- **Signed token** (such as a JWT): the cookie or header holds the data itself with a signature. Any server can check it without a lookup. But it is valid until it expires. If it is stolen, you cannot easily take it back. So use short lifetimes, for example 10 minutes, and a second token for renewal that is stored on the server.

A signature is not encryption. Everybody can read the content of a normal JWT.

### CSRF

The browser sends cookies automatically. So a foreign page can contain a form that sends a request to your bank, and your cookie goes along. This is **cross-site request forgery** (CSRF). `SameSite` stops most of it. In addition, use a secret token in each form that the foreign page cannot know, and never change data with GET.

### Caching

The fastest request is the one that is not sent. The server tells how long an answer may be used.

- `Cache-Control: max-age=600`: use it for 10 minutes without asking.
- `Cache-Control: no-cache`: store it, but ask each time whether it is still valid.
- `Cache-Control: no-store`: do not store it, for private data.
- `private`: only the browser may store it. `public`: shared caches such as a CDN too.
- `immutable`: it will never change.

When the time is over, the client does not have to load everything again. It asks with a condition. The server had sent an **ETag**, a mark for this version. The client sends it back in `If-None-Match`. If nothing has changed, the answer is `304 Not Modified` without a body.

```python
import hashlib


def respond(content, if_none_match=None):
    etag = '"' + hashlib.sha256(content).hexdigest()[:8] + '"'
    if if_none_match == etag:
        return 304, etag, b""
    return 200, etag, content


page = b"<h1>Prices of March</h1>"
status, etag, body = respond(page)
print(status, len(body))
print(*respond(page, etag)[::2])
status, _, body = respond(b"<h1>Prices of April</h1>", etag)
print(status, body.decode())
```

Output:
```text
200 24
304 b''
200 <h1>Prices of April</h1>
```

The best pattern for a website: give scripts and images a name that contains a hash of their content, such as `app.3f9a2c.js`, with a lifetime of a year and `immutable`. The HTML page gets `no-cache`. After a release, the page names new files, so users get the new version at once, and everything unchanged comes from the cache.

### Same origin and CORS

An **origin** is the combination of scheme, host and port. `https://shop.example.com` and `https://api.example.com` are different origins. A script may send many kinds of requests to another origin, but the browser does not let it **read** the answer. This is the **same-origin policy**. Without it, any page could read your mail while you are signed in.

With **CORS**, the other server can allow it: `Access-Control-Allow-Origin: https://shop.example.com`. For requests that a simple form could not send, for example with JSON or the method DELETE, the browser first asks with an OPTIONS request, the **preflight**.

CORS is a rule for browsers. It does not protect an API from curl or other programs. And an error message about CORS often hides something else: the server answered with an error page that lacks the header.

> Never answer with the origin that the request names and allow credentials at the same time without checking a list. Then every site could read the data of your users.

### Exercise

After a release, some users see the new page with old styles. `style.css` is sent with `max-age=86400`. Explain it and repair it for the future.

### Solution

The page is new, but the browser uses its stored `style.css` for up to one day without asking. Put a hash of the content into the name (`style.8c1d.css`) and set `max-age=31536000, immutable`. The page itself gets `no-cache`. Each release then names a new file. The users who have the old copy now need a new name, because you cannot recall it from their browsers.

### Key points

- Cookies are sent back automatically. Use Secure, HttpOnly and SameSite.
- Server sessions can be ended at once. Signed tokens need no lookup but live until they expire.
- Cache-Control sets the lifetime, and an ETag allows a cheap check with 304.
- The same-origin policy stops scripts from reading other sites, and CORS allows exceptions.

### Questions

Question: What is the difference between `no-cache` and `no-store`?
Answer: `no-cache` allows storing the answer, but the client must check with the server before each use, which often leads to a short 304. `no-store` forbids storing it at all and is meant for private data.

Question: Compare server sessions with JWTs.
Answer: A session stores data on the server and gives the client a random number. It is easy to end but needs a lookup and shared storage. A JWT carries signed data, so each server can check it alone, but it stays valid until it expires. Short lifetimes and a renewal token reduce that problem.

Question: What does HttpOnly protect against, and what not?
Answer: It stops JavaScript from reading the cookie, so an injected script cannot steal the session. The script can still send requests from the page of the user, with the cookie attached. So you must also prevent the injection itself.

Question: A front end on shop.example.com calls an API on api.example.com, and the browser blocks the answer. curl works. Why?
Answer: The two are different origins, and the API does not send the header that allows the shop. Browsers enforce this rule, curl does not. Let the API send Access-Control-Allow-Origin for the shop and answer the preflight request.

## WebSockets, server-sent events and polling
In normal HTTP, only the client can begin. But a chat, a stock price or the progress of a job needs news from the server at any time. There are four ways to get it.

### Four ways

**Short polling.** The client asks every few seconds: "Anything new?" It is simple and works everywhere. But most answers are empty, and news arrives late, on average after half the interval.

**Long polling.** The client asks, and the server holds the request open until there is news or a time limit. Then the client asks again at once. News arrives quickly. Each message costs a full request.

**Server-sent events** (SSE). The client sends one normal request, and the server answers with a stream that never ends (`Content-Type: text/event-stream`). Data flows only from the server to the client. The browser connects again by itself after a break and tells the last event ID it has seen.

**WebSocket.** One connection stays open, and both sides can send messages at any time.

| Way | Direction | Transport | Good for |
|---|---|---|---|
| Short polling | Client asks | Normal requests | Rare changes, simple systems |
| Long polling | Client asks | Normal requests | When nothing else gets through |
| SSE | Server to client | One HTTP response | Notices, progress, streamed text |
| WebSocket | Both | Own protocol after an upgrade | Chat, games, shared editing |

```python
def polling(clients, interval_s, header_bytes=800):
    requests = clients / interval_s
    return round(requests), round(requests * header_bytes * 8 / 1e6, 1)


for interval in (1, 5, 30):
    per_second, mbit = polling(50_000, interval)
    print(f"every {interval:2} s: {per_second:6} requests/s, "
          f"{mbit} Mbit/s of headers")
```

Output:
```text
every  1 s:  50000 requests/s, 320.0 Mbit/s of headers
every  5 s:  10000 requests/s, 64.0 Mbit/s of headers
every 30 s:   1667 requests/s, 10.7 Mbit/s of headers
```

Polling with many clients causes a high load even when nothing happens.

### SSE on the wire

```text
id: 41
event: progress
data: {"done": 60}

id: 42
event: progress
data: {"done": 80}

```

Each event ends with an empty line. After a break, the browser sends `Last-Event-ID: 42`, so that the server can continue from there.

### How a WebSocket starts

It begins as an HTTP request with an **upgrade**:

```text
GET /chat HTTP/1.1
Host: chat.example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: c2FtcGxlIG5vbmNlIDEyMw==
Sec-WebSocket-Version: 13
```

The server answers with `101 Switching Protocols` and a value calculated from the key. This proves that it really understands WebSockets and is not a confused HTTP server.

```python
import base64
import hashlib

FIXED = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


def accept_value(key):
    digest = hashlib.sha1((key + FIXED).encode()).digest()
    return base64.b64encode(digest).decode()


def text_frame(text):
    data = text.encode()
    if len(data) > 125:
        raise ValueError("this sketch handles short messages only")
    return bytes([0b1000_0001, len(data)]) + data


print("Sec-WebSocket-Accept:", accept_value("c2FtcGxlIG5vbmNlIDEyMw=="))
print(text_frame("hello").hex(" "))
```

Output:
```text
Sec-WebSocket-Accept: Vvu2TtoBVdZTDDlH2A/UOvEIClo=
81 05 68 65 6c 6c 6f
```

After that, the connection carries **frames**. The first byte says that this is the last part of a message (1) and that it is text (1). The second byte is the length. So a short message has only 2 bytes of overhead from the server. Frames from the client have 4 more bytes, a random mask that protects old proxies from being tricked. Unlike TCP, WebSockets keep the borders of messages.

Use `wss://`, the encrypted form. Besides security, it helps the connection pass through proxies that do not know WebSockets.

### What is harder with open connections

- **Connections break**, at every change of the network. The client must connect again, with a growing random pause, so that not all clients come back in the same second after a restart. It must then ask for what it missed.
- **Idle connections are closed** by proxies and NAT. Send a ping frame every 20 to 30 seconds.
- **Sign-in**: the browser cannot set its own headers for a WebSocket. Use the cookie and check the `Origin` header, or send a short-lived token as the first message. Without this check, any site can open a connection with the cookie of the user.
- **Many servers**: two users in one chat room can be connected to different servers. The servers must pass on messages to each other, for example through Redis or a message broker.
- **Slow clients**: if a client reads slowly, messages pile up in the memory of the server. Set a limit and close the connection when it is reached.
- **Releases**: open connections do not end by themselves. Tell the clients to connect again before you stop a server.

> Choose the simplest way that fits. If only the server sends, SSE is enough. It works with normal HTTP tools, with load balancers and with HTTP/2, where it costs only one stream. Over HTTP/1.1, note that each SSE stream uses one of the about six connections per host.

### Exercise

Choose a way for each: (a) a page shows the progress of a file conversion, (b) two people edit the same document, (c) a dashboard shows a number that changes once per hour.

### Solution

(a) SSE, because only the server sends, and the browser connects again by itself. (b) WebSocket, because both sides send often and quickly. (c) Polling every few minutes, because an open connection for one message per hour is not worth the work.

### Key points

- Polling is simple but causes load and delay. Long polling reduces the delay.
- SSE streams from the server to the client over normal HTTP and reconnects by itself.
- A WebSocket starts as an HTTP upgrade and then carries messages in both directions.
- Plan for reconnecting, heartbeats, sign-in and several servers.

### Questions

Question: When do you use server-sent events and when a WebSocket?
Answer: If only the server has news, such as progress or notices, server-sent events are simpler, use normal HTTP and reconnect by themselves. If the client also sends often and with low delay, as in a chat or game, a WebSocket is the right choice.

Question: How does a WebSocket connection begin?
Answer: The client sends an HTTP GET with the headers Upgrade and Sec-WebSocket-Key. The server answers with status 101 and a value calculated from the key. From then on, both sides exchange WebSocket frames on the same TCP connection.

Question: A chat works with one server but loses messages with three. What is missing?
Answer: Users in the same room are connected to different servers, and each server knows only its own connections. The servers need a common channel, such as a publish and subscribe system, to pass each message to all servers with members of the room.

Question: After a server restart, all clients reconnect at once and overload it. How do you prevent this?
Answer: Clients wait a random time that grows with each failed try. The server should also close connections in small groups before the restart and limit how many new ones it accepts per second.

## TLS: what it protects and how the handshake works
Anyone between you and a server can read and change normal network traffic: the Wi-Fi owner, a provider, an attacker in the local network. **TLS** (Transport Layer Security) puts a protected channel on top of TCP. HTTPS is HTTP inside TLS. The older name SSL is still used in speech, but the SSL versions are broken and must not be used.

### Three promises

1. **Confidentiality**: nobody on the way can read the content.
2. **Integrity**: nobody can change it without being noticed.
3. **Authentication**: you really talk to the server whose name you typed.

TLS does not hide everything. An observer still sees the IP addresses, the amount of data and the times. The host name is usually visible too, because the client sends it openly at the start (**SNI**, server name indication). A newer extension, Encrypted Client Hello, hides it if both sides support it.

### The tools

- **Symmetric encryption** uses the same key on both sides, for example AES-GCM or ChaCha20-Poly1305. It is very fast. It also adds a proof that nothing was changed. But how do both sides get the same key?
- **Key exchange** solves that. With **Diffie-Hellman**, both sides send a public number and calculate the same secret from it. An observer sees both public numbers but cannot calculate the secret.
- **Signatures** prove identity. The server signs the handshake with its private key, and the client checks it with the public key from the certificate.

This toy version uses tiny numbers. Real keys are so large that trying all values is impossible.

```python
P, G = 2_147_483_647, 7


def public(secret):
    return pow(G, secret, P)


def shared(their_public, my_secret):
    return pow(their_public, my_secret, P)


client_secret, server_secret = 271_828, 314_159
client_public, server_public = public(client_secret), public(server_secret)
print("on the wire:", client_public, server_public)
same = shared(server_public, client_secret) == shared(client_public, server_secret)
print("both have the same secret:", same)
```

Output:
```text
on the wire: 82174768 888777136
both have the same secret: True
```

It works because (G^a)^b equals (G^b)^a. But key exchange alone does not tell you **who** is on the other side. An attacker in the middle could do one exchange with each side. That is why the signature and the certificate are needed.

### The TLS 1.3 handshake

```text
 client                                             server
   | -- ClientHello: random, ciphers, key share, SNI --> |
   | <- ServerHello: chosen cipher, key share ---------- |
   | <- [certificate, signature, finished] encrypted --- |
   | -- [finished] and first request, encrypted -------> |
```

1. The client offers its methods and, at the same time, a public key for the exchange. It guesses which method the server will choose.
2. The server chooses and sends its public key. From here on, both can calculate the keys, and everything else is encrypted.
3. The server sends its certificate and signs the whole conversation so far. So an attacker cannot change the offers of the client to weaker ones.
4. The client checks the certificate, the name, the dates and the signature, and sends its first request.

This costs **one** round trip. TLS 1.2 needed two. Together with TCP, the first request leaves after two round trips.

### Session resumption

After the first connection, the server gives the client a **ticket**. With it, the next connection skips the certificate. In TLS 1.3, the client can even send data in the first message (0-RTT), with the danger of replay.

### Forward secrecy

Both sides create new keys for each connection and throw them away afterwards. If somebody records the traffic today and steals the private key of the server next year, they still cannot read the recording. This is **forward secrecy**. TLS 1.3 always has it. The old method of TLS 1.2, where the client encrypted a secret with the server's public key, did not.

Large quantum computers could break today's key exchange one day. So browsers and servers have started to combine the classic exchange with a new method that should resist them. You get this with updates of your software.

### Settings for a server

- Allow TLS 1.3 and 1.2, and switch off everything older.
- Use the recommended settings of your server or load balancer, and update them.
- Redirect HTTP to HTTPS. Then send the header `Strict-Transport-Security: max-age=31536000`. A browser that has seen it uses only HTTPS for this site from then on. So an attacker cannot stop the redirect (**HSTS**).

```bash
openssl s_client -connect example.com:443 -servername example.com -brief </dev/null
curl -sv https://example.com/ 2>&1 | grep -E 'SSL connection|subject|issuer'
```

### Where TLS ends

Often a load balancer ends the TLS connection and talks to the servers in plain HTTP (**TLS termination**). This is simple, but the data is readable in the internal network. Use TLS there too if the data is sensitive or the network is shared. With **mutual TLS** (mTLS), the client also shows a certificate. Services use it to prove their identity to each other.

> TLS protects the way and not the ends. A site with a valid certificate can still be a fraud, and a hacked server can still lose your data. The lock in the browser only says: you talk privately to the owner of this name.

### Exercise

An attacker records all traffic of a server that uses TLS 1.3 and steals its private key one month later. Can they read the old recordings? What can they do in the future?

### Solution

They cannot read the recordings, because the keys of each connection came from temporary values that no longer exist. But with the private key, they can pretend to be the server toward new clients, if they can also redirect the traffic. So the certificate must be revoked and replaced with a new key at once.

### Key points

- TLS gives confidentiality, integrity and authentication of the server.
- A key exchange creates fresh symmetric keys, and a signature proves who sent the public key.
- TLS 1.3 needs one round trip and always has forward secrecy.
- Observers still see addresses, sizes and usually the host name.

### Questions

Question: Why does TLS use both asymmetric and symmetric cryptography?
Answer: Asymmetric methods let two strangers agree on a secret and prove an identity, but they are slow. Symmetric encryption is very fast but needs a common key. So the handshake uses the first to create the key, and the data uses the second.

Question: Describe the TLS 1.3 handshake.
Answer: The client sends its supported ciphers and a public key share. The server chooses, returns its key share, and then sends its certificate, a signature over the handshake and a finish message, already encrypted. The client checks them, sends its own finish message and can send data at once. It takes one round trip.

Question: What is forward secrecy?
Answer: The keys of each connection come from temporary values that are deleted afterwards. So a stolen long-term private key does not open recorded traffic of the past. TLS 1.3 always provides it.

Question: What can a network observer still learn when you use HTTPS?
Answer: The IP addresses, the time and amount of traffic and normally the host name, which is sent openly in the handshake or can be seen in DNS. The path, the headers, the cookies and the content are hidden.

## Certificates and how to fix their errors
A public key alone says nothing about its owner. A **certificate** connects a public key with a name, signed by somebody whom your computer trusts. Most TLS problems in daily work are certificate problems, and they follow a few patterns.

### What is in a certificate

- The names it is valid for (**subject alternative names**, SAN), such as `example.com` and `*.example.com`
- The public key of the owner
- The issuer: who signed it
- The dates: valid from and valid until
- What it may be used for
- The signature of the issuer

The private key is **not** in it. It stays on the server and must be kept secret.

A **wildcard** covers one level only: `*.example.com` fits `shop.example.com`, but neither `example.com` itself nor `a.b.example.com`. This program follows the rule.

```python
def name_fits(pattern, host):
    pattern_parts = pattern.lower().split(".")
    host_parts = host.lower().split(".")
    if len(pattern_parts) != len(host_parts):
        return False
    first = pattern_parts[0] in ("*", host_parts[0])
    return first and pattern_parts[1:] == host_parts[1:]


for host in ("shop.example.com", "example.com", "a.b.example.com"):
    print(f"{host:17} {name_fits('*.example.com', host)}")
```

Output:
```text
shop.example.com  True
example.com       False
a.b.example.com   False
```

### The chain of trust

Your system has a list of about a hundred or more **root** certificates of **certificate authorities** (CA). A root rarely signs server certificates directly, because its key must be kept extremely safe. It signs **intermediate** certificates, and these sign yours.

```text
 root CA            in the trust store of the client
   |  signs
 intermediate CA    must be sent by the server
   |  signs
 shop.example.com   sent by the server
```

The client builds the chain from your certificate up to a root that it knows, and checks each signature, date and name. The server must send its own certificate **and** the intermediate ones.

### How you get one

The CA must check that you control the name. With the **ACME** protocol, a program does this automatically. Either it puts a file with a given content on your web server (HTTP challenge), or it creates a TXT record (DNS challenge, needed for wildcards). Then it receives the certificate and renews it regularly. The allowed lifetime of public certificates becomes shorter step by step, so renewing by hand no longer makes sense.

All public certificates are written into public logs (**Certificate Transparency**). So the owner of a name can notice a false one. It also means that your internal host names become public if you request public certificates for them.

### Typical errors

| Message | Cause | Fix |
|---|---|---|
| Certificate has expired | Renewal failed, or the server was not reloaded | Renew, reload, monitor the date |
| Name mismatch | Wrong name, missing SAN, wrong server block | Get a certificate with the right names |
| Unable to get local issuer certificate | The server does not send the intermediate certificate | Send the full chain |
| Self-signed certificate | No known CA has signed it | Use a public CA or install your own CA |
| Not yet valid | Wrong clock on the client | Correct the time |
| Unknown CA, only in a container | The image has no root certificates | Install the CA package |

The missing intermediate certificate is a special trap. Browsers often work anyway, because they remember intermediate certificates from other sites or load them. But curl, Java or Python fail. So "it works in my browser" proves nothing.

### Commands

```bash
# what the server really sends
openssl s_client -connect shop.example.com:443 -servername shop.example.com \
  -showcerts </dev/null

# names, issuer and dates in a readable form
openssl s_client -connect shop.example.com:443 -servername shop.example.com \
  </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates \
  -ext subjectAltName

# does the key belong to the certificate? both lines must be equal
openssl x509 -in cert.pem -noout -pubkey | sha256sum
openssl pkey -in key.pem -pubout | sha256sum
```

Without `-servername`, a server with many names may send a different certificate, and you look for an error in the wrong place.

### Revocation

If a private key is stolen, the certificate must be **revoked** before its end. Clients can ask lists or the CA, but in practice many do not check strictly, because the check costs time and can fail. Short lifetimes are the more reliable protection.

### Your own CA

For internal services, companies run a private CA. Its root certificate must be installed on all clients. Its key is very valuable: whoever has it can pretend to be any site toward these clients. This is also how company proxies look into HTTPS traffic, and why such a proxy causes "unknown CA" errors in tools that have their own list of roots.

> Never solve a certificate error by switching off the check (`verify=False`, `curl -k`, `rejectUnauthorized: false`). The traffic is then still encrypted, but you do not know with whom. An attacker in the middle can read everything. Fix the chain, the name or the trust store.

### Monitoring

Renewal can fail quietly for weeks. Check from outside how many days are left, and raise an alarm below, for example, 14 days. Check what the server **sends**, not the file on the disk. A renewed file helps only after the server has loaded it.

### Exercise

A partner reports that their Java program cannot connect to your API: "unable to find valid certification path". In your browser, the site is fine. What do you check, and what is the likely fix?

### Solution

Look at what the server sends with `openssl s_client -showcerts`. If only your own certificate appears, the intermediate one is missing. The browser filled the gap itself, and Java does not. Configure the server with the full chain file (certificate and intermediates). If the chain is complete, the partner's Java version may be too old to know the root, so they must update it.

### Key points

- A certificate connects names with a public key and is signed by a CA.
- The server must send its certificate and all intermediate certificates.
- A wildcard covers exactly one level.
- Never switch off the check. Fix the name, the dates, the chain or the trust store.

### Questions

Question: How does a client decide whether to trust a certificate?
Answer: It builds a chain from the server certificate over intermediates to a root in its own store and checks each signature. It also checks the dates, that the host name is in the certificate, and that the server proved that it has the private key.

Question: A site works in browsers, but curl reports that it cannot find the issuer. Why?
Answer: The server does not send the intermediate certificate. Browsers often have it from other sites or load it, and curl does not. Configure the server to send the full chain.

Question: A colleague fixes a certificate error by turning off verification. The traffic is still encrypted, so what is the problem?
Answer: Without the check, the client accepts any certificate. An attacker in the middle can present their own, read all the data and pass it on. Encryption is worth little if you do not know who is on the other side.

Question: Does `*.example.com` cover `example.com` and `api.eu.example.com`?
Answer: No, neither of them. A wildcard stands for exactly one label. You need extra names in the certificate for the domain itself and for deeper levels.
