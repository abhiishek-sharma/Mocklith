---
title: Isolation, security and many cores
level: advanced
---

## Virtual machines and hypervisors
A company has twenty services that need different systems and must not disturb each other. Twenty servers that are mostly idle are a waste. A **virtual machine** (VM) solves this. It is a complete computer in software, with its own kernel, disks and network cards. The software that runs several of them on one real machine is the **hypervisor**.

### Two types

- **Type 1** (bare metal): the hypervisor runs directly on the hardware. This is common in data centers.
- **Type 2** (hosted): the hypervisor is a program on a normal OS. This is common on laptops.

KVM on Linux does not fit exactly. It is a kernel module that turns the Linux kernel itself into a hypervisor. Each VM is a normal process, and each virtual processor is a thread that the Linux scheduler handles.

### How a guest kernel can run without full rights

The kernel inside a VM (the **guest**) thinks that it controls the hardware. If it really did, it could reach the memory of other VMs. There are three answers to this problem.

1. **Trap and emulate.** The guest kernel runs with fewer rights. A privileged instruction causes a trap, and the hypervisor does something with the same effect for this VM. Old x86 processors had some instructions that behaved differently without a trap. So early hypervisors had to rewrite parts of the guest code while it ran (**binary translation**).
2. **Hardware support.** Modern processors have a special guest mode. The guest runs most instructions directly at full speed. For certain events, the processor leaves the guest and calls the hypervisor. This is a **VM exit**. Exits cost time, so good designs have few of them.
3. **Paravirtualization.** The guest knows that it is virtual and works together with the hypervisor. Today this is used mostly for devices. Instead of imitating a real network card register by register, both sides share a queue in memory. On Linux, these drivers are called **virtio**.

### Memory

A VM needs two translations: from a virtual address of the guest to a physical address of the guest, and from there to the real physical address. Older hypervisors kept a combined table, the **shadow page table**, up to date in software. Processors now do both steps in hardware with **nested page tables**.

This makes a TLB miss more expensive. With four levels on both sides, a walk can need up to 24 memory accesses: each of the four guest entries and the final address must itself be translated with four accesses.

```python
def nested_walk(guest_levels, host_levels):
    translations = guest_levels + 1
    return translations * host_levels + guest_levels


print("without a VM:", 4)
print("nested:", nested_walk(4, 4))
print("host uses huge pages:", nested_walk(4, 3))
```

Output:
```text
without a VM: 4
nested: 24
host uses huge pages: 19
```

So huge pages help VMs even more than normal programs.

### Sharing more than there is

A host can promise more memory than it has, because VMs rarely use all of it. Two methods help. **Ballooning**: a driver in the guest asks its own kernel for memory and returns it to the host. **Page sharing**: identical pages of several VMs are stored once and copied on a write. If all VMs need their memory at once, the host must swap, and all of them get slow.

Processors can be promised twice too. A VM then sometimes has to wait although its own system thinks that it runs. Linux guests show this as **steal time** (`st` in `top`). A high value means that the host is overloaded, and you cannot fix it inside the VM.

### What VMs are good for

- Strong isolation: an attacker must break the small interface of the hypervisor, not a whole shared kernel.
- Different operating systems on one machine.
- **Snapshots**: the complete state is a set of files that you can save and restore.
- **Live migration**: the hypervisor copies the memory to another host while the VM runs. It then copies again the pages that changed in the meantime, stops the VM for a moment, and continues it on the other side.

The price is the memory for a complete kernel in each VM and a start that takes seconds. Very small VMs with few virtual devices start in a fraction of a second and are used to isolate containers or functions of different customers.

| Property | VM | Container |
|---|---|---|
| Kernel | Its own | Shared with the host |
| Start | Seconds, small ones faster | Well below a second |
| Isolation | Strong | Weaker |
| Other OS | Yes | No, only the same kernel |
| Overhead | Some memory and processor time | Very small |

> Time in a VM can jump, for example after a pause or a migration. Use a time service, and measure durations with a monotonic clock and never with the clock of the calendar.

### Exercise

A database in a VM has become slower. `top` inside the VM shows 5 percent user time, 2 percent system, 60 percent idle and 33 percent steal. What is the reason, and what can you do?

### Solution

