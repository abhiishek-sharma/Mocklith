---
title: Larger systems and extensions
level: advanced
---

## Splitting systems: exports, nested stacks and StackSets
One template with network, database and ten services works at first. After a year, each small change risks everything, updates take half an hour, and the limit of 500 resources comes near. You must split. The question is where, and how the parts find each other.

### Where to cut

Cut by two questions: how often does it change, and who owns it? A typical result has three layers. The **network** changes a few times a year. The **data** layer holds databases and buckets. The **applications** change daily. Lower layers never refer to higher ones.

### Exports and imports

One stack publishes a value, another reads it:

```yaml
# network stack
Outputs:
  VpcId:
    Value: !Ref Vpc
    Export:
      Name: !Sub "${AWS::StackName}-VpcId"
```

```yaml
# application stack
Parameters:
  NetworkStack:
    Type: String
Resources:
  AppGroup:
    Type: AWS::EC2::SecurityGroup
    Properties:
      GroupDescription: Application servers
      VpcId:
        Fn::ImportValue: !Sub "${NetworkStack}-VpcId"
```

An export name must be unique in one account and Region. Exports do not reach other Regions or accounts. CloudFormation protects the link: while a stack imports a value, you cannot change or remove the export. That is good for a network ID. It is painful for a value that must change, because you first have to remove the import from every consumer.

To change an imported value, add a second export with the new value, move the consumers one by one, and delete the old export at the end.

### A looser link: Parameter Store

The network stack can write the ID into an `AWS::SSM::Parameter`, and the application stack reads it with an SSM parameter type. Now each side can change alone. The price: nobody warns you if the value disappears, and consumers see a new value only at their next update.

| Link | Protected | Change is easy | Good for |
|---|---|---|---|
| Export and import | yes | no | IDs that almost never change |
| Parameter Store | no | yes | image IDs, addresses, values from other teams |
| Nested stack outputs | within one deployment | yes | parts of one system |

### Nested stacks

A **nested stack** is a resource of the type `AWS::CloudFormation::Stack` inside a parent template. The parent passes parameters and reads outputs with `!GetAtt Database.Outputs.Endpoint`.

```yaml
Resources:
  Database:
    Type: AWS::CloudFormation::Stack
    Properties:
      TemplateURL: ./database.yaml
      Parameters:
        Environment: !Ref Environment
```

A local path works only after `aws cloudformation package`, which uploads the files to a bucket and writes a new template with their addresses. All parts are updated and rolled back together. So nested stacks give reuse and get round the resource limit, but they do not give independence. Always operate on the parent, never on a child directly. For previews, create the change set with `--include-nested-stacks`.

### StackSets: one template in many places

A company has 40 accounts, and each needs the same audit role and alarm. A **StackSet** creates one stack, called a stack instance, in each account and Region that you name.

```bash
aws cloudformation create-stack-set --stack-set-name audit-role \
  --template-body file://audit-role.yaml \
  --capabilities CAPABILITY_NAMED_IAM \
  --permission-model SERVICE_MANAGED \
  --auto-deployment Enabled=true,RetainStacksOnAccountRemoval=false

aws cloudformation create-stack-instances \
  --stack-set-name audit-role --regions eu-central-1 \
  --deployment-targets OrganizationalUnitIds=ou-abcd-11112222 \
  --operation-preferences \
  MaxConcurrentPercentage=20,FailureTolerancePercentage=5
```

With `SERVICE_MANAGED`, AWS Organizations provides the needed roles, and new accounts in the unit get the stack automatically. With `SELF_MANAGED`, you create an administration role and an execution role yourself. The last options decide the speed: how many accounts at once, and after how many failures the operation stops. Start with a test unit. IAM is global, so one Region is enough for a role. With several Regions, its fixed name would clash.

### Exercise

An application stack imports the ID of a security group from the network stack. The group must be replaced. The update of the network stack fails with "Export NetworkProd-AppGroup cannot be updated as it is in use". Give the steps without an interruption.

### Solution

1. Add the new group to the network stack as a second resource, with a second export, and leave the old one.
2. Change the application stack so that it imports the new name, and deploy it. The servers get the new group.
3. Check that no stack uses the old export: `aws cloudformation list-imports --export-name NetworkProd-AppGroup`.
4. Remove the old group and its export.

This pattern of adding, moving and removing works for every shared value.

### Key points

- Split by rate of change and by owner, with data apart from daily work.
- Exports are protected and therefore hard to change.
- Parameter Store gives freedom without protection.
- Nested stacks are one unit of deployment.
- StackSets bring one template to many accounts and Regions, in controlled steps.

