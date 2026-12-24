---
title: Running Google Cloud in production
level: advanced
---

## Terraform, Cloud Build and safe releases
Somebody built the test environment with clicks. Now production must be the same, and nobody remembers every setting. **Infrastructure as code** solves it: files describe the resources, they are kept in version control and reviewed, and a tool makes reality match them. On Google Cloud, this tool is usually **Terraform** or its open relative OpenTofu. **Infrastructure Manager** is Google's service that runs Terraform for you.

### A small configuration

```hcl
terraform {
  required_version = ">= 1.6"
  backend "gcs" {
    bucket = "shop-tfstate-4821"
    prefix = "prod/api"
  }
  required_providers {
    google = { source = "hashicorp/google", version = ">= 6.0" }
  }
}

variable "project" { type = string }
variable "image" { type = string }

provider "google" {
  project = var.project
  region  = "europe-west1"
}

resource "google_project_service" "run" {
  service            = "run.googleapis.com"
  disable_on_destroy = false
}

resource "google_service_account" "api" {
  account_id = "api"
}

resource "google_cloud_run_v2_service" "api" {
  name     = "api"
  location = "europe-west1"
  template {
    service_account = google_service_account.api.email
    scaling { max_instance_count = 20 }
    containers { image = var.image }
  }
  depends_on = [google_project_service.run]
}
```

- `backend "gcs"` keeps the **state**, a file that connects your code with real resources, in a bucket. The bucket also locks it, so two people cannot change things at the same moment. Turn on versioning there and give few people access, since the state can contain secrets.
- `google_project_service` switches the API on. Without `disable_on_destroy = false`, removing this block would switch the service off for the whole project.
- `google_service_account.api.email` uses a value of another resource, and so Terraform knows the order.

```bash
terraform init
terraform plan -out=change.plan -var-file=prod.tfvars
terraform apply change.plan
```

Always read the **plan**. A line with `must be replaced` means delete and create again. For a database, that is a disaster, so set `deletion_protection` and `prevent_destroy`.

### Three kinds of IAM resources

This is the most dangerous trap of the Google provider:

| Resource | Effect |
|---|---|
| `google_project_iam_member` | adds one member to one role, leaves the rest |
| `google_project_iam_binding` | owns **one role**: removes all other members of it |
| `google_project_iam_policy` | owns **everything**: removes all rights that are not in the file |

Use `_member` unless you know exactly why not. With `_policy` on a project, teams have locked themselves and Google's own service agents out.

### Cloud Build

**Cloud Build** runs steps, each in a container:

```yaml
steps:
  - id: test
    name: python:3.13-slim
    entrypoint: bash
    args: ["-c", "pip install -r requirements.txt && pytest -q"]
  - id: build
    name: gcr.io/cloud-builders/docker
    args: ["build", "-t", "${_IMAGE}:${SHORT_SHA}", "."]
  - id: push
    name: gcr.io/cloud-builders/docker
    args: ["push", "${_IMAGE}:${SHORT_SHA}"]
  - id: deploy
    name: gcr.io/google.com/cloudsdktool/cloud-sdk:slim
    entrypoint: gcloud
    args:
      - run
      - deploy
      - api
      - --image=${_IMAGE}:${SHORT_SHA}
      - --region=europe-west1
      - --no-traffic
      - --tag=next
substitutions:
  _IMAGE: europe-west1-docker.pkg.dev/shop-prod-4821/apps/api
serviceAccount: "projects/shop-prod-4821/serviceAccounts/\
  deployer@shop-prod-4821.iam.gserviceaccount.com"
options:
  logging: CLOUD_LOGGING_ONLY
```

A **trigger** starts it on a push. `SHORT_SHA` is the ID of the commit, so each image can be traced to its code. Give the build an account of its own. A **private pool** lets builds reach private addresses.

Many companies use the pipeline of their code host instead, with Workload Identity Federation in place of a key. Both are fine.

