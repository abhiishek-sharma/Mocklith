---
title: Topic data, schemas and design
level: intermediate
---

## Retention and compaction
A log that only grows fills every disk. Kafka needs a rule for what to remove. The rule is a setting of each topic, `cleanup.policy`, with two basic values: `delete` and `compact`.

### Segments

A partition is not one huge file. It is a row of files called **segments**. Only the last one, the **active segment**, receives new events. When it reaches `segment.bytes` (1 GB by default) or `segment.ms` (seven days by default), Kafka closes it and starts a new one.

Kafka removes old data by deleting **whole segments**. That is cheap, because deleting a file costs almost nothing. But it also means that cleaning is not exact. A segment can go only when its **newest** event is older than the limit. So an old event lives on as long as a younger one shares its segment.

### Delete after a time or a size

| Setting | Meaning | Default |
|---|---|---|
| `retention.ms` | remove segments older than this | 7 days |
| `retention.bytes` | keep at most about this much **for each partition** | no limit |
| `segment.ms`, `segment.bytes` | when to close a segment | 7 days, 1 GB |

If both limits are set, the first one that is reached counts. Kafka does not look at whether anybody has read the data. A consumer that is down for longer than the retention time loses events for good. It then finds that its saved offset no longer exists and jumps to the place that `auto.offset.reset` names.

```bash
kafka-configs.sh --bootstrap-server localhost:9092 --alter \
  --entity-type topics --entity-name orders \
  --add-config retention.ms=1209600000
```

This sets 14 days. Choose the time from the longest outage that you want to survive, plus the time you need to notice it. A weekend plus Monday is a good minimum.

### Keep the latest value of each key

Some topics describe a state, not a history. The topic `customer-address` holds the current address of each customer. An old address is useless, but the last one must stay, even if it is three years old. Time limits would remove it.

With `cleanup.policy=compact`, Kafka keeps **at least the latest value for each key**. A background thread reads closed segments and writes new ones without the outdated events.

```python
def compact(log):
    newest = {}
    for offset, key, value in log:
        newest[key] = offset
    return [entry for entry in log if newest[entry[1]] == entry[0]]


log = [
    (0, "amy", "Hill Road 1"),
    (1, "ben", "Lake Street 4"),
    (2, "amy", "Park Lane 9"),
    (3, "cy", "Old Town 2"),
    (4, "ben", None),
]
for entry in compact(log):
    print(entry)
```

Output:
```text
(2, 'amy', 'Park Lane 9')
(3, 'cy', 'Old Town 2')
(4, 'ben', None)
```

Three things to see here. The offsets do not change, so there are gaps. The order stays the same. And the last event of `ben` has no value. Such an event is a **tombstone**. It means "this key was deleted". Kafka keeps it for `delete.retention.ms`, one day by default, so that readers notice the deletion, and then removes it too.

### Compaction is not exact

The cleaner works later, in the background, and never touches the active segment. So a reader can still see several values for one key. It must take the last one that it reads. Do not use compaction as a promise that each key appears once.

A compacted topic also needs a key on each event. The broker refuses events without one.

### A new reader can rebuild the state

This is the real power of compaction. A service that needs all addresses starts at offset 0, reads the topic to the end, and puts each event into a map. Then it has the current state and can follow the changes. The work depends on the number of keys, not on the number of changes in ten years. Kafka itself uses compacted topics for consumer offsets, and Kafka Streams uses them to save its state.

You can combine both: `cleanup.policy=compact,delete` keeps the latest value for each key and also removes everything that is older than the time limit.

### Older data on cheaper storage

With **tiered storage**, a broker copies closed segments to object storage and keeps only recent data on its own disk. You set `remote.storage.enable=true` and a short `local.retention.ms` for the topic, and `retention.ms` stays long. The cluster needs a storage plugin for this. Consumers notice nothing except that old data is slower to read.

### Exercise

Choose a cleanup policy and say why: (a) page views, needed for three days, (b) the current price for each product, (c) the login session of each user, where a session is worthless after 24 hours.

### Solution

