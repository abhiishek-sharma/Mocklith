---
title: In depth
level: advanced
---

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

### Key points

- Each server knows only the sockets connected to it, so a message reaches only its own users.

### Questions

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

### Key points

- Those rules do not apply to WebSockets, and the browser may send the user's cookies with the handshake.

### Questions

Question: Why does a WebSocket server need to check the Origin header, although a normal API is protected by the browser's cross origin rules?
Answer: Those rules do not apply to WebSockets, and the browser may send the user's cookies with the handshake. Without an origin check, a hostile page could open a socket and act as the signed in user.
