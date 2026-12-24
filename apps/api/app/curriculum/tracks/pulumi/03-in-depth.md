---
title: Reuse, tests and operation
level: advanced
---

## Component resources and packages
Each of your ten services needs a queue, a second queue for failed messages and an alarm. Copying forty lines ten times leads to ten slightly different versions. A **component resource** groups several resources behind one name with a few settings.

### Writing a component

```typescript
import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

export interface JobQueueArgs {
  alarmTopicArn: pulumi.Input<string>;
  maxTries?: number;
}

export class JobQueue extends pulumi.ComponentResource {
  readonly url: pulumi.Output<string>;
  readonly arn: pulumi.Output<string>;

  constructor(name: string, args: JobQueueArgs,
    opts?: pulumi.ComponentResourceOptions) {
    super("shop:infra:JobQueue", name, {}, opts);
    const child = { parent: this };

    const failed = new aws.sqs.Queue(`${name}-failed`, {}, child);
    const queue = new aws.sqs.Queue(name, {
      redrivePolicy: pulumi.jsonStringify({
        deadLetterTargetArn: failed.arn,
        maxReceiveCount: args.maxTries ?? 5,
      }),
    }, child);
    new aws.cloudwatch.MetricAlarm(`${name}-failed`, {
      namespace: "AWS/SQS",
      metricName: "ApproximateNumberOfMessagesVisible",
      dimensions: { QueueName: failed.name },
      statistic: "Maximum", period: 60, evaluationPeriods: 1,
      threshold: 0, comparisonOperator: "GreaterThanThreshold",
      alarmActions: [args.alarmTopicArn],
    }, child);

    this.url = queue.url;
    this.arn = queue.arn;
    this.registerOutputs({ url: this.url, arn: this.arn });
  }
}
```

- The text `"shop:infra:JobQueue"` is the **type token**. It is part of the URN of the component and of all its children, so do not change it later.
- `{ parent: this }` puts each child under the component. If you forget it, the child appears at the top level, and options such as `protect` or `provider` on the component do not reach it.
- Names of children begin with the name of the component. With fixed names, a second `JobQueue` would clash.
- `registerOutputs` says that the component is complete.
- `args` use `pulumi.Input`, so that callers can pass outputs of other resources.

Using it takes a few lines:

```typescript
const mails = new JobQueue("mails", { alarmTopicArn: topic.arn });
const orders = new JobQueue("orders", {
  alarmTopicArn: topic.arn, maxTries: 3,
});
```

### What belongs into a component

Good components express a decision of your team: "a queue always has a place for failed messages and an alarm". They have few settings and safe defaults. A component that only passes twenty arguments to one resource adds nothing.

Do not hide what readers must know. If the component creates something expensive or public, its name or its documentation must say so.

### Moving existing resources into a component

The new parent changes the URN of each child, so Pulumi would replace them. Give each moved child an alias, `aliases: [{ parent: pulumi.rootStackResource }]`, and check that the preview shows no deletion. This is the most frequent accident when teams start with components.

### Changing resources of a component from outside

Sometimes the caller needs one setting that the component does not offer. The option `transforms` gives a function that receives each child before it is registered and may change it:

```typescript
new JobQueue("reports", { alarmTopicArn: topic.arn }, {
  transforms: [(args) => {
    if (args.type === "aws:sqs/queue:Queue") {
      args.props.messageRetentionSeconds = 1209600;
      return { props: args.props, opts: args.opts };
    }
    return undefined;
  }],
});
```

This is useful for rules such as tags on everything. If many callers need it, add a real argument.

### Sharing

Inside one language, publish the component as a normal package with a version, in your private registry. A service then upgrades when it wants to. For teams with several languages, Pulumi can build one component package and generate clients for the other languages. `pulumi package add` adds such a package to a project. It can also make a local client for a Terraform provider that has no Pulumi package yet.

### Exercise

A component sets the name of its queue with `new aws.sqs.Queue("jobs", ...)` and without a parent. Name two problems that appear with the second use of the component.

### Solution

