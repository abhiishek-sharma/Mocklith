---
title: How serverless functions run
level: basic
---

## What serverless means and when it fits
You wrote a program that makes a small version of each uploaded picture. Users upload some pictures per hour, and on Sunday evening thousands. With a server, you rent a machine that waits most of the week and is too small on Sunday. You also update its system, watch its disk and restart it at night.

With a **serverless function**, you hand over only the code. The provider starts it when something happens, as many copies as needed, and removes them afterwards. There are still servers. You do not see, choose or repair them.

### What the word promises

A service is called serverless when three things are true:

- **No machines to manage.** You never sign in to one or patch it.
- **It scales by itself**, from zero to many copies and back to zero.
- **You pay for use**, and an unused function costs nothing or almost nothing.

Functions are the best-known kind, called **functions as a service** (FaaS). Databases, queues, file stores and container platforms can be serverless too. In this course, "function" means a piece of code that a platform runs for each event.

### The platforms

| Platform | Provider |
|---|---|
| AWS Lambda | Amazon |
| Azure Functions | Microsoft |
| Cloud Run functions | Google |
| Workers and other edge functions | providers of content networks |

The ideas are the same everywhere. This course teaches the ideas with small programs that you can run on your own machine, and shows the settings mostly with Lambda, because it is asked about most.

### A first function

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

The platform calls `handler`, which is the entrance to your code. `event` says what happened. `context` has facts about this call, such as its ID and the time that is left. The last two lines are only our test. In the cloud, the platform makes the call.

### Where it fits

- **Reactions**: a file arrives, a message waits, a row changes.
- **Load in bursts**, or with long quiet times.
- **Schedules**: a report at six each morning.
- **Glue**: take something from one service, change it, pass it to another.
- **Small APIs**, and new products whose load nobody knows.

### Where it does not fit

- **A high load all day.** Then copies are always busy, and a rented machine or container does the same work for less.
- **Long work.** Functions have a time limit, 15 minutes on Lambda for example.
- **Work that must keep a lot in memory** between requests, such as a game server.
- **Many lasting connections**, unless a special service holds them for you.
- **Very strict limits on delay**, when even a rare start of half a second is too much.

This small calculation shows the first point. It compares how much of a machine's day is really used:

```python
def busy_share(per_day, seconds):
    return per_day * seconds / 86_400


for name, per_day, seconds in [
    ("nightly report", 1, 60),
    ("small API", 20_000, 0.1),
    ("busy API", 8_000_000, 0.1),
]:
    print(f"{name:15}{busy_share(per_day, seconds):>8.2%}")
```

Output:
```text
nightly report    0.07%
small API         2.31%
busy API        925.93%
```

The report and the small API would leave a machine idle for more than 97 percent of the day, and you would pay for this time. The busy API needs more than nine copies all day long. There, functions still work, but other ways are probably cheaper.

### What you give up

Nothing is free. With functions you get less control over the machine, a delay when a new copy starts, limits on time and size, and many small parts that are harder to observe as a whole. You also tie your code to the events of a provider. The rest of the course is about living well with these points.

### Exercise

Say for each case whether functions are a good first choice, and why: (a) a web shop with sales twice a year and little traffic between; (b) a service that converts films of two hours; (c) a check of invoices that arrive by mail; (d) a chat server with 50,000 open connections.

### Solution

- (a) Yes. Between sales it costs little, and at the sale it grows by itself. The database behind it needs a plan.
- (b) Not directly. One film can take longer than the time limit. Either cut it into pieces and work on these in parallel, or use containers as jobs.
- (c) Yes. Few events, short work, nobody waits.
- (d) Not with plain functions, since each would have to live as long as the connection. Use a service that holds the connections and calls a function for each message, or run containers.

### Key points

- Serverless means no machines to manage, scaling to zero, and pay for use.
- It fits short work that comes in bursts or is rare.
- High constant load, long work and lasting connections fit better elsewhere.
- The handler is an ordinary function that you can call in a test.

### Questions

Question: What does serverless mean, if there are still servers?
Answer: The servers exist, but the provider chooses, updates and scales them. I deliver code and settings, the platform runs as many copies as events need, down to zero, and I pay for the use and not for waiting machines.

