---
title: Checks, tests, pipelines and secrets
level: advanced
---

## Preconditions, postconditions and check blocks
A variable check finds wrong input. But many mistakes are not in the input. The image that a data source found is for the wrong processor. The load balancer was created, but the site does not answer. Terraform has three more kinds of checks, each for another moment.

### The four kinds

| Check | Where | When | On failure |
|---|---|---|---|
| `validation` | in a variable | before the plan | error |
| `precondition` | in the `lifecycle` of a resource or data source, or in an output | before the action | error |
| `postcondition` | in the `lifecycle` of a resource or data source | after the action | error |
| `check` | on its own | at the end of plan and apply | only a warning |

### Preconditions: what I assume

```hcl
data "aws_ec2_instance_type" "chosen" {
  instance_type = var.instance_type
}

data "aws_ami" "app" {
  most_recent = true
  owners      = ["self"]
  filter {
    name   = "name"
    values = ["orders-*"]
  }
}

resource "aws_instance" "app" {
  ami           = data.aws_ami.app.id
  instance_type = var.instance_type
  subnet_id     = var.subnet_id

  lifecycle {
    precondition {
      condition = contains(
        data.aws_ec2_instance_type.chosen.supported_architectures,
        data.aws_ami.app.architecture,
      )
      error_message = "The image does not fit the processor of the instance type."
    }
  }
}
```

Without the check, the apply fails late with an error of the cloud, or the server starts and never becomes ready. With it, the plan stops, and the message says what to do.

### Postconditions: what I promise

```hcl
data "aws_vpc" "shared" {
  tags = { Name = var.network_name }

  lifecycle {
    postcondition {
      condition     = self.enable_dns_support
      error_message = "The network must have DNS support turned on."
    }
  }
}
```

`self` is the object itself. A postcondition on a data source checks what was found. On a resource it checks the result after the creation. The object then **exists**, though the run stops with an error. So everything that depends on it is not built on a wrong base.

Use a precondition for assumptions about **other** things, and a postcondition for promises about **this** thing.

If values are known only after the apply, the check runs during the apply. If they are known earlier, it runs in the plan already.

### check blocks: does it work?

```hcl
check "site_answers" {
  data "http" "home" {
    url = "https://${aws_lb.web.dns_name}/health"
  }

  assert {
    condition     = data.http.home.status_code == 200
    error_message = "The site answers with ${data.http.home.status_code}."
  }
}
```

A `check` may have one data source of its own, which is only visible inside. If the assertion fails, Terraform prints a **warning** and goes on. So a check never blocks a repair. It runs again at each plan, also when nothing changes. A daily plan therefore becomes a simple health check of the infrastructure, for example for a certificate that soon expires. It does not replace real monitoring, because once a day is too seldom.

### Good messages

A message is read by somebody who does not know your module. Say what is wrong, with the value, and what they can do:

- Bad: "Invalid value."
- Good: "db_size is 'huge', but this module supports small and medium. For more, use the overrides variable."

### Too many checks

Do not repeat what the platform or the provider checks clearly itself. Do not write a check for each attribute that you set yourself in the line above. Checks are worth it where a mistake is found late, costs much, or gives a message that nobody understands.

### Exercise

A module gets a list of subnet IDs for a database. There is a rule: the subnets must be in at least two zones. Where can you check this, and how?

### Solution

The input has only IDs, so a variable validation cannot know the zones. Read the subnets with a data source, and check before the creation:

```hcl
data "aws_subnet" "db" {
  for_each = toset(var.subnet_ids)
  id       = each.value
}

resource "aws_db_subnet_group" "main" {
  name_prefix = "orders-"
  subnet_ids  = var.subnet_ids

  lifecycle {
    precondition {
      condition = length(distinct([
        for s in data.aws_subnet.db : s.availability_zone
      ])) >= 2
      error_message = "Give subnets in at least two availability zones."
    }
  }
}
```

If the subnets are created in the same run, `toset(var.subnet_ids)` has unknown keys and fails. Then take a map from the caller, with names as keys and IDs as values.

