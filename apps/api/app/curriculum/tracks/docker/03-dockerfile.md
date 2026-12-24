---
title: Writing Dockerfiles
level: basic
---

## A first Dockerfile, line by line
So far you used images that other people built. Now you package a program of your own. The recipe is a text file with the name `Dockerfile`. Anyone who has this file and your source code can build the same image, and the recipe lives in your repository beside the code.

### The program

Take a very small web server in Python that needs no extra packages. Save it as `app.py` in a new folder.

```python
import os
from http.server import BaseHTTPRequestHandler, HTTPServer

GREETING = os.environ.get("GREETING", "Hello")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = f"{GREETING} from a container\n".encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


print("listening on port 8000", flush=True)
HTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
```

The address `0.0.0.0` means "all network interfaces". This matters in a container. A server that listens on `127.0.0.1` accepts connections only from inside the container itself.

### The recipe

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY app.py .
EXPOSE 8000
CMD ["python", "app.py"]
```

- `FROM` names the **base image**. Yours starts with its files: a small Debian with Python.
- `WORKDIR` creates the directory `/app` and makes it the current one for the next lines and for the running program.
- `COPY` copies a file from your folder into the image. The dot is the current directory, so `/app`.
- `EXPOSE` documents which port the program uses. It opens nothing.
- `CMD` is the command that runs when a container starts. It is written as a list, with one string per argument.

Each line begins with an **instruction**, written in capitals by convention. A line that starts with `#` is a comment, and a backslash at the end continues a line.

### Building and running

```bash
docker build -t greeter:1 .
docker run -d --name greeter -p 8000:8000 -e GREETING=Hi greeter:1
curl http://localhost:8000
```

`curl` prints `Hi from a container`. The option `-t` gives the image its name and tag. The dot at the end is the **build context**, and it is not decoration.

### The build context

The context is the folder whose files the build may use. The build does not run in your shell. It runs in the daemon, in a part called **BuildKit**, and that part sees only the files of the context. So `COPY ../secrets.txt .` fails, because the file is outside of it. If the Dockerfile is in another place, name it with `-f`, and keep the project folder as the context:

```bash
docker build -f docker/api.Dockerfile -t shop-api .
```

You can keep files out of the context with a file `.dockerignore`, which stands in the root of the context:

```text
.git
.env
**/__pycache__
node_modules
*.log
Dockerfile
```

It has three benefits. The build gets faster, because less is sent. Secrets such as `.env` cannot slip into the image with `COPY . .`. And changes in these files do not spoil the cache. The patterns look like those of `.gitignore`, with one difference: a pattern without a slash matches only in the root, so you need `**/` for all levels.

### What the build prints

```text
[+] Building 6.2s (8/8) FINISHED
 => [internal] load build definition from Dockerfile
 => [internal] load .dockerignore
 => [internal] load build context
 => [1/3] FROM docker.io/library/python:3.13-slim
 => [2/3] WORKDIR /app
 => [3/3] COPY app.py .
 => exporting to image
```

Build it a second time, and the steps are marked `CACHED`, because nothing changed. When a step fails, the message names the line of the Dockerfile and shows the end of its output. Add `--progress=plain` to see the full output of every step.

### Typical first mistakes

| Symptom | Cause |
|---|---|
| `failed to calculate checksum ... not found` | the file is not in the context, or `.dockerignore` excludes it |
| `failed to read dockerfile: open Dockerfile: no such file` | wrong folder, or another file name |
| the browser gets no answer | the server listens on 127.0.0.1, or the port is not published |
| your code change has no effect | you did not build again, or the old container still runs |

The last row is common. An image is a copy of your files at the time of the build. After a change you need a new build and a new container.

### Exercise

Create a folder with a page `index.html` and a Dockerfile that serves it with nginx. The nginx image reads its pages from `/usr/share/nginx/html` and listens on port 80. Make the page available on port 8080 of your machine.

