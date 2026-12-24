---
title: Delivery and a complete project
level: advanced
---

## Checking templates and a delivery pipeline
A typing mistake in a template can cost twenty minutes: the deployment starts, fails late and rolls back. Good teams find most mistakes in seconds, before AWS sees the template.

### Checks from fast to slow

| Check | Finds | Needs AWS |
|---|---|---|
| `cfn-lint` | wrong properties, types, references | no |
| `cfn-guard` | broken company rules | no |
| `validate-template` | invalid structure | yes |
| change set | the effect on this stack | yes |
| test stack | what the services really accept | yes |

```bash
cfn-lint templates/*.yaml
cfn-guard validate --data templates --rules rules
aws cloudformation validate-template \
  --template-body file://templates/app.yaml
```

`validate-template` checks less than its name says. It accepts a template with a misspelled property, because it looks only at the structure. `cfn-lint` knows the schema of each resource type and tells you the line.

### Tests of your own

Some rules belong to one project. JSON templates, or the output of the CDK, are easy to test with a few lines of code:

```python
template = {
    "Resources": {
        "Orders": {"Type": "AWS::DynamoDB::Table",
                   "DeletionPolicy": "Retain"},
        "Reports": {"Type": "AWS::S3::Bucket",
                    "DeletionPolicy": "Retain",
                    "UpdateReplacePolicy": "Retain"},
        "Jobs": {"Type": "AWS::SQS::Queue"},
    }
}
KEEP = {"AWS::DynamoDB::Table", "AWS::S3::Bucket", "AWS::RDS::DBInstance"}


def unprotected(template):
    for name, resource in template["Resources"].items():
        if resource["Type"] in KEEP:
            for policy in ("DeletionPolicy", "UpdateReplacePolicy"):
                if resource.get(policy) not in ("Retain", "Snapshot"):
                    yield f"{name} has no safe {policy}"


print(list(unprotected(template)))
```

Output:
```text
['Orders has no safe UpdateReplacePolicy']
```

### The pipeline

1. **On a pull request:** lint, rules and unit tests. Then a change set against the test stack, whose list of changes is added to the pull request as a comment.
2. **After the merge:** deploy to test, and run a few real requests.
3. **For production:** create a change set and stop. A person reads it and approves.
4. **Execute exactly this change set**, wait for the end, and run the same requests.

```bash
set -euo pipefail
STACK=shop-prod
NAME="release-$GIT_COMMIT"

aws cloudformation create-change-set --stack-name "$STACK" \
  --change-set-name "$NAME" --template-body file://app.yaml \
  --parameters file://prod.json --capabilities CAPABILITY_IAM
aws cloudformation wait change-set-create-complete \
  --stack-name "$STACK" --change-set-name "$NAME"
```

After the approval, a second job runs `execute-change-set` and `wait stack-update-complete`. If the template has no changes, the creation of the change set ends with the state `FAILED` and a reason such as "didn't contain changes". The pipeline must treat that as success. The command `deploy` has the option `--no-fail-on-empty-changeset` for this.

### Who may do what

The pipeline signs in with a short-lived role through OpenID Connect, not with stored keys. This role may use CloudFormation and pass one service role. The service role has the rights for the resources. Developers can read production stacks but not change them. Deployments of the same stack must not run at the same time. CloudFormation refuses the second one anyway, but the pipeline should wait and not fail.

### Going back

To undo a release, deploy the last good version of the template with its parameters. That is a normal update forward, so make a change set for it too. It works well when data and application are separate stacks. Parameters matter: an image tag that somebody typed by hand is not in Git, and you cannot return to it. So keep the parameter files in the repository.

### CloudFormation can also follow Git

With **Git sync**, a stack is connected with a branch and a file. CloudFormation itself watches the branch and updates the stack after a merge. This is simple and good for small teams. A pipeline gives you more control over tests and approvals.

### Exercise

Your pipeline runs `aws cloudformation deploy` directly on production after each merge. A property change replaced a cache at midday. Describe the smallest change to the pipeline that would have prevented it.

### Solution

