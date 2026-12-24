---
title: Inside gRPC and running it in production
level: advanced
---

## The wire format, byte by byte
Why can an old program read a message from a new one? Why are small numbers cheap and negative ones expensive? The bytes answer both questions, and you can read them after ten minutes.

### A message is a list of tagged values

An encoded message is a row of pairs: a **tag** and a value. The tag is a number that combines the field number with a **wire type**. The wire type tells how to find the end of the value.

| Wire type | Name | Used for |
|---|---|---|
| 0 | varint | `int32`, `int64`, `uint32`, `uint64`, `sint32`, `sint64`, `bool`, enums |
| 1 | 64 bits | `fixed64`, `sfixed64`, `double` |
| 2 | length, then bytes | `string`, `bytes`, messages, packed lists |
| 5 | 32 bits | `fixed32`, `sfixed32`, `float` |

The numbers 3 and 4 belong to an old form of groups. The tag is `(field number << 3) | wire type`: the number moves three bits to the left, and the type fills these bits.

### Varints

A **varint** stores a whole number in as few bytes as it needs. Each byte holds 7 bits of the number, the lowest first. The top bit says whether another byte follows.

```python
def varint(number):
    if number < 0:
        number += 1 << 64
    out = bytearray()
    while number > 127:
        out.append((number & 127) | 128)
        number >>= 7
    out.append(number)
    return bytes(out)


for number in [1, 127, 128, 300, -1]:
    data = varint(number)
    print(number, data.hex(" "), len(data))
```

Output:
```text
1 01 1
127 7f 1
128 80 01 2
300 ac 02 2
-1 ff ff ff ff ff ff ff ff ff 01 10
```

Take 300. In binary it is `10 0101100`. The lower seven bits `0101100` come first, with the top bit set, which gives `ac`. The rest is `10`, so `02`.

The number -1 needs ten bytes, since negative numbers are written as large 64-bit numbers. The types `sint32` and `sint64` first fold the numbers with **zigzag**: 0, -1, 1, -2, 2 become 0, 1, 2, 3, 4. So small negative numbers stay short.

### Encoding a whole message

```python
def varint(number):
    out = bytearray()
    while number > 127:
        out.append((number & 127) | 128)
        number >>= 7
    return bytes(out + bytes([number]))


def number_field(field, value):
    return varint(field << 3 | 0) + varint(value) if value else b""


def bytes_field(field, value):
    return varint(field << 3 | 2) + varint(len(value)) + value if value else b""


location = bytes_field(1, b"B") + number_field(2, 12)
item = bytes_field(1, b"PEN-1") + number_field(3, 250) + bytes_field(7, location)
print(item.hex(" "))
print(len(item))
```

Output:
```text
0a 05 50 45 4e 2d 31 18 fa 01 3a 05 0a 01 42 10 0c
17
```

Read it: `0a` is field 1 with type 2, `05` is the length, and five letters follow. `18` is field 3 with type 0, and `fa 01` is 250. `3a` is field 7 with type 2, then 5 bytes, which are a message themselves.

A value of zero is not written at all. That is why a plain proto3 field cannot tell "0" from "not set". With `optional`, the zero is written, and the presence is visible.

### Reading, and skipping the unknown

```python
def read(data):
    position = 0
    fields = []

    def varint():
        nonlocal position
        value = shift = 0
        while True:
            byte = data[position]
            position += 1
            value |= (byte & 127) << shift
            shift += 7
            if byte < 128:
                return value

    while position < len(data):
        tag = varint()
        if tag & 7 == 0:
            fields.append((tag >> 3, varint()))
        elif tag & 7 == 2:
            length = varint()
            fields.append((tag >> 3, data[position : position + length]))
            position += length
        else:
            raise ValueError("wire type is not supported here")
    return fields


print(read(bytes.fromhex("0a0550454e2d3118fa014801")))
```

Output:
```text
[(1, b'PEN-1'), (3, 250), (9, 1)]
```

Field 9 does not exist in our contract. But its wire type tells how long it is, so an old reader can skip it. Most implementations keep unknown fields and write them again when the message goes on. This one rule makes it possible to add fields without breaking anybody.

