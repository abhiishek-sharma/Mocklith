---
title: Settings, language support and daily work
level: intermediate
---

## Settings, profiles and your own shortcuts
The same setting can be in several places, and people lose time because the wrong one wins. Once you know the order, a setting never "does nothing" again.

### Where settings live

Settings are JSON files. The settings page, opened with Ctrl+comma, is a view on them, and the palette command "Preferences: Open User Settings (JSON)" shows the file itself.

| Level | File | For |
|---|---|---|
| default | built in | everything you do not set |
| user | your own file | your taste, on all projects |
| remote | on the other machine | tools and paths there |
| workspace | `.vscode/settings.json` | rules of this project |
| folder | in a workspace with several folders | one of these folders |

A more specific level wins: workspace over user, and folder over workspace. One more rule stands above that: a **language-specific** value beats a general one, even if the general one is at a more specific level.

```json
{
  "editor.tabSize": 2,
  "editor.formatOnSave": true,
  "files.trimTrailingWhitespace": true,
  "files.exclude": { "**/__pycache__": true },
  "[python]": {
    "editor.tabSize": 4
  },
  "[markdown]": {
    "files.trimTrailingWhitespace": false
  }
}
```

In Markdown, two spaces at the end of a line are a line break, so it makes sense not to remove them there.

### When a setting has no effect

1. Open the settings page and type the name. It shows whether the value is also set in "User" or "Workspace".
2. Type `@modified` to see everything that differs from the default.
3. Look for a language block such as `[python]`.
4. Check the exact name. An unknown setting is shown in a pale color in the JSON file, for example when the extension is not installed.
5. Look whether an `.editorconfig` file sets the indentation, if you use its extension.

### Settings worth knowing

| Setting | Effect |
|---|---|
| `files.autoSave` | save after a delay or when you leave the editor |
| `editor.formatOnSave` | run the formatter at each save |
| `editor.codeActionsOnSave` | for example sort imports at each save |
| `editor.rulers` | a line at column 80 or 100 |
| `editor.wordWrap` | wrap long lines on the screen |
| `editor.minimap.enabled` | the small overview at the right |
| `files.eol` | the line ending for new files |
| `workbench.editor.enablePreview` | switch off preview tabs |

### Profiles and synchronization

A **profile** is a complete set of settings, extensions, shortcuts and snippets with a name. One for daily work, one with a large font for presentations, and one for a language that you use twice a year. You create and switch them from the gear at the lower left, or start with `code --profile Teaching .`. Because extensions belong to a profile, your daily one stays fast.

**Settings Sync** copies these things between your computers through an account. Look at what it includes before you switch it on at work, and never write a password or a token into any settings file.

### Your own shortcuts

In the list of shortcuts (Ctrl+K, Ctrl+S), double-click a command and press the new keys. The result is stored in `keybindings.json`:

```json
[
  {
    "key": "ctrl+shift+t",
    "command": "workbench.action.tasks.test"
  },
  {
    "key": "ctrl+alt+l",
    "command": "editor.action.insertSnippet",
    "when": "editorTextFocus && editorLangId == python",
    "args": { "snippet": "logger.info(\"$1\")$0" }
  }
]
```

`when` is a condition: the shortcut acts only if the cursor is in the text of a Python file. Many keys have different meanings in different places because of such conditions. The first entry replaces "reopen closed editor", so check what a key does before you take it.

If you come from another editor, there are extensions with its shortcuts, for example for Vim, IntelliJ or Sublime Text. They help in the first weeks. But learn the built-in ones over time, since all help texts and colleagues use them.

### Exercise

In your project, JavaScript should have an indentation of 2, Python 4, both formatted on save, and your personal font size should be 15. Which file gets which setting?

### Solution

The project file `.vscode/settings.json`:

```json
{
  "editor.formatOnSave": true,
  "[javascript]": { "editor.tabSize": 2 },
  "[python]": { "editor.tabSize": 4 }
}
```

