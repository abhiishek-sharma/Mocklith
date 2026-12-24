---
title: Working with builds
level: intermediate
---

## Provisioners: scripts, files and Ansible
Most of the work of a build happens in provisioners. Most bad images also come from here: a command failed, and nobody saw it.

### Shell

The `shell` provisioner takes commands in `inline`, one file in `script`, or several in `scripts`.

```hcl
  provisioner "shell" {
    environment_vars = [
      "APP_VERSION=${var.app_version}",
      "DEBIAN_FRONTEND=noninteractive",
    ]
    execute_command = "chmod +x {{ .Path }}; sudo env {{ .Vars }} {{ .Path }}"
    scripts = [
      "scripts/10-base.sh",
      "scripts/20-app.sh",
      "scripts/90-clean.sh",
    ]
  }
```

Packer copies each script into the machine and runs it. `execute_command` says how. The text in double braces is filled in by Packer: the path of the script and the variables. In this example, the whole script runs as root through `sudo`. `noninteractive` stops the package manager from asking questions that nobody can answer.

### Scripts must stop at an error

`inline` commands run with `sh -e`, so they stop at the first error. Your own script does **not**, unless you say so. Compare:

```bash
cat > careless.sh <<'END'
echo "install the package"
false
echo "write the settings"
END
cat > strict.sh <<'END'
set -euo pipefail
echo "install the package"
false
echo "write the settings"
END
bash careless.sh && echo "Packer sees: success"
bash strict.sh || echo "Packer sees: failure"
```

Output:
```text
install the package
write the settings
Packer sees: success
install the package
Packer sees: failure
```

`false` stands for a failed installation. The careless script goes on, its last command works, and Packer saves a broken image. So every script begins with `set -euo pipefail`: stop at errors, stop at unknown variables, and notice errors in the middle of a pipe.

### Copying files

```hcl
  provisioner "file" {
    source      = "files/nginx.conf"
    destination = "/tmp/nginx.conf"
  }
  provisioner "shell" {
    inline = [
      "sudo install -o root -m 0644 /tmp/nginx.conf /etc/nginx/nginx.conf",
      "sudo nginx -t",
    ]
  }
```

The `file` provisioner works as the SSH user, who may not write to `/etc`. So copy to `/tmp` and move the file with `sudo`. The command `install` copies and sets owner and mode in one step.

For folders, a slash at the end matters: `source = "files/"` copies the **content** of the folder, and `source = "files"` copies the folder itself. The target folder must exist. With `direction = "download"`, a file goes from the machine to you, for example a test report. With `content` in place of `source`, you give the text directly, for instance from `templatefile`.

### Ansible

If your team has Ansible roles, use them:

```hcl
  provisioner "ansible" {
    playbook_file   = "ansible/web.yml"
    user            = "admin"
    use_proxy       = false
    extra_arguments = ["--extra-vars", "app_version=${var.app_version}"]
  }
```

It needs the plugin `github.com/hashicorp/ansible`, and Ansible on the machine that runs Packer. The provisioner `ansible-local` runs Ansible inside the temporary machine instead, which leaves Ansible in the image unless you remove it.

The same role can configure old servers and build new images. In an image build, no service needs a restart, and secrets for production must not be used.

### Settings for every provisioner

| Setting | Purpose |
|---|---|
| `only`, `except` | run for certain sources only |
| `override` | other values for one source |
| `pause_before` | wait before the step, for example after a restart |
| `max_retries` | try again after a failure |
| `timeout` | limit the time |

A restart inside the build needs care: use `expect_disconnect = true` on the shell provisioner that restarts, and `pause_before` on the next one. On Windows, there are the provisioners `powershell` and `windows-restart`.

`shell-local` runs a command on **your** machine, not in the image. It fits for building a package before it is copied.

### Exercise

This provisioner sometimes gives an image without the application, although the build is green. Find the reason, and correct it.

```hcl
  provisioner "shell" {
    inline = [
      "curl -s http://files.example.com/app.tar.gz | sudo tar xz -C /opt",
      "sudo systemctl enable app || true",
    ]
  }
```

### Solution

