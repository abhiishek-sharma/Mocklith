---
title: Going further
level: intermediate
---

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

### Key points

- You must save and restore rbx, because the calling convention says a function keeps it for its caller.

### Questions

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

### Key points

- The same bits can mean a negative number or a very large positive one, and the processor does not know which you mean.

### Questions

Question: Why does x86-64 have different conditional jumps for signed and unsigned numbers?
Answer: The same bits can mean a negative number or a very large positive one, and the processor does not know which you mean. The jump you choose decides how the comparison is read.
