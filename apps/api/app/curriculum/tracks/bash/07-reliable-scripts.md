---
title: Scripts you can rely on
level: advanced
---

## Strict mode and where it stays silent
By default, Bash goes on after an error. A script says `cd /data/old` and then `rm -r *`. If the directory does not exist, `cd` fails, and `rm` deletes whatever is in the directory where the script happened to be. **Strict mode** is a common first line that turns such failures into a stop. You also have to know its gaps, or it gives you false safety.

### The line

```bash
#!/usr/bin/env bash
set -euo pipefail
```

- `-e` ends the script when a command fails, that is, when its status is not 0.
- `-u` treats the use of an unset variable as an error, so typing mistakes are found.
- `-o pipefail` gives a pipeline the status of the last part that failed.

```bash
run() { bash -c "$1" 2> /dev/null || echo "stopped"; }
run 'false; echo "went on"'
run 'set -e; false; echo "went on"'
run 'set -u; echo "value: $missing"; echo "went on"'
run 'set -eo pipefail; false | cat; echo "went on"'
```

Output:
```text
went on
stopped
stopped
stopped
```

Only the first script reaches its second command. The others stop before it.

### Expected failures

Some commands fail as part of normal work. `grep` returns 1 when it finds nothing. Say what you expect:

```bash
set -euo pipefail
count=$(printf 'red\n' | grep -c blue || true)
echo "count: $count"
if printf 'red\n' | grep -q blue; then echo "blue"; else echo "no blue"; fi
rm /no/such/file 2> /dev/null || echo "nothing to delete"
name=${1:-nobody}
echo "$name"
```

Output:
```text
count: 0
no blue
nothing to delete
nobody
```

`${1:-nobody}` is needed because of `-u`: `$1` alone would stop the script when no argument is given.

### Where -e does not act

Bash ignores `-e` wherever a status is being **tested**:

- in the condition of `if`, `while` and `until`
- before `&&` and `||`
- after `!`
- in all parts of a pipeline but the last, without `pipefail`

The first point reaches further than most people think. It holds for a whole function that is called in such a place:

```bash
set -e
check() {
  false
  echo "check went on after a failure"
}
if check; then
  echo "and it reported success"
fi
```

Output:
```text
check went on after a failure
and it reported success
```

Called alone, `check` would end the script at `false`. Called in `if`, the option is off for everything inside, and the last command, `echo`, gives the status. So in functions, test the important steps yourself: `cp "$a" "$b" || return 1`.

Three more gaps:

- `local x=$(command)` hides the failure behind the status of `local`.
- `echo "$(false)"` succeeds, because the status is that of `echo`.
- A failure in `< <(command)` is not seen at all.

And one trap in the other direction: `(( count++ ))` returns 1 when `count` was 0, and it ends the script although nothing is wrong.

### What to do with this knowledge

Some experts reject `set -e`, because its rules are hard to remember. Others use it everywhere. A useful middle way:

1. Turn on strict mode, as a net for the failures that you did not think of.
2. Check every step that matters yourself, with a message that helps.
3. Do not rely on it inside functions that are called in conditions.

A small helper makes explicit checks short:

```bash
die() {
  echo "error: $*" >&2
  exit 1
}

deploy() (
  [[ -d $1 ]] || die "no such directory: $1"
  cd -- "$1" || die "cannot enter $1"
  echo "deploying from $1"
)
deploy /no/such/dir 2>&1 || echo "stopped with $?"
```

Output:
```text
error: no such directory: /no/such/dir
stopped with 1
```

### Useful companions

- `cd "$dir" || exit 1`, always, also without strict mode.
- `rm -rf -- "${target:?}/cache"`: `:?` stops when the variable is empty, and that prevents `rm -rf /cache`.
- `shopt -s inherit_errexit` (Bash 4.4) lets `-e` also act inside `$(...)`, where it is off by default.
- `set -E` lets an `ERR` trap act in functions. The next lesson uses it.
- `IFS=$'\n\t'` is part of some versions of strict mode. If you quote your variables, you do not need it.

### Exercise

The script starts with `set -euo pipefail`. Which of these lines end it, and why? (a) `grep -q x file && echo yes`, with no match. (b) `n=0; ((n++))`. (c) `total=$(cat missing.txt | wc -l)`. (d) `local v=$(false)` in a function.

### Solution

(a) does not end it: the failing command stands before `&&`. But if this line is the **last** one of a function, the function returns 1, and the call may then end the script. (b) ends it: the value of `n++` is 0, so the status is 1. (c) ends it: `cat` fails, `pipefail` passes this on, and an assignment has the status of its command substitution. (d) does not end it: the status is that of `local`.

### Key points

- `-e` stops at a failure, `-u` at an unset variable, and `pipefail` notices failures inside a pipeline.
- `-e` is off in conditions, before `&&` and `||`, and in every function called there.
- `local x=$(cmd)` hides failures, and `((n++))` can stop the script for no reason.
- Use strict mode as a net, and check important steps yourself.

### Questions

Question: What does `set -euo pipefail` do?
Answer: The script ends when a command fails, the use of an unset variable is an error, and a pipeline fails when any part of it fails. It catches many forgotten checks, but it has gaps, above all in conditions.

Question: A function stops on errors when called alone but not in `if my_function; then`. Why?
Answer: In a condition, Bash ignores set -e for everything that runs there, including the body of the function. The function goes on after a failure, and only its last status counts. Important steps need an explicit `|| return 1`.

