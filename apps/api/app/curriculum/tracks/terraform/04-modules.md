---
title: Modules
level: intermediate
---

## Writing and using your first module
Your company has six services. Each needs a queue, a dead-letter queue and an alarm. Copying these blocks six times means that a correction must be made six times, and one copy is always forgotten. A **module** is Terraform's way to write something once and use it many times.

### Every folder is a module

A module is just a folder with `.tf` files. The folder in which you run Terraform is the **root module**. It can call other folders, the **child modules**. A module has inputs (variables) and results (outputs), so it is similar to a function in a programming language.

```text
.
|-- main.tf
|-- outputs.tf
`-- modules
    `-- job-queue
        |-- main.tf
        |-- outputs.tf
        |-- variables.tf
        `-- versions.tf
```

### The module

`modules/job-queue/variables.tf`:

```hcl
variable "name" {
  type        = string
  description = "Name of the queue, for example orders-emails."

  validation {
    condition     = can(regex("^[a-z0-9-]{3,60}$", var.name))
    error_message = "Use 3 to 60 lower case letters, digits and hyphens."
  }
}

variable "work_seconds" {
  type        = number
  default     = 30
  description = "Longest time that a worker needs for one message."
}
```

`modules/job-queue/main.tf`:

```hcl
resource "aws_sqs_queue" "failed" {
  name                      = "${var.name}-failed"
  message_retention_seconds = 1209600
}

resource "aws_sqs_queue" "main" {
  name                       = var.name
  visibility_timeout_seconds = var.work_seconds * 6
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.failed.arn
    maxReceiveCount     = 5
  })
}

resource "aws_cloudwatch_metric_alarm" "failed" {
  alarm_name          = "${var.name}-failed"
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = aws_sqs_queue.failed.name }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 5
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
}
```

`modules/job-queue/outputs.tf`:

```hcl
output "url" {
  description = "Address for sending messages."
  value       = aws_sqs_queue.main.url
}

output "arn" {
  description = "For IAM policies."
  value       = aws_sqs_queue.main.arn
}
```

The module contains the experience of the team: every queue has a dead-letter queue with the longest storage time and an alarm, and the timeout has the right relation to the work. The caller does not need to know this.

### The call

```hcl
module "emails" {
  source = "./modules/job-queue"

  name         = "orders-emails"
  work_seconds = 20
}

module "exports" {
  source = "./modules/job-queue"

  name = "orders-exports"
}

output "emails_url" {
  value = module.emails.url
}
```

After you add a module, run `terraform init` again. A path that begins with `./` or `../` is a local module. The resources have addresses such as `module.emails.aws_sqs_queue.main`.

### What a module can see

A module is closed. It sees **only** its own variables, not those of the caller. The caller sees only the outputs, not the resources inside. `module.emails.aws_sqs_queue.main.url` in the code is an error, though this is the address in the state. If you need a value from inside, add an output.

Three levels of modules mean that each value must be passed through three times. Keep the tree flat. The root module calls modules and connects them:

```hcl
module "network" {
  source = "./modules/network"
  range  = "10.20.0.0/16"
}

module "database" {
  source     = "./modules/database"
  subnet_ids = module.network.data_subnet_ids
}
```

This style is called **composition**. Passing IDs in is better than a `database` module that creates its own network, because you can use the module in a network that exists.

### Several copies

```hcl
module "queue" {
  source   = "./modules/job-queue"
  for_each = { emails = 20, exports = 300 }

  name         = "orders-${each.key}"
  work_seconds = each.value
}

output "queue_urls" {
  value = { for name, q in module.queue : name => q.url }
}
```

### Is a module worth it?

Yes, if a group of resources belongs together, is needed several times, or contains rules that everybody should follow. No, if it wraps one resource and passes on each argument. Such a module only adds a layer that readers must open, and it always lacks the one argument that you need.

Do not begin a project with modules. Write plain resources, and make a module when you see the same group for the second or third time. With `moved` blocks, this is possible later without destroying anything.

### Exercise

Add an optional alarm receiver to the module. If the caller gives an SNS topic ARN, the alarm sends to it. Otherwise it has no action. Show the changed parts and a call.

### Solution

```hcl
variable "alarm_topic_arn" {
  type        = string
  default     = null
  description = "SNS topic for alarms. No message if null."
}

