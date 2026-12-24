---
title: Packer
group: devops
summary: Build identical machine images from code, test them and roll them out as fixed versions.
aliases: HashiCorp Packer, machine images, golden images, AMI builds
---

# Basic

## Machine images as code
A machine image is a saved disk that new servers start from. If you make one by hand, nobody remembers each step, and the next one is a little different. Packer builds images from a text file: it starts a temporary machine, installs what you say, saves an image and removes the machine. You can review the file, keep it in Git and build again when a security update appears. New servers then start fast and equal, because everything is already installed. Packer only makes the image. It does not create your real servers or change running ones; a tool such as Terraform does that with the image's id.

```bash
packer init .
packer fmt .
packer validate .
packer build .
```

Question: What does Packer do, and which part of running servers does it leave to other tools?
Answer: It builds a machine image in a repeatable way and then stops. Creating servers from that image, and replacing old ones, is the job of another tool such as Terraform or an autoscaling group.

## Sources, builds and provisioners
A Packer file has three main ideas. A `source` says where the temporary machine runs and what it starts from, for example a cloud server with a base system. A `build` uses one or more sources. Provisioners inside the build change the machine: they copy files and run shell scripts or a tool such as Ansible. They run in the order you write them. If one fails, Packer stops and removes the temporary machine, so no broken image is saved. Short `inline` commands stop at the first error, but a script file does so only if it begins with `set -e`. Without it, a failed install in the middle can go unnoticed. When you need to look inside, run with `-on-error=ask` and connect before the machine is removed.

```hcl
source "amazon-ebs" "web" {
  region        = "eu-central-1"
  instance_type = "t3.small"
  ssh_username  = "ubuntu"
  ami_name      = "web-${formatdate("YYYYMMDDhhmm", timestamp())}"
  source_ami_filter {
    owners      = ["123456789012"]
    most_recent = true
    filters     = { name = "base-ubuntu-24.04-*" }
  }
}

build {
  sources = ["source.amazon-ebs.web"]
  provisioner "shell" {
    inline = ["sudo apt-get update", "sudo apt-get install -y nginx"]
  }
}
```

Question: One command in the middle of a provisioner script file fails, but Packer still saves an image. How can that happen?
Answer: Without set -e, a script continues after a failed command, and only the last result counts. The last command worked, so Packer saw success and saved an incomplete image.

# Intermediate

## Variables and several targets
You often need the same image for more than one place, such as two regions, two clouds or a local virtual machine for tests. One build can use several sources, and Packer runs them in parallel with the same provisioners. Variables hold what differs, such as the application version, and you pass them on the command line or in a file. Mark a variable as `sensitive` so that Packer hides it in its output. Lock the plugin versions in the `required_plugins` block, otherwise the same file can behave differently next month. Do not force everything into one build. When each target needs many exceptions, separate files are easier to read.

```hcl
packer {
  required_plugins {
    amazon = {
      source  = "github.com/hashicorp/amazon"
      version = "~> 1.3"
    }
  }
}

variable "app_version" {
  type = string
}

variable "download_token" {
  type      = string
  sensitive = true
}
```

Question: Why should you fix the versions of Packer plugins in the file?
Answer: Without a limit, a later build can download a newer plugin and behave differently although your file did not change. Fixed versions make a build today and a build next month give the same kind of image.

## Test an image before anyone uses it
A finished build only proves that the scripts ended without an error. It does not prove that a server made from the image works. Check in two steps. During the build, use a last provisioner that tests the result, for example that the web server's configuration is valid. After the build, start a real server from the image, wait for it to become healthy, run a few requests and delete it. Only then mark the image as approved, for instance with a tag. Production should use approved images only, by their exact id. If it takes "the newest image" by itself, a bad build can reach production without any decision.

```hcl
build {
  sources = ["source.amazon-ebs.web"]

  provisioner "shell" {
    inline = ["sudo nginx -t", "systemctl is-enabled nginx"]
  }

  post-processor "manifest" {
    output = "image.json"
  }
}
```

Question: Your Packer build finished without errors. Why should you still start a server from the image before you use it in production?
Answer: The build machine is not the same as a fresh server. Services may fail to start at boot, or settings may still belong to the old machine, and only a real start with a health check shows that.

# Advanced

## Bake into the image or set up at start
You must decide what goes into the image and what happens when a server starts. Everything baked in makes the start fast and safe, because a new server needs no downloads during an emergency. But each change needs a new image, and the build takes minutes. Setting up at start is flexible, but slow, and it fails when a package server is down, often just when you need more servers. A common middle way is a base image with the system and security agents, an application image on top of it, and only settings for the environment at start. Do not bake in settings for test or production, or you will test one image and run another.

Question: Your servers install their packages at every start. What happens during a sudden traffic peak when the package server is down, and what would you change?
Answer: New servers cannot finish their setup, so you cannot grow when you need it. Bake the packages into the image and leave only small settings, such as the environment name, for the start.

## Clean images and regular rebuilds
Everything on the build machine ends up in the image: tokens in files, shell history, SSH keys and log files. Anyone who can start a server from the image can read them. Use credentials only as environment variables or through the machine's own cloud identity, and clean up in a last step. Also remove what must be unique, such as the machine id and SSH host keys, or all servers will share them.

Images also get old. An image that was safe in spring has known holes in autumn. Rebuild on a schedule, even with no change of your own, scan the result, and replace running servers with new ones. Delete old images, but keep a few so that you can go back.

```bash
set -e
sudo rm -f /etc/ssh/ssh_host_*
sudo truncate -s 0 /etc/machine-id
sudo rm -rf /var/lib/cloud/instances/*
sudo apt-get clean
rm -f ~/.bash_history
```

Question: Why should SSH host keys and the machine id be removed before the image is saved?
Answer: They must be unique for each server. If they stay in the image, every server has the same ones, so one stolen host key lets an attacker imitate them all, and tools that use the machine id mix the servers up.
