---
title: Interview preparation
level: advanced
---

## Quick review and facts that surprise people
Questions about CloudFormation rarely ask for syntax. They ask what happens to a real resource when you change something, and what you do when a stack is stuck. This lesson is a review for the last evening.

### The core in ten sentences

1. A template describes resources, and a stack is the real group made from it.
2. The logical ID is the identity, so renaming it means a new resource.
3. Ref and GetAtt pass values and define the order.
4. Each property is changed in place, with an interruption, or by replacement.
5. A change set shows these actions before they happen.
6. A failure returns the stack to its last good state, but not the data.
7. DeletionPolicy covers removal, and UpdateReplacePolicy covers replacement.
8. Normal updates compare templates, so drift stays hidden until you look for it.
9. Exports link stacks and block changes while they are in use.
10. SAM and the CDK produce templates, and CloudFormation does the work.

### Pairs that interviewers compare

| Pair | Difference |
|---|---|
| template and stack | text file, or real resources |
| `Ref` and `GetAtt` | main identifier, or a named attribute |
| parameter and mapping | caller decides, or fixed table |
| change set and drift detection | new template against old, or template against reality |
| `DeletionPolicy` and `UpdateReplacePolicy` | resource leaves the stack, or is replaced |
| termination protection and stack policy | against deleting the stack, or against harmful updates |
| export and nested stack output | independent stacks, or one unit |
| StackSet and nested stack | many accounts and Regions, or one system |
| `CreationPolicy` and `UpdatePolicy` | wait for signals at creation, or how a group is replaced |
| custom resource and hook | does extra work, or checks and stops |
| capability and permission | a confirmation, or a real right |

### Facts that surprise people

- `ROLLBACK_COMPLETE` is a dead end, and `UPDATE_ROLLBACK_COMPLETE` is healthy.
- Deploying the same template again does not repair a manual change.
- `NoEcho` does not hide a value that you write into an output.
- `CAPABILITY_IAM` gives no permission at all.
- A new value in Parameter Store or Secrets Manager does not change a stack by itself.
- Conditions cannot look at resources.
- `validate-template` accepts misspelled properties.
- A stack policy denies everything that it does not allow, as soon as it exists.
- A bucket with files stops the deletion of a stack.
- An import does not check that your description is right.
- Export names cannot be reused within one account and Region.
- A custom resource that never answers can block a stack for an hour.
- The service role stays connected with the stack and is used for its deletion too.

### Reading a template in an interview

You may get a template and the question "What do you think?". Look in this order: What happens to data on delete and on replacement? Are there fixed names? Are there secrets? How wide are the policies? What differs between environments?

```yaml
Resources:
  Db:
    Type: AWS::RDS::DBInstance
    Properties:
      DBInstanceIdentifier: shop
      Engine: mysql
      DBInstanceClass: db.t4g.medium
      AllocatedStorage: "20"
      MasterUsername: root
      MasterUserPassword: Example-only-1
      PubliclyAccessible: true
```

A strong answer names the effects:

- The password is in Git and in the stored template. Use `ManageMasterUserPassword`.
- The database has a public address. Together with an open security group, everybody can try to sign in.
- The fixed identifier prevents a second stack, and it makes a replacement fail.
- No policies are written, so the reader does not know what happens to the data. Write `Snapshot` for both.
- There is no encryption setting, no backup time and no subnet group, so defaults decide.

Then say what you would change first. The password and the public access come before style.

### Exercise

Answer in two or three sentences each: What does a change set show, and what not? What happens when a stack update fails? How do two stacks share a value?

### Solution

A change set lists which resources would be added, changed, replaced or removed when I apply a new template. It compares templates and parameters. It does not see manual changes in its normal mode, and it does not guarantee that names, quotas and rights are fine.

CloudFormation returns the changed resources to their former settings, and the stack ends in `UPDATE_ROLLBACK_COMPLETE`. If going back fails too, I remove the reason and continue the rollback. Data is not restored.

One stack exports an output, and the other reads it with `ImportValue`. The export cannot change while it is in use. If I need more freedom, I write the value into Parameter Store, and lose this protection.

### Key points

- Learn the pairs, because most short questions compare two similar things.
- For each feature, know what it does not protect against.
- When you read a template, look first at data, secrets and access.
- Name the effect of a mistake, not only the rule.

### Questions

Question: Is CloudFormation declarative, and does the order in the file matter?
Answer: Yes, it is declarative. You describe the resources that should exist, and the service finds the steps. The order in the file has no meaning, because references and DependsOn define the dependencies.

Question: How does CloudFormation differ from Terraform?
Answer: CloudFormation is a managed AWS service that keeps the state itself and rolls back automatically after a failure. Terraform works with many platforms, compares with the real resources in each plan, and keeps a state file that you must store and lock. After a failed apply, Terraform leaves the partial result and does not roll back.

Question: Does a rollback guarantee that the system is as before?
Answer: No. It restores the settings of the resources in the stack. Rows in a database, messages in a queue and actions of your program are not undone, and deleted data does not come back. Resources outside the stack are not touched either.

Question: What are disadvantages of CloudFormation?
Answer: It covers mainly AWS, templates get long, and plain templates have few ways to reuse code. Updates can be slow, and a failed rollback needs manual work. A normal update also does not notice manual changes. The CDK, modules and smaller stacks reduce some of these problems.

