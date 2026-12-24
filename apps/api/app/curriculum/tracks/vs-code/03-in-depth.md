---
title: Harder debugging, remote work and teams
level: advanced
---

## Debugging programs that are already running
A server in a container, a worker that another program starts, a web page together with its API: here F5 on one file is not enough. You need to connect to processes, to several at once, and sometimes you may not stop them at all.

### Attach in place of launch

With `launch`, VS Code starts the program. With `attach`, it connects to one that is running and has opened a debug port. For Python, start the program with the debugger and let it wait:

```bash
python -m debugpy --listen 5678 --wait-for-client app.py
node --inspect=9229 server.js
```

The matching configurations:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Attach to Python",
      "type": "debugpy",
      "request": "attach",
      "connect": { "host": "localhost", "port": 5678 },
      "pathMappings": [
        { "localRoot": "${workspaceFolder}", "remoteRoot": "/app" }
      ]
    },
    {
      "name": "Attach to Node",
      "type": "node",
      "request": "attach",
      "port": 9229,
      "localRoot": "${workspaceFolder}",
      "remoteRoot": "/app",
      "restart": true
    }
  ]
}
```

**Path mapping** is where most attempts fail. In a container, the file is `/app/app.py`, and on your computer it is somewhere else. The debugger reports positions with its own paths, and the mapping translates. If it is wrong, breakpoints stay grey.

In a container, the program must listen on `0.0.0.0` and the port must be published, for example with `-p 127.0.0.1:5678:5678`. A debug port allows anybody who reaches it to run code. Never open it to a network, and never switch it on in production images.

### Grey breakpoints

A hollow or grey breakpoint means: the debugger has not found this line in the running code. Check in this order:

1. Is this file loaded at all yet? Some breakpoints become active only when the module is loaded.
2. Is the running code the same version as the open file? Build again.
3. For TypeScript and bundled code: are there **source maps**, the files that map generated lines back to your source? Set `"sourceMap": true` in the compiler settings, and `outFiles` in the launch configuration if the output lies in an unusual place.
4. Is the path mapping right?

### Breakpoints that do more

Right-click a breakpoint, or the place for one:

| Kind | Stops | Use |
|---|---|---|
| condition | only if an expression is true, `order.id == 4711` | one bad item among thousands |
| hit count | at the n-th time | an error in round 500 |
| **logpoint** | never, it prints `total={total}` | when stopping changes the behavior |
| triggered | only after another breakpoint was hit | a general function in one special case |
| data | when a value changes, in some languages | who overwrites this field? |

A logpoint is a print that needs no change of the code and no restart. You cannot forget it in a commit either.

### Two programs at once

A **compound** starts several configurations together:

```json
{
  "version": "0.2.0",
  "configurations": [
    { "name": "API", "type": "node", "request": "launch",
      "program": "${workspaceFolder}/api/server.js" },
    { "name": "Web page", "type": "chrome", "request": "launch",
      "url": "http://localhost:3000",
      "webRoot": "${workspaceFolder}/web" }
  ],
  "compounds": [
    { "name": "API and page", "configurations": ["API", "Web page"],
      "stopAll": true }
  ]
}
```

Now one breakpoint can stop in the click handler of the page and another in the route of the API. The Call Stack view shows both processes, and `stopAll` ends them together.

Programs that start **child processes**, such as test runners or web servers with automatic reload, need care: the breakpoint may belong to the child. For Python there is the option `"subProcess": true`, and Node's debugger attaches to child processes by itself in most cases. If nothing stops, switch off the automatic reload for the debugging session.

### Exercise

Your Python service runs in a container with the code at `/srv/app` and is started with `python app.py`. Describe the changes that let you stop in it from VS Code, and what you must not forget.

### Solution

Start the container with another command: `python -m debugpy --listen 0.0.0.0:5678 --wait-for-client app.py`, install `debugpy` in the development image, and publish the port for this computer only with `-p 127.0.0.1:5678:5678`. The configuration uses `attach` with port 5678 and maps `${workspaceFolder}` to `/srv/app`. The production image keeps the old command and does not contain the debugger. With `--wait-for-client`, the program does not start its work until you attach, so you can also debug the start.

### Key points

- `launch` starts a program, and `attach` connects to one with an open debug port.
- Path mappings connect the paths in the container with those on your computer.
- Grey breakpoints mean that running code and open file do not match: old build, no source map, wrong mapping.
- Logpoints print without stopping, and compounds start several programs together.

### Questions

Question: When do you use an attach configuration instead of a launch configuration?
Answer: When something else starts the program, such as a container, a process manager or another tool, or when it has been running for a while and I want to look at it as it is. If the editor can start the program itself, launch is simpler.

Question: A breakpoint in a TypeScript file is grey and never hit. What are the likely causes?
Answer: The debugger cannot connect the running JavaScript with the source. Source maps are missing or old, the output folder is not where the configuration expects it, or the running code comes from an earlier build. I build again with source maps and check the paths.

Question: What is a logpoint, and when do you prefer it?
Answer: A breakpoint that prints a message with values and does not stop. I use it for timing problems, for code that runs very often, and for a server that others are using. There is no change in the source and no restart.

## Remote machines, WSL and dev containers
"It works on my machine" often means that the machines differ. VS Code can run its working half on another machine, so that your tools see exactly the system on which the program runs, while the window stays on your laptop.

### Two halves

VS Code is built so that it can be split. The **window** runs on your computer: text, colors, keys. A small **server** runs where the code is: files, terminal, language servers, debugger, search. Between them only messages travel, and no picture of a screen, so typing feels local.

| Way | The code is | Start with |
|---|---|---|
| Remote SSH | on a server that you reach by SSH | "Remote-SSH: Connect to Host" |
| WSL | in the Linux part of Windows | `code .` in a WSL terminal |
| Dev Container | in a container | "Dev Containers: Reopen in Container" |
| Tunnel | on a machine without SSH access | `code tunnel` on that machine |

Each needs its extension. The lower left corner of the window shows where you are.

### Where extensions run

Extensions come in two kinds. Themes and shortcuts run in the window. Language support, linters and debuggers run on the **remote** side and must be installed there. The Extensions view has separate lists, with a button "Install in SSH: name". "My extension is installed but does nothing" often has this cause.

Settings also have a remote level. Paths, such as that of an interpreter, belong there.

### Remote SSH in daily use

Write the machine into `~/.ssh/config`, test it once with `ssh name` in a terminal, and use the same name in VS Code. If the terminal cannot connect, the editor cannot either, so look for the error there first.

**Port forwarding** is automatic: when a program on the server listens on port 8000, VS Code offers `localhost:8000` on your computer. The Ports view lists all of them. So you see your web application in your own browser, and nothing is open to the network.

The server part needs memory. On a very small machine, the language server and the watcher for files can bring it down. Open the folder of your project and not `/`, and exclude large folders.

### Dev containers

A **dev container** describes the development environment in a file in the repository, `.devcontainer/devcontainer.json`:

```json
{
  "name": "shop",
  "build": { "dockerfile": "Dockerfile" },
  "postCreateCommand": "pip install -r requirements.txt",
  "forwardPorts": [8000],
  "remoteUser": "dev",
  "customizations": {
    "vscode": {
      "extensions": ["ms-python.python"],
      "settings": { "python.testing.pytestEnabled": true }
    }
  }
}
```

- `build` names a Dockerfile, and `image` could name a ready image in its place.
- `postCreateCommand` runs once after the container is created.
- `remoteUser` is the user in the container. It should not be root, so that new files in your project do not belong to root.
- `customizations` installs extensions and settings inside.

A new colleague clones the repository, chooses "Reopen in Container", waits for the first build, and has the same tools as everyone. If the project already has a Docker Compose file with a database, `dockerComposeFile` and `service` connect to it.

What it costs: the first start takes minutes, somebody must keep the image up to date, and on macOS and Windows, access to a shared folder is slower than to files inside the container. For large projects there is "Clone Repository in Container Volume", which keeps the files inside. Your shell history and tools of your own are missing at first, and the setting for dotfiles can add them.

> After you change `devcontainer.json`, run "Dev Containers: Rebuild Container". Otherwise you keep working in the old one and wonder why nothing changed.

### Which one when?

- Windows laptop, Linux software: WSL.
- The code needs a strong machine or data that may not leave the server: Remote SSH.
- Several people or projects with different versions: dev containers.
- One person, one simple project: nothing. Local is the easiest.

### Exercise

A team of five loses a day with every new member, because Python, PostgreSQL client and Node.js must be installed in certain versions. Write down what you would put into the repository, and how you test it.

### Solution

A folder `.devcontainer` with a Dockerfile that installs the three tools in fixed versions and creates a normal user, and a `devcontainer.json` like the one above. The database itself runs as a second service in a Compose file. The README says in two lines how to start. The test is a fresh clone on a computer that does not have the tools: reopen in the container, run the tests, start the application. I would also let the build server use the same Dockerfile, because then it breaks early when the file is out of date.

### Key points

- The window runs locally, and files, terminal, language servers and debugger run on the other side.
- Language extensions must be installed on the remote side.
- `devcontainer.json` puts the development environment into the repository.
- Rebuild the container after changing its files.

### Questions

Question: What does a dev container file give a team that a page of setup instructions does not?
Answer: It builds the environment, so everybody has the same tools, versions and extensions. It lies with the code and changes in the same commit. Written steps go out of date, and each reader follows them a little differently.

Question: You connect with Remote SSH, and code completion does not work, although the extension is installed. Why?
Answer: It is probably installed only in the local window. Language support runs on the remote side, so I install the extension there. I also check that the right interpreter on the server is selected.

Question: What are the disadvantages of dev containers?
Answer: The first build takes time, the image needs care, and shared folders can be slow on macOS and Windows. Some hardware is harder to reach, and beginners have one more layer to understand. For a small project with one language it can be more effort than it saves.

## Trust, speed and finding faults in the editor
Sooner or later the editor is slow, uses four gigabytes or shows wrong errors. The way to the cause is the same as with any program: measure, divide in halves, change one thing.

### Workspace trust

A project folder is not only text. Tasks, settings, launch files and extensions can run commands from it. An attacker could send you a repository "for a job interview" that runs a program when you open it. That is why VS Code asks for trust. In **restricted mode**, tasks, debugging, and many extensions and workspace settings are off, while you can still read and search.

- Say no when you only want to read unknown code.
- Look at `.vscode`, at the scripts in `package.json` and at `.devcontainer` before you trust it.
- "Workspaces: Manage Workspace Trust" changes the decision later.

A dev container limits the damage, because the code sees only its container and the project folder. It is not a perfect wall.

### Is it an extension?

Most problems come from an extension. Three steps find it:

1. Start with `code --disable-extensions .`. If the problem is gone, it is one of them.
2. "Developer: Show Running Extensions" lists how long each took to start, and can record a profile.
3. "Help: Start Extension Bisect" switches off half of the extensions and asks you whether the problem is still there, again and again. With 32 extensions, five or six rounds are enough.

### Which part is busy?

"Developer: Open Process Explorer" shows the processes of VS Code with their use of CPU and memory: the window, the **extension host** in which extensions run, language servers, terminals, the file search. `code --status` prints similar facts in the terminal. If the extension host is busy, look for the extension. If a language server is, the project is large or its configuration includes too much.

| Symptom | Usual cause | Repair |
|---|---|---|
| fan runs after opening | a server reads `node_modules` or build output | exclude it in the project's configuration |
| typing is slow | a formatter or linter at each key, a huge file | run it on save |
| "unable to watch for file changes" on Linux | limit of watched files reached | raise the system limit, exclude folders |
| completion comes late | the server is still indexing, too little memory | wait, narrow the project |
| start is slow | many extensions that start at once | remove them, use profiles |

Two settings help in large repositories:

```json
{
  "files.watcherExclude": {
    "**/dist/**": true,
    "**/data/**": true
  },
  "search.exclude": {
    "**/*.min.js": true,
    "**/generated/**": true
  }
}
```

The first stops watching for changes in those folders, and the second leaves them out of the search but keeps them in the Explorer. `files.exclude` hides them everywhere. Very important: a language server has its **own** list, for example `exclude` in `tsconfig.json`. The settings above do not change what it reads.

### Reading the logs

The Output panel has a channel for each extension that writes one, and one for the window and the extension host. "Developer: Toggle Developer Tools" opens the browser tools of the window itself, since VS Code is built with web technology. "Developer: Set Log Level" gives more detail. With this information, a bug report to the project of the extension is useful: version, steps, log, and whether it happens in an empty profile.

### Resetting without losing everything

Do not delete your settings folder in anger. Try in order: "Developer: Reload Window", restart the language server, an empty profile, extension bisect, and removing one extension. An empty profile is the cleanest test, because it has default settings and no extensions, and your own profile stays as it is.

### Exercise

A colleague says: "Since last week, VS Code takes ten seconds until I can type in our repository." Write a plan with at most six steps, in which each step rules something out.

### Solution

1. Open another small project. If it is slow there as well, the repository is not the cause.
2. Open the repository with `--disable-extensions`. If it is fast, an extension is the cause.
3. In that case, run the extension bisect, or look at the start times in "Show Running Extensions".
4. If it is slow without extensions, look at the process explorer for what is busy.
5. Ask what changed last week: a new large folder, a new workspace setting, an update. `git log -- .vscode` shows the second.
6. Exclude the folder or remove the setting, and measure again.

### Key points

- Trust a folder only when you know where it comes from, since it can run commands.
- `--disable-extensions` and the extension bisect find the guilty extension.
- The process explorer shows whether the window, an extension or a language server is busy.
- Exclude build output for the editor and also in the configuration of the language server.

### Questions

Question: VS Code is slow in one repository. How do you investigate?
Answer: I compare with another project and with extensions switched off, to see which side the cause is on. Then I look at the process explorer. Often a language server or a file watcher is reading build output or data, and I exclude those folders in its configuration.

Question: You receive a repository from a stranger as an interview task. How do you open it?
Answer: In restricted mode first, without trusting it. I read the `.vscode` folder, the scripts of the package file and the container files, because they can run commands. If I have to run it, I do so in a container or a virtual machine without my keys and data.

Question: What is the extension host?
Answer: A separate process in which extensions run, apart from the window. So a slow or crashing extension does not freeze typing directly. If this process uses much CPU, I look for the extension in the list of running extensions.

## How the editor works inside, with a small extension
You do not need this lesson to use VS Code. But it explains why the editor behaves as it does, interviewers like the topic, and an extension of 15 lines can remove an annoyance of your team.

### The processes

VS Code is built with **Electron**, which combines the Chromium browser engine and Node.js. So the window is a web page that runs as a desktop application. It has several processes:

```text
main process         windows, menus, updates
  window (renderer)  what you see and type
  extension host     runs the code of extensions
  shared process     background work of all windows
  language servers   started by extensions
  terminals          your shells
