---
title: Interview preparation
level: advanced
---

## Tricky questions and small routines
Assembly comes up in interviews for operating systems, embedded devices, compilers, security, games and high-speed trading. You are seldom asked to write long programs. You are asked to read ten lines aloud, to explain what a crash means, and to write one short routine. This lesson trains these three.

### Read aloud

Say what each function returns for two integers in `edi` and `esi`.

```nasm
f1:
    lea eax, [rdi + rsi]
    ret

f2:
    xor eax, eax
    cmp edi, esi
    sete al
    ret

f3:
    mov eax, edi
    and eax, 1
    ret

f4:
    lea eax, [rdi - 1]
    and eax, edi
    ret
```

- `f1` returns the sum. No memory is read, although there are brackets.
- `f2` returns 1 if both are equal, else 0.
- `f3` returns 1 for an odd number.
- `f4` removes the lowest bit that is 1. If the result is 0, the number was a power of two, or 0. This trick is a favorite.

### Pairs that get mixed up

| Pair | The difference |
|---|---|
| `mov rax, x` and `mov rax, [x]` | the address, against the value there (NASM) |
| `lea` and `mov` with brackets | computes the address, against loading from it |
| `cmp` and `test` | subtraction, against a bitwise and |
| `jl` and `jb` | signed, against unsigned |
| `shr` and `sar` | fills with zeros, against copies the sign |
| `mul` and `imul` | unsigned, against signed |
| caller-saved and callee-saved | you must protect it, against the function must restore it |
| `.data` and `.bss` | stored in the file, against only its size is stored |

### Small tricks that you should recognize

```nasm
    xor eax, eax            ; eax = 0
    test eax, eax           ; is it zero or negative?
    lea eax, [rdi + rdi*2]  ; times 3
    neg eax                 ; change the sign
    sbb eax, eax            ; -1 if the carry flag is set, else 0
    and rsp, -16            ; align the stack down to 16
    nop                     ; does nothing, used to align code
```

`xchg eax, ebx` can also be written as three `xor` instructions without a third register. This is an old puzzle. Say that it is slower than a normal swap through a register, and that it gives zero if both operands are the same place.

### Write a routine

**Reverse an array of 4-byte numbers in place.** Two pointers walk toward each other.

```nasm
section .data
text:   db "stressed"
size:   equ $ - text
line:   db 10

section .text
global _start
_start:
    lea rdi, [rel text]
    mov esi, size
    call reverse
    mov eax, 1
    mov edi, 1
    lea rsi, [rel text]
    mov edx, size + 1
    syscall
    mov eax, 60
    xor edi, edi
    syscall

reverse:                    ; rdi = bytes, rsi = count
    lea rsi, [rdi + rsi - 1]
.next:
    cmp rdi, rsi
    jae .done
    mov al, [rdi]
    mov cl, [rsi]
    mov [rdi], cl
    mov [rsi], al
    inc rdi
    dec rsi
    jmp .next
.done:
    ret
```

Output:
```text
desserts
```

This version works on bytes. For 4-byte numbers, use `eax` and `ecx`, move the pointers by 4, and set the end to `[rdi + rsi*4 - 4]`. While you write, talk about three points: what happens with zero items, why the comparison is unsigned, and which registers you use. All of them here may be changed freely, so nothing must be saved.

The comparison with zero items: `rsi` becomes `rdi - 1`, so `jae` ends the loop at once.

### Explain in one or two sentences

- **What is a register?** A small storage place inside the processor that instructions work on directly.
- **What is a calling convention?** The agreement about where arguments and results are, and which registers a function must keep.
- **What does an interrupt do?** It stops the current code, saves its state and runs a handler of the system. Afterwards the code goes on.
- **What is a system call?** A controlled change from the program into the operating system, with a number that says what is wanted.
- **What is virtual memory?** Each process sees its own addresses, and the processor translates them to real memory with tables that the system manages.
- **What is speculative execution?** The processor runs instructions before it knows whether they are needed. Wrong work is thrown away, but its traces in the cache can sometimes be measured, which led to attacks such as Spectre.

### Exercise

Write a function that counts the bits that are 1 in `rdi`, without `popcnt`. Use the trick from `f4`.

### Solution

```nasm
count_ones:
    xor eax, eax
.next:
    test rdi, rdi
    jz .done
    lea rcx, [rdi - 1]
    and rdi, rcx            ; remove the lowest 1
    inc eax
    jmp .next
.done:
    ret
```

The loop runs once for each bit that is 1, and not 64 times. Then mention that `popcnt rax, rdi` does it in one instruction on all current processors.

### Key points

- `lea` never reads memory.
- `x & (x - 1)` removes the lowest set bit and tests for powers of two.
- Say aloud whether a comparison is signed or unsigned.
- Name the registers that your routine changes.
- Talk about zero items before the interviewer asks.

### Questions

Question: What does `lea eax, [rdi - 1]` followed by `and eax, edi` compute?
Answer: It clears the lowest bit that is 1. If the result is zero, the number had at most one such bit, so it was zero or a power of two. This is a common test in allocators and hash tables.

Question: Why is `xor eax, eax` preferred over `mov eax, 0`?
Answer: It is shorter in machine code, and processors recognize it as a zero that does not depend on the old value. The only difference to remember is that it changes the flags, so it must stand before a comparison and not after it.

Question: What does `.bss` contain, and why is it separate from `.data`?
Answer: It holds variables that start at zero. The file stores only the size, and the system provides cleared memory at the start. A large empty buffer in .bss therefore does not make the program file larger.

