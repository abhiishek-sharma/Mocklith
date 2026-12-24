---
title: Tenants, subscriptions and tools
level: basic
---

## Tenants, subscriptions, resource groups and regions
Azure is a set of data centers that you rent by the minute. You ask for a server, a database or a network through a program, and minutes later it exists. The first problem is not how to create things. It is how to keep them in order, so that you know who may touch them, who pays, and what can be deleted together. Azure solves this with levels, one inside the other.

### The levels

| Level | What it is for |
|---|---|
| Tenant | your organization's directory of people and apps, called Microsoft Entra ID |
| Management group | a folder for subscriptions, used for common rules |
| Subscription | a boundary for bills, limits and access |
| Resource group | a folder for things that live and die together |
| Resource | one server, one database, one network |

A **tenant** says who you are. It holds user accounts, groups and apps. A **subscription** says who pays, and it trusts exactly one tenant for sign-in. One tenant can have many subscriptions, and most companies have at least one for production and one for tests. A mistake or a used-up limit in the test subscription then does not reach production.

Access and rules that you set on a level are valid for everything below it. A person who may read a subscription may read all its groups and resources.

### Resource groups

Every resource belongs to exactly one **resource group**. The rule for choosing it is simple: put things together that share a life. All parts of one test environment go into one group, because you will delete them on one day. A shared network that ten apps use gets its own group.

```bash
az group create --name rg-orders-test --location westeurope
az storage account create --name storderstest001 \
  --resource-group rg-orders-test --location westeurope \
  --sku Standard_ZRS
az resource list --resource-group rg-orders-test --output table
az group delete --name rg-orders-test
```

The last command deletes the group **with everything in it**. This is the cleanest way to end an experiment, and the most dangerous command for a production group.

A group has a location, but it only says where the description of the group is stored. The resources in it may be in other regions. A group is also no wall: resources in different groups can use each other freely if network and access allow it. You can move most resources to another group later, but the move locks both groups for a while and some types cannot move.

### Regions

A **region** is an area with one or more data centers, such as `westeurope` or `centralindia`. You choose it for almost every resource. Think about these points, in this order:

1. **Law and contracts.** Some data must stay in a country or in the European Union.
2. **Distance to users.** Each 1,000 kilometers add roughly ten milliseconds or more to a round trip.
3. **Services.** New services and special machines are not in all regions.
4. **Zones.** Not every region has them.

Keep an app and its database in the same region. A page that makes 30 database calls over an ocean is slow whatever the server does.

### Availability zones

An **availability zone** is a group of data centers in a region with its own power, cooling and network. A region that has zones has at least three. If one burns down, the others go on. The delay between zones is small, usually below about two milliseconds, so a database can write to two zones at once.

A resource has one of three kinds of zone support:

- **Zonal**: you place it in one zone, for example a virtual machine in zone 1. For safety you create a second one in zone 2 and share the traffic.
- **Zone-redundant**: Azure spreads it over the zones itself.
- **Not zonal**: Azure puts it somewhere in the region, and it can fail with its data center.

> The number of a zone is not the same for everybody. Zone 1 in your subscription can be another building than zone 1 in the subscription of a partner.

Many regions also have a **paired region**, a second one in the same part of the world, which some services use for copies. Newer regions often have no pair, and you then choose the second region yourself.

### Who is responsible for what

Azure takes care of buildings, hardware and the basic software. You take care of your data, your access rules and your settings. In between it depends on the service. On a virtual machine (**IaaS**, infrastructure as a service) you patch the operating system. On a managed web platform (**PaaS**, platform as a service) Azure does it. With a finished product such as an email service (**SaaS**) you only manage users and data. This split is called **shared responsibility**, and most data leaks happen on the customer's side.

### Exercise

A company has a web shop with a test and a production environment, and one shared network that both the shop and an accounting app use. Propose subscriptions and resource groups.

### Solution

