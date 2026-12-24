---
title: The runtime, threads and Swift
level: advanced
---

## Dynamic dispatch, forwarding and observation
Objective-C keeps a lot of information about classes while the program runs. The part that uses it is a C library called the **runtime**. It explains message sending, and it makes some unusual tools possible.

### What a message becomes

The compiler turns `[cart add:5]` into a call of the C function `objc_msgSend(cart, @selector(add:), 5)`. This function does the following:

1. If the receiver is `nil`, it returns zero.
2. It reads the class of the object. Every object starts with a pointer to its class, called `isa`.
3. It looks for the selector in the cache of that class.
4. If it is not in the cache, it searches the method list of the class, then those of the parents, and stores what it found in the cache.
5. It jumps to the code of the method, called the **implementation** or `IMP`.

A method is a C function with two hidden first arguments: `self` and `_cmd`, the selector. Class methods work in the same way, because a class is itself an object. Its class is the **metaclass**, which holds the class methods.

With the cache, a message costs only a little more than a C call. In an inner loop that runs millions of times, a plain C function can still pay off.

### When no method is found

The runtime gives the object three chances before it stops the program:

1. `resolveInstanceMethod:` may add a method now.
2. `forwardingTargetForSelector:` may name another object that should get the message.
3. `methodSignatureForSelector:` and `forwardInvocation:` get the whole message as an object and can do anything with it.

If none of them helps, `doesNotRecognizeSelector:` raises the exception that you know. Forwarding is used for stand-in objects that pass everything on to another one.

```objectivec
#import <Foundation/Foundation.h>

@interface Printer : NSObject
- (void)print:(NSString *)text;
@end
@implementation Printer
- (void)print:(NSString *)text { printf("%s\n", text.UTF8String); }
@end

@interface Office : NSObject
@property (nonatomic, strong) Printer *printer;
@end
@implementation Office
- (id)forwardingTargetForSelector:(SEL)selector {
    if ([self.printer respondsToSelector:selector]) return self.printer;
    return [super forwardingTargetForSelector:selector];
}
@end

int main(void) {
    @autoreleasepool {
        Office *office = [Office new];
        office.printer = [Printer new];
        [(id)office print:@"report"];
        printf("%d\n", [office respondsToSelector:@selector(print:)]);
    }
    return 0;
}
```

Output:
```text
report
0
```

The office has no `print:`, yet the message works. `respondsToSelector:` still says no, because it asks only for real methods. A complete stand-in overrides that too.

### Swizzling

Because the link from selector to code is a table, you can change it. **Swizzling** swaps the implementations of two methods.

```objectivec
#import <objc/runtime.h>

Method original = class_getInstanceMethod([ImageCache class],
                                          @selector(clear));
Method replacement = class_getInstanceMethod([ImageCache class],
                                             @selector(logged_clear));
method_exchangeImplementations(original, replacement);
```

After this, a message `clear` runs the code of `logged_clear`. Inside it, `[self logged_clear]` runs the old code. It looks like an endless loop, but the names are swapped.

Measuring tools and test helpers use this. In normal code it is dangerous. It changes the behavior for the whole process, two libraries can swizzle the same method, and a new system version can break it. If the class only inherits the method, the swap changes the parent for all its subclasses. So first try to add the method to the class with `class_addMethod`. Do it only once, inside `dispatch_once`, and early.

### Load and initialize

`+load` runs when the class is loaded, before `main`. It slows down the start of the app, and other classes may not be ready. `+initialize` runs before the first message to the class. If a subclass does not have its own, the method of the parent can run again for it, so check `if (self == [MyClass class])`. Prefer to do setup when it is first needed.

### Access by name

**Key-value coding**, or KVC, reads and writes properties by a text name: `[person valueForKey:@"name"]`. A path such as `@"address.city"` works with `valueForKeyPath:`. A wrong name raises an exception at run time, and the compiler cannot warn you. For an array, `valueForKey:` returns an array with that value from each item, and `@"@sum.price"` adds up.

**Key-value observing**, or KVO, tells you when a property changes:

```objectivec
static void *PlayerContext = &PlayerContext;

[self.player addObserver:self
              forKeyPath:@"rate"
                 options:NSKeyValueObservingOptionNew
                 context:PlayerContext];
```

The observer gets `observeValueForKeyPath:ofObject:change:context:`. Compare the context with your own and pass other calls to `super`. Remove the observer when you no longer need it. KVO works by creating a hidden subclass with a new setter, so a direct write to the variable is not noticed.

