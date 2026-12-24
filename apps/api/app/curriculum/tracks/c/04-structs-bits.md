---
title: Structs, unions and bits
level: intermediate
---

## Structs and how to pass them
An order has a number, a customer and a price. Three loose variables can get mixed up. A **struct** ties values of different types together under one name, so that they travel as a unit.

```c
#include <stdio.h>

struct Date {
    int year;
    int month;
    int day;
};

typedef struct {
    int id;
    char customer[20];
    struct Date due;
    double price;
} Order;

static void print_order(const Order *order) {
    printf("%d %s %04d-%02d-%02d %.2f\n", order->id, order->customer,
           order->due.year, order->due.month, order->due.day, order->price);
}

int main(void) {
    Order first = {
        .id = 7,
        .customer = "Mina",
        .due = {.year = 2026, .month = 3, .day = 5},
        .price = 12.5,
    };
    Order second = first;
    second.id = 8;
    second.due.month = 11;
    print_order(&first);
    print_order(&second);
    return 0;
}
```

Output:
```text
7 Mina 2026-03-05 12.50
8 Mina 2026-11-05 12.50
```

The parts are called **members**. `second.id` reaches a member of a struct variable. `order->id` reaches a member through a pointer. It is short for `(*order).id`.

The form with names, `.id = 7`, is called a **designated initializer**. The order does not matter, and members that you leave out become zero. `Order empty = {0};` sets everything to zero.

### typedef

`struct Date` needs the word `struct` in front whenever you use it. `typedef` gives a type a second name. After `typedef struct { ... } Order;` you write only `Order`. If the struct must contain a pointer to its own type, it needs a tag: `typedef struct Node { struct Node *next; } Node;`. Both styles are common. Follow the one in your project.

### Copying and comparing

Assignment copies the whole struct with everything in it, arrays included. `second` is independent of `first`. But if a member is a pointer, only the address is copied, and both structs lead to the same data. This is a **shallow copy**.

`first == second` does not compile. Compare the members one by one. Do not use `memcmp` on structs, because between the members there can be unused bytes with unknown content. The lesson on layout explains them.

### Passing to functions

```c
#include <stdio.h>

typedef struct { double x, y; } Point;

static Point moved(Point p, double dx, double dy) {
    p.x += dx;
    p.y += dy;
    return p;
}

static void scale(Point *p, double factor) {
    p->x *= factor;
    p->y *= factor;
}

int main(void) {
    Point a = {1, 2};
    Point b = moved(a, 10, 0);
    scale(&a, 3);
    printf("(%g, %g) (%g, %g)\n", a.x, a.y, b.x, b.y);

    Point c = moved((Point){0, 0}, 5, 5);
    printf("(%g, %g)\n", c.x, c.y);
    return 0;
}
```

Output:
```text
(3, 6) (11, 2)
(5, 5)
```

A struct is passed by value like everything else. `moved` changes its own copy and returns it. That is clear and fine for small structs, up to about 16 or 32 bytes. For large ones pass `const Order *`, so that only an address is copied. Use a pointer without `const` when the function should change the caller's struct.

`(Point){0, 0}` is a **compound literal**, a struct value without a name. It is handy for arguments.

### Structs as small objects

C has no classes, but you can write in the same style. Put the data into a struct, give all its functions a common prefix, and pass the struct as the first argument.

```c
typedef struct { int seconds; int running; } Timer;

void timer_start(Timer *timer);
void timer_tick(Timer *timer);
int timer_seconds(const Timer *timer);
```

The prefix is needed because C has no namespaces: all functions of a program share one set of names. The rest of the program uses only these functions and does not touch the members. This rule keeps the data consistent.

### A struct with a flexible end

The last member of a struct may be an array without a size: `struct Message { size_t length; char text[]; };`. It is a **flexible array member**. You allocate the struct and the text in one block: `malloc(sizeof(struct Message) + length)`. `sizeof` does not count the array. Such a struct cannot be copied by assignment in a useful way, since the text would be left out.

### Exercise

Write a struct `Account` with a number and a balance in cents, and `int transfer(Account *from, Account *to, long cents)`. It returns 0 if the amount is not positive or the balance is too low, and otherwise moves the money and returns 1.

