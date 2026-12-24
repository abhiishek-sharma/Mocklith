---
title: Branches, loops, functions and tools
level: intermediate
---

## Flags, jumps and signed comparisons
There is no `if` in assembly. There is a comparison that sets **flags**, and there are jumps that read them. All branches, loops and conditions of other languages become these two steps.

### Flags

`cmp a, b` subtracts `b` from `a`, throws the result away and keeps the flags. Most arithmetic instructions set flags too.

| Flag | Name | Set when |
|---|---|---|
| ZF | zero | the result is zero, so the values are equal |
| SF | sign | the highest bit of the result is 1 |
| CF | carry | the result does not fit as an unsigned number |
| OF | overflow | the result does not fit as a signed number |

`test a, b` does the same with an `and`. `test rax, rax` is the usual way to check for zero, and `test al, 1` checks the lowest bit. `mov` and `lea` do not change flags.

### Jumps

`jmp label` always jumps. A conditional jump jumps only if the flags fit.

| After `cmp a, b` | Signed | Unsigned |
|---|---|---|
| a = b | `je` | `je` |
| a is not b | `jne` | `jne` |
| a < b | `jl` | `jb` |
| a <= b | `jle` | `jbe` |
| a > b | `jg` | `ja` |
| a >= b | `jge` | `jae` |

"Less" and "greater" are for signed numbers, "below" and "above" for unsigned ones. `jz` is another name for `je`, and `jc` for `jb`.

The bits do not say whether a number is signed, so you choose by picking the jump. The bits of -1 are also the largest unsigned number, so the wrong jump gives the opposite answer.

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

This is a real source of security bugs. A negative length can pass a signed limit check and then be used as a huge size.

### Writing an if

The usual pattern jumps **over** the code when the condition is false. So the jump is the opposite of the condition in the source.

```nasm
    ; if (points >= 50) result = 1; else result = 0;
    cmp edi, 50
    jl .failed
    mov eax, 1
    jmp .end
.failed:
    xor eax, eax
.end:
    ret
```

Without `jmp .end`, the code would run on into the second part. Labels that start with a dot are **local**. They belong to the last normal label before them, so other functions can use the same names.

An `and` of two conditions is two jumps to the same place. An `or` jumps into the body when the first part is true.

### Without a jump

`setl al` writes 1 or 0 into a byte. `cmovl eax, ecx` copies only if the condition holds. The example above becomes:

```nasm
    xor eax, eax
    cmp edi, 49
    setg al
    ret
```

This is what compilers create. The `xor` stands before the `cmp`, because it would destroy the flags. `cmov` always reads its source, also when it does not copy. So it cannot replace a test that protects a bad address.

### Jump tables

A `switch` with many values close together becomes a table of addresses. The code checks the range once and then jumps through the table:

```nasm
    cmp edi, 3
    ja .default                 ; also catches negative numbers
    lea rax, [rel table]
    movsxd rdx, dword [rax + rdi*4]
    add rax, rdx
    jmp rax
```

The table holds distances of four bytes. The unsigned `ja` covers values that are too large and negative ones in one test. If the check were missing, a value from outside could make the program jump anywhere.

### Exercise

Write code that limits the signed number in `edi` to the range 0 to 100 and returns it in `eax`. Use no jumps.

### Solution

```nasm
clamp:
    xor eax, eax
    test edi, edi
    cmovs edi, eax          ; negative becomes 0
    mov eax, 100
    cmp edi, eax
    cmovle eax, edi         ; keep the smaller one
    ret
```

`cmovs` copies if the sign flag is set. `mov` does not change flags, so it could even stand between a `cmp` and its `cmov`. An immediate number is not allowed in `cmov`, so the limits must be in registers.

### Key points

- `cmp` subtracts and keeps only the flags, and `test` does an `and`.
- `jl` and `jg` are for signed numbers, `jb` and `ja` for unsigned ones.
- An `if` jumps over its body when the condition is false.
- `setcc` and `cmovcc` give results without a jump.
- Put `xor eax, eax` before the comparison, because it changes the flags.

### Questions

Question: Why does x86-64 have different conditional jumps for signed and unsigned numbers?
Answer: The same bits can mean a negative number or a very large positive one, and the processor does not know which you mean. The jump you choose decides how the comparison is read.

Question: What is the difference between cmp and sub?
Answer: Both compute the difference and set the flags in the same way. `sub` stores the result in its first operand, and `cmp` changes no register. So cmp is used when only the comparison matters.