(a) `delete` with `retention.ms` of three days, or a little more as reserve. (b) `compact`, because the last price must stay however old it is. (c) `compact,delete` with 24 hours. Only the newest state of each session matters, and old sessions should disappear.

### Key points

- Kafka deletes whole segments by time or size, whether or not anybody has read them.
- Compaction keeps at least the latest value for each key. An event with an empty value deletes the key.
- Readers of a compacted topic can still see old values, so they take the last one.
- Retention must be longer than the longest outage of a consumer.

### Questions

Question: When would you choose compaction instead of deleting events after seven days?
Answer: When the topic holds the current state for each key and a new reader must be able to rebuild all of it. Compaction keeps at least the latest value of each key, while a time limit would drop keys that have not changed recently.

Question: You set retention.ms to one hour, but events from yesterday are still there. Why?
Answer: Kafka deletes whole segments, and only when the newest event in the segment is past the limit. On a quiet topic, one segment can take events for days, so each new event keeps the old ones alive. Lower segment.ms for such a topic, and remember that cleaning runs in intervals.

Question: How do you delete a customer from a compacted topic?
Answer: Write an event with the customer's key and a null value. Readers see that the key is deleted, and the cleaner removes the older values and later the tombstone. The removal is not immediate, so check this against legal deadlines and set the cleaner limits accordingly.

Question: What happens to a consumer that was down longer than the retention time?
Answer: The offset it saved no longer exists. It continues from the position that auto.offset.reset gives, which is the oldest event left or the end, and the deleted events are lost for it. You notice this risk early by watching the lag as a time.

## Schemas and safe changes
The order service renames the field `total` to `amount`. It is deployed on Monday morning. At once, four consumers of other teams fail. Kafka did not complain, because for Kafka a value is only bytes. The form of your events is a contract with people you may not know, and it needs a **schema**.

### Formats

A schema lists the fields of an event with their types. Three formats are common.

| Format | Size | Schema | Good to know |
|---|---|---|---|
| JSON | large, names in each event | optional, JSON Schema | easy to read by people |
| Avro | small, no names in the data | required to read | very common with Kafka |
| Protobuf | small, field numbers in the data | code is generated | common where services use gRPC |

An Avro schema is itself JSON:

```json
{
  "type": "record",
  "name": "OrderCreated",
  "namespace": "com.example.shop",
  "fields": [
    {"name": "order_id", "type": "string"},
    {"name": "total_cents", "type": "long"},
    {"name": "coupon", "type": ["null", "string"], "default": null}
  ]
}
```

`coupon` may be null or a text, and it has a default. You will see why this matters.

### The schema registry

Avro data cannot be read without the schema that wrote it. Sending the schema with each small event would waste space. So teams run a **schema registry**, a small service that stores schemas and gives each one a number. It is a separate product, not part of Apache Kafka.

1. The producer's serializer registers the schema, or looks it up, and gets an id.
2. It writes the id in front of the data, in a few bytes.
3. The consumer's deserializer reads the id, loads the schema once, and keeps it in memory.

Schemas are grouped under a **subject**, usually one for the value of each topic, such as `orders-value`. Each change creates a new version.

### Compatibility

The registry can refuse a schema that would break somebody. The question is who reads whose data.

- **Backward** compatible: consumers with the **new** schema can read **old** data. This is the usual default. Update the consumers first.
- **Forward** compatible: consumers with the **old** schema can read **new** data. Update the producers first.
- **Full**: both ways.

With events in a log, old data stays for days or years, so a new consumer must be able to read it. That is why backward is the normal minimum.

This program shows the Avro rule for reading. A field that is missing in the data takes the default of the reader. Without a default, reading fails. Extra fields are ignored.

```python
def read(data, reader_fields):
    result = {}
    for name, default in reader_fields.items():
        if name in data:
            result[name] = data[name]
        elif default is not REQUIRED:
            result[name] = default
        else:
            raise ValueError(f"no value and no default for {name}")
    return result


REQUIRED = object()
old_event = {"order_id": "o-1", "total_cents": 900}
versions = {
    "adds optional coupon": {
        "order_id": REQUIRED, "total_cents": REQUIRED, "coupon": None},
    "removes total": {"order_id": REQUIRED},
    "adds required city": {"order_id": REQUIRED, "city": REQUIRED},
}
for change, fields in versions.items():
    try:
        print(change, "->", read(old_event, fields))
    except ValueError as error:
        print(change, "->", error)
```

