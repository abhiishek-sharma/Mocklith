---
title: Expressions, loops and repeated resources
level: intermediate
---

## Types, conversion and null
"The given value is not suitable" is an error that you will meet in your first week. Terraform has a strict system of types that converts some values silently and refuses others. This lesson makes it predictable.

### The types

| Kind | Types | Example |
|---|---|---|
| Simple | `string`, `number`, `bool` | `"web"`, `3`, `true` |
| Collection, all items of one type | `list(T)`, `set(T)`, `map(T)` | `["a", "b"]` |
| Structure, each part with its own type | `object({...})`, `tuple([...])` | `{ name = "web", port = 80 }` |
| Special | `any`, `null` | `null` |

When you write `["a", 1]`, you get a **tuple**, since the items differ. `{ name = "web", port = 80 }` is an **object**. Most of the time you do not notice, because Terraform converts tuples to lists and objects to maps where these are needed. If a list needs one type, `1` becomes `"1"`.

### List, set and map

- A **list** has an order and can contain duplicates. You read with a number: `var.zones[0]`.
- A **set** has no order and no duplicates. You cannot read by a number.
- A **map** has keys of text. You read with `var.sizes["live"]` or `var.sizes.live`.

```hcl
locals {
  names  = ["web", "api", "web"]
  unique = toset(local.names)
  ports  = { web = 80, api = 8080 }
}

output "unique" {
  value = local.unique
}

output "api_port" {
  value = local.ports["api"]
}

output "worker_port" {
  value = lookup(local.ports, "worker", 9000)
}

output "sorted" {
  value = sort(tolist(local.unique))
}
```

`terraform output` shows:

```text
api_port = 8080
sorted = tolist([
  "api",
  "web",
])
unique = toset([
  "api",
  "web",
])
worker_port = 9000
```

The prefix `toset(` or `tolist(` tells you the exact type. `lookup` returns the third argument if the key is missing. `local.ports["worker"]` would stop with "Invalid index".

### Conversion

These conversions happen by themselves: `5` to `"5"`, `"5"` to `5`, `true` to `"true"`, `"true"` to `true`. `"yes"` does not become a bool.

The functions `tostring`, `tonumber`, `tobool`, `tolist`, `toset`, `tomap` convert on purpose. `for_each` needs a set or a map, so `toset(["a", "b"])` is very common.

A map cannot mix types. If the values of a map are objects with different fields, Terraform must find one common type. This leads to the error "all map elements must have the same type". The two sides of a conditional have the same problem: in `var.x ? { a = 1 } : {}` the types differ, and `merge` or `null` helps.

### null

`null` means "nothing given". For an argument of a resource, it is as if you had not written the line, so the default of the provider counts.

```hcl
resource "aws_db_instance" "main" {
  identifier          = "orders"
  engine              = "postgres"
  instance_class      = var.instance_class
  allocated_storage   = 50
  snapshot_identifier = var.restore_from
  kms_key_id          = var.kms_key_arn

  manage_master_user_password = true
  username                    = "orders"
}

variable "restore_from" {
  type        = string
  default     = null
  description = "Snapshot to start from. Empty database if null."
}
```

With `restore_from = null`, there is no snapshot. An empty text `""` is a value and would be sent to the platform, which often refuses it. So use `null` and not `""` for "not set".

### Missing values

```hcl
locals {
  settings = { size = "small", copies = null }

  copies = coalesce(local.settings.copies, 2)
  region = try(local.settings.region, "eu-west-1")
  valid  = can(regex("^(small|large)$", local.settings.size))
}

output "result" {
  value = "${local.copies} ${local.region} ${local.valid}"
}
```

```text
result = "2 eu-west-1 true"
```

- `coalesce` returns the first argument that is neither null nor an empty text.
- `try` returns the first expression that works without an error. The object has no field `region`, so the default is used.
- `can` turns "works" into true and "error" into false. It is made for validations.

