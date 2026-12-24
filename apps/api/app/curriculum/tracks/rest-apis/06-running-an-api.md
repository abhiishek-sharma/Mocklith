---
title: Running an API over years
level: advanced
---

## OpenAPI and contracts
An API is a contract between teams. If it exists only in the code and in people's heads, each side understands it differently. **OpenAPI** is a standard format, in YAML or JSON, that describes an HTTP API so exactly that programs can read it.

### What it looks like

```yaml
openapi: 3.1.0
info:
  title: Shop API
  version: 1.4.0
paths:
  /orders/{order_id}:
    get:
      operationId: getOrder
      summary: Read one order
      parameters:
        - name: order_id
          in: path
          required: true
          schema: {type: string}
      responses:
        "200":
          description: The order
          content:
            application/json:
              schema: {$ref: "#/components/schemas/Order"}
        "404":
          description: No such order, or it is not yours
          content:
            application/problem+json:
              schema: {$ref: "#/components/schemas/Problem"}
components:
  schemas:
    Order:
      type: object
      required: [id, status, total]
      properties:
        id: {type: string, examples: ["17"]}
        status: {type: string, enum: [new, paid, sent]}
        total: {type: string, pattern: '^\d+\.\d{2}$'}
        note: {type: [string, "null"]}
```

- `paths` lists each address and method with its parameters, bodies and answers.
- `components` holds parts that are used many times. `$ref` points to them.
- The shapes are written in **JSON Schema**, which can also express limits and patterns.
- `operationId` is the name of the call. Generators make a function name from it, so keep it stable.
- `securitySchemes` describes how clients prove who they are.

Swagger was the old name of the format. Today, it is the name of some tools around it.

### What you get from it

- **Documentation** that people can read and try out.
- **Clients** in many languages, generated from the file, with types.
- **Mock servers**, which answer with the examples before the real one exists.
- **Checks** of requests and answers in tests or in a gateway.
- **Comparison** of two versions, to find breaking changes.

### Design first or code first

**Design first**: you write the description, discuss it with those who will use the API, and then build it. Mistakes are cheap at this stage, and front end and back end can start at the same time with a mock. The danger is that the code drifts away from the file. A test must compare both.

**Code first**: the framework creates the file from the code. It is always up to date and costs no extra work. The danger is that nobody designs. The API becomes a picture of the inside.

Many teams mix them: they sketch the important parts and talk about them, then write code that generates the file, and review the difference of the generated file in each pull request. Whichever you choose, let the file live in the repository.

### Breaking changes in the build

A small version of what comparison tools do:

```python
old = {
    "required_in": ["product_id"],
    "out": {"id": "string", "status": "string", "total": "string"},
}
new = {
    "required_in": ["product_id", "warehouse"],
    "out": {"id": "integer", "status": "string", "note": "string"},
}


def breaking(old, new):
    for name in new["required_in"]:
        if name not in old["required_in"]:
            yield f"request: {name} became required"
    for name, kind in old["out"].items():
        if name not in new["out"]:
            yield f"response: {name} was removed"
        elif new["out"][name] != kind:
            yield f"response: {name} changed from {kind} to {new['out'][name]}"


for problem in breaking(old, new):
    print(problem)
```

Output:
```text
request: warehouse became required
response: id changed from string to integer
response: total was removed
```

The new field `note` is not reported, because adding to an answer is allowed. In a real build, use an existing tool that compares two OpenAPI files. When it reports something, the author must either change the plan or start a new version on purpose.

A **linter** for OpenAPI checks the style: every operation has a summary, names have one form, each 4xx uses the common error. This replaces long discussions in reviews.

### Good documentation

The generated reference is needed but not enough. Developers also want:

1. A **quick start**: from zero to the first successful call in five minutes.
2. How to sign in, with a complete example.
3. The common tasks as short guides: "create an order and pay it".
4. All error codes, with what to do about each.
5. Limits, paging, versions, and a list of changes with dates.
6. A test environment with invented data, in which nothing can break.

Write examples that work when copied. Run them in the build, so they do not get old.

### Exercise

A colleague proposes to publish the OpenAPI file that the framework generates and to do nothing more. The file contains `POST /internal/reindex`, a field `password_hash` in `User`, and operation ids such as `api_v1_routes_users_get_2`. What do you say?

### Solution

