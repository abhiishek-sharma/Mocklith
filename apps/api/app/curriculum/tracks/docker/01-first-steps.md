---
title: First steps with containers
level: basic
---

## What a container is and which problem it solves
You write a program on your laptop, and it works. On a colleague's machine it fails, because another version of Python is installed there. On the server it fails in a different way, because a system library is missing. Each machine is a little different, and your program depends on those differences without saying so.

Docker solves this by packing the program together with everything it needs: the runtime, the libraries, the files and the command that starts it. The package is called an **image**. When you start it, you get a **container**: your program, running with its own files, its own network and its own list of processes.

### A container is a normal process

This is the most important sentence of the course. A container is one or more ordinary Linux processes. The **kernel**, which is the core of the operating system, starts them with a limited view. The process sees only the files of its image, only its own network and only the processes of its container. The kernel can also limit how much memory and CPU it may use.

There is no second operating system that boots. The files in an image may come from Debian or Alpine, but only the files. The kernel is the one of the host, for all containers together. You can see this yourself when Docker is installed:

```bash
docker run --rm alpine uname -r
docker run --rm debian uname -r
```

`uname -r` prints the version of the kernel. Both containers print the same version, although their files come from two different Linux distributions.

### Compared with a virtual machine

A **virtual machine** has virtual hardware and boots a complete operating system with its own kernel. A program called the hypervisor shares the real hardware between the machines.

| Point | Container | Virtual machine |
|---|---|---|
| Kernel | shared with the host | its own |
| Start | usually well under a second | several seconds to a minute |
| Memory | what the program uses | the program plus a whole system |
| Size | megabytes to a few hundred megabytes | often gigabytes |
| Isolation | weaker, a kernel bug can affect all | stronger |
| Other operating systems | must fit the kernel of the host | any |

The two are often used together. A cloud provider rents you virtual machines, and you run many containers on each of them.

### What about macOS and Windows

Linux containers need a Linux kernel. On macOS and Windows, Docker Desktop therefore runs a small Linux virtual machine in the background, and all your containers run in it. You rarely notice this, but it explains two things. Reading many files from your own disk inside a container is slower there. And the "host" that a container sees is that virtual machine, not your laptop. Windows also has its own containers for Windows programs, which need a Windows host. This course is about Linux containers.

### The words you need

- **Image**: a read-only package with files and settings. It can be copied to any machine.
- **Container**: a running or stopped instance of an image. One image can have many containers.
- **Dockerfile**: a text file with the steps that build an image.
- **Registry**: a server that stores images, such as Docker Hub or a private one in your company.
- **Host**: the machine on which the containers run.

The usual path is always the same:

```text
Dockerfile  -- build -->  image  -- push -->  registry
                                                 |
                                               pull
                                                 v
                          container  <-- run --  image on the server
```

The image that was tested is exactly the image that runs in production. Nothing is installed on the server at the time of a release, so nothing can go wrong there.

### What containers do not solve

A container does not make a slow program fast, and it does not make unsafe code safe. It does not keep your data: files written inside a container are lost when the container is removed, unless you store them in a volume, which a later chapter explains. And Docker on one machine does not move containers when that machine breaks. That is the job of an orchestrator such as Kubernetes.

Containers are a poor choice for programs that need their own kernel modules or a full desktop, and for running code from strangers without further protection.

### Exercise

Decide for each case whether you would use a container, a virtual machine or both: a Python API that three developers work on; an old accounting program that runs only on Windows, on a Linux server; code that unknown people upload to your website; ten small services on one cloud server.

### Solution

The API is a clear case for a container, since all three then have the same Python and libraries. The accounting program needs a Windows kernel, so it needs a virtual machine. Code from strangers needs the stronger wall of a virtual machine, often a small one per user, or a container runtime with extra isolation. The ten services run as containers on the cloud server, which is itself a virtual machine, so there you use both.

### Key points

- An image is a package with a program and all it needs, and a container is a running instance of it.
- A container is a group of normal processes with a limited view, on the kernel of the host.
- A virtual machine boots its own kernel, so it isolates better and starts slower.
- The same image goes from the laptop through testing to production.

### Questions

