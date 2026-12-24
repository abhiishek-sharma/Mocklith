---
title: Interview preparation
level: advanced
---

## Tricky questions and short answers
Interviews for Objective-C jobs are mostly about old code: can you read it, find the bug and change it without breaking the rest? Expect questions about memory first, then blocks, threads and the runtime. This lesson collects the cases where people who know the language still answer too fast.

### What is printed?

Read the program and decide on the output before you look.

```objectivec
#import <Foundation/Foundation.h>

@interface Animal : NSObject
- (NSString *)sound;
- (void)speak;
@end
@implementation Animal
- (NSString *)sound { return @"..."; }
- (void)speak { printf("%s\n", [self sound].UTF8String); }
@end

@interface Dog : Animal
@end
@implementation Dog
- (NSString *)sound { return @"woof"; }
- (void)speak {
    [super speak];
    printf("%d\n", [super class] == [Dog class]);
}
@end

int main(void) {
    @autoreleasepool {
        [[Dog new] speak];
        NSArray *list = nil;
        printf("%d\n", list.count == 0);
        printf("%d\n", [list isEqual:nil]);
    }
    return 0;
}
```

Output:
```text
woof
1
1
0
```

- `[super speak]` runs the code of `Animal`, but `self` is still the dog. So `[self sound]` finds the method of `Dog`.
- `[super class]` also returns `Dog`. `super` only changes where the search starts. The method `class` is found in `NSObject`, and it answers for the receiver, which is `self`.
- `list.count == 0` is true for an empty list and for a missing one.
- `[nil isEqual:nil]` is `NO`, because every message to `nil` returns zero.

### Pairs that get mixed up

| Pair | The difference |
|---|---|
| `isKindOfClass:` and `isMemberOfClass:` | the class or a subclass, against exactly this class |
| `#import` and `@class` | full declaration, against only "this name is a class" |
| `copy` and `mutableCopy` | fixed result, against a result that can change |
| `nil` and `NSNull` | no object, against an object that means nothing |
| `strong` and `copy` | shares the object, against its own copy |
| `atomic` and thread safe | one whole read or write, against correct larger steps |
| `removeObject:` and `removeObjectAtIndex:` | all equal items, against one position |
| `@selector` and `IMP` | the name of a method, against its code |

`isMemberOfClass:` often surprises with strings and arrays. Foundation hides many private subclasses behind one public class. Such a family is a **class cluster**. `[@"a" isMemberOfClass:[NSString class]]` is `NO`. Use `isKindOfClass:`.

### Import or forward declaration

If two headers import each other, one of them does not see the types of the other, and the build fails. In a header, write `@class Order;` when you only need a pointer to it, and import the real header in the `.m` file. You must import the full header when you inherit from the class or adopt a protocol. This also makes builds faster.

### Where does it leak?

```objectivec
- (void)start {
    self.timer = [NSTimer scheduledTimerWithTimeInterval:1
                                                  target:self
                                                selector:@selector(tick)
                                                userInfo:nil
                                                 repeats:YES];
}
- (void)dealloc {
    [self.timer invalidate];
}
```

The timer owns its target, and the run loop owns the timer. So the object can never be freed, and `dealloc`, which should stop the timer, never runs. Making the property `weak` does not help, because the run loop still holds the timer. Either stop the timer in a method that is called when the screen goes away, or use the variant with a block that captures `weakSelf`.

### Say it in one breath

Practice short answers to these:

- **What is the run loop?** The loop on a thread that waits for events, timers and touches, handles them one by one, and empties the autorelease pool after each round. The main thread has one that runs by itself.
- **What is a class cluster?** A public class that returns objects of private subclasses which fit the content.
- **What is toll-free bridging?** Some Core Foundation types and Foundation classes have the same layout, so one can be used as the other with a bridge cast.
- **What does `instancetype` do?** It makes the result of a method have the type of the receiver.
- **What does `@synthesize` do?** It names the variable behind a property. The compiler normally does it for you, except when you write all accessors yourself or when the property comes from a protocol.

### Exercise