```

Keeping extensions out of the window is a design decision. An extension cannot draw where it likes or change the page. It can only call the extension **API** and offer things at fixed points. This makes the editor stable, and it limits what extensions can look like. When a program must show a page of its own, it gets a separate area, a **webview**.

The same idea appears twice more: language servers speak LSP, and debuggers speak the **Debug Adapter Protocol**. A separate process and a fixed set of messages let one editor work with hundreds of languages. Remote development uses it too: the extension host simply runs on another machine.

### An extension of your own

An extension is a folder with a `package.json` that says what it offers, and a program. This one counts the selected lines. Create a folder `line-tools` with three files.

`package.json`:

```json
{
  "name": "line-tools",
  "publisher": "example",
  "version": "0.0.1",
  "engines": { "vscode": "^1.90.0" },
  "main": "./extension.js",
  "contributes": {
    "commands": [
      {
        "command": "lineTools.count",
        "title": "Line Tools: Count Selected Lines"
      }
    ]
  }
}
```

`extension.js`:

```javascript
const vscode = require("vscode");

function activate(context) {
  const command = vscode.commands.registerCommand("lineTools.count", () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }
    const { start, end } = editor.selection;
    const count = end.line - start.line + 1;
    vscode.window.showInformationMessage(`${count} lines selected`);
  });
  context.subscriptions.push(command);
}

