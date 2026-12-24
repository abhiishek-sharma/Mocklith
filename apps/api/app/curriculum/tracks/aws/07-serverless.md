---
title: Functions, APIs, queues and events
level: intermediate
---

## Lambda: how functions run
A user uploads a picture twice an hour, and you need a small version of it. A server that waits all day for this is wasted. With **Lambda** you upload a function. AWS runs it when something happens, as many copies as needed, and charges for the time in which your code runs.

### The handler

```python
import json


def handler(event, context):
    query = event.get("queryStringParameters") or {}
    name = query.get("name", "world")
    return {
        "statusCode": 200,
        "headers": {"content-type": "application/json"},
        "body": json.dumps({"hello": name}),
    }


print(handler({"queryStringParameters": {"name": "Dana"}}, None)["body"])
```

Output:
```text
{"hello": "Dana"}
```

The **handler** gets two values. `event` is a dictionary whose shape depends on the caller: a web request, an S3 notice or a list of queue messages look different. `context` has the request ID and the remaining time. The last line of the example is only a test on your own machine, and it shows that a handler is an ordinary function. Keep the business logic in other functions, so that you can test it without any event.

### The execution environment

Lambda runs your code in a small isolated environment. Its life has phases:

1. **Init**: AWS prepares the environment, loads your code and runs everything outside the handler.
2. **Invoke**: the handler runs, for **one event at a time**.
3. The environment is frozen and waits. The next event may use it again.
4. After some idle time it is removed.

The first request to a new environment waits for the init phase. This is a **cold start**, from about a hundred milliseconds to several seconds. Requests to a waiting environment are **warm**.

So create clients and connections **outside** the handler. They are made once per environment and used many times.

```python
import os

import boto3

table = boto3.resource("dynamodb").Table(os.environ["TABLE"])


def handler(event, context):
    table.put_item(Item={"id": event["id"], "state": "new"})
```

The reuse also has a danger. A global list that you append to keeps its content for the next user's request. Never store data of a request in a global variable.

### Making cold starts short

- Fewer and smaller libraries. Load rarely used ones only when needed.
- More memory, because it also brings more CPU.
- **SnapStart** (Java, Python, .NET): AWS stores the state after init and starts from it.
- **Provisioned concurrency**: a number of environments that are always ready, for a constant charge.

For most APIs, cold starts affect a small share of the requests. Measure before you pay.

### Limits

| Setting | Value |
|---|---|
| Longest run of one invocation | 15 minutes |
| Memory | 128 MB to 10,240 MB, CPU grows with it |
| Temporary disk `/tmp` | 512 MB, up to 10 GB |
| Request and answer (synchronous) | 6 MB each |
| Package | 50 MB zipped, 250 MB unpacked, or a container image up to 10 GB |

At 1,769 MB a function has one full virtual CPU. For work that computes, doubling the memory often halves the time, so the cost stays the same and users wait less.

### Permissions

The **execution role** says what the function may do. For writing logs it needs the basic execution policy. The other direction is the function's own **resource policy**. It says who may call the function, for example one bucket or one API. If S3 or API Gateway "does nothing", this permission is often missing.

### Versions and aliases

`$LATEST` is the code that you edit. A published **version** never changes. An **alias** such as `live` points to a version and can send a part of the traffic to a second one. Let triggers call the alias. Then a deployment is a move of the alias, and going back is another move.

### Layers and local work

A **layer** is a package of shared files, such as a library, that several functions use. Container images are often simpler for large dependencies. The AWS SAM tool runs functions on your machine and deploys them.

### Exercise

A function has these numbers: 512 MB, a run of 8 seconds that is mostly computing, called 10,000 times a day. Somebody proposes 1,024 MB. Compute the GB-seconds per day before and after, if the time halves, and say what you would choose.

### Solution

Before: 0.5 GB * 8 s * 10,000 = 40,000 GB-seconds. After: 1 GB * 4 s * 10,000 = 40,000 GB-seconds. The amount is the same and each run is finished in half the time, so take 1,024 MB. Then test 2,048 MB as well. At some point the time no longer halves, for example when the code uses only one core, and more memory only costs more.

### Key points

- An environment handles one event at a time and is reused for later ones.
- Code outside the handler runs once per environment, so create clients there.
- More memory also means more CPU.
- The execution role is what the function may do, and the resource policy is who may call it.

### Questions