### Solution

```c
#include <stdio.h>

typedef struct {
    int number;
    long balance;
} Account;

static int transfer(Account *from, Account *to, long cents) {
    if (cents <= 0 || from->balance < cents) return 0;
    from->balance -= cents;
    to->balance += cents;
    return 1;
}

int main(void) {
    Account a = {.number = 1, .balance = 1000};
    Account b = {.number = 2};
    int first = transfer(&a, &b, 700);
    int second = transfer(&a, &b, 700);
    printf("%d %d %ld %ld\n", first, second, a.balance, b.balance);
    return 0;
}
```

Output:
```text
1 0 300 700
```

All checks come before the first change, so a failed transfer changes nothing. `b.balance` was not named in the initializer and starts at zero.

### Key points

- `.` is for a struct, and `->` is for a pointer to a struct.
- Assignment copies all members, but only the address of pointed data.
- Members left out of an initializer become zero.
- Pass small structs by value and large ones through a `const` pointer.
- Structs cannot be compared with `==`, and `memcmp` is not a safe way either.

### Questions

Question: What is the difference between `.` and `->`?
Answer: The dot selects a member of a struct value. The arrow selects a member through a pointer to a struct, so p->x means (*p).x. The parentheses would be needed because the dot binds more tightly than the star.

Question: What happens when you assign one struct to another?
Answer: All members are copied, including arrays inside the struct. If a member is a pointer, only the address is copied, so both structs share the same target. If one of them frees that memory, the other is left with a dangling pointer.

Question: Why can you not compare two structs with memcmp?
Answer: The compiler may insert padding bytes between members, and their content is not defined. Two structs with equal members can therefore differ in these bytes. Compare member by member.

Question: When would you pass a struct by value?
Answer: When it is small and the function only needs its data or should work on its own copy, such as a point or a date. Large structs are passed by const pointer to avoid the copy, and by plain pointer when the function changes them.

## Enumerations, unions and tagged values
Some values can be only one of a few things: a day, a state, a kind of message. Other values have one shape at one time and another shape later. C has enumerations for the first and unions for the second.

### enum

```c
#include <stdio.h>

typedef enum { STATE_IDLE, STATE_RUNNING, STATE_DONE, STATE_COUNT } State;

static const char *const state_names[STATE_COUNT] = {
    [STATE_IDLE] = "idle",
    [STATE_RUNNING] = "running",
    [STATE_DONE] = "done",
};

static State next_state(State state) {
    switch (state) {
        case STATE_IDLE: return STATE_RUNNING;
        case STATE_RUNNING: return STATE_DONE;
        case STATE_DONE: return STATE_DONE;
        case STATE_COUNT: break;
    }
    return STATE_IDLE;
}

int main(void) {
    State s = STATE_IDLE;
    for (int i = 0; i < 3; i++) {
        printf("%d %s\n", s, state_names[s]);
        s = next_state(s);
    }
    return 0;
}
```

Output:
```text
0 idle
1 running
2 done
```

An **enumeration** gives names to whole numbers. Without other values they count from 0. You can set them: `enum { RED = 1, GREEN = 2, BLUE = 4 };`.

The extra name at the end, `STATE_COUNT`, equals the number of real states. It is a common trick for the size of tables. The names use a prefix because all enumeration names of a file share one space.

An enum is not a strict type in C. `State s = 57;` compiles. So check a number from outside before you convert it. If you leave out `default` in the `switch`, `-Wall` tells you about every name that you forgot. That is very useful when somebody adds a state later.

### union

A **union** looks like a struct, but all members share the same memory. It is as large as its largest member, and at any time it holds only one of them. It saves memory when a value can have several forms.

The union does not remember which member is in use. You have to. The normal solution is a struct with a tag and a union together, a **tagged union**.

