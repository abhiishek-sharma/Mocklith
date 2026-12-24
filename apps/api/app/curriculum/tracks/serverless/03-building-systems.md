---
title: Building systems from functions
level: intermediate
---

## Concurrency, limits and protecting the database
An advertisement runs on television. Requests rise from 20 to 2,000 per second. The functions scale without a problem. Two minutes later the whole system is down, because the database refused all connections, also those of the other apps. Quick scaling is a strength of functions and a danger for everything behind them.

### Counting what runs at once

**Concurrency** is the number of calls in progress at the same moment. It is the rate multiplied by the duration:

```python
import math


def concurrency(per_second, seconds):
    return math.ceil(per_second * seconds)


print(concurrency(20, 0.1))
print(concurrency(2000, 0.1))
print(concurrency(2000, 3))
```

Output:
```text
2
200
6000
```

The last line is the important one. When the database gets slow, each call takes three seconds in place of 0.1. The same traffic now needs 30 times as many instances, each with a connection, and the database gets slower still. The system makes its own problem worse.

### The limits of the platform

An account has a limit for all functions together. On Lambda, it is 1,000 at the same time per Region by default, and you can ask for more. Above it, calls are **throttled**: status 429 for web requests, and later repeats for asynchronous events.

Since the limit is **shared**, one busy function can stop all others. A nightly import that takes all 1,000 places brings down the login. So set two things:

- A **reserved** part for functions that must always run.
- A **maximum** for functions that could take too much.

On Lambda, reserved concurrency is both: a guarantee and a maximum. Set to 0, it is an emergency switch that stops a function. **Provisioned concurrency** is something else. It keeps instances warm and is about speed.

There is also a limit on how **fast** the number of instances may grow. For a sudden, known peak, raise the warm instances beforehand.

### Connections to a relational database

A database such as PostgreSQL allows some hundred connections, and each costs memory. On platforms with one request per instance, each instance needs only **one** connection. A pool of ten in each would be waste.

```python
def share(limit, reserve, functions):
    left = limit - reserve
    total = sum(functions.values())
    return {name: left * part // total for name, part in functions.items()}


print(share(limit=200, reserve=20, functions={"api": 6, "import": 2, "mail": 1}))
```

Output:
```text
{'api': 120, 'import': 40, 'mail': 20}
```

This program divides 180 connections by weight. The results are good maximum values for the three functions.

If that is not enough, put a **connection proxy** or pooler between. Many clients connect to it, and it uses few real connections. A client gets one for the time of a transaction. Therefore, keep transactions short, and do not call outside services inside one.

Another way is a database that is reached by HTTP requests and not by lasting connections, such as key-value and document stores of the clouds. They fit functions well.

### Four ways to protect what is behind

1. **A maximum** of instances per function. Simple, and always right.
2. **A queue** in front of the work. The peak waits there, and workers take it at a fixed pace. Use it wherever the user need not wait for the result.
3. **A cache** for data that is read often. If 2,000 requests per second ask for the same ten products, the database should see almost none of them.
4. **Refusing early.** The gateway limits requests per client. A quick 429 for some is better than an outage for all.

### A limit by rate, not by number

A partner allows ten calls per second. A maximum of ten instances does not help: if a call takes 50 milliseconds, ten instances make 200 calls per second. You need a shared counter or a service that sends at a fixed rate. Here is the idea of a **token bucket**:

```python
class Bucket:
    def __init__(self, rate, size):
        self.rate, self.size = rate, size
        self.tokens, self.last = size, 0.0

    def take(self, now):
        grown = self.tokens + (now - self.last) * self.rate
        self.tokens, self.last = min(self.size, grown), now
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


bucket = Bucket(rate=10, size=5)
print(sum(bucket.take(0.0) for _ in range(20)))
print(sum(bucket.take(0.5) for _ in range(20)))
```

Output:
```text
5
5
```

The bucket fills with ten tokens per second and holds at most five. In a real system, it lies in a shared store and is changed in one atomic step, since memory is not shared between instances.

### A circuit breaker