Use `try` only for data whose form you do not control, such as a decoded YAML file. Around your own code it hides typing mistakes.

### any

`type = any` accepts everything. Terraform then finds a type by itself. The checks and the help for the caller are lost, so use it only if a module really passes on foreign data.

### Exercise

What do these expressions give? First think, then check in `terraform console`.

1. `toset(["b", "a", "b"])`
2. `["b", "a"][1]`
3. `"5" + 1`
4. `coalesce("", null, "x")`
5. `length({ a = 1, b = 2 })`

### Solution

1. `toset(["a", "b"])`. Duplicates disappear, and a set of texts is shown in alphabetical order.
2. `"a"`. Counting begins at 0.
3. `6`. The text is converted, because `+` only works with numbers.
4. `"x"`. An empty text and null are both skipped.
5. `2`. For a map, `length` counts the keys.

### Key points

- Lists have an order, sets do not, and maps have text keys.
- Items of a collection share one type, and objects and tuples can mix.
- null means that an argument is not set, and "" is a real value.
- try and lookup give defaults for missing parts.

### Questions

Question: What is the difference between a list and a set in Terraform?
Answer: A list keeps its order, can hold duplicates and is read by index. A set has no order, no duplicates and no index. for_each accepts a set of strings but not a list, because each copy needs a unique, stable key.

Question: What is the difference between null and an empty string for a resource argument?
Answer: null means that the argument is omitted, so the provider uses its default. An empty string is a value that is sent to the platform, which may reject it or interpret it. For optional values, default to null.

Question: When do you use try, and what is its danger?
Answer: For reading data whose structure may vary, such as optional keys in a decoded file, with a default as the last argument. Its danger is that it also hides real mistakes like a misspelled attribute, because any error leads to the default.

## Operators, conditionals, strings and functions
Terraform has no `if` statement and no functions of your own. You compute values with expressions. About forty of the built-in functions cover daily work.

### Operators

| Group | Operators |
|---|---|
| Arithmetic | `+ - * / %` |
| Comparison | `== != < <= > >=` |
| Logic | `&& \|\| !` |

`==` needs equal types: `"5" == 5` is false. `!` binds strongest, then arithmetic, comparison, `&&` and `||`. Since version 1.12, `&&` and `||` can skip the right side if the left side decides the result. If your code must run on older versions, do not rely on it: `var.x != null && var.x.size > 1` fails there when `x` is null. Use a conditional or `try`.

### The conditional

```hcl
locals {
  live     = true
  copies   = local.live ? 3 : 1
  size     = local.live ? "large" : "small"
  password = local.live ? null : "only-for-tests"
}
```

`condition ? a : b`. Both sides must have a common type. Avoid one inside another. A map is easier to read:

```hcl
locals {
  stage = "live"
  plans = {
    test    = { copies = 1, size = "small" }
    staging = { copies = 2, size = "small" }
    live    = { copies = 3, size = "large" }
  }
  plan = local.plans[local.stage]
}

output "plan" {
  value = "${local.plan.copies} x ${local.plan.size}"
}
```

```text
plan = "3 x large"
```

An unknown stage gives a clear error, and a chain of conditionals would silently take the last branch.

### Functions by topic

| Topic | Functions |
|---|---|
| Text | `format`, `join`, `split`, `replace`, `lower`, `trimspace`, `substr`, `startswith` |
| Lists | `length`, `concat`, `flatten`, `distinct`, `slice`, `contains`, `sort`, `one` |
| Maps | `keys`, `values`, `merge`, `lookup`, `zipmap` |
| Tests | `alltrue`, `anytrue`, `can`, `try`, `coalesce` |
| Files | `file`, `templatefile`, `fileset`, `filebase64sha256` |
| Formats | `jsonencode`, `yamldecode`, `csvdecode`, `base64encode` |
| Network | `cidrsubnet`, `cidrsubnets`, `cidrhost` |
| Time | `timestamp`, `plantimestamp`, `timeadd` |

