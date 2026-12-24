---
title: Interview practice
level: advanced
---

## A full interview, step by step
You have now seen the parts and many designs. This lesson shows how it sounds in a real talk. The task: "Design a service where people save places and get a list of the best cafes near them." Read the words of the candidate and the reason behind them.

### Minutes 0 to 6: scope

"I would like to check the scope. Users search for cafes near a point, open the page of a cafe, and write a review with one to five stars. Do owners edit their data too? Fine, but rarely. I leave out orders and photos. Is that right?"

"For the qualities: search should take under 200 milliseconds. A new review may show up in the ranking some minutes later. A cafe that has just closed may appear for a while. So availability is more important than exact data here. I assume 20 million daily users and 50 million places in the world. Does this fit?"

The candidate has named functions, what is out, and which data may be old. This permission makes the design simple later.

### Minutes 6 to 10: numbers

"20 million users with 5 searches are 100 million a day, about 1,200 per second, 4,000 at peak. Reviews: 1 in 20 users writes one per day, 1 million, so 12 per second. Reads win by a factor of 100. 50 million places with 1 KB are 50 GB. That fits in memory on a few machines. So I need fast reads with copies, but no sharding for writes."

The numbers end in a sentence that begins with "so".

### Minutes 10 to 15: API and data

```text
GET  /places?lat=..&lon=..&radius=2000&min_rating=4&cursor=..
GET  /places/{id}
POST /places/{id}/reviews   (with an idempotency key)

places:  place_id (key), name, lat, lon, cell, rating_sum, rating_count
reviews: place_id (partition), created_at + review_id (sort), user_id, stars
         unique (place_id, user_id)
```

"One review per user and place, so I put a unique rule on that pair. I store the sum and the count, not the average, because then each new review is a simple addition."

### Minutes 15 to 25: the drawing

```text
app -> CDN -> load balancer -> search service -> geo index (memory, copies)
                    |                                 ^
                    |                                 | changes
                    +-> place service -> cache -> database -> stream
                                                      |
                                                      +-> rating job
```

"The search service asks an index in memory that divides the map into cells. The index is a copy, fed by a stream of changes from the database. The place page uses a cache. Reviews go to the database, and a job updates the sums every minute. I would now look closer at the search, because it has nearly all the traffic. Is that fine for you?"

### Minutes 25 to 40: depth

Interviewer: "How do you find places within 2 kilometers?"

"I give each place a cell id. I take the cells that the circle touches, collect their places, calculate the exact distance and filter. In a dense city, a cell of 1 kilometer can have thousands of places, and in the desert none. So I use cells of different sizes: divide a cell when it has more than 200 places. Another choice is an index for geometry in the database. That is simpler to operate, and 4,000 searches per second would then need several read copies. I choose the index in memory because the data is small and changes rarely, and because ranking by rating and distance needs many candidates."

Interviewer: "One cafe becomes famous on television. What happens?"

"Its page gets a very hot key. The place service keeps it in local memory for a few seconds. The reviews also come in fast, but the sum is updated by the job in one step per minute, so the row is not a problem."

### Minutes 40 to 45: the end

"The weak points I see: if the stream stops, the search index gets old, so I would raise an alarm on its age. If a search server dies, others have the full index. Fake reviews are not handled, and I would add limits per account and a check job. With more time, I would speak about personal ranking."

### What made it good

- The candidate led the talk and asked for agreement at each border.
- Each number was used.
- Each choice came with another option and a reason from the requirements.
- Weak points were named without being asked.

### Exercise

Change one requirement: the service must also show how many people are in the cafe right now, sent by a small counter at the door every 30 seconds. Which parts of the design change?

### Solution

2 million cafes with a counter would send 67,000 updates per second. This must not go into the main database, and it must not cause changes in the search index. Send the values through a stream into a key-value store in memory with a time limit of two minutes, so that a dead counter disappears by itself. The place page and the search result read this value by id and add it at the end. Say what is lost if the store fails: only this number is missing, and everything else works.

### Key points

- Lead the talk: say the plan, ask for agreement, and name the next step.
- End each calculation with a decision.
- Give two options and a reason for each important choice.
- Name the weak points of your design yourself.

### Questions

Question: How do you show seniority in a system design interview?
Answer: By leading the discussion, by choosing the two parts that matter most, and by giving trade-offs that come from the requirements and from running real systems: how it fails, how it is released, what it costs, and how you would notice a problem.

Question: What do you do if you have never used the technology that the interviewer mentions?
Answer: I say so and ask for its main property, or reason from what I need: for example a log that several readers can replay. Then I continue with this property. Honest reasoning is better than wrong details.

Question: The interviewer is silent. How do you know that you are on the right way?
Answer: I stop after each step, sum it up in one sentence, and ask a concrete question: "Shall I go deeper into the index, or do you want to hear about writing reviews?" This gives them an easy way to steer.

## Trade-off questions and short scenarios
Besides full designs, interviewers ask short questions to see if you understand reasons. This lesson trains the form of a good answer, gives a map from symptoms to tools, and lists tricky cases.

### The form of a good answer

"It depends" is only the first half. Say on what it depends, and then decide for the case at hand:

"It depends on whether several teams must read the same event. Here only the invoice service needs it, so I take a queue. If analytics joins later, I would change to a log."