Explain what is wrong with this getter, and write a version that works with several threads.

```objectivec
- (NSArray *)rows {
    if (!_rows) {
        _rows = [self loadRows];
    }
    return _rows;
}
```

### Solution

Two threads can find `_rows` empty at the same time. Then the rows are loaded twice, and both threads write the variable without protection, which can crash. Put the whole step on a private serial queue:

```objectivec
- (NSArray *)rows {
    __block NSArray *result = nil;
    dispatch_sync(self.queue, ^{
        if (!self->_rows) {
            self->_rows = [self loadRows];
        }
        result = self->_rows;
    });
    return result;
}
```

If only the main thread uses the object, the first version is fine. Say this in the interview, because it shows that you think about how the code is used.

### Key points

- `super` changes where the method search starts, never who receives the message.
- Class clusters make `isMemberOfClass:` useless for Foundation types.
- Use `@class` in headers and import in `.m` files.
- A repeating timer with `self` as target cannot be stopped in `dealloc`.
- Name the threads that use an object before you call it safe or unsafe.

### Questions

Question: What does `[super class]` return inside a method of Dog that inherits from Animal?
Answer: It returns Dog. The receiver of a message to super is still self, and only the search for the method starts in the parent. The method class is implemented in NSObject and returns the class of the receiver.

Question: What is the difference between isKindOfClass and isMemberOfClass?
Answer: `isKindOfClass` is true for the class and all its subclasses. `isMemberOfClass` is true only for exactly that class. Foundation objects often belong to private subclasses, so isMemberOfClass gives surprising answers with strings and arrays.

Question: When do you write @class in a header, and when do you import?
Answer: A forward declaration with `@class` is enough when the header only mentions a pointer to the class. It avoids circular imports and shortens builds. You must import the header if you inherit from the class or adopt a protocol, and in the .m file where you send messages.

Question: Why does a repeating NSTimer keep a closed screen alive?
Answer: The run loop holds the timer, and the timer holds its target strongly. As long as the timer is valid, the screen has an owner. You must call invalidate when the screen disappears, or give the timer a block with a weak reference.

## Longer scenarios with full answers
In the longer part of an interview you get a situation and talk through it. The interviewer wants to hear how you search, not only the final word. A good answer has four parts: what you would check first, the likely causes in order, the fix, and how you make sure that it does not come back.

### Scenario 1: memory grows

*An app shows product pages. After opening and closing twenty of them, it uses much more memory than before.*

1. **Confirm it.** Open one page and close it. Does `dealloc` of the page run? A log line or a breakpoint tells you.
2. **Find the owner.** If it does not run, open the memory graph while the page is closed. It shows which object still holds the page.
3. **Check the usual causes:** a stored block that uses `self` or an instance variable, a delegate declared `strong`, a repeating timer, and an observer block of `NSNotificationCenter`, which the center keeps until you remove it.
4. **If `dealloc` does run,** it is not a leak of the page. Look at caches without a limit, such as a dictionary with images. `NSCache` is better, because it gives memory back when the system needs it.
5. **Keep it fixed.** Write a test that creates the page in an autorelease pool, keeps a `weak` reference, and checks after the pool that the reference is `nil`.

```objectivec
- (void)testPageIsFreed {
    __weak ProductPage *weakPage = nil;
    @autoreleasepool {
        ProductPage *page = [ProductPage new];
        [page load];
        weakPage = page;
    }
    XCTAssertNil(weakPage);
}
```

### Scenario 2: a crash that comes and goes

*Crash reports show "was mutated while being enumerated" in a list of messages. You cannot repeat it.*

The text says that a collection changed during a loop. If the change is not inside the loop itself, it comes from another thread. Look for every place that changes the array. Often a network completion block adds messages on a background queue while the main thread draws the list.

There are two good fixes. Move all changes to the main queue, if the array belongs to the screen. Or protect the array with a serial queue and give out a `copy`. Then run the app with Thread Sanitizer, which reports the unsafe access even when it does not crash. A copy of the array inside the loop alone is not enough, because making the copy also reads the array while another thread changes it.

### Scenario 3: a slow list

