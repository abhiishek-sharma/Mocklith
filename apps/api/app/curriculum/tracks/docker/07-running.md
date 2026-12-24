---
title: Running and debugging containers
level: intermediate
---

## Logs and logging drivers
At three in the morning, the log is often the only witness. In a container, a log file inside the file system is a bad place: it is lost with the container, it fills the disk, and you need a shell to read it. Containers have a simpler rule.

### Write to standard output

A program in a container writes its log to standard output and standard error, as if it were running in a terminal. Docker collects both streams, and `docker logs` shows them. The program knows nothing about files, rotation or servers for logs.

```bash
docker logs --since 15m --timestamps api
docker logs --tail 100 -f api
docker logs api 2>&1 | grep -i error
```

The third line has `2>&1` for a reason. Docker keeps the two streams apart, and without it `grep` would see only standard output, while error messages usually go to standard error.

If a program insists on files, create a link to the output in the Dockerfile. The official nginx image does this:

```dockerfile
RUN ln -sf /dev/stdout /var/log/nginx/access.log \
    && ln -sf /dev/stderr /var/log/nginx/error.log
```

### Why the log stays empty

Many languages collect output in a buffer when it does not go to a terminal. The program prints, but the text appears minutes later, or never if the program crashes. In Python, set `ENV PYTHONUNBUFFERED=1`. A second reason is a program that starts itself in the background as a service. Then its output is detached from the container. Start it in the foreground, for example with `nginx -g 'daemon off;'`.

### The driver decides where the text goes

A **logging driver** takes the output and stores or sends it.

| Driver | Stores or sends to | `docker logs` works |
|---|---|---|
| `json-file` | a file per container, the default | yes |
| `local` | compact files with rotation built in | yes |
| `journald` | the journal of systemd | yes |
| `syslog`, `fluentd`, `gelf`, `awslogs` | a remote service | from a small local copy |
| `none` | nowhere | no |

The default driver `json-file` has **no size limit**. A container that writes a lot fills the disk, and then the database on the same host stops too. This is one of the most frequent failures of simple Docker servers. Set limits for all containers in `/etc/docker/daemon.json`:

```json
{
  "log-driver": "local",
  "log-opts": {
    "max-size": "20m",
    "max-file": "5"
  }
}
```

Each container now keeps at most five files of 20 megabytes. After a change, restart the daemon. The setting applies only to containers that are created afterwards, so replace the old ones. For a single container, use `docker run --log-opt max-size=20m --log-opt max-file=5`.

### Collecting logs from many hosts

With more than one server, you want all logs in one place. The common design is an agent on each host that reads the files of all containers and sends them to a search system. This is better than sending directly from the driver. If the target of a remote driver is not reachable, a container may fail to start, or may block when it writes, unless you set `mode=non-blocking`, and then lines can be lost.

### What a good log line looks like

Machines will read your logs, so write one JSON object per line, with the same names everywhere.

```python
import json
import sys


def log(level, message, **fields):
    line = {"level": level, "message": message, **fields}
    print(json.dumps(line), file=sys.stdout, flush=True)


log("info", "order created", order_id=4711, duration_ms=38)
log("error", "card refused", order_id=4711, code="expired")
```

Output:
```text
{"level": "info", "message": "order created", "order_id": 4711, "duration_ms": 38}
{"level": "error", "message": "card refused", "order_id": 4711, "code": "expired"}
```

In a real program, add the time and an identifier for the request. `flush=True` sends each line at once. Now the search "all errors for order 4711" is easy. Avoid messages over several lines, such as a raw stack trace, because each line becomes an entry of its own. And never log passwords, tokens or full card data.

### Events

Docker itself also has something to tell. `docker events --since 1h` lists what happened to containers: `start`, `die`, `oom`, `health_status`. This is how you find out that a container restarted ten times during the night.

### Exercise

A server with 50 GB is full. `docker system df` shows 8 GB. `sudo du -xh --max-depth=1 /var/lib/docker | sort -h` shows 35 GB in `containers`. Explain, free the space without stopping the service, and prevent it for the future.

### Solution

The folder `containers` holds the log files of the default driver. Find the large file and empty it. Do not delete it, because Docker still has it open, and the space would not be freed:

```bash
sudo sh -c 'ls -lhS /var/lib/docker/containers/*/*-json.log | head'
sudo truncate -s 0 /var/lib/docker/containers/<id>/<id>-json.log
```

This is an exception to the rule never to touch these files, and only an emergency measure. Afterwards, set `max-size` and `max-file` for the daemon, restart it at a quiet time and create the containers again. Then ask why the program writes so much.

