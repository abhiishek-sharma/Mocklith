---
title: Disks and input/output
level: advanced
---

## Hard disks, SSDs, scheduling and RAID
Storage is the slowest part of most machines. To use it well, you must know what makes it slow, and that is very different for a hard disk and an SSD.

### Hard disks

A hard disk has rotating platters. An arm moves the heads over them. Reading a block takes three steps:

- **Seek time**: the arm moves to the right track, some milliseconds.
- **Rotational delay**: the platter turns until the block is under the head. On average, that is half a turn.
- **Transfer time**: the data passes under the head.

At 7200 turns per minute, one turn takes 60 / 7200 = 8.33 ms, so the average delay is 4.17 ms. Compare many small random reads with one large read:

```python
def read_time_ms(blocks, block_kib, seek, rpm, mib_per_s, random):
    delay = 60_000 / rpm / 2
    transfer = blocks * block_kib / 1024 / mib_per_s * 1000
    moves = blocks if random else 1
    return moves * (seek + delay) + transfer


for random in (True, False):
    time = read_time_ms(1000, 4, seek=5, rpm=7200, mib_per_s=200, random=random)
    print("random    " if random else "sequential", round(time), "ms")
```

Output:
```text
random     9186 ms
sequential 29 ms
```

The same 4 MB take more than 300 times longer if the blocks are spread over the disk. This is why databases and file systems for hard disks try to write and read in order.

### Disk scheduling

If several requests wait, their order decides how far the arm moves. Say the head is at track 60 and moves toward higher numbers, on a disk with tracks 0 to 199. The requests are 95, 20, 140, 70, 10, 180.

```python
def distance(start, stops):
    total = 0
    for stop in stops:
        total += abs(stop - start)
        start = stop
    return total


def nearest_first(start, requests):
    left, order = list(requests), []
    while left:
        start = min(left, key=lambda track: abs(track - start))
        left.remove(start)
        order.append(start)
    return order


head, requests = 60, [95, 20, 140, 70, 10, 180]
up = sorted(r for r in requests if r >= head)
down = sorted((r for r in requests if r < head), reverse=True)
plans = {
    "FCFS": requests,
    "SSTF": nearest_first(head, requests),
    "SCAN": up + [199] + down,
    "LOOK": up + down,
    "C-SCAN": up + [199, 0] + down[::-1],
}
for name, plan in plans.items():
    print(f"{name:6} {distance(head, plan):4} {plan}")
```

Output:
```text
FCFS    530 [95, 20, 140, 70, 10, 180]
SSTF    290 [70, 95, 140, 180, 20, 10]
SCAN    328 [70, 95, 140, 180, 199, 20, 10]
LOOK    290 [70, 95, 140, 180, 20, 10]
C-SCAN  358 [70, 95, 140, 180, 199, 0, 10, 20]
```

- **SSTF** (shortest seek time first) takes the nearest request. Requests far away can starve.
- **SCAN**, the elevator method, moves to one end and back.
- **LOOK** turns at the last request and not at the end of the disk.
- **C-SCAN** serves only in one direction and then returns, so all tracks wait about equally long.

Books differ on whether the return movement of C-SCAN counts, so say what you assume.

### SSDs

An SSD has no moving parts. It stores data in flash memory. A random read takes roughly 0.1 ms or less, and many requests run in parallel. But flash has its own rules:

- Data is read and written in **pages** (for example 16 KiB), but erased only in large **blocks** of many pages.
- A page cannot be overwritten. The drive writes the new version to a free page and marks the old one as invalid.
- **Garbage collection** later copies the valid pages out of a block and erases it. So one write of yours can cause several inside the drive. This is **write amplification**.
- Each block survives only a limited number of erases. **Wear leveling** spreads the writes over all blocks.

The **flash translation layer** in the drive hides all this and shows normal block numbers. With the **TRIM** command, the file system tells the drive which blocks are no longer needed, so that it need not copy them. A nearly full SSD is slower, because there are few free blocks.

For fast SSDs, sorting requests gains little and costs processor time. So Linux often uses `none` or a simple scheduler for them, and `mq-deadline` or `bfq` for slower devices.

### RAID

**RAID** combines several disks into one, for speed, for safety, or both.

| Level | Method | Usable space with n disks | Survives |
|---|---|---|---|
| 0 | Stripes, no copy | n | No failure |
| 1 | Mirror | 1 of n | n - 1 failures |
| 5 | Stripes with one parity | n - 1 | 1 failure |
| 6 | Stripes with two parities | n - 2 | 2 failures |
| 10 | Stripes over mirrored pairs | n / 2 | 1 failure per pair |

**Parity** is the XOR of the data blocks. If one block is lost, the XOR of all others gives it back.

