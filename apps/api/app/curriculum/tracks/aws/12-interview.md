---
title: Troubleshooting, design reviews and interview scenarios
level: advanced
---

## Troubleshooting on AWS, step by step
"The site is down. What do you do?" is asked in nearly every interview for a role with AWS. The interviewer wants to hear a method. People who guess names of services at random do badly, even if one of the guesses is right.

### A method for every problem

1. **What exactly fails, for whom, since when?** One user or all? One path or all? One zone?
2. **What changed?** Look at deployments, CloudTrail, Config and expired certificates. Most problems follow a change.
3. **Stop the harm first.** Go back to the last version, switch over, turn a feature off. Understanding can wait.
4. **Follow the request** from the user to the data, and find the first place where it goes wrong.
5. **Make one change at a time**, and check its effect.
6. **Write it down**, and add the alarm that would have told you earlier.

Also look at the AWS Health Dashboard. It is seldom the cause, but it takes ten seconds.

### Following a web request

| Step | Test | Typical fault |
|---|---|---|
| DNS | `dig shop.example.com` | wrong record, expired domain |
| TLS | `curl -v https://shop.example.com` | expired or wrong certificate |
| CloudFront | the `x-cache` header | old copy, wrong origin |
| Load balancer | target health, access logs | no healthy target |
| App | logs, restarts, memory | crash, missing setting |
| Database | connections, load, disk | pool used up, slow query |

Compare the numbers between two neighbors. If the load balancer reports 2 seconds and the app reports 50 milliseconds, the time is lost between them, for example in a queue inside the app before it starts to measure.

### Sign and suspicion

| Sign | First suspicion |
|---|---|
| Timeout when connecting | security group, network ACL, route |
| Connection refused | process not running or wrong port |
| Name not found | DNS, VPC DNS settings, private zone |
| `AccessDenied` | identity, policy, key policy, SCP |
| `Throttling`, 429, 503 Slow Down | quota or request rate |
| Works from one server, not from another | subnet, route table, security group |
| Works for some minutes, then fails | connection pool, credits, disk or memory leak |
| Fails every day at the same time | scheduled job, backup, peak |
| 502 only now and then | keep-alive times, memory limits |

### Case 1: "Everything is slow since 10:00"

The load balancer shows p99 of 8 seconds and twice the number of connections. The app containers have low CPU. The database has 100 percent CPU, and Database Insights shows one statement with most of the load. It was new in the release of 09:55. The harm is stopped by going back to the old version. The cause is a missing index. Adding more containers, the first idea of many people, would have opened **more** connections to the overloaded database and made it worse.

### Case 2: "The new instance cannot reach the internet"

The instance is in a private subnet. The route table has `0.0.0.0/0` to a NAT gateway. The NAT gateway is there and available. But it was created in a private subnet, so its own subnet has no route to the internet gateway. The fix is a NAT gateway in a public subnet. The lesson: check the **whole** path, also the path of the helper.

### Case 3: "Lambda works alone but fails under load"

The log shows "too many connections" from the database, and `ConcurrentExecutions` rose from 20 to 400. Each environment holds one connection. Short term: reserved concurrency of 50. Long term: RDS Proxy, or a queue in front with a maximum concurrency on the event source.

### Useful commands

```bash
aws elbv2 describe-target-health --target-group-arn "$TARGET_GROUP_ARN"
aws ecs describe-services --cluster shop --services web \
  --query "services[0].events[:5].message"
aws logs tail /ecs/web --since 15m --filter-pattern ERROR
aws cloudtrail lookup-events --max-results 20 \
  --lookup-attributes AttributeKey=EventName,AttributeValue=ModifyDBInstance
```

### Exercise

Users in one office report that the shop does not open. Everybody else is fine. The error in the browser is a timeout. Write your first five questions or checks, in order.

### Solution

1. Do all people in this office have the problem, and since when? Does it work on a phone without the office network? If yes, the cause is the network or the address of the office.
2. What does `dig` return in the office, compared with outside? An old cached address after a move would explain a timeout.
3. Does WAF or a network ACL block the public address of the office? Many people behind one address can trigger a rate-based rule. The WAF logs show it, usually as a 403, while an ACL gives a timeout.
4. Did the office change its firewall or proxy?
5. Can the office reach other sites that use CloudFront?

The word "timeout" and the limit to one place point to a filter or a route, and not to the app.

### Key points

- Ask what fails, for whom and since when, and then what changed.
- Reduce the harm before you search for the cause.
- Follow the request step by step and compare neighbors.
- More copies of the app make an overloaded database worse.

### Questions

Question: The site is down. What are your first steps?
Answer: Find out who is affected and since when, and look at the last changes. If a deployment fits the time, go back at once. Otherwise follow the request from DNS over the load balancer and app to the database, and find the first unhealthy part. Keep others informed, and write down the cause afterwards.

