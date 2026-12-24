---
title: The basics
level: basic
---

## Machine images as code
A machine image is a saved disk that new servers start from. If you make one by hand, nobody remembers each step, and the next one is a little different. Packer builds images from a text file: it starts a temporary machine, installs what you say, saves an image and removes the machine. You can review the file, keep it in Git and build again when a security update appears. New servers then start fast and equal, because everything is already installed. Packer only makes the image. It does not create your real servers or change running ones; a tool such as Terraform does that with the image's id.

```bash
packer init .
packer fmt .
packer validate .
packer build .
```

### Key points

- It builds a machine image in a repeatable way and then stops.

### Questions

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

### Key points

- Without set -e, a script continues after a failed command, and only the last result counts.

### Questions

Question: One command in the middle of a provisioner script file fails, but Packer still saves an image. How can that happen?
Answer: Without set -e, a script continues after a failed command, and only the last result counts. The last command worked, so Packer saw success and saved an incomplete image.
