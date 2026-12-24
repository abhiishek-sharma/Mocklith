---
title: Services, internals and trust
level: advanced
---

## Quadlet: containers as systemd services
A server restarts at night after an update. In the morning, no container runs, because nobody started them. Long `podman run` commands in a script are no solution either: a script does not restart, has no order and no status. **Quadlet** is the part of Podman that turns a small text file into a systemd service.

### A first file

For a normal user, files are in `~/.config/containers/systemd/`. For root, they are in `/etc/containers/systemd/`.

```ini
# ~/.config/containers/systemd/web.container
[Unit]
Description=Shop web server

[Container]
Image=docker.io/library/nginx:1.28
ContainerName=web
PublishPort=8080:80
Volume=%h/site:/usr/share/nginx/html:ro,Z

[Service]
Restart=always

[Install]
WantedBy=default.target
```

```bash
systemctl --user daemon-reload
systemctl --user start web
systemctl --user status web
journalctl --user --unit web --follow
```

The file `web.container` becomes the service `web.service`. The part `[Container]` belongs to Quadlet, and the others are normal systemd. `%h` stands for the home directory. At `daemon-reload`, a **generator** reads the files and writes real units into a temporary place. Therefore you do not edit those units, and `systemctl enable` does not work on them. The lines in `[Install]` have this effect directly: after the next boot, the service starts.

### What the generator does

It translates each key to an option of `podman run`. A simple model:

```python
FLAGS = {"PublishPort": "--publish", "Volume": "--volume",
         "Environment": "--env", "Network": "--network",
         "Secret": "--secret", "ContainerName": "--name"}

unit = """
Image=docker.io/library/nginx:1.28
ContainerName=web
PublishPort=8080:80
Network=shop.network
Volume=pages.volume:/usr/share/nginx/html
"""

args, image = [], ""
for line in unit.strip().splitlines():
    key, value = line.split("=", 1)
    if key == "Image":
        image = value
        continue
    for ending in (".network", ".volume"):
        head, dot, tail = value.partition(ending)
        if dot:
            value = f"systemd-{head}{tail}"
    args += [FLAGS[key], value]
print("podman run --rm", *args[:4])
print(" ", *args[4:], image)
```

Output:
```text
podman run --rm --name web --publish 8080:80
  --network systemd-shop --volume systemd-pages:/usr/share/nginx/html docker.io/library/nginx:1.28
```

Two things are visible here. The container is deleted at the stop, so data belongs in volumes. And references to other Quadlet files get the prefix `systemd-`. Without `ContainerName`, the container also has this prefix.

### Networks, volumes and order

`shop.network` can be a file with only one line, `[Network]`, and `pages.volume` one with `[Volume]`. If a container refers to them, they are created first.

```ini
# api.container
[Unit]
Requires=db.service
After=db.service

[Container]
Image=registry.example.com/shop-api:1.4.2
Network=shop.network
Secret=shop-db-password
HealthCmd=/app/healthcheck
HealthOnFailure=kill

[Service]
Restart=always
TimeoutStartSec=300

[Install]
WantedBy=default.target
```

`Requires` with `After` starts the database first. Alone, this waits only until the container of the database runs. With `Notify=healthy` in `db.container`, systemd counts the database as started when its health check succeeds.

`TimeoutStartSec` matters at the first start. If the image must be downloaded, 90 seconds are often not enough, and systemd stops the work in the middle.

| File ending | Creates |
|---|---|
| `.container` | a container |
| `.volume`, `.network` | volume, network |
| `.pod` | a pod, and containers join with `Pod=shop.pod` |
| `.kube` | what `podman kube play` starts from a YAML file |
| `.image` | an image, downloaded in advance |
| `.build` | an image, built from a Containerfile |

Options without a key of their own go into `PodmanArgs=`. The older command `podman generate systemd` still exists but is deprecated, so do not begin with it.

### Lingering

systemd starts the services of a user at the login and stops them when the last session ends. On a server, this is wrong. Switch on **lingering**:

```bash
sudo loginctl enable-linger shop
```

Now the services of the user `shop` start at boot and stay after the logout.

### When the service does not appear

"Unit web.service not found" after the reload means that the generator refused the file. Ask it:

```bash
/usr/lib/systemd/system-generators/podman-system-generator \
  --user --dryrun
```