A few that need an example, as `terraform console` shows them:

```text
> join("-", ["shop", "live", "db"])
"shop-live-db"
> split(",", "a,b")
tolist([
  "a",
  "b",
])
> replace("orders api", " ", "-")
"orders-api"
> cidrhost("10.0.3.0/24", 10)
"10.0.3.10"
> one([])
null
> one(["x"])
"x"
```

`cidrsubnet(range, more_bits, number)` cuts a range. `cidrsubnet("10.0.0.0/16", 8, 3)` adds 8 bits to 16, so it makes `/24` networks, and takes number 3: `10.0.3.0/24`.

`one` turns a list with zero or one item into null or the item. It is made for resources with `count`.

### JSON and YAML

Write JSON never by hand. `jsonencode` produces correct JSON from HCL values:

```hcl
resource "aws_iam_policy" "read" {
  name_prefix = "read-reports-"
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["s3:GetObject"]
      Resource = "${aws_s3_bucket.reports.arn}/*"
    }]
  })
}
```

In the other direction, `yamldecode(file("${path.module}/teams.yaml"))` reads settings that people who do not know Terraform can edit.

### Templates

For longer texts, keep a file and fill it:

```text
#!/bin/bash
export STAGE=${stage}
%{ for name in packages ~}
dnf install -y ${name}
%{ endfor ~}
```

```hcl
locals {
  script = templatefile("${path.module}/start.sh.tftpl", {
    stage    = "live"
    packages = ["nginx", "jq"]
  })
}
```

The result is:

```text
#!/bin/bash
export STAGE=live
dnf install -y nginx
dnf install -y jq
```

`%{ for }` and `%{ if }` are the control parts of templates. The `~` removes the line break next to it. A shell variable `${HOME}` in this file must be written as `$${HOME}`.

### Functions that change in every run

`timestamp()` gives another value in each run. If you use it in a tag, every plan shows a change. `uuid()` is the same. For something that is random once and then stays, use the resources of the `random` provider. For a time that stays, use `time_static` of the `time` provider.

A function must not change anything. `file` reads during the plan, so the file must exist before the run. A file that another resource creates cannot be read with it.

### Provider functions

Since version 1.8, providers can bring functions of their own. They are called like `provider::aws::arn_parse(value)`.

### Exercise

You get `domains = "shop.example.com, api.example.com ,shop.example.com"`. Write an expression that returns a sorted list without spaces and duplicates.

### Solution

```hcl
locals {
  domains = "shop.example.com, api.example.com ,shop.example.com"
  clean   = sort(distinct([for d in split(",", local.domains) : trimspace(d)]))
}

output "clean" {
  value = local.clean
}
```

```text
clean = tolist([
  "api.example.com",
  "shop.example.com",
])
```

`split` cuts the text, the `for` expression removes the spaces of each part, `distinct` removes equal ones, and `sort` puts them in order. The next lesson explains `for` in detail.

### Key points

- There is no if statement, only the conditional expression with two sides of one type.
- A map of settings is clearer than nested conditionals.
- Use jsonencode for JSON and templatefile for longer texts.
- timestamp and uuid change in each run and cause endless changes.

### Questions

Question: How do you write an if in Terraform?
Answer: With the conditional expression condition ? a : b for values. For creating a resource or not, set count to condition ? 1 : 0. For several cases, a map from the case to its settings is easier to read than nested conditionals.

Question: Why should you use jsonencode and not a heredoc for policies?
Answer: It always creates valid JSON, takes care of quotes and special characters, and lets you use lists and references directly. A heredoc breaks through a missing comma, and small changes of spaces can show up as differences in the plan.

Question: Every plan shows a change in a tag, though nobody changed anything. The tag uses timestamp(). Why?
Answer: timestamp returns the present time at each run, so the value is always different. Remove the tag, use a resource such as time_static that keeps its value in the state, or ignore changes of this tag.

