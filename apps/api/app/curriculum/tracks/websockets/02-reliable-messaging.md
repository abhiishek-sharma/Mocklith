---
title: Protocols, rooms and lost connections
level: intermediate
---

## The handshake that turns HTTP into a WebSocket
Your WebSocket works on your computer and fails behind the proxy of the company. To find out why, you must know how the connection starts.

### One HTTP request

The client sends a normal `GET` with special headers:

```text
GET /live HTTP/1.1
Host: chat.example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: c2l4dGVlbiBieXRlIGtleQ==
Sec-WebSocket-Version: 13
Origin: https://www.example.com
Cookie: session=...
```

- `Upgrade` and `Connection` ask to change the protocol on this connection.
- `Sec-WebSocket-Key` holds 16 random bytes in Base64.
- `Origin` names the page that opened the connection. Browsers always send it, and scripts in a page cannot change it.
- Cookies for this host come along, as with other requests.

If the server agrees, it answers with status **101 Switching Protocols**. Any other status means no. From the end of these headers on, the same TCP connection carries WebSocket frames and no HTTP.

### The answer key

The server must prove that it understands WebSockets. It takes the key of the client, adds a fixed text from the standard, and calculates a SHA-1 hash:

```javascript
import { createHash } from "node:crypto";

const FIXED = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function acceptValue(key) {
  return createHash("sha1").update(key + FIXED).digest("base64");
}

const key = Buffer.from("sixteen byte key").toString("base64");
console.log(key);
console.log("Sec-WebSocket-Accept: " + acceptValue(key));
```

Output:
```text
c2l4dGVlbiBieXRlIGtleQ==
Sec-WebSocket-Accept: Ie+g9r+I6SGMbPuXkjkAvUhJdto=
```

This is not a protection for secrets, since everybody can calculate it. It only makes sure that a normal web server or a cache, which knows nothing about WebSockets, cannot answer by accident with something that looks right.

### Refusing a client

The handshake is the best moment to say no, since it still has HTTP status codes: 401 without sign-in, 403 for a wrong origin, 404 for an unknown path, 503 when the server is full. With the `ws` package you handle the event `upgrade` of the HTTP server:

```javascript
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const web = createServer();
const sockets = new WebSocketServer({ noServer: true });

web.on("upgrade", async (request, raw, head) => {
  const user = await userFromCookie(request.headers.cookie);
  if (!user) {
    raw.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
    return;
  }
  sockets.handleUpgrade(request, raw, head, (socket) => {
    sockets.emit("connection", socket, request, user);
  });
});
web.listen(8080);
```

`noServer` means that the package does not accept connections by itself. `raw` is the bare TCP connection. After the check, `handleUpgrade` does the handshake.

A page cannot see the status. It only gets `error` and then `close` with code 1006. If the page must know the reason, there is another way: accept the connection, and close it at once with an own code such as 4001.

### Subprotocols

The client can propose names for the format of the messages:

```javascript
const socket = new WebSocket("wss://chat.example.com/live", ["chat.v2", "chat.v1"]);
```

They travel in the header `Sec-WebSocket-Protocol`. The server chooses one and sends it back, and the client reads it in `socket.protocol`. This is a clean way to introduce a new message format while old clients still exist. If the server answers with a name that the client did not offer, the browser ends the connection.

### What proxies do

A proxy must pass on the change of the protocol. Many need a setting for this. For nginx it looks like this:

```text
location /live {
    proxy_pass http://app;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 120s;
}
```

`Upgrade` and `Connection` are meant only for one step of the way, so a proxy removes them unless you say otherwise. The time limit closes a connection on which the server is silent for that long. The typical value without a setting is 60 seconds.

### Typical failures

| Symptom | Likely cause |
|---|---|
| status 200 with a web page | the path goes to the normal web server |
| status 400 or 426 | the upgrade headers were lost on the way |
| status 403 | the origin check refuses |
| status 502 or 504 | the proxy does not reach the server |
| drops after 60 quiet seconds | time limit of a proxy |
| works with `wss`, not with `ws` | an old proxy in between changes open traffic |

WebSockets can also run inside HTTP/2 connections, with another form of the start. Browser and server agree on it, and your code does not change.

