---
title: Going further
level: intermediate
---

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

### Key points

- Deleting also stores its text in the default register, which replaced your copy.

### Questions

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

### Key points

- A buffer is the loaded text of a file, and a window is a view that shows a buffer.

### Questions

Question: What is the difference between a buffer and a window in Vim?
Answer: A buffer is the loaded text of a file, and a window is a view that shows a buffer. Several windows can show the same buffer, and closing a window leaves the buffer in memory.