It prints the finished units or the error, for example a misspelled key. Newer Podman versions also have `podman quadlet list`.

### Exercise

Write the files for a cache: image `docker.io/valkey/valkey:8`, data in a volume at `/data`, reachable only for containers in the network `shop`, start at boot.

### Solution

```ini
# cache.volume
[Volume]
```

```ini
# cache.container
[Unit]
Description=Cache of the shop

[Container]
Image=docker.io/valkey/valkey:8
ContainerName=cache
Network=shop.network
Volume=cache.volume:/data

[Service]
Restart=always

[Install]
WantedBy=default.target
```

There is no `PublishPort`, so only containers in the network reach it, under the name `cache`. The file `shop.network` with the line `[Network]` must exist too.

### Key points

- Quadlet turns .container and similar files into systemd services at daemon-reload.
- The [Install] section works directly, and systemctl enable is not used.
- Lingering keeps the services of a user running without a login.
- Notify=healthy lets dependent services wait for a working one.
- The generator with dryrun shows errors in the files.

### Questions

Question: What is Quadlet, and why is it better than a script with podman run?
Answer: It is a systemd generator that makes services from short declarative files. systemd then gives start at boot, restarts, dependencies, status and logs. The file describes the wanted service, so it can be kept in Git and copied to other servers.

Question: A rootless service stops when the user logs out. How do you fix it?
Answer: systemd ends the services of a user with the last session. loginctl enable-linger for this user starts them at boot and keeps them running without a login.

Question: You changed a .container file, but nothing happens. What did you forget?
Answer: systemctl --user daemon-reload, so that the generator reads the file again, and then a restart of the service. If the service is missing after the reload, the file has an error, which the generator shows with the dryrun option.

## Updates, rollback and running a server
After the first deployment, daily life begins: new images, full disks, backups, and a night when an update breaks something. This lesson is about keeping a small server healthy.

### Updating by hand

The clear way is a fixed version in the Quadlet file. To update, change `Image=...:1.4.2` to `1.4.3`, reload and restart:

```bash
podman pull registry.example.com/shop-api:1.4.3
sed -i 's/shop-api:1.4.2/shop-api:1.4.3/' \
  ~/.config/containers/systemd/api.container
systemctl --user daemon-reload
systemctl --user restart api
```

Pull first, so that the break is only a few seconds. To go back, write the old version again. The old image is still on the disk. The file in Git tells which version ran when.

There is a short interruption, since the old container stops before the new one starts. If that is not acceptable, run two copies on two ports behind a proxy and update them one after the other.

### Automatic updates

Podman can also look for new images itself. It compares the **digest** of the local image with the one in the registry for the same tag.

```ini
[Container]
Image=registry.example.com/shop-api:1.4
AutoUpdate=registry
```

```bash
podman auto-update --dry-run
systemctl --user enable --now podman-auto-update.timer
```

The timer runs once a day. For each changed image, Podman pulls it and restarts the service. If the restart **fails**, it goes back to the old image. But when does a restart count as failed? Without help, only when the container cannot start at all. With `Notify=healthy` and a health check, the start counts only when the program answers. Without this combination, automatic updates have no safety net.

Rules for the choice of the tag:

| Tag | Effect with automatic updates |
|---|---|
| `1.4.2` | normally none, because such a tag does not move |
| `1.4` | small corrections arrive by themselves |
| `latest` | anything can arrive, also a new major version |

Use automatic updates for small tools and for corrections of images that you trust. Never use them with a database, whose new major version cannot read the old files.

### Disk space

```bash
podman system df
podman image prune --all --filter until=720h
podman container prune
podman volume ls --filter dangling=true
```

Old images fill the disk after some months. The second command deletes images that no container uses and that are older than 30 days. Run it from a timer. Never put `podman volume prune` into a timer. A volume without a container may be the data of a service that is stopped for the moment.

### Logs

Containers under systemd write to the journal of the system. Limit its size with `SystemMaxUse=` in `/etc/systemd/journald.conf`. `podman logs` and `journalctl --user --unit api` show the same lines, and the second also has the messages of systemd.

### Backup

A backup has three parts: the Quadlet files and settings (in Git), the secrets (in a vault), and the data. For a database, use its own tool:

```bash
podman exec db pg_dump --username shop --format custom shop \
  > "shop-$(date +%F).dump"
```

Put this into a service with a timer and copy the file to another machine. Then practice the restore on an empty server. If it takes two hours, better learn that now than during an outage.

### Other machines from your desk

```bash
podman system connection add prod \
  ssh://shop@server.example.com/run/user/1001/podman/podman.sock
podman --connection prod ps
```

This uses SSH and the socket of that user. For several servers, let Ansible copy the Quadlet files. There are ready roles for Podman, and the files are only text.

### Updating Podman and the system

A new kernel needs a reboot. Because everything is a service with lingering, the containers come back. Test this once on purpose with a reboot, before it happens by accident. After an update of Podman itself, containers go on running, since no daemon must restart.

### Exercise

A service has `Image=docker.io/library/postgres:latest` and `AutoUpdate=registry`. One morning it does not start and says "database files are incompatible with server". What happened, why did the automatic rollback perhaps not help, and what is the repair?

### Solution

The tag `latest` moved to a new major version, which cannot read files of the old one. If the unit had no health check with `Notify=healthy`, the start counted as successful, although the process ended shortly after, so nothing went back.

Repair: write the old major version into the file, for example `postgres:17`, remove `AutoUpdate`, reload and start. The data is unchanged, because the new version refused to touch it. Plan the change of the major version later, with a dump and a restore.

### Key points

- A fixed version in the file makes updates and the way back clear.
- Automatic updates compare digests and need a health check to notice a bad version.
- Do not update databases automatically.
- Clean old images by timer, but never volumes.
- Test a reboot and a restore before you need them.

### Questions

Question: How does podman auto-update decide that there is an update?
Answer: It compares the digest of the running image with the digest behind the same tag in the registry. If they differ, it pulls the image and restarts the systemd unit. A tag that never moves therefore never gives an update.

Question: How does Podman roll back a bad automatic update?
Answer: If the restart of the unit fails, it uses the old image again. To make a broken program count as failed, the container needs a health check and the setting Notify=healthy. Otherwise a container that starts but does not work stays in place.

Question: How do you update a rootless service with a way back?
Answer: The image has a fixed version in the Quadlet file, which is in Git. I pull the new image, change the version, reload and restart, and check the health address. To go back, I restore the old line and restart, since the old image is still there.

## Inside Podman: conmon, the runtime and storage
What really happens between `podman run` and a running program? The knowledge helps when a container does not start, and it is a frequent question in interviews.

### The way of a start

1. Podman reads the image name, looks into the local storage, and pulls missing layers.
2. It creates the file system: the image layers with a new writable layer on top.
3. It prepares the network, with pasta, or with netavark for bridges and aardvark-dns for names.
4. It writes a **bundle**: a folder with the file `config.json` that describes the process, its rights, mounts and namespaces, in the format of the OCI.
5. It starts **conmon**, and conmon starts the **runtime**, normally `crun`, or `runc` on some systems.
6. The runtime creates the namespaces and cgroups, sets the rights, and starts your program. Then the runtime ends.
7. conmon stays. It writes the output to the log and waits for the end of the program.

```bash
podman run -d --name sleeper docker.io/library/alpine:3 sleep 600
podman inspect sleeper \
  --format '{{.State.Pid}} {{.State.ConmonPid}} {{.OCIRuntime}}'
pstree -s "$(podman inspect sleeper --format '{{.State.Pid}}')"
```

```text
systemd---systemd---conmon---sleep
```

There is no Podman process in this chain. You can update or even remove the `podman` program while containers run. If conmon is killed, the program usually goes on at first, but Podman no longer gets its output and exit code.

### How it remembers without a daemon

Podman stores its knowledge in a small database and in files. Each command takes a lock, reads and writes. That is why `podman ps` in another terminal sees a new container at once. If a file is stale after a crash, Podman notices at the next command that the process does not exist any more.

### Storage

| What | Rootless | Rootful |
|---|---|---|
| Images, containers, volumes | `~/.local/share/containers/storage` | `/var/lib/containers/storage` |
| Temporary state | `$XDG_RUNTIME_DIR` | `/run/containers` |
| Settings | `~/.config/containers` | `/etc/containers` |

