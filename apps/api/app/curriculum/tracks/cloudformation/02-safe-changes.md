---
title: Changing stacks safely
level: intermediate
---

## Change sets and what an update does to a resource
A small edit in a template can restart a server or delete a database. The template does not show which of these will happen. You must know the rules, and you must look before you apply.

### Three kinds of update

For each property, the reference says "Update requires" and one of these:

- **No interruption**: the resource changes while it works. Example: the retention time of a log group.
- **Some interruptions**: the same resource stays, but it stops for a while. Example: the type of many EC2 instances, which must stop and start.
- **Replacement**: CloudFormation creates a new resource, moves all references to it and deletes the old one. Example: the engine of a database or the name of a queue.

Replacement is the dangerous one. The new resource is empty, and it has a new identifier.

### Creating and reading a change set

A **change set** is a preview. CloudFormation compares the new template and parameters with the present ones and lists the actions, without doing them.

```bash
aws cloudformation deploy --stack-name shop-prod \
  --template-file shop.yaml --parameter-overrides file://prod.json \
  --no-execute-changeset

aws cloudformation describe-change-set \
  --stack-name shop-prod --change-set-name "$CHANGE_SET" \
  --query "Changes[].ResourceChange.[Action,LogicalResourceId,Replacement]" \
  --output table
```

The first command prints the ARN of the change set, which you put into `CHANGE_SET`. The answer has these columns:

| Action | Replacement | Meaning |
|---|---|---|
| Add | empty | new resource |
| Modify | False | changed in place, perhaps with an interruption |
| Modify | True | replaced |
| Modify | Conditional | depends on a value that is known only during the update |
| Remove | empty | deleted, unless a policy keeps it |

`Conditional` often comes from a chain. If a security group **may** be replaced, everything that refers to its ID may change too. Look at the first resource in the chain. With the option `--include-property-values`, `describe-change-set` also shows the old and the new values.

Check a change set by a rule and not by feeling. This program reads the JSON answer and stops when a resource with data is in danger:

```python
DATA_TYPES = {"AWS::RDS::DBInstance", "AWS::DynamoDB::Table",
              "AWS::S3::Bucket", "AWS::SQS::Queue"}

changes = [
    ("Modify", "Worker", "AWS::Lambda::Function", "False"),
    ("Modify", "OrdersDb", "AWS::RDS::DBInstance", "True"),
    ("Remove", "OldJobs", "AWS::SQS::Queue", None),
    ("Add", "Jobs", "AWS::SQS::Queue", None),
]


def dangerous(action, kind, replacement):
    leaves = action == "Remove" or replacement in ("True", "Conditional")
    return leaves and kind in DATA_TYPES


for action, name, kind, replacement in changes:
    if dangerous(action, kind, replacement):
        print("STOP:", name, "would be",
              "removed" if action == "Remove" else "replaced")
```

Output:
```text
STOP: OrdersDb would be replaced
STOP: OldJobs would be removed
```

### What a change set does not tell you

It checks the template, not the world. A name that is already taken, a missing permission or a full quota may still appear only during the update. It also does not say how long a step takes. And in the normal mode it compares template with template, so a change that somebody made by hand is invisible here.

A change set is valid only for the state in which it was created. After another update, it becomes outdated and cannot run.

### Execute or delete

```bash
aws cloudformation execute-change-set \
  --stack-name shop-prod --change-set-name "$CHANGE_SET"
aws cloudformation wait stack-update-complete --stack-name shop-prod
```

In a good process, the pipeline creates the change set, a person reads it, and the pipeline executes exactly this one. If you review one change set and then run `deploy` again, you apply something that nobody reviewed.

### How replacement keeps the service alive

CloudFormation creates the new resource first and updates what refers to it. The old one is removed at the end, in the **cleanup phase**. So a replaced load balancer rule or launch template causes no gap. This order fails with fixed names, because two resources would need the same name. The error says that the resource already exists. Change the name in the same edit, or remove the fixed name.

