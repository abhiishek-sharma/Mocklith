---
title: Users, storage, networks and pods
level: intermediate
---

## Rootless containers and user namespaces
In a container, `id` says that you are root. On the host, you are a normal user. Both are true, and this explains most surprises with rootless Podman.

### Two numbers for one user

Linux knows users by numbers. A **user namespace** gives a group of processes its own numbering. Number 0 inside can be number 1000 outside. The kernel checks rights with the number **outside**.

Your user has only one number. But an image contains several, such as `www-data` with 33 or `postgres` with 999. So the system reserves a range of extra numbers for you, in two files:

```bash
grep "$USER" /etc/subuid /etc/subgid
podman unshare cat /proc/self/uid_map
```

```text
/etc/subuid:ana:100000:65536
/etc/subgid:ana:100000:65536

         0       1000          1
         1     100000      65536
```

The first lines say: the user `ana` may use 65536 numbers beginning with 100000. The last two lines are the map. Number 0 inside is 1000 outside, which is Ana herself. Numbers from 1 inside begin at 100000 outside. A small program calculates it:

```python
MAP = [(0, 1000, 1), (1, 100000, 65536)]


def outside(inside):
    for start_in, start_out, count in MAP:
        if start_in <= inside < start_in + count:
            return start_out + inside - start_in
    raise ValueError(f"{inside} is not mapped")


for name, uid in {"root": 0, "www-data": 33, "app": 1000}.items():
    print(name, uid, "->", outside(uid))
```

Output:
```text
root 0 -> 1000
www-data 33 -> 100032
app 1000 -> 100999
```

So a file that the user `app` writes in the container belongs to the strange number 100999 on your disk. You may not even be allowed to delete it as Ana. With `podman unshare rm -r data`, you work inside the namespace, where you are root over the whole range.

### Why this is safe

If a process escapes from the container, it has only the rights of its number outside. A root process has the rights of Ana. It can read her files, which is bad, but it cannot change the system or other users. A process with another user in the container has even less: 100999 owns nothing on the host. So `USER` in an image still makes sense in rootless mode.

### Changing the map

| Option | Effect |
|---|---|
| `--userns=keep-id` | your number is the same inside and outside |
| `--userns=keep-id:uid=999,gid=999` | your user appears as 999 inside |
| `--userns=auto` | a separate range for each container |
| `--userns=nomap` | your own user is not mapped at all |

`keep-id` is useful for development. Files that the container writes into your project belong to you. The second form fits images with a fixed user: the process runs as 999 and is still you on the disk. With `auto`, two containers cannot reach each other's files even after an escape. It needs a large range of numbers.

### Requirements and limits

- The files `/etc/subuid` and `/etc/subgid` need an entry for the user. After a change, run `podman system migrate`, so that Podman uses it.
- Images with user numbers above the range fail with "potentially insufficient UIDs or GIDs available". Give the user more numbers.
- Limits for memory and processors need cgroups version 2, which is the standard on current systems.
- Mounting network file systems and some devices is not possible for a normal user.
- A home directory on NFS causes trouble, because the server does not know your extra numbers. Put the storage on a local disk with the setting `graphroot` in `~/.config/containers/storage.conf`.

### Rootful with a namespace

If you must run as root, for example for a special network, you can still use `--userns=auto`. Then root inside is a high number outside, as in rootless mode.

### Exercise

Ana starts `podman run -v ./out:/out image`, and the process in it runs as user 2000. Which number owns the new files on the host? How can she delete them? How can she get files that belong to her?

### Solution

Inside 2000 is outside 100000 + 2000 - 1 = 101999. She deletes them with `podman unshare rm -r ./out`. To own the files herself, she starts the container with `--userns=keep-id:uid=2000,gid=2000`. Then the process still sees itself as 2000, but outside it is Ana. The folder must belong to her too, which it does.

### Key points

