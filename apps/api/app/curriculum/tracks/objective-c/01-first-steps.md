---
title: Messages, classes and properties
level: basic
---

## Your first program and its messages
Objective-C is the C language with objects added on top. Everything that is legal in C is legal here: variables, `if`, `for`, functions, pointers and structs work in the same way. Apple built its desktop and phone systems with it for many years, so a large amount of working code uses it. New Apple code is mostly written in Swift, and the usual job today is to maintain, extend and slowly move older code. That is why you must read it well.

### Files and tools

A source file ends in `.m`. A header, which tells other files what exists, ends in `.h`. A file that mixes in C++ ends in `.mm`. On a Mac you normally work in Xcode, but the compiler is a command that you can call yourself.

```bash
clang -fobjc-arc -Wall -framework Foundation main.m -o app
./app
```

`-fobjc-arc` turns on automatic memory management, which a later lesson explains. `-framework Foundation` links the library with strings, collections, dates and files. You will use Foundation in every program.

```objectivec
#import <Foundation/Foundation.h>

int main(void) {
    @autoreleasepool {
        NSString *name = @"Asha";
        NSString *missing = nil;
        printf("%lu\n", (unsigned long)[name length]);
        printf("%lu\n", (unsigned long)[missing length]);
        printf("%s\n", [name uppercaseString].UTF8String);
    }
    return 0;
}
```

Output:
```text
4
0
ASHA
```

- `#import` works like `#include`, but it never includes the same file twice.
- `@autoreleasepool` marks a block. Some temporary objects are released when it ends.
- `@"Asha"` with an at sign is a string **object**. `"Asha"` without it is a plain C string.
- `NSString *name` declares a pointer. Objects always live on the heap, and variables hold their address.

Programs usually log with `NSLog(@"%@", object)`. It adds the time and the process name and writes to the error stream. The examples here use `printf`, so that the output is only what you see. `UTF8String` gives the C string that `printf` needs.

### Reading a message

Square brackets **send a message**: `[receiver message]`. In `[name length]`, the receiver is `name` and the message is `length`. Arguments are placed inside the name, each after a colon:

```objectivec
NSString *part = [text substringFromIndex:2];
NSString *fixed = [text stringByReplacingOccurrencesOfString:@"cat"
                                                  withString:@"dog"];
```

The name of the second message is `stringByReplacingOccurrencesOfString:withString:`. The whole name, with its colons, is called a **selector**. The words are part of the name and their order is fixed, so these are not optional named arguments.

Messages can be nested. The inner one runs first, as in `[[name uppercaseString] length]`. The dot in `person.name` is a short form for a message without arguments that reads a property.

A message is not a function call. The compiler does not decide which code runs. The object is asked at run time, and its class finds the method with that selector. This makes the language very flexible, and it moves some errors from compile time to run time. Sending a message that the object does not know stops the program with the text "unrecognized selector sent to instance".

### Messages to nil

`nil` is the pointer that leads to no object. Sending it a message is legal. Nothing runs, and the result is `0`, `nil` or `NO`, as the program shows with `missing`.

This saves many checks. You can write `[[user address] city]` even if the user has no address. It also hides bugs. If an object was never created, your code goes on with empty results, and the visible mistake appears far from its cause. Check for `nil` where a value must exist.

| Name | Meaning |
|---|---|
| `nil` | no object |
| `Nil` | no class |
| `NULL` | a null pointer in plain C |
| `NSNull` | an object that stands for "nothing" inside a collection |

### Common types

| Type | Use |
|---|---|
| `NSInteger`, `NSUInteger` | whole numbers as wide as the machine, signed and unsigned |
| `CGFloat`, `double` | numbers with a fraction |
| `BOOL` | `YES` or `NO` |
| `id` | a pointer to an object of any class |
| `Class` | a class itself |
| `SEL` | a selector, written `@selector(length)` |

`id` turns off most type checks: you may send it any message that the compiler has seen somewhere. Use a real type when you know it.

### Exercise

Write a program that joins `@"Order"` and `@" 27"` with `stringByAppendingString:`, then prints the text and its length.

### Solution

```objectivec
#import <Foundation/Foundation.h>

int main(void) {
    @autoreleasepool {
        NSString *text = [@"Order" stringByAppendingString:@" 27"];
        printf("%s\n", text.UTF8String);
        printf("%lu\n", (unsigned long)text.length);
    }
    return 0;
}
```

