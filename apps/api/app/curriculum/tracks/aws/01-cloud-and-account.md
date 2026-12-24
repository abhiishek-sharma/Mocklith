---
title: The cloud, your account and your tools
level: basic
---

## Cloud computing, Regions and Availability Zones
Imagine that you must run a web shop. Without a cloud you buy servers, wait for delivery, find a room with cooling and power, and pay for all of it before the first customer arrives. If the shop grows ten times in a week, you are too small. If nobody comes, the money is gone.

**Cloud computing** means that you rent computing resources over the internet and pay for what you use. AWS (Amazon Web Services) owns the buildings and machines. You ask for a server, a database or storage with an API call, get it in seconds or minutes, and give it back when you are done.

### Three levels of service

| Level | You manage | AWS manages | Example |
|---|---|---|---|
| Infrastructure (IaaS) | operating system, runtime, app, data | hardware, network, virtualization | EC2 |
| Platform (PaaS) | app settings and data | also the operating system and the software | RDS |
| Serverless | code and data | also the number of servers | Lambda, S3, DynamoDB |

The further down you go in this table, the less work you have and the less you can control. A good default is to start from the bottom and move up only when you need the control.

### The shared responsibility model

Security is split. AWS is responsible for the security **of** the cloud: buildings, hardware, the network between data centers and the software of managed services. You are responsible for security **in** the cloud: your data, who has access, network rules, encryption settings and, on EC2, the patches of the operating system.

The line moves with the service. On EC2 you patch Linux. On RDS, AWS patches the operating system and offers database updates, but you still choose who can connect. On S3 there is nothing to patch, but if you make a bucket public, that is your mistake and not a fault of AWS.

### Regions

A **Region** is a geographic area with its own group of data centers, such as `eu-west-1` in Ireland or `ap-south-1` in Mumbai. Regions are isolated from each other. A server or a database that you create in one Region does not appear in another, and AWS does not copy your data to another Region unless you ask for it.

You choose a Region by four questions:

1. Which laws or contracts say where the data may be?
2. Where are the users? Distance adds delay. A round trip between two continents often takes more than 100 milliseconds.
3. Does the Region offer the services and server types that you need? New features do not reach all Regions at once.
4. How do costs compare? The same service is not equally expensive everywhere.

### Availability Zones

Each Region has several **Availability Zones** (AZs), usually three or more. An AZ is one or more data centers with their own power, cooling and network. The zones of a Region are far enough apart that a fire or flood should not hit two of them, and close enough for links with a delay of a few milliseconds at most.

This gives you the central rule of design on AWS: **run on at least two zones**. A single server in one zone fails with its zone. Two servers in two zones behind a load balancer survive.

```bash
aws ec2 describe-availability-zones \
  --region eu-west-1 \
  --query "AvailabilityZones[].[ZoneName,ZoneId]" \
  --output table
```

The name `eu-west-1a` can mean a different place in your account than in another account. The **zone ID**, such as `euw1-az1`, means the same place for everybody. Use the ID when two accounts must agree on a zone.

### Edge locations and where services live

**Edge locations** are many small sites around the world. They do not run your servers. They hold cached copies of content for CloudFront and answer DNS queries for Route 53, so that users connect to something near them.

Services have a scope, and you should know it for each one that you use.

| Scope | Examples | What it means |
|---|---|---|
| Zone | EC2 instance, EBS volume, subnet | lost or unreachable when the zone fails |
| Region | S3 bucket, SQS queue, DynamoDB table, Lambda | already spread over several zones |
| Global | IAM, Route 53, CloudFront | one setup for all Regions |

### Exercise

A company runs its booking site on two EC2 instances in `eu-central-1a`, with uploaded files in an S3 bucket in the same Region. The zone `eu-central-1a` loses power for two hours. What happens to the site and to the files? What is the smallest change that helps?

### Solution

