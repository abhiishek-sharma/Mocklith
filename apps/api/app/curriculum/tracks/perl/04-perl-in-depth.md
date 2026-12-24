---
title: Objects, safe programs and a project
level: advanced
---

## Objects, memory and weak references
Perl builds objects from three parts that you already know. A **package** holds the functions, which become methods. A **reference**, usually to a hash, holds the data. `bless` connects the reference to the package.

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
        return $self;
    }

    sub count { return $_[0]{count} }
}

my $counter = Counter->new(start => 10);
$counter->add(5)->add(1);
print $counter->count, "\n";
print ref($counter), "\n";
```

Output:
```text
16
Counter
```

`Counter->new(...)` calls the subroutine `new` in the package and passes the name `"Counter"` as the first argument. `$counter->add(5)` finds the package through the blessing and passes the object itself first, so `$self` is not a keyword, only a habit. `add` returns `$self`, so calls can be chained. `count` is an **accessor**, a method that reads a field. Nothing stops outside code from reading the hash directly, so use accessors and treat the hash as private.

### Inheritance

`use parent` names the parent class. A method that is missing in a class is searched in its parents. `SUPER::` calls the version of the parent.

```perl
use strict;
use warnings;

package Shape {
    sub new { my ($class, %a) = @_; return bless {%a}, $class }
    sub area { die ref(shift) . " must define area\n" }
    sub text { my $self = shift; return ref($self) . " " . $self->area }
}
package Square {
    our @ISA = ("Shape");
    sub area { return $_[0]{side} ** 2 }
}
package Tile {
    our @ISA = ("Square");
    sub text { my $self = shift; return $self->SUPER::text() . " ($self->{color})" }
}

print Square->new(side => 3)->text, "\n";
print Tile->new(side => 2, color => "red")->text, "\n";
print Tile->can("area") ? "can\n" : "cannot\n";
eval { Shape->new->text; 1 } or print "error: $@";
```

Output:
```text
Square 9
Tile 4 (red)
can
error: Shape must define area
```

In separate files, write `use parent "Shape";`, which loads the file and sets `@ISA`, the list of parents. The example has all classes in one file, so it sets `@ISA` itself. `isa` and `can` ask an object about its classes and methods.

### Less writing

Many teams use the CPAN module **Moo**. It declares fields with checks and writes `new` and the accessors for you. **Moose** is larger, and **roles** let several classes share behavior without a common parent.

```perl
package Account;
use Moo;
use Types::Standard qw(Str Num);

has owner   => (is => "ro", isa => Str, required => 1);
has balance => (is => "rwp", isa => Num, default => 0);

sub deposit {
    my ($self, $amount) = @_;
    die "amount must be positive\n" if $amount <= 0;
    $self->_set_balance($self->balance + $amount);
}
1;
```

`ro` means read only. `rwp` means that only the class itself writes, through `_set_balance`. Perl 5.38 also added a built-in `class` syntax with `field` and `method`. It is still marked as experimental, so learn to read it, and check your version before you use it.

### Memory

Perl counts how many references lead to a value. When the last strong one goes away, the value is freed **at once**, and its `DESTROY` method runs. So a file handle in a `my` variable closes itself at the end of the block. Counting cannot free a **cycle**. If a parent points at a child and the child points back, both counts stay above zero until the program ends. Short scripts never notice. Workers that run for weeks grow until they are restarted. `weaken` makes the back pointer not count.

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

Without the `weaken` line, "after the block" comes first, and the two are freed only when the program ends. A weak reference becomes `undef` when its target is freed, so check it before use. A closure that uses the object which stores it makes a cycle too.

### Exercise

Write a class `Stack` with `push_item`, `pop_item` and `size`. `pop_item` on an empty stack dies with `empty`. Store the data in an array reference inside the object.

### Solution

```perl
use strict;
use warnings;

package Stack {
    sub new { return bless { items => [] }, shift }
    sub size { return scalar @{ $_[0]{items} } }
    sub push_item {
        my ($self, @new) = @_;
        push @{ $self->{items} }, @new;
        return $self;
    }
    sub pop_item {
        my ($self) = @_;
        die "empty\n" unless $self->size;
        return pop @{ $self->{items} };
    }
}

