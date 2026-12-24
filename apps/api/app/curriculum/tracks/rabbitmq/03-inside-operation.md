---
title: Inside RabbitMQ and operation
level: advanced
---

## Flow control, memory and long queues
At night, a consumer stops. In the morning, two million messages wait, the broker uses all its memory, and suddenly the **producers** hang too. To understand such a night, you need to know how RabbitMQ protects itself.

### What happens inside

RabbitMQ is written in Erlang. Each connection, each channel and each queue is a small process of its own, and these processes send messages to each other. A single **queue** is handled by one process, for a quorum queue by its leader. So one queue cannot use more than about one CPU core for its central work. Ten queues can use ten cores. This is the most important fact for performance.

```text
socket --> connection --> channel --> exchange lookup --> queue process --> disk
                                                              |
consumer <-- connection <-- channel <-------------------------+
```

The lookup in the exchange is only a function with a table, and it is very fast.

### Two brakes

**1. Flow control of a single connection.** If a queue or the disk cannot keep up, the broker reads more slowly from the fast publishers. In the management page, the connection shows the state `flow`. This is normal for short moments. If it stays, the publisher is faster than a queue or a disk.

**2. Alarms of the whole node.** If the node uses more memory than allowed, or the free disk space falls below its limit, RabbitMQ blocks **all connections that publish**, in the whole cluster. Consumers go on, so that the queues can become shorter.

```ini
vm_memory_high_watermark.relative = 0.6
disk_free_limit.absolute = 5GB
```

0.6 means 60 percent of the memory and is the default in current versions. In a container, make sure that the limit of the container is used and not the memory of the whole machine. The default limit for the disk is only 50 MB, which is much too small for production.

A blocked publisher simply waits in its call. For a web server, this means that all requests hang and the site is down, although only the statistics had a problem. So set a timeout for publishing (`blocked_connection_timeout` in `pika`), and decide what to do then: save the message in an outbox or give up.

### Why long queues are bad

A queue is fast when it is nearly empty, because messages go from the publisher directly to a waiting consumer. A long queue costs disk reads, memory for the index, and time after a restart. More important: a long queue means **delay**. This calculation uses only two numbers:

```python
def report(waiting, publish, consume):
    delay = waiting / consume
    if consume <= publish:
        return f"delay {delay:.0f}s and growing"
    empty = waiting / (consume - publish)
    return f"delay {delay:.0f}s, empty in {empty / 60:.0f} minutes"


print(report(waiting=2_000_000, publish=100, consume=90))
print(report(waiting=2_000_000, publish=100, consume=600))
print(report(waiting=2_000_000, publish=100, consume=2_100))
```

Output:
```text
delay 22222s and growing
delay 3333s, empty in 67 minutes
delay 952s, empty in 17 minutes
```

So your consumers need a reserve. If they are just as fast as the publishers, the queue never recovers from a failure.

### Limits for queues

Protect the node with limits for each queue, best through a policy:

```bash
rabbitmqctl set_policy -p shop limits "^shop\." \
  '{"max-length-bytes": 2000000000, "overflow": "reject-publish"}' \
  --apply-to queues --priority 1
```

A queue has only one active policy at a time, the one with the highest priority. If you want a dead letter exchange **and** a limit, both must stand in the same policy. Many people miss that a new policy switches the old one off.

### Tuning in a sensible order

1. **Consumers.** Measure the time of a task. Often a database query is the brake, not the broker. Then more consumers, up to the point where the database becomes the limit.
2. **Prefetch.** Too small for fast tasks, or too large for slow ones.
3. **Confirms in batches** instead of one after the other.
4. **Several acks at once** with `multiple` for very small tasks.
5. **Smaller messages,** or files in an object store.
6. **Several queues** if one queue process is at its limit. A consistent hash exchange divides the messages.
7. **Fast disks** for quorum queues and streams.

Test with `rabbitmq-perf-test`, a tool of the project. It shows rates and delays for your message size and your type of queue. Numbers from other people say little about your system.

### Exercise

A queue has 540,000 waiting messages. Publishers send 50 a second. A consumer handles 20 a second. You have 3 consumers. How long until the queue is empty? How many consumers do you need, so that it is empty in one hour?

