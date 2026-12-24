---
title: Bash
group: languages
summary: Write shell scripts that handle odd file names, report failures and clean up after themselves.
aliases: Bash scripting, shell scripting, shell script
---

# Basic

## Variables and quotes
You set a variable with `name=value`, with no spaces around the equals sign, and read it with `$name`. Bash then does something new programmers do not expect. If the variable is not in quotes, Bash splits its value at spaces and expands characters such as `*` into file names. A file called `my notes.txt` becomes two words. Put double quotes around variables, as in `"$name"`, to keep the value as one word. Single quotes go further and turn off `$` completely, so the text stays exactly as you typed it.

```bash
file="my notes.txt"
printf '[%s]\n' $file
printf '[%s]\n' "$file"
printf '[%s]\n' '$file'
```

Output:
```text
[my]
[notes.txt]
[my notes.txt]
[$file]
```

Question: Why should you nearly always write a variable inside double quotes?
Answer: Without quotes, Bash splits the value at spaces and expands characters such as *. A name with a space then becomes several words, and a command like rm could act on the wrong files.

## Exit status and conditions
Every command ends with a number called its exit status. Zero means success, and any other number means some kind of failure. You can read the last one in `$?`, but usually you let `if` test the command directly. `&&` runs the next command only after success, and `||` only after failure. To compare values, use `[[ ... ]]`. Inside it, `==` compares text and `-gt` compares numbers. The trap is `[[ 10 > 9 ]]`, which compares text, so it is false because the character 1 comes before 9.

```bash
if printf 'red\ngreen\n' | grep -q green; then
  echo "found green"
fi

[[ 10 -gt 9 ]] && echo "10 is a bigger number"
[[ 10 > 9 ]] || echo "but not later as text"

false
echo "status was $?"
```

Output:
```text
found green
10 is a bigger number
but not later as text
status was 1
```

Question: What does an exit status of zero mean, and how does an if statement use it?
Answer: Zero means the command succeeded, and any other number means it failed. The if statement runs the command and takes the true branch when the status is zero.

## Pipes and redirection
A program has one input and two outputs: standard output for results and standard error for messages. A pipe `|` sends the standard output of one command into the next, so small tools can be combined. `>` writes output to a file and replaces what was there, while `>>` adds to the end. `2>` redirects errors. Order matters. `>out.txt 2>&1` sends both to the file, but `2>&1 >out.txt` sends the errors to the old output, because Bash reads redirections from left to right.

```bash
printf 'pear\napple\npear\n' | sort | uniq -c | sort -rn | awk '{print $2, $1}'

warn() { echo "disk is almost full" >&2; }
warn 2>/dev/null
message=$(warn 2>&1)
echo "captured: $message"
```

Output:
```text
pear 2
apple 1
captured: disk is almost full
```

Question: Why do scripts write error messages to standard error instead of standard output?
Answer: Standard output often goes into a file or the next command, and messages would mix with the real data there. Standard error is separate, so the user still sees problems and you can redirect each one on its own.

## Loops over files and arguments
A `for` loop goes through a list of words. To handle files, let Bash make the list with a pattern such as `*.txt`. Names with spaces stay whole as long as you quote the loop variable. Do not loop over the output of `ls`, because it is plain text and Bash splits it at every space. `"$@"` holds all the arguments given to a script, each kept as one item. One trap: if no file matches the pattern, Bash runs the loop once with the pattern itself, unless you turn on `nullglob`.

```bash
cd "$(mktemp -d)" || exit 1
touch "a one.txt" "b.txt"

shopt -s nullglob
for file in *.txt; do
  echo "text file: $file"
done
for file in *.csv; do
  echo "never printed"
done
```

Output:
```text
text file: a one.txt
text file: b.txt
```

Question: Why is looping over *.txt safer than looping over the output of ls?
Answer: The pattern gives Bash the real file names as separate items, so a name with spaces stays whole. The output of ls is text that Bash splits at spaces, which breaks such names into pieces.

# Intermediate