- A user namespace maps numbers inside to other numbers outside.
- Root in a rootless container is your own user on the host.
- Other users get numbers from the range in /etc/subuid.
- podman unshare works inside the namespace, for example to delete files.
- keep-id makes files in your project belong to you.

### Questions

Question: A process runs as root in a rootless container and escapes to the host. What can it do?
Answer: It has the rights of the user who started the container. It can read and change this user's files, but it is not root on the host. If the process runs as another user in the container, it has a number that owns nothing outside.

Question: What are /etc/subuid and /etc/subgid for?
Answer: They reserve ranges of extra user and group numbers for each user. Podman maps the users of a container to these ranges. Without an entry, images with more than one user cannot be used properly.

Question: Files written by a container belong to user 100999 on the host. Explain it.
Answer: The process ran as user 1000 inside. In the map, number 1 inside is 100000 outside, so 1000 becomes 100999. To avoid it, use the keep-id option, or work on these files with podman unshare.

## Volumes, file owners and SELinux
"Permission denied" on a mounted folder is the most common problem with Podman. There are only a few possible reasons, and you can check them in a fixed order.

### Two kinds of mounts

```bash
podman volume create shop-data
podman run -d --name db -v shop-data:/var/lib/postgresql/data \
  -e POSTGRES_PASSWORD=practice docker.io/library/postgres:17

podman run --rm -v ./site:/usr/share/nginx/html:ro,Z -p 8080:80 \
  docker.io/library/nginx:stable
```

A **named volume** is managed by Podman. In rootless mode, it is a folder in your home directory. When a new, empty volume is mounted, Podman copies the files of the image into it and sets the owner to fit. So volumes rarely give trouble. Use them for data.

A **bind mount** shows an existing folder of the host in the container. Podman changes nothing about it. So the owner and the label must fit. Use it for source code and configuration.

### Reason one: the owner

The process in the container has a number outside, as the last lesson showed. The normal rules of Linux decide if this number may read or write the folder.

```bash
podman unshare ls -ln ./data
```

This shows the owners as the container sees them. If the program runs as 999 and the folder belongs to 0, it cannot write. The solutions:

| Solution | When |
|---|---|
| `podman unshare chown -R 999:999 ./data` | once, for a folder that only the container uses |
| `-v ./data:/data:U` | Podman changes the owner at each start |
| `--userns=keep-id:uid=999,gid=999` | the folder should stay yours |

`:U` changes the files on the host for real. With a large folder it takes time, and other programs may lose access.

### Reason two: the SELinux label

Red Hat systems and Fedora use **SELinux**. The kernel gives each process and each file a label and checks them **in addition** to the owner. A container process may only touch files with a container label. A folder in your home has another one.

```bash
ls -dZ ./data
```

```text
unconfined_u:object_r:user_home_t:s0 ./data
```

Podman can set the right label with an option at the mount:

- `:z` gives a label that **all** containers may use.
- `:Z` gives a private label for **this** container only. A second container with the same folder is then locked out.

> Never use `:Z` or `:z` on folders such as `/home`, `/etc` or `/var`. The label of all files in them changes, and other programs or even the login stop working.

If you may not change the label, `--security-opt label=disable` switches the check off for this one container. Do not switch off SELinux for the whole system.

### Reason three: groups

You can read a folder because you belong to the group `media`. In the container, this extra group is not mapped, so access fails. The option `--group-add keep-groups` lets the process keep your groups. It works with the runtime `crun`.

### A fixed order for the search

1. Does the path exist? Podman reports it if not.
2. `podman exec web id`: which number has the process?
3. `podman unshare ls -ln`: which owner does the folder have from this view?
4. `ls -Z`, and `sudo ausearch -m avc -ts recent`: did SELinux refuse something?
5. Is the mount read-only?

Do not solve it with `chmod 777`. Every user on the machine could then change the files, and an SELinux problem remains anyway.

### Backup