The layers are combined by the overlay file system of the kernel. On old kernels, a normal user may not use it, and the program `fuse-overlayfs` does the work more slowly. `podman info --format '{{.Store.GraphDriverName}}'` shows the driver. If you see `vfs`, every container is a complete copy, which is slow and needs a lot of space. Then install what is missing and run `podman system reset`, which deletes **all** images, containers and volumes.

### The files that change behavior

| File | Sets |
|---|---|
| `containers.conf` | defaults for containers, such as the runtime, logs, network tool |
| `registries.conf` | registries to search, mirrors, blocked registries |
| `storage.conf` | place and driver of the storage |
| `policy.json` | which images are trusted |

The files in `/etc/containers` are for all, and those in the home for one user. Do not change the defaults under `/usr/share/containers`, because an update replaces them.

### Rootless: one more process

The first rootless command creates the user namespace with your numbers. Later commands must join the same one. So a small **pause process** keeps it alive. If you change `/etc/subuid`, the old namespace still has the old map. `podman system migrate` ends the pause process and stops the containers, so that the new map is used.

### Choosing another runtime

Because the runtime is a separate program, you can exchange it. `podman run --runtime krun` starts the container in a tiny virtual machine, if the program is installed. The program inside then has its own kernel, which protects better against holes in the kernel. It costs some memory and time.

### Comparing the parts

| Task | Docker | Podman |
|---|---|---|
| Commands and API | dockerd | podman, or its API service on demand |
| Management of containers | containerd | the libpod library in podman |
| Keeps a container's output | containerd-shim | conmon |
| Creates namespaces | runc | crun or runc |
| Builds | BuildKit | Buildah |

### Exercise

An administrator runs `killall podman` on a server with twelve running containers. What happens to them? Compare with `systemctl stop docker` on a Docker server with standard settings.

### Solution

Nothing happens to the twelve containers. Their parent is conmon, and no Podman process belongs to a running container that was started with `-d`. Only commands that are running at this moment are interrupted. If the API service was active, it ends too, and systemd starts it at the next request.

With Docker, stopping the service stops all containers, unless the option `live-restore` is set. That is the practical meaning of "no daemon".

### Key points

- Podman prepares, conmon supervises, and crun or runc creates the container and ends.
- No Podman process is needed while a container runs.
- Rootless storage is in the home directory and should use overlay, not vfs.
- containers.conf, registries.conf, storage.conf and policy.json control the behavior.
- system migrate renews the user namespace, and system reset deletes everything.

### Questions

Question: What does conmon do?
Answer: It is a small program that watches one container. It holds the output and writes it to the log, keeps the terminal open, waits for the end and records the exit code. Podman itself can end after the start.

Question: What is the role of crun or runc?
Answer: They are OCI runtimes. They read the bundle with config.json, create namespaces and cgroups, set the rights and start the process. Then they end. Because the format is a standard, Podman can use different runtimes.

Question: How can Podman list containers if no service runs all the time?
Answer: It keeps the state in a database and files on the disk, protected by locks. Each command reads them and checks if the processes still exist. So all commands of the same user see the same containers.

## Skopeo, registries and trust in images
An image is a program from somebody else that you run on your server. Before that, you want to know: is it the right one, was it changed on the way, and who made it?

### Looking without downloading

**Skopeo** works with registries directly. It needs no storage for containers and no special rights.

```bash
skopeo inspect docker://docker.io/library/nginx:1.28
skopeo list-tags docker://registry.example.com/shop-api
skopeo inspect --format '{{.Digest}}' \
  docker://registry.example.com/shop-api:1.4.2
```

You see the digest, the date, the layers and the labels in a second, without pulling hundreds of megabytes.

### Copying between places

```bash
skopeo copy --all \
  docker://docker.io/library/nginx:1.28 \
  docker://registry.example.com/mirror/nginx:1.28

skopeo copy docker://registry.example.com/shop-api:1.4.2 \
  oci-archive:shop-api.tar
```

`--all` copies the images for all processor types. The word before the colon is the **transport**: `docker://` is a registry, `oci-archive:` a file, `dir:` a folder, `containers-storage:` the local storage of Podman. With this, a company can keep its own copies of public images. A pipeline can test an image and then copy the **same** image to the production registry, without a new build. For machines without a network, use the file.

### Pinning by digest

A tag can move. A **digest** is the checksum of the image's description, so it always means the same content.

