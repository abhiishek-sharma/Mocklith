---
title: Build a shell and diagnose a machine
level: advanced
---

## Build a small shell: running commands
A shell is an ideal project to connect what you have learned: processes, system calls, descriptors and signals. In this lesson, you build one that runs commands and reports exit codes. The next lesson adds pipes and redirection.

### The plan

A shell repeats four steps:

1. Read a line.
2. Split it into words.
3. If the first word is a built-in command, run it inside the shell itself.
4. Otherwise start a process for it and wait for the result.

A real shell reads the lines from the keyboard. To get the same output each time, our program takes its lines from an array. The last section shows the change to real input.

### Step 1: split a line

`execvp` wants an array of pointers to the words, with a NULL pointer at the end. `strtok` cuts the line at spaces. It writes end markers into the line itself, so the line must be in memory that can be changed.

```c
#include <stdio.h>
#include <string.h>

int split(char *line, char **words, int limit) {
    int count = 0;
    char *word = strtok(line, " \t\n");
    while (word && count < limit - 1) {
        words[count++] = word;
        word = strtok(NULL, " \t\n");
    }
    words[count] = NULL;
    return count;
}

int main(void) {
    char line[] = "  ls  -l /tmp \n";
    char *words[8];
    int count = split(line, words, 8);
    for (int i = 0; i < count; i++)
        printf("%d: %s\n", i, words[i]);
    printf("ends with NULL: %d\n", words[count] == NULL);
    return 0;
}
```

Output:
```text
0: ls
1: -l
2: /tmp
ends with NULL: 1
```

The limit protects against too many words. Without it, a long line would write past the end of the array. An empty line gives a count of 0, and the shell must simply go on.

### Step 2: run a command

Now `fork`, `execvp` and `waitpid` do their work. The `p` in `execvp` means that it searches the folders of the variable `PATH`.

```c
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int run(char **words) {
    if (strcmp(words[0], "cd") == 0)
        return words[1] && chdir(words[1]) == 0 ? 0 : 1;
    pid_t child = fork();
    if (child < 0) return 1;
    if (child == 0) {
        execvp(words[0], words);
        _exit(127);                      /* only reached if exec failed */
    }
    int status;
    waitpid(child, &status, 0);
    if (WIFSIGNALED(status)) return 128 + WTERMSIG(status);
    return WEXITSTATUS(status);
}

int main(void) {
    char *commands[][4] = {
        {"echo", "hello", NULL}, {"cd", "/", NULL}, {"pwd", NULL},
        {"false", NULL}, {"nosuchcommand", NULL},
        {"sh", "-c", "kill -9 $$", NULL},
    };
    for (int i = 0; i < 6; i++) {
        int code = run(commands[i]);
        printf("[%s] exit code %d\n", commands[i][0], code);
        fflush(stdout);
    }
    return 0;
}
```

Output:
```text
hello
[echo] exit code 0
[cd] exit code 0
/
[pwd] exit code 0
[false] exit code 1
[nosuchcommand] exit code 127
[sh] exit code 137
```

Look at the details:

- **`_exit(127)`**: if `execvp` returns, the program was not found. Without this line, the child would continue as a second shell. That is the most famous bug of this project. 127 is the usual code for "command not found".
- **`_exit` and not `exit`**: `exit` would write the output buffers that the child inherited, so text could appear twice.
- **`fflush`** before the next fork, for the same reason.
- **128 + signal**: this is how shells report that a signal ended the program. SIGKILL is 9, so you see 137.

### Why cd must be built in

The current folder belongs to each process. If `cd` were an external program, the child would change its own folder and then end. The shell would stay where it was. The same is true for `exit`, for `export` (environment variables) and for `umask`. A command must be built in if it changes the state of the shell itself.

### Step 3: Ctrl+C

If you press Ctrl+C, the terminal sends SIGINT to all processes of the foreground group. The running command should end, but not the shell. So the shell ignores SIGINT, and the child sets it back to the default between fork and exec:

```c
signal(SIGINT, SIG_IGN);          /* once, at the start of the shell */

if (child == 0) {
    signal(SIGINT, SIG_DFL);      /* ignored signals stay ignored after exec */
    execvp(words[0], words);
    _exit(127);
}
```

The comment matters. A handler function disappears with exec, because its code no longer exists. But "ignore" is kept. Without the second call, the user could not stop any command.

### Step 4: real input

```c
char line[1024];
char *words[64];
while (printf("$ "), fflush(stdout), fgets(line, sizeof line, stdin)) {
    if (split(line, words, 64) == 0) continue;
    if (strcmp(words[0], "exit") == 0) break;
    run(words);
}
```

`fgets` returns NULL at the end of the input, which is what Ctrl+D causes. So the loop ends as in a real shell.

> A command in the background (`sleep 10 &`) is started the same way, but the shell does not wait at once. It must collect the ended child later, for example with `waitpid(-1, &status, WNOHANG)` before each prompt. Otherwise zombies stay behind.

### Exercise

Your shell runs `ls`, and then the prompt appears before the output of `ls`. After you type `exit`, the prompt appears again, and you must type `exit` a second time. Find both bugs.

### Solution

The first: the shell does not wait for the child, or it waits for the wrong one, so it prints the prompt while `ls` is still running. The second: an earlier command was not found, and the child did not call `_exit` after `execvp`. That child runs the loop of the shell too, so there are two shells. The first `exit` ends the inner one.

### Key points

- A shell splits a line, forks, runs exec in the child and waits in the parent.
- After exec, only the error case remains, so call `_exit(127)` there.
- Commands that change the state of the shell, such as cd, must be built in.
- Set signals back to the default in the child before exec.

### Questions

Question: Why is cd a built-in command of the shell and not a program?
Answer: The current directory is part of each process. An external program would change only its own directory and then end, and the shell would not move. So the shell must call chdir itself.

Question: What happens if the child does not exit after a failed exec?
Answer: exec returns only on failure, so the child continues with the code of the shell. There are then two shells that read the same input. The user sees strange double prompts and must exit twice.

Question: How does a shell report that a command was ended by a signal?
Answer: waitpid returns a status that tells whether the child ended normally or by a signal. For a signal, the shell reports 128 plus the number of the signal, for example 137 for SIGKILL and 143 for SIGTERM.

## Build a small shell: pipes and redirection
The shell of the last lesson runs one command at a time. The strength of a Unix shell is that it can connect programs. Both features here use one rule: after exec, a program keeps its open descriptors. It writes to number 1 without knowing where that leads.

### Redirection with dup2

For `ls > files.txt`, the child opens the file and then makes descriptor 1 point to it. `dup2(old, new)` closes `new` if it is open, and makes it a copy of `old`.

```c
#define _GNU_SOURCE
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

int run_into_file(char **words, const char *path) {
    pid_t child = fork();
    if (child == 0) {
        int file = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0644);
        if (file < 0) _exit(1);
        dup2(file, STDOUT_FILENO);
        close(file);
        execvp(words[0], words);
        _exit(127);
    }
    int status;
    waitpid(child, &status, 0);
    return WEXITSTATUS(status);
}

int main(void) {
    char path[] = "/tmp/shell-XXXXXX";
    close(mkstemp(path));
    char *words[] = {"echo", "written by the child", NULL};
    printf("exit code %d\n", run_into_file(words, path));
    FILE *file = fopen(path, "r");
    char text[64];
    printf("file: %s", fgets(text, sizeof text, file));
    fclose(file);
    unlink(path);
    return 0;
}
```

Output:
```text
exit code 0
file: written by the child
```

The redirection happens in the child between fork and exec. So the shell keeps its own output, and `echo` needs no code for files.

| Shell syntax | What the child does |
|---|---|
| `> file` | open with O_TRUNC, dup2 to 1 |
| `>> file` | open with O_APPEND, dup2 to 1 |
| `< file` | open for reading, dup2 to 0 |
| `2> file` | open, dup2 to 2 |
| `2>&1` | dup2(1, 2) |

