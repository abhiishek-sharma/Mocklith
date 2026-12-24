---
title: Scale, events and operations
level: advanced
---

## Capacity, partitions and throttling
A table that uses a tenth of its capacity still refuses requests. To explain this, you must know that capacity is not one shared pool.

### Two ways to pay for capacity

| Property | On-demand | Provisioned |
|---|---|---|
| you set | nothing, or an upper limit | read and write units per second |
| fits | new, uneven or unknown load | steady load that you know |
| risk | cost grows with every request | throttling when the setting is too low |
| scaling | automatic | auto scaling follows with a delay of minutes |

Start with on-demand. When the load has been steady for some weeks, compare what provisioned capacity with auto scaling would cost. With **auto scaling** you give a minimum, a maximum and a target, such as 70 percent use. It reacts to alarms, so it does not help against a peak that comes within seconds. For a known event, raise the capacity before.

On-demand is not without limits. A new table can serve a few thousand writes per second at once, and after that it grows with the traffic: up to double the last peak without delay. For a large start, warm the table up in advance by setting its **warm throughput**.

### Partitions

Items are stored in partitions of about 10 GB. Each partition can serve at most 3,000 read units and 1,000 write units per second. DynamoDB adds partitions when data or traffic grows. If one partition key value gets most of the traffic, its partition reaches this limit while the others are idle. This is a **hot partition**.

DynamoDB helps in three ways. Unused capacity of the last five minutes can be used for short peaks (**burst capacity**). Capacity moves to busy partitions (**adaptive capacity**). And a partition with lasting heavy traffic can be split, even between items with the same partition key. But one single item can never be split, and a sort key that always grows, such as the time, sends all new writes to the same end.

### Write sharding

When one key value is too busy, spread it over several. Add a number that you compute from something in the item:

```python
from collections import Counter
from zlib import crc32

SHARDS = 4


def write_key(day, event_id):
    return f"{day}#{crc32(event_id.encode()) % SHARDS}"


def read_keys(day):
    return [f"{day}#{n}" for n in range(SHARDS)]


used = Counter(write_key("2026-03-01", f"event-{n}") for n in range(1000))
print(read_keys("2026-03-01"))
print("largest share below 30 percent:", max(used.values()) < 300)
```

Output:
```text
['2026-03-01#0', '2026-03-01#1', '2026-03-01#2', '2026-03-01#3']
largest share below 30 percent: True
```

Writers now have four times the limit. A reader must send four queries in parallel and merge the results by sort key. So use as few shards as needed. For a busy counter, use several counter items and add them when reading.

### Hot reads

If one item is read ten thousand times per second, sharding does not fit. Put a cache in front: in your program for some seconds, in Redis, or with **DAX**, a cache made for DynamoDB that has the same API. DAX answers in microseconds and writes through to the table. It serves eventually consistent reads only, and runs on nodes in your network that you pay for by the hour. Changes that bypass DAX appear there only after the entry has expired.

### What to do when throttled

`ProvisionedThroughputExceededException` and `ThrottlingException` mean "try again later". The SDK does this by itself a few times with **exponential backoff and jitter**: each pause is longer, with a random part, so that clients do not all return at the same moment. If errors still reach your code:

1. Look at the metrics of the table **and of each index**. An index can be the narrow place.
2. Turn on **CloudWatch Contributor Insights** for the table. It lists the most used keys.
3. One hot key: change the key design or add a cache. Many keys, evenly: raise capacity.
4. A batch job: give it a rate limit, and let it run at quiet hours.

### Exercise

A voting app writes one item for each vote with the key `poll_id` and sort key `voter_id`. A live show brings 12,000 votes per second for one poll. Each item is 200 bytes. What happens, and how do you change the key?

### Solution

