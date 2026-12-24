---
title: Reference designs, troubleshooting and interviews
level: advanced
---

## A web application on Google Cloud, step by step
Now you connect the parts. The task: a shop with an API and a PostgreSQL database, for users in Europe. It must survive the loss of a zone, use no stored passwords for Google Cloud, and be released without an interruption.

### The picture

```text
user
 |  HTTPS
Global Application Load Balancer + Cloud Armor + CDN
 |
Cloud Run "api"  (regional, 2 to 30 instances)
 |  Direct VPC egress
VPC "shop"
 |-- Cloud SQL, private address, standby in another zone
 |-- Memorystore, private address
Secret Manager, Cloud Storage   (Google APIs, IAM)
Cloud Logging, Monitoring, Trace
```

### Step 1: project and network

```bash
gcloud services enable run.googleapis.com sqladmin.googleapis.com \
  compute.googleapis.com servicenetworking.googleapis.com \
  secretmanager.googleapis.com artifactregistry.googleapis.com
gcloud compute networks create shop --subnet-mode=custom
gcloud compute networks subnets create run-eu --network=shop \
  --region=europe-west1 --range=10.10.0.0/24 \
  --enable-private-ip-google-access
gcloud compute addresses create google-services --global \
  --purpose=VPC_PEERING --prefix-length=20 --network=shop
gcloud services vpc-peerings connect --network=shop \
  --service=servicenetworking.googleapis.com --ranges=google-services
```

The subnet is for the instances of Cloud Run. A `/24` has 252 usable addresses. Google recommends to plan about two per instance, because old and new revisions run together for a while, so 30 instances fit easily.

### Step 2: the database

Create it as in the lesson on Cloud SQL: `REGIONAL`, private address only, point-in-time recovery, deletion protection, IAM authentication. Then the identity and its rights:

```bash
gcloud iam service-accounts create api
SA=api@shop-prod-4821.iam.gserviceaccount.com
for ROLE in roles/cloudsql.client roles/cloudsql.instanceUser; do
  gcloud projects add-iam-policy-binding shop-prod-4821 \
    --member="serviceAccount:$SA" --role="$ROLE" --condition=None
done
gcloud sql users create api@shop-prod-4821.iam \
  --instance=shop-db --type=cloud_iam_service_account
gcloud secrets add-iam-policy-binding partner-key \
  --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor
```

`cloudsql.client` allows the connection, and `cloudsql.instanceUser` allows signing in as an IAM user. In the database, the new user has no rights on tables yet, so grant exactly those that the app needs.

### Step 3: the service

```bash
gcloud run deploy api --region=europe-west1 --image="$IMAGE" \
  --service-account="$SA" \
  --network=shop --subnet=run-eu --vpc-egress=private-ranges-only \
  --set-env-vars=DB=shop-prod-4821:europe-west1:shop-db \
  --set-secrets=PARTNER_KEY=partner-key:3 \
  --concurrency=40 --min-instances=2 --max-instances=30 \
  --cpu=1 --memory=512Mi --cpu-boost \
  --ingress=internal-and-cloud-load-balancing \
  --allow-unauthenticated
```

Why these numbers? With a pool of 5 connections, 30 instances need 150, and during a release up to twice as many. So the database must allow at least 300 plus some for administrators.

`--allow-unauthenticated` looks wrong and is right: visitors have no Google identity. The **ingress** setting makes sure that they come through the load balancer. Your app itself checks who the customer is.

### Step 4: the entrance

A global Application Load Balancer with a serverless NEG that points to `api`, a managed certificate for `shop.example.com`, a second forwarding rule that sends HTTP to HTTPS, and a security policy of Cloud Armor. The rules for attack patterns begin in preview.

Static files come from a bucket as a second backend with CDN. Their names contain a version, so they may be cached for a year.

### Step 5: watch and release

- An SLO: 99.9 percent of requests without a server error and under 500 ms in 28 days, with alerts on the burn rate.
- Alerts on the database: storage, connections, replication and backup failures.
- An uptime check through the load balancer.
- The pipeline: test, build, migration as a Cloud Run job, deploy without traffic, 5 percent, 100 percent.
- All of it as Terraform. The commands here are only for understanding.

### What it withstands

