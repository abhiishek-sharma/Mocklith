---
title: In depth
level: advanced
---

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

### Key points

- It marks a reference as belonging to a package, so method calls look up functions there.

### Questions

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

### Key points

- Perl frees a value only when its reference count reaches zero, and a cycle keeps both counts above zero.

### Questions

Question: Why does a Perl worker leak memory when a parent and a child point at each other, and how do you fix it?
Answer: Perl frees a value only when its reference count reaches zero, and a cycle keeps both counts above zero. Weaken one direction, usually the child's pointer to the parent, so it is not counted.