The site is down, because both instances are in the failed zone. The files stay safe and readable, because S3 (in its standard class) keeps data in several zones and is a regional service. The smallest change is to run the second instance in another zone and to put a load balancer that covers both zones in front of them. If the database also runs in only one zone, it needs a standby in another zone too, otherwise the site still stops.

### Key points

- AWS secures the cloud itself, and you secure what you put in it.
- A Region is isolated, and your data stays there unless you copy it.
- An Availability Zone can fail as a unit, so use at least two.
- Know the scope of each service: zone, Region or global.

### Questions

Question: What is the difference between a Region and an Availability Zone?
Answer: A Region is a geographic area that is isolated from the other Regions. It contains several Availability Zones, each made of one or more data centers with separate power and network. Zones in a Region have fast links, so you can run one application over several of them and survive the loss of one.

Question: Explain the shared responsibility model with an example.
Answer: AWS protects the hardware, buildings and managed software, and the customer protects data, access, configuration and anything they install. On EC2 the customer patches the operating system, while on RDS AWS patches it. A public S3 bucket or a leaked access key is on the customer's side.

Question: How would you choose a Region for a new product?
Answer: First check legal rules on where the data may be stored. Then compare the delay to the users, whether all needed services exist there, and the cost. If two Regions pass, take the one closest to most users.

Question: Does putting data in S3 protect it from the loss of an Availability Zone?
Answer: Yes for the standard storage class and most others, because S3 stores objects across at least three zones in the Region. The One Zone classes keep data in a single zone, so their data can be lost with it. Protection against the loss of a whole Region needs replication to another Region.

## Setting up an AWS account safely
An AWS account is two things at once. It is a container for resources, and it is a border: by default nothing in one account can touch another. It is also the unit of the bill. When an account is taken over by a stranger, the usual result is hundreds of servers running at your cost within minutes. So the first hour with a new account goes into locking it down.

### The root user

When you create an account, you get one identity with the email address of the owner: the **root user**. It can do everything, including closing the account, and policies inside the account cannot limit it. Use it almost never.

1. Give it a long password that is stored in a safe place.
2. Turn on **multi-factor authentication** (MFA), if possible with a hardware key or a passkey. AWS requires MFA for root users.
3. Make sure that it has no access keys. A key for root is a key to everything.
4. Use an email address of a group that will still exist when one person leaves.

Only a few tasks need root, for example closing the account or changing its email address. In a company with many accounts, the central administrators can even remove the root credentials of member accounts.

### Sign in as a normal person

For daily work, set up **IAM Identity Center**. It gives each person one sign-in page for all accounts of the company, can use the company directory as the source of users, and hands out credentials that expire after some hours. Its cousin, the **IAM user**, has a password and access keys that live until somebody removes them. IAM users still work, and in a private test account one may be enough, but they are the old way for people.

Give people only what they need. A developer may get full rights in a test account and read-only rights in production.

### Keep the bill visible

AWS does not stop your resources when they become expensive. Create a **budget** in AWS Budgets on the first day, with an email at 50, 80 and 100 percent of the amount that you expect. Also turn on Cost Anomaly Detection, which reports unusual spending. A budget is a warning and not a limit. It works on billing data that arrives some hours late, so it cannot save you from a mistake within minutes.

> Things that people forget and that keep costing: NAT gateways, load balancers, unattached disks, old snapshots, public IPv4 addresses and databases that were only stopped. RDS starts a stopped database again after seven days.

### Turn on the record

**CloudTrail** records API calls: who did what, when and from where. The last 90 days of management events are visible without setup. To keep them longer, create a trail that writes to an S3 bucket, best in another account that attackers cannot reach from the first one.

### One account is not enough

Beginners put test and production into one account and separate them with names. Then a cleanup script with a wrong filter deletes production. Because an account is a real border, companies use several and manage them with **AWS Organizations**. A common start is:

| Account | Purpose |
|---|---|
| Management | only billing and the organization itself, no workloads |
| Security or log archive | central logs that nobody can change |
| Development | free experiments |
| Staging | a copy of production for tests |
| Production | few people, all changes by a pipeline |

