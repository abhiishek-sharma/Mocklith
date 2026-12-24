---
title: State, environments and changes without damage
level: intermediate
---

## Remote state and locking
As long as you work alone, the state is a file in your folder. Now a colleague joins. She has no state, so her plan wants to create everything again. You send her the file. The next day you both apply, and one of you overwrites the memory of the other. The state must live in one place, and only one run at a time may change it.

### A backend

A **backend** says where the state is stored. This one uses a bucket on AWS:

```hcl
terraform {
  backend "s3" {
    bucket       = "example-terraform-state"
    key          = "orders/live.tfstate"
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
  }
}
```

After adding it, run `terraform init`. Terraform asks whether it should copy the existing state to the new place. From then on, each command reads the state from the bucket and writes it back.

| Backend | Lock |
|---|---|
| `s3` | a lock file next to the state (`use_lockfile`) |
| `azurerm` | a lease on the blob |
| `gcs` | a lock file |
| HCP Terraform, by a `cloud` block | built in |
| `http`, `pg`, `kubernetes` | yes, for special cases |
| `local` | only on this machine |

Older code for S3 uses `dynamodb_table` for the lock. This way still works in many versions, but it is deprecated. The lock file in the bucket needs Terraform 1.10 or later and no table.

### Locking

Two people run `apply` at the same moment. Both read state number 27. Both create things. Both write number 28, and the second write forgets what the first one created. A **lock** prevents this. The second run stops with:

```text
Error: Error acquiring the state lock

Lock Info:
  ID:        6f3c2a7e-0000-0000-0000-000000000000
  Path:      example-terraform-state/orders/live.tfstate
  Operation: OperationTypeApply
  Who:       dana@build-7
  Created:   2026-05-03 09:12:44 UTC
```

Read who holds the lock, and wait or ask. `-lock-timeout=5m` lets a pipeline wait for five minutes.

If a run was killed, the lock can stay. Make sure that the run is really dead. Then remove it:

```bash
terraform force-unlock 6f3c2a7e-0000-0000-0000-000000000000
```

If you do this while a run is still working, you have the accident that the lock should prevent.

### Setting up the storage

1. **Versions** on, so that you can go back to an older state.
2. **Encryption** on, with a key that you control.
3. **No public access**, and access only for the pipeline and a few people. Reading the state means reading secrets.
4. **Protection** against deletion of the bucket.
5. A record of who reads and writes.

Who creates the bucket for the state? It must exist before Terraform can use it. Create it once by a small separate configuration with a local state, then move that state into the bucket too. Or create it with a script. In both cases it is a single step in the life of the project.

### Values that you cannot write into the block

A `backend` block cannot use variables in Terraform. For several environments, leave out the parts that differ, and give them at init:

```hcl
terraform {
  backend "s3" {
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
  }
}
```

```bash
terraform init -reconfigure \
  -backend-config="bucket=example-terraform-state" \
  -backend-config="key=orders/live.tfstate"
```

`-reconfigure` forgets the earlier backend settings of this folder. `-migrate-state` copies the state to the new place. If you mix them up, you either leave the old state behind or copy it over another one, so read the question that Terraform asks.

### Going back to an older version

A bad change has damaged the state. Download the last good version from the bucket and upload it:

```bash
terraform state pull > broken.tfstate
terraform state push good.tfstate
```

`push` refuses a file with a smaller `serial` or another `lineage`. Raise the `serial` in the good file above the present one, instead of using `-force`. Then run a plan. An older state does not know the newest objects, so you may have to import some.

Remember that going back in the state does **not** undo anything in the real world. It only changes the memory.

### Exercise

Two pipelines for the same configuration start at the same time after two merges. Describe what happens without a lock, with a lock, and what the best setup is.

### Solution

Without a lock, both read the same state, plan against it, and overwrite each other's result. Objects get lost from the memory, or one apply fails with "already exists".

With a lock, the second one fails at once, or waits if `-lock-timeout` is set. But there is another problem: its plan was perhaps made before the first apply. If it is a saved plan, Terraform refuses it as stale.

The best setup is a queue in the pipeline: only one run per state, and each run makes its plan **after** it has begun. The lock stays as the last protection, for example against a person with a laptop.

### Key points

- A remote backend gives the team one state, and a lock allows one writer at a time.
- Use versions, encryption and strict access for the storage.
- force-unlock is only for a run that is surely dead.
- Restoring an older state changes the memory and not the real objects.

### Questions