```python
data = [0b1011, 0b0110, 0b1100]
parity = data[0] ^ data[1] ^ data[2]
rebuilt = data[0] ^ data[2] ^ parity
print(f"{parity:04b} {rebuilt:04b}", rebuilt == data[1])
```

Output:
```text
0001 0110 True
```

A small write on RAID 5 needs four disk operations: read the old data and the old parity, then write both new ones. This is the **small write problem**.

> RAID is not a backup. If you delete a file or a program destroys it, RAID stores the damage on all disks at once. You still need copies in another place.

### Exercise

You have 6 disks of 4 TB. How much space do you get, and how many failures do you survive for sure, with RAID 0, 5, 6 and 10?

### Solution

RAID 0: 24 TB and none. RAID 5: 20 TB and one. RAID 6: 16 TB and two. RAID 10: 12 TB and one for sure. With luck it survives up to three, if each failure hits a different pair.

### Key points

- On a hard disk, moving the arm and waiting for the platter dominate, so sequential access is much faster.
- SSTF can starve requests. SCAN and its variants are fair and still efficient.
- An SSD writes to new pages, erases in large blocks and moves data inside. TRIM helps it.
- RAID protects against failed disks and not against deleted or damaged data.

### Questions

Question: Why is random access on a hard disk so much slower than sequential access?
Answer: Each random access needs a movement of the arm and half a turn of the platter on average, together about ten milliseconds. Reading a small block takes only microseconds after that. With sequential access, this delay occurs once and not for each block.

Question: What is write amplification in an SSD?
Answer: The drive writes more data internally than the system asked for. Flash can be erased only in large blocks, so before erasing, the drive must copy the pages that are still valid. It costs speed and lifetime. Free space and TRIM reduce it.

Question: Compare SSTF and SCAN.
Answer: SSTF always serves the nearest request, so it moves little but can leave distant requests waiting forever. SCAN moves in one direction, serves everything on the way and turns at the end, so every request is served within two sweeps.

Question: When would you choose RAID 10 over RAID 5?
Answer: For many small random writes, as in a database. RAID 5 needs four operations for each small write because of the parity, and a rebuild must read all disks. RAID 10 writes two copies and rebuilds from one disk, but only half of the space is usable.

## Devices, drivers, interrupts and DMA
A keyboard sends a few bytes per second, and a network card may receive millions of packets. The kernel must handle both with the same basic methods. This lesson follows data from a device to your program.

### Device and controller

Each device has a **controller** with a few registers: a status register (busy, ready, error), a command register and registers for data. The processor reaches them in one of two ways. With **port-mapped I/O**, special instructions address them. With **memory-mapped I/O**, the registers appear at certain memory addresses, so normal load and store instructions work. The second way is usual today.

A **device driver** is the part of the kernel that knows one kind of device. It translates a general request, such as "read block 700", into commands for the controller. Most of the code of a large kernel is drivers.

### Three ways to move data

**Polling** (programmed I/O). The processor asks the status register again and again until the device is ready, and then copies the data itself. It is simple, and it has the shortest delay if the device answers fast. For a slow device, it wastes time.

**Interrupts.** The processor starts the request and does something else. The device sends an interrupt when it is ready. This is good for slow or rare events. But each interrupt costs time, so a million per second would leave no time for real work.

**DMA** (direct memory access). For large amounts, a separate controller copies the data between device and memory without the processor. The driver tells it the memory address, the size and the direction. One interrupt comes at the end of the whole transfer.

| Method | Processor work | Best for |
|---|---|---|
| Polling | High while waiting | Very fast devices, very short waits |
| Interrupts | Some for each event | Slow or rare events |
| DMA | Only start and end | Large transfers |

A calculation shows the difference. A device delivers 100 MB per second. With one interrupt for every 4 bytes and 1 microsecond for each, you would need 25 seconds of processor time per second, which is impossible. With DMA in blocks of 64 KB, there are about 1,560 interrupts per second, which cost around 1.6 ms.

Fast network drivers mix the methods. Under low load, they use interrupts. Under high load, they switch the interrupts off and poll for a group of packets at a time. On Linux, this interface is called NAPI.

### From the disk to your program

This is what happens when a program reads a block that is not in memory:

1. The program calls `read`. The kernel looks in the page cache and does not find the data.
2. The file system finds the block number, and the block layer puts a request into the queue of the device.
3. The driver starts a DMA transfer. The process sleeps, and the scheduler runs another one.
4. The device finishes and sends an interrupt. The handler marks the request as done and wakes the process.
5. The kernel copies the data from the page cache to the buffer of the program, and `read` returns.

If the program reads a file in order, the kernel notices it and loads the next blocks before they are asked for. This is called **read-ahead**.

### Kinds of devices

- A **block device** has numbered blocks and can be read in any order, like a disk. The page cache works in front of it.
- A **character device** is a stream of bytes, like a keyboard, a terminal or a serial port.
- A **network device** has no file in `/dev`. Programs use sockets.