The second component registers another queue with the logical name `"jobs"` and the same type and no parent, so both have the same URN. Pulumi stops with a "duplicate resource URN" error. And because the parent is missing, options on the component, such as another provider or `protect`, do not reach the queue. Use `${name}` in the logical name and `{ parent: this }`.

### Key points

- A component groups resources behind one name with few settings.
- Children need the component as parent, and names that begin with its name.
- The type token and the parent are part of the URN, so moving resources needs aliases.
- Share components as packages with versions.

### Questions

Question: What is the difference between a component resource and a function that creates resources?
Answer: A function works, but its resources stand side by side at the top level. A component appears as one node with children in the preview and state, passes options such as provider and protect to them, and has its own outputs. For more than two or three resources, the component is clearer.

Question: You moved resources into a new component and the preview wants to replace them. Why?
Answer: The parent types are part of the URN, so each resource has a new identity. An alias with the former parent connects the old and the new one. The preview should then show no deletion.

Question: What does registerOutputs do?
Answer: It tells the engine that the component is finished and records its outputs for the state and the display. It also makes clear where the component ends. The values that your program uses are the normal fields of the class.

## Testing: mocks, policies and real stacks
A program that compiles can still create a public bucket. Tests for infrastructure exist at three levels, and each finds something that the others cannot.

| Level | Time | Finds |
|---|---|---|
| Unit test with mocks | seconds | wrong logic, missing settings |
| Policy in the preview | with each preview | broken company rules, whoever wrote the code |
| Test stack in the cloud | minutes | what the cloud really accepts, and if it works |

### Pure functions first

Much logic needs no Pulumi at all. Put it into plain functions and test them like any other code:

```typescript
function subnetsFor(zones: string[], base: number): Record<string, string> {
  if (zones.length < 2) throw new Error("need at least two zones");
  return Object.fromEntries(
    zones.map((zone, i) => [zone, `10.${base}.${i}.0/24`]));
}

console.log(subnetsFor(["eu-central-1a", "eu-central-1b"], 20));
try {
  subnetsFor(["eu-central-1a"], 20);
} catch (error) {
  console.log((error as Error).message);
}
```

Output:
```text
{ 'eu-central-1a': '10.20.0.0/24', 'eu-central-1b': '10.20.1.0/24' }
need at least two zones
```

### Unit tests with mocks

A **mock** takes the place of the engine and the cloud. You decide what each resource returns.

```typescript
import * as pulumi from "@pulumi/pulumi";
import { test, before } from "node:test";
import assert from "node:assert/strict";

pulumi.runtime.setMocks({
  newResource: (args) => ({
    id: `${args.name}-id`,
    state: { ...args.inputs, arn: `arn:test:${args.name}` },
  }),
  call: (args) => args.inputs,
});

const value = <T>(output: pulumi.Output<T>) =>
  new Promise<T>((resolve) => output.apply(resolve));

let infra: typeof import("./storage");
before(async () => { infra = await import("./storage"); });

test("invoices keep old versions", async () => {
  const settings = await value(
    infra.invoiceVersions.versioningConfiguration);
  assert.equal(settings.status, "Enabled");
});
```

The program must be imported **after** `setMocks`, or it talks to the real engine. That is why the import stands in `before`. `value` turns an output into a promise, so that a test can wait for it.

Test decisions, such as "invoices are versioned" and "production has two copies". A test that repeats each line of the program only doubles the work.

Mocks know no real rules. They accept a bucket name with capital letters, a combination that the service rejects, and a missing right.

### Policies for everybody

A **policy pack** is a program that checks each resource during a preview.

```typescript
import * as aws from "@pulumi/aws";
import { PolicyPack, validateResourceOfType } from "@pulumi/policy";

new PolicyPack("shop-rules", {
  policies: [{
    name: "logs-have-an-end",
    description: "Log groups must have a retention time.",
    enforcementLevel: "mandatory",
    validateResource: validateResourceOfType(
      aws.cloudwatch.LogGroup, (group, args, report) => {
        if (!group.retentionInDays) {
          report("Set retentionInDays, for example to 30.");
        }
      }),
  }],
});
```