### Exercise

You send the handshake with `curl` and get `HTTP/1.1 200 OK` and the HTML of the start page. The server for WebSockets runs on the same machine. What is wrong?

### Solution

The request reached the normal web server, not the WebSocket server. Either the path is wrong, or the proxy has no rule for it, or the rule does not pass on the upgrade headers, so the request looked like a normal `GET`. Send the same request directly to the port of the WebSocket server. If 101 comes back there, the fault is in the proxy.

### Key points

- A WebSocket begins as an HTTP `GET` with `Upgrade` headers and the answer 101.
- The accept value proves that the server knows the protocol. It is not a secret.
- Refuse clients during the handshake, where HTTP status codes exist.
- Subprotocols are names for message formats and help with new versions.
- Proxies must pass on the upgrade headers and need a fitting time limit.

### Questions

Question: Describe the WebSocket handshake.
Answer: The client sends an HTTP GET with Upgrade, Connection, a version and a random key. The server answers with 101 and a hash made from the key and a fixed text. After this the same TCP connection carries WebSocket frames in both directions.

Question: What is Sec-WebSocket-Accept for? Is it a security feature?
Answer: It proves that the server really understood a WebSocket request and is not an ordinary HTTP server or cache that answers by accident. It does not authenticate anybody and does not encrypt, since the calculation is public.

Question: WebSockets work locally but fail behind a reverse proxy. What do you check?
Answer: Whether the proxy uses HTTP/1.1 to the server and passes on Upgrade and Connection, whether the path goes to the right server, and what status comes back. If the connection opens and drops later, I look at the idle time limit.

Question: What is a subprotocol?
Answer: A name for the format of the messages that both sides agree on in the handshake, for example chat.v2. It allows a server to support an old and a new format at the same address.

## Designing the messages
A WebSocket moves texts and bytes. It does not know what a message means, whether it was handled, or to which question an answer belongs. HTTP gave you methods, paths and status codes. Now you must agree on such things yourself. This agreement is your **application protocol**.

### An envelope

Give every message the same outer form, usually JSON:

```json
{ "type": "room.say", "id": "c-17", "data": { "room": "7", "text": "Hello" } }
```

- `type` says what the message is. Names with a prefix, such as `room.say`, keep order.
- `id` is a number that the sender chose, for messages that need an answer.
- `data` holds the content.

Write a table with all types: who sends it, what `data` contains, what the answer is. This table is the document that client and server developers share. With TypeScript, make it a type that both sides import.

### Requests and answers

"Did the server save my message?" WebSockets give no answer to that. The sender puts an id into the request, and the receiver copies it into the reply. The sender keeps a promise for each open id:

```javascript
class Caller {
  #next = 1;
  #open = new Map();
  constructor(send) {
    this.send = send;
  }
  call(type, data, limit = 5000) {
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#open.delete(id);
        reject(new Error(`${type} got no answer`));
      }, limit);
      this.#open.set(id, { resolve, reject, timer });
      this.send({ id, type, data });
    });
  }
  receive({ replyTo, error, data }) {
    const waiting = this.#open.get(replyTo);
    if (!waiting) return;
    clearTimeout(waiting.timer);
    this.#open.delete(replyTo);
    if (error) waiting.reject(new Error(error));
    else waiting.resolve(data);
  }
}

const sent = [];
const caller = new Caller((message) => sent.push(message));
const first = caller.call("say", { text: "one" });
const second = caller.call("say", { text: "two" });
caller.receive({ replyTo: 2, data: "saved two" });
caller.receive({ replyTo: 1, error: "too long" });
console.log(await second);
console.log(await first.catch((error) => error.message));
```

Output:
```text
saved two
too long
```

The answers may come in another order, because each one finds its promise by the id. The time limit matters: if the connection breaks, no answer will ever come. When the socket closes, reject all open promises.

### Errors

Decide on one form for errors, such as `{"replyTo": 17, "error": "too_long", "detail": "..."}`. The code is for programs and stays stable. Do not close the connection because of one wrong message, since the next ones may be fine. Close it when the client breaks the rules again and again or sends something that no honest client would send.

### Close codes

