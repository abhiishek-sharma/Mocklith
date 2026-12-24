---
title: Memory management and paging
level: intermediate
---

## Address spaces, fragmentation and segments
Several programs are in memory at the same time. If they used real memory addresses directly, three things would go wrong. A program could read or destroy the data of another. Each program would have to know in advance where it will be placed. And a program could not grow if the space next to it is taken. So programs use **virtual** (logical) addresses, and hardware translates each one to a **physical** address. The unit that does this is the **MMU** (memory management unit). It sits in the processor and works on every single access.

### When addresses are bound

A program must at some time connect its names to addresses.

- **At compile time**: the place is fixed. If it changes, you must compile again. Small embedded systems do this.
- **At load time**: the loader adjusts the addresses when the program starts. The program cannot move later.
- **At run time**: the hardware translates each access, so the kernel can move memory while the program runs. All general systems do this.

### Base and limit

The oldest method gives each process one continuous block of memory. Two registers describe it. The **limit** register holds the size, and the **base** register holds the start. The hardware first checks that the address is smaller than the limit, and then adds the base.

```python
def translate(address, base, limit):
    if address >= limit:
        return "fault: outside of the block"
    return base + address


print(translate(100, base=14000, limit=3000))
print(translate(2999, base=14000, limit=3000))
print(translate(3000, base=14000, limit=3000))
```

Output:
```text
14100
16999
fault: outside of the block
```

The kernel changes both registers at every context switch. Only kernel mode may change them.

### Finding a hole

When a process starts, the kernel must find a free hole that is large enough. Three strategies are common.

- **First fit** takes the first hole that is large enough.
- **Best fit** takes the smallest hole that is large enough.
- **Worst fit** takes the largest hole.

```python
def place(holes, sizes, choose):
    holes, result = list(holes), []
    for size in sizes:
        fits = [i for i, hole in enumerate(holes) if hole >= size]
        if not fits:
            result.append(None)
            continue
        i = choose(fits, holes)
        result.append(holes[i])
        holes[i] -= size
    return result


strategies = {
    "first": lambda fits, holes: fits[0],
    "best": lambda fits, holes: min(fits, key=lambda i: holes[i]),
    "worst": lambda fits, holes: max(fits, key=lambda i: holes[i]),
}
for name, choose in strategies.items():
    print(name, place([300, 600, 350, 200], [280, 340, 550], choose))
```

Output:
```text
first [300, 600, None]
best [300, 350, 600]
worst [600, 350, None]
```

The output shows the size of the chosen hole at that moment, or None if the request must wait. In this example, best fit places all three requests, and the others fail with the last one. This is not a law: with other sizes, first fit wins. In practice, first fit is fast and about as good as best fit. Worst fit is usually the poorest.

### Two kinds of fragmentation

- **External fragmentation**: there is enough free memory in total, but it is split into small holes, and no hole is large enough.
- **Internal fragmentation**: a process gets more than it asked for, and the rest inside its block is wasted.

External fragmentation can be cured by **compaction**: move all blocks together so that one large hole remains. This works only if programs can be moved, and copying takes time. The better cure is to give up the idea that memory must be in one piece. Paging, the subject of the next lesson, does that.

### Segmentation

A step between the two is **segmentation**. A program has several parts with a meaning: code, data, heap, stack. Each becomes a **segment** with its own base, limit and rights. An address consists of a segment number and an offset.

| Segment | Base | Limit | Rights |
|---|---|---|---|
| 0 code | 4000 | 1200 | read, run |
| 1 data | 9000 | 500 | read, write |
| 2 stack | 2000 | 800 | read, write |

The address (1, 53) leads to 9000 + 53 = 9053. The address (1, 600) causes a fault, because 600 is above the limit of 500. Two processes that run the same program can share the code segment.

Segments fit the view of the programmer, but they have different sizes, so external fragmentation remains. Modern 64-bit systems use paging and hardly use segments. The word lives on in the error "segmentation fault", which today means an access to a page that is not mapped or not allowed.

> Static and dynamic linking are related. With static linking, the library is copied into each program file. With dynamic linking, programs share one copy in memory, and the addresses are filled in when the program starts or when a function is first called.

### Exercise

Free holes, in order: 150, 450, 250, 320 and 700 KB. Requests, in order: 240, 430, 300 and 650 KB. Place them with first fit and best fit.

### Solution