## for expressions, splats and dynamic blocks
You have a map of ten services and need a list of their names, a map of their ports, and one firewall rule for each. Terraform has a `for` that builds values and a `dynamic` block that builds blocks.

### for expressions

A `for` in square brackets makes a list (exactly: a tuple). In braces it makes an object with keys and values.

```hcl
locals {
  services = {
    web    = { port = 80, public = true }
    api    = { port = 8080, public = true }
    worker = { port = 9000, public = false }
  }
}

output "names" {
  value = [for name, s in local.services : upper(name) if s.public]
}

output "ports" {
  value = { for name, s in local.services : name => s.port }
}

output "by_access" {
  value = {
    for name, s in local.services : (s.public ? "public" : "private") => name...
  }
}
```

`terraform output` shows:

```text
by_access = {
  "private" = [
    "worker",
  ]
  "public" = [
    "api",
    "web",
  ]
}
names = [
  "API",
  "WEB",
]
ports = {
  "api" = 8080
  "web" = 80
  "worker" = 9000
}
```

- `for name, s in map` gives the key and the value. For a list, the two names are the index and the item. With one name, you get only the value.
- `if` at the end keeps only some items.
- `=>` separates key and value.
- `...` after the value groups all values with the same key. Without it, two equal keys are an error.
- Maps are always walked in alphabetical order of their keys. This is why `API` comes first.

### From a nested structure to a flat one

Resources need a flat map. Often your data is nested: teams with several buckets each. First build a list of lists, then use `flatten`:

```hcl
locals {
  teams = {
    pay  = { buckets = ["invoices", "exports"] }
    shop = { buckets = ["images"] }
  }

  buckets = flatten([
    for team, t in local.teams : [
      for name in t.buckets : { team = team, name = name }
    ]
  ])

  bucket_map = { for b in local.buckets : "${b.team}-${b.name}" => b.team }
}

output "bucket_map" {
  value = local.bucket_map
}
```

```text
bucket_map = {
  "pay-exports" = "pay"
  "pay-invoices" = "pay"
  "shop-images" = "shop"
}
```

This pattern, two nested `for`, `flatten`, then a map with a joined key, is worth learning by heart. It appears in almost every larger project and in many interviews.

### Splat

`aws_instance.web[*].id` is a short form for `[for i in aws_instance.web : i.id]`. It works for lists, so for resources with `count`. For resources with `for_each`, which are maps, use `values(aws_instance.web)[*].id` or a `for`.

On a single value, `[*]` makes a list: null becomes an empty list, and anything else becomes a list with one item. This is handy together with `dynamic`.

### Dynamic blocks

Some resources contain repeated nested blocks, such as rules. A `for` expression cannot produce blocks. For this there is `dynamic`:

```hcl
variable "cors_rules" {
  type = list(object({
    origins = list(string)
    methods = optional(list(string), ["GET"])
  }))
  default = []
}

resource "aws_s3_bucket_cors_configuration" "media" {
  bucket = aws_s3_bucket.media.id

  dynamic "cors_rule" {
    for_each = var.cors_rules
    content {
      allowed_origins = cors_rule.value.origins
      allowed_methods = cors_rule.value.methods
    }
  }
}
```

- The label is the name of the block that is produced.
- `for_each` takes a list, a set or a map.
- `content` is the body of each block.
- Inside, the name of the block gives you `cors_rule.value` and `cors_rule.key`. With `iterator = rule`, you can call it `rule.value`.

An **optional block** is made with a list of zero or one item:

```hcl
  dynamic "logging_config" {
    for_each = var.log_bucket[*]
    content {
      bucket = logging_config.value
    }
  }
```

If `log_bucket` is null, no block appears.

Do not hide a whole resource behind dynamic blocks. Three written rules are easier to read than one loop with a map somewhere else. Dynamic blocks cannot create `lifecycle` or `provisioner` blocks, since Terraform needs these early.

### Exercise

