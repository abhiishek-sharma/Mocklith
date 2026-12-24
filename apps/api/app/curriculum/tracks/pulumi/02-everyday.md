---
title: Values, stacks and state
level: intermediate
---

## Outputs, inputs and apply
You want to print the address of a new queue, and you see this in place of a URL:

```text
Calling [toString] on an [Output<T>] is not supported.
```

The program runs **before** the queue exists. The address cannot be known yet. Pulumi therefore gives you an **Output**: an object that stands for a value that arrives later. It also remembers which resource the value comes from.

### Passing outputs on

Most of the time, you do nothing special. Every argument of a resource has the type **Input**, which means "a plain value or an output". So you pass the output directly:

```typescript
import * as aws from "@pulumi/aws";

const failed = new aws.sqs.Queue("failed");
const alarm = new aws.cloudwatch.MetricAlarm("failed-jobs", {
  namespace: "AWS/SQS",
  metricName: "ApproximateNumberOfMessagesVisible",
  dimensions: { QueueName: failed.name },
  statistic: "Maximum",
  period: 60,
  evaluationPeriods: 1,
  threshold: 0,
  comparisonOperator: "GreaterThanThreshold",
});
```

Pulumi sees that the alarm uses a value of the queue, and creates the queue first.

### Changing a value with apply

`apply` takes a function. Pulumi calls it when the value is known and gives you a **new output** with the result. This small model shows the idea without a cloud:

```typescript
class Later<T> {
  constructor(private value: Promise<T>, readonly from: string[]) {}

  apply<R>(change: (value: T) => R): Later<R> {
    return new Later(this.value.then(change), this.from);
  }

  toString(): string {
    return "not known yet";
  }

  async wait(): Promise<T> {
    return this.value;
  }
}

const url = new Later(Promise.resolve("https://queue.example.com/7/jobs"),
  ["jobs"]);
const host = url.apply((text) => new URL(text).host);

console.log("host is " + host);
console.log(host.from, await host.wait());
```

Output:
```text
host is not known yet
[ 'jobs' ] queue.example.com
```

Joining with `+` asks for a text too early. The function inside `apply` runs later, with the real value. The new object still knows that it depends on `jobs`.

In real code:

```typescript
import * as pulumi from "@pulumi/pulumi";

export const queueHost = failed.url.apply((url) => new URL(url).host);
export const label = pulumi.interpolate`queue ${failed.name} is ready`;
```

`pulumi.interpolate` builds a text from outputs and is shorter than `apply`. In Python, use `pulumi.Output.format("queue {0} is ready", failed.name)`.

### Several outputs, and JSON

To combine outputs, wait for all of them with `pulumi.all`. For a JSON document with outputs inside, `pulumi.jsonStringify` is the simplest way.

```typescript
const connection = pulumi
  .all([db.address, db.port])
  .apply(([host, port]) => `${host}:${port}/shop`);

const policy = pulumi.jsonStringify({
  Version: "2012-10-17",
  Statement: [{
    Effect: "Allow",
    Action: "sqs:SendMessage",
    Resource: failed.arn,
  }],
});
```

`JSON.stringify` would not work here, because it knows nothing about outputs.

### What not to do

- **Do not create resources inside `apply`.** During a preview the value may be unknown, and then the function does not run. The preview hides the resource, and it appears only during the update.
- **Do not take the value out.** There is no way to turn an output into a plain value, and you do not need one. Do the work inside `apply`, and pass the result on as an output.
- **Do not use an output in an `if`.** The output object itself is always true. If the decision depends on a setting, read it from the configuration.
- **Do not run commands inside `apply`.** They would run at each update.

### Exercise

A colleague writes this and gets a wrong start script. Correct it, and explain what `${db.address}` was.

```typescript
const script = `#!/bin/sh
echo "DB_HOST=${db.address}" >> /etc/shop.env`;
```

### Solution

```typescript
const script = pulumi.interpolate`#!/bin/sh
echo "DB_HOST=${db.address}" >> /etc/shop.env`;
```

`db.address` is an output. A normal template text calls `toString` on it and receives the warning message instead of the address. With `pulumi.interpolate`, the whole script becomes an output that is complete when the address is known. It can be passed directly to the server's `userData`.

