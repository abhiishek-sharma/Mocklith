---
title: The basics
level: basic
---

## Scalars, arrays and hashes
Perl marks variables with a symbol that shows what you are asking for. `$name` is a single value, called a scalar. `@names` is an ordered array, and `%ages` is a hash that maps keys to values. When you take one element you ask for a single value, so it is `$names[0]` and `$ages{asha}`, with a `$`. Start every file with `use strict` and `use warnings`. Strict makes you declare variables with `my`, so a spelling mistake becomes an error. Hash order is not fixed, so sort the keys when the order matters.

```perl
use strict;
use warnings;

my @names = ("Ravi", "Asha");
my %ages  = (Ravi => 41, Asha => 30);

push @names, "Meera";
$ages{Meera} = 25;

print "First: $names[0]\n";
for my $name (sort keys %ages) {
    print "$name is $ages{$name}\n";
}
```

Output:
```text
First: Ravi
Asha is 30
Meera is 25
Ravi is 41
```

### Key points

- The symbol shows what you get back, not what the container is.

### Questions

Question: Why does one element of the array @names use a dollar sign, as in $names[0]?
Answer: The symbol shows what you get back, not what the container is. One element is a single value, a scalar, so it uses the dollar sign.

## Context changes the result
Perl decides what an expression returns by looking at where you use it. This is called context. In list context an array gives its items. In scalar context the same array gives the number of items. Putting parentheses around a variable on the left side of `=` asks for a list, and leaving them out asks for a single value. Many built-in functions follow the same idea. This is powerful, but it is also a common source of bugs. When you need a count in a place that wants a list, write `scalar(@items)`.

```perl
use strict;
use warnings;

my @items = ("pen", "book", "lamp");

my $count   = @items;
my ($first) = @items;

print "count: $count\n";
print "first: $first\n";
print "in a list: ", scalar(@items), "\n";
```

Output:
```text
count: 3
first: pen
in a list: 3
```

### Key points

- Without parentheses the array is used in scalar context, so $x gets the number of items.

### Questions

Question: What is the difference between my $x = @items and my ($x) = @items?
Answer: Without parentheses the array is used in scalar context, so $x gets the number of items. With parentheses it is a list assignment, so $x gets the first item.
