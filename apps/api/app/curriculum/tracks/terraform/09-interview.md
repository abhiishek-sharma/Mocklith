---
title: Terraform interview preparation
level: advanced
---

## Quick review, surprising facts and OpenTofu
Interviews about Terraform nearly always begin with state, then come `count` and `for_each`, modules, and a story about something that went wrong. This lesson collects the facts for the last evening. The next one has longer scenarios.

### Commands in one table

| Command | Effect | Changes real objects? |
|---|---|---|
| `init` | providers, modules, backend | no |
| `validate` | checks syntax and types | no |
| `plan` | shows what would change | no |
| `apply` | carries out changes | yes |
| `destroy` | deletes everything in the state | yes |
| `fmt` | layout of the code | no |
| `output` | shows results | no |
| `console` | tries expressions | no |
| `test` | runs tests | yes, if they apply |
| `state mv`, `state rm` | change the memory | no |
| `force-unlock` | removes a stuck lock | no |

### Facts that surprise people

1. `sensitive = true` does not keep a value out of the state.
2. Deleting a block with `prevent_destroy` deletes the protection too, and then the object.
3. The order of blocks and files has no meaning. Only references count.
4. Without a lock file in Git, two machines can use different providers.
5. The lock file does not cover modules.
6. A failed apply keeps what it has created. There is no rollback.
7. Removing an optional and computed argument changes nothing.
8. `for_each` does not accept a list, and its keys must be known in the plan.
9. A check block that fails does not stop the run.
10. A plan can run foreign code, through providers and the data source `external`.
11. Changes by hand are found only for objects in the state.
12. `terraform refresh` is deprecated in favor of `apply -refresh-only`, because it changed the state without a question.

### Pairs that are easy to mix up

| Pair | Difference |
|---|---|
| variable and local | from outside, or only inside |
| resource and data source | managed, or only read |
| `count` and `for_each` | by position, or by key |
| `moved` and `import` | rename in the state, or take in an object |
| `state rm` and `destroy` | forget, or delete |
| `-replace` and `replace_triggered_by` | once, or a lasting rule |
| `precondition` and `check` | stops, or warns |
| `file` and `templatefile` | text as it is, or filled with values |
| workspace and folder | same backend, or fully separated |

### Terraform and OpenTofu

OpenTofu began in 2023 from the last open source version of Terraform, 1.5. Since then, both have grown on their own paths. For most projects, `tofu plan` works on the same files.

| Topic | Terraform | OpenTofu |
|---|---|---|
| License | Business Source License | Mozilla Public License 2.0 |
| Maintained by | HashiCorp, part of IBM | a community under the Linux Foundation |
| State encryption by the tool | no, by the backend | yes, since 1.7 |
| Variables in backend and module source | restricted | allowed if known at init, since 1.8 |
| `for_each` on provider blocks | no | since 1.9 |
| `-exclude` for plan and apply | not in most versions | since 1.9 |
| Files only for one tool | no | `.tofu` files |
| Hosted product | HCP Terraform | services of several companies |

A switch from Terraform 1.5 or older is easy. With newer versions, check which features you use, make a copy of the state, and test with a plan that must be empty. Going back gets harder, the more special features of one side you use. In an interview, a calm comparison is better than a side in a dispute.

### Style that shows experience

- You always speak of the **plan** when you describe a change.
- You mention who may apply, and with which credentials.
- You ask how big the state is and who owns it.
- You prefer blocks (`moved`, `import`, `removed`) to state commands.
- You know when **not** to use Terraform.

### A plan for the last days

1. Build the project of the last chapter again from memory. Note where you had to look.
2. Take the outputs of five plans and explain each line aloud.
3. Write a nested `for` with `flatten` on paper.
4. Prepare two stories: a mistake with Terraform and what you changed after it, and a decision with its reasons.
5. Answer the scenarios of the next lesson aloud, before you read the solutions.

