---
title: Watching and securing an AWS environment
level: advanced
---

## CloudWatch: metrics, logs, alarms and traces
A customer writes "the site is slow". You need to answer three questions fast: is it true, since when, and which part? **CloudWatch** collects the numbers, texts and traces that answer them.

### Metrics

A **metric** is a series of numbers over time. It has a **namespace** (`AWS/ApplicationELB`), a name (`TargetResponseTime`) and **dimensions**, which are key-value pairs such as the load balancer.

Each combination of dimensions is a separate metric with its own charge. So never use a user ID or request ID as a dimension.

Most services send metrics without any setup. One gap surprises everybody: EC2 reports CPU and network, but **not memory and not disk space**, because AWS cannot see into your operating system. For these, install the CloudWatch agent.

### Percentiles, not averages

If 98 requests take 100 milliseconds and two take 10 seconds, the average is 298 milliseconds. It describes nobody. Look at **percentiles**: p50 is the typical user, and p99 is the slowest one in a hundred.

```python
import math


def percentile(values, p):
    ordered = sorted(values)
    return ordered[math.ceil(p / 100 * len(ordered)) - 1]


times = [100] * 98 + [10_000] * 2
print(sum(times) / len(times), percentile(times, 50), percentile(times, 99))
```

Output:
```text
298.0 100 10000
```

### Alarms

An **alarm** watches a metric and has the states `OK`, `ALARM` and `INSUFFICIENT_DATA`. It can send to SNS, start scaling or restart an instance.

```bash
aws cloudwatch put-metric-alarm --alarm-name orders-5xx \
  --namespace AWS/ApplicationELB --metric-name HTTPCode_Target_5XX_Count \
  --dimensions Name=LoadBalancer,Value=app/web/50dc6c495c0c9188 \
  --statistic Sum --period 60 --evaluation-periods 5 \
  --datapoints-to-alarm 3 --threshold 20 \
  --comparison-operator GreaterThanThreshold \
  --treat-missing-data notBreaching --alarm-actions "$TOPIC_ARN"
```

"3 of 5 minutes" avoids an alarm for one bad minute. `treat-missing-data` matters: this metric has no value when there are no errors, and silence should count as good. For a heartbeat it is the opposite, and missing data must be `breaching`.

Good alarms are about **what users feel**: error rate, latency, age of the oldest message. Each alarm that wakes a person needs a clear action. High CPU alone is no reason to wake anybody. **Composite alarms** join several into one, and **anomaly detection** learns a normal range.

### Logs

A **log group** holds the logs of one app, and **streams** in it belong to single sources. By default logs are kept forever. Set a **retention** for each group.

Write logs as JSON, one object per line. Then **Logs Insights** can search the fields:

```text
fields @timestamp, path, status, duration_ms, request_id
| filter status >= 500
| stats count() as errors, pct(duration_ms, 99) as p99 by path, bin(5m)
| sort errors desc
| limit 20
```

It charges by the data that it reads, so choose a short time range. A **metric filter** turns log lines into a metric. The **embedded metric format** is better for your own numbers: the app writes a special JSON log line, and CloudWatch makes metrics from it, without an extra API call.

Never log passwords, tokens or full personal data. Data protection policies can mask patterns, but they are only a safety net.

### Traces

In a system with ten services, a slow request can be slow anywhere. A **trace** follows one request through all of them and shows the time of each part. **AWS X-Ray** stores and shows traces. For the code, use **OpenTelemetry**, an open standard, so that you are not tied to one product. Put the trace ID into your log lines, and you can jump from one to the other.

**Application Signals** builds service maps and goals (SLOs) from such data. **Synthetics** runs scripts that visit your site every few minutes, so you hear of an outage before the first customer, also at night when nobody visits.

### A dashboard that helps

