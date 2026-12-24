---
title: Going further
level: intermediate
---

## Rootless containers and user ids
Podman can run fully as a normal user. A user namespace makes this possible: it maps user ids inside the container to other ids outside. Root inside the container is your own unprivileged user on the host, and other ids inside map to a range reserved for you in `/etc/subuid`. If a process breaks out, it has only your rights, not those of root. The mapping also explains a common surprise: a file written by user 1000 inside the container may belong to a strange number such as 100999 on the host. Rootless containers cannot normally listen on ports under 1024, so publish a higher port.

```bash
podman unshare cat /proc/self/uid_map
podman run --rm docker.io/library/alpine:3 id
podman unshare ls -ln ./data
```

### Key points

- It has the rights of the normal user who started the container, because root inside is mapped to that user.

### Questions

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

### Key points

- The second one fails, because containers in a pod share one network and a port can be used only once there.

### Questions

Question: Two containers in one Podman pod both try to listen on port 80. What happens, and why?
Answer: The second one fails, because containers in a pod share one network and a port can be used only once there. Change one port or put the containers in different pods.