Given the map below, build a map with one entry per combination of service and zone, with the key `web-a` and so on, and the value `{ service, zone, port }`.

```hcl
locals {
  zones    = ["a", "b"]
  services = { web = 80, api = 8080 }
}
```

### Solution

```hcl
locals {
  zones    = ["a", "b"]
  services = { web = 80, api = 8080 }

  pairs = flatten([
    for service, port in local.services : [
      for zone in local.zones : { service = service, zone = zone, port = port }
    ]
  ])
  by_key = { for p in local.pairs : "${p.service}-${p.zone}" => p }
}

output "keys" {
  value = keys(local.by_key)
}
```

```text
keys = [
  "api-a",
  "api-b",
  "web-a",
  "web-b",
]
```

The function `setproduct` builds combinations too, but the nested `for` keeps the names of the parts, so the result is easier to read.

### Key points

- Square brackets make a list, and braces with => make a map.
- Nested data becomes a map for for_each with two loops, flatten and a joined key.
- The splat works on lists, and for_each resources need values() first.
- dynamic creates nested blocks. Use it only where the number really varies.

### Questions

Question: How do you turn a map of teams, each with a list of buckets, into something that for_each accepts?
Answer: Use two nested for expressions to make a list of lists of objects with team and bucket, flatten it, and build a map from it whose key joins team and bucket. The keys are unique and stable, so adding a bucket affects nothing else.

Question: What does the ... after a value in a for expression do?
Answer: It groups values with the same key into a list. Without it, two items that produce the same key cause an error. It is useful to turn around a map, for example from service to zone into zone to list of services.

Question: When do you need a dynamic block, and what is its disadvantage?
Answer: When the number of nested blocks inside a resource depends on input, such as a list of rules. The disadvantage is code that is harder to read and to search. If the resource type offers separate resources for the rules, for_each on those is often clearer.

## Several copies with count and for_each
You need four queues that differ only in the name. Terraform has two ways to make copies, and choosing the wrong one can delete a database. This is probably the most frequent Terraform question in interviews.

### count

```hcl
variable "names" {
  type    = list(string)
  default = ["emails", "invoices", "reports"]
}

resource "aws_sqs_queue" "jobs" {
  count = length(var.names)
  name  = var.names[count.index]
}
```

This creates `aws_sqs_queue.jobs[0]`, `[1]` and `[2]`. `count.index` is the number of the copy.

### The problem of the moving index

Now somebody removes `"emails"` from the list. This program shows what Terraform compares:

```python
def changes(old, new):
    result = []
    for key in sorted(old.keys() | new.keys(), key=str):
        before, after = old.get(key), new.get(key)
        if before != after:
            result.append(f"[{key!r}] {before} -> {after}")
    return result


old, new = ["emails", "invoices", "reports"], ["invoices", "reports"]

print("count:")
print(*changes(dict(enumerate(old)), dict(enumerate(new))), sep="\n")
print("for_each:")
print(*changes({n: n for n in old}, {n: n for n in new}), sep="\n")
```

Output:
```text
count:
[0] emails -> invoices
[1] invoices -> reports
[2] reports -> None
for_each:
['emails'] emails -> None
```

With `count`, copy 0 must now have the name of copy 1, and so on. The name of a queue cannot be changed in place, so Terraform replaces the first two and destroys the third. **All** messages are lost, though you wanted to remove one queue. With `for_each`, only one entry disappears.

### for_each

```hcl
variable "queues" {
  type = map(object({
    delay_seconds = optional(number, 0)
  }))
  default = {
    emails   = {}
    invoices = { delay_seconds = 60 }
  }
}

resource "aws_sqs_queue" "this" {
  for_each      = var.queues
  name          = each.key
  delay_seconds = each.value.delay_seconds
}

output "queue_urls" {
  value = { for name, q in aws_sqs_queue.this : name => q.url }
}
```