### Key points

- Programs in containers log to standard output and standard error.
- The default driver has no size limit, so set `max-size` and `max-file`.
- New log settings apply only to containers that are created afterwards.
- One JSON object per line makes logs easy to search.

### Questions

Question: Where should an application in a container write its logs, and why?
Answer: To standard output and standard error. Docker or the platform collects them from there, so the application needs no files, no rotation and no knowledge of the log system. Files inside the container would be lost with it and fill the disk.

Question: docker logs shows nothing, although the Python program prints. What do you check?
Answer: Probably the output is buffered, because it does not go to a terminal. Set PYTHONUNBUFFERED=1 or flush after printing. Otherwise the program may write to a file, run in the background, or use a logging driver that docker logs cannot read.

Question: What is the risk of the default logging driver on a server?
Answer: json-file writes everything to files without a size limit or rotation. One talkative container can fill the disk and bring down all others. Set max-size and max-file in the daemon configuration, or use the driver local.

Question: You added log limits to daemon.json and restarted Docker, but one log file keeps growing. Why?
Answer: The settings apply to containers that are created after the change. The old container keeps the settings from its creation. Remove it and create it again.

## Memory, CPU and exit codes
By default, a container may use all memory and all processors of the host. One program with a memory leak then takes the whole server down. Limits keep the damage small. But a limit changes how your program behaves, so you must know what happens at the border.

### Setting limits

```bash
docker run -d --name api --memory 512m --cpus 1.5 --pids-limit 200 shop-api
docker stats --no-stream api
docker update --memory 1g --memory-swap 1g api
```

```yaml
services:
  api:
    image: shop-api
    mem_limit: 512m
    cpus: 1.5
    pids_limit: 200
```

`docker stats` shows the current use beside the limit. `docker update` changes the limits of a running container.

### Memory: hard, with a sudden end

If a container needs more memory than its limit and the kernel cannot free any, for example from cached files, the kernel kills a process in it. This is the **OOM killer**, for "out of memory". The program gets no warning and writes no last message. Usually the main process is hit, and the container ends with exit code 137.

```bash
docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}' api
```

It prints `true 137` in this case. If you set only `--memory`, the container may also use swap space of the same size, if the host has swap. Set `--memory-swap` to the same value as `--memory` to forbid it. If the **host** itself runs out of memory, the kernel can kill any process, even one in a container without a limit. Then `OOMKilled` may be false, and the kernel log of the host (`sudo dmesg`) tells the story.

### CPU: soft, it only gets slower

`--cpus 1.5` allows 150 milliseconds of processor time in each period of 100 milliseconds, spread over all cores. When the time is used up, the processes wait for the next period. This is called **throttling**. Nothing is killed, but answers get slow, sometimes in an odd rhythm.

`--cpu-shares 512` is a weight and not a limit. It matters only when the processors are busy. A container with 1024 shares then gets twice as much as one with 512.

### Does the program know its limit?

Memory limits confuse programs that ask the operating system for the size of the machine. They see the whole host.

| Runtime | Behavior | What to set |
|---|---|---|
| Java | reads the container limit, uses 25 percent of it for the heap by default | `-XX:MaxRAMPercentage=75` |
| Node.js | the heap limit may not fit a small container | `--max-old-space-size=384` |
| Go | does not know the memory limit | `GOMEMLIMIT=450MiB` |
| Python | `os.cpu_count()` counts the processors of the host | the number of workers by hand |

The last row is a common cause of memory trouble. A server that starts "two workers per processor" on a machine with 64 cores starts 128 of them in a container with half a gigabyte. Give the number explicitly.

Leave room between the heap and the limit. A process also needs memory for threads, buffers and libraries. With a limit of 512 MB, a heap of about 380 MB is a sensible start. Then measure under real load.

### Exit codes

When a container has ended, its exit code is the first clue. `docker ps -a` shows it.

| Code | Meaning | First thing to look at |
|---|---|---|
| 0 | the program ended as planned | does it stay in the foreground? |
| 1, 2, ... | an error in the program | `docker logs` |
| 125 | `docker run` itself failed | a wrong option |
| 126 | the command cannot be executed | the mode of the file |
| 127 | the command was not found | spelling, `PATH`, the image |
| 137 | ended by SIGKILL | memory, or `docker stop` ran out of time |
| 139 | invalid memory access | native code, or a wrong base image |
| 143 | ended by SIGTERM | a normal stop |