| Failure | Effect |
|---|---|
| An instance crashes | Cloud Run starts another |
| A zone fails | Cloud Run goes on, the database fails over in about a minute |
| Memorystore is down | slower, if the code handles a missing cache |
| A bad release | traffic back in seconds |
| A wrong `UPDATE` | restore to a new instance, copy rows back |
| The region fails | **down**, until you restore elsewhere |

### The next steps, when the need appears

Reading grows: CDN for product pages, then the cache, then a read replica. Slow work grows: Cloud Tasks or Pub/Sub with a second service. The business wants a second region: a cross-region replica and a second backend. Do not build these on the first day. The design leaves room for each without a rebuild.

### Exercise

A colleague wants to leave out the load balancer to save its cost and to map the domain directly to Cloud Run. What do you lose, and when would you agree?

### Solution

You lose Cloud Armor and its rate limits, CDN, several backends under one domain, and the easy way to a second region. For an internal tool with a few users or a new product that nobody knows yet, you can agree: Cloud Run gives HTTPS and basic protection against floods by itself, and the load balancer can be added later. For a shop that must not go down, the protection is worth more than it costs.

### Key points

- One entrance, one identity per service, and private addresses for data.
- Ingress and authentication are separate, and a public service still hides behind the load balancer.
- The maximum of instances follows from the connections of the database.
- State openly which failure the design does not cover.

### Questions

Question: Describe a simple production setup for a web API on Google Cloud.
Answer: A global Application Load Balancer with Cloud Armor in front of Cloud Run with its own service account, and Cloud SQL with a standby in another zone and a private address. Cloud Run reaches it with Direct VPC egress and signs in with IAM. Secrets are in Secret Manager, releases go through revisions with a small share first, and an SLO with alerts watches it.

Question: Why is allow-unauthenticated acceptable here?
Answer: Customers have no Google identities, so IAM cannot check them. The app does its own sign-in. The ingress setting allows only traffic that comes through the load balancer, where Cloud Armor filters it. Internal services would instead require authentication and the invoker role.

Question: How do you choose the maximum number of instances?
Answer: From the weakest part behind it. The database allows a number of connections, so I divide it by the pool size and leave room for a release, when old and new revisions run together, and for administrators. Then I check with a load test that the maximum can carry the expected peak.

## An event pipeline into BigQuery, step by step
A company wants to see within a minute what happens in its shop: views, carts, orders. The events come from the website, up to 2,000 per second at the peak. Some are broken, some come twice, some late. You will build the way from the browser to the report.

### The picture

```text
browser -> Cloud Run "collect" -> Pub/Sub "events"
                                     |-> subscription -> Cloud Storage (raw)
                                     |-> subscription -> Dataflow -> BigQuery
                                                            |-> "events-bad"
scheduled queries -> daily tables -> dashboard
```

### Step 1: collect

The collector does as little as possible: check the size and the form, add the time of arrival, publish, answer 204. If it wrote to BigQuery itself, a slow moment there would block the website.

```python
import json
from datetime import datetime

NAMES = {"view", "cart", "order"}


def check(raw, received):
    if len(raw) > 10_000:
        return None, "too large"
    try:
        event = json.loads(raw)
    except ValueError:
        return None, "not json"
    if not isinstance(event, dict) or event.get("name") not in NAMES:
        return None, "unknown name"
    if not event.get("id"):
        return None, "no id"
    event["received"] = received.isoformat()
    return event, None


now = datetime(2026, 3, 1, 8, 0, 0)
for raw in ('{"id": "e1", "name": "view"}', '{"id": "e2"}', "{oops"):
    print(check(raw, now))
```

Output:
```text
({'id': 'e1', 'name': 'view', 'received': '2026-03-01T08:00:00'}, None)
(None, 'unknown name')
(None, 'not json')
```

The **ID** is created in the browser, once per event. It lets you find duplicates later. The browser's own time is kept too, but never trusted, since many clocks are wrong.

How large is the stream? 2,000 per second at 1 KB is 2 MB per second. With an average of 400 per second, a day has about 35 million events and 35 GB.

### Step 2: keep the raw events

A Cloud Storage subscription of the topic writes every message to files in a bucket, with no code. This copy is your insurance. If a bug in step 3 destroys data for a week, you repair the code and read the files again. A lifecycle rule moves them to Coldline after 30 days and deletes them after the time that the privacy rules allow.