my $stack = Stack->new->push_item("a", "b");
print $stack->pop_item, $stack->pop_item, " size ", $stack->size, "\n";
eval { $stack->pop_item; 1 } or print "error: $@";
```

Output:
```text
ba size 0
error: empty
```

The names `push` and `pop` would work as methods too, but they look like the built-in functions and confuse readers.

### Key points

- `bless` ties a reference to a package, and `->` passes the object as the first argument.
- `use parent` sets the parents, and `SUPER::` calls the parent's method.
- Moo writes constructors and accessors, and adds checks.
- Reference counting frees values at once but not cycles, so `weaken` the back pointer.

### Questions

Question: What does bless do, and what does it not give you?
Answer: It marks a reference as belonging to a package, so method calls look up functions there. It gives no privacy and no declared fields, so code outside can still reach into the data.

Question: Why does a Perl worker leak memory when a parent and a child point at each other, and how do you fix it?
Answer: Perl frees a value only when its reference count reaches zero, and a cycle keeps both counts above zero. Weaken one direction, usually the child's pointer to the parent, so it is not counted.

Question: How does Perl find the method for $object->name?
Answer: It takes the package that the reference was blessed into and looks for the subroutine there. If it is missing, Perl searches the packages in @ISA, then a method named AUTOLOAD, and at last it dies with "Can't locate object method".

Question: When would you choose Moo over plain bless?
Answer: For classes with several fields. Moo gives declared attributes, required fields, type checks, defaults, read-only access and roles with little code. For one tiny class without dependencies, plain bless is enough.

## Running programs, databases and safety
Perl often sits between other systems. It starts programs, reads their answers and stores results in a database. All three are places where bad input can do harm.

### Start a program

| Form | What you get |
|---|---|
| `system("tar", "-czf", $file, $dir)` | runs and waits, output goes to the screen |
| `` my $text = `date` `` or `qx(date)` | the output as text, through a shell |
| `open(my $p, "-\|", "ls", $dir)` | the output line by line, without a shell |
| `exec(...)` | replaces your program and never comes back |

Give `system` a **list**. Each item reaches the program as one argument, with no shell in between. With one long text, a shell reads it first. If `$dir` is `x; rm -rf ~`, the shell runs a second command. This is **command injection**.

```perl
use strict;
use warnings;

my $name = "two words; echo oops";
open(my $pipe, "-|", $^X, "-e", 'print "got <$_>\n" for @ARGV', $name)
    or die "cannot start: $!";
print while <$pipe>;
close($pipe) or die "failed with status ", $? >> 8, "\n";

system($^X, "-e", "exit 3");
print "exit code ", $? >> 8, "\n";
```

Output:
```text
got <two words; echo oops>
exit code 3
```

`$^X` is the path of the running Perl, so the example works everywhere. The dangerous text arrived as one harmless argument. After a program ends, `$?` holds its status. The exit code is in the upper part, so shift with `>> 8`. `system` returns 0 for success, which is the opposite of most Perl functions: write `system(...) == 0 or die`.

### Databases with DBI

`DBI` gives one set of methods for all databases, and a driver such as `DBD::SQLite` or `DBD::Pg` does the talking.

```perl
use strict;
use warnings;
use DBI;

my $db = DBI->connect("dbi:SQLite:dbname=shop.db", "", "",
    { RaiseError => 1, AutoCommit => 1, sqlite_unicode => 1 });

my $city = "Pune";
my $rows = $db->selectall_arrayref(
    "SELECT name, qty FROM item WHERE city = ? AND qty < ?",
    { Slice => {} }, $city, 5);
print "$_->{name}: $_->{qty}\n" for @$rows;

