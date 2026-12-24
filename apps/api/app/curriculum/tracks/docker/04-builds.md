---
title: Fast and small builds
level: intermediate
---

## How the build cache works
A build that takes eight minutes changes how a team works. People stop testing small changes, and a fix in production waits for the pipeline. Most slow builds are slow for one reason: the steps are in the wrong order, so Docker cannot reuse the work of the last build.

### The rule

Docker builds step by step and keeps the result of each. In the next build, it checks each step from the top. If the step and everything before it are unchanged, the saved result is used, which is called a **cache hit**. At the first step that changed, the reuse ends. That step and **all steps after it** run again.

What counts as a change depends on the instruction:

| Instruction | It runs again when |
|---|---|
| `COPY`, `ADD` | the content, name or mode of a copied file changed |
| `RUN` | the text of the command changed |
| `ENV`, `WORKDIR` and others | the text changed |
| any | a step before it changed |
| `FROM` | the base image on this machine changed |

Look at the second row. Docker compares only the text of the command and not what the command would find today. `RUN apt-get update` stays cached for months, although the packages on the internet are new. The time stamps of files do not count, only their content.

This model shows the effect of the order. Each step has a cost in seconds, and one step is marked as changed.

```python
def build(steps, changed):
    seconds, valid = 0, True
    for name, cost in steps:
        if name in changed:
            valid = False
        if not valid:
            seconds += cost
    return seconds


slow = [("copy all source", 1), ("install packages", 90), ("compile", 20)]
fast = [
    ("copy package list", 1),
    ("install packages", 90),
    ("copy all source", 1),
    ("compile", 20),
]
print("source edited, slow order:", build(slow, {"copy all source"}))
print("source edited, fast order:", build(fast, {"copy all source"}))
both = {"copy package list", "copy all source"}
print("new package, fast order:  ", build(fast, both))
```

Output:
```text
source edited, slow order: 111
source edited, fast order: 21
new package, fast order:   112
```

### Put what changes often at the end

The list of packages changes once a week, and the source code changes every few minutes. So copy the list first, install, and copy the rest afterwards.

```dockerfile
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
CMD ["node", "dist/server.js"]
```

If you edit a source file, `npm ci` stays cached. Only if one of the two package files changes does it run again. The same pattern exists for every language: `requirements.txt`, `go.mod` and `go.sum`, `pom.xml`, `composer.json`, `Gemfile`. The lock file belongs to it, because it fixes the exact versions.

### What spoils the cache

- **A missing `.dockerignore`.** The folder `.git` changes with each commit, and log files change all the time. With `COPY . .` each of them makes a new layer.
- **An `ARG` with the commit near the top.** Every `RUN` after it depends on its value. Put it at the end.
- **A `FROM` with a tag that moves.** With a new base, everything runs again. This is correct, because you want the security fixes, but it explains an occasional slow build.

### When you want no cache

Sometimes the cache is the problem, because you want new packages from the distribution.

```bash
docker build --pull -t shop-api .
docker build --no-cache --pull -t shop-api .
```

`--pull` asks the registry for a newer base image. `--no-cache` runs all steps again. A good habit is a nightly build with both options, so that system packages get their fixes even when nobody changes the code.

### The cache in a pipeline

A build in a pipeline often runs on a fresh machine without any cache. BuildKit can store the cache in a registry and load it from there:

```bash
docker buildx build \
  --cache-from type=registry,ref=registry.example.com/shop:cache \
  --cache-to type=registry,ref=registry.example.com/shop:cache,mode=max \
  -t registry.example.com/shop:"$TAG" --push .
```

`mode=max` also stores the results of the intermediate stages, not only the layers of the final image. The default driver of a plain Docker Engine may not support this kind of cache. Then create a builder once with `docker buildx create --use --driver docker-container`.

> Loading a large cache over a slow network can take longer than the build itself. Measure before and after.

### Exercise

This file belongs to a Python project where the code changes hourly and the packages change monthly. Reorder it, and say what runs after a change of `app.py`, before and after your change: `FROM python:3.13-slim`, `ARG COMMIT`, `ENV COMMIT=$COMMIT`, `WORKDIR /app`, `COPY . .`, `RUN pip install -r requirements.txt`, `CMD ["python", "app.py"]`.

