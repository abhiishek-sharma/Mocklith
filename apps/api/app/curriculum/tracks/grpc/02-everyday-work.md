---
title: Everyday work with gRPC
level: intermediate
---

## Optional, oneof, maps and ready-made types
Real contracts need more than plain fields. You must say "the user did not fill this in", "either a card or an invoice", or "at this moment". Protocol Buffers has an answer for each.

### Was the field set?

In proto3, a plain `int32` that was never set reads as 0. Put `optional` in front, and the message remembers whether it was set. This is called **field presence**.

```protobuf
message UpdateItemRequest {
  string sku = 1;
  optional int32 quantity = 2;
  optional string name = 3;
}
```

```python
if request.HasField("quantity"):
    item.quantity = request.quantity      # may be 0 on purpose
```

Without `optional`, a call that only changes the name would also set the quantity to 0. Fields with a message type always have presence, so they need no `optional`. For repeated fields and maps there is none: an empty list and no list are the same.

Newer files may start with an `edition` line in place of `syntax`. There, presence is the default for plain fields. Look at the first line of a file before you judge it.

### One of several

```protobuf
message Payment {
  int64 amount_cents = 1;
  oneof method {
    Card card = 2;
    Invoice invoice = 3;
    string voucher_code = 4;
  }
}
```

In a **oneof**, at most one field is set. If you set another, the first is cleared. The generated code can tell which one it is:

```python
match payment.WhichOneof("method"):
    case "card":
        charge(payment.card)
    case "invoice":
        send_invoice(payment.invoice)
    case "voucher_code":
        redeem(payment.voucher_code)
    case None:
        context.abort(grpc.StatusCode.INVALID_ARGUMENT, "method is missing")
```

Do not forget the last case. It also appears when a newer client uses a method that your version does not know. A oneof cannot contain repeated fields directly. Wrap the list in a message.

### Maps

`map<string, int32> stock_by_hall = 5;` is a field with keys and values. Keys can be whole numbers, booleans or texts. The order is not defined. A map cannot be `repeated`. If a pair needs more information later, a map is a dead end, so a repeated message with a key field is often the better plan.

### Time, durations and other known types

Protocol Buffers brings a set of messages that everybody uses, the **well-known types**:

```protobuf
import "google/protobuf/timestamp.proto";
import "google/protobuf/duration.proto";
import "google/protobuf/field_mask.proto";

message Delivery {
  google.protobuf.Timestamp arrives_at = 1;
  google.protobuf.Duration unloading_time = 2;
}
```

| Type | Meaning |
|---|---|
| `Timestamp` | a moment in UTC, seconds and nanoseconds since 1970 |
| `Duration` | a length of time |
| `Empty` | a message without fields |
| `FieldMask` | a list of field names |
| `Struct` | free JSON-like data |
| `Any` | any message together with its type name |

A `Timestamp` has no time zone and no calendar day. A birthday or a closing day is not a moment, so use a text such as `2026-05-31` or a message with year, month and day.

Avoid `Empty` for replies of your own methods. If you need a field later, you must change the type of the reply, which breaks clients. An own empty message can grow. Use `Struct` and `Any` rarely, since they give up what the contract is for.

### Partial updates with a field mask

For large objects, one `optional` for each field is a lot of text. The other common way sends the object and a list of fields that count:

```python
def apply(target, changes, mask):
    allowed = {"name", "quantity"}
    for path in mask:
        if path not in allowed:
            raise ValueError(f"cannot update {path}")
        target[path] = changes.get(path)
    return target


item = {"sku": "PEN-1", "name": "Blue pen", "quantity": 250}
print(apply(item, {"quantity": 0, "name": ""}, ["quantity"]))
```

Output:
```text
{'sku': 'PEN-1', 'name': 'Blue pen', 'quantity': 0}
```

The name in `changes` is empty, but it is not in the mask, so it stays. The real types and helpers do the same with messages. The server must check the mask, or clients could change fields that they should not.

### Checking values

The contract knows types but not rules such as "quantity is at least 0" or "sku is not empty". The server must check them. You can write this by hand, or use a validation library with rules as options beside the fields. Never trust that a generated client sends sensible values.

### Exercise

A search accepts either a text or a barcode, but not both, and an optional largest price in cents. A price of 0 is a real limit for free items. Write the request.

### Solution

```protobuf
message SearchItemsRequest {
  oneof by {
    string text = 1;
    string barcode = 2;
  }
  optional int64 max_price_cents = 3;
}
```

