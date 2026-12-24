---
title: Servers and storage
level: basic
---

## Launching and choosing EC2 instances
**EC2** (Elastic Compute Cloud) rents virtual servers, called **instances**. Newer services hide servers from you, but most of them run on the same ideas. So EC2 is the right place to learn what a machine on AWS consists of.

### The choices at launch

| Choice | What it decides |
|---|---|
| AMI | the image of the disk: operating system and installed software |
| Instance type | processor, memory, network speed |
| Key pair | an SSH key for signing in, which you can often leave out |
| Subnet | the zone and the network, and whether it is public |
| Security group | which connections may come in and go out |
| Storage | size and type of the disks |
| Instance profile | the IAM role for the software on it |
| User data | a script for the first start |

```bash
IMAGES=/aws/service/ami-amazon-linux-latest
aws ec2 run-instances \
  --image-id "resolve:ssm:$IMAGES/al2023-ami-kernel-default-arm64" \
  --instance-type t4g.small \
  --subnet-id "$PRIVATE_SUBNET" \
  --security-group-ids "$WEB_SECURITY_GROUP" \
  --iam-instance-profile Name=web-server \
  --metadata-options HttpTokens=required \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=web-1}]'
```

An AMI ID is different in every Region and for every version. The `resolve:ssm:` form asks a public parameter for the newest ID, so the command does not grow old.

### Reading an instance type

Take `m7g.xlarge`. The letter `m` is the family, `7` is the generation, `g` marks an ARM processor made by AWS (Graviton), and `xlarge` is the size. Each step in size doubles processors and memory.

| Family | Built for | Example of use |
|---|---|---|
| t | small and uneven load, with CPU credits | test servers, small sites |
| m | balanced | most applications |
| c | much CPU for the memory | encoding, busy APIs |
| r, x | much memory for the CPU | databases, caches |
| i, d | fast or large local disks | search, data processing |
| g, p | graphics processors | machine learning, rendering |

Instances of the `t` family earn **CPU credits** while they are quiet and spend them under load. When the credits are used up, they either fall back to a low base speed or cost extra (the "unlimited" mode). A server that is fast in the morning and slow at noon is often out of credits. The metric `CPUCreditBalance` tells you.

ARM types often do the same work at a lower cost. Your software and container images must be built for `arm64`.

### Ways to pay

| Option | You give | You get | Use for |
|---|---|---|---|
| On-Demand | nothing | freedom to stop at any time | new or short work |
| Savings Plans | a promise to spend for 1 or 3 years | a lower rate | the steady part of the load |
| Reserved Instances | the same for a certain type | a lower rate | databases on RDS |
| Spot | the risk of losing it | a much lower rate | work that can stop and continue |
| Dedicated Hosts | a whole physical machine | isolation | license rules |

**Spot instances** are spare capacity. AWS can take them back with a warning of two minutes. They suit batch jobs, build workers and web servers in a large group with several instance types. They do not suit a single database.

### The life of an instance

An instance can be `pending`, `running`, `stopping`, `stopped` or `terminated`.

- **Stop** shuts it down and keeps the disks. You do not pay for the instance, but still for its disks. After a new start it may run on another machine, and its automatic public address is different.
- **Terminate** deletes it. By default the root disk is deleted too.
- **Reboot** keeps the machine and the address.
- **Hibernate** saves the memory to disk and continues later.

If you need an address that stays, attach an **Elastic IP**. Better, let a load balancer or a DNS name stand in front, so that no single server matters.

### When it does not work

- `InsufficientInstanceCapacity`: the zone has no free machine of that type right now. Try another zone, size or type.
- `VcpuLimitExceeded`: your quota is too small. Ask for more.
- The instance terminates itself at once: look at the state reason. A frequent cause is an encrypted disk whose KMS key you may not use.
- **Status checks**: the system check looks at the hardware of AWS, and the instance check at your operating system. If the first fails, stop and start the instance, and it moves to another machine. If the second fails, look at the system log.

### Exercise

