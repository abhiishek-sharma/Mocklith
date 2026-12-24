---
title: In depth
level: advanced
---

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

### Key points

- It changes a method for every caller in the process, so behavior becomes hard to trace and can clash with another library that swizzles the same method.

### Questions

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

### Key points

- Without it, Swift does not know what can be nil and imports the values as implicitly unwrapped optionals, which crash if used while nil.

### Questions

Question: Why should you add nullability to old headers before you use them from Swift?
Answer: Without it, Swift does not know what can be nil and imports the values as implicitly unwrapped optionals, which crash if used while nil. With it, Swift makes callers handle the values that may be missing.
