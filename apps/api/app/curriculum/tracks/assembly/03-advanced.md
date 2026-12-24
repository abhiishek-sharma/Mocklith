---
title: In depth
level: advanced
---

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

### Key points

- When the branch is easy to predict.

### Questions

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

### Key points

- A store can be delayed while a later load from a different address completes first.

### Questions

Question: Which reordering can other cores see on x86-64, and how do you prevent it?
Answer: A store can be delayed while a later load from a different address completes first. Put a locked instruction or mfence between them when the order matters.