12,000 votes are 12,000 write units, because each write counts at least one. One key value begins with the limit of 1,000 for one partition, so most votes are throttled, and splitting takes time. Use `poll_id#n` with n from 0 to 19, computed from `voter_id`. That gives 600 per key on average, with room to spare. The same voter always has the same n, so `attribute_not_exists` still prevents a second vote. The result is counted by a stream function that adds up votes in batches, not by queries over all votes.

### Key points

- A partition serves up to 3,000 read and 1,000 write units per second, whatever the table has.
- One key value or one item with too much traffic is throttled while the table looks idle.
- Spread hot writes with a computed suffix, and serve hot reads from a cache.
- Retry with growing, random pauses, and look at the indexes too.

### Questions

Question: Requests are throttled although the table uses only a tenth of its capacity. What is the likely cause, and what is one fix?
Answer: One partition key value gets most of the traffic and reaches the limit of a single partition. An index with a poor key can also be the cause. Spread the writes over several keys with a suffix, or put a cache in front of hot reads.

Question: When is provisioned capacity better than on-demand?
Answer: When the load is steady and known, since reserved units that are well used cost less than single requests. Auto scaling can follow slow changes over the day. For new or uneven workloads, on-demand avoids both throttling and unused capacity.

Question: Why must retries have a random part?
Answer: If thousands of clients are refused at the same moment and all wait the same time, they return together and are refused again. A random pause spreads them, so the table can serve them.

## Streams, time to live and events
When an order is created, an email must go out, the search index needs an update, and a daily total changes. Doing all this in the request makes it slow and leaves half-finished work when a step fails. **DynamoDB Streams** turns every change of an item into an event that other code can handle afterwards.

### The stream

You turn it on for a table and choose what each record contains: only the keys, the new item, the old item, or both. Records stay for 24 hours. For one item they arrive in the order of the changes, each exactly once in the stream. Between different items there is no fixed order.

The usual consumer is a Lambda function. The service reads the stream and calls the function with batches.

```python
def handle(event, send_mail):
    failed = []
    for record in event["Records"]:
        try:
            if record["eventName"] != "INSERT":
                continue
            new = record["dynamodb"]["NewImage"]
            if new["type"]["S"] == "ORDER":
                send_mail(new["PK"]["S"], new["SK"]["S"])
        except Exception:
            number = record["dynamodb"]["SequenceNumber"]
            failed.append({"itemIdentifier": number})
            break
    return {"batchItemFailures": failed}


event = {"Records": [
    {"eventName": "INSERT", "dynamodb": {
        "SequenceNumber": "11",
        "NewImage": {"type": {"S": "ORDER"},
                     "PK": {"S": "CUST#42"}, "SK": {"S": "ORDER#1"}}}},
    {"eventName": "MODIFY", "dynamodb": {"SequenceNumber": "12"}},
    {"eventName": "INSERT", "dynamodb": {
        "SequenceNumber": "13", "NewImage": {}}},
]}
print(handle(event, lambda *who: print("mail for", *who)))
```

Output:
```text
mail for CUST#42 ORDER#1
{'batchItemFailures': [{'itemIdentifier': '13'}]}
```

Things that go wrong here:

- **The function may see a record twice.** If it fails in the middle, the batch is sent again. So the work must be idempotent: use the id of the order as the id of the email, or remember handled records.
- **One bad record blocks the rest.** The batch is repeated until it works or the records are too old. Set a maximum number of retries, let the function report the first failed record as above (this must be turned on for the function), and send records that never work to a queue for later inspection.
- **Endless loops.** A function that writes to the same table creates new events. Check the kind of item and the event name first.

If you need more consumers or longer storage, send the changes to **Kinesis Data Streams** instead. There, records can arrive out of order or twice, so compare their times.

### Why this beats two writes

A service that writes to the table and then sends a message can crash between the two. With a stream, the message follows from the change itself, so none is lost. This is the **outbox pattern**, with the stream as the outbox.

### Time to live

With **TTL**, items delete themselves. You choose one attribute that holds the time as a number of seconds since 1970. Milliseconds are a common mistake: the date is then thousands of years ahead, and nothing is ever deleted.

