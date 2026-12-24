---
title: Microsoft Azure
group: devops
summary: Choose and connect Azure services with clear access rules, safe releases and a plan for failure.
aliases: Azure, Azure Cloud, Azure App Service, Azure Functions, Microsoft Entra ID, Azure Active Directory
---

# Basic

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

Question: Your storage account uses geo-redundant storage. Does that protect you when someone deletes files by mistake?
Answer: No. The deletion is copied to the other region as well. Redundancy protects against failed hardware or a lost region, while soft delete, versioning or a backup protects against mistakes.

# Intermediate

## Access with roles and managed identities
Microsoft Entra ID, once called Azure Active Directory, knows who a user or an app is. Role-based access control decides what they may do. A role assignment has three parts: who, which role, and at what scope. Scopes are the management group, subscription, resource group or single resource, and access given higher up applies to everything below. For apps, use a managed identity. Azure creates it and handles its credentials, so your code signs in with no stored password. One trap: rights to manage a resource are separate from rights to its data. An Owner of a storage account still needs a data role, such as Storage Blob Data Reader, to read blobs with their Entra sign-in.

```bash
az webapp identity assign --name orders-web-example --resource-group orders-test
az role assignment create \
  --assignee-object-id "$APP_PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Reader" \
  --scope "$STORAGE_ACCOUNT_ID"
```

Question: A web app must read files from a storage account. How do you give it access without storing a key?
Answer: Turn on a managed identity for the app and give that identity a data role, such as Storage Blob Data Reader, on the storage account only. The code then signs in with the identity, and no secret has to be stored or rotated.

## Virtual networks and private endpoints
A virtual network is your private address space in one region, divided into subnets. A network security group filters traffic to a subnet or a network card. Its rules have priorities, the lowest number is checked first, and the first match decides. It is stateful, so replies need no rule. Many Azure services, such as storage and SQL, have a public address by default. A private endpoint gives the service a private IP address inside your network, and then you can turn off public access. The usual trap is DNS. If the service name still resolves to the public address, the app bypasses the private endpoint, so link a private DNS zone to the network.

```bash
az network private-endpoint create \
  --name orders-sql-pe \
  --resource-group orders-prod \
  --vnet-name orders-vnet \
  --subnet data \
  --private-connection-resource-id "$SQL_SERVER_ID" \
  --group-id sqlServer \
  --connection-name orders-sql
nslookup orders-sql-example.database.windows.net
```

Question: You made a private endpoint for a database and turned off public access, and now the app cannot connect. What do you check first?
Answer: Check which address the database name resolves to from inside the network. If it is still the public address, the private DNS zone is missing or not linked to that virtual network. After that, check the network security group rules.

## Safer releases with deployment slots
A deployment slot is a second running copy of an App Service app with its own address. It needs the Standard tier or higher. You deploy to a staging slot, test it, and then swap it with production. Before the swap, Azure starts the new version with the production settings and warms it up, so users do not meet a cold app. If something is wrong, swap again to go back. Some settings must stay with their slot, such as the connection string of a test database. Mark those as slot settings, otherwise they move with the app. A swap does not undo database changes, so the old and the new code must both work with the current schema. Slots also share the plan's machines, so a load test on staging can slow production.

```bash
az webapp deployment slot create --name orders-web-example \
  --resource-group orders-prod --slot staging
az webapp config appsettings set --name orders-web-example \
  --resource-group orders-prod --slot staging \
  --slot-settings DATABASE_NAME=orders_staging
az webapp deployment slot swap --name orders-web-example \
  --resource-group orders-prod --slot staging --target-slot production
```

Question: After a swap, the production app started using the staging database. What was set up wrong?
Answer: The database setting was a normal app setting, so it moved with the app during the swap. It should be marked as a slot setting on both slots, so each slot keeps its own value.

# Advanced

## Partition keys and consistency in Cosmos DB
Cosmos DB is a distributed document database that spreads items over partitions by a partition key. Throughput, measured in request units, is shared across the partitions. If most requests use one key value, such as today's date, that partition is throttled while others are idle. Pick a key with many values that also appears in your most common queries. A query without the key must ask every partition, which is slower and costs more. You also choose how fresh reads must be. Strong consistency costs more per read and adds write delay across regions. Eventual is the cheapest but can return old data. Session, the default, lets each client session read its own writes, which is enough for most apps.

```bash
az cosmosdb sql container create \
  --account-name orders-db-example \
  --resource-group orders-prod \
  --database-name shop \
  --name orders \
  --partition-key-path "/customerId" \
  --throughput 1000
```

Question: Why is the current date a poor partition key for an orders container that receives constant writes?
Answer: All writes of a day go to one partition, so it hits its throughput limit and is throttled while the other partitions sit idle. A key with many values used by common queries, such as the customer id, spreads the load.

## Guardrails with management groups and Policy
In a company with many subscriptions, you cannot check each one by hand. Management groups form a tree above the subscriptions, and rules set on a group apply to everything below. Role assignments say who may act. Azure Policy says what the result must look like, whoever acts, for example "only these regions" or "no public storage". A policy can report a problem with `audit`, block it with `deny`, or deploy what is missing with `deployIfNotExists`. Start with `audit` to see what would break, then move to `deny`. A new deny policy does not remove resources that already break it. They are marked as not compliant, and they may fail at their next update.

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
  "then": { "effect": "audit" }
}
```

Question: What is the difference between Azure role-based access control and Azure Policy, and why start a new policy in audit mode?
Answer: Role-based access control decides who may perform an action, while Policy decides which results are allowed, even for an Owner. Audit mode shows which existing resources and teams would be affected before a deny effect starts blocking their work.

## Surviving a zone or region failure
Some Azure services are zone-redundant, which means Azure spreads one instance over several zones. Others are zonal: you place each copy in a zone and add the load balancer yourself. Check each service, because zone support is often a choice you make when you create the resource. For the loss of a region you need a second deployment, copied data, and a way to move users. Front Door sends each HTTP request to a healthy region and can react quickly. Traffic Manager works through DNS, so clients keep using the old address until their cached answer expires. Data is the hard part. Copies between regions are mostly asynchronous, so decide how much recent data you can lose, and practise the failover.

Question: You use Traffic Manager to switch regions, but some users still reach the failed region for a while. Why, and how does Front Door differ?
Answer: Traffic Manager only answers DNS queries, so clients keep the old address until the cached answer expires. Front Door receives the HTTP requests itself, so it can send the next request to a healthy region with no DNS change.