### Solution

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ARG COMMIT
ENV COMMIT=$COMMIT
CMD ["python", "app.py"]
```

Before, each commit changed `COMMIT` in the second line, and with it everything after, so the packages were installed at every build. Now only the last `COPY` and the settings run again, which takes about a second.

### Key points

- The first changed step and all steps after it run again.
- Copy the package list, install, and then copy the source.
- `RUN` is compared by its text, so an old result can stay cached for a long time.
- Rebuild regularly with `--pull --no-cache` to get security fixes.

### Questions

Question: Why do you copy package.json before the rest of the source code?
Answer: A changed step makes all later steps run again. The source changes often, the package list rarely. If the list is copied and installed first, an edit in the source leaves the slow installation in the cache.

Question: How does Docker decide whether a RUN step can come from the cache?
Answer: It checks that all steps before it are unchanged and that the text of the command is the same. It does not look at what the command would produce now. So a cached apt-get update can be months old, until something forces it to run again.

Question: Builds are fast on laptops and slow in the pipeline. What is the likely reason, and what helps?
Answer: The pipeline runs on a new machine without a local cache. Store the BuildKit cache in the registry or in the cache of the pipeline with cache-to and cache-from, or use build machines that keep their cache. A good order of the steps is needed in both cases.

Question: Does touching a file, so that only its time changes, invalidate the COPY step?
Answer: No. Docker computes a checksum from the content and some metadata such as name and mode, and ignores the modification time.

## Multi-stage builds
To build a program you need compilers, headers and development packages. To run it, you need none of these. If they stay in the image, it is large, slow to transfer and full of tools that help an attacker. A multi-stage build uses one image for building and another for running, both in a single Dockerfile.

### The idea

Each `FROM` starts a new **stage** with an empty record. A later stage can copy files out of an earlier one with `COPY --from`. Only the last stage becomes your image. Everything else is thrown away or stays only in the build cache.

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

`AS build` gives the first stage a name. It holds the Go compiler, the source and all modules, together about a gigabyte. The second stage starts from a tiny image that has no shell and no package manager, only basics such as certificates and time zones. It gets one file. The result has the size of the program plus a few megabytes.

`CGO_ENABLED=0` makes the compiler produce a program that needs no C library. This is necessary because the small base has none. If you forget it, the container may fail with `no such file or directory`, although the program is there. The missing file is the loader for the C library.

### For interpreted languages

Python and JavaScript have no single program file, but the pattern helps there too. Some packages need a compiler during the installation. Install into a folder in the first stage, and copy that folder.

```dockerfile
FROM python:3.13-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends gcc libpq-dev
WORKDIR /app
RUN python -m venv /venv
COPY requirements.txt .
RUN /venv/bin/pip install --no-cache-dir -r requirements.txt

FROM python:3.13-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends libpq5 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /venv /venv
WORKDIR /app
COPY . .
ENV PATH="/venv/bin:$PATH"
CMD ["python", "app.py"]
```

A **virtual environment** is a folder with its own packages. The compiler and the header package `libpq-dev` remain in the first stage. The library itself, `libpq5`, is needed at run time, so the second stage installs it. Both stages use the same base, because the environment refers to the Python at that place and version.

In the build stage you need not clean up. Its layers never reach the final image.

### Copying from other images

`--from` also accepts the name of any image. This is a neat way to get a single tool:

```dockerfile
COPY --from=nginx:1.29 /etc/nginx/mime.types /etc/nginx/mime.types
```

### Several targets in one file

A file can have stages for different purposes, and `--target` picks one.

```dockerfile
FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS dev
RUN npm ci
COPY . .
CMD ["npm", "run", "dev"]

FROM dev AS test
RUN npm test