### Key points

- validation checks inputs, precondition checks assumptions, postcondition checks results.
- check blocks only warn and run in every plan.
- After a failed postcondition, the object exists.
- Write messages for people who do not know the code.

### Questions

Question: What is the difference between a precondition and a variable validation?
Answer: A validation checks the values of input variables before planning. A precondition belongs to a resource, data source or output and can use everything that is known there, such as data sources and other resources. Use it for assumptions that go beyond the input.

Question: When do you use a check block and not a postcondition?
Answer: When a failure should be reported but must not stop the run, for example whether a site answers or a certificate expires soon. A postcondition stops everything that depends on the object. A check block only gives a warning and runs in each plan.

Question: A postcondition on a new server fails. Is the server there?
Answer: Yes. The condition is evaluated after the creation, so the server exists and is in the state. Terraform stops with an error, and dependent resources are not created. After the cause is fixed, the next run continues.

## Testing with terraform test
How do you know that your module still works after a change? You could apply it to a test account, look at the console and destroy it. `terraform test` does the same without you, and it can test much without creating anything.

### Kinds of tests

| Level | Tool | Time | Finds |
|---|---|---|---|
| Format, types | `fmt -check`, `validate` | seconds | typing errors |
| Style, known mistakes | `tflint` and scanners | seconds | wrong types of servers, open firewalls |
| Unit test | `terraform test` with `plan` | seconds | wrong logic |
| Integration test | `terraform test` with `apply` | minutes | what the platform really does |

### The first test

Test files end in `.tftest.hcl` and are in the root of the module or in the folder `tests`. This one tests the queue module of an earlier lesson:

```hcl
mock_provider "aws" {}

variables {
  name = "orders-emails"
}

run "timeout_follows_work" {
  command = plan

  variables {
    work_seconds = 20
  }

  assert {
    condition     = aws_sqs_queue.main.visibility_timeout_seconds == 120
    error_message = "The timeout must be six times the work."
  }
}

run "rejects_bad_name" {
  command = plan

  variables {
    name = "Orders Emails"
  }

  expect_failures = [var.name]
}
```

```bash
terraform init
terraform test
```

```text
tests/queue.tftest.hcl... in progress
  run "timeout_follows_work"... pass
  run "rejects_bad_name"... pass
tests/queue.tftest.hcl... tearing down
tests/queue.tftest.hcl... pass

Success! 2 passed, 0 failed.
```

- A `run` block is one test. `command = plan` only plans. The default is `apply`, which creates real things.
- `variables` at the top counts for all runs, and inside a run it wins.
- `assert` can look at resources, outputs and variables of the module.
- `expect_failures` says that this check **must** fail. So you test your validations.
- `mock_provider` replaces the provider with a false one. It needs no credentials and makes up values for computed attributes. It exists since version 1.7.

### Values that the mock invents

A mocked ARN is a random text. If your code or the provider checks its form, set your own value:

```hcl
mock_provider "aws" {
  mock_resource "aws_sqs_queue" {
    defaults = {
      arn = "arn:aws:sqs:eu-west-1:111122223333:mock"
    }
  }
}
```

A mock proves that **your logic** is right. It does not prove that AWS accepts the result. For this you need a real apply.

### A test with a real apply

```hcl
run "setup" {
  module {
    source = "./tests/setup"
  }
}

run "creates_queue" {
  variables {
    name = "test-${run.setup.suffix}"
  }

  assert {
    condition     = startswith(output.url, "https://")
    error_message = "The output url must be an address."
  }
}
```

The first run calls a small helper module that makes a random suffix, so that tests at the same time do not collide. `run.setup.suffix` reads its output. At the end, Terraform destroys everything in reverse order.

If the cleanup fails, for example because the run was killed, things remain and cost money. Use an own account for tests and a job that deletes old things every night.

### What is worth a test?