### Questions

Question: Compare exports with nested stacks.
Answer: Exports connect independent stacks with their own life, for example network and application. Nested stacks are parts of one parent that are updated and rolled back together. Use exports or Parameter Store across teams, and nested stacks to structure one system.

Question: Why can you not change an exported value that another stack imports?
Answer: CloudFormation guards the reference, because the importing stack would otherwise hold a value that no longer exists. Create a second export, move the consumers, then remove the old one.

Question: What is a StackSet for?
Answer: It deploys one template into many accounts and Regions from one place, for example security roles or logging. With AWS Organizations it can also cover new accounts automatically. Limits for concurrency and failures keep a bad change from reaching all accounts at once.

## Drift, imports and moving resources between stacks
At night, somebody opened a port by hand to end an incident. Nobody wrote it down. The template says one thing, and AWS does another. This difference is called **drift**.

### Why an update may not notice

In a normal update, CloudFormation compares the **new template** with the **last template**. It does not look at the real resource. This model shows the effect:

```python
last_template = {"port": 443, "source": "10.0.0.0/8"}
real = {"port": 443, "source": "0.0.0.0/0"}


def normal_update(new_template):
    changed = {key: value for key, value in new_template.items()
               if last_template.get(key) != value}
    return changed or "no changes"


print(normal_update({"port": 443, "source": "10.0.0.0/8"}))
print(normal_update({"port": 8443, "source": "10.0.0.0/8"}))
drift = {key: (want, real[key]) for key, want in last_template.items()
         if real[key] != want}
print("drift:", drift)
```

Output:
```text
no changes
{'port': 8443}
drift: {'source': ('10.0.0.0/8', '0.0.0.0/0')}
```

Deploying the same template again does not repair the open source range. CloudFormation answers that there is nothing to do.

### Finding and correcting drift

```bash
ID=$(aws cloudformation detect-stack-drift \
  --stack-name shop-prod --query StackDriftDetectionId --output text)
aws cloudformation describe-stack-drift-detection-status \
  --stack-drift-detection-id "$ID"
aws cloudformation describe-stack-resource-drifts \
  --stack-name shop-prod \
  --stack-resource-drift-status-filters MODIFIED DELETED
```

Detection runs in the background, so ask for its status first. It compares only properties that you set in the template, and only for types that support it. So "in sync" is a good sign and no proof. Some properties, such as passwords, cannot be compared at all.

Then decide. If the change was right, put it into the template. If it was wrong, set the resource back in its own service, or make CloudFormation do it by changing the property in two steps. Newer versions of the service can also create a change set that compares with the live state and returns drifted resources to the template. Run the detection on a schedule, and reduce the cause: people should have read access to production, and an emergency role that is logged.

### Importing existing resources

A resource that was made by hand can join a stack without being created again. You need its description in the template, with a `DeletionPolicy`, and its identifier.

```yaml
Resources:
  Invoices:
    Type: AWS::S3::Bucket
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Properties:
      BucketName: example-invoices-2024
```

```bash
aws cloudformation create-change-set \
  --stack-name billing --change-set-name import-invoices \
  --change-set-type IMPORT --template-body file://billing.yaml \
  --resources-to-import file://import.json
```

The file `import.json` connects the logical ID with the real name:

```json
[
  {
    "ResourceType": "AWS::S3::Bucket",
    "LogicalResourceId": "Invoices",
    "ResourceIdentifier": { "BucketName": "example-invoices-2024" }
  }
]
```

An import does not change the resource, and it does not check that your properties match. So run a drift detection right after it, and correct the template until nothing differs. Only then make real changes. An import can bring in only resources that no other stack owns. For many resources, the **IaC generator** scans the account and writes a first template that you then clean up.

### Moving a resource to another stack

The old way has three steps: set `DeletionPolicy: Retain` and deploy, remove the resource from the first stack, import it into the second. It is safe, because the real resource never changes.

The newer way is a **stack refactoring**. You give CloudFormation the new templates of both stacks and, where names change, a mapping from old to new logical IDs. It checks the plan, and then moves the ownership in one operation. It also helps when you only want to rename a logical ID. A refactoring may not change the resources themselves at the same time.

### Exercise

A stack was updated successfully yesterday. Today, drift detection says that a queue is `DELETED`. What happens if you deploy the unchanged template, and how do you get the queue back?

### Solution

