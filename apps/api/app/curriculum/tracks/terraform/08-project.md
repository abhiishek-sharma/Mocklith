---
title: Project, a load balanced site on your own machine
level: advanced
---

## Project part 1: a module with web servers and a proxy
You now build something complete: a small site with several web servers behind a proxy. It runs in Docker on your own machine, so you need no cloud account and it costs nothing. The methods are the same as in a data center: a module, environments, tests, updates without a gap.

### The goal

```text
browser --> proxy (port 8081) --+--> site-web-1
                                +--> site-web-2
                                `--> site-web-3
```

All containers are in one Docker network. Only the proxy has a port to the outside.

```text
site-project
|-- modules
|   `-- site
|       |-- main.tf
|       |-- outputs.tf
|       |-- proxy.conf.tftpl
|       |-- variables.tf
|       |-- versions.tf
|       `-- tests
|           `-- site.tftest.hcl
`-- environments
    |-- test
    |   `-- main.tf
    `-- live
        `-- main.tf
```

### Step 1: what the module needs

`versions.tf`:

```hcl
terraform {
  required_version = ">= 1.9"
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = ">= 3.0"
    }
  }
}
```

The module only says that it needs the provider. The configuration of the provider comes later, in the environments.

`variables.tf`:

```hcl
variable "name" {
  type        = string
  description = "Prefix for all objects, unique on this machine."

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,20}$", var.name))
    error_message = "Use 2 to 21 lower case letters, digits and hyphens."
  }
}

variable "copies" {
  type        = number
  default     = 2
  description = "Number of web servers."

  validation {
    condition     = contains(range(1, 10), var.copies)
    error_message = "copies must be a whole number from 1 to 9."
  }
}

variable "port" {
  type        = number
  description = "Port on this machine for the proxy."
}

variable "message" {
  type        = string
  default     = "Hello"
  description = "Text on the page."
}

variable "image" {
  type        = string
  default     = "nginx:1.27-alpine"
  description = "Image for web servers and proxy."
}
```

### Step 2: network, image and web servers

`main.tf`:

```hcl
locals {
  web = {
    for n in range(1, var.copies + 1) : tostring(n) => "${var.name}-web-${n}"
  }
}

resource "docker_network" "this" {
  name = "${var.name}-net"
}

resource "docker_image" "nginx" {
  name         = var.image
  keep_locally = true
}

resource "docker_container" "web" {
  for_each = local.web

  name    = each.value
  image   = docker_image.nginx.image_id
  restart = "unless-stopped"

  networks_advanced {
    name = docker_network.this.name
  }

  upload {
    file    = "/usr/share/nginx/html/index.html"
    content = "<h1>${var.message}</h1><p>${each.value}</p>\n"
  }
}
```

`range(1, 4)` gives 1, 2, 3. The map has the number as the key and the container name as the value. The keys must be texts, so `tostring` is used. If you go from three copies to two, only the key `"3"` disappears. Here `count` would work equally well, since copies are removed from the end. But the map also gives clear names.

`upload` writes a file into the container before it starts. `image_id` is the exact ID of the image. If the tag gets new content and is pulled again, the containers are replaced.

### Step 3: the proxy

`proxy.conf.tftpl` is a template for the configuration of nginx:

```text
upstream web {
%{ for server in servers ~}
  server ${server}:80;
%{ endfor ~}
}

server {
  listen 80;
  location / {
    proxy_pass http://web;
  }
}
```

And in `main.tf`:

```hcl
resource "docker_container" "proxy" {
  name    = "${var.name}-proxy"
  image   = docker_image.nginx.image_id
  restart = "unless-stopped"

  networks_advanced {
    name = docker_network.this.name
  }

  ports {
    internal = 80
    external = var.port
  }

  upload {
    file = "/etc/nginx/conf.d/default.conf"
    content = templatefile("${path.module}/proxy.conf.tftpl", {
      servers = [for c in docker_container.web : c.name]
    })
  }

  lifecycle {
    replace_triggered_by = [docker_container.web]
  }
}
```

Two details carry much weight.

`[for c in docker_container.web : c.name]` reads the names from the **resources**, though `values(local.web)` would give the same texts. The reference to the resources makes the proxy wait for the web servers. nginx looks up the names once at its start, and stops if one does not exist yet.

`replace_triggered_by` solves a problem that you would find only after days. If the web servers are replaced, they get new addresses in the network. nginx still knows the old ones, and users get an error 502. So the proxy must start again whenever a web server is replaced.

### Step 4: results

`outputs.tf`:

```hcl
output "url" {
  description = "Address of the site on this machine."
  value       = "http://localhost:${var.port}"
}

output "web_names" {
  description = "Names of the web containers."
  value       = [for c in docker_container.web : c.name]
}
```

