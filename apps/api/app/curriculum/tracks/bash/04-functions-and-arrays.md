---
title: Functions and arrays
level: intermediate
---

## Functions, scope and results
When a script grows, the same lines appear again and again, and nobody sees the plan any more. A function gives a group of commands a name. In Bash, a function behaves like a small command of its own: it has arguments, input, output and a status.

### Defining and calling

```bash
log() {
  printf '%s: %s\n' "$1" "$2" >&2
}

area() {
  local width=$1
  local height=$2
  echo $(( width * height ))
}

size=$(area 6 7)
echo "the area is $size"
log info "finished" 2>&1
```

Output:
```text
the area is 42
info: finished
```

You call a function like any command, without parentheses and commas: `area 6 7`. Inside, `$1`, `$2`, `$#` and `"$@"` are the arguments **of the function**. `$0` is still the name of the script. A function must be defined before the line that calls it runs.

### Local variables

Without `local`, every variable in a function is global. A function can then change a variable of its caller by accident:

```bash
total=10
careless() { total=99; }
careful() { local total=5; echo "inside: $total"; }
careful
echo "after careful: $total"
careless
echo "after careless: $total"
```

Output:
```text
inside: 5
after careful: 10
after careless: 99
```

So declare every variable of a function with `local`, also the one in a `for` loop. One detail: a local variable is visible in functions that are called **from there**. This is called dynamic scope, and it differs from most languages.

### Returning a result

`return` sets only a status from 0 to 255. It cannot hand back text or large numbers. There are three ways to give a result:

1. **Print it**, and let the caller capture it with `$(...)`. This is the normal way. All other messages must go to standard error, or they become part of the result.
2. **The status**, for questions with yes or no.
3. **A variable whose name the caller gives**, when several values come back or a capture would be too slow. `local -n` makes a name that stands for another variable.

```bash
is_even() { (( $1 % 2 == 0 )); }

split_time() {
  local -n hour_ref=$2 minute_ref=$3
  hour_ref=${1%%:*}
  minute_ref=${1##*:}
}

if is_even 10; then echo "10 is even"; fi
split_time "09:45" hour minute
echo "$hour hours, $minute minutes"
```

Output:
```text
10 is even
09 hours, 45 minutes
```

The status of a function is that of its last command, so `is_even` needs no `return`. With `local -n`, choose inner names that the caller will not use. If both sides use the same name, Bash reports a circular reference.

### A status that gets lost

`local` is a command with a status of its own. In `local text=$(command)`, a failure of the command is hidden, because the status that counts is that of `local`, which is 0. Declare first, then assign:

```bash
bad() { local out=$(false); echo "status $?"; }
good() { local out; out=$(false); echo "status $?"; }
bad
good
```

Output:
```text
status 0
status 1
```

### return and exit

`return` leaves the function, and `exit` ends the whole script. In a library function, use `return`, so that the caller can decide. One exception surprises people: inside `$(...)`, `exit` ends only the subshell, so `value=$(get_or_die)` goes on after a failure unless you check it: `value=$(get_or_die) || exit 1`.

### Files with functions

Put functions that several scripts need into one file and load it with `source`. A relative path would depend on where the user stands, so build it from the place of the script:

```bash
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source "$here/lib/log.sh"
```

`BASH_SOURCE[0]` is the file that is being read. A library should only define functions and do nothing else when it is loaded.

A common shape for longer scripts is a function `main` at the top and the call at the very end:

```bash
main() {
  parse_options "$@"
  check_tools
  run_backup
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  main "$@"
fi
```

The condition is true only when the file is started directly. When a test loads it with `source`, nothing runs, and the test can call single functions.

### Exercise

Write `max`, which prints the largest of its whole-number arguments and returns status 1 without arguments.

### Solution

```bash
max() {
  (( $# > 0 )) || return 1
  local largest=$1 value
  shift
  for value in "$@"; do
    if (( value > largest )); then largest=$value; fi
  done
  echo "$largest"
}

max 4 19 7
max || echo "no arguments"
```

Output:
```text
19
no arguments
```

`shift` removes the first argument, so that the loop goes through the rest.

### Key points