### Cloud Deploy

**Cloud Deploy** moves one release through stages, for example test, staging and production, for GKE and Cloud Run. It has approvals, canary steps and a rollback, and it shows which version runs where. For one service, a few lines in the pipeline are enough. For thirty teams, a common way is worth it.

### A safe release

1. Build once and use the same image for all stages.
2. Run the database change first as a job. It must fit old and new code.
3. Deploy the new revision without traffic, and test it by its tag.
4. Give it 5, then 25, then 100 percent. Compare errors and delay at each step.
5. If something is worse, move the traffic back. Think later.

### Trust in images

Artifact Registry scans images for known weaknesses. **Binary Authorization** lets GKE and Cloud Run accept only images that your build has signed. So nobody can run an image from their laptop in production.

### Drift

If somebody changes a resource by hand, code and reality differ. Run `terraform plan` every night with the option `-detailed-exitcode`. Code 2 means that there are differences, and the pipeline reports them. People have read rights in production, and changes go through review.

### Exercise

A team changes `google_project_iam_member` to `google_project_iam_binding` for `roles/editor`, "because it is shorter", with two people in the list. After the apply, several services of the project stop working. Why?

### Solution

A binding owns the whole role. Terraform removed every member of `roles/editor` that is not in the list. In many older projects, this includes the default service account and the Google APIs service agent, `<number>@cloudservices.gserviceaccount.com`, which instance groups use to create machines. Repair it by giving these accounts back their roles (the Activity audit log shows what was removed). Then use `_member`, and remove Editor in small steps, service by service.

### Key points

- Keep the state in a bucket with versions and few readers.
- Read each plan, and look for `must be replaced`.
- Use the `_member` resources for IAM.
- Release without traffic first, then in growing shares.

### Questions

Question: What is the difference between google_project_iam_member, _binding and _policy?
Answer: The member resource adds one member to a role and leaves the others. The binding resource controls the whole list of one role and removes unknown members. The policy resource controls all roles of the project and removes everything that is not in the code. I use member almost always.

Question: Where do you keep Terraform state for Google Cloud, and why?
Answer: In a Cloud Storage bucket with versioning, in a project with few administrators. The backend locks it during a run, all members of the team share it, and old versions help after a mistake. It can hold secrets in plain text, so I limit who can read it.

Question: A plan says that your Cloud SQL instance must be replaced. What do you do?
Answer: I stop and find out which argument causes it, since some settings can only be set at creation. Replacing means deleting the database. Either I take the change back, or I plan a migration: create a new instance, copy the data and switch. Deletion protection should block an accident in any case.

Question: How do you release a new version on Cloud Run with little risk?
Answer: I deploy the image that passed the tests without traffic and with a tag, call it through its test address, then send a small share of users and compare error rate and delay with the old revision. If it is good, the share grows. If not, I send all traffic back, which takes seconds.

## Logging, Monitoring, traces and service level objectives
Your system runs, but is it healthy? **Google Cloud Observability** gathers the signals: logs, metrics, traces and errors. The tools are easy to turn on. The skill is in asking the right questions and in waking people only when it matters.

### Logs

Everything that a program on Cloud Run or GKE writes to standard output lands in **Cloud Logging**. Write one JSON object per line. Then the fields can be searched:

```python
import json


def log(severity, message, **fields):
    print(json.dumps({"severity": severity, "message": message, **fields}))


log("INFO", "order stored", order_id="o1", ms=42)
log("ERROR", "refused", order_id="o2", code="expired")
```

Output:
```text
{"severity": "INFO", "message": "order stored", "order_id": "o1", "ms": 42}
{"severity": "ERROR", "message": "refused", "order_id": "o2", "code": "expired"}
```

`severity` and `message` are special names that Cloud Logging knows. The other fields appear under `jsonPayload`. If you add `logging.googleapis.com/trace` with the trace ID, the lines are joined to their request.