`oneof` makes "both" impossible. "None" is still possible, so the server must check it. Without `optional`, the server could not tell a limit of 0 from no limit.

### Key points

- `optional` lets a reader see whether a field was set.
- A `oneof` holds at most one of its fields, and none is possible too.
- Use `Timestamp` for moments and text or an own message for calendar days.
- Prefer an own reply message to `Empty`, even if it has no fields today.
- Rules for values must be checked in the server.

### Questions

Question: How do you tell a field that was set to zero from one that was not set?
Answer: In proto3 I mark it as optional and ask for its presence, with HasField in Python. A plain field gives the default in both cases. Message fields have presence without the word.

Question: What must a server check after reading a oneof?
Answer: Whether anything is set at all. The client may have forgotten it, or a newer client may have used an option that this server does not know. Both cases look like "nothing set".

Question: How would you design a partial update?
Answer: Either with optional fields, where only fields that are present change, or with the object and a FieldMask that lists the changed fields. The mask suits large objects. In both cases the server limits which fields may change.

Question: Why is google.protobuf.Empty as a reply type risky?
Answer: It can never get a field. If the method must return something later, its reply type has to change, which breaks existing clients. An own empty reply message costs nothing and can grow.

## Unary calls and three kinds of streams
So far each call had one request and one reply. That is a **unary** call. gRPC has three more kinds, in which one or both sides send many messages in one call.

```protobuf
service StockService {
  rpc GetItem(GetItemRequest) returns (Item);
  rpc WatchItem(WatchItemRequest) returns (stream Item);
  rpc RecordCounts(stream Count) returns (RecordCountsReply);
  rpc CheckScans(stream Scan) returns (stream ScanResult);
}
```

| Kind | Requests | Replies | Example |
|---|---|---|---|
| unary | 1 | 1 | read one item |
| server streaming | 1 | many | live changes, a large export |
| client streaming | many | 1 | upload of counts or of a file |
| bidirectional | many | many | scanner at a door, chat |

### Server streaming

In Python the server method becomes a generator. Each `yield` sends a message:

```python
def WatchItem(self, request, context):
    for item in self.changes.subscribe(request.sku):
        if not context.is_active():
            return
        yield item
```

The client gets an object that it can loop over:

```python
for item in stock.WatchItem(stock_pb2.WatchItemRequest(sku="PEN-1")):
    print(item.quantity)
```

The loop ends when the server ends the call. If the call fails in between, the loop raises `grpc.RpcError`. The messages before it have been handled already.

### Client streaming

Now the client gives a generator, and the server loops:

```python
def RecordCounts(self, request_iterator, context):
    accepted = 0
    for count in request_iterator:
        self.save(count)
        accepted += 1
    return stock_pb2.RecordCountsReply(accepted=accepted)
```

```python
def read_counts(path):
    with open(path) as file:
        for line in file:
            sku, quantity = line.strip().split(",")
            yield stock_pb2.Count(sku=sku, quantity=int(quantity))

reply = stock.RecordCounts(read_counts("counts.csv"), timeout=60)
```

The file is never in memory as a whole. The server gives its reply at the end, but it may also end the call early, for example with an error.

### Both directions

With bidirectional streaming, the two directions are independent. The server can answer each message, or read ten and then send one. A simple version for a scanner, with plain generators so that you can run it:

```python
KNOWN = {"PEN-1", "PAD-4"}


def check_scans(scans):
    seen = 0
    for sku in scans:
        seen += 1
        yield f"{seen} {sku} {'ok' if sku in KNOWN else 'unknown'}"


def scanner():
    for sku in ["PEN-1", "CUP-9", "PAD-4"]:
        print("scan", sku)
        yield sku


for result in check_scans(scanner()):
    print("  ->", result)
```

Output:
```text
scan PEN-1
  -> 1 PEN-1 ok
scan CUP-9
  -> 2 CUP-9 unknown
scan PAD-4
  -> 3 PAD-4 ok
```

The output shows that question and answer take turns, without waiting for the end. A gRPC method looks nearly the same, with messages in place of texts.

### Order and ends

gRPC guarantees the order of messages **within one direction of one call**. It guarantees nothing between two calls, even on the same channel. Each side can say "I have no more messages" while the other goes on. The call is over when the server sends its status.

### When not to stream

Streams look attractive, but they make many things harder.