### Solution

```dockerfile
FROM nginx:1.29
COPY index.html /usr/share/nginx/html/index.html
```

```bash
docker build -t my-page .
docker run --rm -p 8080:80 my-page
```

You need no `CMD`. An image inherits it from its base image, and nginx already names the command that starts the server.

### Key points

- A Dockerfile is a recipe, and `docker build -t name .` turns it into an image.
- The dot is the build context, and `COPY` can use only files inside it.
- `.dockerignore` keeps large and secret files out of the build.
- A server in a container must listen on 0.0.0.0.

### Questions

Question: What is the build context?
Answer: The set of files that the build may use, usually the folder that you name at the end of docker build. COPY can only read files from it. A .dockerignore file excludes files, which makes builds faster and keeps secrets out.

Question: Your container runs, the port is published, but the browser gets no answer. The log says "listening on 127.0.0.1:8000". What is wrong?
Answer: Inside a container, 127.0.0.1 is the container itself. Traffic that comes through a published port arrives on another interface, so the server never sees it. The program must listen on 0.0.0.0.

Question: Does EXPOSE make a port reachable?
Answer: No. It is documentation in the image, and it is used by the option -P, which publishes all exposed ports on random host ports. To reach a port from outside, publish it with -p when you start the container.

Question: You changed the source code and restarted the container, but the old version still answers. Why?
Answer: The image holds a copy of the files from the time of the build, and a restart uses the same container. Build a new image and create a new container from it. For development, a bind mount avoids this.

## FROM, WORKDIR, COPY, ADD and RUN
Five instructions do nearly all the work in a build. Each has details that decide whether your image is small, safe and repeatable. Learn them well once, and you can read any Dockerfile.

### FROM: choosing the base

```dockerfile
FROM debian:trixie-slim
```

`FROM` must be the first instruction, apart from `ARG` and comments. The base decides which tools, which package manager and which security fixes you get. Name a version, because `python` without a tag is another image next year. A file can contain several `FROM` lines, which is called a multi-stage build and has its own lesson. The special name `scratch` means an empty image, without a single file.

### WORKDIR: a place for your files

`WORKDIR /app` creates the directory if it is missing and applies to all later `RUN`, `COPY`, `ADD`, `CMD` and `ENTRYPOINT` lines. Do not use `RUN cd /app` instead. Every `RUN` line starts a new shell, so the change of directory is forgotten at the end of the line.

```dockerfile
RUN cd /app
RUN pwd
```

The second line prints `/`, or whatever the last `WORKDIR` was, and not `/app`.

### COPY: files from the context

```dockerfile
COPY package.json package-lock.json ./
COPY src/ ./src/
COPY --chown=1000:1000 config/ /etc/shop/
COPY --chmod=755 start.sh /usr/local/bin/
```

Some rules cause surprises:

- If you copy a directory, its **contents** are copied, not the directory itself. So `COPY src/ ./src/` names the target directory again.
- With several sources, the target must end with a slash.
- Copied files belong to root, unless you use `--chown`.
- Missing target directories are created.

### ADD: COPY with extras

`ADD` can do two more things. It unpacks a local tar archive into the image, and it can fetch a URL or a Git repository. A downloaded archive is not unpacked by default. Because this behavior is easy to forget, use `COPY` for normal files and `ADD` only when you want one of the extras. For downloads, it can check the content:

```dockerfile
ADD rootfs.tar.gz /
ADD --checksum=sha256:9c5f... https://example.com/tool-2.1.tar.gz /tmp/
```

(The checksum is shortened.) If the file on the server is replaced by another one, the build stops.

### RUN: commands during the build

`RUN` executes a command in the image that exists so far and saves the result as a new layer. It has two forms.

```dockerfile
RUN apt-get update && apt-get install -y curl
RUN ["/usr/bin/python3", "-m", "compileall", "/app"]
```