If a partner is down, each call waits for its time limit, and you pay for the waiting. A **circuit breaker** notes failures in a shared store. After several in a row, it refuses at once for a minute, then lets one call through as a test. For work from a queue, you can switch off the trigger until the partner is back.

### Exercise

An import function reads a queue and writes to the same database as the web API. Database limit: 100 connections. The API usually needs 30 and at peaks 60. The import takes 2 seconds per message with one connection. 10,000 messages must be done within 30 minutes. Is there a maximum for the import that satisfies everything?

### Solution

Needed workers: 10,000 messages times 2 seconds are 20,000 seconds of work. Divided by 1,800 seconds, that is about 11.1, so at least 12 workers. Free connections at the peak: 100 minus 60, minus about 10 for administrators and other tools, leaves 30. So a maximum of 15 to 20 works: it finishes in 17 to 22 minutes and leaves room. If the queue also gets new messages, or if one worker writes several messages in one step, calculate again.

### Key points

- Concurrency is rate times duration, so slowness multiplies the load.
- Functions of an account share a limit, so reserve a part for the important ones.
- Give each function a maximum that fits the database.
- Queues smooth peaks, and a rate limit needs a shared counter.

### Questions

Question: Traffic rises ten times. The functions scale without a problem, but the whole system goes down. What probably happened, and what helps?
Answer: Too many instances opened connections to the database at once and overloaded it. I limit the concurrency of each function, put a queue in front of work that can wait, share connections through a proxy, and cache what is read often.

Question: What is the difference between reserved and provisioned concurrency on Lambda?
Answer: Reserved concurrency sets a part of the account's limit aside for one function and is also its maximum. Provisioned concurrency keeps a number of instances initialized, to avoid cold starts, and costs money while they wait. The first is about capacity and protection, the second is about delay.

Question: Why does a slow database need more function instances?
Answer: Concurrency is requests per second times duration. If calls take ten times longer, ten times as many run at once for the same traffic. Each instance holds a connection, which slows the database further. Short time limits and a maximum break this circle.

Question: A partner allows five calls per second. Why is a maximum of five instances not enough?
Answer: One instance can make many calls per second if each is short. The number of instances limits what runs at once and not the rate. I need a rate limit, for example a token bucket in a shared store, or a task queue that dispatches at a fixed rate.

## Workflows, sagas and many tasks at once
An order needs four steps: reserve the stock, charge the card, tell the warehouse, send a mail. Four functions exist. Who calls whom, and what happens when step three fails?

### Functions that call functions

The first idea is that each function calls the next and waits. This is bad for three reasons:

- **You pay for waiting.** The first runs during the whole chain and does nothing.
- **Time limits add up.** The first must live as long as all others together.
- **Failures leave a half-done state.** If the third fails, who gives the money back?

### Two better ways

**Choreography**: each service sends an event, and others react. *OrderPlaced* leads to *StockReserved*, and this to *PaymentDone*. No service knows the whole. It is loose and good for independent reactions, such as statistics and mails. But the process is written nowhere, and with six steps nobody can say where order 1042 stands.

**Orchestration**: one **workflow** describes the steps, calls them, stores the state, repeats and decides what happens on errors. Examples are AWS Step Functions, Durable Functions and Google Workflows. While the workflow waits, no function runs.

A rule of thumb: use orchestration **inside** one business process, and events **between** areas of the company.

### What a workflow looks like

This is a part of a definition for Step Functions:

```json
{
  "StartAt": "ReserveStock",
  "States": {
    "ReserveStock": {
      "Type": "Task",
      "Resource": "arn:aws:lambda:eu-west-1:111122223333:function:reserve",
      "Next": "ChargeCard"
    },
    "ChargeCard": {
      "Type": "Task",
      "Resource": "arn:aws:lambda:eu-west-1:111122223333:function:charge",
      "Retry": [
        {
          "ErrorEquals": ["PaymentServiceBusy"],
          "IntervalSeconds": 2,
          "MaxAttempts": 4,
          "BackoffRate": 2
        }
      ],
      "Catch": [
        { "ErrorEquals": ["States.ALL"], "Next": "ReleaseStock" }
      ],
      "End": true
    },
    "ReleaseStock": {
      "Type": "Task",
      "Resource": "arn:aws:lambda:eu-west-1:111122223333:function:release",
      "End": true
    }
  }
}
```

