---
title: Inside a Kafka cluster
level: advanced
---

## How a broker stores and serves data
Kafka writes every event to disk, and still a broker can move hundreds of megabytes each second. The reason is not a clever cache of its own. It is a file layout that lets the operating system do what it does best.

### Files of a partition

Each partition replica is a folder. Each segment is a group of files, named after the offset of its first event.

```text
orders-0/
  00000000000000000000.log
  00000000000000000000.index
  00000000000000000000.timeindex
  00000000000000052113.log
  00000000000000052113.index
  00000000000000052113.timeindex
```

The `.log` file holds the events. The `.index` file maps offsets to byte positions. It is **sparse**: it has an entry only for about every 4 KB of data, so it stays small enough to be kept in memory. The `.timeindex` does the same for timestamps and is used when you ask for "the offset at 9 o'clock".

To find offset 52190, the broker first picks the segment by its name, then looks up the nearest smaller entry in the index, and then reads forward.

```python
from bisect import bisect_right

segments = [0, 52113, 98004]
index = {52113: [(52113, 0), (52150, 4096), (52188, 8200), (52230, 12310)]}


def locate(offset):
    base = segments[bisect_right(segments, offset) - 1]
    entries = index[base]
    place = bisect_right([entry[0] for entry in entries], offset) - 1
    near, position = entries[place]
    return base, position, offset - near


base, position, steps = locate(52190)
print(f"file {base:020}.log, start at byte {position}, skip {steps} events")
```

Output:
```text
file 00000000000000052113.log, start at byte 8200, skip 2 events
```

### Batches all the way

The producer groups events into a batch, compresses the batch, and sends it. The broker checks it and writes it **as it is**. The follower copies the same bytes, and the consumer receives the same bytes and unpacks them. The broker does not unpack and pack each event, which saves a lot of work. This is also why the batch size of your producer influences the whole chain.

> If the topic setting `compression.type` names another codec than the producer uses, the broker must compress again. Leave it at the default value `producer`.

### Page cache and zero copy

The broker writes to files, but the write first goes into the **page cache**, memory that the operating system manages. The system writes it to disk a little later. Consumers that are nearly up to date read from this same memory, so there is almost no reading from disk.

This has a surprising result: Kafka does not wait for the disk before it confirms a write. Its safety comes from **replication**, not from the disk of one machine. If one broker loses power, the last events may be missing on its disk, but the other in-sync replicas have them. That is why replicas should be in different racks or zones with separate power.

To send data to a consumer, the broker can ask the operating system to copy directly from the page cache to the network. This is called **zero copy**, because the data does not pass through the memory of the Java process. With TLS, the data must be encrypted, so this shortcut is not possible, and the processor has more work.

The practical lesson: give the Java heap a moderate size, often around 6 GB, and leave the rest of the memory to the page cache.

### What an old reader does

A consumer that starts from last week reads data that is no longer in memory. The disk works hard, and the page cache fills with old data. Then other consumers and even producers can get slower. Plan big replays for quiet hours or limit them with a quota.

### The way of a request

1. A network thread reads the request and puts it in a queue.
2. A request handler thread takes it and does the work, such as appending to the log.
3. If the answer must wait, the request is parked. A write with `acks=all` waits for the followers. A fetch with too little data waits for more, up to `fetch.max.wait.ms`.
4. The answer goes back through the network thread.

The parking place is called **purgatory** in Kafka. It lets thousands of requests wait without blocking a thread each.

### Log end offset and high watermark

The leader knows two positions for each partition. The **log end offset** is the next free place. The **high watermark** is the point up to which all in-sync replicas have the data. Consumers can read only up to the high watermark. The distance is normally a few milliseconds of work for the followers.

### Exercise

A broker has 64 GB of memory. A colleague wants to give the Java heap 56 GB "so that Kafka can keep more data in memory". What do you answer?

### Solution

Kafka does not keep the events in its heap. It relies on the page cache, which uses the memory that programs leave free. With a heap of 56 GB, only a small cache remains, more reads go to the disk, and pauses for garbage collection may grow. A heap of about 6 GB, with the rest free for the page cache, is a better start. Then measure.

