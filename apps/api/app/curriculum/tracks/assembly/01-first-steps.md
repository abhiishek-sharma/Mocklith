---
title: Programs, numbers, registers and arithmetic
level: basic
---

## Your first program and system calls
A processor does not understand C or Python. It runs **machine code**, a row of bytes in which each group means one small step, such as "add these two numbers". **Assembly language** is a readable form of machine code. One line is normally one instruction. A program called an **assembler** translates it.

Few people write whole programs this way today. Many need to read it: to find out why a crash happened, to see what a compiler made of the code, to study malware or to tune the hottest loop. It also shows you what a computer really does, and that makes you better in every other language.

This course uses the **x86-64** processor family, which is in most PCs and servers, with Linux and the assembler **NASM**. A later lesson explains how ARM64 differs.

### Build and run

Save this as `ready.asm`:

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

```bash
nasm -f elf64 ready.asm -o ready.o
ld ready.o -o ready
./ready
echo $?
```

`nasm` creates an **object file** with machine code. The **linker**, `ld`, makes a program from one or more object files. `echo $?` shows the exit code of the last program, here 0.

### Reading the source

- A `;` starts a comment.
- `section .data` holds data with a start value. `section .text` holds the instructions. A third one, `.bss`, reserves empty space.
- `text:` is a **label**, a name for an address.
- `db "ready", 10` places bytes in memory: the five letters and the number 10, which is a new line.
- `length: equ $ - text` is a constant that the assembler computes. `$` is the current address, so the result is 6.
- `global _start` makes the label visible to the linker. The program begins there.

An instruction has a name and its **operands**. In the notation of NASM, called Intel syntax, the target comes first: `mov eax, 1` puts 1 into `eax`. `eax` and `rdi` are **registers**, small storage places inside the processor. `lea rsi, [rel text]` puts the address of the text into `rsi`. `xor edi, edi` is the usual way to set a register to zero.

### System calls

A program cannot write to the screen or open a file by itself. It asks the operating system with a **system call**. On 64-bit Linux the rules are:

1. Put the number of the call into `rax`.
2. Put the arguments into `rdi`, `rsi`, `rdx`, `r10`, `r8` and `r9`, in this order.
3. Run `syscall`.
4. Read the result in `rax`. A value from -4095 to -1 means an error.

| Number | Name | Arguments |
|---|---|---|
| 0 | read | file number, address, size |
| 1 | write | file number, address, size |
| 2 | open | path, flags, rights |
| 3 | close | file number |
| 9 | mmap | six arguments, reserves memory |
| 60 | exit | code |

File number 0 is the standard input, 1 the standard output and 2 the error stream. `write` may write less than you asked, for example into a pipe, and it returns how much it wrote. Real programs repeat the call for the rest.

The `syscall` instruction also overwrites `rcx` and `r11`, so do not keep values there.

If your program ends without the `exit` call, the processor simply goes on with the bytes that follow the last instruction. They are not your code, and the program crashes. Nothing stops by itself in assembly.

Call numbers differ between systems, and between 32-bit and 64-bit Linux. That is why most programs call the C library, which hides the difference.

### Watching the calls

`strace ./ready` prints every system call with its arguments and result. It is the fastest way to see why nothing appears on the screen. An error shows its name there, such as `EBADF` for a wrong file number.

### Exercise

Change the program so that it prints two lines, `one` and `two`, with a single `write` call, and ends with the exit code 3.

### Solution

```nasm
section .data
text:   db "one", 10, "two", 10
length: equ $ - text

section .text
global _start
_start:
    mov eax, 1
    mov edi, 1
    lea rsi, [rel text]
    mov edx, length
    syscall

    mov eax, 60
    mov edi, 3
    syscall
```

Output:
```text
one
two
```

`write` knows nothing about lines. It sends bytes, and the number 10 between the words is the line break. `echo $?` now shows 3.

### Key points

- One line of assembly is normally one machine instruction.
- `nasm` makes an object file, and `ld` makes the program.
- The target operand comes first in NASM.
- A system call takes its number in `rax` and returns its result there.
- `syscall` destroys `rcx` and `r11`.

