---
title: Disasters, cost, data and migration
level: advanced
---

## Backup and disaster recovery
Several zones protect you against a failed data center. They do not protect you against a deleted table, a stolen administrator role, a bad deployment that destroys data, or a problem of a whole Region. For these you need a plan for **disaster recovery** (DR).

### Two numbers first

- **RTO** (recovery time objective): how long may the system be down?
- **RPO** (recovery point objective): how much data may be lost, measured in time?

Ask the business for each system, together with what an hour of downtime means. The start page and the monthly report do not need the same plan. "Zero for everything" is a wish and not an answer, because each step towards zero costs much more.

### Four strategies

| Strategy | In the second Region | RTO | RPO |
|---|---|---|---|
| Backup and restore | only backups | hours to a day | hours |
| Pilot light | data is copied, servers are off | tens of minutes to hours | minutes or less |
| Warm standby | a small running copy | minutes | seconds to minutes |
| Active-active | full service in both | near zero | near zero, with conflicts to solve |

Cost and effort grow from top to bottom. The difference between pilot light and warm standby is a common question: a **pilot light** cannot answer a request until you start and scale things, and a **warm standby** can, only for less traffic.

### How data gets to the other Region

| Data | Way |
|---|---|
| S3 | cross-Region replication |
| Aurora | Global Database |
| RDS | read replica in the other Region, or copied snapshots |
| DynamoDB | global tables |
| EBS, EFS | AWS Backup copies, EFS replication |
| Images, secrets | replication in ECR and Secrets Manager |

Most of these are asynchronous. So the newest writes can be missing. Think beforehand about what happens with an order that was confirmed to the customer and did not arrive.

Replication is **not a backup**. It copies a deletion too, within seconds. You need both.

### Backups that survive an attack

**AWS Backup** makes backups for many services by one plan: how often, how long, and copies to other places. Protect against somebody with administrator rights:

1. Copy the backups to a separate account, to which hardly anybody has access.
2. Turn on **Vault Lock** in compliance mode, so that nobody can delete a backup before its time.
3. Encrypt them with a key of that account.
4. Test a restore every month, by a script, and measure the time.

The last point is the one that is skipped. A backup that was never restored is only a hope.

### The switch

The switch itself has traps:

- **Who decides?** A half-broken Region is the hard case. Write down the conditions and the names. An automatic switch between Regions can do harm when the check itself is wrong.
- **Fence the old side.** If the old Region wakes up and accepts writes, you have two different truths. Stop its writes before the new side starts.
- **Use what already runs.** During a large outage, many customers try to create servers in the same second Region. Capacity that must be created then may not exist. This is the case for a warm standby.
- **Do not depend on the control plane of the broken Region**, and not on a build system that lives there.
- **Plan the way back.** Returning needs copying the data in the other direction, and it is a second planned switch.

### Practice

Run a **game day** twice a year. Switch over for real in test, and later in production in a quiet hour. **AWS Fault Injection Service** can stop instances, add delay or cut off a zone on purpose, with a stop condition by an alarm. Write down each surprise: a certificate missing in the second Region, a quota that was never raised, a fixed address in a config file.

### Exercise

An online pharmacy has: a shop with orders (RTO 30 minutes, RPO 1 minute), a product search that can be rebuilt from the database, and an archive of invoices (RTO 2 days, RPO 1 day). Choose a strategy for each.

### Solution

- **Orders**: warm standby. Aurora Global Database has a lag of about a second, which fits the RPO. The app runs in the second Region with two small copies and grows after the switch. Starting everything from nothing in 30 minutes, during an outage, would be a risk.
- **Search**: no copy of the data. The index is built again from the database in the second Region by a job, and until then the shop shows a simple list. Measure how long the build takes.
- **Invoices**: backup and restore. S3 replication to a bucket in another account, with Object Lock, is even better than required and simple.

Three systems, three answers. One strategy for all would be either too slow or a waste.

### Key points