The file shows what the API really offers, and here it reveals mistakes in the API and not only in the documentation. The internal address must not be reachable from outside, whether it is documented or not. The field `password_hash` shows that the answer model is wrong, so remove it from the answer. The operation ids become names of functions in clients, so give them good and stable names, such as `getUser`. After that, publish the file together with a quick start and the error codes, and check it with a linter and a comparison in the build.

### Key points

- OpenAPI describes paths, parameters, bodies, answers and errors in a form that programs can read.
- From one file you get documentation, clients, mocks and checks.
- Design first finds mistakes early, and code first stays up to date. A test or a review must close the gap.
- Compare the file with the last release in every build.

### Questions

Question: What is OpenAPI, and what do you use it for?
Answer: A standard description of an HTTP API: paths, parameters, schemas, answers and security. From it come documentation, generated clients, mock servers and checks, and tools can compare two versions for breaking changes.

Question: What are the pros and cons of design first?
Answer: The users can comment before code exists, and teams can work in parallel with a mock. The price is extra work, and the code can drift from the description, so an automatic test must compare them.

Question: How do you stop breaking changes from reaching production by accident?
Answer: Keep the OpenAPI file in the repository and let the build compare it with the released version. Removed fields, new required inputs and changed types make the build fail until somebody decides on purpose.

## Testing an API
An API has users who cannot see your code. For them, a changed field is a broken program. So test what they see: requests in, answers out. This lesson shows which kinds of tests exist, and what each is good for.

### Layers of tests

| Kind | What runs | Finds |
|---|---|---|
| unit test | one function | wrong rules and calculations |
| API test | the app in one process, with a real database | wrong status, checks, rights, fields |
| contract test | the answer against an agreed description | a change that breaks others |
| end to end | several real services | wrong settings, broken connections |
| load test | the whole system | limits and slow queries |

Most of your effort belongs in the first two. They run in seconds and point to the place. A handful of end to end tests is enough, since they are slow and fail for many reasons.

### What to check for each endpoint

Take `POST /orders`. A complete list looks like this:

1. **The good case**: 201, `Location`, the body, and the row in the database.
2. **Wrong input**: each required field missing, each limit just inside and just outside, a wrong type, an unknown field.
3. **Who**: no token (401), a token without the right scope (403).
4. **Whose**: an id that belongs to someone else (404), in the path and in the body.
5. **State**: sold out (409), the same key twice (one order).
6. **Side effects**: one mail, not two, and none after an error.

Number 4 is the test that most teams lack, and the hole that attackers use most.

### Check the shape, not only the value

```python
ORDER = {"id": str, "status": str, "total": str, "note": (str, type(None))}


def shape_problems(body, schema):
    problems = [f"missing: {name}" for name in schema if name not in body]
    problems += [f"not documented: {name}" for name in body if name not in schema]
    problems += [
        f"wrong type: {name}"
        for name, kind in schema.items()
        if name in body and not isinstance(body[name], kind)
    ]
    return problems


good = {"id": "17", "status": "new", "total": "24.90", "note": None}
bad = {"id": 17, "status": "new", "total": "24.90", "margin": "7.10"}
print(shape_problems(good, ORDER))
for problem in shape_problems(bad, ORDER):
    print(problem)
```

Output:
```text
[]
missing: note
not documented: margin
wrong type: id
```

The rule "not documented" catches fields that leak. In a project, do not write this by hand. Check each answer in the tests against the OpenAPI file with a library. Some tools go further. They read the file, create hundreds of requests with strange values, and report every 500 and every answer that does not fit the description. This is cheap and finds much.

### Contract tests between teams

The app team reads `total` from your answer. How do you know that you may not remove it? In **consumer driven contracts**, each client writes down which requests it sends and which fields it needs. This file goes to your build, and your API must fulfil it. So you learn before the release who would break. It is worth the effort inside a company with many services. For public APIs with unknown users, the comparison of the OpenAPI files does the job.

### Data and time

Each test makes its own data and does not count on the order of the tests. Do not test against a shared environment in which somebody else changes things. Give the clock, random ids and calls to other services through an interface, so that a test can replace them. Nothing is worse than a test that fails only at midnight.

Replace other companies' services with a small fake that answers as they do, also with 500, with nonsense and with silence. Once a day, run a few tests against their test system, to notice when they change something.

### Trying things by hand

curl, or a tool with saved requests, is good for exploring and for showing a problem to someone. It does not replace tests. If you find a bug by hand, write a test for it before you repair it.

### Load tests

Before a big day, ask: how many requests per second can we take, and what breaks first? Use a realistic mix of calls and as much data as in production. Raise the load step by step, and watch the times of the slowest 5 percent, the errors, the database and the memory. The interesting point is where the times begin to climb. Also test one client that goes wild, to see whether your rate limit protects the others.

