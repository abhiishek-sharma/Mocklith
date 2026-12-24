---
title: Terraform
group: devops
summary: Describe infrastructure in code, review every change before it happens and avoid costly mistakes.
aliases: HashiCorp Terraform, HCL, OpenTofu, infrastructure as code, IaC
---

# Basic

## Declaring resources and reading the plan
With Terraform you describe the infrastructure you want, and it works out the steps to get there. A provider is a plugin that talks to one platform's API, and a resource block describes one thing to manage. `terraform init` downloads the providers, `terraform plan` shows what would change, and `terraform apply` makes the change. Read the plan with care: `+` creates, `~` updates in place, `-` destroys, and `-/+` replaces, which means destroy and create again. In a pipeline, save the plan to a file and apply that file, so what runs is what was reviewed.

```hcl
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "eu-west-1"
}

resource "aws_s3_bucket" "reports" {
  bucket = "example-team-reports"
}
```

Question: The plan shows -/+ next to a database. Why should you stop and read it carefully?
Answer: That symbol means the resource will be destroyed and created again, because some change cannot be made in place. For a database this can mean downtime and lost data, so find the attribute that forces the replacement first.

## What the state file is for
Terraform records what it manages in a state file. The state links each resource block in your code to the id of a real object, so Terraform knows that `aws_s3_bucket.reports` is that exact bucket. In a plan it compares three things: your code, the state and the real infrastructure. If the state is lost, Terraform no longer knows that the objects exist and tries to create them again. The state can also contain passwords and other secrets as readable text, so never commit it to Git. Do not edit it by hand either. Use commands such as `terraform state list` and `terraform state show`.

```bash
terraform state list
terraform state show aws_s3_bucket.reports
```

Question: What goes wrong if a team loses its state file while the infrastructure keeps running?
Answer: Terraform no longer knows which real objects belong to the code, so it plans to create everything again, which fails or makes duplicates. The team must restore a backup of the state or import each object.

## Variables, locals and outputs
Input variables let the same code run with different settings, such as a small server for testing and a larger one for production. A `locals` block names a value you compute once and use in several places. Outputs show useful results or pass them to other code. Give every variable a type and a description, and add a validation rule when only some values make sense, so mistakes are found before anything is created. Marking a variable `sensitive` hides it in the command output, but the value is normally still stored in the state.

```hcl
variable "environment" {
  type        = string
  description = "Where this runs"
  validation {
    condition     = contains(["test", "production"], var.environment)
    error_message = "Use test or production."
  }
}

locals {
  name_prefix = "orders-${var.environment}"
}

output "name_prefix" {
  value = local.name_prefix
}
```

Question: Does marking a variable as sensitive keep a password out of the state file?
Answer: No. It only hides the value in the plan and command output, while the state can still hold it as readable text. You must also protect the state itself with encryption and strict access.

# Intermediate

## Remote state and locking
A state file on one laptop does not work for a team. A remote backend keeps the state in shared storage, such as an object storage bucket, where the whole team and the pipeline use the same copy. Locking makes sure that only one run changes the state at a time. Without a lock, two applies at once can overwrite each other's records. Turn on versioning in the bucket so you can go back to an older state, and limit who can read it. If a run crashes, the lock may stay behind. Use `terraform force-unlock` only after you are sure that no other run is active.

```hcl
terraform {
  backend "s3" {
    bucket       = "example-terraform-state"
    key          = "orders/production.tfstate"
    region       = "eu-west-1"
    encrypt      = true
    use_lockfile = true
  }
}
```

Question: Why does shared state need locking, and when is it safe to remove a lock by hand?
Answer: Two runs at once could both read the old state and overwrite each other's results, so the state would no longer match reality. Remove a lock by hand only when you have confirmed that the run that created it is no longer active.

## Modules as reusable building blocks
A module is a folder of Terraform code with inputs and outputs. The folder where you run Terraform is the root module, and it can call others. Use a module to package a pattern your team repeats, such as a service with its load balancer and alarms, so everyone gets the same safe defaults. Pin shared modules to a version, otherwise a change by someone else can alter your infrastructure at the next `init`. Do not wrap single resources in modules that only pass values through. They add a layer to read and give nothing back.

```hcl
module "orders_service" {
  source = "git::https://git.example.com/platform/service.git?ref=v2.3.0"

  name         = "orders"
  environment  = var.environment
  min_capacity = 2
}

output "orders_url" {
  value = module.orders_service.url
}
```

