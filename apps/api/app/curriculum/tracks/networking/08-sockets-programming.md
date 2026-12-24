---
title: Programming with sockets
level: advanced
---

## A TCP client and server
Every network library is built on **sockets**. A socket is the end of a connection inside your program. The operating system handles packets, repeats and order. You read and write bytes. If you know this layer, the errors of all higher libraries become easier to understand.

### The calls

| Server | Client | Purpose |
|---|---|---|
| `socket` | `socket` | Create a socket |
| `bind` | | Choose the own address and port |
| `listen` | | Accept connections from now on |
| `accept` | `connect` | Make the connection |
| `recv`, `send` | `send`, `recv` | Exchange bytes |
| `close` | `close` | End it |

A server has two kinds of sockets. The **listening** socket only receives new connections. `accept` returns a **new** socket for each client, and the data flows through that one.

```python
import socket
import threading


def serve_one(listener):
    connection, address = listener.accept()
    with connection:
        while data := connection.recv(1024):
            connection.sendall(data.upper())


listener = socket.create_server(("127.0.0.1", 0))
host, port = listener.getsockname()
thread = threading.Thread(target=serve_one, args=(listener,))
thread.start()

with socket.create_connection((host, port), timeout=2) as client:
    client.sendall(b"hello server")
    print(client.recv(1024))
    print("client port differs:", client.getsockname()[1] != port)
thread.join()
listener.close()
```

Output:
```text
b'HELLO SERVER'
client port differs: True
```

The details matter:

- **Port 0** means: give me any free port. This is good for tests. A real server uses a fixed port.
- **`recv(1024)`** returns at most 1024 bytes, and perhaps fewer. An empty result means that the other side has closed. That ends the loop.
- **`sendall`** sends everything. The plain `send` may send only a part and returns how much. Forgetting this loses data under load, and only then.
- **`with`** closes the socket after an error too.
- **`create_server`** sets `SO_REUSEADDR` on Unix-like systems, so that a restart does not fail with "address already in use".

### Which address to bind

`127.0.0.1` accepts only connections from the same machine. `0.0.0.0` accepts IPv4 on all network cards. `::` is the same for IPv6 and on many systems also takes IPv4. In a container, a server must bind to `0.0.0.0`, or the published port leads nowhere.

### Always use a timeout

Without a timeout, `connect` can block for minutes and `recv` forever. Set one for each socket.

```python
import socket

with socket.create_server(("127.0.0.1", 0)) as listener:
    with socket.create_connection(listener.getsockname()) as client:
        client.settimeout(0.05)
        try:
            client.recv(100)
        except TimeoutError:
            print("no answer in time")

    free_port = listener.getsockname()[1]

try:
    socket.create_connection(("127.0.0.1", free_port), timeout=1)
except ConnectionRefusedError:
    print("refused: nobody listens on this port now")
```

Output:
```text
no answer in time
refused: nobody listens on this port now
```

The first client connects, although nobody called `accept`. The kernel completes the handshake by itself. So a successful connection does not prove that the server program works.

### Errors and what they tell you

| Error | Meaning | Repeat? |
|---|---|---|
| Name not known | DNS found nothing | After checking the name |
| Connection refused | Host reached, no program on the port | Yes, after a pause: perhaps it is starting |
| Timeout | No answer | Yes, with care: the request may have been processed |
| Connection reset | The other side ended it hard | Only idempotent requests |
| Broken pipe | You write to a closed connection | Open a new one |
| Address already in use | Another program has the port | No, find it with `ss -ltnp` |
| Too many open files | You forget to close sockets | No, fix the program |

### Retry with care

If a server is overloaded and all clients repeat at once, it never recovers. Wait longer after each failure and add a random part, so that clients do not act in step. This is **exponential backoff with jitter**.

