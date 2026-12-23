---
title: Objective-C
group: languages
summary: Maintain Apple platform code built on message passing and reference counting.
aliases: Objective C, ObjC, Obj-C
---

# Basic

## Messages instead of function calls
Objective-C is C plus objects. You send a message with square brackets: `[name length]` asks `name` for its length. Arguments sit inside the method name, so `[text substringFromIndex:2]` calls `substringFromIndex:`. The method is looked up when the program runs, not when it is compiled. Sending a message to `nil` is allowed. It does nothing and returns zero, `nil` or `NO`. This avoids crashes, but it also hides bugs. If an object was never created, your code keeps going with empty results, so check for `nil` where a value must exist.

```objectivec
#import <Foundation/Foundation.h>

int main(void) {
    @autoreleasepool {
        NSString *name = @"Asha";
        NSString *missing = nil;
        printf("%lu\n", (unsigned long)[name length]);
        printf("%lu\n", (unsigned long)[missing length]);
    }
    return 0;
}
```

Output:
```text
4
0
```

Question: What happens when you send a message to nil, and why can that hide a bug?
Answer: Nothing runs and you get zero, nil or NO. The program does not crash, so a missing object shows up later as an empty or wrong result instead of an error at the real place.

## Properties and the copy attribute
A class has an `@interface`, normally in a `.h` file, that says what others can use, and an `@implementation` in a `.m` file. A `@property` creates an instance variable, a getter and a setter. Its attributes set the rules: `strong` keeps the object alive, `weak` does not, `copy` stores a copy, and `readonly` leaves out the public setter. Use `copy` for `NSString` properties. A caller can pass an `NSMutableString`, which is a kind of `NSString`, and change it later. With `strong`, your object's text would change without its setter being called.

```objectivec
#import <Foundation/Foundation.h>

@interface Person : NSObject
@property (nonatomic, copy) NSString *name;
@end

@implementation Person
@end

int main(void) {
    @autoreleasepool {
        NSMutableString *text = [NSMutableString stringWithString:@"Asha"];
        Person *person = [Person new];
        person.name = text;
        [text appendString:@" changed"];
        printf("%s\n", person.name.UTF8String);
    }
    return 0;
}
```

Output:
```text
Asha
```

Question: Why should a string property be declared copy and not strong?
Answer: The caller may pass a mutable string and change it later. With copy, your object keeps its own unchanged text, while with strong it would see the change.

# Intermediate

## Ownership with automatic reference counting
Every object has a count of strong references. When it reaches zero, the object is freed. Automatic reference counting, ARC, makes the compiler add the retain and release calls for you. It is not a garbage collector, so it cannot free two objects that hold each other strongly. That is a retain cycle, and both stay in memory. Decide who owns whom: a parent holds its child strongly, and the child points back with `weak`. A weak reference becomes `nil` when the object is freed. This is why delegates are normally weak. ARC does not manage Core Foundation objects or `malloc` memory, so you still release those.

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

Question: Why is a delegate property normally weak?
Answer: The object that acts as delegate often owns the object that has the delegate property. If both references were strong they would keep each other alive forever, so the back reference is weak.

## Blocks and captured self
A block is a piece of code that you can pass around and run later, written with `^`. It captures the variables it uses. A normal local variable is captured by value when the block is created, so later changes are not seen unless you mark it `__block`. Objects are captured strongly. If an object stores a block, and that block uses `self`, each keeps the other alive. Capture a weak reference, and inside the block make a strong one so that the object cannot disappear halfway through. A block that is run once and then released, such as one for `dispatch_async`, does not make a lasting cycle.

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

Question: Why do you make a strong reference from the weak one inside the block?
Answer: The weak reference avoids the cycle, but the object could be freed between two lines of the block. The strong local keeps it alive until the block ends, and the check handles the case where it is already gone.

# Advanced

## Dynamic dispatch and swizzling
A message compiles to a call to `objc_msgSend`, which finds the method for a selector in the class, then in its parents, and caches the result. If nothing is found, the object can add a method or forward the message to another object. If it does not, the program raises "unrecognized selector". Because lookup happens at run time, you can also swap two implementations. This is called swizzling. It is used by some tools and test helpers, but it changes behavior for the whole process, and two libraries can swizzle the same method. If the class only inherits the method, swapping changes the parent too, so first try to add the method to the class itself.

```objectivec
#import <objc/runtime.h>

Method original = class_getInstanceMethod([ImageCache class],
                                          @selector(clear));
Method replacement = class_getInstanceMethod([ImageCache class],
                                             @selector(logged_clear));
method_exchangeImplementations(original, replacement);
```

Question: What are the risks of method swizzling in a large app?
Answer: It changes a method for every caller in the process, so behavior becomes hard to trace and can clash with another library that swizzles the same method. If the method is inherited, the parent class can be changed by accident.

## Sharing code with Swift
Many apps mix both languages. Swift sees Objective-C headers through a bridging header or a module, and Objective-C sees Swift through a generated header whose name ends in `-Swift.h`. Add nullability to your headers. Without it, Swift gets implicitly unwrapped optionals, which crash if you use them while they are `nil`. A method that returns `BOOL` and takes an `NSError **` last becomes a throwing function in Swift. The other direction is limited: Objective-C cannot see Swift structs, generic classes or enums with attached values. Nullability is a promise that the compiler only partly checks, so a method marked nonnull that returns `nil` can still break Swift code.

```objectivec
NS_ASSUME_NONNULL_BEGIN

@interface UserStore : NSObject
- (nullable NSString *)nameForIdentifier:(NSString *)identifier;
- (BOOL)saveName:(NSString *)name error:(NSError **)error;
@end

NS_ASSUME_NONNULL_END
```

Question: Why should you add nullability to old headers before you use them from Swift?
Answer: Without it, Swift does not know what can be nil and imports the values as implicitly unwrapped optionals, which crash if used while nil. With it, Swift makes callers handle the values that may be missing.
