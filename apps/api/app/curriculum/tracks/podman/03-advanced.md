---
title: In depth
level: advanced
---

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

### Key points

- systemd ends a user's services when the last session of that user closes.

### Questions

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

### Key points

- The SELinux label.

### Questions

Question: The folder's owner is correct, but a container still cannot read it on a system with SELinux. What is missing?
Answer: The SELinux label. The kernel checks it in addition to the normal permissions. Add :Z for a private label or :z for a shared one, but only on folders that belong to the container.