### Solution

3 consumers handle 60 a second, 10 more than arrive. 540,000 / 10 are 54,000 seconds, or 15 hours. For one hour, you need 540,000 / 3,600 = 150 a second more than the 50 that arrive, so 200 in total. That is 10 consumers. Check first whether the database behind them can take 200 tasks a second.

### Key points

- One queue is one process, so a single queue is limited to about one core.
- Memory and disk alarms block all publishers in the cluster, while consumers go on.
- A publisher needs a timeout, or a full broker stops your web application.
- Only one policy is active for each queue, so put all settings into one.

### Questions

Question: What does RabbitMQ do when the memory limit is reached?
Answer: It raises an alarm and blocks all connections that publish, in the whole cluster. Consumers continue, so the queues can shrink. The publishers resume when the alarm is over. The same happens with too little free disk space.

Question: One queue is at its limit, although the server has 16 cores and little load. Why?
Answer: A queue is handled by one process, which cannot use several cores for its main work. Divide the messages over several queues, for example with a consistent hash exchange.

Question: Why should a queue normally be almost empty?
Answer: Waiting messages mean delay for the user, memory and disk for the broker, and a long time for recovery. A queue should take up peaks and then shrink. For keeping data, there are databases and streams.

Question: You add a policy with a length limit, and the dead letter exchange stops working. What happened?
Answer: Only one policy is active for a queue, the one with the highest priority. The new one replaced the old one with the dead letter setting. Put both settings into one policy.

## Clusters, network failures and upgrades
One server can fail. A **cluster** is several RabbitMQ nodes that work as one broker. This lesson explains what a cluster shares, what it does not share, and how you change it without an outage.

### What a cluster shares

| Known on every node | Not automatically copied |
|---|---|
| users, vhosts, permissions | the content of classic queues |
| exchanges, bindings, policies | the messages of one queue, unless its type makes copies |
| the names of all queues | the files and settings on the disk of a node |

In short: the descriptions are everywhere, the messages are not. Only quorum queues and streams have copies of their content. A cluster with only classic queues is therefore not safer than one server. If a node fails, its classic queues are gone until it returns.

A client can connect to any node. If the leader of the queue is on another one, the node passes the messages on. This costs one more hop but works everywhere.

### Building one

All nodes need the same secret, the **Erlang cookie**, and the same large version of RabbitMQ and Erlang. They must reach each other on the ports 4369 and 25672 by name.

```ini
cluster_formation.peer_discovery_backend = classic_config
cluster_formation.classic_config.nodes.1 = rabbit@rabbit-1
cluster_formation.classic_config.nodes.2 = rabbit@rabbit-2
cluster_formation.classic_config.nodes.3 = rabbit@rabbit-3
```

In Kubernetes, use the official **Cluster Operator**. You write an object of the kind `RabbitmqCluster` with `replicas: 3`, and the operator creates the StatefulSet, the services and the cookie.

Take three or five nodes. With two, quorum queues have no advantage: the majority of two is two, so the loss of either one stops them. All nodes should be in one region with a fast network. A cluster over distant regions suffers from every slow line.

### Clients in a cluster

Give the client a list of all addresses, or use a load balancer. Its timeout for idle connections must be longer than the heartbeat. The client must connect again after a failure and create its channel and its consumers anew. Some libraries do this by themselves. `pika` does not, so you write a loop around it:

```python
import time
import pika

nodes = [pika.ConnectionParameters(host=h)
         for h in ("rabbit-1", "rabbit-2", "rabbit-3")]
while True:
    try:
        connection = pika.BlockingConnection(nodes)
        run_consumer(connection)
    except pika.exceptions.AMQPConnectionError:
        time.sleep(3)
```

### When the network breaks

If the nodes run but cannot see each other, you have a **partition**. The danger is that both halves go on and later have different truths. Quorum queues solve this with the majority: only the larger side accepts messages. Since version 4.3, the descriptions of queues and users are stored with the same method (the store is called **Khepri**), so a side without a majority cannot change them.

Older versions have a setting for this case, `cluster_partition_handling`. The value `pause_minority` stops the nodes on the smaller side and is the safe choice there. This setting no longer exists in version 4.3.