### Step 3: transform

**Dataflow** is a managed service for programs written with **Apache Beam**. It adds and removes machines by the amount of work, and it handles streams and files with the same code.

```python
import json

import apache_beam as beam
from apache_beam.options.pipeline_options import PipelineOptions


class Parse(beam.DoFn):
    def process(self, message):
        try:
            event = json.loads(message)
            yield {
                "event_id": event["id"],
                "event_time": event["received"],
                "event_name": event["name"],
                "customer_id": event.get("customer"),
            }
        except (ValueError, KeyError):
            yield beam.pvalue.TaggedOutput("bad", message)


with beam.Pipeline(options=PipelineOptions(streaming=True)) as pipeline:
    parts = (
        pipeline
        | beam.io.ReadFromPubSub(
            subscription="projects/shop-prod-4821/subscriptions/events-flow"
        )
        | beam.ParDo(Parse()).with_outputs("bad", main="good")
    )
    parts.good | "ToBigQuery" >> beam.io.WriteToBigQuery(
        "shop-prod-4821:shop.events",
        create_disposition=beam.io.BigQueryDisposition.CREATE_NEVER,
    )
    parts.bad | "ToBad" >> beam.io.WriteToPubSub(
        "projects/shop-prod-4821/topics/events-bad"
    )
```

`ParDo` applies the class to each message. Good events and bad ones leave through two exits. Bad events are kept in their own topic, so one wrong message never stops the stream.

Do you need Dataflow? If you do not have to change the events, a **BigQuery subscription** writes them directly, and you clean them up with SQL. This is simpler and cheaper. Take Dataflow when you must join with other data, compute over **windows** of time ("orders per five minutes"), or hide personal data before it is stored.

### Step 4: the table

Partition by day of `event_time`, cluster by `event_name` and `customer_id`, and require a filter on the partition. Duplicates are removed at reading, with a view:

```sql
CREATE VIEW shop.events_clean AS
SELECT *
FROM shop.events
WHERE event_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY event_id ORDER BY event_time
) = 1;
```

`QUALIFY` filters by the result of a window function. Here it keeps the first row for each ID.

### Step 5: ready tables

The dashboard must not read raw events. A **scheduled query** writes a small table with one row per day and event name each night, and another every ten minutes for today. Late events arrive for yesterday, so the job calculates the last three days again and **replaces** their partitions. So it can be repeated at any time with the same result.

For many such steps that depend on each other, use **Dataform**, which keeps the queries in version control, knows their order and tests them.

### Step 6: watch it

- The **age of the oldest unacknowledged message** per subscription: how far are we behind?
- The number of messages in `events-bad`, as a share of all.
- The freshness of the table: the newest `event_time` compared with now.
- A comparison each night: orders in the shop's database against `order` events. A gap of more than one percent is an alarm. Nothing builds trust in numbers like this check.

### Exercise

On Friday a new version of the website sends `price` as text ("12.50") in place of a number. The write to BigQuery refuses these rows. What do your parts do, and how do you repair the data on Monday?

### Solution

The raw copy has all events. In the pipeline, rows that BigQuery refuses must also go to `events-bad`, so check the failed rows of the write step, which Beam returns, and not only the parsing. The alarm on the share of bad events should ring on Friday already. On Monday: change the pipeline so that it accepts both forms, then read the raw files from Friday on, or the messages of `events-bad`, and send them through the same code. Because of the view, events that are now there twice do no harm. The lasting fix is a **schema** on the Pub/Sub topic, which refuses wrong messages at the source, and a test in the website's pipeline.

### Key points

- The collector only checks and publishes, and each part can fail alone.
- Keep the raw events, so that every later step can be repeated.
- Bad events get their own path and an alarm.
- Watch age, freshness and completeness, not only errors.

### Questions

Question: Why do you put Pub/Sub between the web collector and BigQuery?
Answer: It separates them. The website goes on when the later part is slow or down, because messages wait for days. Several consumers can read the same events, for example raw storage and the pipeline. And peaks are smoothed, since each consumer works at its own speed.

Question: When do you choose Dataflow over a direct BigQuery subscription?
Answer: When events must be changed, joined, grouped by windows of time or cleaned of personal data before they are stored. If they can be stored as they are, the subscription needs no code and no workers, and SQL does the rest.