Two subscriptions, one for production and one for test, so that bills, limits and access stay apart. In production: `rg-shop-prod` for the shop, `rg-accounting-prod` for the accounting app, and `rg-network-prod` for the shared network. In test: the same groups with `test`. The network has its own group because deleting the shop must never remove the network that accounting needs.

### Key points

- A tenant holds identities, a subscription holds bills, limits and access, and a resource group holds things with the same life.
- Deleting a resource group deletes everything in it.
- The location of a group says nothing about the location of its resources.
- Zonal means that you place each copy, and zone-redundant means that Azure spreads it.

### Questions

Question: What is the difference between a tenant and a subscription?
Answer: A tenant is a directory of users, groups and apps in Microsoft Entra ID, so it answers who somebody is. A subscription is a container for resources with its own bill, limits and access rules, and it trusts one tenant. One tenant can serve many subscriptions.

Question: How do you decide which resources belong in the same resource group?
Answer: I group resources that share a lifecycle, so they are created, changed and deleted together, such as all parts of one app in one environment. Shared or long-lived things such as a hub network get their own group, since deleting a group deletes everything in it.

Question: Your resource group is in West Europe. Can it contain a virtual machine in North Europe?
Answer: Yes. The location of the group only says where its own metadata is stored. Each resource has its own region. For simple operation, most teams still keep both in the same region.

Question: Why do most companies use more than one subscription?
Answer: A subscription is a boundary for access, quotas, rules and cost. With separate subscriptions for production and test, a wide permission, a used-up quota or a cleanup script in test cannot harm production, and each bill is clear.

## Resource Manager, the CLI, names, tags and locks
You can create a server with clicks in the web portal, with a command or with a file. It would be bad if these ways had different rules. In Azure they do not, because all of them send the same request to one service: **Azure Resource Manager**, or ARM.

### What happens with a request

```text
portal, az, Bicep, Terraform, SDK
              |
              v
  Azure Resource Manager   checks sign-in, access, rules, locks
              |
              v
  resource provider        for example Microsoft.Storage
              |
              v
  the resource
```

A **resource provider** is the part of Azure that builds one family of resources. `Microsoft.Compute` makes virtual machines, `Microsoft.Network` makes networks. A subscription must be **registered** for a provider. The error `MissingSubscriptionRegistration` means that this step is missing, and `az provider register --namespace Microsoft.App` fixes it.

Requests to ARM belong to the **control plane**: they create, change or delete a resource. Reading a file from a storage account or a row from a database goes directly to the service. That is the **data plane**. Keep this pair in mind, because access rules for the two are separate, and a large part of all "why am I not allowed" questions comes from it.

### The resource ID

Each resource has one ID, and its form shows the levels:

```text
/subscriptions/00000000-0000-0000-0000-000000000000
  /resourceGroups/rg-orders-prod
  /providers/Microsoft.Storage
  /storageAccounts/stordersprod001
```

(It is one line, split here to fit.) You meet it in access rules, templates and logs. Any beginning of it is also a **scope**: the subscription part, the group part, or the whole resource.

### The CLI

The Azure CLI has the form `az <group> <command> --name ...`. The browser terminal in the portal, **Cloud Shell**, has it installed and signed in. PowerShell users have the `Az` module with the same power.

```bash
az login
az account list --output table
az account set --subscription "shop-test"
az configure --defaults group=rg-orders-test location=westeurope
az vm list --query "[].{name:name, size:hardwareProfile.vmSize}" \
  --output table
```

- `az account set` chooses the subscription for all later commands. Check it with `az account show` before you delete something. Many accidents happen in the wrong subscription.
- `--query` filters the JSON answer with a language called JMESPath. `[]` means every element, and the braces build new fields.
- `--output tsv` gives plain text without quotes, which you want in scripts.

```bash
SQL_ID=$(az sql server show --name sql-orders-prod \
  --resource-group rg-orders-prod --query id --output tsv)
echo "$SQL_ID"
```

