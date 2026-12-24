---
title: How Bash changes a line before it runs
level: intermediate
---

## The order of expansion and word splitting
You type a line, but the command receives something else. Between the two, Bash replaces variables, commands and patterns. These replacements are called **expansions**, and they always happen in the same order. If you know the order, the strange cases explain themselves.

### The steps

1. The line is read and cut into words and operators such as `|`, `&&` and `>`. Quotes are respected.
2. **Brace expansion**: `{a,b}` and `{1..3}` are written out.
3. **Tilde**: `~` becomes your home directory.
4. **Variables, arithmetic and commands**: `$x`, `$((...))` and `$(...)` are replaced, from left to right.
5. **Word splitting**: the results of step 4 that are not in quotes are split at the characters in `IFS`.
6. **File names**: words with an unquoted `*`, `?` or `[` become the matching names.
7. The quotes that you typed are removed.
8. Redirections are set up, and the command starts.

Two consequences follow at once.

`{1..$n}` does not work, because braces (step 2) come before variables (step 4).

And a value can become a pattern, because patterns (step 6) come after variables:

```bash
cd "$(mktemp -d)" || exit 1
touch a.txt b.txt
star="*.txt"
echo $star
echo "$star"
n=3
echo {1..$n}
```

Output:
```text
a.txt b.txt
*.txt
{1..3}
```

### Word splitting in detail

Splitting happens only to the **results** of expansions, and only outside of double quotes. Text that you typed yourself is not split again. The variable `IFS` holds the characters: by default space, tab and line break.

```bash
count() { echo "$# words"; }
list="red  green blue"
count $list
count "$list"
colors="red:green:blue"
IFS=:
count $colors
unset IFS
```

Output:
```text
3 words
1 words
3 words
```

Several spaces count as one separator, but other characters do not: `a::b` split at `:` gives three words, the middle one empty. A changed `IFS` acts on everything that follows. So change it only for one command, as in `IFS=: read ...`, or inside a function with `local IFS=:`.

### Quotes inside a value are only characters

A frequent mistake is to build a command in a text variable:

```bash
show() { printf '<%s>' "$@"; echo; }
options='--title "My Report" --draft'
show $options
```

Output:
```text
<--title><"My><Report"><--draft>
```

Bash looks for quotes in step 1, when it reads the line. At that time, the value is not there yet. In step 5 it splits at every space, and the quotes are normal characters. The right tool for a list of options is an **array**, which has its own lesson.

### Where Bash does not split

- in an assignment: `copy=$name`
- inside `[[ ... ]]`
- after `case`
- inside double quotes

Everywhere else, use quotes. It is easier to quote always than to remember this list. The tool ShellCheck finds the places that you forgot.

### Command substitution

`$(command)` runs a command and puts its standard output in its place. All line breaks at the **end** are removed, and those in the middle stay.

```bash
text=$(printf 'one\ntwo\n\n\n')
printf '[%s]\n' "$text"
echo $text
echo "files: $(printf 'x\ny\n' | wc -l | tr -d ' ')"
```

Output:
```text
[one
two]
one two
files: 2
```

Without quotes, the line breaks become separators, and `echo` prints one line. You can nest substitutions, and each has its own quotes: `"$(dirname "$(pwd)")"` is correct. The old form with backquotes does the same, but it is hard to nest and to read, so do not use it.

A command substitution runs in a subshell. Variables that are set inside do not come out, and it costs time to start one. In a loop with thousands of rounds, this is noticeable.

### Seeing the result

When you are unsure what a command gets, print it with marks, as `show` does above, or let Bash show it:

```bash
name="my file"
set -x
: "$name" $name
set +x
```

`set -x` prints each command after all expansions to standard error, here `+ : 'my file' my file`. `:` is a command that does nothing. `set +x` ends it.

### Exercise