```bash
podman volume export shop-data --output shop-data.tar
podman volume import shop-data shop-data.tar
```

Stop the container before, or use the dump tool of the database. `podman volume prune` deletes volumes that no container uses. After you deleted a container to replace it, that can include your data, so be careful in scripts.

### Exercise

On a Fedora server, a web container gets "403 Forbidden" for all files in `./site`. The files belong to you and have the mode 0644, and the folder has 0755. On a Debian machine, the same command works. What is the reason, and which option do you add?

### Solution

The rights are fine, and Debian, which does not use SELinux by default, shows it. On Fedora, the label of the folder does not allow containers. Add `:Z` if only this container uses the folder, or `:z` if several do: `-v ./site:/usr/share/nginx/html:ro,Z`. The audit log confirms it with an entry of the type AVC that names `container_t`.

### Key points

- Named volumes get the right owner by themselves, and bind mounts do not.
- Check the owner with podman unshare ls -ln.
- On SELinux systems, the label must fit too: z for shared and Z for private.
- Never relabel system folders, and never use chmod 777 as a solution.

### Questions

Question: What is the difference between :z and :Z?
Answer: Both change the SELinux label of the mounted folder so that containers may use it. The small letter gives a label that all containers share. The capital letter gives a private one for this container, so another container cannot read the folder.

Question: The owner of a folder is right, but the container still gets permission denied on a Red Hat system. Why?
Answer: SELinux checks a label in addition to the owner. A folder from the home directory has a label that container processes may not read. I add the z or Z option for a folder that belongs to the container.

Question: When do you use a named volume, and when a bind mount?
Answer: A named volume for data of the program, such as a database, because Podman handles owner, place and backup. A bind mount for files that people edit, such as source code or configuration, because the path on the host matters.

## Networks and published ports
A web container must reach its database, and users must reach the web container. In rootless mode, Podman does this without root rights, and that changes some details.

### The default network

| Mode | How it works |
|---|---|
| rootless | a helper called **pasta** connects the container with the network of the host |
| rootful | a bridge named `podman`, with one address for each container |

With pasta, each container has its own network namespace, but no address in a common network. So two containers started without any option cannot find each other by name. For that, create a network.

### Containers that talk to each other

```bash
podman network create shop
podman run -d --name db --network shop \
  -e POSTGRES_PASSWORD=practice docker.io/library/postgres:17
podman run -d --name api --network shop -p 8080:8000 \
  localhost/shop-api:dev
podman exec api getent hosts db
```

In a network that you created, a small DNS server (aardvark-dns) knows the names of the containers. The API connects to `db:5432`. Only the API has a published port, so nobody outside reaches the database. The default network has no such names.

Address numbers change at each start. So use names and never write a container's IP address into a configuration.

### Publishing ports

```bash
podman run -d -p 8080:80 image              # all addresses of the host
podman run -d -p 127.0.0.1:8080:80 image    # this machine only
podman port web
```

Without an address, the port is open to everybody who can reach the machine. For a database during development, or a service behind a local proxy, use `127.0.0.1`.

There is a difference with firewalls. In rootful mode, Podman adds its own rules, so a published port can be reachable although your firewall seems to block it, as with Docker. In rootless mode, a normal process of your user opens the port, and the firewall of the host applies as for every other program.

### Ports below 1024

A normal user may not open port 80. You have three choices:

1. Publish 8080 and let a proxy or load balancer in front listen on 80 and 443.
2. Allow lower ports for all users: `sudo sysctl net.ipv4.ip_unprivileged_port_start=80`. Put it into a file under `/etc/sysctl.d` to keep it.
3. Forward the port with a rule in the firewall.

The first is the most common on servers. The second is simple but allows every user to take port 80.

### Reaching the host

Inside a container, `localhost` is the container itself. To reach a service on the host, use the name `host.containers.internal`. The service must listen on an address that containers can reach, not only on `127.0.0.1`.

### Who is the visitor?