Question: How do you allow a command to fail in a script with set -e?
Answer: Test it: `if command; then`, or `command || true` when the result does not matter, or `command || status=$?` when I need the number. For a few lines, `set +e` and `set -e` around them work too.

Question: Why is `rm -rf "$dir/"*` dangerous, and how do you protect it?
Answer: If `dir` is empty, it becomes `rm -rf /*`. `"${dir:?}"/*` stops with an error when the variable is empty or unset. I would also check that the directory is the one I expect.

## Cleaning up with trap
A script makes temporary files, takes a lock or starts a server for a test. Whatever happens, it must clean up, also when it fails halfway or someone presses Ctrl+C. The last line of the script is the wrong place, because it may never be reached.

### trap EXIT

`trap 'commands' EXIT` stores commands that Bash runs when the shell ends, for whatever reason: the last line, `exit`, `set -e` or an interrupt.

```bash
job() (
  work=$(mktemp -d)
  trap 'rm -rf -- "$work"; echo "cleaned up"' EXIT
  echo "data" > "$work/part.txt"
  echo "working"
  exit 3
)
job
echo "status $?"
```

Output:
```text
working
cleaned up
status 3
```

- `mktemp -d` creates a new private directory with a random name. A fixed name such as `/tmp/work` could clash with a second run, or an attacker could prepare it as a link.
- Set the trap **right after** you create the thing. A failure in between would leave it behind.
- Single quotes keep `$work` from being replaced now. It is read when the trap runs.
- The status stays the one of the script, unless the trap calls `exit` itself.

Only `SIGKILL`, a crash of the machine and `exec` escape the trap. So the next run must still cope with leftovers.

### Keeping the exit status

Inside the trap, the first thing you can read is the status that led to the end:

```bash
job() (
  finish() {
    local status=$?
    if (( status == 0 )); then echo "finished well"; else echo "failed: $status"; fi
  }
  trap finish EXIT
  "$@"
)
job true
job bash -c 'exit 7'
```

Output:
```text
finished well
failed: 7
```

That is a good place for a message to a monitoring system. A function as the trap is easier to read than a long line in quotes. There is only one `EXIT` trap for each shell, and a second `trap ... EXIT` replaces the first. So collect all cleanup in one function.

### Signals

You can also react to signals: `INT` comes from Ctrl+C, `TERM` from `kill`, and `HUP` from a closed terminal.

```bash
cat > worker.sh << 'END'
stop=no
trap 'stop=yes' TERM INT
for step in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  sleep 0.1
  if [[ $stop == yes ]]; then
    echo "stopping after a complete step"
    exit 0
  fi
done
END
bash worker.sh &
pid=$!
sleep 0.4
kill "$pid"
wait "$pid"
echo "status $?"
rm worker.sh
```

Output:
```text
stopping after a complete step
status 0
```

The trap only sets a variable, and the loop stops at a good moment. Bash runs a trap **after** the current command has finished. A `sleep 3600` in the foreground therefore delays the reaction by up to an hour. Run it in the background and use `wait`, which is interrupted at once: `sleep 3600 & wait $!`.

If you handle `INT` for cleanup and then want to end, the clean way is to restore the default and send the signal again: `trap - INT; kill -INT $$`. Then the calling program sees that the script was interrupted. In most scripts, the `EXIT` trap is enough, since Bash also runs it when `INT` or `TERM` ends the script.

`trap '' HUP` ignores a signal, and `trap - HUP` restores the default.

### Errors with a place

The `ERR` trap runs when `set -e` would react. With `set -E`, it is also active in functions. That gives you the line of a failure:

```bash
cat > demo.sh << 'END'
set -Eeuo pipefail
trap 'echo "line $LINENO failed: $BASH_COMMAND" >&2' ERR
echo "step one"
cp /no/such/file /tmp 2> /dev/null
echo "step two"
END
bash demo.sh 2>&1
echo "status $?"
rm demo.sh
```

Output:
```text
step one
line 4 failed: cp /no/such/file /tmp 2> /dev/null
status 1
```

`$BASH_COMMAND` holds the command that was running. This small trap saves much searching in the logs of nightly jobs.

### Only one at a time

A cron job that takes longer than its interval starts a second time. `flock` takes a lock on an open file. The kernel frees it when the process ends, whatever the reason, so there is no old lock to delete.

```bash
lock=$(mktemp)
run_once() (
  exec 9> "$lock"
  if ! flock -n 9; then
    echo "already running"
    exit 1
  fi
  echo "got the lock"
  sleep "$1"
)
run_once 0.5 &
sleep 0.2
run_once 0
wait
run_once 0
rm -f -- "$lock"
```

Output:
```text
got the lock
already running
got the lock
```

`flock -n` gives up at once. `flock -w 10` waits up to ten seconds. A lock made with a file that you create and delete yourself does not have this quality: after a crash the file stays, and all later runs refuse to start. `flock` is part of util-linux and missing on macOS, where `mkdir lockdir`, which succeeds for only one process, is the usual replacement.

### Writing files safely

A reader should never see half a file, and a crash should not leave a broken one. Write to a temporary file **in the same directory**, then rename:

```bash
write_config() {
  local target=$1 temp
  temp=$(mktemp "$target.XXXXXX") || return 1
  if cat > "$temp" && [[ -s $temp ]]; then
    mv -- "$temp" "$target"
  else
    rm -f -- "$temp"
    return 1
  fi
}
cd "$(mktemp -d)" || exit 1
echo "port=80" | write_config app.conf && cat app.conf
printf '' | write_config app.conf || echo "refused, still: $(cat app.conf)"
```

