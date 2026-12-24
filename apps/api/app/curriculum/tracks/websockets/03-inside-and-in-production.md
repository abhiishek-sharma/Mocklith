---
title: Inside the protocol and running it in production
level: advanced
---

## Frames: what is on the wire
After the handshake, both sides send **frames**. A frame has a short header and then the content. If you can read the header, you understand the limits, the close codes and many settings of the libraries.

### The header

```text
byte 0   FIN (1 bit), 3 reserved bits, opcode (4 bits)
byte 1   MASK (1 bit), length (7 bits)
then     0, 2 or 8 more bytes of length
then     4 bytes of mask, only from client to server
then     the content
```

The **opcode** tells the kind:

| Opcode | Kind |
|---|---|
| 0 | continuation of a message |
| 1 | text, always UTF-8 |
| 2 | binary |
| 8 | close |
| 9 | ping |
| 10 | pong |

The length stands in seven bits if it is at most 125. The value 126 means "the next two bytes hold the length", and 127 means "the next eight bytes". So a short message from the server has only two bytes of overhead, and one from the client six.

### FIN and fragments

A message can be split over several frames, for example when its size is not known yet. The first has the opcode of the kind, the others have opcode 0, and the last has FIN set to 1. Your code sees only the whole message. Control frames (close, ping, pong) may come between the pieces, are never split, and hold at most 125 bytes. That is why the reason of a close is limited to 123 bytes: two are used by the code.

### Why the client masks

Every frame from a client is combined with four random bytes by the operation XOR. The server does the same again and gets the content back. This is **no encryption**, because the mask stands beside the data. It protects old proxies between client and server. Without it, a page could send bytes that look like an HTTP request, and a proxy that does not understand WebSockets could store a wrong answer for it. Libraries do the masking for you.

### Encoding and decoding

```javascript
function encode(text, mask) {
  const content = Buffer.from(text);
  if (content.length > 125) throw new RangeError("only short texts here");
  const head = Buffer.from([0b1000_0001, (mask ? 128 : 0) | content.length]);
  if (!mask) return Buffer.concat([head, content]);
  const masked = content.map((byte, index) => byte ^ mask[index % 4]);
  return Buffer.concat([head, mask, masked]);
}

function decode(frame) {
  const length = frame[1] & 127;
  const mask = frame.subarray(2, 6);
  const content = frame.subarray(6, 6 + length);
  return content.map((byte, index) => byte ^ mask[index % 4]).toString();
}

const mask = Buffer.from([1, 2, 3, 4]);
console.log(encode("Hi").toString("hex"));
console.log(encode("Hi", mask).toString("hex"));
console.log(decode(encode("Hi", mask)));
```

Output:
```text
81024869
818201020304496b
Hi
```

`81` is FIN plus opcode 1. `02` is the length, and `48 69` are the letters. In the second line the length has the top bit set, `82`, then follow the mask and the changed letters.

### A server in thirty lines

With the handshake from the last chapter and these frames, you can build a tiny server without any package. The built-in client of Node.js talks to it:

```javascript
import { createHash } from "node:crypto";
import { createServer } from "node:http";

const FIXED = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const server = createServer();

server.on("upgrade", (request, raw) => {
  const key = request.headers["sec-websocket-key"];
  const accept = createHash("sha1").update(key + FIXED).digest("base64");
  raw.write(
    "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n" +
      `Connection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  raw.on("data", (frame) => {
    const opcode = frame[0] & 15;
    const mask = frame.subarray(2, 6);
    const content = frame
      .subarray(6, 6 + (frame[1] & 127))
      .map((byte, index) => byte ^ mask[index % 4]);
    raw.write(Buffer.concat([Buffer.from([frame[0], content.length]), content]));
    if (opcode === 8) raw.end();
  });
});

