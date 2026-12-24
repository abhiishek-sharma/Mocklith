---
title: gRPC and Protocol Buffers
group: tools
summary: Define typed service calls, stream data and change messages without breakage.
aliases: gRPC, Protocol Buffers, protobuf, proto3
---

# Basic

## A service contract in a proto file
gRPC lets one program call a function in another over the network. You write the contract first, in a `.proto` file. It lists messages, which are typed data, and services, which are groups of methods. The messages use Protocol Buffers, a compact binary format. Each field has a type, a name and a number. On the wire only the number is sent, not the name, which keeps messages small. Compared with JSON over HTTP, you get strict types, less data and code for many languages. The cost is that you cannot read the messages by eye, and a browser cannot call a gRPC service directly. gRPC is most common between services inside one system.

```protobuf
syntax = "proto3";

package shop.v1;

service OrderService {
  rpc GetOrder(GetOrderRequest) returns (Order);
}

message GetOrderRequest {
  string id = 1;
}

message Order {
  string id = 1;
  int64 total_cents = 2;
  repeated string items = 3;
}
```

Question: What are the numbers after the field names in a proto file for?
Answer: They identify the fields in the binary message. The name is not sent, so both sides must agree on the number, and it must stay the same as long as the message is in use.

## Generated clients and servers
You do not write the network code. The compiler `protoc`, or a tool built around it such as Buf, reads the `.proto` file and creates code in your language: classes for the messages, a client called a stub, and a base class for the server. You fill in the methods of the server and call the stub as if it were local. It is still a network call, so it can be slow, fail or time out, and your code must expect that. Never edit generated files by hand, because the next run replaces them. Keep the `.proto` files in one shared place. If services copy them, the copies soon differ.

```python
import grpc
from shop.v1 import order_pb2, order_pb2_grpc

with grpc.insecure_channel("localhost:50051") as channel:
    stub = order_pb2_grpc.OrderServiceStub(channel)
    request = order_pb2.GetOrderRequest(id="A17")
    order = stub.GetOrder(request, timeout=2.0)
    print(order.total_cents)
```

Question: A call on a generated stub looks like a local function call. Why must you treat it differently?
Answer: It goes over the network, so it can be slow, fail halfway or never answer. You need a time limit and error handling, which a local call rarely needs.

# Intermediate

## Four kinds of calls
A unary call sends one request and gets one response, like a normal function. With server streaming, one request gets many responses, which suits large results or live updates. With client streaming, many requests get one response, for example when a device uploads measurements. With bidirectional streaming, both sides send whenever they want over one call. gRPC runs on HTTP/2, which carries many calls over one connection at the same time. Use a stream only when you need it. Streams are harder to retry, since part of the data may already have been handled, and a long stream stays on one server. For a list of moderate size, a unary call with pages is simpler.

```protobuf
service Readings {
  rpc Get(GetRequest) returns (Reading);                 // unary
  rpc Watch(WatchRequest) returns (stream Reading);      // server streaming
  rpc Upload(stream Reading) returns (UploadSummary);    // client streaming
  rpc Sync(stream Reading) returns (stream Reading);     // both directions
}
```

Question: Why is a failed stream harder to retry than a failed unary call?
Answer: Part of the messages may already have been received and handled. You must know where to continue and avoid handling data twice, while a unary call can simply be sent again if it is safe to repeat.

## Deadlines and status codes
By default a gRPC client may wait for an answer for a very long time. So set a deadline on every call. It says how long the caller is willing to wait. The server can see it, stop work when nobody waits any more, and pass the time that is left to the services it calls. Some languages pass it on when you hand over the call's context, and in others you must do it yourself. gRPC has its own status codes. `NOT_FOUND` and `INVALID_ARGUMENT` mean that a retry will not help. `UNAVAILABLE` is often safe to retry after a pause. `DEADLINE_EXCEEDED` is unclear, because the server may have finished the work anyway. So retry only calls that can be repeated without harm.

```python
try:
    order = stub.GetOrder(request, timeout=0.5)
except grpc.RpcError as error:
    if error.code() == grpc.StatusCode.NOT_FOUND:
        order = None
    elif error.code() == grpc.StatusCode.DEADLINE_EXCEEDED:
        raise TimeoutError("order service is too slow") from error
    else:
        raise
```

Question: A call that creates an order ends with DEADLINE_EXCEEDED. Why is it risky to simply send it again?
Answer: The error says only that the client stopped waiting. The server may have created the order already, so a second call could create another one. Make the call safe to repeat, for example with a unique request id, before you retry.

# Advanced

## Changing messages without breaking anyone
Services are not all updated at the same moment, so old and new versions talk to each other. Protocol Buffers support this if you follow some rules. You may add a field with a new number. Old readers ignore it. Never change the number of a field, never reuse a number, and be very careful with types. If you remove a field, mark its number and its name as `reserved`. If someone later reuses the number for another meaning, old data is read as the wrong thing without any error.

Defaults are the second trap. In proto3, a plain number field that was never set and one that was set to zero look the same to the reader. Mark the field `optional` when the difference matters. Start each enum with an `UNSPECIFIED` value at zero, and expect values that your code does not know, because a newer sender may use them. A tool can compare the files with the last release in your build and stop changes that break others.

```protobuf
message Order {
  reserved 4;
  reserved "coupon_code";

  string id = 1;
  int64 total_cents = 2;
  repeated string items = 3;
  optional int32 discount_percent = 5;  // unset differs from 0
  Status status = 6;
}

enum Status {
  STATUS_UNSPECIFIED = 0;
  STATUS_PAID = 1;
  STATUS_SHIPPED = 2;
}
```

Question: Why must you never use the number of a deleted field for a new one?
Answer: Only the number identifies a field in the binary data. Old services and stored messages still use it with the old meaning, so data would be read as the wrong field without an error. Mark the number as reserved.

## Load balancing long lived connections
A gRPC client opens an HTTP/2 connection and keeps it, sending all calls over it. A load balancer that works at the level of connections picks a server only once. All calls from that client then go to one server while others have nothing to do, and new servers get no traffic. There are three common answers. A proxy that understands HTTP/2 can spread single calls. The client can know all server addresses and choose for each call. Or the server can close connections after a maximum age, so clients connect again and spread out, which is simple but coarse.

A few other limits matter in production. Received messages are limited to about 4 MB by default. Do not just raise the limit, but send large data as a stream of parts. Reuse one channel for many calls, since a new channel for each call pays for the connection again. Add health checks, so traffic stops before a server shuts down, and let running calls finish. Browsers need gRPC-Web with a proxy in between, or a JSON API for the outside.

Question: You add three more servers behind a simple TCP load balancer, but the old server stays overloaded. Why?
Answer: The clients keep their existing HTTP/2 connections, and all their calls go over those to the old server. The balancer chooses only when a connection opens. Balance per call with a proxy or in the client, or limit the age of connections.