The **shell form** runs through `/bin/sh -c`, so `&&`, variables and pipes work. The **exec form**, a list in JSON, starts the program directly without a shell. For `RUN`, the shell form is normal.

This is the usual pattern for installing system packages on Debian and Ubuntu:

```dockerfile
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
    && rm -rf /var/lib/apt/lists/*
```

Every part has a reason. `update` and `install` stand in one instruction, because each instruction is cached. If `update` were a line of its own, Docker would use its old result for months, and a new package in the second line would not be found. `--no-install-recommends` leaves out packages that you did not ask for. The last line deletes the package lists in the same layer, so that they never count. The packages are sorted, one per line, so that changes are easy to review. On Alpine, `apk add --no-cache curl` does all of this in one command.

### Longer scripts

With a **here-document** you can write several commands without backslashes:

```dockerfile
RUN <<EOF
set -e
apt-get update
apt-get install -y --no-install-recommends curl
rm -rf /var/lib/apt/lists/*
EOF
```

`set -e` is important here. Without it, the shell goes on after a failed line, and only the last command decides whether the step succeeded.

A similar trap hides in pipes. In `RUN curl https://example.com/x | tar x`, the result of the pipe is the result of `tar`. If `curl` fails, the step may still look fine. In an image with bash, put `SHELL ["/bin/bash", "-o", "pipefail", "-c"]` before it, and any failing part stops the build.

### Exercise

Find four problems in this Dockerfile and write a better version: `FROM ubuntu`, `RUN apt-get update`, `RUN apt-get install -y python3 curl`, `RUN cd /opt/tool`, `ADD . .`, `CMD ["python3", "tool.py"]`.

### Solution

```dockerfile
FROM ubuntu:24.04
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/tool
COPY . .
CMD ["python3", "tool.py"]
```

The base had no version. The package list was cached separately from the installation. `RUN cd` had no effect, so the files landed in the root directory. `ADD` was used without need. In addition, `curl` was installed although nothing used it.

### Key points

- Name a version in `FROM`, and use `WORKDIR` instead of `RUN cd`.
- Use `COPY` for files, and `ADD` only for archives and checked downloads.
- Update, install and clean up in a single `RUN`.
- In scripts with several commands, make sure that a failure stops the build.

### Questions

Question: What is the difference between COPY and ADD?
Answer: Both copy files into the image. ADD also unpacks local tar archives and can fetch URLs and Git repositories. Because of this hidden behavior, use COPY by default and ADD only when you need one of these features.

Question: Why should apt-get update and apt-get install be in the same RUN instruction?
Answer: Each instruction is cached on its own. If update is a separate line, Docker reuses its old package lists when only the install line changes, and the installation gets old versions or fails. In one instruction, both run together.

Question: Why does RUN cd /app not change the directory for the next line?
Answer: Every RUN starts a new shell in a new temporary container, and only file changes are saved. The current directory is a property of the ended shell. WORKDIR stores the directory in the image configuration, so it applies to all later instructions and to the container.

Question: A RUN step with curl piped into tar succeeds, although the download failed. How can that be?
Answer: The shell reports the result of the last command in the pipe, so the failure of curl is lost. Use a shell with pipefail, or download to a file first and check it, best with a checksum.

## CMD and ENTRYPOINT
Two instructions say what runs when a container starts, and they are confused more often than anything else in Docker. The difference decides whether people can use your image comfortably, and whether your program ends cleanly.

### CMD is a default

`CMD` gives a default command. Anything that you write after the image name replaces it completely.

```dockerfile
FROM python:3.13-slim
WORKDIR /app
COPY app.py .
CMD ["python", "app.py"]
```

`docker run greeter` starts the server. `docker run -it greeter bash` starts a shell instead, and `python app.py` is not run at all. This is comfortable for applications. If there are several `CMD` lines, only the last one counts.

### ENTRYPOINT is fixed

