---
title: Loops and choices
level: basic
---

## Looping over files, words and numbers
Doing something once for each file is the most common job of a script. A `for` loop takes a list of words and runs its body once for each of them. The art is in building the list so that no name gets broken.

### The basic form

```bash
for color in red green "dark blue"; do
  echo "color: $color"
done
```

Output:
```text
color: red
color: green
color: dark blue
```

`in` is followed by the list. `do` and `done` enclose the body. The list is built with the same rules as the arguments of a command, so the quotes keep `dark blue` together.

### Files

For files, let Bash build the list with a pattern:

```bash
cd "$(mktemp -d)" || exit 1
touch "a one.txt" "b.txt" "notes.md"
for file in *.txt; do
  echo "found: $file"
done
```

Output:
```text
found: a one.txt
found: b.txt
```

The names with spaces stay whole, because the result of a pattern is not split again.

Never loop over the output of `ls`. `for file in $(ls)` turns names into plain text, and Bash splits it at every space. `a one.txt` becomes `a` and `one.txt`. This is one of the most frequent mistakes, and interviewers ask for it.

If no file fits, Bash leaves the pattern as it is, and the loop runs once with the text `*.txt`. Two cures exist:

```bash
cd "$(mktemp -d)" || exit 1
for file in *.csv; do
  [[ -e $file ]] || continue
  echo "never printed"
done

shopt -s nullglob
files=(*.csv)
echo "number of files: ${#files[@]}"
```

Output:
```text
number of files: 0
```

`continue` goes to the next round. With the option `nullglob`, a pattern without a match becomes nothing at all. Turn it on for loops, but know that it is dangerous with commands such as `ls *.csv`: with an empty list, `ls` shows the whole directory.

For files in subdirectories, `shopt -s globstar` lets `**/*.txt` search all levels. For large trees or more conditions, use `find`, as a later lesson shows.

### Arguments

`"$@"` stands for all arguments of a script or function, each as its own word. Without a list, `for` uses exactly this.

```bash
show_all() {
  local number=0 item
  for item in "$@"; do
    number=$((number + 1))
    echo "$number: $item"
  done
}
show_all "first file.txt" second.txt
```

Output:
```text
1: first file.txt
2: second.txt
```

The quotes around `$@` are needed. `$@` without quotes is split again. `"$*"` is something else: it joins all arguments into one word.

### Numbers

```bash
for n in {1..3}; do printf '%s ' "$n"; done
echo
for n in {0..10..5}; do printf '%s ' "$n"; done
echo
last=3
for ((n = last; n > 0; n--)); do printf '%s ' "$n"; done
echo
```

Output:
```text
1 2 3 
0 5 10 
3 2 1 
```

`{1..3}` is written out before variables are replaced, so `{1..$last}` does not work. When the limit is in a variable, use the form with double parentheses, which looks like the loop in C. `seq 1 "$last"` is a third way.

### break and continue

`break` leaves the loop, and `continue` skips to the next round. With a number, as in `break 2`, they act on an outer loop.

```bash
for port in 80 443 8080 9090; do
  [[ $port -eq 443 ]] && continue
  [[ $port -gt 8080 ]] && break
  echo "checking $port"
done
```

Output:
```text
checking 80
checking 8080
```

### Renaming many files

A typical real loop changes the ending of files. `${file%.jpeg}` is the name without `.jpeg` at the end:

```bash
cd "$(mktemp -d)" || exit 1
touch "sea view.jpeg" hill.jpeg
for file in *.jpeg; do
  mv -- "$file" "${file%.jpeg}.jpg"
done
printf '%s\n' *
```

Output:
```text
hill.jpg
sea view.jpg
```

Before you run such a loop on real files, put `echo` in front of `mv` and read the output. `mv -n` never overwrites an existing file.

### Exercise

Write a loop that creates a compressed copy of each `.log` file in the current directory, skips empty files, and prints how many it handled.

### Solution

```bash
cd "$(mktemp -d)" || exit 1
echo "text" > app.log
echo "text" > "web 1.log"
: > empty.log

count=0
for file in *.log; do
  [[ -s $file ]] || continue
  gzip -c -- "$file" > "$file.gz"
  count=$((count + 1))
done
echo "compressed $count files"
```

