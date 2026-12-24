---
title: In depth
level: advanced
---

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

### Key points

- Only the number identifies a field in the binary data.

### Questions

Question: Why must you never use the number of a deleted field for a new one?
Answer: Only the number identifies a field in the binary data. Old services and stored messages still use it with the old meaning, so data would be read as the wrong field without an error. Mark the number as reserved.

## Load balancing long lived connections
A gRPC client opens an HTTP/2 connection and keeps it, sending all calls over it. A load balancer that works at the level of connections picks a server only once. All calls from that client then go to one server while others have nothing to do, and new servers get no traffic. There are three common answers. A proxy that understands HTTP/2 can spread single calls. The client can know all server addresses and choose for each call. Or the server can close connections after a maximum age, so clients connect again and spread out, which is simple but coarse.

A few other limits matter in production. Received messages are limited to about 4 MB by default. Do not just raise the limit, but send large data as a stream of parts. Reuse one channel for many calls, since a new channel for each call pays for the connection again. Add health checks, so traffic stops before a server shuts down, and let running calls finish. Browsers need gRPC-Web with a proxy in between, or a JSON API for the outside.

### Key points

- The clients keep their existing HTTP/2 connections, and all their calls go over those to the old server.

### Questions

Question: You add three more servers behind a simple TCP load balancer, but the old server stays overloaded. Why?
Answer: The clients keep their existing HTTP/2 connections, and all their calls go over those to the old server. The balancer chooses only when a connection opens. Balance per call with a proxy or in the client, or limit the age of connections.
