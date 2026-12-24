---
title: Project and interview preparation
level: advanced
---

## Project: a live auction room
You build the server for an auction. Everybody in the room sees each bid at once. This small task needs nearly everything from this course: a message format, rules on the server, numbers for gaps, limits, and a clean end.

### Step 1: requirements and messages

- A bid must be at least 100 cents higher than the last one.
- All see the same bids in the same order.
- Whoever loses the connection for a moment gets the missing bids.
- A bid must not count twice, even if the client repeats it.
- At the end, no more bids are accepted.

| Direction | Message | Content |
|---|---|---|
| client | `bid` | `id` made by the client, `cents` |
| client | `resume` | `after`, the last number seen, 0 at first |
| server | `event` | `number`, `kind`, `by`, `cents` |
| server | `ok` or `refused` | `id`, and the reason |

### Step 2: the rules without a network

The heart is a list of events that only grows. The number of an event is its place in the list. The current price is the last bid.

```javascript
class Auction {
  #events = [];
  #answers = new Map();
  #open = true;
  onEvent = () => {};

  #add(kind, details = {}) {
    const event = { number: this.#events.length + 1, kind, ...details };
    this.#events.push(event);
    this.onEvent(event);
  }
  bid(user, id, cents) {
    const key = `${user}/${id}`;
    if (!this.#answers.has(key)) this.#answers.set(key, this.#decide(user, cents));
    return this.#answers.get(key);
  }
  #decide(user, cents) {
    const last = this.#events.findLast((event) => event.kind === "bid");
    if (!this.#open) return "auction is over";
    if (!Number.isSafeInteger(cents)) return "cents must be a whole number";
    if (last?.by === user) return "you already lead";
    if (cents < (last?.cents ?? 0) + 100) return "bid is too low";
    this.#add("bid", { by: user, cents });
    return "ok";
  }
  close() {
    this.#open = false;
    this.#add("closed");
  }
  after(number) {
    return this.#events.slice(number);
  }
}

const auction = new Auction();
auction.onEvent = (event) => console.log(JSON.stringify(event));
console.log(auction.bid("mina", "m1", 500));
console.log(auction.bid("mina", "m1", 500));
console.log(auction.bid("omar", "o1", 550));
console.log(auction.bid("omar", "o2", 700));
auction.close();
console.log(auction.bid("mina", "m2", 900));
console.log(auction.after(1).map((event) => event.kind));
```

Output:
```text
{"number":1,"kind":"bid","by":"mina","cents":500}
ok
ok
bid is too low
{"number":2,"kind":"bid","by":"omar","cents":700}
ok
{"number":3,"kind":"closed"}
auction is over
[ 'bid', 'closed' ]
```

The second `ok` is the answer to the repeat: the same answer, but no new event. `after(1)` gives what somebody missed who had seen only the first event.

### Step 3: the connection layer

```javascript
import { WebSocketServer } from "ws";

export function attach(web, auction, userOf, allowedOrigins) {
  const server = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
  });
  const send = (socket, message) => socket.send(JSON.stringify(message));

  auction.onEvent = (event) => {
    const text = JSON.stringify({ type: "event", ...event });
    for (const socket of server.clients) {
      if (!socket.following || socket.readyState !== socket.OPEN) continue;
      if (socket.bufferedAmount > 1_000_000) socket.close(4008, "too slow");
      else socket.send(text);
    }
  };

  web.on("upgrade", async (request, raw, head) => {
    const user = await userOf(request);
    if (!allowedOrigins.has(request.headers.origin) || !user) {
      return raw.end("HTTP/1.1 403 Forbidden\r\n\r\n");
    }
    server.handleUpgrade(request, raw, head, (socket) => {
      socket.on("error", () => socket.terminate());
      socket.on("message", (data) => {
        const message = parse(data);
        if (message?.type === "resume") {
          for (const event of auction.after(message.after)) {
            send(socket, { type: "event", ...event });
          }
          socket.following = true;
        } else if (message?.type === "bid") {
          const result = auction.bid(user, message.id, message.cents);
          const type = result === "ok" ? "ok" : "refused";
          send(socket, { type, id: message.id, result });
        } else {
          socket.close(1008, "unknown message");
        }
      });
    });
  });
  return server;
}
```

`parse` is your function that returns `null` for broken JSON and for wrong types: `after` must be a whole number from 0, `id` a short text. `resume` and the start of following happen in one step without waiting. So no event can fall between them. If `after` came from a database and needed an `await`, you would first collect new events and join both by number.