- Logic: conditions, loops, joined names, calculated ranges.
- Validations, both the good and the bad case.
- Security promises: "the bucket is never public", "the database is encrypted".
- Mistakes that happened once. Each gets a test.

Do **not** test that `name = var.name` sets the name. This only repeats the code.

### Tests with programs

**Terratest** is a library for Go. A test applies a configuration and then does anything a program can do: call an address, send a message, read a database. It is more powerful and needs more care. For most modules, the built-in tool is enough.

### Exercise

A module has the variable `environment` and creates a database with `multi_az = var.environment == "live"` and an output `backup_days`, which is 14 for live and 3 otherwise. Write tests for both environments that need no account.

### Solution

```hcl
mock_provider "aws" {}

run "live_is_protected" {
  command = plan
  variables {
    environment = "live"
  }
  assert {
    condition     = aws_db_instance.main.multi_az == true
    error_message = "Live needs a standby."
  }
  assert {
    condition     = output.backup_days == 14
    error_message = "Live keeps backups for 14 days."
  }
}

run "test_is_small" {
  command = plan
  variables {
    environment = "test"
  }
  assert {
    condition     = !aws_db_instance.main.multi_az && output.backup_days == 3
    error_message = "Test must stay cheap."
  }
}
```

Both runs only plan with a false provider, so they take seconds and can run in each pull request.

### Key points

- terraform test runs run blocks with plan or apply, and cleans up at the end.
- mock_provider allows fast tests of logic without an account.
- expect_failures tests that bad input is refused.
- Real applies in a separate account find what mocks cannot.

### Questions

Question: How do you test a Terraform module?
Answer: In layers: fmt, validate and linters first, then terraform test with plan and mocked providers for logic and validations, and then a few tests with a real apply in a test account. The expensive tests run before a release or at night, and the fast ones in each pull request.

Question: What does a mocked provider prove, and what does it not prove?
Answer: It proves that the module computes the right arguments from its inputs, without credentials and in seconds. It does not prove that the platform accepts them, that rights are enough or that the parts work together. Only a real apply shows this.

Question: What is expect_failures for?
Answer: It names a variable, check or resource whose condition must fail in this run. The test passes only if the bad input is refused. Without it, you would only test the happy cases and not notice when a validation no longer works.

## A pipeline for Terraform
If everybody applies from their own laptop, versions differ, credentials with full rights lie on ten machines, and nobody knows who changed what. A pipeline makes one way for all: change in a branch, plan on the pull request, review, apply after the merge.

### The flow

1. **Pull request**: format, validate, lint, scan, test, plan. The plan is shown in the pull request.
2. A person reads code **and** plan.
3. **Merge** to the main branch.
4. **Apply**: a new plan, saved to a file, and an apply of exactly this file. For live, somebody approves between the two.

```yaml
name: terraform
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write

concurrency:
  group: orders-live

jobs:
  plan:
    runs-on: ubuntu-latest
    env:
      TF_IN_AUTOMATION: "true"
      TF_INPUT: "false"
    defaults:
      run:
        working-directory: environments/live
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
        with:
          terraform_version: 1.11.4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::111122223333:role/terraform-plan
          aws-region: eu-west-1
      - run: terraform fmt -check -recursive
      - run: terraform init
      - run: terraform validate
      - run: terraform plan -out=tfplan
      - run: terraform show -no-color tfplan >> "$GITHUB_STEP_SUMMARY"
```

- `id-token: write` lets the job prove its identity to AWS by OIDC, without stored keys.
- `concurrency` allows only one run for this state at a time.
- `TF_INPUT=false` makes missing values an error, so the job does not wait for the keyboard.
- The version of Terraform is fixed.

In real projects, fix the actions to a full commit hash and not to a tag, because a tag can be moved to other code.

### Two roles

The role for the plan can only **read**. The role for the apply can write, and its trust policy accepts only the main branch or a protected environment. Why so strict? A plan runs code from a pull request. A data source of the type `external`, or a changed provider, can run any program during the **plan**. Somebody who may open a pull request could use the rights of this job. So do not run plans for pull requests from strangers without a look at the code.

