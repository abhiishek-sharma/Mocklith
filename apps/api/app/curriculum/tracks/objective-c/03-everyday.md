---
title: Memory, blocks and errors
level: intermediate
---

## Protocols, categories and class extensions
Inheritance is not the only way to share behavior, and in Objective-C it is often not the best one. A **protocol** lists messages that a class promises to understand. A **category** adds methods to a class that already exists. A **class extension** holds the private part of your own class. You meet all three in every app.

### Protocols

A protocol says what an object can do, and nothing about its class. Any class can adopt it.

```objectivec
#import <Foundation/Foundation.h>

@protocol Priced <NSObject>
- (NSInteger)priceInCents;
@optional
- (NSString *)note;
@end

@interface Book : NSObject <Priced>
@end
@implementation Book
- (NSInteger)priceInCents { return 1200; }
- (NSString *)note { return @"used"; }
@end

@interface Ticket : NSObject <Priced>
@end
@implementation Ticket
- (NSInteger)priceInCents { return 800; }
@end

int main(void) {
    @autoreleasepool {
        NSInteger total = 0;
        NSArray<id<Priced>> *items = @[[Book new], [Ticket new]];
        for (id<Priced> item in items) {
            total += [item priceInCents];
            if ([item respondsToSelector:@selector(note)]) {
                printf("%s\n", [item note].UTF8String);
            }
        }
        printf("%ld\n", (long)total);
    }
    return 0;
}
```

Output:
```text
used
2000
```

The type `id<Priced>` means "any object that adopts `Priced`". Methods after `@optional` may be missing, so you must ask with `respondsToSelector:` before you send them. If you forget the check, the program stops for each class that left the method out. The compiler warns when a required method is missing.

A protocol normally adopts the `NSObject` protocol, as here. Without it, the compiler would not let you send `respondsToSelector:` or `isEqual:` to a value of type `id<Priced>`.

### The delegate pattern

A **delegate** is an object that another object asks or informs. A table view does not know your data, so it sends its delegate messages such as "how many rows?" and "this row was selected". The messages are listed in a protocol. This is the most common pattern in Apple's older frameworks.

By custom the first argument of a delegate method is the sender, as in `download:didFailWithError:`. One delegate can then serve several senders and tell them apart. The property that holds the delegate is `weak`, which the next lesson explains.

### Categories

A category adds methods to any class, even to one from a framework whose source you do not have.

```objectivec
#import <Foundation/Foundation.h>

@interface NSString (ShopText)
- (NSString *)shop_reversed;
@end

@implementation NSString (ShopText)
- (NSString *)shop_reversed {
    NSMutableString *result = [NSMutableString string];
    for (NSInteger i = (NSInteger)self.length - 1; i >= 0; i--) {
        NSRange one = NSMakeRange((NSUInteger)i, 1);
        [result appendString:[self substringWithRange:one]];
    }
    return result;
}
@end

int main(void) {
    @autoreleasepool {
        printf("%s\n", [@"stop" shop_reversed].UTF8String);
    }
    return 0;
}
```

Output:
```text
pots
```

After the import, every string in the program has the new method. This is useful for small helpers, and for splitting a large class of your own into several files by topic.

Three limits are asked in interviews:

- A category cannot add instance variables. A property in a category gets no storage. You can attach a value with `objc_setAssociatedObject`, which keeps it in a table outside the object.
- If a category defines a method that already exists, the new one normally wins, and the old one cannot be reached. If two categories define the same method, it is not defined which one is used. So never override with a category, and put a prefix such as `shop_` in front of your method names on classes that you do not own.
- Code in a static library that contains only categories may be left out by the linker. The error is then "unrecognized selector" at run time. The linker flag `-ObjC` loads it.

### Class extensions

A class extension looks like a category without a name and stands in the `.m` file. It can add properties and instance variables, because it is compiled together with the class. Its methods belong to the main `@implementation`. Use it for private properties and for protocols that you adopt without telling others.

```objectivec
@interface Player () <DownloadDelegate>
@property (nonatomic, strong) NSTimer *timer;
@end
```

