---
title: Three reference architectures, step by step
level: advanced
---

## Web application part 1: network and data
In this chapter you build a shop called "Lantern". It has a web app in containers, a PostgreSQL database and pictures of products. The goals: it survives the loss of one zone, the database cannot be reached from the internet, and every part exists as code. The first part makes the ground: network, firewalls and data.

### The plan

```text
Region eu-west-1, VPC 10.30.0.0/16

               zone a                  zone b
public    10.30.0.0/24            10.30.1.0/24       load balancer, NAT
app       10.30.16.0/20           10.30.32.0/20      containers
data      10.30.8.0/24            10.30.9.0/24       database
```

The app subnets are large, because each container takes an address. The data subnets are small. The rest of the range stays free for a third zone.

### Step 1: network

This CloudFormation template shows zone a. Zone b has the same resources with other ranges.

```yaml
Resources:
  Vpc:
    Type: AWS::EC2::VPC
    Properties:
      CidrBlock: 10.30.0.0/16
      EnableDnsSupport: true
      EnableDnsHostnames: true
  Gateway: { Type: AWS::EC2::InternetGateway }
  GatewayLink:
    Type: AWS::EC2::VPCGatewayAttachment
    Properties: { VpcId: !Ref Vpc, InternetGatewayId: !Ref Gateway }
  PublicA:
    Type: AWS::EC2::Subnet
    Properties:
      VpcId: !Ref Vpc
      AvailabilityZone: !Select [0, !GetAZs ""]
      CidrBlock: 10.30.0.0/24
  AppA:
    Type: AWS::EC2::Subnet
    Properties:
      VpcId: !Ref Vpc
      AvailabilityZone: !Select [0, !GetAZs ""]
      CidrBlock: 10.30.16.0/20
  NatAddressA:
    Type: AWS::EC2::EIP
    DependsOn: GatewayLink
    Properties: { Domain: vpc }
  NatA:
    Type: AWS::EC2::NatGateway
    Properties:
      SubnetId: !Ref PublicA
      AllocationId: !GetAtt NatAddressA.AllocationId
```

`DependsOn` is needed here. The address only makes sense after the internet gateway is attached, and CloudFormation cannot see this from the properties.

### Step 2: routes

```yaml
  PublicRoutes:
    Type: AWS::EC2::RouteTable
    Properties: { VpcId: !Ref Vpc }
  PublicDefault:
    Type: AWS::EC2::Route
    DependsOn: GatewayLink
    Properties:
      RouteTableId: !Ref PublicRoutes
      DestinationCidrBlock: 0.0.0.0/0
      GatewayId: !Ref Gateway
  AppRoutesA:
    Type: AWS::EC2::RouteTable
    Properties: { VpcId: !Ref Vpc }
  AppDefaultA:
    Type: AWS::EC2::Route
    Properties:
      RouteTableId: !Ref AppRoutesA
      DestinationCidrBlock: 0.0.0.0/0
      NatGatewayId: !Ref NatA
  S3Endpoint:
    Type: AWS::EC2::VPCEndpoint
    Properties:
      VpcId: !Ref Vpc
      ServiceName: !Sub com.amazonaws.${AWS::Region}.s3
      RouteTableIds: [!Ref AppRoutesA, !Ref AppRoutesB]
```

Each subnet is then connected to its table with an `AWS::EC2::SubnetRouteTableAssociation`. The data subnets get a table with only the local route. A subnet without an association uses the main table of the VPC, so never put an internet route there.

There is one app table per zone, so that each zone uses its own NAT gateway. The endpoint keeps image layers and pictures off the NAT gateways.

### Step 3: firewalls as a chain

```yaml
  AlbGroup:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupDescription: Load balancer
      VpcId: !Ref Vpc
      SecurityGroupIngress:
        - { IpProtocol: tcp, FromPort: 443, ToPort: 443, CidrIp: 0.0.0.0/0 }
  AppGroup:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupDescription: Containers
      VpcId: !Ref Vpc
      SecurityGroupIngress:
        - IpProtocol: tcp
          FromPort: 8080
          ToPort: 8080
          SourceSecurityGroupId: !Ref AlbGroup
  DbGroup:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupDescription: Database
      VpcId: !Ref Vpc
      SecurityGroupIngress:
        - IpProtocol: tcp
          FromPort: 5432
          ToPort: 5432
          SourceSecurityGroupId: !Ref AppGroup
```