```c
#include <stdio.h>

typedef enum { KIND_NUMBER, KIND_TEXT, KIND_POINT } Kind;

typedef struct {
    Kind kind;
    union {
        double number;
        const char *text;
        struct { int x, y; } point;
    } as;
} Value;

static void print_value(const Value *v) {
    switch (v->kind) {
        case KIND_NUMBER: printf("number %g\n", v->as.number); break;
        case KIND_TEXT: printf("text %s\n", v->as.text); break;
        case KIND_POINT:
            printf("point %d,%d\n", v->as.point.x, v->as.point.y);
            break;
    }
}

int main(void) {
    Value values[] = {
        {.kind = KIND_NUMBER, .as.number = 2.5},
        {.kind = KIND_TEXT, .as.text = "hello"},
        {.kind = KIND_POINT, .as.point = {3, 4}},
    };
    for (size_t i = 0; i < 3; i++) print_value(&values[i]);
    return 0;
}
```

Output:
```text
number 2.5
text hello
point 3,4
```

The rule is: read only the member that matches the tag, and set the tag and the member together. Small functions such as `Value value_number(double n)` make sure of that. Interpreters for scripting languages store all their values this way, and event systems describe a key press and a mouse move with one type.

How large is such a type? The union needs 8 bytes here, for the `double` or the pointer. The tag needs 4, and 4 more are unused, so that the union starts at a multiple of 8. A struct with all three members side by side would need more, and it would leave open which of them counts. If one shape is much larger than the others, every value pays for it. Then store a pointer to the large part in the union, and keep the large part in a block of its own.

### Reading another member

What if you write `number` and read `text`? C lets you read the bytes of one member as another type. The result is what these bytes mean in that type, and it may be a value that is not valid. For looking at the bits of a `float` as a whole number, this works in C. In C++ it is undefined behavior. `memcpy` is allowed in both, so prefer it:

```c
#include <inttypes.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    float f = 1.0f;
    uint32_t bits = 0;
    _Static_assert(sizeof f == sizeof bits, "float must have 4 bytes");
    memcpy(&bits, &f, sizeof bits);
    printf("%08" PRIx32 "\n", bits);
    return 0;
}
```

Output:
```text
3f800000
```

`_Static_assert` checks a condition while compiling and stops the build if it is false. In C23 it is called `static_assert`.

### Choosing

- A fixed set of names: `enum`.
- Several independent yes or no facts: single bits in an unsigned number, the topic of the next lesson.
- A value with one of several shapes: a tagged union.
- Shapes that others must be able to add later: a struct with function pointers, as described in the lesson on callbacks.

### Exercise

Define a `Shape` that is a circle with a radius or a rectangle with width and height. Write `double area(const Shape *s)`. Use 3 in place of pi, to keep the output simple. Print the area of a circle with radius 2 and of a rectangle of 3 by 4.

### Solution

```c
#include <stdio.h>

typedef struct {
    enum { SHAPE_CIRCLE, SHAPE_RECT } kind;
    union {
        struct { double radius; } circle;
        struct { double width, height; } rect;
    } as;
} Shape;

static double area(const Shape *s) {
    switch (s->kind) {
        case SHAPE_CIRCLE:
            return 3 * s->as.circle.radius * s->as.circle.radius;
        case SHAPE_RECT:
            return s->as.rect.width * s->as.rect.height;
    }
    return 0;
}

int main(void) {
    Shape a = {.kind = SHAPE_CIRCLE, .as.circle = {2}};
    Shape b = {.kind = SHAPE_RECT, .as.rect = {3, 4}};
    printf("%g %g\n", area(&a), area(&b));
    return 0;
}
```

Output:
```text
12 12
```

There is no `default`, so a new kind of shape produces a warning here. The `return 0` after the `switch` is for values that are not one of the names.

### Key points

- An enum names whole numbers and does not check assigned values.
- All members of a union share one memory area, and only one is valid at a time.
- Always store a tag next to a union and set both together.
- Leave out `default` in a switch over an enum, so that the compiler reports missing cases.

### Questions

Question: What is the difference between a struct and a union?
Answer: In a struct every member has its own memory, so all are valid at once and the size is at least their sum. In a union all members share the same memory, so only one holds a meaningful value and the size is about that of the largest.

Question: What is a tagged union, and why is it needed?
Answer: It is a struct that contains an enum and a union. The enum says which member of the union is valid. The union itself does not record this, so without the tag a reader could interpret the bytes as the wrong type.

