---
title: Strings, collections and equality
level: basic
---

## Strings, numbers and enums
Foundation gives you objects for text and numbers. They work together with plain C values, and you often move between the two. Knowing which side you are on prevents most beginner errors.

### Strings do not change

An `NSString` is **immutable**: after it is created, its text never changes. A message such as `uppercaseString` returns a new string. If you want to build text in many steps, use `NSMutableString`, which can grow in place.

```objectivec
#import <Foundation/Foundation.h>

int main(void) {
    @autoreleasepool {
        NSString *line = [NSString stringWithFormat:@"%@ costs %.2f",
                                                    @"Tea", 2.5];
        printf("%s\n", line.UTF8String);

        NSArray<NSString *> *parts = [@"red,green,blue"
            componentsSeparatedByString:@","];
        printf("%lu\n", (unsigned long)parts.count);
        printf("%s\n", [parts componentsJoinedByString:@" "].UTF8String);

        NSMutableString *log = [NSMutableString string];
        for (NSInteger i = 1; i <= 3; i++) {
            [log appendFormat:@"%ld;", (long)i];
        }
        printf("%s\n", log.UTF8String);
        printf("%ld\n", (long)[@"42 apples" integerValue]);
    }
    return 0;
}
```

Output:
```text
Tea costs 2.50
3
red green blue
1;2;3;
42
```

In a format string, `%@` prints any object by asking for its `description`. The other codes are those of C. Never use text from a user as the format itself, as in `NSLog(input)`. If the text contains a `%@`, the program reads arguments that do not exist. Write `NSLog(@"%@", input)`.

Useful messages to know:

| Message | Result |
|---|---|
| `hasPrefix:`, `hasSuffix:` | `YES` if the text starts or ends with it |
| `containsString:` | `YES` if it occurs inside |
| `rangeOfString:` | position and length, with `location` equal to `NSNotFound` if missing |
| `substringWithRange:` | a part of the text |
| `stringByTrimmingCharactersInSet:` | without spaces at both ends, for example |
| `compare:` | the order of two strings |
| `caseInsensitiveCompare:` | the order without regard to case |

`length` counts units of UTF-16, not visible characters. Many emoji and some letters use two or more units. Do not cut a string at a fixed number if the text can come from people. `rangeOfComposedCharacterSequenceAtIndex:` finds a safe border.

### Comparing strings

`a == b` compares two pointers. It asks "is this the same object?" and not "is this the same text?". Two equal literals often are the same object, so `==` seems to work in a test and fails with text from a file. Always use `[a isEqualToString:b]`.

### Numbers as objects

Collections can hold only objects. `NSNumber` wraps a C number in an object. The at sign is a short form: `@5`, `@2.5`, `@YES`, and `@(count + 1)` for an expression. You take the value out with `integerValue`, `doubleValue` or `boolValue`.

```objectivec
NSNumber *flag = @NO;
if (flag) {
    /* This always runs: flag is an object, and the pointer is not nil. */
}
if (flag.boolValue) {
    /* This is the right test. */
}
```

The wrong test above is a classic bug. The same happens with `NSNumber *count = @0`. You also cannot add two `NSNumber` objects with `+`. Take the values out, add them and wrap the result.

For money, a `double` cannot hold values such as 0.1 exactly. Store cents in an integer, or use `NSDecimalNumber`.

### Enums and options

A set of named values is declared with `NS_ENUM`, which also fixes the storage type. If the values can be combined, use `NS_OPTIONS`, where each value is one bit.

```objectivec
typedef NS_ENUM(NSInteger, OrderState) {
    OrderStateNew,
    OrderStatePaid,
    OrderStateSent,
};

typedef NS_OPTIONS(NSUInteger, FileRights) {
    FileRightsNone  = 0,
    FileRightsRead  = 1 << 0,
    FileRightsWrite = 1 << 1,
};

FileRights rights = FileRightsRead | FileRightsWrite;
BOOL canWrite = (rights & FileRightsWrite) != 0;
```