First fit: 240 goes into 450 (210 left), 430 into 700 (270 left), 300 into 320, and 650 finds no hole and waits. Best fit: 240 goes into 250, 430 into 450, 300 into 320, and 650 into 700. Best fit places all four here. With first fit, 900 KB are still free in total, so the last request fails only because of external fragmentation.

### Key points

- Programs use virtual addresses, and the MMU translates each access to a physical address.
- Base and limit give protection and relocation but need one continuous block.
- External fragmentation is lost space between blocks, and internal fragmentation is lost space inside a block.
- Segmentation splits a program into parts with a meaning, each with its own rights.

### Questions

Question: What is the difference between internal and external fragmentation?
Answer: Internal fragmentation is unused space inside a block that was given to a process, for example the end of its last page. External fragmentation is free memory split into pieces between blocks, so a large request fails although the total is enough. Paging removes the external kind and keeps a little of the internal kind.

Question: What is the difference between a logical and a physical address?
Answer: The logical, or virtual, address is what the program uses. The physical address is the real place in memory. The MMU translates between them on each access, so programs can be placed anywhere and cannot reach each other's memory.

Question: What does a segmentation fault mean today, when systems use paging?
Answer: The program accessed an address that is not mapped, or used it in a way that is not allowed, such as writing to a read-only page. The MMU raises a fault, the kernel finds no valid reason for the access and sends SIGSEGV. The name comes from older hardware with segments.

## Paging and address translation with numbers
**Paging** solves external fragmentation with a simple idea: use pieces of one fixed size. Virtual memory is divided into **pages**, and physical memory into **frames** of the same size, usually 4 KiB. Any page can go into any free frame. A program sees one continuous memory, although its pages are spread all over the physical memory.

### The page table

For every process, the kernel keeps a **page table**. It says in which frame each page is. A virtual address has two parts. The upper bits are the **page number**, and the lower bits are the **offset** inside the page. The translation replaces the page number with the frame number and keeps the offset.

```text
 virtual address  = page number  | offset
                       |             |
                  page table         |  (unchanged)
                       v             v
 physical address = frame number | offset
```

With 4 KiB pages, the offset has 12 bits, because 2^12 = 4096. Take the address 8196 in decimal. 8196 / 4096 is 2 with the rest 4. So it is byte 4 of page 2. If page 2 is in frame 7, the physical address is 7 * 4096 + 4 = 28676.

```python
PAGE = 4096
table = {0: 5, 1: 9, 2: 7}


def translate(virtual):
    page, offset = divmod(virtual, PAGE)
    if page not in table:
        return f"{virtual:#07x}: page {page} is not mapped, page fault"
    physical = table[page] * PAGE + offset
    return f"{virtual:#07x}: page {page}, offset {offset} -> {physical:#07x}"


for address in (8196, 0x1ABC, 0x3000):
    print(translate(address))
```

Output:
```text
0x02004: page 2, offset 4 -> 0x07004
0x01abc: page 1, offset 2748 -> 0x09abc
0x03000: page 3 is not mapped, page fault
```

Look at the second line in hexadecimal. The last three digits, `abc`, stay the same, and only the front changes from 1 to 9. With 4 KiB pages, the offset is always the last three hexadecimal digits. This trick saves time in an interview.

### What is in an entry

| Bit or field | Meaning |
|---|---|
| Frame number | Where the page is in physical memory |
| Present (valid) | Is the page in memory now? |
| Writable, executable | What is allowed |
| User | May user mode use it, or only the kernel? |
| Accessed (reference) | Was it used lately? Set by the hardware |
| Dirty (modified) | Was it written since it was loaded? |

The dirty bit saves work. A page that was not changed can be dropped, because the disk still has the same content. A dirty page must be written first.

### Protection and sharing

Each process has its own table, so it can reach only the frames that its table names. That is the whole secret of memory protection. Sharing is just as simple: the tables of two processes name the same frame. The kernel uses this for the code of shared libraries, which is in memory once, and for shared memory. The rights are stored per page, so one process may write to a frame and the other only read it. Marking data pages as not executable stops many attacks.

### The usual calculations

Learn these four. They come up again and again.

1. **Bits**: offset bits = log2(page size). Page number bits = virtual address bits - offset bits.
2. **Number of pages** = 2^(page number bits).
3. **Size of a simple page table** = number of pages * size of an entry.
4. **Frame number bits** = physical address bits - offset bits.

Example: 32-bit virtual addresses, 4 KiB pages, 4 bytes per entry. The offset has 12 bits, so 20 bits remain for the page number. There are 2^20 = 1,048,576 pages, and the table needs 4 MiB. Each process needs such a table, even if it uses only a few pages. With 48-bit addresses, a simple table would have 2^36 entries, which is far too large. The next lesson shows the solution.