Question: Why add a last value such as STATE_COUNT to an enum?
Answer: If the values start at 0 without gaps, it equals the number of real entries. It serves as an array size for name tables and as a loop limit, and it adjusts by itself when a value is added before it.

## Working with bits
A byte has 8 bits, and each can be 0 or 1. Devices, network protocols, file formats and permission systems pack several facts into one number. C lets you work with single bits directly.

| Operator | Name | Result bit is 1 when |
|---|---|---|
| `a & b` | and | both bits are 1 |
| `a \| b` | or | at least one is 1 |
| `a ^ b` | exclusive or | they differ |
| `~a` | not | the bit was 0 |
| `a << n` | shift left | bits move n places up, zeros come in |
| `a >> n` | shift right | bits move n places down |

`1u << n` is a number in which only bit `n` is set. Bits are counted from 0 at the right. From this, four basic actions follow.

```c
#include <stdint.h>
#include <stdio.h>

#define PERM_READ  (1u << 0)
#define PERM_WRITE (1u << 1)
#define PERM_SHARE (1u << 2)

int main(void) {
    uint32_t perms = PERM_READ | PERM_SHARE;

    perms |= PERM_WRITE;
    perms &= ~PERM_SHARE;
    perms ^= PERM_READ;

    printf("%u\n", perms);
    printf("%d %d\n", (perms & PERM_WRITE) != 0, (perms & PERM_READ) != 0);
    return 0;
}
```

Output:
```text
2
1 0
```

| Action | Code |
|---|---|
| set | `x \|= mask` |
| clear | `x &= ~mask` |
| flip | `x ^= mask` |
| test | `(x & mask) != 0` |

A number that selects some bits is called a **mask**. Mind the parentheses in the test: `x & mask != 0` would be read as `x & (mask != 0)`.

### Fields inside a number

A color is often stored as one 32-bit number with 8 bits each for red, green and blue. Shift the part down and mask the rest away to read it. Shift up and combine with `|` to build it.

```c
#include <inttypes.h>
#include <stdio.h>

static uint32_t make_color(uint8_t r, uint8_t g, uint8_t b) {
    return (uint32_t)r << 16 | (uint32_t)g << 8 | b;
}

static uint8_t green_of(uint32_t color) {
    return (color >> 8) & 0xFF;
}

static int count_ones(uint32_t x) {
    int count = 0;
    while (x != 0) {
        x &= x - 1;
        count++;
    }
    return count;
}

int main(void) {
    uint32_t orange = make_color(255, 165, 0);
    printf("%06" PRIX32 " %d\n", orange, green_of(orange));
    printf("%d %d\n", count_ones(0xF0F0), count_ones(0));
    return 0;
}
```

Output:
```text
FFA500 165
8 0
```

The cast before the shift is important. `r` would otherwise become a signed `int`, and shifting a one into its sign bit is undefined behavior.

`x & (x - 1)` clears the lowest bit that is set. This trick is behind two interview favorites: counting ones, as above, and testing for a power of two with `x != 0 && (x & (x - 1)) == 0`.

### Rules for shifts

- Shift only unsigned types. A left shift that pushes a one into or past the sign bit is undefined, and a right shift of a negative number depends on the compiler.
- The count must be at least 0 and smaller than the number of bits. `x << 32` is undefined for a 32-bit type. The result is not 0.
- `1 << 31` uses a signed 1. Write `1u << 31`, and for 64 bits `UINT64_C(1) << 40`.
- Small types become `int` first. For `uint8_t x`, the value of `~x` is a negative `int`. Cast it back: `(uint8_t)~x`.

Shifting by n places multiplies or divides an unsigned number by a power of two. Write `x * 8` if you mean a multiplication. The compiler finds the shift by itself.

### More useful properties of xor

`x ^ x` is 0 and `x ^ 0` is `x`. The order does not matter. So if every number in a list occurs twice except one, combining all with `^` leaves that one.

### Hexadecimal

One hexadecimal digit stands for exactly 4 bits, so `0xF0` is `1111 0000`. That is why masks are written this way. Binary constants such as `0b1010` are standard only since C23, but common compilers accepted them earlier. `printf` can print binary with `%b` only in C23 libraries, so you may need a small loop.

### Exercise