FROM base AS prod
RUN npm ci --omit=dev
COPY src/ ./src/
USER node
CMD ["node", "src/server.js"]
```

```bash
docker build --target test .
docker build --target prod -t shop-web .
```

BuildKit works out which stages the target needs and runs only those. So the second command does not run the tests. This surprises people who expect that a `test` stage in the middle always runs. Call it as a step of its own in the pipeline. Stages that do not depend on each other run at the same time, which also makes builds faster.

### Taking files out of a build

A build does not have to end in an image. You can use Docker as a clean place for compiling and write the result to your disk:

```dockerfile
FROM scratch AS export
COPY --from=build /out/api /
```

```bash
docker build --target export --output ./bin .
```

### Exercise

A website is built with `npm ci` and `npm run build`, which writes static files to `dist`. Write a Dockerfile whose final image contains nginx and these files, and nothing of Node.

### Solution

```dockerfile
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.29
COPY --from=build /app/dist /usr/share/nginx/html
```

The folder `node_modules`, often hundreds of megabytes, exists only in the first stage. The final image has the size of nginx plus the site.

### Key points

- Each `FROM` starts a stage, and only the last one, or the chosen target, becomes the image.
- `COPY --from=stage` takes over just the results.
- The final stage must still contain the libraries that the program needs at run time.
- Stages that the target does not need are not run.

### Questions

Question: What problem do multi-stage builds solve?
Answer: Building needs compilers and development packages, running does not. With several stages, the build tools stay in an earlier stage, and the final image gets only the result. It is smaller, faster to transfer and gives an attacker fewer tools.

Question: Why is a multi-stage build better than deleting the compiler in a last RUN step?
Answer: The deletion only hides files that are still stored in the earlier layers, so the image stays large. The final stage of a multi-stage build starts from a clean base and never contains those layers.

Question: A Go program works in the build stage, but in a scratch image it fails with "no such file or directory". What is the cause?
Answer: The program was linked dynamically against the C library, and the loader is missing in the empty image. Build with CGO_ENABLED=0 so that the program is static, or use a base that contains the C library.

Question: Your Dockerfile has a test stage, but a failing test does not stop the release build. Why?
Answer: BuildKit runs only the stages that the target depends on. If the production stage does not copy anything from the test stage, it is skipped. Build the test stage explicitly with --target test before the release build.

## BuildKit mounts for caches, secrets and files
A build needs three things that must not end up in the image: the download cache of the package manager, passwords for private packages, and sometimes the whole source tree. **BuildKit**, the part of Docker that builds images, offers mounts for this. A mount is there during one `RUN` step and leaves no trace in the layer.

### Cache mounts

When one line of `requirements.txt` changes, the cached step is lost, and pip downloads all packages again. A **cache mount** keeps the download folder between builds.

```dockerfile
# syntax=docker/dockerfile:1
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=cache,target=/root/.cache/pip \
    pip install -r requirements.txt
COPY . .
CMD ["python", "app.py"]
```

The folder `/root/.cache/pip` is filled at the first build and is there again in the next one. pip now installs one new package and takes the others from the cache. The folder is not part of the image, so `--no-cache-dir` would be wrong here.

| Tool | Folder to mount |
|---|---|
| pip | `/root/.cache/pip` |
| npm | `/root/.npm` |
| Go | `/go/pkg/mod` and `/root/.cache/go-build` |
| Maven | `/root/.m2` |
| Cargo | `/usr/local/cargo/registry` and the `target` folder |
| apt | `/var/cache/apt` and `/var/lib/apt`, with `sharing=locked` |

`sharing=locked` makes parallel builds wait for each other, which apt needs. Treat the content as a cache in the strict sense: it may be empty at any time, and the build must still succeed. If a compiled result lies in a cache mount, copy it to another place in the same step. Otherwise it is missing in the image:

```dockerfile
RUN --mount=type=cache,target=/src/target \
    cargo build --release && cp target/release/api /usr/local/bin/api
```

A cache mount lives on the machine that builds. A pipeline with new machines each time gains nothing from it, unless the builder is kept.

### Secret mounts

Many companies have private packages. The build needs a token to download them. As you know, `ARG` and `ENV` store it in the image. A **secret mount** gives it to one step as a file:

```dockerfile
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci
```

```bash
docker build --secret id=npmrc,src="$HOME/.npmrc" -t shop-web .
```

The file is mounted in memory and disappears when the step ends. It is in no layer, and its value does not appear in the history. If you give no `target`, it is at `/run/secrets/<id>`. The secret can also come from a variable of your shell and be handed over as a variable:

```dockerfile
RUN --mount=type=secret,id=API_TOKEN,env=API_TOKEN ./fetch-data.sh
```

```bash
docker build --secret id=API_TOKEN,env=API_TOKEN .
```

The mount protects the secret only from Docker's side. If your command prints the token or writes it into a file, it is in the log or in the layer after all.

> A changed secret does not make the step run again. This is intended, because tokens change often.

### SSH mounts

To clone a private Git repository, the build can use the SSH agent of your machine. The private key itself never enters the build.

```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client
RUN mkdir -p -m 0700 ~/.ssh && ssh-keyscan git.example.com >> ~/.ssh/known_hosts
RUN --mount=type=ssh git clone git@git.example.com:team/lib.git /lib-src
```

```bash
docker build --ssh default .
```

`ssh-keyscan` stores the public key of the server, so that the clone does not stop with a question. It trusts whatever answers at that moment. In a strict environment, copy a checked `known_hosts` file into the build instead.

### Bind mounts during the build

A step can read files from the context or from another stage without copying them into a layer:

```dockerfile
RUN --mount=type=bind,source=requirements.txt,target=/tmp/requirements.txt \
    pip install --no-cache-dir -r /tmp/requirements.txt