Question: What is the difference between a container and a virtual machine?
Answer: A virtual machine has virtual hardware and boots its own kernel and operating system. A container is a set of processes on the kernel of the host, which are kept apart by features of that kernel. So containers start faster and use less memory, but their isolation is weaker.

Question: What is the difference between an image and a container?
Answer: An image is a read-only package with files and a default command. A container is an instance of that image, running or stopped, with its own thin writable layer. You can start many containers from one image.

Question: Can you run a container with Windows programs on a Linux host?
Answer: No. A container uses the kernel of its host, and Windows programs need a Windows kernel. The other direction works on a desktop only because Docker Desktop runs a small Linux virtual machine for Linux containers.

Question: Why does the phrase "it works on my machine" matter less with containers?
Answer: The image holds the runtime, the libraries and the settings along with the program, and the same image is used on every machine. Differences remain only in what is outside the image: the kernel, the processor type, the configuration and the data.

## Installing Docker and running a first container
You need Docker on a machine of your own to learn it. This lesson shows what gets installed, what happens when you type the first command, and what the first error messages mean.

### Getting Docker

On macOS and Windows, install Docker Desktop. It contains everything in one program: the Linux virtual machine, the engine, the command line and Compose.

On a Linux server or desktop, install Docker Engine from the package repository of Docker. The packages are `docker-ce`, `docker-ce-cli`, `containerd.io`, `docker-buildx-plugin` and `docker-compose-plugin`. Many distributions also have a package of their own, often called `docker.io`, which is usually older. Then check the installation:

```bash
docker version
docker run hello-world
```

The second command prints a text that begins like this:

```text
Hello from Docker!
This message shows that your installation appears to be working correctly.
```

### Client and daemon

`docker` on the command line is only a **client**. The work is done by the **Docker daemon**, a program called `dockerd` that runs in the background. The client sends it requests over an API. On Linux this goes through a special file, the socket `/var/run/docker.sock`.

```text
docker (client)  -- API over the socket -->  dockerd (daemon)
                                               |- pulls and stores images
                                               |- creates networks and volumes
                                               '- starts containers
```

That is why `docker version` prints two parts, Client and Server. If only the client part appears, followed by an error, then the client works and the daemon cannot be reached.

| Message | Cause |
|---|---|
| `Cannot connect to the Docker daemon` | the daemon is not running, or you use the wrong address |
| `permission denied while trying to connect` | your user may not use the socket |
| `command not found: docker` | the client is not installed |

On Linux, `sudo systemctl status docker` shows whether the daemon runs. To use Docker without `sudo`, people add their user to the group `docker`:

```bash
sudo usermod -aG docker "$USER"
```

Log out and in again for it to take effect. Know what this means: a member of this group can start a container that mounts the whole disk of the host, so the group is as powerful as root. On a shared server, give it to nobody who should not be an administrator.

### What happens in docker run

```bash
docker run -d --name web -p 8080:80 nginx
```

Read the command from left to right.

- `run` creates a container and starts it.
- `-d`, for detached, leaves it in the background and gives your prompt back.
- `--name web` gives it a name. Without this, Docker invents one.
- `-p 8080:80` connects port 8080 of your machine with port 80 in the container.
- `nginx` is the image. Everything after the image name would be the command for the container.

Behind this one line, several things happen:

1. The client sends the request to the daemon.
2. The daemon looks for the image `nginx` on this machine. If it is missing, the daemon pulls it from Docker Hub.
3. It creates a container: a writable layer on top of the image, a network connection and the settings.
4. It starts the command that the image names, here the nginx server.

Open `http://localhost:8080` in a browser, and you see the welcome page of nginx. You did not install a web server, and when you remove the container, nothing is left of it on your system.

```bash
docker ps
docker logs web
docker stop web
docker rm web
```

`docker ps` lists running containers, `docker logs` shows what the program printed, and the last two commands stop and remove it.

> The order matters: options for Docker come before the image name, and arguments for the program come after it. In `docker run nginx -d`, the `-d` goes to nginx, not to Docker.

### Getting help

