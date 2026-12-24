---
title: Building a configuration
level: basic
---

## Resources, attributes and dependencies
A server needs a network, a firewall and an address. They must be created in the right order, and removed in the opposite one. You never write this order down. Terraform finds it in your references. If you understand how, you can explain most strange plans.

### Arguments and attributes

What you write into a resource are its **arguments**. What you can read from it are its **attributes**. These include your arguments and also values that the platform creates, such as `id` or `arn`.

```hcl
resource "aws_vpc" "main" {
  cidr_block = "10.20.0.0/16"
}

resource "aws_subnet" "app" {
  vpc_id     = aws_vpc.main.id
  cidr_block = cidrsubnet(aws_vpc.main.cidr_block, 8, 1)
}

resource "aws_security_group" "app" {
  name_prefix = "app-"
  vpc_id      = aws_vpc.main.id
}
```

`aws_vpc.main.id` does two things. It passes the ID, and it tells Terraform that the subnet needs the network first. This is an **implicit dependency**.

Always use a reference and not a copied ID. With `vpc_id = "vpc-0a1b..."`, Terraform does not know the connection. It may create things in the wrong order, and the code works in only one environment.

### The graph

Terraform builds a **graph** from all references and walks through it. Things that do not depend on each other are created at the same time, up to ten at once by default. Python has a tool for the same kind of order:

```python
from graphlib import TopologicalSorter

needs = {
    "subnet": {"network"},
    "firewall": {"network"},
    "server": {"subnet", "firewall"},
    "dns_name": {"server"},
}

order = TopologicalSorter(needs)
order.prepare()
while order.is_active():
    ready = sorted(order.get_ready())
    print("together:", ready)
    order.done(*ready)
```

Output:
```text
together: ['network']
together: ['firewall', 'subnet']
together: ['server']
together: ['dns_name']
```

Destroying goes through the same graph backwards. `terraform graph` prints it in a format for drawing tools.

### When you must help: depends_on

Sometimes a dependency exists only in reality. A server starts a script that reads from a bucket. The right to read is a separate resource, and the server does not refer to it.

```hcl
resource "aws_instance" "web" {
  ami                  = var.ami_id
  instance_type        = "t4g.small"
  subnet_id            = aws_subnet.app.id
  iam_instance_profile = aws_iam_instance_profile.web.name

  depends_on = [aws_iam_role_policy.read_config]
}
```

Without `depends_on`, the server can start before its role has the right, and the script fails. Use it rarely, and write a comment about the reason. On a module it is expensive: all data sources in the module may wait until the apply, and the plan is full of unknown values.

### Cycles

If A needs B and B needs A, Terraform stops with `Error: Cycle`. The usual case is two security groups that allow each other in their inline rules. Break the circle: create both groups empty, and put the rules into resources of their own.

```hcl
resource "aws_vpc_security_group_ingress_rule" "db_from_app" {
  security_group_id            = aws_security_group.db.id
  referenced_security_group_id = aws_security_group.app.id
  from_port                    = 5432
  to_port                      = 5432
  ip_protocol                  = "tcp"
}
```

The groups no longer refer to each other. Only the rule refers to both. Do not mix inline rules and rule resources for one group, since they delete each other's rules at each apply.

### Addresses

Every resource has an **address**: `aws_subnet.app`, or in a module `module.network.aws_subnet.app`, or with several copies `aws_subnet.app["a"]`. Commands, plans and the state use it. In the shell, put addresses with brackets into single quotes.

### Arguments that all resources have

| Argument | Purpose |
|---|---|
| `depends_on` | an extra dependency |
| `count`, `for_each` | several copies |
| `provider` | choose a certain provider setting |
| `lifecycle` | rules for creating and destroying |

These **meta-arguments** belong to Terraform and not to a provider. Each has its own lesson later. Some resources also accept a `timeouts` block, for example for a database that needs 40 minutes.

### Exercise

You have a bucket, a function that is started by new objects in the bucket, a permission for the bucket to call the function, and the notification setting of the bucket. The notification can only be created if the permission exists. The code of the notification refers to the bucket and the function. Which dependency is missing, and what error do you see without it?

### Solution

```hcl
resource "aws_s3_bucket_notification" "uploads" {
  bucket = aws_s3_bucket.uploads.id
  lambda_function {
    lambda_function_arn = aws_lambda_function.resize.arn
    events              = ["s3:ObjectCreated:*"]
  }
  depends_on = [aws_lambda_permission.from_bucket]
}
```