```bash
pulumi preview --policy-pack ./policy
```

`mandatory` stops the update, and `advisory` only warns. Policies see all resources, also those from packages that you did not write. A message should say how to correct the problem.

### Integration tests with a real stack

A test creates a short-lived stack, checks it from outside, and destroys it:

```bash
set -euo pipefail
STACK="test-$BUILD_NUMBER"
pulumi stack init "$STACK"
trap 'pulumi destroy --yes --stack "$STACK" &&
      pulumi stack rm --yes "$STACK"' EXIT
pulumi config set --stack "$STACK" aws:region eu-central-1
pulumi up --yes --stack "$STACK"
URL=$(pulumi stack output url --stack "$STACK")
curl --fail --retry 10 --retry-all-errors "$URL/health"
pulumi preview --stack "$STACK" --expect-no-changes
```

`trap` cleans up also when a step fails. The last line proves that a second run would change nothing. A difference here points to a value that is calculated anew each time, or a setting that the cloud writes in another form.

Use a separate account for tests, and a nightly job that removes stacks that were left behind.

### Exercise

All unit tests pass. In the cloud, the update fails with "AccessDenied" when the function reads the secret. Which test would have found it, and why did the mocks not?

### Solution

Only a test with a real stack, whose check calls the function, finds it. Mocks return whatever you tell them and know no permissions. A unit test could still check that the policy document contains the ARN of the secret. That catches a forgotten statement, but not a wrong action name or a rule of the organization that forbids it.

### Key points

- Put logic into plain functions and test them directly.
- Set the mocks before you import the program.
- Policies check every resource in every preview, whoever wrote it.
- Only a real stack shows rights, limits and invalid combinations.
- Expect no changes in a second preview.

### Questions

Question: What can unit tests with mocks not find?
Answer: Everything that only the cloud knows: missing permissions, quotas, names that are taken, and settings that do not fit together. They prove that the program asks for the right things. A short-lived stack proves that these things work.

Question: What is a policy pack, and how is it different from a unit test?
Answer: It is a set of rules that runs during a preview or update against all resources of any project. A unit test belongs to one program and is written by its team. Policies are for rules of the company, such as encryption or retention times.

Question: Why should a test run a second preview after the update?
Answer: It must show no changes. If it does, the program is not deterministic or a setting never matches what the cloud stores. Such differences appear in every later preview and hide the real changes.

## Drift, import and moving from Terraform
Few teams start on an empty account. There are resources made by hand, and there may be a Terraform project. And even in a clean project, somebody changes things in the console.

### Refresh: looking at reality

A preview compares the program with the state. `pulumi refresh` compares the **state with the cloud** and writes what it finds into the state.

```bash
pulumi refresh --preview-only
pulumi up --refresh
```

The first command only shows the differences. The second refreshes and then plans in one step. Remember the direction: refresh never changes the cloud and never changes your program. After a refresh, the next preview shows how Pulumi would bring the resource back to the program.

```python
program = {"port": 443, "source": "10.0.0.0/8"}
state = {"port": 443, "source": "10.0.0.0/8"}
cloud = {"port": 443, "source": "0.0.0.0/0"}


def differences(wanted, known):
    return {key: f"{known[key]} => {value}"
            for key, value in wanted.items() if known[key] != value}


print("preview:", differences(program, state))
state = dict(cloud)
print("after refresh:", differences(program, state))
```

Output:
```text
preview: {}
after refresh: {'source': '0.0.0.0/0 => 10.0.0.0/8'}
```

If the manual change was right, write it into the program. If not, run `up`. If a resource was deleted by hand, refresh removes it from the state, and the next `up` creates it again. A nightly job with `pulumi preview --refresh --expect-no-changes` reports drift by failing.

### Importing one resource

```bash
pulumi import aws:s3/bucket:Bucket invoices example-invoices-2024
```

The parts are the type token, the logical name that you want, and the ID in the cloud. The registry page of each type says which ID it needs. Pulumi reads the resource, adds it to the state with `protect`, and prints code for your program. Paste the code, remove what is only a default, and run a preview until it shows no change.