The order counts. In `cmd > file 2>&1`, descriptor 1 already leads to the file when 2 becomes its copy, so both go there. In `cmd 2>&1 > file`, descriptor 2 becomes a copy of the terminal first. Only the normal output goes to the file.

### A pipeline of any length

For `a | b | c`, the shell needs two pipes and three children. The loop keeps the read end of the previous pipe and passes it to the next command.

```c
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int run_pipeline(char ***commands, int count) {
    int input = STDIN_FILENO, status = 0;
    pid_t last = -1;
    for (int i = 0; i < count; i++) {
        int ends[2] = {-1, STDOUT_FILENO};
        if (i < count - 1 && pipe(ends) < 0) return 1;
        last = fork();
        if (last == 0) {
            if (input != STDIN_FILENO) { dup2(input, 0); close(input); }
            if (ends[1] != STDOUT_FILENO) { dup2(ends[1], 1); close(ends[1]); }
            if (ends[0] >= 0) close(ends[0]);
            execvp(commands[i][0], commands[i]);
            _exit(127);
        }
        if (input != STDIN_FILENO) close(input);
        if (ends[1] != STDOUT_FILENO) close(ends[1]);
        input = ends[0];
    }
    waitpid(last, &status, 0);
    while (wait(NULL) > 0) { }
    return WEXITSTATUS(status);
}

int main(void) {
    char *print[] = {"printf", "pear\\napple\\nfig\\napple\\n", NULL};
    char *sort[] = {"sort", NULL}, *uniq[] = {"uniq", "-c", NULL};
    char **commands[] = {print, sort, uniq};
    printf("exit code %d\n", run_pipeline(commands, 3));
    return 0;
}
```

Output:
```text
      2 apple
      1 fig
      1 pear
exit code 0
```

Go through it for the three commands:

1. The first command has the terminal as input and the write end of pipe 1 as output.
2. The second reads from pipe 1 and writes to pipe 2.
3. The third reads from pipe 2 and writes to the terminal.
4. After each fork, the parent closes the ends that it gave away. If it kept a write end open, `sort` would never see the end of its input, and the pipeline would hang.

All commands run **at the same time**. The parent starts them all and only then waits. If it waited after each one, a first command with more output than the pipe can hold (64 KiB on Linux) would block forever, because nobody reads yet.

The exit code of a pipeline is normally that of the last command. So `false | true` counts as success. In bash, `set -o pipefail` changes this, which is a good idea in scripts.

### What is still missing

A real shell has much more: quotes and variables, patterns such as `*.txt`, `&&` and `||`, functions, and **job control**. For job control, each pipeline gets its own **process group**, and the shell tells the terminal which group is in the foreground. Ctrl+C and Ctrl+Z then reach the whole pipeline and nobody else. The call `setpgid` creates the group, and `tcsetpgrp` gives it the terminal.

The order of work for the full shell: split the line at `|`, take the redirections out of each part, expand variables and patterns, and then run the pipeline.

> Quotes need a real parser that goes through the line character by character. Splitting at spaces breaks as soon as a file name contains one. The same mistake in scripts, an unquoted `$file`, has deleted a lot of data.

### Testing your shell

- `yes | head -1` must end at once. It shows that you close the pipe ends and that SIGPIPE works.
- `cat` with Ctrl+D must return to the prompt.
- `sleep 100` with Ctrl+C must end the command and not the shell.
- `ls /proc/self/fd` should show 0, 1, 2 and the one that `ls` itself opened. More numbers mean that you leak descriptors.
- Run 10,000 short commands in a loop and look for zombies and rising numbers of open files.

### Exercise

`sort big.txt | head -5 > top.txt 2>&1`: how many processes, pipes and opened files does the shell create, and where do error messages of `sort` go?

### Solution

