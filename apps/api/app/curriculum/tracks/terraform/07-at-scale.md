---
title: Drift, structure, debugging and how providers work
level: advanced
---

## Finding and handling drift
At night a service was overloaded, and somebody raised a limit in the console. It helped. Two weeks later a colleague changes a tag with Terraform, and the plan also sets the limit back. Nobody notices the extra line. The service falls over again. The difference between code and reality is called **drift**.

### Where it comes from

- Changes by hand in an emergency.
- Other tools that manage the same object, such as auto scaling or a deployment tool.
- The platform itself: new defaults, automatic updates of a database version.
- An apply that failed halfway, or a merge without an apply.
- An upgrade of a provider that reads new attributes.

### What Terraform sees and what not

A plan compares every object **in the state** with the platform. So it notices changes of attributes that the provider reads. It does not notice **new** objects that somebody made by hand, because they are not in the state. To find those, you need the inventory of the cloud, for example AWS Config, and a tag such as `managed_by = terraform` on all that is yours.

A third gap: attributes that you do not set. If an argument is optional and the provider also fills it from the platform, a change by hand may appear in the state without any difference in the plan. So write down the values that matter, even if they equal the default.

### Looking for it regularly

```bash
terraform plan -refresh-only
terraform plan -detailed-exitcode -lock=false > /dev/null
echo $?
```

`-refresh-only` shows only what changed outside, without mixing it with your code. The second form suits a job that runs every morning for all states. Exit code 0 means no difference, 2 means a difference, and 1 an error. A job without changes does not need the lock.

The job should send its result to the team that owns the state, with the plan. If nobody reads it, stop the job. A report that everybody ignores is worse than none.

### Deciding

For each difference there are four answers.

| Situation | Action |
|---|---|
| The change by hand was wrong | `apply`, which puts back the code |
| The change was right | write it into the code, then the plan is empty |
| Another system owns this attribute | `ignore_changes` with a comment |
| The object should not be managed here | `removed` block, or import elsewhere |

`terraform apply -refresh-only` is often misunderstood. It writes the present reality into the state. It does **not** change your code. If the code still says something else, the next plan shows the difference again.

### An example

The code says `max_size = 6`. Somebody set it to 12. The plan shows:

```text
Note: Objects have changed outside of Terraform

  ~ resource "aws_autoscaling_group" "web" {
      ~ max_size = 6 -> 12
    }

  # aws_autoscaling_group.web will be updated in-place
  ~ resource "aws_autoscaling_group" "web" {
      ~ max_size = 12 -> 6
    }

Plan: 0 to add, 1 to change, 0 to destroy.
```

The first part tells the history, and the second what an apply would do. Ask who changed it, and why. The record of the cloud (CloudTrail on AWS) has the name and the time. Here the load had grown, so the right repair is to change the **code** to 12.

### Preventing it

1. People have only reading rights in production. For emergencies there is a stronger role that is requested, recorded and ends by itself.
2. The normal way must be fast. If a change through the pipeline takes three hours, people will click.
3. After every emergency, a pull request with the change is part of the cleaning up.
4. Merged means applied. Code that waits for weeks is drift too.
5. One owner per object and per attribute.

### A changed default

You update the provider, and suddenly plans in 30 states show `+ some_new_setting = "enabled"`. Nothing in reality changed, but the provider now knows one more attribute with a default. Read the notes of the release. If the default is harmless, apply it. Otherwise set the value that you want. This is why updates of providers are a task of their own, with plans for all states.

### Exercise

The morning job reports for the state `orders-live`: a security group has an additional rule that allows port 5432 from `198.51.100.7/32`. The record says that a developer added it yesterday at 23:10. What do you do?

### Solution

This rule opens the database to an address on the internet, so handle it as urgent and as a question of security, not only of tidiness.

1. Talk to the developer. Probably it was a repair at night from home. If nobody can explain it, treat it as an attack.
2. Remove the rule with an apply, after a look at the whole plan.
3. Check the connections to the database since 23:10 in the logs.
4. Solve the need behind it: a safe way to the database, such as Session Manager with port forwarding.
5. Take the right to change security groups in production away from people.

Note that Terraform reports such a rule only if the rules are managed so that extra ones count, for example with inline rules. With separate rule resources, an additional rule by hand is a new object and stays invisible. For this you need a check of the platform.

### Key points

- Drift is any difference between code and reality.
- A plan finds changed objects in the state, but not new ones made by hand.
- For each drift decide: undo it, take it into the code, ignore it with a reason, or stop managing it.
- apply -refresh-only changes the state and not the code.
- Take away write access and make the normal way fast.