- **Retries.** After a broken stream, nobody knows by itself which messages were handled. You need numbers or a position to continue from.
- **Load.** A stream stays on one server for its whole life. New servers do not take over running streams.
- **Limits.** Proxies and load balancers often end calls after some time.
- **Errors for one message.** A status ends the whole call. If one count of a thousand is wrong, report it inside a normal message.

For a list of a few hundred items, use a unary call with pages: `page_size` and `page_token` in the request, `next_page_token` in the reply. For a file of several megabytes, a stream of parts is right, since a single message has a size limit, 4 MB for received messages in most implementations.

### How a stream ends badly

A client that no longer wants data should cancel the call, for example with `call.cancel()` in Python, or by leaving the loop and closing the call. If it only stops reading, the server keeps the call open. On the other side, the server should limit how long a stream may live and send something now and then, even when there is no news. A small "still here" message shows the client that silence is not a broken line.

### Exercise

Which kind of call fits? a) a report with two million rows, b) sign in, c) a device sends its temperature every second, and the server sometimes wants to change the interval, d) an upload of a picture with 30 MB.

### Solution

a) Server streaming, or pages with a token if clients must be able to continue later. b) Unary. c) Bidirectional, since both sides send at their own time. d) Client streaming: the first message holds the name and type, the others hold parts of, for example, 64 KB. A `oneof` in the message separates the two.

### Key points

- There are four kinds: unary, server streaming, client streaming and bidirectional.
- Order is guaranteed inside one direction of one call only.
- A status ends the whole stream, so report single problems in messages.
- Streams are harder to retry and to balance, so prefer unary calls with pages for normal lists.

### Questions

Question: Name the four kinds of gRPC calls with an example for each.
Answer: Unary, such as reading one item. Server streaming, such as live prices or a large export. Client streaming, such as uploading measurements. Bidirectional streaming, such as a chat or a scanner that gets an answer for each code.

Question: Are messages in a stream delivered in order?
Answer: Yes, within one direction of one call. There is no order between separate calls, and none between the two directions, except what the program itself creates.

Question: How do you transfer a 200 MB file with gRPC?
Answer: As a stream of small parts, because one message has a size limit and would have to fit into memory on both sides. The first message carries the metadata, and a checksum at the end proves that everything arrived. For very large files a signed address of an object store is often better.

Question: A stream of a million rows breaks after 600000. What now?
Answer: gRPC does not continue it by itself. The contract needs a position, for example the last key, that the client sends when it starts again. The client must also handle rows that arrive twice.

## Status codes and useful errors
Every gRPC call ends with a **status**: a code and an optional text. `OK` means success. All other codes tell the caller what kind of problem there is, and that decides what the caller does next.

### The codes

| Code | Number | Meaning |
|---|---|---|
| `OK` | 0 | success |
| `CANCELLED` | 1 | the caller gave up |
| `UNKNOWN` | 2 | an error without a better code, for example an uncaught exception |
| `INVALID_ARGUMENT` | 3 | the request is wrong, whatever the state of the system |
| `DEADLINE_EXCEEDED` | 4 | the time was over |
| `NOT_FOUND` | 5 | the thing does not exist |
| `ALREADY_EXISTS` | 6 | it exists and was to be created |
| `PERMISSION_DENIED` | 7 | the caller is known but may not do this |
| `RESOURCE_EXHAUSTED` | 8 | a quota or a limit is used up |
| `FAILED_PRECONDITION` | 9 | the system is not in the needed state |
| `ABORTED` | 10 | conflict with another change, try the whole step again |
| `OUT_OF_RANGE` | 11 | behind the valid end, for example of a file |
| `UNIMPLEMENTED` | 12 | the method does not exist here |
| `INTERNAL` | 13 | something is broken inside |
| `UNAVAILABLE` | 14 | the service cannot be reached now |
| `DATA_LOSS` | 15 | data is lost or damaged |
| `UNAUTHENTICATED` | 16 | valid sign-in data is missing |

### Pairs that are often confused

- `INVALID_ARGUMENT` or `FAILED_PRECONDITION`: a quantity of -5 is always wrong, so the first. Deleting a shelf that is not empty is wrong only now, so the second. The caller must first empty it.
- `UNAVAILABLE`, `ABORTED` or `FAILED_PRECONDITION`: for the first, repeat the same call after a pause. For the second, repeat the whole step, starting with reading. For the third, do not repeat before the state has changed.
- `UNAUTHENTICATED` or `PERMISSION_DENIED`: "who are you?" and "you may not".
- `NOT_FOUND` or `PERMISSION_DENIED`: if the caller should not even learn that the object exists, answer `NOT_FOUND`.