```python
import random


def pauses(tries, base=0.1, limit=5.0, seed=3):
    generator = random.Random(seed)
    return [generator.uniform(0, min(limit, base * 2**n)) for n in range(tries)]


upper = [min(5.0, 0.1 * 2**n) for n in range(7)]
print("upper limits:", upper)
print("all within: ", all(p <= u for p, u in zip(pauses(7), upper)))
```

Output:
```text
upper limits: [0.1, 0.2, 0.4, 0.8, 1.6, 3.2, 5.0]
all within:  True
```

Also set a total limit: after some tries or seconds, report the error. A **circuit breaker** goes further. After many failures, it stops sending for a while, so that the sick service can recover.

> Never catch a network error and simply go on. Decide for each case: repeat, use a fallback, or report it. A silent `except: pass` around a socket hides outages for weeks.

### Exercise

A client sends a request of 5 MB with `send` and then waits for the answer. With small requests it works. With the large one, it hangs. What are two possible bugs?

### Solution

First, `send` may have accepted only a part of the 5 MB. The server waits for the rest, and the client waits for the answer. Use `sendall`. Second, if the server already answers while the client is still sending, both send buffers can fill up, because nobody reads. Then both sides block. The server must read the whole request first, or the client must read and send at the same time.

### Key points

- accept returns a new socket for each client, and the listening socket stays open.
- recv may return fewer bytes than you asked for, and an empty result means the end.
- Use sendall, timeouts and with.
- Repeat only safe requests, with growing random pauses and a limit.

### Questions

Question: What is the difference between a listening socket and a connected socket?
Answer: The listening socket is bound to an address and only accepts new connections. Each call of accept returns a connected socket for one client, over which data flows. One server has one listening socket and many connected ones.

Question: What does it mean when recv returns zero bytes?
Answer: The other side has closed its sending direction, and all data has been read. It is not an error, and further reads return the same. The program should finish and close its socket.

Question: Your server works on your machine, but in a container the port cannot be reached. What do you check first?
Answer: Whether it binds to 127.0.0.1. Inside a container, this address is only the container itself. It must bind to 0.0.0.0. Then check that the port is published and the firewall allows it.

Question: Why should retries use a random pause?
Answer: After an outage, thousands of clients would otherwise repeat at the same moments and overload the server again and again. A random part spreads them. The pause should also grow with each failure and have a limit.

## Message borders and many clients
TCP delivers a stream of bytes. It knows nothing about your messages. Two calls of `sendall` can arrive as one piece, and one large call can arrive in ten. Nearly every beginner's program has this bug, and it appears only under load or over a real network.

### The problem

```python
import socket

left, right = socket.socketpair()
left.sendall(b"balance=100")
left.sendall(b"balance=250")
left.close()
print(right.recv(1024))
right.close()
```

Output:
```text
b'balance=100balance=250'
```

The receiver cannot see where the first message ends. It needs a rule. This is called **framing**.

### Three ways to mark the end

1. **A separator**, such as a line end. Easy to read and to test by hand. The separator must not appear in the content, or it must be escaped. Many text protocols work this way.
2. **The length first**: a fixed number of bytes, usually 4, tells the size of the message that follows. This works for any content.
3. **A fixed size** for all messages. Simple but wasteful.

Here is the second way, with a helper that reads an exact number of bytes.

```python
import socket
import struct

LIMIT = 1_000_000


def send_message(connection, data):
    connection.sendall(struct.pack("!I", len(data)) + data)


def read_exactly(connection, size):
    parts = bytearray()
    while len(parts) < size:
        piece = connection.recv(size - len(parts))
        if not piece:
            raise ConnectionError("closed in the middle of a message")
        parts += piece
    return bytes(parts)


def read_message(connection):
    size, = struct.unpack("!I", read_exactly(connection, 4))
    if size > LIMIT:
        raise ValueError("message too large")
    return read_exactly(connection, size)


left, right = socket.socketpair()
send_message(left, b"balance=100")
send_message(left, "Grüße\n".encode())
print(read_message(right), read_message(right).decode().strip())
left.close()
right.close()
```