module.exports = { activate };
```

`.vscode/launch.json`:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Run extension",
      "type": "extensionHost",
      "request": "launch",
      "args": ["--extensionDevelopmentPath=${workspaceFolder}"]
    }
  ]
}
```

Open the folder and press F5. A second window opens with your extension in it. Select some lines there, open the palette and run "Line Tools: Count Selected Lines". Breakpoints in `extension.js` work in the first window.

- `contributes` is read **without** starting the code. That is why the command is in the palette at once and the program starts only when it is used. This late start, called activation, keeps the editor fast.
- `activate` runs once and registers the function for the command.
- `context.subscriptions` collects what must be cleaned up when the extension is switched off.

`npx @vscode/vsce package` makes a `.vsix` file, which a colleague installs with `code --install-extension line-tools-0.0.1.vsix`. For a team, this is enough. You do not have to publish anything.

### Before you write one

Often something smaller is enough: a snippet, a task, a shortcut with arguments, or a setting. An extension must be maintained. Write one when you need the text, the selection or the interface of the editor in a program.

### Exercise

Change the command so that it removes empty lines from the selected text. Which part of the API do you need?

### Solution

```javascript
const vscode = require("vscode");

async function removeEmptyLines() {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    return;
  }
  const text = editor.document.getText(editor.selection);
  const kept = text.split("\n").filter((line) => line.trim() !== "");
  await editor.edit((builder) => {
    builder.replace(editor.selection, kept.join("\n"));
  });
}
```