```

By default, this mount can only be read. With `rw` the step may write to it, but the changes are thrown away afterwards.

### Seeing what happens

`docker build --progress=plain` prints the output of all steps. To have a quick look at the state after some stage, build it as a target and open a shell:

```bash
docker build --target build -t debug-me .
docker run --rm -it debug-me sh
```

### Exercise

A Java project uses Maven. The file `settings.xml` with a password for the company repository lies on the build machine in `~/.m2`. Write the `RUN` step that uses this file as a secret and keeps downloads between builds, and write the build command.

### Solution

```dockerfile
RUN --mount=type=cache,target=/root/.m2/repository \
    --mount=type=secret,id=settings,target=/tmp/settings.xml \
    mvn -B -s /tmp/settings.xml package
```

```bash
docker build --secret id=settings,src="$HOME/.m2/settings.xml" -t shop-api .
```

One step can have several mounts. The cache holds only the folder `repository`, so the settings file never lands in it.

### Key points

- A mount exists during one `RUN` step and leaves nothing in the image.
- Cache mounts keep downloads between builds on the same machine.
- Secret mounts are the right way to give a password to a build.
- SSH mounts use your agent, so no private key enters the build.

### Questions

Question: How do you give a private registry token to a docker build safely?
Answer: With a BuildKit secret mount. The step declares RUN --mount=type=secret with an id, and the build command supplies it with --secret. The value is present only during that step and is stored in no layer and not in the history.

Question: What is the difference between the layer cache and a cache mount?
Answer: The layer cache reuses the whole result of a step if nothing changed. When the step must run again, its old result does not help. A cache mount keeps a folder, such as the downloads of a package manager, between runs of the step, so even a changed step is faster.

Question: You compile with a cache mount on the target folder, and the program is missing in the image. Why?
Answer: The content of a mount is not part of the layer. Everything written there disappears from the image when the step ends. Copy the finished program to a path outside the mount in the same RUN.

Question: Does a cache mount help in a pipeline that starts a new virtual machine for each run?
Answer: Not by itself, because the cache mount lives in the builder on that machine. Use a builder that is kept between runs, or export the layer cache to a registry, and accept that the package cache starts empty.

## Choosing a base image and reducing the size
A small image is not a goal in itself. It starts faster on a new server, it costs less to store and transfer, and a security scanner finds less in it. But a base that is too small costs you hours of debugging. This lesson helps you to choose, and then to find what is wasted.

### The families

| Base | What it contains | Good for |
|---|---|---|
| `debian`, `ubuntu`, `python:3.13` | shell, package manager, many libraries | building, first experiments |
| the `-slim` variants | Debian without extras | most applications |
| `alpine` | busybox, `apk`, the C library musl | tools, programs without C dependencies |
| distroless | the runtime only, no shell | finished services in production |
| `scratch` | nothing | static programs |

The full image of a language, such as `python:3.13`, is about a gigabyte, because it includes compilers and headers. The slim variant has a fraction of that. Alpine itself is under ten megabytes.

### Alpine: small, with a difference

Most distributions use a C library called glibc. Alpine uses another one, **musl**. For Go, or for a Java build made for Alpine, this is no problem. With Python and Node it can be. Many packages offer prebuilt binaries for glibc. If none exists for musl, the package is compiled during your build, which needs compilers and time. Some programs also behave a little differently, for example in name lookup or with small thread stacks. If a build for Alpine takes long or behaves oddly, use the slim variant. The difference in size is often smaller than people think, once your own packages are in.

### Distroless: no shell

These images have only what a program needs to run: for example the C library, certificates, time zones and perhaps a Java or Python runtime. There is no shell, no `ls`, no package manager. An attacker finds no tools, and a scanner reports little. The price is that `docker exec -it api sh` does not work. Debug from a second container instead, as a later lesson shows. The tag `:nonroot` runs as a normal user, and `:debug` includes a small shell for emergencies.

### scratch: what you must bring yourself

On `scratch` you need a static program, and several things that you never thought about may be missing:

- **Certificates** for HTTPS. Copy `/etc/ssl/certs/ca-certificates.crt` from the build stage.
- **Time zones**, if the program converts times.
- **A user**: use a number, as in `USER 10001`, because there is no `/etc/passwd`.
- **`/tmp`**, if the program writes temporary files.

This is why a static distroless image is often the better start.

### Finding what is large

First look at the layers, then into them.

```bash
docker image ls shop-api
docker history shop-api
docker run --rm shop-api sh -c 'du -xh / 2>/dev/null | sort -h | tail -20'
```

The usual suspects are always the same:

| Waste | Remedy |
|---|---|
| compilers and headers | multi-stage build |
| development packages | `npm ci --omit=dev`, separate requirements file |
| package lists and caches | delete them in the same `RUN`, or use a cache mount |
| `.git`, test data, local `node_modules` | `.dockerignore` |
| `RUN chown -R` or `chmod -R` on many files | `COPY --chown` and `--chmod` |

The last row surprises many. Changing the owner of a file changes the file in the sense of the layers. So `RUN chown -R app /app` stores all files of `/app` a second time.

### Does the size really matter?

Layers are shared. If twenty services use the same base, a server downloads it once. A team that agrees on one base of 80 MB may transfer less than a team where everybody picks another tiny one. The part that changes with every release matters most. Your own code layer should be small, and it should come last.

Do not count the megabytes only. A base needs regular updates, a clear owner and an end date that you know. Choose one that gets security fixes, and rebuild often.

### Exercise

An image has 1.4 GB. `docker history` shows: base `node:24` 1.1 GB, `COPY . .` 180 MB, `RUN npm install` 90 MB, `RUN chown -R node:node /app` 270 MB (all numbers rounded, and the total is a little more than the tool showed). Name the changes in the order of their effect.

### Solution

First, use `node:24-slim` as the base, which removes most of the 1.1 GB. If a package needs a compiler, build in a first stage. Second, delete the `chown` line and write `COPY --chown=node:node`, which saves 270 MB, because all files were stored twice. Third, look at the 180 MB of source code: probably the local `node_modules` and `.git` were copied, and a `.dockerignore` fixes this. Last, `npm ci --omit=dev` leaves out the development packages.

### Key points

- The slim variants are the best default, and Alpine is small but uses another C library.
- Distroless images have no shell, which is good for security and needs another way of debugging.
- `docker history` shows which step is large.
- `RUN chown -R` stores files twice, so use `COPY --chown`.

### Questions

Question: Why can a Python image based on Alpine be slower to build than one based on Debian slim?
Answer: Alpine uses the C library musl. For packages without a prebuilt binary for musl, pip must compile the code, which needs compilers and time. On Debian slim, the common binaries for glibc are simply downloaded.

Question: What are the advantages and disadvantages of distroless images?
Answer: They contain only the runtime and the program, so they are small, scanners find little and an attacker has no shell. The disadvantage is debugging: you cannot open a shell inside. You use a debug variant or attach a second container with tools.

Question: An image grew by the full size of the application after somebody added RUN chown -R app /app. Why?
Answer: A change of the owner is a change of the file for the layer system. All files are copied into the new layer with the new owner, so they are stored twice. Set the owner during the copy with COPY --chown.

Question: Is the smallest image always the best choice?
Answer: No. Layers of a shared base are downloaded only once per server, so a common base can be cheaper than many tiny ones. Compatibility, security updates and the ability to debug count too. I would start with a slim image and go smaller when there is a reason.

## Images for several processor types and builds with Bake
You build an image on a new laptop, push it, and the server says `exec format error`. The laptop has an ARM processor, and the server has an Intel or AMD one. A compiled program works only on the type it was built for, and an image contains compiled programs.

### Platforms

A platform is written as operating system and architecture: `linux/amd64` for Intel and AMD, `linux/arm64` for ARM servers and newer Macs. One name in a registry can hold several versions. Behind the tag stands an **index**, which is a list with one image per platform. `docker pull` picks the matching one by itself.

```bash
docker buildx imagetools inspect nginx:1.29
docker run --rm --platform linux/amd64 alpine uname -m
```

The first command lists the platforms of an image in the registry. The second runs the version for AMD and prints `x86_64`. On an ARM machine, this works through **emulation**: a program called QEMU translates the instructions, if it is installed, as it is in Docker Desktop. It is slow, and for some programs it does not work.

| Message | Meaning |
|---|---|
| `exec format error` | the program is for another processor type |
| `no matching manifest for linux/arm64/v8` | the image has no version for your type |
| `The requested image's platform does not match` | a warning, the image runs with emulation |