Question: An instance in a private subnet cannot download packages. What do you check?
Answer: Whether its route table sends internet traffic to a NAT gateway, whether that gateway is in a public subnet with a route to an internet gateway, then outgoing security group rules, both directions of the network ACL, and DNS. The Reachability Analyzer can check the path.

Question: The app has high latency, but its CPU is low. What does that suggest?
Answer: It is waiting for something: the database, an outside service, locks or a free connection in the pool. Traces and pool metrics show where the time goes. Adding more copies will not help if they all wait for the same slow system.

## Reviewing a design with the six pillars
In a design interview you draw a system, and then the questions start: "What if this fails? Who can read that?" AWS has a list of questions for exactly this, the **Well-Architected Framework**. It has six pillars. Use them as a checklist at the end of your own design, and you find the holes before the interviewer does.

### The pillars

| Pillar | Main question | Typical answers |
|---|---|---|
| Operational excellence | can we run and change it safely? | code for everything, small changes, runbooks |
| Security | who can do what, and would we notice? | least privilege, encryption, logs, layers |
| Reliability | what happens when a part fails? | several zones, retries, tested backups |
| Performance efficiency | is it the right tool and size? | caching, managed services, load tests |
| Cost optimization | do we pay for what we do not need? | right size, scaling, commitments |
| Sustainability | do we use as little as possible? | high use, efficient processors, less data |

The pillars pull against each other. A second Region helps reliability and hurts cost. A cache helps speed and makes data older. A good engineer names the trade and says why it fits **this** case.

### Principles behind them

- Do not guess capacity. Measure and scale.
- Expect failure of each part, and let the system repair itself.
- Couple parts loosely, so that one fault does not spread.
- Replace servers, and do not repair them by hand.
- Make changes small and reversible.
- Test at the size of production.

### Availability is a calculation

If a request needs three parts in a row, their availabilities multiply. If there are two independent copies of a part, both must fail at the same time.

```python
def in_row(*parts):
    result = 1.0
    for part in parts:
        result *= part
    return result


def copies(part, count):
    return 1 - (1 - part) ** count


def hours_down(share):
    return round((1 - share) * 365 * 24, 1)


one_zone = in_row(0.9995, 0.995, 0.995)
two_zones = in_row(0.9995, copies(0.995, 2), copies(0.995, 2))
print(f"{one_zone:.4%}", hours_down(one_zone))
print(f"{two_zones:.4%}", hours_down(two_zones))
```

Output:
```text
98.9530% 91.7
99.9450% 4.8
```

A server and a database with 99.5 percent each, behind a load balancer, give about 92 hours of downtime a year. Two copies in two zones reduce it to about 5. The numbers assume that faults are independent. A bad deployment hits both copies, so real life is worse than the formula. And each part that you add in a row lowers the result, which is a reason for simple designs.

### Limiting the damage

- **Timeouts and retries**: each call has a time limit, and retries have backoff, jitter and a maximum. Retry in one layer only. Three layers with three tries each make 27 calls out of one.
- **Circuit breaker**: after many errors, stop calling the broken system for a while and give a simple answer.
- **Load shedding**: refuse some requests early, so that the others are served.
- **Cells**: divide customers over several independent copies of the whole system. A fault then hits one cell and not everybody.
- **Static stability**: the system keeps working in its present state even when it cannot start new parts. For example, run enough servers in two zones that one zone can carry all.

### Reviewing a small design

The design: one EC2 instance in a public subnet with the app and MySQL on it, pictures on its disk, an access key in a config file, SSH open to the world, and a copy of the database by hand every Friday. This is not invented. Many companies start like this.

| Pillar | Findings |
|---|---|
| Security | open SSH, long-lived key, database on a public machine |
| Reliability | one machine, one zone, backup up to 7 days old and never tested |
| Operations | built by hand, no logs, no alarms |
| Performance | app and database compete for memory, no caching |
| Cost | low, and that is its only strength |

What first? Not everything at once. Order by risk and effort:

1. Today: close SSH and use Session Manager, replace the key by a role, turn on snapshots every day and test one restore.
2. This month: move the database to RDS with Multi-AZ, and the pictures to S3 with CloudFront.
3. Next: an image or container for the app, two copies behind a load balancer, everything as code, alarms.

Such an order impresses more than a picture with twenty services.

### Exercise

A team shows this design for a school platform with 20,000 pupils: CloudFront, API Gateway, 35 Lambda functions, DynamoDB global tables in three Regions, Kinesis, and OpenSearch. The team has three developers. All schools are in one country. Give your review.

### Solution

