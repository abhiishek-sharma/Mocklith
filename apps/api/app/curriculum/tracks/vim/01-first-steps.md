---
title: First steps
level: basic
---

## Modes, opening, saving and quitting
You open a file on a server, start typing, and the text jumps around or disappears. Vim is not broken. It has **modes**, and the same key does different things in each. Once this idea is clear, the rest is learning words.

### Why Vim has modes

Watch yourself edit code for five minutes. You type new text for perhaps one of them. In the others you move, delete, change a word, copy a line and read. Most editors give plain keys to typing and squeeze everything else into Ctrl, Alt and the mouse. Vim gives all plain keys to moving and changing, and you ask for typing when you need it.

| Mode | For | How to enter | How to leave |
|---|---|---|---|
| normal | moving and changing | Vim starts here | choose another mode |
| insert | typing text | `i` | Esc |
| visual | selecting text | `v` | Esc |
| command line | saving, searching, settings | `:` | Enter or Esc |

Esc always brings you back to normal mode. If you do not know where you are, press Esc twice. The bottom line shows `-- INSERT --` when you are typing.

### Vim, Neovim and vi

**vi** is the old editor that is part of every Unix-like system. **Vim** is its improved successor. **Neovim** is a newer project that grew out of Vim, with settings in the Lua language and built-in support for language tools. The keys in this course work in both Vim and Neovim. Where they differ, the lesson says so.

On macOS and most Linux systems, `vim` or at least a small `vi` is there. Otherwise install it with the package manager. On Windows, `winget install vim.vim` works, or use it inside WSL.

### Your first file

1. Type `vim notes.txt` in a terminal. A new file is empty, and the `~` signs mark lines that do not exist.
2. Press `i`. The bottom shows `-- INSERT --`.
3. Type two lines of text.
4. Press Esc.
5. Type `:w` and press Enter. The file is saved.
6. Type `:q` and press Enter. Vim closes.

| Command | Effect |
|---|---|
| `:w` | save |
| `:q` | quit, refused if there are unsaved changes |
| `:wq` or `ZZ` | save and quit |
| `:q!` or `ZQ` | quit and throw changes away |
| `:e other.txt` | open another file |
| `:w new.txt` | save a copy under another name |
| `:help word` | open the built-in help |

The `!` means "I mean it" in many commands. `ZZ` and `ZQ` are typed in normal mode without a colon.

### When something strange happens

- Text does something odd when you type: you are in normal mode, and your letters were commands. Press Esc, then `u` several times to undo, then `i` to type.
- Keys do nothing, and the bottom shows `recording @q`: you pressed `q` by accident and Vim records your keys. Press `q` again.
- A small window with old commands opened: you typed `q:` in place of `:q`. Type `:q` and Enter.
- The screen is frozen: you pressed Ctrl+S, which stops the output in some terminals. Press Ctrl+Q.
- Everything is in capitals or moves far: check Caps Lock. `j` moves down, `J` joins lines.

### Learn it with the built-in course

Type `vimtutor` in a terminal, or `:Tutor` in Neovim. It is a text file that you edit while you read it, and it takes about 30 minutes. Do it once today and once more tomorrow. This course then explains what is behind it and goes much further.

> Do not try to move your whole work into Vim in one day. Edit commit messages and notes in it for a week. When you no longer think about Esc, open code.

### Exercise

Create `shop.txt` with the lines `milk` and `bread`. Save, quit, open it again, add `tea` as a third line, and leave **without** saving. Check with `cat shop.txt` that `tea` is not there. Then do it again and save.

### Solution

```text
vim shop.txt
i  milk  Enter  bread  Esc  :wq Enter

vim shop.txt
G  o  tea  Esc  :q! Enter

vim shop.txt
G  o  tea  Esc  :wq Enter
```

`G` goes to the last line, and `o` opens a new line below and starts insert mode. Without `!`, Vim would refuse to quit and say that there is no write since the last change.

### Key points

- Normal mode is for moving and changing, and insert mode is only for typing.
- Esc always leads back to normal mode, and `u` undoes.
- `:w` saves, `:q` quits, `:wq` does both, and `:q!` drops the changes.
- `vimtutor` is a hands-on start that comes with Vim.

### Questions

Question: Why does Vim have a normal mode that is separate from typing text?
Answer: Most of the work in an editor is moving and changing existing text. In normal mode each plain key can be a command for that, so there is little need for key combinations or the mouse, and commands can be combined.

Question: Somebody is stuck in Vim on a server after `git commit`. What do you tell them?
Answer: Press Esc, then type `:wq` and Enter to save the message and finish, or `:cq` and Enter to leave with an error, which makes Git cancel the commit. To avoid it, they can set another editor with `git config --global core.editor nano`.

