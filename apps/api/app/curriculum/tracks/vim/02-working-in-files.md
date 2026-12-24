---
title: Working in files and projects
level: intermediate
---

## Patterns, search and replace
Vim's replace command looks odd at first, `:%s/old/new/g`, but its parts are simple, and you will meet the same form in other tools. The harder part is the pattern language, because Vim's regular expressions differ a little from those in your programming language.

### The substitute command

```vim
:s/red/blue/
:s/red/blue/g
:%s/red/blue/g
:%s/red/blue/gc
:10,20s/red/blue/g
```

- `s/a/b/` replaces the first match **in the current line**.
- The flag `g` means all matches in the line, not only the first.
- `%` in front is a **range**: all lines of the file. `10,20` is a range too.
- The flag `c` asks at each match: `y` yes, `n` no, `a` all the rest, `q` stop.
- `i` ignores case, `I` respects it.

Other useful ranges: `.,$` is from here to the end, `.,+5` this line and the next five, and `'<,'>` the lines of the last visual selection. Vim writes that one for you when you press `:` with a selection.

Any other sign can take the place of the slash. For paths, `:%s#/var/www#/srv/site#g` saves you from writing `\/` everywhere.

### Vim's patterns

In Vim, most special signs need a backslash to be special. `+`, `?`, `(`, `|` and `{` are plain characters without it. So you write `\(` where other languages write `(`. This is tiring, and `\v` at the start of a pattern, called **very magic**, turns it round. Then nearly all signs have the meaning you know.

| Meaning | Default | With `\v` |
|---|---|---|
| one or more digits | `\d\+` | `\v\d+` |
| a or b | `a\\|b` | `\va\|b` |
| group | `\(ab\)` | `\v(ab)` |
| whole word | `\<id\>` | `\v<id>` |
| zero or one | `x\=` | `\vx?` |
| as few as possible | `.\{-}` | `\v.{-}` |

The last two rows are Vim's own forms: `\<` and `\>` for word borders in place of `\b`, and `{-}` for a short match in place of `*?`.

To search for text exactly as it is, begin with `\V`: `/\Vprice[0]`.

### Using what was matched

In the replacement, `&` is the whole match, and `\1`, `\2` are the groups. `\r` makes a new line. In the **pattern**, a line break is `\n`. This difference between the two sides surprises everyone once.

```text
Before:   Smith, Anna
:s/\v(\w+), (\w+)/\2 \1/
After:    Anna Smith

Before:   red,green,blue
:s/,/\r/g
After:    red
          green
          blue

Before:   width 10
:s/\d\+/&px/
After:    width 10px
```

`\u` before a group makes its first letter upper case, and `\U` makes all of it upper case. With `\=` the replacement is computed: `:%s/\d\+/\=submatch(0) * 2/g` doubles each number in the file.

### Search settings that you will want

```vim
:set ignorecase smartcase
:set incsearch hlsearch
```

With the first two, `/total` finds any case, and `/Total` finds only that spelling, because the pattern has a capital letter. The other two show matches while you type and mark them all. `:noh` clears the marks.

In Vim, substitution also respects `ignorecase`. If `:%s/id/key/g` changes `ID` too, that is the reason. Add the flag `I`.

### Work in two steps

First search for the pattern with `/` and look at the marks. When it hits exactly what you want, leave the pattern in `:s` empty, and Vim uses the last search:

```vim
/\v<get(\w+)>
:%s//fetch\1/gc
```

This way you build the pattern while you see its effect. `:%s/pattern//gn` changes nothing and only counts the matches, because of the flag `n`.

> A text replacement does not understand code. To rename a variable `id` in one function of a large file, use a language server's rename, or limit the range and use `<id>` with the flag `c`.

### Exercise

You have lines like `2026-03-04`. Turn all dates in the file into `04.03.2026`, in one command.

### Solution