`Retry` repeats one kind of error with growing pauses. `Catch` sends all other errors to the opposite step. The functions themselves need no code for repeats.

### The saga

There is no transaction over several services. A **saga** replaces it: each step has a **compensation**, a step that undoes its business effect. When a step fails, the compensations of all finished steps run in reverse.

```python
log = []


def step(name, fails=False):
    def run():
        if fails:
            raise RuntimeError(f"{name} failed")
        log.append(name)
    return run


def saga(steps):
    finished = []
    for action, undo in steps:
        try:
            action()
        except RuntimeError as error:
            log.append(str(error))
            for compensation in reversed(finished):
                compensation()
            return "cancelled"
        finished.append(undo)
    return "done"


print(saga([
    (step("reserve stock"), step("release stock")),
    (step("charge card"), step("refund card")),
    (step("truck", fails=True), step("cancel truck")),
]))
print(log)
```

Output:
```text
cancelled
['reserve stock', 'charge card', 'truck failed', 'refund card', 'release stock']
```

Three thoughts for real life:

- "Undo" is not always possible. A sent mail stays sent, so you send a second one. Put steps that cannot be undone at the **end**.
- A compensation can fail as well. It must be idempotent and be repeated until it works, and at some point a person must look.
- For some time, the outside sees a middle state. So give it a name: the order is "in progress", and not "paid".

### Waiting

Some steps wait for a person or a truck, for hours or weeks. A workflow can stop until somebody returns a **token**: it hands out the token, for example in a link for approval, and goes on when the token comes back. Always set an end time, or forgotten workflows collect for years.

### Fan-out and fan-in

You must handle 10,000 pictures. One function that does them one by one exceeds the time limit. So **fan out**: split the list, and many instances work at once. **Fan in** is the harder part: how do you know when all are done?

- With a workflow, use its **map** step. It starts one run for each item, limits how many run at once, and collects the results.
- With a queue, keep a counter in a database. Each finished part lowers it, and whoever makes it zero starts the last step. Because messages can come twice, store the **set** of finished parts and not only a number:

```python
job = {"parts": {1, 2, 3}, "done": set(), "closed": False}


def finish(part):
    job["done"].add(part)
    if job["done"] == job["parts"] and not job["closed"]:
        job["closed"] = True
        return "all done, start the report"
    return f"{len(job['done'])} of {len(job['parts'])}"


for part in (1, 1, 3, 2, 2):
    print(finish(part))
```

Output:
```text
1 of 3
1 of 3
2 of 3
all done, start the report
3 of 3
```

A plain counter would have counted part 1 twice and closed the job too early. In a database, adding and testing must be one atomic step.

Also decide what a **missing** part means. If one of 10,000 fails for good, is the job finished with an error list, or failed?

### Small data in the workflow

A workflow passes data from step to step, but only little: 256 KB on Step Functions. Store large results in a file store, and pass their place. This is called a **claim check**, as with a coat: you carry the ticket.

### Exercise

Four steps for a trip: book a flight (can be cancelled), book a hotel (can be cancelled), charge the card (can be refunded), send tickets by mail (cannot be undone). The order today is mail, card, flight, hotel. Improve it and describe the behavior when the hotel is full.

### Solution

New order: flight, hotel, card, mail. First the steps that often fail and are easy to undo, then the money, and at the end the step that cannot be undone. If the hotel is full, only the flight has to be cancelled, and the customer is never charged. The state goes from "in progress" to "not possible: no hotel". The cancellation of the flight is repeated until it works, with an alarm after some hours. Each step passes the trip ID as an idempotency key, so that a repeated booking does not book twice.

### Key points

- Do not let functions wait for other functions in a chain.
- Orchestration makes the state of a process visible, and events keep areas independent.
- A saga undoes finished steps in reverse, and irreversible steps come last.
- For fan-in, store which parts are done and not only how many.

### Questions

