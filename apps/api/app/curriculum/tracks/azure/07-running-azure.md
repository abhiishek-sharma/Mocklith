---
title: Running Azure in production
level: advanced
---

## Bicep, Terraform and safe deployments
An environment that was built with clicks has a problem: nobody knows exactly what was clicked. You cannot build it a second time, review a change, or go back. **Infrastructure as code** means that files describe the resources, the files are in version control, and a tool makes Azure match them.

### Bicep

**Bicep** is Azure's own language. It is translated into JSON templates for Resource Manager.

```bicep
param location string = resourceGroup().location
@allowed(['test', 'prod'])
param environment string

var isProd = environment == 'prod'

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: 'plan-orders-${environment}'
  location: location
  kind: 'linux'
  sku: { name: isProd ? 'P1v3' : 'B1', capacity: isProd ? 3 : 1 }
  properties: { reserved: true, zoneRedundant: isProd }
}

resource site 'Microsoft.Web/sites@2023-12-01' = {
  name: 'app-orders-${environment}'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    siteConfig: { linuxFxVersion: 'PYTHON|3.13', alwaysOn: true }
  }
}

output principalId string = site.identity.principalId
```

- `param` is an input, `var` a computed value, `output` a result for others.
- `resource` has a local name, a type with an API version, and the settings.
- `plan.id` inside `site` tells Azure to create the plan first. You rarely need to write an order yourself.
- `reserved: true` is the strange way to say "Linux" for a plan.

```bash
az deployment group what-if --resource-group rg-orders-prod \
  --template-file main.bicep --parameters environment=prod
az deployment group create --resource-group rg-orders-prod \
  --template-file main.bicep --parameters environment=prod
```

**What-if** shows what would be created, changed or deleted. Read it before each production change. Some differences that it shows are noise from default values, so learn which ones.

A deployment is **incremental** by default: resources that are missing in the file stay as they are. The mode **complete** deletes them, which is dangerous. The better tool for cleaning up is a **deployment stack**. It remembers which resources belong to it, can delete those that you remove from the file, and can block changes from outside.

Split large systems into **modules**, one file for the network, one for an app, and call them with parameters.

### Terraform

**Terraform** does the same for many providers. Its difference is the **state**: a file that maps your code to real resources. Keep it in a storage account with versions, where a lease locks it during a run. It can contain secrets, so few people may read it.

| Question | Bicep | Terraform |
|---|---|---|
| State file | none, Azure is the state | needed, must be protected |
| Other clouds and services | only a few | many |
| New Azure features | on the first day | later, or with the `azapi` provider |
| Preview | what-if | plan, usually more exact |

Take Bicep if everything is in Azure, and Terraform if you have several platforms or know it already.

### A pipeline without a secret

```yaml
name: deploy
on:
  push:
    branches: [main]
permissions:
  id-token: write
  contents: read
jobs:
  production:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: >
          az deployment group create --resource-group rg-orders-prod
          --template-file main.bicep --parameters environment=prod
```

`id-token: write` lets the job ask for its own token, and Entra ID trades it for an Azure token, as in the lesson on federation. The three values are IDs, not secrets. `environment: production` can demand that a person approves. **Azure Pipelines** has the same idea: a **service connection** with workload identity federation, stages, and approvals on environments.

The identity of the pipeline is powerful. Give it rights only on its resource groups. If it must assign roles, use the role with a condition that names the allowed ones.

### A release that can go wrong safely

1. Build once, and give the image or package a version. The same one goes to test and production.
2. Test the preview of the infrastructure in the review.
3. Change the database so that old and new code both work.
4. Release to a slot or a new revision, warm it up, and send a small share of users.
5. Compare errors and delay with the old version.
6. Move on or go back. Going back is a switch and no new build.

A new feature can also be hidden behind a **feature flag** in **Azure App Configuration**. Then releasing code and showing the feature are two separate steps.

### Drift

