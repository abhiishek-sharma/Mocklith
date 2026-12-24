---
title: In depth
level: advanced
---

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

### Key points

- Cross-account access needs an allow on both sides, so the bucket policy in account B must also allow that role.

### Questions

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

### Key points

- The work takes longer than the visibility timeout, so the message becomes visible again and a second worker takes it.

### Questions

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

### Key points

- Add a gateway endpoint for S3 to the private route tables, so this traffic no longer passes through the NAT gateway.

### Questions

Question: Your NAT gateway bill is high because private servers move a lot of data to S3. What do you change, and what do you gain besides cost?
Answer: Add a gateway endpoint for S3 to the private route tables, so this traffic no longer passes through the NAT gateway. You also remove the need for an internet path to S3 and can use an endpoint policy to limit which buckets are reachable.

## Planning for the loss of a Region
Two numbers drive disaster recovery. RTO is how long you may be down. RPO is how much recent data you may lose, measured in time. Copying backups to another Region is the cheapest plan and the slowest to recover. A pilot light keeps the data copied and the core parts ready. A warm standby runs a small working copy. Active-active serves users from both Regions, which recovers fastest but costs most and forces you to handle conflicting writes. Copies between Regions are usually asynchronous, so the newest writes can be lost. A plan you never practised is a guess, so run the failover on purpose and measure it.

### Key points

- RTO is the longest acceptable downtime and RPO is the longest acceptable window of lost data.

### Questions

Question: What do RTO and RPO mean, and how do they lead you to a warm standby instead of plain backups?
Answer: RTO is the longest acceptable downtime and RPO is the longest acceptable window of lost data. If restoring from backups takes longer than the RTO, or backups are older than the RPO allows, you need data copied all the time and a small running copy that can grow, which is a warm standby.