If you have no work experience with it, the project gives you honest stories: the proxy with the old address, or the network that could not be deleted.

### Exercise

Say for each statement whether it is true, and why: (a) `terraform plan` never changes anything anywhere. (b) After `terraform state rm`, the server is gone. (c) Two folders can manage the same bucket if both have the same arguments. (d) A module can read the variables of the root module.

### Solution

- (a) Mostly true for the infrastructure, but not fully. A plan takes the lock, and it can run programs through an `external` data source or a provider. So it is not harmless with foreign code.
- (b) False. Only the memory is gone. The server runs on, and if the block is still in the code, the next apply creates a second one.
- (c) Technically it works for a while, but it is a mistake. As soon as one folder changes something, the other wants to undo it, and a destroy in one takes the bucket from both. One owner per object.
- (d) False. A module sees only its own variables, local values and what is passed in the call.

### Key points

- State questions come first: what it is, where it lives, who may read it, how it is locked.
- Terraform has no rollback, and you always move forward with a new plan.
- OpenTofu is an open fork with nearly the same language and some features of its own.
- Prepare true stories about a mistake and a decision.

### Questions

Question: What are the most important differences between Terraform and OpenTofu?
Answer: The license and who controls the project: Terraform uses the Business Source License, and OpenTofu is open source under the Linux Foundation. The language is nearly the same. OpenTofu has added state encryption, variables in backend blocks and for_each for providers, while Terraform is tied to HCP Terraform with features such as Stacks.

Question: Does Terraform roll back when an apply fails?
Answer: No. Everything created or changed before the error stays and is recorded in the state. You fix the cause and apply again, which continues with the rest, or you revert the code and apply that as a new change. A saved older state does not undo real changes.

Question: What is the difference between terraform state rm and terraform destroy -target?
Answer: state rm removes the object from the state, and the real object continues to exist without management. destroy with a target deletes the real object and then removes it from the state. For the first case, a removed block with destroy = false is the reviewed way.

Question: Which parts of a Terraform project would you check first when you join a team?
Answer: Where the state is stored and who can access it, whether versions and locking are on, how states are divided, which versions are pinned, how applies happen and with which credentials, and whether a plan on the main branch is empty today. The last point shows the health of the project at once.

Question: Why do many teams forbid terraform apply from laptops?
Answer: Laptops have different versions and uncommitted code, need powerful credentials, and leave no record. A pipeline applies only reviewed code from the main branch, with a role of its own, one run at a time, and with a stored plan. For emergencies there is a documented exception.

## Scenarios and tasks with full answers
In the second half of an interview you get a situation or a piece of code. Interviewers watch your order of steps: do you look at the plan first, do you protect data, do you ask who else is affected? Try each task for five to ten minutes before you read on.

### A pattern for answers

1. **Stop** further changes, if something is broken.
2. **Look**: plan, state, reality, history.
3. **Explain** the cause with the model of code, state and reality.
4. **Repair** with the smallest safe step, and prove it by a plan.
5. **Prevent** the next time.

### Read a plan aloud

A frequent task is a printed plan and the question "would you approve this?". Practice with this one:

```text
  # aws_db_instance.main will be updated in-place
  ~ resource "aws_db_instance" "main" {
      ~ apply_immediately = false -> true
      ~ instance_class    = "db.m7g.large" -> "db.m7g.xlarge"
    }

  # aws_security_group.app must be replaced
-/+ resource "aws_security_group" "app" {
      ~ name = "app" -> "orders-app" # forces replacement
    }

  # aws_iam_role_policy.app will be destroyed
  # (because aws_iam_role_policy.app is not in configuration)

Plan: 1 to add, 1 to change, 2 to destroy.
```

A good answer goes through it like this.