### In production

Tests do not end with the release. A **smoke test** after each deployment calls three or four important endpoints. A **synthetic check** plays a customer every minute, from outside. Then you learn about an outage before the first complaint.

### Exercise

`GET /orders/17` returned `"total": 24.9` for years. A developer cleans up and sends `"24.90"`. All tests are green, and two clients break. Which test was missing, and why did the existing ones not help?

### Solution

Probably the tests compared the value in a loose way, or were changed together with the code, which felt like a part of the cleaning. Missing was a check against the contract of the last release. The comparison of the OpenAPI files would have reported "type changed from number to string" as a breaking change. A stored example answer, which only changes in a review with the note "breaking", helps too. The better way to clean up is a new field, `total_amount`, next to the old one.

### Key points

- Test through HTTP what clients see: status, headers, shape and side effects.
- For each endpoint: good, wrong input, no login, foreign object, conflict, repetition.
- Compare answers with the OpenAPI description automatically.
- Contract tests tell you which client a change would break.

### Questions

Question: Which test cases do you write for an endpoint that creates something?
Answer: The good case with status, Location and stored data. Missing and wrong fields at their limits. No token, wrong scope and a foreign id. A conflict with the present state. The same idempotency key twice. And the side effects, such as exactly one mail.

Question: What is a consumer driven contract test?
Answer: Each client describes the requests it makes and the fields it uses. The provider runs these descriptions in its build. If a change would break a client, the build fails before the release.

Question: Why not test everything end to end?
Answer: Such tests are slow, need many systems at once, and fail for reasons that have nothing to do with your change. A failure does not show the place. Use a few for the most important ways, and test the rest close to the code.

## Webhooks
A shop wants to know when a payment is done. It could ask every ten seconds, and thousands of shops would ask thousands of times for nothing. A **webhook** turns the direction around: the shop gives an address, and the payment service calls it when something happens.

### The message

```http
POST /hooks/payments HTTP/1.1
Host: shop.example.com
Content-Type: application/json
Webhook-Id: evt_501
Webhook-Timestamp: 1777887000
Webhook-Signature: v1=5257a869...

{"id": "evt_501", "type": "payment.succeeded",
 "created_at": "2026-05-04T09:30:00Z",
 "data": {"payment_id": "9", "order_id": "17"}}
```

Each message has an id, a type and a time. Send ids and a few facts, not a whole copy of the object. The copy may be old when it arrives. The receiver can load the present state with a normal GET.

### Receiving: three duties

**1. Check that it is real.** Anyone on the internet can send a POST to your address. The sender signs the message with a secret that only both sides know.

```python
import hashlib
import hmac

SECRET = b"shared-secret-for-this-hook"


def sign(timestamp, body):
    message = f"{timestamp}.".encode() + body
    return "v1=" + hmac.new(SECRET, message, hashlib.sha256).hexdigest()


def verify(timestamp, signature, body, now):
    if abs(now - int(timestamp)) > 300:
        return "too old"
    if not hmac.compare_digest(sign(timestamp, body), signature):
        return "wrong signature"
    return "ok"


body = b'{"id": "evt_501", "type": "payment.succeeded"}'
signature = sign("1777887000", body)
print(verify("1777887000", signature, body, now=1777887010))
print(verify("1777887000", signature, body.replace(b"501", b"999"), now=1777887010))
print(verify("1777887000", signature, body, now=1777890000))
```

Output:
```text
ok
wrong signature
too old
```

Three details matter. Sign the **raw bytes** of the body. If you first read the JSON and write it again, spaces change and the signature fails. The time is part of the signed text, so an old, copied message is refused. This is protection against a **replay**. And `compare_digest` takes the same time for every wrong signature.

**2. Answer quickly.** The sender waits only some seconds. Check the signature, store the message, answer 200 or 202, and do the work afterwards in a queue. If you first make the invoice and send three mails, the sender runs into its timeout, takes it for a failure and sends again.

**3. Expect everything twice, and in any order.** If your answer gets lost, the message comes again. Store the id of each message with a unique constraint, and ignore those that you know. `payment.refunded` may arrive before `payment.succeeded`. So do not take the order of arrival for the order of events. Load the present state of the payment, or compare times.

### Sending: what you must build