$db->begin_work;
if (eval {
    my $take = $db->prepare("UPDATE item SET qty = qty - ? WHERE name = ?");
    $take->execute(@$_) for [1, "pen"], [2, "book"];
    $db->commit;
    1;
}) { print "saved\n" }
else {
    my $error = $@;
    $db->rollback;
    die $error;
}
```

- `RaiseError` turns every database error into `die`, so you cannot miss one.
- `?` is a **placeholder**. The value is sent apart from the SQL text, so it can never change the meaning of the query. Never put variables into the SQL text yourself. That is **SQL injection**.
- `{ Slice => {} }` asks for one hash per row.
- `begin_work`, `commit` and `rollback` make a **transaction**: all changes happen, or none.
- `prepare` once and `execute` many times is faster for repeated statements.

A placeholder stands for a value only. For a column name that comes from a user, look it up in a fixed list of allowed names.

### Check what comes in

Decide what is allowed, and refuse the rest. A test such as `/\A[a-z0-9_-]{1,30}\z/` is better than removing the signs that you think are dangerous. The switch `-T` turns on **taint mode**. Perl then marks everything from outside as dirty and refuses to use it in commands or file names until a capture from a pattern has cleaned it.

```perl
use strict;
use warnings;

for my $input ("report-7", "../etc/passwd", "a\n") {
    (my $shown = $input) =~ s/\n/\\n/;
    if ($input =~ /\A([a-z0-9_-]{1,30})\z/) {
        print "$shown: read data/$1.txt\n";
    }
    else {
        print "$shown: refused\n";
    }
}
```

Output:
```text
report-7: read data/report-7.txt
../etc/passwd: refused
a\n: refused
```

With `$` in place of `\z`, the third input would pass, because `$` allows a new line at the end.

### More rules

- Take passwords and keys from the environment (`$ENV{DB_PASSWORD}`) or a secret store, not from the source.
- Encode text for the place where it goes: HTML pages need `<` as `&lt;`, and template systems do that for you.
- `rand` is not for secrets. Use a module such as `Crypt::URandom`.
- Store passwords only as slow hashes, for example with Argon2 or bcrypt modules.
- `Storable` files from strangers can run code when they are loaded. Exchange JSON instead.

### Exercise

A script has the line ``my $out = `grep $word $file`;``, and both variables come from a web form. Say what can go wrong, and write a safe version.

### Solution

```perl
use strict;
use warnings;