```text
resource.type="cloud_run_revision"
resource.labels.service_name="api"
severity>=ERROR
jsonPayload.code="expired"
timestamp>="2026-03-01T08:00:00Z"
```

This is a filter in the **Logs Explorer**. Each line must be true.

Where do logs go? A **sink** is a rule that sends entries to a **log bucket**, to BigQuery, to Cloud Storage or to Pub/Sub. Two buckets exist from the start: `_Required` holds the most important audit logs for 400 days, and `_Default` holds the rest for 30 days. With **exclusion filters**, you leave out noise, such as successful health checks, before you pay for it. An excluded entry is gone.

Never log passwords, tokens or full personal data. Logs are read by more people than the database.

### Metrics

Google's services deliver **metrics** by themselves: requests, delay, processor, connections. You can make your own from logs (**log-based metrics**), or with OpenTelemetry. In GKE, **Managed Service for Prometheus** takes over what your apps already offer.

Look at four numbers for each service: **delay**, **traffic**, **errors** and **saturation** (how full it is). They are called the golden signals.

### Traces

**Cloud Trace** shows the path of one request through all services and how long each step took. Cloud Run makes the first part by itself. In your code, OpenTelemetry adds the rest. **Error Reporting** groups equal errors and tells you when a new kind appears.

### SLI, SLO and error budget

When is a service good enough? "Always" is no answer.

- An **SLI**, service level indicator, is a measured share: good requests divided by all requests. "Good" means, for example, "answered without a server error within 500 ms".
- An **SLO**, service level objective, is the goal: 99.9 percent in 28 days.
- The **error budget** is what is left: 0.1 percent may fail.
- An **SLA** is a contract with customers and is usually less strict than the SLO.

```python
def budget(total, slo, bad):
    allowed = total * (1 - slo)
    return round(allowed), round(100 * bad / allowed, 1)


print(budget(10_000_000, 0.999, 2_500))


def burn_rate(bad, total, slo):
    return round((bad / total) / (1 - slo), 1)


print(burn_rate(bad=144, total=10_000, slo=0.999))
print(burn_rate(bad=12, total=10_000, slo=0.999))
```

Output:
```text
(10000, 25.0)
14.4
1.2
```

The first line: 10,000 requests may fail in the period, and a quarter of the budget is used. The **burn rate** says how fast it goes. At 1, the budget lasts exactly for the period. At 14.4, a 28-day budget is gone in about two days, and somebody must get up. At 1.2, a ticket for tomorrow is enough.

The budget also ends an old quarrel. If much of it is left, the team may release quickly and try things. If it is used up, stability comes first.

### Alerts

Good rules for an **alerting policy**:

- Warn on **symptoms**: a fast use of the error budget, not a high processor load.
- Combine a long and a short window, for example one hour and five minutes. Then a short spike does not wake anybody, and the alarm ends quickly when the problem is over.
- Add an **uptime check** from outside, which calls your site from several places.
- Warn about **missing** signals too: "no order for 30 minutes" on a weekday.
- Every alert says what to do first. Put the steps in its documentation field.

Alerts for a team of several projects need a **metrics scope**: one monitoring project that sees the metrics of the others.

### Exercise

An API has the SLO "99.5 percent of requests are good in 28 days", and it gets 2 million requests in this time. In a bad hour, 6,000 requests failed. How much of the budget is gone, and do you stop the releases?

### Solution

The budget is 0.5 percent of 2 million, so 10,000 requests. One hour used 60 percent of it. The budget is not empty, so no automatic stop, but it is a strong sign. Find the cause first. If a release was the reason, improve the canary step, since it should have found it with a few hundred failures. Until the period has recovered, make only small and well-tested changes.

### Key points

- Log one JSON object per line with `severity` and `message`.
- Sinks decide where logs go, and exclusions save money but lose the entries.
- An SLO turns "good enough" into a number, and the rest is the error budget.
- Alert on how fast the budget burns, not on single technical values.

