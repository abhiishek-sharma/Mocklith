---
title: The text tools
level: intermediate
---

## grep and regular expressions
Logs, settings and code are text, and you will search in them every day. `grep` prints the lines that match a pattern. The pattern is a **regular expression**, a small language that describes text.

### The options that matter

| Option | Effect |
|---|---|
| `-i` | ignore upper and lower case |
| `-v` | print the lines that do not match |
| `-c` | print only the number of matching lines |
| `-n` | add line numbers |
| `-l`, `-L` | print names of files with, or without, a match |
| `-o` | print only the matching part, each on its own line |
| `-q` | print nothing, only set the status |
| `-r` | search a directory tree, `--include='*.py'` limits the files |
| `-w` | match whole words only |
| `-A 2 -B 2 -C 2` | lines after, before, around the match |
| `-F` | take the pattern as plain text |
| `-E` | extended regular expressions |
| `-m 1` | stop after the first match |

### The language of patterns

There are two dialects. In the **basic** one, `+ ? | ( ) { }` are normal characters. In the **extended** one, chosen with `-E`, they have a meaning. Use `-E` and learn only that one.

| Pattern | Matches |
|---|---|
| `.` | any one character |
| `^`, `$` | start and end of the line |
| `[abc]`, `[^abc]` | one of these, none of these |
| `[0-9]`, `[[:space:]]` | a range, a class |
| `a*`, `a+`, `a?` | any number, one or more, none or one |
| `a{2,4}` | two to four times |
| `(ab)+` | a group, repeated |
| `cat\|dog` | one or the other |
| `\.` | a real dot |

```bash
cd "$(mktemp -d)" || exit 1
cat > app.log << 'END'
10:01 INFO login user=ana from 192.0.2.7
10:02 ERROR payment failed code=502
10:03 WARN slow query 1200ms
10:04 ERROR login failed user=ben from 192.0.2.99
END
grep -c ERROR app.log
grep -E 'ERROR|WARN' app.log | cut -d' ' -f1,2
grep -oE '[0-9]{1,3}(\.[0-9]{1,3}){3}' app.log
grep -E '^10:0[3-9].*failed' app.log
```

Output:
```text
2
10:02 ERROR
10:03 WARN
10:04 ERROR
192.0.2.7
192.0.2.99
10:04 ERROR login failed user=ben from 192.0.2.99
```

The third pattern describes an address: one to three digits, then three times a dot with one to three digits. It also accepts `999.999.999.999`. For picking values from a log that is good enough, and for checking input it is not.