### Building for two platforms

```bash
docker buildx create --name multi --driver docker-container --use
docker buildx build --platform linux/amd64,linux/arm64 \
  -t registry.example.com/shop-api:2.4.1 --push .
```

`buildx` is the full command line of BuildKit, and `docker build` uses it too. The first line creates a builder that can make several platforms at once. The older image store of Docker cannot hold a multi-platform image, which is why such builds usually go directly to a registry with `--push`. With the newer store, based on containerd, which new installations use by default, a local result is possible too.

### Emulation, cross compiling or real machines

There are three ways to build for a foreign type.

1. **Emulation.** You change nothing in the Dockerfile. Compiling can take ten times longer or more.
2. **Cross compiling.** The compiler runs at full speed on your type and produces a program for another one. Go does this well.
3. **Real machines.** The pipeline has a runner for each type, and the results are joined to one index at the end.

For cross compiling, BuildKit sets variables that you can use:

```dockerfile
FROM --platform=$BUILDPLATFORM golang:1.25 AS build
ARG TARGETOS TARGETARCH
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -o /out/api .

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/api /api
ENTRYPOINT ["/api"]
```

`$BUILDPLATFORM` is the type of the machine that builds, so the first stage always runs natively. `TARGETARCH` is the type that you want, for example `arm64`. The last stage has no `--platform`, so it uses the target. It only copies files and needs no emulation at all.