Two processes, one pipe, and one file, which the child for `head` opens. The redirections belong only to `head`, because they are written in its part. So its output and its errors go to `top.txt`. The errors of `sort` still go to the terminal.

### Key points

- Descriptors survive exec, so the child sets up its output before it starts the program.
- dup2 makes a standard descriptor point to a file or a pipe.
- Start all commands of a pipeline first, close unused ends in every process, and wait at the end.
- `2>&1` copies the present target of descriptor 1, so its position in the line matters.

### Questions

Question: How does a shell implement `ls > out.txt`?
Answer: It forks. The child opens out.txt for writing, calls dup2 so that descriptor 1 points to it, closes the extra descriptor and runs exec. ls writes to descriptor 1 as always and knows nothing of the file.

Question: What is the difference between `cmd > log 2>&1` and `cmd 2>&1 > log`?
Answer: Redirections are done from left to right. In the first, descriptor 1 points to the log before descriptor 2 becomes a copy of it, so both go to the log. In the second, descriptor 2 copies the old target, the terminal, and only the normal output goes to the log.

Question: A pipeline in your shell hangs, although the first command has ended. What is the likely bug?
Answer: Some process, usually the shell itself, still has the write end of the pipe open. The reader gets the end of data only when all copies are closed. Close both ends in the parent after the fork, and close unused ends in each child.

Question: Why must a shell start all commands of a pipeline before it waits for any?
Answer: A pipe holds only a limited amount of data. If the first command writes more and the second is not running yet, the first blocks and never ends. The shell would wait forever.

## Diagnosing a slow machine with Linux tools
"The server is slow" is a common report and a common interview question. Random guesses waste time. A fixed method finds the reason faster.

### Look at each resource

For every resource (processor, memory, disk, network), ask three questions:

1. **Utilization**: how busy is it?
2. **Saturation**: is work waiting for it?
3. **Errors**: does it report failures?

A resource can be the problem with 100 percent use, but also with 60 percent if the work comes in bursts. Waiting work is the clearer sign.

### The first two minutes

| Command | What it shows | Warning signs |
|---|---|---|
| `uptime` | Load average for 1, 5, 15 minutes | Load far above the number of cores |
| `dmesg -T \| tail` | Kernel messages | OOM killer, disk errors |
| `vmstat 1 5` | Processor, memory, swap | High `r`, `b`, `si`, `so`, `wa` |
| `mpstat -P ALL 1 3` | Each core | One core at 100 percent, the others idle |
| `pidstat 1 3` | Use for each process | Which program it is |
| `iostat -xz 1 3` | Each disk | High waiting times and queues |
| `free -m` | Memory | Little available |
| `sar -n DEV 1 3` | Network cards | Near the limit of the line |
| `ss -s` | Sockets | Very many connections |

In `vmstat`, `r` counts threads that run or wait for a processor, and `b` counts threads that wait without interruption, usually for a disk. In the processor columns, `us` is user time, `sy` kernel time, `wa` idle time while a disk request is open, and `st` steal time.

```python
def first_guess(cores, r, b, us, sy, wa, si, so):
    if si + so > 0 and b > 0:
        return "memory: pages move to and from swap"
    if r > cores and us + sy > 90:
        return "processor: threads wait for a core"
    if wa > 20 or b > 1:
        return "storage: threads wait for the disk"
    return "not this machine: look at locks and at other services"


print(first_guess(4, r=14, b=0, us=93, sy=6, wa=0, si=0, so=0))
print(first_guess(4, r=1, b=9, us=5, sy=5, wa=70, si=0, so=0))
print(first_guess(4, r=2, b=8, us=6, sy=20, wa=60, si=900, so=1400))
print(first_guess(4, r=0, b=0, us=3, sy=1, wa=0, si=0, so=0))
```

Output:
```text
processor: threads wait for a core
storage: threads wait for the disk
memory: pages move to and from swap
not this machine: look at locks and at other services
```

