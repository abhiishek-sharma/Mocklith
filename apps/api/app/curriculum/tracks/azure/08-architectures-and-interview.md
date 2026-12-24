---
title: Reference designs, troubleshooting and interviews
level: advanced
---

## A web application on Azure, step by step
Now you put the parts together. The task: a shop with a web app and a PostgreSQL database, for users in one part of the world. It must survive the loss of a zone, store no passwords, and be released without downtime. Read each step with the question "what would break without it?"

### The picture

```text
user
 |  HTTPS
Front Door + WAF          certificate, cache, attack filter
 |
App Service (3 copies, zone-redundant)
 |  VNet integration
 |-- private endpoint --> Key Vault
 |-- private endpoint --> Blob Storage
 |-- private endpoint --> PostgreSQL (standby in another zone)
 |
Application Insights and Log Analytics
```

### Step 1: network

One VNet with three subnets: `snet-app` for the integration of App Service, `snet-endpoints` for the private endpoints, and `snet-build` for build machines that need private access.

```bash
az group create --name rg-shop-prod --location westeurope
az network vnet create --name vnet-shop --resource-group rg-shop-prod \
  --address-prefixes 10.40.0.0/16 \
  --subnet-name snet-app --subnet-prefixes 10.40.0.0/26
az network vnet subnet update --name snet-app \
  --resource-group rg-shop-prod --vnet-name vnet-shop \
  --delegations Microsoft.Web/serverFarms
az network vnet subnet create --name snet-endpoints \
  --resource-group rg-shop-prod --vnet-name vnet-shop \
  --address-prefixes 10.40.1.0/24
```

The integration needs one address for each copy of the plan, and during scaling up to twice as many. A `/26` has 59, which is enough for 25 copies.

### Step 2: identity

```bash
az identity create --name id-shop-web --resource-group rg-shop-prod
az role assignment create --role "Key Vault Secrets User" \
  --assignee-object-id "$WEB_PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal --scope "$VAULT_ID"
az role assignment create --role "Storage Blob Data Contributor" \
  --assignee-object-id "$WEB_PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --scope "$STORAGE_ID/blobServices/default/containers/pictures"
```

A user-assigned identity is created before the app, so all rights are ready at the first start. The second role is valid for one container and not for the whole account.

### Step 3: data

- PostgreSQL Flexible Server with high availability in another zone, Entra sign-in only, public access off, private endpoint, backups of 14 days with a copy in a second region.
- A storage account with ZRS, shared keys off, soft delete and versions on.
- Private DNS zones for each service, linked to the VNet: `privatelink.postgres.database.azure.com`, `privatelink.blob.core.windows.net`, `privatelink.vaultcore.azure.net`.

Create the database user for the identity as an Entra administrator of the server:

```sql
SELECT * FROM pgaadauth_create_principal('id-shop-web', false, false);
GRANT CONNECT ON DATABASE shop TO "id-shop-web";
GRANT SELECT, INSERT, UPDATE, DELETE
  ON ALL TABLES IN SCHEMA public TO "id-shop-web";
```

Run the first line in the database `postgres` and the others in `shop`. The two `false` values say that the user is no administrator and needs no MFA. In place of a password, the app sends an Entra token for the database. It is valid for about an hour, so the pool must get a fresh one for each new connection.

### Step 4: the app

```bash
az webapp create --name app-shop-prod --plan plan-shop-prod \
  --resource-group rg-shop-prod --runtime "PYTHON:3.13" \
  --assign-identity "$WEB_IDENTITY_ID" --https-only true \
  --vnet vnet-shop --subnet snet-app
az webapp config set --name app-shop-prod --resource-group rg-shop-prod \
  --always-on true --min-tls-version 1.2 \
  --vnet-route-all-enabled true \
  --generic-configurations '{"healthCheckPath": "/health"}'
```

`/health` answers 200 when the process works. It does not test the database, or a short database problem would take all copies out.

Set the size of the connection pool with the maximum in mind: 10 copies with 10 connections make 100, and with two slots twice as many. Use the built-in PgBouncer on port 6432.

