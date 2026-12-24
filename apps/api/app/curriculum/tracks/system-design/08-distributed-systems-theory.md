---
title: Agreement, time and consistency
level: advanced
---

## CAP and the consistency models
When data lives on several machines, two questions follow you. What does a reader see right after a write? And what happens when the machines cannot reach each other? This lesson gives you exact words for both.

### CAP: a choice during a break

Three properties are in the name:

- **Consistency**: every read sees the latest confirmed write, as if there were one copy. (This is not the C in ACID, which is about your own rules.)
- **Availability**: every working machine answers each request without an error.
- **Partition tolerance**: the system goes on although the network between machines is broken.

A break in the network, a **partition**, will happen sometime. You cannot choose to have none. So the real statement is: during a partition, a machine that is cut off can either refuse (and stay consistent) or answer with what it has (and stay available). It cannot do both.

```text
client X -> [A: balance 100] --- broken --- [B: balance 100] <- client Y
X takes 80 at A. Y asks B for the balance.
B refuses           -> consistent, not available  (CP)
B answers 100       -> available, not consistent  (AP)
```

"We choose CA" makes no sense for a system on several machines. It only means that nobody has thought about the break.

### PACELC: the rest of the time

Most of the time the network works. Then the choice is another one: latency or consistency. If each write waits for copies in three places, reads are correct and writes are slow. **PACELC** says it in one line: if there is a partition (P), choose availability (A) or consistency (C), else (E) choose latency (L) or consistency (C). This second part affects every request on every day, so it often matters more.

### A ladder of models

Between "always the newest" and "at some time" there are useful steps.

| Model | Promise | Example |
|---|---|---|
| Linearizable (strong) | after a write is confirmed, everyone sees it | locks, unique names, seats |
| Sequential | everyone sees the same order, perhaps late | a replicated log |
| Causal | an effect is never seen before its cause | comments and answers |
| Read your writes | you see your own changes | profile page |
| Monotonic reads | you never go back in time | a feed that you reload |
| Eventual | without new writes, all copies become equal | counters, DNS |

**Eventual consistency** alone promises little: no time limit, and no order. In practice the delay is short, but your design must work when it is not.

Read your writes and monotonic reads are promises for one user in one session. They cost little, and they remove most confusion. So a common choice is eventual consistency between users and read your writes for oneself.

### Linearizable or serializable?

These two words are often mixed up. **Serializable** is about transactions with several objects: the result is as if they ran one after the other, in some order. That order need not follow the clock. **Linearizable** is about single objects and real time: as soon as a write is confirmed, no later read may miss it. A database that offers both together is called strictly serializable.

### Seeing the difference

The small model has two copies. In the strong mode, a write is confirmed only when both have it. In the eventual mode, one is enough.

```python
class Store:
    def __init__(self, strong):
        self.strong = strong
        self.copies = [{"x": 1}, {"x": 1}]
        self.connected = True

    def write(self, key, value):
        if self.strong and not self.connected:
            return "refused"
        self.copies[0][key] = value
        if self.connected:
            self.copies[1][key] = value
        return "ok"

    def read_second(self, key):
        return self.copies[1][key]


for strong in (True, False):
    store = Store(strong)
    store.connected = False
    print("strong" if strong else "eventual",
          store.write("x", 2), store.read_second("x"))
```

Output:
```text
strong refused 1
eventual ok 1
```

The strong store refuses, and the reader sees a value that is still correct. The eventual store accepts, and the reader sees an old value.

### Choose per kind of data

Do not give one answer for the whole system. In a shop, the last item in stock and payments need strong rules, because mistakes cost money. Ratings and recommendations may be old. A shopping cart may accept changes on both sides of a break and merge them later. Always say what the user will see: "During a break, the checkout shows an error for some users, and browsing works for everyone."

> When you hear "consistent" in an interview, ask which kind is meant. Naming two or three models with an example shows more than drawing the CAP triangle.

### Exercise

Give a model for each: a like counter, the text of a direct message with its replies, a check whether a username is free, and the settings page of a user.

### Solution

- Like counter: eventual. A difference of some seconds hurts nobody.
- Message and replies: causal, so that no reply appears before the message that it answers.
- Free username: linearizable, or two people get the same name.
- Settings page: read your writes, so that the user sees the change that was just saved.