| Code | Meaning | Who uses it |
|---|---|---|
| 1000 | normal end | both |
| 1001 | page left, or server goes down | both |
| 1002 | protocol error | the library |
| 1003 | kind of data not supported | server |
| 1006 | no proper end | never sent, only reported |
| 1008 | a rule was broken | server |
| 1009 | message too large | the library |
| 1011 | unexpected error in the server | server |
| 1012 | server restarts | server |
| 1013 | try again later | server |
| 4000 to 4999 | yours | both |

Own codes help the client to decide. For example 4001 "sign in again" means that a new connection with the same token is useless, and 4009 "opened in another window" means do not connect again at all.

### Checking what comes in

Check every message on the server: the type is known, the fields exist, texts are not too long, and the user may do this in this room. The checks run for **each** message, since a user who was allowed to join an hour ago may have lost the right.

### Versions

Old pages stay open for days, so the server will meet old clients. Add new fields and types freely. Both sides ignore what they do not know. For a break in the format, use a new subprotocol or a version in the path. A message such as `{"type": "please.reload"}` for very old pages is worth its few lines.

### JSON or binary?

JSON is easy to read and good enough for most uses. For many small messages, such as positions in a game 30 times a second, a binary format saves a lot. Positions of 100 players as JSON may need 4000 bytes, and as pairs of 16-bit numbers 400. Measure first, because you lose the comfort of reading messages in the browser tools.

### Exercise

A client sends "say" and gets no answer because the connection breaks. After the new connection it sends the message again. The chat now shows it twice. Change the protocol so that this cannot happen.

### Solution

The client gives each message a unique id that it creates once, for example `clientId` with a random UUID, and sends the same id again after a break. The server stores it with the message, with a unique rule for user and id. If the id exists already, the server saves nothing and sends the same answer as the first time. The number `id` for matching answers is not enough, since it starts at 1 again after a reload.

### Key points

- A WebSocket has no meaning, answers or errors of its own, so you define them.
- Put a type into each message and an id into those that need an answer.
- Give open requests a time limit, and reject them when the connection closes.
- Check the content and the rights for every single message.
- Ignore unknown fields and types, so that old and new versions can talk.

### Questions

Question: How does a client know which answer belongs to which request on a WebSocket?
Answer: It puts a unique id into the request, and the server copies it into the answer. The client keeps a map from ids to open promises. Each needs a time limit, because after a break no answer comes.

Question: Is a message delivered when send returns without an error?
Answer: No. It only lies in a buffer of the sender. The connection may break before it arrives, or the server may crash before it is saved. If it matters, the receiver must confirm it with a message of its own.

Question: How do you avoid duplicate messages after a reconnect?
Answer: The client creates one unique id for each message and uses it again when it repeats the message. The server stores the ids and ignores one that it already has. So the repeat is harmless.

Question: What do you use own close codes for?
Answer: To tell the client why the server ended the connection, so that it can react correctly. For one code it signs in again, for another it waits, and for a third it does not connect again at all.

## Rooms, presence and broadcasting
A message in a chat goes to the people in one room, not to all users of the service. So the server needs to know who is in which room, and it must keep this list right while people come, go and lose their connection.

### Two maps

One map leads from room to members. A second one leads from a connection to its rooms, so that leaving is quick:

```javascript
class Rooms {
  #members = new Map();
  #joined = new Map();

  join(client, room) {
    if (!this.#members.has(room)) this.#members.set(room, new Set());
    this.#members.get(room).add(client);
    if (!this.#joined.has(client)) this.#joined.set(client, new Set());
    this.#joined.get(client).add(room);
  }

  leave(client, room) {
    this.#members.get(room)?.delete(client);
    if (this.#members.get(room)?.size === 0) this.#members.delete(room);
    this.#joined.get(client)?.delete(room);
  }

  drop(client) {
    const rooms = [...(this.#joined.get(client) ?? [])];
    for (const room of rooms) this.leave(client, room);
    this.#joined.delete(client);
    return rooms;
  }

  send(room, message, except) {
    const text = JSON.stringify(message);
    for (const client of this.#members.get(room) ?? []) {
      if (client !== except) client.send(text);
    }
  }
}

const client = (name) => ({ name, send: (text) => console.log(name, text) });
const [mina, omar, lena] = ["mina", "omar", "lena"].map(client);
const rooms = new Rooms();
rooms.join(mina, "7");
rooms.join(omar, "7");
rooms.join(lena, "8");
rooms.send("7", { type: "said", text: "Hi" }, mina);
console.log(rooms.drop(omar));
rooms.send("7", { type: "said", text: "Anyone?" }, mina);
```