Question: Why is one unsigned comparison enough to check that an index lies between 0 and a limit?
Answer: A negative number, read as unsigned, is very large. So `ja` after a comparison with the limit catches negative and too large values together. Compilers use this for array checks and jump tables.

Question: Can cmov replace a test for a null pointer before a load?
Answer: No. If the source of cmov is memory, it is read even when the condition is false, so the bad address would crash the program. A branch is needed to skip the load.

## Loops over arrays and strings
A loop is a jump back to an earlier label. The art is to do as little as possible in each round. This lesson shows the common forms, and it prepares you for reading loops that a compiler wrote.

### Counting down to zero

```nasm
section .data
list:   dd 40, 7, 13, 5
count:  equ ($ - list) / 4

section .bss
buffer: resb 21

section .text
global _start
_start:
    lea rsi, [rel list]
    mov ecx, count
    xor edi, edi
.add:
    add edi, [rsi]
    add rsi, 4
    dec ecx
    jnz .add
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
65
```

`dec` sets the zero flag, so no `cmp` is needed. The test stands at the end, which saves one jump per round. But this form always runs once. If the count can be zero, test it before the loop: `test ecx, ecx` and `jz .done`. If you forget this, `dec` turns 0 into the largest number, and the loop runs through all memory until it crashes.

There are three ways to walk through an array:

| Way | Address | Good when |
|---|---|---|
| move the pointer | `[rsi]`, then `add rsi, 4` | one array |
| count an index | `[rsi + rcx*4]` | several arrays with the same position |
| compare with the end | `cmp rsi, r8`, `jne` | no counter is needed otherwise |

The `equ` line computes the number of items from the size in bytes, so you can add numbers to the list without changing the code.

The old instruction `loop` decreases `rcx` and jumps. It is slow on many processors, so compilers do not use it.

### Strings

Text in C ends with a byte of value 0. To find the length, search for it:

```nasm
string_length:              ; rdi = text, returns the length in rax
    xor eax, eax
.next:
    cmp byte [rdi + rax], 0
    je .done
    inc rax
    jmp .next
.done:
    ret
```

If the zero is missing, the loop runs on into other memory. This is one reason why many formats store the length in front.

Comparing two texts goes byte by byte until they differ or both end. The result is found with `movzx`, so that bytes above 127 are not read as negative.

### Copying blocks

`rep movsb` copies `rcx` bytes from `rsi` to `rdi`. `rep stosb` fills `rcx` bytes at `rdi` with the value in `al`. For large blocks they are fast on modern processors. For a few bytes, a few `mov` instructions are better, because `rep` has a start cost.

```nasm
section .data
source: db "copy me", 10
size:   equ $ - source

section .bss
target: resb size

section .text
global _start
_start:
    lea rsi, [rel source]
    lea rdi, [rel target]
    mov ecx, size
    rep movsb
    mov byte [rel target], 'C'

    mov eax, 1
    mov edi, 1
    lea rsi, [rel target]
    mov edx, size
    syscall
    mov eax, 60
    xor edi, edi
    syscall
```

Output:
```text
Copy me
```

These instructions move forward if the **direction flag** is 0. The calling rules promise that it is 0. If you set it with `std` to go backward, clear it again with `cld`.

If source and target overlap and the target lies behind the source, a forward copy destroys bytes before it reads them. Then you must copy from the end. That is the difference between `memcpy` and `memmove` in C.

### Nested loops

For a grid with rows of `width` items, item (y, x) lies at `y * width + x`. Do not compute this product in the inner loop. Keep a pointer to the start of the row, and add the size of a row after each round of the outer loop. Go through the inner index in the order in which memory lies, since jumping between rows is slow. The lesson on speed explains why.

### Exercise

Write a function that counts how often the byte in `sil` occurs in the zero-terminated text at `rdi`. Return the count in `rax`.

### Solution

```nasm
count_byte:
    xor eax, eax
.next:
    mov dl, [rdi]
    test dl, dl
    jz .done
    inc rdi
    cmp dl, sil
    jne .next
    inc rax
    jmp .next
.done:
    ret
```

The byte is loaded once and used for both tests. A version without the jump in the middle would use `sete cl`, `movzx ecx, cl` and `add rax, rcx`. It is faster when the matches are hard to predict.

### Key points

