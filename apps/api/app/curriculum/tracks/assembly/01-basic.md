---
title: The basics
level: basic
---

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

### Key points

- The first copies the value in rbx.

### Questions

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

### Key points

- The syscall instruction itself uses rcx and r11 to store the return address and the flags, so the old values are overwritten.

### Questions

Question: Why can a value you keep in rcx be lost when your code makes a Linux system call?
Answer: The syscall instruction itself uses rcx and r11 to store the return address and the flags, so the old values are overwritten. Keep values in other registers or on the stack.
