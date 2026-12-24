---
title: Kafka in production
level: advanced
---

## Tune for speed or for delay
A service sends 200,000 small events per second and uses four brokers at full load. After changing three settings, one third of the load remains. Kafka tuning is mostly about one idea: how many events travel together.

### Batches in the producer

A batch is sent when it is full (`batch.size`, 16 KB by default) or when it has waited long enough (`linger.ms`). With a small `linger.ms`, events leave quickly but in small groups. With a larger one, more events share one request, and compression works better.

| Setting | Default | For high volume | For low delay |
|---|---|---|---|
| `linger.ms` | 5 since version 4.0, before that 0 | 20 to 100 | 0 to 5 |
| `batch.size` | 16384 | 65536 to 262144 | default |
| `compression.type` | none | `lz4` or `zstd` | `lz4` or none |
| `buffer.memory` | 32 MB | 64 MB or more | default |

Waiting does not always mean a longer delay. If the producer is busy, larger batches shorten the queue, and the total delay goes down.

### Why batches and compression belong together

Compression removes repetition. One small JSON event has little of it. A hundred of them have the same field names a hundred times.

```python
import json
import zlib

events = []
for n in range(100):
    order = {"order_id": f"o-{n}", "status": "created", "country": "NO"}
    events.append(json.dumps(order).encode())
raw = sum(len(event) for event in events)
alone = sum(len(zlib.compress(event)) for event in events)
together = len(zlib.compress(b"".join(events)))
print("raw bytes:", raw)
print("each event alone is smaller:", alone < raw)
print("one batch is under 15 percent:", together < raw * 0.15)
```

Output:
```text
raw bytes: 5790
each event alone is smaller: False
one batch is under 15 percent: True
```

Compressing events one by one makes them **larger**. Compressing the batch shrinks it a lot. This saves network, disk and the copies for the followers. `zstd` gives the smallest size, and `lz4` needs the least work. Try both with your own data.

### Batches in the consumer

The consumer has the same choice. `fetch.min.bytes` (default 1) says how much data the broker should collect before it answers. `fetch.max.wait.ms` (default 500) limits the wait. With the defaults, a quiet topic gives many tiny answers. `fetch.min.bytes=50000` reduces the number of requests a lot and adds at most half a second.

But first look at your own code. Kafka is rarely the slow part. Most consumers wait for a database, one row at a time:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE visits (id INTEGER PRIMARY KEY, page TEXT)")
batch = [(n, "home") for n in range(500)]

sql = "INSERT INTO visits VALUES (?, ?) ON CONFLICT (id) DO NOTHING"
with db:
    db.executemany(sql, batch)
stored = db.execute("SELECT count(*) FROM visits").fetchone()[0]
print(stored, "rows in one transaction")
```

Output:
```text
500 rows in one transaction
```

One transaction for a batch in place of 500 is often a gain of ten times or more. And the `ON CONFLICT` part makes a repeat harmless.

### Measure first

```bash
kafka-producer-perf-test.sh --topic load-test --num-records 1000000 \
  --record-size 300 --throughput -1 \
  --producer-props bootstrap.servers=localhost:9092 linger.ms=20 \
    compression.type=lz4
