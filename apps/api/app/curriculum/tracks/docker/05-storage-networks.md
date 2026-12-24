---
title: Storage and networks
level: intermediate
---

## Volumes for data that must survive
Containers are replaced all the time, and their writable layer goes with them. A database cannot live like that. It needs storage that exists independently of any container. In Docker this is a **volume**: a directory that Docker creates and manages on the host, and that you connect to a path in a container.

### Creating and using a volume

```bash
docker volume create shopdata
docker run -d --name db \
  -e POSTGRES_PASSWORD=change-me \
  --mount type=volume,src=shopdata,dst=/var/lib/postgresql/data \
  postgres:17
```

`src` is the name of the volume, and `dst` is the path in the container. Everything that PostgreSQL writes to this path lands in the volume. Now remove the container and start a new one with the same mount. All tables are still there.

You need to know which path a program uses for its data. The page of the image in the registry tells you. It can change: the images of PostgreSQL 18 and later expect the mount at `/var/lib/postgresql`. A wrong path is a nasty mistake, because everything works at first, and the data is gone after the next replacement. Test it once: write something, replace the container, and look.

### Two ways to write a mount

| Long form | Short form |
|---|---|
| `--mount type=volume,src=shopdata,dst=/data` | `-v shopdata:/data` |
| `--mount type=bind,src=/srv/conf,dst=/conf,readonly` | `-v /srv/conf:/conf:ro` |
| `--mount type=tmpfs,dst=/cache` | `--tmpfs /cache` |

Both work. The long form says clearly what is meant and reports mistakes. In the short form, the first part is a volume name if it has no slash at the start, and a path on the host if it has one.

If you use a name that does not exist, Docker creates the volume without a word. So a typing error such as `shopdta` starts your database with an empty volume. It looks as if all data were lost, but the old volume is still there under its right name. Check `docker volume ls` before you panic.

### The first use of an empty volume

If a volume is empty and the image has files at that path, Docker copies these files into the volume. This happens only once, with an empty volume. So a newer version of the image does not update files in an existing volume. People who mount a volume over the folder of their application code run old code after every release and do not know why.

### Commands

```bash
docker volume ls
docker volume inspect shopdata
docker volume rm shopdata
docker run --rm -v shopdata:/data alpine ls -la /data
```

The last command is a good trick. It starts a small container with the volume to look inside, without knowing where the files are on the host. A volume cannot be removed while a container, even a stopped one, refers to it.

### Backup and restore

A volume protects data against the replacement of a container. It does not protect against a broken disk or a wrong `DELETE`. You still need backups. For a database, use its own tools, because copying files while the database writes can give a broken copy:

```bash
docker exec db pg_dump -U postgres -Fc shop > shop.dump
docker exec -i db pg_restore -U postgres -d shop < shop.dump
```

For other files, stop the program and pack the volume with a helper container:

```bash
docker run --rm -v uploads:/data:ro -v "$PWD":/backup alpine \
  tar czf /backup/uploads.tar.gz -C /data .
docker run --rm -v uploads2:/data -v "$PWD":/backup alpine \
  tar xzf /backup/uploads.tar.gz -C /data
```

The second line restores into a new volume. This is also the way to move a volume to another machine.

### Sharing a volume

Several containers can mount the same volume, for example one that writes files and one that serves them. Docker does not coordinate their writes. Two database servers on one data directory destroy it. Give read access only where that is enough, with `readonly`.

A volume lives on one host. If the container must move between machines, you need storage over the network, through a volume driver, or better a managed database outside of Docker.

### Exercise

A colleague upgraded a database by running `docker rm -f db` and `docker run ... postgres:17`, with no mount in either command. The data is gone. Is there a chance to get it back?

### Solution

Possibly. The official postgres image declares a `VOLUME` for its data path, so without a mount Docker created an anonymous volume. `docker rm -f` without `-v` does not delete it. List the volumes with `docker volume ls` and look into the ones with long random names, for example with `docker run --rm -v <name>:/d alpine ls /d`. A data directory of PostgreSQL contains a file `PG_VERSION`. Start a container with this volume, take a dump, and use a named volume from now on. If `--rm` was used or the volumes were pruned, the data is lost.

### Key points