Question: What is a cold start, and how do you reduce it?
Answer: It is the extra delay when Lambda must create a new environment, load the code and run the initialization. Reduce it with smaller packages, less work at start, more memory, SnapStart where supported, or provisioned concurrency for strict latency goals.

Question: Why create a database client outside the handler?
Answer: Code outside the handler runs once per execution environment. The client and its open connections are reused by all later events in that environment. Inside the handler, each event would pay for a new connection.

Question: What is the maximum run time of a Lambda function, and what do you do with longer work?
Answer: 15 minutes per invocation. Split longer work into steps with Step Functions or messages in a queue, or run it as a container task on ECS or AWS Batch.

Question: A global list in your function sometimes contains data of another user. Why?
Answer: Global variables live as long as the environment, and the environment is reused for later requests. Data of a single request must stay in local variables inside the handler.

## Lambda in production: concurrency, errors and networks
A function that works in a test can still bring down a database or lose data silently. The reasons lie in how Lambda scales and how it repeats failed work.

### Three ways to be called

| Way | Examples | Who repeats after an error? |
|---|---|---|
| Synchronous | API Gateway, ALB, CLI | the caller |
| Asynchronous | S3, SNS, EventBridge | Lambda, two more times by default |
| Polling (event source mapping) | SQS, Kinesis, DynamoDB Streams | Lambda reads again until it works or the data expires |

For **asynchronous** calls, Lambda puts the event into an internal queue and answers at once. After the last failed try, the event is **lost**, unless you set a **failure destination** or a dead-letter queue. Always set one.

For **streams**, order matters. One bad record blocks its shard: Lambda repeats the same batch until the record expires. Set a maximum number of tries, turn on "split batch on error", and add a failure destination.

### Concurrency

**Concurrency** is the number of events in progress at the same moment. It is the rate times the duration.

```python
def concurrency(per_second, seconds):
    return per_second * seconds


print(concurrency(200, 0.25), concurrency(200, 3))
```

Output:
```text
50.0 600
```

The same traffic needs 12 times as many environments when a slow database raises the duration from 0.25 to 3 seconds. An account has a quota per Region, 1,000 by default, and all functions share it. Above it, calls are **throttled** with the status 429.

- **Reserved concurrency** takes a part of the quota for one function. It is a guarantee and at the same time a **maximum**. Set it to 0 to stop a function in an emergency.
- **Provisioned concurrency** keeps environments warm. It is about speed, not about limits.

A function without a limit that writes to a relational database is dangerous. Limit it, or put a queue between.

### Working on queue messages

With SQS as the source, Lambda reads messages in batches and deletes them after success. If one of ten messages fails and you raise an error, all ten come back. Report only the failed ones:

```python
import json


def handle_order(order):
    if order["quantity"] < 1:
        raise ValueError("bad quantity")


def handler(event, context):
    failures = []
    for record in event["Records"]:
        try:
            handle_order(json.loads(record["body"]))
        except Exception:
            failures.append({"itemIdentifier": record["messageId"]})
    return {"batchItemFailures": failures}


bodies = [{"quantity": 2}, {"quantity": 0}]
records = [
    {"messageId": f"m{number}", "body": json.dumps(body)}
    for number, body in enumerate(bodies)
]
print(handler({"Records": records}, None))
```

Output:
```text
{'batchItemFailures': [{'itemIdentifier': 'm1'}]}
```

This works only if you turn on `ReportBatchItemFailures` for the event source. In real code, also log the error.

### Idempotency

Events can arrive twice, in all three ways of calling. An **idempotent** function gives the same result if it runs twice. The usual method is to store the ID of the event with a condition before the work:

1. Write the ID to DynamoDB with `attribute_not_exists(id)`.
2. If the write fails, somebody has already handled this event, so return.
3. Do the work, and store the result.

Think about a crash between 1 and 3. Then the ID exists, but the work is not done. Store the state "in progress" with a short expiry, so that a later try can take over. The Powertools library for Lambda has this ready.

### Lambda in a VPC

By default a function runs in a network of AWS and can reach the internet, but not your private database. If you connect it to your VPC, it gets an interface in your subnets, and then:

- It reaches private resources, if the security groups allow it.
- It has **no internet access by itself**, even in a public subnet, because it never gets a public address. It needs private subnets with a NAT gateway, or VPC endpoints for AWS services.

