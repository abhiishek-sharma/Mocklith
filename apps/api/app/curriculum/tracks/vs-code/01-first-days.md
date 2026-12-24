---
title: First days in the editor
level: basic
---

## Installing, opening a folder and the parts of the window
Visual Studio Code, short VS Code, is a code editor for Windows, macOS and Linux. It starts small and grows with **extensions**. It is not the same program as Visual Studio, which is a large environment mostly for .NET and C++ on Windows. In VS Code you choose for each language which support you add, so a new user first sees an almost empty window. This lesson makes that window familiar.

### Install and start from the terminal

Install it with the installer from the official site or with your package manager. Then make sure that the command `code` works in a terminal. On macOS you add it once: open the Command Palette with Cmd+Shift+P, type `shell command`, and choose the entry that installs `code` in PATH.

```bash
code .
code notes.txt
code -g src/app.py:42
code -d old.conf new.conf
code --wait message.txt
```

- `code .` opens the current folder, and you will use this every day.
- `-g` opens a file at a line.
- `-d` compares two files.
- `--wait` returns only when you close the file. Git needs this: `git config --global core.editor "code --wait"`.

### Always open the folder

Open the **top folder of the project**, not a single file. The folder is called the **workspace**. Search, settings, language support, debugging and Git all work on the workspace. When you open a single file, the editor does not know which project it belongs to, and imports show as errors.

The first time you open a folder, VS Code asks whether you trust its authors. Choose yes for your own code. For unknown code choose no, and read about this restricted mode in a later lesson.

### The parts of the window

| Part | What it shows | Shortcut |
|---|---|---|
| Side Bar | files, search, Git, debugger, extensions | Ctrl+B hides or shows it |
| Explorer view | the file tree | Ctrl+Shift+E |
| Search view | search in all files | Ctrl+Shift+F |
| Source Control view | Git changes | Ctrl+Shift+G |
| Extensions view | search and manage extensions | Ctrl+Shift+X |
| Editor groups | open files, side by side | Ctrl+\ splits |
| Panel | terminal, problems, output | Ctrl+J |
| Status Bar | branch, errors, language, line endings | click an item to change it |

On a Mac, use Cmd in place of Ctrl for most shortcuts of this course. Where it differs, the lesson says so. An exception to remember now: the terminal is Ctrl+backtick on all three systems.

The Status Bar at the bottom answers many beginner questions. It shows the cursor position, the indentation, the encoding, `LF` or `CRLF` for line endings, and the language of the file. If a file has no colors, look there: perhaps the language is "Plain Text". Click it and choose the right one.

### Preview tabs and saving

A single click in the Explorer opens a file in a **preview** tab, with its name in italics. The next click replaces it. A double click, or an edit, keeps the tab. This surprises people who "lose" their open files.

A dot in place of the cross on a tab means that the file is not saved. Ctrl+S saves, and `Auto Save` in the File menu does it for you. If you close the window with unsaved files, VS Code keeps their text and shows it again next time. It is a safety net, but other programs see only what is saved.

### Your first minutes

1. Create a folder `hello` and run `code hello`.
2. Press Ctrl+N, type some text, and save it as `notes.md`.
3. Press Ctrl+Shift+V to see it as a formatted page.
4. Open the terminal with Ctrl+backtick. It starts in the workspace folder.
5. Press Ctrl+K, then Ctrl+T, to choose a color theme.

Step 5 uses a **chord**: two key combinations one after the other. Press Ctrl+K, release it, then Ctrl+T.

> Do not install twenty extensions on the first day. Open a file of your language, and VS Code offers the support for it. Start with that one.

### Exercise

Open a project of yours in three ways: as a folder from the terminal, a file at line 10, and a comparison of two versions of a file. Then find out from the Status Bar which line endings the file has.

### Solution

```bash
cd ~/projects/shop
code .
code -g src/cart.py:10
code -d src/cart.py ../shop-old/src/cart.py
```

The Status Bar at the lower right shows `LF` for Unix line endings or `CRLF` for Windows ones. A click changes it for this file, and saving writes it.