Question: What kind of work fits a serverless function well, and what kind does not?
Answer: Short work that starts from an event and comes in bursts or rarely fits well, such as reacting to uploads or a small API. Long tasks, a high steady load, many lasting connections and large state in memory fit better on containers or machines.

Question: Is serverless always cheaper?
Answer: No. It is cheap when there is much idle time, since idle time costs nothing. With a constant high load, the price for each unit of computing is higher than on a busy machine or container. The work that is saved in operation also counts, so I compare the whole cost.

## Events, handlers and triggers
A function never starts by itself. Something calls it, and passes it an **event**, which is a description of what happened. The connection between the source and the function is a **trigger**. Many beginner errors come from a wrong idea of what the event looks like.

### Common triggers

| Trigger | The event contains | Somebody waits for the answer? |
|---|---|---|
| HTTP request | method, path, headers, body | yes |
| Message in a queue | one or several messages | no |
| New file | bucket and name, **not** the content | no |
| Change in a database | old and new values | no |
| Schedule | the planned time | no |
| Direct call by code | whatever the caller sends | sometimes |

For a new file, you get only the place. Your code must then read the file. And in the event of S3, names are encoded for URLs: a file `my photo.png` arrives as `my+photo.png`. If you forget to decode it, the function works for months and fails on the first name with a space.

### One handler for a web request

Look at a real shape. This is a part of what an HTTP gateway sends to Lambda:

```python
import base64
import json


def read_body(event):
    body = event.get("body") or ""
    if event.get("isBase64Encoded"):
        body = base64.b64decode(body).decode("utf-8")
    return json.loads(body) if body else {}


def answer(status, data):
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json"},
        "body": json.dumps(data),
    }


def handler(event, context):
    try:
        data = read_body(event)
    except ValueError:
        return answer(400, {"error": "body is not valid JSON"})
    if "city" not in data:
        return answer(400, {"error": "city is missing"})
    return answer(200, {"city": data["city"].title()})


print(handler({"body": '{"city": "pune"}'}, None)["body"])
print(handler({"body": "{"}, None)["statusCode"])
print(handler({"body": None}, None)["body"])
```

Output:
```text
{"city": "Pune"}
400
{"error": "city is missing"}
```

- The body arrives as **text**, and sometimes as base64, for example for pictures. So it must be read, and it can be `None`.
- The answer has a fixed form too. The `body` must be text, not a dictionary. If you return a dictionary there, the gateway answers 502, although your code ran without an error.
- Wrong input gives 400. If you let the error escape, the user sees 500, and your alarms ring for a mistake of the caller.

### The same function on three platforms

The idea is equal, and the signature differs:

```python
# AWS Lambda: event is a dictionary
def handler(event, context):
    return {"statusCode": 200, "body": "ok"}


# Google, web request: a request object of the Flask library
import functions_framework


@functions_framework.http
def hello(request):
    return "ok", 200


# Azure: a decorator names the trigger
import azure.functions as func

app = func.FunctionApp()


@app.route(route="hello")
def hello_azure(req: func.HttpRequest) -> func.HttpResponse:
    return func.HttpResponse("ok", status_code=200)
```

This shows an important design rule. If your business logic sits inside the handler, it is tied to one platform and one kind of event. Keep the handler **thin**: it reads the event, calls an ordinary function, and forms the answer.

```python
def discount(total, customer_years):
    percent = min(customer_years, 10)
    return total * (100 - percent) // 100


def handler(event, context):
    query = event["queryStringParameters"]
    result = discount(int(query["total"]), int(query["years"]))
    return {"statusCode": 200, "body": str(result)}


print(discount(2000, 3))
request = {"queryStringParameters": {"total": "2000", "years": "12"}}
print(handler(request, None)["body"])
```

Output:
```text
1940
1800
```

`discount` can be tested without any event, and it can move to a container unchanged.

### Who may call the function

There are two directions of permission, and they are often mixed up:

1. **What the function may do**: read this bucket, write to that table. This belongs to the identity of the function, on Lambda its execution role.
2. **Who may start the function**: this bucket, this gateway, this schedule. On Lambda, this is the function's resource policy.

If nothing happens at all and there are no logs, the second is probably missing. If the function runs and gets "access denied", it is the first.

### Filtering before the call

Many triggers can filter: only files under `incoming/`, only `.png`, only messages with a certain type. Use this. A call that starts and ends at once because the event does not matter costs money and fills the logs.