Output:
```text
port=80
refused, still: port=80
```

`mv` within one file system is a single step. `mktemp` creates files with mode 600, so set the right mode before the `mv` when others must read the file.

### Key points

- `trap cleanup EXIT` runs however the script ends, except after `SIGKILL`.
- Create temporary files with `mktemp`, and set the trap directly after.
- A signal trap runs only when the current foreground command has ended.
- `flock` prevents two runs at once and leaves no old lock behind.

### Questions

Question: Why put cleanup into an EXIT trap and not at the end of the script?
Answer: The last line runs only when the script gets that far. The EXIT trap also runs after `exit`, after a failure with set -e and after Ctrl+C, so temporary files and locks do not stay behind.

Question: What is wrong with `tmp=/tmp/report.txt` in a script that runs as root?
Answer: The name can be guessed. Two runs overwrite each other, and another user can place a symbolic link with this name that points at an important file, which root then overwrites. `mktemp` creates a new file with a random name and private mode.

Question: How do you make sure that a cron job never runs twice at the same time?
Answer: Take a lock with `flock -n` on a file, either around the command in the crontab or inside the script. The kernel releases it when the process ends, so a crash leaves nothing behind.

Question: Your script has a TERM trap, but it reacts only after minutes. Why?
Answer: Bash runs traps after the running foreground command ends. If that is a long sleep or a copy, the trap waits. Run the long command in the background and use `wait`, which a signal interrupts, and then end the child in the trap.

## Reading options and arguments
A script that others use needs a clear way to be called: options with names, a help text, and useful errors. Bash gives you two ways to read options.

### Positional arguments

For one or two required values, plain positions are enough. `shift` removes the first argument, so that `$2` becomes `$1`.

```bash
send() {
  local target=${1:?target is missing}
  shift
  echo "target: $target, files: $#"
  printf -- '- %s\n' "$@"
}
send web1 "a b.txt" c.txt
```

Output:
```text
target: web1, files: 2
- a b.txt
- c.txt
```

`printf --` is needed because the format starts with a dash.

### Short options with getopts

`getopts` is built in and works in every shell. It handles `-v`, `-n 5`, `-n5` and joined options such as `-vn 5`. It does not know long options.

```bash
backup() {
  local OPTIND=1 option verbose=no copies=1
  while getopts ":vn:h" option; do
    case $option in
      v) verbose=yes ;;
      n) copies=$OPTARG ;;
      h) echo "usage: backup [-v] [-n COPIES] DIR"; return 0 ;;
      :) echo "option -$OPTARG needs a value" >&2; return 2 ;;
      \?) echo "unknown option: -$OPTARG" >&2; return 2 ;;
    esac
  done
  shift $((OPTIND - 1))
  echo "verbose=$verbose copies=$copies dir=${1:-none}"
}
backup -vn 3 /srv
backup /srv
backup -x 2>&1
backup -n 2>&1
```

Output:
```text
verbose=yes copies=3 dir=/srv
verbose=no copies=1 dir=/srv
unknown option: -x
option -n needs a value
```

In the text `":vn:h"`, a colon **after** a letter means that the option takes a value, which arrives in `OPTARG`. The colon at the very start lets you write the error messages yourself. `OPTIND` is the position of the next argument. The `shift` at the end removes all options, so that `$1` is the first real argument. Inside a function, make `OPTIND` local, or a second call starts in the wrong place.

### Long options by hand

For long options, a loop with `case` is the common way:

```bash
#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat << 'END'
Usage: deploy [options] VERSION

  -e, --env NAME    target environment (default: staging)
  -n, --dry-run     only show what would happen
  -h, --help        show this text
END
}
fail() { echo "deploy: $1" >&2; echo "Try --help." >&2; exit 2; }

env=staging
dry_run=no
args=()
set -- --env=production -n -- v2.1
while (( $# > 0 )); do
  case $1 in
    -e | --env) env=${2:?--env needs a value}; shift 2 ;;
    --env=*) env=${1#*=}; shift ;;
    -n | --dry-run) dry_run=yes; shift ;;
    -h | --help) usage; exit 0 ;;
    --) shift; args+=("$@"); break ;;
    -*) fail "unknown option: $1" ;;
    *) args+=("$1"); shift ;;
  esac
done
(( ${#args[@]} == 1 )) || fail "exactly one version is needed"
echo "env=$env dry_run=$dry_run version=${args[0]}"
```

Output:
```text
env=production dry_run=yes version=v2.1
```

`set -- ...` replaces the arguments of the script. It stands here only to show a call, and a real script leaves it out. Read the branches:

- `--env production` uses two words, so `shift 2`. `--env=production` is one word.
- `--` ends the options. Everything after it is an argument, even with a dash in front.
- `-*` catches typing errors. Never ignore an unknown option in silence.
- Everything else is collected, so options may also stand after arguments.

This version does not split `-nv` into `-n -v`. For most tools that is acceptable. The external program `getopt` from util-linux can do it, but the one on macOS is different and too old.

### Habits of good tools

- `--help` prints to standard output and ends with 0. A wrong call prints a short message to standard error and ends with 2.
- Offer `--dry-run` for everything that changes or deletes.
- Check all input **before** the first change, not in the middle of the work.
- Let the environment give defaults, and let options win over them: `env=${DEPLOY_ENV:-staging}` before the loop.
- Never take a password as an option, since every user can see it in the process list. Read it from a file, from standard input or from the environment.
- Ask before you delete only when a person is there: `[[ -t 0 ]]` is true if standard input is a terminal.