### Key points

- Open the top folder of the project, because search, settings, Git and language support work on it.
- `code .` opens the folder, `code -g file:line` a place, and `code -d` a comparison.
- A name in italics is a preview tab, which the next click replaces.
- The Status Bar shows language, encoding, indentation and line endings.

### Questions

Question: What is the difference between VS Code and Visual Studio?
Answer: VS Code is a light editor for all three desktop systems that gets its language support from extensions. Visual Studio is a full development environment for Windows, mostly for .NET and C++, with project system, designers and compilers built in. They share a name but are separate programs.

Question: A new colleague opens single files with a double click, and all imports are marked as errors. What do you explain?
Answer: The editor needs the project folder to find modules, settings and the right interpreter. They should open the top folder, for example with `code .` in a terminal, and then choose files from there.

Question: How do you use VS Code for Git commit messages, and why does it need `--wait`?
Answer: I set `core.editor` to `code --wait`. Without the option, the `code` command returns at once, so Git would think that I have finished and see an empty message. With it, Git waits until I close the tab.

## The Command Palette and moving without the mouse
Watch an experienced colleague: the file tree is often hidden, and yet every file is open in a second. They use four or five keys. Learn these before anything else, because they pay back every hour.

### One key for all commands

Ctrl+Shift+P (Mac: Cmd+Shift+P) opens the **Command Palette**. It lists every command of the editor and of your extensions. Type parts of words: `fmt doc` finds "Format Document". It also shows the shortcut beside each command, so you learn them while you work. If you remember only one shortcut from this course, take this one.

### One box for files, lines and symbols

Ctrl+P opens **Quick Open**. What you type first decides what it does:

| You type | You get |
|---|---|
| `cart` | files whose name contains these letters |
| `scart` | also `src/cart.py`, since letters may be spread |
| `cart:42` | the file at line 42 |
| `:42` | line 42 in this file |
| `@total` | a function or class in this file |
| `@:` | the same, grouped by kind |
| `#Order` | a symbol in the whole project |
| `>` | the Command Palette |
| `?` | a list of all these signs |

With an empty box, the most recently used files come first. So Ctrl+P and Enter goes back to the previous file, and holding Ctrl while pressing P again goes further down the list.

### Following code

| Action | Windows, Linux | Mac |
|---|---|---|
| go to definition | F12 | F12 |
| look at it without leaving | Alt+F12 | Option+F12 |
| list all uses | Shift+F12 | Shift+F12 |
| go to implementation | Ctrl+F12 | Cmd+F12 |
| symbol in this file | Ctrl+Shift+O | Cmd+Shift+O |
| symbol in the project | Ctrl+T | Cmd+T |
| next problem | F8 | F8 |
| matching bracket | Ctrl+Shift+\ | Cmd+Shift+\ |

**Peek**, the second line, opens a small window inside the current file. It is good for a short look, and Esc closes it.

After you have jumped, you want to go **back**. The keys differ: Alt+Left on Windows, Ctrl+Alt+Minus on Linux, and Ctrl+Minus on a Mac. This pair, F12 and back, is how you read code that you do not know.

### Between editors and panels

- Ctrl+Tab goes to other open files. Hold Ctrl and press Tab again for the next one.
- Ctrl+1, Ctrl+2 and Ctrl+3 put the cursor in the first, second or third editor group.
- Ctrl+\ splits the editor, and Ctrl+W closes a tab. Ctrl+Shift+T opens the last closed one again.
- Ctrl+backtick goes to the terminal and back.
- Ctrl+K, then Z, starts Zen mode, with nothing but the text. Esc twice ends it.

### Seeing where you are

Three helps are easy to miss. **Breadcrumbs** above the text show the path of the file and the function you are in, and a click lists the neighbors. **Sticky Scroll** keeps the head of the current class or function visible at the top while you scroll. The **Outline** in the Explorer lists all symbols of the file. Fold code with Ctrl+Shift+[ and unfold with Ctrl+Shift+]. Ctrl+K, then Ctrl+0, folds everything, which gives a quick overview of a long file.