Question: Why does a team need a remote backend?
Answer: Everybody and the pipeline must work with the same, newest state. A remote backend stores it in one place, encrypted and with versions, and locks it during changes. With local files, people overwrite each other or create objects twice.

Question: What does state locking protect against?
Answer: Against two runs that change the same state at the same time. Both would start from the same version, and the second write would lose what the first recorded, so that real objects are no longer known. The lock makes the second run wait or fail.

Question: A pipeline was killed, and now every run reports a state lock. What do you do?
Answer: Read in the message who holds the lock and since when. Check that this run has really ended, then use terraform force-unlock with the ID. Afterwards run a plan, because the killed run may have created objects that are not in the state.

Question: Can you use variables in a backend block?
Answer: Not in Terraform, because the backend is needed before variables are evaluated. Leave the values out and pass them with -backend-config at init. OpenTofu allows variables there if their values are known at init.

## Renaming, moving and forgetting: refactoring state
Your code has grown, and you want to clean up: better names, a module for the database, an old bucket to another project. To you, this is only text. To Terraform, the **address** is the identity of an object. If an address disappears and another appears, the plan says: destroy one, create one.

### moved blocks

```hcl
moved {
  from = aws_db_instance.db
  to   = aws_db_instance.main
}

moved {
  from = aws_sqs_queue.jobs
  to   = module.jobs.aws_sqs_queue.main
}

moved {
  from = module.app
  to   = module.app["web"]
}
```

The first renames, the second moves a resource into a module, and the third keeps the resources of a module after it got a `for_each`. The plan then shows:

```text
  # aws_db_instance.db has moved to aws_db_instance.main
    resource "aws_db_instance" "main" {
        id = "db-7F2K"
        # (45 unchanged attributes hidden)
    }

Plan: 0 to add, 0 to change, 0 to destroy.
```

This is what you want to see: moves, and zero of everything else. If a move comes with a replacement, some argument has changed too. Do moves and real changes in separate steps.

Leave the blocks in the code until each environment has been applied. In shared modules, keep them for a year or longer.

Moving to another **type**, such as from `null_resource` to `terraform_data`, works only where the provider supports it.

### removed blocks

You want Terraform to forget an object but **not** delete it, for example because another team takes over the bucket. If you only delete the block, the plan destroys it. Write this in its place:

```hcl
removed {
  from = aws_s3_bucket.archive

  lifecycle {
    destroy = false
  }
}
```

The plan says that the object will no longer be managed. After the apply, it still exists, and nobody manages it until the other team imports it. The block exists since version 1.7.

### State commands

Before these blocks existed, people used commands. They still work, and sometimes you need them.

| Command | Effect |
|---|---|
| `terraform state mv A B` | change an address |
| `terraform state rm A` | forget an object |
| `terraform state list` | show addresses |
| `terraform state replace-provider` | change the source of a provider |

The commands act at once, only on one state, and leave no trace in Git. Blocks are part of the code, they are shown in the plan, reviewed, and work for all environments and all users of a module. So blocks are the first choice.

Before any state command, make a copy:

```bash
terraform state pull > backup-$(date +%F).tfstate
```

### Moving to another state

`moved` works only within one state. To move the database from the big state "everything" to a new state "data":

1. Make sure that a plan in both places shows no changes.
2. In the new configuration, write the resource and an `import` block with the ID of the object.
3. In the old configuration, replace the resource by a `removed` block with `destroy = false`.
4. Apply the **new** one first. For a short time, both know the object. Do not change anything in this time.
5. Apply the old one, which forgets it.
6. Plan again in both. No changes means success.

Stop all other runs meanwhile. References in the old code, such as `aws_db_instance.main.address`, need a new source, for example a parameter or a data source.

### A plan for a large refactoring

1. Begin with a plan without changes. Otherwise you cannot tell your effects from old ones.
2. Change the structure in small steps, each in its own pull request.
3. For each step: the plan must say 0 to add, 0 to change, 0 to destroy.
4. Let the pipeline check it. This test on the JSON form of a plan accepts only moves:

```python
import json

plan_text = """
{"resource_changes": [
  {"address": "module.db.aws_db_instance.main",
   "previous_address": "aws_db_instance.db",
   "change": {"actions": ["no-op"]}},
  {"address": "aws_s3_bucket.logs",
   "change": {"actions": ["delete", "create"]}}
]}
"""

unwanted = [
    (item["address"], "/".join(item["change"]["actions"]))
    for item in json.loads(plan_text)["resource_changes"]
    if item["change"]["actions"] not in (["no-op"], ["read"])
]
print("refactoring is safe" if not unwanted else f"stop: {unwanted}")
```

