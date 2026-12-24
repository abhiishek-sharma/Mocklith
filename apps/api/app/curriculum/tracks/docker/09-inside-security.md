---
title: How containers work inside, and how to secure them
level: advanced
---

## Namespaces and cgroups by hand
In the first lesson you read that a container is a process with a limited view. Now you will see how the kernel does this. When you have built a container with a few shell commands, many questions about limits, networks and security answer themselves.

### Namespaces: what a process can see

A **namespace** gives a process its own copy of one kind of system resource. Every process belongs to one namespace of each kind. Normal programs all share the first ones, and a container gets new ones.

| Namespace | Separates | Effect in a container |
|---|---|---|
| pid | process numbers | the main process has number 1 |
| net | interfaces, ports, routes | its own `eth0` and its own port 80 |
| mnt | mounted file systems | its own root directory |
| uts | the host name | its own host name |
| ipc | shared memory, message queues | no contact with those of others |
| user | user and group numbers | root inside can be nobody outside |
| cgroup | the view of the control groups | sees itself as the top |

The clock and the kernel itself are not separated in this way. If a container could set the time, it would change it for the whole host, so Docker forbids it.

On Linux, `/proc/<pid>/ns` shows the namespaces of a process as links with a number. Two processes with the same number share the namespace:

```bash
sudo ls -l /proc/1/ns/net
PID=$(docker inspect -f '{{.State.Pid}}' web)
sudo ls -l /proc/$PID/ns/net
ps -o pid,user,cmd -p "$PID"
```

The last line shows the main process of the container from the point of view of the host. It is a normal process with a normal number, and an administrator can see it and even kill it. Only the container cannot see the host.

### A container without Docker

`unshare` starts a program in new namespaces. You need a directory with the files of a small system. Docker can export one:

```bash
mkdir rootfs
docker export "$(docker create alpine)" | tar -x -C rootfs
sudo unshare --pid --fork --mount --uts --ipc --net \
  chroot rootfs /bin/sh -c '
    mount -t proc proc /proc
    hostname box
    hostname
    ps
    ip addr'
```

`unshare` creates the namespaces, and `chroot` makes `rootfs` the root directory. Inside, `hostname` prints `box`, and the host keeps its name. `ps` shows only the shell with number 1 and itself. `ip addr` shows a single interface `lo` that is down, because the new network namespace is empty. Docker does the same, and then adds a virtual cable to a bridge. It also uses `pivot_root` in place of `chroot`, since a process with root rights can break out of a plain `chroot`.

`nsenter` goes the other way and enters existing namespaces. This is how `docker exec` works in principle:

```bash
sudo nsenter --target "$PID" --net ss -ltn
```

The program `ss` comes from the host, but it sees the network of the container. This helps with images that have no tools.

### Cgroups: how much a process can use

Namespaces limit the view, but a process could still eat all memory. **Control groups**, or cgroups, count and limit resources for a group of processes. The kernel offers them as a file system under `/sys/fs/cgroup`. Creating a group means creating a directory, and setting a limit means writing to a file.

```bash
sudo mkdir /sys/fs/cgroup/demo
echo 100M | sudo tee /sys/fs/cgroup/demo/memory.max
echo "50000 100000" | sudo tee /sys/fs/cgroup/demo/cpu.max
echo $$ | sudo tee /sys/fs/cgroup/demo/cgroup.procs
```

The current shell and everything it starts are now limited to 100 megabytes and half a processor. The two numbers in `cpu.max` are the allowed time and the period in microseconds, so 50 of every 100 milliseconds. `docker run --memory 100m --cpus 0.5` writes the same values. These file names belong to version 2 of cgroups, which all current distributions use.

Inside a container you can read your own numbers:

| File | Content |
|---|---|
| `memory.max`, `memory.current` | limit and current use |
| `memory.events` | counts `oom_kill` |
| `cpu.max` | time and period |
| `cpu.stat` | `nr_throttled` counts the periods in which the group was slowed down |
| `pids.max` | the largest number of processes |