resource "aws_cloudwatch_metric_alarm" "failed" {
  # the other arguments stay as they are
  alarm_actions = var.alarm_topic_arn[*]
}
```

```hcl
module "emails" {
  source          = "./modules/job-queue"
  name            = "orders-emails"
  alarm_topic_arn = aws_sns_topic.oncall.arn
}
```

`alarm_actions` wants a list. The splat makes an empty list from null and a list with one item from a text. Old callers do not need to change anything, since the default is null. This is what compatible means.

### Key points

- A module is a folder with variables as inputs and outputs as results.
- It sees only its own variables, and the caller sees only its outputs.
- Pass IDs in, and connect modules in the root module.
- Write a module for a group with rules, not for a single resource.

### Questions

Question: What is a Terraform module?
Answer: A folder with .tf files that is used as a unit. It has inputs as variables and results as outputs. The folder where Terraform runs is the root module, and it can call child modules from local paths, a registry or Git, once or several times.

Question: How do you use a value from one module in another?
Answer: The first module declares it as an output, and the root module passes module.first.name as an argument to the second. Modules cannot look into each other. The reference also makes Terraform create them in the right order.

Question: When is a module a bad idea?
Answer: When it wraps a single resource and only passes values through, or when it is used once and has no rule of its own. It then hides code without saving any. Too many levels of modules are also hard to follow.

## Module sources, versions and providers
A module in the same repository changes together with its callers. Once twenty teams use it, this no longer works. One team needs a change today, and another wants no surprise before a release. Then a module needs its own home and **versions**.

### Sources

| Source | Example | Version |
|---|---|---|
| Local path | `./modules/queue` | same commit as the caller |
| Public registry | `terraform-aws-modules/vpc/aws` | `version = "~> 6.0"` |
| Private registry | `registry.example.com/shop/queue/aws` | `version = "~> 2.1"` |
| Git | `git::https://git.example.com/infra/queue.git?ref=v2.1.0` | `ref` |
| Archive | `https://files.example.com/queue-2.1.0.zip` | in the address |

```hcl
module "queue" {
  source  = "registry.example.com/shop/queue/aws"
  version = "~> 2.1"

  name = "orders-emails"
}

module "network" {
  source = "git::https://git.example.com/infra/modules.git//network?ref=v3.4.1"

  range = "10.20.0.0/16"
}
```

- The argument `version` works only for registries. For Git, the version is the `ref` in the address, best a tag.
- The double slash `//network` names a folder inside the repository.
- Write `source` as a fixed text, because init must know it before anything is computed. OpenTofu also accepts variables with values known at init, since version 1.8.

A Git source without `ref` takes the newest commit of the main branch. Then a change by somebody else reaches your production at the next `init`. Always pin.

Unlike providers, modules are **not** in the lock file. `~> 2.1` can bring 2.2 tomorrow. If you need exactly the same code each time, write an exact version and let a bot such as Renovate or Dependabot propose updates as pull requests, with a plan for each.

### Meaningful version numbers

Use **semantic versions**: major, minor, patch.

- **Patch**, 2.1.0 to 2.1.1: a correction. A plan of the caller shows little or nothing.
- **Minor**, to 2.2.0: something new and optional. Old calls work as before.
- **Major**, to 3.0.0: callers must change something, or existing resources would be replaced.

The last part is easy to miss. The interface can stay the same while the plan of each user says "must be replaced". For users of a module with a database, this is a breaking change. If you rename resources inside a module, add `moved` blocks. They work for all callers.

### Providers in modules

A module that others use says **which** providers it needs, but it does not configure them:

```hcl
terraform {
  required_version = ">= 1.9"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 6.0"
    }
  }
}
```

The rule in a module should be wide (`>= 6.0`). The rules of all modules must fit together, and if one demands `~> 5.0` and another `~> 6.0`, init finds no solution. The root module sets the narrow rule.

No `provider` block belongs inside a shared module. Such a module cannot be used with `for_each`, `count` or `depends_on`. And if you remove its call, the provider is gone too, and Terraform cannot delete the resources any more.