### Upgrades node by node

1. Read the release notes. You cannot always jump over versions. For example, the way to 4.3 goes through 4.2.
2. Enable all feature flags in the old version: `rabbitmqctl enable_feature_flag all`. A node of a new version does not start if a required flag is missing.
3. Export the definitions, as shown in the next lesson.
4. For each node, ask first whether the majority remains without it:

```bash
rabbitmq-queues check_if_node_is_quorum_critical
rabbitmq-upgrade drain
# stop the node, update, start it
rabbitmq-diagnostics check_running
rabbitmq-queues rebalance quorum
```

`drain` moves the leaders away and closes client connections, so that clients go to other nodes. After an update, the leaders are unevenly spread, and `rebalance` corrects this.

A different way is **blue-green**: build a new cluster, let the old one forward its messages, move the consumers and then the producers. It costs more, but you can go back at any time.

### Connecting distant places

A cluster is for one place. Between places, there are two tools:

- **Shovel** takes messages from a queue here and publishes them there. Simple and good for moving.
- **Federation** links exchanges or queues of two brokers. The other side gets only what somebody there needs.

Both work with a slow or broken line, because they are normal clients that connect again. Neither is a full copy for emergencies: messages on the way can exist twice or not yet.

### Nodes come and go

A new node does **not** get copies of existing quorum queues by itself. `rabbitmq-queues grow rabbit@rabbit-4 all` adds them. Before you remove a node for good, use `rabbitmq-queues shrink`, and then `rabbitmqctl forget_cluster_node`. If you forget this, a removed node still counts for the majority. This model shows the danger:

```python
def works(members, alive):
    return len(members & alive) > len(members) / 2


members = {"r1", "r2", "r3"}
print("r1 replaced without cleaning:")
print("  r2 and r3 alive:", works(members, {"r2", "r3", "r4"}))
print("  only r3 alive:  ", works(members, {"r3", "r4"}))
members = {"r2", "r3", "r4"}
print("cleaned, r3 and r4 alive:", works(members, {"r3", "r4"}))
```

Output:
```text
r1 replaced without cleaning:
  r2 and r3 alive: True
  only r3 alive:   False
cleaned, r3 and r4 alive: True
```

### Exercise

A team has two nodes and wants to be safe against the failure of one. They use quorum queues. During an update of node 1, all publishers stop. Explain it and recommend a setup.

### Solution

With two copies, the majority is two. If one is stopped, no message can be stored, so the queues refuse work. Two nodes are even worse than one here, because either failure stops everything. Use three nodes in three zones. Before each step of an update, `check_if_node_is_quorum_critical` tells whether the node may be stopped.

### Key points

- A cluster shares names and rights. Only quorum queues and streams copy messages.
- Three or five nodes in one region. Two give no safety.
- Enable all feature flags before an upgrade, and check the quorum before you stop a node.
- New nodes do not get copies by themselves, and removed ones must be taken out of the queues.

### Questions

Question: You have a cluster of three nodes with classic queues. One node fails. What happens?
Answer: The queues on that node are not available until it returns. The others work. The cluster shares only the definitions. For safety of the messages, quorum queues with three copies are needed.

Question: What is a network partition, and how do quorum queues behave?
Answer: The nodes run but cannot reach each other. A quorum queue goes on only on the side with a majority of its copies. The other side refuses messages, so there are never two different states.

Question: How do you update a cluster without stopping the applications?
Answer: Read the release notes, enable all feature flags, then take the nodes one after the other. Check that the node is not needed for a quorum, drain it, update it, wait until it is healthy, and balance the leaders at the end. Clients must connect again by themselves.

Question: What is the difference between a cluster, a shovel and federation?
Answer: A cluster is one broker of several nodes in one place. A shovel is a client that moves messages from one broker to another. Federation links exchanges or queues of separate brokers. The last two tolerate slow and broken lines, a cluster does not.

## Security and configuration that you can repeat
A broker carries orders, addresses and passwords for resets. By default, many installations have one user for all programs, no encryption and a management page open to the whole network. This lesson closes these holes, and then makes the setup repeatable.