### Large or small pages

- **Small pages** waste less memory. On average, half of the last page of each region is unused. But the tables get larger.
- **Large pages** need smaller tables and fewer translations. Reading a large page from disk is efficient. But more memory is wasted, and a change of one byte makes a large page dirty.

Many processors also support **huge pages** of 2 MiB and 1 GiB. Databases and virtual machines use them, because fewer translations are needed for large amounts of memory.

> Do not mix up units. 1 KiB = 2^10, 1 MiB = 2^20 and 1 GiB = 2^30 bytes. Write every size as a power of two, and most tasks become additions and subtractions of the exponents.

### Exercise

A system has 16-bit virtual addresses, 1 KiB pages, 64 KiB of physical memory and 2-byte entries. Find the number of offset bits, the number of pages per process, the size of the page table and the number of frames. Then translate the virtual address 2500 when page 2 is in frame 6.

### Solution

1 KiB = 2^10, so the offset has 10 bits. 16 - 10 = 6 bits remain, so there are 64 pages. The table needs 64 * 2 = 128 bytes. The memory has 2^16 / 2^10 = 64 frames. The address: 2500 / 1024 = 2, rest 452. Page 2 is in frame 6, so the physical address is 6 * 1024 + 452 = 6596.

### Key points

- Pages and frames have the same fixed size, so there is no external fragmentation.
- A translation replaces the page number and keeps the offset.
- Page table size = number of pages * entry size, for each process.
- An entry also holds rights and the present, accessed and dirty bits.

### Questions

Question: How does paging protect the memory of one process from another?
Answer: Each process has its own page table, and only the kernel can change it. The hardware translates every address with the table of the running process. A process therefore has no address at all for a frame that is not in its table.

Question: A system has 32-bit addresses, 4 KiB pages and 4-byte entries. How large is a single-level page table?
Answer: The offset takes 12 bits, so 20 bits are left, which gives 2^20 pages. Times 4 bytes, that is 4 MiB for each process.

Question: What is the dirty bit for?
Answer: The hardware sets it when a page is written. When the kernel needs the frame, a clean page that came from the disk can simply be dropped. A dirty page must be written back first, which costs a disk write.

Question: What are the advantages and disadvantages of larger pages?
Answer: The page tables get smaller, and one cached translation covers more memory, so there are fewer translation misses. The price is more waste inside pages and more data to copy or write when a small part changes.

## The TLB and multi-level page tables
Paging as described has two problems. Every memory access needs a second access to read the page table, which would make programs half as fast. And a simple table for a large address space is far too big. Hardware solves the first with a cache and the second with a tree.

### The TLB

The **TLB** (translation lookaside buffer) is a small, very fast cache in the processor. It keeps recent translations from page to frame. It has only some dozens to a few thousand entries, but programs use the same pages again and again, so it is right most of the time, often in more than 99 percent of cases.

- **TLB hit**: the frame is found at once, and only the access to the data remains.
- **TLB miss**: the page table must be read. On x86 and ARM the hardware does this **page walk** by itself. On some other processors the kernel does it.

A TLB miss is not a page fault. After a miss, the translation is still in the page table. A page fault means that the page is not in memory, or that the access is not allowed.

### Effective access time

The average time is a weighted sum. Let the TLB need 1 ns, memory 100 ns, and let the hit rate be 98 percent. With a table of one level, a hit costs 1 + 100 ns and a miss 1 + 100 + 100 ns.

```python
def effective_time(hit_rate, tlb, memory, levels=1):
    hit = tlb + memory
    miss = tlb + levels * memory + memory
    return hit_rate * hit + (1 - hit_rate) * miss


for rate, levels in ((0.80, 1), (0.98, 1), (0.98, 4), (0.999, 4)):
    result = effective_time(rate, 1, 100, levels)
    print(f"hit rate {rate}, {levels} level(s): {result:.1f} ns")
```

Output:
```text
hit rate 0.8, 1 level(s): 121.0 ns
hit rate 0.98, 1 level(s): 103.0 ns
hit rate 0.98, 4 level(s): 109.0 ns
hit rate 0.999, 4 level(s): 101.4 ns
```

With four levels, a miss is much more expensive, so the hit rate matters even more. (In reality, parts of the page table are in the normal caches, so a walk is faster than this.)

### Multi-level tables