`document.getText` reads a range, and `editor.edit` changes the text as one step that undo can take back. Register the function under a new command name, and add this name to `contributes`.

### Key points

- The window is a web page in Electron, and extensions run in a separate process, the extension host.
- LSP for languages and the Debug Adapter Protocol for debuggers follow the same idea: separate process, fixed messages.
- `package.json` declares what an extension offers, and its code starts only when needed.
- Try a snippet, a task or a shortcut before you write an extension.

### Questions

Question: Why do extensions run in their own process?
Answer: So that a slow or broken extension cannot freeze or crash the window. They can only use the API, which also keeps the interface consistent. The separation makes remote development possible as well, because the extension host can run on another machine.

Question: How can one editor support so many languages?
Answer: It does not know them itself. Extensions add grammars for colors, language servers for meaning over LSP, and debug adapters over the Debug Adapter Protocol. Because the messages are fixed, each language needs one server and not one for every editor.

Question: What happens between choosing a command in the palette and the code of an extension running?
Answer: The palette knows the command from the extension's `package.json`. When it is chosen, VS Code starts the extension if it is not active yet, calls `activate`, and then runs the function that was registered for the command. The function works with the editor only through the API.

## Project: a shared setup for a team repository
A repository should be ready to work with: clone, open, press one key to test and one to debug. You build this setup for a small Python service. The method is the same for any language.

