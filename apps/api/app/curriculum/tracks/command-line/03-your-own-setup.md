---
title: Making the terminal your own
level: intermediate
---

## Environment variables and PATH
You install a tool, the installer says that all went well, and the shell answers `command not found`. Behind this common moment is one variable, `PATH`. This lesson explains variables in the shell and then this one in detail.

### Variables

A **shell variable** is a name with a text value. You set it without spaces around the `=`, and you read it with a `$`:

```bash
city="Oslo"
echo "I am in $city"
echo 'I am in $city'
```

Output:
```text
I am in Oslo
I am in $city
```

Double quotes replace variables with their value. Single quotes keep every character as it is. Use double quotes around a variable as a habit, because a value with spaces otherwise falls into several arguments.

### The environment

An ordinary shell variable exists only in this shell. With `export` it becomes an **environment variable**, which every program that you start receives as a copy.

```bash
color=red
export size=large
bash -c 'echo "color=[$color] size=[$size]"'
LANGUAGE_CODE=de bash -c 'echo "code=$LANGUAGE_CODE"'
echo "after: [$LANGUAGE_CODE]"
```

Output:
```text
color=[] size=[large]
code=de
after: []
```

`bash -c` starts a second shell, a child of the first. It sees only the exported variable. The fourth line sets a variable for **one command** only, which is handy for a test.

The copy goes in one direction. A child can never change the environment of its parent. That is why a script that contains `cd` or `export` does not change your terminal. To run the lines of a file in the **current** shell, use `source file`.

| Variable | Holds |
|---|---|
| `HOME` | your home folder |
| `USER` | your user name |
| `PATH` | where to look for programs |
| `SHELL` | your login shell |
| `EDITOR` | the editor that tools open for you |
| `LANG` | language and text encoding |

`env` prints all of them. Programs use such variables for settings, for example `PORT=8080` or `NO_COLOR=1`.

### How the shell finds a program

When you type `python3`, the shell does not search the whole disk. It goes through the folders in `PATH`, from left to right, and starts the first program with this name.

```bash
echo "$PATH" | tr ':' '\n'
type -a python3
```

The first line prints the folders one below the other, because a `:` separates them. Windows uses `;`. The second line shows every match in order. This explains three things:

- `command not found`: no folder in the list holds the program.
- The wrong version starts: another folder comes earlier in the list.
- You must write `./build.sh` for a script in the current folder, because that folder is not in the list. This is a protection. Otherwise a file named `ls` in a downloaded folder could run in place of the real one.

### Adding a folder

```bash
mkdir -p tools
printf '#!/bin/sh\necho "hi from my tool"\n' > tools/greet
chmod +x tools/greet
export PATH="$PWD/tools:$PATH"
greet
```

Output:
```text
hi from my tool
```

`chmod +x` marks the file as a program. The fourth line builds a new value from the new folder, a colon and the **old value**. If you forget `$PATH` at the end, the shell finds nothing any more, not even `ls`. Do not panic when that happens: close the window and open a new one, because the change was only in this shell.

To keep a change, write the line into the settings file of your shell, which is the next lesson. On Windows you can set it in the system settings under "environment variables", and a terminal that is already open must be started again.

> A program reads the environment when it starts. After you change a variable, start the program again, or it will keep the old value. This includes your editor and its built-in terminal.

### Exercise

Two folders, `v1` and `v2`, each hold a program `app` that prints its version. Show that the order in PATH decides which one runs.

### Solution

```bash
mkdir v1 v2
printf '#!/bin/sh\necho "version 1"\n' > v1/app
printf '#!/bin/sh\necho "version 2"\n' > v2/app
chmod +x v1/app v2/app
PATH="$PWD/v1:$PWD/v2:$PATH"
app
PATH="$PWD/v2:$PATH"
app
```

Output:
```text
version 1
version 2
```

After the second change, `v2` comes first. The older entry is still in the list, but later.

### Key points

- `export` passes a variable on to programs that you start, and a child cannot change its parent.
- The shell searches the folders of `PATH` from left to right and takes the first match.
- `type -a name` shows all matches and explains wrong versions.
- When you extend `PATH`, always keep the old value in the new one.