| Question | Category | Class extension |
|---|---|---|
| Name in parentheses | yes | empty |
| Works on classes of others | yes | no |
| Can add stored properties | no | yes |
| Where it stands | its own files | in the `.m` file of the class |

### Protocol or base class

Use a base class when the classes share data and code and one truly is a special kind of the other. Use a protocol when unrelated classes only need to answer the same messages. A protocol also makes testing easier, because a test can pass a small stand-in object.

### Key points

- A protocol lists messages, and any class can adopt it.
- Check optional methods with `respondsToSelector:`.
- A category adds methods to an existing class, but no stored data.
- Prefix the names of category methods on classes that you do not own.
- A class extension holds the private properties of your own class.

### Questions

Question: What is the difference between a category and a class extension?
Answer: A category has a name, can extend any class and cannot add instance variables. A class extension has no name, belongs to your own class at compile time and can add properties and variables. It is the usual place for private declarations.

Question: What happens if two categories add a method with the same name to NSString?
Answer: Only one of them is used, and which one is not defined. The program builds, so the bug can appear after an unrelated change. A prefix in each method name avoids it.

Question: Why do you need respondsToSelector with a delegate?
Answer: Delegate protocols often have optional methods. If the delegate did not implement one and you send it anyway, the program stops with an unrecognized selector. The check also gives NO for a nil delegate, so it covers that case too.

Question: How can a category store a value for each object?
Answer: With associated objects. `objc_setAssociatedObject` links a value to an object under a key, and the runtime frees it with the object. It is slower and harder to see than a real property, so use it only when you cannot change the class.

## Ownership with automatic reference counting
An object uses memory, and somebody must give it back. Objective-C counts how many owners an object has. This number is the **reference count**. When it reaches zero, the object is freed at once.

In the past, developers wrote `retain` to become an owner and `release` to stop. Now the compiler inserts these calls. This is **automatic reference counting**, or ARC. It works when the program is built. There is no garbage collector that looks for unused objects while the program runs.

### Strong and weak

A **strong** reference is an owner. Every normal variable and every `strong` property is one. A **weak** reference looks at an object without owning it. When the last owner goes away, the object is freed, and all weak references to it become `nil`.

```objectivec
#import <Foundation/Foundation.h>

@interface Node : NSObject
@property (nonatomic, copy) NSString *name;
@property (nonatomic, strong) Node *child;
@property (nonatomic, weak) Node *parent;
@end

@implementation Node
- (void)dealloc {
    printf("%s freed\n", self.name.UTF8String);
}
@end

int main(void) {
    @autoreleasepool {
        Node *parent = [Node new];
        parent.name = @"parent";
        parent.child = [Node new];
        parent.child.name = @"child";
        parent.child.parent = parent;
        printf("ready\n");
        parent = nil;
        printf("end\n");
    }
    return 0;
}
```

Output:
```text
ready
parent freed
child freed
end
```

`parent = nil` removes the last owner of the parent. It is freed, and with it goes the only owner of the child.

### Retain cycles

Now imagine that the property `parent` were `strong`. The parent owns the child, and the child owns the parent. After `parent = nil`, each still has one owner: the other one. Nothing in the program can reach them, and neither is ever freed. This is a **retain cycle**, the most common memory leak in Objective-C.

ARC cannot solve this. You solve it by deciding who owns whom. The owner points down with `strong`, and the way back is `weak`. The same rule explains delegates:

```objectivec
@protocol DownloadDelegate <NSObject>
- (void)downloadDidFinish;
@end

@interface Download : NSObject
@property (nonatomic, weak) id<DownloadDelegate> delegate;
@end

@interface Screen : NSObject <DownloadDelegate>
@property (nonatomic, strong) Download *download;
@end
```

The screen owns the download, and the download only knows the screen.

Three more places where cycles hide:

- A block stored in an object that uses `self`. The next lesson covers it.
- An `NSTimer` that repeats. The timer keeps its target alive until you send it `invalidate`. Doing that in `dealloc` is too late, because `dealloc` never runs.
- Two managers that keep each other in arrays. Collections hold their items strongly.