| Tool | One sender to | Good for |
|---|---|---|
| delegate | one receiver | questions and answers |
| block | one receiver | the result of one action |
| `NSNotificationCenter` | many receivers | events that many parts care about |
| KVO | many receivers | changes of a property |

### Key points

- A message compiles to `objc_msgSend`, which looks in a cache, the class and its parents.
- An unknown selector passes three forwarding steps before the exception.
- Swizzling changes a method for the whole process.
- KVC uses names as text, so mistakes appear at run time.
- KVO notices changes through the setter only.

### Questions

Question: What are the risks of method swizzling in a large app?
Answer: It changes a method for every caller in the process, so behavior becomes hard to trace and can clash with another library that swizzles the same method. If the method is inherited, the parent class can be changed by accident.

Question: What happens step by step when an object gets a message that it does not know?
Answer: The lookup in the class and all parents fails. Then the runtime calls resolveInstanceMethod, which can add the method, then forwardingTargetForSelector, which can name another receiver, and then forwardInvocation with the complete message. If nobody handles it, doesNotRecognizeSelector raises an exception.

Question: Why does KVO not fire when I write the instance variable directly?
Answer: KVO replaces the setter in a hidden subclass, and the notification is sent from there. A direct write to the variable never calls the setter. Use the property, or call willChangeValueForKey and didChangeValueForKey around the write.

Question: When would you choose a notification over a delegate?
Answer: When several unrelated parts need to know about an event, such as a user who logged out. A delegate is one receiver with a fixed protocol, and it can return answers. Notifications are loose, so it is harder to see who reacts.

## Concurrency with Grand Central Dispatch
An app must answer to touches at once. If the main thread waits for a file or a network, the screen freezes. **Grand Central Dispatch**, or GCD, lets you move work away. You do not create threads. You put blocks into **queues**, and the system runs them on a pool of threads.

### Queues

A **serial** queue runs one block at a time, in order. A **concurrent** queue starts blocks in order but lets several run at the same time.

| Queue | Kind | Use |
|---|---|---|
| `dispatch_get_main_queue()` | serial | everything that touches the screen |
| `dispatch_get_global_queue(...)` | concurrent | general background work |
| `dispatch_queue_create("name", DISPATCH_QUEUE_SERIAL)` | serial | protecting data |

`dispatch_async` puts a block into a queue and returns at once. `dispatch_sync` waits until the block has run. The most common pattern goes to the background and comes back:

```objectivec
dispatch_queue_t background =
    dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0);
dispatch_async(background, ^{
    NSArray *rows = [self parseFile:path];
    dispatch_async(dispatch_get_main_queue(), ^{
        self.rows = rows;
        [self.tableView reloadData];
    });
});
```

The first argument of the global queue is a **quality of service**. It tells the system how urgent the work is, from user interactive down to background.

### Protecting shared data

If two threads change one `NSMutableArray` at the same time, the program can crash or lose items. A serial queue solves this: let every access go through it, and only one can happen at a time.

```objectivec
#import <Foundation/Foundation.h>

@interface SafeCounter : NSObject
- (void)increment;
- (NSInteger)value;
@end

@implementation SafeCounter {
    dispatch_queue_t _queue;
    NSInteger _value;
}
- (instancetype)init {
    self = [super init];
    if (self) {
        _queue = dispatch_queue_create("counter", DISPATCH_QUEUE_SERIAL);
    }
    return self;
}
- (void)increment {
    dispatch_sync(_queue, ^{ self->_value += 1; });
}
- (NSInteger)value {
    __block NSInteger result = 0;
    dispatch_sync(_queue, ^{ result = self->_value; });
    return result;
}
@end

int main(void) {
    @autoreleasepool {
        SafeCounter *counter = [SafeCounter new];
        dispatch_apply(1000,
                       dispatch_get_global_queue(QOS_CLASS_DEFAULT, 0),
                       ^(size_t i) { [counter increment]; });
        printf("%ld\n", (long)counter.value);
    }
    return 0;
}
```

Output:
```text
1000
```

`dispatch_apply` runs the block 1000 times, on several threads, and returns when all are done. Without the queue the result could be lower, because `+= 1` is a read, an addition and a write.

Other tools for the same job:

- `@synchronized (object) { ... }` is a simple lock. It is easy to write and slower than others.
- `NSLock` and `os_unfair_lock` are locks that you take and give back.
- A concurrent queue with `dispatch_barrier_async` for writes and `dispatch_sync` for reads lets many read at once, while a write runs alone. Use your own queue for this, because barriers do not work on the global queues.

### Deadlock

Never call `dispatch_sync` on the queue that you are already running on, if it is serial. The outer block waits for the inner one, and the inner one waits for its turn behind the outer one. Neither ever continues. The best known form is `dispatch_sync(dispatch_get_main_queue(), ...)` on the main thread. In the class above, a method that calls `value` from inside a block on `_queue` would hang in the same way.

### Waiting for several tasks

A **group** counts tasks and tells you when all have ended:

```objectivec
dispatch_group_t group = dispatch_group_create();
for (NSURL *url in urls) {
    dispatch_group_enter(group);
    [self load:url completion:^(NSData *data) {
        dispatch_group_leave(group);
    }];
}
dispatch_group_notify(group, dispatch_get_main_queue(), ^{
    [self showAll];
});
```

Each `enter` needs exactly one `leave`, also when an error occurs. A missing `leave` means that the last block never runs.

### One time only

`dispatch_once` runs a block once in the life of the program, even if many threads arrive together. It is the standard way to create a shared object:

```objectivec
+ (instancetype)sharedCache {
    static Cache *cache = nil;
    static dispatch_once_t token;
    dispatch_once(&token, ^{
        cache = [[self alloc] init];
    });
    return cache;
}
```

Use shared objects with care. They hide dependencies and make tests harder.

### Operations

`NSOperationQueue` is built on top of GCD. It works with objects, `NSOperation`, that can be cancelled, can depend on each other and can be limited with `maxConcurrentOperationCount`. Choose it when you need these features. Choose GCD for simple moves between queues. Cancelling only sets a flag, so your operation must check `isCancelled` itself.

### Key points

- Touch the user interface only on the main queue.
- `dispatch_async` returns at once, and `dispatch_sync` waits.
- `dispatch_sync` on the current serial queue is a deadlock.
- A serial queue around every access makes shared data safe.
- `dispatch_once` creates a shared object safely.

### Questions

Question: What happens when you call dispatch_sync on the main queue from the main thread?
Answer: The program hangs. The main thread waits for the block, and the block waits for the main thread to become free. This is a deadlock, and it happens with every serial queue that you are already running on.

Question: What is the difference between a serial and a concurrent queue?
Answer: A serial queue runs one block at a time, so blocks never overlap. A concurrent queue starts blocks in order but can run several at once, so they may finish in any order and must not share unprotected data.

Question: When would you use NSOperationQueue and not GCD?
Answer: When tasks depend on each other, must be cancelled, or when only a certain number may run at once. Operations are objects with a state. For a simple hop to the background and back, GCD is shorter.

Question: How do you run code after three network requests have all finished?
Answer: I use a dispatch group. I enter before each request, leave in each completion block on every path, and put the last step into dispatch_group_notify on the main queue.

## Sharing code with Swift
Swift is Apple's newer language, and most teams with Objective-C code also have Swift code. Both can live in one app. You can move a project class by class, without a big rewrite, if you know how each side sees the other.

### The two directions

- **Swift sees Objective-C** through the **bridging header** in an app, or through a module in a framework. You import the headers there, and the classes appear in Swift.
- **Objective-C sees Swift** through a generated header. Its name is the product name plus `-Swift.h`. You import it in `.m` files. In a header, write `@class Cart;` to avoid that two headers need each other.

Swift offers to Objective-C only what the older language can express. The class must inherit from `NSObject` in most cases, and the member needs `@objc`, or `@objcMembers` on the class.

| Swift feature | Visible in Objective-C |
|---|---|
| class that inherits from `NSObject` | yes |
| `@objc` method, property, protocol | yes |
| enum with an `Int` raw value and `@objc` | yes |
| struct | no |
| enum with attached values | no |
| generic class, tuple, top-level function | no |

### Nullability

In Objective-C every object pointer may be `nil`. Swift makes a difference between `String` and `String?`. So your headers should say which one is meant.

```objectivec
NS_ASSUME_NONNULL_BEGIN

@interface UserStore : NSObject
- (nullable NSString *)nameForIdentifier:(NSString *)identifier;
- (BOOL)saveName:(NSString *)name error:(NSError **)error;
@end

NS_ASSUME_NONNULL_END
```