```

The tool prints records per second, megabytes per second and the delay for the slowest one percent. `--throughput -1` means as fast as possible. A test with a fixed rate, for example your real peak, tells you more about the delay. Use events that look like yours, because random bytes do not compress.

Look at the producer metrics `batch-size-avg`, `record-queue-time-avg` and `compression-rate-avg`. If the average batch is 1 KB, raising `batch.size` changes nothing. Then `linger.ms` is the setting to change.

### Settings that you should not give up for speed

Going from `acks=all` to `acks=1` looks fast in a test. It also makes losing confirmed events possible, and with good batches the gain is often small. Change it only for data that may be lost, such as traces.

### Many partitions make small batches

A batch belongs to one partition. A producer with 1000 events per second and 500 partitions with evenly spread keys has 2 events per second for each. No batch will be full. Too many partitions therefore cost speed at the producer, not only memory at the broker.

### Exercise

The metrics of a producer show: average batch 900 bytes, `linger.ms=0`, no compression, 20,000 events per second, and requests near the limit of the brokers. The team accepts a delay of 50 ms more. What do you change, and in which order?

### Solution

First set `linger.ms` to about 20, so that batches can fill. Then turn on `lz4` or `zstd`, which now works well because batches are larger. Then raise `batch.size` to 64 KB if the average batch comes close to 16 KB. Measure after each step, so that you know what helped.

### Key points

- Larger batches are the main way to more throughput. `linger.ms` gives them time to fill.
- Compress whole batches. Single small events do not get smaller.
- On the consumer side, the database or service behind it is usually the slow part. Write in batches.
- Measure with your own data and your own rate before and after each change.

### Questions

Question: What do linger.ms and batch.size do together?
Answer: A batch for a partition is sent when it reaches batch.size or when linger.ms has passed since its first record. A larger linger lets more records share a request, which raises throughput and improves compression, for a small extra delay.

Question: You raise batch.size to 256 KB and nothing changes. Why?
Answer: The batches were never full. The rate for each partition is too low or linger.ms is too short, so batches leave early. Look at the average batch size, and raise linger.ms or use fewer partitions.

Question: A consumer cannot keep up. What do you check before you add partitions?
Answer: Where its time goes. Usually it waits for a database or a service, so batch writes, parallel calls or an index help most. Also check that the group has as many active members as partitions, and that no single hot partition holds the lag.

## Secure a cluster
A fresh Kafka accepts everybody. Anyone who can reach the port can read all orders and delete all topics. A secure cluster answers three questions: is the line private, who are you, and what may you do?

### Encryption and identity

Each listener has a security protocol:

| Protocol | Encrypted | Identity |
|---|---|---|
| `PLAINTEXT` | no | none |
| `SSL` | yes | by client certificate, if required |
| `SASL_PLAINTEXT` | no | by SASL |
| `SASL_SSL` | yes | by SASL |

**TLS** (still named SSL in the settings) encrypts the traffic and proves to the client that the broker is the right one. If clients also show a certificate, it is called mutual TLS.

**SASL** is a frame for sign-in methods. `SCRAM-SHA-512` uses a user name and a password, and the cluster stores only a salted hash. `OAUTHBEARER` uses short-lived tokens from an identity service. `GSSAPI` means Kerberos. `PLAIN` sends the password itself, so use it only with TLS.

A client config with SCRAM looks like this:

```properties
security.protocol=SASL_SSL
sasl.mechanism=SCRAM-SHA-512
sasl.jaas.config=org.apache.kafka.common.security.scram.ScramLoginModule \
  required username="billing" password="${env:KAFKA_PASSWORD}";
ssl.truststore.type=PEM
ssl.truststore.location=/etc/kafka/ca.pem
```

The password comes from the environment and not from the file. The form `${env:...}` works only when a **config provider** for `env` is set up in the client. Many teams let the application read the variable and build this line itself.

### Rights with ACLs

An **ACL** is a rule: this user may or may not do this action on this resource. Turn the check on in the brokers and controllers:

```properties
authorizer.class.name=org.apache.kafka.metadata.authorizer.StandardAuthorizer
super.users=User:admin
allow.everyone.if.no.acl.found=false
```

The last line matters. With `false`, everything that no rule allows is refused. Then give each service exactly what it needs:

```bash
kafka-acls.sh --bootstrap-server kafka.example.com:9093 \
  --command-config admin.properties --add \
  --allow-principal User:order-service --producer --topic shop.orders.events
kafka-acls.sh --bootstrap-server kafka.example.com:9093 \
  --command-config admin.properties --add \
  --allow-principal User:billing --consumer \
  --topic shop.orders.events --group billing
```

`--producer` and `--consumer` are short forms for the needed actions. A consumer needs the right to read the topic **and** the right to use its group. The error "not authorized to access group" means that the second one is missing.

With `--resource-pattern-type prefixed`, one rule covers all topics that begin with `shop.`. This is one more reason for a good naming rule. A deny rule always wins over an allow rule.

### A small model of the decision

```python
def allowed(rules, user, action, topic):
    found = []
    for kind, who, what, prefix in rules:
        if who == user and what == action and topic.startswith(prefix):
            found.append(kind)
    return "allow" in found and "deny" not in found


rules = [
    ("allow", "analyst", "read", "shop."),
    ("deny", "analyst", "read", "shop.payments"),
    ("allow", "order-service", "write", "shop.orders"),
]
print(allowed(rules, "analyst", "read", "shop.orders.events"))
print(allowed(rules, "analyst", "read", "shop.payments.events"))
print(allowed(rules, "analyst", "write", "shop.orders.events"))
```

Output:
```text
True
False
False
```

The last answer is `False` because no rule allows it. Nothing found means no.

### Quotas

A new service with a bug can write so much that all others suffer. A **quota** limits the bytes per second for a user or a client id:

```bash
kafka-configs.sh --bootstrap-server kafka.example.com:9093 \
  --command-config admin.properties --alter --entity-type users \
  --entity-name reports --add-config 'consumer_byte_rate=20971520'
