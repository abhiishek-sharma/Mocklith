---
title: What an operating system does
level: basic
---

## The jobs of an operating system
Think about a computer with no operating system. Your program would have to know the exact model of the disk to save a file. It would have to draw each letter on the screen by itself. If it had an endless loop, nothing else could run until you pulled the plug. Two programs could write over each other's memory. An **operating system** (OS) is the software that solves these problems for all programs at once.

It has two main jobs.

- **It hides the hardware behind simple ideas.** A program sees files, not disk sectors. It sees a private memory, not memory chips. It sees a network connection, not a network card. These simple views are called **abstractions**.
- **It shares the hardware.** Many programs want the processor, the memory, the disk and the network at the same time. The OS decides who gets what, when and how much, and it keeps programs from harming each other.

### The main ideas and the hardware behind them

| Hardware | What a program sees | What the OS does |
|---|---|---|
| Processor (CPU) | A process or thread that runs | Scheduling: choosing who runs next |
| Memory (RAM) | A private address space | Mapping, protection, taking memory back |
| Disk or SSD | Files and folders | File system, caching, free space |
| Network card | Sockets | Protocols, buffers, sharing the card |
| Other devices | Files, events or special calls | Drivers |

Most of this course follows that table. First the processor, then memory, then storage and devices, and then how all of it is protected.

### The kernel and the rest

The **kernel** is the central program of the OS. It is loaded when the machine starts, stays in memory until the machine stops, and has full control of the hardware. Everything else runs on top of it: the shell where you type commands, the window system, system services, and your own programs. People often say "operating system" for the whole package. In an interview, be exact: Linux is a kernel, and a Linux distribution is that kernel plus libraries, tools and services.

```text
 your programs      browser, editor, database, shell
 libraries          C library, language runtimes
 ------------------ border: system calls -------------------
 kernel             processes, memory, files, network, drivers
 ------------------ border: machine instructions -----------
 hardware           CPU, RAM, disk, network card
```

A program crosses the first border only through **system calls**, which are requests to the kernel. The next two lessons explain how that border works.

### How kernels are built

Designers disagree about how much should be inside the kernel.

- A **monolithic kernel** keeps scheduling, memory, file systems, network and drivers in one large program. A call from one part to another is a plain function call, so it is fast. The price is that a bug in one driver can crash the whole system. Linux is monolithic, but it can load and remove parts, called **modules**, while it runs.
- A **microkernel** keeps only the minimum inside: basic scheduling, memory mapping and message passing. File systems and drivers run as normal programs. A failed driver can be restarted, and the trusted part is small. The price is more messages between parts. Microkernels are common in embedded and safety systems.
- A **hybrid kernel** mixes both. The kernels of Windows and macOS are usually described this way: their design has separate parts, but most of them run inside the kernel for speed.

> Loadable modules do not make a kernel a microkernel. A Linux module runs inside the kernel with full rights, so a bug in it can still crash everything.

### Kinds of operating systems

You will also meet these terms.

- **Batch system**: runs jobs one after another without a user waiting. The goal is to keep the machine busy.
- **Multiprogramming**: several programs are in memory. When one waits for the disk, another uses the processor.
- **Time sharing** (multitasking): the processor switches so often that every user or program feels that it has its own machine.
- **Real-time system**: a result that comes too late is a wrong result. A **hard** real-time system must never miss a deadline, as in an airbag. A **soft** one may miss a few, as in video playback.
- **Distributed system**: many machines work together and look like one to the user.

### Why this matters to an application developer

The OS decides many things that you see in production. A program is slow because it waits for the disk and not because of its code. A service dies without a log line because the kernel ended it. A server refuses new clients because a limit on open files was reached. You can solve such problems only if you know what the kernel does for you.

### Exercise

For each event, name the part of the OS that is responsible: (a) the music keeps playing while you compile code, (b) a program crashes and the others keep running, (c) you plug in a keyboard of a new brand and it works, (d) a saved file is still there after a restart.

### Solution

(a) The scheduler shares the processor between both programs. (b) Memory protection keeps the crash inside one process. (c) A device driver hides the differences between keyboards behind one interface. (d) The file system stores the data on a device and finds it again by name.

### Key points

- An OS hides hardware behind simple ideas and shares it safely between programs.
- The kernel is the part with full control, and everything else asks it through system calls.
- Monolithic kernels are fast, microkernels isolate their parts, and hybrids mix both.
- Linux is monolithic with loadable modules.