Even a role that only reads can read the state and with it secrets. Be careful with who can start this job, and who can see its output.

### Apply

```bash
terraform init -input=false
terraform plan -input=false -out=tfplan -detailed-exitcode
terraform apply -input=false tfplan
```

`-detailed-exitcode` returns 2 if there are changes, so the job can skip the approval when there is nothing to do.

The plan of the pull request is a preview. Between it and the merge, other changes may arrive. So the plan **after** the merge is the one that is approved and applied. Some teams apply **before** the merge, from the pull request, so that the main branch only has what really works. Tools such as Atlantis support this. Both are fine, if there is only one rule.

### When an apply fails halfway

Terraform has no transaction. What was created stays, and it is recorded in the state. Do not go back in the state. Read the error, fix the code or the rights, and run again. The next plan has only the missing rest. If you want to return to the old infrastructure, revert the commit and apply that. This is a new change forward, and it can also destroy things, so read its plan.

### Speed and size

- Cache providers with `TF_PLUGIN_CACHE_DIR`.
- Run only for folders that changed, and for those that use a changed module.
- Split a state whose plan takes longer than a few minutes.

### Helpers for plans

A plan with 2,000 lines is not read. Put a summary on top that names destroyed and replaced objects. This program makes one from the JSON:

```python
import json
from collections import Counter

plan = json.loads("""
{"resource_changes": [
 {"address": "aws_lb.web", "change": {"actions": ["update"]}},
 {"address": "aws_db_instance.main", "change": {"actions": ["delete", "create"]}},
 {"address": "aws_sqs_queue.jobs", "change": {"actions": ["create"]}},
 {"address": "aws_vpc.main", "change": {"actions": ["no-op"]}}
]}
""")

names = {"delete/create": "replace", "create/delete": "replace"}
count, risky = Counter(), []
for item in plan["resource_changes"]:
    action = "/".join(item["change"]["actions"])
    action = names.get(action, action)
    count[action] += action != "no-op"
    if action in ("delete", "replace"):
        risky.append(f"{action}: {item['address']}")

print({name: number for name, number in sorted(count.items()) if number})
print("\n".join(risky) or "nothing is destroyed")
```

Output:
```text
{'create': 1, 'replace': 1, 'update': 1}
replace: aws_db_instance.main
```

### Exercise

In your team, the plan runs with administrator rights, on each pull request, and prints everything into a public log. Name three risks and how you remove them.

### Solution

1. **Foreign code with administrator rights.** Anybody who can open a pull request can run a program in the plan. Use a role that only reads, and start plans of outside contributors only after approval.
2. **Secrets in the log.** Plans can contain values that nobody marked as sensitive. Make the log private, show only a summary in the pull request, and store the plan file encrypted and for a short time.
3. **Nothing separates plan and apply.** With administrator rights, a job for a pull request could apply directly. The writing role must trust only the main branch or a protected environment with an approval.

### Key points

- Plan on the pull request, and apply a fresh, saved plan after the merge.
- Use OIDC, with a reading role for plans and a writing role only for the main branch.
- Allow only one run per state at a time.
- A plan can run foreign code, so treat pull requests from strangers with care.
- A failed apply is continued forward, not rolled back.

### Questions

Question: Describe a good pipeline for Terraform.
Answer: On a pull request it runs fmt, validate, scanners and tests, and shows a plan made with read rights. After review and merge it makes a new plan, saves it, waits for approval in production and applies exactly that file. Runs of one state are queued, credentials come from OIDC, and versions are fixed.

Question: Why is it dangerous to run terraform plan for pull requests from unknown people?
Answer: A plan executes providers and data sources, and some of them can start any program. The code of the pull request therefore runs with the credentials of the job and can read the state. Require an approval, use a role that only reads, and separate it from the applying role.

Question: An apply failed after creating half of the resources. How do you proceed?
Answer: The created resources are in the state, so nothing is lost. I read the error, fix the cause, and run plan and apply again, which creates only the rest. If we want to go back, we revert the code and apply that, after reading the plan. I do not restore an older state.

