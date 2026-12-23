---
title: AWS CloudFormation
group: devops
summary: Describe AWS resources in templates, preview changes and update stacks without surprises.
aliases: CloudFormation, CFN, AWS SAM, AWS CDK
---

# Basic

## Templates and stacks
A template is a YAML or JSON file that lists the AWS resources you want. When you give it to CloudFormation, it creates a stack, which is the group of real resources made from that template. You describe the result, not the steps: CloudFormation works out the order from the references between resources. To change something, edit the template and update the stack. To clean up, delete the stack and its resources go together. The trap is editing a resource by hand in the console: the template no longer tells the truth, and the next update may fail or replace your edit.

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Resources:
  Uploads:
    Type: AWS::S3::Bucket
    Properties:
      VersioningConfiguration:
        Status: Enabled
```

Question: Why should you change a stack's resources through the template and not by hand in the console?
Answer: The template is the record of what should exist. A manual edit is not in it, so the next update can fail or undo the edit, and another environment made from the template will be different.

## Parameters, references and outputs
One template should serve several environments. Parameters are inputs that you set when you create or update the stack, such as the environment name. `!Ref` returns a parameter's value or a resource's main identifier, `!GetAtt` returns another property such as an ARN, and `!Sub` puts values into a string. Outputs publish values that people or other stacks need. A reference also tells CloudFormation which resource must exist first. Never put a password in a parameter with a default value. Point to Secrets Manager or Parameter Store instead, so that the secret is not stored in the template.

```yaml
Parameters:
  Env:
    Type: String
    AllowedValues: [test, prod]
Resources:
  Jobs:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: !Sub "jobs-${Env}"
Outputs:
  JobsArn:
    Value: !GetAtt Jobs.Arn
```

Question: How does CloudFormation know the order in which to create resources, if you never write the order?
Answer: References such as Ref and GetAtt show that one resource needs another, so the needed one is created first. When there is a real dependency without a reference, you state it with DependsOn.

# Intermediate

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

Question: Why do you need UpdateReplacePolicy as well as DeletionPolicy on a database?
Answer: DeletionPolicy applies when the resource is removed from the stack. An update that replaces the database deletes the old one in a different way, and only UpdateReplacePolicy protects its data then.

# Advanced

## Drift and importing existing resources
Drift is the difference between what a stack expects and what really exists. CloudFormation does not watch for it all the time. You start a drift detection, and it compares the properties it supports, so a clean report is not full proof. A normal update compares the old template with the new one, not with the live resource, so a manual change may stay hidden for months. Fix drift by updating the template to match, or by putting the resource back. For resources that were made by hand, a resource import brings them under a stack without creating them again. Give them a `DeletionPolicy`, and describe them exactly as they are.

```bash
aws cloudformation detect-stack-drift --stack-name shop-prod
aws cloudformation describe-stack-resource-drifts \
  --stack-name shop-prod \
  --stack-resource-drift-status-filters MODIFIED DELETED
```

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

Question: What do you gain and lose when one stack imports a value that another stack exports?
Answer: You gain safety, because CloudFormation stops you from removing or changing a value in use. You lose freedom, because the exporting stack cannot change it until every importing stack stops using it.