## Scenario questions with full answers
Scenarios test your order of thinking: protect users and data, find the cause, repair, prevent. Say your steps aloud, and say what you would check before you act.

### Scenario: a stuck production stack

"Friday, 17:00. A deployment failed, and the stack is in `UPDATE_ROLLBACK_FAILED`. The team wants to release a fix. What do you do?"

"First I ask if users are affected. The state of the stack says nothing about that, so I check the application and the alarms. Then I read the events and look for the resource that could not go back. Say, a listener rule was deleted by hand. I create the missing rule again if that is possible, and run `continue-update-rollback`. If it is impossible, I skip only this resource, and I know that the template and reality now differ there. When the stack is in `UPDATE_ROLLBACK_COMPLETE`, I run drift detection, bring the template in line, and only then release the fix with a change set. On Monday I look in CloudTrail for who deleted the rule, and we talk about the rights for production."

The point that many candidates miss: skipping a resource repairs the state of the stack, not the resource.

### Scenario: an account that grew by hand

"You take over an account with 150 resources, made in the console. Bring it under CloudFormation."

"I do not write one template for everything. I list the resources and group them by system and by life: network, data, applications. I start with something harmless, such as log groups or queues, to learn the process. For a group, I use the IaC generator for a first template, clean it, set `DeletionPolicy: Retain` on everything, and import it. After the import I run drift detection until it is clean. Databases come later, after a snapshot. Some resources I would not import: servers that nobody can describe should be built new next to the old ones. At the end, people lose the right to change these resources in the console."

### Scenario: the slow giant

"One stack has 480 resources, and each update takes 40 minutes. How do you improve it?"

"I look at the events of the last updates to see where the time goes. Often it is a few slow resources, such as a content distribution or a service that waits for health checks. Then I look for cuts by rate of change. Data and network leave first, because they gain the most safety. I move resources with a stack refactoring, or with retain and import, one group at a time, with a check for drift before and after. The links between the parts are exports for stable IDs, and Parameter Store for values that change. I would not move everything at once, and I would stop when the daily part is small and fast."

### Scenario: the bill and the leftover

"After many test deployments, the bill grows, although the stacks are deleted."

"I suspect retained resources: database snapshots, volumes, buckets and log groups with `DeletionPolicy: Retain`. CloudFormation tags the resources that it creates with the stack name, so I search with the tag editor or the Config service for tags of stacks that no longer exist. I delete them after a check. Then I change the template: a condition cannot be used in `DeletionPolicy` directly without the language extension, so I either use the transform `AWS::LanguageExtensions` and pass the policy as a parameter, or I keep the data stack for tests separate and simple. A nightly job can delete old test stacks."

### Scenario: many teams

"Twenty teams should create their own infrastructure, and security wants control. Design it."

"Each team has its own accounts for test and production. StackSets bring the basics to all accounts: audit role, logging, budgets. Teams deploy through a pipeline with a service role that has a permissions boundary. Shared patterns, such as a service with a queue, come as versioned CDK constructs or modules, so the safe way is also the easy way. Guard rules run in the pipeline for fast answers and as hooks for enforcement. New rules start in warning mode. A small platform team owns these parts and measures how many deployments fail."

### Exercise

Answer aloud: "You must change the engine version of a production database in a CloudFormation stack from one major version to the next. How?"

### Solution

I first read the reference: is a new major `EngineVersion` an update in place or a replacement? For RDS it is an update with an interruption, and it needs `AllowMajorVersionUpgrade: true`. I check that the application and the extensions support the version.

I restore a snapshot of production into a test stack and do the upgrade there with the same template. That shows the time and problems. For production, I plan a window, take a manual snapshot, and create a change set. It must show `Modify` without replacement. I execute it and watch the application.

There is no simple way back: an RDS instance cannot return to an older major version. The way back is the snapshot in a new instance, with the loss of new data. If the business cannot accept the interruption, I would use a blue and green deployment of RDS and then bring the template in line.

### Key points

- Check the effect on users before you repair the stack.
- Take over old resources in small groups, and prove each step with drift detection.
- Split by rate of change, and stop when the daily part is small.
- Make the safe way the easy way, and add rules in warning mode first.

### Questions

Question: Someone proposes to delete and recreate a broken production stack because that is fastest. How do you answer?
Answer: Deleting removes everything without a retain policy, and new resources get new names and addresses, so clients break. I would repair the state with continue-update-rollback or an import. Recreating is acceptable only for a stack without data and without outside consumers, or for one that never finished its first creation.

Question: How do you test a CloudFormation change that you are unsure about?
Answer: I create a change set against production without executing it, and deploy the same template to a separate test stack. For risky data changes, I restore a snapshot in the test account first. Then I run real requests, because a green stack does not prove that the application works.

Question: Two teams change the same stack and keep undoing each other's work. What would you change?
Answer: The stack has two owners, so I split it along the owners, with an export or Parameter Store entry between the parts. Until then, only the pipeline may deploy, from one branch, with one deployment at a time. The parameter values belong in Git too.

Question: How do you handle an urgent manual fix during an incident?
Answer: The fix may be made by hand if it is faster, through a logged emergency role. In the same hour, somebody writes the change into the template and deploys it, so that the next update does not undo it. Drift detection afterwards proves that both agree.
