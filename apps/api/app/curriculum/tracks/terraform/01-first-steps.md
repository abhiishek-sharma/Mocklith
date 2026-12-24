---
title: First steps with Terraform
level: basic
---

## What Terraform does and why teams use it
Suppose that your app needs a network, two servers, a database and a DNS name. You can click them together in the web console of a cloud. Three months later you need the same for a test environment. Nobody remembers each click, and the two environments differ in ways that you find out at night.

**Infrastructure as code** solves this. You describe servers, networks and databases in text files. A tool reads the files and creates what they describe. The files live in Git, so every change has an author, a review and a history. **Terraform** is the most widely used tool of this kind.

### You describe the result, not the steps

A shell script says *how*: create this, then create that. If you run it twice, you get everything twice, or an error. Terraform files say *what* should exist. This is called **declarative**.

```hcl
resource "aws_s3_bucket" "reports" {
  bucket = "example-team-reports"
}
```

This block says: "there should be a bucket with this name". Run Terraform once, and it creates the bucket. Run it again, and it sees that everything is as described and does nothing. Change the file, and it changes only the difference. An operation that you can repeat without a further effect is **idempotent**.

### The parts

- **Terraform Core** is the program `terraform`. It reads your files, compares, plans, and decides the order.
- A **provider** is a plugin that knows one platform: AWS, Azure, Google Cloud, Kubernetes, GitHub, a DNS service. It turns the wishes of Core into API calls. Thousands of providers exist.
- A **resource** is one thing that a provider manages, such as a bucket or a server.
- The **state** is a file in which Terraform remembers which real object belongs to which block.

### The cycle of work

1. **Write**: change the files.
2. `terraform init`: download the providers. Needed once per folder, and again when providers or modules change.
3. `terraform plan`: compare files, state and reality, and show what would change. This changes no infrastructure.
4. `terraform apply`: carry out the changes after your yes.

The plan is the reason why teams trust Terraform. You see "1 to add, 0 to change, 1 to destroy" **before** it happens, and a colleague can read it too.

How does it decide? This small model compares what is wanted with what exists:

```python
def plan(wanted, existing):
    steps = []
    for name in sorted(wanted.keys() | existing.keys()):
        if name not in existing:
            steps.append(("create", name))
        elif name not in wanted:
            steps.append(("destroy", name))
        elif wanted[name] != existing[name]:
            steps.append(("update", name))
    return steps


wanted = {"network": {"range": "10.0.0.0/16"}, "server": {"size": "large"}}
existing = {"server": {"size": "small"}, "old-disk": {"size": 20}}
print(plan(wanted, existing))
print(plan(wanted, wanted))
```

Output:
```text
[('create', 'network'), ('destroy', 'old-disk'), ('update', 'server')]
[]
```

The second call shows the idempotent case: nothing to do.

### Compared with other tools

| Tool | Main job | Difference |
|---|---|---|
| Ansible | set up software on machines | works step by step, no plan from a state |
| CloudFormation, Bicep | infrastructure of one cloud | only that cloud, state is kept by the cloud |
| Pulumi, AWS CDK | infrastructure from a program | Python, TypeScript and others in place of HCL |
| Kubernetes manifests | apps inside a cluster | a controller corrects differences all the time |
| Helm | packages for Kubernetes | does not create the cluster |

Terraform and Ansible are often used together: one creates the servers, the other sets them up. Terraform can start scripts on servers, but it is not good at it. Images with everything installed are a better way.

### Terraform and OpenTofu

In 2023, the license of Terraform changed from an open source license to the Business Source License. You can still use it for free for your own infrastructure, but not to build a competing product. A group under the Linux Foundation continued the last open version as **OpenTofu**. Its command is `tofu`, and the language is nearly the same. Everything in this course works with both, unless it says otherwise. The last chapter lists the differences.

### When not to use it

For one hobby server, clicking is faster. For software that changes many times a day inside a cluster, use tools made for that. Terraform is right for things that live long and that more than one person must understand.

### Exercise

A company creates servers with a shell script that calls the CLI of its cloud. The script stopped in the middle yesterday, and today somebody ran it again. Describe what probably happened, and what Terraform would do in the same case.

### Solution

The script began at the top again and created the first servers a second time, or it stopped at once because a name already existed. Somebody must now find out by hand what is there.

