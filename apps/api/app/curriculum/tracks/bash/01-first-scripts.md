---
title: First scripts
level: basic
---

## Commands, words and your first script
Every day you do small jobs by hand on a computer: rename files, check a server, make a backup. A shell script is a text file with the commands you would type, so that the computer can repeat them exactly. **Bash** is the shell found on nearly every Linux server, and it also runs on macOS and, through WSL, on Windows. It is both the program that reads what you type and a programming language.

### How Bash reads a line

Bash cuts a line into **words** at spaces and tabs. The first word is the command, and the others are its arguments. How many spaces you type does not matter.

```bash
echo one      two
echo "one      two"
```

Output:
```text
one two
one      two
```

In the first line, `echo` gets two arguments and prints them with one space between. In the second, the quotes make a single word with the spaces inside. Keep this picture in mind. Nearly every surprise in Bash is about where one word ends and the next begins.

A command can be one of four things: a function, a command built into Bash such as `cd`, a program file such as `ls`, or an alias. `type name` tells you which. For builtins, `help cd` shows the documentation, and for programs `man ls` does.

### The first script

Create a file named `greet.sh` with this content:

```bash
#!/usr/bin/env bash
# Greets the person whose name is given.

name="${1:-stranger}"
echo "Hello, $name."
echo "This script got $# argument(s)."
```

Output:
```text
Hello, stranger.
This script got 0 argument(s).
```

- The first line is the **shebang**. When you start the file as a program, the kernel reads `#!` and runs the program named behind it. `/usr/bin/env bash` finds `bash` through your `PATH`.
- A `#` starts a **comment**, which runs to the end of the line.
- `$1` is the first argument, `$2` the second, and `$#` is their number. `${1:-stranger}` means: the first argument, or `stranger` if there is none.

### Three ways to run it

```text
$ bash greet.sh Mina
Hello, Mina.
This script got 1 argument(s).
$ chmod +x greet.sh
$ ./greet.sh Mina
$ source greet.sh Mina
```

1. `bash greet.sh` starts a new Bash that reads the file. The shebang is only a comment here.
2. `./greet.sh` runs the file as a program. For this it needs the execute permission, which `chmod +x` gives. The `./` is needed because the shell does not search the current directory for commands.
3. `source greet.sh`, or `. greet.sh`, runs the lines in your **current** shell. Variables and a changed directory stay afterwards, and an `exit` closes your terminal. Use this for settings, not for programs.

Do not start a Bash script with `sh greet.sh`. On Debian and Ubuntu, `sh` is another, smaller shell, and Bash features fail there with strange messages.

### Several commands on one line

`;` separates commands as a new line does. A backslash as the very last character continues the line, so long commands stay readable:

```bash
printf '%s\n' \
  "first" \
  "second"
echo "a"; echo "b"
```

Output:
```text
first
second
a
b
```

If a space follows the backslash, it no longer continues the line. That mistake is hard to see.

### When to use Bash

Bash is good at starting programs, connecting them and working with files. It is weak at calculating, at nested data and at long programs. As a rule of thumb, a script that calls ten commands is ideal for Bash. When you need tables in memory, JSON in depth, or more than a few hundred lines, take Python or another language.

### Exercise

Write a script that prints the name of the current user, the number of files in the current directory whose names do not start with a dot, and the arguments it was given, each on its own line.

### Solution

```bash
#!/usr/bin/env bash
echo "user: $(id -un)"
echo "files: $(find . -maxdepth 1 -type f ! -name '.*' | wc -l)"
printf 'argument: %s\n' "$@"
```

`$(...)` runs a command and puts its output into the line. `printf` repeats its format for each argument. With no arguments at all, it still prints one line, with nothing after the colon.

### Key points

- Bash splits a line into words at spaces, and quotes keep a text together as one word.
- The shebang names the program that runs the file when you start it as `./script`.
- `bash file` starts a new shell, and `source file` runs the lines in the current one.
- `$1`, `$2` are the arguments, and `$#` is their number.

### Questions

Question: What does the line `#!/usr/bin/env bash` do?
Answer: When the file is started as a program, the kernel reads it and runs `env bash` with the file as its argument. `env` finds Bash through PATH, so it works where Bash is not in `/bin`. If you call `bash script.sh` yourself, the line is just a comment.

