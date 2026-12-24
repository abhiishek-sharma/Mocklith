---
title: Interview preparation
level: advanced
---

## Quick review and facts that surprise people
Packer is a small tool, so interviewers soon move from its syntax to the ideas behind it: immutable servers, safe images, and what happens after the build. This lesson collects both.

### The core in ten sentences

1. Packer starts a temporary machine, runs steps, saves an image and cleans up.
2. A source describes the machine, and a build connects sources with steps.
3. Provisioners change the machine, and post-processors work with the finished artifact.
4. A communicator, mostly SSH, is the way in, with temporary keys.
5. Platforms come as plugins, which `packer init` downloads.
6. Builds have no cache, so layers of images save time.
7. What is equal everywhere is baked, and what differs is read at the start.
8. A green build does not prove that a server boots, so a test server does.
9. Secrets, host keys and machine IDs must not be in an image.
10. Servers are replaced by new ones, not repaired.

### Pairs that interviewers compare

| Pair | Difference |
|---|---|
| Packer and Terraform | builds images, or creates infrastructure from them |
| Packer and Dockerfile | machine images from any platform, or container images with layers and a cache |
| Packer and Ansible | produces an image, or configures machines, also inside a build |
| provisioner and post-processor | in the machine before saving, or on your side after it |
| variable and local | input from outside, or calculated |
| `source_ami_filter` and data source | search for one source, or a named result for all |
| `${...}` and `{{ ... }}` | evaluated when the file is read, or later by a plugin |
| bake and configure at start | slow to change but safe to start, or flexible but fragile |
| `-debug` and `-on-error=ask` | stop after each step, or only after an error |
| deprecated and deleted image | hidden but usable, or gone |

### Facts that surprise people

- A script without `set -e` can fail in the middle, and the image is still saved.
- `inline` commands stop at errors, but files in `script` do not by themselves.
- A post-processor cannot change what is in the image.
- Two separate `post-processor` blocks do not form a chain.
- `packer validate` does not test your scripts.
- Packer has no lock file for plugins.
- Deleting an AMI does not automatically delete its snapshots.
- Running servers go on when their image is deleted.
- An image copied to another Region has another ID.
- An image encrypted with the default key of the account cannot be shared.
- A file that was deleted at the end can still be on the disk as free blocks.
- Without an owner in the search, a stranger's image can become your base.

### Reading a template in an interview

What would you change here?

```hcl
source "amazon-ebs" "app" {
  region        = "eu-central-1"
  instance_type = "t3.small"
  ssh_username  = "ubuntu"
  ami_name      = "app"
  source_ami_filter {
    most_recent = true
    filters     = { name = "ubuntu*" }
  }
}

build {
  sources = ["source.amazon-ebs.app"]
  provisioner "shell" {
    inline = [
      "echo ${var.db_password} | sudo tee /etc/app/password",
      "sudo apt-get install -y nginx",
    ]
  }
}
```

A strong answer names the effects:

- The password is in the image, in the log and in every server. It must be read at the start from a secret store.
- There is no owner, so anybody's image called `ubuntu...` may be used.
- The pattern has no version, so one day the system jumps to a new release.
- The fixed name lets the second build fail.
- There is no `apt-get update` and no waiting for cloud-init, so the installation can fail by chance.
- No plugin block, no tags, no cleanup and no test.

Start with the password and the owner, because they are security problems.

### Exercise

Explain in four sentences to a manager why the team should build images instead of updating servers directly.

### Solution

"Today each server gets its updates separately, so they slowly become different, and nobody can say exactly what is on them. With images, we build one version, test it, and all servers start from exactly that. If something is wrong, we go back to the last image in minutes. It costs us a pipeline and some build time, and in return, updates become a routine instead of a project."

### Key points

- Know the border between Packer and its neighbors: Terraform, Ansible and Dockerfiles.
- Learn how a failed step can still give an image.
- When you read a template, look first for secrets and for the origin of the base.
- Explain images by their effect: equal servers, tested content and an easy way back.

### Questions

Question: Do you need Packer if you already use Ansible?
Answer: They work well together. Ansible describes the configuration, and Packer runs it once and saves the result as an image. Without Packer, Ansible must run at each start of a server, which is slower and can fail. For long-lived servers that are not replaced, Ansible alone may be enough.

Question: Why not use a Dockerfile for everything?
Answer: A Dockerfile builds container images, which need a host with a kernel and a runtime. The host itself needs a machine image, and some software cannot run in containers. Packer builds these machine images, while application containers are better built from a Dockerfile.