On Unix-like systems, the first two appear as files in `/dev`. A **major number** selects the driver, and a **minor number** selects the device. A few devices exist only in software.

```bash
head -c 5 /dev/zero | od -An -tu1
echo "this disappears" > /dev/null
wc -c < /dev/null
stat -c "%F" /dev/null
```

Output:
```text
   0   0   0   0   0
0
character special file
```

`/dev/zero` gives endless zero bytes, and `/dev/null` accepts everything and is always empty.

### Buffers, caches and spooling

- A **buffer** holds data while it moves between two sides with different speed or block size.
- A **cache** holds a copy of data that is likely to be used again.
- **Spooling** collects whole jobs for a device that can serve only one at a time, such as a printer.

> The processor and the device may see different contents of memory if the caches are not kept in step. Drivers therefore use special functions to get memory for DMA. An IOMMU in the hardware also limits which memory a device can reach, so that a faulty or hostile device cannot read everything.

### Looking at devices and interrupts

```bash
cat /proc/interrupts          # interrupts per core and device
lsblk                         # disks and partitions
lsmod | head                  # loaded kernel modules
iostat -x 1                   # use and waiting time of each disk
dmesg | tail                  # messages of the drivers
```

In the output of `iostat -x`, look at the average waiting time (`r_await`, `w_await`) and the queue length (`aqu-sz`). The column `%util` tells how much of the time at least one request was active. For an SSD that handles many requests in parallel, 100 percent does not have to mean that it is at its limit.

### Exercise

A sensor delivers one value of 2 bytes every 10 ms. A camera delivers 50 MB per second. Which method would you use for each, and why?

### Solution

The sensor needs an interrupt (or a check by timer) 100 times per second. That costs almost nothing, and DMA would only add setup work. The camera needs DMA into memory with one interrupt for each complete image, because copying 50 MB per second in small steps would keep the processor busy.

### Key points

- A driver translates general requests into commands for one kind of device.
- Polling has a short delay but uses the processor. Interrupts suit rare events. DMA suits large transfers.
- A process that waits for a device sleeps, and the interrupt at the end wakes it.
- Read-ahead and the page cache hide much of the slowness of storage.

### Questions

Question: What is DMA, and what problem does it solve?
Answer: Direct memory access lets a controller copy data between a device and memory without the processor. The processor only sets up the transfer and gets one interrupt at the end. Without it, the processor would copy each small piece itself and have little time for other work.

Question: When is polling better than interrupts?
Answer: When the answer comes so quickly that handling an interrupt and switching threads would take longer than waiting, or when so many events arrive that interrupts would use up the processor. Very fast storage and network drivers under high load use polling for this reason.

Question: What is the difference between a block device and a character device?
Answer: A block device stores data in addressable blocks that can be read in any order and are cached, such as a disk. A character device delivers a stream of bytes in order, such as a terminal or a serial port.

Question: What happens to a process that reads a file whose data is not in memory?
Answer: The kernel sends a request to the disk and puts the process to sleep, so another one can run. When the transfer ends, the device raises an interrupt, the kernel marks the process as ready, and it continues once the scheduler picks it.

## Blocking I/O, epoll and io_uring
A chat server has 10,000 connected clients. At each moment, only a few of them send something. How should the server wait for all of them? The answer decides how many clients one machine can handle.

### Five models

Reading has two phases: wait until data is there, and copy it from the kernel to the program. The models differ in how they handle these phases.

| Model | Waiting | Copying | Typical use |
|---|---|---|---|
| **Blocking** | The thread sleeps in `read` | Same call | Simple programs, thread per client |
| **Non-blocking** | `read` returns EAGAIN at once | A later call | Together with multiplexing |
| **Multiplexing** | Sleeps in `epoll_wait` for many | Then `read` | Event loops |
| **Signal driven** | A signal tells | Then `read` | Rare |
| **Asynchronous** | Nobody waits | The kernel does it, then reports | io_uring, IOCP on Windows |

Keep two pairs apart. Blocking or non-blocking says whether the call can put the thread to sleep. Synchronous or asynchronous says who does the copying: with the first four models, your thread itself copies the data, so they are synchronous.

### One thread per client

The simplest server gives each client its own thread with blocking reads. The code is easy to read. But 10,000 threads need memory for their stacks, and the scheduler has much to do. For some hundreds of clients, this model is fine.

### select, poll and epoll

With **multiplexing**, one thread asks the kernel about many descriptors at once: "wake me when any of them is ready".

- `select` takes a set of descriptors. The set normally has a limit of 1024, and it must be passed again at each call.
- `poll` takes a list without this limit. Still, the kernel must check the whole list each time.
- `epoll` (Linux) and `kqueue` (BSD, macOS) keep the list in the kernel. You add a descriptor once. A wait returns only those that are ready. So the cost depends on the number of active clients and not on all clients.