```

When a client is over its limit, the broker does not return an error. It delays the answers, so the client gets slower. The limit counts for each broker, not for the whole cluster.

### What Kafka does not do for you

Kafka does not encrypt the files on disk. Use encrypted disks, and for very sensitive fields encrypt the values in the producer. Do not write secrets into connector configs, because the REST interface of Connect can show them. Use config providers. Protect that REST interface as well, because it has no sign-in by default. Finally, change passwords and certificates regularly, and watch their end dates. An expired certificate is a common cause of a full outage.

### Exercise

A new service `mailer` reads `shop.orders.events` with the group `mailer`, and writes failures to `mailer.dlq`. List the ACLs that it needs. Then name one thing that it must not get.

### Solution

It needs read and describe on the topic `shop.orders.events`, read on the group `mailer`, and write and describe on the topic `mailer.dlq`. The short forms `--consumer` and `--producer` add these. It must not get rights on the cluster, such as creating topics, or a rule for all topics. If its password leaks, only two topics are at risk.

### Key points

- Use `SASL_SSL` or mutual TLS. `PLAINTEXT` listeners belong only on a laptop.
- Set the authorizer, refuse what has no rule, and give each service its own user.
- A consumer needs rights for its topic and for its group.
- Quotas slow down greedy clients, so that one bug does not hurt everybody.

### Questions

Question: What is the difference between authentication and authorization in Kafka?
Answer: Authentication proves who the client is, with a certificate or a SASL method such as SCRAM or OAuth. Authorization decides what this user may do, with ACLs on topics, groups, transactional ids and the cluster.

Question: A consumer connects without a problem but fails with a group authorization error. What is missing?
Answer: An ACL that allows its user to read the consumer group. Rights on the topic alone are not enough, because joining a group and committing offsets are actions on the group.

Question: What does a broker do when a client goes over its quota?
Answer: It delays its answers, so that the average rate falls to the limit. The client sees a slower connection and a throttle time in its metrics, not an error.

Question: Does Kafka encrypt data at rest?
Answer: Not by itself. TLS protects data on the network. For the disks, use disk encryption, and for sensitive fields encrypt them in the application before sending, so that even an administrator of Kafka cannot read them.

## Monitor lag and handle failures
Kafka often fails quietly. Producers write, consumers run, no process is down, and still customers get their emails six hours late. Good monitoring asks two things: is the data safe, and does it flow?

### Is the data safe?

These broker metrics decide whether you get up at night:

| Metric | Healthy | Meaning when not |
|---|---|---|
| `OfflinePartitionsCount` | 0 | partitions without a leader, no reads or writes |
| `UnderMinIsrPartitionCount` | 0 | writes with `acks=all` are refused |
| `UnderReplicatedPartitions` | 0 | some copies are behind or missing |
| `ActiveControllerCount` | 1 in the whole cluster | no controller, or an unclear state |
| `RequestHandlerAvgIdlePercent` | above about 0.3 | the broker is overloaded |

Also watch the free space on disks, the network and the 99th percentile of the time for produce and fetch requests. A full disk stops a broker, so raise the alarm at 70 or 80 percent, not at 95.

### Does the data flow?

**Lag** is the number of events between the end of the log and the position of a group. The number alone says little. A lag of 10,000 is a second for one topic and a day for another. Convert it to time:

```python
def lag_report(end, committed, rate_per_second):
    report = {}
    for partition in end:
        waiting = end[partition] - committed[partition]
        report[partition] = (waiting, round(waiting / rate_per_second))
    return report


end = {0: 50_000, 1: 50_400, 2: 49_800}
committed = {0: 49_990, 1: 20_400, 2: 49_795}
for partition, (events, seconds) in lag_report(end, committed, 20).items():
    print(f"partition {partition}: {events} events, about {seconds} s behind")