### Exercise

A change set shows `Modify, OrdersDb, Replacement: True`. The edit was only `DBName: shop` to `DBName: orders`. What do you do, if the application really needs a database with the new name?

### Solution

Do not execute the change set. Delete it and undo the edit. `DBName` is only the name of the first database that is created with the instance. Inside a running PostgreSQL instance, you can create or rename databases with SQL, for example in a migration of the application. CloudFormation does not need to know about it. If a true replacement were needed, you would create a second instance, copy the data, switch the application, and remove the old one later.

### Key points

- Each property has its own update rule: no interruption, some interruption or replacement.
- Read the Replacement column, above all for resources with data.
- Execute the change set that was reviewed, not a new one.
- A change set does not check names, quotas or permissions in full.

### Questions

Question: What does replacement mean, and why is it risky?
Answer: CloudFormation creates a new resource, points references to it and deletes the old one. For a database, a queue or a bucket the new one is empty, so data is lost. The identifier also changes, so systems outside the stack that use it break.

Question: A change set looked good, but the update failed. How is that possible?
Answer: The change set mainly compares templates and parameters. A name that is taken, a quota, a missing permission or a setting that the service rejects may show up only when the real call is made. The stack then rolls back.

Question: Why does replacing a resource with a fixed name fail?
Answer: CloudFormation creates the new one before it deletes the old one. Both would need the same name at the same time, so the service answers that it already exists. Generated names avoid this.

## Failures, rollback and stack states
The deployment stops with `UPDATE_ROLLBACK_COMPLETE`. That word tells you only that the change did not happen. To repair it, you must find the first error and know what each state allows.

### Reading events

Every step writes a **stack event**. Read them for the first failure:

```bash
aws cloudformation describe-stack-events --stack-name shop-test \
  --query "reverse(StackEvents)[?contains(ResourceStatus,'FAILED')]\
.[LogicalResourceId,ResourceStatus,ResourceStatusReason]" \
  --output table
```

The list normally starts with the newest event, and `reverse` turns it round. The first line is the cause. Lines with "Resource creation cancelled" are only a result: CloudFormation stopped other work after the first error.

```text
Worker     CREATE_FAILED  The role defined for the function cannot be assumed
Jobs       CREATE_FAILED  Resource creation cancelled
AlarmTopic CREATE_FAILED  Resource creation cancelled
```

Here the role of the function is the problem, probably its trust policy. The queue and the topic are fine.

### The states

| State | Meaning | What you can do |
|---|---|---|
| `CREATE_COMPLETE`, `UPDATE_COMPLETE` | ready | update, delete |
| `ROLLBACK_COMPLETE` | the first creation failed and was undone | only delete |
| `UPDATE_ROLLBACK_COMPLETE` | the last update was undone | update again |
| `UPDATE_ROLLBACK_FAILED` | going back failed too | repair, then continue |
| `DELETE_FAILED` | a resource could not be deleted | repair, delete again |
| `REVIEW_IN_PROGRESS` | only a change set exists, no resources | execute it or delete |
| any `..._IN_PROGRESS` | work is running | wait, or cancel an update |

Beginners often meet `ROLLBACK_COMPLETE`. The stack exists but is empty, and `update` or `deploy` is refused. Delete it and create it again.

### Keeping what worked

By default, one failure undoes the whole operation. While you develop, that costs time: a database that took ten minutes is deleted because of an error in a small function. With `--disable-rollback`, the resources that succeeded stay, and the stack stops in a failed state. You correct the template and update again. Use it in test environments. In production, the return to a working state is what you want.

### Rollback on alarms

A deployment can succeed for CloudFormation and still be bad for users. **Rollback triggers** connect CloudWatch alarms with the stack. If an alarm goes off during the update or in a waiting time of up to 180 minutes after it, CloudFormation undoes the update.