Choose a family and a way to pay for each: a company database that runs day and night for years, a nightly job that converts 20,000 videos and can repeat a video, and a new web app with unknown load.

### Solution

- The database: a memory family such as `r`, with a one-year or three-year commitment, because the load is steady and known.
- The videos: a compute family such as `c`, on Spot, spread over several types and zones. If an instance is taken back, its video goes to another worker.
- The new app: `t` or `m`, On-Demand. After some months of measurements, cover the steady part with a Savings Plan.

### Key points

- The instance type name tells the family, the generation, special features and the size.
- The t family lives from CPU credits, and it slows down when they are gone.
- Spot is for work that can be interrupted with a warning of two minutes.
- Stop keeps the disks, and terminate deletes the instance.

### Questions

Question: What is the difference between stopping and terminating an EC2 instance?
Answer: A stopped instance keeps its EBS volumes and can start again, usually on another machine and with a new automatic public address. A terminated instance is gone, and its root volume is deleted by default. Data on instance store disks is lost in both cases.

Question: Why might a t-type instance suddenly become slow under a constant load?
Answer: It has used up its CPU credits and is limited to its base speed. The metric CPUCreditBalance shows it. Use the unlimited mode, a larger size, or a family without credits for constant load.

Question: When would you use Spot instances, and how do you handle interruptions?
Answer: For work that tolerates losing a machine: batch jobs, build workers, or stateless web servers in a group. Listen for the two-minute notice, stop taking new work, save progress outside the machine, and spread over many instance types and zones so that not everything is taken back at once.

Question: An instance fails its system status check. What do you do?
Answer: The problem is on the side of AWS, in the hardware or the network. Stop and start the instance, which moves it to another host. A reboot is not enough, because it stays on the same host. Automatic recovery or an Auto Scaling group can do this without you.

## Running EC2 well: images, user data and access
A server that somebody set up by hand is a risk. Nobody knows what was installed, and nobody can build a second one. On AWS you want the opposite: each server is a copy of a recipe and can be thrown away at any moment.

### User data runs at the first start

**User data** is a script that the instance runs as root when it starts for the first time.

```bash
#!/bin/bash
set -euxo pipefail
dnf install -y nginx
echo "ready" > /usr/share/nginx/html/health
systemctl enable --now nginx
```

It runs only once by default, not at each reboot. Its output is in `/var/log/cloud-init-output.log`, which is the first place to look when a new server lacks something. Never put passwords into user data. Everybody who may describe the instance can read it.

### Images: install before, not after

If the script takes six minutes, each new server is useless for six minutes, exactly when you need it. And if a package server is down, it fails. The better way is a **golden image**: install everything once, save it as an **AMI**, and start servers from that.

| Question | User data | Golden image |
|---|---|---|
| Start time | slow | fast |
| Depends on outside servers at start | yes | no |
| A change | edit the script | build a new image |
| Good for | small settings, joining a cluster | software and patches |

Most teams mix them. The image holds the software, and a few lines of user data set the environment. Build images by a tool such as EC2 Image Builder or Packer, on a schedule, so that new servers always have current patches. An AMI belongs to one Region. Copy it if you need it in another.

> An AMI contains everything on the disk, including keys and command history. Clean up before you share one, and never make an AMI public without a careful check.

### The metadata service

Software on an instance can ask for facts about its own machine at a special address that is only reachable from inside.

```bash
TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" \
  -H "X-aws-ec2-metadata-token-ttl-seconds: 300")
curl -s -H "X-aws-ec2-metadata-token: $TOKEN" \
  http://169.254.169.254/latest/meta-data/placement/availability-zone
```

The same service gives out the temporary credentials of the role. That makes it a target. Suppose that your web app fetches any address that a user enters. An attacker enters the metadata address and receives your credentials. This attack is called **server-side request forgery** (SSRF).

Version 2 of the service, **IMDSv2**, needs a token that is fetched with a PUT request and a special header. Most SSRF holes cannot send such a request. Require it on every instance with `HttpTokens=required`.