- **Store before sending.** Write the event in the same transaction as the change itself. This table is called an **outbox**. A worker sends from there. Otherwise a crash between the change and the message loses it.
- **Retry** when the answer is not 2xx: after a minute, five minutes, half an hour, and so on, for a day or three. Then stop, tell the owner, and switch off an address that has failed for days.
- **Let the receiver help itself**: a page with the last messages, their answers, and a button to send again. Also offer `GET /events?after=evt_480`, so that a receiver who was away can catch up. This list is what really makes the system reliable. The webhook then is only the bell.
- **Protect your own network.** The address comes from a customer. It could point to an inner server of yours. Allow only `https` and public addresses, and check after resolving the name.
- **Keep customers apart.** One slow receiver must not hold up the others. Use a limit per receiver.
- Let customers choose the types, and allow two secrets for a while when they change the secret.

### Webhook, polling or a stream?

| Way | Good | Bad |
|---|---|---|
| Polling | simple, works behind every firewall | late, or many useless calls |
| Webhook | quick, no useless calls | the receiver needs a public address, signature, repetition |
| Server-sent events, WebSocket | immediate, no public address | an open connection for each client |

Browsers and phone apps cannot receive webhooks, because they have no public address. For them, use a stream, or a push service.

### Exercise

A shop reports: "On Monday, 40 customers got their invoice twice." The webhook handler creates the invoice, sends the mail, stores the id of the message, and then answers 200. Together this takes about 12 seconds, and the sender's timeout is 10. Explain it, and put the steps in order.

### Solution

After 10 seconds, the sender gives up and sends again. The second message arrives while the first is still being handled. Its id is not stored yet, so the invoice is made again. The right order: check the signature, insert the id with a unique constraint and the job into a queue in one transaction, and answer 200 at once. If the insert fails because the id exists, answer 200 too and do nothing. A worker makes the invoice and the mail afterwards. The job itself also checks whether order 17 already has an invoice, since a queue may repeat as well.

### Key points

- A webhook is a POST from the service to an address of the client.
- Receivers check the signature over the raw body and the time, answer at once and work later.
- Messages arrive at least once and in any order, so store their ids.
- Senders use an outbox, repeat with growing pauses, and offer a list of events to catch up.

### Questions

Question: How does a receiver know that a webhook is genuine?
Answer: The sender signs the raw body and a timestamp with a shared secret, usually as HMAC with SHA-256. The receiver calculates the same and compares in constant time. The timestamp keeps an old copied message from being accepted.

Question: Why should a webhook handler answer before the work is done?
Answer: The sender has a short timeout and repeats when no answer comes. Slow work leads to repeated messages and double effects. Store the message, answer 2xx and process it in a queue.

Question: How do you make sure that no event is lost on the sender's side?
Answer: Write the event into an outbox table in the same transaction as the change. A worker sends it and repeats until the receiver confirms. In addition, offer an endpoint with past events, so that receivers can catch up.

Question: Two webhooks arrive in the wrong order. How do you handle that?
Answer: Do not derive the state from the order of arrival. Use the message as a hint and load the present state from the API, or compare a version or time in the message with what you have stored.

## Gateways, monitoring and good clients
An API that works is not yet an API that runs. This lesson looks at three things around it: what stands in front of your services, how you see that something is wrong, and what a client must do for its part.

### The API gateway

With ten services, you do not want to build login checks and rate limits ten times. An **API gateway** is one entrance for all.

```text
client -> gateway -> orders service
                  -> products service
                  -> users service
```

It typically does: HTTPS, routing by path or version, checking tokens, rate limits, limits for the size of the body, CORS, a request id, logs and metrics.

It should **not** contain business rules. Whether Mina may see order 17 can only be decided by the orders service. And services should not trust blindly that "the gateway has checked". If someone gets into the inner network, every service would be open. Pass the token on, or use certificates between services.

A gateway can fail, and then everything is down. Run several, and keep them simple.

A **backend for frontend** is a related idea: a small API for one kind of client, such as the phone app. It calls the inner services and joins their answers into exactly what a screen needs.

### What to measure

Four numbers tell most of the story, for each endpoint: how many requests, how many errors, how long they take, and how full the system is.

```python
import statistics

times = [20] * 95 + [900, 950, 1000, 1100, 4000]


def percentile(values, percent):
    ordered = sorted(values)
    return ordered[max(0, round(len(ordered) * percent / 100) - 1)]


print("average:", statistics.mean(times))
print("p50:", percentile(times, 50))
print("p95:", percentile(times, 95))
print("p99:", percentile(times, 99))
```

