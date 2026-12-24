---
title: A connection that stays open
level: basic
---

## Why a page needs an open connection
Open a chat page, and new messages appear without a click. How do they get there? With normal HTTP the browser asks and the server answers. The server cannot begin. If something happens on the server, it must wait until the browser asks again.

### Three ways around the problem

**Polling.** The page asks every few seconds: "Is there something new?" This is simple and works everywhere. But most answers are "no", and a new message waits on average half the interval.

**Long polling.** The server does not answer at once. It keeps the request open until there is news or, for example, 30 seconds have passed. Then the page asks again. This is faster, but each message costs a full HTTP request with all its headers.

**Server-sent events**, or SSE. The page sends one request, and the server answers with a body that never ends. It writes a few lines for each event. The browser has a built-in object for it, `EventSource`, which also connects again after a break. Data flows in one direction only, from server to page.

### WebSocket

A **WebSocket** is a connection that stays open and on which **both** sides can send at any time. It begins as an HTTP request and then changes to its own protocol. After that, a message costs only a few extra bytes instead of hundreds of bytes of headers.

How large is the difference? Take a page that waits for one hour. The program counts the bytes of overhead, with 700 bytes of headers for each HTTP request and answer:

```javascript
const HOUR = 3600;
const HEADERS = 700;
const FRAME = 2;
const events = 60;

const polling = (HOUR / 5) * HEADERS;
const longPolling = events * HEADERS;
const socket = HEADERS + events * FRAME;

console.log("polling every 5 s:", polling);
console.log("long polling:", longPolling);
console.log("WebSocket:", socket);
```

Output:
```text
polling every 5 s: 504000
long polling: 42000
WebSocket: 820
```

The numbers are rough, but the relation is right. With many users and many small messages it matters.

### Comparison

| Question | Polling | SSE | WebSocket |
|---|---|---|---|
| Who can send | client asks | server only | both |
| Delay | up to the interval | short | short |
| Data | anything | text | text and binary |
| Connects again by itself | not needed | yes, built in | no, you write it |
| Normal HTTP tools and proxies | yes | mostly | need support for it |
| State on the server | none | one open answer | one open connection |

### How to choose

Begin at the left of the table and go to the right only if you must.

- A value that may be a minute old: polling.
- News in one direction, such as prices, progress of a job, notices: SSE.
- Both directions, often and quickly: chat, games, shared drawing or editing, control of a device: WebSocket.

If a page mostly receives and rarely sends, SSE plus normal `POST` requests is often better than a WebSocket. You keep HTTP status codes, normal sign-in, logs and tests for the sending part.

A WebSocket is also not a faster replacement for a normal API. Loading a profile or saving a form fits HTTP perfectly: one question, one answer, caching and clear errors.

### What an open connection costs

An HTTP server forgets a request after the answer. With WebSockets the server must remember every connected user, for hours. That changes many things that you will meet in this course:

- Connections break without notice, so you need a way to find dead ones.
- A user is connected to **one** server, so several servers must pass messages to each other.
- A release of a new version cuts all connections.
- There is no answer to a message unless you design one.

### Exercise

Choose a technique and give a reason: a) the position of a bus on a map, new every 10 seconds, b) two people write in the same document, c) the number of open tasks in a menu, which changes a few times a day, d) a progress bar for a file that the server converts.

### Solution

a) SSE, or even polling every 10 seconds, since data flows in one direction. b) WebSocket, since both send small changes all the time. c) Polling once a minute, or loading it with each page. d) SSE, or polling every second for a short time. Only one of the four really needs a WebSocket.

### Key points

- HTTP servers cannot send first. Polling, SSE and WebSockets solve this in different ways.
- SSE flows from server to page and connects again by itself.
- A WebSocket lets both sides send at any time with little overhead.
- The price is state on the server and work for breaks, scaling and releases.

### Questions

Question: What is a WebSocket?
Answer: A connection between client and server that begins as an HTTP request and then stays open. Both sides can send text or binary messages at any time, with only a few bytes of overhead for each message.