Split the last step in two. The first job runs `deploy` with `--no-execute-changeset`, reads the change set with `describe-change-set` and fails or asks for an approval when any change has `Replacement` equal to `True` or `Conditional`, or `Action` equal to `Remove`. The second job executes the same change set. Harmless changes still go through without waiting, and dangerous ones get a pair of eyes. A stack policy that denies `Update:Replace` for the cache is a second safety net.

### Key points

- cfn-lint finds more than validate-template and needs no account.
- Review the change set and execute exactly that one.
- An empty change set is a success, not an error.
- Going back means deploying the old template and the old parameters.

### Questions

Question: What does aws cloudformation validate-template check?
Answer: Only that the template is well formed and that references and functions are structurally valid. It does not check property names of resources, permissions, quotas or names. cfn-lint checks the schemas, and a change set or a test stack shows the rest.

Question: How do you design a safe pipeline for a production stack?
Answer: Lint and policy rules on each pull request, a deployment to a test stack with real requests, then a change set for production that a person approves. The pipeline executes this exact change set through a limited role and checks the service afterwards. Alarms can trigger a rollback.

Question: How do you roll back a CloudFormation release that was successful but wrong?
Answer: I deploy the previous template with the previous parameters from Git, again with a change set. This works for settings and code references, not for changed data. For database changes I plan steps that work with both the old and the new version.

## Project: an order intake with two stacks
You build a small system that takes orders. An HTTP API puts each order into a queue. A function reads the queue and stores the order in a table. Failed messages go to a second queue, and an alarm reports them. The data has its own stack, so that daily work cannot harm it.

```text
templates/
  data.yaml      table, changes seldom
  app.yaml       queues, function, API, alarm
params/
  test.json
  prod.json
deploy.sh
```

### Step 1: the data stack

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Description: Data of the order intake
Resources:
  Orders:
    Type: AWS::DynamoDB::Table
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Properties:
      BillingMode: PAY_PER_REQUEST
      AttributeDefinitions:
        - { AttributeName: id, AttributeType: S }
      KeySchema:
        - { AttributeName: id, KeyType: HASH }
      PointInTimeRecoverySpecification:
        PointInTimeRecoveryEnabled: true
Outputs:
  TableName:
    Value: !Ref Orders
    Export:
      Name: !Sub "${AWS::StackName}-TableName"
  TableArn:
    Value: !GetAtt Orders.Arn
    Export:
      Name: !Sub "${AWS::StackName}-TableArn"
```

No fixed table name, two protection policies, and backups to any second. The exports are protected as long as the application uses them, which is what you want for a table.

### Step 2: queues and the worker

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Transform: AWS::Serverless-2016-10-31
Parameters:
  DataStack: { Type: String }
  AlarmEmail: { Type: String }
Resources:
  FailedOrders:
    Type: AWS::SQS::Queue
    Properties:
      MessageRetentionPeriod: 1209600
  IncomingOrders:
    Type: AWS::SQS::Queue
    Properties:
      VisibilityTimeout: 180
      RedrivePolicy:
        deadLetterTargetArn: !GetAtt FailedOrders.Arn
        maxReceiveCount: 4
  Worker:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: ../src/
      Handler: worker.handler
      Runtime: python3.13
      Timeout: 30
      Environment:
        Variables:
          TABLE_NAME:
            Fn::ImportValue: !Sub "${DataStack}-TableName"
      Policies:
        - Version: "2012-10-17"
          Statement:
            - Effect: Allow
              Action: dynamodb:PutItem
              Resource:
                Fn::ImportValue: !Sub "${DataStack}-TableArn"
      Events:
        Orders:
          Type: SQS
          Properties:
            Queue: !GetAtt IncomingOrders.Arn
            BatchSize: 10
            FunctionResponseTypes: [ReportBatchItemFailures]
```

The visibility timeout is six times the timeout of the function, so a message does not appear again while it is still in work. The function may only write items, not read or delete. SAM adds the rights for reading the queue.

### Step 3: the worker code

