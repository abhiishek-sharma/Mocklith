---
title: Data structures, errors and modules
level: intermediate
---

## References build nested data
An array or a hash can hold only scalars, so it cannot hold another array directly. It holds a **reference** instead: a scalar that points at the other data. With references you can build tables, lists of records and trees.

### Make and follow a reference

`[ ]` makes a new array and gives a reference to it. `{ }` does the same for a hash. A backslash makes a reference to something that already has a name.

```perl
use strict;
use warnings;

my @tags = qw(new sale);
my $r = \@tags;
my $h = { name => "pen", tags => [ "blue", "red" ] };

print "$r->[0] $$r[1] @$r\n";
print "$h->{name} $h->{tags}->[1] $h->{tags}[0]\n";
print scalar(@$r), " ", scalar(@{ $h->{tags} }), "\n";
print ref($r), " ", ref($h), " [", ref("text"), "]\n";
```

Output:
```text
new sale new sale
pen red blue
2 2
ARRAY HASH []
```

| You have | One item | All of it |
|---|---|---|
| `$r`, a reference to an array | `$r->[0]` | `@$r`, `@{ $r }`, `$r->@*` |
| `$h`, a reference to a hash | `$h->{key}` | `%$h`, `%{ $h }`, `$h->%*` |
| `$c`, a reference to code | | `$c->(1, 2)` |

Between two pairs of brackets the arrow is optional: `$h->{tags}[0]`. When the reference is more than a simple variable, put it in braces: `@{ $h->{tags} }`. `ref` tells you the kind, and gives an empty text for a normal value.

### Records and tables

Most real data is a list of hashes.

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
for my $item (sort { $b->{qty} <=> $a->{qty} } @{ $order{items} }) {
    print "$item->{qty} x $item->{name}\n";
}
```

Output:
```text
3
3 x lamp
2 x pen
1 x book
```

Copying a reference does **not** copy the data. `$same` and `$order{items}` lead to one array, so the push is visible through both.

### Middle levels appear by themselves

If you write to a deep path, Perl creates the missing levels. This is called **autovivification**. It makes grouping very short:

```perl
use strict;
use warnings;

my @sales = (["Pune", 30], ["Oslo", 20], ["Pune", 5]);
my %by_city;
for my $sale (@sales) {
    my ($city, $amount) = @$sale;
    push @{ $by_city{$city} }, $amount;
}
for my $city (sort keys %by_city) {
    print "$city: @{ $by_city{$city} }\n";
}

my %user;
print "no phone\n" unless exists $user{asha}{contact}{phone};
print join(",", keys %user), "\n";
```

Output:
```text
Oslo: 20
Pune: 30 5
no phone
asha
```

The last line shows the trap. Only **asking** for a deep path created `$user{asha}` and its level `contact`. Test step by step, `exists $user{asha} && exists $user{asha}{contact}`, when a wrong key would do harm.

### Copy for real

`[ @$r ]` and `{ %$h }` make a **shallow copy**: a new outer container with the same inner data. For a full copy of nested data, use `dclone` from the core module `Storable`.

```perl
use strict;
use warnings;
use Storable qw(dclone);

my $board = [ [0, 0], [0, 0] ];
my $shallow = [ @$board ];
my $deep    = dclone($board);
$board->[0][0] = 5;
print "$shallow->[0][0] $deep->[0][0]\n";
```

Output:
```text
5 0
```

### Look at your data

`Data::Dumper` prints any structure. Set `Sortkeys` and `Indent` to get a stable and short form.

```perl
use strict;
use warnings;
use Data::Dumper;
$Data::Dumper::Sortkeys = 1;
$Data::Dumper::Indent   = 1;
$Data::Dumper::Terse    = 1;

print Dumper({ name => "pen", sizes => [1, 2] });
```

Output:
```text
{
  'name' => 'pen',
  'sizes' => [
    1,
    2
  ]
}
```

Send it to the error channel while you debug: `print STDERR Dumper($data);`.

### Exercise

Given `my %boss = (mina => "omar", ravi => "omar", asha => "mina")`, build a hash from each boss to the list of people, and print each boss with the names in sorted order.

### Solution

```perl
use strict;
use warnings;

