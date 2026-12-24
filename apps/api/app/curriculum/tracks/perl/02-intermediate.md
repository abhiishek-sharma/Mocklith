---
title: Going further
level: intermediate
---

## References build nested data
An array or a hash can hold only scalars, so it cannot hold another array directly. It holds a reference instead, which is a scalar that points at the other data. `[ ]` makes a reference to a new array and `{ }` makes a reference to a new hash. You follow a reference with an arrow, and `@$ref` or `$ref->@*` gives the whole array. Copying a reference does not copy the data, so two variables can change the same list. Also, reading a deep path creates the missing middle levels. This is called autovivification.

```perl
use strict;
use warnings;

my %order = (
    customer => "Asha",
    items    => [ { name => "pen", qty => 2 }, { name => "book", qty => 1 } ],
);

my $same = $order{items};
push @$same, { name => "lamp", qty => 3 };

print scalar(@{ $order{items} }), "\n";
print $order{items}[2]{name}, "\n";
```

Output:
```text
3
lamp
```

### Key points

- Copying a reference copies only the pointer, not the array.

### Questions

Question: You copy an array reference to a new variable and push an item through it. Why does the original structure change too?
Answer: Copying a reference copies only the pointer, not the array. Both variables lead to the same array, so a change through one is visible through the other.

## Regular expressions with named captures
Regular expressions are part of Perl's syntax. `=~` tests a string against a pattern, and `s///` replaces text. Parentheses capture parts of the match into `$1`, `$2` and so on. Named captures such as `(?<level>\w+)` store them in the hash `%+`, which is easier to read. The `x` flag lets you add spaces and comments to a long pattern. Always check that the match succeeded before you use the captures, because after a failed match they still hold values from the last successful one.

```perl
use strict;
use warnings;

my @lines = ("ERROR disk full", "no level here!", "INFO started");

for my $line (@lines) {
    if ($line =~ /^(?<level>[A-Z]+) \s (?<text>.+)$/x) {
        print "$+{level}: $+{text}\n";
    }
    else {
        print "skipped\n";
    }
}
```

Output:
```text
ERROR: disk full
skipped
INFO: started
```

### Key points

- A failed match does not clear the capture variables.

### Questions

Question: Why must you check that a match succeeded before you read $1 or a named capture?
Answer: A failed match does not clear the capture variables. They still hold values from an earlier successful match, so you would use old data without any error.
