---
title: Perl
group: languages
summary: Process text and glue systems together with regular expressions and CPAN modules.
aliases: Perl 5, Perl5, CPAN
---

# Basic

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

Question: What is the difference between my $x = @items and my ($x) = @items?
Answer: Without parentheses the array is used in scalar context, so $x gets the number of items. With parentheses it is a list assignment, so $x gets the first item.

# Intermediate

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

Question: Why must you check that a match succeeded before you read $1 or a named capture?
Answer: A failed match does not clear the capture variables. They still hold values from an earlier successful match, so you would use old data without any error.

# Advanced

## Packages, bless and objects
Perl builds objects from three parts you already know. A package holds the functions, which become methods. A reference, usually to a hash, holds the data. `bless` connects the reference to the package, so a method call on it finds the right functions. The object arrives as the first argument of each method. Inheritance is a list of parent packages, normally set with `use parent`. Nothing stops outside code from reading the hash directly, so privacy is only a habit. Many teams use the CPAN modules Moo or Moose to get declared attributes and checks, and recent Perl versions also add built-in class syntax.

```perl
use strict;
use warnings;

package Counter {
    sub new {
        my ($class, %args) = @_;
        return bless { count => $args{start} // 0 }, $class;
    }

    sub add {
        my ($self, $n) = @_;
        $self->{count} += $n;
        return $self->{count};
    }
}

my $counter = Counter->new(start => 10);
print $counter->add(5), "\n";
print ref($counter), "\n";
```

Output:
```text
15
Counter
```

Question: What does bless do, and what does it not give you?
Answer: It marks a reference as belonging to a package, so method calls look up functions there. It gives no privacy and no declared fields, so code outside can still reach into the data.

## Memory leaks and weak references
Perl frees memory by counting references. When the last strong reference to a value goes away, the value is freed at once and its `DESTROY` method runs. This makes cleanup predictable, but it cannot free a cycle. If a parent points at a child and the child points back, both counts stay above zero until the program ends. Short scripts never notice. Long-running workers grow until they are restarted. Use `weaken` on the back pointer so it does not count. A weak reference becomes undefined when its target is freed, so check it before use.

```perl
use strict;
use warnings;
use Scalar::Util qw(weaken);

package Node {
    sub new { my ($class, $name) = @_; return bless { name => $name }, $class }
    sub DESTROY { my $self = shift; print "freed $self->{name}\n" }
}

{
    my $parent = Node->new("parent");
    my $child  = Node->new("child");
    $parent->{child} = $child;
    $child->{parent} = $parent;
    weaken($child->{parent});
}
print "after the block\n";
```

Output:
```text
freed parent
freed child
after the block
```

Question: Why does a Perl worker leak memory when a parent and a child point at each other, and how do you fix it?
Answer: Perl frees a value only when its reference count reaches zero, and a cycle keeps both counts above zero. Weaken one direction, usually the child's pointer to the parent, so it is not counted.