- Test at the end of the loop, and check for zero rounds before it.
- `dec` and `sub` set the flags, so a separate `cmp` is often not needed.
- C text ends with a zero byte, and searching for it takes time.
- `rep movsb` copies and `rep stosb` fills blocks.
- With overlapping blocks, the direction of the copy matters.

### Questions

Question: What happens if a loop with `dec ecx` and `jnz` starts with ecx equal to 0?
Answer: The first dec gives 0xffffffff, which is not zero, so the loop goes on for about four billion rounds. It will read far beyond the array and usually crash. A test before the loop is needed.

Question: How does memmove differ from memcpy at the machine level?
Answer: memmove must be right when the blocks overlap. If the target begins inside the source, it copies from the end to the start, so that no byte is destroyed before it is read. memcpy may choose any order.

Question: Why do compilers place the loop condition at the end?
Answer: Each round then needs only one jump instead of two. The start is guarded by a single test before the loop. So the body and the jump form one compact block.

Question: Why is movzx used when two strings are compared?
Answer: Bytes above 127 would be negative if they were read as signed. Text comparison treats bytes as values from 0 to 255. Loading with movzx gives the right order.

## The stack and the calling convention
Functions need a place for return addresses, saved registers and local data. That place is the **stack**, a block of memory that grows toward **lower** addresses. `rsp` points at its top, the last value that was put there.

### push, pop, call and ret

- `push rax` subtracts 8 from `rsp` and stores `rax` there.
- `pop rax` loads the value and adds 8 to `rsp`.
- `call f` pushes the address of the next instruction and jumps to `f`.
- `ret` pops an address and jumps to it.

So `ret` jumps to whatever lies at the top of the stack. If a function pushes something and does not pop it, `ret` takes the wrong value, and the program crashes. Every path through a function must leave `rsp` as it found it.

### The rules

Functions agree on rules, called the **calling convention**. This lets code from different compilers and languages work together. On Linux and macOS:

| Topic | Rule |
|---|---|
| integer arguments and pointers | `rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9` |
| further arguments | on the stack |
| floating point arguments | `xmm0` to `xmm7` |
| result | `rax`, or `xmm0` for floats |
| must be kept by the called function | `rbx`, `rbp`, `r12` to `r15`, `rsp` |
| may be changed freely | all others |
| alignment | `rsp` is a multiple of 16 right before `call` |

Windows uses other registers: `rcx`, `rdx`, `r8` and `r9`. The caller there also reserves 32 bytes on the stack.

```nasm
section .bss
buffer: resb 21

section .text
global _start
_start:
    mov edi, 5
    call factorial
    mov rdi, rax
    call print_number
    mov eax, 60
    xor edi, edi
    syscall

factorial:                  ; rdi = n, returns n! in rax
    cmp rdi, 1
    jbe .one
    push rbx                ; keep the caller's rbx
    mov rbx, rdi
    dec rdi
    call factorial
    imul rax, rbx
    pop rbx
    ret
.one:
    mov eax, 1
    ret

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
120
```

`factorial` needs `n` after the inner call. `rdi` may be changed by that call, so `n` moves to `rbx`, which every function must keep. That is why `factorial` itself must save the old `rbx` first. The registers fall into two groups: **caller-saved**, which you must protect yourself if you need them after a call, and **callee-saved**, which a function must restore if it uses them.

### Local variables and frames

If the registers are not enough, reserve space on the stack:

```nasm
work:
    push rbp
    mov rbp, rsp
    sub rsp, 32             ; room for local data
    mov qword [rbp - 8], 5
    ; ...
    leave                   ; mov rsp, rbp and pop rbp
    ret
```

This area is the **stack frame** of the function. `rbp` stays fixed while `rsp` may move, so local data has a constant distance from it. It also links the frames, so a debugger can walk through all callers. Optimized code often leaves `rbp` out and uses it as a normal register.

Below `rsp`, 128 bytes are safe to use without reserving them. This **red zone** is for small functions that call nothing. System calls and signals respect it. Windows and code inside an operating system kernel do not have it.

### Alignment

Before `call`, `rsp` must be a multiple of 16. The `call` pushes 8 bytes, so at the start of a function `rsp` is 8 away from a multiple of 16. One `push` makes it right again. If you break this rule, simple functions still work. Library functions that use vector instructions, such as `printf`, crash with a segmentation fault that seems to make no sense. When a crash happens at a `movaps` instruction, check the alignment first.

### Exercise

This function calls `helper` twice and adds the results. Find two mistakes.