my $word = "tea";
my $text = "green tea\ncoffee\ntea pot\n";
open(my $in, "<", \$text) or die "cannot open: $!";
print grep { index($_, $word) >= 0 } <$in>;
```

Output:
```text
green tea
tea pot
```

A `$file` such as `x; mail thief < secrets` would run a second command, and a `$word` that starts with `-` would be read as an option. Perl can search by itself, so no program is needed. If you must call `grep`, use the list form with `--` before the word: `open(my $p, "-|", "grep", "-F", "--", $word, $file)`. The file name still needs a check against a fixed folder.

### Key points

- Use the list form of `system` and `open` with `-|`, so no shell reads your data.
- The exit code is `$? >> 8`, and `system` returns 0 for success.
- In DBI, use `RaiseError`, placeholders and transactions.
- Allow what is known to be good, and anchor patterns with `\A` and `\z`.

### Questions

Question: What is wrong with system("rm -r $dir")?
Answer: The text goes through a shell, so spaces and signs such as a semicolon in $dir can delete other things or run other commands. Use system("rm", "-r", "--", $dir), or better File::Path's remove_tree, and check the value first.

Question: How do placeholders prevent SQL injection?
Answer: The SQL text with question marks and the values are handed over separately, so a value is never read as SQL. Quotes or keywords in the value stay plain data.

Question: What is taint mode?
Answer: With the switch -T, Perl tracks data from outside and dies when it is used in a risky operation such as running a command. You clean a value by capturing the allowed part with a pattern. It helps to find forgotten checks, but the pattern must still be strict.

Question: system returned 256. What does that mean?
Answer: The program ended with exit code 1. The status holds the code in the upper byte, so 256 >> 8 is 1. The lower bits tell whether a signal ended it.

## One-liners and speed
Perl is a strong tool on the command line, without any file. These switches do most of the work.

| Switch | Effect |
|---|---|
| `-e 'code'` | run this code |
| `-n` | run the code for each input line, in `$_` |
| `-p` | like `-n`, and print `$_` afterwards |
| `-l` | remove line ends on input and add them on output |
| `-a` | split each line into `@F` at white space |
| `-F:` | split at another sign, together with `-a` |
| `-i.bak` | change the files in place and keep a copy |
| `-MModule` | load a module |

```bash
printf 'web 200 12\napi 500 90\nweb 500 40\n' > /tmp/hits.txt
perl -ne 'print if / 500 /' /tmp/hits.txt
perl -lane '$s += $F[2]; END { print "total $s" }' /tmp/hits.txt
perl -lane '$n{$F[0]}++; END { print "$_ $n{$_}" for sort keys %n }' /tmp/hits.txt
perl -pe 's/web/www/' /tmp/hits.txt
rm /tmp/hits.txt
```

Output:
```text
api 500 90
web 500 40
total 142
api 1
web 2
www 200 12
api 500 90
www 500 40
```

`END { }` runs once after the last line. To change many files, write `perl -i.bak -pe 's/old/new/g' *.conf`, and compare with the copies before you delete them. Put the code in single quotes, so that the shell does not touch the `$` signs. When a one-liner grows past one screen line, make it a script, because nobody can review it otherwise.

### Measure before you change

Guessing which line is slow is usually wrong. The core module `Benchmark` compares two pieces of code, and the CPAN module `Devel::NYTProf` shows how long each line of a program takes:

```bash
perl -d:NYTProf report.pl big.log
nytprofhtml
```

### What makes Perl slow, and what helps

| Slow | Better |
|---|---|
| searching a list again and again with `grep` | a hash with the values as keys |
| reading a whole file into an array | `while (my $line = <$fh>)` |
| `sort` with a heavy calculation in the block | calculate each sort key once |
| many small `print` calls to an unbuffered handle | normal buffering, or join first |
| one database query per item | one query for all items |
| capturing brackets that nobody uses | `(?:...)` |

A sort block runs very often, about n times log n. If it does something heavy, compute the keys first. The usual form is read from the bottom to the top: `map`, `sort`, `map`.

```perl
use strict;
use warnings;

my @files = ("log-10.txt", "log-9.txt", "log-100.txt");
my @sorted =
    map  { $_->[0] }
    sort { $a->[1] <=> $b->[1] }
    map  { [ $_, /(\d+)/ ] } @files;
print "@sorted\n";
```

Output:
```text
log-9.txt log-10.txt log-100.txt
```

The lower `map` makes pairs of name and number, the sort compares the numbers, and the upper `map` takes the names back. The pattern ran three times and not once per comparison.

### Remember results

If a function always gives the same answer for the same input, store the answers. The core module `Memoize` does this without a change in the function.

```perl
use strict;
use warnings;
use Memoize;

my $calls = 0;
sub ways {
    my ($n) = @_;
    $calls++;
    return $n < 2 ? 1 : ways($n - 1) + ways($n - 2);
}
memoize("ways");
print ways(30), " with $calls calls\n";
```

Output:
```text
1346269 with 31 calls
```

Without `memoize`, this needs more than two million calls. Do not use it for functions with side effects or with answers that change.

### Work in parallel

`fork` makes a copy of the running program. The copy, called the child, has its own memory. This fits work that waits or uses several processor cores. The child must end with `exit`, and the parent must call `waitpid`, or finished children stay in the process list. In practice, use the CPAN module `Parallel::ForkManager`, which limits how many run at once. Children cannot change variables of the parent, so they return results through files, pipes or a database. For thousands of open connections, an **event loop** such as `Mojo::IOLoop` or `IO::Async` is the better choice. Perl's own threads copy all data for each thread, and their use is discouraged.

### Exercise

Write a one-liner that prints the three longest lines of `notes.txt`, the longest first, each with its length.

### Solution

```bash
printf 'aa\na\naaaa\naaa\n' > /tmp/notes.txt
perl -lne 'push @l, $_;
  END { print length, " $_" for (sort { length $b <=> length $a } @l)[0..2] }