```bash
podman run --rm \
  docker.io/library/alpine@sha256:0123...  # the full 64 characters
```

A small demonstration shows why this is safe:

```python
import hashlib
import json


def digest(manifest):
    text = json.dumps(manifest, sort_keys=True).encode()
    return "sha256:" + hashlib.sha256(text).hexdigest()[:12]


good = {"layers": ["aaa", "bbb"], "config": "c1"}
changed = {"layers": ["aaa", "bbX"], "config": "c1"}
wanted = digest(good)
print(wanted == digest(good), wanted == digest(changed))
```

Output:
```text
True False
```

The description contains the checksums of all layers. If one byte in a layer changes, the digest changes too, and the pull is refused.

### Registries: mirrors and blocks

```toml
# /etc/containers/registries.conf.d/company.conf
unqualified-search-registries = ["registry.example.com"]
short-name-mode = "enforcing"

[[registry]]
location = "docker.io"

[[registry.mirror]]
location = "registry.example.com/mirror"
```

Podman first asks the mirror, then the original. With `blocked = true` in a `[[registry]]` part, nobody can pull from this registry by accident.

### Signatures

A digest says that the content is unchanged. A **signature** also says who made it. The key pair is created once, and the private part is a secret of the pipeline.

```bash
skopeo generate-sigstore-key --output-prefix shop
podman push --sign-by-sigstore-private-key shop.private \
  registry.example.com/shop-api:1.4.2
```

Each server decides with `/etc/containers/policy.json` what it accepts:

```json
{
  "default": [{ "type": "reject" }],
  "transports": {
    "docker": {
      "docker.io/library": [{ "type": "insecureAcceptAnything" }],
      "registry.example.com": [{
        "type": "sigstoreSigned",
        "keyPath": "/etc/pki/containers/shop.pub",
        "signedIdentity": { "type": "matchRepository" }
      }]
    }
  }
}
```

The most exact entry wins. Official images are accepted without a check, images of the own registry only with a valid signature, and everything else is refused. The scary name `insecureAcceptAnything` is honest: no check happens. On most systems, it is the default for all registries.

Podman must also know that signatures are stored in the registry next to the image. A file in `/etc/containers/registries.d/` says so:

```yaml
docker:
  registry.example.com:
    use-sigstore-attachments: true
```

The policy is checked when an image is pulled or copied. An image that is already in the storage is not checked again. A signature also says nothing about quality: a signed image can still have security holes. So scan images as well.

### Exercise

A pipeline builds an image, tests it, builds it **again** for production with another tag, and pushes it. Why is this wrong, and how do you do it with Skopeo?

### Solution

The second build can differ from the first. A base image or a package may have changed in between, so production gets something that nobody tested. Build once, push it as `shop-api:build-812`, and test it. After the approval, copy it: `skopeo copy --all docker://test.example.com/shop-api:build-812 docker://registry.example.com/shop-api:1.4.2`. Then compare the digests of both with `skopeo inspect`. They must be equal.

### Key points

- Skopeo inspects and copies images without running or storing them.
- Build once and copy the tested image.
- A tag can move, and a digest cannot.
- policy.json decides which images are accepted, and the default usually accepts everything.
- A signature proves the origin, not the quality.

### Questions

Question: What is Skopeo used for?
Answer: It reads information about images in a registry and copies images between registries, files and local storage, without a daemon and without pulling them first. Typical uses are mirrors, promotion of a tested image, and transfer to machines without a network.

Question: What is the difference between a digest and a signature?
Answer: A digest is a checksum, so it proves that the content is the expected one. A signature is made with a private key over this digest, so it also proves who approved the image. You need the public key and a policy to check it.

Question: How do you make sure that a server runs only images from your company?
Answer: In policy.json, the default is reject, and only the company registry is allowed, with signatures that match our key. In registries.conf, other registries are blocked. Only the pipeline has the private key.

## Troubleshooting Podman
Most problems belong to a few groups. If you ask the right first question, you find the group in a minute: does the container not start, does it start and end, or does it run and nobody can reach it?

### The first commands

```bash
podman ps --all
podman logs --tail 50 api
podman inspect api --format '{{json .State}}'
podman events --since 10m --stream=false
podman info
systemctl --user status api
```