```hcl
  provisioner "shell" {
    max_retries = 3
    inline = [
      "curl -fsSLo /tmp/app.tar.gz https://files.example.com/app.tar.gz",
      "echo '${var.app_sha256}  /tmp/app.tar.gz' | sha256sum --check",
      "sudo tar xzf /tmp/app.tar.gz -C /opt",
      "sudo systemctl enable app",
    ]
  }
```

`curl` without `-f` accepts an error page as a file. In a pipe, only the last command counts for `sh -e`. And `|| true` hides that the service does not exist. The new version saves the file first, checks its checksum, and lets every error stop the build.

### Key points

- Inline commands stop at an error, but script files need set -euo pipefail.
- Copy to /tmp and move files with sudo.
- The slash at the end of a source folder decides if the folder itself is copied.
- Use existing Ansible roles instead of a second description.

### Questions

Question: A script in the build failed in the middle, but Packer saved the image. How is that possible?
Answer: A shell script goes on after a failed command unless it says set -e. Packer looks only at the exit code of the script, which is the one of the last command. Scripts should begin with set -euo pipefail and must not hide errors.

Question: Why can the file provisioner not write to /etc directly?
Answer: It copies as the SSH user, who normally has no root rights. You copy to a folder such as /tmp and then move the file with sudo in a shell provisioner, which also sets the owner and the mode.

Question: When would you use the Ansible provisioner instead of shell scripts?
Answer: When roles already exist or the configuration is long and must be readable. Ansible describes a state, reports what changed and can be tested separately. For three commands, a short script is simpler.

## Variables, locals and lookups
The same template should build version 1.4 today and 1.5 tomorrow, in a test account and in production. Values that change must not be written into the file.

### Declaring variables

```hcl
variable "app_version" {
  type        = string
  description = "Version of the shop application"

  validation {
    condition     = can(regex("^\\d+\\.\\d+\\.\\d+$", var.app_version))
    error_message = "Use three numbers, such as 1.4.0."
  }
}

variable "regions" {
  type    = list(string)
  default = ["eu-central-1"]
}

variable "download_token" {
  type      = string
  sensitive = true
  default   = env("DOWNLOAD_TOKEN")
}
```

A variable without a default must be given, or the build stops. `sensitive` hides the value in the output of Packer. The function `env` reads an environment variable, and it works only in the default of a variable.

### Giving values

```bash
packer build -var app_version=1.4.0 .
packer build -var-file=prod.pkrvars.hcl .
PKR_VAR_app_version=1.4.0 packer build .
```

From the weakest to the strongest source:

1. the default in the block
2. `PKR_VAR_name` in the environment
3. files with the ending `.auto.pkrvars.hcl`, which are read automatically
4. `-var-file` and `-var`, where the last one wins

A file with values looks like `app_version = "1.4.0"`. Commit files without secrets, and pass secrets through the environment.

### Locals and functions

A **local** is a calculated value with a name.

```hcl
locals {
  built_at = timestamp()
  minute   = formatdate("YYYYMMDDhhmm", local.built_at)
  name     = "shop-${var.app_version}-${local.minute}"
  tags = {
    service  = "shop"
    version  = var.app_version
    built_at = local.built_at
  }
}
```

The functions are mostly those of Terraform: `formatdate`, `lower`, `replace`, `join`, `file`, `templatefile`, `jsondecode`, `merge`, `regex_replace` and more. Try them in `packer console .`. A Python model shows what a naming rule must do:

```python
import re


def image_name(service, version, commit, minute):
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ValueError(f"bad version {version!r}")
    clean = re.sub(r"[^a-z0-9-]+", "-", service.lower()).strip("-")
    return f"{clean}-{version}-{commit[:7]}-{minute}"


print(image_name("Shop Web", "1.4.0", "9f3c2ab77d01", "202603011230"))
try:
    image_name("shop", "latest", "9f3c2ab77d01", "202603011230")
except ValueError as error:
    print(error)
```

Output:
```text
shop-web-1.4.0-9f3c2ab-202603011230
bad version 'latest'
```

A good name tells you the service, the version, the commit and the time. Everything else goes into tags.

### Two kinds of placeholders

You will see `${...}` and `{{ ... }}`. The first is HCL and is evaluated when Packer reads the file. The second belongs to an older template language. A plugin fills it in later, when it knows the value, as in `{{ .SourceAMI }}`, `{{ .Path }}` or `{{ .Vars }}`. If HCL can do it, use HCL.

