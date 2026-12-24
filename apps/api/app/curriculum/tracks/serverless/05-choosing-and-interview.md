---
title: Choosing a platform and interview preparation
level: advanced
---

## Functions, containers, edge functions and moving between them
"We are serverless" is no goal. The question is what a certain piece of work needs. There are three main ways to run code without caring for machines, and good systems mix them.

### Three ways

| Question | Functions | Serverless containers | Edge functions |
|---|---|---|---|
| Unit | one handler | a program that listens on a port | a small script |
| Runs | in one region | in one region | in hundreds of places near the users |
| Start | tenths of a second to seconds | about the same, or longer | often a few milliseconds |
| Requests per instance | one, or several on some platforms | many | many |
| Longest run | minutes | up to an hour per request, jobs longer | very short computing time |
| Languages and libraries | the supported ones | everything | JavaScript, WebAssembly and some more |
| Moving to another provider | handler and triggers must change | easy | tied to the platform |

### Edge functions

An **edge function** runs in the network that delivers web pages, close to each visitor. Many of these platforms do not start a container for each function. They use **isolates**, which are separate rooms inside one running JavaScript engine. So a start takes very little time.

```javascript
const worker = {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/old") {
      return Response.redirect(`${url.origin}/new`, 301);
    }
    const country = request.headers.get("x-country") ?? "unknown";
    return new Response(`Hello from ${country}`, {
      headers: { "cache-control": "no-store" },
    });
  },
};

const base = "https://shop.example.com";
const moved = await worker.fetch(new Request(`${base}/old`));
console.log(moved.status, moved.headers.get("location"));
const page = await worker.fetch(
  new Request(`${base}/`, { headers: { "x-country": "IN" } }),
);
console.log(await page.text());
```

Output:
```text
301 https://shop.example.com/new
Hello from IN
```

A `Request` goes in and a `Response` comes out, with the same objects as in the browser. On a real platform you would write `export default worker`, and the last lines are our test.

Good work for the edge: redirects, headers, choosing a language, checking a token, A/B tests, small answers from a cache. Bad work: anything that asks a database in one region five times. The function is near the user, but each question crosses the ocean. Then it is faster to run the code **near the data**. Some platforms offer copies of data at the edge. These are usually a little behind.

There are limits too: small packages, little memory, few milliseconds of computing, and not all functions of Node.js.

### How to decide

Ask in this order:

1. Can a ready service do it without code? A gateway can store a message, and a store can delete old files by itself.
2. Is it a short reaction to an event? A function.
3. Is it an ordinary web app or API with several routes, or does it need special programs? A serverless container.
4. Does it only change or direct a request, close to the user? An edge function.
5. Does it need lasting state in memory, special hardware or days of running? Containers in a cluster, or machines.

### How much are you tied to a provider?

People fear **lock-in**. Look at the parts separately. The business logic can move if it is separated from the handler. The handler is a few lines. The **events and services** are the real tie: queue, table, rights, workflow. Moving them costs weeks.

It is rarely wise to avoid all special services only to be free to move. You would pay each day for a move that will probably never come. The reasonable way:

- Keep the logic free of cloud libraries.
- Hide stores and queues behind small interfaces of your own.
- Use open formats, such as **CloudEvents** for events and containers for programs.
- Know what a move would cost, and decide with open eyes.

### Moving an old application

A large application is not rewritten in one step. Put a gateway in front of it that passes everything to the old system. Then take out one area after another, for example first the mails, then the reports, and send their routes or events to new functions. The old part shrinks. This way is called the **strangler pattern**, after a plant that grows around a tree.

Start with something at the edge of the business, with few dependencies and little risk. Do not start with payments. And do not cut the application into a hundred functions that all share one old database. The tie is the database, and it remains.

### From functions to a container

If a function has become a busy service, move it. Because the logic is separate, only the entrance changes:

```python
import json


def total(cart):
    return sum(line["price"] * line["quantity"] for line in cart)


def lambda_handler(event, context):
    result = total(json.loads(event["body"]))
    return {"statusCode": 200, "body": json.dumps({"total": result})}


def wsgi_app(environ, start_response):
    size = int(environ.get("CONTENT_LENGTH") or 0)
    result = total(json.loads(environ["wsgi.input"].read(size)))
    start_response("200 OK", [("content-type", "application/json")])
    return [json.dumps({"total": result}).encode()]


cart = [{"price": 220, "quantity": 2}, {"price": 95, "quantity": 1}]
print(lambda_handler({"body": json.dumps(cart)}, None)["body"])
```