Every command explains itself: `docker run --help`, `docker image --help`. Commands are grouped by object, as in `docker container ls`, `docker image ls`, `docker volume ls` and `docker network ls`. The older short forms, `docker ps`, `docker images` and `docker rmi`, do the same, and everybody uses them.

### Exercise

Start an nginx container with the name `site` in the background so that you can open it on port 9000 of your machine. Then show its logs, and remove it with a single command although it is still running.

### Solution

```bash
docker run -d --name site -p 9000:80 nginx
docker logs site
docker rm -f site
```

The container still listens on port 80 inside. Only the port on your side changed. `rm -f` stops a running container by force and removes it.

### Key points

- The client `docker` sends requests to the daemon `dockerd`, which does the work.
- `docker run` pulls the image if needed, creates a container and starts it.
- Options for Docker come before the image name, arguments for the program after it.
- Membership in the group `docker` is as powerful as root.

### Questions

Question: What happens step by step when you type docker run nginx?
Answer: The client sends a request to the daemon. The daemon looks for the image locally and pulls it from the registry if it is missing. Then it creates a container with a writable layer, a network connection and the settings, and starts the default command of the image.

Question: You get "Cannot connect to the Docker daemon". What do you check?
Answer: The client works but does not reach the daemon. I check whether the daemon runs, with systemctl status docker on Linux or by starting Docker Desktop, and whether DOCKER_HOST or the current context points to another machine. If the message speaks of permission, my user may not use the socket.

Question: Why is it a risk to add a user to the docker group?
Answer: The daemon runs as root by default, and a member of the group can ask it for anything. For example, a container that mounts the root directory of the host can read and change every file there. So the group gives the same power as root.

Question: What is the difference between docker run -d nginx and docker run nginx -d?
Answer: In the first, -d is an option for Docker and starts the container in the background. In the second, -d stands after the image name, so it is given to the container as its command, and the container fails to start as intended.

## The life of a container
A beginner starts containers, closes the terminal and wonders later why a name is taken, why the disk is full or why a program ended at once. All of this becomes clear when you know the states of a container and what moves it from one to the next.

### One main process

A container lives as long as its **main process**. That is the command which the image names or which you give after the image name. When this process ends, the container stops, even if the program started others.

```bash
docker run alpine echo hello
docker run -d alpine sleep 300
docker run -d ubuntu
```

The first container prints a word and stops at once. The second runs for five minutes. The third surprises people: it stops immediately. The default command of the ubuntu image is a shell, and a shell without a terminal and without input has nothing to do, so it ends. The container is not broken. It did its job.

### States

| State | Meaning | How it gets there |
|---|---|---|
| created | exists, never started | `docker create` |
| running | the main process runs | `docker start`, `docker run` |
| paused | the processes are frozen | `docker pause` |
| restarting | waits for the next try | a restart policy |
| exited | the main process ended | end of the program, `docker stop` |

`docker ps` shows only running containers. `docker ps -a` shows all of them, with their state:

```text
CONTAINER ID   IMAGE    COMMAND        STATUS                     NAMES
3f1c0a7be912   alpine   "sleep 300"    Up 12 seconds              brave_kare
a90b77d1c3e4   alpine   "echo hello"   Exited (0) 2 minutes ago   calm_bose
```

The number in brackets is the **exit code**. 0 means success, and any other number is an error that the program or the kernel reported. You will learn the important ones in the chapter on running containers.

### Stopping and removing are two things

```bash
docker stop web
docker start web
docker restart web
docker rm web
```

`docker stop` asks the main process to end with the signal SIGTERM. If it is still there after 10 seconds, the kernel ends it with SIGKILL. `docker kill` sends SIGKILL at once, so the program cannot save anything.

A stopped container still exists. Its writable layer, its logs and its name are kept, and `docker start` continues with the same files. Only `docker rm` deletes them. This is why the next command fails if you stopped the container but did not remove it:

```text
$ docker run -d --name web nginx
docker: Error response from daemon: Conflict. The container name "/web" is already
in use by container "3f1c...". You have to remove (or rename) that container ...
```

For a short test, use `--rm`. Docker then removes the container as soon as it ends: `docker run --rm alpine date`.

### Containers are replaced, not repaired