### A dry run without double code

One function decides for all commands:

```bash
dry_run=yes
run() {
  if [[ $dry_run == yes ]]; then
    printf 'would run:'
    printf ' %q' "$@"
    echo
  else
    "$@"
  fi
}
run rm -- "old file.txt"
dry_run=no
run echo "real run"
```

Output:
```text
would run: rm -- old\ file.txt
real run
```

`%q` prints each word in a form that you could paste into a shell. It works for simple commands. Redirections and pipes happen outside of `run`, so put them into a function and pass its name.

### Exercise

Extend the option loop with `--tag`, which may appear several times and collects all values. Show only the branches and the use.

### Solution

```bash
tags=()
set -- --tag blue --tag "very fast"
while (( $# > 0 )); do
  case $1 in
    --tag) tags+=("${2:?--tag needs a value}"); shift 2 ;;
    *) shift ;;
  esac
done
printf 'tag: %s\n' "${tags[@]}"
```

Output:
```text
tag: blue
tag: very fast
```

An array keeps values with spaces whole. A single variable would keep only the last value.

### Key points

- `getopts` reads short options, and a `while` with `case` reads long ones.
- `--` ends the options, and an unknown option must be an error.
- Help goes to standard output with status 0, and a wrong call to standard error with status 2.
- Check everything first, offer `--dry-run`, and never take secrets as arguments.

### Questions

Question: What does the text `":ab:"` mean for getopts?
Answer: The leading colon turns on silent error handling, so the script prints its own messages. `a` is an option without a value, and `b:` is one with a value that arrives in `OPTARG`.

Question: What is the meaning of `--` on a command line?
Answer: It marks the end of the options. All following words are arguments, even when they start with a dash. That is how you pass a file named `-x`, and why scripts write `rm -- "$file"`.

Question: Why should a password not be passed as an option?
Answer: The arguments of a process are visible to other users through `ps` and `/proc`, and they often end up in shell history and logs. A file with strict permissions, standard input or a secret manager is better.

Question: How do you implement a dry-run option cleanly?
Answer: All changing commands go through one function that either runs its arguments or prints them, quoted with `%q`. Then there is only one place that decides, and the dry run shows the same commands that the real one executes.

## Running jobs in parallel
Ten downloads of six seconds each take a minute one after another, and about six seconds together. Bash can start jobs in the background and wait for them. The hard part is not to lose their failures.

### Background jobs and wait

`&` starts a command without waiting. `$!` is its process number. `wait` waits.

```bash
job() { sleep "0.$1"; return "$2"; }

job 1 0 &
pids=($!)
job 2 4 &
pids+=($!)
job 1 0 &
pids+=($!)

failed=0
for pid in "${pids[@]}"; do
  wait "$pid" || { echo "a job ended with $?"; failed=$((failed + 1)); }
done
echo "$failed of ${#pids[@]} jobs failed"
```

Output:
```text
a job ended with 4
1 of 3 jobs failed
```

`wait` without a number waits for all jobs and returns 0, whatever happened to them. So a plain `wait` hides every failure. Collect the numbers and wait for each one. A job that has already ended is no problem, since Bash remembers its status.

`set -e` does not react to a failing background job either.

### Knowing which job failed

An associative array connects the number with a name:

```bash
check() { [[ $1 != db2 ]]; }

declare -A name_of
for host in web1 db1 db2; do
  check "$host" &
  name_of[$!]=$host
done
for pid in "${!name_of[@]}"; do
  wait "$pid" || echo "failed: ${name_of[$pid]}"
done
```

Output:
```text
failed: db2
```

### Not too many at once

A thousand jobs at the same time use up memory, connections or the patience of the other server. Limit them. From Bash 4.3 on, `wait -n` waits for the **next** job that ends:

```bash
limit=2
running=0
bad=0
for n in 1 2 3 4 5; do
  if (( running >= limit )); then
    wait -n || bad=$((bad + 1))
    running=$((running - 1))
  fi
  ( sleep 0.1; (( n != 3 )) ) &
  running=$((running + 1))
done
while (( running > 0 )); do
  wait -n || bad=$((bad + 1))
  running=$((running - 1))
done
echo "failures: $bad"
```

Output:
```text
failures: 1
```

At most two jobs run together. For a simple list, `xargs -P` does the same in one line and is usually the better choice:

```bash
printf '%s\n' web1 web2 web3 |
  xargs -P 2 -I{} bash -c 'echo "checking $1"' _ {} | sort
```

Output:
```text
checking web1
checking web2
checking web3
```

`{}` is passed as an argument and not built into the code. To use a function of your script there, export it first with `export -f name`. GNU `parallel` can do more, such as keeping the order of the output, but it must be installed.

### Output

When several jobs print, their lines arrive in any order, and long outputs can mix. Give each job its own file and join them at the end:

```bash
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
for host in web1 web2; do
  { echo "== $host"; echo "all fine"; } > "$dir/$host.txt" 2>&1 &
done
wait
cat "$dir"/*.txt
```

Output:
```text
== web1
all fine
== web2
all fine
```

### Variables do not come back

A background job is a subshell. It cannot change a variable or an array of the script. It can report with its status, through a file, or through a pipe. Files are the simplest.