### Questions

Question: Why can a value you keep in rcx be lost when your code makes a Linux system call?
Answer: The syscall instruction itself uses rcx and r11 to store the return address and the flags, so the old values are overwritten. Keep values in other registers or on the stack.

Question: What is the difference between an assembler and a compiler?
Answer: An assembler translates each instruction almost one to one into machine code. A compiler translates a language with larger ideas, chooses the instructions itself and rearranges the work to make it faster.

Question: What happens if a program that starts at _start does not call exit?
Answer: The processor continues with whatever bytes come after the last instruction. Usually this ends in a segmentation fault. There is no caller to return to, so the program must ask the system to end it.

Question: How do you find out whether a Linux system call failed?
Answer: By the value in rax. A value from -4095 to -1 is an error, and its positive form is the error number. The C library turns this into the return value -1 and stores the number in errno.

## Binary, hexadecimal and data sizes
In assembly you see memory as it is: numbers without a type. The meaning comes only from the instruction that you use. So you must be able to read these numbers in the forms that tools show.

### Bits and hexadecimal

A **bit** is 0 or 1. Eight bits are a **byte**, with 256 possible values. Binary is long to write, so tools show **hexadecimal**, with the digits 0 to 9 and a to f. One hexadecimal digit is exactly four bits, and two digits are one byte.

| Decimal | Binary | Hexadecimal |
|---|---|---|
| 5 | 0101 | 5 |
| 10 | 1010 | a |
| 15 | 1111 | f |
| 16 | 0001 0000 | 10 |
| 65 | 0100 0001 | 41 |
| 255 | 1111 1111 | ff |

In NASM you can write `255`, `0xff`, `11111111b` or `'A'` for 65. All of them are only numbers.

### Sizes

| Name | Bytes | Define | Reserve |
|---|---|---|---|
| byte | 1 | `db` | `resb` |
| word | 2 | `dw` | `resw` |
| dword | 4 | `dd` | `resd` |
| qword | 8 | `dq` | `resq` |

"Word" means two bytes here for historical reasons.

```nasm
section .data
small:  db 200
big:    dq 1000000
list:   dd 5, 9, 2
zeros:  times 16 db 0

section .bss
buffer: resb 64
```

`times 16` repeats what follows. Data in `.bss` takes no room in the program file, and it is zero at the start.

### Negative numbers

The processor stores negative numbers as **two's complement**. To get -x, flip all bits of x and add 1. In one byte, 5 is `0000 0101` and -5 is `1111 1011`, which is `0xfb`. The reason for this form is simple: the same addition works for numbers with and without a sign.

The byte `0xfb` can mean -5 or 251. The bits are the same. The highest bit tells the sign if you treat the number as signed.

| Size | Without sign | With sign |
|---|---|---|
| 1 byte | 0 to 255 | -128 to 127 |
| 2 bytes | 0 to 65,535 | -32,768 to 32,767 |
| 4 bytes | 0 to 4,294,967,295 | about -2.1 to 2.1 billion |

### Making a number wider

If you copy a byte into a larger register, what goes into the upper bits? For a number without a sign, zeros. For a signed number, copies of the sign bit. There is an instruction for each.

```nasm
section .data
value:  db 0xfb

section .bss
out:    resb 2

section .text
global _start
_start:
    movzx eax, byte [rel value]     ; eax = 251
    movsx edx, byte [rel value]     ; edx = -5
    sub eax, edx                    ; 251 - (-5) = 256
    shr eax, 6                      ; 256 / 64 = 4
    add al, '0'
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
4
```

`movzx` fills with zeros and `movsx` with the sign. For four bytes to eight, the signed form is `movsxd`. The word `byte` tells the assembler how much to read, because an address alone has no size.

To print the digit, the program adds the code of `'0'`, which is 48. The digits 0 to 9 have the codes 48 to 57.

### The order of bytes

x86-64 stores the **lowest** byte first. This is called **little endian**. The number `0x12345678` lies in memory as `78 56 34 12`. You see this in every memory dump. Text is not affected, because each letter is its own byte. Network formats usually use the other order. The instruction `bswap` reverses the bytes of a register.