For languages without a compile step, such as Python or JavaScript, the source is the same everywhere. But packages with compiled parts must be installed for the target. There, emulation is usually good enough, because the packages are downloaded and not compiled.

### Bake: builds in a file

When a repository has four images with tags, arguments and platforms, the commands get long, and everybody has another version of them. **Bake** describes the builds in a file, `docker-bake.hcl`:

```hcl
variable "TAG" {
  default = "dev"
}

group "default" {
  targets = ["api", "web"]
}

target "common" {
  platforms = ["linux/amd64", "linux/arm64"]
}

target "api" {
  inherits = ["common"]
  context  = "./api"
  tags     = ["registry.example.com/shop-api:${TAG}"]
}

target "web" {
  inherits = ["common"]
  context  = "./web"
  tags     = ["registry.example.com/shop-web:${TAG}"]
}
```

```bash
docker buildx bake --print
TAG=2.4.1 docker buildx bake --push
```

`--print` shows the final settings without building. The second command builds both images at the same time. A variable of the shell with the same name replaces the default. `inherits` takes over the settings of another target.

### Exercise

Your team has laptops with ARM processors, and the servers are `amd64`. A colleague adds `--platform linux/amd64` to every `docker run` and `docker build`. It works, but tests take four times as long. What do you recommend?

### Solution

Develop natively: build and run for `arm64` on the laptops, without the option, so nothing is emulated. The pipeline builds for `linux/amd64`, or for both types, on machines of that type, and runs the tests there again. This needs base images that exist for both types, which is true for the common ones. Keep `--platform linux/amd64` only for a program that has no ARM version, for example a closed database.

### Key points

- An image fits a platform, and a tag can stand for an index with several platforms.
- `exec format error` nearly always means the wrong processor type.
- Emulation is easy and slow, cross compiling is fast, and separate machines are fast without changes.
- Bake keeps the settings of several builds in one file.

### Questions

Question: A container fails with "exec format error" on the server but works on your laptop. What happened?
Answer: The image was built for another processor type, typically arm64 on the laptop and amd64 on the server. Build for the platform of the server with --platform, or publish a multi-platform image. A script without a first line such as #!/bin/sh can cause the same message.

Question: How can one tag work on both ARM and AMD servers?
Answer: The tag points to an index, also called a manifest list, with one image for each platform. The client picks the entry that matches its own type during the pull.

Question: What does FROM --platform=$BUILDPLATFORM do?
Answer: It runs this stage on the type of the machine that builds, without emulation. The compiler then runs at full speed and produces code for the target, which it learns from TARGETOS and TARGETARCH. This is cross compiling.

Question: When would you use Bake instead of docker build?
Answer: When a project has several images or targets with many options. The settings are in one file in the repository, shared by developers and the pipeline, common parts are inherited, and all images are built in parallel with one command.
