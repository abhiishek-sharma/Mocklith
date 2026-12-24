---
title: Streams, redirection and pipelines
level: intermediate
---

## Redirection and file descriptors
A program does not know whether its output goes to a screen, a file or another program. It writes to a numbered channel, and the shell decides where that channel leads. This is what makes small tools so easy to combine.

### Three channels

A channel is called a **file descriptor**. Each program starts with three: 0 is standard input, 1 is standard output and 2 is standard error.

| Form | Effect |
|---|---|
| `> file` | output to the file, old content is lost |
| `>> file` | output added at the end |
| `2> file` | errors to the file |
| `&> file` | both to the file (Bash only) |
| `> file 2>&1` | the same, in every shell |
| `< file` | input from the file |
| `<<< "text"` | input from a text |
| `2>&1` | errors to where output goes now |
| `>&2` | output to where errors go now |
| `>\| file` | overwrite, even when `noclobber` forbids it |

The shell opens the file **before** the command starts. That explains two things. `sort names.txt > names.txt` empties the file, because it is cut to zero length before `sort` reads it. Use `sort -o names.txt names.txt`, or write to a temporary file and rename it. And `sudo echo x > /etc/file` fails, because your own shell opens the file.

`set -o noclobber` (or `set -C`) makes `>` refuse to overwrite an existing file.

### The order matters

Bash reads redirections from left to right. `2>&1` copies the **current** target of channel 1.

```bash
cd "$(mktemp -d)" || exit 1
both() { echo "result"; echo "problem" >&2; }

both > one.txt 2>&1
echo "one.txt has $(wc -l < one.txt) lines"

both 2>&1 > two.txt | sed 's/^/from the pipe: /'
echo "two.txt has $(wc -l < two.txt) lines"
```

Output:
```text
one.txt has 2 lines
from the pipe: problem
two.txt has 1 lines
```

In the second call, errors are first sent to where output goes, which is the pipe, and only then does the output move to the file. So this order passes only the errors on. Used on purpose, it is a neat trick.

### Redirecting a whole block

A redirection can stand behind a loop, an `if` or a group in braces. The file is opened once for the whole block.

```bash
cd "$(mktemp -d)" || exit 1
{
  echo "report"
  for n in 1 2 3; do
    echo "line $n"
  done
} > report.txt
wc -l < report.txt
```

Output:
```text
4
```

This is faster than `>>` after each command, and there is only one place to change. Braces need a space after `{` and a `;` or a new line before `}`.

### Redirecting the script itself

`exec` without a command changes the channels of the current shell from this line on. That is a simple way to send everything into a log:

```bash
cd "$(mktemp -d)" || exit 1
(
  exec > run.log 2>&1
  echo "starting"
  ls /no/such/dir
  echo "done"
)
grep -c . run.log
```

Output:
```text
3
```

To see the output and keep it at the same time, use `exec > >(tee -a run.log) 2>&1`. `>( ... )` is explained in the next lesson.

### Your own channels

Numbers from 3 to 9 are free for you. A second channel lets a loop read a list while the commands inside keep the keyboard or another input:

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' web1 web2 > servers.txt
while read -r server <&3; do
  echo "checking $server"
  cat > /dev/null