Question: Why is it a problem when one function calls the next and waits for its answer, over several steps?
Answer: I pay for functions that only wait, the time limits add up, and a failure in the middle leaves the work half done with no clear owner. A workflow service keeps the state, repeats failed steps and runs compensations, and no function runs while it waits.

Question: What is the difference between orchestration and choreography?
Answer: In orchestration, a central workflow calls the steps and knows the state, which is easy to follow and to repair. In choreography, services react to each other's events without a center, which is loosely coupled but hard to follow over many steps. I use the first within a process and the second between areas.

Question: What is a compensation, and what must you watch for?
Answer: It is the step that undoes the business effect of an earlier step, such as a refund. It must be idempotent and be retried, since it can fail too. Some effects cannot be undone, so these steps come last, and users may see a state in between.

Question: You split a job into 1,000 messages. How do you find out that all are finished?
Answer: Either with the map step of a workflow, which collects the results, or with a record of the finished parts in a database, where an atomic update tells me that the last one arrived. A plain counter is wrong when a message is delivered twice. I also define what happens with parts that fail for good.

## Structuring and testing function code
"You can test it only in the cloud" is a sentence that you hear about functions. It is true only for badly built ones. With a clear structure, most of the code is tested on your machine in seconds, and a few tests in the cloud check the rest.

### Three layers

```text
handler.py     reads the event, forms the answer      knows the platform
service.py     decides what happens                   knows only the business
store.py       talks to database and other services   knows the cloud libraries
```

The middle layer gets what it needs **from outside**, as parameters. Then a test can pass a simple substitute:

```python
class MemoryStore:
    def __init__(self):
        self.items = {}

    def add(self, key, item):
        if key in self.items:
            return False
        self.items[key] = item
        return True


def register(store, email, today):
    email = email.strip().lower()
    if "@" not in email:
        return "invalid"
    created = store.add(email, {"since": today})
    return "created" if created else "exists"


def test_register():
    store = MemoryStore()
    assert register(store, " Dana@example.com ", "2026-03-01") == "created"
    assert register(store, "dana@example.com", "2026-03-02") == "exists"
    assert register(store, "dana", "2026-03-02") == "invalid"
    assert store.items == {"dana@example.com": {"since": "2026-03-01"}}


test_register()
print("ok")
```

Output:
```text
ok
```

`today` is a parameter too. Code that asks for the time itself is hard to test.

The real store has the same method and uses the cloud:

```python
from botocore.exceptions import ClientError


class TableStore:
    def __init__(self, table):
        self.table = table

    def add(self, key, item):
        try:
            self.table.put_item(
                Item={"email": key, **item},
                ConditionExpression="attribute_not_exists(email)",
            )
        except ClientError as error:
            if error.response["Error"]["Code"] == (
                "ConditionalCheckFailedException"
            ):
                return False
            raise
        return True
```

The condition makes the check and the write one step. The memory version behaves the same, and that is what makes it a good substitute.

### Testing the handler

A handler is a function, so call it with an event. **Save real events** as files from a first run in the cloud, take out personal data, and use them in tests. Invented events are the most common source of tests that pass while production fails.

Test at least: a good event, a missing body, wrong types, a batch with one bad message, and **the same event twice**. The last one is the test for idempotency, and it finds real mistakes.

```python
import json

seen = set()


def handler(event, context):
    failed = []
    for record in event["Records"]:
        order = json.loads(record["body"])
        if "id" not in order:
            failed.append({"itemIdentifier": record["messageId"]})
        else:
            seen.add(order["id"])
    return {"batchItemFailures": failed}


def message(number, body):
    return {"messageId": f"m{number}", "body": json.dumps(body)}


def test_batch_and_repeat():
    event = {"Records": [message(1, {"id": "o1"}), message(2, {})]}
    want = {"batchItemFailures": [{"itemIdentifier": "m2"}]}
    assert handler(event, None) == want
    assert handler(event, None) == want
    assert seen == {"o1"}


test_batch_and_repeat()
print("ok")
```

Output:
```text
ok
```

### What only the cloud can show

Local tests do not find: missing rights, a wrong trigger, a message format that differs from what you believe, limits, and settings. So run a small number of tests against a **real test environment**.

