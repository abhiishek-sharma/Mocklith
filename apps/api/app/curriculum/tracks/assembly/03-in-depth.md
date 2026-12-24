---
title: Vectors, speed, security and ARM64
level: advanced
---

## Floating point and vector instructions
The general registers hold integers. Numbers with a fraction live in a second set of registers, `xmm0` to `xmm15`, each 128 bits wide. The same registers also hold several numbers at once, and one instruction can work on all of them.

### Single floating point numbers

| Instruction | Work |
|---|---|
| `movsd`, `movss` | load or store a double, or a float |
| `addsd`, `subsd`, `mulsd`, `divsd` | arithmetic on doubles |
| `sqrtsd` | square root |
| `cvtsi2sd` | integer to double |
| `cvttsd2si` | double to integer, cutting off the fraction |
| `cvtsd2si` | double to integer, rounding |
| `ucomisd` | compare and set flags |

In the names, `s` means scalar, one number, and the last letter is `d` for double (8 bytes) or `s` for single (4 bytes).

```nasm
section .data
price:  dq 19.5
rate:   dq 1.2

section .bss
buffer: resb 21

section .text
global _start
_start:
    movsd xmm0, [rel price]
    mulsd xmm0, [rel rate]      ; 23.4
    mov eax, 100
    cvtsi2sd xmm1, eax
    mulsd xmm0, xmm1
    cvtsd2si rdi, xmm0          ; 2340
    call print_number
    mov eax, 60
    xor edi, edi
    syscall

print_number:               ; rdi = number without a sign
    mov rax, rdi
    mov ecx, 10
    lea rsi, [rel buffer + 20]
    mov byte [rsi], 10
.next:
    xor edx, edx
    div rcx
    add dl, '0'
    dec rsi
    mov [rsi], dl
    test rax, rax
    jnz .next
    lea rdx, [rel buffer + 21]
    sub rdx, rsi
    mov eax, 1
    mov edi, 1
    syscall
    ret
```

Output:
```text
2340
```

There are no constants inside the instructions, so 19.5 and 1.2 stand in memory. To set a register to 0.0, write `xorps xmm0, xmm0`.

After `ucomisd`, use the **unsigned** jumps `ja` and `jb`. A comparison with NaN, "not a number", sets the parity flag. That is why compiled code often has a `jp` next to a comparison of doubles.

All `xmm` registers may be changed by a function that you call on Linux. If you need a value after a call, store it on the stack.

### Several numbers at once

A 128-bit register holds two doubles, four floats, four 32-bit integers or sixteen bytes. An instruction that works on all of them is called **SIMD**, "single instruction, multiple data". In the names, `p` stands for packed.

```nasm
section .data
align 16
list:   dd 1, 2, 3, 4, 5, 6, 7, 8

section .bss
buffer: resb 21

section .text
global _start
_start:
    movdqa xmm0, [rel list]         ; 1 2 3 4
    paddd xmm0, [rel list + 16]     ; 6 8 10 12
    pshufd xmm1, xmm0, 01001110b    ; 10 12 6 8
    paddd xmm0, xmm1                ; 16 20 16 20
    pshufd xmm1, xmm0, 10110001b    ; 20 16 20 16
    paddd xmm0, xmm1                ; 36 in each place
    movd edi, xmm0
    call print_number
    mov eax, 60
    xor edi, edi
    syscall

print_number:               ; rdi = number without a sign
    mov rax, rdi
    mov ecx, 10
    lea rsi, [rel buffer + 20]
    mov byte [rsi], 10
.next:
    xor edx, edx
    div rcx
    add dl, '0'
    dec rsi
    mov [rsi], dl
    test rax, rax
    jnz .next
    lea rdx, [rel buffer + 21]
    sub rdx, rsi
    mov eax, 1
    mov edi, 1
    syscall
    ret
```

Output:
```text
36
```

`paddd` adds four pairs in one step. At the end, the four partial sums must be joined, which `pshufd` helps with: it rearranges the four places. Joining is slow compared with the parallel part, so do it once after the loop and never inside it.

`movdqa` and `movaps` need an address that is a multiple of 16, and they stop the program otherwise. `movdqu` and `movups` work with any address and are as fast on modern processors when the data is aligned.