- A function has its own `$1` and `$@`, and is called like a command.
- Variables are global unless you declare them with `local`.
- Print results and capture them with `$(...)`, and use `return` only for a status.
- Write `local x` and `x=$(command)` on separate lines, or a failure is hidden.

### Questions

Question: How does a Bash function return a string?
Answer: It prints it to standard output, and the caller captures it with `$(function)`. `return` can only set a status from 0 to 255. Messages must go to standard error, or they become part of the result. Another way is a name reference with `local -n`.

Question: What happens if you forget `local`?
Answer: The variable is global, so the function may overwrite a variable of the caller with the same name. Such bugs are hard to find, for example when an outer and an inner loop both use `i`.

Question: Why does `local data=$(curl -f "$url")` not stop a script with set -e when curl fails?
Answer: The status of the line is that of the `local` command, which succeeds. Declaring the variable first and assigning it on the next line keeps the status of curl.

Question: Why do scripts test `[[ ${BASH_SOURCE[0]} == "$0" ]]` before calling main?
Answer: It is true only when the file is executed and false when it is loaded with source. So a test or another script can load the functions without starting the program.

## Arrays keep a list of words whole
A list in one text variable breaks as soon as a value contains a space. An **array** stores each item separately. It is the right tool for lists of files and for commands with changing options.

### Creating and reading

```bash
fruits=(apple "dark cherry" plum)
fruits+=(pear)
echo "first: ${fruits[0]}"
echo "last: ${fruits[-1]}"
echo "how many: ${#fruits[@]}"
echo "from 1, two items: ${fruits[@]:1:2}"
for fruit in "${fruits[@]}"; do
  echo "- $fruit"
done
```

Output:
```text
first: apple
last: pear
how many: 4
from 1, two items: dark cherry plum
- apple
- dark cherry
- plum
- pear
```

Positions start at 0. `$fruits` without brackets gives only the first item, a common mistake. The braces are always needed.

`"${fruits[@]}"` with quotes gives each item as its own word. `"${fruits[*]}"` joins all items into one word, with the first character of `IFS` between them. Without quotes, both are split again, so the array was for nothing.

### Commands with options

This is the most important use. You collect the options in an array and pass it on:

```bash
show() { printf '<%s>' "$@"; echo; }

title="My Report"
draft=yes
options=(--format pdf --title "$title")
if [[ $draft == yes ]]; then
  options+=(--draft)
fi
show build "${options[@]}" input.md
```

Output:
```text
<build><--format><pdf><--title><My Report><--draft><input.md>
```

The title stays one argument. An empty array adds nothing at all, not even an empty word. In Bash before 4.4, an empty array together with `set -u` causes an error. There, `"${options[@]+"${options[@]}"}"` helps.

### Filling an array from a command

`mapfile` reads lines into an array, one item for each line. `-t` removes the line breaks.

```bash
mapfile -t lines < <(printf '%s\n' "one line" "two" "three")
echo "${#lines[@]} lines, first: ${lines[0]}"

cd "$(mktemp -d)" || exit 1
touch "a b.txt" c.txt
mapfile -d '' -t files < <(find . -type f -print0 | sort -z)
printf '%s\n' "${files[@]}"
```

Output:
```text
3 lines, first: one line
./a b.txt
./c.txt
```

`-d ''` splits at zero bytes, which fits `find -print0` and is safe for every possible name. Do not write `files=($(ls))`, because it splits at spaces and expands patterns. `IFS=, read -r -a parts <<< "a,b,c"` splits one line into an array.

### Changing and removing

| Form | Effect |
|---|---|
| `a[2]=x` | set one item |
| `a+=(x y)` | add items to the end |
| `unset 'a[1]'` | remove one item, the positions of the others stay |
| `a=("${a[@]}")` | close the gaps |
| `"${!a[@]}"` | the positions that exist |
| `"${a[@]/%.txt/.md}"` | replace in every item |
| `a=()` | empty the array |

```bash
queue=(a b c d)
unset 'queue[1]'
echo "positions: ${!queue[*]}"
queue=("${queue[@]}")
echo "positions: ${!queue[*]}"
names=(x.txt y.txt)
echo "${names[@]/%.txt/.md}"
```

Output:
```text
positions: 0 2 3
positions: 0 1 2
x.md y.md
```