### Key points

- An output is a value that arrives later and knows its resource.
- Resource arguments accept outputs directly, and this sets the order.
- Use apply to change one value, all to combine several, and interpolate for text.
- Do not create resources in apply, and do not test outputs in an if.

### Questions

Question: Why does Pulumi use Outputs instead of plain values?
Answer: Values such as an address exist only after the resource was created, but the program runs earlier. The Output stands for the future value and carries the dependency, so the engine knows the order. Functions given to apply run when the value is there.

Question: What is wrong with creating a resource inside apply?
Answer: In a preview the value may be unknown, so the function is not called and the new resource is missing from the plan. The update then does things that nobody reviewed. Usually the output can be passed directly as an argument instead.

Question: How do you build a JSON policy that contains the ARN of a new queue?
Answer: With pulumi.jsonStringify, or with apply around JSON.stringify. A direct JSON.stringify sees the Output object and not the ARN, so the policy would be wrong.

## Projects, stacks and configuration
Test and production should run the same program, or a test proves nothing. But production needs four servers and test only one. Pulumi keeps these differences in one small file for each stack.

### Setting and reading values

```bash
pulumi stack init dev
pulumi config set aws:region eu-central-1
pulumi config set instanceCount 1

pulumi stack init prod
pulumi config set instanceCount 4 --stack prod
pulumi config --stack prod
```

The values go to `Pulumi.dev.yaml` and `Pulumi.prod.yaml`. Commit these files.

```yaml
config:
  aws:region: eu-central-1
  shop:instanceCount: "1"
  shop:alerts:
    email: ops@example.com
    levels: [warning, critical]
```

The part before the colon is a **namespace**. Keys without one get the name of your project, here `shop`. `aws:region` is read by the AWS provider.

```typescript
import * as pulumi from "@pulumi/pulumi";

interface Alerts { email: string; levels: string[] }

const config = new pulumi.Config();
const count = config.requireNumber("instanceCount");
const image = config.get("image") ?? "shop-web:stable";
const alerts = config.requireObject<Alerts>("alerts");

if (count < 1 || count > 20) {
  throw new Error("instanceCount must be between 1 and 20");
}
```

`require` stops the program with a clear message when a value is missing. `get` returns nothing, so you can give a default. Use `require` for everything that a person must decide. A forgotten setting should fail and not silently take a default. Nested values are set with `pulumi config set --path 'alerts.email' ops@example.com`.

A default for all stacks can stand in `Pulumi.yaml`, so that the stack files contain only real differences.

### Choosing the right stack

`pulumi stack select prod` changes the present stack for later commands. This is a famous source of accidents: somebody selects `prod`, goes to lunch, and runs `pulumi destroy` for "dev" afterwards. So name the stack in every script, with `--stack prod`. Give production other credentials too, and best a separate cloud account. Then a wrong command fails for lack of rights.

```typescript
const provider = new aws.Provider("main", {
  region: "eu-central-1",
  allowedAccountIds: [config.require("accountId")],
});
```

With `allowedAccountIds`, the provider refuses to work when your credentials belong to another account. Pass it to resources with the option `{ provider }`. The same can be set in the configuration under `aws:allowedAccountIds` for the default provider.

### Several Regions or accounts

An **explicit provider**, like the one above, is also the way to work with a second Region. Create a second provider object with another `region`, and give it to the resources that belong there. Resources without this option use the default provider with the settings from the configuration.

### One project or several?

A small system is one project. When it grows, split by how often things change and who owns them: network, data, applications. Each project has its own state, so a mistake in one cannot delete the resources of another, and previews stay fast.

| Split by | Use |
|---|---|
| Environment | stacks of one project |
| Rate of change, owner | several projects |
| Region | stacks, or providers in one stack |

Do not use separate folders with copied code for environments. The copies differ after a few weeks.

### Temporary stacks

A stack is cheap to create. For a pull request, a pipeline can create the stack `pr-481`, run tests, and remove it with `pulumi destroy --yes --stack pr-481` and `pulumi stack rm pr-481 --yes`. Auto-naming makes this possible, since no names clash.