Notice what the bytes do **not** contain: names, exact types, or a type name for the message. Without the contract, you see that field 3 is 250, but not whether that is an int32, an enum or an int64.

### Lists

A `repeated string` writes the tag again for each entry. For numbers, proto3 uses the **packed** form: one tag, the length, and all numbers in a row.

### Three consequences

- If a field appears twice, the last value wins for plain fields. Messages are merged, and lists grow.
- The same message may be encoded in different ways, for example with another order of fields. Do not compare bytes or use them as a key for a cache or a signature.
- The format has no checksum and no end mark. A cut message can decode without an error if the cut falls between two fields. So whoever stores messages in a file must store the length too.

### Exercise

Decode `08 96 01` by hand. Then say how many bytes field number 16 with the value `true` needs.

### Solution

`08` is binary `00001 000`: field 1, type 0. `96 01` is a varint: `96` without the top bit is 22, and `01` stands for 1 times 128, so 150. Field 1 has the value 150. Field 16: the tag is 16 * 8 = 128, which needs two bytes, plus one byte for `true`, so three bytes. With a number up to 15 it would be two.

### Key points

- Each field is written as a tag with number and wire type, then the value.
- Varints hold 7 bits in a byte, so small numbers are short.
- Negative `int32` values take ten bytes, and `sint32` avoids this.
- Unknown fields can be skipped because the wire type gives their length.
- Encoded bytes are not a stable form for comparing or signing.

### Questions

Question: How can an old program read a message that contains new fields?
Answer: Each field starts with a tag that has its number and wire type. The wire type tells how many bytes belong to the value, so the reader can skip numbers that it does not know. Most libraries keep the unknown bytes and pass them on.

Question: Why do numbers from 1 to 15 cost less?
Answer: The tag is the field number shifted by three bits plus the wire type, written as a varint. Up to 15 this fits into one byte. From 16 on it needs two.

Question: Can you use the bytes of a protobuf message as a cache key?
Answer: It is risky. The order of fields and the treatment of unknown fields or maps are not guaranteed to be the same between versions and languages, so equal messages can have different bytes. I build the key from the values.

Question: What is a varint?
Answer: A whole number written in groups of seven bits, the lowest group first, in which the top bit of each byte says whether more bytes follow. Small numbers need one byte, and a negative int32 needs ten.

## How a call travels over HTTP/2
gRPC did not invent a new transport. Each call is an HTTP/2 request with special rules. If you know them, you understand its messages, its proxies and its limits.

### HTTP/2 in short

HTTP/2 opens one TCP connection and runs many **streams** in it. Each stream is one request with its answer. The data of a stream is cut into **frames**, and frames of different streams can be mixed. So a slow call does not block the others, as it does with older HTTP. This is **multiplexing**.

### One call in frames

```text
client  HEADERS  :method POST
                 :scheme http
                 :path /warehouse.v1.StockService/GetItem
                 content-type application/grpc
                 te trailers
                 grpc-timeout 1S
                 authorization Bearer ...
client  DATA     the request message         (end of stream)

server  HEADERS  :status 200
                 content-type application/grpc
server  DATA     the reply message
server  HEADERS  grpc-status 0               (trailers, end of stream)
```

- The path is package, service and method. That is why a changed package name breaks clients with `UNIMPLEMENTED`.
- Every call is a `POST`, even one that only reads.
- `grpc-timeout` carries the remaining time, not a moment, since clocks on two machines differ.
- The result stands in the **trailers**, header fields that come after the body. The HTTP status is 200 even for `NOT_FOUND`. The reason: a stream may fail after a thousand good messages, when the HTTP status was sent long ago.

This has a practical effect: a dashboard that counts HTTP errors at the load balancer shows no failures. You must measure `grpc-status`.

### Messages inside the data

One body can hold many messages, so each has a small prefix of five bytes: one byte says whether it is compressed, four hold the length.