### Wider registers

| Extension | Registers | Width |
|---|---|---|
| SSE2 | `xmm` | 128 bits, on every x86-64 processor |
| AVX, AVX2 | `ymm` | 256 bits |
| AVX-512 | `zmm` | 512 bits, only on some |

AVX instructions start with `v` and have a separate target: `vaddps ymm0, ymm1, ymm2`. A program that uses them on a processor without them stops with an illegal instruction. So test first with the instruction `cpuid`, or let the C library choose a version when the program starts. After `ymm` code, run `vzeroupper` before you call older SSE code, or some processors become slow.

### The parts of a vector loop

1. A main loop handles whole blocks of 4 or 8 items.
2. A small loop handles the rest, item by item.
3. After the main loop, the partial results are joined.

A condition inside the loop cannot be a jump, because items may differ. Compare instructions such as `pcmpgtd` create a mask with all bits set where the condition is true. An `and` with the mask then keeps or removes values.

You seldom write this by hand. Compilers turn simple loops into vector code with `-O3`. For floats they do it only if you allow another order of additions, with `-ffast-math`, because rounding can then change. In C, **intrinsics** such as `_mm_add_epi32` give you the instructions while the compiler handles the registers.

### Exercise

You have a loop that adds floats with one `addss` per round. The array has 1003 items. Describe a version with `addps`, and name the two places where beginners make mistakes.

### Solution

The main loop runs 250 times and adds four floats per round into `xmm0`. Then the four partial sums are joined. A small loop with `addss` adds the last three items.

The first mistake is to forget the last three items, or to load four and read past the end. The second is to use `movaps` for an array that is not aligned to 16 bytes. The result can also differ in the last digits, because the additions happen in another order.

### Key points

- `xmm` registers hold one number (`sd`, `ss`) or several (`pd`, `ps`, `paddd`).
- After `ucomisd`, use `ja` and `jb`, and think of NaN.
- `movaps` needs aligned addresses, and `movups` does not.
- A vector loop needs a loop for the rest and a step that joins the results.
- Check that the processor has AVX before you use it.

### Questions

Question: What is SIMD, and when does it help?
Answer: One instruction works on several values in one wide register. It helps when the same operation is done on many items that lie next to each other, as in images, sound and matrices. It does not help when each item depends on the one before.

Question: Why does a compiler not vectorize a sum of floats by default?
Answer: Adding floats in another order can change the rounding, so the result would not be exactly what the source says. The compiler needs permission, for example through -ffast-math. For integers the order does not matter, so it happens by itself.

Question: What is the difference between movaps and movups?
Answer: Both move 16 bytes. `movaps` demands an address that is a multiple of 16 and faults otherwise. `movups` accepts any address and is just as fast on current processors for aligned data.

Question: What happens if a program with AVX2 instructions runs on an old processor?
Answer: The processor raises an illegal instruction fault, and the program is stopped. Portable programs check the features with cpuid at the start and choose a fitting function.

## Cache, branches and real speed
The number of instructions tells you little about speed. A modern processor runs several at once and out of order, so the limits are elsewhere. To make code faster, you must know what it is waiting for.

### Latency and throughput

**Latency** is the time until a result can be used. **Throughput** is how many such instructions can start per cycle. An integer multiplication has a latency of about three cycles, but a new one can start every cycle. So ten independent multiplications take about 12 cycles, and ten that each need the result before take about 30.

| Operation | Rough latency in cycles |
|---|---|
| add, and, mov | 1 |
| integer multiply | 3 |
| float add, multiply | 3 to 5 |
| load from the first cache | 4 to 5 |
| integer divide | 10 to 40 |
| wrong guess of a branch | 15 to 20 |
| load from main memory | 200 to 400 |

The numbers differ between processors. The order of size stays the same.

A chain in which each step needs the last result is a **dependency chain**, and it sets the lower limit for the time of a loop. If a sum of floats has a latency of 4, one chain adds one number per 4 cycles. With four separate sums that are joined at the end, the processor works on four at once. This is one reason for **loop unrolling**.

### Memory

Data travels from main memory to the processor in blocks of 64 bytes, called **cache lines**. Three levels of cache keep copies of recent lines.