`ENTRYPOINT` names the program that always runs. What you write after the image name is added to it as arguments, and `CMD` then supplies default arguments.

```dockerfile
FROM alpine:3.22
RUN apk add --no-cache curl
ENTRYPOINT ["curl", "--silent"]
CMD ["--help"]
```

With this image, `docker run mycurl https://example.com` runs `curl --silent https://example.com`. Without an argument it runs `curl --silent --help`. The image behaves like a command. To replace the entry point, for example to look inside, use `docker run -it --entrypoint sh mycurl`.

| ENTRYPOINT | CMD | `docker run image` | `docker run image x` |
|---|---|---|---|
| none | `["a"]` | `a` | `x` |
| `["e"]` | none | `e` | `e x` |
| `["e"]` | `["a"]` | `e a` | `e x` |

For an application of your own, a simple `CMD` is enough in most cases. Use `ENTRYPOINT` for tools, and for images that need a start script.

> If you set `ENTRYPOINT` in your Dockerfile, a `CMD` that came from the base image is reset. Write your own `CMD` if you need one.

### Shell form and exec form

Both instructions can be written in two ways, and here the difference matters much more than with `RUN`.

```dockerfile
CMD python app.py
CMD ["python", "app.py"]
```

The first is the shell form. Docker runs `/bin/sh -c "python app.py"`. The main process of the container is then often the shell, and your program is its child. The second is the exec form. Your program itself is the main process, with the number 1.

`docker stop` sends the signal SIGTERM only to process 1. A shell does not pass it on to its child. So with the shell form, your program never hears that it should stop. After 10 seconds it is killed in the middle of its work. Some shells replace themselves with the program when there is only one simple command, but do not depend on that. Use the exec form.

The exec form has no shell, so it does not expand variables. `CMD ["echo", "$HOME"]` prints `$HOME` as it stands. If you need a variable, let your program read it, or start a shell on purpose and use `exec`:

```dockerfile
CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:$PORT app:app"]
```

`exec` replaces the shell with the program, so gunicorn becomes process 1 and gets the signals.

The exec form is JSON. It needs double quotes. With single quotes, Docker does not recognize a list and treats the whole line as a shell command, which then fails in a confusing way.

### An entry point script

Many images prepare something at the start: they write a configuration file from variables or check that a setting exists. The usual pattern is a small script that ends with `exec "$@"`.

```bash
#!/bin/sh
set -e

if [ -z "$DATABASE_URL" ]; then
  echo "DATABASE_URL is not set" >&2
  exit 1
fi

exec "$@"
```

```dockerfile
COPY --chmod=755 entrypoint.sh /usr/local/bin/
ENTRYPOINT ["entrypoint.sh"]
CMD ["python", "app.py"]
```

`"$@"` stands for all arguments of the script. That is the `CMD`, or whatever the user wrote after the image name. So the check always runs, and the command can still be replaced. You can simulate what happens without Docker:

```bash
cat > entrypoint.sh <<'EOF'
#!/bin/sh
echo "checks done"
exec "$@"
EOF
chmod +x entrypoint.sh
./entrypoint.sh echo "default command"
./entrypoint.sh printf '%s-%s\n' other command
```

Output:
```text
checks done
default command
checks done
other-command
```

If a container with such a script fails with `exec format error`, the first line of the script, `#!/bin/sh`, is probably missing. If it says `no such file or directory` although the file is there, the file may have Windows line ends, so that Linux looks for a program called `sh` with an invisible character at the end.

### Exercise

An image should run a backup tool. `docker run backup` shows the help. `docker run backup /data /target` runs the tool with these two folders. The tool is a script `/usr/local/bin/backup.sh` that accepts `--help`. Write the last two lines of the Dockerfile.

### Solution

```dockerfile
ENTRYPOINT ["/usr/local/bin/backup.sh"]
CMD ["--help"]
```