### Step 5: the entrance

Front Door gets the domain, a managed certificate and a WAF policy. Start the policy in **detection** mode, look at the log for a week for good requests that it would block, and then change to **prevention**.

Close the back door: access restrictions on the app allow only the tag `AzureFrontDoor.Backend` with your own ID in the header.

```bash
az webapp config access-restriction add --name app-shop-prod \
  --resource-group rg-shop-prod --rule-name front-door \
  --action Allow --priority 100 \
  --service-tag AzureFrontDoor.Backend \
  --http-header x-azure-fdid="$FRONT_DOOR_ID"
```

### Step 6: watching and releasing

- Diagnostic settings of all parts lead to one workspace.
- Alerts: share of 5xx answers, 95th percentile, database storage above 80 percent, connections, failed logins.
- An availability test calls `/health` through Front Door from several cities.
- The pipeline deploys to the slot `staging`, tests, sends 10 percent of users, then swaps.
- Everything above lives in Bicep. The commands here only show each step.

### What it withstands, and what it does not

| Failure | Effect |
|---|---|
| One copy hangs | the health check removes it |
| A zone fails | two of three copies remain, the database fails over in about a minute or two |
| A bad release | swap back in seconds |
| A wrong `DELETE` | restore to a new server, copy rows back |
| The region fails | **down**, until you restore from the copy |

The last line is a decision, not an oversight. Say it openly, with the price of the next step.

### Exercise

Load grows to ten times for a sale next month. Which part gives up first in this design, and what do you prepare?

### Solution

The database, because the web copies multiply easily and all of them ask it. Prepare: cache product pages at Front Door for a minute, which removes most reads. Add an index for the heaviest queries. Put a cache in front of prices if needed. Move slow work, such as mails, to a queue. Then test with realistic load two weeks before. Raise the database size for the sale, and set autoscale by schedule, so that the copies are there before the visitors. Check the quotas.

### Key points

- Entrance, app and data are separate layers, and only the entrance is public.
- A user-assigned identity has its rights before the app exists.
- Direct access to the app is closed, or the WAF is useless.
- Name the failures that the design does not cover.

### Questions

Question: Describe a secure and highly available web application on Azure.
Answer: Front Door with WAF in front, a zone-redundant App Service or Container Apps with at least two or three copies, and a managed database with a standby in another zone. Data services have private endpoints and no public access, the app uses a managed identity, and everything sends logs to one workspace. Releases go through a slot with a warm-up.

Question: Why use a user-assigned identity here and not a system-assigned one?
Answer: It exists before the app, so roles, database users and vault access can be prepared, and the first start works. The staging slot can use the same identity or its own on purpose. When the app is recreated, the rights remain.

Question: What fails first when traffic grows ten times?
Answer: Usually the relational database, first by connections and then by processor or disk. The web tier scales by adding copies, which makes it worse. So I would add caching, limit the pools, use PgBouncer, tune the largest queries and move slow work to a queue before buying a bigger server.

## An order pipeline with queues and functions, step by step
A shop takes orders. After each one, the stock must be reserved, the card charged and a mail sent. If the web app does all this inside the request, the customer waits for three systems, and one slow partner blocks the sale. You will build it with messages. The aim: the customer gets an answer in 200 milliseconds, and no order is lost.

### The picture

```text
web app --> database (orders + outbox)
                 |
           publisher function
                 |
        Service Bus topic "orders"
         |            |            |
      stock        payment        mail       (subscriptions)
      function     function       function
         |            |            |
        each with its dead-letter queue and an alarm
```

### Step 1: accept the order

The web app must do two things: save the order and tell the others. If it saves and then crashes, nobody hears of the order. If it sends first and the saving fails, others work on an order that does not exist.

The solution is an **outbox**: write the order and the message into the **same database in one transaction**. A separate program sends the messages later.