- RTO is allowed downtime and RPO is allowed loss of data, set by the business per system.
- A pilot light must be started, and a warm standby already answers.
- Replication copies mistakes, so you also need backups that nobody can delete.
- Test restores and switches regularly, and write down the real times.

### Questions

Question: Explain RTO and RPO, and give an example.
Answer: RTO is how long a system may be unavailable, and RPO is how much recent data may be lost. With nightly backups the RPO is up to 24 hours, and if a restore takes four hours, the RTO cannot be less than four. The business sets them for each system, and they decide the strategy.

Question: What is the difference between a pilot light and a warm standby?
Answer: Both copy the data all the time. In a pilot light the servers are off or missing, so it cannot serve requests until they are started. A warm standby runs a small complete copy that serves requests at once and only needs to grow. The standby recovers faster and costs more.

Question: You replicate your bucket and database to another Region. Why do you still need backups?
Answer: Replication copies every change, including deletions, corrupt data and encryption by an attacker. Only backups with a history let you go back to a point before the damage. They should be in a separate account and locked against deletion.

Question: Why can an automatic failover between Regions be a bad idea?
Answer: The check may be wrong or the failure partial, and a switch can lose the last writes or create two active writers. Many teams automate every step but let a person start it by clear rules. Failover between zones is different, since copies there are synchronous, and it should be automatic.

## Cost control and choosing the right size
On AWS an engineer spends money with each line of configuration. Nobody asks a purchasing department. So cost is a property of the design, like speed, and you should be able to talk about it without knowing a single price by heart.

### What you pay for

Nearly every bill has the same few kinds of items:

- **Time**: instances, databases, load balancers, NAT gateways, for each hour or second, used or not.
- **Amount stored**: S3, EBS, snapshots, logs.
- **Requests**: Lambda calls, DynamoDB units, KMS calls.
- **Data that moves**: out to the internet, between Regions, between zones, and through NAT gateways.

The last kind surprises most teams. Data coming in from the internet is free. Data going out is not. Two services that talk a lot across zones pay in both directions.

### First see, then act

1. **Tags**: activate `team`, `service` and `environment` as cost allocation tags. What has no tag cannot be assigned to anybody.
2. **Cost Explorer**: group by service, then by usage type. "EC2 - Other" hides NAT gateways, EBS and traffic.
3. **Budgets** and **Cost Anomaly Detection** send a message to the team that causes the cost.
4. **Data exports** (cost and usage report) to S3, queried with Athena, for the details.

Compute a **unit cost**, such as the cost per 1,000 orders. If the bill doubles and the orders triple, you did well.

### The usual savings, in a good order

| Step | Examples |
|---|---|
| Delete | unattached volumes, old snapshots, forgotten test systems, unused addresses |
| Switch off | test systems at night and at weekends, about 70 percent of the hours |
| Right size | smaller instances where CPU and memory stay low |
| Modernize | `gp2` to `gp3`, Graviton processors, newer generations |
| Move data | S3 lifecycle rules, log retention, gateway endpoints |
| Commit | Savings Plans or reserved instances for the steady rest |
| Redesign | caching, queues, serverless for uneven load |

Commit **after** you have made things smaller. Otherwise you promise to pay for waste for years.

**Compute Optimizer** suggests sizes from measured use. It needs the CloudWatch agent for memory, otherwise it only knows the CPU. Before you make a database smaller, look at the peaks of a whole month, not at one quiet week.

### Commitments

A **Savings Plan** is a promise to use a certain amount per hour for one or three years. *Compute* plans cover EC2, Fargate and Lambda in any Region. *EC2 Instance* plans give more, for one family in one Region. Cover the level that you never fall below, maybe 70 to 80 percent of the normal use, and leave the rest On-Demand and Spot.

```python
def steady_level(hourly_use, share_of_hours=0.9):
    ordered = sorted(hourly_use, reverse=True)
    return ordered[int(len(ordered) * share_of_hours) - 1]


day = [4] * 8 + [10] * 10 + [16] * 2 + [6] * 4
print(steady_level(day), max(day), sum(day) / len(day))
```