If a service is slow at a low average CPU use, look at `nr_throttled`. A growing number shows that short peaks hit the limit.

### Exercise

Two containers should share a network, so that one reaches the other at `localhost`. Which namespace must they share, which Docker option does this, and what follows for their ports?

### Solution

They must share the network namespace: `docker run --network container:api helper`. Both then have the same interfaces, the same address and the same `localhost`. They cannot both listen on the same port, because there is only one set of ports now. A Kubernetes pod is built in exactly this way.

### Key points

- Namespaces decide what a process sees, and cgroups decide how much it may use.
- The processes of a container are visible on the host as normal processes.
- `unshare` creates namespaces, `nsenter` enters existing ones.
- Limits are numbers in files under `/sys/fs/cgroup`.

### Questions

Question: Which kernel features make a container?
Answer: Namespaces give the processes their own view of process numbers, network, mounts, host name, IPC and users. Cgroups limit memory, CPU and the number of processes. A layered file system supplies the files, and capabilities, seccomp and security modules restrict what the processes may do.

Question: Can you see the processes of a container on the host?
Answer: Yes. They are normal processes with other numbers than inside the container, and ps on the host shows them. The isolation works in one direction only: the container cannot see the processes of the host.

Question: How does docker exec work under the hood?
Answer: It starts a new process that joins the namespaces and the cgroup of the running container. So the process sees the same files, network and processes as the main one. The tool nsenter does something similar by hand.

Question: A service is slow, but its average CPU use is only 40 percent of the limit. How can the limit still be the cause?
Answer: The limit applies to periods of 100 milliseconds. A short peak can use up the time of a period, and the process then waits for the next one. The average hides this. The counter nr_throttled in cpu.stat shows how often it happens.

## Overlay files, OCI and the path from docker run to a process
You type `docker run`, and a moment later a process runs. Between the two lie several programs, two standards and a special file system. Knowing them helps you to understand error messages, and to see why an image from Docker also runs in Kubernetes, where no Docker is installed.

### The overlay file system

You know that layers are placed on top of each other. The kernel feature for this is **overlayfs**. You give it lower directories, which are only read, and one upper directory for changes. You can try it:

```bash
mkdir lower upper work merged
echo "from the image" > lower/a.txt
echo "old" > lower/b.txt
sudo mount -t overlay overlay \
  -o lowerdir=lower,upperdir=upper,workdir=work merged
echo "changed" | sudo tee merged/b.txt
sudo rm merged/a.txt
ls -l upper lower
```

`merged` shows the combined view. `lower` still holds both files unchanged. `upper` now holds `b.txt` with the new content, and `a.txt` as a special device file with the numbers `0, 0`. This is the **whiteout**, the marker that hides a deleted file. The directory `work` is needed by the kernel for its own purposes.

This explains the cost of the first write. To change one byte of a 2 GB file from a lower layer, the kernel first copies the whole file up. So databases belong in volumes, which bypass the overlay.

### Content that is named by its checksum

An image in a registry is a set of files that are found by their digest. The manifest lists them:

```json
{
  "schemaVersion": 2,
  "mediaType": "application/vnd.oci.image.manifest.v1+json",
  "config": { "digest": "sha256:5f1c...", "size": 7023 },
  "layers": [
    { "digest": "sha256:a803...", "size": 28204865 },
    { "digest": "sha256:c1d9...", "size": 1183 }
  ]
}
```

The digest of the image is the checksum of this very text. So it covers everything below. If a single byte in one layer changes, the digest of the layer changes, then the manifest, and then its digest. This is easy to see in a few lines:

```python
import hashlib
import json


def digest(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


def image_digest(layers):
    manifest = {"layers": [digest(layer) for layer in layers]}
    return digest(json.dumps(manifest).encode())


base, app = b"debian files", b"print('v1')"
one = image_digest([base, app])
two = image_digest([base, b"print('v2')"])
again = image_digest([base, app])
print(one == again, one == two)
print(one[:19])
```