- A volume is managed by Docker and lives longer than any container.
- A misspelled name silently creates a new, empty volume.
- An empty volume is filled once with the files of the image at that path.
- A volume is no backup, so use the backup tools of the database.

### Questions

Question: Where does a named volume store its data, and who manages it?
Answer: In a directory on the host that Docker creates and manages, on Linux below /var/lib/docker/volumes. You refer to it by name. It stays when containers are removed, until somebody deletes the volume.

Question: You released a new image, but the container still serves the old static files. They are in a path with a volume mounted. Why?
Answer: Docker copies files from the image into a volume only when the volume is empty. After the first start it holds the old files, and they hide the new ones in the image. Do not mount a volume over application files, or let the start script update them.

Question: Can two containers use the same volume?
Answer: Yes, any number can mount it. Docker does not coordinate their access, so the programs must be made for it. Sharing files that one container writes and others read is fine. Two database servers on the same data directory would corrupt it.

Question: Is a volume a backup?
Answer: No. It only survives the replacement of a container. A disk failure, a wrong command in the database or a volume prune destroys it. Backups are separate copies on another system, made with the tools of the database, and they must be tested.

## Bind mounts, tmpfs and file permissions
While you develop, you do not want to build an image after every saved line. The container should see the files of your project directly. That is what a **bind mount** does: it shows a folder of the host inside the container. It is simple, and it brings the most common trouble with Docker on Linux, which is file permissions.

### Using a bind mount

```bash
docker run --rm -it \
  --mount type=bind,src="$PWD",dst=/app \
  -w /app -p 3000:3000 \
  node:24-slim npm run dev
```

The folder on the host and `/app` in the container are now the same files. An edit on one side is visible on the other at once. A tool that watches files reloads your program, and no build is needed.

| Point | Volume | Bind mount |
|---|---|---|
| Place | managed by Docker | any path that you choose |
| Main use | data of databases and services | source code, configuration files |
| Depends on the host | no | yes, on its paths and users |
| Empty target | is filled from the image | hides the files of the image |
| Speed on macOS and Windows | fast | slower with many small files |

With `--mount`, a missing source folder is an error. With `-v`, Docker creates it as an empty folder that belongs to root. If you mount a single file with `-v` and mistype its name, you find a directory with the name of your configuration file, and a program that says `is a directory`.

### A mount hides what was there

If the image has files in `/app` and you mount something there, you see only the mounted files. This hits Node projects: the image contains `/app/node_modules` from its build, and the bind mount with your source hides it. The usual solution is a second mount for just this folder:

```bash
docker run --rm -v "$PWD":/app -v shop_modules:/app/node_modules \
  shop-web npm run dev
```

The more exact path wins, so `node_modules` comes from the volume. That also keeps apart packages compiled for Linux and those of your laptop.

### Why permissions go wrong

Linux does not store names of users with a file, only numbers: the user ID (UID) and the group ID (GID). The container and the host share the kernel, so they share the numbers. The user `node` with the number 1000 in the container is, for a file on the host, simply number 1000. If your own user on the host also has 1000, all is well. If not, two things happen:

- The program in the container runs as root and creates files. On the host they belong to root, and you cannot delete them.
- The program runs as user 10001, the folder on the host belongs to 1000, and you see `permission denied`.

Look at the numbers on both sides:

```bash
id -u
ls -ln ./data
docker exec api id
```

Then choose a solution:

1. In development, run the container with your own numbers: `docker run -u "$(id -u):$(id -g)" ...`.
2. For data folders on a server, give the folder to the number of the program: `sudo chown -R 10001:10001 /srv/shop/data`.
3. Use a named volume. It takes over the owner from the image when it is filled for the first time, if the image creates this folder with the right owner.

Do not use `chmod 777`. It gives every user on the machine full access and hides the real cause. On Docker Desktop, the virtual machine translates owners, so such problems appear there less often and then surprise you on the Linux server.

On systems with SELinux, such as Fedora or Red Hat Enterprise Linux, a bind mount can fail although all numbers fit. Then add `:z` for a folder shared by several containers or `:Z` for one container. This changes the security label of the folder, so never do it with system folders such as `/home` or `/usr`.

### tmpfs: files in memory

```bash
docker run --rm --mount type=tmpfs,dst=/tmp,tmpfs-size=64m my-api
```