### Users and permissions

Create one user for each application. The user `guest` works only from the local machine for a good reason. Delete it in production.

A permission has three regular expressions, for one vhost:

| Right | Allows |
|---|---|
| configure | create and delete queues and exchanges |
| write | publish into an exchange, bind a queue |
| read | consume from a queue, bind to an exchange |

```bash
rabbitmqctl add_user billing
rabbitmqctl set_permissions -p shop billing \
  "^billing\." "^billing\." "^(billing\.|orders$)"
rabbitmqctl set_topic_permissions -p shop shop_app orders "^order\." "^$"
rabbitmqctl list_user_permissions billing
```

`billing` may create and use everything that begins with `billing.`. It may read from the exchange `orders`, which it needs to bind its queue. Binding needs **write** on the queue and **read** on the exchange. This function shows the rule:

```python
import re

user = {
    "configure": r"^billing\.",
    "write": r"^billing\.",
    "read": r"^(billing\.|orders$)",
}


def may(action, name):
    return re.search(user[action], name) is not None


print("create queue billing.paid: ", may("configure", "billing.paid"))
print("bind it to orders:         ",
      may("write", "billing.paid") and may("read", "orders"))
print("publish into orders:       ", may("write", "orders"))
print("read queue shipping.new:   ", may("read", "shipping.new"))
```

Output:
```text
create queue billing.paid:  True
bind it to orders:          True
publish into orders:        False
read queue shipping.new:    False
```

Names with a prefix for each application make such rules possible. This is one more reason for a good naming plan.

### Rights on the management page

These rights are separate and come from **tags**: `management` sees its own vhosts, `monitoring` sees all nodes, `policymaker` may change policies, and `administrator` may do everything. Give people their own accounts, if possible through the login service of the company with OAuth 2 or LDAP. A monitoring system gets `monitoring` and no more.

### Encryption

```ini
listeners.tcp = none
listeners.ssl.default = 5671
ssl_options.cacertfile = /etc/rabbitmq/tls/ca.pem
ssl_options.certfile   = /etc/rabbitmq/tls/server.pem
ssl_options.keyfile    = /etc/rabbitmq/tls/server.key
ssl_options.verify     = verify_peer
ssl_options.fail_if_no_peer_cert = false
management.ssl.port       = 15671
management.ssl.certfile   = /etc/rabbitmq/tls/server.pem
management.ssl.keyfile    = /etc/rabbitmq/tls/server.key
```

Without TLS, the password travels in readable form. The client must check the certificate too, or anyone could pretend to be the broker. With `fail_if_no_peer_cert = true`, each client must also show a certificate. This is mutual TLS.

| Port | Who needs it |
|---|---|
| 5671, 5672 | applications |
| 15671, 15672 | administrators only |
| 15692 | the monitoring system |
| 4369, 25672 | other nodes of the cluster only |

Whoever knows the Erlang cookie and reaches port 25672 controls the node completely. Keep these ports closed for everybody else, and treat the cookie like a root password.

TLS protects only the way. On the disk of the broker, messages lie in readable form. Encrypt the disk, or encrypt sensitive fields in the application. Better still, do not send data that the consumer does not need.

### Settings in the right place

There are three places, and they differ in who can change them later:

| Place | For |
|---|---|
| `rabbitmq.conf` | the node: ports, TLS, memory and disk limits |
| policies | groups of queues: limits, dead letters, times; can be changed while running |
| arguments in the code | what cannot change later: type, `x-single-active-consumer` |

If a limit stands in the code, every change needs a new queue. In a policy, it is one command. An **operator policy** gives upper limits that applications cannot exceed.

### Definitions

All users, vhosts, permissions, exchanges, queues, bindings and policies together are the **definitions**. They can be exported as JSON and loaded again:

```bash
rabbitmqctl export_definitions /tmp/definitions.json
rabbitmqctl import_definitions /tmp/definitions.json
```

The file contains no messages, and passwords only as hashes. It is your backup for the structure and a way to build a test system. With `definitions.import_backend = local_filesystem` and `definitions.local.path`, a new node loads it at the start. Tools such as Terraform or the topology operator for Kubernetes describe the same things as code.

