---
title: The basics
level: basic
---

## Subscriptions, resource groups and regions
Azure arranges everything in levels. A subscription is a boundary for billing, quotas and access. Inside it, each resource, such as a server or a database, belongs to exactly one resource group. Put things that live and die together in one group, for example all parts of one test environment. Deleting a group deletes everything in it, which is handy for tests and dangerous in production, so add a delete lock there. A group has a region, but that is only where its own records are kept. Resources in the group may be in other regions, so choose each region by distance to users and legal rules about data.

```bash
az group create --name orders-test --location westeurope
az storage account create \
  --name orderstest001 \
  --resource-group orders-test \
  --location westeurope \
  --sku Standard_ZRS
az group delete --name orders-test
```

### Key points

- Group the resources that share a lifecycle, so they are created, updated and deleted together, such as all parts of one app environment.

### Questions

Question: How do you decide which resources belong in the same resource group?
Answer: Group the resources that share a lifecycle, so they are created, updated and deleted together, such as all parts of one app environment. Deleting the group deletes everything in it, so shared or long-lived items should not sit beside temporary ones.

## Choosing where your code runs
Azure offers several places to run code, and the choice is about how much you want to manage. A virtual machine gives full control, and you patch the operating system yourself. App Service runs a web app from code or a container, and Azure looks after the machines. Azure Functions runs small pieces of code when an event arrives. Container Apps runs containers and can scale to zero, without showing you a cluster. AKS is managed Kubernetes for teams that need its full power and can operate it. Start with the option that asks least of you, and move only for a clear need. Choosing AKS for one small web app is a common mistake.

```bash
az webapp up \
  --name orders-web-example \
  --resource-group orders-test \
  --runtime "PYTHON:3.13" \
  --sku B1
```

### Key points

- Kubernetes brings upgrades, networking and monitoring work that a small team must handle even though it gains little.

### Questions

Question: A small team has one web app and an API. Why might AKS be the wrong choice, and what would you suggest?
Answer: Kubernetes brings upgrades, networking and monitoring work that a small team must handle even though it gains little. App Service or Container Apps can run the same app while Azure manages the platform.

## Storage accounts and copies of your data
A storage account holds blobs, which are files, along with queues, tables and file shares. You choose how the data is copied. LRS keeps three copies in one data center. ZRS spreads the copies over three availability zones in the region. GRS adds copies in a second region far away. Copying to the second region is asynchronous, so the newest writes can be lost in a disaster. You also cannot read that second copy in normal times, unless you choose the read-access version. Copies protect against broken hardware, not against mistakes: a deletion is copied too. For that you need soft delete, versioning or backups.

```bash
az storage account blob-service-properties update \
  --account-name orderstest001 \
  --resource-group orders-test \
  --enable-versioning true \
  --enable-delete-retention true \
  --delete-retention-days 14
```

### Key points

- No.

### Questions

Question: Your storage account uses geo-redundant storage. Does that protect you when someone deletes files by mistake?
Answer: No. The deletion is copied to the other region as well. Redundancy protects against failed hardware or a lost region, while soft delete, versioning or a backup protects against mistakes.