The entry point is fixed, and the default argument `--help` is replaced as soon as the user gives others.

### Key points

- `CMD` is a default that the user replaces, and `ENTRYPOINT` is the fixed program that receives arguments.
- Use the exec form, so that your program is process 1 and receives SIGTERM.
- The exec form expands no variables and needs double quotes.
- An entry point script ends with `exec "$@"`.

### Questions

Question: What is the difference between CMD and ENTRYPOINT?
Answer: ENTRYPOINT is the program that always runs, and arguments after the image name are added to it. CMD is a default that those arguments replace. Used together, CMD gives the default arguments of the entry point.

Question: What is the difference between RUN and CMD?
Answer: RUN executes while the image is built, and its result is saved in a layer. CMD executes nothing during the build. It records the command that runs each time a container starts.

Question: Why should you prefer the exec form of CMD?
Answer: With the shell form, a shell is process 1 and your program its child. docker stop sends SIGTERM to process 1, and the shell does not forward it, so the program is killed after the waiting time. With the exec form the program is process 1 and can end cleanly.

Question: What does exec "$@" at the end of an entry point script do?
Answer: "$@" is the list of arguments, which is the CMD or the command that the user gave. exec replaces the shell with that command, so it becomes process 1 and receives signals directly.

## ENV, ARG and the other instructions
Your program needs settings, and sometimes the build needs settings too. Docker has one instruction for each case. This lesson explains the two, and then the remaining instructions, some of which you will write often and others only read.

### ENV: variables for the container

```dockerfile
ENV PYTHONUNBUFFERED=1 \
    APP_PORT=8000
```

`ENV` sets an environment variable for all later build steps and for every container of the image. It is a good place for defaults. A user can override it with `docker run -e APP_PORT=9000`. The first variable in the example tells Python to print immediately and not to collect its output, so that the logs appear at once.

### ARG: variables for the build

```dockerfile
ARG APP_VERSION=dev
RUN echo "$APP_VERSION" > /app/version.txt
```

```bash
docker build --build-arg APP_VERSION=2.4.1 -t shop-api:2.4.1 .
```

`ARG` exists only during the build. A running container does not see it. If the program needs the value later, hand it on with `ENV APP_VERSION=$APP_VERSION`.

There are two rules about its place. An `ARG` before the first `FROM` can be used only in `FROM` lines. And each stage must declare its own arguments, or repeat the global one without a value:

```dockerfile
ARG PYTHON_VERSION=3.13
FROM python:${PYTHON_VERSION}-slim
ARG PYTHON_VERSION
RUN echo "built with $PYTHON_VERSION"
```

Without the second `ARG`, the variable is empty in the last line. If an `ENV` and an `ARG` have the same name, `ENV` wins.

| Question | `ARG` | `ENV` |
|---|---|---|
| Visible during the build | yes, after its line | yes, after its line |
| Visible in the container | no | yes |
| Set from outside | `--build-arg` at build time | `-e` at run time |
| Safe for secrets | no | no |

> Neither is a place for passwords. `docker history` shows build arguments that were used in a `RUN` step, and `docker inspect` shows every `ENV`. Use BuildKit secrets for the build and files or a secret store for the running program.

### USER: not as root

```dockerfile
RUN useradd --system --uid 10001 --no-create-home app
COPY --chown=app:app . /app
USER app
CMD ["python", "app.py"]
```

By default the program runs as root inside the container. `USER` changes this for all later `RUN`, `CMD` and `ENTRYPOINT` lines and for `docker exec`. So install packages before it. A program without root rights could in the past not open ports below 1024. Current versions of Docker allow it inside a container, but the custom is to use a high port such as 8080. The security chapter returns to this instruction.

### HEALTHCHECK and STOPSIGNAL

```dockerfile
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1
STOPSIGNAL SIGQUIT
```