Question: What is the difference between Vim and Neovim?
Answer: Neovim started from Vim's code and keeps the same way of editing. It can be configured in Lua, has a built-in client for language servers and other sensible defaults. The keys and commands of daily editing are the same, so skill in one carries over.

## Moving around quickly
Holding an arrow key is the slowest way to go anywhere. Vim has a key for each natural distance: a character, a word, a line, a paragraph, a file. You choose the largest step that lands near your goal.

### Small steps

`h`, `j`, `k` and `l` go left, down, up and right. They lie under your right hand, so you do not have to move it to the arrow keys. Arrow keys work too, and nobody forbids them.

| Keys | Move |
|---|---|
| `w`, `b` | to the next word, back a word |
| `e` | to the end of the word |
| `W`, `B`, `E` | the same, but only spaces separate words |
| `0`, `^` | start of the line, first character that is not a space |
| `$` | end of the line |
| `f,` and `t,` | onto the next comma in the line, and just before it |
| `;` and `,` | repeat the last `f` or `t`, forward and backward |

For `w`, a word is a group of letters, digits and underscores, or a group of other signs. In `user.name`, `w` stops at `user`, `.` and `name`, while `W` jumps over all of it.

A number in front repeats a move: `3w` goes three words on, and `5j` goes five lines down.

### Large steps

| Keys | Move |
|---|---|
| `gg`, `G` | first line, last line |
| `42G` or `:42` | line 42 |
| Ctrl+D, Ctrl+U | half a screen down, up |
| Ctrl+F, Ctrl+B | a full screen forward, back |
| `{`, `}` | to the previous or next empty line |
| `%` | to the matching bracket |
| `H`, `M`, `L` | top, middle, bottom of the screen |
| `zz` | keep the cursor, move its line to the middle of the screen |

`%` is worth knowing in code: put the cursor on a `{` and it jumps to the `}` that closes it. If it goes to a place you did not expect, a bracket is missing.

### Search is a move

The fastest way to a place you can see or remember is to search for it.

```text
/total     go to the next "total"
?total     go to the previous one
n  N       next match, and the opposite direction
*  #       next and previous match of the word under the cursor
:noh       switch off the highlighting until the next search
```

Three or four letters are normally enough. `*` is great for reading code: put the cursor on a variable and jump through all its uses. It matches whole words, so `count` does not find `counter`.

### Going back

Vim remembers where you were before each **jump**, which means a large move such as a search, `G` or `%`.

- Ctrl+O goes back to older places, and Ctrl+I goes forward again. This also works across files.
- Two backticks go to the place before the last jump.
- `g;` goes to the last place where you **changed** something.
- `gd` goes to the local definition of the word under the cursor. It is a simple text search, so a language tool does this better.
- `gf` opens the file whose name is under the cursor.

So you can look something up at the top of the file with `gg` and return with Ctrl+O, without remembering a line number.

### How to choose

Look at the target first, not at the cursor. Ask: is it in this line? Use `f` or `w`. Is it on the screen? Use `/` and a few letters, or the line number. Is it elsewhere? Search, or go to the definition. If you press the same key more than three times, there is a better one.

> Switch on `:set number relativenumber`. The current line shows its real number and the others show their distance, so you can read "8 lines up" and type `8k`.

### Exercise

Take any source file of at least 100 lines. Go to line 50, find the next `return`, go to the end of that line, jump to the first line, and come back to the end of the `return` line.

### Solution

```text
50G  /return Enter  $  gg  Ctrl+O
```

`$` is not a jump, so it is not stored. But `gg` is a jump and stores the place where you stood, with its column, before it moves. So Ctrl+O returns to the end of that line.

### Key points

- Choose the largest step that ends near the target: `w`, `f`, `}`, Ctrl+D, search, line number.
- `/text`, then `n` and `N`, is the everyday long move, and `*` searches the word under the cursor.
- Ctrl+O returns to the place before a jump.
- Repeating one key many times is a sign that a better move exists.

### Questions

Question: You are at the top of a long file and need the place where a variable named `total` is used. What is a quick way?
Answer: Type `/total` and Enter, and then `n` for further matches. If the cursor is already on the name somewhere, `*` searches it as a whole word. Ctrl+O brings me back afterwards.

Question: What is the difference between `w` and `W`?
Answer: `w` stops at the border between letters and other signs, so `user.name` has three stops. `W` treats everything between spaces as one word. I use `W` for paths and web addresses, and `w` for names in code.

Question: What does Ctrl+O do in normal mode?
Answer: It goes back to the previous entry of the jump list, which stores the position before large moves such as searches, `G` or opening another file. Ctrl+I goes forward again. This lets me look something up and return at once.

## Inserting, deleting, copying and undoing
You can move. Now you change text. Vim has several ways into insert mode, because each saves a move.

### Ways to start typing

