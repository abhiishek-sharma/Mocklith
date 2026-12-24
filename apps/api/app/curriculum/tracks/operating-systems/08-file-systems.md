---
title: File systems
level: intermediate
---

## Files, directories, inodes and descriptors
A disk is a long row of numbered blocks. It knows nothing about names, folders or owners. The **file system** adds these ideas. It must answer three questions: which blocks belong to this file, which file has this name, and which blocks are free.

### The inode

On Unix-like systems, each file has a record called the **inode**. It holds everything about the file except its name:

- type (normal file, directory, link, device) and permissions
- owner and group
- size and times: last access (atime), last change of the content (mtime), last change of the inode (ctime)
- the number of links, which means names
- where the data blocks are

A **directory** is a file whose content is a list of names, each with an inode number. So a name is only a pointer to an inode. To open `/srv/app/log.txt`, the kernel reads the directory `/`, finds the inode of `srv`, reads that directory, and so on. It keeps recent results in a cache.

### Hard links and symbolic links

A **hard link** is one more name for the same inode. A **symbolic link** (symlink) is a small file that contains a path.

```bash
set -e
folder=$(mktemp -d)
cd "$folder"
echo "version 1" > data.txt
ln data.txt hard.txt
ln -s data.txt soft.txt
stat -c "%n has %h names" data.txt
rm data.txt
cat hard.txt
cat soft.txt 2>/dev/null || echo "the symlink leads nowhere"
stat -c "%n has %h names" hard.txt
rm -r "$folder"
```

Output:
```text
data.txt has 2 names
version 1
the symlink leads nowhere
hard.txt has 1 names
```

`rm` removes a name, not a file. The system call is therefore named `unlink`. The data is freed only when no name is left **and** no process has the file open.

| Property | Hard link | Symbolic link |
|---|---|---|
| Points to | The inode | A path |
| Works across file systems | No | Yes |
| Can point to a directory | No (normally) | Yes |
| After the original name is removed | Still works | Broken |

### File descriptors

When a program opens a file, the kernel returns a small number, the **file descriptor**. Three tables work together.

```text
 process A                 open files (system)        inodes
 fd 0 -> terminal
 fd 3 -----------------> position 120, read ---+
 process B                                     +--> inode 5012
 fd 5 -----------------> position 0, write ----+
```

1. Each process has its own table of descriptors.
2. Each entry points to an **open file** record of the system, with the current position and the mode.
3. The record points to the inode.

Two processes that open the same file have two records, so each has its own position. After `fork` or `dup`, two descriptors point to the same record and share the position. Numbers 0, 1 and 2 are standard input, output and error. A new descriptor always gets the lowest free number.

```python
import os
import tempfile

with tempfile.TemporaryDirectory() as folder:
    path = os.path.join(folder, "notes.txt")
    with open(path, "w") as file:
        file.write("abcdefgh")

    first = os.open(path, os.O_RDONLY)
    second = os.open(path, os.O_RDONLY)
    copy = os.dup(first)
    print(os.read(first, 3), os.read(second, 3), os.read(copy, 3))

    os.unlink(path)
    print(os.path.exists(path), os.read(first, 2))
    for descriptor in (first, second, copy):
        os.close(descriptor)
```

Output:
```text
b'abc' b'abc' b'def'
False b'gh'
```

`second` has its own position and starts at a. `copy` shares the position with `first` and continues at d. And after the name is gone, the open descriptor still reads the data.

### Two problems from practice

**"Too many open files."** Each process has a limit for descriptors, and sockets count too. A program that forgets to close them fails after hours, often far away from the bug. Look at the limit with `ulimit -n` and at the open ones with `ls /proc/4321/fd | wc -l`. Raising the limit helps only if the program really needs so many.

**The disk is full, but the files are small.** `df` shows what the file system has given out, and `du` adds up the files it can find by name. If a process still has a deleted log file open, `df` counts it and `du` does not. `lsof +L1` lists such files. Restart the process or let it open its log again.

> A file system can also run out of inodes. Then creating a file fails with "no space left" although `df -h` shows free space. Millions of tiny files are the usual reason. `df -i` shows the inodes.

### Permissions in short

Each inode has three groups of rights, for the owner, the group and all others: read (4), write (2) and execute (1). `chmod 640 file` means that the owner reads and writes, the group reads, and others have no access. For a directory, read means listing the names, write means adding and removing names, and execute means passing through it. So deleting a file needs write permission on the directory, not on the file.

### Exercise

A process has the file `app.log` open and writes to it. You run `mv app.log old.log` in the same folder. Where do the next lines go? What if you run `rm app.log` instead?

