---
title: Going further
level: intermediate
---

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

### Key points

- Without quotes the shell may expand the pattern to matching files in the current folder before find runs.

### Questions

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

### Key points

- On a file it lets you run the file as a program.

### Questions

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

### Key points

- Plain kill sends TERM, which lets the program finish work, save data and release locks.

### Questions

Question: Why should you try a plain kill before kill -9?
Answer: Plain kill sends TERM, which lets the program finish work, save data and release locks. Signal 9 ends it at once with no cleanup, which can leave damaged files or stale locks behind.
