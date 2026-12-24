---
title: Templates and first stacks
level: basic
---

## What CloudFormation does and your first stack
You create a bucket, a queue and a database in the AWS console. A month later the test account needs the same things. You click again, forget one setting, and the two accounts are different. Nobody can see what is different or why.

**CloudFormation** is the AWS service that creates resources from a text file. The file is a **template**, written in YAML or JSON. It lists the resources that should exist and their settings. CloudFormation reads it and makes a **stack**: the group of real resources that belong to this template. The service runs inside AWS, so there is nothing to install except the AWS command line tool, and nothing to store except your template.

### A template with one resource

```yaml
AWSTemplateFormatVersion: "2010-09-09"
Description: A bucket for uploaded files

Resources:
  Uploads:
    Type: AWS::S3::Bucket
    Properties:
      VersioningConfiguration:
        Status: Enabled
```

- `AWSTemplateFormatVersion` is the version of the template language. There is only this one value, and it has nothing to do with the age of your file.
- `Resources` is the only section that a template must have.
- `Uploads` is a name that you choose. It identifies the resource inside the template.
- `Type` says what to create, in the form `AWS::Service::Kind`.
- `Properties` are the settings. Each type has its own list of properties in the reference.

### Creating, changing and deleting

```bash
aws cloudformation deploy \
  --stack-name files-test --template-file files.yaml

aws cloudformation describe-stack-resources \
  --stack-name files-test --output table

aws cloudformation delete-stack --stack-name files-test
aws cloudformation wait stack-delete-complete --stack-name files-test
```

`deploy` creates the stack if it does not exist and updates it if it does. So the same command works in every situation, which is good for scripts. The second command lists the real resources. `delete-stack` removes all of them. It returns at once, while the work goes on in AWS, so `wait` holds the shell until the end.

To change something, edit the file and run `deploy` again. CloudFormation compares the new template with the one that it stored for this stack, and touches only the resources that differ.

> `delete-stack` really deletes. A bucket that still holds files stops the deletion with an error, but an empty queue, a log group or a DynamoDB table is gone. A later lesson shows how to protect data.

### You describe the result, not the steps

A script says "create this, then create that". A template says "this should exist". CloudFormation finds the steps: what to create, what to change, what to remove, and in which order. If you remove a resource from the template, the next update deletes it. If a step fails, the service goes back to the state before.

This has a consequence for daily work. The template is the record of the truth. If somebody changes the bucket by hand in the console, the template no longer describes it. The next update may undo the change, fail, or not notice. So agree in your team: resources in a stack are changed through the template only.

### Whose rights are used

CloudFormation creates resources with **your** permissions, unless you give it a role of its own. If you may not create buckets, your stack cannot either, and the event list shows an `AccessDenied` error. The same is true for deleting.

### When to use something else

CloudFormation fits when almost everything is in AWS and you want no state file and no extra tool. Terraform fits better when one project spans several platforms. For a single experiment that you delete the same day, the console is fine.

### Exercise

Extend the template with an SQS queue called `Jobs` that keeps messages for four days. The type is `AWS::SQS::Queue`, and the property is `MessageRetentionPeriod` in seconds. Which command brings the change to the stack `files-test`, and what happens to the bucket?

### Solution

```yaml
Resources:
  Uploads:
    Type: AWS::S3::Bucket
    Properties:
      VersioningConfiguration:
        Status: Enabled
  Jobs:
    Type: AWS::SQS::Queue
    Properties:
      MessageRetentionPeriod: 345600
```

Run the same `deploy` command again. Four days are 4 x 86400 = 345600 seconds. The bucket is unchanged in the template, so CloudFormation does not touch it and creates only the queue.

### Key points

- A template describes resources, and a stack is the group of real resources made from it.
- Updating means editing the template and deploying it again.
- Removing a resource from the template deletes the resource.
- Changes by hand make the template untrue.

### Questions

Question: What is the difference between a template and a stack?
Answer: A template is a text file that describes resources. A stack is one real group of resources that CloudFormation created from a template and manages together. One template can produce many stacks, for example one for test and one for production.

Question: What happens to a resource when you delete it from the template and update the stack?
Answer: CloudFormation deletes the real resource, because the template says that it should no longer exist. An exception is a resource with a deletion policy such as Retain, which leaves the stack but stays in the account.