`pattern="*.log"` and `grep -c ERROR $pattern` works, but `grep -c ERROR "$pattern"` says "No such file or directory". Explain both, and say what the clean solution is.

### Solution

Without quotes, the value is expanded to the list of file names in step 6. With quotes, `grep` receives the text `*.log` and looks for a file with exactly this name. If you want the list, build it in an array at the moment when the pattern is a real pattern: `files=(*.log)`, then `grep -c ERROR "${files[@]}"`. This is safe for names with spaces, and it says what is meant.

### Key points

- The order is braces, tilde, variables and commands, splitting, file names, then removal of quotes.
- Splitting and patterns apply to unquoted results of expansions.
- Quotes inside a variable's value do not group anything, so use arrays for options.
- `$(...)` removes line breaks at the end and runs in a subshell.

### Questions

Question: In which order does Bash expand a command line?
Answer: Brace expansion, tilde, then variables, arithmetic and command substitution from left to right, then word splitting, then file name patterns, and last the removal of quotes. Double quotes prevent splitting and patterns but not variables.

Question: Why does `opts='-m "two words"'; git commit $opts` go wrong?
Answer: Quotes are recognized only when Bash reads the line, not in the value of a variable. The value is split at each space, so the command gets `-m`, `"two` and `words"`. An array such as `opts=(-m "two words")` with `"${opts[@]}"` is right.

Question: What is IFS, and what does it control?
Answer: It is the list of characters at which Bash splits unquoted results and at which `read` splits a line. The default is space, tab and line break. I change it only for one `read` or inside a function, because it affects everything after it.

## Parameter expansion: working with text without other tools
Many scripts call `sed`, `cut` or `basename` only to change a few characters. Bash can do most of this itself, inside `${...}`. That is faster, since no program is started, and the patterns are short once you know them.

### Default values

| Form | Result |
|---|---|
| `${name:-text}` | the value, or `text` when it is unset or empty |
| `${name:=text}` | the same, and also stores `text` in the variable |
| `${name:?message}` | the value, or an error and the end of the script |
| `${name:+text}` | `text` when the variable has a value, otherwise nothing |

Without the colon, as in `${name-text}`, an empty value counts as a value, and only an unset variable triggers the default.

```bash
unset region
echo "region: ${region:-eu-west}"
retries=${RETRIES:-3}
echo "retries: $retries"
verbose=yes
echo "command: backup ${verbose:+--verbose} data"
( : "${API_URL:?must be set}" ) 2> /dev/null || echo "a value is missing"
```

Output:
```text
region: eu-west
retries: 3
command: backup --verbose data
a value is missing
```

`retries=${RETRIES:-3}` is the usual way to let the environment change a setting. `:` in the last line does nothing. It only makes Bash look at the variable. Put such lines at the start of a script for settings that must exist.

### Cutting from the ends

- `${path#pattern}` removes the shortest match from the **front**, and `##` the longest.
- `${path%pattern}` removes the shortest match from the **end**, and `%%` the longest.

On many keyboards `#` is left of `%`, and `#` works on the left side. That helps to remember it.

```bash
path="/srv/shop/backup.tar.gz"
echo "${path##*/}"
echo "${path%/*}"
file=${path##*/}
echo "${file%.gz}"
echo "${file%%.*}"
echo "${file#*.}"
```

Output:
```text
backup.tar.gz
/srv/shop
backup.tar
backup
tar.gz
```

The first two lines replace `basename` and `dirname`. The patterns are those of file names, not regular expressions: `*` means any text.

### Replacing

```bash
text="one two two"
echo "${text/two/2}"
echo "${text//two/2}"
echo "${text// /_}"
echo "${text/#one/ONE}"
echo "${text//[aeiou]/}"
```

Output:
```text
one 2 two
one 2 2
one_two_two
ONE two two
n tw tw
```

One slash replaces the first match and two slashes replace all. `/#` ties the pattern to the start and `/%` to the end. Without a new text, the match is deleted.