Output:
```text
Order 27
8
```

The message returns a new string. The two strings that you started with do not change.

### Key points

- Objective-C is a superset of C, and objects are always used through pointers.
- `[receiver message]` finds its method at run time.
- Colons are part of a selector, and the order of the parts is fixed.
- A message to `nil` does nothing and returns zero, `nil` or `NO`.
- An unknown message stops the program with "unrecognized selector".

### Questions

Question: What happens when you send a message to nil, and why can that hide a bug?
Answer: Nothing runs and you get zero, nil or NO. The program does not crash, so a missing object shows up later as an empty or wrong result instead of an error at the real place.

Question: What is the difference between sending a message and calling a C function?
Answer: A C call is tied to one function when the program is built. A message carries a selector, and the class of the receiver decides at run time which method runs. So the same line can run different code for different objects, and an unknown selector fails only when the line runs.

Question: What does the type id mean, and how does it differ from void pointer?
Answer: `id` is a pointer to any Objective-C object. You can send messages to it without a cast, and automatic memory management handles it. A void pointer can lead to any memory, and the compiler does not treat it as an object.

## Classes, methods and initializers
A **class** describes a kind of object: which data it has and which messages it understands. In Objective-C a class is written in two parts. The `@interface` is the public description and normally sits in a header. The `@implementation` holds the code and sits in the `.m` file. Other files import only the header, so they can use the class without seeing how it works.

```objectivec
#import <Foundation/Foundation.h>

@interface Counter : NSObject
- (instancetype)initWithStart:(NSInteger)start;
- (void)add:(NSInteger)amount;
- (NSInteger)value;
+ (instancetype)counterFromTen;
@end

@implementation Counter {
    NSInteger _value;
}

- (instancetype)initWithStart:(NSInteger)start {
    self = [super init];
    if (self) {
        _value = start;
    }
    return self;
}

- (void)add:(NSInteger)amount {
    _value += amount;
}

- (NSInteger)value {
    return _value;
}

+ (instancetype)counterFromTen {
    return [[self alloc] initWithStart:10];
}
@end

int main(void) {
    @autoreleasepool {
        Counter *counter = [[Counter alloc] initWithStart:3];
        [counter add:4];
        printf("%ld\n", (long)[counter value]);
        printf("%ld\n", (long)[[Counter counterFromTen] value]);
    }
    return 0;
}
```

Output:
```text
7
10
```

### Reading the declaration

- `Counter : NSObject` means that `Counter` inherits from `NSObject`. A class has exactly one parent, and nearly every class goes back to `NSObject`, which gives `alloc`, `init`, `isEqual:` and more.
- A line that starts with `-` is an **instance method**. You send it to an object.
- A line that starts with `+` is a **class method**. You send it to the class itself, as in `[Counter counterFromTen]`.
- The type in parentheses comes first: the return type after the sign, and each argument type before the argument name.
- `_value` is an **instance variable**. Each object has its own. The underscore is a habit, not a rule of the language.

Inside a method, `self` is the object that received the message. In a class method, `self` is the class. `super` sends a message to `self`, but starts the search in the parent class.

### Creating an object

Creation has two steps. `alloc` reserves memory and fills it with zeros, so numbers start at 0 and object pointers at `nil`. An **initializer**, a method whose name starts with `init`, puts the object into a good state. `[Counter new]` is short for `[[Counter alloc] init]`.

The pattern in an initializer is always the same, and interviewers ask for it:

1. Call the initializer of the parent and assign the result to `self`. The parent may return another object, or `nil` if it failed.
2. If `self` is not `nil`, set your own instance variables.
3. Return `self`.

The return type `instancetype` means "an object of the class that got the message". With `id` in its place the compiler would check less. The method `counterFromTen` uses `[self alloc]` and not `[Counter alloc]`, so that a subclass gets an object of its own type.

### The designated initializer

If a class has several initializers, one does the real work and the others call it. That one is the **designated initializer**. Mark it, and the compiler warns if a subclass breaks the chain:

```objectivec
- (instancetype)initWithStart:(NSInteger)start NS_DESIGNATED_INITIALIZER;
- (instancetype)init NS_UNAVAILABLE;
```