### Autorelease pools

A method such as `[NSString stringWithFormat:...]` returns an object that you did not create with `alloc`. It must live long enough for you to take it. Such an object can be placed in an **autorelease pool**, which releases it later, when the pool ends. The main loop of an app empties its pool after each event.

A long loop that creates many temporary objects can fill memory before the outer pool ends. Put a pool inside the loop:

```objectivec
for (NSString *path in paths) {
    @autoreleasepool {
        NSData *data = [NSData dataWithContentsOfFile:path];
        [self importData:data];
    }
}
```

### What ARC does not manage

ARC handles Objective-C objects and blocks. It does not handle memory from `malloc`, or the objects of C libraries such as Core Foundation, whose types end in `Ref`. If a function with `Create` or `Copy` in its name gave you such an object, you must call `CFRelease`.

Some of these types can be used as an Objective-C object and the other way round. The cast says who owns the result:

| Cast | Meaning |
|---|---|
| `__bridge` | only another view, no change of owner |
| `__bridge_transfer` | ARC takes over and will release it |
| `__bridge_retained` | you take over and must call `CFRelease` |

```objectivec
CFStringRef raw = CFUUIDCreateString(NULL, identifier);
NSString *text = (__bridge_transfer NSString *)raw;
```

With `__bridge` in this place the string would leak, because nobody releases it.

### Finding leaks

Put a log line into `dealloc` of a screen, open it and close it. If the line does not appear, something still owns the object. The memory graph in Xcode shows who. The Leaks and Allocations tools in Instruments find cycles and growing memory.

### Key points

- An object is freed when its last strong reference goes away.
- ARC inserts retain and release at build time, and it cannot break cycles.
- Owners point with `strong`, and back references and delegates are `weak`.
- A repeating timer keeps its target alive until it is invalidated.
- Core Foundation objects and `malloc` memory are still your job.

### Questions

Question: Why is a delegate property normally weak?
Answer: The object that acts as delegate often owns the object that has the delegate property. If both references were strong they would keep each other alive forever, so the back reference is weak.

Question: How does ARC differ from garbage collection?
Answer: ARC adds retain and release calls when the program is built, and an object is freed the moment its count reaches zero. A garbage collector runs beside the program and searches for objects that cannot be reached. It can free cycles, while ARC cannot.

Question: What is the difference between weak and unsafe_unretained?
Answer: Neither keeps the object alive. A weak reference becomes nil when the object is freed, so a later message is harmless. An unsafe_unretained pointer keeps the old address, and using it then is undefined and often crashes.

Question: A loop over 100,000 files uses more and more memory although nothing leaks. What do you do?
Answer: Temporary objects wait in the autorelease pool until it ends, and that happens after the whole loop. Put an `@autoreleasepool` block inside the loop body, so that they are released in each round.

## Blocks and captured self
A **block** is a piece of code that you can store in a variable, pass to a method and run later. Sorting, animations, network calls and background work all take blocks. The sign is `^`.

```objectivec
#import <Foundation/Foundation.h>

typedef NSInteger (^PriceRule)(NSInteger price);

static NSInteger total(NSArray<NSNumber *> *prices, PriceRule rule) {
    NSInteger sum = 0;
    for (NSNumber *price in prices) {
        sum += rule(price.integerValue);
    }
    return sum;
}

int main(void) {
    @autoreleasepool {
        NSInteger discount = 10;
        __block NSInteger calls = 0;
        PriceRule rule = ^NSInteger(NSInteger price) {
            calls += 1;
            return price - discount;
        };
        discount = 50;
        printf("%ld\n", (long)total(@[@100, @200], rule));
        printf("%ld\n", (long)calls);
    }
    return 0;
}
```

Output:
```text
280
2
```

- `typedef NSInteger (^PriceRule)(NSInteger price);` gives a name to the type "block that takes and returns an integer". Without it, the syntax is hard to read.
- `^NSInteger(NSInteger price) { ... }` is the block itself. The return type can be left out if it is clear.
- `rule(price)` runs the block like a function. Calling a block that is `nil` crashes, unlike a message to `nil`. So write `if (rule) rule(5);`.

