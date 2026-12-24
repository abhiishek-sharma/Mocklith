---
title: The basics
level: basic
---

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

### Key points

- Nothing runs and you get zero, nil or NO.

### Questions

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

### Key points

- The caller may pass a mutable string and change it later.

### Questions

Question: Why should a string property be declared copy and not strong?
Answer: The caller may pass a mutable string and change it later. With copy, your object keeps its own unchanged text, while with strong it would see the change.