Codes above 128 are built by a rule: 128 plus the number of the signal. SIGKILL is 9, so 137. SIGTERM is 15, so 143. You can check this in any shell:

```bash
sh -c 'kill -TERM $$'
echo "SIGTERM: $?"
sh -c 'kill -KILL $$'
echo "SIGKILL: $?"
sh -c 'no-such-command' 2>/dev/null
echo "not found: $?"
```

Output:
```text
SIGTERM: 143
SIGKILL: 137
not found: 127
```

Code 137 has two common causes, so do not say "memory" at once. If `OOMKilled` is false and somebody stopped the container, the program probably ignored SIGTERM.

### Exercise

A Java service runs with `--memory 1g`. It dies every few hours with 137, and `OOMKilled` is `true`. The start command has `-Xmx1g`. Explain the cause, and propose a setting.

### Solution

`-Xmx1g` allows the heap alone to grow to the full limit of the container. The Java process also needs memory for classes, threads and the compiler, so in total it passes 1 GB and is killed. Replace the fixed number by a share: `-XX:MaxRAMPercentage=70`. The heap is then about 700 MB, and it changes along with the limit. If the program really needs a heap of 1 GB, raise the container limit to about 1.4 GB. If the use grows without end at any size, look for a leak with a heap dump.

### Key points

- Over the memory limit a process is killed, over the CPU limit it only gets slower.
- Exit codes above 128 are 128 plus the signal, so 137 is SIGKILL and 143 is SIGTERM.
- 137 means either too little memory or a program that ignored SIGTERM.
- Set the heap below the container limit, and give the number of workers explicitly.

### Questions

Question: What happens when a container exceeds its memory limit, and what when it exceeds its CPU limit?
Answer: Memory: the kernel kills a process in the container, usually the main one, and it ends with exit code 137 and OOMKilled true. CPU: the processes are paused until the next period, so the program becomes slower but keeps running.

Question: A container ended with code 137, but OOMKilled is false. What are possible reasons?
Answer: Somebody or something sent SIGKILL. Typically docker stop waited 10 seconds for a program that did not react to SIGTERM, or docker kill was used. The host as a whole may also have run out of memory, which appears in its kernel log.

Question: Why should you set the number of workers yourself in a container?
Answer: Many programs compute it from the number of processors, and they see those of the host, not the CPU limit. On a large host they start far too many processes, which waste memory and compete for the small share of CPU time.

Question: What does --cpu-shares do, compared with --cpus?
Answer: --cpus is a hard limit that also applies when the host is idle. --cpu-shares is a relative weight that matters only when containers compete for the processors. With free capacity, a container with few shares can still use everything.

## Health checks, restarts and clean shutdown
A process can exist and still be useless, because it waits forever for a lock. A server can restart at night, and nobody is there to start the containers. And each release stops containers while users are waiting for answers. Three mechanisms take care of this.

### Health checks

A **health check** is a command that Docker runs in the container at regular intervals. Exit code 0 means healthy, 1 means unhealthy.

```dockerfile
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD ["python", "/app/check.py"]
```

`curl` is missing in many slim images, so the example uses Python, which is there anyway. The file `check.py` needs two lines: `import urllib.request` and `urllib.request.urlopen("http://localhost:8000/health", timeout=2)`. If the request fails, Python ends with code 1. The state appears in `docker ps` as `(health: starting)`, `(healthy)` or `(unhealthy)`. After three failures in a row, the state changes to unhealthy. `docker inspect -f '{{json .State.Health}}' api` shows the output of the last checks.

What does Docker do with an unhealthy container? On its own, **nothing**. The restart policy reacts only to a process that ended. The state is used by `depends_on` in Compose, by `docker compose up --wait`, by your monitoring, and by Docker Swarm, which does replace such containers.

The check should answer quickly and test the program itself, and not the database behind it. Otherwise all your services look broken when only one part is.

### Restart policies

```bash
docker run -d --restart unless-stopped --name api shop-api
docker update --restart on-failure:5 worker
```

| Policy | Restarts after a crash | after the end with code 0 | after a reboot of the host |
|---|---|---|---|
| `no` (default) | no | no | no |
| `on-failure[:n]` | yes, at most n times | no | no |
| `always` | yes | yes | yes, even if you had stopped it |
| `unless-stopped` | yes | yes | yes, unless you had stopped it |

For services on a server, `unless-stopped` is the usual choice. Docker waits longer between the tries: 100 milliseconds, then twice as long each time, up to a minute. A container that is always `Restarting` has a real problem. Look at `docker logs`, because a restart repairs nothing by itself.

