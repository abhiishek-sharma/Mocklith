---
title: In depth
level: advanced
---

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

### Key points

- The address in the code identifies the object in the state, so a new name looks like a deleted resource and a new one.

### Questions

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

### Key points

- Yes.

### Questions

Question: A database has prevent_destroy set. Can Terraform still delete it, and what extra protection do you add?
Answer: Yes. If someone removes the whole resource block, the rule goes with it and Terraform plans to destroy the database. Turn on deletion protection in the cloud service, keep backups and review every plan that contains a destroy.

## Splitting state and handling drift
One state for everything becomes slow and dangerous: each plan checks all objects, one lock blocks every team, and one mistake can reach the whole company. Split state by environment and by how often things change, for example network, database and app. Keep production in its own state and, if you can, its own cloud account. Workspaces share the same backend and code, so they are weak separation for production. Drift is the gap that appears when someone changes a resource outside Terraform. Run a scheduled plan to find it. Then either put the change into the code or apply to undo it. `terraform plan -refresh-only` shows only what changed outside.

```bash
terraform plan -refresh-only
terraform plan -detailed-exitcode
# exit code 0: no changes, 1: error, 2: changes are waiting
```

### Key points

- A mistake or a bad plan can only reach the objects in one state, so the damage is smaller.

### Questions

Question: Give two reasons to split one large Terraform state into smaller ones.
Answer: A mistake or a bad plan can only reach the objects in one state, so the damage is smaller. Plans are also faster, and teams do not block each other with one lock. The cost is that values must be passed between the parts.
