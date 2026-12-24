---
title: Images for production
level: advanced
---

## Bake into the image or configure at the start
Every setting needs a place: inside the image, or in a step when the server starts. **Baking** means to put it into the image. A wrong decision here costs you later. Either each small change needs a new image, or servers fail to start in an emergency.

### Two extremes

If everything is baked, a server starts fast and needs nothing from outside. But an image with the address of the test database cannot run in production, so you would build a second image that nobody tested.

If everything is configured at the start, one image fits all. But the start takes ten minutes and depends on package servers, on the network and on the versions of that day. During a sudden rise in traffic, that is the worst moment to find out that a mirror is down.

### The dividing line

| Into the image | At the start |
|---|---|
| operating system and updates | name of the environment |
| packages and runtimes | addresses of other systems |
| agents for logs and metrics | secrets, read from a secret store |
| the application in one version | joining a cluster |
| hardening | size settings that depend on the machine |

A short rule: what is **the same everywhere** belongs into the image. What **differs between environments** comes at the start. Secrets never go into an image.

The start step should be small. A service in the image reads the environment and writes one file:

```bash
#!/usr/bin/env bash
set -euo pipefail
prefix="/shop/${ENVIRONMENT}"
aws ssm get-parameters-by-path --path "$prefix" --with-decryption \
  --query 'Parameters[].[Name,Value]' --output text |
  while IFS=$'\t' read -r name value; do
    printf '%s=%s\n' "$(basename "$name")" "$value"
  done > /run/shop.env
chmod 0600 /run/shop.env
```

`/run` is in memory, so the values disappear when the server stops. `ENVIRONMENT` comes from the start data of the server, called user data.

### Layers of images

One template that does everything takes long, because Packer has no cache. So teams build in layers:

1. The **base image**: system, updates, hardening, agents. Built each week by the platform team.
2. The **runtime image**: the base plus Java or Python and a user for applications. Optional.
3. The **application image**: the version of the application. Built at each release, in a few minutes.

An upper layer starts from the approved image below. When the base gets a security update, all upper images must be built again. Nothing does that by itself. This small program finds what is old:

```python
images = {
    "base-7": {"base": None, "service": "base"},
    "base-8": {"base": None, "service": "base"},
    "java-3": {"base": "base-7", "service": "java"},
    "shop-41": {"base": "java-3", "service": "shop"},
    "mail-12": {"base": "base-8", "service": "mail"},
}
newest = {"base": "base-8", "java": "java-3"}


def outdated(name):
    base = images[name]["base"]
    if base is None:
        return []
    service = images[base]["service"]
    here = [] if newest[service] == base else [f"{base} -> {newest[service]}"]
    return here + outdated(base)


for name in ("java-3", "shop-41", "mail-12"):
    print(name, outdated(name) or "is current")
```

Output:
```text
java-3 ['base-7 -> base-8']
shop-41 ['base-7 -> base-8']
mail-12 is current
```

`shop-41` uses the newest Java image, but that one is built on an old base. So look through the whole chain. The tag `base_image` on each image makes this possible.

### How long may a start take?

Measure the time from "the group wants a new server" to "it answers requests". If traffic doubles in five minutes and a server needs eight, you must keep more servers in reserve. Baking the application often shortens the start from minutes to well below one minute.

### When baking is too much

For containers, the host image changes seldom and the application comes from the registry. You may load large container images into the host image in advance, so that they start faster. For databases on their own servers, an image is good for the first start, but updates need a careful process, because the data stays.

### Exercise

A team bakes `DB_HOST=prod-db.example.com` into the image and builds a second image for test. Name two risks, and describe a better way.

### Solution

First, the image that runs in production was never tested, because the test ran on another one. Second, somebody can start a test server from the production image, and it writes into the production database.

Better: one image without any address. The server gets `ENVIRONMENT=test` or `prod` at its start and reads the address from the parameter store of its own account. If the setting is missing, the service must refuse to start. A default such as `prod` would be dangerous.