Question: Why should you pin a shared module to a version instead of using its main branch?
Answer: With a pinned version you decide when to take a change and can review its plan. Without one, an edit in the shared module reaches you the next time modules are downloaded, and it may change or replace resources without warning.

## Choosing count or for_each
Both create several copies of a resource, but they name the copies differently. `count` uses numbers, so the copies are `[0]`, `[1]` and `[2]`. If you remove the first item from a list, every later item moves to a new number, and Terraform may change or replace objects that should have stayed the same. `for_each` uses a key from a map or a set of strings, so removing one item affects only that item. Use `for_each` for named things, and `count` for a simple on or off switch. The keys must be known at plan time, so they cannot come from an id that does not exist yet.

```hcl
variable "queues" {
  type = map(number)
  default = {
    emails   = 60
    invoices = 300
  }
}

resource "aws_sqs_queue" "this" {
  for_each                   = var.queues
  name                       = each.key
  visibility_timeout_seconds = each.value
}
```

Question: You create servers with count from a list of names and delete the first name. Why does the plan touch the other servers too?
Answer: With count each server is known by its position. After the first name is removed, all later names move down one position, so Terraform sees changes at each index. With for_each and the names as keys, only the deleted server would be affected.

# Advanced

## Renaming and importing without replacing
To Terraform, a resource's address in the code is its identity. If you rename a block or move it into a module, the plan shows one destroy and one create, even though nothing real should change. A `moved` block tells Terraform that the old address and the new one are the same object. An `import` block does a related job: it brings an object that already exists under management. A `removed` block lets Terraform forget an object without destroying it. All three appear in the plan, so they can be reviewed like other changes, which makes them safer than running state commands by hand. The goal of a refactor is a plan with no destroy.

```hcl
moved {
  from = aws_s3_bucket.reports
  to   = module.storage.aws_s3_bucket.reports
}

import {
  to = aws_s3_bucket.archive
  id = "example-old-archive"
}

resource "aws_s3_bucket" "archive" {
  bucket = "example-old-archive"
}
```

Question: You only renamed a resource block, but the plan wants to destroy a database and create a new one. Why, and what do you do?
Answer: The address in the code identifies the object in the state, so a new name looks like a deleted resource and a new one. Add a moved block from the old address to the new one, and confirm that the plan no longer destroys anything.

## Controlling replacement with lifecycle rules
Some attributes cannot be changed on a live object, so Terraform must replace it. By default it destroys the old one first, which causes downtime. `create_before_destroy` reverses the order, but both objects exist for a while, so a fixed unique name will clash. `prevent_destroy` makes a plan fail if it would destroy the resource. That protection lives in the block itself, so deleting the whole block removes it as well. Turn on deletion protection in the cloud service too. `ignore_changes` tells Terraform to leave chosen attributes alone when another system manages them. Use it sparingly, because it also hides unwanted drift.

```hcl
resource "aws_security_group" "web" {
  name_prefix = "web-"
  vpc_id      = var.vpc_id

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_db_instance" "main" {
  identifier          = "orders"
  engine              = "postgres"
  instance_class      = "db.t4g.medium"
  allocated_storage   = 50
  username            = "orders"
  deletion_protection = true

  manage_master_user_password = true

  lifecycle {
    prevent_destroy = true
  }
}
```

Question: A database has prevent_destroy set. Can Terraform still delete it, and what extra protection do you add?
Answer: Yes. If someone removes the whole resource block, the rule goes with it and Terraform plans to destroy the database. Turn on deletion protection in the cloud service, keep backups and review every plan that contains a destroy.

## Splitting state and handling drift
One state for everything becomes slow and dangerous: each plan checks all objects, one lock blocks every team, and one mistake can reach the whole company. Split state by environment and by how often things change, for example network, database and app. Keep production in its own state and, if you can, its own cloud account. Workspaces share the same backend and code, so they are weak separation for production. Drift is the gap that appears when someone changes a resource outside Terraform. Run a scheduled plan to find it. Then either put the change into the code or apply to undo it. `terraform plan -refresh-only` shows only what changed outside.

```bash
terraform plan -refresh-only
terraform plan -detailed-exitcode
# exit code 0: no changes, 1: error, 2: changes are waiting
```

Question: Give two reasons to split one large Terraform state into smaller ones.
Answer: A mistake or a bad plan can only reach the objects in one state, so the damage is smaller. Plans are also faster, and teams do not block each other with one lock. The cost is that values must be passed between the parts.
