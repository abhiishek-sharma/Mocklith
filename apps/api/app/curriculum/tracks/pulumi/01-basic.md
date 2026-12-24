---
title: The basics
level: basic
---

## Infrastructure in a programming language
Pulumi lets you describe cloud resources in a language such as TypeScript, Python, Go or C#. You create objects for buckets, networks and servers, and Pulumi compares them with what exists. The program does not call the cloud directly in the order of your lines. It builds a description of the desired result, and the Pulumi engine decides what to create, change or delete. You get loops, functions, types and your normal editor. The trap is too much cleverness: infrastructure code full of conditions is hard to review, so keep it plain. `pulumi preview` shows the plan, and `pulumi up` shows it and applies it after you confirm.

```typescript
import * as aws from "@pulumi/aws";

const uploads = new aws.s3.Bucket("uploads", {
  tags: { team: "shop" },
});

export const bucketName = uploads.id;
```

### Key points

- Your program describes the resources that should exist.

### Questions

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

### Key points

- Both environments then run the same code, so a test in dev also checks what prod will do.

### Questions

Question: Why is it better to keep differences between dev and prod in configuration than in if statements in the program?
Answer: Both environments then run the same code, so a test in dev also checks what prod will do. The differences are also in one small file that is easy to see and review.