### Signing in without open ports

An open SSH port is scanned from the whole world within minutes. You do not need one. **Session Manager**, a part of AWS Systems Manager, gives you a shell through an agent on the instance that connects outward.

```bash
aws ssm start-session --target i-0abc1234def567890

aws ssm start-session --target i-0abc1234def567890 \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters host=db.internal.example.com,portNumber=5432,localPortNumber=5432
```

The second command makes a private database reachable on your laptop, through the instance. Session Manager needs three things: the agent (present on Amazon Linux and other common images), a role with the policy `AmazonSSMManagedInstanceCore`, and a way to reach the service, by a NAT gateway or VPC endpoints. If a server does not appear in the list, one of these three is missing.

Access is then controlled by IAM, no key files lie around, and every session can be logged.

### Patches and many servers

Systems Manager also has **Run Command** for one command on many servers, **Patch Manager** for updates in a time window, and **Parameter Store** for settings. If your servers come from images, prefer to replace them: build a new image, start new servers, and remove the old ones. Then no server slowly becomes different from the others.

### Placement

By default AWS spreads your instances over its hardware. A **placement group** changes this. `cluster` puts them close together for the lowest delay, `spread` puts each on separate hardware, and `partition` divides large systems such as Kafka into groups that do not share racks.

### Exercise

New servers of your group fail their health check for the first eight minutes, and yesterday three of them never became healthy, because a package mirror was down. What do you change?

### Solution

Move the installation into an image. Build an AMI that has the packages and the app, test it in the pipeline, and start servers from it. User data only writes the environment name and starts the service. New servers are then ready in about a minute and need no outside mirror. Until the image exists, set the grace period of the health check to more than eight minutes, so that servers are not replaced while they are still installing.

### Key points

- User data runs once at the first start, and its log is cloud-init-output.log.
- Put software and patches into an image, and only small settings into user data.
- Require IMDSv2, so that a hole in a web app does not give away the role's credentials.
- Use Session Manager in place of open SSH ports.

### Questions

Question: Why is a golden AMI better than installing software in user data?
Answer: Servers start much faster, they do not depend on package servers at the moment of scaling, and every server is identical to the tested image. User data is still useful for small settings that differ by environment.

Question: What is IMDSv2, and which attack does it make harder?
Answer: It is the second version of the instance metadata service, which requires a session token fetched by a PUT request. It makes server-side request forgery harder, where an attacker tricks an app into requesting the metadata address to steal the credentials of the role.

Question: How do you get a shell on an instance in a private subnet without a bastion host?
Answer: With Session Manager. The agent on the instance connects outward to Systems Manager, and IAM decides who may start a session. The instance needs the agent, the right role, and a route through NAT or VPC endpoints, but no open inbound port.

Question: A new instance started, but the software is missing. Where do you look?
Answer: In /var/log/cloud-init-output.log on the instance, which has the output of the user data script. Typical causes are a missing first line with the interpreter, no route to the internet for downloads, or a command that failed halfway. If you cannot sign in, the console output of the instance shows part of it.

## Disks and shared files: EBS, instance store, EFS and FSx
AWS has three families of storage. **Block storage** behaves like a disk: one server formats it and changes any byte. **File storage** is a shared folder on the network. **Object storage** keeps whole files behind an API. This lesson covers the first two, and the next two cover S3.

### EBS volumes

**EBS** (Elastic Block Store) gives an instance disks over the network. A volume lives in **one Availability Zone** and can only be attached to an instance in the same zone. It exists apart from the instance, so it survives a stop.

| Type | Kind | Good for |
|---|---|---|
| gp3 | SSD, general | almost everything, including boot disks |
| io2 | SSD, guaranteed speed | demanding databases |
| st1 | hard disk, high throughput | large files read in order, logs |
| sc1 | hard disk, cold | data that is seldom read |

Two numbers describe speed. **IOPS** is the number of read or write operations per second. **Throughput** is the amount of data per second. A `gp3` volume starts with 3000 IOPS and 125 MiB per second, whatever its size, and you can raise both separately. The older `gp2` ties the speed to the size, so small volumes are slow after their credits are used. Changing `gp2` to `gp3` works while the disk is in use.

