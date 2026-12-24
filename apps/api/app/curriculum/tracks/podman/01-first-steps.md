---
title: First steps with Podman
level: basic
---

## Containers without a central service
A **container** is a normal process that the Linux kernel separates from the others. It sees its own files, its own network and its own list of processes. The files come from an **image**, a package that holds a program with everything that it needs. If you know Docker, you know this already. Podman works with the same images and nearly the same commands. What differs is who starts the container.

### One service for everything, or none

With Docker, the command `docker run` only sends a request. A background service, the **daemon**, receives it and creates the container. This service normally runs as root. Three things follow:

- Whoever may talk to the daemon controls the machine, because they can ask it to mount the whole disk into a container.
- All containers depend on one service. Docker has a setting that keeps containers alive during a restart of the daemon, but by default they stop.
- The system's audit log shows the daemon as the one who started a process, and not the person.

**Podman** has no daemon. The command itself prepares the container, starts it, and ends. A very small helper called **conmon** stays for each container. It holds the output, waits for the end and saves the exit code.

```text
Docker:  docker run  -> daemon (root) -> helper -> container
Podman:  podman run  -> conmon -> container
                        (all with the rights of the user)
```

### What this gives you

A normal user can run containers with only their own rights. There is no group that is secretly as powerful as root. Two users on one machine have separate images and containers and cannot see each other's. And because a container belongs to the process tree of the user, tools such as systemd can manage it like any other service.

### What you must do yourself

The daemon also does useful work. It starts containers after a reboot and restarts them after a crash. With Podman, **systemd** does this, the service manager of most Linux systems. It needs a small file for each container, which you learn in the lesson about Quadlet. People who expect a container to come back after a reboot, as with Docker, are surprised at first.

### Two ways to use Podman

| Point | Rootless | Rootful |
|---|---|---|
| Started as | normal user | root, for example with `sudo` |
| Images stored in | home of the user | `/var/lib/containers` |
| Root in the container is on the host | your user | root |
| Ports below 1024 | not by default | yes |
| Typical use | development, most services | special network or device needs |

`podman ps` and `sudo podman ps` show different lists, because they are different users. "My container has disappeared" often has this reason.

### The family

Podman does not do everything alone. **Buildah** builds images, and its code is inside `podman build`. **Skopeo** copies and inspects images between registries. **Podman Desktop** is a graphical program. All follow the open standards of the **OCI** (Open Container Initiative) for images and for running containers, so images from Docker work in Podman and the other way round.

Podman runs containers on one machine. For many machines, you need an orchestrator such as Kubernetes. Docker's own cluster mode, Swarm, does not exist in Podman.

### Exercise

A server has ten developers. All are in the group `docker`, so that they can start containers. The security team asks who can read the file `/etc/shadow`. What is the answer, and what changes with rootless Podman?

### Solution

All ten. Each can start a container that mounts `/` of the host, and inside it they are root, so they can read every file. With rootless Podman, no group is needed. A developer can mount only what they can read anyway, because root in the container is their own user on the host. `/etc/shadow` stays closed.

### Key points

- Podman starts containers directly, without a daemon.
- conmon watches one container and keeps its output and exit code.
- Each user has their own images and containers.
- After a reboot, systemd must start the containers.
- Images follow open standards, so they are the same as for Docker.

### Questions

Question: What is the main difference between Podman and Docker?
Answer: Docker has a central daemon that usually runs as root and owns all containers. Podman has none, and the command starts the container itself with the rights of the user. So there is no powerful socket and no single service that all containers depend on.

Question: Why can Podman run an image that was built with Docker?
Answer: Both follow the OCI standards for images and for running containers. An image consists of layers with files and a configuration, and does not depend on the tool that built it.

Question: You started a container with sudo, and podman ps shows nothing. Why?
Answer: Root and your user have separate storage and separate lists. The container belongs to root, so sudo podman ps shows it. It is best to decide for one way for each service.

Question: What do you lose without a daemon, and how do you replace it?
Answer: Nothing starts containers after a reboot by itself. systemd takes this role, with a unit for each container, usually written as a Quadlet file. It also gives restarts, start order and logs.

## Installing Podman and running your first containers
On Linux, Podman is a normal package. On macOS and Windows, Linux containers need a Linux kernel, so Podman runs them in a small virtual machine.

### Installation

```bash
sudo apt-get install -y podman      # Debian and Ubuntu
sudo dnf install -y podman          # Fedora and Red Hat systems

# macOS and Windows, after installing Podman or Podman Desktop
podman machine init --cpus 4 --memory 4096
podman machine start

podman info
```

`podman info` prints the version, the storage, the network tool and whether you work rootless. Read it first whenever something is strange. Long-term distributions can have an old version, which matters for newer features.

