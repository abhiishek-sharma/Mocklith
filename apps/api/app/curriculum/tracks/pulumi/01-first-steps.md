---
title: First programs and previews
level: basic
---

## What Pulumi does and your first stack
You need a network, a queue and three servers, for test and for production. Clicking them together cannot be repeated or reviewed. Tools for **infrastructure as code** describe resources in files. Many of them have their own language. **Pulumi** lets you use a language that you may already know: TypeScript, Python, Go, C#, Java, or YAML for small cases.

### The parts

- The **program** is your code. It creates objects, and each object stands for one resource.
- The **engine** compares these objects with what it created before, and decides what to create, change or delete.
- A **provider** is a plugin that knows one platform, such as AWS, Azure, Google Cloud or Kubernetes. The engine tells it what to do, and it calls the API.
- The **state** is the engine's record of the resources that it manages.

The program itself never calls the cloud. The line `new aws.sqs.Queue("jobs")` does not create a queue. It tells the engine: "a queue called jobs should exist". So Pulumi is declarative, although the language is a normal one. If you run the same program twice, the second run changes nothing.

### A project without a cloud account

You can learn everything with the `random` provider, which only makes names and numbers. You need Node.js and the Pulumi command line tool.

```bash
mkdir names && cd names
pulumi login --local
export PULUMI_CONFIG_PASSPHRASE="only-for-practice"
pulumi new typescript --name names --stack dev --yes
npm install @pulumi/random
```

`login --local` keeps the state in a folder of your home directory. The passphrase protects secrets in it. `pulumi new` creates the project from a template:

| File | Content |
|---|---|
| `Pulumi.yaml` | name of the project and the language |
| `Pulumi.dev.yaml` | settings of the stack `dev`, when there are any |
| `index.ts` | the program |
| `package.json` | libraries, including the providers |

A **stack** is one independent copy of the infrastructure, usually one for each environment. Replace `index.ts` with this:

```typescript
import * as random from "@pulumi/random";

const server = new random.RandomPet("server", { length: 2 });

export const serverName = server.id;
```

The first argument, `"server"`, is the name of the resource inside Pulumi. The second holds its settings. An `export` becomes an **output** of the stack: a value that people and scripts can read later.

### Preview, up, destroy

```bash
pulumi preview
pulumi up
pulumi stack output serverName
pulumi destroy
```

`pulumi preview` runs the program and shows the plan. `pulumi up` shows the plan too, asks you, and then does the work.

```text
     Type                     Name       Plan
 +   pulumi:pulumi:Stack      names-dev  create
 +     random:index:RandomPet server     create

Outputs:
  + serverName: output<string>

Resources:
    + 2 to create
```

The first line is the stack itself, which Pulumi also treats as a resource. The name of the server is not known yet, so the preview shows only its type.

Run `pulumi up` again without a change, and it reports that all resources are unchanged. `destroy` deletes all resources of the stack. The stack and its settings remain until you run `pulumi stack rm dev`.

### Compared with Terraform

| Point | Pulumi | Terraform |
|---|---|---|
| Language | general programming languages | HCL, made for this purpose |
| Preview | `pulumi preview` | `terraform plan` |
| Copy for an environment | stack | separate folder or workspace |
| Reuse | functions, classes, packages | modules |
| Tests | the test tools of the language | `terraform test` |

Pulumi can use most Terraform providers, so both reach the same platforms. A programming language gives you types, an editor that completes names, and real functions. It also lets people write code that nobody can review. HCL limits you, and that keeps files similar across teams.

### Exercise

In the project above, change `length` from 2 to 3 and run `pulumi preview`. Then set it back and run the preview again. What do you expect in each case?

### Solution

The first preview shows a **replacement** of `server`, because a random name cannot be changed in place: Pulumi would create a new one and remove the old one. The second preview shows no change, because a preview does nothing. The state still holds the name with two words, and that matches the program again.

### Key points

- The program describes resources, and the engine decides on the steps.
- Providers call the cloud APIs, and the state records what exists.
- A stack is one copy of the infrastructure.
- A preview changes nothing, and a second up without changes does nothing.

### Questions

Question: Pulumi uses normal programming languages. Why is it still called declarative?
Answer: The program only registers the resources that should exist. The engine compares this wish with the state and finds the needed steps. So running the same program again changes nothing, although the code contains loops and functions.

Question: What are the program, the engine and the provider in Pulumi?
Answer: The program declares resources. The engine compares them with the state and plans the work. The provider is a plugin that translates each step into API calls for one platform.

Question: What is a stack?
Answer: One independent instance of a Pulumi program, with its own configuration, state and resources. Teams usually have one for each environment, such as dev and prod.