```bash
aws cloudformation update-stack --stack-name shop-prod \
  --template-body file://shop.yaml \
  --rollback-configuration "RollbackTriggers=[{Arn=$ALARM_ARN,\
Type=AWS::CloudWatch::Alarm}],MonitoringTimeInMinutes=15"
```

### When the rollback fails

Imagine an update that fails in the middle. CloudFormation wants to set an old value again, but somebody deleted that resource by hand. The stack stops in `UPDATE_ROLLBACK_FAILED`, and no update is possible.

1. Find the resource that could not go back, in the events.
2. Remove the reason, for example by creating the missing resource again under the same name, or by restoring a permission.
3. Continue:

```bash
aws cloudformation continue-update-rollback --stack-name shop-prod
```

If you cannot repair it, add `--resources-to-skip` with the logical ID. CloudFormation then marks the resource as done without touching it. Afterwards the stack and the real resource differ, so correct the template at once.

### Frequent causes

| Message | Usual cause |
|---|---|
| `already exists` | a fixed name, or a retained resource from an old stack |
| `not authorized to perform` | missing right of the caller or of the service role |
| `Requires capabilities` | the template has IAM resources and you did not confirm |
| `Export ... is in use` | another stack imports the value |
| `bucket ... not empty` | deletion of a bucket that still has files |
| `failed to stabilize` | the resource was created but did not become ready in time |

"Failed to stabilize" is typical for an ECS service. CloudFormation waits until its tasks run. If the container crashes, the stack waits for a long time. Look into the logs of the service, not only at the stack.

> A rollback restores settings, not data. If the new version of your application changed rows in a database, they stay changed.

### Exercise

A new stack fails with `ROLLBACK_COMPLETE`. Your pipeline runs `deploy` again with a corrected template and fails with "is in ROLLBACK_COMPLETE state and can not be updated". What should the pipeline do, and when is this dangerous?

### Solution

It must delete the stack, wait for the end, and deploy again. This is safe here because `ROLLBACK_COMPLETE` occurs only when the very first creation failed, so the stack never worked and holds no data. The check must name exactly this state. A script that deletes a stack in any failed state could remove production after a failed update, since that state is `UPDATE_ROLLBACK_COMPLETE` or `UPDATE_ROLLBACK_FAILED`.

### Key points

- The first failed event is the cause, and "cancelled" events are results.
- ROLLBACK_COMPLETE means that the first creation failed, and only deletion is possible.
- UPDATE_ROLLBACK_FAILED needs a repair and then continue-update-rollback.
- Rollback triggers undo an update when an alarm goes off.
- Rollback does not restore data.

### Questions

Question: What is the difference between ROLLBACK_COMPLETE and UPDATE_ROLLBACK_COMPLETE?
Answer: ROLLBACK_COMPLETE follows a failed first creation. The stack is empty and can only be deleted. UPDATE_ROLLBACK_COMPLETE follows a failed update. The stack is back in its last good state, and you can update it again.

Question: A stack is in UPDATE_ROLLBACK_FAILED. How do you get it working again?
Answer: I look in the events for the resource that could not return, and remove the reason, for example a resource that was deleted by hand. Then I run continue-update-rollback. If repair is impossible, I skip that resource and afterwards make the template match reality.

Question: An ECS service stays in CREATE_IN_PROGRESS for a long time and then the stack fails. Where do you look?
Answer: CloudFormation waits until the service is stable, so the tasks probably never become healthy. I check the events of the ECS service, the stop reason of the tasks and the container logs. Typical causes are a wrong health check, a missing image permission or a crash at start.

## Protecting data and important resources
A stack can be deleted with one command. An update can replace a database. Several settings stand between such an accident and your data, and each covers a different case.

### Policies on the resource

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
      MasterUsername: shop
      ManageMasterUserPassword: true
      DeletionProtection: true