### Step 5: test without Docker

`tests/site.tftest.hcl`:

```hcl
mock_provider "docker" {}

variables {
  name = "demo"
  port = 8099
}

run "three_copies" {
  command = plan

  variables {
    copies = 3
  }

  assert {
    condition     = length(docker_container.web) == 3
    error_message = "There must be one container per copy."
  }

  assert {
    condition = strcontains(
      one(docker_container.proxy.upload).content,
      "server demo-web-3:80;",
    )
    error_message = "The proxy must know the third server."
  }
}

run "no_half_copies" {
  command = plan

  variables {
    copies = 1.5
  }

  expect_failures = [var.copies]
}
```

`upload` is a set of blocks, and `one` takes the only one. The second assertion checks the most important logic of the module: every server is in the configuration of the proxy. Run `terraform init` and `terraform test` in the folder of the module.

### Exercise

Add an optional variable `extra_headers`, a map from a header name to its value. The proxy should send these headers with each answer. Empty by default. Change the template and the call.

### Solution

```hcl
variable "extra_headers" {
  type        = map(string)
  default     = {}
  description = "Headers that the proxy adds to each answer."
}
```

In the template, inside `location / {`:

```text
%{ for name, value in headers ~}
    add_header ${name} "${value}" always;
%{ endfor ~}
```

In the call of `templatefile`, add `headers = var.extra_headers` to the map. A template sees only the values that you pass, never the variables of the module. For the test, set one header and check the text of the configuration, as in step 5. Because the default is empty, the plan of existing users does not change.

### Key points

- Start with the interface: few variables with types, validation and defaults.
- Read names from resources when the order matters.
- A template gets exactly the values that you pass.
- replace_triggered_by restarts what depends on a replaced object.
- Test the logic with a mocked provider before you create anything.

### Questions

Question: Why does the proxy read the names from docker_container.web and not from the local map?
Answer: Both give the same text, but only the reference to the resource creates a dependency. The proxy is then created after the web servers. nginx resolves the names at its start and would stop if they did not exist yet.

Question: What problem does replace_triggered_by solve in this module?
Answer: A replaced web server gets a new network address, while the running proxy keeps the old one from its start. None of the proxy's arguments change, so Terraform would leave it alone and users would see errors. The rule replaces the proxy whenever a web server is replaced or changed.

Question: How can you test this module without Docker?
Answer: With terraform test and a mocked provider. A plan computes names, copies and the rendered proxy configuration, and assertions check them. It does not show whether nginx accepts the configuration. For this you need a run with a real apply.

## Project part 2: environments, updates, drift and a pipeline
The module exists and its tests pass. Now you run it in two environments, change it while it runs, break it on purpose, and automate the way of a change.

### Step 6: two environments

`environments/test/main.tf`:

```hcl
terraform {
  required_version = ">= 1.9"
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.0"
    }
  }
  backend "local" {
    path = "test.tfstate"
  }
}

provider "docker" {}

module "site" {
  source  = "../../modules/site"
  name    = "test"
  port    = 8081
  message = "Test site"
}

output "url" {
  value = module.site.url
}
```

The folder `live` has the same file with `name = "live"`, `port = 8082`, `copies = 3`, its own message and `path = "live.tfstate"`.

```bash
cd environments/test
terraform init
terraform apply
curl -s http://localhost:8081
```

```text
<h1>Test site</h1><p>test-web-1</p>
```

Repeat the request, and the name of the server changes. The proxy goes through the servers in turn. The plan before had 5 to add: a network, an image, two web servers and the proxy.

### Step 7: scale

Set `copies = 3` in test. Before you run the plan, write down what you expect.

The plan says: 2 to add, 0 to change, 1 to destroy. One new web server, and the proxy is replaced, because its configuration has a new line. If you guessed "1 to add", you have forgotten the proxy.

### Step 8: a change with a gap, and how to see it

Change the message in `live`. All three web servers get new content, so all are replaced, and the proxy too. For some seconds nobody answers. Watch it in a second terminal:

```bash
while true; do
  curl -s -o /dev/null -m 1 -w "%{http_code}\n" http://localhost:8082
  sleep 0.2
done
```

You see `200`, then `000` for a while, then `200` again. Can `create_before_destroy` help? Not directly: container names must be unique, and the port of the proxy can be used only once. A real platform has a load balancer that stays, and replaces the servers behind it in groups. In this project, you can go a part of the way with two groups of servers, blue and green, and a variable that says which one the proxy uses. In general, Terraform moves from one state to another, and **the way between** them is only as smooth as the platform allows.

### Step 9: drift

```bash
docker rm -f live-web-2
cd ../live
terraform plan
```