### Solution

After `mv`, the lines go to `old.log`. The descriptor points to the inode, and only the name changed. After `rm`, the process still writes to the same inode, which has no name any more. The space is freed when the process closes the file. That is why tools that rotate logs tell the program to open its log file again.

### Key points

- The inode holds all facts about a file except its name. Directories map names to inodes.
- A hard link is another name for the same inode. A symlink stores a path.
- Data is freed when the last name is removed and the last descriptor is closed.
- Descriptors from two opens have separate positions. After dup or fork they share one.

### Questions

Question: What is stored in an inode, and what is not?
Answer: It stores type, permissions, owner, size, times, the number of links and the location of the data blocks. It does not store the name. Names are in directories, which map each name to an inode number, so one file can have several names.

Question: `df` says that the disk is full, but `du` finds only half of that. What is the likely reason?
Answer: A process still holds a deleted file open, often a log. The name is gone, so du does not see it, but the blocks are still in use. Find it with lsof +L1, and restart the process or make it open the file again.

Question: What is the difference between a hard link and a symbolic link?
Answer: A hard link is a second directory entry for the same inode, so it works even when the first name is removed, but only inside one file system. A symbolic link is a file with a path in it. It can cross file systems and point to directories, but it breaks when the target moves.

Question: You may not write to a file, but you could delete it. How is that possible?
Answer: Deleting changes the directory and not the file. If you have write and execute permission on the directory, you can remove the name. The sticky bit on shared folders such as /tmp prevents this for files of other users.

## How blocks belong to a file
A file system must record which blocks hold a file. The method decides how fast you can read the file in order, how fast you can jump to the middle, and how much space is wasted.

### Three basic methods

**Contiguous allocation** puts the file into blocks that follow each other. The record holds only the start and the length. Reading is as fast as possible, and byte n is found by a simple calculation. But growing is hard if the next block is taken, and free space breaks into pieces. It fits media that are written once.

**Linked allocation** lets each block point to the next one. Files can grow freely, and no space between files is lost. But to reach block 1000 you must follow 1000 pointers. The **FAT** file system moves the pointers out of the blocks into one table that is kept in memory. It is still used on memory cards and USB sticks.

**Indexed allocation** collects all pointers of a file in an index block. Jumping is fast, and files can grow. A small file still needs an index, and a large one needs more than one.

| Method | Read in order | Jump to a place | Grow | Waste |
|---|---|---|---|---|
| Contiguous | Very fast | Fast | Hard | External fragmentation |
| Linked | Slower on hard disks | Slow | Easy | Pointers |
| FAT | Good | Good, table in memory | Easy | The table |
| Indexed | Good | Fast | Easy | Index blocks |

### The multi-level index

Classic Unix file systems use a mix. The inode has some **direct** pointers to data blocks, one **single indirect** pointer to a block full of pointers, one **double indirect** and one **triple indirect** pointer. Small files need only the direct ones. Large files use the tree.

A standard task is the largest file size. Take 12 direct pointers, blocks of 4 KiB and pointers of 4 bytes. One block then holds 4096 / 4 = 1024 pointers.

```python
def largest_file(block, pointer, direct=12, levels=3):
    per_block = block // pointer
    blocks = direct + sum(per_block**level for level in range(1, levels + 1))
    return blocks * block


def reads_needed(position, block, pointer, direct=12):
    index, per_block = position // block, block // pointer
    if index < direct:
        return 1
    index -= direct
    level = 1
    while index >= per_block**level:
        index -= per_block**level
        level += 1
    return level + 1


print(round(largest_file(4096, 4) / 2**40, 3), "TiB")
print(round(largest_file(1024, 4) / 2**30, 2), "GiB")
for position in (10_000, 100_000, 10_000_000):
    print(position, "->", reads_needed(position, 4096, 4), "disk reads")
```

Output:
```text
4.004 TiB
16.06 GiB
10000 -> 1 disk reads
100000 -> 2 disk reads
10000000 -> 3 disk reads
```

The number of reads assumes that the inode is in memory and nothing else is. In reality, the index blocks are soon in the cache too.

### Extents

One pointer per block is a lot of work for large files. Modern file systems such as ext4, XFS and NTFS use **extents**: "from block 8,000 on, 2,000 blocks". One such entry replaces 2,000 pointers. A file that lies in one piece needs a single extent. The file system tries to keep files in one piece. It waits with choosing blocks until it knows how much data comes (**delayed allocation**), and it leaves space between files.

### Free space