### Questions

Question: Explain SLI, SLO and SLA.
Answer: An SLI is a measurement, such as the share of requests answered correctly within 500 ms. An SLO is the internal goal for it, such as 99.9 percent over 28 days. An SLA is a promise to customers with consequences, and it is normally below the SLO, so that we notice problems before we break the contract.

Question: What is an error budget good for?
Answer: It is the failure that the objective allows. It gives product and operations people a common rule: while budget is left, we release and experiment, and when it is used up, we work on stability. It also keeps us from chasing 100 percent, which users would not notice and which costs very much.

Question: Your Cloud Logging bill is higher than that of the service itself. What do you do?
Answer: I look at the volume by service and log name, and usually find debug output or load balancer and health check entries. I lower the level in the code, add exclusion filters or sampling for entries of low value, and send what must be kept for long to Cloud Storage. Audit logs and errors stay.

Question: Why is an alert on 90 percent processor use often a bad alert?
Answer: It says nothing about users. A batch job may use 90 percent on purpose, and an outage can happen at 10 percent. People learn to ignore such alarms. I alert on error rate and delay against the objective, and use the processor value for finding the cause and for planning capacity.

## Reliability, disaster recovery and cost
Machines fail, zones fail, once in a while a region has a bad day, and most outages come from our own changes. A reliable system is one where somebody asked "what happens if this fails?" for each part, and wrote down the answer. The same person should ask what each answer costs.

### Two numbers first

- **RTO**: how long may the system be down after a disaster?
- **RPO**: how much of the newest data may be lost, measured in time?

The business decides, per system. An internal wiki may be down for a day. A payment may not.

### Failure of a zone

This is the case that every production system should survive without a person:

| Part | How |
|---|---|
| Cloud Run, Pub/Sub, Cloud Storage | regional already |
| Machines | regional managed instance group |
| GKE | regional cluster, pods spread over zones |
| Cloud SQL | `REGIONAL` with a standby |
| Memorystore | a tier with copies in several zones |
| Disks | regional disk, or snapshots |

Plan the capacity too. If three zones carry the load and one fails, the other two need half as much again.

### Failure of a region

| Strategy | Second region has | RTO |
|---|---|---|
| Backups in another place | only data | hours to days |
| Prepared | data copy, services deployed with few instances | minutes to an hour |
| Active in both | everything | seconds to minutes |

The global load balancer makes the web part easy: a second Cloud Run service in another region is one more backend. The **data** is the hard part.

- Cloud SQL: a read replica in another region, which you **promote**. The copy is asynchronous, so the last seconds can be lost.
- Cloud Storage: dual-region buckets, with turbo replication if 15 minutes matter.
- Firestore: a multi-region location, chosen at creation.
- Spanner: a multi-region configuration writes synchronously, so no confirmed data is lost, and writes are slower.
- BigQuery: copies of data sets to another region.

Decide by numbers whether you need it at all. This compares the expected downtime:

```python
HOURS = 8760


def down(availability):
    return round((1 - availability) * HOURS, 1)


app, database = 0.9995, 0.9995
chain = app * database
print(down(app), down(chain))
print(down(1 - (1 - app) ** 2))
```

Output:
```text
4.4 8.8
0.0
```

Two parts in a row double the downtime. Two regions side by side bring it close to zero **on paper**. In reality, both share your code, your configuration and your people, and these cause most outages. So a canary release often brings more than a second region.

### Copies are not backups

A wrong `DELETE` reaches the replica in a second. For mistakes and attacks you need:

- Point-in-time recovery for Cloud SQL, time travel for BigQuery, versions and soft delete for Cloud Storage.
- Backups with a locked time, in another project with other administrators. The **Backup and DR Service** offers a **backup vault** that nobody can empty before the time is over.
- A test. Restore every quarter into an empty project, and measure the hours. A backup that was never restored is only a hope.

