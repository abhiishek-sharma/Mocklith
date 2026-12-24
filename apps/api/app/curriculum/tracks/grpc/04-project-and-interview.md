---
title: Project and interview preparation
level: advanced
---

## Project: a reservation service
You build a service that reserves seats for events. It has a unary call that must be safe to repeat, a stream with live numbers, clear errors and tests. The point is not the amount of code but the decisions.

### Step 1: write down the hard questions

- Two people want the last seat at the same moment. One must get a clear answer.
- A client gets no answer and tries again. It must not have two reservations.
- A screen in the hall shows the number of free seats at once.

### Step 2: the contract

```protobuf
syntax = "proto3";

package seats.v1;

import "google/protobuf/timestamp.proto";

service SeatService {
  // Safe to repeat with the same request_id.
  rpc Reserve(ReserveRequest) returns (Reservation);
  rpc WatchFree(WatchFreeRequest) returns (stream FreeSeats);
}

message ReserveRequest {
  string request_id = 1;
  string event_id = 2;
  int32 seats = 3;
}

message Reservation {
  string id = 1;
  int32 seats = 2;
  google.protobuf.Timestamp expires_at = 3;
}

message WatchFreeRequest {
  string event_id = 1;
}

message FreeSeats {
  int32 free = 1;
}
```

The customer is not a field, because the token says who it is. `request_id` is created by the client. `FreeSeats` always holds the full number and not a difference such as "minus 2". If one message is lost in a break, the next one repairs everything.

### Step 3: the rules without gRPC

```python
class Refused(Exception):
    def __init__(self, code, text):
        super().__init__(text)
        self.code = code


class SeatBook:
    def __init__(self, free):
        self.free = free
        self.by_request = {}

    def reserve(self, customer, request_id, seats):
        if not request_id or not 1 <= seats <= 8:
            raise Refused("INVALID_ARGUMENT", "request_id and 1 to 8 seats needed")
        key = (customer, request_id)
        if key in self.by_request:
            number, old_seats = self.by_request[key]
            if old_seats != seats:
                raise Refused("INVALID_ARGUMENT", "request_id used before")
            return number
        if seats > self.free:
            raise Refused("FAILED_PRECONDITION", f"only {self.free} seats left")
        self.free -= seats
        self.by_request[key] = (f"R{len(self.by_request) + 1}", seats)
        return self.by_request[key][0]


book = SeatBook(free=5)
steps = [("mina", "a1", 3), ("mina", "a1", 3), ("omar", "a1", 3), ("omar", "a2", 2)]
for customer, request_id, seats in steps:
    try:
        print(customer, request_id, book.reserve(customer, request_id, seats))
    except Refused as error:
        print(customer, request_id, error.code, error)
print(book.free)
```

Output:
```text
mina a1 R1
mina a1 R1
omar a1 FAILED_PRECONDITION only 2 seats left
omar a2 R2
0
```

Look at the second line: the repeat gives the same reservation, and no seats are lost. The key contains the customer, so the ids of two people cannot meet. If somebody uses the same id for another request, that is a mistake in the client and is refused.

The program is not yet safe for several threads. In the real service, `reserve` runs in a database transaction. It locks the row of the event, and a unique rule on customer and request id protects against two equal calls at the same moment.

### Step 4: the service as a thin layer

```python
class SeatService(seats_pb2_grpc.SeatServiceServicer):
    def __init__(self, store, news):
        self.store = store
        self.news = news

    def Reserve(self, request, context):
        try:
            row = self.store.reserve(
                current_customer(context),
                request.event_id,
                request.request_id,
                request.seats,
            )
        except Refused as error:
            context.abort(grpc.StatusCode[error.code], str(error))
        self.news.publish(request.event_id)
        reply = seats_pb2.Reservation(id=row.id, seats=row.seats)
        reply.expires_at.FromDatetime(row.expires_at)
        return reply

    def WatchFree(self, request, context):
        with self.news.subscribe(request.event_id) as changes:
            while context.is_active():
                yield seats_pb2.FreeSeats(free=self.store.free(request.event_id))
                changes.wait(timeout=30)
```

`WatchFree` registers for changes **before** it reads the number for the first time. The other way around, a change between the two steps would be lost. After a change, or after 30 seconds at the latest, it reads the number and sends it. So even a lost signal is repaired soon. `news` stands for a small class of yours, and with several servers it listens to a message broker.

Each watcher holds a thread. For a few screens in a hall that is fine. For thousands of viewers, use `grpc.aio` and one shared reader for each event.