### Length, parts and case

```bash
code="INV-2026-0042"
echo "${#code}"
echo "${code:4:4}"
echo "${code: -4}"
echo "${code,,}"
word="shop"
echo "${word^} ${word^^}"
```

Output:
```text
13
2026
0042
inv-2026-0042
Shop SHOP
```

`${code:4:4}` starts at position 4, counted from zero, and takes 4 characters. For a position from the end, a space before the minus is required, because `:-` would be the default value. `,,` and `^^` change to lower and upper case. These two need Bash 4, and macOS still ships version 3.2.

### Indirect names and quoting

`${!name}` uses the value of `name` as the name of another variable. `${value@Q}` prints a value with quotes, so that it can be read again as Bash code.

```bash
port_web=8080
which="port_web"
echo "${!which}"
title="it's *new*"
echo "${title@Q}"
```

Output:
```text
8080
'it'\''s *new*'
```

An associative array is nearly always better than indirect names. `@Q`, from Bash 4.4 on, is useful in log messages and for commands that another shell will read.

### When the pattern comes from a variable

In `${text//$old/$new}`, the value of `old` is a pattern. If it contains a `*`, it matches too much. Put it in quotes to take it literally: `${text//"$old"/$new}`.

### When to use other tools

Parameter expansion works on one value. For whole files, use `sed` or `awk`. For real regular expressions with groups, `[[ $x =~ ... ]]` stores the parts in the array `BASH_REMATCH`:

```bash
line="release v2.14 done"
if [[ $line =~ v([0-9]+)\.([0-9]+) ]]; then
  echo "major ${BASH_REMATCH[1]}, minor ${BASH_REMATCH[2]}"
fi
```

Output:
```text
major 2, minor 14
```

Do not put the regular expression in quotes, or it is compared literally. If it is complicated, store it in a variable and use that without quotes.

### Exercise

From `url="https://shop.example.com:8443/cart/items?id=5"`, get the host, the port and the path without the question part. Use only parameter expansion.

### Solution

```bash
url="https://shop.example.com:8443/cart/items?id=5"
rest=${url#*://}
place=${rest%%/*}
path="/${rest#*/}"
echo "host: ${place%:*}"
echo "port: ${place##*:}"
echo "path: ${path%%\?*}"
```

Output:
```text
host: shop.example.com
port: 8443
path: /cart/items
```

The `?` is escaped, because in a pattern it stands for any one character. A URL without a port would need an extra check, and real programs should use a proper URL library.

### Key points

- `${x:-default}` gives a default, and `${x:?message}` stops when a value is missing.
- `#` and `%` cut from the front and the end, and doubled they take the longest match.
- `${x//old/new}` replaces all matches, and the pattern is a file name pattern.
- These forms start no program, so they are much faster in loops than `sed` or `basename`.

### Questions

Question: How do you get the file name and the directory from a path without calling a program?
Answer: `${path##*/}` removes everything up to the last slash and gives the name. `${path%/*}` removes the last slash and what follows, which gives the directory. A path without a slash needs care, because the second form then returns the name itself.

Question: What is the difference between `${x:-5}` and `${x:=5}`?
Answer: Both give 5 when x is unset or empty. `:-` only returns it and leaves the variable alone. `:=` also assigns it, so later uses of `$x` see 5.

Question: What is the difference between `${file%.*}` and `${file%%.*}` for `a.tar.gz`?
Answer: One percent sign removes the shortest match from the end, `.gz`, and leaves `a.tar`. Two remove the longest, `.tar.gz`, and leave `a`.

Question: How do you make sure that a required environment variable is set?
Answer: With `: "${DATABASE_URL:?must be set}"` at the start. If it is missing or empty, Bash prints the message to standard error and a script ends with a non-zero status.

## Arithmetic and numbers
Every value in Bash is text, but in certain places Bash calculates with it. It knows only whole numbers. That is enough for counters, sizes, times and percentages, if you know the traps.