Terraform writes each created object into its state. If a run stops in the middle, the next `terraform plan` compares files, state and reality, and lists only the missing parts. The next apply continues with these.

### Key points

- Terraform files describe the wanted result, and Terraform finds the steps.
- Core plans, providers call the APIs, and the state links code to real objects.
- The cycle is write, init, plan, apply.
- A plan with no changes means that code, state and reality agree.

### Questions

Question: What does declarative mean in Terraform, and how is it different from a script?
Answer: You describe the final state, and the tool works out which actions lead to it. A script lists the actions, so running it twice can do things twice. With Terraform, a second run without changes in the code does nothing.

Question: What is a provider?
Answer: A plugin that connects Terraform with the API of one platform, such as a cloud or a DNS service. It defines the resource types and performs create, read, update and delete calls. Terraform Core itself knows nothing about any cloud.

Question: How do Terraform and Ansible differ, and can they work together?
Answer: Terraform creates and changes infrastructure and keeps a state, so it can plan and also delete what is no longer described. Ansible mainly sets up software on existing machines, step by step. A common split is Terraform for networks and servers and Ansible, or prepared images, for what runs on them.

## Installing Terraform and running your first apply
You can learn most of Terraform without any cloud account. In this lesson you manage a file and a random name on your own machine. The steps are the same as for a data center.

### Installation

Terraform is one program without any other parts. Take it from the package source of the maker for your system, or from a version manager such as `tfenv`, `tenv` or `mise`. A version manager is useful, because different projects often need different versions.

```bash
terraform version
terraform -install-autocomplete
```

Also install the extension for your editor. It shows mistakes while you type and knows the arguments of each resource.

### The first configuration

Create an empty folder with one file, `main.tf`:

```hcl
terraform {
  required_version = ">= 1.11"
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.5"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

resource "random_pet" "server" {
  length = 2
}

resource "local_file" "greeting" {
  filename = "${path.module}/greeting.txt"
  content  = "This server is called ${random_pet.server.id}.\n"
}
```

Read it from the top.

- The `terraform` block has settings for Terraform itself: which version may run this, and which providers it needs. `~> 2.5` allows 2.5, 2.6 and so on, but not 3.0.
- `resource "random_pet" "server"` has two labels. The first is the **type**, which comes from the provider. The second is a **name** that you choose, valid only inside this code.
- `random_pet.server.id` reads a value from the other resource. This also tells Terraform the order: first the name, then the file.
- `path.module` is the folder of this file.

### init

```bash
terraform init
```

It downloads the two providers into the folder `.terraform`, and it writes `.terraform.lock.hcl`, which records the exact versions. Commit the lock file to Git. Do not commit the folder `.terraform`.

### plan and apply

```bash
terraform plan
terraform apply
```

`apply` shows the plan again and asks. Only the word `yes` starts it. The end of the answer looks like this:

```text
random_pet.server: Creating...
random_pet.server: Creation complete after 0s [id=clever-otter]
local_file.greeting: Creating...
local_file.greeting: Creation complete after 0s [id=5f1c...]

Apply complete! Resources: 2 added, 0 changed, 0 destroyed.
```

Now run `terraform plan` once more. It answers "No changes. Your infrastructure matches the configuration." The random name did not change, because Terraform keeps it in the state.

### See how it repairs

Delete the file `greeting.txt` by hand and run `terraform plan`. Terraform reads the real world first, notices that the file is gone, and plans to create it again. Then change the text in `main.tf` and plan again. A file resource cannot be updated in place, so the plan shows a replacement: destroy the old one, create a new one.

### The files in the folder

| File | Purpose | In Git? |
|---|---|---|
| `*.tf` | your code | yes |
| `.terraform.lock.hcl` | exact provider versions | yes |
| `.terraform/` | downloaded providers and modules | no |
| `terraform.tfstate` | the state | no |
| `terraform.tfstate.backup` | the state before | no |
| `*.tfvars` with secrets | input values | no |

### Cleaning up

```bash
terraform destroy
```

This plans the deletion of everything in the state and asks for a `yes`. In a folder for practice, do this at the end of the day. In production, nobody should ever have a reason to type it.

### Common first errors

- `Inconsistent dependency lock file` or `provider ... is not installed`: run `terraform init`.
- `Unsupported argument`: a typing mistake, or the argument belongs into another block.
- `No configuration files`: you are in the wrong folder. Terraform reads all `.tf` files of the present folder, and no files from folders below it.
- `Reference to undeclared resource`: the type or name in the reference does not match any block.

