---
title: Interview preparation
level: advanced
---

## Quick review and facts that surprise people
Questions about Podman nearly always start with "How is it different from Docker?". A strong answer does not stop at "no daemon". It says what follows from this for security, restarts and daily work.

### The core in ten sentences

1. Podman starts containers directly, and conmon watches each one.
2. A normal user can run everything, with root in the container mapped to this user.
3. Other users in the container get numbers from `/etc/subuid`.
4. Images follow the OCI standard, so they are the same as for Docker.
5. systemd starts, orders and restarts services, described in Quadlet files.
6. Services of a user need lingering to run without a login.
7. A pod shares one network, and its ports are set at its creation.
8. Names between containers work in networks that you created.
9. On SELinux systems, a bind mount needs the right label.
10. Buildah builds, Skopeo copies and inspects, Podman runs.

### Pairs that interviewers compare

| Pair | Difference |
|---|---|
| rootless container and `--user` | the user on the host, or the user in the container |
| `:z` and `:Z` | label for all containers, or for one |
| `:U` and `keep-id` | changes the owner of the files, or the numbers of the process |
| pod and network | shared localhost, or names between separate containers |
| conmon and crun | stays and watches, or creates and ends |
| pasta and bridge | connects one container to the host network, or several with each other |
| `system migrate` and `system reset` | renew the namespace, or delete everything |
| Quadlet and Compose | systemd services, or a separate tool |
| Podman and Kubernetes | one machine, or a cluster |
| tag and digest | can move, or fixed content |

### Facts that surprise people

- `sudo podman ps` and `podman ps` show different containers.
- A restart policy does not bring containers back after a reboot by itself.
- `HEALTHCHECK` in a Containerfile is ignored in the default image format.
- `systemctl enable` does not work for Quadlet services, because `[Install]` in the file is enough.
- A missing host folder is an error and is not created.
- The default network has no names.
- A user-created network hides the address of clients in rootless mode.
- Secrets are stored without encryption by default.
- `podman compose` does nothing without another program.
- An unhealthy container goes on running unless you set an action.
- `podman system reset` also deletes volumes.
- Killing the `podman` command does not stop running containers.

### Explaining rootless in one minute

"A container is a process with namespaces. One of them, the user namespace, gives it its own user numbers. In rootless Podman, number 0 inside is my own number outside. So the process may do things like root within its container, such as install packages, but the kernel treats it as my normal user on the host. Other users inside are mapped to a range of numbers that is reserved for me and owns nothing. If the process breaks out, it is me or nobody, but never root. The price is that ports below 1024, some mounts and file owners need attention."

### Is Podman always more secure?

Be careful with this question. Docker has a rootless mode too, and Podman started with `sudo` runs containers as root. The honest answer: Podman makes the safe way the default. Security also depends on images, updates, capabilities, secrets and the network. No tool replaces them.

### Reading a file in an interview

What would you change here?

```ini
[Container]
Image=nginx
PublishPort=80:80
Volume=/home:/data:Z
Environment=API_TOKEN=example-token

[Service]
Restart=no
```

- The image has no registry and no version, so it is not clear what runs.
- A rootless user cannot open port 80 by default.
- `:Z` on `/home` changes the labels of all home directories, and logins can break. The mount also gives the container far too much.
- The token stands in the file and is visible with `inspect`. Use `Secret=`.
- `Restart=no` leaves the service down after a crash, and without `[Install]` it does not start at boot.

The volume line is the most dangerous, so name it first.

### Exercise

Answer in two or three sentences each: What happens to containers when Podman is updated? How do two containers in one pod talk? Why can you not delete a file that a container made?

### Solution

They go on running, because no Podman process belongs to them. Only conmon and the program itself are running. New containers use the new version.

They share the network, so one connects to `localhost` and the port of the other. They must use different ports, and the port to the outside belongs to the pod.

The container process had a user that is mapped to a number from my reserved range, so the file does not belong to me. `podman unshare rm file` deletes it, because I am root within the namespace.

### Key points

- Explain what follows from "no daemon", not only the fact.
- Know the map of user numbers well enough to calculate an example.
- For services, always mention Quadlet, lingering and health checks.
- Do not claim that Podman is secure by itself.

### Questions

Question: When would you choose Podman, and when Docker?
Answer: Podman fits servers with systemd, Red Hat systems, shared machines and rules that forbid a root daemon. Docker fits when the team depends on its tools, such as Docker Desktop or Compose features, and knows them well. Images are the same, so the choice can differ between laptop and server.

Question: Is rootless Podman the same as running a container with a normal user?
Answer: No. A normal user in the container limits the process inside, but with a root daemon an escape could still meet services that run as root. Rootless means that the engine, the helper and the container have no root rights on the host. The best setup uses both.