Somebody changes a setting by hand during an incident, and the code no longer matches. This is **drift**. Run what-if or plan every night and report differences. Give people read rights in production, and let changes go through the pipeline. For emergencies, use a temporary role.

### Exercise

A template says that a plan has three machines. The team turned on autoscale by hand, and it is at eight. Someone deploys the template at noon, and the site becomes slow. Explain it and fix it.

### Solution

The deployment set the count back to three, as the file says, in the middle of the load. The autoscale later added machines again, but slowly. The code and the autoscale both claim the same value. Put the autoscale rules into the template as well. In Bicep, start from a parameter for the count or leave the plan in its own template that changes rarely. In Terraform, tell it to ignore changes of `worker_count` with a `lifecycle` block.

### Key points

- Look at what-if or plan before each change in production.
- Bicep has no state file, and the state of Terraform must be protected.
- Incremental mode never deletes, and deployment stacks can clean up.
- Pipelines sign in by federation, with rights on their own groups only.

### Questions

Question: Bicep or Terraform for a new project on Azure?
Answer: Bicep if everything is in Azure: no state file, support for new features at once, and direct integration. Terraform if there are other clouds or services, or if the team knows it. Both allow previews, modules and reviews, so the skill of the team matters more than the features.

Question: What is the difference between incremental and complete mode?
Answer: In incremental mode, resources that are not in the template stay untouched. In complete mode, they are deleted from the resource group. Complete mode has deleted many things by accident. Deployment stacks are the more controlled way to remove what the template no longer contains.

Question: How do you keep secrets out of a deployment pipeline?
Answer: The pipeline signs in with workload identity federation, so there is no client secret. App secrets stay in Key Vault, and the template only refers to them. Resources use managed identities among themselves, and parameters marked as secure do not appear in logs.

Question: How do you find out that somebody changed production by hand?
Answer: A nightly what-if or plan shows the difference from the code, and the Activity log shows who made it and when. I would then take over the change into the code or turn it back, and limit write rights so that normal changes go through the pipeline.

## Azure Monitor: metrics, logs, KQL and alerts
A system is running. Is it healthy? What happened at 3:12 last night? Which of eight services made the request slow? **Azure Monitor** collects the data that answers these questions.

### Kinds of data

- **Metrics** are numbers over time, such as processor load or requests per minute. They are cheap, quick and good for alarms. Azure keeps its platform metrics for 93 days.
- **Logs** are records with details. They go to a **Log Analytics workspace**, a database that you search with the language **KQL**.
- **Traces** follow one request through several services. **Application Insights** collects them.
- The **Activity log** records what was done to resources: who created, changed or deleted what. It is kept for 90 days, unless you send it to a workspace.

> Resource logs are **not** collected by default. The log of a database, a firewall or a key vault goes nowhere until you create a **diagnostic setting**. On the day of an incident it is too late. Let a policy create these settings everywhere.

```bash
az monitor diagnostic-settings create --name to-workspace \
  --resource "$KEY_VAULT_ID" --workspace "$WORKSPACE_ID" \
  --logs '[{"categoryGroup": "audit", "enabled": true}]' \
  --metrics '[{"category": "AllMetrics", "enabled": true}]'
```

### Watching your own app

Add Application Insights through **OpenTelemetry**, an open standard for such data:

```python
from azure.monitor.opentelemetry import configure_azure_monitor
from opentelemetry import trace

configure_azure_monitor()  # reads APPLICATIONINSIGHTS_CONNECTION_STRING
tracer = trace.get_tracer("orders")


def price(cart):
    with tracer.start_as_current_span("calculate price") as span:
        span.set_attribute("cart.lines", len(cart))
        return sum(line["price"] * line["quantity"] for line in cart)
```

It records incoming requests, outgoing calls and errors by itself, and `start_as_current_span` adds a step of your own. All parts of one request share an ID, the **operation ID**. The **application map** draws which service calls which and where errors arise.

With much traffic, **sampling** keeps only a share of the requests. It lowers the cost, and counts must then be multiplied, which the tools do with the field `itemCount`.

### KQL in ten minutes