In rootful mode and with pasta, the program sees the real address of the client. In a network that you created, rootless ports go through another helper, and all requests seem to come from one internal address. That breaks logs, limits by address and allow lists. If you need the real address, let a reverse proxy run with the default pasta network, or on the host, and pass the address in a header.

### Other modes

| Option | Effect |
|---|---|
| `--network none` | no network at all, good for jobs with untrusted input |
| `--network host` | uses the network of the host directly, without separation |
| `--network container:web` | shares the network of another container |
| `podman network create --internal data` | no way to the internet |

With `--network host`, the option `-p` has no effect, and ports can clash with services of the host. Use it only for programs that need it.

### Exercise

You have three containers: `proxy`, `api` and `db`. The proxy must not reach the database. Write the commands for the networks and say which container has a published port.

### Solution

```bash
podman network create front
podman network create --internal back
podman run -d --name db --network back localhost/db:dev
podman run -d --name api --network front --network back \
  localhost/api:dev
podman run -d --name proxy --network front -p 8080:80 \
  localhost/proxy:dev
```

`api` is in both networks, so it can reach the database and answer the proxy. The proxy is only in `front` and cannot even resolve the name `db`. `back` is internal, so the database has no way to the internet. Only the proxy has a published port.

### Key points

- Names work only in a network that you created yourself.
- A published port without an address is open to all networks.
- Rootless ports follow the firewall of the host.
- A normal user cannot open ports below 1024 by default.
- In rootless networks of your own, the address of the client is not visible.

### Questions

Question: Two containers cannot find each other by name. What is missing?
Answer: They are probably in the default network, which has no name lookup. I create a network, start both containers in it, and use their names. It is also better for separation, since only these containers are in it.

Question: How can a rootless container serve port 80?
Answer: Usually a proxy or load balancer in front listens on 80 and forwards to a high port. Alternatively, the administrator lowers the first unprivileged port with sysctl, or redirects the port in the firewall.

Question: Your rate limit blocks all users at once since you moved the application to rootless Podman. Why?
Answer: In a user-created network, rootless port forwarding hides the client address, so all requests appear to come from the same one. The limit counts them together. I put a proxy in front that sees the real address and passes it in a header, and use this header only from the proxy.

## Pods and Kubernetes YAML
Some programs belong so closely together that they should share one network: an application and a proxy that adds encryption, or a service and a program that sends its logs away. Kubernetes calls such a group a **pod**, and Podman has the same idea.

### A pod on your machine

```bash
podman pod create --name shop -p 8080:80
podman run -d --pod shop --name shop-web \
  docker.io/library/nginx:stable
podman run -d --pod shop --name shop-cache \
  docker.io/valkey/valkey:8
podman pod ps
podman ps --pod
```

All containers of a pod share the network. The web server reaches the cache at `localhost:6379`. The rules follow from this:

- Ports are published on the **pod**, when it is created. You cannot add one later.
- Two containers cannot use the same port, because they are one machine from the view of the network.
- To the outside, the pod has one address.

They do **not** share their files. For common files, mount the same volume in both.

`podman pod ps` shows one container more than you started. This **infra container** does nothing but hold the network open, so that the other containers can stop and start without losing it.

```bash
podman pod stop shop
podman pod start shop
podman pod logs shop
podman pod rm --force shop
```

### Pod or network?

| Point | Pod | Own network |
|---|---|---|
| Address of the partner | `localhost` | name of the container |
| Same port twice | not possible | possible |
| Start, stop, delete | together | each one alone |
| Good for | a program with its helpers | separate services |

A web application and its database are normally **not** one pod. They are updated at different times, and in Kubernetes you would run several copies of the web part but one database.

### From Podman to Kubernetes

Podman can write a description of a running pod in the format of Kubernetes:

```bash
podman kube generate shop --filename shop.yaml
```