Output:
```text
4 16 7.833333333333333
```

The function returns the level that is reached in at least 90 percent of the hours, here 4 instances. A commitment for 4 is always used. One for the average of 8 would be partly unused for half of the day.

### Is serverless cheaper?

It depends on the load. Lambda and on-demand tables cost nothing when idle, which is perfect for small or uneven traffic. With a constant high load, a container that is busy all the time usually costs less per request. Compare at your real traffic, and include the hours of people who run the servers.

### Traps in a design

- A NAT gateway for traffic to S3, where a gateway endpoint would be without charge.
- Debug logs of a busy service, sent to CloudWatch and kept forever.
- A Lambda function that calls itself through S3 or SQS.
- Many small objects moved to a cold S3 class, where the fee per object exceeds the saving.
- KMS calls for each of a billion objects without bucket keys.
- Copies between Regions that nobody needs.

### Exercise

A test environment has 12 instances, a Multi-AZ database and three NAT gateways, and runs all the time. It is used on workdays from 8 to 18. List what you change, and compute how many hours per week can be saved.

### Solution

- Stop instances and the database outside working hours, by a schedule (EventBridge Scheduler or the instance scheduler solution). A week has 168 hours and the team needs 50, so about 118 hours, or 70 percent, are saved for these.
- One zone is enough for test: one NAT gateway in place of three, and a database without a standby.
- Smaller instance types and Spot, since an interruption does no harm there.
- Create it by code, so that it can be deleted fully at the weekend.

NAT gateways and load balancers cannot be stopped, only deleted. This is why deleting the whole environment saves more than stopping its servers. A database that was stopped starts again by itself after seven days, so the schedule must stop it each time.

### Key points

- You pay for time, storage, requests and moved data, and moved data is the one people forget.
- Delete and shrink first, and commit last.
- Tags and a unit cost make spending visible to the team that causes it.
- Serverless wins with uneven load, and busy containers win with constant load.

### Questions

Question: The bill has doubled this month. How do you find the reason?
Answer: In Cost Explorer, compare the two months by service, then by usage type, account, Region and tag, and look at the daily view to find the day of the jump. Then check what was changed on that day, in deployments and CloudTrail. Typical causes are data transfer, NAT gateways, logs, or a forgotten large resource.

Question: What is the difference between Savings Plans and Spot instances?
Answer: A Savings Plan is a commitment to steady use for one or three years in return for a lower rate, with no effect on the instances. Spot uses spare capacity at a large discount, but AWS can take the instance back with two minutes of warning. Use plans for the base load and Spot for work that can be interrupted.

Question: Why should right-sizing come before a commitment?
Answer: A commitment is based on current use. If the instances are twice as large as needed, you would promise to pay for the waste for years. Clean up, shrink and move to newer types first, then commit to the stable rest.

Question: Which costs of a highly available design are easy to overlook?
Answer: Traffic between zones in both directions, one NAT gateway per zone, standby databases that serve no reads, and copies of data in other Regions. They are often worth it, but they should be a decision and not a surprise.

## Streaming, analytics and AI services in short
The shop now produces data: clicks, orders, logs, sensor values. Somebody wants a live view, somebody a yearly report, and somebody a search by picture. AWS has a service for each. This lesson gives you the map, so that you can choose and talk about it. The details of each service would fill a course of their own.

### Kinesis Data Streams

A queue gives each message to **one** consumer and then forgets it. A **stream** is a log: records stay for a time, and **several** consumers read them, each at its own position. They can also read them again.

- A stream consists of **shards**. A shard takes 1 MB or 1,000 records per second and gives 2 MB per second.
- Each record has a **partition key**. Its hash chooses the shard. Order is kept within a shard, so use the ID of the thing whose order matters.
- Records stay 24 hours by default and up to 365 days.
- In **on-demand** mode, AWS manages the shards.

