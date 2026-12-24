---
title: Real situations, step by step
level: advanced
---

## Building a server for a web application
This lesson puts the earlier ones together. You get an empty Ubuntu server and an application called `shop`, a program that listens on port 8000 and needs PostgreSQL. In the end, it runs safely behind nginx, starts at boot, writes logs and is backed up. Read each step and ask yourself why it is there.

### Step 1: access

Work as root only until your own account exists.

```bash
adduser sam
usermod -aG sudo sam
install -d -m 700 -o sam -g sam /home/sam/.ssh
install -m 600 -o sam -g sam /root/sam.pub /home/sam/.ssh/authorized_keys
cat > /etc/ssh/sshd_config.d/10-hardening.conf <<'CONF'
PermitRootLogin no
PasswordAuthentication no
CONF
sshd -t && systemctl reload ssh
```

`install` creates a directory or copies a file and sets owner and mode in one step. Now log in as `sam` in a second terminal, and check `sudo -l`. Only then close the root session.

### Step 2: basic state

```bash
sudo timedatectl set-timezone UTC
sudo apt-get update && sudo apt-get -y full-upgrade
sudo apt-get install -y nginx postgresql ufw unattended-upgrades sysstat
sudo ufw allow 22/tcp
sudo ufw allow 80,443/tcp
sudo ufw enable
```

SSH is allowed before the firewall is turned on. The database port is not in the list, because only the application on this machine needs it.

### Step 3: a user and its places

```bash
sudo useradd --system --home-dir /srv/shop --shell /usr/sbin/nologin shop
sudo install -d -o root -g shop -m 750 /srv/shop /srv/shop/releases
sudo install -d -o root -g shop -m 750 /etc/shop
sudo install -d -o shop -g shop -m 750 /var/lib/shop
sudo -u postgres createuser shop
sudo -u postgres createdb --owner=shop shop
```

The program files belong to **root**, and the service may only read them. If the application is taken over, it cannot change its own code. Only `/var/lib/shop` is writable for it. The database user has the same name as the system user. PostgreSQL on Debian and Ubuntu lets a local system user log in under its own name over the Unix socket, so no password is needed.

### Step 4: a release

```bash
version=2026-01-12
sudo mkdir "/srv/shop/releases/$version"
sudo tar -xzf shop.tar.gz -C "/srv/shop/releases/$version"
sudo chown -R root:shop "/srv/shop/releases/$version"
sudo ln -sfn "/srv/shop/releases/$version" /srv/shop/current
```

Each version has its own directory, and the link `current` names the active one. To go back, point the link at the old directory and restart.

### Step 5: the service

```ini
# /etc/systemd/system/shop.service
[Unit]
Description=Shop web application
Wants=postgresql.service
After=network.target postgresql.service

[Service]
User=shop
Group=shop
WorkingDirectory=/srv/shop/current
EnvironmentFile=/etc/shop/shop.env
ExecStart=/srv/shop/current/bin/shop --listen 127.0.0.1:8000
Restart=on-failure
RestartSec=2
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=/var/lib/shop
MemoryMax=800M

[Install]
WantedBy=multi-user.target
```

The program listens only on the loopback address, because all requests should come through nginx. The settings file gets mode `640`, owner `root` and group `shop`.

### Step 6: nginx in front

```text
# /etc/nginx/sites-available/shop
server {
    listen 80;
    server_name shop.example.com;
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/shop /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo systemctl daemon-reload
sudo systemctl enable --now shop
curl -fsS -H 'Host: shop.example.com' http://127.0.0.1/health
```

After that, add a certificate, for example with an ACME client that also renews it, and redirect port 80 to 443.

### Step 7: backup

```bash
#!/usr/bin/env bash
# /usr/local/sbin/shop-backup
set -euo pipefail
umask 077
target=/var/backups/shop
mkdir -p "$target"
day=$(date +%F)
sudo -u postgres pg_dump -Fc shop > "$target/$day.dump.part"
mv "$target/$day.dump.part" "$target/$day.dump"
tar -czf "$target/$day-files.tar.gz" -C / etc/shop var/lib/shop
find "$target" -type f -mtime +14 -delete
```

The dump first gets a temporary name, so a half-finished file never looks like a good one. Start the script with a systemd timer. Then a second job must copy the directory to another machine, with a key that cannot delete there. Without that copy, the backup dies with the server.

### Step 8: prove it

Do not stop at "it runs". Check four things:

1. `sudo reboot`. After the start, the page must work without your help.
2. `sudo pkill -KILL -u shop`. The service must be back within seconds.
3. From another machine, test that ports 5432 and 8000 are closed.
4. Restore the dump into a second database, and look at the data.