Write `uint8_t reverse_bits(uint8_t x)` that turns the order of the 8 bits around. `0x01` becomes `0x80`, and `0x16` (0001 0110) becomes `0x68` (0110 1000).

### Solution

```c
#include <stdint.h>
#include <stdio.h>

static uint8_t reverse_bits(uint8_t x) {
    uint8_t result = 0;
    for (int i = 0; i < 8; i++) {
        result = (uint8_t)(result << 1 | (x & 1));
        x >>= 1;
    }
    return result;
}

int main(void) {
    printf("%02X %02X\n", reverse_bits(0x01), reverse_bits(0x16));
    return 0;
}
```

Output:
```text
80 68
```

Each round takes the lowest bit of `x` and pushes it into `result` from the right. After 8 rounds the first bit taken has moved to the top.

### Key points

- Set with `|=`, clear with `&= ~`, flip with `^=`, test with `&`.
- Put parentheses around `x & mask` in comparisons.
- Shift unsigned values only, by less than their width.
- `x & (x - 1)` removes the lowest set bit.
- One hexadecimal digit is four bits.

### Questions

Question: How do you set, clear and test bit n of an unsigned number x?
Answer: Set it with x |= 1u << n, clear it with x &= ~(1u << n), and test it with (x >> n) & 1u or (x & (1u << n)) != 0. n must be smaller than the number of bits in the type.

Question: How do you test whether a number is a power of two?
Answer: A power of two has exactly one bit set. x & (x - 1) clears the lowest set bit, so the result is zero for a power of two. Zero itself must be excluded, so the test is x != 0 && (x & (x - 1)) == 0.

Question: Why should shifts be done on unsigned types?
Answer: Shifting a signed value left into or beyond its sign bit is undefined behavior, and shifting a negative value right is implementation-defined. Unsigned shifts are fully defined as long as the count is smaller than the width.

Question: In a list every number appears twice except one. How do you find it without extra memory?
Answer: Combine all numbers with exclusive or. Equal numbers cancel to zero and the order does not matter, so the single number is left. It takes one pass and one variable.

## Alignment, padding and byte order
How does a struct look in memory? You need the answer when you want to save memory, talk to a device, or exchange data with another machine. Beginners often write a struct to a file and are surprised that another computer cannot read it. This lesson explains why.

### Alignment and padding

Processors read a 4-byte number best from an address that is a multiple of 4, and an 8-byte number from a multiple of 8. This demand is called **alignment**. The compiler meets it by inserting unused bytes between the members, the **padding**. The members always stay in the order that you wrote.

```c
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>

struct Loose {
    char kind;
    double value;
    char flag;
    int32_t count;
};

struct Tight {
    double value;
    int32_t count;
    char kind;
    char flag;
};

int main(void) {
    printf("%zu %zu\n", sizeof(struct Loose), sizeof(struct Tight));
    printf("%zu %zu\n", offsetof(struct Loose, value),
           offsetof(struct Loose, count));
    printf("%zu %zu\n", _Alignof(int32_t), _Alignof(struct Loose));
    return 0;
}
```

Output:
```text
24 16
8 20
4 8
```

The sizes are those of common 64-bit systems. In `Loose`, 7 bytes are unused after `kind` and 3 after `flag`. `offsetof` gives the position of a member. The size of a struct is a multiple of its largest alignment, so that arrays of it are aligned too. That is why `Tight` has 2 unused bytes at its end.

Put the large members first and the small ones last. This is enough in most cases. For millions of objects it can save a third of the memory.

Compilers have a way to forbid padding, `__attribute__((packed))` in GCC and Clang. The members may then lie at addresses that do not fit. Access can be slow, and taking the address of such a member gives a pointer that is not valid for normal use. Use it only to match a fixed outer format, or better, avoid it as shown below.

### Byte order

The number `0x0A0B0C0D` takes 4 bytes. Which comes first in memory? On **little endian** machines, which are nearly all desktops, phones and servers today, the lowest byte `0D` comes first. On **big endian** machines the highest byte `0A` comes first. Network protocols use big endian, which is why it is also called network order.

Inside your program you do not notice it. It matters as soon as bytes leave the program.

