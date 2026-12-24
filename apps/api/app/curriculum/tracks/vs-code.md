---
title: VS Code
group: tools
summary: Navigate, debug and share project settings in the Visual Studio Code editor.
aliases: Visual Studio Code, VSCode
---

# Basic

## Finding anything without the mouse
VS Code can be driven from the keyboard, and a few shortcuts cover most of the day. Ctrl+Shift+P opens the Command Palette, which lists every command and shows its shortcut, so you learn them as you go. Ctrl+P opens a file by part of its name. F12 goes to the definition of a symbol, Shift+F12 lists where it is used, and F2 renames it everywhere the language support can see. On a Mac, use Cmd in place of Ctrl for these. Rename with F2 is safer than find and replace, because it follows the meaning of the code and leaves other things with the same name alone. Always open the project's folder, not a single file, or these features have little to work with.

```text
Ctrl+Shift+P    all commands
Ctrl+P          open a file by name
Ctrl+Shift+F    search in all files
F12             go to definition
Shift+F12       find all references
F2              rename a symbol
```

Question: Why is renaming a symbol with F2 safer than find and replace?
Answer: Rename uses the editor's understanding of the code, so it changes only the places that refer to that symbol. Find and replace works on plain text and also changes comments, strings or other symbols with the same name.

## User settings and workspace settings
Settings exist at several levels. User settings apply to everything you open. Workspace settings live in `.vscode/settings.json` inside the project and win over user settings when both set the same thing. Commit the workspace file, so the whole team formats and checks code in the same way. Put only project rules there. Your font size and color theme are personal and belong in user settings. If a setting seems to have no effect, look for the same setting at another level, or for a value set for one language only, since a language specific value wins over a general one.

```json
{
  "editor.formatOnSave": true,
  "files.exclude": { "**/__pycache__": true },
  "[python]": {
    "editor.tabSize": 4
  }
}
```

Question: Which settings belong in the project's settings file, and which should stay in your user settings?
Answer: Rules that keep the team's code the same, such as format on save or indentation, belong in the project. Personal taste such as theme and font size stays in user settings, because the project file applies to everyone who opens it.

# Intermediate

## Debugging with a launch file
Click beside a line number to set a breakpoint, then press F5 to run under the debugger. When the simple start is not enough, add `.vscode/launch.json`. It stores how to start or attach: the program, its arguments, the environment and the working folder. The type `launch` starts a new process, while `attach` connects to one that already runs, for example a server in a container. Right click a breakpoint to add a condition or to turn it into a logpoint, which prints without stopping. If a breakpoint is grey and never hit, the running code does not match the open file. Common reasons are a missing source map, an old build or a path that differs inside a container.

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
      "console": "integratedTerminal"
    }
  ]
}
```

Question: When do you use an attach configuration instead of a launch configuration?
Answer: Use attach when the program is already running or something else starts it, such as a server in a container or a process started by another tool. Use launch when the editor should start the program itself.

## Tasks and recommended extensions
A task runs a command, such as a build or a test, from inside the editor. It is defined in `.vscode/tasks.json`. Its problem matcher reads the output and turns errors into entries you can click. A launch configuration can name a task as its `preLaunchTask`, so the debugger always starts from a fresh build. The file `.vscode/extensions.json` recommends extensions to people who open the project, which saves new members a lot of guessing. Be selective. Each extension runs code with your rights and can slow the editor. Do not make the build itself depend on the editor either. A task should call the same script that the build server uses.

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "build",
      "type": "shell",
      "command": "npm run build",
      "problemMatcher": "$tsc",
      "group": { "kind": "build", "isDefault": true }
    }
  ]
}
```

Question: Why should an editor task call an existing project script instead of holding the real build steps?
Answer: People with other editors and the build server cannot use the editor's task file. If the steps live in a shared script, everyone runs the same build and there is only one place to change.

# Advanced

## How language servers power the editor
The editor itself knows little about any language. Completion, errors and go to definition come from a separate process called a language server. The two talk through the Language Server Protocol: the editor sends what changed and where the cursor is, and the server answers with positions, messages and edits. One server can then serve many editors, and a crash or a slow analysis does not freeze your typing.

This explains many problems. If completion is missing or wrong, the server probably looks at the wrong interpreter, the wrong project file or missing packages. Check which interpreter is selected, read the language's channel in the Output panel, and restart the server from the Command Palette. In a very large repository, open a smaller folder or exclude generated files. And if the editor shows no errors but the build does, trust the build, because the two may use different versions or settings.

Question: The editor underlines an import as missing, but the program runs fine in the terminal. Where do you look?
Answer: The language server probably uses another interpreter or project configuration than your terminal. Select the right environment, check the server's output and restart it, because the editor's errors come from that separate process.

## Remote work and dev containers
With remote development, the window runs on your computer while files, terminals, the debugger and most extensions run on another machine, in a container or in the Linux part of Windows. Code stays there, and the tools see the same system as your program. A dev container goes further: `.devcontainer/devcontainer.json` describes the image, tools and extensions, so each person gets the same setup from one file in the repository. The costs are a slower first start, file access that can be slow when a folder is shared between two systems, and one more image to keep up to date.

A project folder can also be dangerous, because its settings, tasks and extensions may run commands. That is why VS Code asks whether you trust a folder. In restricted mode it turns off tasks, debugging and many extensions. Open unknown code in that mode first, and remember that a container limits damage but is not a perfect wall.

```json
{
  "name": "shop",
  "image": "mcr.microsoft.com/devcontainers/python:3.12",
  "postCreateCommand": "pip install -r requirements.txt",
  "forwardPorts": [8000],
  "customizations": {
    "vscode": { "extensions": ["ms-python.python"] }
  }
}
```

Question: What does a dev container file give a team that a page of setup instructions does not?
Answer: The file builds the environment itself, with the same image, tools and extensions for everyone. It lives with the code and changes with it, while written steps go out of date and give a slightly different result on each machine.