```

**DeletionPolicy** says what happens when the resource leaves the stack, because you deleted the stack or removed the resource from the template. **UpdateReplacePolicy** says what happens to the old resource after a replacement. The first does not cover the second case, so set both.

| Value | Effect |
|---|---|
| `Delete` | the resource is deleted, the normal default |
| `Retain` | the resource stays in the account, without a stack |
| `Snapshot` | a last snapshot is made, then the resource is deleted |
| `RetainExceptOnCreate` | like `Retain`, but a failed first creation is cleaned up |

`Snapshot` works only for types that have snapshots, such as RDS instances and clusters, EBS volumes, ElastiCache and Redshift clusters. For RDS, a snapshot is the default in most cases, but write it down, so that a reader does not need to know this. For buckets, tables and log groups use `Retain`.

`DeletionProtection` in the properties is a feature of RDS itself. It stops everybody, not only CloudFormation. DynamoDB tables, load balancers and other types have a similar property.

> A retained resource belongs to nobody. It costs money, and a new stack with the same fixed name fails with "already exists". Bring it back with an import, or delete it on purpose.

### Termination protection for the stack

```bash
aws cloudformation update-termination-protection \
  --stack-name shop-prod --enable-termination-protection
```

Now `delete-stack` fails until somebody switches the protection off. It does nothing against an update that removes a resource.

### Stack policies against updates

A **stack policy** controls what **updates** may do to which resource. It is a JSON document that belongs to the stack.

```json
{
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "Update:*",
      "Principal": "*",
      "Resource": "*"
    },
    {
      "Effect": "Deny",
      "Action": ["Update:Replace", "Update:Delete"],
      "Principal": "*",
      "Resource": "LogicalResourceId/OrdersDb"
    }
  ]
}
```

As soon as a stack has a policy, everything that is not allowed is denied, so the first statement is necessary. The second denies replacing and deleting the database, while harmless changes still work. For a planned exception, pass a temporary policy with `--stack-policy-during-update-body` for one update. A stack policy applies to everyone who updates the stack, but it does not protect against the RDS console. Only IAM does that.

### Which protection covers which accident

| Accident | Protection |
|---|---|
| Somebody deletes the stack | termination protection |
| The resource disappears from the template | `DeletionPolicy`, stack policy |
| An update replaces the resource | `UpdateReplacePolicy`, stack policy |
| Somebody deletes the resource in the console | IAM rights, deletion protection of the service |
| The data is damaged by a program | backups, versioning |

The last line matters most. None of the CloudFormation settings is a backup. Configure automatic backups and test a restore.

### Separate what lives long

The strongest protection is structure. Put databases and buckets into a data stack that changes a few times a year. The application stack changes daily and holds nothing that you would miss. Then a mistake in daily work cannot reach the data.

### Exercise

A template has a DynamoDB table with `DeletionPolicy: Retain`. Somebody changes the partition key from `id` to `orderId` and deploys. The table is empty afterwards. Explain why, and name two settings that would have helped.

### Solution

The key schema cannot change in place, so CloudFormation replaced the table. `DeletionPolicy` covers only resources that leave the stack. In a replacement, the resource stays in the stack in a new form, and the old table was deleted according to `UpdateReplacePolicy`, whose default is `Delete`.

`UpdateReplacePolicy: Retain` would have kept the old table with its data. A stack policy with a denied `Update:Replace`, or the table's own deletion protection, would have stopped the update. A look at the change set would have shown `Replacement: True`. If backups with point-in-time recovery were on, the deleted table can still be restored from them.

### Key points

- DeletionPolicy covers removal from the stack, and UpdateReplacePolicy covers replacement.
- Termination protection stops deletion of the stack, not a harmful update.
- A stack policy denies everything that it does not allow.
- None of these is a backup.
- Keep long-lived data in a stack of its own.

### Questions

Question: Why do you need UpdateReplacePolicy when DeletionPolicy is already set to Retain?
Answer: DeletionPolicy applies when a resource is removed from the template or the stack is deleted. When an update replaces a resource, the old one is handled by UpdateReplacePolicy, and its default is Delete. So both are needed to protect data.

Question: What is a stack policy, and how is it different from an IAM policy?
Answer: A stack policy is attached to a stack and says which update actions are allowed on which logical resources, for everyone who updates it. An IAM policy is attached to an identity and controls API calls in general. The stack policy cannot stop somebody from deleting the resource directly in its service.

Question: You deleted a stack, and the bucket is still there. Is that a bug?
Answer: Probably not. The bucket had DeletionPolicy Retain, so CloudFormation left it. If it had the default policy and contained files, the deletion of the stack would have failed instead. The bucket is now unmanaged and can be imported into a new stack.

## Dependencies, signals and rolling updates
CloudFormation says that an EC2 instance is ready when the instance runs. Your application may still be installing for five minutes, or its installation may have failed. The stack is green, and users see errors. This lesson shows how to make "complete" mean "works".

### DependsOn

References already give an order. **DependsOn** adds one where no value is passed. The classic case is a route to the internet, which needs the gateway to be attached to the network first.

```yaml
  GatewayAttachment:
    Type: AWS::EC2::VPCGatewayAttachment
    Properties:
      VpcId: !Ref Vpc
      InternetGatewayId: !Ref Gateway
  InternetRoute:
    Type: AWS::EC2::Route
    DependsOn: GatewayAttachment
    Properties:
      RouteTableId: !Ref PublicTable
      DestinationCidrBlock: 0.0.0.0/0
      GatewayId: !Ref Gateway
