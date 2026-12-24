---
title: Going further
level: intermediate
---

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

### Key points

- The object that acts as delegate often owns the object that has the delegate property.

### Questions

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

### Key points

- The weak reference avoids the cycle, but the object could be freed between two lines of the block.

### Questions

Question: Why do you make a strong reference from the weak one inside the block?
Answer: The weak reference avoids the cycle, but the object could be freed between two lines of the block. The strong local keeps it alive until the block ends, and the check handles the case where it is already gone.