Add the heartbeat from the lesson on connections, and a budget of messages for each socket.

### Step 4: the client

The client remembers the last number, and accepts an event only if it is the next one:

```javascript
let last = 0;

function onEvent(event) {
  if (event.number <= last) return "seen already";
  if (event.number > last + 1) return "gap, resume needed";
  last = event.number;
  return `show ${event.number}`;
}

for (const number of [1, 2, 2, 4, 3, 4]) console.log(onEvent({ number }));
```

Output:
```text
show 1
show 2
seen already
gap, resume needed
show 3
show 4
```

With these three lines, repeats and gaps are harmless, whatever the reason was. After each `open` event the client sends `resume` with `last`.

A bid stays in a list until `ok` or `refused` arrives. After a new connection the client sends the open bids again with the **same** id.

### Step 5: what is missing for real use?

- The list lives in memory. Store the events in a database table with a unique number for each auction, in the same transaction as the check of the price.
- With several servers, the events go through a shared channel. Only the database decides who was first.
- The end of the auction comes from the clock of the server. Many auctions add time if a bid comes in the last seconds.
- Do not show the names of bidders without need.

### Why events and not states

You could send only the current price after each change. That is simpler, and a lost message would do no harm. But an auction must be able to show who offered what and when, and a client that was away wants the whole story. A numbered list gives both: the current state is calculated from the events, and gaps can be filled.

### Exercise

Two bids of 700 arrive at two different servers in the same millisecond. Describe how exactly one of them wins.

### Solution

Both servers start a transaction and lock the row of the auction. One gets the lock first, reads the last price 500, inserts event 2 with 700 and ends. The other waits, then reads 700, finds its bid too low and answers `refused`. A unique rule on auction and number is a second safety net: if somebody forgets the lock, one of the two inserts fails.

### Key points

- A growing list of numbered events is a good base for live systems.
- Give repeated requests the same answer, found by the id of the client.
- Send missed events and begin to follow in one step.
- The database decides about the order, not the connection layer.

### Questions

Question: Why does the client check the number of each event?
Answer: So it notices repeats and gaps itself. It ignores numbers that it has and asks for the missing ones if a number is skipped. Then it does not matter whether a break, a slow buffer or the channel between servers caused the problem.

Question: Why keep the rules of the auction apart from the WebSocket code?
Answer: They can be tested without a network, and they work the same if bids also arrive by HTTP. The connection layer only checks who is speaking and passes messages on.

Question: What does the server do with a bid that arrives twice with the same id?
Answer: It returns the stored answer of the first one and changes nothing. The client may have repeated it after a break because it never got the answer.

## Interview preparation: WebSockets
WebSockets appear in interviews in two forms: short questions about the protocol, and design tasks such as a chat, live scores or shared editing. The design tasks decide.

### Short answers you should have ready

| Topic | The core of the answer |
|---|---|
| handshake | HTTP `GET` with `Upgrade`, answer 101, accept value from the key |
| difference from HTTP | stays open, both sides send, no built-in answers |
| SSE | one direction, plain HTTP, connects again by itself |
| ping and pong | find dead connections, keep proxies from closing |
| 1006 | no proper close, only reported locally |
| origin check | protects users from foreign pages |
| backpressure | slow reader, growing buffer, drop or close |
| several servers | shared channel, database as truth |
| delivery | nothing is guaranteed after a break, so number the messages |

### Tricky cases

- **"WebSockets guarantee delivery because they use TCP."** Only while the connection lives. After a break, neither side knows which of the last messages arrived. You need confirmations.
- **"Order is guaranteed."** Within one connection, yes. Not across a new connection, and not if your handler waits for a database in between:

```javascript
const saved = [];
const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

async function save(text, time) {
  await wait(time);
  saved.push(text);
}

await Promise.all([save("first", 30), save("second", 5)]);
console.log(saved);

saved.length = 0;
let queue = Promise.resolve();
const inOrder = (text, time) => (queue = queue.then(() => save(text, time)));
inOrder("first", 30);
await inOrder("second", 5);
console.log(saved);
```

Output:
```text
[ 'second', 'first' ]
[ 'first', 'second' ]
```

Messages arrive in order, but two handlers run at the same time. A queue for each connection keeps the order.

- **"The socket is open, so the user is there."** The state only says that nobody has noticed a break yet.
- **HTTP/2 makes WebSockets unnecessary.** No. HTTP/2 improves requests, but a page still cannot receive messages at any time without SSE or a WebSocket.