### Step 4: database

```yaml
  Database:
    Type: AWS::RDS::DBInstance
    DeletionPolicy: Snapshot
    UpdateReplacePolicy: Snapshot
    Properties:
      Engine: postgres
      DBInstanceClass: db.t4g.medium
      AllocatedStorage: "50"
      StorageType: gp3
      StorageEncrypted: true
      MultiAZ: true
      BackupRetentionPeriod: 14
      DeletionProtection: true
      MasterUsername: lantern_admin
      ManageMasterUserPassword: true
      DBSubnetGroupName: !Ref DbSubnets
      VPCSecurityGroups: [!Ref DbGroup]
      PubliclyAccessible: false
```

No password appears in the template. RDS puts it into Secrets Manager. The app does not use this administrator. A migration job creates a user `lantern_app` that can read and write the tables but not change them.

### Step 5: pictures

A bucket with Block Public Access, versioning and a lifecycle rule for old versions. Admins upload by presigned URL, and visitors read through CloudFront.

### Step 6: test before you go on

Do not wait for the app to test the network. Start a small instance in the app subnet with Session Manager, and check each statement of the plan:

```bash
curl -sS -m 5 https://api.example.com/health   # out through NAT
nc -vz -w 3 "$DB_HOST" 5432                    # fails, wrong security group
aws s3 ls s3://lantern-media                   # through the endpoint
```

The second command **should** time out, because the test instance is not in the group `AppGroup`. A test that proves that something is closed is as useful as one that proves that something is open.

### Exercise

A colleague wants to save money and suggests: one NAT gateway for both zones, and the database without Multi-AZ. Judge both for this shop, for production and for test.

### Solution

For **test**, both are fine. An hour without the test system does no great harm.

For **production**, the single NAT gateway breaks outgoing calls of the healthy zone when its zone fails. If the shop calls a payment provider over the internet, it cannot sell. So this goal of the design, survive the loss of a zone, would be broken. The database without a standby is worse: if its zone fails, the shop is down until somebody restores a backup, and the last minutes of orders are gone. Keep both in production.

### Key points

- Write the address plan first, with large subnets for containers and room to grow.
- One route table and one NAT gateway per zone keep the zones independent.
- Firewalls form a chain: internet, load balancer, app, database.
- Test the closed ways as well as the open ones.

### Questions

Question: Why does this design use separate route tables for the app subnets of each zone?
Answer: Each table points to the NAT gateway of its own zone. If one zone fails, the other keeps its way to the internet, and no traffic pays for crossing zones. With one shared table, both zones would depend on a single gateway.

Question: Why should the application not use the master user of the database?
Answer: The master user can change and drop everything. If the app is attacked, for example with SQL injection, a limited user keeps the damage smaller. It also makes the origin of each statement visible, and the two passwords can be rotated independently.

Question: What does DeletionPolicy: Snapshot do on the database?
Answer: When the stack is deleted or the resource is removed from the template, CloudFormation takes a final snapshot before it deletes the database. UpdateReplacePolicy does the same when a change needs a replacement. Deletion protection additionally blocks the deletion itself.

## Web application part 2: containers, HTTPS and operation
The network and the database of Lantern exist. Now the app runs in containers behind a load balancer, scales with the traffic, and can be updated without an interruption.

### Step 7: load balancer and certificate