| Key | Where typing starts |
|---|---|
| `i`, `a` | before the cursor, after the cursor |
| `I`, `A` | at the first character of the line, at its end |
| `o`, `O` | on a new line below, above |
| `s`, `S` | delete a character, or the line's text, and type |
| `C` | delete to the end of the line and type |

`A` is one of the most used keys: go to a line anywhere and press `A;` followed by Esc to add a semicolon at its end. `o` is the usual way to start a new line of code.

### Small changes without insert mode

| Key | Effect |
|---|---|
| `x` | delete the character under the cursor |
| `r` and a character | replace one character |
| `~` | switch between upper and lower case |
| `J` | join the next line to this one |
| `dd` | delete the line |
| `D` | delete to the end of the line |
| `>>`, `<<` | indent the line more or less |
| Ctrl+A, Ctrl+X | add 1 to, or subtract 1 from, the next number in the line |

Numbers work here too: `3dd` deletes three lines, `10x` ten characters, and `5` followed by Ctrl+A adds five.

### Copy and paste

In Vim, copying is called **yanking**, and the key is `y`. `yy` yanks a line, and `p` puts it after the cursor, while `P` puts it before.

**Every delete also keeps the text.** So `dd` and then `p` moves a line: it is a cut. Two small combinations that everybody uses:

```text
ddp      swap this line with the next one
xp       swap two characters, so "teh" becomes "the"
yyp      copy the line
```

Whole lines are put above or below the current line. Parts of a line are put inside it. Vim remembers which kind it was.

The surprise comes when you yank a word, delete another, and press `p`: you get the **deleted** one, because it is newer. The lesson about registers shows several ways around it. The shortest is `"0p`, which always puts the last yank.

### Undo and repeat

`u` undoes, and Ctrl+R does it again. One undo takes back one **change**, and everything from entering insert mode until Esc is a single change. So write in small portions: press Esc after a sentence or a statement, and undo stays precise.

The **dot** `.` repeats the last change at the place where the cursor is now. This key is the heart of fast editing in Vim:

```text
A;  Esc        add a semicolon at the end of the line
j.             next line, do the same
j.             and again
```

Think of an edit as "one move, one change". If the change is complete in itself, you can repeat it with `.` and only have to move.

### In insert mode

Some keys help while you type: Ctrl+W deletes the word before the cursor, Ctrl+U deletes what you typed in this line, and Ctrl+N completes a word from the text that is already in the open files. Ctrl+O runs one normal mode command and returns to typing.

> Do not walk around with arrow keys in insert mode. Press Esc, move, and insert again. It feels slower for two days, and each arrow key also breaks the change into two for undo and for the dot.

### Pasting from outside

In a terminal, pasting with the terminal's own shortcut while you are in insert mode can add strange indentation in older setups, because Vim thinks that you type. Modern Vim and terminals recognize a paste. If yours does not, use `:set paste` before and `:set nopaste` after.

### Exercise

Type these lines. Then change them into the result, and use `.` at least once.

```text
let a = 1
let b = 2
let c = 3
```

Result: each line ends in `;`, and the line with `c` is first.

### Solution

```text
gg A; Esc      first line gets its semicolon
j. j.          the other two lines
dd             cut the line with c (the cursor is on it)
ggP            put it above the first line
```

`P` puts a whole line above the current one. With `p`, it would become the second line.

### Key points

- `i`, `a`, `I`, `A`, `o` and `O` start typing at six useful places.
- `d` and `x` keep what they delete, so `dd` and `p` move a line.
- One stay in insert mode is one change for undo and for the dot.
- `.` repeats the last change, and good edits are made so that they can be repeated.

### Questions

Question: What does the dot command do, and why do people value it so much?
Answer: It repeats the last change at the cursor. If I make a change that is complete in itself, such as `A;` or `cw`, I can apply it again anywhere with one key. Many small edits become a move and a dot.

Question: You typed a long paragraph without leaving insert mode, and `u` removes all of it. Why?
Answer: Vim treats everything between entering insert mode and Esc as a single change. Leaving insert mode more often gives smaller steps for undo. Ctrl+R brings the text back.

Question: How do you move a line three lines down in Vim?
Answer: `dd` cuts it, `2j` goes to the right place and `p` puts it below the current line. The command `:m +3` does the same in one step.

## Operators, motions and text objects
This is the lesson in which Vim stops being a list of keys and becomes a language. You learn a few verbs and a few nouns, and they combine freely. Ten verbs and thirty nouns are three hundred commands that you never have to memorize.

### Verb and noun

An **operator** says what to do. A **motion** says how far. You type the operator and then the motion.

| Operator | Does |
|---|---|
| `d` | delete |
| `c` | change: delete and start typing |
| `y` | yank |
| `>` , `<` | indent more, less |
| `=` | indent by the rules of the language |
| `gu`, `gU` | lower case, upper case |
| `gq` | wrap text to the line width |