Question: What is the difference between running `./setup.sh` and `source setup.sh`?
Answer: `./setup.sh` runs in a new process, so changed variables and directories are lost when it ends. `source` runs the lines in the current shell, so they stay, and an `exit` in the file ends the current shell.

Question: A script fails with "Permission denied" when you start it as `./job.sh`, but `bash job.sh` works. Why?
Answer: The file has no execute permission, which the first form needs. With `bash job.sh`, Bash is the program and only has to read the file. `chmod +x job.sh` fixes it. A disk mounted with `noexec` has the same effect.

Question: When would you not write a tool in Bash?
Answer: When it needs structured data, real calculations, careful error handling across many steps, or grows beyond a few hundred lines. Bash is best for starting programs and joining them together.

## Variables and quotes
A variable keeps a value under a name. In Bash this looks simple, and it is still the source of most bugs, because Bash changes the value a second time when you use it without quotes.

### Setting and reading

```bash
city="New York"
count=3
echo "$city has $count stations"
echo "${city}er"
```

Output:
```text
New York has 3 stations
New Yorker
```

No spaces may stand around the `=`. With `city = "x"`, Bash looks for a command named `city`. You read a value with `$city`, or with `${city}` when letters follow directly. Every value is text. `3` is the character 3, until you ask for arithmetic.

By habit, names of your own variables are lower case. Names in capitals, such as `PATH` and `HOME`, belong to the system. If you call your own variable `PATH`, no command is found any more.

### What happens without quotes

When Bash replaces `$name` outside of quotes, it does two more things with the result. It splits it into words at spaces, tabs and line breaks. Then it treats `*`, `?` and `[` as patterns for file names.

```bash
file="my notes.txt"
printf '[%s]\n' $file
printf '[%s]\n' "$file"
```

Output:
```text
[my]
[notes.txt]
[my notes.txt]
```

`printf` prints its format once for each argument, so you see how many words there are. Now imagine `rm $file`: it would try to delete `my` and `notes.txt`. If the value is `*`, it deletes everything. An empty value disappears completely, and the command gets one argument less.

So the rule is: **write variables in double quotes, always**, as in `"$file"`. Leave them out only when you can say why.

### Three kinds of quotes

| Form | What happens inside |
|---|---|
| `"text"` | `$name`, `$(command)` and `\` still work, spaces stay, no patterns |
| `'text'` | nothing is replaced, every character stays as it is |
| `$'text'` | like single quotes, but `\n`, `\t` and `\'` have a meaning |
| `\x` | the one next character loses its special meaning |

```bash
price=5
echo "It costs \$$price"
echo 'It costs $price'
echo $'one\ttwo'
echo 'It'\''s fine'
echo "a"'b'"c"
```

Output:
```text
It costs $5
It costs $price
one	two
It's fine
abc
```

A single quote cannot appear inside single quotes. The fourth line closes the text, adds an escaped quote and opens it again. Parts that touch each other form one word, as the last line shows. Quotes do not mark the type of a value, as in other languages. They only tell Bash what to leave alone.

### Joining and copying

To join texts, write them next to each other: `path="$dir/$name.txt"`. An assignment is one of the few places where Bash does not split, so `copy=$city` is safe. Still, `copy="$city"` is a good habit.

`readonly max=5` makes a constant. `unset name` removes a variable. A variable that was never set reads as empty text, without an error. A typing error such as `$flie` therefore passes silently. `set -u`, which you will meet later, makes it an error.

### Variables for other programs

A variable belongs to the shell only. `export name` puts it into the **environment**, so that programs started from the shell can see it. They get a copy and cannot change yours. `name=value command` sets it for that one command.

```bash
level=low
bash -c 'echo "child sees: [$level]"'
export level
bash -c 'echo "child sees: [$level]"'
level=high bash -c 'echo "child sees: [$level]"'
echo "here: $level"
```

Output:
```text
child sees: []
child sees: [low]
child sees: [high]
here: low
```

The single quotes are important. With double quotes, the outer shell would replace `$level` before the child even starts.

### Exercise

`dir="Annual Reports"` and `cd $dir` prints an error, and `mkdir $dir` creates two directories. Explain both, and write the right commands.

### Solution

Without quotes, the value becomes two words. `cd` gets two arguments and says "too many arguments". `mkdir` accepts any number and makes `Annual` and `Reports`.