Output:
```text
omar {"type":"said","text":"Hi"}
[ '7' ]
```

After Omar has left, nobody hears the second message. Empty rooms are deleted, or the map would keep every room that ever existed. `drop` returns the rooms, so the caller can tell the others who left.

### Joining is a permission

`{"type": "join", "room": "7"}` is a request and not an order. The server checks whether this user may enter the room, exactly as with an HTTP request. Check again when sending. And when somebody is removed from a room in the database, the running connection must be thrown out as well, for example by an internal event.

### The sender's own message

Should the sender get its own message back? There are two ways:

- **Send to all, also to the sender.** The page shows the message only when it comes back. Then everybody sees the same order. The sender notices a short delay.
- **Show it at once, confirm later.** The page displays the message in gray, and the answer of the server makes it final. This feels faster and needs a little more code.

In both cases, the server sets the time and the order. The clocks of the clients are wrong too often.

### Presence

"Mina is online" is called **presence**. It looks easy and has two traps.

First, a user can have several connections: two tabs and a phone. The user is offline only when the last one is gone. So count connections for each user.

Second, short breaks are normal. If you report each one, names blink all the time. Wait some seconds before you announce that somebody has left, and stay silent if the person returns in time.

```javascript
const connections = new Map();

function changed(user, step) {
  const before = connections.get(user) ?? 0;
  const after = before + step;
  if (after === 0) connections.delete(user);
  else connections.set(user, after);
  if (before === 0) return `${user} is online`;
  return after === 0 ? `${user} is offline` : "no news";
}

for (const step of [+1, +1, -1, -1]) console.log(changed("mina", step));
```

Output:
```text
mina is online
no news
no news
mina is offline
```

### The cost of a broadcast

If 1000 people are in a room and each writes one message a minute, the server receives 1000 messages and sends a million. The number grows with the **square** of the size. Ways to limit this:

- Collect changes for 50 or 100 milliseconds and send them as one message.
- For values such as positions, send only the newest and drop the older ones.
- Show "typing" and presence only in small rooms, or only as a number.
- Limit how many messages a user may send in a period.

### What about history?

A room in memory knows only the present. Save messages in a database **before** you send them to others. Otherwise somebody sees a message that no longer exists after a restart. New members load the last messages by HTTP or as the first message after joining.

### Exercise

A document can be opened by many people, and the page shows the names of those who have it open. After a crash of the network at one office, 20 names stay in the list for ever. Why, and what is missing?

### Solution

When the network disappears, no close message reaches the server. The sockets look open, so `close` never fires and nobody is removed. The server needs a heartbeat that finds dead connections and ends them. Then the normal clean-up runs. The next lesson shows how.

### Key points

- Keep a map from room to members and one from connection to rooms.
- Clean both up when a connection ends, and delete empty rooms.
- Check rights when joining and when sending.
- A user can have several connections, so count them for presence.
- The work of a broadcast grows with senders times receivers.

### Questions

Question: How do you implement chat rooms on one server?
Answer: With a map from room name to a set of connections and a second map from a connection to its rooms. Sending goes through the set of the room. When a connection closes, I remove it from all its rooms and delete rooms that are empty.

Question: A user has two tabs open and closes one. The others see "offline". What is wrong?
Answer: The server treats connection and user as the same. It must count the connections of each user and announce offline only when the last one has ended, best after a short waiting time.

Question: Why do you save a message before you send it to the room?
Answer: If the server crashed after sending and before saving, some people would have seen a message that nobody can find later. After saving, sending can be repeated, because clients can load what they missed.

Question: What happens to the load when a room grows from 100 to 1000 active people?
Answer: Ten times as many senders reach ten times as many receivers, so about a hundred times as many messages leave the server. I bundle messages, drop outdated ones and limit features such as typing notices in large rooms.

