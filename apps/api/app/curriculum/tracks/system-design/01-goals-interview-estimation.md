---
title: Goals, the interview and rough numbers
level: basic
---

## What a system design must achieve
A program on your laptop serves one person. The same program on the internet may serve ten thousand people at once, run for years, and must survive broken disks, bad releases and cut cables. **System design** is the work of choosing the parts (servers, databases, caches, queues), giving each a job, and connecting them so that the whole meets its goals. There is rarely one right answer. There are choices, and each has a price.

### Two kinds of requirements

**Functional requirements** say what the system does: a user can post a photo, follow a person, search for a name. **Nonfunctional requirements** say how well it must do that. The second kind decides the design. A photo site for fifty friends and one for fifty million people can have the same functions and share almost no architecture.

| Quality | The question it answers |
|---|---|
| Latency | How long does one request take? |
| Throughput | How many requests per second can it handle? |
| Availability | What part of the time does it answer correctly? |
| Durability | Can saved data be lost? |
| Consistency | Does every reader see the newest write? |
| Scalability | What happens when load grows ten times? |
| Security | Who can read or change what? |
| Maintainability | Can a new team member change it safely? |
| Cost | What do we pay per user or per request? |

You cannot have the best of all of them. Copying data to another continent before you confirm a write protects it, and makes each write slower. Keeping old answers in a cache makes reads fast, and sometimes wrong. So a design begins with a ranking: which qualities matter most for this product?

### Latency and percentiles

**Latency** is the time from sending a request to getting the answer. It is different for each request, so you need a summary, and the average is a bad one. If 98 requests take 20 milliseconds and two take 3 seconds, the average is about 80 milliseconds, and no real user had that experience.

Use **percentiles**. The p50, or median, is the time that half of the requests stay under. The p99 is the time that 99 of 100 requests stay under. It shows what your unlucky users see.

```python
def percentile(values, percent):
    ordered = sorted(values)
    rank = -(-len(ordered) * percent // 100)
    return ordered[rank - 1]


times = [20] * 90 + [45] * 8 + [3000] * 2
print("average", sum(times) / len(times))
for percent in (50, 95, 99):
    print(f"p{percent}", percentile(times, percent))
```

Output:
```text
average 81.6
p50 20
p95 45
p99 3000
```

The slow tail matters more than it seems. A page that calls 50 services and waits for all of them is slow when any one of them is slow. If each call is slow in 1 of 100 cases, the chance that at least one of 50 is slow is 1 - 0.99^50, which is about 39%. So rare slowness inside becomes common slowness outside.

### Throughput is something else

**Throughput** is the work done per unit of time, such as requests per second. A system can have good throughput and bad latency, like a ship with many containers. Processing records in groups of 1,000 usually raises throughput, because fixed costs are shared, and it raises the latency of each single record, because it waits for its group.

Load and latency are connected. While a server is half busy, requests rarely wait. When it is close to 100% busy, each short peak creates a line, and waiting time grows very quickly. That is why teams run servers at perhaps 50 to 70% of what they can do and keep the rest for peaks and for the failure of a neighbor.

### Scale means a kind of growth

"Does it scale?" is not a yes or no question. Ask what grows: users, data size, the number of followers of one account, or requests in a peak minute. A design that handles many small customers can fail with one very large one. Name the growth that you expect, find the part that reaches its limit first, and fix that part. That part is the **bottleneck**. Making anything else faster changes nothing.

> Start with the simplest design that meets the numbers. One application server and one database serve many real products well. Extra parts bring extra ways to fail, so each one must solve a problem that you can name.

### Exercise

For each product, name the two qualities that matter most, and one that you would give up a little: a system that moves money between accounts, a counter of views below a video, and a chat for hospital staff.

### Solution

- Money: durability and consistency come first. A transfer may take a second longer, so give up some latency.
- View counter: availability and low cost come first. The number may be a minute old, so give up consistency.
- Hospital chat: availability and security come first. A higher cost per user is acceptable.

The point is not the exact words but the reason. You choose from what happens to people when that quality fails.

### Key points