### Questions

Question: What is the difference between an operating system and a kernel?
Answer: The kernel is the core program that runs with full hardware rights and manages processes, memory, files and devices. The operating system is the kernel plus the libraries, tools and services around it. Linux on its own is a kernel, and a distribution is a complete operating system.

Question: Compare a monolithic kernel with a microkernel.
Answer: A monolithic kernel runs file systems, drivers and networking inside the kernel, so its parts call each other quickly, but a driver bug can bring down the system. A microkernel keeps only the basics inside and runs the rest as normal processes. That isolates failures, but it needs more messages and switches between parts.

Question: What is the difference between multiprogramming and time sharing?
Answer: Multiprogramming keeps several programs in memory and switches when the running one has to wait, so that the processor stays busy. Time sharing also switches after a short time slice, even if the program could go on, so that each user gets a quick response.

Question: Does a real-time system mean a fast system?
Answer: No. It means a predictable one. What counts is that a task finishes before its deadline every time. A slower system with a guaranteed limit can be right for real time, while a fast one with rare long delays is not.

## User mode, kernel mode and interrupts
If every program could run every instruction, one program could switch off the disk or read another program's passwords. So the processor itself enforces a border. It has at least two **modes**, also called privilege levels or rings.

- In **user mode**, a program can calculate, jump and use its own memory. Instructions that control the hardware are forbidden.
- In **kernel mode**, all instructions are allowed.

A small piece of state in the processor says which mode is active. On x86 processors, user mode is ring 3 and kernel mode is ring 0. If a program in user mode tries a forbidden instruction, the processor does not run it. It stops the program and calls the kernel, which normally ends the program.

### Three ways into the kernel

A program cannot simply jump into kernel code. The processor enters kernel mode only through a few controlled doors, and each door leads to an address that the kernel chose when the machine started.

| Door | Who causes it | Example | Timing |
|---|---|---|---|
| **System call** | The program, on purpose | Open a file | At a known instruction |
| **Exception** (fault) | The program, usually not on purpose | Divide by zero, touch forbidden memory | At a known instruction |
| **Interrupt** | A device or timer | A key press, a network packet, a timer tick | At any moment |

System calls and exceptions are **synchronous**: the running instruction causes them. Interrupts are **asynchronous**: they have nothing to do with the program that happens to run. People often use the word **trap** for the synchronous kinds.

### What happens at an interrupt

- The device sends a signal to the processor.
- The processor finishes the current instruction, saves where it was, and changes to kernel mode.
- It looks up the number of the interrupt in a table, the **interrupt vector table**, and jumps to the handler that the kernel registered there.
- The handler saves the remaining registers, does a small amount of urgent work, and tells the device that it is done.
- The kernel restores the registers and returns to user mode. The program continues and never notices.

A handler should be short, because further interrupts may have to wait while it runs. So Linux splits the work. The **top half** runs at once and only takes the data from the device. The **bottom half** runs a little later with interrupts enabled and does the longer part, such as handling the content of a packet.

### Why the timer is so important

How does the kernel stop a program with an endless loop? The program never calls the kernel by itself. The answer is the **timer interrupt**. Before the kernel starts a program, it sets a hardware timer. When the time is over, the timer interrupts the program and the kernel is in control again. It can then give the processor to another program. This is the base of **preemptive** multitasking. Without it, all programs would have to give up the processor freely, which is called **cooperative** multitasking, and one bad program would freeze the machine.

A program can set such a timer for itself and see the idea at work. Here the kernel interrupts an endless loop and calls a function.

```python
import signal


class TimeUp(Exception):
    pass


def on_timer(number, frame):
    raise TimeUp


signal.signal(signal.SIGALRM, on_timer)
signal.setitimer(signal.ITIMER_REAL, 0.1)
count = 0
try:
    while True:
        count += 1
except TimeUp:
    print("the loop was stopped from outside")
    print(count > 0)
```

Output:
```text
the loop was stopped from outside
True
```

The loop has no exit. It ends only because something outside of it, a timer, took control.

### An exception that a program can see

Touching memory that does not belong to the program makes the processor raise an exception. The kernel turns it into the signal SIGSEGV, and the program ends. The parent process can read the reason.

```python
import signal
import subprocess
import sys

code = "import ctypes; ctypes.string_at(0)"
result = subprocess.run([sys.executable, "-c", code])
print(result.returncode)
print(signal.Signals(-result.returncode).name)
```