```

The route refers to the gateway but not to the attachment. Without `DependsOn`, the call can come too early and fail. Another case is a server whose start script needs rights from a separate policy resource. Do not add `DependsOn` where a reference exists. It is noise, and it makes the deployment slower.

### Waiting for a signal

A **CreationPolicy** tells CloudFormation to wait for a message from inside the server.

```yaml
  Web:
    Type: AWS::EC2::Instance
    CreationPolicy:
      ResourceSignal:
        Count: 1
        Timeout: PT10M
    Properties:
      ImageId: !Ref ImageId
      InstanceType: t3.small
      UserData:
        Fn::Base64: !Sub |
          #!/bin/bash
          /opt/shop/install.sh
          /opt/aws/bin/cfn-signal --exit-code $? \
            --stack ${AWS::StackName} --resource Web \
            --region ${AWS::Region}
```

`PT10M` is a duration in a standard form and means ten minutes. `cfn-signal` sends success or failure, depending on the exit code of the installation. No signal within the time means failure, and the stack rolls back. So a broken installation stops the deployment.

The helper scripts (`cfn-signal`, `cfn-init`, `cfn-hup`) are part of Amazon Linux. On other systems, install them first. The call to `cfn-signal` must run in every case. With `set -e` at the top, the script would end before it and you would wait for the whole timeout.

`cfn-init` reads a description of packages, files and services from the `Metadata` of the resource. It is a small configuration tool. Many teams use finished images instead and keep the start script short.

### Rolling updates of an Auto Scaling group

If you change the launch template of a group, the running servers do not change by themselves. An **UpdatePolicy** says how they are replaced.

```yaml
  WebGroup:
    Type: AWS::AutoScaling::AutoScalingGroup
    CreationPolicy:
      ResourceSignal:
        Count: 2
        Timeout: PT10M
    UpdatePolicy:
      AutoScalingRollingUpdate:
        MinInstancesInService: 2
        MaxBatchSize: 1
        PauseTime: PT10M
        WaitOnResourceSignals: true
    Properties:
      MinSize: "2"
      MaxSize: "4"
      VPCZoneIdentifier: !Ref AppSubnets
      LaunchTemplate:
        LaunchTemplateId: !Ref WebTemplate
        Version: !GetAtt WebTemplate.LatestVersionNumber