Repeat the name of the type at the start of each value, because all names share one space. In a `switch` over an enum, leave out `default` when you handle every value. The compiler can then warn you when somebody adds a new one.

### Dates and data

`NSDate` is a point in time without a time zone. `NSDateFormatter` turns it into text and back. For fixed formats, such as those of a server, set its locale to `en_US_POSIX`, or settings of the user can change the result. `NSData` holds raw bytes, and `[text dataUsingEncoding:NSUTF8StringEncoding]` turns text into bytes.

### Exercise

Write a function `NSString *initials(NSString *name)` that returns the first letter of each word, in upper case. `initials(@"asha rao")` gives `AR`. You may assume simple Latin letters and single spaces.

### Solution

```objectivec
#import <Foundation/Foundation.h>

static NSString *initials(NSString *name) {
    NSMutableString *result = [NSMutableString string];
    for (NSString *word in [name componentsSeparatedByString:@" "]) {
        if (word.length > 0) {
            [result appendString:[word substringToIndex:1]];
        }
    }
    return result.uppercaseString;
}

int main(void) {
    @autoreleasepool {
        printf("%s\n", initials(@"asha rao").UTF8String);
    }
    return 0;
}
```

Output:
```text
AR
```

The check of `length` matters. `substringToIndex:1` on an empty string throws an exception.

### Key points

- `NSString` never changes, and `NSMutableString` does.
- Compare text with `isEqualToString:`, never with `==`.
- `if (number)` tests the pointer of an `NSNumber`, not its value.
- `length` counts UTF-16 units, not visible characters.
- Never pass text from outside as a format string.

### Questions

Question: Why does comparing two NSString objects with == sometimes seem to work?
Answer: The operator compares addresses. The compiler stores equal literals once, so two of them can be the same object. A string that is built at run time normally has another address, and then the test fails although the text is equal.

Question: What is wrong with `if (settings[@"enabled"])` when the dictionary holds @NO?
Answer: The dictionary returns an NSNumber object, and the condition only checks that the pointer is not nil. So it is true even for @NO. Use `[settings[@"enabled"] boolValue]`, which also gives NO for a missing key.

Question: What is the difference between NS_ENUM and NS_OPTIONS?
Answer: `NS_ENUM` is for values of which exactly one holds at a time. `NS_OPTIONS` is for flags where each value is a separate bit, so that several can be combined with `|` and tested with `&`. Swift also imports them differently, as an enum and as an option set.

## Arrays, dictionaries and sets
Foundation has three main collections. Each has a fixed form and a mutable subclass.

| Type | Holds | Find an item |
|---|---|---|
| `NSArray` | items in order, repeats allowed | by position, or by searching all |
| `NSDictionary` | a value for each key | fast, by key |
| `NSSet` | different items, no order | fast, "is it inside?" |
| `NSOrderedSet` | different items, in order | both |

```objectivec
#import <Foundation/Foundation.h>

int main(void) {
    @autoreleasepool {
        NSArray<NSString *> *words = @[@"pear", @"fig", @"apple", @"fig"];
        NSMutableDictionary<NSString *, NSNumber *> *counts =
            [NSMutableDictionary dictionary];
        for (NSString *word in words) {
            counts[word] = @(counts[word].integerValue + 1);
        }
        NSArray<NSString *> *keys =
            [counts.allKeys sortedArrayUsingSelector:@selector(compare:)];
        for (NSString *key in keys) {
            printf("%s %ld\n", key.UTF8String, (long)counts[key].integerValue);
        }
        printf("%lu\n", (unsigned long)[NSSet setWithArray:words].count);
    }
    return 0;
}
```

Output:
```text
apple 1
fig 2
pear 1
3
```

- `@[...]` makes an array and `@{key: value}` makes a dictionary.
- `counts[word]` reads a value, and an assignment writes it. A missing key gives `nil`, and `integerValue` of `nil` is 0, so counting needs no special first case.
- `for (... in ...)` is **fast enumeration**. It works for all collections.
- The order of a dictionary or set is not defined. Sort the keys when the order matters.

