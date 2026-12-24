---
title: Functions, text and files
level: intermediate
---

## Subroutines, scope and closures
A function in Perl is called a **subroutine**. All arguments arrive in one array, `@_`. The usual first line copies them into named variables.

```perl
use strict;
use warnings;

sub price_with_tax {
    my ($price, $rate) = @_;
    $rate //= 25;
    return $price * (100 + $rate) / 100;
}

print price_with_tax(100), "\n";
print price_with_tax(100, 10), "\n";
```

Output:
```text
125
110
```

The copy matters. The items of `@_` are the caller's own variables under another name, so `$_[0] = 5` would change the caller's data. A missing argument is `undef`, and `//=` gives it a default. Without a `return`, the value of the last statement is returned. Write `return` anyway, because it is clearer.

For methods and short helpers you will also see `my $price = shift;`. Inside a subroutine, `shift` without an argument takes the next value from `@_`.

### Named arguments

With more than three arguments, nobody remembers the order. Pass pairs and put them into a hash.

```perl
use strict;
use warnings;

sub connect_text {
    my %arg = (host => "localhost", port => 80, @_);
    die "port is not a number\n" if $arg{port} =~ /\D/;
    return "$arg{host}:$arg{port}";
}

print connect_text(port => 8080), "\n";
print connect_text(host => "example.com"), "\n";
```

Output:
```text
localhost:8080
example.com:80
```

The defaults come first, so the caller's pairs replace them.

### Signatures

Newer Perl has **signatures**, which name the parameters in the first line. They are stable from version 5.36. The line `use v5.36;` turns them on together with `strict` and `warnings`, and it also turns on `say`, a `print` that adds the new line.

```perl
use v5.36;

sub area ($width, $height = $width) {
    return $width * $height;
}

say area(3, 4);
say area(5);
eval { area() };
say $@ =~ /Too few arguments/ ? "refused" : "accepted";
```

Output:
```text
12
25
refused
```

A signature also checks the number of arguments. Older code and servers with an older Perl need the `@_` form, so learn to read both. `eval` catches the error here. A later lesson covers it.

### Return a list or one value

A subroutine can return a list. Arrays and hashes melt into that list: `return (@a, @b)` gives one flat list, and the caller cannot see where the first ends. The same happens with arguments. `f(@a, @b)` passes one long list. Pass references to keep them apart, as the next chapter shows.

`wantarray` tells a subroutine whether the caller wants a list. Use it rarely, because results that depend on context surprise people. To say "nothing found", write a bare `return;`. It gives `undef` in scalar context and an empty list in list context.

### Scope

`my` makes a name visible from its line to the end of the enclosing block. `our` gives access to a variable of the package, which other files can reach. `state` makes a variable that keeps its value between calls. `local` gives a **global** variable a temporary value until the block ends, also for all subroutines called from there. Its main use today is for Perl's special variables, such as `local $_` or `local $/`.

### Closures

A subroutine without a name is a value. You can store it, pass it and call it with an arrow. It remembers the variables around it, even after the outer code has ended. This is a **closure**.

```perl
use strict;
use warnings;

sub make_counter {
    my $n = shift // 0;
    return sub { return ++$n };
}

my $a_count = make_counter();
my $b_count = make_counter(10);
$a_count->();
print $a_count->(), " ", $b_count->(), "\n";

my %action = (
    add => sub { $_[0] + $_[1] },
    mul => sub { $_[0] * $_[1] },
);
for my $name (sort keys %action) {
    print "$name: ", $action{$name}->(3, 4), "\n";
}
```

Output:
```text
2 11
add: 7
mul: 12
```

Each call of `make_counter` creates a new `$n`, so the counters are independent. `%action` is a **dispatch table**. It replaces a long chain of `if` and `elsif`: look up the name, and call what you find. Test with `exists` first, because a user may type an unknown name.

### Exercise

Write `make_limiter($max)`. It returns a subroutine that answers 1 for the first `$max` calls and 0 afterwards. Call one with a limit of 2 three times.