Question: When would you use server-sent events and not a WebSocket?
Answer: When data flows only from the server to the page, such as prices or progress. SSE is normal HTTP, connects again by itself, and can continue from the last event id. For the few messages in the other direction, a normal POST is enough.

Question: What is the difference between polling and long polling?
Answer: With polling, the client asks at fixed times and mostly gets empty answers. With long polling, the server holds the request until there is news or a time limit is reached. The delay is short, but each message still costs a whole request.

Question: Why not use WebSockets for a normal API too?
Answer: You would lose methods, status codes, caching, simple load balancing and most tools, and you would have to build request and answer yourself. An open connection also needs memory on the server for each user.

## The browser API: open, send, receive, close
The browser has a class `WebSocket`. No library is needed. You create an object, and it starts to connect at once:

```javascript
const socket = new WebSocket("wss://chat.example.com/rooms/7");
```

The address begins with `wss://` for an encrypted connection or `ws://` for an open one. They relate to each other like `https` and `http`. Always use `wss` outside your own computer. A page that was loaded with HTTPS may not open `ws` anyway.

### Four events

```javascript
socket.addEventListener("open", () => {
  socket.send(JSON.stringify({ type: "say", text: "Hello" }));
});

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.type === "said") addLine(message.name, message.text);
});

socket.addEventListener("close", (event) => {
  console.log("closed", event.code, event.reason, event.wasClean);
});

socket.addEventListener("error", () => {
  console.log("something went wrong, close will follow");
});
```

- `open`: the connection is ready. If you call `send` before, you get an error.
- `message`: one message has arrived. `event.data` holds the content.
- `close`: the connection has ended, whoever ended it. It comes exactly once.
- `error`: something failed. The event tells no reason, on purpose, since a page should not explore a foreign network. `close` always follows, so put your reaction there.

### The state

`socket.readyState` is a number:

| Value | Constant | Meaning |
|---|---|---|
| 0 | `CONNECTING` | not ready yet |
| 1 | `OPEN` | you can send |
| 2 | `CLOSING` | closing has begun |
| 3 | `CLOSED` | over, this object cannot be used again |

In state 0, `send` throws an exception. In states 2 and 3 the message disappears **silently**. So check the state, or put messages into a queue of your own. A closed socket never opens again. For a new connection you create a new object.

### Text, bytes and large messages

`send` takes a string or binary data: `ArrayBuffer`, `Blob` or an array such as `Uint8Array`. For received binary data you choose the form with `socket.binaryType = "arraybuffer"`, because the default is `Blob`, which you can only read with another waiting step.

`send` returns nothing and does not wait. The browser puts the data into a buffer and sends it when it can. `socket.bufferedAmount` shows how many bytes still wait there. If a page sends faster than the network, this number grows, and you should pause.

Messages stay whole. If you send two texts, two `message` events arrive on the other side, in the same order, never glued together or cut into pieces. This is different from a plain TCP connection.

### Closing

```javascript
socket.close(1000, "user left the room");
```

The code tells why. A page may use only 1000 (normal) or numbers from 3000 to 4999, of which 4000 to 4999 are free for your application. The reason is a short text of at most 123 bytes. The other side sees both.

When the user leaves the page, the browser closes the connection itself. With 1001 the server learns that the page is gone. If the network disappears, the page gets the code 1006, which means "no proper end".

### A message handler that survives surprises

Never trust the content. A message can be broken, or come from a newer server version. A handler table is clear and has an obvious place for the unknown:

```javascript
const lines = [];
const handlers = {
  said: ({ name, text }) => lines.push(`${name}: ${text}`),
  left: ({ name }) => lines.push(`${name} has left`),
};

function receive(data) {
  let message;
  try {
    message = JSON.parse(data);
  } catch {
    return "not JSON";
  }
  if (!Object.hasOwn(handlers, message?.type)) return "unknown type";
  handlers[message.type](message);
  return "ok";
}

console.log(receive('{"type":"said","name":"Mina","text":"Hi"}'));
console.log(receive('{"type":"typing","name":"Omar"}'));
console.log(receive("oops"));
console.log(lines);
```