Question: Why make a new plan after the merge if there was one on the pull request?
Answer: Other merges or manual changes may have altered the state or the real objects since. The plan of the pull request is information for the review. The plan after the merge shows what will really happen, and only this saved file is applied.

## Policy as code and security scanning
Reviewers get tired. On Friday afternoon, nobody sees the line that opens the database to the world. Rules that can be written down should be checked by a machine, every time.

### Three places for rules

| Place | Example of a tool | Sees |
|---|---|---|
| The code | Trivy, Checkov, TFLint | files, without values from outside |
| The plan | OPA with Conftest, Sentinel | the real values and what will be destroyed |
| The platform | service control policies, admission rules | every call, also those without Terraform |

Checks of the code are fast and find known mistakes. Checks of the plan can judge the change. Rules in the platform cannot be avoided. Good teams use all three.

### Scanners

```bash
tflint --recursive
trivy config --severity HIGH,CRITICAL .
checkov -d . --quiet
```

They know hundreds of rules: unencrypted disks, open ports, public buckets, missing logs. The first run in an old project gives hundreds of findings. Do not demand all repairs at once. Accept the present state in a list, and stop only **new** findings of high severity.

Exceptions belong next to the code, with a reason:

```hcl
#trivy:ignore:AVD-AWS-0107
resource "aws_vpc_security_group_ingress_rule" "https" {
  # Public web shop, open on purpose. Reviewed 2026-05.
  security_group_id = aws_security_group.alb.id
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
}
```

### Rules for the plan

`terraform show -json tfplan` gives the plan as JSON. For each resource it has the type, the address, the actions, and the values before and after. You can check it with any language. Here are three rules in Python:

```python
import json

PLAN = json.loads("""
{"resource_changes": [
 {"address": "aws_db_instance.main", "type": "aws_db_instance",
  "change": {"actions": ["delete", "create"],
             "after": {"storage_encrypted": true, "tags": {"team": "pay"}}}},
 {"address": "aws_db_instance.new", "type": "aws_db_instance",
  "change": {"actions": ["create"],
             "after": {"storage_encrypted": false, "tags": null}}}
]}
""")
KEEP = {"aws_db_instance", "aws_s3_bucket", "aws_dynamodb_table"}


def problems(plan):
    for item in plan["resource_changes"]:
        actions, name = item["change"]["actions"], item["address"]
        after = item["change"]["after"] or {}
        if "delete" in actions and item["type"] in KEEP:
            yield f"{name}: destroys data"
        if item["type"] == "aws_db_instance" and after:
            if not after.get("storage_encrypted"):
                yield f"{name}: storage is not encrypted"
        if "create" in actions and "team" not in (after.get("tags") or {}):
            yield f"{name}: tag team is missing"


print("\n".join(problems(PLAN)))
```

Output:
```text
aws_db_instance.main: destroys data
aws_db_instance.new: storage is not encrypted
aws_db_instance.new: tag team is missing
```

Mind two details. For a deletion, `after` is null. And values known only after the apply are not in `after` at all. They are listed in `after_unknown`. A rule must decide what "unknown" means, and for security it should mean "a person must look".

### The same with OPA

**Open Policy Agent** (OPA) is a general engine for rules, with a language called **Rego**. **Conftest** runs it on files:

```rego
package main

import rego.v1

protected := {"aws_db_instance", "aws_s3_bucket", "aws_dynamodb_table"}

deny contains msg if {
  some item in input.resource_changes
  item.type in protected
  "delete" in item.change.actions
  msg := sprintf("%s: destroys data", [item.address])
}
```

```bash
terraform show -json tfplan > plan.json
conftest test plan.json
```

Rego takes some time to learn. It is worth it if you use OPA for Kubernetes and other things too. **Sentinel** is a similar product that is part of HCP Terraform and Terraform Enterprise.

### Writing good rules

