---
title: AWS
group: devops
summary: Build on Amazon's cloud with sound choices for compute, storage, networks and access.
aliases: Amazon Web Services, Amazon AWS, EC2, AWS Lambda, AWS S3, AWS IAM
---

# Basic

## Regions and Availability Zones
A Region is a geographic area where AWS runs data centers, such as `eu-west-1`. Each Region has several Availability Zones. A zone is one or more data centers with their own power and network, far enough apart that one local failure should not take down two zones, and close enough for fast links between them. Pick a Region by distance to users, legal rules about data, and which services it offers. Then spread your servers over at least two zones. A single server in a single zone is the most common weak point in a first design.

```bash
aws ec2 describe-availability-zones \
  --region eu-west-1 \
  --query "AvailabilityZones[].ZoneName"
```

Question: Your app runs on two servers in the same Availability Zone. What risk remains, and how do you reduce it?
Answer: Both servers share the zone's power, cooling and network, so one zone failure stops the whole app. Put the servers in different zones of the Region and send traffic through a load balancer that covers both.

## Users, roles and policies in IAM
IAM decides who may do what in an AWS account. A policy is a JSON document that lists allowed or denied actions on resources. A user has long-lived credentials. A role has none of its own. A person, server or function assumes the role and gets temporary credentials that expire. Prefer roles nearly everywhere: an app on a server gets its access from an attached role, so there is no key to leak. Protect the root user with multi-factor sign-in, and do not use it for daily work.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::example-reports/*"
    }
  ]
}
```

Question: An app on an EC2 server needs to read from S3. Why is a role better than an access key in a config file?
Answer: The role gives the app temporary credentials that are rotated automatically, so nothing long-lived is stored on the server. A key in a file can be copied, committed by mistake and used from anywhere until someone revokes it.

## EC2 servers and security groups
EC2 gives you virtual servers called instances. You choose an image, a size, a network and a disk, and you are responsible for patching the operating system. A security group is a firewall around the instance. It holds only allow rules, and anything not allowed is blocked. It is stateful, so the reply to an allowed request is let through without its own rule. A rule can name another security group as the source, which is safer than listing IP addresses. Avoid opening SSH to `0.0.0.0/0`. Session Manager gives you a shell without any open inbound port.

```bash
aws ec2 authorize-security-group-ingress \
  --group-id "$DB_SECURITY_GROUP" \
  --protocol tcp --port 5432 \
  --source-group "$APP_SECURITY_GROUP"
```

Question: Why allow database traffic from the app's security group instead of from the IP addresses of the app servers?
Answer: Servers are replaced and scaled, so their addresses change. A rule that names the security group covers every server in that group, now and later, and allows nothing else.

## Storing files in S3
S3 stores objects in buckets. An object is a file with a key, metadata and a size, and you read or write it over HTTP. There are no real folders: a key such as `2026/report.csv` only looks like a path. S3 is built for very high durability and stores almost any amount of data, but it is not a disk. You replace whole objects rather than edit parts of them. New buckets block public access by default, so share single files through presigned URLs that expire. Turn on versioning if you must recover from an overwrite or a deletion.

```bash
aws s3 cp report.csv s3://example-reports/2026/report.csv
aws s3 presign s3://example-reports/2026/report.csv --expires-in 900
```

Question: A customer needs to download one private file from your bucket. How do you allow that without making the bucket public?
Answer: Create a presigned URL for that object with a short expiry time. Anyone who holds the link can download that one file until it expires, and the bucket itself stays private.

# Intermediate

## Public and private subnets in a VPC
A VPC is your private network inside a Region, and each subnet lives in one Availability Zone. What makes a subnet public is its route table: it has a route to an internet gateway. An instance there also needs a public IP address to be reached. A private subnet has no such route. Its servers can still download updates through a NAT gateway, which allows outgoing connections but none that start from outside. Usually only load balancers sit in public subnets, while apps and databases stay private. If one NAT gateway in one zone serves all zones, losing that zone cuts outgoing traffic for the others.

```bash
aws ec2 create-route \
  --route-table-id "$PUBLIC_ROUTE_TABLE" \
  --destination-cidr-block 0.0.0.0/0 \
  --gateway-id "$INTERNET_GATEWAY"
aws ec2 create-route \
  --route-table-id "$PRIVATE_ROUTE_TABLE" \
  --destination-cidr-block 0.0.0.0/0 \
  --nat-gateway-id "$NAT_GATEWAY"
```

Question: What exactly makes a subnet public, and how can a server in a private subnet still download updates?
Answer: A public subnet has a route table entry that sends internet traffic to an internet gateway. A private subnet sends outgoing traffic to a NAT gateway instead, which allows connections the server starts but none that start from the internet.

## Load balancers and Auto Scaling
An Application Load Balancer spreads HTTP requests over healthy targets in several zones and can route by host or path. A Network Load Balancer works on TCP and UDP connections and suits very high traffic or fixed IP addresses. An Auto Scaling group keeps a chosen number of instances running, replaces failed ones, and adds or removes them by a rule such as average CPU. For this to work the servers must hold no unique state. Keep sessions and uploads elsewhere. Also turn on load balancer health checks for the group, because by default it only notices when the instance itself fails, not when the app stops answering.

```bash
aws autoscaling put-scaling-policy \
  --auto-scaling-group-name web \
  --policy-name cpu-near-50 \
  --policy-type TargetTrackingScaling \
  --target-tracking-configuration '{
    "PredefinedMetricSpecification": {
      "PredefinedMetricType": "ASGAverageCPUUtilization"
    },
    "TargetValue": 50
  }'
```

Question: The app process on one server has crashed but the server is still up, and Auto Scaling never replaces it. Why?
Answer: By default the group only looks at the state of the instance, and the instance is fine. Turn on the load balancer health checks for the group, so an instance whose app fails its check is replaced.

## Choosing RDS or DynamoDB
RDS runs relational databases such as PostgreSQL for you, including backups and failover. Choose it when data has many relations, or when you need joins, transactions across tables and new queries later. DynamoDB is a key-value and document store that keeps low latency at very large scale, but you must design the keys around the queries you already know. A key that many requests share creates a hot partition and throttling. In RDS, a Multi-AZ standby is there for failover, while read replicas serve reads and can lag behind. In a classic two-instance setup, the standby takes no read traffic.

```bash
aws dynamodb create-table \
  --table-name orders \
  --attribute-definitions \
    AttributeName=customer_id,AttributeType=S \
    AttributeName=created_at,AttributeType=S \
  --key-schema \
    AttributeName=customer_id,KeyType=HASH \
    AttributeName=created_at,KeyType=RANGE \
  --billing-mode PAY_PER_REQUEST
```

Question: When would you choose RDS over DynamoDB?
Answer: Choose RDS when the data is relational and you need joins, transactions over several tables, or queries you cannot predict yet. DynamoDB fits when you know the access patterns in advance and need steady low latency at very large scale.

## Functions that run on events with Lambda
Lambda runs your code when an event arrives, such as an HTTP request, a new S3 object or a queue message, and you manage no servers. It suits short, uneven or event-driven work. One invocation can run for at most 15 minutes in a standard function. When no warm copy of the function is free, AWS must start one, which adds a delay called a cold start. A warm copy is reused, so create database clients outside the handler. Two traps matter in interviews. Events can be delivered more than once, so the work must be safe to repeat. Many parallel copies can also use up a database's connections.

```python
import json


def handler(event, context):
    for record in event["Records"]:
        order = json.loads(record["body"])
        print("processing order", order["id"])
```

Question: A Lambda function writes to a relational database. Traffic jumps and the database refuses connections. What happened, and what can you do?
Answer: Lambda started many copies in parallel and each opened its own connection. Limit the function's concurrency, put a connection proxy or a queue in front of the database, and reuse one connection per copy.

# Advanced

## How IAM reaches a decision
Every request starts as denied. AWS collects all policies that apply, and one explicit deny anywhere ends the matter. Otherwise some policy must allow the action. Inside one account, an allow in the caller's identity policy or in the resource's own policy is usually enough. Across two accounts, both sides must allow it. Service control policies and permission boundaries set only the upper limit: they never grant anything. So when you debug "access denied", ask two questions. Is there an explicit deny, and which layer has no allow? For encrypted data, also check the policy of the KMS key.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Deny",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::example-reports",
        "arn:aws:s3:::example-reports/*"
      ],
      "Principal": "*",
      "Condition": {
        "Bool": { "aws:SecureTransport": "false" }
      }
    }
  ]
}
```

Question: A role in account A has a policy that allows reading a bucket in account B, but the request is denied. What is most likely missing?
Answer: Cross-account access needs an allow on both sides, so the bucket policy in account B must also allow that role. If the objects are encrypted with a customer managed KMS key, the key policy must allow it too, and no explicit deny may apply.

## Queues that absorb load with SQS
A queue lets a fast producer and a slow consumer work at their own speed. In SQS a consumer receives a message, and the message becomes hidden for the visibility timeout. If the consumer deletes it in time, it is done. If not, it appears again for another consumer. That gives at-least-once delivery, so a consumer must be idempotent: handling a message twice has the same effect as once. Set the visibility timeout longer than the work takes. Send messages that keep failing to a dead-letter queue, and set an alarm on it. FIFO queues keep order inside each message group, with lower throughput than standard queues.

```bash
aws sqs receive-message \
  --queue-url "$QUEUE_URL" \
  --max-number-of-messages 10 \
  --wait-time-seconds 20 \
  --visibility-timeout 120
aws sqs delete-message \
  --queue-url "$QUEUE_URL" \
  --receipt-handle "$RECEIPT_HANDLE"
```

Question: Some orders are processed twice when the workers are slow. What causes this in SQS, and what two changes help?
Answer: The work takes longer than the visibility timeout, so the message becomes visible again and a second worker takes it. Raise the timeout above the real processing time, and make the worker idempotent, for example by recording the order ids it has finished.

## Private access with VPC endpoints
A server in a private subnet that calls S3 through a NAT gateway pays for every gigabyte the gateway processes, and it needs a path to the internet. A VPC endpoint removes that need. A gateway endpoint covers S3 and DynamoDB by adding a route. An interface endpoint, built on PrivateLink, puts a private IP address for another service in your subnets, with its own security group. An endpoint policy can limit which buckets are reachable, which makes it harder to copy data out. A common trap is a private subnet with no NAT gateway where only some of the endpoints an app needs exist, so a container cannot pull its image or write its logs.

```bash
aws ec2 create-vpc-endpoint \
  --vpc-id "$VPC_ID" \
  --vpc-endpoint-type Gateway \
  --service-name com.amazonaws.eu-west-1.s3 \
  --route-table-ids "$PRIVATE_ROUTE_TABLE"
```

Question: Your NAT gateway bill is high because private servers move a lot of data to S3. What do you change, and what do you gain besides cost?
Answer: Add a gateway endpoint for S3 to the private route tables, so this traffic no longer passes through the NAT gateway. You also remove the need for an internet path to S3 and can use an endpoint policy to limit which buckets are reachable.

## Planning for the loss of a Region
Two numbers drive disaster recovery. RTO is how long you may be down. RPO is how much recent data you may lose, measured in time. Copying backups to another Region is the cheapest plan and the slowest to recover. A pilot light keeps the data copied and the core parts ready. A warm standby runs a small working copy. Active-active serves users from both Regions, which recovers fastest but costs most and forces you to handle conflicting writes. Copies between Regions are usually asynchronous, so the newest writes can be lost. A plan you never practised is a guess, so run the failover on purpose and measure it.

Question: What do RTO and RPO mean, and how do they lead you to a warm standby instead of plain backups?
Answer: RTO is the longest acceptable downtime and RPO is the longest acceptable window of lost data. If restoring from backups takes longer than the RTO, or backups are older than the RPO allows, you need data copied all the time and a small running copy that can grow, which is a warm standby.
