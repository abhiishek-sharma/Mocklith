---
title: Contracts, messages and a first call
level: basic
---

## What gRPC is and where it fits
A web shop consists of several programs. One keeps the orders, one the stock, one sends letters. When a customer buys something, the order service must ask the stock service whether the item is there. The two programs run on different machines and are perhaps written in different languages. How do they talk?

You could offer HTTP addresses with JSON. Then each team writes code that builds addresses, turns objects into text, reads text back and checks the types. The description of the fields stands in a document that is soon out of date.

### The idea: call a function on another machine

**gRPC** is a system for **remote procedure calls**, or RPC. You describe the functions of a service in a file. A tool reads the file and writes the network code for client and server. In your program, a call looks nearly like a normal function call:

```python
reply = stock.GetItem(GetItemRequest(sku="PEN-1"), timeout=1.0)
print(reply.quantity)
```

`stock` is a **stub**, a generated object that sends the call over the network. The word SKU is a common name for the number of an article.

Three parts work together:

- **Protocol Buffers**, also called protobuf: a language to describe data and services, and a compact binary format for messages.
- **Generated code** for many languages, such as Go, Java, Python, C#, C++, Node.js, Kotlin, Ruby and PHP.
- **HTTP/2** as transport. It carries many calls at the same time over one connection.

### A contract file

```protobuf
syntax = "proto3";

package warehouse.v1;

service StockService {
  rpc GetItem(GetItemRequest) returns (Item);
}

message GetItemRequest {
  string sku = 1;
}

message Item {
  string sku = 1;
  string name = 2;
  int32 quantity = 3;
}
```

You can read it without knowing the details. There is a service with one method. The method takes one message and returns one message. Every field has a type, a name and a number. The next lesson explains the numbers. This file is the **contract**: both sides are generated from it, so they cannot disagree about a field name.

### gRPC compared with JSON over HTTP

| Question | JSON over HTTP | gRPC |
|---|---|---|
| Description | optional | required, the `.proto` file |
| Format | text, readable | binary, small |
| Client code | written by hand or generated | always generated |
| Streaming | needs extra techniques | built in, in both directions |
| Browsers | work directly | need a proxy or a special protocol |
| Caching by HTTP | built in for `GET` | practically none |
| Looking at traffic | easy with any tool | needs the contract and a tool |

How much smaller is the format? A small comparison: the item with the SKU `PEN-1`, the name `Blue pen` and the quantity 250 in both forms. The bytes of the second one are put together by hand here, and you will learn the rules later.

```python
import json

item = {"sku": "PEN-1", "name": "Blue pen", "quantity": 250}
as_json = json.dumps(item, separators=(",", ":")).encode()
as_protobuf = b"\x0a\x05PEN-1" + b"\x12\x08Blue pen" + b"\x18\xfa\x01"

print(len(as_json), len(as_protobuf))
```

Output:
```text
48 20
```

The names of the fields are not sent, only their numbers. For a message with long texts the difference is small, since a text is a text in both.

### When to choose it

gRPC fits well inside a system: many services, several languages, many small calls, streams of data, and teams that want a strict contract. It is a poor choice for a public API that unknown people should try out with a browser, for a simple website, or when HTTP caches do most of the work. Many companies use both: gRPC between their services, and JSON at the border.

It is not magic speed either. If your service spends 200 milliseconds in the database, a faster format does not help.

> A call that looks local is still a network call. It can be slow, it can fail, and it can fail after the other side has done the work. Later lessons deal with this.

### Exercise

For each case choose gRPC or JSON over HTTP and give a reason: a) a weather API for hobby programmers, b) sensors that send measurements all day to your own servers, c) ten internal services in Go, Java and Python.

### Solution

a) JSON over HTTP. Unknown users can try it in a browser, and answers can be cached. b) gRPC. The device can keep one stream open and send small binary messages. c) gRPC. One contract produces clients for all three languages, and a change that does not fit is found when the code is built.

### Key points

- gRPC describes services in a `.proto` file and generates client and server code.
- Messages are binary Protocol Buffers over HTTP/2.
- It is strong between services and weak in browsers and public APIs.
- A remote call can be slow or fail, even if it looks like a local one.

### Questions