### Key points

- During a partition you choose between refusing and answering with possibly old data.
- Without a partition, you choose between latency and consistency.
- Read your writes and monotonic reads are cheap and remove most user confusion.
- Linearizable is about real time and single objects, serializable about whole transactions.
- Choose per kind of data, and say what the user sees.

### Questions

Question: Explain CAP in two sentences.
Answer: When the network between replicas breaks, a replica must either refuse some requests to stay consistent or answer them and risk old or conflicting data. Without a break you can have both, so the theorem is about behavior during a partition, not about three free choices.

Question: What does PACELC add?
Answer: It adds the normal state. Even when the network works, you trade latency for consistency, because waiting for other replicas takes time. This choice affects each request, while partitions are rare.

Question: What does eventual consistency promise, and what not?
Answer: It promises that all copies become equal if no new writes arrive. It does not say when, and it does not promise any order or that you see your own writes. Those need extra guarantees.

Question: In one shop, which data is strongly consistent and which is not?
Answer: Payments and the decision about the last item in stock need strong rules, because an error costs money and trust. Product texts, ratings and recommendations may be seconds or minutes old. The cart can accept writes everywhere and merge.

## Time, clocks and the order of events
Two servers write to the same document. Server A says 10:00:00.120, and server B says 10:00:00.118. Was B first? You cannot know. Each machine has its own clock, and clocks drift. This lesson explains why time is not a good judge in a distributed system, and what to use.

### Why clocks lie

A quartz clock goes wrong by some seconds per day. Machines correct themselves over the network with a protocol called **NTP**. Inside a data center the difference is then often a few milliseconds or less, but it can be much more after a problem. A correction can also set the clock back, so a later moment gets an earlier time.

Computers offer two clocks:

| Clock | Use | Never use it for |
|---|---|---|
| Wall clock | show dates to people, log lines | measuring how long something took |
| Monotonic clock | timeouts, durations | comparing two machines |

The **monotonic clock** only goes forward, but its start point has no meaning outside the machine.

### Happened before

Often you do not need the time. You need the order of cause and effect. Event a **happened before** b if they are on the same machine and a came first, or if a is the sending of a message and b its receipt, or through a chain of such steps. If neither happened before the other, they are **concurrent**. This does not mean "at the same time". It means that neither could know about the other.

### Lamport clocks

A **Lamport clock** is a simple counter per machine. Add one for each event. Send the counter with each message. A receiver sets its own counter to the larger of the two, plus one. If a happened before b, then a has the smaller number. Together with the machine name to break ties, this gives one total order that all machines agree on.

The reverse is not true. A smaller number does not prove that an event came first. So Lamport clocks cannot tell you that two events were concurrent.

### Version vectors

To find conflicts, keep one counter per machine. This is a **vector clock** or, for versions of data, a **version vector**. Compare two of them: if all counters of one are greater or equal, it is newer. If each has at least one larger counter, the changes were concurrent, and there is a real conflict.

```python
def compare(a, b):
    machines = a.keys() | b.keys()
    a_ahead = any(a.get(m, 0) > b.get(m, 0) for m in machines)
    b_ahead = any(b.get(m, 0) > a.get(m, 0) for m in machines)
    if a_ahead and b_ahead:
        return "conflict"
    if a_ahead:
        return "first is newer"
    return "second is newer" if b_ahead else "equal"


start = {"A": 1}
edit_on_a = {"A": 2}
edit_on_b = {"A": 1, "B": 1}
merged = {"A": 2, "B": 1}
print(compare(edit_on_a, start))
print(compare(edit_on_a, edit_on_b))
print(compare(merged, edit_on_b))
```

Output:
```text
first is newer
conflict
first is newer
```

After a conflict, the application merges the two values, and the merged version has the larger number of each counter. With last write wins, one of the two edits would vanish, and nobody would know.

### Ids that sort by time

You often need ids that are unique across machines without asking a central place. Three common ways:

- **Random 128-bit ids** (UUID version 4). No coordination, and in practice no collisions. But they are in no order, so in a B-tree each insert goes to another block, which is slow for large tables.
- **Time-ordered ids**. The front part is the time in milliseconds, the rest is random (UUID version 7) or a machine number and a counter in 64 bits, a scheme that is often called snowflake. New ids are near each other, so inserts are fast, and you can sort by id.
- **Ranges from a central place**. A server fetches a block of 1,000 numbers and hands them out alone. The center is asked rarely.