An unchanged template gives "no changes", and the queue stays missing. A change of a queue property would fail, because the queue does not exist. One way is to remove the queue from the template, together with all references, deploy, then add it again. If many resources refer to it, create a queue with the same name by hand and run drift detection. The identifier of a queue is its URL, which depends on the name, so the stack finds it again. If the service offers a drift-aware change set for this type, that is the simplest way.

Then find out in CloudTrail who deleted it, because the messages are lost in every case.

### Key points

- A normal update compares two templates and does not see changes by hand.
- Drift detection covers only properties in the template and supported types.
- An import takes over a resource without changing it, and drift detection must follow.
- Move resources with Retain and import, or with a stack refactoring.

### Questions

Question: Somebody changed a security group by hand. Why does deploying the same template not repair it?
Answer: CloudFormation compares the new template with the previous one. They are equal, so it does nothing. You find the difference with drift detection and then correct either the template or the resource.

Question: How do you bring a manually created bucket under CloudFormation?
Answer: I describe it in a template with a DeletionPolicy and create a change set of type IMPORT with the logical ID and the bucket name. After executing it, I run drift detection and adjust the template until it matches. The bucket itself is not touched.

Question: How do you move a database from one stack to another without downtime?
Answer: I set DeletionPolicy to Retain, remove the database from the first stack and import it into the second. Or I use a stack refactoring that moves the ownership in one step. The real database is not changed, but I make a snapshot before I start.

## Custom resources, macros and hooks
Some things have no resource type: filling a table with first data, creating an entry in the system of another company, or emptying a bucket before its deletion. CloudFormation has several points where your own code can join.

### Custom resources

A **custom resource** is a resource whose work is done by your Lambda function.

```yaml
Resources:
  FirstData:
    Type: Custom::LoadCategories
    Properties:
      ServiceToken: !GetAtt Loader.Arn
      ServiceTimeout: "120"
      TableName: !Ref Categories
      Items: [books, games, tools]
```

`ServiceToken` is the function to call. The other properties are its input. CloudFormation sends an event for `Create`, `Update` and `Delete`, and then **waits**. The function must send an answer with an HTTP request to the address in `ResponseURL`. If it crashes before that, the stack waits until the timeout, by default one hour. That is the most famous problem with custom resources. So catch every error, answer in every case, and set `ServiceTimeout` to a short time.

```python
import json


def load(properties):
    items = properties["Items"]
    if not items:
        raise ValueError("Items is empty")
    return f"{properties['TableName']}-first-data", {"Count": len(items)}


def handler(event, send):
    physical_id = event.get("PhysicalResourceId", "not-created")
    answer = {"Status": "SUCCESS", "Data": {}}
    try:
        if event["RequestType"] in ("Create", "Update"):
            physical_id, answer["Data"] = load(event["ResourceProperties"])
    except Exception as error:
        answer = {"Status": "FAILED", "Reason": str(error)}
    answer |= {"PhysicalResourceId": physical_id}
    answer |= {key: event[key] for key in
               ("StackId", "RequestId", "LogicalResourceId")}
    send(event["ResponseURL"], json.dumps(answer))


def show(url, body):
    fields = json.loads(body)
    print(fields["Status"], fields["PhysicalResourceId"],
          fields.get("Data", fields.get("Reason")))


base = {"StackId": "s", "RequestId": "r", "LogicalResourceId": "FirstData",
        "ResponseURL": "https://example.com/answer"}
handler(base | {"RequestType": "Create", "ResourceProperties":
                {"TableName": "categories", "Items": ["books", "games"]}},
        show)
handler(base | {"RequestType": "Create", "ResourceProperties":
                {"TableName": "categories", "Items": []}}, show)
```

Output:
```text
SUCCESS categories-first-data {'Count': 2}
FAILED not-created Items is empty
```

In the real function, `send` makes an HTTP PUT request. Values in `Data` can be read with `!GetAtt FirstData.Count`.

The **physical ID** has a meaning. If an `Update` returns a different ID than before, CloudFormation takes it for a replacement and sends a `Delete` for the old ID. So return the same ID as long as it is the same thing. A `Delete` event must also succeed when the thing does not exist, for example after a failed creation.

### Private resource types and modules

The **CloudFormation registry** holds resource types from AWS, from other companies and your own. A private type is more work than a custom resource, but it supports drift detection, change sets and imports. A **module** is a package of several resources with sensible settings that others use like one resource type.

### Macros and transforms