Output:
```text
b'balance=100' Grüße
```

`!I` means an unsigned number of 4 bytes in **network byte order**, with the largest byte first. Both sides must agree on it, because processors store numbers differently. The limit is important: without it, a broken or hostile client could announce 4 GB, and your server would try to collect it.

### Many clients: three models

A server that handles one client after another blocks all others. There are three common models.

- **A thread per client.** Simple code. Fine for some hundreds of clients.
- **Processes.** More isolation, and they use several cores.
- **An event loop.** One thread waits for all sockets at once. It handles tens of thousands of clients that mostly wait. No handler may block.

The next server uses an event loop with `asyncio`. Each client is a task, and `await` gives control back while it waits. The text messages end with a line end.

```python
import asyncio


async def handle(reader, writer):
    try:
        while line := await asyncio.wait_for(reader.readline(), timeout=5):
            name = line.decode().strip()
            writer.write(f"hello {name}\n".encode())
            await writer.drain()
    finally:
        writer.close()


async def ask(port, name):
    reader, writer = await asyncio.open_connection("127.0.0.1", port)
    writer.write(f"{name}\n".encode())
    answer = await reader.readline()
    writer.close()
    return answer.decode().strip()


async def main():
    server = await asyncio.start_server(handle, "127.0.0.1", 0)
    port = server.sockets[0].getsockname()[1]
    names = [f"client{n}" for n in range(100)]
    answers = await asyncio.gather(*(ask(port, name) for name in names))
    print(len(answers), answers[0], "|", answers[-1])
    server.close()


asyncio.run(main())
```

Output:
```text
100 hello client0 | hello client99
```

`readline` collects bytes until a line end arrives, so it solves the framing. `drain` waits if the send buffer is full. That is back pressure: without it, a client that reads slowly would fill the memory of the server. `wait_for` ends clients that connect and then say nothing.

### Limits that every server needs

| Limit | Protects against |
|---|---|
| Size of a message | Memory use by one client |
| Time to send a request | Clients that send one byte per second to block you |
| Time without activity | Dead connections |
| Number of connections, in total and per address | Overload |
| Length of queues | Slow growth until the memory is full |

### Ending properly

When a server receives SIGTERM, it should stop accepting new connections, finish the running requests within a time limit, and then exit. This is a **graceful shutdown**. If it just ends, clients see resets during every release.

> Test your protocol code with bad networks. Write a test client that sends a message byte by byte, one that sends two messages in one call, and one that closes in the middle. If your server survives these three, its framing is right.

### Exercise

A colleague reads messages with `data = connection.recv(4096)` followed by `json.loads(data)`. It works in tests. Name two situations in production in which it fails.

### Solution

First, a message larger than 4096 bytes, or one that arrives in two packets: `recv` returns only the first part, and the JSON is incomplete. Second, two short messages that arrive together: `data` contains both, and `json.loads` reports extra data. The repair is a frame: send the length first, or one JSON document per line, and read exactly one message at a time.

### Key points

- TCP has no message borders, so a protocol needs framing.
- Send the length first or use a separator, and check a size limit.
- An event loop handles many waiting clients in one thread, but no handler may block.
- Every server needs limits for size, time and number of connections, and an orderly end.

### Questions

Question: You send two messages, and the other side receives them as one. Is TCP broken?
Answer: No. TCP is a stream of bytes and does not keep the borders of your calls. The application must mark them, for example with a length in front of each message or a separator at the end.

Question: Why does a binary protocol define network byte order?
Answer: Processors store the bytes of a number in different orders. Without a common rule, the same four bytes would be read as different numbers. Network byte order puts the most significant byte first.

Question: What is back pressure in a network server?
Answer: If a client reads slowly, the server must stop producing data for it, or its buffers grow without end. In asyncio, waiting for drain does this. In general, limited queues and blocking writes pass the slowness back to the source.