```sql
CREATE TABLE orders (id TEXT PRIMARY KEY, total INTEGER, state TEXT);
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY, order_id TEXT, type TEXT, sent INTEGER DEFAULT 0
);
BEGIN;
INSERT INTO orders VALUES ('1042', 1840, 'new');
INSERT INTO outbox (order_id, type) VALUES ('1042', 'OrderPlaced');
COMMIT;
SELECT order_id, type FROM outbox WHERE sent = 0;
```

Output:
```text
order_id | type
1042 | OrderPlaced
```

Either both rows exist, or none. With Cosmos DB you need no table for this, because the change feed plays the role of the outbox.

### Step 2: publish

A function runs every few seconds, reads the unsent rows, sends them to the topic and marks them. If it crashes between sending and marking, the message goes out twice. So give each message the ID of the outbox row as `message_id`, and turn on duplicate detection. And still expect duplicates further on.

### Step 3: the topic and its filters

```bash
az servicebus topic create --name orders \
  --namespace-name sb-shop-prod --resource-group rg-shop-prod \
  --enable-duplicate-detection true
az servicebus topic subscription create --name payment \
  --topic-name orders --namespace-name sb-shop-prod \
  --resource-group rg-shop-prod --max-delivery-count 5 \
  --lock-duration PT1M --dead-letter-on-filter-exceptions true
az servicebus topic subscription rule create --name placed \
  --subscription-name payment --topic-name orders \
  --namespace-name sb-shop-prod --resource-group rg-shop-prod \
  --filter-sql-expression "type = 'OrderPlaced'"
```

A new subscription has a rule `$Default` that accepts everything. Delete it, or your filter has no effect, because one matching rule is enough.

### Step 4: a payment that can run twice

```python
payments = {}
partner_calls = []


def call_partner(order_id, amount, key):
    partner_calls.append(key)
    return "ok" if amount < 5000 else "declined"


def handle(event):
    order_id = event["orderId"]
    if order_id in payments:
        return payments[order_id]
    result = call_partner(order_id, event["amount"], key=f"pay-{order_id}")
    payments[order_id] = result
    return result


events = [("1042", 1840), ("1042", 1840), ("1043", 9000)]
print([handle({"orderId": o, "amount": a}) for o, a in events])
print(partner_calls)
```

Output:
```text
['ok', 'ok', 'declined']
['pay-1042', 'pay-1043']
```

Look closely at the danger between `call_partner` and the saving of the result. If the function dies there, the next try calls the partner again. That is why the call carries a key that is the **same for each try**. A good payment partner stores the key and returns the first result.

There is a difference between "declined" and "the partner is down". The first is a **result**: store it and send the event `PaymentDeclined`. The second is an **error**: raise it, and Service Bus tries again.

### Step 5: undo

If the payment is declined, the stock must be released. There is no transaction over three systems. So each step has an opposite step, and an event starts it. Such a chain is a **saga**. Here the services react to each other's events (**choreography**). It is simple with three steps. With seven steps and waiting times, nobody can see the whole any more, and a Durable Functions orchestrator (**orchestration**) is better.

### Step 6: limits

Service Bus can have 50,000 messages after a sale, and functions would start many copies. The partner allows only 20 requests per second. Limit the copies of the payment function and the number of messages each takes at once. The queue holds the rest. That is what it is for.

### Step 7: watch it

- The **age of the oldest message** tells you more than the count: "orders wait for 9 minutes".
- Alarm if any dead-letter queue is not empty.
- Send the operation ID along in the message, so that one trace shows the order from click to mail.
- A nightly check compares orders without a final state with the payments of the partner. It finds what all other protections missed.

### Exercise

The mail function has a bug: it sends the mail and then fails when it writes a log entry. What does the customer experience, and which two changes help?

### Solution

The message is not completed, so it is delivered again, up to five times with this setting. The customer gets five equal mails, and then the message lands in the dead-letter queue. First, store "mail for order 1042 sent" and check it before sending, so a repeat does nothing. Second, unimportant steps after the main work must not make the whole function fail: catch the error of the log entry and report it. If the mail service accepts a key against duplicates, pass one.