Output:
```text
compressed 2 files
```

`-s` is true for a file with content, and it is also false for a pattern that matched nothing. `gzip -c` writes to standard output and keeps the original.

### Key points

- Loop over a pattern such as `*.txt`, never over the output of `ls`.
- A pattern without a match stays as text, so test with `-e` or turn on `nullglob`.
- `"$@"` gives each argument as its own word.
- `{1..5}` cannot hold variables, so use `((i = 1; i <= n; i++))` for a limit in a variable.

### Questions

Question: Why is `for f in $(ls *.txt)` wrong?
Answer: The output of ls is text that Bash splits at spaces, tabs and line breaks and then expands as patterns. File names with spaces fall apart. `for f in *.txt` gives the real names without any splitting, and it is shorter.

Question: What happens when no file matches the pattern in a for loop?
Answer: By default, the loop runs once with the pattern itself as text. I guard with `[[ -e $f ]] || continue`, or I set `nullglob`, which makes the list empty.

Question: Why does `for i in {1..$n}` not count to n?
Answer: Brace expansion happens before variables are replaced, so at that moment Bash sees no number and leaves the text as it is. An arithmetic for loop or `seq` works with variables.

Question: What is the difference between `"$@"` and `"$*"`?
Answer: `"$@"` becomes one word for each argument, exactly as they were passed. `"$*"` becomes one single word with all arguments joined by the first character of IFS. For passing arguments on, `"$@"` is right.

## while loops and reading lines
A `for` loop needs its list at the beginning. When you do not know how often something repeats, or when data comes line by line, use `while`.

### while and until

`while` runs a command and repeats the body as long as it succeeds. `until` repeats as long as it fails.

```bash
n=1
while (( n < 20 )); do
  printf '%s ' "$n"
  n=$((n * 2))
done
echo

tries=0
until (( tries == 3 )); do
  tries=$((tries + 1))
done
echo "tries: $tries"
```

Output:
```text
1 2 4 8 16 
tries: 3
```

A common use is waiting for a service. Always set a limit, or the script waits forever:

```bash
wait_for_port() {
  local host=$1 port=$2 left=30
  until nc -z "$host" "$port" 2> /dev/null; do
    left=$((left - 1))
    (( left > 0 )) || return 1
    sleep 1
  done
}
wait_for_port db1.example.com 5432 || echo "the database did not answer" >&2
```

### Reading a file line by line

This form is worth learning by heart:

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' "red apple" "  two spaces" 'back\slash' > list.txt

while IFS= read -r line; do
  printf '[%s]\n' "$line"
done < list.txt
```

Output:
```text
[red apple]
[  two spaces]
[back\slash]
```

- `read` takes one line and fails at the end of the file, which ends the loop.
- `IFS=` keeps spaces at the start and end of the line.
- `-r` keeps backslashes.
- `< list.txt` after `done` gives the file to the whole loop.

If the last line of a file has no line break, `read` stores it but reports a failure, and the loop would skip it. `while IFS= read -r line || [[ -n $line ]]; do` covers that case.

Do not write `for line in $(cat file)`. That loops over words and not over lines.

### Splitting each line into fields

With several names and a value for `IFS`, `read` splits the line for you:

```bash
while IFS=, read -r name amount; do
  [[ $name == "name" ]] && continue
  echo "$name paid $amount"
done << 'END'
name,amount
Mina,40
Omar,25
END
```

Output:
```text
Mina paid 40
Omar paid 25
```

The first line of the data is a heading and is skipped. This works for simple files. Real CSV can have commas inside quotes, and then you need a language with a CSV library.

### The lost variable

A pipe runs each of its parts in its own process, a **subshell**. Changes to variables there are lost.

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

`< <(command)` is a **process substitution**: Bash runs the command and gives the loop something that it can read like a file. The loop itself stays in the current shell. Note the space between the two `<`. This question comes up in nearly every Bash interview.

### Commands that steal the input

Inside the loop, every command shares the same standard input. If one of them reads, it takes the lines that were meant for `read`. `ssh` is the best-known thief: the loop ends after the first server.

```bash
while IFS= read -r server; do
  ssh -n "$server" uptime