And it can start pods from such a file:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: shop
spec:
  containers:
    - name: web
      image: docker.io/library/nginx:stable
      ports:
        - containerPort: 80
          hostPort: 8080
      volumeMounts:
        - name: pages
          mountPath: /usr/share/nginx/html
    - name: cache
      image: docker.io/valkey/valkey:8
  volumes:
    - name: pages
      persistentVolumeClaim:
        claimName: shop-pages
```

```bash
podman kube play shop.yaml
podman kube play --replace shop.yaml
podman kube down shop.yaml
```

`play` creates the pod, and `--replace` updates it after a change. `down` stops and removes it, but keeps the volumes, unless you add `--force`. The containers are named `shop-web` and `shop-cache`: pod name, dash, container name. A claim becomes a named volume.

### What works and what does not

Podman understands `Pod`, `Deployment`, `DaemonSet`, `Job`, `ConfigMap`, `Secret` and `PersistentVolumeClaim`. It ignores or refuses the rest. `Service` and `Ingress` need a cluster, so there is no balancing between copies. A `Deployment` with several replicas gives one pod only.

So `kube play` answers one question: do these containers, settings and volumes fit together? Before production, test in a real cluster, for example a small one with `kind`, which can use Podman as its base.

The generated YAML is a starting point too. It contains many defaults, no resource limits that you did not set, and perhaps a `hostPort`, which you do not want in a cluster. Clean it before you use it.

### Exercise

You create a pod without `-p`, start nginx in it, and notice that you cannot reach it from the browser. You try `podman run --pod shop -p 8080:80 ...`, and Podman refuses. Why, and what do you do?

### Solution

The network of the pod belongs to the infra container, which was created with the pod. A single container in the pod has no network of its own, so it cannot publish a port. Delete the pod with `podman pod rm --force shop` and create it again with `podman pod create --name shop -p 8080:80`. For such cases, a YAML file with `podman kube play --replace` is more comfortable, because you do not repeat all commands.

### Key points

- Containers in a pod share the network and reach each other on localhost.
- Ports belong to the pod and are set when it is created.
- Use a pod for a program with its helpers, not for the whole system.
- kube generate and kube play translate between Podman and Kubernetes, with limits.

### Questions

Question: What is a pod, and what do its containers share?
Answer: A group of containers that run together on one machine and share the network, so they use localhost to reach each other and cannot use the same port twice. Files are separate, unless you mount the same volume. In Podman, an infra container keeps the shared network open.

Question: Would you put an application and its database into one pod?
Answer: Usually not. They have different life cycles, and you want to update or copy the application without touching the database. Separate containers in one network are better. A pod fits helpers such as a proxy or a log sender.

Question: Is a file that works with podman kube play ready for a Kubernetes cluster?
Answer: No. It proves that the containers and volumes fit together. Services, Ingress, several replicas, limits and security rules of the cluster are not tested. I would test it in a real cluster before production.

## Secrets, health checks and limits
A container that runs on your laptop needs nothing more. On a server, three questions come up: where is the password, how do you notice that the program hangs, and what stops it from using all the memory?

### Secrets

An environment variable is visible with `podman inspect` and often lands in logs. Podman has a store for secrets:

```bash
printf '%s' "$PASSWORD" | podman secret create shop-db-password -
podman secret ls
podman run -d --name db --secret shop-db-password \
  -e POSTGRES_PASSWORD_FILE=/run/secrets/shop-db-password \
  docker.io/library/postgres:17