The instance also has a limit for its connection to EBS. A fast volume on a small instance does not become fast.

### Growing a volume

```bash
aws ec2 modify-volume --volume-id vol-0abc1234def567890 --size 200
lsblk
sudo growpart /dev/nvme0n1 1
sudo xfs_growfs -d /
```

There are three layers: the volume, the partition and the file system. The first command changes only the volume. `growpart` extends the partition, and `xfs_growfs` (or `resize2fs` for ext4) the file system. If `df` still shows the old size, one of the last two steps is missing. A volume can never become smaller. For that, you copy the data to a new one.

### Snapshots

A **snapshot** saves the state of a volume. The first one copies all used blocks, and later ones only what changed. Still, each snapshot can restore the whole volume, and you may delete any of them without harm to the others. Snapshots are stored for the whole Region, so they are the way to move a volume to another zone. Copy them to another Region or account for protection.

A volume made from a snapshot is usable at once, but its blocks are loaded on first use, so the first reads are slow. For databases you can read the whole volume once, or pay for fast snapshot restore.

A snapshot of a running server is like a power cut: the file system recovers, but data that was only in memory is missing. For a clean copy, let the database flush or stop writing first. **Data Lifecycle Manager** or **AWS Backup** makes snapshots on a schedule and deletes old ones.

### Encryption

Encryption with KMS costs no noticeable speed. Turn on "encryption by default" for each Region of the account. You cannot encrypt an existing volume in place. Make a snapshot, copy it with encryption, and create a new volume from the copy.

### Instance store

Some instance types have disks inside the physical machine. This **instance store** is very fast and is **lost** when the instance stops, terminates or fails. Use it for caches, temporary files and systems that keep several copies anyway.

### EFS and FSx

An EBS volume usually belongs to one instance. When ten web servers need the same folder, use **EFS** (Elastic File System). It is a network file system (NFS) for Linux that grows by itself and can be used from all zones, also by containers and Lambda functions. You create a **mount target** in each zone, and its security group must allow port 2049.

EFS has a higher delay per operation than a disk. Thousands of small files, such as an installed Node project, feel slow on it. **FSx** offers other systems: Windows File Server, Lustre for heavy computing, NetApp ONTAP and OpenZFS.

### Choosing

| Need | Choose |
|---|---|
| Boot disk, database on EC2 | EBS |
| Fast temporary space | instance store |
| One folder for many Linux servers | EFS |
| Windows file shares | FSx for Windows |
| Images, documents, backups, data for analysis | S3 |

### Exercise

A database server in `eu-west-1a` must move to `eu-west-1b`. Its data is on an unencrypted EBS volume, and the new one must be encrypted. List the steps.

### Solution

1. Stop the database, so that the data on the disk is complete.
2. Take a snapshot of the volume.
3. Copy the snapshot in the same Region with encryption turned on and a KMS key.
4. Create a `gp3` volume from the encrypted copy in `eu-west-1b`.
5. Start an instance in `eu-west-1b`, attach the volume, mount it, and start the database.
6. Check the data, switch the applications over, and delete the old volume after some days.

A volume cannot move between zones, but a snapshot belongs to the Region. The copy is the step where encryption can be added.

### Key points

- An EBS volume lives in one zone, and a snapshot belongs to the Region.
- gp3 is the default choice, with speed set apart from size.
- After growing a volume, grow the partition and the file system too.
- Instance store data is gone after a stop or a failure.
- EFS is a shared folder for many Linux servers in all zones.

### Questions

Question: How do you move an EBS volume to another Availability Zone?
Answer: You cannot attach it across zones. Create a snapshot, which is stored for the whole Region, and create a new volume from it in the other zone. For another Region, copy the snapshot there first.

Question: You enlarged an EBS volume, but df shows the old size. What is missing?
Answer: Only the block device has grown. The partition must be extended with growpart, and then the file system with xfs_growfs or resize2fs. All of this works while the system is running.