Question: How do you make a Packer build repeatable?
Answer: I fix the versions of plugins, base image and packages, check downloads with checksums and keep everything in Git. Full equality is hard, because package sources change, so I use a mirror with a fixed state if it matters. In practice, the saved image itself is the exact version that I can always start again.

Question: Is Packer declarative?
Answer: Partly. The template describes sources and settings in a declarative language, but provisioners are steps that run in order. Packer keeps no state and does not compare with an existing image. Each build starts from the beginning.

## Scenario questions with full answers
Scenarios about images are really about operation: speed, safety and mistakes that reach many servers. Give an order, and name how you would prove the result.

### Scenario: a bad image is live

"Since the last rollout, one of three requests fails. What do you do?"

"One of three suggests that a part of the servers has the new image. I stop the rollout at once and compare the error rate by image ID. If the new image is the reason, I cancel the refresh and go back to the launch template version with the old ID, which is quick because old images are kept. When users are fine, I start one server from the bad image outside of the traffic and look for the cause. Then I ask why the boot test did not find it, and add that check. Later rollouts stop automatically when the error rate rises."

### Scenario: builds are flaky

"About every fifth build fails, each time at another place. People simply press the button again."

"I collect the last thirty failures and sort them by step. Typical groups are the package lock from cloud-init, package servers that time out, and API limits when many builds run at once. For the lock, I wait for cloud-init. For downloads, I use an internal mirror and a few retries. For limits, I run fewer builds in parallel. I would not add retries to everything, since they can hide a real error. After the changes, I watch the rate of failures. A build that people do not trust is a security problem, because urgent updates will wait."

### Scenario: start time

"New servers need nine minutes until they serve traffic. The business wants two."

"I look at the start log with times for each step. Usually most of it is package updates, downloads and configuration by a tool. I move these into the image: the runtime, the application, agents. What remains is reading settings and starting the service. Then I check the health check of the load balancer, because an interval of 30 seconds with five tries alone costs more than two minutes. If the application itself needs long to warm up, a small reserve of prepared servers helps."

### Scenario: many teams, many images

"Fifteen teams build images in their own way. The security department is unhappy."

"I would not take the builds away from the teams. The platform team publishes a hardened base image each week, together with a small example repository: template, tests and pipeline. Teams build on it. Accounts accept images only from our image account, so an unknown image cannot start. A report shows the age and base of all running servers for each team. I move one or two teams first and improve the example with them. After a date that everybody knows, old images are blocked."

### Scenario: two clouds

"We need the same service on AWS and Azure. How do you build the images?"

"One build with two sources and shared provisioners. The differences, such as the agent of each cloud and the cleanup, are in small steps with `only`. I keep the scripts free of cloud specific addresses. Each image gets its own boot test in its own cloud, because the same scripts do not guarantee the same start. If the exceptions grow, I would split into two templates that call the same scripts or the same Ansible role."

### Exercise

Answer aloud: "A former employee's SSH key is on all servers, because it was in the base image. What now?"

### Solution

"First the access: I remove the key from all running servers today with a tool that reaches them, such as Ansible or the session service, and check the login records of the last weeks for this key. If port 22 is open to the internet, I close it. Then the source: I search the repository of the base image for the key, remove it, and build and test a new base. All images on top are built again, and the servers are replaced. Old images are blocked, because otherwise the key comes back with the next start. For the future: no personal keys in images, access through a session service with accounts of the company, and a test in the build that fails when `authorized_keys` is not empty."

### Key points

- Stop the rollout and go back first, then look for the cause.
- Sort failures by step before you add retries.
- Move slow work from the start into the build.
- A weakness in a base image must be removed from running servers, from images and from the source.

### Questions

Question: How would you introduce image builds in a company that updates servers by hand?
Answer: I take one service without data on its servers and describe its present state in scripts or Ansible. I build an image, run it next to the old servers with a small part of the traffic, and compare. When it works, we replace the old servers and use the same pipeline for the next service.

Question: What do you do with servers that hold data and cannot simply be replaced?
Answer: I separate data and system: the data goes on its own disk or into a managed service, and the server with the system can be replaced. Until then, such servers need classic updates with a tool such as Ansible, and a tested backup.

Question: A security scan finds 40 weaknesses in a new image. Do you stop the release?
Answer: I look at the severity, at available fixes and at whether the code can be reached. Critical ones with a fix stop the release, and a new base usually solves many at once. For the others, I record a decision with a date. A rule that stops on everything would soon be switched off.

Question: How do you prove to an auditor which software was on a server two months ago?
Answer: Each server has the ID of its image, and the image has tags with the commit, the version and the base. The pipeline stored the list of installed packages and the test results for that image. Since servers are not changed after the start, this list was valid for the whole time.