```python
import struct


def frame(message, compressed=False):
    return struct.pack(">BI", compressed, len(message)) + message


def split(data):
    messages = []
    while data:
        _, length = struct.unpack(">BI", data[:5])
        messages.append(data[5 : 5 + length])
        data = data[5 + length :]
    return messages


body = frame(b"\x0a\x05PEN-1") + frame(b"\x0a\x05PAD-4")
print(body[:5].hex(" "), len(body))
print(split(body))
```

Output:
```text
00 00 00 00 07 24
[b'\n\x05PEN-1', b'\n\x05PAD-4']
```

A unary call and a stream look the same on the wire. The unary call simply has one such piece in each direction.

### Flow control

What if a server sends faster than the client can read? HTTP/2 gives each stream and each connection a **window**, a number of bytes that may be on their way. The receiver opens the window again as the program reads. If it stops reading, the sender must wait. This is **backpressure**.

In Python, the generator of the server is then simply not asked for the next message. In languages where sending does not wait, for example Node.js or Java with asynchronous calls, you must check whether the stream is ready. Otherwise unsent messages pile up in memory.

### Limits you will meet

| Limit | Usual value | What to do |
|---|---|---|
| size of a received message | 4 MB | send parts, or raise it with care |
| size of all metadata | 8 KB | keep tokens small |
| calls at the same time on one connection | often 100 | the client waits or opens another connection |
| idle connection behind a load balancer | minutes | keepalive pings |

**Keepalive** sends a small ping on a quiet connection and closes it if no answer comes. This finds dead connections. But servers also protect themselves from too many pings. If a client pings more often than the server allows, the server closes the connection with the text `too_many_pings`. So set both sides to fitting values.

### Compression

Messages can be compressed with gzip, for a channel or a single call. It costs processor time, so it helps with large texts on slow networks and hurts with small messages inside one data center. Never compress secrets together with data that an attacker controls, because the size can then reveal something about the secret.

### Exercise

A load balancer reports 100 percent success for a service, while users see errors. The log of the balancer shows status 200 for each request. What is going on, and what do you measure?

### Solution

The errors are in the trailers as `grpc-status`, and the HTTP status is 200 in each case. Measure the gRPC status by method, either in the proxy, if it understands gRPC, or with interceptors in the services. Alert on codes such as `UNAVAILABLE`, `INTERNAL`, `UNKNOWN` and `DEADLINE_EXCEEDED`. `NOT_FOUND` is often normal.

### Key points

- A call is an HTTP/2 `POST` to `/package.Service/Method`.
- The result stands in the trailer `grpc-status`, and the HTTP status is 200.
- Each message has a prefix of five bytes with a flag and the length.
- Windows in HTTP/2 slow down a sender that is too fast.
- Keepalive settings of client and server must fit together.

### Questions

Question: Why does gRPC send its status in trailers?
Answer: The result is known only at the end. A streaming call may already have sent many messages before it fails, and the HTTP status had to be sent at the beginning. Trailers come after the body, so they can hold the final result.

Question: What does HTTP/2 give gRPC?
Answer: Many calls at the same time over one connection, streams in both directions, compressed headers, and flow control for each stream. With HTTP/1.1, each call would block a connection, and two-way streaming would not work.

Question: What does the error too_many_pings mean?
Answer: The client sends keepalive pings more often than the server permits, so the server closes the connection. I make the interval of the client longer or allow shorter ones on the server.

Question: What happens if a client reads a stream slowly?
Answer: The HTTP/2 window fills up, and the server cannot send more until the client reads. With a blocking or generator style, the server just waits. With asynchronous code, I must check whether the stream is ready, or messages collect in memory.

## Changing a contract without breaking anyone
You cannot update forty services in the same second. During each release, old clients talk to new servers and new clients to old servers. Messages also live on in queues and databases. So each version of the contract must understand its neighbors.

Two words help. A change is **backward compatible** if new code can read old data. It is **forward compatible** if old code can read new data. You need both.

### The rules