### Three places for arithmetic

`$(( ... ))` calculates and gives the result. `(( ... ))` is a command: it calculates and returns a status. Inside both, variables need no `$`.

```bash
files=7
size=250
total=$(( files * size ))
echo "$total"
(( files++ ))
(( total += 100 ))
echo "$files $total"
if (( total > 1000 && files % 2 == 0 )); then
  echo "large, and an even number of files"
fi
```

Output:
```text
1750
8 1850
large, and an even number of files
```

The operators are those of C:

| Operators | Meaning |
|---|---|
| `+ - * /` | basic operations, division drops the rest |
| `%` | the rest of a division |
| `**` | power |
| `++ --` | add or subtract one |
| `+= -= *=` | calculate and store |
| `< <= > >= == !=` | comparisons, give 1 or 0 |
| `&& \|\| !` | logic |
| `& \| ^ ~ << >>` | operations on bits |
| `a ? b : c` | choice |

Spaces are allowed and make it readable. Other forms such as `expr` and `$[ ]` are old. Do not use them.

### Only whole numbers

`7 / 2` is `3`. Multiply first, then divide, or you lose everything:

```bash
done=2
all=3
echo "$(( done / all * 100 )) percent"
echo "$(( done * 100 / all )) percent"
echo "$(( (done * 100 + all / 2) / all )) percent"
```

Output:
```text
0 percent
66 percent
67 percent
```

The last form rounds, because it adds half of the divisor first. For decimals, ask a program that knows them:

```bash
awk -v a=2 -v b=3 'BEGIN { printf "%.3f\n", a / b }'
echo "scale=4; 10 / 7" | bc
```

Output:
```text
0.667
1.4285
```

`-v` hands a value to `awk` safely. `bc` is a calculator with any number of digits, but it is not installed everywhere. For money, calculate in cents.

### A leading zero means octal

Numbers that start with 0 are read as base 8, and `08` is then an error. This breaks scripts in August and September, or at eight in the morning:

```bash
month="08"
echo "$(( 10#$month + 1 ))"
echo "$(( 0x1F ))"
echo "$(( 2#1010 ))"
```

Output:
```text
9
31
10
```

`10#` says: read this as base 10. Use it for every number that comes from a date or a file name. The other direction, adding zeros, is the job of `printf '%03d'`.

### The status of (( ))

`(( expression ))` succeeds when the result is **not zero**. That is natural for comparisons and surprising for calculations:

```bash
n=0
(( n++ )) || echo "status 1, although nothing went wrong"
echo "n is $n"
```

Output:
```text
status 1, although nothing went wrong
n is 1
```

`n++` gives the **old** value, 0, so the status is 1. With `set -e`, which ends a script at the first failure, this harmless line stops the program. `n=$((n + 1))` is always safe.

### Checking input first

In arithmetic, a text is read as the name of a variable, and an unset variable counts as 0. So `(( input > 5 ))` with `input=abc` gives no error, only a wrong answer. Worse, text from outside can contain code in the index of an array, which Bash then runs. Check before you calculate:

```bash
double() {
  if [[ ! $1 =~ ^[0-9]+$ ]]; then
    echo "not a number: $1" >&2
    return 1
  fi
  echo $(( 10#$1 * 2 ))
}
double 21
double 09
double abc 2> /dev/null || echo "refused"
```

Output:
```text
42
18
refused
```

### Time and random numbers

`SECONDS` counts the seconds since the shell started, and you can set it to 0 to measure something. `date +%s` prints the seconds since 1970, so you can subtract two times. `RANDOM` gives a number from 0 to 32767, good for a random pause and never for passwords. For those, use `openssl rand -hex 16` or `/dev/urandom`.

```bash
start=$(date -u -d "2026-01-12 10:00" +%s)
end=$(date -u -d "2026-01-12 11:32" +%s)
echo "$(( (end - start) / 60 )) minutes"
```