Output:
```text
True False
sha256:28fa1f116c71
```

That is why a digest can be trusted. Whoever delivers the image, a mirror or a cache, the client computes the checksums and notices any change.

### Two standards

The **Open Container Initiative**, OCI, defines the formats. The image specification describes manifest, configuration and layers. The runtime specification describes how to start a container from a directory with files and a file `config.json`. A third describes the interface of registries. Because of these standards, you can build with one tool, store in any registry and run with another tool.

### The programs in the chain

```text
docker            command line
  -> dockerd      API, networks, volumes, builds
    -> containerd    images, layers, life of containers
      -> containerd-shim   one per container, stays
        -> runc       creates namespaces and cgroups, starts, ends
          -> your process
```

- **containerd** manages images and running containers. Kubernetes uses it directly, without `dockerd`.
- **runc** is a small program that does the real work with the kernel. It reads `config.json`, creates namespaces and cgroups, sets the restrictions, starts your process and ends.
- The **shim** stays as the parent of your process. It holds the output streams and reports the exit code. Thanks to it, `containerd` can be restarted without ending your containers.

For `dockerd` itself, the setting `"live-restore": true` in `daemon.json` keeps the containers running while the daemon restarts, for example during an update. Without it, they are stopped.

Errors often name the program that failed. `OCI runtime create failed: runc create failed: ... exec: "app": executable file not found` means that everything up to runc worked, and the program could not be started.

### Other runtimes

Instead of runc, others can be used. gVisor puts a second kernel, written as a normal program, between the container and the host. Kata Containers starts a small virtual machine per container. Both isolate better and cost some speed. They are used for running code from strangers.

```bash
docker info --format '{{.Driver}} {{.DefaultRuntime}} {{.CgroupVersion}}'
docker run --runtime runsc --rm alpine dmesg
```

The first command shows the storage driver, the default runtime and the version of cgroups. The second uses gVisor, if it was installed and registered.

### Exercise

Somebody says: "Kubernetes removed Docker, so our images from `docker build` will stop working." Answer in a few sentences.

### Solution

The images continue to work. `docker build` produces images in the OCI format, or in Docker's older format, which is nearly the same and is supported everywhere. Kubernetes removed only the part that talked to `dockerd` to start containers. It now talks directly to containerd or another runtime, which reads the same images. Only things that depend on `dockerd` on the nodes stop working, for example pods that mount its socket.

### Key points

- Overlayfs combines read-only lower directories with one upper directory for changes.
- The digest of an image covers its configuration and all layers.
- The chain is docker, dockerd, containerd, shim, runc, and then your process.
- OCI standards make images and runtimes exchangeable.

### Questions

Question: What is the difference between containerd and runc?
Answer: containerd is a long-running service that manages images, layers and the life of containers. runc is a small program that is called to create one container: it sets up namespaces and cgroups from a configuration file, starts the process and ends.

Question: What is a whiteout?
Answer: A marker in an upper layer that hides a file of a lower layer. Layers cannot be changed, so a deletion is recorded in this way. The file is no longer visible, but it still exists and takes space in the layer below.

Question: Why can Kubernetes run images that were built with Docker, without Docker being installed?
Answer: Images follow the OCI image specification. Kubernetes talks to a runtime such as containerd, which reads this format and starts containers through runc. Docker uses the same parts, and only its own daemon is not needed.

Question: Why is a change to a large file from the image slow the first time?
Answer: The overlay file system must first copy the whole file from the read-only layer to the writable one, even if only one byte changes. Later writes go to the copy. Data that is written often belongs in a volume, which does not use the overlay.

## Hardening containers
Someday a library in your application will have a hole, and an attacker will be able to run commands in the container. The question is what they can do then. Each restriction in this lesson takes something away from them, and most cost you only one line.