For services, `journalctl --user --unit api` also shows why systemd stopped or restarted something. `podman --log-level debug run ...` prints each step of Podman itself.

### It does not start

| Message | Cause |
|---|---|
| `short-name ... did not resolve` | write the registry |
| `statfs ...: no such file or directory` | the folder of a bind mount is missing |
| `address already in use` | another program or a forgotten container has the port |
| `rootlessport cannot expose privileged port 80` | port below 1024 without rights |
| `the container name "api" is already in use` | delete the old one, or use `--replace` |
| `potentially insufficient UIDs or GIDs` | no range in `/etc/subuid`, or it is too small |
| `exec format error` | image for another processor type, or a script without its first line |
| `executable file ... not found in $PATH` | wrong command, or a slim image without a shell |

### It starts and ends at once

Look at the exit code with `podman ps --all`. 0 means that the program thinks that it is done. A container lives only as long as its main process. A script that starts a service in the background ends, and the container with it. For 1, read the logs. For 137, check the memory. To look around, start the image with another command:

```bash
podman run --rm -it --entrypoint sh localhost/shop-api:dev
```

### It runs, but nobody reaches it

1. In the container: does the program answer? `podman exec api curl -s http://localhost:8000/health`.
2. Does it listen on all addresses? A program that listens on `127.0.0.1` **inside** the container is not reachable from outside. It must listen on `0.0.0.0`.
3. Is the port published? `podman port api`.
4. On the host: `curl http://localhost:8080`.
5. From outside: then it is the firewall.
6. Between containers: are both in the same network that you created, and is the name right?

The second point is the most common mistake of all.

### Problems of systemd and sessions

"Failed to connect to bus: No medium found" appears when you changed the user with `su` or `sudo -u`. Then there is no real session, and `XDG_RUNTIME_DIR` is missing. Sign in with SSH as this user, or use:

```bash
sudo machinectl shell shop@
```

"A dependency job failed" means that another unit has the error. `systemctl --user --failed` lists them. A service that restarts again and again ends with "Start request repeated too quickly". Correct the reason, then run `systemctl --user reset-failed api` and start it.

### It worked yesterday

What changed? A new image behind the same tag, an update of the system, a full disk, an expired login at the registry, or somebody who changed `subuid`. Check them with `podman events`, `podman image inspect`, `df -h` and `podman login --get-login`.

### Strange states

After a crash or a changed configuration, Podman can show errors with locks or old namespaces. Go from soft to hard:

1. `podman system migrate` renews the namespace. It stops containers.
2. `podman system renumber` repairs the numbers of locks.
3. A reboot clears temporary state.
4. `podman system reset` deletes images, containers **and volumes**. Save your data before.

### Exercise

A container with a Node.js server runs. `podman exec api wget -qO- http://localhost:3000` gives the page. `curl http://localhost:3000` on the host gives "Connection reset by peer". `podman port api` shows `3000/tcp -> 0.0.0.0:3000`. Where is the mistake?

### Solution

The port is published, and Podman accepts the connection. Then it is reset, because in the container nobody accepts it on the outer address. The test with `exec` used `localhost` in the container and worked. So the server listens only on `127.0.0.1` in the container. Set its address to `0.0.0.0`, often through a variable such as `HOST`. This is safe, since the separation is done by the container and by `-p`. If only this machine should reach it, publish `127.0.0.1:3000:3000`.

### Key points

- Ask first: does it not start, does it end, or is it unreachable?
- A program must listen on 0.0.0.0 in the container.
- The container ends with its main process.
- Use machinectl shell or SSH for the services of another user.
- system reset also deletes volumes.

### Questions

Question: A container ends directly after the start with exit code 0. What is the reason?
Answer: Its main process finished. Often the command starts a service in the background and returns, or there is no terminal for a shell. The main process must stay in the foreground, for example with the option of the server that prevents the background mode.

Question: How do you find out why a published port does not answer?
Answer: I go from the inside to the outside. First the program within the container, then its listening address, then podman port, then curl on the host, then the firewall. The step at which it breaks shows the cause.

Question: systemctl --user fails with a bus error after sudo -u shop. Why?
Answer: sudo changes the user but opens no login session, so the variable XDG_RUNTIME_DIR and the user's bus are missing. I sign in with SSH as this user or use machinectl shell, and lingering must be on for a service user.
