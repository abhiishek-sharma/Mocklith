---
title: The basics
level: basic
---

## Containers share the host kernel
A virtual machine runs a full operating system with its own kernel on top of virtual hardware. A container is one or more normal processes on the host, kept apart from other processes by the Linux kernel. Containers have no kernel of their own to boot, so they usually start in under a second and use less memory. The trade-off is weaker isolation: a serious kernel bug can affect every container on that host. On macOS and Windows, Docker Desktop runs a small Linux virtual machine for Linux containers to use.

```bash
docker run --rm alpine uname -r
docker run --rm debian uname -r
```

### Key points

- A container is a process on the host's existing kernel, so there is no operating system to boot.

### Questions

Question: Why does a container start much faster than a virtual machine, and what do you give up for that speed?
Answer: A container is a process on the host's existing kernel, so there is no operating system to boot. In exchange the isolation is weaker, because all containers on the host depend on the same kernel.

## Images are templates, containers are runs
An image is a read-only package that holds a file system and the default command. A container is a running, or stopped, instance of an image. You can start many containers from one image, and each gets its own thin writable layer on top. Changes made inside a container go to that layer and disappear when the container is removed. The common mistake is to fix something inside a running container and expect the fix to stay. Change the image and start a new container.

```bash
docker pull nginx
docker run -d --name web1 nginx
docker run -d --name web2 nginx
docker ps
docker rm -f web1 web2
```

### Key points

- The tool was written to that container's own writable layer, which is deleted with the container.

### Questions

Question: You installed a tool inside a running container, then replaced the container and the tool was gone. Why?
Answer: The tool was written to that container's own writable layer, which is deleted with the container. The image never changed, so the tool must be added to the image and a new container started from it.

## Writing a first Dockerfile
A Dockerfile is a text recipe for an image. `FROM` picks the base image, `WORKDIR` sets the folder, `COPY` brings files in, `RUN` executes a command while building, and `CMD` sets the command that runs when a container starts. Many beginners mix up `RUN` and `CMD`. Installing packages belongs in `RUN`, because it should happen once, at build time. Starting the app belongs in `CMD`, because it must happen for each container.

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["python", "app.py"]
```

### Key points

- RUN executes while the image is being built and its result is saved in the image.

### Questions

Question: What is the difference between RUN and CMD in a Dockerfile?
Answer: RUN executes while the image is being built and its result is saved in the image. CMD only records the default command, which runs each time a container starts and can be replaced on the docker run command line.

## Publishing ports and reading logs
A container has its own network, so a server listening inside it is not reachable from outside the host until you publish a port. `-p 8080:80` sends traffic from port 8080 on the host to port 80 in the container. Two traps are common. The app must listen on `0.0.0.0` inside the container, because `127.0.0.1` there means only the container itself. Also, a published port is open on all host interfaces by default, so write `-p 127.0.0.1:8080:80` if only the host should reach it.

```bash
docker run -d --name web -p 127.0.0.1:8080:80 nginx
curl http://127.0.0.1:8080
docker logs --tail 20 web
docker exec -it web sh
```

### Key points

- Inside a container, 127.0.0.1 is the container's own loopback, so forwarded traffic never reaches the app.

### Questions

Question: The app logs say it is listening on 127.0.0.1:3000 and you published port 3000, but the browser cannot connect. What is wrong?
Answer: Inside a container, 127.0.0.1 is the container's own loopback, so forwarded traffic never reaches the app. The app must listen on 0.0.0.0 inside the container.
