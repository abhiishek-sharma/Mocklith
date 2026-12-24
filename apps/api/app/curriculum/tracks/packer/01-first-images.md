---
title: First images
level: basic
---

## Machine images and what Packer does
A company starts a new web server. Somebody installs packages, changes six files and restarts two services. It takes an hour. For the next server, another person does it from memory, and one setting is different. Three months later, one of the two servers has a strange error.

A **machine image** solves this. It is a saved disk with an operating system and everything that you installed. A new server starts from a copy of it and is ready in a short time. All servers from one image begin equal. In AWS, an image is called an **AMI**. Azure and Google Cloud have images too, and a local virtual machine uses a disk file.

But if you build the image by hand, you have the old problem again: nobody knows what is inside, and nobody can repeat it. **Packer** builds images from a text file.

### What a build does

1. Packer starts a temporary machine from a base image.
2. It connects to it, for example with SSH.
3. It runs your steps: install packages, copy files, change settings.
4. It stops the machine and saves its disk as a new image.
5. It deletes the temporary machine and everything around it.

The result is called an **artifact**. For AWS, it is the ID of an AMI. For a local virtual machine, it is a file.

### What Packer does not do

Packer does not create your real servers, and it never changes a running one. It ends when the image is finished. Another tool, such as Terraform or an Auto Scaling group, starts servers from it.

| Job | Tool |
|---|---|
| Build the image | Packer |
| Configure inside the build | shell scripts, Ansible and others |
| Create networks and servers | Terraform, CloudFormation, Pulumi |
| Build container images | Dockerfile with a build tool, normally |

Packer can also build container images. For applications in containers, a Dockerfile is the better way, because it has layers and a cache. Packer is useful there when you must build a virtual machine and a container from the same steps, and it is a cheap way to practice.

### Images instead of repairs

With good images, you change the way you work. You no longer sign in to a server to update it. You build a new image, start new servers from it, and remove the old ones. This is called **immutable infrastructure**: a server is never changed after its start.

It has clear advantages. What you tested is what runs. Going back means starting servers from the previous image. A server that was changed by hand disappears with the next release. The price is that each change needs a build of several minutes, and that data must not live on these servers.

```python
def rollout(servers, new_image):
    running = [{"id": i, "image": s["image"]} for i, s in enumerate(servers)]
    next_id = len(running)
    while any(s["image"] != new_image for s in running):
        running.append({"id": next_id, "image": new_image})
        next_id += 1
        old = next(s for s in running if s["image"] != new_image)
        running.remove(old)
        print([f"{s['id']}:{s['image']}" for s in running])


rollout([{"image": "v1"}, {"image": "v1"}], "v2")
```

Output:
```text
['1:v1', '2:v2']
['2:v2', '3:v2']
```

No server was updated. Two new ones came, and two old ones left. During the change, at least two servers were always running.

### Exercise

A team has three needs: (a) install a security update on twenty virtual machines within a day, (b) change one log level on all servers for ten minutes, (c) run a new version of an application that is delivered as a container. For which of them is a new Packer image a good way?

### Solution

(a) Yes. Build a new image with the update and replace the servers in groups. That also covers servers that start later. (b) No. A build and a rollout take longer than the need. Such a setting should be changeable from outside, for example from a parameter service. (c) No. The virtual machine is only the host, and the version of the container belongs to the orchestrator. The Packer image contains the container runtime and the system.

### Key points

- An image is a saved disk from which equal servers start.
- Packer starts a temporary machine, runs your steps, saves the image and cleans up.
- It does not create or change real servers.
- With immutable servers, you replace instead of repair.

### Questions

Question: What does Packer do, and what does it leave to other tools?
Answer: It builds machine images from code in a repeatable way and then ends. Creating servers from the image, networks and the replacement of old servers belong to tools such as Terraform or an Auto Scaling group.

Question: What is immutable infrastructure?
Answer: Servers are not changed after their start. For each change you build a new image, start new servers and remove the old ones. That keeps servers equal and makes going back easy, but it needs automation and data that lives outside the servers.

Question: Why is an image better than a long installation script at the start of each server?
Answer: The server starts faster and does not depend on package servers at that moment. The content was tested before. A script at each start can bring other versions on another day, or fail just when you need more servers.

## A first build, line by line
You can practice Packer without a cloud account. You need Packer and Docker on your machine. Docker gives the temporary machine, so a build takes seconds and costs nothing.

### The file

Packer files end with `.pkr.hcl`. HCL is the language that Terraform uses too. Create a folder with the file `web.pkr.hcl`:

```hcl
packer {
  required_plugins {
    docker = {
      source  = "github.com/hashicorp/docker"
      version = "~> 1.1"
    }
  }
}

source "docker" "web" {
  image   = "debian:13-slim"
  commit  = true
  changes = ["ENTRYPOINT [\"nginx\", \"-g\", \"daemon off;\"]"]
}

build {
  sources = ["source.docker.web"]

  provisioner "shell" {
    inline = [
      "apt-get update",
      "apt-get install -y --no-install-recommends nginx",
      "rm -rf /var/lib/apt/lists/*",
    ]
  }

  provisioner "file" {
    source      = "index.html"
    destination = "/var/www/html/index.html"
  }

  post-processor "docker-tag" {
    repository = "example/web"
    tags       = ["dev"]
  }
}
```

- `packer` names the **plugins**. Packer itself knows no platform. The plugin for Docker brings the builder and the tagging.
- `source` describes the temporary machine: which kind, and from what it starts. `"docker"` is the type and `"web"` your own name.
- `commit = true` tells the Docker builder to save the result as an image. During the build, the container runs only a shell. `changes` sets what the finished image should start.
- `build` says which sources to use and what to do with them.
- A **provisioner** changes the machine. Here one runs commands and one copies a file. They run in the order of the file.
- A **post-processor** works with the finished artifact. This one gives it a name.

### The commands

```bash
echo '<h1>It works</h1>' > index.html
packer init .
packer fmt .
packer validate .
packer build .
docker run --rm -p 8080:80 example/web:dev
```

| Command | What it does |
|---|---|
| `init` | downloads the plugins that the file names |
| `fmt` | puts the file into the standard layout |
| `validate` | finds errors without building |
| `build` | runs the build |
| `inspect` | lists variables, sources and steps |
| `console` | tries out expressions |

The dot means "all `.pkr.hcl` files in this folder". Packer reads them as one, so you can split a long file into `variables.pkr.hcl`, `sources.pkr.hcl` and `build.pkr.hcl`.

### Reading the output

```text
docker.web: output will be in this color.

==> docker.web: Creating a temporary directory for sharing data...
==> docker.web: Pulling Docker image: debian:13-slim
==> docker.web: Starting docker container...
==> docker.web: Provisioning with shell script: /tmp/packer-shell12
    docker.web: Setting up nginx ...
==> docker.web: Uploading index.html => /var/www/html/index.html
==> docker.web: Committing the container
==> docker.web: Killing the container
==> docker.web: Running post-processor: docker-tag
Build 'docker.web' finished after 24 seconds.
```

Lines with `==>` are steps of Packer. Indented lines come from the commands in the machine. The name at the start tells you which source a line belongs to.

If a command fails, Packer stops, deletes the container and saves no image. That is good: a half finished image never appears. The exit code is not zero, so a pipeline notices.

### Editing and repeating

Change the text in `index.html` and build again. Packer begins from zero each time. It has **no cache** between builds, unlike a Dockerfile. So put slow steps into a base image when a build gets long, which a later lesson explains.

### Exercise

Extend the build so that the image has a user `app` without a login shell, and a file `/etc/build-info` with the text `web image`. Which provisioner do you use, and where do you put it?

### Solution

```hcl
  provisioner "shell" {
    inline = [
      "useradd --system --shell /usr/sbin/nologin app",
      "echo 'web image' > /etc/build-info",
    ]
  }
```

It can stand anywhere among the provisioners, because it needs nothing from the others. If a later file belongs to `app`, the user must be created before that file gets its owner. The order in the file is the order of the work.

### Key points

- A file has a packer block with plugins, sources, and a build with provisioners and post-processors.
- Run init, fmt, validate and build, in this order.
- Provisioners run from top to bottom, and an error means no image.
- Packer has no cache between builds.

### Questions

Question: What are the main blocks of a Packer template?
Answer: The packer block names plugins and versions. A source describes the temporary machine and its base. The build block uses sources, runs provisioners in them and gives the result to post-processors. Variables and locals hold values.

Question: What does packer init do?
Answer: It downloads the plugins listed under required_plugins in versions that fit the rules. Builders for the platforms come as plugins, so without init a build of a new project fails. A pipeline must run it too.

Question: What happens if a provisioner fails in the middle of a build?
Answer: Packer stops, deletes the temporary machine and saves no image, and the command ends with an error code. The option on-error can change this, for example to look into the machine.

## Building a cloud image and connecting to it
Now you build an image for AWS. The structure stays the same. New are two questions: how do you choose the base, and how does Packer get into a machine that exists for only ten minutes?

### An AMI