Inside provisioners and post-processors, the object `build` gives data about the present build, such as `build.ID`, `build.Host` and `build.User`. `source.name` and `source.type` tell which source is running.

### Data sources

A **data source** looks something up before the build starts.

```hcl
data "amazon-ami" "base" {
  region      = "eu-central-1"
  owners      = ["123456789012"]
  most_recent = true
  filters = {
    name        = "base-debian-13-*"
    "tag:state" = "approved"
  }
}

source "amazon-ebs" "shop" {
  source_ami = data.amazon-ami.base.id
  # ...
}
```

Compared with `source_ami_filter`, the result can be used in several places, for example in a tag. Other data sources read from Secrets Manager or Parameter Store. A build runs the data sources first, so a missing image stops it within seconds. `packer validate` does not run them by default. Add `-evaluate-datasources` if the check should include them. Then it needs credentials.

### Exercise

You want the image to have the tag `base_image` with the ID of its base, and a build in the test account should use a smaller machine. Write the parts of the template.

### Solution

```hcl
variable "instance_type" {
  type    = string
  default = "t3.medium"
}

source "amazon-ebs" "shop" {
  source_ami    = data.amazon-ami.base.id
  instance_type = var.instance_type
  tags = merge(local.tags, {
    base_image = data.amazon-ami.base.id
  })
}
```

The test account uses a file with `instance_type = "t3.small"`. Because the tag and the source use the same data source, they can never differ. Later you can find all images that were built on a base with a hole.

### Key points

- Variables without a default must be given, and validation stops wrong ones early.
- Use locals for calculated values, so that every place has the same time and name.
- `${...}` is evaluated when the file is read, and `{{ ... }}` later by a plugin.
- Data sources look up values, such as an approved base image.

### Questions

Question: How do you pass a secret to a Packer build?
Answer: As a sensitive variable that comes from the environment, or through a data source that reads a secret store. sensitive hides it in the output. The scripts must not write it to a file that stays in the image. Best, the machine gets a role and needs no secret.

Question: What is the difference between a variable and a local?
Answer: A variable is an input that the caller sets. A local is calculated inside the template from variables, functions and data sources, and cannot be set from outside. Names and tags are typical locals.

Question: What is the difference between a source filter and a data source for the base image?
Answer: Both search for an image. The filter belongs to one source and keeps the result for itself. The data source has a name, so the ID can be used for several sources, tags and names.

## Several targets from one template
Your servers run in two Regions. The developers want the same system as a local machine. And the test should run in a container, because that takes seconds. One template can serve all of them.

### One build, many sources

```hcl
source "amazon-ebs" "shop" {
  region        = "eu-central-1"
  ami_name      = local.name
  instance_type = "t3.small"
  ssh_username  = "admin"
  source_ami    = data.amazon-ami.base.id
}

source "docker" "shop" {
  image  = "debian:13"
  commit = true
}

build {
  name    = "shop"
  sources = ["source.amazon-ebs.shop", "source.docker.shop"]

  provisioner "shell" {
    only   = ["docker.shop"]
    inline = ["apt-get update && apt-get install -y sudo curl"]
  }
  provisioner "shell" {
    script = "scripts/install.sh"
  }
  provisioner "shell" {
    except = ["docker.shop"]
    inline = ["sudo systemctl enable shop"]
  }
}
```

Packer runs the sources **in parallel**. Each has its own machine and its own lines in the output. If one fails, the others go on, and at the end the command reports an error. The container has no systemd and no `sudo`, so `only` and `except` handle the differences. Inside the build block, the names have the form `type.name`.

### Choosing on the command line

```bash
packer build -only='shop.docker.*' .
packer build -except='shop.amazon-ebs.*' .
packer build -parallel-builds=1 .
```

On the command line, the name begins with the name of the build, if it has one. Quotes keep the shell from reading the star. `-parallel-builds=1` puts the output in a readable order.

### Changing a source inside a build

A build can reuse a source and add values. This gives two images from one description. The added settings, here `ami_name`, must be missing in the `source` block at the top, because Packer does not accept two values for one setting.