| Level | Typical size | Rough time |
|---|---|---|
| L1 | 32 to 64 KB per core | 4 to 5 cycles |
| L2 | 0.5 to 2 MB per core | about 15 cycles |
| L3 | many MB, shared | 40 to 80 cycles |
| main memory | gigabytes | hundreds of cycles |

If you walk through an array in order, the next items are already there, and the processor also loads the following lines in advance. If you jump around, each step may wait for main memory. So a linked list can be many times slower than an array, although it runs the same number of instructions. For the same reason, go through a grid row by row, as it lies in memory.

### Branches

The processor guesses the result of each branch and starts the work early. A wrong guess throws that work away. Loops and error checks are guessed right almost always. A branch that depends on random data is wrong half of the time.

For such cases, `cmov` picks a value without a jump:

```nasm
; rdi = array of 64-bit values, rsi = count (at least 1)
; returns the largest value in rax, with no branch on the data
largest:
    mov rax, [rdi]
.next:
    mov rcx, [rdi]
    cmp rcx, rax
    cmovg rax, rcx
    add rdi, 8
    dec rsi
    jnz .next
    ret
```

It has its own cost: both inputs must be ready, and the result joins the dependency chain. With sorted or regular data, a branch is guessed right and is faster.

### Small things that matter

- `xor eax, eax` is better than `mov eax, 0`. It is shorter, and the processor knows that the result does not depend on the old value.
- Writing only `al` and then reading `eax` can cost time, because the parts must be joined. Use `movzx`.
- Reading a value right after you stored it with another size can be slow, because the store has not reached the cache yet.
- Two cores that write to the same cache line slow each other down, even at different addresses. This is **false sharing**.
- Memory is managed in **pages** of 4 KB. The processor keeps recent page addresses in a small table, the **TLB**. Data spread over very many pages misses there too.

### Measuring

Do not guess. On Linux:

```bash
perf stat ./program
perf record ./program
perf annotate
```

`perf stat` prints cycles, instructions, wrong branches and cache misses. Look at instructions per cycle. A value of 3 or 4 is very good, and one below 1 usually means waiting for memory. `perf annotate` shows the time beside each instruction. The time is often shown on the instruction **after** the slow one.

For small tests, run the code many times, take the lowest or the median time, and make sure that the result is used. Otherwise a compiler may remove the work.

### In which order to optimize

1. Use a better algorithm.
2. Touch less memory, and touch it in order.
3. Remove branches that cannot be guessed.
4. Shorten dependency chains and use vectors.
5. Only then choose single instructions.

### Exercise

A loop adds `values[index[i]]` for random indexes in an array of 1 GB. `perf stat` shows 0.2 instructions per cycle. A colleague wants to unroll the loop. Is that a good idea?

### Solution

Hardly. A value of 0.2 means that the processor waits, and with random positions in 1 GB nearly every load goes to main memory. Unrolling removes a few additions and jumps that cost almost nothing here.

Better ideas: sort the indexes so that near positions follow each other, store the needed values close together, or request later items in advance with `prefetcht0 [rdi + rcx*8]`. Large pages also help, because the page table is missed less often.

### Key points

- Count what the processor waits for, not the instructions.
- Independent work runs side by side, and a dependency chain does not.
- Memory comes in lines of 64 bytes, and order beats random access.
- A wrong branch guess costs 15 to 20 cycles, and `cmov` avoids it at its own price.
- Measure with `perf stat` before and after each change.

### Questions

Question: When can replacing a branch with cmov make code slower?
Answer: When the branch is easy to predict. The processor would guess right and continue at once, while cmov must wait for both inputs and the comparison, which can add a long chain of waiting.

Question: Why is walking a linked list slower than walking an array of the same length?
Answer: The array lies in order, so one cache line brings several items, and the next lines are fetched early. Each node of a list can lie anywhere, and its address is known only after the node before was loaded. So the loads wait for each other and often for main memory.

Question: What do instructions per cycle tell you?
Answer: They show how well the processor is used. A low value means that it waits, mostly for memory or after wrong branch guesses. A high value means that fewer or wider instructions are the next step.

Question: What is the difference between latency and throughput?
Answer: Latency is how long one result takes. Throughput is how many operations can start per cycle. Independent operations are limited by throughput, and operations that need each other's results are limited by latency.