Always write patterns in single quotes. Otherwise the shell changes `*`, `$` and `\` before `grep` sees them.

### Greedy matching

`*` and `+` take as much as they can. In `<b>one</b> and <b>two</b>`, the pattern `<b>.*</b>` matches the whole text, from the first tag to the last one. Describe what may stand in between: `<b>[^<]*</b>`.

```bash
text='<b>one</b> and <b>two</b>'
grep -oE '<b>.*</b>' <<< "$text"
grep -oE '<b>[^<]*</b>' <<< "$text"
```

Output:
```text
<b>one</b> and <b>two</b>
<b>one</b>
<b>two</b>
```

### Status and safety in scripts

`grep` returns 0 for a match, 1 for none, and 2 for an error such as a missing file. So "not found" looks like a failure, and with `set -e` it ends the script. Handle it: `count=$(grep -c x file || true)`.

Two details protect you from odd input. `-F` searches for plain text, so that a dot in `10.0.0.1` is only a dot. `--`, or `-e pattern`, stops a pattern such as `-v` from being read as an option:

```bash
printf '%s\n' "price 1.5" "price 145" > prices.txt
wanted="1.5"
grep -c -- "$wanted" prices.txt
grep -cF -- "$wanted" prices.txt
rm prices.txt
```

Output:
```text
2
1
```

As a pattern, `1.5` also matches `145`, because the dot stands for any character. With `-F`, only the real price counts.

### Useful patterns

- Settings without comments and empty lines: `grep -Ev '^[[:space:]]*(#|$)' file`
- Lines that hold both words, in any order: `grep one file | grep two`
- A process without finding the search itself: `pgrep -af nginx`, instead of `ps aux | grep nginx`
- Lines of one file that are not in another: `grep -vxFf known.txt all.txt`. `-f` reads the patterns from a file, and `-x` compares whole lines.
- Empty lines: `grep -c '^$' file`

GNU `grep` also offers `-P`, the Perl dialect with `\d`, look-ahead and lazy matching. It is missing on macOS, so avoid it in scripts that must run there. In large code trees, `rg` (ripgrep) and `git grep` are faster and skip what does not belong to the project.

### Exercise

From a file with lines such as `GET /shop/item/42 200 31ms`, print the different status codes from 500 upwards, each once.

### Solution

```bash
cat << 'END' | grep -oE ' 5[0-9]{2} ' | tr -d ' ' | sort -u
GET /shop/item/42 200 31ms
GET /pay 502 900ms
GET /pay 503 20ms
GET /home/500 200 9ms
GET /pay 502 880ms
END
```

Output:
```text
502
503
```

The spaces in the pattern make sure that `500` in the path does not count. `tr -d ' '` removes them afterwards.

### Key points

- Use `grep -E`, and put the pattern in single quotes.
- `-o` prints only the match, `-v` turns the selection around, and `-q` only sets the status.
- `*` and `+` are greedy, so say which characters may repeat.
- Status 1 means "nothing found", and `-F` with `--` handles any search text safely.

### Questions

Question: What is the difference between `grep`, `grep -E` and `grep -F`?
Answer: Plain grep uses basic regular expressions, where `+`, `?`, `|` and brackets need a backslash. `-E` uses extended ones, where they work directly. `-F` searches for plain text without any pattern, which is safe for user input and fast.

Question: Your script with set -e ends at a grep line, although the file exists. Why?
Answer: grep returns 1 when no line matches, and set -e takes that as a failure. If "nothing found" is a valid result, I write it in an `if` or add `|| true`, and best I distinguish status 1 from the real error 2.

Question: How do you extract all e-mail-like texts from a file?
Answer: With `grep -oE '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}' file`. `-o` prints only the matching parts. It is an approximation and good for searching, not for checking whether an address is valid.

## sed: changing text line by line
`sed` reads text, applies the same small commands to each line and prints the result. It is the tool for "replace this in fifty files" and for "show me lines 100 to 120".

### Replacing

`s/pattern/new/flags` replaces. Without a flag, only the first match in each line changes.

```bash
line="cat, cat and dog"
echo "$line" | sed 's/cat/cow/'
echo "$line" | sed 's/cat/cow/g'
echo "$line" | sed 's/cat/cow/2'
echo "$line" | sed -E 's/(cat|dog)/<\1>/g'
echo "$line" | sed 's/dog/[&]/'
```

Output:
```text
cow, cat and dog
cow, cow and dog
cat, cow and dog
<cat>, <cat> and <dog>
cat, cat and [dog]
```

`g` replaces all matches, and a number only that one. `I` ignores case in GNU sed. `-E` turns on extended patterns, as in `grep`. Round brackets remember a part, and `\1`, `\2` insert it. `&` stands for the whole match.

The separator can be any character. For paths, choose one that does not occur: `sed 's#/var/www#/srv/www#'`.

### Choosing lines

Before a command, an **address** says which lines it applies to.

| Address | Lines |
|---|---|
| `5` | line 5 |
| `$` | the last line |
| `10,20` | lines 10 to 20 |
| `/ERROR/` | lines that match |
| `/start/,/end/` | from the first match to the second |
| `/x/!` | lines that do not match |

`d` deletes a line, `p` prints it. With `-n`, sed prints only what `p` asks for.

```bash
cd "$(mktemp -d)" || exit 1
cat > app.ini << 'END'
# main settings
[server]
port=80
debug=true

[client]
port=9000
END
sed -n '2,3p' app.ini
echo "---"
sed -E '/^(#|$)/d' app.ini
echo "---"
sed '/^\[server\]/,/^\[/ s/^port=.*/port=8080/' app.ini | grep port
```

Output:
```text
[server]
port=80
---
[server]
port=80
debug=true
[client]
port=9000
---
port=8080
port=9000
```

The last command limits the replacement to the section `[server]`: from its heading to the next line that starts with a bracket. The port of the client stays.

### Changing files

`-i` changes the file itself. First run the command without `-i` and look at the result, or compare it: `diff file <(sed '...' file)`.

`sed -i.bak '...' file` keeps the old version as `file.bak`. GNU and BSD differ here. On macOS, `-i` needs an ending as a separate argument, and `sed -i '' '...'` means no copy. The form `-i.bak`, without a space, works on both.

`-i` writes a new file and renames it. So a symbolic link is replaced by a normal file, and hard links are separated. `--follow-symlinks` of GNU sed avoids the first.

### Values from variables

To insert a variable, you need double quotes. Then all special characters in the value count for sed too:

```bash
escape_new() { printf '%s' "$1" | sed 's/[&/\]/\\&/g'; }

