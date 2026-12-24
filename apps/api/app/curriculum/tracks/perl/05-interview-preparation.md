---
title: Interview preparation
level: advanced
---

## Perl puzzles and short answers
Perl interviews are often for teams that keep an important older system running, or that work with text and data. Expect questions about context, references and patterns, some code to read, and a small task.

### Answers to have ready

| Topic | The core |
|---|---|
| `$`, `@`, `%` | what you get: one value, a list, pairs |
| context | the place asks for one value or a list |
| `my`, `our`, `local` | private to a block, package variable, temporary value |
| `==`, `eq` | numbers, text |
| `//`, `\|\|` | default for `undef`, default for any false value |
| reference | a scalar that points at data |
| `die`, `eval`, `$@` | raise, catch, the error |
| `use`, `require` | compile time with import, run time without |
| `bless` | ties a reference to a package |
| memory | reference counts, weak references for cycles |

### Puzzle 1: context

```perl
use strict;
use warnings;

my @a = (4, 5, 6);
my $x = @a;
my ($y) = @a;
my $z = $a[-1];
my $last = (4, 5, 7)[-1];
my $copy = () = @a;
print "$x $y $z $last $copy\n";
print "size: " . @a . ", last index: $#a\n";
```

Output:
```text
3 4 6 7 3
size: 3, last index: 2
```

Say for each line which context is used. `() = @a` is a list assignment, and in scalar context such an assignment gives the number of items on its right side.

### Puzzle 2: aliases

```perl
use strict;
use warnings;

my @n = (1, 2, 3);
my @m = map { $_ * 2 } @n;
$_++ for @n;
print "@n | @m\n";

sub bump { $_[0]++; my ($v) = @_; $v += 10; return $v }
my $k = 1;
print bump($k), " $k\n";
```

Output:
```text
2 3 4 | 2 4 6
12 2
```

`$_` in `for` and the items of `@_` are other names for the real values. The copy `$v` is separate.

### Puzzle 3: references

```perl
use strict;
use warnings;

my @row = (0) x 2;
my @grid = (\@row, \@row);
$grid[0][0] = 9;
print "$grid[1][0]\n";

my @better = map { [ (0) x 2 ] } 1 .. 2;
$better[0][0] = 9;
print "$better[1][0]\n";
my @odd = [1, 2, 3];
print scalar(@odd), "\n";
```

Output:
```text
9
0
1
```

Both rows of `@grid` are the same array. The `map` makes a new array each time. `@odd` has one item, a reference, because square brackets always make one.

### Puzzle 4: truth and numbers

```perl
use strict;
use warnings;

for my $v (0, "0", "0.0", "", " ", "00") {
    print "[$v] ", ($v ? "true" : "false"), "\n";
}
print "10" == 10.0 ? "same number\n" : "different\n";
print "10" eq "10.0" ? "same text\n" : "different text\n";
print 0.1 + 0.2 == 0.3 ? "equal\n" : "not equal\n";
```

Output:
```text
[0] false
[0] false
[0.0] true
[] false
[ ] true
[00] true
same number
different text
not equal
```

Fractions are binary, so `0.1 + 0.2` is not exactly `0.3`. Compare with a small tolerance, or calculate money in cents.

### Puzzle 5: patterns

```perl
use strict;
use warnings;

my $s = "aaa bbb";
"xyz" =~ /(y)/;
if ($s =~ /(c+)/) { print "found\n" }
print "\$1 is $1\n";
my ($first) = $s =~ /(\w+?)/;
my @all = $s =~ /(\w)\w/g;
(my $t = $s) =~ s/\w+/x/;
print "$first @all $t\n";
```

Output:
```text
$1 is y
a a b x bbb
```

The failed match left `$1` from the older one. `\w+?` needs only one character. With `/g`, the search goes on behind the last match, so each word gives one pair of letters and the third letter is left over.

### Puzzle 6: the last statement

```perl
use strict;
use warnings;

sub state_of {
    my ($n) = @_;
    if ($n > 5) { "high" } else { "low" }
}
sub nothing { return }
my @list = nothing();
my $one  = nothing();
print state_of(9), " ", scalar(@list), " ", defined $one ? 1 : 0, "\n";
print "a" lt "B" ? "a first\n" : "B first\n";
```