Output:
```text
average: 98.5
p50: 20
p95: 20
p99: 1100
```

The average says 98.5 milliseconds, which describes nobody. Most requests take 20, and a few take more than a second. So use **percentiles**. p99 is the time that 99 percent stay below. A page that makes 30 calls will meet the slow one percent about every fourth time.

- Separate 4xx and 5xx. A jump of 4xx after a release means that you broke clients. A jump of 5xx means that you broke yourself.
- Use the pattern `/orders/{id}` as the name, not each real path.
- Set a goal, for example "99.9 percent of requests succeed within 300 milliseconds in a month". This is a **service level objective**, SLO. It decides when a problem is worth waking somebody up, and when there is time for new features.

### Finding one request

Give each request an id at the entrance, pass it to every service, write it into each log line, and return it in the answer. When a customer reports a problem with the id, you find everything in one search. With **distributed tracing**, for example through OpenTelemetry, you also see how long each step took. The standard header is `traceparent`.

Log the method, the pattern, the status, the time, the client's key and the id. Do not log tokens, passwords, or bodies with personal data.

### Health

`/health/live` says that the process is running. `/health/ready` says that it can work, so the load balancer sends requests. Tell your users about outages on a status page that does **not** run on the same system.

### A good client

You will write clients more often than APIs. A good one:

1. Uses **one shared connection pool** and does not open a new connection for each call.
2. Sets a **timeout** for connecting and for reading.
3. Retries only what is safe, with growing, random pauses, and heeds `Retry-After`.
4. Sends an **idempotency key** with each creating POST.
5. Checks the **status before** the body, and does not assume that the body is JSON. A proxy answers with HTML.
6. Ignores unknown fields and has a default for unknown values.
7. Follows `next` links and does not build addresses.
8. Sends a `User-Agent` with a name and a version, so the other side can see who calls.
9. Has a **circuit breaker**: after many failures in a row, it stops for a while and fails at once.
10. Writes the request id of the answer into its own log.

Put all calls to one service into one module. The rest of your code calls `payments.charge(...)` and knows nothing of addresses and status codes. Then the service can be replaced, and tests can use a fake.

### Exercise

After a release, p50 stays at 30 milliseconds, but p99 grows from 200 milliseconds to 5 seconds. The number of errors is the same. What does this tell you, and how do you go on?

### Solution

Most requests are as fast as before. A small part has a new problem, and the round number of 5 seconds smells of a timeout: some call waits for something and then goes on without it. Split p99 by endpoint, by client and by server. If it is one endpoint, look at traces of slow requests and see which step takes 5 seconds. Perhaps the new version calls a service that is not reachable from there and has a fallback, so no error is shown. Since customers are affected, go back to the last version first, and then search. Afterwards, count the use of fallbacks, so it cannot hide again.

### Key points

- A gateway holds what all services share. Rights on single objects stay in the service.
- Watch requests, errors and percentiles by endpoint, not the average.
- A request id in every log line and in the answer makes one call findable.
- A good client has timeouts, careful retries, a pool, and one module per service.

### Questions

Question: What belongs in an API gateway, and what does not?
Answer: HTTPS, routing, token checks, rate limits, size limits, logs and request ids belong there. Business rules, such as whether a user may see a certain order, do not, because only the service knows the data.

Question: Why are averages misleading for response times?
Answer: A few very slow requests disappear among many quick ones, or pull the average to a value that nobody experiences. Percentiles such as p95 and p99 show what the unlucky users get.

Question: What makes a client of an external API robust?
Answer: Timeouts, retries only for safe calls with growing pauses, idempotency keys, a check of the status before the body, tolerance for new fields, and a circuit breaker. All calls stand in one module, so they can be tested and replaced.

Question: What is an SLO?
Answer: A measurable goal for the service, such as 99.9 percent of requests answered without error within 300 milliseconds per month. It shows when reliability needs work and when the team can take more risk with new features.

## REST and the alternatives
REST is the usual choice, not the only one. In an interview, "why REST?" should not be answered with "everybody does it". You should know what the others do better and what they cost.

### GraphQL

The client writes a query for exactly the data that it needs, and gets it in one answer:

```graphql
query {
  order(id: "17") {
    total
    customer { name }
    lines { product { name } quantity }
  }
}
```

There is one address and a typed **schema**. **Mutations** change data, and **subscriptions** deliver events.

