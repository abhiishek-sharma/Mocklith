---
title: Build a tool that sums numbers
level: advanced
---

## Project: add up the numbers in a text
You now write a complete small tool. It goes through a text, finds all whole numbers and prints their sum. It uses nearly everything from this course: loops, comparisons, functions, the calling convention and system calls.

Programs like this are a good exercise, because text input forces you to think about limits. There is no library that checks anything for you. Every mistake in a comparison reads a byte that is not yours or loses the last number.

The plan has three functions:

1. `parse_number` reads digits from a position and returns the value and the new position.
2. `sum_text` goes through the text, skips what is no digit and calls `parse_number`.
3. `print_number`, which you already have, prints the result.

### Step 1: one number

The rule for reading decimal digits is: multiply the value so far by 10, then add the digit. For `305`, the steps are 3, then 30, then 305.

```nasm
; rdi = position, rsi = end of the text
; returns the value in rax and the new position in rdi
parse_number:
    xor eax, eax
.next:
    cmp rdi, rsi
    jae .done
    movzx ecx, byte [rdi]
    sub ecx, '0'
    cmp ecx, 9
    ja .done                ; no digit
    imul rax, rax, 10
    add rax, rcx
    inc rdi
    jmp .next
.done:
    ret
```

Look at the test for a digit. After subtracting the code of `'0'`, the digits are 0 to 9. All other characters give a larger number, or a negative one, which is a huge unsigned number. So a single `ja` covers both sides.

The end of the text is tested **before** the byte is loaded. The other order would read one byte too far.

### Step 2: the whole text

```nasm
section .data
text:   db "tea 12, milk 7 and 30 cups x1"
size:   equ $ - text

section .bss
buffer: resb 21

section .text
global _start
_start:
    lea rdi, [rel text]
    mov esi, size
    call sum_text
    mov rdi, rax
    call print_number
    mov eax, 60
    xor edi, edi
    syscall

sum_text:                   ; rdi = text, rsi = size, returns the sum
    push rbx
    add rsi, rdi            ; rsi = end of the text
    xor ebx, ebx
.next:
    cmp rdi, rsi
    jae .done
    movzx ecx, byte [rdi]
    sub ecx, '0'
    cmp ecx, 9
    ja .skip
    call parse_number
    add rbx, rax
    jmp .next
.skip:
    inc rdi
    jmp .next
.done:
    mov rax, rbx
    pop rbx
    ret

parse_number:               ; rdi = position, rsi = end
    xor eax, eax
.next:
    cmp rdi, rsi
    jae .done
    movzx ecx, byte [rdi]
    sub ecx, '0'
    cmp ecx, 9
    ja .done
    imul rax, rax, 10
    add rax, rcx
    inc rdi
    jmp .next
.done:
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
50
```

12, 7, 30 and 1 give 50. The sum lives in `rbx`, which `parse_number` must keep. `sum_text` therefore saves the old value at the start. `parse_number` returns its new position in `rdi`. This is a private agreement between the two functions and not the normal convention, so it stands in the comment. The local labels `.next` and `.done` occur three times without a clash.

### Step 3: read from the standard input

A useful tool works on any input. Reserve a buffer and fill it with `read`:

```nasm
section .bss
input:  resb 65536

section .text
read_input:                 ; returns the number of bytes in rax
    xor eax, eax            ; read
    xor edi, edi            ; standard input
    lea rsi, [rel input]
    mov edx, 65536
    syscall
    ret
```

The result is the number of bytes, 0 at the end of the input, or negative for an error. One `read` may return less than the whole input, above all from a pipe. A complete tool calls it in a loop until it returns 0. If it handles each block on its own, a number can be cut in two at the border. So either collect everything first, or keep the value and the state "inside a number" between the blocks.

Then you can use the tool like any other:

```bash
echo "4 apples, 38 pears" | ./sum
```

### Step 4: test it

Test the empty input, text without numbers, a number at the very start and at the very end, and a number with leading zeros. Then try a number that is too large for 64 bits. The code above gives a wrong value without a message.

### Exercise

Make `parse_number` detect a value that does not fit into 64 bits. Say which instructions report it.

### Solution

`imul` with three operands sets the carry and overflow flags only for signed results. For unsigned values, use `mul`, which gives a 128-bit product and sets the carry flag if the upper half is not zero. `add` also sets the carry flag.

```nasm
    mov r8d, 10
.next:
    ; ... load the digit into ecx as before
    mul r8                  ; rdx:rax = rax * 10, changes rdx
    jc .too_large
    add rax, rcx
    jc .too_large
```

At `.too_large`, return a sign for the caller, for example with `stc`, which sets the carry flag, and let the caller test it with `jc`. Every other exit then clears it with `clc`.

### Key points

- Test the end of the data before you load a byte.
- Subtract the code of `'0'` and use one unsigned comparison to find digits.
- Keep a value that must survive a call in a register such as `rbx`.
- Write private agreements between functions into comments.
- `read` may return less than you asked, so real tools call it in a loop.

### Questions

Question: How do you turn the text "305" into a number in assembly?
Answer: Start with zero. For each character, subtract the code of '0', multiply the value so far by 10 and add the digit. Stop at the end or at the first character that is no digit.

Question: Why is one unsigned comparison enough to test for a digit?
Answer: After subtracting the code of '0', valid digits are 0 to 9. Characters with a smaller code become negative, which is a very large unsigned number. So "above 9" is true for every character that is no digit.

Question: Your tool gives right results for files but sometimes wrong ones for pipes. Why?
Answer: `read` on a pipe returns what is there at the moment, so the input arrives in pieces. If the program reads only once, the rest is lost. If it handles the pieces separately, a number can be split between two of them.