### Exercise

Extend the example: create three words in the pet name, and write a second file `info.txt` that contains the length of the greeting text in characters. Which resources does the plan replace, and why?

### Solution

```hcl
resource "random_pet" "server" {
  length = 3
}

resource "local_file" "info" {
  filename = "${path.module}/info.txt"
  content  = "${length(local_file.greeting.content)} characters\n"
}
```

The plan says 3 to add and 2 to destroy. `random_pet` cannot change its length in place, so it is replaced. The greeting depends on its value, so its content changes and it is replaced too. `info` is new. A change in one resource can flow through all that depend on it, and this is why you read the whole plan.

### Key points

- A folder with .tf files is one configuration, and init prepares it.
- plan shows and apply acts, after a yes.
- Commit the code and the lock file, and never the state or the .terraform folder.
- Terraform compares with reality at each plan, so it notices what was changed by hand.

### Questions

Question: What does terraform init do?
Answer: It prepares the folder: it downloads the required providers and modules, sets up the backend for the state, and writes or checks the lock file. It is safe to run again. You need it for a new copy of the code and after changes to providers, modules or the backend.

Question: Which files of a Terraform project belong in Git?
Answer: The .tf files, the lock file .terraform.lock.hcl, and variable files without secrets. The state files and the .terraform folder do not. The state can hold secrets and must be shared through a remote backend instead.

Question: You ran apply, then deleted a managed object by hand. What does the next plan show?
Answer: Terraform refreshes its view of the real objects first and sees that the object is missing. The code still describes it, so the plan creates it again.

## Reading a plan like a reviewer
Most accidents with Terraform were visible in the plan. Somebody typed `yes` without reading. So reading plans is the most valuable skill in daily work, and interviewers test it.

### The symbols

| Symbol | Meaning | Danger |
|---|---|---|
| `+` | create | low |
| `~` | update in place | usually low |
| `-` | destroy | high |
| `-/+` | destroy, then create | high, with a gap |
| `+/-` | create, then destroy | medium |
| `<=` | read a data source during apply | none |

### A plan with a replacement

```text
  # aws_db_instance.main must be replaced
-/+ resource "aws_db_instance" "main" {
      ~ address           = "orders.example.internal" -> (known after apply)
      ~ availability_zone = "eu-west-1a" -> "eu-west-1b" # forces replacement
      ~ id                = "db-7F2K" -> (known after apply)
        identifier        = "orders"
      ~ tags              = {
          + "team" = "billing"
        }
        # (41 unchanged attributes hidden)
    }

Plan: 1 to add, 0 to change, 1 to destroy.
```

Read in this order.

1. **The last line first.** "1 to destroy". Did you expect a destroy? If not, stop.
2. **The headline**: "must be replaced". For a database this means an empty new one.
3. **Find the words `# forces replacement`.** They name the attribute that cannot be changed on a living object. Here somebody changed the zone.
4. **The other lines.** `(known after apply)` marks values that exist only after the creation. The tags alone would have been a harmless update.

Why can an attribute force a replacement? The provider knows that the API of the cloud has no call to change it. A server cannot move to another network, so the only way is a new server.

### Words in the headline

- `will be created`, `will be updated in-place`, `will be destroyed`
- `must be replaced`: an attribute forces it
- `is tainted, so must be replaced`: its creation failed halfway earlier
- `will be destroyed (because ... is not in configuration)`: the block was removed or renamed
- `has moved to`: a rename without any change

The reason in brackets is precious. "because it is not in configuration" after a small rename is a sign that you forgot to tell Terraform about the move. You learn how in the chapter on state.

### Values that are not known yet

If a value is known only after the apply, everything that depends on it is unknown too. So a replacement of one resource can show ten others with `(known after apply)`. Sometimes only the text is unknown and the result will be equal. When the unknown value belongs to an attribute that forces replacement, the plan must assume the worst.

### Notes about changes outside

A plan can begin with "Objects have changed outside of Terraform". Somebody changed something by hand, and it affects your plan. Do not skip this. Your apply may undo an emergency repair of last night.

### Save the plan and apply exactly that

```bash
terraform plan -out=tfplan
terraform show tfplan
terraform apply tfplan
```