### The goal

A new colleague should need no explanation for four things: format, check, test, debug. And a colleague with another editor must lose nothing. So the rules live in files that **every** tool reads, and `.vscode` only connects the editor to them.

```text
shop/
  .editorconfig            indentation, line endings: every editor
  .gitattributes           line endings in Git
  pyproject.toml           rules for formatter, linter and tests
  Makefile                 the real commands
  .vscode/
    settings.json          connect the editor
    extensions.json        what to install
    launch.json            how to debug
    tasks.json             buttons for the Makefile
```

### Step 1: the rules, without an editor

```ini
root = true

[*]
indent_style = space
indent_size = 4
end_of_line = lf
insert_final_newline = true

[*.{js,json,yml}]
indent_size = 2

[Makefile]
indent_style = tab
```

This is `.editorconfig`. Many editors read it directly, and VS Code does with an extension. The commands go into a Makefile, so that the build server can use them:

```makefile
.PHONY: format lint test
format:
	ruff format .
lint:
	ruff check .
test:
	python -m pytest -q
```

### Step 2: connect the editor

`.vscode/settings.json`:

```json
{
  "[python]": {
    "editor.defaultFormatter": "charliermarsh.ruff",
    "editor.formatOnSave": true,
    "editor.codeActionsOnSave": { "source.organizeImports": "explicit" }
  },
  "python.testing.pytestEnabled": true,
  "python.testing.pytestArgs": ["tests"],
  "files.exclude": { "**/__pycache__": true }
}
```