Who creates queues, the application or the platform? Both are common. If the applications do it, they need the right to configure, and two versions may disagree. If the platform does it, there is a review, but every new queue needs a request. A clear rule is more important than which one you take.

### Exercise

The service `mailer` must only consume from the queue `mail.urgent`, which the platform creates. Write the permission. Then test in your head: may it create a queue, may it publish to the default exchange?

### Solution

```bash
rabbitmqctl set_permissions -p shop mailer "^$" "^$" "^mail\.urgent$"
```

The expression `^$` fits only the empty name, so it allows nothing with a real name. It may not create a queue. The default exchange is a special case: for permission checks, it is called `amq.default`, and `^$` does not fit this name. So publishing is refused. If the service must send failed messages itself, it needs the write right for that exchange.

### Key points

- One user for each application, with narrow patterns, and no `guest` in production.
- Binding a queue needs write on the queue and read on the exchange.
- The cookie and the cluster ports give full control, so protect them.
- Put changeable settings into policies, and back up the definitions.

### Questions

Question: Which three permissions does RabbitMQ have, and what are they for?
Answer: Configure for creating and deleting queues and exchanges, write for publishing and for binding a queue, and read for consuming and for binding to an exchange. Each is a regular expression over names in one vhost.

Question: Why are policies better than queue arguments for limits and dead letters?
Answer: Arguments are fixed at creation, and a program with other values gets an error. Policies apply to groups of queues, can be changed while everything runs, and are managed in one place.

Question: What does an export of the definitions contain, and what is missing?
Answer: Users with password hashes, vhosts, permissions, exchanges, queues, bindings and policies. The messages are missing. So it is a backup of the structure and not of the data.

Question: Why must port 25672 not be reachable from outside?
Answer: The nodes of the cluster talk there. Whoever connects with the right Erlang cookie can run any code on the node. Only the other nodes should reach it.

## Monitoring and finding faults
"The emails are late." Where do you look? The broker is in the middle, so its numbers show quickly whether the producer, the broker or the consumer is the problem. This lesson gives you the numbers, the commands and a method.

### The numbers that matter

| Number | What it tells you |
|---|---|
| messages ready | how much work is waiting |
| age of the oldest message, or ready divided by the ack rate | how late you are |
| messages unacked | work in progress, or hanging consumers |
| number of consumers | 0 means that nobody works |
| publish, deliver and ack rate | which side is slow |
| redelivered rate | failures and repeated work |
| connections and channels, and how fast they change | clients that connect again and again |
| memory, free disk, file descriptors | danger for the node |

Good alerts: a queue that grows for 15 minutes, a queue with messages and without consumers, a dead letter queue that is not empty, any alarm for memory or disk, a quorum queue without a leader or with missing members, and a high rate of new connections.

The length alone is a poor alert. 10,000 messages are nothing for a consumer that does 5,000 a second, and a catastrophe for one that needs a minute for each.

### Commands

```bash
rabbitmqctl list_queues -p shop name type messages_ready \
  messages_unacknowledged consumers
rabbitmq-diagnostics status
rabbitmq-diagnostics check_local_alarms
rabbitmq-diagnostics memory_breakdown
rabbitmqctl list_connections name user state
rabbitmq-queues quorum_status -p shop shop.emails
rabbitmq-diagnostics log_tail
```

For permanent monitoring, enable the plugin `rabbitmq_prometheus`, which offers metrics on port 15692. The management page is good for a look at the moment, but it keeps only short histories.

### Reading a queue

Most problems can be recognized from four numbers. This program contains the rules as a table that you can learn:

```python
def diagnose(ready, unacked, consumers, ack_rate):
    if consumers == 0 and ready:
        return "no consumer: crashed, or cannot connect"
    if ready and unacked and ack_rate == 0:
        return "consumers hang: look at their logs and at what they call"
    if not ready and unacked > 1000:
        return "prefetch too large, or acks are missing"
    if ready > 1000:
        return "consumers too slow: measure one task, then add more"
    return "healthy"


for queue in [
    ("mail", 5200, 0, 0, 0),
    ("import", 300, 40, 4, 0),
    ("image", 0, 9000, 2, 15),
    ("orders", 80000, 60, 6, 120),
    ("audit", 3, 5, 2, 200),
]:
    print(f"{queue[0]:7}{diagnose(*queue[1:])}")
```

