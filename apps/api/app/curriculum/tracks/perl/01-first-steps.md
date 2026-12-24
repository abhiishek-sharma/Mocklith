---
title: First steps
level: basic
---

## Your first script, scalars and strings
Perl is a language for getting work done with text: log files, reports, data in odd formats, and programs that must talk to each other. It is installed on almost every Linux and macOS system, and a lot of important older software is written in it.

A Perl program is a text file, usually with the ending `.pl`. Save this as `hello.pl` and run `perl hello.pl`.

```perl
use strict;
use warnings;

my $name  = "Asha";
my $count = 3;
print "Hello, $name. You have $count tasks.\n";
```

Output:
```text
Hello, Asha. You have 3 tasks.
```

Read it line by line. `use strict` makes Perl refuse variables that you did not declare, so a spelling mistake becomes an error. `use warnings` reports suspicious code, such as adding text that is not a number. Start **every** file with these two lines. `my` declares a variable. Every statement ends with a semicolon, and `\n` is a new line. A `#` starts a comment.

A value such as one number or one text is called a **scalar**, and its variable starts with `$`. A scalar can hold any single value, and it can change from a number to a text.

`perl -v` shows the version. On Linux and macOS, a script can also start with the line `#!/usr/bin/env perl`. After `chmod +x hello.pl` you can run it as `./hello.pl`. `perl -c hello.pl` checks the syntax without running the program.

### Quotes

Double quotes replace variables and understand `\n` and `\t`. Single quotes keep the text as it is. When the text itself has quotes, use `qq{ }` for double and `q{ }` for single.

```perl
use strict;
use warnings;

my $item = "tea";
print 'Price of $item\n', "\n";
print "Price of ${item}s: \$4\n";
print qq{She said "$item"\n};
print "a" . "b" . "-" x 5, "\n";
print <<"END";
Dear customer,
your $item is ready.
END
```

Output:
```text
Price of $item\n
Price of teas: $4
She said "tea"
ab-----
Dear customer,
your tea is ready.
```

`${item}s` uses braces, because `$items` would be another variable. The dot joins texts, and `x` repeats one. The last form is a **heredoc**, which holds all lines up to the word `END`.

### Numbers and text convert by themselves

In Perl the **operator** decides how a value is used. `+` treats both sides as numbers, and `.` treats both as text.

```perl
use strict;
use warnings;

print "10" + 5, "\n";
print "10" . 5, "\n";
print 7 / 2, " ", int(7 / 2), " ", 7 % 3, " ", 2 ** 10, "\n";
printf "%.2f %05d %-6s|\n", 3.14159, 42, "ab";
```

Output:
```text
15
105
3.5 3 1 1024
3.14 00042 ab    |
```

`int` cuts the fraction off. `printf` formats: `%.2f` is a number with two decimals, `%05d` a whole number with five digits, `%-6s` a text in six places from the left. `sprintf` does the same and returns the text.

Because the operator decides, comparison comes in **two sets**. Mixing them up is the most common beginner bug.

| Compare | Numbers | Text |
|---|---|---|
| equal, not equal | `==`, `!=` | `eq`, `ne` |
| less, greater | `<`, `>` | `lt`, `gt` |
| less or equal, greater or equal | `<=`, `>=` | `le`, `ge` |
| order for sorting (-1, 0, 1) | `<=>` | `cmp` |

`"apple" == "pear"` is true, because both texts count as the number 0. With `use warnings` you at least get a message.

### Useful functions for text

| Function | Result |
|---|---|
| `length $s` | number of characters |
| `uc $s`, `lc $s`, `ucfirst $s` | upper case, lower case, first letter upper |
| `index $s, "b"` | position of the first `b`, or -1 |
| `substr $s, 0, 3` | three characters from the start |
| `reverse` | the text backwards, if used as a scalar |
| `join ", ", @list` | one text from a list |

Input from the keyboard arrives with its new line. `my $line = <STDIN>;` reads one line, and `chomp $line;` removes the line end. Forgetting `chomp` makes a comparison fail for no visible reason.

### undef

A variable without a value holds `undef`. Used as a number it is 0, and used as text it is empty, with a warning. `defined $x` tests for it. The operator `//` gives a default: `my $port = $given // 80;`.

### Exercise

Given `my $price = "19.5"` and `my $qty = 3`, print `3 x 19.50 = 58.50`. Then print a line of 16 dashes.

### Solution