### Key points

- Save the order and the message in one transaction with an outbox.
- Every handler must be safe to run twice, and it passes a stable key to partners.
- A business refusal is a result, and a technical failure is a reason to retry.
- The age of the oldest message and the dead-letter queues show the health of the system.

### Questions

Question: What problem does the outbox pattern solve?
Answer: A service must change its database and send a message, and there is no common transaction for the two. With an outbox, the message is written as a row in the same database transaction. A separate process sends it and marks it as sent. A message can go out twice but is never lost.

Question: How do you undo work when step three of five fails?
Answer: With a saga. Each step has a compensating step, such as release stock or refund payment, and they run for the steps that are already done. Compensation can fail too, so it is retried and must be idempotent, and what cannot be solved goes to a person.

Question: The payment partner is down for an hour. What happens in your design?
Answer: Orders are still accepted. The payment function fails, and messages are retried and would reach the dead-letter queue after a few attempts. So I would use a circuit breaker or schedule the message for later, and not burn the attempts in a minute. When the partner is back, the queue is worked off at the allowed rate.

## Troubleshooting on Azure with a method
Something is broken, and people wait. The worst thing you can do is to change settings at random. A method finds the fault faster, and it is what an interviewer wants to hear.

### The method

1. **Say exactly what fails.** Who, what, since when, how often, which message? "The site is down" is not enough. "POST /orders returns 500 for a third of users since 14:05" is.
2. **Ask what changed.** Look at the Activity log and the last deployments. Most faults follow a change.
3. **If a change is the likely cause, go back first**, and look for the reason afterwards.
4. **Check the platform**: **Service Health** shows problems of Azure in your regions, **Resource health** those of one resource.
5. **Cut the way in half.** Does the request reach the entrance? The app? The database? Test at one point in the middle, then go on in the bad half.
6. **One change at a time**, and write down what you did.

```bash
az monitor activity-log list --resource-group rg-shop-prod \
  --offset 6h --query "[?status.value=='Succeeded'].{time:eventTimestamp,
  who:caller, what:operationName.localizedValue}" --output table
```

### Read the error

| Message | Meaning |
|---|---|
| `AuthorizationFailed` | a management role is missing; the text names action and scope |
| `AuthorizationPermissionMismatch` | the data role on storage is missing |
| `AuthorizationFailure` on storage | the firewall of the account blocks you |
| `RequestDisallowedByPolicy` | a policy forbids it; the text names the policy |
| `ScopeLocked` | a lock stops the deletion or change |
| `QuotaExceeded` | the limit of your subscription |
| `SkuNotAvailable`, `AllocationFailed` | no capacity here; other size, zone or region |
| `AADSTS50076` | multi-factor authentication is needed |
| `AADSTS700016` | the app was not found in this tenant; wrong ID or tenant |
| `AADSTS7000215` | the client secret is wrong, often the ID of the secret and not its value |

`AuthorizationFailed` and `RequestDisallowedByPolicy` need different people: the first a role, the second an exemption or another setting.

### Four frequent cases

**The app returns 503 after a deployment.** Look at the start log with `az webapp log tail`. Missing module, wrong start command, wrong port, a setting that is missing in this slot, or a Key Vault reference that cannot be resolved (the portal shows its state).

**The app cannot reach the database.** Go through the layers from the place where the app runs:

```bash
az webapp ssh --name app-shop-prod --resource-group rg-shop-prod
# then, inside the app:
nslookup psql-shop-prod.postgres.database.azure.com
python -c "import socket; socket.create_connection(
('psql-shop-prod.postgres.database.azure.com', 5432), 3); print('open')"
```

- A public address: DNS zone not linked.
- Timeout: NSG, route, or no VNet integration.
- Refused: wrong port or a stopped server.
- "Open", but the login fails: user, token or role in the database.

**A machine cannot be reached.** Is it running? Boot diagnostics show a hanging start. IP flow verify shows the NSG. If the firewall inside the machine is wrong, use Run Command.