A third of the time, the virtual processor was ready to run, but the host gave the real one to somebody else. The host is overloaded, so tuning the database does not help. Move the VM to another host, reserve processors for it, or choose a machine type without sharing.

### Key points

- A hypervisor runs several complete systems on one machine, each with its own kernel.
- Modern processors run guest code directly, and certain events cause a VM exit.
- Nested page tables do two translations in hardware and make TLB misses expensive.
- Steal time shows that the host has too little processor time for the VM.

### Questions

Question: What is the difference between a type 1 and a type 2 hypervisor?
Answer: Type 1 runs directly on the hardware and is used on servers. Type 2 runs as a program on a normal operating system and is used on personal computers. KVM is between the two, because it makes the Linux kernel itself the hypervisor.

Question: What is a VM exit, and why does it matter for performance?
Answer: It is the moment when the processor leaves the guest and gives control to the hypervisor, for example because the guest used a device. Saving and restoring the state costs time. Paravirtual devices with shared queues reduce the number of exits.

Question: Why is a virtual machine a stronger border than a container?
Answer: A container uses the kernel of the host, so a bug in any of its many system calls can affect everyone. A VM has its own kernel, and an attacker must also break the much smaller interface of the hypervisor.

Question: What does a high steal time tell you?
Answer: The VM wanted to run, but the host gave the real processor to others. The cause is outside of the VM, so changes inside do not help. Move the VM or reserve processor time.

## Containers: namespaces, cgroups and layers
A container is not a small virtual machine. It is a normal Linux process that sees less and may use less than others. There is no object called "container" in the kernel. The tools combine three features: namespaces, control groups and a separate file system.

### Namespaces limit what a process sees

A **namespace** gives a group of processes its own view of one kind of resource.

| Namespace | Own view of |
|---|---|
| pid | Process numbers: the first process is number 1 |
| net | Network cards, addresses, ports, routes |
| mnt | Mounted file systems |
| uts | Host name |
| ipc | Shared memory and message queues |
| user | User numbers: root inside can be a normal user outside |
| cgroup | The own place in the tree of control groups |

Each process has links to its namespaces in `/proc/PID/ns`. Two processes in the same namespace have the same number there. So you can check what is shared.

```python
import os
import subprocess


def namespace(kind, pid="self"):
    return os.readlink(f"/proc/{pid}/ns/{kind}")


child = subprocess.run(["readlink", "/proc/self/ns/net"],
                       capture_output=True, text=True).stdout.strip()
print(namespace("net").startswith("net:["))
print("a normal child shares it:", child == namespace("net"))
```

Output:
```text
True
a normal child shares it: True
```

With the command `unshare` you can start a process with new namespaces and look around:

```bash
sudo unshare --pid --fork --mount-proc bash -c 'ps -e'   # only itself
sudo unshare --uts bash -c 'hostname test; hostname'     # the host keeps its name
sudo nsenter -t 4321 -n ss -tln                          # look into the net of 4321
```

`nsenter` is very useful in practice. It lets you run a tool of the host inside the network of a container that has no tools itself.

### Control groups limit what a process uses

**Control groups** (cgroups) form a tree. Each group has limits and counters, and children cannot exceed the limits of their parents. In version 2, they are files under `/sys/fs/cgroup`:

- `memory.max`: the most memory. If it is reached and nothing can be freed, the OOM killer ends a process of the group.
- `cpu.max`: time per period, for example `50000 100000` for half a core.
- `cpu.weight`: the share when groups compete.
- `pids.max`: the number of processes, which stops a program that forks without end.
- `io.max`: bytes and operations per second for a device.

Memory and processor time behave differently at the limit. A process that needs too much processor time gets slower. A process that needs too much memory is ended.

### The file system: layers

An image consists of read-only **layers**. Each step of a build adds one. A container puts a thin writable layer on top. The usual driver, **overlayfs**, shows all layers as one tree. The first time a container changes a file of a lower layer, the file is copied up into the writable layer. This is copy on write for files. If a file is deleted, a marker hides it, but the lower layer still contains it.

Two consequences matter. Deleting a secret in a later step does not remove it from the image. And data that must survive belongs into a volume, because the writable layer is removed with the container.

### How a container starts

