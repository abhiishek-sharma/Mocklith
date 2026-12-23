---
title: Assembly (x86-64)
group: languages
summary: Read and write x86-64 instructions, and understand what compiled code really does.
aliases: x86-64 assembly, x86 assembly, assembly language, NASM, MASM
---

# Basic

## Registers, memory and simple instructions
A processor works on registers, which are a few very fast storage places inside it. x86-64 has sixteen general ones, such as `rax`, `rbx`, `rdi` and `r8` to `r15`, each 64 bits wide. `eax` is the lower half of `rax`, and `al` is its lowest byte. An instruction such as `add rax, 5` changes a register. Square brackets mean memory: `[count]` is the value stored at that address. Most instructions cannot have two memory operands, so you load, compute and store. One detail surprises people: writing to `eax` sets the upper half of `rax` to zero, but writing to `al` or `ax` leaves the rest as it was.

```nasm
section .data
count:  dq 5

section .text
global _start
_start:
    mov rax, 10
    add rax, [rel count]    ; rax is now 15
    mov [rel count], rax    ; store it back in memory

    mov rdi, [rel count]    ; exit code 15
    mov eax, 60             ; exit on Linux
    syscall
```

Question: What is the difference between mov rax, rbx and mov rax, [rbx]?
Answer: The first copies the value in rbx. The second treats the value in rbx as an address and loads the eight bytes stored in memory there.

## Asking the system to do work
A program cannot write to the screen or open a file by itself. It asks the operating system with a system call. On 64-bit Linux you put the call number in `rax`, the arguments in `rdi`, `rsi`, `rdx`, `r10`, `r8` and `r9`, and then run `syscall`. The result comes back in `rax`, and a small negative number means an error. The `syscall` instruction also overwrites `rcx` and `r11`, so do not keep values there. Call numbers differ between systems and between 32-bit and 64-bit Linux. This is why most programs call the C library instead, which hides the difference.

```nasm
section .data
text:   db "ready", 10
length: equ $ - text

section .text
global _start
_start:
    mov eax, 1              ; write
    mov edi, 1              ; standard output
    lea rsi, [rel text]
    mov edx, length
    syscall

    mov eax, 60             ; exit
    xor edi, edi            ; code 0
    syscall
```

Output:
```text
ready
```

Question: Why can a value you keep in rcx be lost when your code makes a Linux system call?
Answer: The syscall instruction itself uses rcx and r11 to store the return address and the flags, so the old values are overwritten. Keep values in other registers or on the stack.

# Intermediate

## The stack and the calling convention
The stack holds return addresses, saved registers and local data. It grows toward lower addresses, and `rsp` points at its top. `call` pushes the return address and `ret` pops it. Functions agree on rules, called the calling convention. On Linux and macOS the first six integer arguments go in `rdi`, `rsi`, `rdx`, `rcx`, `r8` and `r9`, and the result comes back in `rax`. A function must keep `rbx`, `rbp` and `r12` to `r15` for its caller, and it may change the others. `rsp` must be a multiple of 16 before each `call`. Breaking this rule often crashes inside a library function that uses vector instructions. Windows uses different registers.

```nasm
section .bss
out:    resb 2

section .text
global _start
add3:                       ; returns a + b + c
    lea rax, [rdi + rsi]
    add rax, rdx
    ret

_start:
    mov edi, 1
    mov esi, 2
    mov edx, 4
    call add3
    add al, '0'             ; turn 7 into the character 7
    mov [rel out], al
    mov byte [rel out + 1], 10

    mov eax, 1
    mov edi, 1
    lea rsi, [rel out]
    mov edx, 2
    syscall
    mov eax, 60
    xor edi, edi
    syscall
```

Output:
```text
7
```

Question: Your function uses rbx and r10 for its own work. Which one must you save on Linux, and why?
Answer: You must save and restore rbx, because the calling convention says a function keeps it for its caller. r10 may be changed freely, so the caller saves it if it needs it.

## Flags, jumps and signed comparisons
There is no `if` in assembly. `cmp a, b` subtracts without storing the result and sets flags. A conditional jump then reads the flags. The bits do not say whether a number is signed, so you choose by picking the jump. `jl` and `jg` compare signed numbers, while `jb` and `ja` compare unsigned ones. The bits of -1 are also the largest unsigned number, so the wrong jump gives the opposite answer. This is a real source of security bugs: a negative length can pass a signed limit check and then be used as a huge size. `test rax, rax` is the usual way to check for zero.

```nasm
section .data
yes:    db "signed: less", 10
yes_len: equ $ - yes
no:     db "unsigned: greater", 10
no_len: equ $ - no

section .text
global _start
_start:
    mov rbx, -1
    cmp rbx, 1
    jge second
    lea rsi, [rel yes]
    mov edx, yes_len
    call print
second:
    cmp rbx, 1
    jbe done
    lea rsi, [rel no]
    mov edx, no_len
    call print
done:
    mov eax, 60
    xor edi, edi
    syscall

print:
    mov eax, 1
    mov edi, 1
    syscall
    ret
```

Output:
```text
signed: less
unsigned: greater
```

Question: Why does x86-64 have different conditional jumps for signed and unsigned numbers?
Answer: The same bits can mean a negative number or a very large positive one, and the processor does not know which you mean. The jump you choose decides how the comparison is read.

# Advanced

## Cache, branches and real speed
The number of instructions tells you little about speed. A modern processor runs several at once and out of order, so the limits are elsewhere. Data in the first cache arrives in a few cycles, while data from main memory can take hundreds. The processor also guesses the result of each branch and starts the work early. A wrong guess throws away that work and costs many cycles. For branches that depend on random data, `cmov` picks a value without a jump. It has its own cost: both inputs must be ready, so a branch that is easy to guess is often faster. Long chains where each step needs the last result also block parallel work. Measure with hardware counters, for example with `perf stat`.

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

Question: When can replacing a branch with cmov make code slower?
Answer: When the branch is easy to predict. The processor would guess right and continue at once, while cmov must wait for both inputs and the comparison, which can add a long chain of waiting.

## Atomic instructions and memory order
When two cores change the same memory, a plain load, add and store can lose an update. The `lock` prefix makes one instruction atomic: other cores see all of it or none. `lock xadd` adds and returns the old value, `lock cmpxchg` writes only if the value is still what you expect, and `xchg` with memory is always locked. x86-64 keeps most memory operations in order as other cores see them. The exception is that a store can wait in a buffer while a later load from another address runs first. A locked instruction or `mfence` stops this. ARM processors reorder more, so code that works by luck on x86-64 can fail there.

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
```

Question: Which reordering can other cores see on x86-64, and how do you prevent it?
Answer: A store can be delayed while a later load from a different address completes first. Put a locked instruction or mfence between them when the order matters.