**Everything is slow.** Find the slowest dependency in Application Insights. If the database is at 100 percent, look at Query Store for a query that changed its plan. If the dependencies are fast and the app is slow, look at processor, memory and waiting threads. If only the first requests are slow, it is a cold start: Always On, minimum copies.

### Errors with a pattern in time

- **At random, under load**: used-up ports, connection pool, limits with status 429.
- **At regular times**: a job, a backup, a restart, an expiring token.
- **Exactly once after months**: an expired certificate or client secret. The portal gives client secrets a life of two years at most. Set an alarm on their dates.
- **For some users**: one bad copy, one region, one big customer, an old DNS answer.

### After the fault

Write a short report **without blame**: what happened, when, how we noticed, why it was possible, what we change. "Dana made a mistake" is not a cause. "One wrong command could delete production without a second question" is one, and you can repair it. The best question is how you could have noticed it earlier.

### Exercise

Since 09:00, every request to an app that reads blobs fails with 403. No deployment took place. The code uses a managed identity. The error text is `AuthorizationFailure`. Find the likely cause and the way to prove it.

### Solution

`AuthorizationFailure` points to the network rules of the storage account, while a missing role would give `AuthorizationPermissionMismatch`. So somebody or something closed the public access or changed the firewall around 09:00. The Activity log of the storage account shows the change and its author, perhaps a policy with the effect `modify` or a remediation task. If the closing was right, the app needs a private endpoint, the DNS zone and VNet integration. To help users now, allow the subnet of the app again and plan the clean way for the same week.

### Key points

- Describe the fault exactly, then ask what changed.
- Go back first when a change is the likely cause.
- The error code tells you whether a role, a policy, a network rule or a limit is the reason.
- A good report repairs the system and blames nobody.

### Questions

Question: Production returns errors since ten minutes ago. What do you do first?
Answer: I find out the size of the problem, tell the people concerned, and look at what changed: deployments, the Activity log, Service Health. If a release fits in time, I swap back at once. If not, I narrow it down from the entrance to the database with the failed requests in Application Insights.

Question: A deployment fails with RequestDisallowedByPolicy, although you are Owner. Why?
Answer: Azure Policy checks the result and not the person, so even an Owner is refused. The message names the policy and the assignment. I change the template so that it follows the rule, or I ask the owner of the policy for an exemption with a reason and an end date.

Question: Each year on the same date a system fails to sign in to Entra ID. What is it?
Answer: A client secret or certificate that expires. The quick fix is a new one. The lasting fix is a managed identity or workload identity federation, which has no secret to expire, or at least an alarm some weeks before the end date.

Question: What belongs in a report after an outage?
Answer: The effect on users, a timeline, how it was noticed, the technical cause and the conditions that made it possible, and a few concrete improvements with owners and dates. It is written without blame, because people hide facts when they fear punishment, and then nobody learns.

## Azure and AWS side by side, with data and AI services in short
Many interviews are for teams that know another cloud. If you can translate names, you use what you already know. But the names are the easy part. The differences behind them cause the mistakes.

### Names

| Task | Azure | AWS |
|---|---|---|
| Container for bills and access | subscription | account |
| Tree with rules | management groups, Policy | Organizations, SCPs, Config |
| Sign-in | Entra ID | IAM Identity Center, IAM |
| Identity for a program | managed identity | IAM role |
| Virtual machine | Virtual Machines | EC2 |
| Group of machines | scale set | Auto Scaling group |
| Web app platform | App Service | Elastic Beanstalk |
| Containers without a cluster | Container Apps | ECS on Fargate |
| Kubernetes | AKS | EKS |
| Functions | Functions | Lambda |
| Long processes | Durable Functions, Logic Apps | Step Functions |
| Objects | Blob Storage | S3 |
| Disks, shared files | Managed Disks, Azure Files | EBS, EFS |
| Relational database | Azure SQL, PostgreSQL | RDS, Aurora |
| Document database | Cosmos DB | DynamoDB |
| Private network | VNet | VPC |
| Filter | NSG | security group, network ACL |
| Private access to a service | private endpoint | VPC endpoint |
| Balancer for HTTP, for TCP | Application Gateway, Load Balancer | ALB, NLB |
| Global entrance | Front Door | CloudFront, Global Accelerator |
| Queue, events, stream | Service Bus, Event Grid, Event Hubs | SQS, EventBridge, Kinesis |
| Monitoring, record of actions | Monitor, Activity log | CloudWatch, CloudTrail |
| Secrets and keys | Key Vault | Secrets Manager, KMS |
| Templates | Bicep | CloudFormation |