- Give each developer or each branch an environment of its own, created from the same files as production. With functions, this costs almost nothing.
- Test through the real entrance: send a message to the queue, then wait until the result is in the table, with a limit of perhaps 30 seconds.
- Delete the environment afterwards.

Local copies of cloud services (emulators) are useful for quick work. They differ from the original in rights and errors, so they do not replace the test in the cloud.

### Dependencies and package

Each library makes the package larger and the start slower, and it can bring security holes. Fix the versions in a lock file. Leave out what only tests need. Libraries with compiled parts must be built for the **system of the platform** and its processor. "It works on my Mac and fails in the cloud with an import error" means this. Build in a container that equals the platform, or let the deployment tool do it.

Shared code belongs in a package that several functions use at build time. Layers, which are shared files added at run time, are useful for large things that change rarely. But then code and layer can have versions that do not match.

### Settings

Names of tables, addresses and switches come from environment variables. Read them **once** at the start, and fail at once with a clear message when one is missing:

```python
def settings(environment):
    needed = ["TABLE", "QUEUE_URL"]
    missing = [name for name in needed if not environment.get(name)]
    if missing:
        raise SystemExit("missing settings: " + ", ".join(missing))
    return {name.lower(): environment[name] for name in needed}


try:
    settings({"TABLE": "orders"})
except SystemExit as error:
    print(error)
```

Output:
```text
missing settings: QUEUE_URL
```

An error at the start is found by the first test after a deployment. An error in a rare branch is found by a customer.

### Exercise

A handler reads a file from a bucket, counts its lines, and writes the number to a table. All of it is in one function with 60 lines, and it has no tests "because it needs the cloud". How do you cut it, and which three tests do you write first?

### Solution

Cut it into `count_lines(text)`, which is pure logic, `process(files, results, key)`, which reads through one object, counts and writes through the other, and `handler`, which takes bucket and name from the event and calls `process`. Tests: `count_lines` with an empty text, with and without a line end in the last line. `process` with two small substitute objects, called **twice**, to show that the result is the same. The handler with a saved real event whose file name contains a space. In the test environment, one more test uploads a small file and waits for the row.

### Key points

- Separate handler, business logic and cloud access, and pass dependencies in.
- Test with saved real events, and send each event twice.
- Rights, triggers and limits can be tested only in a real environment.
- Build libraries for the system and processor of the platform.

### Questions

Question: How do you test serverless functions?
Answer: Most logic lies in ordinary functions with dependencies passed in, so I test it locally with simple substitutes. I test handlers with saved real events, including a repeated and a broken one. Then a few tests run in a temporary cloud environment through the real triggers, since only this shows rights, formats and settings.

Question: Your tests pass, but in the cloud the function fails with an error while importing a library. What is the usual reason?
Answer: The library has a compiled part that was built for my machine's system or processor and not for the platform. I build the package in a container image that matches the runtime, or let the deployment tool do so. A missing file in the package is the second candidate.

Question: Is a local emulator of cloud services enough for testing?
Answer: It is good for fast feedback, but it does not behave the same in rights, limits, errors and timing. I use it during development, and before the release I run a few tests against real services in a separate environment.

Question: Why pass the current time and the database into a function as parameters?
Answer: Then the function depends only on its inputs, so a test can use a fixed time and a memory store and gets the same result each time. It also makes visible what the function needs, and the real implementation can be exchanged.

## Building a receipt service step by step
Now you build a complete small service. Users upload receipts as text files. The service reads the total, stores it and answers "how much did I spend in March?". It uses a file store, two functions, a table and an API.
### The picture

```text
app -> POST /receipts -> api function -> signed upload address
app -> uploads the file directly to the bucket "receipts"
bucket -> event -> queue -> reader function -> table
                      |-> dead-letter queue + alarm
app -> GET /totals/2026-03 -> api function -> table
```

Why a queue between bucket and reader? The peak waits there, failed files are tried again under your control, and bad ones end in the dead-letter queue.

### Step 1: the logic