### Questions

Question: What happens when you type a command name and press Enter?
Answer: The shell first checks whether the name is an alias, a function or a built-in command. If not, it goes through the folders in `PATH` from left to right and starts the first executable file with that name. If there is none, you get `command not found`.

Question: Why does a script that runs `cd /tmp` not change the folder of your terminal?
Answer: The script runs in a child process with its own working directory and its own copy of the environment. When it ends, nothing goes back to the parent. `source script.sh` runs the lines in the current shell and would change it.

Question: After you installed a newer version of a tool, the old one still starts. How do you investigate?
Answer: `type -a tool` lists all copies in the order of `PATH`. If the old one comes first, I move the folder of the new one forward or remove the old installation. I also open a new terminal, since a shell can remember the place of a program it has already used.

Question: What is the difference between single and double quotes in Bash?
Answer: Inside double quotes the shell still replaces variables and command results. Inside single quotes nothing is replaced. Both keep spaces together as one argument.

## Startup files, aliases and small functions
Everything you set in a shell is gone when you close it. To keep a setting, put it into a file that the shell reads at each start. With twenty good lines there, your terminal fits your work.

### Which file

| Shell | File for your settings |
|---|---|
| Zsh | `~/.zshrc` |
| Bash on Linux | `~/.bashrc` |
| Bash on macOS | `~/.bash_profile` |
| PowerShell | the file named in `$PROFILE` |

The two Bash files have a reason. A **login shell** is the first shell of a session, such as the one after a remote login, and it reads `~/.bash_profile` or `~/.profile`. Other interactive shells read `~/.bashrc`. Most people let the first file load the second one, so that both kinds behave the same:

```bash
# in ~/.bash_profile
if [ -f ~/.bashrc ]; then
  source ~/.bashrc
fi
```

After a change, run `source ~/.zshrc` or open a new window. Keep one window open while you edit these files. If a mistake breaks new shells, you still have a working one to repair it.

Scripts do **not** read these files. So an alias from there does not exist in a script, and a scheduled job does not have your `PATH`.

### Aliases

An **alias** is a short name for a longer command.

```bash
alias ll='ls -lah'
alias gs='git status --short --branch'
alias ..='cd ..'
alias rm='rm -i'
```

`alias` alone lists them all, and `unalias gs` removes one. To use the original once, write `\rm` or `command rm`.

Think before you change the meaning of a standard name such as `rm`. You get used to the question, and on another machine it is missing. Many people prefer a new name, such as `del='rm -i'`.

### Functions, when an argument belongs in the middle

An alias only replaces the first word, so arguments come at the end. When you need them elsewhere, write a function. `$1` is the first argument.

```bash
mkcd() {
  mkdir -p "$1" && cd "$1"
}

backup() {
  cp -r "$1" "$1.bak"
}

mkcd demo/one
pwd | tail -c 10
echo "v1" > app.conf
backup app.conf
ls
```

Output:
```text
/demo/one
app.conf
app.conf.bak
```

`mkcd` must be a function, or at least an alias, because a script could not change your folder. When a function grows past ten lines, move it to a script file in a folder of your own, such as `~/bin`, and add that folder to `PATH`.

### A good starting file

```bash
export EDITOR="nano"
export PATH="$HOME/bin:$PATH"

HISTSIZE=50000          # lines kept in memory
SAVEHIST=50000          # Zsh: lines kept in the file
HISTFILESIZE=50000      # Bash: lines kept in the file

alias ll='ls -lah'
alias gs='git status --short --branch'

[ -f ~/.shell_local ] && source ~/.shell_local
```

The last line loads a second file if it exists. Put things there that belong to one computer only, and never share that file. Then you can keep the main file in a Git repository and use it on every machine. People call such files **dotfiles**, because their names begin with a dot. Before you publish them, check that they hold no passwords, tokens or internal server names.

### The prompt

A useful prompt shows the folder and the Git branch. You can build one yourself in the variable `PS1`, or install a ready prompt program. More is not better: a prompt that asks slow programs for information makes each Enter slow.