### What an attacker looks for

The kernel is shared, so the way out leads through a kernel bug, a careless setting or something you mounted. By default Docker already protects quite well: it removes most special rights of root and filters dangerous system calls. The worst holes are made by users who switch this protection off.

### A normal user

If the process runs as root in the container, it is number 0, and this is the same number as root on the host. When it finds a way out, or when it writes into a bind mount, it acts as root. So set a user in the Dockerfile, or at the start:

```bash
docker run --user 10001:10001 shop-api
docker run --rm shop-api id
```

### Capabilities

Linux splits the power of root into parts, called **capabilities**. Docker gives a container about fourteen of them, for example `CHOWN` and `NET_BIND_SERVICE`, and keeps back the dangerous ones, such as `SYS_ADMIN`. Most applications need none at all.

```bash
docker run --cap-drop ALL shop-api
docker run --cap-drop ALL --cap-add NET_BIND_SERVICE proxy
```

Drop all, start the program, and add back only what a failure proves to be necessary.

### No new rights, no writes

`--security-opt no-new-privileges` prevents a process from gaining rights through a program with the setuid bit, such as `sudo`. `--read-only` makes the root file system unchangeable, so an attacker cannot store a tool there or change your code. Give the program the few writable places it needs:

```yaml
services:
  api:
    image: registry.example.com/shop-api:2.4.1
    user: "10001:10001"
    read_only: true
    tmpfs:
      - /tmp:size=64m
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
    mem_limit: 512m
    pids_limit: 200
```

This block is a good standard for any service. `pids_limit` stops a **fork bomb**, a program that starts copies of itself without end.

### Seccomp and security modules

**Seccomp** filters system calls. The default profile of Docker blocks several dozen that containers do not need, such as loading kernel modules. Leave it on. People sometimes write `seccomp=unconfined` because a debugger or an old program fails. Then use an own profile that allows only the missing call. AppArmor (on Ubuntu and Debian) and SELinux (on Fedora and Red Hat) add rules about files. They help even against a process with root rights. Leave them on too.

### Never do this

| Setting | What it means |
|---|---|
| `--privileged` | all capabilities, all devices, no filters; such a container is practically root on the host |
| `-v /:/host` | full access to the disk of the host |
| `-v /var/run/docker.sock:...` | control over Docker, so over the host |
| `--pid host`, `--network host` | sees and reaches the processes or the network of the host |
| `--cap-add SYS_ADMIN` | close to `--privileged` |

If a tool demands `--privileged`, ask what it really needs. Often it is one device (`--device /dev/ttyUSB0`) or one capability.

### Secrets

Do not store a secret in an image, neither in `ENV` nor in a file. At run time, prefer files to variables, as in the lesson on Compose. Restrict what each service gets: the proxy does not need the password of the database.

### The network

Publish only what must be public. Put the database in an internal network. Encrypt connections that leave the host.

### Check what you have

```bash
docker inspect -f '{{.Config.User}} {{.HostConfig.Privileged}}' api
docker inspect -f '{{.HostConfig.CapDrop}} {{.HostConfig.ReadonlyRootfs}}' api
docker exec api grep Cap /proc/1/status
```

An empty user means root. In the last output, the line `CapEff` shows the active capabilities as a number in hexadecimal. All zeros means none.

### Exercise

After adding `read_only: true`, a service fails with `OSError: [Errno 30] Read-only file system: '/app/cache/index.db'`. The file is a cache that can be built again at any time. A colleague wants to remove the setting. What do you do?

### Solution

The error tells you exactly which path needs writing. Because the content may be lost, a tmpfs fits:

```yaml
services:
  api:
    read_only: true
    tmpfs:
      - /tmp
      - /app/cache:uid=10001,size=128m
```

If the cache were expensive to build, use a named volume. The rest of the file system stays protected. The error was useful, because now you know all places where the program writes.

