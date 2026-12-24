---
title: Interview preparation
level: advanced
---

## Tricky lines and what they print
Interviews about Bash love small snippets. They look harmless, and the answer depends on the order in which Bash does things. For each one, say the result **and** the rule behind it. Cover the output and try first.

### How to think aloud

Go through the steps: words and quotes, braces, variables and commands, splitting, file names, redirection, then the command. Nearly every puzzle is decided at one of these steps. Name the step, and you have shown more than somebody who knows the result by heart.

### Quotes and words

```bash
show() { echo "$#"; }
x="a b  c"
show $x
show "$x"
show '$x' "$x"z
empty=""
show $empty
show "$empty"
```

Output:
```text
3
1
2
0
1
```

Without quotes, the value splits into three words, and the double space counts once. Text that touches a quoted part belongs to the same word. An empty variable without quotes disappears, and with quotes it is one empty argument.

### Status and logic

```bash
false || echo one && echo two
true && false || echo three
! false; echo "$?"
if (( 0 )); then echo yes; else echo no; fi
[[ 010 -eq 8 ]] && echo "octal"
[ "b" \> "a" ] && echo "text order"
```

Output:
```text
one
two
three
0
no
octal
text order
```

`&&` and `||` have the same rank and are read from left to right. In the first line, `echo one` succeeds, so `echo two` runs too. `(( 0 ))` is false, because arithmetic treats 0 as false, the opposite of an exit status. `010` is octal. In `[ ]`, the `>` needs a backslash, or it would be a redirection that creates a file named `a`.

### Subshells

```bash
n=1
( n=2 )
echo "$n"
{ n=3; }
echo "$n"
echo 9 | read -r n
echo "$n"
n=$(n=5; echo "$n")
echo "$n"
```

Output:
```text
1
3
3
5
```

Parentheses, pipes and `$(...)` are subshells, and braces are not. `echo 9 | read n` is a favorite: `read` sets its own copy. `read -r n <<< 9` would work.

### Redirections

```bash
cd "$(mktemp -d)" || exit 1
echo hello > f
cat f > f
wc -c < f
echo hello > f
cat f | cat > g
{ echo out; echo err >&2; } 2>&1 > h | tr a-z A-Z
cat h
```

Output:
```text
0
ERR
out
```

In the second line, the shell empties `f` before `cat` reads it (GNU `cat` may also complain). In the longer line, the errors go into the pipe, and the normal output goes into the file.

### Times of replacement

```bash
a=1
a=2 bash -c 'echo "$a"'
a=2 echo "$a"
f() { echo "$a"; }
a=7
f
trap "echo double $a" EXIT
trap 'echo single $a' EXIT
a=8
```

Output:
```text
2
1
7
single 8
```

`a=2 echo "$a"` prints 1: the current shell replaces `$a` before `echo` gets its new environment. A function reads the variable when it runs. The second trap replaces the first. In single quotes, `$a` is read when the trap fires, so it prints 8.

### Files and patterns

```bash
cd "$(mktemp -d)" || exit 1
touch b a "c d"
for f in $(ls); do printf '%s,' "$f"; done; echo
for f in *; do printf '%s,' "$f"; done; echo
echo "*" '*' *
echo x{1,2}y {1..3..2}
```

Output:
```text
a,b,c,d,
a,b,c d,
* * a b c d
x1y x2y 1 3
```

### Numbers

`$(( 7 / 2 ))` is 3, and `$(( -7 / 2 ))` is -3, because Bash cuts toward zero. `$(( 2 ** 3 ** 2 ))` is 512, since powers are read from the right. `[[ 9 < 10 ]]` is false, because text is compared.

### Exercise

What does this print, and why?

```bash
set -e
f() { false; echo "in f"; }
f || echo "failed"
echo "after"
f
echo "end"
```

### Solution

```text
in f
after
```