Question: Why is a CloudFormation template better than a shell script with AWS CLI commands?
Answer: The script lists steps and usually fails or makes duplicates when it runs twice. The template describes the result, so CloudFormation finds the needed changes and their order, rolls back after an error, and can remove everything as one unit.

## Template sections, logical IDs and physical IDs
The first template had one resource. Real templates have several sections, and most confusing error messages mix up two kinds of names. This lesson gives you the map.

### The sections

| Section | Purpose |
|---|---|
| `Description` | one text about the template |
| `Parameters` | inputs for each stack |
| `Mappings` | fixed lookup tables |
| `Conditions` | true or false values that switch parts on |
| `Transform` | macros that rewrite the template, such as SAM |
| `Resources` | the resources, always needed |
| `Outputs` | values to show or to share |
| `Metadata` | extra data for tools, not for resources |
| `Rules` | checks of parameter combinations |

The order of the sections has no meaning. A common order is the one in the table, because readers meet inputs before their use.

### Two names for each resource

The **logical ID** is the name in your template, such as `Uploads`. It may hold only letters and digits and must be unique in the template. The **physical ID** is the real name or identifier in AWS, such as `files-test-uploads-1x2y3z4a5b6c`.

If you do not give a name in the properties, CloudFormation makes one from the stack name, the logical ID and random characters. That has two advantages. The same template can be used twice in one account without a clash. And when a resource must be replaced, the new one can be created while the old one still exists. So set names such as `BucketName` or `QueueName` only when people or other systems really need a fixed one.

The logical ID is the identity. If you rename `Uploads` to `UploadBucket`, CloudFormation sees one resource that disappeared and one that is new. It creates an empty bucket and tries to delete the old one.

### Attributes beside Properties

Some keys belong to CloudFormation and not to the resource. They stand on the same level as `Type`:

```yaml
Resources:
  AppLogs:
    Type: AWS::Logs::LogGroup
    DeletionPolicy: Retain
    UpdateReplacePolicy: Retain
    Metadata:
      Owner: shop-team
    Properties:
      RetentionInDays: 30
```

`DependsOn`, `Condition`, `CreationPolicy` and `UpdatePolicy` stand there too. A frequent mistake is to indent `DeletionPolicy` under `Properties`. Then the resource type rejects it as an unknown property.

### YAML details that matter

YAML has a short form for functions: `!Ref Uploads` is the same as `Ref: Uploads`, and `!GetAtt Uploads.Arn` is the same as `Fn::GetAtt: [Uploads, Arn]`. The short form cannot be put directly inside another short form on one line in some cases, for example `!Base64 !Sub ...`. Then write one of them in the long form.

Quote values that YAML could misread. The version `"2010-09-09"` would become a date, an account number such as `"012345678901"` would lose its leading zero, and `"3306"` for a parameter default is safer as text. Policies are written as YAML too, and their own version `"2012-10-17"` needs quotes for the same reason.

### Pseudo parameters

Some values are always available without a declaration:

| Name | Value |
|---|---|
| `AWS::AccountId` | number of the account |
| `AWS::Region` | Region of the stack |
| `AWS::StackName` | name of the stack |
| `AWS::StackId` | full identifier (ARN) of the stack |
| `AWS::Partition` | `aws`, or another value in special Regions |
| `AWS::URLSuffix` | domain of the service, normally `amazonaws.com` |
| `AWS::NoValue` | removes a property, used with conditions |

Use `AWS::Partition` in hand-written ARNs, so that the template also works in the partitions for China and for governments.

### Limits

A template can define up to 500 resources, 200 parameters and 200 outputs. Sent directly in a command, it may have 51,200 bytes. From an S3 bucket, it may have 1 MB. The `deploy` command uploads the file for you when you add `--s3-bucket`.

### Exercise

A colleague gets the error "Encountered unsupported property DeletionPolicy" for this piece. Another says that the bucket name will cause trouble later. Correct both.

```yaml
Resources:
  Reports:
    Type: AWS::S3::Bucket
    Properties:
      BucketName: reports
      DeletionPolicy: Retain
```

### Solution