```vim
:%s/\v(\d{4})-(\d{2})-(\d{2})/\3.\2.\1/g
```

Three groups catch year, month and day, and the replacement writes them in another order. In the replacement, the dot is a plain character. In the pattern it would match any character.

### Key points

- `:%s/old/new/gc` is: whole file, all matches in each line, ask each time.
- `\v` at the start makes patterns look like in other languages.
- `&` is the match and `\1` a group. New lines are `\r` in the replacement and `\n` in the pattern.
- Try the pattern with `/` first, then use `:%s//new/g`.

### Questions

Question: What does `:%s/foo/bar/g` do, part by part?
Answer: The colon starts a command, `%` means all lines, and `s` is substitute. It replaces the pattern `foo` with `bar`, and `g` means every match in a line, not only the first. With an added `c`, Vim asks before each one.

Question: Your pattern `(\d+)` works in Python but not in Vim. Why?
Answer: In Vim's default mode, parentheses and the plus sign are plain characters unless they have a backslash. I write `\(\d\+\)`, or start the pattern with `\v`, and then `\v(\d+)` works as expected.

Question: How do you replace only in one function and not in the whole file?
Answer: I select the function, for example with `vi{` or `vip`, press `:` and Vim fills in the range `'<,'>`. Then I type the substitution. Line numbers as a range, such as `:40,72s/a/b/g`, do the same.

## Visual mode, blocks and indentation
Sometimes you want to see what will be changed before you change it. **Visual mode** selects first and acts second. One of its three forms, the block, does something few editors did for a long time: it edits a column.

### Three ways to select

| Key | Selects |
|---|---|
| `v` | characters |
| `V` | whole lines |
| Ctrl+V | a block, with rows and columns |

Move with any motion, and the selection grows. `o` jumps to its other end, so that you can change that side. An operator then acts on the selection: `d`, `c`, `y`, `>`, `=`, `gU` and so on. `gv` selects the last selection again.

Text objects work here too. `vip` selects a paragraph, `vi{` the content of the braces, and pressing `i{` again takes the next larger pair. On Windows, some terminals use Ctrl+V for pasting. Then use Ctrl+Q for the block.

### Visual or operator?

`viwd` and `diw` do the same. Prefer the operator with its object when you know what you want: it is shorter, and the dot repeats it by meaning. After a visual change, the dot repeats it on **the same amount** of text, so many characters or lines, whatever is there. Use visual mode when the area has no name, or when you want to check it with your eyes.

### Editing a column

You want to put `//` in front of five lines, or the word `const` before some names:

```text
Ctrl+V        start the block on the first line
4j            go down four lines
I// Esc       insert before the block, on all lines
```

While you type, you see the text only on the first line. After Esc, it appears on all of them. The keys in a block:

| Key | Effect |
|---|---|
| `I` | insert before the block |
| `A` | append after it |
| `c` | replace the block |
| `d` | delete it |
| `r` and a character | fill the block with it |
| `$` and then `A` | append at the end of each line, even with different lengths |

An example of a table in which a column has to go:

```text
Before        Ctrl+V on the b, 2j, 2l, d
a bb x        a x
a bb y        a y
a bb z        a z
```

The block here is three characters wide, `bb` and a space, and three lines high.

### Numbering

Put the cursor on the number of a list where every line starts with `0.`, select the column of zeros with Ctrl+V, and press `g` and then Ctrl+A. The first line becomes 1, the second 2, and so on. Plain Ctrl+A would add 1 to every line.

### Indentation

`>>` moves a line to the right, `>ip` a paragraph, and `>` in visual mode moves the selection. The width comes from three settings:

```vim
:set expandtab        " the Tab key writes spaces
:set shiftwidth=4     " width of one step of indentation
:set softtabstop=4    " what Tab and Backspace count as
```

`tabstop` is another thing. It says how wide a real tab character is shown. Leave it at 8, or set it to what your team's files expect. In Makefiles and Go code, tabs must stay tabs, so use `noexpandtab` there.