Output:
```text
mail   no consumer: crashed, or cannot connect
import consumers hang: look at their logs and at what they call
image  prefetch too large, or acks are missing
orders consumers too slow: measure one task, then add more
audit  healthy
```

### Frequent faults

| Symptom | Likely cause | Next step |
|---|---|---|
| publishers hang | memory or disk alarm | `check_local_alarms`, free space, start consumers |
| connection closed after 60 seconds | no heartbeats, handler blocks | long work in another thread |
| `PRECONDITION_FAILED - unknown delivery tag` | ack twice, or on another channel | confirm once, on the same channel |
| `delivery acknowledgement ... timed out` | no ack within 30 minutes | shorter tasks, or a higher timeout |
| messages vanish | no binding, `auto_ack`, length limit, time limit | alternate exchange, look at policies |
| same message again and again | requeue after a permanent error | reject without requeue, delivery limit |
| thousands of new connections each minute | a connection for each message | one long connection |
| `NOT_ALLOWED - vhost not found` | wrong vhost in the address | check the end of the address |

### Looking at messages

In the management page, `Get messages` shows the content. Be careful with the mode: `Ack message requeue false` **removes** what you read. Use the mode with requeue, and know that the messages are then marked as redelivered and that a delivery limit may count.

The **firehose** and the tracing plugin copy every message for a search. They are heavy, so use them only for a short time and never by default. A better way is to log `message_id` and `correlation_id` in every producer and consumer. Then you can follow one order through all services.

### A method

1. **Which queue?** Find the one that grows.
2. **Which side?** Compare the publish rate with the ack rate, and both with yesterday.
3. **Is the consumer alive, and what does it wait for?** Usually a database or another service.
4. **Is the node healthy?** Alarms, disk, memory, log.
5. **What changed?** A release, a new policy, more traffic.
6. **Help first.** More consumers, a pause for unimportant producers, a separate queue for the broken kind of message. Then repair the cause.

Never empty a queue to make an alert disappear. `purge_queue` deletes orders of real customers and cannot be undone. If a queue must become empty quickly, move the messages into another queue with a shovel and work on them later.

### Exercise

At 11:00, all web requests of a shop hang. The log of the broker says `disk resource limit alarm set`. The queue `stats` has 9 million messages and no consumers since Friday. Give the steps for the next ten minutes and for the next week.

### Solution

In the next ten minutes: the disk alarm blocks all publishers, so the shop hangs when it sends events. Free space quickly. Start the consumer of `stats`, or, if the owner agrees that the statistics can be lost, purge this queue. Check that the alarm is gone. In the next week: a limit with a policy for `stats`, an alert on queues without consumers, a timeout for publishing in the shop together with an outbox, and an own vhost or an own broker for data that is not important.

### Key points

- Watch the delay, the consumers and the dead letter queue, not only the length.
- Ready, unacked, consumers and ack rate show which side has the problem.
- Hanging publishers usually mean a memory or disk alarm.
- Never purge a queue without the owner of the data.

### Questions

Question: A queue has many ready messages and zero consumers. What do you do?
Answer: The consuming program does not run or cannot connect. I check its process and its log for errors with the login, the vhost or a crash at the start. After it runs, I watch whether the ack rate is higher than the publish rate.

Question: Ready is 0, but unacked is 9,000 with two consumers. What does this tell you?
Answer: The consumers hold everything because the prefetch is very large, or they do not send acks. New consumers would get nothing. Set a sensible prefetch and check that each path of the handler sends an ack or a reject.

Question: How do you find out why single messages disappear?
Answer: Go through the ways to lose one: no binding for the key, auto_ack, a length or time limit without a dead letter exchange, a queue that is not durable. An alternate exchange, a dead letter queue and logs with the message id show the place.

Question: Which alert would you create first for a broker?
Answer: Memory and disk alarms, because they stop all publishers. Then queues with messages but without consumers, queues whose delay grows, and dead letter queues that are not empty.
