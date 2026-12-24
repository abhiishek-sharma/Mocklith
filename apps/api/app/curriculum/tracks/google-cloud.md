---
title: Google Cloud
group: devops
summary: Pick the right Google Cloud services and control access, scaling and cost from the start.
aliases: GCP, Google Cloud Platform, BigQuery, Cloud Run, Compute Engine, Pub/Sub
---

# Basic

## Projects are the main boundary
In Google Cloud every resource belongs to a project. A project is the unit for billing, quotas, enabled APIs and most access rules. Above it there can be folders and one organization at the top, and access granted higher up flows down to all projects below. Use separate projects for test and production, so a mistake or a used-up quota in one does not reach the other. A project has a name, a number and an id. The id must be unique in all of Google Cloud and cannot be changed later. New APIs are off until you enable them, which explains many first errors.

```bash
gcloud projects create orders-test-example --name="Orders test"
gcloud config set project orders-test-example
gcloud services enable run.googleapis.com
```

Question: Why do most teams put test and production in separate projects?
Answer: A project separates access, quotas and billing, so a mistake, a wide permission or a used-up quota in test does not affect production. It also shows the cost of each environment clearly.

## Choosing where your code runs
Google Cloud has three main places to run an app. Compute Engine gives you virtual machines that you patch and scale. GKE runs Kubernetes for you, and its Autopilot mode also manages the nodes. Cloud Run takes a container, or your source code, and runs it with no servers to manage. It scales with traffic, down to zero when nobody calls it. Start with Cloud Run for a web service that keeps no state. Choose GKE when you run many services that need Kubernetes features. Choose Compute Engine for special operating system needs or old software. On Cloud Run your server must listen on the port given in the `PORT` variable, and files written locally do not last.

```bash
gcloud run deploy orders-api \
  --source . \
  --region europe-west1 \
  --allow-unauthenticated
```

Question: Your container works on your laptop on port 3000, but Cloud Run says it failed to start. What is a likely cause?
Answer: Cloud Run tells the container which port to use through the PORT variable, and the app must listen on that port on all interfaces. An app fixed to port 3000 or bound only to localhost is never seen as ready.

## Buckets, storage classes and access
Cloud Storage keeps objects in buckets. A bucket name is unique across all of Google Cloud, and its location is a region, a pair of regions or a large area. You choose it at creation, so think about distance and legal rules first. Storage classes trade storage cost against reading cost. Standard is for data you use often. Nearline, Coldline and Archive cost less to keep, but reading costs more and each has a minimum storage time. Lifecycle rules can move or delete old objects for you. Turn on uniform bucket-level access, so permissions come only from IAM and not from separate rules on single files.

```bash
gcloud storage buckets create gs://example-orders-archive \
  --location=europe-west1 \
  --uniform-bucket-level-access \
  --public-access-prevention
gcloud storage cp report.csv gs://example-orders-archive/2026/
```

Question: When does moving files to an archive class cost more instead of less?
Answer: When the files are read often or deleted soon. The cold classes charge more for reading data and have a minimum storage time, so they pay off only for data you keep for long and rarely touch.

# Intermediate

## IAM roles and service accounts
Access is given by binding a role to a principal, such as a user, group or service account, on a resource. Avoid the basic roles Owner, Editor and Viewer in production, because they cover almost every service. Predefined roles are narrower. A service account is an identity for software. Attach one to a Cloud Run service or a virtual machine, and the code gets short-lived tokens by itself, so no key file is needed. For software outside Google Cloud, use Workload Identity Federation instead of a downloaded key. Permission to act as a service account gives a person all of that account's rights, so treat it with the same care as the rights themselves.

```bash
gcloud iam service-accounts create orders-api
gcloud storage buckets add-iam-policy-binding gs://example-orders-archive \
  --member="serviceAccount:orders-api@orders-test-example.iam.gserviceaccount.com" \
  --role="roles/storage.objectViewer"
gcloud run services update orders-api \
  --region europe-west1 \
  --service-account=orders-api@orders-test-example.iam.gserviceaccount.com
```

Question: Why is an attached service account safer than a downloaded service account key?
Answer: Code with an attached account gets tokens that expire soon, and there is no file to lose. A key file works from anywhere until someone deletes it, so one copied or committed key can give long-term access.

## A global network with regional subnets
A VPC network in Google Cloud is global, while each subnet belongs to one region. Machines in different regions can therefore talk over private addresses in the same network, with no extra link between regions. Firewall rules belong to the network and are stateful. Without other rules, incoming traffic is denied and outgoing traffic is allowed. A rule can target machines by network tag or by service account. The second is safer, because anyone who can edit a machine may be able to change its tags. The automatic `default` network comes with rules that allow SSH from anywhere, so create your own network for production. Private Google Access lets machines with no public address reach Google APIs.