## Heartbeats and connecting again
A laptop goes to sleep. A phone changes from Wi-Fi to the mobile network. A cable is pulled. In none of these cases does anybody say goodbye. The other side still believes that the connection is open, sometimes for many minutes, because TCP notices the loss only when it tries to send and gets no answer for a long time.

### Heartbeats from the server

The protocol has small control messages for this: **ping** and **pong**. Whoever gets a ping must answer with a pong. Browsers do this by themselves, and the page does not notice. The server sends a ping regularly and ends connections that did not answer:

```javascript
const INTERVAL = 30_000;

server.on("connection", (socket) => {
  socket.isAlive = true;
  socket.on("pong", () => (socket.isAlive = true));
});

setInterval(() => {
  for (const socket of server.clients) {
    if (!socket.isAlive) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
}, INTERVAL);
```

In each round the flag is set to false, and a pong sets it back to true. If it is still false in the next round, the client was silent for a whole interval. `terminate` cuts the connection at once. `close` would wait for an answer that never comes. In both cases the event `close` fires, and your clean-up runs.

Pings have a second use: they keep the connection busy, so that proxies with a time limit for quiet connections do not close it. The interval must be shorter than the shortest limit on the way.

### Heartbeats for the page

A page can neither send pings nor see them. If the network dies, the page may not notice either. So send a small message of your own, for example `{"type": "ping"}` every 25 seconds, and expect any message within some seconds. If nothing comes, close the socket and connect again.

Also use the events of the browser. `online` tells that a network is back, and `visibilitychange` that the user returned to the tab. Both are good moments to check the connection at once. In background tabs, browsers slow down timers, so do not rely on exact intervals there.

### Connecting again with growing pauses

After a break, connect again. But not at once and not at a fixed interval. If a server with 50000 clients restarts, all of them would come back in the same second, and the server would fall over again. The solution is **exponential backoff with jitter**: the pause doubles with each failure up to a maximum, and a random part spreads the clients.

```javascript
function pause(attempt, random) {
  const limit = Math.min(30_000, 1000 * 2 ** attempt);
  return Math.round(limit / 2 + (limit / 2) * random);
}

for (const attempt of [0, 1, 2, 5, 9]) {
  console.log(attempt, pause(attempt, 0), pause(attempt, 1));
}
```

Output:
```text
0 500 1000
1 1000 2000
2 2000 4000
5 15000 30000
9 15000 30000
```

The columns show the shortest and the longest pause for each attempt. In the page, the last parameter is `Math.random()`.

```javascript
let attempt = 0;

function connect() {
  const socket = new WebSocket("wss://chat.example.com/live");
  socket.addEventListener("open", () => {
    attempt = 0;
    catchUp(socket);
  });
  socket.addEventListener("message", (event) => receive(event.data));
  socket.addEventListener("close", (event) => {
    if ([4001, 4009].includes(event.code)) return showSignIn();
    setTimeout(connect, pause(attempt++, Math.random()));
  });
}
```

`attempt` goes back to 0 only after success. Some close codes mean that a new try is useless, so they end the loop. It is a little safer to reset the counter only after the connection has lived for some seconds. Otherwise a server that accepts and closes at once gets a new connection every second.

### What did I miss?

While the connection was down, messages went by. Three strategies:

1. **Load the state again.** After connecting, ask for the current state by HTTP. Simple, and right for small data.
2. **Continue from a number.** The server numbers the messages of each room. The client remembers the last number and sends `{"type": "resume", "room": "7", "after": 1042}`. The server sends everything that is newer.
3. **Do nothing.** For values that are replaced every second, such as a price, the next message repairs everything.

Without one of these, users have gaps in their chat and do not even know it.

### Show the state

Tell the user when the connection is lost, but not for every blink. A small line "Connecting again" after two seconds without connection is honest. Keep messages that the user writes meanwhile, and mark them as not sent.

### Exercise

The server pings every 90 seconds. Behind the load balancer, quiet connections drop after 60 seconds, and busy ones do not. Explain this and give the fix. Then say how long a dead client can stay in the list with an interval of 30 seconds and the code above.

### Solution