Output:
```text
high 0 0
B first
```

The value of the last statement is returned without `return`. In the last line, upper case letters come before lower case ones in the code table. Compare `lc` of both sides, or `fc` with `use feature 'fc'`, to ignore case.

### Tips for reading code aloud

Name the variables and their kind first. For each assignment, say the context. For each pattern, say in words what it accepts. If you do not know a special variable such as `$;`, say how you would look it up: `perldoc perlvar`, and `perldoc -f split` for a function.

### Exercise

What does `print scalar(my ($p, $q) = (7, 8, 9)), "\n";` print, and why? Then print `$p` and `$q`.

### Solution

```perl
use strict;
use warnings;

print scalar(my ($p, $q) = (7, 8, 9)), "\n";
($p, $q) = ($q, $p);
print "$p $q\n";
```

Output:
```text
3
8 7
```

A list assignment in scalar context counts the items on the **right**. The second line swaps two values without a helper, because the right side is read completely first.

### Key points

- Name the context of each expression when you explain code.
- `$_` and `@_` are aliases, and copies are made with `my`.
- Square brackets make a reference, and round ones only group.
- Never read `$1` after a match that you did not check.

### Questions

Question: What are the most important special variables?
Answer: $_ is the current item, @_ the arguments, $! the last system error, $@ the error from eval, $? the status of the last program, $0 the script name, @ARGV the command line arguments, %ENV the environment and $/ the input line separator.

Question: What is the difference between a list and an array?
Answer: An array is a variable that holds values and can change. A list is a row of values in the code or a result, without a container. An array in scalar context gives its size, while the comma expression (4, 5, 7) in scalar context gives its last value.

Question: How do you swap two variables?
Answer: ($x, $y) = ($y, $x). The right side is evaluated completely before the assignment, so no helper variable is needed.

Question: Why does my @a = [1, 2, 3] have only one element?
Answer: Square brackets create an anonymous array and return one reference to it, so @a holds that single scalar. Use round brackets for a normal array, or keep the reference in a scalar.

## Perl tasks and scenarios with full answers
Longer questions show how you plan and what you protect. Begin with questions of your own: how large is the data, how often does it run, who depends on it?

### Task 1: the ten most frequent words

"Print the most frequent words of a text, without case."

```perl
use strict;
use warnings;

my $text = "The cat saw the dog. The dog, asleep, saw nothing!";
open(my $in, "<", \$text) or die $!;
my %count;
while (my $line = <$in>) {
    $count{ lc $1 }++ while $line =~ /([A-Za-z']+)/g;
}
my @top = sort { $count{$b} <=> $count{$a} or $a cmp $b } keys %count;
splice @top, 3 if @top > 3;
print "$count{$_} $_\n" for @top;
```

Output:
```text
3 the
2 dog
2 saw
```

Say these things aloud: the file is read line by line, so its size does not matter. The hash grows with the number of **different** words. The second sort rule makes the output stable. For languages other than English, decode the input and use `\p{L}` for letters.

### Task 2: join two files

"File A has `id name`, file B has `id amount`. Print the name and the sum of the amounts."

```perl
use strict;
use warnings;

my @names  = ("1 Mina", "2 Omar", "3 Ravi");
my @orders = ("2 40", "1 5", "2 2", "9 7");

my %name = map { split " ", $_, 2 } @names;
my %sum;
for my $line (@orders) {
    my ($id, $amount) = split " ", $line;
    if (!exists $name{$id}) {
        print "unknown id $id\n";
        next;
    }
    $sum{$id} += $amount;
}
printf "%s %d\n", $name{$_}, $sum{$_} // 0 for sort { $a <=> $b } keys %name;
```

Output:
```text
unknown id 9
Mina 5
Omar 42
Ravi 0
```

One pass over each file is enough. The good answer asks what to do with unknown ids and with people who have no orders, and it does not drop them without a word.

### Task 3: check brackets

```perl
use strict;
use warnings;

sub balanced {
    my ($text) = @_;
    my %pair = (")" => "(", "]" => "[", "}" => "{");
    my @open;
    for my $c ($text =~ /[()\[\]{}]/g) {
        if (!$pair{$c}) { push @open, $c }
        elsif (!@open || pop(@open) ne $pair{$c}) { return 0 }
    }
    return @open ? 0 : 1;
}
print join(" ", map { balanced($_) } "f(a[0])", "(]", "((", ""), "\n";
```