### From a sign to a tool

| Sign | First idea | Then |
|---|---|---|
| Slow query, large table | index, look at the plan | cache, copy for reading |
| Database busy with reads | cache | read replicas |
| Database busy with writes | batching, fewer indexes | sharding |
| Users far away | CDN | second region |
| Slow request with several steps | parallel calls | queue for what can wait |
| Peaks | queue, autoscaling | shedding load |
| Double actions | idempotency key | unique rule in the database |
| Two people, one thing | conditional update | one owner per item |
| One part slows all | timeout, breaker | separate pools |
| Old data after a write | read from the leader | version in the request |

The order in the table is important. The first idea is cheap and can be done today. Many candidates jump to the second.

### Tricky cases

**Two correct parts can be wrong together.** A read replica plus a cache: after a write you delete the cache entry, the next reader misses, reads from a replica that is behind, and stores the old value for an hour. Fill the cache from the leader, or delete a second time after a short wait, or store versions.

**An average hides the problem.** "Our servers are 40% busy, but requests are slow." The load can be uneven, one shard can be hot, or threads can wait for a dependency and use no processor at all.

**The retry that kills.** A service comes back after an outage and falls again at once, because all clients repeat their waiting requests. It needs growing random pauses, a limit on waiting work, and slow admission of traffic.

**Unique across shards.** A unique rule works only inside one shard. For a second unique value you need a separate table whose shard key is this value.

**More copies, less availability.** If each write needs all three copies, the write path is available only when all three are. With a majority of two, one may fail.

You can check this last claim with numbers:

```python
from itertools import product


def available(part, copies, needed):
    total = 0
    for state in product([True, False], repeat=copies):
        if sum(state) >= needed:
            chance = 1
            for works in state:
                chance *= part if works else 1 - part
            total += chance
    return total


for needed in (3, 2, 1):
    print(f"needs {needed} of 3: {available(0.99, 3, needed):.4%}")
```

Output:
```text
needs 3 of 3: 97.0299%
needs 2 of 3: 99.9702%
needs 1 of 3: 99.9999%
```

One machine with 99% is better for writes than three that must all confirm.

### Quick comparisons to know

- **Queue or log**: single jobs, or facts for many readers with replay.
- **Push or pull for feeds**: cheap reading, or cheap writing.
- **SQL or wide column**: rules and new questions, or huge writes with known questions.
- **Strong or eventual**: a mistake costs money, or a short difference hurts nobody.
- **Synchronous or asynchronous copy**: no loss, or fast writes.
- **WebSocket or SSE**: both sides talk, or only the server.
- **Monolith or services**: few people, or many teams with clear borders.

### Before the interview

Practice aloud with a clock and paper, not only by reading. Take one design from this course, close the text, and explain it in 35 minutes. Afterward compare: which requirement did you forget, which number did you not use, which failure did you miss? Three designs done in this way teach more than ten that you only read.

> Prepare one real system that you have worked on. Be ready to draw it in two minutes, and to say what you would do differently today and why.

### Exercise

Answer in three or four sentences: "Your order service has become slow every day at noon. The database shows 95% processor use. What do you do, in which order?"

### Solution

First I look which queries use the time at noon, because one missing index is the most common reason, and fixing it takes an hour. Then I check whether reads can go to a cache or to a read replica, and whether something unneeded, such as a report, runs at noon and can move to the night. If writes are the load, I group them or put work that can wait into a queue. Only if the measured growth shows that one machine will not be enough, I would plan a larger machine now and sharding as a project, and I would say what sharding will make harder.

### Key points

- Answer with "it depends on X, and here X is Y, so I choose Z".
- Try the cheap step first: look at the plan, add an index, move work, then cache, copy and divide.
- Combine parts with care. A cache filled from a slow replica keeps old data.
- Requiring all copies lowers availability, and a majority raises it.
- Practice aloud and against the clock.

### Questions

Question: A write deletes the cache entry, and yet the old value stays in the cache for an hour. How is this possible with read replicas?
Answer: After the delete, a reader missed and read from a replica that had not yet received the write. It stored this old value with the normal time limit. Fill the cache from the leader after a write, delete again after the usual lag, or refuse values with an older version.

Question: Servers are only 40% busy, but requests take seconds. Name three possible reasons.
Answer: Threads may wait for a slow dependency or a full connection pool, which uses no processor. One shard or one server may be overloaded while the average looks fine. Or requests wait for a lock on one hot row. Traces of slow requests show which one it is.

Question: You need to design a like button for posts with millions of likes per hour. What are the main points?
Answer: A unique rule on user and post makes a repeated like harmless. The number is not updated for each like. Events go into a stream, and a job adds them up and writes one change per post and second. The user sees the own like at once, and the total may be some seconds old.

Question: When is it right to accept data loss?
Answer: When the value is small and the cost of safety is high, for example single metric values, typing indicators or view counts. Say it openly as a decision with the product owner, and state how much may be lost. It is never right for orders, payments or messages that were confirmed.

Question: What would you do differently if the same system had to serve only 100 users inside one company?
Answer: I would take one application server and one database with backups and perhaps a second machine for failover, no queue and no cache until a need shows up. The effort would go into rights, simple operation and correct functions. The smaller design is the better one when the numbers are small.