The load balancer closes connections without traffic for 60 seconds, and the ping comes too late. Set the interval clearly below the limit, for example to 30 seconds, or raise the limit. A client that dies right after its pong stays nearly 60 seconds: in the next round the flag becomes false, and only the round after that finds it still false.

### Key points

- A lost network sends no message, so only heartbeats find dead connections.
- The server sends pings and ends clients that do not answer in time.
- Pages need their own small heartbeat message.
- Connect again with growing pauses and a random part.
- After a new connection, close the gap: load the state or continue from a number.

### Questions

Question: Why are heartbeats needed although TCP is reliable?
Answer: TCP repeats lost packets, but it notices a dead partner only after a long time, and on a quiet connection perhaps never. A regular ping finds it within one or two intervals. It also keeps proxies from closing quiet connections.

Question: Why add a random part to the pause before connecting again?
Answer: When a server restarts, all clients lose their connection at the same moment. With equal pauses they would return together and overload it again. The random part spreads them over time.

Question: Can JavaScript in a page send WebSocket pings?
Answer: No. The browser answers pings from the server by itself, but the API has no method for sending them. If the page must detect a dead connection, it sends a normal small message and expects an answer.

Question: After a reconnect, some chat messages are missing. How do you solve this?
Answer: The server gives each message in a room a growing number and stores it. The client remembers the last number it saw and asks for everything after it when it connects again. The server sends the missing ones before the new ones.

## Server-sent events, Socket.IO and other choices
You do not have to build everything of the last lessons yourself. This lesson compares the plain WebSocket with a simpler technique and with a library that sits on top.

### Server-sent events in practice

An SSE answer has the content type `text/event-stream` and consists of short blocks, each ended by an empty line:

```text
id: 41
event: price
data: {"symbol": "ABC", "cents": 1250}

: a comment that keeps the connection busy

id: 42
event: price
data: {"symbol": "ABC", "cents": 1260}

```

`event` is a name, `data` the content, and `id` a mark. If the connection breaks, the browser connects again after some seconds and sends the last mark in the header `Last-Event-ID`. The server can then continue where it stopped. What you built by hand in the last lesson is already there.

```javascript
import { createServer } from "node:http";

const toEvent = (id, name, data) =>
  `id: ${id}\nevent: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

const server = createServer((request, response) => {
  const last = Number(request.headers["last-event-id"] ?? 0);
  response.writeHead(200, { "content-type": "text/event-stream" });
  for (const id of [1, 2, 3].filter((number) => number > last)) {
    response.write(toEvent(id, "price", { cents: 1200 + id }));
  }
  response.end();
});

await new Promise((resolve) => server.listen(0, resolve));
const url = `http://localhost:${server.address().port}`;
const answer = await fetch(url, { headers: { "last-event-id": "1" } });
console.log((await answer.text()).trim());
server.close();
```

Output:
```text
id: 2
event: price
data: {"cents":1202}