Your user settings:

```json
{
  "editor.fontSize": 15
}
```

The rules for the code belong to the project and are committed. The font size is taste and would annoy your colleagues.

### Key points

- Workspace settings win over user settings, and a language block wins over a general value.
- `@modified` in the settings page shows what differs from the default.
- Project rules go into `.vscode/settings.json`, and personal taste stays in user settings.
- Profiles separate sets of extensions and settings for different kinds of work.

### Questions

Question: Which settings belong in the project's settings file, and which in your user settings?
Answer: Rules that keep the team's code equal, such as indentation, formatter and format on save, belong to the project and are committed. Theme, font and shortcuts are personal and stay in the user settings, because the project file applies to everybody.

Question: You set the tab size to 2 in the project, but Python files still use 4. Why?
Answer: Probably there is a block `[python]` with 4, perhaps in the user settings or as a default of the language extension. A language-specific value beats a general one. I set the value inside a `[python]` block in the project.

Question: What are profiles good for?
Answer: They hold settings, extensions and shortcuts as a set. I can keep a small, fast profile for daily work and another for a rarely used language or for presentations. It also helps to find out whether an extension causes a problem, since I can test in an empty profile.

## Extensions and what language servers do
VS Code itself knows little about your language. Colors, completion, errors and debugging come from extensions. If you understand how these parts work together, you can choose well and repair them when they fail.

### Choosing an extension

Search in the Extensions view, and look at these points before you install:

- **Who publishes it?** A mark shows a publisher whose web domain was verified. The language's own team or a known project is a good sign.
- **How old is the last update**, and how many open problems does its repository have?
- **Do you need it?** Many things that once needed an extension are built in: bracket colors, automatic closing of tags, comparison of files.

An extension runs with your rights. It can read your files and send data over the network. Attackers publish copies with names almost like the original. So check the exact name, use few extensions, and remove those you do not use.

Useful commands:

```bash
code --list-extensions --show-versions
code --install-extension ms-python.python
code --disable-extensions .
```

The name has the form `publisher.name`. In the view, `@enabled`, `@disabled` and `@recommended` filter the list. You can also disable an extension for one workspace only.

Other editors based on the same source code may use a different, open registry of extensions, so not everything is available there.

### How completion works

A **language server** is a separate program that reads your project and understands the language. The editor talks to it through the **Language Server Protocol**, LSP: "the user typed this", "what is at line 10, column 4?", "here are three errors". One server can serve many editors, and if it crashes or is slow, you can still type.

```text
VS Code window   <--- LSP messages --->   language server
 shows text,                               knows types, imports,
 colors, lists                             uses and errors
```

This explains most problems. The server sees the project through its **own configuration**, and that may differ from your terminal. If the editor shows an import as missing but the program runs, they use different environments.

### When language support is wrong

1. **Look at the file's language** in the Status Bar.
2. **Is the right folder open?** The server looks for a project file, such as `pyproject.toml`, `tsconfig.json` or `go.mod`, from the top folder down.
3. **Is the right version selected?** For Python: "Python: Select Interpreter". For TypeScript: "TypeScript: Select TypeScript Version", to use the one from the project.
4. **Read the messages.** The Output panel has a list at the right. Choose the language's channel.
5. **Restart the server.** The palette has a command such as "TypeScript: Restart TS Server" or "Python: Restart Language Server".
6. **Trust the build.** If the build fails and the editor shows nothing, the build is right.

### Errors, hints and quick fixes

The Problems panel (Ctrl+Shift+M) lists what servers and linters report. In many languages they cover only the open files, so an empty panel does not prove that the project compiles. F8 goes to the next problem.

At a problem, a light bulb or Ctrl+period offers **quick fixes**: add the missing import, create the function, fix all problems of this kind. Read the error first. A quick fix that only switches off the rule hides the problem.

**Linter** and **formatter** are two jobs. A formatter changes only the layout. A linter finds suspicious code. When two extensions both format a language, set which one wins:

```json
{
  "[typescript]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode"
  }
}
```

Without this setting, VS Code asks, or formats differently on each person's machine.

### Exercise

A Python file shows `Import "requests" could not be resolved`, but `python app.py` works in your terminal. List the steps until the error is gone, and say why it appeared.

### Solution

In the terminal, `python -c "import sys; print(sys.executable)"` prints which Python runs the program, for example `.venv/bin/python` in the project. Then "Python: Select Interpreter" in the palette, and choose the same one. The language server reads the libraries of the selected environment, and until now it looked into another one. If the environment is not in the list, enter its path. If the error stays, restart the language server and read its output.

### Key points

- Extensions bring language support, and they run with your rights, so choose few and known ones.
- A language server is a separate process that knows the code, and the editor asks it over LSP.
- Editor errors without build errors usually mean another interpreter, version or project file.
- Set one default formatter for each language.

### Questions

Question: The editor underlines an import as missing, but the program runs in the terminal. Where do you look?
Answer: The language server probably uses another environment than my terminal. I compare the interpreter or the project configuration, select the right one in the editor, and restart the server. Its channel in the Output panel shows what it loaded.

Question: What is the Language Server Protocol, and what is its advantage?
Answer: It is a common set of messages between an editor and a program that understands a language. A language needs one server, and every editor with a client can use it. Because the server is a separate process, heavy analysis does not block typing.

Question: What do you check before you install an extension on a work computer?
Answer: The publisher and the exact name, whether it is maintained, what it does and whether the editor can already do it, and the rules of the company. It runs with my rights and can read the source code, so I treat it like any other program.

## Reading and refactoring code
Most of your time with code is reading, and much of the rest is changing its form without changing what it does. This second activity is called **refactoring**. The editor can do the mechanical part without mistakes, if you let it.

### Reading code you do not know

Beside F12 and Shift+F12, a few more views help:

- **Hover** over a name to see its type and description. Hold Ctrl (Mac: Cmd) while you hover to see more of the definition.
- **Call hierarchy**, Shift+Alt+H: who calls this function, and who calls those? Good for the question "what breaks if I change this?"
- **Go to Type Definition**: from a variable to the class of its value.
- **Inlay hints** show parameter names and types inside the text, in a pale color. They are not part of the file.
- **Timeline**, at the bottom of the Explorer, shows Git commits of this file and also local saves, so you can get back a version that you never committed.

### Rename

F2 renames a symbol in all files. The language server knows what belongs together. Ctrl+Enter in the box shows a preview, in which you can switch off single places.

What rename cannot see: names inside strings, other languages, templates, configuration files, and other repositories. After a rename, search for the old name with Ctrl+Shift+F.

When you rename or move a **file** in the Explorer, many languages offer to update the imports. Accept it, and look at the changed files.

### Extract and inline

Select an expression or some lines and press Ctrl+Shift+R (Mac: Ctrl+Shift+R as well) for the list of refactorings. Which ones you get depends on the language.

```typescript
// before: select the marked part
function invoice(items: Item[]) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.count;   // select from "let" to here
  }
  return `Total: ${sum}`;
}

// after "Extract to function"
function invoice(items: Item[]) {
  const sum = totalOf(items);
  return `Total: ${sum}`;
}

function totalOf(items: Item[]) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.count;
  }
  return sum;
}
```

The tool finds out which variables go in and which come out. You choose the name, and this is the part that matters. "Extract to constant" names an expression, "Inline variable" does the opposite, and "Move to a new file" takes the imports along.

VS Code has fewer refactorings than a JetBrains IDE for languages such as Java. An honest view on this helps when you choose a tool for a large restructuring.

### Working in small steps

1. Tests are green, and the work is committed.
2. One refactoring.
3. Run the tests.
4. Commit, with a message such as "Extract totalOf".
5. The next one.

Do not mix refactoring and new behavior in one commit. A reviewer can accept fifty renamed places at a glance, but not if a changed condition is hidden among them.

