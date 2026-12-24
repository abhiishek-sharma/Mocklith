---
title: In depth
level: advanced
---

## How language servers power the editor
The editor itself knows little about any language. Completion, errors and go to definition come from a separate process called a language server. The two talk through the Language Server Protocol: the editor sends what changed and where the cursor is, and the server answers with positions, messages and edits. One server can then serve many editors, and a crash or a slow analysis does not freeze your typing.

This explains many problems. If completion is missing or wrong, the server probably looks at the wrong interpreter, the wrong project file or missing packages. Check which interpreter is selected, read the language's channel in the Output panel, and restart the server from the Command Palette. In a very large repository, open a smaller folder or exclude generated files. And if the editor shows no errors but the build does, trust the build, because the two may use different versions or settings.

### Key points

- The language server probably uses another interpreter or project configuration than your terminal.

### Questions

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

### Key points

- The file builds the environment itself, with the same image, tools and extensions for everyone.

### Questions

Question: What does a dev container file give a team that a page of setup instructions does not?
Answer: The file builds the environment itself, with the same image, tools and extensions for everyone. It lives with the code and changes with it, while written steps go out of date and give a slightly different result on each machine.