' /tmp/notes.txt
rm /tmp/notes.txt
```

Output:
```text
4 aaaa
3 aaa
2 aa
```

`(list)[0..2]` takes a slice of a list. All lines stay in memory, which is fine for a note file. For a huge file, keep only the best three while you read.

### Key points

- `-n` loops over lines, `-p` also prints them, `-a` splits, and `-i` edits files in place.
- Profile with `Devel::NYTProf` before you change code.
- Use a hash for lookups, and calculate sort keys once.
- `fork` gives separate memory, and an event loop fits many open connections.

### Questions

Question: What do the switches -n, -p and -i do?
Answer: -n runs the code for each input line. -p does the same and prints the line after the code. -i writes the output back into the file, and a suffix such as .bak keeps the original.

Question: What is the map, sort, map pattern for?
Answer: It sorts by a key that is expensive to compute. The first map stores each item with its key, sort compares the stored keys, and the last map returns the items. The key is computed once per item and not in every comparison.

Question: A Perl script is slow. How do you go on?
Answer: Measure with Devel::NYTProf on realistic data and look at the lines with the most time. Typical fixes are a hash in place of repeated searches, reading line by line, and fewer database calls. Then measure again.

Question: What is the difference between fork and threads in Perl?
Answer: fork creates a separate process whose memory is shared by the system until one side writes, so it is light and safe. Perl's threads copy all data for each new thread, use much memory and are discouraged.

## Project: a report from web logs
You will build a small command line tool, `hits`. It reads web server logs and prints, for each path, the number of requests, the errors and the slowest time. It uses options, patterns, nested data, a module and tests.

### The plan

One line of the log looks like this:

```text
2026-03-14T10:02:11 GET /cart 500 120ms
```

Two jobs are independent of files and options, so they go into a module: `parse_line` turns a line into a hash, and `summarize` collects many of them. The script reads options and files and prints. This split makes the first two easy to test.

### Step 1: understand a line

```perl
use strict;
use warnings;

my $LINE = qr{
    ^ (?<time>\S+) \s+
    (?<method>[A-Z]+) \s+
    (?<path>/[^\s?]*) (?:\?\S*)? \s+     # the query is dropped
    (?<status>\d{3}) \s+
    (?<ms>\d+)ms \s* $
}x;

sub parse_line {
    my ($line) = @_;
    return unless $line =~ $LINE;
    return {%+};
}

for my $line ("2026-03-14T10:02:11 GET /cart?id=7 500 120ms", "broken") {
    my $hit = parse_line($line);
    print $hit ? "$hit->{path} $hit->{status} $hit->{ms}\n" : "no match\n";
}
```

Output:
```text
/cart 500 120
no match
```

`{%+}` copies the named captures into a new hash. The copy is needed, because `%+` changes with the next match. The part after `?` is dropped, or every search text would become a path of its own.

### Step 2: collect

```perl
use strict;
use warnings;

sub add_hit {
    my ($sum, $hit) = @_;
    my $row = $sum->{ $hit->{path} } //= { hits => 0, errors => 0, max => 0 };
    $row->{hits}++;
    $row->{errors}++ if $hit->{status} >= 500;
    $row->{max} = $hit->{ms} if $hit->{ms} > $row->{max};
    return $sum;
}

my %sum;
add_hit(\%sum, $_) for (
    { path => "/cart", status => 200, ms => 30 },
    { path => "/cart", status => 500, ms => 120 },
    { path => "/", status => 200, ms => 5 },
);
for my $path (sort keys %sum) {
    my $row = $sum{$path};
    print "$path hits=$row->{hits} errors=$row->{errors} max=$row->{max}\n";
}
```

Output:
```text
/ hits=1 errors=0 max=5
/cart hits=2 errors=1 max=120
```

`//=` creates the row the first time and returns the same reference later. Only one small hash per path stays in memory, so the log can be as large as you like.

### Step 3: the script