### Exercise

Find the problems and write a better version:

```typescript
const stack = pulumi.getStack();
const size = stack === "prod" ? "db.r7g.large" : "db.t4g.small";
const days = stack === "prod" ? 30 : 1;
```

### Solution

```typescript
const config = new pulumi.Config();
const size = config.require("dbSize");
const days = config.requireNumber("backupDays");
```

In the old version, a new stack called `prod-eu` would silently get the small database and one day of backups. The differences are also spread over the code. Now they stand together in the files of the stacks, and a new stack without settings stops with a clear error.

### Key points

- All stacks run the same program, and Pulumi.NAME.yaml holds the differences.
- Use require for values that somebody must decide.
- Name the stack in every script, and protect production with its own account.
- Split into projects by rate of change, not by environment.

### Questions

Question: Why is configuration better than testing the stack name in the code?
Answer: The differences stand in one small file for each stack, and a review shows them at once. A new stack with an unknown name does not silently get the wrong branch. The same code also runs everywhere, so a test in dev says something about prod.

Question: What is the difference between a project and a stack?
Answer: A project is a program with its Pulumi.yaml. A stack is one instance of this program with its own configuration, state and resources. One project usually has several stacks.

Question: How do you prevent that somebody applies a change to the wrong environment?
Answer: Scripts name the stack explicitly, production runs only through the pipeline, and each environment has its own cloud account and credentials. A provider with allowed account IDs refuses to work with the wrong credentials.

## Secrets and where they leak
A database password must reach the database, but not Git, the log of the pipeline or the screen of a colleague. Pulumi can treat a value as a **secret**. You must still know the places where it can escape.

### Marking a value as secret

```bash
pulumi config set --secret dbPassword
pulumi config
```

The first command asks for the value, so that it does not land in the history of your shell. The stack file holds only the encrypted form:

```yaml
config:
  shop:dbPassword:
    secure: AAABADx0ZXh0IG9ubHkgYW4gZXhhbXBsZT4=
```

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as random from "@pulumi/random";
import * as aws from "@pulumi/aws";

const config = new pulumi.Config();
const token = config.requireSecret("apiToken");

const password = new random.RandomPassword("db", { length: 24 });
const stored = new aws.secretsmanager.Secret("db");
new aws.secretsmanager.SecretVersion("db", {
  secretId: stored.id,
  secretString: password.result,
});
```

`requireSecret` returns an output that carries a mark. Everything calculated from it with `apply` or `interpolate` gets the mark too. Pulumi shows `[secret]` in previews and encrypts the value in the state. If you read the same key with `config.require`, you get plain text without a mark. Newer versions warn about it, but the program goes on.

Better than any configured password is one that nobody knows. Above, `RandomPassword` creates it, and the application reads it from Secrets Manager.

### Who holds the key

Each stack has a **secrets provider** that encrypts and decrypts:

| Provider | Key |
|---|---|
| Pulumi Cloud | managed by the service, one for each stack |
| `passphrase` | a phrase in `PULUMI_CONFIG_PASSPHRASE` |
| `awskms`, `azurekeyvault`, `gcpkms`, `hashivault` | a key in your own service |

```bash
pulumi stack init prod \
  --secrets-provider="awskms://alias/pulumi-prod?region=eu-central-1"
pulumi stack change-secrets-provider \
  "awskms://alias/pulumi-prod?region=eu-central-1"
```

With a key service, access is controlled by cloud rights and recorded. With a passphrase, a lost phrase means lost secrets, and a person who leaves the team still knows it.

### How secrets leak

- **Printing inside `apply`.** `password.result.apply((p) => console.log(p))` writes the plain value. The mark protects outputs, not what your own function does.
- **Plain outputs.** `pulumi stack output` hides secrets, but `--show-secrets` shows them to everybody who can read the stack and use the key.
- **The resource itself.** An environment variable of a function is visible in the console of the cloud. Pulumi cannot change that. Pass the name of the secret and let the program read it.
- **Values that Pulumi does not know.** If a resource returns a generated key as a normal property, mark it with the option `additionalSecretOutputs: ["key"]`, or wrap a value with `pulumi.secret(value)`.
- **An old state.** If a value was plain before you marked it, old state files and backups still have it. Change the password.

```typescript
export const dbUrl = pulumi.interpolate`postgres://shop:${
  password.result}@${db.address}/shop`;
