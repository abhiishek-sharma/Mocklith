---
title: Interview preparation
level: advanced
---

## Short questions, limits and traps
A DynamoDB interview nearly always has three parts: short questions about keys and capacity, a table design, and a problem in production. This lesson prepares the first part.

### A first answer

"DynamoDB is a managed key and document store. A hash of the partition key decides where an item lives, and a sort key orders items with the same partition key. I read by key or with a query on one item collection, and I add secondary indexes for other questions. Conditions and transactions protect writes. It scales nearly without limits as long as the load is spread over many key values, so I design from the access patterns."

### Numbers that come up

| Limit | Value |
|---|---|
| size of an item | 400 KB |
| data returned by one query or scan call | 1 MB |
| read unit, write unit | 4 KB, 1 KB |
| one partition | 3,000 read and 1,000 write units per second, about 10 GB |
| indexes for each table | 20 global by default, 5 local |
| item collection with a local index | 10 GB |
| batch get, batch write | 100 items, 25 items |
| transaction | 100 items, 4 MB |
| stream records | 24 hours |
| point in time recovery | up to 35 days |

You do not get the job for the numbers, but a design with an item of 2 MB fails because of them.

### Pairs that are mixed up

| Pair | Difference |
|---|---|
| Query, Scan | one item collection by key; the whole table |
| filter, key condition | after reading; decides what is read |
| GSI, LSI | own keys, eventual; same partition key, can be strong |
| batch, transaction | many independent requests; all or nothing |
| burst, adaptive capacity | unused units of the last minutes; moving units to busy partitions |
| DAX, on-demand | a cache for reads; a way to pay for capacity |
| stream, PITR | events for programs; a way back in time |

### Traps

- "Does `Limit=10` return 10 items?" Up to 10 read items. After a filter it may be fewer or none.
- "Is an empty page the end?" No. Only a missing `LastEvaluatedKey` is.
- "Can I read an index strongly?" Only a local one.
- "Can I change a sort key?" No. Delete and put, in a transaction.
- "Does TTL delete on time?" No, within days.
- "Does a failed condition cost anything?" Yes, write units.
- "Do more indexes make reads of the table slower?" No, but writes become more expensive.

### Calculations

A typical question: 500 reads per second of items with 7 KB, eventually consistent, and 100 writes per second of 2.5 KB. How many units?

```python
from math import ceil

reads = 500 * ceil(7 / 4) / 2
writes = 100 * ceil(2.5)
print("read units:", reads)
print("write units:", writes)
print("in transactions:", 500 * ceil(7 / 4) * 2, writes * 2)
```

Output:
```text
read units: 500.0
write units: 300
in transactions: 2000 600
```

Round up for each item first, then multiply, then halve for eventual reads. Say the steps aloud.

### Exercise

Correct this statement of a colleague: "We have an index on `status`, so listing open tickets is cheap. If one status gets too large, DynamoDB splits it, so there is no problem."

### Solution

Reading open tickets through the index reads only those, so that part is right, if the condition is on the key. But all new tickets write to the one key value "open", and each change of status causes two writes in the index. At high load this key value is hot. Splitting takes time and does not help when all new entries go to the same end of the sort key. And if the index is throttled, writes to the table are refused. A sparse index with the team or a computed suffix as partition key is better.

### Key points

- Know the limits that shape a design: 400 KB, 1 MB, 1,000 and 3,000 units.
- Round up for each item, multiply, then halve for eventual reads.
- A filter never saves capacity, and an empty page is not the end.

### Questions

Question: Explain how DynamoDB finds an item among billions in a few milliseconds.
Answer: It hashes the partition key, and the hash gives the partition that stores the item. A request router knows which server holds that partition. Inside, items are sorted by the sort key, so the item is found with a few steps. No other partition is touched, so the size of the table does not matter.

Question: What is the difference between DynamoDB and Cassandra?
Answer: Both hash a partition key and sort within it, so the data design is similar. DynamoDB is a service of one cloud with limits on items and calls, and it offers conditions, transactions and streams without any servers to run. Cassandra is run by you or a provider, works anywhere, and lets you choose a consistency level for each request.

Question: How do you page through results for a website?
Answer: I return the LastEvaluatedKey to the browser in an encoded and signed form, and the next request sends it as ExclusiveStartKey. There is no jump to page 50. If the pages show filtered results, I read on until the page is full.

Question: What happens to the table when a GSI has too little write capacity?
Answer: DynamoDB cannot copy the changes fast enough and throttles writes to the table itself. So an index needs as much write capacity as it receives, and a partition key with even use.

## Design and incident scenarios
For the second and third part of the interview you need a method and some practice. Work on each task alone for ten minutes, on paper, before you read the solution.

### The method for designs

