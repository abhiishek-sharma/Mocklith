---
title: Pipeline and a complete project
level: advanced
---

## The life of an image: schedule, rollout and end
An image that was safe in March has known holes in June, although nobody changed it. Building is only the first part. You also need a rhythm for new images, a safe way to bring them to servers, and an end for old ones.

### The rhythm

| Trigger | What is built |
|---|---|
| each week, on a schedule | base image with the newest updates |
| a new approved base | all images on top of it |
| a release of the application | the image of this application |
| a critical security notice | base at once, then everything above |

A scheduled build also shows early when something breaks, such as a package that no longer exists. If you build only twice a year, you find ten such problems on the day when you are in a hurry.

### Rolling out

A new image does nothing until servers use it. With an Auto Scaling group on AWS, the launch template gets the new ID, and an **instance refresh** replaces the servers in groups:

```bash
aws autoscaling start-instance-refresh \
  --auto-scaling-group-name shop-prod \
  --preferences '{"MinHealthyPercentage": 90,
    "InstanceWarmup": 120, "AutoRollback": true}'
```

`InstanceWarmup` gives each new server time before it counts as ready. Automatic rollback needs a launch template with a fixed version number, not `$Latest`, because otherwise the old version is unknown. In Terraform, the group resource has a block `instance_refresh` that does the same after a change of the template.

Start with the test environment, then with one group in production, then all. Compare errors and response times of old and new servers.

### Measuring the age

The only number that matters is how old the images of **running** servers are. A new image that nobody uses protects nobody.

```python
from datetime import date

TODAY = date(2026, 6, 1)
built = {"shop-41": date(2026, 5, 20), "shop-38": date(2026, 3, 2),
         "mail-12": date(2026, 4, 28)}
servers = {"web-1": "shop-41", "web-2": "shop-38",
           "mail-1": "mail-12", "old-1": "unknown-7"}

for server, image in sorted(servers.items()):
    if image not in built:
        print(server, "image is not in our list")
        continue
    age = (TODAY - built[image]).days
    if age > 30:
        print(server, f"{age} days old, replace it")
```

Output:
```text
mail-1 34 days old, replace it
old-1 image is not in our list
web-2 91 days old, replace it
```

`old-1` is the most interesting line: a server from an image that nobody knows.

### Deprecation and deletion

Each image costs storage and is a risk if somebody starts it. The builder can set a date after which it no longer appears in searches:

```hcl
  deprecate_at = timeadd(timestamp(), "2160h")
```

2160 hours are 90 days. A **deprecated** image still works for those who know its ID. To stop new servers completely, disable or delete it.

Before you delete an image, check four places: running servers, launch templates, Auto Scaling groups, and other accounts that it was shared with. An image can be deleted while servers run from it. They go on, but the group cannot start new ones. On AWS, deleting the image does not delete the snapshots behind it, unless you ask for it, so remove them too. Keep the last two or three approved versions for the way back.

### Accounts

In larger companies, one account builds images and shares them with the others. The advantage: only one place needs the rights, and other accounts accept images only from this owner. Encrypted images need a key that the other accounts may use. When you delete an image, you cannot see all users in other accounts, so announce it with a date.

### Records

A registry service such as HCP Packer, or a simple table, answers four questions: which image is this, from which commit, on which base, and who approved it? Without a registry, put all of it into tags. The commit is the most useful one:

```bash
packer build -var "commit=$(git rev-parse HEAD)" .
```

### Exercise

A critical hole in a system library becomes public at 10:00. You have a base image, eight application images and 120 servers. Write your plan for the day.

### Solution

1. Check with the software lists or a scan which images contain the library.
2. Start the build of the base with the fixed package, and test it. Verify the version of the package in the test.
3. Start the eight builds on the new base in parallel, each with its boot test.
4. Roll out: first test, then the services that are reachable from the internet, then the rest, each in groups.
5. Until a service is done, reduce the risk, for example with a rule in the firewall.
6. In the evening, list all running servers with image IDs, and prove that no old one is left. Mark the old images as not usable.

If the chain takes too long, install the package on running servers directly as a first help, and replace them afterwards.

