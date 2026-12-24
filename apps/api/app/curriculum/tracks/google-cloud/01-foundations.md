---
title: Projects, places and tools
level: basic
---

## Organizations, folders, projects, regions and zones
Google Cloud rents you computers, storage and finished services by the second. You ask for a database with a command, and minutes later it is there. Before you create the first one, you should know how things are ordered, because the order decides who may touch them, who pays, and what a mistake can break.

### The tree

```text
organization   example.com
|-- folder     shop
|   |-- project   shop-prod-4821
|   |-- project   shop-test-4821
|-- folder     platform
    |-- project   network-host-4821
    |-- project   logs-4821
```

| Level | What it is for |
|---|---|
| Organization | the company, tied to its domain through Cloud Identity or Google Workspace |
| Folder | a group of projects with common rules |
| Project | the home of resources |
| Resource | a machine, a bucket, a database |

A private person has only projects and no organization. A company should always have one. Without it, a project belongs to the person who made it, and it can be lost when this person leaves.

### The project is the main boundary

Every resource belongs to exactly one **project**. The project decides about four things:

- **Access**: permissions on a project count for everything in it.
- **Billing**: its costs go to one **billing account**.
- **Quotas**: limits are counted per project.
- **APIs**: each service must be switched on per project.

A project has three names, and people mix them up. The **name** is for humans and can change. The **project ID**, such as `shop-prod-4821`, must be unique in all of Google Cloud and can never change. The **project number** is given by Google and appears in the names of system accounts.

```bash
gcloud projects create shop-test-4821 --name="Shop test" \
  --folder=123456789012
gcloud billing projects link shop-test-4821 \
  --billing-account=000000-AAAAAA-111111
gcloud config set project shop-test-4821
gcloud services enable run.googleapis.com sqladmin.googleapis.com
```

The first command makes the project in a folder. The second says who pays. The third makes it the default for later commands, and the fourth switches two services on. Forget the last one, and you see the most common first error: `API has not been used in project ... before or it is disabled`.

### One project per app and environment

Use separate projects for test and production, and separate ones for each app. Then a broad permission in test is harmless in production, a load test does not eat up production's quota, and the bill shows each app by itself. Projects cost nothing, so companies have hundreds.

If you delete a project, everything in it stops at once, and it is destroyed after about 30 days. Until then, it can be brought back, but not every resource survives. To prevent accidents, put a **lien** on important projects. It blocks the deletion.

### Rules and rights flow down

What you allow on a folder is allowed in all projects below. You cannot take it back lower down with a smaller role. So give little at the top and more at the bottom. The next chapter goes into the details.

### Regions and zones

A **region** is a place such as `europe-west1` or `asia-south1`. It has three or more **zones**, such as `europe-west1-b`. A zone is an area that can fail by itself. The delay between zones of a region is about a millisecond or less.

Resources have different sizes of home:

| Kind | Lives in | Examples |
|---|---|---|
| Zonal | one zone | a virtual machine, a simple disk |
| Regional | several zones of a region | Cloud Run, a subnet, a regional disk |
| Multi-regional | several regions | some buckets, BigQuery data sets, Spanner |
| Global | everywhere | networks, images, global load balancers |

Ask for each part of your system: what happens if this zone fails? A single machine is gone. A regional service goes on.

> The network is global in Google Cloud, which is unusual. One private network can have parts in Europe and Asia without any extra link.

Choose a region by law first, then by the distance to your users, then by the services and machine types that it offers, and also by its price and its share of clean energy. Keep an app and its database in one region.

### Who does what

Google looks after buildings, machines, the network and the software of the managed services. You look after your data, your permissions and your settings. The more managed a service is, the less is left for you: on a virtual machine you patch the system yourself, on Cloud Run you only care for your container. Most data leaks come from the customer's part.

### Exercise

A company has two apps, `shop` and `crm`. Each needs test and production. A platform team owns the network and the logs. Draw the folders and projects, and say where you would give a developer of the shop rights.

### Solution