A query begins with a table, and each `|` passes the result to the next step.

```kusto
AppRequests
| where TimeGenerated > ago(1h)
| summarize total = sum(ItemCount),
            failed = sumif(ItemCount, Success == false),
            p95 = percentile(DurationMs, 95)
          by Name
| extend failed_percent = round(100.0 * failed / total, 1)
| where total > 100
| order by failed_percent desc
```

A possible result:

| Name | total | failed | p95 | failed_percent |
|---|---|---|---|---|
| POST /orders | 5210 | 104 | 840 | 2.0 |
| GET /orders | 41822 | 42 | 96 | 0.1 |

`where` filters rows, `summarize ... by` groups, `extend` adds a column, `project` chooses columns, and `join` connects tables. `bin(TimeGenerated, 5m)` cuts time into pieces for a chart. Filter by time **first**: it is the biggest saving.

A second useful query finds all steps of one failed request:

```kusto
union AppRequests, AppDependencies, AppExceptions, AppTraces
| where OperationId == "4f1c2d"
| project TimeGenerated, Type, Name, DurationMs, Message
| order by TimeGenerated asc
```

### Alerts that people do not ignore

An **alert rule** has a condition and an **action group**, which says who is told: mail, phone, chat tool, function.

- Warn about what **users** feel: share of errors, delay, orders per minute. A high processor load alone wakes nobody.
- Take percentiles and not averages. An average of 200 ms can hide that every twentieth user waits five seconds.
- Also watch things that run full: disk, connections, dead-letter queues, certificates before they expire.
- Each alarm needs an action. If nobody has to do anything, it is a report and not an alarm.
- Test from outside with an **availability test**, which calls your site from several cities.

Also set an alarm for **silence**. A job that no longer runs creates no errors.

### What it costs

The bill follows the amount of data that you take in. Usually one or two talkative sources make most of it. Find them:

```kusto
Usage
| where TimeGenerated > ago(7d) and IsBillable
| summarize gigabytes = round(sum(Quantity) / 1000, 1) by DataType
| order by gigabytes desc
```

Then lower the log level, filter at the source, put large tables of low value into the cheaper **Basic** plan, and shorten the time they are kept. A daily limit protects your money, but above it you see **nothing**, probably just when something is wrong.

### Exercise

Users say that the shop "is sometimes slow". The average answer time is 180 ms. Describe how you find the cause with the tools of this lesson.

### Solution

1. Look at the 95th and 99th percentile of `DurationMs` by `Name` and in steps of five minutes. Suppose that `GET /search` has 180 ms on average and 6 s at the 99th percentile.
2. Take one slow request and list all its steps by `OperationId`. The largest `AppDependencies` row shows where the time goes, for example a database call of 5.8 s.
3. Group the slow calls by a property: hour, customer, search word, instance. If one instance is slow, it is a sick machine. If one customer is slow, it is a big data set.
4. Repair it, and set an alarm on the 95th percentile of this route.

### Key points

- Metrics show that something is wrong, logs and traces show what.
- Resource logs need a diagnostic setting.
- Alert on what users feel, with percentiles.
- One operation ID connects all steps of a request.

### Questions

Question: What is the difference between metrics and logs in Azure Monitor?
Answer: Metrics are small numbers at regular times, kept for 93 days, and good for quick alerts and charts. Logs are detailed records in a Log Analytics workspace that I query with KQL. A metric tells me that errors rise, and the logs tell me which requests failed and why.

Question: After an incident, you want to see who read a secret from Key Vault, but there are no logs. Why?
Answer: Resource logs are not stored until a diagnostic setting sends them somewhere. The Activity log only shows management actions. I would create the setting now, and use Azure Policy to have it on every vault, since past reads cannot be recovered.

Question: Why should alerts use the 95th percentile and not the average?
Answer: The average hides the slow minority, because many fast requests cover a few very slow ones. The 95th percentile says that five of a hundred requests take at least this long, which is what unhappy users feel.