`parse_line` and `add_hit` move to `lib/Hits.pm`, with `our @EXPORT_OK = qw(parse_line add_hit);`. The script is short:

```perl
#!/usr/bin/env perl
use strict;
use warnings;
use FindBin qw($Bin);
use lib "$Bin/lib";
use Getopt::Long;
use Pod::Usage;
use Hits qw(parse_line add_hit);

GetOptions("top=i" => \(my $top = 10), "help" => \my $help)
    or pod2usage(2);
pod2usage(0) if $help;
die "--top must be positive\n" if $top < 1;

my (%sum, $bad);
while (my $line = <>) {
    my $hit = parse_line($line);
    if ($hit) { add_hit(\%sum, $hit) } else { $bad++ }
}
my @paths = sort {
    $sum{$b}{errors} <=> $sum{$a}{errors}
        or $sum{$b}{hits} <=> $sum{$a}{hits}
        or $a cmp $b
} keys %sum;
splice @paths, $top if @paths > $top;
printf "%6s %6s %6s  %s\n", qw(hits errors max path);
printf "%6d %6d %6d  %s\n", @{ $sum{$_} }{qw(hits errors max)}, $_ for @paths;
warn "$bad lines not understood\n" if $bad;

__END__

=head1 SYNOPSIS

hits [--top N] [file ...]

=cut
```

- `Getopt::Long` reads `--top 5`. The form `top=i` wants a whole number.
- `<>` reads the files that remain on the command line, or standard input. So `zcat old.gz | hits` works too.
- The table goes to standard output and the warning to the error channel, so a pipe gets clean data.
- `@{ $sum{$_} }{qw(...)}` is a slice of a hash that is reached through a reference.
- The text after `__END__` is **POD**, Perl's format for manuals. `pod2usage` prints it as help, and `perldoc hits` shows it.

### Step 4: tests

```perl
use strict;
use warnings;
use Test::More;
use Hits qw(parse_line add_hit);

my $hit = parse_line("t GET /a?x=1 503 7ms\n");
is($hit->{path}, "/a", "query is dropped");
is($hit->{ms}, 7, "time without unit");
ok(!parse_line(""), "empty line");
ok(!parse_line("t GET /a abc 7ms"), "status must be a number");

my %sum;
add_hit(\%sum, $hit) for 1 .. 2;
is_deeply(\%sum, { "/a" => { hits => 2, errors => 2, max => 7 } }, "sums");
done_testing();
```

Run them with `prove -l t`. When a real log has a line that the tool does not understand, copy it into a test first, and then change the pattern.

### Exercise

Add the average time per path. Which parts change? Show the new `add_hit` with a small test.

### Solution

```perl
use strict;
use warnings;

sub add_hit {
    my ($sum, $hit) = @_;
    my $row = $sum->{ $hit->{path} } //= { hits => 0, total => 0 };
    $row->{hits}++;
    $row->{total} += $hit->{ms};
}

my %sum;
add_hit(\%sum, { path => "/", ms => $_ }) for 10, 20, 45;
printf "%.1f\n", $sum{"/"}{total} / $sum{"/"}{hits};
```

Output:
```text
25.0
```

Store the total and divide when you print. Only `add_hit` and the printing change. A row always has at least one hit, so the division is safe.

### Key points

- Keep parsing and summing in a module, and files and options in the script.
- `<>` makes a tool work with files and with pipes.
- Results go to standard output, and problems to the error channel.
- Keep sums, not lines, and memory stays small.

### Questions

Question: Why does the project copy %+ into a new hash?
Answer: %+ always shows the captures of the last successful match. A reference to it would change with the next line, so the function returns a copy, {%+}.

Question: How do you make a script work both with file names and in a pipe?
Answer: Read with the empty handle <>. It goes through the files named in @ARGV, and it reads standard input when there are none. Getopt::Long removes the options from @ARGV first.

Question: What should a log tool do with lines that it does not understand?
Answer: Skip them, count them, and report the number on the error channel. Stopping would make the tool useless for one bad line, and silence would hide that the format has changed.