Question: How do you handle events that arrive two days late?
Answer: They are stored with their event time, so they land in the right partition. The daily tables are calculated again for the last few days, and each run replaces whole partitions, so repeats are safe. For live numbers, I accept that the current values are preliminary.

Question: How do you prove that the numbers in the dashboard are complete?
Answer: By comparing them with an independent source, for example the count and sum of orders in the shop's database each night. I also watch the age of the backlog, the freshness of the table and the share of rejected events. A pipeline without errors can still lose data.

## Troubleshooting on Google Cloud with a method
Production is broken, and three people make guesses. A method is faster than guesses, and it is what an interviewer wants to see when they say "users get errors, what do you do?".

### The method

1. **Describe it exactly.** Which users, which address, which error, since when, how many?
2. **Ask what changed.** Deployments, Terraform runs, the admin audit log, a feature switch, an expired thing.
3. **Turn back first** if a change is likely. Look for the reason with calm afterwards.
4. **Is it Google?** Look at **Personalized Service Health**.
5. **Halve the way.** Load balancer, service, network, database: test in the middle and go to the bad side.
6. **Change one thing at a time.** Write down what and when.

```bash
gcloud logging read \
  'logName:"cloudaudit.googleapis.com%2Factivity"
   AND protoPayload.methodName:("Set" OR "Update" OR "Delete")' \
  --project=shop-prod-4821 --freshness=3h --limit=30 \
  --format="table(timestamp,
    protoPayload.authenticationInfo.principalEmail,
    protoPayload.methodName)"
```

This shows who changed what in the last three hours. It is the most useful command of the whole lesson.

### Read the error

| Message | Meaning |
|---|---|
| `SERVICE_DISABLED` | the API is not enabled in this project, or the wrong project is used |
| `PERMISSION_DENIED` with a permission name | an IAM role is missing for this principal |
| `iam.serviceaccounts.actAs denied` | you may not deploy with this service account |
| `violates constraint constraints/...` | an organization policy forbids it |
| `Request is prohibited by organization's policy` | VPC Service Controls |
| `RESOURCE_EXHAUSTED`, 429 | a quota or rate limit |
| `ZONE_RESOURCE_POOL_EXHAUSTED` | no machines of this kind in the zone |
| `FAILED_PRECONDITION` | something must happen first, for example an index |
| `UNAVAILABLE`, 503 | often passes, repeat with a pause |

### Four frequent cases

**A deployment to Cloud Run fails or the new revision does not start.** Read the logs of **this revision**. Port, crash at the start, missing right on a secret, wrong processor type of the image.

**A program cannot reach a private database.** Go through the layers, from where the program runs:

```bash
gcloud run jobs create nettest --region=europe-west1 \
  --image=python:3.13-slim --network=shop --subnet=run-eu \
  --command=python --args="^@^-c@import socket;\
socket.create_connection(('10.90.0.3',5432),3);print('open')"
gcloud run jobs execute nettest --region=europe-west1 --wait
```

A small job in the same subnet shows whether the network is the problem. (The `^@^` tells `gcloud` to split the list of arguments at `@` and not at commas.) "Timed out" means route, egress firewall or a peering behind a peering. "Open" means that the network is fine, and you look at users, rights and TLS.

**Users see 502 or 504 from the load balancer.** Look at `statusDetails` in its log, with the table of the load balancing lesson. Compare the delay of the load balancer with that of the backend: if only the first is high, the time is lost before your code.

**Everything is slow since noon.** Look at a slow trace. If the largest part is a database call, open Query Insights. If requests wait before the code starts, the instances are too few: the maximum is reached, or the concurrency is too high for the processor.

### Patterns in time

- **At random, more under load**: NAT ports, connection pool, quota, keepalive times that do not fit.
- **Every hour**: a token that the program does not renew.
- **Every night**: backup, scheduled job, maintenance window.
- **After months**: a certificate, a key, a disk that is full.
- **One of ten requests**: one bad instance or a canary revision that somebody forgot.

### Two traps that cost hours

**The wrong project.** You look at logs or change settings in a project that is not the one with the fault. Run `gcloud config list` first.

**The wrong identity.** On your laptop, the program runs as you, an Owner. In the cloud, it runs as a service account with small rights. "It works on my machine" is then no riddle. Test with impersonation: `--impersonate-service-account`.