Output:
```text
stop: [('aws_s3_bucket.logs', 'delete/create')]
```

You get the JSON with `terraform show -json tfplan`.

### Exercise

You renamed `module "database"` to `module "orders_db"`, and the plan says 7 to add and 7 to destroy. A colleague proposes `terraform state mv module.database module.orders_db` on his laptop. What do you do, and what would happen to the pull request with his way?

### Solution

Add one block:

```hcl
moved {
  from = module.database
  to   = module.orders_db
}
```

It covers all seven resources in the module. The plan must show seven moves and no destroys.

With his way, the live state changes at once, while the main branch still has the old name. The next run of the pipeline from the main branch would see `module.orders_db` in the state without code, and `module.database` in the code without state. It would destroy and create the database. The state command and the merge would have to happen at the same moment. And other environments, such as test, would need the same command by hand.

### Key points

- The address is the identity, so a rename without a moved block means destroy and create.
- moved and removed blocks are reviewed, visible in the plan, and work everywhere.
- State commands act at once and only on one state. Make a copy first.
- Do refactorings in steps whose plans have zero adds, changes and destroys.

### Questions

Question: You renamed a resource in the code, and the plan wants to destroy and create it. Why, and what is the fix?
Answer: Terraform knows an object by its address. The old address has no code any more, and the new address has no object. A moved block from the old to the new address tells it that both are the same, and the plan then shows only the move.

Question: How do you make Terraform stop managing a resource without deleting it?
Answer: Replace its resource block with a removed block and destroy = false in its lifecycle. After the apply, the object exists but is not in the state. The older way is terraform state rm together with deleting the block.

Question: Why prefer moved blocks to terraform state mv?
Answer: They are code: visible in the pull request and in the plan, applied in every environment and for every user of a module, and they take effect together with the renamed code. The command changes one state at once, without review, and code and state do not match until the merge.

## Importing existing infrastructure
Most companies do not begin with Terraform. There are servers and buckets that somebody made by hand years ago. **Import** brings an existing object into the state, so that Terraform manages it from now on. Nothing is created and nothing should change.

### The import block

```hcl
import {
  to = aws_s3_bucket.media
  id = "example-shop-media"
}

resource "aws_s3_bucket" "media" {
  bucket = "example-shop-media"
}
```

`to` is the address in your code, and `id` is the ID that the provider wants. Each resource type has its own form of ID. For a bucket it is the name, for a server `i-0abc...`, and for some it is a text with slashes. It is described at the end of the documentation of each resource.

```bash
terraform plan
```

```text
aws_s3_bucket.media: Preparing import... [id=example-shop-media]

  # aws_s3_bucket.media will be imported
    resource "aws_s3_bucket" "media" {
        bucket = "example-shop-media"
        tags   = {
            "owner" = "marketing"
        }
    }

Plan: 1 to import, 0 to add, 0 to change, 0 to destroy.
```

Read this plan carefully. If it says "1 to import, 0 to add, **1 to change**", your code differs from reality, and the apply would change the living object. Fix the code until only the import remains.

After the apply, the block has done its work. You can delete it, or leave it as a note. A second run does nothing.

### Let Terraform write the code

For large resources, writing all arguments by hand is slow. Leave out the `resource` block and run:

```bash
terraform plan -generate-config-out=generated.tf
```

Terraform reads the object and writes a resource block with all its values. The result is a draft. It contains many defaults, fixed IDs in place of references, and sometimes arguments that exclude each other. Clean it up: delete what equals the default, replace IDs by references, move values to variables. Run a plan after each step. It must stay without changes.

### Many objects

Since version 1.7, `import` accepts `for_each`:

```hcl
locals {
  buckets = {
    media   = "example-shop-media"
    exports = "example-shop-exports"
  }
}

import {
  for_each = local.buckets
  to       = aws_s3_bucket.this[each.key]
  id       = each.value
}

resource "aws_s3_bucket" "this" {
  for_each = local.buckets
  bucket   = each.value
}
```

In an import block, `to` may use `each.key`, and the ID may be an expression that is known in the plan.

### The older command

`terraform import aws_s3_bucket.media example-shop-media` writes into the state at once, without a plan. The code must exist before. The block is better for the same reasons as `moved`: it can be reviewed, and the plan shows the effect first.