Between a plan and a later apply, the world can change. With a saved plan, Terraform does exactly what was reviewed, without asking again. If the state has changed in the meantime, it refuses with "Saved plan is stale". In pipelines, always do it this way. The plan file can contain secrets in readable form, so treat it like the state.

### Useful options

| Option | Effect |
|---|---|
| `-out=FILE` | save the plan |
| `-var`, `-var-file` | set input values |
| `-target=ADDRESS` | only this resource and what it needs, for emergencies |
| `-replace=ADDRESS` | plan a new copy of this resource |
| `-refresh-only` | show only what changed outside |
| `-destroy` | plan the deletion of everything |
| `-detailed-exitcode` | 0 no changes, 1 error, 2 changes |

`-target` is tempting and harmful as a habit. It leaves code and reality apart, and the next full plan surprises somebody else.

### A checklist for a review

1. How many are destroyed, and do I know each of them?
2. Is there a `forces replacement` on something with data or an address that others use?
3. Do changes to firewalls and rights open more than intended?
4. Is this the right environment and account?
5. Is there anything in the plan that does not belong to the change in the code? This is drift or a forgotten apply.

### Exercise

A colleague changed one line, the `description` of a security group, from "web" to "web servers". The plan says: 1 to add, 3 to change, 1 to destroy. Is this normal? What could happen in production?

### Solution

Yes, it is normal. On AWS, the description of a security group cannot be changed, so this attribute forces a replacement. The three changes are servers or rules that refer to the ID of the group and get the new one.

In production there are two dangers. The old group cannot be deleted while servers use it, so the apply can wait and then fail. And the default order, destroy first, does not work here at all. A solution is `create_before_destroy` with a name prefix, which you learn later. The better answer: leave the description as it is. A nicer text is not worth a risk to production.

### Key points

- Look at the number of destroys first, and stop if one is unexpected.
- "forces replacement" names the attribute that causes a new object.
- Save the plan and apply that file, so that what runs is what was reviewed.
- Use -target only in emergencies.

### Questions

Question: The plan shows -/+ next to a database. What does it mean, and what do you do?
Answer: The database would be destroyed and created again, so its data would be lost. I look for the attribute with "forces replacement", find out which change caused it, and undo or replace that change. If a new database is really needed, I plan a migration of the data first.

Question: Why should a pipeline apply a saved plan file?
Answer: Between review and apply, code, state or reality can change. A saved plan makes sure that exactly the reviewed actions run. If the state has changed in between, Terraform rejects the plan as stale, and a new review is needed.

Question: What does "known after apply" mean?
Answer: The value is created by the platform, for example an ID or an address, so it does not exist at plan time. Everything that depends on it is also unknown in the plan. This matters when a for_each or count depends on such a value, because their keys must be known at plan time.

Question: When is -target justified?
Answer: For recovering from an error or for creating one part first in an emergency. It ignores the rest of the configuration, so code and reality can drift apart. After it, run a normal plan to see and apply what was left out.

## HCL: blocks, arguments and files
Terraform files are written in **HCL**, the HashiCorp Configuration Language. It has few rules. If you know them all at the start, you will not guess later.

### Three pieces

```hcl
resource "aws_instance" "web" {
  ami           = "ami-0abc1234def567890"
  instance_type = "t4g.small"

  root_block_device {
    volume_size = 30
  }

  tags = {
    Name = "web-1"
    team = "shop"
  }
}
```

- A **block** has a type (`resource`), labels in quotes and a body in braces. Blocks can contain blocks, such as `root_block_device`.
- An **argument** gives a value to a name: `ami = "..."`. The part to the right of `=` is an **expression**.
- `tags` is an argument whose value is a **map**. It has an `=`. `root_block_device` is a block and has none.

The question "block or map?" causes many errors. The documentation of the resource tells you. If you write `root_block_device = { ... }`, Terraform says "Unsupported argument".

### The block types

| Block | Purpose |
|---|---|
| `terraform` | versions, providers, backend |
| `provider` | settings of a provider, such as the region |
| `resource` | something to manage |
| `data` | something that exists, only to read |
| `variable` | an input |
| `locals` | names for values |
| `output` | a result |
| `module` | a call of another folder |
| `moved`, `import`, `removed` | changes of the state |
| `check` | a test of the running system |
| `ephemeral` | a value that is never stored |

There are no classes and no functions of your own. This list is nearly the whole language.