- Functional requirements say what the system does, and nonfunctional ones decide its shape.
- Describe latency with p50, p95 and p99, not with an average.
- Latency is time per request, and throughput is work per time. Batching improves the second and hurts the first.
- Find the bottleneck first, because work on any other part changes nothing.

### Questions

Question: Why is the average response time a poor measure?
Answer: A few very slow requests can hide in it, or pull it up to a value that no user saw. Percentiles such as p50 and p99 show both the typical request and the slow tail, and the tail is where users complain.

Question: A page calls 100 internal services in parallel, and each is slow in 1% of calls. What does the user see?
Answer: The page waits for the slowest call, so it is slow whenever at least one call is slow. The chance is 1 - 0.99^100, about 63%, so most page views are slow. You reduce the number of calls, use timeouts with a partial answer, or fix the tail of the services.

Question: What is the difference between functional and nonfunctional requirements?
Answer: Functional requirements describe what the user can do, such as sending a message. Nonfunctional ones describe how well it works, such as delivery within one second for ten million users with 99.9% availability. The nonfunctional ones usually decide the architecture.

Question: Can a system have high throughput and high latency at the same time?
Answer: Yes. A nightly job that processes a billion records in large groups has high throughput, but each record may wait hours. Batching is the usual reason for this combination.

## Running a design interview in forty-five minutes
The interviewer says "design a photo sharing service" and waits. The task is unclear on purpose. They want to see how you turn a vague wish into a working plan, how you use numbers, and how you talk about trade-offs. A perfect drawing in silence scores worse than a clear path with good reasons.

### A plan for the time

| Minutes | Step | What you leave on the board |
|---|---|---|
| 0 to 6 | Requirements | 3 to 5 functions, 3 or 4 qualities, what is out |
| 6 to 10 | Rough numbers | requests per second, storage, ratio of reads |
| 10 to 15 | API and data | main calls, main tables with keys |
| 15 to 25 | High-level design | boxes and arrows for each function |
| 25 to 40 | Deep dives | two or three hard parts |
| 40 to 45 | Review | failures, bottlenecks, next steps |

Say this plan aloud at the start. The interviewer can then send you where they want to go, and you will not spend twenty minutes on a login page.

### Step 1: ask questions that change the design

Good questions have answers that lead to different systems.

- Who uses it, and how many are active each day?
- Do people read much more often than they write?
- How old may the data be that a reader sees?
- What must never happen? Lost messages? Selling one seat twice?
- Is it one country or the whole world?

Bad questions are those whose answer changes nothing, such as the color of a button. After four or five questions, write the scope: "I will do upload, follow and feed. I leave out comments and ads. Is that fine?" If the interviewer gives no number, propose one: "I assume ten million daily users. Correct me if you have another number in mind."

### Step 2: numbers, but only useful ones

Calculate peak requests per second and storage for a few years. Then say what the result means: "300 writes per second fits one database. 100,000 reads per second does not, so I need caching or copies." A number without such a sentence is wasted time. The next lesson shows how.

### Step 3: API and data model

Write the three to five main calls with their inputs and outputs. Then write the main entities with their keys and the questions that you ask of the data. This is quick, and it stops misunderstandings, because it forces you to say what a "feed" really contains.

### Step 4: draw the simple version first

Take one function and draw the path of its request from the client to the storage and back. Then do the next one. Every box must have a job.

```text
client -> load balancer -> app servers -> database
                               |
                               +--------> object storage (photos)
```

Say what happens on each arrow. This version may be too weak for the numbers. That is fine, because now you improve it and explain why.

### Step 5: go deep where it is hard

Every classic question has one or two hard parts: the feed of a person who follows 5,000 accounts, two people buying one seat, finding drivers near a point. Offer a choice: "The hard parts are building the feed and serving images fast. I would start with the feed. Is that fine?" Then compare at least two solutions, choose one, and say what you pay for it.

A useful pattern for each decision has four parts: the problem, option A and option B, the choice with a reason that comes from the requirements, and the cost of this choice.

### Step 6: attack your own design

Before the interviewer does it, ask what happens when a server dies, when the cache is empty, when traffic grows ten times, and when a message arrives twice. Name what you would measure. End with what you would build next if you had more time.

