---
title: WebSockets
group: tools
summary: Keep a two way connection open and handle drops, load and security.
aliases: WebSocket, wss, Socket.IO, real time messaging
---

# Basic

## Why a page needs an open connection
With plain HTTP the browser asks and the server answers. The server cannot start a message by itself. For a chat or a live map, a page could ask every second whether there is something new. This is called polling, and it is simple, but most of the requests bring nothing. A WebSocket is one connection that stays open, and both sides can send at any time with little extra data per message. It suits chat, games and shared editing. If only the server needs to send, look at server-sent events first. They are a long HTTP response that the browser reconnects by itself. For data that changes once a minute, polling is fine and much easier to run.

```text
Polling              client asks again and again, simple, wasteful
Server-sent events   server sends to client, text only, reconnects by itself
WebSocket            both directions, text or binary, you handle reconnects
```

Question: A page only shows live prices that come from the server. Why might server-sent events be a better choice than a WebSocket?
Answer: Data flows in one direction only, which is what server-sent events are for. They use normal HTTP, and the browser reconnects by itself, so there is less to build and run.

## Opening, sending and closing in the browser
In the browser you create a `WebSocket` with an address that starts with `wss://`, the encrypted form. Browsers normally block plain `ws://` from a page that was loaded over HTTPS. Four events tell you what happens: `open`, `message`, `error` and `close`. Wait for `open` before you send, or the call throws an error. A WebSocket carries text or bytes and has no idea what they mean. So you agree on a format, usually JSON with a `type` field, and check each message before you use it. There is also no built in answer to a message. If you need one, put an id into the request and send the same id back.

```javascript
const socket = new WebSocket("wss://chat.example.com/rooms/7");

socket.addEventListener("open", () => {
  socket.send(JSON.stringify({ type: "say", text: "Hello" }));
});

socket.addEventListener("message", (event) => {
  const message = JSON.parse(event.data);
  if (message.type === "said") showMessage(message.text);
});

socket.addEventListener("close", (event) => {
  console.log("closed with code", event.code);
});
```

Question: How can a client know which reply belongs to which request on a WebSocket?
Answer: The protocol does not link messages, so you add this yourself. Put a unique id into the request, let the server copy it into the reply, and match the two in the client.

# Intermediate

## The handshake that starts it
A WebSocket begins as a normal HTTP request. The client asks to upgrade the connection and sends a random key. The server answers with status 101 and a value it calculates from that key, which proves that it understands the protocol and is not an ordinary web server that got confused. After that, the same connection carries WebSocket frames instead of HTTP. This explains some typical failures. If a proxy in front of the server does not pass on the `Upgrade` and `Connection` headers, the handshake fails, often with status 400. If the proxy closes quiet connections after a minute, the socket opens but dies while nobody is typing. The accept value is not a password and gives no security.

```javascript
import { createHash } from "node:crypto";

const FIXED = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"; // set by the standard
const key = Buffer.from("sixteen byte key").toString("base64");
const accept = createHash("sha1").update(key + FIXED).digest("base64");

console.log("HTTP/1.1 101 Switching Protocols");
console.log("Upgrade: websocket");
console.log("Connection: Upgrade");
console.log("Sec-WebSocket-Accept: " + accept);
```

Output:
```text
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: Ie+g9r+I6SGMbPuXkjkAvUhJdto=
```

Question: WebSockets work on your computer but fail behind the company's reverse proxy. What do you check first?
Answer: Check that the proxy passes on the upgrade headers and uses HTTP/1.1 to the server, since the connection starts as an HTTP upgrade request. If it opens and then drops while quiet, check the proxy's idle time limit.