### Solution

```perl
use strict;
use warnings;

sub make_limiter {
    my ($max) = @_;
    my $used = 0;
    return sub { return $used++ < $max ? 1 : 0 };
}

my $allow = make_limiter(2);
print join(" ", map { $allow->() } 1 .. 3), "\n";
```

Output:
```text
1 1 0
```

`$used` lives as long as the returned subroutine, and nobody else can reach it.

### Key points

- Arguments arrive in `@_`, so copy them with `my (...) = @_`.
- `(defaults, @_)` in a hash gives named arguments with defaults.
- Lists melt together, so pass references to keep two arrays apart.
- `my` is for a block, `our` for a package, and `local` is a temporary value of a global.
- A closure keeps its own private variables.

### Questions

Question: How do arguments reach a Perl subroutine?
Answer: They are in the array @_, as aliases of the caller's values. You normally copy them with my ($x, $y) = @_, so later changes do not touch the caller. From 5.36 on, a signature can name and count them.

Question: What is the difference between my and local?
Answer: my creates a new variable that only the enclosing block can see. local gives an existing global variable a temporary value, which subroutines called from there also see, and restores the old value at the end of the block.

Question: What is a closure, and where would you use one?
Answer: It is a subroutine that keeps the lexical variables around the place where it was created. It is useful for counters, for callbacks with their own data and for iterators.

Question: You call merge(@a, @b), and the first array inside contains everything. Why?
Answer: The arguments are flattened into one list, and my (@x, @y) = @_ gives all of it to @x. Pass references, merge(\@a, \@b).

## Regular expressions: matching and capturing
A **regular expression** describes a form of text, such as "three digits and then a dash". It is part of Perl's own syntax, and this is what Perl is most famous for. `=~` tests a text against a pattern, and `!~` is true if it does not match.

```perl
use strict;
use warnings;

for my $code ("AB-120", "ab-120", "AB-12") {
    if ($code =~ /^[A-Z]{2}-(\d{3})$/) {
        print "$code: number $1\n";
    }
    else {
        print "$code: no\n";
    }
}
```

Output:
```text
AB-120: number 120
ab-120: no
AB-12: no
```

Without `^` and `$`, a pattern may match anywhere inside the text. Round brackets **capture** what they matched into `$1`, `$2` and so on.

### The parts of a pattern

| Pattern | Matches |
|---|---|
| `.` | any character but a new line |
| `\d`, `\w`, `\s` | a digit, a word character, white space |
| `\D`, `\W`, `\S` | anything else than these |
| `[abc]`, `[a-f0-9]`, `[^,]` | one of a set, a range, anything but a comma |
| `*`, `+`, `?` | zero or more, one or more, zero or one |
| `{3}`, `{2,5}` | exactly three, two to five |
| `^`, `$`, `\b` | start, end, edge of a word |
| `(?:ab)+` | a group without a capture |
| `cat\|dog` | one or the other |

`$` also accepts one new line at the end of the text. Use `\z` for the real end when you check input from outside. To match a sign such as `.` or `(` itself, put a backslash before it. For text from a variable, `\Q$text\E` does this for you.

### Greedy and lazy

`*` and `+` are **greedy**: they take as much as they can. A `?` behind them makes them **lazy**, so they take as little as possible.

```perl
use strict;
use warnings;

my $line = 'name="mina" city="oslo"';
my ($greedy) = $line =~ /"(.*)"/;
my ($lazy)   = $line =~ /"(.*?)"/;
my ($exact)  = $line =~ /"([^"]*)"/;
print "$greedy\n$lazy\n$exact\n";
```

Output:
```text
mina" city="oslo
mina
mina
```

In list context a match returns its captures, so `my ($x) = $text =~ /(...)/` is a compact way to pull out a value. Keep the brackets around `$x`. Without them you get only 1 for "it matched". `[^"]*`, "anything but a quote", says best what you mean, and it is fast.