```hcl
build {
  source "amazon-ebs.shop" {
    name     = "small"
    ami_name = "${local.name}-small"
  }
  source "amazon-ebs.shop" {
    name                 = "with-agent"
    ami_name             = "${local.name}-agent"
    iam_instance_profile = "packer-build"
  }
  provisioner "shell" {
    inline = ["echo building ${source.name}"]
  }
}
```

For many similar images, a `dynamic "source"` block with `for_each` makes one for each entry in a map, as with dynamic blocks in Terraform.

### Regions: copy, do not rebuild

For the same image in several Regions, do not build twice. Two builds are never exactly equal, because packages change between them. Build once and copy:

```hcl
  ami_regions = ["eu-west-1", "us-east-1"]
  ami_users   = ["210987654321"]
```

`ami_regions` copies the image, and each copy has its own ID. `ami_users` shares it with another account. An encrypted image can be shared only if it uses a key of your own that the other account may use. The default AWS key does not work for this.

### Processor types

An image for ARM processors and one for x86 are different images. Use two sources with a fitting base image and instance type, and the same scripts. The scripts must not contain the type in a download address. `dpkg --print-architecture` or `uname -m` gives it.

### When to separate

If half of the provisioners have `only` or `except`, the images have little in common. Then two templates are clearer, and both call the same scripts. Shared files matter more than a shared build block.

### Plugins and their versions

Each platform has its plugin. `~> 1.3` allows 1.3 and later versions below 2.0. Packer has no lock file, so a new plugin version may arrive with the next `init` in a fresh pipeline. For builds that must stay equal, write an exact version such as `= 1.3.9` and update it on purpose. `packer plugins installed` shows what you have.

### Exercise

`packer build .` makes an AMI and a container. On each pull request, only the container should be built. After the merge, both. What do you change?

### Solution

Nothing in the template. The pipeline for pull requests runs `packer build -only='shop.docker.*' .`, and the one after the merge runs `packer build .`. The container test finds errors in the scripts in a minute. It cannot test what needs a real machine, such as systemd services or the start of the kernel, so the second build still needs its own test.

### Key points

- One build can use several sources, and they run in parallel.
- only and except choose sources for a step or on the command line.
- Copy an image to other Regions instead of building it again.
- Write exact plugin versions when builds must stay the same.

### Questions

Question: How do you create the same image in three Regions?
Answer: I build it once and let the builder copy it with ami_regions. Each copy gets its own ID but the same content. Three separate builds could contain different package versions.

Question: What are only and except good for?
Answer: Inside a provisioner or post-processor, they limit a step to certain sources, for example no systemctl in a container. On the command line, they choose which sources of a template are built at all.

Question: Why can the same template give a different result next month, although nobody changed it?
Answer: The base image, the packages and perhaps a plugin have new versions. That is wanted for security updates, but it must be tested each time. For a repeatable build, you name exact versions and use a package mirror with a fixed state.

## Post-processors and handing the image over
The build is finished. Now somebody must learn the ID of the image: a pipeline, Terraform, or a list of approved images. Copying it from the screen is not a solution.

### What a post-processor is

A **post-processor** runs on your machine after the artifact is saved. It cannot change the content of an image that is already made.

| Post-processor | Purpose |
|---|---|
| `manifest` | writes IDs and data to a JSON file |
| `shell-local` | runs a command on your machine |
| `checksum` | writes a checksum for artifacts that are files |
| `compress` | packs a file artifact |
| `docker-tag`, `docker-push` | names and pushes a container image |
| `vagrant` | makes a box for local machines |

### The manifest

```hcl
  post-processor "manifest" {
    output     = "manifest.json"
    strip_path = true
    custom_data = {
      app_version = var.app_version
      base_image  = data.amazon-ami.base.id
    }
  }
```

The file grows with each build, and `last_run_uuid` names the newest run. This program finds the image ID for each Region, as a pipeline step would do:

```python
import json

manifest = json.loads("""
{
  "builds": [
    {"name": "shop", "builder_type": "amazon-ebs",
     "packer_run_uuid": "aa-1", "artifact_id": "eu-central-1:ami-0001"},
    {"name": "shop", "builder_type": "amazon-ebs",
     "packer_run_uuid": "bb-2",
     "artifact_id": "eu-central-1:ami-0002,eu-west-1:ami-0003",
     "custom_data": {"app_version": "1.4.0"}}
  ],
  "last_run_uuid": "bb-2"
}
""")


def images_of_last_run(manifest):
    images = {}
    for build in manifest["builds"]:
        if (build["packer_run_uuid"] == manifest["last_run_uuid"]
                and build["builder_type"] == "amazon-ebs"):
            for part in build["artifact_id"].split(","):
                region, image = part.split(":")
                images[region] = image
    return images


print(images_of_last_run(manifest))
```