Everything between the two macros counts as never `nil`, unless it is marked `nullable`. Without any marks, Swift gets **implicitly unwrapped optionals**, written `String!`. They look normal and crash when the value is `nil`.

Nullability is a promise and not a check. If a method that is marked as nonnull returns `nil`, Swift trusts it, and the program can fail in strange places. Read the code before you add the marks.

### How names change

Swift rewrites names to fit its style, so the class above looks like this:

```swift
let store = UserStore()
let name = store.name(forIdentifier: "7")
try store.saveName("Asha")
```

- The method with `BOOL` and `NSError **` became a function that throws. You use `try`, and `NO` turns into a thrown error.
- `nameForIdentifier:` became `name(forIdentifier:)`.
- `NSString`, `NSArray` and `NSDictionary` appear as `String`, `Array` and `Dictionary`. Element types from lightweight generics are kept. Without them, Swift gets `[Any]`.

You can choose another name with `NS_SWIFT_NAME(...)`. `NS_REFINED_FOR_SWIFT` hides the method behind two underscores, so you can write a better Swift version on top.

Other marks that help: `NS_ENUM` becomes a Swift enum, `NS_OPTIONS` an option set, and `NS_NOESCAPE` tells Swift that a block does not outlive the call. A completion handler as last argument lets Swift call the method with `await`.

### Dynamic features

Swift often calls methods directly and not through a message. Tools that depend on messages, such as swizzling and KVO, then do not work with a pure Swift property. Mark it `@objc dynamic` when Objective-C code must observe it.

### Moving step by step

1. Write tests for the class that you want to move, against its public behavior.
2. Add nullability and element types to its header. This finds unclear spots, and Swift callers profit at once.
3. Move classes with few dependents on Swift types first, such as models and helpers.
4. Keep the Objective-C name with `@objc(OldName)` if saved data or other code uses the name.
5. Move in small steps, and ship between them.

An Objective-C class cannot inherit from a Swift class, so convert subclasses before their parents. If much Objective-C code still uses a model, making it a Swift struct is not possible yet.

> `NSCoding` stores the class name in the saved file. If a class is renamed or moved to a Swift module, old files can no longer be read, unless you keep the name or map it.

### Exercise

A header has `- (NSArray *)allNames;` without any marks. State which type Swift sees, what can go wrong, and write a better declaration for a method that never returns `nil`.

### Solution

Swift sees `[Any]!`. The caller must cast every item, and a `nil` result crashes at the first use. This is better:

```objectivec
- (NSArray<NSString *> *)allNames;  /* inside NS_ASSUME_NONNULL_BEGIN */
```

Now Swift sees `[String]`, and no cast is needed.

### Key points

- A bridging header shows Objective-C to Swift, and `-Swift.h` shows Swift to Objective-C.
- Structs, enums with values and generic classes stay invisible to Objective-C.
- Mark nullability, or Swift gets values that can crash.
- A `BOOL` method with an `NSError **` becomes a throwing function.
- Convert subclasses before their parent classes.

### Questions

Question: Why should you add nullability to old headers before you use them from Swift?
Answer: Without it, Swift does not know what can be nil and imports the values as implicitly unwrapped optionals, which crash if used while nil. With it, Swift makes callers handle the values that may be missing.

Question: Why can your Objective-C file not see a Swift struct?
Answer: The Objective-C runtime has no concept for Swift structs, so the generated header leaves them out. The code needs a class that inherits from NSObject, or a small wrapper class with `@objc` members around the struct.

Question: How does Swift import a method that returns BOOL and takes an NSError pointer?
Answer: It becomes a function without a return value that can throw. When the method returns NO, Swift throws the error that it filled in. That is one more reason to follow the rule that only the return value signals failure.

Question: How would you plan the move of a large Objective-C app to Swift?
Answer: I would not rewrite it at once. I write new features in Swift, add nullability to the headers, and convert classes one by one, starting with those that few others depend on and that have tests. Subclasses go before their parents, and I ship after each step.

## Project: a task store that saves to disk
In this lesson you build a small but complete piece of an app: a store for tasks. It can add tasks, mark them as done, list the open ones, and save and load everything as JSON. It uses most topics of the course: classes, properties, collections, errors and tests. An interviewer may give you the same task with an hour of time, so notice the order of the steps: first the interface, then the rules, then the disk, then the damaged input.