```yaml
Resources:
  Reports:
    Type: AWS::S3::Bucket
    DeletionPolicy: Retain
```

`DeletionPolicy` is an attribute of CloudFormation, so it belongs beside `Type`. Bucket names must be unique among all customers of a partition, so `reports` is surely taken. Without `BucketName`, CloudFormation generates a free name, and several stacks can use the template.

### Key points

- Only Resources is required, and the order of the sections does not matter.
- The logical ID is the identity in the template, and the physical ID is the real name.
- Renaming a logical ID means a new resource and the deletion of the old one.
- Let CloudFormation generate names unless a fixed name is really needed.

### Questions

Question: What is the difference between a logical ID and a physical ID?
Answer: The logical ID is the name of a resource inside the template, and CloudFormation uses it as the identity. The physical ID is the real name or identifier in AWS, for example the bucket name. You use the logical ID with Ref and GetAtt, and the physical ID in the console or CLI.

Question: Why do many teams avoid setting explicit names such as BucketName or RoleName?
Answer: A fixed name can exist only once, so the template cannot be deployed twice in one account. A replacement also fails, because the new resource needs the name while the old one still has it. Generated names avoid both problems.

Question: You renamed a logical ID to make the template easier to read. What does the next update do?
Answer: It creates a new resource under the new ID and deletes the old one. For a queue or a database, data is lost. Keep the old ID, or use a stack refactoring that maps the old ID to the new one.

## Parameters, mappings and conditions
The template for production should be the same file as the template for test. Otherwise you test one thing and run another. But production needs a bigger database, longer log storage and a standby copy. Parameters, mappings and conditions carry these differences.

### Parameters

A **parameter** is an input that each stack sets for itself.

```yaml
Parameters:
  Environment:
    Type: String
    AllowedValues: [test, prod]
    Default: test
  LogDays:
    Type: Number
    Default: 14
    MinValue: 1
    Description: Days to keep the logs
  AppSubnets:
    Type: List<AWS::EC2::Subnet::Id>
```

Rules such as `AllowedValues`, `AllowedPattern`, `MinLength`, `MaxLength`, `MinValue` and `MaxValue` stop a wrong value before anything is created. The type of `AppSubnets` is an **AWS-specific type**: CloudFormation checks that these subnets exist in the account. In the console, it also shows a list to choose from.

```bash
aws cloudformation deploy \
  --stack-name shop-prod --template-file shop.yaml \
  --parameter-overrides Environment=prod LogDays=90
```

With `deploy`, a parameter that you do not name keeps the value of the last deployment. That is convenient, but the value is then stored only in the stack. Most teams keep a parameter file for each environment in Git and always pass the whole file.

### Values from Parameter Store

A parameter can hold the name of an entry in Systems Manager Parameter Store. CloudFormation reads the entry at each create or update.

```yaml
Parameters:
  ImageId:
    Type: AWS::SSM::Parameter::Value<AWS::EC2::Image::Id>
    Default: /shop/images/web/current
```

This is a good way to hand over an image ID or the address of another system. Remember the timing: a new value in Parameter Store has no effect until somebody updates the stack.

### Mappings

A **mapping** is a fixed table in the template with two levels of keys. Use it for values that you know in advance and that depend on one key, such as the environment or the Region.

```yaml
Mappings:
  Sizes:
    test:
      Instance: db.t4g.small
      Storage: "20"
    prod:
      Instance: db.r7g.large
      Storage: "200"

Resources:
  OrdersDb:
    Type: AWS::RDS::DBInstance
    Properties:
      Engine: postgres
      DBInstanceClass:
        !FindInMap [Sizes, !Ref Environment, Instance]
      AllocatedStorage:
        !FindInMap [Sizes, !Ref Environment, Storage]
      MasterUsername: shop
      ManageMasterUserPassword: true
```

Now one parameter, `Environment`, decides many values, and nobody can combine them wrongly. If each value were a parameter, a person could start production with the storage of the test system.

### Conditions

A **condition** is a named value that is true or false. You can put it on a resource, on an output, or inside a property with `!If`.

