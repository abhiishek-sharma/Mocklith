---
title: Interview preparation
level: advanced
---

## What interviewers ask about VS Code
There is hardly ever a VS Code exam. But your tools come up as a warm-up, in questions about your daily work, and most of all when you share your screen. Then people see in two minutes how you search, move and debug, and this tells them more than your answers.

### The questions behind the questions

| They ask | They want to know |
|---|---|
| "What does your setup look like?" | do you choose tools with a reason? |
| "How do you find your way in unknown code?" | will you be useful in the first weeks? |
| "How do you debug?" | do you have a method, or do you guess? |
| "How do you keep code style the same in a team?" | do you think beyond your own computer? |
| "What is a language server?" | do you understand what your tools do? |

### Describe your work, not your extensions

A weak answer to the first question is a list of twenty extensions. A strong one has three points and a reason for each:

> I use VS Code because most of my work is TypeScript and Python in several repositories. The project's formatter and linter run on save, and the build server runs the same ones. I debug with launch configurations that are in the repository, so new people can start on the first day.

Each sentence names a benefit for the work. If you like another editor more, say so, and add that you can work in both.

### Facts to have ready

- The most specific level of a setting wins, and a language block wins over general values.
- A language server is a separate process that knows the code, and LSP is how the editor talks to it.
- `launch` starts a program, and `attach` connects to a running one.
- F2 renames by meaning, and search works on text.
- `.vscode` holds what the team shares, and the build server enforces it.
- An untrusted folder opens in restricted mode, because projects can run commands.
- With remote development, only the window is local.

### On a shared screen

Prepare a profile for it: large font, light theme or one with strong contrast, no private extensions, notifications off. "Do Not Disturb" for the messages of the editor is behind the bell in the Status Bar.

Then practice this path until you do not think about it: Ctrl+P to a file, Ctrl+Shift+O to a function, F12 to a definition and back, the terminal to run tests, F9 and F5 to debug. When you say aloud "I look for where this is called" and the list is there one second later, you look like someone who has done this before, because you have.

If your editor completes much of the code for you, ask at the start whether this is allowed in the interview. If not, switch it off. Clear rules protect you, and asking makes a good impression.

### A longer question with a full answer

"In our project, new people need three days until everything runs. You have one week. What do you do?"

1. **Observe.** I set up the project on a clean computer myself and write down every step that is missing or wrong.
2. **Remove steps.** Commands go into scripts or a Makefile. Default values go into an example file for the environment.
3. **Describe the environment as code.** If several tools are needed in certain versions, I add a dev container or another description of the environment. If only one language is needed, a virtual environment and a lock file are enough.
4. **Editor.** I commit recommended extensions, launch configurations and tasks.
5. **Check.** The next new colleague tests it, and I watch without helping. The build server uses the same files, so they cannot get old without anybody noticing.
6. **Measure.** The goal is "tests run after 30 minutes". I tell the team before and after.

This answer is good, because it begins with evidence, prefers simple solutions, and has a way to see success.

### Exercise

Prepare your own two-minute answer to "How do you find your way in unknown code?" Use a real repository that you do not know, take ten minutes, and write down what you did.

### Solution

An example: "I read the README and start the tests, so I know that it runs. Then I choose one thing that a user can see, for example an error text, and search for it. From there I follow the definition with F12 and the callers with Shift+F12, until I know the way from the request to the database. I set a breakpoint and run that one test, to see real values. I write down five file names and what they do. After an hour, I ask a colleague whether my picture is right." It names steps and tools, and it ends with a person. That is how it works in a real team.

### Key points

- Explain your setup with reasons and not with a list of extensions.
- Prepare a clean profile with a large font for screen sharing.
- Know the difference between search and rename, launch and attach, and user and workspace settings.
- For process questions, begin with observing and end with measuring.

### Questions

Question: What does your development setup look like?
Answer: I name the editor, the kind of work, and two or three choices with a reason: formatter and linter that also run on the build server, shared launch configurations, and shortcuts for moving in code. I add what I would change if the team worked differently.

Question: How do you make sure that your editor shows the same errors as the build?
Answer: The language server and linter must use the same configuration files and versions as the build. So I select the version from the project, keep the rules in the repository, and run the same commands from a task. When they still differ, the build is right, and I look for the difference.

Question: Which feature of your editor do few people know, but you would miss it?
Answer: A good example is the logpoint, which prints values without changing code or restarting a server. Another is the Timeline, which brought back a file that I had never committed. The interviewer wants one concrete story, so I say when it helped me.

## Editor scenarios with full answers
These cases come from daily work. Read each question, answer it aloud, and compare. A good answer first divides the problem, then names a check, and only then a repair.