1. The runtime creates new namespaces with `clone` or `unshare`.
2. It creates a control group and writes the limits.
3. It mounts the layers and makes them the new root with `pivot_root`.
4. It drops rights: capabilities, a filter for system calls, often a normal user.
5. It runs `exec` with your program, which becomes process 1 in its pid namespace.

### Process 1 in a container

Process 1 has special duties. The kernel ignores signals to it for which it has no handler, unless they are SIGKILL or SIGSTOP sent from outside. So a program without a handler for SIGTERM does not react to a polite stop, and the platform kills it after the waiting time. Another trap: if the start command goes through a shell, the shell may be process 1 and may not pass on the signal. Start your program directly, or use `exec` in the start script.

### Traps with limits

A program may ask for the number of cores or the size of memory and get the values of the host. It then starts 64 threads with a limit of 2 cores. Newer versions of many runtimes read the control group, but check it and set the values yourself if needed.

> A process that is root inside a container without a user namespace is root for the kernel too, only with fewer rights. If it breaks out, it is root on the host. Run containers as a normal user, and never mount the control socket of the container service into a container that you do not trust fully.

### Exercise

You start two containers. Both run a server on port 8080, and both show their program as process 1. Why is there no conflict? What do you see on the host?

### Solution

Each container has its own network namespace, so port 8080 exists once in each, and its own pid namespace, so each has its own process 1. On the host, both programs are normal processes with different, large numbers. The host can see them, but they cannot see each other.

### Key points

- A container is a process with its own namespaces, limits from control groups and its own root file system.
- Namespaces limit what it sees, and control groups limit what it uses.
- Reaching the processor limit slows a program down, and reaching the memory limit ends it.
- All containers share the kernel of the host, so a kernel bug can affect all of them.

### Questions

Question: What is a container from the view of the kernel?
Answer: It is a group of normal processes that run in their own namespaces, belong to a control group with limits, and use another root file system. The kernel has no container object. Container tools combine these features.

Question: What is the difference between namespaces and cgroups?
Answer: Namespaces change what a process can see, such as process numbers, network cards and mounts. Control groups change how much it can use, such as memory, processor time and number of processes. You need both for useful isolation.

Question: A container is killed for using too much memory while the host has 20 GB free. How is that possible?
Answer: The control group of the container has its own limit. When the group reaches it and the kernel cannot free cache, the OOM killer ends a process in the group. What the host has free does not matter.

Question: Why does a container sometimes need ten seconds to stop?
Answer: The platform sends SIGTERM to process 1 and waits. If that process has no handler, or is a shell that does not pass the signal on, nothing happens until SIGKILL comes after the waiting time. Handle SIGTERM and start the program directly.

## Users, permissions and least privilege
Isolation keeps programs apart. **Protection** decides what each user and program may do with files, devices and other processes. The main rule is **least privilege**: give each program only the rights that it needs for its job. Then a bug or an attack does limited damage.

### Who are you, and what may you do?

**Authentication** finds out who somebody is, for example with a password or a key. **Authorization** decides what this identity may do. On Linux, a process carries a user number (UID) and group numbers. Each access to a file is checked against them.

You can see the rules as a table with subjects (users, processes) as rows and objects (files, devices) as columns. It is called the **access matrix**. Real systems store it in one of two ways:

- An **access control list** (ACL) stores with each object who may do what. File permissions work this way. It is easy to see who can reach a file.
- **Capabilities** (in the general sense) store with each subject what it may use, like a key. An open file descriptor is such a key: whoever holds it can read, and nobody checks the permission again.

### Permission bits

A file has nine bits: read, write and execute for the owner, the group and others. The kernel uses only the first class that fits. If you are the owner and the owner has no read right, you cannot read the file, even if others can.

```python
import stat


def allowed(mode, wanted, is_owner, in_group):
    if is_owner:
        bits = mode >> 6
    elif in_group:
        bits = mode >> 3
    else:
        bits = mode
    return bits & {"r": 4, "w": 2, "x": 1}[wanted] != 0


for mode in (0o640, 0o755, 0o047):
    print(oct(mode), stat.filemode(stat.S_IFREG | mode),
          "owner reads:", allowed(mode, "r", True, True),
          "| others read:", allowed(mode, "r", False, False))
print("umask 027 turns 666 into", oct(0o666 & ~0o027))
```