A receipt looks like this: `date: 2026-03-04`, some lines, and `total: 18.40`. Money is counted in cents, as whole numbers, since decimal fractions such as 0.1 cannot be stored exactly as `float`.

```python
import re
from decimal import Decimal


class BadReceipt(Exception):
    pass


def parse(text):
    date = re.search(r"^date:\s*(\d{4}-\d{2}-\d{2})\s*$", text, re.M | re.I)
    total = re.search(r"^total:\s*(\d+(?:\.\d{1,2})?)\s*$", text, re.M | re.I)
    if not date or not total:
        raise BadReceipt("date or total is missing")
    cents = int(Decimal(total[1]) * 100)
    return {"month": date[1][:7], "date": date[1], "cents": cents}


print(parse("Tea house\ndate: 2026-03-04\ntea 4.40\nTOTAL: 18.4\n"))
try:
    parse("Tea house, thank you")
except BadReceipt as error:
    print(error)
```

Output:
```text
{'month': '2026-03', 'date': '2026-03-04', 'cents': 1840}
date or total is missing
```

`BadReceipt` is an error that stays. Trying again does not help, and the reader must treat it differently from a database that is down.

### Step 2: storing, safely for repeats

The key of a row is the user plus the name of the file. The same file twice gives the same row, so nothing is counted twice. The sum is calculated from the rows and not kept as a running number.

```python
class Receipts:
    def __init__(self):
        self.rows = {}

    def save(self, user, name, receipt):
        self.rows[(user, name)] = receipt

    def total(self, user, month):
        return sum(
            row["cents"]
            for (owner, _), row in self.rows.items()
            if owner == user and row["month"] == month
        )


store = Receipts()
tea = {"month": "2026-03", "date": "2026-03-04", "cents": 1840}
ink = {"month": "2026-03", "date": "2026-03-09", "cents": 260}
for name, receipt in [("a.txt", tea), ("a.txt", tea), ("b.txt", ink)]:
    store.save("u1", name, receipt)
print(store.total("u1", "2026-03"), store.total("u2", "2026-03"))
```

Output:
```text
2100 0
```

The real class, `TableReceipts`, uses DynamoDB: the partition key is the user and the sort key is `month#file`, so one query finds a month.

### Step 3: the reader

```python
import json
from urllib.parse import unquote_plus

import boto3

from receipts import BadReceipt, parse
from store import TableReceipts

s3 = boto3.client("s3")
receipts = TableReceipts()


def read_one(bucket, key):
    _, user, name = key.split("/", 2)
    data = s3.get_object(Bucket=bucket, Key=key)["Body"].read(100_000)
    try:
        receipt = parse(data.decode("utf-8", errors="replace"))
    except BadReceipt as error:
        receipts.reject(user, name, str(error))
        return
    receipts.save(user, name, receipt)


def handler(event, context):
    failed = []
    for message in event["Records"]:
        try:
            for record in json.loads(message["body"]).get("Records", []):
                place = record["s3"]
                key = unquote_plus(place["object"]["key"])
                read_one(place["bucket"]["name"], key)
        except Exception as error:
            print(json.dumps({"level": "error", "reason": repr(error)}))
            failed.append({"itemIdentifier": message["messageId"]})
    return {"batchItemFailures": failed}
```

- The event of the bucket is **inside** the body of the queue message, so there are two loops. `.get("Records", [])` ignores the test message that S3 sends once when you set up the connection.
- The user is a part of the path, `receipts/<user>/<file>`, and this path was chosen by our API and not by the client.
- `.read(100_000)` limits what a huge file can do to memory.
- A bad receipt is recorded for the user and does not come back. Every other error puts the message back.

### Step 4: the API

```python
import json
import os
import re
import uuid

import boto3

from store import TableReceipts

s3 = boto3.client("s3")
receipts = TableReceipts()


def answer(status, data):
    return {"statusCode": status, "body": json.dumps(data)}


def handler(event, context):
    claims = event["requestContext"]["authorizer"]["jwt"]["claims"]
    user = claims["sub"]
    if event["routeKey"] == "POST /receipts":
        key = f"receipts/{user}/{uuid.uuid4()}.txt"
        url = s3.generate_presigned_url(
            "put_object",
            Params={"Bucket": os.environ["BUCKET"], "Key": key},
            ExpiresIn=300,
        )
        return answer(201, {"uploadTo": url})
    month = event["pathParameters"]["month"]
    if not re.fullmatch(r"\d{4}-\d{2}", month):
        return answer(400, {"error": "month must look like 2026-03"})
    return answer(200, {"month": month, "cents": receipts.total(user, month)})
```