`=` indents by the rules of the file type: `=ip` for a paragraph, and `gg=G` for the whole file. For real formatting use the formatter of your language, for example by filtering the buffer through it, which the next chapter shows.

After pasting code at the wrong depth, `]p` in place of `p` puts whole lines with the indentation of the current line. And `gi` puts you back into insert mode where you last typed.

### Exercise

Turn the first list into the second, with two block operations.

```text
name          const name = null;
age           const age = null;
city          const city = null;
```

### Solution

```text
gg0  Ctrl+V  G  Iconst Space Esc      put "const " before each line
gg   Ctrl+V  G  $  A = null; Esc      append at each line end
```

The `$` is important in the second step. It makes the block reach the end of every line, although they have different lengths. Without it, the text would go into the same column everywhere. In the first step, move only up and down in the block, so that it stays at the first column.

### Key points

- `v` selects characters, `V` lines and Ctrl+V a block.
- In a block, `I` and `A` type on all lines after Esc, and `$A` reaches different line ends.
- Prefer operator and text object when the area has a name, because the dot repeats them better.
- `shiftwidth` and `expandtab` control indentation, and `gg=G` indents a whole file.

### Questions

Question: How do you comment out ten lines in Vim without a plugin?
Answer: With the cursor at the start of the first line, Ctrl+V, `9j`, `I`, then the comment sign and Esc. To remove it, select the column of signs with Ctrl+V and press `d`. A substitution on a range, such as `:.,+9s/^/# /`, also works.

Question: Why do experienced users often avoid visual mode for simple changes?
Answer: An operator with a text object, like `daw`, needs fewer keys, and the dot repeats its meaning on the next word, whatever its length. After a visual change, the dot applies to the same number of characters. Visual mode is better when the area has no name.

Question: What is the difference between `tabstop` and `shiftwidth`?
Answer: `tabstop` is how many columns a real tab character takes on the screen. `shiftwidth` is how far `>>`, `=` and automatic indentation move a line. With `expandtab`, the indentation is written as spaces.

## Registers, clipboard and marks
You copy a name, delete the old one, press `p`, and the deleted text comes back. Every Vim user meets this in the first week. The answer is registers: Vim has not one clipboard but many, and you can choose.

### Registers

A **register** is a named place for text. A quote and a letter before a command choose it: `"ayy` yanks the line into register `a`, and `"ap` puts it.

| Register | Holds |
|---|---|
| `""` | the last text that was yanked or deleted, used when you name none |
| `"0` | the last **yank**, never a delete |
| `"1` to `"9` | the last large deletes, newest first |
| `"a` to `"z` | what you put there |
| `"_` | nothing: a black hole |
| `"+`, `"*` | the clipboard of the system |
| `"/`, `":`, `".` | last search, last command, last typed text |

`:reg` shows them all. Now the problem from the beginning has three answers:

1. Yank the name with `yiw`, go to the other place, `diw`, and then `"0P`, or `"0p` if the word was the last one in its line. Register 0 still holds the yank.
2. Delete into the black hole: `"_diw`, and then `P` or `p`.
3. In visual mode, select the old word and press `p`. It replaces the selection. In newer versions `P` in visual mode does the same and leaves your registers unchanged.

A capital letter **adds** to a register. `"Ayy` appends the line to `a`, so you can collect lines from many places and put them all at once.

### The system clipboard

`"+y` copies to the clipboard of your computer, and `"+p` puts from it. Whether this works depends on how Vim was built. `vim --version` lists `+clipboard` or `-clipboard`. Neovim uses a helper program such as `xclip`, `wl-copy`, `pbcopy` or `win32yank`, and `:checkhealth` tells you if one is missing.

`:set clipboard=unnamedplus` makes every yank and delete use the system clipboard (on a Mac with Vim, `unnamed` does it). That feels natural, but then each small delete also replaces what you copied in another program.