Output:
```text
-11
SIGSEGV
```

The child read address 0. Python reports a negative code when a signal ended the child.

> An exception is not always an error. When a program touches a memory page that is not loaded yet, the processor raises a page fault, the kernel loads the page, and the instruction runs again. The program sees nothing. A later chapter explains this in detail.

### The cost of crossing the border

Entering and leaving the kernel means saving registers, changing the privilege level, and often extra protection steps against attacks on the processor. This takes far longer than a normal function call, often a hundred nanoseconds or more. After the return, the caches may hold less of the program's data. So fast programs try to cross the border less often, for example by reading large blocks instead of single bytes.

### Key points

- User mode is limited, and kernel mode may do everything. The processor enforces the difference.
- The three doors into the kernel are system calls, exceptions and interrupts.
- Interrupts come from devices at any time. Exceptions come from the running instruction.
- The timer interrupt lets the kernel take the processor back from any program.

### Questions

Question: How can the kernel stop a program that is in an endless loop and never makes a system call?
Answer: Before it runs the program, the kernel sets a hardware timer. When the timer fires, the processor enters kernel mode and runs the timer handler. The scheduler can then choose another program. This is what makes multitasking preemptive.

Question: What is the difference between an interrupt and an exception?
Answer: An interrupt comes from outside, such as a device or timer, and has no relation to the current instruction. An exception is caused by the current instruction, such as a division by zero or a page fault. The first is asynchronous and the second is synchronous.

Question: Why is interrupt handling split into a top half and a bottom half?
Answer: While a handler runs, other interrupts may be blocked, so it must be short. The top half does only the urgent part, such as taking data from the device. The bottom half does the rest later, when interrupts are enabled again, so the system stays responsive.

Question: Is changing to kernel mode the same as a context switch?
Answer: No. A mode change keeps the same thread and the same address space, and only the privilege level changes. A context switch replaces the running thread with another one. A system call always needs a mode change, but it causes a context switch only if the thread must wait or the scheduler picks another.

## System calls step by step
A **system call** is a request from a program to the kernel. Every useful effect of a program goes through one: reading a file, sending a packet, starting another program, getting more memory. A program that makes no system call can only heat the processor. It could not even print its result or end properly.

### From a library function to the kernel

You rarely make a system call directly. You call a library function, and the library makes the call. On Linux with an x86-64 processor, `write(1, "hi\n", 3)` works like this:

1. Your program calls the function `write` in the C library. This is a normal function call.
2. The library puts the number of the system call into a register (`write` is number 1 there) and the arguments into other registers.
3. It runs the special instruction `syscall`. The processor changes to kernel mode and jumps to the entry point of the kernel.
4. The kernel looks up the number in the **system call table** and calls the function that belongs to it.
5. The kernel checks the arguments: is 1 an open file, and may the program read this memory?
6. It does the work, puts the result into a register, and returns to user mode.
7. The library checks the result. If it means an error, the library stores the error number in `errno` and returns -1.

The kernel never trusts an argument. A program could pass the address of memory that it may not read. The kernel must check it, because it has the right to read everything itself.

```c
#define _GNU_SOURCE
#include <sys/syscall.h>
#include <unistd.h>

int main(void) {
    write(1, "through the library\n", 20);
    syscall(SYS_write, 1, "by number\n", 10);
    return 0;
}
```

Output:
```text
through the library
by number
```

Both lines end in the same kernel function. The number 1 as the first argument is the file descriptor of standard output.

### Important system calls on Linux

| Group | Calls |
|---|---|
| Processes | fork, clone, execve, exit, wait4, kill, getpid |
| Files | openat, read, write, lseek, close, fsync, rename |
| Memory | mmap, munmap, mprotect, brk |
| Network | socket, bind, listen, accept, connect |
| Waiting | poll, epoll_wait, futex, nanosleep |

Windows has other calls, and programs there use a documented library layer above them. **POSIX** is a standard for the interface of Unix-like systems. A program that uses only POSIX functions can be compiled on Linux, macOS and other systems without big changes.

### Errors

A failed call returns a code, not an exception. `ENOENT` means that a file does not exist, `EACCES` that you may not open it, `EAGAIN` that you should try again later, and `EINTR` that a signal interrupted the call. Higher languages turn these codes into exceptions.

```python
import errno
import os

try:
    os.open("/no/such/file", os.O_RDONLY)
except OSError as error:
    print(errno.errorcode[error.errno], "-", error.strerror)
```