### Key points

- What is equal everywhere goes into the image, and what differs comes at the start.
- The start step should be short and should not install software.
- Layers of images keep builds fast, but each layer must be rebuilt after a change below it.
- Never bake secrets or addresses of an environment.

### Questions

Question: Which things belong into an image, and which do not?
Answer: The system, packages, agents and the application version belong into it, since they are equal everywhere and slow to install. The environment name, addresses and secrets are read at the start. So the same tested image runs in test and in production.

Question: Servers install their software at each start. What is the risk?
Answer: The start is slow and depends on package servers and the network. It can fail just when more capacity is needed. Versions can also differ between servers that started on different days. Baking the software into the image solves this.

Question: What does a layered image strategy look like?
Answer: A platform team publishes a hardened base image. Application teams build their images on the newest approved base. Each image has a tag with its base, so that all affected images can be found and rebuilt when the base gets a security fix.

## Testing images
Packer reports success when all scripts ended without an error. It does not know whether the web server starts, whether the port answers, or whether the machine comes up after a reboot. An image needs tests before anybody uses it.

### Three moments to test

| Moment | Finds | Cost |
|---|---|---|
| before the build | errors in templates and scripts | seconds |
| inside the build, last step | missing packages, wrong settings | seconds |
| after the build, on a fresh server | errors at start, missing services, wrong first configuration | minutes |

Before the build, run `packer fmt -check .`, `packer validate .` and `shellcheck scripts/*.sh`. ShellCheck finds errors in shell scripts.

### Tests inside the build

A last provisioner checks the content. If it fails, no image is saved.

```hcl
  provisioner "shell" {
    inline = [
      "set -eux",
      "sudo nginx -t",
      "systemctl is-enabled nginx shop",
      "test \"$(/opt/shop/bin/shop --version)\" = \"${var.app_version}\"",
      "id shop",
    ]
  }
```

For more checks, use a tool that reads a list, such as Goss or Chef InSpec. A Goss file describes the expected state:

```yaml
package:
  nginx:
    installed: true
service:
  shop:
    enabled: true
file:
  /etc/shop:
    exists: true
    owner: root
    mode: "0750"
user:
  shop:
    exists: true
    shell: /usr/sbin/nologin
```

Do not test what the script did line by line. Test what users of the image need: the service starts, the version is right, dangerous things are absent.

### The boot test

The machine in the build is not a fresh server. Services may run there because the installation started them, and not because they start by themselves. Only a new server from the saved image shows the truth.

```bash
set -euo pipefail
ID=$(aws ec2 run-instances --image-id "$IMAGE" \
  --instance-type t3.small --subnet-id "$TEST_SUBNET" \
  --iam-instance-profile Name=image-test \
  --user-data file://test-user-data.sh \
  --query 'Instances[0].InstanceId' --output text)
trap 'aws ec2 terminate-instances --instance-ids "$ID"' EXIT

aws ec2 wait instance-status-ok --instance-ids "$ID"
IP=$(aws ec2 describe-instances --instance-ids "$ID" --output text \
  --query 'Reservations[0].Instances[0].PrivateIpAddress')
curl --fail --retry 20 --retry-delay 3 --retry-all-errors \
  "http://$IP/health"
```

`trap` deletes the server in every case. Test with the real start data, since a mistake there also stops servers. A restart of the test server with a second check finds services that work only the first time.

### Approval

A new image has the state "untested". After the boot test, the pipeline marks it:

```bash
aws ec2 create-tags --resources "$IMAGE" \
  --tags Key=state,Value=approved
```

Rights decide what this is worth. Only the test job may set the tag, and production may start only images with it. In AWS, a policy can allow `ec2:RunInstances` only for images with a certain tag or owner. Another setting, called "Allowed AMIs", limits an account to images of trusted publishers.

