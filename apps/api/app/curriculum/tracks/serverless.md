---
title: Serverless functions
group: devops
summary: Run code on events without managing servers, and handle cold starts, retries and limits.
aliases: AWS Lambda, Azure Functions, Google Cloud Functions, Cloud Run functions, FaaS, Cloudflare Workers
---

# Basic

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

Question: A developer keeps a counter in a global variable of a function. Why is the count wrong in production?
Answer: Several copies run at once and each has its own variable, and a copy can be stopped at any time. The counts are separate and can disappear, so the counter belongs in a shared store.

# Intermediate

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

Question: What does idempotent mean, and why does a function that reads from a queue need it?
Answer: Handling the same event twice has the same result as handling it once. Queues can deliver an event again after a failure or timeout, so without it a customer could be charged twice.

# Advanced

## Fast scaling can break what is behind it
Functions scale quickly, but your database does not. If a thousand copies start, each may open a connection, and a relational database refuses new ones long before that. The failure then spreads to every other user of the database. Limit how many copies may run at once, and put a queue in front, so that a peak waits instead of hitting the database. A connection proxy shares a few connections between many copies. Remember that limits also exist per account: one busy function can use the whole allowance, and others in the same account are refused. So reserve a part for important functions. Watch refused calls and the age of the oldest waiting event, not only errors.

```yaml
# AWS SAM
Resources:
  ImportOrders:
    Type: AWS::Serverless::Function
    Properties:
      Handler: app.handler
      Runtime: python3.13
      Timeout: 30
      ReservedConcurrentExecutions: 20
      Events:
        Orders:
          Type: SQS
          Properties:
            Queue: !GetAtt OrdersQueue.Arn
            BatchSize: 10
```

Question: Traffic rises ten times. The functions scale without a problem, but the whole system goes down. What probably happened, and what helps?
Answer: Too many copies opened connections to the database at once and overloaded it. Limit the concurrency, put a queue in front of the work and share connections through a proxy.

## Many functions, one process
A business process often has several steps, such as reserve, pay and ship. If functions call each other directly, the first one waits and you pay for its idle time, and nobody knows what to do when step three fails. Passing events between functions is looser, but the whole process is then written down nowhere. For steps with an order, use a workflow service, which keeps the state, repeats failed steps, and starts the undo steps when one cannot succeed. Also decide on the size. Forty tiny functions are hard to test and deploy, and one giant function gets every permission. Group code that changes together. The code itself moves easily to a container if you keep business logic apart from the handler. The connections to the provider's events are harder to move.

Question: Why is it a problem when one function calls the next and waits for its answer, over several steps?
Answer: You pay for functions that only wait, timeouts add up, and a failure in the middle leaves the work half done with no clear owner. A workflow service or events with stored state handles retries and undo steps.
