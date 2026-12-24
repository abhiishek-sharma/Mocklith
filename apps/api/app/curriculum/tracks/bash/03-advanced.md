---
title: In depth
level: advanced
---

## Where set -e stays silent
`set -e` does not stop on every failure. Bash ignores a failure when the command is tested, for example in an `if` or `while` condition, or before `&&` or `||`. This also covers everything inside a function called in such a place, so the function runs on past its own errors. Another gap is `local value=$(command)`. The status you get is that of `local`, which is zero, so the failure is hidden. Declare the variable on one line and assign it on the next. For steps that matter, check the result yourself and do not depend on `-e` alone.

```bash
set -e

check() {
  false
  echo "check went on after a failure"
}
if check; then
  echo "and it reported success"
fi

load() {
  local value=$(false)
  echo "local hid the failure"
}
load
```

Output:
```text
check went on after a failure
and it reported success
local hid the failure
```

### Key points

- Bash turns off the effect of set -e while a command's status is being tested, and that includes everything inside the function.

### Questions

Question: A function stops on errors when called alone but not when called in an if condition. Why?
Answer: Bash turns off the effect of set -e while a command's status is being tested, and that includes everything inside the function. The function must check its important steps itself, for example with || return 1.

## Cleaning up with trap
A script that makes temporary files or takes a lock must clean up however it ends. `trap 'commands' EXIT` runs the commands when the shell exits, whether it reached the last line, called `exit` or was stopped by `set -e`. In Bash it also runs when Ctrl+C ends the script. Create the temporary folder with `mktemp -d`, since a fixed name in `/tmp` can clash with another run or be prepared by an attacker. Set the trap right after you create the thing it removes. Nothing can catch `kill -9`, so the next run must still cope with leftovers.

```bash
work=$(mktemp -d)
(
  trap 'rm -rf -- "$work"; echo "cleaned up"' EXIT
  echo "data" > "$work/part.txt"
  echo "working"
  exit 3
)
echo "status $?"
[[ -e $work ]] || echo "folder is gone"
```

Output:
```text
working
cleaned up
status 3
folder is gone
```

### Key points

- The last line runs only if the script gets that far.

### Questions

Question: Why put cleanup in an EXIT trap instead of on the last line of the script?
Answer: The last line runs only if the script gets that far. An EXIT trap also runs after an early exit, a failure under set -e or Ctrl+C, so temporary files do not stay behind.

## Running jobs in parallel
Adding `&` runs a command in the background, and `$!` gives its process id. Several slow jobs, such as downloads, can then share the waiting time. The trap is losing failures. A plain `wait` waits for every job and returns zero even if one of them failed. Save each process id and call `wait` with it, because then you get the status of that one job. Also limit how many jobs run at once, or you can use up memory or connections. For a long list, `xargs -P 4` starts at most four at a time.

```bash
job() { sleep "0.$1"; return "$2"; }

job 1 0 & pids=($!)
job 2 4 & pids+=($!)
job 1 0 & pids+=($!)

failed=0
for pid in "${pids[@]}"; do
  wait "$pid" || failed=$((failed + 1))
done
echo "$failed of ${#pids[@]} jobs failed"
```

Output:
```text
1 of 3 jobs failed
```

### Key points

- Wait without arguments returns zero no matter how the jobs ended.

### Questions

Question: Your script starts ten background jobs and then calls wait. Why can it report success although a job failed?
Answer: Wait without arguments returns zero no matter how the jobs ended. Save each process id and wait for them one by one, so that you see and can act on every exit status.

## Keep input out of code
Text that is put into a command and then read again as code can run anything. This happens with `eval`, with `bash -c "... $name"` and with `ssh host "... $name"`, because a second shell parses the finished string. Pass values as arguments instead, so the second shell sees data and not code. Normal quoted expansion in your own script is safe from this, since Bash does not parse the value again. One smaller danger remains: a file named `-rf` looks like an option. Write `--` before file names to say that no more options follow. If you must build a remote command, quote each value with `printf %q`.

```bash
name='report; echo INJECTED'

bash -c "echo file: $name"
bash -c 'echo "file: $1"' _ "$name"
```

Output:
```text
file: report
INJECTED
file: report; echo INJECTED
```

### Key points

- The value becomes part of the program text, so the new shell runs any commands hidden in it.

### Questions

Question: Why is bash -c "echo $name" dangerous when the name comes from a user?
Answer: The value becomes part of the program text, so the new shell runs any commands hidden in it. Keep the program text fixed in single quotes and pass the value as an argument, where it is only data.