The notification does not refer to the permission. So Terraform may create both at the same time. AWS checks the permission when the notification is saved and answers that it cannot validate the destination. A second apply would succeed, because the permission exists by then. "It works the second time" is a typical sign of a missing dependency.

### Key points

- A reference passes a value and sets the order.
- Independent resources are handled in parallel, and destroy goes backwards.
- depends_on is for hidden dependencies, and needs a comment.
- Break cycles with separate resources for the connection.
- "It works at the second apply" points to a missing dependency.

### Questions

Question: How does Terraform know the order in which to create resources?
Answer: It builds a dependency graph from the references between blocks and from depends_on. It creates what depends on nothing first, works in parallel where it can, and destroys in reverse order. The order in the files has no meaning.

Question: When do you need depends_on?
Answer: When one resource needs another to exist, but uses none of its values, such as a server whose startup script needs an IAM policy. If a real reference is possible, it is better, because it is more precise and explains itself.

Question: What is a dependency cycle, and how do you fix it?
Answer: Two or more resources need each other, directly or through others, so there is no valid order. Move the connection into a separate resource that refers to both, for example security group rules outside the groups, or remove an unneeded depends_on.

## Providers, versions and the lock file
Terraform Core cannot create a single server. All knowledge about platforms comes from **providers**. They are separate programs with their own versions, and they change more often than Terraform. Many surprises after "nothing was changed" come from a new provider version.

### Declaring and configuring

Two blocks do two things. `required_providers` says **which** plugin and version. `provider` says **how** to connect.

```hcl
terraform {
  required_version = "~> 1.11"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "eu-west-1"

  default_tags {
    tags = {
      service    = "orders"
      managed_by = "terraform"
    }
  }
}
```

`source` is an address: optional host, namespace and name. Without a host it means the public registry. `default_tags` is a feature of the AWS provider that puts these tags on everything.

### Version rules

| Rule | Allows |
|---|---|
| `= 6.4.0` | only this one |
| `>= 6.0` | this or any later one, also 7.0 |
| `~> 6.4` | 6.4, 6.5 and so on, but not 7.0 |
| `~> 6.4.0` | 6.4.0, 6.4.1 and so on, but not 6.5 |
| `>= 6.2, != 6.5.1` | both rules together |

The sign `~>` lets only the last given number grow. For your own projects, `~> 6.0` is a good rule, together with the lock file. A major version such as 7.0 can remove arguments, so take it only on purpose.

### The lock file

`terraform init` picks the newest version that the rules allow, and writes it to `.terraform.lock.hcl` with checksums. From then on, everybody and the pipeline get **exactly** this version. So the file must be in Git.

```bash
terraform init -upgrade
terraform providers lock \
  -platform=linux_amd64 -platform=darwin_arm64
```

`-upgrade` looks for newer versions within the rules and writes the lock file again. Do it as a separate change, run a plan, and read the release notes. The second command adds checksums for other systems. You need it when you work on a Mac and the pipeline runs on Linux, and init complains about checksums that do not match.

### Signing in

Never write keys into a `provider` block. They would be in Git. Providers find credentials themselves: from environment variables, from the profile of the CLI tool, or from the role of the machine that runs Terraform. On your laptop, sign in with the CLI of the cloud, and Terraform uses the same session. In a pipeline, use a role through OIDC.

A safety belt against the wrong account:

```hcl
provider "aws" {
  region              = "eu-west-1"
  allowed_account_ids = ["111122223333"]
}
```

If your shell is signed in to another account, the plan stops at once.

### More than one setting of a provider

You need two regions or two accounts in one configuration. Give the second setting an **alias**:

```hcl
provider "aws" {
  alias  = "us"
  region = "us-east-1"
}

provider "aws" {
  alias  = "dns"
  region = "eu-west-1"
  assume_role {
    role_arn = "arn:aws:iam::444455556666:role/dns-writer"
  }
}

resource "aws_acm_certificate" "site" {
  provider          = aws.us
  domain_name       = "shop.example.com"
  validation_method = "DNS"
}
```

`provider = aws.us` is a reference without quotes. Resources without this argument use the setting without an alias, the **default** one.

A provider setting can read variables and local values. It must be known when Terraform makes the plan. A classic trap is a Kubernetes provider that takes its address from a cluster in the **same** configuration. On the first run the cluster does not exist, so the provider has no address. Create the cluster in one configuration and its content in another.

### Finding a provider and trusting it

The registry marks providers as official, partner or community. A provider is a program that runs on your machine with your credentials. Before you use one from the community, look at its source, its activity and its number of users.