Question: Can Podman replace Kubernetes?
Answer: No. It runs containers on one machine and has no scheduling, scaling or self-healing over several machines. It can play simple Kubernetes files, which helps in development and on single servers. Many clusters use other engines, but the images are the same.

Question: What is the biggest practical difference in daily work after a change from Docker?
Answer: File owners and restarts. In rootless mode, files from containers belong to shifted numbers, and services must be defined with systemd. Commands and images stay nearly the same.

## Scenario questions with full answers
Interviewers like stories, because they show how you work. Begin with one or two questions, give a clear order, and say how you check the result.

### Scenario: leave the Docker daemon

"The security team wants the Docker daemon removed from 15 servers with about 60 containers. Plan it."

"I make a list first: images, ports, volumes, networks, restart policies, and everything that mounts the Docker socket. Then I sort the containers by difficulty. Simple web services come first. For each server I create users for the services, write Quadlet files, and test on a copy. I look at ports below 1024, at file owners and at SELinux labels, because these cause most errors.

For the move, I stop one service in Docker, export its data, import it, and start the Podman service. The proxy switches over only when the health check is good. Docker stays installed for two weeks but stopped, so there is a way back. Tools that need the socket get the socket of the rootless user, or a better solution. In the end I reboot each server once and check that everything starts."

### Scenario: works on the laptop, fails on the server

"A container with a mounted folder works on the developer's Ubuntu laptop. On the server with Red Hat Linux: permission denied."

"Two suspects: SELinux and user numbers. I look at the audit log for a denial. If there is one, the folder needs a container label, so I add `:Z`. If there is none, I compare the user of the process with the owner of the folder from the view of the container, using `podman unshare ls -ln`. Perhaps Docker with a root daemon was used on the laptop, where numbers are not shifted. I correct the owner or use `keep-id`. I would not switch SELinux off, since it stopped exactly what it should stop."

### Scenario: the service disappears

"A rootless service runs all day and is gone each evening."

"Each evening the administrator logs out. Without lingering, systemd ends all services of the user with the last session. I check with `loginctl show-user shop --property=Linger` and switch it on. Then I test: log out, wait a minute, and call the service from outside. I also add a check from another machine, so that we notice an outage before the customers do."

### Scenario: a build server without a Docker socket

"Our pipeline mounts the Docker socket into build jobs. Security forbids it. Alternatives?"

"The socket gives each job root on the build machine. I would build with Buildah or `podman build` inside the job container, rootless. The job needs user namespaces and enough user numbers. If the cluster forbids them, I check the isolation mode with fewer rights, or a separate build service. The layer cache needs a new solution, since each job starts empty: a cache in the registry with `--cache-from` and `--cache-to`. I compare the build time before and after, because a slow pipeline would soon bring the old way back."

### Scenario: disk full at night

"At 3:00 the disk of a Podman server is full, and the database stops."

"First I make space without a risk: `podman system df`, then remove unused images. I do not touch volumes. When the database runs again, I look for the cause. Usually it is old images after many deployments, or logs, or dumps that nobody deletes. I add a timer for old images, a limit for the journal, and a rule for the age of backups, which should be on another machine anyway. And an alarm at 80 percent, so that the next time it is a task for the day."

### Exercise

Answer aloud: "Twenty developers share one strong machine for containers. How do you set it up with Podman?"

### Solution

"Each developer has a normal account without `sudo`, and a separate range of numbers in `/etc/subuid` and `/etc/subgid` that does not overlap with others. Storage in the home directory grows quickly, so I put it on a big local disk with a quota for each user, not on NFS. Limits for memory and processors for each user are set in the systemd slice, so that one person cannot stop the others. Ports are shared by all, so each person gets a range, or they publish only on `127.0.0.1` and use SSH tunnels. Common base images can be in an additional read-only image store, which saves space. I block unknown registries in `registries.conf` and describe the first steps on one page."

### Key points

- Collect ports, volumes, owners and socket users before a migration.
- Keep the old way ready until the new one has survived a reboot.
- Permission errors have two suspects: user numbers and SELinux.
- Services that vanish at logout need lingering.
- In an emergency, free images and logs, but never volumes.

### Questions

Question: How do you check that a rootless service survives a reboot?
Answer: I reboot the server on purpose. Before, I check that lingering is on, that the Quadlet file has an Install section, and that images are present or can be pulled. After the boot, I test the service from outside without logging in as this user.

Question: A colleague suggests running everything with sudo podman, because of permission problems. What do you say?
Answer: It hides the problem and gives up the main advantage, since root in the container is then root outside. The usual causes are owners, labels or low ports, and each has a small solution. Rootful is right only for special needs, and then with a user namespace.

Question: How would you update twelve small services on one server safely?
Answer: Each has a fixed version in its Quadlet file in Git. I update one at a time: pull, change the version, restart, wait for the health check, and go back if it fails. For harmless tools, automatic updates with health checks are enough. Databases are updated by hand after a backup.