- **Reliability**: three Regions are not needed for one country. One Region with several zones is enough, with backups in a second. Global tables bring write conflicts for no gain.
- **Operations**: 35 functions and six data services are a lot for three people. One application in containers, or a few functions, is easier to change and to debug.
- **Performance**: 20,000 pupils are a small load, though it is concentrated at 8 in the morning. Plan for this peak.
- **Data**: grades, classes and timetables are relational, and reports need joins. PostgreSQL on RDS or Aurora fits better than DynamoDB. Its text search is probably enough in place of OpenSearch.
- **Security**: data of children needs strict access rules, records of access and a clear place of storage. The design says nothing about it. This is the most important gap.

Ask first which requirement led to each service. If nobody can name one, remove it.

### Key points

- Six pillars: operations, security, reliability, performance, cost, sustainability.
- Parts in a row multiply their availability, and copies in parallel raise it.
- Retry in one layer, with limits, and shed load before everything falls.
- Order improvements by risk and effort, and begin with the holes that can hurt today.
- Every service in a design needs a requirement that explains it.

### Questions

Question: What are the pillars of the Well-Architected Framework?
Answer: Operational excellence, security, reliability, performance efficiency, cost optimization and sustainability. They are a checklist for reviewing a system. They often conflict, for example reliability and cost, so the review is about naming the trade and choosing for the case.

Question: Two services with 99.9 percent availability are called one after the other. What is the availability of the whole?
Answer: About 99.8 percent, because 0.999 times 0.999 is 0.998. More parts in a row lower it further. You raise it with independent copies of a part, by removing parts from the direct path, for example with a queue, or by a simple answer when a part fails.

Question: Why can retries make an outage worse?
Answer: When a system is overloaded, retries add more requests, and several layers multiply them. Use backoff with jitter, a limit on tries, retries in one layer only, and a circuit breaker that stops calling for a while.

Question: What is static stability?
Answer: A system that keeps working when something fails, without having to create or change anything at that moment. For example, each of two zones already runs enough servers for all the load. It does not depend on starting instances during an outage, when capacity or APIs may be unavailable.

## Interview scenarios with full answers
Questions about AWS come in three kinds. **Fact questions** check whether you know the services. **Trouble questions** check your method. **Design questions** check how you think when no answer is perfect. This last lesson gives you a table for the facts and six scenarios to practice.

### Choices that interviewers like

| Question | Short answer |
|---|---|
| Security group or network ACL | stateful at the interface, or stateless at the subnet with deny |
| Multi-AZ or read replica | failover, or more reads |
| Gateway or interface endpoint | a route for S3 and DynamoDB, or a private address for most services |
| ALB or NLB | HTTP with routing, or TCP and UDP with fixed addresses |
| SQS, SNS or Kinesis | a job for one, a message to many, or a log that can be read again |
| EBS, EFS or S3 | a disk, a shared folder, or objects behind an API |
| Role or user | temporary credentials, or long-lived ones |
| CloudWatch, CloudTrail or Config | how it runs, who acted, or how it was configured |
| Secrets Manager or Parameter Store | with rotation, or simple settings |
| Reserved or provisioned concurrency | a limit, or warm environments |

### How to answer a design question

1. Ask for users, requests per second, size of data, allowed delay, downtime and loss, budget and skills of the team. Two minutes are enough.
2. Draw the simplest design that works, and follow one request through it.
3. Point to its weakest part yourself, and improve it.
4. Say what you left out and when you would add it.

Use numbers. "About 100 orders per second, 2 KB each, so 17 GB a day" shows more than ten names of services. Estimate aloud, and round boldly.

### What weak answers have in common

They list services without a reason. They choose several Regions for everything. They forget who may access what, and how the system is changed and watched. And they never say "it depends on", followed by the thing it depends on.

It is fine not to know a limit by heart. Say how you would find out, and what you would do if it were too low.

### A plan for the last week

- Day 1: IAM evaluation, roles, access across accounts. Explain it aloud without notes.
- Day 2: draw a VPC with three kinds of subnets from memory, with all routes and firewalls.
- Day 3: databases, with Multi-AZ, replicas, and a DynamoDB key design.
- Day 4: Lambda, SQS, retries and idempotency.
- Day 5: reliability, recovery, cost.
- Day 6: answer the scenarios below aloud, ten minutes each.
- Day 7: rest, and prepare two stories of your own: a failure that you fixed and a decision that you would make differently today.

If you have no work experience with AWS, build the web application of the last chapter once, break it, and tell that story.

### Exercise

Scenario 1. A news site has 50,000 readers per minute on normal days, and two million within ten minutes when something important happens. Articles change seldom. Design it.

### Solution

The load is reading, and everybody reads the same pages, so caching is the design. CloudFront caches each article for 30 to 60 seconds. Even with two million readers, the origin sees only a few requests per article and edge region. Turn on Origin Shield, which joins the misses of all edges. Set `stale-while-revalidate` and `stale-if-error`, so that readers get the last copy if the origin fails.