my %boss = (mina => "omar", ravi => "omar", asha => "mina");
my %team;
push @{ $team{ $boss{$_} } }, $_ for sort keys %boss;
print "$_: @{ $team{$_} }\n" for sort keys %team;
```

Output:
```text
mina: asha
omar: mina ravi
```

The keys are sorted before the push, so each list is already in order.

### Key points

- `[ ]` and `{ }` make references, and `->` follows them.
- Copying a reference shares the data, `[ @$r ]` copies one level and `dclone` copies all.
- Deep paths create missing levels, also when you only ask with `exists`.
- `push @{ $h{$key} }, $x` groups values by key.

### Questions

Question: You copy an array reference to a new variable and push an item through it. Why does the original structure change too?
Answer: Copying a reference copies only the pointer, not the array. Both variables lead to the same array, so a change through one is visible through the other.

Question: What is autovivification, and when does it cause a bug?
Answer: Perl creates missing middle levels when you use a deep path. It is helpful for push and counters. It is a bug when a test such as exists $h{a}{b} creates $h{a}, and later code thinks that the entry exists.

Question: How do you pass two arrays to a subroutine and keep them separate?
Answer: Pass references, compare(\@a, \@b), and read them inside with my ($x, $y) = @_ and @$x. Passing the arrays directly flattens them into one list.

Question: What is the difference between ( ) and [ ] around a list?
Answer: Round brackets only group a list, for example to fill an array. Square brackets create a new array and return a reference to it, which is a single scalar. my @a = [1, 2] gives an array with one item, the reference.

## Errors: die, eval and try
A program meets problems: a file is missing, the network is down, the input is wrong. Many Perl functions report this only by returning false. If you do not check, the program goes on with empty data.

### die and warn

`die` stops the program with a message on the error channel and a code other than 0. `warn` prints the message and goes on. Without `\n` at the end, Perl adds the file and the line, which helps you. With `\n` it does not, which is better for messages to users.

`use autodie;` makes `open`, `close`, `unlink` and similar functions die by themselves with a good message. It comes with Perl and saves many `or die`.

### Catch an error

`eval { ... }` runs a block. If something dies inside, `eval` stops there, returns `undef` and puts the error into `$@`.

```perl
use strict;
use warnings;

sub read_port {
    my ($text) = @_;
    die "port '$text' is not a number\n" unless $text =~ /^\d+$/;
    die "port $text is too large\n" if $text > 65535;
    return $text;
}

for my $text ("8080", "abc", "70000") {
    my $port;
    if (eval { $port = read_port($text); 1 }) {
        print "use $port\n";
    }
    else {
        print "error: $@";
    }
}
```

Output:
```text
use 8080
error: port 'abc' is not a number
error: port 70000 is too large
```

The `1` at the end of the block matters. If the block succeeds, `eval` returns 1. So the test does not depend on the result of `read_port`, which could be a valid 0, and it does not depend on `$@`, which cleanup code can overwrite. Always write this pattern: `eval { ...; 1 } or do { handle $@ };`.

> `eval` with a **text** in place of a block compiles and runs that text as Perl. With data from outside this lets a stranger run code. The two share a name and nothing else.

### try and catch

Perl 5.34 added real `try` and `catch`. In 5.34 to 5.38 they are marked as experimental, so the line `no warnings` hides the message.

```perl
use v5.36;
use feature 'try';
no warnings 'experimental::try';

sub half ($n) {
    die "odd number $n\n" if $n % 2;
    return $n / 2;
}

sub report ($n) {
    try {
        return "half is " . half($n);
    }
    catch ($e) {
        chomp $e;
        return "failed: $e";
    }
}
say report(8);
say report(7);
```

Output:
```text
half is 4
failed: odd number 7
```

Here `return` leaves the subroutine. Inside `eval { }`, `return` leaves only the `eval`, which is a common surprise. On older versions, the CPAN module `Try::Tiny` gives a similar form.

### Errors with data

You can die with a reference or an object. The code that catches it can then look at fields and does not have to search in a text.

```perl
use strict;
use warnings;

sub fetch {
    my ($id) = @_;
    die { code => 404, text => "no item $id" } if $id > 100;
    return "item $id";
}

for my $id (7, 500) {
    my $item = eval { fetch($id) };
    if (my $error = $@) {
        die $error unless ref $error eq "HASH" && $error->{code} == 404;
        print "missing: $error->{text}\n";
        next;
    }
    print "$item\n";
}
```

Output:
```text
item 7
missing: no item 500
```

Handle what you know, and pass everything else on with `die $error`. An `eval` that ignores all errors hides the bug that you will search for next week.

### Warnings from your own functions

`Carp` is a core module. `croak` dies like `die`, but reports the line of the **caller**, which is where the mistake usually is. `carp` is the same for `warn`, and `confess` adds the full list of calls.

### Debugging

- `perl -c script.pl` checks the syntax only.
- `perl -d script.pl` starts the debugger: `n` runs the next line, `s` steps into a call, `b 42` stops at line 42, `p $x` prints, `x $ref` shows a structure, `c` goes on, `q` ends.
- `perl -MCarp::Always script.pl` adds the list of calls to every warning. The module is on CPAN.
- `use diagnostics;` explains messages in full sentences.
- `local $SIG{__WARN__} = sub { die @_ };` turns warnings into errors, so you find where one comes from.

The message "Use of uninitialized value $x in addition" means that `$x` was `undef`. Look for a missing hash key or a failed match just before that line.

### Exercise

Write `retry($times, $code)`. It calls the code until it does not die, at most `$times` times, and returns the result. If all calls fail, it dies with the last error. Test with code that fails twice.

### Solution

```perl
use strict;
use warnings;

