---
title: The basics
level: basic
---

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

### Key points

- Without quotes, Bash splits the value at spaces and expands characters such as *.

### Questions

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

### Key points

- Zero means the command succeeded, and any other number means it failed.

### Questions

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

### Key points

- Standard output often goes into a file or the next command, and messages would mix with the real data there.

### Questions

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

### Key points

- The pattern gives Bash the real file names as separate items, so a name with spaces stays whole.

### Questions

Question: Why is looping over *.txt safer than looping over the output of ls?
Answer: The pattern gives Bash the real file names as separate items, so a name with spaces stays whole. The output of ls is text that Bash splits at spaces, which breaks such names into pieces.