```text
example.com
|-- apps
|   |-- shop:  shop-test, shop-prod
|   |-- crm:   crm-test, crm-prod
|-- platform:  network-host, logs
```

The group `shop-developers` gets wide rights in `shop-test` and read rights in `shop-prod`. It gets nothing on the folder `apps`, because that would open the CRM too. Production changes are made by a pipeline with its own account.

### Key points

- The project is the boundary for access, billing, quotas and APIs.
- The project ID is unique in the world and never changes.
- Rights flow down the tree and cannot be reduced below.
- Know for each resource whether it is zonal, regional, multi-regional or global.

### Questions

Question: Why do most teams put test and production in separate projects?
Answer: A project separates access, quotas, enabled services and billing. A wide permission, a wrong script or a used-up quota in test then cannot touch production, and the cost of each environment is visible.

Question: What is the difference between a project name, a project ID and a project number?
Answer: The name is a label for people and can change. The ID is chosen at creation, is unique in all of Google Cloud and cannot change. The number is assigned by Google and is used inside, for example in the names of service agents.

Question: What is an organization good for?
Answer: It is the root that belongs to the company and not to a person. Projects stay when employees leave, permissions and organization policies can be set for all projects, and audit logs can be collected in one place.

Question: Is a Compute Engine machine still available if its zone fails?
Answer: No, a machine and its standard disk are zonal. For availability, I run copies in several zones with a regional managed instance group behind a load balancer, or I use a regional service such as Cloud Run. Data needs a regional disk or a database with a standby in another zone.

## gcloud, APIs, quotas, billing and labels
There are several ways to work with Google Cloud: the web console, the command line, client libraries and tools such as Terraform. All of them call the same **APIs**. So everything that you click can also be written down as a command, and the same permissions apply.

### The command line

`gcloud` manages most services. `bq` is for BigQuery, and `gcloud storage` works with files. (`gsutil` is the older tool for files.) **Cloud Shell** in the browser is a small Linux machine with all of them installed and signed in.

```bash
gcloud auth login
gcloud config set project shop-test-4821
gcloud config set compute/region europe-west1
gcloud compute instances list \
  --filter="status=RUNNING AND labels.app=shop" \
  --format="table(name, zone.basename(), machineType.basename())"
```

`--filter` chooses rows, `--format` shapes the output. For scripts, `--format="value(name)"` prints plain text. Add `--quiet` to skip questions, but not when you delete something by hand.

If you work in several projects, use **configurations**. Each is a set of account, project and region:

```bash
gcloud config configurations create prod
gcloud config set project shop-prod-4821
gcloud config configurations activate default
gcloud config list
```

Better still, pass `--project` in each command of a script. A script that depends on the current default will one day run in the wrong project.

### Two different sign-ins

This confuses almost everybody:

- `gcloud auth login` signs in the **tool**. Your `gcloud` commands use it.
- `gcloud auth application-default login` creates **Application Default Credentials** (ADC). Your **programs** use them, through the client libraries.

So `gcloud storage ls` can work while your Python program says that it has no credentials. Libraries look for ADC in this order: a file named in the variable `GOOGLE_APPLICATION_CREDENTIALS`, then the file that the second command wrote, then the account that is attached to the machine or service in the cloud. The same code thus works on your laptop and in production.

### Quotas

Two kinds of limits exist. **Rate quotas** count requests per minute. **Allocation quotas** count things that you own, such as processors in a region. Above a quota you see status 429 or an error with `QUOTA_EXCEEDED`. Ask for more in the console, and do it weeks before a launch.

A quota also protects you. If a bug or a thief starts 5,000 machines, a low limit stops it. A quota is no promise, though: a zone can still answer `ZONE_RESOURCE_POOL_EXHAUSTED`, which means that Google has no free machines of this kind there. Try another zone or another machine type. For important dates, make a **reservation**.

### Billing

A **billing account** pays for one or many projects. Three steps belong into the first week of each company:

1. **Budgets with alerts.** A budget sends a message at, for example, 50, 90 and 100 percent. It **does not stop** anything. It can also send a message to Pub/Sub, and a small function can react, for instance by removing billing from a test project. That stops everything in it hard, so never do it in production.
2. **Export to BigQuery.** Turn on the detailed export on the first day, since it does not contain the time before. Then you can ask any question with SQL.
3. **Labels.**

```bash
gcloud billing budgets create \
  --billing-account=000000-AAAAAA-111111 \
  --display-name="shop-test monthly" --budget-amount=100 \
  --filter-projects=projects/shop-test-4821 \
  --threshold-rule=percent=0.5 --threshold-rule=percent=0.9
```

### Labels, tags and network tags

Three things have nearly the same name:

| Name | Purpose |
|---|---|
| **Label** | a pair such as `app=shop` on a resource, visible in billing, for sorting |
| **Tag** (resource tag) | a pair that is managed centrally and can be used in **conditions** for access and policies |
| **Network tag** | a plain word on a virtual machine that firewall rules can use |

Only labels appear by default in everyday filters, and only tags are safe for security, since you decide who may attach them.

A query on the billing export shows what labels are good for:

```sql
SELECT
  label.value AS app,
  service.description AS service,
  ROUND(SUM(cost), 2) AS cost
FROM `billing-data.export.gcp_billing_export_v1_000000_AAAAAA_111111`
LEFT JOIN UNNEST(labels) AS label ON label.key = 'app'
WHERE usage_start_time >= TIMESTAMP '2026-03-01'
  AND usage_start_time < TIMESTAMP '2026-04-01'
GROUP BY app, service
ORDER BY cost DESC;
```

`UNNEST` turns the list of labels of each row into rows. Lines with an empty `app` are resources that nobody labeled. Look at them first.

### Where cost hides

- Disks and reserved addresses that stay after a machine was deleted.
- Data that leaves to the internet or to another region.
- Logs. A talkative program can cost more for its logs than for its machine.
- Services with a constant base, such as database instances and load balancers, in each test environment.
- Wide queries in BigQuery, which have their own lesson.

The **Recommender** shows idle machines, machines that are too large and unused addresses.

### Exercise

Your Python program works on your laptop, but a colleague gets `Your default credentials were not found`, although `gcloud projects list` works for them. What is the reason, and which commands help?

### Solution

The colleague signed in the tool but not the libraries. Run `gcloud auth application-default login`, which writes the credentials for programs. If the program then complains about a missing quota project, set it with `gcloud auth application-default set-quota-project shop-test-4821`. Do not solve it with a downloaded key file, because such a file works anywhere and does not expire by itself.

### Key points

- Console, gcloud and Terraform use the same APIs, and each API must be enabled per project.
- `gcloud auth login` is for the tool, and application default credentials are for programs.
- Budgets inform and do not stop the spending.
- Labels sort cost, tags control access, and network tags are for firewall rules.

### Questions

Question: What are Application Default Credentials?
Answer: The way in which Google client libraries find an identity. They look at a file named by GOOGLE_APPLICATION_CREDENTIALS, then at the local file made by gcloud auth application-default login, and then at the service account attached to the resource. So the same code runs locally and in the cloud without stored keys.

Question: You set a budget, and the project still spends five times as much. Why?
Answer: A budget only sends alerts. Costs also arrive with a delay of some hours. To stop a test project automatically, the budget can publish to Pub/Sub and a function can react, but this shuts services down hard, so for production you react by hand and limit with quotas.

Question: How would you find out which team causes the most cost?
Answer: Export the detailed billing data to BigQuery and group it by project and by a label such as team. Projects per app make it even simpler. Resources without a label form their own group, and an organization rule or the templates should make labels mandatory.

Question: A deployment fails with QUOTA_EXCEEDED for CPUs in one region. What are your options?
Answer: Request an increase, delete unused machines, use another machine family or another region, because quotas are counted per region and often per family. If the error were ZONE_RESOURCE_POOL_EXHAUSTED, my quota would be fine and the zone would have no capacity, so I would try another zone.