Output:
```text
0o640 -rw-r----- owner reads: True | others read: False
0o755 -rwxr-xr-x owner reads: True | others read: True
0o47 ----r--rwx owner reads: False | others read: True
umask 027 turns 666 into 0o640
```

The **umask** removes bits from the rights of new files. With 027, others get nothing, and the group cannot write.

There are three special bits:

| Bit | On a program | On a directory |
|---|---|---|
| setuid (4000) | Runs with the rights of the file owner | No effect on Linux |
| setgid (2000) | Runs with the rights of the file group | New files get the group of the directory |
| sticky (1000) | No effect today | Only the owner may delete a file, as in `/tmp` |

`passwd` needs setuid, because a normal user must be able to change one line in a file that only root may write. Every setuid program is a risk, since a bug in it gives root rights to an attacker. Find them with `find / -perm -4000 -type f`.

### Splitting the power of root

The user with number 0, **root**, passes nearly every check. Linux splits this power into about 40 **capabilities** (here in the special Linux sense). A web server needs only `CAP_NET_BIND_SERVICE` to use port 443. It does not need to be root.

```bash
sudo setcap cap_net_bind_service=+ep /opt/web/server
getcap /opt/web/server
grep Cap /proc/self/status
```

A server that must start as root should do the privileged step first, for example open the port, and then change to a normal user for good.

### Discretionary and mandatory control

With file permissions, the owner of a file decides who may read it. This is **discretionary** access control (DAC). With **mandatory** access control (MAC), the administrator sets rules that even the owner or root cannot change from inside. SELinux and AppArmor do this on Linux. Example: the web server may read only its own files and may not start other programs, whatever the file permissions say.

If a service gets "permission denied" although the file permissions are right, look at the log of these systems before you give more rights.

### Shrinking the attack surface

**seccomp** gives a process a filter for system calls. A program that decodes images needs to read and write but never to open a network connection. If an attacker takes it over, the filter still blocks the call. Browsers and container tools use this. A program that puts itself into such a cage is in a **sandbox**.

systemd offers many of these protections with one line each:

```ini
[Service]
User=report
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/report
PrivateTmp=true
CapabilityBoundingSet=
```

`ProtectSystem=strict` makes the file system read only for the service, except for the listed path. The empty capability set takes away all special rights.

> Never solve a permission problem with `chmod 777`. It lets every user and every taken-over service change the file. Find out which user needs which right, and use an owner, a group or an ACL.

### Exercise

A folder `/srv/shared` belongs to root and the group `team`. All members should create files and edit each other's files, other users should see nothing, and members should not delete files of others. Which mode do you set?

### Solution

`chmod 3770 /srv/shared`. The 770 gives full access to the owner and group and none to others. The setgid bit (2000) gives new files the group `team`. The sticky bit (1000) allows deleting only one's own files. Together 2000 + 1000 = 3000. The members also need a umask of 007, so that new files can be written by the group.

### Key points

- Authentication finds the identity, and authorization decides its rights.
- The kernel checks owner, group or others, and only the first class that fits.
- Linux capabilities split the power of root, so a service rarely needs to be root.
- MAC systems, seccomp and sandboxes limit the damage after a break-in.

### Questions

Question: What does the setuid bit do, and why is it dangerous?
Answer: A program with this bit runs with the rights of the file's owner and not of the user who started it. passwd uses it to change a protected file. If a setuid root program has a bug, any local user may become root, so there should be few of them.

Question: What is the difference between discretionary and mandatory access control?
Answer: With discretionary control, the owner of an object decides who may use it, as with file permissions. With mandatory control, a central policy decides, and owners cannot change it. SELinux and AppArmor add mandatory rules on top of normal permissions.

Question: How can a web server listen on port 443 without running as root?
Answer: Give the program the single capability to bind low ports, or let the service manager open the port and pass the socket. It can also start as root, open the port and then drop to a normal user, but then a short time with full rights remains.

Question: Why does the principle of least privilege matter if you trust your own code?
Answer: Your code has bugs, and so do its libraries. If an attacker takes over the process, they get exactly its rights. With few rights, they can read or destroy little, so an error stays a small incident.