### A plan for design tasks

1. **Numbers.** How many users at the same time, how many messages, how large is a room?
2. **Delay and loss.** May a message be lost? How late may it be?
3. **Technique.** Do both sides send? If not, consider SSE.
4. **Way of a message.** From the sender through the check, the database and the channel to the receivers.
5. **Breaks.** Heartbeat, new connection, closing the gap.
6. **Growth.** Several servers, balancing, large rooms.
7. **Protection.** Origin, sign-in, limits.

Interviewers often change one number in the middle of the task: "Now one room has 200000 people." They want to see which part of your design breaks first. With large rooms it is the broadcast, with many small rooms the number of connections, and with many messages the database. Name the part, and then change only that.

Say the numbers aloud. 100000 connections with 10 KB each are about 1 GB of memory. That fits on a few servers. 100000 users who each get 10 messages a second are a million messages per second, which is a completely different problem.

### Words that need care

Say "connection" for one socket and "user" for the person behind it, since one person can have three. Say "delivered" only if the other side has confirmed it, and "sent" if it lies in a buffer. Say "online" only together with a time, such as "seen in the last 30 seconds". Interviewers notice this precision, and it also protects you from wrong designs.

### Exercise

Design task: a football app shows live scores to one million people at the same time. About ten events happen per minute in each of 20 matches. Which technique do you choose, and how does it look?

### Solution

Data flows in one direction, so I choose SSE, or even polling of a cached address. Events are rare, but a goal must reach a million people quickly. With polling every 5 seconds I would have 200000 requests per second, which a CDN can answer from its cache if the file is valid for 2 seconds. That is a simple and strong solution with up to 5 seconds of delay. If it must be faster, I build a layer of servers for SSE, for example 40 with 25000 connections each. One goal goes through a channel to all 40, and each writes to its own clients. The event has a number, and the full score is included, so a lost event does no harm. A push notification reaches people whose app is closed. I would mention the risk that all return at once after a break, so clients wait for a random time.

### Exercise

Design task: users complain that chat messages sometimes arrive twice and sometimes not at all, mostly on phones. The server saves messages after sending them to the room, and the client sends again if the connection breaks. Analyze it.

### Solution

Twice: the server had received the message, but the answer was lost in the break. The client sends it again, and the server treats it as new. Repair: the client gives each message a fixed id, and the server ignores ids that it knows. Not at all: receivers were without a connection for a moment, and nobody sends the missed messages later. Repair: number the messages in each room, and let the client ask for everything after its last number. In addition, the server must save before it sends, because after a crash a message that was seen by some would be lost. Phones show the problem most, since they change networks and pause apps in the background.

### Exercise

Your server holds 30000 connections. Every day at the same time, memory rises within a minute, and the process is killed. The logs show a big broadcast at that time. What is your guess, and how do you prove it?

### Solution

The broadcast goes to all, and slow clients cannot take it quickly. The text waits in the buffer of each connection. If it has 200 KB, 30000 copies in buffers need up to 6 GB. I would log the sum of `bufferedAmount` and the size of the broadcast, and repeat the case in a test with slow clients. Then I send only a short notice with an address, and clients load the content by HTTP from a cache, spread over a minute. I also set a limit for each buffer and close connections above it.

### Key points

- Begin design tasks with numbers and with the question whether both sides send.
- Explain what happens after a break without being asked.
- Order on the wire does not mean order in your handlers.
- Name SSE or polling when they are enough.

### Questions

Question: Do WebSockets guarantee that messages arrive?
Answer: Only as long as the connection lives, because TCP repeats lost packets. If it breaks, the last messages may be lost, and the sender does not know which. For guaranteed delivery I need ids, confirmations and storage.

Question: How would you build a chat for a million users?
Answer: Gateway servers hold the connections, a balancer spreads them by number. A message is checked, saved with a number for its room and published on a channel. Each gateway delivers to its members. Clients connect again with random pauses and ask for messages after their last number. Offline users get push notifications.

Question: Messages of one user are stored in the wrong order, although they were sent one after the other. Why?
Answer: The handler is asynchronous. The second message starts while the first still waits for the database. I process the messages of one connection or one room in a queue, or give them numbers before the first waiting step.

Question: How do you explain to a product manager why live updates cost more than normal pages?
Answer: The server must keep a connection for each visitor, also for those who only watch. Connections break and must be repaired without gaps, and each release cuts them. For many pages, new data every 30 seconds is nearly as good and much cheaper.