Output:
```text
{'eu-central-1': 'ami-0002', 'eu-west-1': 'ami-0003'}
```

An artifact ID of AWS has the form `region:ami`, with a comma between several Regions. A script that cuts only at the first colon breaks as soon as you add a Region.

### Chains

Two separate `post-processor` blocks both work with the original artifact. If one should work with the result of another, put them into a `post-processors` block, with an s:

```hcl
  post-processors {
    post-processor "docker-tag" {
      repository = "registry.example.com/shop"
      tags       = [var.app_version]
    }
    post-processor "docker-push" {}
  }
```

`docker-push` receives the tagged image. As two separate blocks, it would receive the image without a name. Some post-processors delete the artifact that they received. `keep_input_artifact = true` prevents this.

### Three ways to the next tool

**1. The pipeline passes the ID.** It reads the manifest and gives the ID to Terraform as a variable. The version that runs is then written in the history of the pipeline or in Git.

**2. Parameter Store or a similar place.** After the tests, a script writes the approved ID under a fixed name. Terraform or a launch template reads the name.

```bash
aws ssm put-parameter --name /images/shop/approved \
  --type String --data-type aws:ec2:image \
  --value "$IMAGE_ID" --overwrite
```

**3. A search by tags.** Terraform looks for the newest image with the tag `state = approved`.

```hcl
data "aws_ami" "shop" {
  most_recent = true
  owners      = ["self"]
  filter {
    name   = "tag:state"
    values = ["approved"]
  }
}
```

The third way is comfortable, but a new image appears in the next plan of everybody, also in one that was about something else. For production, a fixed ID in Git is better: each change of the image is a reviewed line, and going back means reverting this line. HashiCorp also offers a registry service, **HCP Packer**, which stores data about each image and gives names, called channels, to versions.

### Exercise

A pipeline writes the image ID to Parameter Store in a `shell-local` post-processor at the end of the build. Production servers read this parameter at the next scaling. Name the weak point and a better order.

### Solution

The build proves only that the scripts ended without an error. With this order, an untested image goes live as soon as a new server starts. Better: the build writes the manifest only. The next job starts a server from the image and tests it. Only when that succeeds, a separate step writes the parameter for test, and after an approval the one for production.

### Key points

- Post-processors run after the image is saved and cannot change it.
- The manifest gives the ID to other tools, and last_run_uuid marks the newest build.
- A post-processors block passes the result from one step to the next.
- Production should use a fixed, approved ID and not simply the newest image.

### Questions

Question: How does Terraform learn the ID of an image that Packer built?
Answer: Through a manifest that the pipeline reads and passes on, through a parameter in a store, or through a search by tags. For production I prefer an explicit ID that is reviewed, because a search for the newest image can change servers without a decision.

Question: What is the difference between a post-processor block and a post-processors block?
Answer: Each single post-processor receives the original artifact. Inside a post-processors block, they form a chain, and each receives the result of the one before. Tagging and then pushing a container image needs the chain.

Question: Can a post-processor install a missing package in the image?
Answer: No. It runs on the machine that started Packer, when the image is already saved. Changes to the content belong in provisioners, and a missing package means a new build.

## Debugging a build that fails
A build takes twelve minutes and fails at minute eleven. Packer then deletes the machine, and with it everything that could explain the error. You need ways to stop it at the right moment.

### Keep the machine

```bash
packer build -on-error=ask .
packer build -on-error=abort .
packer build -debug .
```

| Option | Effect |
|---|---|
| `-on-error=cleanup` | delete everything, the default |
| `-on-error=ask` | ask: clean up, abort, or try the step again |
| `-on-error=abort` | stop and leave everything in place |
| `-debug` | wait for Enter after each step |