```python
def make_id(milliseconds, machine, counter):
    return milliseconds << 22 | machine << 12 | counter


def read_id(value):
    return value >> 22, value >> 12 & 1023, value & 4095


first = make_id(1_700_000, 5, 0)
second = make_id(1_700_000, 5, 1)
later = make_id(1_700_001, 2, 0)
print(first < second < later)
print(read_id(second), later.bit_length() <= 63)
```

Output:
```text
True
(1700000, 5, 1) True
```

Ten bits allow 1,024 machines, and 12 bits allow 4,096 ids per machine and millisecond. If the clock goes back, the generator must wait or refuse, or it could give out an id twice. Such ids are only roughly in order between machines, because clocks differ. They also show when something was created, which can be a secret in public addresses.

> For the order of messages in one chat, let one place give the numbers: the shard that owns the conversation. A simple counter there is better than any clock.

### Exercise

Two servers write log lines with wall clock times. A trace shows that the answer was received 3 milliseconds before the request was sent. Explain it, and say how you would order the lines correctly.

### Solution

The clocks of the two servers differ by more than the travel time of the message. The clock of the receiver is behind. For the order, use cause and effect: pass an id of the request and a counter of the step along with the call, so that a line knows which step came before. Tracing systems store the parent of each step for this reason. For durations, use the monotonic clock on one machine only.

### Key points

- Wall clocks differ between machines and can go back. Use monotonic clocks for durations.
- Lamport clocks give an order that respects cause and effect, but they do not find conflicts.
- Version vectors can tell newer from concurrent.
- Time-ordered ids are unique without a center and insert well into B-trees.
- For strict order, let one owner number the events.

### Questions

Question: Why should you not use timestamps from different servers to decide which write was last?
Answer: The clocks differ and can be corrected backward, so the write with the higher time may be the earlier one. A confirmed change can be lost without notice. Use a version from one owner, a log position or a version vector.

Question: What is the difference between a Lamport clock and a vector clock?
Answer: A Lamport clock is one counter. If a caused b, a has the smaller number, but a smaller number proves nothing. A vector clock has a counter per machine and can show that two events are concurrent, so it finds conflicts. It needs more space.

Question: Why are random UUIDs slow as primary keys in some databases?
Answer: The rows or the index are sorted by key in a B-tree. Random keys land in random blocks, so many blocks must be read and changed, and memory is used badly. Time-ordered ids go to the end and touch few blocks.

Question: What happens to a time-based id generator when its clock is set back?
Answer: It could produce the same time and counter again and give out duplicate ids. It should remember the last time that it used and wait until the clock has passed it, or refuse to work and raise an alarm.

## Consensus, leader election and distributed locks
Several machines must agree on one thing: who is the leader, which entry is number 58 in the log, who holds a lock. Machines crash and messages get lost, and still two machines must never decide differently. This is **consensus**. It is the base below safe failover, configuration stores and many databases.

### Majorities

The central idea is the majority. With five machines, any group of three shares at least one machine with any other group of three. So two groups can never decide different things without someone noticing.

| Machines | Majority | Failures it survives |
|---|---|---|
| 1 | 1 | 0 |
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |
| 7 | 4 | 3 |

Four machines survive no more failures than three, so odd numbers are usual. When the network divides five machines into three and two, the group of three goes on, and the group of two stops. That is how split brain is prevented.

### How Raft works

**Raft** is a consensus algorithm made to be understood. An older one is called **Paxos**, and both rest on majorities. In Raft, each machine is a follower, a candidate or the leader.

1. Time is divided into **terms**, numbered 1, 2, 3 and so on. Each term has at most one leader.
2. The leader sends heartbeats. A follower that hears nothing for a random time, for example 150 to 300 milliseconds, becomes a candidate, raises the term, and asks all others for their vote.
3. Each machine votes once per term, and only for a candidate whose log is at least as new as its own. With a majority of votes, the candidate is leader. The random times make it unlikely that two start together.
4. Clients send commands to the leader. It adds the command to its log and sends it to the followers.
5. When a majority has stored the entry, it is **committed**. The leader carries it out and answers the client.