Companies often use a **mirror**, a copy of allowed providers on their own server. It works without internet access and gives control over what is used.

### Exercise

On Monday the pipeline fails with a removed argument, though nobody changed the code. The version rule is `>= 5.0`, and `.terraform.lock.hcl` is in the `.gitignore` file. Explain, and list the repair steps.

### Solution

Over the weekend, a new major version of the provider came out. The rule `>= 5.0` allows it, and without a lock file each `init` in the pipeline takes the newest version. The new major version no longer knows the argument.

1. Change the rule to `~> 5.0`, so that the next major version is not allowed.
2. Remove the lock file from `.gitignore`, run `terraform init`, and commit it.
3. Add checksums for Linux with `terraform providers lock`.
4. Plan the step to the new major version as its own task, with the upgrade guide of the provider.

### Key points

- required_providers chooses the plugin, and provider configures it.
- Use ~> for versions, and commit the lock file.
- Upgrade with init -upgrade in a change of its own.
- Credentials come from the environment, never from the code.
- A second region or account needs a provider with an alias.

### Questions

Question: What is the purpose of .terraform.lock.hcl?
Answer: It records the exact provider versions and their checksums that init selected. With it in Git, every person and pipeline uses the same plugins, and changed downloads are detected. It changes only when you run init with new rules or with -upgrade.

Question: What does ~> 6.4 mean, and how does it differ from ~> 6.4.0?
Answer: ~> 6.4 allows 6.4 and all later 6.x versions, but not 7.0. ~> 6.4.0 allows only patch versions 6.4.x. The operator lets only the last number that you wrote increase.

Question: How do you create resources in two AWS regions with one configuration?
Answer: Define a second provider block with an alias and the other region, and choose it in the resource with provider = aws.alias, or pass it to a module with the providers argument. Version 6 of the AWS provider also accepts a region argument on most resources.

Question: Why is it a problem to configure the Kubernetes provider from a cluster that is created in the same configuration?
Answer: The provider needs the address and credentials at plan time, but before the first apply they are unknown. Also, if the cluster is replaced, the provider loses its connection in the middle of a run. Separate configurations for the cluster and for its content avoid this.

## Input variables and validation
The test environment needs small servers and one copy, and production needs large ones and three. Copying the code and changing the numbers leads to two versions that drift apart. **Input variables** let the same code run with other values.

### Declaring

```hcl
variable "environment" {
  type        = string
  description = "Which environment this is: test or live."

  validation {
    condition     = contains(["test", "live"], var.environment)
    error_message = "environment must be test or live."
  }
}

variable "copies" {
  type        = number
  description = "Number of servers."
  default     = 1

  validation {
    condition     = var.copies >= 1 && var.copies <= 20
    error_message = "copies must be between 1 and 20."
  }
}

variable "owner" {
  type = object({
    team  = string
    email = optional(string, "ops@example.com")
  })
  description = "Who is responsible."
}
```

- `type` checks the value before anything happens. Always write it.
- `description` helps the next person, and tools make documentation from it.
- `default` makes the variable optional. Without a default, a value **must** be given.
- `validation` gives a clear message early, in place of a strange error of the cloud after ten minutes.
- `optional(string, "...")` is a field that may be missing, with its default.

You use the value as `var.environment`.

### Giving values

From the weakest to the strongest:

| Order | Source |
|---|---|
| 1 | `default` in the block |
| 2 | environment variable `TF_VAR_copies` |
| 3 | `terraform.tfvars` |
| 4 | `terraform.tfvars.json` |
| 5 | `*.auto.tfvars`, in the order of the alphabet |
| 6 | `-var` and `-var-file`, the last one wins |

A `.tfvars` file has only assignments:

```hcl
environment = "live"
copies      = 3
owner = {
  team = "payments"
}
```

```bash
terraform plan -var-file=live.tfvars
```

If a value is missing, Terraform asks for it at the keyboard. In a pipeline this would hang, so set `-input=false`, and it fails with a message.

Note that a value for a variable that does not exist is only a warning in a `.tfvars` file. So a typing mistake such as `copis = 3` can pass, and the default is used.

### Sensitive and nullable

```hcl
variable "api_token" {
  type        = string
  sensitive   = true
  nullable    = false
  description = "Token for the monitoring service."
}
```

`sensitive = true` hides the value in the output of plan and apply. It does **not** keep it out of the state. For this, `ephemeral = true` exists, which you meet in the lesson on secrets.