> Be careful with **loops**. A function that reads a file from a bucket and writes its result to the same bucket starts itself again. Within minutes, it runs thousands of times. Use a second bucket, or a filter on the path that the result does not match. Set a limit on copies as well, so that an accident stays small.

### Exercise

A function gets this event for new files: `{"records": [{"bucket": "in", "key": "2026/my+holiday%26sun.png"}]}`. Write a function `targets(event)` that returns a list of pairs of the decoded name and the name for the small picture, with `small/` in front. The first pair is `("2026/my holiday&sun.png", "small/2026/my holiday&sun.png")`.

### Solution

```python
from urllib.parse import unquote_plus


def targets(event):
    names = [unquote_plus(record["key"]) for record in event["records"]]
    return [(name, f"small/{name}") for name in names]


event = {"records": [{"bucket": "in", "key": "2026/my+holiday%26sun.png"}]}
print(targets(event))
```

Output:
```text
[('2026/my holiday&sun.png', 'small/2026/my holiday&sun.png')]
```

`unquote_plus` turns `+` into a space and `%26` into `&`. The loop over `records` matters even if you have only ever seen one record, because the format allows several.

### Key points

- The event of a new file has only its name, and the name may be encoded.
- An HTTP body is text and can be missing or base64.
- Keep the handler thin, and put the logic into ordinary functions.
- What a function may do and who may start it are two separate permissions.

### Questions

Question: Why should the handler contain little code?
Answer: The handler depends on the event format of one provider. If it only reads the event, calls a normal function and forms the answer, the logic can be tested without cloud services and reused elsewhere, for example in a container or behind another trigger.

Question: A file was uploaded, but the function did not run, and there is no log. Where do you look?
Answer: At the trigger and its filter: right bucket, right prefix, right type of event. Then at the permission of the source to start the function. No log means that the function never started, so its code and its own rights are not the reason.

Question: Your function returns a dictionary as the body, the code raises no error, and the client gets 502. Why?
Answer: The gateway expects a fixed form in which the body is a string. A dictionary as the body makes the answer invalid, so the gateway reports a bad gateway. I turn the data into JSON text first and set the content type.

Question: How can a function start itself in an endless loop, and how do you prevent it?
Answer: It writes to the same place that triggers it, for example the result into the source bucket. I write to another bucket or use a filter that excludes the results, set a low limit for concurrent copies, and alert on an unusual number of calls.

## The life of an instance: cold starts, memory and files
A function gives the right answer in each test. In production, a user sees the name of another user. Another time, the first call in the morning takes three seconds. Both have the same reason: how the platform starts and reuses copies of your function.

### From start to end

A copy of your function in its isolated environment is called an **instance**. Its life:

1. The platform finds that no free instance exists, and creates one: get the code, start the language.
2. It runs everything **outside** the handler once: imports, global variables, clients.
3. It runs the handler for the event.
4. The instance waits, usually frozen. If another event comes, it goes to step 3 again.
5. After some quiet minutes, or when it wants, the platform removes it.

Steps 1 and 2 are the **cold start**. A call that finds a waiting instance is **warm**.

```python
class Client:
    created = 0

    def __init__(self):
        Client.created += 1


client = Client()  # runs once, when the instance starts


def handler(event, context):
    return Client.created


print([handler({}, None) for _ in range(3)])
```

Output:
```text
[1, 1, 1]
```

Three calls used one client. If `Client()` were inside the handler, each call would open a new connection and pay for it with time.

### What you may keep in memory

| Good outside the handler | Bad outside the handler |
|---|---|
| database clients, HTTP sessions | anything about the current user |
| settings, compiled patterns | a list that grows with each call |
| a model or table that is the same for all | counters that must be right |
| values that may be some minutes old | the only copy of any data |

This program shows the classic mistake:

```python
rows = []


def handler(event, context):
    rows.append(event["order"])
    return {"user": event["user"], "orders": rows}


print(handler({"user": "ana", "order": "tea"}, None))
print(handler({"user": "ben", "order": "ink"}, None))
```

Output:
```text
{'user': 'ana', 'orders': ['tea']}
{'user': 'ben', 'orders': ['tea', 'ink']}
```

