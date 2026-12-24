---
title: The basics
level: basic
---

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

### Key points

- They identify the fields in the binary message.

### Questions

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

### Key points

- It goes over the network, so it can be slow, fail halfway or never answer.

### Questions

Question: A call on a generated stub looks like a local function call. Why must you treat it differently?
Answer: It goes over the network, so it can be slow, fail halfway or never answer. You need a time limit and error handling, which a local call rarely needs.