You learn more about this in the chapter on security.

### When an account is compromised

You find servers in a Region that you never use. Act in this order.

1. Deactivate the leaked access key, or remove the sessions of the role. Do not begin with deleting servers, because the attacker would just start new ones.
2. Change the root password and check that MFA is still yours.
3. Look for what the attacker left behind: new users, roles, keys, functions and rules in every Region.
4. Use CloudTrail to see what was done and which data was read.
5. Remove the resources, open a support case, and find out how the key leaked.

### Exercise

You take over an account from a colleague who left. Write a list of checks for the first day, with the reason for each.

### Solution

1. Is the root email address one that you control? Otherwise you cannot recover the account.
2. Does root have MFA and no access keys? The IAM credential report shows both.
3. Which IAM users exist, and when was each key last used? Old keys of the colleague are deactivated first, watched for some days, and then deleted.
4. Which roles trust other accounts? An unknown account number in a trust policy is a hidden door.
5. Does a trail exist, and does a budget send mail to a person who reads it?
6. Which Regions have resources? A Region that nobody uses should be empty.

### Key points

- The root user gets MFA, no access keys and no daily work.
- People sign in through IAM Identity Center and get credentials that expire.
- A budget warns with some delay. It does not stop anything.
- Accounts are the strongest border, so separate production from everything else.

### Questions

Question: Why should you not use the root user for daily work?
Answer: It can do everything in the account, including closing it, and IAM policies in the account cannot limit it. A stolen root password or key is therefore the worst case. Daily work uses roles with limited rights and temporary credentials, and root stays locked away with MFA.

Question: Why do companies use several AWS accounts instead of one?
Answer: An account is a hard border for permissions, quotas and billing. A mistake or an attack in the development account cannot reach production, costs are easy to separate, and strict rules can apply to production only. AWS Organizations makes many accounts manageable.

Question: An access key was pushed to a public repository. What do you do first?
Answer: Deactivate the key at once, because scanners find such keys within minutes. Then check CloudTrail for everything that key did, look for new users, roles and resources in all Regions, and clean up. Removing the commit is not enough, since copies already exist. Afterwards replace long-lived keys with roles.

Question: Does an AWS budget stop spending when the limit is reached?
Answer: Not by itself. It sends notifications, and billing data arrives with a delay of hours. You can attach actions, for example applying a restrictive policy or stopping certain instances, but you must set them up.

## The CLI, the SDKs, ARNs, tags and quotas
You can create everything in the **console**, the web interface. It is good for looking around and for learning. For real work it has a flaw: nobody can see later which clicks were made, and nobody can repeat them. Every action in the console is an API call, and you can send the same calls from a terminal or a program.

### Setting up the CLI

The AWS CLI (version 2) is one program with a command for every service. First give it a **profile**, which is a named set of settings.

```bash
aws configure sso --profile shop-dev
aws sso login --profile shop-dev
export AWS_PROFILE=shop-dev
aws sts get-caller-identity
```

The first command asks for the sign-in page of your company, the account and the role, and writes them to `~/.aws/config`. The second opens a browser and gets temporary credentials. The last one answers the question "who am I?". Run it whenever something is denied, because the wrong profile is the most common reason.

```json
{
  "UserId": "AROAEXAMPLEID:dana",
  "Account": "111122223333",
  "Arn": "arn:aws:sts::111122223333:assumed-role/Developer/dana"
}
```

### Where credentials come from

The CLI and all SDKs look for credentials in a fixed order and take the first that they find. In short: explicit options and code, environment variables, the shared files in `~/.aws`, and then the role of the container or the EC2 instance. This has two results. Your program needs no keys in its code, since the same code finds your profile on your laptop and the role on a server. And an old environment variable silently wins over the role that you expected.

### Filtering answers

`--query` picks fields with the JMESPath language, and `--output` sets the format.

```bash
aws ec2 describe-instances \
  --filters "Name=instance-state-name,Values=running" \
  --query "Reservations[].Instances[].[InstanceId,InstanceType]" \
  --output text
```