```yaml
  Certificate:
    Type: AWS::CertificateManager::Certificate
    Properties:
      DomainName: shop.example.com
      ValidationMethod: DNS
      DomainValidationOptions:
        - { DomainName: shop.example.com, HostedZoneId: !Ref ZoneId }
  Balancer:
    Type: AWS::ElasticLoadBalancingV2::LoadBalancer
    Properties:
      Type: application
      Scheme: internet-facing
      Subnets: [!Ref PublicA, !Ref PublicB]
      SecurityGroups: [!Ref AlbGroup]
  WebTargets:
    Type: AWS::ElasticLoadBalancingV2::TargetGroup
    Properties:
      VpcId: !Ref Vpc
      TargetType: ip
      Protocol: HTTP
      Port: 8080
      HealthCheckPath: /health
      HealthCheckIntervalSeconds: 10
      HealthyThresholdCount: 2
      TargetGroupAttributes:
        - { Key: deregistration_delay.timeout_seconds, Value: "30" }
  Https:
    Type: AWS::ElasticLoadBalancingV2::Listener
    Properties:
      LoadBalancerArn: !Ref Balancer
      Port: 443
      Protocol: HTTPS
      Certificates: [{ CertificateArn: !Ref Certificate }]
      DefaultActions:
        - { Type: forward, TargetGroupArn: !Ref WebTargets }
```

With `HostedZoneId`, CloudFormation writes the DNS record that proves the ownership. If the zone is not delegated yet, the stack waits for hours at the certificate. This is the moment to check the name servers.

### Step 8: the service

```yaml
  Web:
    Type: AWS::ECS::Service
    DependsOn: Https
    Properties:
      Cluster: !Ref Cluster
      LaunchType: FARGATE
      TaskDefinition: !Ref WebTask
      DesiredCount: 2
      HealthCheckGracePeriodSeconds: 60
      DeploymentConfiguration:
        MinimumHealthyPercent: 100
        MaximumPercent: 200
        DeploymentCircuitBreaker: { Enable: true, Rollback: true }
      NetworkConfiguration:
        AwsvpcConfiguration:
          Subnets: [!Ref AppA, !Ref AppB]
          SecurityGroups: [!Ref AppGroup]
          AssignPublicIp: DISABLED
      LoadBalancers:
        - ContainerName: web
          ContainerPort: 8080
          TargetGroupArn: !Ref WebTargets
```

`DependsOn: Https` matters. ECS refuses a target group that is not connected to a load balancer yet. When you add scaling, remove `DesiredCount` from the template. Otherwise each deployment resets the number that the scaling has chosen.

The task role allows only `s3:PutObject` and `s3:GetObject` on `lantern-media/products/*`. The execution role reads one secret.

### Step 9: scaling

Target tracking on `ALBRequestCountPerTarget`, with 2 as the minimum and 12 as the maximum. How do you find the target value? Run a load test against **one** container and raise the requests until p95 latency goes above the goal. If that is at 900 requests per minute, choose about 60 percent of it, 540.

Then check the database for the maximum of 12 containers. With a pool of 20 connections each, that makes 240. If the limit of the instance is lower, reduce the pool or add RDS Proxy. Scaling the app moves the load to the next part.

### Step 10: CloudFront in front

One distribution, two origins: `/media/*` from the bucket with a cache of a year, and all the rest from the load balancer without caching. Attach WAF with the managed common rules, first in count mode. Allow only CloudFront's prefix list in `AlbGroup`, in place of `0.0.0.0/0`.

### Step 11: the pipeline

1. Build the image with the commit as the tag, run tests, scan, push.
2. Run database migrations as a one-time ECS task. They follow expand and contract, so the running version is not disturbed.
3. Update the service with the new task definition, and wait until it is stable.
4. Run smoke tests. If they fail, deploy the previous task definition.

### Step 12: alarms

| Alarm | Meaning |
|---|---|
| 5xx of the targets above 1 percent for 5 minutes | the app is broken |
| p95 `TargetResponseTime` above 1 second | users wait |
| `UnHealthyHostCount` above 0 for 5 minutes | containers fail |
| `FreeStorageSpace` of the database below 15 percent | act this week |
| Synthetic check of the order path fails twice | users cannot buy |

### Step 13: break it on purpose

A design is a claim until you test it. Do these in a test environment that has the same structure:

- Stop one task. A new one should start within a minute or two, without an error for users.
- Reboot the database with failover. Measure how long orders fail, and whether the app reconnects by itself.
- Deploy an image whose health check fails. The circuit breaker should return to the old version.
- Block one app subnet with a network ACL. The other zone must carry the load.

The second test often finds a surprise: a connection pool that keeps dead connections for 15 minutes. Set a check of connections before use and a connect timeout of a few seconds.