In the first call, `f` stands before `||`, so `set -e` is off inside it. `false` is ignored, `echo` succeeds, and `failed` is not printed. In the second call nothing tests the status, so `false` ends the script at once. `end` never appears, and the status of the script is 1.

### Key points

- Name the step that decides: quoting, splitting, patterns, subshell or redirection.
- `&&` and `||` have equal rank and go from left to right.
- Pipes, `( )` and `$( )` are subshells, and `{ }` is not.
- In `a=2 echo "$a"`, the old value is printed, because replacement comes first.

### Questions

Question: What does `echo "5" | read x; echo "$x"` print, and why?
Answer: An empty line, if x was not set before. `read` runs in a subshell because it is part of a pipeline, so its variable is lost. A here string or process substitution keeps it in the current shell.

Question: What is the difference between `$?`, `$!`, `$$` and `$#`?
Answer: `$?` is the exit status of the last command, `$!` the process id of the last background job, `$$` the process id of the shell, and `$#` the number of arguments.

Question: Why does `x=5 echo $x` not print 5?
Answer: The shell replaces `$x` while it builds the command, and at that time x still has its old value. The assignment before the command only changes the environment of that command.

Question: What does `: > file` do?
Answer: The colon is a command that does nothing. The redirection opens the file and empties it, or creates it when it does not exist. It is a short way to clear a log without deleting it.

## Tasks and scenarios with full answers
Besides puzzles, interviewers give small tasks and real situations. A good candidate asks for the size of the data and the odd cases first, writes a simple version, and then says what could break.

### Task 1: the ten most frequent addresses in a log

```bash
printf '%s\n' "192.0.2.1 a" "192.0.2.2 b" "192.0.2.1 c" \
  "192.0.2.3 d" "192.0.2.1 e" |
  awk '{ n[$1]++ } END { for (ip in n) print n[ip], ip }' |
  sort -k1,1nr -k2,2 | head -n 2
```

Output:
```text
3 192.0.2.1
1 192.0.2.2
```

Also name the short form `cut | sort | uniq -c | sort -rn | head`. The difference is worth a sentence: `sort` must handle all lines, while `awk` keeps only one entry for each address.

### Task 2: files with the same content

```bash
cd "$(mktemp -d)" || exit 1
echo one > a.txt
echo two > b.txt
echo one > "copy of a.txt"
find . -type f -exec sha256sum {} + | sort |
  awk '{ hash = $1; sub(/^[^ ]+ +/, "") }
       hash == before { if (!shown) print first; print; shown = 1; next }
       { before = hash; first = $0; shown = 0 }'
```

Output:
```text
./a.txt
./copy of a.txt
```

Equal content gives equal checksums, and `sort` puts them next to each other. For large trees, compare the sizes first, because files of different size cannot be equal, and that saves reading most of them.

### Task 3: keep trying a command

```bash
retry() {
  local tries=$1 delay=$2 n
  shift 2
  for (( n = 1; n <= tries; n++ )); do
    "$@" && return 0
    echo "try $n failed" >&2
    (( n < tries )) && sleep "$delay"
    delay=$(awk -v d="$delay" 'BEGIN { print d * 2 }')
  done
  return 1
}

count=0
sometimes() { count=$((count + 1)); (( count >= 3 )); }
retry 5 0.01 sometimes 2>&1 && echo "worked after $count tries"
```

Output:
```text
try 1 failed
try 2 failed
worked after 3 tries
```

`"$@"` runs the command with its arguments whole. The pause doubles each time, so a struggling server gets room. Say when you would **not** retry: for a wrong password, or for an action that is not safe to run twice.

### Scenario 1: a script works by hand, but not from cron

Name the differences: `PATH`, no profile, the home directory as working directory, no terminal, `sh` as the shell of the crontab line, and `%` as a special character. Say how you would see the error: redirect both channels into a file, or run it now with `env -i`. Fix it with full paths and a `cd` at the start.

### Scenario 2: a script deleted too much

