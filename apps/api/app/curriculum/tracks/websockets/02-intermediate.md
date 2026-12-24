---
title: Going further
level: intermediate
---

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

### Key points

- Check that the proxy passes on the upgrade headers and uses HTTP/1.1 to the server, since the connection starts as an HTTP upgrade request.

### Questions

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

### Key points

- When a server restarts, all its clients lose the connection at the same moment.

### Questions

Question: Why add a random part to the pause before a client connects again?
Answer: When a server restarts, all its clients lose the connection at the same moment. Without a random part they would all return together and overload it again. The random part spreads them over time.