```perl
use strict;
use warnings;

my $price = "19.5";
my $qty   = 3;
printf "%d x %.2f = %.2f\n", $qty, $price, $qty * $price;
print "-" x 16, "\n";
```

Output:
```text
3 x 19.50 = 58.50
----------------
```

The text `"19.5"` is used as a number by `*` and by `%.2f`, so no conversion is needed.

### Key points

- Start every file with `use strict` and `use warnings`.
- A scalar holds one value, and the operator decides whether it is used as number or text.
- Use `==` for numbers and `eq` for text.
- `chomp` removes the line end from input.
- `//` gives a default for `undef`.

### Questions

Question: What do use strict and use warnings give you?
Answer: Strict makes you declare variables and forbids some unsafe forms, so a misspelled name stops the program at compile time. Warnings report likely mistakes at run time, such as using undef or text in a calculation. Both belong in every file.

Question: What is the difference between == and eq?
Answer: == compares both sides as numbers, and eq compares them as text. "1.0" == "1" is true, and "1.0" eq "1" is false. Comparing words with == turns them into 0, so different words look equal.

Question: What is the difference between // and || for a default value?
Answer: // uses the default only when the left side is undef. || uses it for every false value, so a valid 0 or empty text would be replaced too.

Question: Why does a comparison with a line read from STDIN fail although the text looks the same?
Answer: The line still ends with the new line character. Call chomp first.

## Arrays, lists and context
An **array** is an ordered collection of scalars. Its name starts with `@`.

```perl
use strict;
use warnings;

my @names = ("Ravi", "Asha");
push @names, "Meera";
unshift @names, "Omar";

print "First: $names[0], last: $names[-1]\n";
print "All: @names\n";
print "Two: @names[1, 2]\n";
my $gone = pop @names;
print "Removed $gone, highest index is $#names\n";
```

Output:
```text
First: Omar, last: Meera
All: Omar Ravi Asha Meera
Two: Ravi Asha
Removed Meera, highest index is 2
```

The symbol shows **what you get**, not what the container is. One element is a single value, so it is `$names[0]`. Several elements are a list, so it is `@names[1, 2]`, called a **slice**. The first index is 0, and `-1` is the last. An index outside the array gives `undef` and no error.

### Change an array

| Function | Effect |
|---|---|
| `push`, `pop` | add or take at the end |
| `unshift`, `shift` | add or take at the start |
| `splice @a, 1, 2` | remove 2 elements from index 1 |
| `splice @a, 1, 0, "x"` | insert at index 1 |
| `reverse @a` | a reversed list |
| `sort @a` | a sorted list, in text order |

`qw(red green blue)` is a short way to write a list of words without quotes and commas. `1 .. 5` is the list from 1 to 5.

### Sorting

`sort` compares as text, so 10 comes before 9. Give it a block for another order. Inside, `$a` and `$b` are the two values to compare.

```perl
use strict;
use warnings;

my @sizes = (10, 9, 100, 1);
print join(" ", sort @sizes), "\n";
print join(" ", sort { $a <=> $b } @sizes), "\n";
print join(" ", sort { $b <=> $a } @sizes), "\n";

my @words = qw(pear fig apple kiwi);
my @sorted = sort { length $a <=> length $b or $a cmp $b } @words;
print "@sorted\n";
```

Output:
```text
1 10 100 9
1 9 10 100
100 10 9 1
fig kiwi pear apple
```

The last sort uses two rules. If the lengths are equal, `<=>` gives 0, which is false, and `or` goes on to the second rule. Do not declare `my $a` or `my $b` in your code, because `sort` needs the global ones.

### Context changes the result

Perl looks at **where** an expression stands. In **list context** an array gives its items. In **scalar context** the same array gives the number of items.

```perl
use strict;
use warnings;

my @items = ("pen", "book", "lamp");

my $count   = @items;
my ($first) = @items;

print "count: $count\n";
print "first: $first\n";
print "in a list: ", scalar(@items), "\n";
print "many\n" if @items > 2;
print "text: " . @items . "\n";
```

Output:
```text
count: 3
first: pen
in a list: 3
many
text: 3
```

Round brackets around the variable on the left ask for a list, so `($first)` takes the first item. Without brackets you ask for one value and get the count. A comparison and the `.` operator also give scalar context. `print` gives list context to its arguments, so there you write `scalar(@items)`.

