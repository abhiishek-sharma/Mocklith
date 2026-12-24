---
title: Going further
level: intermediate
---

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

### Key points

- Part of the messages may already have been received and handled.

### Questions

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

### Key points

- The error says only that the client stopped waiting.

### Questions

Question: A call that creates an order ends with DEADLINE_EXCEEDED. Why is it risky to simply send it again?
Answer: The error says only that the client stopped waiting. The server may have created the order already, so a second call could create another one. Make the call safe to repeat, for example with a unique request id, before you retry.