title='R&D / tools'
echo "title: X" | sed "s/X/$(escape_new "$title")/"
```

Output:
```text
title: R&D / tools
```

Without the function, the slash would end the command and `&` would insert the match. The function puts a backslash in front of `&`, `/` and `\`. When the value comes from outside, a template tool or `awk` with `ENVIRON` is safer.

### Adding and changing whole lines

```bash
printf '%s\n' "a=1" "b=2" "c=3" |
  sed -e '/^b=/c\b=20' -e '/^c=/i\# new part' -e '$a\d=4'
```

Output:
```text
a=1
b=20
# new part
c=3
d=4
```

`c\` changes the line, `i\` inserts before it, and `a\` appends after it. `-e` gives several commands. This short form on one line is a GNU feature.

### A setting that must exist

A common job in setup scripts: change the line if it is there, or add it if not. It should give the same result when it runs twice.

```bash
set_option() {
  local file=$1 key=$2 value=$3
  if grep -q "^$key=" "$file"; then
    sed -i.bak "s|^$key=.*|$key=$value|" "$file"
  else
    echo "$key=$value" >> "$file"
  fi
}
cd "$(mktemp -d)" || exit 1
printf 'port=80\n' > app.conf
set_option app.conf port 8080
set_option app.conf host db1
set_option app.conf host db1
cat app.conf
```

Output:
```text
port=8080
host=db1
```

### When not to use sed

sed sees one line at a time and knows nothing of structure. Do not change JSON, YAML, HTML or program code with it when the structure matters. `jq` is the tool for JSON, and `yq` for YAML. For fields and sums, take `awk`.

### Exercise

Lines have the form `Lastname, Firstname`. Turn them into `Firstname Lastname`, and remove spaces at the end of the line.

### Solution

```bash
printf '%s\n' "Berg, Lena  " "Haddad, Omar" |
  sed -E -e 's/[[:space:]]+$//' -e 's/^([^,]+), *(.+)$/\2 \1/'
```

Output:
```text
Lena Berg
Omar Haddad
```

The first command cleans the end. The second remembers what stands before the comma and what comes after it, and prints them in the other order.

### Key points

- `s/old/new/g` replaces all matches, `&` is the match, and `\1` is the first group with `-E`.
- An address such as `5,10` or `/a/,/b/` limits a command to certain lines.
- Test without `-i`, then use `-i.bak`, which works on Linux and macOS.
- sed is for lines, and structured formats need a tool that knows them.

### Questions

Question: What does `sed -n '10,20p' file` do?
Answer: It prints only the lines 10 to 20. `-n` turns off the normal printing of every line, and `p` prints the lines in the address. For a huge file, `sed -n '10,20p;20q'` also stops after line 20.

Question: How do you replace a path that contains slashes?
Answer: Use another separator, for example `sed 's#/old/path#/new/path#g'`. Escaping each slash works too but is hard to read.

Question: What is the risk of `sed -i "s/USER/$name/" file`?
Answer: The value is read as part of the sed command. A slash breaks it, `&` inserts the match, and crafted input can change what the command does. The value must be escaped, or a tool used that takes data separately.

Question: Why does `sed -i 's/a/b/' file` fail on a Mac?
Answer: The BSD version of sed expects the ending of the backup file after `-i`, so it takes the command as that ending. `sed -i.bak 's/a/b/' file` works on both systems.

## awk: working with fields
`grep` finds lines and `sed` changes them. When you think in **columns**, use `awk`. It is a small programming language with one idea: for every line, if a condition is true, do something.

### Condition and action

An awk program is a list of `condition { action }`. Without a condition, the action runs for every line. Without an action, the line is printed.

```bash
cd "$(mktemp -d)" || exit 1
cat > sales.txt << 'END'
mina north 120
omar south 80
lena north 200
tariq east 40
END
awk '{ print $1, $3 }' sales.txt | head -n 2
awk '$3 > 100' sales.txt
awk '$2 == "south" { print $1 " sells in the south" }' sales.txt
awk '/^l/ { print NR ": " $0 }' sales.txt
```

Output:
```text
mina 120
omar 80
mina north 120
lena north 200
omar sells in the south
3: lena north 200
```

- awk splits each line into **fields**: `$1`, `$2` and so on. `$0` is the whole line.
- Any number of spaces or tabs separates fields, and spaces at the start do not count.
- Text next to text is joined. A comma in `print` inserts a space.
- Put the program in **single quotes**, so that the shell does not replace `$1`.

### Built-in variables

| Variable | Meaning |
|---|---|
| `NR` | number of the current line, over all files |
| `FNR` | number of the line in the current file |
| `NF` | number of fields in this line, so `$NF` is the last field |
| `FS`, `OFS` | separator for input, for output |
| `RS`, `ORS` | separator between records, normally a line break |
| `FILENAME` | the file being read |

`-F` sets the input separator. It can be one character or a regular expression.

```bash
printf '%s\n' "root:x:0:0:root:/root:/bin/bash" \
  "web:x:33:33::/srv:/usr/sbin/nologin" |
  awk -F: '$7 !~ /nologin$/ { print $1, "->", $7 }'