"My function times out since I connected it to the VPC" is almost always this.

### Settings and secrets

**Environment variables** hold settings such as table names. For passwords, read Secrets Manager at init and keep the value for some minutes. Do not put secrets into environment variables, where everybody who may view the function can read them.

### Finding errors

| Sign | Meaning |
|---|---|
| `Task timed out after 3.00 seconds` | the limit is too low, or a connection hangs |
| `Runtime exited` with `signal: killed` | out of memory |
| `Throttles` above zero | concurrency limit reached |
| `IteratorAge` rising | the consumer of a stream is too slow |
| `AsyncEventAge` rising | asynchronous events are waiting |

Set the timeout of outside calls shorter than the timeout of the function. Otherwise the function dies without a useful message.

### Exercise

A function handles S3 uploads. For some days, some files were never processed, and nobody noticed. The function had errors in the log. Explain how the events were lost, and name three improvements.

### Solution

S3 calls the function asynchronously. After an error, Lambda tried two more times and then dropped the event, because no failure destination was set.

1. Set an on-failure destination, for example an SQS queue, so that failed events are kept with their error and can be sent again.
2. Set an alarm on that queue being not empty and on the function's `Errors`.
3. Put an SQS queue between S3 and the function. Then messages wait up to 14 days, tries are under your control, and a dead-letter queue collects the bad ones.

For the lost files, compare the bucket listing with the results and process the missing ones.

### Key points

- Asynchronous events are lost after the last try without a failure destination.
- Concurrency is rate times duration, and slow systems behind it make it explode.
- Reserved concurrency is a guarantee and a limit.
- Handlers must be idempotent, since every event may come twice.
- A function in a VPC needs NAT or endpoints to reach anything outside.

### Questions

Question: What is the difference between reserved and provisioned concurrency?
Answer: Reserved concurrency sets aside a part of the account quota for a function and is also its maximum. Provisioned concurrency keeps a number of environments initialized to avoid cold starts and has a constant charge. The first controls scaling, and the second controls latency.

Question: One message in a batch of ten from SQS fails. What happens to the others?
Answer: By default the whole batch becomes visible again, so the nine good messages are processed twice. Turn on ReportBatchItemFailures and return the IDs of the failed messages, and only those come back. The handler should be idempotent in any case.

Question: After you connected a function to a VPC, calls to an outside API time out. Why?
Answer: Interfaces of Lambda in a VPC have no public IP address, so an internet gateway does not help. Put the function in private subnets whose route goes through a NAT gateway. For AWS services, VPC endpoints are an alternative.

Question: How do you make a payment function safe against duplicate events?
Answer: Use a unique ID of the business event, not of the delivery. Record it with a conditional write before the charge, pass the same ID as the idempotency key to the payment provider, and store the result. A second delivery finds the record and returns the stored result.

## API Gateway, HTTP APIs and sign-in for users
A function is not yet an API. Something must accept HTTPS, check who is calling, limit abuse and choose the right function. **API Gateway** does this.

### Three types

| Type | Good for | Notable |
|---|---|---|
| HTTP API | most new APIs in front of Lambda or services | simpler, faster, lower cost, JWT check built in |
| REST API | special needs | API keys, usage plans, caching, request validation, WAF, private APIs |
| WebSocket API | chats, live updates | the server can send to connected clients |

You could also use an **ALB** in front of Lambda, which is good when containers and functions share a domain, or a **function URL**, a plain HTTPS address for one function without extra features.

### Routes and integrations

A **route** is a method and a path, such as `GET /orders/{id}`. An **integration** is what stands behind it: a Lambda function, an HTTP address, a private load balancer, or an AWS service directly. A **stage** is a deployed copy such as `test` or `live`.

```yaml
openapi: "3.0.1"
info: { title: orders, version: "1" }
paths:
  /orders/{id}:
    get:
      x-amazon-apigateway-integration:
        type: aws_proxy
        httpMethod: POST
        payloadFormatVersion: "2.0"
        uri: arn:aws:lambda:eu-west-1:111122223333:function:orders-get
```

`aws_proxy` means that the whole request is passed to the function and its answer is passed back. `httpMethod: POST` is not a mistake. API Gateway calls the Lambda API with POST, whatever method the client used.

The function must answer with `statusCode`, `headers` and a `body` that is a **string**. If the body is an object, or the function raises an error, the client gets a 502 or 500 with "Internal Server Error".

