---
title: In depth
level: advanced
---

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

### Key points

- Each step makes a layer, and the later removal only hides files that still exist in the earlier layer.

### Questions

Question: A Dockerfile installs a compiler in one RUN step and removes it in a later one, but the image is still large. Why, and what is the better way?
Answer: Each step makes a layer, and the later removal only hides files that still exist in the earlier layer. Use a multi-stage build, so the final image starts from a clean base and copies in only the built result.

## Namespaces and cgroups
Two kernel features do most of the work behind a container. Namespaces limit what a process can see: its own process list, network interfaces, mounts and hostname. Control groups, or cgroups, limit what it can use, such as CPU time and memory. A container that passes its CPU limit is slowed down. A container that passes its memory limit has a process killed by the kernel, and you often see exit code 137, which is 128 plus signal 9. Without a memory limit, one leaking container can starve everything else on the host.

```bash
docker run -d --name api --memory 512m --cpus 1.5 my-api
docker stats --no-stream api
docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' api
```

### Key points

- Namespaces control what a process can see, and cgroups control how much CPU, memory and other resources it can use.

### Questions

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

### Key points

- The app never reacted to SIGTERM, so Docker waited for the full grace period and then sent SIGKILL.

### Questions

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

### Key points

- Build arguments and earlier layers can be read from the image or its history by anyone who can pull it.

### Questions

Question: Why is it unsafe to pass a package registry token as a build argument, even if a later step removes it?
Answer: Build arguments and earlier layers can be read from the image or its history by anyone who can pull it. A BuildKit secret mount makes the secret available only during one build step and does not store it in the image.