```python
from datetime import datetime, timedelta, timezone


def expires_at(now, days):
    return int((now + timedelta(days=days)).timestamp())


def is_alive(item, now):
    return item["expires_at"] > int(now.timestamp())


now = datetime(2026, 3, 1, tzinfo=timezone.utc)
session = {"id": "s1", "expires_at": expires_at(now, 7)}
print(session["expires_at"], len(str(session["expires_at"])))
print(is_alive(session, now + timedelta(days=8)))
```

Output:
```text
1772928000 10
False
```

Deletion happens in the background, usually within a few days after the time, and costs no write units. Until then the item is still returned. So filter with `expires_at > :now` in queries, or check in the code, as `is_alive` does. Never base security on the deletion alone. TTL deletes also appear in the stream, marked as made by the service, so you can archive the items somewhere else.

### Exercise

Every order must raise the total of its day. Compare an update in the request with an update by a stream function.

### Solution

In the request, a transaction with the order and the day's total is exact at once, but all orders of a day change one item, which becomes hot at high load, and transactions on it conflict. A stream function gets batches, adds up the orders in one batch, and writes one update for each batch. The total is a second or so behind. A repeated batch would count twice, so the function stores the last sequence number for each shard in the same update with a condition, or it writes totals for each batch as own items.

### Key points

- A stream delivers every change in order for each item, for 24 hours.
- Consumers can see a record twice, so their work must be idempotent.
- Set retry limits and a place for records that never work.
- TTL needs seconds, deletes late, and must be backed by a filter.

### Questions

Question: Why use a stream and not send the message directly after the write?
Answer: The program can fail between both steps, and then the message is lost. The stream contains every change that was stored, so the handler can repeat its work until it succeeds. The request also gets faster.

Question: An item with an expired TTL is still returned by a query. Is that a bug?
Answer: No. Expired items are deleted in the background, usually within a few days. Queries must filter by the time, and code that depends on it, such as a session check, must compare the time itself.

Question: Your stream function fails on one record, and all later changes are stuck. What do you do?
Answer: The batch is repeated because order must be kept. I limit the retries, let the function report the failed record so that the ones before it are not repeated, and send records that still fail to a dead letter queue. Then I fix the cause and process that queue.

## Backups, regions and moving data
AWS copies each item to three zones, so a broken machine is no problem. That does not protect you from your own code that writes wrong values into a million items at noon.

### Point in time recovery

**Point in time recovery**, PITR, keeps the changes of up to 35 days. You can restore the table as it was at any second in this time. It is off by default, so turn it on for every table that matters.

A restore always creates a **new table**. It does not repair the old one. After the restore you must set again what is not copied, such as auto scaling, streams, TTL, alarms, tags and rights. Then the application must use the new name, or you copy the good items back.

```bash
aws dynamodb update-continuous-backups --table-name orders \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true

aws dynamodb restore-table-to-point-in-time \
  --source-table-name orders --target-table-name orders-restored \
  --restore-date-time 2026-03-01T11:55:00Z
```

Often only some items are wrong. Then restore to a new table, find the differences with a small script, and write back only those, with conditions so that later good changes survive.

**On-demand backups** are full copies that you keep as long as you want, for example before a migration or for legal reasons. Turn on **deletion protection**, so that nobody removes the table with one wrong command.

Practice the restore once. Write down how long it took and which steps were missing.

### Several regions

A **global table** has a copy in several AWS regions, and each copy accepts writes. Users read and write near them, and the application survives the loss of a region.

By default the copies are eventually consistent. Changes usually arrive within a second or so. If the same item is changed in two regions at the same time, the later change wins, and the other is lost without an error. A condition is checked only against the copy in the local region. So a stock counter with conditions can be sold twice, once in each region.

