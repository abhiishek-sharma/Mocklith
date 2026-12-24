---
title: A complete project
level: advanced
---

## Project: a thumbnail service in TypeScript
You build a service that makes small versions of pictures. A user uploads a picture to a bucket. The bucket sends a message to a queue, a function makes the thumbnail and writes it to a second bucket. You use configuration, a component, a policy document, tests and two stacks.

```text
thumbnails/
  Pulumi.yaml
  Pulumi.test.yaml
  Pulumi.prod.yaml
  index.ts             puts the parts together
  jobQueue.ts          component: queue, failed queue, alarm
  rules.ts             plain functions
  rules.test.ts
  worker/app.py        the code of the function
```

### Step 1: configuration

```yaml
# Pulumi.prod.yaml
config:
  aws:region: eu-central-1
  thumbnails:memory: "1024"
  thumbnails:logDays: "30"
  thumbnails:keepUploads: "true"
```

`Pulumi.test.yaml` has 512, 3 and false. Sign in with separate accounts for both.

### Step 2: buckets that protect themselves

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { JobQueue } from "./jobQueue";

const config = new pulumi.Config();
const keep = config.requireBoolean("keepUploads");

const uploads = new aws.s3.Bucket("uploads", {
  forceDestroy: !keep,
}, { protect: keep });
const thumbs = new aws.s3.Bucket("thumbs", { forceDestroy: true });
```

`forceDestroy` lets Pulumi delete a bucket that still has files. That is right for thumbnails, which can be made again, and for tests. For uploads in production it is off, and the bucket is protected.

### Step 3: queue and its permission

Use the component `JobQueue` from the lesson about components, with one small addition: it also keeps `visibilityTimeoutSeconds: 180`. The bucket may only send to the queue if the queue allows it.

```typescript
const topic = new aws.sns.Topic("alarms");
const jobs = new JobQueue("jobs", { alarmTopicArn: topic.arn });

const allowBucket = new aws.sqs.QueuePolicy("jobs", {
  queueUrl: jobs.url,
  policy: pulumi.jsonStringify({
    Version: "2012-10-17",
    Statement: [{
      Effect: "Allow",
      Principal: { Service: "s3.amazonaws.com" },
      Action: "sqs:SendMessage",
      Resource: jobs.arn,
      Condition: { ArnEquals: { "aws:SourceArn": uploads.arn } },
    }],
  }),
});

new aws.s3.BucketNotification("uploads", {
  bucket: uploads.id,
  queues: [{ queueArn: jobs.arn, events: ["s3:ObjectCreated:*"] }],
}, { dependsOn: [allowBucket] });
```

This is a true case for `dependsOn`. AWS checks the permission when the notification is saved, but the notification uses no value of the policy. Without the option, the first run may fail and the second succeeds.

The result goes to a **second** bucket. If the function wrote into the first one, each thumbnail would start the function again, without an end.

### Step 4: the function and its rights

```typescript
const role = new aws.iam.Role("worker", {
  assumeRolePolicy: aws.iam.assumeRolePolicyForPrincipal({
    Service: "lambda.amazonaws.com",
  }),
});
new aws.iam.RolePolicyAttachment("worker-queue", {
  role: role.name,
  policyArn: "arn:aws:iam::aws:policy/service-role/" +
    "AWSLambdaSQSQueueExecutionRole",
});
new aws.iam.RolePolicy("worker-files", {
  role: role.id,
  policy: pulumi.jsonStringify({
    Version: "2012-10-17",
    Statement: [
      { Effect: "Allow", Action: "s3:GetObject",
        Resource: pulumi.interpolate`${uploads.arn}/*` },
      { Effect: "Allow", Action: "s3:PutObject",
        Resource: pulumi.interpolate`${thumbs.arn}/*` },
    ],
  }),
});