A **macro** is a Lambda function that receives the template and returns a changed one, before anything is created. You name it in `Transform`. `AWS::LanguageExtensions` and `AWS::Serverless-2016-10-31` are macros that AWS runs. In a change set, you see the finished template with `get-template --template-stage Processed`. Write your own macro only for a strong reason. A reader sees one template, and another one is executed.

### Hooks: rules that cannot be skipped

A **hook** checks resources before CloudFormation creates, updates or deletes them. A rule can be written in the small language of **CloudFormation Guard** or as a Lambda function.

```text
let buckets = Resources.*[ Type == 'AWS::S3::Bucket' ]

rule buckets_keep_versions when %buckets !empty {
  %buckets.Properties.VersioningConfiguration.Status == 'Enabled'
    << Buckets must have versioning switched on >>
}
```

In the mode `FAIL`, the hook stops the operation. In the mode `WARN`, it only reports. Start with `WARN`, look at what would fail, inform the teams, then switch. The same rules can run earlier in the pipeline with `cfn-guard validate`, where developers get the answer in seconds.

### Which one to take

| Need | Use |
|---|---|
| One small action in one stack | custom resource |
| A reusable new kind of resource | private resource type |
| Several known resources as a package | module, or a CDK construct |
| Shorter syntax | macro, with care |
| Company rules | hook and Guard rules |

### Exercise

A custom resource creates a user in another system. Its function returns the current time as the physical ID in every answer. After each update of the stack, the user is missing. Explain it.

### Solution

An update answers with a new physical ID. CloudFormation thinks that the function replaced the resource and sends a `Delete` event for the old ID in the cleanup phase. The function handles `Delete` by removing the user, whose name is still the same. So the update first changes the user and then deletes it. Use a stable ID, such as the user name. Then the ID changes only when the name changes, and deleting the old user is right.

### Key points

- A custom resource must always answer, also after an error, or the stack waits.
- The physical ID must stay the same while the resource is the same.
- Delete must succeed when there is nothing to delete.
- Macros rewrite templates before the deployment, and hooks check resources before each action.

### Questions

Question: A stack hangs in CREATE_IN_PROGRESS on a custom resource. What is the usual reason?
Answer: The Lambda function did not send its answer to the ResponseURL, because it crashed, timed out or has no network path. CloudFormation waits until the service timeout. I look at the logs of the function, catch all errors in it, and set a short ServiceTimeout.

Question: What is the role of PhysicalResourceId in a custom resource?
Answer: It identifies the thing that the function manages. If an update returns a different ID, CloudFormation treats this as a replacement and sends a Delete for the old ID. Returning a random value therefore deletes resources by accident.

Question: How do you make sure that no team creates an unencrypted database with CloudFormation?
Answer: With a hook that runs a Guard rule or a Lambda function before the resource is created and fails the operation. I run the same rule in the pipeline for fast answers, and begin in warning mode to see the effect.

## SAM and the CDK on top of CloudFormation
A Lambda function with an API, a role and permissions needs about a hundred lines of plain template. Two tools from AWS write most of it for you. Both end in CloudFormation, so everything you learned about stacks still applies.

### SAM: short forms for serverless applications

The **Serverless Application Model** adds a transform with a few short resource types.

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Transform: AWS::Serverless-2016-10-31
Resources:
  Notes:
    Type: AWS::Serverless::SimpleTable
  SaveNote:
    Type: AWS::Serverless::Function
    Properties:
      CodeUri: src/
      Handler: app.save
      Runtime: python3.13
      Environment:
        Variables:
          TABLE: !Ref Notes
      Policies:
        - DynamoDBCrudPolicy:
            TableName: !Ref Notes
      Events:
        Save:
          Type: HttpApi
          Properties:
            Path: /notes
            Method: post
```

The transform expands this to a function, a role with a narrow policy, an API, a route and the permission to call the function. You can mix short types with normal ones in the same file.

```bash
sam build
sam local invoke SaveNote --event events/save.json
sam deploy --guided
sam logs --stack-name notes-test --name SaveNote --tail
```

`sam build` collects the dependencies. `sam local invoke` runs the function in a container on your machine. `sam deploy` packages, uploads and creates a change set. With `--guided`, it asks for the settings once and saves them in `samconfig.toml`.

### CDK: a program that writes templates

With the **Cloud Development Kit** you describe resources as objects in TypeScript, Python, Java, C# or Go. The program runs on your machine and produces a template. This step is called **synthesis**.

```typescript
import { App, RemovalPolicy, Stack } from "aws-cdk-lib";
import { AttributeType, TableV2 } from "aws-cdk-lib/aws-dynamodb";
import { Code, Function, Runtime } from "aws-cdk-lib/aws-lambda";

