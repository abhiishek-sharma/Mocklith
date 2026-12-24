---
title: The basics
level: basic
---

## Paths and the working directory
Your shell is always in one folder, called the working directory. `pwd` prints it and `cd` changes it. An absolute path starts at the root, like `/home/you/notes`, and means the same thing from anywhere. A relative path starts at the working directory, so `notes/today.txt` depends on where you are. A single dot means this folder, two dots mean the parent, and `~` means your home folder. Many "No such file or directory" errors simply mean you ran the command from a different folder than you thought.

```bash
mkdir -p shop/src
touch shop/src/main.txt
cd shop/src
ls
cd ..
ls src/main.txt
```

Output:
```text
main.txt
src/main.txt
```

### Key points

- A relative path is resolved from the working directory, and the scheduler starts the script in a different folder.

### Questions

Question: A script works in your terminal but says a file is missing when a scheduler runs it. How could relative paths explain this?
Answer: A relative path is resolved from the working directory, and the scheduler starts the script in a different folder. Use an absolute path, or change to a known folder at the start of the script.

## Copying, moving and deleting files
`cp` copies, `mv` moves or renames, and `rm` deletes. Copying a folder needs `cp -r`, and deleting one needs `rm -r`. There is no trash folder: what `rm` removes is gone. `cp` and `mv` also replace an existing target without asking, unless you add `-i` or your system sets it for you. The shell expands `*` into matching names before the command runs, so put `echo` or `ls` in front of a pattern to see what it matches before you use that pattern with `rm`.

```bash
mkdir demo && cd demo
touch a.log b.log keep.txt
echo rm *.log
rm *.log
ls
```

Output:
```text
rm a.log b.log
keep.txt
```

### Key points

- The shell replaces the pattern with file names before rm starts, and rm deletes for good.

### Questions

Question: Why is it wise to run echo rm *.log before rm *.log?
Answer: The shell replaces the pattern with file names before rm starts, and rm deletes for good. Echo shows the exact command that would run, so you can catch a wrong pattern in time.

## Pipes and redirection
Every command has three standard streams: input, normal output and error output. A pipe, `|`, sends the normal output of one command into the input of the next, so small tools combine into bigger ones. `>` writes normal output to a file and replaces what was there, while `>>` adds to the end. Error output is separate: `2>` redirects it, and it does not go through a plain pipe. That separation is useful, because error messages do not get mixed into your data.

```bash
printf 'red\nblue\nred\ngreen\nred\n' > colors.txt
sort colors.txt | uniq -c | sort -rn | head -n 1 | awk '{print $2, $1}'
echo "extra" >> colors.txt
wc -l < colors.txt | tr -d ' '
```

Output:
```text
red 3
6
```

### Key points

- A pipe carries only normal output.

### Questions

Question: You pipe a command into grep, but its error messages still appear on the screen. Why?
Answer: A pipe carries only normal output. Errors go to a separate stream that still points at the terminal, so you must redirect that stream if you want to filter or hide it.