done < servers.txt
```

`ssh -n` reads nothing. For other commands, add `< /dev/null`. Or let the loop use another channel: `while read -r line <&3; do ... done 3< file`.

### Speed

A loop in Bash that starts a program for each line is slow. For 100,000 lines, it starts 100,000 processes. One `awk` does the same in a fraction of a second. So use loops to **act** on lines, for example to call a command for each server, and use `awk`, `sed` or `grep` to **process** text.

### Exercise

The file `disks.txt` has lines such as `/data 91`. Print a warning for each file system above 80 percent, and print at the end how many there were.

### Solution

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' "/ 40" "/data 91" "/var 85" > disks.txt

high=0
while read -r mount used; do
  if (( used > 80 )); then
    echo "warning: $mount is at $used percent"
    high=$((high + 1))
  fi
done < disks.txt
echo "$high file systems are nearly full"
```

Output:
```text
warning: /data is at 91 percent
warning: /var is at 85 percent
2 file systems are nearly full
```

The loop reads from a redirect and not from a pipe, so `high` keeps its value.

### Key points

- `while IFS= read -r line; do ... done < file` reads lines without changing them.
- A loop at the end of a pipe runs in a subshell, and its variables are lost.
- `done < <(command)` keeps the loop in the current shell.
- Give loops that wait a limit, and give `ssh` inside a loop the option `-n`.

### Questions

Question: How do you read a file line by line in Bash?
Answer: `while IFS= read -r line; do ...; done < file`. The empty IFS keeps spaces at the edges, `-r` keeps backslashes, and the redirect keeps the loop in the current shell.

Question: A counter raised in `cat file | while read ...` is zero after the loop. Why?
Answer: The parts of a pipeline run in subshells, so the loop changed only its own copy. Redirect the file into the loop, use process substitution, or set `shopt -s lastpipe` in a script.

Question: A loop over a list of servers runs ssh only for the first one. What is wrong?
Answer: ssh reads standard input, which is the rest of the list, so nothing is left for the next read. `ssh -n` or `< /dev/null` solves it.

Question: When would you not use a while read loop?
Answer: For processing large amounts of text. Bash is slow per line, and it is much slower when each round starts a program. A single awk or sed handles the whole file in one process.

## case, menus and choosing by pattern
When one value decides between many possibilities, a long chain of `elif` is hard to read. `case` compares a value with patterns, one after another, and runs the first that fits.

### The form of case

```bash
describe() {
  case $1 in
    start | restart)
      echo "will start the service"
      ;;
    stop)
      echo "will stop the service"
      ;;
    *.log | *.txt)
      echo "a text file"
      ;;
    [0-9]*)
      echo "begins with a digit"
      ;;
    "")
      echo "nothing given"
      ;;
    *)
      echo "unknown: $1"
      ;;
  esac
}

for value in restart app.log 42x "" hello; do
  describe "$value"
done
```

Output:
```text
will start the service
a text file
begins with a digit
nothing given
unknown: hello
```

- Each branch starts with a pattern and a closing bracket, and ends with `;;`.
- `|` separates several patterns of one branch.
- The patterns are the same as for file names: `*`, `?` and `[...]`. They must fit the **whole** text.
- `*)` at the end catches everything else. Leave it out only on purpose, because then unknown values pass silently.
- `esac` is `case` backwards and closes the block.

The order matters. If `*)` stood first, no other branch would ever run. The word after `case` is not split, so it needs no quotes, though they do no harm.

Instead of `;;`, a branch can end with `;&`, which continues into the next branch without a test, or `;;&`, which goes on testing the following patterns. Both are rare.

### Where case shines

**Finding out the system:**

```bash
detect() {
  case $1 in
    Linux) echo "use apt or dnf" ;;
    Darwin) echo "use brew" ;;
    MINGW* | MSYS*) echo "Windows with Git Bash" ;;
    *) echo "not supported: $1"; return 1 ;;
  esac
}
detect Linux
detect MINGW64_NT-10.0
```