`--filters` works on the side of AWS and sends less data. `--query` works on your machine after the data arrived.

Large answers come in **pages**. The CLI fetches all pages for you, but an SDK does not unless you use its paginator. A script that handles only the first 1000 objects of a bucket is a classic bug.

```python
import boto3

s3 = boto3.client("s3")
total = 0
for page in s3.get_paginator("list_objects_v2").paginate(Bucket="example-reports"):
    total += sum(item["Size"] for item in page.get("Contents", []))
print(total)
```

### Names: the ARN

Every resource has an **Amazon Resource Name**. You need it in policies and events.

```text
arn:partition:service:region:account-id:resource
arn:aws:lambda:eu-west-1:111122223333:function:resize
arn:aws:s3:::example-reports/2026/may.csv
arn:aws:iam::111122223333:role/orders-api
```

Some parts can be empty. S3 bucket names are unique across all customers, so the Region and account are missing. IAM is global, so it has no Region.

### Tags

A **tag** is a key with a value on a resource, such as `team=payments`. Tags answer "whose is this?" months later, split the bill, and can even control access. Agree on a short list, for example `team`, `service`, `environment` and `owner`, and set them by code. To see tags in cost reports, activate them as cost allocation tags. They count only from that moment.

### Quotas and throttling

Each account has **quotas** per Region, for example for the number of virtual processors or parallel Lambda executions. Many can be raised in Service Quotas, but not within minutes, so check them before a launch and not during one.

Each API also has a limit on calls per second. Above it you get an error such as `ThrottlingException`. The right answer is to try again with **exponential backoff and jitter**: wait longer after each failure, and add a random part, so that many clients do not come back at the same moment. The SDKs do this for you.

```python
def waits(tries, base=0.2, cap=5.0):
    return [min(cap, base * 2**attempt) for attempt in range(tries)]


print([round(limit, 1) for limit in waits(7)])
```

Output:
```text
[0.2, 0.4, 0.8, 1.6, 3.2, 5.0, 5.0]
```

These numbers are the upper limits. With full jitter, the real wait is a random value between zero and the limit.

### Exercise

Write a command that prints the names of all S3 buckets, one per line, and a second one that prints how many EBS volumes in `eu-west-1` are not attached to any instance.

### Solution

```bash
aws s3api list-buckets --query "Buckets[].[Name]" --output text

aws ec2 describe-volumes --region eu-west-1 \
  --filters "Name=status,Values=available" \
  --query "length(Volumes)"
```

The inner brackets in `[].[Name]` make each name a row of its own, so the text output has one per line. A volume has the status `available` when nothing uses it, and `length` counts the list.

### Key points

- Every console action is an API call that the CLI and the SDKs can make too.
- aws sts get-caller-identity shows who you are and is the first step of debugging.
- Credentials are found in a fixed order, so code never needs keys inside.
- Page through long lists, and retry throttled calls with backoff and jitter.

### Questions

Question: How does an application on EC2 find its AWS credentials if there is no key in its configuration?
Answer: The SDK walks through a chain: explicit settings, environment variables, shared files, and then the role that is attached to the container or instance. On EC2 it asks the metadata service for the temporary credentials of the role and renews them before they expire.

Question: What is an ARN, and why do S3 bucket ARNs have no account number?
Answer: An ARN is the unique name of a resource, made of partition, service, Region, account and resource. S3 bucket names share one global namespace in their partition, so the bucket name alone is unique and the Region and account parts stay empty.

Question: What is exponential backoff with jitter, and why is the jitter needed?
Answer: After each failed call the client doubles its waiting time, up to a cap, and picks a random wait below that value. Without the random part, all clients that failed together would try again together and overload the service in waves.

Question: A script that counts files in S3 always reports exactly 1000. What is wrong?
Answer: The list call returns at most 1000 keys per page, and the script reads only the first page. It should follow the continuation token or use the paginator of the SDK.