Output:
```text
adds optional coupon -> {'order_id': 'o-1', 'total_cents': 900, 'coupon': None}
removes total -> {'order_id': 'o-1'}
adds required city -> no value and no default for city
```

### Rules that keep you safe

| Change | Backward | Forward |
|---|---|---|
| add a field with a default | yes | yes |
| add a field without a default | no | yes |
| remove a field with a default | yes | yes |
| remove a field without a default | yes | no |
| rename a field | no, it is a removal and an addition | no |
| change a type, such as text to number | normally no | normally no |

The table is for Avro. Protobuf identifies fields by number. There, never use the number of a removed field again.

### When you must break it

Sometimes the model is really wrong. Do not force the change into the old topic. Create `orders.v2`, let the producer write both for some time, move the consumers one by one, and then stop the old one. Announce an end date.

> Let the build check a new schema against the registry before the deployment. Turn off automatic registration in production, so that a developer's test cannot change the contract.

### Exercise

The event has the fields `user_id`, `name` and `phone` (no defaults). You want to split `name` into `first_name` and `last_name`. How do you do this without breaking old or new consumers?

### Solution

Add `first_name` and `last_name` with the default null, and keep `name`. The producer fills all three. Tell the consumers to move to the new fields, with a fallback to `name` when they are null in old events. When no consumer uses `name` and old events have expired, remove it. Because `name` has no default, this last step is backward but not forward compatible, so update every reader first.

### Key points

- Kafka does not check the content of events. A schema and a registry do it at the border of the producer.
- Backward compatible means that new readers can read old data. It is the normal minimum for a log.
- New fields need a default. A rename is a removal plus an addition.
- For a real break, use a new topic and run both for a while.

### Questions

Question: What does a schema registry do, and what is written into each event?
Answer: It stores versions of schemas and gives each an id. The serializer writes only this small id before the data, and the deserializer uses it to load the schema. The registry also checks new versions against a compatibility rule and refuses breaking ones.

Question: Which compatibility mode do you choose if consumers are updated before producers?
Answer: Backward. The new consumers must read data that was written with the old schema, both from producers that are not updated yet and from old events in the log.

Question: Why is adding a required field without a default a breaking change for readers?
Answer: Old events do not have the field. A reader with the new schema finds no value and no default, so it cannot build the record. With a default, it uses that in place of the missing value.

Question: Why use Avro or Protobuf and not JSON?
Answer: They are smaller and faster to read, because field names are not repeated, and types are checked. The rules for changes are clear. JSON is easier to look at and fine for low volume, but without a schema nothing stops a producer from sending something different.

## Design topics and events
Topics live for years, and many teams depend on them. Changing the key or the partition count later is painful. An hour of thought at the start saves months.

### One topic for what?

Put events in one topic when consumers need them **in order relative to each other**. Order created, paid and shipped belong together with the order id as key. If they were in three topics, a consumer could see "shipped" before "created", because Kafka gives no order across topics.

Split topics when the events have different owners, very different volume, different retention or different access rights. One topic for each customer or each user is wrong. It creates a very large number of partitions, and consumers do not know what to subscribe to.

Use a naming rule from the first day, for example `area.thing.kind`: `shop.orders.events`, `shop.customers.state`. Names cannot be changed later.

### Three kinds of events

| Kind | Example | Notes |
|---|---|---|
| notification | order 17 changed | tiny, but each reader must call back for details |
| state in the event | order 17 with all fields | readers need no call; larger; fits compaction |
| change with reason | order 17: address corrected | clear meaning; readers build state themselves |

The second kind is a good default for sharing data between services. Readers get everything and do not load the source with questions. With notifications, a thousand events can become a thousand calls at the same moment.

Name events in the past, because they are facts: `OrderPaid`, not `PayOrder`. A **command** such as `PayOrder` tells one receiver what to do. You can send commands through Kafka too, but then the sender expects a certain reader, and the two are tied together again.