1. Begin as a warning. After some weeks, when you know the false alarms, make it an error.
2. Explain in the message why, and what to do.
3. Give a way for exceptions: a label on the pull request, set by a second person, recorded and with an end date.
4. Test rules with small plan files, one good and one bad.
5. Few rules that count. If every pull request fails for something small, people learn to ignore the checks.

### Rules for modules

The best rule is one that nobody can break. If your module for databases always turns on encryption, no check is needed. So a rule can also say: "databases are only created by our module, version 3 or later".

### Exercise

Your company wants: (a) no resource outside the region `eu-west-1`, (b) no deletion of databases without a second person, (c) correct layout of the code. Choose the best place for each check.

### Solution

- (a) In the platform, by an organization policy that denies other regions. It also stops people who use the console. A check of the plan in addition gives an earlier and friendlier message.
- (b) On the plan, since only the plan knows that something will be destroyed. The pipeline fails unless a label by a second person is present. The deletion protection of the database adds a second line.
- (c) On the code, with `terraform fmt -check` and TFLint, because this needs neither values nor credentials.

### Key points

- Scan the code for known mistakes, check the plan for real effects, and enforce the most important rules in the platform.
- The JSON of the plan has actions and values before and after.
- Unknown values need a decision, and for security that is a human look.
- Start rules as warnings, with clear messages and a way for exceptions.

### Questions

Question: What is policy as code?
Answer: Company rules written as programs that run automatically, for example on each Terraform plan: databases must be encrypted, or nothing with data may be destroyed without approval. They are versioned, tested and applied in the same way every time, in place of a list that reviewers must remember.

Question: What can a check of the plan find that a scan of the code cannot?
Answer: The real values after variables, modules and data sources are evaluated, and the actions, above all replacements and deletions. A scan of the files does not know which values are passed or what exists already.

Question: A new scanner reports 400 findings in an old repository. How do you introduce it?
Answer: I record the present findings as a baseline and let the pipeline fail only for new ones of high severity. The old findings become tasks ordered by risk. Exceptions are written next to the code with a reason, so that the tool stays useful and people do not switch it off.

## Secrets and ephemeral values
A database needs a password, and an app needs a token. With Terraform, these values can end up in three places where they do not belong: the code, the plan file and the state.

### Where secrets leak

- **Code**: `password = "..."` in a file stays in the Git history forever.
- **State**: every normal argument is stored there as readable text. This is also true for `random_password` and for data sources that read a secret.
- **Plan file and logs**: a saved plan has all the values.

`sensitive = true` only hides the value on the screen. This is the misunderstanding that interviewers look for.

### Way 1: do not know the secret

The best way is that Terraform never sees it. Many services create a password themselves and put it into a secret store:

```hcl
resource "aws_db_instance" "main" {
  identifier        = "orders"
  engine            = "postgres"
  instance_class    = "db.m7g.large"
  allocated_storage = 100
  username          = "dbadmin"

  manage_master_user_password = true
}

output "secret_arn" {
  value = aws_db_instance.main.master_user_secret[0].secret_arn
}
```

Terraform passes on only the **address** of the secret. The app reads the value itself at its start, with its role. The same idea works for tokens from outside: Terraform creates an empty secret, and a person or another system fills in the value.

### Way 2: ephemeral values

Since version 1.10, Terraform knows **ephemeral** values. They exist only during a run and are never written to the state or a plan. An `ephemeral` block reads or makes such a value. The provider must offer it, for `random_password` from version 3.7 of the random provider:

```hcl
ephemeral "random_password" "db" {
  length  = 32
  special = false
}

resource "aws_secretsmanager_secret" "db" {
  name_prefix = "orders-db-"
}

resource "aws_secretsmanager_secret_version" "db" {
  secret_id                = aws_secretsmanager_secret.db.id
  secret_string_wo         = ephemeral.random_password.db.result
  secret_string_wo_version = 1
}
```

`secret_string_wo` is a **write-only argument** (since version 1.11). Terraform sends it to the platform and does not store it. Because it is not in the state, Terraform cannot notice a change. This is what the version number is for. If you raise it from 1 to 2, the value is sent again. So a rotation is a change of one number.