Output:
```text
92 minutes
```

`date -d` is a feature of GNU, so it does not exist on macOS.

### Exercise

Write `human SECONDS`, which prints a duration such as `1h 02m 05s` for 3725.

### Solution

```bash
human() {
  local s=$1
  printf '%dh %02dm %02ds\n' $(( s / 3600 )) $(( s % 3600 / 60 )) $(( s % 60 ))
}
human 3725
human 59
```

Output:
```text
1h 02m 05s
0h 00m 59s
```

`%` gives the rest after full hours, and `/ 60` turns that rest into minutes. `%02d` adds the leading zero for display.

### Key points

- `$(( ))` gives a result, and `(( ))` gives a status that is true for anything but zero.
- Division drops the rest, so multiply first, and use `awk` or `bc` for decimals.
- A leading zero means octal, and `10#$x` forces base 10.
- Check that input is a number before you calculate with it.

### Questions

Question: Why does a script fail with "value too great for base" only in August and September?
Answer: The month comes as `08` or `09`, and a leading zero makes Bash read it as octal, where 8 and 9 do not exist. `$((10#$month))` forces base 10.

Question: How do you calculate with decimals in a Bash script?
Answer: Bash itself knows only integers. I let `awk` or `bc` calculate and capture the result, or I work in a smaller unit such as cents or milliseconds and place the decimal point when printing.

Question: Why can `(( count++ ))` end a script that uses set -e?
Answer: The command's status depends on the value of the expression. `count++` returns the old value, so when count is 0 the status is 1, and set -e treats it as a failure. `count=$((count + 1))` is an assignment and succeeds.

## File name patterns and brace expansion
Patterns such as `*.txt` are called **globs**. The shell expands them, not the command. `ls *.txt` never sees a star: it receives a finished list of names. This lesson shows what patterns can do, and how they behave when nothing or too much matches.

### The basic patterns

| Pattern | Matches |
|---|---|
| `*` | any text, also empty |
| `?` | exactly one character |
| `[abc]`, `[a-f]` | one character of the set |
| `[!abc]` | one character that is not in the set |
| `[[:digit:]]`, `[[:upper:]]`, `[[:space:]]` | one character of a class |

```bash
cd "$(mktemp -d)" || exit 1
touch a1.txt a2.txt b1.txt b10.txt .hidden.txt
echo *.txt
echo ?1.txt
echo [!a]*.txt
echo b[0-9].txt
echo .*.txt
```

Output:
```text
a1.txt a2.txt b1.txt b10.txt
a1.txt b1.txt
b1.txt b10.txt
b1.txt
.hidden.txt
```

- `*` does not match names that start with a dot, and it does not cross a `/`. `*/*.txt` looks exactly one level down.
- The result is sorted by name. `b10` comes before `b2`, because text is compared.
- Ranges such as `[a-z]` depend on the language settings of the machine and may include upper case letters. `[[:lower:]]` says clearly what you mean.

### When nothing matches

By default, a pattern without a match stays as text. Three options change this:

| Option | Effect when nothing matches |
|---|---|
| none (default) | the pattern stays as a word |
| `shopt -s nullglob` | the word disappears |
| `shopt -s failglob` | an error, and the command is not run |

```bash
cd "$(mktemp -d)" || exit 1
echo *.csv
shopt -s nullglob
echo "found:" *.csv
files=(*.csv)
if (( ${#files[@]} == 0 )); then
  echo "no files"
fi
```

Output:
```text
*.csv
found:
no files
```

`nullglob` is right for loops and arrays. For commands, an empty list can mean something else: `cat *.csv` without arguments waits for the keyboard.

Other useful options: `dotglob` includes hidden names, `nocaseglob` ignores upper and lower case, and `globstar` turns on `**`.

### Searching all levels with **