Behind it, a small app in two zones with an Aurora cluster is enough. Editors work on a separate path that does not depend on the public one. Comments and counters are loaded by a separate request, so that the article itself stays cacheable, and they may fail without harm. The weakest point is a page that is not cacheable by accident, so alarm on the cache hit rate.

### Exercise

Scenario 2. Your company must give 300 partners a way to send files up to 5 GB each day. The files are checked and loaded into a database. How do you build it?

### Solution

Partners that want SFTP use Transfer Family, and others use presigned multipart uploads. Both end in S3, one prefix per partner, with rights limited to that prefix. The event of a new object goes to EventBridge and from there to SQS. Files of 5 GB can take longer than 15 minutes, so the check runs as a Fargate task started by a state machine: virus scan, format check, load in blocks into staging tables, then one transaction into the final tables.

A file can arrive twice, so its checksum is stored and known files are skipped. Bad files go to a rejected prefix, and the partner gets a report. A file that is **missing** is also a fault, so a job checks each evening who has not delivered.

### Exercise

Scenario 3. After an audit, you must prove that nobody can read customer data in S3 without a trace, and that no single administrator can delete the records.

### Solution

Reading leaves traces through CloudTrail data events for these buckets, written by an organization trail to a bucket in the log account, with Object Lock in compliance mode. An SCP denies stopping the trail. Access goes only through named roles with temporary sessions, so each event has a person's name. A customer managed KMS key gives a second lock and a second record of each decryption. The administrators of the data account have no write access to the log account, and the few of the log account cannot remove locked objects. To prove it, show the policies, and let the auditor watch a test: a read, its event, and a refused deletion.

### Exercise

Scenario 4. A service on ECS calls a partner that allows 50 requests per second. Your service has between 2 and 30 copies. How do you keep the limit?

### Solution

A limit per copy does not work, because the number of copies changes. If the call may be delayed, put the requests on an SQS queue and let a fixed number of workers send them, with a total rate of 45 per second. If an answer is needed at once, use a shared counter: a token bucket in Valkey, changed by an atomic script. Copies that get no token wait a short time or answer "try again". Also cache answers of the partner, and handle its 429 with backoff. Ask the partner whether batches are possible.

### Exercise

Scenario 5. The manager says: "We need a second Region, because the last outage cost us a day." The outage was a wrong deletion of a table. What do you answer?

### Solution

A second Region would not have helped, because replication copies the deletion within seconds. What helps in this case: point in time recovery that is tested, deletion protection, fewer people with the right to delete in production, changes by a pipeline with review, and a written way to restore one table. The restore took a day because nobody had practiced it. Offer numbers: with a practiced restore, the same mistake costs an hour. If the business also fears the loss of a Region, that is another risk, and a warm standby can be planned with its own cost.

### Exercise

Scenario 6. An interviewer asks: "Lambda or containers for our new API?" The API has steady traffic of 800 requests per second, each takes 40 milliseconds, and the data is in PostgreSQL.

### Solution

The concurrency is 800 * 0.04 = 32, so both can do it. The load is steady, so environments would never be idle, and containers that are busy all day usually cost less than Lambda at this rate. PostgreSQL likes a small number of long-lived connections, which suits containers with pools. Lambda would need RDS Proxy. So I would choose ECS on Fargate, with at least three copies and scaling. I would change my mind if the traffic were small or came in bursts, or if the team already had many functions and good tools for them. Naming this turning point is what the interviewer wants to hear.

### Key points

- Ask for numbers before you design, and use them in the answer.
- Start simple, name the weakest part yourself, and improve it.
- Say which requirement leads to each service, and when you would choose differently.
- Replication does not protect against mistakes, and a design must say how it is changed and watched.

### Questions

Question: How would you begin a design question about a system on AWS?
Answer: With questions about users, traffic, size of the data, allowed delay, allowed downtime and loss, and the team. Then I estimate the load, draw the simplest design that meets it, follow a request through, and improve the weakest part. At the end I check security, failure, cost and operation.

Question: Name two situations in which you would advise against serverless.
Answer: A high and constant load, where busy containers or instances cost less, and work that needs long runs, special hardware or many steady database connections. A team without tools for tracing many small functions may also be faster with one application.

Question: What do you say when you do not know a limit or a feature that is asked about?
Answer: Say so openly, give the order of magnitude that you expect, and explain how you would check it, in the documentation, in Service Quotas or with a test. Then say what you would change in the design if the limit were too low. Invented facts do more harm than a gap.

Question: How do you justify the cost of a more reliable design?
Answer: Compare it with the cost of downtime: hours per year with and without the change, times the loss per hour, plus the damage to trust. If the result does not support it, a simpler design is right. The business decides with these numbers, for each system.