## Atomic instructions and memory order
When two cores change the same memory, a plain load, add and store can lose an update. Both may read 5, both add 1, and both write 6. This lesson shows which instructions prevent it, and what other cores can see.

### The lock prefix

The `lock` prefix makes one instruction **atomic**: other cores see all of it or none.

| Instruction | Effect |
|---|---|
| `lock add [x], 1` | adds, without returning the old value |
| `lock xadd [x], eax` | adds, and puts the old value into `eax` |
| `lock cmpxchg [x], ecx` | writes `ecx` only if `[x]` equals `eax` |
| `xchg [x], eax` | swaps, always locked with memory |
| `lock bts [x], 3` | sets a bit and reports the old one |

```nasm
section .bss
counter: resd 1
guard:   resd 1

section .text
next_id:                    ; returns the old counter in eax
    mov eax, 1
    lock xadd [rel counter], eax
    ret

acquire:
    mov eax, 1
    xchg eax, [rel guard]   ; atomic swap
    test eax, eax
    jz .done                ; it was 0, so the lock is ours
.wait:
    pause
    cmp dword [rel guard], 0
    jne .wait
    jmp acquire
.done:
    ret

release:
    mov dword [rel guard], 0
    ret
```

`acquire` is a **spin lock**. It swaps a 1 into the guard. If the old value was 0, the lock was free. If not, it waits with normal reads, which are cheap because they stay in the own cache, and tries again when it looks free. `pause` tells the processor that this is a waiting loop.

A spin lock is right only for a few instructions. If the owner is stopped by the system, all others burn time. Real locks spin for a short time and then ask the system to sleep, on Linux with the system call `futex`.

### Compare and swap

`cmpxchg` is the tool for every other change. The pattern is: read, compute a new value, write it only if nobody was faster, else repeat.

```nasm
; adds 1 to [rdi], but never above esi
add_limited:
    mov eax, [rdi]
.retry:
    cmp eax, esi
    jae .full
    lea ecx, [rax + 1]
    lock cmpxchg [rdi], ecx     ; on failure eax gets the current value
    jne .retry
.full:
    ret
```

If another core changed the value, `cmpxchg` loads the new value into `eax`, clears the zero flag, and the loop computes again.

One trap has a name: the **ABA problem**. A value changes from A to B and back to A. `cmpxchg` sees A and believes that nothing happened. With pointers to nodes that were freed and used again, this breaks lists. A counter beside the pointer, changed on each write, solves it. `cmpxchg16b` can compare both at once.

### What other cores can see

Each core has a **store buffer**. A store waits there before it reaches the cache. The core itself sees its own stores at once, but other cores see them later. On x86-64 the rules are strict:

- Loads are not reordered with other loads.
- Stores are not reordered with other stores.
- A store is not moved before an earlier load.
- A store **can** be delayed while a later load from a **different** address runs first.

Only the last case is visible. It breaks this classic pattern, where two cores each announce their wish and then look at the other:

```text
core 1: want1 = 1, then read want2
core 2: want2 = 1, then read want1
```

Both can read 0 and both can enter. An instruction with `lock`, or `mfence`, between the store and the load stops this, because it waits until the store buffer is empty.

For a normal lock, x86-64 needs nothing more: `xchg` is a full barrier, and a plain store is enough to release. ARM processors reorder more, so code that works by luck on x86-64 can fail there.

### The compiler also reorders

Even where the processor keeps the order, a compiler may move or remove loads and stores. In C, use the types from `stdatomic.h`. The memory orders there become normal `mov` instructions on x86-64 for acquire and release, and a locked instruction for the strictest stores. `volatile` is not a replacement: it does not make changes atomic, and it orders nothing between cores.

### The cost

A locked instruction takes about 20 cycles if the line is already in the own cache. If several cores fight for the same line, it moves between them, and each step can cost hundreds. So a single counter for all threads does not become faster with more cores. Give each thread its own counter on its own cache line, and add them up when you need the total.

### Exercise

Two threads run `inc dword [rel counter]` one million times each. On a machine with one core, the result is always two million. On a machine with several cores it is less. Explain both.

### Solution

On one core, a thread can be interrupted only between two instructions. `inc` with memory is one instruction, so no other thread can come in between.