The plan creates the container `web["2"]` again, and nothing else. The proxy stays, because `replace_triggered_by` reacts to an update or a replacement and not to a creation. If the new container gets another address, the proxy will not find it. Then `terraform apply -replace='module.site.docker_container.proxy'` helps. Now stop a container in place of removing it, with `docker stop live-web-2`, and plan again. The provider notices that the container should run. Look at what it plans.

Then start a container by hand in the same network, `docker run -d --network live-net nginx:1.27-alpine`. The plan says nothing about it, because it is not in the state. But `terraform destroy` will fail at the network, as it is still in use. Deletions in the cloud often hang for the same reason.

### Step 10: refactor without damage

You find `this` a bad name for the network and want `internal`. Rename it in the module and in all references, and plan: the network is destroyed and created again. The apply would even fail, because containers still use it. Now add to the module:

```hcl
moved {
  from = docker_network.this
  to   = docker_network.internal
}
```

The plan shows one move and nothing else. Both environments get the change by the same block.

### Step 11: a check that it works

In each environment:

```hcl
check "site_answers" {
  data "http" "home" {
    url = module.site.url
  }
  assert {
    condition     = data.http.home.status_code == 200
    error_message = "The site answers with ${data.http.home.status_code}."
  }
}
```

Add the provider `hashicorp/http` to the required providers and run `init`. The check gives a warning if the site does not answer, also in a later plan without changes.

### Step 12: the pipeline

```bash
#!/usr/bin/env bash
set -euo pipefail

terraform fmt -check -recursive
(cd modules/site && terraform init -backend=false && terraform test)

for env in test live; do
  (
    cd "environments/$env"
    terraform init -input=false
    terraform validate
    terraform plan -input=false -out=tfplan
    terraform show -json tfplan > plan.json
  )
done
```

This script runs on your machine and in any build system. The pull request runs it. After the merge, a second job applies `test`, checks the address, waits for an approval and applies `live`. Add your rule for plans from the lesson on policies: no replacement of a container called "proxy" in live outside the time window.

### Step 13: clean up

`terraform destroy` in both folders. Then `docker ps -a` and `docker network ls` should show nothing that begins with `test-` or `live-`. If something is left, find out why.

### What a reviewer would say

- The page is part of the container's content, so each change of text replaces servers. In a real system, content comes from an image or from storage.
- The state is local. A team needs a remote backend.
- There is no TLS and no limit for memory.
- The proxy is a single point of failure.

Put such a list into the README of a project that you show to others.

### Exercise

Build the blue and green idea: the module gets `active`, which is "blue" or "green", and two messages, one for each group. Both groups run, and the proxy uses only the active one. What must the plan show when you only change `active`?

### Solution

The central changes in the module:

```hcl
variable "active" {
  type = string
  validation {
    condition     = contains(["blue", "green"], var.active)
    error_message = "active must be blue or green."
  }
}

variable "messages" {
  type = object({ blue = string, green = string })
}

locals {
  web = merge([
    for color in ["blue", "green"] : {
      for n in range(1, var.copies + 1) :
      "${color}-${n}" => { color = color, name = "${var.name}-${color}-${n}" }
    }
  ]...)
}
```

The resource `docker_container.web` uses `each.value.name` and `var.messages[each.value.color]`. In the proxy, the list of servers becomes `[for key, c in docker_container.web : c.name if local.web[key].color == var.active]`.

If you only change `active`, the plan must show 1 to add and 1 to destroy: the proxy alone. All web servers stay. So you prepare the new version in the group that is not active, test it, and then switch. `merge(list...)` passes the items of the list as single arguments.

### Key points

- An environment is a small folder that calls the module with its values and its own state.
- Write down what you expect before you read a plan.
- Terraform reaches the final state, but a gap on the way depends on the platform.
- Objects outside the state are invisible and can block a deletion.
- Name the limits of your own project before others do.

### Questions

Question: You raise the number of web servers from two to three, and the plan replaces the proxy as well. Why?
Answer: The configuration file of the proxy lists all servers, and it is written into the container at its creation. A new line changes this content, and the provider cannot change it in place. So the proxy is replaced. With a load balancer that has its own resource for members, only one object would be added.

Question: Why does terraform destroy fail at the network although all containers of the module are gone?
Answer: Something that is not in the state still uses the network, such as a container started by hand. Terraform does not know it and cannot remove it. Find it with the tools of the platform, remove it, and run destroy again.

Question: How would you present this project in an interview?
Answer: I explain the goal and the structure, the interface of the module, the dependency between proxy and servers, and one problem that I found, such as the stale address after a replacement. Then I show how tests, environments and the pipeline work, and I name the limits and what I would change for production.
