---
title: Going further
level: intermediate
---

## Running a service with systemd
systemd starts services at boot, restarts them after a crash and collects their logs. You describe a service in a unit file. `systemctl start` runs it now, and `enable` makes it start at boot. These are separate, and forgetting `enable` is a classic reason a service is missing after a reboot. After you edit a unit, run `systemctl daemon-reload`. `After=` only sets the order and does not start the other unit. `Wants=` or `Requires=` does that. When something fails, read `systemctl status` and then `journalctl -u` for the full log.

```ini
[Unit]
Description=Orders API
After=network-online.target
Wants=network-online.target

[Service]
User=orders
WorkingDirectory=/srv/orders
ExecStart=/srv/orders/bin/api --port 8000
Restart=on-failure
RestartSec=2

[Install]
WantedBy=multi-user.target
```

### Key points

- It was started but never enabled, and starting only affects the current run.

### Questions

Question: A service works after you start it by hand but is gone after a reboot. What is the usual reason, and how do you fix it?
Answer: It was started but never enabled, and starting only affects the current run. Run systemctl enable for the unit, with --now if it should also start right away.

## When the disk is full
Start with `df -h` to see which file system is full, then use `du` to find the large folders on it. If `df` shows free space but writes still fail with "No space left on device", check `df -i`. Every file needs an inode, and millions of tiny files can use them all. If `df` says full but `du` finds little, a process probably still holds a deleted file open. The space returns only when that process closes the file, so restart it or make it reopen its logs. Large logs without rotation are a common cause, so check that logrotate and the journal have limits.

```bash
df -h
df -i
sudo du -xh --max-depth=1 /var | sort -h
sudo lsof +L1
sudo journalctl --vacuum-size=500M
```

### Key points

- A running process still has the file open, so the kernel keeps its data until the last open handle is closed.

### Questions

Question: You deleted a 40 GB log file, but df still shows the disk as full. Why?
Answer: A running process still has the file open, so the kernel keeps its data until the last open handle is closed. Find the process with lsof +L1 and restart it or make it reopen its log file.

## Tracing a network problem in layers
When "the site is down", test one layer at a time. Is the process listening? `ss -ltnp` shows ports and the address each one is bound to. Does the name resolve? Use `getent hosts`, which follows the same rules as most programs, while `dig` asks DNS directly and skips `/etc/hosts`. Can you connect? Try `curl -v`. The kind of failure is a clue. "Connection refused" usually means the host answered but nothing listens on that port. A timeout more often means that packets are dropped, for example by a firewall or a wrong route.

```bash
ss -ltnp
getent hosts api.example.com
dig +short api.example.com
ip route get 192.0.2.10
curl -v --connect-timeout 5 https://api.example.com/health
```

### Key points

- Refused means a reply came back, so the host is reachable but nothing accepts connections on that port.

### Questions

Question: What does "connection refused" usually tell you that a timeout does not?
Answer: Refused means a reply came back, so the host is reachable but nothing accepts connections on that port. A timeout means no reply came, which points to a firewall that drops packets, a routing problem or a host that is down.

## Safe remote access with SSH keys
SSH can log you in with a key pair instead of a password. The private key stays on your computer, and the server keeps only the public key in `authorized_keys`. Protect the private key with a passphrase and mode `600`, since SSH refuses a private key that others can read. Then turn off password login on the server, so guessing passwords is useless, and turn off direct root login. Test the settings with `sshd -t`, and keep your current session open while you try a second login. Otherwise one typing error can lock you out. A host key warning means the server is not the one you met before, so find out why before you accept it.

```bash
ssh-keygen -t ed25519 -f ~/.ssh/id_work
ssh-copy-id -i ~/.ssh/id_work.pub sam@server.example.com
printf 'PasswordAuthentication no\nPermitRootLogin no\n' |
  sudo tee /etc/ssh/sshd_config.d/00-hardening.conf
# The service is named sshd on Red Hat systems.
sudo sshd -t && sudo systemctl reload ssh
```

### Key points

- First confirm that key login works, then check the new settings with sshd -t before reloading.

### Questions

Question: You are about to turn off password login on a remote server. What do you do to avoid locking yourself out?
Answer: First confirm that key login works, then check the new settings with sshd -t before reloading. Keep the current session open and test a new login in a second terminal, so you can still undo the change.