You find `rm -rf $BUILD_DIR/*`. `BUILD_DIR` was empty in one environment, so the line became `rm -rf /*`. Explain the chain: a missing variable is empty text, and the quotes and the check were missing. The better line is `rm -rf -- "${BUILD_DIR:?}"/*`, together with `set -u`, a check that the path lies below an expected directory, and ShellCheck in the CI. Also ask why the script had the right to delete that much.

### Scenario 3: a report takes an hour

You see a loop that calls `grep`, `cut` and `date` for each of a million lines. That is three million processes. Move the work into one `awk` program, load the lookup data into a table in its first block, and sort only the result. Measure before and after with `time`. If the task needs joins of several large files, propose a database, for example SQLite.

### Scenario 4: review this script

```bash
#!/bin/sh
cd $1
for f in `ls *.log`
do
  if [ `cat $f | wc -l` > 1000 ]
  then
    gzip $f
  fi
done
```

Go from the dangerous to the cosmetic:

1. `cd $1` has no check and no quotes. When it fails, the loop works in the wrong directory.
2. `>` in `[ ]` is a redirection. It creates a file named `1000`, and the test is always true.
3. The loop over `ls` breaks names with spaces.
4. `$f` has no quotes, and a name may start with a dash.
5. No file at all leaves the pattern as text.
6. `cat file | wc -l` starts an extra program.

```bash
#!/usr/bin/env bash
cd -- "${1:?directory is missing}" || exit 1
for f in ./*.log; do
  [[ -f $f ]] || continue
  if (( $(wc -l < "$f") > 1000 )); then
    gzip -- "$f"
  fi
done
```

### Scenario 5: Bash or Python?

There is no single right answer. Use Bash when the job is to run programs, move files and connect outputs. Use Python when there is structured data, a web API with several steps, error handling that matters, or more than one developer. A useful sentence: "I start with Bash for glue, and when I need the second associative array, I rewrite it."

### Topics to repeat the evening before

| Topic | One sentence you should be able to say |
|---|---|
| Quoting | what splits, and what is a pattern |
| `"$@"` | why it is not `$*` |
| Exit status | 0 is good, 127, 130, 137 |
| `[[ ]]` | what it does better than `[ ]` |
| Expansion | the order, and the four forms `:-`, `##`, `%%`, `//` |
| Redirection | the order of `2>&1` |
| Subshell | where the variable gets lost |
| Strict mode | what it does, and where it is silent |
| `trap` | cleanup with `EXIT` |
| Text tools | one example each for grep, sed, awk, sort |
| `find` | `-print0`, `-exec +`, `-prune` |
| Safety | `--`, `mktemp`, no `eval`, no secrets in arguments |

### Key points

- Ask about size and odd cases first, then write the simple version, then say what could break.
- In a review, begin with what destroys data and end with style.
- One `awk` instead of a loop with many programs is the usual answer to slow scripts.
- Say openly when Bash is the wrong tool.

### Questions

Question: How would you replace a word in all text files of a project?
Answer: `grep -rlZ --include='*.txt' old . | xargs -0 sed -i.bak 's/old/new/g'`. First I look at the matches with `grep -rn`. `-Z` and `-0` keep names safe, and the `.bak` files or version control let me go back.

Question: How do you check in a script whether a program is installed?
Answer: `command -v jq > /dev/null || { echo "jq is missing" >&2; exit 1; }`. `command -v` is standard and also finds builtins and functions. `which` is a separate program and not always present.

Question: What is your checklist for a script that goes into production?
Answer: A Bash shebang, strict mode, quoted variables, checked arguments, `mktemp` with an EXIT trap, a lock when it runs on a schedule, messages on standard error, meaningful exit codes, a dry run for deletions, ShellCheck without findings, and a test with odd file names.

Question: You need the third column of the last line of a command's output. What do you write?
Answer: `command | awk 'END { print $3 }'`. In most versions of awk, the fields of the last line are still available in the END block. To be fully safe, `command | tail -n 1 | awk '{ print $3 }'` works everywhere.
