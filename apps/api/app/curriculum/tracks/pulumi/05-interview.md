---
title: Interview preparation
level: advanced
---

## Quick review and facts that surprise people
Interviewers often know Terraform and want to see whether you understand what is different in Pulumi. They also test whether you know the danger of a full programming language. Read this lesson on the evening before.

### The core in ten sentences

1. The program registers wishes, and the engine compares them with the state.
2. A provider translates each step into calls to one platform.
3. A project is the program, and a stack is one copy with its own settings and state.
4. An Output is a value that arrives later and carries its dependency.
5. The URN is the identity: stack, project, types of the parents, type and name.
6. New names or parents need an alias, or the resource is replaced.
7. Physical names get random characters, so that copies and replacements can live side by side.
8. Secrets are encrypted in the settings and in the state, but your own code can print them.
9. A preview does not ask the cloud, and a refresh does.
10. There is no automatic rollback, so you correct the error and run up again.

### Pairs that interviewers compare

| Pair | Difference |
|---|---|
| project and stack | program, or one instance of it |
| logical and physical name | identity in Pulumi, or name in the cloud |
| Input and Output | what an argument accepts, or what a resource returns |
| `apply` and `all` | change one value, or combine several |
| `require` and `get` | stop when missing, or return nothing |
| preview and refresh | program against state, or state against cloud |
| `protect` and `retainOnDelete` | refuse to delete, or leave it in the cloud |
| `ignoreChanges` and `aliases` | do not react to a property, or know a former name |
| component and function | node with children and options, or only code |
| mock and policy | test of one program, or rule for all programs |
| `state delete` and `destroy` | forget, or really delete |

### Pulumi, Terraform, CloudFormation

| Question | Pulumi | Terraform | CloudFormation |
|---|---|---|---|
| Language | general languages | HCL | YAML, JSON |
| State | service or own storage | own storage or service | inside AWS |
| After a failure | partial result stays | partial result stays | goes back |
| Reads the cloud before a plan | only with refresh | yes, by default | no |
| Platforms | many | many | AWS |

The fourth line surprises people who come from Terraform. `terraform plan` refreshes by default, and `pulumi preview` does not.

### Facts that surprise people

- An empty list in the input can delete all resources that the loop made.
- `if (output)` is always true.
- A resource created inside `apply` may be missing in the preview.
- `config.require` on a secret removes its protection.
- Changing the type token of a component replaces all its children.
- `Date.now()` in the program gives a change in each run.
- `protect` stops Pulumi only, and not a person in the console.
- After an import, the resource is protected.
- A preview executes code from the pull request.
- `--target` can leave a stack in a state that no version of the code describes.

### Reading code in an interview

What is wrong here?

```typescript
const names = ["orders", "mails"];
names.forEach((name, i) => {
  const table = new aws.dynamodb.Table(`table-${i}`, {
    name: name,
    attributes: [{ name: "id", type: "S" }],
    hashKey: "id",
    billingMode: "PAY_PER_REQUEST",
  });
  table.arn.apply((arn) => {
    new aws.iam.Policy(`read-${i}`, { policy: readPolicy(arn) });
  });
});
```

A strong answer names the effects:

- The logical names use positions. If `orders` is removed, `table-0` becomes `mails`. The name cannot change in place, so data is lost.
- The physical names are fixed, so a second stack in the account fails.
- The policy is created inside `apply` and may be missing in the preview.
- The tables have no `protect`.

Better: a logical name such as `orders`, no `name` argument, the policy outside of `apply` with `pulumi.jsonStringify`, and protection in production.

### Exercise

Explain in three or four sentences to a colleague who knows only Terraform: what is an Output, and what is the counterpart in Terraform?

### Solution

"In Terraform, you write `aws_sqs_queue.jobs.arn`, and the plan shows 'known after apply' when the value does not exist yet. The language does everything with such unknown values for you. In Pulumi, the program is normal code, so the unknown value must be an object: the Output. You pass it to other resources directly, and when you want to change it, you give a function to `apply`, which runs when the value is there."

### Key points

- Explain differences by their effect, such as what happens after a failed update.
- Know the URN, because most accidents come from a changed identity.
- For each feature, know one way in which it goes wrong.
- When you read code, look at names, outputs and protection first.

### Questions

Question: When would you choose Pulumi and when Terraform?
Answer: Pulumi fits teams of developers who want types, tests and shared libraries in their own language, or who create stacks from a program. Terraform fits when many people with different backgrounds read the code, since HCL is simpler and more uniform. If a team already works well with one of them, that is a strong reason to stay.

Question: Does pulumi preview guarantee that pulumi up will work?
Answer: No. The preview compares with the state and lets the provider check the inputs. Missing rights, quotas, taken names or manual changes appear only during the update. Resources that are created in apply may also be missing from the plan.