Output:
```text
ENOENT - No such file or directory
```

### Fewer calls are faster

Each call has a fixed cost, so the number of calls matters more than the number of bytes. That is why libraries use a **buffer**: `printf` in C and `print` in Python collect text in memory and write it in one block. The class below counts how often a buffer would call the kernel.

```python
import io


class CountingFile(io.RawIOBase):
    calls = 0

    def writable(self):
        return True

    def write(self, data):
        self.calls += 1
        return len(data)


for size in (1, 100, 8192):
    raw = CountingFile()
    file = io.BufferedWriter(raw, buffer_size=size)
    for _ in range(10_000):
        file.write(b"x")
    file.flush()
    print(f"buffer {size:>5}: {raw.calls} calls")
```

Output:
```text
buffer     1: 10000 calls
buffer   100: 100 calls
buffer  8192: 2 calls
```

The same 10,000 bytes need about 10,000 calls or only two. A buffer has one danger: if the program crashes before the buffer is written, its content is lost. When output must appear at once, flush it.

> Not all library functions make a system call. `strlen` and `sqrt` only calculate. `malloc` makes a call only when it needs more memory from the kernel. For a few calls, such as reading the clock, Linux maps kernel code and data into the program (the **vDSO**), so that no mode change is needed.

### Watching the calls of a program

On Linux, `strace` shows every system call of a program with its arguments and result. It is one of the best tools for a program that fails without a clear message.

```bash
strace -f -e trace=openat,read,write ls    # only these calls, with children
strace -c ls                               # a table with counts and times
strace -p 4321                             # attach to a running process
```

For example, a line such as `openat(AT_FDCWD, "/etc/app.conf", O_RDONLY) = -1 ENOENT` tells you which file the program looked for and did not find.

### Exercise

A program copies a file of 1 MiB (1,048,576 bytes) by reading and writing one byte per call. Assume that one system call costs 0.2 microseconds and ignore the time for the data. How long do the calls take? How long with blocks of 64 KiB?

### Solution

One byte per call needs 1,048,576 reads and as many writes, so 2,097,152 calls times 0.2 microseconds = about 0.42 seconds. With 64 KiB, there are 16 reads and 16 writes, so 32 calls and 6.4 microseconds. (One more read is needed to notice the end of the file.) The work on the data is the same. Only the number of border crossings changed.

### Key points

- A library function is a normal call. A system call changes to kernel mode with a special instruction and a number.
- The kernel checks every argument and returns a result or an error code.
- Use buffers to turn many small calls into a few large ones.
- `strace` shows the system calls of a program.

### Questions

Question: What is the difference between a system call and a library call?
Answer: A library call runs in user mode inside your process, like any function. A system call enters the kernel, which works with full rights and returns a result. A library function may make no system call, as strlen does, or one or more, as printf does when its buffer is written.

Question: What happens, step by step, when a program calls write?
Answer: The library puts the call number and the arguments into registers and runs the syscall instruction. The processor changes to kernel mode, and the kernel finds the function in its table, checks the arguments and copies the data into its own memory. Then it returns the number of bytes, or an error that the library stores in errno.

Question: A program prints log lines, but after a crash the last lines are missing in the log file. Why?
Answer: The lines were in a buffer inside the process and were not written to the kernel yet. The crash removed the buffer. Flush after important lines, or use line buffering for logs.

Question: A program fails with only the message "could not start". How would you find the reason on Linux?
Answer: Run it under strace and look at the last calls that returned an error, such as an openat with ENOENT or EACCES. That shows which file, permission or address the program had a problem with.

## From power on to a login prompt
When you press the power button, the memory is empty and no OS is running. The processor starts at a fixed address and must somehow end up with a full kernel in memory. The way from there to a working system is called **booting**. It is a chain in which each small program loads the next, larger one.

### The steps