## Attacks on memory and the defenses of the system
Many serious attacks use a memory error in a program written in C or C++. Knowing the idea behind them explains why systems have so many layers of defense. This lesson shows the principle, not a working attack.

### The buffer overflow

A function has a local array of 16 bytes and copies user input into it without checking the length. The stack also holds the **return address**, the place where the program continues after the function.

```text
 higher addresses
 | return address      |  <- overwritten last: decides where to jump
 | saved registers     |
 | name[8..15]         |
 | name[0..7]          |  <- the copy starts here and goes up
 lower addresses
```

If the input is longer than 16 bytes, it runs over the saved registers and the return address. When the function returns, the processor jumps to an address that the attacker chose.

The bug is in the code, and the cure is a length check. Here the safe version reports the problem.

```c
#include <stdio.h>
#include <string.h>

int store_name(char *target, size_t size, const char *input) {
    size_t length = strlen(input);
    if (length >= size)
        return -1;                      /* too long: refuse, do not cut silently */
    memcpy(target, input, length + 1);  /* + 1 for the end marker */
    return 0;
}

int main(void) {
    char name[16];
    printf("%d\n", store_name(name, sizeof name, "report-7"));
    printf("%d\n", store_name(name, sizeof name, "a-name-that-is-too-long"));
    printf("%s\n", name);
    return 0;
}
```

Output:
```text
0
-1
report-7
```

### Layers of defense

Each layer makes an attack harder. None of them repairs the bug.

| Defense | Idea | How attackers try to pass it |
|---|---|---|
| **Stack canary** | A secret value before the return address, checked at the end of the function | Read the value first through another bug |
| **NX** (no execute) | Data pages cannot be run as code | Reuse code that is already there |
| **ASLR** | Stack, heap and libraries lie at random addresses | Find an address through a leak |
| **RELRO, PIE** | Fixed tables become read only, the program itself moves too | Leaks |
| **Control flow integrity** | Jumps and returns may go only to allowed targets | Data-only attacks |

Because NX stops foreign code, attackers join small pieces of existing code, each of which ends with a return. This is **return-oriented programming** (ROP). ASLR makes the addresses of these pieces unknown. So NX and ASLR work well together, and each alone is weak.

You can see ASLR at work. Two starts of the same program report different addresses for the stack.

```python
import re
import subprocess


def stack_start():
    text = subprocess.run(["cat", "/proc/self/maps"],
                          capture_output=True, text=True).stdout
    return re.search(r"^(\w+)-\w+ .*\[stack\]$", text, re.M)[1]


addresses = {stack_start() for _ in range(5)}
print("more than one address:", len(addresses) > 1)
```

Output:
```text
more than one address: True
```

### Other memory errors

- **Use after free**: the program uses memory that it has given back. An attacker brings own data into the same place, for example a false function pointer.
- **Integer overflow**: `count * size` becomes too large and wraps to a small number. The program then reserves too little memory and writes past the end.
- **Format string**: `printf(input)` lets the input contain commands such as `%n`. Always write `printf("%s", input)`.

Languages with bounds checks and safe memory management, such as Rust, Go, Java and Python, prevent most of these errors. That is a strong reason to use them for new programs that handle foreign data.

### From a user to root

After an attacker controls a normal process, the next goal is more rights. This is **privilege escalation**. Common ways are a setuid program with a bug, a service that runs scripts from a folder that everybody can write to, a password in a file that all can read, and a bug in the kernel.

A system call must never trust a pointer from the user. The kernel uses special functions to copy such data, and processors have a protection that stops the kernel from reading or running user memory by accident (on x86: SMAP and SMEP).

### Attacks on the processor

Processors guess what comes next and run it in advance (**speculation**). If the guess is wrong, the results are dropped, but traces remain in the cache. By measuring times, a program can find out values that it was never allowed to read. Meltdown and Spectre, published in 2018, work this way. The answers were new processor designs, compiler changes and **kernel page table isolation**, which removes most of the kernel from the page table while user code runs. This made system calls slower on affected processors.

### What you can do

1. Install updates quickly, for the kernel too. This stops most real attacks.
2. Compile with the protections switched on: `-fstack-protector-strong -D_FORTIFY_SOURCE=2 -O2 -fPIE -pie`. Many distributions do this by default.
3. Test programs that read foreign input with sanitizers and **fuzzing**, which feeds in millions of changed inputs.
4. Give each service its own user, and take away the rights it does not need.