Most programs use a few small regions of a huge address space. So the table can have large empty parts. A **multi-level page table** leaves them out. The page number is split into several parts. The first part is an index into the top table, whose entry points to a second table, and so on. If a region is not used, its entry on a higher level is empty, and the tables below do not exist.

On x86-64 with 4 KiB pages, a virtual address of 48 bits is split like this:

```text
 | level 4 | level 3 | level 2 | level 1 | offset  |
 |  9 bits |  9 bits |  9 bits |  9 bits | 12 bits |
```

Each table has 2^9 = 512 entries of 8 bytes, which is exactly one page of 4 KiB. Newer systems can add a fifth level for 57 bits. This program splits an address.

```python
def split(address):
    offset = address & 0xFFF
    parts = [(address >> shift) & 0x1FF for shift in (39, 30, 21, 12)]
    return parts, offset


print(split(0x7F3A_1C2B_4D5E))
print(split(0x0000_0000_1000))


def tables_needed(pages):
    needed = set()
    for page in pages:
        for level in range(1, 5):
            needed.add((level, page >> 9 * level))
    return len(needed)


print(tables_needed(range(512)), tables_needed(range(1024)))
print(tables_needed([0, 2**35]))
```

Output:
```text
([254, 232, 225, 180], 3422)
([0, 0, 0, 1], 0)
4 5
7
```

512 pages next to each other (2 MiB) need only four tables of 4 KiB. The next 512 pages need one more. Two pages far apart need seven tables, because only the top table is shared. A simple table for 48 bits would need 2^36 * 8 bytes = 512 GiB.

### Other designs

- A **hashed page table** uses a hash of the page number to find the entry.
- An **inverted page table** has one entry for each physical frame, not for each virtual page. It names the process and page that use the frame. So the size depends on the real memory. Searching is harder, and it is usually combined with a hash.

### TLB and context switches

The translations belong to one address space. After a switch to another process, they would be wrong. The simple solution is to empty the TLB (a **flush**) at each switch. Better processors store a process tag in each entry, so entries of several processes can stay.

When the kernel changes a mapping, it must also remove the old entry from the TLBs of other cores that run the same process. It sends them an interrupt. This is called a **TLB shootdown**, and it can slow down programs with many threads that often map and unmap memory.

### Reach and huge pages

The **reach** of the TLB is the number of entries times the page size. With 1536 entries and 4 KiB pages, that is 6 MiB. A program that jumps randomly through 10 GiB has a TLB miss on nearly every access. With 2 MiB pages, the same number of entries covers 3 GiB. That is why databases use huge pages.

> Access memory in order when you can. Going through a large table row by row stays on the same page for many accesses. Going column by column may touch a new page on every access, and the same calculation can take several times longer.

### Exercise

The TLB needs 2 ns and memory 80 ns. The page table has two levels. Which hit rate do you need for an effective time of at most 90 ns?

### Solution

A hit costs 82 ns. A miss costs 2 + 2 * 80 + 80 = 242 ns. So 82 * h + 242 * (1 - h) = 242 - 160 * h must be at most 90. That gives h >= 152 / 160 = 0.95. You need at least 95 percent.

### Key points

- The TLB caches translations, and a high hit rate makes paging cheap.
- A TLB miss reads the page table. A page fault means that the page is missing or forbidden.
- Multi-level tables save space, because unused regions need no lower tables.
- Huge pages increase the reach of the TLB.

### Questions

Question: What is the difference between a TLB miss and a page fault?
Answer: On a TLB miss, the translation is not in the small cache, and the hardware reads it from the page table in memory. That takes some memory accesses. A page fault happens when the page table has no valid entry for the access, so the kernel must act, and it may need the disk, which is many thousand times slower.

Question: Why do modern systems use multi-level page tables?
Answer: A flat table for a 48-bit address space would need hundreds of gigabytes per process. Programs use only small parts of the space. With a tree, the tables for unused regions do not exist, so the size grows with the memory in use. The price is several memory accesses on a TLB miss.

Question: Calculate the effective access time for a hit rate of 90 percent, TLB 1 ns, memory 100 ns and one level.
Answer: A hit costs 101 ns and a miss 201 ns. So 0.9 * 101 + 0.1 * 201 = 90.9 + 20.1 = 111 ns.

Question: Why do databases often use huge pages?
Answer: They touch many gigabytes in a random order. With 4 KiB pages, the TLB covers only a few megabytes, so almost every access needs a page walk. With 2 MiB pages, the same entries cover 512 times more memory, and the walk is one level shorter.