### Step 5: the client

```python
import uuid


def reserve_with_retry(stub, event_id, seats):
    request = seats_pb2.ReserveRequest(
        request_id=str(uuid.uuid4()), event_id=event_id, seats=seats
    )
    for attempt in range(3):
        try:
            return stub.Reserve(request, timeout=2.0)
        except grpc.RpcError as error:
            retry = error.code() in (
                grpc.StatusCode.UNAVAILABLE,
                grpc.StatusCode.DEADLINE_EXCEEDED,
            )
            if not retry or attempt == 2:
                raise
            time.sleep(random.uniform(0, 0.2 * 2**attempt))
```

The id is created **once, outside the loop**. If it stood inside, every try would be a new request, and all the work on the server would be for nothing. Here even `DEADLINE_EXCEEDED` may be repeated, because the method is built for it.

### Step 6: what to test

1. Rules: the table of cases from step 3, plus the limits 0, 1, 8 and 9.
2. With a real server on a free port: status codes, a repeat with the same id, a call without a token.
3. With a real database: twenty threads want the last seat, and exactly one succeeds.
4. The stream: open it, reserve, and wait for the new number with a time limit.
5. The contract: no breaking change compared with the main branch.

### Exercise

Reservations end after ten minutes if they are not paid. Where does this rule go, and does the watcher learn about it?

### Solution

The store counts only reservations whose end lies in the future, or a job deletes old ones. The number of free seats then changes without a call of `Reserve`, so no signal is sent. The job must publish a change, or the watcher shows it at the next regular reading after at most 30 seconds. For a screen in a hall, the second is good enough.

### Key points

- An id from the client makes a changing call safe to repeat, if it is created once.
- Send full states in streams rather than differences.
- Subscribe first and read afterwards, or changes get lost.
- Keep rules and gRPC apart, and test the race for the last seat with a real database.

### Questions

Question: Why does the client and not the server create the request id?
Answer: The id must be the same for all tries of one step. If the answer of the first try is lost, the client never learns an id from the server. Only the client knows that both tries mean the same step.

Question: Why does the stream send the number of free seats and not the change?
Answer: A full state repairs itself. If a message is missed during a break, the next one is right again. With differences, one lost message makes all later numbers wrong.

Question: How do you prevent that two callers get the last seat?
Answer: The check and the change happen in one transaction that locks the row of the event, or in one conditional update that succeeds only if enough seats are left. A check in the memory of one server does not help when several servers run.

## Interview preparation: gRPC and Protocol Buffers
Interviews on gRPC rarely ask for syntax. They ask why you would choose it, what happens on the wire, how contracts change, and what goes wrong in production.

### Short answers you should have ready

| Topic | The core of the answer |
|---|---|
| gRPC | remote calls from a contract, binary messages, HTTP/2 |
| field number | identity on the wire, never changed or reused |
| four kinds of calls | unary, server, client and bidirectional streaming |
| deadline | how long the caller waits, passed on to calls below |
| status | code in the trailers, HTTP status stays 200 |
| channel | long-lived connection, shared, created once |
| load balancing | for each call, not for each connection |
| metadata | pairs beside the message, for tokens and trace ids |
| presence | `optional` separates 0 from "not set" |
| browser | gRPC-Web or a JSON gateway |

### Comparisons you may be asked for

**gRPC or REST?** Start with the users of the API. Unknown outside users, browsers and caches speak for JSON over HTTP. Many internal services, streams, several languages and strict types speak for gRPC. Say that both can stand side by side with a gateway.

**gRPC or a message queue?** gRPC is a direct question, and both sides must run at the same time. A queue stores the message, so the receiver may be down, and many receivers can read it. "Reserve this seat and tell me the result" is a call. "A seat was reserved" is an event for a queue.

**gRPC or GraphQL?** GraphQL lets clients choose fields and suits pages with changing needs. gRPC has fixed methods and suits services that talk to each other.

### Tricky cases

- **A call works alone and fails in a loop.** Look for a new channel for each call, or for a limit on streams.
- **A new server gets no traffic.** Long connections, see load balancing.
- **A value of 0 disappears.** Plain proto3 fields do not write defaults. The reader sees 0, but JSON output may leave the field out.
- **Old readers and a new enum value.** They see an unknown number and need a default case.
- **`UNAVAILABLE` after exactly ten quiet minutes.** A device in between closes idle connections. Use keepalive that fits the settings of the server.
- **Error rate is zero on the balancer.** It counts HTTP codes and not `grpc-status`.