Question: The Log Analytics bill doubled. What do you do?
Answer: Query the Usage table to see which tables grew, then find the source, often debug logging or a noisy firewall category. I would filter it, change the plan or retention of tables with low value, and use sampling for app telemetry. A daily cap is only an emergency brake, because it makes us blind.

## Guardrails: management groups, Policy, Defender and cost
Ten teams with thirty subscriptions create things every day. Nobody can check each one by hand. You need rules that apply by themselves: guardrails that let teams move freely and keep them from falling.

### Management groups

**Management groups** form a tree above the subscriptions, up to six levels below the root. Roles and policies on a group count for everything below it.

```text
company (root of our tree)
|-- platform     network, identity, monitoring
|-- workloads
|   |-- online   apps that face the internet
|   |-- internal apps inside the company network
|-- sandbox      experiments, no connection to the network
```

Build the tree by **rules**, not by departments. Departments change every year. A prepared set of tree, policies, network and logging is called a **landing zone**. A new app team gets a subscription in the right place and has all the basics from the first minute.

### Azure Policy

RBAC says **who may act**. **Azure Policy** says **what the result must look like**, whoever acts, even an Owner. A policy has a condition and an **effect**:

```json
{
  "if": {
    "allOf": [
      { "field": "type", "equals": "Microsoft.Storage/storageAccounts" },
      {
        "field": "Microsoft.Storage/storageAccounts/allowBlobPublicAccess",
        "notEquals": false
      }
    ]
  },
  "then": { "effect": "deny" }
}
```

| Effect | What it does |
|---|---|
| `audit` | only reports |
| `deny` | refuses the request |
| `modify` | adds or changes, for example a tag |
| `deployIfNotExists` | creates something that is missing, such as a diagnostic setting |
| `denyAction` | blocks an action such as deletion |

An **initiative** is a group of policies with one goal, for example the security baseline that Microsoft provides. Start each new policy with `audit`, look at the findings, talk to the teams, and only then change to `deny`.

A new `deny` does not touch what exists. The old resources are marked as not compliant. For `modify` and `deployIfNotExists`, a **remediation task** repairs them, and its managed identity needs the rights for it. A justified exception is an **exemption** with an end date and a reason.

### Encryption and Defender

Azure encrypts stored data by default with its own keys. If a rule demands it, use a **customer-managed key** in Key Vault. Then you can cut off access, and you also carry the risk: if the key is deleted, the data is lost. So purge protection is a must.

**Microsoft Defender for Cloud** has two parts. One checks your settings, free in its basic form, and gives a **secure score** with a list of what to repair. The other is a paid protection for each type of resource, which reports attacks, for example strange access to a storage account. **Microsoft Sentinel** collects security events from everywhere for a security team.

### Cost: see it, own it, lower it

You lower a bill in this order.

1. **See it.** **Cost analysis** groups the cost by service, group or tag. A **budget** sends a message at 50, 80 and 100 percent, or when the forecast is above it. A budget **stops nothing** by itself.
2. **Switch off** what nobody uses: disks without a machine, old snapshots, empty plans, test systems at night. **Azure Advisor** lists many of them.
3. **Make it fit.** Most machines are too large. Look at two weeks of load, then choose a smaller size or use autoscale.
4. **Change the design**: cold storage tiers, serverless for rare work, fewer transfers between regions.
5. **Commit last.** A **reservation** is for a certain kind of resource in a region, a **savings plan** for an amount of computing per hour, both for one or three years. Commit only to the load that is always there. With **Azure Hybrid Benefit** you bring existing Windows and SQL Server licenses.

The order of 3 and 5 matters, as numbers show:

```python
def yearly(machines, size, discount=0.0):
    return round(machines * size * 8760 * (1 - discount))


units = [
    ("today", yearly(10, 8)),
    ("commit first", yearly(10, 8, 0.35)),
    ("fit first", yearly(10, 4)),
    ("fit, then commit", yearly(10, 4, 0.35)),
]
for name, value in units:
    print(f"{name:17}{value:>8}")
```