### Questions

Question: What is drift, and how do you detect it?
Answer: Drift means that real resources differ from the code, mostly through manual changes or other tools. A scheduled plan with -detailed-exitcode, or -refresh-only, reports it for managed objects. Objects that were created by hand are not in the state, so they need an inventory of the platform.

Question: Somebody fixed an incident by changing a setting in the console. What should happen next?
Answer: The change goes into the code by a pull request as soon as possible, until the plan is empty. Otherwise the next apply undoes the fix. It is also a reason to ask why the normal way was too slow and whether people should have that right.

Question: What does terraform apply -refresh-only do?
Answer: It updates the state and the outputs to what exists in reality, without changing any object. The code is not touched. If the code differs from the new state, a normal plan will still want to change the object back.

## Structure for large teams and many states
One state for the whole company works for the first months. Then a plan takes 15 minutes, every team waits for the same lock, and a mistake in a DNS record can hit the database. You have to divide.

### The size of the damage

Ask of each state: **what is the worst that one wrong apply can do?** This is the most useful question about structure. A state should have only things that belong together, that change about equally often, and that one team owns.

```text
organization   accounts, sign-in            changes monthly, 2 people
network        VPCs, connections, DNS zones changes monthly, platform team
data           databases, buckets           changes weekly, with care
app-orders     services, queues, alarms     changes daily, team orders
app-search     services, index              changes daily, team search
```

Each of these exists once per environment. So five layers with three environments are 15 states. That is normal. A state of 50 to 200 resources is comfortable. With thousands it becomes slow.

Do not divide too far. If a normal change needs applies in four states in the right order, the cut is in the wrong place.

### Passing values between states

| Way | Advantage | Disadvantage |
|---|---|---|
| Parameter store: one writes, others read | clear contract, no access to the state | one more resource |
| Data source that searches by tag or name | no agreement needed | breaks when a tag changes |
| `terraform_remote_state` | simple | reading rights on the whole state |
| Fixed values in variable files | visible | must be kept current by hand |

```hcl
resource "aws_ssm_parameter" "subnets" {
  name  = "/network/live/app-subnet-ids"
  type  = "StringList"
  value = join(",", [for s in aws_subnet.app : s.id])
}
```

```hcl
data "aws_ssm_parameter" "subnets" {
  name = "/network/live/app-subnet-ids"
}

locals {
  subnet_ids = split(",", data.aws_ssm_parameter.subnets.insecure_value)
}
```

`insecure_value` is the same as `value` for parameters that are no secrets, and it is not marked as sensitive. Dependencies go in **one** direction: apps read from the network, and the network never reads from apps. With circles, nobody could build the system again from nothing.

### Repositories

- **One repository for all** (monorepo): one search, one change across several layers, modules by a local path. It needs a pipeline that knows which folders changed, and rules about who may approve which folder.
- **One per team or layer**: clear rights and independent speed. Shared modules need versions, and a change across layers needs several pull requests.

Both work. Do not use a new repository for each module on the first day. This makes much work with little benefit.

### Who owns what

A platform team offers modules, the pipeline, the backend and rules. Product teams own their states and use the modules. The platform team should not have to apply each change of others, or it becomes a queue. The file `CODEOWNERS` says who must approve which folder.

### Less repetition

With 15 or 50 folders, the backend and the provider are repeated in each one. Ways to deal with it:

- Accept it. Ten equal lines per folder do no harm, and everybody can read them.
- Generate them with a small script.
- **Terragrunt**, a tool around Terraform, that keeps backend settings and inputs in one place, knows dependencies between folders, and runs several in order.
- **HCP Terraform** or a similar platform, which stores states, runs plans and holds variables. It also has **Stacks**, which describe several parts and their environments together.

Each tool on top is one more thing to learn and to update. Take it when the repetition really hurts.

### The order from nothing

Write down in which order the layers are built: account, network, data, apps. Test it once a year, by building a complete environment under another name. Then you find what exists only in the head of somebody, such as a DNS record that was set by hand in 2023.

### Dividing an existing state

You learned the steps in the lesson on refactoring: import in the new state, `removed` in the old one, with no changes in both plans. Begin with the part that causes the most waiting or the most risk. Usually this is the network, or the databases.

### Exercise

A company has one state with 900 resources for production: network, three databases, 14 services of four teams, and DNS. A plan takes 11 minutes. Propose a cut, an order for the work, and one number that shows success.

### Solution

The cut: `network` and `dns` for the platform team, `data` for the three databases with stricter approval, and one state per team for its services, so four more. Seven states in place of one. If two databases are used by a single team only, they could go to a state of this team, but not to the one with its daily deployments.