### Afterwards

Write what happened, how it was noticed, why it was possible, and what changes, without blame. The aim is a system in which the same mistake does no harm. Two questions bring the most: how could we have seen it earlier, and how could we have ended it sooner?

### Exercise

Since this morning, a nightly BigQuery job fails with `Access Denied: ... User does not have permission to query table`. The job's code did not change. The service account is the same. How do you find the cause in five minutes?

### Solution

A right was lost, so look for the change and not for the bug. Search the admin audit log for `SetIamPolicy` on the project, and for changes of the data set (`google.cloud.bigquery.v2.DatasetService.UpdateDataset` or `PatchDataset`) since the last good run. The entry shows the account that did it, very often a Terraform account whose code uses `_binding` for this role. Then the table may also have been created again by another job, which removes rights that were set on the old table. Give the right on the **data set** and not on the table, put it in the code, and run the job again.

### Key points

- Ask first what changed, and use the audit log to see it.
- The error text tells which system refused: IAM, organization policy, perimeter or quota.
- Test the network from the place where the program runs.
- Check the project and the identity before you search deeper.

### Questions

Question: Users report errors since fifteen minutes. What are your first three steps?
Answer: I look at error rate and delay to see how large it is, and tell the people concerned. I check what changed in the last hour, with deployments and the admin audit log. If a release fits in time, I move traffic back to the previous revision at once, and only then I look for the cause in logs and traces.

Question: A program works on your laptop but gets PERMISSION_DENIED on Cloud Run. Why?
Answer: Locally it uses my own identity through application default credentials, with many rights. On Cloud Run, it uses the attached service account. I read the permission in the error and give that account a small role on the resource. I can test it before with service account impersonation.

Question: How do you tell an IAM problem from an organization policy or VPC Service Controls?
Answer: By the text. IAM names a missing permission for a principal. An organization policy names a constraint, such as constraints/gcp.resourceLocations. VPC Service Controls says that the request is prohibited by organization's policy and gives an identifier for the troubleshooter. Each has another owner who can solve it.

Question: A service fails exactly one hour after each start. What do you suspect?
Answer: An access token that the program fetched once at the start and never renews, since such tokens live for about an hour. The client libraries renew them, so I look for code that keeps a token itself, for example as a database password in a connection pool, and make it fetch a new one for each new connection.

## Google Cloud and AWS side by side, with data and AI services in short
Many people come to Google Cloud from AWS, and interviewers like to ask for the counterpart of a service. The names are quickly learned. The differences in the idea behind them are what you should be able to explain.

### Names

| Task | Google Cloud | AWS |
|---|---|---|
| Container for access and bills | project | account |
| Tree with rules | organization, folders, organization policies | Organizations, SCPs |
| Identity of a program | service account | IAM role |
| Virtual machine | Compute Engine | EC2 |
| Group of machines | managed instance group | Auto Scaling group |
| Containers without servers | Cloud Run | ECS on Fargate, App Runner |
| Functions | Cloud Run functions | Lambda |
| Kubernetes | GKE | EKS |
| Images | Artifact Registry | ECR |
| Objects | Cloud Storage | S3 |
| Disks, shared files | Persistent Disk and Hyperdisk, Filestore | EBS, EFS |
| Relational | Cloud SQL, AlloyDB | RDS, Aurora |
| Relational, worldwide | Spanner | Aurora DSQL |
| Documents, key and value | Firestore, Bigtable | DynamoDB |
| Cache | Memorystore | ElastiCache |
| Warehouse | BigQuery | Redshift, Athena |
| Messages | Pub/Sub, Cloud Tasks | SNS with SQS, SQS |
| Events, steps | Eventarc, Workflows | EventBridge, Step Functions |
| Network | VPC (global) | VPC (regional) |
| Balancer, content delivery, filter | Cloud Load Balancing, Cloud CDN, Cloud Armor | ELB, CloudFront, WAF |
| Private access | Private Service Connect | PrivateLink |
| Monitoring, audit | Cloud Monitoring and Logging, Cloud Audit Logs | CloudWatch, CloudTrail |
| Secrets, keys | Secret Manager, Cloud KMS | Secrets Manager, KMS |
| Own templates | Infrastructure Manager (Terraform) | CloudFormation |