### Element types

`NSArray<NSString *> *` says what the array should hold. These **lightweight generics** exist only for the compiler. It warns about a wrong type in simple cases, and nothing is checked at run time. Data from JSON is the usual place where the real content differs from the declared type, so check it with `isKindOfClass:`.

### The nil problem

A collection cannot hold `nil`. A literal such as `@[first, second]` throws an exception if one of them is `nil`, and so do `addObject:nil` and `setObject:nil forKey:`. An assignment with brackets, `dict[key] = nil`, is different: it removes the key.

If you need a place for "no value", store `[NSNull null]`. JSON parsing does this for `null`. `NSNull` is a real object, so `[value length]` on it fails with an unrecognized selector. This is one of the most common crashes in apps that read data from a server.

An older way to make an array is `[NSArray arrayWithObjects:a, b, c, nil]`. The list ends at the first `nil`. If `b` is `nil`, the array silently holds only `a`.

Reading an array outside its bounds throws `NSRangeException`. `firstObject` and `lastObject` are safe on an empty array and return `nil`.

### Changing while looping

You must not add or remove items of a collection while you loop over it with `for in`. The program stops with "was mutated while being enumerated". Loop over a copy, or collect the changes and apply them afterwards.

```objectivec
for (Order *order in [self.orders copy]) {
    if (order.isClosed) {
        [self.orders removeObject:order];
    }
}
```

For this job, `filterUsingPredicate:` or `removeObjectsAtIndexes:` is faster with long arrays, because each `removeObject:` searches the whole array.

### Sorting, filtering and mapping

You can sort with a selector, with a block that compares two items, or with sort descriptors that name a property. A **block** is a piece of code between `^{` and `}` that you pass as a value. A later lesson covers it in full.

```objectivec
#import <Foundation/Foundation.h>

int main(void) {
    @autoreleasepool {
        NSArray<NSNumber *> *prices = @[@30, @5, @12, @8];
        NSArray<NSNumber *> *sorted = [prices
            sortedArrayUsingComparator:^NSComparisonResult(id a, id b) {
                return [b compare:a];
            }];
        printf("%s\n", [sorted componentsJoinedByString:@" "].UTF8String);

        NSPredicate *cheap = [NSPredicate predicateWithFormat:@"SELF < 10"];
        NSArray *found = [prices filteredArrayUsingPredicate:cheap];
        printf("%s\n", [found componentsJoinedByString:@" "].UTF8String);

        NSMutableArray<NSNumber *> *doubled = [NSMutableArray array];
        for (NSNumber *price in prices) {
            [doubled addObject:@(price.integerValue * 2)];
        }
        printf("%s\n", [doubled componentsJoinedByString:@" "].UTF8String);
    }
    return 0;
}
```

Output:
```text
30 12 8 5
5 8
60 10 24 16
```

There is no built-in map method, so a loop is the normal way. `enumerateObjectsUsingBlock:` also gives the position of each item and lets you stop early by setting `*stop = YES`.

An `NSPredicate` is a small query in text. It is useful for searching and for databases. Pass values as arguments, as in `@"name == %@", name`, and never join user text into the query.

### Copies are shallow

`copy` of a mutable array gives a fixed one, and `mutableCopy` gives one that can change. Both share the items. If an item itself is mutable, a change to it is visible through both arrays.

### Exercise

Write a loop that groups `@[@"ant", @"bee", @"asp", @"bat"]` by first letter into a dictionary of mutable arrays. Print each letter with its words in alphabetical order of the letters.

### Solution

```objectivec
#import <Foundation/Foundation.h>

int main(void) {
    @autoreleasepool {
        NSArray<NSString *> *words = @[@"ant", @"bee", @"asp", @"bat"];
        NSMutableDictionary<NSString *, NSMutableArray<NSString *> *> *groups =
            [NSMutableDictionary dictionary];
        for (NSString *word in words) {
            NSString *letter = [word substringToIndex:1];
            if (!groups[letter]) {
                groups[letter] = [NSMutableArray array];
            }
            [groups[letter] addObject:word];
        }
        for (NSString *letter in [groups.allKeys
                 sortedArrayUsingSelector:@selector(compare:)]) {
            NSString *line = [groups[letter] componentsJoinedByString:@" "];
            printf("%s: %s\n", letter.UTF8String, line.UTF8String);
        }
    }
    return 0;
}
```