```

This output is a secret, because one part of it is. That is right, but ask whether anyone needs it at all.

### Shared settings: environments

When twenty stacks need the same credentials, copying them is bad. Pulumi has a separate service called **ESC** (Environments, Secrets and Configuration). An environment is a named document that can read values from places such as Vault or a cloud's secret store, and can create short-lived cloud credentials through OpenID Connect. A stack imports it by name in its settings file:

```yaml
environment:
  - shop/prod
config:
  shop:instanceCount: "4"
```

### Exercise

A stack file contains `shop:smtpPassword: hunter-example`. It was committed three weeks ago. You run `pulumi config set --secret smtpPassword` with the same value and commit. Is the problem solved?

### Solution

No. The new file is encrypted, but the old commit in Git still shows the password, and so do old versions of the state. Everybody who could read the repository may have a copy. Create a new password at the mail provider, store it with `--secret`, run `pulumi up`, and disable the old password. Then add a scan for secrets to the pipeline, so that the next case is found before the merge.

### Key points

- requireSecret keeps the mark, and require loses it.
- Everything derived from a secret is a secret too.
- Your own code inside apply can still print the value.
- The secrets provider decides who can decrypt, and a key service beats a shared phrase.
- A password that was ever plain in Git must be changed.

### Questions

Question: How does Pulumi protect a secret configuration value?
Answer: It encrypts it in the stack file and in the state with the key of the stack's secrets provider, and it hides it in output. The mark follows the value through apply and interpolate. It cannot protect a value that the program prints or that the cloud itself displays.

Question: What is the difference between config.require and config.requireSecret?
Answer: require returns plain text. requireSecret returns an output with a secret mark, so the value is encrypted in the state and hidden in previews. Reading a secret with require puts it in plain text into every resource that uses it.

Question: Which secrets provider would you choose for a team, and why?
Answer: Pulumi Cloud's own encryption or a cloud key service. Access is then given to identities, can be taken away and is recorded. A shared passphrase must be passed around, and everyone who ever had it can decrypt the state.

## State, backends and locks
Pulumi must know that your object `"uploads"` is the real bucket `uploads-3f9a1c2`. This knowledge is in the **state**. If it is lost, Pulumi has forgotten your infrastructure, although everything still runs.

### What is inside

```bash
pulumi stack --show-urns
pulumi stack export --file backup.json
```

The export is a JSON document with one entry for each resource:

```json
{
  "urn": "urn:pulumi:dev::shop::aws:s3/bucket:Bucket::uploads",
  "type": "aws:s3/bucket:Bucket",
  "id": "uploads-3f9a1c2",
  "inputs": { "tags": { "team": "shop" } },
  "outputs": { "arn": "arn:aws:s3:::uploads-3f9a1c2" },
  "parent": "urn:pulumi:dev::shop::pulumi:pulumi:Stack::shop-dev"
}
```

The **URN** is the identity inside Pulumi: stack, project, type and logical name, joined with `::`. The **ID** is the identity in the cloud. `inputs` are what the program asked for, and `outputs` are what the provider returned.

At a preview, the engine compares the inputs of the program with the inputs in the state. It does **not** ask the cloud. So a manual change stays unseen until you refresh, which a later lesson covers.

### Where the state lives

| Backend | Command | Points |
|---|---|---|
| Pulumi Cloud | `pulumi login` | locks, history, rights, no setup |
| S3 | `pulumi login s3://example-state` | your storage, your rights |
| Azure, Google | `azblob://...`, `gs://...` | the same |
| Local folder | `pulumi login --local` | only for practice |

With your own bucket, you are the operator: turn on versioning and encryption, limit who can read it, and never let two teams share one bucket without separate rights. State files contain addresses, settings and encrypted secrets, so they are sensitive.

### Locks

Two updates of one stack at the same time could both write the state, and one would lose. So Pulumi locks the stack. The second person sees a message that another update is in progress.

If a process was killed, the lock can remain. First make sure that nobody is working. Then:

```bash
pulumi cancel --stack prod
```

Never do this only because you do not want to wait. If the other update is still alive, the state can be damaged.

### When an update breaks in the middle

Pulumi does **not** roll back. If the third of five resources fails, the first two exist and are in the state. You correct the error and run `pulumi up` again, and it goes on from there. This differs from CloudFormation, which returns to the old state.

If the program or the machine died during an API call, the state contains **pending operations**: Pulumi started to create something and does not know the end. The next command warns you. Run `pulumi refresh`, which asks about each case. Look into the cloud: if the resource exists, give its ID, otherwise clear the entry. Otherwise you may keep a resource that nobody manages.

### Editing the state

Sometimes the state must change, but not the cloud:

| Command | Purpose |
|---|---|
| `pulumi state unprotect URN` | remove the protection of a resource |
| `pulumi state delete URN` | forget a resource without deleting it |
| `pulumi state move --source A --dest B URN` | give a resource to another stack |
| `pulumi state rename URN newname` | change the logical name |
| `pulumi stack import --file backup.json` | write a corrected state |

URNs contain `::` and sometimes `$`, so put them in single quotes in the shell. Make an export before each of these commands. Edit JSON by hand only as the last way.

### Changing the backend

Export the stack with `--show-secrets`, log in to the new backend, create the stack there, and import the file. With `--show-secrets`, the file contains plain secrets, because the new stack has another key. Delete it afterwards. Then run a preview, which must show no change.

### Exercise

A colleague removed the folder with the local state of a test stack. The three queues still exist in AWS. What does `pulumi up` do, and which two ways out do you have?

### Solution

The state is empty, so Pulumi creates three new queues. Auto-naming gives them new names, so there is no error, and that is dangerous: the old queues run on without an owner.

For a test system, delete the old queues by hand and go on with the new ones. If the old ones hold something important, import them into a new stack before you run `up`. Afterwards, move the state to a shared backend with versions, so that a lost folder cannot do this again.

### Key points

- The state connects logical names with real IDs.
- A normal preview compares the program with the state and does not ask the cloud.
- A failed update is not rolled back, so correct the error and run up again.
- Cancel a lock only when you know that nobody is working.
- Export before you change the state.

### Questions

Question: What happens if the state of a stack is lost?
Answer: Pulumi no longer knows that it owns the resources. The next update creates everything again, which gives duplicates or name conflicts. You restore a backup of the state or import the existing resources.

Question: A pulumi up failed after half of the resources. What is the situation, and what do you do?
Answer: The finished resources exist and are recorded, because there is no automatic rollback. I read the error, correct the program or the rights, and run up again. If the process was killed, I also check the pending operations with a refresh.

Question: Why does Pulumi not notice a change that somebody made in the cloud console?
Answer: A preview compares the inputs of the program with the inputs stored in the state, and it does not read the real resource. pulumi refresh reads the real resources and updates the state. After that, the difference to the program is visible.

## Resource options and renaming without loss
You only wanted to tidy up. You renamed a variable and the logical name of a table, and the preview wants to delete the production table. Resource options solve this and similar cases.

### Why a new name means a new resource

Pulumi finds a resource in the state by its URN. The URN contains the logical name and the types of all parents. If you change the name, or move the resource into a component, the URN is new. The engine sees one resource that disappeared and one that appeared.

```python
def urn(stack, project, types, name):
    return f"urn:pulumi:{stack}::{project}::{'$'.join(types)}::{name}"


TABLE = "aws:dynamodb/table:Table"
state = {urn("prod", "shop", [TABLE], "orders"): "orders-8c1d2e4"}


def lookup(new_urn, aliases=()):
    for candidate in (new_urn, *aliases):
        if candidate in state:
            return "keep " + state[candidate]
    return "create, and delete what is left over"


moved = urn("prod", "shop", ["shop:infra:Storage", TABLE], "orders")
print(moved)
print(lookup(moved))
print(lookup(moved, aliases=[urn("prod", "shop", [TABLE], "orders")]))
```

Output:
```text
urn:pulumi:prod::shop::shop:infra:Storage$aws:dynamodb/table:Table::orders
create, and delete what is left over
keep orders-8c1d2e4
```