Question: What happens in the processor when a program makes a system call?
Answer: The syscall instruction saves the return address in rcx and the flags in r11, switches to the protected mode of the kernel and jumps to a fixed entry. The kernel reads the number in rax, does the work and returns the result in rax.

## Scenario questions with full answers
The longer questions put you into a situation: a crash, a slow function, a strange piece of code. The interviewer looks at your order of thinking. Say what you check first and what each result would tell you.

### Scenario 1: a crash report without source

*A customer sends a crash report. The program stopped with a segmentation fault at `mov eax, [rax + 0x18]`, and `rax` was 0. What do you conclude?*

The code read four bytes at offset 24 of a structure, and the pointer to it was null. An offset that small with a null base is the typical picture of `object->field`. Next, find the function by its address with the debug symbols, for example with `addr2line`, and look at which structure has a field at offset 24. Then look a few lines up to see where `rax` came from. Often it is the result of a call that can return null, and the check is missing.

If `rax` held a large senseless number, the conclusion would be another one: used after it was freed, or overwritten.

### Scenario 2: faster in theory

*You replaced a loop by a version with half as many instructions, and it became slower. Why can that be?*

Go through the possible reasons and how to tell them apart with `perf stat`:

1. The new version waits for memory more often, for example because it reads in another order. Look at the cache misses.
2. A branch is now harder to guess. Look at the wrong branches.
3. The instructions form one long dependency chain, while the old ones could run side by side. Instructions per cycle drop without cache misses.
4. One of the new instructions is slow, such as a division.
5. The measurement is wrong: the first run warmed the cache for the second.

Then say how you would confirm it: change one thing, measure many times, and compare.

### Scenario 3: explain what this code protects

*You see this at the start and end of many functions. What is it?*

```nasm
    mov rax, [fs:0x28]
    mov [rsp + 0x18], rax
    ; ... body
    mov rdx, [rsp + 0x18]
    sub rdx, [fs:0x28]
    jne .smashed
```

It is a stack canary. The value at `fs:0x28` is random and belongs to the thread. A copy is placed on the stack, above the local buffers and below the return address. Before the function returns, the copy is compared. If an overflow changed it, the code calls a function that ends the program.

Add the limits: it finds only writes that run over the canary, and only when the function returns. A write to a chosen address, or a leak of the value, gets around it.

### Scenario 4: a function that fails only on some calls

*An assembly routine works in all tests. In the real program, it sometimes makes a completely different function return wrong values.*

The routine probably changes a register that it must keep, such as `rbx` or `r12`. The test program did not use that register, so nothing was noticed. Compare the list of changed registers with the calling convention. To prove it, call the routine from a small wrapper that fills all kept registers with known values and compares them afterwards.

Second candidate: the routine writes just past the end of its buffer and damages a neighbor. Third: it leaves the direction flag set, so later `rep movsb` copies backward.

### Scenario 5: should we write this in assembly?

*A manager asks whether the image filter should be rewritten in assembly.*

Not as the first step. First measure whether the filter is really the slow part. Then look at the C code: the order of memory access, the compiler options, and whether the compiler already uses vector instructions. The next step is intrinsics in C, which give the same instructions while the compiler handles registers and can move the code to a new processor.

Hand-written assembly pays off for a small, stable, very hot function, or when an instruction has no other way in. Its cost: one version per processor family, harder tests, and few people who can maintain it. If you do write it, keep the C version as a reference for tests and as a fallback.

### Scenario 6: read the machine

*How many bytes does this read or write, and what must be true for it to be safe?*

```nasm
    mov ecx, 64
    rep stosb
```

It writes 64 bytes with the value in `al`, from `rdi` upward. For it to be safe, `rdi` must point to at least 64 bytes that belong to you, and the direction flag must be 0. Afterwards, `rdi` has moved by 64 and `rcx` is 0. A strong candidate mentions these last two facts without being asked.

### Exercise

In two minutes: *"Explain what happens between typing `./program` and the first instruction of `main`."* Write five short steps.

### Solution

1. The shell creates a new process with `fork` or a similar call, and the new process calls `execve` with the path.
2. The kernel reads the ELF header, creates a fresh address space and maps the sections with their rights. It places arguments and environment on the stack.
3. If the program needs shared libraries, the kernel also maps the dynamic loader and starts it. The loader maps the libraries and fills in the addresses.
4. Control goes to `_start`, a short piece of assembly from the C library. It passes the arguments on to a start function, which sets up the library and runs constructors.
5. This function calls `main`. When `main` returns, its result goes to `exit`.

### Key points

- A crash at a small address means a null pointer with a field offset.
- Explain slow code by waiting: memory, branches, dependency chains.
- Wrong values in a different function point to a register that was not kept.
- Try better C, compiler options and intrinsics before assembly.
- Name side effects such as moved pointers and changed flags.

### Questions

Question: A program crashed while reading address 0x18. What does the address tell you?
Answer: It is close to zero, so a null pointer was most likely used with an offset. The code read a field at offset 24 of a structure. I would look for the call that returned null and for the missing check.

Question: How would you prove that an assembly function does not preserve a register?
Answer: I write a wrapper that puts known values into rbx, rbp and r12 to r15, calls the function and compares them afterwards. A debugger can show the same by printing the registers before the call and after it.

Question: When is hand-written assembly the right choice today?
Answer: For a small and very hot function where measurements show a clear gain over intrinsics, for start code of an operating system or device, and for instructions that C cannot reach. In other cases, the cost of maintenance and one version per processor is too high.

Question: What runs before main in a C program on Linux?
Answer: The kernel maps the program and starts the dynamic loader, which connects the shared libraries. Then `_start` runs, and the C library sets itself up and calls constructors. Only after that is main called with its arguments.