### Common ways to fail

- Starting to draw before the requirements are clear.
- Putting product names on the board without the reason. "A log that keeps events so that several readers can process them again" is better than a brand.
- Adding every part you know: microservices, sharding and streams for 50 requests per second.
- Talking for ten minutes without a pause. Stop after each step and check that the interviewer is with you.
- Defending a choice after the interviewer shows a problem. A hint is help. Change the design and say why.

If you do not know something, say so and reason: "I have not used this kind of store, but I need fast range reads by time, so I would look for one that sorts by key."

### Exercise

You are asked to "design a library for company documents". Write four questions whose answers would change your design, and say how.

### Solution

- How large are the files? Large files go to object storage with direct upload, small texts can live in a database.
- Do people search inside the text? If yes, you need text extraction and a search index.
- Who may see what? Rights per document mean that search results must also be filtered by rights.
- Must old versions be kept? If yes, versions are never overwritten, and the metadata points to the current one.

Each answer adds or removes a part. That is the test for a good question.

### Key points

- Agree on scope and qualities before you draw anything.
- Turn every number into a decision.
- Draw the simplest version that works, then improve the part that breaks first.
- For each decision, name two options, your choice, the reason and the cost.
- Look for failures in your own design before you are asked.

### Questions

Question: The interviewer says only "design a chat app". What do you do first?
Answer: I ask for the scope and the main qualities: one-to-one or groups, history on several devices, how many daily users, and whether messages may ever be lost. Then I write down three to five functions, say what I leave out, and ask for agreement. Only then do I estimate and draw.

Question: How do you decide which part to discuss in depth?
Answer: I look for the part where the simple design breaks for the given numbers or where a mistake would hurt most, such as double booking. I name two such parts and let the interviewer choose, because they may have one in mind.

Question: What do you do when the interviewer points out a flaw?
Answer: I repeat the problem to show that I understood it, say which requirement it breaks, and compare one or two fixes. Then I change the drawing. Changing your mind for a good reason is a good sign, not a weakness.

Question: Why should you not start with the most scalable architecture you know?
Answer: Each extra part costs money, time and new failures, and the numbers may not need it. Starting simple shows that you can find the first bottleneck and justify each addition.

## Estimating traffic, storage and bandwidth
You must decide if one database is enough or if you need twenty. You cannot measure a system that does not exist, so you estimate. The result only has to be right within a factor of two or three. Such an estimate already separates "one machine" from "a hundred machines".

### Numbers to know by heart

| Value | Round number |
|---|---|
| Seconds in a day | 86,400, use 100,000 |
| 1 million requests a day | about 12 per second |
| Thousand, million, billion bytes | KB, MB, GB |
| Read from memory | about 100 nanoseconds |
| Random read from a solid state disk | about 100 microseconds |
| Round trip inside one data center | about 0.5 milliseconds |
| Seek on a spinning disk | about 10 milliseconds |
| Round trip between continents | 100 to 200 milliseconds |

Memory is roughly a thousand times faster than a solid state disk for one small random read. A call to another continent costs as much time as hundreds of calls inside a data center. These relations explain why caches exist and why you put copies near users.

Some rough powers help too. One ordinary application server handles from several hundred to a few thousand simple requests per second. One well-tuned relational database handles several thousand simple queries per second or more. A cache in memory handles on the order of 100,000 small operations per second on one machine. These values depend on hardware and on the work, so say "about", and add that you would measure.

### Step by step

Take a photo service with 20 million daily users. Each views 50 photos and uploads 0.2 photos a day. A photo has 300 KB after compression. The peak is three times the average.

1. Writes per day: 20 million * 0.2 = 4 million, about 46 per second, so about 140 at peak.
2. Reads per day: 20 million * 50 = 1 billion, about 11,600 per second, about 35,000 at peak.
3. New storage per day: 4 million * 300 KB = 1.2 TB. Per year about 440 TB, and three copies make about 1.3 PB.
4. Outgoing data at peak: 35,000 * 300 KB = about 10 GB per second, or 80 gigabits per second.