### Named captures

Numbers get confusing when a pattern has many groups. `(?<name>...)` stores the text in the hash `%+`. The `x` flag lets you add spaces and comments to a long pattern.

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

With `x`, a space in the pattern means nothing. Write `\s` or `[ ]` when you want one.

> Always check that the match succeeded before you read `$1` or `%+`. After a failed match they still hold values from the last successful one.

### Flags

| Flag | Effect |
|---|---|
| `i` | ignore case |
| `x` | allow spaces and comments in the pattern |
| `g` | find all matches |
| `s` | `.` also matches a new line |
| `m` | `^` and `$` also match at each line |

### Look around

`(?=...)` checks what follows, and `(?!...)` checks what does not follow, without taking it. `(?<=...)` and `(?<!...)` look back. So `/\d+(?= ms)/` finds a number that is followed by ` ms`, and only the number is matched.

### Store a pattern

`qr/.../` makes a pattern that you can keep in a variable and use inside others.

```perl
use strict;
use warnings;

my $number = qr/\d+(?:\.\d+)?/;
my $unit   = qr/(?:ms|s)\b/;
for my $text ("took 12.5 ms", "took 3 s", "took long") {
    my ($value, $u) = $text =~ /($number) \s* ($unit)/x;
    print defined $value ? "$value in $u\n" : "nothing\n";
}
```

Output:
```text
12.5 in ms
3 in s
nothing
```

### When not to use a pattern

HTML, JSON and CSV with quoted fields have nested or escaped parts. A pattern works for the first ten files and fails on the eleventh. Use a module that reads the format. For a fixed text, `index` and `eq` are simpler and faster.

### Exercise

Take the text `"order=A17; total=250; city=Pune"`. Write one pattern that captures the order code (one capital letter and digits) and the total, and print `A17 costs 250`.

### Solution

```perl
use strict;
use warnings;

my $text = "order=A17; total=250; city=Pune";
if ($text =~ /order=(?<code>[A-Z]\d+);\s*total=(?<total>\d+)/) {
    print "$+{code} costs $+{total}\n";
}
```

Output:
```text
A17 costs 250
```

The pattern names the fixed parts, `order=` and `total=`, so other numbers in the text cannot match by accident.

### Key points

- `^` and `$` or `\z` make the whole text fit the pattern.
- Greedy takes the most, lazy (`*?`) the least, and `[^"]*` is often the best choice.
- Captures are in `$1` or `%+`, and only a successful match sets them.
- `x` makes long patterns readable, and `qr//` stores one.
- `\Q...\E` protects special signs from a variable.

### Questions

Question: Why must you check that a match succeeded before you read $1 or a named capture?
Answer: A failed match does not clear the capture variables. They still hold values from an earlier successful match, so you would use old data without any error.