### Signals and process 1

`docker stop` sends SIGTERM to the main process and waits 10 seconds, then sends SIGKILL. A good program uses this time: it takes no new requests, finishes the running ones, closes its connections and ends.

```python
import signal
import threading

stopping = threading.Event()


def on_term(signum, frame):
    print("got", signal.Signals(signum).name, flush=True)
    stopping.set()


signal.signal(signal.SIGTERM, on_term)
threading.Timer(0.2, lambda: signal.raise_signal(signal.SIGTERM)).start()

jobs = 0
while not stopping.wait(0.05):
    jobs += 1
print("finished the current job, closing connections")
print("worked before the signal:", jobs > 0)
```

Output:
```text
got SIGTERM
finished the current job, closing connections
worked before the signal: True
```

The handler only sets a mark, and the loop ends at a good moment. (The timer stands in for `docker stop` here.) Web servers such as gunicorn, uvicorn and nginx have such handling built in.

Process 1 is special in Linux in two ways. The kernel ignores SIGTERM for it, unless the program has set up a handler. Outside of a container the same program would simply end. And it must clean up child processes that ended, which otherwise remain as **zombies**, entries in the process table without a program. Most applications do not do this. If your program starts other programs, use a tiny init process:

```bash
docker run -d --init --name api shop-api
```

In Compose, write `init: true`. Now process 1 is a small program that passes signals on and cleans up zombies.

### When 10 seconds are not enough

```bash
docker stop --time 60 worker
```

In Compose, this is `stop_grace_period: 60s`. A database needs time to write its data, and a worker may have a long job. If the shutdown always takes exactly the full time, your program does not hear the signal. The usual cause is the shell form of `CMD`, as you saw in the lesson on `CMD` and `ENTRYPOINT`.

### Exercise

`docker compose stop` takes 10 seconds for one service, and its log has no message about a shutdown. The Dockerfile ends with `CMD npm start`. Give the cause and two improvements.

### Solution

`CMD npm start` is the shell form. Process 1 is a shell or `npm`, and `node` runs further down. The signal does not reach it reliably, so Docker waits 10 seconds and kills everything. First, start Node directly with `CMD ["node", "server.js"]`. Second, handle the signal in the program, because as process 1 it would ignore SIGTERM otherwise: `process.on("SIGTERM", () => server.close(() => process.exit(0)))`. Then the service stops as soon as the last request is finished.

### Key points

- A failed health check only changes the state, and Docker itself does not restart the container.
- `unless-stopped` brings services back after a crash and after a reboot.
- Handle SIGTERM, finish the running work and end.
- `--init` adds a small process 1 that forwards signals and removes zombies.

### Questions

Question: What does Docker do when a container becomes unhealthy?
Answer: A plain Docker Engine only shows the state and sends an event. The restart policy reacts only when the process ends. Compose uses the state for the start order, and orchestrators such as Swarm replace the container.

Question: What is the difference between the restart policies always and unless-stopped?
Answer: Both restart the container after any end. They differ after a restart of the daemon or the host: always also starts a container that you had stopped by hand, unless-stopped leaves it stopped.

Question: Why does a program that ends on SIGTERM on your laptop ignore it in a container?
Answer: In the container it is process 1, and the kernel does not apply the default action of a signal to process 1. Only a handler set up by the program counts. Add a handler, or run with --init so that the program is not process 1.

Question: What should an application do when it receives SIGTERM?
Answer: Stop accepting new work, finish or hand back the running work, close database connections and files, and end with code 0. All of this must fit into the grace period, 10 seconds by default, after which SIGKILL follows.

## Debugging a container that fails
A container does not start, or it runs and does not answer. Beginners change random lines and build again. It is faster to follow a fixed order, from the state of the container to the inside of the process.

### Three questions

1. **Does the container exist and run?** `docker ps -a` shows the state and the exit code.
2. **What did it say?** `docker logs name`.
3. **With which settings was it created?** `docker inspect name`.

These three answer most cases. The next steps depend on what you see.

### It ends at once

Look at the exit code and compare it with the table in the lesson on limits. Then open a shell in the same image, but without its normal command:

```bash
docker run --rm -it --entrypoint sh shop-api
```

Now you can look around: does the file exist, is it executable, which variables are set, and what happens when you type the start command by hand? Use the same `-e` and `-v` options as in the real case, because the error often comes from them.

If the state of the broken container itself matters, turn it into a temporary image:

```bash
docker commit api broken-api
docker run --rm -it --entrypoint sh broken-api
```