| Change | Effect |
|---|---|
| add a field with a new number | safe |
| add a method or a service | safe, servers first |
| rename a field | safe in binary form, breaks JSON and source code |
| delete a field | safe if its number and name are reserved |
| change a field number | breaks, data lands in the wrong field |
| use an old number again | breaks without any error |
| `int32` to `int64` | readable, but old readers cut large values |
| `int32` to `string` | breaks, another wire type |
| `int32` to `sint32` | breaks silently, same wire type but other meaning |
| plain number to `repeated` | risky, the packed form of lists differs |
| rename package, service or method | breaks, the path changes |
| add an enum value | readers must expect unknown values |

### Why an old number is dangerous

In version 1, field 4 was `discount_percent`. It was removed. A year later somebody needs a field and takes the free number 4 for `max_items`. An old client still sends a discount:

```python
V1 = {1: "sku", 4: "discount_percent"}
V3 = {1: "sku", 4: "max_items"}


def encode(contract, values):
    numbers = {name: number for number, name in contract.items()}
    return {numbers[name]: value for name, value in values.items()}


def decode(contract, data):
    return {contract.get(number, "unknown"): data[number] for number in data}


sent = encode(V1, {"sku": "PEN-1", "discount_percent": 20})
print(decode(V3, sent))
```

Output:
```text
{'sku': 'PEN-1', 'max_items': 20}
```

No error, no warning, just a wrong order. The remedy is one line:

```protobuf
message OrderLine {
  reserved 4;
  reserved "discount_percent";

  string sku = 1;
  int32 count = 2;
}
```

Now the compiler refuses number 4. Reserving the name as well protects JSON users.

### Enums and unknown values

If a new sender uses `STATUS_RETURNED = 4` and the reader does not know it, the reader sees a number without a name. Always write a default case. Do not treat "unknown" like one of the known values. An order with an unknown status should not count as paid.

### Changing the meaning is a break too

A tool can find changes of numbers and types. It cannot see that `weight` now means kilograms and not grams, or that a formerly optional field is now required by the server. Add a field `weight_kg` instead, and fill both for a while. A new check in the server is a breaking change for all clients that do not pass it.

### The order of a release

Suppose clients shall use a new method or field.

1. Extend the contract and release the **servers**. They accept old and new requests.
2. Release the **clients** that use the new part.
3. Measure when nobody uses the old part. Then mark it as reserved.

If you need to replace a field, the server reads both and prefers the new one, and it writes both in replies. This is called **expand and contract**.

### When a new version is needed

Sometimes the design was wrong, and small steps do not help. Then create a package `warehouse.v2` beside `v1`. Both services can run in the same server, on the same port, since their paths differ. Let `v1` translate and call the code of `v2`, so that there is only one logic. Do not make a new version for every small change. Each one must be run for years.

### Check it in the build

`buf breaking` or a similar tool compares the files with the main branch and stops the build. Choose how strict it should be: only the binary form, or also JSON names and generated source code. If other teams compile your files, choose the strict form.

### Exercise

Judge these changes to `message Item { string sku = 1; string name = 2; int32 quantity = 3; }`: a) `name` becomes `title`, same number. b) `quantity` becomes `int64`. c) `name` is deleted and `string brand = 2` added. d) `optional string color = 4` is added.

### Solution

a) Binary data stays readable. JSON clients break, and code that uses `item.name` no longer compiles. b) Readable in both directions as long as values fit into 32 bits, since old readers cut larger ones. c) Wrong: old data shows names as brands. Use number 4 and reserve 2. d) Safe.

### Key points

- Old and new versions always run at the same time, so both directions must work.
- Never change or reuse a number. Reserve the numbers and names of deleted fields.
- Unknown enum values will come, so handle them.
- A changed meaning or a stricter check is a breaking change that no tool sees.
- Release servers before clients, and check contracts in the build.

### Questions

Question: Why must a deleted field number not be used again?
Answer: Only the number identifies the data. Old programs and stored messages still use it with the old meaning, so the new reader would put the value into the wrong field, and nobody gets an error. The word reserved makes the compiler refuse it.

Question: Is renaming a field a breaking change?
Answer: Not for the binary format, since names are not sent. It breaks users of the JSON form, field masks that hold names, and source code that is compiled again. Inside one team this may be fine, for a public contract it is not.