### A calculation

Interviewers sometimes ask how large a message is. Take `Item` with `sku = 1` ("PEN-1"), `quantity = 3` with 250 and `price_cents = 4` with 199. Field 1: tag, length and 5 letters make 7 bytes. Field 3: tag and 2 bytes, since 250 is above 127, make 3. Field 4: 199 is above 127 as well, so 3. Together 13 bytes, plus 5 bytes of gRPC prefix.

```python
def size(field, value):
    def varint(number):
        return max(1, (number.bit_length() + 6) // 7)

    if isinstance(value, str):
        length = len(value.encode())
        return varint(field << 3 | 2) + varint(length) + length
    return varint(field << 3) + varint(value)


print(size(1, "PEN-1") + size(3, 250) + size(4, 199))
```

Output:
```text
13
```

### How to show experience

Definitions are easy to learn. Stories convince. Prepare one short story for each of these: a contract change that you planned in steps, a timeout or retry that caused trouble, and a problem that you found with a tool. Say what you saw, what you suspected, how you proved it, and what you changed. If you have no such story from work, build the reservation service of this course and break it on purpose.

### Exercise

Scenario: service A calls B, and B calls C. At noon C becomes slow. Ten minutes later A no longer answers at all, although most of its calls do not need C. Explain the chain of events and name the measures.

### Solution

B waits for C, and its threads are all busy with waiting. So B answers late even for calls that do not need C. A waits for B, and its threads fill up too. If clients retry, the load grows further. Measures: short deadlines that are passed on, so that waiting ends. A limit for the number of calls to C at the same time, so that the rest of B stays free. A **circuit breaker**, which refuses calls to C for some seconds after many failures. Retries at one level only. A sensible answer without C, such as a stored value. And alerts on the time of the slowest calls, so that people notice before the queue is full.

### Exercise

Scenario: your team has twelve services with JSON over HTTP. A colleague proposes to change everything to gRPC because "it is ten times faster". What do you say?

### Solution

I ask what is slow today and measure it. If most of the time goes into the database, another format changes nothing that users notice. Real reasons for gRPC would be broken contracts between teams, hand-written clients in several languages, or a need for streams. If these exist, I propose one new connection between two services as a trial, with contract checks, balancing and monitoring in place. JSON stays for outside users. A change of all twelve at once has a high risk and brings no quick gain.

### Exercise

Scenario: after a release of the order service, the reports show the wrong currency for old orders. The contract was changed: `string currency = 5` was removed and `string country = 5` was added. Orders are stored as protobuf bytes in the database. What happened, and how do you repair it?

### Solution

The number 5 got a new meaning. Stored orders still have the currency in field 5, and new code reads it as a country. Nothing fails, because both are texts. To repair it, restore `currency = 5` at once and give `country` a new number. The orders that were written in between have a country in field 5. They must be found by date or by their content and converted with a script. After that, reserve numbers on each deletion, and add a check for breaking changes to the build. For data that is stored for long, note the version of the contract beside it.

### Key points

- Begin comparisons with the needs of the callers, not with speed.
- Know what is on the wire: tags, varints, five bytes of prefix, trailers.
- Deadlines, limits and few retries stop a failure from spreading.
- Reused field numbers damage data silently, also in storage.

### Questions

Question: What are the main disadvantages of gRPC?
Answer: Messages cannot be read without the contract and tools, browsers need a translation, HTTP caching does not work, and a build step for code is needed. Long connections also need load balancing at the level of calls. For a small public API these costs are higher than the gain.

Question: When do you prefer a message queue to a gRPC call?
Answer: When the sender does not need an answer now, when the receiver may be down for a while, or when several receivers want the same event. A gRPC call fits when I need the result to go on.

Question: Service C is slow and takes down A and B with it. Which measures stop this?
Answer: Deadlines on every call that are passed on, a limit on the number of calls waiting for C, a circuit breaker that refuses quickly after many failures, and retries at one level only. In addition, a fallback answer if the data of C is not essential.

Question: What happens on the wire when you call a unary method?
Answer: The client sends an HTTP/2 POST to the path with package, service and method. The body holds the message with a five byte prefix. The server answers with status 200, a message in the same form, and trailers with grpc-status and an optional text.

Question: How would you introduce gRPC in an existing system?
Answer: Step by step. I choose one internal connection that profits, set up the shared contracts with linting and breaking checks, generated packages, deadlines, balancing and metrics. When this works in production, I decide about more. The outside API stays JSON, possibly through a gateway.