```python
import hashlib


def shard_for(key, shards):
    number = int(hashlib.md5(key.encode()).hexdigest(), 16)
    return number * shards // 2**128


for key in ("sensor-1", "sensor-2", "sensor-3", "sensor-1"):
    print(key, shard_for(key, 4))
```

Output:
```text
sensor-1 3
sensor-2 1
sensor-3 2
sensor-1 3
```

The same key always goes to the same shard. If one key has half of the traffic, its shard is overloaded, although the others are idle. This is a **hot shard**, and the error is `ProvisionedThroughputExceededException`. The metric `IteratorAgeMilliseconds` shows how far a consumer is behind.

Consumers share the 2 MB per second of a shard. With **enhanced fan-out**, each gets its own.

| Service | Use |
|---|---|
| Kinesis Data Streams | several consumers, order, replay |
| Amazon Data Firehose | bring data to S3, Redshift or OpenSearch without code |
| Amazon MSK | Apache Kafka, if you know it or need its tools |
| Managed Service for Apache Flink | calculations over time windows |
| SQS | work for one kind of consumer, without replay |

### A data lake

A common design keeps all raw data in S3 and lets different tools read it:

1. Firehose writes events to S3 every few minutes, in the **Parquet** format, sorted into folders by day.
2. **AWS Glue** holds a **catalog** of tables: which files, which columns. Glue jobs clean and join data with Spark.
3. **Athena** runs SQL on the files. There is no server, and it charges by the data that it reads.

Two things make Athena fast and cheap. A **columnar** format such as Parquet, so that a query reads only the columns it needs. And **partitions** by day, so that it skips the other folders.

```sql
SELECT country, count(*) AS orders, sum(total) AS revenue
FROM shop.orders
WHERE day BETWEEN '2026-05-01' AND '2026-05-07'
GROUP BY country
ORDER BY revenue DESC;
```

If `day` is the partition column, this reads 7 folders and not 700. Table formats such as **Apache Iceberg** add safe updates and deletes to files in S3. **Lake Formation** controls who may see which columns.

### More tools for data

- **Redshift** is a data warehouse, for many complex reports by many people over large data.
- **EMR** runs Spark and similar tools on clusters that you control.
- **OpenSearch Service** searches text and logs.
- **Quick Sight** draws dashboards for business users.

Do not run reports on the production database. A large query takes its memory and slows down customers. Copy the data, for example with a zero-ETL integration from Aurora to Redshift, or an export to S3.

### AI services

They come in three layers.

| Layer | Services | You need |
|---|---|---|
| Ready functions | Rekognition (pictures), Textract (documents), Transcribe (speech to text), Polly (text to speech), Translate, Comprehend (text) | an API call |
| Large models | Bedrock | prompts and your own data |
| Your own models | SageMaker AI | data, and knowledge of machine learning |

**Bedrock** gives access to models of several makers through one API. You do not run servers for them. **Knowledge Bases** connect a model with your documents: the text is cut into pieces and stored as vectors, and the parts that fit a question are given to the model. **Guardrails** filter unwanted content. Access is by IAM, and with a VPC endpoint the traffic stays private.

Think about the same things as with every outside service: quotas for tokens per minute, cost per request, timeouts, and the fact that an answer can be wrong. Never run what a model returns without checks.

Start with the highest layer that solves the problem. To read the total from invoices, Textract is ready today. A model of your own takes months.

### Exercise

A company has 5,000 delivery vans. Each sends its position every five seconds. Requirements: a live map, an alarm if a van stands still for 30 minutes, and yearly reports. Propose the services.

### Solution

- 5,000 vans every five seconds are 1,000 records per second. Send them to Kinesis Data Streams with the van ID as the partition key, so that the positions of each van stay in order. By the limit, one shard would just be full, so use at least two, or on-demand mode.
- Consumer 1 is a Lambda function that writes the newest position of each van to DynamoDB. The map reads from there.
- Consumer 2 is a Flink application that keeps a time window per van and publishes an event if the position has not changed for 30 minutes.
- Consumer 3 is Firehose, which writes Parquet files to S3, sorted by day. Athena answers the yearly questions.