1. **Firmware.** The processor runs code from a chip on the main board. Older machines have a BIOS, newer ones **UEFI**. The firmware checks and prepares the hardware (the power-on self test, or POST) and then looks for a device to boot from.
2. **Boot loader.** The firmware loads a small program from the disk. A BIOS reads the first sector of the disk, 512 bytes, called the master boot record. UEFI can read a real file from a special partition, the EFI system partition. On Linux, this program is often GRUB. It shows a menu, and it loads the kernel and a small starting file system into memory.
3. **Kernel start.** The kernel unpacks itself, sets up memory management, installs its interrupt handlers, finds devices and starts the scheduler.
4. **Initial RAM file system.** The kernel may need a driver to read the real disk, but this driver may be stored on that disk. The **initramfs** solves the problem. It is a small file system in memory that holds the drivers and scripts needed to find and mount the real root file system.
5. **The first process.** The kernel starts one user program with process number 1. On most Linux distributions this is **systemd**. All other user processes are its children or later descendants.
6. **Services and login.** Process 1 starts the services in the right order: disks, network, logging, your own servers. At last it starts a login prompt or a graphical desktop.

```text
firmware -> boot loader -> kernel + initramfs -> process 1 -> services -> login
```

### Why process 1 is special

Process 1 never ends while the system runs. If it ends, the kernel stops with a panic. It has two duties. It starts and watches services. It also adopts **orphans**, which are processes whose parent has ended, and collects their exit codes. The next chapter shows why somebody must do that.

A service is described in a unit file. It says what to run, what must be ready first, and what to do after a crash.

```ini
[Unit]
Description=Report service
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=/opt/report/bin/server --port 8080
User=report
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

`After` gives an order, and `Wants` asks for the other unit to be started. `Restart=on-failure` brings the program back after a crash. `WantedBy` says at which stage of the start it belongs.

```bash
sudo systemctl enable --now report.service   # start now and at every boot
systemctl status report.service              # state and last log lines
journalctl -u report.service -b              # its log since this boot
systemd-analyze blame                        # which units took how long
```

### Secure boot

If someone replaces the boot loader or the kernel, every protection that comes later is worthless. With **secure boot**, the firmware checks a signature before it runs the boot loader, the boot loader checks the kernel, and the kernel can check its modules. Each step is trusted because the step before it checked it. This is called a **chain of trust**.

### When a machine does not start

Knowing the chain tells you where to look.

| What you see | Where it stopped | What to check |
|---|---|---|
| No boot device found | Firmware | Disk connection, boot order |
| A boot loader prompt instead of a menu | Boot loader | Its configuration, the partition |
| Kernel panic: unable to mount root | Kernel or initramfs | Missing driver, wrong root device |
| Emergency shell | Process 1 | A wrong line in `/etc/fstab`, a damaged file system |
| Login works, a service is down | Services | `systemctl status`, `journalctl` |

> A wrong line in `/etc/fstab`, the table of file systems to mount, is a very common reason why a server does not come back after a restart. Test it with `mount -a` before you restart.

### Warm and cold boot

A **cold boot** starts from a machine without power, so the hardware runs its full self test. A **warm boot** restarts without cutting the power. Hibernation is different from both: the content of memory was saved to disk, and the kernel loads it back. Sleep keeps the memory powered, so waking up takes a moment only.

### Exercise

After a kernel update, a server shows "unable to mount root file system" and stops. The old kernel in the boot menu still works. Which step fails, what is a likely reason, and what do you do?

### Solution

The boot loader worked, because the new kernel started. The step after it failed: finding the real root file system. A likely reason is that the initramfs for the new kernel is missing or lacks the disk driver. Boot the old kernel from the menu, build the initramfs for the new version again with the tool of your distribution, and restart.

### Key points

- Booting is a chain: firmware, boot loader, kernel, process 1, services.
- The initramfs holds what the kernel needs to reach the real root file system.
- Process 1 starts services and adopts orphans, and it must never end.
- The step at which a start fails tells you what to check.

### Questions

Question: Describe what happens between pressing the power button and the login prompt.
Answer: The firmware tests the hardware and loads the boot loader from the disk. The boot loader loads the kernel and the initramfs into memory. The kernel sets up memory, interrupts and drivers, mounts the root file system and starts process 1. Process 1 starts the services and the login.

Question: Why does Linux need an initramfs?
Answer: The real root file system may be on a device that needs a driver, encryption or RAID setup before it can be read. Those tools cannot be loaded from a disk that is not readable yet. The initramfs is a small file system in memory that contains them.

Question: What is special about the process with number 1?
Answer: It is the first user process, started by the kernel, and the ancestor of all other user processes. It starts and watches the services, and it adopts orphaned processes and collects their exit codes. If it ends, the kernel panics.

Question: What does secure boot protect against?
Answer: Against a changed boot loader or kernel that would run before any other protection. Each step checks the signature of the next one, starting with the firmware. It does not protect against bugs in software that is properly signed.