## Functions and returned values
A function groups commands under a name and reads its arguments as `$1`, `$2` and so on. `return` sets only an exit status from 0 to 255, so it says success or failure and cannot hand back text. To give back a value, print it and let the caller capture it with `$(...)`. Variables in a function are global unless you mark them `local`, and a forgotten `local` can quietly change a variable in the caller. Also remember that a captured function sends everything it prints into the result, so its log lines must go to standard error.

```bash
count=5

full_name() {
  local count=2
  echo "joining $count parts" >&2
  echo "$1 $2"
}

name=$(full_name Asha Rao 2>/dev/null)
echo "$name"
echo "count is still $count"
```

Output:
```text
Asha Rao
count is still 5
```

Question: How does a Bash function give a text value back to its caller, and what must you watch for?
Answer: It prints the text and the caller captures it with $(...), because return can carry only a number from 0 to 255. Any other output, such as log lines, would be captured too, so send it to standard error.

## Arrays keep arguments whole
Building a command in one string goes wrong as soon as a value has a space in it. An array stores each word as its own item, so nothing is split again. Add items with `+=( ... )` and pass them all with `"${args[@]}"`, which gives one word per item. `"${args[*]}"` is different: it joins all items into one single word. Arrays are the right tool for a command with optional flags. They are a Bash feature, so a script that starts with `#!/bin/sh` cannot rely on them.

```bash
show() { printf '%d words:' "$#"; printf ' <%s>' "$@"; echo; }

args=(--name "Asha Rao")
verbose=yes
if [[ $verbose == yes ]]; then
  args+=(--verbose)
fi

show "${args[@]}"
show "${args[*]}"
```

Output:
```text
3 words: <--name> <Asha Rao> <--verbose>
1 words: <--name Asha Rao --verbose>
```

Question: Why build a command's options in an array instead of one long string?
Answer: An array keeps each option as a separate item, so a value with spaces stays one argument. A string would be split at every space, and quotes stored inside it are not read as quotes.

## Reading text line by line
Use `while IFS= read -r line` to handle a file or the output of a command one line at a time. `IFS=` keeps the spaces at the start and end of the line, and `-r` stops Bash from treating backslashes in a special way. The usual trap is where the input comes from. If you pipe into the loop, the loop runs in a subshell, which is a child copy of the shell. Variables you change there are lost when it ends. Feed the loop with `< file` or `< <(command)` and it runs in your own shell. For heavy text work, one `awk` command is much faster than a loop.

```bash
count=0
printf 'a\nb\n' | while IFS= read -r line; do
  count=$((count + 1))
done
echo "after a pipe: $count"

while IFS= read -r line; do
  count=$((count + 1))
done < <(printf 'a\nb\n')
echo "after a redirect: $count"
```

Output:
```text
after a pipe: 0
after a redirect: 2
```

Question: A counter that you raise inside a piped while loop is still zero afterwards. Why?
Answer: The pipe runs the loop in a subshell, so it changes only a copy of the variable. Feed the loop with a redirect or a process substitution so that it runs in the current shell.

## Stopping when something fails
By default a script keeps going after a failed command, which can be dangerous: if `cd` fails, the next `rm` runs in the wrong folder. Many scripts start with `set -euo pipefail`. `-e` ends the script when a command fails, `-u` treats an unset variable as an error, and `pipefail` makes a pipeline fail if any part of it fails, not only the last one. This is a safety net and not a replacement for real checks. When a failure is expected, such as `grep` finding nothing, handle it with `if` or `||`.

```bash
false | cat
echo "without pipefail: $?"

set -o pipefail
false | cat
echo "with pipefail: $?"

set -eu
matches=$(printf 'red\n' | grep blue) || matches="none"
echo "matches: $matches"
```

Output:
```text
without pipefail: 0
with pipefail: 1
matches: none
```

Question: What does pipefail change, and why does it matter for a backup made with a pipe?
Answer: Normally a pipeline reports only the status of its last command. If the dump fails but the compression after it works, the backup looks fine. With pipefail the whole pipeline reports the failure.

# Advanced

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

Question: Why is bash -c "echo $name" dangerous when the name comes from a user?
Answer: The value becomes part of the program text, so the new shell runs any commands hidden in it. Keep the program text fixed in single quotes and pass the value as an argument, where it is only data.