```

The dash at the end means "read from the input". `printf` avoids the line break that `echo` would add, which would become part of the password. In the container, the secret is a file under `/run/secrets`. It is not part of the image and is not saved by `podman commit`.

If a program can read only variables, use `--secret shop-db-password,type=env,target=DB_PASSWORD`. Options for the file are `uid`, `gid` and `mode`.

> By default, Podman stores secrets in its folder **without encryption**. Only the rights of the files protect them. The store separates secrets from images and commands, but it is no vault. Another driver, for example one based on GPG or a script for a real vault, is possible.

A secret is copied when the container is **created**. A new value reaches only new containers. So after a change, replace the container.

### Health checks

A process can run and still give no answers. A **health check** is a command that Podman runs regularly in the container. Exit code 0 means healthy.

```bash
podman run -d --name api -p 8000:8000 \
  --health-cmd 'curl -fsS http://localhost:8000/health || exit 1' \
  --health-interval 30s --health-timeout 5s \
  --health-retries 3 --health-start-period 20s \
  --health-on-failure kill --restart always \
  localhost/shop-api:dev
podman healthcheck run api && echo healthy
```

Failures within `start-period` do not count. After three failures in a row, the state is "unhealthy". By default, that is only a word in `podman ps`. With `--health-on-failure`, something happens:

| Value | Effect |
|---|---|
| `none` | only the state changes, the default |
| `kill` | the container is killed, and a restart policy or systemd starts it again |
| `restart` | Podman restarts it |
| `stop` | it is stopped |

Under systemd, use `kill`, so that only systemd is responsible for restarts. The tool of the check must exist in the image. Slim images often have no `curl`. Then use the language of the application, or a small command of the program itself.

What should the check ask? "Can this process answer?" and not "Is the database fine?". Otherwise a short problem of the database restarts all applications, and everything gets worse.

### Limits

```bash
podman run -d --memory 512m --cpus 1.5 --pids-limit 200 \
  localhost/shop-api:dev
podman stats --no-stream
podman inspect api --format '{{.State.OOMKilled}} {{.State.ExitCode}}'
```

A process that needs more than `--memory` is killed by the kernel, with exit code 137. `--cpus` only slows down. `--pids-limit` stops a program that starts processes without end.

Rootless limits need cgroups version 2, and systemd must hand the controllers to your user. If `--cpus` gives an error that the controller is not available, check `podman info --format '{{.Host.CgroupControllers}}'`. The administrator can allow it with a small file for `user@.service` with the line `Delegate=cpu cpuset io memory pids`.

### Harder containers

```bash
podman run -d --read-only --tmpfs /tmp \
  --cap-drop all --security-opt no-new-privileges \
  --user 10001 localhost/shop-api:dev
```

A read-only file system, no capabilities and no way to gain rights. Most web applications work with this. Add back only what is missing. Together with rootless mode, an attacker finds very little.

### Exercise

An API with `--health-on-failure restart` restarts every few minutes when the machine is busy. The log shows no error in the program. What do you suspect, and what do you change?

### Solution

The check has a timeout, and under load the answer takes longer than that. Three slow answers count as unhealthy, and the restart makes the load worse, because the new process must warm up. Measure first how long `/health` takes under load. Then make the endpoint cheap, without a query to the database, raise the timeout, for example to 10 seconds, and allow more tries. If the program really lacks processor time, raise `--cpus` or reduce the work.

### Key points

- Secrets are files under /run/secrets, stored without encryption by default.
- A changed secret needs a new container.
- An unhealthy container is only a state, unless health-on-failure gives an action.
- A health check asks if this process can answer, not if everything around it works.
- Memory limits kill with 137, and processor limits only slow down.

### Questions

Question: Are Podman secrets encrypted?
Answer: Not with the default driver. They are stored in the folder of the user with strict file rights. The advantage is that they are not in images, commands or inspect output. For stronger needs, use another driver or read them from a vault at the start.

Question: What happens in Podman when a health check fails several times?
Answer: The state changes to unhealthy, and by default nothing else. With health-on-failure you can kill, stop or restart the container. Under systemd, kill is the right choice, because systemd then restarts the service.

Question: How would you harden a container that runs a web application?
Answer: Rootless, with a normal user in the image, a read-only file system with a tmpfs for temporary files, all capabilities dropped, no new privileges, and limits for memory and processes. I publish only the needed port and use a network of its own.