### A first container

```bash
podman run --detach --name web --publish 8080:80 \
  docker.io/library/nginx:stable
curl -s http://localhost:8080 | head -n 4
podman ps
podman logs web
```

- `--detach` (short `-d`) starts it in the background and prints its ID.
- `--name web` gives a name for later commands.
- `--publish 8080:80` (short `-p`) connects port 8080 of your machine with port 80 in the container.
- The last part is the image: registry, path and tag.

### Full image names

Always write the registry. The short name `nginx` is ambiguous. Podman does not simply assume Docker Hub. The file `/etc/containers/registries.conf` can list registries to search. If somebody publishes a harmful `nginx` in the first registry of the list, you would get that one. With a terminal, Podman asks you which one you mean. In a script it stops with an error such as "short-name did not resolve". Some well-known names have a fixed alias, but do not rely on it.

### Everyday commands

| Command | Purpose |
|---|---|
| `podman ps --all` | list containers, also stopped ones |
| `podman exec -it web sh` | open a shell in a running container |
| `podman logs --follow web` | read the output |
| `podman stop web`, `podman start web` | stop and start again |
| `podman rm web` | delete a stopped container |
| `podman run --rm ...` | delete it by itself at the end |
| `podman run --replace --name web ...` | delete an old one with the same name first |
| `podman inspect web` | all details as JSON |
| `podman stats` | memory and processor use |
| `podman cp web:/etc/nginx/nginx.conf .` | copy files |

`--latest` (short `-l`) means "the container that I created last", as in `podman logs -l`. It does not exist in Docker, and not in the remote client on macOS and Windows.

### What `--rm` and stopping mean for your data

A container has a thin writable layer on top of the image. `stop` keeps it. `rm` deletes it, with every file that the program wrote. Data that must live longer belongs in a volume, which has its own lesson.

When you call `podman stop`, the main process gets the signal SIGTERM and has ten seconds to finish. Then SIGKILL ends it. A program that ignores SIGTERM therefore always needs ten seconds to stop. Exit codes follow the shell: a process that was killed by a signal has 128 plus the number of the signal.

```python
import signal

for number in (signal.SIGTERM, signal.SIGKILL, signal.SIGSEGV):
    print(128 + number, number.name)
```

Output:
```text
143 SIGTERM
137 SIGKILL
139 SIGSEGV
```

So 137 in `podman ps --all` means killed, either by the timeout or because it used too much memory. The codes 125, 126 and 127 mean that Podman itself failed, that the command could not be executed, or that it was not found.

### Exercise

Start a PostgreSQL container with the name `db` and a password, open `psql` in it, and print the version. Then remove the container. What happens to a table that you created?

### Solution

```bash
podman run -d --name db -e POSTGRES_PASSWORD=practice \
  docker.io/library/postgres:17
podman exec -it db psql -U postgres -c 'select version()'
podman rm --force db
```

`--force` stops and deletes in one step. The official image declares an anonymous volume for its data, so the files were outside of the writable layer. But `podman rm --volumes` deletes such volumes, and without a name you would hardly find them again. For you, the table is gone. Use a named volume when data matters.

### Key points

- Use full image names with the registry.
- On macOS and Windows, podman machine runs a virtual machine with Linux.
- podman info shows the version, the storage and the mode.
- Exit code 137 means killed, and 125 to 127 are start problems.

### Questions

Question: Why should you write docker.io/library/nginx and not just nginx?
Answer: A short name can exist in several registries, and the search list differs from machine to machine. You could get a wrong or even harmful image. A full name gives the same image everywhere and works in scripts without a question.

Question: Why does Podman need a virtual machine on macOS?
Answer: Linux containers are processes of a Linux kernel, and macOS has another kernel. podman machine starts a small Linux system, and the command on the Mac talks to the Podman inside it.

Question: A container has the exit code 137. What do you check?
Answer: The process was ended by SIGKILL. I check with podman inspect if OOMKilled is true, which means that it passed its memory limit. Otherwise somebody stopped it and it did not react to SIGTERM within ten seconds.

## Building images with Podman and Buildah
Podman builds images from the same file format as Docker. The file can be called `Dockerfile` or `Containerfile`. Without a daemon, a build is a normal process of your user. That is useful in pipelines, where no Docker service is available.

### A build

```dockerfile
FROM docker.io/library/python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
USER 10001
EXPOSE 8000
CMD ["python", "app.py"]
```

```bash
podman build --tag shop:dev .
podman images
podman run --rm -p 8000:8000 shop:dev
```

The image gets the full name `localhost/shop:dev`. The instructions, the layer cache, builds in several stages and `RUN --mount` work as you know them from Docker. The ignore file is `.containerignore` or `.dockerignore`. This lesson looks at the differences.