```python
DAY = 86_400


def estimate(users, views, uploads, size_kb, peak=3, copies=3):
    reads = users * views / DAY
    writes = users * uploads / DAY
    per_day_tb = users * uploads * size_kb / 1e9
    return {
        "reads at peak per s": round(reads * peak),
        "writes at peak per s": round(writes * peak),
        "new TB per day": round(per_day_tb, 2),
        "PB per year with copies": round(per_day_tb * 365 * copies / 1000, 2),
        "peak Gbit per s": round(reads * peak * size_kb * 8 / 1e6),
    }


for name, value in estimate(20_000_000, 50, 0.2, 300).items():
    print(f"{name}: {value}")
```

Output:
```text
reads at peak per s: 34722
writes at peak per s: 139
new TB per day: 1.2
PB per year with copies: 1.31
peak Gbit per s: 83
```

### Turn numbers into decisions

- 140 writes per second is little. One database can store the metadata.
- Reads are 250 times more frequent than writes. Caching will pay off.
- 1.3 PB a year does not belong in a database. Photos go to object storage.
- 80 gigabits per second should not leave from your application servers. Put copies near the users with a content delivery network.

In four sentences, the numbers have chosen the main parts of the design.

### How many servers

**Little's law** connects three values: the average number of requests inside a system equals the arrival rate multiplied by the average time each one stays. With 2,000 requests per second and 50 milliseconds each, 2,000 * 0.05 = 100 requests are in progress at any moment. If one server can work on 20 at once, you need at least 5 servers, and about 8 to keep a reserve for peaks and failures.

The law also shows danger. When a database becomes slow and each request takes 500 milliseconds instead of 50, ten times more requests are in progress, and threads and connections run out, although the traffic did not change.

### Memory for a cache

A common rule is that a small part of the items gets most of the requests. If 20% of the photos viewed in a day get 80% of the views, cache the metadata of those. With 100 million different photos viewed daily and 500 bytes of metadata each, 20% is 20 million * 500 bytes = 10 GB. That fits into the memory of one machine.

> Round early and hard. Use 100,000 seconds per day and say it. Nobody wants to watch you divide by 86,400, and mistakes in the zeros are the real danger. Check the unit at each step.

### Exercise

A chat service has 50 million daily users who send 40 messages each. A message with its metadata has 200 bytes. Estimate average messages per second, storage per day and per year for one copy, and say what this means for the choice of storage.

### Solution

50 million * 40 = 2 billion messages a day. Divided by 100,000 seconds that is 20,000 per second, and perhaps 60,000 at peak. Storage is 2 billion * 200 bytes = 400 GB per day, about 146 TB per year for one copy.

One ordinary database server cannot take 60,000 writes per second together with 146 TB per year. The data must be split over many machines, and the store should be good at writes and at reading a range of messages from one conversation.

### Key points

- One million requests a day is about 12 per second, and peaks are often two to five times the average.
- Estimate reads, writes, storage and bandwidth, and follow each number with a decision.
- Little's law: requests in progress = arrival rate * time per request.
- Memory, disk, data center and continent differ by large factors, and those factors explain caches and copies.

### Questions

Question: How do you get from daily users to requests per second?
Answer: Multiply the users by the actions per user, divide by about 100,000 seconds, and multiply by a peak factor such as three. For example, 10 million users with 20 reads each give about 2,000 reads per second on average and 6,000 at peak.

Question: A service gets 1,000 requests per second and each takes 200 milliseconds. How many are in progress at once?
Answer: By Little's law, 1,000 * 0.2 = 200. If one process can handle 50 at a time, you need at least 4 processes, and more for peaks and failures.

Question: The database slows down, traffic is constant, and suddenly all application threads are busy. Why?
Answer: The number of requests in progress is the arrival rate multiplied by the time each takes. When the time grows ten times, ten times more threads are occupied and waiting. Timeouts and limits on waiting requests keep this from taking down the whole service.

Question: Why is a rough estimate enough in a design discussion?
Answer: Its purpose is to choose between architectures that differ by factors of ten, such as one machine or fifty. An error of a factor of two does not change that choice. Exact capacity comes later from load tests.