```bash
cd "$(mktemp -d)"
dir="Annual Reports"
mkdir -- "$dir"
cd -- "$dir" && basename "$PWD"
```

Output:
```text
Annual Reports
```

The `--` protects against a name that starts with a dash, which would be read as an option.

### Key points

- No spaces around `=` when you assign.
- Without quotes, Bash splits the value into words and expands patterns, so write `"$name"`.
- Double quotes still replace variables and commands, and single quotes replace nothing.
- `export` lets child processes see a variable, and they can never change yours.

### Questions

Question: Why should you nearly always write a variable in double quotes?
Answer: Without them, Bash splits the value at spaces and expands characters such as `*` into file names. A name with a space becomes two arguments, and an empty value disappears. With quotes, the value stays exactly one word.

Question: What is the difference between single and double quotes?
Answer: In double quotes, variables, command substitutions and some backslashes are still replaced. In single quotes, every character stands for itself. So `'$HOME'` prints the five characters and `"$HOME"` prints the path.

Question: What happens with `count = 5`?
Answer: Bash sees three words and tries to run a command named `count` with the arguments `=` and `5`, so it reports "command not found". Assignments have no spaces around the equals sign.

Question: A script sets a variable, but a program it starts does not see it. Why?
Answer: The variable was not exported, so it exists only in the shell. `export name`, or `name=value program` for a single call, puts it into the environment of the program.

## Printing, reading input and here documents
A script talks to two kinds of partners: people, who read messages and type answers, and other programs, which need clean and exact text. This lesson covers both directions.

### echo and printf

`echo` prints its arguments and a line break. It is fine for plain messages. It has two weak points. Some shells handle `\n` in it and others do not, and a text such as `-n` is taken as an option.

`printf` is exact. The first argument is a **format**, and the others fill its places.

```bash
printf '%s has %d points\n' "Mina" 7
printf '%-8s|%5s|\n' "left" "right"
printf '%05.1f\n' 3.14159
printf '%s\n' apple pear plum
printf -v label '%03d' 42
echo "$label"
```

Output:
```text
Mina has 7 points
left    |right|
003.1
apple
pear
plum
042
```

- `%s` is text, `%d` a whole number and `%f` a number with decimals.
- A number sets the width. A minus sign puts the text on the left, and a zero fills with zeros.
- When there are more arguments than places, the format is used again. That is the easiest way to print a list, one item on each line.
- `printf -v name` stores the result in a variable and prints nothing.

Do not put data into the format. `printf "$text"` breaks when the text contains a `%`. Write `printf '%s\n' "$text"`.

### Messages belong on standard error

A program has two outputs: standard output for results and standard error for messages. `>&2` sends a line to standard error.

```bash
find_user() {
  echo "searching for $1" >&2
  echo "$1:1001"
}
result=$(find_user mina 2> /dev/null)
echo "result is $result"
```

Output:
```text
result is mina:1001
```

If the message had gone to standard output, it would now be part of the result. So all progress, warnings and errors of a script go to `>&2`.

### Reading a line

`read` takes one line from standard input and stores it.

```bash
read -r -p "Your name: " name
read -r -s -p "Password: " password
read -r -t 10 -p "Continue? [y/N] " answer
```

- `-r` leaves backslashes alone. Always use it.
- `-p` shows a question, `-s` hides what is typed, and `-t 10` gives up after ten seconds.
- `read` returns a status other than 0 at the end of the input, so it can control a loop.

With several names, `read` splits the line at spaces, and the last name gets the rest. The variable `IFS` says at which characters the line is split:

```bash
read -r first rest <<< "one two three"
echo "$first / $rest"
IFS=: read -r user _ uid _ <<< "mina:x:1001:1001:Mina:/home/mina"
echo "$user has number $uid"
```

Output:
```text
one / two three
mina has number 1001
```

Written before the command, `IFS=:` holds only for this one `read`. `_` is a name for parts that you do not need. `<<< "text"` is a **here string**: it gives the text to the command as its input.

### Here documents

A **here document** gives several lines to a command, without a separate file. It starts with `<<` and a word of your choice, and it ends at a line that holds only this word.

```bash
name="shop"
cat << END
service: $name
date format: \$(date)
END

cat << 'END'
nothing is replaced here: $name
END
```