### Names

Some names must be unique in all of Azure, because they become part of a web address: storage accounts, web apps, key vaults, database servers. Others must be unique only in their group. Most resources cannot be renamed, so agree on a pattern first.

| Type | Example | Rule to remember |
|---|---|---|
| Resource group | `rg-orders-prod` | up to 90 characters |
| Storage account | `stordersprod001` | 3 to 24 characters, only small letters and digits |
| Key vault | `kv-orders-prod` | 3 to 24 characters, globally unique |
| Web app | `app-orders-prod` | globally unique |

A useful pattern is type, app, environment and perhaps region. Do not put a person or a team that may change into a name. That belongs in a tag.

### Tags

A **tag** is a pair of a name and a value on a resource, such as `environment=prod`. Tags answer questions about money and ownership: which app causes this cost, and whom do we call? Four tags are enough for most companies: `app`, `environment`, `owner` and `costCenter`.

Resources do **not** inherit the tags of their group. Rules in Azure Policy can copy them, and you will see them in the lesson on guardrails. Tags are readable for many people, so never store secrets or personal data in them.

### Locks

A **lock** protects against accidents, even by an Owner.

- `CanNotDelete`: everything is allowed except deletion.
- `ReadOnly`: no change through ARM at all.

```bash
az lock create --name no-delete --lock-type CanNotDelete \
  --resource-group rg-orders-prod
```

A lock on a group is valid for all resources inside. It works only on the control plane. A delete lock on a storage account does not stop anybody from deleting the files in it. `ReadOnly` has surprising effects, because some reading steps are technically a `POST` request. With it you cannot list the keys of a storage account, for example.

### Limits

Every subscription has **quotas**, for example the number of processor cores per region and per machine family. A new subscription has low ones. If a creation fails with `QuotaExceeded`, look at `az vm list-usage --location westeurope --output table` and ask for more in the portal. Do it weeks before a big launch. A quota is a permission and no reservation: the region can still have no free machines of that size, and then the error is `AllocationFailed` or `SkuNotAvailable`.

### Exercise

A script that you wrote for the test subscription deletes all virtual machines whose names begin with `tmp-`. Name three protections that keep it from ever harming production.

### Solution

1. The script sets and checks the subscription itself: it passes `--subscription "shop-test"` to every command and does not trust the current default.
2. The identity that runs the script has rights only in the test subscription, so an error cannot reach production. This is the strongest protection.
3. Production groups have a `CanNotDelete` lock, which stops deletions even for people who have the right.

### Key points

- Portal, CLI and templates all talk to Azure Resource Manager, so the same rules apply to each.
- The control plane manages resources, and the data plane works with their content.
- Tags are not inherited from the resource group.
- A lock protects a resource, not the data inside it.

### Questions

Question: What is the difference between the control plane and the data plane in Azure?
Answer: The control plane is Azure Resource Manager, which creates, changes and deletes resources. The data plane is the service itself, for example reading a blob or a secret. Access is given separately, so an Owner of a storage account may still be refused when reading blobs with their own identity.

Question: You put a CanNotDelete lock on a storage account. Is your data safe from deletion?
Answer: No. The lock stops the deletion of the account through Resource Manager. Files are deleted on the data plane, where locks do not count. For the files, turn on soft delete, versioning or an immutability policy.

Question: A deployment fails with QuotaExceeded in a new region. What do you do?
Answer: Check the current usage and limit for that machine family in that region, then request an increase or choose a family or region with free quota. Quotas are per region and family, so having room in another region does not help. For a planned launch I would check this weeks ahead.

Question: Why would you tag resources, and what is a common trap?
Answer: Tags connect cost and ownership to an app, an environment and a team, and scripts can select by them. The trap is that resources do not inherit tags from their group, so cost reports have gaps unless a policy adds or requires the tags.