The order: first the network, since it changes least and all others read from it. It publishes its IDs as parameters. Then the services team by team, beginning with the one that deploys most, because it gains most. The databases move last and with a tested backup, as a mistake would hurt most there. After each step, both plans must be empty.

A number for success: the time from merge to the end of the apply for a normal service change, before and after. It should fall from more than 20 minutes to a few.

### Key points

- Cut states by owner, by rate of change and by the possible damage.
- Values go through a clear contract, in one direction only.
- Platform teams offer modules and pipelines, and product teams own their states.
- Tools such as Terragrunt reduce repetition, and they cost learning and updates.
- Practice building everything from nothing.

### Questions

Question: How do you decide how to split Terraform state?
Answer: By ownership, how often things change, and how much one mistake may destroy. Networks, databases and applications usually get their own states per environment. If a daily change regularly needs several states, the cut is wrong, and if teams wait for each other's lock, the states are too large.

Question: How do teams share values such as subnet IDs between states?
Answer: The owner publishes them, for example in a parameter store, and others read them with a data source. This is a small contract without access to the whole state. Data sources by tag and terraform_remote_state are alternatives with weaker borders.

Question: What is Terragrunt for?
Answer: It wraps Terraform or OpenTofu to reduce repetition across many folders: shared backend settings, common inputs, dependencies between units and running several in order. It helps with dozens of similar folders. For a few folders, plain Terraform with modules is simpler.

## Debugging and performance
Errors of Terraform look long, but they have a fixed form. If you know which part of the system speaks, you find the reason quickly.

### Who is complaining?

| Phase | Typical text | Source |
|---|---|---|
| init | `Failed to query available provider packages` | network, version rules |
| Reading the code | `Unsupported argument`, `Reference to undeclared` | your code |
| Plan | `Invalid for_each argument`, `Cycle` | the logic of your code |
| Plan or apply | `AccessDenied`, `InvalidParameter`, `already exists` | the platform |
| Apply | `Provider produced inconsistent result` | a bug in the provider |

An error names the file, the line and the block. Text such as `operation error EC2: RunInstances, https response error StatusCode: 403` comes from the platform, and searching in your Terraform code does not help. Look up the message for the platform, and check with its own CLI.

### Common errors and their cure

- **`already exists`**: the object is there, but not in the state. Somebody made it by hand, or an earlier run was killed. Import it, or delete it if it is an orphan.
- **`Provider produced inconsistent final plan`**: a value in the plan differs from the one in the apply. It is a bug of the provider, but often a strange value of yours triggers it, such as another order in a list. A second apply mostly works. Update the provider.
- **A difference in each plan that never goes away**: the platform changes your value, for example lower case or another order in JSON. Write it as the platform returns it, use `jsonencode`, or a set in place of a list.
- **`Error: Cycle`**: use `terraform graph` and look for the circle. Often a needless `depends_on` is part of it.
- **`context deadline exceeded`**: something took too long. Look in the platform at what state the object is in. Raise the `timeouts` only if it really needs longer.

### Looking inside

```bash
terraform console
terraform state show aws_lb.web
terraform plan -out=p && terraform show -json p | jq '.resource_changes[].address'
TF_LOG=DEBUG TF_LOG_PATH=./tf.log terraform plan
```

`console` works with the real state. So you can type `aws_lb.web.dns_name` or your `for` expression, and see the result. This is the fastest way to find an error in an expression.

`TF_LOG` has the levels `TRACE`, `DEBUG`, `INFO`, `WARN` and `ERROR`. `TF_LOG_PROVIDER=DEBUG` shows only the provider, with its requests to the platform. Logs can contain secrets, so delete them after use and never put them into a ticket without a look.

### Narrowing down

1. Read the **first** error. Others often follow from it.
2. Does `terraform validate` pass? Then it is not the language.
3. Do you use the right account, folder and workspace?
4. Copy the block into an empty folder with a local state. Does the error stay?
5. Try the last version of the provider that worked. If it works, it is a bug of the new one, and you can look in its list of issues.

### Why is it slow?

For each object in the state, a plan makes at least one request to read it. 2,000 objects are more than 2,000 requests, ten at a time.

```python
def plan_minutes(objects, seconds_each=0.6, parallel=10):
    return round(objects * seconds_each / parallel / 60, 1)


for count in (100, 1_000, 5_000):
    print(count, plan_minutes(count), plan_minutes(count, parallel=30))
```

Output:
```text
100 0.1 0.0
1000 1.0 0.3
5000 5.0 1.7
```