`nullable = false` means that `null` is not accepted. If the variable has a default, passing `null` gives the default. This is useful in modules.

### Rules that look at several variables

Since version 1.9, a validation can refer to other variables and data:

```hcl
variable "backup_days" {
  type    = number
  default = 7

  validation {
    condition     = var.environment != "live" || var.backup_days >= 14
    error_message = "Live systems keep backups for at least 14 days."
  }
}
```

Read it as "if live, then at least 14". The form `not A or B` is the usual way to write "if A then B".

### Good and bad variables

- Make a variable only for what **differs**. Fifty variables that nobody ever changes only make the code harder to read. Write such values directly or as locals.
- Do not build a variable for each argument of a resource.
- Prefer one object to eight variables that always travel together.
- Choose names with units: `timeout_seconds`, `disk_gb`.
- Ask for a decision and not for details. `size = "small"` can stand for five settings that you know to fit together.

### Exercise

Write a variable `queues`: a map from a queue name to an object with `delay_seconds` (default 0) and `max_tries` (default 5). No name may contain capital letters, and `delay_seconds` must be at most 900. Give an example value with two queues.

### Solution

```hcl
variable "queues" {
  type = map(object({
    delay_seconds = optional(number, 0)
    max_tries     = optional(number, 5)
  }))
  description = "Queues by name."

  validation {
    condition     = alltrue([for name in keys(var.queues) : name == lower(name)])
    error_message = "Queue names must be lower case."
  }

  validation {
    condition     = alltrue([for q in values(var.queues) : q.delay_seconds <= 900])
    error_message = "delay_seconds must be at most 900."
  }
}
```

```hcl
queues = {
  emails   = {}
  invoices = { delay_seconds = 60, max_tries = 3 }
}
```

`emails = {}` takes both defaults. `alltrue` returns true if every item of the list is true. The `for` expression makes this list, and it gets its own lesson soon.

### Key points

- Give each variable a type and a description, and a default only if one is safe.
- Values from the command line beat files, and files beat environment variables.
- Validation stops wrong input before anything is created.
- sensitive hides a value on the screen, not in the state.

### Questions

Question: In which order does Terraform use values for a variable?
Answer: The default is the weakest. Then come TF_VAR_ environment variables, terraform.tfvars, terraform.tfvars.json, *.auto.tfvars in alphabetical order, and finally -var and -var-file on the command line, where the last one wins.

Question: Does sensitive = true protect a password?
Answer: Only on the screen and in logs of Terraform. The value is still stored as readable text in the state and in saved plans. Protect the state, and use ephemeral values with write-only arguments, or let the platform create the secret, so that it never gets there.

Question: How do you make a field in an object variable optional?
Answer: With optional(type) in the object type, and a second argument for the default, such as optional(number, 5). Without a default, the missing field is null.

Question: How do you stop somebody from starting production with too short a backup time?
Answer: With a validation block on the variable whose condition compares the environment and the number of days. The plan then fails with a clear message. A policy check in the pipeline adds a second line for configurations that do not use this variable.

## Locals, outputs and data sources
Three small blocks keep a configuration tidy. **Locals** name a value once. **Outputs** hand results to people and other code. **Data sources** read what exists already.

### Locals

If the same expression appears three times, give it a name:

```hcl
locals {
  environment = "live"
  service     = "orders"
  name        = "${local.service}-${local.environment}"
  is_live     = local.environment == "live"

  common_tags = {
    service     = local.service
    environment = local.environment
  }
}

output "name" {
  value = local.name
}

output "tags" {
  value = merge(local.common_tags, { tier = local.is_live ? "gold" : "bronze" })
}
```

`terraform output` shows:

```text
name = "orders-live"
tags = {
  "environment" = "live"
  "service" = "orders"
  "tier" = "gold"
}
```

`merge` joins maps, and on equal keys the later one wins. The keys are shown in alphabetical order, because maps have no order of their own.

A local value cannot be set from outside. This is the difference from a variable. Too many locals that refer to each other force readers to jump around, so use them for repeated or hard expressions.

### Outputs

An output has three uses: it is printed after an apply, other tools can read it, and it is the **return value of a module**.

```hcl
output "database_address" {
  description = "Host name for applications."
  value       = aws_db_instance.main.address
}

output "admin_url" {
  value     = "https://${aws_lb.main.dns_name}/admin?key=${var.admin_key}"
  sensitive = true
}
```

```bash
terraform output database_address
terraform output -raw database_address
terraform output -json | jq -r '.database_address.value'
```