Writing to **one** common file from several jobs is risky. Short lines with `>>` usually arrive whole, long ones may not. A `flock` around the write makes it safe.

### Stopping everything

When the script ends early, its children go on. End them in the trap:

```bash
stop_children() {
  local pids
  pids=$(jobs -pr)
  [[ -z $pids ]] || kill $pids 2> /dev/null
}
trap stop_children EXIT
```

`jobs -pr` lists the numbers of running jobs. Here the missing quotes are intended, because the list must be split.

A time limit for each job is just as important. `timeout 30 curl ...` ends a call that hangs, with status 124. Without it, one dead server blocks the whole script.

### How many?

For work that computes, use about as many jobs as there are cores, `$(nproc)`. For work that waits for a network, more can help, but the other side sets the limit. Start with a small number, measure, and stop raising it when the time no longer falls.

### Exercise

Run three functions `lint`, `test_unit` and `build` at the same time. Print `ok` only if all succeed, and otherwise the names of those that failed.

### Solution

```bash
lint() { sleep 0.1; }
test_unit() { sleep 0.1; return 1; }
build() { sleep 0.1; }

steps=(lint test_unit build)
pids=()
for step in "${steps[@]}"; do
  "$step" &
  pids+=($!)
done
failed=()
for i in "${!steps[@]}"; do
  wait "${pids[i]}" || failed+=("${steps[i]}")
done
if (( ${#failed[@]} == 0 )); then echo "ok"; else echo "failed: ${failed[*]}"; fi
```

Output:
```text
failed: test_unit
```

The two arrays have the same positions, so the number leads to the name. All three run to the end, and you see every failure at once.

### Key points

- `&` starts a job, `$!` is its number, and `wait NUMBER` returns its status.
- A plain `wait` returns 0 even when jobs failed.
- Limit the number of jobs with `wait -n` or `xargs -P`, and give each a time limit.
- Jobs cannot change your variables, so let them report by status or file.

### Questions

Question: A script starts five background jobs and then calls `wait`. One fails, but the script reports success. Why?
Answer: `wait` without arguments waits for all and returns 0. I store each `$!` and call `wait` for each number, so I see every status and can name the job that failed.

Question: How do you limit the number of parallel jobs?
Answer: For a list, `xargs -P N` is the simplest. In a loop, I count the running jobs and call `wait -n` when the limit is reached, which returns as soon as one ends.

Question: Why does a counter raised in background jobs stay at zero?
Answer: Each job runs in its own process with a copy of the variables. The changes are lost when it ends. The jobs can report through their exit status or write results to files, which the script reads after the wait.

## Keeping data out of code
A shell script often builds commands from data: a file name, an argument, a line from a list. If data can turn into code, someone who controls the data controls your machine. The good news is that a few habits close nearly all of these holes.

### Where data becomes code

A normal quoted variable is safe. Bash replaces `"$name"` once and does not read the result as a command, whatever it holds. Danger begins when the text is parsed a **second** time:

```bash
name='report; echo INJECTED'

bash -c "echo file: $name"
echo "---"
bash -c 'echo "file: $1"' _ "$name"
```

Output:
```text
file: report
INJECTED
---
file: report; echo INJECTED
```

In the first call, the outer shell writes the value into the program text, and the inner shell runs the hidden command. In the second, the program text is fixed in single quotes, and the value arrives as an argument. `_` fills `$0`.

The same second reading happens with:

- `eval "$text"`
- `ssh host "command $value"`, because a shell on the other side reads the text
- `find -exec sh -c "... {} ..."` and `xargs sh -c "... {} ..."`
- `trap "rm $file" EXIT` in double quotes
- `su -c`, `watch` and entries for cron or `at`
- text for other languages: SQL, awk, Python, JSON

### ssh

`ssh` joins its arguments with spaces and gives the text to the remote shell. The quotes that you typed are gone by then. Send the value in a form that the other shell reads as one word, or do not send it as code at all:

```bash
file="it's a report.txt"
printf 'ssh web1 "cat -- %q"\n' "$file"
echo "ssh web1 \"cat -- ${file@Q}\""
```

Output:
```text
ssh web1 "cat -- it\'s\ a\ report.txt"
ssh web1 "cat -- 'it'\''s a report.txt'"
```

`printf %q` and `${x@Q}` create such a form. Another good way is to pass the script over standard input and the values as arguments: `ssh web1 bash -s -- "$(printf %q "$file")" < remote.sh`.

### eval

`eval` joins its arguments and runs them as a new command line. It is hardly ever needed. For a variable whose name is in another variable, use `local -n` or `${!name}`. For options, use an array. For a table, use an associative array. If you see `eval` in a review, ask what it replaces.

### Names that look like options

A file can be called `-rf` or `--help`. Put `--` before names, or start them with `./`:

```bash
cd "$(mktemp -d)" || exit 1
touch -- "-n" "a.txt"
cat -- * | wc -l
ls -1 ./*
```

Output:
```text
0
./-n
./a.txt
```

### Arithmetic and tests

Data in `$(( ))`, in `(( ))` and with `-eq` in `[[ ]]` is evaluated as an expression. A text such as `a[$(command)]` runs the command. Check numbers from outside with `[[ $n =~ ^[0-9]+$ ]]` before you calculate.

### Settings files

`source settings.conf` runs the file as code. That is fine for a file that only you can write. For a file that others can change, read `key=value` lines yourself and accept only the keys that you know.

### Temporary files, modes and PATH