| Row | Content |
|---|---|
| Users | requests, error rate, p50 and p99 |
| App | copies running, CPU, memory, restarts |
| Data | connections, load, replica lag, free disk |
| Queues | age of the oldest message, dead letters |

Mark deployments on the graphs. Most problems begin with a change.

### Exercise

Choose metrics, periods and thresholds for a queue worker that must finish each job within 15 minutes. Name two alarms: one that wakes somebody and one that only writes a ticket.

### Solution

- Wake somebody: `ApproximateAgeOfOldestMessage` above 600 seconds in 3 of 3 one-minute periods. After ten minutes of waiting, the promise of 15 is in danger, and there is still time to act.
- Ticket: the dead-letter queue has `ApproximateNumberOfMessagesVisible` above 0 for five minutes. Single bad jobs are not urgent, but somebody must look at them.

CPU of the workers is not used for alarms. It is useful on the dashboard, to find the reason later.

### Key points

- EC2 does not report memory and disk space without the agent.
- Use percentiles for latency, and alarm on what users feel.
- Decide for each alarm what missing data means.
- Write JSON logs with a request ID, and set a retention time.
- Traces show which service makes a request slow.

### Questions

Question: Which important metrics does EC2 not send to CloudWatch by default?
Answer: Memory use and disk space, because they are only visible inside the operating system. The CloudWatch agent collects them and can also send log files. CPU, network and status checks come without an agent.

Question: Why is the average a bad measure for latency?
Answer: A few very slow requests disappear in it, or they pull it to a value that no user experienced. Percentiles show the typical and the bad experience separately, for example p50 and p99, and alarms are usually set on a high percentile.

Question: How do you reduce false alarms at night?
Answer: Alarm on effects for users and not on causes, require several bad data points out of a longer window, define how missing data counts, and join related alarms with a composite alarm. Remove every alarm that has no action.

Question: A request passes through five services and is slow. How do you find the slow part?
Answer: With distributed tracing. Each service passes on the trace context and reports the time of its work, and X-Ray or another backend shows the timeline of the request. Then use the trace ID to find the matching logs of the slow service.

## CloudTrail, Config and threat detection
At 03:12 somebody opened a security group to the world. Who was it? Has it happened before? Does anything watch for it? Three groups of services answer: a record of actions, a record of states, and detectors that look for attacks.

### CloudTrail: who did what

Every API call leaves an **event** in CloudTrail:

```json
{
  "eventTime": "2026-05-03T03:12:44Z",
  "eventName": "AuthorizeSecurityGroupIngress",
  "eventSource": "ec2.amazonaws.com",
  "awsRegion": "eu-west-1",
  "sourceIPAddress": "203.0.113.9",
  "userIdentity": {
    "type": "AssumedRole",
    "arn": "arn:aws:sts::111122223333:assumed-role/Developer/dana"
  },
  "errorCode": null
}
```

There are kinds of events:

| Kind | Examples | On by default |
|---|---|---|
| Management | create a role, change a firewall | yes |
| Data | read an S3 object, call a function | no, many events and a charge |
| Insights | unusual numbers of calls or errors | no |

The **event history** in the console shows 90 days of management events. For more, create an **organization trail**. It covers all accounts and Regions and writes to a bucket in a log account. Turn on log file validation, which makes later changes detectable, and Object Lock on the bucket. Turn on data events for buckets with sensitive data. Without them, you can never answer the question "which files did the attacker read?".

Events arrive after some minutes, so CloudTrail is a record and not a live alarm. For quick reactions, use EventBridge rules on these events.

### AWS Config: how did it look?

**AWS Config** records the settings of resources over time. You can ask how a security group looked last Tuesday, and what changed. **Config rules** check states all the time: "all volumes are encrypted", "no bucket is public". A rule can start a repair.

CloudTrail says **who acted**, and Config says **what the state was**. Interviewers like this pair.

### Detectors