Last, write steps 1 to 7 as code, so that the next server takes minutes and is exactly equal.

### Key points

- Program files belong to root, and the service user can write only to its data directory.
- The application listens on the loopback address, and only nginx is public.
- Releases in separate directories with a `current` link make a rollback one command.
- The work is done when a reboot, a crash, a port test and a restore were tried.

### Questions

Question: Why should the application's user not own the program files?
Answer: If an attacker gets control of the application, they act as this user. When the files belong to root and are only readable, they cannot place their own code there and stay after a restart. The user needs write access only for data.

Question: Why put nginx in front of an application that can speak HTTP itself?
Answer: It ends TLS, serves static files, limits sizes and rates, handles slow clients and can spread requests over several processes. The application can then run without special rights on a high local port.

Question: How would you deploy a new version with a quick way back?
Answer: Unpack it into its own release directory, run checks, switch the `current` link in one step and restart or reload the service. If the health check fails, point the link at the previous directory and restart. Database changes must stay compatible with the old version for this to work.

Question: After a deployment everything works. What do you still test before you call the server finished?
Answer: A reboot, a crash of the process, access from outside to ports that should be closed, and a restore of the backup. Each of these tests a promise that is otherwise only assumed.

## Troubleshooting a full disk
Messages such as "No space left on device" come from everywhere at once: the database stops, logins fail, services do not start. The way to the cause is always the same.

### Step 1: which file system, and what is used up?

```bash
df -h
df -i
```

`df -h` shows the space, and `df -i` shows the inodes. A file system at 100 percent in either of them gives the same error. Note the mount point: only this file system matters now. If neither is full, look for quotas (`quota -s`), or a limited `tmpfs` such as `/run`, or a watch limit: "No space left" also appears when `inotify` watches are used up.

### Step 2: get room to breathe

If services are down, first win some space without a risk. Safe candidates:

```bash
sudo journalctl --vacuum-size=200M
sudo apt-get clean
sudo find /var/log -name '*.gz' -mtime +30 -print
```

The first shortens the journal, and the second deletes downloaded package files. The third only lists old compressed logs. On ext4, `tune2fs -m 1` can release a part of the reserve on a data disk at once. With LVM and free space in the group, `lvextend -r` is the quickest help of all.

Never delete database files such as `pg_wal` by hand. That destroys the database.

### Step 3: find what is large

```bash
sudo du -xh --max-depth=1 / 2> /dev/null | sort -h | tail
sudo du -xh --max-depth=1 /var | sort -h | tail
sudo find / -xdev -type f -size +500M -printf '%s %TF %p\n' | sort -n
```

`-x` stays on one file system. Go down one level at a time into the largest directory. `%TF` prints the date of the last change, so you see which files are growing now. `ncdu -x /` does the same with a screen that you can move in, when it is installed.

For inodes, count files and not sizes:

```bash
sudo du --inodes -x --max-depth=2 /var | sort -n | tail
```

Typical places are session files, mail queues and caches with a file for each entry.

### Step 4: df and du disagree

`df` says 100 GB used, and `du` finds 40. Two causes explain this.

**Deleted but open files.** Someone deleted a large log, but the program still writes into it.

```text
$ sudo lsof +L1
COMMAND  PID  USER  FD  TYPE  SIZE/OFF     NLINK  NAME
java     911  shop  4w  REG   64424509440  0      /var/log/shop/app.log (deleted)
```

`NLINK` is 0: no name is left. Restart the service, or let it open its logs again. When a restart is impossible, empty the file through its descriptor: `sudo truncate -s 0 /proc/911/fd/4`.

**Files under a mount point.** A disk was not mounted once, and a job wrote into the empty directory on the root file system. Later the disk was mounted over it and hides these files. Look underneath with a bind mount:

```bash
sudo mount --bind / /mnt
sudo du -xsh /mnt/srv/backup
sudo umount /mnt
```

### Step 5: the cause

You have space again, but the job is not done. Ask why it filled up.

| Cause | Lasting fix |
|---|---|
| logs without rotation | logrotate, limit of the journal, lower log level |
| debug logging left on | set it back, and set an end time next time |
| old backups on the same disk | delete by rule, store elsewhere |
| container images and layers | regular `docker system prune`, log limits for containers |
| core dumps | limits in `coredump.conf`, fix the crash |
| a database log that is not removed | a broken replica or archive command holds it |
| simple growth | a larger volume, and a forecast |

And there must be an alarm at 80 percent, better one on the forecast: "full within three days". Put `/var/log` or the data on a file system of its own, so that a full log cannot stop the whole system.

