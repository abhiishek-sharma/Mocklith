---
title: Going further
level: intermediate
---

## Cold starts
When no free copy of your function is ready, the provider must create one: get the code, start the language runtime and run your setup code. This delay is called a cold start. Later calls use the warm copy and skip it. You notice cold starts after a quiet period and also during a sudden peak, when many new copies start together. Make them shorter with a smaller package, fewer libraries and less setup work. Do shared setup, such as creating a client, outside the handler, so that it runs once per copy and not in each call. If a delay is not acceptable, you can pay to keep some copies ready. Measure first, because for background jobs a cold start seldom matters.

```python
class Client:
    created = 0

    def __init__(self):
        Client.created += 1


client = Client()  # runs once, when the copy starts


def handler(event, context):
    return Client.created


print([handler({}, None) for _ in range(3)])
```

Output:
```text
[1, 1, 1]
```

### Key points

- Code outside the handler runs once when a copy starts, and warm calls use the same client again.

### Questions

Question: Why should you create a database client outside the handler function?
Answer: Code outside the handler runs once when a copy starts, and warm calls use the same client again. Inside the handler, every call would pay for a new connection and could use up the database's connections.

## The same event can arrive twice
Most event sources promise to deliver at least once. If your function fails or ends too late, the event is sent again, and sometimes it is sent twice without any error. So a function that charges a card or sends an email must be able to receive the same event again without harm. This is called idempotency. Save the event's id in a table with a rule that it can exist only once, and stop if it is already there. Do the save in one atomic step: "check, then write" as two steps lets two copies pass at the same moment. After several failures, send the event to a dead letter queue, so that it is not lost and does not repeat forever.

```python
processed = set()  # in production: a table with a unique key


def handler(event):
    if event["id"] in processed:
        return "skipped"
    processed.add(event["id"])
    return "charged"


print(handler({"id": "e1"}))
print(handler({"id": "e1"}))
```

Output:
```text
charged
skipped
```

### Key points

- Handling the same event twice has the same result as handling it once.

### Questions

Question: What does idempotent mean, and why does a function that reads from a queue need it?
Answer: Handling the same event twice has the same result as handling it once. Queues can deliver an event again after a failure or timeout, so without it a customer could be charged twice.
