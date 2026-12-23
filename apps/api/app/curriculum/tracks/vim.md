---
title: Vim
group: tools
summary: Edit text quickly by combining small commands, on any server or laptop.
aliases: Neovim, vi editor, gvim, nvim
---

# Basic

## Modes, and how to get out
Vim has modes, so the same key does different things. You start in normal mode, where keys are commands: `h`, `j`, `k`, `l` move left, down, up and right. Press `i` to enter insert mode, where keys type text, and press Esc to go back. A colon opens the command line at the bottom, where `:w` saves, `:q` quits, `:wq` does both and `:q!` quits and throws your changes away. The reason for modes is that most editing is moving and changing, not typing new text, so whole keys are free for that. If strange things happen when you type, you are probably in normal mode. Press Esc, then `u` to undo.

```text
i        insert before the cursor
Esc      back to normal mode
u        undo          Ctrl-r   redo
:w       save          :q       quit
:wq      save and quit :q!      quit, drop changes
```

Question: Why does Vim have a normal mode that is separate from typing text?
Answer: Most of the work in an editor is moving around and changing existing text. In normal mode every plain key can be a command for that, so you need few key combinations and little mouse use.

## Moving by words, lines and searches
Holding an arrow key is the slow way. `w` jumps to the next word and `b` back one, `0` and `$` go to the start and end of the line, `gg` and `G` to the first and last line, and `42G` to line 42. `f,` jumps to the next comma on the line. For longer distances, search: type `/total` and Enter, then `n` for the next match and `N` for the previous one. `*` searches for the word under the cursor. Ctrl-o returns to where you were before a jump. Learn two or three of these at a time. Trying to learn the whole list in one day is why many people give up.

```text
w b e     next word, back a word, end of word
0 $       start and end of line
gg G      first and last line
f,        next comma on this line
/total    search, then n and N
Ctrl-o    back to the place before the last jump
```

Question: You are at the top of a long file and need the place where a variable named total is used. What is a quick way in Vim?
Answer: Type a slash, the word total and Enter to jump to the first match, then press n for the next ones. Ctrl-o brings you back to where you started.

# Intermediate

## Operators, motions and text objects
Vim commands combine like words in a sentence. An operator says what to do: `d` deletes, `c` changes, `y` copies. A motion says how far: `dw` deletes to the next word, and `d$` to the end of the line. A text object names a whole unit around the cursor: `iw` is the word, `i"` is the text inside quotes and `ap` is the paragraph with the empty line after it. So `ci"` replaces the text inside the quotes, wherever the cursor is in them. The dot key repeats the last change, so make a change that is easy to repeat. Prefer `ciw`, a move and then the dot over fixing each word by hand. Deleting also puts the text in a register, so a delete can replace what you copied before. Your last yank is still in register 0.

```text
ciw     change the word under the cursor
di(     delete inside the parentheses
yap     copy the paragraph
dt,     delete up to the next comma
.       repeat the last change
"0p     paste the last text you yanked
```

Question: You copy a word, delete another word and paste, but get the deleted word. Why, and what do you do?
Answer: Deleting also stores its text in the default register, which replaced your copy. The last yank is kept in register 0, so paste with that register.

## Buffers, windows and tabs
A buffer is a file loaded in memory. A window is a view on a buffer, and a tab page is a layout of windows. So one file can be shown in two windows, and closing a window does not remove the buffer. `:e file` opens a file, `:ls` lists the buffers, and `:b name` switches by part of a name. `:vsplit` shows two windows side by side, and Ctrl-w followed by a direction key moves between them. Many people come from other editors and open one tab for each file. That works against Vim, where tabs are meant for arranging windows. Use buffers for files and splits to compare. If Vim refuses to leave a changed buffer, save it, or set `hidden` to keep changed buffers in the background.

```vim
:edit src/order.py
:ls
:b order
:vsplit src/cart.py
:set hidden
```

Question: What is the difference between a buffer and a window in Vim?
Answer: A buffer is the loaded text of a file, and a window is a view that shows a buffer. Several windows can show the same buffer, and closing a window leaves the buffer in memory.

# Advanced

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

Question: How do you replace a word in every file of a project from inside Vim, and how do you lower the risk?
Answer: Fill the quickfix list with a search, then run a substitution for each file in it and save with update. Check the list first and commit your work before, because undo handles only one buffer at a time and the change is plain text, not meaning.