With several cores, the instruction still consists of a load, an addition and a store inside the processor. Two cores can load the same value at the same time, and one update is lost. `lock inc dword [rel counter]` keeps the cache line for the whole step.

### Key points

- `lock` makes one read-modify-write instruction atomic.
- `cmpxchg` in a loop can build any atomic change.
- On x86-64, only a store followed by a load from another address can appear in the other order.
- `xchg` with memory is always locked and is also a full barrier.
- Many cores on one cache line are slow, so split counters.

### Questions

Question: Which reordering can other cores see on x86-64, and how do you prevent it?
Answer: A store can be delayed while a later load from a different address completes first. Put a locked instruction or mfence between them when the order matters.

Question: How does lock cmpxchg work?
Answer: It compares the memory value with rax or eax. If they are equal, it writes the new value and sets the zero flag. Otherwise it loads the current value into eax, so the program can compute again and retry. The whole step is atomic.

Question: Why does a spin lock wait with normal reads and not with xchg in a loop?
Answer: Each xchg needs the cache line for itself, so waiting cores would pull it back and forth and slow the owner down. A read can use a shared copy in the own cache. Only when the lock looks free is xchg tried again.

Question: Is volatile in C enough for a counter that two threads change?
Answer: No. It only makes the compiler do each load and store. The addition is still three steps, and updates can be lost. An atomic type or a lock is needed.

## Linking, memory protection and attacks
A program file is more than code. This lesson shows what the linker and the system do with it, how a classic attack works, and which protections stop it. You need this for debugging as well as for security interviews.

### What is in the file

On Linux, programs and libraries use the format **ELF**. The linker joins the sections of all object files.

| Section | Content | Rights in memory |
|---|---|---|
| `.text` | instructions | read, execute |
| `.rodata` | constants | read |
| `.data` | variables with a start value | read, write |
| `.bss` | variables that start at zero | read, write |

When the program starts, the system maps these parts into the **virtual memory** of the process. Every process has its own addresses. A table translates them to real memory, page by page, and stores the rights of each page. A write to `.rodata` or a jump into `.data` breaks the rights and causes a segmentation fault.

An object file contains places where the address is not known yet. These entries are called **relocations**. The linker fills them in. "Undefined reference" means that a label is used that no object file defines.

### Shared libraries

With static linking, the library code is copied into the program. With dynamic linking, the program only names the library, and a **dynamic loader** connects it at the start.

Library code can be loaded at any address, so it must not contain fixed addresses. This is **position-independent code**. It uses distances from `rip`, which is what `rel` does in NASM. For things in other libraries, there are two tables:

- The **GOT**, global offset table, holds addresses that the loader fills in.
- The **PLT**, procedure linkage table, has a small piece of code for each function, which jumps through the GOT.

So `call printf wrt ..plt` goes to the PLT, from there to the address in the GOT, and then into the library.

### A buffer overflow

Local arrays lie on the stack, and the return address lies above them. If a program copies more bytes than fit, it writes over the saved registers and then over the return address.

```text
higher addresses
  return address        <- overwritten last
  saved rbp
  buffer[32]            <- the copy starts here and goes up
lower addresses
```

When the function ends, `ret` jumps to the address that came from the input. An attacker who controls the input controls the program. Early attacks placed their own machine code in the buffer and jumped to it.

### Protections

| Protection | What it does | What it does not do |
|---|---|---|
| stack canary | a secret value before the return address, checked before `ret` | does not stop other kinds of writes |
| non-executable memory (NX) | data and stack cannot be run as code | does not stop reuse of existing code |
| ASLR | random addresses for stack, heap and libraries | fails if an address leaks |
| PIE | the program itself gets a random address too | same limit |
| read-only GOT (RELRO) | function addresses cannot be changed after the start | only for this table |
| shadow stack, CET | the processor keeps a second copy of return addresses | needs support by hardware and system |

Compilers and systems switch most of them on by default. In disassembled code, the canary shows as a load from `fs:0x28` at the start of a function and a comparison before the end. `endbr64` at the start of functions belongs to CET. It marks places where an indirect jump may land.

