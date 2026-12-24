---
title: Images, tags and registries
level: basic
---

## Images, layers and the writable layer
You have ten images on your machine, and each is based on Debian. If each held its own copy of Debian, they would waste a lot of space, and every download would be slow. Docker avoids this by building images from layers that can be shared.

### What a layer is

An image is a stack of **layers**. Each layer is a set of file changes: files that were added, changed or deleted compared with the layers below. A step in a Dockerfile that changes files makes one layer.

```text
layer 4   your source code           small, changes often
layer 3   installed packages         larger
layer 2   the Python runtime
layer 1   the files of Debian        shared by many images
```

When the container looks at its file system, it sees one normal tree of directories. The kernel puts the layers on top of each other, and for each path, the file in the highest layer wins. Layers are read-only and never change after they are built.

You can list the layers of an image with their sizes:

```bash
docker pull python:3.13-slim
docker history python:3.13-slim
docker image inspect -f '{{json .RootFS.Layers}}' python:3.13-slim
```

`docker history` shows the newest step first, with the command that made it. Steps that only change settings, such as `CMD`, have a size of 0 bytes.

### The writable layer

Every container gets one more layer on top, and this one is writable. If a program creates a file, it goes there. If it changes a file of the image, the file is first copied up from its layer and then changed in the writable layer. This is called **copy on write**. If it deletes a file of the image, a marker in the writable layer hides it. The file below is still there.

The following small model shows these rules. Each layer is a dictionary from path to content, and `None` stands for the marker that hides a file.

```python
def view(layers):
    files = {}
    for layer in layers:
        for path, content in layer.items():
            if content is None:
                files.pop(path, None)
            else:
                files[path] = content
    return files


base = {"/etc/os": "debian", "/bin/tool": "v1"}
app = {"/app/main.py": "print('hi')", "/bin/tool": "v2"}
cleanup = {"/bin/tool": None}
image = [base, app, cleanup]

first, second = {}, {}
first["/tmp/cache"] = "data"
first["/etc/os"] = "changed"

print(sorted(view([*image, first])))
print(view([*image, first])["/etc/os"], view([*image, second])["/etc/os"])
print("files stored in the image:", sum(len(layer) for layer in image[:2]))
```

Output:
```text
['/app/main.py', '/etc/os', '/tmp/cache']
changed debian
files stored in the image: 4
```

The two containers share the image and do not see each other's changes. Notice the last line. `/bin/tool` is deleted in the third layer, and no container sees it, but both of its versions are still stored in the image.

### What follows from this

- **Deleting in a later step does not make an image smaller.** The file stays in the layer below. Delete temporary files in the same step that creates them, or use a multi-stage build, which comes later.
- **A secret that was once in a layer stays there.** Anybody with the image can unpack that layer.
- **Many containers are cheap.** A hundred containers of one image share its files on disk, and even in the memory where the kernel caches files.
- **The writable layer is not for data.** It disappears with the container. It is also slower than a volume when a program writes a lot, because of the copying.

### What else is in an image

Besides the layers, an image has a **configuration**. It holds the environment variables, the working directory, the user, the ports that the program uses and the command to start. You see it with `docker image inspect`. A **manifest** lists the configuration and all layers. Each of these parts is identified by a **digest**, a checksum of its content computed with SHA-256.

So a layer with the same content has the same digest in every image. That is how Docker knows that it already has a layer and need not download it again. During a pull you see `Already exists` for such layers.

> A container is a writable layer plus the configuration of the image plus the options of your run command. That is why starting one takes no copying and so little time.

### Exercise

A Dockerfile has three steps. The first adds 40 MB of packages. The second downloads an archive of 200 MB and unpacks it into 300 MB of files. The third deletes the archive. How much do these steps add to the image, and how do you improve it?

### Solution

They add about 540 MB: 40 MB, then 500 MB for the archive and its files. The deletion adds only a marker. If one step downloads, unpacks and deletes the archive, the layer holds only the files that exist at the end of the step, so the total is about 340 MB. (Layers are compressed for transport, so the download is smaller.)

### Key points

- An image is a stack of read-only layers plus a configuration.
- Each container adds one writable layer, which works with copy on write.
- A file deleted in a later layer is hidden, not removed.
- Layers are identified by the checksum of their content and shared between images.