Output:
```text
use apt or dnf
Windows with Git Bash
```

In a real script you would call `detect "$(uname -s)"`. Short branches may stand on one line.

**Checking input:** `case` is a quick test for the shape of a value, and it works in every shell.

```bash
is_number() {
  case $1 in
    "" | *[!0-9]*) return 1 ;;
    *) return 0 ;;
  esac
}
for value in 120 12a ""; do
  if is_number "$value"; then echo "[$value] yes"; else echo "[$value] no"; fi
done
```

Output:
```text
[120] yes
[12a] no
[] no
```

`*[!0-9]*` means: somewhere there is a character that is not a digit.

**Reading options:** a script's options are usually read with `while` and `case` together. The lesson about arguments builds a complete one.

### More powerful patterns

`shopt -s extglob` turns on **extended patterns**. They work in `case`, in `[[ ]]` and for file names.

| Pattern | Matches |
|---|---|
| `?(a\|b)` | nothing or one of them |
| `*(a\|b)` | any number of them |
| `+(a\|b)` | one or more |
| `@(a\|b)` | exactly one |
| `!(a\|b)` | everything but these |

```bash
shopt -s extglob
for name in v1.2.3 v10.0 latest; do
  case $name in
    v+([0-9]).+([0-9]).+([0-9])) echo "$name: full version" ;;
    v+([0-9]).+([0-9])) echo "$name: short version" ;;
    *) echo "$name: a name" ;;
  esac
done
```

Output:
```text
v1.2.3: full version
v10.0: short version
latest: a name
```

Inside `[[ ]]`, extended patterns are always active. Elsewhere, `shopt` must stand on an earlier line, because Bash reads the whole block before it runs it.

### Menus with select

`select` prints a numbered list, asks for a number and repeats until you `break`. It writes the menu to standard error.

```bash
PS3="Which environment? "
select target in staging production quit; do
  case $target in
    staging | production) echo "deploying to $target"; break ;;
    quit) break ;;
    *) echo "please type a number from the list" ;;
  esac
done
```

`PS3` holds the question. With a wrong number, `target` is empty, and `$REPLY` has what was typed. Such menus are fine for people. For automatic use, a script should also take the choice as an argument.

### Exercise

Write a function `unpack` that chooses the right command from the ending of a file: `.tar.gz` and `.tgz`, `.tar.xz`, `.zip`, `.gz`. It should only print the command. An unknown ending gives an error and status 1.

### Solution

```bash
unpack() {
  case $1 in
    *.tar.gz | *.tgz) echo "tar -xzf $1" ;;
    *.tar.xz) echo "tar -xJf $1" ;;
    *.zip) echo "unzip $1" ;;
    *.gz) echo "gunzip $1" ;;
    *)
      echo "do not know how to unpack: $1" >&2
      return 1
      ;;
  esac
}
unpack site.tar.gz
unpack notes.gz
unpack photo.png 2> /dev/null || echo "status $?"
```

Output:
```text
tar -xzf site.tar.gz
gunzip notes.gz
status 1
```

The order is important: `*.gz` also fits `site.tar.gz`, so the longer endings must come first.

### Key points

- `case` runs the first branch whose pattern fits the whole text.
- Put special patterns before general ones, and finish with `*)` for the unexpected.
- `*[!0-9]*` detects anything that is not a plain number.
- `extglob` adds patterns such as `+(...)` and `!(...)`.

### Questions

Question: When do you use case instead of if?
Answer: When one value is compared with several fixed words or patterns, for example options, file endings or the system name. It reads like a table. For numeric ranges or conditions on several variables, if is the better tool.

Question: Are the patterns in case regular expressions?
Answer: No, they are the same patterns as for file names: star, question mark and character sets, and they must match the whole text. For a regular expression, use `[[ $x =~ pattern ]]`.

Question: What happens in a case statement when no pattern matches?
Answer: Nothing runs, and the status is 0, so the script goes on as if all was well. That is why a final `*)` branch with an error message is good practice.