### Which tests are too much?

An image test does not repeat the tests of the application. It answers a narrow question: does a server from this image start and do its basic work? Five to fifteen checks are normally enough. If the test takes longer than the build, people will skip it.

### Exercise

The tests inside the build are green. In the boot test, `curl` gets no answer, and on the server `systemctl status shop` says "inactive (dead)", "disabled". What was forgotten, and why was it not found in the build? Improve both tests.

### Solution

The script started the service with `systemctl start shop` but did not run `systemctl enable shop`. In the build, the service was running, so a check with `systemctl is-active` was green. After the start of a new server, nobody starts it. Add `enable` to the script, and in the build test use `systemctl is-enabled shop`. The boot test did its job. It can print `systemctl --failed` and the last log lines before it deletes the server, so that the reason is in the pipeline log.

### Key points

- A green build proves only that the scripts ended without an error.
- Test the content in the last provisioner, and the start on a fresh server.
- A service that runs in the build may still be missing after a boot.
- Mark images as approved after the test, and let production use only those.

### Questions

Question: Why is a test on a fresh server necessary when all tests in the build passed?
Answer: The build machine was started from the base image and changed while it ran. A fresh server goes through a real boot with new keys, a new address and its own start data. Services that are not enabled, or settings of the old machine, show up only there.

Question: How do you prevent untested images from reaching production?
Answer: The build only creates the image. A separate job tests it and sets a tag or writes the ID to the approved list. Production reads only from there, and rights ensure that only this job can approve.

Question: What would you check in an image test?
Answer: That the expected version is installed, services are enabled and configurations are valid. On a fresh server, that the health address answers, also after a restart. And that unwanted things are absent, such as default users, open ports or leftover keys.

## Clean, hardened and secret-free images
Everything on the build machine ends up in the image: a token in a file, the shell history, SSH keys, log files. Everybody who may start a server from the image can read them. And a weakness in the image is copied to hundreds of servers.

### Keep secrets out

The best secret is one that never enters the machine.

- Give the temporary server a role (`iam_instance_profile`), so that it can load private packages without a password.
- If a token is needed, pass it as an environment variable of one provisioner, and do not write it to a file.
- Download on your side with `shell-local`, and copy only the result into the machine.

Deleting a file at the end is weaker than never writing it. On a disk, deleted data can often be recovered, because deleting only frees the place.

### The last script

```bash
#!/usr/bin/env bash
set -euo pipefail

apt-get clean
rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/*

cloud-init clean --logs --machine-id
rm -f /etc/ssh/ssh_host_*

find /root /home -name authorized_keys -delete
find /root /home -name '.bash_history' -delete
journalctl --rotate
journalctl --vacuum-time=1s
```

Three of these have a special reason:

- **SSH host keys** prove the identity of a server. If they are in the image, all servers have the same ones. Whoever takes one server can then imitate the others. cloud-init makes new ones at the first start. Without cloud-init, you need another service that does it.
- **The machine ID** should be different on each server. Logs and some network services use it. An empty file means that a new one is made at the first boot.
- **cloud-init** remembers that it already ran. Without the cleanup, some first steps would not run on the new server.

`authorized_keys` contains the temporary key of Packer. If you delete it, Packer's open connection goes on, but a new one would fail. So this must be the last step.

### Hardening

Hardening means to remove what an attacker could use:

- Install updates, and remove packages that nobody needs, such as compilers.
- No login with a password, no root login over SSH. Or no SSH at all, if you use a session service.
- Services run as users without rights.
- A firewall that allows only the needed ports.
- Automatic updates: decide on purpose. With servers that live for days, regular new images are enough. For servers that live for months, switch them on.

There are public lists with rules, such as the CIS Benchmarks, and Ansible roles that apply them. Test with a real application, because strict rules can break it.

### Settings of the image itself