`NS_UNAVAILABLE` stops callers from using plain `init` when an object without a start value makes no sense. Without it, `[Counter new]` compiles and gives a counter at 0.

### Inheritance and overriding

A subclass inherits all methods and can replace one by writing a method with the same selector. It can call the old one through `super`. There is no keyword that marks an override, and there are no private methods that the runtime protects. If you give a method the same name as one in the parent by accident, you override it. This is a reason for clear, long names.

There are no namespaces either. Two classes with the same name in one program clash, so class names start with a prefix, such as `NS` for Foundation or a short code of your team.

### Cleanup

When an object is no longer needed, its `dealloc` method runs. With automatic memory management you write it only to release things that the system does not know, such as a file handle or an observer. Do not call `[super dealloc]` there, because the compiler adds it.

### Exercise

Write a class `Rectangle` with `initWithWidth:height:` and a method `area`, both with `NSInteger`. Print the area of a rectangle of 6 by 7.

### Solution

```objectivec
#import <Foundation/Foundation.h>

@interface Rectangle : NSObject
- (instancetype)initWithWidth:(NSInteger)width height:(NSInteger)height;
- (NSInteger)area;
@end

@implementation Rectangle {
    NSInteger _width;
    NSInteger _height;
}

- (instancetype)initWithWidth:(NSInteger)width height:(NSInteger)height {
    self = [super init];
    if (self) {
        _width = width;
        _height = height;
    }
    return self;
}

- (NSInteger)area {
    return _width * _height;
}
@end

int main(void) {
    @autoreleasepool {
        Rectangle *r = [[Rectangle alloc] initWithWidth:6 height:7];
        printf("%ld\n", (long)[r area]);
    }
    return 0;
}
```

Output:
```text
42
```

The second word of the initializer, `height:`, is part of its name. A reader sees at the call which number is which.

### Key points

- `@interface` is the public part and `@implementation` is the code.
- `-` marks an instance method and `+` marks a class method.
- `alloc` reserves zeroed memory, and `init` prepares the object.
- An initializer assigns `self = [super init]`, checks it, sets variables and returns `self`.
- Classes need a prefix, because there are no namespaces.

### Questions

Question: Why do you write `self = [super init]` and then check self?
Answer: The initializer of the parent can fail and return nil, or return a different object than the one that was allocated. Assigning the result makes sure that you work on the right object, and the check avoids setting variables through a nil pointer, which would crash.

Question: What is a designated initializer?
Answer: It is the one initializer that sets up everything and calls the initializer of the parent. The other initializers of the class call it. This way there is one place with the full setup, and a subclass knows which method it must call.

Question: Why is instancetype better than id as the return type of a factory method?
Answer: `instancetype` tells the compiler that the result has the type of the class that received the message. It can then check messages that you send to the result and warn about a wrong assignment. With id these checks are mostly lost.

Question: Does Objective-C have private methods?
Answer: Not in the sense of protection at run time. A method that is not in the header is hidden from the compiler of other files, but anyone can still send its selector. You keep methods private by not declaring them publicly.

## Properties and the copy attribute
In the last lesson, every value needed an instance variable and methods to read and change it. A **property** writes these parts for you. `@property NSInteger age;` creates an instance variable `_age`, a **getter** named `age` and a **setter** named `setAge:`.

You can then use dot syntax. `person.age` sends the message `age`, and `person.age = 5` sends `setAge:5`. A dot always means a method call here, never direct access to memory.

```objectivec
#import <Foundation/Foundation.h>

@interface Person : NSObject
@property (nonatomic, copy) NSString *name;
@property (nonatomic, assign) NSInteger age;
@property (nonatomic, readonly) BOOL adult;
@end

@implementation Person
- (BOOL)adult {
    return self.age >= 18;
}
@end

int main(void) {
    @autoreleasepool {
        NSMutableString *text = [NSMutableString stringWithString:@"Asha"];
        Person *person = [Person new];
        person.name = text;
        person.age = 30;
        [text appendString:@" changed"];
        printf("%s\n", person.name.UTF8String);
        printf("%d\n", person.adult);
    }
    return 0;
}
```

Output:
```text
Asha
1
```

`adult` has no stored value. It is `readonly` and has its own getter, so it is computed each time. This is better than a stored flag that could disagree with the age.