### Key points

- Run as a normal user, drop all capabilities, forbid new rights and make the root file system read-only.
- Leave seccomp and AppArmor or SELinux switched on.
- `--privileged` and the Docker socket give control over the host.
- Give each service only the secrets, networks and mounts that it needs.

### Questions

Question: How would you harden a container for production?
Answer: Run as a numeric user without root rights, drop all capabilities, set no-new-privileges, make the root file system read-only with a tmpfs for temporary files, and set limits for memory, CPU and processes. Use a small, current base image, publish only needed ports, and keep the default seccomp profile.

Question: What does --privileged do?
Answer: It gives the container all capabilities and access to all devices, and switches off seccomp and other filters. The container can, for example, mount the disk of the host. It offers practically no isolation, so avoid it and grant the single device or capability that is needed.

Question: What is a Linux capability?
Answer: A part of the rights of root that can be given or taken separately, for example the right to change the owner of files or to configure the network. Docker leaves containers a small set by default. Dropping all of them removes many ways of attack.

Question: Root in a container is limited anyway. Why should you still not use it?
Answer: Without user namespaces, it is the same user number as root on the host. If an attacker finds a hole in the kernel, or the container has a bind mount, they act as root there. A normal user makes the same hole much harder to use.

## Rootless Docker, user namespaces and the Docker socket
Two facts limit the security of a standard installation. The daemon runs as root, and whoever can talk to it controls the machine. This lesson shows what can be done about both.

### Why the socket is so powerful

Many tools want the socket mounted: monitoring, reverse proxies that configure themselves, build agents. Look at what is possible with it:

```bash
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock docker:cli \
  docker run --rm -v /:/host alpine cat /host/etc/shadow
```

The outer container has no special rights. It only talks to the daemon and asks for a second container that mounts the disk of the host. Then it reads the password hashes of the host. Mounting the socket read-only with `:ro` does not help, because that protects the file and not the requests that go through it.

Better ways:

- For a tool that only reads, put a proxy between that allows only certain requests, such as listing containers. There are ready images for this.
- For builds in a pipeline, use a separate BuildKit service or a build tool that needs no daemon, such as Buildah.
- For remote access, use SSH: `docker context create prod --docker host=ssh://deploy@server.example.com`. Never open the TCP port 2375. It has no login, and scanners find such machines within hours. If TCP is necessary, use port 2376 with TLS and client certificates.

### User namespaces

A **user namespace** gives a container its own range of user numbers. Number 0 inside corresponds to a high number outside, for example 231072. The process is root in its container and a nobody on the host.

You switch it on for the daemon in `/etc/docker/daemon.json`:

```json
{
  "userns-remap": "default"
}
```

Docker creates a user `dockremap` and takes its range from the files `/etc/subuid` and `/etc/subgid`:

```text
dockremap:231072:65536
```

The user inside is added to the start of the range. This is simple arithmetic:

```python
START, SIZE = 231072, 65536


def on_host(uid_in_container):
    if not 0 <= uid_in_container < SIZE:
        raise ValueError("no such user in this namespace")
    return START + uid_in_container


print("root ->", on_host(0))
print("app  ->", on_host(10001))
```

Output:
```text
root -> 231072
app  -> 241073
```

There is a price. Bind mounts must belong to these high numbers. Some options, such as `--network host`, need an exception. And existing images and containers seem to disappear after the change, because Docker uses another directory for each range. So decide this when you set up the server.

### Rootless mode

With **rootless mode**, the daemon itself runs as a normal user, together with all containers. Even a hole in the daemon gives an attacker only the rights of this user.

```bash
sudo apt-get install -y uidmap
dockerd-rootless-setuptool.sh install
systemctl --user enable --now docker
sudo loginctl enable-linger "$USER"
docker context use rootless
```

The socket is now in the directory of the user, at `$XDG_RUNTIME_DIR/docker.sock`. `enable-linger` lets the daemon run although the user is not logged in.