```

- `MinInstancesInService` servers always stay in work. It must be smaller than `MaxSize`, so that there is room for a new one.
- `MaxBatchSize` servers are replaced at a time.
- With `WaitOnResourceSignals`, each new server must send its signal before the next batch. `PauseTime` is then the longest wait.

If a new server fails, the update stops and rolls back, and the group gets the old launch template again. The alternative `AutoScalingReplacingUpdate` with `WillReplace: true` builds a complete second group and switches over. It needs more capacity for a while but gives a clean way back.

The line with `LatestVersionNumber` is important. If it were missing and the version were the text `$Latest`, the template would not change, and CloudFormation would see no reason to update the group.

### Other types

Lambda functions with an alias can move traffic step by step with CodeDeploy. ECS services have a **deployment circuit breaker** that gives up when new tasks keep failing, and CloudFormation then rolls back quickly. Use what the service offers before you build your own waiting logic.

### Exercise

A group has `MinSize: 2`, `MaxSize: 2` and `MinInstancesInService: 2`. The rolling update is refused. Why, and what are two ways out?

### Solution

To replace a server, CloudFormation must either start a third one or stop one of the two. `MaxSize: 2` forbids the first, and `MinInstancesInService: 2` forbids the second.

Either raise `MaxSize` to 3, so that a new server can start before an old one leaves. This keeps the full capacity. Or set `MinInstancesInService` to 1 and accept half of the capacity during the update. For production, the first way is better.

### Key points

- Add DependsOn only where a real dependency has no reference.
- CreationPolicy with cfn-signal makes the stack wait until the software works.
- UpdatePolicy replaces the servers of a group in batches.
- The signal must be sent also when the installation fails.

### Questions

Question: Your stack is CREATE_COMPLETE, but the application on the EC2 instance does not work. Why did CloudFormation not notice?
Answer: By default it only waits until the instance runs, not until the start script has finished. Add a CreationPolicy and send the result of the installation with cfn-signal, so that a failure or a missing signal fails the stack.

Question: When is DependsOn needed?
Answer: When one resource needs another to exist but uses none of its values, for example a route that needs the gateway attachment, or a server that needs a separate IAM policy at start. In all other cases Ref and GetAtt already define the order.

Question: You changed a launch template, the stack update succeeded, and the old servers still run. What is missing?
Answer: Either the Auto Scaling group has no UpdatePolicy, or it does not refer to the new version of the launch template. The group applies the new template only to servers that it starts later, unless a rolling update replaces the present ones.

## Secrets, IAM capabilities and service roles
Templates are in Git, and many people may read them and the stacks. So passwords must stay out of them. Templates can also create IAM roles, which means that whoever deploys can give away rights. Both need care.

### What NoEcho does and does not do

```yaml
Parameters:
  ApiToken:
    Type: String
    NoEcho: true
```

With `NoEcho`, the console and the API show stars instead of the value. But the value still travels through your shell and pipeline, and it appears in plain text wherever the template puts it, such as an environment variable of a function or an output. Treat it as a small help, not as a solution.

### Let AWS create the secret

The best password is one that no person ever sees.

```yaml
Resources:
  OrdersDb:
    Type: AWS::RDS::DBInstance
    Properties:
      Engine: postgres
      DBInstanceClass: db.t4g.medium
      AllocatedStorage: "50"
      MasterUsername: shop
      ManageMasterUserPassword: true

  ReadDbSecret:
    Type: AWS::IAM::ManagedPolicy
    Properties:
      PolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Action: secretsmanager:GetSecretValue
            Resource: !GetAtt OrdersDb.MasterUserSecret.SecretArn
```

RDS creates the password in Secrets Manager and changes it regularly. The application gets the right to read it and reads it when it starts. For other secrets, `AWS::SecretsManager::Secret` with `GenerateSecretString` creates a random value.

### Dynamic references

Sometimes a property needs the value itself. A **dynamic reference** is a text that CloudFormation resolves during the deployment:

```yaml
      MasterUserPassword:
        "{{resolve:secretsmanager:shop/db:SecretString:password}}"