### Key points

- A partition is a folder of segments, each with a log and two sparse indexes.
- Batches keep the same bytes from producer to disk to consumer.
- Writes and recent reads use the page cache. Safety comes from replicas, not from waiting for the disk.
- Consumers can read only up to the high watermark.

### Questions

Question: Why is Kafka fast although it writes everything to disk?
Answer: It only appends, so the disk works in long runs. It handles batches as they are, without unpacking single events. It lets the page cache of the operating system hold recent data, and it can send data to the network without copying it through its own process.

Question: Does acks=all mean that the data is on disk on all in-sync replicas?
Answer: Not by itself. It means that they have written it to their logs, which may still be in the page cache. The guarantee comes from several machines having the data, so put replicas in places that do not fail together.

Question: How does a broker find an event by its offset?
Answer: The file names give the first offset of each segment, so it picks the segment with a binary search. The sparse index gives a byte position shortly before the offset, and the broker reads forward from there.

Question: Why can one consumer that replays old data slow down others?
Answer: Its data is not in the page cache, so the disk must read it, and it pushes recent data out of the cache. Consumers that were served from memory then need the disk as well. Quotas, tiered storage or quiet hours reduce the effect.

## KRaft, controllers and leader election
Somebody must know which topics exist, which broker leads which partition, and what to do when a broker dies. This is the job of the **controller**. For many years this knowledge lived in a separate system, ZooKeeper. Since version 4, only the built-in way exists, called **KRaft**.

### Roles

Each node has one or both roles:

```properties
process.roles=controller
node.id=1
controller.listener.names=CONTROLLER
listeners=CONTROLLER://controller-1.example.com:9093
controller.quorum.bootstrap.servers=controller-1.example.com:9093,\
  controller-2.example.com:9093,controller-3.example.com:9093
```

- `broker`: stores partitions and serves clients.
- `controller`: takes part in managing the cluster.
- `broker,controller`: both in one process. This is fine for a laptop or a test. In production, keep them apart, so that heavy traffic cannot slow down the controllers.

### The metadata log

The state of the cluster is itself a log, an internal topic with one partition named `__cluster_metadata`. Each change is a record: topic created, broker joined, leader of partition 3 is now broker 2. The controllers keep copies of this log with the **Raft** method. One controller is active and writes. A change is valid when a **majority** of the controllers has stored it.

```python
def survives(controllers, failed):
    majority = controllers // 2 + 1
    return controllers - failed >= majority


for controllers in (1, 2, 3, 4, 5):
    most = max(f for f in range(controllers) if survives(controllers, f))
    print(controllers, "controllers survive", most, "failures")
```

Output:
```text
1 controllers survive 0 failures
2 controllers survive 0 failures
3 controllers survive 1 failures
4 controllers survive 1 failures
5 controllers survive 2 failures
```

The even numbers bring nothing. Use 3 controllers, or 5 for a very important cluster.

The brokers read the metadata log too and keep a copy in memory. So when the active controller dies, the next one already has the full state and takes over quickly. In the old design, a new controller first had to load everything from ZooKeeper, which could take long in a cluster with many partitions.

### When a broker dies

1. Each broker sends heartbeats to the active controller. When they stop for about nine seconds by default, the controller marks the broker as **fenced**.
2. For each partition that the broker led, the controller picks a new leader from the in-sync replicas.
3. It writes the changes to the metadata log. The other brokers read them and begin to lead.
4. Clients get the error "not leader" or lose the connection, ask for new metadata and continue.

A planned stop is smoother. With a **controlled shutdown**, the broker first asks the controller to move its leaders away. So stop a broker with a normal signal and never with a hard kill.

### Leader epochs

Each time a partition gets a new leader, a number is raised, the **leader epoch**. It is stored with the data. Suppose that the old leader comes back. Its log may have events at the end that the others never got. It asks the new leader where its own epoch ended, cuts off everything after that point, and then follows. So all replicas become equal again. The events that were cut had never been confirmed with `acks=all`.

### Preferred leaders