An exception that your Python server does not catch becomes `UNKNOWN`. If you see this code often, the server lacks error handling.

### Raising and reading

In the server you have seen `context.abort(code, text)`. In the client, decide by code and never by text:

```python
try:
    item = stock.GetItem(request, timeout=1.0)
except grpc.RpcError as error:
    match error.code():
        case grpc.StatusCode.NOT_FOUND:
            item = None
        case grpc.StatusCode.UNAVAILABLE | grpc.StatusCode.DEADLINE_EXCEEDED:
            raise StockTemporarilyDown() from error
        case _:
            raise
```

The text is for developers and may change with each release. Do not show it to users, and do not put secrets, SQL or stack traces in it.

### More than a text

"Invalid argument" does not help a form with ten fields. gRPC allows typed **details** in an error. Common messages for this are defined in `google/rpc/error_details.proto`, for example:

| Detail | Contains |
|---|---|
| `BadRequest` | a list of fields with a description of each problem |
| `RetryInfo` | how long to wait before the next try |
| `ErrorInfo` | a stable reason, a domain and extra data |
| `QuotaFailure` | which limit was reached |

```python
from google.protobuf import any_pb2
from google.rpc import code_pb2, error_details_pb2, status_pb2
from grpc_status import rpc_status


def abort_bad_field(context, field, description):
    violation = error_details_pb2.BadRequest.FieldViolation(
        field=field, description=description
    )
    detail = any_pb2.Any()
    detail.Pack(error_details_pb2.BadRequest(field_violations=[violation]))
    status = status_pb2.Status(
        code=code_pb2.INVALID_ARGUMENT,
        message="request is invalid",
        details=[detail],
    )
    context.abort_with_status(rpc_status.to_status(status))
```

This needs the package `grpcio-status`. The client reads the details with `rpc_status.from_call(error)`. Clients that do not know them still get the code and the text.

A small `ErrorInfo` with a reason such as `ITEM_LOCKED` is worth it in every service. Seventeen codes are too few to name each business case, and nobody then has to search in texts.

### Mapping to HTTP

If a gateway offers your service as JSON over HTTP, it translates the codes. The usual table:

| gRPC | HTTP |
|---|---|
| `INVALID_ARGUMENT`, `FAILED_PRECONDITION`, `OUT_OF_RANGE` | 400 |
| `UNAUTHENTICATED` | 401 |
| `PERMISSION_DENIED` | 403 |
| `NOT_FOUND` | 404 |
| `ALREADY_EXISTS`, `ABORTED` | 409 |
| `RESOURCE_EXHAUSTED` | 429 |
| `UNKNOWN`, `INTERNAL`, `DATA_LOSS` | 500 |
| `UNIMPLEMENTED` | 501 |
| `UNAVAILABLE` | 503 |
| `DEADLINE_EXCEEDED` | 504 |

### Exercise

Choose the code: a) an e-mail address without an @ sign, b) lending an item that somebody else has reserved until Friday, c) two people change the same record and the second loses, d) the service has reached its limit of calls for this customer, e) the database behind your service does not answer.

### Solution

a) `INVALID_ARGUMENT`. b) `FAILED_PRECONDITION`, since the call can work later. c) `ABORTED`: read again and repeat the step. d) `RESOURCE_EXHAUSTED`, best with `RetryInfo`. e) `UNAVAILABLE`, if a later try can help. Do not pass on the code of the database call blindly. If your service gets `NOT_FOUND` from another service because of its own mistake, the caller should see `INTERNAL`.

### Key points

- Seventeen codes tell the caller what kind of reaction makes sense.
- `INVALID_ARGUMENT` is always wrong, and `FAILED_PRECONDITION` is wrong now.
- Decide by code, never by text.
- Uncaught exceptions appear as `UNKNOWN` in Python.
- Typed details carry field problems, waiting times and stable reasons.

### Questions

Question: What is the difference between INVALID_ARGUMENT and FAILED_PRECONDITION?
Answer: An invalid argument is wrong whatever the state of the system, for example a negative count. A failed precondition means that the request is fine but the system is not in the right state, for example a shelf that is not empty. The caller can fix the state and try again.