### Limits that shape the design

The gateway waits **29 to 30 seconds** for an integration by default, and a request can have at most 10 MB. So a report that takes two minutes cannot be one request. Use this pattern:

1. `POST /reports` stores a job, sends a message to a queue and answers `202` with a job ID.
2. A worker does the work and writes the result to S3.
3. The client asks `GET /reports/{id}` and gets the state, and at the end a presigned URL.

Large uploads go directly to S3 with a presigned URL as well.

### Who is calling?

| Way | For | How |
|---|---|---|
| JWT authorizer | users of web and mobile apps | checks signature, issuer, audience and expiry |
| Lambda authorizer | your own rules | a function returns allow or deny, the answer can be cached |
| IAM | calls from AWS services | the request is signed |
| Mutual TLS | machines of partners | the client shows a certificate |

An **API key** in a REST API identifies a customer for a usage plan. It is not a security method.

**Amazon Cognito** can be the place where users sign up and sign in. A **user pool** is a directory of users with password rules, MFA and sign-in through other providers. After the sign-in it returns tokens (JWTs). The app sends the **access token** in the header `Authorization`, and the authorizer checks it. An **identity pool** is something else: it exchanges a token for temporary AWS credentials, for example to upload to a folder in S3.

A valid token only says who the user is. Your code must still check whether **this** user may see **this** order. Forgetting this check is one of the most common holes in APIs.

### CORS

When a page from `shop.example.com` calls `api.example.com`, the browser first asks with an `OPTIONS` request whether this is allowed. This is CORS. Set the allowed origins, methods and headers in the HTTP API. If the browser reports a CORS error, look at the real answer first. A 502 without CORS headers also shows as a CORS error.

### Limits against abuse

API Gateway throttles with a steady rate and a burst. You can set both per route. Clients above it get the status 429. For limits per IP address, use a rate-based rule in WAF. WAF attaches to REST APIs directly. For an HTTP API, put CloudFront with WAF in front.

### Finding errors

| Code | Meaning |
|---|---|
| 401 / 403 | the authorizer or a policy refused, or the path does not exist (REST) |
| 429 | throttled |
| 502 | bad answer from the function |
| 503 / 504 | the integration did not answer in time |

Turn on access logs for the stage, with the request ID, status, latency and integration error. The function's log then has the details under the same ID.

### Exercise

Design the endpoints for "export all my data", which takes up to five minutes and produces files up to 2 GB. Only the user may download the result.

### Solution

- `POST /exports`: the authorizer checks the token. The function creates an item in DynamoDB with a random export ID, the user ID from the token and the state `queued`, sends a message to SQS, and answers 202 with the ID.
- A worker reads the queue. Lambda can do it, since five minutes are below 15. It streams the data to `exports/<user>/<export>.zip` in S3 with a multipart upload and sets the state to `ready`.
- `GET /exports/{id}`: the function loads the item, compares its user ID with the one in the token, and returns 404 if they differ. If it is ready, it returns a presigned URL that is valid for five minutes.
- A lifecycle rule deletes the files after seven days.

### Key points

- HTTP APIs are the default, and REST APIs offer more features.
- Long work gets a 202, a queue and a status endpoint.
- An authorizer checks who the caller is, and your code checks what they may see.
- The body of a Lambda proxy answer must be a string.

### Questions

Question: What is the difference between an HTTP API and a REST API in API Gateway?
Answer: HTTP APIs are simpler, faster and cheaper, with built-in JWT checks and CORS. REST APIs add usage plans with API keys, caching, request validation and transformation, direct WAF protection and private endpoints. Choose HTTP unless you need one of these.

Question: A request must do three minutes of work. How do you build this behind API Gateway?
Answer: Not in one request, because the gateway gives up after about 30 seconds. Accept the job, put it on a queue and return 202 with an ID. A worker processes it, and the client polls a status endpoint or gets a notice through a WebSocket.

Question: Your API returns "Internal server error" but the Lambda log shows that the function finished. What is wrong?
Answer: The function probably returned an answer in the wrong form, such as a body that is an object and not a string, or a missing status code. API Gateway cannot translate it and sends a 502 or 500. The integration error in the access log confirms it.

Question: What is the difference between a Cognito user pool and an identity pool?
Answer: A user pool stores users, handles sign-in and issues tokens for your application. An identity pool takes a token and gives temporary AWS credentials for a role, so that the client can call AWS services directly. Many apps need only the user pool.