Because gaps are possible, loop over the items or over `"${!a[@]}"`, and do not count up to the length.

### Joining and searching

Bash has no function for joining, so write one:

```bash
join_by() {
  local IFS=$1
  shift
  echo "$*"
}
contains() {
  local wanted=$1 item
  shift
  for item in "$@"; do
    [[ $item == "$wanted" ]] && return 0
  done
  return 1
}
parts=(red green blue)
join_by , "${parts[@]}"
contains green "${parts[@]}" && echo "green is in the list"
```

Output:
```text
red,green,blue
green is in the list
```

`"$*"` joins with the first character of `IFS`, which is changed only inside the function. An array is passed by writing out its items. Inside the function they are normal arguments.

### Limits

Arrays hold only text, and they cannot be nested. An array cannot be exported to a child process. When you need a list of records, use a file with one record on each line and `awk`, or another language.

### Exercise

Write a script part that collects all `.log` files of a directory that contain the word ERROR in an array and prints their number and their names.

### Solution

```bash
cd "$(mktemp -d)" || exit 1
echo "ERROR disk" > "web 1.log"
echo "all fine" > web2.log
echo "ERROR net" > db.log

bad=()
for file in *.log; do
  if grep -q ERROR -- "$file"; then
    bad+=("$file")
  fi
done
echo "${#bad[@]} files with errors"
printf '%s\n' "${bad[@]}"
```

Output:
```text
2 files with errors
db.log
web 1.log
```

Do not forget the parentheses in `bad+=("$file")`. `bad+="$file"` would append the text to the first item.

### Key points

- `"${a[@]}"` with quotes gives each item as its own word, and `"${a[*]}"` joins them.
- Collect the options of a command in an array, never in a text variable.
- `mapfile -t` reads lines into an array, and `-d ''` reads names separated by zero bytes.
- `${#a[@]}` is the number of items, and `$a` is only the first one.

### Questions

Question: What is the difference between `"${a[@]}"` and `"${a[*]}"`?
Answer: The first expands to one word for each item and keeps spaces inside items. The second gives a single word with all items joined by the first character of IFS. For passing arguments, use the first.

Question: Why should you store command options in an array and not in a string?
Answer: A string is split at every space when it is used without quotes, and quotes inside the string do not help. An array keeps each option and value as a separate item, so a value with spaces stays one argument.

Question: How do you read the output of a command into an array safely?
Answer: `mapfile -t lines < <(command)` takes one item for each line. For file names I use `find -print0` with `mapfile -d ''`, because a name may contain a line break. `array=($(command))` splits at spaces and expands patterns.

Question: What does `echo $list` print if list is an array?
Answer: Only the first item, because a name without an index means index 0. All items need `"${list[@]}"`.

## Associative arrays: looking up by name
Sometimes you need a table: a port for each service, a number of errors for each user. An **associative array** stores values under names of your choice, called **keys**. It needs Bash 4 or newer, so it does not exist in the old Bash of macOS.

### The basics

You must declare it with `declare -A`. Without that, Bash makes a normal array and treats every key as the number 0.

```bash
declare -A port=([web]=80 [db]=5432)
port[cache]=6379
echo "db uses ${port[db]}"
echo "entries: ${#port[@]}"
for name in "${!port[@]}"; do
  echo "$name ${port[$name]}"
done | sort
```

Output:
```text
db uses 5432
entries: 3
cache 6379
db 5432
web 80
```

`"${!port[@]}"` gives the keys. Their order is not defined, so sort the output when order matters.

In a function, `declare -A` makes a local variable, as `local -A` does. For a global one, write `declare -gA`.

### Does a key exist?

A missing key gives empty text, the same as a key with an empty value. `-v` distinguishes them:

```bash
declare -A stock=([tea]=0 [milk]=)
for item in tea milk rice; do
  if [[ -v stock[$item] ]]; then
    echo "$item: known, value [${stock[$item]}]"
  else
    echo "$item: unknown"
  fi
done
unset 'stock[tea]'
echo "${#stock[@]} left"
```

Output:
```text
tea: known, value [0]
milk: known, value []
rice: unknown
1 left
```