### Captured variables

A block can use variables from the code around it. This is called **capturing**. A normal local variable is copied when the block is created. That is why the change of `discount` to 50 has no effect. Inside the block such a variable is read-only.

`__block` makes the variable shared between the block and the code around it. Both see each change, so `calls` ends at 2.

Global and static variables are not captured. The block reads them when it runs.

An object pointer is captured too, and the block then owns the object with a strong reference. You cannot assign to the captured pointer, but you can send messages. Adding to a captured mutable array works without `__block`.

### The cycle with self

If an object stores a block, and that block uses `self`, there is a cycle: the object owns the block, and the block owns the object. Using an instance variable such as `_count` in the block captures `self` as well, because it means `self->_count`.

```objectivec
__weak typeof(self) weakSelf = self;
self.onFinish = ^{
    __strong typeof(weakSelf) strongSelf = weakSelf;
    if (!strongSelf) {
        return;
    }
    [strongSelf hideSpinner];
    [strongSelf showResult];
};
```

This pattern is worth learning by heart. The block captures only the weak reference, so there is no cycle. When it runs, it makes a strong local reference. If the object is already gone, the block stops. If it is still there, the local reference keeps it alive until the block ends, so it cannot disappear between the two messages.

### When you do not need it

Not every block that uses `self` makes a cycle. A cycle needs a chain of owners that comes back to the start.

| Case | Cycle? |
|---|---|
| block stored in a property of `self` | yes |
| block given to `dispatch_async` | no, it is released after it ran |
| block given to `enumerateObjectsUsingBlock:` | no, it is finished when the method returns |
| block given to an object that `self` owns and that keeps it | yes |

For the second case, a strong `self` keeps the object alive until the work is done. That may be what you want, for example to save data. With a weak reference, the save would be skipped if the screen closes. So think about the wanted lifetime and do not add `weakSelf` everywhere.

### Blocks and memory

A block starts its life on the stack. When it is stored for later, it must be moved to the heap. ARC does this for you in nearly all cases. Declare block properties as `copy` anyway, because it says what happens and it is what readers expect.

### Completion handlers

A method that takes time often ends with a block argument:

```objectivec
- (void)loadUser:(NSString *)identifier
      completion:(void (^)(User *_Nullable user,
                           NSError *_Nullable error))completion;
```

Two rules make such methods safe to use. Call the block exactly once on every path, also when an error occurs. State in the header on which queue it is called.

### Exercise

Write a function that returns a block. `makeCounter()` returns a block without arguments that gives 1, 2, 3 on each call. Print the results of three calls to one counter and one call to a second counter.

### Solution

```objectivec
#import <Foundation/Foundation.h>

typedef NSInteger (^Counter)(void);

static Counter makeCounter(void) {
    __block NSInteger count = 0;
    return ^{
        count += 1;
        return count;
    };
}

int main(void) {
    @autoreleasepool {
        Counter first = makeCounter();
        Counter second = makeCounter();
        NSInteger a = first();
        NSInteger b = first();
        NSInteger c = first();
        printf("%ld %ld %ld\n", (long)a, (long)b, (long)c);
        printf("%ld\n", (long)second());
    }
    return 0;
}
```

Output:
```text
1 2 3
1
```

Each call to `makeCounter` creates its own `count`, and the block keeps it alive after the function has returned.

### Key points

- A block captures local variables by value when it is created.
- `__block` shares the variable, so changes are seen on both sides.
- A block that is stored by `self` and uses `self` makes a retain cycle.
- Use a weak reference outside and a strong one inside.
- Calling a `nil` block crashes, so check it first.

### Questions

Question: Why do you make a strong reference from the weak one inside the block?
Answer: The weak reference avoids the cycle, but the object could be freed between two lines of the block. The strong local keeps it alive until the block ends, and the check handles the case where it is already gone.

Question: A local variable is changed after a block was created. Which value does the block see?
Answer: The old one, because a normal local variable is copied when the block is created. If the variable is marked `__block`, both share it, and the block sees the new value.