Question: Which codes are worth an automatic retry?
Answer: UNAVAILABLE after a growing pause, and RESOURCE_EXHAUSTED if the server says when to come back. ABORTED needs a repeat of the whole step, not of the single call. For calls that change something, I first make sure that a repeat does no harm.

Question: Your monitoring shows many UNKNOWN errors from one Python service. What does this mean?
Answer: The methods raise exceptions that nobody catches, and gRPC turns them into UNKNOWN. I add an interceptor that logs the exception, and give known problems a proper code.

Question: How do you send a list of invalid fields to the client?
Answer: As typed error details, for example the BadRequest message with one entry for each field, packed into the status. The client reads them as data and can mark the right fields. The status text stays a short hint for developers.

## Deadlines, cancellation and retries
A page waits for the order service. The order service waits for the stock service. The stock service waits for a locked table. Without a limit, every program in the chain holds threads and memory for a user who closed the page long ago. Soon the whole system stands still because of one slow table.

### Deadlines

A **deadline** is the moment at which the caller gives up. In Python you pass a `timeout` in seconds, and gRPC calculates the deadline and sends the remaining time to the server.

> Without a timeout, a gRPC call can wait forever. Set one for every call.

When the time is over, the client gets `DEADLINE_EXCEEDED`. At about the same time the server sees that the call has ended.

How long? Not a round number for all. Take the slowest normal calls, for example the time in which 99 of 100 finish, and add a margin. For a call that normally takes 30 milliseconds, 300 are generous.

### Passing the time on

The order service has 800 milliseconds left. If it calls the stock service, that call must not get more than this. In Go and Java the deadline moves along when you pass on the context of the call. In Python you do it yourself:

```python
def budget(remaining, own_limit, reserve=0.05):
    if remaining is None:
        return own_limit
    left = remaining - reserve
    if left <= 0:
        raise TimeoutError("no time left for another call")
    return min(own_limit, left)


print(budget(None, 0.5))
print(round(budget(0.8, 0.5), 2), round(budget(0.3, 0.5), 2))
```

Output:
```text
0.5
0.5 0.25
```

In a method, `remaining` is `context.time_remaining()`. The reserve leaves time to send an answer.

### Cancellation

A client can also cancel a call before the deadline, for example when the user leaves the page. In both cases the server should stop. gRPC cannot stop your code by force. A Python method goes on after the end of the call unless it checks:

```python
def Export(self, request, context):
    for batch in self.read_batches(request):
        if not context.is_active():
            return
        yield batch
```

`context.add_callback(function)` calls a function when the call ends, which is useful to cancel a database query. In Go, the context has a channel `Done()` for the same purpose.

### What DEADLINE_EXCEEDED does not tell you

The client only knows that it stopped waiting. The server may never have seen the request, may be working on it, or may have finished. For a read this does not matter. For "create an order" it does: a blind second call may create a second order.

The cure is **idempotency**: a repeat has the same effect as one call. Let the client create an id for the step and send it with each try. The server stores the id with the result and gives the stored result to a repeat.

```python
results = {}


def create_order(request_id, sku):
    if request_id in results:
        return results[request_id]
    results[request_id] = f"order {len(results) + 1} for {sku}"
    return results[request_id]


print(create_order("a1", "PEN-1"))
print(create_order("a1", "PEN-1"))
print(create_order("b7", "PEN-1"))
```

Output:
```text
order 1 for PEN-1
order 1 for PEN-1
order 2 for PEN-1
```

In a real service the id and the order go into the database in one transaction.

### Retries by configuration

gRPC clients can repeat calls by themselves. You describe the rule in a **service config**:

```json
{
  "methodConfig": [{
    "name": [{ "service": "warehouse.v1.StockService", "method": "GetItem" }],
    "timeout": "1s",
    "retryPolicy": {
      "maxAttempts": 4,
      "initialBackoff": "0.1s",
      "maxBackoff": "1s",
      "backoffMultiplier": 2,
      "retryableStatusCodes": ["UNAVAILABLE"]
    }
  }]
}
```

```python
options = [("grpc.service_config", json.dumps(service_config))]
channel = grpc.insecure_channel("stock:50051", options=options)
```

`maxAttempts` counts the first try too. The pauses grow and have a random part, so that clients do not return all at once. The deadline covers **all** tries together. Once the first part of a reply has arrived, the call is no longer repeated.

Retries can make an outage worse. If four callers stand in a chain and each tries three times, the service at the end can get up to 81 times the calls. Repeat at one level only, usually the outermost or the one next to the failure, and add a limit for the share of retries.