The quotes in `unset 'stock[tea]'` keep Bash from reading the brackets as a file name pattern.

### Counting

The most common use is to count things while you read lines:

```bash
declare -A errors
while read -r _ level user; do
  [[ $level == ERROR ]] || continue
  errors[$user]=$(( ${errors[$user]:-0} + 1 ))
done << 'END'
10:01 ERROR ben
10:02 INFO ana
10:03 ERROR ana
10:04 ERROR ben
END

for user in "${!errors[@]}"; do
  printf '%d %s\n' "${errors[$user]}" "$user"
done | sort -rn
```

Output:
```text
2 ben
1 ana
```

`${errors[$user]:-0}` gives 0 for the first time. For a large file, `awk` does the same much faster. A Bash table is useful when you need the result later in the script, for example to decide what to do for each user.

### A set: seen before or not

When only the keys matter, you have a set. This removes duplicates and keeps the order, which `sort -u` does not:

```bash
unique() {
  local -A seen
  local item
  for item in "$@"; do
    [[ -n ${seen[$item]:-} ]] && continue
    seen[$item]=1
    echo "$item"
  done
}
unique pear apple pear plum apple
```

Output:
```text
pear
apple
plum
```

An empty text cannot be a key: `seen[""]=1` is an error. Skip empty items or put a letter in front of each key.

### Settings from a file

A simple file with `key=value` can be read into a table without running it. That is safer than `source`, which would execute every command in the file.

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' "# main settings" "host = db1" "port=5432" "" > app.conf

declare -A config=([host]=localhost [port]=3306 [user]=app)
while IFS='=' read -r key value; do
  key=${key//[[:space:]]/}
  [[ -z $key || $key == \#* ]] && continue
  value=${value#"${value%%[![:space:]]*}"}
  config[$key]=$value
done < app.conf
echo "${config[user]}@${config[host]}:${config[port]}"
```

Output:
```text
app@db1:5432
```

The table starts with default values, and the file replaces some of them. The line with `value#` removes spaces at the front: the inner part `${value%%[![:space:]]*}` is everything before the first character that is not a space.

### Two values under one key

Arrays cannot be nested, so people join two values: `host[db]="10.0.5.31:5432"`, and split them again with `read` or `${x%%:*}`. Or they use keys with two parts, such as `config[db.port]`. When you need this in many places, the problem has outgrown Bash.

### Passing a table to a function

You cannot pass an associative array as an argument, but you can pass its **name**:

```bash
print_table() {
  local -n table=$1
  local key
  for key in "${!table[@]}"; do
    echo "$key=${table[$key]}"
  done | sort
}
declare -A size=([small]=1 [large]=9)
print_table size
```

Output:
```text
large=9
small=1
```

`local -n table=$1` makes `table` a second name for the variable `size` of the caller.

### Exercise

Given lines with a name and an amount, print the sum for each name, sorted by name.

### Solution

```bash
declare -A sum
while read -r name amount; do
  sum[$name]=$(( ${sum[$name]:-0} + amount ))
done << 'END'
mina 40
omar 25
mina 15
END

for name in "${!sum[@]}"; do
  echo "$name ${sum[$name]}"
done | sort
```

Output:
```text
mina 55
omar 25
```

The loop reads from a here document and not from a pipe, so it runs in the current shell, and the table still exists afterwards.

### Key points

- `declare -A` is required, or the keys are all treated as 0.
- `"${!table[@]}"` lists the keys in no fixed order.
- `[[ -v table[key] ]]` tells a missing key from an empty value.
- Pass a table to a function by name with `local -n`.

### Questions

Question: What goes wrong when you forget `declare -A`?
Answer: Bash creates an indexed array and evaluates the keys as arithmetic. A word such as `web` counts as an unset variable with the value 0, so all entries land in position 0 and overwrite each other.

Question: How do you check whether a key exists?
Answer: `[[ -v table[$key] ]]` is true also for an empty value. `[[ -n ${table[$key]} ]]` only tells whether the value is not empty.

Question: How would you count words with Bash, and when would you use awk?
Answer: In Bash, an associative array with `count[$word]=$(( ${count[$word]:-0} + 1 ))` in a read loop works. For large input I use awk, which keeps such tables too and processes lines many times faster.
