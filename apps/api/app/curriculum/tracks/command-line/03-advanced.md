---
title: In depth
level: advanced
---

## SSH keys, agents and host checks
SSH proves identity in both directions. You prove yours with a key pair: the private key stays on your computer, and the public key goes into `~/.ssh/authorized_keys` on the server. The server proves its own with a host key, which your computer remembers in `known_hosts`. A warning that the host key changed can mean a rebuilt server or someone intercepting the connection, so check the new fingerprint before you accept it. An agent keeps an unlocked key in memory, so you type its passphrase once.

Be careful with agent forwarding (`-A`). An administrator on the remote machine can use your agent while you are connected. To pass through a gateway, `ProxyJump` is safer, because your keys are used only from your own computer.

```bash
ssh-keygen -t ed25519 -C "work laptop"
ssh-copy-id deploy@app.example.com
ssh -J you@gateway.example.com deploy@app.example.com
ssh -L 8080:localhost:80 deploy@app.example.com
```

### Key points

- With agent forwarding, someone who controls the gateway can use your agent to sign in elsewhere as you while you are connected.

### Questions

Question: Why is a jump host safer than agent forwarding for reaching a server behind a gateway?
Answer: With agent forwarding, someone who controls the gateway can use your agent to sign in elsewhere as you while you are connected. With a jump host the gateway only passes encrypted traffic along, and authentication happens from your own computer.

## Exit codes and hidden failures
Every command ends with an exit code: 0 means success and any other number means failure. `&&` and `if` act on it. A shell script normally continues after a failed command, and a pipeline reports only the exit code of its last command, so a failed step can look like success. `set -e` stops the script when a command fails, `set -u` treats an unset variable as an error, and `set -o pipefail` makes a pipeline fail if any part of it fails.

These options are not complete protection. `set -e` is ignored inside a condition such as `if` or before `&&` and `||`. Check important steps yourself, and use `trap` to clean up when the script exits.

```bash
false | cat
echo "without pipefail: $?"
set -o pipefail
false | cat
echo "with pipefail: $?"
```

Output:
```text
without pipefail: 0
with pipefail: 1
```

### Key points

- A pipeline returns the exit code of its last command, and gzip succeeded on the partial data.

### Questions

Question: A backup script pipes a database dump into gzip. The dump fails, but the script reports success. Why, and what would you change?
Answer: A pipeline returns the exit code of its last command, and gzip succeeded on the partial data. Turn on pipefail so the dump's failure fails the pipeline, and stop the script when that happens.

## Deleted files that still use disk space
A file name is only an entry in a folder that points to the real file, called an inode. `rm` removes the name. The space is freed only when no name is left and no process has the file open. So if you delete a huge log while a server still writes to it, `df` shows the disk as full while `du` cannot find the file. `lsof +L1` lists open files that have no name left. Restart the process or make it reopen its log to free the space. Emptying a log in place also works if the program opened it for appending.

The other surprise is a disk with free space that still refuses new files. It may have run out of inodes because of millions of tiny files. `df -i` shows that.

```bash
mkdir logs && cd logs
echo "still here" > app.log
exec 3< app.log
rm app.log
ls | wc -l | tr -d ' '
cat <&3
exec 3<&-
```

Output:
```text
0
still here
```

### Key points

- A running process still has the file open, so the system keeps its data even though the name is gone.

### Questions

Question: You deleted a 40 GB log file but df shows no change. What is going on, and how do you get the space back?
Answer: A running process still has the file open, so the system keeps its data even though the name is gone. Find the process with lsof, then restart it or tell it to reopen its log file.