On a server through SSH, Vim cannot reach the clipboard of your laptop directly. Select with the terminal's own mouse selection, usually with Shift held down, or use a terminal and a setup that support copying through the terminal itself.

### In insert mode and on the command line

Ctrl+R followed by a register name inserts its content where you type:

```text
Ctrl+R 0         the last yank
Ctrl+R +         the clipboard
Ctrl+R =         asks for an expression and inserts its result
Ctrl+R Ctrl+W    on the command line: the word under the cursor
```

So you can type `ciw`, then Ctrl+R and `0`, then Esc, to replace a word by the last yank. The dot repeats this complete change on the next word, which `"0P` after a delete would not do as cleanly. With `:%s/` and then Ctrl+R Ctrl+W, you do not have to type a long name again.

### Marks

A **mark** is a bookmark. `ma` sets mark `a` at the cursor.

| Keys | Go to |
|---|---|
| backtick, then `a` | the exact position of mark `a` |
| `'a` | the start of its line |
| backtick, then `A` | a capital mark, which also remembers the file |
| backtick, then `.` | the last change |
| backtick, then `"` | where you were when you last closed this file |
| backtick, then `[` or `]` | start or end of the last changed or yanked text |

A mark is also a motion. `d'a` deletes all lines from here to the line with mark `a`. This is practical for long areas: set a mark at the start, go to the end by any means, and type `y'a`.

`:marks` lists them. Small letters belong to one file, and capital letters are for the whole system, so `mV` in your settings file lets you jump there from anywhere.

### Exercise

You have two lines. Replace `old` in both assignments by the text `total_price`, which stands in the first line. Yank it only once.

```text
total_price = 10
a = old
b = old
```

### Solution

```text
yiw               on total_price
j $               on the first "old"
ciw Ctrl+R 0 Esc  replaced from register 0
j $ .             the dot does the second one
```

`ciw` deletes `old` into the default register, but register 0 still holds the yank. The dot repeats the change, including the inserted text.

### Key points

- Deletes overwrite the default register, but `"0` keeps the last yank.
- `"_d` deletes without saving, and `"+` is the system clipboard.
- Ctrl+R and a register name insert its text while you type.
- `ma` sets a mark, a backtick and `a` returns to it, and marks work as motions.

### Questions

Question: You copy a word, delete another word and paste, but you get the deleted word. Why, and what do you do?
Answer: A delete also stores its text in the default register, which replaced my copy. The last yank is still in register 0, so I put it with `"0p`. I could also have deleted into the black hole register with `"_d`.

Question: Copying from Vim into the browser does not work on your Linux machine. What do you check?
Answer: Whether Vim was built with `+clipboard`, which `vim --version` shows. If not, I install a package that has it. In Neovim I run `:checkhealth` to see whether a clipboard program is found. Then `"+y` copies to the system.

Question: What are marks good for if you have search?
Answer: They remember an exact place that has no good text to search for, such as where I was reading. They also act as motions, so I can mark the start of a long area, go to its end and delete or yank everything between. Capital marks jump between files.

## Buffers, windows, tabs and finding files
A project has hundreds of files, and you work in five of them. Vim's three words for this, buffer, window and tab, do not mean what they mean elsewhere. When you treat them as Vim does, switching files takes one second.

### The three words

- A **buffer** is a file loaded into memory. It exists whether you see it or not.
- A **window** is a view on a buffer. Two windows can show two places of the same buffer.
- A **tab page** is a set of windows, a layout. It is not a file.

People who come from other editors open one tab for each file and fight with Vim. Use buffers for files, windows for looking at two things at once, and tab pages seldom, for a separate task.

### Buffers

```vim
:e src/order.py
:ls
:b ord
:bn
:bd
```