```hcl
source "amazon-ebs" "shop" {
  # ...
  encrypt_boot = true
  kms_key_id   = "alias/images"
  imds_support = "v2.0"

  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }
}
```

`encrypt_boot` encrypts the disk. `imds_support = "v2.0"` makes servers from this image demand a session token for the metadata service, which makes it much harder to steal the credentials of their role. `metadata_options` sets the same for the temporary server. Never make an image public to share it with one other account. Use `ami_users`.

### Scan and record

Scan the finished image for known weaknesses. AWS Inspector can scan running servers, so the boot test is a good moment. Tools such as Trivy can scan a file system inside the build. Decide which findings stop the build. "Critical, with an available fix" is a good beginning.

Also create a list of the installed software, called an **SBOM**. When a new hole is published, you search the lists instead of a hundred servers.

### Windows

On Windows, **Sysprep** has the role of the cleanup. It removes the identity of the machine, so that each copy gets its own. On AWS, the installed launch agent runs it. The password for WinRM must not stay in the image, and the port for WinRM should be closed again in the last step.

### Exercise

A check of an old image finds `/home/admin/.aws/credentials` with a working key. The image was shared with two accounts. What are your steps?

### Solution

1. Disable the key at once, and look in the audit log for its use from unknown places.
2. Remove the sharing, and mark the image as not usable, so that nobody starts new servers from it.
3. Find running servers from it by the image ID, and replace them. The file is on their disks too.
4. Build a new image in which the build machine uses a role. Add a test that looks for files with keys: `! find / -xdev -path '*/.aws/credentials' | grep .`
5. Delete the old image with its snapshots.

Deleting the file and building again is not enough, because the key is known to others.

### Key points

- Everything that is on the disk at the end is in the image.
- Avoid secrets with roles, and do not rely on deleting files.
- SSH host keys and the machine ID must be new on each server.
- Encrypt images, share them with named accounts, and require the newer metadata version.
- Scan each image, and keep a list of its software.

### Questions

Question: Why must SSH host keys not be in an image?
Answer: All servers would have the same keys. If one server is taken over, the attacker can pretend to be any other, and clients see no warning. The keys are deleted in the last step, and each server makes its own at the first start.

Question: How do you use a private package source in a build without leaving a password in the image?
Answer: The temporary server gets a role that may read the source, so there is no password. If a token is unavoidable, I pass it as an environment variable to one step and do not write it to disk. A test at the end looks for credential files.

Question: What does generalizing an image mean?
Answer: Removing everything that belongs to one machine: identifiers, keys, host names, logs and the memory of cloud-init. On Windows, Sysprep does it. After that, each server from the image gets its own identity at the first start.

## Inside a build, and images from an installation disk
So far, somebody else made the base image. Sometimes there is none: for your own data center, for a special system, or because a rule says that you must start from the official installation disk. Packer can press the keys for you.

### What happens inside

Packer consists of a core and plugins, which are separate programs. For each source, the core starts the plugin and calls it over a local connection.

1. Read all files, evaluate variables and data sources.
2. For each source: prepare, check settings, create temporary resources.
3. Start the machine and wait until the communicator connects.
4. Run the provisioners in order.
5. Stop the machine, and create the artifact.
6. Delete the temporary resources, also after an error.
7. Run the post-processors.

Step 6 runs also when you press Ctrl+C once. A second Ctrl+C ends Packer at once, and resources can remain.

For AWS there are several builders. `amazon-ebs` starts a server from an AMI. `amazon-chroot` runs on an existing server and works on an attached disk without starting a new machine, which is faster but more difficult. `amazon-ebssurrogate` builds a new system disk from zero.

### An installation from an ISO file

**QEMU** is a free program for virtual machines. Its plugin can start a machine from an installation disk:

```hcl
source "qemu" "debian" {
  iso_url          = var.iso_url
  iso_checksum     = "file:${var.checksum_url}"
  disk_size        = "10G"
  format           = "qcow2"
  accelerator      = "kvm"
  headless         = true
  memory           = 2048
  http_directory   = "http"
  boot_wait        = "5s"
  boot_command = [
    "<esc><wait>",
    "auto url=http://{{ .HTTPIP }}:{{ .HTTPPort }}/preseed.cfg",
    "<enter>",
  ]
  ssh_username     = "build"
  ssh_password     = var.build_password
  ssh_timeout      = "30m"
  shutdown_command = "sudo shutdown -P now"
  output_directory = "out/debian"
}
```

- `iso_checksum` proves that the download is complete and unchanged. Never set it to `none`.
- `http_directory` starts a small web server for the time of the build. The installer loads its answers from there.
- `boot_command` types on the keyboard of the machine. `<esc>`, `<enter>` and `<wait>` are special keys.
- The file with answers has a different name for each system: **preseed** for Debian, **autoinstall** for Ubuntu Server, **Kickstart** for Red Hat systems, and `Autounattend.xml` for Windows.
- `ssh_timeout` must be longer than the whole installation, because SSH answers only after it.

The answers create the user `build` with a password and install the SSH server. Then the provisioners run as usual. The last script removes this user or its password.

### Faster: start from a cloud image

Many distributions publish a finished disk for clouds. Then you skip the installation:

```hcl
  disk_image = true
  iso_url    = var.cloud_image_url
  cd_label   = "cidata"
  cd_files   = ["cloud/user-data", "cloud/meta-data"]
```

cloud-init in the image reads its settings from a small disk with the label `cidata`. The file `user-data` creates the user for the build. A build takes two minutes instead of twenty.

### When the keyboard does not work

Builds with `boot_command` break in one way: Packer types too early, or the menu looks different in a new version. Set `headless = false`, watch the screen, and make `boot_wait` longer. In a pipeline, use a VNC client to see the screen, whose port stands in the output.

`accelerator = "kvm"` needs hardware support for virtual machines. Many build servers are virtual machines themselves and do not offer it. Then QEMU emulates the processor in software, which is many times slower. Use a build server that allows it.

### Where to use the result

The disk file `qcow2` runs with KVM and OpenStack. For VMware, Proxmox and Hyper-V, there are own plugins that talk to those systems directly. A disk can also be converted with `qemu-img convert`.

### Exercise

A QEMU build waits for 30 minutes and ends with "Timeout waiting for SSH". The screen shows the installer with a question about the keyboard. What is wrong?

### Solution

The installer does not have an answer for this question, so it waits for a person, and SSH never starts. Either the file with answers was not loaded, or it lacks an entry. First check the output of Packer for a request to its web server. If there is none, the address in `boot_command` is wrong, or it was typed too early. If the file was loaded, add the missing answer for the keyboard. A longer `ssh_timeout` would only make you wait longer.

### Key points

- The core drives plugins, and temporary resources are cleaned up also after errors.
- For an ISO, Packer types the boot command, and a file with answers controls the installer.
- The checksum of the ISO is a must.
- Starting from a cloud image with cloud-init is much faster than an installation.
- SSH timeouts in ISO builds often mean that the installer waits for an answer.

### Questions

Question: How does Packer install an operating system from an ISO without a person?
Answer: It starts a virtual machine with the ISO and types a boot command that points the installer to a file with answers. Packer serves this file with a small web server. The installer creates a user with SSH, and then Packer connects and runs the provisioners.

Question: Why would you start from a cloud image and not from an ISO?
Answer: The system is already installed, so the build is much shorter and has fewer fragile steps. An ISO is needed when no trusted disk image exists, or when partitions and encryption must be set during the installation.

Question: What happens to temporary resources if you interrupt a build?
Answer: With one Ctrl+C, Packer stops and cleans up. If the process is killed hard or loses its credentials, servers, keys and security groups may remain. Tags on temporary resources help to find and delete them.