### Exercise

At a sale, traffic rises tenfold within one minute. The containers scale from 2 to 12, but it takes four minutes, and in this time users see errors. Name four changes, from the simplest to the most demanding.

### Solution

1. The sale has a known time, so a scheduled action raises the minimum to 10 half an hour before.
2. Cache the product pages for 30 seconds at CloudFront. Most requests of a sale ask for the same few pages, and they no longer reach the app.
3. Lower the scaling target and make the container start faster with a smaller image.
4. Put the order itself on a queue: the shop accepts it, answers "we are processing your order", and workers handle it at a steady speed.

A waiting room, which lets in only a set number of users, is the last resort for extreme peaks.

### Key points

- Start new copies before you stop old ones, and let the circuit breaker go back.
- Find the scaling target by a load test on one copy, and check what it does to the database.
- Migrations run before the new code and must fit the old code.
- Break parts on purpose before reality does it.

### Questions

Question: Walk me through what happens when a user opens the shop in this design.
Answer: DNS leads to CloudFront, which ends TLS, applies WAF rules and serves pictures from its cache. Other requests go to the load balancer, which picks a healthy container in one of two zones. The container reads from the database's primary through its connection pool, and the answer goes back the same way.

Question: Why remove DesiredCount from the template when auto scaling is used?
Answer: The scaling changes the desired count all the time. If the template sets a fixed number, each stack update puts it back, for example from 9 to 2 during a peak. The minimum and maximum belong to the scaling policy instead.

Question: How do you find a good target value for scaling?
Answer: Load test a single copy and note the rate at which latency or errors pass the goal. Take around 60 percent of this as the target, so that there is room while new copies start. Then test the whole system, because the database or an outside service may limit first.

## Event-driven order processing, step by step
The shop has grown. An order now starts payment, stock, email and reports. If all of this runs inside the web request, one slow partner stops the sale. In this lesson you build the part behind the button "Buy" with serverless services, and you make sure that no order is lost or charged twice.

### Requirements

- The customer gets an answer in under a second.
- No accepted order is lost, even if a service is down for a day.
- No card is charged twice.
- New listeners can be added without changing the order service.

### The picture

```text
client -> API Gateway -> accept (Lambda) -> table orders (DynamoDB)
                                                  | stream
                                                  v
                                            Pipes -> event bus "shop"
                      +---------------------------+-----------+
                      v                           v           v
              start (Lambda)                queue mail   Firehose -> S3
              -> Step Functions "order"     -> Lambda
```

### Step 1: accept the order

The client creates a random ID for the attempt and sends it in a header. If the network breaks and the client tries again, it sends the same ID.

```python
import json


class Exists(Exception):
    pass


class Orders:
    def __init__(self):
        self.items = {}

    def put_new(self, item):
        if item["id"] in self.items:
            raise Exists
        self.items[item["id"]] = item


orders = Orders()


def accept(event, context=None):
    order_id = event["headers"]["idempotency-key"]
    body = json.loads(event["body"])
    item = {"id": order_id, "state": "accepted", "lines": body["lines"]}
    try:
        orders.put_new(item)
    except Exists:
        item = orders.items[order_id]
    return {
        "statusCode": 202,
        "body": json.dumps({"id": item["id"], "state": item["state"]}),
    }


request = {
    "headers": {"idempotency-key": "a1b2"},
    "body": json.dumps({"lines": [{"sku": "lamp", "count": 1}]}),
}
print(accept(request)["body"])
print(accept(request)["statusCode"], len(orders.items))
```

Output:
```text
{"id": "a1b2", "state": "accepted"}
202 1
```

In production, `put_new` is a DynamoDB `PutItem` with the condition `attribute_not_exists(id)`, and prices come from your own database and never from the client. Also compare the content: the same ID with other lines is an error of the client.

### Step 2: from table to event

The function writes only **one** thing, the item. It does not publish an event itself. This avoids the dual write problem. An EventBridge **Pipe** reads the table's stream, keeps only new items with a filter, and puts `OrderAccepted` on the bus. If the bus is unreachable, the pipe repeats, and the stream keeps the change for 24 hours.