### Learning your own shortcuts

Ctrl+K, then Ctrl+S, opens the list of all shortcuts. You can search it by command or by key. The button with the keyboard icon records a key that you press and shows what it does. This is also the way to find out why a shortcut does nothing: another command, or another program, may own it.

> When you use the mouse for the third time for the same thing, open the Command Palette, find the command, and look at its shortcut. Use it for the rest of the day.

### Exercise

In any project, without the mouse: open a file by a part of its name, go to a function in it, look up where this function is used, open one of the uses, and return to where you began.

### Solution

```text
Ctrl+P   cart           Enter
Ctrl+Shift+O   add_item   Enter
Shift+F12               the list of uses
Down, Enter             open one of them
Alt+Left (twice)        back (Linux: Ctrl+Alt+Minus)
```

If Shift+F12 finds nothing although there are uses, the language support is missing or has not finished reading the project. The lesson on language servers tells you what to check.

### Key points

- Ctrl+Shift+P finds every command and shows its shortcut.
- Ctrl+P opens files, and with `:`, `@` and `#` also lines and symbols.
- F12 goes to the definition, Shift+F12 lists the uses, and Alt+F12 peeks.
- Learn the key for "go back" on your system, because it makes jumping safe.

### Questions

Question: Which shortcuts do you use most in VS Code?
Answer: Ctrl+P for files, Ctrl+Shift+P for commands, F12 and Shift+F12 to follow code, and the key for going back. With these I seldom need the file tree. F2 for renaming and Ctrl+D for several cursors come next.

Question: How do you find your way in a large code base that you do not know?
Answer: I start from something visible, such as a text in the interface or an address, and search for it. From there I follow definitions and uses with F12 and Shift+F12, peek at small functions, and use the outline for an overview. The history lets me return after each step.

Question: What is the difference between Ctrl+Shift+O and Ctrl+T?
Answer: Ctrl+Shift+O lists the symbols of the open file, and Ctrl+T searches for a symbol in the whole workspace. Both need language support for the file type. For plain text I use the search.

## Editing fast with lines, cursors and snippets
Typing speed is seldom the limit. Time is lost in small repeated steps: select a line, copy, go down, paste, change three words. VS Code has a short way for each of them.

### Whole lines

You do not have to select a line to work with it. If nothing is selected, Ctrl+C and Ctrl+X take the whole line.