1. List the access patterns and ask which are the most frequent.
2. Ask for the size of an item, the number of items and the peak load.
3. Name the item kinds with PK and SK, then the indexes.
4. Go through the list and say for each pattern which key condition answers it.
5. Check for hot keys: which value gets the most writes in one second?
6. Say how the writes stay correct: conditions, transactions, idempotency.
7. Say how old data goes away, and how reports get their data.

### Exercise

"Design a URL shortener with DynamoDB. 100 million links, 20,000 redirects per second, statistics for each link."

### Solution

The main pattern is `code` to `target`, so the table `links` has the partition key `code`. Creating uses `attribute_not_exists(code)`, and if the random code is taken, the program tries another one. Reads can be eventually consistent. A few links get most of the traffic. One item under 4 KB can take about 6,000 eventual reads per second on its partition, so I cache links for some seconds in the service or at the edge of the network. Links nearly never change, so this is safe.

"Links of a user" needs an index with `owner_id` and `created_at`. For statistics I do not raise a counter in the item at each redirect. That would be a hot item, and it would slow down the redirect. The redirect writes an event to a stream service, and a consumer adds up the clicks for each link and hour and writes `PK = STATS#code, SK = 2026-03-01T10`. Expired links use TTL, and the redirect checks the time itself.

### Exercise

"Design a leaderboard: the 10 best players of today, 5 million players."

### Solution

An index with the day as partition key and the score as a number in the sort key gives the best ten with one query, read backward. But all score changes of the day go to one partition key value, so writes get hot. I spread them over 20 shards with `day#n` computed from the player id. The reader asks 20 shards for their best 10 and merges 200 entries. As thousands of users look at the same list, I store the result for a few seconds in a cache. The score changes only if the new one is higher, with the condition `score < :new`.

"What is my rank?" is not a good question for DynamoDB, since it would count all better players. For exact ranks I would use a sorted set in Redis, with DynamoDB as the safe storage behind it. Or show a rough rank such as "top 5 percent" from a table of score ranges that a job computes.

### Exercise

"Our nightly import writes 10 million items, and during that time the shop's requests are throttled." What do you do?

### Solution

First I look at which table and index are throttled. The import probably writes in key order, so it hits one partition after another at full speed, or it uses up the provisioned units. As quick help I limit the rate of the import to a part of the capacity and mix the order of the items. In the longer run: write only items that changed, by comparing a hash of the content, put the import into its own table and switch a pointer when it is complete, or use import from S3 for the new table. I also check whether each index is needed, since each one multiplies the writes.

### Exercise

"Sometimes a customer is charged twice." The service writes a payment item and then calls the payment provider. What do you check?

### Solution

I look for repeats: the browser, the API gateway, the queue or the SDK may send a request again after a timeout. I would see two payment items for one order, or one item with two calls to the provider. The fix has three parts. The payment item has the key of the order and an attempt, and it is created with `attribute_not_exists`. Its state changes only with conditions, from `new` to `sent` to `paid`. And the call to the provider carries the same idempotency key at every attempt, so that the provider itself refuses the second charge. If the service crashes after the call, a job looks for items that stay in `sent`, and asks the provider for the result before it tries again.

### A story of your own

The gym project gives you one. You found that a member who repeats a request got "class is full" when they already had a place, since two conditions failed at the same time. You changed the order of the checks and added a test with twenty threads. Say what you measured and what you would do at a hundred times the load.

### Key points

- Patterns, sizes, keys, check of each pattern, hot keys, correct writes, end of data: use this order.
- Move counting and statistics out of the request into a stream.
- For doubled actions, look for repeats and make each step safe to repeat.
- Say when another tool fits better, such as a sorted set for ranks.

### Questions

Question: You inherit a table where the app scans 2 million items for each search. How do you improve it without stopping the service?
Answer: I log what the searches look for and find the two or three real patterns. I add a global index for each, which is built in the background, fill missing key attributes with a slow parallel job, switch the reads one by one, and compare results. Free text search goes to a search engine fed by the stream. At the end, I remove the right to scan from the role.

Question: How would you store chat messages in DynamoDB?
Answer: Partition key is the room, sort key is the time with a message id, read backward with a limit. A very active room is a hot key, so I add a time bucket or a number to its key if needed. Old messages expire with TTL. Unread counts come from a last read position for each member.

Question: A query works in the console but the program gets fewer items. Why?
Answer: Most likely the program reads one page and ignores LastEvaluatedKey, or it uses Limit together with a filter. It could also read an index that is a moment behind, or have a condition with another date format. I log the count, the scanned count and the last key.

Question: How do you move from one table design to another in production?
Answer: Write to both designs, best through one library function. Copy old items with a parallel scan and conditions, so that newer data is not overwritten. Compare samples from both, switch the reads with a flag, watch errors and units, and remove the old table after some time with a final backup.

Question: When would you advise against DynamoDB in a design interview?
Answer: When the interviewer describes flexible searches, reports, many relations or strict rules over several entities, and the data fits on one server. I would then propose a relational database, and DynamoDB only for a part with simple keys and high load, such as sessions.