Question: What is gRPC in two sentences?
Answer: It is a framework for calling functions of another program over the network. The interface is defined in a proto file, from which client and server code is generated, and binary messages travel over HTTP/2.

Question: Why are protobuf messages smaller than JSON?
Answer: Field names are not sent, only small numbers, and whole numbers take only as many bytes as they need. There are also no quotes and braces. For long texts the size is nearly the same.

Question: When would you not use gRPC?
Answer: For a public API that people should try with simple tools, for direct calls from browsers, and where HTTP caching is important. It also adds a build step, which is not worth it for one small service.

Question: What is a stub?
Answer: It is the generated client object. It has a method for each rpc in the contract, turns the message into bytes, sends it and gives back the reply or an error.

## Messages, field numbers and types
A **message** is a group of typed fields, like a class without methods. Everything that travels in gRPC is a message, so you will write many of them.

```protobuf
message Item {
  string sku = 1;
  string name = 2;
  int32 quantity = 3;
  int64 price_cents = 4;
  bool discontinued = 5;
  repeated string tags = 6;
  Location location = 7;
}

message Location {
  string hall = 1;
  int32 shelf = 2;
}
```

### The numbers are the identity

`= 1` is not a value. It is the **field number**. In the binary message, the name does not appear, only the number. So the number is what counts between old and new programs. You may rename a field, but you must never change its number once the contract is in use.

- Numbers 1 to 15 need one byte for number and type together, and 16 to 2047 need two. Give the small ones to fields that appear often.
- Numbers from 19000 to 19999 are reserved for Protocol Buffers itself.
- Gaps are allowed. The order in the file does not matter.

### Scalar types

| Type | Use it for | Python | Go | Java |
|---|---|---|---|---|
| `string` | text in UTF-8 | `str` | `string` | `String` |
| `bytes` | raw data, such as a picture | `bytes` | `[]byte` | `ByteString` |
| `bool` | true or false | `bool` | `bool` | `boolean` |
| `int32`, `int64` | whole numbers | `int` | `int32`, `int64` | `int`, `long` |
| `uint32`, `uint64` | numbers that are never negative | `int` | `uint32`, `uint64` | `int`, `long` |
| `sint32`, `sint64` | numbers that are often negative | `int` | `int32`, `int64` | `int`, `long` |
| `fixed32`, `fixed64` | large numbers such as hashes | `int` | `uint32`, `uint64` | `int`, `long` |
| `float`, `double` | decimal numbers | `float` | `float32`, `float64` | `float`, `double` |

`int32` and `sint32` hold the same values. They differ in the bytes: a negative number in an `int32` always takes ten bytes, and in a `sint32` few. The lesson on the wire format shows why.

Never use `float` or `double` for money. They cannot hold 0.1 exactly. Send whole cents with the currency beside them.

### Lists and nested messages

`repeated string tags` is a list with zero or more entries, in order. A field can also have another message as its type, such as `Location`. You can define a message inside another one if it is used only there.

An **enum** is a field with fixed names:

```protobuf
enum Condition {
  CONDITION_UNSPECIFIED = 0;
  CONDITION_NEW = 1;
  CONDITION_USED = 2;
}
```

The first value must be zero. Zero is also what a reader sees if nothing was sent, so name it `UNSPECIFIED` and do not give it a real meaning. The prefix `CONDITION_` is there because in some languages all enum names of a file share one space.

### Missing means default

If a field was not sent, the reader gets a default: `0`, `false`, an empty text or an empty list. There is no error and no null. So this program cannot see whether the quantity is really zero or was forgotten:

```python
from dataclasses import dataclass


@dataclass
class Item:
    sku: str = ""
    quantity: int = 0


sent_zero = Item(sku="PEN-1", quantity=0)
forgot = Item(sku="PEN-1")
print(sent_zero == forgot)
```

Output:
```text
True
```

The dataclass only imitates the behavior of a generated class. The next chapter shows the word `optional`, which makes the difference visible.

### Style

- Names of messages, services and methods are written like `StockService`. Fields are written like `price_cents`. The generator turns them into the style of each language.
- Give every method its own request message, such as `GetItemRequest`, even if it has one field. Later you can add fields without touching other methods. As a reply, use the object itself, such as `Item`, or an own reply message.
- Put the unit into the name: `timeout_seconds`, `weight_grams`.
- Write a comment above each message and unclear field. Generators copy it into the code.
- Begin with a `package` that ends in a version, such as `warehouse.v1`. It prevents clashes of names.