## SQS queues: decoupling and safe processing
The shop takes an order and then sends an email, tells the warehouse and updates statistics. If it does all of this while the customer waits, the slowest system decides the speed, and a broken mail server stops the sale. A **queue** separates them. The shop writes a message and is done. Workers handle messages at their own speed.

### The life of a message

1. A **producer** sends a message.
2. A **consumer** asks for messages. SQS returns up to 10 and **hides** them for the **visibility timeout**, 30 seconds by default.
3. The consumer does the work and **deletes** each message with its receipt handle.
4. If it does not delete the message in time, the message becomes visible again, and another consumer gets it.

So a crash of a worker loses nothing. And a slow worker causes work to be done twice.

```python
import json

import boto3

sqs = boto3.client("sqs")
QUEUE = "https://sqs.eu-west-1.amazonaws.com/111122223333/orders"


def work_once(handle):
    answer = sqs.receive_message(
        QueueUrl=QUEUE,
        MaxNumberOfMessages=10,
        WaitTimeSeconds=20,
        MessageSystemAttributeNames=["ApproximateReceiveCount"],
    )
    for message in answer.get("Messages", []):
        handle(json.loads(message["Body"]))
        sqs.delete_message(
            QueueUrl=QUEUE, ReceiptHandle=message["ReceiptHandle"]
        )
```

`WaitTimeSeconds=20` is **long polling**. The call waits up to 20 seconds for a message. Without it, a worker asks an empty queue many times per second and pays for each question.

### Choosing the visibility timeout

It must be longer than the longest processing time. For work with changing length, a worker can extend it while it runs, with `change_message_visibility`. With Lambda as the consumer, AWS advises six times the timeout of the function.

### Standard and FIFO

| Property | Standard | FIFO |
|---|---|---|
| Order | mostly, not guaranteed | strict within a message group |
| Delivery | at least once | duplicates removed within 5 minutes |
| Throughput | nearly without limit | limited, a high-throughput mode exists |
| Name | any | ends with `.fifo` |

In a **FIFO** queue, each message has a **message group ID**. Messages of one group are handled one after the other, and different groups in parallel. Use the ID of the thing whose order matters, such as the account number. With one group for everything, only one worker can work at a time.

"Exactly once" in a FIFO queue concerns the queue. If your worker finishes the work and crashes before the delete, the message comes again. So make the consumer idempotent in both cases.

### Dead-letter queues

A message that can never be processed, a **poison message**, comes back forever. A **dead-letter queue** (DLQ) takes it after a number of tries:

```json
{
  "deadLetterTargetArn": "arn:aws:sqs:eu-west-1:111122223333:orders-dlq",
  "maxReceiveCount": 5
}
```

A DLQ needs an alarm and a person who looks. When the bug is fixed, a **redrive** sends the messages back. Give the DLQ the longest retention time, 14 days, because the age of a message counts from the first send in a standard queue.

### Other facts

- Messages live 4 days by default and at most 14.
- A message can have up to 1 MiB. Until 2025 the limit was 256 KB, and other services in the chain may still have that limit. Put large content into S3 and send its key.
- A **delay** hides new messages for up to 15 minutes.
- Sending and deleting in batches of 10 reduces the number of requests.

### What to watch

`ApproximateAgeOfOldestMessage` is the best metric. It says how far behind you are in time. The number of visible messages alone does not tell, since 10,000 messages can be one second of work or a day. Scale the workers by the queue length per worker.

A queue also has a limit as a tool. It hides a problem for a while. If the consumers are slower than the producers all day, the queue only grows.

### Exercise

Workers need between 20 and 90 seconds for a message. The visibility timeout is 60 seconds. Customers get some emails twice, and a few messages return forever. What is wrong, and what do you change?

### Solution

Messages that need more than 60 seconds become visible again while the first worker still works, so a second one sends the same email. The messages that return forever fail each time, and nothing takes them out.

1. Set the timeout above the longest time, for example 180 seconds, or extend it while working.
2. Store the ID of each order whose email was sent, with a conditional write, and skip known ones. This covers the remaining duplicates.
3. Add a dead-letter queue with `maxReceiveCount` 5 and an alarm.

### Key points

