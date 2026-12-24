---
title: The basics
level: basic
---

## Regions and Availability Zones
A Region is a geographic area where AWS runs data centers, such as `eu-west-1`. Each Region has several Availability Zones. A zone is one or more data centers with their own power and network, far enough apart that one local failure should not take down two zones, and close enough for fast links between them. Pick a Region by distance to users, legal rules about data, and which services it offers. Then spread your servers over at least two zones. A single server in a single zone is the most common weak point in a first design.

```bash
aws ec2 describe-availability-zones \
  --region eu-west-1 \
  --query "AvailabilityZones[].ZoneName"
```

### Key points

- Both servers share the zone's power, cooling and network, so one zone failure stops the whole app.

### Questions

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

### Key points

- The role gives the app temporary credentials that are rotated automatically, so nothing long-lived is stored on the server.

### Questions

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

### Key points

- Servers are replaced and scaled, so their addresses change.

### Questions

Question: Why allow database traffic from the app's security group instead of from the IP addresses of the app servers?
Answer: Servers are replaced and scaled, so their addresses change. A rule that names the security group covers every server in that group, now and later, and allows nothing else.

## Storing files in S3
S3 stores objects in buckets. An object is a file with a key, metadata and a size, and you read or write it over HTTP. There are no real folders: a key such as `2026/report.csv` only looks like a path. S3 is built for very high durability and stores almost any amount of data, but it is not a disk. You replace whole objects rather than edit parts of them. New buckets block public access by default, so share single files through presigned URLs that expire. Turn on versioning if you must recover from an overwrite or a deletion.

```bash
aws s3 cp report.csv s3://example-reports/2026/report.csv
aws s3 presign s3://example-reports/2026/report.csv --expires-in 900
```

### Key points

- Create a presigned URL for that object with a short expiry time.

### Questions

Question: A customer needs to download one private file from your bucket. How do you allow that without making the bucket public?
Answer: Create a presigned URL for that object with a short expiry time. Anyone who holds the link can download that one file until it expires, and the bucket itself stays private.