### Formatting noise

If your editor formats a file that nobody has formatted before, a change of one line becomes a change of three hundred. Then the review is useless. Either format the whole project once in a commit of its own, or set `editor.formatOnSaveMode` to `modifications`, so that only the lines you changed are formatted, if the formatter supports it.

### Exercise

Take a function in a project of yours with more than 30 lines. Extract one part with a good name, rename one unclear variable, and make each of them a commit. Which places did the rename miss?

### Solution

There is no single right result, but check these points. The diff of the first commit shows a moved block and a call, nothing else. The second shows only the name. Run the tests after each. Then search for the old variable name as a whole word: typical places that remain are log messages, comments, documents and strings used as keys. Decide for each whether it should change. A key in stored data must often stay.

### Key points

- Shift+Alt+H shows callers, and the Timeline brings back local versions of a file.
- F2 renames by meaning. Search afterwards for the old name in strings and documents.
- Extract finds the parameters, and you must find the name.
- One refactoring for each commit, with tests in between, and no new behavior in it.

### Questions

Question: What is refactoring, and how does an editor help?
Answer: It is changing the structure of code without changing its behavior. The editor does the mechanical steps, such as renaming, extracting and moving, for all places it understands. I still need tests, because it cannot see names in strings, reflection or other repositories.

Question: You renamed a method with F2, the project compiles, and production still fails. What can be the reason?
Answer: Something used the old name as text: a template, a configuration file, a serialized field, reflection or another service. The compiler does not see those. A text search for the old name and a test that covers the path would have shown it.

Question: Why should refactoring and a behavior change be in separate commits?
Answer: The reviewer can check them in different ways: one must change nothing, and the other must change exactly one thing. If a problem appears later, it is also clear which commit to look at or to take back.

## The integrated terminal and tasks
You edit in the editor and run in the terminal. When both are in one window, you save hundreds of switches a day. And when a command is written down as a task, the whole team can run it with one key.

### The terminal

Ctrl+backtick opens it, in the workspace folder. It is a normal shell, the same programs and the same rules as outside.

- Ctrl+Shift+backtick opens a further one. The list at the right switches between them, and you can split one with Ctrl+Shift+5.
- The arrow beside the plus sign offers other shells, for example WSL or PowerShell on Windows.
- File names in the output, such as `src/app.py:12`, are links. Ctrl+click (Mac: Cmd+click) opens the place.
- With **shell integration**, small marks show whether each command failed, and Ctrl+Up and Ctrl+Down (Mac: Cmd) jump between commands.
- Ctrl+C in it stops the program, as everywhere.

The terminal gets its environment when VS Code starts. After you change `PATH`, close all windows of VS Code and start it again.

### What a task is