### Differences that matter more than names

- **Access.** In AWS, permissions sit in policies on identities and resources, with explicit deny. In Azure, you assign a role at a scope, and rights flow down the tree. Users of Azure rarely write deny rules, and give smaller scopes instead.
- **Resource groups** have no real match in AWS. Each resource must be in one, and you can delete it as a whole.
- **Subnets** cover all zones in Azure and one zone in AWS.
- **NSG** is stateful like a security group, but has priorities and deny rules like a network ACL. By default, everything in the network may talk to everything.
- **Stopping a VM** from inside does not stop the charge in Azure.
- **Functions** can handle several events in one copy in Azure, and one at a time in standard Lambda.
- **Cosmos DB** offers five consistency levels and several write regions, DynamoDB a choice between eventual and strong per read.

### Data services in short

A company wants to answer questions over all of its data without slowing the running systems. The usual way is: collect, store cheaply, transform, analyze.

| Step | Service |
|---|---|
| Copy data on a schedule | Data Factory |
| Take in streams | Event Hubs, then Stream Analytics |
| Store all kinds of files | Data Lake Storage Gen2 |
| Transform with Spark | Azure Databricks, or Microsoft Fabric |
| Ask with SQL, make reports | Fabric warehouse and Power BI |
| Search in logs and telemetry | Azure Data Explorer |

**Microsoft Fabric** puts many of these into one product with one common storage, **OneLake**. **Azure Synapse Analytics** is the older product for the same goal, and you will still meet it.

Common order in the lake: a layer with raw data, one with clean data, and one with data ready for reports. Keep the raw layer, so that you can repeat every later step after an error.

### AI services in short

- **Azure OpenAI** and other models are offered through **Microsoft Foundry**. You **deploy** a model in your subscription and call it with Entra sign-in. Limits are in **tokens per minute** for each deployment. A 429 means wait and repeat, or buy reserved throughput.
- **Azure AI Search** finds documents by words and by meaning. With a model, it lets you answer questions from your own documents: first search the right passages, then give them to the model with the question. This is called **retrieval-augmented generation**. Filter the search by the rights of the user, or the model tells people things that they may not read.
- Ready services exist for text in pictures, forms, speech and translation.
- **Azure Machine Learning** is for training and running your own models.

For all of them: check where the data is processed and stored, use private endpoints and managed identities, and measure the quality with real examples before you release.

### Exercise

A company moves a small system from AWS: an ALB, containers on Fargate, RDS for PostgreSQL in two zones, S3, SQS and secrets in Secrets Manager. Name the Azure parts, and two points where a copy of the old design would be wrong.

### Solution

Container Apps with its own ingress in place of ALB and Fargate, or behind Application Gateway if a WAF in the region is needed. PostgreSQL Flexible Server with zone-redundant high availability, Blob Storage with ZRS, Service Bus or Storage queues, and Key Vault.

Two traps. First, subnets: do not build one per zone, since each covers all zones. Second, trust inside the network: the default NSG rules allow all traffic in the VNet, while a security group allows nothing by default. Without your own deny rule, the database is open to every subnet. Also replace each stored password by a managed identity, as IAM roles did it before.

### Key points

- Names can be translated, but subnets, network filters and access rules work differently.
- Azure gives roles at a scope, and AWS attaches policies to identities and resources.
- Data goes from collecting through a lake to reports, and the raw layer is kept.
- AI services need the same care for access, network and limits as any other service.

