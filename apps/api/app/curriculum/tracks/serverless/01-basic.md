---
title: The basics
level: basic
---

## A function runs when an event arrives
With serverless functions you upload code, and the provider starts it when something happens: a web request, a new file, a message in a queue or a time of day. There are servers, but you do not choose, update or scale them. You normally pay for the time your code runs, so a function that nobody calls costs little or nothing. This fits work that comes in bursts or is rare, and small jobs that connect other services. It fits less well when the load is high and steady all day, or when one task runs for a long time. The function receives an event with the details and returns a result.

```python
def handler(event, context):
    name = event.get("name", "guest")
    return {"status": 200, "message": f"Hello, {name}"}


print(handler({"name": "Asha"}, None))
print(handler({}, None))
```

Output:
```text
{'status': 200, 'message': 'Hello, Asha'}
{'status': 200, 'message': 'Hello, guest'}
```

### Key points

- Short work that starts from an event and comes in bursts or rarely fits well, because you pay only for use and need no servers.

### Questions

Question: What kind of work fits a serverless function well, and what kind does not?
Answer: Short work that starts from an event and comes in bursts or rarely fits well, because you pay only for use and need no servers. Long tasks and a steady high load often fit better on normal servers or containers.

## Keep state outside the function
The provider can start many copies of your function and stop any of them at any time. So you cannot rely on memory or local files between calls. Save lasting data in a database, a file store or a cache. A copy may be used again for a later call, and then a global variable still has its old value. That is good for things such as a database connection, and dangerous for user data: a list that you fill in a global variable can show one user's data to the next. There is also a time limit for each call. AWS Lambda, for example, stops a function after at most 15 minutes, so longer work must be split.

```python
seen = []  # lives as long as this copy lives


def handler(event, context):
    seen.append(event["user"])
    return len(seen)


print(handler({"user": "a"}, None))
print(handler({"user": "b"}, None))
```

Output:
```text
1
2
```

### Key points

- Several copies run at once and each has its own variable, and a copy can be stopped at any time.

### Questions

Question: A developer keeps a counter in a global variable of a function. Why is the count wrong in production?
Answer: Several copies run at once and each has its own variable, and a copy can be stopped at any time. The counts are separate and can disappear, so the counter belongs in a shared store.