```nasm
twice:
    push rdi
    call helper
    mov rcx, rax
    pop rdi
    call helper
    add rax, rcx
    ret
```

### Solution

`rcx` is not kept across a call, so the second `helper` may destroy the first result. And the second call happens without the `push`, so `rsp` is not aligned there. A right version:

```nasm
twice:
    push rbx
    push rdi
    sub rsp, 8              ; keep the alignment
    call helper
    mov rbx, rax
    mov rdi, [rsp + 8]
    call helper
    add rax, rbx
    add rsp, 16
    pop rbx
    ret
```

Two pushes and 8 more bytes are 24, and with the return address 32, a multiple of 16.

### Key points

- The stack grows down, and `ret` jumps to the address on top.
- Arguments go in `rdi`, `rsi`, `rdx`, `rcx`, `r8`, `r9`, and the result comes in `rax`.
- Save `rbx`, `rbp` and `r12` to `r15` before you use them.
- `rsp` must be a multiple of 16 before each `call`.
- Every path must restore `rsp`.

### Questions

Question: Your function uses rbx and r10 for its own work. Which one must you save on Linux, and why?
Answer: You must save and restore rbx, because the calling convention says a function keeps it for its caller. r10 may be changed freely, so the caller saves it if it needs it.

Question: A call to printf from your assembly crashes, but other functions work. What do you check?
Answer: The alignment of the stack. rsp must be a multiple of 16 before the call, and printf uses vector instructions that need this. I also check that al holds the number of vector registers used, because printf takes a variable number of arguments.

Question: What exactly do call and ret do?
Answer: `call` pushes the address of the next instruction and jumps to the function. `ret` takes the address from the top of the stack and jumps there. If the stack was not restored, ret jumps to a wrong place.

Question: What is the advantage of a frame pointer?
Answer: Local data has a fixed distance from rbp, even while rsp changes. The saved values form a chain, so debuggers and profilers can find all callers easily. The price is one register and a few instructions per call.

## Working with C and reading compiler output
Assembly is rarely alone. You call functions from the C library, you write one fast function for a C program, and most of all you read what a compiler produced. This lesson covers all three.

### A function for C

```nasm
global sum_array
section .text
sum_array:                  ; long sum_array(const long *v, long n)
    xor eax, eax
    test rsi, rsi
    jle .done
.next:
    add rax, [rdi]
    add rdi, 8
    dec rsi
    jnz .next
.done:
    ret
```

```c
long sum_array(const long *v, long n);
```

```bash
nasm -f elf64 sum.asm -o sum.o
gcc -c main.c -o main.o
gcc main.o sum.o -o main
```

The C declaration is a promise that nobody checks. If it does not fit your code, you get wrong numbers and no message. On macOS, C names get an underscore in front, so the label would be `_sum_array`, and the format is `macho64`.

### Calling the C library

If you link with `gcc`, the start code of C runs first, so your program begins at `main` and ends with `ret`.

```nasm
extern printf
global main

section .rodata
format: db "%d items", 10, 0

section .text
main:
    sub rsp, 8              ; align the stack
    lea rdi, [rel format]
    mov esi, 5
    xor eax, eax            ; no vector registers used
    call printf wrt ..plt
    xor eax, eax
    add rsp, 8
    ret

section .note.GNU-stack noalloc noexec nowrite progbits
```

Build it with `nasm -f elf64 items.asm` and `gcc items.o -o items`. It prints `5 items`. `wrt ..plt` calls through a small table, which programs with shared libraries need. The last line says that the stack must not be executable. For functions with a variable number of arguments, `al` holds how many vector registers carry arguments.

### Assembly inside C

For one or two instructions, a separate file is too much. GCC and Clang accept **inline assembly**:

```c
#include <stdint.h>
#include <stdio.h>

static uint32_t swap_bytes(uint32_t value) {
    __asm__("bswap %0" : "+r"(value));
    return value;
}

int main(void) {
    printf("%x\n", swap_bytes(0x12345678));
    return 0;
}
```

Output:
```text
78563412
```

`"+r"(value)` says that the instruction reads and changes a register that holds `value`. You must also list everything else that you change, for example `"cc"` for flags or `"memory"`. If you forget, the compiler believes that nothing changed, and the program fails only with optimization. Often a compiler function, an **intrinsic** such as `__builtin_bswap32`, does the same and is safer.

### Reading what the compiler wrote

```bash
gcc -O2 -S -masm=intel total.c -o -
objdump -d -M intel program
```