```

Output:
```text
partition 0: 10 events, about 0 s behind
partition 1: 30000 events, about 1500 s behind
partition 2: 5 events, about 0 s behind
```

The shape tells you the cause.

- **All partitions grow**: the group is too slow for the load. Make the work faster or add members.
- **One partition grows**: a hot key, a stuck member or a poison pill. More members do not help.
- **A saw pattern**: the group rebalances again and again.
- **Lag is flat and high**: the group is fast enough but does not catch up. It needs extra speed for a while.

Raise an alarm on time ("more than 10 minutes behind for 5 minutes"), and also when a group has no members.

> Compare the lag as a time with the retention of the topic. If a group is five days behind and events live for seven, you have two days before data is lost.

### Failure: one broker is down

Leaders move, and writes go on with two replicas. Partitions are under-replicated. This is not an emergency, but you have no reserve now. Bring the broker back. It copies what it missed. If the machine is gone for good, start a new one with the **same** `node.id` and an empty disk that you have formatted with the cluster id, and it fills itself from the leaders.

### Failure: a disk is full

Do not delete files by hand, or the partition is damaged. Lower `retention.ms` of the largest topics for some hours, and let Kafka remove segments. Then find out which topic grew, and add disks or a size limit.

### Failure: producers time out

Check in this order: do all partitions have leaders, is `UnderMinIsrPartitionCount` zero, are the brokers overloaded, and did somebody change a certificate or a listener? The error text of the producer names the case.

### Planned work

For an update or a new config, do a **rolling restart**: one broker at a time. Before each step, wait until `UnderReplicatedPartitions` is 0 again. If you restart the second broker too early, two replicas are missing, and writes stop.

A new broker gets no old partitions by itself. Move some with the reassignment tool, and limit the speed:

```bash
kafka-reassign-partitions.sh --bootstrap-server localhost:9092 \
  --reassignment-json-file plan.json --execute --throttle 50000000
```

Run it again with `--verify` at the end. This checks the result and also removes the limit. If you forget it, normal replication stays slow.

### A whole region is lost

Copies inside one cluster do not help then. **MirrorMaker 2**, which runs on Kafka Connect, copies topics and translated group offsets to a second cluster. The copy is a little behind, so a few events can be missing after a switch, and some are repeated. Practice the switch, because a plan that was never tested normally fails.

### Exercise

At 9:00, the lag of the group `shipping` grows in partition 4 only. The other 11 partitions are at zero. The consumer log shows no error. Name three possible causes and how you check each.

### Solution

(1) A hot key: look at the events in partition 4 with the console consumer, and count the keys. (2) The member that owns the partition hangs, for example in a call without a timeout: take a thread dump, and look at when it last called `poll`. (3) One event is retried forever inside the code: check whether the committed offset stands still, and read the event at that offset. In all three cases, more consumers would not help.

### Key points

- Offline partitions and partitions under the minimum need action at once. Under-replicated partitions need it soon.
- Watch the lag as a time and for each partition. The shape shows the cause.
- Restart brokers one at a time, and wait until all replicas are in sync again.
- Limit the speed of a reassignment, and run the verify step to remove the limit.

### Questions

Question: Lag grows in one of 12 partitions. Why does adding consumers not help?
Answer: One partition is read by only one member of the group. The extra members cannot share it. The cause is a hot key, a stuck consumer or an event that always fails, so you must fix that.

Question: Which Kafka metric would wake you up at night, and which can wait until morning?
Answer: Offline partitions or partitions under the minimum number of in-sync replicas stop traffic, so they need action now. Under-replicated partitions after the loss of one broker reduce the reserve, but reads and writes continue, so they can wait a short time.

Question: How do you restart all brokers without downtime?
Answer: One at a time with a clean stop, so that leaders move first. After each restart, wait until no partition is under-replicated, and then go on. This needs a replication factor of 3 and a minimum of 2.

Question: The disk of a broker is almost full. What do you do?
Answer: Lower the retention of the largest topics so that Kafka deletes old segments itself, and never remove files by hand. Then find what grew, set a size limit, or add disks or brokers and move partitions.

## Size a cluster
"How many brokers do we need?" is a common question in interviews and in real life. You can answer it with four numbers: how much comes in, how many copies, how long it stays, and how many read it.

### The calculation

Take the peak rate, not the average. Take the size after compression.

```python
import math


def size(events, bytes_each, copies, days, reader_groups, peak=3):
    write = events * bytes_each / 1e6
    stored = write * 86_400 * days * copies / 1e6
    in_peak = write * peak * copies
    out_peak = write * peak * (copies - 1 + reader_groups)
    return write, stored, in_peak, out_peak


write, stored, in_peak, out_peak = size(
    events=20_000, bytes_each=500, copies=3, days=7, reader_groups=4)