All motions that you know fit behind them: `dw` deletes to the next word, `d$` to the end of the line, `dG` to the end of the file, `y}` yanks to the next empty line, `ct,` changes up to the next comma, `d/end` followed by Enter deletes up to the next "end". An operator typed twice works on the whole line: `dd`, `yy`, `cc`, `>>`, `==`.

Counts work with both: `d3w` deletes three words.

### Text objects

A motion starts at the cursor. Often you want the whole **thing** that the cursor is in. A **text object** names it. `i` means "inner", the thing itself, and `a` means "a", the thing with what surrounds it.

| Object | Inner | With surroundings |
|---|---|---|
| word | `iw` | `aw`, with a space |
| text in quotes | `i"`, `i'` | `a"`, with the quotes |
| parentheses | `i(` or `ib` | `a(` |
| braces | `i{` or `iB` | `a{` |
| brackets, tags | `i[`, `it` | `a[`, `at` |
| sentence, paragraph | `is`, `ip` | `as`, `ap` |

The cursor may be **anywhere** inside the thing. That is the large advantage: you do not have to move to its start first.

```text
Before:  print("hello world", end="")      cursor on the w
ci"      print("", end="")                 now type the new text
di(      print()                           from the original line
da"      print(, end="")                   from the original line
```

A good order to learn them: `ciw` first, then `ci"` and `ci(`, then `dap` and `yip`. With these you handle most changes in code.

### The motion decides what is included

Some motions include the last character, and some do not. `dw` stops before the next word, so the space after the word goes too. `de` deletes to the end of the word and leaves the space. `dt,` leaves the comma, and `df,` takes it with it. If a result is one character off, look here.

There is one exception made for convenience: `cw` acts like `ce`, so the space after the word stays.

### Built for the dot

A text object makes changes that repeat well. Compare two ways to replace `foo` by `bar` in three places:

- Move to the start of `foo`, press `xxx`, press `ibar`, and Esc. The dot repeats only the last part, the typing.
- Press `ciw`, type `bar`, and Esc. Now the dot does the whole thing, wherever the cursor is in the word. Go to the next place with `n` or `*` and press `.` again.

There is an even shorter way for matches of a search. After `/foo`, the object `gn` means "the next match". `cgn`, then `bar`, then Esc changes one, and each `.` finds and changes the next. With `n` you skip one.

### Reading unknown commands

When you see a command such as `gUiw`, take it apart: `gU` is "make upper case", and `iw` is "this word". `>i{` indents the content of the braces, and `=ap` indents the paragraph by the rules of the language. This is also how to remember them. Say it in words while you type: "change inside quotes".

> `:help text-objects` and `:help operator` list everything. In the help, Ctrl+] on a word follows it, and Ctrl+O goes back.

### Exercise

Start from this line, with the cursor on the first `a` of `apple`. Write the shortest command for each task, each from the original line.

```text
total = add(apple, banana) # old note
```

1. Replace everything between the parentheses by `x`. 2. Delete the comment with its space before it. 3. Make `apple` upper case.

### Solution

```text
1.  ci(x Esc        total = add(x) # old note
2.  f)lD            total = add(apple, banana)
3.  gUiw            total = add(APPLE, banana) # old note
```

In the second, `f)` goes onto the parenthesis, `l` one step to the space, and `D` deletes to the end of the line. `t#D` does the same, because `t#` stops on the space just before the sign.

### Key points

- Operator plus motion is the grammar: `d3w`, `ct,`, `y}`.
- Text objects work from anywhere inside the thing: `ciw`, `ci"`, `di(`, `yap`.
- `i` is the thing itself and `a` includes the quotes, brackets or space around it.
- Change with a text object, and then `.` repeats the full change.

### Questions

Question: Explain what `ci"` does and why it is better than selecting the text by hand.
Answer: `c` is the change operator, and `i"` is the text inside the quotes around the cursor. It deletes that text and starts insert mode, wherever the cursor is between the quotes. It is one exact command, so the dot can repeat it on another string.

Question: What is the difference between `dt,` and `df,`?
Answer: Both delete from the cursor toward the next comma in the line. `t` stops just before it, so the comma stays. `f` goes onto it, so the comma is deleted too.

Question: Why is Vim's command set often called a language?
Answer: Operators act as verbs and motions or text objects as nouns, and they combine freely. When I learn a new noun, such as "the paragraph", all verbs I know work with it at once. So the number of things I can do grows much faster than what I have to memorize.

Question: You want to rename a word at five of its eight places in a file. Which commands do you use?
Answer: I put the cursor on it and press `*`, then `ciw` with the new name and Esc. With `n` I go from match to match and press `.` where it should change. For all eight, a substitution over the whole file would be faster.