A **tmpfs** mount lives in the memory of the host and is gone when the container stops. Use it for temporary files, for things that should never reach a disk, and as a writable place in a container whose file system is read-only. Its content counts toward the memory limit of the container.

### Mount configuration read-only

A program that only reads a file should not be able to change it:

```bash
docker run -d -v "$PWD/nginx.conf":/etc/nginx/nginx.conf:ro -p 8080:80 nginx
```

There is a trap with single files. Many editors save by writing a new file and renaming it. The mount still points to the old file, so the container does not see your change until it is restarted. Mount the folder instead of the file if you need live changes.

### Exercise

On a Linux server, a container writes reports to a bind mount `/srv/reports`. The image has `USER 10001`. The start fails with `PermissionError: [Errno 13] Permission denied: '/reports/today.csv'`. `ls -ln /srv` shows that the folder belongs to `0 0` with mode 755. Explain and fix it.

### Solution

The folder belongs to root, and mode 755 lets others read but not write. The process has the number 10001, so it may not create a file. The name of the user does not matter.

```bash
sudo chown 10001:10001 /srv/reports
docker restart reports
```

Running the container as root would also "work", but it gives up a protection to avoid a one-line command.

### Key points

- A bind mount shows a host folder in the container and is ideal for development.
- A mount hides the files of the image at that path.
- Only the numbers of users and groups count, on both sides.
- `tmpfs` keeps files in memory, and configuration should be mounted read-only.

### Questions

Question: When do you use a bind mount and when a volume?
Answer: A bind mount for files that I edit on the host, such as source code in development or a configuration file. A volume for data that a program owns, such as a database, because Docker manages it and it does not depend on paths and users of the host.

Question: Files that your container creates in the project folder belong to root on the host. Why, and what do you do?
Answer: The process in the container runs as root, user 0, and the kernel stores this number for the files. The host shares the kernel, so there they belong to root as well. Run the container with -u and your own user and group ID, or set a normal user in the image.

Question: After mounting the source code to /app, the program cannot find its packages, although the image was built with them. Why?
Answer: The bind mount hides everything that the image has in /app, including the installed packages. Mount a volume on the subfolder, such as /app/node_modules, or install packages outside of /app.

Question: What is a tmpfs mount good for?
Answer: For temporary or sensitive files that should live only in memory and disappear with the container. It is also used together with a read-only root file system, to give the program a writable /tmp.

## Publishing ports
A web server in a container has its own network. It can listen on port 80 without disturbing anything on the host, and nobody outside can reach it. To open a door, you publish a port. This is easy, but there are details that have put databases on the open internet.

### How it works

```bash
docker run -d --name web -p 8080:80 nginx
curl http://localhost:8080
docker port web
```

The container gets its own network interface with a private address, for example `172.17.0.2`. `-p 8080:80` adds a rule on the host: a connection to port 8080 of the host goes to port 80 of the container. On Linux these are rules of the firewall in the kernel, and a small process, `docker-proxy`, helps with some cases such as connections from the host itself. `docker port web` prints the rules of a container.

Remember the order: **host first, container second**. The port of the container is fixed by the program. The port of the host is your choice, but it can be used only once.

| Form | Meaning |
|---|---|
| `-p 8080:80` | port 8080 on all addresses of the host |
| `-p 127.0.0.1:8080:80` | reachable only from the host itself |
| `-p 80` | a free random port on the host |
| `-p 5353:53/udp` | UDP instead of TCP |
| `-p 8000-8005:8000-8005` | a range |
| `-P` | all ports from `EXPOSE`, on random host ports |

### All addresses means all

Without an address, the port is open on every network interface of the host. On a laptop in a café, everybody in the same network may connect. On a server with a public address, it is the whole internet.

> Do not rely on the firewall tool `ufw` to protect you. Docker writes its own rules, and they are checked before those of `ufw`. A port that `ufw` seems to block can still be open to everyone.

So follow two rules. Bind to `127.0.0.1` whatever only the host needs, such as a database for your own tools, or a service behind a proxy on the same machine. And do not publish at all what only other containers need. Containers in the same Docker network reach each other without any published port, as the next lesson shows. To block more on a server, use the firewall of your cloud provider, or add rules to the chain `DOCKER-USER`, which Docker leaves for you.

You can change the default address for all containers of the standard network in `/etc/docker/daemon.json`:

```json
{
  "ip": "127.0.0.1"
}
```

### When it does not work

Go through the path from inside to outside.

1. **Does the program run?** `docker ps` and `docker logs web`.
2. **On which address does it listen?** The log or `docker exec web ss -ltn` shows it, if the image has the tool `ss`. It must be `0.0.0.0` or `*`, and not `127.0.0.1`.
3. **Is the port of the container right?** `-p 8080:80` helps nothing if the program listens on 3000.
4. **Does it answer on the host?** `curl -v http://localhost:8080`.
5. **From outside?** Then the firewall or the network of the provider is next.

| Error | Meaning |
|---|---|
| `Bind for 0.0.0.0:8080 failed: port is already allocated` | another container uses this host port |
| `address already in use` | another program on the host uses it |
| `connection refused` | nothing is published there, or nothing listens |
| `connection reset by peer`, `empty reply` | published, but the program does not listen on 0.0.0.0 or on this port |
| a timeout | a firewall drops the packets |

### From the container to the host

Sometimes a container must reach a program that runs directly on the host, for example a database that was installed there. `localhost` is wrong, because inside the container it means the container itself. Docker Desktop offers the name `host.docker.internal`. On Linux, ask for it:

```bash
docker run --rm --add-host host.docker.internal:host-gateway \
  alpine ping -c 1 host.docker.internal
```

The program on the host must listen on an address that the container can reach, not only on `127.0.0.1`.

### Exercise

A server has a public address and runs three containers: a proxy, an API and a PostgreSQL. Users come over HTTPS to the proxy. The administrator uses a database tool on her laptop, through an SSH tunnel to the server. Which ports do you publish, and how?

### Solution

The proxy gets `-p 80:80 -p 443:443`, since it is for everybody. The API gets no published port. The proxy reaches it over a common Docker network. PostgreSQL gets `-p 127.0.0.1:5432:5432`. The SSH tunnel ends on the server and connects to `127.0.0.1:5432` there, so the port need not be open to the outside. The API uses the Docker network for the database too.

### Key points

- `-p host:container` opens a port of the host and forwards it to the container.
- Without an address, the port is open on all interfaces, and `ufw` does not block it.
- Bind to `127.0.0.1`, or do not publish at all, whenever that is enough.
- `localhost` inside a container is the container itself.

### Questions

Question: What does -p 8080:80 mean exactly?
Answer: Connections to port 8080 on any address of the host are forwarded to port 80 of the container. The first number is the host, the second the container. With 127.0.0.1:8080:80 only the host itself can connect.

Question: You blocked port 5432 with ufw, but the database in a container is still reachable from the internet. How is that possible?
Answer: Docker creates its own firewall rules for published ports, and these are applied before the rules of ufw. Publish the port only on 127.0.0.1 or not at all, and use the DOCKER-USER chain or the firewall of the provider for further limits.

Question: Two containers both listen on port 80. Can they run on one host?
Answer: Yes. Each has its own network with its own port 80. Only the host ports must differ, for example 8081 and 8082, or a proxy listens on port 80 of the host and forwards by host name.

Question: From inside a container, connecting to localhost:5432 fails, although PostgreSQL runs on the host. Why?
Answer: localhost inside the container is the container itself. Use host.docker.internal, which on Linux needs the option --add-host with host-gateway, and let PostgreSQL listen on an address that containers can reach.

## Container networks and name lookup
An application consists of several containers: an API, a database, a cache. They must find each other, although their addresses change at every start. And the database should not be reachable for everybody. Networks solve both.

### Your own network

```bash
docker network create shop
docker run -d --name cache --network shop redis:8
docker run --rm --network shop redis:8 redis-cli -h cache ping
```

The last command prints `PONG`. It reached the first container by its name, `cache`. Docker runs a small DNS server for every network that you create, under the address `127.0.0.11` inside each container. It answers with the current address of the container of that name. If you replace the container, the name stays and the address may change, and nobody has to care.

No port was published. Inside a network, containers reach each other on all ports. Use the port of the container, and not a published host port: `cache:6379`.

A container can have more names in a network, which helps when you replace parts: `docker run --network shop --network-alias db ...`.

### The default network is different