> If a new terminal takes seconds to open, something in the startup file is slow. Comment out half of the lines, open a new window, and repeat until you have found the line.

### Exercise

Write a function `count` that takes the ending of a file name, such as `txt`, and prints how many files with this ending are in the current folder and below.

### Solution

```bash
count() {
  find . -type f -name "*.$1" | wc -l | tr -d ' '
}

mkdir -p docs/old
touch a.txt docs/b.txt docs/old/c.txt docs/d.md
count txt
count md
```

Output:
```text
3
1
```

An alias could not do this, because the argument belongs inside the quotes in the middle of the command. The pattern is in double quotes, so `$1` is replaced but the star is not expanded by the shell.

### Key points

- Zsh reads `~/.zshrc`, interactive Bash reads `~/.bashrc`, and a Bash login shell reads `~/.bash_profile` or `~/.profile`.
- Aliases shorten a command, and functions can place arguments anywhere.
- Scripts and scheduled jobs do not see these settings.
- Share your dotfiles, but keep secrets and machine settings in a separate file.

### Questions

Question: When do you write a function in place of an alias?
Answer: When an argument has to go somewhere other than the end, when there are several steps, or when I need a condition. An alias is only a replacement for the first word of a command.

Question: An alias works in your terminal but not in a script. Why?
Answer: The script runs in a new, non-interactive shell. It does not read the interactive startup file, and Bash does not expand aliases in scripts by default. A script should contain the full command.

Question: You set a variable in `~/.bashrc`, but a program started by a scheduler does not see it. What do you do?
Answer: The scheduler does not start an interactive shell, so the file is not read. I set the variable where the job is defined, or at the top of the script. Settings for services do not belong in personal shell files.

## Installing tools with package managers
Downloading an installer from a web page works for one tool. For twenty tools on several machines it does not. A **package manager** installs, updates and removes programs with one command and also brings in what each program depends on.

### One per system

| System | Tool | Install | Update all |
|---|---|---|---|
| Debian, Ubuntu | apt | `sudo apt install jq` | `sudo apt update && sudo apt upgrade` |
| Fedora, RHEL | dnf | `sudo dnf install jq` | `sudo dnf upgrade` |
| Arch | pacman | `sudo pacman -S jq` | `sudo pacman -Syu` |
| macOS, also Linux | Homebrew | `brew install jq` | `brew update && brew upgrade` |
| Windows | winget | `winget install jqlang.jq` | `winget upgrade --all` |

The words are nearly the same everywhere: `search`, `install`, `remove` or `uninstall`, `list`. With `apt`, the command `update` only refreshes the **list** of packages, and `upgrade` installs newer versions. A common beginner error is `Unable to locate package`, because the list was never refreshed.

`sudo` runs one command with administrator rights, since system folders belong to the administrator. It asks for **your** password and shows nothing while you type, not even stars. Homebrew is different. It works in its own folder and must run **without** `sudo`.

### System packages and language packages

There is a second kind of package manager: the ones for a programming language, such as `pip` for Python, `npm` for JavaScript and `cargo` for Rust. Use each for its purpose:

- Programs that you use on the machine: the system's package manager.
- Libraries for a project: the manager of the language, with the versions written in a file in the project.

Do not install Python libraries into the Python of the operating system. Other programs depend on it, and newer Linux versions refuse it with the message `externally-managed-environment`. Create a virtual environment for each project:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install requests
deactivate
```

`activate` puts the folder `.venv/bin` at the front of `PATH`. You already know how this works, so there is no magic in it. That is also why it must be run with `source`. In PowerShell the command is `.venv\Scripts\Activate.ps1`.

### Several versions side by side

One project needs Node.js 20 and another needs 22. A **version manager** installs several versions and switches between them, usually by a small file in the project that names the version. They work by changing `PATH` or by placing small starter programs in it. When the wrong version runs, `type -a node` shows who wins.

### Tools worth installing

| Tool | For |
|---|---|
| `git` | version control |
| `ripgrep`, `fd` | fast search |
| `jq` | reading JSON |
| `fzf` | choosing from a list by typing letters |
| `tmux` | several terminals in one, which survive a lost connection |
| `shellcheck` | finding mistakes in shell scripts |

Install a tool when you have the problem that it solves. A long list of tools that you never learned does not make you faster.

### Installing safely

Some projects tell you to run a line such as `curl https://example.com/install.sh | sh`. It downloads a program and runs it with your rights at once, without a look inside. If you must use it, take two steps:

```bash
curl -fsSLo install.sh https://example.com/install.sh
less install.sh
sh install.sh
```

Prefer the package manager, because its packages are signed and can be removed cleanly. Check the exact name of a package as well. Attackers publish packages with names that differ from a known one by a letter.

### A list for a new machine

Write your tools into a file, so that a new computer is ready in minutes. Homebrew reads a `Brewfile` with `brew bundle`, `winget export` and `winget import` do it on Windows, and on Linux a short script with one `apt install` line is enough.

### Exercise

You start in a team that uses Ubuntu servers and Mac laptops. Write the commands that install `jq` and `tree` on each, and one command that proves that a tool is there.

### Solution

```bash
# Ubuntu
sudo apt update
sudo apt install -y jq tree

# macOS
brew install jq tree

# both
jq --version
command -v tree
```

`-y` answers the question "Do you want to continue?" with yes, which is needed in scripts. `command -v tree` prints the path of the program, or nothing and a failure status when it is missing.

### Key points

- Use the system's package manager for programs and the language's own manager for project libraries.
- With `apt`, `update` refreshes the list and `upgrade` installs new versions.
- A virtual environment works by putting its folder first in `PATH`.
- Read an install script before you run it, and check the package name.

### Questions

Question: What is the difference between `apt update` and `apt upgrade`?
Answer: `apt update` downloads the current list of available packages and versions. `apt upgrade` installs newer versions of what is already there. Without a fresh list, an install can fail or pick an old version.

Question: Why should you not run `pip install` against the system Python?
Answer: Parts of the operating system use that Python and its libraries, so a changed version can break them. Two projects may also need different versions of the same library. A virtual environment for each project avoids both problems.

Question: What do you think of `curl ... | sh` as an installation method?
Answer: It runs code from the network with my rights before I have seen it, and there is no clean way to update or remove the result. I prefer the package manager. If there is no package, I download the script, read it, and then run it.

## Running programs: stopping, background and ports
A development server runs in your terminal, and now the terminal is blocked. Or you start it and read `Address already in use`. This lesson is about programs that are running: how to see them, stop them, and free a port.

### Foreground and background

A command normally runs in the **foreground**: the shell waits, and the program gets your keys. You have several ways to go on working:

- Open a second tab or window. This is the simplest way.
- Put `&` at the end of the line, and the program starts in the **background**.
- Press Ctrl+Z to pause a running program. Then `bg` lets it go on in the background, and `fg` brings it back.
- `jobs` lists the programs that this shell started.

```bash
sleep 30 &
sleep 40 &
jobs | wc -l | tr -d ' '
kill %1 %2
wait 2> /dev/null
echo "both ended"
```

Output:
```text
2
both ended
```

`sleep 30` only waits for 30 seconds, so it is a good stand-in for a server. `%1` means job number 1 of this shell.

> Ctrl+C **ends** the program and Ctrl+Z only **pauses** it. A paused server still holds its port and its memory. Beginners often press Ctrl+Z, see a prompt, and think that the program is gone.

### Processes

A running program is a **process**, and each has a number, the **PID**.

```bash
ps aux | grep node
pgrep -fl node
top
```

`ps aux` lists all processes with their user, PID, CPU and memory use and command line. `pgrep -fl` searches by name. `top` shows a live list and ends with `q`. The first command often prints itself too, because the `grep` has the word in its own command line.

### Stopping a process

`kill 4312` sends the process a **signal**, a small message. By default it is TERM: "please end". The program can save its data and close its connections first. If it does not react after some seconds, `kill -9 4312` sends KILL, which the system carries out without asking the program. Use it last, because half-written files and locks may stay behind.