### Questions

Question: How can ten containers run from one image without needing ten times the disk space?
Answer: They share the read-only layers of the image. Each container has only its own thin writable layer, which holds just the files that it created or changed.

Question: What happens when a container changes a file that belongs to the image?
Answer: The file is copied from its read-only layer to the writable layer of the container, and the change is made to that copy. This is copy on write. The image and other containers are not affected.

Question: A Dockerfile copies a private key in one step and deletes it in the next. Is the key safe?
Answer: No. The first step made a layer that contains the key, and the deletion only hides it. Anybody who has the image can unpack that layer and read the key. Use a BuildKit secret mount, so that the key never reaches a layer.

Question: Why does docker pull sometimes say "Already exists" for some layers?
Answer: Layers are identified by a checksum of their content. If another image on the machine contains the same layer, for example the same Debian base, Docker already has it and does not download it again.

## Tags, digests and registries
An image is useful only when other machines can get it. For this you need to know how images are named, where they are stored and which name you can trust. Many failed releases come from one misunderstanding: people believe that a tag always means the same image.

### Reading an image name

The full name of an image has four parts:

```text
registry.example.com/team/shop-api:2.4.1
|------------------| |-----------| |---|
  registry            repository    tag
```

The **registry** is the server. The **repository** is a collection of related images. The **tag** picks one of them. If you leave parts out, Docker fills them in: the registry becomes `docker.io`, which is Docker Hub, the tag becomes `latest`, and a name without a slash gets the namespace `library` for the official images. This small program applies the same rules:

```python
def full_name(name):
    first, _, rest = name.partition("/")
    if rest and ("." in first or ":" in first or first == "localhost"):
        registry, path = first, rest
    else:
        registry, path = "docker.io", name
        if "/" not in path:
            path = "library/" + path
    path, _, digest = path.partition("@")
    path, _, tag = path.partition(":")
    end = "@" + digest if digest else ":" + (tag or "latest")
    return f"{registry}/{path}{end}"


names = ["nginx", "acme/tool:3", "localhost:5000/shop"]
names.append("registry.example.com/a/b:1")
for name in names:
    print(full_name(name))
```

Output:
```text
docker.io/library/nginx:latest
docker.io/acme/tool:3
localhost:5000/shop:latest
registry.example.com/a/b:1
```

The first part counts as a registry only if it contains a dot or a colon, or is `localhost`. So `acme/tool` is a repository on Docker Hub.

### Tags can move

A tag is a label that somebody put on an image. It can be put on another image later. When a new nginx 1.29 with security fixes is built, the tag `nginx:1.29` moves to it. And `latest` is not "the newest version". It is simply the tag that is used when you name none, and the owner decides what it points to.

This leads to typical trouble. Two servers run `shop:latest`, but they pulled it on different days, so they run different programs. And `docker run` uses the local image if there is one, so a server may never notice that the tag moved. `docker run --pull always` or `docker pull` asks the registry.

A **digest** never moves. It is the checksum of the manifest, so it names exactly one content:

```bash
docker pull nginx:1.29
docker image ls --digests nginx
docker pull nginx:1.29@sha256:0f04e4f6...
```

(The digest is shortened here. The real one has 64 characters.) If both tag and digest are given, the digest decides, and the tag is information for people.

| Name | Use |
|---|---|
| `shop:latest` | quick tests only |
| `shop:2` or `shop:2.4` | base images that should get fixes |
| `shop:2.4.1` or `shop:git-4f2a9c1` | your own releases, never moved |
| `shop@sha256:...` | when it must be exactly this content |

For your own releases, give each build a unique tag, such as the version or the short commit, and never reuse it. Then a rollback is simply the start of the older tag.

### Pushing an image

To send an image to a registry, it needs a name that starts with that registry. `docker tag` adds a second name to the same image and copies nothing.

```bash
docker build -t shop-api .
docker tag shop-api registry.example.com/team/shop-api:2.4.1
docker login registry.example.com
docker push registry.example.com/team/shop-api:2.4.1
```

In scripts, give the password through standard input and not as an argument: `echo "$TOKEN" | docker login -u ci --password-stdin registry.example.com`. After a login, Docker keeps the credentials in `~/.docker/config.json`, or better in the credential store of the operating system. Prefer an access token with few rights to your real password.