printf '%s\n' "a, b;c" | awk -F'[,;] *' '{ print NF, $2, $NF }'
echo "one two three four" | awk '{ $2 = "2"; print; print $(NF - 1) }'
```

Output:
```text
root -> /bin/bash
3 b c
one 2 three four
three
```

`~` means "matches the pattern", and `!~` means "does not match". When you change a field, awk builds the line again with `OFS` between the fields.

### BEGIN and END

`BEGIN` runs before the first line, for headings and settings. `END` runs after the last one, for totals.

```bash
printf '%s\n' "mina 120" "omar 80" "lena 200" | awk '
  BEGIN { OFS = "\t"; print "name", "amount" }
  { sum += $2; if ($2 > max) { max = $2; best = $1 } print }
  END { print "average", sum / NR; print "best", best }'
```

Output:
```text
name	amount
mina 120
omar 80
lena 200
average	133.333
best	lena
```

Variables need no declaration. They start as 0 or as empty text, depending on how you use them. That is why `sum += $2` works at once. If the input is empty, `NR` is 0 and the division fails, so test it with `if (NR > 0)`.

`print` with no argument prints the line as it was read, so the tab from `OFS` does not appear there. It appears only when a field was changed.

### Values from the shell

Hand variables over with `-v`. Do not build them into the program text.

```bash
limit=100
printf '%s\n' "a 50" "b 150" | awk -v limit="$limit" '$2 > limit { print $1 }'
```

Output:
```text
b
```

`-v` also interprets backslashes in the value. For raw text, put it into the environment and read `ENVIRON["name"]`.

### printf and functions

`printf` works as in Bash, but with commas: `printf "%-10s %8.2f\n", $1, $2`. It adds no line break by itself.

Useful functions are `length(s)`, `substr(s, start, count)` with positions from 1, `index(s, part)`, `split(s, array, separator)`, `sub(pattern, new, target)` and `gsub` for one or all replacements, `toupper`, `tolower`, `int` and `match`.

```bash
echo "2026-01-12T10:04:31 Payment-Service 1.234567" | awk '{
  split($1, part, "T")
  gsub(/-/, " ", $2)
  printf "%s|%s|%.2f|%d\n", part[1], tolower($2), $3, length($2)
}'
```

Output:
```text
2026-01-12|payment service|1.23|15
```

### Comparing numbers and text

awk decides by itself whether a field is a number. `$3 > 100` compares numbers when the field looks like one. To force it, write `$3 + 0`, and for text, `$3 ""`. A size such as `12K` counts as 12 in a calculation, since awk reads the number at the start and ignores the rest.

### Exercise

The output of `df -P` has the columns file system, blocks, used, available, capacity and mount point. Print the mount points above 80 percent, without the heading.

### Solution

```bash
cat << 'END' | awk 'NR > 1 && $5 + 0 > 80 { print $6, $5 }'
Filesystem 1024-blocks Used Available Capacity Mounted
/dev/sda2 1000 400 600 40% /
/dev/sdb1 5000 4600 400 92% /srv
/dev/sdc1 5000 4100 900 82% /var
END
```

Output:
```text
/srv 92%
/var 82%
```

`$5 + 0` turns `92%` into 92. Without it, awk would compare text, because the percent sign makes the field no number. `NR > 1` skips the heading.

### Key points

- An awk program is a list of `condition { action }`, applied to each line.
- `$1` to `$NF` are the fields, `$0` is the line, and `NR` counts lines.
- `BEGIN` runs before the input and `END` after it.
- Pass shell values with `-v`, and put the program in single quotes.

### Questions

Question: What do NR, NF and $NF mean in awk?
Answer: `NR` is the number of the line read so far, and `NF` is the number of fields in this line. `$NF` is the field with that number, so the last one.

Question: How do you sum the third column of a file?
Answer: `awk '{ s += $3 } END { print s + 0 }' file`. The variable starts at zero by itself, and `+ 0` prints 0 instead of an empty line when the file has no lines.

Question: When do you choose awk and not cut?
Answer: cut splits at exactly one character, so columns with several spaces break it. awk treats any run of spaces as one separator, can compare, calculate and change the order of columns. For a clean single separator, cut is shorter.

## awk reports: grouping, joining and larger programs
The real strength of awk is its tables. They turn a log into a report in a few lines, and they replace many pipelines with one program that reads the data once.

### Grouping

An array in awk is a table from any key to a value. You do not declare it.

```bash
cd "$(mktemp -d)" || exit 1
cat > access.txt << 'END'
/home 200 12
/pay 500 340
/home 200 18
/pay 200 90
/home 404 3
/pay 500 410
END
awk '
  { hits[$1]++; time[$1] += $3 }
  $2 >= 500 { errors[$1]++ }
  END {
    for (page in hits)
      printf "%s %d hits, %d errors, %.1f ms\n",
        page, hits[page], errors[page], time[page] / hits[page]
  }' access.txt | sort