### What each event should contain

- a unique event id, made by the source, so that readers can drop repeats
- the time when it happened, which is not the time when it was sent
- the type and the version of the event
- the id of the thing, which is usually also the key
- a trace id, best in a header, to follow one request through all services

Leave out passwords and card numbers. Think twice about personal data. An event is copied to many systems and is hard to delete. If you need the right to delete, one method is to encrypt the personal fields with a key for each person and to destroy that key later.

### How many partitions

The number of partitions limits the number of consumers that work in one group. Start from the slowest consumer:

```python
import math


def partitions(events_per_second, one_consumer_per_second, growth=2.0):
    return math.ceil(events_per_second * growth / one_consumer_per_second)


print("email service:", partitions(300, 50))
print("statistics:", partitions(300, 4000))
```

Output:
```text
email service: 12
statistics: 1
```

Take the largest result, here 12. Measure `one_consumer_per_second` with the real work, not with an empty loop. Choose a number with many divisors, such as 12 or 24, so that 2, 3, 4 or 6 consumers get equal shares.

Do not take 500 "to be safe". Each partition costs open files, memory in brokers and clients, smaller batches, and time when a broker fails. For a small topic, 3 to 6 is plenty.

### Publish without losing: the outbox

A service must save an order in its database and publish an event. These are two systems. If it saves first and crashes, the event is missing. If it publishes first and the save fails, the event is a lie. This is the **dual write** problem.

The **outbox pattern** solves it. In one database transaction, write the order and also a row in a table `outbox`. A separate process reads new rows from this table and sends them to Kafka.

```sql
CREATE TABLE orders (id TEXT PRIMARY KEY, total INTEGER);
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY, topic TEXT, key TEXT, value TEXT, sent INTEGER DEFAULT 0
);
BEGIN;
INSERT INTO orders VALUES ('o-17', 900);
INSERT INTO outbox (topic, key, value)
VALUES ('shop.orders.events', 'o-17', '{"type":"OrderCreated","total":900}');
COMMIT;
SELECT id, key, value FROM outbox WHERE sent = 0 ORDER BY id;
```

Output:
```text
id | key | value
1 | o-17 | {"type":"OrderCreated","total":900}
```

Both rows exist or none. The sender may crash after sending and before marking the row, so an event can be sent twice. That is at least once, and the event id lets readers drop the repeat.

### Exercise

A hospital system has patients, appointments and invoices. Appointments are created, moved and cancelled. One consumer sends reminders and must know the latest time of each appointment. Suggest a topic, a key, the kind of event and a cleanup policy.

### Solution

One topic, `clinic.appointments.state`, with the appointment id as key. Each event carries the full current state, including the status "cancelled". All changes of one appointment stay in order, so the reminder service always ends with the latest time. Compaction fits, combined with a time limit, because old appointments are not needed. The event should contain the patient's id and not the diagnosis, because many systems will read it.

### Key points

- Events that must stay in order belong in one topic with the same key.
- Name events as facts in the past and give each a unique id and the time when it happened.
- Work out the partitions from the slowest consumer, with room for growth, but do not take hundreds without need.
- The outbox pattern publishes events that always match the database.

### Questions

Question: What is the dual write problem, and how do you solve it?
Answer: A service changes its database and sends an event, and a crash between both leaves them different. With the outbox pattern, it writes the event into a table in the same database transaction. A separate process sends it to Kafka at least once, and readers ignore repeats by event id.

Question: Should OrderCreated and OrderPaid be in one topic or in two?
Answer: If consumers need their order, one topic with the order id as key, because Kafka gives no order between topics. Two topics are fine if their consumers are separate and the order between them does not matter.

Question: How do you decide on the number of partitions?
Answer: Divide the expected peak rate by the measured rate of one consumer, for the slowest group, and add room for growth. Check it against the write rate that one partition can take. Avoid very large numbers, because each partition costs memory, files and recovery time.

Question: What is the difference between an event and a command?
Answer: An event states a fact that has happened, and the sender does not care who reads it. A command asks one receiver to do something, so sender and receiver are tied together. Naming shows the difference: OrderPaid is an event, and PayOrder is a command.