| Message | Likely cause |
|---|---|
| `denied: requested access to the resource is denied` | not logged in, no right, or the registry is missing in the name |
| `manifest unknown` | the tag does not exist |
| `no matching manifest for linux/arm64` | no version for your processor type |
| `toomanyrequests` | the limit for pulls was reached; log in or use a mirror |

### A registry of your own

A registry is an ordinary HTTP server, and there is an image for it. For a test on your own machine:

```bash
docker run -d --name registry -p 127.0.0.1:5000:5000 registry:3
docker tag shop-api localhost:5000/shop-api:1
docker push localhost:5000/shop-api:1
```

Docker allows `localhost` without encryption. Any other registry needs TLS with a valid certificate. For a company, use the registry of your cloud provider or code platform. They add access control, scanning and rules that delete old images.

To move an image without a registry, use `docker save shop-api:1 -o shop.tar` and `docker load -i shop.tar`. `docker export` is something else: it writes the files of a container, without layers and without the configuration.

### Exercise

Your team deploys `registry.example.com/shop:latest`. After a bad release, nobody can say which code runs, and the old version cannot be restored. Propose a naming scheme and the commands for a release and for a rollback.

### Solution

Each build gets a tag that is never reused, for example the short commit. The deployment names this tag.

```bash
TAG=$(git rev-parse --short HEAD)
docker build -t registry.example.com/shop:"$TAG" .
docker push registry.example.com/shop:"$TAG"
docker run -d --name shop registry.example.com/shop:"$TAG"
```

For a rollback, start the container with the tag of the release before. Since the tag names the commit, everybody can see which code runs. You may still move a tag such as `stable` for people, but no machine should depend on it.

### Key points

- A name consists of registry, repository and tag, and missing parts become docker.io, library and latest.
- A tag can move to another image, a digest cannot.
- `latest` is only the default tag, not the newest version.
- Give every release a unique tag, and roll back by starting the older one.

### Questions

Question: What does the tag latest mean?
Answer: It is only the default tag that Docker uses when you name none. It does not automatically point to the newest image, and it can move at any time. For production, use a unique version tag or a digest.

Question: What is the difference between a tag and a digest?
Answer: A tag is a movable label, and the owner can point it to another image. A digest is the checksum of the image manifest, so it always means exactly the same content. Use a digest when a build or a deployment must be repeatable.

Question: You pushed a fix under the same tag, but a server still runs the old code after docker run. Why?
Answer: docker run uses the local image if one with that tag exists, and does not ask the registry. Pull first or use --pull always. The better solution is a new tag for every build.

Question: docker push says "requested access to the resource is denied". What are the usual causes?
Answer: Not being logged in to that registry, a token without the right to push, or a wrong name. If the name has no registry part, Docker tries to push to Docker Hub, into a namespace that may not be yours.

## Finding and freeing disk space
After some weeks with Docker, the disk of your laptop or build server is full. The message `no space left on device` appears in a build or, worse, in a database. This lesson shows where the space goes and how to clean up without deleting something valuable.

### Where the space goes

```bash
docker system df
docker system df -v
```

The first command prints a summary like this:

```text
TYPE            TOTAL     ACTIVE    SIZE      RECLAIMABLE
Images          41        6         18.4GB    14.9GB (80%)
Containers      9         4         312MB     280MB (89%)
Local Volumes   12        3         6.1GB     4.2GB (68%)
Build Cache     230       0         9.7GB     9.7GB
```

`ACTIVE` counts the objects in use, and `RECLAIMABLE` is what could be freed. With `-v` you see every image, container and volume with its size.

- **Images**: each version that you ever pulled or built stays until you delete it.
- **Containers**: stopped ones keep their writable layer.
- **Volumes**: they are never deleted automatically, because they hold data.
- **Build cache**: the results of build steps, kept to make the next build fast.
- **Logs** are missing in this table. The log file of a chatty container can grow to many gigabytes. The lesson on logging shows how to limit it.

### Dangling and unused images

When you build `shop-api` again under the same tag, the tag moves to the new image. The old image has no name any more and appears as `<none>`. It is called **dangling**. An **unused** image is something else: it may have a name, but no container uses it.