```json
{
  "eventName": ["INSERT"],
  "dynamodb": { "NewImage": { "state": { "S": ["accepted"] } } }
}
```

### Step 3: the order flow

A rule sends `OrderAccepted` to a small function, which starts a Standard state machine with the order ID as the **name of the execution**. For Standard, a second start with the same name does not run the flow again, so a duplicate event does no harm. A rule can also start a state machine directly, but then each execution gets a random name, and this protection is missing.

| State | On success | On final failure |
|---|---|---|
| ReserveStock | ChargeCard | RejectOrder |
| ChargeCard | ConfirmOrder | ReleaseStock, then RejectOrder |
| ConfirmOrder | end | alarm for a person |

`ReserveStock` is one conditional update: `stock = stock - 1` if `stock >= 1`. `ChargeCard` passes the order ID as the idempotency key to the payment provider. If the answer is lost and the step runs again, the provider returns the first result and does not charge again.

What if the provider is down for an hour? Give this step retries with growing waits up to several hours, only for errors such as timeouts and 5xx. "Card refused" is not an error to repeat. It goes directly to `ReleaseStock`.

### Step 4: other listeners

- **Mail**: rule, then SQS queue with a dead-letter queue, then Lambda. The function stores each sent mail by event ID. A mail can still be sent twice in rare cases, when the function crashes right after sending. For mail this is acceptable, and for money it is not. That is why the card has a stronger protection.
- **Reports**: rule, then Firehose, which writes files to S3 for Athena.

A new team adds a rule and a queue. The order service does not change.

### Step 5: telling the customer

The page asks `GET /orders/{id}` every two seconds, or gets a message through a WebSocket. The state in the table is the truth: `accepted`, `confirmed` or `rejected`.

### Step 6: watch the business

Technical metrics are not enough. Add alarms on the business itself:

- Orders in the state `accepted` for more than 10 minutes. A job checks this every minute with an index.
- Failed executions of the state machine above 0.
- Messages in any dead-letter queue.
- Accepted orders per hour far below the usual. Zero errors and zero orders is also an outage.

And write a small **reconciliation** job: every night, compare the charges of the payment provider with your confirmed orders. Differences go to a person. In systems with money, this job finds what no alarm finds.

### Exercise

During a test, somebody deletes the rule that starts the state machine for two hours. 340 orders remain in the state `accepted`. How do you find them, and how do you process them without charging anybody twice?

### Solution

Find them by the index of orders in state `accepted` that are older than ten minutes. The alarm from step 6 should have reported this after a few minutes.

Repair the rule. Then either replay the two hours from the archive of the event bus, or run a script that starts the state machine for each of the 340 IDs. Both are safe, because the execution name is the order ID and the payment uses the same ID as its idempotency key. Start them slowly, for example ten per second, so that the payment provider is not flooded. Decide with the business whether orders of two hours ago may be charged without asking.

### Key points

- Accept fast, store once, and do the rest behind it.
- The stream of the table makes the event, so data and event cannot differ.
- One business ID, carried through all steps, prevents double work everywhere.
- Alarm on the state of the business and compare with the partner every night.

### Questions

Question: How does this design make sure that a card is never charged twice?
Answer: One order ID goes through the whole flow. The table accepts it only once, the execution of the state machine is named after it, and the payment provider receives it as the idempotency key. Even if events or steps are repeated, the provider returns the result of the first charge.

Question: Why does the accept function not publish the event itself?
Answer: Writing to the table and publishing would be two steps, and a crash between them would lose the event or announce an order that does not exist. The table's stream turns the committed write into an event, so the two cannot differ.

Question: What are the disadvantages of such an event-driven design?
Answer: The result is not known at once, so the client needs a state to ask for. Errors are spread over many services, which needs tracing, correlation IDs and dead-letter queues. Duplicates and changed order must be handled everywhere. For a small shop with little traffic, one application with a database is simpler.

Question: Which errors do you retry in the payment step and which not?
Answer: Retry temporary errors such as timeouts, throttling and server errors, with growing waits and the same idempotency key. Do not retry final answers such as a refused card or an invalid request, since they will fail again. They lead to the compensation and to a message to the customer.