`-raw` prints without quotes, which is right for scripts. If a value is sensitive, the output must be marked as sensitive too, otherwise Terraform stops with an error. `terraform output -json` shows sensitive values in readable form.

Outputs are stored in the state. An output that you just added appears only after the next apply, even if nothing else changes.

### Data sources

A **data** block reads something that this configuration does not manage: a network of another team, the newest image, the present account.

```hcl
data "aws_caller_identity" "current" {}

data "aws_vpc" "shared" {
  tags = { Name = "shared-live" }
}

data "aws_ami" "linux" {
  most_recent = true
  owners      = ["amazon"]
  filter {
    name   = "name"
    values = ["al2023-ami-2023*-arm64"]
  }
}

resource "aws_security_group" "app" {
  name_prefix = "orders-"
  vpc_id      = data.aws_vpc.shared.id
  description = "Managed in account ${data.aws_caller_identity.current.account_id}"
}
```

The reference begins with `data.`. Terraform never creates, changes or deletes what a data block reads.

Three things to know:

1. **When it is read.** Normally during the plan. If an argument is not known yet, or the block depends on something that will change, it is read during the apply. Then all values are "known after apply".
2. **It fails if nothing is found.** You cannot ask "does it exist?" with most of them.
3. **It can change by itself.** `most_recent = true` finds a new image next month, and the plan wants to replace your servers, though nobody changed the code. For servers with data, name a fixed image, or ignore changes of this attribute.

### Data source or resource?

One object must be managed in **exactly one** place. Your team manages it: resource. Another team or tool manages it, and you only need its ID: data source. If the same bucket is a resource in two configurations, each will undo the changes of the other.

### Reading outputs of another configuration

```hcl
data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = "example-terraform-state"
    key    = "network/live.tfstate"
    region = "eu-west-1"
  }
}
```

Then `data.terraform_remote_state.network.outputs.vpc_id` is the value. It works, but the reader needs access to the **whole** state file, with everything in it. A cleaner way is that the network team writes the ID to a parameter store or uses clear tags, and you read that.

### Exercise

An output `summary` should print one line such as `orders-live runs in account 111122223333 with 3 zones`. The number of zones comes from a data source. Write the data source and the output.

### Solution

```hcl
data "aws_availability_zones" "open" {
  state = "available"
}

data "aws_caller_identity" "current" {}

output "summary" {
  value = format(
    "%s runs in account %s with %d zones",
    local.name,
    data.aws_caller_identity.current.account_id,
    length(data.aws_availability_zones.open.names),
  )
}
```

`format` works like `printf` in other languages. A text with three `${ }` parts would do the same. Be careful with the list of zones as a base for resources: if the region gets a new zone, the list grows, and so does your infrastructure. Use `slice(names, 0, 3)` to keep the number fixed.

### Key points

- A local names a value inside the code, and a variable comes from outside.
- Outputs are the results of a configuration and the return values of a module.
- A data source only reads. The object is managed elsewhere.
- A "most recent" lookup can change your plan without any change in the code.

### Questions

Question: What is the difference between a variable and a local?
Answer: A variable is an input that the caller can set. A local is a name for an expression inside the module and cannot be set from outside. Use variables for what differs between uses, and locals to avoid repeating yourself.

Question: What is the difference between a resource and a data source?
Answer: A resource is managed: Terraform creates, changes and deletes it. A data source only reads an existing object that is managed elsewhere. Destroying a configuration never touches what its data sources read.

Question: Your plan wants to replace all servers, but the code has not changed. The image comes from a data source with most_recent = true. Explain.
Answer: A newer image was published, so the data source returns another ID, and the image of a server cannot be changed in place. Pin the image ID in a variable and change it on purpose, or use ignore_changes for the image if replacement is handled by another process.

Question: What is a disadvantage of terraform_remote_state?
Answer: The reader needs read access to the complete state file of the other configuration, which may contain secrets, and it is tied to its layout. Publishing single values in a parameter store, or finding objects by tags, shares only what is needed.

## What the state file is for
Beginners see the state as an annoying extra file. Experienced people treat it as the most valuable file of the project. If you understand why it exists, the rules for handling it follow by themselves.

### Why Terraform needs a memory

Your code says `aws_instance.web`. The cloud knows only `i-0abc1234def567890`. Something must store that these two belong together. This is the main job of the **state**.

Could Terraform search by name or tag instead? Many things have no name, names are not always unique, and names can change. And there is a harder case: you **delete a block** from the code. Only a memory can tell Terraform that the object was once its own and must now be destroyed.