The copies are `aws_sqs_queue.this["emails"]` and `aws_sqs_queue.this["invoices"]`. `each.key` and `each.value` are the parts of the map. For a plain list of names, write `for_each = toset(var.names)`. Then key and value are equal.

### When to use what

| Case | Use |
|---|---|
| Copies with names or settings of their own | `for_each` |
| Exactly equal copies, where only the number matters | `count` |
| Create something or not | `count = var.enabled ? 1 : 0` |

For the last case, the address becomes `aws_x.name[0]`. In other places use `one(aws_x.name[*].id)`, which gives null if the resource does not exist.

### Keys must be known in the plan

```text
Error: Invalid for_each argument

The "for_each" map includes keys derived from resource attributes
that cannot be determined until apply ...
```

Terraform must know at plan time **how many** copies there are and what they are called. A key that comes from the ID of a resource that does not exist yet is impossible. Use a name that you wrote yourself as the key, and the ID as a **value**, which may be unknown:

```hcl
locals {
  subnets = {
    app  = aws_subnet.app.id
    data = aws_subnet.data.id
  }
}

resource "aws_route_table_association" "private" {
  for_each       = local.subnets
  subnet_id      = each.value
  route_table_id = aws_route_table.private.id
}
```

Keys also must not be sensitive, because they appear in the plan.

### Choosing good keys

The key is the identity. If it changes, the copy is destroyed and created again. So choose something that never changes: `"invoices"`, and not `"invoices-60s"`. Do not put a value in it that might be edited some day.

### Moving from count to for_each

An existing resource with `count` can be changed without destroying anything. Each `moved` block tells Terraform that two addresses mean the same object:

```hcl
moved {
  from = aws_sqs_queue.jobs[0]
  to   = aws_sqs_queue.this["emails"]
}

moved {
  from = aws_sqs_queue.jobs[1]
  to   = aws_sqs_queue.this["invoices"]
}
```

The plan must then say "has moved to" and "0 to destroy".

Both arguments work on modules too: `module "service" { for_each = var.services ... }` creates a whole set of resources for each service.

### Exercise

Three subnets were created with `count = 3` and `cidrsubnet(var.range, 8, count.index)`, with the zone from `var.zones[count.index]`. Now zone "b", the second one, must be removed. What does the plan do, and how would you write it with `for_each`?

### Solution

The third subnet moves from index 2 to index 1, so it gets another range and zone and is replaced. All servers in it are affected, though its zone was not touched. The old index 2 is destroyed.

```hcl
variable "subnets" {
  type    = map(number)
  default = { a = 0, b = 1, c = 2 }
}

resource "aws_subnet" "app" {
  for_each          = var.subnets
  vpc_id            = aws_vpc.main.id
  availability_zone = "${var.region}${each.key}"
  cidr_block        = cidrsubnet(var.range, 8, each.value)
}
```

The number of the range is written into the map, so it does not depend on the position. If you delete `b = 1`, zone c keeps number 2 and nothing else changes.

### Key points

- count identifies copies by position, and for_each by key.
- Removing an item from the middle of a count list touches all later copies.
- for_each keys must be known at plan time and should never change.
- count = condition ? 1 : 0 is the usual switch.
- moved blocks change count to for_each without destroying.

### Questions

Question: What is the difference between count and for_each, and which one do you prefer?
Answer: count creates numbered copies, so removing an item in the middle shifts the numbers and may replace later copies. for_each uses keys from a map or set, so each copy has a stable identity. I use for_each for things with a name, and count for on and off or truly equal copies.

Question: Why does Terraform complain that for_each depends on values that are not known until apply?
Answer: It must know the addresses of all copies during the plan. If the keys come from attributes such as an ID that is created later, this is impossible. Use static names as keys and put the unknown IDs into the values.

Question: How do you create a resource only in production?
Answer: Set count = var.environment == "live" ? 1 : 0. References then need the index, for example one(aws_x.name[*].id), which returns null when the resource is not created. Do not spread such switches everywhere, since test and production should stay alike.