## Resources, names and what a preview tells you
Every Pulumi program consists mainly of `new` with three arguments. If you know what they mean, and can read the signs in a preview, you can work safely.

### The three arguments

```typescript
import * as aws from "@pulumi/aws";

const uploads = new aws.s3.Bucket("uploads", {
  tags: { team: "shop" },
});

const versions = new aws.s3.BucketVersioning("uploads", {
  bucket: uploads.id,
  versioningConfiguration: { status: "Enabled" },
}, { protect: true });
```

1. The **logical name**, `"uploads"`. It must be unique among resources of the same type in the stack. Two different types may share a name, as here.
2. The **arguments**: the settings of the resource.
3. The **options**: instructions for Pulumi and not for the cloud, such as `protect`. They are optional.

`bucket: uploads.id` passes a value of the first resource to the second. This also tells Pulumi the order: first the bucket, then its versioning. You never write the order. Resources without a connection are created in parallel.

### Physical names

The real bucket is not called `uploads`. Pulumi adds random characters, for example `uploads-3f9a1c2`. This is called **auto-naming**, and it has two reasons. Several stacks can live in one account without a clash. And when a resource must be replaced, the new one can exist next to the old one for a moment.

You can set the physical name with an argument, here `bucket: "example-shop-uploads"`. Then you lose both advantages. Do it only where a fixed name is really needed, such as a DNS name or a name that another system knows.

### Reading a preview

| Sign | Meaning |
|---|---|
| `+` | create |
| `~` | update in place |
| `-` | delete |
| `+-` | replace: create a new one, then delete the old one |

The word **replace** needs your attention. Some properties can never change on an existing resource, such as the engine of a database or the key of a table. Then Pulumi creates a new, empty resource. `pulumi preview --diff` shows which property is the reason:

```text
+- aws:dynamodb/table:Table: (replace)
    [id=orders-8c1d2e4]
    [urn=urn:pulumi:prod::shop::aws:dynamodb/table:Table::orders]
  ~ hashKey: "id" => "orderId"
```

The decision itself is simple. This model shows it:

```python
MUST_REPLACE = {"hashKey", "name"}


def plan(old, new):
    for name in sorted(old.keys() | new.keys()):
        if name not in old:
            yield "+ ", name, []
        elif name not in new:
            yield "- ", name, []
        elif changed := [key for key in new[name]
                         if new[name][key] != old[name].get(key)]:
            sign = "+-" if MUST_REPLACE & set(changed) else "~ "
            yield sign, name, changed


state = {"orders": {"hashKey": "id", "tag": "a"},
         "jobs": {"timeout": 30}, "old": {}}
program = {"orders": {"hashKey": "orderId", "tag": "a"},
           "jobs": {"timeout": 60}, "mails": {}}
for sign, name, changed in plan(state, program):
    print(sign, name, *changed)
```

Output:
```text
~  jobs timeout
+  mails
-  old
+- orders hashKey
```

`timeout` is not in the set of properties that force a replacement, so `jobs` is updated in place. `mails` is only in the program, `old` only in the state, and the key of `orders` forces a new table. In reality, the provider knows for each type which properties are in this set.

### Exercise

A queue was created with the logical name `jobs` and no other settings. A colleague adds `name: "jobs"` as an argument, because the generated name looks ugly in the console. The preview shows `+-`. Explain the sign and name two effects of applying it.

### Solution

The name of a queue cannot change, so Pulumi must create a new queue and delete the old one. First, messages that wait in the old queue are lost, and systems that know the old address get errors. Second, from now on the name is fixed. A second stack in the same account would fail, and so would a later replacement, because the name is taken. An ugly name is the smaller problem. Tags make resources easy to find in the console.

### Key points

- A resource has a logical name, arguments and options.
- Passing a value from one resource to another also sets the order.
- Auto-naming avoids clashes between stacks and during replacement.
- Look for replacements and deletions, and use the diff to find the reason.

### Questions

Question: Why does Pulumi add random characters to resource names?
Answer: So that several stacks can use the same program in one account, and so that a replacement can create the new resource before the old one is deleted. With a fixed name, both would need the same name at the same time.

Question: What is the difference between arguments and options of a resource?
Answer: Arguments are settings of the resource that go to the provider, such as tags or sizes. Options are instructions for the engine, such as protect, dependsOn or aliases. They have the same meaning for all resource types.

Question: A preview shows +- for a database. What do you do?
Answer: I stop and run the preview with the diff option to see which property causes the replacement. The new database would be empty. Either I undo the change, or I plan a migration of the data before I apply it.

