---
title: In depth
level: advanced
---

## Drift and importing existing resources
Drift is the difference between what a stack expects and what really exists. CloudFormation does not watch for it all the time. You start a drift detection, and it compares the properties it supports, so a clean report is not full proof. A normal update compares the old template with the new one, not with the live resource, so a manual change may stay hidden for months. Fix drift by updating the template to match, or by putting the resource back. For resources that were made by hand, a resource import brings them under a stack without creating them again. Give them a `DeletionPolicy`, and describe them exactly as they are.

```bash
aws cloudformation detect-stack-drift --stack-name shop-prod
aws cloudformation describe-stack-resource-drifts \
  --stack-name shop-prod \
  --stack-resource-drift-status-filters MODIFIED DELETED
```

### Key points

- An update compares the previous template with the new one.

### Questions

Question: Someone changed a security group by hand. Why might your next stack update not notice or fix it?
Answer: An update compares the previous template with the new one. If that part of the template did not change, CloudFormation has no reason to touch the resource, so you need drift detection to find it.

## Splitting large systems into stacks
One huge stack is slow and risky, because each update can touch everything and there is a limit on resources per stack. Split by how often things change and who owns them: network, data, application. Two common links exist. With an export and `!ImportValue`, one stack publishes a value and another reads it, but you cannot change or delete the export while someone imports it. That protects you, and it can also lock you in when a value must change. A looser way is to write the value to Parameter Store and read it by name, but then nothing warns the reader about a change. Nested stacks group parts that are always deployed together. Keep databases away from code that is deployed daily.

```yaml
# network stack
Outputs:
  VpcId:
    Value: !Ref Vpc
    Export:
      Name: network-prod-vpc-id

# application stack
# VpcId: !ImportValue network-prod-vpc-id
```

### Key points

- You gain safety, because CloudFormation stops you from removing or changing a value in use.

### Questions

Question: What do you gain and lose when one stack imports a value that another stack exports?
Answer: You gain safety, because CloudFormation stops you from removing or changing a value in use. You lose freedom, because the exporting stack cannot change it until every importing stack stops using it.