- A received message is hidden, not removed. Only the delete finishes it.
- The visibility timeout must be longer than the work.
- Use long polling, and a dead-letter queue with an alarm.
- FIFO keeps order per message group, with less throughput.
- Consumers must be idempotent.

### Questions

Question: What is the visibility timeout, and what happens if it is too short?
Answer: It is the time for which a received message stays hidden from other consumers. If the work takes longer, the message appears again and a second consumer processes it too. Set it above the longest processing time or extend it during the work.

Question: When do you choose a FIFO queue?
Answer: When the order of messages for one entity matters or duplicates within minutes must be removed, such as changes to one account. Use the entity's ID as the message group, so that different entities are still processed in parallel. For everything else, a standard queue is simpler and scales further.

Question: What is a dead-letter queue good for?
Answer: It receives messages that failed a set number of times, so that they do not block workers and are not lost. You put an alarm on it, inspect the messages, fix the bug and send them back with a redrive.

Question: How do you know whether you have enough consumers?
Answer: Watch the age of the oldest message. If it stays within the delay you accept, the number is enough. If it grows, consumers are too slow or failing, and you add workers or fix the processing time.

## SNS and EventBridge: telling many systems
One order, many listeners: mail, warehouse, statistics, fraud check. If the shop writes to four queues, it must know all four, and adding a fifth means changing the shop. With **publish and subscribe**, the shop announces "order placed" once, and whoever is interested listens.

### SNS

**SNS** (Simple Notification Service) has **topics**. A producer publishes to a topic, and all **subscriptions** get a copy at once: SQS queues, Lambda functions, HTTPS addresses, email, SMS and mobile push.

The most important pattern is the **fanout**: one topic, and one SQS queue per consumer.

```text
shop --> topic orders --+--> queue mail       --> mail worker
                        +--> queue warehouse  --> warehouse worker
                        +--> queue statistics --> statistics worker
```

Why the queues in between? SNS stores nothing. If a consumer is down, SNS tries for a while and gives up. The queue keeps the messages until the consumer is back.

A **filter policy** on a subscription lets only some messages through, so that the consumer does not have to throw them away:

```json
{ "country": ["DE", "AT"], "total": [{ "numeric": [">=", 100] }] }
```

The queue needs a policy that allows the topic to write to it, limited with `aws:SourceArn`. If messages do not arrive, look there first.

SNS also has FIFO topics, which work together with FIFO queues.

### EventBridge

**EventBridge** is a router for events. Events arrive on a **bus**, and **rules** match their content and send them to **targets**. AWS services put their own events on the default bus, for example "an EC2 instance has stopped". You create your own bus for your business events.

```json
{
  "source": "shop.orders",
  "detail-type": "OrderPlaced",
  "detail": { "orderId": "8841", "country": "DE", "total": 149.5 }
}
```

A rule has a pattern that looks like the event:

```json
{
  "source": ["shop.orders"],
  "detail-type": ["OrderPlaced"],
  "detail": { "country": ["DE"], "total": [{ "numeric": [">", 100] }] }
}
```

All named fields must match, and each list holds the allowed values. Fields that you do not name do not matter. A rule can change the event before it passes it on.

### SNS or EventBridge?

| Need | SNS | EventBridge |
|---|---|---|
| Many targets, lowest delay, highest rate | yes | less |
| Rich rules on the content | simple filters | yes |
| Events of AWS services | some | most |
| Send to people (mail, SMS) | yes | no |
| Archive and replay | only FIFO topics | yes |
| Many kinds of targets, other accounts | few kinds | yes |

A rule of thumb: EventBridge between teams and services, SNS for simple and fast fanout.

### More parts of EventBridge

- **Scheduler** runs a target at a time, once or repeatedly, with time zones. It replaces cron servers and handles millions of single reminders.
- **Pipes** connect one source, such as an SQS queue or a DynamoDB stream, to one target, with an optional filter and a step that adds data.
- **Archive and replay** stores events and sends them again, for example after you fixed a bug in a consumer. Consumers must cope with old events.

EventBridge delivers at least once and without a promise of order. If a target fails, it tries again for up to 24 hours. Then the event is dropped, unless the target has a dead-letter queue. So give each important target one.

### Designing events

- Name an event after something that **happened**: `OrderPlaced`, not `SendEmail`. The second is an order to one receiver.
- Add an ID, a time and a version of the format.
- Put in enough data that receivers need not ask you back, but no secrets and no more personal data than needed.
- Only **add** fields. If you must change the meaning, publish a new type and send both for a time.