This model is rough. In reality, the platform limits the number of requests, and too many at once make it **slower**, because of the errors and waits.

| Measure | Effect |
|---|---|
| Split the state | the only real cure for large ones |
| `-parallelism=30` | faster, until the platform throttles |
| `-refresh=false` | fast, but blind to drift. Only for work on the code |
| `TF_PLUGIN_CACHE_DIR` | faster init |
| Fewer data sources | each is a request in each plan |
| Avoid `depends_on` on modules | fewer values that are known only later |

If the platform answers with `Rate exceeded`, **reduce** the parallelism, for example to 5.

### When the apply hangs

A deletion that takes 20 minutes often waits for something else: a security group that is still used by a network card, a bucket that is not empty, a network with a load balancer in it. Look in the console of the platform at what is still connected. Things that were made outside of Terraform, for example a load balancer made by Kubernetes, block the deletion of the network without being in your state.

### Exercise

Each plan shows this difference, even right after an apply. Why, and what are two ways to solve it?

```text
~ policy = jsonencode(
    ~ {
        ~ Statement = [
            ~ {
                ~ Action = [
                    - "s3:GetObject",
                    - "s3:ListBucket",
                  ] -> "s3:Get*"
```

### Solution

The code says `s3:Get*`, and in reality there are two single actions. As the difference comes back after each apply, somebody else writes this policy too: another configuration, a script or a security tool. The two undo each other's work.

Find the other writer in the record of the platform, by the call that changes the policy. Then decide who owns it. Either this configuration keeps it and the other stops, or you remove the resource here and read it with a data source. `ignore_changes` would hide the conflict and not solve it.

If instead only the **order** or the form of the JSON differed, the reason would be the platform's own way of writing, and the cure would be to write it in the same form.

### Key points

- Find out whether the language, the plan logic, the provider or the platform reports the error.
- terraform console tests expressions with the real state.
- TF_LOG shows requests and may contain secrets.
- A plan reads each object, so large states are slow. Split them.
- A difference that comes back after each apply has a second writer or a different form.

### Questions

Question: How do you debug a Terraform error that you do not understand?
Answer: I read the first error and decide which part speaks: syntax, plan logic, provider or platform. For platform errors I check with its own CLI and rights. I test expressions in the console, turn on TF_LOG if needed, reduce the problem to a small example, and look for known issues of the provider version.

Question: A plan for a state with 4,000 resources takes far too long. What helps?
Answer: Splitting the state is the lasting solution, since each object is read in every plan. In the short term, change the parallelism with regard to the rate limits of the platform, and reduce data sources. Refresh=false speeds up local work, but should not be used for real applies.

Question: The apply says that a resource already exists. What happened?
Answer: The object exists in the platform but not in this state, for example because it was made by hand, belongs to another state, or a run was interrupted before saving. Check to whom it belongs, and then import it, remove the duplicate from the code, or delete an orphan.

## How providers work inside
Most days a provider is a black box. When a plan looks strange, it helps to know what goes on inside. Interviews for senior roles ask about it as well, and sometimes you need a small provider for a system of your own company.

### Two programs that talk

Terraform Core and a provider are **separate processes**. Core starts the provider program and talks to it on your own machine with gRPC, a protocol for calls between programs. The parts have clear tasks.

| Core | Provider |
|---|---|
| reads HCL, evaluates expressions | defines types and arguments (the **schema**) |
| builds the graph, decides the order | knows the API of the platform |
| stores the state | signs in |
| compares and shows the plan | creates, reads, updates and deletes one object |

Core does not know what a server is. The provider does not know about other resources or modules.

### What happens to one resource

1. **GetProviderSchema**: Core asks which types and arguments exist. This is why `validate` needs `init`.
2. **ValidateResourceConfig**: the provider checks the arguments.
3. **ConfigureProvider**: it receives region and credentials.
4. **ReadResource**: it reads the real object. This is the refresh. If the object is gone, the provider says so, and Core drops it from the state.
5. **PlanResourceChange**: Core sends the old state and the wanted values. The provider answers with the planned values, marks unknown ones, and names attributes that need a **replacement**.
6. **ApplyResourceChange**: it calls the API and returns the new state.

The words `# forces replacement` come from step 5. The author of the provider has written for each argument whether the API can change it on a living object.

### Kinds of arguments

| In the schema | Meaning | Example |
|---|---|---|
| Required | you must give it | `engine` |
| Optional | you may give it | `tags` |
| Computed | the platform sets it | `arn` |
| Optional and computed | you may give it, otherwise the platform does | `availability_zone` |