Without `--network`, a container joins the network called `bridge`. It has existed since the beginning of Docker, and there names are **not** resolved. Containers reach each other only by address. So create a network for each application. Compose does this for you.

### Separating with networks

Containers in different networks of this type cannot reach each other. This gives you a simple protection: the public proxy should not be able to talk to the database.

```bash
docker network create front
docker network create --internal back
docker run -d --name db --network back -e POSTGRES_PASSWORD=change-me postgres:17
docker create --name api --network front shop-api
docker network connect back api
docker start api
docker run -d --name proxy --network front -p 80:80 nginx
```

The API is in both networks, the proxy only in `front`, the database only in `back`. `--internal` also cuts off the way to the internet, so a database that was broken into cannot send data out.

### The drivers

| Driver | What it does | Use |
|---|---|---|
| `bridge` | a virtual switch on one host, with address translation | the normal case |
| `host` | the container uses the network of the host directly | highest speed, many ports |
| `none` | only the loopback interface | jobs that need no network |
| `macvlan` | the container gets its own address in the physical network | old software, network devices |
| `overlay` | one network across several hosts | Docker Swarm |

With `--network host`, there is no isolation of the network and no publishing, so `-p` is ignored. A program that listens on port 80 occupies port 80 of the host. On Docker Desktop, "host" means the virtual machine unless a setting for it is enabled.

### How a bridge works

A **bridge** is a virtual switch in the kernel. Each container gets a pair of virtual network interfaces: one end is `eth0` in the container, and the other end is plugged into the bridge. Traffic to the internet leaves through the host, which replaces the private address of the container by its own. This is called **masquerading**, a form of network address translation. That is why other servers see the address of the host and not that of the container.

```text
container api   eth0 172.20.0.3 --+
                                  +-- bridge (172.20.0.1) -- host eth0 -- internet
container db    eth0 172.20.0.2 --+
```

### Finding network problems

Small images have no `ping` or `curl`. Start a helper that shares the network of the container that has the problem:

```bash
docker run --rm -it --network container:api nicolaka/netshoot
docker run --rm --network shop busybox nslookup db
docker network inspect shop
```

`--network container:api` puts the helper into the same network view. There, `ss -ltn` shows the ports of the API, and `curl localhost:8000` works. The image in the first line is a well-known public one with many network tools. `docker network inspect` lists the containers of a network with their addresses.

- **The name is not found**: the two are not in the same network, or one is in the default bridge.
- **Connection refused**: the name works, but nothing listens on this port, or only on 127.0.0.1, or the service is still starting.
- **Timeout**: a firewall, or the address range of the Docker network collides with one of your company.

The last case is worth knowing. Docker picks private ranges such as `172.18.0.0/16`. If your VPN uses the same range, one of the two becomes unreachable. Choose other ranges with `default-address-pools` in the settings of the daemon.

### Exercise

An API logs `could not translate host name "db" to address`. `docker ps` shows both containers running. They were started with `docker run -d --name db postgres:17` and `docker run -d --name api shop-api`. What is wrong, and how do you fix it without removing the containers?

### Solution

Both are in the default bridge network, which does not resolve names.

```bash
docker network create shop
docker network connect shop db
docker network connect shop api
docker restart api
```

A running container can join another network. The restart is only needed if the program does not try again by itself. For the future, start both with `--network shop`.

### Key points

- In a network that you created, containers find each other by name.
- The default `bridge` network has no name lookup.
- Inside a network, use the container port, and publish nothing.
- Several networks separate parts of an application, and `--internal` blocks the way out.

### Questions

Question: How do containers find each other by name?
Answer: In every user-defined network, Docker runs a DNS server that is reachable at 127.0.0.11 inside the containers. It resolves container names and aliases to their current addresses. The default bridge network does not have this.

Question: The database is published with -p 5433:5432. Which port does another container in the same network use?
Answer: 5432. Containers in a network talk directly to each other, on the port where the program listens. The published port 5433 exists only on the host.

Question: What is the difference between the bridge and the host network?
Answer: With bridge, the container has its own network with a private address, and ports must be published. With host, it uses the network of the host directly: no translation, no isolation, and ports can collide with programs on the host.

Question: How do you debug the network of a container that has no shell?
Answer: I start a second container with tools and the option --network container:name. It shares the network of the first, so I can look at listening ports, resolve names and send requests as if I were inside.