Many functions follow the same idea. `localtime` gives a list of numbers in list context and a readable text in scalar context. `reverse` turns a list around, or the letters of a text. When a function surprises you, ask first which context it is in.

### map and grep

`grep` keeps the items for which a block is true. `map` builds a new list from the results of a block. In both, `$_` is the current item.

```perl
use strict;
use warnings;
use List::Util qw(sum max first);

my @prices = (12, 40, 7, 25);
my @high   = grep { $_ > 10 } @prices;
my @taxed  = map { $_ * 2 } @high;
print "@high | @taxed\n";
print sum(@prices), " ", max(@prices), " ", first { $_ < 10 } @prices;
print "\n";
```

Output:
```text
12 40 25 | 24 80 50
84 40 7
```

`List::Util` comes with Perl. It also has `min`, `any`, `all`, `none`, `shuffle`, `uniq` and `reduce`. Prefer them to loops that you write again and again.

> `$_` in `map`, `grep` and `for` is not a copy. It **is** the item. `map { s/a/b/; $_ } @list` changes the original list. Use `s/a/b/r`, which returns a new text.

### Exercise

From `my @times = (31, 120, 8, 95, 44)`, print the values above 40, from high to low, joined by a comma, and then how many there are.

### Solution

```perl
use strict;
use warnings;

my @times = (31, 120, 8, 95, 44);
my @slow = sort { $b <=> $a } grep { $_ > 40 } @times;
print join(",", @slow), "\n";
print "count: " . @slow . "\n";
```

Output:
```text
120,95,44
count: 3
```

The line with `@slow` reads from right to left: take the times, keep the high ones, sort them.

### Key points

- `@names` is the array, `$names[0]` one item, and `@names[0, 1]` a slice.
- In scalar context an array gives its size.
- `my ($x) = @list` takes the first item, and `my $x = @list` takes the count.
- `sort` compares as text unless you give a block with `<=>`.
- `map` transforms, `grep` filters, and `$_` is the item itself.

### Questions

Question: Why does one element of the array @names use a dollar sign, as in $names[0]?
Answer: The symbol shows what you get back, not what the container is. One element is a single value, a scalar, so it uses the dollar sign.

Question: What is the difference between my $x = @items and my ($x) = @items?
Answer: Without parentheses the array is used in scalar context, so $x gets the number of items. With parentheses it is a list assignment, so $x gets the first item.

Question: How do you sort numbers, and what goes wrong without a block?
Answer: Use sort { $a <=> $b } @list. The plain sort compares as text, so 10 comes before 9.

Question: What does context mean in Perl?
Answer: An expression is evaluated in the way that its place asks for: a single value or a list. An array gives its count in scalar context and its items in list context, and functions such as localtime and reverse also change their result. scalar() forces scalar context.

## Hashes: looking things up by name
A **hash** stores values under keys. The key is a text, and each key exists once. Use a hash to answer questions such as "what is the port of web?" or "have I seen this word?". Its name starts with `%`.

```perl
use strict;
use warnings;

my %ages = (Ravi => 41, Asha => 30);
$ages{Meera} = 25;
$ages{Ravi}++;

for my $name (sort keys %ages) {
    print "$name is $ages{$name}\n";
}
print "entries: ", scalar(keys %ages), "\n";
```

Output:
```text
Asha is 30
Meera is 25
Ravi is 42
entries: 3
```

`=>` works like a comma and also puts quotes around the word on its left. One value uses `$` and curly braces: `$ages{Asha}`. A simple word as a key needs no quotes there.

The order of a hash is **not fixed**. It can change from one run to the next. Write `sort keys %ages` whenever the order can be seen by a person or a test.

### Exists, defined, delete

```perl
use strict;
use warnings;

my %stock = (pen => 0, book => undef);
for my $item (qw(pen book lamp)) {
    printf "%-5s exists:%s defined:%s true:%s\n", $item,
        exists $stock{$item}  ? "y" : "n",
        defined $stock{$item} ? "y" : "n",
        $stock{$item}         ? "y" : "n";
}
delete $stock{pen};
print join(",", keys %stock), "\n";
```

Output:
```text
pen   exists:y defined:y true:n
book  exists:y defined:n true:n
lamp  exists:n defined:n true:n
book
```

Three questions, three answers. `exists` asks whether the key is there. `defined` asks whether its value is something other than `undef`. A plain test asks whether the value is true, so a stock of 0 counts as false. Choose the one that you mean.

The form `test ? a : b` gives `a` if the test is true and `b` if not.