Question: A client connects and sends its request at one byte per second. Why is that a danger, and what do you do?
Answer: Each such client occupies a connection and perhaps a thread for a long time, so a few hundred can block the server. This attack is known as slowloris. Set a time limit for receiving the whole request, limit connections per address, and put a proxy in front that collects requests first.

## Build an HTTP server step by step
Now you connect sockets with HTTP and build a small web server without a framework. The goal is not to replace a real one but to see what a framework does for you.

### Step 1: read a request

A request ends its headers with an empty line. The body has the length given in `Content-Length`. A file object over the socket makes reading lines easy.

```python
import io


class BadRequest(Exception):
    pass


def read_request(stream):
    first = stream.readline(8192)
    if not first:
        return None
    try:
        method, target, version = first.decode("ascii").split()
    except ValueError:
        raise BadRequest("first line") from None
    headers = {}
    while (line := stream.readline(8192)) not in (b"\r\n", b"\n", b""):
        name, colon, value = line.decode("latin-1").partition(":")
        if not colon or len(headers) >= 100:
            raise BadRequest("header")
        headers[name.lower()] = value.strip()
    size = int(headers.get("content-length", 0))
    if size > 1_000_000:
        raise BadRequest("body too large")
    return method, target, headers, stream.read(size)


raw = b"POST /notes HTTP/1.1\r\nHost: x\r\nContent-Length: 4\r\n\r\nmilk"
print(read_request(io.BytesIO(raw)))
try:
    read_request(io.BytesIO(b"nonsense\r\n\r\n"))
except BadRequest as error:
    print("bad request:", error)
```

Output:
```text
('POST', '/notes', {'host': 'x', 'content-length': '4'}, b'milk')
bad request: first line
```

Because the function takes any stream, you can test it without a network. The limits on the line length, the number of headers and the body are necessary, since everything here comes from strangers.

### Step 2: routes and responses

A **route** connects a method and a path with a function. The function returns a status and a body.

```python
import json

notes = ["buy bread"]


def list_notes(body):
    return 200, notes


def add_note(body):
    if not body:
        return 400, {"error": "empty note"}
    notes.append(body.decode())
    return 201, {"count": len(notes)}


ROUTES = {("GET", "/notes"): list_notes, ("POST", "/notes"): add_note}
REASONS = {200: "OK", 201: "Created", 400: "Bad Request", 404: "Not Found",
           405: "Method Not Allowed", 500: "Internal Server Error"}


def handle(method, path, body):
    if handler := ROUTES.get((method, path)):
        return handler(body)
    if any(known == path for _, known in ROUTES):
        return 405, {"error": "method not allowed"}
    return 404, {"error": "not found"}


def build_response(status, content):
    body = json.dumps(content).encode()
    head = (f"HTTP/1.1 {status} {REASONS[status]}\r\n"
            f"Content-Type: application/json\r\n"
            f"Content-Length: {len(body)}\r\n\r\n")
    return head.encode() + body


for request in (("GET", "/notes", b""), ("POST", "/notes", b"milk"),
                ("DELETE", "/notes", b""), ("GET", "/other", b"")):
    print(request[0], request[1], *handle(*request))
print(build_response(200, ["a"]).decode())
```

Output:
```text
GET /notes 200 ['buy bread']
POST /notes 201 {'count': 2}
DELETE /notes 405 {'error': 'method not allowed'}
GET /other 404 {'error': 'not found'}
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 5

["a"]
```

A wrong method on a known path is 405, and an unknown path is 404. `Content-Length` counts bytes and not characters, so the text must be encoded first.

### Step 3: connect it to sockets

`socketserver` from the standard library accepts connections and starts a thread for each. The handler below keeps the connection open for several requests, as HTTP/1.1 demands.