Question: What is the difference between EBS, EFS and S3?
Answer: EBS is a disk for normally one instance in one zone, with low delay. EFS is a shared network file system for many Linux clients in all zones that grows by itself. S3 stores whole objects behind an API, at almost any scale, but it is not a file system in which you change parts of a file.

Question: Are EBS snapshots incremental, and can you delete an old one safely?
Answer: Each snapshot stores only the blocks that changed since the last one, but it refers to all blocks it needs. When you delete one, only blocks that no other snapshot uses are removed, so the rest can still restore the full volume.

## S3 buckets, objects and access
**S3** (Simple Storage Service) stores files at almost any amount. Backups, images, logs, websites and whole data lakes live in it. It looks simple, and the surprises come from treating it like a disk.

### Buckets, keys and objects

A **bucket** belongs to one Region, and its name is unique among all customers of AWS. In it you store **objects**. An object has a **key** (its name), the data and **metadata**, such as the content type.

There are no folders. The key `2026/05/report.csv` is one long name, and tools only show the parts between slashes as folders. So "renaming a folder" means copying and deleting every object below it.

You cannot change a part of an object. Each write replaces the whole object. S3 is **strongly consistent**: after a successful write or delete, every later read and list shows the new state.

```bash
aws s3 cp report.csv s3://example-reports/2026/05/report.csv
aws s3 ls s3://example-reports/2026/
aws s3 sync ./public s3://example-site --delete --dryrun
aws s3api head-object --bucket example-reports --key 2026/05/report.csv
```

`aws s3` has comfortable commands for files. `aws s3api` has one command per API call. Use `--dryrun` before `sync --delete`, because it removes what is not in the source.

### Who may read an object

New buckets are private. Objects belong to the owner of the bucket, and the old access control lists (ACLs) are turned off. Keep it this way, and control access with policies:

- An **identity policy** on a role, for your own applications.
- A **bucket policy**, for other accounts, for services such as CloudFront, and for rules that everybody must follow.

**Block Public Access** is a safety switch above all that. It ignores or rejects policies that would open a bucket to the world. It is on for new buckets. Turn it on for the whole account too, and serve public files through CloudFront with a private bucket behind it.

A useful rule for every bucket is to refuse connections without TLS:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::example-reports",
        "arn:aws:s3:::example-reports/*"
      ],
      "Condition": { "Bool": { "aws:SecureTransport": "false" } }
    }
  ]
}
```

### Presigned URLs

A customer wants to download one private invoice. Do not make it public, and do not send the file through your server. Create a **presigned URL**: a link that contains a signature and an end time.

```python
import boto3

s3 = boto3.client("s3", region_name="eu-west-1")


def invoice_link(customer_id, invoice_id):
    key = f"invoices/{customer_id}/{invoice_id}.pdf"
    return s3.generate_presigned_url(
        "get_object",
        Params={"Bucket": "example-invoices", "Key": key},
        ExpiresIn=300,
    )