### The dual write problem

The shop saves the order in its database and then publishes the event. If it crashes between the two, the order exists and nobody hears of it. The other order is no better: an event for an order that was never saved.

The solution is the **outbox**. Write the order **and** the event into the same database in one transaction. A separate process reads the outbox and publishes. With DynamoDB, the stream of the table does this job: each change of the table becomes an event.

### Exercise

A shop publishes `OrderPlaced` to EventBridge. The statistics team was down for three days because of a bug, and their Lambda function failed for all events. How could they get the missing data, and how do you build it so that it does not matter next time?

### Solution

Events that failed for more than 24 hours were dropped. If the bus had an **archive**, replay those three days to the rule of the statistics function only. Its handler must be idempotent, because some events were processed before.

For the future, put an SQS queue between the rule and the function. The queue keeps messages for up to 14 days and has a dead-letter queue. A consumer that is down then only means a longer queue. Add an alarm on the age of the oldest message, so that three days without anybody noticing cannot happen.

### Key points

- Publish and subscribe lets you add listeners without changing the producer.
- Put a queue between a topic or rule and each consumer that must not lose anything.
- EventBridge routes by content and can archive and replay. SNS is fast and simple.
- An outbox or a table stream avoids lost events between database and bus.

### Questions

Question: What is the fanout pattern, and why use SQS queues behind an SNS topic?
Answer: A producer publishes once to a topic, and each consumer has its own queue subscribed to it. The queues keep messages while a consumer is slow or down, allow retries and dead-letter handling per consumer, and isolate the consumers from each other. SNS alone would drop messages after its retries.

Question: How do you choose between SNS and EventBridge?
Answer: SNS for simple, very fast fanout to many subscribers and for messages to people. EventBridge for routing by content, events from AWS services, several accounts, schedules, and archive with replay. Both deliver at least once in their standard form.

Question: What is the dual write problem?
Answer: Saving to a database and publishing a message are two separate steps, so a crash between them leaves the systems inconsistent. The outbox pattern writes the event in the same transaction as the data, and another process publishes it. DynamoDB Streams gives the same effect.

Question: How can you change the format of an event without breaking consumers?
Answer: Only add optional fields, and let consumers ignore what they do not know. For a breaking change, publish a new event type or version next to the old one until all consumers have moved, and only then stop the old one.

## Step Functions: coordinating steps
Taking an order has five steps: check stock, charge the card, reserve, send mail, and if something fails, pay the money back. If functions call each other, the logic is spread over all of them, and nobody can say where order 8841 is stuck. **Step Functions** puts the flow into one definition and runs it.

### States

A **state machine** is a JSON document in the Amazon States Language.

| State | Does |
|---|---|
| Task | calls a function or an AWS service |
| Choice | goes different ways by a condition |
| Parallel | runs several branches at once |
| Map | runs the same steps for each item of a list |
| Wait | waits for a time |
| Pass, Succeed, Fail | changes data, or ends |

```json
{
  "StartAt": "ChargeCard",
  "States": {
    "ChargeCard": {
      "Type": "Task",
      "Resource": "arn:aws:states:::lambda:invoke",
      "Parameters": {
        "FunctionName": "charge-card",
        "Payload.$": "$"
      },
      "TimeoutSeconds": 20,
      "Retry": [
        {
          "ErrorEquals": ["Lambda.TooManyRequestsException", "States.Timeout"],
          "IntervalSeconds": 2,
          "MaxAttempts": 3,
          "BackoffRate": 2,
          "JitterStrategy": "FULL"
        }
      ],
      "Catch": [
        { "ErrorEquals": ["States.ALL"], "Next": "ReleaseStock" }
      ],
      "Next": "SendMail"
    },
    "ReleaseStock": {
      "Type": "Task",
      "Resource": "arn:aws:states:::sqs:sendMessage",
      "Parameters": {
        "QueueUrl": "https://sqs.eu-west-1.amazonaws.com/111122223333/release",
        "MessageBody.$": "$"
      },
      "Next": "Failed"
    },
    "SendMail": { "Type": "Pass", "End": true },
    "Failed": { "Type": "Fail", "Error": "OrderFailed" }
  }
}
```

`Retry` and `Catch` are the heart of it. Error handling that takes many lines in code is written once, next to the step. `ReleaseStock` calls SQS without any Lambda function. Step Functions can call most AWS APIs directly, which saves code that only passes data on.

