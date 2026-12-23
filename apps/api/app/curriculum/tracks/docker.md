---
title: Docker
group: devops
summary: Package an application with everything it needs and run it the same way on any machine.
aliases: Docker Engine, Docker Compose, docker-compose, Dockerfile, containerization
---

# Basic

## Containers share the host kernel
A virtual machine runs a full operating system with its own kernel on top of virtual hardware. A container is one or more normal processes on the host, kept apart from other processes by the Linux kernel. Containers have no kernel of their own to boot, so they usually start in under a second and use less memory. The trade-off is weaker isolation: a serious kernel bug can affect every container on that host. On macOS and Windows, Docker Desktop runs a small Linux virtual machine for Linux containers to use.

```bash
docker run --rm alpine uname -r
docker run --rm debian uname -r
```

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

Question: The app logs say it is listening on 127.0.0.1:3000 and you published port 3000, but the browser cannot connect. What is wrong?
Answer: Inside a container, 127.0.0.1 is the container's own loopback, so forwarded traffic never reaches the app. The app must listen on 0.0.0.0 inside the container.

# Intermediate

## Layer order decides build speed
Docker builds an image as a stack of layers and reuses a cached layer when the instruction and its inputs have not changed. Once one step changes, every step after it runs again. So put things that rarely change first and things that change often last. For most apps this means copying only the dependency list, installing dependencies, and copying the source code after that. A `.dockerignore` file also helps, because it keeps items such as `.git` and local build folders out of the build, so they cannot break the cache.

```dockerfile
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
CMD ["node", "server.js"]
```

Question: Why do you copy the dependency list and install packages before you copy the rest of the source code?
Answer: Source code changes often, and a changed step makes every later step run again. With the install step first, a code edit reuses the cached dependencies and only the later steps are rebuilt.

## Volumes and bind mounts
Data that must outlive a container needs a mount. A named volume is storage that Docker manages, and it is the usual choice for a database. A bind mount shows a folder from the host inside the container, which suits local development because edits appear at once. A bind mount depends on the host's paths and file permissions, so it is less portable. Remember that a mount hides whatever the image had at that path. Also, a volume is not a backup: delete the volume and the data is gone.

```bash
docker volume create pgdata
docker run -d --name db -e POSTGRES_PASSWORD=example \
  --mount type=volume,src=pgdata,dst=/var/lib/postgresql \
  postgres:18
docker run --rm --mount type=bind,src="$PWD",dst=/app -w /app node:24-slim node test.js
```

Question: When would you choose a named volume, and when a bind mount?
Answer: Use a named volume for data that must survive container replacement, such as database files, because Docker manages it and it does not depend on host paths. Use a bind mount when the container should see files from the host, such as source code during development.

## Container networks and names
Containers on the same user-defined network can reach each other by container name, because Docker runs a small DNS service for that network. You do not need to publish ports for this traffic. The default `bridge` network does not give you name lookup, which is one reason to create your own. Do not store a container's IP address in configuration, since it can change when the container is replaced. Separate networks also limit who can talk to whom, for example by keeping the database off the network that the public proxy uses.

```bash
docker network create shop
docker run -d --name cache --network shop redis
docker run --rm --network shop redis redis-cli -h cache ping
```

Question: Two containers must talk to each other. Why put them on a user-defined network instead of using IP addresses?
Answer: On a user-defined network Docker resolves container names, so the name keeps working when a container is replaced and gets a new address. It also avoids publishing ports and limits access to containers on that network.

## Running several services with Compose
Docker Compose describes a group of services, networks and volumes in one YAML file, so `docker compose up` starts the whole set. Each service can reach the others by service name. By default `depends_on` only waits until the other container has started, which is earlier than the moment a database accepts connections. Add a health check and `condition: service_healthy` when the order matters. The app should still retry its connections, because a database can also restart later.

```yaml
services:
  api:
    build: .
    ports:
      - "127.0.0.1:8000:8000"
    depends_on:
      db:
        condition: service_healthy
  db:
    image: postgres:18
    environment:
      POSTGRES_PASSWORD: example
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      retries: 10
```