const worker = new aws.lambda.Function("worker", {
  runtime: "python3.13",
  handler: "app.handler",
  role: role.arn,
  code: new pulumi.asset.AssetArchive({
    ".": new pulumi.asset.FileArchive("./worker"),
  }),
  memorySize: config.requireNumber("memory"),
  timeout: 30,
  environment: { variables: { THUMBS_BUCKET: thumbs.id } },
});
new aws.lambda.EventSourceMapping("worker", {
  eventSourceArn: jobs.arn,
  functionName: worker.arn,
  batchSize: 5,
});
export const uploadBucket = uploads.id;
export const thumbBucket = thumbs.id;
```

The function may read uploads and write thumbnails, and nothing else. The managed policy adds the rights for the queue and the logs. Pulumi notices a change in the folder `worker` by its content, so a new version of the code is an update of the function.

### Step 5: the logic in the function

The rules for sizes can be tested without AWS:

```python
def thumbnail_size(width, height, longest=200):
    if width <= 0 or height <= 0:
        raise ValueError("a picture needs a size")
    scale = min(1, longest / max(width, height))
    return max(1, round(width * scale)), max(1, round(height * scale))


def target_key(key):
    folder, _, name = key.rpartition("/")
    stem = name.rsplit(".", 1)[0]
    return f"{folder}/{stem}.webp" if folder else f"{stem}.webp"


print(thumbnail_size(4000, 3000), thumbnail_size(120, 80))
print(target_key("users/7/cat.photo.png"), target_key("dog.jpg"))
```

Output:
```text
(200, 150) (120, 80)
users/7/cat.photo.webp dog.webp
```

Small pictures are not made bigger. The same input always gives the same key, so a message that arrives twice only writes the same file again.

### Step 6: deploy, test and change

```bash
pulumi up --stack test --yes
BUCKET=$(pulumi stack output uploadBucket --stack test)
THUMBS=$(pulumi stack output thumbBucket --stack test)
aws s3 cp cat.png "s3://$BUCKET/users/7/cat.png"
aws s3 ls "s3://$THUMBS/users/7/"
pulumi preview --stack test --expect-no-changes
```

Then try the bad cases. Upload a text file with the ending `.png`: after five tries, the message is in the failed queue, and the alarm goes off. Try `pulumi destroy --stack prod`: the protected bucket stops it. Rename the logical name `"thumbs"` in a branch and read the preview.

### Exercise

The log group of the function is created by Lambda itself at the first call and keeps logs for ever. Add the setting `logDays` from the configuration.

### Solution

```typescript
new aws.cloudwatch.LogGroup("worker", {
  name: pulumi.interpolate`/aws/lambda/${worker.name}`,
  retentionInDays: config.requireNumber("logDays"),
});
```

The name must follow the generated name of the function, so it is built with `interpolate`. If the function already ran, the group exists, and the creation fails with "already exists". Then import it once. This is why the log group belongs into the program from the first day.

### Key points

- Data in production gets protect, and data that can be made again gets forceDestroy.
- The notification of a bucket needs the queue policy first, which is a real case for dependsOn.
- Write results to another bucket, or the function starts itself again.
- Rights are limited to one action on one bucket.
- Test the failure path and an empty second preview.

### Questions

Question: Why does the bucket notification need dependsOn?
Answer: AWS checks at once if the bucket may send to the queue. The permission is a separate resource whose values the notification does not use, so Pulumi sees no dependency. Without dependsOn, both may be created at the same time, and the first run fails.

Question: How does Pulumi know that the code of a Lambda function changed?
Answer: The archive is an asset, and Pulumi calculates a hash of its content. If the hash differs from the one in the state, the function is updated with the new package. Files that change at each build, such as caches, should not be in the folder.

Question: Why can the thumbnail bucket use forceDestroy, but not the uploads bucket?
Answer: Thumbnails can be calculated again from the uploads, so their loss costs only time. Uploads are the data of users. forceDestroy would let a destroy or a replacement delete all files without a question.