| Service | Looks for |
|---|---|
| GuardDuty | attacks in progress: stolen credentials, mining, contact to known bad addresses |
| Inspector | known holes in EC2, images and Lambda functions |
| Macie | personal data in S3 |
| IAM Access Analyzer | resources open to the outside, unused rights |
| Security Hub | collects all findings and checks against standards |

**GuardDuty** reads CloudTrail, flow logs and DNS queries by itself. You turn it on for the whole organization and all Regions, even unused ones, because attackers like to work where nobody looks.

A finding that nobody reads is worth nothing. Send those of high severity through EventBridge to the tool where your team is on call, and the rest to a weekly list.

### Reacting to an incident

Say that GuardDuty reports: the credentials of an instance role are used from outside AWS. Prepare a plan like this before you need it.

1. **Contain**. Attach a deny policy for older sessions to the role ("revoke sessions"). Move the instance into a security group without any rule. Do not terminate it.
2. **Keep evidence**. Take snapshots of its disks, and copy logs to a safe account.
3. **Find the extent**. Search CloudTrail for everything that this role did since the first sign. Look for created users, keys, roles, functions, and shared snapshots.
4. **Remove**. Replace the instance from a clean image, close the hole (here probably a web app without IMDSv2), and rotate every secret that the role could read.
5. **Learn**. Write down what happened, without blame, and what would have found it sooner.

To question large amounts of CloudTrail data, use Athena with SQL on the bucket:

```sql
SELECT eventtime, eventname, sourceipaddress, errorcode
FROM cloudtrail_logs
WHERE useridentity.arn LIKE '%assumed-role/orders-api/%'
  AND eventtime > '2026-05-03T00:00:00Z'
ORDER BY eventtime;
```

### Exercise

Security groups must never allow SSH from the whole internet. Describe one measure that prevents it, one that finds it, and one that repairs it.

### Solution

- **Prevent**: nobody has the right to change security groups by hand in production, and the pipeline checks the infrastructure code for `0.0.0.0/0` on port 22 before it is applied. A service control policy cannot easily look into the rules, but it can limit the action to the role of the pipeline.
- **Find**: the managed Config rule for restricted SSH marks each such group as noncompliant, and Security Hub shows it.
- **Repair**: the rule starts an automation of Systems Manager, or an EventBridge rule on `AuthorizeSecurityGroupIngress` starts a function, that removes the rule and informs the team.

And use Session Manager, so that no one needs port 22.

### Key points

- CloudTrail answers who did what, and Config answers how a resource looked over time.
- Data events, such as reading S3 objects, must be turned on before you need them.
- GuardDuty finds attacks, Inspector finds holes, and Macie finds personal data.
- Contain an incident first and keep evidence. Do not start with deleting.

### Questions

Question: What is the difference between CloudTrail and AWS Config?
Answer: CloudTrail records API calls: who did what, when and from where. Config records the configuration of resources over time and checks it against rules. After a problem, Config shows what changed, and CloudTrail shows who changed it.

Question: An attacker had access to a role for two days. How do you find out which S3 objects were read?
Answer: From CloudTrail data events for S3, if they were turned on for the bucket, or from S3 server access logs. If neither existed, you cannot prove it and must assume that everything the role could read was read. That is why data events belong on sensitive buckets.

Question: What does GuardDuty do, and does it block attacks?
Answer: It analyzes CloudTrail, network flow and DNS data and reports suspicious behavior, such as credentials used from an unusual place. It does not block by itself. You connect its findings through EventBridge to people or to automatic reactions.

Question: GuardDuty reports mining software on an instance. What are your first steps?
Answer: Isolate the instance with a security group that allows nothing and revoke the sessions of its role, but keep it for analysis. Take snapshots, search CloudTrail for actions of that role, and then replace the instance from a clean image, close the way in and rotate the secrets it could read.

## KMS encryption and secrets management
Somebody finds an old copy of your backup. If it is encrypted and the key is not with it, nothing happened. Encryption on AWS is easy to turn on. The interesting part is who may use the key.