An **alias** tells the engine the former identity:

```typescript
import * as pulumi from "@pulumi/pulumi";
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

If the resource moved into a component, the alias is `{ parent: pulumi.rootStackResource }`, which means "it had no parent before". Keep the alias until all stacks were updated once. After that, you can remove it.

### The options

| Option | Purpose |
|---|---|
| `protect` | refuse to delete or replace |
| `aliases` | former names or parents |
| `parent` | place in the tree of resources |
| `dependsOn` | an order without passing a value |
| `provider` | another Region or account |
| `ignoreChanges` | do not react to certain properties |
| `replaceOnChanges` | replace when certain properties change |
| `deleteBeforeReplace` | delete the old one first |
| `retainOnDelete` | forget the resource but leave it in the cloud |
| `customTimeouts` | more time for slow resources |
| `import` | take over an existing resource |

### Protection

`protect: true` makes any plan that would delete the resource fail, also `pulumi destroy`. To delete it on purpose, set it to `false`, run `pulumi up`, and only then remove the resource. Two steps make an accident unlikely. It protects against Pulumi only. Use the deletion protection of the service as well.

### Order and replacement

Passing an output already sets the order. Use `dependsOn` only when no value is passed, for example when a server needs a policy to exist before it starts.

For a replacement, Pulumi first creates the new resource and then deletes the old one. That avoids a gap. If you use a fixed physical name, both would collide. Then `deleteBeforeReplace: true` turns the order round, with a gap in the service. A generated name is better.

### Ignoring changes

An autoscaler changes the number of tasks. Without a rule, each `pulumi up` could set it back.

```typescript
const service = new aws.ecs.Service("web", {
  cluster: cluster.arn,
  taskDefinition: task.arn,
  desiredCount: 2,
}, { ignoreChanges: ["desiredCount"] });
```

Now `2` is only the value at creation. Use this option for properties that have another owner. If you use it to hide a difference that you do not understand, you only postpone the problem.

### Exercise

You want to stop managing a bucket with Pulumi, but the bucket must stay. Deleting the code would delete the bucket. Give two ways.

### Solution

First way: add `retainOnDelete: true` to its options and run `pulumi up`. Then remove the resource from the code and run `up` again. Pulumi drops it from the state and leaves the bucket alone.

Second way: run `pulumi state delete 'URN'`, which only forgets it, and remove the code before the next `up`. If the code stays, Pulumi would create a second bucket. The first way is visible in Git and works for all stacks, so it is better for a team.

### Key points

- The URN is the identity, so new names or parents need an alias.
- protect makes deletion a decision in two steps.
- dependsOn is only for dependencies without a value.
- ignoreChanges is for properties that another system owns.
- retainOnDelete removes a resource from Pulumi but not from the cloud.

### Questions

Question: You renamed a resource in the code, and the preview shows a delete and a create. How do you fix it?
Answer: The logical name is part of the URN, so Pulumi sees another resource. I add an alias with the old name, and the preview should show no replacement. After all stacks were updated, the alias can go.

Question: What does ignoreChanges do, and when is it right?
Answer: Pulumi keeps the old value of these properties and does not react to a new one in the program. It is right when another system owns the property, such as an autoscaler. It is wrong as a way to hide an unexplained difference.

Question: Why does Pulumi create the new resource before it deletes the old one?
Answer: Others can switch to the new resource without a gap. It needs a free physical name, which auto-naming provides. With fixed names, you need deleteBeforeReplace and accept an interruption.

## Reading existing resources and other stacks
Not everything belongs to your program. The network was made by another team, and the base image is published by the vendor. You need their IDs without managing them.

### Functions of a provider

Providers offer functions that read. Their names begin with `get`. Each has two forms.

```typescript
import * as aws from "@pulumi/aws";

const zones = await aws.getAvailabilityZones({ state: "available" });

const image = aws.ec2.getAmiOutput({
  mostRecent: true,
  owners: ["amazon"],
  filters: [{ name: "name", values: ["al2023-ami-2023*-x86_64"] }],
});