```

Output:
```text
/home 3 hits, 0 errors, 11.0 ms
/pay 3 hits, 2 errors, 280.0 ms
```

`for (key in array)` goes through all keys, in no fixed order, so sort afterwards. `errors["/home"]` never got a value and counts as 0. A key can hold two parts: `count[$1, $2]++`, or clearer `count[$1 " " $2]++`.

### Removing duplicates without sorting

This line is a favorite, in work and in interviews:

```bash
printf '%s\n' pear apple pear plum apple | awk '!seen[$0]++'
```

Output:
```text
pear
apple
plum
```

`seen[$0]++` gives the old count and then adds one. For a new line the old count is 0, `!0` is true, and the line is printed. The order stays, and with `!seen[$1]++` only the first column decides.

### Joining two files

Read the first file into a table, then use it for the second. `NR == FNR` is true only while awk reads the first file, because `NR` goes on counting and `FNR` starts again.

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' "7 mina" "8 omar" > users.txt
printf '%s\n' "7 120" "9 15" "8 80" "7 30" > orders.txt
awk '
  NR == FNR { name[$1] = $2; next }
  $1 in name { print name[$1], $2; next }
  { print "unknown user " $1 > "/dev/stderr" }
' users.txt orders.txt 2> /dev/null
```

Output:
```text
mina 120
omar 80
mina 30
```

`next` goes to the next line at once, so the other rules are skipped. `$1 in name` asks whether a key exists without creating it. One warning: if the first file is empty, `NR == FNR` is also true for the second.

`join` does something similar for sorted files, but the awk form needs no sorting.

### Writing to several files

`print > "name"` writes to a file, which stays open until the end. So this splits a log by its first column:

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' "web started" "db ready" "web stopped" |
  awk '{ file = $1 ".log"; print $2 > file }'
paste -d: web.log db.log
```

Output:
```text
started:ready
stopped:
```

Inside awk, `>` empties the file only at the first use, not for every line. With hundreds of files, close them with `close(file)`, and use `>>` then.

### Lines that depend on others

awk keeps variables from line to line, so it can compare a line with the one before. This finds gaps of more than ten seconds in a list of times:

```bash
printf '%s\n' "10:00:05 a" "10:00:09 b" "10:01:00 c" "10:01:02 d" | awk '
  function seconds(t,    p) { split(t, p, ":"); return p[1]*3600 + p[2]*60 + p[3] }
  {
    now = seconds($1)
    if (NR > 1 && now - before > 10) print "gap of " now - before " s before " $2
    before = now
  }'
```

Output:
```text
gap of 51 s before c
```

A function can have local variables only as extra parameters, by habit after some spaces, here `p`. All other variables are global.

### Paragraphs as records

With `RS = ""`, blocks separated by empty lines are one record each, and with `FS = "\n"` each line of it is a field. That fits address lists and some command outputs.

### A file of its own

When a program gets longer, put it into a file with `#!/usr/bin/awk -f` in the first line, or call `awk -f report.awk data.txt`. Then it can have comments and tests.

### Versions

`awk` can be different programs: `gawk` on many systems, `mawk` on Debian and Ubuntu, and another one on macOS and in small containers. Functions such as `gensub`, `asort` and `strftime` belong to gawk, though some exist elsewhere. If you need them, call `gawk` by name and check that it is installed.

### Exercise

From lines `date user amount`, print for each user the number of purchases and the largest amount, sorted by user.