### KMS keys

**KMS** (Key Management Service) holds keys in protected hardware. The key material never leaves it. Programs send small data to KMS to encrypt or decrypt, or, much more often, ask for a data key.

| Kind | Who controls it |
|---|---|
| AWS owned key | AWS, you do not see it |
| AWS managed key (`aws/s3`) | AWS, you see its use but cannot change the policy |
| Customer managed key | you: policy, rotation, deletion |

You need a customer managed key when another account must decrypt, or when you must control and prove who can.

### Envelope encryption

KMS encrypts at most 4 KB per call. A file of 10 GB is handled by **envelope encryption**:

1. The service asks KMS for a **data key** and receives it twice: readable and encrypted.
2. It encrypts the file with the readable data key and forgets that key.
3. It stores the encrypted data key next to the file.
4. To read, it sends the encrypted data key to KMS, gets the readable one, and decrypts the file.

This toy program shows the idea. The XOR cipher is only for demonstration and is not secure.

```python
def xor(data, key):
    return bytes(b ^ key[i % len(key)] for i, b in enumerate(data))


class ToyKms:
    def __init__(self):
        self._master = b"master-key-stays-here"

    def generate_data_key(self):
        plain = b"data-key-1"
        return plain, xor(plain, self._master)

    def decrypt(self, wrapped):
        return xor(wrapped, self._master)


kms = ToyKms()
plain_key, wrapped_key = kms.generate_data_key()
stored = {"key": wrapped_key, "body": xor(b"salary list", plain_key)}
del plain_key

print(xor(stored["body"], kms.decrypt(stored["key"])).decode())
```

Output:
```text
salary list
```

So large data never goes to KMS, and whoever steals the file still needs the right to call `kms:Decrypt`.

### Key policies

Every KMS key has a **key policy**, and nobody has access without it, not even administrators. The default policy has a statement for `arn:aws:iam::111122223333:root`. It means: "IAM policies in this account may grant access". Without this statement, only the principals named in the key policy count.

For another account, the key policy must name it, and the identity there needs an IAM policy for the key too.

Services use keys through **grants**, temporary rights for one purpose. An Auto Scaling group that cannot start instances with encrypted disks often lacks one.

**Rotation**: KMS can make new key material each year, or in an interval that you choose. The key ID stays, and old data stays readable. Nothing must be encrypted again.

**Deletion** has a waiting time of 7 to 30 days, because all data under the key is lost for good. **Disable** a key first and see what breaks.

### Secrets

A database password does not belong into code, images, environment files or Git. Two services store it:

| Property | Secrets Manager | Parameter Store |
|---|---|---|
| For | passwords, API tokens | settings, simple secrets (SecureString) |
| Rotation | built in, with a function | none |
| Charge | per secret and call | standard parameters without charge |
| Size | 64 KB | 4 KB standard, 8 KB advanced |
| Copies in other Regions | yes | no |

```python
import json
import time

import boto3

client = boto3.client("secretsmanager")
_cache = {}


def get_secret(name, max_age=300):
    value, loaded = _cache.get(name, (None, 0))
    if value is None or time.monotonic() - loaded > max_age:
        text = client.get_secret_value(SecretId=name)["SecretString"]
        value = json.loads(text)
        _cache[name] = (value, time.monotonic())
    return value
```

Keep a secret in memory for some minutes. Asking for every request is slow and can hit limits. If the database refuses the password, load the secret again at once, because it was probably just rotated.

During **rotation**, a function creates a new password, sets it in the database, tests it and marks it as current. With **two users in turn**, the old password works until the next rotation, so no connection fails in between.

ECS tasks read secrets only when they start. After a rotation, tasks that got the value as an environment variable still have the old one until they are replaced.

The best secret is none at all: IAM roles for AWS services, IAM authentication for databases, OIDC for build systems.