print(f"average write: {write:.0f} MB/s")
print(f"stored: {stored:.1f} TB")
print(f"peak into brokers: {in_peak:.0f} MB/s, out of brokers: {out_peak:.0f} MB/s")

disk_brokers = math.ceil(stored / 0.7 / 4)
network_brokers = math.ceil(max(in_peak, out_peak) / 125)
print("brokers for disk:", disk_brokers, " for network:", network_brokers)
```

Output:
```text
average write: 10 MB/s
stored: 18.1 TB
peak into brokers: 90 MB/s, out of brokers: 180 MB/s
brokers for disk: 7  for network: 2
```

Read it step by step. 20,000 events of 500 bytes are 10 MB each second. Seven days with three copies need 18 TB. We fill disks only to 70 percent, and each broker has 4 TB, so the disks need 7 brokers. For the network, each write also goes to two followers and to four reader groups. We plan with 125 MB per second for each broker, which is about a network card of 1 gigabit. That needs 2.

The largest result wins: 7. Then ask what is cheaper: 7 small brokers, 4 brokers with more disk, a shorter retention, or tiered storage. Here the disk decides, so the retention is the best lever.

### Reserve for a failure

When one broker fails, the others carry its load. With three brokers, each of the two others gets half of its work. With ten, each gets a ninth. So check that the peak still fits with one broker missing. Three brokers is the minimum for a replication factor of 3, and with exactly three, a lost broker means that no new third copy can be made until it is back.

### Partitions for the cluster

The number of partitions for one topic comes from the consumers, as in the lesson on design. For the cluster, add up all partitions times the replication factor and divide by the brokers. A few thousand replicas for each broker are normal on good hardware. More are possible with KRaft, but each one costs memory, open files and time to recover.

A producer connected to many partitions also needs memory for each batch, and an application with thousands of partitions rebalances more slowly.

### Hardware

| Part | Advice |
|---|---|
| disk | usually the first limit; several disks or SSDs; no network file systems |
| memory | 32 to 64 GB, most of it for the page cache |
| processor | matters with TLS and with recompression |
| network | 10 gigabit is common; count the copies and the readers |

Keep the disks of Kafka separate from other systems. Another heavy writer on the same disk makes delays jump.

### Run it yourself or rent it

A managed service takes over updates, broken machines and backups of the metadata. You still design topics, keys, schemas and consumers, and you still watch your lag. The price is often based on traffic, stored data and partitions, so the same calculation tells you what to expect. In Kubernetes, an operator such as Strimzi runs Kafka and does rolling updates. Kafka needs stable names and disks, so do not run it as a simple deployment.

### Check your numbers

A calculation is only a start. Create a test topic with the real settings and run the performance tool with your event size and rate. Then stop one broker during the test and look at the delay. If the cluster is fine with one broker missing at peak load, the size is right.

### Exercise

A sensor network sends 5,000 events per second, 200 bytes each after compression. Data stays for 30 days with 3 copies. Work out the storage. Each broker has 2 TB, filled to at most 70 percent. How many brokers does the disk need?

### Solution

```python
import math

write = 5_000 * 200 / 1e6
stored = write * 86_400 * 30 * 3 / 1e6
print(f"{write:.0f} MB/s, {stored:.1f} TB, {math.ceil(stored / (2 * 0.7))} brokers")
```

Output:
```text
1 MB/s, 7.8 TB, 6 brokers
```

The network load is tiny, so only the disk decides. With larger disks, 3 or 4 brokers are enough.

### Key points

- Storage is the write rate times the retention time times the copies, with 30 percent of the disk free.
- The outgoing traffic includes the followers and every reader group.
- Size for the peak with one broker missing.
- Confirm the calculation with a load test that includes a failure.

### Questions

Question: How do you estimate the disk space for a topic?
Answer: Multiply events per second by the compressed size, by the seconds of the retention time, and by the replication factor. Then add reserve, for example by filling disks only to 70 percent, since a full disk stops a broker.

Question: Why is the outgoing traffic of a broker often larger than the incoming traffic?
Answer: Each event is written once by the producer but read by the followers and by every consumer group. With three copies and four groups, each byte leaves the leaders six times.

Question: Is a cluster of exactly three brokers enough for production?
Answer: It can be. With a replication factor of 3 and a minimum of 2, one broker can fail and work goes on. But until it is back, there is no place for a third copy, and each remaining broker carries half of its load. A fourth broker gives more room.