The first replica in the list of a partition is the **preferred leader**. After a restart, a broker has no leaders at first, and the others carry its load. By default, the controller checks from time to time and moves the leadership back to the preferred replicas. You can start this by hand:

```bash
kafka-leader-election.sh --bootstrap-server localhost:9092 \
  --election-type PREFERRED --all-topic-partitions
kafka-metadata-quorum.sh --bootstrap-server localhost:9092 describe --status
```

The second command shows the active controller, the epoch and how far the other controllers are behind.

### Racks and zones

Give each broker its place with `broker.rack=zone-a`. Then Kafka spreads the replicas of each partition over different racks when it creates a topic. With three zones and a replication factor of 3, a whole zone can fail and two replicas remain. The controllers belong in different zones too.

Reading across zones often costs money and time. With `client.rack` set on the consumer and a rack-aware selector on the broker, a consumer can read from a follower in its own zone.

### Exercise

A cluster runs in two zones: brokers 1 and 2 in zone A, 3 and 4 in zone B. There are three controllers, two in zone A and one in zone B. Topics have a replication factor of 3 and a minimum of 2. Zone A fails. What still works?

### Solution

Two of three controllers are gone, so there is no majority, and the cluster cannot elect new leaders or change anything. The partitions also have one or two replicas in zone B, and those with one cannot accept writes with `acks=all`. Two zones are not enough for this goal. Use three zones, with one controller and at least one broker in each.

### Key points

- KRaft keeps the state of the cluster in a replicated log that the controllers manage. No ZooKeeper is needed.
- A majority of controllers must be alive. Use 3 or 5.
- When a broker dies, the controller picks new leaders from the in-sync replicas.
- Leader epochs let a returning broker cut off events that the cluster never confirmed.

### Questions

Question: What does the controller do?
Answer: It manages the metadata of the cluster: topics, partitions, configs, which brokers are alive and who leads each partition. When a broker fails, it chooses new leaders and publishes the change. One controller is active, and the others follow and can take over.

Question: What did KRaft improve compared with ZooKeeper?
Answer: There is one system to run and secure and not two. The metadata is a log that all controllers and brokers follow, so a new controller has the state already and takes over fast. This also allows clusters with many more partitions.

Question: Why use three controllers and not two or four?
Answer: A change needs a majority. Two controllers need both, so one failure stops them. Three survive one failure, and four also survive only one, because the majority is three. So an even number adds cost and no safety.

Question: A failed leader comes back with events that nobody else has. What happens to them?
Answer: It asks the new leader where its old epoch ended and cuts its log at that point. The events are removed. They were not on all in-sync replicas, so a producer with acks=all never got a confirmation for them.

## Rebalances and slow members
A team sees this every day: the lag jumps up, falls and jumps again, and no program crashes. The logs are full of "rebalancing". To fix it, you must know how a group decides who is alive and what happens when that changes.

### Two checks for life

| Check | Setting | Default | Finds |
|---|---|---|---|
| heartbeat | `session.timeout.ms` | 45 s | a dead process or a cut network |
| progress | `max.poll.interval.ms` | 5 min | a process that lives but is stuck |

Heartbeats come from a background thread. So a program that hangs in a slow call still sends them. That is why the second check exists. If your code does not call `poll` in time, the client leaves the group by itself.

Now the bad circle: one batch needs six minutes. The member is removed before it commits. The next member gets the partition, reads the same batch, and is removed too. The group never moves forward, although nobody crashed.

### Eager and cooperative

In the older **eager** way, all members give up all partitions, and then everything is shared out again. The whole group stops for a moment, even if only one member of fifty restarted.

In the **cooperative** way, members keep their partitions and give up only those that must move.

```python
def moved(before, after):
    owner = {p: m for m, parts in before.items() for p in parts}
    now = [(p, m) for m, parts in after.items() for p in parts]
    return sorted(p for p, m in now if owner.get(p) != m)


before = {"a": [0, 1, 2], "b": [3, 4, 5]}
after = {"a": [0, 1], "b": [3, 4], "c": [2, 5]}
print("eager stops:      ", sorted(p for parts in before.values() for p in parts))
print("cooperative stops:", moved(before, after))
```