await new Promise((resolve) => server.listen(0, resolve));
const socket = new WebSocket(`ws://localhost:${server.address().port}`);
socket.onopen = () => socket.send("echo?");
socket.onmessage = (event) => {
  console.log("got", event.data);
  socket.close(1000, "enough");
};
socket.onclose = (event) => {
  console.log("closed", event.code, event.reason);
  server.close();
};
```

Output:
```text
got echo?
closed 1000 enough
```

This server is for learning only. It believes that each piece of data from the network is exactly one frame. In reality a frame can arrive in several pieces, and several frames in one. It also ignores long messages, fragments and wrong input. A real library does all of this and has been tested against many clients. Never use an own one in production.

### Closing in order

Closing takes a small exchange: one side sends a close frame with a code, the other answers with a close frame, and then the TCP connection ends. This is a **clean** close, and `wasClean` is true. If the connection ends without this exchange, the page sees 1006.

### Exercise

Read this frame from a server: `81 05 48 65 6c 6c 6f`. Then say how many bytes of overhead a text of 200 letters has in each direction.

### Solution

`81` means last piece and text. `05` is the length without a mask. The five bytes are `Hello`. A text of 200 bytes is longer than 125, so the length needs two more bytes: from the server 2 + 2 = 4 bytes of overhead, from the client 4 more for the mask, so 8.

### Key points

- A frame has a kind, a length and, from the client, a mask.
- Large messages can be split, and control frames can come in between.
- Masking protects old proxies. It is not encryption, so use `wss`.
- A clean close is an exchange of two close frames.

### Questions

Question: How large is the overhead of a WebSocket message?
Answer: Two bytes for up to 125 bytes of content, four bytes up to 65535, and ten bytes above. Frames from the client have four more bytes for the mask. TCP and TLS add their own.

Question: Why must clients mask their frames?
Answer: So that a page cannot choose the exact bytes on the wire. Otherwise it could send something that looks like HTTP and confuse an old proxy in between, for example to fill its cache with wrong content. It does not hide the content.

Question: What are control frames?
Answer: Close, ping and pong. They are short, at most 125 bytes, cannot be split, and may arrive between the pieces of a longer message, so a ping is answered even during a large transfer.

## Securing WebSockets
A WebSocket is an open door for hours. A mistake at the entrance is worse than with a single request, and some protections of the browser that you know from HTTP do not work here.

### Foreign pages can connect

The browser forbids a page on `evil.example` to read answers of your HTTP API, unless you allow it. This rule does **not** apply to WebSockets. Any page may open a socket to your server, and if the cookie rules permit, the browser adds the session cookie of your user. The foreign page can then read and send in the name of this user. The attack is called **cross-site WebSocket hijacking**.

The protection is the header `Origin`. Compare it with a list during the handshake:

```javascript
const ALLOWED = new Set(["https://www.example.com", "https://admin.example.com"]);

function originIsAllowed(request) {
  return ALLOWED.has(request.headers.origin);
}

const origins = [
  "https://www.example.com",
  "https://www.example.com.evil.example",
  "null",
  undefined,
];
for (const origin of origins) {
  console.log(origin, originIsAllowed({ headers: { origin } }));
}
```

Output:
```text
https://www.example.com true
https://www.example.com.evil.example false
null false
undefined false
```

Compare the whole value. A check with `startsWith` would accept the second one. Programs outside of a browser can send any origin, so this check protects your **users** from foreign pages. It does not replace a sign-in. Set the session cookie to `SameSite=Lax` or `Strict` in addition.

### Who is connecting?

The browser API cannot set an `Authorization` header. The usual ways are:

| Way | Good | Bad |
|---|---|---|
| session cookie | simple, comes along by itself | needs the origin check, same site only |
| first message with a token | token stays out of logs | server must limit unknown connections |
| short ticket in the address | works everywhere | addresses are stored in logs |
| subprotocol field with a token | set by the API | a misuse, visible in some logs |

For a **ticket**, the page asks your API with its normal sign-in for a random value that is valid once and for some seconds. It opens `wss://.../live?ticket=...`, and the server deletes the ticket when it is used. If the address appears in a log, it is worthless by then. Never put a long-lived token into the address.

If the token comes as the first message, give the connection a few seconds. If no valid token has arrived by then, close it. Until then it may do nothing else.

### Rights change while the connection lives

An HTTP request is checked each time. A socket was checked once, perhaps at nine in the morning. At ten the user signs out, loses a role or is blocked. So:

- Close the connections of a user on sign-out and when an account is locked. For this you need a map from user to connections.
- Remember when the token ends. Close with an own code, or let the page send a fresh token over the open connection.
- Check the right for each message on the current data and not on a copy from the start.

### Limits

One client must not be able to stop the server:

- **Size of a message.** The `ws` package allows 100 MB by default, which is far too much. Set `maxPayload` to what you need, such as 64 KB.
- **Messages per second.** Give each connection a budget:

```javascript
class Budget {
  constructor(size, perSecond, now = 0) {
    Object.assign(this, { size, perSecond, left: size, last: now });
  }
  take(now) {
    const refill = ((now - this.last) / 1000) * this.perSecond;
    this.left = Math.min(this.size, this.left + refill);
    this.last = now;
    if (this.left < 1) return false;
    this.left -= 1;
    return true;
  }
}

const budget = new Budget(3, 1);
const times = [0, 10, 20, 30, 1500];
console.log(times.map((time) => budget.take(time)));
```

Output:
```text
[ true, true, true, false, true ]
```

Three messages may come quickly, the fourth is refused, and after a second and a half there is room again. Warn the client the first time, and close with 1008 if it does not stop.

- **Connections** for each user and address, for example at most ten.
- **Time** for the handshake and for the first message.

### Content

What arrives is input from strangers. Check the form and lengths, use parameters for SQL, and never insert received text as HTML in other people's pages. A chat is a perfect place to spread a script to everybody in a room.

### Encryption

Use `wss` only. It also helps in practice: many proxies in hotels or companies disturb open `ws` traffic, but let encrypted traffic pass. Do not log the content of messages, since they are often private.

### Exercise

A game sends `{"type": "score", "points": 9000}` when the player has finished a level. Players appear with impossible scores. The connection uses `wss` and has a sign-in. What is wrong?

### Solution

The server believes the client. Everyone can open the console of the browser and send any message. Encryption protects only the way, and the sign-in says only who is lying. The server must calculate the points itself from the moves of the player, or at least check whether the result is possible in the time that has passed.

### Key points

- The same-origin rule does not protect WebSockets, so check `Origin` in the handshake.
- Sign in with a cookie, a first message or a ticket that works once.
- End connections when a session ends or rights change.
- Limit size, rate, number of connections and time.
- The client is never a source of truth.

### Questions

Question: What is cross-site WebSocket hijacking, and how do you prevent it?
Answer: A foreign page opens a socket to my server, and the browser sends the cookies of the user along. The page can then act as this user. I check the Origin header against a fixed list in the handshake and use SameSite cookies or a token that a foreign page does not have.

Question: How do you authenticate a WebSocket from a browser?
Answer: The API cannot set headers. I use the session cookie together with an origin check, or a token in the first message, or a ticket that is valid once and for some seconds in the address. A normal token does not belong in the address, because addresses end up in logs.

Question: A user signs out in one tab but still receives messages in another. What is missing?
Answer: The server checks only at the start of the connection. On sign-out it must find all connections of this session and close them. Long connections also need a check when the token expires.

Question: Does wss make sure that messages from the client are honest?
Answer: No. It protects against reading and changing on the way. The user controls the page and can send any message, so the server must check rights and values each time.

## Slow clients, memory and performance
A server sends prices 50 times a second. One client is on a bad network in a train and can take only five of them. Where do the other 45 go?

### Backpressure

They wait in the memory of the server. `send` does not fail and does not wait. It adds the message to a buffer for this connection. With one slow client the buffer grows by many kilobytes a second, and with some hundred slow clients the server runs out of memory. All users suffer because of a few.

The answer is to look at the buffer before you send. In `ws` and in the browser it is called `bufferedAmount`:

```javascript
const LIMIT = 100;

class Feed {
  #latest = new Map();
  constructor(socket) {
    this.socket = socket;
  }
  publish(key, value) {
    this.#latest.set(key, value);
    this.flush();
  }
  flush() {
    if (this.#latest.size === 0 || this.socket.bufferedAmount > LIMIT) return;
    this.socket.send(JSON.stringify(Object.fromEntries(this.#latest)));
    this.#latest.clear();
  }
}

const socket = {
  bufferedAmount: 0,
  send(text) {
    console.log("send", text);
  },
};
const feed = new Feed(socket);
feed.publish("ABC", 100);
socket.bufferedAmount = 500;
feed.publish("ABC", 101);
feed.publish("ABC", 102);
feed.publish("XYZ", 7);
socket.bufferedAmount = 0;
feed.flush();
```

Output:
```text
send {"ABC":100}
send {"ABC":102,"XYZ":7}
```

While the client is slow, only the **newest** value of each key is kept. The price 101 is never sent, and nobody misses it. A timer calls `flush` several times a second.

This works for states. For a chat, no message may be dropped. There you have two honest options: keep a limited queue, or close the connection when the buffer passes a limit, for example 1 MB. The client then connects again and loads what it missed by its last number. A client that cannot follow is better off with a clean restart.

