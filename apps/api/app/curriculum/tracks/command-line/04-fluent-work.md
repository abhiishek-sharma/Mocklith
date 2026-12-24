---
title: Fluent daily work
level: advanced
---

## Working on another machine with SSH and tmux
Servers, cloud machines and small computers have no screen for you. You work on them through **SSH**, the secure shell: your terminal is here, and the shell runs there. Everything between the two machines is encrypted.

### Connecting

```bash
ssh deploy@server.example.com
ssh -p 2222 deploy@server.example.com
ssh deploy@server.example.com "df -h /"
```

The first form opens a shell. The second uses another port than 22. The third runs one command and comes back with its output, so you can use it in a pipeline: `ssh server "cat app.log" | grep ERROR` filters on your own machine.

At the first connection SSH shows the **fingerprint** of the server's key and asks whether to go on. Compare it with the one that the administrator gave you. SSH stores the key and warns if it ever changes. Such a warning can mean a rebuilt server, or somebody in between. Ask before you go on.

> Look at your prompt before you type `rm` or `restart`. The most painful mistakes happen in the window of the wrong machine. Give production servers another prompt color.

### Keys in place of passwords

A **key pair** has two files. The private key stays on your computer. The public key goes to each server. The server checks that you own the private one, which is never sent.

```bash
ssh-keygen -t ed25519
ssh-copy-id deploy@server.example.com
cat ~/.ssh/id_ed25519.pub
```

The first command creates the pair. Give the private key a passphrase, so that a stolen file is of no use, and an **agent** on your computer remembers it for the session. The second command adds the public key to the server. The third prints the public key, which you paste into the settings of a Git hosting service. Only the file that ends in `.pub` may ever leave your computer.

### Names and settings

Write each server once into `~/.ssh/config`:

```text
Host shop
    HostName server.example.com
    User deploy
    Port 2222
    IdentityFile ~/.ssh/id_ed25519
```

Now `ssh shop` is enough, and copy commands, Git and your editor understand this name too.

### Moving files

```bash
scp report.pdf shop:/tmp/
scp shop:/var/log/app.log .
rsync -av --delete --dry-run site/ shop:/srv/site/
```

`scp` copies like `cp`, with a `:` after the machine. `rsync` sends only what changed, so it is better for folders and for repeating. `--delete` removes files at the target that do not exist at the source, and `--dry-run` shows what would happen without doing it. In `rsync`, the slash at the end of `site/` means "the content of site", and without it the folder itself is copied.

### A port of the server on your computer

`ssh -L 5433:localhost:5432 shop` makes the server's port 5432 reachable at port 5433 on your computer while the connection lives. You use this to look at a database that is not open to the internet.

### tmux: sessions that survive

When the connection breaks, the programs you started in it end. **tmux** runs on the server and keeps them alive. You only look at it from outside.

1. `tmux new -s work` starts a session with the name `work`.
2. Start your long job in it.
3. Press Ctrl+B, then `d`, to leave. The job goes on.
4. Later, from any computer: `tmux attach -t work`.

All its keys begin with the prefix Ctrl+B:

| After Ctrl+B | Effect |
|---|---|
| `c` | new window |
| `n`, `p`, `0` to `9` | next, previous, or numbered window |
| `%` | split into left and right |
| `"` | split into top and bottom |
| arrow key | go to another part |
| `[` | scroll back, `q` ends it |
| `d` | detach |

`tmux ls` lists sessions. It is also useful on your own computer: one session for each project, with the editor, the server and a shell in three windows.

### Exercise

A database copy on `shop` runs for three hours, and your train has a bad connection. Write the steps so that the copy does not stop, and the command that gets the result `/tmp/shop.dump` to your computer.

### Solution

```bash
ssh shop
tmux new -s dump
pg_dump shop > /tmp/shop.dump
# press Ctrl+B, then d, and close the connection

ssh -t shop tmux attach -t dump
# when it has ended:
scp shop:/tmp/shop.dump .
```

`-t` gives the remote command a real terminal, which `tmux` needs. If the file is large and the line is bad, `rsync --partial` can continue where it stopped.

### Key points

- `ssh user@host` opens a shell there, and with a command at the end it runs just that.
- The private key never leaves your computer, and only the `.pub` file is shared.
- `~/.ssh/config` gives each server a short name.
- Start long jobs inside `tmux`, detach with Ctrl+B and `d`, and attach again later.

### Questions

Question: How does login with an SSH key work, in simple words?
Answer: The server has my public key. At login, my computer proves that it holds the matching private key by signing data of this session, and the server checks the signature with the public key. The private key itself is never sent, so the server cannot lose it.

Question: You must run a two-hour job on a server from an unstable network. How do you do it?
Answer: I start `tmux` on the server, run the job in that session and detach. The job belongs to the server's `tmux` process, so a lost connection does not end it. Later I attach again and read the result.

Question: SSH warns that the host key has changed. What do you do?
Answer: I do not just delete the old entry. I ask whether the server was rebuilt and compare the new fingerprint through another channel. If nobody can explain it, somebody may stand between me and the server.

## Project: a report from a web service
In this lesson you build something that people really build at work: a command that fetches data from a web service, answers a question and runs again next week without thinking. You go from a first try by hand to a script.

### The question

A shop's web service returns orders as JSON. You want the revenue per city for orders that are paid, largest first.

### Step 1: fetch

`curl` sends requests to web addresses.

```bash
curl https://api.example.com/orders
curl -fsS -o orders.json "https://api.example.com/orders?day=2026-03-04"
```