Question: What is the difference between .* and .*? in a pattern?
Answer: .* is greedy and takes as many characters as possible while the rest can still match. .*? is lazy and takes as few as possible. For text between quotes, a negated set such as [^"]* is clearer than both.

Question: What does my $x = $text =~ /(\d+)/ store?
Answer: It stores 1 if the pattern matched and an empty value if not, because the match is in scalar context. Write my ($x) = $text =~ /(\d+)/ to get the captured digits.

Question: How do you put a user's text into a pattern safely?
Answer: Wrap it in \Q and \E, or use quotemeta. Then signs such as a dot or a bracket are matched as they are, and a user cannot break the pattern or change its meaning.

## Replacing, splitting and finding all matches
Matching answers "is it there?". The next step is to change text, cut it up and collect everything that fits.

### Substitute

`s/pattern/text/` replaces the first match in a variable. With `g` it replaces all of them. It returns the number of replacements.

```perl
use strict;
use warnings;

my $path = "/var/log/app/old.log";
(my $copy = $path) =~ s/old/new/;
my $short = $path =~ s{^/var/log/}{}r;
my $dots  = ($path =~ s{/}{.}g);
print "$copy\n$short\n$path ($dots changes)\n";
```

Output:
```text
/var/log/app/new.log
app/old.log
.var.log.app.old.log (4 changes)
```

You can choose other signs than `/`. With `s{...}{...}`, a path needs no backslashes. The `r` flag leaves the original alone and **returns** the new text. Use it in `map` and in expressions.

With the `e` flag, the right side is code, and its result is put in.

```perl
use strict;
use warnings;

my $menu = "tea 10, cake 25";
$menu =~ s/(\d+)/$1 * 2/ge;
print "$menu\n";

my %value = (name => "Mina", city => "Oslo");
my $template = "Dear {name} from {city}, {unknown}";
$template =~ s/\{(\w+)\}/$value{$1} \/\/ "?"/ge;
print "$template\n";

my $n = 1234567;
1 while $n =~ s/^(\d+)(\d{3})/$1,$2/;
print "$n\n";
```

Output:
```text
tea 20, cake 50
Dear Mina from Oslo, ?
1,234,567
```

The second part is a tiny template engine: find each name in braces, and put in the value. The last part repeats a replacement until nothing changes.

> Use `/e` only with your own code on the right side. The double form `/ee` runs text as a program, which is dangerous with data from outside.

### Find all matches

In list context, `/g` returns all matches. In scalar context, it returns the next one each time, which fits a `while` loop.

```perl
use strict;
use warnings;

my $log = "a=1 b=22 a=3";
my @numbers = $log =~ /(\d+)/g;
print "@numbers\n";

my %sum;
while ($log =~ /(\w)=(\d+)/g) {
    $sum{$1} += $2;
}
print join(" ", map { "$_:$sum{$_}" } sort keys %sum), "\n";

my $count = () = $log =~ /a=/g;
print "a occurs $count times\n";
```

Output:
```text
1 22 3
a:4 b:22
a occurs 2 times
```

The form `my $count = () = ...` looks odd. The empty list gives the match list context, and the scalar on the left gets the number of matches.

### Split and join

```perl
use strict;
use warnings;

my $row = "mina:x:1000:/home/mina:";
my @f = split /:/, $row;
print scalar(@f), " fields, home $f[3]\n";
my @all = split /:/, $row, -1;
print scalar(@all), " fields with -1\n";
my ($user, $rest) = split /:/, $row, 2;
print "$user | $rest\n";
print join("|", split " ", "  two   words "), "\n";
```

Output:
```text
4 fields, home /home/mina
5 fields with -1
mina | x:1000:/home/mina:
two|words
```

`split` drops empty fields at the **end**. That surprises people who read tables, and `-1` as a limit keeps them. A positive limit sets the largest number of pieces. The special pattern `" "` splits at any white space and ignores spaces at the start.

### Translate characters

`tr/abc/xyz/` replaces single characters and knows no patterns. It is fast, and it returns a count.

```perl
use strict;
use warnings;

my $dna = "GATTACA";
(my $other = $dna) =~ tr/ACGT/TGCA/;
my $a_count = ($dna =~ tr/A//);
(my $clean = "a--b---c") =~ tr/-//s;
print "$other $a_count $clean\n";
```

Output:
```text
CTAATGT 3 a-b-c
```

With an empty right side, `tr` changes nothing and only counts. The `s` flag squeezes repeated characters into one, and `d` deletes.

### Patterns that hang

Some patterns can try a huge number of ways before they give up. `/^(a+)+$/` on thirty letters `a` and one `b` is the known example: each `a` can belong to the inner or the outer repeat. This is called **catastrophic backtracking**. With text from users it can block a server. Avoid a repeat inside a repeat over the same characters, prefer sets such as `[^,]*`, and limit the length of the input.

### Exercise

Turn `"first_name=Mina&last_name=Larsen"` into a hash, and print the keys in the form `firstName`, sorted, with their values.

### Solution

```perl
use strict;
use warnings;

my $query = "first_name=Mina&last_name=Larsen";
my %data;
for my $pair (split /&/, $query) {
    my ($key, $value) = split /=/, $pair, 2;
    $key =~ s/_(\w)/\u$1/g;
    $data{$key} = $value;
}
print "$_ = $data{$_}\n" for sort keys %data;
```

Output:
```text
firstName = Mina
lastName = Larsen
```

`\u` makes the next letter upper case. The limit 2 keeps a value that itself contains `=`.

### Key points

- `s///g` changes a variable, and the `r` flag returns a new text instead.
- `/e` runs code to build the replacement.
- `/g` gives all matches in list context, and one after another in a `while`.
- `split` drops empty fields at the end unless the limit is `-1`.
- `tr` works on single characters and can count them.

### Questions

Question: What does the r flag of s/// do?
Answer: It leaves the variable unchanged and returns the new text. Without it, s/// changes the variable and returns the number of replacements, which is a common mistake inside map.

Question: A row "a,b,," is split by commas and gives only two fields. Why, and what do you do?
Answer: split removes empty fields at the end. Give -1 as the third argument to keep them. For real CSV data with quotes, use a module such as Text::CSV.

Question: How do you count how often a pattern occurs?
Answer: Use list context: my $count = () = $text =~ /pattern/g. For a single character, tr is faster, for example $text =~ tr/,//.

Question: What is catastrophic backtracking?
Answer: A pattern with nested or overlapping repeats can match the same text in very many ways. When the match fails at the end, the engine tries all of them, and the time can grow exponentially. Use clear, non-overlapping parts and limit the input length.

## Files, folders and encodings
Open a file with three arguments: a variable for the handle, the mode and the name. Always check the result.

```perl
use strict;
use warnings;
use File::Temp qw(tempdir);

my $dir  = tempdir(CLEANUP => 1);
my $file = "$dir/tasks.txt";

open(my $out, ">", $file) or die "cannot write $file: $!";
print $out "buy milk\n";
print {$out} "call $_\n" for qw(Omar Mina);
close($out) or die "cannot close $file: $!";

open(my $in, "<", $file) or die "cannot read $file: $!";
while (my $line = <$in>) {
    chomp $line;
    print "$.: $line\n";
}
close($in);
```

Output:
```text
1: buy milk
2: call Omar
3: call Mina
```

A **file handle** is your connection to an open file. There is no comma after it in `print $out ...`. `$!` holds the reason of the last failure, such as "No such file or directory". `$.` is the number of the line. `<$in>` reads one line at a time, so a file of any size works. The `while` line has a built-in rule: Perl tests for `defined`, so a line with `0` does not end the loop.

| Mode | Meaning |
|---|---|
| `<` | read |
| `>` | write, and **empty** the file first |
| `>>` | add at the end |
| `+<` | read and write |
| `-\|` | read the output of a program |

Old code has `open(FILE, $name)` with two arguments. Never write that. If the name begins with `>` or ends with `|`, Perl would overwrite a file or run a program.

### Read everything at once

In list context `<$in>` gives all lines. To get the whole file as one text, switch off the line separator `$/` for a moment.

```perl
use strict;
use warnings;

my $data = "x=1\ny=2\n";
open(my $in, "<", \$data) or die "cannot open: $!";
my $text = do { local $/; <$in> };
close($in);
print length($text), " characters\n";
my %config = $text =~ /^(\w+)=(.*)$/mg;
print "$_ is $config{$_}\n" for sort keys %config;
```

Output:
```text
8 characters
x is 1
y is 2
```

`open` with `\$data` reads from a variable as if it were a file, which is handy in tests. `local $/` makes the separator `undef` inside the `do` block only. Two captures with `/g` give a flat list of keys and values, which fills the hash.

The empty handle `<>` reads from the files named on the command line, or from standard input if there are none. `perl report.pl a.log b.log` then just works.

### Encodings

A file holds bytes. You must say how bytes become letters, or a letter such as `é` counts as two characters and prints wrong. Give the encoding when you open the file.

```perl
use strict;
use warnings;
use utf8;
use Encode qw(encode decode);

my $word  = "café";
my $bytes = encode("UTF-8", $word);
print length($word), " letters, ", length($bytes), " bytes\n";
print decode("UTF-8", $bytes) eq $word ? "same\n" : "different\n";
binmode(STDOUT, ":encoding(UTF-8)");
print "$word\n";
```

Output:
```text
4 letters, 5 bytes
same
café
```

The rule has three parts: **decode** at the entrance, work with letters, **encode** at the exit. For files, `open(my $in, "<:encoding(UTF-8)", $file)` does it. `use utf8` only says that the program text itself is UTF-8. `binmode` sets the encoding of a handle that is already open.

### Folders and file tests

| Test or call | Meaning |
|---|---|
| `-e $f`, `-f $f`, `-d $f` | exists, is a file, is a folder |
| `-r $f`, `-w $f`, `-x $f` | may read, write, run |
| `-s $f` | size in bytes, false if empty |
| `-M $f` | age in days |
| `mkdir`, `rmdir`, `unlink`, `rename` | make, remove a folder, delete and rename files |
| `glob("$dir/*.log")` | names that fit a pattern |

These functions return false when they fail, so add `or die "...: $!"`. The core modules `File::Copy` (`copy`, `move`), `File::Basename`, `File::Spec`, `File::Path` (`make_path`) and `File::Find` cover the rest.

```perl
use strict;
use warnings;
use File::Temp qw(tempdir);
use File::Basename qw(basename);

my $dir = tempdir(CLEANUP => 1);
for my $name (qw(b.log a.log note.txt)) {
    open(my $fh, ">", "$dir/$name") or die "$name: $!";
    print $fh "x" x 10 if $name ne "a.log";
    close($fh);
}
for my $file (sort glob("$dir/*.log")) {
    printf "%s %s\n", basename($file), -s $file ? "has data" : "is empty";
}
```

Output:
```text
a.log is empty
b.log has data
```

### Replace a file safely

If your program stops while it writes, the old content is gone and the new one is not complete. Write to a new file in the same folder, close it and check, then `rename` it over the old one. The rename happens in one step, so readers see either the old or the new file.

### Exercise

Read the lines `"5 apples"`, `""`, `"# note"`, `"7 pears"` from a variable opened as a file. Skip empty lines and comments, and print the sum of the numbers.

### Solution

```perl
use strict;
use warnings;

my $data = "5 apples\n\n# note\n7 pears\n";
open(my $in, "<", \$data) or die "cannot open: $!";
my $sum = 0;
while (my $line = <$in>) {
    next if $line =~ /^\s*(?:#|$)/;
    $sum += $1 if $line =~ /^(\d+)\s/;
}
close($in);
print "$sum\n";
```

Output:
```text
12
```

One pattern skips both kinds: spaces, and then either `#` or the end of the line.

### Key points

- Use `open` with three arguments and `or die "...: $!"`.
- `while (my $line = <$fh>)` handles files of any size.
- `>` empties the file at once, and `>>` adds.
- Decode when you read, encode when you write.
- Write a new file and rename it, so that nobody sees half of it.

### Questions

Question: Why use the three-argument form of open?
Answer: The mode is separate from the name, so a name such as "> important" or one that ends in a pipe is only a name. With two arguments, such a name could overwrite a file or run a command.

Question: How do you read a file of 20 GB?
Answer: Line by line with while (my $line = <$fh>), and keep only totals in memory. Reading it into an array or with $/ undefined would need memory for the whole file.

Question: What does local $/ do?
Answer: It sets the input record separator to undef until the block ends, so one read returns the whole file. local restores the old value, and other code still reads line by line.

Question: Letters such as é are printed as two strange signs. What is wrong?
Answer: The bytes were not decoded when they were read, or not encoded when they were written, or both happened twice. Open files with :encoding(UTF-8), set STDOUT with binmode, and use utf8 if the source file holds such letters.
