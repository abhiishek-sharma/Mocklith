---
title: The basics
level: basic
---

## Containers without a daemon
A container is a normal process that the kernel separates from the others. With Docker, the command you type talks to a background service, the daemon, which starts and owns the containers. That service usually runs as root. Podman has no such central service. The command starts the container itself, with a small helper process that watches it. So there is no single program whose crash or restart affects all containers, and no powerful socket that gives root rights to anyone who can reach it. The trap is to expect the daemon's extras: nothing starts your containers again after a reboot unless you set that up, normally with systemd.

```bash
podman run --name web --detach --publish 8080:80 docker.io/library/nginx:stable
podman ps
podman logs web
podman stop web
```

### Key points

- There is no root service with a socket that every user of the tool can control.

### Questions

Question: What is one security benefit of running containers without a central daemon?
Answer: There is no root service with a socket that every user of the tool can control. A user starts containers with their own rights, so a mistake or attack does not give root access through the daemon.

## Same images, mostly the same commands
Docker and Podman both follow the open container standards, so they run the same images from the same registries. Most commands are the same too, and `podman build` reads a Dockerfile, which Podman also calls a Containerfile. Some teams even use `alias docker=podman`. There are differences to know. Use full image names, with the registry in front, because a short name may mean different things on different computers. Tools that talk to the Docker socket need Podman's compatible socket, which you switch on. On macOS and Windows, Linux containers need a small virtual machine, and `podman machine` manages it.

```bash
podman build --tag shop:dev .
podman run --rm shop:dev
systemctl --user enable --now podman.socket
```

### Key points

- Both follow the same open standards for the image format and for running containers.

### Questions

Question: Why can Podman run an image that was built with Docker?
Answer: Both follow the same open standards for the image format and for running containers. The image is only layers of files plus settings, and it does not depend on the tool that built it.