### Solution

```bash
cat << 'END' | awk '
  { n[$2]++ }
  $3 + 0 > max[$2] + 0 { max[$2] = $3 }
  END { for (u in n) print u, n[u], max[u] }' | sort
2026-01-10 mina 40
2026-01-11 omar 90
2026-01-12 mina 75
2026-01-12 mina 12
END
```

Output:
```text
mina 3 75
omar 1 90
```

`+ 0` makes sure that both sides are compared as numbers. The first purchase of a user is compared with an empty value, which counts as 0.

### Key points

- `count[$1]++` groups by a column, and `END` prints the table.
- `!seen[$0]++` removes duplicates and keeps the order.
- `NR == FNR { ...; next }` loads the first file into a table for a join.
- `for (k in a)` has no fixed order, so sort the result.

### Questions

Question: Explain `awk '!seen[$0]++' file`.
Answer: `seen` counts how often each line appeared. The expression uses the count before adding one, so it is 0 for the first time, and `!` makes that true. A true condition without an action prints the line. So each line is printed only once, in its original order.

Question: What does `NR==FNR` do in an awk program with two files?
Answer: NR counts lines over all files, and FNR restarts for each file, so they are equal only in the first file. The rule loads the first file into an array and calls `next`. The rules after it then handle the second file, which gives a join.

Question: How would you find the ten URLs with the highest average response time?
Answer: Sum the time and count the hits for each URL in two arrays, print the average and the URL in `END`, and pipe that into `sort -rn | head`. I would require a minimum number of hits, because one slow request would otherwise lead the list.

## sort, uniq, cut, paste, tr and jq
Between the large tools stand many small ones. Each does one thing, and together they answer questions that would otherwise need a program.

### sort

| Option | Effect |
|---|---|
| `-n` | by number |
| `-r` | reversed |
| `-h` | sizes such as 4K and 2G |
| `-V` | versions, so 1.10 comes after 1.9 |
| `-u` | drop duplicates |
| `-t, -k2,2` | separator is a comma, sort by field 2 only |
| `-k3,3nr` | field 3, by number, reversed |
| `-s` | keep the order of equal lines |
| `-c` | only check whether it is sorted |

```bash
printf '%s\n' "mina,north,120" "omar,south,80" "lena,north,95" |
  sort -t, -k2,2 -k3,3n
printf '%s\n' v1.10 v1.9 v1.2 | sort -V | tail -n 1
printf '%s\n' 10 9 100 | sort | paste -sd' ' -
```

Output:
```text
lena,north,95
mina,north,120
omar,south,80
v1.10
10 100 9
```

`-k2` alone means "from field 2 to the end of the line". So write `-k2,2`. The last line shows the usual mistake: without `-n`, numbers are sorted as text.

The order also depends on the language settings. In many languages, upper and lower case are mixed. `LC_ALL=C sort` compares bytes, which is faster and the same everywhere. Programs that compare two sorted files need the same setting for both.

### uniq

`uniq` compares **neighboring** lines, so sort first. `-c` counts, `-d` prints only lines that appear more than once, and `-u` only those that appear once.

```bash
printf '%s\n' b a b c b a | sort | uniq -c | sort -rn | awk '{ print $2, $1 }'
echo "twice or more: $(printf '%s\n' b a b c | sort | uniq -d)"
```

Output:
```text
b 3
a 2
c 1
twice or more: b
```

### cut, paste, tr, column

- `cut -d, -f1,3` takes fields at a single separator, and `cut -c1-10` takes characters. It cannot change the order of fields.
- `paste a.txt b.txt` puts files side by side, and `paste -sd,` joins all lines into one.
- `tr` replaces or deletes single characters: `tr 'a-z' 'A-Z'`, `tr -d '\r'`, `tr -s ' '` to press repeated spaces into one. It reads only standard input.
- `column -t` lines up columns for people.
- `head -n -1` prints all but the last line, and `tail -n +2` everything from line 2. The first is a GNU feature.
- `nl` numbers lines, `rev` reverses each line, and `tac` prints a file from the end to the start.

```bash
printf 'name,city,age\nmina,Oslo,31\n' | tail -n +2 | cut -d, -f1,3
printf '%s\n' a b c | paste -sd, -
echo "Hello   World" | tr -s ' ' | tr 'A-Z' 'a-z'
echo "one two two" | tr ' ' '\n' | sort | uniq -c | sort -rn | head -n 1 | tr -s ' '
```

Output:
```text
mina,31
a,b,c
hello world
 2 two
```