```bash
docker image ls
docker image ls --filter dangling=true
docker image rm shop-api:old
```

An image cannot be removed while a container, even a stopped one, was made from it. The error says `image is being used by stopped container`. Remove the container first. If an image has two tags, removing one tag only prints `Untagged`, and the image stays.

### The prune commands

| Command | Removes |
|---|---|
| `docker container prune` | all stopped containers |
| `docker image prune` | dangling images |
| `docker image prune -a` | all images that no container uses |
| `docker builder prune` | build cache that is not in use |
| `docker volume prune` | anonymous volumes that no container uses |
| `docker volume prune -a` | named ones too |
| `docker network prune` | networks without containers |
| `docker system prune` | stopped containers, unused networks, dangling images and build cache |

`docker system prune -a` also removes all unused images. Volumes are touched only if you add `--volumes`, and in current versions this means only anonymous ones. An **anonymous volume** is one that got a random name because nobody gave it one.

> A volume counts as unused when no container refers to it. If you removed the container of your database a minute ago to start a newer version, its volume is "unused" at this moment. Be very careful with `docker volume prune -a`.

### Cleaning on a server or build machine

On a machine that builds all day, clean on a schedule and by age, so that the useful cache survives:

```bash
docker image prune -a -f --filter "until=168h"
docker builder prune -f --reserved-space 20GB
```

`-f` skips the question, and `until=168h` keeps everything from the last seven days. In older versions, `--reserved-space` is called `--keep-storage`. On a server that runs applications, keep at least the previous release, because you need it for a quick rollback.

The daemon can also limit the build cache by itself. In its settings file, `/etc/docker/daemon.json`:

```json
{
  "builder": {
    "gc": { "enabled": true, "defaultKeepStorage": "20GB" }
  }
}
```

### Never delete the files by hand

On Linux, Docker keeps its data in `/var/lib/docker`, and in newer installations images may be in `/var/lib/containerd`. Do not delete anything there yourself. The files belong together, and Docker keeps its own records about them. A folder that was removed by hand gives strange errors later that only a full reset can repair. On Docker Desktop, all of this is inside one virtual disk file, and the settings show its size.

If the disk is so full that Docker does not react, first free some space elsewhere, for example with old system logs, and then use the prune commands.

### Finding what is large

```bash
docker ps -a --size
docker history --no-trunc shop-api
docker run --rm shop-api du -sh /usr /app /var
```

`docker ps -a --size` shows the size of the writable layer of each container. A large number there means that a program writes files into the container, and these belong in a volume. `docker history` shows which build step is responsible for a large image.

### Exercise

A build server has 100 GB and is full every week. `docker system df` shows 60 GB of images, almost all unused, 25 GB of build cache and 3 GB of volumes. The volumes hold a test database that is still needed. Which commands do you run each night?

### Solution

```bash
docker container prune -f --filter "until=24h"
docker image prune -a -f --filter "until=72h"
docker builder prune -f --reserved-space 15GB
```

Stopped containers go first, because they keep images in use. Images younger than three days stay, so that the next build finds its base. The cache is limited and not emptied. No command touches volumes.

### Key points

- `docker system df` shows how much images, containers, volumes and cache use.
- Dangling images have no tag, unused images have no container.
- `docker system prune` never removes named volumes, but `docker volume prune -a` does.
- Never delete files in `/var/lib/docker` by hand.

### Questions

Question: What is a dangling image?
Answer: An image without a tag. It usually appears when you build again with the same tag: the name moves to the new image, and the old one is listed as none. docker image prune removes such images.

Question: What does docker system prune remove, and what does it leave alone?
Answer: It removes stopped containers, networks without containers, dangling images and unused build cache. It keeps images that still have a tag, unless you add -a, and it keeps volumes. Named volumes are not removed even with --volumes in current versions.

Question: The disk of a server is full, but docker system df shows only little. Where do you look?
Answer: At the log files of the containers, which are not counted there and have no size limit with the default driver. I also check data that containers write into host folders. For the logs I set a size limit and rotation in the daemon settings or per container.

Question: Why is it dangerous to run docker volume prune -a in a script?
Answer: It deletes every volume that no container refers to at that moment. If a database container was removed for an update or is only started when needed, its data volume counts as unused and is deleted without a way back.