`docker commit` is good for such an investigation. Do not use it to build images, because nobody can see later how they were made.

| Message | Typical cause |
|---|---|
| `exec: "app": executable file not found in $PATH` | wrong name, or the file is missing in the final stage |
| `permission denied` for the start script | the file is not executable, use `COPY --chmod=755` |
| `exec format error` | wrong processor type, or a script without a first line |
| `no such file or directory` for a file that exists | Windows line ends, or a missing library loader |
| `ModuleNotFoundError`, `Cannot find module` | packages not installed, or hidden by a mount |

### It runs but does not answer

Check from the inside to the outside:

```bash
docker top api
docker exec api sh -c 'cat /proc/net/tcp; env | sort'
docker run --rm --network container:api curlimages/curl -sv localhost:8000/health
docker port api
curl -v http://localhost:8000/health
```

If the request inside the network of the container works, the program is fine, and the problem is in the publishing or outside. If it fails with "connection refused", the program listens on another port or only on another address, or it has not finished starting.

### No shell in the image

With distroless images, `docker exec` cannot help. Attach a second container with tools to the first:

```bash
docker run --rm -it --pid container:api --network container:api \
  --cap-add SYS_PTRACE busybox sh
```

With `--pid`, you see the processes of the API, and `ps` works. Through `/proc/1/root` you can even look into its files, for example `ls /proc/1/root/app`, if your rights suffice. With `--network`, you can test its ports. Newer versions of Docker Desktop include the command `docker debug`, which does something similar.

### It is slow

`docker stats` shows whether the container is at its CPU or memory limit. Look also at the number of processes. Then use the tools of the language, such as a profiler or a thread dump: `docker exec api kill -QUIT 1` makes a Java process print all its threads to the log. If only file access is slow on macOS or Windows, a bind mount with many files is the likely reason.

### It worked yesterday

Ask what is different. A tag that moved is a frequent answer. Compare the digests:

```bash
docker inspect -f '{{.Image}}' api
docker image inspect -f '{{.RepoDigests}}' shop-api:stable
docker events --since 24h --until 0s --filter container=api
docker diff api
```

`docker events` shows restarts and out of memory kills. `docker diff` shows which files the container changed. Unexpected changes there can also be the first sign of an attack.

### The build fails

Build with `--progress=plain`, and read the output of the failed step from the top, since the first error counts. Build up to the stage before it with `--target`, open a shell there, and type the failing command by hand. If the step runs only sometimes, it probably downloads something. Pin the version and add a retry.

### Exercise

`docker ps -a` shows `Exited (127) 5 seconds ago` for your new image. `docker logs` prints `sh: 1: uvicorn: not found`. The Dockerfile has two stages. The first runs `pip install --prefix=/install -r requirements.txt`, and the second has `COPY --from=build /install /opt/install`. What is wrong, and how do you prove it?

### Solution

127 means that the command was not found. The packages were copied to `/opt/install`, so the program is `/opt/install/bin/uvicorn`, and this folder is not in `PATH`. Python would not find the packages there either. Prove it with a shell:

```bash
docker run --rm -it --entrypoint sh shop-api
ls /opt/install/bin
echo "$PATH"
```

The solution is `COPY --from=build /install /usr/local`, which puts everything where this Python looks. A virtual environment, as in the lesson on multi-stage builds, avoids such guesses.

### Key points

- Start with state, exit code, logs and inspect, in this order.
- `--entrypoint sh` opens a shell in an image that fails to start.
- A helper container with `--network container:` and `--pid container:` replaces the missing shell.
- Compare digests when something worked yesterday.

### Questions

Question: A container exits immediately after its start. How do you proceed?
Answer: I look at the exit code with docker ps -a and at docker logs. Then I start the same image with --entrypoint sh and the same variables and mounts, and run the start command by hand. The exit code already separates cases such as command not found, 127, from an error in the program, 1.

Question: How do you debug a container whose image has no shell?
Answer: I start a second container with tools and join the namespaces of the first with --pid container:name and --network container:name. So I can see its processes, test its ports and look at its files through /proc/1/root. An image variant with debug tools is another way.

Question: The program answers inside the container but not from the host. Where is the problem?
Answer: Inside it may listen only on 127.0.0.1, the port may not be published, or the wrong container port was published. I check docker port and the address on which the program listens, and then the firewall if it fails only from outside.

Question: When is docker commit useful, and why not for releases?
Answer: It saves the state of a broken container, so that I can examine it. For releases it is wrong, because the image has no recipe. Nobody can review it, rebuild it or update its base.