| Action | Windows | Linux | Mac |
|---|---|---|---|
| move the line up, down | Alt+Up, Alt+Down | the same | Option+Up, Down |
| copy it down | Shift+Alt+Down | Ctrl+Shift+Alt+Down | Shift+Option+Down |
| delete it | Ctrl+Shift+K | the same | Cmd+Shift+K |
| new line below | Ctrl+Enter | the same | Cmd+Enter |
| comment on, off | Ctrl+/ | the same | Cmd+/ |
| indent more, less | Ctrl+], Ctrl+[ | the same | Cmd+], Cmd+[ |
| grow the selection | Shift+Alt+Right | the same | Ctrl+Shift+Cmd+Right |

The last one selects in steps that follow the code: word, text in quotes, argument, statement, block. Shift+Alt+Left shrinks it again. It is the quickest way to select "the whole condition".

### Many cursors

You can have several cursors, and what you type appears at each of them.

- **Ctrl+D** selects the word at the cursor. Each further press also selects its next occurrence. Then type, and all of them change. Ctrl+K, then Ctrl+D, skips one that you do not want.
- **Ctrl+Shift+L** selects all occurrences in the file at once.
- **Alt+click** (Mac: Option+click) sets a cursor anywhere.
- **Ctrl+Alt+Down** on Windows, Shift+Alt+Down on Linux, and Option+Cmd+Down on a Mac add a cursor in the line below.
- **Shift+Alt+drag** with the mouse selects a column.
- Shift+Alt+I puts a cursor at the end of each selected line.
- Esc returns to one cursor, and Ctrl+U takes back the last cursor.

An example. You have a list of names and need code:

```text
name          "name": row["name"],
city          "city": row["city"],
total         "total": row["total"],
```

1. Select the three lines and press Shift+Alt+I, so there is a cursor at each line end.
2. Press Shift+Home to select each word and Ctrl+C to copy. Each cursor has its own copy.
3. Type `"`, Ctrl+V, `": row["`, Ctrl+V, `"],`.

If the editor closes quotes and brackets by itself, type over the closing sign or press Right. After five minutes of practice this is faster than any other way.

Use F2, not several cursors, to rename a variable. Cursors know text, and F2 knows code.

### Completion and Emmet

Ctrl+Space opens the suggestions, and Tab or Enter accepts one. In the arguments of a call, Ctrl+Shift+Space shows what the function expects. In HTML and CSS, **Emmet** expands short forms: `ul>li*3>a` and Tab gives a list with three items, each with a link.

### Snippets

A **snippet** is a template with places to fill in. Open the Command Palette, choose "Snippets: Configure Snippets", and pick a language. Snippets for a project live in a file such as `.vscode/shop.code-snippets`:

```json
{
  "Test function": {
    "scope": "python",
    "prefix": "deft",
    "body": [
      "def test_${1:name}():",
      "    result = ${2:call}",
      "    assert result == ${3:expected}",
      "$0"
    ],
    "description": "A pytest function"
  }
}
```

Type `deft`, press Tab, and fill in place 1. Tab goes on to 2 and 3, and `$0` is where the cursor ends. The same number twice means the same text in both places. Variables such as `${TM_FILENAME_BASE}` insert the name of the file. `scope` limits the snippet to languages.

### Formatting

Do not indent by hand. "Format Document" is Shift+Alt+F on Windows, Ctrl+Shift+I on Linux, and Shift+Option+F on a Mac. The formatter comes from a language extension. The setting `editor.formatOnSave` does it at each save, and a later lesson shows how a team shares it.

### Exercise

You have the lines `RED`, `GREEN` and `BLUE`. Turn them into `RED = "red"` and so on, using several cursors and one command from the palette.

### Solution

Select the three lines and press Shift+Alt+I. Press Shift+Home and Ctrl+C, then End. Type a space, `=`, a space, `"`, press Ctrl+V, and close the quote. Now select only the words in quotes: while all cursors are behind the closing quote, press Left once and then Ctrl+Shift+Left (Option+Shift+Left on a Mac). Open the palette and run "Transform to Lowercase". Every selection changes at once.

### Key points

- Without a selection, copy and cut take the whole line, and Alt+Up and Alt+Down move it.
- Ctrl+D adds the next occurrence, and Shift+Alt+I puts a cursor at each line end.
- Several cursors edit text, but use F2 to rename a symbol.
- Project snippets go into a `.code-snippets` file in `.vscode`.

### Questions

Question: When do you use several cursors, and when rename or replace?
Answer: Cursors are for the same edit at a few places I can see, for example turning a list into code. For a variable I use rename with F2, since it understands scope. For text in many files I use search and replace with a preview.

Question: What is a snippet, and when is a project snippet useful?
Answer: A template with a short prefix and places to fill in. A project snippet is useful for a form that the team repeats, such as a test or a component with the agreed structure. It lies in the repository, so everybody gets it.

Question: You press Ctrl+D several times and one selected word should not change. What do you do?
Answer: I press Ctrl+K, then Ctrl+D, which skips the current one and goes on to the next. If I notice it late, Ctrl+U removes the last cursor. Then I type the new text.

## Search and replace across a project
A text in the interface is wrong, and you do not know where it comes from. A configuration key was renamed, and it is used in code, in documents and in scripts. Project search answers both, if you know how to narrow it.

### In one file

Ctrl+F opens the search in the file, and Ctrl+H (Mac: Option+Cmd+F) adds the replace line. Enter goes to the next match and Shift+Enter to the previous one. Three small buttons, or their shortcuts, change how it searches:

| Button | Shortcut | Meaning |
|---|---|---|
| Aa | Alt+C | respect upper and lower case |
| ab | Alt+W | whole words only |
| .* | Alt+R | regular expression |

The button with lines limits the search to the selected text. It is the simple way to replace in one function only. Alt+Enter selects all matches, so you go on with several cursors.

### In all files

Ctrl+Shift+F opens the Search view. If text is selected, it is filled in. Below the box, open the details with the three dots:

- **files to include**: `src/**/*.ts` or `./docs`
- **files to exclude**: `**/*.test.ts, **/generated/**`

`*` stands for any name, and `**` for any number of folders. By default, the search leaves out what `.gitignore` names and what the settings `files.exclude` and `search.exclude` list. The button beside the exclude box switches this off. If a text must be there and is not found, for example in a build folder, that is the reason.

"Open in editor" shows the results as a text file, with context lines around each match. You can keep it open as a list of work while you go through the places.

### Regular expressions in search

With `.*` switched on, the pattern is a regular expression, close to the one of JavaScript.

| Find | Matches |
|---|---|
| `log\(.*\)` | `log(` and all up to the last `)` in the line |
| `\bid\b` | the word `id`, not `width` |
| `^\s*$` | empty lines |
| `TODO\|FIXME` | either word |
| `"(\w+)":` | a JSON key, with its name in group 1 |

In the replacement, `$1` is the first group and `$0` or `$&` the whole match. An example that turns quotes round a key into a constant:

```text
Find:      get\("(\w+)"\)
Replace:   get(Keys.$1)

Before:    get("city")
After:     get(Keys.city)
```

`\u$1` makes the first letter upper case and `\U$1` all of it. A `\n` in the search box matches a line break.

### Replacing safely

1. Commit your work, so that you can go back.
2. Type the search and read the number of matches and files. Is that what you expect?
3. Type the replacement. Each result now shows old and new side by side. Click one to see it in the file.
4. Remove wrong matches from the list with the cross. They will not be changed.
5. Replace all, or file by file.
6. Read the result in the Source Control view, and run the tests.

Undo works after a replacement over many files, but Git is the more reliable way back.

### Which kind of search?

| Question | Tool |
|---|---|
| Where is this function used? | Shift+F12, by meaning |
| Where does this text appear? | Ctrl+Shift+F |
| Rename a class | F2 |
| Rename a configuration key in code, YAML and documents | search and replace |
| Which file is called something like this? | Ctrl+P |

Text search also finds comments, strings and other things with the same name. Meaning-based search knows only code of languages with support. For a complete change you often need both: first F2, and then a text search for what is left in strings and documents.

### Exercise

All calls `print("...")` in the folder `src` should become `logger.info("...")`, but not in tests. Write the four fields of the search, with a regular expression that does not touch `pprint(`.

### Solution

```text
Find:              \bprint\(
Replace:           logger.info(
files to include:  src
files to exclude:  **/test_*.py
```

`\b` asks for a word border before `print`, so `pprint(` does not match. The pattern stops at the opening parenthesis. So it does not have to understand what is inside the call, which could contain further parentheses. The files still need an import and a `logger`, and the test run will show where.

### Key points

- Ctrl+Shift+F searches the project, and include and exclude patterns narrow it.
- Ignored files are left out by default, which explains "missing" results.
- With regular expressions, `$1` in the replacement is the first group.
- Commit first, check the list, replace, and read the difference.

### Questions

Question: The search does not find a text that you know is in the project. What are the possible reasons?
Answer: The file may be excluded by `.gitignore` or by the exclude settings, the include field may still hold an old pattern, or case, whole word or regular expression is switched on. With regular expression on, signs such as `(` or `.` have a special meaning.

Question: You must rename a configuration key that is used in code, YAML files and the documentation. How do you do it?
Answer: Rename by symbol cannot see text in YAML and documents, so I use the project search with whole word on. I commit first, look at each match in the preview, remove wrong ones, and replace. Then I read the diff and start the program with the new configuration.

Question: Why is F2 safer than find and replace for a variable?
Answer: F2 asks the language server, which knows scope and meaning. It changes only the places that refer to this variable. Text replacement also hits other variables with the same name, comments and strings.