A **task** is a command with a name, stored in `.vscode/tasks.json`. It gives you three things that a typed command does not: a key, a connection to the Problems panel, and the same command for everybody.

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "build",
      "type": "shell",
      "command": "npm run build",
      "group": { "kind": "build", "isDefault": true },
      "problemMatcher": "$tsc"
    },
    {
      "label": "test current file",
      "type": "shell",
      "command": "python -m pytest ${relativeFile}",
      "group": "test",
      "presentation": { "reveal": "always", "panel": "dedicated" },
      "problemMatcher": []
    }
  ]
}
```

Ctrl+Shift+B runs the default build task. "Tasks: Run Task" lists all of them. Many project types are detected without this file: the scripts in `package.json` appear in the list by themselves.

| Field | Meaning |
|---|---|
| `type` | `shell` runs through a shell, `process` starts the program directly |
| `group` | `build` or `test`, and which one is the default |
| `problemMatcher` | how to turn output into entries of the Problems panel |
| `dependsOn` | other tasks that must run first |
| `isBackground` | the task keeps running, like a watcher |
| `options` | working folder with `cwd`, and variables with `env` |

### Variables

`${workspaceFolder}` is the top folder, `${file}` the open file with its full path, `${relativeFile}` the same from the top folder, `${fileBasenameNoExtension}` its bare name, and `${env:HOME}` an environment variable. `${input:name}` asks you:

```json
{
  "version": "2.0.0",
  "inputs": [
    {
      "id": "target",
      "type": "pickString",
      "description": "Where to?",
      "options": ["test", "staging"]
    }
  ],
  "tasks": [
    {
      "label": "deploy",
      "type": "shell",
      "command": "./scripts/deploy.sh ${input:target}",
      "problemMatcher": []
    }
  ]
}
```

### Problem matchers

A problem matcher reads each line of the output and looks for file, line and message. Ready ones have names such as `$tsc`, `$gcc` and `$eslint-stylish`, and extensions add more. A matcher for a tool of your own is a regular expression with the numbers of its groups. If you do not need one, write `[]`, or VS Code asks each time.

### The task is only a button

Keep the real steps outside of the editor, in `package.json`, a `Makefile` or a script. The build server and colleagues with other editors do not read `tasks.json`. If the build command is written only there, it will differ from the real build sooner or later.

> Tasks run commands on your computer. That is one reason why VS Code asks whether you trust a folder. Read `tasks.json` of unknown projects.

### Exercise

Write a task "check" that runs first `lint` and then `test`, one after the other, and that starts with the default test key of the editor.

### Solution

```json
{
  "version": "2.0.0",
  "tasks": [
    { "label": "lint", "type": "shell", "command": "npm run lint",
      "problemMatcher": "$eslint-stylish" },
    { "label": "test", "type": "shell", "command": "npm test",
      "problemMatcher": [] },
    {
      "label": "check",
      "dependsOn": ["lint", "test"],
      "dependsOrder": "sequence",
      "group": { "kind": "test", "isDefault": true },
      "problemMatcher": []
    }
  ]
}
```

Without `"dependsOrder": "sequence"`, both would start at the same time. "Tasks: Run Test Task" starts the default task of the group `test`. It has no key of its own at first, so give it one in the shortcuts.

### Key points

- Ctrl+backtick opens the terminal in the workspace folder, and paths in its output are links.
- A task gives a command a name, a key and a problem matcher, and Ctrl+Shift+B runs the default build.
- Variables such as `${workspaceFolder}` and `${relativeFile}` keep paths general.
- Tasks should call the project's own scripts, not replace them.

### Questions

Question: Why should an editor task call an existing project script instead of holding the real build steps?
Answer: The build server and people with other editors cannot use the task file. If the steps are in a shared script, all run the same build, and there is one place to change. The task is only a button for it.

Question: What does a problem matcher do?
Answer: It reads the output of a task with a pattern and finds the file, line, severity and message. The results appear in the Problems panel and as marks in the text, so I can jump to each error.

Question: A command works in your normal terminal but not in the terminal of VS Code. What do you check?
Answer: Whether both use the same shell and the same environment. VS Code takes its environment from the moment it was started, so a later change of `PATH` is missing until a restart. An extension may also have activated a different virtual environment.

## Debugging with breakpoints and a launch file
Many people debug by adding prints, because the debugger once refused to start. That is a pity: five minutes for the setup save hours. The setup is one file.

### The first run

Open a program file, click to the left of a line number to set a red **breakpoint**, and press F5. Choose your language if VS Code asks. The program runs until that line and stops **before** it runs it.

| Key | Action |
|---|---|
| F5 | start, or go on to the next breakpoint |
| F9 | breakpoint on or off in this line |
| F10 | step over: run this line, do not go into calls |
| F11 | step into the function that is called |
| Shift+F11 | step out: run until this function returns |
| Ctrl+F5 | run without the debugger |
| Shift+F5 | stop |
| Ctrl+Shift+F5 | restart |

On a Mac, F11 may belong to the system. Then change it in the system settings, or give the command another key.

While the program stands still, look at four places in the Run and Debug view (Ctrl+Shift+D):

- **Variables**: the values here and now. Double-click one to change it.
- **Watch**: expressions of your own, such as `len(items)`.
- **Call Stack**: who called this function, and who called that one. Click a line to see the variables there.
- **Debug Console**, in the panel: type any expression, and it is evaluated at this place.

Hovering over a variable in the text shows its value as well.

### The launch file

If your program needs arguments, variables or another folder, write a **launch configuration**. "Create a launch.json file" in the debug view makes `.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Import orders",
      "type": "debugpy",
      "request": "launch",
      "program": "${workspaceFolder}/import_orders.py",
      "args": ["--file", "sample.csv"],
      "env": { "SHOP_MODE": "test" },
      "cwd": "${workspaceFolder}",
      "console": "integratedTerminal",
      "justMyCode": true
    },
    {
      "name": "API server",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/src/server.js",
      "envFile": "${workspaceFolder}/.env",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

- `type` names the debugger, which comes from a language extension.
- `request` is `launch` to start a program, or `attach` to connect to a running one. The next chapter shows the second.
- `args` is a list, one entry for each argument. A common mistake is `["--file sample.csv"]`, which passes a single argument with a space.
- `console` decides where the program reads and writes. Use the integrated terminal if it asks for input.
- `justMyCode` and `skipFiles` keep you out of library code when you step into calls.

You choose the configuration in the list at the top of the debug view, and F5 starts it. The file can be committed, so that everybody can debug the project on the first day. Do not write secrets into it. `envFile` can point to a file that is not in the repository.

For a build before the start, name a task: `"preLaunchTask": "build"`.

### Exceptions

Below the breakpoints there is a list, such as "Uncaught Exceptions" and "Raised Exceptions". With the first, the program stops when an error is about to end it, and you see all variables at that moment. This is often the fastest way to a cause: no breakpoint, only F5.

### Reading a bug with the debugger

Do not step through the whole program. Think first: "The total is wrong, so `sum_items` returns a wrong value or gets wrong input." Set one breakpoint at its start and check the input. If it is right, the error is below, and if not, above. You divide the problem with each stop.

### Exercise

This program should print 30 but prints 20. Find the reason with the debugger, not by reading.

```python
def total(prices):
    result = 0
    for price in prices[1:]:
        result += price
    return result


print(total([10, 5, 15]))
```

Output:
```text
20
```

### Solution

Set a breakpoint on `result += price` and press F5. At the first stop, the Variables view shows `price = 5`, although the first price is 10. So the loop skips the first item. In the Debug Console, `prices[1:]` shows `[5, 15]`, which is the proof. With `prices` in place of `prices[1:]`, the result is 30.

### Key points

- F5 runs, F9 sets a breakpoint, and F10, F11 and Shift+F11 step over, into and out.
- `launch.json` stores program, arguments, environment and folder, and belongs in the repository without secrets.
- Each argument is its own entry in `args`.
- Stop on uncaught exceptions to see all values at the moment of the error.

### Questions

Question: When is a debugger better than print statements?
Answer: When I do not yet know what to look at. I can see all variables and the call stack, evaluate expressions and change values without starting again. Prints are better for timing problems and for places where I cannot stop the program.

Question: What is the difference between step over, step into and step out?
Answer: Step over runs the current line completely, including the calls in it. Step into stops at the first line of the function that is called. Step out runs the rest of the current function and stops in its caller.

Question: Your program gets no arguments when started with F5, but it works in the terminal. What do you do?
Answer: F5 does not know what I typed in the terminal. I add a configuration in `launch.json` with `args`, one entry for each argument, and also the same working folder and environment variables. Then both starts are equal.

## Git and tests inside the editor
Git commands and test runs belong in the terminal for many people. But for some tasks the picture in the editor is better: seeing what changed, staging parts of a file, and debugging one failing test.

### Changes at a glance

Colored marks beside the line numbers show what changed since the last commit: added, changed or deleted. Click a mark to see the old lines, and to stage or revert just this piece. Alt+F3 goes to the next change.

The Source Control view (Ctrl+Shift+G) lists the changed files. A click opens the comparison. From there:

1. Read each file. This is your own first review.
2. Stage with the plus sign, a whole file, or **selected lines** with "Stage Selected Ranges" from the menu. So two topics in one file become two commits.
3. Type the message and press Ctrl+Enter.

If nothing is staged, VS Code offers to stage everything. Read this question. It is how files get into a commit by accident.

The branch name in the Status Bar switches branches. The numbers beside it show commits to fetch and to push. A click on them synchronizes, which means **pull and then push**. In a team you may prefer the separate commands.

Everything here is ordinary Git. "Git" in the list of the Output panel shows each command that VS Code ran. Look at it when something goes wrong, and it also teaches you the commands.

### Conflicts

In a file with conflicts, buttons above each one offer "Accept Current Change", "Accept Incoming Change" or both. "Resolve in Merge Editor" opens three parts: incoming at one side, current at the other, and the result below, in which you can also type. During a rebase, "current" is the branch that you rebase **onto**, and "incoming" is your own commit, the opposite of what many expect. Look at the content, not at the words. Then stage the file, and run the tests.

### History

The **Timeline** in the Explorer lists the commits of the open file. Many people add an extension that shows who changed each line, and there is also a built-in blame display that you can switch on in the settings. For searching the history, the terminal is stronger: `git log -S "text"`.

### Tests

With a language's test support, a flask icon opens the Testing view, and small run icons appear beside each test.

- Click the icon to run one test. Right-click it and choose "Debug Test" to stop at a breakpoint in it.
- Failed tests show the message beside the line.
- "Run Failed Tests" repeats only those.
- "Run Tests with Coverage" shows which lines were reached, if the language support can do it.

For Python, run "Python: Configure Tests" once and choose the framework. The result is a few lines in the settings:

```json
{
  "python.testing.pytestEnabled": true,
  "python.testing.pytestArgs": ["tests"]
}
```

If no tests are found, the Output panel usually shows an import error. The view must **load** the test files to find the tests, so one broken import hides a whole file. Run the framework in the terminal, `python -m pytest --collect-only`, to see the same error in full.

### A good loop

1. Write a test that shows the bug, and run it with its icon. It fails.
2. Set a breakpoint and debug the test. The input is small and always the same, so this is better than debugging the whole application.
3. Repair the code, and run the test again.
4. Run all tests in the terminal or with a task, and commit.

### Exercise

In one file you have fixed a bug and also corrected a comment in another function. Make two commits from the editor.

### Solution

Open the file from the Source Control view. In the comparison, select the lines of the fix, open the context menu and choose "Stage Selected Ranges". Now the file appears twice, under "Staged Changes" and under "Changes". Write the message for the fix and press Ctrl+Enter. Then stage the rest, and commit it with its own message. In the terminal, `git add -p` does the same.

### Key points

- Marks beside the lines show changes, and you can stage or revert single pieces.
- The Git channel in the Output panel shows the real commands.
- In a rebase, "current" and "incoming" are the opposite of what you may expect.
- Debugging one failing test is easier than debugging the whole program.

### Questions

Question: Do you use Git in the editor or in the terminal?
Answer: Both. In the editor I read my changes, stage parts of a file and solve conflicts, since I see the code. In the terminal I do rebases, search the history and anything unusual. I know the commands behind the buttons, so I can help myself when a button fails.

Question: The Testing view shows no tests, although the tests run on the build server. How do you find the reason?
Answer: I look at the test output channel and run the framework's collect command in the integrated terminal. Often another interpreter is selected, the test folder is not configured, or an import error stops the file from loading.

Question: How do you debug a single failing test out of a thousand?
Answer: I start only that test in debug mode from its icon, with a breakpoint in the test or in the code under test. The input is fixed and small, so I can repeat it quickly. Afterwards, I run the whole suite.