### Attributes

The words in parentheses set the rules of the property.

| Attribute | Meaning |
|---|---|
| `strong` | keeps the object alive (the default for objects) |
| `weak` | does not keep it alive, and becomes `nil` when the object goes away |
| `copy` | stores a copy of the value that is assigned |
| `assign` | plain storage, for numbers, `BOOL` and structs |
| `unsafe_unretained` | like `weak`, but the pointer is not cleared |
| `readonly` | no public setter |
| `readwrite` | getter and setter (the default) |
| `atomic` | reads and writes of the property are whole (the default) |
| `nonatomic` | no such promise, and faster |
| `getter=isOpen` | another name for the getter |
| `nullable`, `nonnull` | whether `nil` is allowed |

### Why strings use copy

`NSMutableString` is a subclass of `NSString`. So a caller can pass a string that can change to a property of type `NSString`. With `strong`, your object would hold the same string as the caller, and its text would change without the setter being called. With `copy`, the setter stores its own fixed text. The program above shows it: the caller changed `text`, and the name stayed.

This costs almost nothing in the normal case, because copying a string that cannot change just returns the same object. Use `copy` for `NSString`, `NSArray`, `NSDictionary`, `NSSet` and for blocks. Never use it for `NSMutableArray` and the like: `copy` gives an object that **cannot** change, and adding an item later fails with an unrecognized selector.

### What atomic does not do

`atomic` promises that another thread never gets a half-written value or an object that was just freed. It does not make your class safe for threads. `self.count = self.count + 1` is a read and then a write, and another thread can come between them. For that you need a lock or a queue. This is why most code uses `nonatomic` and protects larger steps itself.

### Property or variable

Inside the class you can write `self.name` or `_name`. The first calls the setter with its rules, such as the copy. The second touches the variable directly. A good habit is to use the property in normal methods, and the variable in `init` and `dealloc`. In those two the object is only half built or half gone, and a subclass that overrides the setter could run too early or too late.

If you write both the getter and the setter of a property yourself, the compiler creates no variable. You then add `@synthesize name = _name;` or declare the variable.

### A read-only face with a private setter

A common pattern is a property that others can read and only the class can change. The header says `readonly`, and a **class extension**, an `@interface` with empty parentheses in the `.m` file, declares it again as `readwrite`:

```objectivec
/* Order.h */
@interface Order : NSObject
@property (nonatomic, copy, readonly) NSString *status;
@end

/* Order.m */
@interface Order ()
@property (nonatomic, copy, readwrite) NSString *status;
@end
```

### Exercise

A class has `@property (nonatomic, copy) NSMutableArray *items;`. The first `[box.items addObject:@"pen"]` after `box.items = [NSMutableArray array]` crashes. Explain why, and give two better designs.

### Solution

The setter calls `copy` on the array, and the copy is an `NSArray` that cannot change. It does not understand `addObject:`, so the program stops with an unrecognized selector.

One fix is `strong` for the mutable array. The better design keeps the array private and offers a method `addItem:` together with a `readonly` property of type `NSArray` that returns a copy. Then the class controls every change.

### Key points

- A property creates a variable, a getter and a setter, and the dot calls them.
- Use `copy` for strings, fixed collections and blocks, never for mutable types.
- `atomic` protects one read or write, not a series of steps.
- Use the variable directly only in `init`, `dealloc` and accessors.
- Declare `readonly` in the header and `readwrite` in the class extension.

### Questions

Question: Why should a string property be declared copy and not strong?
Answer: The caller may pass a mutable string and change it later. With copy, your object keeps its own unchanged text, while with strong it would see the change.

Question: What are the default attributes of an object property?
Answer: `strong`, `atomic` and `readwrite`. Most code writes `nonatomic` explicitly, because atomic access costs time and does not make larger operations safe.

Question: Is a class thread safe if all its properties are atomic?
Answer: No. Each single read or write is complete, but a step such as reading a count and writing it back can be interrupted. Values of two properties can also be out of step with each other. You need a lock or a serial queue around the whole operation.

Question: Why use the instance variable and not the property in an initializer?
Answer: The accessor is a message, so a subclass can override it, and other objects can observe it. During init the object is not complete, so such code could see a wrong state. Writing the variable directly has no side effects.