### Exercise

On a mail server, `df -h` shows 45 percent used, but new mails are refused with "No space left on device". Describe your steps.

### Solution

`df -i` is the first command, since space is free. If it shows 100 percent, count files: `du --inodes -x --max-depth=2 /var | sort -n | tail` leads to a directory with millions of small files, often a queue of mails that cannot be delivered. Look at some of them before you delete. If they are spam from one account, block that account first, or the queue fills again. Delete with `find ... -delete` and not with `rm *`, because a list of millions of names is too long for one command. In the long run, use XFS or create the file system with more inodes.

### Key points

- Check space with `df -h` and inodes with `df -i`, since both give the same error.
- Go down with `du -x --max-depth=1`, one level at a time.
- When `df` and `du` disagree, think of deleted open files and of files under a mount point.
- The case is closed when the cause is fixed and an alarm exists, not when space is free.

### Questions

Question: A disk is full. Walk me through what you do.
Answer: I check `df -h` and `df -i` to see which file system and whether it is space or inodes. I make some room with safe steps such as shortening the journal. Then I follow `du -x` to the large directory, compare with `lsof +L1` if the sums do not match, fix the cause such as missing rotation, and add an alarm.

Question: You deleted a 60 GB log file and the disk is still full. Why, and what now?
Answer: A process still has the file open, so the kernel keeps the blocks. `lsof +L1` shows it. Restarting or reloading the service frees the space. Without a restart, truncating the file through `/proc/PID/fd/N` works.

Question: Why is `rm *` a poor way to delete a million files?
Answer: The shell expands the star into one huge list of arguments, and the kernel refuses it with "Argument list too long". `find directory -type f -delete` goes through the entries one by one without building such a list.

Question: `du` on the root file system shows 12 GB, `df` shows 60 GB, and `lsof +L1` is empty. What else can it be?
Answer: Files hidden under a mount point. They were written while the other file system was not mounted. A bind mount of `/` to another directory makes them visible. Reserved blocks and the space for metadata explain only small differences.

## Troubleshooting a service that does not start
`systemctl start shop` returns an error, or the service starts and dies again. Nearly always, the reason is written somewhere. The art is to read before you change anything.

### Step 1: what does systemd know?

```bash
systemctl status shop
journalctl -u shop -b --no-pager | tail -n 50
systemctl cat shop
```

Read in this order. First the state and the **result**: did the program end with a status, by a signal, or did it never start? Then the log, from the bottom up to the **first** error of the last attempt. Then the unit with all its drop-ins, because the file you know may not be the one in use.

### Step 2: use the exit code

| Shown | Meaning | Look at |
|---|---|---|
| `status=203/EXEC` | program could not be run | path, `x` bit, first line of a script, SELinux |
| `status=200/CHDIR` | working directory failed | `WorkingDirectory` |
| `status=217/USER` | user does not exist | `User` |
| `status=226/NAMESPACE` | sandbox could not be set up | missing path in `ReadWritePaths` |
| `status=1` or another small number | the program itself gave up | its log and settings |
| `status=127` | a script did not find a command | `PATH`, missing package |
| `code=killed, signal=KILL` | forced end | OOM killer, timeout on stop |
| `code=killed, signal=SEGV` | crash in the program | `coredumpctl info` |
| `Result: timeout` | did not report ready in time | `Type=`, slow start |
| `start-limit-hit` | failed too often | the earlier attempts in the log |

Numbers from 200 upwards come from systemd and happened **before** your program ran.

### Step 3: run it by hand, in the same way

If the log says too little, start the program yourself, but as the right user and with the same settings:

```bash
sudo systemctl stop shop
sudo systemd-run --pty --uid=shop --property=EnvironmentFile=/etc/shop/shop.env \
  --working-directory=/srv/shop/current /srv/shop/current/bin/shop
```

You see all output directly. Do **not** simply run it as root. It would work, hide the permission problem, and leave files behind that belong to root. Then the real service cannot write them, and you have a second fault.

"It works in my shell but not as a service" always means a difference in the surroundings: user, environment, `PATH`, working directory, limits, sandbox or security policy.

### Step 4: the usual suspects

1. **The port is taken.** The log says "Address already in use". `sudo ss -ltnp 'sport = :8000'` names the owner. Often it is an old copy of the same program that someone started by hand.
2. **A mistake in the settings.** Most programs can check their file: `nginx -t`, `sshd -t`, `apachectl configtest`.
3. **Permissions.** `sudo -u shop cat /etc/shop/shop.toml`, and `namei -l` for the path.
4. **A dependency is missing.** The database or a network mount is not ready at boot, though a later start by hand works. Then order and retries are the topic.
5. **The disk is full**, or the file system is read-only.
6. **An expired certificate** or a wrong clock.
7. **SELinux or AppArmor.** `ausearch -m avc -ts recent` or the kernel log.
8. **A library is missing.** `ldd /srv/shop/current/bin/shop | grep 'not found'`.

