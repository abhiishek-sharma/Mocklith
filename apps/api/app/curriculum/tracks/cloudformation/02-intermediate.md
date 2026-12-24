---
title: Going further
level: intermediate
---

## Change sets and replacement
Some property changes happen in place, and others force CloudFormation to create a new resource and delete the old one. Changing the name of a database instance, for example, means replacement, and the data in the old one does not move by itself. A change set shows what an update would do before anything happens. Read the `Replacement` column for each resource, not only the number of changes. A second trap is fixed names: when a resource must be replaced and its name must be unique, the new one cannot be created while the old one exists. Let CloudFormation generate names where you can.

```bash
aws cloudformation create-change-set \
  --stack-name shop-prod --change-set-name bigger-disk \
  --template-body file://shop.yaml
aws cloudformation describe-change-set \
  --stack-name shop-prod --change-set-name bigger-disk
aws cloudformation execute-change-set \
  --stack-name shop-prod --change-set-name bigger-disk
```

### Key points

- Whether any resource will be replaced or removed, above all the database.

### Questions

Question: What do you look for in a change set before you update a production stack with a database?
Answer: Whether any resource will be replaced or removed, above all the database. Replacement creates a new empty one and removes the old one, so you need a different change or a plan for the data.

## Rollback and protected data
If one resource fails during an update, CloudFormation by default returns the whole stack to its last working state. That is usually what you want, but it does not undo changes in your data. Sometimes the rollback itself fails, often because someone changed a resource by hand, and the stack waits in `UPDATE_ROLLBACK_FAILED` until you fix the cause and continue. Protect data with `DeletionPolicy` and `UpdateReplacePolicy`. The first says what happens when the resource leaves the stack, the second what happens to the old one after a replacement. `Retain` keeps it, and `Snapshot` makes a backup for types that support it. Turn on termination protection for important stacks too.

```yaml
Resources:
  OrdersDb:
    Type: AWS::RDS::DBInstance
    DeletionPolicy: Snapshot
    UpdateReplacePolicy: Snapshot
    Properties:
      Engine: postgres
      DBInstanceClass: db.t4g.medium
      AllocatedStorage: "50"
      ManageMasterUserPassword: true
      MasterUsername: app
```

### Key points

- DeletionPolicy applies when the resource is removed from the stack.

### Questions

Question: Why do you need UpdateReplacePolicy as well as DeletionPolicy on a database?
Answer: DeletionPolicy applies when the resource is removed from the stack. An update that replaces the database deletes the old one in a different way, and only UpdateReplacePolicy protects its data then.