The first prints assembly from a source file. The second reads machine code from any program. Without `intel`, both use **AT&T syntax**, which is common on Linux:

| Topic | Intel | AT&T |
|---|---|---|
| Order | target, source | source, target |
| Register | `rax` | `%rax` |
| Number | `5` | `$5` |
| Memory | `[rdi + rsi*4 + 8]` | `8(%rdi,%rsi,4)` |
| Size | `dword` | letter at the name: `movl`, `movq` |

Here is a C loop and what GCC creates with `-O2`, in NASM notation:

```c
long total(const long *v, long n) {
    long sum = 0;
    for (long i = 0; i < n; i++) sum += v[i];
    return sum;
}
```

```nasm
total:
    test rsi, rsi
    jle .empty              ; n <= 0
    lea rdx, [rdi + rsi*8]  ; address after the last item
    xor eax, eax            ; sum = 0
.loop:
    add rax, [rdi]
    add rdi, 8
    cmp rdi, rdx
    jne .loop
    ret
.empty:
    xor eax, eax
    ret
```

The variable `i` is gone. The compiler moves a pointer and compares it with the end.

How to read a function that you do not know:

1. Look at the first lines: which argument registers are used, and as numbers or as addresses?
2. Find jumps that go back. They are the loops.
3. Look for constants. Offsets such as 8 and 16 are fields of a structure, and scales are sizes of items.
4. Look at the calls. Names of library functions tell a lot.
5. Follow what ends up in `rax`.

A good habit is to compile the same function with `-O1` first. It has few tricks and is close to the source. Then compare it with `-O2`.

Expect surprises: small functions are inserted into their callers, a call at the end becomes a `jmp`, and code that has no effect is removed.

### Exercise

What does this function do? Write it in C.

```nasm
mystery:
    mov eax, edi
    neg eax
    cmovs eax, edi
    ret
```

### Solution

`neg` computes the negative of the argument and sets the flags for the result. If the result is negative, the argument was positive, and `cmovs` puts the argument back. So the function returns the absolute value:

```c
int mystery(int x) {
    return x < 0 ? -x : x;
}
```

Compilers write `abs` in this way, because it needs no jump.

### Key points

- A function with a `global` label and the calling convention can be used from C.
- Link with `gcc` when you use the C library, and start at `main`.
- Tell the compiler about every register and all memory that inline assembly changes.
- AT&T syntax has the source first and `%` before registers.
- Read unknown code by arguments, loops, constants and calls.

### Questions

Question: What are the main differences between Intel and AT&T syntax?
Answer: Intel writes the target first, AT&T writes it last. AT&T marks registers with a percent sign and numbers with a dollar sign, and it writes memory as offset(base,index,scale). The machine code is the same.

Question: Why can inline assembly work without optimization and fail with it?
Answer: The compiler trusts the list of outputs and changed registers. If the list is incomplete, it may keep a value in a register that your code destroys. Without optimization, values are mostly in memory, so the mistake stays hidden.

Question: How do you find a loop in disassembled code?
Answer: By a jump to a lower address. The target is the start of the body, and the comparison before the jump is the condition. The register that changes by a constant each round is the counter or the pointer.

Question: Why does a compiled function sometimes end with jmp and not with call and ret?
Answer: The last action was a call whose result is returned unchanged. The compiler jumps to that function, which then returns directly to the original caller. This tail call saves stack space.

## Debugging and testing assembly
In assembly, a small mistake often shows itself much later and somewhere else. Good tools and small tests are the difference between minutes and hours.

### The debugger

Build with debug information and start `gdb`:

```bash
nasm -f elf64 -g -F dwarf sum.asm -o sum.o
ld sum.o -o sum
gdb ./sum
```

| Command | Effect |
|---|---|
| `break _start` | stop at a label |
| `run` | start |
| `stepi`, `nexti` | one instruction, into or over a call |
| `info registers` | all registers |
| `print $rax`, `print/x $rax` | one register, or in hexadecimal |
| `x/4gx $rsp` | four 8-byte values at the top of the stack |
| `x/s $rdi` | text at an address |
| `x/5i $rip` | the next five instructions |
| `backtrace` | the chain of calls |
| `watch *(long *)0x404000` | stop when this memory changes |
| `layout asm`, `layout regs` | show code and registers while you step |
| `set disassembly-flavor intel` | Intel syntax |