Question: Does every block that uses self need weakSelf?
Answer: No. A cycle exists only if self directly or indirectly owns the block. A block that is run once by dispatch_async and then released makes no lasting cycle. A strong self can even be needed there so that the work finishes.

Question: Why does using an instance variable in a stored block leak the object?
Answer: `_name` is short for `self->_name`, so the block captures self strongly. If self owns the block, both keep each other alive. The compiler warns about many of these cases.

## Errors, exceptions and assertions
Things go wrong in two ways. A file may be missing or a network may be down. That is normal, and the program should react. Or the program itself is wrong, for example it reads item 7 of an array with three items. Objective-C uses a different tool for each.

| Situation | Tool |
|---|---|
| an expected failure | `NSError` |
| a mistake in the program | exception or assertion |

### NSError

A method that can fail returns `BOOL` or an object, and takes a pointer to an `NSError` variable as its last argument. The caller passes the address of a variable.

```objectivec
#import <Foundation/Foundation.h>

static NSString *const ShopErrorDomain = @"ShopErrorDomain";
typedef NS_ENUM(NSInteger, ShopError) {
    ShopErrorEmpty = 1,
    ShopErrorNotANumber,
};

static NSNumber *parseAmount(NSString *text, NSError **error) {
    if (text.length == 0) {
        if (error) {
            *error = [NSError errorWithDomain:ShopErrorDomain
                                         code:ShopErrorEmpty
                                     userInfo:@{NSLocalizedDescriptionKey:
                                                    @"The amount is empty."}];
        }
        return nil;
    }
    NSScanner *scanner = [NSScanner scannerWithString:text];
    NSInteger value = 0;
    if (![scanner scanInteger:&value] || !scanner.isAtEnd) {
        if (error) {
            *error = [NSError errorWithDomain:ShopErrorDomain
                                         code:ShopErrorNotANumber
                                     userInfo:nil];
        }
        return nil;
    }
    return @(value);
}

int main(void) {
    @autoreleasepool {
        for (NSString *text in @[@"25", @"", @"ten"]) {
            NSError *error = nil;
            NSNumber *amount = parseAmount(text, &error);
            if (amount) {
                printf("amount %ld\n", (long)amount.integerValue);
            } else {
                printf("error %ld\n", (long)error.code);
            }
        }
    }
    return 0;
}
```

Output:
```text
amount 25
error 1
error 2
```

An `NSError` has a **domain**, which names the area, a **code**, which is a number within that area, and a dictionary with more details. `NSLocalizedDescriptionKey` holds a text for people. `NSUnderlyingErrorKey` holds the lower error that caused this one.

Two rules matter:

- **Look at the return value first.** Only `NO` or `nil` means failure. A method may put something into `error` even when it succeeds, so `if (error)` is a wrong test.
- **Check that the pointer is not `NULL` before you write.** Callers may pass `NULL` when they do not care. `*error = ...` would then crash.

### Exceptions

An exception stops the normal flow. Foundation throws one for mistakes such as a position outside an array, `nil` in a literal or an unknown selector. You can throw and catch with this syntax:

```objectivec
@try {
    [self runPlugin:plugin];
} @catch (NSException *exception) {
    NSLog(@"%@: %@", exception.name, exception.reason);
} @finally {
    [self cleanUp];
}
```

You should rarely write this. In Objective-C, code under ARC does not release its objects correctly when an exception passes through, unless a special compiler option is on. After a caught exception, the program may leak or hold half-changed data. So exceptions mean "the program is broken". Let it stop, read the report and fix the cause. Do not use them for a missing file.

There are few exceptions to this rule. Some older interfaces throw where an error would be better, and there you wrap the single call. In a shipped app, a crash report with the call stack helps you more than a program that goes on with bad data.

### Assertions

`NSAssert(count >= 0, @"count was %ld", (long)count)` stops the program when the condition is false. Use it to state what must be true at a point. `NSParameterAssert(name)` checks an argument. In C functions use `NSCAssert`, because `NSAssert` needs `self`.