- Use `mktemp`, never a fixed name in `/tmp`.
- Set `umask 077` before you write secrets.
- In a script for root, set `PATH=/usr/sbin:/usr/bin:/sbin:/bin` at the top, so that nobody can slip in another `tar`.
- A script that root runs must not be writable for others, and neither may its directory.
- Never give a shell script the setuid bit. Linux ignores it on scripts, and for good reasons.

### Secrets

Arguments are visible in the process list. `set -x` prints every value to the log. The environment is inherited by all children. So read a secret from a file with mode 600, keep it in a variable that is not exported, and pass it over standard input: `curl --config - <<< "header = \"Authorization: Bearer $token\""`. Turn off `set -x` around such lines.

### Downloads

`curl https://example.com/install.sh | bash` runs whatever the server sends, and if the connection breaks, it runs half of it. Download to a file, compare the checksum, read it, then run it. If you offer such a script yourself, put everything into a function `main` and call it in the last line. A cut-off file then does nothing.

### Exercise

Find the holes: `eval "tar -czf /backup/$1.tar.gz $2"` and `psql -c "DELETE FROM users WHERE name = '$1'"`. Write better versions.

### Solution

In the first, both arguments become code. No `eval` is needed. In the second, a quote in the name ends the text in SQL, and the rest is run as SQL.

```bash
backup() {
  [[ $1 =~ ^[A-Za-z0-9_-]+$ ]] || { echo "bad name" >&2; return 2; }
  tar -czf "/backup/$1.tar.gz" -- "$2"
}

delete_user() {
  psql -v name="$1" <<< "DELETE FROM users WHERE name = :'name';"
}
```

The check also keeps out `../`, so nobody can write outside of `/backup`. `psql` replaces `:'name'` with the value as a properly quoted text. This works for input from a file or standard input and not with `-c`.

### Key points

- A quoted variable is safe, and danger comes when a second program parses the text as code.
- Keep program text in single quotes and pass values as arguments.
- `printf %q` prepares a value for another shell, and `--` stops names from being read as options.
- Avoid `eval`, fixed names in `/tmp`, and secrets in arguments.

### Questions

Question: Why is `bash -c "process $file"` dangerous, and what is the safe form?
Answer: The value of `file` becomes part of the code that the new shell reads, so a name such as `x; rm -rf ~` runs a second command. Safe is `bash -c 'process "$1"' _ "$file"`, where the value is only data.

Question: When is eval acceptable?
Answer: Almost only for text that a trusted program creates for this purpose, such as `eval "$(ssh-agent -s)"`. For dynamic names, options or tables, Bash has name references, arrays and associative arrays.

Question: What is wrong with `curl ... | sudo bash`?
Answer: Code from the network runs as root without anyone having seen it, and a broken connection can run half a script. Download it, check the checksum or signature, read it and then run it, or use a package.

Question: How do you pass a file name with spaces to a command over ssh?
Answer: ssh sends one text that the remote shell parses again, so the name must be quoted for that shell. `ssh host "cat -- $(printf %q "$file")"` does this. Quotes that only the local shell sees are not enough.

## Debugging and ShellCheck
A script does something else than you think. Guessing wastes time. Bash can show you exactly what it runs, and a checker finds most mistakes before the first run.

### First: read the message