### Exercise

Write the message `Shipment`. It has an id, the weight in grams, a list of lines, and a status that is open, sent or lost. A line has a SKU and a count.

### Solution

```protobuf
message Shipment {
  string id = 1;
  int32 weight_grams = 2;
  repeated ShipmentLine lines = 3;
  ShipmentStatus status = 4;
}

message ShipmentLine {
  string sku = 1;
  int32 count = 2;
}

enum ShipmentStatus {
  SHIPMENT_STATUS_UNSPECIFIED = 0;
  SHIPMENT_STATUS_OPEN = 1;
  SHIPMENT_STATUS_SENT = 2;
  SHIPMENT_STATUS_LOST = 3;
}
```

The numbers in each message start at 1 again, because they only have to be unique inside one message.

### Key points

- The field number identifies a field on the wire, so it never changes.
- Numbers 1 to 15 are the cheapest.
- A field that was not sent reads as its default value.
- Enums start with an unspecified value at zero.
- Each method gets its own request message, which can grow later.

### Questions

Question: What does the number after a field name mean?
Answer: It identifies the field in the binary data, where the name does not appear. Both sides must agree on it, so it must not change and must not be used again for another meaning.

Question: Why should the first value of an enum be something like UNSPECIFIED?
Answer: The value zero is also what a reader sees when the field was not set. If zero meant "new", every forgotten field would look like a decision. An unspecified value lets the server notice and refuse it.

Question: Which type do you use for an amount of money?
Answer: Whole numbers of the smallest unit in an int64, plus a currency code. Float and double cannot store many decimal fractions exactly, so sums become wrong.

Question: When is sint32 better than int32?
Answer: When the values are often negative. A negative int32 is always written with ten bytes, while sint32 uses an encoding in which small negative numbers are short.

## Generating code and making the first call
You have a contract. Now you build a server and a client in Python. In other languages the steps are the same, only the names differ.

### Generate the code

The compiler for `.proto` files is `protoc`. For Python, the package `grpcio-tools` includes it:

```bash
python -m pip install grpcio grpcio-tools
mkdir -p proto/warehouse/v1        # save the contract as stock.proto in here

python -m grpc_tools.protoc -I proto \
  --python_out=. --pyi_out=. --grpc_python_out=. \
  proto/warehouse/v1/stock.proto
```

`-I proto` names the folder in which imports are searched. The result is three files:

```text
warehouse/v1/stock_pb2.py         the messages
warehouse/v1/stock_pb2.pyi        types for editors and checkers
warehouse/v1/stock_pb2_grpc.py    client stub and server base class
```

Never edit these files. The next run replaces them. If something is wrong, change the contract.

### The server

You get a base class with one method for each rpc. Your class inherits from it and fills the methods:

```python
from concurrent import futures

import grpc
from warehouse.v1 import stock_pb2, stock_pb2_grpc

ITEMS = {"PEN-1": ("Blue pen", 250)}


class StockService(stock_pb2_grpc.StockServiceServicer):
    def GetItem(self, request, context):
        if request.sku not in ITEMS:
            context.abort(grpc.StatusCode.NOT_FOUND, f"no item {request.sku}")
        name, quantity = ITEMS[request.sku]
        return stock_pb2.Item(sku=request.sku, name=name, quantity=quantity)


server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
stock_pb2_grpc.add_StockServiceServicer_to_server(StockService(), server)
server.add_insecure_port("[::]:50051")
server.start()
server.wait_for_termination()
```

- `request` is a `GetItemRequest`, already decoded. `context` has information about the call.
- `context.abort` ends the call with a status and raises an exception, so the lines below do not run.
- The thread pool decides how many calls run at the same time. The eleventh waits.
- `add_insecure_port` opens a port without encryption. That is fine on your own computer and nowhere else.
- `start` returns at once. Without the last line the program would end.

### The client