id: 3
event: price
data: {"cents":1203}
```

A real server would not call `end`, but keep the answer open and write whenever something happens. In the page:

```javascript
const source = new EventSource("/prices");
source.addEventListener("price", (event) => show(JSON.parse(event.data)));
```

Limits: only text, only one direction, and `EventSource` cannot send own headers, so sign-in uses cookies. With HTTP/1.1 a browser opens only about six connections to one host, and each open tab uses one. With HTTP/2 this problem disappears. Some proxies collect answers before they pass them on. Turn this buffering off for the path.

### Socket.IO

**Socket.IO** is a library with a server for Node.js and clients for the browser and other systems. It adds to a connection:

- names for events and answers to them (acknowledgements)
- rooms and namespaces
- heartbeats and new connections with pauses
- another way with long polling if WebSockets are blocked
- adapters that connect several servers

```javascript
io.on("connection", (socket) => {
  socket.join("room-7");
  socket.on("say", (text, reply) => {
    io.to("room-7").emit("said", { text });
    reply({ ok: true });
  });
});
```

> Socket.IO is not a WebSocket server. It has its own format on top. A plain `new WebSocket(...)` cannot talk to it, and a Socket.IO client cannot talk to a plain WebSocket server.

By default a client starts with long polling and changes to a WebSocket afterwards. Several HTTP requests then belong to one session. With more than one server, the load balancer must send them all to the same one, called **sticky sessions**, or you allow only the WebSocket transport.

Messages arrive in order, but by default at most once: what is sent while a client is away may be lost. For important data you still need numbers and a database.

### Other techniques you should know

- **WebRTC** connects two browsers directly, for video, voice and data. It needs a server to find each other, and often a WebSocket is used for that.
- **WebTransport** offers several streams and messages without guaranteed delivery on top of HTTP/3. Its support in servers and tools is younger than that of WebSockets.
- **Push notifications** reach users whose page is closed. An open connection cannot do that.
- **MQTT** is a small protocol for devices, with topics and levels of delivery. It can run over WebSockets.
- **Hosted services** keep the connections for you, and your server only sends HTTP requests to them. This saves work and costs money and independence.

### A decision table

| Situation | Choice |
|---|---|
| only server to page | SSE |
| both directions, own simple protocol, several languages | plain WebSocket |
| Node.js on both sides, rooms and answers wanted quickly | Socket.IO |
| video or voice | WebRTC |
| user is not on the page | push notification |
| no wish to run many open connections | hosted service |

### Exercise

A colleague connects with `new WebSocket("wss://example.com")` to a Socket.IO server and gets no `connection` event on the server. Then the same app fails with two servers and works with one. Explain both.

### Solution

The browser class speaks plain WebSocket, and the server expects the format of Socket.IO on its own path, so the client must use the Socket.IO library. With two servers, the first polling requests of a session reach different servers, and the second one does not know the session. Turn on sticky sessions or allow only the WebSocket transport, and add an adapter, so that rooms work across servers.

### Key points

- SSE is plain HTTP, connects again by itself and continues from the last id.
- Socket.IO adds rooms, answers and new connections, with its own format.
- Both ends must use the same technique.
- Libraries do not guarantee that nothing is lost.

### Questions

Question: What does Socket.IO give you over plain WebSockets, and what does it cost?
Answer: Named events, acknowledgements, rooms, heartbeats, reconnecting, a fallback to polling and adapters for several servers. The cost is a format of its own, so all clients need the library, more bytes for each message, and sticky sessions if polling is allowed.

Question: How does SSE continue after a break?
Answer: The server gives each event an id. The browser connects again by itself and sends the last id it received in the Last-Event-ID header. The server then sends the events after that id, if it still has them.

Question: Users with seven open tabs report that the page hangs. You use SSE over HTTP/1.1. Why?
Answer: The browser allows about six connections to one host with HTTP/1.1, and each tab holds one open for SSE. The seventh tab and all normal requests must wait. HTTP/2 solves it, since many streams share one connection.

Question: When would you choose WebRTC instead of WebSockets?
Answer: For video, voice or fast data between two users, where the way through a server costs time and money. It is more complex and needs servers for finding the partner and for networks that block direct connections.

## Testing and debugging live connections
A WebSocket is harder to observe than a request. There is no address to open and no single answer. The right tools and a simple structure help a lot.

### Looking at a connection

**In the browser:** open the developer tools, then the network tab, and reload the page. Choose the filter for WebSockets, click the connection, and look at three places: the headers with status 101, the list of messages, and the time. A socket that was opened before you opened the tools does not appear.

**In the terminal:** `wscat` and `websocat` are small clients:

```bash
npx wscat -c wss://chat.example.com/live -H "Cookie: session=abc"
```

You type a line and see what comes back. In this way you can test a server without its page. API apps such as Postman can open WebSockets too.

**The handshake alone** can be tested with `curl`. You see at once which status comes back and from which program:

```bash
curl -i -N --http1.1 https://chat.example.com/live \
  -H "Connection: Upgrade" -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Version: 13" \
  -H "Sec-WebSocket-Key: c2l4dGVlbiBieXRlIGtleQ=="
```

### Separate logic and transport

If the rules stand inside the `message` function, each test needs a network. Write a class that knows only an object with `send`. Then most tests are quick and exact:

```javascript
class Vote {
  #voices = new Map();
  #clients = new Set();