```c
#include <inttypes.h>
#include <stdio.h>

static void put_u32(uint8_t *out, uint32_t value) {
    out[0] = (uint8_t)(value >> 24);
    out[1] = (uint8_t)(value >> 16);
    out[2] = (uint8_t)(value >> 8);
    out[3] = (uint8_t)value;
}

static uint32_t get_u32(const uint8_t *in) {
    return (uint32_t)in[0] << 24 | (uint32_t)in[1] << 16
         | (uint32_t)in[2] << 8 | in[3];
}

int main(void) {
    uint8_t buffer[4];
    put_u32(buffer, 0x0A0B0C0D);
    printf("%02X %02X %02X %02X\n", buffer[0], buffer[1], buffer[2], buffer[3]);
    printf("%" PRIX32 "\n", get_u32(buffer));
    return 0;
}
```

Output:
```text
0A 0B 0C 0D
A0B0C0D
```

These two functions work with values and shifts, not with the memory of the number. So they give the same bytes on every machine, whatever its order. This is the right way to write numbers into files and network messages. There is no need to find out the byte order of the machine.

The common mistake is to cast: `uint32_t n = *(uint32_t *)buffer;`. It has three faults. The result depends on the byte order. The address may not be aligned. And it breaks the aliasing rule, which a later lesson explains. If you know the order fits, `memcpy(&n, buffer, sizeof n)` is the correct form.

### Turning a struct into bytes

This process is called **serialization**. Write each member at a fixed place of a buffer, with a function like `put_u32`. Reading goes the other way. The result has no padding, no dependence on the compiler and a documented format. Add a version number at the start, so that you can change the format later. When reading, check that the buffer is long enough before you touch it.

### Bit fields

A member can be given a width in bits: `unsigned int ready : 1;`. Several of them share one `int`.

```c
struct Status {
    unsigned int ready : 1;
    unsigned int error : 1;
    unsigned int level : 4;
};
```

They are comfortable for saving memory inside one program. How the bits are placed is up to the compiler. So do not use them for network formats or for hardware that must work with several compilers. Use masks and shifts. You cannot take the address of a bit field.

### Exercise

Order the members of `struct Sensor { char id; double value; short room; int64_t time; char state; };` to make it small. Predict both sizes and check them.

### Solution

```c
#include <stdint.h>
#include <stdio.h>

struct Sensor {
    char id;
    double value;
    short room;
    int64_t time;
    char state;
};

struct SmallSensor {
    double value;
    int64_t time;
    short room;
    char id;
    char state;
};

int main(void) {
    printf("%zu %zu\n", sizeof(struct Sensor), sizeof(struct SmallSensor));
    return 0;
}
```

Output:
```text
40 24
```

The first has 7 + 6 + 7 unused bytes. The second has 8 + 8 + 2 + 1 + 1 = 20 used bytes and 4 at the end, because the size must be a multiple of 8.

### Key points

- Padding keeps members aligned, and ordering from large to small reduces it.
- The compiler never reorders members.
- Little endian stores the lowest byte first, and networks use big endian.
- Convert numbers to bytes with shifts, never by casting pointers.
- Do not write raw structs to files or networks.

### Questions

Question: Why is `sizeof(struct { char a; int b; })` usually 8 and not 5?
Answer: The int must start at a multiple of 4, so the compiler puts 3 padding bytes after the char. The size must also be a multiple of the largest alignment, so that in an array each element is aligned.

Question: What is endianness, and when must you care about it?
Answer: It is the order of the bytes of a larger number in memory: little endian puts the lowest byte first, big endian the highest. It matters when bytes are exchanged with other machines, through files or networks, or when you look at raw memory. Pure calculation is not affected.

Question: Why should you not send a struct over the network with a single write of its memory?
Answer: Padding, alignment, type sizes and byte order can differ between compilers and machines, and padding bytes may leak old memory contents. Write each member in a defined size and order into a byte buffer, and document the format.

Question: How can you find out the byte order of the machine, and do you need to?
Answer: Store the value 1 in a uint32_t and look at its first byte through an unsigned char pointer: 1 means little endian. Usually you do not need to know, because reading and writing with shifts gives the same result everywhere.