```bash
gcloud compute networks create shop --subnet-mode=custom
gcloud compute networks subnets create shop-eu \
  --network=shop --region=europe-west1 --range=10.10.0.0/20 \
  --enable-private-ip-google-access
gcloud compute firewall-rules create db-from-api \
  --network=shop --allow=tcp:5432 \
  --source-service-accounts="$API_SA" \
  --target-service-accounts="$DB_SA"
```

Question: Two servers in different regions are in the same VPC network. What do you need so that they can talk privately?
Answer: Only a firewall rule that allows the traffic, because the network is global and already routes between its regional subnets. No peering or VPN is needed inside one network.

## Matching the database to the workload
Start from how you read and write. Cloud SQL runs PostgreSQL, MySQL or SQL Server and fits most apps, but writes go to one primary instance. Spanner is relational too, with strong consistency, and it scales writes across many machines and regions. You need it when one primary is no longer enough. Firestore stores documents and suits mobile and web apps that want live updates. Bigtable handles very large numbers of simple reads and writes by row key, such as sensor data. BigQuery is for analysis over huge tables, not for serving single rows to users. In Spanner and Bigtable, avoid keys that always grow, such as a timestamp at the start, because all new writes then hit one machine.

Question: Why is a timestamp at the start of a row key a problem in Bigtable or Spanner?
Answer: Rows are stored in key order, so all new rows land next to each other on the same machine. That machine is overloaded while others are idle. Start the key with something that spreads the writes, such as a device id.

# Advanced

## Paying for less data in BigQuery
BigQuery stores each column separately, and with on-demand pricing you pay for the bytes a query reads. So `SELECT *` is expensive on a wide table, and adding `LIMIT 10` does not make it cheaper in general, because the columns are still read. Partitioning splits a table, usually by day. A filter on the partition column skips whole parts. Clustering sorts data inside each partition by chosen columns, so a filter on them reads fewer blocks. Wrapping the partition column in some functions can stop the skipping, so compare the column directly with constant values. Set `require_partition_filter`, and use a dry run to see the bytes before you run a large query.

```sql
CREATE TABLE shop.events (
  event_time TIMESTAMP NOT NULL,
  customer_id STRING,
  event_name STRING
)
PARTITION BY DATE(event_time)
CLUSTER BY customer_id
OPTIONS (require_partition_filter = TRUE);

SELECT event_name, COUNT(*) AS total
FROM shop.events
WHERE event_time >= TIMESTAMP '2026-03-01'
  AND event_time < TIMESTAMP '2026-03-02'
  AND customer_id = 'c-1042'
GROUP BY event_name;
```

Question: A colleague adds LIMIT 100 to an on-demand query over a large table to save money, and the cost stays the same. Why, and what would help?
Answer: LIMIT cuts the result after the data was read, and the price depends on the bytes read. Select only the columns you need, filter on the partition column, and cluster by the columns you often filter on.

## Tuning Cloud Run under load
One Cloud Run instance can handle many requests at once, up to its concurrency setting. A high value means fewer instances and fewer cold starts, but heavy CPU work then competes inside one instance. A low value isolates requests and starts more instances. Set the maximum number of instances with your database in mind: instances times connections per instance must stay under its connection limit. With request-based billing, an instance gets almost no CPU between requests, so work started in the background after the response may stall. Finish it first, send it to a queue, or choose instance-based billing. Minimum instances reduce cold starts, and you pay for them while they are idle.

```bash
gcloud run services update orders-api \
  --region europe-west1 \
  --concurrency 40 \
  --min-instances 1 \
  --max-instances 20
```

Question: A Cloud Run service sends an email in a background thread after it returns the response, and some emails arrive very late or never. Why?
Answer: With request-based billing the instance loses its CPU when no request is active, so the thread stalls and may be lost when the instance stops. Send the email before responding, hand it to a queue, or use instance-based billing.

## Delivery guarantees in Pub/Sub
Pub/Sub sits between services that send events and services that handle them. Each subscription gets its own copy of every message, so two services can process the same event separately. A subscriber must acknowledge a message before its deadline, or the message is sent again. By default delivery is at least once and in no fixed order, so handlers must be safe to repeat. Ordering keys keep the order for messages with the same key, but one stuck message then holds back the others with that key. Exactly-once delivery exists for pull subscriptions, yet a sender that publishes twice still creates two messages. Add a dead-letter topic, so a message that always fails does not return forever.

```bash
gcloud pubsub topics create orders
gcloud pubsub topics create orders-failed
gcloud pubsub subscriptions create orders-billing \
  --topic=orders \
  --ack-deadline=60 \
  --enable-message-ordering \
  --dead-letter-topic=orders-failed \
  --max-delivery-attempts=10
```

Question: Billing charges some customers twice for one order event. How can Pub/Sub cause this, and what is the fix?
Answer: If the handler does not acknowledge in time, the same message is delivered again, because the default is at-least-once delivery. Make the handler idempotent, for example by recording each order id and skipping an order that is already billed.