The user comes from the **checked token**, never from the request body. The address allows one upload to one name for five minutes.

### Step 5: describe it all in a file

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Transform: AWS::Serverless-2016-10-31
Globals:
  Function:
    Runtime: python3.13
    MemorySize: 512
    Environment:
      Variables: { TABLE: !Ref Table }
Resources:
  Table:
    Type: AWS::DynamoDB::Table
    Properties:
      BillingMode: PAY_PER_REQUEST
      AttributeDefinitions:
        - { AttributeName: user, AttributeType: S }
        - { AttributeName: sk, AttributeType: S }
      KeySchema:
        - { AttributeName: user, KeyType: HASH }
        - { AttributeName: sk, KeyType: RANGE }
  Failed:
    Type: AWS::SQS::Queue
    Properties: { MessageRetentionPeriod: 1209600 }
  Uploads:
    Type: AWS::SQS::Queue
    Properties:
      VisibilityTimeout: 180
      RedrivePolicy:
        deadLetterTargetArn: !GetAtt Failed.Arn
        maxReceiveCount: 5
  Reader:
    Type: AWS::Serverless::Function
    Properties:
      Handler: reader.handler
      Timeout: 30
      ReservedConcurrentExecutions: 20
      Policies:
        - S3ReadPolicy: { BucketName: receipts-111122223333 }
        - DynamoDBWritePolicy: { TableName: !Ref Table }
      Events:
        FromQueue:
          Type: SQS
          Properties:
            Queue: !GetAtt Uploads.Arn
            BatchSize: 10
            FunctionResponseTypes: [ReportBatchItemFailures]
```

The bucket, its notice to the queue, the API function and its routes follow the same form. Compare the numbers with the earlier lessons: the visibility timeout is six times the function's limit, the failed queue keeps messages for 14 days, and the reader may only read the bucket and write the table.

### Step 6: before real users

An alarm if `Failed` is not empty, and one if the oldest message in `Uploads` is older than ten minutes. A lifecycle rule that deletes the files after a year. A test in a temporary environment: upload a file, wait for the total.

### Exercise

Users report that after an upload the total is sometimes "still old" for two or three seconds. Is this a bug? What do you change, if anything?

### Solution

It is a result of the design: the upload is finished before the reader has worked. This is called **eventual consistency**. A faster function does not remove it. Change what the user sees: after the upload, the app shows the receipt as "being read". `POST /receipts` could also store a row with the state `waiting`, and the reader changes it to `done` or `rejected`. The app asks for the state every second for a short time. This also shows bad receipts, which would otherwise disappear silently.

### Key points

- A queue between file store and function gives control over retries and peaks.
- A row key from the user and the file makes repeats harmless.
- Errors that stay are recorded for the user, and errors that pass go back to the queue.
- The user's identity comes from the token, and file names come from the server.

### Questions

Question: Why does the client upload directly to the file store and not through the function?
Answer: Gateways and functions limit the size of a request, and I would pay for a function that only passes data on. With a signed address, the server decides who may upload what and where, and the transfer goes to the file store. The new file then starts the processing.

Question: Why calculate the monthly total from the rows and not add to a stored sum?
Answer: Events can arrive twice, and adding twice would make the sum wrong. A row with a fixed key is only overwritten, so the total stays right. If reading many rows gets too slow, I keep a sum but change it in the same transaction as the first insert of the row.

Question: How does the reader treat a receipt without a total, and how a database that does not answer?
Answer: A receipt without a total will never work, so it is marked as rejected for the user, and the message counts as done. A database error can pass, so the message is reported as failed, comes back later, and goes to the dead-letter queue only after several tries.