Output:
```text
1 0 0 1
```

An array works as a stack. The last line of the subroutine is easy to forget: brackets that were never closed.

### Scenario 1: a 15-year-old script nobody dares to touch

"It has 4,000 lines, no strict, global variables, and it makes the invoices."

Do not rewrite it. First make it safe to change. Put it in version control, and note the Perl version and the modules. Collect real inputs, run them, and store the outputs. Those are your first tests: after every change, the output must be the same. Then add `use warnings` and read the log, and add `use strict` file by file, declaring variables. Move one part at a time into a subroutine with arguments, and then into a module with its own tests. Fix dangerous things early: two-argument `open`, SQL text with variables, shell commands with variables. Deliver often in small steps. Rewriting in another language is a business question, and the tests that you now have make it possible.

### Scenario 2: memory grows every day

"A worker that handles messages is killed after a week."

Find out whether memory grows with the number of messages. Look for hashes that only grow, such as a cache without a limit or `%seen` in a long-running loop. Look for cycles: parent and child objects, or a closure that uses the object which stores it. `Devel::Cycle` finds cycles, and `Devel::Size` measures data. Fix with `weaken`, with a limit on the cache, or by ending the worker after a fixed number of messages and letting the supervisor start a new one. The last one is a common safety net, but it is not the cure.

### Scenario 3: two copies run at the same time

"The job runs every five minutes. Sometimes it takes seven."

```perl
use strict;
use warnings;
use Fcntl qw(:flock);

open(my $lock, ">", "/tmp/import-job.lock") or die "lock file: $!";
if (!flock($lock, LOCK_EX | LOCK_NB)) {
    warn "still running, skipping this time\n";
    exit 0;
}
import_everything();
```

`flock` asks the system for a lock, and `LOCK_NB` means "do not wait". The system removes the lock when the program ends, even after a crash. A file that you create and delete yourself does not have this property and stays behind. Also add an alarm if the job is skipped several times in a row.

### Scenario 4: letters are broken in the export

Ask where the bytes come from and where they go. Check each border: the database driver's setting, the files with `:encoding(UTF-8)`, `binmode(STDOUT)`, and the program that reads the result. Print `length` of a known word. Four for "café" means decoded text, and five means raw bytes. Two strange signs for one letter mean that something was encoded twice. Repair the border, and never "fix" the text with a list of replacements.

### Exercise

You get IP addresses, one per line, and must print those that occur more than once, in the order of their first repeat. Write it in a few lines.

### Solution

```perl
use strict;
use warnings;

my %seen;
my @ips = qw(10.0.0.1 10.0.0.2 10.0.0.1 10.0.0.3 10.0.0.2 10.0.0.1);
print "$_\n" for grep { ++$seen{$_} == 2 } @ips;
```

Output:
```text
10.0.0.1
10.0.0.2
```

The counter reaches 2 exactly once for each address, so each is printed once. With `> 1`, the first address would appear twice.

### Key points

- Say how the memory of your solution grows with the data.
- Ask about unknown ids, empty input and repeated items.
- Protect old code with stored outputs before you change it.
- Use `flock` against two copies, and decode and encode at the borders.

### Questions

Question: How would you bring use strict into a large old script?
Answer: First record outputs for real inputs, so you can compare. Then turn on warnings, then strict in small scopes or one file at a time, and declare variables with my or our. Run the comparison after each step, and move code into tested modules as you go.

Question: How do you make sure that a cron job does not run twice at the same time?
Answer: Open a lock file and take an exclusive flock without waiting. If that fails, another copy is running, so end. The operating system frees the lock when the process ends, so a crash leaves nothing behind.

Question: Why would a team still choose Perl for new work?
Answer: It is present on most servers, very strong with text and patterns, stable over many years, and CPAN covers most needs. It is a good choice for glue code and data work, or when the team already has a large Perl system. For a new product with a new team, the hiring market and libraries of other languages may weigh more.

Question: What do you check first when you review Perl code?
Answer: strict and warnings, three-argument open with error checks, no variables inside SQL or shell text, matches that are tested before captures are used, hash order that is not relied on, and tests for the change.