1. **Database.** It says "in-place", so no data is lost. But a new size needs a restart, and `apply_immediately` makes it happen now and not in the maintenance window. I would ask whether an interruption at this hour is agreed. "Updated in-place" does not mean "without an interruption".
2. **Security group.** A new name forces a replacement. The old group is in use, so the destroy will probably hang and fail. Is the new name worth it? If yes, then with a name prefix and `create_before_destroy`.
3. **Role policy.** It disappears from the code. Was it moved, renamed or really deleted? If the app needs it, it loses its rights at once. A `moved` block may be missing.

The conclusion: not approved in this form. Divide it into three changes, and do the database in a time window.

### Questions to ask back

Interviewers leave out facts on purpose. These questions show that you have worked with it:

- How many states are there, and what is in this one?
- Who and what else changes these objects?
- Is there a backup, and when was it last restored?
- Which versions of Terraform and of the providers are in use?
- Can the service be interrupted, and when?

### What a weak answer looks like

It begins with a command, such as "I would run `state rm`", before the cause is known. It uses `-target` or `-force` as the first idea. It repairs the state and forgets the code, so that the next run breaks it again. And it ends with the repair and says nothing about how to prevent it.

### Exercise

Scenario 1. On Friday at 17:00 a colleague merges a pull request. The pipeline has destroyed the production database and is creating an empty one. What do you do, in which order, and what do you change afterwards?

### Solution

First stop everything: no more applies, and put the app into maintenance, so that no new data goes into the empty database. Tell the people who must know.

Then restore. A final snapshot, automated backups or point in time recovery give a **new** database with another name. Check the data, and connect the app to it. In Terraform, take the restored object into the state: `state rm` or a `removed` block for the empty one, and an `import` for the restored one, until the plan is empty.

Then find the cause in the old plan. There was a line with "forces replacement" that nobody read, or a rename without a `moved` block.

For the future: deletion protection in the platform, `prevent_destroy`, a rule in the pipeline that stops deletions of databases without a second approval, a summary of the plan with deletions on top, databases in a state of their own, and a tested restore. "People must be more careful" is not an answer.

### Exercise

Scenario 2. The state file in the bucket is empty. 180 resources are running. The versioning of the bucket is on. What do you do? And if it were off?

### Solution

Stop all runs, since the next apply would try to create 180 things again. Find out what emptied the state, for example a push from a wrong folder or a mistake with `-migrate-state`.

With versions: list the versions of the object, download the last one with a normal size, check `lineage` and the number of resources with `jq`, raise its `serial`, and push it. A plan should then be empty, or show only what changed since that version.

Without versions: look for copies, such as a file `terraform.tfstate.backup`, the folder of a build job, or a colleague's `state pull`. Otherwise import. Write import blocks with `for_each`, with the IDs from the inventory of the cloud, layer by layer. In the meantime nobody changes anything. Then turn on versions on the same day.

### Exercise

Task 3. This code should create a DNS record for each server. The plan fails with "Invalid for_each argument". Why, and how do you repair it?

```hcl
resource "aws_instance" "app" {
  count         = 3
  ami           = var.ami_id
  instance_type = "t4g.small"
}

resource "aws_route53_record" "app" {
  for_each = toset(aws_instance.app[*].private_ip)
  zone_id  = var.zone_id
  name     = "app-${each.key}"
  type     = "A"
  ttl      = 60
  records  = [each.value]
}
```

### Solution

The addresses exist only after the servers are created. The keys of `for_each` must be known in the plan, so Terraform cannot continue. The key would be bad anyway, because an address changes when a server is replaced.

```hcl
locals {
  servers = toset(["a", "b", "c"])
}

resource "aws_instance" "app" {
  for_each      = local.servers
  ami           = var.ami_id
  instance_type = "t4g.small"
}

resource "aws_route53_record" "app" {
  for_each = aws_instance.app
  zone_id  = var.zone_id
  name     = "app-${each.key}"
  type     = "A"
  ttl      = 60
  records  = [each.value.private_ip]
}
```

Now the keys are `a`, `b`, `c`, and known from the beginning. The unknown address is only in a value. You can use a resource with `for_each` directly as the `for_each` of another one. If the servers exist already with `count`, add three `moved` blocks from `aws_instance.app[0]` to `aws_instance.app["a"]` and so on.