Question: Who must be updated first when a method gets a new request field, the client or the server?
Answer: The server. An old server ignores the new field, so a client that relies on it would get a wrong behavior without an error. When all servers know the field, clients may send it.

Question: How do you change an int32 field to a string?
Answer: Not in place, since the wire type differs. I add a new string field with a new number, let the server fill and read both, move the clients, and reserve the old number at the end.

## Load balancing, channels and performance
You run three copies of the stock service behind a normal load balancer. One is at 95 percent, and two do nearly nothing. You add a fourth, and it gets no calls at all. This is the most common surprise with gRPC in production.

### Why it happens

A gRPC client opens **one connection** and sends all calls over it. A load balancer that works at the level of TCP connections (layer 4) makes one decision, when the connection opens. After that every call of this client goes to the same server. With old HTTP, clients opened connections often, so the problem did not show.

The program compares the choice for each connection with the choice for each call. Two clients send different numbers of calls to three servers:

```python
from collections import Counter
from itertools import cycle

calls = {"web": 900, "mobile": 100}
servers = ["s1", "s2", "s3"]

by_connection = Counter({name: 0 for name in servers})
for (client, count), server in zip(calls.items(), cycle(servers)):
    by_connection[server] += count

by_call = Counter()
turn = cycle(servers)
for _ in range(sum(calls.values())):
    by_call[next(turn)] += 1

print(dict(by_connection))
print(dict(by_call))
```

Output:
```text
{'s1': 900, 's2': 100, 's3': 0}
{'s1': 334, 's2': 333, 's3': 333}
```

### Four solutions

| Solution | How | Cost |
|---|---|---|
| proxy that understands HTTP/2 (layer 7) | splits single calls | one more step in the network |
| the client chooses | knows all servers, takes turns | logic in each client |
| service mesh | a proxy beside each program | more to run |
| maximum age of connections | server closes them after some minutes | coarse, but simple |

For the second one, the client must learn all addresses. With DNS that returns every server, one option is enough:

```python
channel = grpc.insecure_channel(
    "dns:///stock.internal:50051",
    options=[
        ("grpc.service_config", '{"loadBalancingConfig": [{"round_robin": {}}]}'),
    ],
)
```

The default is `pick_first`: take the first address that works. `round_robin` connects to all and takes turns. In Kubernetes, a normal service has a single address, so DNS shows only one. A **headless** service returns the addresses of all pods.

The client asks DNS again mainly when a connection breaks. So new servers may stay unknown for a long time. Combine this with a maximum age on the server:

```python
server = grpc.server(
    futures.ThreadPoolExecutor(max_workers=20),
    options=[
        ("grpc.max_connection_age_ms", 300_000),
        ("grpc.max_connection_age_grace_ms", 30_000),
    ],
)
```

After five minutes the server asks the client to open a new connection, and running calls may finish.

A long stream is not moved by any of these. It stays where it is until it ends. So end streams on purpose from time to time and let clients come back.

### Making calls fast

- **Reuse the channel.** A new one for each call costs several round trips.
- **Avoid chatty contracts.** A loop with 200 `GetItem` calls waits 200 times. Offer `BatchGetItems` with a list and a maximum.
- **Look at the threads.** In a Python server the pool limits the number of calls at the same time, and each open stream holds a thread. For many streams use `grpc.aio`, the version for `asyncio`. For heavy calculation use several processes.
- **Many calls at once from one client**: a connection has a limit for streams. If calls wait although the server is free, use a small pool of channels.
- **Keep messages small.** Encoding a message of 20 MB costs time and memory on both sides.

Measure before you change anything. A load tool such as `ghz` sends many calls and shows the spread of times. Look at the slowest one percent and not at the average.

### Overload

A server that accepts everything gets slower for all, until all callers give up. It is better to refuse early. Set a maximum for calls at the same time, and answer the rest with `RESOURCE_EXHAUSTED`. In Python there is the parameter `maximum_concurrent_rpcs`. Also check whether the deadline has already passed before you begin with expensive work.

### Exercise