Because of NX, attackers use code that is already there. They find short pieces that end with `ret`, called **gadgets**, and put a list of their addresses on the stack. Each `ret` starts the next piece. This is **return-oriented programming**, ROP. ASLR makes it hard, because the addresses are not known. That is why a leaked pointer in an error message is a real weakness.

`checksec` and `readelf -l` show which protections a program has. An assembly file without the line `section .note.GNU-stack noalloc noexec nowrite progbits` can make the stack of the whole program executable. So put it at the end of every file.

### Writing safe assembly

- Check every length before a copy, with an unsigned comparison.
- Compute sizes so that they cannot overflow, or test the carry flag.
- Do not make decisions about secrets with jumps or table lookups. Their time can be measured. Compare secret data completely, without leaving early.
- Clear registers and memory that held keys.

### Exercise

A function reads a length of 4 bytes from a packet into `eax`, checks it like this and then copies. Find the weakness.

```nasm
    mov eax, [rsi]
    cmp eax, 256
    jg .too_long
    mov ecx, eax
    rep movsb
```

### Solution

`jg` is a signed jump. A length of `0xffffffff` is -1 and passes the check. `mov ecx, eax` then gives a count of more than four billion, and `rep movsb` overwrites everything after the buffer. The right jump is `ja`, for unsigned numbers. A length can never be negative, so an unsigned comparison is always right for it.

### Key points

- The system gives each page of memory its own rights.
- Position-independent code uses distances from `rip`, and calls into libraries go through PLT and GOT.
- A buffer overflow can replace the return address.
- Canaries, NX and ASLR make attacks harder, but they do not remove the bug.
- Check lengths with unsigned comparisons.

### Questions

Question: How can a too long input take control of a program?
Answer: If it is copied into a local buffer without a check, it overwrites the memory above, including the return address. When the function returns, the processor jumps to the address from the input. The attacker chooses that address.

Question: What does a stack canary do?
Answer: The compiler places a secret value between the local buffers and the return address. Before the function returns, the value is compared. An overflow that reaches the return address has also changed the canary, so the program stops.

Question: What is return-oriented programming, and which protection did it answer?
Answer: The attacker puts a chain of addresses on the stack, and each leads to a short piece of existing code that ends with ret. No new code is needed. It is the answer to memory that cannot be executed. Random addresses and shadow stacks make it harder.

Question: What are the PLT and the GOT?
Answer: The GOT is a table with addresses that the dynamic loader fills in. The PLT holds a small jump for each external function that goes through the GOT. Together they let position-independent code call functions whose address is known only at run time.

## ARM64 compared with x86-64
Phones, many servers, small boards and newer laptops use ARM processors. Their 64-bit instruction set is called **ARM64** or AArch64. If you know x86-64, you can learn to read it in a day. The ideas are the same, and the rules are more regular.

### The main differences

| Topic | x86-64 | ARM64 |
|---|---|---|
| Size of an instruction | 1 to 15 bytes | always 4 bytes |
| General registers | 16 | 31, `x0` to `x30`, lower half `w0` to `w30` |
| Operands | target is also a source | separate target: `add x0, x1, x2` |
| Memory | most instructions can use it | only loads and stores |
| Zero | `xor eax, eax` | register `xzr` always reads as 0 |
| Return address | on the stack | in the register `x30`, called `lr` |
| Arguments | `rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9` | `x0` to `x7` |
| Result | `rax` | `x0` |
| Kept by the called function | `rbx`, `rbp`, `r12` to `r15` | `x19` to `x28`, `x29`, and `sp` |
| System call on Linux | number in `rax`, `syscall` | number in `x8`, `svc #0` |
| Memory order | strict | weak |

ARM64 is a **load-store architecture**: arithmetic works only on registers. This makes each instruction simple. x86-64 is a **CISC** design with many forms, and ARM64 is a **RISC** design. Inside, modern processors of both kinds are similar, because x86-64 instructions are split into simple steps.

### The same loop twice

The sum of an array, first as you know it, then for ARM64. Tools for ARM64 usually use this notation, with the target first and `//` for comments.

```nasm
total:                      ; rdi = values, rsi = count, at least 1
    xor eax, eax
.next:
    add rax, [rdi]
    add rdi, 8
    dec rsi
    jnz .next
    ret
```