### Exercise

Account A shares an encrypted RDS snapshot with account B, but B gets an error about the key. The snapshot uses the key `aws/rds`. Why, and what are the steps?

### Solution

`aws/rds` is an AWS managed key. Its policy cannot be changed, so no other account can use it.

1. In A, create a customer managed key, and allow account B in its key policy to decrypt, describe the key and create grants.
2. In A, copy the snapshot with this new key, and share the copy with B.
3. In B, give the role IAM rights on the key.
4. In B, copy the snapshot with a key of account B. Then B no longer depends on the key of A.

### Key points

- KMS keys never leave the service, and data is encrypted with data keys.
- The key policy decides, even over administrators.
- Only customer managed keys can be shared with other accounts.
- Disable a key before you delete it, because its data is lost with it.
- Cache secrets for minutes, and prefer roles to secrets.

### Questions

Question: What is envelope encryption, and why is it used?
Answer: Data is encrypted with a data key, and the data key is encrypted with a KMS key and stored next to the data. Large data never has to travel to KMS, which accepts only 4 KB, and access is controlled in one place by the right to decrypt the data key.

Question: An administrator with full IAM rights gets access denied when reading an encrypted object. Why?
Answer: The KMS key policy must allow the access. If it neither names the administrator nor delegates to IAM policies of the account, no IAM right helps. The error names kms:Decrypt, and the key policy must be changed by somebody who may administer the key.

Question: Do you need to encrypt your data again after a KMS key was rotated?
Answer: No, not with automatic rotation. KMS keeps the old key material under the same key ID and uses it to decrypt older data, while new data uses the new material. If the key itself was exposed or must be replaced, you create a new key and encrypt the data again.

Question: How do you choose between Secrets Manager and Parameter Store?
Answer: Secrets Manager for passwords that must be rotated or copied to other Regions or shared with accounts. Parameter Store for settings and simple secrets without rotation, where its standard tier is enough. Both encrypt with KMS and control access with IAM.

## Many accounts: Organizations and guardrails
At ten accounts, nobody can check settings by hand. At one hundred, each team does something different. You need rules that hold everywhere, without a central team that approves each step.

### Organizations

**AWS Organizations** joins accounts into a tree. **Organizational units** (OUs) are the branches. Group accounts by the rules that they need, and not by the chart of your company.

```text
root
+-- Security        log archive, audit
+-- Infrastructure  network, shared tools
+-- Workloads
|   +-- Production
|   +-- Test
+-- Sandbox         experiments, deleted every month
+-- Suspended       accounts that wait to be closed
```

The organization pays one bill, and discounts are shared. Many security services can be run for all accounts from one **delegated administrator** account. The management account itself stays empty, because the policies below do not limit it.

### Service control policies

