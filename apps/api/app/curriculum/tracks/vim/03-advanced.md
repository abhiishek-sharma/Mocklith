---
title: In depth
level: advanced
---

## Macros and registers
A macro records keys and plays them back. `qa` starts recording into register a, `q` stops it, `@a` plays it and `20@a` plays it twenty times. A good macro works on any line of the list: begin with `0` so the start is always the same, move with searches and words rather than counts of characters, and end by going to the next line. A macro stops when a command in it fails, such as a search or an `f` with no match. This is useful, because a large count then ends by itself at the last line.

Macros are only text in a register, the same place where yanks go. So you can paste one with `"ap`, fix a wrong key, and yank it back into the register. Recording with the capital letter, `qA`, adds to the end. For a simple text change on many lines, `:s` is easier to read and to repeat.

```text
qa            start recording into register a
0f=lD         go to the = sign, delete the rest of the line after it
j             go down one line
q             stop
10@a          repeat for ten lines
```

### Key points

- It starts from a fixed position, moves by meaning such as a search or a word instead of a number of characters, and ends on the next line.

### Questions

Question: What makes a macro reliable when you play it on fifty different lines?
Answer: It starts from a fixed position, moves by meaning such as a search or a word instead of a number of characters, and ends on the next line. If a step cannot be done, the macro stops instead of damaging text.

## Changing many lines and many files
Commands after the colon take a range. `:s/old/new/` changes one line, `:%s/old/new/gc` changes the whole file and asks each time. `:g/pattern/command` runs a command on each line that matches, so `:g/DEBUG/d` deletes those lines, and `:v` does the same for lines that do not match. With `:normal` you can run normal mode keys on each of those lines.

For a whole project, first collect the places, then act on them. `:vimgrep` or `:grep` fills the quickfix list. `:cnext` steps through it, `:cdo` runs a command on each entry, and `:cfdo` once for each file. With `update` you save only the files that changed. Look at the list before you run a change on all of it, and commit first, because undo works on one buffer at a time. For renaming code symbols, a language server is safer, since these commands see only text.

```vim
:g/DEBUG/d
:g/^import/normal A;
:vimgrep /\<old_name\>/ **/*.py
:copen
:cfdo %s/\<old_name\>/new_name/g | update
```

### Key points

- Fill the quickfix list with a search, then run a substitution for each file in it and save with update.

### Questions

Question: How do you replace a word in every file of a project from inside Vim, and how do you lower the risk?
Answer: Fill the quickfix list with a search, then run a substitution for each file in it and save with update. Check the list first and commit your work before, because undo handles only one buffer at a time and the change is plain text, not meaning.