| Kind of data | When a client is slow |
|---|---|
| prices, positions, presence | keep only the newest |
| chat, orders | close, and let the client catch up |
| typing notices | drop |

### Memory for each connection

Every open connection costs some memory in the system and the library, often between 10 and 50 KB without your own data. With 100000 connections, each KB that you store for a user is 100 MB. So keep only ids in memory and not whole profiles.

The operating system also counts each connection as an **open file**. The limit is often 1024 for a process, and the server then refuses new clients although processor and memory are free. The error is called `EMFILE` or "too many open files". Raise the limit in the settings of the service.

### Compression

The extension **permessage-deflate** compresses messages. For large JSON texts it saves much. But each connection needs memory for it, up to some hundred KB, and processor time for every message. In the `ws` package it is off by default on the server. Turn it on only after a measurement, and set a lower limit, so that small messages stay as they are.

### Doing less

- Turn a message for many receivers into text once.
- Bundle small changes for 50 milliseconds. People do not see the difference.
- Send differences and not the whole state, if you have numbers to notice gaps.
- Send only what is visible: the page subscribes to the ten rows that it shows.
- Move heavy calculation out of the process that holds the connections. In Node.js, 200 milliseconds of calculation stop every client for 200 milliseconds.

### What to measure

- number of open connections, new and closed ones per second
- messages per second in both directions
- time from receiving a message until it was sent to the last receiver
- the largest and the sum of all `bufferedAmount`
- delay of the event loop
- close codes, since a rise of 1006 shows trouble in the network or a proxy

The use of the processor alone is a bad signal for scaling. A server can be full of quiet connections at 5 percent.

### Exercise

A dashboard gets 200 changes per second, one message each, for 500 users. The processor is at its limit, and the page uses much power as well. Name three changes in the order in which you would try them.

### Solution

First, bundle: collect changes for 100 milliseconds and send one message, so 10 instead of 200 per second for each user. That alone reduces the calls of `send` from 100000 to 5000 a second. Second, let each page subscribe only to the values it shows. Third, turn a bundle into text once for all users who see the same part. The page also draws only ten times a second. Compression would come last, since it costs processor time, which is the problem here.

### Key points

- `send` puts data into a buffer, and slow clients make it grow.
- Drop outdated states, but for messages that must arrive, close and let the client catch up.
- Each connection costs memory and an open file.
- Bundling is usually the greatest gain.
- Scale by connections and message rate, not by processor use alone.

### Questions

Question: What is backpressure with WebSockets?
Answer: The sender produces data faster than the receiver or the network takes it. The data piles up in the send buffer of the connection. I watch bufferedAmount and then drop outdated values, pause the source or close the connection.

Question: One client on a bad network makes the memory of your server grow. What do you do?
Answer: I set a limit for the buffer of each connection. For state data I send only the newest value when there is room. For messages that must not be lost, I close the connection above the limit, and the client loads the missing ones after it returns.

Question: Your server accepts no new connections at about 1000 users, although the processor is idle. Why?
Answer: Probably the limit of open files for the process, which counts each connection. The log shows EMFILE. I raise the limit in the service settings and check the limits of the proxy in front as well.

Question: Is compression for WebSockets always a good idea?
Answer: No. It needs memory for each connection and processor time for each message. It helps with large text messages on slow networks. For small messages it saves nearly nothing.

## Running on many servers
One server is enough for the first users. Then you want a second, because one is full or because it may fail. With normal HTTP that is easy, since any server can answer any request. With WebSockets each user hangs on exactly one server.

### Reaching users on other servers

Mina is connected to server A, and Omar to server B. Both are in room 7. If Mina writes something, A knows only its own connections. So the servers need a common channel:

```javascript
class Bus {
  #listeners = [];
  subscribe(listener) {
    this.#listeners.push(listener);
  }
  publish(event) {
    for (const listener of this.#listeners) listener(event);
  }
}

class Server {
  #local = new Map();
  constructor(name, bus) {
    this.name = name;
    this.bus = bus;
    bus.subscribe((event) => this.deliver(event));
  }
  connect(user, room) {
    this.#local.set(user, room);
  }
  deliver({ room, text }) {
    for (const [user, place] of this.#local) {
      if (place === room) console.log(`${this.name} -> ${user}: ${text}`);
    }
  }
  say(room, text) {
    this.bus.publish({ room, text });
  }
}

const bus = new Bus();
const a = new Server("A", bus);
const b = new Server("B", bus);
a.connect("Mina", "7");
b.connect("Omar", "7");
b.connect("Lena", "8");
a.say("7", "Hello");
```