### Behave well when others fail

- A time limit on each call, shorter than that of your caller.
- Retries with growing and random pauses, only for errors that pass, and only at one level.
- A **smaller answer** in place of none: the shop without recommendations is still a shop.
- **Shed load**: a quick 503 for a part of the requests is better than a slow death for all.
- Queues between parts that need not answer at once.

### Cost: the order of steps

1. **Look.** Billing export, grouped by project, service and label. Usually three lines make most of the bill.
2. **Switch off.** Idle machines, disks without a machine, old test projects, unused addresses. The Recommender lists them.
3. **Make it fit.** Smaller machines, honest requests in GKE, a sensible maximum in Cloud Run.
4. **Change the design.** Scale to zero for rare use, storage classes, less traffic between regions, partitioned tables.
5. **Commit.** Committed use discounts for the base load that remains, for one or three years.

If you commit before step 3, you pay for the wrong size for years.

Traffic is the most hidden item. Data into Google Cloud is usually free. Traffic between zones, between regions and out to the internet costs something, and a chatty system over three zones feels it. For traffic between services in one zone, or to storage in the same region, there is normally no such charge.

Reliability and cost pull in different directions, and it is your task to make this visible. "A second region costs about 70 percent more and protects against an event that we expect less than once in several years" is a sentence with which the business can decide.

### Practice

Announce a **game day**, and break something on purpose: stop the machines of a zone, take a right away from a service account, promote the replica. You will find out that the runbook is old, that a password was with a person on holiday, and that the alarm goes to a channel that nobody reads. It is good to learn this on a Tuesday morning.

### Exercise

A ticket shop runs on Cloud Run and Cloud SQL in one region. Goals: RTO one hour and RPO one minute for the loss of a region, and no lost data for the loss of a zone. Money is short. Propose a design and name the switch in steps.

### Solution

For the zone: Cloud SQL `REGIONAL`, since it writes to both zones before confirming. For the region: a cross-region replica of a smaller size, the Cloud Run service deployed in the second region with a minimum of zero, images and secrets also available there, and the global load balancer in front.

The switch, started by a person: (1) make sure that the old region really does not write any more. (2) Note the delay of the replica. (3) Promote it. (4) Give the service in the second region the new database address and enlarge the database. (5) Send the traffic there. Set an alarm on a replica delay of more than 30 seconds, since the goal of one minute depends on it. Practice it twice a year.

### Key points

- Every production system should survive a zone without a person.
- For a region, the data decides the strategy and the possible loss.
- Replicas copy mistakes, so backups must be separate, locked and tested.
- Lower the bill in the order: look, switch off, fit, change, commit.

### Questions

Question: How does your design survive the loss of a zone, and what about a region?
Answer: For a zone, I use regional services: Cloud Run, a regional instance group and Cloud SQL with a standby, and I keep enough capacity in the remaining zones. For a region, I need a copy of the data elsewhere, services that can start there and a tested switch. Whether that is worth it follows from RTO, RPO and the cost of downtime.

Question: What is the RPO of a Cloud SQL cross-region replica?
Answer: The delay of the replica at the moment of the disaster, because the copy is asynchronous. It is normally seconds but can grow under heavy writes, so I alert on it. If no confirmed write may be lost, I need a database that writes to several regions synchronously, such as Spanner, and accept slower writes.

Question: A project's bill rose by 40 percent last month. How do you proceed?
Answer: I compare both months in the billing export by service and SKU, then by project and label, and find the line that grew. Then I look for the change behind it: a new feature, logs, traffic between regions, a query without a partition filter. After fixing it, I set a budget with a forecast alert for this project.

Question: Why can a second region make a system less reliable?
Answer: It adds moving parts: copying, a switch, two states of configuration. A wrong failover can lose data or make both sides write. If nobody practices it, the plan fails in the emergency. For many systems, better releases and a zone-redundant design bring more.