Output:
```text
{"total": 535}
```

`wsgi_app` is the standard form for Python web servers. Both entrances call the same `total`. In the container, several requests now run **at the same time**, so look at all global variables again, and add pools for connections.

### Exercise

A travel portal has these parts: (a) redirect by the visitor's country, (b) search with a large index in memory that takes 40 seconds to load, (c) a mail after each booking, (d) making a PDF from a program that exists only for Linux and needs 700 MB. Choose a way for each.

### Solution

- (a) An edge function. No data is needed, only the country of the request, and it runs before the page is loaded.
- (b) A container that runs all the time with at least two copies. A start of 40 seconds and a large memory do not fit functions.
- (c) A function behind a queue. It is short, starts from an event and can wait.
- (d) A serverless container, or a function that is packed as a container image if the platform allows this size. The start is slow because of the size, so it runs behind a queue and nobody waits for it directly.

### Key points

- First ask whether a ready service does the work without code.
- Edge functions suit small decisions near the user and not many database calls.
- The tie to a provider lies in events and services, less in the code.
- Move old applications in pieces behind a gateway, beginning with low risk.

### Questions

Question: When do you choose a serverless container and not a function?
Answer: When it is a web app with several routes, when it needs special programs or longer requests, or when many requests can share one instance because they mostly wait. It is also easier to run locally and to move. For short reactions to single events, a function is less work.

Question: Why can an edge function be slower than a function in a region?
Answer: If it needs data from a database in one region, each query travels from the edge to that region and back. With five queries, this adds up to more than the time that the user saves. Code should run near the data unless its answer is cached or needs no data.

Question: How do you limit lock-in with functions?
Answer: I keep the business logic in ordinary modules, make handlers thin, and hide stores and queues behind small interfaces. Infrastructure is code. I still use managed services where they save work, since the cost of avoiding them is certain and the move is not.

Question: How would you move a large old application to serverless?
Answer: Step by step. A gateway in front sends all requests to the old system, and I move one area at a time, beginning with one that has few dependencies, such as mails or reports. I watch each step and can switch the route back. If containers fit an area better, I use those.

## Serverless interview scenarios with full answers
Questions about functions look easy: "What is a cold start?" The second question is the real one: "And how would you find out whether it is your problem?" An interviewer wants to see that you know what happens when things fail, when much happens at once, and when the bill arrives.

### Say it in one sentence

Practice these aloud, without notes:

| Term | One sentence |
|---|---|
| Cold start | the extra time for creating an instance when none is free |
| Concurrency | calls in progress at the same moment, rate times duration |
| At least once | every event arrives, some more than once |
| Idempotent | a second run changes nothing |
| Dead-letter queue | where events wait after too many failures |
| Visibility timeout | how long a message is hidden while somebody works on it |
| Saga | steps with opposite steps in place of one transaction |
| Fan-out | one event starts many pieces of work |
| Backpressure | a full system slows down those who send |

### How to answer a design question

1. Ask who waits for the result, how many events come and how unevenly, what may be lost, and what happens if something runs twice.
2. Calculate the concurrency. It decides half of the design.
3. Draw the path of one event, and at each arrow say: "If this fails, then ...".
4. Name the weakest part behind the functions, and protect it.
5. Say when you would **not** use functions here.

```python
import math

per_day = 3_000_000
peak = per_day / 86_400 * 8
seconds = 0.25

at_once = math.ceil(peak * seconds)
print(round(peak), "per second at the peak")
print(at_once, "at once")
print(math.ceil(peak * 2.0), "at once if the database gets slow")
```

Output:
```text
278 per second at the peak
70 at once
556 at once if the database gets slow
```

Three million events per day sounds large. It is 70 calls at once. But the last line shows where you must set a limit.

### Mistakes in interviews

- "It scales infinitely." There are account limits, limits on the speed of growth, and a database.
- "Serverless is cheaper." It depends on how busy it is.
- Speaking only of the good case. Say by yourself what happens with repeats and lost events.
- Using a function for everything, also where a rule of the file store or the gateway is enough.

Have one story ready from your own work or a practice project: which fault you had, how you found it, and what you changed. The receipt service of this course is a good base. Build it, stop its database on purpose, and watch the queue.

### Exercise

Scenario 1. A bank's partner sends 200,000 transactions as **one file** each night at 1:00. Each must be checked by a service that allows 100 calls per second. The result must be ready at 6:00. Design it.

### Solution