### Questions

Question: How does access control in Azure differ from AWS IAM?
Answer: Azure assigns a role to an identity at a scope, and the right flows down from management group to resource. AWS evaluates policies attached to identities, resources and the organization, and an explicit deny wins. In Azure, users normally cannot write deny assignments, so you limit rights through smaller scopes and use Policy for guardrails.

Question: What is the Azure counterpart of an IAM role for an EC2 instance?
Answer: A managed identity. It is attached to the machine or app, and code gets short-lived tokens from a local endpoint. Rights come from role assignments of that identity at the target resource. A user-assigned identity can be shared by several resources.

Question: You know security groups from AWS. What surprises you about NSGs?
Answer: They have priorities and deny rules, and the first match counts. They can be attached to a whole subnet and also filter traffic inside it. The default rules allow all traffic within the virtual network and peered networks, so isolation between tiers must be added.

Question: What is retrieval-augmented generation, and which Azure services would you use?
Answer: The system first searches passages in the company's documents that fit the question, and then gives them to a model as the basis for the answer. On Azure, that is AI Search for the search and a model deployment in Foundry. The search must respect the access rights of the user, and the answer should name its sources.

## Azure interview scenarios with full answers
Interviews about Azure mix three kinds of questions: facts, faults and designs. Facts you can learn from the tables of this course. For faults, show the method of the troubleshooting lesson. For designs, there is rarely one right answer, and the interviewer watches how you decide.

### A way through a design question

1. **Ask.** How many users and requests per second, how much data, which downtime and which loss are allowed, what budget, what can the team do? Two or three minutes.
2. **Estimate.** Turn the answers into numbers.
3. **Draw the simplest design that works**, and follow one request through it.
4. **Name the weakest part yourself**, and improve it.
5. **Close** with security, monitoring, cost and the things that you left out.

Estimating is easier than it looks:

```python
users = 200_000
orders_per_user_month = 1.5
peak_factor = 10

per_day = users * orders_per_user_month / 30
per_second = per_day / 86_400
print(round(per_day), round(per_second, 2), round(per_second * peak_factor, 1))

copies = 6
pool = 15
print(copies * pool)
```

Output:
```text
10000 0.12 1.2
90
```

Two hundred thousand users give about one order per second at the peak. One database does this easily, and a design with Kubernetes in three regions would be a mistake. Say such a sentence aloud: it shows judgment.

### Pairs that are asked again and again

| Pair | Short answer |
|---|---|
| Authentication, authorization | Entra ID, RBAC |
| RBAC, Policy | who may act, what the result may be |
| Entra role, Azure role | the directory, the resources |
| Service principal, managed identity | with a secret of yours, or without |
| Availability set, availability zone | racks in one building, separate data centers |
| Service endpoint, private endpoint | public address for a subnet, private address for one resource |
| Front Door, Traffic Manager | HTTP proxy at the edge, DNS answers |
| Service Bus, Event Hubs | messages for work, a stream to read again |
| ZRS, GRS | copies in zones, copies in another region |
| Redundancy, backup | broken hardware, human mistakes |
| Reservation, savings plan | a certain resource, any computing for an amount per hour |

### What makes an answer strong

A strong candidate says which **requirement** leads to a service, and **when the choice would be different**. "Container Apps, because there are three services and nobody knows Kubernetes. If we had twenty teams and our own operators, I would take AKS." Weak answers list names, forget who may access the data, and never mention how the system is changed or watched.

If you do not know something, say it, and say how you would find it out. An invented limit does more harm than a gap.

Prepare two stories of your own: a fault that you found, and a decision that you would make differently now. If you have no job experience, build the web application of this chapter, break it on purpose, and tell that story.

### Exercise

Scenario 1. A hospital group wants an app for appointments. The data must stay in the country, 40 clinics connect from their networks, patients use the internet, and an audit wants to know who read which record. Design it.

### Solution

