---
title: The basics
level: basic
---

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

### Key points

- The template is the record of what should exist.

### Questions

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

### Key points

- References such as Ref and GetAtt show that one resource needs another, so the needed one is created first.

### Questions

Question: How does CloudFormation know the order in which to create resources, if you never write the order?
Answer: References such as Ref and GetAtt show that one resource needs another, so the needed one is created first. When there is a real dependency without a reference, you state it with DependsOn.