And always: **what changed?** Look at `/var/log/apt/history.log` or `dnf history`, at `find /etc -mtime -2 -type f`, and at the last deployment.

### Step 5: change one thing

Note what you try. Change one thing, start again, read the log. If it did not help, take it back. Three changes at once leave you with a service that works and nobody who knows why.

A dirty trick to avoid: a loop that starts the service again every minute. It hides the fault until it gets worse.

### A worked example

```text
$ systemctl status report
Active: failed (Result: exit-code)
Process: 5521 ExecStart=/srv/report/run.sh (code=exited, status=203/EXEC)
report.service: Failed to execute /srv/report/run.sh: No such file or directory
```

The file exists, and it is executable. Still the kernel says "No such file". The message is about the program named in the **first line** of the script:

```text
$ head -n 1 /srv/report/run.sh | od -c | head -n 1
0000000   #   !   /   b   i   n   /   b   a   s   h  \r  \n
```

The file was edited on Windows, and each line ends with `\r\n`. The kernel looks for a program called `/bin/bash\r`. `sed -i 's/\r$//' /srv/report/run.sh` repairs it, and a rule in the version control prevents it.

### Exercise

After a reboot, the service `api` failed, but `systemctl start api` ten minutes later works. The log of the failed start says `could not connect to 10.0.5.31:5432`. What is the cause, and what is a good solution?

### Solution

At boot, the service was faster than the network or the database on the other machine. A `sleep 30` before the start only hides it. Two changes help: `Wants=network-online.target` with `After=network-online.target` in the unit, and `Restart=on-failure` with `RestartSec=5`, so that the service tries again until the database answers. The best place for the retry is in the program itself, because the database can also disappear for a moment during the day.

### Key points

- Read `systemctl status`, then the log from the first error, then `systemctl cat`.
- Exit codes from 200 upwards come from systemd, before the program ran.
- Test as the service's user with its environment, never as root.
- Ask what changed, and change one thing at a time.

### Questions

Question: A service fails to start. What are your first three commands?
Answer: `systemctl status name` for the result and the exit code, `journalctl -u name -b` for the messages of the last attempts, and `systemctl cat name` to see the unit that is really used, with all drop-ins.

Question: A program runs fine from your shell but not as a systemd service. What are the typical differences?
Answer: Another user with fewer rights, a small environment without your profile, another working directory, other limits, sandbox options in the unit and possibly an SELinux or AppArmor policy. I start it with `systemd-run` as the service user to see the same conditions.

Question: systemd shows status 203/EXEC, but the script exists and is executable. What else can be wrong?
Answer: The interpreter in the first line does not exist, or it has a Windows line ending, so the kernel looks for a name that ends in a carriage return. A missing first line, a mount with `noexec` and SELinux are other causes.

Question: Why should you not test a failing service by running it as root?
Answer: Root passes permission checks, so the real cause stays hidden. The run can also create files owned by root in the data or log directory, which the service later cannot write.

## Troubleshooting a server without network
The monitoring reports a machine as unreachable. You get in through the console of the provider or the keyboard. Work from the bottom up: each layer needs the ones below it, so the first layer that fails is the place to repair.

### The ladder

| Step | Question | Command |
|---|---|---|
| 1 | Is the interface there and up? | `ip -br link` |
| 2 | Does it have the right address? | `ip -br address` |
| 3 | Is there a default route? | `ip route` |
| 4 | Does the gateway answer? | `ping -c 3 GATEWAY`, `ip neigh` |
| 5 | Does an address outside answer? | `ping -c 3 192.0.2.10` |
| 6 | Do names work? | `getent hosts example.com` |
| 7 | Does the port open? | `nc -vz -w 3 host 443` |
| 8 | Does the protocol work? | `curl -v https://host/` |

Take a real public address of your own for step 5. Stop at the first "no".

### Step 1 and 2: interface and address

`DOWN` in `ip -br link` means that nobody switched it on: `sudo ip link set eth0 up`. `NO-CARRIER` means that the interface is on, but there is no signal: cable, switch or virtual network. If the interface is missing, look at `lspci` or `dmesg -T | grep -i eth` for the driver. After a change of hardware or a move of a virtual machine, the **name** may be different, and the settings still refer to the old one.