## Heartbeats and reconnecting
Connections break all the time: phones change networks, laptops sleep, servers restart. When the network simply disappears, neither side gets a message, and the socket can look open for minutes. So the server sends a ping from time to time, and if no pong returns, it closes the connection. Browsers answer pings by themselves, but page code cannot see or send them. If the page itself must notice a dead connection, send small messages of your own. After a drop, connect again with a growing pause plus a random part. Otherwise, when a server restarts, thousands of clients return in the same second. You also miss messages while you are away. Remember the number of the last one and ask for everything after it.

```javascript
function delay(attempt, random) {
  const limit = Math.min(30_000, 1000 * 2 ** attempt);
  return Math.round(limit / 2 + (limit / 2) * random);
}

for (const attempt of [0, 1, 2, 5, 9]) {
  console.log(attempt, delay(attempt, 0), delay(attempt, 1));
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

Question: Why add a random part to the pause before a client connects again?
Answer: When a server restarts, all its clients lose the connection at the same moment. Without a random part they would all return together and overload it again. The random part spreads them over time.

# Advanced

## Running WebSockets on many servers
An HTTP request can go to any server, but a socket lives on one. If Mina is connected to server A and Omar to server B, then A cannot reach Omar directly. The usual design adds a shared channel, such as Redis pub/sub or another message broker. Each server publishes what it receives and passes on to its own sockets what it hears. Keep important messages in a database too. Simple publish and subscribe does not store anything, so a server that is away for a moment misses messages.

Open connections also change how you work. Each uses memory, and the operating system limits the number of open files. A new server gets no load until clients reconnect. A release closes every socket on the old servers, so close them in small groups and let clients return slowly. Scale by the number of connections and the message rate, since CPU use alone may look low.

```javascript
const channel = [];
function createServer(name) {
  const server = { name, users: [], deliver: (text) =>
    server.users.forEach((user) => console.log(`${name} -> ${user}: ${text}`)) };
  channel.push(server);
  return server;
}
const publish = (text) => channel.forEach((server) => server.deliver(text));

const a = createServer("A");
const b = createServer("B");
a.users.push("Mina");
b.users.push("Omar");
a.deliver("only local");
publish("to everyone");
```

Output:
```text
A -> Mina: only local
A -> Mina: to everyone
B -> Omar: to everyone
```

Question: A chat works with one server. With two servers, some users do not see each other's messages. Why, and what is missing?
Answer: Each server knows only the sockets connected to it, so a message reaches only its own users. The servers need a shared channel, such as a message broker, through which each one passes messages to the others.

## Securing sockets and slow readers
Browsers do not apply the normal cross origin protection to WebSockets, but they do send cookies with the handshake when the cookie rules allow it. So a page on a hostile site may open a socket to your server as the signed in user. Check the `Origin` header during the handshake and refuse unknown sites. The browser API cannot set an `Authorization` header. Use a cookie together with the origin check, or send a short lived token as the first message, rather than a long lived token in the address, where logs can keep it. Check rights for each message, not only at the start, since access can be taken away while the socket is open. Limit message size and rate as well.

The second danger is a slow client. If the server writes faster than the client reads, the data waits in the server's memory, and a few slow phones can use all of it. Watch how much is waiting for each socket, `bufferedAmount` in many libraries. Above a limit, drop messages that are out of date, send only the latest state, or close the connection.

```javascript
const LIMIT = 100;

function sendPrice(socket, price) {
  if (socket.bufferedAmount > LIMIT) {
    socket.latest = price; // keep only the newest value for later
    return "held back";
  }
  socket.send(String(price));
  return "sent";
}

const fast = { bufferedAmount: 0, send() {} };
const slow = { bufferedAmount: 5000, send() {} };
console.log(sendPrice(fast, 10), "/", sendPrice(slow, 10));
```

Output:
```text
sent / held back
```

Question: Why does a WebSocket server need to check the Origin header, although a normal API is protected by the browser's cross origin rules?
Answer: Those rules do not apply to WebSockets, and the browser may send the user's cookies with the handshake. Without an origin check, a hostile page could open a socket and act as the signed in user.