Output:
```text
service: shop
date format: $(date)
nothing is replaced here: $name
```

Without quotes around the word, variables and commands are replaced. With quotes, everything stays literally. Use the quoted form for scripts, patterns and code of other languages. The closing word must stand at the start of the line, with no space before or after it. With `<<-END`, leading **tabs** are removed from all lines, but spaces are not.

Here documents are useful for help texts, for settings files and for giving SQL to a database program.

### Asking for a yes

A question that leads to deletion should treat everything except a clear yes as no:

```bash
confirm() {
  local answer
  read -r -p "$1 [y/N] " answer
  [[ $answer == [yY] ]]
}

if confirm "Delete the old files?" <<< "n"; then
  echo "deleting"
else
  echo "nothing was changed"
fi
```

Output:
```text
nothing was changed
```

The question itself does not appear here, because `read` shows it only when a person sits at a terminal. Scripts that run at night have no one to answer. Offer an option such as `--yes` for them.

### Exercise

The variable `line` holds `2026-01-12;shop;149.90`. Print `shop sold for 149.90 on 2026-01-12`, using `read` and `printf`.

### Solution

```bash
line="2026-01-12;shop;149.90"
IFS=';' read -r day place amount <<< "$line"
printf '%s sold for %s on %s\n' "$place" "$amount" "$day"
```

Output:
```text
shop sold for 149.90 on 2026-01-12
```

The semicolon must be in quotes, because otherwise it would end the command.

### Key points

- `printf '%s\n' "$x"` prints any text safely, and data never belongs in the format.
- Results go to standard output, and messages go to standard error with `>&2`.
- `read -r` reads one line, and `IFS` before it chooses where to split.
- A here document with a quoted word replaces nothing inside.

### Questions

Question: Why is printf often preferred to echo in scripts?
Answer: echo behaves differently between shells with backslashes and treats some texts, such as `-n`, as options. printf has a fixed format, handles any data as an argument and controls width and decimals.

Question: Why should a script write its messages to standard error?
Answer: Standard output may be stored in a file or read by another program, and messages would mix with the data. On standard error, a person still sees them, and both streams can be redirected separately.

Question: What is the difference between `<<EOF` and `<<'EOF'`?
Answer: With the plain word, variables, command substitutions and backslashes in the text are processed. With the quoted word, the text is passed on exactly as written, which is what you want for code or templates that contain dollar signs.

## Exit status, tests and if
A script must notice when something went wrong. In Bash, each command reports this itself, with a number. All decisions in Bash are built on that number.

### The exit status

Every command ends with an **exit status** from 0 to 255. **0 means success**, and everything else means some kind of failure. The variable `$?` holds the status of the last command.

```bash
true
echo "true gives $?"
false
echo "false gives $?"
ls /no/such/file 2> /dev/null
echo "ls gives $?"
```

Output:
```text
true gives 0
false gives 1
ls gives 2
```

There are many ways to fail and only one way to succeed, so zero is the good one. Read `$?` at once, because the next command, also an `echo`, replaces it.

| Status | Usual meaning |
|---|---|
| 0 | success |
| 1 | general failure, or "no" as an answer |
| 2 | wrong use of the command |
| 126 | found, but cannot be executed |
| 127 | command not found |
| 128 + n | ended by signal n, for example 130 after Ctrl+C |

`exit 3` ends a script with a status of your choice. Without a number, it uses that of the last command.

### if runs a command

`if` does not need a comparison. It runs a command and looks at its status.

```bash
if printf 'red\ngreen\n' | grep -q green; then
  echo "green is there"
elif false; then
  echo "never"
else
  echo "not found"
fi
```

Output:
```text
green is there
```

`grep -q` prints nothing and only answers with its status. `!` in front turns the result around: `if ! mkdir backup; then`.

Two short forms are common. `a && b` runs `b` only when `a` succeeded. `a || b` runs `b` only when `a` failed.

```bash
cd "$(mktemp -d)" || exit 1
mkdir data && echo "created"
mkdir data 2> /dev/null || echo "exists already"
```

Output:
```text
created
exists already
```

Do not write `a && b || c` as a replacement for `if`. When `a` succeeds and `b` fails, `c` runs too.

### Comparing with [[ ]]

`[[ ... ]]` is a command for tests. It returns 0 for true and 1 for false. The spaces inside the brackets are required.