A committed entry is never lost: any later leader needs votes from a majority, and at least one of these voters has the entry and refuses a candidate that lacks it. An old leader that comes back sees a higher term and becomes a follower.

```python
def commit_index(stored, machines):
    """stored: last log entry that each machine has, leader included"""
    majority = machines // 2 + 1
    return sorted(stored, reverse=True)[majority - 1]


print(commit_index([9, 9, 7, 5, 4], 5))
print(commit_index([9, 9, 9, 5, 4], 5))
print(commit_index([9, 4, 4], 3))
```

Output:
```text
7
9
4
```

In the first line, three machines have entry 7, so all entries up to 7 are committed. (Real Raft adds one condition: the leader counts copies only for entries of its own term.)

Each decision costs a round trip to a majority and a write to disk. So consensus is used for small and important data, or each shard of a database runs its own group. You will rarely write it yourself. You use a coordination service that has it inside.

### Leases

A leader or a lock holder can die, so a right must end by itself. A **lease** is a lock with a time limit. The holder renews it, for example every 3 seconds for 10 seconds. If it dies, the lease ends, and another machine can take it.

### Why a lock with a time limit is not enough

A worker takes a lock for 10 seconds. Then its process stops for 15 seconds, because of a long memory cleanup or a frozen virtual machine. The lease ends, and another worker takes the lock and writes. Now the first one wakes up. It believes that it still has the lock, and writes too.

The answer is a **fencing token**. The lock service gives a number that grows with each new holder. Every write carries the number, and the storage refuses a number that is smaller than the largest it has seen.

```python
class Storage:
    def __init__(self):
        self.highest = 0
        self.text = ""

    def write(self, token, text):
        if token < self.highest:
            return f"refused token {token}"
        self.highest = token
        self.text = text
        return f"accepted token {token}"


storage = Storage()
print(storage.write(33, "from worker A"))
print(storage.write(34, "from worker B"))
print(storage.write(33, "late write from A"))
print(storage.text)
```

Output:
```text
accepted token 33
accepted token 34
refused token 33
from worker B
```

So the storage must help. If it cannot check numbers, the lock only makes double work rare. It does not make it impossible. That may be enough: if two workers build the same report, you waste some time. If two workers pay the same invoice, you need fencing or idempotency.

### Do you need a lock at all?

Often a condition in the database does the job: `UPDATE jobs SET owner = 'w7' WHERE id = 5 AND owner IS NULL`. One statement, no lock service. Prefer it when all the data is in one database.

> Never build your own leader election with "the server with the smallest address is the leader". During a network break, both sides will find a smallest one.

### Exercise

A cluster has six machines in two data centers, three in each. The line between the centers breaks. What happens? How would you change the setup so that the loss of one center does not stop the system?

### Solution

The majority of six is four. Each side has only three, so neither can elect a leader, and all writes stop. Use an odd number and a third place: for example two machines in each of the two centers and one in a third location. If any one location is lost, at least three of the five remain, and they are a majority.

### Key points

- Two majorities always overlap, so two different decisions cannot both pass.
- 2f + 1 machines survive f failures, and even numbers bring nothing extra.
- In Raft, one leader per term adds entries, and an entry is committed when a majority has it.
- A lease ends by itself, but a paused holder can wake up too late. Fencing tokens stop its writes.
- Prefer a conditional update in one database over a lock service.

### Questions

Question: Why do consensus groups have three or five members, not two or four?
Answer: A majority must be reachable. Two members survive no failure, three survive one, four also survive only one, and five survive two. So an even number costs a machine and gives nothing. More than seven makes each decision slower.

Question: What prevents split brain in Raft?
Answer: A leader needs votes from a majority, and each machine votes once per term, so a term has at most one leader. An old leader on the smaller side cannot get a majority for new entries, so it commits nothing, and it steps down when it sees a higher term.

Question: What is a fencing token?
Answer: It is a number that grows each time a lock is given out. The holder sends it with every write, and the storage refuses writes with a smaller number than it has already seen. So a holder that was paused and lost its lease cannot do damage later.

Question: Would you run all writes of a social network through one consensus group?
Answer: No. Each entry needs a majority and passes one leader, so one group has a clear limit. Large databases divide the data into shards with one group each, and use a single group only for small central data such as configuration and shard locations.
