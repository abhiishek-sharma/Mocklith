---
title: Going further
level: intermediate
---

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

### Key points

- Two runs at once could both read the old state and overwrite each other's results, so the state would no longer match reality.

### Questions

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

### Key points

- With a pinned version you decide when to take a change and can review its plan.

### Questions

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

### Key points

- With count each server is known by its position.

### Questions

Question: You create servers with count from a list of names and delete the first name. Why does the plan touch the other servers too?
Answer: With count each server is known by its position. After the first name is removed, all later names move down one position, so Terraform sees changes at each index. With for_each and the names as keys, only the deleted server would be affected.