Output:
```text
ok
unknown type
not JSON
[ 'Mina: Hi' ]
```

`Object.hasOwn` matters: with `handlers[message.type]` alone, a type such as `toString` would find a function that every object has.

When you show the text in the page, use `textContent` and not `innerHTML`. A chat text from another person could contain a script.

### Exercise

Write `sendSafely(socket, queue, message)`. If the socket is open, it sends the message as JSON. Otherwise it puts it into the array `queue`. Show it with a fake socket that has `readyState` and a list of sent texts.

### Solution

```javascript
const OPEN = 1;

function sendSafely(socket, queue, message) {
  if (socket.readyState === OPEN) socket.send(JSON.stringify(message));
  else queue.push(message);
}

const sent = [];
const socket = { readyState: 0, send: (text) => sent.push(text) };
const queue = [];
sendSafely(socket, queue, { type: "say", text: "early" });
socket.readyState = OPEN;
sendSafely(socket, queue, { type: "say", text: "now" });
console.log(sent, queue.length);
```

Output:
```text
[ '{"type":"say","text":"now"}' ] 1
```

In the real page, the `open` event sends what is in the queue and empties it. Think about age as well: a "typing" notice from two minutes ago should be thrown away.

### Key points

- `new WebSocket(url)` connects at once, and `open`, `message`, `error` and `close` report what happens.
- Before `open`, `send` throws. After closing, it loses data silently.
- Messages arrive whole and in order.
- A closed socket cannot be opened again.
- Treat every message as unknown input.

### Questions

Question: What happens if you call send right after creating a WebSocket?
Answer: The connection is not ready, so the call throws an InvalidStateError. I send in the open event, or keep a queue that is sent when the socket opens.

Question: Why does the error event contain no details?
Answer: For security. A page could otherwise find out which addresses and ports exist in the network of the user. The close event that follows has a code, and details appear only in the console for the developer.

Question: Does a WebSocket keep the borders between messages?
Answer: Yes. Each send produces exactly one message event on the other side, in the same order. With a plain TCP socket I would have to mark the borders myself.

Question: What does close code 1006 mean?
Answer: The connection ended without a proper close, for example because the network disappeared or the server crashed. It is never sent over the network. The browser reports it itself.

## A first server in Node.js
A server for WebSockets waits for connections and keeps an object for each one. Node.js has no built-in WebSocket server, so you use a package. The most common one is `ws`:

```bash
npm init -y
npm install ws
```

### An echo server

```javascript
// server.mjs
import { WebSocketServer } from "ws";

const server = new WebSocketServer({ port: 8080 });

server.on("connection", (socket, request) => {
  console.log("connected from", request.socket.remoteAddress);

  socket.on("message", (data, isBinary) => {
    if (isBinary) return socket.close(1003, "text only");
    socket.send(`you said: ${data}`);
  });

  socket.on("close", (code) => console.log("closed", code));
  socket.on("error", (error) => console.log("error", error.message));
});
```

- The function for `connection` runs once for each client. Everything inside belongs to this one connection.
- `request` is the HTTP request that opened the connection, with address, headers and cookies.
- `data` is a `Buffer`, even for text. `isBinary` tells the kind. Inside a template string the buffer becomes text. Without it, use `data.toString()`.
- Always listen for `error`. In Node.js, an `error` event without a listener ends the whole program, with all other connections.

### Trying it out

Start it with `node server.mjs`. Then you can open any page in the browser and use the console of the developer tools:

```javascript
const s = new WebSocket("ws://localhost:8080");
s.onmessage = (event) => console.log(event.data);
s.onopen = () => s.send("hello");
```

You see `you said: hello`. In the network tab, click the connection and open the messages view. It lists every message in both directions with its time.

Current versions of Node.js have a WebSocket **client** with the same API as the browser. So you can also write a small test program without any package.

### Sending to everybody

The server object has a set with all connections:

```javascript
function broadcast(message, except) {
  const text = JSON.stringify(message);
  for (const client of server.clients) {
    if (client !== except && client.readyState === client.OPEN) client.send(text);
  }
}
```

