---
title: Going further
level: intermediate
---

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

### Key points

- A public subnet has a route table entry that sends internet traffic to an internet gateway.

### Questions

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

### Key points

- By default the group only looks at the state of the instance, and the instance is fine.

### Questions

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

### Key points

- Choose RDS when the data is relational and you need joins, transactions over several tables, or queries you cannot predict yet.

### Questions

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

### Key points

- Lambda started many copies in parallel and each opened its own connection.

### Questions

Question: A Lambda function writes to a relational database. Traffic jumps and the database refuses connections. What happened, and what can you do?
Answer: Lambda started many copies in parallel and each opened its own connection. Limit the function's concurrency, put a connection proxy or a queue in front of the database, and reuse one connection per copy.
