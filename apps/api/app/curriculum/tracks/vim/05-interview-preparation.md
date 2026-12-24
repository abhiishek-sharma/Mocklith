---
title: Interview preparation
level: advanced
---

## How to talk about your editor in an interview
Almost nobody is hired because of Vim. But editors come up often: as a warm-up question, in live coding on a shared screen, and when a job includes work on servers. The question behind the question is always the same. Are you quick and calm with your tools, and do you know why you use them?

### What people really ask

| Question | What they want to hear |
|---|---|
| "Which editor do you use, and why?" | a reason that comes from your work |
| "How do you leave Vim?" | a relaxed answer in one sentence |
| "You are on a server with only `vi`. Can you change this file?" | that you can help yourself |
| "How do you debug / refactor / search with it?" | that you are not slower than with a large IDE |
| "Our team uses another editor. Is that a problem?" | that the team matters more than your taste |

### A good answer about your choice

A strong answer has three parts: what you use, one concrete thing it does for you, and its limit.

> I use Neovim with language servers for most work, because I edit many small configuration files on servers, and the same keys work everywhere. For long debugging sessions in Java I open an IDE, because its debugger is better.

This shows knowledge of two tools and judgment. Compare it with "Vim is the best editor, real programmers use it". That tells the listener that you may be hard to work with. Editors are a matter of taste, and your interviewer may love the other one.

If you are a beginner, say so: "I know the basics, enough to change a configuration on a server and to write a commit message. Daily I use VS Code with Vim keys, and I am learning."

### Vim keys in other editors

Many people use Vim's way of editing without Vim. VS Code, the JetBrains IDEs, browsers and even shells have a Vim mode. In Bash, `set -o vi` lets you edit the command line with these keys, and in Zsh it is `bindkey -v`. This is a good thing to mention, because it shows that you separate the **idea**, editing as a language, from the program.

### Live coding with Vim

If you share your screen:

- Make the font large, and use a color scheme with strong contrast.
- Switch off relative line numbers. The viewers need real numbers to talk about: "in line 24 ...".
- Say what you do. "I rename this in the function" helps, since nobody can follow your keys.
- Do not show off. A macro that fails costs more than ten plain keys.
- Have a plain setup that works without a network. Test it on another computer before.

In an online editor without Vim keys, do not press Esc from habit, because it can close a dialog. Ask whether there is a Vim setting. Many of these tools have one.

### Short facts to repeat

- Modes exist because editing is mostly moving and changing.
- An operator and a motion form a command, and `.` repeats it.
- A buffer is a file in memory, a window is a view, and a tab page is a layout.
- The last yank stays in register 0.
- The quickfix list connects search and build with the editor.
- Neovim has a built-in language server client and Lua settings.
- `:wq` saves and quits, and `:cq` quits with an error, which stops a Git commit.

### Questions to ask yourself before

Can you explain in one minute what a language server is? What would you do if your settings were gone? How do you share indentation rules with people who use other editors? The answers are in this course: the language server lesson, the plain keys that work on every machine, and an `.editorconfig` file with a formatter in the build.

### Exercise

Write your own answer to "Which editor do you use, and why?" It should have at most four sentences, contain one real example from your work or studies, and name one limit.

### Solution

An example of the right form: "I use Vim for almost everything. I got used to it when I maintained a small server for a student club, where nothing else was installed. What I like most is that I can repeat a change with one key, for example when I add a parameter to twenty calls. For notebooks I use the browser, because Vim is not made for them." It is concrete, it has a reason, and the limit makes the praise believable.

### Key points

- Give a reason from your work, one example and one limit.
- Respect other editors, because the team's work matters more.
- On a shared screen, use a large font and absolute line numbers, and say what you do.
- Mention that you can work on a server with a plain `vi`.

### Questions

Question: Which editor do you use, and why?
Answer: I would name one, give a concrete advantage in my own work, and add where I use something else. For example: Vim, because I edit on servers and can repeat changes with the dot, and an IDE for long Java debugging. The reason is more interesting than the name.

Question: Our whole team uses one IDE and shares its settings. Would you insist on Vim?
Answer: No. I would use what the team shares when it matters, such as its formatter, checks and debugging setup. If my own editor produces the same result through the same formatter and linter, I may use it for my own typing, but the project must not depend on it.

Question: Is it not slower to work without an IDE?
Answer: It depends on the task. With language servers, Vim has completion, definitions, errors and rename. Large refactorings and complex debugging are often better in an IDE. I choose by task, and I can do both.

Question: What do you do when you must edit on a machine that has only `vi` and none of your settings?
Answer: I use the common core: moves, search, `dd`, `yy`, `p`, `cw`, `u`, and `:s`. That is enough for a configuration file. I copy the file first, make the change, test it with the service's own check, and then reload.

## Editing tasks with full answers
Some interviewers, and many of your future colleagues, like small challenges: "How would you do this in Vim?" There is rarely one right answer. What counts is that you choose a method for the size of the task, and that you can say why. Try each one in Vim before you read on.