Question: What is the difference between pulumi state delete and pulumi destroy?
Answer: state delete removes the entry from the state and leaves the real resource running without an owner. destroy deletes the real resources. The first is for handing over a resource or for repairs.

Question: How do outputs of one resource decide the order of others?
Answer: Each Output knows the resource that it came from. When it is used as an input, the engine records a dependency. The dependent resource is created after the other one and deleted before it.

## Scenario questions with full answers
In a scenario, say first what you would check, then what you would do, and then how you would prevent it. A short clear order is better than many details.

### Scenario: the preview wants to delete the database

"A colleague cleaned up the code. The pipeline shows a preview for production with a deletion of the database and a creation of a new one. What now?"

"Nothing is broken yet, so I stop the pipeline and look at the diff. The two URNs tell me the reason. If only the name or the parent differs, it is a question of identity: I add an alias with the old name or parent, and run the preview again. It must show no change. If the URN is the same and the sign is a replacement, a property forces it, and the diff shows which one. Then I undo that property. Afterwards I add `protect` to the database, and a check in the pipeline that demands an approval for each deletion."

### Scenario: an update died in the middle

"The build server restarted during `pulumi up` for production. The next run says that the stack is locked."

"First I make sure that the old process is really dead and that nobody else is working. Then I export the state as a backup and run `pulumi cancel`. I expect pending operations. I run `pulumi refresh` and check each uncertain resource in the cloud. If it exists, I give its ID, or import it. Then I look at a preview. If it shows only the rest of the interrupted work, I run `up`. To prevent it, updates run on machines that are not restarted during jobs, and with one update at a time for each stack."

### Scenario: drift every Monday

"Each Monday the pipeline fails, because a security group was changed by hand at the weekend."

"I look in the audit log for who does it and why. Probably the people on call open access for their work, since they have no other way. Reverting the change each time does not solve that. I would offer a proper way, for example a session service without open ports, or an emergency entry in the code that expires. Then I limit the console rights in production and let a nightly refresh report drift, so that we learn of it on the same day and not on Monday."

### Scenario: from copies to one program

"A team has three folders with copied Pulumi programs for dev, test and prod. They have drifted apart. How do you unite them?"

"I take production as the truth, since it matters most. I compare the other folders with it and write down the differences: which are intended, and which are accidents. The intended ones become settings. Then I build one program and point it at the existing production state. The project name is part of the URN, so I keep it, or I use `pulumi stack rename` with the new project name. The preview for production must show no change. Then I do the same for test and dev, where I accept some replacements. In the end, I delete the copies, so that nobody uses them by habit."

### Scenario: self-service for developers

"Developers wait three days for a test environment. Build something."

"I ask what an environment contains and how long it lives. Then I make a component that describes one environment with few settings. The simplest version is a pipeline with a button that creates a stack with the name of the branch. If that is not enough, a small service with the Automation API does the same with a web page. Important are the limits: a maximum number for each person, tags with the owner, an end date, and a nightly job that destroys expired stacks. I would measure how long people wait before and after."

### Exercise

Answer aloud: "A stack has 1500 resources, and a preview takes twelve minutes. What do you do?"

### Solution

"I measure first: is it the start of the program, the lookups or the number of resources? A verbose log or the live display shows it. Many `get` calls can be reduced by reading once and passing the value on. If the size is the reason, I split the stack. I look for groups that change together: network, data, one project for each application. I create the new projects, move the resources with `pulumi state move` after a backup, and check that both previews are empty. Values between them go through stack references in one direction. For the daily work of a team, only its small stack remains, and that also limits the damage of a mistake."

### Key points

- Compare URNs when a preview wants to delete and create.
- Check that a process is dead before you cancel its lock.
- Solve the reason for manual changes, not only their effect.
- Prove each migration with an empty preview.

### Questions

Question: How do you protect a production stack from accidental deletion?
Answer: Several layers: protect on resources with data, deletion protection of the service itself, production rights only for the pipeline, and an approval when a preview contains deletions or replacements. Backups with a tested restore are the last layer.

Question: A provider update shows changes in 200 resources. How do you proceed?
Answer: I read the release notes and the diff, and sort the changes by kind. Often a default or a new tag field changed. I test the update in the test stack, set the old value explicitly where needed, and apply it as its own change. I do not mix it with other work.

Question: How do you move a resource from one Pulumi stack to another?
Answer: I export both states as a backup and run pulumi state move with the source, the target and the URN. Then I move the code and run a preview in both projects. Both must show no change, because the real resource stays as it is.

Question: Your team fears that Pulumi code becomes too complicated. Which rules do you propose?
Answer: Resources should be visible in the program, with components for real patterns only. Differences live in the stack settings, not in conditions on stack names. No outside calls or random values, tests for logic, and a preview in every pull request. If a reviewer cannot predict the preview, the code is simplified.
