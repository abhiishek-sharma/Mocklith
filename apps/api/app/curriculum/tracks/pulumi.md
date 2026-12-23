---
title: Pulumi
group: devops
summary: Define cloud infrastructure in a general programming language, with previews, stacks and state.
aliases: Pulumi IaC
---

# Basic

## Infrastructure in a programming language
Pulumi lets you describe cloud resources in a language such as TypeScript, Python, Go or C#. You create objects for buckets, networks and servers, and Pulumi compares them with what exists. The program does not call the cloud directly in the order of your lines. It builds a description of the desired result, and the Pulumi engine decides what to create, change or delete. You get loops, functions, types and your normal editor. The trap is too much cleverness: infrastructure code full of conditions is hard to review, so keep it plain. `pulumi preview` shows the plan, and `pulumi up` shows it and applies it after you confirm.

```typescript
import * as aws from "@pulumi/aws";

const uploads = new aws.s3.Bucket("uploads", {
  tags: { team: "shop" },
});

export const bucketName = uploads.id;
```

Question: Pulumi uses a normal programming language. Why is it still called declarative?
Answer: Your program describes the resources that should exist. The engine compares that with the current state and decides which actions are needed, so running it again without changes does nothing.

## Stacks and configuration
A stack is one independent copy of your program's infrastructure, usually one for each environment, such as `dev` and `prod`. All stacks run the same code. The differences live in a configuration file per stack, for example `Pulumi.prod.yaml`. Read settings from the configuration instead of writing `if` tests for stack names in many places. That keeps the code the same, so testing in `dev` really tells you something about `prod`. Give stacks separate cloud accounts or credentials where you can. A common accident is to run a command while the wrong stack is selected, so name the stack in scripts.

```bash
pulumi stack init dev
pulumi config set instanceCount 1
pulumi stack init prod
pulumi config set instanceCount 4
pulumi preview --stack prod
```

Question: Why is it better to keep differences between dev and prod in configuration than in if statements in the program?
Answer: Both environments then run the same code, so a test in dev also checks what prod will do. The differences are also in one small file that is easy to see and review.

# Intermediate

## Outputs are values that arrive later
Many values, such as a server's address, do not exist until the cloud has created the resource. Pulumi wraps them in a type called `Output`. You cannot use an output like a normal string. If you print it or join it with `+`, you get a wrong text and not the value. Use `apply` to run a function when the value is known, or `pulumi.interpolate` to build a string. Outputs also carry dependencies: when you pass the output of one resource to another, Pulumi knows the order. Avoid creating resources inside `apply`, because a preview may not be able to show them.

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

const queue = new aws.sqs.Queue("jobs");

export const label = pulumi.interpolate`queue at ${queue.url}`;
export const host = queue.url.apply((url) => new URL(url).host);
```

Question: Why does Pulumi give you an Output instead of a plain string for a new server's address?
Answer: The address is not known until the resource exists. The Output stands for the future value, lets you say what to do when it arrives, and tells Pulumi which resources depend on it.

## State and secrets
Pulumi remembers what it created in a state file, one for each stack. It maps the names in your program to real cloud resources. The state is kept in Pulumi's own service or in storage that you own, such as a bucket. Losing it means that Pulumi no longer knows these resources, and two people updating at once could damage it, so updates take a lock. State contains the properties of your resources, which can include passwords. Mark such values as secret, and Pulumi encrypts them in the configuration and the state and hides them in its output. Code that prints a secret itself, inside `apply`, can still leak it.

```bash
pulumi config set --secret dbPassword
pulumi config
pulumi stack export --file backup.json
```

Question: What would happen if the state of a stack were lost while the cloud resources still exist?
Answer: Pulumi would not know that it owns them. The next update would try to create everything again, which fails on names or makes duplicates, so you would have to import the resources or restore a backup.

# Advanced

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

Question: Your unit tests with mocks all pass. What can still go wrong when you deploy, and which test would find it?
Answer: Mocks do not know the cloud's real rules, so a missing permission, a limit or an invalid combination of settings can still fail. A test that deploys a short-lived stack to a real account finds these.