### A real thing is often several resources

A bucket in the console has settings for versions, encryption, access and lifecycle. In the AWS provider these are separate resources: `aws_s3_bucket_versioning`, `aws_s3_bucket_public_access_block` and so on. If you import only the bucket, the rest is not managed, and no plan tells you. The same is true for a security group and its rules. So look at the object in the console and ask for each setting: which resource manages this?

### A way for a whole environment

1. Make a list of what exists. Tags and the resource list of the cloud help.
2. Decide what is worth it. Things that will be switched off next year are not.
3. Begin with something small and harmless, and learn.
4. Go by layers: network first, then data, then apps.
5. For each group: import, plan without changes, merge, apply.
6. From the moment of the import, nobody changes these objects by hand. Take away the rights, or you will have drift within a week.

Sometimes it is easier to build new and move over. A stateless app can be created again by code in an hour. For databases and buckets with data, importing is worth the effort.

### Protection during the import

Add `prevent_destroy` to important objects before the first apply. If something is wrong in your code, such as another zone, the plan could contain a replacement. With this rule, it stops with an error.

### Exercise

You import a database. The plan says: "1 to import, 0 to add, 1 to change, 0 to destroy", and shows `~ backup_retention_period = 14 -> 7` and `~ deletion_protection = true -> false`. What do these lines mean, and what do you do?

### Solution

The living database keeps backups for 14 days and is protected. Your code says 7, or does not say anything, and the default of the provider is another value. The apply would shorten the backups and remove the protection.

Write `backup_retention_period = 14` and `deletion_protection = true` into the code, and plan again until 0 to change remains. In an import, reality is right and the code follows. If you want to change a value, do it later in a separate step.

### Key points

- Import connects an existing object with an address. It creates nothing.
- The plan of an import must show zero changes, otherwise fix the code.
- -generate-config-out writes a draft that you clean up.
- One thing in the console can be several resources.

### Questions

Question: How do you bring a manually created bucket under Terraform?
Answer: Write a resource block that describes it and an import block with its address and ID, then plan. I adjust the code until the plan shows one import and no changes, and then apply. Separate settings such as versioning are imported as their own resources.

Question: What is the advantage of import blocks over the terraform import command?
Answer: They are part of the code, the plan shows the import before it happens, they can be reviewed and run in a pipeline, and with for_each they cover many objects. They also allow Terraform to generate the configuration. The command changes the state at once and only on one machine.

Question: After an import, the plan wants to change ten attributes. What is going on?
Answer: The code does not describe the object as it is. Some values are missing in the code, so provider defaults would replace the real ones. I copy the real values into the code until the plan is empty, and only then consider changes on purpose.

## Environments: folders, workspaces and variable files
Every system has at least two environments, such as test and live. They should be alike, or tests prove nothing. And they must be separated, or a test destroys production. There are three common ways to set this up with Terraform.

### Way 1: one folder per environment

```text
infra
|-- modules
|   `-- shop
`-- environments
    |-- test
    |   |-- main.tf
    |   `-- backend.tf
    `-- live
        |-- main.tf
        `-- backend.tf
```

`environments/live/main.tf` is short, because the real content is in the module:

```hcl
module "shop" {
  source = "../../modules/shop"