```python
def merge(first, second):
    return max(first, second, key=lambda change: change["at"])


india = {"region": "Mumbai", "stock": 0, "at": 10.002}
germany = {"region": "Frankfurt", "stock": 0, "at": 10.150}
print(merge(india, germany), "- but two customers were promised the item")
```

Output:
```text
{'region': 'Frankfurt', 'stock': 0, 'at': 10.15} - but two customers were promised the item
```

Common answers: give each user a home region that takes all writes for that user, or take all writes of one kind of data in one region. A newer mode with **strong consistency** between regions exists too. Its writes wait for another region, so they are slower, and it has limits on regions and features. Check them before you plan with it.

Each region costs storage and writes of its own.

### Getting data out for analysis

Reports with `GROUP BY` do not belong in DynamoDB. The usual way is **export to S3**. It uses the backup data of PITR, so it takes no capacity from the table. It can export everything or only the changes of a period. Tools such as Athena or a warehouse then read the files. For data that must be fresh within minutes, send the stream to the warehouse. AWS also offers ready connections to some of its analytics services.

For loading, **import from S3** creates a new table from files. That is the cheapest way for a large first load. It cannot fill an existing table.

### Changing many items

A migration in the table itself is a parallel scan: `Segment` and `TotalSegments` split the table between workers. Limit the speed, write the last key of each segment to a file so that the job can go on after a stop, and use conditions. Test it on a restored copy first.

### Exercise

At 12:00 a release began to write the price in cents into a field that expects whole units. You notice at 13:30. Orders continue to arrive. What do you do?

### Solution

First stop the damage: roll back the release. Do not restore over the live table, since that would lose the good orders since 12:00. Then restore the state of 11:59 to a new table. A script takes the items that were changed between 12:00 and the rollback, finds them by an update time or a scan, and corrects the field with the condition that it still has the wrong value. If the wrong values can be recognized and divided by 100, the restored table serves only for checking samples.

### Key points

- Turn on point in time recovery and deletion protection for every important table.
- A restore creates a new table, and settings such as streams and TTL must be set again.
- In a global table the last change wins, and conditions see only the local copy.
- Export to S3 for reports, without using the capacity of the table.

### Questions

Question: DynamoDB stores data in three zones. Why do you still need backups?
Answer: The copies protect against broken hardware. A wrong release, a wrong script or a deleted table changes all copies at once. Point in time recovery lets me go back to a second before the mistake.

Question: What is the danger of writing the same item in two regions of a global table?
Answer: In the default mode the later write replaces the earlier one after replication, without an error. Conditions are checked against the local copy, so both can succeed. I would give each item a home region for writes, or use the strongly consistent mode if its limits fit.

Question: The finance team wants monthly sums over all orders. How do you provide them?
Answer: Not with scans of the live table. I export the table or its changes to S3 and query the files there, or feed a warehouse from the stream. That takes no capacity from the application, and SQL can group and join as needed.

## Security, monitoring and cost control
DynamoDB has no network port and no user names of its own. Every call is signed and checked by IAM, the rights system of AWS. That makes it simple to be strict, and also simple to give too much.

### Rights