sub retry {
    my ($times, $code) = @_;
    my $error;
    for my $try (1 .. $times) {
        my $result;
        return $result if eval { $result = $code->($try); 1 };
        $error = $@;
        print "try $try: $error";
    }
    die $error;
}

print retry(3, sub {
    my ($try) = @_;
    die "offline\n" if $try < 3;
    return "loaded on try $try\n";
});
```

Output:
```text
try 1: offline
try 2: offline
loaded on try 3
```

`$error = $@` is copied at once, because later code can change `$@`. A real version also waits a little longer after each failure.

### Key points

- Check every call that can fail, or use `autodie`.
- Write `eval { ...; 1 } or do { ... }`, and copy `$@` at once.
- `return` inside `eval` leaves only the `eval`, while in `try` it leaves the subroutine.
- Die with a hash or an object when the caller must tell errors apart.
- `croak` points at the caller.

### Questions

Question: Why do people end an eval block with 1?
Answer: So that eval returns a true value exactly when nothing died. Testing $@ alone is less safe, because code that runs while the block is left can clear or change it, and the block's own result may be a valid false value.

Question: What is the difference between eval with a block and eval with a string?
Answer: The block form is compiled once with the program and only catches errors. The string form compiles and runs text as code at run time, which is slow and dangerous with outside data.

Question: What does die do differently when the message ends with a new line?
Answer: Without the new line Perl adds the file name and line number. With it, the message is printed as it is. Use the first for programmers and the second for users.

Question: How do you find the source of "Use of uninitialized value"?
Answer: The message gives the line and often the variable. Check where that value should have come from, such as a missing hash key, a failed match or a short row. Turning warnings into errors or using Carp::Always shows the calls that led there.

## Modules, CPAN and automatic tests
When a program grows, you move code into **modules**. A module is a file that holds one **package**, which is a separate space for names. The package `Shop::Price` lives in the file `lib/Shop/Price.pm`.

```perl
package Shop::Price;
use strict;
use warnings;
use Exporter qw(import);
our @EXPORT_OK = qw(with_tax format_price);