### Exercise

Scenario 4. Your company has used the console for five years. There are 40 applications in one account. The manager wants "everything in Terraform by the end of the quarter". What do you propose?

### Solution

I would ask for the goal behind it: fewer mistakes, a second environment, an audit? Then propose an order by benefit, not everything at once.

First the base: remote state, a pipeline, roles, a few modules. Second, one rule from today: **new** things are created only by code. Third, import the parts that change often or are dangerous: network, access rights, databases. Fourth, the applications whose teams are working on them anyway. Things that will be switched off soon stay as they are, on a list.

I show progress with a number, for example the share of changes in production that come from the pipeline. It says more than the number of imported resources. And with each group, writing rights in the console are taken away, or drift will undo the work. I would say openly that 40 applications in a quarter are not realistic, and name what is.

### Exercise

Task 5. Review this module call and code. Name at least four problems.

```hcl
module "db" {
  source         = "git::https://git.example.com/infra/db.git"
  admin_password = "example-only"
}

resource "aws_security_group" "db" {
  name = "db"
  ingress {
    from_port   = 0
    to_port     = 65535
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = {
    created = timestamp()
  }
}
```

### Solution

1. The module has no `ref`, so each init can bring other code.
2. A password in the code stays in Git and lands in the state. Let the platform manage it, or use an ephemeral value.
3. The firewall opens all TCP ports to the whole world. Allow only the port of the database, and only from the security group of the app.
4. `timestamp()` changes in each run, so every plan has a difference.
5. The fixed name `db` prevents `create_before_destroy` and collides with a second copy. Use a name prefix.
6. There is no `vpc_id`, so the group is created in the default network of the account, which is probably not intended.
7. There is no description of the rule, and the team as the owner is missing in the tags.

Begin with points 2 and 3, because they are urgent. A good review has an order.

### Exercise

Scenario 6. Two teams argue. One wants a big module "platform" with all that a service needs, and the other wants only small modules. How do you decide?

### Solution

I ask who calls it and what differs. If 30 services are nearly equal, a module that takes a name, an image and a size, and creates all that a normal service needs, saves much time and enforces the rules. It should be **built from** small modules that can also be used alone. Then services with special needs combine the small ones, and the big one does not get a switch for each exception.

The signs for a wrong cut: more than about 25 variables, many `create_x` switches, or teams that copy the module to change it. I would try both with two real services, and compare the length of the call and the plan of an update. This decides better than a discussion of principles.

### Key points

- Stop, look, explain, repair with an empty plan as proof, and prevent.
- Restored databases are new objects that you must import.
- Put unknown values into for_each values and never into keys.
- Introduce Terraform by benefit and risk, and take away manual rights step by step.
- In a review, name the urgent problems first.

### Questions

Question: How do you prove that a repair of the state was successful?
Answer: With a plan that shows no changes, run with refresh and from the main branch. Then code, state and reality agree. I also compare the number of resources with the last known good state and let a second person look at it.

Question: Tell me about a risk that comes from Terraform itself.
Answer: It makes large changes easy, also wrong ones. One apply can replace a database or remove a network. That is why states are divided, plans are reviewed with deletions on top, data has protection in the platform, and only a pipeline with limited rights applies.

Question: You join a team where nobody dares to run apply, because the plan shows 60 unknown changes. What do you do?
Answer: I sort the changes: drift by hand, defaults from a newer provider, and code that was merged and never applied. For each group I bring the code to reality first, without changing objects, until the plan is empty. After that I take away manual rights and run a daily plan, so that it stays empty.

Question: When would you advise against Terraform?
Answer: For deploying applications many times a day into a cluster, for setting up software inside servers, for data in databases, and for things that live only minutes. Tools for these jobs exist and react faster. Terraform is strong for infrastructure that lives long and is changed by review.