### Differences behind the names

- **Network.** One VPC covers the world, with regional subnets. In AWS, you connect one VPC per Region.
- **Firewall.** Rules belong to the network and are bound to machines by tags or accounts, with priorities and deny rules. AWS has security groups without deny rules.
- **Projects** are light. One per app and environment is normal, and Shared VPC gives them a common network.
- **IAM.** You attach a role to a principal **on a resource**, and rights flow down. In AWS, you attach policies to identities and to some resources. Google service accounts are identities **and** resources.
- **Load balancer.** One global address leads to several regions. In AWS, Global Accelerator or DNS does this in front of regional balancers.
- **Cloud Run** handles many requests per instance, while Lambda in its standard form handles one.
- **Storage.** The Archive class answers at once. The deep archive of S3 needs hours.
- **BigQuery** has no cluster that you size, while a classic Redshift cluster does.

### Data services in short

| Need | Service |
|---|---|
| Copy changes from databases | Datastream |
| Streams and files with one program | Dataflow (Apache Beam) |
| Existing Spark and Hadoop programs | Dataproc |
| Large processes with many steps | Cloud Composer (Apache Airflow) |
| Transform with SQL in BigQuery | Dataform |
| Files in open formats, with rights per table | BigLake |
| Find, describe and check data | Dataplex |
| Reports | Looker |

If your team knows SQL, load the data first and transform it in BigQuery. If it has years of Spark programs, start with Dataproc.

### AI services in short

- **Vertex AI** is the platform for models. You call ready models, such as the Gemini family, train your own, and put them behind an endpoint. Your program signs in with its service account. Limits are per project and region, and 429 means: repeat with pauses, or reserve throughput.
- **BigQuery ML** trains and uses models with SQL, for example a forecast for each product, without moving the data:

```sql
CREATE MODEL shop.sales_forecast
OPTIONS (
  model_type = 'ARIMA_PLUS',
  time_series_timestamp_col = 'day',
  time_series_data_col = 'sold',
  time_series_id_col = 'product'
) AS
SELECT day, product, sold
FROM shop.daily_sales
WHERE day < DATE '2026-03-01';

SELECT product, forecast_timestamp, forecast_value
FROM ML.FORECAST(MODEL shop.sales_forecast, STRUCT(14 AS horizon));
```

- Ready services understand documents, pictures, speech and translation.
- For answers from your own documents, you first turn each passage into a list of numbers that stands for its meaning, an **embedding**. A **vector search** finds the passages closest to a question, and the model gets them together with the question. AlloyDB, Cloud SQL, Spanner, Firestore and BigQuery can store and search embeddings, so you may not need a new database. Filter by the rights of the user before the passages go to the model.

Before production, clear up four things: in which region the data is processed, who may call the model, what a day of full use costs, and how you measure whether the answers are right.

### Exercise

A company runs this on AWS: an ALB, a service on Fargate, Aurora PostgreSQL, an SQS queue with a Lambda worker that calls a partner with a limit of 10 calls per second, and nightly Spark jobs on EMR. Translate it to Google Cloud. Where do you **not** take the direct counterpart?

### Solution

- ALB and Fargate become the global Application Load Balancer and Cloud Run.
- Aurora becomes Cloud SQL, or AlloyDB if the load is really large. Measure first.
- The queue: the counterpart in name would be Pub/Sub, but the partner needs a rate limit. **Cloud Tasks** has this built in, with 10 per second as a setting of the queue, and calls a Cloud Run service. So the worker code gets simpler.
- The Spark jobs move to Dataproc without many changes. In a second step, look at whether SQL in BigQuery can replace them.

### Key points

- Names can be looked up, but be able to explain network, IAM, projects and concurrency.
- Do not translate piece by piece: choose the service that fits the need.
- BigQuery is the center of most data designs on Google Cloud.
- Search over your own documents needs a check of rights before the model sees them.

### Questions

Question: What are the biggest differences between Google Cloud and AWS for an architect?
Answer: The network is global, so regions are connected without peering, and one load balancer address serves several regions. Projects are light boundaries, and many of them share one network. Roles are bound to principals on resources and are inherited. Cloud Run handles many requests per instance, and BigQuery needs no cluster to size.