  environment = "live"
  copies      = 3
  db_size     = "medium"
}
```

Each folder has its own state, its own backend, and can use its own account and its own version of a module. You always see where you are. The price is a little repetition. This is the most used and the safest way.

### Way 2: one folder, a file of values per environment

```bash
terraform init -reconfigure -backend-config=env/live.backend.hcl
terraform plan -var-file=env/live.tfvars
```

There is only one copy of the code, so the environments cannot differ in structure. The danger: you must always give **both** files, and they must match. With the backend of live and the values of test, the plan wants to shrink production. So let only a pipeline or a script run it, never a human by hand.

### Way 3: workspaces

```bash
terraform workspace new test
terraform workspace select live
terraform workspace show
```

A **workspace** is another state file in the same backend with the same code. The name is available as `terraform.workspace`:

```hcl
locals {
  copies = { default = 1, test = 1, live = 3 }
  count  = local.copies[terraform.workspace]
}
```

It is quick to set up. But:

- All workspaces share one backend, so also the access rights. Whoever may write to test may write to live.
- Nothing on the screen or in the code shows which workspace is active. The most expensive mistakes begin with "I thought I was in test".
- All use the same version of the code at the same time.

Workspaces fit short-lived copies of the same thing: one environment for each pull request, or one for each developer. HashiCorp's own documentation also advises against them for separating environments that need different access. (Workspaces in HCP Terraform are something else: there, each one is a full configuration with its own rights.)

### Comparison

| Question | Folders | Value files | Workspaces |
|---|---|---|---|
| Separate access rights | yes | yes, by backend | no |
| Different accounts | easy | with care | hard |
| Danger of the wrong target | low | medium | high |
| Repetition | some | none | none |
| Many short-lived copies | hard | possible | easy |

### Accounts are the strongest border

Whichever way you choose, put live into its own cloud account, with its own credentials. If the credentials of the test pipeline cannot reach the live account, the wrong command does no harm. `allowed_account_ids` in the provider is an additional protection.

### Keeping environments alike

Environments drift apart in small steps: a quick fix here, an experiment there. What helps:

1. The same module everywhere, and only sizes and counts differ.
2. Changes go one way: first test, then live, with the same version of the module.
3. Few conditions on the environment in the code. `count = var.environment == "live" ? 1 : 0` means that this part is never tested.
4. A scheduled plan for all environments that reports differences.

If test must be smaller, make the **numbers** smaller and not the structure. One copy in each of two zones finds more mistakes than one copy in one zone.

### Exercise

A startup has one folder, one state and two workspaces, `default` for live and `test`. Last week a developer destroyed parts of live, because he forgot to switch. Plan the move to folders without downtime.

### Solution

1. Stop all applies. Make a copy of both states with `terraform state pull`.
2. Move the content of the folder into `modules/shop`, with variables for what differs. In `environments/live` and `environments/test`, call this module.
3. Each environment gets a new backend key. Push the copied state of each workspace into its new place: `terraform init`, then `terraform state push`.
4. All addresses have changed from `aws_x.y` to `module.shop.aws_x.y`. Add a `moved` block for each resource in the root modules.
5. Plan in both folders. The result must be only moves, with 0 to add, 0 to change, 0 to destroy.
6. Apply test first, then live. Then delete the old workspaces, so that nobody uses them.
7. Move live into its own account later, as a project of its own, since real objects cannot simply change their account.

### Key points

- Folders with a shared module are the safest common way.
- With value files, backend and values must match, so let a pipeline run it.
- Workspaces share backend and rights. Use them for short-lived copies.
- Separate accounts protect best against the wrong command.
- Let environments differ in numbers, not in structure.

### Questions

Question: How do you manage several environments with Terraform?
Answer: With one folder per environment that calls the same modules, each with its own state, backend and cloud account. Differences are only values such as sizes and counts. A change goes through test first and then with the same module version to production.

Question: Why are workspaces a weak separation for production?
Answer: They share the backend, its access rights and the code, and the active workspace is easy to overlook. A wrong selection applies a test change to production. They are fine for temporary copies of the same setup, such as one per pull request.

Question: Test and production behave differently after a release, though both use the same module. What could be the cause?
Answer: Different module versions, conditions on the environment inside the module, different variable values, or manual changes. I compare the plans of both, look for drift, and check which parts are created only in one environment.

## Lifecycle rules, triggers and provisioners
By default, Terraform destroys an object before it creates its replacement. Between the two, your service does not exist. And sometimes you want that an object is never destroyed, or that a certain change is ignored. The `lifecycle` block controls this.

### create_before_destroy

```hcl
resource "aws_security_group" "web" {
  name_prefix = "web-"
  vpc_id      = var.vpc_id

  lifecycle {
    create_before_destroy = true
  }
}
```

The new object is created first, everything that refers to it is switched over, and then the old one is deleted. For some time, both exist. So a fixed unique name is impossible. This is why the example has `name_prefix`: the provider adds a random end. Certificates, launch templates and security groups are typical cases.

The rule spreads. If A has it and depends on B, then B is treated in the same way, because the new A may need a new B.

### prevent_destroy

```hcl
resource "aws_db_instance" "main" {
  identifier     = "orders"
  instance_class = "db.m7g.large"
  # further arguments

  deletion_protection = true

  lifecycle {
    prevent_destroy = true
  }
}
```

Any plan that would destroy this object stops with an error. It also stops a replacement. But it has a hole: the rule is **in the block**. If somebody deletes the whole block, the rule is gone, and Terraform plans the deletion. So also turn on the protection of the platform, here `deletion_protection`, and check deletions in the pipeline.

### ignore_changes

Some attributes are changed by others. An auto scaling policy changes the number of copies, and a deployment tool changes the image:

```hcl
resource "aws_ecs_service" "web" {
  name            = "web"
  cluster         = var.cluster_arn
  task_definition = aws_ecs_task_definition.web.arn
  desired_count   = 2

  lifecycle {
    ignore_changes = [desired_count, task_definition]
  }
}
```

Terraform uses the values at the creation and then leaves them alone. Without the rule, each apply would set the number back to 2 in the middle of a peak.

`ignore_changes = all` ignores everything. The object is then practically no longer managed. Whenever you add this rule, write a comment about who manages the attribute, because it also hides real problems.

### replace_triggered_by

Sometimes an object must be replaced although none of its own arguments changed:

```hcl
resource "terraform_data" "release" {
  input = var.release
}

