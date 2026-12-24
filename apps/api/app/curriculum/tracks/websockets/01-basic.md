---
title: The basics
level: basic
---

## Why a page needs an open connection
With plain HTTP the browser asks and the server answers. The server cannot start a message by itself. For a chat or a live map, a page could ask every second whether there is something new. This is called polling, and it is simple, but most of the requests bring nothing. A WebSocket is one connection that stays open, and both sides can send at any time with little extra data per message. It suits chat, games and shared editing. If only the server needs to send, look at server-sent events first. They are a long HTTP response that the browser reconnects by itself. For data that changes once a minute, polling is fine and much easier to run.

```text
Polling              client asks again and again, simple, wasteful
Server-sent events   server sends to client, text only, reconnects by itself
WebSocket            both directions, text or binary, you handle reconnects
```

### Key points

- Data flows in one direction only, which is what server-sent events are for.

### Questions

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

### Key points

- The protocol does not link messages, so you add this yourself.

### Questions

Question: How can a client know which reply belongs to which request on a WebSocket?
Answer: The protocol does not link messages, so you add this yourself. Put a unique id into the request, let the server copy it into the reply, and match the two in the client.