Question: Which Google Cloud service matches SQS?
Answer: It depends on the use. For publishing to several consumers or a high volume, Pub/Sub with one subscription per consumer matches SNS with SQS. For calls to one target with a rate limit, delay and a task name against duplicates, Cloud Tasks fits better.

Question: When do you choose Dataflow, Dataproc or plain BigQuery for transformations?
Answer: BigQuery with SQL if the data is there and the logic can be expressed in SQL. Dataflow for streams with windows of time or special code, with no cluster to manage. Dataproc for existing Spark or Hadoop programs. The skills of the team count as much as the technology.

Question: How would you build a search over internal documents with a model?
Answer: I split documents into passages, create embeddings and store them with the access rights in a database with vector search. For a question, I find the closest passages that this user may read, and give them to the model with the instruction to answer from them and name the source. I measure the quality with a fixed set of real questions.

## Google Cloud interview scenarios with full answers
Interviews mix **facts**, **faults** and **designs**. The facts are in the tables of this course. For faults, show your method. For designs, the interviewer wants to hear your reasons and not a list of products.

### Five steps for a design

1. **Ask**: users, requests per second, size of data, allowed downtime and loss, laws, team, budget.
2. **Estimate** aloud, with round numbers.
3. **Draw the simple design**, and follow one request.
4. **Find its weakest point yourself**, and improve it.
5. **Close** with access, monitoring, release, cost, and what you left out on purpose.

```python
devices = 50_000
seconds_between = 10
bytes_each = 400

per_second = devices / seconds_between
per_day_gb = per_second * bytes_each * 86_400 / 1e9
per_year_tb = per_day_gb * 365 / 1000
print(int(per_second), "messages per second")
print(round(per_day_gb), "GB per day,", round(per_year_tb), "TB per year")
```

Output:
```text
5000 messages per second
173 GB per day, 63 TB per year
```

A few lines of arithmetic decide a lot. 5,000 writes per second are too many for a small database, and 63 TB per year need partitions and a rule for old data.

### Pairs that come up again and again

| Pair | Short answer |
|---|---|
| Project, folder | home of resources, group of projects |
| Basic role, predefined role | nearly everything, one service |
| Service account user, token creator | attach it, impersonate it |
| IAM, organization policy | who may act, what may be built |
| Private Google Access, Private Service Connect | a switch for Google APIs, one address per service |
| Peering, Shared VPC | two networks, one network for many projects |
| Cloud Run, GKE | container without a cluster, full Kubernetes |
| Autopilot, Standard | Google manages nodes, you do |
| Pub/Sub, Cloud Tasks | many receivers, one target with a rate |
| Cloud SQL, Spanner | one writing machine, many |
| Partitioning, clustering | skip days, skip blocks |
| Standby, read replica | for failover, for reading |
| SLO, SLA | own goal, contract |

### What weak answers have in common

They take GKE and Spanner for everything. They forget who may access what. They say nothing about how a change reaches production. And they never say what would make them decide differently. A sentence such as "I would start with Cloud SQL, and change to Spanner when one machine can no longer take the writes, which at our 20 per second is far away" is worth more than ten product names.

If you do not know a limit, say so, and say where you would look or how you would test it.

### Prepare yourself

Explain aloud and without notes: how IAM adds up over the tree, the way of a request through the global load balancer, why delivery is at least once, and how BigQuery charges. Build the web application of this chapter in a project of your own, break three things in it, and delete the project afterwards. Then you have stories, also without job experience.

### Exercise

Scenario 1. 50,000 vehicles send their position every ten seconds. A map shows the live position to customers, and analysts ask questions over two years. Design it.

### Solution

From the estimate: 5,000 messages per second, 63 TB per year. Devices send through an entrance on Cloud Run or a device gateway to Pub/Sub, with one certificate or key per vehicle.

Two consumers. For the live map, only the **latest** position counts: a worker writes it to Memorystore or Bigtable, key `vehicle ID`, and overwrites the old one. The map asks every few seconds or listens. For analysis, the messages go to BigQuery, partitioned by day and clustered by vehicle, with an expiry of two years. Before that, thin them out: a vehicle that stands still does not need 8,640 rows per day.

The weak point is personal data, since positions show how people live. So: limited access, a short time for exact positions, and only sums for the analysts. If the map must work during an outage of BigQuery, it does, because the ways are separate.