### Key points

- Build on a schedule, also without a change of your own.
- Only the images of running servers count, so measure their age.
- Replace servers in groups with health checks and a way back.
- Deprecate first and delete later, together with the snapshots.
- Tag each image with commit, base and version.

### Questions

Question: Why do you rebuild an image when nothing in your repository changed?
Answer: The packages in it get security updates, which reach your servers only with a new image. A regular build also shows early when a dependency has disappeared. The new image must go through the same tests.

Question: How do you roll a new image out to an Auto Scaling group?
Answer: I create a new version of the launch template with the image ID and start an instance refresh. It replaces servers in groups and waits until the new ones are healthy. A minimum of healthy servers and an automatic rollback limit the damage.

Question: What do you check before you delete old images?
Answer: That no running server, launch template or group uses them, and that no other account depends on them. I keep the last versions for a rollback and delete the snapshots together with the image.

## Project: a web image from the first script to the rollout
You build an image for a small web service on AWS, with tests and a pipeline. The same scripts run first in a container, so that you find errors quickly. Nothing in the image depends on the environment.

```text
image/
  plugins.pkr.hcl
  variables.pkr.hcl
  sources.pkr.hcl
  build.pkr.hcl
  scripts/10-system.sh  20-app.sh  80-check.sh  90-clean.sh
  files/shop.service    files/nginx.conf
  test/boot.sh
```

### Step 1: sources

```hcl
locals {
  name = "shop-${var.app_version}-${substr(var.commit, 0, 7)}"
}

data "amazon-ami" "base" {
  region      = var.region
  owners      = [var.image_account]
  most_recent = true
  filters     = { name = "base-debian-13-*", "tag:state" = "approved" }
}

source "amazon-ebs" "shop" {
  region               = var.region
  instance_type        = "t3.small"
  source_ami           = data.amazon-ami.base.id
  ami_name             = "${local.name}-${var.build_number}"
  subnet_id            = var.subnet_id
  iam_instance_profile = "packer-build"
  ssh_username         = "admin"
  ssh_interface        = "session_manager"
  encrypt_boot         = true
  imds_support         = "v2.0"
  tags = {
    service = "shop"
    version = var.app_version
    commit  = var.commit
    base    = data.amazon-ami.base.id
    state   = "untested"
  }
  run_tags = { purpose = "packer-build" }
}

source "docker" "shop" {
  image  = "debian:13"
  commit = true
}
```

### Step 2: the build

```hcl
build {
  name    = "shop"
  sources = ["source.amazon-ebs.shop", "source.docker.shop"]

  provisioner "shell" {
    only   = ["docker.shop"]
    inline = ["apt-get update", "apt-get install -y sudo systemd curl"]
  }
  provisioner "shell" {
    except = ["docker.shop"]
    inline = ["cloud-init status --wait"]
  }
  provisioner "file" {
    source      = "files"
    destination = "/tmp"
  }
  provisioner "shell" {
    environment_vars = [
      "APP_VERSION=${var.app_version}", "APP_SHA256=${var.app_sha256}",
    ]
    execute_command = "chmod +x {{ .Path }}; sudo env {{ .Vars }} {{ .Path }}"
    scripts = [
      "scripts/10-system.sh", "scripts/20-app.sh", "scripts/80-check.sh",
    ]
  }
  provisioner "shell" {
    except          = ["docker.shop"]
    execute_command = "chmod +x {{ .Path }}; sudo {{ .Path }}"
    script          = "scripts/90-clean.sh"
  }
  post-processor "manifest" {
    output = "manifest.json"
  }
}
```

### Step 3: the application

```bash
#!/usr/bin/env bash
# scripts/20-app.sh
set -euo pipefail
FILE="shop-${APP_VERSION}.tar.gz"
curl -fsSLo "/tmp/$FILE" "https://files.example.com/$FILE"
echo "$APP_SHA256  /tmp/$FILE" | sha256sum --check
useradd --system --home-dir /opt/shop --shell /usr/sbin/nologin shop
mkdir -p /opt/shop
tar xzf "/tmp/$FILE" -C /opt/shop
chown -R root:root /opt/shop
install -m 0644 /tmp/files/shop.service /etc/systemd/system/
install -m 0644 /tmp/files/nginx.conf /etc/nginx/nginx.conf
systemctl enable shop nginx
rm -rf "/tmp/$FILE" /tmp/files
```