An ephemeral random value is new in **each** run. If two resources need the same password, do not use the random value twice. Store it once, and read it back for the second:

```hcl
ephemeral "aws_secretsmanager_secret_version" "db" {
  secret_id = aws_secretsmanager_secret_version.db.secret_id
}

resource "aws_db_instance" "legacy" {
  identifier          = "legacy"
  engine              = "mysql"
  instance_class      = "db.t4g.medium"
  allocated_storage   = 50
  username            = "dbadmin"
  password_wo         = ephemeral.aws_secretsmanager_secret_version.db.secret_string
  password_wo_version = 1
}
```

Ephemeral values may only be used in certain places: write-only arguments, provider settings, other ephemeral blocks, locals, and variables or outputs of modules that are marked `ephemeral = true`. If you put one into a normal argument, Terraform stops with an error. This is the protection.

```hcl
variable "monitoring_token" {
  type      = string
  ephemeral = true
  sensitive = true
}

provider "example" {
  token = var.monitoring_token
}
```

This variable can be passed as `TF_VAR_monitoring_token` and leaves no trace.

### Credentials for Terraform itself

These are the most powerful secrets of all. Use short-lived ones: your own sign-in with the cloud's CLI on the laptop, and OIDC in the pipeline. HashiCorp Vault can create credentials for a few minutes for many systems.

### Protecting the state anyway

Old resources, connection texts and private keys will still be in some states. So the rules for the state stay: encrypted, few readers, access recorded. OpenTofu can also encrypt the state itself with a key, before it leaves the machine.

### When a secret was committed

1. **Rotate it at once.** Consider it known, even in a private repository.
2. Look into the logs for its use.
3. Then clean the history of Git, if your rules demand it. Copies exist anyway.
4. Add a scanner for secrets before each commit and in the pipeline.

The order matters. Cleaning the history first wastes the minutes in which the secret still works.

### Exercise

This code is in use. Where is the password stored, and how do you change it so that the password no longer appears in the state? The app reads it from a secret store.

```hcl
resource "random_password" "db" {
  length = 24
}

resource "aws_db_instance" "main" {
  # other arguments
  password = random_password.db.result
}
```

### Solution

It is in the state twice: in `random_password.db` and in the database resource. It is also in each saved plan that creates it.

Change it in one step to `manage_master_user_password = true`, and remove `password` and the resource `random_password`. AWS creates a new password, stores it in Secrets Manager and rotates it. Plan the switch with the app: it must read the new secret at the moment of the change, or it loses the connection.

Older versions of the state in the bucket still have the old password. As it has been changed, this does no harm. That is one more reason to rotate, and not only to hide.

### Key points

- sensitive hides a value on the screen, while the state still has it in readable form.
- Best of all, Terraform knows only the address of a secret and never its value.
- Ephemeral values and write-only arguments leave no trace in state and plan.
- A write-only argument is sent again only when its version number changes.
- A leaked secret is rotated first and removed from the history second.

### Questions

Question: Where are secrets stored when you use random_password for a database?
Answer: In the state as readable text, in the random resource and in the database resource, and in saved plan files. Marking them as sensitive only hides them in the output. Use a password that the platform manages, or an ephemeral value with a write-only argument.

Question: What is a write-only argument?
Answer: An argument whose value Terraform sends to the provider but never stores in the state or plan. It accepts ephemeral values. Since Terraform cannot compare it, a second argument with a version number tells it when to send the value again.

Question: Why can you not use the same ephemeral random password in two resources over time?
Answer: An ephemeral value is made again in each run, so a later update of one resource would get another password than the other. Store the value once in a secret store, and read it from there for all uses.

Question: A database password was pushed to Git. What do you do first?
Answer: Change the password, because it must be treated as known. Then check access logs, find out how it came into the code, move it to a secret store and add a secret scanner. Removing it from the history comes last and does not replace the change.