### Counting and grouping

The most used pattern in Perl is a hash of counters. A missing key counts as 0 for `++`, without a warning.

```perl
use strict;
use warnings;

my @words = qw(red blue red green red blue);
my %count;
$count{$_}++ for @words;

for my $word (sort { $count{$b} <=> $count{$a} or $a cmp $b } keys %count) {
    print "$word $count{$word}\n";
}
```

Output:
```text
red 3
blue 2
green 1
```

The sort compares the **values**, high to low, and uses the word itself when two counts are equal. Without the second rule the order of equal words would be random. `$count{$_}++ for @words` is a loop written after its statement, with `$_` as the item.

### Hash as a set

To remove repeated items and keep the order, remember what you have seen:

```perl
use strict;
use warnings;

my @hosts = qw(web api web log api);
my %seen;
my @unique = grep { !$seen{$_}++ } @hosts;
print "@unique\n";

my %allowed = map { $_ => 1 } qw(web log);
print join(" ", grep { $allowed{$_} } @unique), "\n";
```

Output:
```text
web api log
web log
```

`$seen{$_}++` gives the old value and then adds one. The first time it is false, so `!` makes it true and the item stays. The second part turns a list into a hash with `map`. After that, each lookup is one step, however long the list is.

### More tools

| Expression | Result |
|---|---|
| `keys %h`, `values %h` | all keys, all values, in the same order |
| `my ($k, $v) = each %h` | the next pair |
| `my %copy = %h` | a copy of the first level |
| `my %all = (%defaults, %given)` | merge, and the later one wins |
| `my %by_age = reverse %h` | swap keys and values |
| `my ($x, $y) = @h{qw(a b)}` | a slice: several values at once |
| `if (%h)` | true if the hash is not empty |

The merge is a common way to handle options: defaults first, then what the user gave.

> Do not add keys while you loop over a hash with `each`. Deleting the key that `each` just returned is safe. When in doubt, loop over `keys %h`, which makes the list first.

### Exercise

Given two lists, `qw(tea milk rice)` as wanted and `qw(milk salt tea)` as in stock, print the items that are wanted but missing, and then the items in both, sorted.

### Solution

```perl
use strict;
use warnings;

my @wanted  = qw(tea milk rice);
my %in_stock = map { $_ => 1 } qw(milk salt tea);

print "missing: @{[ grep { !$in_stock{$_} } @wanted ]}\n";
my @both = sort grep { $in_stock{$_} } @wanted;
print "both: @both\n";
```

Output:
```text
missing: rice
both: milk tea
```

One list becomes a hash, and the other is filtered with it. The form `@{[ ... ]}` runs code inside a text. A separate variable, as for `@both`, is easier to read.

### Key points

- A hash maps unique text keys to values and has no fixed order.
- `exists`, `defined` and truth are three different tests.
- `$count{$x}++` counts, and `!$seen{$x}++` finds first occurrences.
- Turn a list into a hash when you look things up often.
- `(%defaults, %given)` merges, and the later value wins.

### Questions

Question: What is the difference between exists and defined for a hash element?
Answer: exists is true if the key is in the hash, even if its value is undef. defined is true only if there is a value other than undef. A missing key makes both false.

Question: How do you remove duplicates from a list and keep the order?
Answer: Use a hash of seen items: my %seen; my @unique = grep { !$seen{$_}++ } @list. The uniq function of List::Util does the same.

Question: A test compares the output of keys %h with a fixed text and sometimes fails. Why?
Answer: The order of a hash is not fixed and can differ between runs. Sort the keys before you print or compare them.

Question: How do you sort a hash by its values?
Answer: Sort the keys and compare their values: sort { $h{$b} <=> $h{$a} } keys %h for high to low. Add a second rule such as or $a cmp $b, so equal values have a stable order.

## Truth, conditions and loops
Perl has no separate type for yes and no. Every scalar is either true or false. These are the only false values: `undef`, the empty text `""`, the number `0` and the text `"0"`. An empty array or hash is also false in a condition. Everything else is true, also `"0.0"`, `"00"` and a text with one space.

### Conditions

```perl
use strict;
use warnings;

my $free = 12;
if ($free < 5) {
    print "critical\n";
}
elsif ($free < 20) {
    print "low\n";
}
else {
    print "fine\n";
}

print "check soon\n" if $free < 20;
print "no alarm\n" unless $free < 5;
my $label = $free > 10 ? "enough" : "short";
print "$label\n";
```