> A crash with foreign input is not only a stability problem. It often shows that memory can be damaged on purpose. Treat it as a security report until you know better.

### Exercise

A service has an overflow in a stack buffer. The system uses NX and canaries, but ASLR is switched off. Another bug lets the attacker read some bytes of the stack. Which protections still help?

### Solution

Few. The read bug shows the canary, so the attacker can write it back unchanged. NX stops own code, but without ASLR the addresses of the library functions are known, so existing code can be reused. The lesson: the layers depend on each other, and a leak of information is a serious bug by itself.

### Key points

- An overflow on the stack can replace the return address and so take control of the program.
- Canaries, NX and ASLR make attacks harder but do not remove the bug.
- Memory-safe languages prevent most of these errors.
- Speculation can leak data through the cache, so protection must also cover the hardware.

### Questions

Question: How does a stack buffer overflow give an attacker control?
Answer: The program copies more data into a local array than fits. The extra bytes overwrite what lies behind it on the stack, including the return address. When the function returns, the processor jumps to the address that came from the input.

Question: What does ASLR do, and why is it not enough alone?
Answer: It places the stack, the heap and libraries at random addresses at each start, so an attacker does not know where to jump. If another bug reveals one address, the attacker can calculate the rest of that region. So it needs to be combined with other protections.

Question: If data pages cannot be executed, how can an overflow still be exploited?
Answer: The attacker does not bring new code but reuses code that is in memory. With return-oriented programming, a series of false return addresses runs small pieces of existing code one after another. Random addresses and control flow checks make this harder.

Question: Why did the fixes for Meltdown slow down some programs?
Answer: The kernel is no longer mapped fully while user code runs, so the page table must be changed at each entry into the kernel. This makes each system call and interrupt more expensive. Programs with many small system calls notice it the most.

## Caches, false sharing and NUMA on many cores
A program with 8 threads should be 8 times faster than with one. Often it is only 3 times faster, and sometimes slower. The reasons are in the hardware between the cores and the memory.

### The memory hierarchy

Memory is far slower than a core. So there are several caches in between. Typical sizes and times:

| Level | Size | Time |
|---|---|---|
| Register | Some hundred bytes | Below 1 ns |
| L1 cache, per core | 32 to 128 KB | About 1 ns |
| L2 cache, per core | 0.5 to 4 MB | 3 to 6 ns |
| L3 cache, shared | 10 to 100 MB and more | 10 to 40 ns |
| Main memory | Gigabytes | 60 to 120 ns |
| SSD | Terabytes | Around 100,000 ns |

Caches work with **lines** of usually 64 bytes. If you read one byte, the whole line is loaded. So data that lies together is fast, and jumping through memory is slow.

### Cache coherence

Each core has its own L1 and L2. What if core 1 changes a value of which core 2 has a copy? The hardware keeps the caches consistent with a protocol. The best known is **MESI**, named after the four states of a line:

- **Modified**: only this core has it, and it differs from memory.
- **Exclusive**: only this core has it, and it equals memory.
- **Shared**: several cores may have it, and all copies are equal.
- **Invalid**: the copy is useless.

Before a core writes, it must own the line alone. It sends a message, and all other copies become invalid. The next read of another core must fetch the line again. If two cores write to the same line in turn, it travels between them all the time, and each trip costs tens of nanoseconds.

```python
def run(writes, line_of):
    owner, moves = {}, 0
    for core, variable in writes:
        line = line_of(variable)
        if owner.get(line) != core:
            moves += 1
            owner[line] = core
    return moves


writes = [(n % 2, n % 2) for n in range(1000)]
print("two counters in one line:", run(writes, lambda v: v * 8 // 64))
print("one line for each:       ", run(writes, lambda v: v * 64 // 64))
```

Output:
```text
two counters in one line: 1000
one line for each:        2
```

### False sharing

Look at the example again. Core 0 writes only to counter 0, and core 1 only to counter 1. They share no data. But both counters are in the same line, so the hardware treats it as a conflict. This is **false sharing**. It can make a parallel program slower than a serial one, and nothing in the code looks wrong. The cure is to keep data of different threads in different lines:

```c
#include <stdalign.h>
#include <stdio.h>

struct packed { long count; };
struct padded { alignas(64) long count; };

int main(void) {
    printf("%zu %zu\n", sizeof(struct packed), sizeof(struct padded));
    return 0;
}
```

Output:
```text
8 64
```

An array of the second type puts each counter in its own line. Even better: let each thread count in a local variable and add the results at the end.

### Memory order

A core may make its writes visible to others later than its following reads, or, on some processors, in a different order. One thread alone never notices this. With two threads, the following can fail: thread A writes `data = 5` and then `ready = 1`, and thread B sees `ready == 1` but an old `data`. Processors of the x86 family keep writes in order, but ARM processors may not, and a compiler may also move the lines.

The cure is **acquire and release**. A release store says that everything before it must be visible first. An acquire load says that nothing after it may move before it. All locks do this, so a program that protects its shared data with locks never has this problem. Only code without locks must care.

### NUMA

Large servers have several processor sockets, and each has its own memory. A core reaches the memory of its own socket faster than that of another one. This is **NUMA** (non-uniform memory access). Linux normally places a page on the node of the thread that touches it **first**. A typical error follows: one thread sets a large array to zero, so all of it lies on one node, and the threads on the other node are slow. Let each thread initialize its own part.

```bash
numactl --hardware                      # nodes, sizes and distances
numactl --cpunodebind=0 --membind=0 ./server
perf stat -e cache-misses,cache-references ./server
```

### Amdahl's law

Every program has a serial part. If a share p can run in parallel on n cores, the highest speedup is 1 / ((1 - p) + p / n).

```python
def speedup(parallel, cores):
    return 1 / ((1 - parallel) + parallel / cores)


for parallel in (0.50, 0.90, 0.99):
    row = [round(speedup(parallel, cores), 1) for cores in (2, 8, 64)]
    print(f"{parallel:.0%} parallel:", row, "limit", round(1 / (1 - parallel)))
```

Output:
```text
50% parallel: [1.3, 1.8, 2.0] limit 2
90% parallel: [1.8, 4.7, 8.8] limit 10
99% parallel: [2.0, 7.5, 39.3] limit 100
```

With 90 percent, even unlimited cores bring only a factor of 10. So make the serial part smaller: shorten the locked sections, split a lock, or work on separate data.

> When a program does not get faster with more threads, check in this order: a common lock, false sharing or a shared counter, memory bandwidth, and more threads than real cores.

### Exercise

A job takes 100 s on one core. 20 s of it cannot run in parallel. How long does it take on 4 cores, and what is the best possible time?

### Solution

On 4 cores: 20 + 80 / 4 = 40 s, a speedup of 2.5. With unlimited cores, the 20 s remain, so the best speedup is 5. Halving the serial part gives 10 + 80 / 4 = 30 s. Doubling the cores gives the same, 20 + 80 / 8 = 30 s. But only the smaller serial part also raises the limit.

### Key points

- Caches work with lines of usually 64 bytes, and a write makes the copies of other cores invalid.
- False sharing happens when independent data of two threads is in one line.
- Locks also keep memory operations in the right order between threads.
- Amdahl's law: the serial part limits the speedup.

### Questions

Question: What is false sharing, and how do you fix it?
Answer: Two threads change different variables that happen to lie in the same cache line. The line moves between the cores with every write, so both are slow, although they share nothing. Put the variables into separate lines with alignment, or count in local variables and combine at the end.

Question: What does a cache coherence protocol do?
Answer: It makes sure that cores do not work with outdated copies. Before a core writes, all other copies of the line become invalid, and later readers fetch the new content. In MESI, each line is modified, exclusive, shared or invalid.

Question: A program has 95 percent parallel code. What speedup can you expect on 20 cores, and at most?
Answer: On 20 cores: 1 / (0.05 + 0.95 / 20) = 1 / 0.0975, about 10.3. With unlimited cores, the limit is 1 / 0.05 = 20.

Question: What is NUMA, and which mistake is common with it?
Answer: On machines with several sockets, each processor has its own memory, and access to the memory of another one is slower. Pages are placed where they are first touched. If one thread initializes all data, everything lies on one node, and threads on other nodes are slower.