```python
import selectors
import socket

selector = selectors.DefaultSelector()
pairs = [socket.socketpair() for _ in range(100)]
for number, (inside, outside) in enumerate(pairs):
    inside.setblocking(False)
    selector.register(inside, selectors.EVENT_READ, data=number)

print("ready now:", len(selector.select(timeout=0)))
pairs[7][1].send(b"hello")
pairs[42][1].send(b"bye")
for key, _ in sorted(selector.select(timeout=1), key=lambda item: item[0].data):
    print("client", key.data, key.fileobj.recv(100))

try:
    pairs[0][0].recv(100)
except BlockingIOError:
    print("nothing to read, and the thread did not sleep")
for inside, outside in pairs:
    inside.close()
    outside.close()
```

Output:
```text
ready now: 0
client 7 b'hello'
client 42 b'bye'
nothing to read, and the thread did not sleep
```

`DefaultSelector` uses epoll on Linux. Of 100 descriptors, the program touches only the two that have data.

### Level and edge triggered

By default, epoll is **level triggered**: it reports a descriptor as long as there is data. If you read only a part, the next wait reports it again. In **edge triggered** mode, it reports only a change, once. Then you must read until `EAGAIN`. If you stop earlier, the rest stays unread, and no new report comes until more data arrives. That is a classic bug.

### The event loop

Node.js, nginx, Redis and the asyncio module of Python work with this loop:

```text
 repeat:
     wait until some descriptors are ready or a timer ends
     for each: run its handler, which must return quickly
```

One thread serves all clients, so there are few context switches and no locks between handlers. The rule is strict: **no handler may block**. A calculation of two seconds or a blocking call stops all clients for that time. Give such work to a pool of threads or to another process. To use several cores, run one loop for each core.

### Files are different

Multiplexing does not help with normal files on a disk. `select` and `poll` always report them as ready, although reading may wait for the disk, and `epoll` refuses them with an error. So event loops give file operations to a thread pool, or use a real asynchronous interface.

### io_uring

`io_uring` is a newer interface of Linux. The program and the kernel share two ring buffers in memory. The program writes requests into the **submission queue**, and the kernel puts results into the **completion queue**. One system call can start many operations, and in some modes none is needed. It covers files and sockets. The program learns that an operation has **finished**, while epoll tells it only that a descriptor is **ready**. Because it adds much code to the kernel, some environments switch it off for security.

### Fewer copies

To send a file over the network, a simple program reads it into a buffer and writes it to the socket. The data is copied twice by the processor, and there are two calls per block. With `sendfile`, the kernel sends pages from its cache directly. This is called **zero copy**. Web servers use it for static files. It works only if the program does not need to change the data. With encryption in the program, for example, it cannot be used in this simple form.

> For most applications, you never call epoll yourself. Use the event loop of your language. But you must know the rule about blocking, because breaking it is the most common reason why such servers stand still.

### Exercise

A server with one event loop handles 5,000 clients. Every request needs 0.2 ms of processor time. One new kind of request calculates for 400 ms, and it comes twice per second. What do the other clients notice, and what do you change?

### Solution

The loop is blocked for 800 ms of each second. In that time, no other request is served, so others wait up to 400 ms or more, and the server can handle at most 200 ms / 0.2 ms = 1,000 normal requests per second. Move the calculation to a pool of worker processes. The loop only starts it and handles the result when it is ready.

### Key points

- Blocking calls are simple and need a thread for each waiting task.
- epoll keeps the list in the kernel and returns only descriptors that are ready.
- In an event loop, no handler may block.
- epoll reports readiness, and io_uring reports finished operations, also for files.

### Questions

Question: Why does epoll scale better than select for many connections?
Answer: With select, the program passes all descriptors at each call, and the kernel checks each of them. epoll keeps the list in the kernel and collects events as they happen, so a call returns only the ready ones. The cost depends on the activity and not on the total number.

Question: What is the difference between non-blocking and asynchronous I/O?
Answer: A non-blocking call returns at once with an error if no data is there, and the program must try again and copy the data itself. With asynchronous I/O, the program starts the operation, the kernel waits and copies, and the program gets a report when everything is done.

Question: An event-loop server freezes for all users when one user uploads a large report. What is the likely cause?
Answer: The handler does the heavy calculation or a blocking call in the loop itself. While it runs, no other event is handled. Move the work to a thread pool or another process, or split it into small steps.

Question: What is the difference between level-triggered and edge-triggered epoll?
Answer: Level triggered reports a descriptor in every wait as long as data is left. Edge triggered reports only when new data arrives, so the program must read until EAGAIN each time. It saves some calls but loses events if you read only a part.