| Test | True when |
|---|---|
| `[[ $a == "$b" ]]` | the texts are equal |
| `[[ $a != "$b" ]]` | the texts differ |
| `[[ -z $a ]]`, `[[ -n $a ]]` | the text is empty, is not empty |
| `[[ $a == *.txt ]]` | the text fits the pattern |
| `[[ $a =~ ^[0-9]+$ ]]` | the text fits the regular expression |
| `[[ $n -eq 5 ]]` | the numbers are equal, also `-ne -lt -le -gt -ge` |
| `[[ -e $f ]]` | the path exists |
| `[[ -f $f ]]`, `[[ -d $f ]]` | it is a file, a directory |
| `[[ -s $f ]]` | the file exists and is not empty |
| `[[ -r $f ]]`, `[[ -w $f ]]`, `[[ -x $f ]]` | you may read, write, execute it |
| `[[ $f -nt $g ]]` | file `f` is newer than `g` |

`&&`, `||`, `!` and parentheses combine tests inside the brackets. For numbers, `(( n > 5 ))` is easier to read.

```bash
size=10
if [[ $size > 9 ]]; then echo "text says larger"; else echo "text says smaller"; fi
(( size > 9 )) && echo "number says larger"
name="report.txt"
if [[ -n $name && $name == *.txt ]]; then
  echo "a text file"
fi
```

Output:
```text
text says smaller
number says larger
a text file
```

`<` and `>` in `[[ ]]` compare text, letter by letter, and `1` comes before `9`. That is a classic trap.

> The right side of `==` is a pattern. Write `[[ $a == "$b" ]]` with quotes when you want an exact comparison, because a `*` in `$b` would otherwise match anything.

### [ ] and test

The older form `[ ... ]` is a normal command, also called `test`. So Bash splits and expands variables in it as anywhere else. `[ $name == x ]` fails with an error when `name` is empty or has a space. In Bash scripts, use `[[ ]]`. You need `[ ]` only for scripts that must run in other shells, with quotes around every variable and `=` instead of `==`.

### Exercise

Write a script that expects one argument, the path of a readable file. Without an argument it ends with status 2, with an unreadable path it ends with status 1, both with a message. Otherwise it prints the number of lines.

### Solution

```bash
count_lines() (
  if [[ $# -ne 1 ]]; then
    echo "usage: count_lines FILE" >&2
    exit 2
  fi
  if [[ ! -r $1 || -d $1 ]]; then
    echo "cannot read: $1" >&2
    exit 1
  fi
  wc -l < "$1"
)

cd "$(mktemp -d)"
printf 'a\nb\n' > two.txt
count_lines two.txt
count_lines 2> /dev/null || echo "status $?"
count_lines missing 2> /dev/null || echo "status $?"
```

Output:
```text
2
status 2
status 1
```

The commands stand in a function with round brackets, which runs in its own subshell, so that you can try all cases in one file. In a real script, the lines between the brackets are the whole script. Status 2 for wrong use follows a common habit.

### Key points

- Status 0 is success, and everything else is failure.
- `if` runs a command and checks its status, and `[[ ]]` is just one such command.
- Use `-eq`, `-lt` or `(( ))` for numbers, because `<` in `[[ ]]` compares text.
- `a && b || c` is not the same as if and else.

### Questions

Question: How does `if` in Bash decide which branch to take?
Answer: It runs the command after `if` and looks at its exit status. Zero leads to the `then` branch and anything else to `else`. `[[ ... ]]` and `(( ... ))` are commands that return such a status.

Question: What is the difference between `[ ]` and `[[ ]]`?
Answer: `[` is an ordinary command, so unquoted variables are split and expanded, and it exists in all shells. `[[` is part of Bash's syntax: no splitting, patterns and regular expressions, and `&&` inside. In Bash scripts, `[[` is safer.

Question: Why does `[[ 10 > 9 ]]` give false?
Answer: Inside `[[ ]]`, `>` compares text by character order, and the character 1 comes before 9. For numbers, use `-gt` or `(( 10 > 9 ))`.

Question: What is the problem with `test_something && deploy || rollback`?
Answer: If the test succeeds but `deploy` fails, `rollback` runs as well, because `||` looks at the last status. It is a chain and not an if with else. An explicit `if` says exactly what is meant.