| Key or command | Signal | Meaning |
|---|---|---|
| Ctrl+C | INT | the user wants to stop |
| `kill PID` | TERM | please end |
| closing the window | HUP | the terminal is gone |
| `kill -9 PID` | KILL | end now, no cleanup |

`pkill -f "vite"` sends TERM to all processes whose command line contains the word. Look with `pgrep -fl` first, so that you do not hit others.

### Freeing a port

A server listens on a **port**, a number on your machine. Only one program at a time can normally use the same port. When you see `Address already in use`, find the owner:

```bash
lsof -i :3000
ss -ltnp | grep 3000
```

`lsof` works on macOS and Linux, and `ss` on Linux. The answer contains the PID. Usually it is an old server of your own, which you paused or left in another window. End it with `kill`. If the port belongs to something you do not know, do not kill it. Start your server on another port.

In PowerShell: `Get-NetTCPConnection -LocalPort 3000` shows the owner's number, and `Stop-Process -Id 4312` ends it.

### When the terminal closes

Programs that you started from a terminal normally get the HUP signal when it closes, and end. For a long job on a remote machine use `tmux`, which you will learn in the next chapter. For something that should always run, use a real service manager, and not a background job.

### Exercise

Start `sleep 100` in the background, remember its PID, end it politely, and print whether the process still exists.

### Solution

```bash
sleep 100 &
pid=$!
kill "$pid"
wait "$pid" 2> /dev/null
if kill -0 "$pid" 2> /dev/null; then
  echo "still running"
else
  echo "gone"
fi
```

Output:
```text
gone
```

`$!` is the PID of the last background command. `kill -0` sends no signal and only tests whether the process exists.

### Key points

- `&` starts in the background, Ctrl+Z pauses, `bg` continues there and `fg` brings back.
- Ctrl+Z does not end a program, so its port stays in use.
- Try `kill` before `kill -9`, because only the first one lets the program clean up.
- `lsof -i :3000` shows which program holds a port.

### Questions

Question: Your server does not start and says that the address is in use. What do you do?
Answer: I look for the process that listens on the port with `lsof -i :PORT`, or `ss -ltnp` on Linux. If it is an old copy of my server, I end it with `kill`. If it is something else, I pick another port, because I should not stop programs that I do not know.

Question: What is the difference between Ctrl+C and Ctrl+Z?
Answer: Ctrl+C sends INT, which normally ends the program. Ctrl+Z only pauses it, so it keeps its memory, files and ports, and I can continue it with `fg` or `bg`.

Question: Why is `kill -9` not the first choice?
Answer: The program cannot catch KILL, so it cannot finish writing, close connections or remove lock files. A plain `kill` sends TERM and gives it the chance to do so. I use `-9` only when the program does not react.

## The command line on Windows
Teams mix systems, and course material usually assumes Linux or macOS. On Windows you have two good ways to work: PowerShell, the shell of the system, and WSL, a real Linux inside Windows. You should be able to use both.

### Four names that get confused

| Name | What it is |
|---|---|
| Windows Terminal | the window with tabs, which can show any of the shells below |
| Command Prompt, `cmd` | the old shell, with files that end in `.bat` |
| Windows PowerShell 5.1 | comes with Windows, command `powershell` |
| PowerShell 7 | the newer version for all systems, installed separately, command `pwsh` |

Install PowerShell 7 with `winget install Microsoft.PowerShell`. When you read instructions, check for which of these shells they were written. `set NAME=value` is for `cmd`, `$env:NAME = "value"` is for PowerShell, and `export NAME=value` is for Bash and Zsh.

### The same task in both worlds

| Task | Bash, Zsh | PowerShell |
|---|---|---|
| list with details | `ls -la` | `Get-ChildItem -Force` |
| print a file | `cat a.txt` | `Get-Content a.txt` |
| last lines, follow | `tail -f a.log` | `Get-Content a.log -Tail 10 -Wait` |
| search text | `grep -rn word .` | `Get-ChildItem -Recurse \| Select-String word` |
| delete a folder | `rm -r old` | `Remove-Item -Recurse old` |
| create an empty file | `touch a.txt` | `New-Item a.txt` |
| read a variable | `echo $HOME` | `$env:USERPROFILE` |
| set a variable | `export PORT=80` | `$env:PORT = "80"` |
| where is a program | `type -a git` | `Get-Command git -All` |
| ignore errors | `2> /dev/null` | `2> $null` |