```text
backup.sh: line 14: syntax error near unexpected token `fi'
backup.sh: line 22: [: too many arguments
backup.sh: line 9: cd: /data/new files: No such file or directory
backup.sh: line 31: $'\r': command not found
```

The line number is where Bash **noticed** the problem. For syntax errors, the cause is often above: a missing `then`, `do`, `;;` or a quote that was never closed. "unexpected end of file" means that something is still open at the end.

| Message | Usual cause |
|---|---|
| `command not found` for a variable's name | spaces around `=` |
| `[: too many arguments` | a variable without quotes in `[ ]` |
| `[: =: unary operator expected` | an empty variable in `[ ]` |
| `unbound variable` | `set -u` and a typing error or a missing argument |
| `$'\r': command not found` | the file has Windows line endings |
| `bad substitution` | the script runs in `sh` and not in Bash |
| `ambiguous redirect` | an empty or split variable after `>` |

### Check without running

`bash -n script.sh` reads the file and reports syntax errors, without running anything. It does not find wrong commands or logic.

**ShellCheck** goes much further. It knows hundreds of typical mistakes and explains each one with a number:

```text
In deploy.sh line 7:
rm -rf $target/old
       ^-----^ SC2086 (info): Double quote to prevent globbing and word splitting.

In deploy.sh line 9:
cd $dir
^-----^ SC2164 (warning): Use 'cd ... || exit' in case cd fails.
```

Run it on every script, in the editor and in the CI. If a finding is wrong for your case, turn it off for one line and say why:

```bash
# The list must be split into words here.
# shellcheck disable=SC2086
kill $pids
```

It is the single best step for the quality of shell scripts. `shfmt` formats the code in one style.

### Watching it run

`set -x` prints each command **after** all replacements, so you see the real words:

```bash
cat > demo.sh << 'END'
file="my notes.txt"
set -x
ls -d $file
set +x
END
bash demo.sh 2>&1 | grep '^+'
rm demo.sh
```

Output:
```text
+ ls -d my notes.txt
+ set +x
```

There are no quotes around `my notes.txt`, so `ls` got two arguments. If the variable had been quoted, the line would read `+ ls -d 'my notes.txt'`.

`bash -x script.sh` switches it on for the whole run. A better prefix helps in long scripts:

```bash
export PS4='+ ${BASH_SOURCE##*/}:${LINENO}:${FUNCNAME[0]:-main}: '
bash -x deploy.sh 2> trace.log
```

With `exec 5> trace.log; BASH_XTRACEFD=5`, the trace goes to a file of its own and does not mix with the errors. Remember that `-x` also prints secrets.

### Looking at values

Print values so that the borders are visible. A space at the end or a hidden character is easy to miss otherwise.

```bash
value=$'yes\r'
if [[ $value == yes ]]; then echo "equal"; else echo "different"; fi
printf '[%q]\n' "$value"
declare -a list=("a b" c)
declare -p list
```

Output:
```text
different
[$'yes\r']
declare -a list=([0]="a b" [1]="c")
```

`printf %q` shows the carriage return that came from a Windows file. `declare -p` prints a variable with its type and content, also for arrays. `cat -A file` shows line ends as `$` and tabs as `^I`.

### Narrowing down

1. Make the case small: one file instead of a thousand, and a copy of the data.
2. Put `exit` into the middle, and see whether the values are still right there. Then halve again.
3. Run a single function: `source` the script with the `main` guard and call it from the terminal.
4. Replace the dangerous command with `echo`.
5. Compare the surroundings when it works for you and fails elsewhere: `bash --version`, `type command`, `env`, `pwd`, `id`.

For a stop at a certain place, a `read -r -p "continue? "` is a simple breakpoint. `trap 'echo "$LINENO: total=$total"' DEBUG` runs before every command, which shows when a variable changes.

### A stack trace

When functions call functions, `caller` tells who called:

```bash
trace() {
  local i=0 frame
  while frame=$(caller "$i"); do
    set -- $frame
    echo "  in $2, line $1"
    i=$((i + 1))
  done
}
inner() { trace; }
outer() { inner; }
outer
```

Output:
```text
  in inner, line 9
  in outer, line 10
  in main, line 11
```

Called from an `ERR` trap, this gives a picture of the way to the failure.

### Exercise

This script prints `0 files`, although three files exist. Find the reason with the tools of this lesson.

```bash
dir="$HOME/My Data"
count=$(ls $dir | wc -l) 2> /dev/null
echo "$count files"
```

### Solution

`bash -x` shows `ls '/home/sam/My' Data`. The variable is not quoted, so `ls` looks for two directories that do not exist. The error message was hidden by `2> /dev/null`, and the status by the pipe. ShellCheck reports the missing quotes and advises against counting with `ls`. Better:

```bash
shopt -s nullglob
files=("$dir"/*)
echo "${#files[@]} files"
```

### Key points

- The line in a syntax error is where Bash noticed it, and the cause is often above.
- `bash -n` checks syntax, and ShellCheck finds real mistakes, so run it always.
- `set -x` shows the words after all replacements, also secrets.
- `printf %q` and `declare -p` make hidden characters and arrays visible.

### Questions

Question: How do you debug a Bash script that behaves strangely?
Answer: I run ShellCheck first, then `bash -x` with a PS4 that shows line numbers, and I look at the words each command really receives. I print suspicious values with `printf %q`. Then I shrink the input until the fault is easy to see.

Question: What does `$'\r': command not found` mean?
Answer: The script has Windows line endings, so each line ends with a carriage return that Bash takes as part of the command. `sed -i 's/\r$//' file` or `dos2unix` removes them, and a `.gitattributes` rule prevents it.

Question: Why does the message `[: too many arguments` appear?
Answer: A variable without quotes in `[ ]` was split into several words, or a pattern was expanded. Quoting it, or using `[[ ]]`, solves it.

## Portability: Bash, sh and macOS
A script works on your Linux machine and fails in a small container, on an older server or on a colleague's Mac. Three things differ: the shell, its version, and the tools around it.

### Which shell is it?

`sh` is not a certain program. It is a name for a shell that follows the **POSIX** standard. On Debian and Ubuntu it is `dash`, on Alpine it is BusyBox `ash`, and on other systems it may be Bash in a special mode. So a script with `#!/bin/sh` may use only what the standard defines.

| Bash only | In every shell |
|---|---|
| `[[ $a == b* ]]` | `case $a in b*) ... esac` |
| `[[ -f $x && -r $x ]]` | `[ -f "$x" ] && [ -r "$x" ]` |
| arrays | `set -- a b c` and `"$@"` |
| `(( n++ ))` | `n=$((n + 1))` |
| `for ((i = 0; ...))` | `while [ "$i" -lt 10 ]` |
| `{1..5}` | `seq 1 5`, or a while loop |
| `<<< "text"` | `printf '%s\n' "text" \|` |
| `<(command)` | a temporary file |
| `source file` | `. ./file` |
| `function f {` | `f() {` |
| `&> file` | `> file 2>&1` |
| `$'\t'` | `$(printf '\t')` |
| `${x//a/b}`, `${x^^}` | `sed`, `tr` |
| `echo -e`, `echo -n` | `printf` |

`local` is not part of the standard, but nearly all shells know it.

```bash
cat > check.sh << 'END'
name="report.txt"
case $name in
  *.txt) echo "text" ;;
esac
i=1
while [ "$i" -le 2 ]; do
  printf 'round %s\n' "$i"
  i=$((i + 1))
done
END
sh check.sh
rm check.sh
```

Output:
```text
text
round 1
round 2
```

Decide on purpose. For your own servers, `#!/usr/bin/env bash` is a good choice, and you may use all its features. For an install script, a container start or a tool for strangers, write POSIX `sh`, and test it with `dash`. ShellCheck reads the first line and warns about Bash features in an `sh` script. The worst mixture is `#!/bin/sh` with Bash features. It works by chance until it does not.

### Versions of Bash

macOS still ships Bash 3.2 from 2007. These features need more:

| From | Feature |
|---|---|
| 4.0 | associative arrays, `mapfile`, `${x,,}`, `**`, `&>>` |
| 4.2 | `[[ -v name ]]`, negative positions such as `${a[-1]}` |
| 4.3 | `local -n`, `wait -n` |
| 4.4 | `${x@Q}`, `mapfile -d`, empty arrays with `set -u` |
| 5.0 | `EPOCHSECONDS`, `EPOCHREALTIME` |

Say what you need at the beginning, before a strange error does:

```bash
if (( BASH_VERSINFO[0] < 4 )); then
  echo "this script needs Bash 4 or newer, found $BASH_VERSION" >&2
  exit 1
fi
echo "version is new enough"
```

Output:
```text
version is new enough
```

### Different tools

The commands on macOS come from BSD, those on most Linux systems from GNU, and those in small containers from BusyBox. The same name can have other options.

| Task | GNU | BSD and macOS |
|---|---|---|
| change a file with sed | `sed -i 's/a/b/' f` | `sed -i '' 's/a/b/' f` |
| yesterday | `date -d yesterday +%F` | `date -v-1d +%F` |
| size of a file | `stat -c %s f` | `stat -f %z f` |
| all but the last line | `head -n -1` | `sed '$d'` |
| Perl patterns | `grep -P` | not available |
| no run on empty input | `xargs -r` | is the default, newer versions accept `-r` |
| full path | `readlink -f`, `realpath` | newer versions only |
| checksum | `sha256sum` | `shasum -a 256` |

Prefer what works on both: `sed -i.bak`, `wc -c < file` for a size, `find ... -exec` instead of `xargs`. When it is not possible, put the difference into one function and test for the ability, not for the name of the system:

```bash
file_size() { wc -c < "$1" | tr -d ' '; }

hash_of() {
  if command -v sha256sum > /dev/null; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}
cd "$(mktemp -d)" || exit 1
printf 'abc' > f
file_size f
hash_of f | cut -c1-12
```

Output:
```text
3
ba7816bf8f01
```

### Check for tools first

```bash
need() {
  local tool missing=0
  for tool in "$@"; do
    if ! command -v "$tool" > /dev/null; then
      echo "missing: $tool" >&2
      missing=1
    fi
  done
  return "$missing"
}
need awk sed no-such-tool 2>&1 || echo "please install the missing tools"
```

Output:
```text
missing: no-such-tool
please install the missing tools
```

`command -v` is part of the standard and works for programs, builtins and functions. `which` is an extra program that is not always there.

### Language settings

The order of `sort`, ranges such as `[a-z]`, the decimal point in `printf` and the text of messages depend on `LC_ALL` and `LANG`. When you process the output of a program, set `LC_ALL=C` for it, so that it is the same everywhere.

### Performance

Starting a program takes about a millisecond. That is nothing once, and a lot in a loop of 100,000. Inside loops, use parameter expansion and arithmetic instead of `sed`, `cut`, `expr` and `basename`. Better still, remove the loop and let one `awk` read the whole file. If that is not enough, the task is too large for a shell script.

### Exercise

Make this POSIX compliant: `if [[ $1 == *.gz ]]; then files+=("$1"); echo -e "added\t$1"; fi`, where the collected names are later passed to `ls`.

### Solution

```bash
cat > posix.sh << 'END'
add() {
  case $1 in
    *.gz) printf 'added\t%s\n' "$1" ;;
    *) return 1 ;;
  esac
}
# "$@" is the only list in POSIX sh.
set -- a.gz b.txt "c d.gz"
for name do
  shift
  if add "$name"; then set -- "$@" "$name"; fi
done
echo "$# files kept"
END
sh posix.sh
rm posix.sh
```

Output:
```text
added	a.gz
added	c d.gz
2 files kept
```

The loop goes through the list that existed at its start. Each round removes the first item and adds it to the end again if it fits. In the end, `"$@"` holds only the chosen names, and `ls -- "$@"` would work.

### Key points

- `#!/bin/sh` promises only POSIX features, and on many systems it is not Bash.
- macOS has Bash 3.2 and BSD tools, so check versions and avoid GNU options where it matters.
- Test for an ability with `command -v`, and hide differences in one function.
- Starting programs in a loop is what makes shell scripts slow.

### Questions

Question: What is the difference between sh and Bash?
Answer: `sh` is the standard shell interface, provided by dash, BusyBox, Bash or others. Bash adds arrays, `[[ ]]`, process substitution and much more. A script that uses these must say `bash` in its first line.

Question: A script works on Ubuntu when you call `bash deploy.sh` but fails with `sh deploy.sh`. Why?
Answer: On Ubuntu, sh is dash, which does not know Bash features such as `[[` or arrays. The messages are typically "[[: not found" or "Bad substitution". Call it with bash, or write it in POSIX sh.

Question: Your loop over 200,000 lines takes ten minutes. How do you speed it up?
Answer: Each round probably starts programs such as cut or sed. I replace them with parameter expansion, or better, I move the whole work into one awk program, which reads the file once in a single process.