### Step 1: decide the face of the class

Start with what others need, and write the header first.

```objectivec
/* Task.h */
#import <Foundation/Foundation.h>
NS_ASSUME_NONNULL_BEGIN

@interface Task : NSObject
@property (nonatomic, copy, readonly) NSString *title;
@property (nonatomic, readonly, getter=isDone) BOOL done;
- (instancetype)initWithTitle:(NSString *)title
                         done:(BOOL)done NS_DESIGNATED_INITIALIZER;
- (instancetype)init NS_UNAVAILABLE;
@end

@interface TaskStore : NSObject
@property (nonatomic, readonly) NSArray<Task *> *openTasks;
- (BOOL)addTitle:(NSString *)title error:(NSError **)error;
- (BOOL)finishTitle:(NSString *)title;
- (nullable NSData *)exportJSON:(NSError **)error;
- (BOOL)importJSON:(NSData *)data error:(NSError **)error;
@end

NS_ASSUME_NONNULL_END
```

A `Task` never changes. To finish one, the store replaces it with a new object. Nobody can then change a task behind the back of the store. The array of tasks is not visible at all, only a computed list.

The methods report failure in two ways. `addTitle:error:` can fail for reasons that a person should read, so it has an error. `finishTitle:` fails only when the title is unknown, so a `BOOL` is enough. Do not add an error object where nobody could use its content.

### Step 2: the program

For a quick trial, the whole code fits into one file. The JSON part follows below.

```objectivec
#import <Foundation/Foundation.h>

@interface Task : NSObject
@property (nonatomic, copy, readonly) NSString *title;
@property (nonatomic, readonly, getter=isDone) BOOL done;
- (instancetype)initWithTitle:(NSString *)title done:(BOOL)done;
@end

@implementation Task
- (instancetype)initWithTitle:(NSString *)title done:(BOOL)done {
    self = [super init];
    if (self) {
        _title = [title copy];
        _done = done;
    }
    return self;
}
@end

@interface TaskStore : NSObject
@property (nonatomic, readonly) NSArray<Task *> *openTasks;
- (BOOL)addTitle:(NSString *)title error:(NSError **)error;
- (BOOL)finishTitle:(NSString *)title;
@end

@implementation TaskStore {
    NSMutableArray<Task *> *_tasks;
}
- (instancetype)init {
    self = [super init];
    if (self) _tasks = [NSMutableArray array];
    return self;
}
- (NSUInteger)indexOfTitle:(NSString *)title {
    return [_tasks indexOfObjectPassingTest:
        ^BOOL(Task *task, NSUInteger index, BOOL *stop) {
            return [task.title isEqualToString:title];
        }];
}
- (BOOL)addTitle:(NSString *)title error:(NSError **)error {
    if (title.length > 0 && [self indexOfTitle:title] == NSNotFound) {
        [_tasks addObject:[[Task alloc] initWithTitle:title done:NO]];
        return YES;
    }
    if (error) {
        *error = [NSError errorWithDomain:@"TaskStore" code:1 userInfo:nil];
    }
    return NO;
}
- (BOOL)finishTitle:(NSString *)title {
    NSUInteger index = [self indexOfTitle:title];
    if (index == NSNotFound) return NO;
    _tasks[index] = [[Task alloc] initWithTitle:title done:YES];
    return YES;
}
- (NSArray<Task *> *)openTasks {
    NSMutableArray<Task *> *open = [NSMutableArray array];
    for (Task *task in _tasks) {
        if (!task.isDone) [open addObject:task];
    }
    return [open copy];
}
@end

int main(void) {
    @autoreleasepool {
        TaskStore *store = [TaskStore new];
        [store addTitle:@"Write tests" error:NULL];
        [store addTitle:@"Ship" error:NULL];
        printf("%d\n", [store addTitle:@"Ship" error:NULL]);
        [store finishTitle:@"Write tests"];
        for (Task *task in store.openTasks) {
            printf("%s\n", task.title.UTF8String);
        }
    }
    return 0;
}
```

Output:
```text
0
Ship
```

`indexOfObjectPassingTest:` runs the block for each item until it answers `YES`. It returns `NSNotFound` if none fits. The second "Ship" is refused, so `addTitle:error:` returns `NO`.

The store compares titles with `isEqualToString:`, because two equal texts can be different objects. `openTasks` returns a copy that cannot change. If it returned the internal mutable array, a caller could remove tasks without the store knowing. The search goes through all tasks, which is fine for hundreds. For many thousands, add a dictionary from title to task.

