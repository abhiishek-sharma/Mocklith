---
title: Going further
level: intermediate
---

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

### Key points

- It prints the text and the caller captures it with $(...), because return can carry only a number from 0 to 255.

### Questions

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

### Key points

- An array keeps each option as a separate item, so a value with spaces stays one argument.

### Questions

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

### Key points

- The pipe runs the loop in a subshell, so it changes only a copy of the variable.

### Questions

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

### Key points

- Normally a pipeline reports only the status of its last command.

### Questions

Question: What does pipefail change, and why does it matter for a backup made with a pipe?
Answer: Normally a pipeline reports only the status of its last command. If the dump fails but the compression after it works, the backup looks fine. With pipefail the whole pipeline reports the failure.
