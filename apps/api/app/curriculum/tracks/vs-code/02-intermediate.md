---
title: Going further
level: intermediate
---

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

### Key points

- Use attach when the program is already running or something else starts it, such as a server in a container or a process started by another tool.

### Questions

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

### Key points

- People with other editors and the build server cannot use the editor's task file.

### Questions

Question: Why should an editor task call an existing project script instead of holding the real build steps?
Answer: People with other editors and the build server cannot use the editor's task file. If the steps live in a shared script, everyone runs the same build and there is only one place to change.