Output:
```text
today              700800
commit first       455520
fit first          350400
fit, then commit   227760
```

The numbers are processor hours with an assumed discount of 35 percent. Whoever commits first pays for the wrong size for years.

Items that surprise people: traffic out to the internet and between regions, logs, the hourly charge of gateways and private endpoints in every test environment, and forgotten public addresses.

### Exercise

You must make sure that all storage accounts of the company refuse public access, that new ones cannot be made without it, and that a partner project may keep one public account for six months. How?

### Solution

Assign the policy above to the group `workloads` with the effect `audit`, and look at the list of offenders. Tell their owners and let them repair it, or use a policy with `modify` and a remediation task. Then change the assignment to `deny`. For the partner's account, create an exemption with the category "waiver", an end date in six months and a contact. Its data must be made for the public.

### Key points

- RBAC controls who acts, and Policy controls what the result may be.
- Start with audit, then deny, and repair old resources with remediation.
- A budget only sends messages.
- Remove waste and choose the right size before you commit for years.

### Questions

Question: What is the difference between Azure RBAC and Azure Policy, and why start a new policy in audit mode?
Answer: RBAC decides who may perform an action, while Policy decides which results are allowed, even for an Owner. Audit mode shows which existing resources and teams would be affected before a deny effect starts blocking deployments.

Question: You assign a deny policy that forbids public IP addresses. What happens to machines that already have one?
Answer: Nothing at first. They are reported as not compliant and keep running, but a later update of the resource can be refused. I have to clean them up by hand or, for effects such as modify, with a remediation task.

Question: The company received a cost warning at 100 percent of the budget, and the spending continued. Why?
Answer: A budget in Azure only informs. To act, its action group must start something, for example an automation that stops test machines. For production I would react by hand, since an automatic stop can cost more than it saves.

Question: How would you cut the cost of an Azure environment by a third?
Answer: First group the cost by service and tag to find the largest items. Then delete unused resources, stop test systems outside working hours, and reduce oversized machines and databases. After that I would look at storage tiers, logs and data transfer. Only for the remaining constant load would I buy reservations or a savings plan.

## Reliability: zones, regions, backup and tested recovery
"Azure is reliable" is not a plan. Machines fail, zones fail, sometimes a whole region has a bad day, and most outages come from our own changes. Reliability is what you build on top, and it begins with two numbers.

- **RTO**, recovery time objective: how long may the system be down?
- **RPO**, recovery point objective: how much of the latest data may be lost, measured in time?

The business sets them per system. "Zero for everything" is the most expensive answer, so show what each step costs.

### What an SLA says and does not say

A **service level agreement** promises a share of time, and gives you money back if it is missed. It does not prevent the outage. If your request needs several services, their numbers multiply:

```python
def together(*parts):
    result = 1.0
    for part in parts:
        result *= part
    return result


def either(part, copies):
    return 1 - (1 - part) ** copies


chain = together(0.9995, 0.9999, 0.999)
print(f"chain       {chain:.4%}")
print(f"two regions {either(chain, 2):.6%}")
print(f"hours down per year {(1 - chain) * 8760:.1f}")
```

Output:
```text
chain       99.8401%
two regions 99.999744%
hours down per year 14.0
```

A chain is worse than each of its parts. The second line is only theory: two regions fail together when the same bad release goes to both, or when the switch itself does not work.

### Layer 1: the zone

Make every part zone-redundant first. It protects against the most likely large failures, needs no failover work and costs little.

| Part | How |
|---|---|
| App Service, Container Apps | zone redundancy on, at least two or three copies |
| Virtual machines | scale set over three zones |
| SQL, PostgreSQL | zone-redundant or high availability across zones |
| Storage | ZRS or GZRS |
| Load Balancer, Application Gateway | zone-redundant frontend, several zones |

Often this is decided **at creation** and is hard to change later. One zonal part in the chain is enough to lose it all.

### Layer 2: the region