I ask first whether the country has an Azure region with zones, and whether a second one exists there for copies. Patients come through Front Door with WAF, or through Application Gateway if TLS may end only in the country. Clinics come through VPN or ExpressRoute into a hub. The app runs zone-redundant, and the database has a standby in another zone and backups in the second region of the country, if there is one. Policies allow only the regions of the country.

Patients sign in through a separate External ID tenant, staff through Entra ID with MFA, and a guest rule for each clinic. For the audit, the **app** must log who opened which record, because the database sees only the app's identity. These logs go to storage with a locked time policy, in another subscription with other administrators. The weak point is the network of the clinics, so the app must also be reachable through the internet with strong sign-in.

### Exercise

Scenario 2. "Our App Service calls an API and gets random timeouts, but only during the day. The API team says that everything is fine." How do you proceed?

### Solution

"Only during the day" points to load. In Application Insights I compare the number of calls with the failures. The time of the failed calls matters: if they fail while connecting and not while waiting for the answer, the API never saw them, and both teams are right. That fits used-up outgoing ports (SNAT). I check this in the diagnostics of App Service, and look in the code for a new HTTP client per request. The fix is one shared client with a pool. If many connections remain necessary, VNet integration with a NAT gateway gives more ports. If the API has a private endpoint, no address translation is needed at all.

### Exercise

Scenario 3. The company has 60 subscriptions that grew without a plan. The new head of security asks: "How do we get this under control in three months?" What is your plan?

### Solution

- **Weeks 1 to 2: see.** An inventory with Resource Graph, owners for each subscription, Defender's free checks on all, a list of Owners and of old secrets. Change nothing yet.
- **Weeks 3 to 5: close the worst.** MFA for everybody, few Global Administrators with PIM, no public storage or open management ports, Activity logs of all subscriptions to one workspace.
- **Weeks 6 to 9: structure.** Management groups by kind of workload, policies in audit mode, budgets for each subscription.
- **Weeks 10 to 12: change over.** Policies to deny, one after another, with exemptions that end. New subscriptions come only through a template.

I would tell the teams early, since rules that appear overnight are worked around. Moving old networks into a hub takes longer than three months, and I would say so.

### Exercise

Scenario 4. "Our nightly import takes four hours on one VM. Sometimes it breaks at hour three, and we start again." Improve it.

### Solution

The problem is not the machine but that all work is one piece. Split the file into parts of some thousand rows, one message per part, and let several workers take them. Each part is written in one transaction together with a mark "part 17 done". A crash costs one part, not three hours. The workers are a Container Apps job or functions that scale by the queue length, with an upper limit that the database can bear. At the end, a check compares counts and sums, and only then the new data becomes visible by switching a version number. The import now takes a part of the time, and it runs only when there is work.

### Key points

- Ask, estimate, draw the simple design, name its weak point, improve.
- Connect each service with a requirement, and say when you would choose differently.
- Small numbers deserve small designs.
- Prepare two honest stories of your own.

### Questions

Question: How would you explain to a manager why one region with zones is enough?
Answer: Zones are separate data centers, so a fire or a power failure in one is covered. The loss of a whole region is rare. I compare the cost of a second region with the cost of the expected downtime, and offer the cheap middle step: backups in another region and a tested way to rebuild there within a day.

Question: When would you advise against serverless functions on Azure?
Answer: With a constant high load, where busy machines cost less. For work that needs special hardware or many lasting connections. And when the team lacks tools and habits for tracing many small functions. In these cases, Container Apps or App Service with a fixed minimum is the better start.

Question: A colleague gives the app the Contributor role on the subscription "to save time". What do you say?
Answer: If the app is hacked, the attacker can delete or change everything in the subscription. The app needs data roles on two or three resources, which takes minutes to set up. I would offer to write the role assignments in the template, so that the right way is also the fast one.

Question: What would you check before you call a design ready for production?
Answer: Whether each part survives the loss of a zone, whether a restore was tested, and whether there are no stored passwords and no public data services. Also whether alerts reach a person, whether a release can be turned back in minutes, whether the cost has an owner and a budget, and whether somebody besides the author can operate it.