The function is a rough sketch of the thinking and not a replacement for it. The last case is important: a slow service on an idle machine waits for something else, such as a lock, a database or a remote service.

### Going deeper

**High user time.** Find the program with `pidstat`, then the function with a profiler. `perf top` shows the hottest functions of the whole system, and `perf record -g -p 4321` followed by `perf report` shows where one process spends its time.

**High system time.** The kernel works a lot for somebody. Count the calls with `strace -c -p 4321`. Many tiny reads, many new processes or many new connections are typical. Be careful: strace slows the process down strongly. On a busy production system, use `perf trace` or tools based on eBPF.

**Waiting for the disk.** `iotop` or `pidstat -d` shows who reads and writes. Is it a backup, a log that grows, or a missing index in a database?

**A single thread.** `top -H -p 4321` lists the threads of a process. One thread at 100 percent in a program with 16 cores available means that the program cannot use the others.

**A program that does nothing.** Look at what it waits for:

```bash
cat /proc/4321/wchan; echo            # the kernel function it sleeps in
sudo cat /proc/4321/stack             # the kernel stack, needs root
strace -p 4321                        # the call it is in now
gdb -p 4321 -batch -ex 'thread apply all bt'   # stacks of all threads
```

A call `futex(...)` that does not return means that it waits for a lock. `read(5, ...)` waits for data, and `ls -l /proc/4321/fd/5` tells you from which file or socket.

### Limits

A machine can be idle and still refuse work, because a limit was reached. Check the open files (`ulimit -n`, `/proc/4321/limits`), the number of processes, the ports for outgoing connections, and the limits of the control group. For a container, look at `cpu.stat` in its group: `nr_throttled` counts the periods in which it was stopped.

### Work like a scientist

1. Write down what "slow" means: which request, how slow, since when, for whom.
2. Ask what changed: a release, more traffic, a full disk, a job at a certain time.
3. Make one guess and one test that could prove it wrong.
4. Change one thing at a time, and measure before and after.

> Averages hide problems. If 1 percent of the requests take 5 seconds, the average may look fine. Look at the slowest 5 percent and 1 percent (the p95 and p99 values).

### Exercise

A web server with 8 cores answers slowly. `vmstat` shows r = 1, b = 0, us = 12, sy = 2, wa = 0, si = so = 0. `top -H` shows one thread of the server at 99 percent. What is going on, and what would you do next?

### Solution

The machine has much free power: 12 percent of 8 cores is about one core. One thread does all the work, and the requests wait for it. Typical reasons are an event loop with a heavy calculation, a global lock or a single worker. Take a profile of this thread with `perf` or the profiler of the language. Then move the calculation to other workers or start one process for each core.

### Key points

- Check each resource for utilization, saturation and errors, in a fixed order.
- vmstat separates four cases quickly: processor, disk, swap, or waiting for something else.
- strace -c, perf and thread stacks show what one process does.
- State what slow means, test one guess at a time, and look at the slowest requests, not only the average.

### Questions

Question: A server is slow. Which steps do you take in the first minutes?
Answer: I ask what is slow and since when, then look at load, kernel messages, processor, memory, swap, disk and network with uptime, dmesg, vmstat, iostat, free and ss. That shows which resource is saturated. Then I find the process with pidstat or iotop and look into it with a profiler or strace.

Question: The processors are idle, but requests take seconds. What could be the reason?
Answer: The threads wait for something outside the processor: a lock, a slow database, a remote service, a full connection pool or a limit. Thread stacks and the system call in which the threads sleep show what they wait for.

Question: What does a high `wa` value in vmstat mean?
Answer: Processors were idle while at least one disk request was open. It suggests that programs wait for storage. A low value does not prove the opposite, because other work can fill the idle time, so look at the waiting time per device in iostat too.

Question: Why should you not run strace on a busy production process without thinking?
Answer: strace stops the process twice for each system call, so a program with many calls can become many times slower. Use a short time or a filter, or use tools with less overhead such as perf or eBPF programs.