  connect(client) {
    this.#clients.add(client);
    client.send({ type: "result", yes: this.#count() });
  }
  disconnect(client) {
    this.#clients.delete(client);
  }
  receive(user, message) {
    if (message.type !== "vote") return;
    this.#voices.set(user, message.yes === true);
    for (const client of this.#clients) {
      client.send({ type: "result", yes: this.#count() });
    }
  }
  #count() {
    return [...this.#voices.values()].filter(Boolean).length;
  }
}

const seen = [];
const client = { send: (message) => seen.push(message.yes) };
const vote = new Vote();
vote.connect(client);
vote.receive("mina", { type: "vote", yes: true });
vote.receive("mina", { type: "vote", yes: true });
vote.receive("omar", { type: "vote", yes: true });
vote.disconnect(client);
vote.receive("lena", { type: "vote", yes: true });
console.log(seen);
```

Output:
```text
[ 0, 1, 1, 2 ]
```

The test shows three rules: a new client gets the present result, a second vote of the same user does not count twice, and after leaving nothing is sent.

### Tests with a real connection

A few tests should use a real server on a free port. The difficult part is waiting. Never write "sleep for one second". Wait for the exact message, with a time limit:

```javascript
import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { WebSocketServer } from "ws";

function nextMessage(socket, limit = 2000) {
  const signal = AbortSignal.timeout(limit);
  return once(socket, "message", { signal }).then(([event]) => event.data);
}

test("answers a message", async () => {
  const server = new WebSocketServer({ port: 0 });
  server.on("connection", (socket) =>
    socket.on("message", (data) => socket.send(`you said: ${data}`)),
  );
  await once(server, "listening");
  const socket = new WebSocket(`ws://localhost:${server.address().port}`);
  await once(socket, "open");

  const answer = nextMessage(socket);
  socket.send("hello");
  assert.equal(await answer, "you said: hello");

  socket.close();
  await once(socket, "close");
  server.close();
});
```

Note the order: `nextMessage` is called **before** `send`. If you begin to listen afterwards, a fast answer can be missed, and the test fails once a week.

If a server sends a greeting at once, begin to listen directly after creating the socket and not after `open`.

### Tests for the client side

For code in the page, put the class for the connection behind a parameter, or replace the global `WebSocket` with a fake that has `send`, `readyState` and events. With fake timers you can then check the pauses between attempts without waiting. End to end tools for browsers can also watch and replace WebSocket messages.

### Test the unpleasant cases

- The server stops while clients are connected. Do they come back, and is the gap closed?
- A client sends broken JSON, an unknown type, or a message of 10 MB.
- Two connections of the same user.
- A client connects and never reads.
- A token expires while the connection is open.

For breaks you do not need to pull a cable. Browser tools can switch a page to "offline", and stopping the server process works too.

### Load

Before a release, find out how many connections one server can hold. A load tool opens thousands of them slowly, sends as many messages as real users would, and measures the time until a message has reached the others. One test computer has a limited number of ports for one target, about 28000 with common Linux settings, so you may need several.

### Exercise

A test is written like this: open the socket, `send("join")`, wait 100 milliseconds, check that a list of received messages has one entry. It fails sometimes on the build server. Rewrite the idea in words.

### Solution

The build server is slower, so 100 milliseconds are sometimes not enough. Start to listen for the message `joined` before sending, send `join`, and wait for exactly this message with a time limit of some seconds. The test is then as fast as the server and fails only if the answer really does not come.

### Key points

- Browser tools show the handshake and every message, if they were open in time.
- Keep the rules in a class that needs only an object with `send`.
- In tests, listen before you send, and wait for a message, never for a time.
- Test breaks, broken input and slow clients on purpose.

### Questions

Question: How do you find out why a WebSocket connection is refused?
Answer: I look at the handshake in the network tab of the browser or repeat it with curl. The status code and the server header show whether the application or a proxy answered. Then I try it directly at the server, without the proxy.

Question: How do you write a test for a WebSocket server that is not flaky?
Answer: I start the server on a free port, begin to listen for the expected message, then send, and wait for that message with a time limit. I do not use fixed pauses, and each test closes its connections.

Question: How do you make WebSocket code easy to test?
Answer: I separate the rules from the transport. A class gets a parsed message and an object with a send method, so tests need no network. Only a few tests use a real connection to check the handshake and the encoding.
