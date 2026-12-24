---
title: The basics
level: basic
---

## Modes, and how to get out
Vim has modes, so the same key does different things. You start in normal mode, where keys are commands: `h`, `j`, `k`, `l` move left, down, up and right. Press `i` to enter insert mode, where keys type text, and press Esc to go back. A colon opens the command line at the bottom, where `:w` saves, `:q` quits, `:wq` does both and `:q!` quits and throws your changes away. The reason for modes is that most editing is moving and changing, not typing new text, so whole keys are free for that. If strange things happen when you type, you are probably in normal mode. Press Esc, then `u` to undo.

```text
i        insert before the cursor
Esc      back to normal mode
u        undo          Ctrl-r   redo
:w       save          :q       quit
:wq      save and quit :q!      quit, drop changes
```

### Key points

- Most of the work in an editor is moving around and changing existing text.

### Questions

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

### Key points

- Type a slash, the word total and Enter to jump to the first match, then press n for the next ones.

### Questions

Question: You are at the top of a long file and need the place where a variable named total is used. What is a quick way in Vim?
Answer: Type a slash, the word total and Enter to jump to the first match, then press n for the next ones. Ctrl-o brings you back to where you started.