### Step 3: save

JSON can hold dictionaries, arrays, strings, numbers and null, but not your own classes. So turn each task into a dictionary first.

```objectivec
- (NSData *)exportJSON:(NSError **)error {
    NSMutableArray *rows = [NSMutableArray array];
    for (Task *task in _tasks) {
        [rows addObject:@{@"title": task.title, @"done": @(task.isDone)}];
    }
    return [NSJSONSerialization dataWithJSONObject:rows options:0
                                             error:error];
}
```

The error pointer of the caller is passed on, and a failure gives `nil`. Write the data with `writeToURL:options:error:` and the option `NSDataWritingAtomic`. It writes a new file and then swaps it in, so a crash cannot leave half a file.

### Step 4: load, and trust nothing

A file can be old, damaged or edited by hand. Check every type before you use it, and build a new array first. Only when all rows are good does the store change.

```objectivec
- (BOOL)importJSON:(NSData *)data error:(NSError **)error {
    id rows = [NSJSONSerialization JSONObjectWithData:data options:0
                                                error:error];
    if (!rows) return NO;
    NSMutableArray<Task *> *loaded = [NSMutableArray array];
    BOOL valid = [rows isKindOfClass:[NSArray class]];
    for (id row in valid ? rows : @[]) {
        id title = [row isKindOfClass:[NSDictionary class]]
                       ? row[@"title"] : nil;
        if (![title isKindOfClass:[NSString class]]) {
            valid = NO;
            break;
        }
        id done = row[@"done"];
        BOOL isDone = [done isKindOfClass:[NSNumber class]]
                          && [done boolValue];
        [loaded addObject:[[Task alloc] initWithTitle:title done:isDone]];
    }
    if (!valid) {
        if (error) {
            *error = [NSError errorWithDomain:@"TaskStore" code:2
                                     userInfo:nil];
        }
        return NO;
    }
    _tasks = loaded;
    return YES;
}
```

### Step 5: test the round trip

```objectivec
- (void)testExportAndImportKeepTheTasks {
    TaskStore *first = [TaskStore new];
    XCTAssertTrue([first addTitle:@"Ship" error:NULL]);
    NSData *data = [first exportJSON:NULL];
    TaskStore *second = [TaskStore new];
    XCTAssertTrue([second importJSON:data error:NULL]);
    XCTAssertEqualObjects(second.openTasks.firstObject.title, @"Ship");
}

- (void)testBadDataLeavesTheStoreUnchanged {
    TaskStore *store = [TaskStore new];
    [store addTitle:@"Ship" error:NULL];
    NSData *bad = [@"[{\"title\": 5}]" dataUsingEncoding:NSUTF8StringEncoding];
    NSError *error = nil;
    XCTAssertFalse([store importJSON:bad error:&error]);
    XCTAssertEqual(error.code, 2);
    XCTAssertEqual(store.openTasks.count, 1);
}
```

### Exercise

Two threads may call `addTitle:error:` at the same time. Describe how to make the store safe, and name the danger if `finishTitle:` calls another public method.

### Solution

Give the store a private serial queue and run the body of every public method inside `dispatch_sync` on it. Then the search and the change happen as one step.

If one public method calls another one from inside the queue, it calls `dispatch_sync` on the queue that it is already on. That is a deadlock. So the shared work belongs into private methods without the queue, such as `indexOfTitle:`, and only public methods enter the queue.

### Key points

- Write the header first and show as little as possible.
- Objects that never change are easier to share.
- Check the class of every value that comes from JSON.
- Build the new state completely, then replace the old one.
- Test the round trip and the damaged input.

### Questions

Question: Why does the store replace a finished task and not change it?
Answer: The task is immutable, so any code that holds it can rely on its values. The store stays the only place where the state changes. It also makes sharing between threads simpler, because reading an immutable object needs no lock.

Question: How do you read JSON safely in Objective-C?
Answer: I check the result for nil, then the class of the top object and of every value with isKindOfClass, because null arrives as NSNull and numbers can stand where text was expected. I build new objects from the checked values and report an error if something does not fit.

Question: What does the option NSDataWritingAtomic protect against?
Answer: The data is written to a temporary file that then replaces the old one. If the app stops in the middle, the old file is still complete. Without it, a crash can leave a file that is cut off.