Question: Your API has depends_on for the database, yet it still crashes at startup with a refused connection. Why, and what do you change?
Answer: Plain depends_on waits only for the container to start, not for the database to be ready. Add a health check with the service_healthy condition, and make the API retry its connection.

# Advanced

## Multi-stage builds keep images small
Building an app often needs compilers and development packages that the finished app never uses. A multi-stage build has several `FROM` lines. One stage builds the program, and the last stage starts from a small base and copies in only the result. A smaller image downloads faster and gives an attacker fewer tools and fewer packages with known flaws. Deleting files in a later `RUN` step does not shrink an image, because the earlier layer still holds them. With a very small base such as `scratch`, check that your program does not need a shell, C libraries or CA certificates.

```dockerfile
FROM golang:1.25 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/api ./cmd/api

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/api /api
ENTRYPOINT ["/api"]
```

Question: A Dockerfile installs a compiler in one RUN step and removes it in a later one, but the image is still large. Why, and what is the better way?
Answer: Each step makes a layer, and the later removal only hides files that still exist in the earlier layer. Use a multi-stage build, so the final image starts from a clean base and copies in only the built result.

## Namespaces and cgroups
Two kernel features do most of the work behind a container. Namespaces limit what a process can see: its own process list, network interfaces, mounts and hostname. Control groups, or cgroups, limit what it can use, such as CPU time and memory. A container that passes its CPU limit is slowed down. A container that passes its memory limit has a process killed by the kernel, and you often see exit code 137, which is 128 plus signal 9. Without a memory limit, one leaking container can starve everything else on the host.

```bash
docker run -d --name api --memory 512m --cpus 1.5 my-api
docker stats --no-stream api
docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' api
```

Question: What do namespaces do, what do cgroups do, and what happens when a container goes over its memory limit?
Answer: Namespaces control what a process can see, and cgroups control how much CPU, memory and other resources it can use. Over the memory limit the kernel kills a process in the container, which often shows as exit code 137, while going over the CPU limit only slows it down.

## Signals and process 1
`docker stop` sends SIGTERM to process 1 in the container, waits 10 seconds by default, then sends SIGKILL. If you write `CMD node server.js` without brackets, process 1 is often a shell that does not pass the signal on, so the app is killed without a chance to finish its requests. The bracket form runs your program directly. Process 1 is also special in Linux: SIGTERM does nothing to it unless the program installs a handler. It must also clean up finished child processes. If your program does not do this, `docker run --init` adds a tiny process 1 that forwards signals and cleans up.

```dockerfile
FROM node:24-slim
WORKDIR /app
COPY server.js .
# Exec form: node is process 1 and receives SIGTERM itself.
CMD ["node", "server.js"]
```

Question: Every docker stop of your service takes exactly 10 seconds. What does that suggest?
Answer: The app never reacted to SIGTERM, so Docker waited for the full grace period and then sent SIGKILL. Either a shell is process 1 and does not forward the signal, or the app has no SIGTERM handler, so use the exec form, handle the signal or add an init process.

## Hardening images and containers
By default the main process in many images runs as root. If an attacker breaks into the app, root in the container makes the next step easier, so create a normal user and switch to it with `USER`. Then drop kernel capabilities you do not need and make the file system read-only where you can. Never put a secret in `ENV`, `ARG` or a copied file, because it can be read from the image or its history. For build-time secrets, use a BuildKit secret mount, which is not saved in a layer. Avoid mounting the Docker socket into a container, since that access is equal to root on the host.

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=pip_conf,target=/etc/pip.conf \
    pip install --no-cache-dir -r requirements.txt
COPY . .
RUN useradd --system --uid 10001 appuser
USER appuser
CMD ["python", "app.py"]
```

Question: Why is it unsafe to pass a package registry token as a build argument, even if a later step removes it?
Answer: Build arguments and earlier layers can be read from the image or its history by anyone who can pull it. A BuildKit secret mount makes the secret available only during one build step and does not store it in the image.