The state has three more uses. It stores attributes, so that other resources can use them. It stores dependencies, for the right order when destroying. And it makes plans faster in large projects.

### What is inside

```json
{
  "version": 4,
  "terraform_version": "1.11.4",
  "serial": 27,
  "lineage": "5b1e6c1e-2f55-4b43-9a7e-000000000000",
  "resources": [
    {
      "mode": "managed",
      "type": "random_pet",
      "name": "server",
      "instances": [
        { "attributes": { "id": "clever-otter", "length": 2 } }
      ]
    }
  ]
}
```

(Shortened.) `serial` grows with each change. `lineage` is an ID given at the creation. Together they stop you from overwriting a state with an older one or with the state of another project.

### Three things are compared

At each plan, Terraform looks at the **code** (what you want), the **state** (what it remembers) and the **real objects** (what is there). First it **refreshes**: it reads each object of the state from the platform. Then it compares.

| Code | State | Reality | The plan |
|---|---|---|---|
| yes | no | no | create |
| yes | yes | equal | nothing |
| yes | yes | differs | update back to the code |
| yes | yes | missing | create again |
| no | yes | yes | destroy |
| yes | no | yes | tries to create, often "already exists" |

The last row is the important one. If the state is lost, Terraform knows nothing about your 200 objects. It plans to create all of them again.

### Four rules

1. **Never commit it to Git.** It contains secrets as readable text, such as passwords of databases, even if you marked them as sensitive. And two people with two versions would overwrite each other.
2. **Never edit it by hand.** Use commands and blocks made for this.
3. **Keep it in a shared, encrypted place** with versions and a lock, as soon as a second person or a pipeline works with it. This is a **remote backend** and has its own lesson.
4. **Give few people access.** Whoever reads the state reads the secrets. Whoever writes it can make Terraform destroy things.

### Looking into it

```bash
terraform state list
terraform state show aws_instance.web
terraform show -json | jq '.values.root_module.resources | length'
```

`state list` prints all addresses. `state show` prints one object with all attributes, which is helpful when you wonder what a provider has stored.

### If a run is interrupted

You press Ctrl+C once. Terraform finishes the running calls, writes the state and stops. Press it once and wait. If you press it twice, it stops at once, and an object may have been created that is not in the state.

When Terraform cannot write the state to the remote place, for example because the network fails, it writes a file `errored.tfstate` into the folder. Keep it, and upload it with `terraform state push errored.tfstate`. If you delete it, the last changes are forgotten.

### If the state is really gone

- With a versioned bucket: restore the previous version. This is a matter of minutes.
- Without any copy: import each object again, one by one. For hundreds of objects, this is a week.

So versioning for the storage of the state is not a luxury.

### Exercise

A colleague deletes `terraform.tfstate` on purpose, "to start clean", while two servers and a network are running. Then he runs `terraform apply`. What happens to the old servers, what is created, and how would you have done it?

### Solution

Terraform finds an empty state, so it plans to create a network and two servers. The apply works, if no name must be unique. Now there are four servers and two networks. The old ones are unknown to Terraform. Nobody deletes them, they keep running and keep costing money. If a name must be unique, such as that of a bucket, the apply fails in the middle with "already exists".

To start clean, he should have run `terraform destroy` first and deleted the folder after that. Now the old objects must be deleted by hand, or imported.

### Key points

- The state links addresses in the code to real objects.
- A plan compares code, state and reality.
- The state contains secrets in readable form, so it does not belong in Git.
- Losing the state means that Terraform forgets your infrastructure.
- Press Ctrl+C once and wait.

### Questions

Question: Why does Terraform need a state at all?
Answer: It must know which real object belongs to which block, and above all which objects to destroy when a block disappears from the code. The state also keeps attributes for references and dependencies for the right order. The platform itself does not store this connection.

Question: What happens if the state file is lost while the infrastructure still runs?
Answer: Terraform believes that nothing exists and plans to create everything again. This makes duplicates or fails with name conflicts. You restore an older version of the state from a versioned backend, or import every object.

Question: Is it safe to store the state in a private Git repository?
Answer: No. It contains secrets as plain text, which then stay in the history for everybody with access. Git also has no lock, so two people can apply with different versions. Use a remote backend with encryption, versions, locking and limited access.

Question: What does refresh mean in a plan?
Answer: Before comparing, Terraform reads the present settings of all objects in the state from the platform. So it notices changes made outside. You can skip it with -refresh=false for speed, at the risk of planning with old data.