One stream serves three needs. With a queue, you would need three copies of each message and could not replay.

### Key points

- A stream keeps records for several consumers and for replay, and a queue hands out work once.
- The partition key decides the shard and the order, and a popular key makes a hot shard.
- Parquet and partitions reduce what Athena reads.
- Keep reports away from the production database.
- Use a ready AI service before a model platform, and that before your own model.

### Questions

Question: When do you use Kinesis Data Streams and when SQS?
Answer: Kinesis when several consumers need the same data, when order per key matters at high volume, or when you must read records again. SQS when each message is a job for one kind of worker, with retries and a dead-letter queue per message and no shards to think about.

Question: How do you make Athena queries faster and cheaper?
Answer: Reduce the data that is read: store it in a columnar format such as Parquet with compression, partition by the columns used in filters, select only the needed columns, and merge many small files into larger ones.

Question: What is a hot shard, and what can you do?
Answer: One shard gets more traffic than its limit, because a few partition keys dominate. Choose a key with more values, or add a suffix to the busy key if its strict order is not needed. More shards alone do not help, since one key always stays in one shard.

Question: A company wants to answer questions about its internal documents with a large model on AWS. How would you begin?
Answer: With Amazon Bedrock and a Knowledge Base: documents in S3 are split and stored as vectors, matching parts are retrieved for each question, and the model answers with sources. Respect the rights of each user on the documents, add guardrails, log usage, and measure the quality with a fixed list of questions.

## Migrating systems to AWS
A company has 120 applications in its own data center, and the contract ends in 18 months. Moving them one by one without a plan fails, because nobody knows which system talks to which. A migration is first of all a work of finding out and sorting.

### Seven ways for an application

| Way | Meaning | Example |
|---|---|---|
| Retire | switch it off | nobody has used it for a year |
| Retain | leave it for now | special hardware, end of life soon |
| Rehost | move the server as it is ("lift and shift") | an old Java app to EC2 |
| Relocate | move whole virtual platforms | VMware clusters |
| Replatform | small changes for a managed service | MySQL to RDS |
| Repurchase | replace it with bought software | own mail server to a service |
| Refactor | build it new for the cloud | split into services and functions |

Interviewers call them "the 7 Rs". Rehost is fast and keeps old problems. Refactor gives the most and takes the longest. A usual mix is: retire 10 to 20 percent, rehost or replatform most, and refactor only the few applications that make the difference for the business. If there is a deadline, move first and improve later.

### The phases

1. **Assess**: list servers, their load and connections. Collect data from the network for some weeks, since documents are always wrong. Group systems that talk a lot, because they must move together.
2. **Prepare**: accounts, network, sign-in, logs, connection to the data center. This base must exist before the first system.
3. **Pilot**: move two or three simple systems, and learn.
4. **Waves**: move groups, each with a plan, a test and a way back.
5. **Optimize**: right size, managed services, switch off the old.

### Tools

| Task | Tool |
|---|---|
| Move servers | Application Migration Service (MGN) |
| Move databases | Database Migration Service (DMS) |
| Convert the schema to another engine | Schema Conversion in DMS |
| Copy files | DataSync, Transfer Family (SFTP) |
| Keep files in both places | Storage Gateway |

**MGN** copies the disks of a server to AWS block by block, while it runs, and keeps them current. You start test copies as often as you like. At the switch, you stop the old server, wait for the last blocks and start the new one. The downtime is usually minutes.

**DMS** copies tables and then follows the changes (**change data capture**). So the new database stays current until the switch, also between different engines. DMS does not move everything: secondary indexes, triggers, sequences and users need separate care. For the same engine, native replication is often simpler and more complete.

### How long does the copy take?