### Exercise

Scenario 2. "Our Cloud Run API is fast in tests, but with real traffic every tenth request takes four seconds." How do you find the reason?

### Solution

I look at how the delay is distributed, not at the average, and take traces of slow requests. Three candidates. If the slow requests are the first ones of new instances, these are **cold starts**, and the metric for the start time shows about four seconds. Remedies: minimum instances, a smaller start. If many requests wait inside one instance, the **concurrency** is too high for a program with one worker: processor at the limit and equal delay for all in this instance. Remedy: lower it or add workers. If the traces show waiting for a **database connection**, the pool is too small, or somebody keeps connections too long.

One in ten also fits a canary revision with ten percent of the traffic. So I group the delay by revision first, since this takes only a minute.

### Exercise

Scenario 3. A company with 300 projects has no organization structure. Every developer is Editor somewhere, and there are 900 service account keys. You are the new cloud lead. What do you do in the first three months?

### Solution

- **First weeks, see**: list projects, owners, costs, public resources and keys with Cloud Asset Inventory, and switch on Security Command Center. Central audit logs to a locked place.
- **Then stop the growth of the problem**: organization policies for **new** things, such as no new keys, no public buckets, allowed regions. This breaks little.
- **Then repair by risk**: disable keys that nobody used for 90 days, first disable and then delete. Replace the rest by attached accounts and federation, beginning with the most powerful. Close public buckets and open ports with their owners.
- **Rights**: move people into groups, use the IAM recommender to replace Editor, one team after another.
- **Structure**: folders by environment and unit, a template for new projects with network, budget and logging.

I would measure it with three numbers that go to the management each week: keys, people with basic roles in production, public resources. And I would help teams instead of only forbidding, or they find ways around it.

### Exercise

Scenario 4. The monthly BigQuery bill went from an acceptable amount to five times as much. Nobody admits to anything. How do you proceed?

### Solution

The jobs are recorded, so nobody has to admit anything:

```sql
SELECT
  user_email,
  COUNT(*) AS jobs,
  ROUND(SUM(total_bytes_billed) / POW(1024, 4), 2) AS tebibytes
FROM `region-eu`.INFORMATION_SCHEMA.JOBS_BY_PROJECT
WHERE creation_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
  AND job_type = 'QUERY'
GROUP BY user_email
ORDER BY tebibytes DESC
LIMIT 10;
```

Usually a dashboard account or a scheduled query stands on top. I look at its text: `SELECT *`, no partition filter, refresh each minute. Then I repair the largest, set `require_partition_filter` on the big tables, a daily limit per user, and `maximum_bytes_billed` for machine accounts. If the use is justified and steady, I calculate whether capacity with slots is cheaper than payment per byte. I would talk to the author in a friendly way, since the tool made an expensive mistake too easy.

### Key points

- Begin with questions and numbers, and choose the simplest design that meets them.
- Tie each service to a requirement, and name the turning point for another choice.
- Look for facts in logs, traces and job lists before you guess.
- Practice by building, breaking and deleting a small system.

### Questions

Question: A startup asks you for the first architecture of its web product. What do you propose?
Answer: Cloud Run, Cloud SQL with a standby, Cloud Storage and Secret Manager, in two projects for test and production, all in Terraform. Pub/Sub or Cloud Tasks comes when there is slow work. This is run by two people, scales far enough for years, and nothing in it blocks a later move. I would leave out GKE and a second region.

Question: How do you explain to a team why they should not use service account keys?
Answer: A key is a password in a file: valid everywhere, without an end, and without knowing who uses it. I show them the easier way: attached accounts in the cloud, impersonation on the laptop and federation in the pipeline. Less work for them is the best argument.

Question: What would make you choose GKE over Cloud Run?
Answer: Needs that Cloud Run does not cover: operators and custom resources, stateful systems in the cluster, special control over scheduling or networking, or a platform for many teams with common rules. There must also be people who care for the cluster. A wish for "more control" without a concrete need is no reason.

Question: How do you judge whether a system on Google Cloud is ready for production?
Answer: I check that it survives a zone, that a restore was tested, that each service has its own small identity and data has no public address. I look for an objective with alerts that reach a person, a release that can be turned back in minutes, a budget with an owner, and a runbook that somebody other than the author has tried.