### Values

```hcl
locals {
  name    = "orders"
  copies  = 3
  public  = false
  nothing = null
  zones   = ["a", "b"]
  sizes   = { test = "small", live = "large" }

  first_zone = local.zones[0]
  live_size  = local.sizes["live"]
  label      = "${local.name}-${local.sizes.test}"

  script = <<-EOT
    #!/bin/bash
    echo "starting ${local.name}"
  EOT
}

output "label" {
  value = local.label
}

output "script" {
  value = local.script
}
```

- `${ }` puts an expression into a text. If the expression is all there is, write it without quotes: `local.name` and not `"${local.name}"`.
- `<<-EOT` starts a **heredoc**, a text over several lines. The minus sign removes the common spaces at the start of the lines.
- To write `${` as plain text, for example in a shell script, double the sign: `$${HOME}`.
- `null` means "not set", as if the argument were missing.

After an apply, `terraform output` prints:

```text
label = "orders-small"
script = <<EOT
#!/bin/bash
echo "starting orders"

EOT
```

### References

| Reference | Meaning |
|---|---|
| `aws_instance.web.id` | attribute of a resource |
| `data.aws_ami.linux.id` | attribute of a data source |
| `var.region` | input variable |
| `local.name` | local value |
| `module.network.vpc_id` | output of a module |
| `path.module`, `path.root` | folder of this module, of the root |
| `terraform.workspace` | name of the workspace |

Note `local.name` without an "s", although the block is called `locals`.

### Files

Terraform reads **all** `.tf` files of the folder as one text. Neither the names nor the order of the files and blocks matter. A common division is:

```text
main.tf         the main resources
variables.tf    inputs
outputs.tf      results
versions.tf     terraform block with versions
providers.tf    provider settings
locals.tf       local values
```

In larger folders, divide by topic: `network.tf`, `database.tf`. Files that end in `_override.tf` change blocks of other files. Avoid them, because they hide what is happening.

### Format and check

```bash
terraform fmt -recursive
terraform validate
terraform console
```

- `fmt` gives all files the same layout. Run it before each commit, and check it in the pipeline with `fmt -check`.
- `validate` finds wrong arguments and missing references without any cloud access. It needs `init` first.
- `console` lets you try expressions. It is the fastest way to learn functions.

```text
> 5 * 60
300
> upper("web")
"WEB"
> cidrsubnet("10.0.0.0/16", 8, 3)
"10.0.3.0/24"
```

Comments start with `#`, and `//` and `/* */` work as well. Use `#`.

### Names

Use lower case and underscores for names in code: `aws_instance.web_server`. Do not repeat the type: `aws_instance.web`, not `aws_instance.web_instance`. If there is only one of its kind, `this` or `main` is common.

### Exercise

Find three errors and one bad habit.

```hcl
resource "aws_instance" web {
  ami = ami-0abc1234def567890
  tags {
    Name = "web"
  }
  user_data = "echo ${locals.name}"
}
```

### Solution

```hcl
resource "aws_instance" "web" {
  ami = "ami-0abc1234def567890"
  tags = {
    Name = "web"
  }
  user_data = "echo ${local.name}"
}
```

1. The bad habit: labels belong in quotes. HCL accepts a simple label without them, and `terraform fmt` adds them.
2. The image ID is a text and needs quotes.
3. `tags` is an argument with a map, so it needs `=`.
4. A reference to a local value begins with `local`, without an "s".

### Key points

- Blocks have labels and a body, and arguments have an equals sign.
- All .tf files of one folder form one configuration, and order does not matter.
- Quotes are for text, and references stand alone or inside ${ }.
- fmt, validate and console are your daily helpers.

### Questions

Question: Does the order of blocks or files matter in Terraform?
Answer: No. All .tf files in the folder are read together, and the order of the work comes from references between the resources. You arrange files for human readers.

Question: What is the difference between terraform validate and terraform plan?
Answer: validate checks syntax, types and references without contacting the platform or the state. plan also reads the state and the real objects and shows what would change. A valid configuration can still fail in plan or apply, for example because of missing rights.

Question: What is the difference between a nested block and a map argument?
Answer: A nested block has no equals sign, and its content is defined by the schema of the provider. A map argument is an expression after an equals sign, so you can compute it, for example with merge. To create nested blocks in a loop, you need a dynamic block.