Settings such as ports, variables and mounts are fixed when the container is created. You cannot add a port to an existing container. You remove it and start a new one. This sounds clumsy, but it is a strength. A container should be something that you can throw away at any time. The image holds the program, a volume holds the data, and the command or a Compose file holds the settings.

People say that containers should be **ephemeral**, which means short-lived. If a container holds something that you would miss, you put it in the wrong place.

> An exception exists for limits. `docker update` changes memory, CPU and the restart policy of an existing container.

### Many at once

Commands accept several names, and `docker ps -q` prints only the IDs, which makes such lines possible:

```bash
docker stop web api cache
docker rm -f $(docker ps -aq --filter "label=project=demo")
docker container prune
```

The filter chooses containers by a label, a name, a state or an image. `docker container prune` removes all stopped containers, after asking.

### Exercise

Start a container with the name `counter` that runs `sh -c 'echo started >> /log.txt; cat /log.txt; sleep 600'` in the image alpine. Look at its logs, restart it, and look again. Then remove it, start it anew, and look a third time. Explain what you see.

### Solution

```bash
docker run -d --name counter alpine \
  sh -c 'echo started >> /log.txt; cat /log.txt; sleep 600'
docker restart counter
docker logs counter
docker rm -f counter
```

After the restart, the logs hold the line `started` three times: once from the first start, and twice from the second, because the file still held the old line. A restart keeps the writable layer and the logs. After `rm` and a new `run`, there is only one line again. The new container starts from the image, with a fresh layer.

### Key points

- A container runs as long as its main process runs.
- A stopped container keeps its files, logs and name until `docker rm`.
- `docker stop` sends SIGTERM and after 10 seconds SIGKILL.
- Replace containers instead of repairing them, and keep data outside them.

### Questions

Question: You run docker run -d ubuntu and the container stops at once. Why?
Answer: A container lives as long as its main process. The default command of the ubuntu image is a shell, and without a terminal or input the shell ends immediately. Give it a command that keeps running, or use -it for an interactive shell.

Question: What is the difference between docker stop and docker kill?
Answer: docker stop sends SIGTERM, gives the program time to finish, by default 10 seconds, and then sends SIGKILL. docker kill sends SIGKILL at once, unless you choose another signal. Use stop in normal cases, so that the program can close files and connections.

Question: Is data lost when a container is stopped?
Answer: Not by stopping. The writable layer stays and is there after docker start. It is lost when the container is removed, which happens with docker rm, with --rm, and whenever a tool replaces the container for a new version. So important data belongs in a volume.

Question: How do you add a published port to a running container?
Answer: You cannot. Ports, mounts and variables are fixed at creation. Remove the container and start a new one with the additional port. This is harmless if the data is in a volume.

## Working with a running container
A program in a container prints nothing on your screen, and you cannot see its files in your file manager. So you need ways to give it settings, to read what it says, to look inside and to move files in and out. This lesson covers the options and commands that you will use every day.

### Terminal, background and both

Two options belong to `docker run` and to `docker exec`: `-i` keeps the input open, and `-t` gives the program a terminal. Together, as `-it`, they let you work in a shell.

```bash
docker run --rm -it alpine sh
```

You are now in a shell inside a new container. `ls /` shows the files of Alpine, `ps` shows only a few processes, and `exit` ends the shell and with it the container. Use `-i` without `-t` in scripts, when you pipe something in: `cat dump.sql | docker exec -i db psql -U postgres`. A terminal would disturb the data there.

### Running a command in an existing container

`docker exec` starts an additional process in a container that already runs.

```bash
docker exec web nginx -t
docker exec -it web sh
docker exec -u root -it api sh
```

The first tests the configuration of nginx. The second opens a shell to look around. The third does so as root, which helps when the program runs as a normal user and you want to look at a file that it cannot read. When you leave this shell, the container goes on, because its main process is another one.

Some images have no `bash`, and very small ones have no shell at all. Then `docker exec` fails with `executable file not found`. The chapter on debugging shows what to do in that case.

> Never fix a problem by installing or editing something inside a running container. The change lives in the writable layer and disappears with the next replacement. Change the Dockerfile, build, and start a new container.