```

The call does not contact S3. It only signs the request with your credentials. So the link has at most the rights of the signer, and it dies when the signer's temporary credentials end, even if `ExpiresIn` is longer. Anybody who has the link can use it, so keep the time short, and check first that this customer owns the invoice.

Uploads work in the same way. With a presigned POST you can also limit the size and the content type. The browser then sends large files directly to S3 and not through your server. This needs a **CORS** setting on the bucket that allows the origin of your site.

### Errors you will see

| Error | Usual reason |
|---|---|
| `403 AccessDenied` | a missing right, a deny, or a KMS key that you may not use |
| `404 NoSuchKey` | wrong key, often a slash at the start or different case |
| `403` for a missing object | you have no `s3:ListBucket`, so S3 does not tell you that it is absent |
| `301` or `PermanentRedirect` | the bucket is in another Region than your client |
| `SignatureDoesNotMatch` | changed headers, or a wrong secret |

The third line surprises many people. Without the right to list, a missing object looks like a forbidden one.

### Exercise

Your app has a page "My documents". A user clicks a document, and the browser downloads it from S3. Describe the request from click to download, and name two mistakes that would leak other people's documents.

### Solution

1. The browser calls your API with the document ID and the user's session.
2. The API loads the record from its database and checks that it belongs to this user.
3. The API creates a presigned URL for the stored key, valid for a few minutes, and returns it.
4. The browser downloads the file directly from S3.

The first mistake is to skip step 2, so that a user can try other IDs. The second is to let the client send the key itself, so that it can ask for `invoices/another-customer/...`. The key must come from your database.

### Key points

- S3 stores whole objects under keys. Folders are only a way of showing keys.
- Reads after writes are strongly consistent.
- Keep Block Public Access on, and serve public files through CloudFront.
- A presigned URL gives access to one object for a short time with the rights of the signer.

### Questions

Question: How do you let a user download one private file from S3?
Answer: Check in your application that the user may have it, then create a presigned URL for this object with a short expiry time. The bucket stays private and the download does not pass through your server. The link carries the rights of the signer and works for anybody who has it, so it must expire soon.

Question: Is S3 consistent after a write?
Answer: Yes. After a successful PUT or DELETE, later GET and LIST requests return the new state. Two writers at the same time are still not coordinated: the last write wins, unless you use conditional writes, which fail if the object exists or has changed.

Question: Why does S3 return 403 and not 404 for an object that does not exist?
Answer: The caller has no s3:ListBucket permission on the bucket. S3 then does not reveal whether the object exists. With the list permission, the same request returns 404.

Question: How would you host public website files in S3 safely?
Answer: Keep the bucket private with Block Public Access on and put CloudFront in front. The bucket policy allows only that CloudFront distribution to read, through origin access control. Visitors get HTTPS and caching, and nobody can go around CloudFront.

## S3 in production: versions, classes, replication and speed
A bucket with a million files a day raises new questions. What if somebody deletes a prefix? Who pays for files from three years ago? What starts when a file arrives?

### Versioning

With **versioning** on, S3 keeps the old content on each overwrite. A delete only adds a **delete marker**, and the older versions stay. To undo a deletion, remove the marker.

```bash
aws s3api put-bucket-versioning --bucket example-reports \
  --versioning-configuration Status=Enabled