Output:
```text
eager stops:       [0, 1, 2, 3, 4, 5]
cooperative stops: [2, 5]
```

In the classic protocol, you choose this with the assignment strategy:

```properties
partition.assignment.strategy=\
  org.apache.kafka.clients.consumer.CooperativeStickyAssignor
```

"Sticky" means that members keep what they have when possible, so their local caches stay useful.

### The new group protocol

Since version 4.0, a new protocol is ready for production. You turn it on in the client with `group.protocol=consumer`. The broker now computes the assignment, and members change step by step through their heartbeats. No moment exists in which the whole group waits. Settings such as the session timeout and the assignment strategy move from the client to the broker. A running group can be changed member by member.

### Static members

When you deploy, each pod leaves and comes back, and each step causes a rebalance. Give each member a fixed name:

```properties
group.instance.id=billing-1
session.timeout.ms=60000
```

A **static member** does not leave the group when it stops. If it returns with the same name before the session timeout, it gets its old partitions back, and nothing moves. The price is that a really dead member is noticed only after the timeout. The names must be unique, so this fits deployments with stable names.

### Code around a rebalance

When partitions are taken away, finish and commit what you have done for them. A listener gives you the moment:

```java
consumer.subscribe(List.of("orders"), new ConsumerRebalanceListener() {
    @Override
    public void onPartitionsRevoked(Collection<TopicPartition> partitions) {
        consumer.commitSync(finishedOffsets(partitions));
    }

    @Override
    public void onPartitionsAssigned(Collection<TopicPartition> partitions) {
        loadLocalState(partitions);
    }
});
```

These methods run inside `poll`, in your own thread. If the member was removed because it was too slow, it is too late to commit. `onPartitionsLost` is called then, and a commit fails with `CommitFailedException`. This exception nearly always means: your batch took too long.

### Find the cause

1. Search the client log for "leaving group" and the reason. It names the poll timeout when that is the cause.
2. Measure the time for one batch. Compare it with `max.poll.interval.ms`.
3. Look at restarts of the pods, for example because of memory limits or failing health checks.
4. Look for long pauses of the garbage collector, which can stop the heartbeats.

For slow batches, first lower `max.poll.records`, then make the work faster, for example with one database write for many events. Raise the limit only if single events really need the time.

### Exercise

A consumer calls a service that normally answers in 100 ms. It reads 500 records at a time. One afternoon, the service needs 1 second per call. Explain what the group does, and give two changes that keep it stable.

### Solution

A batch now takes 500 seconds, more than the 300 seconds allowed. Members are removed one after the other, commits fail, and the same events are repeated, which gives the slow service even more calls. Lower `max.poll.records` to 100, so that a batch stays under two minutes. And set a short timeout with a pause after several errors in a row, so that the consumer stops calling a sick service and keeps polling with its partitions paused.

### Key points

- Heartbeats show that the process lives. The poll interval shows that it makes progress.
- `CommitFailedException` normally means that the batch took too long.
- Cooperative assignment and the new protocol move only the partitions that must move.
- Static membership avoids rebalances when a member restarts quickly.

### Questions

Question: A group keeps rebalancing and processes the same events again and again, but no process crashes. What is a likely cause?
Answer: Handling one batch takes longer than max.poll.interval.ms, so the consumer is removed before it commits, and the next member repeats the batch. Poll fewer records, speed up the work or raise the limit.

Question: What is the difference between session.timeout.ms and max.poll.interval.ms?
Answer: The session timeout is about heartbeats from a background thread and finds dead processes. The poll interval is about calls of poll in your own thread and finds processes that are alive but stuck or too slow.

Question: How do you deploy a new version of 20 consumers without 40 rebalances?
Answer: Use static membership with a fixed group.instance.id for each instance and a session timeout longer than a restart. Each instance returns to its old partitions without a rebalance. Cooperative assignment or the new protocol reduces the cost of those that remain.

Question: What should a consumer do when partitions are revoked?
Answer: Finish or stop the work on those partitions, commit the offsets of what is done, and drop local state for them. It should be quick, because it runs inside poll and the group waits for it.