### Exercise

`CreateShipment` returns `DEADLINE_EXCEEDED` in 1 of 1000 calls. A colleague adds this code to the list of retryable codes. What can happen, and what do you need first?

### Solution

The server may have created the shipment already, so the repeat creates a second one, and two parcels leave the house. First, the request needs an id created by the client, and the server must recognize it. Then a repeat is safe. In addition the deadline must be long enough for a second try, or the repeat has no time at all.

### Key points

- Set a deadline for every call, and pass the remaining time to calls below.
- A server must check for the end of a call and stop its work itself.
- After `DEADLINE_EXCEEDED` you do not know whether the work was done.
- Repeat changing calls only if a repeat has no second effect.
- Too many retries at too many levels turn a small problem into an outage.

### Questions

Question: What is the default timeout of a gRPC call?
Answer: None. Without a deadline, a client can wait without end. So every call gets one, chosen from the normal duration of that method.

Question: A call that creates an order ends with DEADLINE_EXCEEDED. May the client simply send it again?
Answer: Not blindly. The server may have finished the work after the client gave up. The request needs a unique id that the server stores, so that a repeat returns the first result and creates nothing new.

Question: Does a Python server stop working when the client cancels?
Answer: Not by itself. The call is marked as ended, but the method runs on until it checks the context or returns. Long loops should check is_active, and running queries should be cancelled in a callback.

Question: How can retries make an outage worse?
Answer: They multiply the load on a service that is already failing, and with retries at several levels the factors multiply too. I retry at one level, with growing random pauses, a small number of tries and a limit on the share of retries.

## Metadata and interceptors
Some information belongs to a call but not to its request: the token of the user, an id for tracing, the language. In HTTP such things are headers. In gRPC they are **metadata**: a list of pairs of key and value.

### Sending and reading

```python
metadata = [
    ("authorization", f"Bearer {token}"),
    ("x-request-id", "req-81"),
]
item = stock.GetItem(request, timeout=1.0, metadata=metadata)
```

```python
def GetItem(self, request, context):
    metadata = dict(context.invocation_metadata())
    request_id = metadata.get("x-request-id", "none")
```

- Keys are written in lower case.
- Values are plain text in ASCII. If a key ends in `-bin`, the value is bytes.
- Keys that begin with `grpc-` belong to gRPC.
- A key can appear several times, so `dict` keeps only the last one.
- The total size is limited, often to 8 KB. Metadata is not a place for data.

A server can send metadata too: **initial metadata** before the first message, and **trailing metadata** after the last one, together with the status. Trailing metadata suits facts that are known only at the end, such as the number of rows.

Business data belongs in the request message. If a method cannot work without the customer number, make it a field. Metadata is invisible in the contract, so a caller would not know about it.

### Interceptors

Every method needs a log line, a time measurement and a check of the token. Copying this into each method is tiresome, and one day somebody forgets the check. An **interceptor** is code that runs around every call. In other frameworks this is called middleware.

The principle in plain Python:

```python
def logging_step(call, handler):
    print("start", call["method"])
    reply = handler(call)
    print("end", call["method"], reply)
    return reply


def auth_step(call, handler):
    if call.get("token") != "good":
        return "UNAUTHENTICATED"
    return handler(call)


def chain(steps, handler):
    for step in reversed(steps):
        handler = lambda call, step=step, inner=handler: step(call, inner)
    return handler


run = chain([logging_step, auth_step], lambda call: "OK")
run({"method": "GetItem", "token": "good"})
run({"method": "GetItem"})
```

Output:
```text
start GetItem
end GetItem OK
start GetItem
end GetItem UNAUTHENTICATED
```

The order matters. The log stands outside, so it also sees refused calls. With the order turned around, they would never appear in the log.

### A server interceptor in Python

```python
class TokenInterceptor(grpc.ServerInterceptor):
    def __init__(self, is_valid):
        self.is_valid = is_valid

        def refuse(request, context):
            context.abort(grpc.StatusCode.UNAUTHENTICATED, "token is not valid")

        self.refusal = grpc.unary_unary_rpc_method_handler(refuse)

    def intercept_service(self, continuation, details):
        metadata = dict(details.invocation_metadata)
        if self.is_valid(metadata.get("authorization", "")):
            return continuation(details)
        return self.refusal


server = grpc.server(
    futures.ThreadPoolExecutor(max_workers=10),
    interceptors=[TokenInterceptor(check_token)],
)
```