### comm and join

`comm` compares two **sorted** files: `comm -12 a b` prints the lines in both, `-23` only those in the first, and `-13` only those in the second. `join` connects two sorted files by a common field.

```bash
cd "$(mktemp -d)" || exit 1
printf '%s\n' "1 mina" "2 omar" > users
printf '%s\n' "1 oslo" "2 cairo" > cities
join users cities
```

Output:
```text
1 mina oslo
2 omar cairo
```

### jq for JSON

Many programs answer in JSON. Do not cut that with `grep` or `sed`, since spaces and line breaks can change at any time. `jq` understands the structure.

```bash
json='{"items":[{"name":"api","up":true,"ms":31},{"name":"db","up":false,"ms":0}]}'
jq -r '.items[] | select(.up == false) | .name' <<< "$json"
jq -r '.items[] | [.name, .ms] | @csv' <<< "$json"
jq '[.items[].ms] | add' <<< "$json"
jq -n -c --arg user "a \"b\"" '{user: $user, active: true}'
```

Output:
```text
db
"api",31
"db",0
31
{"user":"a \"b\"","active":true}
```

- `-r` prints text without quotes.
- `.items[]` goes through a list, `select` filters it, and `|` connects steps as in the shell.
- `--arg` hands over a shell value. That is the right way to **create** JSON, because `jq` takes care of all quotes.
- `-e` sets the status to 1 when the result is false or null, so `if` can use it.

`jq` is not part of the base system. Check for it at the start of a script.

### Exercise

A file has lines `product;amount`. Print the total for each product, the largest first, as a clean table with two columns, using awk and sort.

### Solution

```bash
printf '%s\n' "tea;3" "rice;10" "tea;9" "salt;1" |
  awk -F';' '{ s[$1] += $2 } END { for (p in s) print s[p], p }' |
  sort -k1,1nr | awk '{ printf "%-6s %4d\n", $2, $1 }'
```

Output:
```text
tea      12
rice     10
salt      1
```

awk groups, sort orders, and the last awk formats. Printing the number first makes the sorting simple.

### Key points

- `sort -t, -k2,2n` sorts by exactly one field, and without `-n` numbers are compared as text.
- `uniq` sees only neighbors, so it nearly always follows `sort`.
- `cut` needs a single separator, and `tr` works on characters.
- Read and create JSON with `jq`, never with `grep` and `sed`.

### Questions

Question: Why does `uniq` leave duplicates in the output?
Answer: It compares only neighboring lines. If the input is not sorted, equal lines that stand apart stay. `sort | uniq` or `sort -u` fixes it, and `awk '!seen[$0]++'` does it without changing the order.

Question: How do you sort a list of versions such as 1.9 and 1.10?
Answer: `sort -V` compares the numbers inside the text, so 1.10 comes after 1.9. A normal sort compares characters and puts 1.10 first.

Question: Why should a script not build JSON with echo and variables?
Answer: A quote, a backslash or a line break in a value breaks the JSON or changes its meaning. `jq -n --arg name "$value" '{name: $name}'` escapes everything correctly.

## find and xargs: acting on many files
`find` selects files by almost any property. `xargs` turns a list into arguments for a command. Together they handle jobs on thousands of files, also with the strangest names.

### Tests

`find START TESTS ACTION` walks through the tree and checks each entry from left to right.

| Test | True for |
|---|---|
| `-name '*.log'`, `-iname` | the name fits the pattern |
| `-path '*/cache/*'` | the whole path fits |
| `-type f`, `d`, `l` | files, directories, links |
| `-size +10M` | larger than 10 MiB |
| `-mtime -7`, `-mmin +60` | changed less than 7 days ago, more than 60 minutes ago |
| `-newer file` | changed later than that file |
| `-empty` | empty files or directories |
| `-user sam`, `-perm -0002` | owner, permission bits |
| `-maxdepth 2`, `-mindepth 1` | limits for the depth, first in the line |

Tests are joined with "and". `-o` means "or", and `!` means "not". Groups need round brackets, which must be hidden from the shell with a backslash:

```bash
cd "$(mktemp -d)" || exit 1
mkdir -p app/cache app/src
touch app/src/a.js app/src/b.ts app/cache/c.js "app/src/my view.js"
find app -type f \( -name '*.js' -o -name '*.ts' \) ! -path '*/cache/*' | sort
echo "---"
find app -name cache -prune -o -type f -print | sort
```

Output:
```text
app/src/a.js
app/src/b.ts
app/src/my view.js
---
app/src/a.js
app/src/b.ts
app/src/my view.js
```