Output:
```text
a: ant asp
b: bee bat
```

If you forget to create the array for a new letter, `[nil addObject:word]` does nothing, and the words are lost without an error.

### Key points

- Use an array for order, a dictionary for lookup by key and a set for "is it inside?".
- Collections hold only objects and never `nil`. `NSNull` stands for an empty value.
- Never change a collection while you loop over it.
- Generics are checked by the compiler only, so check data from outside.
- Copies of collections share their items.

### Questions

Question: What happens with `@{@"name": user.name}` when the name is nil?
Answer: The program throws an exception, because a dictionary cannot hold nil. Use a default value, NSNull, or build a mutable dictionary and add the key only when the value exists.

Question: Your app crashes with "unrecognized selector sent to instance" on class NSNull. What is the likely cause?
Answer: JSON from a server contained null for a field, and the parser stored an NSNull object. The code then treated it as a string or a number. Check the class of each value with isKindOfClass before you use it.

Question: How do you remove items from a mutable array while going through it?
Answer: Not inside a normal for-in loop, because that throws an exception. Loop over a copy and remove from the original, go backwards by index, or filter the array with a predicate.

Question: What do lightweight generics such as `NSArray<NSString *>` guarantee at run time?
Answer: Nothing. They help the compiler to warn about wrong types and give Swift better types. An array can still hold any object, for example after a cast or from parsed data.

## Equality, hashing and copying
You often need to know whether two objects mean the same thing, for example two users with the same number. By default, objects are equal only if they are the same object. If you want more, your class must say what equality means. Collections rely on that answer, so a wrong one leads to strange bugs.

### Two kinds of equality

`a == b` compares pointers, which is called **identity**. `[a isEqual:b]` asks the object. `NSObject` implements `isEqual:` as a pointer comparison, and classes such as `NSString`, `NSNumber`, `NSArray` and `NSDate` override it to compare content.

A set and a dictionary find objects in two steps. First they ask for `hash`, a number that leads them to a small group of candidates. Then they call `isEqual:` on those candidates. This gives one strict rule: **if two objects are equal, their hashes must be equal.** The other direction is not needed. Two different objects may have the same hash, and then the search is only slower.

```objectivec
#import <Foundation/Foundation.h>

@interface Sku : NSObject <NSCopying>
@property (nonatomic, copy, readonly) NSString *code;
@property (nonatomic, readonly) NSInteger size;
- (instancetype)initWithCode:(NSString *)code size:(NSInteger)size;
@end

@implementation Sku
- (instancetype)initWithCode:(NSString *)code size:(NSInteger)size {
    self = [super init];
    if (self) {
        _code = [code copy];
        _size = size;
    }
    return self;
}

- (BOOL)isEqual:(id)object {
    if (self == object) return YES;
    if (![object isKindOfClass:[Sku class]]) return NO;
    Sku *other = object;
    return self.size == other.size && [self.code isEqualToString:other.code];
}

- (NSUInteger)hash {
    return self.code.hash ^ (NSUInteger)self.size;
}

- (id)copyWithZone:(NSZone *)zone {
    return self;
}
@end

int main(void) {
    @autoreleasepool {
        Sku *a = [[Sku alloc] initWithCode:@"MUG" size:2];
        Sku *b = [[Sku alloc] initWithCode:@"MUG" size:2];
        printf("%d %d\n", a == b, [a isEqual:b]);

        NSDictionary<Sku *, NSString *> *stock = @{a: @"shelf 4"};
        printf("%s\n", stock[b].UTF8String);
        NSSet *set = [NSSet setWithObjects:a, b, nil];
        printf("%lu\n", (unsigned long)set.count);
    }
    return 0;
}
```