`details.method` holds the full name, such as `/warehouse.v1.StockService/GetItem`. `continuation` gives back the handler of the next step. If the token is wrong, the interceptor returns another handler that ends the call. This simple `refusal` handler suits unary methods. For streaming methods you need a handler of the matching kind.

### On the client

Clients have interceptors as well. Typical uses are adding the token to every call, setting a default deadline, and measuring. You wrap the channel with `grpc.intercept_channel(channel, interceptor)` and create the stub from the result. So the rest of the program never thinks about tokens.

### What belongs where

| Task | Good place |
|---|---|
| check the token | server interceptor |
| "may this user change this item?" | the method or the layer below, since it needs data |
| log, metrics, traces | interceptors on both sides |
| turn unexpected exceptions into `INTERNAL` | outermost server interceptor |
| validate the fields of a request | interceptor with a validation library, or the method |

For metrics and traces, use the ready-made interceptors of OpenTelemetry. They pass the trace id along in metadata, so that you can follow one request through all services.

### Passing metadata on

Metadata does not travel further by itself. If service A calls B, and B calls C, then C sees only what B sends. For the trace id you want it to go on, and for a token you must decide: may B use the token of the user for C, or does B call in its own name? Write this decision down.

### Exercise

A service needs the language of the user to choose texts, and the id of the shop, without which no method works. Where do you put the two values?

### Solution

The shop id goes into every request message as a field. It is part of the meaning, and the contract should show it. The language can be metadata, such as `accept-language`, with a default if it is missing, since each method works without it.

### Key points

- Metadata carries pairs beside the message, in both directions.
- Data that a method needs belongs in the request, where the contract shows it.
- Interceptors run around each call and hold code that all methods share.
- The order of interceptors matters: logging outside, checks inside.

### Questions

Question: What is metadata in gRPC, and what do you use it for?
Answer: Pairs of key and value that travel beside the messages, like HTTP headers. I use it for tokens, trace ids and similar technical information. Business data goes into the request, because metadata is not visible in the contract.

Question: What is an interceptor?
Answer: Code that runs around every call on the client or the server. It is the place for checking tokens, logging, metrics, default deadlines and turning exceptions into status codes, so that no method can forget them.

Question: Refused calls do not appear in your logs. What may be the reason?
Answer: The order of the interceptors. If the check of the token comes before the logging, a refused call never reaches the logging step. The logging interceptor must be the outermost.

Question: What is trailing metadata?
Answer: Metadata that the server sends after the last message, together with the status. It can hold facts that are known only at the end, for example the number of rows or typed error details.

## Tools, reflection and tests
You cannot type a gRPC call into the address bar of a browser. Other tools fill this gap, and tests need a small trick too.

### Calling from the terminal

**grpcurl** is for gRPC what `curl` is for HTTP. You write the request as JSON:

```bash
grpcurl -plaintext localhost:50051 list
grpcurl -plaintext localhost:50051 describe warehouse.v1.StockService

grpcurl -plaintext -d '{"sku": "PEN-1"}' \
  localhost:50051 warehouse.v1.StockService/GetItem

grpcurl -H "authorization: Bearer $TOKEN" \
  -import-path proto -proto warehouse/v1/stock.proto \
  -d '{"sku": "PEN-1"}' stock.example.com:443 warehouse.v1.StockService/GetItem
```

`-plaintext` means without TLS. The last command shows the way for a server that does not describe itself: you give it the contract. Several API apps with windows and buttons can send gRPC calls as well.

### Reflection

For `list` and `describe`, the server must tell its contract. This is **server reflection**, a service that you turn on. In Python it comes with the package `grpcio-reflection`:

```python
from grpc_reflection.v1alpha import reflection

names = (
    stock_pb2.DESCRIPTOR.services_by_name["StockService"].full_name,
    reflection.SERVICE_NAME,
)
reflection.enable_server_reflection(names, server)
```

It is very useful during development. On a server that strangers can reach, turn it off or protect it, because it shows every method.

### Linting and generating with Buf

`protoc` with many options is awkward. **Buf** is a common tool around it:

```bash
buf lint
buf generate
buf breaking --against '.git#branch=main'
```

`lint` checks names and style. `generate` creates code for all languages that are listed in a file. `breaking` compares the contract with an older version and fails if a change would hurt clients. Run all three in the build.

### Testing the rules