- A **bitmap** has one bit per block. It is compact, and runs of free blocks are easy to find. A disk of 1 TiB with 4 KiB blocks has 2^28 blocks, so the bitmap needs 2^28 bits = 32 MiB.
- A **free list** links the free blocks. It needs no extra space but gives no good overview.
- Many modern systems store free extents in a balanced tree.

### Finding a name

A directory can be a simple list of entries, but then a search in a folder with a million files is slow. So file systems use a hash or a tree. The kernel also keeps names it has seen in the **dentry cache**, even names that do not exist, because programs often look for files in several places.

### The layout on disk

A simplified Unix file system looks like this:

```text
 | superblock | block bitmap | inode bitmap | inode table | data blocks ... |
```

The **superblock** holds the main facts: block size, number of blocks, state. If it is destroyed, the file system cannot be mounted, so copies are kept in several places. ext4 repeats this layout in many **block groups**, so that an inode is near its data.

### Many file systems, one interface

Your program calls `open` and `read` in the same way for ext4, for a network share and for `/proc`. A layer in the kernel makes this possible, the **virtual file system** (VFS). It defines operations such as "read" and "look up a name", and each file system provides its own functions. A file system is attached to a folder with **mount**.

> Each block belongs to only one file, so on average half of the last block is wasted. With blocks of 4 KiB, a file of 1 byte uses 4 KiB of disk. A million tiny files therefore need much more space than their total size. Some file systems store very small files inside the inode.

### Exercise

A file system has blocks of 2 KiB, pointers of 4 bytes, 10 direct pointers, and one single and one double indirect pointer. What is the largest file? How many disk reads does it take to read byte 1,000,000 if only the inode is in memory?

### Solution

A block holds 2048 / 4 = 512 pointers. The number of blocks is 10 + 512 + 512 * 512 = 262,666. Times 2 KiB, that is 537,939,968 bytes, a little more than 513 MiB. Byte 1,000,000 is in block 488. Minus the 10 direct ones, that is 478, which is below 512. So it is reached with the single indirect pointer: one read for the index and one for the data, 2 reads.

### Key points

- Contiguous files are fast but hard to grow. Linked files grow easily but are slow for jumps. Indexed files give both.
- The multi-level index serves small files quickly and still allows very large ones.
- Extents describe long runs of blocks with one entry.
- The virtual file system gives all file systems the same interface.

### Questions

Question: Why do Unix inodes combine direct and indirect pointers?
Answer: Most files are small, and the direct pointers reach their data with no extra reads. Large files need many more pointers, and the indirect levels add them only when they are used. So small files are fast and the maximum size is still large.

Question: What is an extent, and why is it better than single block pointers?
Answer: It is an entry with a start block and a length that describes a run of blocks. A large file in one piece needs only one entry and not thousands of pointers, so there is less metadata to read and to write. It also encourages the file system to keep files together.

Question: What is the virtual file system layer for?
Answer: It gives programs one interface for all file systems. The calls open, read and write go to the VFS, which calls the functions of the file system that is mounted there. So the same program works with a local disk, a network share or a pseudo file system such as /proc.

Question: How large is the free-space bitmap for a 500 GiB disk with 4 KiB blocks?
Answer: 500 GiB divided by 4 KiB is 131,072,000 blocks. One bit for each gives 16,384,000 bytes, about 15.6 MiB.

## Crashes, journaling and safe writes
A program appends one block to a file. The file system must change three places on the disk: the data block, the inode (size and pointer), and the bitmap of free blocks. The disk writes them one after another. What if the power fails in between?

| Already written | Result after the crash |
|---|---|
| Only the data | Nothing visible, the data is lost |
| Only the bitmap | A block is marked as used and belongs to nobody |
| Only the inode | The file points to a block with old, foreign data |
| Inode and bitmap, no data | The structure is right, but the content is garbage |

Old systems repaired this with a full check (`fsck`) that reads all metadata of the disk. On large disks, that takes hours. A better method was needed.

### Journaling

A **journal** (write-ahead log) is a small area on the disk. Before the file system changes anything, it writes there what it wants to do.

1. Write the planned changes to the journal.
2. Write a **commit** record. From now on, the change counts as done.
3. Write the changes to their real places. This is called **checkpointing**.
4. Free the space in the journal.

After a crash, the system reads the journal. A change with a commit record is done again. A change without one is ignored. So the disk always has either the old or the new state. This takes seconds, no matter how large the disk is. Doing a change twice must give the same result, so the journal stores the new content and not "add 1".