First calculate: 200,000 at 100 per second are 2,000 seconds, about 34 minutes. So there is enough time, even with a repeat.

The file lands in a file store, and its event starts a **workflow**. Step one checks the file: size, format, number of lines, checksum, and whether this file was handled before. Step two reads it in a stream and writes one message per 50 transactions to a queue. Reading in a stream keeps memory small. Workers take messages with a rate limiter at 90 calls per second, so that some room is left. A maximum of instances alone would not hold the rate. Each result is stored under the transaction ID, so repeats do no harm. Step three waits until all parts are marked as done, compares count and sum with the file, and writes the report.

Alarms: file missing at 1:30, not finished at 4:00, any dead letter. At 4:00 there is still time for a person to act. The check at the end matters most: without it, nobody would notice 50 missing transactions.

### Exercise

Scenario 2. "Our API on functions is fast on average, but the support gets complaints each morning at nine." What do you ask, and what do you suspect?

### Solution

I look at the 99th percentile by hour, the number of cold starts and the concurrency around nine. Probably the traffic rises quickly at nine, many new instances start at the same moment, and these users wait. The average hides it.

To prove it, I compare the duration of calls with and without a cold start. If this is the reason: first make the start short (smaller package, heavy libraries later, more memory), then keep a number of warm instances by schedule from 8:45 to 10:00. If the slow calls are **not** cold starts, I look at the database at nine: a nightly job that is still running, or an empty cache in the morning, gives the same complaint and needs another repair.

### Exercise

Scenario 3. Your function sends a "thank you" mail for each new order. Yesterday 4,000 customers got it between two and six times. The code did not change. Explain what could have happened, and what you do today, this week and in general.

### Solution

Something made the function slow or made it fail **after** sending. For example, the mail service answered slowly, the run went over its time limit, and the queue delivered the message again. Between two and six times fits a limit of deliveries.

**Today**: set the maximum of instances of this function to 0, so that no more mails go out. The queue keeps the messages. Look at durations and errors since yesterday. **This week**: before sending, write the mark "thank-you for order X" in one atomic step, and check it. Give the call to the mail service its own time limit. Set the visibility timeout well above the function's limit. Pass an idempotency key, if the mail service knows one. **In general**: a test in each project that sends every event twice, and an alarm if the number of mails is much larger than the number of orders. Such a comparison of two numbers would have rung after ten minutes.

There remains one honest point: between "mark written" and "mail sent", a crash can lose a mail. For a thank-you mail, none is better than six. For an invoice, I would decide the other way and send again.

### Exercise

Scenario 4. A colleague says: "We have 140 functions, nobody has an overview, and every change is painful. Serverless was a mistake." What do you answer?

### Solution

I would first ask where it hurts, since the number itself is not the fault. Usually I find three things. Functions that call each other in chains: they belong together in one function or in a workflow. Functions that share one table, so that each change touches many: they belong to one unit with one owner. And no common way of building, logging and releasing: a template for all helps at once.

So I would group the 140 by business area, perhaps into eight units with their own repository part, data and alarms. Then I would join tiny functions that always change together. A few that are busy all day may be better as one container. This is work of weeks and not a rewrite. Whether serverless was a mistake is shown by numbers: how long does a change take, how many incidents are there, what does it cost, compared with the other way for this load.

### Key points

- Calculate the concurrency and the time needed before you draw anything.
- At each step, say what happens on failure and on a repeat.
- Compare two independent numbers at the end of each process.
- Be ready to say when functions are the wrong tool.

### Questions

Question: What are the first three things you ask when somebody wants a serverless design?
Answer: Whether a person waits for the result, how many events come at the peak and how long each takes, and what happens if an event is lost or handled twice. From this follow synchronous or queued work, the concurrency with its limits, and how much care idempotency needs.

Question: How would you explain at-least-once delivery to a new colleague?
Answer: The queue keeps a message until we confirm it. If our confirmation is lost or late, it cannot know whether we did the work, so it sends the message again. The other choice would be to lose messages. So we write each handler in such a way that a second run changes nothing.

Question: Name two situations in which you would advise against functions.
Answer: A service with high load around the clock, where a container is well used and costs less. And work with long runs, large memory or lasting connections, such as a chat server or a search index in memory. I would also hesitate if the team has no automatic deployment and no tracing yet.

Question: What is the most important number to watch in a system with queues, and why?
Answer: The age of the oldest message. It shows directly how long users or partners wait and whether the workers keep up, whatever the reason: too few instances, a slow database or a failing message. The number of messages alone can be large and harmless, or small and stuck.