```armasm
total:                      // x0 = values, x1 = count, at least 1
    mov x2, #0
next:
    ldr x3, [x0], #8        // load, then add 8 to x0
    add x2, x2, x3
    subs x1, x1, #1         // subtract and set flags
    b.ne next
    mov x0, x2
    ret
```

- `ldr` loads and `str` stores. `[x0], #8` uses the address and moves the pointer afterwards. `[x0, #8]!` moves it first. `[x0, x1, lsl #3]` is base plus index times 8.
- Arithmetic sets flags only if the name ends with `s`, as in `subs` and `adds`. `cmp` also sets them.
- Conditions follow a dot: `b.eq`, `b.lt` for signed and `b.lo` for unsigned numbers.
- `cbz x0, label` jumps if a register is zero, without a comparison.
- `csel x0, x1, x2, lt` is the counterpart of `cmov`.

### Functions

`bl function` stores the return address in `x30` and jumps. `ret` jumps to `x30`. A function that calls nothing needs no stack at all. One that calls others must save `x30` first:

```armasm
work:
    stp x29, x30, [sp, #-16]!   // save frame pointer and return address
    mov x29, sp
    bl helper
    ldp x29, x30, [sp], #16
    ret
```

`stp` and `ldp` store and load a pair. There is no `push` and no `pop`. `sp` must always be a multiple of 16 when it is used for memory.

### Constants

Because every instruction has 4 bytes, a large constant does not fit. It is built in parts with `movz` and `movk`, or loaded from memory. An address of a label takes two instructions, `adrp` for the page and `add` for the place in it.

### Memory order

Here is the most important practical difference. On ARM64, other cores can see loads and stores in nearly any order, unless the program says otherwise. A program that writes data and then sets a flag may show the flag first.

- `ldar` is a load with **acquire**: later accesses do not move before it.
- `stlr` is a store with **release**: earlier accesses do not move after it.
- `dmb ish` is a full barrier.

Atomic changes use a pair, `ldaxr` and `stlxr`, in a loop that repeats if another core interfered. Newer processors also have single instructions such as `ldadd` and `cas`.

So a missing barrier in C code can stay hidden for years on x86-64 and appear on the first ARM machine. The fix belongs into the C code, with proper atomic types.

### Vectors

ARM64 has 32 vector registers of 128 bits, `v0` to `v31`, with the instruction set **NEON**: `add v0.4s, v1.4s, v2.4s` adds four 32-bit numbers. Newer ones have **SVE**, where the width is not fixed, so the same program runs with 128 or 512 bits.

### Exercise

Translate this x86-64 function to ARM64. It returns the larger of two signed 64-bit numbers.

```nasm
larger:
    mov rax, rdi
    cmp rdi, rsi
    cmovl rax, rsi
    ret
```

### Solution

```armasm
larger:
    cmp x0, x1
    csel x0, x0, x1, ge
    ret
```

The arguments arrive in `x0` and `x1`, and the result also goes to `x0`. `csel` chooses between two registers and writes the result into a third place, so no copy is needed at the start.

### Key points

- ARM64 instructions all have 4 bytes and separate targets.
- Only loads and stores touch memory.
- The return address is in `x30`, and functions that call others must save it.
- Arguments go in `x0` to `x7`, and the result is in `x0`.
- ARM64 has a weak memory order, so correct barriers matter more.

### Questions

Question: What is a load-store architecture?
Answer: Only special instructions move data between memory and registers, and all arithmetic works on registers. ARM64 is built this way. On x86-64, an add can read one operand directly from memory.

Question: Where is the return address on ARM64, and what follows from that?
Answer: `bl` puts it into the register x30, not on the stack. A function that calls no other function can return without touching memory. A function that makes calls must save x30 first, or it cannot find its way back.

Question: A lock-free queue works on x86 servers and fails on ARM. What is the likely cause?
Answer: The code relies on the strict order of x86. On ARM, a flag or pointer can become visible before the data it announces. The code needs release on the store and acquire on the load, through atomic types.

Question: Why is ARM64 code sometimes longer than x86-64 code for the same work?
Answer: Every instruction has 4 bytes, and an operation on memory needs a load, the arithmetic and a store. Large constants need several instructions. On the other side, separate targets and more registers save many copies, so the difference is often small.