```python
import http.client
import socketserver
import threading


class Web(socketserver.StreamRequestHandler):
    timeout = 5

    def handle(self):
        while first := self.rfile.readline(8192):
            method, path, _ = first.decode().split()
            close = False
            while (line := self.rfile.readline(8192)) not in (b"\r\n", b""):
                close = close or line.lower().strip() == b"connection: close"
            body = f"{method} {path}\n".encode()
            self.wfile.write(b"HTTP/1.1 200 OK\r\nContent-Length: %d\r\n\r\n%s"
                             % (len(body), body))
            if close:
                break


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = daemon_threads = True


with Server(("127.0.0.1", 0), Web) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    client = http.client.HTTPConnection(*server.server_address, timeout=2)
    ports = set()
    for path in ("/a", "/b?x=1"):
        client.request("GET", path)
        print(client.getresponse().read().decode().strip())
        ports.add(client.sock.getsockname()[1])
    print("connections used:", len(ports))
    client.close()
    server.shutdown()
```

Output:
```text
GET /a
GET /b?x=1
connections used: 1
```

A real HTTP client understands our server, and both requests used the same connection. For a complete server, put `read_request`, `handle` and `build_response` in place of the short version here. Catch every error in the handler, log it, and answer with 500, so that one bad request does not end the thread without an answer.

### Step 4: serve files without a hole

If the server returns files from a folder, a request for `/../../etc/passwd` tries to leave it. This attack is called **path traversal**. Calculate the real path first, and then check that it is still inside.

```python
from pathlib import Path
from urllib.parse import unquote


def safe_path(folder, target):
    base = Path(folder).resolve()
    wanted = (base / unquote(target).lstrip("/")).resolve()
    return wanted if wanted.is_relative_to(base) else None


for target in ("/css/site.css", "/../secret.txt", "/%2e%2e/%2e%2e/etc/passwd"):
    print(target, "->", safe_path("/srv/web", target))
```

Output:
```text
/css/site.css -> /srv/web/css/site.css
/../secret.txt -> None
/%2e%2e/%2e%2e/etc/passwd -> None
```

The third target hides the dots with percent signs. That is why the program decodes first and checks afterwards.

### What is still missing

TLS, HTTP/2, compression, caching headers, chunked bodies, protection against request smuggling, logging, limits per client and tested behavior with millions of strange clients. So in production, you use a proven server in front, such as nginx, Caddy or a cloud load balancer, and a proven framework behind it.

> Writing your own server is an excellent exercise and a bad idea for production. Most security holes in such programs are in the reading of requests.

### Exercise

`GET /slow` calls a function that sleeps for 10 seconds. With our threaded server, can other clients still be served? What if 5,000 clients call `/slow` at once?

### Solution

Yes, each connection has its own thread, so the others go on. With 5,000 clients, there are 5,000 threads. They need memory for their stacks, and the system may reach a limit. Set a maximum number of threads and answer with 503 when it is reached, or use an event loop if the 10 seconds are only waiting.

### Key points

- Read the first line, then headers until an empty line, then exactly Content-Length bytes.
- 404 is for an unknown path and 405 for a wrong method on a known one.
- Keep the connection open for more requests, with a time limit.
- Decode a path first, resolve it, and then check that it is inside the folder.

### Questions

Question: How does an HTTP/1.1 server know when a request is complete?
Answer: The headers end with an empty line. If there is a body, its size is given by Content-Length, or it comes in chunks that end with a chunk of size zero. After that, the next request can follow on the same connection.

Question: What is path traversal, and how do you prevent it?
Answer: An attacker uses parts such as `../` or their encoded form to reach files outside of the public folder. Decode the path, calculate the absolute path with all links resolved, and allow it only if it is still inside the folder.

Question: Why do you put a proven proxy in front of your own application server?
Answer: It handles TLS, HTTP/2, slow clients, size and time limits and static files, and it has been tested against attacks for years. The application behind it gets clean, complete requests and can stay simple.