Ben sees Ana's order. In a test with one call, you never notice. The fix is to create `rows` inside the handler.

On the other hand, you can never **rely** on memory. Ten instances have ten separate memories, and each can disappear. A counter in a global variable counts only the calls of one instance.

### Instances and requests

On Lambda in its standard form, one instance handles **one event at a time**. A hundred requests at the same moment need a hundred instances. On Google's and Azure's platforms, one instance can handle many at once. Then two users share the global memory **at the same moment**, so there you must be even more careful with it.

### When cold starts happen

Not only after a quiet time. Each time more events arrive at once than there are free instances, new ones start. This small model counts them:

```python
def cold_starts(arrivals, seconds):
    free_at, cold = [], 0
    for moment in arrivals:
        ready = [end for end in free_at if end <= moment]
        if ready:
            free_at.remove(ready[0])
        else:
            cold += 1
        free_at.append(moment + seconds)
    return cold


print(cold_starts([0, 2, 4, 6, 8], seconds=1))
print(cold_starts([0, 0, 0, 0, 0], seconds=1))
print(cold_starts([0, 0.5, 1, 1.5, 2], seconds=1.2))
```

Output:
```text
1
5
3
```

Five calls one after another need one instance, and five at once need five. In the last line, calls overlap a little, so three instances start.

### Making cold starts shorter

First **measure** how many requests are affected and how long it takes. For a queue worker, nobody cares. For an API, do these in order:

1. **Less to load.** Remove unused libraries. Import a heavy library inside the function that rarely needs it.
2. **Less to do at the start.** No network calls that can wait until later.
3. **More memory.** On most platforms this also gives more processor, and the start is mostly computing.
4. **A snapshot.** Some platforms store the state after the start and continue from there, such as SnapStart on Lambda.
5. **Warm instances** that always wait: provisioned concurrency, minimum instances, always-ready instances. This costs money all the time, so use it only where a person waits.

Calling the function every five minutes "to keep it warm" keeps **one** instance warm. When ten users come at once, nine still wait.

A snapshot or a kept instance has a trap: values made at the start are old or equal in all copies. Create random IDs and read the time inside the handler.

### Files and background work

There is a small temporary folder, usually `/tmp`. It lives as long as the instance, and later calls see old files. Use unique names, and delete large files, or the space runs out after some hundred calls.

When the handler returns, the instance is frozen. A thread that still works stops in the middle and goes on at the next call, or never. So wait for everything that you started, or hand it to a queue.

### Exercise

This function should send at most one warning per hour: `last = 0`, and in the handler `if now - last > 3600: send(); last = now`. In production, people sometimes get five warnings in an hour, and sometimes the variable does not change at all, since `last` is assigned inside the handler. Explain both, and describe a right way.

### Solution

The second problem is Python: an assignment inside a function makes a **local** name, so it needs `global last`. But this would only repair the test. The first problem remains: each instance has its own `last`, and new instances begin with 0. Five instances send five warnings.

The time must be in a shared store, and reading and changing it must be **one step**. For example, write a row with the key `warning-2026-03-01T08` under the condition that it does not exist yet. Exactly one of all instances succeeds, and only this one sends.

### Key points

- Code outside the handler runs once per instance, so create clients there.
- Never keep data of a request in global memory.
- Memory and files can disappear, and each instance has its own.
- Cold starts happen after quiet times and in every rise of the load.

### Questions

Question: What is a cold start, and what does it consist of?
Answer: It is the extra time when no free instance exists: the platform prepares an environment, loads the code, starts the runtime and runs my code outside the handler. The last part is in my hands, through fewer libraries and less work at the start.

Question: Why should you create a database client outside the handler function?
Answer: Code outside the handler runs once when an instance starts, and later calls use the same client and its open connection. Inside the handler, every call would pay for a new connection and could use up the connections of the database.

Question: A developer keeps a counter in a global variable of a function. Why is the count wrong in production?
Answer: Several instances run at once, and each has its own variable. An instance can also be removed at any time, and its count is lost. The counter belongs in a shared store with an atomic increment.

Question: Does calling a function every few minutes solve cold starts?
Answer: Only for one instance. When several requests arrive at once, the others still start cold. If the delay matters, I use the platform's setting for warm instances, sized for the usual number of simultaneous requests, after making the start itself short.