`:e` opens a file, `:ls` lists the buffers with their numbers, and `:b` goes to one by its number or by **any part** of its name. Tab completes the name. `:bn` is the next one, and `:bd` removes one from the list. Ctrl+^ (on many keyboards Ctrl+6) switches between the last two files, for example the code and its test.

If Vim refuses to leave a changed buffer with `No write since last change`, save it, or put `set hidden` into your settings. Then changed buffers stay in the background. Neovim does this by default. `:wa` saves all, and `:qa` closes all.

### Windows

| Command | Effect |
|---|---|
| `:sp file`, `:vs file` | split horizontally, vertically |
| Ctrl+W `h` `j` `k` `l` | go to the window in this direction |
| Ctrl+W `w` | go to the next window |
| Ctrl+W `=` | make them equal in size |
| Ctrl+W `o` | close all others |
| Ctrl+W `c` or `:q` | close this one |

Closing a window leaves the buffer loaded. `:vs` without a name shows the same file twice, so you can read the start of a long file while you change its end.

### Tab pages

`:tabnew` opens one, `gt` and `gT` go to the next and the previous, and `:tabclose` closes it. Ctrl+W `T` moves the current window to a tab page of its own.

### Finding files

You do not need a plugin for a middle-sized project:

```vim
:set path+=**
:set wildmenu
:find order.py
:find *cart*
```

`path` lists where `:find` looks, and `**` means all folders below the current one. With `wildmenu`, Tab shows the matches in a line. In a folder with tens of thousands of files, such as one with `node_modules`, this is slow. Then a fuzzy finder plugin, which a later lesson covers, is the better tool.

`:Ex` opens a simple file browser, called netrw, in the folder of the current file. In it, Enter opens, `-` goes up, `%` creates a file, `d` a folder, `R` renames and `D` deletes.

### The working directory

Vim starts with the folder of the shell, and `:pwd` shows it. Start Vim in the top folder of the project, `vim .` or `vim src/order.py`, and all relative names will work. `%` stands for the current file in commands, and `%:h` for its folder. So `:e %:h/test_order.py` opens a neighbor.

### Sessions

`:mksession! work.vim` writes the open files, windows and positions into a file, and `vim -S work.vim` brings them back tomorrow. An easier way for many people is to keep Vim open inside `tmux`, or to pause it with Ctrl+Z, use the shell, and return with `fg`.

### Exercise

In a project of yours, do this without the mouse: open a source file, show its test beside it on the right, go to the test, make a small change, save, return to the source file, close the test window, and jump back to the test in the same window.

### Solution

```text
:e src/cart.py Enter
:set splitright Enter
:vs tests/test_cart.py Enter       the cursor is in the new window
A comment Esc  :w Enter
Ctrl+W h                           back to the left
Ctrl+W l  :q Enter                 close the right window
:b test_c Tab Enter                the buffer is still loaded
```

`splitright` puts new windows on the right. By default they open on the left. After closing the window, `:ls` still shows the test, because the buffer lives on.

### Key points

- A buffer is a loaded file, a window is a view on it, and a tab page is a layout of windows.
- `:b` with part of a name switches files, and Ctrl+^ goes back and forth between two.
- `set hidden` allows changed buffers in the background.
- `:find` with `path+=**` opens files by name without a plugin.

### Questions

Question: What is the difference between a buffer and a window in Vim?
Answer: A buffer is the text of a file in memory, and a window is a view that shows a buffer. Several windows can show the same buffer, and closing a window leaves the buffer loaded.

Question: A colleague opens a tab page for every file and complains that Vim is clumsy. What do you suggest?
Answer: To use buffers for files, since `:b` with a part of the name reaches any of them, and to use splits for comparing. Tab pages hold layouts, for example one for code and one for a set of logs. With `set hidden` they can switch without saving each time.

Question: How do you work on two distant parts of the same file?
Answer: I split the window with `:sp` or `:vs`. Both windows show the same buffer at different positions, and a change in one appears in the other at once. Ctrl+W with a direction moves between them.