`HEALTHCHECK` tells Docker how to test whether the program works, beyond "the process exists". `STOPSIGNAL` changes the signal that `docker stop` sends, for programs that want another one than SIGTERM. A later lesson uses both.

### VOLUME

`VOLUME /var/lib/data` says that this directory holds data. If the user mounts nothing there, Docker creates an anonymous volume at each start. That protects the data of careless users, and it fills disks with nameless volumes. In your own images, leave `VOLUME` out and document the path instead.

### LABEL, SHELL and ONBUILD

`LABEL` adds information that people and tools can read. There are agreed names for it:

```dockerfile
LABEL org.opencontainers.image.source="https://git.example.com/team/shop" \
      org.opencontainers.image.version="2.4.1"
```

You can filter by labels, as in `docker ps --filter label=team=shop`. `SHELL` replaces the shell for later `RUN` lines. `ONBUILD` stores an instruction that runs when somebody uses your image as a base. It does things that the reader of the other Dockerfile cannot see, so avoid it. The old instruction `MAINTAINER` was replaced by a label.

### The first line

```dockerfile
# syntax=docker/dockerfile:1
```

This special comment must be the first line. It tells BuildKit to load the current version of the Dockerfile language, so that newer features work even with an older engine. It is good practice to have it in every file.

### All instructions

| Instruction | Runs or applies | Makes a layer with files |
|---|---|---|
| `FROM` | starts a stage | takes over those of the base |
| `RUN` | during the build | yes |
| `COPY`, `ADD` | during the build | yes |
| `WORKDIR` | build and container | only if it creates the directory |
| `ENV`, `USER`, `SHELL` | build and container | no |
| `ARG` | build only | no |
| `CMD`, `ENTRYPOINT` | at container start | no |
| `EXPOSE`, `LABEL` | information | no |
| `HEALTHCHECK`, `STOPSIGNAL`, `VOLUME` | at run time | no |

`docker build --check .` reads your Dockerfile and warns about frequent mistakes, such as secrets in `ENV` or a `CMD` in shell form, without building anything.

### Exercise

A team wants the Git commit to be visible in the running program as the variable `GIT_SHA`, and also as a label of the image. The value is known only when the pipeline builds. Write the lines of the Dockerfile and the build command.

### Solution

```dockerfile
ARG GIT_SHA=unknown
ENV GIT_SHA=$GIT_SHA
LABEL org.opencontainers.image.revision=$GIT_SHA
```

```bash
docker build --build-arg GIT_SHA="$(git rev-parse HEAD)" -t shop-api .
```

`ARG` receives the value, and `ENV` hands it on to the container. Put these lines near the end of the file. The value changes with every commit, and each step after it must run again.

### Key points

- `ARG` exists during the build, `ENV` also in the container.
- Neither may hold a secret, because history and inspect show them.
- `USER` makes the program run without root rights.
- `EXPOSE` and `LABEL` are information, and `docker build --check` finds common mistakes.

### Questions

Question: What is the difference between ARG and ENV?
Answer: ARG is a variable for the build and is set with --build-arg. It is not present in the running container. ENV is stored in the image and is visible both in later build steps and in the container, where docker run -e can override it.

Question: You declare ARG VERSION before FROM and use it in a RUN line. It is empty. Why?
Answer: An ARG before the first FROM belongs to no stage and can be used only in FROM lines. Repeat ARG VERSION without a value inside the stage, and it takes over the global value.

Question: Is it safe to pass a token as a build argument if no later step prints it?
Answer: No. The values of build arguments that a RUN step used appear in the history of the image, and tools may record them in the build information. Use a BuildKit secret mount, which makes the value available to one step only and stores it nowhere.

Question: Why do many people advise against VOLUME in a Dockerfile?
Answer: Each container without a mount at that path creates an anonymous volume. These pile up and nobody knows what they contain. Also, whoever uses your image as a base cannot take the instruction back. It is better to document the path and let the user mount a named volume.