| Option | Meaning |
|---|---|
| `-o file` | write to a file |
| `-f` | fail with an error status when the server answers 400 or higher |
| `-sS` | no progress bar, but show errors |
| `-L` | follow redirects |
| `-i` | also print the headers of the answer |
| `-H "Name: value"` | send a header |
| `-d 'data'` | send data, as a POST request |

Without `-f`, an error page counts as success and ends up in your file. The quotes around the address are needed, because `?` and `&` mean something to the shell.

If the service wants a token, keep it in an environment variable and send `-H "Authorization: Bearer $API_TOKEN"`. Do not write it into the script.

### Step 2: look at the data

Save one answer and work with that file. You do not want to ask the service again for each attempt. Here a small file plays the answer:

```bash
cat > orders.json <<'END'
[
 {"id": 1, "city": "Oslo", "paid": true, "total": 40},
 {"id": 2, "city": "Pune", "paid": false, "total": 90},
 {"id": 3, "city": "Pune", "paid": true, "total": 25},
 {"id": 4, "city": "Oslo", "paid": true, "total": 10}
]
END
jq 'length' orders.json
jq -c '.[0]' orders.json
jq -r '.[] | select(.paid) | "\(.city) \(.total)"' orders.json
```

Output:
```text
4
{"id":1,"city":"Oslo","paid":true,"total":40}
Oslo 40
Pune 25
Oslo 10
```

**jq** is a filter language for JSON. `.` is the whole input, `.[0]` the first element, `.[]` all elements one after another, and `.city` a field. Its own `|` passes values from one step to the next, as in the shell. `select` keeps the values for which the condition is true, and `\( )` puts a value into a text. `-r` prints text without quotes, and `-c` prints one value per line. Never take JSON apart with `grep` or `cut`: the same data can be written with other spaces or in another order.

### Step 3: group and sum

`jq` can do this alone, but once the data is in lines, the tools you know work as well. `awk` reads each line into fields `$1`, `$2` and so on, and runs the code in braces for each line:

```bash
printf 'Oslo 40\nPune 25\nOslo 10\n' |
  awk '{ sum[$1] += $2 } END { for (c in sum) print sum[c], c }' |
  sort -rn
```

Output:
```text
50 Oslo
25 Pune
```

`sum[$1]` is a table with the city as its key. `END` runs after the last line. The order of `for` is not fixed, so the `sort` at the end is needed.

### Step 4: make it a script

What works by hand goes into a file, with checks at the front:

```bash
cat > revenue.sh <<'END'
#!/usr/bin/env bash
set -euo pipefail

file="${1:?usage: revenue.sh orders.json}"
command -v jq > /dev/null || { echo "please install jq" >&2; exit 1; }

jq -r '.[] | select(.paid) | "\(.city) \(.total)"' "$file" |
  awk '{ sum[$1] += $2 } END { for (c in sum) print sum[c], c }' |
  sort -rn
END
echo '[{"city":"Oslo","paid":true,"total":7}]' > small.json
chmod +x revenue.sh
./revenue.sh small.json
./revenue.sh 2>&1 | grep -o "usage: .*"
```

Output:
```text
7 Oslo
usage: revenue.sh orders.json
```

- The first line names the program that runs the file.
- `set -euo pipefail` stops at the first failure, at an unset variable, and when any part of a pipeline fails.
- `${1:?text}` is the first argument, or an error with this text when it is missing.
- Messages go to standard error with `>&2`, so they never mix with the result.

### Step 5: test the edges

What happens with an empty list, with a city that has a space in its name, such as `New Delhi`, or with a broken file? The empty list gives no lines, which is right. The city with a space goes wrong, because `awk` splits at spaces. The repair is a separator that cannot appear in a name, for example a tab: `[.city, .total] | @tsv` in `jq`, and `awk -F'\t'`. Good data questions like this one are a sign of experience.

### Exercise

Change the pipeline so that a city name with a space works. Test it with `New Delhi` and two paid orders of 5 and 6.

### Solution

```bash
cat > o.json <<'END'
[{"city": "New Delhi", "paid": true, "total": 5},
 {"city": "New Delhi", "paid": true, "total": 6}]
END
jq -r '.[] | select(.paid) | [.city, .total] | @tsv' o.json |
  awk -F'\t' '{ sum[$1] += $2 } END { for (c in sum) print sum[c], c }' |
  sort -rn
```

Output:
```text
11 New Delhi
```

`@tsv` writes the list as fields with tabs between them, and `-F'\t'` tells `awk` to split only at tabs.

### Key points

- Build a pipeline one step at a time and look at the result after each step.
- Use `curl -fsS` in scripts, so that an error page counts as a failure.
- Read JSON with `jq`, not with tools for plain lines.
- Test with an empty input, a missing input and a name with a space.

### Questions

Question: Why do you use `curl -f` in a script?
Answer: Without it, `curl` ends with success even if the server answers with a 404 or 500 page, and the script goes on with an error page as data. With `-f` the status shows the failure, and `set -e` can stop the script.

Question: Why is it wrong to read a value out of JSON with `grep` and `cut`?
Answer: JSON does not promise line breaks, spaces or the order of fields. The next version of the service may send the same data on one line, and the command breaks or returns a wrong value. `jq` understands the structure.

Question: How do you turn a command that you typed by hand into something the team can use?
Answer: I put it into a script with a first line for the interpreter, strict options, a check of the arguments and of needed tools, and error messages on standard error. I test it with empty and odd input, write how to call it in the README, and commit it to the repository.
