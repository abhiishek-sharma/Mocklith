---
title: Podman
group: devops
summary: Run containers without a central daemon and without root, alone, in pods or under systemd.
aliases: Podman Desktop, Buildah, Quadlet
---

# Basic

## Containers without a daemon
A container is a normal process that the kernel separates from the others. With Docker, the command you type talks to a background service, the daemon, which starts and owns the containers. That service usually runs as root. Podman has no such central service. The command starts the container itself, with a small helper process that watches it. So there is no single program whose crash or restart affects all containers, and no powerful socket that gives root rights to anyone who can reach it. The trap is to expect the daemon's extras: nothing starts your containers again after a reboot unless you set that up, normally with systemd.

```bash
podman run --name web --detach --publish 8080:80 docker.io/library/nginx:stable
podman ps
podman logs web
podman stop web
```

Question: What is one security benefit of running containers without a central daemon?
Answer: There is no root service with a socket that every user of the tool can control. A user starts containers with their own rights, so a mistake or attack does not give root access through the daemon.

## Same images, mostly the same commands
Docker and Podman both follow the open container standards, so they run the same images from the same registries. Most commands are the same too, and `podman build` reads a Dockerfile, which Podman also calls a Containerfile. Some teams even use `alias docker=podman`. There are differences to know. Use full image names, with the registry in front, because a short name may mean different things on different computers. Tools that talk to the Docker socket need Podman's compatible socket, which you switch on. On macOS and Windows, Linux containers need a small virtual machine, and `podman machine` manages it.

```bash
podman build --tag shop:dev .
podman run --rm shop:dev
systemctl --user enable --now podman.socket
```

Question: Why can Podman run an image that was built with Docker?
Answer: Both follow the same open standards for the image format and for running containers. The image is only layers of files plus settings, and it does not depend on the tool that built it.

# Intermediate

## Rootless containers and user ids
Podman can run fully as a normal user. A user namespace makes this possible: it maps user ids inside the container to other ids outside. Root inside the container is your own unprivileged user on the host, and other ids inside map to a range reserved for you in `/etc/subuid`. If a process breaks out, it has only your rights, not those of root. The mapping also explains a common surprise: a file written by user 1000 inside the container may belong to a strange number such as 100999 on the host. Rootless containers cannot normally listen on ports under 1024, so publish a higher port.

```bash
podman unshare cat /proc/self/uid_map
podman run --rm docker.io/library/alpine:3 id
podman unshare ls -ln ./data
```

Question: A process runs as root inside a rootless container and escapes to the host. What rights does it have?
Answer: It has the rights of the normal user who started the container, because root inside is mapped to that user. That is still harmful for that user's files, but it is not root on the host.

## Pods share a network
A pod is a group of containers that belong together, the same idea as in Kubernetes. The containers in a pod share one network, so they reach each other on `localhost`, and you publish ports on the pod, not on a single container. This fits a program and its helper, such as a web server and a small proxy. Two containers in the same pod cannot use the same port. Podman can write a Kubernetes YAML file from what is running, and `podman kube play` can start one, which is useful for local tests. It does not support every Kubernetes object, so a good local run is no proof for the real cluster.

```bash
podman pod create --name shop --publish 8080:80
podman run --detach --pod shop --name web docker.io/library/nginx:stable
podman run --detach --pod shop --name cache docker.io/valkey/valkey:8
podman kube generate shop > shop.yaml
```

Question: Two containers in one Podman pod both try to listen on port 80. What happens, and why?
Answer: The second one fails, because containers in a pod share one network and a port can be used only once there. Change one port or put the containers in different pods.

# Advanced

## Running containers as system services
Since there is no daemon, systemd is the natural way to keep containers running on a server. With Quadlet you write a small `.container` file that says which image, ports and volumes you want. After a reload, systemd turns it into a normal service with restarts, start order and logs. This replaces long shell scripts. For a user's own services, files go in `~/.config/containers/systemd/`. Services of a user normally stop at logout, so enable lingering for that user. Podman can also update containers when a new image appears for a tag. Use that only with a health check, and prefer fixed versions for important systems, because an update you did not choose is hard to explain at night.

```ini
# ~/.config/containers/systemd/web.container
[Unit]
Description=Shop web server

[Container]
Image=docker.io/library/nginx:1.28
PublishPort=8080:80
Volume=web-data:/usr/share/nginx/html:ro

[Service]
Restart=always

[Install]
WantedBy=default.target
```

Question: A rootless Podman service runs fine but stops whenever the user logs out. Why, and how do you fix it?
Answer: systemd ends a user's services when the last session of that user closes. Enable lingering with loginctl enable-linger, and the user's services start at boot and keep running.

## Permission denied on a volume
A mounted folder that gives "permission denied" is the most common problem with rootless containers. There are two separate reasons. First, ownership: the process inside has an id that maps to another id on the host, and that id does not own the folder. The `:U` option changes the owner to fit, and `--userns=keep-id` makes your own id the same inside and outside. Second, on systems with SELinux, the kernel also checks a label. Then the owner is right and access still fails. The `:Z` option gives the folder a private label for this container, and `:z` a shared one. Never use `:Z` on a system folder such as `/home` or `/etc`, since it changes the labels that other programs need.

```bash
podman unshare ls -ln ./data
ls -lZ ./data
podman run --rm --userns=keep-id \
  --volume ./data:/data:Z docker.io/library/alpine:3 touch /data/ok
```

Question: The folder's owner is correct, but a container still cannot read it on a system with SELinux. What is missing?
Answer: The SELinux label. The kernel checks it in addition to the normal permissions. Add :Z for a private label or :z for a shared one, but only on folders that belong to the container.