The other way is in the code, which is good for several stacks and for reviews:

```typescript
const invoices = new aws.s3.Bucket("invoices", {
  bucket: "example-invoices-2024",
}, { import: "example-invoices-2024", protect: true });
```

After the import you can delete the `import` option. If your arguments do not match the real resource, the import fails or shows differences. Correct the code, not the bucket. For many resources, list them in a JSON file and use `pulumi import --file resources.json`.

### Coming from Terraform

You have three choices, and you can mix them.

1. **Live side by side.** Pulumi reads outputs from a Terraform state through the package `@pulumi/terraform`. The network stays in Terraform, and new applications use Pulumi. This is often the best start.
2. **Convert the code.** `pulumi convert --from terraform --language typescript --out ./infra` translates HCL. Expect to rework the result: modules and complex expressions do not become good code by themselves.
3. **Take over the resources.** `pulumi import --from terraform ./terraform.tfstate` brings the resources of a Terraform state into the Pulumi stack.

The order of a safe move: convert, import, run a preview until it shows **no change**, then remove the resources from the Terraform state with `terraform state rm`, and lock the old project. Until the last step, nobody may run `terraform apply`. Two tools that own one resource undo each other.

Move one small system first. If the only reason is taste, do not move at all. A working Terraform project is worth more than a half finished migration.

### Exercise

After an import, the preview shows this. Which line do you treat first, and how?

```text
 ~  aws:s3/bucket:Bucket   invoices  update  [diff: ~tags]
 +- aws:dynamodb/table:Table orders  replace [diff: ~hashKey]
```

### Solution

The table. A replacement would delete it with its data. The program says another key than the real table has, so the code is wrong: correct `hashKey` until the line disappears. Pulumi would refuse the deletion while `protect` is on, but do not rely on it. The tags are harmless. Either take the real tags into the code, or apply them on purpose after everything else shows no change.

### Key points

- Refresh writes reality into the state and changes neither the cloud nor the program.
- An import takes over a resource, and a preview without changes proves that the code fits.
- Convert and import Terraform projects in small parts, or let both live side by side.
- One resource has exactly one owner.

### Questions

Question: What does pulumi refresh do?
Answer: It reads the real resources from the cloud and updates the state to match. It does not change resources or code. The next preview then shows the difference between the program and reality, so you can correct one of them.

Question: How do you bring a manually created database under Pulumi?
Answer: With pulumi import, or with the import option in the code, giving the type and the ID. Then I adjust the code until a preview shows no change, and leave protect on. The database itself is not touched during this work.

Question: How would you migrate from Terraform to Pulumi without downtime?
Answer: Step by step, one state at a time. I convert the code, import the resources, and work until the preview is empty. Then I remove them from the Terraform state and block the old pipeline. The resources never change, only the tool that owns them.

## Pipelines and the Automation API
On a laptop, you see the preview and press yes. In a team, the preview belongs in the pull request, and production is changed only by the pipeline.

### The pipeline

1. **Pull request:** install packages from the lock file, compile, run unit tests, run `pulumi preview` for each stack, and write the result into the pull request.
2. **Merge:** `pulumi up` for test, then checks from outside.
3. **Approval:** a person reads the preview for production.
4. **Production:** `pulumi up --yes`.

```bash
set -euo pipefail
npm ci
npm test
pulumi preview --stack example-org/shop/prod --diff --non-interactive
```

```bash
pulumi up --stack example-org/shop/prod --yes --non-interactive
```

`npm ci` installs exactly the versions of the lock file. That includes the providers, because the package and the plugin have the same version. An update of a provider can change defaults, so make it a pull request of its own.

Between the preview and the update, the world can change. Pulumi can save a plan with `pulumi preview --save-plan plan.json` and check it with `pulumi up --plan plan.json`, which stops when the update would do something else. This feature is marked as experimental, so test it before you depend on it. In every case, run only one update of a stack at a time.

### Credentials

The pipeline needs two kinds: a token for the state, such as `PULUMI_ACCESS_TOKEN`, and rights in the cloud. For the cloud, use short-lived credentials through OpenID Connect instead of stored keys. Previews of pull requests should run with read rights only. The code of a pull request runs during the preview, because it is a program. So a preview of code from strangers with strong credentials is dangerous.