### Task 1: swap two arguments

```text
move(source, target)
```

You want `move(target, source)`. By hand it takes several steps: delete one name, walk over the comma, delete the other, and put both back in the new order. A substitution on this one line is clearer:

```vim
:s/\v\((\w+), (\w+)\)/(\2, \1)/
```

In very magic mode, `(` groups, so the real parentheses need a backslash. For one line, retyping with `ci(` is just as good and faster to think of. For forty calls in ten files, the substitution wins, or better, the language server's or IDE's "change signature", which also knows which calls are meant.

### Task 2: the word under the cursor, everywhere in this file

```text
*                         search the word, see how many there are
:%s//new_name/gc          empty pattern: use the last search
```

The point to mention: `*` searches for the whole word, so `id` does not hit `width`. And `c` shows you each place.

### Task 3: add a comma to 30 lines, except the last

Put the cursor on the first line and use `:.,+28s/$/,/`. The range is this line and the 28 after it, 29 lines in total. The pattern `$` is the end of the line. Counting is where people fail, so an alternative is safer: select the lines with `V`, leave out the last one, and type `:s/$/,/`.

### Task 4: keep only the third column

```text
a,1,red
b,2,blue
```

Three answers:

- `:%s/\v^([^,]*,){2}([^,]*).*/\2/` with pure Vim.
- `:%!cut -d, -f3` with a tool that was made for it.
- A block with Ctrl+V fails here, because the columns do not line up.

The second is the best. Knowing that Vim can send text through any program is worth more than a perfect pattern.

### Task 5: lines in the wrong order

"Reverse these ten lines." Select them and use `:'<,'>!tac` on Linux. On macOS, `tac` may be missing, and `tail -r` does it. Inside Vim, `:g/^/m0` reverses the **whole** file, and for a part you need a different target. This is a trick to know, not to be proud of.

### Task 6: what went wrong here?

"I pressed `ci"` and nothing happened, but in another line it worked." The cursor must be in a line with quotes, since quote objects work only within one line. A text over several lines, such as a triple-quoted string, needs another object or a visual selection. In contrast, `ci(` and `ci{` work across lines.

"I replaced `a.b` and it also changed `axb`." The dot matches any character. Write `a\.b`, or use `\V`.

"The dot repeats only part of what I did." It repeats the last single change. Delete and insert separately are two changes. `c` with a text object is one.

### Choosing a method

| Size of the task | Method |
|---|---|
| 1 to 3 places | do it, and repeat with `.` |
| up to a screen | block, or substitution on a range |
| whole file, one pattern | `:%s` or `:g` |
| each line needs several steps | macro |
| many files, text | quickfix and `:cfdo` |
| many files, a code symbol | language server or IDE |
| comes back every week | a script |

When you answer a challenge, name the row first: "This is one pattern in one file, so I would use a substitution." Then give the command. If the command has a small mistake, the reasoning still counts.

### Exercise

You have this text, and an interviewer asks for all `TODO` lines of the file as a list at its end, each beginning with `- `, without changing the original lines. Which commands do you use?

```text
x = 1  # TODO check
y = 2
# TODO remove
```

### Solution

```vim
:$put =''
:mark a
:g/TODO/t$
:'a+1,$s/.*TODO/- TODO/
```

The first line adds an empty line at the end, and the second sets mark `a` there. The third copies the TODO lines to the end, so they land below the mark. The last one works from the line after the mark to the end of the file, and shortens each copy so that it begins with `- TODO`. The mark is what protects the original lines, because the range starts after it. Say this aloud. It shows that you think about what must not change.

### Key points

- Say first what kind of task it is, and then which command.
- `*` and then `:%s//new/gc` replaces the word under the cursor.
- Quote objects work within one line, while bracket objects work across lines.
- `:%!command` lets Vim use any text tool of the system.

### Questions

Question: How would you change the first argument of forty calls to the same function?
Answer: I would first ask whether the language server or an IDE can do it, because it knows which calls are meant. Otherwise I use a substitution with the function name in the pattern and the flag `c`, over the files in the quickfix list, and then read the diff.

Question: Why does `ci"` do nothing when the text goes over several lines?
Answer: Quote text objects look for a pair of quotes in the current line only, because opening and closing quotes look the same. Brackets have two different signs, so `ci(` and `ci{` work across lines. For a long string I select visually or use a line-based command.

Question: How do you sort lines by the number in them in Vim?
Answer: `:%sort n` sorts by the first decimal number in each line. For a certain column I send the text through the system's `sort`, for example `:%!sort -t, -k2 -n`. In both cases, the lines without a number need a look, because they are grouped together.

Question: Your substitution changed too much, and you saved the file. What now?
Answer: `u` still works after saving, as long as the buffer is loaded, and with persistent undo even later. If the file is in Git, I can also compare with `git diff` and restore single parts. Then I make the pattern stricter or add the flag `c`.