It shines when many different screens need different cuts of connected data, above all on phones. The price: the normal HTTP cache is of little use, since all queries are POSTs to one address. Even failed queries mostly have the status 200, with an `errors` list. A client can write a query that brings the server down, so you need limits for depth and cost. And each field may cause its own database query, the N+1 problem, which needs batching (often called a data loader). Rights must be checked per field.

### gRPC

You describe services and messages in a `.proto` file, and tools generate the code for client and server.

```protobuf
service Orders {
  rpc GetOrder (GetOrderRequest) returns (Order);
  rpc WatchOrders (WatchRequest) returns (stream Order);
}
```

The messages are binary (Protocol Buffers) and small, travel over HTTP/2, and can stream in both directions. It is quick, strictly typed, and has deadlines built in. So it is popular **between services** inside a company. Browsers cannot speak it directly and need a proxy such as gRPC-Web. You cannot simply read it with curl. And normal load balancers must understand HTTP/2, since many calls share one connection.

### Events and queues

Sometimes the right question is not "how do I call the other service?" but "must I wait for it?". With a **message broker** such as Kafka or RabbitMQ, the orders service publishes "order 17 was paid", and the mail and stock services react when they can. The sender does not know them, and an outage of one does not stop the others. The price: the result comes later, the flow is harder to follow, and messages may come twice.

### WebSockets and server-sent events

For news that must appear at once, a connection stays open. **Server-sent events** flow only from the server to the client over normal HTTP. **WebSockets** go both ways. They usually stand **next to** a REST API. The API gives the state, and the stream says that something has changed.

### SOAP

Older systems, in banks, insurance and government, often use **SOAP**: XML messages with a strict description (WSDL) and standards for signatures. You will rarely choose it today, but you may have to call it. A tool that generates the client from the WSDL saves much pain.

### Comparison

| Point | REST | GraphQL | gRPC | Events |
|---|---|---|---|---|
| Caching by HTTP | very good | hard | no | no |
| Works in a browser | yes | yes | with a proxy | through another service |
| Learned quickly | yes | medium | medium | medium |
| Typed contract | with OpenAPI | built in | built in | with a schema registry |
| Client chooses fields | limited | yes | no | no |
| Streams | with SSE | subscriptions | yes | by nature |
| Typical place | public APIs | many different screens | service to service | work that can wait |

### How to choose

Ask in this order. Who calls: strangers, your own apps, or your own services? Strangers want what they know: REST. Must the caller wait for the result? If not, think of events. How different are the needs of the clients? If each screen wants another cut, GraphQL can pay off. How many calls per second go between services, and is every millisecond important? Then gRPC.

Mixing is normal: REST outside, gRPC or events inside. But each kind costs knowledge, tools and monitoring. A small team does best with one.

> Do not say that REST is slow. For most systems, the time goes into the database, not into JSON.

### Exercise

A company with 12 developers has a website, a phone app and 40 partners. They want to replace their REST API with GraphQL, because the app needs six calls for its start page. What do you advise?

### Solution

Keep REST for the 40 partners. They have built on it, and GraphQL would give them work without a gain. The problem is one page of one app. Cheaper repairs come first: an endpoint `/app/start` that joins the six answers (a small backend for frontend), or `include` parameters, or simply sending the six calls at the same time over HTTP/2. If more and more screens with their own needs appear, GraphQL as a layer for the own app can make sense, on top of the existing services. For 12 people, the running costs of a second style, such as limits, caching, monitoring and learning, are a serious argument against it.

### Key points

- REST: simple, cacheable, known by all. Best for public APIs.
- GraphQL: the client chooses the fields. It needs limits, batching and other caching.
- gRPC: quick and typed for calls between services, but not for browsers.
- Events: when the sender need not wait.
- Name the need first, then the tool, then its price.

### Questions

Question: When would you choose GraphQL over REST?
Answer: When many different clients or screens need different parts of connected data, so that REST leads to many calls or large answers. You must accept more work for caching, for limits on expensive queries and for rights per field.

Question: Why is gRPC popular between services but not for public APIs?
Answer: It is compact, typed and can stream, and both sides generate their code from one file. Browsers cannot call it directly, it is hard to try by hand, and outside developers expect JSON over HTTP.

Question: What problem does GraphQL have with HTTP caching?
Answer: Queries usually go as POST to one address, so caches cannot tell them apart by address. You need caching in the client by object ids, or stored queries with fixed names that can be sent as GET.

Question: When is an event better than an API call?
Answer: When the sender does not need the result now and others may react on their own, such as mail or statistics after an order. The services become independent of each other. In return, the data is consistent only after a while, and messages may repeat.