### Going back

Pulumi has no undo command. Going back means that you restore the old code, look at the preview, and run `up`. Deleted data does not come back in this way.

### The Automation API

Sometimes a command line is not enough: a web page where a developer creates a test environment, or a program that makes one stack for each customer. The **Automation API** is a library that runs Pulumi from your own program.

```typescript
import { LocalWorkspace } from "@pulumi/pulumi/automation";
import * as aws from "@pulumi/aws";

async function createEnvironment(customer: string) {
  const stack = await LocalWorkspace.createOrSelectStack({
    stackName: `customer-${customer}`,
    projectName: "customer-space",
    program: async () => {
      const files = new aws.s3.Bucket("files", { tags: { customer } });
      return { bucket: files.id };
    },
  });
  await stack.setConfig("aws:region", { value: "eu-central-1" });
  const result = await stack.up({ onOutput: console.log });
  return result.outputs.bucket.value as string;
}
```

The program is a function here, not a separate project. The Pulumi command line tool must still be installed on the machine, because the library starts it. `stack.preview()`, `stack.refresh()` and `stack.destroy()` exist too.

Rules for such a service: check the input, because it becomes a stack name. Do the work in a background job, since an update can take minutes. Expect that two requests for one customer come at the same time, and handle the lock error. And plan the end: who deletes the stacks of customers who left?

### Pulling instead of pushing

In Kubernetes, the **Pulumi Kubernetes Operator** runs stacks inside the cluster and watches a Git repository. Pulumi Cloud can also run updates itself after a merge. Both keep the strong credentials out of the build system.

### Exercise

A company creates one stack for each of 300 customers with the Automation API. A new version of the program must reach all of them. How do you roll it out?

### Solution

Not all at once. Run a preview for all stacks and collect the plans. Stop if any plan contains a replacement or a deletion that you did not expect. Then update one test customer, check it from outside, then five, then groups of twenty, with a limit for parallel updates because of API limits. Save for each stack which version it has and if it succeeded. Stop when the number of failures passes a small limit. After the correction, the same job continues with the stacks that still have the old version.

### Key points

- The preview belongs in the pull request, and production is changed by the pipeline only.
- Provider versions come from the lock file, and their updates are separate changes.
- A preview runs code, so treat unknown pull requests with care.
- The Automation API runs stacks from your own program.
- Going back means applying the old code again.

### Questions

Question: How do you review an infrastructure change in Pulumi?
Answer: The pipeline runs a preview with diff for each stack and adds it to the pull request. I read the code and the preview, and look first at replacements and deletions. The code alone does not show how it meets the present state.

Question: What is the Automation API, and when do you use it?
Answer: A library that creates, updates and destroys stacks from a normal program. It fits self-service portals, one environment for each customer, and complex test setups. For a normal project with a few stacks, the command line in a pipeline is simpler.

Question: Why is a preview for a pull request from an unknown person a security risk?
Answer: The preview executes the program and its packages. Harmful code could read the credentials of the pipeline or call the cloud. Such previews need an approval, or they run without secrets and with read rights at most.

## Inside the engine, and troubleshooting
When something strange happens, it helps to know which part does what. This lesson follows one `pulumi up` from start to end, and then goes through the errors that you will meet.

### What happens during an update

1. The command line tool reads the settings, takes the lock and loads the state.
2. It starts the **language host**, a process that runs your program with Node.js, Python or another runtime.
3. Each `new` sends a **registration** to the engine: type, name, inputs, options and dependencies.
4. The engine calculates the URN and looks it up in the state. It asks the provider to check the inputs, and then for a **diff**: nothing, update or replacement.
5. The engine calls `create` or `update` on the provider. The results go to the state and back to your program, where outputs get their values and functions in `apply` run.
6. When the program has ended, the engine deletes everything in the state that was not registered.

The last step explains a danger. If your program ends early without an error, for example because a list is empty, all resources that were not registered are deleted.

