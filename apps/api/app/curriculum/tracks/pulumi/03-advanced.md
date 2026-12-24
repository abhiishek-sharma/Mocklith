---
title: In depth
level: advanced
---

## Renaming can destroy resources
Pulumi finds a resource in the state by its URN, which is built from the stack, the project, the resource type, the types of its parents and the name in your code. If you rename a resource or move it into a component during a tidy up, the URN changes. Pulumi then sees one resource that disappeared and one that is new, so it plans to delete and create. For a database that means lost data. An alias tells Pulumi about the old identity. Also set `protect` on resources that must never be deleted. The real cloud name usually gets a random ending. That helps when a property forces replacement, because the new resource can be created before the old one is deleted.

```typescript
import * as aws from "@pulumi/aws";

const orders = new aws.dynamodb.Table("orders-table", {
  attributes: [{ name: "id", type: "S" }],
  hashKey: "id",
  billingMode: "PAY_PER_REQUEST",
}, {
  aliases: [{ name: "orders" }],
  protect: true,
});
```

### Key points

- The name is part of the identity in the state, so Pulumi thinks the old table was removed and a new one was added.

### Questions

Question: You only renamed a resource in the code, and the preview plans to delete a table. Why, and how do you fix it?
Answer: The name is part of the identity in the state, so Pulumi thinks the old table was removed and a new one was added. Add an alias with the old name, then the preview should show no delete.

## Components and tests for infrastructure
A component resource groups several resources behind one name with a small set of inputs, for example "a service with a queue and an alarm". Teams reuse it instead of copying code, and your security rules live in one place. Children must name the component as their parent, or the grouping is lost. Because it is normal code, you can test it. Unit tests replace the cloud with mocks and check properties fast, such as "no bucket is public". They cannot prove that the cloud accepts your settings. For that, create a short-lived stack, check it and destroy it. Policy checks add a third layer that runs in every preview, whoever wrote the program.

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

export class Worker extends pulumi.ComponentResource {
  readonly queueUrl: pulumi.Output<string>;
  constructor(name: string, opts?: pulumi.ComponentResourceOptions) {
    super("shop:infra:Worker", name, {}, opts);
    const failed = new aws.sqs.Queue(`${name}-failed`, {}, { parent: this });
    const queue = new aws.sqs.Queue(name, {
      redrivePolicy: failed.arn.apply((arn) =>
        JSON.stringify({ deadLetterTargetArn: arn, maxReceiveCount: 5 })),
    }, { parent: this });
    this.queueUrl = queue.url;
    this.registerOutputs({ queueUrl: this.queueUrl });
  }
}
```

### Key points

- Mocks do not know the cloud's real rules, so a missing permission, a limit or an invalid combination of settings can still fail.

### Questions

Question: Your unit tests with mocks all pass. What can still go wrong when you deploy, and which test would find it?
Answer: Mocks do not know the cloud's real rules, so a missing permission, a limit or an invalid combination of settings can still fail. A test that deploys a short-lived stack to a real account finds these.