### Settings through environment variables

Images are the same everywhere, so everything that differs between machines must come from outside. The usual way is **environment variables**, which are names with values that a process receives at its start.

```bash
docker run -d --name db \
  -e POSTGRES_USER=shop \
  -e POSTGRES_PASSWORD=change-me \
  postgres:17
docker run --rm --env-file prod.env my-api
docker run --rm -e LOG_LEVEL alpine env
```

`-e NAME=value` sets one variable. `--env-file` reads a file with one `NAME=value` per line. In that file quotes are not removed, so write `MODE=fast` and not `MODE="fast"`. `-e LOG_LEVEL` without a value takes the value from your own shell. The page of an image in the registry says which variables it understands.

Everybody who can use Docker on the host can read the variables with `docker inspect`. For passwords in production there are better ways, which the lesson on Compose and secrets shows.

### Logs, state and details

| Command | Shows |
|---|---|
| `docker logs -f --tail 50 web` | the last 50 lines, and then new ones as they come |
| `docker logs --since 10m web` | the last ten minutes |
| `docker top web` | processes in the container |
| `docker stats` | CPU, memory and network, live |
| `docker port web` | published ports |
| `docker diff web` | files that were added, changed or deleted |
| `docker inspect web` | everything, as JSON |

`docker inspect` prints a lot. With `--format` you pick a field, by its path in the JSON:

```bash
docker inspect --format '{{.State.Status}} {{.State.ExitCode}}' web
docker inspect --format '{{json .Mounts}}' db
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' web
```

The braces are the template language of Go. `range` goes through all networks of the container and prints the address in each.

### Copying files

```bash
docker cp web:/etc/nginx/nginx.conf ./nginx.conf
docker cp ./report.csv api:/tmp/report.csv
```

`docker cp` copies between the host and a container, in both directions, and works with stopped containers too. That makes it useful after a crash: the container has ended, `exec` is impossible, but you can still copy out a log file or a core dump. It is a tool for looking and not for deploying.

### Options of docker run to remember

| Option | Effect |
|---|---|
| `-d`, `--rm`, `--name` | background, remove at the end, name |
| `-it` | interactive with a terminal |
| `-p host:container` | publish a port |
| `-e`, `--env-file` | environment variables |
| `-v`, `--mount` | volumes and host folders |
| `-w /app` | working directory |
| `-u 1000:1000` | user and group |
| `--network shop` | join a network |
| `--entrypoint sh` | replace the entry point of the image |

### Exercise

Copy the file `/etc/nginx/conf.d/default.conf` out of the image nginx without leaving any container behind. Give one way with `docker cp` and one way without it.

### Solution

```bash
docker create --name tmp nginx
docker cp tmp:/etc/nginx/conf.d/default.conf .
docker rm tmp

docker run --rm nginx cat /etc/nginx/conf.d/default.conf > default.conf
```

`docker create` makes a container without starting it, and its files can already be copied. The second way starts a container whose main process is `cat`, and your shell writes the output to a file on the host.

### Key points

- `docker exec -it name sh` opens a shell beside the main process.
- Settings come from outside, mostly as environment variables.
- `docker logs`, `docker inspect`, `docker stats` and `docker top` answer most first questions.
- `docker cp` also works with stopped containers.

### Questions

Question: What is the difference between docker run and docker exec?
Answer: docker run creates a new container from an image and starts its main process. docker exec starts an additional process in a container that already runs. If that additional process ends, the container goes on.

Question: What do the options -i and -t do?
Answer: -i keeps standard input open, so you can send data to the program. -t gives it a terminal, so that a shell shows a prompt and handles keys. Use both for interactive work, and only -i when you pipe data into the container.

Question: A container crashed and you need a file from it. docker exec does not work. What do you do?
Answer: exec needs a running container. docker cp also works with a stopped one, so I copy the file out with docker cp name:/path . as long as the container was not removed. This is also a reason not to use --rm while I investigate.

Question: Why should you not install a missing package with docker exec in production?
Answer: The change goes only into the writable layer of this one container. The image does not have it, so the next container, after a release or a restart on another machine, is again without it. The package belongs in the Dockerfile.