No address, or one with `169.254`, means that DHCP got no answer or that the static setting was not applied. The log of the network service tells you more: `journalctl -u NetworkManager -b` or `-u systemd-networkd -b`.

### Step 3 and 4: route and gateway

No line with `default`: the machine only knows its own network. Two default routes are a classic after adding a second card. The one with the lower metric wins, and answers leave through the wrong door.

If the gateway does not answer to `ping`, that alone proves little, because some do not reply. `ip neigh` proves more: `REACHABLE` means that it is there, and `FAILED` means that nobody has this address in your network. Then the address, the prefix or the virtual network is wrong. A changing hardware address for the same IP points to two machines with the same address.

### Step 5 and 6: outside and names

Addresses work, and names do not: it is DNS. Check `/etc/resolv.conf` or `resolvectl status`, then ask the server directly with `dig @10.0.5.2 example.com`. People say "the internet is down" in this case, although only one small file is wrong.

The gateway works, and nothing behind it: the router, its address translation or a missing return route.

### Step 7 and 8: firewall and protocol

Test in both directions, since outgoing and incoming traffic have different rules. `sudo nft list ruleset` shows all rules. Read the chain that concerns you from top to bottom, because the order decides. In the cloud, look at security groups and network rules as well.

When small answers work and large ones hang, think of the **MTU**, the largest size of a packet. Tunnels and VPNs need some bytes for themselves. `ping -M do -s 1472 host` sends a packet of 1500 bytes that must not be split. If only smaller values pass, lower the MTU on the interface, and do not block ICMP, which reports this problem.

### Let the packets decide

If two people disagree about whose side is at fault, look:

```bash
sudo tcpdump -ni eth0 'tcp port 443 and host 203.0.113.7'
```

- Nothing arrives: the fault is before this machine.
- SYN arrives, no answer: your firewall drops it, or nothing listens, or the answer has no route.
- SYN arrives, a SYN-ACK goes out, and SYN comes again: the answer is lost on the way back.

The last case is often **asymmetric routing**: the request came in through one interface, and the answer goes out through another. The kernel's reverse path filter (`rp_filter`) may also drop such packets.

### Before you leave

Make the repair permanent. Everything done with `ip` is gone after the next reboot. Write it into Netplan or NetworkManager, apply it, and test with a reboot when that is possible. Note the cause and the time.

### Exercise

A colleague added a second network card to a server. Since then, the server can be reached from its own network but not from others. `ip route` shows:

```text
default via 10.0.9.1 dev eth1 metric 50
default via 10.0.5.1 dev eth0 metric 100
10.0.5.0/24 dev eth0 src 10.0.5.21
10.0.9.0/24 dev eth1 src 10.0.9.21
```

Explain the fault and repair it.

### Solution

Requests from other networks arrive on `eth0`, but the answers follow the default route with the lower metric, over `eth1`. That router does not know the connection, or drops packets with this source address. The own network works, because it has a direct route. The second card usually needs no default route at all:

```bash
sudo ip route del default via 10.0.9.1 dev eth1
```

Then remove the gateway of `eth1` in the permanent settings, and add only the special routes that are really needed over it.

### Key points

- Climb the ladder: interface, address, route, gateway, outside, names, port, protocol.
- A working address and a failing name mean DNS and nothing else.
- `tcpdump` shows whether packets arrive and whether answers leave.
- Two default routes and changes that were not made permanent are frequent causes.

### Questions

Question: A server is not reachable over the network. How do you proceed?
Answer: Over the console, I check from the bottom up: interface state, address, default route, the gateway in `ip neigh`, an address outside, then DNS, then the port and the firewall. The first step that fails shows where to repair. I also ask what changed.

Question: You can ping 192.0.2.10 but not www.example.com. What does that tell you?
Answer: Interface, address, route and gateway work, so the fault is in name resolution. I look at `/etc/resolv.conf` or `resolvectl status` and query the server directly with `dig @server`.

Question: Large downloads over a VPN hang, but small requests work. What do you suspect?
Answer: The packet size. The tunnel adds bytes, so full-size packets do not fit and are dropped, and blocked ICMP keeps the sender from learning it. I find the size that passes with `ping -M do -s` and lower the MTU or fix the MSS on the tunnel.

Question: tcpdump shows incoming SYN packets, but no SYN-ACK leaves the server. What are possible reasons?
Answer: The host's firewall drops them after tcpdump has seen them, nothing listens and the refusal is filtered, the reverse path filter discards them, or the answer has no route. I check `ss -ltnp`, the rule set and `ip route get` for the client's address.