done 3< servers.txt
```

Output:
```text
checking web1
checking web2
```

`cat` inside the loop swallows all of standard input. That would eat the list if the loop used channel 0. Here the list comes over channel 3 and is safe.

With `exec {log}>> file`, Bash chooses a free number and stores it in the variable `log`. You write with `echo text >&"$log"` and close it with `exec {log}>&-`.

### Special files

`/dev/null` swallows everything and is empty when read. `/dev/stdin` and `/dev/stdout` name the channels as files, for programs that insist on a file name. Many tools accept `-` for the same purpose. `/dev/tty` is the terminal, even when all channels are redirected.

Bash also understands `/dev/tcp/host/port` in redirections. It is not a real file, but it can test a port without other tools: `timeout 3 bash -c '< /dev/tcp/db1.example.com/5432' && echo open`.

### Hiding errors

`2> /dev/null` hides messages. Do it for a single command whose failure you handle, never for a whole script. A hidden error is the hardest one to find.

### Exercise

Run a command that writes results and errors. Store the results in `out.txt`, the errors in `err.txt`, and print the number of lines of each. Then show how to keep the errors only when there are any.

### Solution

```bash
cd "$(mktemp -d)" || exit 1
job() { echo "a"; echo "b"; echo "warn" >&2; }
job > out.txt 2> err.txt
echo "$(wc -l < out.txt) results, $(wc -l < err.txt) errors"
[[ -s err.txt ]] || rm -- err.txt
ls
```

Output:
```text
2 results, 1 errors
err.txt
out.txt
```

`-s` tests for a file with content. An empty error file is deleted.

### Key points

- The shell opens files before the command starts, so a command cannot write to the file it reads.
- Redirections work from left to right, so `> file 2>&1` catches both channels.
- A redirection after `}` or `done` covers the whole block.
- `exec > file` changes the channels of the running script.

### Questions

Question: Why does `sort file > file` destroy the file?
Answer: The shell opens the target and cuts it to zero length before it starts sort, so sort reads an empty file. `sort -o file file` reads everything first, or you write to a temporary file and rename it.

Question: How do you send only standard error into a pipe?
Answer: `command 2>&1 > /dev/null | next`. Standard error is first pointed at the pipe, then standard output is moved away. The order is important, because `2>&1` copies the target of that moment.

Question: What does `exec > log.txt 2>&1` do in a script?
Answer: Without a command, exec applies the redirections to the shell itself. From that line on, all output and errors of the script and its commands go to the file.

## Pipelines, subshells and process substitution
A pipeline is the reason why small tools are enough. It also has three properties that lead to mistakes: its parts run at the same time, each in a process of its own, and its status hides failures.

### How a pipeline runs

`a | b | c` starts all three programs at once. The kernel moves the data through small buffers. When `c` is slow, `b` has to wait, and when `c` ends early, the others receive a signal (`SIGPIPE`) at their next write and end as well.

```bash
yes "line" | head -n 2
echo "status of the parts: ${PIPESTATUS[*]}"
```

Output:
```text
line
line
status of the parts: 141 0
```

`yes` prints forever. `head` stops after two lines, and `yes` is ended. Its status 141 is 128 + 13, and signal 13 is `SIGPIPE`. That is normal and not a fault.

### The status of a pipeline

By default, a pipeline has the status of its **last** command. A failure further left is lost. `set -o pipefail` changes this: the pipeline then returns the last status that is not zero.

```bash
false | cat
echo "default: $?"
set -o pipefail
false | cat
echo "with pipefail: $?"
```

Output:
```text
default: 0
with pipefail: 1
```

Think of `pg_dump shop | gzip > shop.gz`. When the dump fails, `gzip` compresses nothing and succeeds. Without `pipefail`, you believe that you have a backup. `${PIPESTATUS[@]}` holds the status of every part. Read it at once, because the next command replaces it.

With `pipefail`, `big_command | head` can count as a failure because of the 141. Then handle it: `big_command | head || true`, or let one program do both, as `awk 'NR <= 2'` or `grep -m 2`.

### Subshells

A **subshell** is a copy of the shell. It knows all variables, but changes stay inside. You get one in these places:

- each part of a pipeline
- `( ... )`, a group in round brackets
- `$( ... )`, a command substitution
- a command with `&` in the background

This can be useful. Changes that should not last belong in round brackets:

```bash
cd /
(
  cd /tmp || exit 1
  umask 077
  echo "inside: $PWD"
)
echo "outside: $PWD"
```

Output:
```text
inside: /tmp
outside: /
```

`{ ...; }` groups commands **without** a subshell. `exit` in round brackets leaves only the subshell.

### Process substitution

Some commands want file names, but you have commands. `<(command)` runs a command and gives you a name that can be read like a file.

```bash
diff <(printf 'a\nb\nc\n') <(printf 'a\nx\nc\n')
echo "status $?"
```

Output:
```text
2c2
< b
---
> x
status 1
```

Without it, you would need two temporary files. Typical uses:

- compare two sorted lists: `comm -13 <(sort old.txt) <(sort new.txt)`
- compare settings of two servers: `diff <(ssh web1 sysctl -a) <(ssh web2 sysctl -a)`
- feed a loop that must stay in the current shell: `while read -r x; do ...; done < <(command)`

`>(command)` works in the other direction: what is written to the name goes to the command. With `tee`, one stream goes to several places:

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' "ok 1" "error 2" "ok 3" |
  tee all.txt | grep -c ok
wc -l < all.txt
```

Output:
```text
2
3
```

Two limits: the name can be read only once, from start to end, and the status of the command inside is lost. For a step whose failure matters, use a temporary file.

### Pipes with names

`mkfifo queue` creates a **named pipe**, a file that behaves like a pipe between two unrelated processes. A writer waits until a reader is there. You will rarely need it in scripts.

### Useless steps

Some habits only cost time: `cat file | grep x` is `grep x file`, `grep x | wc -l` is `grep -c x`, and `grep x | awk '{print $1}'` is `awk '/x/ {print $1}'`. It is not a fault, but in a loop each program counts.

### Exercise

Two files list user names, unsorted. Print the names that are only in the second. Then print a message when there are none, without creating a file.

### Solution

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' omar mina lena > old.txt
printf '%s\n' lena tariq omar bea > new.txt

mapfile -t added < <(comm -13 <(sort old.txt) <(sort new.txt))
if (( ${#added[@]} == 0 )); then
  echo "nobody new"
else
  printf 'new: %s\n' "${added[@]}"
fi
```

Output:
```text
new: bea
new: tariq
```

`comm` compares two sorted files in three columns: only first, only second, both. `-13` hides the columns 1 and 3.

### Key points

- All parts of a pipeline run at the same time, each in a subshell.
- The status is that of the last command unless `pipefail` is set, and `PIPESTATUS` holds all of them.
- `( )` runs a group in a subshell, and `{ }` runs it in the current shell.
- `<(command)` stands for the output of a command where a file name is expected.

### Questions

Question: A backup script runs `dump | gzip > file` and reports success although the dump failed. Why?
Answer: The status of a pipeline is that of its last command, and gzip succeeded with the little input it got. `set -o pipefail` makes the pipeline fail when any part fails. I would also check the size of the result.

Question: What is a subshell, and where does it surprise people?
Answer: It is a copy of the current shell in a new process. Variables changed there are lost at the end. It appears in pipelines, so a loop after a pipe cannot change variables of the script, and in command substitution, where `exit` ends only the subshell.

Question: What is process substitution good for?
Answer: It lets a command that expects file names read the output of other commands, for example `diff <(cmd1) <(cmd2)`, without temporary files. With `done < <(cmd)`, a loop reads from a command and stays in the current shell.

Question: What is the difference between `( cmds )` and `{ cmds; }`?
Answer: Parentheses start a subshell, so changes to variables, the directory and options are undone at the end. Braces only group, in the current shell, so changes stay. Both can be redirected as one unit.