```yaml
Conditions:
  IsProd: !Equals [!Ref Environment, prod]

Resources:
  AlarmTopic:
    Type: AWS::SNS::Topic
    Condition: IsProd
  Jobs:
    Type: AWS::SQS::Queue
    Properties:
      MessageRetentionPeriod: !If [IsProd, 1209600, 86400]
      KmsMasterKeyId: !If [IsProd, alias/shop, !Ref "AWS::NoValue"]
```

The topic exists only in production. The queue exists in both, with different settings. `AWS::NoValue` removes the property completely, as if the line were not there. `!And`, `!Or` and `!Not` combine conditions.

Conditions are evaluated from parameters and mappings before any resource exists. So a condition cannot ask for an attribute of a resource. If another resource refers to a conditional one, it needs the same condition, or the template is invalid when the condition is false.

### What to choose

| Need | Use |
|---|---|
| The caller decides freely | parameter |
| A fixed set of values for each environment | mapping |
| A part exists or not | condition |
| A value from another system | parameter with an SSM type |

Do not use conditions to press two different systems into one file. If half of the resources have a condition, two templates are easier to read.

### Exercise

The database above should run as two copies in two zones in production (`MultiAZ: true`) and as one copy in test. Write the line, and say what goes wrong if the default of `Environment` is `prod`.

### Solution

```yaml
      MultiAZ: !If [IsProd, true, false]
```

The condition is already a true or false value, so `!If` maps it to the two settings. With `prod` as the default, somebody who forgets the parameter creates an expensive production system. A default should be the harmless choice, or there should be no default, so that the caller must decide.

### Key points

- One template serves all environments, and parameters carry the differences.
- A mapping turns one input into several values that fit together.
- Conditions switch resources, outputs or properties, and see only parameters and mappings.
- AWS::NoValue removes a property.

### Questions

Question: When do you use a mapping and when a parameter?
Answer: A parameter is for a value that the caller chooses. A mapping is for values that are known in advance and depend on a key such as the environment or the Region. With a mapping, one parameter can select several matching values, so wrong combinations are impossible.

Question: Can a condition depend on an attribute of a resource in the same template?
Answer: No. Conditions are evaluated before CloudFormation creates anything, so they can use only parameters, mappings, pseudo parameters and other conditions. If you need such a value, pass it in as a parameter, for example from another stack.

Question: What does AWS::NoValue do?
Answer: Used inside an If function, it removes the property as if it had never been written. That lets a template use the default of the service in one environment and an explicit value in another.

## Functions, references and outputs
A role needs the ARN of a bucket. A function needs the URL of a queue. These values do not exist when you write the template. **Intrinsic functions** are the small set of functions that CloudFormation evaluates while it works. You cannot write your own in plain templates.

### Ref and GetAtt

`!Ref` with a parameter returns its value. `!Ref` with a resource returns one main identifier, and which one depends on the type. `!GetAtt` returns a named attribute.

| Type | `!Ref` returns | `!GetAtt` examples |
|---|---|---|
| `AWS::S3::Bucket` | bucket name | `Arn`, `RegionalDomainName` |
| `AWS::SQS::Queue` | queue URL | `Arn`, `QueueName` |
| `AWS::SNS::Topic` | topic ARN | `TopicName` |
| `AWS::IAM::Role` | role name | `Arn`, `RoleId` |
| `AWS::Lambda::Function` | function name | `Arn` |
| `AWS::EC2::SecurityGroup` | group ID | `GroupId`, `VpcId` |

This difference causes many first errors. A policy wants an ARN, and `!Ref` of a queue gives a URL. The reference page of each type has a part called "Return values".

### Sub: values inside a text

```yaml
Resources:
  Uploads:
    Type: AWS::S3::Bucket
  ReadUploads:
    Type: AWS::IAM::ManagedPolicy
    Properties:
      PolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Action: s3:GetObject
            Resource: !Sub "${Uploads.Arn}/*"
```

Inside `!Sub`, `${Uploads}` works like `!Ref`, and `${Uploads.Arn}` works like `!GetAtt`. To keep a real `${...}` in the text, for example in a shell script, write `${!NAME}`. `!Sub` is easier to read than `!Join`, so prefer it for text.

### Order comes from references

You never write the order of creation. CloudFormation collects all references and sorts the resources. This Python program does the same with a small template in JSON form:

```python
from graphlib import TopologicalSorter

template = {
    "Worker": {"Role": {"Fn::GetAtt": ["WorkerRole", "Arn"]},
               "Queue": {"Ref": "Jobs"}},
    "WorkerRole": {"Resource": {"Fn::GetAtt": ["Jobs", "Arn"]}},
    "Jobs": {"MessageRetentionPeriod": 345600},
}


def references(value):
    if isinstance(value, dict):
        if "Ref" in value:
            return {value["Ref"]}
        if "Fn::GetAtt" in value:
            return {value["Fn::GetAtt"][0]}
        value = list(value.values())
    if isinstance(value, list):
        return set().union(*(references(item) for item in value))
    return set()


needs = {name: references(body) for name, body in template.items()}
print(list(TopologicalSorter(needs).static_order()))
```

Output:
```text
['Jobs', 'WorkerRole', 'Worker']
```

Resources without a connection are created in parallel. Deletion goes in the opposite order. If two resources refer to each other, you get a **circular dependency** error, and you must move one connection into a separate resource, such as `AWS::EC2::SecurityGroupIngress`.

### Other functions

| Function | Result |
|---|---|
| `!Join [",", list]` | one text from a list |
| `!Split [",", text]` | a list from a text |
| `!Select [0, list]` | one item, counted from 0 |
| `!GetAZs ""` | Availability Zones of the present Region |
| `!Cidr [block, count, bits]` | several address ranges from one |
| `Fn::Base64` | encoded text, for start scripts |
| `!ImportValue name` | a value that another stack exports |
| `!FindInMap` | a value from a mapping |

In `!Cidr`, the last number is how many bits each range keeps for hosts. `!Cidr ["10.0.0.0/16", 4, 8]` gives four ranges with 8 host bits: `10.0.0.0/24` to `10.0.3.0/24`.

### Loops with a language extension

Plain templates have no loops. With the transform `AWS::LanguageExtensions` you can use `Fn::ForEach`:

```yaml
Transform: AWS::LanguageExtensions
Resources:
  Fn::ForEach::Queues:
    - Name
    - [Orders, Mails, Reports]
    - "${Name}Queue":
        Type: AWS::SQS::Queue
```

CloudFormation expands this to three queues named `OrdersQueue`, `MailsQueue` and `ReportsQueue` before it starts. Use it for true repetition only.

### Outputs

```yaml
Outputs:
  BucketName:
    Description: Bucket for uploaded files
    Value: !Ref Uploads
```

An output shows a value after the deployment, so that people and scripts can find it. Read one value in a script like this:

```bash
aws cloudformation describe-stacks --stack-name files-test \
  --query "Stacks[0].Outputs[?OutputKey=='BucketName'].OutputValue" \
  --output text
```

Never put a password into an output. Everybody who may read the stack can see it.

### Exercise

A Lambda function should receive the name of a table, and its role needs the ARN of the same table. The table's logical ID is `Orders`. Which functions do you write in the two places?

### Solution

```yaml
      Environment:
        Variables:
          TABLE_NAME: !Ref Orders
```

```yaml
            Resource: !GetAtt Orders.Arn
```

For a DynamoDB table, `!Ref` returns the name, which the program needs. A policy names resources by ARN, so it uses `!GetAtt`. Both lines also tell CloudFormation to create the table first.

### Key points

- Ref returns one main identifier that depends on the type, and GetAtt returns a named attribute.
- References set the order, and unrelated resources are created in parallel.
- Use Sub for text, and `${!NAME}` to keep a literal placeholder.
- Outputs are readable by everyone who can read the stack.

### Questions

Question: What does Ref return?
Answer: For a parameter, its value. For a resource, the identifier that its type defines, such as the bucket name for S3, the URL for SQS or the ARN for SNS. When you need another value, use GetAtt.

Question: How does CloudFormation decide the order of creation?
Answer: It builds a dependency graph from Ref, GetAtt, Sub and DependsOn. Resources that nothing blocks are created in parallel, the others wait for what they need. Deletion uses the reverse order.

Question: Two security groups must allow traffic from each other, and the template fails with a circular dependency. What do you do?
Answer: Create both groups without the rules that refer to the other group. Then add the rules as separate AWS::EC2::SecurityGroupIngress resources, which refer to both groups. The groups no longer depend on each other.