```python
def transfer_days(terabytes, megabits_per_second, use=0.8):
    bits = terabytes * 1e12 * 8
    seconds = bits / (megabits_per_second * 1e6 * use)
    return round(seconds / 86_400, 1)


print(transfer_days(5, 500))
print(transfer_days(300, 500))
print(transfer_days(300, 10_000))
```

Output:
```text
1.2
69.4
3.5
```

Do this calculation early. 300 TB over a line of 500 Mbit/s need ten weeks, and during this time the line is full. Order a larger line in time, start with old data that no longer changes, and copy only the differences at the end.

### The switch of a system

1. Two weeks before: lower the DNS TTL, and practice the whole run in a test.
2. Announce a time window and a person who decides.
3. Stop writes on the old system. Wait until the copy has no lag.
4. Compare: row counts, checksums, some totals.
5. Point the application or DNS to the new system. Run smoke tests.
6. Decide at a fixed time: stay or go back.

The hard question is the way back **after** new data was written on AWS. Either you accept losing it, or you copy changes back to the old database from the first minute. Settle this before, not at three in the morning.

### Replacing a system in pieces

A big old application is not rewritten in one step. In the **strangler** pattern, you put a load balancer or API Gateway in front of it. All requests go to the old system. Then you build one part new, for example the search, and send only `/search` to the new service. Part by part, the old system shrinks until it can be switched off. Each step is small and can be undone.

### Why migrations disappoint

- Servers moved one to one, with the size of the old hardware, cost more than before.
- An application in AWS that asks a database in the data center 200 times per page becomes slow, because each question travels over the line. Move both together.
- Licenses are not allowed in the cloud, or are counted by other rules.
- Nobody learned the new tools, so everything is done by hand in the console.
- The old systems are never switched off, and the company pays twice.

### Exercise

An application consists of a web server, an Oracle database of 2 TB, and a nightly file import from a partner by SFTP. The maximum downtime is one hour. Choose the way and tools for each part, and describe the switch.

### Solution

- **Web server**: rehost with MGN, or put it into a container if the team builds it itself.
- **Database**: two choices. RDS for Oracle keeps the engine, a small change with little risk. A move to Aurora PostgreSQL saves licenses, but the code with Oracle functions must be converted, so it is a project of months. With a near deadline, take RDS for Oracle first.
- **SFTP**: Transfer Family gives an SFTP address that writes to S3. The partner only changes the host name.
- **Switch**: DMS or Oracle's own replication copies the 2 TB before and follows changes. In the hour: stop the app, wait for zero lag, compare counts, start the app on AWS against RDS, change DNS, test. The old database stays untouched as the way back until the decision point.

### Key points

- Sort applications by the seven Rs before you move anything.
- Collect real connections, and move together what talks a lot.
- MGN moves servers, DMS moves databases with small downtime, and DataSync moves files.
- Calculate the transfer time early.
- Plan the way back, also for data that was written after the switch.

### Questions

Question: What are the seven Rs of migration?
Answer: Retire, retain, rehost, relocate, replatform, repurchase and refactor. They range from switching off or leaving a system, over moving it unchanged or with small changes, to buying a replacement or building it new. You choose one for each application by value, effort and deadline.

Question: How do you migrate a database with only minutes of downtime?
Answer: Copy the data while the old system runs, and follow its changes by replication or change data capture. When the lag is near zero, stop the writes for a short time, let the rest arrive, compare both sides and switch the application. Practice it, and prepare a way back.

Question: What is the strangler pattern?
Answer: You put a router in front of an old application and move one function after the other to new services. Requests for finished parts go to the new service and the rest to the old one. The risk is spread over many small steps, and the old system is switched off at the end.

Question: After moving the web servers to AWS, pages take ten times as long. The database is still in the old data center. Why?
Answer: Each page makes many queries, and each of them now travels over the line, so small delays add up. Move the database in the same wave, reduce the number of queries per page, or cache. This connection should have been found in the assessment.