The last kind explains many riddles. If you remove such an argument from the code, the plan shows **no** change. The provider then takes the present value as the one that the platform chose. The setting does not go back to a default.

### Writing a small one

Providers are written in Go, with the **plugin framework**. This part shows how a resource reads its object:

```go
func (r *teamResource) Schema(
	_ context.Context, _ resource.SchemaRequest, resp *resource.SchemaResponse,
) {
	resp.Schema = schema.Schema{
		Attributes: map[string]schema.Attribute{
			"id":   schema.StringAttribute{Computed: true},
			"name": schema.StringAttribute{Required: true},
			"region": schema.StringAttribute{
				Required: true,
				PlanModifiers: []planmodifier.String{
					stringplanmodifier.RequiresReplace(),
				},
			},
		},
	}
}

func (r *teamResource) Read(
	ctx context.Context, req resource.ReadRequest, resp *resource.ReadResponse,
) {
	var state teamModel
	resp.Diagnostics.Append(req.State.Get(ctx, &state)...)
	if resp.Diagnostics.HasError() {
		return
	}
	team, err := r.client.GetTeam(ctx, state.ID.ValueString())
	if errors.Is(err, errNotFound) {
		resp.State.RemoveResource(ctx)
		return
	}
	if err != nil {
		resp.Diagnostics.AddError("Cannot read team", err.Error())
		return
	}
	state.Name = types.StringValue(team.Name)
	resp.Diagnostics.Append(resp.State.Set(ctx, &state)...)
}
```

- `Schema` declares the arguments. `RequiresReplace` marks the region as unchangeable.
- `Read` loads the object with the stored ID. If it does not exist any more, `RemoveResource` takes it out of the state, and the next plan creates it.
- `Create`, `Update`, `Delete` and `ImportState` follow the same pattern.

You may meet an older library, **SDKv2**, in many existing providers. New ones use the framework.

To try your provider without a registry, set `dev_overrides` in the file `~/.terraformrc`, which points to the folder with your program. Acceptance tests create real objects and run only if the variable `TF_ACC` is set.

### Mistakes that authors make

They explain errors that you see as a user.

- `Read` returns another form of a value than the user wrote, such as another order. Result: a difference in each plan.
- `Create` makes the object, then fails at a second step without saving the ID. Result: an orphan, and "already exists" at the next run.
- A default of the API is not declared as computed. Result: "inconsistent result after apply".
- The API is only **eventually consistent**: right after creating, a read says "not found". A good provider waits and tries again.

### Before you write one

First look for a provider that exists. If you only have to send a few calls to an HTTP API, a generic provider for REST may be enough. There are also tools that generate a provider from an OpenAPI description. Your own provider is worth it if many teams manage objects of an internal system, since then they get plans, imports and drift detection for it.

### Exercise

A user removes the line `instance_type = "m7g.large"` from a resource in which this argument is optional and computed. He expects that the server gets the default size. The plan says "No changes". Explain, and say how he gets the smaller size.

### Solution

For an argument that is optional and computed, "not given" means "I have no wish, the platform decides". The state has `m7g.large` as the present value, and no wish contradicts it, so there is nothing to change. Terraform never knew a default size.

He must write the wanted value, `instance_type = "t4g.small"`. As a rule for code: write down settings that matter to you. A missing line is not the same as a default.

### Key points

- Core plans and stores, and providers define schemas and call APIs, as separate processes.
- The provider decides whether a change is an update or a replacement.
- Removing an argument that is optional and computed changes nothing.
- If the object is gone, Read removes it from the state, and the plan creates it again.

### Questions

Question: How do Terraform Core and a provider work together?
Answer: Core starts the provider as its own process and calls it over gRPC. It asks for the schema, lets it validate, read, plan and apply single resources, and stores the returned state. Core handles expressions, the graph and ordering, while the provider translates into calls of the platform's API.

Question: Who decides that a change forces a replacement?
Answer: The provider. In its schema or plan logic, each attribute that the API cannot change on an existing object is marked. During the plan, the provider reports it, and Core shows a destroy and a create.

Question: Why does a plan sometimes show no change after you delete an argument from the code?
Answer: The argument is optional and computed, so a missing value means that the platform decides, and the present value is accepted. To change the setting, you must write the new value. Other arguments that are only optional do go back to null or the default of the provider.

Question: When would you write your own provider?
Answer: When many people manage objects of a system that has an API but no provider, and they would profit from plans, state, import and drift detection. For a single call, a generic HTTP provider or a pipeline step is enough, because a provider needs tests, releases and maintenance.