By default, a child module gets the default provider settings of its parent. If it needs others, you pass them:

```hcl
module "certificate" {
  source = "./modules/certificate"
  providers = {
    aws     = aws.us
    aws.dns = aws.dns
  }
  domain = "shop.example.com"
}
```

A module with two settings of one provider declares the extra one in its `required_providers`:

```hcl
aws = {
  source                = "hashicorp/aws"
  version               = ">= 6.0"
  configuration_aliases = [aws.dns]
}
```

### Private repositories

`terraform init` uses the normal `git` program for Git sources. So the pipeline needs read access: an SSH key only for reading, or a short-lived token. Never write a token into the address, because it would be stored in the code and in the folder `.terraform`.

### Public modules

The registry has thousands of modules. Before you use one, check: who maintains it, when was the last version, how many open issues, and above all **read the code**. It runs with your rights. Large public modules have a hundred variables, because they serve everybody. Sometimes a small one of your own with the ten settings that you need is easier to live with.

### Exercise

A module in Git has the tag `v1.8.0`. You want to: (a) add an optional variable, (b) rename the output `url` to `queue_url`, (c) rename an internal resource from `main` to `this`. Which version number does each change need, and what else do you do?

### Solution

- (a) A minor version, 1.9.0. Existing calls stay valid.
- (b) A rename is breaking, so 2.0.0. The friendlier way: add `queue_url` in 1.9.0, keep `url` with the note "deprecated" in its description, and remove it in 2.0.0 months later.
- (c) With a `moved` block from `aws_sqs_queue.main` to `aws_sqs_queue.this` it is a patch or minor version, because plans of the callers only show the move. Without the block, it would destroy and create the queues of all users, so it would be a major version and a bad one. Keep the `moved` block for a long time, since some callers skip versions.

### Key points

- Pin each shared module to a version, by version or by a Git tag.
- The lock file covers providers and not modules.
- Shared modules declare providers and do not configure them.
- A new version that replaces resources is a breaking change, even with the same inputs.

### Questions

Question: Why should you pin the version of a module?
Answer: Without a version, init takes the newest code, and a change by someone else reaches your infrastructure without your decision. With a pinned version you choose the moment, read the notes and review the plan of the update.

Question: Why does a shared module not contain provider blocks?
Answer: The caller must decide on region, account and credentials. A module with its own provider block cannot be used with count, for_each or depends_on, and removing the module also removes the configuration that is needed to destroy its resources. The module only declares requirements.

Question: How do you use one module with resources in two AWS accounts?
Answer: Define a provider with an alias for the second account in the root module, declare configuration_aliases in the module, and pass both with the providers argument in the call. Inside the module, resources choose the setting with their provider argument.

Question: What counts as a breaking change of a module?
Answer: Removing or renaming a variable or output, a new required variable, a stricter type, a higher minimum version of a provider, and any change that makes plans of existing users replace or destroy resources. Such changes need a new major version and a guide for the upgrade.

## Designing modules that last
A module is easy to write and hard to take back. After a year, fifty configurations depend on it, and each detail that you showed to the outside is a promise. Think about its interface as you would think about an API.

### Offer decisions, not arguments

Compare these two ways to call a database module:

```hcl
module "db_by_argument" {
  source                  = "./modules/db-wrapper"
  instance_class          = "db.r7g.large"
  multi_az                = true
  backup_retention_period = 14
  deletion_protection     = true
  storage_encrypted       = true
}

module "db_by_decision" {
  source = "./modules/database"
  name   = "orders"
  size   = "medium"
  tier   = "critical"
}
```

The first passes on arguments of the resource. It gives no help, and somebody will forget the encryption. The second asks two questions that a developer can answer. The module knows that `critical` means two zones, 14 days of backups and deletion protection.

Encryption is not even a variable. **If something should never be off, do not offer a switch.**

### A way out

Your list of sizes will not fit everybody. Give experts one way to change details:

```hcl
variable "size" {
  type    = string
  default = "small"
}

variable "overrides" {
  type = object({
    instance_class = optional(string)
    storage_gb     = optional(number)
  })
  default     = {}
  description = "For special cases. Talk to the platform team first."
}

locals {
  sizes = {
    small  = { instance_class = "db.t4g.medium", storage_gb = 50 }
    medium = { instance_class = "db.m7g.large", storage_gb = 200 }
  }
  settings = {
    for key, value in local.sizes[var.size] :
    key => coalesce(var.overrides[key], value)
  }
}
```

An override wins if it is given, and otherwise the value of the size counts.

### What should be in one module?

Things that are created together, changed together and deleted together. A network and an app do not belong into one module: the app changes daily and the network once a year. A good question is: could a user want only a part of it? Then split it. Would every user always need both? Then keep them together.

Do not let a module look up things by itself. A data source inside, which searches a network by its name, ties the module to your naming rules and makes tests hard. Take the ID as an input.

### Outputs

Give out what callers need: IDs, ARNs, addresses, the security group. Do not output whole resources (`value = aws_db_instance.main`). Then every attribute becomes a promise, and sensitive values travel along.

### Documentation

A README has three parts: a sentence about what it is for, the smallest working example, and a table of variables and outputs. The table is made by a tool such as `terraform-docs`, from the descriptions in the code. A folder `examples/simple` contains a call that really works. It is documentation and test at the same time.

```text
database
|-- README.md
|-- CHANGELOG.md
|-- main.tf
|-- variables.tf
|-- outputs.tf
|-- versions.tf
|-- examples
|   |-- simple
|   `-- replica
`-- tests
    `-- database.tftest.hcl
```

### Good defaults

- Safe: private, encrypted, with backups, and protected against deletion.
- The smallest call has only what cannot be guessed, such as a name.
- Names of resources get a prefix from the caller, so that two copies can live in one account.
- Tags from the caller are added with `merge`.

### Changing without breaking

1. Add new things as optional, with a default that keeps the old behavior.
2. If you must change behavior, do it in a new major version, with a guide.
3. Rename with `moved` blocks.
4. Say that something will go away at least one major version earlier.
5. Run a plan of the examples against the last published version before each release. It shows whether existing users would lose something.

### Signs of a bad module

- More than about 25 variables, and most calls set 20 of them.
- Variables such as `extra_settings_2`.
- Many `count = var.create_x ? 1 : 0` for unrelated things.
- Nobody dares to update it.

Such modules began as "one module for everything". Two or three smaller ones with clear jobs replace them.

### Exercise

A module `web-app` creates a network, a database, a load balancer, containers, a DNS record and an email domain. A second team wants to use it, but has a network and no need for email. The proposal is to add `create_network = false` and `create_email = false`. Judge it, and design something better.

### Solution

The two switches solve today's case. The next team needs an existing database, and then an existing load balancer. Each switch adds conditions to outputs and references, and there are soon dozens of combinations that nobody tests.

Better: cut the module by life and use. `network` stays with the platform team. `database` takes subnet IDs. `web-service` holds load balancer, containers and DNS record, because these change together, and takes the network and an address of the database as inputs. `email-domain` stands alone. The root module of each team connects what it needs. Existing users get `moved` blocks where resources change their address, in a new major version with a guide.

### Key points

- The interface asks for decisions, and the module knows the details.
- Do not offer a switch for what must never be off.
- Group what is created, changed and deleted together.
- Output single values, not whole resources.
- Test a release against existing users, not only against an empty account.

### Questions

Question: What makes a good module interface?
Answer: Few inputs that express decisions a user understands, safe defaults, clear types and descriptions, validation with helpful messages, and outputs for exactly what callers need. Rules that everybody must follow are fixed inside and not offered as switches.

Question: How do you decide what goes into one module?
Answer: By life cycle: resources that are created, changed and deleted together belong together. If users often need only a part, it should be separate. Shared bases such as networks are passed in by ID, so the module can be used in different surroundings.

Question: You maintain a module used by 40 teams and must rename a resource inside it. How do you do that?
Answer: I add a moved block from the old to the new address, so that all callers see a move and no replacement. I test an update from the last published version with a plan that must show nothing destroyed, release it as a minor version, and keep the block for a long time.