Output:
```text
low
check soon
no alarm
enough
```

Note the spelling `elsif`. The braces are always required. A single statement can have the condition **behind** it. `unless` means "if not". It reads well for one short test and badly with `else` or with several conditions.

### and, or, not

`&&`, `||` and `!` bind tightly. `and`, `or` and `not` mean the same and bind very loosely, even more loosely than `=`.

| Written | Read by Perl as |
|---|---|
| `my $x = $a \|\| $b;` | `my $x = ($a \|\| $b);` |
| `my $x = $a or $b;` | `(my $x = $a) or $b;` |
| `open(...) or die ...` | `(open(...)) or die ...` |

So use `||` and `//` inside expressions, and `or` for "do this or stop". Both sides are evaluated only as far as needed: if the left side of `or` is true, the right side never runs.

### Loops

```perl
use strict;
use warnings;

my @queue = qw(a b c);
for my $i (0 .. $#queue) {
    print "$i=$queue[$i] ";
}
print "\n";

while (my $job = shift @queue) {
    next if $job eq "b";
    print "run $job\n";
}

my $n = 1;
$n *= 2 until $n > 50;
print "$n\n";
```

Output:
```text
0=a 1=b 2=c 
run a
run c
64
```

`for` and `foreach` are the same word in Perl. `$#queue` is the highest index. `next` goes to the next round, and `last` leaves the loop. There is also the three-part form, `for (my $i = 0; $i < 3; $i++) { }`, which you rarely need.

The `while` loop has a trap: it ends when an item is false. A job named `"0"` would stop it. `while (@queue) { my $job = shift @queue; ... }` is safe, because it asks whether the array still has items.

### Labels for nested loops

`last` and `next` work on the innermost loop. Give an outer loop a name to control it from inside.

```perl
use strict;
use warnings;

my @grid = ([4, 9, 2], [7, 0, 5], [1, 3, 8]);
ROW: for my $row (0 .. $#grid) {
    for my $col (0 .. 2) {
        if ($grid[$row][$col] == 0) {
            print "zero at row $row, column $col\n";
            last ROW;
        }
    }
}
```

Output:
```text
zero at row 1, column 1
```

`$grid[$row][$col]` reads one value from a table of rows. The lesson on references explains how such data is built.

### The loop variable is the item

The variable of a `for` loop is another name for the real item, not a copy. Changing it changes the array.

```perl
use strict;
use warnings;

my @prices = (10, 20);
$_ *= 2 for @prices;
print "@prices\n";
```

Output:
```text
20 40
```

This is useful when you mean it. When you do not, copy first: `for my $p (@prices) { my $value = $p; ... }`.

### Exercise

Print the numbers from 1 to 15 in one line. Use `fizz` for multiples of 3, `buzz` for multiples of 5 and `fizzbuzz` for both.

### Solution

```perl
use strict;
use warnings;

my @out = map {
    my $word = ($_ % 3 ? "" : "fizz") . ($_ % 5 ? "" : "buzz");
    $word || $_;
} 1 .. 15;
print "@out\n";
```

Output:
```text
1 2 fizz 4 buzz fizz 7 8 fizz buzz 11 fizz 13 14 fizzbuzz
```

The remainder is 0, which is false, for a multiple. An empty word is false too, so `||` gives the number. Here `||` is right, because an empty text must be replaced.

### Key points

- Only `undef`, `""`, `0`, `"0"` and empty containers are false.
- Use `||` and `//` in expressions, and `or` for control flow such as `or die`.
- `next` and `last` can name a labeled outer loop.
- The variable of `for` is the item itself, so changes go into the array.

### Questions

Question: Which values are false in Perl?
Answer: undef, the empty string, the number 0 and the string "0", and an empty array or hash in a condition. The strings "0.0", "00" and " " are true.

Question: Why should you write open(...) or die and not open ... || die without brackets?
Answer: || binds more tightly than the list of arguments, so it would apply to the last argument, which is true, and die would never run. or binds loosely and applies to the result of open.

Question: What happens to an array if you change the loop variable of a for loop?
Answer: The array changes, because the loop variable is an alias for each element. Copy the value into a new variable if the array must stay the same.

Question: Why can while (my $x = shift @list) stop too early?
Answer: The loop tests the value itself, so an item such as 0 or an empty string ends it. Test the array instead: while (@list), and take the item inside.