sub with_tax {
    my ($price, $rate) = @_;
    return $price * (100 + ($rate // 25)) / 100;
}

sub format_price { return sprintf "%.2f", $_[0] }

1;
```

`Exporter` lets others import names. `@EXPORT_OK` lists what may be asked for. Avoid `@EXPORT`, which pushes names into every program that uses the module. The `1;` at the end tells Perl that the file loaded well. It is needed unless the file says `use v5.38` or later.

A script uses the module like this:

```perl
use strict;
use warnings;
use FindBin qw($Bin);
use lib "$Bin/lib";
use Shop::Price qw(with_tax);

print with_tax(100), "\n";
print Shop::Price::format_price(3), "\n";
```

`use lib` adds a folder to the list where Perl looks, which is `@INC`. `FindBin` gives the folder of the script, so it works from everywhere. "Can't locate Shop/Price.pm in @INC" means that the folder is missing from this list or the module is not installed. `use` runs while the program is compiled. `require` loads a file at run time and imports nothing.

### CPAN

CPAN is the public archive of Perl modules. Install with the small client `cpanm`:

```bash
cpanm Text::CSV
cpanm --local-lib=local --installdeps .
```

Write what your program needs in a file named `cpanfile`, such as `requires 'Text::CSV', '2.00';`. The second command then installs all of it into the folder `local`, away from the Perl of the operating system. The tool Carton also writes exact versions into a lock file. `perldoc Text::CSV` shows the manual.

| Need | Module |
|---|---|
| lists, dates, JSON (all come with Perl) | `List::Util`, `Time::Piece`, `JSON::PP` |
| options of a script (comes with Perl) | `Getopt::Long`, `Pod::Usage` |
| CSV | `Text::CSV` |
| databases | `DBI` with `DBD::SQLite`, `DBD::Pg` |
| web requests | `HTTP::Tiny` (comes with Perl), `LWP::UserAgent` |
| web applications | `Mojolicious`, `Dancer2`, `Plack` |
| objects | `Moo`, `Moose` |

Here two core modules work together:

```perl
use strict;
use warnings;
use JSON::PP;
use Time::Piece;

my $json = JSON::PP->new->canonical;
my $data = $json->decode('{"day":"2026-03-14","qty":[1,2]}');
my $day  = Time::Piece->strptime($data->{day}, "%Y-%m-%d");
$data->{next} = ($day + 86400)->ymd;
push @{ $data->{qty} }, 3;
print $json->encode($data), "\n";
```

Output:
```text
{"day":"2026-03-14","next":"2026-03-15","qty":[1,2,3]}
```

`canonical` sorts the keys. `strptime` reads a date in a given form, and you can add seconds to it.

### Tests

Perl has a strong habit of testing, and the tools come with it. A test file is a script in the folder `t` that ends in `.t`. It prints `ok` or `not ok` lines.

```perl
use strict;
use warnings;
use Test::More;

sub with_tax { my ($p, $r) = @_; return $p * (100 + ($r // 25)) / 100 }

is(with_tax(100), 125, "default rate");
is(with_tax(100, 0), 100, "a rate of zero is kept");
is_deeply([ map { with_tax($_) } 4, 8 ], [ 5, 10 ], "list of prices");
ok(!eval { die "x\n"; 1 }, "dies as expected");
like("total 5.00", qr/^total \d+\.\d\d$/, "format");
done_testing();
```

Output:
```text
ok 1 - default rate
ok 2 - a rate of zero is kept
ok 3 - list of prices
ok 4 - dies as expected
ok 5 - format
1..5
```

| Function | Passes when |
|---|---|
| `ok($test, $name)` | the value is true |
| `is($got, $want, $name)` | both texts are equal, and it shows both if not |
| `is_deeply($got, $want, $name)` | nested data is equal |
| `like($text, qr/.../, $name)` | the text matches |
| `subtest $name => sub { }` | a group of tests |

Prefer `is` to `ok($a == $b)`, because a failure then prints what you got. `prove -l t` runs all test files, and `-l` adds `lib` to the search path. `prove -lv t/price.t` shows every line. For a fake version of a slow function, assign a new subroutine for a moment: `local *Shop::Price::fetch = sub { 5 };` (with `no warnings 'redefine'`).

### Style tools

`perltidy` formats code the same way for the whole team. `perlcritic` warns about risky habits such as two-argument `open`. Run both, and the tests, on every change.

### Exercise

Write a test for `sub initials { join "", map { uc substr $_, 0, 1 } split " ", $_[0] }`. Check a normal name, several spaces and an empty text.

### Solution

```perl
use strict;
use warnings;
use Test::More tests => 3;

sub initials { join "", map { uc substr $_, 0, 1 } split " ", $_[0] }

is(initials("mina larsen"), "ML", "two words");
is(initials("  omar   ali "), "OA", "extra spaces");
is(initials(""), "", "empty text");
```

Output:
```text
1..3
ok 1 - two words
ok 2 - extra spaces
ok 3 - empty text
```

With a fixed plan, `tests => 3`, the run fails if the script stops early. `done_testing()` at the end gives the same safety without counting.

### Key points

- One package per file, `lib/Shop/Price.pm` for `Shop::Price`, with `@EXPORT_OK`.
- `@INC` is the search list, and `use lib` or `prove -l` adds to it.
- Put needs into a `cpanfile`, and install into a local folder.
- `Test::More` has `is`, `ok`, `is_deeply` and `like`, and `prove` runs the files.

### Questions

Question: What is the difference between use and require?
Answer: use loads the module while the program is compiled and calls its import method, so names are ready for the rest of the file. require loads it at run time and imports nothing, which suits modules that are needed only sometimes.

Question: What do you do about "Can't locate Foo/Bar.pm in @INC"?
Answer: Perl searched all folders in @INC and did not find the file. Install the module, or add the right folder with use lib, PERL5LIB or the -I option. Also check that the same Perl runs that you installed the module for.

Question: Why should you not install CPAN modules into the system Perl?
Answer: Tools of the operating system depend on its versions, so a newer module can break them. Use a local folder, Carton or a separate Perl, and list the needs in a cpanfile.

Question: Why is is($got, $want) better than ok($got eq $want)?
Answer: When it fails, is prints both the value it got and the one it expected. ok only says that something was false. is also handles undef without a warning.