const server = new aws.ec2.Instance("web", {
  ami: image.id,
  instanceType: "t3.small",
  availabilityZone: zones.names[0],
}, { ignoreChanges: ["ami"] });
```

The plain form, `getAvailabilityZones`, returns a promise with plain values. You can use the result in a loop or a condition. Because of the `await`, the project must use ES modules, or the code must stand inside an async function. The form with `Output` at the end accepts outputs as arguments and returns an output. Use it when the question depends on a resource that this program creates.

Note the option at the end. `mostRecent` gives another image next month, and a new image means a new server. Without `ignoreChanges`, a harmless edit would replace the server by surprise. A cleaner way is to put the image ID into the configuration and change it on purpose.

These functions run at **every** preview. They need read rights, and they make previews slower.

### Reading a resource as an object

Every resource class has a static method `get`. It returns an object with the outputs of an existing resource, which Pulumi reads but never changes:

```typescript
const vpc = aws.ec2.Vpc.get("shared", "vpc-0123456789abcdef0");
```

### Values from another stack

If the other resource is also managed by Pulumi, read the outputs of its stack. The network project exports what others may use:

```typescript
export const vpcId = vpc.id;
export const privateSubnetIds = subnets.map((subnet) => subnet.id);
```

The application project reads them:

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

const env = pulumi.getStack();
const network = new pulumi.StackReference(`example-org/network/${env}`);
const vpcId = network.requireOutput("vpcId") as pulumi.Output<string>;

const group = new aws.ec2.SecurityGroup("web", { vpcId });
```

The name has three parts: organization, project and stack. With your own storage as the backend, the organization is always the word `organization`.

`requireOutput` stops with an error if the output does not exist. `getOutput` gives an empty value, which leads to strange errors later.

### What a stack reference does not do

- It does not check who uses an output. If the network team removes `vpcId`, your next update fails. CloudFormation exports would have prevented it. So treat outputs like a public interface: add new ones first, and remove old ones after everybody moved.
- It does not start an update of the consumers. If the network changes an ID, your stack knows it only at its next `pulumi up`.
- The reader needs access to the state of the other stack. That may be more than you want to give. A neutral place such as Parameter Store separates the teams better.

| Way | Good when |
|---|---|
| Configuration value | it changes almost never |
| Provider function | the thing is not managed by Pulumi |
| Stack reference | both sides use Pulumi and trust each other |
| Parameter Store or similar | teams use different tools |

### Layers must have one direction

Network, then data, then applications. If the network also reads something from an application stack, no stack can be built first, and a new environment cannot be created. Draw the references once. If you find a circle, move the shared part into a stack below both.

### Exercise

An application reads `privateSubnetIds` from the network stack. The network team wants to split them into `appSubnetIds` and `dbSubnetIds`. Describe the order of the changes for both teams.

### Solution

1. The network team adds the two new outputs, keeps the old one, and runs `up` for all environments.
2. The application teams change to the new outputs. Their previews should show no change if the IDs are the same.
3. The network team searches the code of all teams for the old name and asks in the common channel.
4. Then it removes `privateSubnetIds`.

If step 4 came first, all consumers would fail at their next update, with `requireOutput` at least with a clear message.

### Key points

- Functions with get read existing things, and the Output form accepts values that are not known yet.
- "Most recent" lookups change over time and can replace servers.
- A stack reference reads outputs of another stack but does not protect them.
- References between stacks must have one direction.

### Questions

Question: What is the difference between aws.ec2.getAmi and aws.ec2.getAmiOutput?
Answer: getAmi takes plain values and returns a promise with plain values. getAmiOutput accepts outputs as arguments and returns an output. You need the second form when the lookup depends on a resource of the same program.

Question: How do two Pulumi stacks share a value, and what is the risk?
Answer: One exports it, and the other reads it with a StackReference. Nothing warns the owner when somebody still uses the output, so removing it breaks consumers later. Outputs should be changed in the order add, move, remove.

Question: A preview suddenly wants to replace a server, although nobody changed the code. What may be the reason?
Answer: A lookup such as the most recent image returned a new value, or a provider version changed a default. The diff shows the property. Pin the image ID in the configuration, and keep the lock file of the package manager in Git.