| Point | Standard | `userns-remap` | Rootless |
|---|---|---|---|
| Daemon runs as | root | root | normal user |
| root in the container is on the host | root | a high number | your user |
| Ports below 1024 | yes | yes | only with an extra setting |
| Network | fast | fast | goes through a helper process, a bit slower |
| Effort | none | bind mounts | some limits, setup per user |

In rootless mode, resource limits need cgroups version 2 and systemd. The address of the client is not always visible to the container, which matters for logs of a web server.

### Podman

**Podman** is another tool with nearly the same commands. It has no daemon: `podman run` starts the container directly as a child process, without root rights as a rule. It reads the same images and Dockerfiles. On Red Hat systems it is the standard. For a job interview it is enough to know the difference: no central daemon, rootless by design, and pods as a concept similar to Kubernetes.

### Exercise

A company has one build server with 20 developers in the group `docker`. The security team finds this unacceptable. Name the risk in one sentence, and give two designs that solve it.

### Solution

Each of the 20 can read and change every file on the server, including those of the others and the credentials for the registry, since the group is as powerful as root. First design: rootless Docker for each developer. Everybody has their own daemon, their own images and only their own rights. Second: nobody builds on the server directly. A pipeline runs each build in a fresh virtual machine that is thrown away afterwards, and only the pipeline has the credentials to push.

### Key points

- Access to the Docker socket is the same as root on the host, even when it is mounted read-only.
- Never open port 2375, and use SSH contexts for remote access.
- `userns-remap` maps root in a container to a harmless number on the host.
- Rootless mode runs the daemon without root rights, with a few limits.

### Questions

Question: Why is it dangerous to mount /var/run/docker.sock into a container?
Answer: The container can then give any command to the daemon, which usually runs as root. It can start another container that mounts the disk of the host and read or change everything. Mounting the socket read-only does not prevent this.

Question: What is the difference between rootless mode and running a container with --user?
Answer: With --user, the process in the container is a normal user, but the daemon still runs as root. In rootless mode the daemon and all containers run without root rights on the host, so even a flaw in the daemon or the runtime gives no root access. Both can be combined.

Question: What does a user namespace do for containers?
Answer: It maps the user numbers inside to other numbers outside. Root in the container becomes an unprivileged number on the host. If the process breaks out, it has hardly any rights there.

Question: How do you manage Docker on a remote server safely?
Answer: With a context that uses SSH, so the access is protected by SSH keys, and nothing new is opened. The TCP port of the daemon without TLS must never be reachable, because it accepts commands without any login.

## Trusting images: scanning, pinning and signing
Your own code is perhaps one percent of an image. The rest comes from distributions, language packages and base images made by others. This lesson is about knowing what is inside, noticing when a part has a known hole, and making sure that the image in production is the one you built.

### Where images come from

On Docker Hub, anybody can publish. There are copies of popular images with hidden extras, and names that differ by one letter. Prefer three sources: official images, images from verified publishers, and images that your company built. Many companies keep a mirror with approved base images and let servers pull only from there.

### Scanning

A **scanner** lists all packages in an image and compares their versions with databases of known vulnerabilities, each of which has a number of the form CVE-year-number.

```bash
trivy image --severity HIGH,CRITICAL shop-api:2.4.1
docker scout cves shop-api:2.4.1
grype shop-api:2.4.1
```

These are three common tools. The first result is often a shock with hundreds of lines. Work through it in this order:

1. **Update the base.** A new build with `--pull --no-cache` removes most of them.
2. **Make the image smaller.** What is not there has no holes. This is the strongest argument for multi-stage builds and slim bases.
3. **Look at the rest.** Is there a fixed version? Is the function used at all? Can an attacker reach it?
4. **Write down exceptions** with a reason and an end date.