An **SCP** sets the outer limit for an OU or account. It grants nothing. It also limits the root user of member accounts.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ProtectTheRecord",
      "Effect": "Deny",
      "Action": [
        "cloudtrail:StopLogging",
        "cloudtrail:DeleteTrail",
        "guardduty:DeleteDetector",
        "organizations:LeaveOrganization"
      ],
      "Resource": "*"
    },
    {
      "Sid": "OnlyOurRegions",
      "Effect": "Deny",
      "NotAction": ["iam:*", "sts:*", "route53:*", "cloudfront:*", "support:*"],
      "Resource": "*",
      "Condition": {
        "StringNotEquals": {
          "aws:RequestedRegion": ["eu-west-1", "eu-central-1", "us-east-1"]
        }
      }
    }
  ]
}
```

`NotAction` leaves out global services, which run in `us-east-1`. The list in real life is longer. Always test an SCP on an OU with one test account before production, since one wrong line can stop every pipeline.

**Resource control policies** (RCPs) do the same from the side of the resource: "no S3 bucket in our organization can be used by identities from outside". **Declarative policies** set service settings, such as "no public sharing of AMIs", and keep them.

### Kinds of guardrails

| Kind | Example | Tool |
|---|---|---|
| Preventive | this action is impossible | SCP, RCP, permissions boundary |
| Detective | this state is reported | Config rules, Security Hub |
| Proactive | this code is stopped before it runs | checks in the pipeline, CloudFormation hooks |

Prevent only what is always wrong. For everything else, detect and talk. Rules that stop normal work make people look for ways around.

### New accounts by machine

A new account should be ready in an hour: with its trail, its network, its roles, its budget and its contact. **AWS Control Tower** sets up such a base, a **landing zone**, with guardrails and an account factory. Companies with special needs do the same with their own Terraform code.

### Access for people

With **IAM Identity Center**, people belong to groups in the company directory. A **permission set** is a role template, such as "read only" or "database admin". You assign group + permission set + account. When a person leaves, the directory removes them, and all access ends.

For dangerous rights in production, use temporary access: somebody asks, a colleague approves, and the right ends after an hour. And plan an **emergency access** for the day on which the sign-in service itself is down: two IAM users with hardware keys in a safe, with an alarm on each use. This is one of the few good reasons for IAM users.

### Networks for many accounts

A network account owns the Transit Gateway, the shared subnets and the way to the internet. Teams get subnets and cannot open a way of their own. DNS zones are shared too. This saves NAT gateways and gives one place for a firewall.

### Layers

No single measure is enough, so design layers. Take a customer database:

1. Its account has few people, and SCPs protect the logs.
2. Its subnet has no way to the internet.
3. Its security group knows only the app.
4. Its password is rotated, and its connections use TLS.
5. Its disks and snapshots are encrypted with a key of their own.
6. Its access is recorded, and GuardDuty watches.
7. Its backups are in another account, and nobody can delete them.

Each layer assumes that the one before has failed.

### Exercise

A team in a sandbox account wants to try all services freely. The company wants no surprise bills, no customer data there, and no way from it to production. Which rules do you set?

### Solution

- An OU `Sandbox` with an SCP that denies the largest instance types, long commitments such as Savings Plans, leaving the organization and stopping the logs, and all Regions but one.
- A budget with a mail to the owner, and an action that attaches a denying policy at 100 percent.
- No attachment to the Transit Gateway, no peering, and an RCP or bucket policies that keep identities of the sandbox away from production data.
- A job that deletes all resources each month, announced to the team, with a tag for exceptions that ends after some days.
- Macie or a simple rule: no real data, only generated test data.

Inside these borders, the team has administrator rights. This is the point of guardrails: freedom inside a safe area.

### Key points

- Group accounts by the rules they need, and keep the management account empty.
- An SCP limits and never grants, and it also binds root users of member accounts.
- Prevent what is always wrong, and detect the rest.
- New accounts come from a machine, with logs, network and roles in place.
- Security comes from several layers that each assume that another one failed.

### Questions

Question: Does an SCP that allows everything give users permissions?
Answer: No. An SCP only sets the maximum for the accounts below it. Users and roles still need IAM policies that allow the action. What counts is the overlap of the SCPs on the path and the IAM permissions.

Question: Why should the management account hold no workloads?
Answer: SCPs do not apply to it, so guardrails cannot protect it, and whoever controls it can control the organization with all accounts. Few people get access, and services such as GuardDuty are run from a delegated administrator account.

Question: What is the difference between preventive and detective guardrails?
Answer: A preventive guardrail makes an action impossible, for example with an SCP. A detective one lets it happen and reports the bad state, for example with a Config rule. Prevent the few things that are always wrong and detect the others, so that teams can work.

Question: How would you give an employee access to production for one urgent repair?
Answer: Through a request for a permission set that is approved by a second person and ends after a short time. The session has a name that shows the person, CloudTrail records it, and nothing remains afterwards. A permanent administrator role for everybody would be the wrong answer.