Assertions are often switched off in release builds. So never put needed work into the condition: `NSAssert([self openFile], @"failed")` would open nothing in the shipped app.

### Passing an error on

If your method calls another one that can fail, pass the same pointer on and return at the first failure:

```objectivec
- (BOOL)saveAll:(NSError **)error {
    if (![self saveUsers:error]) return NO;
    if (![self saveOrders:error]) return NO;
    return YES;
}
```

Add your own domain and put the old error under `NSUnderlyingErrorKey` when the caller should not need to know the lower layer.

### Exercise

This code shows an error message although the file was saved. Find the mistake.

```objectivec
NSError *error;
[data writeToURL:url options:NSDataWritingAtomic error:&error];
if (error) {
    [self showMessage:@"Could not save"];
}
```

### Solution

The code ignores the return value and tests the error variable. Methods promise the content of `error` only when they return `NO`. The right form is:

```objectivec
NSError *error = nil;
if (![data writeToURL:url options:NSDataWritingAtomic error:&error]) {
    [self showMessage:error.localizedDescription];
}
```

### Key points

- `NSError` is for expected failures, and exceptions are for mistakes in the program.
- Decide by the return value, never by the error variable.
- Check the error pointer for `NULL` before writing to it.
- ARC may leak when an exception passes through Objective-C code.
- Keep side effects out of assertions.

### Questions

Question: Why should you check the return value and not the NSError variable?
Answer: The rule is that a failed method returns NO or nil and then fills the error. On success the content of the error variable is not promised, and some methods leave something in it. Testing it can report a failure that did not happen.

Question: Why are exceptions not used for normal errors in Objective-C?
Answer: Code under ARC is not written to clean up when an exception passes through it, so objects can leak and state can be half changed. The frameworks use exceptions only for programmer mistakes. Expected failures are returned as NSError, which the caller can handle safely.

Question: What does the double pointer in `NSError **` mean?
Answer: The caller passes the address of its own error variable. The method can then store a new error object in that variable. It is the way to return a second result next to the BOOL or object.

Question: A check with NSAssert works in testing but the step inside it never runs in the shipped app. Why?
Answer: Assertions can be compiled out in release builds, and the whole condition goes away with them. Do the work first, store the result in a variable and assert on that variable.

## Testing with XCTest and debugging
Tests show that code works now and tell you when a later change breaks it. On Apple platforms the test framework is **XCTest**, and it is part of Xcode. This lesson also shows how to find the cause when something fails.

### A test class

A test class inherits from `XCTestCase`. Every method that starts with `test`, returns nothing and takes no argument is a test. Each one gets a new object, so tests cannot share instance variables by accident.

```objectivec
#import <XCTest/XCTest.h>
#import "Cart.h"

@interface CartTests : XCTestCase
@property (nonatomic, strong) Cart *cart;
@end

@implementation CartTests
- (void)setUp {
    [super setUp];
    self.cart = [Cart new];
}

- (void)testTotalAddsAllPrices {
    [self.cart addPrice:300];
    [self.cart addPrice:200];
    XCTAssertEqual(self.cart.total, 500);
}

- (void)testBadAmountGivesAnError {
    NSError *error = nil;
    XCTAssertFalse([self.cart addText:@"ten" error:&error]);
    XCTAssertEqualObjects(error.domain, @"CartErrorDomain");
}
@end
```

`setUp` runs before each test, and `tearDown` after it. The two equality checks are easy to mix up:

| Check | Compares |
|---|---|
| `XCTAssertEqual(a, b)` | plain values with `==` |
| `XCTAssertEqualObjects(a, b)` | objects with `isEqual:` |
| `XCTAssertNil(x)`, `XCTAssertNotNil(x)` | whether an object exists |
| `XCTAssertTrue(x)` | a condition |
| `XCTAssertThrows(expression)` | that an exception is thrown |

With `XCTAssertEqual` on two strings you compare addresses, and a right result may fail.

### Code that finishes later

A test ends when its method returns, so a completion block would run too late. An **expectation** makes the test wait.