With `ask`, the machine still runs while Packer waits. You sign in, look at logs, correct the script on your side, and choose "retry". Packer then runs the provisioners again on the same machine, from the first one, and reads your changed script files. Changes in the template itself are not read. Since steps that are already done finish quickly, this saves most of the eleven minutes, provided that your scripts can run twice. With `-debug`, the plugin for AWS writes the temporary private key to a file in the present folder, so that you can connect. Delete it afterwards.

After `abort`, **you** must delete the server, the key pair and the security group.

A `breakpoint` provisioner stops at a place that you choose:

```hcl
  provisioner "breakpoint" {
    disable = false
    note    = "look at /etc/nginx before the test"
  }
```

### See more

```bash
PACKER_LOG=1 PACKER_LOG_PATH=packer.log packer build .
```

The log shows every call of the plugins, each try of SSH and the exact commands. It can contain secrets, so do not post it in public.

To see each command in a script, add `set -x`. Do not do it around commands with secrets.

### Collect data before the end

In a pipeline, nobody can answer questions. A provisioner for errors runs only when another one failed, before the cleanup:

```hcl
  error-cleanup-provisioner "shell" {
    inline = [
      "sudo journalctl --no-pager --lines 100",
      "df -h",
    ]
  }
```

The output is then in the log of the pipeline.

### Practice steps without a full build

- The `null` source needs no machine of its own. It connects to one that exists, so you can test provisioners against a server that you started by hand.
- The Docker source finds most errors in installation scripts within a minute.
- Split long scripts into parts with numbers. Then the log says which part failed.

```hcl
source "null" "practice" {
  ssh_host             = var.practice_host
  ssh_username         = "admin"
  ssh_private_key_file = "~/.ssh/practice"
}
```

### Frequent errors

| Symptom | Usual cause |
|---|---|
| `Timeout waiting for SSH` | user name, route, firewall, slow start |
| `Could not get lock` | cloud-init or automatic updates still work |
| `Script exited with non-zero exit status: 100` | the package manager failed: old lists, no network, wrong name |
| `sudo: a password is required` | the user of the base image has no free sudo rights |
| `AMI Name: ... is used by an existing AMI` | fixed name, or a second build in the same minute |
| `UnauthorizedOperation` | missing right of Packer's credentials |
| build works, the server does not start | something was removed that is needed at start, or a service depends on data of the build machine |
| works in a container, fails on a machine | systemd, kernel, or another user |

### An image that boots badly

If the build is fine but servers from the image do not answer, look at the console output or a screenshot of the server in the cloud. Typical reasons: a wrong line in `/etc/fstab`, a network setting with the address of the old machine, SSH host keys deleted without a service that makes new ones, or a full disk. To compare, start a server from the **base** image in the same network. If that works, the difference is in your steps, and you can cut them in halves until you find the bad one.

### Exercise

A build fails in the pipeline only, always at the download of the application: "Script exited with non-zero exit status: 6". On your laptop it works. What does the number mean, and how do you go on?

### Solution

The number comes from the last command. For `curl`, 6 means that the host name could not be resolved. So the temporary server has no working DNS or no way out. The difference between your laptop and the pipeline is probably the subnet or account variable. Run the build with the variable file of the pipeline and `-on-error=ask`, sign in and check `getent hosts files.example.com` and the route. Possible solutions are a subnet with a way out, or a mirror inside the network.

### Key points

- on-error=ask keeps the machine and can repeat the provisioning.
- After abort, you must clean up by hand.
- An error-cleanup-provisioner saves logs in a pipeline.
- Test scripts in a container first, and with the null source against a real machine.
- For an image that does not boot, look at the console output and compare with the base.

### Questions

Question: How do you find out why a provisioner fails near the end of a long build?
Answer: I run with on-error set to ask. When the step fails, the machine still runs, so I connect, read logs and try the command by hand. Then I correct the script and choose retry, which repeats the provisioners on the same machine.

Question: The build is green, but a server from the image does not become healthy. How do you proceed?
Answer: I look at the console output of the server for boot errors, then at the logs of the services. Common causes are settings of the build machine that stayed in the image, or services that need something that exists only during the build. I then add a boot test, so that the pipeline finds it.

Question: What is the null source used for?
Answer: It creates no machine and no image. It connects to an existing host or, with the communicator none, only runs local steps. It is useful for trying out provisioners quickly.
