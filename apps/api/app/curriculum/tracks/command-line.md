---
title: Command line
group: tools
summary: Move around, search, connect commands and manage processes in a Unix shell.
aliases: Linux command line, Unix shell, terminal commands, bash shell, zsh
---

# Basic

## Paths and the working directory
Your shell is always in one folder, called the working directory. `pwd` prints it and `cd` changes it. An absolute path starts at the root, like `/home/you/notes`, and means the same thing from anywhere. A relative path starts at the working directory, so `notes/today.txt` depends on where you are. A single dot means this folder, two dots mean the parent, and `~` means your home folder. Many "No such file or directory" errors simply mean you ran the command from a different folder than you thought.

```bash
mkdir -p shop/src
touch shop/src/main.txt
cd shop/src
ls
cd ..
ls src/main.txt
```

Output:
```text
main.txt
src/main.txt
```

Question: A script works in your terminal but says a file is missing when a scheduler runs it. How could relative paths explain this?
Answer: A relative path is resolved from the working directory, and the scheduler starts the script in a different folder. Use an absolute path, or change to a known folder at the start of the script.

## Copying, moving and deleting files
`cp` copies, `mv` moves or renames, and `rm` deletes. Copying a folder needs `cp -r`, and deleting one needs `rm -r`. There is no trash folder: what `rm` removes is gone. `cp` and `mv` also replace an existing target without asking, unless you add `-i` or your system sets it for you. The shell expands `*` into matching names before the command runs, so put `echo` or `ls` in front of a pattern to see what it matches before you use that pattern with `rm`.

```bash
mkdir demo && cd demo
touch a.log b.log keep.txt
echo rm *.log
rm *.log
ls
```

Output:
```text
rm a.log b.log
keep.txt
```

Question: Why is it wise to run echo rm *.log before rm *.log?
Answer: The shell replaces the pattern with file names before rm starts, and rm deletes for good. Echo shows the exact command that would run, so you can catch a wrong pattern in time.

## Pipes and redirection
Every command has three standard streams: input, normal output and error output. A pipe, `|`, sends the normal output of one command into the input of the next, so small tools combine into bigger ones. `>` writes normal output to a file and replaces what was there, while `>>` adds to the end. Error output is separate: `2>` redirects it, and it does not go through a plain pipe. That separation is useful, because error messages do not get mixed into your data.

```bash
printf 'red\nblue\nred\ngreen\nred\n' > colors.txt
sort colors.txt | uniq -c | sort -rn | head -n 1 | awk '{print $2, $1}'
echo "extra" >> colors.txt
wc -l < colors.txt | tr -d ' '
```

Output:
```text
red 3
6
```

Question: You pipe a command into grep, but its error messages still appear on the screen. Why?
Answer: A pipe carries only normal output. Errors go to a separate stream that still points at the terminal, so you must redirect that stream if you want to filter or hide it.

# Intermediate

## Searching with find and grep
Use `find` to look for files by name, size, age or type, and `grep` to look for text inside files. `grep -r` searches a folder, `-n` shows line numbers, `-i` ignores case and `-l` prints only the file names. Quote the pattern you give to `find`. Without quotes, the shell may expand `*.py` itself before `find` sees it, and you get wrong results or an error. To run a command on what you find, `-exec ... {} +` passes many files at once and handles spaces in names correctly.

```bash
mkdir -p app/lib
echo "timeout = 30" > app/main.conf
echo "retries = 2" > "app/lib/my extra.conf"
find app -name '*.conf' | sort
grep -rn "retries" app
find app -name '*.conf' -exec cat {} + | wc -l | tr -d ' '
```

Output:
```text
app/lib/my extra.conf
app/main.conf
app/lib/my extra.conf:1:retries = 2
2
```

Question: Why should the name pattern in a find command be in quotes?
Answer: Without quotes the shell may expand the pattern to matching files in the current folder before find runs. Find then looks for those exact names, or fails, instead of matching the pattern in every folder.

## Permissions and ownership
Each file has an owner, a group and three sets of permissions: for the owner, for the group and for everyone else. Each set can allow read, write and execute. In numbers, read is 4, write is 2 and execute is 1, so `640` means the owner can read and write, the group can read, and others get nothing. On a folder the meaning changes: execute lets you enter it, and write lets you add or delete names in it. That is why you can delete a file you cannot write to, if you can write to its folder. Avoid `chmod 777`. It hides the real ownership problem and lets every user change the file.

```bash
touch report.txt
chmod 640 report.txt
ls -l report.txt | cut -c 1-10
chmod u+x,g-r report.txt
ls -l report.txt | cut -c 1-10
```

Output:
```text
-rw-r-----
-rwx------
```

Question: What does the execute permission mean on a folder, as opposed to a file?
Answer: On a file it lets you run the file as a program. On a folder it lets you enter the folder and reach the files inside it by name.

## Processes, jobs and signals
A running program is a process with a number, its PID. `ps aux` lists processes and `top` shows which ones use the most CPU and memory. `kill` sends a signal. By default it sends TERM, which asks the program to stop and lets it save data and close connections. `kill -9` sends KILL, which the program cannot catch, so it gets no chance to clean up. Use it only when TERM did not work. Add `&` to run a command in the background. A process started from an SSH session may stop when the session ends, so run long work under a service manager or a tool such as `tmux`.

```bash
sleep 60 &
pid=$!
kill "$pid"
wait "$pid" 2> /dev/null
echo "exit code $?"
```

Output:
```text
exit code 143
```

Question: Why should you try a plain kill before kill -9?
Answer: Plain kill sends TERM, which lets the program finish work, save data and release locks. Signal 9 ends it at once with no cleanup, which can leave damaged files or stale locks behind.

# Advanced

## SSH keys, agents and host checks
SSH proves identity in both directions. You prove yours with a key pair: the private key stays on your computer, and the public key goes into `~/.ssh/authorized_keys` on the server. The server proves its own with a host key, which your computer remembers in `known_hosts`. A warning that the host key changed can mean a rebuilt server or someone intercepting the connection, so check the new fingerprint before you accept it. An agent keeps an unlocked key in memory, so you type its passphrase once.

Be careful with agent forwarding (`-A`). An administrator on the remote machine can use your agent while you are connected. To pass through a gateway, `ProxyJump` is safer, because your keys are used only from your own computer.

```bash
ssh-keygen -t ed25519 -C "work laptop"
ssh-copy-id deploy@app.example.com
ssh -J you@gateway.example.com deploy@app.example.com
ssh -L 8080:localhost:80 deploy@app.example.com
```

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

Question: You deleted a 40 GB log file but df shows no change. What is going on, and how do you get the space back?
Answer: A running process still has the file open, so the system keeps its data even though the name is gone. Find the process with lsof, then restart it or tell it to reopen its log file.
