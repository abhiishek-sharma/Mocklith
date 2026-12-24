---
title: In depth
level: advanced
---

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

### Key points

- All writes of a day go to one partition, so it hits its throughput limit and is throttled while the other partitions sit idle.

### Questions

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

### Key points

- Role-based access control decides who may perform an action, while Policy decides which results are allowed, even for an Owner.

### Questions

Question: What is the difference between Azure role-based access control and Azure Policy, and why start a new policy in audit mode?
Answer: Role-based access control decides who may perform an action, while Policy decides which results are allowed, even for an Owner. Audit mode shows which existing resources and teams would be affected before a deny effect starts blocking their work.

## Surviving a zone or region failure
Some Azure services are zone-redundant, which means Azure spreads one instance over several zones. Others are zonal: you place each copy in a zone and add the load balancer yourself. Check each service, because zone support is often a choice you make when you create the resource. For the loss of a region you need a second deployment, copied data, and a way to move users. Front Door sends each HTTP request to a healthy region and can react quickly. Traffic Manager works through DNS, so clients keep using the old address until their cached answer expires. Data is the hard part. Copies between regions are mostly asynchronous, so decide how much recent data you can lose, and practise the failover.

### Key points

- Traffic Manager only answers DNS queries, so clients keep the old address until the cached answer expires.

### Questions

Question: You use Traffic Manager to switch regions, but some users still reach the failed region for a while. Why, and how does Front Door differ?
Answer: Traffic Manager only answers DNS queries, so clients keep the old address until the cached answer expires. Front Door receives the HTTP requests itself, so it can send the next request to a healthy region with no DNS change.