```python
import grpc
from warehouse.v1 import stock_pb2, stock_pb2_grpc

with grpc.insecure_channel("localhost:50051") as channel:
    stock = stock_pb2_grpc.StockServiceStub(channel)
    try:
        item = stock.GetItem(stock_pb2.GetItemRequest(sku="PEN-1"), timeout=1.0)
        print(item.name, item.quantity)
    except grpc.RpcError as error:
        print(error.code().name, error.details())
```

A **channel** stands for the connection to a service. Opening it costs time, so create one channel when the program starts and use it for all calls. It is safe to share between threads. Do not create a channel for each call, although short examples like this one look as if you should.

With the server running, the client prints `Blue pen 250`. If you ask for `PEN-9`, it prints `NOT_FOUND no item PEN-9`. If the server is not running, it prints `UNAVAILABLE` with a text about the failed connection.

### Working with messages in Python

```python
item = stock_pb2.Item(sku="PEN-1", quantity=5)
item.tags.append("office")          # repeated fields act like lists
item.location.hall = "B"            # nested messages exist at once
data = item.SerializeToString()     # bytes, in spite of the name
same = stock_pb2.Item.FromString(data)
```

This assumes the longer `Item` of the last lesson. A wrong name or type raises an error at once: `Item(skuu="x")` fails, and so does `quantity="five"`. You cannot assign a list to a repeated field, so use `extend`, and you fill a nested message with `CopyFrom` or by its fields.

`google.protobuf.json_format` turns messages into JSON and back. That is useful for logs and tests. In JSON, field names appear in camel case, such as `priceCents`, and `int64` values become texts, because JavaScript cannot hold all of them exactly.

### Where do generated files live?

There are two schools. Some teams store generated code in the repository, so nobody needs the compiler. Others generate it in each build and ignore it in version control. Both work. What does not work is a copy of the `.proto` file in each service. The copies drift apart. Keep the contracts in one place, for example in their own repository, and let the build publish packages for each language.

### Synchronous or asynchronous

The Python package has two forms. The one above uses threads and normal functions. `grpc.aio` uses `async def` and `await` and fits programs that are built on `asyncio`. The contract and the generated messages are the same. Do not mix the two in one server without need, because a blocking call in an asynchronous method stops all others.

### Exercise

Add a method `SetQuantity` that takes a SKU and a new quantity and returns the item. A negative quantity is refused with `INVALID_ARGUMENT`. Write the change of the contract and the method.

### Solution

```protobuf
service StockService {
  rpc GetItem(GetItemRequest) returns (Item);
  rpc SetQuantity(SetQuantityRequest) returns (Item);
}

message SetQuantityRequest {
  string sku = 1;
  int32 quantity = 2;
}
```

```python
def SetQuantity(self, request, context):
    if request.quantity < 0:
        context.abort(grpc.StatusCode.INVALID_ARGUMENT, "quantity is negative")
    if request.sku not in ITEMS:
        context.abort(grpc.StatusCode.NOT_FOUND, f"no item {request.sku}")
    name, _ = ITEMS[request.sku]
    ITEMS[request.sku] = (name, request.quantity)
    return self.GetItem(stock_pb2.GetItemRequest(sku=request.sku), context)
```

Generate the code again after the change of the contract. Until then, the new method does not exist in the stub. An old server answers a new client with the status `UNIMPLEMENTED`.

### Key points

- `protoc` creates message classes, a client stub and a server base class.
- Generated files are never edited by hand.
- Create one channel and use it for all calls.
- `context.abort` ends a call with a status code.
- Keep contracts in one shared place, not as copies.

### Questions

Question: Which steps lead from a proto file to a running call?
Answer: I generate code with protoc or a tool around it, implement the methods of the generated base class, and register it with a server that listens on a port. The client opens a channel, creates the stub and calls the method with a request message.

Question: Why should you not create a new channel for each call?
Answer: A channel opens a TCP connection and usually a TLS session, which takes several round trips. One channel carries many calls at the same time, so I create it once and share it.

Question: What happens when a client calls a method that the server does not know yet?
Answer: The server answers with the status UNIMPLEMENTED. So new methods must be released on the servers first, and then in the clients.

Question: Why does protobuf JSON show an int64 as text?
Answer: Many JSON readers, for example in JavaScript, store numbers as doubles, which are exact only up to about 9 times 10 to the power of 15. As text, no digit is lost.