In the pipeline, let the build fail only for serious findings that have a fix, for example with `trivy image --exit-code 1 --ignore-unfixed --severity CRITICAL`. If it fails for everything, people switch the check off. Scan images in the registry every day too. An image that was clean at its release can have a known hole a week later, without any change.

Scanners know packages. They do not find mistakes in your own code or wrong settings.

### Pinning and updating

Pinning means naming the exact version. With a digest, the build uses the same base every time:

```dockerfile
FROM python:3.13-slim@sha256:3d1f...
```

(The digest is shortened.) This protects against a tag that was moved, on purpose or by an attacker. But a pinned base gets no security fixes. So pinning makes sense only together with a tool that proposes updates, such as Renovate or Dependabot. It opens a change with the new digest, your tests run, and you merge. The same is true for lock files.

> A pinned version that nobody updates is more dangerous than a moving tag. Pin and automate, or do not pin.

### SBOM and provenance

A **software bill of materials**, SBOM, is a list of all parts in an image. When a hole in some library is in the news, you want to answer "which of our 80 images contain it?" in a minute, and not in a week. BuildKit can create the list, and also a **provenance** record that says from which source and with which steps the image was built:

```bash
docker buildx build --sbom=true --provenance=mode=max \
  -t registry.example.com/shop-api:2.4.1 --push .
docker buildx imagetools inspect registry.example.com/shop-api:2.4.1 \
  --format '{{json .SBOM}}'
```

Both are stored in the registry beside the image. Note that `mode=max` also records build arguments. That is one more reason never to put a secret there.

### Signing

A signature proves that an image comes from your pipeline and was not changed. A common tool is **cosign**:

```bash
cosign sign --key cosign.key registry.example.com/shop-api@sha256:7be1...
cosign verify --key cosign.pub registry.example.com/shop-api@sha256:7be1...
```

You sign the digest and not the tag, since a tag can move. A signature is useful only if somebody checks it. In Kubernetes, an admission controller can refuse unsigned images. With plain Docker, the deployment script runs `cosign verify` before it starts the container. Modern pipelines can sign without a stored key: the identity of the pipeline takes its place.

### Exercise

A scanner reports a critical hole in `openssl` in your image `shop-api:2.4.1`. The Dockerfile starts with `FROM debian:trixie-slim`, and `openssl` is not mentioned anywhere. What do you do, step by step?

### Solution

The library comes with the base image or as a dependency of a package. First, check whether a fixed version exists, which the scanner shows. Then build again with `docker build --pull --no-cache`, so that the new base and new packages are used, scan the result, run the tests and release it as `2.4.2`. If the base image is not updated yet, add `RUN apt-get update && apt-get upgrade -y` for the moment. Afterwards, ask why the weekly rebuild did not catch it, and set one up if there is none.

### Key points

- Use trusted sources, and scan in the pipeline and in the registry.
- Rebuilding with a current base fixes most findings.
- Pin versions only together with automatic updates.
- An SBOM tells you what is inside, and a signature tells you where it comes from.

### Questions

Question: A scan shows 300 vulnerabilities in your image. How do you deal with that?
Answer: First rebuild with the current base image, which fixes most of them, and move to a smaller base so that fewer packages are present. Then I sort the rest by severity, by whether a fix exists and by whether the code is reachable. Exceptions are written down with a reason and an end date.

Question: What is the advantage of pinning a base image by digest, and what is the danger?
Answer: The build is repeatable, and nobody can change the base unnoticed by moving a tag. The danger is that security fixes no longer arrive. So a tool must propose new digests regularly, and tests must check them.

Question: What is an SBOM good for?
Answer: It lists all packages and versions in an image. When a new vulnerability becomes known, you can search the lists of all images and know at once which ones are affected, without scanning or guessing.

Question: Why is an image that passed the scan at release time scanned again every day?
Answer: The image does not change, but the knowledge does. New vulnerabilities are published daily for versions that looked fine before. A regular scan of the images in use shows when an old release needs a rebuild.