```python
def update(state, registered):
    seen = []
    for name, inputs in registered:
        if name not in state:
            seen.append(f"create {name}")
        elif state[name] != inputs:
            seen.append(f"update {name}")
        state[name] = inputs
    wanted = {name for name, _ in registered}
    for name in [name for name in reversed(state) if name not in wanted]:
        del state[name]
        seen.append(f"delete {name}")
    return seen


state = {}
print(update(state, [("net", 1), ("queue", 1), ("worker", 1)]))
print(update(state, [("net", 1), ("queue", 2), ("worker", 1)]))
services = []
print(update(state, [("net", 1), *services]))
```

Output:
```text
['create net', 'create queue', 'create worker']
['update queue']
['delete worker', 'delete queue']
```

### Seeing more

```bash
pulumi up --diff
pulumi up --logtostderr --logflow -v=9 2> pulumi.log
pulumi preview --target 'urn:pulumi:dev::shop::aws:sqs/queue:Queue::jobs'
pulumi about
```

The verbose log contains requests and can contain secrets, so do not share it without a check. `--target` limits the work to one resource, which helps in an emergency. As a habit, it hides differences.

### Frequent errors

| Message or effect | Cause and way out |
|---|---|
| `duplicate resource URN` | two resources with the same type, parent and name |
| `Missing required configuration variable` | a value for this stack was never set |
| `the stack is currently locked` | another update runs, or an old lock remains |
| `pending operations` | an update was killed: refresh, and check the cloud |
| `already exists` | a fixed name, or the resource was made outside: import it |
| `Calling [toString] on an [Output<T>]` | an output was used as text |
| `incorrect passphrase` | the wrong phrase, or none, in the environment variable |
| `cannot be deleted ... protected` | first set `protect` to false and run `up` |
| the same change in each preview | a value that differs each time, or that the cloud stores differently |

For an error from the cloud, read the text of the provider at the end of the message. "Access denied" is a question of the credentials: check with the tool of the cloud who you are. Often the wrong account is active.

### Endless differences

Your program writes a policy with one item in a list, and the service stores it as a plain text. The next preview shows a change, although nothing is wrong. Use `--diff` to see the exact property. Then write the value in the form that the service returns. Use `ignoreChanges` only if that is impossible.

### Speed

Pulumi works on many resources at once, and the dependencies set the limit. If a preview is slow, look for many `get...` calls, for very large stacks, and for a slow start of the program. Splitting a stack with 2000 resources helps more than any option. `--parallel 5` makes it slower on purpose, when the cloud answers with "rate exceeded".

### Exercise

A program reads a list of customers from a file and creates one bucket for each. The file was empty by mistake. What would `up` do, and how do you protect yourself in the code?

### Solution

It would register no buckets, so the engine would delete all of them. The preview shows many `-` signs, but in a pipeline nobody may look. Three protections: the program throws an error when the list is empty, the buckets have `protect: true`, and the pipeline stops when a preview contains deletions, unless a person approves. The first is one line:

```typescript
if (customers.length === 0) {
  throw new Error("customers.json is empty, refusing to continue");
}
```

### Key points

- The program registers wishes, and the engine compares, orders and calls providers.
- What a program no longer registers is deleted at the end.
- An early end without an error is dangerous, so check your input.
- The diff option shows the exact property behind a change.
- Verbose logs can contain secrets.

### Questions

Question: What happens inside Pulumi when you run pulumi up?
Answer: The language host runs the program, which registers resources with the engine. The engine compares each one with the state, asks the provider for a diff, and creates or updates it in the order of the dependencies. At the end, it deletes resources that are in the state but were not registered, and writes the state.

Question: What does a pending operation in the state mean?
Answer: Pulumi started a create, update or delete and never recorded the result, normally because the process was killed. The resource may or may not exist. I run a refresh, check the cloud, and enter the ID or clear the entry.

Question: The preview shows the same small change in each run. How do you solve it?
Answer: I look at the property with the diff option. Either the program calculates a new value each time, or the service stores the value in another form. I make the code match the stored form, and use ignoreChanges only as the last way.