Keep business rules out of the class for gRPC, as with any API. Then most tests need no gRPC at all. You can call a method of the service directly with a small fake for the context:

```python
class Aborted(Exception):
    pass


class FakeContext:
    def abort(self, code, details):
        raise Aborted(code, details)


class StockService:
    def __init__(self, quantities):
        self.quantities = quantities

    def TakeItem(self, request, context):
        if self.quantities.get(request["sku"], 0) < request["count"]:
            context.abort("FAILED_PRECONDITION", "not enough in stock")
        self.quantities[request["sku"]] -= request["count"]
        return self.quantities[request["sku"]]


service = StockService({"PEN-1": 3})
print(service.TakeItem({"sku": "PEN-1", "count": 2}, FakeContext()))
try:
    service.TakeItem({"sku": "PEN-1", "count": 2}, FakeContext())
except Aborted as error:
    print(error.args[0])
```

Output:
```text
1
FAILED_PRECONDITION
```

The fake raises an exception as the real `abort` does. A fake that does nothing would let the code run on, and the test would check something that never happens in reality.

### Testing with a real server

Direct calls skip encoding, interceptors and status codes. So add some tests with a real server in the same process:

```python
import pytest


@pytest.fixture
def stub():
    server = grpc.server(futures.ThreadPoolExecutor(max_workers=2))
    stock_pb2_grpc.add_StockServiceServicer_to_server(StockService(), server)
    port = server.add_insecure_port("localhost:0")
    server.start()
    with grpc.insecure_channel(f"localhost:{port}") as channel:
        yield stock_pb2_grpc.StockServiceStub(channel)
    server.stop(grace=None)


def test_unknown_item(stub):
    with pytest.raises(grpc.RpcError) as caught:
        stub.GetItem(stock_pb2.GetItemRequest(sku="PEN-9"), timeout=2)
    assert caught.value.code() == grpc.StatusCode.NOT_FOUND
```

Port 0 lets the system choose a free port, so tests can run side by side. Go has a connection in memory for this, called `bufconn`, and Java an in-process server.

### When a call fails: where to look

| Message | Typical cause |
|---|---|
| `UNAVAILABLE`, connection refused | wrong port, server down |
| `UNAVAILABLE` directly at the start | one side uses TLS and the other does not |
| `UNIMPLEMENTED` | wrong package or service name, old server, or a proxy that sends to the wrong place |
| `INTERNAL` with a hint about HTTP | a proxy that does not support HTTP/2 to the server |
| `RESOURCE_EXHAUSTED`, message larger than max | reply above the size limit |

In Python you can turn on details with the environment variable `GRPC_VERBOSITY=debug`.

### What each kind of test finds

Three levels complete each other. Tests of plain functions find mistakes in the rules, in milliseconds. Tests with a real server in the process find wrong status codes, a forgotten interceptor and a field that is never filled. A check of the contract in the build finds changes that would break other teams. A test against the deployed service finds the rest: certificates, addresses, load balancers. One or two calls after each release are enough for that.

### Exercise

`grpcurl -plaintext stock.example.com:443 list` hangs or fails with a connection error, but your program works with this server. Name the likely cause. Then the corrected command says that the server does not support the reflection API. What now?

### Solution

Port 443 speaks TLS, and `-plaintext` sends without it. Leave out the option. Without reflection, give the contract with `-import-path` and `-proto`. The calls then work, since reflection is needed only to find out types.

### Key points

- `grpcurl` sends calls from the terminal with JSON as input.
- Reflection lets a server describe itself. Protect it on public servers.
- Check style and breaking changes of contracts in the build.
- Test rules directly, and some calls with a real server on port 0.

### Questions

Question: How do you try out a gRPC service by hand?
Answer: With grpcurl or an API app that supports gRPC. If the server offers reflection, the tool reads the methods from it. Otherwise I give it the proto files.

Question: How do you test a gRPC service?
Answer: Rules are tested as plain functions. A few tests start a real server in the test process on a free port and use the generated stub, which covers encoding, interceptors and status codes. The build also checks the contract for breaking changes.

Question: A client gets UNIMPLEMENTED for a method that exists in the contract. What do you check?
Answer: Whether the running server has the new version, whether package, service and method name are the same on both sides, whether the service was registered, and whether a proxy sends the call to another service.

Question: Why should a fake context raise an exception in abort?
Answer: Because the real one does. The code after abort relies on not being reached. A fake that returns would let the method go on and test a path that cannot happen.