## Loops, functions and conditions in infrastructure code
A real language is the main reason to choose Pulumi. It is also the main source of bad infrastructure code. This lesson shows which language features help, and where to stop.

### One resource for each entry

```typescript
import * as aws from "@pulumi/aws";

const queues = {
  orders: { days: 14 },
  mails: { days: 1 },
  reports: { days: 4 },
};

const urls: Record<string, any> = {};
for (const [name, settings] of Object.entries(queues)) {
  const queue = new aws.sqs.Queue(name, {
    messageRetentionSeconds: settings.days * 86400,
  });
  urls[name] = queue.url;
}

export const queueUrls = urls;
```

The logical name comes from the key. That is important. Suppose you used a list and named the queues `queue-0`, `queue-1`, `queue-2`. If somebody removes the first entry, the others move up, and Pulumi thinks that each queue got new settings and that the last one disappeared. This is the same trap as `count` in Terraform. Names from stable keys avoid it.

```python
def names_by_position(entries):
    return {f"queue-{i}": entry for i, entry in enumerate(entries)}


before = names_by_position(["orders", "mails", "reports"])
after = names_by_position(["mails", "reports"])
for name in before:
    print(name, before[name], "->", after.get(name, "deleted"))
```

Output:
```text
queue-0 orders -> mails
queue-1 mails -> reports
queue-2 reports -> deleted
```

You wanted to delete `orders`. Instead, two queues change their meaning, and the queue for reports is gone.

### Python looks the same

The ideas do not depend on the language. In Python, arguments are named with underscores:

```python
import pulumi
import pulumi_aws as aws

for name, days in {"orders": 14, "mails": 1}.items():
    queue = aws.sqs.Queue(name, message_retention_seconds=days * 86400)
    pulumi.export(f"{name}_url", queue.url)
```

### Conditions

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

const config = new pulumi.Config();
const withAlarm = config.requireBoolean("withAlarm");

if (withAlarm) {
  new aws.sns.Topic("alarms");
}
```

The condition asks for a setting and not for the name of the stack. `if (stack === "prod")` in ten places makes it impossible to see how production differs. One settings file for each stack shows it at once. The next chapter covers these files.

### Functions for repeated settings

```typescript
function tags(service: string) {
  return { service, team: "shop", managedBy: "pulumi" };
}
```

Plain functions that calculate values are easy to read and to test. When a function starts to create several resources, use a component, which has its own lesson.

### Types find mistakes early

In TypeScript, a wrong argument name is an error in the editor. If the retention time must be a number and you pass a text, the program does not compile. This check happens before the preview and costs nothing. Python with type hints and an editor gives a similar help.

### Where to stop

- No calls to outside services in the program. It runs at each preview, and it must give the same result each time.
- No random values or current times from the language. `Date.now()` in a name gives a new resource in each run. Use the `random` provider, which stores its result in the state.
- No files or shell commands as side effects. They would run in a preview too.
- No clever layers. A reader should see the resources. If someone must run the program to know what it creates, it is too abstract.

A useful test: can a colleague who does not know the code predict the preview from the pull request?

### Exercise

This program creates a new bucket name at each run. Say what the preview shows every time, and correct it.

```typescript
const id = Math.floor(Math.random() * 10000);
const exports = new aws.s3.Bucket("exports", {
  bucket: `example-exports-${id}`,
});
```

### Solution

```typescript
const exports = new aws.s3.Bucket("exports");
```

Each run calculates a new number, so the physical name is different and the preview shows a replacement every time. Auto-naming already adds random characters, and Pulumi keeps them in the state. If you need the random part for other things too, use `new random.RandomId("exports", { byteLength: 4 })`, whose value stays the same between runs.

### Key points

- Take logical names from stable keys, never from positions in a list.
- The program must give the same result in each run, without random values, times or side effects.
- Decide with settings and not with the name of the stack.
- Keep the code so plain that a reader can predict the preview.

### Questions

Question: You create resources in a loop over a list and use the index in the name. What is the risk?
Answer: When an entry in the middle is removed, all later entries get another index. Pulumi then updates or replaces many resources and deletes the last one, instead of deleting only the right one. Names should come from a stable key.

Question: Why must a Pulumi program be deterministic?
Answer: It runs at every preview and update, and the engine compares the result with the state. If the program uses the current time or its own random numbers, the wish changes each time, so there are changes or replacements without a reason.

Question: What is a disadvantage of using a general programming language for infrastructure?
Answer: It allows deep abstraction, hidden conditions and side effects, so a review of the code may not show what will be created. Teams need rules: simple code, tests, and a preview in each pull request.