### Alignment

Data that is loaded fastest starts at an address that is a multiple of its size. `align 8` before a label moves it to such an address. Most x86-64 instructions also work without alignment, but some vector instructions stop the program.

### Exercise

A memory dump shows the bytes `fe ff ff ff` at the address of a 4-byte number. Which value is it, signed and unsigned? Write the steps.

### Solution

The lowest byte comes first, so the number is `0xfffffffe`. Without a sign that is 4,294,967,294, two less than 2 to the power of 32.

With a sign, the highest bit is 1, so the value is negative. Flip the bits: `0x00000001`. Add 1: 2. So the value is -2.

### Key points

- One hexadecimal digit is four bits, and two are a byte.
- Bits have no type. The instruction decides whether a number has a sign.
- Negative numbers are stored in two's complement: flip the bits and add 1.
- `movzx` fills with zeros, and `movsx` copies the sign.
- x86-64 is little endian: the lowest byte lies first in memory.

### Questions

Question: Why do processors use two's complement for negative numbers?
Answer: One addition circuit then works for signed and unsigned numbers. There is also only one form of zero. The highest bit still shows the sign.

Question: What is the difference between movzx and movsx?
Answer: Both copy a small value into a larger register. `movzx` fills the upper part with zeros, for numbers without a sign. `movsx` fills it with copies of the sign bit, so a negative value stays negative.

Question: The number 0x0A0B0C0D is stored on x86-64. Which byte is at the lowest address?
Answer: `0x0D`, because the processor is little endian and stores the lowest byte first. A dump shows 0D 0C 0B 0A.

Question: Why does an instruction such as `mov [rdi], 5` need a size word?
Answer: The address has no size, and the number 5 fits into any size. The assembler does not know whether to write one, two, four or eight bytes. You write `mov dword [rdi], 5`, for example. With a register as operand, the size is clear.

## Registers, memory and addresses
A processor works on **registers**, which are a few very fast storage places inside it. Memory is large and much slower. Most of assembly is moving values between the two and computing in registers.

### The sixteen registers

x86-64 has sixteen general registers, each 64 bits wide. You can use the lower part under another name.

| 64 bits | 32 bits | 16 bits | 8 bits | Usual role |
|---|---|---|---|---|
| `rax` | `eax` | `ax` | `al` | results |
| `rbx` | `ebx` | `bx` | `bl` | free to keep values |
| `rcx` | `ecx` | `cx` | `cl` | counts, fourth argument |
| `rdx` | `edx` | `dx` | `dl` | third argument, upper half of products |
| `rsi` | `esi` | `si` | `sil` | second argument, source |
| `rdi` | `edi` | `di` | `dil` | first argument, target |
| `rbp` | `ebp` | `bp` | `bpl` | base of the stack frame, or free |
| `rsp` | `esp` | `sp` | `spl` | top of the stack |
| `r8` to `r15` | `r8d` | `r8w` | `r8b` | free, two are arguments |

Two more are special. `rip` holds the address of the next instruction, and only jumps change it. `rflags` holds results of comparisons.

One detail surprises people. Writing to a 32-bit part, such as `eax`, sets the upper half of `rax` to zero. Writing to `al` or `ax` leaves the rest as it was. So `mov eax, 1` is enough to set all of `rax`, and it is shorter than `mov rax, 1`. But after `mov al, 1`, the other bytes hold old values.

### Memory operands

Square brackets mean memory: `[count]` is the value that is stored at that address.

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

Without brackets, `mov rax, count` would put the **address** into `rax`. This is the most common beginner error.

An instruction can have at most one memory operand, with few exceptions. So copying from memory to memory takes two steps through a register.

`rel` tells NASM to store the distance from the current instruction and not the full address. The program then works wherever it is loaded. Use it for all labels, or write `default rel` once at the top of the file.

### The full form of an address

An address can be computed from up to four parts:

```text
[base + index * scale + offset]
```

Base and index are registers. The scale is 1, 2, 4 or 8, which are the common sizes of data. The offset is a constant. This one form covers most needs:

| Source in C | Address |
|---|---|
| `*p` | `[rdi]` |
| `p[3]` for 4-byte items | `[rdi + 12]` |
| `p[i]` for 4-byte items | `[rdi + rsi*4]` |
| field at offset 16 of item i, 8-byte scale | `[rdi + rsi*8 + 16]` |

```nasm
section .data
list:   dd 4, 1, 3, 9

section .bss
out:    resb 2

section .text
global _start
_start:
    lea rdi, [rel list]
    mov esi, 2
    mov eax, [rdi + rsi*4]          ; item 2 is 3
    add eax, [rdi + 4]              ; plus item 1 is 4
    add al, '0'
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
4
```

### lea computes without reading

`lea`, "load effective address", computes the address and stores it, but it does not touch memory. `lea rsi, [rel text]` gives the address of a label. Because it only computes, compilers also use it for arithmetic: `lea rax, [rdi + rdi*4]` is `rdi * 5`, and it changes no flags.

### Other ways to move

- `xchg rax, rbx` swaps two registers.
- `push` and `pop` move values to and from the stack.
- `cmovl rax, rbx` moves only if the last comparison said "less".

### What goes wrong

If you read or write an address that does not belong to your program, the system stops it with a **segmentation fault**. Address 0 is never valid, so a null pointer is found at once. An address that is wrong but still yours is worse: you read or damage other data without any message.

### Exercise

`rdi` points to a structure with an 8-byte number at offset 0 and an array of 4-byte numbers from offset 8 on. Write one instruction that loads the array item with the position in `rsi` into `eax`.

### Solution

```nasm
    mov eax, [rdi + rsi*4 + 8]
```

The offset 8 skips the first field, and the scale 4 is the size of an item. The size of the load is four bytes, because `eax` is the target. All of this is computed inside one instruction.

### Key points

- Sixteen registers of 64 bits, with names for their lower parts.
- Writing a 32-bit part clears the upper half of the register.
- `[x]` is the value at address x, and x alone is the address.
- An address is base plus index times scale plus offset.
- `lea` computes an address and does not read memory.

### Questions

Question: What is the difference between mov rax, rbx and mov rax, [rbx]?
Answer: The first copies the value in rbx. The second treats the value in rbx as an address and loads the eight bytes stored in memory there.

Question: What happens to the upper half of rax after `mov eax, 5` and after `mov al, 5`?
Answer: Writing eax sets the upper 32 bits of rax to zero. Writing al changes only the lowest byte and leaves all other bits as they were.

Question: Why do compilers use lea for arithmetic?
Answer: It can add two registers and a constant and multiply by 2, 4 or 8 in one instruction. The result goes into a third register, so the inputs survive. It also does not change the flags.

Question: How do you copy a value from one memory place to another?
Answer: With two instructions: load it into a register and store it from there. A normal mov cannot have two memory operands. For large blocks there is `rep movsb`, which copies many bytes.

## Arithmetic and bit operations
The processor has instructions for adding, subtracting, multiplying, dividing and for working on single bits. They are simple, but multiplication and division have rules that you must know.

### Adding and subtracting

`add rax, rbx` means `rax = rax + rbx`. `sub` subtracts, `inc` and `dec` change by one, and `neg` changes the sign. If the result is too large for the register, the upper part is lost. The carry flag then tells about it for numbers without a sign, and the overflow flag for signed ones.

For numbers of 128 bits, add the lower halves with `add` and the upper halves with `adc`, which also adds the carry.

### Multiplying

`imul rax, rbx` keeps the lower 64 bits. `imul rax, rbx, 10` has a constant and a separate target. This is what you normally want, for signed and unsigned numbers alike, because the lower half of the product is the same for both.

If you need all 128 bits, use the form with one operand: `mul rbx` for unsigned and `imul rbx` for signed numbers. It multiplies `rax` by `rbx` and puts the lower half into `rax` and the upper half into `rdx`. So `rdx` is overwritten.

### Dividing

`div rcx` divides the 128-bit number in `rdx:rax` by `rcx`. The quotient goes to `rax` and the rest to `rdx`. So you must prepare `rdx` first:

- unsigned: `xor edx, edx`, then `div`
- signed: `cqo`, which copies the sign of `rax` into `rdx`, then `idiv`

If you forget this, the old value in `rdx` becomes part of the number. The quotient may then not fit, and the program stops with the same signal as for a division by zero.

This program prints a number, which needs a division for each digit. You will meet `print_number` again in later lessons.

```nasm
section .bss
buffer: resb 21

section .text
global _start
_start:
    mov edi, 1203
    imul rdi, rdi, 4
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
    div rcx                 ; rax = quotient, rdx = last digit
    add dl, '0'
    dec rsi
    mov [rsi], dl
    test rax, rax
    jnz .next
    lea rdx, [rel buffer + 21]
    sub rdx, rsi            ; number of bytes
    mov eax, 1
    mov edi, 1
    syscall
    ret
```

Output:
```text
4812
```

The last digit comes first, so the code fills the buffer from the end. `test rax, rax` checks for zero, and `jnz` jumps if it is not zero. `call` and `ret` start and end a function. The next chapter explains all of them.

### Bits

| Instruction | Effect | Use |
|---|---|---|
| `and` | 1 where both are 1 | keep some bits |
| `or` | 1 where at least one is 1 | set bits |
| `xor` | 1 where they differ | flip bits |
| `not` | all bits flipped | masks |
| `shl`, `shr` | move left or right, fill with zeros | times or divided by powers of 2 |
| `sar` | move right, keep the sign | signed numbers |
| `rol`, `ror` | rotate | hashes, encryption |
| `bt`, `bts`, `btr` | test, set or clear one bit | flag sets |
| `popcnt` | count the bits that are 1 | sets |

A variable shift takes its count in `cl`: `shl rax, cl`.

`and eax, 7` is the rest of a division by 8, and `shr eax, 3` is the quotient, for numbers without a sign. For signed numbers `sar` rounds down, while `idiv` rounds toward zero: `-7` shifted right by one gives -4, but `-7 / 2` gives -3. Compilers add a small correction for that.

### Division is slow

A division takes many more cycles than a multiplication. For a constant divisor, compilers therefore multiply by a special number and shift. For `x / 10` with 32 bits, a C compiler writes:

```nasm
    mov eax, edi
    mov edx, 3435973837     ; 2 to the power of 35, divided by 10, rounded up
    imul rax, rdx
    shr rax, 35
```

When you see such a strange large constant followed by a shift, you are looking at a division.

### Exercise

A color is stored in `eax` as `0x00RRGGBB`. Write code that puts the green part, a number from 0 to 255, into `ecx`.

### Solution

```nasm
    mov ecx, eax
    shr ecx, 8              ; green is now in the lowest byte
    and ecx, 0xff           ; remove red
```

`movzx ecx, ah` would do the same in one instruction, because `ah` is the second byte of `eax`. That name exists only for the first four registers.

### Key points

- Results that do not fit are cut off, and flags report it.
- `imul` with two or three operands keeps the lower half, which is enough for most code.
- Prepare `rdx` before `div` or `idiv`.
- `shr` is for unsigned and `sar` for signed numbers.
- A large constant with a shift often means a division by a constant.

### Questions

Question: Why must you clear rdx before div rcx?
Answer: The instruction divides the 128-bit number in rdx and rax. If rdx holds an old value, the number is wrong, and the quotient may not fit into rax. Then the processor raises an exception, and the program is stopped.

Question: What is the difference between shr and sar?
Answer: Both move bits to the right. `shr` fills with zeros and fits numbers without a sign. `sar` copies the sign bit, so negative numbers stay negative.

Question: Why does compiled code for x / 10 contain a multiplication?
Answer: Division is one of the slowest integer instructions. Multiplying by a precomputed constant and shifting gives the same result for all values of the type. Compilers do this whenever the divisor is known.

Question: What does `and rsp, -16` do?
Answer: The number -16 has zeros in its lowest four bits and ones above. The and clears these four bits, so rsp becomes a multiple of 16, rounded down. This is used to align the stack.