| Strategy | In the second region | Back after |
|---|---|---|
| Backup and restore | only copies of the data | hours to a day |
| Pilot light | data is copied, apps are off | tens of minutes to hours |
| Warm standby | everything runs, but small | minutes |
| Active-active | both serve users | nearly nothing |

The data is the hard part. Copies between regions are asynchronous for almost every service, so an unplanned failover loses the last seconds or minutes. A **planned** failover waits until everything is copied and loses nothing. Active-active needs a database that accepts writes in both places, such as Cosmos DB with several write regions, and rules for conflicts.

Think about the things that people forget: Is the image in the registry of the second region? Are the secrets there? Is there enough quota and capacity? Does DNS or Front Door switch by itself or by a person? A person should decide, unless the check is very good. A false alarm that starts a failover is an outage that you made yourself.

**Azure Site Recovery** copies virtual machines to another region and can test the failover in a separate network.

### Backup is another matter

Copies follow mistakes. Backups protect against deletion, bad code and attackers.

**Azure Backup** keeps recovery points of machines, disks, files and databases in a vault. Make the vault safe:

- **Soft delete** keeps deleted backups for a time.
- **Immutability** forbids shortening the time.
- **Multi-user authorization** demands a second person for dangerous actions.
- Put the vault in another subscription, with other administrators.

### Behavior when a part fails

A reliable app expects that others are down.

- A **timeout** on each call, shorter than that of the caller.
- **Retries** only for errors that pass, with growing and random pauses, and only at one level. Three levels with three tries each make 27 calls.
- A **circuit breaker** stops calling a dead service for a while.
- **A smaller answer**: without the recommendation service, the shop page appears without recommendations.
- **Queues** take work while the worker is down.

### Test it

A plan that was never tried does not work. Twice a year, restore a database and measure the time. Fail over to the second region on a normal Tuesday. **Azure Chaos Studio** creates failures on purpose, for example it stops all machines of a zone. Write the steps in a **runbook** that also works when the person who wrote it is on holiday, and store it in a place that does not depend on the failed region.

### Exercise

A booking system runs in one region, zone-redundant. The business says: at most one hour down and at most five minutes of lost bookings, even if the region is lost, "but not double the cost". Propose a strategy.

### Solution

Warm standby. Azure SQL in a failover group with a smaller copy in the second region, which gives an RPO far below five minutes in normal times. The apps run in the second region with the smallest number of copies and can scale out. Storage uses RA-GZRS. Front Door knows both regions with priorities 1 and 2. The switch is started by a person with one tested script: fail over the database, scale out, check, change priorities. This takes less than an hour. Set an alarm on the copy delay of the database, since the promise of five minutes depends on it. Practice it twice a year.

### Key points

- RTO is the allowed downtime, and RPO is the allowed loss of data.
- Zone redundancy comes first, and a second region only if the business needs it.
- Copies between regions lose the newest writes in an unplanned failover.
- Replication is no backup, and an untested plan is no plan.

### Questions

Question: Explain RTO and RPO with an example.
Answer: RTO is how long the system may be down, and RPO is how much recent data may be lost. With an RTO of one hour and an RPO of five minutes, we must be running within an hour after the disaster, with all data up to five minutes before it. Short values need running copies and cost more.

Question: Three services with 99.9 percent each are called one after another. What can you promise?
Answer: About 99.7 percent, because the values multiply, which is around 26 hours per year. To improve it, I make parts redundant, or remove a service from the direct path with a cache or a queue, so that its failure no longer breaks the request.

Question: Your database is copied to another region. Why do you still need backups?
Answer: The copy receives mistakes as well: a wrong delete or a faulty release reaches it within seconds. A backup keeps older states and lets me go back to a moment before the mistake. It should lie in a separate vault that a stolen administrator account cannot empty.

Question: Should a failover to another region be automatic?
Answer: For the web tier, Front Door can leave a sick region by itself. For the database I prefer that a person decides, because an unplanned failover can lose data, and a false alarm causes an outage. The steps themselves should be one tested script, so that the decision is the only manual part.