PowerShell on Windows has short names such as `ls`, `cat`, `cp`, `mv`, `rm`, `pwd` and `cd`. They look like the Unix commands, but behind them are PowerShell commands with other options. `ls` works, `ls -la` does not. `rm -r old` works, `rm -rf old` does not. In Windows PowerShell 5.1, `curl` is also such a short name for another command, so write `curl.exe` to get the real one.

PowerShell passes objects, not text, and this makes some tasks clearer:

```powershell
Get-ChildItem -Recurse -File |
  Where-Object Length -gt 10MB |
  Sort-Object Length -Descending |
  Select-Object -First 5 Name, Length
```

It lists the five largest files above 10 MB. No column has to be cut out of text.

### Scripts that are not allowed to run

PowerShell may refuse a script with the message that running scripts is disabled. This is the **execution policy**. For your own user, `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` allows local scripts and asks for a signature on downloaded ones. On a company computer the administrator may control this, so ask there.

### WSL: Linux inside Windows

The Windows Subsystem for Linux runs a real Linux kernel in a light virtual machine. `wsl --install` sets it up with Ubuntu, and a restart may be needed. Then `wsl` opens a Bash prompt, and everything in this course works as written, including `apt`.

Three rules avoid most trouble:

1. Keep projects that you build with Linux tools in the **Linux** file system, such as `~/projects`. The Windows disk is reachable at `/mnt/c`, but access to it from Linux is much slower.
2. Use Linux tools on Linux files and Windows tools on Windows files. Do not install the same project's packages from both sides, because native parts differ.
3. From a WSL prompt, `explorer.exe .` opens the current folder in the Windows file manager.

### Line endings

Windows programs often end a line with two characters, CRLF, and Linux with one, LF. Git can convert them. A file `.gitattributes` in the repository with the line `* text=auto` and, for scripts, `*.sh text eol=lf`, makes the rule the same for everyone.

### Which one should you use?

Use PowerShell to manage Windows itself. Use WSL when your software will run on Linux servers, or when the project's scripts are written for Bash. Git for Windows also brings a small Bash, "Git Bash", which is enough for Git and simple scripts but is not a full Linux.

### Exercise

A project's instructions say: `export API_URL=http://localhost:8000`, `cp .env.example .env`, `rm -rf dist`, `cat README.md | head -n 5`. Write the PowerShell commands.

### Solution

```powershell
$env:API_URL = "http://localhost:8000"
Copy-Item .env.example .env
Remove-Item -Recurse -Force dist
Get-Content README.md -TotalCount 5
```

The variable lives only in this window, as with `export`. `-Force` stands for the `f` in `-rf`, and `-TotalCount` reads only the first lines.

### Key points

- Windows Terminal is a window, and PowerShell, `cmd` and WSL's Bash are shells inside it.
- PowerShell's `ls` and `rm` are other commands than the Unix ones, so Unix options fail.
- Keep Linux projects inside the WSL file system for speed.
- Fix line endings with `.gitattributes` in the repository.

### Questions

Question: When would you choose WSL and when PowerShell?
Answer: WSL when the software runs on Linux in production or the project uses Bash scripts, because the tools and paths are then the same. PowerShell for managing Windows, its services and Microsoft products, because it works directly with their objects.

Question: A build inside WSL is very slow for one developer. What would you ask first?
Answer: Where the project lies. If it is under `/mnt/c`, each file access crosses from Linux to the Windows file system. Moving the project to the Linux home folder usually solves it.

Question: Why does `rm -rf build` fail in PowerShell, although `rm` exists there?
Answer: On Windows, `rm` is only a short name for `Remove-Item`, which has its own options. `-rf` is not one of them. The right form is `Remove-Item -Recurse -Force build`.