Output:
```text
0 1
shelf 4
1
```

The dictionary finds the value with `b`, although it was stored under `a`. The set keeps only one of them.

### Writing isEqual step by step

1. If both pointers are the same, answer `YES` at once.
2. If the other object is `nil` or has another class, answer `NO`. A message to `nil` returns `NO`, so the class check covers both.
3. Compare the fields that define the meaning. Compare object fields that may be `nil` with care: `[nil isEqual:nil]` is `NO`, so write `(x == y || [x isEqual:y])`.

For `hash`, combine the hashes of the same fields. Never use a field in `hash` that `isEqual:` ignores, because then equal objects could have different hashes. An exclusive or is good enough for most classes.

### Do not change an object inside a set

A set stores an object in the place that its hash gives at that moment. If you later change a field that is part of the hash, the object sits in the wrong place, and the set can no longer find it. So base equality on fields that do not change, such as an identifier. The class above has only `readonly` properties for this reason.

### Copying objects

`copy` calls `copyWithZone:`, which a class gets through the protocol `NSCopying`. If you send `copy` to an object whose class does not have it, the program stops. A dictionary **copies its keys**, which is why `Sku` needs this protocol to be a key. The parameter `zone` is historical, and you ignore it.

An object that can never change may return itself, as above. An object that can change creates a new one:

```objectivec
- (id)copyWithZone:(NSZone *)zone {
    Cart *cart = [[[self class] allocWithZone:zone] init];
    cart.owner = self.owner;
    cart.items = [[NSMutableArray alloc] initWithArray:self.items
                                             copyItems:YES];
    return cart;
}
```

`[self class]` gives a subclass its own type. Decide for each field whether to share it or to copy it. With `copyItems:YES`, each item gets a `copy` message too. That goes one level deeper than a plain copy, but it is not a full deep copy of everything below.

| Message | Result |
|---|---|
| `[array copy]` | a fixed array with the same items |
| `[array mutableCopy]` | an array that can change, with the same items |
| `[mutableString copy]` | a fixed string |
| `[fixedString copy]` | usually the same object |

### Printing your objects

Override `description` to return a short text. It is what `%@` prints, and the debugger uses it too unless you also write `debugDescription`. It costs a minute and saves hours. Do not put passwords or tokens in it, because the text ends in logs.

### Exercise

A class overrides `isEqual:` to compare the field `email`, but does not override `hash`. What goes wrong in an `NSSet`, and why does it sometimes work?

### Solution

The default `hash` comes from the address of the object, so two equal users normally have different hashes. The set looks in the wrong group and never calls `isEqual:`. It then keeps both objects and answers `NO` to `containsObject:`.

By chance the two hashes can lead to the same group, and then the result is right. A bug that appears only sometimes is worse than one that always appears. Return `self.email.hash` from `hash`.

### Key points

- `==` compares pointers and `isEqual:` compares meaning.
- Equal objects must have equal hashes, so override both together.
- Do not change a field that is part of the hash while the object is in a set.
- Dictionary keys are copied, so they need `NSCopying`.
- An immutable object can return itself from `copyWithZone:`.

### Questions

Question: You override isEqual. What else must you override, and why?
Answer: You must override `hash`. Sets and dictionaries first use the hash to find a group of candidates and call isEqual only there. If equal objects have different hashes, they are not found.

Question: Can two objects with the same hash be different?
Answer: Yes. A hash is a number of fixed size, so different objects can share one. The collection then uses isEqual to tell them apart. Many equal hashes make lookups slow but not wrong.

Question: Why must a key of an NSDictionary conform to NSCopying?
Answer: The dictionary stores a copy of the key. Otherwise the caller could change a mutable key after it was added, and its hash would no longer fit its place. An immutable class can return itself, so the copy costs nothing.

Question: Is mutableCopy of an array of dictionaries a deep copy?
Answer: No. It creates a new array, but the dictionaries inside are shared. A change to a mutable dictionary is seen through both arrays. For a deep copy you must copy the items too, level by level.