resource "aws_instance" "worker" {
  ami           = var.ami_id
  instance_type = "t4g.small"

  lifecycle {
    replace_triggered_by = [terraform_data.release]
  }
}
```

`terraform_data` is a built-in resource without a provider. It only stores a value. When `release` changes, the worker is replaced. To replace something once, use `terraform apply -replace='aws_instance.worker'`. The older command `terraform taint` did the same without a plan and is deprecated.

### Provisioners, the last resort

A **provisioner** runs a script after the creation:

```hcl
resource "terraform_data" "warm_cache" {
  triggers_replace = [var.release]

  provisioner "local-exec" {
    command = "curl -fsS https://${var.host}/warm-up"
  }
}
```

`local-exec` runs on the machine where Terraform runs, and `remote-exec` on the new server over SSH. Avoid both:

- The plan cannot show what the script will do.
- If it fails, the object is marked as **tainted** and is replaced at the next apply.
- It runs only at the creation, not when the script changes.
- `remote-exec` needs a network path and keys.

Better ways exist nearly always: `user_data` or an image with everything installed for servers, a real provider for an API, and a step in the pipeline for the rest.

With `when = destroy`, a provisioner runs before the deletion. It can only use `self`, and it does not run if the block was removed from the code. Do not build on it.

### Which rule for which case?

| Case | Rule |
|---|---|
| Replacement without a gap | `create_before_destroy` |
| Data that must not disappear | `prevent_destroy` and protection by the platform |
| Another system changes a value | `ignore_changes` for this attribute |
| Replace when something else changes | `replace_triggered_by` |
| Replace once | `-replace` on the command line |

### Exercise

A TLS certificate is used by a load balancer. You change the domain of the certificate. The plan wants to destroy the certificate first, and the apply fails: "certificate is in use". Explain, and correct the resource.

### Solution

The domain cannot change in place, so the certificate is replaced. In the default order, Terraform deletes the old one first. The load balancer still uses it, so the platform refuses.

```hcl
resource "aws_acm_certificate" "site" {
  domain_name       = "shop.example.com"
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}
```

Now Terraform creates and checks the new certificate, changes the listener of the load balancer to it, and deletes the old one at the end. Users notice nothing. Certificates have no unique name, so both can exist at once.

### Key points

- create_before_destroy avoids a gap, and needs names that do not collide.
- prevent_destroy is lost when the block is deleted, so protect in the platform too.
- ignore_changes is for attributes that another system manages, with a comment.
- Provisioners are the last resort, because the plan cannot show their effect.

### Questions

Question: What does create_before_destroy do, and what problem can it cause?
Answer: It creates the replacement before the old object is deleted, so there is no gap. Both exist for a while, so fixed unique names or limits can collide. Use name prefixes, and note that the rule also applies to resources that this one depends on.

Question: Does prevent_destroy guarantee that a database cannot be deleted by Terraform?
Answer: No. It only works while the resource block with the rule exists. If the block is removed, the plan destroys the database. It also does not protect against deletion by other ways. Use the deletion protection of the platform, backups and a check of plans in addition.

Question: Your auto scaling changes the number of copies, and each terraform apply sets it back. What do you do?
Answer: Add the attribute to ignore_changes, so that Terraform sets it only at the creation. The scaling policy with its minimum and maximum stays in Terraform. The rule should cover only this attribute, since ignoring more would hide drift.

Question: Why are provisioners discouraged?
Answer: Their effect is not in the plan and not in the state, they run only at creation, need access from the machine that runs Terraform, and a failure leaves a tainted object. Startup scripts, prepared images, providers or pipeline steps are easier to repeat and to check.