A service gets a role with the calls and tables that it needs:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem"],
      "Resource": [
        "arn:aws:dynamodb:eu-central-1:111122223333:table/orders",
        "arn:aws:dynamodb:eu-central-1:111122223333:table/orders/index/*"
      ],
      "Condition": {
        "ForAllValues:StringEquals": {
          "dynamodb:LeadingKeys": ["${aws:PrincipalTag/tenant}"]
        }
      }
    }
  ]
}
```

Three details matter. Indexes are resources of their own, so a policy with only the table gives "access denied" on an index. `dynamodb:Scan` is left out, so nobody can read the whole table by accident. And the condition on **LeadingKeys** allows only items whose partition key equals the tenant of the caller. With it, a mistake in the code cannot show data of another customer.

More layers:

- Data is always encrypted on disk. You can use your own key in KMS, to control and log its use.
- A **gateway endpoint** keeps the traffic from your private network inside AWS. A policy on it can limit which tables are reachable.
- CloudTrail records changes to tables. Calls on items are recorded only if you turn on data events.
- Never build expressions by joining user text. Use placeholders for names and values. Allow only known fields for sorting and filtering.

### Metrics

| Metric | Look for |
|---|---|
| `ThrottledRequests`, `ReadThrottleEvents`, `WriteThrottleEvents` | anything above zero for longer; also for each index |
| `ConsumedReadCapacityUnits`, `ConsumedWriteCapacityUnits` | changes without more users |
| `SuccessfulRequestLatency` | grows with item size and page size |
| `SystemErrors`, `UserErrors` | faults of the service; mistakes in your calls |
| `ConditionalCheckFailedRequests` | conflicts, repeated requests |
| age of the oldest stream record (`IteratorAge` of the function) | a consumer that falls behind |

Return the consumed capacity with important calls and log it. If the units for one page view double after a release, you see it the same day and not on the monthly bill.

Latency in your program is more than the latency of the service. Reuse the client object, since a new one for each request opens new encrypted connections. Set short timeouts, for example one second, with a few retries, so that one slow request does not block a function for a minute.

### Where the money goes

Without any prices, these are the levers, sorted by effect in most systems:

1. **Scans and filters.** One forgotten scan in a loop can cost more than all other calls.
2. **Item size.** Write units count each started kilobyte. Short attribute names, compressed large texts and separate items for busy counters help.
3. **Indexes.** Each one repeats writes and storage. Delete unused ones, and project less.
4. **Strong reads and transactions** cost double. Use them where they are needed.
5. **Storage.** Use TTL for old data. The table class for infrequent access has cheaper storage and more expensive requests, which fits logs and archives.
6. **Capacity mode.** Steady load is cheaper with provisioned units.
7. **Copies in regions** that nobody uses.

```python
from math import ceil


def writes_for_new_item(item_kb, index_kb):
    return ceil(item_kb) + sum(ceil(size) for size in index_kb)


print("3 indexes with everything:", writes_for_new_item(2.2, [2.2, 2.2, 2.2]))
print("3 indexes with keys only: ", writes_for_new_item(2.2, [0.2, 0.2, 0.2]))
print("1 sparse index, not in it:", writes_for_new_item(2.2, []))
```

Output:
```text
3 indexes with everything: 12
3 indexes with keys only:  6
1 sparse index, not in it: 3
```

### Exercise

After a release, read units went up by a factor of 20, while the number of users is the same. How do you find the reason?

### Solution

I compare the metrics for the table and for each index, to see where the reads happen, and look at the exact time of the change. Then I look at the changed code for a new `Scan`, a filter in place of a key condition, `ConsistentRead`, a missing projection with larger items, or a loop that reads one item after another. The logged consumed capacity for each call shows the expensive one. The first step is to roll back, and then to fix the call with a key condition or an index. To prevent it, the role of the service gets no right to scan.

### Key points

- Give each service only its calls, tables and indexes, and leave out Scan.
- A condition on LeadingKeys limits a caller to its own partition keys.
- Watch throttling for each index and log the consumed units of important calls.
- Scans, large items and extra indexes are the usual causes of high cost.

### Questions

Question: How do you make sure that one customer cannot read another customer's items in a shared table?
Answer: The tenant id is the start of the partition key and comes from the verified login, never from the request. In addition, the role gets a condition on dynamodb:LeadingKeys, so that AWS refuses other keys even if the code has a mistake.

Question: A function gets AccessDenied for a query on an index, though it may query the table. Why?
Answer: An index has its own resource name, the table's name followed by /index/ and the index name. The policy lists only the table. I add the index to the resources.

Question: What do you check first when the DynamoDB bill doubles?
Answer: Whether reads, writes or storage grew, and in which table or index. For reads I look for scans, filters and strong reads, for writes at item size and new indexes, and for storage at data without a TTL. I compare the time with releases and batch jobs.