`! -path` still walks through the directory and only hides the results. `-prune` does not enter it at all, which saves much time with folders such as `node_modules`. Read the second command as: if the name is `cache`, cut here, otherwise print files.

### Actions

- `-print` is the default, and `-print0` ends each name with a zero byte.
- `-printf '%s %p\n'` prints size and path (GNU).
- `-delete` deletes. It belongs at the end, after all tests.
- `-exec cmd {} \;` runs the command once for each file.
- `-exec cmd {} +` runs it with as many files as possible at once.

`-exec ... \;` also returns whether the command succeeded, so it works as a test: `find . -name '*.conf' -exec grep -q debug {} \; -print`.

When you need more than one command for each file, start a small shell and pass the names as arguments:

```bash
cd "$(mktemp -d)" || exit 1
touch "a b.txt" c.txt
find . -name '*.txt' -exec sh -c '
  for file do
    mv -- "$file" "${file%.txt}.md"
  done' sh {} +
find . -type f | sort
```

Output:
```text
./a b.md
./c.md
```

The word `sh` after the program fills `$0`, and the names follow as `$1`, `$2` and so on. Never write `{}` **inside** the program text. A file named `$(reboot).txt` would then be code.

### xargs

`xargs` reads words from its input and appends them to a command.

```bash
printf '%s\n' a b c d e | xargs -n 2 echo pair:
printf '%s\n' web db | xargs -I{} echo "check {} now"
printf '' | xargs -r echo "not printed"
```

Output:
```text
pair: a b
pair: c d
pair: e
check web now
check db now
```

- `-n 2` uses at most two words for each call.
- `-I{}` puts each input line where `{}` stands, one call for each.
- `-r` runs nothing when the input is empty. Without it, GNU `xargs` runs the command once with no arguments.
- `-0` splits only at zero bytes. **Use it for file names**, always together with `find -print0`. Without it, `xargs` splits at spaces and even reads quotes.
- `-P 4` runs up to four calls at the same time.

```bash
find photos -name '*.png' -print0 | xargs -0 -P 4 -n 1 optipng -quiet
```

`xargs` ends with status 123 when one of the calls failed, so a script can notice it.

With `-P`, the output of several programs can mix. Let each write to its own file when the output matters.

### Which one: a loop, -exec or xargs?

- Few files and several steps: a `for` loop with a pattern is the easiest to read.
- Many files and one command: `find ... -exec cmd {} +`.
- Work that uses the CPU or waits for the network: `xargs -P`.
- Results that you need in variables: `while IFS= read -r -d '' file; do ...; done < <(find ... -print0)`.

### Exercise

Find all directories named `node_modules` below the current directory, without entering them, and print their number. Then write the command that deletes them.

### Solution

```bash
cd "$(mktemp -d)" || exit 1
mkdir -p one/node_modules/x/node_modules two/node_modules three
find . -type d -name node_modules -prune -print | wc -l
find . -type d -name node_modules -prune -exec rm -rf -- {} +
find . -type d | sort
```

Output:
```text
2
.
./one
./three
./two
```

`-prune` keeps `find` from going into a directory that is found, so the nested one is not counted, and `find` does not complain about directories that vanish while it works.

### Key points

- `find` tests from left to right, `-prune` skips a tree, and `-delete` comes last.
- `-exec ... {} +` passes many names at once, and `\;` starts one process for each.
- Use `-print0` with `xargs -0`, or names with spaces fall apart.
- `xargs -P` runs several calls in parallel, and `-r` avoids a call without arguments.

### Questions

Question: Why should you use `find -print0 | xargs -0`?
Answer: xargs by default splits its input at spaces and line breaks and interprets quotes, and file names may contain all of these. The zero byte cannot appear in a path, so it is a safe separator.

Question: What is the difference between `-exec cmd {} \;` and `-exec cmd {} +`?
Answer: The first starts the command once per file, which is slow, but its result can be used as a test. The second collects many names into one call, so it is much faster for commands that take several files.

Question: How do you exclude a directory from a find search?
Answer: With `-prune`: `find . -name node_modules -prune -o -type f -print`. It does not enter the directory at all. `! -path '*/node_modules/*'` gives the same list but still reads everything inside.

Question: How would you run a command for a thousand files, eight at a time?
Answer: `find . -name '*.png' -print0 | xargs -0 -P 8 -n 1 command`. I would check the status of xargs, which is 123 if any call failed, and give each call its own output file if the output matters.