```objectivec
- (void)testLoadsUser {
    XCTestExpectation *done = [self expectationWithDescription:@"loaded"];
    [self.service loadUser:@"7" completion:^(User *user, NSError *error) {
        XCTAssertEqualObjects(user.name, @"Asha");
        [done fulfill];
    }];
    [self waitForExpectationsWithTimeout:2 handler:nil];
}
```

### Replacing slow parts

A test should not need a real server. Let the class receive its helpers through the initializer, with a protocol as type. A test then passes a small object of its own that returns fixed answers. Classes that reach for a global `sharedManager` inside their methods are hard to test, because nothing can be replaced.

Run tests in Xcode, or from a script with `xcodebuild test`, the scheme and a destination.

### The debugger

Xcode uses LLDB. Set a breakpoint by clicking beside a line. When the program stops there, these commands help:

| Command | Effect |
|---|---|
| `po object` | prints an object with its description |
| `p value` | prints a plain value |
| `bt` | shows the chain of calls that led here |
| `n`, `s`, `finish` | next line, step into, run to the end of the method |
| `c` | go on |
| `expr self.count = 5` | runs code, here to change a value |

An **exception breakpoint** is the first thing to set up. Without it, Xcode stops in `main` after an exception, far from the cause. With it, the program stops at the line that threw.

### Reading a crash

- **unrecognized selector sent to instance**: the object has another class than you think, or the method is missing. The message names the real class. `NSNull` points to JSON, and an unrelated class points to memory that was used after it was freed.
- **EXC_BAD_ACCESS**: the program touched memory that is not valid. Look for `unsafe_unretained`, a `nil` block, a wrong `__bridge` cast and C arrays.
- **NSRangeException**: a position outside an array or string.
- **NSInvalidArgumentException**: often `nil` put into a collection.

### Tools that find bugs for you

- The **static analyzer**, `Product > Analyze`, reads your code and reports leaks of C objects and paths that use `nil` wrongly.
- **Address Sanitizer** stops at the exact line that uses freed or foreign memory.
- **Thread Sanitizer** reports data that two threads touch without protection.
- **Zombie Objects** keeps freed objects as markers, so a message to one names its old class.
- **Instruments** measures time, memory and leaks in a running app.

Switch the sanitizers on in the scheme while you test. They make the program slower, so do not ship with them.

### Exercise

A test does `XCTAssertEqual(user.name, @"Asha")`. It passes for a name set in the test and fails for the same name read from a file. Explain it and fix the line.

### Solution

`XCTAssertEqual` uses `==` and so compares two addresses. The literal in the test and the literal in the setup are the same object, so the first case passes. The name from the file is another object with the same text. Write `XCTAssertEqualObjects(user.name, @"Asha")`, which uses `isEqual:`.

### Key points

- Each test method runs on a fresh object after `setUp`.
- Use `XCTAssertEqualObjects` for objects.
- Use an expectation for code that finishes later.
- Set an exception breakpoint in every project.
- Address Sanitizer, Thread Sanitizer and zombies find memory and thread bugs.

### Questions

Question: What is the difference between XCTAssertEqual and XCTAssertEqualObjects?
Answer: `XCTAssertEqual` compares plain values with the equality operator, so for objects it compares addresses. `XCTAssertEqualObjects` calls isEqual and compares the meaning. For strings, numbers in objects and collections you need the second one.

Question: How do you test a method that calls a completion block later?
Answer: Create an expectation, fulfill it inside the block and let the test wait with a timeout. Without the wait, the test method returns before the block runs and passes without checking anything.

Question: An app crashes with EXC_BAD_ACCESS from time to time. How do you search for the cause?
Answer: I run it with Address Sanitizer, which stops at the first use of bad memory and shows where it was freed. For messages to freed objects I turn on zombies. Then I check unsafe_unretained pointers, bridge casts, C buffers and data shared by threads, the last with Thread Sanitizer.

Question: How do you design a class so that it can be tested without a network?
Answer: The class gets its network helper through the initializer, typed as a protocol. The app passes the real one, and the test passes a small object with fixed answers. The class must not fetch a shared global object inside its methods.