```python
def recover(disk, journal):
    pending = {}
    for entry in journal:
        if entry[0] == "write":
            _, place, value = entry
            pending[place] = value
        elif entry[0] == "commit":
            disk.update(pending)
            pending = {}
    return disk


disk = {"inode": "size 1", "bitmap": "1000"}
journal = [
    ("write", "inode", "size 2"),
    ("write", "bitmap", "1100"),
    ("commit",),
    ("write", "inode", "size 3"),
]
print(recover(disk, journal))
```

Output:
```text
{'inode': 'size 2', 'bitmap': '1100'}
```

The first change is complete and is applied. The second has no commit record, so it is dropped.

### Modes

Writing everything twice is slow. So most file systems put only the metadata into the journal. ext4 has three modes: `journal` (data too, safest and slowest), `ordered` (data is written before the metadata is committed, the default) and `writeback` (no fixed order, so old data can appear in a file after a crash).

Other file systems, such as Btrfs and ZFS, use **copy on write** instead. In their normal mode, they never overwrite a used block. The changed data and all blocks above it in the tree go to new places, and at the end one pointer switches to the new tree. This also makes **snapshots** cheap, because the old tree can simply be kept. They also store checksums and notice damaged data.

### What a successful write means

This is the part that matters for your programs. When `write` returns, the data is normally in the page cache, which is in memory. The kernel writes it to the disk later, often after some seconds. If your program crashes, the data is safe, because the kernel still has it. If the power fails, it is lost.

`fsync` waits until the data and the metadata of a file are on the device. `fdatasync` leaves out metadata that is not needed to read the data. Databases call them at each commit, and this is one reason why many tiny transactions are slow.

### Replacing a file safely

Never write over an important file in place. If the program stops in the middle, the old content is gone and the new one is incomplete. Use this pattern:

```python
import os
import tempfile


def replace_file(path, text):
    folder = os.path.dirname(path)
    with tempfile.NamedTemporaryFile("w", dir=folder, delete=False) as new:
        new.write(text)
        new.flush()
        os.fsync(new.fileno())
    os.replace(new.name, path)
    directory = os.open(folder, os.O_RDONLY)
    os.fsync(directory)
    os.close(directory)


with tempfile.TemporaryDirectory() as folder:
    path = os.path.join(folder, "settings.txt")
    replace_file(path, "mode=slow")
    replace_file(path, "mode=fast")
    print(open(path).read(), os.listdir(folder))
```

Output:
```text
mode=fast ['settings.txt']
```

1. Write a new file **in the same folder**, because a rename works in one step only inside one file system.
2. `flush` moves the data from the program's buffer to the kernel, and `fsync` from there to the device.
3. `os.replace` renames it over the old file. This is atomic: other programs see the old file or the new one, never half of it.
4. The `fsync` of the folder makes the new name itself permanent.

> An error can be reported late. A write that seemed to work can fail when the kernel really writes it, for example because the disk is broken. The error then appears at fsync or close. Programs that ignore the result of these calls can lose data without noticing.

### Exercise

A service writes one log line per request and calls `fsync` after each. One `fsync` takes 5 ms. How many requests per second can one thread handle at most? Suggest two ways to improve this and name the price.

### Solution

At most 1 / 0.005 = 200 per second. Way one: collect the lines of several requests and call `fsync` once for the group (**group commit**). Each request then waits a little longer, but the number per second is much higher. Way two: call `fsync` once per second. The price is that a power failure can lose the lines of the last second.

### Key points

- One change to a file touches several blocks, and a crash can leave them inconsistent.
- A journal records changes first. After a crash, committed changes are done again and others are dropped.
- write returns when the data is in memory. fsync waits for the device.
- Replace files by writing a new one, calling fsync and renaming it.

### Questions

Question: How does journaling keep a file system consistent?
Answer: The system first writes the planned changes and a commit record to a log on the disk and only then changes the real places. After a crash, it repeats all committed changes and ignores incomplete ones. So each change happens completely or not at all.

Question: Your program called write successfully, and then the power failed. Is the data safe?
Answer: Not necessarily. write normally only copies the data to the page cache in memory. Only after a successful fsync is it on the device. A crash of the program alone would be harmless, because the kernel still has the data.

Question: Why is it safer to write a new file and rename it than to overwrite the old one?
Answer: Overwriting leaves a mix of old and new if the program stops in the middle. A rename inside one file system is atomic, so readers and a restart see either the complete old file or the complete new one. The new file must be written with fsync before the rename.

Question: Does a journal protect the content of your files?
Answer: By default mostly not. In the usual mode, only metadata goes through the journal, so the structure of the file system stays valid. The content of a file can still be partly old after a crash. A program that needs more must use fsync and its own log, as databases do.