### Case 1: red in the editor, green in the build

"After a `git pull`, the editor marks fifty errors, but the build passes."

The build and the language server see different states. Probably the pull changed dependencies or the project configuration, and the server still has the old state in memory. So: install the dependencies again, restart the language server, and look again. If the errors stay, compare the versions: which compiler does the editor use, and which does the build? The palette command for choosing the version answers this. Reloading the window is the last step. It often helps, but you do not learn the reason.

### Case 2: the breakpoint is never hit

"I press F5, the program runs, the breakpoint stays grey."

Three questions divide the space:

1. Does this code run at all? A logpoint or a print in the function shows it.
2. Is it this file? An old build, a second copy or a path in a container can be what runs.
3. Is it this process? A web server with automatic reload or a test runner may do the work in a child process.

Then the repair follows: build with source maps, correct the path mapping, or let the debugger follow child processes.

### Case 3: the format war

"Each pull request of one colleague changes hundreds of lines."

Look at one diff. If only white space or quotes differ, another formatter or another version runs on that computer. If every line is changed but looks the same, it is the line endings, CRLF against LF. Solve it for all: formatter configuration with a fixed version in the repository, `.gitattributes` for line endings, a default formatter in the project settings, and a check in the build. Do not solve it by asking the colleague to be careful.

### Case 4: works on the laptop, not over SSH

"With Remote SSH, the tests cannot be started from the editor."

In a remote window, everything runs there. So: is the language extension installed on the remote side? Is the interpreter of the server selected? Do the tests run in the integrated terminal? If they do not, it is not a problem of the editor at all. This last question is always good: **try it in the terminal first**.

### Case 5: a setting in the wrong place

"I committed my settings, and now a colleague's editor has a strange font."

The file `.vscode/settings.json` applies to everybody. Move personal settings to the user settings, remove them from the project file, and agree in the team on what belongs there. If a token was in the file, removing it is not enough, because it stays in the history. It must be made invalid.

### Case 6: a huge repository

"Our repository has two million files, and the editor cannot be used."

- Open only the part you work on, as a folder or as a workspace with several folders.
- Exclude build output and data from watching and searching, and in the configuration of the language server.
- Use sparse checkout, so that Git puts only some folders on your disk.
- Work on a strong remote machine.

Start with the first point. It costs nothing.

### Which answers work

| Weak | Strong |
|---|---|
| "I reinstall VS Code." | "I test with an empty profile, to see whether it is my setup." |
| "I restart the computer." | "I restart the language server and read its output." |
| "It works on my machine." | "I compare versions, environment and configuration." |
| "The tool is bad." | "The tool sees another project than the build does. I look for the difference." |

### Exercise

Answer this one yourself: "Since this morning, saving a TypeScript file takes four seconds. Yesterday it was fine."

### Solution

Something runs at each save, and something changed. First I look at what is set to run on save: the formatter, code actions such as fixing lint problems, and perhaps a watcher that starts a build. I switch off format on save and code actions one after the other and save again. That shows which one is slow. Then: what changed since yesterday? An extension may have been updated, and its page lets me install the earlier version to test. Or `git log -- .vscode package.json` shows a new lint rule or a new linter version. Often a lint rule that needs type information is the reason, because it must analyze the whole project. Then such rules can run in the build and not at each save.

### Key points

- Divide first: editor or project, this extension or all, this process or another.
- Try the same thing in the terminal to see whether the editor is involved at all.
- Ask what changed, and look at the history of the configuration files.
- Repair the cause for the whole team, not only on one computer.

### Questions

Question: After pulling new code, the editor shows many type errors, but the build is fine. What do you do?
Answer: I install the dependencies again and restart the language server, because it may hold the old state. If the errors remain, I check whether the editor uses the compiler version and configuration of the project. The build is my reference.

Question: A pull request shows every line of a file as changed, but the text looks the same. What happened?
Answer: The line endings were changed, usually from LF to CRLF by an editor on Windows. I check with `git diff --ignore-space-at-eol`, restore the endings, and add a `.gitattributes` file so that Git keeps them the same for everyone.

Question: How do you decide whether a problem lies in the editor or in the project?
Answer: I run the same command in a terminal outside of the editor. If it fails there too, the project or the environment is the cause. If it works, I compare what the editor uses: interpreter, environment variables, folder and arguments.

Question: Someone committed an access token in `.vscode/launch.json`. What are the steps?
Answer: First the token is made invalid and replaced, because it must be treated as known. Then it is removed from the file and read from the environment or from a file that is not committed. Cleaning the history can follow, but it does not replace the first step. A secret scanner in the build prevents the next case.