In `x/4gx`, the number is the count, `g` means 8 bytes, `w` 4 bytes and `b` 1 byte. The last letter is the form: `x` hexadecimal, `d` decimal, `s` text, `i` instructions.

### Finding a crash

A **segmentation fault** in `gdb` stops at the instruction that failed. Ask three questions:

1. Which address did it use? Print the registers in the brackets.
2. Is it 0 or a small number? Then a pointer was null, or a value was used as an address.
3. Is it large and odd? Then it was overwritten, or a loop ran too far.

| Sign | Likely cause |
|---|---|
| crash at `ret` | the stack is not balanced, or the return address was overwritten |
| crash at `movaps` | the stack is not aligned |
| `SIGFPE` at `div` | division by zero, or `rdx` not prepared |
| `SIGILL` | the processor ran data, or it does not know the instruction |
| wrong value after a call | a register that a call may change was used |
| works in `gdb`, fails outside | a value that was never set, or addresses that are random outside |

When the program was not running in `gdb`, a **core dump** helps: a file with the memory at the moment of the crash. Open it with `gdb program core`.

### Other tools

- `strace` shows system calls, `ltrace` calls of libraries.
- `objdump -d -M intel` shows the code, and `objdump -h` the sections.
- `nm` lists the labels of an object file, `readelf -a` everything about it.
- `nasm -l sum.lst` writes a list with the machine code beside each line.

### Testing with C

Write the tests in C, because there it is easy. Call your function with normal values, limits and special cases, and compare the results with a simple C version.

```c
#include <assert.h>
#include <stdio.h>
#include <stdlib.h>

long sum_array(const long *v, long n);

static long simple_sum(const long *v, long n) {
    long sum = 0;
    for (long i = 0; i < n; i++) sum += v[i];
    return sum;
}

int main(void) {
    long values[100];
    srand(1);
    assert(sum_array(values, 0) == 0);
    for (long n = 1; n <= 100; n++) {
        for (long i = 0; i < n; i++) values[i] = rand() - 1000;
        assert(sum_array(values, n) == simple_sum(values, n));
    }
    puts("all passed");
    return 0;
}
```

All lengths from 0 to 100 are tested. This matters most for code that handles several items per round, because the mistakes sit in the last few items.

Two more things to test:

- **Kept registers.** Put known values into `rbx`, `rbp` and `r12` to `r15`, call the function and compare. A mistake here breaks the caller and not your function.
- **Reading too far.** Place the array at the end of a memory page whose next page is not readable. A read past the end then crashes at once. Tools such as Valgrind also find many of these cases.

### Good habits

- Write at the top of each function which registers it takes, returns and changes.
- Keep functions short, and use local labels.
- Change one thing at a time and run the tests.
- Write a C version first. It is the test, and often it is fast enough.

### Exercise

A program crashes at the `ret` of this function. Find the reason, and say how `gdb` would show it.

```nasm
print_twice:
    push rbx
    mov rbx, 2
.again:
    call print_line
    dec rbx
    jnz .again
    ret
```

### Solution

`pop rbx` is missing before `ret`. So `ret` takes the saved `rbx` as the return address and jumps to a senseless place.

In `gdb`, stop at the `ret` and print `x/2gx $rsp`. The first value is not an address in the program, and the second one is. That shows that one value too many lies on the stack.

### Key points

- `stepi`, `info registers` and `x` are the core of debugging in `gdb`.
- A crash at `ret` means a damaged stack, and at `movaps` a wrong alignment.
- Look first at the address that the failing instruction used.
- Test against a simple C version with all small lengths.
- Check that your function restores the registers that it must keep.

### Questions

Question: A program stops with a segmentation fault at a ret instruction. What does that tell you?
Answer: The value on top of the stack was not a valid return address. Either a push has no matching pop, or a write past a local buffer changed the address. I look at the stack with x/4gx $rsp and compare it with the saved registers.

Question: How do you test an assembly function thoroughly?
Answer: I call it from C and compare it with a simple, clearly right C version for many inputs. All small lengths are important, including zero. I also check the registers that must be preserved and memory just outside of the arrays.

Question: What does SIGFPE mean in a program that uses only integers?
Answer: Despite the name, it is raised for integer division problems. The divisor was zero, or the quotient did not fit, usually because rdx was not cleared or sign-extended before the division.

Question: Your program behaves differently inside gdb. What are likely reasons?
Answer: gdb switches off random addresses, so a use of a wrong address can work by luck. Registers or memory that were never set can also hold other values. Both point to a real bug that depends on the start state.