A name that ends in `.$` takes its value from the input by a path. Newer state machines can use the JSONata language, which makes changing data easier.

### Standard and Express

| Property | Standard | Express |
|---|---|---|
| Longest run | one year | five minutes |
| Runs each step | exactly once, apart from your retries | at least once (asynchronous) |
| History | stored for 90 days, visible in the console | only in logs |
| Charge | per state change | per run and duration |
| For | orders, approvals, long jobs | many short runs, stream processing |

### Waiting for people and other systems

With `.waitForTaskToken`, a step sends a token somewhere, for example into an email with an "approve" button, and then waits for hours or months without costing anything for the time. When the button is pressed, your API calls `SendTaskSuccess` with the token. The ending `.sync` waits until a started job is done, such as a container task or a Glue job.

### The saga

In one database, a transaction undoes everything when a step fails. Across services this does not exist. A **saga** gives each step a **compensation**, a step that undoes it: refund the card, release the stock. When step three fails, the flow runs the compensations of steps two and one. This sketch shows the order:

```python
def run_saga(steps):
    done, log = [], []
    for name, action, undo in steps:
        try:
            action()
            log.append(name)
            done.append((name, undo))
        except Exception:
            log.append(f"{name} failed")
            for finished, compensate in reversed(done):
                compensate()
                log.append(f"undo {finished}")
            break
    return log


def ok():
    return None


def broken():
    raise RuntimeError("no courier")


print(run_saga([("stock", ok, ok), ("card", ok, ok), ("courier", broken, ok)]))
```

Output:
```text
['stock', 'card', 'courier failed', 'undo card', 'undo stock']
```

Compensations can fail too, so they need many retries and must be idempotent. Some things cannot be undone, such as a sent email. Put these at the end.

### Large lists

A **Map** state handles a list in parallel. In **distributed** mode it reads millions of rows or files directly from S3 and starts up to thousands of child runs. Set the maximum concurrency, or you will overload the systems behind it.

### Limits to know

Data between states has at most 256 KB. For more, store it in S3 and pass the key. A Standard run has at most 25,000 events in its history. For endless loops, start a new run from time to time.

### Coordination or events?

With **orchestration** one place knows the whole flow. With **choreography** each service reacts to events, and nobody knows the whole. Use Step Functions for a process with a clear beginning and end inside one team, where you must know its state. Use events between teams.

### Exercise

A refund above 500 must be approved by a manager within two days. Otherwise it is rejected. Describe the states.

### Solution

1. **Choice**: if the amount is at most 500, go to `PayBack`.
2. **Task** `AskManager` with `.waitForTaskToken`: a function sends an email with two links that contain the token. `TimeoutSeconds` is 172800, which is two days.
3. The API behind the links checks that the caller is a manager and calls `SendTaskSuccess` or `SendTaskFailure`.
4. **Catch** on `States.Timeout` and on the rejection leads to `Reject`, which informs the customer.
5. `PayBack` calls the payment provider with the refund ID as the idempotency key and with retries.

A Standard state machine is needed, because Express ends after five minutes. Waiting two days causes no running code.

### Key points

- A state machine keeps the flow, retries and error paths in one visible place.
- Standard runs for up to a year, and Express for five minutes with at least once.
- A task token lets a flow wait for a person at no cost for the time.
- A saga undoes finished steps with compensations.

### Questions

Question: When do you use Step Functions instead of functions that call each other?
Answer: When a process has several steps, retries, waiting times or branches, and you need to see its state. The definition holds the flow, each run has a history, and errors are handled with Retry and Catch. A function that waits for another one also costs money while it does nothing.

Question: What is the saga pattern?
Answer: It replaces a transaction across several services. Each step has a compensating step, and when one fails, the finished steps are undone in reverse order. The steps must be idempotent, and actions that cannot be undone come last.

Question: How can a workflow wait two days for an approval without cost for running code?
Answer: Use a Standard workflow with a task token. The step sends the token to the approver and pauses. An API call with the token continues the run, and a timeout handles the case that nobody answers.

Question: What is the difference between orchestration and choreography?
Answer: In orchestration a central flow tells each service what to do, which is easy to follow and to monitor. In choreography services react to events without a center, which couples them less but makes the whole process harder to see. Many systems orchestrate inside a team and use events between teams.