The files belong to `root`, so a hole in the application cannot change its own code. The unit file runs the service as `shop` and reads its settings at the start:

```ini
[Unit]
Description=Shop web service
Wants=network-online.target
After=network-online.target

[Service]
User=shop
EnvironmentFile=/run/shop/env
ExecStartPre=+/opt/shop/bin/load-settings
ExecStart=/opt/shop/bin/shop
Restart=on-failure
RuntimeDirectory=shop

[Install]
WantedBy=multi-user.target
```

There is a mistake hidden here: systemd reads `EnvironmentFile` before each command, also before the first `ExecStartPre`. If the file does not exist yet, the service fails. A dash in front of the path, `EnvironmentFile=-/run/shop/env`, allows the missing file. systemd reads it again for `ExecStart`, when it exists. The plus sign runs that one command as root. Only a boot test finds such an error.

### Step 4: the check in the build

```bash
#!/usr/bin/env bash
# scripts/80-check.sh
set -euo pipefail
nginx -t
systemctl is-enabled shop nginx
test "$(/opt/shop/bin/shop --version)" = "$APP_VERSION"
if find / -xdev \( -path '*/.aws/credentials' -o -name '*.pem' \
  -path '/home/*' \) | grep .; then
  echo "found files with keys"; exit 1
fi
```

### Step 5: the pipeline

```bash
# on each pull request
packer init . && packer fmt -check . && packer validate .
shellcheck scripts/*.sh test/*.sh
packer build -only='shop.docker.*' -var-file=test.pkrvars.hcl .

# after the merge
packer build -only='shop.amazon-ebs.*' -var "commit=$COMMIT" \
  -var "build_number=$BUILD" -var-file=prod.pkrvars.hcl .
IMAGE=$(jq -r '.last_run_uuid as $run | .builds[]
  | select(.packer_run_uuid == $run) | .artifact_id | split(":")[1]' \
  manifest.json)
test/boot.sh "$IMAGE"
aws ec2 create-tags --resources "$IMAGE" --tags Key=state,Value=approved
```

`boot.sh` is the script from the lesson about tests. Then the pipeline opens a change in the Terraform repository with the new image ID. A person approves it, and the group replaces its servers.

### Step 6: try the failures

Give a wrong checksum: the build must stop and leave no image. Remove `systemctl enable`: the check must fail. Give start data without an environment: the boot test must fail, and the image stays "untested".

### Exercise

The pipeline takes 14 minutes. Measurements: 6 minutes for system packages, 3 for the start and stop of the machine, 1 for the application, 4 for the boot test. What do you move, and what do you gain?

### Solution

Move the system packages (`10-system.sh`) into the weekly base image. The build of a release then takes about 8 minutes. The start and stop of the machine cannot be avoided. The boot test should not be cut, because it is the only proof that servers work. If developers wait for feedback, the container build in the pull request already gives it in about a minute. A release rarely needs less.

### Key points

- The container source checks scripts quickly, and the cloud build follows after the merge.
- The image starts as untested and is approved only after a boot test.
- The checksum, the check script and the search for keys stop bad builds.
- Slow and stable parts belong in the base image.

### Questions

Question: Walk me through your image pipeline.
Answer: On a pull request, I check format, templates and scripts and build a container from the same scripts. After the merge, Packer builds the cloud image on the newest approved base and tags it as untested. A test server from it must answer. Then it is marked as approved, and a reviewed change brings its ID to production.

Question: Why are the files of the application owned by root and not by the service user?
Answer: The service only needs to read them. If an attacker takes over the process, they cannot change the program or its unit file. Folders where the service must write are separate and small.

Question: Why does the pipeline open a change with a fixed image ID instead of using the newest image?
Answer: The ID in Git shows which image runs, who approved it and when. Going back is a revert. With a search for the newest image, any other change could bring a new image to production by surprise.