Output:
```text
A -> Mina: Hello
B -> Omar: Hello
```

The important point: A does not deliver directly to its own users, but sends everything through the bus. So there is one way for all, and nobody gets a message twice.

In reality the bus is a message broker, very often **Redis** with publish and subscribe. Subscribe only to rooms that have members on this server, or each server must handle the messages of the whole system.

### What the bus does not do

Publish and subscribe in Redis stores nothing. A server that is away for two seconds misses everything in between. So save first and publish afterwards. The truth is in the database, and the bus only says "there is something new". If the order must be exact, take the numbers from the database and let each server notice a gap: after 41 comes 43, so load 42.

### Who is online?

The list of online users is now spread over all servers. Store it in a shared place, with an expiry time that each server renews with its heartbeat. If a server crashes, its entries disappear by themselves after, for example, 60 seconds. Without the expiry, the users of a crashed server would be online for ever.

### Load balancers

- The balancer decides once, when the connection opens. The choice "fewest connections" is better than taking turns, because connections live for different times.
- A plain WebSocket needs **no** sticky sessions, since everything runs over one connection. Libraries with a fallback to polling do need them.
- A new server is empty at first. Clients come only when they connect newly. If you scale too late, the full servers stay full.
- Check the time limit for quiet connections in each step of the way.

### Releasing a new version

A release ends all connections of the old servers. If you stop all at once, everybody returns at the same time, signs in, and loads what was missed. This **thundering herd** can bring down the database. A gentle way:

1. Take the old server out of the balancer, so that it gets no new clients.
2. Close its connections in small groups over some minutes, with code 1012 or 1001.
3. Clients wait for a random short time and connect to a new server.
4. After a time limit, end the process.

```javascript
async function drain(clients, groupSize, pause, wait) {
  const list = [...clients];
  for (let start = 0; start < list.length; start += groupSize) {
    const group = list.slice(start, start + groupSize);
    for (const client of group) client.close(1012, "server restarts");
    if (start + groupSize < list.length) await wait(pause);
  }
}

const log = [];
const clients = Array.from({ length: 5 }, (_, index) => ({
  close: (code) => log.push(`${index}:${code}`),
}));
await drain(clients, 2, 1000, async (time) => log.push(`wait ${time}`));
console.log(log.join(" "));
```

Output:
```text
0:1012 1:1012 wait 1000 2:1012 3:1012 wait 1000 4:1012
```

Set the time that your platform gives a stopping process long enough. In Kubernetes the default is 30 seconds.

### Separate the connections from the rules

In larger systems, a thin layer of **gateway** servers holds the connections and knows only who is connected and which rooms they follow. The business rules live in normal services that are released often. The gateways are released rarely, so connections live longer.

### Exercise

With two servers, some users see each message twice. Look at this code: on a message, the server sends it to its own members of the room, and then publishes it on the bus. Each server delivers what it hears from the bus. Explain the mistake and give two repairs.

### Solution

The server that publishes also hears its own event and delivers it a second time to its local members. Repair one: never deliver directly, only when the event comes from the bus. Repair two: put the name of the server into the event, and ignore own events. The first is simpler and gives the same order for all. Clients should also ignore a message number that they already have.

### Key points

- A connection lives on one server, so servers need a shared channel.
- Save to the database first, then publish. The channel may lose events.
- Entries for online users need an expiry time.
- Close connections in small groups during a release.
- Plain WebSockets need no sticky sessions.

### Questions

Question: A chat works with one server. With two, some users do not see each other's messages. Why?
Answer: Each server knows only the connections that it holds. A message must go through a shared channel, such as Redis publish and subscribe, to which all servers listen. Each one then delivers to its own members of the room.

Question: Do WebSockets need sticky sessions?
Answer: A plain WebSocket does not, because the whole communication uses one connection. Socket.IO with its polling fallback does, since several HTTP requests belong to one session. State that a user needs after a new connection must be in a shared store in any case.

Question: How do you release a new version without overloading the system?
Answer: I take one server after the other out of the balancer, close its connections in small groups with a code that means restart, and clients return after a random pause. The database sees a steady stream of returning clients and not all at once.

Question: Redis publish and subscribe lost a message. Is that a bug?
Answer: No. It delivers only to those who listen at that moment and stores nothing. Important messages are saved in the database first, with a number, so that servers and clients can notice a gap and load what is missing.