aws s3api list-object-versions --bucket example-reports --prefix 2026/05/
```

A delete that names a version ID is final. For protection against that, **Object Lock** makes versions impossible to delete for a set time. In *compliance* mode not even the root user can shorten it. This is a strong defense for backups against attackers who encrypt or delete data.

Once turned on, versioning can be paused but not removed. Old versions cost storage, so always add a rule that deletes them after some time.

### Storage classes

| Class | For | Note |
|---|---|---|
| Standard | data in daily use | at least three zones |
| Intelligent-Tiering | unknown or changing use | moves objects by itself |
| Standard-IA | read about once a month | a fee per read, 30 days minimum |
| One Zone-IA | data that you can create again | only one zone |
| Glacier Instant Retrieval | archive with fast reads | 90 days minimum |
| Glacier Flexible Retrieval | archive | minutes to hours to restore |
| Glacier Deep Archive | legal archives | many hours, 180 days minimum |

All of them are built for a **durability** of 99.999999999 percent (eleven nines). Durability means that data is not lost. **Availability** means that you can reach it now, and it is lower. Small objects do not gain from cold classes, because fees per object and minimum sizes eat the saving.

### Lifecycle rules

```json
{
  "Rules": [
    {
      "ID": "logs",
      "Status": "Enabled",
      "Filter": { "Prefix": "logs/" },
      "Transitions": [
        { "Days": 30, "StorageClass": "STANDARD_IA" },
        { "Days": 90, "StorageClass": "GLACIER" }
      ],
      "Expiration": { "Days": 400 },
      "NoncurrentVersionExpiration": { "NoncurrentDays": 30 },
      "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 }
    }
  ]
}
```

The last line belongs in every bucket. Uploads that were started and never finished are invisible in a normal listing, but you pay for their parts.

### Encryption

S3 encrypts every new object. You choose the key:

- **SSE-S3**: S3 holds the key. No work, and the default.
- **SSE-KMS**: a key in KMS. You control in the key policy who may decrypt, and CloudTrail records its use. Each read also calls KMS, so turn on **bucket keys** to reduce these calls.

You can also encrypt on the client, before the upload.

### Replication and events

**Replication** copies new objects to a bucket in another Region or account. It needs versioning on both sides. It runs in the background, usually within minutes. Objects that existed before need a batch job. Delete markers are copied only if you ask for it, and deletions of single versions never are.

**Event notifications** send a message to SQS, SNS, Lambda or EventBridge when an object is created or deleted. They can arrive twice or in another order, so the receiver must be able to repeat work safely.

> A function that is started by new objects and writes its result to the same bucket starts itself again, without end. Write to another bucket, or at least to another prefix that the trigger does not cover.

### Speed

- S3 scales per **prefix**, the part of the key before the object. Each prefix takes at least 3500 writes and 5500 reads per second. Above that, S3 answers `503 Slow Down` while it adapts. Spread very hot keys over several prefixes.
- Upload files above about 100 MB as a **multipart upload**, with parts sent in parallel. Above 5 GB it is required. If one part fails, only that part is sent again. The CLI does this by itself.
- Read a part of an object with a range request. Columnar formats such as Parquet use this.
- Put CloudFront in front of files that many users read.

```python
def part_plan(size_mb, part_mb=16, max_parts=10_000):
    while size_mb / part_mb > max_parts:
        part_mb *= 2
    count = -(-size_mb // part_mb)
    return part_mb, count


print(part_plan(1_000))
print(part_plan(500_000))
```

Output:
```text
(16, 63)
(64, 7813)
```

An upload has at most 10,000 parts, so large files need larger parts. `-(-a // b)` is a division that rounds up.

### Exercise

A bucket holds customer uploads. Requirements: a deleted file can be restored for 30 days, files older than 60 days are seldom read but must open at once, and one year after the upload they must be gone. Which settings do you choose?

### Solution

Turn on versioning, and add a lifecycle rule with three parts: a transition to Standard-IA (or Glacier Instant Retrieval) after 60 days, an expiration after 365 days, and a deletion of noncurrent versions after 30 days. The expiration adds a delete marker, so the data really disappears about 30 days later. If the law says "gone after exactly one year", expire after 335 days. Both classes open at once, which rules out the other Glacier classes.

### Key points

- Versioning makes deletes reversible, and lifecycle rules keep the old versions from piling up.
- Object Lock protects backups even from administrators.
- Choose the class by how often data is read, and watch minimum times and read fees.
- Always clean up unfinished multipart uploads.
- S3 scales per prefix, and events may arrive more than once.

### Questions

Question: What is the difference between durability and availability in S3?
Answer: Durability is the chance that stored data is not lost, and it is eleven nines for S3. Availability is the share of time in which you can read it, which is lower and differs by class. An object can be safe and still unreachable for some minutes.

Question: How do you protect backups in S3 from an attacker with administrator rights?
Answer: Store them in a separate account with versioning and Object Lock in compliance mode, so that no version can be deleted before its time, not even by root. Limit who can write there, and use a KMS key that the attacked account cannot disable.

Question: A bucket is listed as 100 GB, but the bill shows 900 GB. What could it be?
Answer: Most likely old versions of overwritten or deleted objects, or parts of unfinished multipart uploads. Neither shows in a normal listing. Storage Lens or an inventory shows them, and lifecycle rules for noncurrent versions and incomplete uploads remove them.

Question: Your Lambda function creates thumbnails and suddenly runs without end. Why?
Answer: It writes the thumbnail into the same bucket and prefix that triggers it, so each result starts a new run. Set its reserved concurrency to zero to stop it, then write to another bucket or limit the trigger to a prefix that the output does not use.