```hcl
packer {
  required_plugins {
    amazon = {
      source  = "github.com/hashicorp/amazon"
      version = "~> 1.3"
    }
  }
}

locals {
  stamp = formatdate("YYYYMMDD-hhmm", timestamp())
}

source "amazon-ebs" "web" {
  region        = "eu-central-1"
  instance_type = "t3.small"
  ssh_username  = "admin"
  ami_name      = "web-${local.stamp}"

  source_ami_filter {
    owners      = ["136693071363"]
    most_recent = true
    filters = {
      name                = "debian-13-amd64-*"
      virtualization-type = "hvm"
      root-device-type    = "ebs"
    }
  }

  tags = {
    service = "web"
    base    = "{{ .SourceAMIName }}"
  }
}

build {
  sources = ["source.amazon-ebs.web"]
  provisioner "shell" {
    inline = [
      "cloud-init status --wait",
      "sudo apt-get update",
      "sudo apt-get install -y nginx",
    ]
  }
}
```

`amazon-ebs` starts a server, and saves its disk as an AMI. The names of AMIs must be unique in an account and Region, so the name contains the time. The local value makes sure that every place uses the same time.

`source_ami_filter` searches for the newest official Debian image. `owners` is a must for your safety. The number is the account of the publisher, which you find in the documentation of the system. Without an owner, somebody else could publish an image with a fitting name, and you would build on it.

The AMI ID changes with the Region and with each new version, so never copy an ID into the file. For a build that must be repeatable, write the exact name of the base instead of a pattern.

### The first command matters

A fresh cloud server still works after SSH answers: a service called cloud-init creates users and updates package lists. If your script starts `apt-get` at the same moment, you see "Could not get lock". `cloud-init status --wait` waits until it is done.

### Communicators

A **communicator** is the way into the machine.

| Communicator | Used for |
|---|---|
| `ssh` | Linux, the default |
| `winrm` | Windows, together with a start script that switches it on |
| `docker` | containers, chosen by the Docker builder |
| `none` | no connection, so no provisioners in the machine |

With SSH on AWS, Packer creates a **temporary key pair** and a temporary security group, and deletes both at the end. You set only `ssh_username`, which depends on the base image: `admin` for Debian, `ubuntu` for Ubuntu, `ec2-user` for Amazon Linux. A wrong name is the most common reason for "Timeout waiting for SSH".

### Machines without a public address

Many companies forbid public addresses. Three ways in:

- Run Packer inside the network and set `ssh_interface = "private_ip"`.
- Go through a server at the edge with `ssh_bastion_host`.
- Use the Session Manager of AWS: no open port at all.

```hcl
  subnet_id            = var.subnet_id
  ssh_interface        = "session_manager"
  iam_instance_profile = "packer-build"
```

The profile gives the temporary server the right to talk to Session Manager. The machine that runs Packer needs the plugin for Session Manager of the AWS command line tool.

### Credentials

Never write keys into the template. The plugin finds credentials in the same way as the AWS command line: environment variables, a profile, or the role of the machine. Packer needs rights to start and stop servers, create key pairs and security groups, and make images and tags.

### Cost and leftovers

You pay for the temporary server during the build, and later for the storage of the image. If the process is killed hard, the server stays. Give temporary resources a tag with `run_tags`, and let a nightly job look for old ones.

### Exercise

A build ends after five minutes with "Timeout waiting for SSH". List four causes in the order in which you would check them.

### Solution

1. The user name does not fit the base image.
2. The network: the subnet has no route to the internet, or the server has no public address, while Packer tries to connect from outside.
3. A firewall between you and the server blocks port 22, for example in the company network.
4. The machine starts slowly, or the base image is not intended for this instance type, so it never comes up. The console output of the server shows it.

With `packer build -debug`, Packer stops after each step and saves the temporary key, so you can try the connection by hand.

### Key points

- Search the base image by name and always with the owner.
- AMI names must be unique, so use the time or a version in them.
- Wait for cloud-init before you install anything.
- Packer makes temporary keys and firewall rules and deletes them.
- The user name depends on the base image.

### Questions

Question: Why must a source_ami_filter contain owners?
Answer: Anyone can publish a public image with a name that fits your pattern. With most_recent, Packer could choose it, and your servers would be built on software of a stranger. The owner limits the search to the real publisher.

Question: How does Packer sign in to the temporary server on AWS?
Answer: It creates a temporary key pair and a security group, starts the server with them and connects with SSH as the user that you name. After the build, it deletes the key, the group and the server.

Question: Your apt-get command fails with a lock error at the start of a build. Why?
Answer: The server is still busy with cloud-init or automatic updates, which use the package manager at the same moment. Wait with cloud-init status and the wait option before the first installation.