Every line here is a rule of the project. No font, no theme, and no absolute path such as `/home/sam/...`, which would exist on one computer only.

### Step 3: recommend extensions

`.vscode/extensions.json`:

```json
{
  "recommendations": [
    "ms-python.python",
    "charliermarsh.ruff",
    "editorconfig.editorconfig"
  ],
  "unwantedRecommendations": []
}
```

Whoever opens the project is asked whether to install them. Keep the list short: only what the project needs, not what you like.

### Step 4: debugging and tasks

`launch.json` gets two entries: "API server" and "Current file". `tasks.json` has "lint" and "test", which call `make lint` and `make test`. You wrote such files in earlier lessons. Test each entry on a fresh clone, on another computer if you can. A shared file that works only for its author is worse than none.

### Step 5: enforce outside of the editor

The editor helps, and the **build server decides**. It runs `ruff format --check .`, `make lint` and `make test` for each pull request. So it does not matter which editor somebody uses, or whether formatting on save was off. Without this step, the setup is only a wish.

### Step 6: agree and introduce it

1. Put the setup into a pull request, and explain each file in one sentence.
2. Format the whole code in a **separate** commit, and tell the team when it will come, because it makes conflicts with open branches. Add the id of this commit to a file for `git blame` to ignore, usually `.git-blame-ignore-revs`, so that the history stays readable.
3. Decide what is ignored: `.vscode/*.local.json` or whatever your team uses for private files. The four shared files are committed.

### Exercise

Review this `settings.json` from a pull request. What should stay, and what should go?

```json
{
  "editor.fontSize": 16,
  "editor.formatOnSave": true,
  "python.defaultInterpreterPath": "/Users/ana/venvs/shop/bin/python",
  "workbench.colorTheme": "Solarized Dark",
  "python.testing.pytestEnabled": true
}
```

### Solution

Stay: `formatOnSave` and `pytestEnabled`, since they are rules of the project. It is better to put `formatOnSave` into a language block, or every file type is formatted. Go: font size and theme are personal. The interpreter path exists only on Ana's computer. If all use a virtual environment in the project, `"${workspaceFolder}/.venv/bin/python"` works on macOS and Linux, while Windows has another path. In most cases VS Code finds an environment named `.venv` in the project by itself, so the line can be left out.

### Key points

- Rules go into files that every tool reads, and `.vscode` connects the editor to them.
- Commit `settings.json`, `extensions.json`, `launch.json` and `tasks.json` without personal taste and absolute paths.
- The build server enforces the rules.
- Format old code in one separate commit and tell the team before.

### Questions

Question: Should a team commit the `.vscode` folder?
Answer: The shared parts, yes: project settings, recommended extensions, launch configurations and tasks, because they save each member the setup. Personal settings, absolute paths and secrets must not be in them. And the real rules should also exist outside, for people with other editors.

Question: Two developers format the same file differently, and each pull request is full of layout changes. How do you solve it?
Answer: I choose one formatter, put its configuration and version into the repository, set it as the default formatter with format on save, and let the build server check it. Then I format all code once in a separate commit. After that, layout is no longer a topic in reviews.

Question: Why is an editor setting alone not enough to guarantee code style?
Answer: Not everybody uses this editor, extensions may be missing, and format on save can be off. The check on the build server is the only one that everyone passes through. The editor makes it comfortable to meet the rule.