```bash
cd "$(mktemp -d)" || exit 1
mkdir -p src/ui/icons
touch src/main.js src/ui/menu.js src/ui/icons/x.svg
shopt -s globstar
printf '%s\n' src/**/*.js
```

Output:
```text
src/main.js
src/ui/menu.js
```

`**/` stands for any number of directories, also none. Without `globstar`, `**` behaves like a single `*`, silently. For large trees, `find` is better, since it does not collect all names in memory first.

### Too many names

`rm *` in a directory with a million files fails with "Argument list too long". The limit is not in Bash. The kernel limits the size of the arguments of a new program. Builtins such as `printf` and `for` have no such limit. Ways out are `find . -maxdepth 1 -type f -delete`, or `printf '%s\0' * | xargs -0 rm --`, which calls `rm` in several portions.

### Names that look like options

A file called `-rf` in the directory turns `rm *` into `rm -rf ...`. Write `./*`, so that every name starts with `./`, or put `--` before the list. In scripts, make this a habit.

### Braces are not patterns

`{a,b}` writes words out. It does not look at files at all, so it also works for names that do not exist yet.

```bash
echo report-{jan,feb}.{csv,pdf}
echo {a..e} {01..03}
echo pre{,-test}post
cd "$(mktemp -d)" || exit 1
mkdir -p app/{bin,conf,log}
echo app/*
touch notes.txt
cp notes.txt{,.bak}
echo notes*
```

Output:
```text
report-jan.csv report-jan.pdf report-feb.csv report-feb.pdf
a b c d e 01 02 03
prepost pre-testpost
app/bin app/conf app/log
notes.txt notes.txt.bak
```

`cp notes.txt{,.bak}` is a small classic: an empty first part gives the name itself and then the name with the ending. Braces must be outside of quotes and contain no unquoted spaces.

### Patterns and regular expressions

They look alike and mean different things. In a glob, `*` means any text. In a regular expression, it means "the thing before, any number of times". `*.txt` as a glob corresponds to `^.*\.txt$` as a regular expression. Bash uses globs for file names, `case`, `==` in `[[ ]]` and `${x#...}`. `grep`, `sed`, `awk` and `=~` use regular expressions.

### Exercise

In a directory with `img1.png` to `img12.png`, print only the names with a number of one digit. Then create the empty directories `2026/01` to `2026/12` with one command.

### Solution

```bash
cd "$(mktemp -d)" || exit 1
touch img{1..12}.png
echo img?.png
mkdir -p 2026/{01..12}
dirs=(2026/*)
echo "${#dirs[@]} directories, first ${dirs[0]}, last ${dirs[-1]}"
```

Output:
```text
img1.png img2.png img3.png img4.png img5.png img6.png img7.png img8.png img9.png
12 directories, first 2026/01, last 2026/12
```

`?` stands for exactly one character, so `img10.png` does not fit. `{01..12}` keeps the leading zero, because one of the limits has it.

### Key points

- The shell expands patterns, and the command receives a finished, sorted list of names.
- `*` skips hidden names and does not cross a slash.
- Without a match, the pattern stays as text unless `nullglob` or `failglob` is set.
- Braces write words out and do not check whether files exist.

### Questions

Question: Who expands the star in `ls *.txt`, the shell or ls?
Answer: The shell. It replaces the pattern with the matching names before it starts ls. That is why a pattern in quotes reaches the command unchanged, as with `find . -name '*.txt'`, where find itself should do the matching.

Question: `rm *` says "Argument list too long". Why, and what do you do?
Answer: The shell builds one list of all names, and the kernel limits the total size of arguments for a new process. `find . -maxdepth 1 -type f -delete` or `xargs -0` with a list from `printf '%s\0'` avoids one huge call.

Question: What is the difference between a glob and a regular expression?
Answer: A glob is for names: `*` is any text and `?` any one character, and the whole name must match. In a regular expression, `*` repeats the item before it, `.` is any character, and a match may be a part of the text unless it is anchored.
