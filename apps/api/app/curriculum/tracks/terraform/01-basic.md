---
title: The basics
level: basic
---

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

### Key points

- That symbol means the resource will be destroyed and created again, because some change cannot be made in place.

### Questions

Question: The plan shows -/+ next to a database. Why should you stop and read it carefully?
Answer: That symbol means the resource will be destroyed and created again, because some change cannot be made in place. For a database this can mean downtime and lost data, so find the attribute that forces the replacement first.

## What the state file is for
Terraform records what it manages in a state file. The state links each resource block in your code to the id of a real object, so Terraform knows that `aws_s3_bucket.reports` is that exact bucket. In a plan it compares three things: your code, the state and the real infrastructure. If the state is lost, Terraform no longer knows that the objects exist and tries to create them again. The state can also contain passwords and other secrets as readable text, so never commit it to Git. Do not edit it by hand either. Use commands such as `terraform state list` and `terraform state show`.

```bash
terraform state list
terraform state show aws_s3_bucket.reports
```

### Key points

- Terraform no longer knows which real objects belong to the code, so it plans to create everything again, which fails or makes duplicates.

### Questions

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

### Key points

- No.

### Questions

Question: Does marking a variable as sensitive keep a password out of the state file?
Answer: No. It only hides the value in the plan and command output, while the state can still hold it as readable text. You must also protect the state itself with encryption and strict access.