### The image format

Images can have one of two formats: the OCI format or the older Docker format. Podman writes **OCI** by default. The difference matters in one case: OCI has no place for `HEALTHCHECK`. A build with this instruction prints a warning and ignores it. Either define the check when you run the container, which is better anyway, or build with `--format docker`.

### Buildah: building with commands

**Buildah** is the tool behind `podman build`. It can also build without a Dockerfile, step by step:

```bash
#!/usr/bin/env bash
set -euo pipefail
work=$(buildah from docker.io/library/debian:13-slim)
buildah run "$work" -- apt-get update
buildah run "$work" -- apt-get install -y --no-install-recommends curl
buildah copy "$work" job.sh /usr/local/bin/job.sh
buildah config --user 10001 --entrypoint '["/usr/local/bin/job.sh"]' \
  "$work"
buildah commit "$work" localhost/job:dev
buildah rm "$work"
```

`buildah from` creates a working container. Each command changes it, and `commit` makes an image. You decide when a layer is made: here everything is one layer. The script can use loops, conditions and tools of your machine.

This allows images without a package manager inside. `buildah mount` shows the file system of the working container as a folder, so a tool on the host can write into it. Rootless, this works only within `buildah unshare`, which enters the user namespace.

Use a Containerfile as the normal way, because everybody can read it. Use Buildah scripts for special images, for example a minimal image that starts `FROM scratch`.

### Several processor types

An image name can point to a **manifest list**, which holds one image for each processor type.

```bash
podman build --platform linux/amd64,linux/arm64 \
  --manifest shop:1.4 .
podman manifest inspect shop:1.4
podman manifest push --all shop:1.4 \
  docker://registry.example.com/shop:1.4
```

For a foreign processor type, the machine needs an emulator (the package `qemu-user-static` on many systems), and `RUN` steps are slow. For compiled languages, compile for the other type in a first stage that runs natively, and only copy the result. `podman farm build` can also distribute the work over several machines with the right processors.

### Secrets and builds in pipelines

```bash
podman build --secret id=token,src="$HOME/.token" --tag shop:dev .
```

In the file, `RUN --mount=type=secret,id=token` shows the secret at `/run/secrets/token` for this one step. It never becomes part of a layer.

Inside a container of a pipeline, a build needs to create namespaces itself. Images such as `quay.io/buildah/stable` are prepared for this. If the environment forbids new namespaces, the option `--isolation=chroot` needs fewer rights. Its separation is weaker, so use it only for files that you trust.

### Pushing

```bash
podman login registry.example.com
podman tag shop:dev registry.example.com/shop:1.4.2
podman push registry.example.com/shop:1.4.2
```

Rootless, the login is saved in a file under `$XDG_RUNTIME_DIR` and disappears with the reboot. For services that pull images later, save it with `--authfile` in a lasting place, such as `~/.config/containers/auth.json`.

### Exercise

A colleague moves a project from Docker to Podman. The Dockerfile has `HEALTHCHECK CMD curl -f http://localhost:8000/health`. With Podman, `podman ps` never shows "healthy". Explain this, and give two solutions.

### Solution

Podman built the image in the OCI format, which cannot store the instruction, so it was ignored with a warning. First solution: `podman build --format docker`. Second and better: define the check at the start with `--health-cmd 'curl -f http://localhost:8000/health || exit 1'`, or in the Quadlet file. Then the operator of the service decides about the interval, and the image keeps the standard format.

### Key points

- podman build reads normal Dockerfiles and needs no daemon.
- The default format is OCI, which has no HEALTHCHECK.
- Buildah builds with single commands when a file is not enough.
- A manifest list holds images for several processor types under one name.
- The rootless login is lost at a reboot unless you save it elsewhere.

### Questions

Question: What is the relation between Podman and Buildah?
Answer: podman build uses the code of Buildah. Buildah alone gives finer control: you create a working container, change it with commands and commit it. Podman is for running containers, and Buildah for building images.

Question: Why is a build without a daemon an advantage in a pipeline?
Answer: The build job needs no access to a Docker socket, which would be equal to root on the build machine. Podman or Buildah runs as a normal process, also rootless inside a container that is prepared for it.

Question: How do you use a private token during a build without leaving it in the image?
Answer: I pass it with the secret option and mount it in one RUN step. The file exists only during this step and is in no layer. Arguments or copied files would be visible in the history or in a layer.

## Moving from Docker: commands, socket and Compose
Most commands are equal, so many people begin with `alias docker=podman`. It works for a surprisingly long time. This lesson shows where it stops.

### What is different