Build the text once, before the loop. With a thousand clients, a `JSON.stringify` in the loop would do the same work a thousand times. The check of the state is needed, because a connection may be closing.

### Together with a web server

In practice, HTTP and WebSocket share one port. The page, the API and the socket then have the same address:

```javascript
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const web = createServer((request, response) => {
  response.end("The web page");
});
const sockets = new WebSocketServer({ server: web, path: "/live" });

sockets.on("connection", (socket) => socket.send("welcome"));
web.listen(8080);
```

Requests for a WebSocket on `/live` go to `sockets`, and everything else is answered by `web`.

### State for each connection

Often you must remember something for each connection: the name, the room, the time of the last message. Use a `Map` with the socket as key, or put the data into variables inside the connection function. The most important rule is: **clean up in `close`**. What you add when a client comes, you must remove when it goes.

The program shows the pattern with small stand-ins for sockets:

```javascript
import { EventEmitter } from "node:events";

const online = new Map();

function onConnection(socket, name) {
  online.set(socket, name);
  socket.on("close", () => online.delete(socket));
}

const first = new EventEmitter();
const second = new EventEmitter();
onConnection(first, "Mina");
onConnection(second, "Omar");
console.log([...online.values()]);
first.emit("close");
console.log([...online.values()]);
```

Output:
```text
[ 'Mina', 'Omar' ]
[ 'Omar' ]
```

If you forget the second line in `onConnection`, the map grows with every visit, and the server runs out of memory after some days. This is the most common leak in WebSocket servers.

### Other languages

The idea is the same everywhere. In Python, FastAPI and the package `websockets` offer it, with one asynchronous function for each connection:

```python
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()


@app.websocket("/live")
async def live(socket: WebSocket):
    await socket.accept()
    try:
        while True:
            text = await socket.receive_text()
            await socket.send_text(f"you said: {text}")
    except WebSocketDisconnect:
        print("client left")
```

Here a loop takes the place of events. It waits for the next message without blocking other connections, and an exception reports the end.

### What a client may do to you

Every client can send at any time, as much as it likes. The echo server answers everything. A real one needs a limit for the size of a message, for example `new WebSocketServer({ port: 8080, maxPayload: 65536 })`, and it must expect broken input. Put `JSON.parse` into a `try` block, because an exception in the message handler can end the process like an unhandled `error` event.

### Exercise

Extend the echo server: each client gets a number when it connects, all others hear `client 3 joined`, and when it leaves they hear `client 3 left`. Which two places in the code change?

### Solution

```javascript
let nextNumber = 1;

server.on("connection", (socket) => {
  const number = nextNumber++;
  broadcast({ type: "notice", text: `client ${number} joined` }, socket);
  socket.on("close", () => {
    broadcast({ type: "notice", text: `client ${number} left` }, socket);
  });
});
```

The number lives in a variable of the connection function, so each connection has its own. `broadcast` skips the socket itself, and the check of the state protects against sockets that are closing.

### Key points

- The server gets one `connection` event and one object for each client.
- Always handle `error`, or one bad connection can end the whole Node.js process.
- Build a message once, then send it to all open clients.
- Remove in `close` everything that you stored for a connection.

### Questions

Question: How do you send a message to all connected clients with the ws package?
Answer: I turn the message into text once, go through server.clients, check that each one is open, and send. This reaches only clients of this process. With several servers I also need a shared channel.

Question: What is a typical memory leak in a WebSocket server?
Answer: Data for each connection is stored in a map or a list and never removed when the connection closes. Timers and listeners of a connection are the same kind of leak. The close handler must undo everything that the connection handler did.

Question: Can a WebSocket server and an HTTP server share a port?
Answer: Yes. A WebSocket starts as an HTTP request, so the HTTP server accepts the connection and hands it over when the request asks for an upgrade. The path decides which handler gets it.

Question: Why should you listen for error events on each socket in Node.js?
Answer: An EventEmitter that emits error without a listener throws an exception. If nobody catches it, the process ends and all other clients lose their connection too.