*Scrolling is not smooth.*

Measure first with the Time Profiler in Instruments, on a real device and a release build. Look at the main thread. Common causes are reading and decoding images, creating an `NSDateFormatter` for each row, and layout work. Create the formatter once, load and scale images on a background queue, and set them on the main queue. When the image arrives, check that the row still shows the same item, because rows are used again for other data.

### Scenario 4: old code without ARC

*You find a file with `retain`, `release` and `autorelease`. What are the rules, and how do you change it?*

The rules of manual counting are short. You own an object if you got it from a method that starts with `alloc`, `new`, `copy` or `mutableCopy`, or if you sent it `retain`. For every object that you own, you must send one `release` or `autorelease`. You must not release what you do not own. `dealloc` releases the variables and calls `[super dealloc]` at the end.

ARC and manual files can live in one project. The flag `-fno-objc-arc` turns ARC off for one file. To convert a file, add tests, remove the calls, change `NSAutoreleasePool` objects to `@autoreleasepool`, give casts to Core Foundation their bridge words, and look at each property that was `assign` for an object. It normally becomes `weak`.

### Scenario 5: review this method

```objectivec
- (void)save:(NSDictionary *)user {
    NSString *name = user[@"name"];
    NSMutableDictionary *row = @{@"name": name};
    row[@"saved"] = [NSDate date];
    [self.rows addObject:row];
    [[NSNotificationCenter defaultCenter] postNotificationName:@"saved"
                                                        object:nil];
}
```

A strong review names these points:

- `name` can be `nil` or `NSNull`. With `nil`, the literal throws.
- The literal creates an `NSDictionary` that cannot change. The variable has the wrong type, the compiler warns, and the next line crashes. Use `[@{...} mutableCopy]`.
- The method reports nothing when it fails. It should return `BOOL` and fill an `NSError`.
- The notification name is a plain word that can clash. Use a constant with a prefix.
- The notification is delivered on the thread that posts it, so receivers that touch the screen may run on the wrong thread.

### Exercise

You get two minutes for this: *"Our app freezes for a second when the settings page opens."* Write the answer as four short steps.

### Solution

1. Confirm that the main thread is busy: pause the debugger during the freeze and read the call stack, or record it with the Time Profiler.
2. Name the likely causes: reading a file or database, a `dispatch_sync` that waits for a slow queue, or a network call on the main thread.
3. Move that work to a background queue, show the page at once with old or empty values, and come back to the main queue with the result.
4. Measure again on an old device, and watch in later versions whether the freeze returns.

### Key points

- Say what you check first, then the causes in order, then the fix and the prevention.
- A missing `dealloc` means a leak, and growing caches are a different problem.
- "Mutated while being enumerated" without a change in the loop means two threads.
- Measure on a real device with a release build before you change code for speed.
- Know the ownership words `alloc`, `new`, `copy` and `mutableCopy` for old files.

### Questions

Question: How do you prove in a unit test that an object has no retain cycle?
Answer: I create the object inside an autorelease pool, use it, and keep only a weak reference outside. After the pool, the weak reference must be nil. If it is not, something still owns the object.

Question: An image appears in the wrong row while scrolling fast. Why?
Answer: Rows are used again for other items. The image was requested for the old item and arrives after the row was given a new one. When the image comes back, compare the item of the row with the item of the request, or cancel the request when the row is used again.

Question: In code without ARC, which objects must you release?
Answer: Those that you own: objects from methods that begin with alloc, new, copy or mutableCopy, and those that you sent retain. Each needs exactly one release or autorelease. Objects from other methods, such as stringWithFormat, are not yours.

Question: On which thread does a notification handler run?
Answer: On the thread that posted the notification, for observers that were added with a selector. If a background queue posts it, a handler that changes the screen must first go to the main queue. The block variant lets you name an operation queue.

Question: What makes an answer to a debugging scenario strong?
Answer: It starts with a step that confirms the problem and narrows it down, before any fix. Then it lists the likely causes in order with a way to tell them apart. It ends with the fix and with a test or a tool that would catch the problem next time.