| Topic | Docker | Podman |
|---|---|---|
| Short image names | mean Docker Hub | asked or refused |
| Missing folder in a bind mount | is created as root | error |
| Start after a reboot | restart policy | systemd |
| Health checks | run by the daemon | run by systemd timers |
| Default build format | Docker format with BuildKit | OCI |
| Default rights in a container | 14 capabilities | 11 capabilities |
| Clusters | Swarm | none, but Kubernetes YAML |
| Groups of containers | Compose only | pods, and Compose |

The error for a missing folder is helpful. With Docker, a typing mistake in a path gives an empty folder that belongs to root.

**Capabilities** are parts of the power of root. Podman gives fewer of them by default. For example, `NET_RAW` is missing, which some network tools need. If a program fails with "operation not permitted", find out which right it needs, and add this one with `--cap-add`.

### Restart policies

`--restart=always` works while the system runs, because conmon sees the end of the process. After a reboot, nothing starts the container by itself. The package contains the service `podman-restart.service`, which starts all containers with the policy `always`. For real services, Quadlet is better, because it also describes the order and the dependencies.

### Tools that want the Docker socket

Editors, test libraries and Compose talk to an API over a socket. Podman offers a compatible API, which systemd starts only when somebody connects:

```bash
systemctl --user enable --now podman.socket
export DOCKER_HOST="unix://$XDG_RUNTIME_DIR/podman/podman.sock"
curl --unix-socket "$XDG_RUNTIME_DIR/podman/podman.sock" \
  http://localhost/_ping
```

`DOCKER_HOST` tells tools where the socket is. It belongs to your user, so it gives nobody more rights than you have. The socket of root, in contrast, is as dangerous as that of Docker. Some libraries for tests start a helper container that mounts the socket. They need an extra setting for rootless Podman, which their documentation names.

The package `podman-docker` provides a `docker` command that calls Podman, for scripts that you cannot change.

### Compose files

```bash
podman compose up --detach
podman compose ps
podman compose down
```

`podman compose` is only a thin cover. It starts an external program, either `docker-compose` or `podman-compose`, and connects it with the Podman socket. So you must install one of them. `docker-compose` supports the whole format. `podman-compose` is a separate project in Python that calls Podman commands and covers most of it.

A Compose file is fine for development. On a server, think about Quadlet files instead. They do not need another tool, and systemd knows each service.

### A checklist for a project

1. Write full names in `FROM` lines and in Compose files.
2. Create folders for bind mounts before the start. On systems with SELinux, add `:Z`.
3. Replace ports below 1024, or read about them in the lesson on networks.
4. Check who owns files in volumes, because user numbers are shifted in rootless mode.
5. Move health checks out of the Dockerfile.
6. Replace scripts that mount `/var/run/docker.sock`.
7. Test the start after a reboot.

### Moving images and data

```bash
docker save shop:1.4 | podman load
docker run --rm -v shop-data:/from:ro docker.io/library/alpine:3 \
  tar cf - -C /from . > shop-data.tar
podman volume create shop-data
podman volume import shop-data shop-data.tar
```

Both programs have separate storage, so neither sees the images of the other. Stop the application before you export its data, or the copy of a database can be damaged. For databases, a dump is the safer way.

### Exercise

A test suite starts databases in containers through a library. With Podman, it fails: "Could not find a valid Docker environment". Which two steps do you try, and how do you check them?

### Solution

First switch the API on: `systemctl --user enable --now podman.socket`. Then point the library to it with `DOCKER_HOST=unix://$XDG_RUNTIME_DIR/podman/podman.sock`. Check with the `curl` command from this lesson, which must answer `OK`. If it answers and the library still fails, look at its cleanup container. It mounts the socket and may need a setting, or must be switched off for tests.

### Key points

- The commands are nearly equal, but names, missing folders, restarts and formats differ.
- Tools for Docker work through the compatible socket and DOCKER_HOST.
- podman compose needs an external Compose program.
- After a reboot, only systemd starts containers.
- Images and volumes must be exported and imported, since the storage is separate.

### Questions

Question: Can you replace Docker with an alias to podman?
Answer: For most daily commands, yes. Problems appear with tools that need the socket, with Compose, with containers that should start after a reboot, with short image names and with file owners in rootless mode. Each has a solution, but you must test it.

Question: How do you use a Compose file with Podman?
Answer: With podman compose, which calls docker-compose or podman-compose and connects it to the Podman API. I enable the user socket first. For servers, I prefer Quadlet files, because systemd then manages the services directly.

Question: A script fails with Podman because a bind mount folder does not exist. Docker accepted it. Why?
Answer: The Docker daemon creates a missing folder as root. Podman reports an error, since a wrong path is usually a mistake. The script should create the folder with the right owner before it starts the container.