You deploy new servers one after the other. After the release, the server that was replaced last has no load, and the first has nearly all. Clients use `pick_first`. Explain this, and name two repairs.

### Solution

Each time a server stopped, its clients connected again to one that was alive. The first new server was there from the beginning and collected them. The last one came when all clients had a connection. Repairs: `round_robin` with all addresses, or a proxy that splits calls. A maximum connection age also spreads the clients again, after some minutes.

### Key points

- One long connection makes a layer 4 balancer choose only once for each client.
- Balance single calls, with a layer 7 proxy or in the client with `round_robin`.
- A maximum connection age lets clients find new servers.
- One batch call beats many small ones in a loop.
- Refuse work early when overloaded.

### Questions

Question: You add servers behind a TCP load balancer, but the old one stays overloaded. Why?
Answer: The clients keep their HTTP/2 connections, and all calls go over them to the old server. The balancer decides only when a connection opens. I balance single calls with a proxy or in the client, or limit the age of connections.

Question: What does pick_first do, and what is the alternative?
Answer: It takes the first address that can be reached and sends all calls there. With round_robin the client connects to every address and takes turns. For this, name resolution must return all servers, for example with a headless service in Kubernetes.

Question: A Python gRPC server hangs as soon as ten clients watch a stream. What is the cause?
Answer: Each open stream holds a thread of the pool. With ten workers all are busy, and new calls wait. I use the asyncio version, a larger pool, or fewer long streams.

Question: How do you make 500 single reads faster?
Answer: I add a batch method that takes a list of keys with a sensible maximum. This saves 499 network round trips, and the server can read the rows with one query. Sending the single calls at the same time is the second best way.

## Transport security, tokens and safe servers
Inside a company network, services often talk without protection, because "nobody gets in". One broken program is enough to prove this wrong. gRPC brings the needed parts.

### Two different questions

- **Channel**: is the connection encrypted, and is this really the server that I wanted? TLS answers this.
- **Call**: who is calling, and what may the caller do? A token or the certificate of the client answers this.

### TLS

The server needs a certificate and its private key:

```python
credentials = grpc.ssl_server_credentials([(private_key, certificate_chain)])
server.add_secure_port("[::]:50051", credentials)
```

The client checks the certificate against a list of authorities that it trusts:

```python
credentials = grpc.ssl_channel_credentials(root_certificates=company_ca)
channel = grpc.secure_channel("stock.internal:50051", credentials)
```

Without the argument, a built-in list of public authorities is used. The name in the address must appear in the certificate. If it does not, repair the certificate and do not switch off the check.

### Mutual TLS

With **mutual TLS**, or mTLS, the client shows a certificate too. The server then knows which **service** is calling, without passwords:

```python
credentials = grpc.ssl_server_credentials(
    [(private_key, certificate_chain)],
    root_certificates=company_ca,
    require_client_auth=True,
)
```

The hard part is not the code. It is issuing certificates, renewing them every few days or weeks, and calling them back. A service mesh or a platform tool usually does this. Plan the renewal from the start, because an expired certificate stops everything at once.

### Tokens for users

A certificate says "I am the order service". It does not say for which customer it works. For this, send a token in the metadata, mostly a signed one such as a JWT:

```python
call_credentials = grpc.access_token_call_credentials(token)
channel_credentials = grpc.composite_channel_credentials(
    grpc.ssl_channel_credentials(), call_credentials
)
channel = grpc.secure_channel("stock.internal:443", channel_credentials)
```

Now every call carries `authorization: Bearer ...`. gRPC refuses to send such credentials over an insecure channel, which is good. If the token changes often, write a small plugin that delivers a fresh one for each call.

An interceptor on the server checks the token: the signature, the expiry time, the issuer, and whether it was made for this service.

### Permissions for each method

After sign-in comes the question of rights. A table keeps it readable, and it should refuse everything that is not in it:

```python
RULES = {
    "/warehouse.v1.StockService/GetItem": {"order-service", "web"},
    "/warehouse.v1.StockService/SetQuantity": {"scanner"},
}


def decide(method, caller):
    if caller is None:
        return "UNAUTHENTICATED"
    if caller not in RULES.get(method, set()):
        return "PERMISSION_DENIED"
    return "OK"


print(decide("/warehouse.v1.StockService/GetItem", "web"))
print(decide("/warehouse.v1.StockService/SetQuantity", "web"))
print(decide("/warehouse.v1.StockService/DeleteAll", "scanner"))
print(decide("/warehouse.v1.StockService/GetItem", None))
```

Output:
```text
OK
PERMISSION_DENIED
PERMISSION_DENIED
UNAUTHENTICATED
```

If somebody adds a method and forgets the table, nobody can call it. That is annoying for a minute, and the other way around would be a hole. The table does not answer "may this customer see this order?". The method must check that with the data.

Do not trust metadata such as `x-user-id` from just anybody. If a gateway sets it, make sure that only the gateway can reach the service, and that it removes the same key when it comes from outside.

### Protection against bad input

- **Size**: keep the limit for messages low, and raise it only for methods that need it.
- **Streams**: a client can open a stream and send without end. Limit the number of messages, the total size and the time.
- **Fields**: a generated client can send every value of the type. Check ranges, lengths and page sizes.
- **Connections**: limit the calls at the same time.
- **Errors**: send no internal details in the status text.
- **Reflection** and debug services do not belong on public ports.

### Exercise

The service `report` calls `stock` with mTLS and passes on the token of the user. The certificate is valid, but the token has expired. What should `stock` answer? Would it be right to accept the call, because the service is trusted?

### Solution

`UNAUTHENTICATED`, since the method works for a user, and nobody has proved who that is. The certificate proves only that the call comes from the report service. If `stock` accepted it, everyone who can make `report` send a request could read data in the name of others. For jobs without a user, give the service its own rights for certain methods.

### Key points

- TLS protects the channel, and mTLS also proves which service is calling.
- Tokens in the metadata say for which user a call is made.
- Permissions should refuse every method that has no rule.
- Metadata from outside is input like any other.
- Limit sizes, streams and calls, and check all fields.

### Questions

Question: What is the difference between channel credentials and call credentials?
Answer: Channel credentials protect the connection, usually with TLS, and prove the identity of the server or of both sides. Call credentials are sent with each call, usually a token, and say who the caller or the user is. They can be combined.

Question: What does mutual TLS give you that normal TLS does not?
Answer: The server also checks a certificate of the client, so it knows which service is calling. That replaces shared passwords between services. The cost is issuing and renewing certificates for all of them.

Question: A gateway writes the user id into metadata, and the services trust it. What can go wrong?
Answer: Anyone who can reach a service directly, or a client whose own key the gateway passes on, can pretend to be another user. The gateway must remove such keys from outside, and services must accept calls only from the gateway, for example with mTLS, or check a signed token themselves.

Question: Why should the permission table refuse unknown methods?
Answer: New methods are added often, and somebody will forget the rule. If the default is to refuse, the mistake shows at once and harmlessly. If the default is to allow, a new method is open to every caller.

## Health, clean shutdown and the way to browsers
A service is finished when it can be started, watched, replaced and reached by all who need it. This lesson covers these last meters.

### Health checks

A platform such as Kubernetes wants to know whether a server is ready. gRPC defines a standard service for this, `grpc.health.v1.Health`, with a method `Check` that answers `SERVING` or `NOT_SERVING`. Libraries bring it along. In Python it is the package `grpcio-health-checking`:

```python
from grpc_health.v1 import health, health_pb2, health_pb2_grpc

health_service = health.HealthServicer()
health_pb2_grpc.add_HealthServicer_to_server(health_service, server)
name = "warehouse.v1.StockService"
health_service.set(name, health_pb2.HealthCheckResponse.SERVING)
```

Kubernetes can call this service directly with a `grpc` probe. Separate two questions. **Liveness** asks whether the process must be restarted, and it should not depend on the database. A restart does not repair a database. **Readiness** asks whether the server should get traffic now.

### Clean shutdown

At a release, the platform sends the signal `SIGTERM` to the old server. If it stops at once, running calls fail. The right order is:

1. Set the health status to `NOT_SERVING`, so that no new traffic comes.
2. Stop accepting new calls, and let the running ones finish within a **grace period**.
3. Cancel what is left, then close the database connections.

```python
import signal


def shut_down(*_):
    health_service.set(name, health_pb2.HealthCheckResponse.NOT_SERVING)
    server.stop(grace=20)


signal.signal(signal.SIGTERM, shut_down)
server.wait_for_termination()
```

The grace period must be shorter than the time after which the platform kills the process. Long streams will not end by themselves. Tell the clients to connect again, or let the grace period cut them, since clients must be able to do this anyway.

### Watching

For each method, collect the number of calls, the codes and the time. OpenTelemetry has interceptors for all common languages. A good first dashboard shows the rate of calls, the share of bad codes and the time of the slowest one percent. Traces show the whole way of a request through several services, and there you see quickly which call used up the deadline.

### Browsers

JavaScript in a browser cannot read HTTP/2 trailers and has no control of single frames. So it cannot speak normal gRPC. Two ways lead out:

**gRPC-Web** is a variation in which the trailers stand at the end of the body. A proxy such as Envoy, or a layer in the server, translates. Browsers can use unary calls and server streaming, but not client streaming or both directions. Some newer server libraries support several protocols on one port: gRPC, gRPC-Web and a simple form with JSON over HTTP.

**JSON transcoding** offers the service as a normal HTTP API. You write the address into the contract:

```protobuf
import "google/api/annotations.proto";

service StockService {
  rpc GetItem(GetItemRequest) returns (Item) {
    option (google.api.http) = { get: "/v1/items/{sku}" };
  }
}
```

A gateway reads this and turns `GET /v1/items/PEN-1` into a call of `GetItem`. The part `{sku}` fills the field, other fields come from the query string or the body, and status codes are translated to HTTP. Outside users see a plain JSON API, and inside there is one contract.

Do not forget that the gateway is the border now. It must handle sign-in, CORS, limits and sizes.

### Checklist before production

- Deadlines for all calls, retries only where a repeat is safe
- TLS on, reflection off or protected
- Balancing for single calls, maximum connection age
- Health service, clean shutdown, metrics by method and code
- Contract checks in the build
- Limits for message size and for calls at the same time

### Exercise

During each release users see `UNAVAILABLE` for some seconds. The servers stop directly on `SIGTERM`. Which steps do you change, and what can the clients do in addition?

### Solution

On `SIGTERM` the server first reports `NOT_SERVING` and waits some seconds, until the balancer no longer sends traffic. Then it calls `stop` with a grace period, so running calls finish. The new servers get traffic only after their readiness check succeeds. Clients repeat `UNAVAILABLE` for calls that are safe to repeat, with a short random pause. Together, users should notice nothing.

### Key points

- The standard health service tells platforms whether a server can take traffic.
- Shut down in order: report not serving, finish running calls, then stop.
- Browsers need gRPC-Web with a proxy, or a JSON gateway.
- Transcoding maps HTTP addresses to methods in the contract itself.

### Questions

Question: Why can a browser not call a gRPC service directly?
Answer: gRPC sends its status in HTTP/2 trailers and needs control over frames, and browsers give JavaScript no access to either. So I use gRPC-Web with a proxy that translates, or offer the service as JSON over HTTP through a gateway.

Question: How do you stop a gRPC server without failed calls?
Answer: First it reports that it is not serving, so that no new calls arrive. Then it stops accepting calls and gives the running ones a grace period. That period must be shorter than the limit of the platform. Clients should also repeat safe calls that end with UNAVAILABLE.

Question: What is the difference between liveness and readiness for such a service?
Answer: Liveness decides about a restart and should check only the process itself. Readiness decides about traffic and may look at needed systems. If liveness checked the database, an outage there would restart all servers and make things worse.

Question: What is JSON transcoding?
Answer: A gateway translates normal HTTP requests with JSON into gRPC calls. The mapping of addresses and fields stands as annotations in the proto file, so outside clients get a plain API from the same contract.