```

The template holds only the name of the secret. Three forms exist: `ssm` for normal parameters, `ssm-secure` for encrypted ones, which works only for certain properties, and `secretsmanager`.

CloudFormation resolves the reference only when it creates or changes this resource. If the secret gets a new value and the template stays the same, nothing happens. Also, do not use such a reference for environment variables of a function. The resolved password would be readable in the settings of the function. There, pass the **name** of the secret and let the program read it.

### Capabilities

When a template contains IAM resources, CloudFormation demands a confirmation:

| Capability | Needed for |
|---|---|
| `CAPABILITY_IAM` | roles, policies, users with generated names |
| `CAPABILITY_NAMED_IAM` | the same with names that you set |
| `CAPABILITY_AUTO_EXPAND` | macros and transforms that are executed directly |

```bash
aws cloudformation deploy --stack-name shop-prod \
  --template-file shop.yaml --capabilities CAPABILITY_IAM
```

This is only a sign on the door. It gives no rights and checks nothing. It asks whether you know that this template can create access. Read templates from others before you confirm.

### The service role

Normally CloudFormation acts with the rights of the caller. Then every developer who deploys needs the right to create databases, networks and roles. With a **service role**, the stack acts through its own role instead:

```bash
aws cloudformation deploy --stack-name shop-prod \
  --template-file shop.yaml --capabilities CAPABILITY_IAM \
  --role-arn arn:aws:iam::123456789012:role/shop-deploy
```

The caller needs only rights on CloudFormation and `iam:PassRole` for this role. The stack remembers the role and uses it for later operations too, also for the deletion. If somebody deletes the role, the stack can no longer be changed, so keep these roles in a separate stack.

Be careful: whoever may pass a powerful role can do through a template everything that this role can do. Limit `iam:PassRole` to the pipeline. If the role may create other roles, demand a **permissions boundary**, which sets the upper limit for new roles.

### Exercise

Find three problems, and name a better way for each.

```yaml
Parameters:
  DbPassword:
    Type: String
    Default: change-me-now
Resources:
  Api:
    Type: AWS::Lambda::Function
    Properties:
      Environment:
        Variables:
          DB_PASSWORD: !Ref DbPassword
Outputs:
  Password:
    Value: !Ref DbPassword
```

### Solution

First, the password has a default in Git, so everybody with access to the repository knows it, and some environment will surely keep it. Let RDS or Secrets Manager generate it. Second, the function shows the password in its settings. Pass the ARN of the secret and read the secret in the code, with a role that allows exactly this one. Third, the output publishes it to all who may describe the stack. Remove the output, or give out the ARN of the secret.

### Key points

- NoEcho hides a value in the display and does not protect it elsewhere.
- Let AWS generate secrets, and give programs the right to read them.
- A dynamic reference is resolved only when its resource is changed.
- Capabilities are a confirmation and give no rights.
- A service role moves the broad rights from people to the stack.

### Questions

Question: Is NoEcho enough to protect a database password?
Answer: No. It masks the parameter in the console and API, but the value still passes through the caller, and it is visible wherever the template writes it, such as function settings, metadata or outputs. Generate the secret in Secrets Manager and refer to it.

Question: You changed a secret in Secrets Manager, but the database still uses the old password after a stack update. Why?
Answer: The template contains only a dynamic reference, and its text did not change, so CloudFormation did not touch the database. Use managed passwords or rotation, or change the reference, for example to a certain version of the secret.

Question: What is a CloudFormation service role good for?
Answer: The stack works with the rights of this role and not with those of the caller. Developers then need no direct rights on databases or networks. The right to pass the role must be limited, because it is as strong as the role itself.

Question: Why does CloudFormation ask for CAPABILITY_NAMED_IAM?
Answer: The template creates IAM resources with fixed names, so it can grant access or collide with existing roles. The flag is a conscious confirmation by the caller. It does not add any permission.
