---
title: Going further
level: intermediate
---

## Outputs are values that arrive later
Many values, such as a server's address, do not exist until the cloud has created the resource. Pulumi wraps them in a type called `Output`. You cannot use an output like a normal string. If you print it or join it with `+`, you get a wrong text and not the value. Use `apply` to run a function when the value is known, or `pulumi.interpolate` to build a string. Outputs also carry dependencies: when you pass the output of one resource to another, Pulumi knows the order. Avoid creating resources inside `apply`, because a preview may not be able to show them.

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

const queue = new aws.sqs.Queue("jobs");

export const label = pulumi.interpolate`queue at ${queue.url}`;
export const host = queue.url.apply((url) => new URL(url).host);
```

### Key points

- The address is not known until the resource exists.

### Questions

Question: Why does Pulumi give you an Output instead of a plain string for a new server's address?
Answer: The address is not known until the resource exists. The Output stands for the future value, lets you say what to do when it arrives, and tells Pulumi which resources depend on it.

## State and secrets
Pulumi remembers what it created in a state file, one for each stack. It maps the names in your program to real cloud resources. The state is kept in Pulumi's own service or in storage that you own, such as a bucket. Losing it means that Pulumi no longer knows these resources, and two people updating at once could damage it, so updates take a lock. State contains the properties of your resources, which can include passwords. Mark such values as secret, and Pulumi encrypts them in the configuration and the state and hides them in its output. Code that prints a secret itself, inside `apply`, can still leak it.

```bash
pulumi config set --secret dbPassword
pulumi config
pulumi stack export --file backup.json
```

### Key points

- Pulumi would not know that it owns them.

### Questions

Question: What would happen if the state of a stack were lost while the cloud resources still exist?
Answer: Pulumi would not know that it owns them. The next update would try to create everything again, which fails on names or makes duplicates, so you would have to import the resources or restore a backup.