const app = new App();
const stack = new Stack(app, "NotesTest");

const notes = new TableV2(stack, "Notes", {
  partitionKey: { name: "id", type: AttributeType.STRING },
  removalPolicy: RemovalPolicy.RETAIN,
});
const save = new Function(stack, "SaveNote", {
  runtime: Runtime.PYTHON_3_13,
  handler: "app.save",
  code: Code.fromAsset("src"),
  environment: { TABLE: notes.tableName },
});
notes.grantReadWriteData(save);
```

The building blocks are **constructs**, and they have three levels. Level 1 (names with `Cfn`, such as `CfnTable`) is one to one the CloudFormation type. Level 2, as above, has good defaults and methods. `grantReadWriteData` writes the correct policy. Level 3 combines several resources to a pattern.

```bash
npx cdk bootstrap aws://123456789012/eu-central-1
npx cdk synth
npx cdk diff
npx cdk deploy
```

`bootstrap` runs once for each account and Region. It creates a stack with a bucket, a container registry and roles that the CDK needs. `synth` writes the template to the folder `cdk.out`. `diff` compares with the deployed stack.

### Traps of the CDK

- The logical ID comes from the path of construct IDs, plus a hash. If you rename `"Notes"` or move it into another construct, the ID changes, and the table is replaced. Check `cdk diff` after each cleanup of the code.
- Values such as `notes.tableName` do not exist during synthesis. The program holds a **token**, a placeholder text. So `if (notes.tableName === "x")` makes no sense. Decisions must depend on your own inputs.
- Lookups, for example of an existing network, are saved in `cdk.context.json`. Commit this file, or the result may differ on the next machine.
- Small code can create many resources. Read the synthesized template before you deploy a new pattern.
- A bucket or table with the default removal policy is often kept after `cdk destroy`. State the policy that you want.

### Testing a CDK program

The module `aws-cdk-lib/assertions` checks the synthesized template in a normal unit test: `Template.fromStack(stack).hasResourceProperties(...)`. Test the rules that matter, such as encryption, and not every line.

### Choosing

| Situation | Choice |
|---|---|
| Few resources, readers from many teams | plain template |
| Functions with APIs and queues | SAM |
| Many similar parts, developers who know a language | CDK |
| Company rules in reusable parts | CDK constructs |

### Exercise

After moving the table into a new construct class called `Storage`, `cdk diff` shows one table to destroy and one to create. The table is in production. What do you do?

### Solution

Do not deploy. The path changed from `Notes` to `Storage/Notes`, so the logical ID is different. Find the old ID in the present template with `aws cloudformation get-template` and set it on the level 1 construct:

```typescript
const cfnTable = this.notes.node.defaultChild as CfnGlobalTable;
cfnTable.overrideLogicalId("Notes12AB34CD");
```

`TableV2` creates a CloudFormation type called `AWS::DynamoDB::GlobalTable`, so its level 1 class is `CfnGlobalTable`. Run `cdk diff` again. It must show no change for the table. A stack refactoring is another way when many resources move.

### Key points

- SAM is a transform with short types, and the CDK is a program that writes a template.
- Both deploy normal stacks, so change sets, rollback and replacement stay the same.
- In the CDK, the construct path defines the logical ID, so moving code can replace resources.
- Tokens are placeholders during synthesis and cannot be compared or used in conditions.

### Questions

Question: What does cdk synth do?
Answer: It runs your program and writes the resulting CloudFormation templates and asset information to cdk.out. Nothing is created in AWS. It is useful for review, for tests and to see which resources a construct really makes.

Question: Why can a harmless refactoring of CDK code delete a database?
Answer: The logical ID is calculated from the construct path. Moving or renaming a construct gives a new ID, so CloudFormation creates a new database and removes the old one. I check cdk diff, keep the ID with overrideLogicalId or a refactoring, and set the removal policy to retain.

Question: When would you choose SAM and not the CDK?
Answer: When the system is a set of functions with APIs, queues and tables, and the team is comfortable with YAML. SAM keeps the template short and can run functions locally. The CDK is better when you want to build and share abstractions in a programming language.

Question: What is a token in the CDK?
Answer: A placeholder for a value that is known only during the deployment, such as a generated name. You can pass it to other constructs, and it becomes a Ref or GetAtt in the template. You cannot branch on it or cut the text apart.