```python
import json


def handler(event, context=None, save=None):
    failed = []
    for record in event["Records"]:
        try:
            order = json.loads(record["body"])
            save({"id": order["id"], "total": order["total"]})
        except (ValueError, KeyError) as error:
            print("bad order", record["messageId"], type(error).__name__)
            failed.append({"itemIdentifier": record["messageId"]})
    return {"batchItemFailures": failed}


stored = {}
event = {"Records": [
    {"messageId": "m1", "body": '{"id": "a1", "total": 40}'},
    {"messageId": "m2", "body": '{"id": "a2"}'},
    {"messageId": "m3", "body": '{"id": "a1", "total": 40}'},
]}
result = handler(event, save=lambda item: stored.update({item["id"]: item}))
print(result)
print(stored)
```

Output:
```text
bad order m2 KeyError
{'batchItemFailures': [{'itemIdentifier': 'm2'}]}
{'a1': {'id': 'a1', 'total': 40}}
```

Only the bad message returns to the queue. After four tries, it goes to `FailedOrders`. The same order twice gives one entry, because the ID is the key. In AWS, `save` is `table.put_item`.

### Step 4: API and alarm

```yaml
  Topic:
    Type: AWS::SNS::Topic
    Properties:
      Subscription:
        - { Protocol: email, Endpoint: !Ref AlarmEmail }
  FailedAlarm:
    Type: AWS::CloudWatch::Alarm
    Properties:
      AlarmDescription: Orders wait in the failed queue
      Namespace: AWS/SQS
      MetricName: ApproximateNumberOfMessagesVisible
      Dimensions:
        - Name: QueueName
          Value: !GetAtt FailedOrders.QueueName
      Statistic: Maximum
      Period: 60
      EvaluationPeriods: 1
      Threshold: 0
      ComparisonOperator: GreaterThanThreshold
      TreatMissingData: notBreaching
      AlarmActions: [!Ref Topic]
```

The API is a second function with an `HttpApi` event for `POST /orders`. It checks the input and sends a message to `IncomingOrders`. Give it the ready policy `SQSSendMessagePolicy` with the name of the queue.

### Step 5: the script

```bash
#!/usr/bin/env bash
set -euo pipefail
ENVIRONMENT="$1"
DATA="orders-data-$ENVIRONMENT"

aws cloudformation deploy --stack-name "$DATA" \
  --template-file templates/data.yaml --no-fail-on-empty-changeset
aws cloudformation update-termination-protection \
  --stack-name "$DATA" --enable-termination-protection

sam build --template templates/app.yaml
sam deploy --stack-name "orders-app-$ENVIRONMENT" \
  --resolve-s3 --capabilities CAPABILITY_IAM \
  --no-fail-on-empty-changeset \
  --parameter-overrides DataStack="$DATA" \
  AlarmEmail="$ALARM_EMAIL"
```

### Step 6: test the bad cases

- Send a broken message and wait for the alarm mail.
- Delete the application stack and deploy it again. The table keeps its entries.
- Try to delete the data stack. Termination protection refuses.
- Change the `HASH` key in a branch, create a change set only, and find `Replacement: True`.

### Exercise

The team wants to rename the export `TableName`. What happens when they try, and what is the way?

### Solution

The update of the data stack fails, because the application stack imports the export. The stack rolls back and nothing breaks. The way: add a new export with the new name and the same value, change the application stack to import it, deploy the application, and then remove the old export from the data stack.

### Key points

- Data and application have separate stacks with a protected link.
- Each part has a narrow role, and failed work goes to a place that raises an alarm.
- Repeated messages are harmless when the key makes the write idempotent.
- Test the protections, not only the working path.

### Questions

Question: Why does this design put the table into its own stack?
Answer: The table has a longer life than the code. Daily updates, failed rollbacks or a deleted application stack cannot reach it. It can also have stricter protection and different people who may change it.

Question: Why is the visibility timeout of the queue longer than the timeout of the function?
Answer: While a function works on a message, the message is hidden. If it becomes visible too early, a second function processes it at the same time. A value of several times the function timeout also leaves room for retries.

Question: How would you add a second environment to this project?
Answer: Run the same script with another name. All names are generated or contain the environment, so nothing clashes. Better still, use a separate AWS account for production, so that a mistake in test cannot reach it.
